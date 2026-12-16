import {
  collection,
  doc,
  getDocs,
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
import {
  getActiveSupabaseConfig,
  getSupabaseEnvDiagnostics,
  supabase,
} from '../lib/supabase';
import type { BusinessEntity, Product } from '../types/paysync';
import {
  deriveCanonicalBusinessIdFromEmail,
  normalizeAuthEmail,
} from '../utils/authPersistenceLogic';

export type CloudBackendType = 'supabase' | 'firestore' | 'cloud_sql';

export interface CloudSqlHttpsBridgeConfig {
  apiUrl: string;
  apiKey: string;
}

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

function readViteOrProc(key: string): string {
  try {
    const val = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env?.[key];
    if (val && String(val).trim()) return String(val).trim();
  } catch {
    // non-vite runtime
  }
  try {
    if (typeof process !== 'undefined' && process.env?.[key]) {
      return String(process.env[key]).trim();
    }
  } catch {
    // ignore
  }
  return '';
}

export function getCloudSqlHttpsBridgeConfig(): CloudSqlHttpsBridgeConfig | null {
  const apiUrl = readViteOrProc('VITE_CLOUD_SQL_API_URL').replace(/\/$/, '');
  const apiKey = readViteOrProc('VITE_CLOUD_SQL_API_KEY');
  if (!apiUrl || !apiKey) return null;
  try {
    const parsed = new URL(apiUrl);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }
    return { apiUrl, apiKey };
  } catch {
    return null;
  }
}

export function sanitizeProductCloudRow(params: {
  product: Product;
  businessId: string;
  branchId: string;
  ownerEmail?: string;
}): Record<string, unknown> {
  const { product, businessId, branchId, ownerEmail } = params;
  const sku = String(product.sku || product.id || 'SKU-ITEM').trim();
  const barcode =
    product.barcode && String(product.barcode).trim()
      ? String(product.barcode).trim()
      : sku || null;

  const serials = Array.isArray(product.deviceUnits)
    ? product.deviceUnits
        .filter((u) => u.status === 'available')
        .map((u) => u.imei || u.serialNumber || '')
        .filter(Boolean)
    : [];

  const row: Record<string, unknown> = {
    id: String(product.id).trim(),
    business_id: String(businessId || product.businessId || 'biz_default').trim(),
    branch_id: String(product.branchId || branchId || 'main').trim(),
    sku,
    barcode,
    name: String(product.name || 'Product').trim().slice(0, 200),
    category: String(product.category || 'General').trim().slice(0, 120),
    cost_price: Number(product.costPrice) || 0,
    retail_price: Number(product.sellingPrice ?? product.price) || 0,
    wholesale_price: Number(product.wholesalePrice ?? product.sellingPrice ?? product.price) || 0,
    stock_qty: Math.round(Number(product.stock) || 0),
    carton_size: Math.max(1, Math.round(Number(product.unitsPerBulk ?? product.cartonRatio) || 1)),
    serials,
    updated_at: new Date().toISOString(),
  };

  const cleanOwnerEmail = normalizeAuthEmail(ownerEmail || '');
  if (cleanOwnerEmail) {
    row.owner_email = cleanOwnerEmail;
  }

  return stripUndefinedValues(row);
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

  const retailPrice = Number(row.retailPrice ?? row.retail_price ?? row.price) || 0;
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
  };
}

export function mapRemoteBusinessRowToEntity(row: Record<string, unknown>): BusinessEntity {
  const ownerEmail = normalizeAuthEmail(
    String(row.owner_email || row.ownerEmail || row.primaryEmail || '')
  );
  const id = String(
    row.id || row.business_id || (ownerEmail ? deriveCanonicalBusinessIdFromEmail(ownerEmail) : 'biz_default')
  ).trim();
  const name = String(row.name || row.businessName || 'My Business').trim();
  return {
    id,
    name,
    domain: String(row.domain || `${id}.mbiteos.com`),
    businessType: (String(row.businessType || row.business_type || 'general_retail') as BusinessEntity['businessType']),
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
    ownerUid: ownerEmail || undefined,
    createdAt: row.created_at
      ? new Date(String(row.created_at)).getTime()
      : Number(row.createdAt) || Date.now(),
  };
}

