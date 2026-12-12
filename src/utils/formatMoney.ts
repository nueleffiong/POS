import {
  GLOBAL_CURRENCIES_MAP,
  type TaxComponent,
  type TaxMode,
  getCurrencyByCode,
} from '../data/globalLocaleRegistry.ts';

/**
 * Centralized Global Money, PDF ASCII Currency & Tax Breakdown Engine
 * Uses Intl.NumberFormat strictly respecting 0, 2, or 3 decimal currencies.
 */

export function getCurrencyDecimals(currencyCode: string = 'USD'): 0 | 2 | 3 {
  const entry = getCurrencyByCode(currencyCode);
  return entry.decimals;
}

export function getCurrencySymbol(currencyCode: string = 'USD'): string {
  const entry = getCurrencyByCode(currencyCode);
  return entry.symbol;
}

export function roundForCurrency(amount: number, currencyCode: string = 'USD'): number {
  const safe = Number.isFinite(amount) ? amount : 0;
  const decimals = getCurrencyDecimals(currencyCode);
  const factor = Math.pow(10, decimals);
  return Math.round((safe + Number.EPSILON) * factor) / factor;
}

/**
 * Formats any monetary value using Intl.NumberFormat strictly honoring
 * the exact decimal precision (0, 2, or 3) of the active ISO 4217 currency.
 *
 * Examples:
 * - formatMoney(1250, 'USD') -> "$1,250.00"
 * - formatMoney(15000, 'JPY') -> "¥15,000"
 * - formatMoney(42.5, 'KWD') -> "KWD 42.500"
 * - formatMoney(2311250, 'NGN') -> "₦2,311,250.00"
 */
