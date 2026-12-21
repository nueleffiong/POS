import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  resolveInventoryDocId,
  resolveInventoryScopeId,
  type InventoryPoolMode,
} from '../utils/realtimeCatalogLogic';
import type { Product, Supplier } from '../types/paysync';

function sanitizeId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || fallback;
}

export async function saveCatalogProductAtomic(params: {
  businessId: string;
  branchId: string;
  inventoryMode?: InventoryPoolMode;
  product: Product;
  isNew?: boolean;
  branchIdsForZeroInit?: string[];
}): Promise<{ ok: boolean; error?: string }> {
  const cleanBusinessId = sanitizeId(params.businessId || params.product.businessId || 'biz_default');
  const cleanBranchId = sanitizeId(params.branchId || params.product.branchId || 'main', 'main');
  const cleanProductId = sanitizeId(params.product.id);
  const mode: InventoryPoolMode = params.inventoryMode || 'shared_pool';
  const scopeId = resolveInventoryScopeId(cleanBusinessId, cleanBranchId, mode);
  const invDocId = sanitizeId(
    resolveInventoryDocId(cleanBusinessId, cleanBranchId, cleanProductId, mode)
  );

  const fsDb = getFirebaseDb();
  if (!fsDb || !auth.currentUser) {
    return { ok: false, error: 'Firestore session unavailable.' };
  }

  const sku = String(params.product.sku || cleanProductId).trim().slice(0, 64);
  const barcode = String(params.product.barcode || sku).trim().slice(0, 64);
  const name = String(params.product.name || 'Unnamed Product').trim().slice(0, 200);
  const category = String(params.product.category || 'General').trim().slice(0, 120);
  const sellingPrice = Number(params.product.sellingPrice ?? params.product.price ?? 0) || 0;
  const wholesalePrice = Number(params.product.wholesalePrice ?? sellingPrice) || sellingPrice;
  const costPrice = Number(params.product.costPrice ?? 0) || 0;
  const stockQty = Number(params.product.stock ?? 0) || 0;
  const lowStockThreshold = Math.max(0, Number(params.product.reorderLevel ?? 5) || 5);
  const cartonSize = Math.max(
    1,
    Math.round(Number(params.product.unitsPerBulk ?? params.product.cartonRatio ?? 1) || 1)
  );
  const ownerEmail = String(auth.currentUser.email || '').trim().toLowerCase();

  const catalogRef = doc(fsDb, 'businesses', cleanBusinessId, 'catalog', cleanProductId);
  const invRef = doc(fsDb, 'businesses', cleanBusinessId, 'inventory', invDocId);

  try {
    const batch = writeBatch(fsDb);

    const catalogPayload: Record<string, unknown> = {
      id: cleanProductId,
      businessId: cleanBusinessId,
      business_id: cleanBusinessId,
      branchId: cleanBranchId,
      branch_id: cleanBranchId,
      inventoryScopeId: scopeId,
      inventory_scope_id: scopeId,
      ownerUid: auth.currentUser.uid,
      sku,
      barcode,
      name,
      category,
      costPrice,
      cost_price: costPrice,
      retailPrice: sellingPrice,
      retail_price: sellingPrice,
      sellingPrice,
      price: sellingPrice,
      basePrice: sellingPrice,
      wholesalePrice,
      wholesale_price: wholesalePrice,
      stockQty,
      stock_qty: stockQty,
      lowStockThreshold,
      isActive: true,
      cartonSize,
      carton_size: cartonSize,
      updatedAt: serverTimestamp(),
    };

    if (ownerEmail) {
      catalogPayload.ownerEmail = ownerEmail;
      catalogPayload.owner_email = ownerEmail;
    }
    if (params.product.imageUrl) {
      catalogPayload.imageUrl = String(params.product.imageUrl).slice(0, 500);
    }
    if (params.isNew) {
      catalogPayload.createdAt = serverTimestamp();
    }

    batch.set(catalogRef, catalogPayload, { merge: true });

    batch.set(
      invRef,
      {
        id: invDocId,
        businessId: cleanBusinessId,
        branchId: cleanBranchId,
        productId: cleanProductId,
        inventoryScopeId: scopeId,
        sku,
        barcode,
        name,
        category,
        stockQty,
        ...(params.isNew ? { createdAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (params.isNew && mode === 'branch_strict' && Array.isArray(params.branchIdsForZeroInit)) {
      for (const extraBranchId of params.branchIdsForZeroInit) {
        const cleanExtraBranch = sanitizeId(extraBranchId);
        if (!cleanExtraBranch || cleanExtraBranch === cleanBranchId) continue;
        const extraScopeId = resolveInventoryScopeId(cleanBusinessId, cleanExtraBranch, 'branch_strict');
        const extraInvDocId = sanitizeId(
          resolveInventoryDocId(cleanBusinessId, cleanExtraBranch, cleanProductId, 'branch_strict')
        );
        const extraInvRef = doc(fsDb, 'businesses', cleanBusinessId, 'inventory', extraInvDocId);
        batch.set(
          extraInvRef,
          {
            id: extraInvDocId,
            businessId: cleanBusinessId,
            branchId: cleanExtraBranch,
            productId: cleanProductId,
            inventoryScopeId: extraScopeId,
            sku,
            barcode,
            name,
            category,
            stockQty: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    }

    await batch.commit();
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(
      err,
      OperationType.WRITE,
      `businesses/${cleanBusinessId}/catalog/${cleanProductId}`
    );
    return { ok: false, error: info.error };
  }
}

export async function repairMissingInventoryDocs(params: {
  businessId: string;
  branchId: string;
  inventoryMode?: InventoryPoolMode;
}): Promise<{ repairedCount: number }> {
  const fsDb = getFirebaseDb();
  if (!fsDb || !auth.currentUser) return { repairedCount: 0 };

  const cleanBusinessId = sanitizeId(params.businessId);
  const cleanBranchId = sanitizeId(params.branchId || 'main', 'main');
  const mode: InventoryPoolMode = params.inventoryMode || 'shared_pool';
  const scopeId = resolveInventoryScopeId(cleanBusinessId, cleanBranchId, mode);

  try {
    const [catalogSnap, invSnap] = await Promise.all([
      getDocs(collection(fsDb, 'businesses', cleanBusinessId, 'catalog')),
      getDocs(collection(fsDb, 'businesses', cleanBusinessId, 'inventory')),
    ]);

    const existingInvIds = new Set(invSnap.docs.map((d) => d.id));
    const batch = writeBatch(fsDb);
    let repairedCount = 0;

    for (const catDoc of catalogSnap.docs) {
      const data = catDoc.data();
      const targetInvId = sanitizeId(
        resolveInventoryDocId(cleanBusinessId, cleanBranchId, catDoc.id, mode)
      );
      if (existingInvIds.has(targetInvId)) continue;

      const invRef = doc(fsDb, 'businesses', cleanBusinessId, 'inventory', targetInvId);
      batch.set(invRef, {
        id: targetInvId,
        businessId: cleanBusinessId,
        branchId: cleanBranchId,
        productId: catDoc.id,
        inventoryScopeId: scopeId,
        sku: String(data.sku || catDoc.id).slice(0, 64),
        barcode: String(data.barcode || data.sku || catDoc.id).slice(0, 64),
        name: String(data.name || 'Unnamed Product').slice(0, 200),
        category: String(data.category || 'General').slice(0, 120),
        stockQty: Number(data.stockQty ?? data.stock_qty ?? 0) || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      repairedCount += 1;
    }

    if (repairedCount > 0) {
      await batch.commit();
    }
    return { repairedCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${cleanBusinessId}/inventory`);
    return { repairedCount: 0 };
  }
}

export async function saveSupplierToFirestore(
  businessId: string,
  supplier: Supplier
): Promise<{ ok: boolean; error?: string }> {
  const fsDb = getFirebaseDb();
  if (!fsDb || !auth.currentUser) {
    return { ok: false, error: 'Offline or unauthenticated' };
  }

  const cleanBusinessId = sanitizeId(businessId || supplier.businessId || 'biz_default');
  const cleanSupplierId = sanitizeId(supplier.id);
  const path = `businesses/${cleanBusinessId}/suppliers/${cleanSupplierId}`;

  try {
    await setDoc(
      doc(fsDb, 'businesses', cleanBusinessId, 'suppliers', cleanSupplierId),
      {
        id: cleanSupplierId,
        businessId: cleanBusinessId,
        name: String(supplier.name || '').trim().slice(0, 160),
        contactPerson: String(supplier.contactPerson || '').trim().slice(0, 140),
        phone: String(supplier.phone || '').trim().slice(0, 64),
        email: String(supplier.email || '').trim().slice(0, 160),
        category: String(supplier.category || 'General Supplies').trim().slice(0, 120),
        outstandingBalance: Number(supplier.outstandingBalance || 0) || 0,
        overdueBalance: Number(supplier.overdueBalance || 0) || 0,
        totalSupplied: Number(supplier.totalSupplied || 0) || 0,
        leadTimeDays: Math.max(1, Number(supplier.leadTimeDays || 2) || 2),
        notes: supplier.notes ? String(supplier.notes).slice(0, 500) : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return { ok: true };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, path);
    return { ok: false, error: info.error };
  }
}
