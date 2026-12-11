import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBSCRIPTION_REQUIRED_BANNER_MESSAGE,
  containsRawRouteInUiLabel,
  evaluateProtectedRouteGuard,
  getTierFeatureEntitlements,
  getTrialCountdownState,
} from './routeAndTierGuardLogic';

describe('Route Guards, Subscription Entitlements & Clean UI Labels', () => {
  it('redirects unsubscribed or expired users from /app/pos and /app/dashboard/* to /app/billing with required banner', () => {
    const now = 1_700_000_000_000;
    const posAttempt = evaluateProtectedRouteGuard({
      route: '/app/pos',
      activeModule: 'cashier',
      userRole: 'owner',
      subscriptionStatus: 'past_due',
      subscriptionExpiresAt: now - 10_000,
      nowMs: now,
    });

    assert.equal(posAttempt.allowed, false);
    assert.equal(posAttempt.redirectTo, '/app/billing');
    assert.equal(posAttempt.fallbackModule, 'billing');
    assert.equal(posAttempt.bannerMessage, SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);

    const activeTrialAttempt = evaluateProtectedRouteGuard({
      route: '/app/dashboard/inventory',
      activeModule: 'inventory',
      userRole: 'owner',
      subscriptionStatus: 'trial',
      subscriptionExpiresAt: now + 30 * 86_400_000,
      nowMs: now,
    });
    assert.equal(activeTrialAttempt.allowed, true);
  });

  it('blocks all workspace access once the 30-day free trial expires until payment is completed', () => {
    const signupAt = 1_700_000_000_000;
    const trialEndsAt = signupAt + 30 * 86_400_000;

    // Day 28 (still active, expiring soon prompt shown)
    const day28State = getTrialCountdownState({
      status: 'trial',
      expiresAt: trialEndsAt,
      nowMs: signupAt + 28 * 86_400_000,
    });
    assert.equal(day28State.isExpired, false);
    assert.equal(day28State.daysRemaining, 2);
    assert.equal(day28State.isExpiringSoon, true);
    assert.equal(day28State.shouldShowTrialPromptBanner, true);

    // Day 31 (trial expired -> POS, Dashboard, Finance all blocked & redirected to billing)
    const day31Ms = signupAt + 31 * 86_400_000;
    const day31State = getTrialCountdownState({
      status: 'trial',
      expiresAt: trialEndsAt,
      nowMs: day31Ms,
    });
    assert.equal(day31State.isExpired, true);
    assert.equal(day31State.daysRemaining, 0);

    for (const [route, activeModule] of [
      ['/app/pos', 'cashier'],
      ['/app/dashboard', 'owner'],
      ['/finance/invoices', 'invoices_hub'],
      ['/workspace/branches', 'branches_hub'],
    ] as const) {
      const blocked = evaluateProtectedRouteGuard({
        route,
        activeModule,
        userRole: 'owner',
        subscriptionStatus: 'trial',
        subscriptionExpiresAt: trialEndsAt,
        nowMs: day31Ms,
      });
      assert.equal(blocked.allowed, false);
      assert.equal(blocked.redirectTo, '/app/billing');
      assert.equal(blocked.fallbackModule, 'billing');
      assert.equal(blocked.bannerMessage, SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
    }

    // Billing route remains open so merchant can pay
    const billingRoute = evaluateProtectedRouteGuard({
      route: '/app/billing',
      activeModule: 'billing',
      userRole: 'owner',
      subscriptionStatus: 'expired',
      subscriptionExpiresAt: trialEndsAt,
      nowMs: day31Ms,
    });
    assert.equal(billingRoute.allowed, true);

    // After payment -> unlocked
    const unlockedAttempt = evaluateProtectedRouteGuard({
      route: '/app/pos',
      activeModule: 'cashier',
      userRole: 'owner',
      subscriptionStatus: 'active',
      subscriptionExpiresAt: day31Ms + 30 * 86_400_000,
      nowMs: day31Ms,
    });
    assert.equal(unlockedAttempt.allowed, true);
  });

  it('blocks standard merchants from /app/admin/* and only allows paysyncos_internal_admin', () => {
    const merchantAttempt = evaluateProtectedRouteGuard({
      route: '/app/admin',
      activeModule: 'superadmin',
      userRole: 'owner',
      subscriptionStatus: 'active',
      subscriptionExpiresAt: Date.now() + 86_400_000,
    });
    assert.equal(merchantAttempt.allowed, false);
    assert.equal(merchantAttempt.isRestrictedSuperAdmin404, true);

    const internalAdminAttempt = evaluateProtectedRouteGuard({
      route: '/app/admin',
      activeModule: 'superadmin',
      userRole: 'paysyncos_internal_admin',
      subscriptionStatus: 'active',
      subscriptionExpiresAt: Date.now() + 86_400_000,
    });
    assert.equal(internalAdminAttempt.allowed, true);
  });

  it('enforces Lite Plan (₦6,500/mo) vs Pro/Enterprise feature entitlements accurately', () => {
    const lite = getTierFeatureEntitlements('Starter');
    assert.equal(lite.monthlyPriceNaira, 6500);
    assert.equal(lite.maxBranches, 1);
    assert.equal(lite.maxCashierLogins, 2);
    assert.equal(lite.maxSkus, 300);
    assert.equal(lite.allowAiSentinel, false);
    assert.equal(lite.allowHrPayroll, false);
    assert.equal(lite.allowMultiBranchSwitching, false);
    assert.equal(lite.allowAdvancedMultiVerticalGuardrails, false);

    const pro = getTierFeatureEntitlements('Growth');
    assert.equal(pro.monthlyPriceNaira, 15000);
    assert.equal(pro.allowAiSentinel, true);
    assert.equal(pro.allowHrPayroll, true);
    assert.equal(pro.allowMultiBranchSwitching, true);
    assert.equal(pro.allowAdvancedMultiVerticalGuardrails, true);
  });

  it('detects raw slash-prefixed route paths in UI labels', () => {
    assert.equal(containsRawRouteInUiLabel('Cashier POS (/app/pos)'), true);
    assert.equal(containsRawRouteInUiLabel('Manage via /app/dashboard/branches'), true);
    assert.equal(containsRawRouteInUiLabel('Manage in Branch Settings'), false);
    assert.equal(containsRawRouteInUiLabel('₦15,000/mo per branch'), false);
  });
});
