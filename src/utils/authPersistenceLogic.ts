import type { BusinessEntity, StaffMember, StaffRole } from '../types/paysync.ts';
import type { SalesAgentRecord } from './salesAgentLogic.ts';
import type { StandaloneMbiteVendor } from './standaloneMbiteLogic.ts';
import { verifySaltedSecret } from './securityHardeningLogic.ts';

export const REGISTERED_USERS_STORAGE_KEY = 'mbite_registered_users';
export const CURRENT_SESSION_STORAGE_KEY = 'mbite_current_session';
export const ACTIVE_SESSION_STORAGE_KEY = 'mbite_active_session';
export const PASSWORD_RESET_CODES_STORAGE_KEY = 'mbite_password_reset_codes_v1';
export const AUTH_FIXED_SALT = 'mbite_auth_v1';

export type RegisteredPortalKind = 'merchant' | 'agent' | 'storefront';

export type AuthFailureCode =
  | 'INVALID_INPUT'
  | 'USER_NOT_FOUND'
  | 'INCORRECT_PASSWORD'
  | 'EMAIL_VERIFICATION_PENDING'
  | 'ACCOUNT_SUSPENDED'
  | 'WRONG_BRANCH';

export interface RegisteredAccountRecord {
  id: string;
  fullName: string;
  email: string; // normalized: trim().toLowerCase()
  phone: string;
  role: StaffRole | 'storefront_vendor' | 'paysyncos_internal_admin';
  internalTeamRole?: string;
  portalKind: RegisteredPortalKind;
  passwordHash: string; // salted sha256$<salt>$<hex>
  emailVerified: boolean;
  authProvider: 'local' | 'firebase';
  referralCode?: string;
  agentId?: string;
  businessId?: string;
  storeName?: string;
  storeSlug?: string;
  branchId?: string;
  branchName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedAuthSession {
  userId: string;
  email: string;
  ownerEmail?: string;
  businessId?: string;
  fullName: string;
  phone: string;
  role: StaffRole | 'storefront_vendor';
  internalTeamRole?:
    | 'super_admin'
    | 'operations_disputes'
    | 'merchant_onboarding'
    | 'finance_treasury';
  portalKind: RegisteredPortalKind;
  storeName?: string;
  storeSlug?: string;
  branchId?: string;
  branchName?: string;
  agentId?: string | null;
  loggedInAt: string;
}

export interface PendingResetCodeRecord {
  email: string;
  code: string;
  expiresAt: number;
}

export function normalizeAuthEmail(rawEmail: string): string {
  return String(rawEmail || '').trim().toLowerCase();
}

export function deriveCanonicalBusinessIdFromEmail(rawEmail?: string | null): string {
  const normalized = normalizeAuthEmail(rawEmail || '');
  const slug = normalized.replace(/[^a-z0-9]/g, '_');
  return slug ? `biz_${slug}` : 'biz_default';
}

export function normalizeAuthPhone(rawPhone: string): string {
  return String(rawPhone || '').replace(/[\s()-]/g, '').trim();
}

export function normalizeStoreCode(rawStoreCode?: string | null): string {
  return String(rawStoreCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function deriveBusinessStoreCode(business?: Pick<BusinessEntity, 'id' | 'name' | 'storeCode'> | null): string {
  if (!business) return 'MB-MAIN';
  const explicit = normalizeStoreCode(business.storeCode);
  if (explicit) return explicit;
  const cleaned = String(business.name || business.id || 'MAIN')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  const idSuffix = String(business.id || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(-4);
  return `MB-${cleaned || 'STORE'}${idSuffix ? `-${idSuffix}` : ''}`;
}

function getStorage(preferSession = false): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return preferSession ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(lengthBytes = 16): string {
  const buf = new Uint8Array(lengthBytes);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < lengthBytes; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(buf);
}

async function computeSha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(digest));
  }
  // Minimal deterministic fallback only if WebCrypto subtle is absent
  let h1 = 0xdeadbeef ^ encoded.length;
  let h2 = 0x41c6ce57 ^ encoded.length;
  for (let i = 0; i < encoded.length; i++) {
    const ch = encoded[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function computeDeterministicSha256Hex(input: string): Promise<string> {
  return computeSha256Hex(input);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value?: string | null): boolean {
  return UUID_REGEX.test(String(value || '').trim());
}

/**
 * Generates a deterministic RFC-4122 UUID (version 4 / variant 1 format) from a seed string
 * so `app_users.id`, `stock_ledger.id`, and `audit_logs.id` remain valid Postgres UUIDs and
 * match identically across every browser/device.
 */
export async function deriveDeterministicUuid(seed: string): Promise<string> {
  const cleanSeed = String(seed || '').trim();
  if (isUuidString(cleanSeed)) {
    return cleanSeed.toLowerCase();
  }
  const hex = (await computeSha256Hex(`mbite_uuid_v1:${cleanSeed || 'default'}`)).padEnd(32, '0');
  const p1 = hex.slice(0, 8);
  const p2 = hex.slice(8, 12);
  const p3 = `4${hex.slice(13, 16)}`;
  const variantNibble = ['8', '9', 'a', 'b'][parseInt(hex.slice(16, 17), 16) % 4] || '8';
  const p4 = `${variantNibble}${hex.slice(17, 20)}`;
  const p5 = hex.slice(20, 32);
  return `${p1}-${p2}-${p3}-${p4}-${p5}`.toLowerCase();
}

/**
 * Computes a deterministic cross-device SHA-256 secret hash using fixed salt `mbite_auth_v1`:
 * `sha256$mbite_auth_v1$<hex>` where `<hex> = SHA-256("mbite_auth_v1:" + plainText)`.
 * Guarantees every phone, laptop, or POS terminal produces the exact same hash.
 */
export async function hashDeterministicAuthSecret(plainText: string): Promise<string> {
  const digest = await computeSha256Hex(`${AUTH_FIXED_SALT}:${String(plainText || '')}`);
  return `sha256$${AUTH_FIXED_SALT}$${digest}`;
}

export async function hashPasswordSalted(
  password: string,
  saltOverride?: string
): Promise<string> {
  const salt = saltOverride || generateSaltHex(16);
  const digest = await computeSha256Hex(`${salt}:${password}`);
  return `sha256$${salt}$${digest}`;
}

const FALLBACK_AUTH_PEPPERS = [
  AUTH_FIXED_SALT,
  'mbite_auth_v1',
  'paysync_auth_v1',
  'mbiteos_auth_v1',
  ...(typeof import.meta !== 'undefined' && import.meta.env?.VITE_PIN_PEPPER
    ? [String(import.meta.env.VITE_PIN_PEPPER).trim()]
    : []),
  ...(typeof process !== 'undefined' && process.env?.PIN_PEPPER
    ? [String(process.env.PIN_PEPPER).trim()]
    : []),
].filter(Boolean);

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPasswordSalted(
  password: string,
  storedHashOrLegacy?: string | null
): Promise<boolean> {
  const stored = String(storedHashOrLegacy || '').trim();
  const rawPassword = String(password || '');
  if (!stored || !rawPassword) return false;

  const passwordVariants =
    rawPassword.trim() && rawPassword.trim() !== rawPassword
      ? [rawPassword, rawPassword.trim()]
      : [rawPassword];

  if (stored.startsWith('sha256$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const lowerExpected = expectedHex.toLowerCase();

    for (const candidate of passwordVariants) {
      const candidateHex = await computeSha256Hex(`${salt}:${candidate}`);
      if (constantTimeHexEqual(candidateHex.toLowerCase(), lowerExpected)) {
        return true;
      }
      if (salt.includes(':')) {
        const idx = salt.indexOf(':');
        const subSalt = salt.slice(idx + 1);
        const subHex = await computeSha256Hex(`${subSalt}:${candidate}`);
        if (constantTimeHexEqual(subHex.toLowerCase(), lowerExpected)) {
          return true;
        }
      }
      for (const pepper of Array.from(new Set(FALLBACK_AUTH_PEPPERS))) {
        const pepperHex = await computeSha256Hex(`${pepper}:${candidate}`);
        if (constantTimeHexEqual(pepperHex.toLowerCase(), lowerExpected)) {
          return true;
        }
      }
    }
    return false;
  }

  if (/^[0-9a-f]{64}$/i.test(stored)) {
    const lowerStored = stored.toLowerCase();
    for (const candidate of passwordVariants) {
      for (const pepper of Array.from(new Set(FALLBACK_AUTH_PEPPERS))) {
        const candidateFixedHex = await computeSha256Hex(`${pepper}:${candidate}`);
        if (constantTimeHexEqual(candidateFixedHex.toLowerCase(), lowerStored)) {
          return true;
        }
      }
      const unsaltedHex = await computeSha256Hex(candidate);
      if (constantTimeHexEqual(unsaltedHex.toLowerCase(), lowerStored)) {
        return true;
      }
    }
    return false;
  }

  return passwordVariants.some((candidate) => candidate === stored);
}

export function loadRegisteredUsers(storageOverride?: Storage | null): RegisteredAccountRecord[] {
  const storage = storageOverride !== undefined ? storageOverride : getStorage(false);
  if (!storage) return [];
  try {
    const raw = storage.getItem(REGISTERED_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((u) => u && typeof u.email === 'string')
      .map((u) => ({
        ...u,
        email: normalizeAuthEmail(u.email),
        emailVerified: u.emailVerified !== false,
        authProvider: u.authProvider || 'local',
      }));
  } catch {
    return [];
  }
}

export function saveRegisteredUsers(
  users: RegisteredAccountRecord[],
  storageOverride?: Storage | null
): void {
  const storage = storageOverride !== undefined ? storageOverride : getStorage(false);
  if (!storage) return;
  try {
    storage.setItem(REGISTERED_USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertRegisteredUser(
  record: RegisteredAccountRecord,
  storageOverride?: Storage | null
): RegisteredAccountRecord[] {
  const normalizedEmail = normalizeAuthEmail(record.email);
  const normalizedRecord: RegisteredAccountRecord = {
    ...record,
    email: normalizedEmail,
    updatedAt: new Date().toISOString(),
  };
  const existing = loadRegisteredUsers(storageOverride);
  const idx = existing.findIndex(
    (u) =>
      normalizeAuthEmail(u.email) === normalizedEmail &&
      (u.portalKind === normalizedRecord.portalKind || normalizedEmail !== '')
  );
  // Upsert by normalized email (preserving distinct record only if email empty)
  const next =
    idx >= 0
      ? existing.map((u, i) =>
          i === idx
            ? {
                ...u,
                ...normalizedRecord,
                passwordHash: normalizedRecord.passwordHash || u.passwordHash,
              }
            : u
        )
      : [normalizedRecord, ...existing];

  saveRegisteredUsers(next, storageOverride);
  return next;
}

export function loadCurrentAuthSession(
  storageOverride?: Storage | null
): PersistedAuthSession | null {
  const storage = storageOverride !== undefined ? storageOverride : getStorage(false);
  if (!storage) return null;
  try {
    const raw =
      storage.getItem(CURRENT_SESSION_STORAGE_KEY) || storage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.email === 'string' && parsed.role) {
      return {
        ...parsed,
        email: normalizeAuthEmail(parsed.email),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCurrentAuthSession(
  session: PersistedAuthSession,
  storageOverride?: Storage | null
): void {
  const storage = storageOverride !== undefined ? storageOverride : getStorage(false);
  if (!storage) return;
  try {
    const serialized = JSON.stringify({
      ...session,
      email: normalizeAuthEmail(session.email),
    });
    storage.setItem(CURRENT_SESSION_STORAGE_KEY, serialized);
    storage.setItem(ACTIVE_SESSION_STORAGE_KEY, serialized);
  } catch {
    // ignore quota errors
  }
}

/**
 * Clears ONLY the active session keys without ever calling `localStorage.clear()`
 * or wiping `IndexedDB` / `mbite_registered_users` / merchant / agent / vendor records.
 */
export function clearCurrentAuthSession(storageOverride?: Storage | null): void {
  const storage = storageOverride !== undefined ? storageOverride : getStorage(false);
  if (!storage) return;
  try {
    storage.removeItem(CURRENT_SESSION_STORAGE_KEY);
    storage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    storage.setItem('mbite_standalone_auth_v2', JSON.stringify(false));
  } catch {
    // ignore storage errors
  }
}

export function generateSixDigitResetCode(): string {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function storePendingResetCode(
  email: string,
  code: string,
  ttlMs = 15 * 60 * 1000,
  storageOverride?: Storage | null
): PendingResetCodeRecord {
  const normalizedEmail = normalizeAuthEmail(email);
  const record: PendingResetCodeRecord = {
    email: normalizedEmail,
    code: String(code).trim(),
    expiresAt: Date.now() + ttlMs,
  };
  const storage = storageOverride !== undefined ? storageOverride : getStorage(true);
  if (storage) {
    try {
      const existingRaw = storage.getItem(PASSWORD_RESET_CODES_STORAGE_KEY);
      const existing: PendingResetCodeRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
      const next = [
        record,
        ...(Array.isArray(existing)
          ? existing.filter((r) => normalizeAuthEmail(r.email) !== normalizedEmail)
          : []),
      ];
      storage.setItem(PASSWORD_RESET_CODES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return record;
}

export function verifyPendingResetCode(
  email: string,
  code: string,
  storageOverride?: Storage | null
): { valid: boolean; reason?: string } {
  const normalizedEmail = normalizeAuthEmail(email);
  const cleanCode = String(code || '').trim();
  if (!normalizedEmail || !cleanCode) {
    return { valid: false, reason: 'Please enter the 6-digit verification code.' };
  }
  const storage = storageOverride !== undefined ? storageOverride : getStorage(true);
  if (!storage) {
    return { valid: false, reason: 'Verification session expired. Request a new code.' };
  }
  try {
    const raw = storage.getItem(PASSWORD_RESET_CODES_STORAGE_KEY);
    const list: PendingResetCodeRecord[] = raw ? JSON.parse(raw) : [];
    const match = Array.isArray(list)
      ? list.find((r) => normalizeAuthEmail(r.email) === normalizedEmail)
      : undefined;
    if (!match) {
      return { valid: false, reason: 'No active reset request found for this email. Request a new code.' };
    }
    if (Date.now() > match.expiresAt) {
      return { valid: false, reason: 'This verification code has expired. Request a new code.' };
    }
    if (match.code !== cleanCode) {
      return { valid: false, reason: 'Invalid 6-digit verification code. Check the code and try again.' };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Unable to validate reset code. Please request a new code.' };
  }
}

export function consumePendingResetCode(
  email: string,
  storageOverride?: Storage | null
): void {
  const normalizedEmail = normalizeAuthEmail(email);
  const storage = storageOverride !== undefined ? storageOverride : getStorage(true);
  if (!storage) return;
  try {
    const raw = storage.getItem(PASSWORD_RESET_CODES_STORAGE_KEY);
    if (!raw) return;
    const list: PendingResetCodeRecord[] = JSON.parse(raw);
    if (!Array.isArray(list)) return;
    const filtered = list.filter((r) => normalizeAuthEmail(r.email) !== normalizedEmail);
    storage.setItem(PASSWORD_RESET_CODES_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
}

export interface CrossRoleCandidate {
  source: 'registered_users' | 'staff' | 'sales_agent' | 'business' | 'storefront_vendor';
  record: RegisteredAccountRecord;
  legacySecret?: string;
}

export function findCrossRoleAccountCandidates(params: {
  identifier: string;
  registeredUsers: RegisteredAccountRecord[];
  staffMembers?: StaffMember[];
  salesAgents?: SalesAgentRecord[];
  businesses?: BusinessEntity[];
  vendors?: StandaloneMbiteVendor[];
}): CrossRoleCandidate[] {
  const clean = normalizeAuthEmail(params.identifier);
  const cleanPhone = normalizeAuthPhone(params.identifier);
  const upperCode = String(params.identifier || '').trim().toUpperCase();
  if (!clean) return [];

  const candidates: CrossRoleCandidate[] = [];

  // 1. Registered Users store (primary source of truth across all roles)
  for (const user of params.registeredUsers) {
    const matchEmail = normalizeAuthEmail(user.email) === clean;
    const matchPhone = cleanPhone.length >= 6 && normalizeAuthPhone(user.phone) === cleanPhone;
    const matchCode = Boolean(user.referralCode && user.referralCode.toUpperCase() === upperCode);
    if (matchEmail || matchPhone || matchCode) {
      candidates.push({ source: 'registered_users', record: user });
    }
  }

  // 2. Staff Directory members (added by business owners in HR/Team Roles)
  for (const s of params.staffMembers || []) {
    const matchEmail = normalizeAuthEmail(s.email) === clean;
    const matchPhone = cleanPhone.length >= 6 && normalizeAuthPhone(s.phone) === cleanPhone;
    if (matchEmail || matchPhone) {
      candidates.push({
        source: 'staff',
        record: {
          id: s.id,
          fullName: s.name,
          email: normalizeAuthEmail(s.email),
          phone: s.phone || '',
          role: s.role,
          portalKind: 'merchant',
          passwordHash: '',
          emailVerified: true,
          authProvider: 'local',
          businessId: s.businessId,
          branchId: s.branchId,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        legacySecret: s.pin || s.overridePin,
      });
    }
  }

  // 3. Field Sales Agents
  for (const ag of params.salesAgents || []) {
    const matchEmail = normalizeAuthEmail(ag.email) === clean;
    const matchPhone = cleanPhone.length >= 6 && normalizeAuthPhone(ag.phoneNumber) === cleanPhone;
    const matchCode = ag.referralCode.trim().toUpperCase() === upperCode;
    if (matchEmail || matchPhone || matchCode) {
      candidates.push({
        source: 'sales_agent',
        record: {
          id: `agent-usr-${ag.id}`,
          fullName: ag.fullName,
          email: normalizeAuthEmail(ag.email),
          phone: ag.phoneNumber || '',
          role: 'sales_agent',
          portalKind: 'agent',
          passwordHash: '',
          emailVerified: true,
          authProvider: 'local',
          referralCode: ag.referralCode,
          agentId: ag.id,
          storeName: 'MbiteOS Partner Network',
          branchName: `Field Rep (${ag.referralCode})`,
          createdAt: ag.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
    }
  }

  // 4. Standalone Mbite Storefront Vendors
  for (const v of params.vendors || []) {
    const matchEmail = normalizeAuthEmail(v.email) === clean;
    const matchPhone = cleanPhone.length >= 6 && normalizeAuthPhone(v.whatsappPhone) === cleanPhone;
    if (matchEmail || matchPhone) {
      candidates.push({
        source: 'storefront_vendor',
        record: {
          id: v.id,
          fullName: v.ownerFullName || v.storeName,
          email: normalizeAuthEmail(v.email),
          phone: v.whatsappPhone || '',
          role: 'storefront_vendor',
          portalKind: 'storefront',
          passwordHash: '',
          emailVerified: true,
          authProvider: 'local',
          storeName: v.storeName,
          storeSlug: v.storeSlug,
          createdAt: v.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        legacySecret: v.password,
      });
    }
  }

  // 5. Business primary contact emails (fallback if registered directly in Business Settings)
  for (const b of params.businesses || []) {
    const matchEmail = b.primaryEmail && normalizeAuthEmail(b.primaryEmail) === clean;
    const matchPhone =
      cleanPhone.length >= 6 && b.primaryPhone && normalizeAuthPhone(b.primaryPhone) === cleanPhone;
    if (matchEmail || matchPhone) {
      candidates.push({
        source: 'business',
        record: {
          id: `stf-owner-${b.id}`,
          fullName: b.tradingName || b.name,
          email: normalizeAuthEmail(b.primaryEmail || clean),
          phone: b.primaryPhone || '',
          role: 'owner',
          portalKind: 'merchant',
          passwordHash: '',
          emailVerified: true,
          authProvider: 'local',
          businessId: b.id,
          storeName: b.name,
          branchId: b.defaultBranchId || 'main',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      });
    }
  }

  return candidates;
}

export async function authenticateCrossRoleCredentials(params: {
  identifier: string;
  password: string;
  registeredUsers: RegisteredAccountRecord[];
  staffMembers?: StaffMember[];
  salesAgents?: SalesAgentRecord[];
  businesses?: BusinessEntity[];
  vendors?: StandaloneMbiteVendor[];
}): Promise<
  | { ok: true; account: RegisteredAccountRecord; source: CrossRoleCandidate['source'] }
  | { ok: false; errorCode: AuthFailureCode; error: string; pendingAccount?: RegisteredAccountRecord }
> {
  const cleanIdentifier = String(params.identifier || '').trim();
  const password = String(params.password || '');
  if (!cleanIdentifier || !password) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Please enter your email address and password.',
    };
  }

  const candidates = findCrossRoleAccountCandidates({
    identifier: cleanIdentifier,
    registeredUsers: params.registeredUsers,
    staffMembers: params.staffMembers,
    salesAgents: params.salesAgents,
    businesses: params.businesses,
    vendors: params.vendors,
  });

  if (candidates.length === 0) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error: 'No account found with this email. Double-check your email or create a new account.',
    };
  }

  for (const candidate of candidates) {
    const matchingStaff = (params.staffMembers || []).find(
      (s) => normalizeAuthEmail(s.email) === candidate.record.email
    );
    if (
      matchingStaff &&
      (matchingStaff.status === 'suspended' || matchingStaff.status === 'exited')
    ) {
      return {
        ok: false,
        errorCode: 'ACCOUNT_SUSPENDED',
        error: 'This staff account is suspended or inactive. Contact your store owner.',
      };
    }

    if (candidate.record.emailVerified === false) {
      return {
        ok: false,
        errorCode: 'EMAIL_VERIFICATION_PENDING',
        error:
          'Email verification pending. Please verify your email or use Forgot password? to complete verification.',
        pendingAccount: candidate.record,
      };
    }

    if (candidate.record.passwordHash) {
      const matched = await verifyPasswordSalted(password, candidate.record.passwordHash);
      if (matched) {
        return { ok: true, account: candidate.record, source: candidate.source };
      }
    } else if (candidate.legacySecret) {
      const matched = await verifyPasswordSalted(password, candidate.legacySecret);
      if (matched) {
        return { ok: true, account: candidate.record, source: candidate.source };
      }
    }
  }

  return {
    ok: false,
    errorCode: 'INCORRECT_PASSWORD',
    error: 'Incorrect password. Please try again or click "Forgot password?" to reset it.',
  };
}

export function generateStaffPassword(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  const arr = new Uint32Array(8);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 10000);
    }
  }
  const part1 = Array.from(arr.slice(0, 4))
    .map((n) => letters[n % letters.length])
    .join('');
  const part2 = Array.from(arr.slice(4, 8))
    .map((n) => digits[n % digits.length])
    .join('');
  return `Mbite#${part1}${part2}`;
}

export async function authenticateStaffPinCredentials(params: {
  identifier: string;
  pin: string;
  branchId?: string;
  staffMembers: StaffMember[];
}): Promise<
  | { ok: true; staff: StaffMember }
  | { ok: false; errorCode: AuthFailureCode; error: string }
> {
  const clean = normalizeAuthEmail(params.identifier);
  const cleanPhone = normalizeAuthPhone(params.identifier);
  const cleanPin = String(params.pin || '').trim();

  if (!clean || !cleanPin) {
    return {
      ok: false,
      errorCode: 'INVALID_INPUT',
      error: 'Enter your staff email or Staff ID and 4-digit PIN.',
    };
  }

  if (!/^\d{4}$/.test(cleanPin)) {
    return {
      ok: false,
      errorCode: 'INCORRECT_PASSWORD',
      error: 'Terminal PIN must be 4 digits.',
    };
  }

  const matches = params.staffMembers.filter((s) => {
    const emailMatch = normalizeAuthEmail(s.email) === clean;
    const idMatch = s.id.trim().toLowerCase() === clean;
    const phoneMatch = cleanPhone.length >= 6 && normalizeAuthPhone(s.phone) === cleanPhone;
    const nameMatch = s.name.trim().toLowerCase() === clean;
    return emailMatch || idMatch || phoneMatch || nameMatch;
  });

  if (matches.length === 0) {
    return {
      ok: false,
      errorCode: 'USER_NOT_FOUND',
      error: 'No staff member found with this email, Staff ID, or phone number.',
    };
  }

  const branchScoped =
    params.branchId && params.branchId !== 'all'
      ? matches.filter((s) => !s.branchId || s.branchId === params.branchId)
      : matches;

  if (branchScoped.length === 0) {
    return {
      ok: false,
      errorCode: 'WRONG_BRANCH',
      error:
        'This staff member belongs to a different branch. Select their assigned branch or choose "All Branches".',
    };
  }

  const activeCandidate = branchScoped.find(
    (s) => s.status !== 'suspended' && s.status !== 'exited'
  );
  if (!activeCandidate) {
    return {
      ok: false,
      errorCode: 'ACCOUNT_SUSPENDED',
      error: 'This staff account is suspended or inactive. Contact your store owner.',
    };
  }

  for (const s of branchScoped) {
    if (s.status === 'suspended' || s.status === 'exited') continue;
    const pinOk = await verifySaltedSecret(cleanPin, s.pinHash, s.pin);
    if (pinOk) {
      return { ok: true, staff: s };
    }
    const overrideOk = await verifySaltedSecret(cleanPin, s.overridePinHash, s.overridePin);
    if (overrideOk) {
      return { ok: true, staff: s };
    }
  }

  return {
    ok: false,
    errorCode: 'INCORRECT_PASSWORD',
    error: 'Incorrect 4-digit Terminal PIN. Check your PIN or ask your manager to reset it.',
  };
}

export async function updateRegisteredUserPassword(params: {
  emailOrIdentifier: string;
  newPassword: string;
  storageOverride?: Storage | null;
}): Promise<{ ok: boolean; updatedCount: number; normalizedEmail: string; newPasswordHash: string }> {
  const cleanEmail = normalizeAuthEmail(params.emailOrIdentifier);
  const cleanPhone = normalizeAuthPhone(params.emailOrIdentifier);
  if (!cleanEmail || !params.newPassword) {
    return { ok: false, updatedCount: 0, normalizedEmail: cleanEmail, newPasswordHash: '' };
  }

  const newHash = await hashDeterministicAuthSecret(params.newPassword);
  const existing = loadRegisteredUsers(params.storageOverride);
  let updatedCount = 0;

  const next = existing.map((u) => {
    const matchEmail = normalizeAuthEmail(u.email) === cleanEmail;
    const matchPhone = cleanPhone.length >= 6 && normalizeAuthPhone(u.phone) === cleanPhone;
    if (matchEmail || matchPhone) {
      updatedCount += 1;
      return {
        ...u,
        passwordHash: newHash,
        emailVerified: true,
        updatedAt: new Date().toISOString(),
      };
    }
    return u;
  });

  if (updatedCount > 0) {
    saveRegisteredUsers(next, params.storageOverride);
  }
  return { ok: updatedCount > 0, updatedCount, normalizedEmail: cleanEmail, newPasswordHash: newHash };
}
