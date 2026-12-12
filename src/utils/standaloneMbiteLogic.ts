import { formatCurrency, USD_REFERENCE_RATES } from './currency.ts';
import {
  calculateEscrowBreakdown,
  DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  routeEscrowSplitPayment,
  type EscrowSplitRoutingRecord,
  type MbiteArbitrationDecision,
  type PlatformEscrowAccountsConfig,
} from './escrow.ts';
import type {
  MbiteAuditTrailEntry,
  MbitePinRoutingRule,
  MbiteRiderDispatchSummary,
  MbiteSettlementCurrency,
} from './mbiteVirtualEscrowLogic.ts';
import type {
  MbiteDirectGatewayId,
  MbiteEscrowFeeSplitMode,
  MbiteProductCheckoutModeOverride,
  MbiteVendorDualCheckoutConfig,
} from './mbiteDualCheckoutLogic.ts';
import type {
  MbiteInternationalPayoutDestination,
  MbiteVerifiedNgnPayoutAccount,
  NubanVerificationProvider,
  SellerIdentityMatchStatus,
} from './mbiteNubanPayoutLogic.ts';

export type StandaloneMbitePlanTier = 'Free' | 'Starter' | 'Pro';
export type StandaloneMbiteStoreStatus = 'Active' | 'Suspended' | 'Trial';
export type StandaloneMbiteFiatCurrency = 'NGN' | 'GHS' | 'KES' | 'USD';
export type StandaloneMbitePaymentMethod =
  | 'Direct Bank Transfer'
  | 'Mobile Money'
  | 'USDT/USDC Crypto Payment';
export type StandaloneMbiteCryptoNetwork = 'TRC20' | 'ERC20';

export interface StandaloneMbiteBankDetails {
  bankCode?: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  verifiedNuban?: boolean;
  verificationProvider?: NubanVerificationProvider;
  identityMatchStatus?: SellerIdentityMatchStatus;
  verifiedAt?: string;
}

export interface StandaloneMbiteMobileMoneyDetails {
  provider: string;
  number: string;
  accountName: string;
}

export interface StandaloneMbiteCryptoSettings {
  enabled: boolean;
  trc20Address: string;
  erc20Address: string;
  preferredNetwork: StandaloneMbiteCryptoNetwork;
}

export interface StandaloneMbiteDeliveryZone {
  id: string;
  name: string;
  description?: string;
  flatRate: number; // Stored in vendor's base currency (e.g. NGN)
  isActive: boolean;
}

export type StandaloneMbiteCouponType = 'percentage' | 'fixed' | 'free_shipping';

export interface StandaloneMbiteCoupon {
  id: string;
  code: string;
  type: StandaloneMbiteCouponType;
  value: number; // Percentage (0-100) or flat discount in vendor base currency
  minOrderAmount?: number;
  isActive: boolean;
  usageCount: number;
}

export type StandaloneMbiteAccentColor =
  | 'emerald'
  | 'cobalt'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'rose'
  | 'crimson'
  | 'terracotta'
  | 'amber'
  | 'teal'
  | 'forest'
  | 'slate';
export type StandaloneMbiteCatalogLayout = 'grid' | 'list';

export interface StandaloneMbiteBrandingConfig {
  primaryAccentColor: StandaloneMbiteAccentColor;
  headerBannerUrl: string;
  catalogLayout: StandaloneMbiteCatalogLayout;
  announcementTicker: string;
  announcementEnabled: boolean;
  updatedAt?: string;
}

export interface MbiteBrandThemePalette {
  id: StandaloneMbiteAccentColor;
  label: string;
  hex: string;
  swatchClass: string;
  description: string;
  primaryButtonClass: string;
  activeTabClass: string;
  iconBgClass: string;
  accentTextClass: string;
  tickerBarClass: string;
  subtleSurfaceClass: string;
  ringFocusClass: string;
}

export interface StandaloneMbiteMarketingConfig {
  bannerEnabled: boolean;
  bannerText: string;
  coupons: StandaloneMbiteCoupon[];
}

export interface StandaloneMbiteAnalytics {
  totalSalesAmount: number;
  pendingSalesTransactions: number;
  pendingCustomerPayments: number;
  storefrontClickThroughs: number;
  escrowHeldAmount: number;
  escrowHeldCount: number;
  escrowReleasedAmount: number;
}

export interface StandaloneMbiteCustomDomainRequest {
  domain: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
}

export interface StandaloneMbiteVendor {
  id: string;
  storeName: string;
  ownerFullName: string;
  email: string;
  whatsappPhone: string;
  password?: string;
  storeSlug: string;
  tagline: string;
  currency: string;
  kycStatus: 'verified' | 'pending';
  kycVerificationType: 'BVN' | 'NIN' | 'CAC_RC';
  kycIdNumber: string;
  kycMandatory: boolean;
  bankDetails: StandaloneMbiteBankDetails;
  storefrontClickThroughs: number;
  createdAt: string;
  planTier?: StandaloneMbitePlanTier;
  status?: StandaloneMbiteStoreStatus;
  customDomainRequest?: StandaloneMbiteCustomDomainRequest | null;
  acceptedCurrencies?: StandaloneMbiteFiatCurrency[];
  mobileMoneyDetails?: StandaloneMbiteMobileMoneyDetails;
  cryptoSettings?: StandaloneMbiteCryptoSettings;
  deliveryZones?: StandaloneMbiteDeliveryZone[];
  marketingConfig?: StandaloneMbiteMarketingConfig;
  brandingConfig?: StandaloneMbiteBrandingConfig;
  escrowEnabled?: boolean;
  dualCheckoutConfig?: MbiteVendorDualCheckoutConfig;
  ngnPayoutAccounts?: MbiteVerifiedNgnPayoutAccount[];
  internationalPayoutDestination?: MbiteInternationalPayoutDestination;
}

export type StandaloneMbiteProductType =
  | 'physical'
  | 'digital_instant'
  | 'digital_milestone';

export interface StandaloneMbiteDigitalConfig {
  deliveryMode: 'download_link' | 'license_key' | 'milestone_vault';
  fileName?: string;
  fileSizeLabel?: string;
  fileHash?: string;
  watermarkText?: string;
  downloadExpiryHours?: number;
  licenseKeyPool?: string[];
  dispensedKeys?: string[];
}

export interface StandaloneMbiteProduct {
  id: string;
  vendorSlug: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  inStock: boolean;
  description: string;
  imageUrl: string;
  isUnpublishedByAdmin?: boolean;
  checkoutModeOverride?: MbiteProductCheckoutModeOverride;
  productType?: StandaloneMbiteProductType;
  variants?: string[];
  digitalConfig?: StandaloneMbiteDigitalConfig;
}

export interface StandaloneMbiteCartItem {
  product: StandaloneMbiteProduct;
  quantity: number;
  variantLabel?: string;
}

export type StandaloneMbiteOrderPaymentStatus =
  | 'paid'
  | 'pending_payment'
  | 'Pending WhatsApp Transfer'
  | 'escrow_funded'
  | 'escrow_held'
  | 'escrow_frozen'
  | 'refunded';

export type MbiteOrderFulfillmentStatus =
  | 'escrow_secured'
  | 'dispatched'
  | 'delivered'
  | 'disputed'
  | 'refunded'
  | 'pending_transfer';

export interface MbiteOrderChatMessage {
  id: string;
  senderRole: 'buyer' | 'vendor' | 'system';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface StandaloneMbiteOrder {
  id: string;
  orderRef: string;
  vendorSlug: string;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: string;
  buyerNote?: string;
  items: StandaloneMbiteCartItem[];
  totalAmount: number;
  paymentStatus: StandaloneMbiteOrderPaymentStatus;
  createdAt: number;
  currency?: string;
  paymentMethod?: StandaloneMbitePaymentMethod;
  cryptoNetwork?: StandaloneMbiteCryptoNetwork;
  deliveryZoneName?: string;
  deliveryFee?: number;
  couponCode?: string;
  discountAmount?: number;
  reminderSentAt?: string;
  escrowProtected?: boolean;
  escrowFee?: number;
  escrowStatus?:
    | 'escrow_funded'
    | 'held'
    | 'escrow_held'
    | 'released'
    | 'disputed'
    | 'escrow_frozen'
    | 'refunded';
  escrowFundedAt?: string;
  escrowProofAttachmentName?: string;
  escrowReleasedAt?: string;
  escrowRefundedAt?: string;
  escrowDisputeReason?: string;
  escrowDisputeEvidence?: string;
  escrowDisputeAttachmentName?: string;
  escrowDisputedAt?: string;
  fulfillmentStatus?: MbiteOrderFulfillmentStatus;
  settlementStatusLabel?: string;
  courierName?: string;
  dispatchedAt?: string;
  trackingWaybill?: string;
  dispatchReceiptRef?: string;
  transferReceiptRef?: string;
  vaultId?: string;
  vaultHeldPrincipal?: number;
  platformFeeCaptured?: number;
  arbitrationDecision?: MbiteArbitrationDecision;
  arbitrationNotes?: string;
  arbitrationResolvedAt?: string;
  notificationsSent?: string[];
  whatsappMessageText?: string;
  whatsappUrl?: string;
  orderMessages?: MbiteOrderChatMessage[];
  unreadByVendor?: boolean;
  unreadByBuyer?: boolean;
  // Dynamic Virtual Account, 4-Digit Delivery PIN, No-App Rider Dispatch & Diaspora Gifting
  virtualAccountNumber?: string;
  virtualAccountBank?: string;
  virtualAccountExpiresAt?: string;
  // Storefront Loyalty Points Tracking
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  loyaltyPointsEarned?: number;
  nibssSessionId?: string;
  deliveryPinHash?: string;
  deliveryPinDisplay?: string;
  pinDeliveredTo?: string;
  pinAttempts?: number;
  pinLocked?: boolean;
  isGift?: boolean;
  payerName?: string;
  payerContact?: string;
  recipientName?: string;
  recipientPhone?: string;
  recipientAddress?: string;
  giftNote?: string;
  pinRouting?: MbitePinRoutingRule;
  settlementCurrency?: MbiteSettlementCurrency;
  riderDispatch?: MbiteRiderDispatchSummary;
  auditTrail?: MbiteAuditTrailEntry[];
  // Dual Checkout Architecture (Merchant Direct Gateway vs Central Escrow + Global Buyer Identity)
  checkoutModeUsed?: 'direct' | 'escrow';
  directGatewayUsed?: MbiteDirectGatewayId;
  directGatewayRef?: string;
  buyerEmail?: string;
  globalBuyerId?: string;
  escrowDealId?: string;
  escrowFeeSplitMode?: MbiteEscrowFeeSplitMode;
  buyerEscrowFeeShare?: number;
  sellerEscrowFeeShare?: number;
  netMerchantPayout?: number;
  // Pre-Shipment Proof, Digital Pre-Delivery Vault & Split-Settlement
  inspectionWindowHours?: 24 | 48 | 72;
  inspectionEndsAtIso?: string;
  preShipmentProof?: {
    itemPhotoName: string;
    sealedPackagePhotoName: string;
    imeiOrSerial?: string;
    courierName?: string;
    waybillNumber?: string;
    uploadedAt: string;
  };
  digitalVault?: {
    mode: 'digital_instant' | 'digital_milestone';
    fileName?: string;
    fileSizeLabel?: string;
    fileHash?: string;
    watermarkPreview?: string;
    watermarkPreviewLabel?: string;
    unlockedDownloadUrl?: string;
    dispensedLicenseKey?: string;
    uploadedAt?: string;
    unlockedAt?: string;
    isUnlocked?: boolean;
  };
  splitSettlement?: {
    buyerRefundPercent: number;
    buyerRefundAmount: number;
    sellerReleaseAmount: number;
    resolvedAt: string;
    notes?: string;
  };
}

export interface StandaloneMbitePricingPlan {
  id: StandaloneMbitePlanTier;
  name: string;
  tagline: string;
  monthlyPriceNgn: number;
  annualPriceNgn: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxProductsLimit: number;
  featureFlags: {
    customDomainSupport: boolean;
    analyticsAccess: boolean;
    verifiedKycBadge: boolean;
    priorityWhatsAppRouting: boolean;
  };
  updatedAt: string;
}

export interface StandaloneMbiteModerationItem {
  id: string;
  targetType: 'product' | 'store';
  targetId: string;
  storeName: string;
  storeSlug: string;
  ownerEmail: string;
  itemTitle: string;
  category: string;
  flaggedSource: 'Automated AI Filter' | 'Buyer Report' | 'Brand Protection';
  reason: string;
  severity: 'high' | 'medium';
  reportedAt: string;
  status: 'flagged' | 'unpublished' | 'cleared';
}

export interface StandaloneMbiteBroadcast {
  id: string;
  title: string;
  message: string;
  audienceTier: 'All' | StandaloneMbitePlanTier;
  channels: ('WhatsApp' | 'Email' | 'Dashboard Banner')[];
  sentBy: string;
  sentAt: string;
  recipientsCount: number;
}

export interface MbiteSuperAdminKpis {
  totalActiveStores: number;
  totalStoresCount: number;
  monthlyRecurringRevenueNgn: number;
  monthlyRecurringRevenueUsd: number;
  totalProductsHosted: number;
  pendingCustomDomainRequests: number;
}

export function canAccessMbiteSuperAdmin(role?: string | null): boolean {
  return role === 'paysyncos_internal_admin';
}

export function computeMbiteSuperAdminKpis(
  vendors: StandaloneMbiteVendor[],
  products: StandaloneMbiteProduct[],
  plans: StandaloneMbitePricingPlan[]
): MbiteSuperAdminKpis {
  const planMap = new Map<StandaloneMbitePlanTier, StandaloneMbitePricingPlan>();
  for (const p of plans) {
    planMap.set(p.id, p);
  }

  let totalActiveStores = 0;
  let monthlyRecurringRevenueNgn = 0;
  let monthlyRecurringRevenueUsd = 0;
  let pendingCustomDomainRequests = 0;

  for (const v of vendors) {
    const status = v.status || 'Active';
    const tier = v.planTier || 'Pro';
    const plan = planMap.get(tier);

    if (status === 'Active') {
      totalActiveStores += 1;
      if (plan) {
        monthlyRecurringRevenueNgn += plan.monthlyPriceNgn;
        monthlyRecurringRevenueUsd += plan.monthlyPriceUsd;
      }
    }

    if (v.customDomainRequest?.status === 'pending') {
      pendingCustomDomainRequests += 1;
    }
  }

  const totalProductsHosted = products.filter((p) => !p.isUnpublishedByAdmin).length;

  return {
    totalActiveStores,
    totalStoresCount: vendors.length,
    monthlyRecurringRevenueNgn,
    monthlyRecurringRevenueUsd,
    totalProductsHosted,
    pendingCustomDomainRequests,
  };
}

export function filterMbiteAdminStores(
  vendors: StandaloneMbiteVendor[],
  searchQuery: string,
  statusFilter: 'All' | StandaloneMbiteStoreStatus
): StandaloneMbiteVendor[] {
  const q = (searchQuery || '').trim().toLowerCase();
  return vendors.filter((v) => {
    const effectiveStatus = v.status || 'Active';
    if (statusFilter !== 'All' && effectiveStatus !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      v.storeName.toLowerCase().includes(q) ||
      v.storeSlug.toLowerCase().includes(q) ||
      v.email.toLowerCase().includes(q) ||
      v.ownerFullName.toLowerCase().includes(q) ||
      v.whatsappPhone.toLowerCase().includes(q)
    );
  });
}

export function applyMbiteStorePlanChange(
  vendors: StandaloneMbiteVendor[],
  vendorId: string,
  newPlanTier: StandaloneMbitePlanTier
): StandaloneMbiteVendor[] {
  return vendors.map((v) => (v.id === vendorId ? { ...v, planTier: newPlanTier } : v));
}

export function toggleMbiteStoreSuspension(
  vendors: StandaloneMbiteVendor[],
  vendorId: string
): {
  updatedVendors: StandaloneMbiteVendor[];
  newStatus: StandaloneMbiteStoreStatus;
} {
  let nextStatus: StandaloneMbiteStoreStatus = 'Active';
  const updatedVendors = vendors.map((v) => {
    if (v.id !== vendorId) return v;
    const current = v.status || 'Active';
    nextStatus = current === 'Suspended' ? 'Active' : 'Suspended';
    return { ...v, status: nextStatus };
  });
  return { updatedVendors, newStatus: nextStatus };
}

export function deleteMbiteStoreById(
  vendors: StandaloneMbiteVendor[],
  products: StandaloneMbiteProduct[],
  vendorId: string
): {
  updatedVendors: StandaloneMbiteVendor[];
  updatedProducts: StandaloneMbiteProduct[];
  deletedVendor: StandaloneMbiteVendor | null;
} {
  const target = vendors.find((v) => v.id === vendorId) || null;
  if (!target) {
    return { updatedVendors: vendors, updatedProducts: products, deletedVendor: null };
  }
  return {
    updatedVendors: vendors.filter((v) => v.id !== vendorId),
    updatedProducts: products.filter((p) => p.vendorSlug !== target.storeSlug),
    deletedVendor: target,
  };
}

export function unpublishFlaggedModerationItem(
  moderationItems: StandaloneMbiteModerationItem[],
  products: StandaloneMbiteProduct[],
  vendors: StandaloneMbiteVendor[],
  moderationId: string
): {
  updatedModeration: StandaloneMbiteModerationItem[];
  updatedProducts: StandaloneMbiteProduct[];
  updatedVendors: StandaloneMbiteVendor[];
  targetItem: StandaloneMbiteModerationItem | null;
} {
  const targetItem = moderationItems.find((m) => m.id === moderationId) || null;
  if (!targetItem) {
    return {
      updatedModeration: moderationItems,
      updatedProducts: products,
      updatedVendors: vendors,
      targetItem: null,
    };
  }

  const updatedModeration = moderationItems.map((m) =>
    m.id === moderationId ? { ...m, status: 'unpublished' as const } : m
  );

  let updatedProducts = products;
  let updatedVendors = vendors;

  if (targetItem.targetType === 'product') {
    updatedProducts = products.map((p) =>
      p.id === targetItem.targetId
        ? { ...p, isUnpublishedByAdmin: true, inStock: false }
        : p
    );
  } else if (targetItem.targetType === 'store') {
    updatedVendors = vendors.map((v) =>
      v.id === targetItem.targetId || v.storeSlug === targetItem.storeSlug
        ? { ...v, status: 'Suspended' as const }
        : v
    );
  }

  return {
    updatedModeration,
    updatedProducts,
    updatedVendors,
    targetItem,
  };
}

export function sanitizeMbiteStoreSlug(raw: string): string {
  return (
    (raw || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-brand'
  );
}

export function sanitizeMbiteWhatsAppNumber(phone: string, defaultDialCode = '234'): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `${defaultDialCode}${digits.slice(1)}`;
  }
  return digits;
}

