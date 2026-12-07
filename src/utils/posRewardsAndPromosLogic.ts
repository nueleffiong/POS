import {
  BusinessEntity,
  BusinessLoyaltyConfig,
  CartItem,
  CustomerProfile,
  GiftCard,
  GiftCardStatus,
  LoyaltyCampaign,
  Order,
} from '../types/paysync';
import QRCode from 'qrcode';
import { formatMoney } from './formatMoney';

export const DEFAULT_BUSINESS_LOYALTY_CONFIG: BusinessLoyaltyConfig = {
  enabled: true,
  spendUnitForOnePoint: 100,
  pointRedemptionValue: 1,
  minPointsToRedeem: 50,
  maxCartRedemptionPercent: 50,
};

export function getEffectiveLoyaltyConfig(
  business?: Pick<BusinessEntity, 'loyaltyConfig'> | null
): BusinessLoyaltyConfig {
  const cfg = business?.loyaltyConfig;
  return {
    enabled: cfg?.enabled ?? DEFAULT_BUSINESS_LOYALTY_CONFIG.enabled,
    spendUnitForOnePoint: Math.max(
      1,
      Number(cfg?.spendUnitForOnePoint ?? DEFAULT_BUSINESS_LOYALTY_CONFIG.spendUnitForOnePoint) || 100
    ),
    pointRedemptionValue: Math.max(
      0.01,
      Number(cfg?.pointRedemptionValue ?? DEFAULT_BUSINESS_LOYALTY_CONFIG.pointRedemptionValue) || 1
    ),
    minPointsToRedeem: Math.max(
      0,
      Math.floor(Number(cfg?.minPointsToRedeem ?? DEFAULT_BUSINESS_LOYALTY_CONFIG.minPointsToRedeem) || 0)
    ),
    maxCartRedemptionPercent: Math.min(
      100,
      Math.max(
        5,
        Number(cfg?.maxCartRedemptionPercent ?? DEFAULT_BUSINESS_LOYALTY_CONFIG.maxCartRedemptionPercent) || 50
      )
    ),
  };
}

export function isGiftCardCartItem(item: CartItem): boolean {
  return Boolean(item.isGiftCardSale || item.giftCardSaleMeta || item.product?.id?.startsWith('gc-sale-'));
}

