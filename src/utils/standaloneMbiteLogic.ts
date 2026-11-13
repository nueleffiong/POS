import { formatCurrency } from './currency';

export type StandaloneMbitePlanTier = 'Free' | 'Starter' | 'Pro';
export type StandaloneMbiteStoreStatus = 'Active' | 'Suspended' | 'Trial';

export interface StandaloneMbiteBankDetails {
  bankName: string;
  accountNumber: string;
  accountName: string;
  verifiedAt?: string;
}

export interface StandaloneMbiteAnalytics {
  totalSalesAmount: number;
  pendingSalesTransactions: number;
  pendingCustomerPayments: number;
  storefrontClickThroughs: number;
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
}

export interface StandaloneMbiteCartItem {
  product: StandaloneMbiteProduct;
  quantity: number;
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
  paymentStatus: 'paid' | 'pending_payment';
  createdAt: number;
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
  storefrontClickThroughs: number
): StandaloneMbiteAnalytics {
  let totalSalesAmount = 0;
  let pendingSalesTransactions = 0;
  let pendingCustomerPayments = 0;

  for (const order of orders) {
    if (order.paymentStatus === 'paid') {
      totalSalesAmount += order.totalAmount;
    } else {
      pendingSalesTransactions += 1;
      pendingCustomerPayments += order.totalAmount;
    }
  }

  return {
    totalSalesAmount,
    pendingSalesTransactions,
    pendingCustomerPayments,
    storefrontClickThroughs,
  };
}

export interface StandaloneWhatsAppCheckoutInput {
  vendor: StandaloneMbiteVendor;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: string;
  buyerNote?: string;
  items: StandaloneMbiteCartItem[];
}

export function formatStandaloneMbiteWhatsAppCheckout(
  input: StandaloneWhatsAppCheckoutInput
): {
  messageText: string;
  whatsappUrl: string;
  totalAmount: number;
  itemCount: number;
  orderRef: string;
} {
  const { vendor, buyerName, buyerPhone, deliveryAddress, buyerNote, items } = input;
  const currency = vendor.currency || 'NGN';
  const fmt = (val: number) => formatCurrency(val, currency);

  const totalAmount = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const orderRef = `MB-${Date.now().toString().slice(-5)}`;

  const itemLines = items
    .map((item, idx) => {
      const lineTotal = item.product.price * item.quantity;
      return `${idx + 1}. ${item.product.name} (x${item.quantity}) - ${fmt(lineTotal)}`;
    })
    .join('\n');

  const lines = [
    `Hello! New order from Mbite Storefront for ${vendor.storeName}:`,
    `Order Ref: #${orderRef}`,
    itemLines,
    `Total: ${fmt(totalAmount)}`,
    `------------------------------`,
    `VERIFIED VENDOR PAYMENT ACCOUNT:`,
    `Bank: ${vendor.bankDetails.bankName}`,
    `Account Number: ${vendor.bankDetails.accountNumber}`,
    `Account Name: ${vendor.bankDetails.accountName}`,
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

  return {
    messageText,
    whatsappUrl,
    totalAmount,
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
    imageUrl: 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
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
    imageUrl: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=800&q=80',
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
    imageUrl: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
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
    imageUrl: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80',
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
    imageUrl: 'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&w=800&q=80',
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
    imageUrl: 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80',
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
    sentBy: 'PaySyncOS Internal Admin',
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
    sentBy: 'PaySyncOS Internal Admin',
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
    createdAt: Date.now() - 86400000,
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
    paymentStatus: 'pending_payment',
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
    paymentStatus: 'pending_payment',
    createdAt: Date.now() - 3600000 * 2,
  },
];
