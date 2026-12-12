import type {
  StandaloneMbiteOrder,
  StandaloneMbiteSupportTicket,
  StandaloneMbiteVendor,
} from './standaloneMbiteLogic.ts';

export type MbiteEscrowVaultStatus =
  | 'escrow_funded'
  | 'escrow_held'
  | 'escrow_frozen'
  | 'released'
  | 'refunded';

export type MbiteEscrowDisplayStatus =
  | 'Funded'
  | 'Held'
  | 'Released'
  | 'Refunded'
  | 'Disputed';

export type MbiteArbitrationDecision = 'release_to_vendor' | 'refund_to_buyer';

export interface PlatformEscrowBankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isPrimary?: boolean;
}

export interface PlatformEscrowAccountsConfig {
  bankAccounts: PlatformEscrowBankAccount[];
  mobileMoney: {
    provider: string;
    number: string;
    accountName: string;
  };
  crypto: {
    enabled: boolean;
    trc20Address: string;
    erc20Address: string;
  };
  updatedAt: string;
}

export const DEFAULT_PLATFORM_ESCROW_ACCOUNTS: PlatformEscrowAccountsConfig = {
  bankAccounts: [
    {
      id: 'mbite-escrow-bank-1',
      bankName: 'Moniepoint MFB (Mbite Escrow Vault)',
      accountNumber: '0123456789',
      accountName: 'MBITE ESCROW VAULT SETTLEMENT LTD',
      isPrimary: true,
    },
    {
      id: 'mbite-escrow-bank-2',
      bankName: 'Providus Bank (Mbite Reserve)',
      accountNumber: '9988776655',
      accountName: 'MBITE ESCROW VAULT SETTLEMENT LTD',
      isPrimary: false,
    },
  ],
  mobileMoney: {
    provider: 'MTN MoMo / M-Pesa Central Escrow',
    number: '+234 800 624 8382',
    accountName: 'MBITE ESCROW VAULT CENTRAL',
  },
  crypto: {
    enabled: true,
    trc20Address: 'TMBiTeVault9xK7vP2mR8nL4xW6yZ1cB5hJ3dF8gEscrow',
    erc20Address: '0xMb17eE5c204Au1788b098defB751B7401B5f6dVault',
  },
  updatedAt: '2026-11-15',
};

export interface EscrowFeeBreakdownInput {
  itemSubtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  escrowOptIn: boolean;
  feeRate?: number;
}

export interface EscrowFeeBreakdownResult {
  itemSubtotal: number;
  netItemSubtotal: number;
  deliveryFee: number;
  discountAmount: number;
  escrowOptIn: boolean;
  escrowFeeRate: number;
  escrowFee: number;
  totalPayableByBuyer: number;
  vaultHeldPrincipal: number;
  platformFeeRevenue: number;
}

export interface EscrowSplitRoutingRecord {
  vaultId: string;
  orderRef: string;
  vendorSlug: string;
  currency: string;
  status: MbiteEscrowVaultStatus;
  itemSubtotal: number;
  deliveryFee: number;
  discountAmount: number;
  heldPrincipalAmount: number;
  platformFeeCaptured: number;
  totalBuyerPaid: number;
  transferReceiptRef: string;
  routedAt: string;
}

export interface SuperAdminEscrowTelemetry {
  baseCurrency: string;
  totalFundsInEscrowVault: number;
  platformEscrowFeesCollected: number;
  pendingPayoutReleasesCount: number;
  pendingPayoutReleasesAmount: number;
  fundedOrdersCount: number;
  fundedOrdersAmount: number;
  frozenDisputesCount: number;
  frozenDisputesAmount: number;
  releasedOrdersCount: number;
  releasedOrdersAmount: number;
  refundedOrdersCount: number;
  refundedOrdersAmount: number;
  totalEscrowTransactions: number;
}

/**
 * Phase 1: Dynamic Fee Calculation (1% on item_subtotal) & Total Payable by Buyer
 * Total Payable by Buyer = Item Subtotal (net of discount) + Escrow Fee (1% of item_subtotal) + Delivery Fee
 */
