/**
 * PaySync Multi-Currency & Regional PaymentAdapter Engine
 * Supports: Nigeria (NG), Kenya (KE), Ghana (GH), and Global (GLOBAL)
 */

import { formatCurrency as formatDynamicCurrency } from './currency';
import { getCountryByIso2 } from '../data/globalLocaleRegistry';

export type CountryCode = 'NG' | 'KE' | 'GH' | 'ZA' | 'UK' | 'EU' | 'GLOBAL' | (string & {});
export type CurrencyCode = 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'USD' | 'EUR' | 'GBP' | (string & {});

export interface RegionalTaxConfig {
  name: string; // e.g. "VAT", "GST", "Sales Tax"
  ratePercent: number; // e.g. 7.5, 16.0, 15.0, 20.0, 19.0, 8.25
  regulator: string;
  isInclusive: boolean;
}

export interface CountryProfile {
  code: CountryCode;
  iso3Code?: string; // e.g. 'NGA', 'KEN', 'GHA', 'ZAF', 'GBR', 'EUR', 'USA'
  name: string;
  currency: CurrencyCode;
  symbol: string;
  flag: string;
  phonePrefix: string;
  phonePlaceholder: string;
  locale: string;
  tax: RegionalTaxConfig;
  defaultAdapters: string[];
}

export const COUNTRY_PROFILES: Record<string, CountryProfile> = {
  NG: {
    code: 'NG',
    iso3Code: 'NGA',
    name: 'Nigeria',
    currency: 'NGN',
    symbol: '₦',
    flag: '🇳🇬',
    phonePrefix: '+234',
    phonePlaceholder: '08012345678',
    locale: 'en-NG',
    tax: {
      name: 'NRS VAT',
      ratePercent: 7.5,
      regulator: 'Nigeria Revenue Service (NRS)',
      isInclusive: false,
    },
    defaultAdapters: [
      'moniepoint_pos',
      'opay_pos',
      'squad_pos',
      'squad_transfer',
      'nibss_transfer',
      'cash',
    ],
  },
  KE: {
    code: 'KE',
    iso3Code: 'KEN',
    name: 'Kenya',
    currency: 'KES',
    symbol: 'KSh',
    flag: '🇰🇪',
    phonePrefix: '+254',
    phonePlaceholder: '0712345678',
    locale: 'en-KE',
    tax: {
      name: 'KRA VAT',
      ratePercent: 16.0,
      regulator: 'Kenya Revenue Authority (KRA)',
      isInclusive: false,
    },
    defaultAdapters: ['mpesa_stk', 'airtel_money', 'pesalink', 'cash'],
  },
  GH: {
    code: 'GH',
    iso3Code: 'GHA',
    name: 'Ghana',
    currency: 'GHS',
    symbol: 'GH₵',
    flag: '🇬🇭',
    phonePrefix: '+233',
    phonePlaceholder: '0241234567',
    locale: 'en-GH',
    tax: {
      name: 'GRA VAT',
      ratePercent: 15.0,
      regulator: 'Ghana Revenue Authority (GRA)',
      isInclusive: false,
    },
    defaultAdapters: ['mtn_momo', 'telecel_cash', 'ghipss_instant', 'cash'],
  },
  ZA: {
    code: 'ZA',
    iso3Code: 'ZAF',
    name: 'South Africa',
    currency: 'ZAR',
    symbol: 'R',
    flag: '🇿🇦',
    phonePrefix: '+27',
    phonePlaceholder: '0821234567',
    locale: 'en-ZA',
    tax: {
      name: 'SARS VAT',
      ratePercent: 15.0,
      regulator: 'South African Revenue Service (SARS)',
      isInclusive: false,
    },
    defaultAdapters: ['stripe_card', 'wire_ach', 'cash'],
  },
  UK: {
    code: 'UK',
    iso3Code: 'GBR',
    name: 'United Kingdom',
    currency: 'GBP',
    symbol: '£',
    flag: '🇬🇧',
    phonePrefix: '+44',
    phonePlaceholder: '7700900077',
    locale: 'en-GB',
    tax: {
      name: 'HMRC VAT',
      ratePercent: 20.0,
      regulator: 'HM Revenue & Customs (UK)',
      isInclusive: false,
    },
    defaultAdapters: ['stripe_card', 'wire_ach', 'cash'],
  },
  EU: {
    code: 'EU',
    iso3Code: 'EUR',
    name: 'European Union (Euro)',
    currency: 'EUR',
    symbol: '€',
    flag: '🇪🇺',
    phonePrefix: '+353',
    phonePlaceholder: '851234567',
    locale: 'en-IE',
    tax: {
      name: 'EU VAT',
      ratePercent: 19.0,
      regulator: 'European Union Tax Directorate',
      isInclusive: false,
    },
    defaultAdapters: ['stripe_card', 'wire_ach', 'cash'],
  },
  GLOBAL: {
    code: 'GLOBAL',
    iso3Code: 'USA',
    name: 'Global / US Dollar',
    currency: 'USD',
    symbol: '$',
    flag: '🇺🇸',
    phonePrefix: '+1',
    phonePlaceholder: '2025550143',
    locale: 'en-US',
    tax: {
      name: 'Sales Tax',
      ratePercent: 8.25,
      regulator: 'State Sales Tax Board',
      isInclusive: false,
    },
    defaultAdapters: ['stripe_card', 'wire_ach', 'cash'],
  },
};

