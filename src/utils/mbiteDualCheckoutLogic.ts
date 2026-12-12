import { formatCurrency } from './currency.ts';
import { calculateEscrowBreakdown } from './escrow.ts';
import type {
  StandaloneMbiteCartItem,
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
} from './standaloneMbiteLogic.ts';

// ============================================================================
// 1. DUAL CHECKOUT TYPES (DIRECT MERCHANT GATEWAYS VS. CENTRAL MBITE ESCROW)
// ============================================================================

export type MbiteCheckoutCollectionMode =
  | 'direct_only'
  | 'escrow_only'
  | 'buyer_choice';

export type MbiteProductCheckoutModeOverride =
  | 'inherit'
  | MbiteCheckoutCollectionMode;

export type MbiteDirectGatewayId =
  | 'paystack'
  | 'monnify'
  | 'flutterwave'
  | 'stripe'
  | 'crypto_direct';

export type MbiteEscrowFeeSplitMode = 'buyer' | 'seller' | 'split_50_50';

export type MbiteEscrowCollectionRail =
  | 'monnify'
  | 'paystack'
  | 'flutterwave'
  | 'usdt_trc20'
  | 'usdc_base';

export interface MerchantPaystackGatewayConfig {
  enabled: boolean;
  publicKey: string;
  hasSecretKey: boolean;
  secretLast4?: string;
  secretUpdatedAt?: string;
}

export interface MerchantMonnifyGatewayConfig {
  enabled: boolean;
  apiKey: string;
  contractCode: string;
  hasSecretKey: boolean;
  secretLast4?: string;
  secretUpdatedAt?: string;
}

export interface MerchantFlutterwaveGatewayConfig {
  enabled: boolean;
  publicKey: string;
  hasSecretKey: boolean;
  secretLast4?: string;
  secretUpdatedAt?: string;
}

export interface MerchantStripeGatewayConfig {
  enabled: boolean;
  publishableKey: string;
  hasSecretKey: boolean;
  secretLast4?: string;
  secretUpdatedAt?: string;
}

export interface MerchantDirectCryptoConfig {
  enabled: boolean;
  usdtTrc20Address: string;
  usdcBaseAddress: string;
}

export interface MerchantDirectGatewaysConfig {
  paystack: MerchantPaystackGatewayConfig;
  monnify: MerchantMonnifyGatewayConfig;
  flutterwave: MerchantFlutterwaveGatewayConfig;
  stripe: MerchantStripeGatewayConfig;
  crypto_direct: MerchantDirectCryptoConfig;
}

export interface MbiteVendorDualCheckoutConfig {
  storeCheckoutMode: MbiteCheckoutCollectionMode;
  escrowFeeSplitMode: MbiteEscrowFeeSplitMode;
  escrowFeeRatePercent: number;
  directGateways: MerchantDirectGatewaysConfig;
  webhookSigningEnabled: boolean;
  updatedAt: string;
}

export interface AvailableDirectGatewayOption {
  id: MbiteDirectGatewayId;
  label: string;
  regionLabel: string;
  railSummary: string;
  supportsCryptoQr: boolean;
  publicKey?: string;
  contractCode?: string;
  usdtTrc20Address?: string;
  usdcBaseAddress?: string;
}

// ============================================================================
// 2. GLOBAL BUYER IDENTITY & DOUBLE-ENTRY ESCROW LEDGER ENTITIES
// ============================================================================

export interface GlobalBuyerIdentity {
  buyer_user_id: string;
  normalizedEmail: string;
  normalizedPhone: string;
  displayName: string;
  merchantSlugsVisited: string[];
  orderRefs: string[];
  totalOrdersCount: number;
  totalEscrowOrdersCount: number;
  totalDirectOrdersCount: number;
  createdAt: string;
  lastOrderAt: string;
}

export type MbiteEscrowDealStage =
  | 'AWAITING_FUNDING'
  | 'FUNDS_LOCKED_AWAITING_DISPATCH'
  | 'RELEASED_TO_MERCHANT'
  | 'DISPUTED_FROZEN'
  | 'REFUNDED_TO_BUYER';

export type MbiteEscrowDealStatus =
  | 'awaiting_funding'
  | 'funded_held'
  | 'released_to_merchant'
  | 'disputed_frozen'
  | 'refunded_to_buyer';

export interface MbiteEscrowDeal {
  dealId: string;
  orderId: string;
  orderRef: string;
  vendorSlug: string;
  vendorName: string;
  buyer_user_id: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  currency: string;
  collectionRail: MbiteEscrowCollectionRail;
  itemSubtotal: number;
  deliveryFee: number;
  grossAmount: number;
  escrowFeeTotal: number;
  gatewayCost?: number;
  netPlatformFee?: number;
  escrowFeeSplitMode: MbiteEscrowFeeSplitMode;
  buyerFeeShare: number;
  sellerFeeShare: number;
  buyerTotalPayable: number;
  netMerchantPayout: number;
  virtualAccountNumber?: string;
  virtualAccountBank?: string;
  virtualAccountName?: string;
  cryptoDepositAddress?: string;
  cryptoReferenceTag?: string;
  payoutDestinationSummary?: string;
  payoutDestinationVerified?: boolean;
  payoutTransferRef?: string;
  status: MbiteEscrowDealStatus;
  escrowStage?: MbiteEscrowDealStage;
  createdAt: string;
  fundedAt?: string;
  settledAt?: string;
}

export interface MbiteVirtualAccountRecord {
  id: string;
  dealId: string;
  orderRef: string;
  vendorSlug: string;
  buyer_user_id: string;
  rail: MbiteEscrowCollectionRail;
  accountNumber: string;
  bankName: string;
  accountName: string;
  exactAmount: number;
  currency: string;
  cryptoAddress?: string;
  cryptoReference?: string;
  expiresAtIso: string;
  status: 'active' | 'funded' | 'expired';
  createdAt: string;
}

export type MbiteLedgerAccountCode =
  | 'BUYER_INFLOW_CLEARING'
  | 'ESCROW_LIABILITY_HOLD'
  | 'PLATFORM_FEE_REVENUE'
  | 'MERCHANT_PAYOUT_SETTLEMENT'
  | 'BUYER_REFUND_SETTLEMENT';

export interface MbiteEscrowLedgerEntry {
  id: string;
  dealId: string;
  orderRef: string;
  vendorSlug: string;
  buyer_user_id: string;
  accountCode: MbiteLedgerAccountCode;
  direction: 'debit' | 'credit';
  amount: number;
  currency: string;
  description: string;
  createdAt: string;
}

