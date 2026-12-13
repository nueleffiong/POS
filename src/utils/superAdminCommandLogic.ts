import { TenantMerchant } from '../types/paysync';
import {
  SalesAgentRecord,
  AgentCommissionRecord,
  AgentLeadLogRecord,
} from './salesAgentLogic';

import {
  hashPasswordSalted,
  normalizeAuthEmail,
  verifyPasswordSalted,
} from './authPersistenceLogic';

export const PRIMARY_MASTER_OWNER_EMAIL = 'd.investmenthub@gmail.com';
export const DEFAULT_BOOTSTRAP_MASTER_EMAIL = 'admin@mbiteos.com';
export const INTERNAL_TEAM_MEMBERS_STORAGE_KEY = 'mbite_internal_team_v1';
export const MASTER_RECOVERY_HASH_STORAGE_KEY = 'mbite_master_recovery_hash_v1';

// Salted SHA-256 hash of initial first-login bootstrap credential (replaced on first-login prompt)
export const MASTER_BOOTSTRAP_PASSWORD_HASH =
  'sha256$3dc13db7073571d6794e9ebb8783fda0$e5d77f147bfe701fb54f2f2923c9374a6ec9b84d879244cb879f5dd15c778d84';

export const WHITELISTED_INTERNAL_ADMIN_EMAILS = [
  'd.investmenthub@gmail.com',
  'admin@mbiteos.com',
  'superadmin@mbiteos.com',
  'founders@mbiteos.com',
  'payouts@mbiteos.com',
  'ops@mbiteos.com',
  'admin@mbiteos.africa',
  'admin@paysyncos.com',
  'superadmin@paysyncos.com',
  'founders@paysyncos.com',
  'payouts@paysyncos.com',
  'ops@paysyncos.com',
  'admin@paysyncos.africa',
];

export const WHITELISTED_INTERNAL_ADMIN_USER_IDS = [
  'stf-internal-admin',
  'usr-internal-admin-01',
  'usr-paysyncos-hq',
];

export interface InternalAdminAuthValidation {
  allowed: boolean;
  normalizedEmail: string;
  errorMessage: string | null;
}

/**
 * Validates that a login attempt on /admin/login belongs strictly to an internal
 * @mbiteos.com (or legacy @paysyncos.com) staff email or a whitelisted internal admin user ID.
 */
export function validateInternalSuperAdminLogin(
  emailInput: string,
  userId?: string | null
): InternalAdminAuthValidation {
  const normalizedEmail = (emailInput || '').trim().toLowerCase();

  if (userId && WHITELISTED_INTERNAL_ADMIN_USER_IDS.includes(userId)) {
    return {
      allowed: true,
      normalizedEmail,
      errorMessage: null,
    };
  }

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    return {
      allowed: false,
      normalizedEmail,
      errorMessage:
        'Please enter a valid internal @mbiteos.com team email address.',
    };
  }

  const isInternalDomain =
    normalizedEmail.endsWith('@mbiteos.com') ||
    normalizedEmail.endsWith('@paysyncos.com') ||
    WHITELISTED_INTERNAL_ADMIN_EMAILS.includes(normalizedEmail);

  if (!isInternalDomain) {
    return {
      allowed: false,
      normalizedEmail,
      errorMessage:
        'Access Restricted: Team Portal login is strictly limited to internal @mbiteos.com staff accounts.',
    };
  }

  return {
    allowed: true,
    normalizedEmail,
    errorMessage: null,
  };
}

/**
 * Matches a field sales agent by email, phone number, or referral code.
 */
export function authenticateFieldAgentCredentials(
  emailOrCodeInput: string,
  agents: SalesAgentRecord[]
): SalesAgentRecord | null {
  const query = (emailOrCodeInput || '').trim().toLowerCase();
  if (!query) return null;

  const matched = agents.find(
    (a) =>
      a.email.toLowerCase() === query ||
      a.referralCode.toLowerCase() === query ||
      a.phoneNumber.replace(/\s+/g, '').includes(query.replace(/\s+/g, ''))
  );

  return matched || null;
}