/**
 * Universal Currency Formatter
 * Supports NGN, KES, GHS, ZAR, USD, EUR, and GBP via Intl.NumberFormat
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = 'NGN',
  locale?: string
): string {
  return formatDynamicCurrency(amount, currency, locale);
}

/**
 * Calculates cart totals with dynamic regional VAT
 */
export function calculateRegionalCartTotals(
  items: Array<{
    product: {
      price?: number;
      sellingPrice?: number;
      wholesalePrice?: number;
      bulkPrice?: number;
      wholesaleCartonPrice?: number;
      unitsPerBulk?: number;
      cartonRatio?: number;
    };
    quantity: number;
    unitType?: 'single' | 'carton';
    unitMode?: 'base' | 'bulk';
    effectiveUnitPrice?: number;
  }>,
  taxConfig: RegionalTaxConfig,
  applyVat: boolean = true,
  priceTier: 'retail' | 'wholesale' = 'retail'
) {
  const subtotal = items.reduce((sum, item) => {
    if (typeof item.effectiveUnitPrice === 'number' && item.effectiveUnitPrice > 0) {
      return sum + Math.round(item.effectiveUnitPrice * item.quantity * 100) / 100;
    }
    const baseRetail =
      typeof item.product.price === 'number'
        ? item.product.price
        : typeof item.product.sellingPrice === 'number'
        ? item.product.sellingPrice
        : 0;
    const baseWholesale =
      typeof item.product.wholesalePrice === 'number' && item.product.wholesalePrice > 0
        ? item.product.wholesalePrice
        : baseRetail;
    const unitsPerBulk = Number(item.product.unitsPerBulk ?? item.product.cartonRatio ?? 0);
    const hasBulk = Number.isFinite(unitsPerBulk) && unitsPerBulk > 1;
    const isBulk = hasBulk && (item.unitMode === 'bulk' || item.unitType === 'carton');

    let unitPrice = baseRetail;
    if (isBulk) {
      unitPrice =
        typeof item.product.bulkPrice === 'number' && item.product.bulkPrice > 0
          ? item.product.bulkPrice
          : typeof item.product.wholesaleCartonPrice === 'number' && item.product.wholesaleCartonPrice > 0
          ? item.product.wholesaleCartonPrice
          : Math.round(baseWholesale * unitsPerBulk);
    } else if (priceTier === 'wholesale') {
      unitPrice = baseWholesale;
    }

    return sum + Math.round(unitPrice * item.quantity * 100) / 100;
  }, 0);

  const vatAmount = applyVat ? Math.round((subtotal * (taxConfig.ratePercent / 100)) * 100) / 100 : 0;
  const totalAmount = Math.round((subtotal + vatAmount) * 100) / 100;

  return {
    subtotal,
    vatAmount,
    totalAmount,
    itemCount: items.reduce((count, item) => count + item.quantity, 0),
    taxRatePercent: taxConfig.ratePercent,
    taxName: taxConfig.name,
  };
}

