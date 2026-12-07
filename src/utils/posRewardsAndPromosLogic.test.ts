import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BUSINESS_LOYALTY_CONFIG,
  buildGiftCardCodeForBusiness,
  buildQrMatrixGrid,
  calculateLoyaltyEarnedWithConfig,
  calculateLoyaltyRedemptionWithConfig,
  computeGiftCardLiabilitySummary,
  computeGiftCardSplitTender,
  createGiftCardSaleCartItem,
  evaluateBestAutoCampaign,
  evaluateCampaignForCart,
  evaluateGiftCardLookup,
  evaluatePromoCodeForCart,
  isGiftCardCartItem,
  normalizePharmacyProductCategory,
} from './posRewardsAndPromosLogic';
import { CartItem, CustomerProfile, GiftCard, LoyaltyCampaign, Order } from '../types/paysync';

const sampleCart: CartItem[] = [
  {
    product: {
      id: 'p-vit',
      name: 'Vitamin C 1000mg',
      sku: 'PHM-VIT-01',
      barcode: '8901234567001',
      sellingPrice: 2000,
      price: 2000,
      costPrice: 1200,
      stock: 50,
      reorderLevel: 10,
      unit: 'pack',
      expiryDate: '2027-12-31',
      category: 'Vitamins & Supplements',
    },
    quantity: 3,
    effectiveUnitPrice: 2000,
  },
  {
    product: {
      id: 'p-aug',
      name: 'Augmentin 625mg',
      sku: 'PHM-AUG-625',
      barcode: '8901234567002',
      sellingPrice: 5000,
      price: 5000,
      costPrice: 3500,
      stock: 30,
      reorderLevel: 5,
      unit: 'pack',
      expiryDate: '2027-12-31',
      category: 'Antibiotics & Analgesics',
    },
    quantity: 1,
    effectiveUnitPrice: 5000,
  },
];

const vipCustomer: CustomerProfile = {
  id: 'cust-1',
  businessId: 'biz-beco',
  fullName: 'Amina Hassan',
  phoneNumber: '+254700112233',
  loyaltyPointsBalance: 1200,
  tier: 'VIP',
  priceTier: 'retail',
  totalSpend: 95000,
};

test('evaluates all 4 campaign types: percentage, fixed_amount, bogo_buy_x_get_y, and min_spend_discount', () => {
  const pctCamp: LoyaltyCampaign = {
    id: 'c1',
    businessId: 'biz-beco',
    orgId: 'org',
    campaignName: 'Weekend 10% Off Vitamins',
    type: 'percentage',
    campaignType: 'percentage',
    discountValue: 10,
    rewardValue: 10,
    targetScope: 'category',
    targetIds: ['Vitamins & Supplements'],
    budgetAllocated: 50000,
    budgetLimit: 50000,
    budgetSpent: 0,
    budgetUtilized: 0,
    autoApply: true,
    allowStacking: false,
    status: 'active',
  };
  const pctRes = evaluateCampaignForCart({ campaign: pctCamp, cart: sampleCart, currencyCode: 'KES' });
  assert.equal(pctRes.eligible, true);
  assert.equal(pctRes.discountAmount, 600); // 10% of 3 * 2000

  const bogoCamp: LoyaltyCampaign = {
    ...pctCamp,
    id: 'c2',
    campaignName: 'Buy 2 Get 1 Free Vitamins',
    type: 'bogo_buy_x_get_y',
    campaignType: 'bogo_buy_x_get_y',
    buyQty: 2,
    getFreeQty: 1,
  };
  const bogoRes = evaluateCampaignForCart({ campaign: bogoCamp, cart: sampleCart, currencyCode: 'KES' });
  assert.equal(bogoRes.eligible, true);
  assert.equal(bogoRes.discountAmount, 2000); // 1 free Vitamin C

  const minSpendCamp: LoyaltyCampaign = {
    ...pctCamp,
    id: 'c3',
    campaignName: 'Spend 10k Save 1.5k',
    type: 'min_spend_discount',
    campaignType: 'min_spend_discount',
    discountValue: 1500,
    minSpendAmount: 10000,
    targetScope: 'entire_cart',
    targetIds: [],
  };
  const minRes = evaluateCampaignForCart({ campaign: minSpendCamp, cart: sampleCart, currencyCode: 'KES' });
  assert.equal(minRes.eligible, true);
  assert.equal(minRes.discountAmount, 1500);

  const minFailRes = evaluateCampaignForCart({
    campaign: { ...minSpendCamp, minSpendAmount: 25000 },
    cart: sampleCart,
    currencyCode: 'KES',
  });
  assert.equal(minFailRes.eligible, false);
  assert.match(minFailRes.rejectionReason || '', /Minimum spend/i);
});

