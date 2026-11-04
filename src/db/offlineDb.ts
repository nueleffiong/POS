import Dexie, { type Table } from 'dexie';
import { Product, Order } from '../types/paysync';

export interface CachedProduct {
  id: string;
  branchId: string;
  name: string;
  price: number;
  sellingPrice: number;
  costPrice: number;
  stock: number;
  category: string;
  barcode: string;
  sku: string;
  updatedAt: number;
}

export interface OfflineOrderQueueItem {
  id: string;
  branchId: string;
  invoiceNumber: string;
  receiptNumber: string;
  totalAmount: number;
  paymentMethod: string;
  status: 'pending_sync' | 'synced' | 'failed';
  createdAt: number;
  syncedAt?: number;
  itemsCount: number;
  orderData: Order;
  contentHash: string;
  currency?: string;
  countryCode?: string;
  paymentAdapterId?: string;
}

export interface SessionCacheRecord {
  key: string;
  token: string;
  cashierId: string;
  cashierName: string;
  branchId: string;
  expiresAt: number;
}

export class PaySyncOfflineDB extends Dexie {
  cachedProducts!: Table<CachedProduct, string>;
  offlineOrdersQueue!: Table<OfflineOrderQueueItem, string>;
  sessionCache!: Table<SessionCacheRecord, string>;

  constructor() {
    super('PaySyncOfflineDB');
    this.version(1).stores({
      cachedProducts: 'id, branchId, category, barcode, sku, updatedAt',
      offlineOrdersQueue: 'id, branchId, invoiceNumber, receiptNumber, status, createdAt',
      sessionCache: 'key, branchId, cashierId, expiresAt',
    });
  }
}

export const offlineDb = new PaySyncOfflineDB();

// Helper Methods
export async function cacheBranchProducts(products: Product[], branchId: string): Promise<void> {
  try {
    const records: CachedProduct[] = products.map((p) => ({
      id: p.id,
      branchId,
      name: p.name,
      price: p.price || p.sellingPrice,
      sellingPrice: p.sellingPrice || p.price,
      costPrice: p.costPrice,
      stock: p.stock,
      category: p.category,
      barcode: p.barcode,
      sku: p.sku,
      updatedAt: Date.now(),
    }));

    await offlineDb.cachedProducts.bulkPut(records);
  } catch (err) {
    console.warn('PaySync Dexie: Error caching products', err);
  }
}

export async function getCachedBranchProducts(branchId: string): Promise<CachedProduct[]> {
  try {
    return await offlineDb.cachedProducts.where('branchId').equals(branchId).toArray();
  } catch (err) {
    console.warn('PaySync Dexie: Error retrieving cached products', err);
    return [];
  }
}

export async function enqueueOfflineOrder(order: Order, branchId: string): Promise<OfflineOrderQueueItem> {
  const hash = `hash-${order.id}-${order.totalAmount}-${order.createdAt}`;
  const item: OfflineOrderQueueItem = {
    id: order.id,
    branchId,
    invoiceNumber: order.receiptNumber,
    receiptNumber: order.receiptNumber,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    status: 'pending_sync',
    createdAt: order.createdAt || Date.now(),
    itemsCount: order.items.length,
    orderData: order,
    contentHash: hash,
  };

  try {
    await offlineDb.offlineOrdersQueue.put(item);
  } catch (err) {
    console.warn('PaySync Dexie: Error enqueueing offline order', err);
  }

  return item;
}

export async function getPendingOfflineOrders(branchId?: string): Promise<OfflineOrderQueueItem[]> {
  try {
    if (branchId) {
      return await offlineDb.offlineOrdersQueue
        .where('branchId')
        .equals(branchId)
        .and((item) => item.status === 'pending_sync')
        .toArray();
    }
    return await offlineDb.offlineOrdersQueue.where('status').equals('pending_sync').toArray();
  } catch (err) {
    console.warn('PaySync Dexie: Error fetching pending offline orders', err);
    return [];
  }
}

export async function markOfflineOrderSynced(id: string): Promise<void> {
  try {
    await offlineDb.offlineOrdersQueue.update(id, {
      status: 'synced',
      syncedAt: Date.now(),
    });
  } catch (err) {
    console.warn('PaySync Dexie: Error marking order synced', err);
  }
}

export async function clearSyncedOfflineOrders(): Promise<void> {
  try {
    await offlineDb.offlineOrdersQueue.where('status').equals('synced').delete();
  } catch (err) {
    console.warn('PaySync Dexie: Error clearing synced orders', err);
  }
}
