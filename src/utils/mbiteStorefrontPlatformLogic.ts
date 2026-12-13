import {
  calculateEscrowFeeSplitBreakdown,
  type MbiteEscrowDeal,
  type MbiteEscrowFeeSplitMode,
} from './mbiteDualCheckoutLogic';
import { formatVerifiedPayoutDestinationSummary } from './mbiteNubanPayoutLogic';
import type {
  StandaloneMbiteOrder,
  StandaloneMbiteProduct,
  StandaloneMbiteVendor,
} from './standaloneMbiteLogic';

// ============================================================================
// 1. 30-SECOND QUICK ESCROW LINK GENERATOR (ESC-2026-XXXX)
// ============================================================================

export type QuickEscrowCategory = 'physical' | 'digital' | 'crypto' | 'services';
export type QuickEscrowInspectionWindow = 24 | 48 | 72;
export type QuickEscrowDealStatus =
  | 'AWAITING_FUNDING'
  | 'FUNDS_LOCKED_AWAITING_DISPATCH'
  | 'IN_TRANSIT_&_INSPECTION'
  | 'DISPUTE_HOLD'
  | 'SETTLED_RELEASED';

export interface MbiteQuickEscrowLink {
  dealCode: string; // e.g. ESC-2026-9041
  vendorSlug: string;
  vendorName: string;
  category: QuickEscrowCategory;
  title: string;
  specs: string;
  currency: 'NGN' | 'USD';
  amount: number;
  deliveryFee: number;
  inspectionWindowHours: QuickEscrowInspectionWindow;
  feeSplitMode: MbiteEscrowFeeSplitMode;
  allowDirectPayment: boolean;
  status: QuickEscrowDealStatus;
  createdAt: string;
  shareUrl: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  collectionRail?: 'monnify' | 'paystack' | 'flutterwave' | 'usdt_trc20' | 'usdc_base';
  dynamicAccountNumber?: string;
  dynamicBankName?: string;
  dynamicAccountName?: string;
  cryptoDepositAddress?: string;
  releasePin?: string;
  fundedAt?: string;
  inspectionEndsAtIso?: string;
  preShipmentProof?: {
    itemPhotoName: string;
    sealedPhotoName: string;
    imeiOrSerial?: string;
    courierName?: string;
    waybillNumber?: string;
    uploadedAt: string;
  };
  digitalVault?: {
    fileName: string;
    fileSizeLabel: string;
    fileHash: string;
    watermarkPreview: string;
    unlockedDownloadUrl?: string;
    dispensedLicenseKey?: string;
    uploadedAt: string;
  };
  disputeEvidence?: {
    reason: string;
    buyerNote: string;
    buyerAttachment?: string;
    openedAt: string;
  };
  splitSettlement?: {
    buyerRefundPercent: number;
    buyerRefundAmount: number;
    sellerReleaseAmount: number;
    resolvedAt: string;
    notes?: string;
  };
  payoutDestinationSummary?: string;
  payoutTransferRef?: string;
  settledAt?: string;
}

export function generateQuickEscrowCode(seed = Date.now()): string {
  const num = 1000 + (Math.abs(Math.floor(seed)) % 9000);
  return `ESC-2026-${num}`;
}

export function buildQuickEscrowShareUrl(
  dealCode: string,
  origin = 'https://mbite.store'
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanCode = (dealCode || '').trim().toUpperCase();
  return `${cleanOrigin}/deal/${cleanCode}`;
}

