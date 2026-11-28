import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBAL_COUNTRIES,
  GLOBAL_CURRENCIES_LIST,
  GLOBAL_CURRENCIES_MAP,
  GLOBAL_PAYMENT_RAIL_PROVIDERS,
  formatDateByFormat,
  getCountryByIso2,
  getCurrencyByCode,
  searchCountries,
  searchCurrencies,
} from '../data/globalLocaleRegistry';
import {
  calculateGlobalTaxBreakdown,
  convertCurrencyAmount,
  formatMoney,
  formatPdfMoney,
} from './formatMoney';

describe('Global ISO 3166 Country & ISO 4217 Currency Registry', () => {
  it('includes at least 195 sovereign countries & territories with complete metadata', () => {
    assert.ok(
      GLOBAL_COUNTRIES.length >= 195,
      `Expected >= 195 countries, got ${GLOBAL_COUNTRIES.length}`
    );

    const uniqueIso2 = new Set(GLOBAL_COUNTRIES.map((c) => c.iso2));
    assert.equal(uniqueIso2.size, GLOBAL_COUNTRIES.length, 'Country iso2 codes must be unique');

    const us = getCountryByIso2('US');
    assert.equal(us.name, 'United States');
    assert.equal(us.defaultCurrency, 'USD');
    assert.equal(us.paperSize, 'LETTER');
    assert.equal(us.dateFormat, 'MM/DD/YYYY');
    assert.equal(us.taxLabel, 'Sales Tax');
    assert.equal(us.taxIdLabel, 'EIN');
    assert.equal(us.defaultTaxRate, 0);

    const uk = getCountryByIso2('GB');
    assert.equal(uk.defaultCurrency, 'GBP');
    assert.equal(uk.defaultTaxRate, 20);
    assert.equal(uk.taxIdLabel, 'VAT No.');
    assert.equal(uk.paperSize, 'A4');

    const uae = getCountryByIso2('AE');
    assert.equal(uae.defaultCurrency, 'AED');
    assert.equal(uae.defaultTaxRate, 5);
    assert.equal(uae.taxIdLabel, 'TRN');

    const ng = getCountryByIso2('NG');
    assert.equal(ng.defaultCurrency, 'NGN');
    assert.equal(ng.defaultTaxRate, 7.5);
    assert.equal(ng.taxIdLabel, 'TIN');

    const ke = getCountryByIso2('KE');
    assert.equal(ke.defaultCurrency, 'KES');
    assert.equal(ke.defaultTaxRate, 16);
    assert.equal(ke.taxIdLabel, 'KRA PIN');
    assert.ok(ke.localPaymentLabels.includes('M-Pesa'));

    const ind = getCountryByIso2('IN');
    assert.equal(ind.defaultCurrency, 'INR');
    assert.equal(ind.defaultTaxRate, 18);
    assert.equal(ind.taxIdLabel, 'GSTIN');
    assert.ok(ind.localPaymentLabels.includes('UPI'));
  });

  it('includes at least 160 active ISO 4217 currencies with exact 0/2/3 decimal precision', () => {
    assert.ok(
      GLOBAL_CURRENCIES_LIST.length >= 160,
      `Expected >= 160 currencies, got ${GLOBAL_CURRENCIES_LIST.length}`
    );

    const zeroDec = ['JPY', 'KRW', 'XOF', 'XAF', 'UGX', 'RWF', 'VND', 'CLP'];
    for (const code of zeroDec) {
      assert.equal(GLOBAL_CURRENCIES_MAP[code]?.decimals, 0, `${code} must have 0 decimals`);
    }

    const threeDec = ['KWD', 'BHD', 'OMR', 'JOD', 'TND'];
    for (const code of threeDec) {
      assert.equal(GLOBAL_CURRENCIES_MAP[code]?.decimals, 3, `${code} must have 3 decimals`);
    }

    const twoDec = ['USD', 'EUR', 'GBP', 'NGN', 'AED', 'SAR', 'INR', 'ZAR', 'CAD', 'AUD', 'BRL'];
    for (const code of twoDec) {
      assert.equal(GLOBAL_CURRENCIES_MAP[code]?.decimals, 2, `${code} must have 2 decimals`);
    }
  });

  it('formats display money and ASCII PDF money strictly respecting currency decimals', () => {
    assert.equal(formatMoney(1250, 'USD'), '$1,250.00');
    assert.equal(formatMoney(15000, 'JPY'), '¥15,000');
    assert.equal(formatMoney(42.5, 'KWD'), 'KWD 42.500');
    assert.equal(formatMoney(2311250, 'NGN'), '₦2,311,250.00');
    assert.equal(formatMoney(-99.5, 'GBP'), '-£99.50');

    assert.equal(formatPdfMoney(1250, 'USD'), 'USD 1,250.00');
    assert.equal(formatPdfMoney(15000, 'JPY'), 'JPY 15,000');
    assert.equal(formatPdfMoney(42.5, 'KWD'), 'KWD 42.500');
    assert.equal(formatPdfMoney(2311250, 'NGN'), 'NGN 2,311,250.00');
  });

  it('calculates tax-exclusive, tax-inclusive, and multi-component tax splits accurately', () => {
    const exclusive = calculateGlobalTaxBreakdown({
      subtotal: 100,
      taxRatePercent: 7.5,
      taxMode: 'exclusive',
      currencyCode: 'USD',
    });
    assert.equal(exclusive.netSubtotal, 100);
    assert.equal(exclusive.taxAmount, 7.5);
    assert.equal(exclusive.totalAmount, 107.5);

    const inclusive = calculateGlobalTaxBreakdown({
      subtotal: 120,
      taxRatePercent: 20,
      taxMode: 'inclusive',
      currencyCode: 'GBP',
    });
    assert.equal(inclusive.netSubtotal, 100);
    assert.equal(inclusive.taxAmount, 20);
    assert.equal(inclusive.totalAmount, 120);

    const multiSplit = calculateGlobalTaxBreakdown({
      subtotal: 200,
      taxRatePercent: 0,
      taxMode: 'exclusive',
      taxComponents: [
        { id: 'state', name: 'State Tax', ratePercent: 6 },
        { id: 'city', name: 'City Tax', ratePercent: 2.25 },
      ],
      currencyCode: 'USD',
    });
    assert.equal(multiSplit.effectiveRatePercent, 8.25);
    assert.equal(multiSplit.components.length, 2);
    assert.equal(multiSplit.components[0].amount, 12);
    assert.equal(multiSplit.components[1].amount, 4.5);
    assert.equal(multiSplit.taxAmount, 16.5);
    assert.equal(multiSplit.totalAmount, 216.5);
  });

  it('searches countries by name, iso2, and dial code, and currencies by code or name', () => {
    assert.ok(searchCountries('United').some((c) => c.iso2 === 'US'));
    assert.ok(searchCountries('United').some((c) => c.iso2 === 'GB'));
    assert.ok(searchCountries('United').some((c) => c.iso2 === 'AE'));
    assert.ok(searchCountries('+971').some((c) => c.iso2 === 'AE'));
    assert.ok(searchCurrencies('Kuwaiti').some((c) => c.code === 'KWD'));
    assert.equal(getCurrencyByCode('JPY').pdfSafeCode, 'JPY');
  });

  it('formats dates according to DD/MM/YYYY, MM/DD/YYYY, and YYYY-MM-DD and converts FX', () => {
    const sample = new Date(2026, 10, 5); // Nov 5, 2026
    assert.equal(formatDateByFormat(sample, 'DD/MM/YYYY'), '05/11/2026');
    assert.equal(formatDateByFormat(sample, 'MM/DD/YYYY'), '11/05/2026');
    assert.equal(formatDateByFormat(sample, 'YYYY-MM-DD'), '2026-11-05');

    const usdToJpy = convertCurrencyAmount(100, 'USD', 'JPY');
    assert.equal(usdToJpy, 15300);

    // Grouped global payment rails cover Global, Africa, MENA, Asia/LATAM
    const groups = new Set(GLOBAL_PAYMENT_RAIL_PROVIDERS.map((p) => p.group));
    assert.deepEqual([...groups].sort(), ['africa', 'asia_latam', 'global', 'mena']);
  });
});
