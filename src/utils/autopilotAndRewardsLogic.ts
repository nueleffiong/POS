import {
  CustomerProfile,
  LoyaltyCampaign,
  GiftCard,
  AIAutopilotInsight,
  ShiftSession,
} from '../types/paysync';

/**
 * Calculates loyalty points earned on a checkout transaction.
 * Base rate: 1 point per ₦100 spent.
 * If an active 'points_multiplier' campaign exists with remaining budget, multiplies earned points.
 */
export function calculateLoyaltyPointsEarned(
  netSpend: number,
  campaigns: LoyaltyCampaign[] = []
): { pointsEarned: number; multiplierApplied: number; appliedCampaignId?: string } {
  if (netSpend <= 0) {
    return { pointsEarned: 0, multiplierApplied: 1 };
  }

  const basePoints = Math.floor(netSpend / 100);
  const activeMultiplierCampaign = campaigns.find(
    (c) =>
      c.status === 'active' &&
      c.campaignType === 'points_multiplier' &&
      c.budgetSpent < c.budgetAllocated
  );

  const multiplier = activeMultiplierCampaign ? Math.max(1, Number(activeMultiplierCampaign.rewardValue) || 1) : 1;
  return {
    pointsEarned: Math.round(basePoints * multiplier),
    multiplierApplied: multiplier,
    appliedCampaignId: activeMultiplierCampaign?.id,
  };
}

/**
 * Calculates the Naira discount value when redeeming loyalty points.
 * Standard conversion: 1 Loyalty Point = ₦10 discount, capped at 50% of cart subtotal.
 */
export function calculateLoyaltyPointsRedemption(
  pointsAvailable: number,
  pointsToRedeem: number,
  cartSubtotal: number
): {
  validPointsToRedeem: number;
  discountNaira: number;
  remainingPoints: number;
} {
  const safeAvailable = Math.max(0, Math.floor(pointsAvailable));
  const requested = Math.max(0, Math.floor(pointsToRedeem));
  const maxRedeemableNaira = Math.floor(cartSubtotal * 0.5);
  const maxPointsByCart = Math.floor(maxRedeemableNaira / 10);

  const validPoints = Math.min(safeAvailable, requested, maxPointsByCart);
  const discountNaira = validPoints * 10;

  return {
    validPointsToRedeem: validPoints,
    discountNaira,
    remainingPoints: safeAvailable - validPoints,
  };
}

/**
 * Generates a unique branded PaySyncOS Gift Card code (e.g., GIFT-EKO-8492)
 */