export interface MerchantSubscriptionSummaryRow {
  id: string;
  businessName: string;
  ownerName: string;
  ownerPhone: string;
  location: string;
  tierKey: TenantMerchant['subscriptionTier'];
  tierDisplayName: 'Lite' | 'Pro' | 'Enterprise';
  monthlyPriceNaira: number;
  branchesCount: number;
  terminalsCount: number;
  status: TenantMerchant['status'];
  renewalDate: string;
  monthlyGmv: number;
}

export function mapMerchantSubscriptionRow(
  tenant: TenantMerchant,
  index = 0
): MerchantSubscriptionSummaryRow {
  const tierDisplayName: 'Lite' | 'Pro' | 'Enterprise' =
    tenant.subscriptionTier === 'Starter'
      ? 'Lite'
      : tenant.subscriptionTier === 'Growth'
      ? 'Pro'
      : 'Enterprise';

  const monthlyPriceNaira =
    tenant.subscriptionTier === 'Starter'
      ? 6500
      : tenant.subscriptionTier === 'Growth'
      ? 15000
      : 45000;

  const branchesCount =
    tenant.subscriptionTier === 'Starter'
      ? 1
      : tenant.subscriptionTier === 'Growth'
      ? Math.max(2, Math.min(3, Math.ceil(tenant.terminalsCount / 2)))
      : Math.max(4, Math.ceil(tenant.terminalsCount / 2));

  // Deterministic renewal dates in Dec 2026
  const day = 12 + ((index * 5) % 16);
  const renewalDate = `Dec ${day}, 2026`;

  return {
    id: tenant.id,
    businessName: tenant.businessName,
    ownerName: tenant.ownerName,
    ownerPhone: tenant.ownerPhone,
    location: tenant.location,
    tierKey: tenant.subscriptionTier,
    tierDisplayName,
    monthlyPriceNaira,
    branchesCount,
    terminalsCount: tenant.terminalsCount,
    status: tenant.status,
    renewalDate,
    monthlyGmv: tenant.monthlyGmv,
  };
}

export interface SuperAdminPlatformOverviewMetrics {
  totalMrrNaira: number;
  activeOrganizationsCount: number;
  totalBranchesCount: number;
  activeAgentsCount: number;
  totalLeadsLogged: number;
  payableCommissionsNaira: number;
  payableCommissionsCount: number;
  paidOutCommissionsNaira: number;
}

export function computeSuperAdminPlatformOverview(params: {
  tenants: TenantMerchant[];
  extraBranchCount?: number;
  agents: SalesAgentRecord[];
  leads: AgentLeadLogRecord[];
  commissions: AgentCommissionRecord[];
}): SuperAdminPlatformOverviewMetrics {
  const rows = params.tenants.map((t, i) => mapMerchantSubscriptionRow(t, i));
  const tenantMrr = rows.reduce((sum, r) => sum + r.monthlyPriceNaira, 0);
  const totalMrrNaira = 6840000 + tenantMrr;
  const activeOrganizationsCount = 342 + Math.max(0, params.tenants.length - 4);
  const tenantBranches = rows.reduce((sum, r) => sum + r.branchesCount, 0);
  const totalBranchesCount =
    610 + tenantBranches + (params.extraBranchCount || 0);

  const activeAgentsCount = params.agents.filter((a) => a.isActive).length;
  const totalLeadsLogged = params.leads.length;

  const payableList = params.commissions.filter(
    (c) => c.payoutStatus !== 'paid_out'
  );
  const payableCommissionsNaira = payableList.reduce(
    (sum, c) => sum + c.commissionEarned,
    0
  );
  const paidOutCommissionsNaira = params.commissions
    .filter((c) => c.payoutStatus === 'paid_out')
    .reduce((sum, c) => sum + c.commissionEarned, 0);

  return {
    totalMrrNaira,
    activeOrganizationsCount,
    totalBranchesCount,
    activeAgentsCount,
    totalLeadsLogged,
    payableCommissionsNaira,
    payableCommissionsCount: payableList.length,
    paidOutCommissionsNaira,
  };
}

export type InternalTeamRole =
  | 'super_admin'
  | 'operations_disputes'
  | 'merchant_onboarding'
  | 'finance_treasury';