export function buildGiftCardCodeForBusiness(businessName?: string, type: 'gift_card' | 'promo_voucher' = 'gift_card'): string {
  const cleaned = (businessName || 'MBT')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 3);
  const bizPrefix = cleaned.length >= 2 ? cleaned : 'MBT';
  const kindPrefix = type === 'promo_voucher' ? 'VC' : 'GC';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${bizPrefix}-${kindPrefix}-${suffix}`;
}

export function createGiftCardSaleCartItem(params: {
  mode: 'new' | 'top_up';
  code: string;
  amount: number;
  type?: 'gift_card' | 'promo_voucher';
  recipientName?: string;
  recipientPhone?: string;
  expiresAt?: string;
}): CartItem {
  const safeAmount = Math.max(1, Number(params.amount) || 0);
  const normalizedCode = params.code.trim().toUpperCase();
  const label =
    params.mode === 'top_up'
      ? `Gift Card Top-Up (${normalizedCode})`
      : `Gift Card Issue (${normalizedCode})`;
  return {
    product: {
      id: `gc-sale-${normalizedCode}-${Date.now()}`,
      name: label,
      sku: normalizedCode,
      barcode: normalizedCode,
      sellingPrice: safeAmount,
      price: safeAmount,
      costPrice: 0,
      stock: 9999,
      reorderLevel: 0,
      category: 'Gift Cards & Vouchers',
      unit: 'card',
      expiryDate: params.expiresAt || '2030-12-31',
      variantMeta: params.recipientName
        ? `Recipient: ${params.recipientName}${params.recipientPhone ? ` · ${params.recipientPhone}` : ''}`
        : params.mode === 'top_up'
          ? 'Reload existing store gift card balance'
          : 'Prepaid store gift card (liability)',
    },
    quantity: 1,
    unitType: 'single',
    unitMode: 'base',
    priceTier: 'retail',
    effectiveUnitPrice: safeAmount,
    baseUnitsDeducted: 0,
    isGiftCardSale: true,
    giftCardSaleMeta: {
      mode: params.mode,
      code: normalizedCode,
      type: params.type || 'gift_card',
      recipientName: params.recipientName?.trim() || undefined,
      recipientPhone: params.recipientPhone?.trim() || undefined,
      expiresAt: params.expiresAt?.trim() || undefined,
    },
  };
}

export function getNormalizedGiftCardStatus(card: GiftCard, nowMs = Date.now()): GiftCardStatus {
  if (card.status === 'frozen') return 'frozen';
  const balance = Number(card.availableBalance ?? card.currentBalance ?? 0);
  if (balance <= 0 || card.isRedeemed || card.status === 'redeemed') return 'redeemed';
  if (card.expiresAt) {
    const expMs = typeof card.expiresAt === 'number' ? card.expiresAt : new Date(card.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs < nowMs) {
      return 'expired';
    }
  }
  return 'active';
}

export interface CampaignEvaluationResult {
  eligible: boolean;
  campaign: LoyaltyCampaign;
  discountAmount: number;
  qualifyingSubtotal: number;
  rejectionReason?: string;
}

function resolveCampaignPromoKind(campaign: LoyaltyCampaign):
  | 'percentage'
  | 'fixed_amount'
  | 'bogo_buy_x_get_y'
  | 'min_spend_discount'
  | 'points_multiplier'
  | 'gift_card' {
  if (campaign.type) return campaign.type;
  if (campaign.campaignType === 'discount_tier') return 'percentage';
  return campaign.campaignType;
}

export function evaluateCampaignForCart(params: {
  campaign: LoyaltyCampaign;
  cart: CartItem[];
  customer?: CustomerProfile | null;
  currencyCode?: string;
  nowMs?: number;
}): CampaignEvaluationResult {
  const { campaign, cart, customer, currencyCode = 'NGN', nowMs = Date.now() } = params;
  const merchItems = cart.filter((it) => !isGiftCardCartItem(it));

  if (merchItems.length === 0) {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal: 0,
      rejectionReason: 'Add at least one merchandise item to apply promotions.',
    };
  }

  if (campaign.status === 'paused') {
    return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Campaign is currently paused.' };
  }
  if (campaign.status === 'exhausted') {
    return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Campaign budget is exhausted.' };
  }

  if (campaign.startsAt) {
    const startMs = typeof campaign.startsAt === 'number' ? campaign.startsAt : new Date(campaign.startsAt).getTime();
    if (Number.isFinite(startMs) && startMs > nowMs) {
      return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Campaign has not started yet.' };
    }
  }
  if (campaign.endsAt) {
    const endMs = typeof campaign.endsAt === 'number' ? campaign.endsAt : new Date(campaign.endsAt).getTime();
    if (Number.isFinite(endMs) && endMs < nowMs) {
      return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Promo code has expired.' };
    }
  }

  const budgetLimit = Number(campaign.budgetLimit ?? campaign.budgetAllocated ?? 0);
  const budgetUsed = Number(campaign.budgetUtilized ?? campaign.budgetSpent ?? 0);
  if (budgetLimit > 0 && budgetUsed >= budgetLimit) {
    return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Campaign budget exhausted.' };
  }

  const maxRedemptions = Number(campaign.maxRedemptions ?? 0);
  const redemptionCount = Number(campaign.redemptionCount ?? 0);
  if (maxRedemptions > 0 && redemptionCount >= maxRedemptions) {
    return { eligible: false, campaign, discountAmount: 0, qualifyingSubtotal: 0, rejectionReason: 'Maximum redemptions reached.' };
  }

  // Eligible tier check
  if (campaign.eligibleTier === 'wholesale' && customer?.priceTier !== 'wholesale') {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal: 0,
      rejectionReason: 'Only eligible for Wholesale customers.',
    };
  }
  if (
    campaign.eligibleTier === 'vip' &&
    (!customer || (customer.tier !== 'VIP' && customer.tier !== 'Gold' && (customer.loyaltyPointsBalance || 0) < 500))
  ) {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal: 0,
      rejectionReason: 'Only eligible for VIP customers.',
    };
  }

  // Scope matching
  const scope = campaign.targetScope || 'entire_cart';
  const targetIds = (campaign.targetIds || []).map((t) => t.trim().toLowerCase()).filter(Boolean);
  const matchingItems = merchItems.filter((item) => {
    if (scope === 'entire_cart' || targetIds.length === 0) return true;
    if (scope === 'category') {
      const itemCat = (item.product.category || '').trim().toLowerCase();
      return targetIds.some((tid) => itemCat === tid || itemCat.includes(tid) || tid.includes(itemCat));
    }
    if (scope === 'specific_skus') {
      const sku = (item.product.sku || '').trim().toLowerCase();
      const id = (item.product.id || '').trim().toLowerCase();
      return targetIds.includes(sku) || targetIds.includes(id);
    }
    return true;
  });

  if (matchingItems.length === 0) {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal: 0,
      rejectionReason: 'No qualifying items in cart for this promotion.',
    };
  }

  const qualifyingSubtotal = matchingItems.reduce(
    (sum, it) => sum + (it.effectiveUnitPrice ?? it.product.price) * it.quantity,
    0
  );
  const fullMerchSubtotal = merchItems.reduce(
    (sum, it) => sum + (it.effectiveUnitPrice ?? it.product.price) * it.quantity,
    0
  );

  const minSpend = Number(campaign.minSpendAmount ?? 0);
  if (minSpend > 0 && fullMerchSubtotal < minSpend) {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal,
      rejectionReason: `Minimum spend of ${formatMoney(minSpend, currencyCode)} not met.`,
    };
  }

  const kind = resolveCampaignPromoKind(campaign);
  const value = Number(campaign.discountValue ?? campaign.rewardValue ?? 0);
  let rawDiscount = 0;

  if (kind === 'percentage') {
    const pct = Math.min(100, Math.max(0, value));
    rawDiscount = Math.round(((qualifyingSubtotal * pct) / 100) * 100) / 100;
  } else if (kind === 'fixed_amount' || kind === 'min_spend_discount') {
    rawDiscount = Math.min(qualifyingSubtotal, Math.max(0, value));
  } else if (kind === 'bogo_buy_x_get_y') {
    const buyQty = Math.max(1, Math.floor(Number(campaign.buyQty ?? 2) || 2));
    const freeQty = Math.max(1, Math.floor(Number(campaign.getFreeQty ?? 1) || 1));
    const groupSize = buyQty + freeQty;
    // Expand unit prices of matching items and discount the cheapest free units
    const unitPrices: number[] = [];
    for (const item of matchingItems) {
      const unitPrice = item.effectiveUnitPrice ?? item.product.price;
      const qty = Math.max(0, Math.floor(item.quantity));
      for (let i = 0; i < qty; i++) unitPrices.push(unitPrice);
    }
    if (unitPrices.length < groupSize) {
      return {
        eligible: false,
        campaign,
        discountAmount: 0,
        qualifyingSubtotal,
        rejectionReason: `Add at least ${groupSize} qualifying items (Buy ${buyQty} Get ${freeQty} Free).`,
      };
    }
    unitPrices.sort((a, b) => a - b);
    const totalFreeUnits = Math.floor(unitPrices.length / groupSize) * freeQty;
    rawDiscount = unitPrices.slice(0, totalFreeUnits).reduce((s, p) => s + p, 0);
  } else {
    // points_multiplier or gift_card pool does not deduct direct cash discount
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal,
      rejectionReason: 'Applies as a bonus points multiplier rather than a cart discount.',
    };
  }

  const remainingBudget = budgetLimit > 0 ? Math.max(0, budgetLimit - budgetUsed) : Infinity;
  const cappedDiscount = Math.min(rawDiscount, qualifyingSubtotal, remainingBudget);
  const roundedDiscount = Math.round(cappedDiscount * 100) / 100;

  if (roundedDiscount <= 0) {
    return {
      eligible: false,
      campaign,
      discountAmount: 0,
      qualifyingSubtotal,
      rejectionReason: 'Discount value is zero for the current cart.',
    };
  }

  return {
    eligible: true,
    campaign,
    discountAmount: roundedDiscount,
    qualifyingSubtotal,
  };
}

export function evaluateBestAutoCampaign(params: {
  campaigns: LoyaltyCampaign[];
  cart: CartItem[];
  customer?: CustomerProfile | null;
  dismissedCampaignIds?: string[];
  currencyCode?: string;
  nowMs?: number;
}): CampaignEvaluationResult | null {
  const { campaigns, cart, customer, dismissedCampaignIds = [], currencyCode = 'NGN', nowMs = Date.now() } = params;
  const dismissedSet = new Set(dismissedCampaignIds);

  let best: CampaignEvaluationResult | null = null;
  for (const camp of campaigns) {
    if (dismissedSet.has(camp.id)) continue;
    // Auto-apply triggers when autoApply === true OR legacy discount_tier with no code
    const isAuto =
      camp.autoApply === true ||
      (!camp.code && (camp.type !== undefined || camp.campaignType === 'discount_tier'));
    if (!isAuto) continue;

    const evalRes = evaluateCampaignForCart({
      campaign: camp,
      cart,
      customer,
      currencyCode,
      nowMs,
    });
    if (evalRes.eligible && (!best || evalRes.discountAmount > best.discountAmount)) {
      best = evalRes;
    }
  }
  return best;
}

export function evaluatePromoCodeForCart(params: {
  code: string;
  campaigns: LoyaltyCampaign[];
  cart: CartItem[];
  customer?: CustomerProfile | null;
  activeAutoPromo?: CampaignEvaluationResult | null;
  currencyCode?: string;
  nowMs?: number;
}): {
  ok: boolean;
  evaluation?: CampaignEvaluationResult;
  error?: string;
  stackingWarning?: string;
} {
  const normalized = params.code.trim().toUpperCase();
  if (!normalized) {
    return { ok: false, error: 'Enter a promo code to apply.' };
  }

  const matched = params.campaigns.find(
    (c) => (c.code || '').trim().toUpperCase() === normalized
  );
  if (!matched) {
    return { ok: false, error: `Promo code "${normalized}" was not found for this business.` };
  }

  const evalRes = evaluateCampaignForCart({
    campaign: matched,
    cart: params.cart,
    customer: params.customer,
    currencyCode: params.currencyCode,
    nowMs: params.nowMs,
  });

  if (!evalRes.eligible) {
    return { ok: false, error: evalRes.rejectionReason || 'Promo code is not eligible for this cart.' };
  }

  if (
    params.activeAutoPromo &&
    params.activeAutoPromo.campaign.id !== matched.id &&
    (!matched.allowStacking || !params.activeAutoPromo.campaign.allowStacking)
  ) {
    if (params.activeAutoPromo.discountAmount > evalRes.discountAmount) {
      return {
        ok: true,
        evaluation: params.activeAutoPromo,
        stackingWarning: 'Best discount applied — cannot stack',
      };
    }
    return {
      ok: true,
      evaluation: evalRes,
      stackingWarning: 'Best discount applied — cannot stack',
    };
  }

  return { ok: true, evaluation: evalRes };
}

export function evaluateGiftCardLookup(params: {
  code: string;
  giftCards: GiftCard[];
  businessId?: string;
  nowMs?: number;
}): {
  valid: boolean;
  card?: GiftCard;
  availableBalance: number;
  status?: GiftCardStatus;
  error?: string;
} {
  const normalized = params.code.trim().toUpperCase();
  if (!normalized) {
    return { valid: false, availableBalance: 0, error: 'Enter or scan a gift card code.' };
  }

  const scopedCards = params.businessId
    ? params.giftCards.filter((g) => !g.businessId || g.businessId === params.businessId)
    : params.giftCards;

  const card = scopedCards.find((g) => g.code.trim().toUpperCase() === normalized);
  if (!card) {
    return {
      valid: false,
      availableBalance: 0,
      error: `Gift card "${normalized}" was not found for this business.`,
    };
  }

  const status = getNormalizedGiftCardStatus(card, params.nowMs);
  const availableBalance = Math.max(0, Number(card.availableBalance ?? card.currentBalance ?? 0));

  if (status === 'frozen') {
    return {
      valid: false,
      card,
      availableBalance,
      status,
      error: `Gift card "${normalized}" is currently frozen.`,
    };
  }
  if (status === 'expired') {
    return {
      valid: false,
      card,
      availableBalance,
      status,
      error: `Gift card "${normalized}" has expired.`,
    };
  }
  if (status === 'redeemed' || availableBalance <= 0) {
    return {
      valid: false,
      card,
      availableBalance: 0,
      status: 'redeemed',
      error: `Gift card "${normalized}" has zero remaining balance.`,
    };
  }

  return {
    valid: true,
    card,
    availableBalance,
    status: 'active',
  };
}

export function computeGiftCardSplitTender(params: {
  availableBalance: number;
  requestedAmount?: number;
  remainingTotalDue: number;
}): {
  appliedAmount: number;
  remainingToPay: number;
  cardBalanceAfter: number;
  isFullyCoveredByGiftCard: boolean;
} {
  const avail = Math.max(0, Number(params.availableBalance) || 0);
  const due = Math.max(0, Number(params.remainingTotalDue) || 0);
  const maxApplicable = Math.min(avail, due);
  const requested =
    params.requestedAmount === undefined || Number.isNaN(params.requestedAmount)
      ? maxApplicable
      : Math.max(0, Number(params.requestedAmount) || 0);

  const appliedAmount = Math.round(Math.min(maxApplicable, requested) * 100) / 100;
  const remainingToPay = Math.max(0, Math.round((due - appliedAmount) * 100) / 100);
  const cardBalanceAfter = Math.max(0, Math.round((avail - appliedAmount) * 100) / 100);

  return {
    appliedAmount,
    remainingToPay,
    cardBalanceAfter,
    isFullyCoveredByGiftCard: appliedAmount > 0 && remainingToPay <= 0,
  };
}

export function calculateLoyaltyRedemptionWithConfig(params: {
  pointsAvailable: number;
  pointsToRedeem: number;
  cartNetSubtotal: number;
  config: BusinessLoyaltyConfig;
}): {
  eligible: boolean;
  validPoints: number;
  discountAmount: number;
  maxRedeemablePoints: number;
  reason?: string;
} {
  const { config } = params;
  if (!config.enabled) {
    return {
      eligible: false,
      validPoints: 0,
      discountAmount: 0,
      maxRedeemablePoints: 0,
      reason: 'Loyalty points redemption is disabled for this business.',
    };
  }
  const safeAvail = Math.max(0, Math.floor(params.pointsAvailable));
  const maxMoneyAllowed = (Math.max(0, params.cartNetSubtotal) * config.maxCartRedemptionPercent) / 100;
  const maxByCart = Math.floor(maxMoneyAllowed / Math.max(0.01, config.pointRedemptionValue));
  const maxRedeemablePoints = Math.min(safeAvail, maxByCart);

  if (safeAvail < config.minPointsToRedeem) {
    return {
      eligible: false,
      validPoints: 0,
      discountAmount: 0,
      maxRedeemablePoints: 0,
      reason: `Minimum ${config.minPointsToRedeem.toLocaleString()} pts required to redeem.`,
    };
  }

  const req = Math.max(0, Math.floor(params.pointsToRedeem));
  if (req > 0 && req < config.minPointsToRedeem) {
    return {
      eligible: false,
      validPoints: 0,
      discountAmount: 0,
      maxRedeemablePoints,
      reason: `Minimum redemption is ${config.minPointsToRedeem.toLocaleString()} pts.`,
    };
  }

  const validPoints = Math.min(req, maxRedeemablePoints);
  const discountAmount = Math.round(validPoints * config.pointRedemptionValue * 100) / 100;

  return {
    eligible: validPoints > 0,
    validPoints,
    discountAmount,
    maxRedeemablePoints,
  };
}

export function calculateLoyaltyEarnedWithConfig(params: {
  netPaidAmount: number;
  config: BusinessLoyaltyConfig;
  campaigns?: LoyaltyCampaign[];
}): { pointsEarned: number; multiplierApplied: number; appliedCampaignId?: string } {
  if (!params.config.enabled || params.netPaidAmount <= 0) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }
  const basePoints = Math.floor(params.netPaidAmount / Math.max(1, params.config.spendUnitForOnePoint));
  const activeMultiplier = (params.campaigns || []).find((c) => {
    const limit = Number(c.budgetLimit ?? c.budgetAllocated ?? 0);
    const used = Number(c.budgetUtilized ?? c.budgetSpent ?? 0);
    return (
      c.status === 'active' &&
      c.campaignType === 'points_multiplier' &&
      (limit <= 0 || used < limit)
    );
  });
  const multiplier = activeMultiplier ? Math.max(1, Number(activeMultiplier.rewardValue) || 1) : 1;
  return {
    pointsEarned: Math.round(basePoints * multiplier),
    multiplierApplied: multiplier,
    appliedCampaignId: activeMultiplier?.id,
  };
}

export function computeGiftCardLiabilitySummary(params: {
  giftCards: GiftCard[];
  orders: Order[];
}): {
  unredeemedLiability: number;
  totalIssuedAmount: number;
  totalRedeemedAmount: number;
  activeCardsCount: number;
  soldViaPosAmount: number;
} {
  let unredeemedLiability = 0;
  let totalIssuedAmount = 0;
  let totalRedeemedAmount = 0;
  let activeCardsCount = 0;

  for (const gc of params.giftCards) {
    const status = getNormalizedGiftCardStatus(gc);
    const initBal = Number(gc.initialBalance ?? gc.initialValue ?? 0);
    const availBal = Number(gc.availableBalance ?? gc.currentBalance ?? 0);
    totalIssuedAmount += initBal;
    if (status === 'active' && availBal > 0) {
      unredeemedLiability += availBal;
      activeCardsCount += 1;
    }
    totalRedeemedAmount += Math.max(0, initBal - availBal);
  }

  const soldViaPosAmount = params.orders
    .filter((o) => o.status !== 'voided' && o.refundStatus !== 'voided')
    .reduce((sum, o) => sum + (Number(o.giftCardLiabilitySold) || 0), 0);

  return {
    unredeemedLiability: Math.round(unredeemedLiability * 100) / 100,
    totalIssuedAmount: Math.round(totalIssuedAmount * 100) / 100,
    totalRedeemedAmount: Math.round(totalRedeemedAmount * 100) / 100,
    activeCardsCount,
    soldViaPosAmount: Math.round(soldViaPosAmount * 100) / 100,
  };
}

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export type QrMatrixResult =
  | { ok: true; matrix: boolean[][]; size: number }
  | { ok: false; error: string };

/**
 * Generates a real, phone-scannable ISO/IEC 18004 QR matrix using Reed-Solomon error correction.
 */
export function tryBuildQrMatrix(
  value: string,
  errorCorrectionLevel: QrErrorCorrectionLevel = 'M'
): QrMatrixResult {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean) {
    return { ok: false, error: 'QR payload is empty.' };
  }
  try {
    const qr = QRCode.create(clean, { errorCorrectionLevel });
    const size = qr.modules.size;
    if (!size || size <= 0) {
      return { ok: false, error: 'QR matrix returned zero modules.' };
    }
    const matrix: boolean[][] = Array.from({ length: size }, (_, r) =>
      Array.from({ length: size }, (__, c) => Boolean(qr.modules.get(r, c)))
    );
    return { ok: true, matrix, size };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'QR generation failed.',
    };
  }
}

/**
 * Generates a real, phone-scannable QR boolean matrix for UI SVGs and PDF generators.
 * Returns [] if the input is empty or QR generation fails.
 */
export function buildQrMatrixGrid(
  code: string,
  errorCorrectionLevel: QrErrorCorrectionLevel = 'M'
): boolean[][] {
  const res = tryBuildQrMatrix(code, errorCorrectionLevel);
  return res.ok ? res.matrix : [];
}

export function normalizePharmacyProductCategory(
  productName: string,
  currentCategory: string,
  businessType?: string
): string {
  if (businessType !== 'pharmacy') return currentCategory;
  const lowerName = productName.trim().toLowerCase();
  const lowerCat = currentCategory.trim().toLowerCase();
  const isInvalidFoodCat =
    !lowerCat ||
    lowerCat === 'food & grains' ||
    lowerCat === 'provisions' ||
    lowerCat === 'beverages' ||
    lowerCat === 'groceries';

  if (
    lowerName.includes('augmentin') ||
    lowerName.includes('augument') ||
    lowerName.includes('amoxicil') ||
    lowerName.includes('paracetamol') ||
    lowerName.includes('ibuprofen') ||
    lowerName.includes('cipro') ||
    lowerName.includes('azithro')
  ) {
    return 'Antibiotics & Analgesics';
  }
  if (
    lowerName.includes('lonart') ||
    lowerName.includes('coartem') ||
    lowerName.includes('artemether') ||
    lowerName.includes('malaria')
  ) {
    return 'Antimalarials & Prescription';
  }
  if (
    lowerName.includes('vitamin') ||
    lowerName.includes('zinc') ||
    lowerName.includes('supplement')
  ) {
    return 'Vitamins & Supplements';
  }
  if (isInvalidFoodCat) {
    return 'Antibiotics & Analgesics';
  }
  return currentCategory;
}
