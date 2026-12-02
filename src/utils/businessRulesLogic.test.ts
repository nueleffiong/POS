import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultBusinessRules,
  buildGiftCardPreviewCode,
  calculateLoyaltyEarnedWithRules,
  deriveDefaultGiftCardPrefix,
  evaluateCustomerLoyaltyTier,
  evaluateHighTicketCustomerRule,
  evaluateReturnWindowPolicy,
  resolveCombinedCartDiscounts,
  resolveEffectiveBusinessRules,
  validateGiftCardIssueAmount,
} from './businessRulesLogic';

test('derives clean gift card prefix and builds currency-aware default rules per business', () => {
  assert.equal(deriveDefaultGiftCardPrefix('beco pharm'), 'BECO');
  assert.equal(deriveDefaultGiftCardPrefix('Ukana Supermarket'), 'UKANA');

  const ngnRules = buildDefaultBusinessRules({
    businessName: 'Eko Mega Supermarket Ltd',
    currencyCode: 'NGN',
    businessType: 'supermarket',
  });
  const usdRules = buildDefaultBusinessRules({
    businessName: 'Beco Pharmacy',
    currencyCode: 'USD',
    businessType: 'pharmacy',
  });

  assert.equal(ngnRules.giftCards.codePrefix, 'EKO');
  assert.equal(usdRules.giftCards.codePrefix, 'BECO');
  assert.equal(usdRules.posGuardrails.returnWindowDays, 7);
  assert.equal(ngnRules.posGuardrails.returnWindowDays, 14);
  assert.ok(ngnRules.giftCards.minIssueAmount > usdRules.giftCards.minIssueAmount);
  assert.equal(buildGiftCardPreviewCode('beco', '8492-X7'), 'BECO-8492-X7');
});

test('enforces manual discount toggle, wholesale restriction, stacking policies, and hard cart cap', () => {
  const baseRules = buildDefaultBusinessRules({
    businessName: 'Test Store',
    currencyCode: 'USD',
  });

  // 1. Best single only: picks higher of manual (50) vs promo (80)
  const bestSingle = resolveCombinedCartDiscounts({
    cartSubtotal: 500,
    rawManualDiscount: 50,
    rawPromoDiscount: 80,
    priceTier: 'retail',
    rules: {
      ...baseRules,
      discountsAndCampaigns: {
        ...baseRules.discountsAndCampaigns,
        stackingPolicy: 'best_single_only',
        maxTotalCartDiscountPercent: 30,
      },
    },
  });
  assert.equal(bestSingle.effectiveManualDiscount, 0);
  assert.equal(bestSingle.effectivePromoDiscount, 80);
  assert.ok(bestSingle.stackingNotice?.includes('Best single discount'));

  // 2. Campaign blocks manual even if manual is larger
  const blocksManual = resolveCombinedCartDiscounts({
    cartSubtotal: 500,
    rawManualDiscount: 100,
    rawPromoDiscount: 40,
    priceTier: 'retail',
    rules: {
      ...baseRules,
      discountsAndCampaigns: {
        ...baseRules.discountsAndCampaigns,
        stackingPolicy: 'campaign_blocks_manual',
        maxTotalCartDiscountPercent: 30,
      },
    },
  });
  assert.equal(blocksManual.effectiveManualDiscount, 0);
  assert.equal(blocksManual.effectivePromoDiscount, 40);

  // 3. Allow stacking up to hard cap (25% of 400 = 100 max)
  const capped = resolveCombinedCartDiscounts({
    cartSubtotal: 400,
    rawManualDiscount: 60,
    rawPromoDiscount: 70,
    priceTier: 'retail',
    rules: {
      ...baseRules,
      discountsAndCampaigns: {
        ...baseRules.discountsAndCampaigns,
        stackingPolicy: 'allow_stacking',
        maxTotalCartDiscountPercent: 25,
      },
    },
  });
  assert.equal(capped.capApplied, true);
  assert.equal(capped.totalDiscountAmount, 100);

  // 4. Wholesale disables discounts when allowDiscountsOnWholesale === false
  const wholesaleBlocked = resolveCombinedCartDiscounts({
    cartSubtotal: 500,
    rawManualDiscount: 50,
    rawPromoDiscount: 50,
    promoEligibleTier: 'all',
    priceTier: 'wholesale',
    rules: baseRules,
  });
  assert.equal(wholesaleBlocked.totalDiscountAmount, 0);
  assert.equal(wholesaleBlocked.wholesaleDisabledNotice, 'Discounts disabled on wholesale pricing');
});