export interface EscrowFeeSplitBreakdown {
  itemSubtotal: number;
  netMerchandiseAmount: number;
  deliveryFee: number;
  escrowFeeRatePercent: number;
  splitMode: MbiteEscrowFeeSplitMode;
  escrowFeeTotal: number;
  buyerFeeShare: number;
  sellerFeeShare: number;
  totalPayableByBuyer: number;
  netMerchantSettlement: number;
}

// ============================================================================
// 3. NORMALIZATION, VALIDATION & MASKING HELPERS
// ============================================================================

export function roundCurrency2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function roundByCurrency(value: number, currency: string): number {
  if (!Number.isFinite(value)) return 0;
  const upper = (currency || 'NGN').toUpperCase();
  if (upper === 'NGN' || upper === 'KES') {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}

export function maskSecretForDisplay(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  const last4 = trimmed.slice(-4);
  return `••••••••${last4}`;
}

export function extractSecretLast4(secret: string): string {
  const trimmed = (secret || '').trim();
  if (!trimmed) return '';
  return trimmed.slice(-4);
}

export function normalizeBuyerEmail(rawEmail: string): string {
  return (rawEmail || '').trim().toLowerCase();
}

export function normalizeBuyerPhone(rawPhone: string): string {
  const trimmed = (rawPhone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  // Normalize 11-digit Nigerian numbers (080..., 081..., 070..., 090..., 091...) to 234...
  if (digits.length === 11 && digits.startsWith('0')) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function validateCryptoAddress(
  network: 'USDT_TRC20' | 'USDC_BASE',
  address: string
): { valid: boolean; error?: string } {
  const trimmed = (address || '').trim();
  if (!trimmed) return { valid: true }; // Optional unless enabled with empty addresses
  if (network === 'USDT_TRC20') {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{25,41}$/.test(trimmed)) {
      return {
        valid: false,
        error: 'USDT TRC-20 address must begin with "T" and be a valid TRON address.',
      };
    }
    return { valid: true };
  }
  if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) {
    return {
      valid: false,
      error: 'USDC Base address must be a valid 0x EVM address (42 characters).',
    };
  }
  return { valid: true };
}

export function buildMerchantWebhookUrl(
  storeSlug: string,
  gatewayId: Exclude<MbiteDirectGatewayId, 'crypto_direct'>,
  origin = 'https://mbite.store'
): string {
  const safeSlug =
    (storeSlug || 'store')
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'store';
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/api/mbite/webhooks/direct/${safeSlug}/${gatewayId}`;
}

export function sanitizeBuyerDisplayForVirtualAccount(buyerName: string): string {
  const cleaned = (buyerName || 'BUYER')
    .replace(/[^a-zA-Z0-9\s'-]/g, '')
    .trim()
    .toUpperCase();
  if (!cleaned) return 'BUYER';
  return cleaned.slice(0, 26);
}

// ============================================================================
// 4. DEFAULT CONFIG & MODE RESOLUTION
// ============================================================================

export function createDefaultVendorDualCheckoutConfig(
  vendor?: Partial<StandaloneMbiteVendor>
): MbiteVendorDualCheckoutConfig {
  const slug = vendor?.storeSlug || 'merchant';
  const trc20 =
    vendor?.cryptoSettings?.trc20Address?.trim() ||
    (slug === 'zara-luxe-lagos' ? 'TX9kLm7pQ4vR2sW8yN5cB1jF6hZ3dK8mR4' : '');
  const usdcBase =
    vendor?.cryptoSettings?.erc20Address?.trim() ||
    (slug === 'zara-luxe-lagos' ? '0x71C7656EC7ab88b098defB751B7401B5f6d8976F' : '');

  const isSeededDemoStore = slug === 'zara-luxe-lagos' || slug === 'kicks-abuja';

  return {
    storeCheckoutMode:
      vendor?.escrowEnabled === false ? 'direct_only' : 'buyer_choice',
    escrowFeeSplitMode: 'buyer',
    escrowFeeRatePercent: 1,
    webhookSigningEnabled: true,
    updatedAt: vendor?.createdAt || '2026-11-20T10:00:00.000Z',
    directGateways: {
      paystack: {
        enabled: isSeededDemoStore,
        publicKey: isSeededDemoStore ? `pk_test_${slug.replace(/-/g, '_')}_paystack` : '',
        hasSecretKey: isSeededDemoStore,
        secretLast4: isSeededDemoStore ? '8412' : undefined,
        secretUpdatedAt: isSeededDemoStore ? '2026-11-20T10:00:00.000Z' : undefined,
      },
      monnify: {
        enabled: slug === 'zara-luxe-lagos',
        apiKey: slug === 'zara-luxe-lagos' ? 'MK_TEST_ZARA_DIRECT_01' : '',
        contractCode: slug === 'zara-luxe-lagos' ? '4934121693' : '',
        hasSecretKey: slug === 'zara-luxe-lagos',
        secretLast4: slug === 'zara-luxe-lagos' ? '3319' : undefined,
        secretUpdatedAt: slug === 'zara-luxe-lagos' ? '2026-11-20T10:00:00.000Z' : undefined,
      },
      flutterwave: {
        enabled: false,
        publicKey: '',
        hasSecretKey: false,
      },
      stripe: {
        enabled: slug === 'zara-luxe-lagos',
        publishableKey: slug === 'zara-luxe-lagos' ? 'pk_test_zara_luxe_stripe_intl' : '',
        hasSecretKey: slug === 'zara-luxe-lagos',
        secretLast4: slug === 'zara-luxe-lagos' ? '5520' : undefined,
        secretUpdatedAt: slug === 'zara-luxe-lagos' ? '2026-11-20T10:00:00.000Z' : undefined,
      },
      crypto_direct: {
        enabled: Boolean(trc20 || usdcBase),
        usdtTrc20Address: trc20,
        usdcBaseAddress: usdcBase,
      },
    },
  };
}

export function getVendorDualCheckoutConfig(
  vendor?: Partial<StandaloneMbiteVendor> | null
): MbiteVendorDualCheckoutConfig {
  if (vendor?.dualCheckoutConfig) {
    return vendor.dualCheckoutConfig;
  }
  return createDefaultVendorDualCheckoutConfig(vendor || undefined);
}

export function resolveEffectiveProductCheckoutMode(
  storeMode: MbiteCheckoutCollectionMode,
  productOverride?: MbiteProductCheckoutModeOverride | null
): MbiteCheckoutCollectionMode {
  if (!productOverride || productOverride === 'inherit') {
    return storeMode;
  }
  return productOverride;
}

export function resolveEffectiveCartCheckoutMode(
  storeMode: MbiteCheckoutCollectionMode,
  items: StandaloneMbiteCartItem[]
): {
  mode: MbiteCheckoutCollectionMode;
  overrideReason?: string;
} {
  if (!items || items.length === 0) {
    return { mode: storeMode };
  }
  const itemModes = items.map((item) =>
    resolveEffectiveProductCheckoutMode(storeMode, item.product.checkoutModeOverride)
  );

  const hasEscrowOnly = itemModes.includes('escrow_only');
  if (hasEscrowOnly) {
    const overriddenByProduct = storeMode !== 'escrow_only';
    return {
      mode: 'escrow_only',
      overrideReason: overriddenByProduct
        ? 'An item in your bag requires Mbite Escrow protection.'
        : undefined,
    };
  }

  const allDirectOnly = itemModes.every((m) => m === 'direct_only');
  if (allDirectOnly) {
    const overriddenByProduct = storeMode !== 'direct_only';
    return {
      mode: 'direct_only',
      overrideReason: overriddenByProduct
        ? 'Selected items settle exclusively via Merchant Direct Instant Payment.'
        : undefined,
    };
  }

  return {
    mode: 'buyer_choice',
  };
}

export function getAvailableDirectGateways(
  config: MbiteVendorDualCheckoutConfig
): AvailableDirectGatewayOption[] {
  const list: AvailableDirectGatewayOption[] = [];
  const g = config.directGateways;

  if (g.paystack.enabled && g.paystack.publicKey.trim()) {
    list.push({
      id: 'paystack',
      label: 'Paystack',
      regionLabel: 'Nigeria / Africa',
      railSummary: 'Cards, Bank Transfer, USSD · Instant merchant settlement',
      supportsCryptoQr: false,
      publicKey: g.paystack.publicKey.trim(),
    });
  }

  if (g.monnify.enabled && g.monnify.apiKey.trim() && g.monnify.contractCode.trim()) {
    list.push({
      id: 'monnify',
      label: 'Monnify',
      regionLabel: 'Nigeria / Africa',
      railSummary: 'Instant NUBAN & Card · Direct merchant settlement',
      supportsCryptoQr: false,
      publicKey: g.monnify.apiKey.trim(),
      contractCode: g.monnify.contractCode.trim(),
    });
  }

  if (g.flutterwave.enabled && g.flutterwave.publicKey.trim()) {
    list.push({
      id: 'flutterwave',
      label: 'Flutterwave',
      regionLabel: 'Pan-African & Global',
      railSummary: 'NGN, GHS, KES, USD Cards & Mobile Money · Direct payout',
      supportsCryptoQr: false,
      publicKey: g.flutterwave.publicKey.trim(),
    });
  }

  if (g.stripe.enabled && g.stripe.publishableKey.trim()) {
    list.push({
      id: 'stripe',
      label: 'Stripe',
      regionLabel: 'International Cards & Apple Pay',
      railSummary: 'USD / GBP / EUR Card Checkout · Direct merchant Stripe account',
      supportsCryptoQr: false,
      publicKey: g.stripe.publishableKey.trim(),
    });
  }

  if (
    g.crypto_direct.enabled &&
    (g.crypto_direct.usdtTrc20Address.trim() || g.crypto_direct.usdcBaseAddress.trim())
  ) {
    list.push({
      id: 'crypto_direct',
      label: 'Direct Crypto Wallet',
      regionLabel: 'USDT TRC-20 / USDC Base',
      railSummary: 'Direct on-chain wallet settlement · Zero escrow fee',
      supportsCryptoQr: true,
      usdtTrc20Address: g.crypto_direct.usdtTrc20Address.trim() || undefined,
      usdcBaseAddress: g.crypto_direct.usdcBaseAddress.trim() || undefined,
    });
  }

  return list;
}

export type MbiteCollectionProviderStatus = 'Active' | 'Test Mode' | 'Not Configured';

export function getProviderConnectionStatus(
  gatewayId: MbiteDirectGatewayId,
  config: MbiteVendorDualCheckoutConfig
): MbiteCollectionProviderStatus {
  const g = config.directGateways;
  if (gatewayId === 'paystack') {
    const pub = g.paystack.publicKey.trim();
    if (!pub) return 'Not Configured';
    if (!g.paystack.enabled) return 'Not Configured';
    return pub.toLowerCase().startsWith('pk_test') ? 'Test Mode' : 'Active';
  }
  if (gatewayId === 'monnify') {
    const api = g.monnify.apiKey.trim();
    const contract = g.monnify.contractCode.trim();
    if (!api || !contract || !g.monnify.enabled) return 'Not Configured';
    return api.toUpperCase().startsWith('MK_TEST') ? 'Test Mode' : 'Active';
  }
  if (gatewayId === 'flutterwave') {
    const pub = g.flutterwave.publicKey.trim();
    if (!pub || !g.flutterwave.enabled) return 'Not Configured';
    return pub.toUpperCase().includes('TEST') ? 'Test Mode' : 'Active';
  }
  if (gatewayId === 'stripe') {
    const pub = g.stripe.publishableKey.trim();
    if (!pub || !g.stripe.enabled) return 'Not Configured';
    return pub.toLowerCase().startsWith('pk_test') ? 'Test Mode' : 'Active';
  }
  const hasCrypto = Boolean(
    g.crypto_direct.usdtTrc20Address.trim() || g.crypto_direct.usdcBaseAddress.trim()
  );
  if (!hasCrypto || !g.crypto_direct.enabled) return 'Not Configured';
  return 'Active';
}

export function mapDealStatusToEscrowStage(status: MbiteEscrowDealStatus): MbiteEscrowDealStage {
  switch (status) {
    case 'awaiting_funding':
      return 'AWAITING_FUNDING';
    case 'funded_held':
      return 'FUNDS_LOCKED_AWAITING_DISPATCH';
    case 'released_to_merchant':
      return 'RELEASED_TO_MERCHANT';
    case 'disputed_frozen':
      return 'DISPUTED_FROZEN';
    case 'refunded_to_buyer':
      return 'REFUNDED_TO_BUYER';
  }
}

export function calculateEscrowGatewayCost(params: {
  grossAmount: number;
  escrowFeeTotal: number;
  rail: MbiteEscrowCollectionRail;
  currency: string;
}): { gatewayCost: number; netPlatformFee: number } {
  const railMultiplier =
    params.rail === 'usdt_trc20' || params.rail === 'usdc_base' ? 0.1 : 0.18;
  const rawCost = Math.min(params.escrowFeeTotal, params.escrowFeeTotal * railMultiplier);
  const gatewayCost = roundByCurrency(rawCost, params.currency);
  const netPlatformFee = Math.max(
    0,
    roundByCurrency(params.escrowFeeTotal - gatewayCost, params.currency)
  );
  return { gatewayCost, netPlatformFee };
}

// ============================================================================
// 5. ESCROW FEE SPLIT CALCULATOR (BUYER / SELLER / 50-50)
// ============================================================================

export function calculateEscrowFeeSplitBreakdown(params: {
  itemSubtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  loyaltyDiscountAmount?: number;
  escrowFeeRatePercent?: number;
  splitMode: MbiteEscrowFeeSplitMode;
  currency?: string;
}): EscrowFeeSplitBreakdown {
  const currency = params.currency || 'NGN';
  const ratePct =
    typeof params.escrowFeeRatePercent === 'number' && params.escrowFeeRatePercent >= 0
      ? params.escrowFeeRatePercent
      : 1;
  const totalDiscount =
    Math.max(0, params.discountAmount || 0) + Math.max(0, params.loyaltyDiscountAmount || 0);
  const netMerchandiseAmount = Math.max(0, roundByCurrency(params.itemSubtotal - totalDiscount, currency));
  const netDelivery = Math.max(0, roundByCurrency(params.deliveryFee, currency));

  const baseCalc = calculateEscrowBreakdown({
    itemSubtotal: params.itemSubtotal,
    deliveryFee: netDelivery,
    discountAmount: totalDiscount,
    escrowOptIn: true,
    feeRate: ratePct / 100,
  });

  const escrowFeeTotal = roundByCurrency(baseCalc.escrowFee, currency);
  let buyerFeeShare = escrowFeeTotal;
  let sellerFeeShare = 0;

  if (params.splitMode === 'seller') {
    buyerFeeShare = 0;
    sellerFeeShare = escrowFeeTotal;
  } else if (params.splitMode === 'split_50_50') {
    buyerFeeShare = roundByCurrency(escrowFeeTotal / 2, currency);
    sellerFeeShare = roundByCurrency(escrowFeeTotal - buyerFeeShare, currency);
  }

  const orderPrincipal = roundByCurrency(netMerchandiseAmount + netDelivery, currency);
  const totalPayableByBuyer = roundByCurrency(orderPrincipal + buyerFeeShare, currency);
  const netMerchantSettlement = Math.max(
    0,
    roundByCurrency(orderPrincipal - sellerFeeShare, currency)
  );

  return {
    itemSubtotal: roundByCurrency(params.itemSubtotal, currency),
    netMerchandiseAmount,
    deliveryFee: netDelivery,
    escrowFeeRatePercent: ratePct,
    splitMode: params.splitMode,
    escrowFeeTotal,
    buyerFeeShare,
    sellerFeeShare,
    totalPayableByBuyer,
    netMerchantSettlement,
  };
}

// ============================================================================
// 6. GLOBAL MULTI-MERCHANT BUYER IDENTITY RESOLUTION
// ============================================================================

function computeStableBuyerId(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const code = String(Math.abs(hash)).padStart(8, '0').slice(0, 8);
  return `BYR-${code}`;
}

export function resolveOrUpsertGlobalBuyerIdentity(
  existingIdentities: GlobalBuyerIdentity[],
  input: {
    buyerName: string;
    buyerEmail?: string;
    buyerPhone: string;
    merchantSlug: string;
    orderRef: string;
    checkoutModeUsed: 'direct' | 'escrow';
    nowIso?: string;
  }
): {
  buyer: GlobalBuyerIdentity;
  identities: GlobalBuyerIdentity[];
  matchedExisting: boolean;
} {
  const normEmail = normalizeBuyerEmail(input.buyerEmail || '');
  const normPhone = normalizeBuyerPhone(input.buyerPhone || '');
  const nowIso = input.nowIso || new Date().toISOString();
  const displayName = (input.buyerName || 'Customer').trim();

  const existingIndex = existingIdentities.findIndex((item) => {
    const emailMatches =
      Boolean(normEmail) &&
      Boolean(item.normalizedEmail) &&
      item.normalizedEmail === normEmail;
    const phoneMatches =
      normPhone.length >= 8 &&
      item.normalizedPhone.length >= 8 &&
      item.normalizedPhone === normPhone;
    return emailMatches || phoneMatches;
  });

  if (existingIndex >= 0) {
    const current = existingIdentities[existingIndex];
    const merchantsSet = Array.from(
      new Set([...current.merchantSlugsVisited, input.merchantSlug])
    );
    const refsSet = Array.from(new Set([input.orderRef, ...current.orderRefs]));
    const updated: GlobalBuyerIdentity = {
      ...current,
      normalizedEmail: current.normalizedEmail || normEmail,
      normalizedPhone: current.normalizedPhone || normPhone,
      displayName: displayName || current.displayName,
      merchantSlugsVisited: merchantsSet,
      orderRefs: refsSet,
      totalOrdersCount: current.totalOrdersCount + 1,
      totalEscrowOrdersCount:
        current.totalEscrowOrdersCount + (input.checkoutModeUsed === 'escrow' ? 1 : 0),
      totalDirectOrdersCount:
        current.totalDirectOrdersCount + (input.checkoutModeUsed === 'direct' ? 1 : 0),
      lastOrderAt: nowIso,
    };

    const nextList = [...existingIdentities];
    nextList[existingIndex] = updated;
    return {
      buyer: updated,
      identities: nextList,
      matchedExisting: true,
    };
  }

  const seed = normEmail || normPhone || `${displayName}:${nowIso}`;
  const created: GlobalBuyerIdentity = {
    buyer_user_id: computeStableBuyerId(seed),
    normalizedEmail: normEmail,
    normalizedPhone: normPhone,
    displayName,
    merchantSlugsVisited: [input.merchantSlug],
    orderRefs: [input.orderRef],
    totalOrdersCount: 1,
    totalEscrowOrdersCount: input.checkoutModeUsed === 'escrow' ? 1 : 0,
    totalDirectOrdersCount: input.checkoutModeUsed === 'direct' ? 1 : 0,
    createdAt: nowIso,
    lastOrderAt: nowIso,
  };

  return {
    buyer: created,
    identities: [created, ...existingIdentities],
    matchedExisting: false,
  };
}

// ============================================================================
// 7. DEAL-SPECIFIC ESCROW VIRTUAL ACCOUNT / CRYPTO REF GENERATOR
// ============================================================================

const CENTRAL_ESCROW_TREASURY_CRYPTO = {
  usdtTrc20Address: 'TMBiteCentralEscrowVault9xL4pQ7vW2nK5c',
  usdcBaseAddress: '0xMb17eCe97ra1E5cr0wVau17Ba5e00000000042a1',
};

export function buildDealSpecificEscrowAccount(params: {
  dealId: string;
  orderRef: string;
  buyerName: string;
  buyerUserId: string;
  vendorSlug: string;
  rail: MbiteEscrowCollectionRail;
  exactAmount: number;
  currency: string;
  ttlMinutes?: number;
  nowMs?: number;
}): MbiteVirtualAccountRecord {
  const nowMs = params.nowMs ?? Date.now();
  const ttlMinutes = params.ttlMinutes ?? 30;
  const expiresAtIso = new Date(nowMs + ttlMinutes * 60 * 1000).toISOString();

  const seed = `${params.dealId}:${params.orderRef}:${params.rail}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix8 = String(Math.abs(hash) % 100000000).padStart(8, '0');
  const buyerLabel = sanitizeBuyerDisplayForVirtualAccount(params.buyerName);
  const accountName = `MBITE ESCROW / ${buyerLabel}`;

  let accountNumber = `90${suffix8}`;
  let bankName = 'Moniepoint Microfinance Bank (Mbite Escrow)';
  let cryptoAddress: string | undefined;
  let cryptoReference: string | undefined;

  if (params.rail === 'paystack') {
    accountNumber = `81${suffix8}`;
    bankName = 'Wema Bank · Paystack Titan Escrow';
  } else if (params.rail === 'flutterwave') {
    accountNumber = `78${suffix8}`;
    bankName = 'Providus Bank · Flutterwave Escrow';
  } else if (params.rail === 'usdt_trc20') {
    accountNumber = `TRC20-${suffix8.slice(0, 6)}`;
    bankName = 'Mbite Central Vault · USDT (TRC-20)';
    cryptoAddress = CENTRAL_ESCROW_TREASURY_CRYPTO.usdtTrc20Address;
    cryptoReference = `MBT-${params.orderRef}-${suffix8.slice(0, 4)}`;
  } else if (params.rail === 'usdc_base') {
    accountNumber = `BASE-${suffix8.slice(0, 6)}`;
    bankName = 'Mbite Central Vault · USDC (Base Network)';
    cryptoAddress = CENTRAL_ESCROW_TREASURY_CRYPTO.usdcBaseAddress;
    cryptoReference = `MBT-${params.orderRef}-${suffix8.slice(0, 4)}`;
  }

  return {
    id: `va-${params.dealId}`,
    dealId: params.dealId,
    orderRef: params.orderRef,
    vendorSlug: params.vendorSlug,
    buyer_user_id: params.buyerUserId,
    rail: params.rail,
    accountNumber,
    bankName,
    accountName,
    exactAmount: params.exactAmount,
    currency: params.currency,
    cryptoAddress,
    cryptoReference,
    expiresAtIso,
    status: 'active',
    createdAt: new Date(nowMs).toISOString(),
  };
}

// ============================================================================
// 8. DOUBLE-ENTRY CENTRAL ESCROW LEDGER ENGINE
// ============================================================================

export function createEscrowDealAndLedgerEntries(params: {
  dealId: string;
  orderId: string;
  orderRef: string;
  vendorSlug: string;
  vendorName: string;
  buyer_user_id: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  currency: string;
  rail: MbiteEscrowCollectionRail;
  itemSubtotal: number;
  deliveryFee: number;
  discountAmount?: number;
  loyaltyDiscountAmount?: number;
  escrowFeeRatePercent?: number;
  splitMode: MbiteEscrowFeeSplitMode;
  markFundedNow?: boolean;
  nowMs?: number;
}): {
  deal: MbiteEscrowDeal;
  virtualAccount: MbiteVirtualAccountRecord;
  ledgerEntries: MbiteEscrowLedgerEntry[];
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const feeCalc = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: params.itemSubtotal,
    deliveryFee: params.deliveryFee,
    discountAmount: params.discountAmount,
    loyaltyDiscountAmount: params.loyaltyDiscountAmount,
    escrowFeeRatePercent: params.escrowFeeRatePercent,
    splitMode: params.splitMode,
    currency: params.currency,
  });

  const virtualAccount = buildDealSpecificEscrowAccount({
    dealId: params.dealId,
    orderRef: params.orderRef,
    buyerName: params.buyerName,
    buyerUserId: params.buyer_user_id,
    vendorSlug: params.vendorSlug,
    rail: params.rail,
    exactAmount: feeCalc.totalPayableByBuyer,
    currency: params.currency,
    nowMs,
  });

  if (params.markFundedNow) {
    virtualAccount.status = 'funded';
  }

  const { gatewayCost, netPlatformFee } = calculateEscrowGatewayCost({
    grossAmount: feeCalc.totalPayableByBuyer,
    escrowFeeTotal: feeCalc.escrowFeeTotal,
    rail: params.rail,
    currency: params.currency,
  });

  const status: MbiteEscrowDealStatus = params.markFundedNow
    ? 'funded_held'
    : 'awaiting_funding';

  const deal: MbiteEscrowDeal = {
    dealId: params.dealId,
    orderId: params.orderId,
    orderRef: params.orderRef,
    vendorSlug: params.vendorSlug,
    vendorName: params.vendorName,
    buyer_user_id: params.buyer_user_id,
    buyerName: params.buyerName,
    buyerEmail: normalizeBuyerEmail(params.buyerEmail),
    buyerPhone: params.buyerPhone,
    currency: params.currency,
    collectionRail: params.rail,
    itemSubtotal: feeCalc.netMerchandiseAmount,
    deliveryFee: feeCalc.deliveryFee,
    grossAmount: feeCalc.totalPayableByBuyer,
    escrowFeeTotal: feeCalc.escrowFeeTotal,
    gatewayCost,
    netPlatformFee,
    escrowFeeSplitMode: params.splitMode,
    buyerFeeShare: feeCalc.buyerFeeShare,
    sellerFeeShare: feeCalc.sellerFeeShare,
    buyerTotalPayable: feeCalc.totalPayableByBuyer,
    netMerchantPayout: feeCalc.netMerchantSettlement,
    virtualAccountNumber: virtualAccount.accountNumber,
    virtualAccountBank: virtualAccount.bankName,
    virtualAccountName: virtualAccount.accountName,
    cryptoDepositAddress: virtualAccount.cryptoAddress,
    cryptoReferenceTag: virtualAccount.cryptoReference,
    status,
    escrowStage: mapDealStatusToEscrowStage(status),
    createdAt: nowIso,
    fundedAt: params.markFundedNow ? nowIso : undefined,
  };

  if (!params.markFundedNow) {
    return { deal, virtualAccount, ledgerEntries: [] };
  }

  // Balanced Double-Entry Bookkeeping on Funding:
  // Debit: BUYER_INFLOW_CLEARING = totalPayableByBuyer
  // Credit: ESCROW_LIABILITY_HOLD = netMerchantPayout
  // Credit: PLATFORM_FEE_REVENUE = escrowFeeTotal
  // Sum(Debits) === netMerchantPayout + escrowFeeTotal === totalPayableByBuyer === Sum(Credits)
  const ledgerEntries = buildFundingDoubleEntryLines(deal, nowIso);
  return { deal, virtualAccount, ledgerEntries };
}

