import type { StaffMember, StaffRole } from '../types/paysync.ts';

export type AuthLockoutScope =
  | 'login_form'
  | 'supervisor_pin'
  | 'manager_override'
  | 'pos_idle_unlock';

export type IdleLockTimeoutSetting = 'off' | '5m' | '15m' | '30m';

export type SecurityAuditCategory =
  | 'pin_override'
  | 'void_sale'
  | 'price_override'
  | 'discount_override'
  | 'stock_adjustment'
  | 'failed_pin_attempt'
  | 'auth_login'
  | 'auth_failed'
  | 'shift_closed'
  | 'terminal_locked'
  | 'terminal_unlocked'
  | 'staff_pin_reset'
  | 'rbac_blocked';

export interface SecurityAuditEventRecord {
  id: string;
  timestamp: number;
  businessId: string;
  branchId: string;
  branchName: string;
  actorName: string;
  actorRole: StaffRole | string;
  authorizedBy?: string;
  category: SecurityAuditCategory;
  details: string;
  amount?: number;
  metadata?: Record<string, string | number | boolean>;
}

export const MAX_FAILED_AUTH_ATTEMPTS = 5;
export const BRUTE_FORCE_LOCKOUT_DURATION_MS = 5 * 60 * 1000;

export const LOCKOUT_STORAGE_KEY = 'mbite_auth_lockouts_v1';
export const SECURITY_AUDIT_EVENTS_STORAGE_KEY = 'mbite_security_audit_events_v1';
export const POS_IDLE_LOCK_STORAGE_KEY_PREFIX = 'mbite_pos_idle_lock_v1';

export const IDLE_LOCK_OPTIONS: Array<{
  value: IdleLockTimeoutSetting;
  label: string;
  ms: number | null;
}> = [
  { value: 'off', label: 'Off (Never Auto-Lock)', ms: null },
  { value: '5m', label: '5 Minutes', ms: 5 * 60 * 1000 },
  { value: '15m', label: '15 Minutes (Recommended)', ms: 15 * 60 * 1000 },
  { value: '30m', label: '30 Minutes', ms: 30 * 60 * 1000 },
];

export interface LockoutEntry {
  failedAttempts: number;
  lockedUntil: number | null;
  lastAttemptAt: number;
}

const memoryLockoutFallback: Record<string, LockoutEntry> = {};

function getSafeLocalStorage(): Storage | null {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(lengthBytes = 12): string {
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

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function isSaltedPinHash(value?: string | null): boolean {
  if (!value) return false;
  return /^sha256\$(?:[^:$]+:)?[0-9a-f]+\$[0-9a-f]+$/i.test(value.trim());
}

/**
 * Hashes a 4-digit PIN using a business-salted random salt:
 * `sha256$<businessId>:<salt>$<hex>`
 */
export async function hashSaltedPin(
  pin: string,
  businessId = 'default',
  saltOverride?: string
): Promise<string> {
  const cleanPin = String(pin || '').trim();
  const cleanBiz = String(businessId || 'default').replace(/[:$]/g, '_').trim() || 'default';
  const salt = saltOverride || generateSaltHex(12);
  const digest = await computeSha256Hex(`${cleanBiz}:${salt}:${cleanPin}`);
  return `sha256$${cleanBiz}:${salt}$${digest}`;
}

function resolvePinPepper(): string {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_PIN_PEPPER) {
      const v = String(import.meta.env.VITE_PIN_PEPPER).trim();
      if (v) return v;
    }
  } catch {
    // ignore
  }
  try {
    if (typeof process !== 'undefined' && process.env?.PIN_PEPPER) {
      const p = String(process.env.PIN_PEPPER).trim();
      if (p) return p;
    }
  } catch {
    // ignore
  }
  return 'mbite_auth_v1';
}

/**
 * Deterministic cross-device 4-digit PIN hash using configured pepper (`PIN_PEPPER` / `mbite_auth_v1`):
 * `sha256$<pepper>$<SHA-256('<pepper>:' + pin)>`
 */
export async function hashDeterministicPin(pin: string): Promise<string> {
  const cleanPin = String(pin || '').trim();
  const pepper = resolvePinPepper();
  const digest = await computeSha256Hex(`${pepper}:${cleanPin}`);
  return `sha256$${pepper}$${digest}`;
}

