import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsRedemption,
  generateGiftCardCode,
  evaluateGiftCardRedemption,
  evaluateCampaignBudgetHealth,
  runAIAutopilotDiagnosticScan,
  buildMultichannelReceiptNotification,
} from './autopilotAndRewardsLogic';
import { LoyaltyCampaign, GiftCard, CustomerProfile, ShiftSession } from '../types/paysync';

describe('PaySyncOS Rewards, Gift Cards & AI Autopilot Logic', () => {
  test('calculates base loyalty points (1 pt per ₦100) and applies active points_multiplier campaign', () => {
    const baseResult = calculateLoyaltyPointsEarned(25400, []);
    assert.equal(baseResult.pointsEarned, 254);
    assert.equal(baseResult.multiplierApplied, 1);

    const activeCampaigns: LoyaltyCampaign[] = [
      {
        id: 'camp-1',
        orgId: 'org-1',
        campaignName: 'Weekend 2x Points',
        campaignType: 'points_multiplier',
        budgetAllocated: 500000,
        budgetSpent: 120000,
        rewardValue: 2,
        status: 'active',
      },
    ];
    const boostedResult = calculateLoyaltyPointsEarned(25400, activeCampaigns);
    assert.equal(boostedResult.pointsEarned, 508);
    assert.equal(boostedResult.multiplierApplied, 2);
    assert.equal(boostedResult.appliedCampaignId, 'camp-1');
  });

  test('calculates loyalty points redemption capped at 50% of cart subtotal', () => {
    // 500 points available (worth ₦5,000), cart is ₦20,000 (max 50% = ₦10,000)
    const res1 = calculateLoyaltyPointsRedemption(500, 400, 20000);
    assert.equal(res1.validPointsToRedeem, 400);
    assert.equal(res1.discountNaira, 4000);
    assert.equal(res1.remainingPoints, 100);

    // Requesting 1,500 points (₦15,000) on a ₦20,000 cart -> capped at 1,000 points (₦10,000)
    const res2 = calculateLoyaltyPointsRedemption(2000, 1500, 20000);
    assert.equal(res2.validPointsToRedeem, 1000);
    assert.equal(res2.discountNaira, 10000);
    assert.equal(res2.remainingPoints, 1000);
  });

  test('generates valid gift card codes and evaluates gift card redemption', () => {
    const code = generateGiftCardCode('GIFT-EKO');
    assert.match(code, /^GIFT-EKO-[A-Z0-9]{4}$/);

    const cards: GiftCard[] = [
      {
        id: 'gc-1',
        orgId: 'org-1',
        code: 'GIFT-EKO-25K',
        initialValue: 25000,
        currentBalance: 25000,
        isRedeemed: false,
      },
      {
        id: 'gc-2',
        orgId: 'org-1',
        code: 'GIFT-EMPTY',
        initialValue: 5000,
        currentBalance: 0,
        isRedeemed: true,
      },
    ];

    const partial = evaluateGiftCardRedemption('gift-eko-25k', cards, 18500);
    assert.equal(partial.valid, true);
    assert.equal(partial.redeemAmount, 18500);
    assert.equal(partial.remainingCardBalance, 6500);
    assert.equal(partial.fullyRedeemed, false);

    const empty = evaluateGiftCardRedemption('GIFT-EMPTY', cards, 5000);
    assert.equal(empty.valid, false);
    assert.equal(empty.redeemAmount, 0);
  });

  test('evaluates campaign budget health and triggers AI Autopilot insights', () => {
    const nearExhaustedCampaign: LoyaltyCampaign = {
      id: 'camp-vip',
      orgId: 'org-1',
      campaignName: 'VIP 5% Rebate',
      campaignType: 'discount_tier',
      budgetAllocated: 100000,
      budgetSpent: 96000,
      rewardValue: 5,
      status: 'active',
    };

    const health = evaluateCampaignBudgetHealth(nearExhaustedCampaign);
    assert.equal(health.utilizationPercent, 96);
    assert.equal(health.remainingBudget, 4000);
    assert.equal(health.isNearExhaustion, true);

    const customers: CustomerProfile[] = [
      {
        id: 'cust-1',
        orgId: 'org-1',
        fullName: 'Alhaji Musa Ibrahim',
        phoneNumber: '08031234567',
        loyaltyPointsBalance: 4850,
        totalSpend: 485000,
      },
    ];

    const shifts: ShiftSession[] = [
      {
        id: 'shf-1',
        cashierId: 'stf-1',
        cashierName: 'Chinedu Eze',
        branchId: 'ikeja',
        branchName: 'Ikeja Store',
        counterName: 'Counter #1',
        terminalIdentifier: 'Moniepoint Terminal #1',
        clockInTime: Date.now() - 3600000,
        startingFloat: 20000,
        totalCashSales: 100000,
        totalTransferSales: 0,
        totalPosSales: 0,
        cashDiscrepancy: -2500,
        discrepancyType: 'shortage',
        status: 'closed',
      },
    ];

    const insights = runAIAutopilotDiagnosticScan({
      orgId: 'org-1',
      campaigns: [nearExhaustedCampaign],
      customers,
      shifts,
    });

    assert.equal(insights.length, 3);
    assert.equal(insights[0].severity, 'action_required');
  });

  test('builds multichannel SMS, WhatsApp, and Email receipt payload', () => {
    const notif = buildMultichannelReceiptNotification({
      storeName: 'Eko Mega Supermarket',
      customerName: 'Alhaji Musa',
      customerPhone: '08031234567',
      receiptNumber: 'REC-9901',
      amountPaid: 23400,
      pointsEarned: 234,
      newPointsBalance: 5084,
      terminalLabel: 'Moniepoint Terminal #1',
    });

    assert.ok(notif.smsText.includes('23,400'));
    assert.ok(notif.whatsappText.includes('5,084 pts'));
    assert.deepEqual(notif.channels, ['sms', 'whatsapp', 'email']);
  });
});
