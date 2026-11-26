import { TenantMerchant } from '../types/paysync';
import {
  SalesAgentRecord,
  AgentCommissionRecord,
  AgentLeadLogRecord,
} from './salesAgentLogic';

export const WHITELISTED_INTERNAL_ADMIN_EMAILS = [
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