export function detectPreferredCloudBackend(): CloudBackendType {
  const hasSupa = Boolean(getActiveSupabaseConfig());
  const hasCloudSql = Boolean(getCloudSqlHttpsBridgeConfig());
  const hasFirestore = getFirebaseEnvDiagnostics().configured;

  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(BACKEND_PREF_STORAGE_KEY) as CloudBackendType | null;
      if (saved === 'supabase' && hasSupa) return 'supabase';
      if (saved === 'firestore' && hasFirestore) return 'firestore';
      if (saved === 'cloud_sql' && hasCloudSql) return 'cloud_sql';
    } catch {
      // ignore
    }
  }

  if (hasSupa) return 'supabase';
  if (hasFirestore) return 'firestore';
  if (hasCloudSql) return 'cloud_sql';
  return 'supabase';
}

export function setPreferredCloudBackend(backend: CloudBackendType): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BACKEND_PREF_STORAGE_KEY, backend);
    } catch {
      // ignore
    }
  }
}

async function postJsonWithTimeout(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  timeoutMs = 8000
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> | null; error?: string }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: parsed,
        error: String(parsed?.error || parsed?.message || `HTTP ${res.status}`),
      };
    }
    return { ok: true, status: res.status, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createSupabaseAdapter(): DatabaseAdapter {
  return {
    backend: 'supabase',
    async getAuthorizedBusinesses({ userEmail, assignedBusinessId, isStaffLocked }) {
      const cleanEmail = normalizeAuthEmail(userEmail);
      if (!cleanEmail && !assignedBusinessId) return [];

      if (typeof window !== 'undefined') {
        const res = await postJsonWithTimeout('/api/cloud/businesses/authorized', {
          userEmail: cleanEmail,
          assignedBusinessId,
          isStaffLocked: Boolean(isStaffLocked),
        });
        if (res.ok && res.data && Array.isArray(res.data.businesses)) {
          return (res.data.businesses as Record<string, unknown>[]).map(mapRemoteBusinessRowToEntity);
        }
      }

      if (supabase) {
        if (isStaffLocked && assignedBusinessId) {
          const { data } = await supabase
            .from('businesses')
            .select('*')
            .eq('id', assignedBusinessId)
            .limit(1);
          return Array.isArray(data)
            ? (data as Record<string, unknown>[]).map(mapRemoteBusinessRowToEntity)
            : [];
        }
        if (cleanEmail) {
          const { data: rpcData, error: rpcErr } = await supabase.rpc('get_authorized_businesses', {
            p_user_email: cleanEmail,
          });
          if (!rpcErr && Array.isArray(rpcData)) {
            return (rpcData as Record<string, unknown>[]).map(mapRemoteBusinessRowToEntity);
          }
          const { data } = await supabase
            .from('businesses')
            .select('*')
            .ilike('owner_email', cleanEmail)
            .limit(25);
          return Array.isArray(data)
            ? (data as Record<string, unknown>[]).map(mapRemoteBusinessRowToEntity)
            : [];
        }
      }
      return [];
    },

    async upsertBusiness(biz) {
      const ownerEmail = normalizeAuthEmail(biz.primaryEmail || biz.ownerUid || '');
      const row = stripUndefinedValues({
        id: biz.id,
        name: biz.name,
        owner_email: ownerEmail || `${biz.id}@mbiteos.local`,
        currency: biz.currencyCode || 'NGN',
        country: biz.countryCode || 'NG',
        created_at: new Date(biz.createdAt || Date.now()).toISOString(),
      });

      if (typeof window !== 'undefined') {
        const res = await postJsonWithTimeout('/api/cloud/sync/upsert', {
          table: 'businesses',
          rows: [row],
        });
        if (res.ok) return { ok: true };
        if (res.status !== 404) {
          return { ok: false, error: res.error || 'Failed to sync business' };
        }
      }
      if (supabase) {
        const { error } = await supabase.from('businesses').upsert(row);
        return error ? { ok: false, error: error.message } : { ok: true };
      }
      return { ok: false, error: 'Supabase not configured' };
    },

    async upsertProductsBatch({ products, businessId, branchId, ownerEmail }) {
      if (products.length === 0) return { ok: true, count: 0 };
      const rows = products.map((product) =>
        sanitizeProductCloudRow({ product, businessId, branchId, ownerEmail })
      );

      if (typeof window !== 'undefined') {
        const res = await postJsonWithTimeout('/api/cloud/sync/upsert', {
          table: 'products',
          rows,
        });
        if (res.ok) return { ok: true, count: rows.length };
        if (res.status !== 404) {
          return { ok: false, count: 0, error: res.error || 'Product cloud upsert failed' };
        }
      }
      if (supabase) {
        const { error } = await supabase.from('products').upsert(rows);
        if (error) return { ok: false, count: 0, error: error.message };
        return { ok: true, count: rows.length };
      }
      return { ok: false, count: 0, error: 'Supabase not configured' };
    },

    async appendStockLedger(entry) {
      const row = stripUndefinedValues({
        id: entry.id,
        business_id: entry.businessId,
        branch_id: entry.branchId || 'main',
        product_id: entry.productId,
        delta_qty: Math.round(entry.deltaQty),
        before_qty: Math.round(entry.beforeQty),
        after_qty: Math.round(entry.afterQty),
        reason: entry.reason,
        reference_id: entry.sku || entry.id,
        created_at: entry.createdAt || new Date().toISOString(),
      });

      if (typeof window !== 'undefined') {
        const res = await postJsonWithTimeout('/api/cloud/sync/upsert', {
          table: 'stock_ledger',
          rows: [row],
        });
        if (res.ok) return { ok: true };
        if (res.status !== 404) return { ok: false, error: res.error };
      }
      if (supabase) {
        const { error } = await supabase.from('stock_ledger').upsert(row);
        return error ? { ok: false, error: error.message } : { ok: true };
      }
      return { ok: false, error: 'Supabase not configured' };
    },

    async recordPosSaleAtomic(payload) {
      if (typeof window !== 'undefined') {
        const res = await postJsonWithTimeout('/api/cloud/sales/record', payload);
        if (res.ok) {
          return {
            ok: true,
            idempotentDuplicate: Boolean(res.data?.idempotentDuplicate),
          };
        }
        if (res.status !== 404) {
          return { ok: false, error: res.error || 'Atomic sale RPC failed' };
        }
      }
      if (supabase) {
        const { data, error } = await supabase.rpc('record_pos_sale', payload);
        if (error) return { ok: false, error: error.message };
        const rec = data as { idempotent_duplicate?: boolean } | null;
        return { ok: true, idempotentDuplicate: Boolean(rec?.idempotent_duplicate) };
      }
      return { ok: false, error: 'Supabase not configured' };
    },

    async pullBusinessProducts(businessId) {
      if (!businessId) return [];
      if (typeof window !== 'undefined') {
        try {
          const qs = new URLSearchParams({ table: 'products', businessId });
          const res = await fetch(`/api/cloud/sync/pull?${qs.toString()}`);
          if (res.ok) {
            const body = (await res.json()) as { ok?: boolean; rows?: Record<string, unknown>[] };
            if (body.ok && Array.isArray(body.rows)) {
              return body.rows
                .map((r) => reconstructProductFromAdapterRow(r, businessId))
                .filter((p): p is Product => Boolean(p));
            }
          }
        } catch {
          // fallback below
        }
      }
      if (supabase) {
        const { data } = await supabase
          .from('products')
          .select('*')
          .eq('business_id', businessId)
          .limit(300);
        if (Array.isArray(data)) {
          return (data as Record<string, unknown>[])
            .map((r) => reconstructProductFromAdapterRow(r, businessId))
            .filter((p): p is Product => Boolean(p));
        }
      }
      return [];
    },

    subscribeBusinessProducts(businessId, onProductsChanged) {
      if (!businessId || !supabase || typeof window === 'undefined') return () => {};
      try {
        const channel = supabase
          .channel(`mbite-products-${businessId}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'products',
              filter: `business_id=eq.${businessId}`,
            },
            () => {
              void this.pullBusinessProducts(businessId).then((items) => {
                if (items.length > 0) onProductsChanged(items);
              });
            }
          )
          .subscribe();
        return () => {
          void supabase?.removeChannel(channel);
        };
      } catch {
        return () => {};
      }
    },
  };
}

function createFirestoreAdapter(): DatabaseAdapter {
  return {
    backend: 'firestore',
    async getAuthorizedBusinesses({ userEmail, assignedBusinessId, isStaffLocked }) {
      const db = getFirebaseDb();
      if (!db) return [];
      const cleanEmail = normalizeAuthEmail(userEmail);
      try {
        const q =
          isStaffLocked && assignedBusinessId
            ? query(collection(db, 'businesses'), where('id', '==', assignedBusinessId))
            : query(collection(db, 'businesses'), where('ownerEmail', '==', cleanEmail));
        const snap = await getDocs(q);
        return snap.docs.map((d) => mapRemoteBusinessRowToEntity(d.data() as Record<string, unknown>));
      } catch (err) {
        handleFirestoreError(err, 'list', 'businesses');
        return [];
      }
    },

    async upsertBusiness(biz) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      try {
        const ownerEmail = normalizeAuthEmail(biz.primaryEmail || biz.ownerUid || '');
        await setDoc(
          doc(db, 'businesses', biz.id),
          stripUndefinedValues({
            id: biz.id,
            name: biz.name,
            ownerEmail,
            ownerUid: biz.ownerUid || ownerEmail,
            currencyCode: biz.currencyCode || 'NGN',
            countryCode: biz.countryCode || 'NG',
            defaultBranchId: biz.defaultBranchId || 'main',
            updatedAt: new Date().toISOString(),
          }),
          { merge: true }
        );
        return { ok: true };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', `businesses/${biz.id}`);
        return { ok: false, error: info.error };
      }
    },

    async upsertProductsBatch({ products, businessId, branchId, ownerEmail }) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, count: 0, error: 'Firestore not initialized' };
      try {
        const batch = writeBatch(db);
        for (const p of products) {
          const row = sanitizeProductCloudRow({ product: p, businessId, branchId, ownerEmail });
          batch.set(
            doc(db, 'products', p.id),
            {
              ...row,
              businessId,
              branchId: row.branch_id,
              ownerEmail: row.owner_email || null,
              stockQty: row.stock_qty,
              retailPrice: row.retail_price,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        }
        await batch.commit();
        return { ok: true, count: products.length };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', 'products');
        return { ok: false, count: 0, error: info.error };
      }
    },

    async appendStockLedger(entry) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      try {
        await setDoc(doc(db, 'stock_ledger', entry.id), {
          ...entry,
          createdAt: entry.createdAt || new Date().toISOString(),
        });
        return { ok: true };
      } catch (err) {
        const info = handleFirestoreError(err, 'create', `stock_ledger/${entry.id}`);
        return { ok: false, error: info.error };
      }
    },

    async recordPosSaleAtomic(payload) {
      const db = getFirebaseDb();
      if (!db) return { ok: false, error: 'Firestore not initialized' };
      try {
        let duplicate = false;
        await runTransaction(db, async (tx) => {
          const saleRef = doc(db, 'sales', payload.p_sale_id);
          const existingSale = await tx.get(saleRef);
          if (existingSale.exists()) {
            duplicate = true;
            return;
          }

          for (const item of payload.p_items) {
            const prodRef = doc(db, 'products', item.product_id);
            const prodSnap = await tx.get(prodRef);
            if (prodSnap.exists()) {
              const currQty = Number(prodSnap.data()?.stockQty ?? prodSnap.data()?.stock_qty ?? 0);
              const nextQty = Math.max(0, currQty - Math.max(0, item.qty));
              tx.set(
                prodRef,
                { stockQty: nextQty, stock_qty: nextQty, updatedAt: new Date().toISOString() },
                { merge: true }
              );
              const ledRef = doc(db, 'stock_ledger', `${payload.p_sale_id}_${item.product_id}`);
              tx.set(ledRef, {
                id: `${payload.p_sale_id}_${item.product_id}`,
                businessId: payload.p_business_id,
                branchId: payload.p_branch_id,
                productId: item.product_id,
                deltaQty: -Math.abs(item.qty),
                beforeQty: currQty,
                afterQty: nextQty,
                reason: 'POS Sale',
                createdAt: new Date().toISOString(),
              });
            }
          }

          tx.set(saleRef, {
            id: payload.p_sale_id,
            businessId: payload.p_business_id,
            branchId: payload.p_branch_id,
            cashierEmail: normalizeAuthEmail(payload.p_cashier_email),
            totalAmount: payload.p_total_amount,
            paymentMethod: payload.p_payment_method,
            items: payload.p_items,
            createdAt: new Date().toISOString(),
          });
        });
        return { ok: true, idempotentDuplicate: duplicate };
      } catch (err) {
        const info = handleFirestoreError(err, 'write', `sales/${payload.p_sale_id}`);
        return { ok: false, error: info.error };
      }
    },

    async pullBusinessProducts(businessId) {
      const db = getFirebaseDb();
      if (!db || !businessId) return [];
      try {
        const q = query(collection(db, 'products'), where('businessId', '==', businessId));
        const snap = await getDocs(q);
        return snap.docs
          .map((d) => reconstructProductFromAdapterRow(d.data() as Record<string, unknown>, businessId))
          .filter((p): p is Product => Boolean(p));
      } catch (err) {
        handleFirestoreError(err, 'list', 'products');
        return [];
      }
    },

    subscribeBusinessProducts(businessId, onProductsChanged) {
      const db = getFirebaseDb();
      if (!db || !businessId) return () => {};
      try {
        const q = query(collection(db, 'products'), where('businessId', '==', businessId));
        return onSnapshot(
          q,
          (snap) => {
            const items = snap.docs
              .map((d) => reconstructProductFromAdapterRow(d.data() as Record<string, unknown>, businessId))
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

function createCloudSqlHttpsAdapter(): DatabaseAdapter {
  const headers = (): Record<string, string> => {
    const cfg = getCloudSqlHttpsBridgeConfig();
    return cfg ? { Authorization: `Bearer ${cfg.apiKey}`, 'x-api-key': cfg.apiKey } : {};
  };

  return {
    backend: 'cloud_sql',
    async getAuthorizedBusinesses({ userEmail, assignedBusinessId, isStaffLocked }) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg) return [];
      const res = await postJsonWithTimeout(
        `${cfg.apiUrl}/rpc/get_authorized_businesses`,
        {
          p_user_email: normalizeAuthEmail(userEmail),
          assigned_business_id: assignedBusinessId,
          is_staff_locked: Boolean(isStaffLocked),
        },
        headers()
      );
      if (res.ok && res.data && Array.isArray(res.data.businesses)) {
        return (res.data.businesses as Record<string, unknown>[]).map(mapRemoteBusinessRowToEntity);
      }
      return [];
    },

    async upsertBusiness(biz) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg) return { ok: false, error: 'Cloud SQL HTTPS Bridge not configured' };
      const res = await postJsonWithTimeout(
        `${cfg.apiUrl}/tables/businesses/upsert`,
        {
          rows: [
            stripUndefinedValues({
              id: biz.id,
              name: biz.name,
              owner_email: normalizeAuthEmail(biz.primaryEmail || biz.ownerUid || ''),
              currency: biz.currencyCode || 'NGN',
              country: biz.countryCode || 'NG',
            }),
          ],
        },
        headers()
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },

    async upsertProductsBatch({ products, businessId, branchId, ownerEmail }) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg) return { ok: false, count: 0, error: 'Cloud SQL HTTPS Bridge not configured' };
      const rows = products.map((product) =>
        sanitizeProductCloudRow({ product, businessId, branchId, ownerEmail })
      );
      const res = await postJsonWithTimeout(
        `${cfg.apiUrl}/tables/products/upsert`,
        { rows },
        headers()
      );
      return res.ok
        ? { ok: true, count: rows.length }
        : { ok: false, count: 0, error: res.error || 'Cloud SQL product upsert failed' };
    },

    async appendStockLedger(entry) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg) return { ok: false, error: 'Cloud SQL HTTPS Bridge not configured' };
      const res = await postJsonWithTimeout(
        `${cfg.apiUrl}/tables/stock_ledger/upsert`,
        { rows: [entry] },
        headers()
      );
      return res.ok ? { ok: true } : { ok: false, error: res.error };
    },

    async recordPosSaleAtomic(payload) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg) return { ok: false, error: 'Cloud SQL HTTPS Bridge not configured' };
      const res = await postJsonWithTimeout(
        `${cfg.apiUrl}/rpc/record_pos_sale`,
        payload,
        headers()
      );
      if (!res.ok) return { ok: false, error: res.error || 'Cloud SQL sale RPC failed' };
      return {
        ok: true,
        idempotentDuplicate: Boolean(res.data?.idempotent_duplicate),
      };
    },

    async pullBusinessProducts(businessId) {
      const cfg = getCloudSqlHttpsBridgeConfig();
      if (!cfg || !businessId) return [];
      try {
        const res = await fetch(
          `${cfg.apiUrl}/tables/products?business_id=${encodeURIComponent(businessId)}`,
          { headers: headers() }
        );
        if (!res.ok) return [];
        const data = (await res.json()) as { rows?: Record<string, unknown>[] };
        if (!Array.isArray(data.rows)) return [];
        return data.rows
          .map((r) => reconstructProductFromAdapterRow(r, businessId))
          .filter((p): p is Product => Boolean(p));
      } catch {
        return [];
      }
    },

    subscribeBusinessProducts(businessId, onProductsChanged) {
      if (typeof window === 'undefined' || !businessId) return () => {};
      const poll = () => {
        void this.pullBusinessProducts(businessId).then((items) => {
          if (items.length > 0) onProductsChanged(items);
        });
      };
      const timer = window.setInterval(poll, 15000);
      window.addEventListener('focus', poll);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', poll);
      };
    },
  };
}

export function getDatabaseAdapter(overrideBackend?: CloudBackendType): DatabaseAdapter {
  const active = overrideBackend || detectPreferredCloudBackend();
  if (active === 'firestore') return createFirestoreAdapter();
  if (active === 'cloud_sql') return createCloudSqlHttpsAdapter();
  return createSupabaseAdapter();
}

export async function runMultiBackendDiagnostics(): Promise<MultiBackendDiagnosticsReport> {
  const activeBackend = detectPreferredCloudBackend();
  const supaDiag = getSupabaseEnvDiagnostics();
  const supaCfg = getActiveSupabaseConfig();
  const fbDiag = getFirebaseEnvDiagnostics();
  const cloudSqlCfg = getCloudSqlHttpsBridgeConfig();

  const supaStarted = Date.now();
  let supaConnected = false;
  let supaMsg = 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY.';
  if (supaCfg) {
    try {
      const healthRes =
        typeof window !== 'undefined'
          ? await fetch('/api/health', { cache: 'no-store' })
          : await fetch(`${supaCfg.supabaseUrl}/auth/v1/settings`, {
              headers: { apikey: supaCfg.supabaseAnonKey },
            });
      supaConnected = healthRes.ok;
      supaMsg = healthRes.ok
        ? 'Supabase PostgreSQL & Realtime endpoint active.'
        : `Supabase HTTP ${healthRes.status}`;
    } catch (err) {
      supaMsg = err instanceof Error ? err.message : 'Supabase check failed';
    }
  }
  const supaLatency = Date.now() - supaStarted;

  const fbResult = fbDiag.configured
    ? await testFirestoreConnection()
    : { ok: false, latencyMs: 0, message: 'Firebase environment / applet config missing.' };

  const csqlStarted = Date.now();
  let csqlConnected = false;
  let csqlMsg = 'Missing VITE_CLOUD_SQL_API_URL or VITE_CLOUD_SQL_API_KEY (HTTPS bridge).';
  if (cloudSqlCfg) {
    try {
      const res = await fetch(`${cloudSqlCfg.apiUrl}/health`, {
        headers: { Authorization: `Bearer ${cloudSqlCfg.apiKey}` },
      });
      csqlConnected = res.ok;
      csqlMsg = res.ok
        ? 'Google Cloud SQL HTTPS bridge responded.'
        : `Cloud SQL Bridge HTTP ${res.status}`;
    } catch (err) {
      csqlMsg = err instanceof Error ? err.message : 'Cloud SQL bridge unreachable';
    }
  }

  return {
    activeBackend,
    checkedAt: Date.now(),
    backends: [
      {
        backend: 'supabase',
        label: 'Supabase PostgreSQL (Primary)',
        configured: supaDiag.configured,
        connected: supaConnected,
        latencyMs: supaLatency,
        message: supaMsg,
        details: {
          urlLoaded: supaDiag.urlLoaded,
          anonKeyLoaded: supaDiag.anonKeyLoaded,
        },
      },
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
      {
        backend: 'cloud_sql',
        label: 'Google Cloud SQL (HTTPS Bridge)',
        configured: Boolean(cloudSqlCfg),
        connected: csqlConnected,
        latencyMs: Date.now() - csqlStarted,
        message: csqlMsg,
        details: {
          apiUrlLoaded: Boolean(cloudSqlCfg?.apiUrl),
          apiKeyLoaded: Boolean(cloudSqlCfg?.apiKey),
        },
      },
    ],
  };
}
