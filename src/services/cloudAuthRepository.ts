import type {
  Branch,
  BusinessEntity,
  StaffMember,
  StaffRole,
} from '../types/paysync';
import type { SalesAgentRecord } from '../utils/salesAgentLogic';
import {
  AUTH_FIXED_SALT,
  computeDeterministicSha256Hex,
  deriveBusinessStoreCode,
  deriveCanonicalBusinessIdFromEmail,
  deriveDeterministicUuid,
  hashDeterministicAuthSecret,
  normalizeAuthEmail,
  normalizeAuthPhone,
  normalizeStoreCode,
  upsertRegisteredUser,
  verifyPasswordSalted,
  type AuthFailureCode,
  type RegisteredAccountRecord,
} from '../utils/authPersistenceLogic';
import { hashDeterministicPin, verifySaltedSecret } from '../utils/securityHardeningLogic';
import {
  buildMasterSuperAdminRecord,
  ensureMasterSuperAdminInList,
  loadInternalTeamMembers,
  mapCloudRoleToInternalRole,
  mapInternalRoleToCloudRole,
  saveInternalTeamMembers,
  type InternalTeamMember,
} from '../utils/superAdminCommandLogic';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseDb } from '../lib/firebase';
import {
  detectCloudBackendProvider,
  idbPutEntity,
  idbReadCollection,
} from './inventoryRepository';

export interface CloudStaffMemberDoc {
  staff_id: string;
  business_id: string;
  branch_id: string;
  store_code: string;
  full_name: string;
  email: string;
  phone: string;
  role: StaffRole;
  password_hash: string;
  pin_hash: string;
  override_pin_hash?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  shift_schedule?: string;
  updated_at: string;
}

export interface CloudOwnerDoc {
  owner_id: string;
  email: string;
  full_name: string;
  phone: string;
  password_hash: string;
  business_id: string;
  branch_id: string;
  store_code?: string;
  store_name?: string;
  country_code?: string;
  role: 'OWNER';
  status: 'ACTIVE' | 'SUSPENDED';
  created_at?: string;
  updated_at: string;
}

export interface CloudFieldAgentDoc {
  agent_id: string;
  email: string;
  full_name: string;
  phone_number: string;
  referral_code: string;
  tier: string;
  role: 'FIELD_AGENT';
  password_hash: string;
  bank_name?: string;
  account_number?: string;
  account_name?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at?: string;
  updated_at: string;
}

export interface CloudUserDoc {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  portalKind: 'merchant' | 'agent' | 'storefront';
  passwordHash: string;
  businessId?: string;
  branchId?: string;
  branchName?: string;
  storeCode?: string;
  storeName?: string;
  storeSlug?: string;
  agentId?: string;
  referralCode?: string;
  emailVerified: boolean;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt?: string;
  updatedAt: string;
}

export interface CloudInternalAdminDoc {
  id: string;
  email: string;
  fullName: string;
  role: InternalTeamMember['role'];
  cloudRole: NonNullable<InternalTeamMember['cloudRole']>;
  status: 'ACTIVE' | 'SUSPENDED';
  isMaster: boolean;
  passwordHash: string;
  recoveryCodeHash?: string;
  mustChangePassword: boolean;
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt: string;
}

export interface CloudStoreBranchSummary {
  id: string;
  businessId: string;
  name: string;
  code: string;
  type: string;
  address: string;
  phone: string;
  managerName: string;
  isActive: boolean;
}

export interface CloudStoreDirectoryDoc {
  id: string;
  businessId: string;
  storeCode: string;
  businessName: string;
  countryCode?: string;
  currencyCode?: string;
  defaultBranchId?: string;
  branches: CloudStoreBranchSummary[];
  staffKeys: string[];
  updatedAt: string;
}

export interface CloudAppUserDoc {
  id: string;
  business_id: string;
  branch_id?: string;
  full_name: string;
  email: string;
  phone?: string;
  role: string;
  password_hash: string;
  pin_hash?: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  created_at?: string;
}

const CLOUD_REQUEST_TIMEOUT_MS = 6000;

function isOnlineBrowser(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export function sanitizeDocId(raw: string, maxLen = 120): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || 'doc').slice(0, maxLen);
}

export async function buildAdminDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  return deriveDeterministicUuid(`admin:${normalized}`);
}

export async function buildOwnerDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  return deriveDeterministicUuid(`owner:${normalized}`);
}

export async function buildUserDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  return deriveDeterministicUuid(`app_user:${normalized}`);
}

export async function buildStaffEmailDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  return deriveDeterministicUuid(`app_user:${normalized}`);
}

export function buildStaffIdDocKey(staffId: string): string {
  return `stfid_${sanitizeDocId(staffId, 110)}`;
}

export async function buildFieldAgentEmailDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  return deriveDeterministicUuid(`app_user:${normalized}`);
}

export async function buildFieldAgentCodeDocKey(referralCode: string): Promise<string> {
  const normalized = String(referralCode || '').trim().toUpperCase();
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:agent_code:${normalized}`);
  return `agtref_${hex.slice(0, 28)}`;
}

export function buildFieldAgentIdDocKey(agentId: string): string {
  return `agtid_${sanitizeDocId(agentId, 110)}`;
}

export async function buildStoreCodeDocKey(storeCode: string): Promise<string> {
  const normalized = normalizeStoreCode(storeCode);
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:store:${normalized}`);
  return `sc_${hex.slice(0, 28)}`;
}

export function buildBizDirectoryDocKey(businessId: string): string {
  return `sc_biz_${sanitizeDocId(businessId, 110)}`;
}

