import {
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  auth as firebaseAuth,
  getFirebaseDb,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { sanitizeFirestoreDocId, stripUndefinedValues } from './databaseAdapter';

export type BackendType = 'firestore';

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

export interface LocalBusinessRecord {
  id: string;
  name: string;
  ownerId: string;
  ownerUid?: string;
  ownerEmail?: string;
  owner_email?: string;
  created_by_email?: string;
  memberUids?: string[];
  currencyCode?: string;
  countryCode?: string;
  businessType?: string;
  defaultBranchId?: string;
  updatedAt: number;
  [key: string]: any;
}

export interface LocalBranchRecord {
  id: string;
  businessId: string;
  name: string;
  code?: string;
  address?: string;
  phone?: string;
  managerName?: string;
  isActive?: boolean;
  updatedAt: number;
  [key: string]: any;
}

export interface PendingSaleItem {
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
  createdAt: number;
  synced: boolean | number;
  syncError?: string;
}

export class UnsyncedSalesError extends Error {
  unsyncedCount: number;
  constructor(unsyncedCount: number, message?: string) {
    super(message || `Operation blocked: ${unsyncedCount} unsynced receipt(s) pending sync.`);
    this.name = 'UnsyncedSalesError';
    this.unsyncedCount = unsyncedCount;
  }
}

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

  const ownerEmail = String(raw.owner_email || raw.ownerEmail || raw.created_by_email || '')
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

function normalizeRemoteBranch(
  raw: Record<string, unknown>,
  fallbackBizId: string,
  docId?: string
): LocalBranchRecord {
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

export class SyncService {
  private static instance: SyncService;
  private bootstrapInFlight = new Map<string, Promise<CrossDeviceBootstrapResult>>();

  private constructor() {}

  public static getInstance(): SyncService {
    if (!SyncService.instance) {
      SyncService.instance = new SyncService();
    }
    return SyncService.instance;
  }

  public initOnlineListener() {
    // Cloud Firestore manages live reconnection & real-time snapshots natively.
  }

  /**
   * Cross-Device User Profile & Tenant Bootstrap (100% Cloud Firestore):
   * - Creates/merges users/{uid} in Firestore on sign-up / login
   * - Fetches businesses where memberUids contains uid or ownerId == uid (plus legacy ownerEmail fallback)
   * - Fetches branches directly from Firestore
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
    const fsDb = getFirebaseDb();

    const emptyResult: CrossDeviceBootstrapResult = {
      profile: {
        uid: cleanUid,
        email: cleanEmail,
        displayName: cleanDisplayName,
        businessIds: [],
        activeBusinessId: '',
        activeBranchId: '',
        updatedAt: nowIso,
      },
      businesses: [],
      branches: [],
      activeBusinessId: '',
      activeBranchId: '',
      source: 'firestore',
      syncedCatalogCount: 0,
    };

    if (!fsDb || !isOnlineNavigator()) {
      return emptyResult;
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

      let finalBusinesses = businesses;
      let finalBranchesMap = new Map<string, LocalBranchRecord>();

      // Load branches for all found businesses
      await Promise.allSettled(
        finalBusinesses.map(async (biz) => {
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
            finalBranchesMap.set(`${normalizedBranch.businessId}:${normalizedBranch.id}`, normalizedBranch);
          }
        })
      );

      // If user genuinely has zero businesses, create a deterministic default business and branch
      if (finalBusinesses.length === 0) {
        const defaultBizId = `biz_${cleanUid.slice(0, 12)}`;
        const defaultBranchId = 'branch_main';
        const defaultBiz: LocalBusinessRecord = {
          id: defaultBizId,
          name: 'My Store',
          ownerId: cleanUid,
          ownerUid: cleanUid,
          memberUids: [cleanUid],
          ownerEmail: cleanEmail || undefined,
          currencyCode: 'NGN',
          countryCode: 'NG',
          businessType: 'general_retail',
          defaultBranchId: defaultBranchId,
          updatedAt: Date.now(),
        };
        const defaultBranch: LocalBranchRecord = {
          id: defaultBranchId,
          businessId: defaultBizId,
          name: 'Main Branch',
          isActive: true,
          updatedAt: Date.now(),
        };

        await setDoc(doc(fsDb, 'businesses', defaultBizId), {
          ...defaultBiz,
          createdAt: nowIso,
          updatedAt: nowIso,
        }, { merge: true });

        await setDoc(doc(fsDb, 'businesses', defaultBizId, 'branches', defaultBranchId), {
          ...defaultBranch,
          updatedAt: nowIso,
        }, { merge: true });

        finalBusinesses = [defaultBiz];
        finalBranchesMap.set(`${defaultBizId}:${defaultBranchId}`, defaultBranch);
      }

      const branches = Array.from(finalBranchesMap.values());
      if (branches.length === 0 && finalBusinesses.length > 0) {
        const biz = finalBusinesses[0];
        const defaultBranchId = biz.defaultBranchId || 'branch_main';
        const defBranch: LocalBranchRecord = {
          id: defaultBranchId,
          businessId: biz.id,
          name: 'Main Branch',
          isActive: true,
          updatedAt: Date.now(),
        };
        await setDoc(doc(fsDb, 'businesses', biz.id, 'branches', defaultBranchId), {
          ...defBranch,
          updatedAt: nowIso,
        }, { merge: true });
        branches.push(defBranch);
      }

      const resolvedActiveBusinessId =
        mergedProfile.activeBusinessId && finalBusinesses.some((b) => b.id === mergedProfile.activeBusinessId)
          ? mergedProfile.activeBusinessId
          : finalBusinesses[0]?.id || '';

      const matchingBranches = branches.filter((br) => br.businessId === resolvedActiveBusinessId);
      const resolvedActiveBranchId =
        mergedProfile.activeBranchId && matchingBranches.some((br) => br.id === mergedProfile.activeBranchId)
          ? mergedProfile.activeBranchId
          : matchingBranches[0]?.id ||
            (resolvedActiveBusinessId ? finalBusinesses.find((b) => b.id === resolvedActiveBusinessId)?.defaultBranchId || 'branch_main' : '');

      const finalBusinessIds = Array.from(new Set([...mergedProfile.businessIds, ...finalBusinesses.map((b) => b.id)])).slice(
        0,
        50
      );
      mergedProfile.businessIds = finalBusinessIds;
      mergedProfile.activeBusinessId = resolvedActiveBusinessId;
      mergedProfile.activeBranchId = resolvedActiveBranchId;

      await setDoc(
        userRef,
        {
          uid: cleanUid,
          email: cleanEmail,
          displayName: cleanDisplayName,
          businessIds: finalBusinessIds,
          activeBusinessId: resolvedActiveBusinessId,
          activeBranchId: resolvedActiveBranchId,
          updatedAt: nowIso,
        },
        { merge: true }
      ).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${cleanUid}`));

      return {
        profile: mergedProfile,
        businesses: finalBusinesses,
        branches,
        activeBusinessId: resolvedActiveBusinessId,
        activeBranchId: resolvedActiveBranchId,
        source: 'firestore',
        syncedCatalogCount: 0,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${cleanUid}`);
      return emptyResult;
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

  public async pullCatalogDelta(
    _businessId: string,
    _branchId: string,
    _inventoryScopeId: string,
    _backend: BackendType = 'firestore',
    _options?: { forceFullPull?: boolean }
  ): Promise<number> {
    // Live onSnapshot listeners in useLiveModuleData handle real-time product streaming.
    return 0;
  }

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
    const createdByEmail = String(business.created_by_email || cleanEmail || '').trim().toLowerCase();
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

    const fsDb = getFirebaseDb();
    if (!fsDb) {
      return { ok: false, error: 'Firestore not initialized' };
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
      return { ok: false, error: info.error };
    }
  }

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

    const fsDb = getFirebaseDb();
    if (!fsDb) {
      return { ok: false, error: 'Firestore not initialized' };
    }

    try {
      await setDoc(doc(fsDb, 'businesses', cleanBizId, 'branches', cleanBranchId), firestorePayload, {
        merge: true,
      });
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `businesses/${cleanBizId}/branches/${cleanBranchId}`);
      return { ok: false, error: info.error };
    }
  }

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
    const cartonSize = Math.max(
      1,
      Math.round(Number(product.unitsPerBulk ?? product.cartonRatio ?? product.cartonSize) || 1)
    );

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

    const fsDb = getFirebaseDb();
    if (!fsDb) {
      return { ok: false, error: 'Firestore not initialized' };
    }

    try {
      await Promise.all([
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'catalog', cleanProdId), productPayload, { merge: true }).catch(
          (subErr) => handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/catalog/${cleanProdId}`)
        ),
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'inventory', invDocId), inventoryPayload, { merge: true }).catch(
          (subErr) => handleFirestoreError(subErr, OperationType.WRITE, `businesses/${cleanBizId}/inventory/${invDocId}`)
        ),
      ]);
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `businesses/${cleanBizId}/catalog/${cleanProdId}`);
      return { ok: false, error: info.error };
    }
  }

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
    const scopeId = params.inventoryScopeId || cleanBizId;
    const invDocId = sanitizeFirestoreDocId(`${cleanProdId}_${scopeId}`, 120);
    const nextStock = Math.max(0, Math.round(Number(params.afterQty) || 0));
    const nowIso = new Date().toISOString();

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
    if (!fsDb) {
      return { ok: false, error: 'Firestore not initialized' };
    }

    try {
      await Promise.all([
        setDoc(
          doc(fsDb, 'businesses', cleanBizId, 'catalog', cleanProdId),
          {
            id: cleanProdId,
            businessId: cleanBizId,
            sku: String(params.sku || cleanProdId).slice(0, 64),
            stockQty: nextStock,
            stock_qty: nextStock,
            updatedAt: nowIso,
            updated_at: nowIso,
          },
          { merge: true }
        ).catch(() => undefined),
        setDoc(doc(fsDb, 'businesses', cleanBizId, 'inventory', invDocId), inventoryPayload, { merge: true }).catch(
          () => undefined
        ),
      ]);
      return { ok: true };
    } catch (err) {
      const info = handleFirestoreError(err, OperationType.WRITE, `businesses/${cleanBizId}/inventory/${invDocId}`);
      return { ok: false, error: info.error };
    }
  }

  public async flushPendingCatalogMutations(): Promise<number> {
    return 0;
  }

  public async flushPendingSales(_backend: BackendType = 'firestore'): Promise<void> {
    // Sales are committed transactionally directly to Firestore.
  }

  public async clearCashierSession(_businessId: string, _branchId: string, _cashierId: string): Promise<void> {}

  public async clearBranchCatalogCache(
    _businessId: string,
    _branchId: string,
    _inventoryScopeId?: string,
    _backend: BackendType = 'firestore'
  ): Promise<void> {}

  public async hardResetLocalDatabase(_options?: { force?: boolean }): Promise<void> {}

  public async clearAllDummyDataAndDatabases(): Promise<void> {}
}

export const syncService = SyncService.getInstance();
