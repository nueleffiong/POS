import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  getFirebaseDb,
  getFirebaseEnvDiagnostics,
  handleFirestoreError,
  testFirestoreConnection,
} from '../lib/firebase';
import type { BusinessEntity, Product } from '../types/paysync';
import {
  deriveCanonicalBusinessIdFromEmail,
  normalizeAuthEmail,
} from '../utils/authPersistenceLogic';

export type CloudBackendType = 'firestore';

export interface PosSaleAtomicItem {
  product_id: string;
  qty: number;
  unit_price: number;
}

export interface PosSaleAtomicPayload {
  p_sale_id: string;
  p_business_id: string;
  p_branch_id: string;
  p_cashier_email: string;
  p_total_amount: number;
  p_payment_method: string;
  p_items: PosSaleAtomicItem[];
}

export interface BackendDiagnosticEntry {
  backend: CloudBackendType;
  label: string;
  configured: boolean;
  connected: boolean;
  latencyMs: number;
  message: string;
  details: Record<string, unknown>;
}

export interface MultiBackendDiagnosticsReport {
  activeBackend: CloudBackendType;
  backends: BackendDiagnosticEntry[];
  checkedAt: number;
}

export interface DatabaseAdapter {
  backend: CloudBackendType;
  getAuthorizedBusinesses(params: {
    userEmail: string;
    userUid?: string;
    assignedBusinessId?: string;
    isStaffLocked?: boolean;
  }): Promise<BusinessEntity[]>;
  upsertBusiness(biz: BusinessEntity): Promise<{ ok: boolean; error?: string }>;
  upsertProductsBatch(params: {
    products: Product[];
    businessId: string;
    branchId: string;
    ownerEmail?: string;
  }): Promise<{ ok: boolean; count: number; error?: string }>;
  appendStockLedger(entry: {
    id: string;
    businessId: string;
    branchId: string;
    productId: string;
    sku?: string;
    deltaQty: number;
    beforeQty: number;
    afterQty: number;
    reason: string;
    actorName?: string;
    createdAt?: string;
  }): Promise<{ ok: boolean; error?: string }>;
  recordPosSaleAtomic(
    payload: PosSaleAtomicPayload
  ): Promise<{ ok: boolean; idempotentDuplicate?: boolean; error?: string }>;
  pullBusinessProducts(businessId: string): Promise<Product[]>;
  subscribeBusinessProducts(
    businessId: string,
    onProductsChanged: (products: Product[]) => void
  ): () => void;
}

const BACKEND_PREF_STORAGE_KEY = 'mbite_preferred_cloud_backend_v1';

export function sanitizeFirestoreDocId(raw: string, maxLen = 120): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'doc').slice(0, maxLen);
}