async function withCloudTimeout<T>(promise: Promise<T>, timeoutMs = CLOUD_REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('cloud_timeout')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

function mapToCloudAppUserRole(role: string, isMaster?: boolean): string {
  const upper = String(role || '').trim().toUpperCase();
  if (isMaster || upper === 'MASTER_SUPER_ADMIN') return 'MASTER_SUPER_ADMIN';
  if (upper === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (upper === 'MANAGER' || upper === 'BRANCH_MANAGER') return 'BRANCH_MANAGER';
  if (upper === 'SALES_AGENT' || upper === 'FIELD_AGENT') return 'FIELD_AGENT';
  if (upper === 'PAYSYNCOS_INTERNAL_ADMIN') return 'SUPER_ADMIN';
  return upper || 'OWNER';
}

function mapCloudAppUserRoleToLocal(role: string): StaffRole | 'storefront_vendor' {
  const lower = String(role || '').trim().toLowerCase();
  if (lower === 'master_super_admin' || lower === 'super_admin' || lower === 'paysyncos_internal_admin') {
    return 'paysyncos_internal_admin';
  }
  if (lower === 'branch_manager' || lower === 'manager') return 'manager';
  if (lower === 'field_agent' || lower === 'sales_agent') return 'sales_agent';
  if (lower === 'cashier') return 'cashier';
  if (lower === 'supervisor') return 'supervisor';
  if (lower === 'stock_manager') return 'stock_manager';
  if (lower === 'hr_payroll') return 'hr_payroll';
  if (lower === 'storefront_vendor') return 'storefront_vendor';
  return 'owner';
}

async function firestoreSetDocSafe(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  merge = true
): Promise<boolean> {
  const db = getFirebaseDb();
  if (!db || !isOnlineBrowser()) return false;
  try {
    const cleanId = sanitizeDocId(docId, 120);
    await withCloudTimeout(
      setDoc(doc(db, collectionName, cleanId), stripUndefined(data), merge ? { merge: true } : {})
    );
    return true;
  } catch {
    return false;
  }
}

async function firestoreGetDocSafe<T>(
  collectionName: string,
  docId: string
): Promise<T | null> {
  const db = getFirebaseDb();
  if (!db || !isOnlineBrowser()) return null;
  try {
    const cleanId = sanitizeDocId(docId, 120);
    const snap = await withCloudTimeout(getDoc(doc(db, collectionName, cleanId)));
    return snap.exists() ? (snap.data() as T) : null;
  } catch {
    return null;
  }
}

async function upsertFirestoreAppUser(
  docData: CloudAppUserDoc,
  businessPayload?: {
    id: string;
    name: string;
    owner_email: string;
    currency?: string;
    country?: string;
    created_at?: string;
  }
): Promise<boolean> {
  const normalizedEmail = normalizeAuthEmail(docData.email);
  if (!normalizedEmail) return false;
  const uuid = await deriveDeterministicUuid(docData.id || `app_user:${normalizedEmail}`);
  const nowIso = new Date().toISOString();
  const record: CloudAppUserDoc = {
    id: uuid,
    business_id: sanitizeDocId(docData.business_id || deriveCanonicalBusinessIdFromEmail(normalizedEmail), 120),
    branch_id: sanitizeDocId(docData.branch_id || 'main', 120),
    full_name: String(docData.full_name || normalizedEmail.split('@')[0]).slice(0, 140),
    email: normalizedEmail,
    phone: (docData.phone || '').slice(0, 64),
    role: String(docData.role || 'OWNER').slice(0, 64),
    password_hash: String(docData.password_hash || '').slice(0, 200),
    pin_hash: docData.pin_hash ?? null,
    status: docData.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    created_at: docData.created_at || nowIso,
  };

  await idbPutEntity(
    'app_users',
    record.id,
    record.business_id || 'global',
    record as unknown as Record<string, unknown>
  );

  if (!isOnlineBrowser()) return false;

  const userOk = await firestoreSetDocSafe('app_users', record.id, {
    ...record,
    updated_at: nowIso,
  });

  if (businessPayload && businessPayload.id) {
    const cleanBizId = sanitizeDocId(businessPayload.id, 120);
    const cleanBizOwnerEmail = normalizeAuthEmail(businessPayload.owner_email);
    await firestoreSetDocSafe('businesses', cleanBizId, {
      id: cleanBizId,
      name: String(businessPayload.name || 'My Store').slice(0, 160),
      ownerEmail: cleanBizOwnerEmail,
      owner_email: cleanBizOwnerEmail,
      created_by_email: cleanBizOwnerEmail,
      currencyCode: String(businessPayload.currency || 'NGN').slice(0, 8),
      currency: String(businessPayload.currency || 'NGN').slice(0, 8),
      countryCode: String(businessPayload.country || 'NG').slice(0, 8),
      country: String(businessPayload.country || 'NG').slice(0, 8),
      created_at: businessPayload.created_at || nowIso,
      updatedAt: nowIso,
      updated_at: nowIso,
    });
  }

  return userOk;
}

function toInternalTeamMember(docData: CloudInternalAdminDoc): InternalTeamMember {
  return {
    id: docData.id,
    fullName: docData.fullName,
    email: normalizeAuthEmail(docData.email),
    role: docData.role || mapCloudRoleToInternalRole(docData.cloudRole),
    cloudRole: docData.cloudRole,
    status: String(docData.status).toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
    isMaster: Boolean(docData.isMaster || docData.cloudRole === 'MASTER_SUPER_ADMIN'),
    passwordHash: docData.passwordHash,
    recoveryCodeHash: docData.recoveryCodeHash,
    mustChangePassword: Boolean(docData.mustChangePassword),
    createdAt: docData.createdAt || docData.updatedAt,
    updatedAt: docData.updatedAt,
    lastLoginAt: docData.lastLoginAt,
  };
}

function toCloudInternalAdminDoc(
  docId: string,
  member: InternalTeamMember
): CloudInternalAdminDoc {
  const nowIso = new Date().toISOString();
  return {
    id: docId,
    email: normalizeAuthEmail(member.email),
    fullName: member.fullName,
    role: member.role,
    cloudRole: member.cloudRole || mapInternalRoleToCloudRole(member.role, member.isMaster),
    status: member.status === 'suspended' ? 'SUSPENDED' : 'ACTIVE',
    isMaster: Boolean(member.isMaster),
    passwordHash: member.passwordHash,
    recoveryCodeHash: member.recoveryCodeHash,
    mustChangePassword: Boolean(member.mustChangePassword),
    lastLoginAt: member.lastLoginAt,
    createdAt: member.createdAt || nowIso,
    updatedAt: member.updatedAt || nowIso,
  };
}


/**
 * Seeds `superadmin@mbiteos.com` into Firestore `internal_admins` & IndexedDB
 * cleanly without overwriting an updated Master password already stored in the cloud.
 */
export async function seedMasterSuperAdminInCloud(): Promise<InternalTeamMember[]> {
  const master = buildMasterSuperAdminRecord();
  const masterKey = await buildAdminDocKey(master.email);
  const masterDoc = toCloudInternalAdminDoc(masterKey, master);

  await idbPutEntity(
    'internal_admins',
    masterKey,
    'hq',
    masterDoc as unknown as Record<string, unknown>
  );

  if (isOnlineBrowser()) {
    const existing = await firestoreGetDocSafe<CloudInternalAdminDoc>('internal_admins', masterKey);
    if (!existing) {
      await firestoreSetDocSafe('internal_admins', masterKey, masterDoc as unknown as Record<string, unknown>, false);
      await firestoreSetDocSafe('internal_admin_roster', 'master_roster', {
        id: 'master_roster',
        adminKeys: [masterKey],
        updatedAt: new Date().toISOString(),
      });
    }
  }

  return syncAllInternalAdminsFromCloud();
}

export async function verifyInternalAdminCloudLogin(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; handled: boolean; member?: InternalTeamMember; error?: string }> {
  if (!isOnlineBrowser()) {
    return { ok: false, handled: false };
  }

  const normalized = normalizeAuthEmail(params.email);
  if (!normalized || !normalized.includes('@')) {
    return { ok: false, handled: false };
  }

  const adminKey = await buildAdminDocKey(normalized);
  const cloudAdmin = await firestoreGetDocSafe<CloudInternalAdminDoc>('internal_admins', adminKey);
  if (!cloudAdmin) {
    return { ok: false, handled: false };
  }

  if (String(cloudAdmin.status).toUpperCase() === 'SUSPENDED') {
    return {
      ok: false,
      handled: true,
      error: 'Team HQ account suspended. Contact the Master Super Admin.',
    };
  }

  const pwOk = await verifyPasswordSalted(params.password, cloudAdmin.passwordHash);
  if (!pwOk) {
    return {
      ok: false,
      handled: true,
      error: 'Incorrect Team HQ password. Check your password or use Forgot password? with Master Recovery.',
    };
  }

  const member = toInternalTeamMember(cloudAdmin);
  member.lastLoginAt = new Date().toISOString();
  await idbPutEntity('internal_admins', adminKey, 'hq', cloudAdmin as unknown as Record<string, unknown>);
  return { ok: true, handled: true, member };
}

export async function fetchInternalAdminFromCloud(
  email: string
): Promise<InternalTeamMember | null> {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || !normalized.includes('@')) return null;

  if (isOnlineBrowser()) {
    const adminKey = await buildAdminDocKey(normalized);
    const remote = await firestoreGetDocSafe<CloudInternalAdminDoc>('internal_admins', adminKey);
    if (remote) {
      await idbPutEntity('internal_admins', adminKey, 'hq', remote as unknown as Record<string, unknown>);
      return toInternalTeamMember(remote);
    }
  }

  const cached = await idbReadCollection<CloudInternalAdminDoc>('internal_admins', 'hq');
  const cachedMatch = cached.find(
    (c) => c && typeof c.email === 'string' && normalizeAuthEmail(c.email) === normalized
  );
  return cachedMatch ? toInternalTeamMember(cachedMatch) : null;
}

export async function syncAllInternalAdminsFromCloud(): Promise<InternalTeamMember[]> {
  const localRoster = loadInternalTeamMembers();
  const localByEmail = new Map(localRoster.map((m) => [normalizeAuthEmail(m.email), m]));
  const pulled: InternalTeamMember[] = [];

  if (isOnlineBrowser()) {
    const roster = await firestoreGetDocSafe<{ id: string; adminKeys?: string[] }>(
      'internal_admin_roster',
      'master_roster'
    );
    const keysToFetch = new Set<string>(Array.isArray(roster?.adminKeys) ? roster!.adminKeys : []);
    for (const email of localByEmail.keys()) {
      keysToFetch.add(await buildAdminDocKey(email));
    }

    await Promise.all(
      Array.from(keysToFetch).map(async (key) => {
        const docData = await firestoreGetDocSafe<CloudInternalAdminDoc>('internal_admins', key);
        if (docData && docData.email) {
          await idbPutEntity('internal_admins', key, 'hq', docData as unknown as Record<string, unknown>);
          pulled.push(toInternalTeamMember(docData));
        }
      })
    );
  }

  const idbCached = await idbReadCollection<CloudInternalAdminDoc>('internal_admins', 'hq');
  const cachedMembers = idbCached
    .filter((d) => d && typeof d.email === 'string' && typeof d.passwordHash === 'string')
    .map(toInternalTeamMember);

  const byEmail = new Map<string, InternalTeamMember>();
  for (const m of localRoster) {
    byEmail.set(normalizeAuthEmail(m.email), m);
  }
  for (const m of cachedMembers) {
    const email = normalizeAuthEmail(m.email);
    const prev = byEmail.get(email);
    if (!prev || new Date(m.updatedAt).getTime() >= new Date(prev.updatedAt).getTime()) {
      byEmail.set(email, {
        ...m,
        passwordHash: m.passwordHash || prev?.passwordHash || '',
      });
    }
  }
  for (const m of pulled) {
    const email = normalizeAuthEmail(m.email);
    const prev = byEmail.get(email);
    byEmail.set(email, {
      ...(prev || {}),
      ...m,
      passwordHash: prev?.passwordHash || m.passwordHash || '',
      recoveryCodeHash: prev?.recoveryCodeHash || m.recoveryCodeHash,
    });
  }

  const merged = ensureMasterSuperAdminInList(Array.from(byEmail.values()));
  saveInternalTeamMembers(merged);
  return merged;
}

export async function upsertInternalAdminToCloud(
  member: InternalTeamMember
): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> {
  const adminKey = await buildAdminDocKey(member.email);
  const cloudDoc = toCloudInternalAdminDoc(adminKey, member);

  await idbPutEntity(
    'internal_admins',
    adminKey,
    'hq',
    cloudDoc as unknown as Record<string, unknown>
  );

  const adminSaved = await firestoreSetDocSafe(
    'internal_admins',
    adminKey,
    cloudDoc as unknown as Record<string, unknown>
  );
  if (adminSaved) {
    const roster = await firestoreGetDocSafe<{ id: string; adminKeys?: string[] }>(
      'internal_admin_roster',
      'master_roster'
    );
    const keys = Array.from(new Set([...(roster?.adminKeys || []), adminKey])).slice(0, 100);
    await firestoreSetDocSafe('internal_admin_roster', 'master_roster', {
      id: 'master_roster',
      adminKeys: keys,
      updatedAt: new Date().toISOString(),
    });
  }

  const appUserOk = await upsertFirestoreAppUser({
    id: adminKey,
    email: normalizeAuthEmail(member.email),
    full_name: member.fullName,
    business_id: 'hq',
    branch_id: 'hq',
    role: mapToCloudAppUserRole(cloudDoc.cloudRole, member.isMaster),
    password_hash: cloudDoc.passwordHash,
    status: cloudDoc.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    created_at: cloudDoc.createdAt,
  });

  return {
    ok: true,
    syncedToCloud: adminSaved || appUserOk,
  };
}

export async function syncBusinessAndBranchesToCloud(params: {
  business: BusinessEntity;
  branches: Branch[];
  ownerId?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string }> {
  const businessId = sanitizeDocId(params.business.id || 'biz_default', 120);
  const storeCode = deriveBusinessStoreCode(params.business);
  const ownerEmail = normalizeAuthEmail(
    params.business.owner_email ||
      params.business.ownerEmail ||
      params.business.created_by_email ||
      params.business.primaryEmail ||
      `${sanitizeDocId(businessId, 60)}@mbiteos.local`
  );
  const createdByEmail = normalizeAuthEmail(
    params.business.created_by_email || ownerEmail
  );
  const nowIso = new Date().toISOString();

  await idbPutEntity('businesses', businessId, businessId, params.business as unknown as Record<string, unknown>);

  const scopedBranches = params.branches.filter(
    (b) => !b.businessId || b.businessId === params.business.id
  );
  await Promise.all(
    scopedBranches.slice(0, 30).map(async (b) => {
      const branchId = sanitizeDocId(b.id, 120);
      await idbPutEntity('branches', branchId, businessId, b as unknown as Record<string, unknown>);
      await firestoreSetDocSafe('branches', branchId, {
        id: branchId,
        businessId,
        business_id: businessId,
        name: String(b.name || 'Branch').slice(0, 140),
        code: b.code ? String(b.code).slice(0, 32) : undefined,
        address: b.address ? String(b.address).slice(0, 240) : undefined,
        phone: b.phone ? String(b.phone).slice(0, 64) : undefined,
        managerName: b.managerName ? String(b.managerName).slice(0, 140) : undefined,
        isActive: b.isActive !== false,
        updatedAt: nowIso,
        updated_at: nowIso,
      });
    })
  );

  await syncStoreDirectoryToCloud({
    business: { ...params.business, storeCode },
    branches: scopedBranches,
  });

  const syncedToCloud = await firestoreSetDocSafe('businesses', businessId, {
    id: businessId,
    name: String(params.business.name || 'My Store').slice(0, 160),
    ownerEmail,
    owner_email: ownerEmail,
    created_by_email: createdByEmail,
    ownerUid: String(params.ownerId || params.business.ownerUid || ownerEmail).slice(0, 160),
    storeCode: storeCode.slice(0, 64),
    store_code: storeCode.slice(0, 64),
    currencyCode: String(params.business.currencyCode || 'NGN').slice(0, 8),
    currency: String(params.business.currencyCode || 'NGN').slice(0, 8),
    countryCode: String(params.business.countryCode || 'NG').slice(0, 8),
    country: String(params.business.countryCode || 'NG').slice(0, 8),
    defaultBranchId: sanitizeDocId(params.business.defaultBranchId || 'main', 120),
    created_at: nowIso,
    updatedAt: nowIso,
    updated_at: nowIso,
  });

  return {
    ok: true,
    syncedToCloud,
    storeCode,
  };
}

export async function upsertCloudUserAccount(params: {
  account: RegisteredAccountRecord;
  business?: BusinessEntity | null;
}): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.account.email);
  if (!normalizedEmail) return { ok: false, syncedToCloud: false, error: 'Missing email' };

  const userKey = await buildUserDocKey(normalizedEmail);
  const storeCode = params.business
    ? deriveBusinessStoreCode(params.business)
    : params.account.businessId
    ? normalizeStoreCode(params.account.businessId)
    : undefined;
  const nowIso = new Date().toISOString();
  const businessId =
    params.account.businessId ||
    params.business?.id ||
    deriveCanonicalBusinessIdFromEmail(normalizedEmail);

  const cloudDoc: CloudUserDoc = {
    id: userKey,
    userId: sanitizeDocId(params.account.id, 120),
    email: normalizedEmail,
    fullName: params.account.fullName || normalizedEmail.split('@')[0],
    phone: params.account.phone || '',
    role: params.account.role,
    portalKind: params.account.portalKind,
    passwordHash: params.account.passwordHash || '',
    businessId,
    branchId: params.account.branchId || params.business?.defaultBranchId || 'main',
    branchName: params.account.branchName,
    storeCode,
    storeName: params.account.storeName || params.business?.name,
    storeSlug: params.account.storeSlug,
    agentId: params.account.agentId,
    referralCode: params.account.referralCode,
    emailVerified: params.account.emailVerified !== false,
    status: 'ACTIVE',
    createdAt: params.account.createdAt || nowIso,
    updatedAt: nowIso,
  };

  await idbPutEntity(
    'users',
    userKey,
    cloudDoc.businessId || 'global',
    cloudDoc as unknown as Record<string, unknown>
  );

  const businessPayload = params.business
    ? {
        id: params.business.id,
        name: params.business.name,
        owner_email: normalizeAuthEmail(params.business.primaryEmail || normalizedEmail),
        currency: params.business.currencyCode || 'NGN',
        country: params.business.countryCode || 'NG',
        created_at: nowIso,
      }
    : undefined;

  const userSaved = await firestoreSetDocSafe('users', userKey, cloudDoc as unknown as Record<string, unknown>);

  const appUserOk = await upsertFirestoreAppUser(
    {
      id: userKey,
      email: normalizedEmail,
      full_name: cloudDoc.fullName,
      phone: cloudDoc.phone,
      business_id: businessId,
      branch_id: cloudDoc.branchId,
      role: mapToCloudAppUserRole(cloudDoc.role),
      password_hash: cloudDoc.passwordHash,
      status: 'ACTIVE',
      created_at: cloudDoc.createdAt,
    },
    businessPayload
  );

  return {
    ok: true,
    syncedToCloud: userSaved || appUserOk,
  };
}

