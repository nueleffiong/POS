import type { CartItem } from '../types/paysync.ts';
import { formatMoney } from './formatMoney.ts';
import { GLOBAL_CURRENCIES_MAP } from '../data/globalLocaleRegistry.ts';

/**
 * PaySyncOS Global Multi-Currency & FX Engine + POS Multi-Customer Queue Logic
 * Supports ISO-4217 currencies (USD, EUR, GBP, NGN, KES, ZAR, GHS) + Stablecoin Tenders (USDT, USDC)
 * and ISO-3166-1 alpha-3 / alpha-2 country codes (NGA, KEN, GHA, ZAF, USA, GBR, EUR).
 */

export type BaseCurrencyCode = 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'USD' | 'EUR' | 'GBP' | (string & {});
export type ForeignTenderCurrencyCode = BaseCurrencyCode | 'USDT' | 'USDC';
export type Iso3CountryCode = 'NGA' | 'KEN' | 'GHA' | 'ZAF' | 'USA' | 'GBR' | 'EUR' | (string & {});

export interface GlobalCurrencyMeta {
  code: BaseCurrencyCode;
  symbol: string;
  name: string;
  countryCodeIso3: Iso3CountryCode;
  countryCodeIso2: 'NG' | 'KE' | 'GH' | 'ZA' | 'GLOBAL' | 'UK' | 'EU' | (string & {});
  countryName: string;
  flag: string;
  locale: string;
  defaultDecimals: number;
}

export const GLOBAL_CURRENCIES: Record<string, GlobalCurrencyMeta> = {
  NGN: {
    code: 'NGN',
    symbol: '₦',
    name: 'Nigerian Naira',
    countryCodeIso3: 'NGA',
    countryCodeIso2: 'NG',
    countryName: 'Nigeria',
    flag: '🇳🇬',
    locale: 'en-NG',
    defaultDecimals: 0,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    countryCodeIso3: 'USA',
    countryCodeIso2: 'GLOBAL',
    countryName: 'United States / Global',
    flag: '🇺🇸',
    locale: 'en-US',
    defaultDecimals: 2,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    countryCodeIso3: 'EUR',
    countryCodeIso2: 'EU',
    countryName: 'European Union',
    flag: '🇪🇺',
    locale: 'en-IE',
    defaultDecimals: 2,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound Sterling',
    countryCodeIso3: 'GBR',
    countryCodeIso2: 'UK',
    countryName: 'United Kingdom',
    flag: '🇬🇧',
    locale: 'en-GB',
    defaultDecimals: 2,
  },
  KES: {
    code: 'KES',
    symbol: 'KSh',
    name: 'Kenyan Shilling',
    countryCodeIso3: 'KEN',
    countryCodeIso2: 'KE',
    countryName: 'Kenya',
    flag: '🇰🇪',
    locale: 'en-KE',
    defaultDecimals: 0,
  },
  ZAR: {
    code: 'ZAR',
    symbol: 'R',
    name: 'South African Rand',
    countryCodeIso3: 'ZAF',
    countryCodeIso2: 'ZA',
    countryName: 'South Africa',
    flag: '🇿🇦',
    locale: 'en-US',
    defaultDecimals: 2,
  },
  GHS: {
    code: 'GHS',
    symbol: 'GH₵',
    name: 'Ghanaian Cedi',
    countryCodeIso3: 'GHA',
    countryCodeIso2: 'GH',
    countryName: 'Ghana',
    flag: '🇬🇭',
    locale: 'en-GH',
    defaultDecimals: 2,
  },
};

export interface ExchangeRateEntry {
  id: string;
  baseCurrency: BaseCurrencyCode;
  targetCurrency: ForeignTenderCurrencyCode;
  /**
   * How many units of `baseCurrency` equal 1 unit of `targetCurrency`
   * Example: When baseCurrency = 'NGN' and targetCurrency = 'USD', rate = 1600 (1 USD = ₦1,600)
   */
  rateInBasePerUnitTarget: number;
  source: 'live_market' | 'manager_override';
  updatedAt: number;
}

/**
 * Reference USD Cross-Rates (1 USD = X units of Currency)
 * Used to compute accurate cross-rates between any org `base_currency` and any foreign tender.
 */