export function buildFundingDoubleEntryLines(
  deal: MbiteEscrowDeal,
  timestampIso = new Date().toISOString()
): MbiteEscrowLedgerEntry[] {
  const entries: MbiteEscrowLedgerEntry[] = [
    {
      id: `le-${deal.dealId}-inflow`,
      dealId: deal.dealId,
      orderRef: deal.orderRef,
      vendorSlug: deal.vendorSlug,
      buyer_user_id: deal.buyer_user_id,
      accountCode: 'BUYER_INFLOW_CLEARING',
      direction: 'debit',
      amount: deal.buyerTotalPayable,
      currency: deal.currency,
      description: `Buyer inflow settled on ${deal.virtualAccountNumber || deal.collectionRail} (${deal.virtualAccountName || 'MBITE ESCROW'})`,
      createdAt: timestampIso,
    },
    {
      id: `le-${deal.dealId}-hold`,
      dealId: deal.dealId,
      orderRef: deal.orderRef,
      vendorSlug: deal.vendorSlug,
      buyer_user_id: deal.buyer_user_id,
      accountCode: 'ESCROW_LIABILITY_HOLD',
      direction: 'credit',
      amount: deal.netMerchantPayout,
      currency: deal.currency,
      description: `Ring-fenced merchant escrow liability for ${deal.vendorName}`,
      createdAt: timestampIso,
    },
  ];

  if (deal.escrowFeeTotal > 0) {
    entries.push({
      id: `le-${deal.dealId}-fee`,
      dealId: deal.dealId,
      orderRef: deal.orderRef,
      vendorSlug: deal.vendorSlug,
      buyer_user_id: deal.buyer_user_id,
      accountCode: 'PLATFORM_FEE_REVENUE',
      direction: 'credit',
      amount: deal.escrowFeeTotal,
      currency: deal.currency,
      description: `Mbite Escrow Fee (${deal.escrowFeeSplitMode} split · Buyer ${formatCurrency(deal.buyerFeeShare, deal.currency)} / Merchant ${formatCurrency(deal.sellerFeeShare, deal.currency)})`,
      createdAt: timestampIso,
    });
  }

  return entries;
}

