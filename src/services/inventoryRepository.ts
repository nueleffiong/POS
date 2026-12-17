import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseDb, getFirebaseEnvDiagnostics } from '../lib/firebase';
import {
  getDatabaseAdapter,
  runMultiBackendDiagnostics,
  sanitizeFirestoreDocId,
  stripUndefinedValues,
} from './databaseAdapter';
import {
  flushOfflineReceiptsQueue,
  loadOfflineCatalogSnapshot,
  purgeLegacyGenericSyncQueue,
  saveOfflineCatalogSnapshot,
} from './offlineReceiptVault';
import { normalizeAuthEmail } from '../utils/authPersistenceLogic';
import type { Branch, BusinessEntity, Product, StockAdjustment } from '../types/paysync';
import type { SecurityAuditEventRecord } from '../utils/securityHardeningLogic';

export type CloudBackendProvider = 'cloud_firestore' | 'indexeddb_local';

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

const DB_NAME = 'MbiteOS_FirestoreCache_v1';
const DB_VERSION = 1;
const STORE_ENTITIES = 'entities';
const STORE_QUEUE = 'sync_queue';
const FALLBACK_CACHE_KEY = 'mbite_idb_cache_fallback_v1';

purgeLegacyGenericSyncQueue();

export function sanitizeCloudId(raw: string, maxLen = 120): string {
  return sanitizeFirestoreDocId(raw, maxLen);
}

export function detectCloudBackendProvider(): {
  provider: CloudBackendProvider;
  providerLabel: string;
  hasFirestore: boolean;
} {
  const hasFirestore = getFirebaseEnvDiagnostics().configured;
  if (hasFirestore) {
    return {
      provider: 'cloud_firestore',
      providerLabel: 'ONLINE · FIRESTORE LIVE',
      hasFirestore: true,
    };
  }
  return {
    provider: 'indexeddb_local',
    providerLabel: 'FIREBASE CONFIG REQUIRED',
    hasFirestore: false,
  };
}