export interface Step1ValidationInput {
  storeName: string;
  ownerFullName: string;
  email: string;
  whatsappPhone: string;
  password: string;
  storeSlug: string;
}

export function validateVendorStep1Credentials(input: Step1ValidationInput): {
  valid: boolean;
  error: string | null;
  normalizedSlug: string;
} {
  if (!input.storeName || input.storeName.trim().length < 2) {
    return { valid: false, error: 'Please enter a valid Store Name (at least 2 characters).', normalizedSlug: '' };
  }
  if (!input.ownerFullName || input.ownerFullName.trim().length < 2) {
    return { valid: false, error: 'Please enter the Owner Full Name.', normalizedSlug: '' };
  }
  if (!input.email || !input.email.includes('@')) {
    return { valid: false, error: 'Please enter a valid email address.', normalizedSlug: '' };
  }
  const cleanPhone = sanitizeMbiteWhatsAppNumber(input.whatsappPhone);
  if (cleanPhone.length < 10) {
    return { valid: false, error: 'Please enter a valid WhatsApp phone number.', normalizedSlug: '' };
  }
  if (!input.password || input.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.', normalizedSlug: '' };
  }
  const normalizedSlug = sanitizeMbiteStoreSlug(input.storeSlug || input.storeName);
  const reservedSlugs = ['login', 'register', 'dashboard', 'admin', 'api', 'settings'];
  if (reservedSlugs.includes(normalizedSlug)) {
    return { valid: false, error: `The slug "${normalizedSlug}" is reserved. Please choose another store URL slug.`, normalizedSlug };
  }
  return { valid: true, error: null, normalizedSlug };
}

export interface Step2KycValidationInput {
  kycMandatory: boolean;
  kycVerificationType: 'BVN' | 'NIN' | 'CAC_RC';
  kycIdNumber: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
}

export function validateVendorStep2Kyc(input: Step2KycValidationInput): {
  valid: boolean;
  error: string | null;
} {
  if (input.kycMandatory) {
    const trimmedId = (input.kycIdNumber || '').trim();
    if (!trimmedId || trimmedId.length < 6) {
      return {
        valid: false,
        error: `Please provide a valid ${input.kycVerificationType} identification number for anti-fraud vendor verification.`,
      };
    }
  }
  if (!input.bankName || !input.bankName.trim()) {
    return { valid: false, error: 'Please select or enter your payout Bank Name.' };
  }
  const cleanAcc = (input.accountNumber || '').replace(/\D/g, '');
  if (cleanAcc.length !== 10) {
    return { valid: false, error: 'Please enter a valid 10-digit NUBAN Bank Account Number.' };
  }
  if (!input.accountName || input.accountName.trim().length < 3) {
    return { valid: false, error: 'Please enter the verified Bank Account Name.' };
  }
  return { valid: true, error: null };
}

export function computeStandaloneVendorAnalytics(
  orders: StandaloneMbiteOrder[],
  storefrontClickThroughs: number,
  baseCurrency: string = 'NGN'
): StandaloneMbiteAnalytics {
  let totalSalesAmount = 0;
  let pendingSalesTransactions = 0;
  let pendingCustomerPayments = 0;
  let escrowHeldAmount = 0;
  let escrowHeldCount = 0;
  let escrowReleasedAmount = 0;

  for (const order of orders) {
    const normalizedAmount = convertMbiteAmount({
      amountInBase: order.totalAmount,
      fromCurrency: order.currency || baseCurrency,
      toCurrency: baseCurrency,
    });
    if (order.paymentStatus === 'paid') {
      totalSalesAmount += normalizedAmount;
      if (order.escrowProtected && order.escrowStatus === 'released') {
        const normalizedFee = convertMbiteAmount({
          amountInBase: order.escrowFee || 0,
          fromCurrency: order.currency || baseCurrency,
          toCurrency: baseCurrency,
        });
        escrowReleasedAmount += Math.max(0, normalizedAmount - normalizedFee);
      }
    } else if (
      order.paymentStatus === 'escrow_funded' ||
      order.paymentStatus === 'escrow_held' ||
      order.paymentStatus === 'escrow_frozen'
    ) {
      escrowHeldCount += 1;
      escrowHeldAmount += normalizedAmount;
    } else if (order.paymentStatus === 'refunded') {
      // Refunded orders are neither active sales nor pending WhatsApp transfers
    } else {
      pendingSalesTransactions += 1;
      pendingCustomerPayments += normalizedAmount;
    }
  }

  return {
    totalSalesAmount,
    pendingSalesTransactions,
    pendingCustomerPayments,
    storefrontClickThroughs,
    escrowHeldAmount,
    escrowHeldCount,
    escrowReleasedAmount,
  };
}

export const DEFAULT_MBITE_DELIVERY_ZONES: StandaloneMbiteDeliveryZone[] = [
  {
    id: 'zone-local-1',
    name: 'Zone 1: Local City',
    description: 'Same-day dispatch within Island / Mainland core',
    flatRate: 2000,
    isActive: true,
  },
  {
    id: 'zone-outskirts-2',
    name: 'Zone 2: Outskirts',
    description: 'Next-day dispatch to outer metro districts',
    flatRate: 4500,
    isActive: true,
  },
  {
    id: 'zone-interstate-3',
    name: 'Zone 3: Interstate',
    description: 'Nationwide park / DHL express delivery (2-4 days)',
    flatRate: 7500,
    isActive: true,
  },
];

export const DEFAULT_MBITE_MARKETING_CONFIG: StandaloneMbiteMarketingConfig = {
  bannerEnabled: true,
  bannerText: '⚡ Weekend Clearance: Use code SAVE10 for 10% off!',
  coupons: [
    {
      id: 'cpn-save10',
      code: 'SAVE10',
      type: 'percentage',
      value: 10,
      minOrderAmount: 0,
      isActive: true,
      usageCount: 14,
    },
    {
      id: 'cpn-freeship',
      code: 'FREESHIP',
      type: 'free_shipping',
      value: 0,
      minOrderAmount: 20000,
      isActive: true,
      usageCount: 6,
    },
  ],
};

export const MBITE_BRAND_ACCENT_THEMES: Record<StandaloneMbiteAccentColor, MbiteBrandThemePalette> =
  {
    emerald: {
      id: 'emerald',
      label: 'Emerald',
      hex: '#059669',
      swatchClass: 'bg-emerald-600',
      description: 'WhatsApp commerce & fintech green',
      primaryButtonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      activeTabClass: 'bg-emerald-600 text-white border-emerald-600',
      iconBgClass: 'bg-emerald-600 text-white',
      accentTextClass: 'text-emerald-700',
      tickerBarClass: 'bg-emerald-950 text-emerald-100 border-emerald-800',
      subtleSurfaceClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
      ringFocusClass: 'focus:ring-emerald-500',
    },
    cobalt: {
      id: 'cobalt',
      label: 'Electric Cobalt',
      hex: '#2563EB',
      swatchClass: 'bg-[#2563EB]',
      description: 'Spatial fintech, tech & gadgets',
      primaryButtonClass: 'bg-[#2563EB] hover:bg-blue-700 text-white',
      activeTabClass: 'bg-[#2563EB] text-white border-[#2563EB]',
      iconBgClass: 'bg-[#2563EB] text-white',
      accentTextClass: 'text-[#2563EB]',
      tickerBarClass: 'bg-blue-950 text-blue-100 border-blue-800',
      subtleSurfaceClass: 'bg-[#EFF6FF] border-[#BFDBFE] text-blue-950',
      ringFocusClass: 'focus:ring-[#2563EB]',
    },
    indigo: {
      id: 'indigo',
      label: 'Indigo',
      hex: '#4F46E5',
      swatchClass: 'bg-indigo-600',
      description: 'Modern retail & electronics',
      primaryButtonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
      activeTabClass: 'bg-indigo-600 text-white border-indigo-600',
      iconBgClass: 'bg-indigo-600 text-white',
      accentTextClass: 'text-indigo-700',
      tickerBarClass: 'bg-indigo-950 text-indigo-100 border-indigo-800',
      subtleSurfaceClass: 'bg-indigo-50/70 border-indigo-200 text-indigo-950',
      ringFocusClass: 'focus:ring-indigo-500',
    },
    violet: {
      id: 'violet',
      label: 'Royal Violet',
      hex: '#7C3AED',
      swatchClass: 'bg-violet-600',
      description: 'Creator drops & fragrance studios',
      primaryButtonClass: 'bg-violet-600 hover:bg-violet-700 text-white',
      activeTabClass: 'bg-violet-600 text-white border-violet-600',
      iconBgClass: 'bg-violet-600 text-white',
      accentTextClass: 'text-violet-700',
      tickerBarClass: 'bg-violet-950 text-violet-100 border-violet-800',
      subtleSurfaceClass: 'bg-violet-50/70 border-violet-200 text-violet-950',
      ringFocusClass: 'focus:ring-violet-500',
    },
    fuchsia: {
      id: 'fuchsia',
      label: 'Orchid Fuchsia',
      hex: '#C026D3',
      swatchClass: 'bg-fuchsia-600',
      description: 'Glam boutiques & hair ateliers',
      primaryButtonClass: 'bg-fuchsia-600 hover:bg-fuchsia-700 text-white',
      activeTabClass: 'bg-fuchsia-600 text-white border-fuchsia-600',
      iconBgClass: 'bg-fuchsia-600 text-white',
      accentTextClass: 'text-fuchsia-700',
      tickerBarClass: 'bg-fuchsia-950 text-fuchsia-100 border-fuchsia-800',
      subtleSurfaceClass: 'bg-fuchsia-50/70 border-fuchsia-200 text-fuchsia-950',
      ringFocusClass: 'focus:ring-fuchsia-500',
    },
    rose: {
      id: 'rose',
      label: 'Rose',
      hex: '#E11D48',
      swatchClass: 'bg-rose-600',
      description: 'Beauty, skincare & bridal fashion',
      primaryButtonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
      activeTabClass: 'bg-rose-600 text-white border-rose-600',
      iconBgClass: 'bg-rose-600 text-white',
      accentTextClass: 'text-rose-700',
      tickerBarClass: 'bg-rose-950 text-rose-100 border-rose-800',
      subtleSurfaceClass: 'bg-rose-50/70 border-rose-200 text-rose-950',
      ringFocusClass: 'focus:ring-rose-500',
    },
    crimson: {
      id: 'crimson',
      label: 'Crimson',
      hex: '#DC2626',
      swatchClass: 'bg-red-600',
      description: 'Streetwear, sneakers & flash drops',
      primaryButtonClass: 'bg-red-600 hover:bg-red-700 text-white',
      activeTabClass: 'bg-red-600 text-white border-red-600',
      iconBgClass: 'bg-red-600 text-white',
      accentTextClass: 'text-red-700',
      tickerBarClass: 'bg-red-950 text-red-100 border-red-800',
      subtleSurfaceClass: 'bg-red-50/70 border-red-200 text-red-950',
      ringFocusClass: 'focus:ring-red-500',
    },
    terracotta: {
      id: 'terracotta',
      label: 'Terracotta',
      hex: '#EA580C',
      swatchClass: 'bg-orange-600',
      description: 'Artisanal food, home & ceramics',
      primaryButtonClass: 'bg-orange-600 hover:bg-orange-700 text-white',
      activeTabClass: 'bg-orange-600 text-white border-orange-600',
      iconBgClass: 'bg-orange-600 text-white',
      accentTextClass: 'text-orange-700',
      tickerBarClass: 'bg-orange-950 text-orange-100 border-orange-800',
      subtleSurfaceClass: 'bg-orange-50/70 border-orange-200 text-orange-950',
      ringFocusClass: 'focus:ring-orange-500',
    },
    amber: {
      id: 'amber',
      label: 'Amber',
      hex: '#D97706',
      swatchClass: 'bg-amber-600',
      description: 'Oud fragrances & warm lifestyle',
      primaryButtonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      activeTabClass: 'bg-amber-600 text-white border-amber-600',
      iconBgClass: 'bg-amber-600 text-white',
      accentTextClass: 'text-amber-700',
      tickerBarClass: 'bg-amber-950 text-amber-100 border-amber-800',
      subtleSurfaceClass: 'bg-amber-50/70 border-amber-200 text-amber-950',
      ringFocusClass: 'focus:ring-amber-500',
    },
    teal: {
      id: 'teal',
      label: 'Ocean Teal',
      hex: '#0D9488',
      swatchClass: 'bg-teal-600',
      description: 'Wellness, pharmacy & organic spa',
      primaryButtonClass: 'bg-teal-600 hover:bg-teal-700 text-white',
      activeTabClass: 'bg-teal-600 text-white border-teal-600',
      iconBgClass: 'bg-teal-600 text-white',
      accentTextClass: 'text-teal-700',
      tickerBarClass: 'bg-teal-950 text-teal-100 border-teal-800',
      subtleSurfaceClass: 'bg-teal-50/70 border-teal-200 text-teal-950',
      ringFocusClass: 'focus:ring-teal-500',
    },
    forest: {
      id: 'forest',
      label: 'Deep Forest',
      hex: '#166534',
      swatchClass: 'bg-green-800',
      description: 'Quiet luxury & botanical goods',
      primaryButtonClass: 'bg-green-800 hover:bg-green-900 text-white',
      activeTabClass: 'bg-green-800 text-white border-green-800',
      iconBgClass: 'bg-green-800 text-white',
      accentTextClass: 'text-green-800',
      tickerBarClass: 'bg-green-950 text-green-100 border-green-900',
      subtleSurfaceClass: 'bg-green-50/70 border-green-200 text-green-950',
      ringFocusClass: 'focus:ring-green-800',
    },
    slate: {
      id: 'slate',
      label: 'Obsidian',
      hex: '#09090B',
      swatchClass: 'bg-[#09090B]',
      description: 'Minimalist editorial monochrome',
      primaryButtonClass: 'bg-[#09090B] hover:bg-zinc-800 text-white',
      activeTabClass: 'bg-[#09090B] text-white border-[#09090B]',
      iconBgClass: 'bg-[#09090B] text-white',
      accentTextClass: 'text-[#09090B]',
      tickerBarClass: 'bg-[#09090B] text-zinc-100 border-zinc-800',
      subtleSurfaceClass: 'bg-[#F4F4F5] border-zinc-300 text-[#09090B]',
      ringFocusClass: 'focus:ring-zinc-700',
    },
  };