test('computes dynamic loyalty tiers and earning rules including wholesale and discounted toggles', () => {
  const rules = buildDefaultBusinessRules({
    businessName: 'Beco Pharm',
    currencyCode: 'KES',
  });
  rules.loyalty.spendAmountPerPoint = 100;
  rules.loyalty.pointsEarnedPerUnit = 2;
  rules.loyalty.tiers = { silverMinSpend: 20000, vipMinSpend: 100000, vipPointsMultiplier: 2 };

  assert.equal(evaluateCustomerLoyaltyTier(5000, rules.loyalty.tiers).tier, 'Regular');
  assert.equal(evaluateCustomerLoyaltyTier(25000, rules.loyalty.tiers).tier, 'Silver');
  assert.equal(evaluateCustomerLoyaltyTier(120000, rules.loyalty.tiers).tier, 'VIP');

  // VIP earns 2 pts per 100 * 2x VIP multiplier on 1000 = 40 pts
  const vipEarn = calculateLoyaltyEarnedWithRules({
    netPaidAmount: 1000,
    rules,
    priceTier: 'retail',
    customerTotalSpend: 150000,
  });
  assert.equal(vipEarn.pointsEarned, 40);

  // Wholesale blocked when earnOnWholesaleOrders === false
  const wholesaleEarn = calculateLoyaltyEarnedWithRules({
    netPaidAmount: 5000,
    rules,
    priceTier: 'wholesale',
  });
  assert.equal(wholesaleEarn.pointsEarned, 0);

  // Disabled loyalty program earns 0
  const disabledRules = resolveEffectiveBusinessRules({
    id: 'biz-x',
    name: 'X',
    domain: 'x.com',
    businessType: 'pharmacy',
    categories: [],
    brands: [],
    defaultBranchId: 'b1',
    countryCode: 'KE',
    currencyCode: 'KES',
    dateFormat: 'DD/MM/YYYY',
    paperSize: 'A4',
    taxLabel: 'VAT',
    taxIdLabel: 'KRA PIN',
    taxRatePercent: 16,
    taxMode: 'exclusive',
    rules: {
      ...rules,
      loyalty: { ...rules.loyalty, enabled: false },
    },
  });
  assert.equal(
    calculateLoyaltyEarnedWithRules({ netPaidAmount: 5000, rules: disabledRules }).pointsEarned,
    0
  );
});

test('evaluates return window, high-ticket customer rule, and gift card issue min/max limits', () => {
  const rules = buildDefaultBusinessRules({ businessName: 'Eko Mart', currencyCode: 'USD' });
  rules.posGuardrails.returnWindowDays = 10;
  rules.posGuardrails.requireCustomerAboveAmount = 500;
  rules.giftCards.minIssueAmount = 25;
  rules.giftCards.maxIssueAmount = 500;

  const now = Date.now();
  const within = evaluateReturnWindowPolicy(now - 3 * 86400000, 10, now);
  assert.equal(within.isOutsideWindow, false);
  const outside = evaluateReturnWindowPolicy(now - 15 * 86400000, 10, now);
  assert.equal(outside.isOutsideWindow, true);
  assert.ok(outside.warningMessage?.includes('Manager PIN'));

  const fmt = (n: number) => `$${n.toFixed(2)}`;
  const highBlocked = evaluateHighTicketCustomerRule({
    cartTotal: 650,
    rules,
    customerName: 'Walk-In Customer',
    customerPhone: '',
    formatFn: fmt,
  });
  assert.equal(highBlocked.blocked, true);

  const highAllowed = evaluateHighTicketCustomerRule({
    cartTotal: 650,
    rules,
    customerName: 'Ada Obi',
    customerPhone: '08012345678',
    formatFn: fmt,
  });
  assert.equal(highAllowed.blocked, false);

  assert.equal(validateGiftCardIssueAmount({ amount: 10, rules, formatFn: fmt }).valid, false);
  assert.equal(validateGiftCardIssueAmount({ amount: 1000, rules, formatFn: fmt }).valid, false);
  assert.equal(validateGiftCardIssueAmount({ amount: 100, rules, formatFn: fmt }).valid, true);
});
