import {
  BusinessEntity,
  BusinessLoyaltyConfig,
  BusinessRulesConfig,
  BusinessVerticalType,
  LoyaltyCampaign,
} from '../types/paysync';

/**
 * Derives a clean 3-6 character uppercase code prefix from a business name
 * (e.g., "beco pharm" -> "BECO", "Eko Mega Supermarket Ltd" -> "EKO", "Ukana Mart" -> "UKANA").
 */
export function deriveDefaultGiftCardPrefix(businessName?: string): string {
  const cleaned = (businessName || 'MBITE')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim();
  const firstWord = cleaned.split(/\s+/).find((w) => w.length >= 2) || 'MBITE';
  return firstWord.slice(0, 6);
}

/**
 * Generates a realistic live preview gift card code using the configured prefix
 * (e.g., "BECO-8492-X7").
 */
export function buildGiftCardPreviewCode(prefix: string, randomSeed?: string): string {
  const safePrefix =
    (prefix || 'MBITE')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 8) || 'MBITE';
  if (randomSeed) {
    return `${safePrefix}-${randomSeed}`;
  }
  const num = Math.floor(1000 + Math.random() * 9000);
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = letters[Math.floor(Math.random() * letters.length)];
  const d2 = Math.floor(2 + Math.random() * 8);
  return `${safePrefix}-${num}-${c1}${d2}`;
}

/**
 * Currency-aware scaling factor so default thresholds (loyalty spend unit, gift card min/max,
 * Silver/VIP tiers) feel realistic in NGN, KES, USD, GBP, EUR, AED, JPY, etc.
 */
function getCurrencyScaleFactor(currencyCode?: string): number {
  const code = (currencyCode || 'NGN').toUpperCase();
  if (['NGN', 'TZS', 'UGX', 'XOF', 'XAF', 'IDR', 'VND', 'COP', 'KRW'].includes(code)) {
    return 1000;
  }
  if (['KES', 'JPY', 'INR', 'PKR', 'LKR', 'PHP', 'EGP', 'THB', 'MXN', 'ZAR', 'GHS', 'MAD'].includes(code)) {
    return 100;
  }
  // USD, GBP, EUR, CAD, AUD, AED, SAR, SGD, CHF, KWD, BHD, etc.
  return 1;
}

/**
 * Builds sensible currency- and vertical-aware defaults for a business's Rules & Policies.
 */
export function buildDefaultBusinessRules(params: {
  businessName?: string;
  currencyCode?: string;
  businessType?: BusinessVerticalType;
}): BusinessRulesConfig {
  const scale = getCurrencyScaleFactor(params.currencyCode);
  const isPharmacy = params.businessType === 'pharmacy';
  const isWholesale = params.businessType === 'wholesale_fmcg';

  const spendAmountPerPoint = scale >= 1000 ? 100 : scale >= 100 ? 100 : 1;
  const pointRedemptionValue = scale >= 1000 ? 1 : scale >= 100 ? 1 : 0.05;
  const minIssueAmount = scale >= 1000 ? 1000 : scale >= 100 ? 500 : 10;
  const maxIssueAmount = scale >= 1000 ? 500000 : scale >= 100 ? 100000 : 2500;
  const silverMinSpend = scale >= 1000 ? 100000 : scale >= 100 ? 25000 : 500;
  const vipMinSpend = scale >= 1000 ? 500000 : scale >= 100 ? 100000 : 2500;

  return {
    discountsAndCampaigns: {
      allowManualDiscounts: true,
      quickDiscountPresets: isWholesale ? [2, 5, 10] : [5, 10, 15],
      cashierMaxDiscountPercent: 5,
      maxTotalCartDiscountPercent: 30,
      stackingPolicy: 'best_single_only',
      allowDiscountsOnWholesale: false,
      autoApplyBestCampaign: true,
    },
    loyalty: {
      enabled: true,
      spendAmountPerPoint,
      pointsEarnedPerUnit: 1,
      pointRedemptionValue,
      minPointsToRedeem: 50,
      maxCartPercentPayableWithPoints: 50,
      earnOnWholesaleOrders: false,
      earnOnDiscountedOrders: true,
      pointsExpiryMonths: null,
      tiers: {
        silverMinSpend,
        vipMinSpend,
        vipPointsMultiplier: 1.5,
      },
    },
    giftCards: {
      enabled: true,
      codePrefix: deriveDefaultGiftCardPrefix(params.businessName),
      minIssueAmount,
      maxIssueAmount,
      defaultExpiryDays: 365,
      allowPartialRedemption: true,
      allowTopUpReload: true,
      autoRestoreBalanceOnReturn: true,
    },
    posGuardrails: {
      pinRequiredFor: {
        discountOverCap: true,
        returnsAndRefunds: true,
        voidSale: true,
        creditLimitOverride: true,
        manualPriceEdit: true,
      },
      returnWindowDays: isPharmacy ? 7 : 14,
      allowNegativeStockSales: false,
      requireCustomerAboveAmount: null,
      posIdleLockTimeout: '15m',
    },
    invoicingRules: {
      defaultPaymentTermsDays: 14,
      autoReminderDaysBeforeDue: 3,
      autoReminderDaysAfterOverdue: [1, 7, 14],
      autoLateFeeEnabled: false,
      lateFeePercent: 2,
      lateFeeGraceDays: 7,
      defaultWhtRate: (params.currencyCode || 'NGN').toUpperCase() === 'NGN' ? 5 : 0,
      fiscalServiceId: `MBT${deriveDefaultGiftCardPrefix(params.businessName).slice(0, 3).padEnd(3, '0')}`,
    },
  };
}