export const MBITE_PRESET_HEADER_BANNERS: {
  id: string;
  label: string;
  url: string;
}[] = [
  {
    id: 'luxury-boutique',
    label: 'Luxury Fashion & Fragrance Boutique',
    url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80',
  },
  {
    id: 'beauty-cosmetics',
    label: 'Skincare & Beauty Atelier',
    url: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1400&q=80',
  },
  {
    id: 'streetwear-kicks',
    label: 'Sneakers & Urban Streetwear',
    url: 'https://images.unsplash.com/photo-1556906781-9a412961c28c?auto=format&fit=crop&w=1400&q=80',
  },
  {
    id: 'supermarket-pharmacy',
    label: 'Supermarket & Pharmacy Essentials',
    url: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1400&q=80',
  },
];

export const DEFAULT_MBITE_BRANDING_CONFIG: StandaloneMbiteBrandingConfig = {
  primaryAccentColor: 'emerald',
  headerBannerUrl: '',
  catalogLayout: 'grid',
  announcementTicker: '⚡ Weekend Clearance: Use code SAVE10 for 10% off!',
  announcementEnabled: true,
};

export function getMbiteBrandThemePalette(
  accent?: StandaloneMbiteAccentColor | string
): MbiteBrandThemePalette {
  if (accent && accent in MBITE_BRAND_ACCENT_THEMES) {
    return MBITE_BRAND_ACCENT_THEMES[accent as StandaloneMbiteAccentColor];
  }
  return MBITE_BRAND_ACCENT_THEMES.emerald;
}

export function updateVendorBrandingConfig(
  vendors: StandaloneMbiteVendor[],
  vendorSlug: string,
  updates: Partial<StandaloneMbiteBrandingConfig>
): StandaloneMbiteVendor[] {
  return vendors.map((v) => {
    if (v.storeSlug.toLowerCase() !== vendorSlug.toLowerCase()) return v;
    const normalized = normalizeStandaloneMbiteVendor(v);
    const currentBranding = normalized.brandingConfig || DEFAULT_MBITE_BRANDING_CONFIG;
    const nextBranding: StandaloneMbiteBrandingConfig = {
      ...currentBranding,
      ...updates,
      updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    const currentMarketing = normalized.marketingConfig || DEFAULT_MBITE_MARKETING_CONFIG;
    return {
      ...normalized,
      brandingConfig: nextBranding,
      marketingConfig: {
        ...currentMarketing,
        bannerText:
          updates.announcementTicker !== undefined
            ? updates.announcementTicker
            : nextBranding.announcementTicker,
        bannerEnabled:
          updates.announcementEnabled !== undefined
            ? updates.announcementEnabled
            : nextBranding.announcementEnabled,
      },
    };
  });
}

export function normalizeStandaloneMbiteVendor(
  vendor: StandaloneMbiteVendor
): StandaloneMbiteVendor {
  const resolvedMarketing = vendor.marketingConfig || {
    bannerEnabled: DEFAULT_MBITE_MARKETING_CONFIG.bannerEnabled,
    bannerText: DEFAULT_MBITE_MARKETING_CONFIG.bannerText,
    coupons: DEFAULT_MBITE_MARKETING_CONFIG.coupons.map((c) => ({ ...c })),
  };

  const resolvedBranding: StandaloneMbiteBrandingConfig = {
    primaryAccentColor:
      vendor.brandingConfig?.primaryAccentColor &&
      vendor.brandingConfig.primaryAccentColor in MBITE_BRAND_ACCENT_THEMES
        ? vendor.brandingConfig.primaryAccentColor
        : DEFAULT_MBITE_BRANDING_CONFIG.primaryAccentColor,
    headerBannerUrl:
      vendor.brandingConfig?.headerBannerUrl !== undefined
        ? vendor.brandingConfig.headerBannerUrl
        : DEFAULT_MBITE_BRANDING_CONFIG.headerBannerUrl,
    catalogLayout:
      vendor.brandingConfig?.catalogLayout === 'list' ? 'list' : 'grid',
    announcementTicker:
      vendor.brandingConfig?.announcementTicker !== undefined
        ? vendor.brandingConfig.announcementTicker
        : resolvedMarketing.bannerText || DEFAULT_MBITE_BRANDING_CONFIG.announcementTicker,
    announcementEnabled:
      vendor.brandingConfig?.announcementEnabled !== undefined
        ? vendor.brandingConfig.announcementEnabled
        : resolvedMarketing.bannerEnabled ?? true,
    updatedAt: vendor.brandingConfig?.updatedAt,
  };

  return {
    ...vendor,
    acceptedCurrencies:
      vendor.acceptedCurrencies && vendor.acceptedCurrencies.length > 0
        ? vendor.acceptedCurrencies
        : ['NGN', 'GHS', 'KES', 'USD'],
    mobileMoneyDetails: vendor.mobileMoneyDetails || {
      provider: 'MTN MoMo / M-Pesa Merchant',
      number: vendor.whatsappPhone || '+234 809 442 1180',
      accountName: vendor.bankDetails?.accountName || vendor.storeName.toUpperCase(),
    },
    cryptoSettings: vendor.cryptoSettings || {
      enabled: true,
      trc20Address: 'TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE',
      erc20Address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      preferredNetwork: 'TRC20',
    },
    deliveryZones:
      vendor.deliveryZones && vendor.deliveryZones.length > 0
        ? vendor.deliveryZones
        : DEFAULT_MBITE_DELIVERY_ZONES.map((z) => ({ ...z })),
    marketingConfig: {
      ...resolvedMarketing,
      bannerText: resolvedBranding.announcementTicker,
      bannerEnabled: resolvedBranding.announcementEnabled,
    },
    brandingConfig: resolvedBranding,
    escrowEnabled: vendor.escrowEnabled ?? true,
  };
}

export function convertMbiteAmount(params: {
  amountInBase: number;
  fromCurrency?: string;
  toCurrency?: string;
}): number {
  const from = (params.fromCurrency || 'NGN').toUpperCase() as keyof typeof USD_REFERENCE_RATES;
  const to = (params.toCurrency || 'NGN').toUpperCase() as keyof typeof USD_REFERENCE_RATES;
  const safeAmount = Math.max(0, Number(params.amountInBase) || 0);
  if (from === to) return safeAmount;

  const fromPerUsd = USD_REFERENCE_RATES[from] || 1600;
  const toPerUsd = USD_REFERENCE_RATES[to] || 1;
  const converted = (safeAmount / fromPerUsd) * toPerUsd;

  if (to === 'NGN' || to === 'KES') {
    return Math.round(converted);
  }
  return Math.round(converted * 100) / 100;
}

export interface EvaluateMbiteCouponResult {
  valid: boolean;
  coupon: StandaloneMbiteCoupon | null;
  discountAmount: number;
  shippingDiscount: number;
  error: string | null;
}

export function evaluateMbiteCoupon(params: {
  code: string;
  coupons: StandaloneMbiteCoupon[];
  subtotalInDisplayCurrency: number;
  deliveryFeeInDisplayCurrency: number;
  baseCurrency?: string;
  displayCurrency?: string;
}): EvaluateMbiteCouponResult {
  const cleanCode = (params.code || '').trim().toUpperCase();
  if (!cleanCode) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      shippingDiscount: 0,
      error: 'Enter a promo code to apply.',
    };
  }

  const matched = params.coupons.find(
    (c) => c.code.trim().toUpperCase() === cleanCode
  );
  if (!matched) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      shippingDiscount: 0,
      error: `Promo code "${cleanCode}" is invalid.`,
    };
  }
  if (!matched.isActive) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      shippingDiscount: 0,
      error: `Promo code "${cleanCode}" has expired or is paused.`,
    };
  }

  const minInDisplay = matched.minOrderAmount
    ? convertMbiteAmount({
        amountInBase: matched.minOrderAmount,
        fromCurrency: params.baseCurrency || 'NGN',
        toCurrency: params.displayCurrency || 'NGN',
      })
    : 0;

  if (minInDisplay > 0 && params.subtotalInDisplayCurrency < minInDisplay) {
    return {
      valid: false,
      coupon: null,
      discountAmount: 0,
      shippingDiscount: 0,
      error: `Minimum order of ${formatCurrency(
        minInDisplay,
        params.displayCurrency || 'NGN'
      )} required for ${cleanCode}.`,
    };
  }

  if (matched.type === 'percentage') {
    const pct = Math.min(100, Math.max(0, matched.value));
    const rawDiscount = (params.subtotalInDisplayCurrency * pct) / 100;
    const isWholeCurrency =
      (params.displayCurrency || 'NGN').toUpperCase() === 'NGN' ||
      (params.displayCurrency || 'NGN').toUpperCase() === 'KES';
    const discountAmount = isWholeCurrency
      ? Math.round(rawDiscount)
      : Math.round(rawDiscount * 100) / 100;
    return {
      valid: true,
      coupon: matched,
      discountAmount,
      shippingDiscount: 0,
      error: null,
    };
  }

  if (matched.type === 'fixed') {
    const convertedFlat = convertMbiteAmount({
      amountInBase: matched.value,
      fromCurrency: params.baseCurrency || 'NGN',
      toCurrency: params.displayCurrency || 'NGN',
    });
    const discountAmount = Math.min(params.subtotalInDisplayCurrency, convertedFlat);
    return {
      valid: true,
      coupon: matched,
      discountAmount,
      shippingDiscount: 0,
      error: null,
    };
  }

  // free_shipping
  return {
    valid: true,
    coupon: matched,
    discountAmount: 0,
    shippingDiscount: Math.max(0, params.deliveryFeeInDisplayCurrency),
    error: null,
  };
}

export interface MbiteCheckoutBreakdown {
  currency: string;
  subtotal: number;
  discountAmount: number;
  deliveryFeeRaw: number;
  shippingDiscount: number;
  netDeliveryFee: number;
  escrowFee: number;
  escrowProtected: boolean;
  finalTotal: number;
  appliedCoupon: StandaloneMbiteCoupon | null;
  couponError: string | null;
  loyaltyPointsAvailable: number;
  loyaltyPointsRedeemed: number;
  loyaltyDiscountAmount: number;
  loyaltyPointsEarnedPreview: number;
}

export interface StorefrontLoyaltyExpiryStatus {
  hasExpiringSoon: boolean;
  expiringPoints: number;
  daysUntilExpiry: number;
  expiryDateLabel: string;
}

export function computeStorefrontExpiringLoyaltyPoints(params: {
  availablePoints: number;
  expiringPoints?: number;
  daysUntilExpiry?: number;
  expiresAtTimestamp?: number;
  nowTimestamp?: number;
}): StorefrontLoyaltyExpiryStatus {
  const available = Math.max(0, Math.floor(params.availablePoints || 0));
  if (available <= 0) {
    return {
      hasExpiringSoon: false,
      expiringPoints: 0,
      daysUntilExpiry: 0,
      expiryDateLabel: '',
    };
  }

  const now = params.nowTimestamp ?? Date.now();
  let daysUntilExpiry =
    typeof params.daysUntilExpiry === 'number' && Number.isFinite(params.daysUntilExpiry)
      ? Math.max(1, Math.round(params.daysUntilExpiry))
      : undefined;

  if (
    daysUntilExpiry === undefined &&
    typeof params.expiresAtTimestamp === 'number' &&
    Number.isFinite(params.expiresAtTimestamp)
  ) {
    const diffMs = params.expiresAtTimestamp - now;
    daysUntilExpiry = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  }

  if (daysUntilExpiry === undefined) {
    daysUntilExpiry = 14;
  }

  const hasExpiringSoon = daysUntilExpiry > 0 && daysUntilExpiry <= 30;
  const rawExpiring =
    typeof params.expiringPoints === 'number' && Number.isFinite(params.expiringPoints)
      ? Math.max(0, Math.floor(params.expiringPoints))
      : Math.min(available, Math.max(50, Math.min(200, Math.floor(available * 0.4))));
  const expiringPoints = hasExpiringSoon ? Math.min(available, rawExpiring) : 0;

  const targetDate = new Date(now + daysUntilExpiry * 24 * 60 * 60 * 1000);
  const expiryDateLabel = targetDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  return {
    hasExpiringSoon: hasExpiringSoon && expiringPoints > 0,
    expiringPoints,
    daysUntilExpiry,
    expiryDateLabel,
  };
}

export interface StorefrontLoyaltyTransaction {
  id: string;
  orderRef: string;
  type: 'earned' | 'redeemed';
  points: number;
  nairaEquivalent: number;
  balanceAfter: number;
  description: string;
  dateLabel: string;
  timestamp: number;
}

export const INITIAL_STOREFRONT_LOYALTY_HISTORY: StorefrontLoyaltyTransaction[] = [
  {
    id: 'loy-tx-05',
    orderRef: 'MB-89402',
    type: 'earned',
    points: 185,
    nairaEquivalent: 185,
    balanceAfter: 500,
    description: 'Order Completed · Lattafa Khamrah EDP & Oud',
    dateLabel: 'Nov 24',
    timestamp: 1732449600000,
  },
  {
    id: 'loy-tx-04',
    orderRef: 'MB-89315',
    type: 'redeemed',
    points: 150,
    nairaEquivalent: 150,
    balanceAfter: 315,
    description: 'Points Discount Applied at Checkout',
    dateLabel: 'Nov 19',
    timestamp: 1732017600000,
  },
  {
    id: 'loy-tx-03',
    orderRef: 'MB-89120',
    type: 'earned',
    points: 240,
    nairaEquivalent: 240,
    balanceAfter: 465,
    description: 'Order Completed · Emerald Adire Silk Kaftan',
    dateLabel: 'Nov 12',
    timestamp: 1731412800000,
  },
  {
    id: 'loy-tx-02',
    orderRef: 'MB-88940',
    type: 'redeemed',
    points: 100,
    nairaEquivalent: 100,
    balanceAfter: 225,
    description: 'Points Discount Applied at Checkout',
    dateLabel: 'Nov 05',
    timestamp: 1730808000000,
  },
  {
    id: 'loy-tx-01',
    orderRef: 'MB-88710',
    type: 'earned',
    points: 325,
    nairaEquivalent: 325,
    balanceAfter: 325,
    description: 'Order Completed · Baccarat Rouge 540 Atomizer',
    dateLabel: 'Oct 28',
    timestamp: 1730116800000,
  },
];

export function getRecentStorefrontLoyaltyHistory(
  transactions?: StorefrontLoyaltyTransaction[],
  limit = 5
): StorefrontLoyaltyTransaction[] {
  let sourceList = transactions;
  if (!sourceList || sourceList.length === 0) {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = window.localStorage.getItem('mbite_storefront_loyalty_history_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            sourceList = parsed;
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }
  }
  const activeList =
    sourceList && sourceList.length > 0 ? sourceList : INITIAL_STOREFRONT_LOYALTY_HISTORY;
  const maxItems = Math.max(1, Math.floor(limit));

  return activeList
    .filter(
      (tx) =>
        tx &&
        (tx.type === 'earned' || tx.type === 'redeemed') &&
        typeof tx.points === 'number' &&
        tx.points > 0
    )
    .slice(0, maxItems);
}