export function appendEscrowSettlementLedgerEntries(params: {
  deal: MbiteEscrowDeal;
  action: 'release_to_merchant' | 'refund_to_buyer';
  existingEntries: MbiteEscrowLedgerEntry[];
  payoutDestinationSummary?: string;
  payoutDestinationVerified?: boolean;
  payoutTransferRef?: string;
  nowIso?: string;
}): {
  deal: MbiteEscrowDeal;
  ledgerEntries: MbiteEscrowLedgerEntry[];
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const { deal } = params;

  const hasFundingEntries = params.existingEntries.some(
    (e) => e.dealId === deal.dealId && e.accountCode === 'BUYER_INFLOW_CLEARING'
  );
  const alreadySettled = params.existingEntries.some(
    (e) =>
      e.dealId === deal.dealId &&
      (e.accountCode === 'MERCHANT_PAYOUT_SETTLEMENT' ||
        e.accountCode === 'BUYER_REFUND_SETTLEMENT')
  );

  if (alreadySettled) {
    return { deal, ledgerEntries: params.existingEntries };
  }

  const transferRef =
    params.payoutTransferRef ||
    deal.payoutTransferRef ||
    (deal.collectionRail === 'usdt_trc20' || deal.collectionRail === 'usdc_base'
      ? `CHAIN-SET-${deal.orderRef}`
      : `NIBSS-SET-${deal.orderRef}`);
  const destSummary = params.payoutDestinationSummary || deal.payoutDestinationSummary;
  const destVerified = params.payoutDestinationVerified ?? deal.payoutDestinationVerified ?? true;

  const baseEntries = hasFundingEntries
    ? [...params.existingEntries]
    : [...buildFundingDoubleEntryLines(deal, deal.fundedAt || nowIso), ...params.existingEntries];

  const settlementEntries: MbiteEscrowLedgerEntry[] = [
    {
      id: `le-${deal.dealId}-release-dr`,
      dealId: deal.dealId,
      orderRef: deal.orderRef,
      vendorSlug: deal.vendorSlug,
      buyer_user_id: deal.buyer_user_id,
      accountCode: 'ESCROW_LIABILITY_HOLD',
      direction: 'debit',
      amount: deal.netMerchantPayout,
      currency: deal.currency,
      description:
        params.action === 'release_to_merchant'
          ? `Escrow hold cleared for payout to ${deal.vendorName}`
          : `Escrow hold reversed for buyer refund (${deal.buyerName})`,
      createdAt: nowIso,
    },
    {
      id: `le-${deal.dealId}-settle-cr`,
      dealId: deal.dealId,
      orderRef: deal.orderRef,
      vendorSlug: deal.vendorSlug,
      buyer_user_id: deal.buyer_user_id,
      accountCode:
        params.action === 'release_to_merchant'
          ? 'MERCHANT_PAYOUT_SETTLEMENT'
          : 'BUYER_REFUND_SETTLEMENT',
      direction: 'credit',
      amount: deal.netMerchantPayout,
      currency: deal.currency,
      description:
        params.action === 'release_to_merchant'
          ? `Merchant settlement payout credited (${destSummary || deal.vendorSlug} · Ref: ${transferRef})`
          : `Buyer refund settled to ${deal.buyerName}`,
      createdAt: nowIso,
    },
  ];

  const nextStatus: MbiteEscrowDealStatus =
    params.action === 'release_to_merchant'
      ? 'released_to_merchant'
      : 'refunded_to_buyer';

  const updatedDeal: MbiteEscrowDeal = {
    ...deal,
    status: nextStatus,
    escrowStage: mapDealStatusToEscrowStage(nextStatus),
    payoutDestinationSummary:
      params.action === 'release_to_merchant' ? destSummary : deal.payoutDestinationSummary,
    payoutDestinationVerified:
      params.action === 'release_to_merchant' ? destVerified : deal.payoutDestinationVerified,
    payoutTransferRef:
      params.action === 'release_to_merchant' ? transferRef : deal.payoutTransferRef,
    settledAt: nowIso,
  };

  return {
    deal: updatedDeal,
    ledgerEntries: [...settlementEntries, ...baseEntries],
  };
}

