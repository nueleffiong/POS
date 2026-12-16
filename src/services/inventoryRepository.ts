import {
  getActiveSupabaseConfig,
  getSupabaseEnvDiagnostics,
  supabase,
} from '../lib/supabase';
import { deriveDeterministicUuid, normalizeAuthEmail } from '../utils/authPersistenceLogic';
import type { Branch, BusinessEntity, Product, StockAdjustment } from '../types/paysync';
import type { SecurityAuditEventRecord } from '../utils/securityHardeningLogic';

export type CloudBackendProvider = 'supabase_postgres' | 'indexeddb_local';

export type SyncEntityCollection =
  | 'businesses'
  | 'branches'
  | 'products'
  | 'stock_ledger'
  | 'audit_logs'
  | 'internal_admins'
  | 'owners'
  | 'users'
  | 'app_users'
  | 'staff_members'
  | 'field_agents'
  | 'store_codes'
  | 'sales'
  | 'shifts'
  | 'invoices'
  | 'expenses'
  | 'escrow_deals'
  | 'ledger_entries';

export interface PersistedProductDoc {
  id: string;
  businessId: string;
  branchId: string;
  ownerUid?: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  costPrice: number;
  retailPrice: number;
  wholesalePrice: number;
  stockQty: number;
  cartonSize: number;
  serials: string[];
  updatedAt: string;
  rawProduct: Product;
}

export interface PersistedStockLedgerDoc {
  id: string;
  businessId: string;
  branchId: string;
  ownerUid?: string;
  productId: string;
  sku: string;
  deltaQty: number;
  beforeQty: number;
  afterQty: number;
  reason: string;
  actorName: string;
  createdAt: string;
}

export interface OfflineSyncMutation {
  id: string;
  collection: SyncEntityCollection;
  docId: string;
  businessId: string;
  branchId: string;
  operation: 'upsert' | 'append';
  payload: Record<string, unknown>;
  createdAt: number;
  attempts: number;
  lastError?: string;
}

export interface CloudSyncStateSnapshot {
  provider: CloudBackendProvider;
  providerLabel: string;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  lastSyncedAt: number | null;
  lastError: string | null;
  lastConnectionCheckAt: number | null;
  connectionStatus: 'connected' | 'local_cache_only' | 'offline' | 'error';
}

const DB_NAME = 'MbiteOS_SupabaseCache_v1';
const DB_VERSION = 1;
const STORE_ENTITIES = 'entities';
const STORE_QUEUE = 'sync_queue';
const FALLBACK_CACHE_KEY = 'mbite_idb_cache_fallback_v1';
const FALLBACK_QUEUE_KEY = 'mbite_sync_queue';

export function sanitizeCloudId(raw: string, maxLen = 120): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'doc').slice(0, maxLen);
}

export function detectCloudBackendProvider(): {
  provider: CloudBackendProvider;
  providerLabel: string;
  hasSupabase: boolean;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
} {
  const supabaseCfg = getActiveSupabaseConfig();
  const hasSupabase = Boolean(supabaseCfg?.supabaseUrl && supabaseCfg?.supabaseAnonKey);

  if (hasSupabase && supabaseCfg) {
    return {
      provider: 'supabase_postgres',
      providerLabel: 'ONLINE & SYNCED (Supabase)',
      hasSupabase: true,
      supabaseUrl: supabaseCfg.supabaseUrl,
      supabaseAnonKey: supabaseCfg.supabaseAnonKey,
    };
  }
  return {
    provider: 'indexeddb_local',
    providerLabel: 'CONFIG REQUIRED',
    hasSupabase: false,
  };
}

export function formatCloudSyncBadgeState(snap: CloudSyncStateSnapshot): {
  label: string;
  color: string;
  status: 'connected' | 'offline' | 'config_required';
} {
  if (!snap.isOnline || snap.pendingCount > 0) {
    return {
      label: snap.pendingCount > 0 ? `OFFLINE · ${snap.pendingCount} QUEUED` : 'OFFLINE',
      color: '#F59E0B',
      status: 'offline',
    };
  }
  if (snap.provider === 'indexeddb_local' || snap.connectionStatus === 'local_cache_only') {
    return {
      label: 'CONFIG REQUIRED',
      color: '#EF4444',
      status: 'config_required',
    };
  }
  return {
    label: 'ONLINE & SYNCED (Supabase)',
    color: '#10B981',
    status: 'connected',
  };
}