export async function verifySaltedSecret(
  plainInput: string,
  storedHash?: string | null,
  legacyPlain?: string | null
): Promise<boolean> {
  const candidate = String(plainInput || '').trim();
  if (!candidate) return false;

  const hash = String(storedHash || '').trim();
  if (hash.startsWith('sha256$')) {
    const parts = hash.split('$');
    if (parts.length !== 3) return false;
    const [, saltPart, expectedHex] = parts;
    if (saltPart.includes(':')) {
      const colonIdx = saltPart.indexOf(':');
      const biz = saltPart.slice(0, colonIdx);
      const salt = saltPart.slice(colonIdx + 1);
      const computed = await computeSha256Hex(`${biz}:${salt}:${candidate}`);
      return constantTimeEqual(computed, expectedHex);
    }
    const computedLegacySalt = await computeSha256Hex(`${saltPart}:${candidate}`);
    return constantTimeEqual(computedLegacySalt, expectedHex);
  }

  if (/^[0-9a-f]{64}$/i.test(hash)) {
    const computedFixed = await computeSha256Hex(`mbite_auth_v1:${candidate}`);
    return constantTimeEqual(computedFixed, hash.toLowerCase());
  }

  const rawLegacy = String(legacyPlain || '').trim();
  if (rawLegacy && rawLegacy !== '••••') {
    return constantTimeEqual(candidate, rawLegacy);
  }
  return false;
}

export async function sanitizeStaffMemberForStorage(
  member: StaffMember,
  fallbackBusinessId = 'default',
  options?: { deterministic?: boolean }
): Promise<StaffMember> {
  const bizId = member.businessId || fallbackBusinessId || 'default';
  let nextPinHash = member.pinHash;
  let nextOverrideHash = member.overridePinHash;

  const rawPin = String(member.pin || '').trim();
  if (/^\d{4}$/.test(rawPin)) {
    nextPinHash = options?.deterministic
      ? await hashDeterministicPin(rawPin)
      : await hashSaltedPin(rawPin, bizId);
  }

  const rawOverride = String(member.overridePin || '').trim();
  if (/^\d{4}$/.test(rawOverride)) {
    nextOverrideHash = options?.deterministic
      ? await hashDeterministicPin(rawOverride)
      : await hashSaltedPin(rawOverride, bizId);
  }

  return {
    ...member,
    pin: '',
    overridePin: undefined,
    pinHash: nextPinHash,
    overridePinHash: nextOverrideHash,
  };
}

export async function sanitizeStaffListForStorage(
  members: StaffMember[],
  fallbackBusinessId = 'default'
): Promise<StaffMember[]> {
  return Promise.all(
    members.map((member) => sanitizeStaffMemberForStorage(member, fallbackBusinessId))
  );
}

/**
 * Synchronous sanitizer applied before any localStorage/IndexedDB write
 * so plaintext `pin` and `overridePin` fields are never persisted on disk.
 */
export function stripPlaintextPinsSync(member: StaffMember): StaffMember {
  return {
    ...member,
    pin: '',
    overridePin: undefined,
  };
}

function readLockoutMap(): Record<string, LockoutEntry> {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return { ...memoryLockoutFallback };
  }
  try {
    const raw = storage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LockoutEntry>) : {};
  } catch {
    return {};
  }
}

