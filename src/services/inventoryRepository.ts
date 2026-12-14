import {
  collection,
  doc,
  getDocs,
  limit,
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

function getEnvValue(key: string): string {
  try {
    const envMeta = (import.meta as unknown as { env?: Record<string, string | undefined> })?.env;
    return String(envMeta?.[key] || '').trim();
  } catch {
    return '';
  }
}

export function detectCloudBackendProvider(): {
  provider: CloudBackendProvider;
  providerLabel: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  firebaseProjectId?: string;
} {
  const supabaseUrl = getEnvValue('VITE_SUPABASE_URL');
  const supabaseAnonKey = getEnvValue('VITE_SUPABASE_ANON_KEY');
  const hasSupabase = Boolean(supabaseUrl && supabaseAnonKey);
  const hasFirebase = hasConfiguredFirebaseEnv();

  if (hasSupabase && hasFirebase) {
    const cfg = getActiveFirebaseConfig();
    return {
      provider: 'supabase_postgres',
      providerLabel: `Dual Cloud Active: Supabase + Firebase (${cfg.projectId})`,
      supabaseUrl: supabaseUrl.replace(/\/$/, ''),
      supabaseAnonKey,
      firebaseProjectId: cfg.projectId,
    };
  }
  if (hasSupabase) {
    return {
      provider: 'supabase_postgres',
      providerLabel: 'Cloud DB Connected (Supabase)',
      supabaseUrl: supabaseUrl.replace(/\/$/, ''),
      supabaseAnonKey,
    };
  }
  if (hasFirebase) {
    const cfg = getActiveFirebaseConfig();
    return {
      provider: 'firebase_firestore',
      providerLabel: `Cloud DB Connected (Firebase Firestore - ${cfg.projectId})`,
      firebaseProjectId: cfg.projectId,
    };
  }
  return {
    provider: 'indexeddb_local',
    providerLabel: 'Local Mode — Connect Cloud DB in Settings to sync across devices',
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
    ownerUid: auth.currentUser?.uid,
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

  return {
    id: adj.id,
    businessId: meta?.businessId || 'default',
    branchId: meta?.branchId || 'main',
    ownerUid: auth.currentUser?.uid,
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

async function pushMutationToCloud(mutation: OfflineSyncMutation): Promise<boolean> {
  const detected = detectCloudBackendProvider();

  if (detected.provider === 'supabase_postgres' && detected.supabaseUrl && detected.supabaseAnonKey) {
    const res = await fetch(`${detected.supabaseUrl}/rest/v1/${mutation.collection}`, {
      method: 'POST',
      headers: {
        apikey: detected.supabaseAnonKey,
        Authorization: `Bearer ${detected.supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(mutation.payload),
    });
    if (!res.ok) {
      throw new Error(`Supabase sync failed (${res.status})`);
    }
    return true;
  }

  if (detected.provider === 'firebase_firestore') {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      // Remain queued safely until Firebase Auth user is signed in
      return false;
    }

    const sanitizedPayload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(mutation.payload)) {
      if (k !== 'rawProduct' && v !== undefined) {
        sanitizedPayload[k] = v;
      }
    }
    sanitizedPayload.ownerUid = uid;

    const path = `${mutation.collection}/${mutation.docId}`;
    try {
      await setDoc(doc(db, mutation.collection, mutation.docId), sanitizedPayload, {
        merge: mutation.operation === 'upsert',
      });
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  return false;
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
        // Provider not yet authenticated or local-only mode; stop early cleanly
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
    const cached = await hydrateWorkspaceCache(businessId);
    return { products: cached.products, pulledCount: 0 };
  }

  await flushSyncQueue();

  if (detected.provider === 'firebase_firestore' && auth.currentUser?.uid) {
    try {
      const q = businessId
        ? query(
            collection(db, 'products'),
            where('ownerUid', '==', auth.currentUser.uid),
            where('businessId', '==', businessId),
            limit(250)
          )
        : query(
            collection(db, 'products'),
            where('ownerUid', '==', auth.currentUser.uid),
            limit(250)
          );
      const snap = await getDocs(q);
      const pulled: Product[] = [];
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as Partial<PersistedProductDoc>;
        if (data.id && data.name) {
          const reconstructed: Product = data.rawProduct || {
            id: data.id,
            businessId: data.businessId,
            branchId: data.branchId,
            sku: data.sku || data.id,
            barcode: data.barcode || '',
            name: data.name,
            category: data.category || 'General',
            costPrice: Number(data.costPrice) || 0,
            sellingPrice: Number(data.retailPrice) || 0,
            price: Number(data.retailPrice) || 0,
            wholesalePrice: Number(data.wholesalePrice) || Number(data.retailPrice) || 0,
            stock: Number(data.stockQty) || 0,
            reorderLevel: 5,
            unit: 'unit',
            unitsPerBulk: Number(data.cartonSize) || 1,
            expiryDate: '',
          };
          pulled.push(reconstructed);
          await idbPutEntity(
            'products',
            reconstructed.id,
            data.businessId || businessId || 'default',
            toPersistedProductDoc(
              reconstructed,
              data.businessId || businessId || 'default',
              data.branchId || 'main'
            ) as unknown as Record<string, unknown>
          );
        }
      }
      currentSyncState = {
        ...currentSyncState,
        lastSyncedAt: Date.now(),
        lastError: null,
        connectionStatus: 'connected',
      };
      notifySyncListeners();
      return { products: pulled, pulledCount: pulled.length };
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'products');
    }
  }

  const cached = await hydrateWorkspaceCache(businessId);
  return { products: cached.products, pulledCount: 0 };
}

export async function testCloudDatabaseConnection(): Promise<{
  ok: boolean;
  provider: CloudBackendProvider;
  providerLabel: string;
  latencyMs: number;
  message: string;
}> {
  const detected = detectCloudBackendProvider();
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
    };
  }

  if (detected.provider === 'supabase_postgres' && detected.supabaseUrl && detected.supabaseAnonKey) {
    try {
      const res = await fetch(`${detected.supabaseUrl}/rest/v1/`, {
        headers: { apikey: detected.supabaseAnonKey },
      });
      const ok = res.ok || res.status === 401;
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
        message: ok
          ? 'Supabase PostgreSQL REST endpoint responded.'
          : `Supabase responded with status ${res.status}.`,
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
      };
    }
  }

  if (detected.provider === 'firebase_firestore') {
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
