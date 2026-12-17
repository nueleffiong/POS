import type { Product } from '../types/paysync';
import { normalizeAuthEmail } from '../utils/authPersistenceLogic';
import {
  getDatabaseAdapter,
  type CloudBackendType,
  type PosSaleAtomicItem,
  type PosSaleAtomicPayload,
} from './databaseAdapter';

export interface OfflineReceiptRecord extends PosSaleAtomicPayload {
  receiptNumber?: string;
  branchName?: string;
  cashierName?: string;
  createdAt: number;
  status: 'pending' | 'failed';
  attempts: number;
  lastError?: string;
}

export interface OfflineCatalogSnapshot {
  businessId: string;
  backend: CloudBackendType;
  ownerEmail: string;
  updatedAt: number;
  products: Product[];
}

const DB_NAME = 'MbiteOS_OfflineVault_v2';
const DB_VERSION = 1;
const STORE_CATALOG = 'offline_catalog';
const STORE_RECEIPTS = 'offline_receipts';

const memoryCatalogFallback = new Map<string, OfflineCatalogSnapshot>();
const memoryReceiptsFallback = new Map<string, OfflineReceiptRecord[]>();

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

export function getOfflineCatalogKey(businessId: string): string {
  const cleanBiz = String(businessId || 'biz_default').trim() || 'biz_default';
  return `mbite_offline_catalog_${cleanBiz}`;
}

export function getOfflineReceiptsKey(businessId: string): string {
  const cleanBiz = String(businessId || 'biz_default').trim() || 'biz_default';
  return `mbite_offline_receipts_${cleanBiz}`;
}

export function getTenantNamespacedKey(params: {
  backend: CloudBackendType;
  userEmail?: string;
  businessId?: string;
  key: string;
}): string {
  const emailPart = normalizeAuthEmail(params.userEmail || 'guest') || 'guest';
  const bizPart = String(params.businessId || 'biz_default').trim() || 'biz_default';
  return `mbite_${params.backend}_${emailPart}_${bizPart}_${params.key}`;
}

/**
 * Purges legacy generic `mbite_sync_queue` leftovers immediately on boot.
 */
export function purgeLegacyGenericSyncQueue(): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.removeItem('mbite_sync_queue');
  } catch {
    // ignore
  }
}

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CATALOG)) {
          db.createObjectStore(STORE_CATALOG, { keyPath: 'storageKey' });
        }
        if (!db.objectStoreNames.contains(STORE_RECEIPTS)) {
          const receiptsStore = db.createObjectStore(STORE_RECEIPTS, { keyPath: 'p_sale_id' });
          receiptsStore.createIndex('by_business', 'p_business_id', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineCatalogSnapshot(params: {
  businessId: string;
  products: Product[];
  backend?: CloudBackendType;
  ownerEmail?: string;
}): Promise<void> {
  const businessId = String(params.businessId || 'biz_default').trim();
  if (!businessId) return;
  const catalogKey = getOfflineCatalogKey(businessId);
  const snapshot: OfflineCatalogSnapshot = {
    businessId,
    backend: params.backend || 'firestore',
    ownerEmail: normalizeAuthEmail(params.ownerEmail || ''),
    updatedAt: Date.now(),
    products: params.products,
  };

  memoryCatalogFallback.set(catalogKey, snapshot);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(catalogKey, JSON.stringify(snapshot));
    } catch {
      // ignore quota limits
    }
  }

  const db = await openVaultDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_CATALOG, 'readwrite');
      tx.objectStore(STORE_CATALOG).put({ storageKey: catalogKey, ...snapshot });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadOfflineCatalogSnapshot(businessId: string): Promise<Product[]> {
  const catalogKey = getOfflineCatalogKey(businessId);
  const db = await openVaultDb();
  if (db) {
    const idbProducts = await new Promise<Product[] | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_CATALOG, 'readonly');
        const req = tx.objectStore(STORE_CATALOG).get(catalogKey);
        req.onsuccess = () => {
          const rec = req.result as OfflineCatalogSnapshot | undefined;
          resolve(Array.isArray(rec?.products) ? rec.products : null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (idbProducts) return idbProducts;
  }

  const storage = getSafeStorage();
  if (storage) {
    try {
      const raw = storage.getItem(catalogKey);
      if (raw) {
        const parsed = JSON.parse(raw) as OfflineCatalogSnapshot;
        if (Array.isArray(parsed?.products)) return parsed.products;
      }
    } catch {
      // ignore
    }
  }

  return memoryCatalogFallback.get(catalogKey)?.products || [];
}

function readFallbackReceipts(businessId: string): OfflineReceiptRecord[] {
  const key = getOfflineReceiptsKey(businessId);
  const storage = getSafeStorage();
  if (storage) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as OfflineReceiptRecord[];
      }
    } catch {
      // ignore
    }
  }
  return [...(memoryReceiptsFallback.get(key) || [])];
}