export function stripUndefinedValues(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function sanitizeProductCloudRow(params: {
  product: Product;
  businessId: string;
  branchId: string;
  ownerEmail?: string;
}): Record<string, unknown> {
  const { product, businessId, branchId, ownerEmail } = params;
  const cleanId = sanitizeFirestoreDocId(product.id);
  const cleanBizId = sanitizeFirestoreDocId(businessId || product.businessId || 'biz_default');
  const cleanBranchId = sanitizeFirestoreDocId(product.branchId || branchId || 'main');
  const sku = String(product.sku || product.id || 'SKU-ITEM').trim().slice(0, 64);
  const barcode =
    product.barcode && String(product.barcode).trim()
      ? String(product.barcode).trim().slice(0, 64)
      : sku || null;

  const serials = Array.isArray(product.deviceUnits)
    ? product.deviceUnits
        .filter((u) => u.status === 'available')
        .map((u) => u.imei || u.serialNumber || '')
        .filter(Boolean)
        .slice(0, 250)
    : [];

  const retailPrice = Number(product.sellingPrice ?? product.price) || 0;
  const wholesalePrice = Number(product.wholesalePrice ?? retailPrice) || retailPrice;
  const costPrice = Number(product.costPrice) || 0;
  const stockQty = Math.round(Number(product.stock) || 0);
  const cartonSize = Math.max(1, Math.round(Number(product.unitsPerBulk ?? product.cartonRatio) || 1));
  const nowIso = new Date().toISOString();

  const row: Record<string, unknown> = {
    id: cleanId,
    businessId: cleanBizId,
    business_id: cleanBizId,
    branchId: cleanBranchId,
    branch_id: cleanBranchId,
    sku,
    barcode,
    name: String(product.name || 'Product').trim().slice(0, 200),
    category: String(product.category || 'General').trim().slice(0, 120),
    costPrice,
    cost_price: costPrice,
    retailPrice,
    retail_price: retailPrice,
    sellingPrice: retailPrice,
    price: retailPrice,
    wholesalePrice,
    wholesale_price: wholesalePrice,
    stockQty,
    stock_qty: stockQty,
    cartonSize,
    carton_size: cartonSize,
    serials,
    updatedAt: nowIso,
    updated_at: nowIso,
  };

  if (product.imageUrl && /^https?:\/\//i.test(product.imageUrl)) {
    row.imageUrl = String(product.imageUrl).slice(0, 500);
  }

  const cleanOwnerEmail = normalizeAuthEmail(ownerEmail || '');
  if (cleanOwnerEmail) {
    row.ownerEmail = cleanOwnerEmail;
    row.owner_email = cleanOwnerEmail;
  }

  return stripUndefinedValues(row);
}

export function reconstructProductFromAdapterRow(
  row: Record<string, unknown>,
  fallbackBusinessId?: string
): Product | null {
  const id = String(row.id || '').trim();
  const name = String(row.name || '').trim();
  if (!id || !name) return null;

  const raw = (row.rawProduct || row.raw_product) as Product | undefined;
  if (raw && raw.id && raw.name) {
    return {
      ...raw,
      businessId: String(row.businessId || row.business_id || raw.businessId || fallbackBusinessId || ''),
      branchId: String(row.branchId || row.branch_id || raw.branchId || 'main'),
      barcode: String(row.barcode ?? raw.barcode ?? raw.sku ?? ''),
      stock: Number(row.stockQty ?? row.stock_qty ?? raw.stock) || 0,
      sellingPrice: Number(row.retailPrice ?? row.retail_price ?? raw.sellingPrice ?? raw.price) || 0,
      price: Number(row.retailPrice ?? row.retail_price ?? raw.price ?? raw.sellingPrice) || 0,
    };
  }

  const retailPrice = Number(row.retailPrice ?? row.retail_price ?? row.sellingPrice ?? row.price) || 0;
  return {
    id,
    businessId: String(row.businessId || row.business_id || fallbackBusinessId || 'biz_default'),
    branchId: String(row.branchId || row.branch_id || 'main'),
    sku: String(row.sku || id),
    barcode: String(row.barcode ?? row.sku ?? ''),
    name,
    category: String(row.category || 'General'),
    costPrice: Number(row.costPrice ?? row.cost_price) || 0,
    sellingPrice: retailPrice,
    price: retailPrice,
    wholesalePrice: Number(row.wholesalePrice ?? row.wholesale_price ?? retailPrice) || retailPrice,
    stock: Number(row.stockQty ?? row.stock_qty) || 0,
    reorderLevel: 5,
    unit: 'unit',
    unitsPerBulk: Number(row.cartonSize ?? row.carton_size) || 1,
    expiryDate: '',
    imageUrl: typeof row.imageUrl === 'string' ? row.imageUrl : undefined,
  };
}

export function mapRemoteBusinessRowToEntity(row: Record<string, unknown>): BusinessEntity {
  const ownerEmail = normalizeAuthEmail(
    String(row.owner_email || row.ownerEmail || row.created_by_email || row.primaryEmail || '')
  );
  const createdByEmail = normalizeAuthEmail(
    String(row.created_by_email || row.owner_email || row.ownerEmail || row.primaryEmail || '')
  );
  const id = String(
    row.id || row.business_id || (ownerEmail ? deriveCanonicalBusinessIdFromEmail(ownerEmail) : 'biz_default')
  ).trim();
  const name = String(row.name || row.businessName || 'My Business').trim();
  return {
    id,
    name,
    domain: String(row.domain || `${id}.mbiteos.com`),
    businessType: String(row.businessType || row.business_type || 'general_retail') as BusinessEntity['businessType'],
    storeCode: row.storeCode || row.store_code ? String(row.storeCode || row.store_code) : undefined,
    countryCode: String(row.country || row.countryCode || row.country_code || 'NG'),
    currencyCode: String(row.currency || row.currencyCode || row.currency_code || 'NGN'),
    dateFormat: 'DD/MM/YYYY',
    paperSize: 'A4',
    taxLabel: String(row.taxLabel || row.tax_label || 'VAT'),
    taxIdLabel: String(row.taxIdLabel || row.tax_id_label || 'TIN'),
    taxRatePercent: Number(row.taxRatePercent ?? row.tax_rate_percent ?? 7.5),
    taxMode: 'exclusive',
    defaultBranchId: String(row.defaultBranchId || row.default_branch_id || 'main'),
    categories: ['General'],
    brands: [],
    primaryEmail: ownerEmail || undefined,
    ownerEmail: ownerEmail || undefined,
    owner_email: ownerEmail || undefined,
    created_by_email: createdByEmail || undefined,
    ownerUid: String(row.ownerUid || ownerEmail || '') || undefined,
    createdAt: row.created_at
      ? new Date(String(row.created_at)).getTime()
      : Number(row.createdAt) || Date.now(),
  };
}

export function detectPreferredCloudBackend(): CloudBackendType {
  return 'firestore';
}

export function setPreferredCloudBackend(_backend: CloudBackendType): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BACKEND_PREF_STORAGE_KEY, 'firestore');
    } catch {
      // ignore
    }
  }
}