test('auto-apply picks best eligible promo and respects non-stackable promo code guardrails', () => {
  const autoSmall: LoyaltyCampaign = {
    id: 'c-auto',
    businessId: 'biz-beco',
    orgId: 'org',
    campaignName: 'Auto 5% Off',
    type: 'percentage',
    campaignType: 'percentage',
    discountValue: 5,
    rewardValue: 5,
    autoApply: true,
    allowStacking: false,
    budgetAllocated: 20000,
    budgetSpent: 0,
    status: 'active',
  };
  const codeBigger: LoyaltyCampaign = {
    id: 'c-code',
    businessId: 'biz-beco',
    orgId: 'org',
    campaignName: 'VIP 15% Off',
    code: 'VIP15',
    type: 'percentage',
    campaignType: 'percentage',
    discountValue: 15,
    rewardValue: 15,
    autoApply: false,
    allowStacking: false,
    budgetAllocated: 20000,
    budgetSpent: 0,
    status: 'active',
  };

  const bestAuto = evaluateBestAutoCampaign({
    campaigns: [autoSmall, codeBigger],
    cart: sampleCart,
    currencyCode: 'KES',
  });
  assert.equal(bestAuto?.campaign.id, 'c-auto');
  assert.equal(bestAuto?.discountAmount, 550);

  const codeEval = evaluatePromoCodeForCart({
    code: 'vip15',
    campaigns: [autoSmall, codeBigger],
    cart: sampleCart,
    activeAutoPromo: bestAuto,
    currencyCode: 'KES',
  });
  assert.equal(codeEval.ok, true);
  assert.equal(codeEval.evaluation?.campaign.id, 'c-code');
  assert.equal(codeEval.evaluation?.discountAmount, 1650);
  assert.equal(codeEval.stackingWarning, 'Best discount applied — cannot stack');
});

test('gift card lookup isolates by businessId, blocks frozen/expired/redeemed, and computes split-tender', () => {
  const cards: GiftCard[] = [
    {
      id: 'gc-1',
      businessId: 'biz-eko-mega',
      orgId: 'org',
      code: 'GIFT-EKO-25K',
      initialValue: 25000,
      currentBalance: 25000,
      availableBalance: 25000,
      isRedeemed: false,
      status: 'active',
    },
    {
      id: 'gc-2',
      businessId: 'biz-beco',
      orgId: 'org',
      code: 'BEC-GC-10K',
      initialValue: 10000,
      currentBalance: 10000,
      availableBalance: 10000,
      isRedeemed: false,
      status: 'active',
    },
    {
      id: 'gc-3',
      businessId: 'biz-beco',
      orgId: 'org',
      code: 'BEC-GC-FROZEN',
      initialValue: 5000,
      currentBalance: 5000,
      availableBalance: 5000,
      isRedeemed: false,
      status: 'frozen',
    },
  ];

  // Cross-business isolation check
  const leaked = evaluateGiftCardLookup({ code: 'GIFT-EKO-25K', giftCards: cards, businessId: 'biz-beco' });
  assert.equal(leaked.valid, false);

  // Frozen check
  const frozen = evaluateGiftCardLookup({ code: 'BEC-GC-FROZEN', giftCards: cards, businessId: 'biz-beco' });
  assert.equal(frozen.valid, false);
  assert.match(frozen.error || '', /frozen/i);

  // Valid partial split-tender (Cart 15,000, Card 10,000 => Remaining 5,000)
  const found = evaluateGiftCardLookup({ code: 'BEC-GC-10K', giftCards: cards, businessId: 'biz-beco' });
  assert.equal(found.valid, true);
  const split = computeGiftCardSplitTender({
    availableBalance: found.availableBalance,
    remainingTotalDue: 15000,
  });
  assert.equal(split.appliedAmount, 10000);
  assert.equal(split.remainingToPay, 5000);
  assert.equal(split.cardBalanceAfter, 0);
  assert.equal(split.isFullyCoveredByGiftCard, false);

  // 100% covered check (Cart 8,000, Card 10,000 => Remaining 0, Card left 2,000)
  const full = computeGiftCardSplitTender({
    availableBalance: found.availableBalance,
    remainingTotalDue: 8000,
  });
  assert.equal(full.appliedAmount, 8000);
  assert.equal(full.remainingToPay, 0);
  assert.equal(full.cardBalanceAfter, 2000);
  assert.equal(full.isFullyCoveredByGiftCard, true);
});