export function formatCloudSyncBadgeState(snap: CloudSyncStateSnapshot): {
  label: string;
  color: string;
  status: 'connected' | 'offline' | 'config_required';
} {
  if (!snap.isOnline || snap.connectionStatus === 'offline') {
    return {
      label: 'OFFLINE CHECKOUT MODE · Catalog Cached',
      color: '#F59E0B',
      status: 'offline',
    };
  }
  if (snap.provider === 'indexeddb_local' || snap.connectionStatus === 'local_cache_only') {
    return {
      label: 'FIREBASE CONFIG REQUIRED',
      color: '#EF4444',
      status: 'config_required',
    };
  }
  return {
    label: 'ONLINE · FIRESTORE LIVE',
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
  return [...memoryQueueFallback];
}

function writeFallbackQueue(queue: OfflineSyncMutation[]): void {
  memoryQueueFallback = [...queue];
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

const FIRESTORE_MUTABLE_COLLECTIONS = new Set<string>([
  'businesses',
  'branches',
  'products',
  'sales',
  'shifts',
  'invoices',
  'escrow_deals',
  'app_users',
]);

const FIRESTORE_IMMUTABLE_COLLECTIONS = new Set<string>([
  'stock_ledger',
  'audit_logs',
  'ledger_entries',
]);

export function buildFirestoreMutationPayload(mutation: OfflineSyncMutation): {
  docId: string;
  data: Record<string, unknown>;
} {
  const payload = { ...mutation.payload };
  const nowIso = new Date().toISOString();
  const cleanDocId = sanitizeCloudId(String(payload.id || mutation.docId), 120);
  const cleanBizId = sanitizeCloudId(String(payload.businessId || payload.business_id || mutation.businessId || 'biz_default'), 120);
  const cleanBranchId = sanitizeCloudId(String(payload.branchId || payload.branch_id || mutation.branchId || 'main'), 120);

  if (mutation.collection === 'businesses') {
    const ownerEmail = normalizeAuthEmail(
      String(payload.owner_email || payload.ownerEmail || payload.created_by_email || payload.primaryEmail || `${cleanBizId}@mbiteos.local`)
    );
    const createdByEmail = normalizeAuthEmail(
      String(payload.created_by_email || ownerEmail)
    );
    return {
      docId: cleanBizId,
      data: stripUndefinedValues({
        id: cleanBizId,
        name: String(payload.name || 'My Store').slice(0, 160),
        ownerEmail,
        owner_email: ownerEmail,
        created_by_email: createdByEmail,
        ownerUid: payload.ownerUid ? String(payload.ownerUid).slice(0, 160) : ownerEmail,
        currencyCode: String(payload.currency || payload.currencyCode || 'NGN').slice(0, 8),
        currency: String(payload.currency || payload.currencyCode || 'NGN').slice(0, 8),
        countryCode: String(payload.country || payload.countryCode || 'NG').slice(0, 8),
        country: String(payload.country || payload.countryCode || 'NG').slice(0, 8),
        defaultBranchId: sanitizeCloudId(String(payload.defaultBranchId || 'main')),
        updatedAt: nowIso,
        updated_at: nowIso,
      }),
    };
  }

  if (mutation.collection === 'branches') {
    return {
      docId: cleanDocId,
      data: stripUndefinedValues({
        id: cleanDocId,
        businessId: cleanBizId,
        business_id: cleanBizId,
        name: String(payload.name || 'Main Branch').slice(0, 140),
        code: payload.code ? String(payload.code).slice(0, 32) : undefined,
        address: payload.address ? String(payload.address).slice(0, 240) : undefined,
        phone: payload.phone ? String(payload.phone).slice(0, 64) : undefined,
        managerName: payload.managerName ? String(payload.managerName).slice(0, 140) : undefined,
        isActive: payload.isActive !== false,
        updatedAt: nowIso,
        updated_at: nowIso,
      }),
    };
  }

  if (mutation.collection === 'products') {
    const p = payload as Partial<PersistedProductDoc> & { rawProduct?: Product; barcode?: string; sku?: string };
    const rawP = p.rawProduct;
    const skuVal = String(p.sku || rawP?.sku || cleanDocId).trim().slice(0, 64);
    const barcodeVal = String(p.barcode || rawP?.barcode || skuVal || '').trim().slice(0, 64);
    const retailPrice = Number(p.retailPrice ?? rawP?.sellingPrice ?? rawP?.price) || 0;
    const stockQty = Math.round(Number(p.stockQty ?? rawP?.stock) || 0);
    const ownerEmail = p.ownerUid ? normalizeAuthEmail(p.ownerUid) : undefined;
    return {
      docId: cleanDocId,
      data: stripUndefinedValues({
        id: cleanDocId,
        businessId: cleanBizId,
        business_id: cleanBizId,
        branchId: cleanBranchId,
        branch_id: cleanBranchId,
        ownerEmail: ownerEmail || undefined,
        owner_email: ownerEmail || undefined,
        sku: skuVal,
        barcode: barcodeVal || null,
        name: String(p.name || rawP?.name || 'Product').slice(0, 200),
        category: String(p.category || rawP?.category || 'General').slice(0, 120),
        costPrice: Number(p.costPrice ?? rawP?.costPrice) || 0,
        cost_price: Number(p.costPrice ?? rawP?.costPrice) || 0,
        retailPrice,
        retail_price: retailPrice,
        sellingPrice: retailPrice,
        price: retailPrice,
        wholesalePrice: Number(p.wholesalePrice ?? rawP?.wholesalePrice ?? retailPrice) || retailPrice,
        wholesale_price: Number(p.wholesalePrice ?? rawP?.wholesalePrice ?? retailPrice) || retailPrice,
        stockQty,
        stock_qty: stockQty,
        cartonSize: Math.max(1, Math.round(Number(p.cartonSize ?? rawP?.unitsPerBulk) || 1)),
        carton_size: Math.max(1, Math.round(Number(p.cartonSize ?? rawP?.unitsPerBulk) || 1)),
        serials: Array.isArray(p.serials) ? p.serials.slice(0, 250) : [],
        updatedAt: nowIso,
        updated_at: nowIso,
      }),
    };
  }

  if (mutation.collection === 'stock_ledger') {
    const l = payload as Partial<PersistedStockLedgerDoc>;
    const cleanProdId = sanitizeCloudId(String(l.productId || 'item'));
    return {
      docId: cleanDocId,
      data: stripUndefinedValues({
        id: cleanDocId,
        businessId: cleanBizId,
        business_id: cleanBizId,
        branchId: cleanBranchId,
        branch_id: cleanBranchId,
        productId: cleanProdId,
        product_id: cleanProdId,
        sku: l.sku ? String(l.sku).slice(0, 64) : undefined,
        deltaQty: Math.round(Number(l.deltaQty) || 0),
        delta_qty: Math.round(Number(l.deltaQty) || 0),
        beforeQty: Math.round(Number(l.beforeQty) || 0),
        before_qty: Math.round(Number(l.beforeQty) || 0),
        afterQty: Math.round(Number(l.afterQty) || 0),
        after_qty: Math.round(Number(l.afterQty) || 0),
        reason: String(l.reason || 'Adjustment').slice(0, 240),
        actorName: l.actorName ? String(l.actorName).slice(0, 120) : undefined,
        createdAt: String(l.createdAt || nowIso),
        created_at: String(l.createdAt || nowIso),
      }),
    };
  }

  if (mutation.collection === 'sales') {
    const cashierEmail = normalizeAuthEmail(String(payload.cashierEmail || payload.cashierName || ''));
    const totalAmount = Number(payload.totalAmount ?? payload.total) || 0;
    const paymentMethod = String(payload.paymentMethod || 'cash').slice(0, 32);
    return {
      docId: cleanDocId,
      data: stripUndefinedValues({
        id: cleanDocId,
        businessId: cleanBizId,
        business_id: cleanBizId,
        branchId: cleanBranchId,
        branch_id: cleanBranchId,
        cashierEmail,
        cashier_email: cashierEmail,
        totalAmount,
        total_amount: totalAmount,
        paymentMethod,
        payment_method: paymentMethod,
        items: Array.isArray(payload.items) ? payload.items.slice(0, 200) : [],
        synced: true,
        createdAt: String(payload.createdAt || nowIso),
        created_at: String(payload.createdAt || nowIso),
        updatedAt: nowIso,
      }),
    };
  }

  if (mutation.collection === 'audit_logs') {
    const actorEmail = normalizeAuthEmail(String(payload.actorEmail || payload.actorName || 'staff@mbiteos.local'));
    return {
      docId: cleanDocId,
      data: stripUndefinedValues({
        id: cleanDocId,
        businessId: cleanBizId,
        business_id: cleanBizId,
        branchId: cleanBranchId,
        branch_id: cleanBranchId,
        actorEmail,
        actor_email: actorEmail,
        actorName: payload.actorName ? String(payload.actorName).slice(0, 120) : undefined,
        actorRole: String(payload.actorRole || 'STAFF').slice(0, 64),
        actor_role: String(payload.actorRole || 'STAFF').slice(0, 64),
        category: payload.category ? String(payload.category).slice(0, 64) : undefined,
        action: String(payload.category || payload.action || 'audit').slice(0, 64),
        details: typeof payload.details === 'object' && payload.details
          ? payload.details
          : { summary: String(payload.details || '').slice(0, 400) },
        createdAt: String(payload.createdAt || nowIso),
        created_at: String(payload.createdAt || nowIso),
      }),
    };
  }

  if (mutation.collection === 'escrow_deals') {
    const dealId = sanitizeCloudId(String(payload.dealId || payload.id || cleanDocId));
    return {
      docId: dealId,
      data: stripUndefinedValues({
        dealId,
        orderRef: String(payload.orderRef || payload.title || dealId).slice(0, 64),
        vendorSlug: String(payload.vendorSlug || cleanBizId || 'store').slice(0, 140),
        grossAmount: Number(payload.grossAmount ?? payload.amount) || 0,
        currency: String(payload.currency || 'NGN').slice(0, 8),
        buyerEmail: payload.buyerEmail ? normalizeAuthEmail(String(payload.buyerEmail)) : undefined,
        status: String(payload.status || 'escrow_funded').slice(0, 32),
        escrowStage: String(payload.escrowStage || 'in_vault').slice(0, 64),
        createdAt: String(payload.createdAt || nowIso),
        updatedAt: nowIso,
      }),
    };
  }

  return { docId: cleanDocId, data: stripUndefinedValues(payload) };
}

async function pushMutationToCloud(mutation: OfflineSyncMutation): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db) {
    return false;
  }

  if (
    !FIRESTORE_MUTABLE_COLLECTIONS.has(mutation.collection) &&
    !FIRESTORE_IMMUTABLE_COLLECTIONS.has(mutation.collection)
  ) {
    return true;
  }

  const { docId, data } = buildFirestoreMutationPayload(mutation);
  const ref = doc(db, mutation.collection, docId);
  if (FIRESTORE_IMMUTABLE_COLLECTIONS.has(mutation.collection)) {
    await setDoc(ref, data);
  } else {
    await setDoc(ref, data, { merge: true });
  }
  return true;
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
  defaultBranchId?: string,
  ownerEmail?: string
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
  await saveOfflineCatalogSnapshot({
    businessId: cleanBiz,
    backend: 'firestore',
    products,
    ownerEmail,
  });

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline) {
    return { successCount: 0, error: 'Requires internet connection' };
  }

  const detected = detectCloudBackendProvider();
  if (detected.provider === 'indexeddb_local') {
    return { successCount: products.length };
  }

  const adapter = getDatabaseAdapter();
  const res = await adapter.upsertProductsBatch({
    products,
    businessId: cleanBiz,
    branchId: branch,
    ownerEmail,
  });

  if (!res.ok) {
    currentSyncState = {
      ...currentSyncState,
      lastError: res.error || 'Batch upsert failed',
    };
    notifySyncListeners();
    return { successCount: 0, error: res.error || 'Batch upsert failed' };
  }

  currentSyncState = {
    ...currentSyncState,
    lastSyncedAt: Date.now(),
    lastError: null,
    connectionStatus: 'connected',
  };
  notifySyncListeners();
  return { successCount: products.length };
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

