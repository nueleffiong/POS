import { ActiveModule, AppRoute, StaffRole, SubscriptionTier } from '../types/paysync';

export const SUBSCRIPTION_REQUIRED_BANNER_MESSAGE =
  'Your 30-day free trial has ended. Workspace access is locked until you complete a subscription payment.';

export interface TierEntitlements {
  tierKey: SubscriptionTier;
  displayName: string;
  monthlyPriceNaira: number;
  maxBranches: number;
  maxCashierLogins: number;
  maxSkus: number;
  allowAiSentinel: boolean;
  allowHrPayroll: boolean;
  allowMultiBranchSwitching: boolean;
  allowAdvancedMultiVerticalGuardrails: boolean; // Expiry lockouts, IMEI capture, Recipe BOM depletion
  upgradeBadgeText?: string;
}

export const TIER_ENTITLEMENTS: Record<SubscriptionTier, TierEntitlements> = {
  Starter: {
    tierKey: 'Starter',
    displayName: 'Lite Plan',
    monthlyPriceNaira: 6500,
    maxBranches: 1,
    maxCashierLogins: 2,
    maxSkus: 300,
    allowAiSentinel: false,
    allowHrPayroll: false,
    allowMultiBranchSwitching: false,
    allowAdvancedMultiVerticalGuardrails: false,
    upgradeBadgeText: 'Pro Plan Required',
  },
  Growth: {
    tierKey: 'Growth',
    displayName: 'Pro Plan',
    monthlyPriceNaira: 15000,
    maxBranches: 5,
    maxCashierLogins: 15,
    maxSkus: 10000,
    allowAiSentinel: true,
    allowHrPayroll: true,
    allowMultiBranchSwitching: true,
    allowAdvancedMultiVerticalGuardrails: true,
  },
  Enterprise: {
    tierKey: 'Enterprise',
    displayName: 'Enterprise Plan',
    monthlyPriceNaira: 45000,
    maxBranches: 999,
    maxCashierLogins: 999,
    maxSkus: 999999,
    allowAiSentinel: true,
    allowHrPayroll: true,
    allowMultiBranchSwitching: true,
    allowAdvancedMultiVerticalGuardrails: true,
  },
};

export function getTierFeatureEntitlements(tier: SubscriptionTier): TierEntitlements {
  return TIER_ENTITLEMENTS[tier] || TIER_ENTITLEMENTS.Growth;
}

export function isSuperAdminRole(role?: StaffRole | string | null): boolean {
  return role === 'paysyncos_internal_admin';
}

export function isSuperAdminRouteOrModule(
  route: AppRoute | string,
  module?: ActiveModule
): boolean {
  if (
    route.startsWith('/app/admin') ||
    route === '/app/dashboard/admin/agents' ||
    module === 'superadmin' ||
    module === 'admin_agents' ||
    module === 'admin'
  ) {
    return true;
  }
  return false;
}

export function isSubscriptionActiveOrTrial(params: {
  status: 'active' | 'trial' | 'expiring' | 'past_due' | 'expired' | string;
  expiresAt: number;
  nowMs?: number;
}): boolean {
  const now = params.nowMs ?? Date.now();
  if (params.status === 'past_due' || params.status === 'expired') {
    return false;
  }
  if (params.expiresAt <= now) {
    return false;
  }
  return (
    params.status === 'active' ||
    params.status === 'trial' ||
    params.status === 'expiring'
  );
}

export interface TrialCountdownState {
  isTrial: boolean;
  isExpired: boolean;
  isExpiringSoon: boolean;
  daysRemaining: number;
  hoursRemaining: number;
  shouldShowTrialPromptBanner: boolean;
}

export function getTrialCountdownState(params: {
  status: 'active' | 'trial' | 'expiring' | 'past_due' | 'expired' | string;
  expiresAt: number;
  nowMs?: number;
}): TrialCountdownState {
  const now = params.nowMs ?? Date.now();
  const isTrial = params.status === 'trial' || params.status === 'expiring';
  const isExpired = !isSubscriptionActiveOrTrial({
    status: params.status,
    expiresAt: params.expiresAt,
    nowMs: now,
  });
  const msRemaining = Math.max(0, params.expiresAt - now);
  const daysRemaining = isExpired ? 0 : Math.max(1, Math.ceil(msRemaining / 86_400_000));
  const hoursRemaining = isExpired ? 0 : Math.max(1, Math.ceil(msRemaining / 3_600_000));
  const isExpiringSoon = !isExpired && isTrial && daysRemaining <= 5;
  const shouldShowTrialPromptBanner = !isExpired && isTrial;

  return {
    isTrial,
    isExpired,
    isExpiringSoon,
    daysRemaining,
    hoursRemaining,
    shouldShowTrialPromptBanner,
  };
}

