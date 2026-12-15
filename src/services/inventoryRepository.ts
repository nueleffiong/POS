import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  getActiveFirebaseConfig,
  handleFirestoreError,
  hasConfiguredFirebaseEnv,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  getActiveSupabaseConfig,
  getSupabaseEnvDiagnostics,
  hasConfiguredSupabaseEnv,
  supabase,
} from '../lib/supabase';
import type { Branch, BusinessEntity, Product, StockAdjustment } from '../types/paysync';
import type { SecurityAuditEventRecord } from '../utils/securityHardeningLogic';

export type CloudBackendProvider = 'firebase_firestore' | 'supabase_postgres' | 'indexeddb_local';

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

const DB_NAME = 'MbiteOS_CloudCache_v1';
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
  hasFirebase: boolean;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  firebaseProjectId?: string;
} {
  const supabaseCfg = getActiveSupabaseConfig();
  const hasSupabase = Boolean(supabaseCfg?.supabaseUrl && supabaseCfg?.supabaseAnonKey);
  const hasFirebase = hasConfiguredFirebaseEnv();

  if (hasSupabase && hasFirebase && supabaseCfg) {
    const cfg = getActiveFirebaseConfig();
    return {
      provider: 'supabase_postgres',
      providerLabel: `Dual Cloud Active: Supabase + Firebase (${cfg.projectId})`,
      hasSupabase: true,
      hasFirebase: true,
      supabaseUrl: supabaseCfg.supabaseUrl,
      supabaseAnonKey: supabaseCfg.supabaseAnonKey,
      firebaseProjectId: cfg.projectId,
    };
  }
  if (hasSupabase && supabaseCfg) {
    return {
      provider: 'supabase_postgres',
      providerLabel: 'Cloud DB Connected (Supabase)',
      hasSupabase: true,
      hasFirebase: false,
      supabaseUrl: supabaseCfg.supabaseUrl,
      supabaseAnonKey: supabaseCfg.supabaseAnonKey,
    };
  }
  if (hasFirebase) {
    const cfg = getActiveFirebaseConfig();
    return {
      provider: 'firebase_firestore',
      providerLabel: `Cloud DB Connected (Firebase Firestore - ${cfg.projectId})`,
      hasSupabase: false,
      hasFirebase: true,
      firebaseProjectId: cfg.projectId,
    };
  }
  return {
    provider: 'indexeddb_local',
    providerLabel: 'Local Mode — Connect Cloud DB in Settings to sync across devices',
    hasSupabase: false,
    hasFirebase: false,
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
      // ignore subscriber errors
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
    // ignore quota errors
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
    // ignore quota errors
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
    ownerUid: auth.currentUser?.uid || sanitizeCloudId(businessId, 120) || 'owner',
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
    ownerUid: auth.currentUser?.uid || sanitizeCloudId(bizId, 120) || 'owner',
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

const verifiedFirestoreBusinessIds = new Set<string>();

async function ensureFirestoreBusinessDocExists(businessId: string): Promise<void> {
  const cleanBizId = sanitizeCloudId(businessId, 120);
  if (!cleanBizId || verifiedFirestoreBusinessIds.has(cleanBizId)) return;
  try {
    const ownerUid = sanitizeCloudId(auth.currentUser?.uid || cleanBizId, 120);
    await setDoc(
      doc(db, 'businesses', cleanBizId),
      {
        id: cleanBizId,
        ownerUid,
        name: cleanBizId === 'biz-default' ? 'My Store Workspace' : cleanBizId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    verifiedFirestoreBusinessIds.add(cleanBizId);
  } catch {
    // Best-effort parent document check; rules will surface any error on child write
  }
}

const FIRESTORE_ALLOWED_KEYS: Partial<Record<SyncEntityCollection, readonly string[]>> = {
  businesses: [
    'id',
    'ownerUid',
    'name',
    'storeCode',
    'domain',
    'businessType',
    'countryCode',
    'currencyCode',
    'defaultBranchId',
    'storefrontConnected',
    'storefrontStandaloneUrl',
    'updatedAt',
  ],
  branches: ['id', 'businessId', 'ownerUid', 'name', 'code', 'address', 'isActive', 'updatedAt'],
  products: [
    'id',
    'businessId',
    'branchId',
    'ownerUid',
    'sku',
    'barcode',
    'name',
    'category',
    'costPrice',
    'landedCost',
    'retailPrice',
    'wholesalePrice',
    'stockQty',
    'cartonSize',
    'fifoLots',
    'serials',
    'updatedAt',
  ],
  stock_ledger: [
    'id',
    'businessId',
    'branchId',
    'ownerUid',
    'productId',
    'sku',
    'deltaQty',
    'beforeQty',
    'afterQty',
    'reason',
    'actorName',
    'createdAt',
  ],
  audit_logs: [
    'id',
    'businessId',
    'branchId',
    'ownerUid',
    'category',
    'actorName',
    'actorRole',
    'authorizedBy',
    'details',
    'amount',
    'timestamp',
  ],
  sales: [
    'id',
    'businessId',
    'branchId',
    'ownerUid',
    'receiptNumber',
    'subtotal',
    'vatAmount',
    'totalAmount',
    'paymentMethod',
    'status',
    'cashierName',
    'terminalId',
    'createdAt',
    'updatedAt',
    'paidAmount',
    'auditFlag',
  ],
  shifts: [
    'id',
    'businessId',
    'branchId',
    'shiftCode',
    'cashierId',
    'cashierName',
    'registerName',
    'status',
    'openingFloat',
    'declaredCashCount',
    'expectedCashTotal',
    'cashVariance',
    'totalsByPayment',
    'grossSales',
    'openedAt',
    'closedAt',
    'closingNotes',
    'updatedAt',
  ],
  invoices: [
    'id',
    'businessId',
    'branchId',
    'invoiceNumber',
    'customerId',
    'customerName',
    'currencyCode',
    'subtotal',
    'taxTotal',
    'grandTotal',
    'amountPaid',
    'balanceDue',
    'status',
    'issueDate',
    'dueDate',
    'payments',
    'activityLog',
    'updatedAt',
  ],
  escrow_deals: [
    'dealId',
    'orderRef',
    'vendorSlug',
    'buyer_user_id',
    'buyerEmail',
    'currency',
    'collectionRail',
    'itemSubtotal',
    'grossAmount',
    'escrowFeeTotal',
    'buyerTotalPayable',
    'netMerchantPayout',
    'status',
    'escrowStage',
    'createdAt',
    'updatedAt',
  ],
  ledger_entries: [
    'id',
    'businessId',
    'dealId',
    'orderRef',
    'accountCode',
    'direction',
    'amount',
    'currency',
    'description',
    'createdAt',
  ],
};

function buildFirestoreMutationPayload(mutation: OfflineSyncMutation): Record<string, unknown> {
  const allowed = FIRESTORE_ALLOWED_KEYS[mutation.collection];
  const cleanBizId = sanitizeCloudId(mutation.businessId, 120);
  const cleanBranchId = sanitizeCloudId(mutation.branchId || 'main', 120);
  const cleanDocId = sanitizeCloudId(mutation.docId, 120);
  const resolvedOwnerUid = sanitizeCloudId(
    auth.currentUser?.uid || String(mutation.payload.ownerUid || cleanBizId || 'owner'),
    120
  );
  const nowIso = new Date().toISOString();

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(mutation.payload)) {
    if (k === 'rawProduct' || v === undefined) continue;
    if (!allowed || allowed.includes(k)) {
      out[k] = v;
    }
  }

  if (mutation.collection === 'businesses') {
    out.id = cleanDocId;
    out.ownerUid = resolvedOwnerUid;
    out.name = String(out.name || 'My Store').slice(0, 160);
    out.updatedAt = String(out.updatedAt || nowIso).slice(0, 64);
  } else if (mutation.collection === 'branches') {
    out.id = cleanDocId;
    out.businessId = cleanBizId;
    out.ownerUid = resolvedOwnerUid;
    out.name = String(out.name || 'Main Branch').slice(0, 140);
    out.updatedAt = String(out.updatedAt || nowIso).slice(0, 64);
  } else if (mutation.collection === 'products') {
    out.id = cleanDocId;
    out.businessId = cleanBizId;
    out.branchId = sanitizeCloudId(String(out.branchId || cleanBranchId), 120);
    out.ownerUid = resolvedOwnerUid;
    out.sku = String(out.sku || cleanDocId).slice(0, 64);
    out.name = String(out.name || 'Product').slice(0, 200);
    out.stockQty = Number(out.stockQty) || 0;
    out.updatedAt = String(out.updatedAt || nowIso).slice(0, 64);
    if (Array.isArray(out.serials)) {
      out.serials = out.serials.slice(0, 250).map((s) => String(s));
    }
  } else if (mutation.collection === 'stock_ledger') {
    out.id = cleanDocId;
    out.businessId = cleanBizId;
    out.branchId = sanitizeCloudId(String(out.branchId || cleanBranchId), 120);
    out.ownerUid = resolvedOwnerUid;
    out.productId = sanitizeCloudId(String(out.productId || 'prod'), 120);
    out.deltaQty = Number(out.deltaQty) || 0;
    out.reason = String(out.reason || 'Adjustment').slice(0, 140);
    out.createdAt = String(out.createdAt || nowIso).slice(0, 64);
  } else if (mutation.collection === 'audit_logs') {
    out.id = cleanDocId;
    out.businessId = cleanBizId;
    out.ownerUid = resolvedOwnerUid;
    out.category = String(out.category || 'audit').slice(0, 64);
    out.actorName = String(out.actorName || 'Staff').slice(0, 120);
    out.details = String(out.details || 'Action recorded').slice(0, 500);
    out.timestamp = Number(out.timestamp) || Date.now();
  } else if (mutation.collection === 'sales') {
    out.id = cleanDocId;
    out.businessId = cleanBizId;
    out.branchId = sanitizeCloudId(String(out.branchId || cleanBranchId), 120);
    out.ownerUid = resolvedOwnerUid;
    out.receiptNumber = String(out.receiptNumber || cleanDocId).slice(0, 64);
    out.totalAmount = Number(out.totalAmount) || 0;
    out.paymentMethod = String(out.paymentMethod || 'cash').slice(0, 32);
    out.status = String(out.status || 'completed').slice(0, 32);
    out.updatedAt = String(out.updatedAt || nowIso).slice(0, 64);
  } else if (mutation.collection === 'escrow_deals') {
    out.dealId = sanitizeCloudId(String(out.dealId || cleanDocId), 120);
    out.orderRef = String(out.orderRef || out.dealId).slice(0, 64);
    out.vendorSlug = String(out.vendorSlug || 'store').slice(0, 140);
    out.grossAmount = Number(out.grossAmount) || 0;
    out.status = String(out.status || 'escrow_funded').slice(0, 32);
    out.updatedAt = String(out.updatedAt || nowIso).slice(0, 64);
  }

  return out;
}

function buildSupabaseMutationPayload(mutation: OfflineSyncMutation): Record<string, unknown> {
  const payload = { ...mutation.payload };
  if (mutation.collection === 'products') {
    const p = payload as Partial<PersistedProductDoc>;
    return {
      id: p.id || mutation.docId,
      business_id: p.businessId || mutation.businessId,
      branch_id: p.branchId || mutation.branchId || 'main',
      sku: p.sku || mutation.docId,
      barcode: p.barcode || '',
      name: p.name || 'Product',
      category: p.category || 'General',
      cost_price: Number(p.costPrice) || 0,
      retail_price: Number(p.retailPrice) || 0,
      wholesale_price: Number(p.wholesalePrice) || 0,
      stock_qty: Number(p.stockQty) || 0,
      carton_size: Number(p.cartonSize) || 1,
      serials: Array.isArray(p.serials) ? p.serials : [],
      raw_product: p.rawProduct || null,
      updated_at: p.updatedAt || new Date().toISOString(),
    };
  }
  if (mutation.collection === 'stock_ledger') {
    const l = payload as Partial<PersistedStockLedgerDoc>;
    return {
      id: l.id || mutation.docId,
      business_id: l.businessId || mutation.businessId,
      branch_id: l.branchId || mutation.branchId || 'main',
      product_id: l.productId || '',
      sku: l.sku || '',
      delta_qty: Number(l.deltaQty) || 0,
      before_qty: Number(l.beforeQty) || 0,
      after_qty: Number(l.afterQty) || 0,
      reason: l.reason || 'Adjustment',
      actor_name: l.actorName || 'Staff',
      created_at: l.createdAt || new Date().toISOString(),
    };
  }
  if (mutation.collection === 'sales') {
    return {
      id: payload.id || mutation.docId,
      business_id: payload.businessId || mutation.businessId,
      branch_id: payload.branchId || mutation.branchId || 'main',
      receipt_number: payload.receiptNumber || mutation.docId,
      subtotal: Number(payload.subtotal) || 0,
      vat_amount: Number(payload.vatAmount) || 0,
      total_amount: Number(payload.totalAmount) || 0,
      payment_method: payload.paymentMethod || 'cash',
      status: payload.status || 'completed',
      cashier_name: payload.cashierName || 'Cashier',
      terminal_id: payload.terminalId || '',
      created_at: payload.createdAt || new Date().toISOString(),
      updated_at: payload.updatedAt || new Date().toISOString(),
    };
  }
  if (mutation.collection === 'escrow_deals') {
    return {
      deal_id: payload.dealId || mutation.docId,
      order_ref: payload.orderRef || mutation.docId,
      vendor_slug: payload.vendorSlug || 'store',
      buyer_email: payload.buyerEmail || '',
      currency: payload.currency || 'NGN',
      collection_rail: payload.collectionRail || 'virtual_account',
      gross_amount: Number(payload.grossAmount) || 0,
      net_merchant_payout: Number(payload.netMerchantPayout) || 0,
      status: payload.status || 'escrow_funded',
      escrow_stage: payload.escrowStage || 'in_vault',
      updated_at: payload.updatedAt || new Date().toISOString(),
    };
  }
  return payload;
}

async function pushMutationToCloud(mutation: OfflineSyncMutation): Promise<boolean> {
  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase && !detected.hasFirebase) {
    return false;
  }

  let supabaseOk = false;
  let supabaseError: string | null = null;
  let firebaseOk = false;
  let firebaseError: unknown = null;

  if (detected.hasSupabase && detected.supabaseUrl && detected.supabaseAnonKey) {
    try {
      const supaPayload = buildSupabaseMutationPayload(mutation);
      if (supabase) {
        const { error } = await supabase
          .from(mutation.collection)
          .upsert(supaPayload);
        if (!error) {
          supabaseOk = true;
        } else {
          supabaseError = `Supabase sync failed (${error.message})`;
        }
      } else {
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
        if (res.ok) {
          supabaseOk = true;
        } else {
          supabaseError = `Supabase sync failed (${res.status})`;
        }
      }
    } catch (err) {
      supabaseError = err instanceof Error ? err.message : 'Supabase sync failed';
    }
  }

  if (detected.hasFirebase) {
    const cleanDocId = sanitizeCloudId(mutation.docId, 120);
    const cleanBizId = sanitizeCloudId(mutation.businessId, 120);
    const path = `${mutation.collection}/${cleanDocId}`;
    try {
      if (
        cleanBizId &&
        (mutation.collection === 'products' ||
          mutation.collection === 'stock_ledger' ||
          mutation.collection === 'branches' ||
          mutation.collection === 'sales' ||
          mutation.collection === 'shifts' ||
          mutation.collection === 'invoices' ||
          mutation.collection === 'audit_logs')
      ) {
        await ensureFirestoreBusinessDocExists(cleanBizId);
      }

      const firestorePayload = buildFirestoreMutationPayload(mutation);
      await setDoc(doc(db, mutation.collection, cleanDocId), firestorePayload, {
        merge: mutation.operation === 'upsert',
      });
      if (mutation.collection === 'businesses') {
        verifiedFirestoreBusinessIds.add(cleanDocId);
      }
      firebaseOk = true;
    } catch (err) {
      firebaseError = err;
      if (!detected.hasSupabase) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  }

  if (supabaseOk || firebaseOk) {
    return true;
  }

  if (firebaseError && !detected.hasSupabase) {
    handleFirestoreError(
      firebaseError,
      OperationType.WRITE,
      `${mutation.collection}/${sanitizeCloudId(mutation.docId, 120)}`
    );
  }

  throw new Error(
    supabaseError ||
      (firebaseError instanceof Error ? firebaseError.message : 'Cloud database write failed')
  );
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
  const cleanBizId = businessId ? sanitizeCloudId(businessId, 120) : undefined;
  let pulledAnyCloud = false;

  // 1. Pull from Supabase PostgreSQL if configured
  if (detected.hasSupabase && supabase && businessId) {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('business_id', businessId)
        .limit(250);
      if (!error && Array.isArray(data)) {
        pulledAnyCloud = true;
        for (const row of data) {
          const prod = reconstructProductFromCloudRow(row as Record<string, unknown>, businessId);
          if (prod) {
            mergedMap.set(prod.id, prod);
          }
        }
      }
    } catch {
      // Fall through to Firebase Firestore / IndexedDB cleanly
    }
  }

  // 2. Pull from Cloud Firestore (dual-cloud or primary) scoped strictly by canonical businessId
  if (detected.hasFirebase) {
    try {
      const q = cleanBizId
        ? query(
            collection(db, 'products'),
            where('businessId', '==', cleanBizId),
            limit(250)
          )
        : query(collection(db, 'products'), limit(250));
      const snap = await getDocs(q);
      pulledAnyCloud = true;
      for (const docSnap of snap.docs) {
        const prod = reconstructProductFromCloudRow(
          docSnap.data() as Record<string, unknown>,
          businessId
        );
        if (prod && !mergedMap.has(prod.id)) {
          mergedMap.set(prod.id, prod);
        }
      }
    } catch (err) {
      if (!detected.hasSupabase) {
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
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

  if (pulledAnyCloud) {
    currentSyncState = {
      ...currentSyncState,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      lastSyncedAt: Date.now(),
      lastError: null,
      connectionStatus: 'connected',
    };
    notifySyncListeners();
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
  const cleanups: Array<() => void> = [];

  if (detected.hasFirebase) {
    try {
      const liveQuery = query(
        collection(db, 'products'),
        where('businessId', '==', cleanBizId),
        limit(250)
      );
      const unsubFirestore = onSnapshot(
        liveQuery,
        (snapshot) => {
          const updatedProducts: Product[] = [];
          snapshot.forEach((docSnap) => {
            const reconstructed = reconstructProductFromCloudRow(
              docSnap.data() as Record<string, unknown>,
              businessId
            );
            if (reconstructed) {
              updatedProducts.push(reconstructed);
              void idbPutEntity(
                'products',
                reconstructed.id,
                reconstructed.businessId || businessId,
                toPersistedProductDoc(
                  reconstructed,
                  reconstructed.businessId || businessId,
                  reconstructed.branchId || 'main'
                ) as unknown as Record<string, unknown>
              );
            }
          });
          currentSyncState = {
            ...currentSyncState,
            lastSyncedAt: Date.now(),
            lastError: null,
            connectionStatus: 'connected',
          };
          notifySyncListeners();
          if (updatedProducts.length > 0) {
            onProductsChanged(updatedProducts);
          }
        },
        (error) => {
          if (!detected.hasSupabase) {
            try {
              handleFirestoreError(error, OperationType.LIST, 'products');
            } catch {
              // Keep listener failure non-fatal in background UI
            }
          }
        }
      );
      cleanups.push(unsubFirestore);
    } catch {
      // Ignore if Firestore cannot attach
    }
  }

  if (detected.hasSupabase && supabase) {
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
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'stock_ledger',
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

      cleanups.push(() => {
        void supabase?.removeChannel(channel);
      });
    } catch {
      // Ignore Supabase realtime channel error
    }
  }

  return () => {
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        // ignore cleanup error
      }
    }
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

  if (detected.hasSupabase && supabase) {
    try {
      const baseQuery = supabase.from('escrow_deals').select('*');
      const { data, error } = vendorSlug
        ? await baseQuery.eq('vendor_slug', vendorSlug).limit(200)
        : await baseQuery.limit(200);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const rec = row as Record<string, unknown>;
          const rawDeal = (rec.raw_deal || rec) as Record<string, unknown>;
          const dealId = String(rawDeal.dealId || rec.deal_id || '');
          if (dealId) {
            byId.set(dealId, {
              ...rawDeal,
              dealId,
              orderRef: rawDeal.orderRef || rec.order_ref || dealId,
              vendorSlug: rawDeal.vendorSlug || rec.vendor_slug || vendorSlug || 'store',
              status: rawDeal.status || rec.status || 'escrow_funded',
              escrowStage: rawDeal.escrowStage || rec.escrow_stage || 'in_vault',
            });
          }
        }
      }
    } catch {
      // Fall through to Firebase / IndexedDB
    }
  }

  if (detected.hasFirebase) {
    try {
      const q = vendorSlug
        ? query(
            collection(db, 'escrow_deals'),
            where('vendorSlug', '==', vendorSlug),
            limit(200)
          )
        : query(collection(db, 'escrow_deals'), limit(200));
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as Record<string, unknown>;
        const dealId = String(data.dealId || docSnap.id);
        if (dealId && !byId.has(dealId)) {
          byId.set(dealId, data);
        }
      }
    } catch {
      // Keep non-fatal fallback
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
      const res = await fetch(`${detected.supabaseUrl}/rest/v1/`, {
        headers: { apikey: detected.supabaseAnonKey },
      });
      const supaOk = res.ok || res.status === 401;
      const fsRes = detected.hasFirebase ? await testFirestoreConnection() : null;
      const ok = supaOk || Boolean(fsRes?.ok);
      currentSyncState = {
        ...currentSyncState,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        isOnline: true,
        lastConnectionCheckAt: Date.now(),
        connectionStatus: ok ? 'connected' : 'error',
        lastError: ok ? null : `HTTP ${res.status}`,
      };
      notifySyncListeners();
      return {
        ok,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        latencyMs: Date.now() - startedAt,
        message:
          supaOk && fsRes?.ok
            ? `Dual Cloud Verified: Supabase PostgreSQL + Firebase Firestore (${detected.firebaseProjectId}).`
            : supaOk
            ? 'Supabase PostgreSQL REST endpoint responded.'
            : fsRes?.ok
            ? `Firestore active (${detected.firebaseProjectId}); Supabase returned HTTP ${res.status}.`
            : `Supabase responded with status ${res.status}.`,
        envDiagnostics,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Connection failed';
      const fsRes = detected.hasFirebase ? await testFirestoreConnection() : null;
      const ok = Boolean(fsRes?.ok);
      currentSyncState = {
        ...currentSyncState,
        lastError: ok ? null : msg,
        connectionStatus: ok ? 'connected' : 'error',
        lastConnectionCheckAt: Date.now(),
      };
      notifySyncListeners();
      return {
        ok,
        provider: detected.provider,
        providerLabel: detected.providerLabel,
        latencyMs: Date.now() - startedAt,
        message: ok
          ? `Firestore connected (${detected.firebaseProjectId}); Supabase unreachable (${msg}).`
          : msg,
        envDiagnostics,
      };
    }
  }

  if (detected.hasFirebase) {
    const res = await testFirestoreConnection();
    currentSyncState = {
      ...currentSyncState,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      isOnline: !res.offline,
      lastConnectionCheckAt: Date.now(),
      connectionStatus: res.ok ? 'connected' : res.offline ? 'offline' : 'error',
      lastError: res.ok ? null : res.message,
    };
    notifySyncListeners();
    return {
      ok: res.ok,
      provider: detected.provider,
      providerLabel: detected.providerLabel,
      latencyMs: res.latencyMs,
      message: res.message,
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
