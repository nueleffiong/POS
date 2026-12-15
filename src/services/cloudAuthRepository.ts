import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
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
  email: string;
  full_name: string;
  phone?: string;
  business_id?: string;
  branch_id?: string;
  store_code?: string;
  store_name?: string;
  role: string;
  password_hash: string;
  pin_hash?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  updated_at: string;
}

const CLOUD_REQUEST_TIMEOUT_MS = 4500;
const HQ_ROSTER_DOC_ID = 'hq';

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
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:admin:${normalized}`);
  return `adm_${hex.slice(0, 28)}`;
}

export async function buildOwnerDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:owner:${normalized}`);
  return `own_${hex.slice(0, 28)}`;
}

export async function buildUserDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:user:${normalized}`);
  return `usr_${hex.slice(0, 28)}`;
}

export async function buildStaffEmailDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:staff:${normalized}`);
  return `stf_${hex.slice(0, 28)}`;
}

export function buildStaffIdDocKey(staffId: string): string {
  return `stfid_${sanitizeDocId(staffId, 110)}`;
}

export async function buildFieldAgentEmailDocKey(email: string): Promise<string> {
  const normalized = normalizeAuthEmail(email);
  const hex = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:agent:${normalized}`);
  return `agt_${hex.slice(0, 28)}`;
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

async function cloudGetDoc<T>(collectionName: string, docId: string): Promise<T | null> {
  if (!isOnlineBrowser()) return null;
  const detected = detectCloudBackendProvider();

  if (detected.hasSupabase && detected.supabaseUrl && detected.supabaseAnonKey) {
    try {
      const idColumn =
        collectionName === 'staff_members'
          ? 'staff_id'
          : collectionName === 'owners'
          ? 'owner_id'
          : collectionName === 'field_agents'
          ? 'agent_id'
          : 'id';
      const url = `${detected.supabaseUrl}/rest/v1/${collectionName}?${idColumn}=eq.${encodeURIComponent(docId)}&limit=1`;
      const res = await withCloudTimeout(
        fetch(url, {
          headers: {
            apikey: detected.supabaseAnonKey,
            Authorization: `Bearer ${detected.supabaseAnonKey}`,
          },
        })
      );
      if (res.ok) {
        const rows = (await res.json()) as T[];
        if (Array.isArray(rows) && rows.length > 0) return rows[0];
      }
    } catch {
      // Fall through to Firebase Firestore if Dual Cloud is active
    }
  }

  if (detected.hasFirebase) {
    try {
      const snap = await withCloudTimeout(getDoc(doc(db, collectionName, docId)));
      return snap.exists() ? (snap.data() as T) : null;
    } catch {
      return null;
    }
  }

  return null;
}

async function cloudQuerySupabaseByField<T>(
  collectionName: string,
  field: string,
  value: string
): Promise<T[]> {
  if (!isOnlineBrowser()) return [];
  const detected = detectCloudBackendProvider();
  if (!detected.hasSupabase || !detected.supabaseUrl || !detected.supabaseAnonKey) {
    return [];
  }
  try {
    const url = `${detected.supabaseUrl}/rest/v1/${collectionName}?${encodeURIComponent(field)}=eq.${encodeURIComponent(value)}&limit=100`;
    const res = await withCloudTimeout(
      fetch(url, {
        headers: {
          apikey: detected.supabaseAnonKey,
          Authorization: `Bearer ${detected.supabaseAnonKey}`,
        },
      })
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as T[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function cloudUpsertDoc(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  if (!isOnlineBrowser()) {
    return { ok: false, error: 'offline' };
  }
  const detected = detectCloudBackendProvider();
  const cleanPayload = stripUndefined(payload);

  let supaOk = false;
  let supaError: string | undefined;
  let fbOk = false;
  let fbError: string | undefined;

  if (detected.hasSupabase && detected.supabaseUrl && detected.supabaseAnonKey) {
    try {
      const res = await withCloudTimeout(
        fetch(`${detected.supabaseUrl}/rest/v1/${collectionName}`, {
          method: 'POST',
          headers: {
            apikey: detected.supabaseAnonKey,
            Authorization: `Bearer ${detected.supabaseAnonKey}`,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates',
          },
          body: JSON.stringify(cleanPayload),
        })
      );
      if (res.ok) {
        supaOk = true;
      } else {
        supaError = `Supabase HTTP ${res.status}`;
      }
    } catch (err) {
      supaError = err instanceof Error ? err.message : 'Supabase write failed';
    }
  }

  if (detected.hasFirebase && collectionName !== 'app_users') {
    try {
      await withCloudTimeout(setDoc(doc(db, collectionName, docId), cleanPayload, { merge: true }));
      fbOk = true;
    } catch (err) {
      fbError = err instanceof Error ? err.message : 'Firestore write failed';
    }
  }

  if (supaOk || fbOk) {
    return { ok: true };
  }

  if (!detected.hasSupabase && !detected.hasFirebase) {
    return { ok: false, error: 'local_cache_only' };
  }

  return { ok: false, error: fbError || supaError || 'Cloud write failed' };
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

async function upsertSupabaseAppUser(docData: CloudAppUserDoc): Promise<boolean> {
  const normalizedEmail = normalizeAuthEmail(docData.email);
  if (!normalizedEmail) return false;
  const record: CloudAppUserDoc = {
    ...docData,
    email: normalizedEmail,
  };
  await idbPutEntity(
    'app_users',
    record.id,
    record.business_id || 'global',
    record as unknown as Record<string, unknown>
  );
  if (!isOnlineBrowser()) return false;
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

async function registerAdminKeyInCloudRoster(adminKey: string): Promise<void> {
  const existingRoster = await cloudGetDoc<{ id: string; adminKeys: string[]; updatedAt: string }>(
    'internal_admin_roster',
    HQ_ROSTER_DOC_ID
  );
  const existingKeys = Array.isArray(existingRoster?.adminKeys) ? existingRoster.adminKeys : [];
  if (existingKeys.includes(adminKey)) return;
  const nextKeys = [adminKey, ...existingKeys].slice(0, 100);
  const nowIso = new Date().toISOString();
  const payload = {
    id: HQ_ROSTER_DOC_ID,
    adminKeys: nextKeys,
    updatedAt: nowIso,
  };
  await idbPutEntity('internal_admins', '_roster_hq', 'hq', payload);
  await cloudUpsertDoc('internal_admin_roster', HQ_ROSTER_DOC_ID, payload);
}

/**
 * Seeds `superadmin@mbiteos.com` (and legacy bootstrap records) into Cloud DB & IndexedDB
 * cleanly without overwriting an updated Master password already stored in the cloud.
 */
export async function seedMasterSuperAdminInCloud(): Promise<InternalTeamMember[]> {
  const master = buildMasterSuperAdminRecord();
  const masterKey = await buildAdminDocKey(master.email);
  const existingCloud = await cloudGetDoc<CloudInternalAdminDoc>('internal_admins', masterKey);
  const masterDoc = toCloudInternalAdminDoc(masterKey, master);

  if (!existingCloud) {
    await idbPutEntity(
      'internal_admins',
      masterKey,
      'hq',
      masterDoc as unknown as Record<string, unknown>
    );
    await cloudUpsertDoc(
      'internal_admins',
      masterKey,
      masterDoc as unknown as Record<string, unknown>
    );
    await registerAdminKeyInCloudRoster(masterKey);
  } else {
    await idbPutEntity(
      'internal_admins',
      masterKey,
      'hq',
      existingCloud as unknown as Record<string, unknown>
    );
    await registerAdminKeyInCloudRoster(masterKey);
  }

  const effectiveMaster = existingCloud || masterDoc;
  await upsertSupabaseAppUser({
    id: masterKey,
    email: normalizeAuthEmail(effectiveMaster.email),
    full_name: effectiveMaster.fullName,
    business_id: 'hq',
    branch_id: 'hq',
    role: 'MASTER_SUPER_ADMIN',
    password_hash: effectiveMaster.passwordHash,
    status: effectiveMaster.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
    updated_at: effectiveMaster.updatedAt || new Date().toISOString(),
  });

  return syncAllInternalAdminsFromCloud();
}

export async function fetchInternalAdminFromCloud(
  email: string
): Promise<InternalTeamMember | null> {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || !normalized.includes('@')) return null;

  const adminKey = await buildAdminDocKey(normalized);

  // 1. Try Cloud DB first (Supabase or Firestore)
  const cloudDoc = await cloudGetDoc<CloudInternalAdminDoc>('internal_admins', adminKey);
  if (cloudDoc) {
    await idbPutEntity(
      'internal_admins',
      adminKey,
      'hq',
      cloudDoc as unknown as Record<string, unknown>
    );
    return toInternalTeamMember(cloudDoc);
  }

  if (isOnlineBrowser()) {
    const [supaRows, appUserRows] = await Promise.all([
      cloudQuerySupabaseByField<CloudInternalAdminDoc>('internal_admins', 'email', normalized),
      cloudQuerySupabaseByField<CloudAppUserDoc>('app_users', 'email', normalized),
    ]);
    if (supaRows.length > 0) {
      await idbPutEntity(
        'internal_admins',
        adminKey,
        'hq',
        supaRows[0] as unknown as Record<string, unknown>
      );
      return toInternalTeamMember(supaRows[0]);
    }
    const adminAppUser = appUserRows.find((u) => {
      const roleUpper = String(u.role || '').trim().toUpperCase();
      return (
        roleUpper === 'MASTER_SUPER_ADMIN' ||
        roleUpper === 'SUPER_ADMIN' ||
        roleUpper === 'PAYSYNCOS_INTERNAL_ADMIN'
      );
    });
    if (adminAppUser && adminAppUser.password_hash) {
      const isMaster = String(adminAppUser.role || '').trim().toUpperCase() === 'MASTER_SUPER_ADMIN';
      const mappedDoc: CloudInternalAdminDoc = {
        id: adminKey,
        email: normalized,
        fullName: adminAppUser.full_name || 'MbiteOS HQ Admin',
        role: 'super_admin',
        cloudRole: isMaster ? 'MASTER_SUPER_ADMIN' : 'SUPER_ADMIN',
        status: adminAppUser.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
        passwordHash: adminAppUser.password_hash,
        isMaster,
        mustChangePassword: false,
        createdAt: adminAppUser.updated_at || new Date().toISOString(),
        updatedAt: adminAppUser.updated_at || new Date().toISOString(),
      };
      await idbPutEntity(
        'internal_admins',
        adminKey,
        'hq',
        mappedDoc as unknown as Record<string, unknown>
      );
      return toInternalTeamMember(mappedDoc);
    }
  }

  // 2. Fallback to IndexedDB vault when offline or unseeded remotely
  const cached = await idbReadCollection<CloudInternalAdminDoc>('internal_admins', 'hq');
  const cachedMatch = cached.find(
    (c) => c && typeof c.email === 'string' && normalizeAuthEmail(c.email) === normalized
  );
  return cachedMatch ? toInternalTeamMember(cachedMatch) : null;
}

export async function syncAllInternalAdminsFromCloud(): Promise<InternalTeamMember[]> {
  const localRoster = loadInternalTeamMembers();
  const pulled: InternalTeamMember[] = [];

  if (isOnlineBrowser()) {
    const detected = detectCloudBackendProvider();
    if (detected.hasSupabase && detected.supabaseUrl && detected.supabaseAnonKey) {
      try {
        const res = await withCloudTimeout(
          fetch(`${detected.supabaseUrl}/rest/v1/internal_admins?limit=100`, {
            headers: {
              apikey: detected.supabaseAnonKey,
              Authorization: `Bearer ${detected.supabaseAnonKey}`,
            },
          })
        );
        if (res.ok) {
          const rows = (await res.json()) as CloudInternalAdminDoc[];
          for (const row of rows || []) {
            if (row?.email) {
              const key = await buildAdminDocKey(row.email);
              await idbPutEntity('internal_admins', key, 'hq', row as unknown as Record<string, unknown>);
              pulled.push(toInternalTeamMember(row));
            }
          }
        }
      } catch {
        // Fall through to Firestore / IndexedDB cleanly
      }
    }
    if (detected.hasFirebase) {
      const rosterDoc = await cloudGetDoc<{ id: string; adminKeys: string[] }>(
        'internal_admin_roster',
        HQ_ROSTER_DOC_ID
      );
      const keys = Array.isArray(rosterDoc?.adminKeys) ? rosterDoc.adminKeys : [];
      if (keys.length > 0) {
        const docs = await Promise.all(
          keys.map((k) => cloudGetDoc<CloudInternalAdminDoc>('internal_admins', k))
        );
        for (let i = 0; i < docs.length; i++) {
          const d = docs[i];
          if (d && d.email) {
            await idbPutEntity('internal_admins', keys[i], 'hq', d as unknown as Record<string, unknown>);
            pulled.push(toInternalTeamMember(d));
          }
        }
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
      byEmail.set(email, m);
    }
  }
  for (const m of pulled) {
    const email = normalizeAuthEmail(m.email);
    const prev = byEmail.get(email);
    if (!prev || new Date(m.updatedAt).getTime() >= new Date(prev.updatedAt).getTime()) {
      byEmail.set(email, m);
    }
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

  const writeRes = await cloudUpsertDoc(
    'internal_admins',
    adminKey,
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
    updated_at: cloudDoc.updatedAt,
  });
  if (writeRes.ok) {
    await registerAdminKeyInCloudRoster(adminKey);
  }

  return {
    ok: true,
    syncedToCloud: writeRes.ok || appUserOk,
    error: writeRes.error,
  };
}

export async function syncBusinessAndBranchesToCloud(params: {
  business: BusinessEntity;
  branches: Branch[];
  ownerId?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string }> {
  const businessId = sanitizeDocId(params.business.id, 120);
  const storeCode = deriveBusinessStoreCode(params.business);
  const ownerUid = sanitizeDocId(auth.currentUser?.uid || params.ownerId || businessId, 120);
  const nowIso = new Date().toISOString();

  const businessPayload = {
    id: businessId,
    ownerUid,
    name: String(params.business.name || 'My Store').slice(0, 160),
    storeCode: storeCode.slice(0, 64),
    domain: String(params.business.domain || 'store.mbiteos.com').slice(0, 160),
    businessType: String(params.business.businessType || 'supermarket').slice(0, 64),
    countryCode: String(params.business.countryCode || 'US').slice(0, 8),
    currencyCode: String(params.business.currencyCode || 'USD').slice(0, 8),
    defaultBranchId: sanitizeDocId(
      params.business.defaultBranchId || params.branches[0]?.id || 'main',
      120
    ),
    updatedAt: nowIso,
  };

  await idbPutEntity('businesses', businessId, businessId, params.business as unknown as Record<string, unknown>);
  // Persist parent business document before child branches so Firestore exists() Master Gate passes
  const bizRes = await cloudUpsertDoc('businesses', businessId, businessPayload);

  const scopedBranches = params.branches.filter(
    (b) => !b.businessId || b.businessId === params.business.id
  );
  const branchResults = await Promise.all(
    scopedBranches.slice(0, 30).map(async (b) => {
      const branchId = sanitizeDocId(b.id, 120);
      await idbPutEntity('branches', branchId, businessId, b as unknown as Record<string, unknown>);
      const branchPayload = {
        id: branchId,
        businessId,
        ownerUid,
        name: String(b.name || 'Main Branch').slice(0, 140),
        code: String(b.code || 'HQ-01').slice(0, 32),
        address: String(b.address || '').slice(0, 240),
        isActive: b.isActive !== false,
        updatedAt: nowIso,
      };
      return cloudUpsertDoc('branches', branchId, branchPayload);
    })
  );

  const dirRes = await syncStoreDirectoryToCloud({
    business: { ...params.business, storeCode },
    branches: scopedBranches,
  });

  return {
    ok: true,
    syncedToCloud: bizRes.ok || branchResults.some((r) => r.ok) || dirRes.syncedToCloud,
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

  const cloudDoc: CloudUserDoc = {
    id: userKey,
    userId: sanitizeDocId(params.account.id, 120),
    email: normalizedEmail,
    fullName: params.account.fullName || normalizedEmail.split('@')[0],
    phone: params.account.phone || '',
    role: params.account.role,
    portalKind: params.account.portalKind,
    passwordHash: params.account.passwordHash || '',
    businessId: params.account.businessId || params.business?.id,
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

  const writeRes = await cloudUpsertDoc(
    'users',
    userKey,
    cloudDoc as unknown as Record<string, unknown>
  );
  const appUserOk = await upsertSupabaseAppUser({
    id: userKey,
    email: normalizedEmail,
    full_name: cloudDoc.fullName,
    phone: cloudDoc.phone,
    business_id: cloudDoc.businessId,
    branch_id: cloudDoc.branchId,
    store_code: cloudDoc.storeCode,
    store_name: cloudDoc.storeName,
    role: mapToSupabaseAppUserRole(cloudDoc.role),
    password_hash: cloudDoc.passwordHash,
    status: 'ACTIVE',
    updated_at: nowIso,
  });

  return {
    ok: true,
    syncedToCloud: writeRes.ok || appUserOk,
    error: writeRes.error,
  };
}

export async function upsertCloudOwnerAccount(params: {
  account: RegisteredAccountRecord;
  business?: BusinessEntity | null;
  branches?: Branch[];
  countryCode?: string;
}): Promise<{ ok: boolean; syncedToCloud: boolean; businessId: string; branchId: string; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.account.email);
  const ownerId = sanitizeDocId(params.account.id, 120);
  const businessId = sanitizeDocId(
    params.business?.id || params.account.businessId || `biz_${ownerId}`,
    120
  );
  const branchId = sanitizeDocId(
    params.account.branchId || params.business?.defaultBranchId || params.branches?.[0]?.id || 'main',
    120
  );
  if (!normalizedEmail) {
    return { ok: false, syncedToCloud: false, businessId, branchId, error: 'Missing email' };
  }

  const ownerKey = await buildOwnerDocKey(normalizedEmail);
  const storeCode = params.business
    ? deriveBusinessStoreCode(params.business)
    : deriveBusinessStoreCode({ id: businessId, name: params.account.storeName || params.account.fullName });
  const nowIso = new Date().toISOString();

  let resolvedHash = params.account.passwordHash || '';
  if (!resolvedHash) {
    const existingOwner = await cloudGetDoc<CloudOwnerDoc>('owners', ownerKey);
    resolvedHash = existingOwner?.password_hash || '';
  }

  let ownerWriteOk = false;
  let lastError: string | undefined;

  if (resolvedHash) {
    const ownerDoc: CloudOwnerDoc = {
      owner_id: ownerId,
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
    const ownerRes = await cloudUpsertDoc('owners', ownerKey, ownerDoc as unknown as Record<string, unknown>);
    ownerWriteOk = ownerRes.ok;
    if (!ownerRes.ok && ownerRes.error) lastError = ownerRes.error;
  }

  const userRes = await upsertCloudUserAccount({
    account: {
      ...params.account,
      email: normalizedEmail,
      passwordHash: resolvedHash || params.account.passwordHash,
      businessId,
      branchId,
    },
    business: params.business,
  });

  let bizSyncOk = false;
  if (params.business) {
    const bizRes = await syncBusinessAndBranchesToCloud({
      business: params.business,
      branches: params.branches || [],
      ownerId,
    });
    bizSyncOk = bizRes.syncedToCloud;
  }

  return {
    ok: true,
    syncedToCloud: ownerWriteOk || userRes.syncedToCloud || bizSyncOk,
    businessId,
    branchId,
    error: lastError || userRes.error,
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
  let resolvedHash = params.passwordHash || '';
  if (!resolvedHash && normalizedEmail) {
    const existingByEmail = await cloudGetDoc<CloudFieldAgentDoc>(
      'field_agents',
      await buildFieldAgentEmailDocKey(normalizedEmail)
    );
    const existingUser = existingByEmail
      ? null
      : await cloudGetDoc<CloudUserDoc>('users', await buildUserDocKey(normalizedEmail));
    resolvedHash = existingByEmail?.password_hash || existingUser?.passwordHash || '';
  }

  const agentDoc: CloudFieldAgentDoc = {
    agent_id: agentId,
    email: normalizedEmail || `${agentId}@agent.mbiteos.local`,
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

  const keysToWrite: string[] = [buildFieldAgentIdDocKey(agentId)];
  if (normalizedEmail) {
    keysToWrite.unshift(await buildFieldAgentEmailDocKey(normalizedEmail));
  }
  if (cleanCode) {
    keysToWrite.push(await buildFieldAgentCodeDocKey(cleanCode));
  }

  let anySynced = false;
  let lastError: string | undefined;
  for (const key of keysToWrite) {
    await idbPutEntity('field_agents', key, 'agents', agentDoc as unknown as Record<string, unknown>);
    const res = await cloudUpsertDoc('field_agents', key, agentDoc as unknown as Record<string, unknown>);
    if (res.ok) anySynced = true;
    else if (res.error) lastError = res.error;
  }

  if (normalizedEmail) {
    const userRes = await upsertCloudUserAccount({
      account: {
        id: `agent-usr-${params.agent.id}`,
        fullName: agentDoc.full_name,
        email: normalizedEmail,
        phone: agentDoc.phone_number,
        role: 'sales_agent',
        portalKind: 'agent',
        passwordHash: resolvedHash,
        emailVerified: true,
        authProvider: 'local',
        agentId: params.agent.id,
        referralCode: agentDoc.referral_code,
        storeName: 'MbiteOS Partner Network',
        branchName: `Field Rep (${agentDoc.referral_code})`,
        createdAt: agentDoc.created_at || nowIso,
        updatedAt: nowIso,
      },
    });
    if (userRes.syncedToCloud) anySynced = true;
  }

  return { ok: true, syncedToCloud: anySynced, error: lastError };
}

export async function checkCloudAccountExists(email: string): Promise<boolean> {
  const normalized = normalizeAuthEmail(email);
  if (!normalized || !normalized.includes('@') || !isOnlineBrowser()) return false;
  const [ownerKey, userKey, staffKey, agentKey] = await Promise.all([
    buildOwnerDocKey(normalized),
    buildUserDocKey(normalized),
    buildStaffEmailDocKey(normalized),
    buildFieldAgentEmailDocKey(normalized),
  ]);
  const [ownerDoc, userDoc, staffDoc, agentDoc, appUserRows] = await Promise.all([
    cloudGetDoc<CloudOwnerDoc>('owners', ownerKey),
    cloudGetDoc<CloudUserDoc>('users', userKey),
    cloudGetDoc<CloudStaffMemberDoc>('staff_members', staffKey),
    cloudGetDoc<CloudFieldAgentDoc>('field_agents', agentKey),
    cloudQuerySupabaseByField<CloudAppUserDoc>('app_users', 'email', normalized),
  ]);
  return Boolean(ownerDoc || userDoc || staffDoc || agentDoc || appUserRows.length > 0);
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

  const existingSc =
    (await cloudGetDoc<CloudStoreDirectoryDoc>('store_codes', bizKey)) ||
    (await cloudGetDoc<CloudStoreDirectoryDoc>('store_codes', scKey));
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

  const [r1, r2] = await Promise.all([
    cloudUpsertDoc('store_codes', scKey, scPayload as unknown as Record<string, unknown>),
    cloudUpsertDoc('store_codes', bizKey, bizPayload as unknown as Record<string, unknown>),
  ]);

  return { ok: true, syncedToCloud: r1.ok || r2.ok, storeCode };
}

export async function upsertStaffMemberToCloud(params: {
  staff: StaffMember;
  passwordHash?: string;
  pinHash?: string;
  overridePinHash?: string;
  business?: BusinessEntity | null;
  branches?: Branch[];
}): Promise<{ ok: boolean; syncedToCloud: boolean; storeCode: string; error?: string }> {
  const businessId = sanitizeDocId(params.staff.businessId || params.business?.id || 'default', 120);
  const branchId = sanitizeDocId(params.staff.branchId || params.business?.defaultBranchId || 'main', 120);
  const storeCode = params.business
    ? deriveBusinessStoreCode(params.business)
    : normalizeStoreCode(params.staff.businessId || 'MB-STORE');
  const normalizedEmail = normalizeAuthEmail(params.staff.email);
  const nowIso = new Date().toISOString();

  let existingCloudStaff: CloudStaffMemberDoc | null = null;
  if (!params.passwordHash || !params.pinHash) {
    if (normalizedEmail) {
      existingCloudStaff = await cloudGetDoc<CloudStaffMemberDoc>(
        'staff_members',
        await buildStaffEmailDocKey(normalizedEmail)
      );
    }
    if (!existingCloudStaff) {
      existingCloudStaff = await cloudGetDoc<CloudStaffMemberDoc>(
        'staff_members',
        buildStaffIdDocKey(params.staff.id)
      );
    }
    if (!existingCloudStaff) {
      const cached = await idbReadCollection<CloudStaffMemberDoc>('staff_members', businessId);
      existingCloudStaff =
        cached.find(
          (c) =>
            c &&
            (c.staff_id === params.staff.id ||
              (normalizedEmail && normalizeAuthEmail(c.email) === normalizedEmail))
        ) || null;
    }
  }

  const resolvedPasswordHash =
    params.passwordHash || existingCloudStaff?.password_hash || '';
  const resolvedPinHash =
    params.pinHash || params.staff.pinHash || existingCloudStaff?.pin_hash || '';
  const resolvedOverridePinHash =
    params.overridePinHash ||
    params.staff.overridePinHash ||
    existingCloudStaff?.override_pin_hash ||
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

  const keysToWrite: string[] = [buildStaffIdDocKey(params.staff.id)];
  if (normalizedEmail) {
    keysToWrite.unshift(await buildStaffEmailDocKey(normalizedEmail));
  }

  let anyCloudSynced = false;
  let lastError: string | undefined;

  for (const key of keysToWrite) {
    await idbPutEntity(
      'staff_members',
      key,
      businessId,
      staffDoc as unknown as Record<string, unknown>
    );
    const res = await cloudUpsertDoc(
      'staff_members',
      key,
      staffDoc as unknown as Record<string, unknown>
    );
    if (res.ok) anyCloudSynced = true;
    else if (res.error) lastError = res.error;
  }

  if (normalizedEmail) {
    let resolvedUserHash = staffDoc.password_hash || staffDoc.pin_hash || '';
    if (!resolvedUserHash) {
      const existingUser = await cloudGetDoc<CloudUserDoc>(
        'users',
        await buildUserDocKey(normalizedEmail)
      );
      resolvedUserHash = existingUser?.passwordHash || '';
    }
    const userWrite = await upsertCloudUserAccount({
      account: {
        id: params.staff.id,
        fullName: params.staff.name,
        email: normalizedEmail,
        phone: params.staff.phone || '',
        role: params.staff.role,
        portalKind: 'merchant',
        passwordHash: resolvedUserHash,
        emailVerified: true,
        authProvider: 'local',
        businessId,
        storeName: params.business?.name,
        branchId,
        branchName: params.branches?.find((b) => b.id === branchId)?.name,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      business: params.business,
    });
    const staffAppUserOk = await upsertSupabaseAppUser({
      id: await buildStaffEmailDocKey(normalizedEmail),
      email: normalizedEmail,
      full_name: params.staff.name,
      phone: params.staff.phone || '',
      business_id: businessId,
      branch_id: branchId,
      store_code: storeCode,
      store_name: params.business?.name,
      role: mapToSupabaseAppUserRole(params.staff.role),
      password_hash: staffDoc.password_hash || resolvedUserHash,
      pin_hash: staffDoc.pin_hash || undefined,
      status: staffDoc.status,
      updated_at: nowIso,
    });
    if (userWrite.syncedToCloud || staffAppUserOk) anyCloudSynced = true;
  }

  if (params.business) {
    const dirRes = await syncStoreDirectoryToCloud({
      business: params.business,
      branches: params.branches || [],
      additionalStaffKeys: keysToWrite,
    });
    if (dirRes.syncedToCloud) anyCloudSynced = true;
  }

  return {
    ok: true,
    syncedToCloud: anyCloudSynced,
    storeCode,
    error: lastError,
  };
}

export async function updateCloudPasswordAcrossAuthStores(params: {
  email: string;
  newPasswordHash: string;
}): Promise<boolean> {
  const normalized = normalizeAuthEmail(params.email);
  if (!normalized || !params.newPasswordHash) return false;
  const nowIso = new Date().toISOString();

  let anyOk = false;

  const ownerKey = await buildOwnerDocKey(normalized);
  const existingOwner = await cloudGetDoc<CloudOwnerDoc>('owners', ownerKey);
  if (existingOwner) {
    const updatedOwner: CloudOwnerDoc = {
      ...existingOwner,
      password_hash: params.newPasswordHash,
      updated_at: nowIso,
    };
    await idbPutEntity(
      'owners',
      ownerKey,
      existingOwner.business_id,
      updatedOwner as unknown as Record<string, unknown>
    );
    const res = await cloudUpsertDoc(
      'owners',
      ownerKey,
      updatedOwner as unknown as Record<string, unknown>
    );
    if (res.ok) anyOk = true;
  }

  const userKey = await buildUserDocKey(normalized);
  const existingUser = await cloudGetDoc<CloudUserDoc>('users', userKey);
  if (existingUser) {
    const updatedUser: CloudUserDoc = {
      ...existingUser,
      passwordHash: params.newPasswordHash,
      emailVerified: true,
      updatedAt: nowIso,
    };
    await idbPutEntity(
      'users',
      userKey,
      existingUser.businessId || 'global',
      updatedUser as unknown as Record<string, unknown>
    );
    const res = await cloudUpsertDoc(
      'users',
      userKey,
      updatedUser as unknown as Record<string, unknown>
    );
    if (res.ok) anyOk = true;
  }

  const staffEmailKey = await buildStaffEmailDocKey(normalized);
  const existingStaff = await cloudGetDoc<CloudStaffMemberDoc>('staff_members', staffEmailKey);
  if (existingStaff) {
    const updatedStaff: CloudStaffMemberDoc = {
      ...existingStaff,
      password_hash: params.newPasswordHash,
      updated_at: nowIso,
    };
    await idbPutEntity(
      'staff_members',
      staffEmailKey,
      existingStaff.business_id,
      updatedStaff as unknown as Record<string, unknown>
    );
    const res1 = await cloudUpsertDoc(
      'staff_members',
      staffEmailKey,
      updatedStaff as unknown as Record<string, unknown>
    );
    const staffIdKey = buildStaffIdDocKey(existingStaff.staff_id);
    const res2 = await cloudUpsertDoc(
      'staff_members',
      staffIdKey,
      updatedStaff as unknown as Record<string, unknown>
    );
    if (res1.ok || res2.ok) anyOk = true;
  }

  const agentEmailKey = await buildFieldAgentEmailDocKey(normalized);
  const existingAgent = await cloudGetDoc<CloudFieldAgentDoc>('field_agents', agentEmailKey);
  if (existingAgent) {
    const updatedAgent: CloudFieldAgentDoc = {
      ...existingAgent,
      password_hash: params.newPasswordHash,
      updated_at: nowIso,
    };
    await idbPutEntity(
      'field_agents',
      agentEmailKey,
      'agents',
      updatedAgent as unknown as Record<string, unknown>
    );
    const res1 = await cloudUpsertDoc(
      'field_agents',
      agentEmailKey,
      updatedAgent as unknown as Record<string, unknown>
    );
    const res2 = await cloudUpsertDoc(
      'field_agents',
      buildFieldAgentIdDocKey(existingAgent.agent_id),
      updatedAgent as unknown as Record<string, unknown>
    );
    if (res1.ok || res2.ok) anyOk = true;
  }

  const appUserRows = await cloudQuerySupabaseByField<CloudAppUserDoc>(
    'app_users',
    'email',
    normalized
  );
  if (appUserRows.length > 0) {
    const updatedAppUser: CloudAppUserDoc = {
      ...appUserRows[0],
      password_hash: params.newPasswordHash,
      updated_at: nowIso,
    };
    const appOk = await upsertSupabaseAppUser(updatedAppUser);
    if (appOk) anyOk = true;
  }

  return anyOk;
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
  if (params.storeCode) {
    const scKey = await buildStoreCodeDocKey(params.storeCode);
    const dir = await cloudGetDoc<CloudStoreDirectoryDoc>('store_codes', scKey);
    if (dir) {
      await idbPutEntity('store_codes', scKey, dir.businessId, dir as unknown as Record<string, unknown>);
      return dir;
    }
  }
  if (params.businessId) {
    const bizKey = buildBizDirectoryDocKey(params.businessId);
    const dir = await cloudGetDoc<CloudStoreDirectoryDoc>('store_codes', bizKey);
    if (dir) {
      await idbPutEntity('store_codes', bizKey, dir.businessId, dir as unknown as Record<string, unknown>);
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
  const dir = await fetchStoreDirectoryFromCloud({ businessId });
  const docs: CloudStaffMemberDoc[] = [];

  if (dir && Array.isArray(dir.staffKeys) && dir.staffKeys.length > 0 && isOnlineBrowser()) {
    const fetched = await Promise.all(
      dir.staffKeys.map((k) => cloudGetDoc<CloudStaffMemberDoc>('staff_members', k))
    );
    for (let i = 0; i < fetched.length; i++) {
      const d = fetched[i];
      if (d && d.staff_id) {
        await idbPutEntity(
          'staff_members',
          dir.staffKeys[i],
          d.business_id,
          d as unknown as Record<string, unknown>
        );
        docs.push(d);
      }
    }
  }

  const cached = await idbReadCollection<CloudStaffMemberDoc>('staff_members', businessId);
  const byStaffId = new Map<string, CloudStaffMemberDoc>();
  for (const d of [...cached, ...docs]) {
    if (!d || !d.staff_id) continue;
    const prev = byStaffId.get(d.staff_id);
    if (!prev || new Date(d.updated_at).getTime() >= new Date(prev.updated_at).getTime()) {
      byStaffId.set(d.staff_id, d);
    }
  }

  const mapped: StaffMember[] = Array.from(byStaffId.values()).map((d) => ({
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
  }));

  return { staff: mapped, directory: dir };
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

  // 1. Unified Online Cloud DB Query across owners, staff_members, field_agents, users, and app_users
  if (isOnlineBrowser()) {
    if (normalizedEmail.includes('@')) {
      const [ownerKey, staffKey, agentKey, userKey] = await Promise.all([
        buildOwnerDocKey(normalizedEmail),
        buildStaffEmailDocKey(normalizedEmail),
        buildFieldAgentEmailDocKey(normalizedEmail),
        buildUserDocKey(normalizedEmail),
      ]);
      const [fetchedOwner, fetchedStaff, fetchedAgent, fetchedUser, fetchedAppUsers] = await Promise.all([
        cloudGetDoc<CloudOwnerDoc>('owners', ownerKey),
        cloudGetDoc<CloudStaffMemberDoc>('staff_members', staffKey),
        cloudGetDoc<CloudFieldAgentDoc>('field_agents', agentKey),
        cloudGetDoc<CloudUserDoc>('users', userKey),
        cloudQuerySupabaseByField<CloudAppUserDoc>('app_users', 'email', normalizedEmail),
      ]);
      if (fetchedOwner) {
        candidateOwner = fetchedOwner;
        await idbPutEntity(
          'owners',
          ownerKey,
          fetchedOwner.business_id,
          fetchedOwner as unknown as Record<string, unknown>
        );
      }
      if (fetchedStaff) {
        candidateStaff = fetchedStaff;
        await idbPutEntity(
          'staff_members',
          staffKey,
          fetchedStaff.business_id,
          fetchedStaff as unknown as Record<string, unknown>
        );
      }
      if (fetchedAgent) {
        candidateAgent = fetchedAgent;
        await idbPutEntity(
          'field_agents',
          agentKey,
          'agents',
          fetchedAgent as unknown as Record<string, unknown>
        );
      }
      if (fetchedUser) {
        candidateUser = fetchedUser;
        await idbPutEntity(
          'users',
          userKey,
          fetchedUser.businessId || 'global',
          fetchedUser as unknown as Record<string, unknown>
        );
      }
      if (fetchedAppUsers.length > 0) {
        candidateAppUser = fetchedAppUsers[0];
        await idbPutEntity(
          'app_users',
          candidateAppUser.id || `usr_${normalizedEmail}`,
          candidateAppUser.business_id || 'global',
          candidateAppUser as unknown as Record<string, unknown>
        );
      }
    } else {
      // Non-email lookup: try Field Agent referral code OR Staff ID
      const upperCode = cleanId.toUpperCase();
      const [agentByCode, staffById] = await Promise.all([
        cloudGetDoc<CloudFieldAgentDoc>(
          'field_agents',
          await buildFieldAgentCodeDocKey(upperCode)
        ),
        cleanId.toLowerCase().startsWith('stf-')
          ? cloudGetDoc<CloudStaffMemberDoc>('staff_members', buildStaffIdDocKey(cleanId))
          : Promise.resolve(null),
      ]);
      if (agentByCode) {
        candidateAgent = agentByCode;
      }
      if (staffById) {
        candidateStaff = staffById;
        await idbPutEntity(
          'staff_members',
          buildStaffIdDocKey(cleanId),
          staffById.business_id,
          staffById as unknown as Record<string, unknown>
        );
      }
    }

    // If Store Code was provided, also search staffKeys inside that store directory (supports Staff ID or email)
    if (!candidateStaff && cleanStoreCode) {
      storeDir = await fetchStoreDirectoryFromCloud({ storeCode: cleanStoreCode });
      if (storeDir && Array.isArray(storeDir.staffKeys) && storeDir.staffKeys.length > 0) {
        const staffDocs = await Promise.all(
          storeDir.staffKeys.map((k) => cloudGetDoc<CloudStaffMemberDoc>('staff_members', k))
        );
        const cleanPhone = normalizeAuthPhone(cleanId);
        for (const sd of staffDocs) {
          if (!sd) continue;
          if (
            normalizeAuthEmail(sd.email) === normalizedEmail ||
            sd.staff_id.toLowerCase() === cleanId.toLowerCase() ||
            (cleanPhone.length >= 6 && normalizeAuthPhone(sd.phone) === cleanPhone)
          ) {
            candidateStaff = sd;
            break;
          }
        }
      }
    }
  }

  // 2. IndexedDB cache fallback across all 5 auth stores (offline or cached on this device)
  if (!candidateOwner && !candidateStaff && !candidateAgent && !candidateUser && !candidateAppUser) {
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
  }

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
    createdAt: candidateOwner?.created_at || candidateUser?.createdAt || candidateAppUser?.updated_at || nowIso,
    updatedAt: nowIso,
  };

  // Cache locally for instant subsequent offline fallback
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

  let candidates: CloudStaffMemberDoc[] = [];
  let storeDir: CloudStoreDirectoryDoc | null = null;

  if (isOnlineBrowser()) {
    if (cleanStoreCode) {
      storeDir = await fetchStoreDirectoryFromCloud({ storeCode: cleanStoreCode });
      if (storeDir && Array.isArray(storeDir.staffKeys) && storeDir.staffKeys.length > 0) {
        const docs = await Promise.all(
          storeDir.staffKeys.map((k) => cloudGetDoc<CloudStaffMemberDoc>('staff_members', k))
        );
        for (let i = 0; i < docs.length; i++) {
          const sd = docs[i];
          if (sd && sd.staff_id) {
            await idbPutEntity(
              'staff_members',
              storeDir.staffKeys[i],
              sd.business_id,
              sd as unknown as Record<string, unknown>
            );
            candidates.push(sd);
          }
        }
      }
    }

    if (normalizedEmail.includes('@')) {
      const emailKey = await buildStaffEmailDocKey(normalizedEmail);
      const sd = await cloudGetDoc<CloudStaffMemberDoc>('staff_members', emailKey);
      if (sd && sd.staff_id) {
        await idbPutEntity('staff_members', emailKey, sd.business_id, sd as unknown as Record<string, unknown>);
        candidates.push(sd);
      }
    } else if (cleanId.toLowerCase().startsWith('stf-')) {
      const idKey = buildStaffIdDocKey(cleanId);
      const sd = await cloudGetDoc<CloudStaffMemberDoc>('staff_members', idKey);
      if (sd && sd.staff_id) {
        await idbPutEntity('staff_members', idKey, sd.business_id, sd as unknown as Record<string, unknown>);
        candidates.push(sd);
      }
    }
  }

  // Fallback to IndexedDB cache
  if (candidates.length === 0) {
    const cached = await idbReadCollection<CloudStaffMemberDoc>('staff_members');
    candidates = cached.filter((d) => Boolean(d && d.staff_id));
  }

  const matched = candidates.filter((s) => {
    const storeMatch = !cleanStoreCode || normalizeStoreCode(s.store_code) === cleanStoreCode;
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