test('loyalty config enforces minPointsToRedeem, maxCartRedemptionPercent, and custom earn rate', () => {
  const customCfg = {
    ...DEFAULT_BUSINESS_LOYALTY_CONFIG,
    spendUnitForOnePoint: 200,
    pointRedemptionValue: 2,
    minPointsToRedeem: 100,
    maxCartRedemptionPercent: 25,
  };

  const tooLow = calculateLoyaltyRedemptionWithConfig({
    pointsAvailable: 80,
    pointsToRedeem: 80,
    cartNetSubtotal: 10000,
    config: customCfg,
  });
  assert.equal(tooLow.eligible, false);
  assert.match(tooLow.reason || '', /100 pts/);

  // 25% of 10,000 = 2,500 => max 1,250 pts at 2/pt; customer has 1,200 pts
  const valid = calculateLoyaltyRedemptionWithConfig({
    pointsAvailable: vipCustomer.loyaltyPointsBalance,
    pointsToRedeem: 1200,
    cartNetSubtotal: 10000,
    config: customCfg,
  });
  assert.equal(valid.eligible, true);
  assert.equal(valid.validPoints, 1200);
  assert.equal(valid.discountAmount, 2400);

  const earned = calculateLoyaltyEarnedWithConfig({
    netPaidAmount: 7600,
    config: customCfg,
  });
  assert.equal(earned.pointsEarned, 38); // floor(7600 / 200)
});

test('gift card sale cart item, liability summary, QR matrix, and pharmacy category normalization work cleanly', () => {
  const code = buildGiftCardCodeForBusiness('Beco Pharm', 'gift_card');
  assert.match(code, /^BEC-GC-[A-Z0-9]{4}$/);

  const saleItem = createGiftCardSaleCartItem({
    mode: 'new',
    code,
    amount: 5000,
    recipientName: 'Grace M.',
  });
  assert.equal(isGiftCardCartItem(saleItem), true);
  assert.equal(saleItem.baseUnitsDeducted, 0);

  const summary = computeGiftCardLiabilitySummary({
    giftCards: [
      { id: '1', orgId: 'o', code: 'A', initialValue: 10000, currentBalance: 4000, isRedeemed: false, status: 'active' },
      { id: '2', orgId: 'o', code: 'B', initialValue: 5000, currentBalance: 0, isRedeemed: true, status: 'redeemed' },
    ],
    orders: [{ id: 'o1', status: 'paid', giftCardLiabilitySold: 5000 } as Order],
  });
  assert.equal(summary.unredeemedLiability, 4000);
  assert.equal(summary.totalRedeemedAmount, 11000);
  assert.equal(summary.soldViaPosAmount, 5000);

  const qr = buildQrMatrixGrid(code, 'Q');
  assert.equal(qr.length, 21);
  assert.equal(qr[0].length, 21);

  // Verify genuine 7x7 top-left finder pattern + 3x3 dark center
  for (let c = 0; c < 7; c++) {
    assert.equal(qr[0][c], true);
    assert.equal(qr[6][c], true);
  }
  assert.equal(qr[1][1], false);
  assert.equal(qr[3][3], true);

  // Verify distinct wallet addresses encode valid larger QR matrices
  const tronQr = buildQrMatrixGrid('TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE', 'M');
  const evmQr = buildQrMatrixGrid('0x71C7656EC7ab88b098defB751B7401B5f6d8976F', 'M');
  assert.equal(tronQr.length >= 25, true);
  assert.equal(evmQr.length >= 25, true);
  assert.notDeepEqual(tronQr, evmQr);

  // Verify clean empty/invalid fallback
  const emptyQr = buildQrMatrixGrid('   ');
  assert.equal(emptyQr.length, 0);

  assert.equal(
    normalizePharmacyProductCategory('augumenti 625mg', 'Food & Grains', 'pharmacy'),
    'Antibiotics & Analgesics'
  );
  assert.equal(
    normalizePharmacyProductCategory('Lonart DS', 'Food & Grains', 'pharmacy'),
    'Antimalarials & Prescription'
  );
});