export type InternalHqTabKey =
  | 'overview'
  | 'pricing_publisher'
  | 'wallets_rails'
  | 'payment_queue'
  | 'merchants'
  | 'support_tickets'
  | 'announcements_audit'
  | 'commissions_payouts'
  | 'team_admin_access'
  | 'settings_diagnostics';

export interface InternalTeamRoleConfig {
  role: InternalTeamRole;
  label: string;
  description: string;
  allowedTabs: InternalHqTabKey[];
}

export const INTERNAL_TEAM_ROLE_DEFINITIONS: Record<
  InternalTeamRole,
  InternalTeamRoleConfig
> = {
  super_admin: {
    role: 'super_admin',
    label: 'Super Admin',
    description: 'Full Team HQ access including billing, team credentials & diagnostics',
    allowedTabs: [
      'overview',
      'pricing_publisher',
      'wallets_rails',
      'payment_queue',
      'merchants',
      'support_tickets',
      'announcements_audit',
      'commissions_payouts',
      'team_admin_access',
      'settings_diagnostics',
    ],
  },
  operations_disputes: {
    role: 'operations_disputes',
    label: 'Operations & Disputes',
    description: 'Merchant directory, support inbox & platform announcements',
    allowedTabs: ['merchants', 'support_tickets', 'announcements_audit'],
  },
  merchant_onboarding: {
    role: 'merchant_onboarding',
    label: 'Merchant Onboarding',
    description: 'Merchant directory, support onboarding & partner agent leads',
    allowedTabs: ['merchants', 'support_tickets', 'commissions_payouts'],
  },
  finance_treasury: {
    role: 'finance_treasury',
    label: 'Finance & Treasury',
    description: 'Commercial pricing, receiving wallets, payment verification & payouts',
    allowedTabs: [
      'pricing_publisher',
      'wallets_rails',
      'payment_queue',
      'commissions_payouts',
    ],
  },
};