export type AdapterCategory =
  | 'mobile_money'
  | 'pos_terminal'
  | 'bank_transfer'
  | 'card_gateway'
  | 'cash';

export interface AdapterCapabilities {
  supportsPushToTerminal: boolean;
  supportsStkPush: boolean;
  supportsDynamicAccount: boolean;
  supportsQrCode: boolean;
  requiresCustomerPhone: boolean;
}

export interface PaymentInitiationParams {
  amount: number;
  currency: CurrencyCode;
  orderId: string;
  receiptNumber: string;
  customerPhone?: string;
  terminalId?: string;
  narration?: string;
}

export interface PaymentInitiationResult {
  success: boolean;
  reference: string;
  checkoutType: 'terminal_push' | 'stk_prompt' | 'virtual_account' | 'card_redirect' | 'cash_drawer';
  message: string;
  metadata?: Record<string, any>;
}

export interface PaymentAdapter {
  id: string;
  name: string;
  brandName: string;
  countryCode: CountryCode | 'ALL';
  currency: CurrencyCode;
  category: AdapterCategory;
  accentColor: string;
  badge: string;
  capabilities: AdapterCapabilities;
  status: 'active' | 'beta' | 'maintenance';
  calculateFee: (amount: number) => number;
  initiate: (params: PaymentInitiationParams) => PaymentInitiationResult;
  verify: (reference: string) => { verified: boolean; receiptCode: string; message: string };
}

// ----------------------------------------------------------------------
// CONCRETE ADAPTER DEFINITIONS
// ----------------------------------------------------------------------