export function appendStorefrontLoyaltyTransactions(
  existing: StorefrontLoyaltyTransaction[],
  params: {
    orderRef: string;
    pointsEarned: number;
    pointsRedeemed: number;
    startingBalance: number;
    description?: string;
    timestamp?: number;
  }
): StorefrontLoyaltyTransaction[] {
  const now = params.timestamp ?? Date.now();
  const dateLabel = new Date(now).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
  });
  const cleanRef = (params.orderRef || 'MB-ORDER').replace(/^#/, '').trim();
  const baseList =
    existing && existing.length > 0 ? existing : INITIAL_STOREFRONT_LOYALTY_HISTORY;
  const newEntries: StorefrontLoyaltyTransaction[] = [];

  let runningBalance = Math.max(0, Math.floor(params.startingBalance));
  const redeemed = Math.max(0, Math.floor(params.pointsRedeemed || 0));
  const earned = Math.max(0, Math.floor(params.pointsEarned || 0));

  if (redeemed > 0) {
    runningBalance = Math.max(0, runningBalance - redeemed);
    newEntries.unshift({
      id: `loy-tx-red-${cleanRef}-${now}`,
      orderRef: cleanRef,
      type: 'redeemed',
      points: redeemed,
      nairaEquivalent: redeemed,
      balanceAfter: runningBalance,
      description: 'Points Discount Applied at Checkout',
      dateLabel,
      timestamp: now,
    });
  }

  if (earned > 0) {
    runningBalance = Math.max(0, runningBalance + earned);
    newEntries.unshift({
      id: `loy-tx-ern-${cleanRef}-${now + 1}`,
      orderRef: cleanRef,
      type: 'earned',
      points: earned,
      nairaEquivalent: earned,
      balanceAfter: runningBalance,
      description: params.description?.trim() || `Order Completed · #${cleanRef}`,
      dateLabel,
      timestamp: now + 1,
    });
  }

  if (newEntries.length === 0) return baseList;
  return [...newEntries, ...baseList];
}

export function resolveAvailableStorefrontLoyaltyPoints(explicitPoints?: number): number {
  if (typeof explicitPoints === 'number' && Number.isFinite(explicitPoints)) {
    return Math.max(0, Math.floor(explicitPoints));
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem('mbite_storefront_buyer_points_v1');
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
      }
    } catch {
      // Ignore localStorage access errors
    }
  }
  return 500;
}

export function computeMbiteCheckoutBreakdown(params: {
  items: StandaloneMbiteCartItem[];
  baseCurrency?: string;
  displayCurrency?: string;
  deliveryZone?: StandaloneMbiteDeliveryZone | null;
  couponCode?: string;
  coupons?: StandaloneMbiteCoupon[];
  escrowEnabled?: boolean;
  escrowSelected?: boolean;
  escrowFeeRate?: number;
  redeemLoyaltyPoints?: boolean;
  availableLoyaltyPoints?: number;
  loyaltyDiscountAmount?: number;
}): MbiteCheckoutBreakdown {
  const baseCurrency = (params.baseCurrency || 'NGN').toUpperCase();
  const displayCurrency = (params.displayCurrency || baseCurrency).toUpperCase();

  const subtotalInBase = params.items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const subtotal = convertMbiteAmount({
    amountInBase: subtotalInBase,
    fromCurrency: baseCurrency,
    toCurrency: displayCurrency,
  });

  const deliveryFeeRaw = params.deliveryZone
    ? convertMbiteAmount({
        amountInBase: params.deliveryZone.flatRate,
        fromCurrency: baseCurrency,
        toCurrency: displayCurrency,
      })
    : 0;

  let discountAmount = 0;
  let shippingDiscount = 0;
  let appliedCoupon: StandaloneMbiteCoupon | null = null;
  let couponError: string | null = null;

  if (params.couponCode && params.couponCode.trim()) {
    const evalRes = evaluateMbiteCoupon({
      code: params.couponCode,
      coupons: params.coupons || [],
      subtotalInDisplayCurrency: subtotal,
      deliveryFeeInDisplayCurrency: deliveryFeeRaw,
      baseCurrency,
      displayCurrency,
    });
    if (evalRes.valid) {
      appliedCoupon = evalRes.coupon;
      discountAmount = evalRes.discountAmount;
      shippingDiscount = evalRes.shippingDiscount;
    } else {
      couponError = evalRes.error;
    }
  }

  const isWhole = displayCurrency === 'NGN' || displayCurrency === 'KES';
  const subtotalAfterCoupon = Math.max(0, subtotal - discountAmount);

  // Loyalty Points Redemption & Earning Preview (1 point = ₦1 NGN base, capped at 50% of net item subtotal)
  const shouldRedeemLoyaltyPoints = Boolean(params.redeemLoyaltyPoints);
  const loyaltyPointsAvailable = resolveAvailableStorefrontLoyaltyPoints(
    params.availableLoyaltyPoints
  );
  const subtotalAfterCouponInNgn = convertMbiteAmount({
    amountInBase: subtotalAfterCoupon,
    fromCurrency: displayCurrency,
    toCurrency: 'NGN',
  });
  const maxRedeemablePoints = Math.floor(subtotalAfterCouponInNgn * 0.5);

  let loyaltyPointsRedeemed = 0;
  let loyaltyDiscountAmount = 0;

  if (shouldRedeemLoyaltyPoints && subtotalAfterCoupon > 0) {
    if (
      typeof params.loyaltyDiscountAmount === 'number' &&
      Number.isFinite(params.loyaltyDiscountAmount) &&
      params.loyaltyDiscountAmount > 0
    ) {
      const cappedExplicit = Math.min(subtotalAfterCoupon * 0.5, params.loyaltyDiscountAmount);
      loyaltyDiscountAmount = isWhole
        ? Math.round(cappedExplicit)
        : Math.round(cappedExplicit * 100) / 100;
      loyaltyPointsRedeemed = Math.max(
        0,
        Math.floor(
          convertMbiteAmount({
            amountInBase: loyaltyDiscountAmount,
            fromCurrency: displayCurrency,
            toCurrency: 'NGN',
          })
        )
      );
    } else if (loyaltyPointsAvailable > 0) {
      loyaltyPointsRedeemed = Math.min(loyaltyPointsAvailable, maxRedeemablePoints);
      const rawLoyaltyDiscount =
        loyaltyPointsRedeemed > 0
          ? convertMbiteAmount({
              amountInBase: loyaltyPointsRedeemed,
              fromCurrency: 'NGN',
              toCurrency: displayCurrency,
            })
          : 0;
      loyaltyDiscountAmount = Math.min(
        subtotalAfterCoupon,
        isWhole ? Math.round(rawLoyaltyDiscount) : Math.round(rawLoyaltyDiscount * 100) / 100
      );
    }
  }

  const netDeliveryFee = Math.max(0, deliveryFeeRaw - shippingDiscount);
  const itemSubtotalBeforeLoyalty = subtotalAfterCoupon;
  const netItemSubtotal = shouldRedeemLoyaltyPoints
    ? Math.max(0, itemSubtotalBeforeLoyalty - loyaltyDiscountAmount)
    : itemSubtotalBeforeLoyalty;
  const netItemSubtotalInNgn = convertMbiteAmount({
    amountInBase: netItemSubtotal,
    fromCurrency: displayCurrency,
    toCurrency: 'NGN',
  });
  const loyaltyPointsEarnedPreview = Math.max(0, Math.floor(netItemSubtotalInNgn / 100));

  const preEscrowTotal = netItemSubtotal + netDeliveryFee;
  const escrowProtected = Boolean(params.escrowEnabled && params.escrowSelected && preEscrowTotal > 0);
  const feeRate = params.escrowFeeRate ?? 0.01;

  // Phase 1: 1% escrow fee calculated on item_subtotal (net of promo + loyalty discount) via src/utils/escrow.ts
  const escrowCalc = calculateEscrowBreakdown({
    itemSubtotal: subtotal,
    deliveryFee: netDeliveryFee,
    discountAmount: discountAmount + (shouldRedeemLoyaltyPoints ? loyaltyDiscountAmount : 0),
    escrowOptIn: escrowProtected,
    feeRate,
  });

  const escrowFee = isWhole
    ? Math.round(escrowCalc.escrowFee)
    : Math.round(escrowCalc.escrowFee * 100) / 100;

  // Automatically adjust finalTotal by applying the loyalty discount amount when redeemLoyaltyPoints is true
  const baseTotalBeforeLoyalty = itemSubtotalBeforeLoyalty + escrowFee + netDeliveryFee;
  const adjustedFinalTotal = shouldRedeemLoyaltyPoints
    ? Math.max(0, baseTotalBeforeLoyalty - loyaltyDiscountAmount)
    : baseTotalBeforeLoyalty;

  return {
    currency: displayCurrency,
    subtotal,
    discountAmount,
    deliveryFeeRaw,
    shippingDiscount,
    netDeliveryFee,
    escrowFee,
    escrowProtected,
    finalTotal: isWhole
      ? Math.round(adjustedFinalTotal)
      : Math.round(adjustedFinalTotal * 100) / 100,
    appliedCoupon,
    couponError,
    loyaltyPointsAvailable,
    loyaltyPointsRedeemed,
    loyaltyDiscountAmount,
    loyaltyPointsEarnedPreview,
  };
}

export function buildWhatsAppCartRecoveryLink(params: {
  order: StandaloneMbiteOrder;
  vendor: StandaloneMbiteVendor;
}): {
  messageText: string;
  whatsappUrl: string;
} {
  const { order, vendor } = params;
  const customerName = order.buyerName.trim() || 'there';
  const currency = order.currency || vendor.currency || 'NGN';
  const storeLink = `https://mbite.store/${vendor.storeSlug}`;
  const itemsList = order.items
    .map((item) => `• ${item.product.name} (x${item.quantity})`)
    .join('\n');

  const messageText = [
    `Hi ${customerName}, we noticed you started an order for ${vendor.storeName}. Would you like us to hold your items before stock runs out? Click here to complete your order: ${storeLink}`,
    ``,
    `Order Ref: #${order.orderRef}`,
    `Total Due: ${formatCurrency(order.totalAmount, currency)}`,
    ...(itemsList ? [`Items:\n${itemsList}`] : []),
  ].join('\n');

  const cleanBuyerPhone = sanitizeMbiteWhatsAppNumber(order.buyerPhone);
  const targetPhone = cleanBuyerPhone || sanitizeMbiteWhatsAppNumber(vendor.whatsappPhone);
  const whatsappUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(messageText)}`;

  return {
    messageText,
    whatsappUrl,
  };
}

export interface StandaloneWhatsAppCheckoutInput {
  vendor: StandaloneMbiteVendor;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: string;
  buyerNote?: string;
  items: StandaloneMbiteCartItem[];
  displayCurrency?: string;
  paymentMethod?: StandaloneMbitePaymentMethod;
  cryptoNetwork?: StandaloneMbiteCryptoNetwork;
  deliveryZone?: StandaloneMbiteDeliveryZone | null;
  couponCode?: string;
  escrowSelected?: boolean;
  platformEscrowAccounts?: PlatformEscrowAccountsConfig;
  paymentReference?: string;
  initialEscrowStatus?: 'escrow_funded' | 'escrow_held';
  redeemLoyaltyPoints?: boolean;
  availableLoyaltyPoints?: number;
}

export function formatStandaloneMbiteWhatsAppCheckout(
  input: StandaloneWhatsAppCheckoutInput
): {
  messageText: string;
  whatsappUrl: string;
  totalAmount: number;
  subtotal: number;
  discountAmount: number;
  loyaltyPointsRedeemed: number;
  loyaltyDiscountAmount: number;
  loyaltyPointsEarned: number;
  deliveryFee: number;
  escrowFee: number;
  escrowProtected: boolean;
  splitRouting: EscrowSplitRoutingRecord | null;
  appliedCouponCode: string | null;
  currency: string;
  itemCount: number;
  orderRef: string;
} {
  const {
    vendor,
    buyerName,
    buyerPhone,
    deliveryAddress,
    buyerNote,
    items,
    displayCurrency,
    paymentMethod = 'Direct Bank Transfer',
    cryptoNetwork,
    deliveryZone = null,
    couponCode,
    escrowSelected = false,
    platformEscrowAccounts,
    paymentReference,
    initialEscrowStatus,
    redeemLoyaltyPoints = false,
    availableLoyaltyPoints,
  } = input;

  const baseCurrency = vendor.currency || 'NGN';
  const currency = (displayCurrency || baseCurrency).toUpperCase();
  const fmt = (val: number) => formatCurrency(val, currency);

  const normalizedVendor = normalizeStandaloneMbiteVendor(vendor);
  const breakdown = computeMbiteCheckoutBreakdown({
    items,
    baseCurrency,
    displayCurrency: currency,
    deliveryZone,
    couponCode,
    coupons: normalizedVendor.marketingConfig?.coupons || [],
    escrowEnabled: normalizedVendor.escrowEnabled ?? true,
    escrowSelected,
    redeemLoyaltyPoints,
    availableLoyaltyPoints,
  });

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const orderRef = `MB-${Date.now().toString().slice(-5)}`;

  const itemLines = items
    .map((item, idx) => {
      const unitInDisplay = convertMbiteAmount({
        amountInBase: item.product.price,
        fromCurrency: baseCurrency,
        toCurrency: currency,
      });
      const lineTotal = unitInDisplay * item.quantity;
      return `${idx + 1}. ${item.product.name} (x${item.quantity}) - ${fmt(lineTotal)}`;
    })
    .join('\n');

  const centralEscrow = platformEscrowAccounts || DEFAULT_PLATFORM_ESCROW_ACCOUNTS;
  const primaryCentralBank =
    centralEscrow.bankAccounts.find((b) => b.isPrimary) || centralEscrow.bankAccounts[0];

  const paymentLines: string[] = [`Payment Method: ${paymentMethod}`];
  if (breakdown.escrowProtected) {
    if (paymentMethod === 'USDT/USDC Crypto Payment') {
      const net = cryptoNetwork || normalizedVendor.cryptoSettings?.preferredNetwork || 'TRC20';
      const wallet =
        net === 'ERC20' ? centralEscrow.crypto.erc20Address : centralEscrow.crypto.trc20Address;
      const usdtAmount = convertMbiteAmount({
        amountInBase: breakdown.finalTotal,
        fromCurrency: currency,
        toCurrency: 'USD',
      });
      paymentLines.push(
        `MBITE CENTRAL ESCROW CRYPTO VAULT (USDT / USDC - ${net}):`,
        `Amount in Stablecoin: ${usdtAmount.toFixed(2)} USDT/USDC`,
        `Central Escrow Wallet (${net}): ${wallet}`
      );
    } else if (paymentMethod === 'Mobile Money') {
      paymentLines.push(
        `MBITE CENTRAL ESCROW MOBILE MONEY:`,
        `Provider: ${centralEscrow.mobileMoney.provider}`,
        `MoMo Number: ${centralEscrow.mobileMoney.number}`,
        `Account Name: ${centralEscrow.mobileMoney.accountName}`
      );
    } else if (primaryCentralBank) {
      paymentLines.push(
        `MBITE OFFICIAL CENTRAL ESCROW ACCOUNT:`,
        `Bank: ${primaryCentralBank.bankName}`,
        `Account Number: ${primaryCentralBank.accountNumber}`,
        `Account Name: ${primaryCentralBank.accountName}`
      );
    }
    if (paymentReference?.trim()) {
      paymentLines.push(`Buyer Payment Proof Ref: ${paymentReference.trim()}`);
    }
  } else if (paymentMethod === 'USDT/USDC Crypto Payment' && normalizedVendor.cryptoSettings) {
    const net = cryptoNetwork || normalizedVendor.cryptoSettings.preferredNetwork || 'TRC20';
    const wallet =
      net === 'ERC20'
        ? normalizedVendor.cryptoSettings.erc20Address
        : normalizedVendor.cryptoSettings.trc20Address;
    const usdtAmount = convertMbiteAmount({
      amountInBase: breakdown.finalTotal,
      fromCurrency: currency,
      toCurrency: 'USD',
    });
    paymentLines.push(
      `VERIFIED CRYPTO WALLET (USDT / USDC - ${net}):`,
      `Amount in Stablecoin: ${usdtAmount.toFixed(2)} USDT/USDC`,
      `Wallet Address (${net}): ${wallet}`
    );
  } else if (paymentMethod === 'Mobile Money' && normalizedVendor.mobileMoneyDetails) {
    paymentLines.push(
      `VERIFIED MOBILE MONEY ACCOUNT:`,
      `Provider: ${normalizedVendor.mobileMoneyDetails.provider}`,
      `MoMo Number: ${normalizedVendor.mobileMoneyDetails.number}`,
      `Account Name: ${normalizedVendor.mobileMoneyDetails.accountName}`
    );
  } else {
    paymentLines.push(
      `VERIFIED VENDOR PAYMENT ACCOUNT:`,
      `Bank: ${vendor.bankDetails.bankName}`,
      `Account Number: ${vendor.bankDetails.accountNumber}`,
      `Account Name: ${vendor.bankDetails.accountName}`
    );
  }

  const loyaltyPointsRedeemed = breakdown.loyaltyPointsRedeemed ?? 0;
  const loyaltyDiscountAmount = breakdown.loyaltyDiscountAmount ?? 0;
  const loyaltyPointsEarned = breakdown.loyaltyPointsEarnedPreview ?? 0;

  const totalSummaryLines = [
    `Subtotal: ${fmt(breakdown.subtotal)}`,
    ...(breakdown.appliedCoupon && breakdown.discountAmount > 0
      ? [`Promo Discount (${breakdown.appliedCoupon.code}): -${fmt(breakdown.discountAmount)}`]
      : []),
    ...(loyaltyPointsRedeemed > 0 && loyaltyDiscountAmount > 0
      ? [`Loyalty Points Discount (${loyaltyPointsRedeemed} pts): -${fmt(loyaltyDiscountAmount)}`]
      : []),
    ...(deliveryZone
      ? [
          `Delivery Zone: ${deliveryZone.name} (${
            breakdown.shippingDiscount > 0
              ? 'FREE via ' + (breakdown.appliedCoupon?.code || 'Promo')
              : fmt(breakdown.netDeliveryFee)
          })`,
        ]
      : []),
    ...(breakdown.escrowProtected
      ? [
          `Mbite Escrow Vault Fee (1%): +${fmt(breakdown.escrowFee)}`,
          `Buyer Protection: Mbite Escrow Protected (Funds held until delivery confirmed)`,
        ]
      : []),
    `Total: ${fmt(breakdown.finalTotal)}`,
    ...(loyaltyPointsEarned > 0 ? [`Loyalty Reward Earned: +${loyaltyPointsEarned} pts`] : []),
  ];

  const resolvedEscrowStatus = initialEscrowStatus || 'escrow_held';

  const lines = [
    `Hello! New order from Mbite Storefront for ${vendor.storeName}:`,
    `Order Ref: #${orderRef}`,
    `Currency: ${currency}`,
    ...(breakdown.escrowProtected
      ? [`Protection: Mbite Verified Secure Escrow (status: ${resolvedEscrowStatus})`]
      : []),
    itemLines,
    ...totalSummaryLines,
    `------------------------------`,
    ...paymentLines,
    `------------------------------`,
    `BUYER DELIVERY DETAILS:`,
    `Customer: ${buyerName.trim() || 'Online Buyer'} (${buyerPhone.trim() || 'Not provided'})`,
    `Delivery Address: ${deliveryAddress.trim() || 'Pickup / To be confirmed'}`,
    ...(buyerNote?.trim() ? [`Note: ${buyerNote.trim()}`] : []),
    `Store Link: https://mbite.store/${vendor.storeSlug}`,
  ];

  const messageText = lines.join('\n');
  const cleanVendorPhone = sanitizeMbiteWhatsAppNumber(vendor.whatsappPhone);
  const whatsappUrl = `https://wa.me/${cleanVendorPhone}?text=${encodeURIComponent(messageText)}`;

  const splitRouting = breakdown.escrowProtected
    ? routeEscrowSplitPayment({
        orderRef,
        vendorSlug: vendor.storeSlug,
        currency,
        itemSubtotal: breakdown.subtotal,
        deliveryFee: breakdown.netDeliveryFee,
        discountAmount: breakdown.discountAmount + loyaltyDiscountAmount,
        escrowOptIn: true,
        transferReceiptRef: paymentReference,
        initialStatus: resolvedEscrowStatus,
      })
    : null;

  return {
    messageText,
    whatsappUrl,
    totalAmount: breakdown.finalTotal,
    subtotal: breakdown.subtotal,
    discountAmount: breakdown.discountAmount,
    loyaltyPointsRedeemed,
    loyaltyDiscountAmount,
    loyaltyPointsEarned,
    deliveryFee: breakdown.netDeliveryFee,
    escrowFee: breakdown.escrowFee,
    escrowProtected: breakdown.escrowProtected,
    splitRouting,
    appliedCouponCode: breakdown.appliedCoupon?.code || null,
    currency,
    itemCount,
    orderRef,
  };
}