/**
 * Resolves the complete, sanitized BusinessRulesConfig for an active BusinessEntity,
 * smoothly backfilling any legacy loyaltyConfig or missing nested properties.
 */
export function resolveEffectiveBusinessRules(
  business?: BusinessEntity | null
): BusinessRulesConfig {
  const defaults = buildDefaultBusinessRules({
    businessName: business?.name,
    currencyCode: business?.currencyCode,
    businessType: business?.businessType,
  });

  const existing = business?.rules;
  const legacyLoyalty = business?.loyaltyConfig;

  const rawPresets = existing?.discountsAndCampaigns?.quickDiscountPresets;
  const sanitizedPresets =
    Array.isArray(rawPresets) && rawPresets.length > 0
      ? Array.from(
          new Set(
            rawPresets
              .map((n) => Math.round(Number(n)))
              .filter((n) => Number.isFinite(n) && n > 0 && n <= 100)
          )
        )
          .sort((a, b) => a - b)
          .slice(0, 4)
      : defaults.discountsAndCampaigns.quickDiscountPresets;

  return {
    discountsAndCampaigns: {
      allowManualDiscounts:
        existing?.discountsAndCampaigns?.allowManualDiscounts ??
        defaults.discountsAndCampaigns.allowManualDiscounts,
      quickDiscountPresets: sanitizedPresets,
      cashierMaxDiscountPercent: Math.max(
        0,
        Math.min(
          100,
          Number(
            existing?.discountsAndCampaigns?.cashierMaxDiscountPercent ??
              defaults.discountsAndCampaigns.cashierMaxDiscountPercent
          )
        )
      ),
      maxTotalCartDiscountPercent: Math.max(
        1,
        Math.min(
          100,
          Number(
            existing?.discountsAndCampaigns?.maxTotalCartDiscountPercent ??
              defaults.discountsAndCampaigns.maxTotalCartDiscountPercent
          )
        )
      ),
      stackingPolicy:
        existing?.discountsAndCampaigns?.stackingPolicy ??
        defaults.discountsAndCampaigns.stackingPolicy,
      allowDiscountsOnWholesale:
        existing?.discountsAndCampaigns?.allowDiscountsOnWholesale ??
        defaults.discountsAndCampaigns.allowDiscountsOnWholesale,
      autoApplyBestCampaign:
        existing?.discountsAndCampaigns?.autoApplyBestCampaign ??
        defaults.discountsAndCampaigns.autoApplyBestCampaign,
    },
    loyalty: {
      enabled:
        existing?.loyalty?.enabled ??
        legacyLoyalty?.enabled ??
        defaults.loyalty.enabled,
      spendAmountPerPoint: Math.max(
        1,
        Number(
          existing?.loyalty?.spendAmountPerPoint ??
            legacyLoyalty?.spendUnitForOnePoint ??
            defaults.loyalty.spendAmountPerPoint
        )
      ),
      pointsEarnedPerUnit: Math.max(
        0.1,
        Number(
          existing?.loyalty?.pointsEarnedPerUnit ?? defaults.loyalty.pointsEarnedPerUnit
        )
      ),
      pointRedemptionValue: Math.max(
        0.01,
        Number(
          existing?.loyalty?.pointRedemptionValue ??
            legacyLoyalty?.pointRedemptionValue ??
            defaults.loyalty.pointRedemptionValue
        )
      ),
      minPointsToRedeem: Math.max(
        0,
        Math.floor(
          Number(
            existing?.loyalty?.minPointsToRedeem ??
              legacyLoyalty?.minPointsToRedeem ??
              defaults.loyalty.minPointsToRedeem
          )
        )
      ),
      maxCartPercentPayableWithPoints: Math.max(
        5,
        Math.min(
          100,
          Number(
            existing?.loyalty?.maxCartPercentPayableWithPoints ??
              legacyLoyalty?.maxCartRedemptionPercent ??
              defaults.loyalty.maxCartPercentPayableWithPoints
          )
        )
      ),
      earnOnWholesaleOrders:
        existing?.loyalty?.earnOnWholesaleOrders ?? defaults.loyalty.earnOnWholesaleOrders,
      earnOnDiscountedOrders:
        existing?.loyalty?.earnOnDiscountedOrders ?? defaults.loyalty.earnOnDiscountedOrders,
      pointsExpiryMonths:
        existing?.loyalty?.pointsExpiryMonths !== undefined
          ? existing.loyalty.pointsExpiryMonths
          : defaults.loyalty.pointsExpiryMonths,
      tiers: {
        silverMinSpend: Math.max(
          0,
          Number(
            existing?.loyalty?.tiers?.silverMinSpend ?? defaults.loyalty.tiers.silverMinSpend
          )
        ),
        vipMinSpend: Math.max(
          0,
          Number(existing?.loyalty?.tiers?.vipMinSpend ?? defaults.loyalty.tiers.vipMinSpend)
        ),
        vipPointsMultiplier: Math.max(
          1,
          Number(
            existing?.loyalty?.tiers?.vipPointsMultiplier ??
              defaults.loyalty.tiers.vipPointsMultiplier
          )
        ),
      },
    },
    giftCards: {
      enabled: existing?.giftCards?.enabled ?? defaults.giftCards.enabled,
      codePrefix:
        (existing?.giftCards?.codePrefix || defaults.giftCards.codePrefix)
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 8) || defaults.giftCards.codePrefix,
      minIssueAmount: Math.max(
        1,
        Number(existing?.giftCards?.minIssueAmount ?? defaults.giftCards.minIssueAmount)
      ),
      maxIssueAmount: Math.max(
        1,
        Number(existing?.giftCards?.maxIssueAmount ?? defaults.giftCards.maxIssueAmount)
      ),
      defaultExpiryDays:
        existing?.giftCards?.defaultExpiryDays !== undefined
          ? existing.giftCards.defaultExpiryDays
          : defaults.giftCards.defaultExpiryDays,
      allowPartialRedemption:
        existing?.giftCards?.allowPartialRedemption ??
        defaults.giftCards.allowPartialRedemption,
      allowTopUpReload:
        existing?.giftCards?.allowTopUpReload ?? defaults.giftCards.allowTopUpReload,
      autoRestoreBalanceOnReturn:
        existing?.giftCards?.autoRestoreBalanceOnReturn ??
        defaults.giftCards.autoRestoreBalanceOnReturn,
    },
    posGuardrails: {
      pinRequiredFor: {
        discountOverCap:
          existing?.posGuardrails?.pinRequiredFor?.discountOverCap ??
          defaults.posGuardrails.pinRequiredFor.discountOverCap,
        returnsAndRefunds:
          existing?.posGuardrails?.pinRequiredFor?.returnsAndRefunds ??
          defaults.posGuardrails.pinRequiredFor.returnsAndRefunds,
        voidSale:
          existing?.posGuardrails?.pinRequiredFor?.voidSale ??
          defaults.posGuardrails.pinRequiredFor.voidSale,
        creditLimitOverride:
          existing?.posGuardrails?.pinRequiredFor?.creditLimitOverride ??
          defaults.posGuardrails.pinRequiredFor.creditLimitOverride,
        manualPriceEdit:
          existing?.posGuardrails?.pinRequiredFor?.manualPriceEdit ??
          defaults.posGuardrails.pinRequiredFor.manualPriceEdit,
      },
      returnWindowDays: Math.max(
        0,
        Math.floor(
          Number(
            existing?.posGuardrails?.returnWindowDays ??
              defaults.posGuardrails.returnWindowDays
          )
        )
      ),
      allowNegativeStockSales:
        existing?.posGuardrails?.allowNegativeStockSales ??
        defaults.posGuardrails.allowNegativeStockSales,
      requireCustomerAboveAmount:
        existing?.posGuardrails?.requireCustomerAboveAmount !== undefined
          ? existing.posGuardrails.requireCustomerAboveAmount
          : defaults.posGuardrails.requireCustomerAboveAmount,
      posIdleLockTimeout:
        existing?.posGuardrails?.posIdleLockTimeout ??
        defaults.posGuardrails.posIdleLockTimeout ??
        '15m',
    },
    invoicingRules: {
      defaultPaymentTermsDays: Math.max(
        0,
        Math.min(
          180,
          Math.floor(
            Number(
              existing?.invoicingRules?.defaultPaymentTermsDays ??
                defaults.invoicingRules.defaultPaymentTermsDays
            )
          )
        )
      ),
      autoReminderDaysBeforeDue: Math.max(
        0,
        Math.min(
          30,
          Math.floor(
            Number(
              existing?.invoicingRules?.autoReminderDaysBeforeDue ??
                defaults.invoicingRules.autoReminderDaysBeforeDue
            )
          )
        )
      ),
      autoReminderDaysAfterOverdue:
        Array.isArray(existing?.invoicingRules?.autoReminderDaysAfterOverdue) &&
        existing.invoicingRules.autoReminderDaysAfterOverdue.length > 0
          ? Array.from(
              new Set(
                existing.invoicingRules.autoReminderDaysAfterOverdue
                  .map((d) => Math.floor(Number(d)))
                  .filter((d) => Number.isFinite(d) && d > 0 && d <= 180)
              )
            ).sort((a, b) => a - b)
          : defaults.invoicingRules.autoReminderDaysAfterOverdue,
      autoLateFeeEnabled:
        existing?.invoicingRules?.autoLateFeeEnabled ??
        defaults.invoicingRules.autoLateFeeEnabled,
      lateFeePercent: Math.max(
        0,
        Math.min(
          25,
          Number(
            existing?.invoicingRules?.lateFeePercent ?? defaults.invoicingRules.lateFeePercent
          )
        )
      ),
      lateFeeGraceDays: Math.max(
        0,
        Math.min(
          60,
          Math.floor(
            Number(
              existing?.invoicingRules?.lateFeeGraceDays ??
                defaults.invoicingRules.lateFeeGraceDays
            )
          )
        )
      ),
      defaultWhtRate: Math.max(
        0,
        Math.min(
          30,
          Number(
            existing?.invoicingRules?.defaultWhtRate ?? defaults.invoicingRules.defaultWhtRate
          )
        )
      ),
      fiscalServiceId: (
        existing?.invoicingRules?.fiscalServiceId ||
        defaults.invoicingRules.fiscalServiceId ||
        'MBT001'
      )
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 12),
    },
  };
}