export const NIGERIA_ADAPTERS: PaymentAdapter[] = [
  {
    id: 'moniepoint_pos',
    name: 'Moniepoint POS',
    brandName: 'Moniepoint',
    countryCode: 'NG',
    currency: 'NGN',
    category: 'pos_terminal',
    accentColor: '#0052FF',
    badge: '0.5% Cap ₦1,000',
    capabilities: {
      supportsPushToTerminal: true,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.005), 1000),
    initiate: (params) => ({
      success: true,
      reference: `MP-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      checkoutType: 'terminal_push',
      message: `Pushed ₦${params.amount.toLocaleString()} to Moniepoint Smart POS Terminal.`,
      metadata: { terminalId: params.terminalId || 'MONIE-CL-01' },
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `RRN-${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      message: 'Card tapped & approved on Moniepoint terminal',
    }),
  },
  {
    id: 'opay_pos',
    name: 'OPay Business POS',
    brandName: 'OPay',
    countryCode: 'NG',
    currency: 'NGN',
    category: 'pos_terminal',
    accentColor: '#10B981',
    badge: 'Instant Audio Alert',
    capabilities: {
      supportsPushToTerminal: true,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.005), 1000),
    initiate: (params) => ({
      success: true,
      reference: `OPAY-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      checkoutType: 'terminal_push',
      message: `Pushed ₦${params.amount.toLocaleString()} to OPay Android Terminal.`,
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `OPRRN-${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      message: 'Card or QR processed successfully via OPay',
    }),
  },
  {
    id: 'nibss_transfer',
    name: 'Instant Bank Transfer (NIBSS)',
    brandName: 'NIBSS Instant',
    countryCode: 'NG',
    currency: 'NGN',
    category: 'bank_transfer',
    accentColor: '#8B5CF6',
    badge: 'CBN ₦50 Stamp Duty',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: false,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => (amount >= 10000 ? 50 : 0),
    initiate: (params) => ({
      success: true,
      reference: `NIP-${Date.now()}`,
      checkoutType: 'virtual_account',
      message: 'Generated dynamic 10-digit NUBAN virtual account.',
      metadata: { bank: 'Wema Bank', nuban: '9920192831' },
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `NIP-SES-${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      message: 'NIP Inward credit confirmed by background listener',
    }),
  },
  {
    id: 'squad_pos',
    name: 'Squad by GTCO (POS)',
    brandName: 'Squad GTCO',
    countryCode: 'NG',
    currency: 'NGN',
    category: 'pos_terminal',
    accentColor: '#F97316',
    badge: 'GTBank Direct Switch',
    capabilities: {
      supportsPushToTerminal: true,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.005), 1000),
    initiate: (params) => ({
      success: true,
      reference: `SQD-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      checkoutType: 'terminal_push',
      message: `Pushed ₦${params.amount.toLocaleString()} to Squad Android Smart POS Terminal.`,
      metadata: { terminalId: params.terminalId || 'SQD-GT-9912' },
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `SQD-RRN-${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      message: 'Card or contactless tap approved on Squad GTCO terminal',
    }),
  },
  {
    id: 'squad_transfer',
    name: 'Squad GTBank Virtual Account',
    brandName: 'Squad (GTCO)',
    countryCode: 'NG',
    currency: 'NGN',
    category: 'bank_transfer',
    accentColor: '#EA580C',
    badge: 'Direct GTBank NUBAN',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => (amount >= 10000 ? 50 : 0),
    initiate: (params) => ({
      success: true,
      reference: `SQD-VA-${Date.now()}`,
      checkoutType: 'virtual_account',
      message: 'Generated dynamic 10-digit GTBank NUBAN virtual account.',
      metadata: { bank: 'Guaranty Trust Bank (058)', nuban: '0581928374' },
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `SQD-SES-${Math.floor(100000000000 + Math.random() * 900000000000)}`,
      message: 'Squad GTBank direct transfer verified by webhook',
    }),
  },
];

export const KENYA_ADAPTERS: PaymentAdapter[] = [
  {
    id: 'mpesa_stk',
    name: 'Safaricom M-Pesa (STK Push)',
    brandName: 'M-Pesa',
    countryCode: 'KE',
    currency: 'KES',
    category: 'mobile_money',
    accentColor: '#00A859',
    badge: 'STK PIN Prompt',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: true,
      supportsDynamicAccount: false,
      supportsQrCode: true,
      requiresCustomerPhone: true,
    },
    status: 'active',
    // M-Pesa Daraja standard merchant tariff (approx 0.5% capped at KSh 200)
    calculateFee: (amount: number) => {
      if (amount <= 100) return 0;
      return Math.min(Math.round(amount * 0.005), 200);
    },
    initiate: (params) => {
      const phone = params.customerPhone || '254712345678';
      return {
        success: true,
        reference: `ws_CO_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        checkoutType: 'stk_prompt',
        message: `STK Push prompt dispatched to customer phone (${phone}). Awaiting PIN entry.`,
        metadata: {
          merchantRequestId: `REQ-${Date.now()}`,
          checkoutRequestId: `ws_CO_${Date.now()}`,
          phone,
        },
      };
    },
    verify: (ref) => {
      // Deterministic M-Pesa receipt format: e.g. QA89XF490L
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let i = 0; i < 10; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return {
        verified: true,
        receiptCode: code,
        message: `M-Pesa transaction confirmed. Receipt: ${code}`,
      };
    },
  },
  {
    id: 'airtel_money',
    name: 'Airtel Money Kenya',
    brandName: 'Airtel Money',
    countryCode: 'KE',
    currency: 'KES',
    category: 'mobile_money',
    accentColor: '#E60000',
    badge: 'Instant Push',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: true,
      supportsDynamicAccount: false,
      supportsQrCode: true,
      requiresCustomerPhone: true,
    },
    status: 'active',
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.004), 150),
    initiate: (params) => ({
      success: true,
      reference: `AM-KE-${Date.now()}`,
      checkoutType: 'stk_prompt',
      message: `Prompt sent to Airtel customer ${params.customerPhone || 'phone'}.`,
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `AM-${Math.floor(10000000 + Math.random() * 90000000)}`,
      message: 'Airtel Money payment confirmed',
    }),
  },
  {
    id: 'pesalink',
    name: 'PesaLink Kenya Instant Bank',
    brandName: 'PesaLink',
    countryCode: 'KE',
    currency: 'KES',
    category: 'bank_transfer',
    accentColor: '#1E3A8A',
    badge: 'Interbank 24/7',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => (amount > 500 ? 35 : 0),
    initiate: (params) => ({
      success: true,
      reference: `PLK-${Date.now()}`,
      checkoutType: 'virtual_account',
      message: 'Generated Kenya PesaLink Paybill routing number.',
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `PLK-REF-${Date.now()}`,
      message: 'PesaLink interbank transfer settled',
    }),
  },
];