export function verifyDealLedgerBalanced(
  dealId: string,
  entries: MbiteEscrowLedgerEntry[]
): {
  balanced: boolean;
  totalDebits: number;
  totalCredits: number;
  variance: number;
} {
  const dealEntries = entries.filter((e) => e.dealId === dealId);
  let debits = 0;
  let credits = 0;
  for (const e of dealEntries) {
    if (e.direction === 'debit') debits += e.amount;
    else credits += e.amount;
  }
  const totalDebits = roundCurrency2(debits);
  const totalCredits = roundCurrency2(credits);
  const variance = roundCurrency2(Math.abs(totalDebits - totalCredits));
  return {
    balanced: variance < 0.02,
    totalDebits,
    totalCredits,
    variance,
  };
}

export interface CentralEscrowLedgerSummary {
  totalRingFencedLiabilityNgn: number;
  totalPlatformFeeRevenueNgn: number;
  totalGatewayCostNgn: number;
  totalNetPlatformFeeNgn: number;
  totalPendingPayoutsNgn: number;
  totalReleasedVolumeNgn: number;
  releasedDealsCount: number;
  activeDealsCount: number;
  activeDynamicAccountsCount: number;
  pendingPayoutDealsCount: number;
  unbalancedDealsCount: number;
  uniqueGlobalBuyersCount: number;
  multiMerchantBuyersCount: number;
}