export interface ProtectedRouteEvaluation {
  allowed: boolean;
  redirectTo?: AppRoute;
  fallbackModule?: ActiveModule;
  bannerMessage?: string;
  isRestrictedSuperAdmin404?: boolean;
  isRestrictedAgentPortal403?: boolean;
}

export function evaluateProtectedRouteGuard(params: {
  route: AppRoute | string;
  activeModule: ActiveModule;
  userRole?: StaffRole | string | null;
  subscriptionStatus: string;
  subscriptionExpiresAt: number;
  nowMs?: number;
}): ProtectedRouteEvaluation {
  const {
    route,
    activeModule,
    userRole,
    subscriptionStatus,
    subscriptionExpiresAt,
    nowMs,
  } = params;

  // 1. Strict Agent Portal Role Access Isolation:
  // Restricted strictly to auth.user.role === 'sales_agent' or 'paysyncos_internal_admin'
  const isAgentRoute = route.startsWith('/app/agent') || activeModule === 'agent_portal';
  if (isAgentRoute) {
    if (userRole !== 'sales_agent' && userRole !== 'paysyncos_internal_admin') {
      return {
        allowed: false,
        redirectTo: '/app/dashboard',
        fallbackModule: 'owner',
        isRestrictedAgentPortal403: true,
        bannerMessage:
          '403 Forbidden — Access Restricted: The Sales Agent Portal is strictly isolated to authenticated Sales Agents and PaySyncOS Internal Super Admins.',
      };
    }
    return { allowed: true };
  }

  // 2. Public & Onboarding routes are always accessible without subscription lock
  if (
    route === '/' ||
    route === '/landing' ||
    route === '/register' ||
    route === '/onboarding' ||
    route === '/app/login' ||
    route === '/app/signup' ||
    route === '/app/forgot-password' ||
    route.startsWith('/store/') ||
    route.startsWith('/mbite/') ||
    activeModule === 'public_storefront'
  ) {
    return { allowed: true };
  }

  // 3. Super Admin Isolation (/app/admin/* and superadmin/admin_agents modules)
  if (isSuperAdminRouteOrModule(route, activeModule)) {
    if (!isSuperAdminRole(userRole)) {
      return {
        allowed: false,
        redirectTo: '/app/dashboard',
        fallbackModule: 'owner',
        isRestrictedSuperAdmin404: true,
        bannerMessage:
          '404 Not Found — Internal Super Admin privileges are required to view platform administration.',
      };
    }
    return { allowed: true };
  }

  // 3. Billing screen itself is always accessible so unsubscribed users can renew/subscribe
  if (
    route === '/app/billing' ||
    route === '/app/dashboard/settings/billing' ||
    activeModule === 'billing'
  ) {
    return { allowed: true };
  }

  // 4. Protected Dashboard, POS & Back-Office routes require an active subscription or non-expired 30-day free trial
  const isProtectedWorkspace =
    route === '/app/pos' ||
    route.startsWith('/app/pos/') ||
    route.startsWith('/pos/') ||
    route.startsWith('/app/dashboard') ||
    route.startsWith('/workspace/') ||
    route.startsWith('/inventory/') ||
    route.startsWith('/finance/') ||
    route === '/dashboard' ||
    activeModule !== 'landing';

  if (isProtectedWorkspace) {
    const hasActiveSub = isSubscriptionActiveOrTrial({
      status: subscriptionStatus,
      expiresAt: subscriptionExpiresAt,
      nowMs,
    });

    if (!hasActiveSub) {
      return {
        allowed: false,
        redirectTo: '/app/billing',
        fallbackModule: 'billing',
        bannerMessage: SUBSCRIPTION_REQUIRED_BANNER_MESSAGE,
      };
    }
  }

  return { allowed: true };
}

/**
 * Checks whether a visible UI label string contains any raw slash-prefixed route paths (e.g. /app/pos, /app/dashboard/branches).
 */
export function containsRawRouteInUiLabel(text: string): boolean {
  if (!text) return false;
  return /(^|\s|\(|`)\/(app|register|onboarding|sw\.js)(\b|\/)/i.test(text);
}