function writeFallbackReceipts(businessId: string, rows: OfflineReceiptRecord[]): void {
  const key = getOfflineReceiptsKey(businessId);
  memoryReceiptsFallback.set(key, [...rows]);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(rows));
    } catch {
      // ignore
    }
  }
}

export function buildMinimalReceiptPayload(input: {
  saleId: string;
  businessId: string;
  branchId: string;
  cashierEmail: string;
  totalAmount: number;
  paymentMethod: string;
  items: PosSaleAtomicItem[];
  receiptNumber?: string;
  branchName?: string;
  cashierName?: string;
}): OfflineReceiptRecord {
  return {
    p_sale_id: String(input.saleId).trim(),
    p_business_id: String(input.businessId || 'biz_default').trim(),
    p_branch_id: String(input.branchId || 'main').trim(),
    p_cashier_email: normalizeAuthEmail(input.cashierEmail || ''),
    p_total_amount: Number(input.totalAmount) || 0,
    p_payment_method: String(input.paymentMethod || 'cash').trim(),
    p_items: (input.items || []).map((item) => ({
      product_id: String(item.product_id),
      qty: Math.max(0, Number(item.qty) || 0),
      unit_price: Number(item.unit_price) || 0,
    })),
    receiptNumber: input.receiptNumber,
    branchName: input.branchName,
    cashierName: input.cashierName,
    createdAt: Date.now(),
    status: 'pending',
    attempts: 0,
  };
}

export async function enqueueOfflineReceipt(
  record: OfflineReceiptRecord
): Promise<OfflineReceiptRecord[]> {
  purgeLegacyGenericSyncQueue();
  const businessId = record.p_business_id;
  const current = await listOfflineReceipts(businessId);
  const existingIdx = current.findIndex((r) => r.p_sale_id === record.p_sale_id);
  const nextList =
    existingIdx >= 0
      ? current.map((r, i) => (i === existingIdx ? record : r))
      : [...current, record];

  writeFallbackReceipts(businessId, nextList);

  const db = await openVaultDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_RECEIPTS, 'readwrite');
        tx.objectStore(STORE_RECEIPTS).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  return nextList.sort((a, b) => a.createdAt - b.createdAt);
}

export async function listOfflineReceipts(businessId: string): Promise<OfflineReceiptRecord[]> {
  const cleanBiz = String(businessId || '').trim();
  if (!cleanBiz) return [];
  const db = await openVaultDb();
  if (db) {
    const idbRows = await new Promise<OfflineReceiptRecord[] | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_RECEIPTS, 'readonly');
        const index = tx.objectStore(STORE_RECEIPTS).index('by_business');
        const req = index.getAll(cleanBiz);
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? (req.result as OfflineReceiptRecord[]) : [];
          resolve(rows.sort((a, b) => a.createdAt - b.createdAt));
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (idbRows && idbRows.length > 0) return idbRows;
  }
  return readFallbackReceipts(cleanBiz).sort((a, b) => a.createdAt - b.createdAt);
}

async function deleteOfflineReceiptFromStores(businessId: string, saleId: string): Promise<void> {
  const current = readFallbackReceipts(businessId).filter((r) => r.p_sale_id !== saleId);
  writeFallbackReceipts(businessId, current);
  const db = await openVaultDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_RECEIPTS, 'readwrite');
        tx.objectStore(STORE_RECEIPTS).delete(saleId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
}