export const INITIAL_MBITE_PRICING_PLANS: StandaloneMbitePricingPlan[] = [
  {
    id: 'Free',
    name: 'Mbite Free Tier',
    tagline: 'Essential WhatsApp link-in-bio catalog for new social sellers.',
    monthlyPriceNgn: 0,
    annualPriceNgn: 0,
    monthlyPriceUsd: 0,
    annualPriceUsd: 0,
    maxProductsLimit: 15,
    featureFlags: {
      customDomainSupport: false,
      analyticsAccess: false,
      verifiedKycBadge: true,
      priorityWhatsAppRouting: true,
    },
    updatedAt: '2026-11-01',
  },
  {
    id: 'Starter',
    name: 'Mbite Starter Plan',
    tagline: 'Growing Instagram & WhatsApp boutiques with order telemetry.',
    monthlyPriceNgn: 2000,
    annualPriceNgn: 20000,
    monthlyPriceUsd: 2.5,
    annualPriceUsd: 25,
    maxProductsLimit: 100,
    featureFlags: {
      customDomainSupport: false,
      analyticsAccess: true,
      verifiedKycBadge: true,
      priorityWhatsAppRouting: true,
    },
    updatedAt: '2026-11-01',
  },
  {
    id: 'Pro',
    name: 'Mbite Pro Vendor',
    tagline: 'Unlimited social commerce scale, custom domains & full analytics.',
    monthlyPriceNgn: 3500,
    annualPriceNgn: 35000,
    monthlyPriceUsd: 4.5,
    annualPriceUsd: 45,
    maxProductsLimit: 5000,
    featureFlags: {
      customDomainSupport: true,
      analyticsAccess: true,
      verifiedKycBadge: true,
      priorityWhatsAppRouting: true,
    },
    updatedAt: '2026-11-01',
  },
];

export const INITIAL_STANDALONE_VENDORS: StandaloneMbiteVendor[] = [
  {
    id: 'vendor-zara-01',
    storeName: 'Zara Luxe & Scents Lagos',
    ownerFullName: 'Zainab Balogun-Adeyemi',
    email: 'zara@zaraluxelagos.com',
    whatsappPhone: '+234 809 442 1180',
    password: 'password123',
    storeSlug: 'zara-luxe-lagos',
    tagline: 'Authentic Arabian Oud Perfumes, Luxury Silk Abayas & Skincare — Fast Lagos & Nationwide Delivery.',
    currency: 'NGN',
    kycStatus: 'verified',
    kycVerificationType: 'BVN',
    kycIdNumber: '22481904812',
    kycMandatory: true,
    bankDetails: {
      bankName: 'GTBank (Guaranty Trust Bank)',
      accountNumber: '0458921044',
      accountName: 'ZARA LUXE AND SCENTS ENTERPRISE',
      verifiedAt: '2026-10-15',
    },
    storefrontClickThroughs: 1428,
    createdAt: '2026-10-15',
    planTier: 'Pro',
    status: 'Active',
    customDomainRequest: {
      domain: 'zaraluxelagos.com',
      status: 'pending',
      requestedAt: '2026-11-10',
    },
    acceptedCurrencies: ['NGN', 'GHS', 'KES', 'USD'],
    mobileMoneyDetails: {
      provider: 'MTN MoMo / M-Pesa Merchant',
      number: '+234 809 442 1180',
      accountName: 'ZARA LUXE AND SCENTS ENTERPRISE',
    },
    cryptoSettings: {
      enabled: true,
      trc20Address: 'TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE',
      erc20Address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      preferredNetwork: 'TRC20',
    },
    deliveryZones: DEFAULT_MBITE_DELIVERY_ZONES.map((z) => ({ ...z })),
    marketingConfig: {
      bannerEnabled: true,
      bannerText: '⚡ Weekend Clearance: Use code SAVE10 for 10% off!',
      coupons: DEFAULT_MBITE_MARKETING_CONFIG.coupons.map((c) => ({ ...c })),
    },
    brandingConfig: {
      primaryAccentColor: 'emerald',
      headerBannerUrl: '/src/assets/images/zara_store_editorial_banner_1795385510624.jpg',
      catalogLayout: 'grid',
      announcementTicker: '⚡ Weekend Clearance: Use code SAVE10 for 10% off!',
      announcementEnabled: true,
    },
    escrowEnabled: true,
  },
  {
    id: 'vendor-kicks-02',
    storeName: 'Kicks & Streetwear Abuja',
    ownerFullName: 'Chidi Nwankwo',
    email: 'chidi@kicksabuja.ng',
    whatsappPhone: '+234 803 771 2904',
    password: 'password123',
    storeSlug: 'kicks-abuja',
    tagline: '100% Authentic Limited Sneakers, Jerseys & Urban Streetwear in Wuse II, Abuja.',
    currency: 'NGN',
    kycStatus: 'verified',
    kycVerificationType: 'CAC_RC',
    kycIdNumber: 'RC-3910482',
    kycMandatory: true,
    bankDetails: {
      bankName: 'Moniepoint MFB',
      accountNumber: '8140928371',
      accountName: 'KICKS AND STREETWEAR ABUJA LTD',
      verifiedAt: '2026-10-20',
    },
    storefrontClickThroughs: 985,
    createdAt: '2026-10-20',
    planTier: 'Pro',
    status: 'Active',
    customDomainRequest: {
      domain: 'kicksabuja.ng',
      status: 'pending',
      requestedAt: '2026-11-11',
    },
  },
  {
    id: 'vendor-amaka-03',
    storeName: 'Amaka Bridals & Aso-Ebi Hub',
    ownerFullName: 'Amaka Eze-Obi',
    email: 'amaka@amakabridals.com',
    whatsappPhone: '+234 812 550 8392',
    password: 'password123',
    storeSlug: 'amaka-bridals',
    tagline: 'Bespoke Lace Fabrics, Coral Beads & Bridal Handfans — Worldwide DHL Shipping.',
    currency: 'NGN',
    kycStatus: 'verified',
    kycVerificationType: 'NIN',
    kycIdNumber: '59102938471',
    kycMandatory: true,
    bankDetails: {
      bankName: 'Zenith Bank PLC',
      accountNumber: '1029384756',
      accountName: 'AMAKA BRIDALS AND FABRICS',
      verifiedAt: '2026-10-25',
    },
    storefrontClickThroughs: 742,
    createdAt: '2026-10-25',
    planTier: 'Starter',
    status: 'Active',
    customDomainRequest: {
      domain: 'amakabridals.com',
      status: 'pending',
      requestedAt: '2026-11-11',
    },
  },
  {
    id: 'vendor-gadget-04',
    storeName: 'Naija Gadget Plug Ikeja',
    ownerFullName: 'Tunde Bakare-Lawal',
    email: 'tunde@gadgetplug.ng',
    whatsappPhone: '+234 706 119 4820',
    password: 'password123',
    storeSlug: 'naija-gadget-plug',
    tagline: 'UK Used & Brand New iPhones, MacBooks, AirPods & Fast Chargers — Computer Village.',
    currency: 'NGN',
    kycStatus: 'verified',
    kycVerificationType: 'BVN',
    kycIdNumber: '22918273645',
    kycMandatory: true,
    bankDetails: {
      bankName: 'OPay Digital Services',
      accountNumber: '7061194820',
      accountName: 'NAIJA GADGET PLUG ENTERPRISE',
      verifiedAt: '2026-11-04',
    },
    storefrontClickThroughs: 519,
    createdAt: '2026-11-04',
    planTier: 'Starter',
    status: 'Trial',
    customDomainRequest: null,
  },
  {
    id: 'vendor-glow-05',
    storeName: 'Glow Botanics Skincare PH',
    ownerFullName: 'Boma Briggs',
    email: 'boma@glowbotanics.co',
    whatsappPhone: '+234 805 993 1029',
    password: 'password123',
    storeSlug: 'glow-botanics-ph',
    tagline: 'Organic Shea Butter, Turmeric Glow Oils & Herbal Black Soap — Port Harcourt.',
    currency: 'NGN',
    kycStatus: 'pending',
    kycVerificationType: 'NIN',
    kycIdNumber: 'DEFERRED-KYC',
    kycMandatory: false,
    bankDetails: {
      bankName: 'Access Bank PLC',
      accountNumber: '0789123450',
      accountName: 'GLOW BOTANICS SKINCARE',
      verifiedAt: '2026-11-08',
    },
    storefrontClickThroughs: 210,
    createdAt: '2026-11-08',
    planTier: 'Free',
    status: 'Suspended',
    customDomainRequest: null,
  },
];

export const INITIAL_STANDALONE_PRODUCTS: StandaloneMbiteProduct[] = [
  {
    id: 'mb-prod-1',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Lattafa Khamrah Eau De Parfum (100ml Original)',
    sku: 'ZARA-OUD-01',
    category: 'Perfumes & Oud',
    price: 38500,
    stock: 24,
    inStock: true,
    description: 'Warm spicy cinnamon, vanilla & praline luxury Arabian fragrance. 24-hour projection.',
    imageUrl: '/src/assets/images/product_oud_khamrah_1795385509999.jpg',
  },
  {
    id: 'mb-prod-2',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Emerald Adire Silk Two-Piece Resort Kaftan',
    sku: 'ZARA-RTW-02',
    category: 'Ready-to-Wear',
    price: 65000,
    stock: 12,
    inStock: true,
    description: 'Hand-dyed pure silk co-ord set tailored for brunch and destination events.',
    imageUrl: '/src/assets/images/product_adire_silk_kaftan_1795385509895.jpg',
  },
  {
    id: 'mb-prod-3',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Baccarat Rouge 540 Extrait Travel Atomizer (30ml)',
    sku: 'ZARA-OUD-03',
    category: 'Perfumes & Oud',
    price: 45000,
    stock: 18,
    inStock: true,
    description: 'Amber floral & cedarwood decant in a gold refillable travel case.',
    imageUrl: '/src/assets/images/product_baccarat_atomizer_1795385509862.jpg',
  },
  {
    id: 'mb-prod-4',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Korean Glass Skin Vitamin C + Niacinamide Duo',
    sku: 'ZARA-SKN-04',
    category: 'Skincare & Beauty',
    price: 29500,
    stock: 30,
    inStock: true,
    description: 'Brightening serum and barrier hydration kit for radiant tropical skin.',
    imageUrl: '/src/assets/images/product_glass_skin_serum_1795385509352.jpg',
  },
  {
    id: 'mb-prod-5',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Handcrafted Italian Quilted Mini Mule Heels',
    sku: 'ZARA-SHOE-05',
    category: 'Footwear & Bags',
    price: 54000,
    stock: 8,
    inStock: true,
    description: 'Soft Nappa leather slip-on mules in champagne gold (Sizes 38-42).',
    imageUrl: '/src/assets/images/product_champagne_mules_1795385508603.jpg',
  },
  {
    id: 'mb-prod-6',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Oud Mood Bakhoor Burner & Crystal Incense Set',
    sku: 'ZARA-HOME-06',
    category: 'Home Fragrance',
    price: 22000,
    stock: 0,
    inStock: false,
    description: 'Electric rechargeable bakhoor diffuser with complimentary sandalwood chips.',
    imageUrl: '/src/assets/images/product_bakhoor_burner_1795385510723.jpg',
  },
  {
    id: 'mb-prod-7',
    vendorSlug: 'kicks-abuja',
    name: 'Nike Air Jordan 4 Retro Industrial Blue (EU 42-45)',
    sku: 'KICKS-AJ4-01',
    category: 'Sneakers',
    price: 145000,
    stock: 9,
    inStock: true,
    description: 'Deadstock OG box verified sneaker with nationwide express delivery.',
    imageUrl: 'https://images.unsplash.com/photo-1552346154-21d32810aba3?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'mb-prod-8',
    vendorSlug: 'kicks-abuja',
    name: 'Heavyweight Boxy Lagos Streetwear Hoodie (Black)',
    sku: 'KICKS-HD-02',
    category: 'Streetwear',
    price: 42000,
    stock: 16,
    inStock: true,
    description: '450GSM brushed cotton fleece hoodie with puff-print graphics.',
    imageUrl: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'mb-prod-9',
    vendorSlug: 'amaka-bridals',
    name: ' Chantilly Beaded French Bridal Lace (5 Yards Bundle)',
    sku: 'AMK-LACE-01',
    category: 'Bridal Fabrics',
    price: 185000,
    stock: 6,
    inStock: true,
    description: 'Hand-embellished Swarovski crystal bridal lace for traditional & white weddings.',
    imageUrl: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'mb-prod-10',
    vendorSlug: 'naija-gadget-plug',
    name: 'Apple AirPods Pro (2nd Gen USB-C MagSafe Case)',
    sku: 'NGP-APP-01',
    category: 'Audio & Gadgets',
    price: 295000,
    stock: 11,
    inStock: true,
    description: 'Factory sealed with active serial number warranty verification.',
    imageUrl: 'https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'mb-prod-11',
    vendorSlug: 'glow-botanics-ph',
    name: 'Unapproved Rapid Bleaching Chemical Concentrate (500ml)',
    sku: 'GLOW-FLG-99',
    category: 'Skincare & Beauty',
    price: 18000,
    stock: 14,
    inStock: true,
    description: 'High-strength hydroquinone formula flagged for NAFDAC compliance review.',
    imageUrl: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80',
  },
  {
    id: 'mb-prod-12',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Luxury Fragrance Formulation & Brand Playbook (Digital Pack)',
    sku: 'ZARA-DIG-01',
    category: 'Digital Guides & Keys',
    price: 35000,
    stock: 48,
    inStock: true,
    productType: 'digital_instant',
    checkoutModeOverride: 'buyer_choice',
    description: 'Instant watermarked PDF guide + single-use supplier directory access key unlocked immediately on payment.',
    imageUrl: '',
    digitalConfig: {
      deliveryMode: 'license_key',
      fileName: 'Zara_Luxe_Scent_Formulation_Playbook.pdf',
      fileSizeLabel: '18.4 MB PDF',
      fileHash: 'sha256:9f4b2c1a88e0d7c4a12e559b2d3c4e6f8a01b2c3d4e5f60718293a4b5c6d7e8f',
      watermarkText: 'Licensed strictly to verified buyer receipt',
      downloadExpiryHours: 48,
      licenseKeyPool: [
        'ZARA-KEY-8841-A90C',
        'ZARA-KEY-8842-B41D',
        'ZARA-KEY-8843-C72E',
        'ZARA-KEY-8844-D15F',
      ],
      dispensedKeys: [],
    },
  },
  {
    id: 'mb-prod-13',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Bespoke Scent & Packaging Brand Identity Sprint (Milestone Escrow)',
    sku: 'ZARA-MIL-01',
    category: 'Digital Services',
    price: 185000,
    stock: 10,
    inStock: true,
    productType: 'digital_milestone',
    checkoutModeOverride: 'escrow_only',
    description: 'Protected milestone deliverable held in Mbite Encrypted Pre-Delivery Vault until final client release sign-off.',
    imageUrl: '',
    digitalConfig: {
      deliveryMode: 'milestone_vault',
      fileName: 'Brand_Identity_Master_Deliverables.zip',
      fileSizeLabel: '142.8 MB Archive',
      fileHash: 'sha256:4a1e9c2f7b03d85e16a4c9f2b7d0e3a8c5f1b4d7e0a3c6f9b2d5e8a1c4f7b0d3',
      watermarkText: 'Encrypted Vault Preview — Releases on PIN confirmation',
      downloadExpiryHours: 72,
    },
  },
];