export function computeCentralEscrowLedgerSummary(params: {
  deals: MbiteEscrowDeal[];
  entries: MbiteEscrowLedgerEntry[];
  globalBuyers: GlobalBuyerIdentity[];
  virtualAccounts?: MbiteVirtualAccountRecord[];
  usdToNgnRate?: number;
}): CentralEscrowLedgerSummary {
  const usdRate = params.usdToNgnRate || 1600;
  const toNgn = (amount: number, currency: string) =>
    (currency || 'NGN').toUpperCase() === 'USD' || (currency || '').toUpperCase() === 'USDT'
      ? Math.round(amount * usdRate)
      : Math.round(amount);

  let totalRingFencedLiabilityNgn = 0;
  let totalPlatformFeeRevenueNgn = 0;
  let totalGatewayCostNgn = 0;
  let totalNetPlatformFeeNgn = 0;
  let totalPendingPayoutsNgn = 0;
  let totalReleasedVolumeNgn = 0;
  let releasedDealsCount = 0;
  let activeDealsCount = 0;
  let pendingPayoutDealsCount = 0;
  let unbalancedDealsCount = 0;

  for (const deal of params.deals) {
    const netNgn = toNgn(deal.netMerchantPayout, deal.currency);
    const feeNgn = toNgn(deal.escrowFeeTotal, deal.currency);
    const costInfo = calculateEscrowGatewayCost({
      grossAmount: deal.grossAmount,
      escrowFeeTotal: deal.escrowFeeTotal,
      rail: deal.collectionRail,
      currency: deal.currency,
    });
    const gwCostNgn = toNgn(deal.gatewayCost ?? costInfo.gatewayCost, deal.currency);
    const netFeeNgn = toNgn(deal.netPlatformFee ?? costInfo.netPlatformFee, deal.currency);

    if (deal.status === 'funded_held' || deal.status === 'disputed_frozen') {
      totalRingFencedLiabilityNgn += netNgn;
      activeDealsCount += 1;
    }
    if (deal.status === 'funded_held') {
      totalPendingPayoutsNgn += netNgn;
      pendingPayoutDealsCount += 1;
    }
    if (deal.status === 'released_to_merchant') {
      totalReleasedVolumeNgn += netNgn;
      releasedDealsCount += 1;
    }
    if (deal.status !== 'awaiting_funding') {
      totalPlatformFeeRevenueNgn += feeNgn;
      totalGatewayCostNgn += gwCostNgn;
      totalNetPlatformFeeNgn += netFeeNgn;
      const check = verifyDealLedgerBalanced(deal.dealId, params.entries);
      if (!check.balanced) {
        unbalancedDealsCount += 1;
      }
    }
  }

  const activeDynamicAccountsCount = params.virtualAccounts
    ? params.virtualAccounts.filter((va) => va.status !== 'expired').length
    : params.deals.filter((d) => Boolean(d.virtualAccountNumber || d.cryptoDepositAddress)).length;

  const uniqueGlobalBuyersCount = params.globalBuyers.length;
  const multiMerchantBuyersCount = params.globalBuyers.filter(
    (b) => b.merchantSlugsVisited.length > 1
  ).length;

  return {
    totalRingFencedLiabilityNgn,
    totalPlatformFeeRevenueNgn,
    totalGatewayCostNgn,
    totalNetPlatformFeeNgn,
    totalPendingPayoutsNgn,
    totalReleasedVolumeNgn,
    releasedDealsCount,
    activeDealsCount,
    activeDynamicAccountsCount,
    pendingPayoutDealsCount,
    unbalancedDealsCount,
    uniqueGlobalBuyersCount,
    multiMerchantBuyersCount,
  };
}