/**
 * Projects BusinessRulesConfig['loyalty'] onto the legacy BusinessLoyaltyConfig shape
 * so existing loyalty helpers continue to work with zero drift.
 */
export function toLegacyBusinessLoyaltyConfig(
  rules: BusinessRulesConfig
): BusinessLoyaltyConfig {
  return {
    enabled: rules.loyalty.enabled,
    spendUnitForOnePoint: rules.loyalty.spendAmountPerPoint,
    pointRedemptionValue: rules.loyalty.pointRedemptionValue,
    minPointsToRedeem: rules.loyalty.minPointsToRedeem,
    maxCartRedemptionPercent: rules.loyalty.maxCartPercentPayableWithPoints,
  };
}

/**
 * Enforces manual + campaign stacking policy, wholesale discount toggle, and
 * hard maxTotalCartDiscountPercent ceiling on live POS carts.
 */
export function resolveCombinedCartDiscounts(params: {
  cartSubtotal: number;
  rawManualDiscount: number;
  rawPromoDiscount: number;
  promoEligibleTier?: 'all' | 'vip' | 'wholesale';
  priceTier: 'retail' | 'wholesale';
  rules: BusinessRulesConfig;
}): {
  effectiveManualDiscount: number;
  effectivePromoDiscount: number;
  totalDiscountAmount: number;
  capApplied: boolean;
  capLimitAmount: number;
  stackingNotice: string | null;
  wholesaleDisabledNotice: string | null;
} {
  const subtotal = Math.max(0, Number(params.cartSubtotal) || 0);
  const discRules = params.rules.discountsAndCampaigns;
  const maxCapPct = Math.max(1, Math.min(100, discRules.maxTotalCartDiscountPercent));
  const capLimitAmount = Math.round(((subtotal * maxCapPct) / 100) * 100) / 100;

  let manual = discRules.allowManualDiscounts ? Math.max(0, Number(params.rawManualDiscount) || 0) : 0;
  let promo = Math.max(0, Number(params.rawPromoDiscount) || 0);
  let wholesaleDisabledNotice: string | null = null;
  let stackingNotice: string | null = null;

  // Wholesale guard: block manual discounts & non-wholesale campaigns when disabled
  if (params.priceTier === 'wholesale' && !discRules.allowDiscountsOnWholesale) {
    manual = 0;
    if (params.promoEligibleTier !== 'wholesale') {
      promo = 0;
    }
    wholesaleDisabledNotice = 'Discounts disabled on wholesale pricing';
  }

  // Stacking policy between manual & campaign/promo discounts
  if (manual > 0 && promo > 0) {
    if (discRules.stackingPolicy === 'campaign_blocks_manual') {
      manual = 0;
      stackingNotice = 'Campaign active — manual discounts blocked by store policy';
    } else if (discRules.stackingPolicy === 'best_single_only') {
      if (promo >= manual) {
        manual = 0;
      } else {
        promo = 0;
      }
      stackingNotice = 'Best single discount applied — cannot stack';
    }
  }

  // Hard ceiling cap across combined manual + campaign discounts
  const rawTotal = Math.round((manual + promo) * 100) / 100;
  let capApplied = false;
  if (subtotal > 0 && rawTotal > capLimitAmount) {
    capApplied = true;
    const excess = Math.round((rawTotal - capLimitAmount) * 100) / 100;
    if (manual >= excess) {
      manual = Math.round((manual - excess) * 100) / 100;
    } else {
      const remainingExcess = Math.round((excess - manual) * 100) / 100;
      manual = 0;
      promo = Math.max(0, Math.round((promo - remainingExcess) * 100) / 100);
    }
  }

  const totalDiscountAmount = Math.round((manual + promo) * 100) / 100;

  return {
    effectiveManualDiscount: Math.round(manual * 100) / 100,
    effectivePromoDiscount: Math.round(promo * 100) / 100,
    totalDiscountAmount,
    capApplied,
    capLimitAmount,
    stackingNotice,
    wholesaleDisabledNotice,
  };
}