export const INITIAL_MBITE_MODERATION_QUEUE: StandaloneMbiteModerationItem[] = [
  {
    id: 'mod-flag-01',
    targetType: 'product',
    targetId: 'mb-prod-11',
    storeName: 'Glow Botanics Skincare PH',
    storeSlug: 'glow-botanics-ph',
    ownerEmail: 'boma@glowbotanics.co',
    itemTitle: 'Unapproved Rapid Bleaching Chemical Concentrate (500ml)',
    category: 'Skincare & Beauty',
    flaggedSource: 'Automated AI Filter',
    reason: 'Restricted keyword match: Unregistered hydroquinone / NAFDAC regulated cosmetic ingredient.',
    severity: 'high',
    reportedAt: '2026-11-12 08:15',
    status: 'flagged',
  },
  {
    id: 'mod-flag-02',
    targetType: 'product',
    targetId: 'mb-prod-7',
    storeName: 'Kicks & Streetwear Abuja',
    storeSlug: 'kicks-abuja',
    ownerEmail: 'chidi@kicksabuja.ng',
    itemTitle: 'Nike Air Jordan 4 Retro Industrial Blue (EU 42-45)',
    category: 'Sneakers',
    flaggedSource: 'Brand Protection',
    reason: 'Routine high-value luxury footwear authenticity invoice check requested.',
    severity: 'medium',
    reportedAt: '2026-11-12 09:40',
    status: 'flagged',
  },
  {
    id: 'mod-flag-03',
    targetType: 'store',
    targetId: 'vendor-glow-05',
    storeName: 'Glow Botanics Skincare PH',
    storeSlug: 'glow-botanics-ph',
    ownerEmail: 'boma@glowbotanics.co',
    itemTitle: 'Storefront KYC Verification Overdue (>72 Hours)',
    category: 'Storefront Compliance',
    flaggedSource: 'Buyer Report',
    reason: '2 buyers reported delayed WhatsApp dispatch response; NIN verification still pending.',
    severity: 'high',
    reportedAt: '2026-11-11 19:20',
    status: 'flagged',
  },
];

export const INITIAL_MBITE_BROADCASTS: StandaloneMbiteBroadcast[] = [
  {
    id: 'bcast-101',
    title: 'Black Friday & Detty December WhatsApp Catalog Boost',
    message:
      'Update your inventory photos and enable your KYC Verified Vendor seal ahead of the Novemberholiday shopping rush. Zero commission on all WhatsApp checkouts!',
    audienceTier: 'All',
    channels: ['WhatsApp', 'Dashboard Banner'],
    sentBy: 'MbiteOS Admin',
    sentAt: '2026-11-10 14:30',
    recipientsCount: 5,
  },
  {
    id: 'bcast-102',
    title: 'Custom Domain SSL Provisioning Now Live for Pro Vendors',
    message:
      'Pro tier stores can now map custom .com and .ng domains directly to their Mbite storefront with automatic edge SSL.',
    audienceTier: 'Pro',
    channels: ['Email', 'Dashboard Banner'],
    sentBy: 'MbiteOS Admin',
    sentAt: '2026-11-08 11:00',
    recipientsCount: 2,
  },
];

export const INITIAL_STANDALONE_ORDERS: StandaloneMbiteOrder[] = [
  {
    id: 'mb-ord-101',
    orderRef: 'MB-88412',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Chioma Nwosu',
    buyerPhone: '0803 441 9082',
    deliveryAddress: '14B Fola Osibo Rd, Lekki Phase 1, Lagos',
    items: [
      { product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 2 },
      { product: INITIAL_STANDALONE_PRODUCTS[3], quantity: 1 },
    ],
    totalAmount: 106500,
    paymentStatus: 'paid',
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'mb-ord-102',
    orderRef: 'MB-88904',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Tosin Adewale',
    buyerPhone: '0809 221 7765',
    deliveryAddress: '22 Ademola Adetokunbo St, Victoria Island, Lagos',
    items: [{ product: INITIAL_STANDALONE_PRODUCTS[1], quantity: 2 }],
    totalAmount: 130000,
    paymentStatus: 'paid',
    createdAt: Date.now() - 86400000 * 38,
  },
  {
    id: 'mb-ord-103',
    orderRef: 'MB-89120',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Halima Ibrahim',
    buyerPhone: '0706 882 3310',
    deliveryAddress: 'Plot 408 Aminu Kano Crescent, Wuse II, Abuja',
    items: [
      { product: INITIAL_STANDALONE_PRODUCTS[2], quantity: 1 },
      { product: INITIAL_STANDALONE_PRODUCTS[4], quantity: 1 },
    ],
    totalAmount: 99000,
    paymentStatus: 'Pending WhatsApp Transfer',
    currency: 'NGN',
    paymentMethod: 'Direct Bank Transfer',
    deliveryZoneName: 'Zone 3: Interstate',
    deliveryFee: 7500,
    createdAt: Date.now() - 3600000 * 5,
  },
  {
    id: 'mb-ord-104',
    orderRef: 'MB-89315',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Kemi Olatunji',
    buyerPhone: '0802 553 1900',
    deliveryAddress: '8 Allen Avenue, Ikeja, Lagos',
    items: [{ product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 1 }],
    totalAmount: 38500,
    paymentStatus: 'Pending WhatsApp Transfer',
    currency: 'NGN',
    paymentMethod: 'Direct Bank Transfer',
    deliveryZoneName: 'Zone 1: Local City',
    deliveryFee: 2000,
    createdAt: Date.now() - 3600000 * 2,
  },
  {
    id: 'mb-ord-105',
    orderRef: 'MB-89402',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Ngozi Eze',
    buyerPhone: '0805 612 8840',
    deliveryAddress: '19 Bourdillon Rd, Ikoyi, Lagos',
    items: [{ product: INITIAL_STANDALONE_PRODUCTS[1], quantity: 1 }],
    totalAmount: 65650,
    paymentStatus: 'escrow_held',
    currency: 'NGN',
    paymentMethod: 'Direct Bank Transfer',
    deliveryZoneName: 'Zone 1: Local City',
    deliveryFee: 2000,
    escrowProtected: true,
    escrowFee: 650,
    escrowStatus: 'held',
    fulfillmentStatus: 'dispatched',
    courierName: 'GIG Logistics Express',
    dispatchedAt: '2026-11-13 13:15',
    trackingWaybill: 'GIGL-LAG-89402',
    dispatchReceiptRef: 'DSP-GIGL-89402',
    transferReceiptRef: 'TRF-MB-89402-GTB',
    vaultId: 'VLT-MB-89402',
    vaultHeldPrincipal: 65000,
    platformFeeCaptured: 650,
    orderMessages: [
      {
        id: 'ord-msg-105-1',
        senderRole: 'system',
        senderName: 'Mbite Escrow Vault',
        body: '₦65,650 secured in Mbite Escrow Vault (+1% protection fee). Funds will only release to Zara Luxe & Scents Lagos after buyer delivery confirmation.',
        createdAt: '2026-11-13 12:10',
      },
      {
        id: 'ord-msg-105-2',
        senderRole: 'vendor',
        senderName: 'Zara Luxe & Scents Lagos',
        body: 'Hi Ngozi! Your Emerald Adire Silk Kaftan has been quality-checked, steamed, and handed to our Ikoyi dispatch rider (Waybill: GIGL-LAG-89402).',
        createdAt: '2026-11-13 13:15',
      },
      {
        id: 'ord-msg-105-3',
        senderRole: 'buyer',
        senderName: 'Ngozi Eze',
        body: 'Thank you! Please ask the rider to call me 10 minutes before reaching Bourdillon Rd.',
        createdAt: '2026-11-13 13:28',
      },
    ],
    unreadByVendor: true,
    unreadByBuyer: false,
    virtualAccountNumber: '8294021184',
    virtualAccountBank: 'Moniepoint Microfinance Bank',
    virtualAccountExpiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    nibssSessionId: '00001326112312104489402001',
    deliveryPinDisplay: '4829',
    pinDeliveredTo: 'Ngozi Eze (0805 612 8840)',
    pinAttempts: 0,
    pinLocked: false,
    isGift: true,
    payerName: 'Chinedu Eze (London, UK)',
    payerContact: '+44 7700 900412',
    recipientName: 'Ngozi Eze',
    recipientPhone: '0805 612 8840',
    recipientAddress: '19 Bourdillon Rd, Ikoyi, Lagos',
    giftNote:
      'Happy Anniversary Ngozi! Enjoy this Emerald Adire Silk Kaftan — sent with love from London.',
    pinRouting: 'recipient',
    settlementCurrency: 'NGN',
    riderDispatch: {
      id: 'dsp-rec-89402',
      orderId: 'mb-ord-105',
      orderRef: 'MB-89402',
      dispatchToken: 'dsp-mb89402-live',
      dispatchUrl: 'https://mbite.store/dispatch/dsp-mb89402-live',
      riderName: 'Seyi Dispatch Rider',
      riderPhone: '0809 551 0921',
      pickedUpAt: '2026-11-13 13:15:22',
      createdAt: '2026-11-13 13:02:10',
    },
    auditTrail: [
      {
        id: 'aud-89402-1',
        timestamp: '2026-11-13 12:10:04',
        event: 'VIRTUAL_ACCOUNT_FUNDED',
        actor: 'Moniepoint NIBSS Rail',
        detail: 'Auto-verified ₦65,650 via Session 00001326112312104489402001.',
        tone: 'mint',
      },
      {
        id: 'aud-89402-2',
        timestamp: '2026-11-13 12:10:05',
        event: 'GIFT_PIN_ROUTED',
        actor: 'Mbite Escrow Vault',
        detail: '4-digit salted SHA-256 delivery PIN issued to Ngozi Eze (0805 612 8840).',
        tone: 'cobalt',
      },
      {
        id: 'aud-89402-3',
        timestamp: '2026-11-13 13:15:22',
        event: 'RIDER_PICKUP_CONFIRMED',
        actor: 'Seyi Dispatch Rider',
        detail: 'Package picked up from Zara Luxe & Scents Lagos (in_transit).',
        tone: 'cobalt',
      },
    ],
    createdAt: Date.now() - 3600000 * 1,
  },
  {
    id: 'mb-ord-106',
    orderRef: 'MB-89510',
    vendorSlug: 'kicks-abuja',
    buyerName: 'Emeka Obi',
    buyerPhone: '0803 998 4412',
    deliveryAddress: '12 Adetokunbo Ademola Crescent, Wuse II, Abuja',
    items: [{ product: INITIAL_STANDALONE_PRODUCTS[6], quantity: 1 }],
    totalAmount: 148450,
    paymentStatus: 'escrow_frozen',
    currency: 'NGN',
    paymentMethod: 'Direct Bank Transfer',
    deliveryZoneName: 'Zone 1: Local City',
    deliveryFee: 2000,
    escrowProtected: true,
    escrowFee: 1450,
    escrowStatus: 'escrow_frozen',
    fulfillmentStatus: 'disputed',
    courierName: 'DHL Express Abuja',
    dispatchedAt: '2026-11-13 10:05',
    trackingWaybill: 'DHL-ABJ-89510',
    dispatchReceiptRef: 'DSP-DHL-89510',
    transferReceiptRef: 'TRF-MB-89510-MNP',
    vaultId: 'VLT-MB-89510',
    vaultHeldPrincipal: 147000,
    platformFeeCaptured: 1450,
    escrowDisputeReason: 'Wrong item, size, or variant delivered',
    escrowDisputeEvidence:
      'Ordered EU 44 Air Jordan 4 Industrial Blue, but courier delivered EU 42 box. Unboxing photo attached.',
    escrowDisputeAttachmentName: 'unboxing_size_tag_eu42.jpg',
    escrowDisputedAt: '2026-11-13 15:40',
    orderMessages: [
      {
        id: 'ord-msg-106-1',
        senderRole: 'system',
        senderName: 'Mbite Escrow Vault',
        body: '₦148,450 routed to Mbite Escrow Holding Smart Vault (Principal: ₦147,000 · 1% Platform Fee: ₦1,450).',
        createdAt: '2026-11-13 09:20',
      },
      {
        id: 'ord-msg-106-2',
        senderRole: 'vendor',
        senderName: 'Kicks & Streetwear Abuja',
        body: 'Dispatched via DHL Express Abuja (Waybill: DHL-ABJ-89510 · Receipt: DSP-DHL-89510).',
        createdAt: '2026-11-13 10:05',
      },
      {
        id: 'ord-msg-106-3',
        senderRole: 'buyer',
        senderName: 'Emeka Obi',
        body: 'Hello Chidi, the rider just dropped off EU 42 instead of the EU 44 I paid for.',
        createdAt: '2026-11-13 15:32',
      },
      {
        id: 'ord-msg-106-4',
        senderRole: 'system',
        senderName: 'Mbite Dispute Desk',
        body: 'Dispute opened (Wrong item, size, or variant delivered). Buyer notes/evidence: Ordered EU 44 Air Jordan 4 Industrial Blue, but courier delivered EU 42 box. Escrow status set to escrow_frozen pending Super Admin arbitration.',
        createdAt: '2026-11-13 15:40',
      },
    ],
    unreadByVendor: true,
    unreadByBuyer: false,
    createdAt: Date.now() - 1800000,
  },
];