export async function upsertCloudOwnerAccount(params: {
  account: RegisteredAccountRecord;
  business?: BusinessEntity | null;
  branches?: Branch[];
  countryCode?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; businessId: string; branchId: string; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.account.email);
  const businessId =
    params.business?.id ||
    params.account.businessId ||
    deriveCanonicalBusinessIdFromEmail(normalizedEmail);
  const branchId =
    params.account.branchId ||
    params.business?.defaultBranchId ||
    params.branches?.[0]?.id ||
    'main';
  if (!normalizedEmail) {
    return { ok: false, syncedToCloud: false, businessId, branchId, error: 'Missing email' };
  }

  const ownerKey = await buildOwnerDocKey(normalizedEmail);
  const storeCode = params.business
    ? deriveBusinessStoreCode(params.business)
    : deriveBusinessStoreCode({ id: businessId, name: params.account.storeName || params.account.fullName });
  const nowIso = new Date().toISOString();

  const resolvedHash = params.account.passwordHash || '';
  if (resolvedHash) {
    const ownerDoc: CloudOwnerDoc = {
      owner_id: ownerKey,
      email: normalizedEmail,
      full_name: (params.account.fullName || normalizedEmail.split('@')[0]).slice(0, 140),
      phone: String(params.account.phone || '').slice(0, 64),
      password_hash: resolvedHash,
      business_id: businessId,
      branch_id: branchId,
      store_code: storeCode.slice(0, 64),
      store_name: (params.business?.name || params.account.storeName || `${params.account.fullName}'s Workspace`).slice(0, 160),
      country_code: (params.countryCode || params.business?.countryCode || 'US').slice(0, 8),
      role: 'OWNER',
      status: 'ACTIVE',
      created_at: params.account.createdAt || nowIso,
      updated_at: nowIso,
    };
    await idbPutEntity('owners', ownerKey, businessId, ownerDoc as unknown as Record<string, unknown>);
    await firestoreSetDocSafe('owners', ownerKey, ownerDoc as unknown as Record<string, unknown>);
  }

  const userRes = await upsertCloudUserAccount({
    account: {
      ...params.account,
      email: normalizedEmail,
      passwordHash: resolvedHash,
      businessId,
      branchId,
    },
    business: params.business,
  });

  if (params.business) {
    await syncBusinessAndBranchesToCloud({
      business: params.business,
      branches: params.branches || [],
      ownerId: ownerKey,
    });
  }

  return {
    ok: true,
    syncedToCloud: userRes.syncedToCloud,
    businessId,
    branchId,
    error: userRes.error,
  };
}

