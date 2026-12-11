import { StaffRole, SubscriptionDetails, SubscriptionTier, TenantMerchant } from '../types/paysync';

export type DynamicPlanId = 'free_trial' | 'lite' | 'pro' | 'enterprise';

export interface PlanFeatureFlags {
  has_expiry_guardrails: boolean;
  has_imei_tracking: boolean;
  has_ai_sentinel: boolean;
  has_multi_branch: boolean;
}

export interface PublishedSubscriptionPlan {
  id: DynamicPlanId;
  tierKey: SubscriptionTier | 'FreeTrial';
  planName: string;
  badgeText: string;
  monthlyPriceNgn: number;
  annualPriceNgn: number;
  description: string;
  maxBranchesAllowed: number;
  maxCashierLogins: number;
  maxSkus: number;
  featureFlags: PlanFeatureFlags;
  featuresList: string[];
  popular?: boolean;
  updatedAtIso: string;
}

export const PUBLISHED_PLANS_STORAGE_KEY = 'paysyncos_published_subscription_plans_v1';

export const FORBIDDEN_AGENT_PORTAL_403_MESSAGE =
  '403 Forbidden — Access Restricted: The Sales Agent Portal is strictly isolated to authenticated Sales Agents and PaySyncOS Internal Super Admins.';

