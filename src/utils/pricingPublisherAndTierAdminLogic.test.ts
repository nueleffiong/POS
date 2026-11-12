import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isAuthorizedForAgentPortal,
  DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS,
  updateDraftSubscriptionPlan,
  applySuperAdminMerchantTierChange,
  applySuperAdminMerchantDetailsUpdate,
} from './pricingPublisherAndTierAdminLogic';
import { TenantMerchant } from '../types/paysync';

describe('Agent Portal Security Restriction, Merchant Tier Management & Dynamic Pricing Publisher', () => {
  it('strictly restricts Agent Portal access to sales_agent and paysyncos_internal_admin', () => {
    assert.equal(isAuthorizedForAgentPortal('sales_agent'), true);
    assert.equal(isAuthorizedForAgentPortal('paysyncos_internal_admin'), true);
    assert.equal(isAuthorizedForAgentPortal('owner'), false);
    assert.equal(isAuthorizedForAgentPortal('manager'), false);
    assert.equal(isAuthorizedForAgentPortal('supervisor'), false);
    assert.equal(isAuthorizedForAgentPortal('cashier'), false);
    assert.equal(isAuthorizedForAgentPortal(null), false);
  });

  it('updates draft subscription plan pricing, limits, and feature flags dynamically', () => {
    const updatedPlans = updateDraftSubscriptionPlan(
      DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS,
      'lite',
      {
        planName: 'Lite Retail Plan',
        monthlyPriceNgn: 7500,
        annualPriceNgn: 75000,
        maxBranchesAllowed: 2,
        maxCashierLogins: 4,
        maxSkus: 500,
        featureFlags: {
          has_expiry_guardrails: true,
        },
      }
    );

    const lite = updatedPlans.find((p) => p.id === 'lite');
    assert.ok(lite);
    assert.equal(lite.planName, 'Lite Retail Plan');
    assert.equal(lite.monthlyPriceNgn, 7500);
    assert.equal(lite.annualPriceNgn, 75000);
    assert.equal(lite.maxBranchesAllowed, 2);
    assert.equal(lite.maxCashierLogins, 4);
    assert.equal(lite.maxSkus, 500);
    assert.equal(lite.featureFlags.has_expiry_guardrails, true);
    assert.ok(
      lite.featuresList.some((f) => f.includes('Up to 2 Branches & 4 Cashier Logins'))
    );
  });

  it('upgrades or extends a merchant subscription tier and computes synced billing state', () => {
    const sampleTenant: TenantMerchant = {
      id: 'ten-1',
      businessName: 'Eko Mega Supermarket',
      location: 'Ikeja, Lagos',
      state: 'Lagos',
      ownerName: 'Chief Emeka',
      ownerPhone: '08030001111',
      subscriptionTier: 'Starter',
      terminalsCount: 2,
      monthlyGmv: 8500000,
      status: 'Active',
      joinedDate: 'Jan 2026',
      moniepointBound: true,
      opayBound: true,
    };

    const { updatedTenant, syncedSubscriptionPatch } = applySuperAdminMerchantTierChange(
      sampleTenant,
      {
        targetPackage: 'Growth',
        status: 'Active',
        extendDays: 30,
      }
    );

    assert.equal(updatedTenant.subscriptionTier, 'Growth');
    assert.equal(updatedTenant.status, 'Active');
    assert.equal(syncedSubscriptionPatch.tier, 'Growth');
    assert.equal(syncedSubscriptionPatch.monthlyPrice, 15000);
    assert.equal(syncedSubscriptionPatch.status, 'active');

    const edited = applySuperAdminMerchantDetailsUpdate(updatedTenant, {
      businessName: 'Eko Mega Flagship Mart',
      status: 'Suspended',
    });
    assert.equal(edited.businessName, 'Eko Mega Flagship Mart');
    assert.equal(edited.status, 'Suspended');
  });
});