// ============================================================================
// STANDALONE MBITE SUPPORT CENTER & SUPER ADMIN INBOX LOGIC
// ============================================================================

export type MbiteSupportTicketStatus = 'Open' | 'In Progress' | 'Resolved';

export type MbiteSupportCategory =
  | 'Payout & Bank'
  | 'Custom Domain'
  | 'Catalog & Images'
  | 'KYC & Compliance'
  | 'Escrow Dispute'
  | 'General Help';

export interface MbiteSupportMessage {
  id: string;
  senderRole: 'merchant' | 'super_admin' | 'admin' | 'buyer';
  senderName: string;
  body: string;
  createdAt: string;
}

export interface StandaloneMbiteSupportTicket {
  id: string;
  ticketRef: string;
  vendorId: string;
  vendorSlug: string;
  orderRef?: string;
  subject: string;
  category: MbiteSupportCategory;
  status: MbiteSupportTicketStatus;
  messages: MbiteSupportMessage[];
  createdAt: string;
  updatedAt: string;
  unreadByAdmin: boolean;
  unreadByMerchant: boolean;
}

export function formatSupportTimestamp(date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 16);
}

export function createMbiteSupportTicket(params: {
  vendor: StandaloneMbiteVendor;
  subject: string;
  category: MbiteSupportCategory;
  initialMessage: string;
  now?: Date;
}): StandaloneMbiteSupportTicket {
  const stamp = formatSupportTimestamp(params.now || new Date());
  const suffix = String(Date.now()).slice(-4);
  const msgId = `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  return {
    id: `ticket-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ticketRef: `SUP-${suffix}`,
    vendorId: params.vendor.id,
    vendorSlug: params.vendor.storeSlug,
    subject: params.subject.trim() || 'Storefront Support Request',
    category: params.category,
    status: 'Open',
    createdAt: stamp,
    updatedAt: stamp,
    unreadByAdmin: true,
    unreadByMerchant: false,
    messages: [
      {
        id: msgId,
        senderRole: 'merchant',
        senderName: params.vendor.ownerFullName || params.vendor.storeName,
        body: params.initialMessage.trim(),
        createdAt: stamp,
      },
    ],
  };
}

export function appendMbiteSupportMessage(
  tickets: StandaloneMbiteSupportTicket[],
  params: {
    ticketId: string;
    senderRole: 'merchant' | 'super_admin';
    senderName: string;
    body: string;
    now?: Date;
  }
): StandaloneMbiteSupportTicket[] {
  const cleanBody = params.body.trim();
  if (!cleanBody) return tickets;
  const stamp = formatSupportTimestamp(params.now || new Date());

  return tickets.map((t) => {
    if (t.id !== params.ticketId) return t;
    let nextStatus = t.status;
    if (params.senderRole === 'super_admin' && t.status === 'Open') {
      nextStatus = 'In Progress';
    } else if (params.senderRole === 'merchant' && t.status === 'Resolved') {
      nextStatus = 'In Progress';
    }

    const newMsg: MbiteSupportMessage = {
      id: `msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderRole: params.senderRole,
      senderName: params.senderName,
      body: cleanBody,
      createdAt: stamp,
    };

    return {
      ...t,
      status: nextStatus,
      updatedAt: stamp,
      unreadByAdmin: params.senderRole === 'merchant' ? true : false,
      unreadByMerchant: params.senderRole === 'super_admin' ? true : false,
      messages: [...t.messages, newMsg],
    };
  });
}

export function updateMbiteSupportTicketStatus(
  tickets: StandaloneMbiteSupportTicket[],
  ticketId: string,
  status: MbiteSupportTicketStatus,
  now?: Date
): StandaloneMbiteSupportTicket[] {
  const stamp = formatSupportTimestamp(now || new Date());
  return tickets.map((t) =>
    t.id === ticketId
      ? {
          ...t,
          status,
          updatedAt: stamp,
          unreadByAdmin: false,
          unreadByMerchant: status === 'Resolved' ? true : t.unreadByMerchant,
        }
      : t
  );
}

export function filterMbiteSupportTickets(
  tickets: StandaloneMbiteSupportTicket[],
  vendors: StandaloneMbiteVendor[],
  searchQuery: string,
  statusFilter: 'All' | MbiteSupportTicketStatus
): StandaloneMbiteSupportTicket[] {
  const vendorMap = new Map<string, StandaloneMbiteVendor>();
  for (const v of vendors) {
    vendorMap.set(v.id, v);
    vendorMap.set(v.storeSlug, v);
  }
  const q = (searchQuery || '').trim().toLowerCase();

  return tickets.filter((t) => {
    if (statusFilter !== 'All' && t.status !== statusFilter) return false;
    if (!q) return true;
    const v = vendorMap.get(t.vendorId) || vendorMap.get(t.vendorSlug);
    return (
      t.ticketRef.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.vendorSlug.toLowerCase().includes(q) ||
      (v?.storeName.toLowerCase().includes(q) ?? false) ||
      (v?.email.toLowerCase().includes(q) ?? false)
    );
  });
}

export function computeMbiteSupportCounts(tickets: StandaloneMbiteSupportTicket[]): {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  activeCount: number;
  unreadByAdmin: number;
  unreadByMerchant: number;
} {
  let open = 0;
  let inProgress = 0;
  let resolved = 0;
  let unreadByAdmin = 0;
  let unreadByMerchant = 0;

  for (const t of tickets) {
    if (t.status === 'Open') open += 1;
    else if (t.status === 'In Progress') inProgress += 1;
    else if (t.status === 'Resolved') resolved += 1;

    if (t.unreadByAdmin) unreadByAdmin += 1;
    if (t.unreadByMerchant) unreadByMerchant += 1;
  }

  return {
    total: tickets.length,
    open,
    inProgress,
    resolved,
    activeCount: open + inProgress,
    unreadByAdmin,
    unreadByMerchant,
  };
}

export const INITIAL_MBITE_SUPPORT_TICKETS: StandaloneMbiteSupportTicket[] = [
  {
    id: 'ticket-sup-2041',
    ticketRef: 'SUP-2041',
    vendorId: 'vendor-zara-01',
    vendorSlug: 'zara-luxe-lagos',
    subject: 'Custom domain SSL provisioning for zaraluxelagos.com',
    category: 'Custom Domain',
    status: 'Open',
    createdAt: '2026-11-12 09:15',
    updatedAt: '2026-11-12 09:15',
    unreadByAdmin: true,
    unreadByMerchant: false,
    messages: [
      {
        id: 'msg-init-1',
        senderRole: 'merchant',
        senderName: 'Zainab Balogun-Adeyemi',
        body: 'Hi Mbite Support! I added the CNAME record for zaraluxelagos.com this morning. Could you please verify DNS propagation and issue our SSL certificate?',
        createdAt: '2026-11-12 09:15',
      },
    ],
  },
  {
    id: 'ticket-sup-2038',
    ticketRef: 'SUP-2038',
    vendorId: 'vendor-kicks-02',
    vendorSlug: 'kicks-abuja',
    subject: 'High-value sneaker authenticity invoice upload for moderation',
    category: 'KYC & Compliance',
    status: 'In Progress',
    createdAt: '2026-11-11 16:40',
    updatedAt: '2026-11-12 08:25',
    unreadByAdmin: false,
    unreadByMerchant: true,
    messages: [
      {
        id: 'msg-init-2a',
        senderRole: 'merchant',
        senderName: 'Chidi Nwankwo',
        body: 'Our Air Jordan 4 Retro listing got flagged for an authenticity invoice check. Where can I share our distributor receipt?',
        createdAt: '2026-11-11 16:40',
      },
      {
        id: 'msg-init-2b',
        senderRole: 'super_admin',
        senderName: 'Mbite Trust & Safety Desk',
        body: 'Hello Chidi — you can paste the distributor invoice reference right here in this chat and our team will clear the brand protection flag within 15 minutes.',
        createdAt: '2026-11-12 08:25',
      },
    ],
  },
  {
    id: 'ticket-sup-2019',
    ticketRef: 'SUP-2019',
    vendorId: 'vendor-gadget-04',
    vendorSlug: 'naija-gadget-plug',
    subject: 'Updating OPay settlement account number on checkout',
    category: 'Payout & Bank',
    status: 'Resolved',
    createdAt: '2026-11-09 11:10',
    updatedAt: '2026-11-09 11:45',
    unreadByAdmin: false,
    unreadByMerchant: false,
    messages: [
      {
        id: 'msg-init-3a',
        senderRole: 'merchant',
        senderName: 'Tunde Bakare-Lawal',
        body: 'Quick question: when I update my bank account in Payment Account Settings, does it immediately update my WhatsApp checkout message?',
        createdAt: '2026-11-09 11:10',
      },
      {
        id: 'msg-init-3b',
        senderRole: 'super_admin',
        senderName: 'Mbite Merchant Support',
        body: 'Yes Tunde! As soon as you save your 10-digit NUBAN in Payment Account Settings, both your public storefront banner and 1-click WhatsApp order summary update instantaneously.',
        createdAt: '2026-11-09 11:45',
      },
    ],
  },
];

// ============================================================================
// FEATURE 2: MBITE ESCROW VAULT RELEASE & DISPUTE HELPERS
// ============================================================================

export function releaseMbiteEscrowFunds(
  orders: StandaloneMbiteOrder[],
  orderId: string,
  now = new Date()
): StandaloneMbiteOrder[] {
  const stamp = formatSupportTimestamp(now);
  return orders.map((o) => {
    if (o.id !== orderId && o.orderRef.toUpperCase() !== orderId.toUpperCase()) return o;
    const releaseAuditMsg: MbiteOrderChatMessage = {
      id: `ord-msg-rel-${Date.now()}`,
      senderRole: 'system',
      senderName: 'Mbite Escrow Vault',
      body: 'Buyer confirmed delivery. Smart Vault released held principal into the vendor’s bank account. Order status: Settled / Completed.',
      createdAt: stamp,
    };
    return {
      ...o,
      paymentStatus: 'paid',
      escrowProtected: true,
      escrowStatus: 'released',
      escrowReleasedAt: stamp,
      fulfillmentStatus: 'delivered',
      settlementStatusLabel: 'Settled / Completed',
      orderMessages: [...(o.orderMessages || []), releaseAuditMsg],
    };
  });
}

export function flagMbiteEscrowDispute(
  orders: StandaloneMbiteOrder[],
  orderId: string,
  reason: string
): StandaloneMbiteOrder[] {
  return submitMbiteOrderDispute(orders, {
    orderId,
    reason,
    evidence: '',
  });
}

// ============================================================================
// FEATURE 4: BUYER ORDER TRACKING, DISPUTE PORTAL & ORDER-LOCKED CHAT
// ============================================================================

export const MBITE_DISPUTE_REASONS = [
  'Item not received after dispatch window',
  'Wrong item, size, or variant delivered',
  'Damaged or defective product upon arrival',
  'Incomplete order (missing items)',
  'Vendor unresponsive on WhatsApp',
] as const;

export function findMbiteOrderByRefOrId(
  orders: StandaloneMbiteOrder[],
  rawQuery: string
): StandaloneMbiteOrder | null {
  const normalized = decodeURIComponent(rawQuery || '')
    .trim()
    .replace(/^#/, '')
    .toLowerCase();
  if (!normalized) return null;

  return (
    orders.find(
      (o) =>
        o.orderRef.replace(/^#/, '').toLowerCase() === normalized ||
        o.id.toLowerCase() === normalized
    ) || null
  );
}

export function getMbiteOrderTrackingBadge(order: StandaloneMbiteOrder): {
  statusKey: MbiteOrderFulfillmentStatus;
  label: string;
  description: string;
} {
  if (order.paymentStatus === 'refunded' || order.escrowStatus === 'refunded') {
    return {
      statusKey: 'refunded',
      label: 'Refunded to Buyer',
      description: 'Mbite Escrow Smart Vault refunded the held principal back to the buyer.',
    };
  }
  if (
    order.escrowStatus === 'disputed' ||
    order.escrowStatus === 'escrow_frozen' ||
    order.paymentStatus === 'escrow_frozen' ||
    order.fulfillmentStatus === 'disputed'
  ) {
    return {
      statusKey: 'disputed',
      label: 'escrow_frozen · Disputed',
      description: 'Escrow payout frozen (escrow_frozen) while Mbite Arbitration Desk reviews evidence.',
    };
  }
  if (
    order.paymentStatus === 'paid' ||
    order.escrowStatus === 'released' ||
    order.fulfillmentStatus === 'delivered'
  ) {
    return {
      statusKey: 'delivered',
      label: order.settlementStatusLabel || 'Settled / Completed',
      description: order.escrowProtected
        ? 'Buyer confirmed delivery and escrow funds were released to vendor.'
        : 'Order delivered and payment verified.',
    };
  }
  if (order.fulfillmentStatus === 'dispatched') {
    return {
      statusKey: 'dispatched',
      label: 'Dispatched',
      description: order.trackingWaybill
        ? `Courier in transit (Waybill: ${order.trackingWaybill}). Funds remain safely held in Escrow.`
        : 'Package is in transit. Confirm delivery once received to release Escrow funds.',
    };
  }
  if (order.paymentStatus === 'escrow_funded' || order.escrowStatus === 'escrow_funded') {
    return {
      statusKey: 'escrow_secured',
      label: 'Escrow Funded · escrow_funded',
      description:
        'Payment proof logged into Mbite Central Escrow Vault. Super Admin alerted; awaiting merchant dispatch.',
    };
  }
  if (order.paymentStatus === 'escrow_held' || order.escrowProtected) {
    return {
      statusKey: 'escrow_secured',
      label: 'Secured in Escrow',
      description:
        'Funds are locked inside Mbite Escrow Vault until you confirm safe delivery.',
    };
  }
  return {
    statusKey: 'pending_transfer',
    label: 'Pending Transfer',
    description: 'Order logged for WhatsApp checkout. Awaiting buyer transfer confirmation.',
  };
}

export function appendMbiteOrderChatMessage(
  orders: StandaloneMbiteOrder[],
  params: {
    orderId: string;
    senderRole: 'buyer' | 'vendor' | 'system';
    senderName: string;
    body: string;
    now?: Date;
  }
): StandaloneMbiteOrder[] {
  const cleanBody = params.body.trim();
  if (!cleanBody) return orders;
  const stamp = formatSupportTimestamp(params.now || new Date());

  return orders.map((o) => {
    if (o.id !== params.orderId) return o;
    const msg: MbiteOrderChatMessage = {
      id: `ord-msg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      senderRole: params.senderRole,
      senderName: params.senderName.trim() || (params.senderRole === 'buyer' ? 'Buyer' : 'Vendor'),
      body: cleanBody,
      createdAt: stamp,
    };
    return {
      ...o,
      unreadByVendor:
        params.senderRole === 'vendor' ? false : true,
      unreadByBuyer:
        params.senderRole === 'buyer' ? false : true,
      orderMessages: [...(o.orderMessages || []), msg],
    };
  });
}

export function markMbiteOrderChatReadByVendor(
  orders: StandaloneMbiteOrder[],
  orderId: string
): StandaloneMbiteOrder[] {
  return orders.map((o) =>
    o.id === orderId && o.unreadByVendor ? { ...o, unreadByVendor: false } : o
  );
}

export function computeMbiteVendorUnreadOrderChatsCount(
  orders: StandaloneMbiteOrder[]
): number {
  return orders.filter((o) => Boolean(o.unreadByVendor)).length;
}

export function submitMbiteOrderDispute(
  orders: StandaloneMbiteOrder[],
  params: {
    orderId: string;
    reason: string;
    evidence?: string;
    attachmentName?: string;
    now?: Date;
  }
): StandaloneMbiteOrder[] {
  const stamp = formatSupportTimestamp(params.now || new Date());
  const cleanReason = params.reason.trim() || 'Buyer requested delivery inspection';
  const cleanEvidence = (params.evidence || '').trim();

  return orders.map((o) => {
    if (o.id !== params.orderId && o.orderRef.toUpperCase() !== params.orderId.toUpperCase()) {
      return o;
    }
    const disputeMsg: MbiteOrderChatMessage = {
      id: `ord-msg-disp-${Date.now()}`,
      senderRole: 'system',
      senderName: 'Mbite Dispute Desk',
      body: `Dispute opened (${cleanReason}).${
        cleanEvidence ? ` Buyer notes/evidence: ${cleanEvidence}` : ''
      } Escrow payout is frozen (status: escrow_frozen) pending Trust & Safety review.`,
      createdAt: stamp,
    };

    return {
      ...o,
      paymentStatus: 'escrow_frozen',
      escrowProtected: true,
      escrowStatus: 'escrow_frozen',
      fulfillmentStatus: 'disputed',
      escrowDisputeReason: cleanReason,
      escrowDisputeEvidence: cleanEvidence || undefined,
      escrowDisputeAttachmentName: params.attachmentName || undefined,
      escrowDisputedAt: stamp,
      unreadByVendor: true,
      orderMessages: [...(o.orderMessages || []), disputeMsg],
    };
  });
}