export async function upsertFieldAgentToCloud(params: {
  agent: SalesAgentRecord;
  passwordHash?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.agent.email);
  const agentId = sanitizeDocId(params.agent.id, 120);
  const cleanCode = String(params.agent.referralCode || '').trim().toUpperCase();
  if (!normalizedEmail && !cleanCode) {
    return { ok: false, syncedToCloud: false, error: 'Missing agent email or referral code' };
  }

  const nowIso = new Date().toISOString();
  const resolvedEmail = normalizedEmail || `${agentId.toLowerCase()}@agent.mbiteos.local`;
  const resolvedHash =
    params.passwordHash ||
    (await hashDeterministicAuthSecret(cleanCode || agentId));

  const agentDoc: CloudFieldAgentDoc = {
    agent_id: agentId,
    email: resolvedEmail,
    full_name: String(params.agent.fullName || 'Field Agent').slice(0, 140),
    phone_number: String(params.agent.phoneNumber || '').slice(0, 64),
    referral_code: cleanCode || agentId.toUpperCase(),
    tier: String(params.agent.tier || 'scout').slice(0, 32),
    role: 'FIELD_AGENT',
    password_hash: resolvedHash,
    bank_name: params.agent.bankName ? String(params.agent.bankName).slice(0, 120) : undefined,
    account_number: params.agent.accountNumber ? String(params.agent.accountNumber).slice(0, 32) : undefined,
    account_name: params.agent.accountName ? String(params.agent.accountName).slice(0, 140) : undefined,
    status: params.agent.isActive === false ? 'SUSPENDED' : 'ACTIVE',
    created_at: params.agent.createdAt || nowIso,
    updated_at: nowIso,
  };

  const agentEmailKey = await buildFieldAgentEmailDocKey(resolvedEmail);
  const agentCodeKey = cleanCode ? await buildFieldAgentCodeDocKey(cleanCode) : '';
  await idbPutEntity(
    'field_agents',
    agentEmailKey,
    'agents',
    agentDoc as unknown as Record<string, unknown>
  );
  await firestoreSetDocSafe('field_agents', agentEmailKey, agentDoc as unknown as Record<string, unknown>);
  if (agentCodeKey) {
    await idbPutEntity(
      'field_agents',
      agentCodeKey,
      'agents',
      agentDoc as unknown as Record<string, unknown>
    );
    await firestoreSetDocSafe('field_agents', agentCodeKey, agentDoc as unknown as Record<string, unknown>);
  }

  const synced = await upsertFirestoreAppUser({
    id: await deriveDeterministicUuid(`app_user:${resolvedEmail}`),
    email: resolvedEmail,
    full_name: agentDoc.full_name,
    phone: agentDoc.phone_number,
    business_id: 'agents',
    branch_id: cleanCode || 'field',
    role: 'FIELD_AGENT',
    password_hash: resolvedHash,
    status: agentDoc.status,
    created_at: agentDoc.created_at,
  });

  return { ok: true, syncedToCloud: synced };
}

export async function checkCloudAccountExists(email: string): Promise<boolean> {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || !normalized.includes('@') || !isOnlineBrowser()) return false;

  const userKey = await buildUserDocKey(normalized);
  const ownerKey = await buildOwnerDocKey(normalized);
  const [appUserDoc, userDoc, ownerDoc] = await Promise.all([
    firestoreGetDocSafe('app_users', userKey),
    firestoreGetDocSafe('users', userKey),
    firestoreGetDocSafe('owners', ownerKey),
  ]);
  return Boolean(appUserDoc || userDoc || ownerDoc);
}