export interface InternalTeamMember {
  id: string;
  fullName: string;
  email: string;
  role: InternalTeamRole;
  status: 'active' | 'suspended';
  isMaster?: boolean;
  passwordHash: string;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

function getLocalStorageSafe(override?: Storage | null): Storage | null {
  if (override !== undefined) return override;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function buildDefaultInternalTeamMembers(): InternalTeamMember[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'stf-internal-admin',
      fullName: 'Master Super Admin',
      email: DEFAULT_BOOTSTRAP_MASTER_EMAIL,
      role: 'super_admin',
      status: 'active',
      isMaster: true,
      passwordHash: MASTER_BOOTSTRAP_PASSWORD_HASH,
      mustChangePassword: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'usr-internal-admin-01',
      fullName: 'Primary Owner Admin',
      email: PRIMARY_MASTER_OWNER_EMAIL,
      role: 'super_admin',
      status: 'active',
      isMaster: true,
      passwordHash: MASTER_BOOTSTRAP_PASSWORD_HASH,
      mustChangePassword: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function loadInternalTeamMembers(
  storageOverride?: Storage | null
): InternalTeamMember[] {
  const storage = getLocalStorageSafe(storageOverride);
  if (!storage) return buildDefaultInternalTeamMembers();
  try {
    const raw = storage.getItem(INTERNAL_TEAM_MEMBERS_STORAGE_KEY);
    if (!raw) {
      const defaults = buildDefaultInternalTeamMembers();
      storage.setItem(INTERNAL_TEAM_MEMBERS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const defaults = buildDefaultInternalTeamMembers();
      storage.setItem(INTERNAL_TEAM_MEMBERS_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    return parsed
      .filter((m) => m && typeof m.email === 'string')
      .map((m) => ({
        ...m,
        email: normalizeAuthEmail(m.email),
        role: m.role && INTERNAL_TEAM_ROLE_DEFINITIONS[m.role as InternalTeamRole]
          ? (m.role as InternalTeamRole)
          : 'super_admin',
        status: m.status === 'suspended' ? 'suspended' : 'active',
        mustChangePassword: Boolean(m.mustChangePassword),
      }));
  } catch {
    return buildDefaultInternalTeamMembers();
  }
}

export function saveInternalTeamMembers(
  members: InternalTeamMember[],
  storageOverride?: Storage | null
): void {
  const storage = getLocalStorageSafe(storageOverride);
  if (!storage) return;
  try {
    storage.setItem(
      INTERNAL_TEAM_MEMBERS_STORAGE_KEY,
      JSON.stringify(
        members.map((m) => ({
          ...m,
          email: normalizeAuthEmail(m.email),
        }))
      )
    );
  } catch {
    // ignore storage quota errors
  }
}

export function canInternalRoleAccessTab(
  role: InternalTeamRole | undefined | null,
  tab: InternalHqTabKey
): boolean {
  const resolved = role && INTERNAL_TEAM_ROLE_DEFINITIONS[role] ? role : 'super_admin';
  return INTERNAL_TEAM_ROLE_DEFINITIONS[resolved].allowedTabs.includes(tab);
}

export function generateInternalTeamPassword(): string {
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
  const p1 = Array.from(arr.slice(0, 4))
    .map((n) => letters[n % letters.length])
    .join('');
  const p2 = Array.from(arr.slice(4, 8))
    .map((n) => digits[n % digits.length])
    .join('');
  return `HQ#${p1}${p2}`;
}

export function generateMasterRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const arr = new Uint32Array(8);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 10000);
    }
  }
  const chunk1 = Array.from(arr.slice(0, 4))
    .map((n) => alphabet[n % alphabet.length])
    .join('');
  const chunk2 = Array.from(arr.slice(4, 8))
    .map((n) => alphabet[n % alphabet.length])
    .join('');
  return `MBITE-HQ-${chunk1}-${chunk2}`;
}

export async function saveMasterRecoveryCodeHash(
  recoveryCode: string,
  storageOverride?: Storage | null
): Promise<string> {
  const clean = String(recoveryCode || '').trim().toUpperCase();
  const hash = await hashPasswordSalted(clean);
  const storage = getLocalStorageSafe(storageOverride);
  if (storage) {
    try {
      storage.setItem(MASTER_RECOVERY_HASH_STORAGE_KEY, hash);
    } catch {}
  }
  return hash;
}

export function hasSavedMasterRecoveryCode(
  storageOverride?: Storage | null
): boolean {
  const storage = getLocalStorageSafe(storageOverride);
  if (!storage) return false;
  try {
    return Boolean(storage.getItem(MASTER_RECOVERY_HASH_STORAGE_KEY));
  } catch {
    return false;
  }
}

export async function verifyMasterRecoveryCode(
  candidateCode: string,
  storageOverride?: Storage | null
): Promise<boolean> {
  const storage = getLocalStorageSafe(storageOverride);
  if (!storage) return false;
  try {
    const hash = storage.getItem(MASTER_RECOVERY_HASH_STORAGE_KEY);
    if (!hash) return false;
    return verifyPasswordSalted(String(candidateCode || '').trim().toUpperCase(), hash);
  } catch {
    return false;
  }
}

export function isAuthorizedTeamHqEmail(
  emailInput: string,
  storageOverride?: Storage | null
): boolean {
  const normalized = normalizeAuthEmail(emailInput);
  if (!normalized || !normalized.includes('@')) return false;
  const members = loadInternalTeamMembers(storageOverride);
  if (members.some((m) => normalizeAuthEmail(m.email) === normalized)) {
    return true;
  }
  return validateInternalSuperAdminLogin(normalized).allowed;
}

export async function authenticateInternalTeamLogin(params: {
  email: string;
  password: string;
  storageOverride?: Storage | null;
}): Promise<
  | { ok: true; member: InternalTeamMember; requiresPasswordUpdate: boolean }
  | { ok: false; error: string }
> {
  const normalizedEmail = normalizeAuthEmail(params.email);
  const password = String(params.password || '');

  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    return {
      ok: false,
      error: 'Please enter a valid internal @mbiteos.com or primary owner email address.',
    };
  }
  if (!password) {
    return { ok: false, error: 'Please enter your Team HQ password.' };
  }

  const members = loadInternalTeamMembers(params.storageOverride);
  let matched = members.find((m) => normalizeAuthEmail(m.email) === normalizedEmail);

  // If email is a whitelisted internal domain (@mbiteos.com) not yet in custom roster, allow initial bootstrap login
  if (!matched) {
    const domainCheck = validateInternalSuperAdminLogin(normalizedEmail);
    if (!domainCheck.allowed) {
      return {
        ok: false,
        error:
          domainCheck.errorMessage ||
          'Access Restricted: Team Portal login is strictly limited to internal @mbiteos.com staff accounts.',
      };
    }
    matched = {
      id: `stf-internal-${normalizedEmail.split('@')[0].replace(/[^a-z0-9]/g, '')}`,
      fullName: 'MbiteOS Internal Admin',
      email: normalizedEmail,
      role: 'super_admin',
      status: 'active',
      isMaster: false,
      passwordHash: MASTER_BOOTSTRAP_PASSWORD_HASH,
      mustChangePassword: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  if (matched.status === 'suspended') {
    return {
      ok: false,
      error: 'This Team HQ account is suspended. Contact the Master Super Admin.',
    };
  }

  const passwordValid = await verifyPasswordSalted(password, matched.passwordHash);
  if (!passwordValid) {
    return {
      ok: false,
      error:
        'Incorrect Team HQ password. Check your password or use Forgot password? with Master Recovery.',
    };
  }

  const nowIso = new Date().toISOString();
  const updatedMember: InternalTeamMember = {
    ...matched,
    lastLoginAt: nowIso,
    updatedAt: nowIso,
  };
  const nextMembers = members.some((m) => m.id === updatedMember.id || m.email === updatedMember.email)
    ? members.map((m) =>
        m.id === updatedMember.id || m.email === updatedMember.email ? updatedMember : m
      )
    : [updatedMember, ...members];
  saveInternalTeamMembers(nextMembers, params.storageOverride);

  return {
    ok: true,
    member: updatedMember,
    requiresPasswordUpdate: Boolean(updatedMember.mustChangePassword),
  };
}

export async function updateInternalTeamPassword(params: {
  email: string;
  newPassword: string;
  clearMustChange?: boolean;
  storageOverride?: Storage | null;
}): Promise<{ ok: boolean; member?: InternalTeamMember; error?: string }> {
  const normalizedEmail = normalizeAuthEmail(params.email);
  if (!normalizedEmail || !params.newPassword || params.newPassword.length < 8) {
    return {
      ok: false,
      error: 'Master / Team password must be at least 8 characters long.',
    };
  }

  const members = loadInternalTeamMembers(params.storageOverride);
  const existingIdx = members.findIndex(
    (m) => normalizeAuthEmail(m.email) === normalizedEmail
  );
  if (existingIdx < 0 && !validateInternalSuperAdminLogin(normalizedEmail).allowed) {
    return {
      ok: false,
      error: 'No authorized Team HQ account found for that email address.',
    };
  }

  const passwordHash = await hashPasswordSalted(params.newPassword);
  const nowIso = new Date().toISOString();
  const existing = existingIdx >= 0 ? members[existingIdx] : null;
  const updated: InternalTeamMember = existing
    ? {
        ...existing,
        passwordHash,
        mustChangePassword: params.clearMustChange !== false ? false : existing.mustChangePassword,
        status: 'active',
        updatedAt: nowIso,
      }
    : {
        id: `stf-internal-${Date.now()}`,
        fullName: 'MbiteOS Admin',
        email: normalizedEmail,
        role: 'super_admin',
        status: 'active',
        isMaster: normalizedEmail === PRIMARY_MASTER_OWNER_EMAIL || normalizedEmail === DEFAULT_BOOTSTRAP_MASTER_EMAIL,
        passwordHash,
        mustChangePassword: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

  const nextMembers =
    existingIdx >= 0
      ? members.map((m, idx) => (idx === existingIdx ? updated : m))
      : [updated, ...members];
  saveInternalTeamMembers(nextMembers, params.storageOverride);

  return { ok: true, member: updated };
}

