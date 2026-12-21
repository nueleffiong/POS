import {
  doc,
  increment,
  runTransaction,
  serverTimestamp,
  type DocumentReference,
  type DocumentSnapshot,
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

export interface PosSaleLineInput {
  productId: string;
  sku: string;
  barcode?: string;
  name: string;
  category?: string;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  lineTotal: number;
  initialStockQty?: number;
}

export interface CommitPosSaleParams {
  receiptId: string;
  receiptNumber: string;
  businessId: string;
  branchId: string;
  branchName: string;
  inventoryMode?: InventoryPoolMode;
  cashierId: string;
  cashierEmail: string;
  cashierName: string;
  customerId?: string;
  customerName?: string;
  currencyCode: string;
  items: PosSaleLineInput[];
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  grandTotal: number;
  paymentMethod: string;
  amountTendered: number;
  changeDue: number;
  status?: 'completed' | 'voided' | 'refunded' | 'partial_refund';
  allowNegativeStock?: boolean;
}

function sanitizeId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || fallback;
}

export async function commitAtomicPosSale(
  params: CommitPosSaleParams
): Promise<{ ok: boolean; receiptId: string; error?: string }> {
  const cleanBusinessId = sanitizeId(params.businessId);
  const cleanBranchId = sanitizeId(params.branchId || 'main', 'main');
  const cleanReceiptId = sanitizeId(params.receiptId || `rec_${Date.now()}`);
  const mode: InventoryPoolMode = params.inventoryMode || 'shared_pool';
  const scopeId = resolveInventoryScopeId(cleanBusinessId, cleanBranchId, mode);

  const fsDb = getFirebaseDb();
  if (!fsDb || !auth.currentUser) {
    return {
      ok: false,
      receiptId: cleanReceiptId,
      error: 'Cloud Firestore session unavailable for real-time sale commit.',
    };
  }

  const salePath = `businesses/${cleanBusinessId}/sales/${cleanReceiptId}`;
  const saleRef = doc(fsDb, 'businesses', cleanBusinessId, 'sales', cleanReceiptId);

  const stockItems = params.items.filter((i) => i.productId && i.quantity > 0);
  if (stockItems.length === 0) {
    return {
      ok: false,
      receiptId: cleanReceiptId,
      error: 'Cannot commit POS receipt without valid line items.',
    };
  }

  const clientCreatedAt = Date.now();

  try {
    await runTransaction(fsDb, async (tx) => {
      // 1. Execute ALL reads before any writes (Firestore transaction requirement)
      const invReads: Array<{
        item: PosSaleLineInput;
        primaryRef: DocumentReference;
        legacyRef: DocumentReference;
        primarySnap: DocumentSnapshot;
        legacySnap: DocumentSnapshot | null;
        primaryDocId: string;
        legacyDocId: string;
      }> = [];

      for (const item of stockItems) {
        const cleanProductId = sanitizeId(item.productId);
        const primaryDocId = sanitizeId(
          resolveInventoryDocId(cleanBusinessId, cleanBranchId, cleanProductId, mode)
        );
        const legacyDocId = sanitizeId(`${cleanProductId}_${scopeId}`);
        const primaryRef = doc(fsDb, 'businesses', cleanBusinessId, 'inventory', primaryDocId);
        const legacyRef = doc(fsDb, 'businesses', cleanBusinessId, 'inventory', legacyDocId);

        const primarySnap = await tx.get(primaryRef);
        const legacySnap =
          primaryDocId !== legacyDocId && !primarySnap.exists()
            ? await tx.get(legacyRef)
            : null;

        invReads.push({
          item,
          primaryRef,
          legacyRef,
          primarySnap,
          legacySnap,
          primaryDocId,
          legacyDocId,
        });
      }

      if (params.allowNegativeStock === false) {
        for (const entry of invReads) {
          const snap = entry.primarySnap.exists()
            ? entry.primarySnap
            : entry.legacySnap?.exists()
            ? entry.legacySnap
            : null;
          const currentStock = snap
            ? Number(snap.data()?.stockQty ?? 0)
            : Number(entry.item.initialStockQty ?? 0);
          if (currentStock < entry.item.quantity) {
            throw new Error(
              `Insufficient stock for ${entry.item.name} (${currentStock} available, ${entry.item.quantity} requested).`
            );
          }
        }
      }

      // 2. Write complete, self-contained receipt document
      const serializedItems = stockItems.map((item) => ({
        productId: sanitizeId(item.productId),
        sku: String(item.sku || item.productId).slice(0, 64),
        name: String(item.name || 'Item').slice(0, 200),
        quantity: Number(item.quantity) || 0,
        unitPrice: Number(item.unitPrice) || 0,
        taxRate: Number(item.taxRate ?? 0) || 0,
        lineTotal: Number(item.lineTotal) || 0,
      }));

      const salePayload: Record<string, unknown> = {
        id: cleanReceiptId,
        receiptId: cleanReceiptId,
        receiptNumber: String(params.receiptNumber || cleanReceiptId).slice(0, 64),
        businessId: cleanBusinessId,
        branchId: cleanBranchId,
        branchName: String(params.branchName || 'Main Branch').slice(0, 140),
        inventoryScopeId: scopeId.slice(0, 160),
        ownerUid: auth.currentUser?.uid || '',
        cashierId: String(params.cashierId || auth.currentUser?.uid || '').slice(0, 128),
        cashierEmail: String(params.cashierEmail || auth.currentUser?.email || '')
          .trim()
          .toLowerCase()
          .slice(0, 160),
        cashierName: String(params.cashierName || 'Cashier').slice(0, 120),
        currencyCode: String(params.currencyCode || 'USD').slice(0, 8),
        items: serializedItems,
        subtotal: Number(params.subtotal) || 0,
        taxTotal: Number(params.taxTotal) || 0,
        discountTotal: Number(params.discountTotal) || 0,
        grandTotal: Math.max(0, Number(params.grandTotal) || 0),
        totalAmount: Math.max(0, Number(params.grandTotal) || 0),
        paymentMethod: String(params.paymentMethod || 'cash').slice(0, 32),
        amountTendered: Number(params.amountTendered ?? params.grandTotal) || 0,
        changeDue: Math.max(0, Number(params.changeDue) || 0),
        status: params.status || 'completed',
        clientCreatedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (params.customerId) {
        salePayload.customerId = String(params.customerId).slice(0, 128);
      }
      if (params.customerName) {
        salePayload.customerName = String(params.customerName).slice(0, 140);
      }

      tx.set(saleRef, salePayload);

      // 3. Atomically decrement scoped inventory documents
      for (const entry of invReads) {
        const cleanProductId = sanitizeId(entry.item.productId);
        const qty = Number(entry.item.quantity) || 0;
        if (entry.primarySnap.exists()) {
          tx.update(entry.primaryRef, {
            stockQty: increment(-qty),
            updatedAt: serverTimestamp(),
          });
        } else if (entry.legacySnap && entry.legacySnap.exists()) {
          tx.update(entry.legacyRef, {
            stockQty: increment(-qty),
            updatedAt: serverTimestamp(),
          });
        } else {
          const baseStock = Number(entry.item.initialStockQty ?? 0);
          tx.set(entry.primaryRef, {
            id: entry.primaryDocId,
            businessId: cleanBusinessId,
            branchId: cleanBranchId,
            productId: cleanProductId,
            inventoryScopeId: scopeId,
            sku: String(entry.item.sku || cleanProductId).slice(0, 64),
            barcode: String(entry.item.barcode || entry.item.sku || cleanProductId).slice(0, 64),
            name: String(entry.item.name || 'Item').slice(0, 200),
            category: String(entry.item.category || 'General').slice(0, 120),
            stockQty: baseStock - qty,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    return { ok: true, receiptId: cleanReceiptId };
  } catch (err) {
    const info = handleFirestoreError(err, OperationType.WRITE, salePath);
    return {
      ok: false,
      receiptId: cleanReceiptId,
      error: info.error,
    };
  }
}