export function formatMoney(
  amount: number,
  currencyCode: string = 'USD',
  locale: string = 'en-US'
): string {
  const code = (currencyCode || 'USD').trim().toUpperCase();
  const entry = GLOBAL_CURRENCIES_MAP[code] || getCurrencyByCode('USD');
  const decimals = entry.decimals;
  const safeAmount = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  const absAmount = Math.abs(safeAmount);

  const formatter = new Intl.NumberFormat(locale || 'en-US', {
    style: 'decimal',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const formattedNumber = formatter.format(absAmount);
  const sym = entry.symbol;

  // Multi-letter alphabetic symbols (e.g. KWD, AED, CHF, KSh, USh, CFA) read cleaner with a space
  const needsSpace = /^[A-Za-z]{2,}\.?$/.test(sym) || sym === 'FCFA' || sym === 'CFA' || sym === 'CFPF';
  return needsSpace
    ? `${sign}${sym} ${formattedNumber}`
    : `${sign}${sym}${formattedNumber}`;
}

/**
 * Strict ASCII formatter for jsPDF documents (Receipts, Quotes, Waybills, GRNs).
 * Guarantees zero missing Unicode currency glyphs and zero clipping across all ~162 currencies.
 *
 * Examples:
 * - formatPdfMoney(1250, 'USD') -> "USD 1,250.00"
 * - formatPdfMoney(15000, 'JPY') -> "JPY 15,000"
 * - formatPdfMoney(42.5, 'KWD') -> "KWD 42.500"
 * - formatPdfMoney(2311250, 'NGN') -> "NGN 2,311,250.00"
 */
export function formatPdfMoney(amount: number, currencyCode: string = 'USD'): string {
  const code = (currencyCode || 'USD').trim().toUpperCase();
  const entry = GLOBAL_CURRENCIES_MAP[code] || {
    code: code.slice(0, 3) || 'USD',
    pdfSafeCode: code.slice(0, 3) || 'USD',
    decimals: 2 as const,
  };
  const safeAmount = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  const absAmount = Math.abs(safeAmount);

  const formattedNumber = new Intl.NumberFormat('en-US', {
    style: 'decimal',
    minimumFractionDigits: entry.decimals,
    maximumFractionDigits: entry.decimals,
  }).format(absAmount);

  return `${sign}${entry.pdfSafeCode} ${formattedNumber}`;
}

/**
 * Converts an amount from one ISO 4217 currency to another using reference USD cross-rates.
 */
export function convertCurrencyAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): number {
  const from = getCurrencyByCode(fromCurrency);
  const to = getCurrencyByCode(toCurrency);
  if (from.code === to.code) return roundForCurrency(amount, to.code);
  const inUsd = amount / (from.usdRate || 1);
  const converted = inUsd * (to.usdRate || 1);
  return roundForCurrency(converted, to.code);
}

export interface GlobalTaxCalculationInput {
  subtotal: number;
  taxRatePercent: number;
  taxMode: TaxMode;
  applyTax?: boolean;
  taxComponents?: TaxComponent[];
  currencyCode?: string;
}

export interface GlobalTaxComponentResult {
  id: string;
  name: string;
  ratePercent: number;
  amount: number;
}

export interface GlobalTaxBreakdownResult {
  netSubtotal: number;
  taxAmount: number;
  totalAmount: number;
  effectiveRatePercent: number;
  taxMode: TaxMode;
  components: GlobalTaxComponentResult[];
}

/**
 * Computes tax breakdown for both Tax-Inclusive and Tax-Exclusive pricing,
 * supporting single rates or multi-component tax splits (e.g. State Tax 6% + City Tax 2.25%).
 */
export function calculateGlobalTaxBreakdown(
  input: GlobalTaxCalculationInput
): GlobalTaxBreakdownResult {
  const currencyCode = input.currencyCode || 'USD';
  const safeSubtotal = Math.max(0, Number.isFinite(input.subtotal) ? input.subtotal : 0);
  const applyTax = input.applyTax !== false;
  const activeComponents = (input.taxComponents || []).filter(
    (c) => Number.isFinite(c.ratePercent) && c.ratePercent > 0
  );

  const effectiveRatePercent = applyTax
    ? activeComponents.length > 0
      ? Math.round(activeComponents.reduce((sum, c) => sum + c.ratePercent, 0) * 10000) / 10000
      : Math.max(0, Number(input.taxRatePercent) || 0)
    : 0;

  if (!applyTax || effectiveRatePercent <= 0) {
    const rounded = roundForCurrency(safeSubtotal, currencyCode);
    return {
      netSubtotal: rounded,
      taxAmount: 0,
      totalAmount: rounded,
      effectiveRatePercent: 0,
      taxMode: input.taxMode,
      components: [],
    };
  }

  if (input.taxMode === 'inclusive') {
    // Prices already include tax: net = gross / (1 + r), tax = gross - net
    const totalAmount = roundForCurrency(safeSubtotal, currencyCode);
    const netSubtotal = roundForCurrency(
      safeSubtotal / (1 + effectiveRatePercent / 100),
      currencyCode
    );
    const taxAmount = roundForCurrency(totalAmount - netSubtotal, currencyCode);

    const components: GlobalTaxComponentResult[] = activeComponents.map((comp) => ({
      id: comp.id,
      name: comp.name,
      ratePercent: comp.ratePercent,
      amount: roundForCurrency(
        (taxAmount * comp.ratePercent) / effectiveRatePercent,
        currencyCode
      ),
    }));

    return {
      netSubtotal,
      taxAmount,
      totalAmount,
      effectiveRatePercent,
      taxMode: 'inclusive',
      components,
    };
  }

  // Exclusive mode: tax added on top of subtotal
  const netSubtotal = roundForCurrency(safeSubtotal, currencyCode);
  const components: GlobalTaxComponentResult[] = activeComponents.map((comp) => ({
    id: comp.id,
    name: comp.name,
    ratePercent: comp.ratePercent,
    amount: roundForCurrency((netSubtotal * comp.ratePercent) / 100, currencyCode),
  }));

  const taxAmount =
    components.length > 0
      ? roundForCurrency(
          components.reduce((sum, c) => sum + c.amount, 0),
          currencyCode
        )
      : roundForCurrency((netSubtotal * effectiveRatePercent) / 100, currencyCode);

  const totalAmount = roundForCurrency(netSubtotal + taxAmount, currencyCode);

  return {
    netSubtotal,
    taxAmount,
    totalAmount,
    effectiveRatePercent,
    taxMode: 'exclusive',
    components,
  };
}
