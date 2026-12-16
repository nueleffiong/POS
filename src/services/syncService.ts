import { db as dexieDb, CatalogItem, PendingSaleItem, UnsyncedSalesError } from '../db/db';
import { db as firestoreDb } from '../lib/firebase';
import { collection, query, where, getDocs, doc, runTransaction } from 'firebase/firestore';
import { supabase } from '../lib/supabase';

export type BackendType = 'firestore' | 'supabase';

export interface CheckoutPayload {
  receiptId: string;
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
}

export class SyncService {
  private static instance: SyncService;
  private isSyncing = false;
  private onlineListenerAttached = false;

  private constructor() {}

  public static getInstance(): SyncService {
    if (!SyncService.instance) {
      SyncService.instance = new SyncService();
    }
    return SyncService.instance;
  }

  public initOnlineListener() {
    if (this.onlineListenerAttached || typeof window === 'undefined') return;
    this.onlineListenerAttached = true;

    window.addEventListener('online', () => {
      console.log('Network reconnected. Triggering auto-flush of pending sales outbox...');
      void this.flushPendingSales();
    });
  }

  /**
   * Pulls delta catalog items from backend where updatedAt > lastSyncedAt
   */
  public async pullCatalogDelta(businessId: string, branchId: string, inventoryScopeId: string, backend: BackendType = 'firestore'): Promise<number> {
    try {
      const metaKey = `lastSyncedAt_${inventoryScopeId}`;
      const meta = await dexieDb.meta.get(metaKey);
      const lastSyncedAt = meta ? meta.value : 0;

      let remoteItems: CatalogItem[] = [];

      if (backend === 'firestore') {
        const q = query(
          collection(firestoreDb, 'catalog'),
          where('businessId', '==', businessId),
          where('inventoryScopeId', '==', inventoryScopeId)
        );
        const snap = await getDocs(q);
        remoteItems = snap.docs.map(d => d.data() as CatalogItem);
      } else if (backend === 'supabase' && supabase) {
        const { data, error } = await supabase
          .from('catalog')
          .select('*')
          .eq('business_id', businessId)
          .eq('inventory_scope_id', inventoryScopeId)
          .gt('updated_at', lastSyncedAt);

        if (!error && data) {
          remoteItems = data.map((row: any) => ({
            id: row.id,
            businessId: row.business_id,
            branchId: row.branch_id,
            inventoryScopeId: row.inventory_scope_id,
            sku: row.sku,
            barcode: row.barcode,
            name: row.name,
            category: row.category,
            price: Number(row.price),
            taxRate: Number(row.tax_rate),
            stockQty: Number(row.stock_qty),
            updatedAt: Number(row.updated_at),
          }));
        }
      }

      if (remoteItems.length > 0) {
        await dexieDb.catalog.bulkPut(remoteItems);
      }

      await dexieDb.meta.put({ key: metaKey, value: Date.now() });
      return remoteItems.length;
    } catch (err) {
      console.error('Failed to pull catalog delta:', err);
      return 0;
    }
  }

  /**
   * Optimistic Offline Checkout: Writes immutable receipt to Dexie pendingSales and decrements stock locally
   */
  public async processOptimisticCheckout(payload: CheckoutPayload): Promise<string> {
    const saleItem: PendingSaleItem = {
      receiptId: payload.receiptId,
      businessId: payload.businessId,
      branchId: payload.branchId,
      inventoryScopeId: payload.inventoryScopeId,
      cashierId: payload.cashierId,
      items: payload.items,
      subtotal: payload.subtotal,
      tax: payload.tax,
      total: payload.total,
      paymentMethod: payload.paymentMethod,
      createdAt: Date.now(),
      synced: false,
    };

    await dexieDb.transaction('rw', [dexieDb.catalog, dexieDb.pendingSales], async () => {
      await dexieDb.pendingSales.add(saleItem);

      for (const item of payload.items) {
        const catalogRecord = await dexieDb.catalog.get(item.productId);
        if (catalogRecord) {
          const newStock = Math.max(0, catalogRecord.stockQty - item.qty);
          await dexieDb.catalog.update(item.productId, {
            stockQty: newStock,
            updatedAt: Date.now(),
          });
        }
      }
    });

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void this.flushPendingSales();
    }

    return saleItem.receiptId;
  }

  /**
   * Atomic, Idempotent Server Push (Devices -> Server)
   */
  public async flushPendingSales(backend: BackendType = 'firestore'): Promise<void> {
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      const unsyncedSales = await dexieDb.pendingSales.where('synced').equals(0).toArray();
      if (unsyncedSales.length === 0) {
        this.isSyncing = false;
        return;
      }

      for (const sale of unsyncedSales) {
        try {
          if (backend === 'firestore') {
            await runTransaction(firestoreDb, async (transaction) => {
              const saleRef = doc(firestoreDb, 'sales', sale.receiptId);
              const saleDoc = await transaction.get(saleRef);

              if (saleDoc.exists()) {
                return;
              }

              for (const item of sale.items) {
                const prodRef = doc(firestoreDb, 'catalog', item.productId);
                const prodDoc = await transaction.get(prodRef);
                if (prodDoc.exists()) {
                  const currentStock = Number(prodDoc.data()?.stockQty || 0);
                  const updatedStock = Math.max(0, currentStock - item.qty);
                  transaction.update(prodRef, { stockQty: updatedStock, updatedAt: Date.now() });
                }
              }

              transaction.set(saleRef, {
                ...sale,
                syncedAt: Date.now(),
              });
            });
          } else if (backend === 'supabase' && supabase) {
            const { error } = await supabase.rpc('process_pos_sale', {
              p_receipt_id: sale.receiptId,
              p_business_id: sale.businessId,
              p_branch_id: sale.branchId,
              p_inventory_scope_id: sale.inventoryScopeId,
              p_cashier_id: sale.cashierId,
              p_items: sale.items,
              p_subtotal: sale.subtotal,
              p_tax: sale.tax,
              p_total: sale.total,
              p_payment_method: sale.paymentMethod,
              p_created_at: sale.createdAt,
            });

            if (error) throw error;
          }

          await dexieDb.pendingSales.update(sale.receiptId, { synced: true, syncError: undefined });
        } catch (err: any) {
          console.error(`Failed to sync receipt ${sale.receiptId}:`, err);
          await dexieDb.pendingSales.update(sale.receiptId, {
            syncError: err?.message || String(err),
          });
        }
      }
    } finally {
      this.isSyncing = false;
    }
  }

  // Tiered Database Clearing Methods
  public async clearCashierSession(businessId: string, branchId: string, cashierId: string): Promise<void> {
    await dexieDb.clearCashierSession(businessId, branchId, cashierId);
  }

  public async clearBranchCatalogCache(businessId: string, branchId: string, inventoryScopeId?: string, backend: BackendType = 'firestore'): Promise<void> {
    await dexieDb.clearBranchCatalogCache(businessId, branchId, inventoryScopeId);
    await this.pullCatalogDelta(businessId, branchId, inventoryScopeId || businessId, backend);
  }

  public async hardResetLocalDatabase(options?: { force?: boolean }): Promise<void> {
    await dexieDb.hardResetLocalDatabase(options);
  }
}

export const syncService = SyncService.getInstance();
export { UnsyncedSalesError };