export async function syncStoreDirectoryToCloud(params: {
  business: BusinessEntity;
  branches: Branch[];
  additionalStaffKeys?: string[];
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string }> {
  const storeCode = deriveBusinessStoreCode(params.business);
  const scKey = await buildStoreCodeDocKey(storeCode);
  const bizKey = buildBizDirectoryDocKey(params.business.id);
  const nowIso = new Date().toISOString();

  const branchSummaries: CloudStoreBranchSummary[] = params.branches
    .filter((b) => !b.businessId || b.businessId === params.business.id)
    .slice(0, 30)
    .map((b) => ({
      id: b.id,
      businessId: params.business.id,
      name: b.name,
      code: b.code || b.id.toUpperCase().slice(0, 6),
      type: String(b.type || 'retail_branch'),
      address: b.address || '',
      phone: b.phone || '',
      managerName: b.managerName || 'Store Manager',
      isActive: b.isActive !== false,
    }));

  const existingCached = await idbReadCollection<CloudStoreDirectoryDoc>('store_codes');
  const existingSc = existingCached.find((c) => c.businessId === params.business.id) || null;
  const mergedKeys = Array.from(
    new Set([
      ...(Array.isArray(existingSc?.staffKeys) ? existingSc.staffKeys : []),
      ...(params.additionalStaffKeys || []),
    ])
  ).slice(0, 200);

  const baseDir: Omit<CloudStoreDirectoryDoc, 'id'> = {
    businessId: sanitizeDocId(params.business.id, 120),
    storeCode,
    businessName: params.business.name,
    countryCode: params.business.countryCode,
    currencyCode: params.business.currencyCode,
    defaultBranchId: params.business.defaultBranchId || branchSummaries[0]?.id || 'main',
    branches: branchSummaries,
    staffKeys: mergedKeys,
    updatedAt: nowIso,
  };

  const scPayload: CloudStoreDirectoryDoc = { id: scKey, ...baseDir };
  const bizPayload: CloudStoreDirectoryDoc = { id: bizKey, ...baseDir };

  await idbPutEntity(
    'store_codes',
    scKey,
    params.business.id,
    scPayload as unknown as Record<string, unknown>
  );
  await idbPutEntity(
    'store_codes',
    bizKey,
    params.business.id,
    bizPayload as unknown as Record<string, unknown>
  );

  const [scSaved, bizSaved] = await Promise.all([
    firestoreSetDocSafe('store_codes', scKey, scPayload as unknown as Record<string, unknown>),
    firestoreSetDocSafe('store_codes', bizKey, bizPayload as unknown as Record<string, unknown>),
  ]);

  return { ok: true, syncedToCloud: scSaved || bizSaved, storeCode };
}

export async function upsertStaffMemberToCloud(params: {
  staff: StaffMember;
  passwordHash?: string;
  pinHash?: string;
  overridePinHash?: string;
  business?: BusinessEntity | null;
  branches?: Branch[];
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string; error?: string }> {
  const businessId = String(params.staff.businessId || params.business?.id || 'biz_default').trim();
  const branchId = String(params.staff.branchId || params.business?.defaultBranchId || 'main').trim();
  const storeCode = params.business
    ? deriveBusinessStoreCode(params.business)
    : normalizeStoreCode(params.staff.businessId || 'MB-STORE');
  const normalizedEmail =
    normalizeAuthEmail(params.staff.email) || `${sanitizeDocId(params.staff.id, 60).toLowerCase()}@staff.mbiteos.local`;
  const nowIso = new Date().toISOString();

  const cached = await idbReadCollection<CloudStaffMemberDoc>('staff_members', businessId);
  const existingCachedStaff =
    cached.find(
      (c) =>
        c &&
        (c.staff_id === params.staff.id ||
          (normalizedEmail && normalizeAuthEmail(c.email) === normalizedEmail))
    ) || null;

  const resolvedPasswordHash =
    params.passwordHash || existingCachedStaff?.password_hash || '';
  const resolvedPinHash =
    params.pinHash || params.staff.pinHash || existingCachedStaff?.pin_hash || '';
  const resolvedOverridePinHash =
    params.overridePinHash ||
    params.staff.overridePinHash ||
    existingCachedStaff?.override_pin_hash ||
    '';

  const staffDoc: CloudStaffMemberDoc = {
    staff_id: sanitizeDocId(params.staff.id, 120),
    business_id: businessId,
    branch_id: branchId,
    store_code: storeCode,
    full_name: params.staff.name,
    email: normalizedEmail,
    phone: params.staff.phone || '',
    role: params.staff.role,
    password_hash: resolvedPasswordHash,
    pin_hash: resolvedPinHash,
    override_pin_hash: resolvedOverridePinHash,
    status:
      params.staff.status === 'suspended' || params.staff.status === 'exited'
        ? 'SUSPENDED'
        : 'ACTIVE',
    shift_schedule: params.staff.shiftSchedule || '',
    updated_at: nowIso,
  };

  const staffEmailKey = await buildStaffEmailDocKey(normalizedEmail);
  await idbPutEntity(
    'staff_members',
    staffEmailKey,
    businessId,
    staffDoc as unknown as Record<string, unknown>
  );
  const staffSaved = await firestoreSetDocSafe(
    'staff_members',
    staffEmailKey,
    staffDoc as unknown as Record<string, unknown>
  );

  const staffAppUserOk = await upsertFirestoreAppUser({
    id: staffEmailKey,
    email: normalizedEmail,
    full_name: params.staff.name,
    phone: params.staff.phone || '',
    business_id: businessId,
    branch_id: branchId,
    role: mapToCloudAppUserRole(params.staff.role),
    password_hash: resolvedPasswordHash || resolvedPinHash,
    pin_hash: resolvedPinHash || null,
    status: staffDoc.status,
    created_at: nowIso,
  });

  if (params.business) {
    await syncStoreDirectoryToCloud({
      business: params.business,
      branches: params.branches || [],
      additionalStaffKeys: [staffEmailKey],
    });
  }

  return {
    ok: true,
    syncedToCloud: staffSaved || staffAppUserOk,
    storeCode,
  };
}

export async function updateCloudPasswordAcrossAuthStores(params: {
  email: string;
  newPasswordHash: string;
}): Promise<boolean> {
  const normalized = normalizeAuthEmail(params.email);
  if (!normalized || !params.newPasswordHash) return false;

  const cachedUsers = await idbReadCollection<CloudAppUserDoc>('app_users');
  for (const row of cachedUsers) {
    if (normalizeAuthEmail(row.email) === normalized) {
      await idbPutEntity('app_users', row.id, row.business_id || 'global', {
        ...row,
        password_hash: params.newPasswordHash,
      });
    }
  }

  if (!isOnlineBrowser()) return false;
  const userKey = await buildUserDocKey(normalized);
  const ownerKey = await buildOwnerDocKey(normalized);
  const nowIso = new Date().toISOString();

  let updatedAny = false;
  const [existingAppUser, existingUser, existingOwner, existingStaff] = await Promise.all([
    firestoreGetDocSafe<CloudAppUserDoc>('app_users', userKey),
    firestoreGetDocSafe<CloudUserDoc>('users', userKey),
    firestoreGetDocSafe<CloudOwnerDoc>('owners', ownerKey),
    firestoreGetDocSafe<CloudStaffMemberDoc>('staff_members', userKey),
  ]);

  if (existingAppUser) {
    updatedAny =
      (await firestoreSetDocSafe('app_users', userKey, {
        ...existingAppUser,
        password_hash: params.newPasswordHash,
        updated_at: nowIso,
      })) || updatedAny;
  }
  if (existingUser) {
    updatedAny =
      (await firestoreSetDocSafe('users', userKey, {
        ...existingUser,
        passwordHash: params.newPasswordHash,
        updatedAt: nowIso,
      })) || updatedAny;
  }
  if (existingOwner) {
    updatedAny =
      (await firestoreSetDocSafe('owners', ownerKey, {
        ...existingOwner,
        password_hash: params.newPasswordHash,
        updated_at: nowIso,
      })) || updatedAny;
  }
  if (existingStaff) {
    updatedAny =
      (await firestoreSetDocSafe('staff_members', userKey, {
        ...existingStaff,
        password_hash: params.newPasswordHash,
        updated_at: nowIso,
      })) || updatedAny;
  }
  return updatedAny;
}

export function cloudDirectoryToBusinessAndBranches(
  dir: CloudStoreDirectoryDoc
): { business: BusinessEntity; branches: Branch[] } {
  const branches: Branch[] = (dir.branches || []).map((b, idx) => ({
    id: b.id,
    businessId: dir.businessId,
    name: b.name,
    code: b.code || `BR${idx + 1}`,
    type: b.type || 'retail_branch',
    address: b.address || '',
    phone: b.phone || '',
    managerName: b.managerName || 'Store Manager',
    isActive: b.isActive !== false,
    activeCashiers: 1,
    terminalsCount: 1,
    dailyTarget: 0,
    accentColor: idx === 0 ? '#2563EB' : '#10B981',
  }));

  const business: BusinessEntity = {
    id: dir.businessId,
    storeCode: dir.storeCode,
    name: dir.businessName,
    domain: `${dir.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'store'}.com`,
    businessType: 'supermarket',
    workspaceMode: 'pos_and_b2b',
    categories: ['General'],
    brands: [],
    defaultBranchId: dir.defaultBranchId || branches[0]?.id || 'main',
    countryCode: dir.countryCode || 'US',
    currencyCode: dir.currencyCode || 'USD',
    dateFormat: 'DD/MM/YYYY',
    paperSize: 'A4',
    taxLabel: 'VAT',
    taxIdLabel: 'TIN',
    taxRatePercent: 0,
    taxMode: 'exclusive',
  };

  return { business, branches };
}

export async function fetchStoreDirectoryFromCloud(params: {
  businessId?: string;
  storeCode?: string;
}): Promise<CloudStoreDirectoryDoc | null> {
  if (isOnlineBrowser()) {
    if (params.storeCode) {
      const scKey = await buildStoreCodeDocKey(params.storeCode);
      const scDoc = await firestoreGetDocSafe<CloudStoreDirectoryDoc>('store_codes', scKey);
      if (scDoc) {
        await idbPutEntity('store_codes', scDoc.id, scDoc.businessId, scDoc as unknown as Record<string, unknown>);
        return scDoc;
      }
    }
    if (params.businessId) {
      const bizKey = buildBizDirectoryDocKey(params.businessId);
      const bizDir = await firestoreGetDocSafe<CloudStoreDirectoryDoc>('store_codes', bizKey);
      if (bizDir) {
        await idbPutEntity('store_codes', bizDir.id, bizDir.businessId, bizDir as unknown as Record<string, unknown>);
        return bizDir;
      }
      const b = await firestoreGetDocSafe<{
        id: string;
        name: string;
        currency?: string;
        currencyCode?: string;
        country?: string;
        countryCode?: string;
        defaultBranchId?: string;
      }>('businesses', params.businessId);
      if (b) {
        const dir: CloudStoreDirectoryDoc = {
          id: bizKey,
          businessId: b.id,
          storeCode: deriveBusinessStoreCode({ id: b.id, name: b.name }),
          businessName: b.name,
          countryCode: b.countryCode || b.country || 'NG',
          currencyCode: b.currencyCode || b.currency || 'NGN',
          defaultBranchId: b.defaultBranchId || 'main',
          branches: [],
          staffKeys: [],
          updatedAt: new Date().toISOString(),
        };
        await idbPutEntity('store_codes', dir.id, b.id, dir as unknown as Record<string, unknown>);
        return dir;
      }
    }
  }

  const cached = await idbReadCollection<CloudStoreDirectoryDoc>('store_codes');
  const normCode = normalizeStoreCode(params.storeCode);
  return (
    cached.find(
      (c) =>
        (params.businessId && c.businessId === params.businessId) ||
        (normCode && normalizeStoreCode(c.storeCode) === normCode)
    ) || null
  );
}

export async function hydrateBusinessStaffFromCloud(
  businessId: string
): Promise<{ staff: StaffMember[]; directory: CloudStoreDirectoryDoc | null }> {
  const mappedCloud: StaffMember[] = [];
  const dir = await fetchStoreDirectoryFromCloud({ businessId });
  const db = getFirebaseDb();

  if (isOnlineBrowser() && db && businessId) {
    try {
      const cleanBizId = sanitizeDocId(businessId, 120);
      const q = query(collection(db, 'app_users'), where('business_id', '==', cleanBizId), limit(150));
      const snap = await withCloudTimeout(getDocs(q));
      for (const docSnap of snap.docs) {
        const s = docSnap.data() as CloudAppUserDoc;
        const localRole = mapCloudAppUserRoleToLocal(s.role);
        if (localRole === 'storefront_vendor') continue;
        mappedCloud.push({
          id: s.id,
          businessId: s.business_id,
          name: s.full_name,
          role: localRole as StaffRole,
          branchId: s.branch_id || 'main',
          phone: s.phone || '',
          email: normalizeAuthEmail(s.email),
          pin: '',
          pinHash: s.pin_hash || undefined,
          status: String(s.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
          lastActive: 'Firestore synced',
        });
      }
    } catch {
      // fallback to IndexedDB cache below
    }
  }

  const cached = await idbReadCollection<CloudStaffMemberDoc>('staff_members', businessId);
  const byEmail = new Map<string, StaffMember>();
  for (const d of cached) {
    if (!d || !d.staff_id) continue;
    const key = normalizeAuthEmail(d.email) || d.staff_id;
    byEmail.set(key, {
      id: d.staff_id,
      businessId: d.business_id,
      name: d.full_name,
      role: d.role,
      branchId: d.branch_id,
      phone: d.phone || '',
      email: normalizeAuthEmail(d.email),
      pin: '',
      pinHash: d.pin_hash || undefined,
      overridePinHash: d.override_pin_hash || undefined,
      status: d.status === 'SUSPENDED' ? 'suspended' : 'active',
      lastActive: 'Cloud synced',
      shiftSchedule: d.shift_schedule || undefined,
    });
  }
  for (const s of mappedCloud) {
    const key = normalizeAuthEmail(s.email) || s.id;
    const prev = byEmail.get(key);
    byEmail.set(key, {
      ...s,
      pinHash: prev?.pinHash,
      overridePinHash: prev?.overridePinHash,
    });
  }

  return { staff: Array.from(byEmail.values()), directory: dir };
}

export async function lookupCloudCredentials(params: {
  identifier: string;
  password: string;
  storeCode?: string;
  allowPinFallback?: boolean;
}): Promise<
  | {
      ok: true;
      account: RegisteredAccountRecord;
      staffDoc?: CloudStaffMemberDoc | null;
      ownerDoc?: CloudOwnerDoc | null;
      agentDoc?: CloudFieldAgentDoc | null;
      storeDirectory?: CloudStoreDirectoryDoc | null;
    }
  | {
      ok: false;
      errorCode: AuthFailureCode;
      error: string;
      notFoundInCloud: boolean;
    }
> {
  const cleanId = String(params.identifier || '').trim();
  const normalizedEmail = normalizeAuthEmail(cleanId);
  const cleanPassword = String(params.password || '');
  const cleanStoreCode = normalizeStoreCode(params.storeCode);
  const allowPinFallback = params.allowPinFallback !== false;

  if (!cleanId || !cleanPassword) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Please enter your email address and password.',
      notFoundInCloud: false,
    };
  }

  let storeDir: CloudStoreDirectoryDoc | null = null;
  const cleanPhone = normalizeAuthPhone(cleanId);
  const upperCode = cleanId.toUpperCase();

  // 1. Direct Cloud Firestore keyed & cross-role queries (no role-tab restriction)
  if (isOnlineBrowser()) {
    if (cleanStoreCode) {
      storeDir = await fetchStoreDirectoryFromCloud({ storeCode: cleanStoreCode });
      if (storeDir?.businessId) {
        await hydrateBusinessStaffFromCloud(storeDir.businessId);
      }
    }

    const db = getFirebaseDb();
    if (normalizedEmail.includes('@')) {
      const [ownerKey, userKey, adminKey] = await Promise.all([
        buildOwnerDocKey(normalizedEmail),
        buildUserDocKey(normalizedEmail),
        buildAdminDocKey(normalizedEmail),
      ]);
      const [
        remoteOwner,
        remoteStaff,
        remoteUser,
        remoteAppUser,
        remoteAgent,
        remoteInternalAdmin,
        appUsersEmailSnap,
      ] = await Promise.all([
        firestoreGetDocSafe<CloudOwnerDoc>('owners', ownerKey),
        firestoreGetDocSafe<CloudStaffMemberDoc>('staff_members', userKey),
        firestoreGetDocSafe<CloudUserDoc>('users', userKey),
        firestoreGetDocSafe<CloudAppUserDoc>('app_users', userKey),
        firestoreGetDocSafe<CloudFieldAgentDoc>('field_agents', userKey),
        firestoreGetDocSafe<CloudInternalAdminDoc>('internal_admins', adminKey),
        db
          ? withCloudTimeout(
              getDocs(
                query(collection(db, 'app_users'), where('email', '==', normalizedEmail), limit(15))
              )
            ).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (remoteOwner) {
        await idbPutEntity('owners', ownerKey, remoteOwner.business_id, remoteOwner as unknown as Record<string, unknown>);
      }
      if (remoteStaff) {
        await idbPutEntity('staff_members', userKey, remoteStaff.business_id, remoteStaff as unknown as Record<string, unknown>);
      }
      if (remoteUser) {
        await idbPutEntity('users', userKey, remoteUser.businessId || 'global', remoteUser as unknown as Record<string, unknown>);
      }
      if (remoteAppUser) {
        await idbPutEntity('app_users', remoteAppUser.id, remoteAppUser.business_id || 'global', remoteAppUser as unknown as Record<string, unknown>);
      }
      if (remoteAgent) {
        await idbPutEntity('field_agents', userKey, 'agents', remoteAgent as unknown as Record<string, unknown>);
      }
      if (remoteInternalAdmin) {
        await idbPutEntity('internal_admins', adminKey, 'hq', remoteInternalAdmin as unknown as Record<string, unknown>);
      }
      if (appUsersEmailSnap && !appUsersEmailSnap.empty) {
        await Promise.all(
          appUsersEmailSnap.docs.map(async (d) => {
            const row = d.data() as CloudAppUserDoc;
            if (row && row.id) {
              await idbPutEntity(
                'app_users',
                row.id,
                row.business_id || 'global',
                row as unknown as Record<string, unknown>
              );
            }
          })
        );
      }
    } else {
      const [agentCodeKey, staffDirectDoc, agentCodeDoc, agentIdDoc] = await Promise.all([
        buildFieldAgentCodeDocKey(upperCode),
        firestoreGetDocSafe<CloudStaffMemberDoc>('staff_members', buildStaffIdDocKey(cleanId)),
        firestoreGetDocSafe<CloudFieldAgentDoc>('field_agents', await buildFieldAgentCodeDocKey(upperCode)),
        firestoreGetDocSafe<CloudFieldAgentDoc>('field_agents', buildFieldAgentIdDocKey(cleanId)),
      ]);
      if (staffDirectDoc) {
        await idbPutEntity('staff_members', sanitizeDocId(staffDirectDoc.staff_id, 120), staffDirectDoc.business_id, staffDirectDoc as unknown as Record<string, unknown>);
      }
      if (agentCodeDoc) {
        await idbPutEntity('field_agents', agentCodeKey, 'agents', agentCodeDoc as unknown as Record<string, unknown>);
      }
      if (agentIdDoc) {
        await idbPutEntity('field_agents', buildFieldAgentIdDocKey(cleanId), 'agents', agentIdDoc as unknown as Record<string, unknown>);
      }
    }
  }

  // 2. IndexedDB & Team HQ cache fallback across ALL local auth stores
  const [cachedOwners, cachedStaff, cachedAgents, cachedUsers, cachedAppUsers, cachedInternalAdmins] =
    await Promise.all([
      idbReadCollection<CloudOwnerDoc>('owners'),
      idbReadCollection<CloudStaffMemberDoc>('staff_members'),
      idbReadCollection<CloudFieldAgentDoc>('field_agents'),
      idbReadCollection<CloudUserDoc>('users'),
      idbReadCollection<CloudAppUserDoc>('app_users'),
      idbReadCollection<CloudInternalAdminDoc>('internal_admins', 'hq'),
    ]);

  const ownerCandidates = cachedOwners.filter(
    (o) =>
      o &&
      (normalizeAuthEmail(o.email) === normalizedEmail ||
        (cleanPhone.length >= 6 && normalizeAuthPhone(o.phone) === cleanPhone))
  );
  const staffCandidates = cachedStaff.filter(
    (s) =>
      s &&
      (normalizeAuthEmail(s.email) === normalizedEmail ||
        (s.staff_id && s.staff_id.toLowerCase() === cleanId.toLowerCase()) ||
        (cleanPhone.length >= 6 && normalizeAuthPhone(s.phone) === cleanPhone))
  );
  const agentCandidates = cachedAgents.filter(
    (a) =>
      a &&
      (normalizeAuthEmail(a.email) === normalizedEmail ||
        String(a.referral_code || '').toUpperCase() === upperCode ||
        (cleanPhone.length >= 6 && normalizeAuthPhone(a.phone_number) === cleanPhone))
  );
  const userCandidates = cachedUsers.filter(
    (u) =>
      u &&
      (normalizeAuthEmail(u.email) === normalizedEmail ||
        (u.referralCode && u.referralCode.toUpperCase() === upperCode) ||
        (cleanPhone.length >= 6 && normalizeAuthPhone(u.phone) === cleanPhone))
  );
  const appUserCandidates = cachedAppUsers.filter(
    (u) =>
      u &&
      (normalizeAuthEmail(u.email) === normalizedEmail ||
        (u.id && u.id.toLowerCase() === cleanId.toLowerCase()) ||
        (cleanPhone.length >= 6 && u.phone && normalizeAuthPhone(u.phone) === cleanPhone))
  );

  // Merge local + cloud internal admin records for MASTER_SUPER_ADMIN / SUPER_ADMIN lookup
  const localInternalAdmins = loadInternalTeamMembers().map((m) =>
    toCloudInternalAdminDoc(m.id, m)
  );
  const adminCandidates = [...cachedInternalAdmins, ...localInternalAdmins].filter(
    (adm) => adm && normalizeAuthEmail(adm.email) === normalizedEmail
  );

  if (
    ownerCandidates.length === 0 &&
    staffCandidates.length === 0 &&
    agentCandidates.length === 0 &&
    userCandidates.length === 0 &&
    appUserCandidates.length === 0 &&
    adminCandidates.length === 0
  ) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error: 'No account found with this email or credential. Double-check your email or create a new account.',
      notFoundInCloud: true,
    };
  }

  let matchedOwner: CloudOwnerDoc | null = ownerCandidates[0] || null;
  let matchedStaff: CloudStaffMemberDoc | null = staffCandidates[0] || null;
  let matchedAgent: CloudFieldAgentDoc | null = agentCandidates[0] || null;
  let matchedUser: CloudUserDoc | null = userCandidates[0] || null;
  let matchedAppUser: CloudAppUserDoc | null = appUserCandidates[0] || null;
  let matchedAdmin: CloudInternalAdminDoc | null = adminCandidates[0] || null;

  // Verify credentials across all matched records across every role
  let verifiedSource: 'staff' | 'owner' | 'agent' | 'user' | 'app_user' | 'internal_admin' | null = null;
  let anyActiveMatch = false;

  for (const s of staffCandidates) {
    if (s.status === 'SUSPENDED') continue;
    anyActiveMatch = true;
    if (
      (s.password_hash && (await verifyPasswordSalted(cleanPassword, s.password_hash))) ||
      (allowPinFallback &&
        s.pin_hash &&
        /^\d{4}$/.test(cleanPassword.trim()) &&
        (await verifySaltedSecret(cleanPassword.trim(), s.pin_hash)))
    ) {
      verifiedSource = 'staff';
      matchedStaff = s;
      break;
    }
  }

  if (!verifiedSource) {
    for (const o of ownerCandidates) {
      if (o.status === 'SUSPENDED') continue;
      anyActiveMatch = true;
      if (o.password_hash && (await verifyPasswordSalted(cleanPassword, o.password_hash))) {
        verifiedSource = 'owner';
        matchedOwner = o;
        break;
      }
    }
  }

  if (!verifiedSource) {
    for (const a of agentCandidates) {
      if (a.status === 'SUSPENDED') continue;
      anyActiveMatch = true;
      if (a.password_hash && (await verifyPasswordSalted(cleanPassword, a.password_hash))) {
        verifiedSource = 'agent';
        matchedAgent = a;
        break;
      }
    }
  }

  if (!verifiedSource) {
    for (const u of userCandidates) {
      if (u.status === 'SUSPENDED') continue;
      anyActiveMatch = true;
      if (u.passwordHash && (await verifyPasswordSalted(cleanPassword, u.passwordHash))) {
        verifiedSource = 'user';
        matchedUser = u;
        break;
      }
    }
  }

  if (!verifiedSource) {
    for (const au of appUserCandidates) {
      if (au.status === 'SUSPENDED') continue;
      anyActiveMatch = true;
      if (
        (au.password_hash && (await verifyPasswordSalted(cleanPassword, au.password_hash))) ||
        (allowPinFallback &&
          au.pin_hash &&
          /^\d{4}$/.test(cleanPassword.trim()) &&
          (await verifySaltedSecret(cleanPassword.trim(), au.pin_hash)))
      ) {
        verifiedSource = 'app_user';
        matchedAppUser = au;
        break;
      }
    }
  }

  if (!verifiedSource) {
    for (const adm of adminCandidates) {
      if (adm.status === 'SUSPENDED') continue;
      anyActiveMatch = true;
      if (adm.passwordHash && (await verifyPasswordSalted(cleanPassword, adm.passwordHash))) {
        verifiedSource = 'internal_admin';
        matchedAdmin = adm;
        break;
      }
    }
  }

  if (!verifiedSource) {
    if (!anyActiveMatch) {
      return {
        ok: false,
        errorCode: 'ACCOUNT_SUSPENDED',
        error: 'Account suspended. Contact your store owner or administrator.',
        notFoundInCloud: false,
      };
    }
    return {
      ok: false,
      errorCode: 'INCORRECT_PASSWORD',
      error: 'Incorrect password. Please check your credentials and try again.',
      notFoundInCloud: false,
    };
  }

  if (verifiedSource === 'internal_admin' && matchedAdmin) {
    const nowIso = new Date().toISOString();
    const adminAccount: RegisteredAccountRecord = {
      id: matchedAdmin.id,
      fullName: matchedAdmin.fullName,
      email: normalizeAuthEmail(matchedAdmin.email),
      phone: '',
      role: 'paysyncos_internal_admin',
      internalTeamRole: matchedAdmin.role,
      portalKind: 'merchant',
      passwordHash: matchedAdmin.passwordHash,
      emailVerified: true,
      authProvider: 'local',
      businessId: 'hq',
      storeName: 'MbiteOS Team HQ',
      branchId: 'hq',
      branchName: 'Super Admin HQ',
      createdAt: matchedAdmin.createdAt || nowIso,
      updatedAt: nowIso,
    };
    return {
      ok: true,
      account: adminAccount,
    };
  }

  const businessId =
    (verifiedSource === 'staff' ? matchedStaff?.business_id : undefined) ||
    (verifiedSource === 'app_user' ? matchedAppUser?.business_id : undefined) ||
    (verifiedSource === 'owner' ? matchedOwner?.business_id : undefined) ||
    (verifiedSource === 'user' ? matchedUser?.businessId : undefined) ||
    matchedOwner?.business_id ||
    matchedStaff?.business_id ||
    matchedUser?.businessId ||
    matchedAppUser?.business_id;
  if (!storeDir && businessId && businessId !== 'hq' && businessId !== 'agents') {
    storeDir = await fetchStoreDirectoryFromCloud({ businessId });
  }

  const nowIso = new Date().toISOString();
  const appUserMappedRole = matchedAppUser
    ? mapCloudAppUserRoleToLocal(matchedAppUser.role)
    : undefined;
  const resolvedRole: StaffRole | 'storefront_vendor' =
    verifiedSource === 'agent' || (verifiedSource === 'user' && matchedUser?.role === 'sales_agent')
      ? 'sales_agent'
      : verifiedSource === 'owner'
      ? 'owner'
      : verifiedSource === 'staff' && matchedStaff
      ? matchedStaff.role
      : verifiedSource === 'app_user' && appUserMappedRole
      ? appUserMappedRole
      : ((matchedUser?.role || matchedStaff?.role || appUserMappedRole || 'owner') as
          | StaffRole
          | 'storefront_vendor');

  const resolvedPortalKind: 'merchant' | 'agent' | 'storefront' =
    resolvedRole === 'sales_agent'
      ? 'agent'
      : matchedUser?.portalKind === 'storefront' || resolvedRole === 'storefront_vendor'
      ? 'storefront'
      : 'merchant';

  const resolvedInternalTeamRole =
    resolvedRole === 'paysyncos_internal_admin'
      ? matchedAdmin?.role || mapCloudRoleToInternalRole(matchedAppUser?.role || 'SUPER_ADMIN')
      : undefined;

  const account: RegisteredAccountRecord = {
    id:
      (verifiedSource === 'owner' && matchedOwner?.owner_id) ||
      (verifiedSource === 'staff' && matchedStaff?.staff_id) ||
      (verifiedSource === 'agent' && matchedAgent ? `agent-usr-${matchedAgent.agent_id}` : '') ||
      (verifiedSource === 'app_user' && matchedAppUser?.id) ||
      matchedUser?.userId ||
      matchedUser?.id ||
      matchedOwner?.owner_id ||
      matchedStaff?.staff_id ||
      matchedAppUser?.id ||
      `usr-${Date.now()}`,
    fullName:
      (verifiedSource === 'owner' && matchedOwner?.full_name) ||
      (verifiedSource === 'staff' && matchedStaff?.full_name) ||
      (verifiedSource === 'agent' && matchedAgent?.full_name) ||
      (verifiedSource === 'app_user' && matchedAppUser?.full_name) ||
      matchedUser?.fullName ||
      matchedOwner?.full_name ||
      matchedStaff?.full_name ||
      matchedAppUser?.full_name ||
      normalizedEmail.split('@')[0],
    email: normalizeAuthEmail(
      (verifiedSource === 'owner' && matchedOwner?.email) ||
        (verifiedSource === 'staff' && matchedStaff?.email) ||
        (verifiedSource === 'agent' && matchedAgent?.email) ||
        (verifiedSource === 'app_user' && matchedAppUser?.email) ||
        (verifiedSource === 'user' && matchedUser?.email) ||
        matchedOwner?.email ||
        matchedStaff?.email ||
        matchedAgent?.email ||
        matchedUser?.email ||
        matchedAppUser?.email ||
        normalizedEmail
    ),
    phone:
      matchedOwner?.phone ||
      matchedStaff?.phone ||
      matchedAgent?.phone_number ||
      matchedUser?.phone ||
      matchedAppUser?.phone ||
      '',
    role: resolvedRole,
    internalTeamRole: resolvedInternalTeamRole,
    portalKind: resolvedPortalKind,
    passwordHash:
      matchedOwner?.password_hash ||
      matchedStaff?.password_hash ||
      matchedAgent?.password_hash ||
      matchedUser?.passwordHash ||
      matchedAppUser?.password_hash ||
      '',
    emailVerified: true,
    authProvider: 'local',
    businessId,
    storeName:
      storeDir?.businessName ||
      matchedOwner?.store_name ||
      matchedUser?.storeName ||
      (resolvedPortalKind === 'agent' ? 'MbiteOS Partner Network' : undefined),
    storeSlug: matchedUser?.storeSlug,
    branchId:
      (verifiedSource === 'staff' && matchedStaff?.branch_id) ||
      (verifiedSource === 'app_user' && matchedAppUser?.branch_id) ||
      matchedOwner?.branch_id ||
      matchedUser?.branchId ||
      matchedAppUser?.branch_id ||
      storeDir?.defaultBranchId ||
      'main',
    branchName:
      storeDir?.branches.find(
        (b) =>
          b.id ===
          (matchedStaff?.branch_id ||
            matchedOwner?.branch_id ||
            matchedUser?.branchId ||
            matchedAppUser?.branch_id)
      )?.name ||
      matchedUser?.branchName ||
      (matchedAgent ? `Field Rep (${matchedAgent.referral_code})` : undefined),
    agentId: matchedAgent?.agent_id || matchedUser?.agentId,
    referralCode: matchedAgent?.referral_code || matchedUser?.referralCode,
    createdAt: matchedOwner?.created_at || matchedUser?.createdAt || matchedAppUser?.created_at || nowIso,
    updatedAt: nowIso,
  };

  if (resolvedRole !== 'paysyncos_internal_admin') {
    upsertRegisteredUser(account);
  }

  return {
    ok: true,
    account,
    staffDoc: matchedStaff,
    ownerDoc: matchedOwner,
    agentDoc: matchedAgent,
    storeDirectory: storeDir,
  };
}

export async function lookupCloudStaffForPin(params: {
  identifier: string;
  pin: string;
  storeCode?: string;
  branchId?: string;
}): Promise<
  | {
      ok: true;
      staff: StaffMember;
      storeDirectory?: CloudStoreDirectoryDoc | null;
    }
  | {
      ok: false;
      errorCode: AuthFailureCode;
      error: string;
      notFoundInCloud: boolean;
    }
> {
  const cleanId = String(params.identifier || '').trim();
  const normalizedEmail = normalizeAuthEmail(cleanId);
  const cleanPhone = normalizeAuthPhone(cleanId);
  const cleanPin = String(params.pin || '').trim();
  const cleanStoreCode = normalizeStoreCode(params.storeCode);

  if (!cleanId || !/^\d{4}$/.test(cleanPin)) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Enter your staff email (or Staff ID) and 4-digit Terminal PIN.',
      notFoundInCloud: false,
    };
  }

  let storeDir: CloudStoreDirectoryDoc | null = null;

  if (isOnlineBrowser()) {
    if (normalizedEmail.includes('@')) {
      const staffKey = await buildStaffEmailDocKey(normalizedEmail);
      const [remoteStaff, remoteAppUser] = await Promise.all([
        firestoreGetDocSafe<CloudStaffMemberDoc>('staff_members', staffKey),
        firestoreGetDocSafe<CloudAppUserDoc>('app_users', staffKey),
      ]);
      if (remoteStaff) {
        await idbPutEntity('staff_members', staffKey, remoteStaff.business_id, remoteStaff as unknown as Record<string, unknown>);
      }
      if (remoteAppUser) {
        await idbPutEntity('app_users', remoteAppUser.id, remoteAppUser.business_id || 'global', remoteAppUser as unknown as Record<string, unknown>);
      }
    } else if (cleanStoreCode) {
      storeDir = await fetchStoreDirectoryFromCloud({ storeCode: cleanStoreCode });
      if (storeDir?.businessId) {
        await hydrateBusinessStaffFromCloud(storeDir.businessId);
      }
    }
  }

  // Fallback & verify via IndexedDB cache (`staff_members` + `app_users`)
  const [cachedStaff, cachedAppUsers] = await Promise.all([
    idbReadCollection<CloudStaffMemberDoc>('staff_members'),
    idbReadCollection<CloudAppUserDoc>('app_users'),
  ]);
  const candidates: CloudStaffMemberDoc[] = cachedStaff.filter((d) => Boolean(d && d.staff_id));
  for (const u of cachedAppUsers) {
    if (!u || !u.id || !u.pin_hash) continue;
    const localRole = mapCloudAppUserRoleToLocal(u.role);
    if (localRole === 'storefront_vendor') continue;
    candidates.push({
      staff_id: u.id,
      business_id: u.business_id,
      branch_id: u.branch_id || 'main',
      store_code: cleanStoreCode || '',
      full_name: u.full_name,
      email: u.email,
      phone: u.phone || '',
      role: localRole as StaffRole,
      password_hash: u.password_hash || '',
      pin_hash: u.pin_hash,
      status: u.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      updated_at: u.created_at || new Date().toISOString(),
    });
  }

  const matched = candidates.filter((s) => {
    const storeMatch = !cleanStoreCode || !s.store_code || normalizeStoreCode(s.store_code) === cleanStoreCode;
    if (!storeMatch) return false;
    const emailMatch = normalizeAuthEmail(s.email) === normalizedEmail;
    const idMatch = s.staff_id.toLowerCase() === cleanId.toLowerCase();
    const phoneMatch = cleanPhone.length >= 6 && normalizeAuthPhone(s.phone) === cleanPhone;
    const nameMatch = s.full_name.trim().toLowerCase() === cleanId.toLowerCase();
    return emailMatch || idMatch || phoneMatch || nameMatch;
  });

  if (matched.length === 0) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error: cleanStoreCode
        ? `No staff member found for Store Code ${cleanStoreCode}. Double-check your Staff ID/email or ask the owner to save your profile.`
        : 'No staff member found with that email, phone, or Staff ID. Enter your Store Code or ask the store owner to assign your Terminal PIN.',
      notFoundInCloud: true,
    };
  }

  const branchScoped =
    params.branchId && params.branchId !== 'all'
      ? matched.filter((s) => !s.branch_id || s.branch_id === params.branchId)
      : matched;

  if (branchScoped.length === 0) {
    return {
      ok: false,
      errorCode: 'WRONG_BRANCH',
      error:
        'This staff member belongs to a different branch. Select their assigned branch or choose "All Branches".',
      notFoundInCloud: false,
    };
  }

  const activeList = branchScoped.filter((s) => s.status !== 'SUSPENDED');
  if (activeList.length === 0) {
    return {
      ok: false,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'Account suspended. Contact your store owner.',
      notFoundInCloud: false,
    };
  }

  for (const s of activeList) {
    const pinOk =
      (await verifySaltedSecret(cleanPin, s.pin_hash)) ||
      (await verifySaltedSecret(cleanPin, s.override_pin_hash));
    if (pinOk) {
      if (!storeDir && s.business_id) {
        storeDir = await fetchStoreDirectoryFromCloud({ businessId: s.business_id });
      }
      return {
        ok: true,
        staff: {
          id: s.staff_id,
          businessId: s.business_id,
          name: s.full_name,
          role: s.role,
          branchId: s.branch_id,
          phone: s.phone || '',
          email: normalizeAuthEmail(s.email),
          pin: '',
          pinHash: s.pin_hash || undefined,
          overridePinHash: s.override_pin_hash || undefined,
          status: 'active',
          lastActive: 'Active now',
          shiftSchedule: s.shift_schedule || undefined,
        },
        storeDirectory: storeDir,
      };
    }
  }

  return {
    ok: false,
    errorCode: 'INCORRECT_PASSWORD',
    error: 'Incorrect password or 4-digit PIN. Ask your manager to verify your Terminal PIN.',
    notFoundInCloud: false,
  };
}