export function generateGiftCardCode(prefix = 'GIFT-EKO'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix.toUpperCase()}-${suffix}`;
}

/**
 * Validates and calculates gift card redemption against an order total.
 */
export function evaluateGiftCardRedemption(
  code: string,
  giftCards: GiftCard[],
  amountDue: number
): {
  valid: boolean;
  error?: string;
  giftCard?: GiftCard;
  redeemAmount: number;
  remainingCardBalance: number;
  fullyRedeemed: boolean;
} {
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) {
    return { valid: false, error: 'Please enter a gift card code.', redeemAmount: 0, remainingCardBalance: 0, fullyRedeemed: false };
  }

  const card = giftCards.find((g) => g.code.toUpperCase() === normalizedCode);
  if (!card) {
    return { valid: false, error: `Gift card "${normalizedCode}" not found.`, redeemAmount: 0, remainingCardBalance: 0, fullyRedeemed: false };
  }

  if (card.isRedeemed || card.currentBalance <= 0) {
    return {
      valid: false,
      error: `Gift card "${normalizedCode}" has zero remaining balance (already redeemed).`,
      giftCard: card,
      redeemAmount: 0,
      remainingCardBalance: 0,
      fullyRedeemed: true,
    };
  }

  if (card.expiresAt && new Date(card.expiresAt).getTime() < Date.now()) {
    return {
      valid: false,
      error: `Gift card "${normalizedCode}" has expired.`,
      giftCard: card,
      redeemAmount: 0,
      remainingCardBalance: card.currentBalance,
      fullyRedeemed: false,
    };
  }

  const redeemAmount = Math.min(card.currentBalance, Math.max(0, amountDue));
  const remainingCardBalance = Math.max(0, card.currentBalance - redeemAmount);

  return {
    valid: true,
    giftCard: card,
    redeemAmount,
    remainingCardBalance,
    fullyRedeemed: remainingCardBalance === 0,
  };
}

/**
 * Calculates campaign budget utilization percentage and status
 */
export function evaluateCampaignBudgetHealth(campaign: LoyaltyCampaign): {
  utilizationPercent: number;
  remainingBudget: number;
  recommendedStatus: 'active' | 'paused' | 'exhausted';
  isNearExhaustion: boolean;
  severity: 'info' | 'warning' | 'action_required';
} {
  const allocated = Math.max(1, Number(campaign.budgetAllocated) || 1);
  const spent = Math.max(0, Number(campaign.budgetSpent) || 0);
  const utilizationPercent = Number(Math.min(100, (spent / allocated) * 100).toFixed(1));
  const remainingBudget = Math.max(0, allocated - spent);

  const recommendedStatus =
    spent >= allocated ? 'exhausted' : campaign.status;

  const severity: 'info' | 'warning' | 'action_required' =
    utilizationPercent >= 95
      ? 'action_required'
      : utilizationPercent >= 80
        ? 'warning'
        : 'info';

  return {
    utilizationPercent,
    remainingBudget,
    recommendedStatus,
    isNearExhaustion: utilizationPercent >= 85 && utilizationPercent < 100,
    severity,
  };
}

/**
 * Generates automated AI Autopilot Watchtower insights based on live store state
 */
export function runAIAutopilotDiagnosticScan(params: {
  orgId: string;
  campaigns: LoyaltyCampaign[];
  customers: CustomerProfile[];
  shifts: ShiftSession[];
}): AIAutopilotInsight[] {
  const insights: AIAutopilotInsight[] = [];

  // 1. Check campaign budget burn velocity
  params.campaigns.forEach((c) => {
    const health = evaluateCampaignBudgetHealth(c);
    if (health.utilizationPercent >= 85) {
      insights.push({
        id: `ai-camp-${c.id}-${Date.now()}`,
        orgId: params.orgId,
        insightType: 'Campaign Budget Burn Alert',
        severity: health.utilizationPercent >= 95 ? 'action_required' : 'warning',
        message: `Campaign "${c.campaignName}" has utilized ${health.utilizationPercent}% (₦${c.budgetSpent.toLocaleString()} / ₦${c.budgetAllocated.toLocaleString()}) of its allocated budget. Remaining pool: ₦${health.remainingBudget.toLocaleString()}.`,
        isRead: false,
        createdAt: Date.now(),
      });
    }
  });

  // 2. Check high-value VIP customer retention / points liability
  const highPointCustomers = params.customers.filter((cust) => cust.loyaltyPointsBalance >= 2000);
  if (highPointCustomers.length > 0) {
    const topCustomer = highPointCustomers[0];
    insights.push({
      id: `ai-cust-${topCustomer.id}-${Date.now()}`,
      orgId: params.orgId,
      insightType: 'VIP Repeat-Purchase & Points Conversion',
      severity: 'info',
      message: `${highPointCustomers.length} VIP shoppers hold 2,000+ unredeemed points (led by ${topCustomer.fullName} with ${topCustomer.loyaltyPointsBalance.toLocaleString()} pts / ₦${topCustomer.totalSpend.toLocaleString()} lifetime spend). Trigger automated WhatsApp reminder to drive repeat checkout.`,
      isRead: false,
      createdAt: Date.now(),
    });
  }

  // 3. Check shift cash discrepancies
  const discrepancyShifts = params.shifts.filter(
    (s) => s.status === 'closed' && s.cashDiscrepancy && Math.abs(s.cashDiscrepancy) >= 500
  );
  if (discrepancyShifts.length > 0) {
    const target = discrepancyShifts[0];
    insights.push({
      id: `ai-shift-${target.id}-${Date.now()}`,
      orgId: params.orgId,
      insightType: 'Shift Till Discrepancy Sentinel',
      severity: Math.abs(target.cashDiscrepancy || 0) >= 2000 ? 'action_required' : 'warning',
      message: `Shift for ${target.cashierName} (${target.terminalIdentifier || target.counterName}) recorded a cash variance of ₦${Math.abs(target.cashDiscrepancy || 0).toLocaleString()} (${target.discrepancyType}). Verify against physical POS end-of-day batch slip.`,
      isRead: false,
      createdAt: Date.now(),
    });
  }

  return insights;
}

/**
 * Formats multichannel customer notification message (SMS, Email, WhatsApp) upon POS payment confirmation
 */
export function buildMultichannelReceiptNotification(params: {
  storeName: string;
  customerName: string;
  customerPhone: string;
  receiptNumber: string;
  amountPaid: number;
  pointsEarned: number;
  newPointsBalance: number;
  terminalLabel: string;
}): {
  smsText: string;
  whatsappText: string;
  emailSubject: string;
  channels: ('sms' | 'email' | 'whatsapp')[];
} {
  const formattedAmt = `₦${params.amountPaid.toLocaleString()}`;
  return {
    smsText: `${params.storeName}: Payment of ${formattedAmt} confirmed (${params.receiptNumber}). You earned +${params.pointsEarned} pts! Total Balance: ${params.newPointsBalance} pts.`,
    whatsappText: `✅ *${params.storeName} Digital Receipt*\nHi ${params.customerName}, your payment of *${formattedAmt}* via ${params.terminalLabel} is confirmed.\n• Receipt: ${params.receiptNumber}\n• Points Earned: +${params.pointsEarned} pts\n• New Loyalty Balance: *${params.newPointsBalance.toLocaleString()} pts* (worth ₦${(params.newPointsBalance * 10).toLocaleString()})`,
    emailSubject: `Your ${params.storeName} Receipt (${params.receiptNumber}) & Updated Loyalty Points`,
    channels: ['sms', 'whatsapp', 'email'],
  };
}