export const GHANA_ADAPTERS: PaymentAdapter[] = [
  {
    id: 'mtn_momo',
    name: 'MTN Mobile Money (MoMo)',
    brandName: 'MTN MoMo',
    countryCode: 'GH',
    currency: 'GHS',
    category: 'mobile_money',
    accentColor: '#FFCC00',
    badge: 'Prompt Authorization',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: true,
      supportsDynamicAccount: false,
      supportsQrCode: true,
      requiresCustomerPhone: true,
    },
    status: 'active',
    // MTN MoMo 1% standard merchant tariff capped at GH₵10
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.01 * 100) / 100, 10),
    initiate: (params) => {
      const phone = params.customerPhone || '0241234567';
      return {
        success: true,
        reference: `MOMO-GH-${Date.now()}`,
        checkoutType: 'stk_prompt',
        message: `Authorization request dispatched to MTN MoMo subscriber (${phone}).`,
        metadata: { phone },
      };
    },
    verify: (ref) => ({
      verified: true,
      receiptCode: `MM-GH-${Math.floor(100000000 + Math.random() * 900000000)}`,
      message: 'MTN MoMo wallet debited and credited to merchant account.',
    }),
  },
  {
    id: 'telecel_cash',
    name: 'Telecel Cash (Vodafone)',
    brandName: 'Telecel',
    countryCode: 'GH',
    currency: 'GHS',
    category: 'mobile_money',
    accentColor: '#E60000',
    badge: 'Voucher Prompt',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: true,
      supportsDynamicAccount: false,
      supportsQrCode: true,
      requiresCustomerPhone: true,
    },
    status: 'active',
    calculateFee: (amount: number) => Math.min(Math.round(amount * 0.009 * 100) / 100, 8),
    initiate: (params) => ({
      success: true,
      reference: `TCEL-${Date.now()}`,
      checkoutType: 'stk_prompt',
      message: `Prompt sent to Telecel subscriber ${params.customerPhone || ''}.`,
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `TCEL-REC-${Date.now()}`,
      message: 'Telecel Cash transaction settled successfully.',
    }),
  },
  {
    id: 'ghipss_instant',
    name: 'GhIPSS Instant Pay (GIP)',
    brandName: 'GhIPSS',
    countryCode: 'GH',
    currency: 'GHS',
    category: 'bank_transfer',
    accentColor: '#047857',
    badge: 'Ghana Interbank Pay',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => (amount > 10 ? 1.5 : 0),
    initiate: (params) => ({
      success: true,
      reference: `GIP-${Date.now()}`,
      checkoutType: 'virtual_account',
      message: 'Generated GhQR / GhIPSS instant account.',
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `GIP-TXN-${Date.now()}`,
      message: 'GhIPSS interbank transfer cleared.',
    }),
  },
];