export async function syncWorkspaceFromCloud(businessId?: string): Promise<{
  products: Product[];
  pulledCount: number;
}> {
  const detected = detectCloudBackendProvider();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline) {
    const offlineProducts = businessId ? await loadOfflineCatalogSnapshot(businessId) : [];
    if (offlineProducts.length > 0) {
      return { products: offlineProducts, pulledCount: 0 };
    }
    const cached = await hydrateWorkspaceCache(businessId);
    return { products: cached.products, pulledCount: 0 };
  }

  if (businessId) {
    await flushOfflineReceiptsQueue(businessId);
  }
  await flushSyncQueue();

  const mergedMap = new Map<string, Product>();

  if (detected.provider !== 'indexeddb_local' && businessId) {
    try {
      const adapter = getDatabaseAdapter();
      const adapterRows = await adapter.pullBusinessProducts(businessId);
      for (const prod of adapterRows) {
        mergedMap.set(prod.id, prod);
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
    if (businessId) {
      await saveOfflineCatalogSnapshot({
        businessId,
        backend: 'firestore',
        products: pulled,
      });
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
  if (detected.provider === 'indexeddb_local') {
    return () => {};
  }

  return getDatabaseAdapter().subscribeBusinessProducts(businessId, (items) => {
    if (items.length > 0) {
      void saveOfflineCatalogSnapshot({ businessId, backend: 'firestore', products: items });
      onProductsChanged(items);
    }
  });
}

export async function testCloudDatabaseConnection(): Promise<{
  ok: boolean;
  provider: CloudBackendProvider;
  providerLabel: string;
  latencyMs: number;
  message: string;
  envDiagnostics: ReturnType<typeof getFirebaseEnvDiagnostics>;
}> {
  const detected = detectCloudBackendProvider();
  const envDiagnostics = getFirebaseEnvDiagnostics();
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
      message: 'Browser is offline. Read-only Catalog Cache & Offline Receipt Vault active.',
      envDiagnostics,
    };
  }

  const report = await runMultiBackendDiagnostics();
  const activeDiag = report.backends[0];

  if (detected.provider !== 'indexeddb_local') {
    currentSyncState = {
      ...currentSyncState,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      isOnline: true,
      lastConnectionCheckAt: Date.now(),
      connectionStatus: activeDiag?.connected ? 'connected' : 'error',
      lastError: activeDiag?.connected ? null : activeDiag?.message || 'Firestore connection check failed',
    };
    notifySyncListeners();
    return {
      ok: Boolean(activeDiag?.connected),
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      latencyMs: activeDiag?.latencyMs ?? Date.now() - startedAt,
      message: activeDiag?.message || 'Cloud Firestore connected.',
      envDiagnostics,
    };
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
    message: 'Using local IndexedDB cache (Firebase configuration required).',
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
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline) {
    return idbReadCollection<Record<string, unknown>>('escrow_deals');
  }

  const db = getFirebaseDb();
  const byId = new Map<string, Record<string, unknown>>();

  if (db) {
    try {
      const q = vendorSlug
        ? query(collection(db, 'escrow_deals'), where('vendorSlug', '==', vendorSlug), limit(200))
        : query(collection(db, 'escrow_deals'), limit(200));
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        const rec = docSnap.data() as Record<string, unknown>;
        const dealId = String(rec.dealId || docSnap.id || '');
        if (dealId) {
          byId.set(dealId, {
            ...rec,
            dealId,
            orderRef: rec.orderRef || rec.title || dealId,
            vendorSlug: rec.vendorSlug || vendorSlug || 'store',
            status: rec.status || 'escrow_funded',
            escrowStage: rec.escrowStage || 'in_vault',
          });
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
      storage.removeItem('mbite_sync_queue');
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
