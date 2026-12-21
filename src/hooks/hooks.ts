import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  auth,
  getFirebaseDb,
  handleFirestoreError,
  onAuthStateChanged,
  OperationType,
} from '../lib/firebase';
import {
  mergeCatalogAndInventoryLeftJoin,
  normalizeCatalogDoc,
  normalizeInventoryDoc,
  normalizeSalesReceiptRecord,
  type CatalogItemRecord,
  type InventoryDocRecord,
  type InventoryPoolMode,
  type RealtimeSaleRecord,
} from '../utils/realtimeCatalogLogic';

export class UnsyncedSalesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsyncedSalesError';
  }
}

function useFirebaseAuthReadyUid(): { authReady: boolean; uid: string | null } {
  const [state, setState] = useState<{ authReady: boolean; uid: string | null }>(() => ({
    authReady: Boolean(auth.currentUser),
    uid: auth.currentUser?.uid ?? null,
  }));

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setState({ authReady: true, uid: user?.uid ?? null });
    });
    return unsub;
  }, []);

  return state;
}

function isPlaceholderBusinessId(businessId: string): boolean {
  const clean = String(businessId || '').trim();
  return !clean || clean === 'biz_default' || clean === 'biz-default';
}

export function useBranchCatalog(
  businessId: string,
  branchId: string,
  inventoryScopeId: string,
  searchCategory?: string
): CatalogItemRecord[] {
  const { authReady, uid } = useFirebaseAuthReadyUid();
  const [catalogDocs, setCatalogDocs] = useState<CatalogItemRecord[]>([]);
  const [inventoryDocs, setInventoryDocs] = useState<InventoryDocRecord[]>([]);

  const mode: InventoryPoolMode =
    inventoryScopeId && branchId && inventoryScopeId === `${businessId}_${branchId}`
      ? 'branch_strict'
      : 'shared_pool';

  useEffect(() => {
    const fsDb = getFirebaseDb();
    if (!authReady || !uid || !fsDb || isPlaceholderBusinessId(businessId)) {
      setCatalogDocs([]);
      setInventoryDocs([]);
      return;
    }

    const catalogPath = `businesses/${businessId}/catalog`;
    const inventoryPath = `businesses/${businessId}/inventory`;

    const catalogQuery = query(collection(fsDb, catalogPath), limit(500));
    const inventoryQuery = query(collection(fsDb, inventoryPath), limit(500));

    const unsubCatalog = onSnapshot(
      catalogQuery,
      (snap) => {
        const next = snap.docs.map((d) =>
          normalizeCatalogDoc(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
            businessId,
            branchId || 'main',
            inventoryScopeId || businessId
          )
        );
        setCatalogDocs(next);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, catalogPath);
      }
    );

    const unsubInventory = onSnapshot(
      inventoryQuery,
      (snap) => {
        const next = snap.docs.map((d) =>
          normalizeInventoryDoc(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
            businessId
          )
        );
        setInventoryDocs(next);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, inventoryPath);
      }
    );

    return () => {
      unsubCatalog();
      unsubInventory();
    };
  }, [authReady, uid, businessId, branchId, inventoryScopeId]);

  return useMemo(
    () =>
      mergeCatalogAndInventoryLeftJoin(catalogDocs, inventoryDocs, {
        businessId,
        branchId: branchId || 'main',
        inventoryMode: mode,
        searchCategory,
      }),
    [catalogDocs, inventoryDocs, businessId, branchId, mode, searchCategory]
  );
}

export function useBranchInventory(
  businessId: string,
  branchId: string,
  inventoryScopeId: string,
  searchCategory?: string
) {
  const items = useBranchCatalog(businessId, branchId, inventoryScopeId, searchCategory);
  return {
    items,
    loading: false,
  };
}

export function useBarcodeLookup(
  inventoryScopeId: string,
  barcodeOrSku: string,
  businessIdOverride?: string,
  branchIdOverride?: string
): CatalogItemRecord | null {
  const inferredBusinessId =
    businessIdOverride ||
    (inventoryScopeId.includes('_') ? inventoryScopeId.split('_')[0] : inventoryScopeId);
  const inferredBranchId = branchIdOverride || 'main';
  const items = useBranchCatalog(inferredBusinessId, inferredBranchId, inventoryScopeId);

  return useMemo(() => {
    const cleanQuery = barcodeOrSku.trim().toLowerCase();
    if (!cleanQuery) return null;
    return (
      items.find(
        (item) =>
          (item.barcode && item.barcode.toLowerCase() === cleanQuery) ||
          (item.sku && item.sku.toLowerCase() === cleanQuery) ||
          item.id.toLowerCase() === cleanQuery
      ) || null
    );
  }, [items, barcodeOrSku]);
}

export function useSalesHistory(
  businessId: string,
  branchId?: string,
  maxResults = 150
): RealtimeSaleRecord[] {
  const { authReady, uid } = useFirebaseAuthReadyUid();
  const [sales, setSales] = useState<RealtimeSaleRecord[]>([]);

  useEffect(() => {
    const fsDb = getFirebaseDb();
    if (!authReady || !uid || !fsDb || isPlaceholderBusinessId(businessId)) {
      setSales([]);
      return;
    }

    const salesPath = `businesses/${businessId}/sales`;
    const salesQuery =
      branchId && branchId !== 'all'
        ? query(
            collection(fsDb, salesPath),
            where('branchId', '==', branchId),
            limit(maxResults)
          )
        : query(collection(fsDb, salesPath), limit(maxResults));

    const unsubscribe = onSnapshot(
      salesQuery,
      { includeMetadataChanges: false },
      (snap) => {
        const parsed = snap.docs
          .map((d) =>
            normalizeSalesReceiptRecord(
              d.id,
              d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>
            )
          )
          .sort((a, b) => (b.clientCreatedAt || b.createdAtMs) - (a.clientCreatedAt || a.createdAtMs));
        setSales(parsed);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, salesPath);
      }
    );

    return unsubscribe;
  }, [authReady, uid, businessId, branchId, maxResults]);

  return sales;
}

export function usePendingSalesCount(): number {
  return 0;
}

export function useDatabaseMaintenance() {
  const [isClearing, setIsClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearCashierSession = async (_businessId: string, _branchId: string, _cashierId: string) => {
    setIsClearing(true);
    setError(null);
    setIsClearing(false);
  };

  const refreshCatalogCache = async (
    _businessId: string,
    _branchId: string,
    _inventoryScopeId?: string
  ) => {
    setIsClearing(true);
    setError(null);
    setIsClearing(false);
  };

  const hardResetDatabase = async () => {
    setIsClearing(true);
    setError(null);
    setIsClearing(false);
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
