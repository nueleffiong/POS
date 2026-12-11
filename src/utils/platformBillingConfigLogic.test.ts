import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLATFORM_BILLING_CONFIG,
  validateStablecoinWalletAddress,
  buildPlatformPlanFeatureBullets,
  computePricingPublishDiff,
  calculateAnnualWith20PercentDiscount,
  resolveMerchantBillingRegion,
  getBlockExplorerTxUrl,
  isHrPayrollEnabledForTier,
} from './platformBillingConfigLogic';

describe('Platform Billing Config, Dual-Currency Publisher & Stablecoin Wallet Validation', () => {
  it('validates TRC-20, EVM (BEP-20/Base/Polygon/ERC-20), and Solana public addresses strictly', () => {
    assert.equal(
      validateStablecoinWalletAddress('TRC-20', 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE').valid,
      true
    );
    assert.equal(validateStablecoinWalletAddress('TRC-20', '0x71C7656EC7ab88b098defB751B7401B5f6d8976F').valid, false);
    assert.equal(validateStablecoinWalletAddress('TRC-20', 'Tshort').valid, false);

    assert.equal(
      validateStablecoinWalletAddress('Base', '0x71C7656EC7ab88b098defB751B7401B5f6d8976F').valid,
      true
    );
    assert.equal(
      validateStablecoinWalletAddress('Polygon', '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD').valid,
      true
    );
    assert.equal(validateStablecoinWalletAddress('ERC-20', '0x12345').valid, false);

    assert.equal(
      validateStablecoinWalletAddress('Solana', '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU').valid,
      true
    );
    assert.equal(
      validateStablecoinWalletAddress('Solana', 'word1 word2 word3 seed phrase').valid,
      false
    );
  });

  it('builds plain-English feature bullets with Unlimited quotas instead of 999 placeholders', () => {
    const enterprise = DEFAULT_PLATFORM_BILLING_CONFIG.plans.find((p) => p.id === 'enterprise')!;
    const bullets = buildPlatformPlanFeatureBullets(enterprise);

    assert.ok(bullets.some((b) => b.includes('Unlimited branches')));
    assert.ok(bullets.some((b) => b.includes('Unlimited catalog SKUs')));
    assert.ok(!bullets.some((b) => b.includes('999')));
    assert.ok(!bullets.some((b) => b.includes('Recipe BOM')));
    assert.ok(!bullets.some((b) => b.includes('Staff RBAC')));
  });

  it('computes exact NGN/USD pricing and trial policy diffs before publishing live', () => {
    const nextConfig = {
      ...DEFAULT_PLATFORM_BILLING_CONFIG,
      trialPolicy: { ...DEFAULT_PLATFORM_BILLING_CONFIG.trialPolicy, trialDays: 21 },
      plans: DEFAULT_PLATFORM_BILLING_CONFIG.plans.map((p) =>
        p.id === 'growth'
          ? { ...p, monthlyPriceNgn: 42000, monthlyPriceUsd: 55 }
          : p
      ),
    };

    const diffs = computePricingPublishDiff(DEFAULT_PLATFORM_BILLING_CONFIG, nextConfig);
    assert.ok(diffs.some((d) => d.includes('30 days → 21 days')));
    assert.ok(diffs.some((d) => d.includes('₦38,000 → ₦42,000')));
    assert.ok(diffs.some((d) => d.includes('$49 → $55')));
  });

  it('calculates 20% annual savings, geo-billing region, explorer URLs, and hrPayrollEnabled plan gating', () => {
    assert.equal(calculateAnnualWith20PercentDiscount(49), 470);
    assert.equal(calculateAnnualWith20PercentDiscount(38000), 364800);
    assert.equal(resolveMerchantBillingRegion('NG'), 'nigeria');
    assert.equal(resolveMerchantBillingRegion('US'), 'international');
    assert.equal(resolveMerchantBillingRegion('GB'), 'international');
    assert.ok(getBlockExplorerTxUrl('TRC-20', 'abc123').includes('tronscan.org'));
    assert.ok(getBlockExplorerTxUrl('Base', '0xabc').includes('basescan.org'));

    assert.equal(isHrPayrollEnabledForTier(DEFAULT_PLATFORM_BILLING_CONFIG, 'Starter'), false);
    assert.equal(isHrPayrollEnabledForTier(DEFAULT_PLATFORM_BILLING_CONFIG, 'Growth'), true);
    assert.equal(isHrPayrollEnabledForTier(DEFAULT_PLATFORM_BILLING_CONFIG, 'Enterprise'), true);

    const toggledStarterOn = {
      ...DEFAULT_PLATFORM_BILLING_CONFIG,
      plans: DEFAULT_PLATFORM_BILLING_CONFIG.plans.map((p) =>
        p.id === 'starter'
          ? { ...p, features: { ...p.features, hrPayrollEnabled: true } }
          : p
      ),
    };
    assert.equal(isHrPayrollEnabledForTier(toggledStarterOn, 'Starter'), true);
  });
});