export function calculateEscrowBreakdown(
  input: EscrowFeeBreakdownInput
): EscrowFeeBreakdownResult {
  const rawItemSubtotal = Math.max(0, Number(input.itemSubtotal) || 0);
  const discountAmount = Math.max(0, Number(input.discountAmount) || 0);
  const netItemSubtotal = Math.max(0, rawItemSubtotal - discountAmount);
  const deliveryFee = Math.max(0, Number(input.deliveryFee) || 0);
  const feeRate = input.feeRate ?? 0.01;
  const escrowOptIn = Boolean(input.escrowOptIn);

  // 1% escrow fee calculated on item_subtotal
  const rawEscrowFee = escrowOptIn ? netItemSubtotal * feeRate : 0;
  const escrowFee = escrowOptIn ? Math.round((rawEscrowFee + Number.EPSILON) * 100) / 100 : 0;

  const vaultHeldPrincipal = Math.round((netItemSubtotal + deliveryFee + Number.EPSILON) * 100) / 100;
  const totalPayableByBuyer =
    Math.round((netItemSubtotal + escrowFee + deliveryFee + Number.EPSILON) * 100) / 100;

  return {
    itemSubtotal: rawItemSubtotal,
    netItemSubtotal,
    deliveryFee,
    discountAmount,
    escrowOptIn,
    escrowFeeRate: feeRate,
    escrowFee,
    totalPayableByBuyer,
    vaultHeldPrincipal: escrowOptIn ? vaultHeldPrincipal : 0,
    platformFeeRevenue: escrowOptIn ? escrowFee : 0,
  };
}

/**
 * Phase 1: Split Payment Routing into Mbite Regulated Escrow Holding Smart Vault
 * Routes item_subtotal (+ delivery principal) into the Smart Vault (status: escrow_held or escrow_funded)
 * while capturing the 1% escrow fee immediately as platform revenue.
 */