export function createMbiteDisputeSupportTicket(params: {
  order: StandaloneMbiteOrder;
  vendor: StandaloneMbiteVendor;
  reason: string;
  evidence?: string;
  attachmentName?: string;
  now?: Date;
}): StandaloneMbiteSupportTicket {
  const stamp = formatSupportTimestamp(params.now || new Date());
  const suffix = params.order.orderRef.replace(/\D/g, '').slice(-4) || String(Date.now()).slice(-4);
  return {
    id: `ticket-disp-${params.order.orderRef}-${Date.now()}`,
    ticketRef: `DSP-${suffix}`,
    vendorId: params.vendor.id,
    vendorSlug: params.vendor.storeSlug,
    orderRef: params.order.orderRef,
    subject: `Escrow Dispute Frozen (#${params.order.orderRef}): ${params.reason}`,
    category: 'Escrow Dispute',
    status: 'Open',
    createdAt: stamp,
    updatedAt: stamp,
    unreadByAdmin: true,
    unreadByMerchant: true,
    messages: [
      {
        id: `msg-disp-${Date.now()}`,
        senderRole: 'buyer',
        senderName: `${params.order.buyerName} (Buyer)`,
        body: `Dispute opened on Order #${params.order.orderRef} (${params.reason}). ${
          params.evidence ? `Evidence: ${params.evidence}` : ''
        }${params.attachmentName ? ` [Attached: ${params.attachmentName}]` : ''}`,
        createdAt: stamp,
      },
    ],
  };
}

// ============================================================================
// FEATURE 3: SMART CUSTOMER SEGMENTATION CRM & WHATSAPP CAMPAIGN ENGINE
// ============================================================================

export type MbiteCustomerSegment = 'active' | 'lapsed';

export interface MbiteCustomerCrmProfile {
  id: string;
  customerName: string;
  phoneNumber: string;
  normalizedPhone: string;
  totalOrders: number;
  lastPurchaseTimestamp: number;
  lastPurchaseDate: string;
  daysSinceLastPurchase: number;
  totalSpent: number;
  currency: string;
  segment: MbiteCustomerSegment;
  purchasedCategories: string[];
}

export function buildMbiteCustomerCrmProfiles(
  orders: StandaloneMbiteOrder[],
  baseCurrency: string = 'NGN',
  nowMs: number = Date.now()
): MbiteCustomerCrmProfile[] {
  const grouped = new Map<
    string,
    {
      customerName: string;
      phoneNumber: string;
      normalizedPhone: string;
      totalOrders: number;
      lastPurchaseTimestamp: number;
      totalSpent: number;
      categories: Set<string>;
    }
  >();

  for (const order of orders) {
    // Compile CRM profiles from completed orders (paid or released from escrow)
    if (order.paymentStatus !== 'paid') continue;

    const cleanPhone = sanitizeMbiteWhatsAppNumber(order.buyerPhone);
    const key = cleanPhone || order.buyerName.trim().toLowerCase();
    if (!key) continue;

    const spentInBase = convertMbiteAmount({
      amountInBase: order.totalAmount,
      fromCurrency: order.currency || baseCurrency,
      toCurrency: baseCurrency,
    });

    const existing = grouped.get(key);
    if (existing) {
      existing.totalOrders += 1;
      existing.totalSpent += spentInBase;
      if (order.createdAt > existing.lastPurchaseTimestamp) {
        existing.lastPurchaseTimestamp = order.createdAt;
        existing.customerName = order.buyerName || existing.customerName;
        existing.phoneNumber = order.buyerPhone || existing.phoneNumber;
      }
      for (const item of order.items) {
        if (item.product.category) existing.categories.add(item.product.category);
      }
    } else {
      const categories = new Set<string>();
      for (const item of order.items) {
        if (item.product.category) categories.add(item.product.category);
      }
      grouped.set(key, {
        customerName: order.buyerName,
        phoneNumber: order.buyerPhone,
        normalizedPhone: cleanPhone,
        totalOrders: 1,
        lastPurchaseTimestamp: order.createdAt,
        totalSpent: spentInBase,
        categories,
      });
    }
  }

  const profiles: MbiteCustomerCrmProfile[] = [];
  for (const [key, entry] of grouped.entries()) {
    const daysSinceLastPurchase = Math.max(
      0,
      Math.floor((nowMs - entry.lastPurchaseTimestamp) / 86400000)
    );
    const segment: MbiteCustomerSegment = daysSinceLastPurchase > 30 ? 'lapsed' : 'active';
    const lastPurchaseDate = new Date(entry.lastPurchaseTimestamp)
      .toISOString()
      .slice(0, 10);

    profiles.push({
      id: `crm-${key}`,
      customerName: entry.customerName,
      phoneNumber: entry.phoneNumber,
      normalizedPhone: entry.normalizedPhone,
      totalOrders: entry.totalOrders,
      lastPurchaseTimestamp: entry.lastPurchaseTimestamp,
      lastPurchaseDate,
      daysSinceLastPurchase,
      totalSpent: entry.totalSpent,
      currency: baseCurrency,
      segment,
      purchasedCategories: Array.from(entry.categories),
    });
  }

  return profiles.sort((a, b) => b.totalSpent - a.totalSpent);
}

export type MbiteCampaignTemplateId = 'flash_sale' | 'we_missed_you';

export interface MbiteCampaignTemplateDefinition {
  id: MbiteCampaignTemplateId;
  label: string;
  description: string;
  defaultBody: string;
}

export const MBITE_CAMPAIGN_TEMPLATES: MbiteCampaignTemplateDefinition[] = [
  {
    id: 'flash_sale',
    label: 'Flash Sale Alert',
    description: 'High-urgency drop alert for active repeat buyers and category shoppers.',
    defaultBody:
      'Hi [Customer Name]! ⚡ Flash Sale Alert at [Store Name]: Grab limited stock across [Category] today. Shop directly & pay securely here: [Store Link] (Use code [Promo Code])',
  },
  {
    id: 'we_missed_you',
    label: 'We Missed You 10% Off',
    description: 'Win-back campaign targeting customers inactive for >30 days.',
    defaultBody:
      'Hi [Customer Name], we missed you at [Store Name]! Enjoy 10% off your next order with code [Promo Code] this week. Browse new arrivals here: [Store Link]',
  },
];

export interface MbiteCampaignRecipientPayload {
  customer: MbiteCustomerCrmProfile;
  messageText: string;
  whatsappUrl: string;
}

export interface MbiteMarketingCampaignLog {
  id: string;
  title: string;
  templateId: MbiteCampaignTemplateId;
  targetSegment: 'all' | MbiteCustomerSegment;
  targetCategory: string;
  promoCode: string;
  recipientsCount: number;
  sentAt: string;
}

export function generateMbiteWhatsAppCampaignPayloads(params: {
  vendor: StandaloneMbiteVendor;
  customers: MbiteCustomerCrmProfile[];
  targetSegment: 'all' | MbiteCustomerSegment;
  targetCategory: string;
  templateId: MbiteCampaignTemplateId;
  customBody?: string;
  promoCode?: string;
}): MbiteCampaignRecipientPayload[] {
  const {
    vendor,
    customers,
    targetSegment,
    targetCategory,
    templateId,
    customBody,
    promoCode = 'SAVE10',
  } = params;

  const storeLink = `https://mbite.store/${vendor.storeSlug}`;
  const templateDef =
    MBITE_CAMPAIGN_TEMPLATES.find((t) => t.id === templateId) || MBITE_CAMPAIGN_TEMPLATES[0];
  const rawTemplate = (customBody || '').trim() || templateDef.defaultBody;
  const cleanCategory = targetCategory && targetCategory !== 'All Categories'
    ? targetCategory
    : 'our latest collection';

  const matchingCustomers = customers.filter((c) => {
    if (targetSegment !== 'all' && c.segment !== targetSegment) return false;
    if (
      targetCategory &&
      targetCategory !== 'All Categories' &&
      !c.purchasedCategories.includes(targetCategory)
    ) {
      return false;
    }
    return true;
  });

  return matchingCustomers.map((customer) => {
    const firstName = customer.customerName.trim().split(/\s+/)[0] || customer.customerName;
    const messageText = rawTemplate
      .replace(/\[Customer Name\]/g, firstName)
      .replace(/\[Store Name\]/g, vendor.storeName)
      .replace(/\[Store Link\]/g, storeLink)
      .replace(/\[Category\]/g, cleanCategory)
      .replace(/\[Promo Code\]/g, promoCode.trim().toUpperCase() || 'SAVE10');

    const targetPhone =
      customer.normalizedPhone || sanitizeMbiteWhatsAppNumber(vendor.whatsappPhone);
    const whatsappUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(messageText)}`;

    return {
      customer,
      messageText,
      whatsappUrl,
    };
  });
}

// ============================================================================
// SOCIAL COMMERCE SYNC & AUTO-CART CHECKOUT LINK HELPERS
// ============================================================================

export type MbiteSocialChannel = 'instagram' | 'tiktok' | 'facebook';

export interface MbiteSocialSnippetPayload {
  directUrl: string;
  localPreviewPath: string;
  formattedPrice: string;
  snippetText: string;
}

export function buildMbiteSocialCheckoutUrl(params: {
  storeSlug: string;
  sku: string;
  autocart?: boolean;
  baseOrigin?: string;
  checkoutMode?: 'inherit' | 'direct_only' | 'escrow_only' | 'buyer_choice';
}): string {
  const cleanSlug = sanitizeMbiteStoreSlug(params.storeSlug) || 'store';
  const cleanSku = params.sku.trim();
  const origin = (params.baseOrigin || 'https://mbite.store').replace(/\/+$/, '');
  const query = new URLSearchParams();
  if (cleanSku) query.set('sku', cleanSku);
  if (params.autocart !== false) query.set('autocart', 'true');
  if (params.checkoutMode && params.checkoutMode !== 'inherit') {
    query.set('checkoutMode', params.checkoutMode);
  }
  return `${origin}/${cleanSlug}?${query.toString()}`;
}

export function buildMbiteLocalStorefrontAutocartPath(params: {
  storeSlug: string;
  sku: string;
  checkoutMode?: 'inherit' | 'direct_only' | 'escrow_only' | 'buyer_choice';
}): string {
  const cleanSlug = sanitizeMbiteStoreSlug(params.storeSlug) || 'store';
  const cleanSku = params.sku.trim();
  const query = new URLSearchParams();
  if (cleanSku) query.set('sku', cleanSku);
  query.set('autocart', 'true');
  if (params.checkoutMode && params.checkoutMode !== 'inherit') {
    query.set('checkoutMode', params.checkoutMode);
  }
  return `/store/${cleanSlug}?${query.toString()}`;
}

function getCurrencySymbolForSocialSnippet(currency: string): string {
  switch ((currency || 'NGN').toUpperCase()) {
    case 'NGN':
      return '₦';
    case 'USD':
      return '$';
    case 'GBP':
      return '£';
    case 'EUR':
      return '€';
    case 'GHS':
      return '₵';
    case 'KES':
      return 'KSh ';
    case 'ZAR':
      return 'R ';
    default:
      return `${currency.toUpperCase()} `;
  }
}

export function formatMbiteSocialDmSnippet(params: {
  product: StandaloneMbiteProduct;
  vendor: StandaloneMbiteVendor;
  channel?: MbiteSocialChannel;
  includeEscrowNote?: boolean;
  customIntro?: string;
  checkoutModeOverride?: 'inherit' | 'direct_only' | 'escrow_only' | 'buyer_choice';
}): MbiteSocialSnippetPayload {
  const {
    product,
    vendor,
    channel = 'instagram',
    includeEscrowNote = true,
    customIntro,
    checkoutModeOverride,
  } = params;
  const directUrl = buildMbiteSocialCheckoutUrl({
    storeSlug: vendor.storeSlug,
    sku: product.sku,
    autocart: true,
    checkoutMode: checkoutModeOverride,
  });
  const localPreviewPath = buildMbiteLocalStorefrontAutocartPath({
    storeSlug: vendor.storeSlug,
    sku: product.sku,
    checkoutMode: checkoutModeOverride,
  });

  const symbol = getCurrencySymbolForSocialSnippet(vendor.currency || 'NGN');
  const formattedPrice = `${symbol}${Math.round(product.price).toLocaleString('en-US')}`;

  const orderVerb =
    checkoutModeOverride === 'direct_only'
      ? 'Tap here to pay directly & complete order:'
      : includeEscrowNote && vendor.escrowEnabled !== false
      ? 'Tap here to order securely via Mbite Escrow & WhatsApp:'
      : 'Tap here to order directly via WhatsApp Checkout:';

  const introLine = customIntro?.trim()
    ? `${customIntro.trim()}\n`
    : channel === 'tiktok'
    ? ''
    : '';

  const snippetText = `${introLine}✨ ${product.name} - ${formattedPrice}\n${orderVerb} ${directUrl}`;

  return {
    directUrl,
    localPreviewPath,
    formattedPrice,
    snippetText,
  };
}

export interface MbiteStorefrontQueryParams {
  sku: string | null;
  autocart: boolean;
  checkoutMode: 'direct_only' | 'escrow_only' | 'buyer_choice' | null;
}

export function parseMbiteStorefrontQueryParams(pathOrSearch: string): MbiteStorefrontQueryParams {
  if (!pathOrSearch) return { sku: null, autocart: false, checkoutMode: null };
  let queryString = '';
  const qIndex = pathOrSearch.indexOf('?');
  if (qIndex >= 0) {
    queryString = pathOrSearch.slice(qIndex + 1);
  } else if (pathOrSearch.includes('=')) {
    queryString = pathOrSearch.replace(/^\?/, '');
  }
  if (!queryString) return { sku: null, autocart: false, checkoutMode: null };

  const searchParams = new URLSearchParams(queryString);
  const rawSku = searchParams.get('sku')?.trim() || null;
  const rawAutocart = searchParams.get('autocart')?.trim().toLowerCase() || '';
  const autocart = rawAutocart === 'true' || rawAutocart === '1' || rawAutocart === 'yes';
  const rawMode = searchParams.get('checkoutMode')?.trim().toLowerCase() || '';
  const checkoutMode =
    rawMode === 'direct_only' || rawMode === 'escrow_only' || rawMode === 'buyer_choice'
      ? rawMode
      : null;

  return {
    sku: rawSku,
    autocart,
    checkoutMode,
  };
}

export function resolveMbiteAutocartProduct(
  products: StandaloneMbiteProduct[],
  skuParam: string | null
): StandaloneMbiteProduct | null {
  if (!skuParam || !skuParam.trim()) return null;
  const target = skuParam.trim().toLowerCase();
  const exact = products.find(
    (p) => !p.isUnpublishedByAdmin && p.sku.trim().toLowerCase() === target
  );
  if (exact) return exact;
  return (
    products.find((p) => !p.isUnpublishedByAdmin && p.id.trim().toLowerCase() === target) || null
  );
}

export function filterStandaloneCatalogProducts(
  products: StandaloneMbiteProduct[],
  searchQuery: string
): StandaloneMbiteProduct[] {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return products;

  return products.filter((prod) => {
    const matchesName = prod.name.toLowerCase().includes(q);
    const matchesSku = prod.sku.toLowerCase().includes(q);
    const matchesCategory = prod.category.toLowerCase().includes(q);
    const matchesDescription = Boolean(prod.description && prod.description.toLowerCase().includes(q));
    const matchesVariants = Boolean(
      prod.variants?.some((variant) => variant.toLowerCase().includes(q))
    );
    return matchesName || matchesSku || matchesCategory || matchesDescription || matchesVariants;
  });
}