export const USD_REFERENCE_RATES: Record<string, number> = {
  USD: 1.0,
  USDT: 1.0,
  USDC: 1.0,
  EUR: 0.92,
  GBP: 0.79,
  NGN: 1600.0,
  KES: 129.0,
  GHS: 15.5,
  ZAR: 18.2,
};

/**
 * Default Exchange Rates Table (JSON & Relational Reference Mapping)
 */
export const DEFAULT_EXCHANGE_RATES_MAP: Record<string, number> = {
  ...USD_REFERENCE_RATES,
};

/**
 * Dynamic Currency Formatter leveraging browser/Node native Intl.NumberFormat API
 * Formats monetary figures based on active branch or organization's base_currency setting.
 * Examples:
 * - formatCurrency(1250, 'USD') -> "$1,250.00"
 * - formatCurrency(950.5, 'EUR') -> "€950.50"
 * - formatCurrency(820, 'GBP') -> "£820.00"
 * - formatCurrency(185000, 'NGN') -> "₦185,000"
 * - formatCurrency(4500, 'KES') -> "KSh 4,500"
 * - formatCurrency(1200, 'ZAR') -> "R1,200.00"
 * - formatCurrency(350.5, 'GHS') -> "GH₵350.50"
 */
export function formatCurrency(
  amount: number,
  baseCurrency: string = 'NGN',
  localeOverride?: string
): string {
  const normalizedCode = (baseCurrency || 'NGN').toUpperCase() as BaseCurrencyCode;
  const meta = GLOBAL_CURRENCIES[normalizedCode];
  const isStablecoin = normalizedCode === ('USDT' as any) || normalizedCode === ('USDC' as any);

  // If the currency is one of the 150+ global ISO 4217 codes outside the 7 legacy presets, use formatMoney
  if (!meta && !isStablecoin && GLOBAL_CURRENCIES_MAP[normalizedCode]) {
    return formatMoney(amount, normalizedCode, localeOverride);
  }

  const symbol = meta
    ? meta.symbol
    : isStablecoin
    ? `${normalizedCode} `
    : normalizedCode === 'USD'
    ? '$'
    : `${normalizedCode} `;

  if (typeof amount !== 'number' || Number.isNaN(amount)) {
    return normalizedCode === 'KES' || isStablecoin ? `${symbol.trim()} 0` : `${symbol}0`;
  }

  const resolvedLocale = localeOverride || meta?.locale || 'en-US';
  const hasFractionalCents = Math.abs(amount) % 1 !== 0;
  const defaultDecimals = meta ? meta.defaultDecimals : 2;
  const decimals = hasFractionalCents ? 2 : defaultDecimals;

  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  // Leverage native Intl.NumberFormat API
  const numberFormatter = new Intl.NumberFormat(resolvedLocale, {
    style: 'decimal',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const formattedDigits = numberFormatter.format(absAmount);

  if (normalizedCode === 'KES' || isStablecoin) {
    return `${sign}${symbol.trim()} ${formattedDigits}`;
  }

  return `${sign}${symbol}${formattedDigits}`;
}

/**
 * Computes how many units of `baseCurrency` equal 1 unit of `tenderCurrency`.
 * Example: If org baseCurrency is 'NGN' (1600 per USD) and tenderCurrency is 'USD' (1 per USD),
 * returns 1600 (1 USD = ₦1,600).
 */
export function getCrossExchangeRate(
  baseCurrency: BaseCurrencyCode,
  tenderCurrency: ForeignTenderCurrencyCode,
  ratesPerUsd: Record<string, number> = DEFAULT_EXCHANGE_RATES_MAP,
  customOverrideRate?: number
): number {
  if (baseCurrency === tenderCurrency) return 1;
  if (typeof customOverrideRate === 'number' && customOverrideRate > 0) {
    return customOverrideRate;
  }
  const basePerUsd =
    ratesPerUsd[baseCurrency] ||
    GLOBAL_CURRENCIES_MAP[String(baseCurrency).toUpperCase()]?.usdRate ||
    1;
  const tenderPerUsd =
    ratesPerUsd[tenderCurrency] ||
    GLOBAL_CURRENCIES_MAP[String(tenderCurrency).toUpperCase()]?.usdRate ||
    1;
  // 1 unit of tenderCurrency in USD = 1 / tenderPerUsd
  // In baseCurrency = basePerUsd / tenderPerUsd
  const rawRate = basePerUsd / tenderPerUsd;
  return rawRate >= 10 ? Math.round(rawRate * 100) / 100 : Math.round(rawRate * 10000) / 10000;
}

export interface ForeignTenderCalculationInput {
  billTotalInBase: number;
  baseCurrency: BaseCurrencyCode;
  tenderCurrency: ForeignTenderCurrencyCode;
  tenderAmountReceived: number;
  customRateBasePerUnitTender?: number;
  ratesPerUsd?: Record<string, number>;
}

export interface ForeignTenderCalculationResult {
  baseCurrency: BaseCurrencyCode;
  tenderCurrency: ForeignTenderCurrencyCode;
  billTotalInBase: number;
  effectiveExchangeRate: number; // 1 tenderCurrency = X baseCurrency
  requiredTenderAmount: number; // Bill total expressed in tenderCurrency
  tenderAmountReceived: number;
  equivalentInBaseCurrency: number; // Tender received converted to baseCurrency
  changeDueInBaseCurrency: number; // Change to give customer from local cash drawer
  changeDueInTenderCurrency: number;
  shortfallInBaseCurrency: number;
  isSufficient: boolean;
  summaryText: string;
}

/**
 * Calculates multi-currency foreign tender conversion at POS checkout.
 * Records both the local ledger currency and foreign tender received.
 */
export function calculateForeignTenderConversion(
  input: ForeignTenderCalculationInput
): ForeignTenderCalculationResult {
  const {
    billTotalInBase,
    baseCurrency,
    tenderCurrency,
    tenderAmountReceived,
    customRateBasePerUnitTender,
    ratesPerUsd = DEFAULT_EXCHANGE_RATES_MAP,
  } = input;

  const safeBill = Math.max(0, Number(billTotalInBase) || 0);
  const safeTender = Math.max(0, Number(tenderAmountReceived) || 0);

  const effectiveExchangeRate = getCrossExchangeRate(
    baseCurrency,
    tenderCurrency,
    ratesPerUsd,
    customRateBasePerUnitTender
  );

  const requiredTenderAmount =
    effectiveExchangeRate > 0
      ? Math.ceil((safeBill / effectiveExchangeRate) * 100) / 100
      : safeBill;

  const equivalentInBaseCurrency =
    Math.round(safeTender * effectiveExchangeRate * 100) / 100;

  const diffBase = equivalentInBaseCurrency - safeBill;
  const isSufficient = diffBase >= -0.01;
  const changeDueInBaseCurrency = isSufficient ? Math.max(0, Math.round(diffBase * 100) / 100) : 0;
  const changeDueInTenderCurrency =
    isSufficient && effectiveExchangeRate > 0
      ? Math.max(0, Math.round((changeDueInBaseCurrency / effectiveExchangeRate) * 100) / 100)
      : 0;
  const shortfallInBaseCurrency = !isSufficient ? Math.round(Math.abs(diffBase) * 100) / 100 : 0;

  const summaryText = `Tendered ${formatCurrency(safeTender, tenderCurrency)} @ 1 ${tenderCurrency} = ${formatCurrency(
    effectiveExchangeRate,
    baseCurrency
  )} (Ledger Eq: ${formatCurrency(equivalentInBaseCurrency, baseCurrency)})`;

  return {
    baseCurrency,
    tenderCurrency,
    billTotalInBase: safeBill,
    effectiveExchangeRate,
    requiredTenderAmount,
    tenderAmountReceived: safeTender,
    equivalentInBaseCurrency,
    changeDueInBaseCurrency,
    changeDueInTenderCurrency,
    shortfallInBaseCurrency,
    isSufficient,
    summaryText,
  };
}

// ============================================================================
// PART 2: CASHIER POS MULTI-CUSTOMER QUEUE (HOLD & RECALL ORDERS / "TABS")
// ============================================================================

export const PARKED_ORDERS_STORAGE_KEY = 'paysyncos_parked_orders_v1';

export interface ParkedOrder {
  id: string;
  businessId?: string;
  queueTag: string; // e.g., "Customer #3 - Front Counter" or "Customer #[Timestamp]"
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  orderType: 'retail' | 'dine_in' | 'takeaway';
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  redeemLoyaltyPoints?: boolean;
  giftCardCode?: string;
  customDiscountPercent?: number;
  baseCurrency: BaseCurrencyCode;
  branchId: string;
  cashierName: string;
  parkedAt: number;
  notes?: string;
}

/**
 * Generates a default Queue Identifier as requested: "Customer #[Timestamp]"
 */
export function generateDefaultQueueTag(timestamp: number = Date.now()): string {
  const shortStamp = String(timestamp).slice(-6);
  return `Customer #${shortStamp}`;
}

export interface CreateParkedOrderInput {
  businessId?: string;
  queueTag?: string;
  items: CartItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  orderType?: 'retail' | 'dine_in' | 'takeaway';
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  redeemLoyaltyPoints?: boolean;
  giftCardCode?: string;
  customDiscountPercent?: number;
  baseCurrency?: BaseCurrencyCode;
  branchId?: string;
  cashierName?: string;
  notes?: string;
  now?: number;
}

/**
 * Creates a validated ParkedOrder object from the active POS register state.
 */
export function createParkedOrder(input: CreateParkedOrderInput): ParkedOrder {
  const now = input.now || Date.now();
  const cleanTag = (input.queueTag || '').trim() || generateDefaultQueueTag(now);
  const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: `park-${now}-${Math.floor(100 + Math.random() * 900)}`,
    businessId: input.businessId,
    queueTag: cleanTag,
    customerId: input.customerId,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    orderType: input.orderType || 'retail',
    items: input.items.map((item) => ({ ...item, product: { ...item.product } })),
    itemCount,
    subtotal: input.subtotal,
    vatAmount: input.vatAmount,
    totalAmount: input.totalAmount,
    isVatApplied: input.isVatApplied,
    redeemLoyaltyPoints: input.redeemLoyaltyPoints || false,
    giftCardCode: input.giftCardCode || '',
    customDiscountPercent: input.customDiscountPercent || 0,
    baseCurrency: input.baseCurrency || 'NGN',
    branchId: input.branchId || 'ikeja',
    cashierName: input.cashierName || 'Blessing Okon',
    parkedAt: now,
    notes: input.notes,
  };
}

/**
 * Recalls a parked order from the queue by ID, returning the recalled order and the updated queue.
 */
export function recallParkedOrderFromQueue(
  queue: ParkedOrder[],
  parkedOrderId: string
): { recalledOrder: ParkedOrder | null; remainingQueue: ParkedOrder[] } {
  const target = queue.find((o) => o.id === parkedOrderId) || null;
  if (!target) {
    return { recalledOrder: null, remainingQueue: queue };
  }
  const remainingQueue = queue.filter((o) => o.id !== parkedOrderId);
  return { recalledOrder: target, remainingQueue };
}

/**
 * Discards a parked order only when a valid 4-digit Manager/Supervisor PIN is supplied.
 */
export function discardParkedOrderWithPin(
  queue: ParkedOrder[],
  parkedOrderId: string,
  managerPin: string,
  validPins: string[] = ['4829', '1234', '9012', '7788']
): {
  success: boolean;
  discardedOrder?: ParkedOrder;
  remainingQueue: ParkedOrder[];
  error?: string;
} {
  const cleanPin = (managerPin || '').trim();
  if (!cleanPin || !validPins.includes(cleanPin)) {
    return {
      success: false,
      remainingQueue: queue,
      error: 'Invalid Manager Confirmation PIN. Enter a valid 4-digit Supervisor/Manager PIN (e.g. 4829).',
    };
  }

  const target = queue.find((o) => o.id === parkedOrderId);
  if (!target) {
    return {
      success: false,
      remainingQueue: queue,
      error: 'Parked order not found in active queue.',
    };
  }

  return {
    success: true,
    discardedOrder: target,
    remainingQueue: queue.filter((o) => o.id !== parkedOrderId),
  };
}

/**
 * Discards a held cart immediately when Manager PIN is not required by business policy.
 */
export function discardParkedOrderDirect(
  queue: ParkedOrder[],
  parkedOrderId: string
): {
  success: boolean;
  discardedOrder?: ParkedOrder;
  remainingQueue: ParkedOrder[];
  error?: string;
} {
  const target = queue.find((o) => o.id === parkedOrderId);
  if (!target) {
    return {
      success: false,
      remainingQueue: queue,
      error: 'Held cart not found.',
    };
  }
  return {
    success: true,
    discardedOrder: target,
    remainingQueue: queue.filter((o) => o.id !== parkedOrderId),
  };
}

/**
 * Formats a held cart timestamp cleanly:
 * - < 1 minute -> "Just now"
 * - < 60 minutes -> "14m ago"
 * - < 24 hours -> "2h ago"
 * - >= 24 hours -> "Nov 12 · 11:23 AM"
 */
export function formatHeldCartTimestamp(
  timestamp: number,
  now: number = Date.now()
): string {
  const safeTs = Number.isFinite(timestamp) ? timestamp : now;
  const diffMs = Math.max(0, now - safeTs);
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const d = new Date(safeTs);
  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

const HIGH_UNIT_CURRENCIES = new Set([
  'NGN',
  'KES',
  'UGX',
  'TZS',
  'JPY',
  'KRW',
  'IDR',
  'VND',
  'XOF',
  'XAF',
  'RWF',
  'COP',
  'CLP',
  'PKR',
  'LKR',
  'HUF',
  'ISK',
  'MMK',
]);

/**
 * Computes 4 dynamic quick-tender cash denominations scaled to the active currency:
 * [Exact, rounded bill 1, rounded bill 2, rounded bill 3].
 */
export function getQuickTenderDenominations(
  totalAmount: number,
  currencyCode: string = 'USD'
): Array<{ amount: number; isExact: boolean }> {
  const safeTotal = Math.max(0, Number.isFinite(totalAmount) ? totalAmount : 0);
  const code = (currencyCode || 'USD').trim().toUpperCase();
  const isHighUnit = HIGH_UNIT_CURRENCIES.has(code);

  const candidates = new Set<number>();

  if (isHighUnit) {
    const standardNotes = [
      500, 1000, 2000, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000,
      500000, 1000000, 2000000, 5000000,
    ];
    for (const note of standardNotes) {
      if (note > safeTotal) candidates.add(note);
    }
    // Dynamic magnitude round-ups for arbitrary totals
    const baseStep =
      safeTotal >= 500000
        ? 50000
        : safeTotal >= 100000
        ? 10000
        : safeTotal >= 10000
        ? 5000
        : 1000;
    const step1 = Math.ceil((safeTotal + 1) / baseStep) * baseStep;
    const step2 = Math.ceil((safeTotal + 1) / (baseStep * 2)) * (baseStep * 2);
    const step3 = Math.ceil((safeTotal + 1) / (baseStep * 5)) * (baseStep * 5);
    [step1, step2, step3].forEach((v) => {
      if (v > safeTotal) candidates.add(v);
    });
  } else {
    const standardNotes = [
      5, 10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000,
    ];
    for (const note of standardNotes) {
      if (note > safeTotal) candidates.add(note);
    }
    const baseStep =
      safeTotal >= 1000
        ? 100
        : safeTotal >= 200
        ? 50
        : safeTotal >= 50
        ? 10
        : 5;
    const step1 = Math.ceil((safeTotal + 0.01) / baseStep) * baseStep;
    const step2 = Math.ceil((safeTotal + 0.01) / (baseStep * 2)) * (baseStep * 2);
    const step3 = Math.ceil((safeTotal + 0.01) / (baseStep * 5)) * (baseStep * 5);
    [step1, step2, step3].forEach((v) => {
      if (v > safeTotal) candidates.add(v);
    });
  }

  const extraThree = Array.from(candidates)
    .filter((v) => v > safeTotal)
    .sort((a, b) => a - b)
    .slice(0, 3);

  return [
    { amount: safeTotal, isExact: true },
    ...extraThree.map((amount) => ({ amount, isExact: false })),
  ];
}