function createFirestoreAdapter(): DatabaseAdapter {
  return {
    backend: 'firestore',

    async getAuthorizedBusinesses({ userEmail, userUid, assignedBusinessId, isStaffLocked }) {
      const db = getFirebaseDb();
      if (!db) return [];
      const cleanEmail = normalizeAuthEmail(userEmail);
      const cleanUid = String(userUid || '').trim();

      try {
        if (isStaffLocked) {
          if (!assignedBusinessId) return [];
          const cleanBizId = sanitizeFirestoreDocId(assignedBusinessId);
          const snap = await getDoc(doc(db, 'businesses', cleanBizId));
          if (!snap.exists()) return [];
          return [mapRemoteBusinessRowToEntity(snap.data() as Record<string, unknown>)];
        }

        if (!cleanEmail && !cleanUid) return [];

        const results = new Map<string, BusinessEntity>();
        const matchesOwner = (rawData: Record<string, unknown>, entity: BusinessEntity): boolean => {
          if (cleanEmail) {
            const candidates = [
              normalizeAuthEmail(String(rawData.owner_email || '')),
              normalizeAuthEmail(String(rawData.ownerEmail || '')),
              normalizeAuthEmail(String(rawData.created_by_email || '')),
              normalizeAuthEmail(entity.primaryEmail || ''),
            ].filter(Boolean);
            if (candidates.length > 0) {
              return candidates.includes(cleanEmail);
            }
          }
          if (cleanUid) {
            const members = Array.isArray(rawData.memberUids) ? (rawData.memberUids as string[]) : [];
            return (
              rawData.ownerId === cleanUid ||
              rawData.ownerUid === cleanUid ||
              members.includes(cleanUid)
            );
          }
          return false;
        };

        const queryTasks: Array<Promise<{ docs: Array<{ data: () => unknown }> }>> = [];

        if (cleanUid) {
          queryTasks.push(
            getDocs(query(collection(db, 'businesses'), where('memberUids', 'array-contains', cleanUid), limit(25))) as any,
            getDocs(query(collection(db, 'businesses'), where('ownerId', '==', cleanUid), limit(25))) as any,
            getDocs(query(collection(db, 'businesses'), where('ownerUid', '==', cleanUid), limit(25))) as any
          );
        }

        if (cleanEmail) {
          queryTasks.push(
            getDocs(query(collection(db, 'businesses'), where('ownerEmail', '==', cleanEmail), limit(25))) as any,
            getDocs(query(collection(db, 'businesses'), where('owner_email', '==', cleanEmail), limit(25))) as any,
            getDocs(query(collection(db, 'businesses'), where('created_by_email', '==', cleanEmail), limit(25))) as any
          );
        }

        if (queryTasks.length > 0) {
          const settled = await Promise.allSettled(queryTasks);
          for (const res of settled) {
            if (res.status === 'fulfilled') {
              for (const d of res.value.docs) {
                const rawData = d.data() as Record<string, unknown>;
                const entity = mapRemoteBusinessRowToEntity(rawData);
                if (matchesOwner(rawData, entity)) {
                  results.set(entity.id, entity);
                }
              }
            }
          }
        }

        if (results.size === 0 && assignedBusinessId) {
          const cleanBizId = sanitizeFirestoreDocId(assignedBusinessId);
          const snap = await getDoc(doc(db, 'businesses', cleanBizId));
          if (snap.exists()) {
            const rawData = snap.data() as Record<string, unknown>;
            const entity = mapRemoteBusinessRowToEntity(rawData);
            if (matchesOwner(rawData, entity)) {
              results.set(entity.id, entity);
            }
          }
        }

        return Array.from(results.values());
      } catch (err) {
        handleFirestoreError(err, 'list', 'businesses');
        return [];
      }
    },

    async upsertBusiness(biz) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      const cleanBizId = sanitizeFirestoreDocId(biz.id);
      try {
        const ownerEmail =
          normalizeAuthEmail(
            biz.owner_email || biz.ownerEmail || biz.created_by_email || biz.primaryEmail || ''
          ) || `${cleanBizId}@mbiteos.local`;
        const createdByEmail =
          normalizeAuthEmail(biz.created_by_email || ownerEmail) || ownerEmail;
        const resolvedOwnerUid = String(biz.ownerUid || ownerEmail).slice(0, 160);
        const rawMembers = Array.isArray((biz as unknown as Record<string, unknown>).memberUids)
          ? ((biz as unknown as Record<string, unknown>).memberUids as string[])
          : [];
        const memberUids = Array.from(
          new Set([...rawMembers, ...(biz.ownerUid ? [String(biz.ownerUid)] : [])].filter(Boolean))
        ).slice(0, 50);
        const nowIso = new Date().toISOString();
        const createdIso = new Date(biz.createdAt || Date.now()).toISOString();
        await setDoc(
          doc(db, 'businesses', cleanBizId),
          stripUndefinedValues({
            id: cleanBizId,
            name: String(biz.name || 'My Store').slice(0, 160),
            ownerEmail,
            owner_email: ownerEmail,
            created_by_email: createdByEmail,
            ownerId: resolvedOwnerUid,
            ownerUid: resolvedOwnerUid,
            memberUids,
            storeCode: biz.storeCode ? String(biz.storeCode).slice(0, 64) : undefined,
            store_code: biz.storeCode ? String(biz.storeCode).slice(0, 64) : undefined,
            businessType: biz.businessType ? String(biz.businessType).slice(0, 64) : undefined,
            currencyCode: String(biz.currencyCode || 'NGN').slice(0, 8),
            currency: String(biz.currencyCode || 'NGN').slice(0, 8),
            countryCode: String(biz.countryCode || 'NG').slice(0, 8),
            country: String(biz.countryCode || 'NG').slice(0, 8),
            defaultBranchId: sanitizeFirestoreDocId(biz.defaultBranchId || 'main'),
            default_branch_id: sanitizeFirestoreDocId(biz.defaultBranchId || 'main'),
            created_at: createdIso,
            updatedAt: nowIso,
            updated_at: nowIso,
          }),
          { merge: true }
        );
        return { ok: true };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', `businesses/${cleanBizId}`);
        return { ok: false, error: info.error };
      }
    },

    async upsertProductsBatch({ products, businessId, branchId, ownerEmail }) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, count: 0, error: 'Firestore not initialized' };
      if (products.length === 0) return { ok: true, count: 0 };

      try {
        const CHUNK_SIZE = 400;
        for (let i = 0; i < products.length; i += CHUNK_SIZE) {
          const chunk = products.slice(i, i + CHUNK_SIZE);
          const batch = writeBatch(db);
          for (const p of chunk) {
            const row = sanitizeProductCloudRow({ product: p, businessId, branchId, ownerEmail });
            batch.set(doc(db, 'products', String(row.id)), row, { merge: true });
          }
          await batch.commit();
        }
        return { ok: true, count: products.length };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', 'products');
        return { ok: false, count: 0, error: info.error };
      }
    },

    async appendStockLedger(entry) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      const cleanId = sanitizeFirestoreDocId(entry.id);
      const cleanBizId = sanitizeFirestoreDocId(entry.businessId);
      const cleanBranchId = sanitizeFirestoreDocId(entry.branchId || 'main');
      const cleanProdId = sanitizeFirestoreDocId(entry.productId);
      const createdAt = entry.createdAt || new Date().toISOString();
      try {
        await setDoc(
          doc(db, 'stock_ledger', cleanId),
          stripUndefinedValues({
            id: cleanId,
            businessId: cleanBizId,
            business_id: cleanBizId,
            branchId: cleanBranchId,
            branch_id: cleanBranchId,
            productId: cleanProdId,
            product_id: cleanProdId,
            sku: entry.sku ? String(entry.sku).slice(0, 64) : undefined,
            deltaQty: Math.round(Number(entry.deltaQty) || 0),
            delta_qty: Math.round(Number(entry.deltaQty) || 0),
            beforeQty: Math.round(Number(entry.beforeQty) || 0),
            before_qty: Math.round(Number(entry.beforeQty) || 0),
            afterQty: Math.round(Number(entry.afterQty) || 0),
            after_qty: Math.round(Number(entry.afterQty) || 0),
            reason: String(entry.reason || 'Adjustment').slice(0, 240),
            actorName: entry.actorName ? String(entry.actorName).slice(0, 120) : undefined,
            createdAt,
            created_at: createdAt,
          })
        );
        return { ok: true };
      } catch (err) {
        const info = handleFirestoreError(err, 'create', `stock_ledger/${cleanId}`);
        return { ok: false, error: info.error };
      }
    },

    async recordPosSaleAtomic(payload) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      const cleanSaleId = sanitizeFirestoreDocId(payload.p_sale_id);
      const cleanBizId = sanitizeFirestoreDocId(payload.p_business_id);
      const cleanBranchId = sanitizeFirestoreDocId(payload.p_branch_id || 'main');
      const cashierEmail = normalizeAuthEmail(payload.p_cashier_email);
      const nowIso = new Date().toISOString();

      try {
        let duplicate = false;
        await runTransaction(db, async (tx) => {
          const saleRef = doc(db, 'sales', cleanSaleId);
          const existingSale = await tx.get(saleRef);
          if (existingSale.exists()) {
            duplicate = true;
            return;
          }

          const prodSnaps = await Promise.all(
            payload.p_items.map(async (item) => {
              const cleanProdId = sanitizeFirestoreDocId(item.product_id);
              const prodRef = doc(db, 'products', cleanProdId);
              const prodSnap = await tx.get(prodRef);
              return { item, cleanProdId, prodRef, prodSnap };
            })
          );

          for (const { item, cleanProdId, prodRef, prodSnap } of prodSnaps) {
            if (prodSnap.exists()) {
              const currQty = Number(prodSnap.data()?.stockQty ?? prodSnap.data()?.stock_qty ?? 0);
              const nextQty = Math.max(0, currQty - Math.max(0, Number(item.qty) || 0));
              tx.set(
                prodRef,
                { stockQty: nextQty, stock_qty: nextQty, updatedAt: nowIso, updated_at: nowIso },
                { merge: true }
              );
              const ledId = sanitizeFirestoreDocId(`${cleanSaleId}_${cleanProdId}`);
              tx.set(doc(db, 'stock_ledger', ledId), {
                id: ledId,
                businessId: cleanBizId,
                business_id: cleanBizId,
                branchId: cleanBranchId,
                branch_id: cleanBranchId,
                productId: cleanProdId,
                product_id: cleanProdId,
                deltaQty: -Math.abs(Math.round(Number(item.qty) || 0)),
                delta_qty: -Math.abs(Math.round(Number(item.qty) || 0)),
                beforeQty: currQty,
                before_qty: currQty,
                afterQty: nextQty,
                after_qty: nextQty,
                reason: 'POS Sale',
                createdAt: nowIso,
                created_at: nowIso,
              });
            }
          }

          tx.set(saleRef, {
            id: cleanSaleId,
            businessId: cleanBizId,
            business_id: cleanBizId,
            branchId: cleanBranchId,
            branch_id: cleanBranchId,
            cashierEmail,
            cashier_email: cashierEmail,
            totalAmount: Number(payload.p_total_amount) || 0,
            total_amount: Number(payload.p_total_amount) || 0,
            paymentMethod: String(payload.p_payment_method || 'cash').slice(0, 32),
            payment_method: String(payload.p_payment_method || 'cash').slice(0, 32),
            items: payload.p_items.slice(0, 200),
            synced: true,
            createdAt: nowIso,
            created_at: nowIso,
            updatedAt: nowIso,
          });
        });
        return { ok: true, idempotentDuplicate: duplicate };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', `sales/${cleanSaleId}`);
        return { ok: false, error: info.error };
      }
    },

    async pullBusinessProducts(businessId) {
      const db = getFirebaseDb();
      if (!db || !businessId) return [];
      const cleanBizId = sanitizeFirestoreDocId(businessId);
      try {
        const [camelSnap, snakeSnap, subCatalogSnap] = await Promise.allSettled([
          getDocs(query(collection(db, 'products'), where('businessId', '==', cleanBizId), limit(500))),
          getDocs(query(collection(db, 'products'), where('business_id', '==', cleanBizId), limit(500))),
          getDocs(query(collection(db, 'businesses', cleanBizId, 'catalog'), limit(500))),
        ]);
        const byId = new Map<string, Product>();
        const allDocs = [
          ...(camelSnap.status === 'fulfilled' ? camelSnap.value.docs : []),
          ...(snakeSnap.status === 'fulfilled' ? snakeSnap.value.docs : []),
          ...(subCatalogSnap.status === 'fulfilled' ? subCatalogSnap.value.docs : []),
        ];
        for (const d of allDocs) {
          const p = reconstructProductFromAdapterRow(d.data() as Record<string, unknown>, cleanBizId);
          if (p) byId.set(p.id, p);
        }
        return Array.from(byId.values());
      } catch (err) {
        handleFirestoreError(err, 'list', 'products');
        return [];
      }
    },

    subscribeBusinessProducts(businessId, onProductsChanged) {
      const db = getFirebaseDb();
      if (!db || !businessId) return () => {};
      const cleanBizId = sanitizeFirestoreDocId(businessId);
      try {
        const q = query(collection(db, 'products'), where('business_id', '==', cleanBizId));
        return onSnapshot(
          q,
          (snap) => {
            const items = snap.docs
              .map((d) => reconstructProductFromAdapterRow(d.data() as Record<string, unknown>, cleanBizId))
              .filter((p): p is Product => Boolean(p));
            if (items.length > 0) onProductsChanged(items);
          },
          (err) => {
            handleFirestoreError(err, 'list', 'products');
          }
        );
      } catch {
        return () => {};
      }
    },
  };
}