function writeLockoutMap(map: Record<string, LockoutEntry>): void {
  const storage = getSafeLocalStorage();
  if (!storage) {
    for (const key of Object.keys(memoryLockoutFallback)) {
      delete memoryLockoutFallback[key];
    }
    Object.assign(memoryLockoutFallback, map);
    return;
  }
  try {
    storage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function buildLockoutKey(scope: AuthLockoutScope, qualifier?: string): string {
  const cleanQualifier = String(qualifier || 'global').trim().toLowerCase() || 'global';
  return `${scope}:${cleanQualifier}`;
}

export function getAuthLockoutStatus(
  scopeKey: string,
  nowMs: number = Date.now()
): {
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  lockedUntil: number | null;
  remainingMs: number;
} {
  const map = readLockoutMap();
  const entry = map[scopeKey];
  if (!entry) {
    return {
      locked: false,
      failedAttempts: 0,
      remainingAttempts: MAX_FAILED_AUTH_ATTEMPTS,
      lockedUntil: null,
      remainingMs: 0,
    };
  }

  if (entry.lockedUntil && nowMs >= entry.lockedUntil) {
    delete map[scopeKey];
    writeLockoutMap(map);
    return {
      locked: false,
      failedAttempts: 0,
      remainingAttempts: MAX_FAILED_AUTH_ATTEMPTS,
      lockedUntil: null,
      remainingMs: 0,
    };
  }

  const locked = Boolean(entry.lockedUntil && entry.lockedUntil > nowMs);
  const remainingMs = locked && entry.lockedUntil ? Math.max(0, entry.lockedUntil - nowMs) : 0;
  return {
    locked,
    failedAttempts: entry.failedAttempts,
    remainingAttempts: Math.max(0, MAX_FAILED_AUTH_ATTEMPTS - entry.failedAttempts),
    lockedUntil: entry.lockedUntil,
    remainingMs,
  };
}

export function recordFailedAuthAttempt(
  scopeKey: string,
  nowMs: number = Date.now()
): {
  locked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  lockedUntil: number | null;
  remainingMs: number;
} {
  const map = readLockoutMap();
  const existing = map[scopeKey];

  if (existing?.lockedUntil && nowMs < existing.lockedUntil) {
    return {
      locked: true,
      failedAttempts: existing.failedAttempts,
      remainingAttempts: 0,
      lockedUntil: existing.lockedUntil,
      remainingMs: Math.max(0, existing.lockedUntil - nowMs),
    };
  }

  const baseCount = existing && (!existing.lockedUntil || nowMs >= existing.lockedUntil)
    ? existing.failedAttempts
    : 0;
  const nextCount = baseCount + 1;
  const shouldLock = nextCount >= MAX_FAILED_AUTH_ATTEMPTS;
  const lockedUntil = shouldLock ? nowMs + BRUTE_FORCE_LOCKOUT_DURATION_MS : null;

  map[scopeKey] = {
    failedAttempts: nextCount,
    lockedUntil,
    lastAttemptAt: nowMs,
  };
  writeLockoutMap(map);

  return {
    locked: shouldLock,
    failedAttempts: nextCount,
    remainingAttempts: Math.max(0, MAX_FAILED_AUTH_ATTEMPTS - nextCount),
    lockedUntil,
    remainingMs: shouldLock ? BRUTE_FORCE_LOCKOUT_DURATION_MS : 0,
  };
}

export function clearAuthLockout(scopeKey: string): void {
  const map = readLockoutMap();
  if (scopeKey in map) {
    delete map[scopeKey];
    writeLockoutMap(map);
  }
}

export function formatLockoutRemaining(remainingMs: number): string {
  const totalSec = Math.max(1, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export function idleLockSettingToMs(setting?: IdleLockTimeoutSetting): number | null {
  if (setting === 'off') return null;
  if (setting === '5m') return 5 * 60 * 1000;
  if (setting === '30m') return 30 * 60 * 1000;
  return 15 * 60 * 1000;
}

export interface PersistedPosLockState {
  locked: boolean;
  lockedAt: number;
  reason: 'idle_timeout' | 'manual_lock';
  cashierId?: string;
  cashierName?: string;
}

function getPosLockKey(businessId: string, branchId: string): string {
  return `${POS_IDLE_LOCK_STORAGE_KEY_PREFIX}:${businessId || 'default'}:${branchId || 'main'}`;
}

export function savePosTerminalLockState(
  businessId: string,
  branchId: string,
  state: PersistedPosLockState | null
): void {
  const storage = getSafeLocalStorage();
  if (!storage) return;
  const key = getPosLockKey(businessId, branchId);
  try {
    if (!state || !state.locked) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadPosTerminalLockState(
  businessId: string,
  branchId: string
): PersistedPosLockState | null {
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(getPosLockKey(businessId, branchId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedPosLockState;
    return parsed?.locked ? parsed : null;
  } catch {
    return null;
  }
}

export function createSecurityAuditEvent(
  params: Omit<SecurityAuditEventRecord, 'id' | 'timestamp'> & { timestamp?: number }
): SecurityAuditEventRecord {
  return {
    id: `secaud-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`,
    timestamp: params.timestamp ?? Date.now(),
    businessId: params.businessId || 'default',
    branchId: params.branchId || 'main',
    branchName: params.branchName || 'Main Branch',
    actorName: params.actorName || 'System',
    actorRole: params.actorRole || 'cashier',
    authorizedBy: params.authorizedBy,
    category: params.category,
    details: params.details,
    amount: params.amount,
    metadata: params.metadata,
  };
}

export function loadPersistedAuditEvents(businessId?: string): SecurityAuditEventRecord[] {
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(SECURITY_AUDIT_EVENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const list = parsed as SecurityAuditEventRecord[];
    if (!businessId) return list;
    return list.filter((e) => !e.businessId || e.businessId === businessId);
  } catch {
    return [];
  }
}

export function appendPersistedAuditEvent(
  event: SecurityAuditEventRecord
): SecurityAuditEventRecord[] {
  const existing = loadPersistedAuditEvents();
  const next = [event, ...existing].slice(0, 500);
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(SECURITY_AUDIT_EVENTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export const SUPABASE_RLS_SQL_TEMPLATE = `-- Enable Row-Level Security on all MbiteOS multi-tenant tables
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Tenant Isolation Policy: users only access rows scoped to their JWT business_id claim
CREATE POLICY tenant_products_isolation ON products
  USING (business_id = (auth.jwt() ->> 'business_id'))
  WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_sales_isolation ON sales
  USING (business_id = (auth.jwt() ->> 'business_id'))
  WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_shifts_isolation ON shifts
  USING (business_id = (auth.jwt() ->> 'business_id'))
  WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_invoices_isolation ON invoices
  USING (business_id = (auth.jwt() ->> 'business_id'))
  WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_expenses_isolation ON expenses
  USING (business_id = (auth.jwt() ->> 'business_id'))
  WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_stock_ledger_append_only ON stock_ledger
  FOR INSERT WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));

CREATE POLICY tenant_audit_logs_append_only ON audit_logs
  FOR INSERT WITH CHECK (business_id = (auth.jwt() ->> 'business_id'));`;
