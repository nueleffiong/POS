import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db as dexieDb, UnsyncedSalesError } from '../db/db';
import { syncService, BackendType } from '../services/syncService';

export function useBranchCatalog(businessId: string, branchId: string, inventoryScopeId: string, searchCategory?: string) {
  return useLiveQuery(async () => {
    let collection = dexieDb.catalog
      .where('inventoryScopeId')
      .equals(inventoryScopeId);

    const items = await collection.toArray();
    if (searchCategory && searchCategory !== 'All' && searchCategory !== '') {
      return items.filter(i => i.category.toLowerCase() === searchCategory.toLowerCase());
    }
    return items;
  }, [businessId, branchId, inventoryScopeId, searchCategory]) || [];
}

export function useBarcodeLookup(inventoryScopeId: string, barcodeOrSku: string) {
  return useLiveQuery(async () => {
    if (!barcodeOrSku || barcodeOrSku.trim() === '') return null;
    const cleanQuery = barcodeOrSku.trim().toLowerCase();

    const allItems = await dexieDb.catalog
      .where('inventoryScopeId')
      .equals(inventoryScopeId)
      .toArray();

    return allItems.find(
      i => (i.barcode && i.barcode.toLowerCase() === cleanQuery) ||
           (i.sku && i.sku.toLowerCase() === cleanQuery) ||
           i.id.toLowerCase() === cleanQuery
    ) || null;
  }, [inventoryScopeId, barcodeOrSku]);
}

export function usePendingSalesCount() {
  return useLiveQuery(async () => {
    return await dexieDb.pendingSales.where('synced').equals(0).count();
  }, []) || 0;
}

export function useDatabaseMaintenance() {
  const [isClearing, setIsClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearCashierSession = async (businessId: string, branchId: string, cashierId: string) => {
    setIsClearing(true);
    setError(null);
    try {
      await syncService.clearCashierSession(businessId, branchId, cashierId);
    } catch (err: any) {
      setError(err?.message || String(err));
      throw err;
    } finally {
      setIsClearing(false);
    }
  };

  const refreshCatalogCache = async (businessId: string, branchId: string, inventoryScopeId?: string, backend: BackendType = 'firestore') => {
    setIsClearing(true);
    setError(null);
    try {
      await syncService.clearBranchCatalogCache(businessId, branchId, inventoryScopeId, backend);
    } catch (err: any) {
      setError(err?.message || String(err));
      throw err;
    } finally {
      setIsClearing(false);
    }
  };

  const hardResetDatabase = async (options?: { force?: boolean }) => {
    setIsClearing(true);
    setError(null);
    try {
      await syncService.hardResetLocalDatabase(options);
    } catch (err: any) {
      setError(err?.message || String(err));
      throw err;
    } finally {
      setIsClearing(false);
    }
  };

  return {
    clearCashierSession,
    refreshCatalogCache,
    hardResetDatabase,
    isClearing,
    error,
    UnsyncedSalesError,
  };
}