export function subscribeBusinessCollectionRealtime<T = Record<string, unknown>>(
  collectionName: 'sales' | 'stock_ledger' | 'app_users' | 'products',
  businessId: string,
  onDocsChanged: (rows: T[]) => void
): () => void {
  const db = getFirebaseDb();
  if (!db || !businessId) return () => {};
  const cleanBizId = sanitizeFirestoreDocId(businessId);
  try {
    const q = query(collection(db, collectionName), where('business_id', '==', cleanBizId), limit(250));
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as T);
        onDocsChanged(rows);
      },
      (err) => {
        handleFirestoreError(err, 'list', collectionName);
      }
    );
  } catch {
    return () => {};
  }
}

export function getDatabaseAdapter(_overrideBackend?: CloudBackendType): DatabaseAdapter {
  return createFirestoreAdapter();
}

export async function runMultiBackendDiagnostics(): Promise<MultiBackendDiagnosticsReport> {
  const fbDiag = getFirebaseEnvDiagnostics();
  const fbResult = fbDiag.configured
    ? await testFirestoreConnection()
    : { ok: false, latencyMs: 0, message: 'Firebase configuration missing.' };

  return {
    activeBackend: 'firestore',
    checkedAt: Date.now(),
    backends: [
      {
        backend: 'firestore',
        label: 'Firebase / Cloud Firestore',
        configured: fbDiag.configured,
        connected: fbResult.ok,
        latencyMs: fbResult.latencyMs,
        message: fbResult.message,
        details: {
          projectId: fbDiag.projectId,
          databaseId: fbDiag.databaseId,
          source: fbDiag.source,
        },
      },
    ],
  };
}