// ============================================================================
// 9. INITIAL SEEDED DATA (MATCHES SEEDED ORDERS + MULTI-MERCHANT BUYER EXAMPLE)
// ============================================================================

export function createInitialDualCheckoutLedgerState(
  initialOrders: StandaloneMbiteOrder[]
): {
  globalBuyers: GlobalBuyerIdentity[];
  escrowDeals: MbiteEscrowDeal[];
  virtualAccounts: MbiteVirtualAccountRecord[];
  ledgerEntries: MbiteEscrowLedgerEntry[];
} {
  let globalBuyers: GlobalBuyerIdentity[] = [
    {
      buyer_user_id: 'BYR-48102944',
      normalizedEmail: 'chioma.okafor@gmail.com',
      normalizedPhone: '2348035558899',
      displayName: 'Chioma Okafor',
      merchantSlugsVisited: ['zara-luxe-lagos', 'kicks-abuja'],
      orderRefs: ['MB-89402', 'MB-88915'],
      totalOrdersCount: 2,
      totalEscrowOrdersCount: 1,
      totalDirectOrdersCount: 1,
      createdAt: '2026-10-14T11:20:00.000Z',
      lastOrderAt: '2026-11-22T14:00:00.000Z',
    },
    {
      buyer_user_id: 'BYR-77319022',
      normalizedEmail: 'segun.adebayo@outlook.com',
      normalizedPhone: '2348189990022',
      displayName: 'Segun Adebayo',
      merchantSlugsVisited: ['zara-luxe-lagos'],
      orderRefs: ['MB-89510'],
      totalOrdersCount: 1,
      totalEscrowOrdersCount: 1,
      totalDirectOrdersCount: 0,
      createdAt: '2026-11-18T09:15:00.000Z',
      lastOrderAt: '2026-11-22T12:15:00.000Z',
    },
  ];

  const escrowDeals: MbiteEscrowDeal[] = [];
  const virtualAccounts: MbiteVirtualAccountRecord[] = [];
  const ledgerEntries: MbiteEscrowLedgerEntry[] = [];

  const escrowSeedOrders = initialOrders.filter((o) => o.escrowProtected);

  escrowSeedOrders.forEach((ord, idx) => {
    const dealId = ord.escrowDealId || `ED-${ord.orderRef}`;
    const existingBuyer = globalBuyers.find(
      (b) => normalizeBuyerPhone(ord.buyerPhone) === b.normalizedPhone
    );
    const buyerUserId = existingBuyer?.buyer_user_id || `BYR-SEED-${idx + 1}`;
    const buyerEmail = existingBuyer?.normalizedEmail || `${ord.buyerName.toLowerCase().replace(/\s+/g, '.')}@buyer.ng`;

    const isDisputed = ord.escrowStatus === 'disputed' || ord.escrowStatus === 'escrow_frozen';
    const isReleased = ord.escrowStatus === 'released';
    const deliveryFee = ord.deliveryFee || 0;
    const itemSubtotal = Math.max(0, ord.totalAmount - deliveryFee - (ord.escrowFee || 0));

    const generated = createEscrowDealAndLedgerEntries({
      dealId,
      orderId: ord.id,
      orderRef: ord.orderRef,
      vendorSlug: ord.vendorSlug,
      vendorName: ord.vendorSlug === 'zara-luxe-lagos' ? 'Zara Luxe Lagos' : 'Kicks Abuja',
      buyer_user_id: buyerUserId,
      buyerName: ord.buyerName,
      buyerEmail,
      buyerPhone: ord.buyerPhone,
      currency: ord.currency || 'NGN',
      rail: idx % 2 === 0 ? 'monnify' : 'paystack',
      itemSubtotal,
      deliveryFee,
      escrowFeeRatePercent: 1,
      splitMode: 'buyer',
      markFundedNow: true,
      nowMs: ord.createdAt,
    });

    if (isDisputed) {
      generated.deal.status = 'disputed_frozen';
    } else if (isReleased) {
      const settled = appendEscrowSettlementLedgerEntries({
        deal: generated.deal,
        action: 'release_to_merchant',
        existingEntries: generated.ledgerEntries,
        nowIso: ord.escrowReleasedAt || new Date(ord.createdAt + 3600_000).toISOString(),
      });
      escrowDeals.push(settled.deal);
      virtualAccounts.push(generated.virtualAccount);
      ledgerEntries.push(...settled.ledgerEntries);
      return;
    }

    escrowDeals.push(generated.deal);
    virtualAccounts.push(generated.virtualAccount);
    ledgerEntries.push(...generated.ledgerEntries);
  });

  // Add one historical completed direct-checkout cross-merchant record for Chioma at Kicks Abuja
  const crossStoreDeal: MbiteEscrowDeal = {
    dealId: 'ED-MB-88915',
    orderId: 'ord-seed-cross-88915',
    orderRef: 'MB-88915',
    vendorSlug: 'kicks-abuja',
    vendorName: 'Kicks Abuja',
    buyer_user_id: 'BYR-48102944',
    buyerName: 'Chioma Okafor',
    buyerEmail: 'chioma.okafor@gmail.com',
    buyerPhone: '+234 803 555 8899',
    currency: 'NGN',
    collectionRail: 'flutterwave',
    itemSubtotal: 120000,
    deliveryFee: 4500,
    grossAmount: 125100,
    escrowFeeTotal: 1200,
    escrowFeeSplitMode: 'split_50_50',
    buyerFeeShare: 600,
    sellerFeeShare: 600,
    buyerTotalPayable: 125100,
    netMerchantPayout: 123900,
    virtualAccountNumber: '7849201833',
    virtualAccountBank: 'Providus Bank · Flutterwave Escrow',
    virtualAccountName: 'MBITE ESCROW / CHIOMA OKAFOR',
    status: 'released_to_merchant',
    createdAt: '2026-10-14T11:20:00.000Z',
    fundedAt: '2026-10-14T11:25:00.000Z',
    settledAt: '2026-10-16T15:10:00.000Z',
  };

  const crossStoreVa: MbiteVirtualAccountRecord = {
    id: 'va-ED-MB-88915',
    dealId: 'ED-MB-88915',
    orderRef: 'MB-88915',
    vendorSlug: 'kicks-abuja',
    buyer_user_id: 'BYR-48102944',
    rail: 'flutterwave',
    accountNumber: '7849201833',
    bankName: 'Providus Bank · Flutterwave Escrow',
    accountName: 'MBITE ESCROW / CHIOMA OKAFOR',
    exactAmount: 125100,
    currency: 'NGN',
    expiresAtIso: '2026-10-14T11:50:00.000Z',
    status: 'funded',
    createdAt: '2026-10-14T11:20:00.000Z',
  };

  const crossSettled = appendEscrowSettlementLedgerEntries({
    deal: crossStoreDeal,
    action: 'release_to_merchant',
    existingEntries: buildFundingDoubleEntryLines(crossStoreDeal, '2026-10-14T11:25:00.000Z'),
    payoutDestinationSummary: 'Moniepoint ••••8371 — KICKS AND STREETWEAR ABUJA LTD [Verified]',
    payoutDestinationVerified: true,
    payoutTransferRef: 'NIBSS-SET-88915',
    nowIso: '2026-10-16T15:10:00.000Z',
  });

  escrowDeals.push(crossSettled.deal);
  virtualAccounts.push(crossStoreVa);
  ledgerEntries.push(...crossSettled.ledgerEntries);

  return {
    globalBuyers,
    escrowDeals,
    virtualAccounts,
    ledgerEntries,
  };
}