/**
 * Dynamically determines a customer's loyalty tier badge & earn multiplier from business rules.
 */
export function evaluateCustomerLoyaltyTier(
  totalSpend: number,
  tiers: BusinessRulesConfig['loyalty']['tiers']
): {
  tier: 'Regular' | 'Silver' | 'VIP';
  multiplier: number;
  badgeTone: 'neutral' | 'cobalt' | 'mint';
} {
  const spend = Math.max(0, Number(totalSpend) || 0);
  if (tiers.vipMinSpend > 0 && spend >= tiers.vipMinSpend) {
    return {
      tier: 'VIP',
      multiplier: Math.max(1, Number(tiers.vipPointsMultiplier) || 1),
      badgeTone: 'mint',
    };
  }
  if (tiers.silverMinSpend > 0 && spend >= tiers.silverMinSpend) {
    return {
      tier: 'Silver',
      multiplier: 1,
      badgeTone: 'cobalt',
    };
  }
  return {
    tier: 'Regular',
    multiplier: 1,
    badgeTone: 'neutral',
  };
}

/**
 * Calculates loyalty points earned on a completed order using the full BusinessRulesConfig.
 */
export function calculateLoyaltyEarnedWithRules(params: {
  netPaidAmount: number;
  rules: BusinessRulesConfig;
  priceTier?: 'retail' | 'wholesale';
  hadDiscounts?: boolean;
  customerTotalSpend?: number;
  campaigns?: LoyaltyCampaign[];
}): {
  pointsEarned: number;
  multiplierApplied: number;
  appliedCampaignId?: string;
} {
  const loyalty = params.rules.loyalty;
  if (!loyalty.enabled || params.netPaidAmount <= 0) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }
  if (params.priceTier === 'wholesale' && !loyalty.earnOnWholesaleOrders) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }
  if (params.hadDiscounts && !loyalty.earnOnDiscountedOrders) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }

  const units = Math.floor(params.netPaidAmount / Math.max(1, loyalty.spendAmountPerPoint));
  const basePoints = units * Math.max(0.1, loyalty.pointsEarnedPerUnit);
  if (basePoints <= 0) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }

  const tierInfo = evaluateCustomerLoyaltyTier(params.customerTotalSpend || 0, loyalty.tiers);
  const activeMultiplierCamp = (params.campaigns || []).find((c) => {
    const limit = Number(c.budgetLimit ?? c.budgetAllocated ?? 0);
    const used = Number(c.budgetUtilized ?? c.budgetSpent ?? 0);
    return (
      c.status === 'active' &&
      c.campaignType === 'points_multiplier' &&
      (limit <= 0 || used < limit)
    );
  });
  const campMult = activeMultiplierCamp ? Math.max(1, Number(activeMultiplierCamp.rewardValue) || 1) : 1;
  const effectiveMultiplier = Math.max(tierInfo.multiplier, campMult);

  return {
    pointsEarned: Math.round(basePoints * effectiveMultiplier),
    multiplierApplied: effectiveMultiplier,
    appliedCampaignId: activeMultiplierCamp?.id,
  };
}