export const DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS: PublishedSubscriptionPlan[] = [
  {
    id: 'free_trial',
    tierKey: 'FreeTrial',
    planName: 'Free Trial (30 Days)',
    badgeText: '30-DAY FREE TRIAL',
    monthlyPriceNgn: 0,
    annualPriceNgn: 0,
    description:
      'Full 30-day evaluation access for new retail stores to test POS checkout, shift bank binding, and barcode printing.',
    maxBranchesAllowed: 1,
    maxCashierLogins: 2,
    maxSkus: 300,
    featureFlags: {
      has_expiry_guardrails: true,
      has_imei_tracking: true,
      has_ai_sentinel: false,
      has_multi_branch: false,
    },
    featuresList: [
      '30-Day Zero-Cost Evaluation Access',
      '1 Store Branch & up to 2 Cashier Logins',
      'Up to 300 Inventory SKUs & CSV Import',
      'Shift Bank Account & Physical POS Terminal Binding',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  },
  {
    id: 'lite',
    tierKey: 'Starter',
    planName: 'Lite Plan',
    badgeText: 'LITE PLAN (STARTER)',
    monthlyPriceNgn: 6500,
    annualPriceNgn: 65000,
    description:
      'Ideal for single-branch neighborhood stores with up to 2 cashier logins and 300 SKUs.',
    maxBranchesAllowed: 1,
    maxCashierLogins: 2,
    maxSkus: 300,
    featureFlags: {
      has_expiry_guardrails: false,
      has_imei_tracking: false,
      has_ai_sentinel: false,
      has_multi_branch: false,
    },
    featuresList: [
      '1 Store Branch & up to 2 Cashier Logins',
      'Up to 300 Inventory SKUs & Bulk CSV Import',
      'Bring Your Own POS Terminal (BYOT)',
      '58mm/80mm Thermal Receipt Printing',
      'Offline-First Local Vault Resilience',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  },
  {
    id: 'pro',
    tierKey: 'Growth',
    planName: 'Pro Plan',
    badgeText: 'PRO PLAN • MOST POPULAR',
    monthlyPriceNgn: 15000,
    annualPriceNgn: 150000,
    description:
      'Unlocks multi-vertical inventory guardrails, AI Sentinel, and multi-branch switching.',
    maxBranchesAllowed: 5,
    maxCashierLogins: 15,
    maxSkus: 10000,
    popular: true,
    featureFlags: {
      has_expiry_guardrails: true,
      has_imei_tracking: true,
      has_ai_sentinel: true,
      has_multi_branch: true,
    },
    featuresList: [
      'Up to 5 Branches & Multi-Branch Switching',
      'Multi-Vertical Guardrails (FEFO Expiry, 15-Digit IMEI, Recipe BOM)',
      'AI Autopilot Sentinel & Expiry Clearance Campaigns',
      'Staff RBAC with 4-Digit Supervisor PIN Overrides',
      'Automated Net-Fee Bookkeeping & P&L Statements',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  },
  {
    id: 'enterprise',
    tierKey: 'Enterprise',
    planName: 'Enterprise Plan',
    badgeText: 'ENTERPRISE TIER',
    monthlyPriceNgn: 45000,
    annualPriceNgn: 450000,
    description:
      'For retail chains requiring unlimited branches, white-glove CSV onboarding, and dedicated SLA.',
    maxBranchesAllowed: 999,
    maxCashierLogins: 999,
    maxSkus: 999999,
    featureFlags: {
      has_expiry_guardrails: true,
      has_imei_tracking: true,
      has_ai_sentinel: true,
      has_multi_branch: true,
    },
    featuresList: [
      'Unlimited POS Terminals, Counters & Cashiers',
      'Unlimited Branches & Regional Wholesale Depots',
      'Full Multi-Vertical Guardrails (IMEI, Expiry, BOM)',
      '24/7 AI Autopilot Sentinel & Variance Audits',
      'Dedicated Retail Success & CSV Migration Engineer',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  },
];

/**
 * Strictly checks whether a given user role is permitted to access `/app/agent/*` or `agent_portal`.
 * Only `sales_agent` and `paysyncos_internal_admin` are allowed.
 */
export function isAuthorizedForAgentPortal(role?: StaffRole | string | null): boolean {
  return role === 'sales_agent' || role === 'paysyncos_internal_admin';
}

/**
 * Generates human-readable feature bullet items from a PublishedSubscriptionPlan's numeric limits and feature flags.
 */
export function buildPlanDynamicFeatureBullets(plan: PublishedSubscriptionPlan): string[] {
  const branchesLabel =
    plan.maxBranchesAllowed >= 100
      ? 'Unlimited Branches & Regional Depots'
      : plan.maxBranchesAllowed === 1
      ? `1 Store Branch & up to ${plan.maxCashierLogins} Cashier Logins`
      : `Up to ${plan.maxBranchesAllowed} Branches & ${plan.maxCashierLogins} Cashier Logins`;

  const skusLabel =
    plan.maxSkus >= 100000
      ? 'Unlimited Inventory SKUs & Bulk CSV Import'
      : `Up to ${plan.maxSkus.toLocaleString()} SKUs & Bulk CSV Import`;

  const bullets: string[] = [branchesLabel, skusLabel];

  if (plan.featureFlags.has_expiry_guardrails && plan.featureFlags.has_imei_tracking) {
    bullets.push('Expiry Lockouts, 15-Digit IMEI Capture & Recipe BOM');
  } else if (plan.featureFlags.has_expiry_guardrails) {
    bullets.push('FEFO Batch & Expiry Lockout Guardrails');
  } else if (plan.featureFlags.has_imei_tracking) {
    bullets.push('15-Digit IMEI & Serial Warranty Tracking');
  } else {
    bullets.push('Bring Your Own POS Terminal (BYOT) & Thermal Printing');
  }

  if (plan.featureFlags.has_ai_sentinel) {
    bullets.push('AI Autopilot Sentinel & Anomaly Watchtower');
  } else {
    bullets.push('Offline-First Local Vault Resilience');
  }

  if (plan.featureFlags.has_multi_branch) {
    bullets.push('Multi-Branch Switching & Consolidated P&L');
  }

  return bullets;
}

/**
 * Updates a single plan inside the draft plans list and recomputes its dynamic feature bullets.
 */
export function updateDraftSubscriptionPlan(
  plans: PublishedSubscriptionPlan[],
  planId: DynamicPlanId,
  updates: Partial<Omit<PublishedSubscriptionPlan, 'id' | 'featureFlags'>> & {
    featureFlags?: Partial<PlanFeatureFlags>;
  },
  nowIso = new Date().toISOString()
): PublishedSubscriptionPlan[] {
  return plans.map((plan) => {
    if (plan.id !== planId) return plan;
    const mergedFlags: PlanFeatureFlags = {
      ...plan.featureFlags,
      ...(updates.featureFlags || {}),
    };
    const nextPlan: PublishedSubscriptionPlan = {
      ...plan,
      ...updates,
      monthlyPriceNgn:
        updates.monthlyPriceNgn !== undefined
          ? Math.max(0, Number(updates.monthlyPriceNgn) || 0)
          : plan.monthlyPriceNgn,
      annualPriceNgn:
        updates.annualPriceNgn !== undefined
          ? Math.max(0, Number(updates.annualPriceNgn) || 0)
          : plan.annualPriceNgn,
      maxBranchesAllowed:
        updates.maxBranchesAllowed !== undefined
          ? Math.max(1, Number(updates.maxBranchesAllowed) || 1)
          : plan.maxBranchesAllowed,
      maxCashierLogins:
        updates.maxCashierLogins !== undefined
          ? Math.max(1, Number(updates.maxCashierLogins) || 1)
          : plan.maxCashierLogins,
      maxSkus:
        updates.maxSkus !== undefined
          ? Math.max(1, Number(updates.maxSkus) || 1)
          : plan.maxSkus,
      featureFlags: mergedFlags,
      updatedAtIso: nowIso,
    };
    nextPlan.featuresList = buildPlanDynamicFeatureBullets(nextPlan);
    return nextPlan;
  });
}

export interface SuperAdminTierChangeInput {
  targetPackage: 'FreeTrial' | 'Starter' | 'Growth' | 'Enterprise';
  status?: TenantMerchant['status'];
  extendDays?: number;
  branchesCountOverride?: number;
  customRenewalDate?: string;
}

/**
 * Applies a Super Admin tier change / trial extension to a merchant tenant and computes the synced SubscriptionDetails.
 */
export function applySuperAdminMerchantTierChange(
  tenant: TenantMerchant,
  change: SuperAdminTierChangeInput,
  publishedPlans: PublishedSubscriptionPlan[] = DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS,
  nowMs = Date.now()
): {
  updatedTenant: TenantMerchant;
  syncedSubscriptionPatch: Partial<SubscriptionDetails>;
} {
  const isFreeTrialPackage = change.targetPackage === 'FreeTrial';
  const nextSubscriptionTier: SubscriptionTier = isFreeTrialPackage
    ? 'Starter'
    : (change.targetPackage as SubscriptionTier);

  const nextStatus: TenantMerchant['status'] =
    change.status || (isFreeTrialPackage ? 'Trial' : 'Active');

  const planLookupId: DynamicPlanId =
    change.targetPackage === 'FreeTrial'
      ? 'free_trial'
      : change.targetPackage === 'Starter'
      ? 'lite'
      : change.targetPackage === 'Growth'
      ? 'pro'
      : 'enterprise';

  const matchedPlan =
    publishedPlans.find((p) => p.id === planLookupId) ||
    DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS[1];

  const daysToAdd = change.extendDays ?? (isFreeTrialPackage ? 30 : 30);
  const newExpiresAt = nowMs + daysToAdd * 24 * 60 * 60 * 1000;
  const formattedRenewal =
    change.customRenewalDate ||
    new Date(newExpiresAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const branchesCount =
    change.branchesCountOverride ??
    (nextSubscriptionTier === 'Starter'
      ? 1
      : nextSubscriptionTier === 'Growth'
      ? Math.max(2, Math.min(5, matchedPlan.maxBranchesAllowed))
      : Math.max(5, Math.min(20, matchedPlan.maxBranchesAllowed)));

  const updatedTenant: TenantMerchant = {
    ...tenant,
    subscriptionTier: nextSubscriptionTier,
    status: nextStatus,
    branchesCount,
    renewalDate: formattedRenewal,
    isFreeTrialPlan: isFreeTrialPackage,
  };

  const syncedSubscriptionPatch: Partial<SubscriptionDetails> = {
    tier: nextSubscriptionTier,
    status:
      nextStatus === 'Trial'
        ? 'trial'
        : nextStatus === 'Active'
        ? 'active'
        : nextStatus === 'Suspended'
        ? 'expired'
        : 'past_due',
    monthlyPrice: matchedPlan.monthlyPriceNgn,
    branchesIncluded: matchedPlan.maxBranchesAllowed,
    terminalsIncluded: matchedPlan.maxCashierLogins,
    expiresAt: newExpiresAt,
  };

  return {
    updatedTenant,
    syncedSubscriptionPatch,
  };
}

/**
 * Updates a merchant tenant's business details or active/suspended status.
 */
export function applySuperAdminMerchantDetailsUpdate(
  tenant: TenantMerchant,
  updates: {
    businessName?: string;
    ownerName?: string;
    ownerPhone?: string;
    ownerEmail?: string;
    location?: string;
    branchesCount?: number;
    terminalsCount?: number;
    status?: TenantMerchant['status'];
  }
): TenantMerchant {
  return {
    ...tenant,
    businessName: updates.businessName !== undefined ? updates.businessName.trim() || tenant.businessName : tenant.businessName,
    ownerName: updates.ownerName !== undefined ? updates.ownerName.trim() || tenant.ownerName : tenant.ownerName,
    ownerPhone: updates.ownerPhone !== undefined ? updates.ownerPhone.trim() || tenant.ownerPhone : tenant.ownerPhone,
    ownerEmail: updates.ownerEmail !== undefined ? updates.ownerEmail.trim() : tenant.ownerEmail,
    location: updates.location !== undefined ? updates.location.trim() || tenant.location : tenant.location,
    branchesCount: updates.branchesCount !== undefined ? Math.max(1, Number(updates.branchesCount) || 1) : tenant.branchesCount,
    terminalsCount: updates.terminalsCount !== undefined ? Math.max(1, Number(updates.terminalsCount) || 1) : tenant.terminalsCount,
    status: updates.status !== undefined ? updates.status : tenant.status,
  };
}
