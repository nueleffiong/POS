import Dexie, { Table } from 'dexie';

export interface CatalogItem {
  id: string;
  businessId: string;
  branchId: string;
  inventoryScopeId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  price: number;
  taxRate: number;
  stockQty: number;
  updatedAt: number;
  [key: string]: any;
}

export interface ActiveCartItem {
  cartKey: string; // [businessId+branchId+cashierId]
  businessId: string;
  branchId: string;
  cashierId: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    price: number;
    qty: number;
    taxRate: number;
  }>;
  updatedAt: number;
}

export interface PendingSaleItem {
  receiptId: string; // UUID
  businessId: string;
  branchId: string;
  inventoryScopeId: string;
  cashierId: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    price: number;
    qty: number;
    taxRate: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: string;
  createdAt: number;
  synced: boolean;
  syncError?: string;
}

export interface MetaRecord {
  key: string; // e.g., lastSyncedAt_[scopeId]
  value: any;
}

export class UnsyncedSalesError extends Error {
  unsyncedCount: number;
  constructor(unsyncedCount: number, message?: string) {
    super(message || `Operation blocked: ${unsyncedCount} unsynced offline POS receipt(s) pending sync.`);
    this.name = 'UnsyncedSalesError';
    this.unsyncedCount = unsyncedCount;
  }
}

export class MbiteosDatabase extends Dexie {
  catalog!: Table<CatalogItem, string>;
  activeCarts!: Table<ActiveCartItem, string>;
  pendingSales!: Table<PendingSaleItem, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('MbiteosOfflineDB_v2');
    this.version(1).stores({
      catalog: 'id, [businessId+branchId], [businessId+branchId+category], [businessId+branchId+barcode], inventoryScopeId, updatedAt',
      activeCarts: 'cartKey, [businessId+branchId]',
      pendingSales: 'receiptId, synced, [businessId+branchId], createdAt',
      meta: 'key',
    });
  }

  /**
   * 1. clearCashierSession (Safe Shift Logout)
   * Clears only activeCarts for that specific cashier/terminal. Preserves catalog, meta, and pendingSales.
   */
  async clearCashierSession(businessId: string, branchId: string, cashierId: string): Promise<void> {
    const carts = await this.activeCarts
      .where('businessId')
      .equals(businessId)
      .and(c => c.branchId === branchId && c.cashierId === cashierId)
      .toArray();

    const keys = carts.map(c => c.cartKey);
    if (keys.length > 0) {
      await this.activeCarts.bulkDelete(keys);
    }
  }

  /**
   * 2. clearBranchCatalogCache (Force Catalog & Stock Resync)
   * Deletes catalog records matching branch/scope and removes lastSyncedAt cursor from meta.
   * Preserves pendingSales and activeCarts.
   */
  async clearBranchCatalogCache(businessId: string, branchId: string, inventoryScopeId?: string): Promise<void> {
    const unsyncedCount = await this.pendingSales
      .where('synced')
      .equals(0)
      .and(s => s.businessId === businessId && s.branchId === branchId)
      .count();

    if (unsyncedCount > 0) {
      throw new UnsyncedSalesError(
        unsyncedCount,
        `Cannot clear catalog cache: ${unsyncedCount} unsynced offline POS receipt(s) found for this branch.`
      );
    }

    const scope = inventoryScopeId || businessId;
    await this.transaction('rw', [this.catalog, this.meta], async () => {
      const items = await this.catalog.where('inventoryScopeId').equals(scope).toArray();
      const ids = items.map(i => i.id);
      if (ids.length > 0) {
        await this.catalog.bulkDelete(ids);
      }
      await this.meta.delete(`lastSyncedAt_${scope}`);
    });
  }

  /**
   * 3. hardResetLocalDatabase (Full Terminal Wipe)
   * Checks unsynced records in pendingSales. If unsyncedCount > 0 and !options?.force, throws UnsyncedSalesError.
   * Clears all stores in a readwrite transaction without deleting the Dexie database instance (keeping live queries reactive).
   */
  async hardResetLocalDatabase(options?: { force?: boolean }): Promise<void> {
    const unsyncedCount = await this.pendingSales.where('synced').equals(0).count();
    if (unsyncedCount > 0 && !options?.force) {
      throw new UnsyncedSalesError(
        unsyncedCount,
        `Hard reset blocked: ${unsyncedCount} unsynced offline POS receipt(s) are pending server sync. Pass force: true or sync first.`
      );
    }

    await this.transaction('rw', [this.catalog, this.activeCarts, this.pendingSales, this.meta], async () => {
      await this.catalog.clear();
      await this.activeCarts.clear();
      await this.pendingSales.clear();
      await this.meta.clear();
    });
  }
}

export const db = new MbiteosDatabase();