export const GLOBAL_ADAPTERS: PaymentAdapter[] = [
  {
    id: 'stripe_card',
    name: 'Stripe Credit / Debit Card',
    brandName: 'Stripe',
    countryCode: 'GLOBAL',
    currency: 'USD',
    category: 'card_gateway',
    accentColor: '#635BFF',
    badge: 'Visa / MC / Apple Pay',
    capabilities: {
      supportsPushToTerminal: true,
      supportsStkPush: false,
      supportsDynamicAccount: false,
      supportsQrCode: true,
      requiresCustomerPhone: false,
    },
    status: 'active',
    // Standard Stripe processing: 2.9% + $0.30
    calculateFee: (amount: number) => Math.round((amount * 0.029 + 0.3) * 100) / 100,
    initiate: (params) => ({
      success: true,
      reference: `pi_${Date.now()}_secret_${Math.floor(Math.random() * 10000)}`,
      checkoutType: 'card_redirect',
      message: 'Stripe PaymentIntent generated and ready for card reader or 3D-Secure.',
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `ch_${Date.now()}`,
      message: 'PaymentIntent succeeded via Visa ending 4242.',
    }),
  },
  {
    id: 'wire_ach',
    name: 'Wire / ACH Direct Deposit',
    brandName: 'ACH',
    countryCode: 'GLOBAL',
    currency: 'USD',
    category: 'bank_transfer',
    accentColor: '#0F172A',
    badge: 'Same-Day ACH',
    capabilities: {
      supportsPushToTerminal: false,
      supportsStkPush: false,
      supportsDynamicAccount: true,
      supportsQrCode: false,
      requiresCustomerPhone: false,
    },
    status: 'active',
    calculateFee: (amount: number) => 1.0, // Flat $1 ACH fee
    initiate: (params) => ({
      success: true,
      reference: `ACH-${Date.now()}`,
      checkoutType: 'virtual_account',
      message: 'Dispatched ACH routing number and invoice memo.',
    }),
    verify: (ref) => ({
      verified: true,
      receiptCode: `ACH-TRX-${Date.now()}`,
      message: 'Federal Reserve ACH credit entry recognized.',
    }),
  },
];

export const UNIVERSAL_CASH_ADAPTER: PaymentAdapter = {
  id: 'cash',
  name: 'Physical Cash Drawer',
  brandName: 'Cash',
  countryCode: 'ALL',
  currency: 'NGN', // Dynamically adopts active currency
  category: 'cash',
  accentColor: '#16A34A',
  badge: 'Zero Processing Fee',
  capabilities: {
    supportsPushToTerminal: false,
    supportsStkPush: false,
    supportsDynamicAccount: false,
    supportsQrCode: false,
    requiresCustomerPhone: false,
  },
  status: 'active',
  calculateFee: () => 0,
  initiate: (params) => ({
    success: true,
    reference: `CASH-${Date.now()}`,
    checkoutType: 'cash_drawer',
    message: 'Open cash drawer and accept cash tender.',
  }),
  verify: (ref) => ({
    verified: true,
    receiptCode: `CASH-REC-${Date.now()}`,
    message: 'Cash tendered and change calculated.',
  }),
};

// Complete Adapter Master Registry
export const ALL_PAYMENT_ADAPTERS: PaymentAdapter[] = [
  ...NIGERIA_ADAPTERS,
  ...KENYA_ADAPTERS,
  ...GHANA_ADAPTERS,
  ...GLOBAL_ADAPTERS,
  UNIVERSAL_CASH_ADAPTER,
];

/**
 * Filter available adapters by Country Profile
 */
export function getAdaptersForCountry(countryCode: CountryCode): PaymentAdapter[] {
  const profile = COUNTRY_PROFILES[countryCode];
  if (!profile) {
    const globalCountry = getCountryByIso2(countryCode);
    const resolvedCurrency = globalCountry?.defaultCurrency || 'USD';
    return [...GLOBAL_ADAPTERS, UNIVERSAL_CASH_ADAPTER].map((adapter) => ({
      ...adapter,
      currency: resolvedCurrency,
    }));
  }

  const isGlobalRailCountry =
    countryCode === 'GLOBAL' || countryCode === 'ZA' || countryCode === 'UK' || countryCode === 'EU';

  return ALL_PAYMENT_ADAPTERS.filter(
    (a) =>
      a.countryCode === countryCode ||
      a.countryCode === 'ALL' ||
      (isGlobalRailCountry && a.countryCode === 'GLOBAL')
  ).map((adapter) => {
    // Bind currency to the active country's currency
    if (adapter.id === 'cash' || isGlobalRailCountry) {
      return { ...adapter, currency: profile.currency };
    }
    return adapter;
  });
}

/**
 * Find adapter by ID
 */
export function findPaymentAdapter(adapterId: string): PaymentAdapter | undefined {
  return ALL_PAYMENT_ADAPTERS.find((a) => a.id === adapterId);
}

/**
 * Calculates payment fee dynamically for any adapter ID and amount
 */
export function calculateAdapterFee(adapterId: string, amount: number): number {
  const adapter = findPaymentAdapter(adapterId);
  if (!adapter) return 0;
  return adapter.calculateFee(amount);
}