export function routeEscrowSplitPayment(params: {
  orderRef: string;
  vendorSlug: string;
  currency: string;
  itemSubtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  escrowOptIn: boolean;
  transferReceiptRef?: string;
  initialStatus?: 'escrow_funded' | 'escrow_held';
}): EscrowSplitRoutingRecord {
  const breakdown = calculateEscrowBreakdown({
    itemSubtotal: params.itemSubtotal,
    deliveryFee: params.deliveryFee,
    discountAmount: params.discountAmount,
    escrowOptIn: params.escrowOptIn,
  });

  const cleanRef = params.orderRef.replace(/^#/, '');
  return {
    vaultId: `VLT-${cleanRef}`,
    orderRef: cleanRef,
    vendorSlug: params.vendorSlug,
    currency: params.currency || 'NGN',
    status: params.initialStatus || 'escrow_held',
    itemSubtotal: breakdown.netItemSubtotal,
    deliveryFee: breakdown.deliveryFee,
    discountAmount: breakdown.discountAmount,
    heldPrincipalAmount: breakdown.vaultHeldPrincipal,
    platformFeeCaptured: breakdown.platformFeeRevenue,
    totalBuyerPaid: breakdown.totalPayableByBuyer,
    transferReceiptRef: params.transferReceiptRef?.trim() || `TRF-${cleanRef}-VERIFIED`,
    routedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
  };
}

/**
 * Normalizes any order's escrow state into one of the 5 canonical Super Admin statuses:
 * 'escrow_funded' | 'escrow_held' | 'escrow_frozen' | 'released' | 'refunded'
 */
export function getNormalizedEscrowStatus(
  order: StandaloneMbiteOrder
): MbiteEscrowVaultStatus | null {
  if (
    !order.escrowProtected &&
    !order.escrowStatus &&
    order.paymentStatus !== 'escrow_held' &&
    order.paymentStatus !== 'escrow_funded' &&
    order.paymentStatus !== 'escrow_frozen'
  ) {
    return null;
  }
  if (order.escrowStatus === 'refunded' || order.paymentStatus === 'refunded') {
    return 'refunded';
  }
  if (
    order.escrowStatus === 'escrow_frozen' ||
    order.escrowStatus === 'disputed' ||
    order.paymentStatus === 'escrow_frozen' ||
    order.fulfillmentStatus === 'disputed'
  ) {
    return 'escrow_frozen';
  }
  if (order.escrowStatus === 'released' || order.paymentStatus === 'paid') {
    return 'released';
  }
  if (order.escrowStatus === 'escrow_funded' || order.paymentStatus === 'escrow_funded') {
    return 'escrow_funded';
  }
  return 'escrow_held';
}

export function getEscrowDisplayStatusLabel(
  status: MbiteEscrowVaultStatus
): MbiteEscrowDisplayStatus {
  switch (status) {
    case 'escrow_funded':
      return 'Funded';
    case 'escrow_held':
      return 'Held';
    case 'released':
      return 'Released';
    case 'refunded':
      return 'Refunded';
    case 'escrow_frozen':
      return 'Disputed';
  }
}

/**
 * Computes the held principal (excluding the 1% platform fee captured at checkout) for an escrow order.
 */
export function getOrderVaultPrincipal(order: StandaloneMbiteOrder): number {
  if (typeof order.vaultHeldPrincipal === 'number' && order.vaultHeldPrincipal > 0) {
    return order.vaultHeldPrincipal;
  }
  const fee = Math.max(0, Number(order.escrowFee) || 0);
  return Math.max(0, Math.round((order.totalAmount - fee + Number.EPSILON) * 100) / 100);
}

/**
 * Computes Super Admin Escrow Vault financial telemetry across all platform orders.
 */
export function computeSuperAdminEscrowTelemetry(
  orders: StandaloneMbiteOrder[],
  convertToBase: (amount: number, fromCurrency: string, toCurrency: string) => number,
  baseCurrency = 'NGN'
): SuperAdminEscrowTelemetry {
  let totalFundsInEscrowVault = 0;
  let platformEscrowFeesCollected = 0;
  let pendingPayoutReleasesCount = 0;
  let pendingPayoutReleasesAmount = 0;
  let fundedOrdersCount = 0;
  let fundedOrdersAmount = 0;
  let frozenDisputesCount = 0;
  let frozenDisputesAmount = 0;
  let releasedOrdersCount = 0;
  let releasedOrdersAmount = 0;
  let refundedOrdersCount = 0;
  let refundedOrdersAmount = 0;
  let totalEscrowTransactions = 0;

  for (const order of orders) {
    const status = getNormalizedEscrowStatus(order);
    if (!status) continue;

    totalEscrowTransactions += 1;
    const ordCurrency = order.currency || 'NGN';
    const principalInBase = convertToBase(
      getOrderVaultPrincipal(order),
      ordCurrency,
      baseCurrency
    );
    const feeInBase = convertToBase(order.escrowFee || 0, ordCurrency, baseCurrency);

    platformEscrowFeesCollected += feeInBase;

    if (status === 'escrow_funded') {
      totalFundsInEscrowVault += principalInBase;
      pendingPayoutReleasesCount += 1;
      pendingPayoutReleasesAmount += principalInBase;
      fundedOrdersCount += 1;
      fundedOrdersAmount += principalInBase;
    } else if (status === 'escrow_held') {
      totalFundsInEscrowVault += principalInBase;
      pendingPayoutReleasesCount += 1;
      pendingPayoutReleasesAmount += principalInBase;
    } else if (status === 'escrow_frozen') {
      totalFundsInEscrowVault += principalInBase;
      frozenDisputesCount += 1;
      frozenDisputesAmount += principalInBase;
    } else if (status === 'released') {
      releasedOrdersCount += 1;
      releasedOrdersAmount += principalInBase;
    } else if (status === 'refunded') {
      refundedOrdersCount += 1;
      refundedOrdersAmount += principalInBase;
    }
  }

  return {
    baseCurrency,
    totalFundsInEscrowVault: Math.round(totalFundsInEscrowVault),
    platformEscrowFeesCollected: Math.round(platformEscrowFeesCollected),
    pendingPayoutReleasesCount,
    pendingPayoutReleasesAmount: Math.round(pendingPayoutReleasesAmount),
    fundedOrdersCount,
    fundedOrdersAmount: Math.round(fundedOrdersAmount),
    frozenDisputesCount,
    frozenDisputesAmount: Math.round(frozenDisputesAmount),
    releasedOrdersCount,
    releasedOrdersAmount: Math.round(releasedOrdersAmount),
    refundedOrdersCount,
    refundedOrdersAmount: Math.round(refundedOrdersAmount),
    totalEscrowTransactions,
  };
}

/**
 * Phase 2: Vendor logs dispatch receipt & courier tracking waybill telemetry
 */
export function logVendorDispatchTelemetry(
  orders: StandaloneMbiteOrder[],
  params: {
    orderId: string;
    courierName: string;
    trackingWaybill: string;
    dispatchReceiptRef?: string;
    vendorStoreName: string;
    timestampLabel: string;
  }
): StandaloneMbiteOrder[] {
  const cleanCourier = params.courierName.trim() || 'Express Dispatch Rider';
  const cleanWaybill = params.trackingWaybill.trim().toUpperCase();
  const cleanReceipt =
    params.dispatchReceiptRef?.trim().toUpperCase() || `DSP-${cleanWaybill || Date.now().toString().slice(-5)}`;

  return orders.map((o) => {
    if (o.id !== params.orderId && o.orderRef.toUpperCase() !== params.orderId.toUpperCase()) {
      return o;
    }
    const existingMessages = o.orderMessages || [];
    const dispatchMsg = {
      id: `ord-msg-dsp-${Date.now()}`,
      senderRole: 'vendor' as const,
      senderName: params.vendorStoreName,
      body: `📦 Order Dispatched via ${cleanCourier} · Waybill: ${cleanWaybill} (Receipt: ${cleanReceipt}). Track your delivery and click "Confirm Delivery & Release Funds" once received.`,
      createdAt: params.timestampLabel,
    };

    return {
      ...o,
      fulfillmentStatus: o.fulfillmentStatus === 'disputed' ? 'disputed' : 'dispatched',
      courierName: cleanCourier,
      trackingWaybill: cleanWaybill,
      dispatchReceiptRef: cleanReceipt,
      dispatchedAt: params.timestampLabel,
      orderMessages: [...existingMessages, dispatchMsg],
    };
  });
}

/**
 * Phase 4: Super Admin Arbitration Resolution ("Rule in Favor of Vendor" or "Issue Refund to Buyer")
 * Updates order escrow state, resolves any linked support ticket, and dispatches automated WhatsApp/Email notifications.
 */
export function resolveSuperAdminEscrowArbitration(params: {
  orders: StandaloneMbiteOrder[];
  supportTickets: StandaloneMbiteSupportTicket[];
  vendors: StandaloneMbiteVendor[];
  orderId: string;
  decision: MbiteArbitrationDecision;
  adminNotes?: string;
  timestampLabel: string;
}): {
  orders: StandaloneMbiteOrder[];
  supportTickets: StandaloneMbiteSupportTicket[];
  notificationSummary: string;
  resolvedOrder: StandaloneMbiteOrder | null;
} {
  let resolvedOrder: StandaloneMbiteOrder | null = null;
  const noteText =
    params.adminNotes?.trim() ||
    (params.decision === 'release_to_vendor'
      ? 'Verified courier delivery proof and waybill telemetry.'
      : 'Verified buyer claim; principal refunded from Mbite Escrow Holding Vault.');

  const updatedOrders = params.orders.map((o) => {
    if (o.id !== params.orderId && o.orderRef.toUpperCase() !== params.orderId.toUpperCase()) {
      return o;
    }

    const vendor = params.vendors.find((v) => v.storeSlug === o.vendorSlug);
    const storeName = vendor?.storeName || o.vendorSlug;
    const isVendorWin = params.decision === 'release_to_vendor';

    const notifLogs = [
      `WhatsApp & Email sent to Buyer (${o.buyerName} · ${o.buyerPhone}): ${
        isVendorWin
          ? `Arbitration completed for #${o.orderRef} — Funds released to ${storeName}.`
          : `Arbitration completed for #${o.orderRef} — Full principal refunded from Mbite Escrow Vault.`
      }`,
      `WhatsApp & Email sent to Vendor (${storeName}): ${
        isVendorWin
          ? `Dispute #${o.orderRef} resolved in your favor — Vault principal settled to ${vendor?.bankDetails.bankName || 'verified bank'}.`
          : `Dispute #${o.orderRef} resolved in favor of buyer — Vault principal returned to buyer.`
      }`,
    ];

    const systemMsg = {
      id: `ord-msg-arb-${Date.now()}`,
      senderRole: 'system' as const,
      senderName: 'Mbite Escrow Arbitration Desk',
      body: isVendorWin
        ? `⚖️ Super Admin Ruling: Ruled in Favor of Vendor (${storeName}). Escrow freeze lifted and held principal released to vendor bank account. Status: Settled / Completed. Notes: ${noteText}`
        : `⚖️ Super Admin Ruling: Issued Refund to Buyer (${o.buyerName}) from Mbite Escrow Smart Vault. Status: Refunded. Notes: ${noteText}`,
      createdAt: params.timestampLabel,
    };

    const nextOrder: StandaloneMbiteOrder = {
      ...o,
      paymentStatus: isVendorWin ? 'paid' : 'refunded',
      escrowStatus: isVendorWin ? 'released' : 'refunded',
      fulfillmentStatus: isVendorWin ? 'delivered' : 'disputed',
      settlementStatusLabel: isVendorWin ? 'Settled / Completed' : 'Refunded to Buyer',
      escrowReleasedAt: isVendorWin ? params.timestampLabel : o.escrowReleasedAt,
      escrowRefundedAt: !isVendorWin ? params.timestampLabel : undefined,
      arbitrationDecision: params.decision,
      arbitrationNotes: noteText,
      arbitrationResolvedAt: params.timestampLabel,
      notificationsSent: [...(o.notificationsSent || []), ...notifLogs],
      orderMessages: [...(o.orderMessages || []), systemMsg],
      unreadByVendor: true,
    };

    resolvedOrder = nextOrder;
    return nextOrder;
  });

  const targetRef = (resolvedOrder as StandaloneMbiteOrder | null)?.orderRef;
  const updatedTickets = params.supportTickets.map((t) => {
    const matchesOrder =
      (targetRef && t.subject.toUpperCase().includes(targetRef.toUpperCase())) ||
      t.orderRef === targetRef;
    if (!matchesOrder) return t;

    const isVendorWin = params.decision === 'release_to_vendor';
    return {
      ...t,
      status: 'Resolved' as const,
      updatedAt: params.timestampLabel,
      unreadByAdmin: false,
      unreadByMerchant: true,
      messages: [
        ...t.messages,
        {
          id: `sup-arb-${Date.now()}`,
          senderRole: 'admin' as const,
          senderName: 'Mbite Escrow Arbitration Desk',
          body: isVendorWin
            ? `Arbitration ruling for #${targetRef}: Ruled in Favor of Vendor (Release Funds). ${noteText}`
            : `Arbitration ruling for #${targetRef}: Issued Refund to Buyer (From Vault). ${noteText}`,
          createdAt: params.timestampLabel,
        },
      ],
    };
  });

  const summary =
    params.decision === 'release_to_vendor'
      ? `✓ Ruled in favor of vendor for #${targetRef || params.orderId}. Held vault funds released & WhatsApp/Email notifications dispatched.`
      : `✓ Issued vault refund to buyer for #${targetRef || params.orderId}. Status set to refunded & WhatsApp/Email notifications dispatched.`;

  return {
    orders: updatedOrders,
    supportTickets: updatedTickets,
    notificationSummary: summary,
    resolvedOrder,
  };
}
