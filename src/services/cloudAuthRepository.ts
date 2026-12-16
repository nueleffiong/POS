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

async function fetchServerCloudJson<T>(
  path: string,
  options?: RequestInit
): Promise<{ ok: boolean; status: number; data: T | null }> {
  if (!isOnlineBrowser() || typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { ok: false, status: 0, data: null };
  }
  try {
    const res = await withCloudTimeout(
      fetch(path, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...((options?.headers as Record<string, string>) || {}),
        },
      })
    );
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function mapToSupabaseAppUserRole(role: string, isMaster?: boolean): string {
  const upper = String(role || '').trim().toUpperCase();
  if (isMaster || upper === 'MASTER_SUPER_ADMIN') return 'MASTER_SUPER_ADMIN';
  if (upper === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (upper === 'MANAGER' || upper === 'BRANCH_MANAGER') return 'BRANCH_MANAGER';
  if (upper === 'SALES_AGENT' || upper === 'FIELD_AGENT') return 'FIELD_AGENT';
  if (upper === 'PAYSYNCOS_INTERNAL_ADMIN') return 'SUPER_ADMIN';
  return upper || 'OWNER';
}

function mapSupabaseAppUserRoleToLocal(role: string): StaffRole | 'storefront_vendor' {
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

async function upsertSupabaseAppUser(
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
  const record: CloudAppUserDoc = {
    id: uuid,
    business_id: String(docData.business_id || deriveCanonicalBusinessIdFromEmail(normalizedEmail)),
    branch_id: String(docData.branch_id || 'main'),
    full_name: String(docData.full_name || normalizedEmail.split('@')[0]),
    email: normalizedEmail,
    phone: docData.phone || '',
    role: String(docData.role || 'OWNER'),
    password_hash: String(docData.password_hash || ''),
    pin_hash: docData.pin_hash ?? null,
    status: docData.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    created_at: docData.created_at || new Date().toISOString(),
  };

  await idbPutEntity(
    'app_users',
    record.id,
    record.business_id || 'global',
    record as unknown as Record<string, unknown>
  );

  if (!isOnlineBrowser()) return false;

  const serverRes = await fetchServerCloudJson<{ ok?: boolean; syncedToCloud?: boolean }>(
    '/api/cloud/auth/upsert-user',
    {
      method: 'POST',
      body: JSON.stringify({
        user: stripUndefined(record as unknown as Record<string, unknown>),
        business: businessPayload,
      }),
    }
  );
  if (serverRes.status !== 0 && serverRes.status !== 404) {
    return Boolean(serverRes.ok && serverRes.data?.ok);
  }

  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase || !detected.supabaseUrl || !detected.supabaseAnonKey) {
    return false;
  }
  try {
    const res = await withCloudTimeout(
      fetch(`${detected.supabaseUrl}/rest/v1/app_users`, {
        method: 'POST',
        headers: {
          apikey: detected.supabaseAnonKey,
          Authorization: `Bearer ${detected.supabaseAnonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(stripUndefined(record as unknown as Record<string, unknown>)),
      })
    );
    return res.ok;
  } catch {
    return false;
  }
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
 * Seeds `superadmin@mbiteos.com` into Supabase `app_users` & IndexedDB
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
    await fetchServerCloudJson('/api/cloud/auth/admins/seed', { method: 'POST' });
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
  const res = await fetchServerCloudJson<{
    ok?: boolean;
    notFoundInCloud?: boolean;
    error?: string;
    admin?: {
      id: string;
      full_name: string;
      email: string;
      role: string;
      status: string;
      created_at?: string;
    };
  }>('/api/cloud/auth/admin-login', {
    method: 'POST',
    body: JSON.stringify({ email: params.email, password: params.password }),
  });

  if (res.status === 0 || res.status === 404) {
    if (res.data?.notFoundInCloud) {
      return { ok: false, handled: false };
    }
    return { ok: false, handled: false };
  }

  if (!res.ok || !res.data?.ok || !res.data.admin) {
    return {
      ok: false,
      handled: true,
      error:
        res.data?.error ||
        'Incorrect Team HQ password. Check your password or use Forgot password? with Master Recovery.',
    };
  }

  const a = res.data.admin;
  const nowIso = new Date().toISOString();
  const isMaster = String(a.role || '').toUpperCase() === 'MASTER_SUPER_ADMIN';
  const member: InternalTeamMember = {
    id: a.id,
    fullName: a.full_name || 'MbiteOS HQ Admin',
    email: normalizeAuthEmail(a.email),
    role: mapCloudRoleToInternalRole(a.role),
    cloudRole: (a.role as InternalTeamMember['cloudRole']) || (isMaster ? 'MASTER_SUPER_ADMIN' : 'SUPER_ADMIN'),
    status: String(a.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
    isMaster,
    passwordHash: await hashDeterministicAuthSecret(params.password),
    mustChangePassword: false,
    createdAt: a.created_at || nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
  };
  return { ok: true, handled: true, member };
}

export async function fetchInternalAdminFromCloud(
  email: string
): Promise<InternalTeamMember | null> {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || !normalized.includes('@')) return null;

  const admins = await syncAllInternalAdminsFromCloud();
  const match = admins.find((a) => normalizeAuthEmail(a.email) === normalized);
  if (match) return match;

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
    const res = await fetchServerCloudJson<{
      ok?: boolean;
      admins?: Array<{
        id: string;
        full_name: string;
        email: string;
        role: string;
        status: string;
        created_at?: string;
      }>;
    }>('/api/cloud/auth/admins');
    if (res.ok && Array.isArray(res.data?.admins)) {
      const nowIso = new Date().toISOString();
      for (const a of res.data!.admins) {
        if (!a?.email) continue;
        const email = normalizeAuthEmail(a.email);
        const existingLocal = localByEmail.get(email);
        const isMaster = String(a.role || '').toUpperCase() === 'MASTER_SUPER_ADMIN';
        pulled.push({
          id: a.id,
          fullName: a.full_name || existingLocal?.fullName || 'MbiteOS HQ Admin',
          email,
          role: mapCloudRoleToInternalRole(a.role),
          cloudRole: (a.role as InternalTeamMember['cloudRole']) || (isMaster ? 'MASTER_SUPER_ADMIN' : 'SUPER_ADMIN'),
          status: String(a.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
          isMaster: isMaster || Boolean(existingLocal?.isMaster),
          passwordHash: existingLocal?.passwordHash || '',
          recoveryCodeHash: existingLocal?.recoveryCodeHash,
          mustChangePassword: Boolean(existingLocal?.mustChangePassword),
          createdAt: a.created_at || existingLocal?.createdAt || nowIso,
          updatedAt: existingLocal?.updatedAt || a.created_at || nowIso,
        });
      }
    }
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

  const appUserOk = await upsertSupabaseAppUser({
    id: adminKey,
    email: normalizeAuthEmail(member.email),
    full_name: member.fullName,
    business_id: 'hq',
    branch_id: 'hq',
    role: mapToSupabaseAppUserRole(cloudDoc.cloudRole, member.isMaster),
    password_hash: cloudDoc.passwordHash,
    status: cloudDoc.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    created_at: cloudDoc.createdAt,
  });

  return {
    ok: true,
    syncedToCloud: appUserOk,
  };
}

export async function syncBusinessAndBranchesToCloud(params: {
  business: BusinessEntity;
  branches: Branch[];
  ownerId?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string }> {
  const businessId = String(params.business.id || 'biz_default').trim();
  const storeCode = deriveBusinessStoreCode(params.business);
  const ownerEmail = normalizeAuthEmail(
    params.business.primaryEmail || `${sanitizeDocId(businessId, 60)}@mbiteos.local`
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
    })
  );

  await syncStoreDirectoryToCloud({
    business: { ...params.business, storeCode },
    branches: scopedBranches,
  });

  let syncedToCloud = false;
  if (isOnlineBrowser()) {
    const res = await fetchServerCloudJson<{ ok?: boolean }>('/api/cloud/sync/upsert', {
      method: 'POST',
      body: JSON.stringify({
        table: 'businesses',
        rows: [
          {
            id: businessId,
            name: String(params.business.name || 'My Store').slice(0, 160),
            owner_email: ownerEmail,
            currency: String(params.business.currencyCode || 'NGN').slice(0, 12),
            country: String(params.business.countryCode || 'NG').slice(0, 12),
            created_at: nowIso,
          },
        ],
      }),
    });
    syncedToCloud = Boolean(res.ok && res.data?.ok);
  }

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

  const appUserOk = await upsertSupabaseAppUser(
    {
      id: userKey,
      email: normalizedEmail,
      full_name: cloudDoc.fullName,
      phone: cloudDoc.phone,
      business_id: businessId,
      branch_id: cloudDoc.branchId,
      role: mapToSupabaseAppUserRole(cloudDoc.role),
      password_hash: cloudDoc.passwordHash,
      status: 'ACTIVE',
      created_at: cloudDoc.createdAt,
    },
    businessPayload
  );

  return {
    ok: true,
    syncedToCloud: appUserOk,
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

  await idbPutEntity(
    'field_agents',
    await buildFieldAgentEmailDocKey(resolvedEmail),
    'agents',
    agentDoc as unknown as Record<string, unknown>
  );

  const synced = await upsertSupabaseAppUser({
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

  const res = await fetchServerCloudJson<{ ok?: boolean; exists?: boolean }>(
    '/api/cloud/auth/check-exists',
    {
      method: 'POST',
      body: JSON.stringify({ email: normalized }),
    }
  );
  if (res.ok && res.data?.ok) {
    return Boolean(res.data.exists);
  }
  return false;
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
    businessId: params.business.id,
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

  return { ok: true, syncedToCloud: true, storeCode };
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

  const staffAppUserOk = await upsertSupabaseAppUser({
    id: staffEmailKey,
    email: normalizedEmail,
    full_name: params.staff.name,
    phone: params.staff.phone || '',
    business_id: businessId,
    branch_id: branchId,
    role: mapToSupabaseAppUserRole(params.staff.role),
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
    syncedToCloud: staffAppUserOk,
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
  const res = await fetchServerCloudJson<{ ok?: boolean }>('/api/cloud/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({
      email: normalized,
      newPasswordHash: params.newPasswordHash,
    }),
  });
  return Boolean(res.ok && res.data?.ok);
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
  if (params.businessId && isOnlineBrowser()) {
    const res = await fetchServerCloudJson<{
      ok?: boolean;
      business?: {
        id: string;
        name: string;
        owner_email?: string;
        currency?: string;
        country?: string;
      } | null;
    }>(`/api/cloud/auth/staff?businessId=${encodeURIComponent(params.businessId)}`);
    if (res.ok && res.data?.business) {
      const b = res.data.business;
      const dir: CloudStoreDirectoryDoc = {
        id: buildBizDirectoryDocKey(b.id),
        businessId: b.id,
        storeCode: deriveBusinessStoreCode({ id: b.id, name: b.name }),
        businessName: b.name,
        countryCode: b.country || 'NG',
        currencyCode: b.currency || 'NGN',
        defaultBranchId: 'main',
        branches: [],
        staffKeys: [],
        updatedAt: new Date().toISOString(),
      };
      await idbPutEntity('store_codes', dir.id, b.id, dir as unknown as Record<string, unknown>);
      return dir;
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
  let dir = await fetchStoreDirectoryFromCloud({ businessId });

  if (isOnlineBrowser() && businessId) {
    const res = await fetchServerCloudJson<{
      ok?: boolean;
      staff?: Array<{
        id: string;
        business_id: string;
        branch_id: string;
        full_name: string;
        email: string;
        phone: string;
        role: string;
        status: string;
      }>;
      business?: {
        id: string;
        name: string;
        currency?: string;
        country?: string;
      } | null;
    }>(`/api/cloud/auth/staff?businessId=${encodeURIComponent(businessId)}`);
    if (res.ok && Array.isArray(res.data?.staff)) {
      for (const s of res.data!.staff) {
        const localRole = mapSupabaseAppUserRoleToLocal(s.role);
        if (localRole === 'storefront_vendor') continue;
        mappedCloud.push({
          id: s.id,
          businessId: s.business_id,
          name: s.full_name,
          role: localRole,
          branchId: s.branch_id || 'main',
          phone: s.phone || '',
          email: normalizeAuthEmail(s.email),
          pin: '',
          status: String(s.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
          lastActive: 'Cloud synced',
        });
      }
      if (res.data?.business && !dir) {
        const b = res.data.business;
        dir = {
          id: buildBizDirectoryDocKey(b.id),
          businessId: b.id,
          storeCode: deriveBusinessStoreCode({ id: b.id, name: b.name }),
          businessName: b.name,
          countryCode: b.country || 'NG',
          currencyCode: b.currency || 'NGN',
          defaultBranchId: 'main',
          branches: [],
          staffKeys: [],
          updatedAt: new Date().toISOString(),
        };
      }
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

  let candidateOwner: CloudOwnerDoc | null = null;
  let candidateStaff: CloudStaffMemberDoc | null = null;
  let candidateAgent: CloudFieldAgentDoc | null = null;
  let candidateUser: CloudUserDoc | null = null;
  let candidateAppUser: CloudAppUserDoc | null = null;
  let storeDir: CloudStoreDirectoryDoc | null = null;

  // 1. Unified Online Cloud DB verification via RLS-safe server proxy (/api/cloud/auth/login)
  if (isOnlineBrowser()) {
    interface ServerAuthLoginResponse {
      ok?: boolean;
      errorCode?: AuthFailureCode;
      error?: string;
      user?: {
        id: string;
        business_id: string;
        branch_id: string;
        full_name: string;
        email: string;
        phone: string;
        role: string;
        status: 'ACTIVE' | 'SUSPENDED';
        created_at?: string;
        has_password?: boolean;
        has_pin?: boolean;
      };
      business?: {
        id: string;
        name: string;
        owner_email?: string;
        currency?: string;
        country?: string;
      } | null;
    }

    const res = await fetchServerCloudJson<ServerAuthLoginResponse>('/api/cloud/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: cleanId,
        password: cleanPassword,
        allowPinFallback,
      }),
    });

    if (res.ok && res.data?.ok && res.data.user) {
      const u = res.data.user;
      const b = res.data.business;
      const nowIso = new Date().toISOString();
      const resolvedRole = mapSupabaseAppUserRoleToLocal(u.role);
      const resolvedPortalKind: 'merchant' | 'agent' | 'storefront' =
        resolvedRole === 'sales_agent'
          ? 'agent'
          : resolvedRole === 'storefront_vendor'
          ? 'storefront'
          : 'merchant';
      const businessId = u.business_id || deriveCanonicalBusinessIdFromEmail(u.email);
      const branchId = u.branch_id || 'main';
      const resolvedEmail = normalizeAuthEmail(u.email || normalizedEmail);

      if (b && b.id) {
        storeDir = {
          id: buildBizDirectoryDocKey(b.id),
          businessId: b.id,
          storeCode: deriveBusinessStoreCode({ id: b.id, name: b.name }),
          businessName: b.name,
          countryCode: b.country || 'NG',
          currencyCode: b.currency || 'NGN',
          defaultBranchId: branchId || 'main',
          branches: [],
          staffKeys: [],
          updatedAt: nowIso,
        };
        await idbPutEntity('store_codes', storeDir.id, b.id, storeDir as unknown as Record<string, unknown>);
      } else if (businessId && businessId !== 'hq' && businessId !== 'agents') {
        storeDir = await fetchStoreDirectoryFromCloud({ businessId });
      }

      const isPurePin = /^\d{4}$/.test(cleanPassword.trim()) && allowPinFallback && Boolean(u.has_pin);
      const cachedPasswordHash = isPurePin ? '' : await hashDeterministicAuthSecret(cleanPassword);

      const appUserDoc: CloudAppUserDoc = {
        id: u.id,
        business_id: businessId,
        branch_id: branchId,
        full_name: u.full_name || resolvedEmail.split('@')[0],
        email: resolvedEmail,
        phone: u.phone || '',
        role: u.role,
        password_hash: cachedPasswordHash,
        pin_hash: isPurePin ? await hashDeterministicPin(cleanPassword.trim()) : null,
        status: u.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        created_at: u.created_at || nowIso,
      };
      await idbPutEntity(
        'app_users',
        appUserDoc.id,
        appUserDoc.business_id || 'global',
        appUserDoc as unknown as Record<string, unknown>
      );

      const account: RegisteredAccountRecord = {
        id: u.id,
        fullName: u.full_name || resolvedEmail.split('@')[0],
        email: resolvedEmail,
        phone: u.phone || '',
        role: resolvedRole,
        portalKind: resolvedPortalKind,
        passwordHash: cachedPasswordHash,
        emailVerified: true,
        authProvider: 'supabase',
        businessId,
        storeName:
          storeDir?.businessName ||
          (resolvedPortalKind === 'agent' ? 'MbiteOS Partner Network' : undefined),
        branchId,
        branchName:
          storeDir?.branches.find((br) => br.id === branchId)?.name ||
          (resolvedRole === 'sales_agent' ? 'Field Rep' : undefined),
        createdAt: u.created_at || nowIso,
        updatedAt: nowIso,
      };

      upsertRegisteredUser(account);

      const ownerDoc: CloudOwnerDoc | null =
        resolvedRole === 'owner'
          ? {
              owner_id: u.id,
              email: resolvedEmail,
              full_name: account.fullName,
              phone: account.phone,
              password_hash: cachedPasswordHash,
              business_id: businessId,
              branch_id: branchId,
              store_code: storeDir?.storeCode,
              store_name: storeDir?.businessName,
              role: 'OWNER',
              status: 'ACTIVE',
              created_at: account.createdAt,
              updated_at: nowIso,
            }
          : null;

      const staffDoc: CloudStaffMemberDoc | null =
        resolvedRole !== 'owner' &&
        resolvedRole !== 'sales_agent' &&
        resolvedRole !== 'storefront_vendor' &&
        resolvedRole !== 'paysyncos_internal_admin'
          ? {
              staff_id: u.id,
              business_id: businessId,
              branch_id: branchId,
              store_code: storeDir?.storeCode || deriveBusinessStoreCode({ id: businessId, name: businessId }),
              full_name: account.fullName,
              email: resolvedEmail,
              phone: account.phone,
              role: resolvedRole as StaffRole,
              password_hash: cachedPasswordHash,
              pin_hash: appUserDoc.pin_hash || '',
              status: 'ACTIVE',
              updated_at: nowIso,
            }
          : null;

      return {
        ok: true,
        account,
        staffDoc,
        ownerDoc,
        agentDoc: null,
        storeDirectory: storeDir,
      };
    }

    if (
      res.status !== 0 &&
      res.data &&
      (res.data.errorCode === 'INCORRECT_PASSWORD' ||
        res.data.errorCode === 'ACCOUNT_SUSPENDED' ||
        res.data.errorCode === 'INVALID_INPUT')
    ) {
      return {
        ok: false,
        errorCode: res.data.errorCode,
        error: res.data.error || 'Incorrect password. Please check your credentials and try again.',
        notFoundInCloud: false,
      };
    }
  }

  // 2. IndexedDB cache fallback across all local auth stores (offline or pre-sync on this device)
  const [cachedOwners, cachedStaff, cachedAgents, cachedUsers, cachedAppUsers] = await Promise.all([
    idbReadCollection<CloudOwnerDoc>('owners'),
    idbReadCollection<CloudStaffMemberDoc>('staff_members'),
    idbReadCollection<CloudFieldAgentDoc>('field_agents'),
    idbReadCollection<CloudUserDoc>('users'),
    idbReadCollection<CloudAppUserDoc>('app_users'),
  ]);
  const cleanPhone = normalizeAuthPhone(cleanId);
  const upperCode = cleanId.toUpperCase();
  candidateOwner =
    cachedOwners.find(
      (o) =>
        o &&
        (normalizeAuthEmail(o.email) === normalizedEmail ||
          (cleanPhone.length >= 6 && normalizeAuthPhone(o.phone) === cleanPhone))
    ) || null;
  candidateStaff =
    cachedStaff.find(
      (s) =>
        s &&
        (normalizeAuthEmail(s.email) === normalizedEmail ||
          (s.staff_id && s.staff_id.toLowerCase() === cleanId.toLowerCase()) ||
          (cleanPhone.length >= 6 && normalizeAuthPhone(s.phone) === cleanPhone))
    ) || null;
  candidateAgent =
    cachedAgents.find(
      (a) =>
        a &&
        (normalizeAuthEmail(a.email) === normalizedEmail ||
          String(a.referral_code || '').toUpperCase() === upperCode ||
          (cleanPhone.length >= 6 && normalizeAuthPhone(a.phone_number) === cleanPhone))
    ) || null;
  candidateUser =
    cachedUsers.find(
      (u) =>
        u &&
        (normalizeAuthEmail(u.email) === normalizedEmail ||
          (u.referralCode && u.referralCode.toUpperCase() === upperCode) ||
          (cleanPhone.length >= 6 && normalizeAuthPhone(u.phone) === cleanPhone))
    ) || null;
  candidateAppUser =
    cachedAppUsers.find(
      (u) =>
        u &&
        (normalizeAuthEmail(u.email) === normalizedEmail ||
          (u.id && u.id.toLowerCase() === cleanId.toLowerCase()) ||
          (cleanPhone.length >= 6 && u.phone && normalizeAuthPhone(u.phone) === cleanPhone))
    ) || null;

  if (!candidateOwner && !candidateStaff && !candidateAgent && !candidateUser && !candidateAppUser) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error: 'No account found with this email or credential. Double-check your email or create a new account.',
      notFoundInCloud: true,
    };
  }

  // Suspended check
  if (
    candidateStaff?.status === 'SUSPENDED' ||
    candidateOwner?.status === 'SUSPENDED' ||
    candidateAgent?.status === 'SUSPENDED' ||
    candidateUser?.status === 'SUSPENDED' ||
    candidateAppUser?.status === 'SUSPENDED'
  ) {
    return {
      ok: false,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'Account suspended. Contact your store owner or administrator.',
      notFoundInCloud: false,
    };
  }

  // Verify credentials across all matched records and auto-detect true role
  let verifiedSource: 'staff' | 'owner' | 'agent' | 'user' | 'app_user' | null = null;

  if (candidateStaff) {
    if (
      candidateStaff.password_hash &&
      (await verifyPasswordSalted(cleanPassword, candidateStaff.password_hash))
    ) {
      verifiedSource = 'staff';
    } else if (
      allowPinFallback &&
      candidateStaff.pin_hash &&
      /^\d{4}$/.test(cleanPassword.trim()) &&
      (await verifySaltedSecret(cleanPassword.trim(), candidateStaff.pin_hash))
    ) {
      verifiedSource = 'staff';
    }
  }

  if (!verifiedSource && candidateOwner?.password_hash) {
    if (await verifyPasswordSalted(cleanPassword, candidateOwner.password_hash)) {
      verifiedSource = 'owner';
    }
  }

  if (!verifiedSource && candidateAgent?.password_hash) {
    if (await verifyPasswordSalted(cleanPassword, candidateAgent.password_hash)) {
      verifiedSource = 'agent';
    }
  }

  if (!verifiedSource && candidateUser?.passwordHash) {
    if (await verifyPasswordSalted(cleanPassword, candidateUser.passwordHash)) {
      verifiedSource = 'user';
    }
  }

  if (!verifiedSource && candidateAppUser) {
    if (
      candidateAppUser.password_hash &&
      (await verifyPasswordSalted(cleanPassword, candidateAppUser.password_hash))
    ) {
      verifiedSource = 'app_user';
    } else if (
      allowPinFallback &&
      candidateAppUser.pin_hash &&
      /^\d{4}$/.test(cleanPassword.trim()) &&
      (await verifySaltedSecret(cleanPassword.trim(), candidateAppUser.pin_hash))
    ) {
      verifiedSource = 'app_user';
    }
  }

  if (!verifiedSource) {
    return {
      ok: false,
      errorCode: 'INCORRECT_PASSWORD',
      error: 'Incorrect password. Please check your credentials and try again.',
      notFoundInCloud: false,
    };
  }

  const businessId =
    (verifiedSource === 'staff' ? candidateStaff?.business_id : undefined) ||
    (verifiedSource === 'app_user' ? candidateAppUser?.business_id : undefined) ||
    candidateOwner?.business_id ||
    candidateStaff?.business_id ||
    candidateUser?.businessId ||
    candidateAppUser?.business_id;
  if (!storeDir && businessId && businessId !== 'hq') {
    storeDir = await fetchStoreDirectoryFromCloud({ businessId });
  }

  const nowIso = new Date().toISOString();
  const appUserMappedRole = candidateAppUser
    ? mapSupabaseAppUserRoleToLocal(candidateAppUser.role)
    : undefined;
  const resolvedRole: StaffRole | 'storefront_vendor' =
    verifiedSource === 'agent' || (verifiedSource === 'user' && candidateUser?.role === 'sales_agent')
      ? 'sales_agent'
      : verifiedSource === 'owner'
      ? 'owner'
      : verifiedSource === 'staff' && candidateStaff
      ? candidateStaff.role
      : verifiedSource === 'app_user' && appUserMappedRole
      ? appUserMappedRole
      : ((candidateUser?.role || candidateStaff?.role || appUserMappedRole || 'owner') as
          | StaffRole
          | 'storefront_vendor');

  const resolvedPortalKind: 'merchant' | 'agent' | 'storefront' =
    resolvedRole === 'sales_agent'
      ? 'agent'
      : candidateUser?.portalKind === 'storefront' || resolvedRole === 'storefront_vendor'
      ? 'storefront'
      : 'merchant';

  const account: RegisteredAccountRecord = {
    id:
      (verifiedSource === 'owner' && candidateOwner?.owner_id) ||
      (verifiedSource === 'staff' && candidateStaff?.staff_id) ||
      (verifiedSource === 'agent' && candidateAgent ? `agent-usr-${candidateAgent.agent_id}` : '') ||
      (verifiedSource === 'app_user' && candidateAppUser?.id) ||
      candidateUser?.userId ||
      candidateUser?.id ||
      candidateOwner?.owner_id ||
      candidateStaff?.staff_id ||
      candidateAppUser?.id ||
      `usr-${Date.now()}`,
    fullName:
      (verifiedSource === 'owner' && candidateOwner?.full_name) ||
      (verifiedSource === 'staff' && candidateStaff?.full_name) ||
      (verifiedSource === 'agent' && candidateAgent?.full_name) ||
      (verifiedSource === 'app_user' && candidateAppUser?.full_name) ||
      candidateUser?.fullName ||
      candidateOwner?.full_name ||
      candidateStaff?.full_name ||
      candidateAppUser?.full_name ||
      normalizedEmail.split('@')[0],
    email: normalizeAuthEmail(
      candidateOwner?.email ||
        candidateStaff?.email ||
        candidateAgent?.email ||
        candidateUser?.email ||
        candidateAppUser?.email ||
        normalizedEmail
    ),
    phone:
      candidateOwner?.phone ||
      candidateStaff?.phone ||
      candidateAgent?.phone_number ||
      candidateUser?.phone ||
      candidateAppUser?.phone ||
      '',
    role: resolvedRole,
    portalKind: resolvedPortalKind,
    passwordHash:
      candidateOwner?.password_hash ||
      candidateStaff?.password_hash ||
      candidateAgent?.password_hash ||
      candidateUser?.passwordHash ||
      candidateAppUser?.password_hash ||
      '',
    emailVerified: true,
    authProvider: 'local',
    businessId,
    storeName:
      storeDir?.businessName ||
      candidateOwner?.store_name ||
      candidateUser?.storeName ||
      (resolvedPortalKind === 'agent' ? 'MbiteOS Partner Network' : undefined),
    storeSlug: candidateUser?.storeSlug,
    branchId:
      (verifiedSource === 'staff' && candidateStaff?.branch_id) ||
      (verifiedSource === 'app_user' && candidateAppUser?.branch_id) ||
      candidateOwner?.branch_id ||
      candidateUser?.branchId ||
      candidateAppUser?.branch_id ||
      storeDir?.defaultBranchId ||
      'main',
    branchName:
      storeDir?.branches.find(
        (b) =>
          b.id ===
          (candidateStaff?.branch_id ||
            candidateOwner?.branch_id ||
            candidateUser?.branchId ||
            candidateAppUser?.branch_id)
      )?.name ||
      candidateUser?.branchName ||
      (candidateAgent ? `Field Rep (${candidateAgent.referral_code})` : undefined),
    agentId: candidateAgent?.agent_id || candidateUser?.agentId,
    referralCode: candidateAgent?.referral_code || candidateUser?.referralCode,
    createdAt: candidateOwner?.created_at || candidateUser?.createdAt || candidateAppUser?.created_at || nowIso,
    updatedAt: nowIso,
  };

  upsertRegisteredUser(account);

  return {
    ok: true,
    account,
    staffDoc: candidateStaff,
    ownerDoc: candidateOwner,
    agentDoc: candidateAgent,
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
    interface ServerPinLoginResponse {
      ok?: boolean;
      errorCode?: AuthFailureCode;
      error?: string;
      staff?: {
        id: string;
        business_id: string;
        branch_id: string;
        full_name: string;
        email: string;
        phone: string;
        role: string;
        status: 'ACTIVE' | 'SUSPENDED';
      };
      business?: {
        id: string;
        name: string;
        currency?: string;
        country?: string;
      } | null;
    }

    const res = await fetchServerCloudJson<ServerPinLoginResponse>('/api/cloud/auth/pin-login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: cleanId,
        pin: cleanPin,
        branchId: params.branchId,
      }),
    });

    if (res.ok && res.data?.ok && res.data.staff) {
      const s = res.data.staff;
      const b = res.data.business;
      const localRole = mapSupabaseAppUserRoleToLocal(s.role);
      const staffRole: StaffRole =
        localRole === 'storefront_vendor' ? 'cashier' : (localRole as StaffRole);
      const pinHash = await hashDeterministicPin(cleanPin);

      if (b && b.id) {
        storeDir = {
          id: buildBizDirectoryDocKey(b.id),
          businessId: b.id,
          storeCode: deriveBusinessStoreCode({ id: b.id, name: b.name }),
          businessName: b.name,
          countryCode: b.country || 'NG',
          currencyCode: b.currency || 'NGN',
          defaultBranchId: s.branch_id || 'main',
          branches: [],
          staffKeys: [],
          updatedAt: new Date().toISOString(),
        };
        await idbPutEntity('store_codes', storeDir.id, b.id, storeDir as unknown as Record<string, unknown>);
      }

      const staffEmailKey = await buildStaffEmailDocKey(normalizeAuthEmail(s.email) || s.id);
      const cachedStaffDoc: CloudStaffMemberDoc = {
        staff_id: s.id,
        business_id: s.business_id,
        branch_id: s.branch_id || 'main',
        store_code: storeDir?.storeCode || cleanStoreCode || '',
        full_name: s.full_name,
        email: normalizeAuthEmail(s.email),
        phone: s.phone || '',
        role: staffRole,
        password_hash: '',
        pin_hash: pinHash,
        status: s.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        updated_at: new Date().toISOString(),
      };
      await idbPutEntity(
        'staff_members',
        staffEmailKey,
        s.business_id,
        cachedStaffDoc as unknown as Record<string, unknown>
      );

      return {
        ok: true,
        staff: {
          id: s.id,
          businessId: s.business_id,
          name: s.full_name,
          role: staffRole,
          branchId: s.branch_id || 'main',
          phone: s.phone || '',
          email: normalizeAuthEmail(s.email),
          pin: '',
          pinHash,
          status: s.status === 'SUSPENDED' ? 'suspended' : 'active',
          lastActive: 'Active now',
        },
        storeDirectory: storeDir,
      };
    }

    if (
      res.status !== 0 &&
      res.data &&
      (res.data.errorCode === 'INCORRECT_PASSWORD' ||
        res.data.errorCode === 'ACCOUNT_SUSPENDED' ||
        res.data.errorCode === 'WRONG_BRANCH' ||
        res.data.errorCode === 'INVALID_INPUT')
    ) {
      return {
        ok: false,
        errorCode: res.data.errorCode,
        error: res.data.error || 'Incorrect 4-digit Terminal PIN.',
        notFoundInCloud: false,
      };
    }
  }

  // Fallback to IndexedDB cache (`staff_members` + `app_users`)
  const [cachedStaff, cachedAppUsers] = await Promise.all([
    idbReadCollection<CloudStaffMemberDoc>('staff_members'),
    idbReadCollection<CloudAppUserDoc>('app_users'),
  ]);
  const candidates: CloudStaffMemberDoc[] = cachedStaff.filter((d) => Boolean(d && d.staff_id));
  for (const u of cachedAppUsers) {
    if (!u || !u.id || !u.pin_hash) continue;
    const localRole = mapSupabaseAppUserRoleToLocal(u.role);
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