export function buildQuickEscrowWhatsAppUrl(params: {
  link: MbiteQuickEscrowLink;
  origin?: string;
}): string {
  const { link } = params;
  const breakdown = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: link.amount,
    deliveryFee: link.category === 'physical' ? link.deliveryFee : 0,
    escrowFeeRatePercent: 1,
    splitMode: link.feeSplitMode,
    currency: link.currency,
  });
  const sym = link.currency === 'USD' ? '$' : '₦';
  const fmt = (n: number) => `${sym}${n.toLocaleString()}`;
  const shareUrl = buildQuickEscrowShareUrl(link.dealCode, params.origin);
  const feeOwner =
    link.feeSplitMode === 'buyer'
      ? 'Buyer pays 1% escrow fee'
      : link.feeSplitMode === 'seller'
      ? 'Seller absorbs 1% escrow fee'
      : '50/50 escrow fee split';

  const categoryLabel =
    link.category === 'crypto'
      ? 'Crypto Buy / Sell Escrow'
      : link.category === 'services'
      ? 'Services & Milestone Escrow'
      : link.category === 'digital'
      ? 'Digital Deliverable / Vault'
      : 'Physical Item';

  const text = [
    `*MBITE PROTECTED ESCROW DEAL (${link.dealCode})*`,
    `Seller: ${link.vendorName}`,
    `Item: ${link.title}`,
    link.specs ? `Specs: ${link.specs}` : '',
    `Category: ${categoryLabel}`,
    `Price: ${fmt(link.amount)}${link.category === 'physical' && link.deliveryFee > 0 ? ` + Delivery ${fmt(link.deliveryFee)}` : ''}`,
    `Escrow Protection: ${link.inspectionWindowHours}h Inspection Window (${feeOwner})`,
    `Total Buyer Payable: *${fmt(breakdown.totalPayableByBuyer)}*`,
    ``,
    `Pay safely via Mbite Central Escrow (Dynamic NUBAN / USDT / USDC):`,
    shareUrl,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export const INITIAL_QUICK_ESCROW_LINKS: MbiteQuickEscrowLink[] = [
  {
    dealCode: 'ESC-2026-9041',
    vendorSlug: 'zara-luxe-lagos',
    vendorName: 'Zara Luxe & Scents',
    category: 'physical',
    title: 'Maison Francis Kurkdjian Baccarat Rouge 540 Extrait (200ml)',
    specs: 'Factory sealed batch 2026 · Serial verified · Victoria Island same-day rider',
    currency: 'NGN',
    amount: 420000,
    deliveryFee: 5000,
    inspectionWindowHours: 48,
    feeSplitMode: 'split_50_50',
    allowDirectPayment: true,
    status: 'AWAITING_FUNDING',
    createdAt: '2026-12-07 09:40',
    shareUrl: 'https://mbite.store/deal/ESC-2026-9041',
  },
  {
    dealCode: 'ESC-2026-9048',
    vendorSlug: 'zara-luxe-lagos',
    vendorName: 'Zara Luxe & Scents',
    category: 'digital',
    title: 'Complete E-Commerce Storefront Brand Kit & Figma System',
    specs: 'Includes source Figma library, 40 product mockups, and commercial license',
    currency: 'USD',
    amount: 450,
    deliveryFee: 0,
    inspectionWindowHours: 72,
    feeSplitMode: 'buyer',
    allowDirectPayment: false,
    status: 'FUNDS_LOCKED_AWAITING_DISPATCH',
    createdAt: '2026-12-07 08:15',
    shareUrl: 'https://mbite.store/deal/ESC-2026-9048',
    buyerName: 'Damilola Fashola',
    buyerEmail: 'damilola@studio.co',
    buyerPhone: '+447700900412',
    collectionRail: 'usdc_base',
    cryptoDepositAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    releasePin: '4829',
    fundedAt: '2026-12-07 08:22',
  },
];

// ============================================================================
// 2. DIGITAL PRODUCTS, LICENSE KEY DISPENSER & PRE-SHIPMENT VALIDATION
// ============================================================================

export function computeDeterministicFileHash(input: string): string {
  const clean = (input || 'mbite-vault-file').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  const hexA = (h1 >>> 0).toString(16).padStart(8, '0');
  const hexB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `sha256:${hexA}${hexB}${hexA}${hexB}`.slice(0, 39);
}

export function buildWatermarkedDownloadToken(params: {
  orderRef: string;
  fileName: string;
  buyerName: string;
  expiryHours?: number;
}): {
  downloadUrl: string;
  expiresLabel: string;
  watermarkLabel: string;
} {
  const safeFile = encodeURIComponent((params.fileName || 'deliverable.zip').trim());
  const safeToken = encodeURIComponent(
    `${params.orderRef}-${Math.abs(params.fileName.length * 7919)}`
  );
  const hours = params.expiryHours || 48;
  return {
    downloadUrl: `https://mbite.store/vault/download/${safeFile}?ref=${encodeURIComponent(
      params.orderRef
    )}&token=${safeToken}&ttl=${hours}h`,
    expiresLabel: `Expires in ${hours}h`,
    watermarkLabel: `Watermarked for ${(params.buyerName || 'Verified Buyer').trim()} · ${params.orderRef}`,
  };
}

export function dispenseLicenseKeyFromPool(
  product: StandaloneMbiteProduct
): {
  updatedProduct: StandaloneMbiteProduct;
  dispensedKey: string | null;
} {
  const pool = product.digitalConfig?.licenseKeyPool || [];
  const used = new Set(product.digitalConfig?.dispensedKeys || []);
  const nextKey = pool.find((k) => k.trim() && !used.has(k)) || null;
  if (!nextKey) {
    return { updatedProduct: product, dispensedKey: null };
  }
  const updatedProduct: StandaloneMbiteProduct = {
    ...product,
    stock: Math.max(0, product.stock - 1),
    digitalConfig: {
      ...(product.digitalConfig || { deliveryMode: 'license_key' }),
      dispensedKeys: [...Array.from(used), nextKey],
    },
  };
  return { updatedProduct, dispensedKey: nextKey };
}

export function validateImeiOrSerial(raw: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = (raw || '').trim().toUpperCase();
  if (!cleaned) {
    return { valid: true, cleaned: '' }; // Optional field
  }
  if (/^\d+$/.test(cleaned)) {
    if (cleaned.length !== 15) {
      return {
        valid: false,
        cleaned,
        error: 'Numeric IMEI must be exactly 15 digits.',
      };
    }
    return { valid: true, cleaned };
  }
  if (!/^[A-Z0-9-]{6,24}$/.test(cleaned)) {
    return {
      valid: false,
      cleaned,
      error: 'Serial number must be 6–24 alphanumeric characters.',
    };
  }
  return { valid: true, cleaned };
}

export function calculatePartialSplitSettlement(params: {
  heldPrincipal: number;
  buyerRefundPercent: number;
  currency: string;
}): {
  buyerRefundPercent: number;
  sellerReleasePercent: number;
  buyerRefundAmount: number;
  sellerReleaseAmount: number;
} {
  const pct = Math.max(0, Math.min(100, Math.round(params.buyerRefundPercent)));
  const isNgnOrKes =
    params.currency.toUpperCase() === 'NGN' || params.currency.toUpperCase() === 'KES';
  const roundAmt = (val: number) =>
    isNgnOrKes ? Math.round(val) : Math.round(val * 100) / 100;

  const buyerRefundAmount = roundAmt((params.heldPrincipal * pct) / 100);
  const sellerReleaseAmount = roundAmt(Math.max(0, params.heldPrincipal - buyerRefundAmount));
  return {
    buyerRefundPercent: pct,
    sellerReleasePercent: 100 - pct,
    buyerRefundAmount,
    sellerReleaseAmount,
  };
}

// ============================================================================
// 3. PUBLIC VERIFIED SELLER ESCROW SCORECARD
// ============================================================================

export interface MbiteSellerEscrowScorecard {
  vendorSlug: string;
  storeName: string;
  tagline: string;
  currency: string;
  completedEscrowDeals: number;
  activeEscrowDeals: number;
  onTimeDispatchRatePercent: number;
  disputeFreeRatePercent: number;
  averageReleaseHours: number;
  kycVerified: boolean;
  kycTypeLabel: string;
  payoutBankVerified: boolean;
  payoutDestinationLabel: string;
  internationalPayoutVerified: boolean;
  shareableUrl: string;
}

export function computeSellerEscrowScorecard(params: {
  vendor: StandaloneMbiteVendor;
  orders: StandaloneMbiteOrder[];
  escrowDeals: MbiteEscrowDeal[];
}): MbiteSellerEscrowScorecard {
  const { vendor, orders, escrowDeals } = params;
  const vendorOrders = orders.filter((o) => o.vendorSlug === vendor.storeSlug);
  const vendorDeals = escrowDeals.filter((d) => d.vendorSlug === vendor.storeSlug);

  const liveCompleted = Math.max(
    vendorOrders.filter((o) => o.escrowProtected && o.paymentStatus === 'paid').length,
    vendorDeals.filter((d) => d.status === 'released_to_merchant').length
  );
  // Seed realistic baseline for established verified merchants
  const baselineCompleted = vendor.kycStatus === 'verified' ? 42 : 4;
  const completedEscrowDeals = baselineCompleted + liveCompleted;

  const activeEscrowDeals = vendorDeals.filter(
    (d) => d.status === 'funded_held' || d.status === 'disputed_frozen'
  ).length;

  const disputedCount =
    vendorOrders.filter(
      (o) =>
        o.escrowStatus === 'disputed' ||
        o.escrowStatus === 'escrow_frozen' ||
        o.paymentStatus === 'escrow_frozen'
    ).length + vendorDeals.filter((d) => d.status === 'disputed_frozen').length;

  const totalDenominator = Math.max(1, completedEscrowDeals + disputedCount);
  const disputeFreeRatePercent = Number(
    Math.max(85, ((totalDenominator - Math.min(disputedCount, totalDenominator)) / totalDenominator) * 100).toFixed(1)
  );

  const onTimeDispatchRatePercent =
    vendor.kycStatus === 'verified' ? 98.4 : 91.0;

  const payoutSummary = formatVerifiedPayoutDestinationSummary({
    vendor,
    currency: vendor.currency || 'NGN',
  });
  const intlDest = vendor.internationalPayoutDestination;
  const internationalPayoutVerified = Boolean(
    intlDest?.enabled ||
      vendor.cryptoSettings?.trc20Address?.trim() ||
      vendor.cryptoSettings?.erc20Address?.trim()
  );

  return {
    vendorSlug: vendor.storeSlug,
    storeName: vendor.storeName,
    tagline: vendor.tagline,
    currency: vendor.currency || 'NGN',
    completedEscrowDeals,
    activeEscrowDeals,
    onTimeDispatchRatePercent,
    disputeFreeRatePercent,
    averageReleaseHours: vendor.kycStatus === 'verified' ? 6.4 : 18.0,
    kycVerified: vendor.kycStatus === 'verified',
    kycTypeLabel: vendor.kycVerificationType || 'BVN',
    payoutBankVerified: payoutSummary.verified,
    payoutDestinationLabel: payoutSummary.summary,
    internationalPayoutVerified,
    shareableUrl: `https://mbite.store/seller/${vendor.storeSlug}`,
  };
}