export async function flushOfflineReceiptsQueue(
  businessId: string,
  overrideReplayFn?: (payload: PosSaleAtomicPayload) => Promise<{ ok: boolean; error?: string }>
): Promise<{
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
  lastError: string | null;
}> {
  const queue = await listOfflineReceipts(businessId);
  if (queue.length === 0) {
    return { syncedCount: 0, failedCount: 0, remainingCount: 0, lastError: null };
  }

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  if (!isOnline && !overrideReplayFn) {
    return {
      syncedCount: 0,
      failedCount: queue.filter((r) => r.status === 'failed').length,
      remainingCount: queue.length,
      lastError: null,
    };
  }

  const adapter = getDatabaseAdapter();
  const replay = overrideReplayFn || ((p: PosSaleAtomicPayload) => adapter.recordPosSaleAtomic(p));

  let syncedCount = 0;
  let lastError: string | null = null;

  for (const rec of queue) {
    const payload: PosSaleAtomicPayload = {
      p_sale_id: rec.p_sale_id,
      p_business_id: rec.p_business_id,
      p_branch_id: rec.p_branch_id,
      p_cashier_email: rec.p_cashier_email,
      p_total_amount: rec.p_total_amount,
      p_payment_method: rec.p_payment_method,
      p_items: rec.p_items,
    };

    try {
      const res = await replay(payload);
      if (res.ok) {
        await deleteOfflineReceiptFromStores(businessId, rec.p_sale_id);
        syncedCount += 1;
      } else {
        lastError = res.error || 'Receipt sync failed';
        await enqueueOfflineReceipt({
          ...rec,
          status: 'failed',
          attempts: rec.attempts + 1,
          lastError,
        });
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Receipt sync network failure';
      await enqueueOfflineReceipt({
        ...rec,
        status: 'failed',
        attempts: rec.attempts + 1,
        lastError,
      });
      break;
    }
  }

  const remaining = await listOfflineReceipts(businessId);
  return {
    syncedCount,
    failedCount: remaining.filter((r) => r.status === 'failed').length,
    remainingCount: remaining.length,
    lastError,
  };
}

export async function clearFailedOfflineReceipts(
  businessId: string,
  saleId?: string
): Promise<OfflineReceiptRecord[]> {
  const queue = await listOfflineReceipts(businessId);
  const toDelete = queue.filter((r) => (saleId ? r.p_sale_id === saleId : r.status === 'failed'));
  for (const rec of toDelete) {
    await deleteOfflineReceiptFromStores(businessId, rec.p_sale_id);
  }
  return listOfflineReceipts(businessId);
}

export async function exportFailedOfflineReceipts(
  businessId: string,
  format: 'json' | 'csv' = 'json'
): Promise<{ filename: string; mimeType: string; content: string; count: number }> {
  const queue = await listOfflineReceipts(businessId);
  const failed = queue.filter((r) => r.status === 'failed');
  const exportList = failed.length > 0 ? failed : queue;
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'csv') {
    const header = [
      'p_sale_id',
      'receiptNumber',
      'p_business_id',
      'p_branch_id',
      'p_cashier_email',
      'p_total_amount',
      'p_payment_method',
      'items_json',
      'attempts',
      'lastError',
    ].join(',');
    const rows = exportList.map((r) =>
      [
        JSON.stringify(r.p_sale_id),
        JSON.stringify(r.receiptNumber || ''),
        JSON.stringify(r.p_business_id),
        JSON.stringify(r.p_branch_id),
        JSON.stringify(r.p_cashier_email),
        String(r.p_total_amount),
        JSON.stringify(r.p_payment_method),
        JSON.stringify(JSON.stringify(r.p_items)),
        String(r.attempts),
        JSON.stringify(r.lastError || ''),
      ].join(',')
    );
    const content = [header, ...rows].join('\n');
    const filename = `mbite_failed_receipts_${businessId}_${stamp}.csv`;
    triggerBrowserDownload(filename, 'text/csv;charset=utf-8;', content);
    return { filename, mimeType: 'text/csv;charset=utf-8;', content, count: exportList.length };
  }

  const content = JSON.stringify(exportList, null, 2);
  const filename = `mbite_failed_receipts_${businessId}_${stamp}.json`;
  triggerBrowserDownload(filename, 'application/json', content);
  return { filename, mimeType: 'application/json', content, count: exportList.length };
}

function triggerBrowserDownload(filename: string, mimeType: string, content: string): void {
  if (typeof document === 'undefined') return;
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    // ignore headless download failures
  }
}

export async function clearBusinessOfflineVault(businessId: string): Promise<void> {
  const catalogKey = getOfflineCatalogKey(businessId);
  const receiptsKey = getOfflineReceiptsKey(businessId);
  memoryCatalogFallback.delete(catalogKey);
  memoryReceiptsFallback.delete(receiptsKey);
  const storage = getSafeStorage();
  if (storage) {
    try {
      storage.removeItem(catalogKey);
      storage.removeItem(receiptsKey);
      storage.removeItem('mbite_sync_queue');
    } catch {
      // ignore
    }
  }
  const db = await openVaultDb();
  if (db) {
    const current = await listOfflineReceipts(businessId);
    for (const r of current) {
      await deleteOfflineReceiptFromStores(businessId, r.p_sale_id);
    }
  }
}
