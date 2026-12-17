import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  db as dexieDb,
  type CatalogItem,
  type LocalBranchRecord,
  type LocalBusinessRecord,
  type PendingCatalogMutation,
  type PendingSaleItem,
  UnsyncedSalesError,
} from '../db/db';
import {
  auth as firebaseAuth,
  db as firestoreDb,
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeFirestoreDocId, stripUndefinedValues } from './databaseAdapter';

export type BackendType = 'firestore';

export interface FirebaseUserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  businessIds: string[];
  activeBusinessId: string;
  activeBranchId: string;
  updatedAt: string;
}

export interface CrossDeviceBootstrapResult {
  profile: FirebaseUserProfileDoc;
  businesses: LocalBusinessRecord[];
  branches: LocalBranchRecord[];
  activeBusinessId: string;
  activeBranchId: string;
  source: 'firestore' | 'offline_cache';
  syncedCatalogCount: number;
}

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

function toTimestampMs(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = new Date(val).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function isOnlineNavigator(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function normalizeRemoteBusiness(raw: Record<string, unknown>, docId?: string): LocalBusinessRecord {
  const id = sanitizeFirestoreDocId(String(raw.id || docId || 'biz_default'));
  const ownerId = String(raw.ownerId || raw.ownerUid || '').trim();
  const memberUids = Array.isArray(raw.memberUids)
    ? (raw.memberUids as unknown[]).map((v) => String(v || '').trim()).filter(Boolean)
    : ownerId
      ? [ownerId]
      : [];

  const ownerEmail = String(
    raw.owner_email || raw.ownerEmail || raw.created_by_email || ''
  )
    .trim()
    .toLowerCase();
  const createdByEmail = String(raw.created_by_email || ownerEmail).trim().toLowerCase();

  return {
    ...raw,
    id,
    name: String(raw.name || raw.businessName || 'My Business').slice(0, 160),
    ownerId: ownerId || ownerEmail,
    ownerUid: String(raw.ownerUid || ownerId || ''),
    ownerEmail: ownerEmail || undefined,
    owner_email: ownerEmail || undefined,
    created_by_email: createdByEmail || undefined,
    memberUids,
    currencyCode: String(raw.currencyCode || raw.currency || 'NGN'),
    countryCode: String(raw.countryCode || raw.country || 'NG'),
    businessType: String(raw.businessType || raw.business_type || 'general_retail'),
    defaultBranchId: String(raw.defaultBranchId || raw.default_branch_id || 'main'),
    updatedAt: toTimestampMs(raw.updatedAt || raw.updated_at),
  };
}

function normalizeRemoteBranch(raw: Record<string, unknown>, fallbackBizId: string, docId?: string): LocalBranchRecord {
  const id = sanitizeFirestoreDocId(String(raw.id || docId || 'main'));
  const businessId = sanitizeFirestoreDocId(String(raw.businessId || raw.business_id || fallbackBizId));
  return {
    ...raw,
    id,
    businessId,
    name: String(raw.name || 'Main Branch').slice(0, 140),
    code: raw.code ? String(raw.code) : undefined,
    address: raw.address ? String(raw.address) : undefined,
    phone: raw.phone ? String(raw.phone) : undefined,
    managerName: raw.managerName ? String(raw.managerName) : undefined,
    isActive: raw.isActive !== false,
    updatedAt: toTimestampMs(raw.updatedAt || raw.updated_at),
  };
}

function normalizeRemoteCatalogItem(
  raw: Record<string, unknown>,
  fallbackBizId: string,
  fallbackBranchId: string,
  fallbackScopeId: string,
  docId?: string
): CatalogItem {
  const id = sanitizeFirestoreDocId(String(raw.id || docId || 'prod'));
  const businessId = sanitizeFirestoreDocId(String(raw.businessId || raw.business_id || fallbackBizId));
  const branchId = sanitizeFirestoreDocId(String(raw.branchId || raw.branch_id || fallbackBranchId || 'main'));
  const sku = String(raw.sku || id);
  const price = Number(raw.retailPrice ?? raw.retail_price ?? raw.sellingPrice ?? raw.price) || 0;
  return {
    ...raw,
    id,
    businessId,
    branchId,
    inventoryScopeId: String(raw.inventoryScopeId || raw.inventory_scope_id || fallbackScopeId || businessId),
    sku,
    barcode: String(raw.barcode || sku || ''),
    name: String(raw.name || 'Product'),
    category: String(raw.category || 'General'),
    price,
    costPrice: Number(raw.costPrice ?? raw.cost_price) || 0,
    retailPrice: price,
    wholesalePrice: Number(raw.wholesalePrice ?? raw.wholesale_price ?? price) || price,
    taxRate: Number(raw.taxRate ?? raw.tax_rate) || 0,
    stockQty: Number(raw.stockQty ?? raw.stock_qty) || 0,
    updatedAt: toTimestampMs(raw.updatedAt || raw.updated_at),
  };
}

export class SyncService {
  private static instance: SyncService;
  private isSyncing = false;
  private isFlushingCatalog = false;
  private onlineListenerAttached = false;
  private bootstrapInFlight = new Map<string, Promise<CrossDeviceBootstrapResult>>();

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
      void this.flushPendingCatalogMutations();
      void this.flushPendingSales();
    });
  }

  /**
   * Cross-Device User Profile & Tenant Bootstrap:
   * - Creates/merges users/{uid} in Firestore on sign-up / login
   * - Fetches businesses where memberUids contains uid or ownerId == uid (plus legacy ownerEmail fallback)
   * - Fetches branches & catalog from Firestore into local Dexie IndexedDB
   * - Falls back to local Dexie cache only if offline
   */
  public async ensureUserProfileAndBootstrap(user: {
    uid: string;
    email?: string | null;
    displayName?: string | null;
  }): Promise<CrossDeviceBootstrapResult> {
    const cleanUid = sanitizeFirestoreDocId(user.uid, 128);
    const inFlight = this.bootstrapInFlight.get(cleanUid);
    if (inFlight) {
      return inFlight;
    }

    const task = this.runEnsureUserProfileAndBootstrap(cleanUid, user).finally(() => {
      this.bootstrapInFlight.delete(cleanUid);
    });
    this.bootstrapInFlight.set(cleanUid, task);
    return task;
  }

  private async runEnsureUserProfileAndBootstrap(
    cleanUid: string,
    user: {
      uid: string;
      email?: string | null;
      displayName?: string | null;
    }
  ): Promise<CrossDeviceBootstrapResult> {
    const cleanEmail = String(user.email || '').trim().toLowerCase().slice(0, 160);
    const cleanDisplayName = String(
      user.displayName || (cleanEmail ? cleanEmail.split('@')[0] : 'Store Owner')
    )
      .trim()
      .slice(0, 140);
    const nowIso = new Date().toISOString();
    const fallbackMetaKey = `cachedTenants_${cleanUid}`;
    const fsDb = getFirebaseDb();

    const readOfflineFallback = async (): Promise<CrossDeviceBootstrapResult> => {
      const cachedMeta = await dexieDb.meta.get(fallbackMetaKey);
      if (cachedMeta?.value && Array.isArray(cachedMeta.value.businesses)) {
        return {
          profile: {
            uid: cleanUid,
            email: cleanEmail,
            displayName: cleanDisplayName,
            businessIds: cachedMeta.value.businesses.map((b: LocalBusinessRecord) => b.id),
            activeBusinessId: String(cachedMeta.value.activeBusinessId || ''),
            activeBranchId: String(cachedMeta.value.activeBranchId || ''),
            updatedAt: nowIso,
          },
          businesses: cachedMeta.value.businesses,
          branches: Array.isArray(cachedMeta.value.branches) ? cachedMeta.value.branches : [],
          activeBusinessId: String(cachedMeta.value.activeBusinessId || ''),
          activeBranchId: String(cachedMeta.value.activeBranchId || ''),
          source: 'offline_cache',
          syncedCatalogCount: 0,
        };
      }
      const [localBiz, localBranches] = await Promise.all([
        dexieDb.businesses.toArray(),
        dexieDb.branches.toArray(),
      ]);
      const ownedBiz = localBiz.filter((b) => {
        const bOwnerEmail = String(b.owner_email || b.ownerEmail || b.created_by_email || '')
          .trim()
          .toLowerCase();
        if (cleanEmail && bOwnerEmail) {
          return bOwnerEmail === cleanEmail;
        }
        return (
          Boolean(cleanUid && b.ownerId === cleanUid) ||
          Boolean(cleanUid && b.ownerUid === cleanUid) ||
          Boolean(cleanUid && Array.isArray(b.memberUids) && b.memberUids.includes(cleanUid))
        );
      });
      const activeBusinessId = ownedBiz[0]?.id || '';
      const activeBranchId =
        localBranches.find((br) => br.businessId === activeBusinessId)?.id ||
        ownedBiz[0]?.defaultBranchId ||
        '';
      return {
        profile: {
          uid: cleanUid,
          email: cleanEmail,
          displayName: cleanDisplayName,
          businessIds: ownedBiz.map((b) => b.id),
          activeBusinessId,
          activeBranchId,
          updatedAt: nowIso,
        },
        businesses: ownedBiz,
        branches: localBranches,
        activeBusinessId,
        activeBranchId,
        source: 'offline_cache',
        syncedCatalogCount: 0,
      };
    };

    if (!fsDb || !isOnlineNavigator()) {
      return readOfflineFallback();
    }

    try {
      const userRef = doc(fsDb, 'users', cleanUid);
      const userSnap = await getDoc(userRef);

      let existingProfile: Partial<FirebaseUserProfileDoc> = {};
      if (userSnap.exists()) {
        existingProfile = userSnap.data() as Partial<FirebaseUserProfileDoc>;
      }

      const initialBusinessIds = Array.isArray(existingProfile.businessIds)
        ? existingProfile.businessIds.map((id) => String(id || '').trim()).filter(Boolean)
        : [];

      const mergedProfile: FirebaseUserProfileDoc = {
        uid: cleanUid,
        email: cleanEmail || String(existingProfile.email || ''),
        displayName: cleanDisplayName || String(existingProfile.displayName || 'Store Owner'),
        businessIds: initialBusinessIds.slice(0, 50),
        activeBusinessId: String(existingProfile.activeBusinessId || ''),
        activeBranchId: String(existingProfile.activeBranchId || ''),
        updatedAt: nowIso,
      };

      const shouldCreateOrUpdateHeader =
        !userSnap.exists() ||
        mergedProfile.email !== String(existingProfile.email || '') ||
        mergedProfile.displayName !== String(existingProfile.displayName || '');

      if (shouldCreateOrUpdateHeader) {
        await setDoc(userRef, mergedProfile, { merge: true }).catch((err) => {
          handleFirestoreError(err, OperationType.WRITE, `users/${cleanUid}`);
        });
      }

      const doesBusinessBelongToUser = (normalized: LocalBusinessRecord): boolean => {
        const emails = [
          normalized.owner_email,
          normalized.ownerEmail,
          normalized.created_by_email,
        ]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter(Boolean);
        if (cleanEmail && emails.length > 0) {
          return emails.includes(cleanEmail);
        }
        if (cleanUid) {
          return (
            normalized.ownerId === cleanUid ||
            normalized.ownerUid === cleanUid ||
            (Array.isArray(normalized.memberUids) && normalized.memberUids.includes(cleanUid))
          );
        }
        return false;
      };

      const bizQueries: Array<Promise<{ docs: Array<{ id: string; data: () => Record<string, unknown> }> }>> = [
        getDocs(query(collection(fsDb, 'businesses'), where('memberUids', 'array-contains', cleanUid), limit(25))) as any,
        getDocs(query(collection(fsDb, 'businesses'), where('ownerId', '==', cleanUid), limit(25))) as any,
        getDocs(query(collection(fsDb, 'businesses'), where('ownerUid', '==', cleanUid), limit(25))) as any,
      ];

      if (cleanEmail) {
        bizQueries.push(
          getDocs(query(collection(fsDb, 'businesses'), where('ownerEmail', '==', cleanEmail), limit(25))) as any,
          getDocs(query(collection(fsDb, 'businesses'), where('owner_email', '==', cleanEmail), limit(25))) as any,
          getDocs(query(collection(fsDb, 'businesses'), where('created_by_email', '==', cleanEmail), limit(25))) as any
        );
      }

      const bizMap = new Map<string, LocalBusinessRecord>();
      const settledBiz = await Promise.allSettled(bizQueries);
      for (const res of settledBiz) {
        if (res.status === 'fulfilled') {
          for (const d of res.value.docs) {
            const normalized = normalizeRemoteBusiness(d.data(), d.id);
            if (doesBusinessBelongToUser(normalized)) {
              bizMap.set(normalized.id, normalized);
            }
          }
        }
      }

      const missingIds = mergedProfile.businessIds.filter((bid) => bid && !bizMap.has(bid));
      if (missingIds.length > 0) {
        const directSnaps = await Promise.allSettled(
          missingIds.slice(0, 15).map((bid) => getDoc(doc(fsDb, 'businesses', sanitizeFirestoreDocId(bid))))
        );
        for (const s of directSnaps) {
          if (s.status === 'fulfilled' && s.value.exists()) {
            const normalized = normalizeRemoteBusiness(s.value.data() as Record<string, unknown>, s.value.id);
            if (doesBusinessBelongToUser(normalized)) {
              bizMap.set(normalized.id, normalized);
            }
          }
        }
      }

      const businesses = Array.from(bizMap.values());
      const branchMap = new Map<string, LocalBranchRecord>();

      await Promise.allSettled(
        businesses.map(async (biz) => {
          const [subBranches, topCamelBranches, topSnakeBranches] = await Promise.allSettled([
            getDocs(query(collection(fsDb, 'businesses', biz.id, 'branches'), limit(50))),
            getDocs(query(collection(fsDb, 'branches'), where('businessId', '==', biz.id), limit(50))),
            getDocs(query(collection(fsDb, 'branches'), where('business_id', '==', biz.id), limit(50))),
          ]);

          const docs = [
            ...(subBranches.status === 'fulfilled' ? subBranches.value.docs : []),
            ...(topCamelBranches.status === 'fulfilled' ? topCamelBranches.value.docs : []),
            ...(topSnakeBranches.status === 'fulfilled' ? topSnakeBranches.value.docs : []),
          ];
          for (const d of docs) {
            const normalizedBranch = normalizeRemoteBranch(d.data() as Record<string, unknown>, biz.id, d.id);
            branchMap.set(`${normalizedBranch.businessId}:${normalizedBranch.id}`, normalizedBranch);
          }
        })
      );

      const branches = Array.from(branchMap.values());

      const resolvedActiveBusinessId =
        mergedProfile.activeBusinessId && bizMap.has(mergedProfile.activeBusinessId)
          ? mergedProfile.activeBusinessId
          : businesses[0]?.id || '';

      const matchingBranches = branches.filter((br) => br.businessId === resolvedActiveBusinessId);
      const resolvedActiveBranchId =
        mergedProfile.activeBranchId && matchingBranches.some((br) => br.id === mergedProfile.activeBranchId)
          ? mergedProfile.activeBranchId
          : matchingBranches[0]?.id ||
            (resolvedActiveBusinessId ? bizMap.get(resolvedActiveBusinessId)?.defaultBranchId || 'main' : '');

      const finalBusinessIds = Array.from(new Set([...mergedProfile.businessIds, ...businesses.map((b) => b.id)])).slice(
        0,
        50
      );
      mergedProfile.businessIds = finalBusinessIds;
      mergedProfile.activeBusinessId = resolvedActiveBusinessId;
      mergedProfile.activeBranchId = resolvedActiveBranchId;

      if (
        finalBusinessIds.length !== initialBusinessIds.length ||
        resolvedActiveBusinessId !== String(existingProfile.activeBusinessId || '') ||
        resolvedActiveBranchId !== String(existingProfile.activeBranchId || '')
      ) {
        void setDoc(
          userRef,
          {
            uid: cleanUid,
            businessIds: finalBusinessIds,
            activeBusinessId: resolvedActiveBusinessId,
            activeBranchId: resolvedActiveBranchId,
            updatedAt: nowIso,
          },
          { merge: true }
        ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}`));
      }

      if (businesses.length > 0) {
        await dexieDb.businesses.bulkPut(businesses);
      }
      if (branches.length > 0) {
        await dexieDb.branches.bulkPut(branches);
      }
      await dexieDb.meta.put({
        key: fallbackMetaKey,
        value: {
          businesses,
          branches,
          activeBusinessId: resolvedActiveBusinessId,
          activeBranchId: resolvedActiveBranchId,
          updatedAt: Date.now(),
        },
      });

      let syncedCatalogCount = 0;
      if (resolvedActiveBusinessId) {
        syncedCatalogCount = await this.pullCatalogDelta(
          resolvedActiveBusinessId,
          resolvedActiveBranchId || 'main',
          resolvedActiveBusinessId,
          'firestore',
          { forceFullPull: true }
        );
      }

      void this.flushPendingCatalogMutations();
      void this.flushPendingSales();

      return {
        profile: mergedProfile,
        businesses,
        branches,
        activeBusinessId: resolvedActiveBusinessId,
        activeBranchId: resolvedActiveBranchId,
        source: 'firestore',
        syncedCatalogCount,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${cleanUid}`);
      return readOfflineFallback();
    }
  }

  public async updateUserActiveWorkspace(
    userUid: string,
    activeBusinessId: string,
    activeBranchId: string
  ): Promise<void> {
    const cleanUid = sanitizeFirestoreDocId(userUid, 128);
    if (!cleanUid || !activeBusinessId) return;
    const fsDb = getFirebaseDb();
    if (!fsDb || !isOnlineNavigator()) return;
    try {
      await setDoc(
        doc(fsDb, 'users', cleanUid),
        {
          uid: cleanUid,
          activeBusinessId: sanitizeFirestoreDocId(activeBusinessId),
          activeBranchId: sanitizeFirestoreDocId(activeBranchId || 'main'),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}`);
    }
  }

  /**
   * Pulls catalog items from Firestore (businesses/{id}/catalog, businesses/{id}/inventory, and top-level products)
   * into local Dexie catalog store.
   */
  public async pullCatalogDelta(
    businessId: string,
    branchId: string,
    inventoryScopeId: string,
    _backend: BackendType = 'firestore',
    options?: { forceFullPull?: boolean }
  ): Promise<number> {
    if (!businessId) return 0;
    const cleanBizId = sanitizeFirestoreDocId(businessId);
    const fsDb = getFirebaseDb();
    if (!fsDb) return 0;

    try {
      const metaKey = `lastSyncedAt_${inventoryScopeId || cleanBizId}`;
      const [meta, localScopeCount] = await Promise.all([
        dexieDb.meta.get(metaKey),
        dexieDb.catalog.where('inventoryScopeId').equals(inventoryScopeId || cleanBizId).count(),
      ]);
      const lastSyncedAt = options?.forceFullPull || localScopeCount === 0 ? 0 : Number(meta?.value || 0);

      const [subCatalogSnap, subInventorySnap, topSnakeSnap, topCamelSnap] = await Promise.allSettled([
        getDocs(query(collection(fsDb, 'businesses', cleanBizId, 'catalog'), limit(500))),
        getDocs(query(collection(fsDb, 'businesses', cleanBizId, 'inventory'), limit(500))),
        getDocs(query(collection(fsDb, 'products'), where('business_id', '==', cleanBizId), limit(500))),
        getDocs(query(collection(fsDb, 'products'), where('businessId', '==', cleanBizId), limit(500))),
      ]);

      const inventoryStockByKey = new Map<string, number>();
      if (subInventorySnap.status === 'fulfilled') {
        for (const d of subInventorySnap.value.docs) {
          const data = d.data() as Record<string, unknown>;
          const prodId = String(data.productId || '').trim();
          const scopeKey = String(data.inventoryScopeId || data.branchId || '').trim();
          if (prodId) {
            inventoryStockByKey.set(`${prodId}:${scopeKey}`, Number(data.stockQty) || 0);
            if (!inventoryStockByKey.has(prodId)) {
              inventoryStockByKey.set(prodId, Number(data.stockQty) || 0);
            }
          }
        }
      }

      const combinedMap = new Map<string, CatalogItem>();
      const allProductDocs = [
        ...(topSnakeSnap.status === 'fulfilled' ? topSnakeSnap.value.docs : []),
        ...(topCamelSnap.status === 'fulfilled' ? topCamelSnap.value.docs : []),
        ...(subCatalogSnap.status === 'fulfilled' ? subCatalogSnap.value.docs : []),
      ];

      for (const d of allProductDocs) {
        const item = normalizeRemoteCatalogItem(
          d.data() as Record<string, unknown>,
          cleanBizId,
          branchId || 'main',
          inventoryScopeId || cleanBizId,
          d.id
        );
        const scopedOverride =
          inventoryStockByKey.get(`${item.id}:${inventoryScopeId}`) ??
          inventoryStockByKey.get(`${item.id}:${branchId}`) ??
          inventoryStockByKey.get(item.id);
        if (typeof scopedOverride === 'number') {
          item.stockQty = scopedOverride;
        }
        const prev = combinedMap.get(item.id);
        if (!prev || item.updatedAt >= prev.updatedAt) {
          combinedMap.set(item.id, item);
        }
      }

      const remoteItems = Array.from(combinedMap.values()).filter(
        (item) => !lastSyncedAt || item.updatedAt > lastSyncedAt
      );

      if (remoteItems.length > 0) {
        await dexieDb.catalog.bulkPut(remoteItems);
      }

      await dexieDb.meta.put({ key: metaKey, value: Date.now() });
      return remoteItems.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `businesses/${cleanBizId}/catalog`);
      return 0;
    }
  }

  private async enqueueCatalogMutation(mutation: Omit<PendingCatalogMutation, 'synced' | 'createdAt'>): Promise<void> {
    await dexieDb.pendingCatalogMutations.put({
      ...mutation,
      synced: 0,
      createdAt: Date.now(),
    });
  }

  /**
   * Dual-Write Business Creation / Update:
   * 1) Updates Dexie businesses table immediately
   * 2) Writes businesses/{businessId} + updates users/{uid}.businessIds in Firestore (or queues offline)
   */
  public async createOrUpdateBusiness(
    business: Record<string, unknown> & { id: string; name: string },
    opts?: { userUid?: string; ownerEmail?: string }
  ): Promise<{ ok: boolean; queuedOffline?: boolean; error?: string }> {
    const cleanBizId = sanitizeFirestoreDocId(business.id);
    const uid = sanitizeFirestoreDocId(opts?.userUid || firebaseAuth?.currentUser?.uid || String(business.ownerUid || ''), 128);
    const cleanEmail = String(
      opts?.ownerEmail ||
        business.owner_email ||
        business.ownerEmail ||
        business.created_by_email ||
        business.primaryEmail ||
        firebaseAuth?.currentUser?.email ||
        ''
    )
      .trim()
      .toLowerCase();
    const createdByEmail = String(business.created_by_email || cleanEmail || '')
      .trim()
      .toLowerCase();
    const nowIso = new Date().toISOString();

    const rawMembers = Array.isArray(business.memberUids) ? (business.memberUids as string[]) : [];
    const memberUids = Array.from(new Set([...rawMembers, ...(uid && uid !== 'doc' ? [uid] : [])])).slice(0, 50);

    const firestorePayload = stripUndefinedValues({
      id: cleanBizId,
      name: String(business.name || 'My Business').slice(0, 160),
      ownerId: uid && uid !== 'doc' ? uid : cleanEmail || cleanBizId,
      ownerUid: uid && uid !== 'doc' ? uid : cleanEmail || cleanBizId,
      memberUids,
      ownerEmail: cleanEmail || undefined,
      owner_email: cleanEmail || undefined,
      created_by_email: createdByEmail || cleanEmail || undefined,
      storeCode: business.storeCode ? String(business.storeCode).slice(0, 64) : undefined,
      store_code: business.storeCode ? String(business.storeCode).slice(0, 64) : undefined,
      businessType: business.businessType ? String(business.businessType).slice(0, 64) : undefined,
      countryCode: String(business.countryCode || 'NG').slice(0, 8),
      country: String(business.countryCode || 'NG').slice(0, 8),
      currencyCode: String(business.currencyCode || 'NGN').slice(0, 8),
      currency: String(business.currencyCode || 'NGN').slice(0, 8),
      defaultBranchId: sanitizeFirestoreDocId(String(business.defaultBranchId || 'main')),
      default_branch_id: sanitizeFirestoreDocId(String(business.defaultBranchId || 'main')),
      created_at: typeof business.createdAt === 'number' ? new Date(business.createdAt).toISOString() : nowIso,
      updatedAt: nowIso,
      updated_at: nowIso,
    });

    await dexieDb.businesses.put(normalizeRemoteBusiness(firestorePayload, cleanBizId));

    const fsDb = getFirebaseDb();
    if (!fsDb || !isOnlineNavigator()) {
      await this.enqueueCatalogMutation({
        id: `mut_biz_${cleanBizId}`,
        kind: 'business',
        businessId: cleanBizId,
        entityId: cleanBizId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: firestorePayload,
      });
      return { ok: true, queuedOffline: true };
    }

    try {
      await setDoc(doc(fsDb, 'businesses', cleanBizId), firestorePayload, { merge: true });
      if (uid && uid !== 'doc' && firebaseAuth?.currentUser?.uid === uid) {
        await setDoc(
          doc(fsDb, 'users', uid),
          {
            uid,
            email: cleanEmail,
            businessIds: arrayUnion(cleanBizId),
            activeBusinessId: cleanBizId,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      }
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `businesses/${cleanBizId}`);
      await this.enqueueCatalogMutation({
        id: `mut_biz_${cleanBizId}`,
        kind: 'business',
        businessId: cleanBizId,
        entityId: cleanBizId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: firestorePayload,
      });
      return { ok: false, queuedOffline: true, error: info.error };
    }
  }

  /**
   * Dual-Write Branch Creation / Update:
   * 1) Writes to Dexie branches store immediately
   * 2) Writes businesses/{businessId}/branches/{branchId} AND top-level branches/{branchId} (or queues offline)
   */
  public async createOrUpdateBranch(
    branch: Record<string, unknown> & { id: string; businessId: string; name: string },
    opts?: { userUid?: string }
  ): Promise<{ ok: boolean; queuedOffline?: boolean; error?: string }> {
    const cleanBizId = sanitizeFirestoreDocId(branch.businessId);
    const cleanBranchId = sanitizeFirestoreDocId(branch.id);
    const uid = sanitizeFirestoreDocId(opts?.userUid || firebaseAuth?.currentUser?.uid || '', 128);
    const nowIso = new Date().toISOString();

    const firestorePayload = stripUndefinedValues({
      id: cleanBranchId,
      businessId: cleanBizId,
      business_id: cleanBizId,
      ownerUid: uid && uid !== 'doc' ? uid : undefined,
      name: String(branch.name || 'Main Branch').slice(0, 140),
      code: branch.code ? String(branch.code).slice(0, 32) : undefined,
      address: branch.address ? String(branch.address).slice(0, 240) : undefined,
      phone: branch.phone ? String(branch.phone).slice(0, 64) : undefined,
      managerName: branch.managerName ? String(branch.managerName).slice(0, 140) : undefined,
      isActive: branch.isActive !== false,
      updatedAt: nowIso,
      updated_at: nowIso,
    });

    await dexieDb.branches.put(normalizeRemoteBranch(firestorePayload, cleanBizId, cleanBranchId));

    const fsDb = getFirebaseDb();
    if (!fsDb || !isOnlineNavigator()) {
      await this.enqueueCatalogMutation({
        id: `mut_br_${cleanBizId}_${cleanBranchId}`,
        kind: 'branch',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanBranchId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: firestorePayload,
      });
      return { ok: true, queuedOffline: true };
    }

    try {
      await Promise.all([
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'branches', cleanBranchId), firestorePayload, { merge: true }).catch(
          (subErr) => {
            handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/branches/${cleanBranchId}`);
          }
        ),
        setDoc(doc(fsDb, 'branches', cleanBranchId), firestorePayload, { merge: true }),
      ]);
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `branches/${cleanBranchId}`);
      await this.enqueueCatalogMutation({
        id: `mut_br_${cleanBizId}_${cleanBranchId}`,
        kind: 'branch',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanBranchId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: firestorePayload,
      });
      return { ok: false, queuedOffline: true, error: info.error };
    }
  }

  /**
   * Dual-Write Product Creation / Update:
   * 1) Writes to Dexie catalog immediately
   * 2) Writes businesses/{businessId}/catalog/{productId}, businesses/{businessId}/inventory/{invDocId}, and products/{productId}
   */
  public async upsertProductDualWrite(
    product: Record<string, unknown> & { id: string; name: string },
    opts: {
      businessId: string;
      branchId: string;
      inventoryScopeId?: string;
      userUid?: string;
      ownerEmail?: string;
    }
  ): Promise<{ ok: boolean; queuedOffline?: boolean; error?: string }> {
    const cleanBizId = sanitizeFirestoreDocId(opts.businessId || String(product.businessId || 'biz_default'));
    const cleanBranchId = sanitizeFirestoreDocId(String(product.branchId || opts.branchId || 'main'));
    const cleanProdId = sanitizeFirestoreDocId(product.id);
    const scopeId = opts.inventoryScopeId || cleanBizId;
    const invDocId = sanitizeFirestoreDocId(`${cleanProdId}_${scopeId}`, 120);
    const uid = sanitizeFirestoreDocId(opts.userUid || firebaseAuth?.currentUser?.uid || '', 128);
    const cleanEmail = String(opts.ownerEmail || firebaseAuth?.currentUser?.email || '').trim().toLowerCase();
    const nowIso = new Date().toISOString();

    const sku = String(product.sku || cleanProdId).trim().slice(0, 64);
    const barcode = String(product.barcode || sku).trim().slice(0, 64);
    const retailPrice = Number(product.sellingPrice ?? product.retailPrice ?? product.price) || 0;
    const wholesalePrice = Number(product.wholesalePrice ?? retailPrice) || retailPrice;
    const costPrice = Number(product.costPrice) || 0;
    const stockQty = Math.round(Number(product.stock ?? product.stockQty) || 0);
    const cartonSize = Math.max(1, Math.round(Number(product.unitsPerBulk ?? product.cartonRatio ?? product.cartonSize) || 1));

    const productPayload = stripUndefinedValues({
      id: cleanProdId,
      businessId: cleanBizId,
      business_id: cleanBizId,
      branchId: cleanBranchId,
      branch_id: cleanBranchId,
      inventoryScopeId: scopeId,
      inventory_scope_id: scopeId,
      ownerUid: uid && uid !== 'doc' ? uid : undefined,
      ownerEmail: cleanEmail || undefined,
      owner_email: cleanEmail || undefined,
      sku,
      barcode,
      name: String(product.name || 'Product').trim().slice(0, 200),
      category: String(product.category || 'General').trim().slice(0, 120),
      costPrice,
      cost_price: costPrice,
      retailPrice,
      retail_price: retailPrice,
      sellingPrice: retailPrice,
      price: retailPrice,
      wholesalePrice,
      wholesale_price: wholesalePrice,
      stockQty,
      stock_qty: stockQty,
      cartonSize,
      carton_size: cartonSize,
      updatedAt: nowIso,
      updated_at: nowIso,
    });

    const inventoryPayload = stripUndefinedValues({
      id: invDocId,
      businessId: cleanBizId,
      branchId: cleanBranchId,
      productId: cleanProdId,
      inventoryScopeId: scopeId,
      sku,
      stockQty,
      updatedAt: nowIso,
    });

    await dexieDb.catalog.put(
      normalizeRemoteCatalogItem(productPayload, cleanBizId, cleanBranchId, scopeId, cleanProdId)
    );

    const fsDb = getFirebaseDb();
    if (!fsDb || !isOnlineNavigator()) {
      await this.enqueueCatalogMutation({
        id: `mut_prod_${cleanBizId}_${cleanProdId}`,
        kind: 'product',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanProdId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: { productPayload, inventoryPayload, invDocId },
      });
      return { ok: true, queuedOffline: true };
    }

    try {
      await Promise.all([
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'catalog', cleanProdId), productPayload, { merge: true }).catch(
          (subErr) => handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/catalog/${cleanProdId}`)
        ),
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'inventory', invDocId), inventoryPayload, { merge: true }).catch(
          (subErr) =>
            handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/inventory/${invDocId}`)
        ),
        setDoc(doc(fsDb, 'products', cleanProdId), productPayload, { merge: true }),
      ]);
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `products/${cleanProdId}`);
      await this.enqueueCatalogMutation({
        id: `mut_prod_${cleanBizId}_${cleanProdId}`,
        kind: 'product',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanProdId,
        userUid: uid !== 'doc' ? uid : undefined,
        payload: { productPayload, inventoryPayload, invDocId },
      });
      return { ok: false, queuedOffline: true, error: info.error };
    }
  }

  /**
   * Dual-Write Stock Adjustment:
   * Updates Dexie catalog immediately and syncs inventory + catalog + stock_ledger in Firestore (or queues offline).
   */
  public async adjustStockDualWrite(params: {
    entryId: string;
    businessId: string;
    branchId: string;
    inventoryScopeId?: string;
    productId: string;
    sku?: string;
    deltaQty: number;
    beforeQty: number;
    afterQty: number;
    reason: string;
    actorName?: string;
    userUid?: string;
  }): Promise<{ ok: boolean; queuedOffline?: boolean; error?: string }> {
    const cleanBizId = sanitizeFirestoreDocId(params.businessId);
    const cleanBranchId = sanitizeFirestoreDocId(params.branchId || 'main');
    const cleanProdId = sanitizeFirestoreDocId(params.productId);
    const cleanEntryId = sanitizeFirestoreDocId(params.entryId);
    const scopeId = params.inventoryScopeId || cleanBizId;
    const invDocId = sanitizeFirestoreDocId(`${cleanProdId}_${scopeId}`, 120);
    const nextStock = Math.max(0, Math.round(Number(params.afterQty) || 0));
    const nowIso = new Date().toISOString();

    const localExisting = await dexieDb.catalog.get(cleanProdId);
    if (localExisting) {
      await dexieDb.catalog.update(cleanProdId, {
        stockQty: nextStock,
        updatedAt: Date.now(),
      });
    }

    const ledgerPayload = stripUndefinedValues({
      id: cleanEntryId,
      businessId: cleanBizId,
      business_id: cleanBizId,
      branchId: cleanBranchId,
      branch_id: cleanBranchId,
      productId: cleanProdId,
      product_id: cleanProdId,
      sku: params.sku ? String(params.sku).slice(0, 64) : undefined,
      deltaQty: Math.round(Number(params.deltaQty) || 0),
      delta_qty: Math.round(Number(params.deltaQty) || 0),
      beforeQty: Math.round(Number(params.beforeQty) || 0),
      before_qty: Math.round(Number(params.beforeQty) || 0),
      afterQty: nextStock,
      after_qty: nextStock,
      reason: String(params.reason || 'Stock adjustment').slice(0, 240),
      actorName: params.actorName ? String(params.actorName).slice(0, 120) : undefined,
      createdAt: nowIso,
      created_at: nowIso,
    });

    const inventoryPayload = {
      id: invDocId,
      businessId: cleanBizId,
      branchId: cleanBranchId,
      productId: cleanProdId,
      inventoryScopeId: scopeId,
      sku: String(params.sku || cleanProdId).slice(0, 64),
      stockQty: nextStock,
      updatedAt: nowIso,
    };

    const fsDb = getFirebaseDb();
    if (!fsDb || !isOnlineNavigator()) {
      await this.enqueueCatalogMutation({
        id: `mut_adj_${cleanEntryId}`,
        kind: 'stock_adjustment',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanProdId,
        userUid: params.userUid,
        payload: {
          cleanProdId,
          invDocId,
          nextStock,
          nowIso,
          ledgerPayload,
          inventoryPayload,
        },
      });
      return { ok: true, queuedOffline: true };
    }

    try {
      await Promise.all([
        setDoc(
          doc(fsDb, 'businesses', cleanBizId, 'catalog', cleanProdId),
          {
            id: cleanProdId,
            businessId: cleanBizId,
            sku: String(params.sku || cleanProdId).slice(0, 64),
            name: String(localExisting?.name || params.sku || 'Product').slice(0, 200),
            stockQty: nextStock,
            stock_qty: nextStock,
            updatedAt: nowIso,
            updated_at: nowIso,
          },
          { merge: true }
        ).catch((subErr) =>
          handleFirestoreError(subErr, OperationType.UPDATE, `businesses/${cleanBizId}/catalog/${cleanProdId}`)
        ),
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'inventory', invDocId), inventoryPayload, { merge: true }).catch(
          (subErr) =>
            handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/inventory/${invDocId}`)
        ),
        setDoc(
          doc(fsDb, 'products', cleanProdId),
          {
            stockQty: nextStock,
            stock_qty: nextStock,
            updatedAt: nowIso,
            updated_at: nowIso,
          },
          { merge: true }
        ),
        setDoc(doc(fsDb, 'stock_ledger', cleanEntryId), ledgerPayload),
      ]);
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `stock_ledger/${cleanEntryId}`);
      await this.enqueueCatalogMutation({
        id: `mut_adj_${cleanEntryId}`,
        kind: 'stock_adjustment',
        businessId: cleanBizId,
        branchId: cleanBranchId,
        entityId: cleanProdId,
        userUid: params.userUid,
        payload: {
          cleanProdId,
          invDocId,
          nextStock,
          nowIso,
          ledgerPayload,
          inventoryPayload,
        },
      });
      return { ok: false, queuedOffline: true, error: info.error };
    }
  }

  /**
   * Flushes any offline-queued business, branch, product, or stock adjustment mutations to Firestore.
   */
  public async flushPendingCatalogMutations(): Promise<number> {
    if (this.isFlushingCatalog || !isOnlineNavigator()) return 0;
    const fsDb = getFirebaseDb();
    if (!fsDb) return 0;

    this.isFlushingCatalog = true;
    let flushedCount = 0;

    try {
      const pending = await dexieDb.pendingCatalogMutations.where('synced').equals(0).sortBy('createdAt');
      for (const mut of pending) {
        try {
          if (mut.kind === 'business') {
            await setDoc(doc(fsDb, 'businesses', mut.businessId), mut.payload, { merge: true });
            if (mut.userUid && firebaseAuth?.currentUser?.uid === mut.userUid) {
              await setDoc(
                doc(fsDb, 'users', mut.userUid),
                {
                  uid: mut.userUid,
                  businessIds: arrayUnion(mut.businessId),
                  updatedAt: new Date().toISOString(),
                },
                { merge: true }
              );
            }
          } else if (mut.kind === 'branch') {
            const branchId = sanitizeFirestoreDocId(mut.branchId || mut.entityId);
            await Promise.all([
              setDoc(doc(fsDb, 'businesses', mut.businessId, 'branches', branchId), mut.payload, { merge: true }).catch(
                () => undefined
              ),
              setDoc(doc(fsDb, 'branches', branchId), mut.payload, { merge: true }),
            ]);
          } else if (mut.kind === 'product') {
            const productPayload = (mut.payload.productPayload || mut.payload) as Record<string, unknown>;
            const inventoryPayload = mut.payload.inventoryPayload as Record<string, unknown> | undefined;
            const invDocId = String(mut.payload.invDocId || `${mut.entityId}_${mut.businessId}`);
            await Promise.all([
              setDoc(doc(fsDb, 'businesses', mut.businessId, 'catalog', mut.entityId), productPayload, {
                merge: true,
              }).catch(() => undefined),
              inventoryPayload
                ? setDoc(doc(fsDb, 'businesses', mut.businessId, 'inventory', invDocId), inventoryPayload, {
                    merge: true,
                  }).catch(() => undefined)
                : Promise.resolve(),
              setDoc(doc(fsDb, 'products', mut.entityId), productPayload, { merge: true }),
            ]);
          } else if (mut.kind === 'stock_adjustment') {
            const invDocId = String(mut.payload.invDocId || `${mut.entityId}_${mut.businessId}`);
            const nextStock = Number(mut.payload.nextStock) || 0;
            const nowIso = String(mut.payload.nowIso || new Date().toISOString());
            await Promise.all([
              setDoc(
                doc(fsDb, 'businesses', mut.businessId, 'catalog', mut.entityId),
                { stockQty: nextStock, stock_qty: nextStock, updatedAt: nowIso, updated_at: nowIso },
                { merge: true }
              ).catch(() => undefined),
              mut.payload.inventoryPayload
                ? setDoc(
                    doc(fsDb, 'businesses', mut.businessId, 'inventory', invDocId),
                    mut.payload.inventoryPayload,
                    { merge: true }
                  ).catch(() => undefined)
                : Promise.resolve(),
              setDoc(
                doc(fsDb, 'products', mut.entityId),
                { stockQty: nextStock, stock_qty: nextStock, updatedAt: nowIso, updated_at: nowIso },
                { merge: true }
              ),
              mut.payload.ledgerPayload
                ? setDoc(doc(fsDb, 'stock_ledger', String(mut.payload.ledgerPayload.id)), mut.payload.ledgerPayload)
                : Promise.resolve(),
            ]);
          }
          await dexieDb.pendingCatalogMutations.update(mut.id, { synced: 1, syncError: undefined });
          flushedCount += 1;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          await dexieDb.pendingCatalogMutations.update(mut.id, { syncError: msg });
        }
      }
    } finally {
      this.isFlushingCatalog = false;
    }

    return flushedCount;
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

    if (isOnlineNavigator()) {
      void this.flushPendingSales();
    }

    return saleItem.receiptId;
  }

  /**
   * Atomic, Idempotent Server Push to Firestore (Devices -> Cloud Firestore)
   */
  public async flushPendingSales(_backend: BackendType = 'firestore'): Promise<void> {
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
          await runTransaction(firestoreDb, async (transaction) => {
            const saleRef = doc(firestoreDb, 'sales', sale.receiptId);
            const saleDoc = await transaction.get(saleRef);

            if (saleDoc.exists()) {
              return;
            }

            for (const item of sale.items) {
              const prodRef = doc(firestoreDb, 'products', item.productId);
              const prodDoc = await transaction.get(prodRef);
              if (prodDoc.exists()) {
                const currentStock = Number(prodDoc.data()?.stock_qty ?? prodDoc.data()?.stockQty ?? 0);
                const updatedStock = Math.max(0, currentStock - item.qty);
                transaction.update(prodRef, {
                  stock_qty: updatedStock,
                  stockQty: updatedStock,
                  updatedAt: new Date().toISOString(),
                });

                const ledgerRef = doc(firestoreDb, 'stock_ledger', `${sale.receiptId}_${item.productId}`);
                transaction.set(ledgerRef, {
                  id: `${sale.receiptId}_${item.productId}`,
                  business_id: sale.businessId,
                  branch_id: sale.branchId,
                  productId: item.productId,
                  deltaQty: -Math.abs(item.qty),
                  beforeQty: currentStock,
                  afterQty: updatedStock,
                  reason: 'POS Sale',
                  createdAt: new Date().toISOString(),
                });
              }
            }

            transaction.set(saleRef, {
              ...sale,
              business_id: sale.businessId,
              branch_id: sale.branchId,
              synced: true,
              syncedAt: Date.now(),
            });
          });

          await dexieDb.pendingSales.update(sale.receiptId, { synced: true, syncError: undefined });
        } catch (err: unknown) {
          handleFirestoreError(err, OperationType.WRITE, `sales/${sale.receiptId}`);
          const msg = err instanceof Error ? err.message : String(err);
          await dexieDb.pendingSales.update(sale.receiptId, {
            syncError: msg,
          });
        }
      }
    } finally {
      this.isSyncing = false;
    }
  }

  public async clearCashierSession(businessId: string, branchId: string, cashierId: string): Promise<void> {
    await dexieDb.clearCashierSession(businessId, branchId, cashierId);
  }

  public async clearBranchCatalogCache(
    businessId: string,
    branchId: string,
    inventoryScopeId?: string,
    backend: BackendType = 'firestore'
  ): Promise<void> {
    await dexieDb.clearBranchCatalogCache(businessId, branchId, inventoryScopeId);
    await this.pullCatalogDelta(businessId, branchId, inventoryScopeId || businessId, backend, { forceFullPull: true });
  }

  public async hardResetLocalDatabase(options?: { force?: boolean }): Promise<void> {
    await dexieDb.hardResetLocalDatabase(options);
  }

  public async clearAllDummyDataAndDatabases(): Promise<void> {
    await dexieDb.hardResetLocalDatabase({ force: true });
    if (typeof window !== 'undefined' && window.localStorage) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key && (key.startsWith('mbite_') || key.startsWith('mbiteos_') || key.startsWith('paysync_'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    }
  }
}

export const syncService = SyncService.getInstance();
export { UnsyncedSalesError };