const sessionMigratedFingerprints = new Set<string>();

/**
 * Automatically migrates existing localStorage accounts, businesses, branches, staff members,
 * field agents, and internal team members to the connected Cloud DB on boot/login so accounts
 * created before cloud configuration immediately work across all devices.
 */
export async function migrateLocalAccountsToCloud(params: {
  registeredUsers: RegisteredAccountRecord[];
  businesses: BusinessEntity[];
  branches: Branch[];
  staffMembers: StaffMember[];
  salesAgents?: SalesAgentRecord[];
  internalTeamMembers?: InternalTeamMember[];
}): Promise<{ migratedCount: number }> {
  const detected = detectCloudBackendProvider();
  if (!isOnlineBrowser() || detected.provider === 'indexeddb_local') {
    return { migratedCount: 0 };
  }

  let migratedCount = 0;

  // 1. Migrate Businesses & Branches first so business directories exist
  for (const biz of params.businesses || []) {
    if (!biz?.id || !biz?.name) continue;
    const bizBranches = (params.branches || []).filter(
      (b) => !b.businessId || b.businessId === biz.id
    );
    const fp = `biz:${biz.id}:${biz.name}:${bizBranches.length}:${biz.defaultBranchId || ''}`;
    if (sessionMigratedFingerprints.has(fp)) continue;
    const res = await syncBusinessAndBranchesToCloud({
      business: biz,
      branches: bizBranches,
    });
    if (res.syncedToCloud) {
      sessionMigratedFingerprints.add(fp);
      migratedCount += 1;
    }
  }

  // 2. Migrate Registered Users (Owners, Staff, Agents, Storefront Vendors)
  const usersByEmail = new Map<string, RegisteredAccountRecord>();
  for (const acc of params.registeredUsers || []) {
    const email = normalizeAuthEmail(acc?.email || '');
    if (!email) continue;
    usersByEmail.set(email, acc);
    const fp = `usr:${email}:${acc.updatedAt || ''}:${acc.businessId || ''}:${acc.passwordHash?.slice(0, 16) || ''}`;
    if (sessionMigratedFingerprints.has(fp)) continue;

    const matchedBiz =
      (params.businesses || []).find((b) => b.id === acc.businessId) ||
      params.businesses?.[0] ||
      null;

    if (acc.role === 'owner' && acc.passwordHash) {
      const bizBranches = matchedBiz
        ? (params.branches || []).filter((b) => !b.businessId || b.businessId === matchedBiz.id)
        : [];
      const res = await upsertCloudOwnerAccount({
        account: acc,
        business: matchedBiz,
        branches: bizBranches,
      });
      if (res.syncedToCloud) {
        sessionMigratedFingerprints.add(fp);
        migratedCount += 1;
      }
    } else {
      const res = await upsertCloudUserAccount({
        account: acc,
        business: matchedBiz,
      });
      if (res.syncedToCloud) {
        sessionMigratedFingerprints.add(fp);
        migratedCount += 1;
      }
    }
  }

  // 3. Migrate Staff / Cashiers (preserving hashes, deterministically hashing legacy PINs if present)
  for (const staff of params.staffMembers || []) {
    if (!staff?.id || !staff?.name) continue;
    const staffEmail = normalizeAuthEmail(staff.email);
    const matchingUser = staffEmail ? usersByEmail.get(staffEmail) : undefined;
    const biz =
      (params.businesses || []).find((b) => b.id === staff.businessId) ||
      params.businesses?.[0] ||
      null;
    const fp = `stf:${staff.id}:${staffEmail}:${staff.role}:${staff.status}:${staff.pinHash?.slice(0, 14) || ''}:${matchingUser?.passwordHash?.slice(0, 14) || ''}`;
    if (sessionMigratedFingerprints.has(fp)) continue;

    const pinHash =
      staff.pinHash ||
      (/^\d{4}$/.test(String(staff.pin || '').trim())
        ? await hashDeterministicPin(String(staff.pin).trim())
        : undefined);
    const overridePinHash =
      staff.overridePinHash ||
      (/^\d{4}$/.test(String(staff.overridePin || '').trim())
        ? await hashDeterministicPin(String(staff.overridePin).trim())
        : undefined);
    const passwordHash =
      matchingUser?.passwordHash ||
      (/^\d{4}$/.test(String(staff.pin || '').trim())
        ? await hashDeterministicAuthSecret(String(staff.pin).trim())
        : undefined);

    const res = await upsertStaffMemberToCloud({
      staff: { ...staff, pin: '', overridePin: undefined, pinHash, overridePinHash },
      passwordHash,
      pinHash,
      overridePinHash,
      business: biz,
      branches: params.branches || [],
    });
    if (res.syncedToCloud) {
      sessionMigratedFingerprints.add(fp);
      migratedCount += 1;
    }
  }

  // 4. Migrate Field Sales Agents
  for (const agent of params.salesAgents || []) {
    if (!agent?.id) continue;
    const agentEmail = normalizeAuthEmail(agent.email);
    const matchingUser = agentEmail ? usersByEmail.get(agentEmail) : undefined;
    const fp = `agt:${agent.id}:${agentEmail}:${agent.referralCode}:${matchingUser?.passwordHash?.slice(0, 14) || ''}`;
    if (sessionMigratedFingerprints.has(fp)) continue;
    const res = await upsertFieldAgentToCloud({
      agent,
      passwordHash: matchingUser?.passwordHash,
    });
    if (res.syncedToCloud) {
      sessionMigratedFingerprints.add(fp);
      migratedCount += 1;
    }
  }

  // 5. Migrate Custom / Updated Internal Team Members
  for (const admin of params.internalTeamMembers || []) {
    if (!admin?.email || !admin?.passwordHash) continue;
    const fp = `adm:${normalizeAuthEmail(admin.email)}:${admin.updatedAt}:${admin.status}`;
    if (sessionMigratedFingerprints.has(fp)) continue;
    const res = await upsertInternalAdminToCloud(admin);
    if (res.syncedToCloud) {
      sessionMigratedFingerprints.add(fp);
      migratedCount += 1;
    }
  }

  return { migratedCount };
}