let currentSyncState: CloudSyncStateSnapshot = (() => {
  const detected = detectCloudBackendProvider();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  return {
    provider: detected.provider,
    providerLabel: detected.providerLabel,
    isOnline,
    isSyncing: false,
    pendingCount: 0,
    lastSyncedAt: null,
    lastError: null,
    lastConnectionCheckAt: null,
    connectionStatus: !isOnline
      ? 'offline'
      : detected.provider === 'indexeddb_local'
      ? 'local_cache_only'
      : 'connected',
  };
})();

const syncListeners = new Set<(snap: CloudSyncStateSnapshot) => void>();

function notifySyncListeners(): void {
  const snapshot = { ...currentSyncState };
  syncListeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // ignore
    }
  });
}

export function getCloudSyncSnapshot(): CloudSyncStateSnapshot {
  return { ...currentSyncState };
}

export function subscribeCloudSyncState(
  cb: (snap: CloudSyncStateSnapshot) => void
): () => void {
  syncListeners.add(cb);
  cb({ ...currentSyncState });
  return () => {
    syncListeners.delete(cb);
  };
}

function getSafeStorage(): Storage | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const memoryEntityFallback = new Map<string, Record<string, unknown>>();
let memoryQueueFallback: OfflineSyncMutation[] = [];

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(STORE_ENTITIES)) {
          const store = database.createObjectStore(STORE_ENTITIES, { keyPath: 'storageKey' });
          store.createIndex('by_collection_biz', ['collection', 'businessId'], { unique: false });
        }
        if (!database.objectStoreNames.contains(STORE_QUEUE)) {
          database.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackEntities(): Record<string, Record<string, unknown>> {
  const storage = getSafeStorage();
  if (!storage) {
    const out: Record<string, Record<string, unknown>> = {};
    memoryEntityFallback.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }
  try {
    const raw = storage.getItem(FALLBACK_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Record<string, unknown>>) : {};
  } catch {
    return {};
  }
}

function writeFallbackEntities(map: Record<string, Record<string, unknown>>): void {
  const storage = getSafeStorage();
  if (!storage) {
    memoryEntityFallback.clear();
    Object.entries(map).forEach(([k, v]) => memoryEntityFallback.set(k, v));
    return;
  }
  try {
    storage.setItem(FALLBACK_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function readFallbackQueue(): OfflineSyncMutation[] {
  const storage = getSafeStorage();
  if (!storage) {
    return [...memoryQueueFallback];
  }
  try {
    const raw = storage.getItem(FALLBACK_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as OfflineSyncMutation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(queue: OfflineSyncMutation[]): void {
  const storage = getSafeStorage();
  if (!storage) {
    memoryQueueFallback = [...queue];
    return;
  }
  try {
    storage.setItem(FALLBACK_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
  }
}

export async function idbPutEntity(
  collectionName: SyncEntityCollection,
  docId: string,
  businessId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const storageKey = `${collectionName}:${businessId}:${docId}`;
  const wrapped = {
    storageKey,
    collection: collectionName,
    businessId,
    docId,
    payload,
    updatedAt: Date.now(),
  };

  const database = await openCacheDb();
  if (!database) {
    const map = readFallbackEntities();
    map[storageKey] = wrapped;
    writeFallbackEntities(map);
    return;
  }

  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(STORE_ENTITIES, 'readwrite');
      tx.objectStore(STORE_ENTITIES).put(wrapped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function idbReadCollection<T>(
  collectionName: SyncEntityCollection,
  businessId?: string
): Promise<T[]> {
  const database = await openCacheDb();
  if (!database) {
    const map = readFallbackEntities();
    return Object.values(map)
      .filter(
        (row) =>
          row.collection === collectionName &&
          (!businessId || row.businessId === businessId)
      )
      .map((row) => row.payload as T);
  }

  return new Promise<T[]>((resolve) => {
    try {
      const tx = database.transaction(STORE_ENTITIES, 'readonly');
      const store = tx.objectStore(STORE_ENTITIES);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as Array<{
          collection: string;
          businessId: string;
          payload: T;
        }>;
        resolve(
          rows
            .filter(
              (r) =>
                r.collection === collectionName &&
                (!businessId || r.businessId === businessId)
            )
            .map((r) => r.payload)
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbReadQueue(): Promise<OfflineSyncMutation[]> {
  const database = await openCacheDb();
  if (!database) {
    return readFallbackQueue().sort((a, b) => a.createdAt - b.createdAt);
  }
  return new Promise<OfflineSyncMutation[]>((resolve) => {
    try {
      const tx = database.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as OfflineSyncMutation[];
        resolve(items.sort((a, b) => a.createdAt - b.createdAt));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPutQueueItem(item: OfflineSyncMutation): Promise<void> {
  const database = await openCacheDb();
  if (!database) {
    const existing = readFallbackQueue().filter((q) => q.id !== item.id);
    writeFallbackQueue([...existing, item]);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteQueueItem(id: string): Promise<void> {
  const database = await openCacheDb();
  if (!database) {
    writeFallbackQueue(readFallbackQueue().filter((q) => q.id !== id));
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = database.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function toPersistedProductDoc(
  product: Product,
  businessId: string,
  branchId: string
): PersistedProductDoc {
  const serials = Array.isArray(product.deviceUnits)
    ? product.deviceUnits
        .filter((u) => u.status === 'available')
        .map((u) => u.imei || u.serialNumber || '')
        .filter(Boolean)
    : [];

  return {
    id: product.id,
    businessId,
    branchId: product.branchId || branchId || 'main',
    sku: product.sku,
    barcode: product.barcode || '',
    name: product.name,
    category: String(product.category || 'General'),
    costPrice: Number(product.costPrice) || 0,
    retailPrice: Number(product.sellingPrice ?? product.price) || 0,
    wholesalePrice: Number(product.wholesalePrice ?? product.sellingPrice ?? product.price) || 0,
    stockQty: Number(product.stock) || 0,
    cartonSize: Number(product.unitsPerBulk ?? product.cartonRatio) || 1,
    serials,
    updatedAt: new Date().toISOString(),
    rawProduct: product,
  };
}

export function stockAdjustmentToLedgerRecord(
  adj: StockAdjustment,
  meta?: { businessId?: string; branchId?: string; sku?: string }
): PersistedStockLedgerDoc {
  const deltaQty = Number(adj.quantityAdjusted) || 0;
  const beforeQty = Number(adj.previousStock) || 0;
  const afterQty =
    adj.newStock !== undefined ? Number(adj.newStock) : beforeQty + deltaQty;
  const bizId = meta?.businessId || 'default';

  return {
    id: adj.id,
    businessId: bizId,
    branchId: meta?.branchId || 'main',
    productId: adj.productId,
    sku: meta?.sku || '',
    deltaQty,
    beforeQty,
    afterQty,
    reason: adj.reason || 'Inventory Count Correction',
    actorName: adj.loggedBy || adj.adjustedBy || 'Staff',
    createdAt: new Date(adj.timestamp || Date.now()).toISOString(),
  };
}

const SUPABASE_CLOUD_SYNC_TABLES = new Set<string>([
  'businesses',
  'products',
  'stock_ledger',
  'sales',
  'audit_logs',
  'escrow_deals',
]);

export function buildSupabaseMutationPayload(mutation: OfflineSyncMutation): Record<string, unknown> {
  const payload = { ...mutation.payload };
  const nowIso = new Date().toISOString();

  if (mutation.collection === 'businesses') {
    const bizId = String(payload.id || mutation.docId || mutation.businessId || 'biz_default');
    const ownerEmail = normalizeAuthEmail(
      String(payload.owner_email || payload.ownerEmail || payload.primaryEmail || `${bizId}@mbiteos.local`)
    );
    return {
      id: bizId,
      name: String(payload.name || 'My Store').slice(0, 160),
      owner_email: ownerEmail || `${bizId}@mbiteos.local`,
      currency: String(payload.currency || payload.currency_code || payload.currencyCode || 'NGN').slice(0, 12),
      country: String(payload.country || payload.country_code || payload.countryCode || 'NG').slice(0, 12),
      created_at: String(payload.created_at || payload.createdAt || nowIso),
    };
  }
  if (mutation.collection === 'products') {
    const p = payload as Partial<PersistedProductDoc> & { rawProduct?: Product; barcode?: string; sku?: string };
    const rawP = p.rawProduct;
    const skuVal = String(p.sku || rawP?.sku || mutation.docId).trim();
    const barcodeVal = String(p.barcode || rawP?.barcode || skuVal || '').trim();
    const out: Record<string, unknown> = {
      id: p.id || mutation.docId,
      business_id: p.businessId || mutation.businessId,
      branch_id: p.branchId || mutation.branchId || 'main',
      sku: skuVal,
      barcode: barcodeVal || null,
      name: p.name || rawP?.name || 'Product',
      category: p.category || rawP?.category || 'General',
      cost_price: Number(p.costPrice ?? rawP?.costPrice) || 0,
      retail_price: Number(p.retailPrice ?? rawP?.sellingPrice ?? rawP?.price) || 0,
      wholesale_price: Number(p.wholesalePrice ?? rawP?.wholesalePrice ?? rawP?.sellingPrice) || 0,
      stock_qty: Math.round(Number(p.stockQty ?? rawP?.stock) || 0),
      carton_size: Math.max(1, Math.round(Number(p.cartonSize ?? rawP?.unitsPerBulk) || 1)),
      serials: Array.isArray(p.serials) ? p.serials : [],
      updated_at: p.updatedAt || nowIso,
    };
    if (p.ownerUid) {
      out.owner_email = p.ownerUid;
    }
    return out;
  }
  if (mutation.collection === 'stock_ledger') {
    const l = payload as Partial<PersistedStockLedgerDoc>;
    return {
      id: l.id || mutation.docId,
      business_id: l.businessId || mutation.businessId,
      branch_id: l.branchId || mutation.branchId || 'main',
      product_id: l.productId || '',
      delta_qty: Math.round(Number(l.deltaQty) || 0),
      before_qty: Math.round(Number(l.beforeQty) || 0),
      after_qty: Math.round(Number(l.afterQty) || 0),
      reason: String(l.reason || 'Adjustment').slice(0, 240),
      reference_id: l.sku || mutation.docId || null,
      created_at: l.createdAt || nowIso,
    };
  }
  if (mutation.collection === 'sales') {
    return {
      id: String(payload.id || mutation.docId),
      business_id: String(payload.businessId || mutation.businessId),
      branch_id: String(payload.branchId || mutation.branchId || 'main'),
      cashier_email: payload.cashierEmail || payload.cashierName || null,
      total_amount: Number(payload.totalAmount) || 0,
      payment_method: String(payload.paymentMethod || 'cash'),
      items: Array.isArray(payload.items) ? payload.items : [],
      created_at: String(payload.createdAt || nowIso),
    };
  }
  if (mutation.collection === 'audit_logs') {
    return {
      id: String(payload.id || mutation.docId),
      business_id: String(payload.businessId || mutation.businessId),
      branch_id: String(payload.branchId || mutation.branchId || 'main'),
      actor_email: String(payload.actorEmail || payload.actorName || 'staff@mbiteos.local'),
      actor_role: String(payload.actorRole || 'STAFF'),
      action: String(payload.category || payload.action || 'audit'),
      details: typeof payload.details === 'object' && payload.details ? payload.details : { summary: String(payload.details || '') },
      created_at: String(payload.createdAt || nowIso),
    };
  }
  if (mutation.collection === 'escrow_deals') {
    return {
      id: String(payload.id || payload.dealId || mutation.docId),
      business_id: String(payload.businessId || mutation.businessId || ''),
      vertical: String(payload.vertical || 'retail'),
      title: String(payload.title || payload.orderRef || mutation.docId),
      amount: Number(payload.amount ?? payload.grossAmount) || 0,
      currency: String(payload.currency || 'NGN'),
      status: String(payload.status || 'escrow_funded'),
      buyer_email: payload.buyerEmail ? String(payload.buyerEmail) : null,
      seller_email: payload.sellerEmail ? String(payload.sellerEmail) : null,
      delivery_pin_hash: payload.deliveryPinHash ? String(payload.deliveryPinHash) : null,
      created_at: String(payload.createdAt || nowIso),
    };
  }
  return payload;
}

async function tryServerCloudSyncUpsert(
  table: string,
  rows: Record<string, unknown>[]
): Promise<{ handled: boolean; ok: boolean; error?: string }> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { handled: false, ok: false };
  }
  try {
    const res = await fetch('/api/cloud/sync/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ table, rows }),
    });
    if (res.status === 404) {
      return { handled: false, ok: false };
    }
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    return {
      handled: true,
      ok: res.ok && Boolean(data.ok),
      error: data.error || (!res.ok ? `Sync HTTP ${res.status}` : undefined),
    };
  } catch {
    return { handled: false, ok: false };
  }
}

async function tryServerCloudSyncPull(
  table: string,
  businessId?: string
): Promise<Record<string, unknown>[] | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return null;
  }
  try {
    const qs = new URLSearchParams({ table });
    if (businessId) qs.set('businessId', businessId);
    const res = await fetch(`/api/cloud/sync/pull?${qs.toString()}`);
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; rows?: unknown[] };
    if (data.ok && Array.isArray(data.rows)) {
      return data.rows as Record<string, unknown>[];
    }
    return null;
  } catch {
    return null;
  }
}

async function pushMutationToCloud(mutation: OfflineSyncMutation): Promise<boolean> {
  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase || !detected.supabaseUrl || !detected.supabaseAnonKey) {
    return false;
  }

  // Collections stored locally in IndexedDB only (no remote table in live Postgres schema)
  if (!SUPABASE_CLOUD_SYNC_TABLES.has(mutation.collection)) {
    return true;
  }

  const supaPayload = buildSupabaseMutationPayload(mutation);
  if (mutation.collection === 'stock_ledger' || mutation.collection === 'audit_logs') {
    supaPayload.id = await deriveDeterministicUuid(String(supaPayload.id || mutation.docId));
  }

  const serverRes = await tryServerCloudSyncUpsert(mutation.collection, [supaPayload]);
  if (serverRes.handled) {
    if (serverRes.ok) return true;
    throw new Error(`Supabase sync failed (${serverRes.error || 'server proxy error'})`);
  }

  if (supabase) {
    const { error } = await supabase.from(mutation.collection).upsert(supaPayload);
    if (!error) return true;
    throw new Error(`Supabase sync failed (${error.message})`);
  }

  const res = await fetch(`${detected.supabaseUrl}/rest/v1/${mutation.collection}`, {
    method: 'POST',
    headers: {
      apikey: detected.supabaseAnonKey,
      Authorization: `Bearer ${detected.supabaseAnonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(supaPayload),
  });
  if (res.ok) return true;
  throw new Error(`Supabase sync failed (HTTP ${res.status})`);
}

export async function refreshPendingQueueCount(): Promise<number> {
  const queue = await idbReadQueue();
  currentSyncState = {
    ...currentSyncState,
    pendingCount: queue.length,
  };
  notifySyncListeners();
  return queue.length;
}

export async function recordEntityMutation(params: {
  collection: SyncEntityCollection;
  docId: string;
  businessId: string;
  branchId: string;
  operation?: 'upsert' | 'append';
  payload: Record<string, unknown>;
}): Promise<{ syncedImmediately: boolean; pendingCount: number }> {
  await idbPutEntity(params.collection, params.docId, params.businessId, params.payload);

  const mutation: OfflineSyncMutation = {
    id: `mut-${params.collection}-${params.docId}-${Date.now()}`,
    collection: params.collection,
    docId: params.docId,
    businessId: params.businessId,
    branchId: params.branchId,
    operation: params.operation || 'upsert',
    payload: params.payload,
    createdAt: Date.now(),
    attempts: 0,
  };

  await idbPutQueueItem(mutation);
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const detected = detectCloudBackendProvider();

  if (isOnline && detected.provider !== 'indexeddb_local') {
    const flushRes = await flushSyncQueue();
    return {
      syncedImmediately: flushRes.flushedCount > 0 && flushRes.remainingCount === 0,
      pendingCount: flushRes.remainingCount,
    };
  }

  const queue = await idbReadQueue();
  currentSyncState = {
    ...currentSyncState,
    isOnline,
    pendingCount: queue.length,
    connectionStatus: isOnline ? 'local_cache_only' : 'offline',
  };
  notifySyncListeners();
  return { syncedImmediately: false, pendingCount: queue.length };
}

export async function upsertProductsBatchToCloud(
  products: Product[],
  businessId: string,
  defaultBranchId?: string
): Promise<{ successCount: number; error?: string }> {
  const cleanBiz = sanitizeCloudId(businessId, 120);
  const branch = sanitizeCloudId(defaultBranchId || 'main', 120);
  for (const prod of products) {
    await idbPutEntity(
      'products',
      prod.id,
      cleanBiz,
      toPersistedProductDoc(prod, cleanBiz, branch) as unknown as Record<string, unknown>
    );
  }

  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase || !detected.supabaseUrl || !detected.supabaseAnonKey) {
    return { successCount: products.length };
  }

  const rows = products.map((p) =>
    buildSupabaseMutationPayload({
      id: `mut-products-${p.id}-${Date.now()}`,
      collection: 'products',
      docId: p.id,
      businessId: cleanBiz,
      branchId: branch,
      operation: 'upsert',
      payload: toPersistedProductDoc(p, cleanBiz, branch) as unknown as Record<string, unknown>,
      createdAt: Date.now(),
      attempts: 0,
    })
  );

  try {
    const serverRes = await tryServerCloudSyncUpsert('products', rows);
    if (serverRes.handled) {
      if (!serverRes.ok) throw new Error(serverRes.error || 'Batch upsert failed');
    } else if (supabase) {
      const { error } = await supabase.from('products').upsert(rows);
      if (error) throw new Error(error.message);
    } else {
      const res = await fetch(`${detected.supabaseUrl}/rest/v1/products`, {
        method: 'POST',
        headers: {
          apikey: detected.supabaseAnonKey,
          Authorization: `Bearer ${detected.supabaseAnonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(rows),
      });
      if (!res.ok) throw new Error(`Supabase batch upsert HTTP ${res.status}`);
    }
    return { successCount: products.length };
  } catch (err) {
    for (const p of products) {
      await recordEntityMutation({
        collection: 'products',
        docId: p.id,
        businessId: cleanBiz,
        branchId: branch,
        payload: toPersistedProductDoc(p, cleanBiz, branch) as unknown as Record<string, unknown>,
      });
    }
    return { successCount: 0, error: err instanceof Error ? err.message : 'Batch upsert failed' };
  }
}

export async function flushSyncQueue(): Promise<{
  flushedCount: number;
  remainingCount: number;
  error: string | null;
}> {
  const queue = await idbReadQueue();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const detected = detectCloudBackendProvider();

  if (!isOnline || queue.length === 0) {
    currentSyncState = {
      ...currentSyncState,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      isOnline,
      isSyncing: false,
      pendingCount: queue.length,
      connectionStatus: !isOnline
        ? 'offline'
        : detected.provider === 'indexeddb_local'
        ? 'local_cache_only'
        : 'connected',
    };
    notifySyncListeners();
    return { flushedCount: 0, remainingCount: queue.length, error: null };
  }

  currentSyncState = {
    ...currentSyncState,
    isSyncing: true,
    isOnline: true,
    lastError: null,
  };
  notifySyncListeners();

  let flushedCount = 0;
  let lastError: string | null = null;

  for (const item of queue) {
    try {
      const pushed = await pushMutationToCloud(item);
      if (pushed) {
        await idbDeleteQueueItem(item.id);
        flushedCount += 1;
      } else {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Sync failed';
      await idbPutQueueItem({
        ...item,
        attempts: item.attempts + 1,
        lastError,
      });
      break;
    }
  }

  const remaining = await idbReadQueue();
  currentSyncState = {
    ...currentSyncState,
    provider: detected.provider,
    providerLabel: detected.providerLabel,
    isSyncing: false,
    isOnline: true,
    pendingCount: remaining.length,
    lastSyncedAt: flushedCount > 0 ? Date.now() : currentSyncState.lastSyncedAt,
    lastError,
    connectionStatus: lastError
      ? 'error'
      : detected.provider === 'indexeddb_local'
      ? 'local_cache_only'
      : 'connected',
  };
  notifySyncListeners();

  return { flushedCount, remainingCount: remaining.length, error: lastError };
}

export async function hydrateWorkspaceCache(businessId?: string): Promise<{
  products: Product[];
  branches: Branch[];
  businesses: BusinessEntity[];
  auditLogs: SecurityAuditEventRecord[];
  pendingQueueCount: number;
}> {
  const [productDocs, branchDocs, businessDocs, auditDocs, queue] = await Promise.all([
    idbReadCollection<PersistedProductDoc>('products', businessId),
    idbReadCollection<Branch>('branches', businessId),
    idbReadCollection<BusinessEntity>('businesses'),
    idbReadCollection<SecurityAuditEventRecord>('audit_logs', businessId),
    idbReadQueue(),
  ]);

  currentSyncState = {
    ...currentSyncState,
    pendingCount: queue.length,
  };
  notifySyncListeners();

  return {
    products: productDocs.map((d) => d.rawProduct || (d as unknown as Product)),
    branches: branchDocs,
    businesses: businessDocs,
    auditLogs: auditDocs,
    pendingQueueCount: queue.length,
  };
}

function reconstructProductFromCloudRow(
  data: Record<string, unknown>,
  fallbackBusinessId?: string
): Product | null {
  const id = String(data.id || '').trim();
  const name = String(data.name || '').trim();
  if (!id || !name) return null;

  const raw = (data.rawProduct || data.raw_product) as Product | undefined;
  if (raw && raw.id && raw.name) {
    return {
      ...raw,
      businessId: raw.businessId || String(data.businessId || data.business_id || fallbackBusinessId || ''),
      branchId: raw.branchId || String(data.branchId || data.branch_id || 'main'),
      stock: Number(data.stockQty ?? data.stock_qty ?? raw.stock) || 0,
      sellingPrice: Number(data.retailPrice ?? data.retail_price ?? raw.sellingPrice ?? raw.price) || 0,
      price: Number(data.retailPrice ?? data.retail_price ?? raw.price ?? raw.sellingPrice) || 0,
    };
  }

  const retailPrice = Number(data.retailPrice ?? data.retail_price) || 0;
  return {
    id,
    businessId: String(data.businessId || data.business_id || fallbackBusinessId || 'biz-default'),
    branchId: String(data.branchId || data.branch_id || 'main'),
    sku: String(data.sku || id),
    barcode: String(data.barcode || ''),
    name,
    category: String(data.category || 'General'),
    costPrice: Number(data.costPrice ?? data.cost_price) || 0,
    sellingPrice: retailPrice,
    price: retailPrice,
    wholesalePrice: Number(data.wholesalePrice ?? data.wholesale_price ?? retailPrice) || retailPrice,
    stock: Number(data.stockQty ?? data.stock_qty) || 0,
    reorderLevel: 5,
    unit: 'unit',
    unitsPerBulk: Number(data.cartonSize ?? data.carton_size) || 1,
    expiryDate: '',
  };
}

export async function syncWorkspaceFromCloud(businessId?: string): Promise<{
  products: Product[];
  pulledCount: number;
}> {
  const detected = detectCloudBackendProvider();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline) {
    const cached = await hydrateWorkspaceCache(businessId);
    return { products: cached.products, pulledCount: 0 };
  }

  await flushSyncQueue();

  const mergedMap = new Map<string, Product>();

  if (detected.hasSupabase && businessId) {
    try {
      const pulledServerRows = await tryServerCloudSyncPull('products', businessId);
      const rows =
        pulledServerRows && pulledServerRows.length > 0
          ? pulledServerRows
          : supabase
          ? (
              await supabase
                .from('products')
                .select('*')
                .eq('business_id', businessId)
                .limit(250)
            ).data || []
          : [];
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const prod = reconstructProductFromCloudRow(row as Record<string, unknown>, businessId);
          if (prod) {
            mergedMap.set(prod.id, prod);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const pulled = Array.from(mergedMap.values());
  if (pulled.length > 0) {
    for (const prod of pulled) {
      await idbPutEntity(
        'products',
        prod.id,
        prod.businessId || businessId || 'default',
        toPersistedProductDoc(
          prod,
          prod.businessId || businessId || 'default',
          prod.branchId || 'main'
        ) as unknown as Record<string, unknown>
      );
    }
    currentSyncState = {
      ...currentSyncState,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      lastSyncedAt: Date.now(),
      lastError: null,
      connectionStatus: 'connected',
    };
    notifySyncListeners();
    return { products: pulled, pulledCount: pulled.length };
  }

  const cached = await hydrateWorkspaceCache(businessId);
  return { products: cached.products, pulledCount: pulled.length };
}

export function subscribeToBusinessProductsRealtime(
  businessId: string,
  onProductsChanged: (products: Product[]) => void
): () => void {
  const cleanBizId = sanitizeCloudId(businessId, 120);
  if (!cleanBizId || typeof window === 'undefined') {
    return () => {};
  }

  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase || !supabase) {
    return () => {};
  }

  try {
    const channel = supabase
      .channel('mbite-sync')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'products',
          filter: `business_id=eq.${businessId}`,
        },
        () => {
          void syncWorkspaceFromCloud(businessId).then((res) => {
            if (res.products.length > 0) {
              onProductsChanged(res.products);
            }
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
}

export async function testCloudDatabaseConnection(): Promise<{
  ok: boolean;
  provider: CloudBackendProvider;
  providerLabel: string;
  latencyMs: number;
  message: string;
  envDiagnostics: ReturnType<typeof getSupabaseEnvDiagnostics>;
}> {
  const detected = detectCloudBackendProvider();
  const envDiagnostics = getSupabaseEnvDiagnostics();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const startedAt = Date.now();

  if (!isOnline) {
    currentSyncState = {
      ...currentSyncState,
      isOnline: false,
      connectionStatus: 'offline',
      lastConnectionCheckAt: Date.now(),
    };
    notifySyncListeners();
    return {
      ok: false,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      latencyMs: Date.now() - startedAt,
      message: 'Browser is currently offline. Offline IndexedDB Vault is active.',
      envDiagnostics,
    };
  }

  if (detected.hasSupabase && detected.supabaseUrl && detected.supabaseAnonKey) {
    try {
      let ok = false;
      let statusCode = 0;

      if (typeof window !== 'undefined') {
        try {
          const healthRes = await fetch('/api/health', { cache: 'no-store' });
          statusCode = healthRes.status;
          if (healthRes.ok) {
            const payload = (await healthRes.json().catch(() => null)) as {
              ok?: boolean;
              supabase?: { supabaseUrlConfigured?: boolean };
            } | null;
            ok = Boolean(payload?.ok && payload?.supabase?.supabaseUrlConfigured !== false);
          }
        } catch {
          ok = false;
        }
      }

      if (!ok) {
        const res = await fetch(`${detected.supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: detected.supabaseAnonKey },
        });
        statusCode = res.status;
        ok = res.ok;
      }

      currentSyncState = {
        ...currentSyncState,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        isOnline: true,
        lastConnectionCheckAt: Date.now(),
        connectionStatus: ok ? 'connected' : 'error',
        lastError: ok ? null : `HTTP ${statusCode}`,
      };
      notifySyncListeners();
      return {
        ok,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        latencyMs: Date.now() - startedAt,
        message: ok
          ? 'Supabase PostgreSQL REST endpoint responded successfully.'
          : `Supabase HTTP ${statusCode}`,
        envDiagnostics,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      currentSyncState = {
        ...currentSyncState,
        lastError: msg,
        connectionStatus: 'error',
        lastConnectionCheckAt: Date.now(),
      };
      notifySyncListeners();
      return {
        ok: false,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        latencyMs: Date.now() - startedAt,
        message: msg,
        envDiagnostics,
      };
    }
  }

  currentSyncState = {
    ...currentSyncState,
    lastConnectionCheckAt: Date.now(),
    connectionStatus: 'local_cache_only',
  };
  notifySyncListeners();
  return {
    ok: true,
    provider: 'indexeddb_local',
    providerLabel: detected.providerLabel,
    latencyMs: Date.now() - startedAt,
    message: 'Using Offline IndexedDB Vault (no remote cloud credentials configured).',
    envDiagnostics,
  };
}

export function registerBrowserOnlineSyncListener(): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleOnline = () => {
    currentSyncState = {
      ...currentSyncState,
      isOnline: true,
    };
    notifySyncListeners();
    void flushSyncQueue();
  };

  const handleOffline = () => {
    currentSyncState = {
      ...currentSyncState,
      isOnline: false,
      connectionStatus: 'offline',
    };
    notifySyncListeners();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

export async function syncEscrowDealsFromCloud(
  vendorSlug?: string
): Promise<Array<Record<string, unknown>>> {
  const detected = detectCloudBackendProvider();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline) {
    return idbReadCollection<Record<string, unknown>>('escrow_deals');
  }

  const byId = new Map<string, Record<string, unknown>>();

  if (detected.hasSupabase) {
    try {
      const serverDeals = await tryServerCloudSyncPull('escrow_deals');
      const rows =
        serverDeals && serverDeals.length > 0
          ? serverDeals
          : supabase
          ? (await supabase.from('escrow_deals').select('*').limit(200)).data || []
          : [];
      if (Array.isArray(rows)) {
        for (const row of rows) {
          const rec = row as Record<string, unknown>;
          const rawDeal = (rec.raw_deal || rec) as Record<string, unknown>;
          const dealId = String(rawDeal.dealId || rec.deal_id || rec.id || '');
          if (dealId) {
            byId.set(dealId, {
              ...rawDeal,
              dealId,
              orderRef: rawDeal.orderRef || rec.order_ref || rec.title || dealId,
              vendorSlug: rawDeal.vendorSlug || rec.vendor_slug || vendorSlug || 'store',
              status: rawDeal.status || rec.status || 'escrow_funded',
              escrowStage: rawDeal.escrowStage || rec.escrow_stage || 'in_vault',
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const results = Array.from(byId.values());
  for (const deal of results) {
    const dealId = String(deal.dealId || '');
    const slug = String(deal.vendorSlug || vendorSlug || 'storefront');
    if (dealId) {
      await idbPutEntity('escrow_deals', dealId, slug, deal);
    }
  }

  if (results.length > 0) return results;
  return idbReadCollection<Record<string, unknown>>('escrow_deals');
}

export async function clearOfflineVaultAndQueue(): Promise<void> {
  const database = await openCacheDb();
  if (database) {
    await new Promise<void>((resolve) => {
      try {
        const tx = database.transaction([STORE_ENTITIES, STORE_QUEUE], 'readwrite');
        tx.objectStore(STORE_ENTITIES).clear();
        tx.objectStore(STORE_QUEUE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(FALLBACK_CACHE_KEY);
      storage.removeItem(FALLBACK_QUEUE_KEY);
    } catch {
      // ignore
    }
  }
  memoryEntityFallback.clear();
  memoryQueueFallback = [];
  currentSyncState = {
    ...currentSyncState,
    pendingCount: 0,
    lastError: null,
  };
  notifySyncListeners();
}