/**
 * Checks whether a return is outside the configured standard return window.
 */
export function evaluateReturnWindowPolicy(
  orderCreatedAt: number,
  returnWindowDays: number,
  nowMs: number = Date.now()
): {
  daysSinceSale: number;
  isOutsideWindow: boolean;
  warningMessage?: string;
} {
  const elapsedMs = Math.max(0, nowMs - (orderCreatedAt || nowMs));
  const daysSinceSale = Math.floor(elapsedMs / 86400000);
  const isOutsideWindow = daysSinceSale > Math.max(0, returnWindowDays);
  return {
    daysSinceSale,
    isOutsideWindow,
    warningMessage: isOutsideWindow
      ? `This sale is ${daysSinceSale} days old — outside the ${returnWindowDays}-day return window. A 4-digit Manager PIN is required to proceed.`
      : undefined,
  };
}

/**
 * Checks whether a checkout cart triggers the high-ticket customer Name + Phone requirement.
 */
export function evaluateHighTicketCustomerRule(params: {
  cartTotal: number;
  rules: BusinessRulesConfig;
  customerName: string;
  customerPhone: string;
  walkInDefaultName?: string;
  formatFn: (amount: number) => string;
}): {
  blocked: boolean;
  message?: string;
} {
  const threshold = params.rules.posGuardrails.requireCustomerAboveAmount;
  if (threshold === null || threshold === undefined || threshold <= 0) {
    return { blocked: false };
  }
  if (params.cartTotal <= threshold) {
    return { blocked: false };
  }
  const cleanName = (params.customerName || '').trim();
  const cleanPhone = (params.customerPhone || '').trim();
  const isWalkIn =
    !cleanName ||
    cleanName.toLowerCase() === (params.walkInDefaultName || 'walk-in customer').toLowerCase();

  if (isWalkIn || !cleanPhone) {
    return {
      blocked: true,
      message: `Sales above ${params.formatFn(threshold)} require Customer Name & Phone. Click "+ Add Details" to attach customer info.`,
    };
  }
  return { blocked: false };
}

/**
 * Validates a gift card issue or reload amount against business min/max policy.
 */
export function validateGiftCardIssueAmount(params: {
  amount: number;
  rules: BusinessRulesConfig;
  formatFn: (amount: number) => string;
}): { valid: boolean; error?: string } {
  const { minIssueAmount, maxIssueAmount } = params.rules.giftCards;
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return { valid: false, error: 'Enter a valid gift card amount greater than 0.' };
  }
  if (params.amount < minIssueAmount) {
    return {
      valid: false,
      error: `Minimum gift card amount for this business is ${params.formatFn(minIssueAmount)}.`,
    };
  }
  if (params.amount > maxIssueAmount) {
    return {
      valid: false,
      error: `Maximum gift card amount for this business is ${params.formatFn(maxIssueAmount)}.`,
    };
  }
  return { valid: true };
}
