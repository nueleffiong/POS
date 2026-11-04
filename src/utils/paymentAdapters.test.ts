import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  COUNTRY_PROFILES,
  formatCurrency,
  calculateRegionalCartTotals,
  getAdaptersForCountry,
  findPaymentAdapter,
  calculateAdapterFee,
  CountryCode,
} from './paymentAdapters';

describe('Multi-Currency & Regional PaymentAdapter Tests', () => {
  it('COUNTRY_PROFILES defines accurate currency, symbols, and VAT configs', () => {
    assert.equal(COUNTRY_PROFILES.NG.currency, 'NGN');
    assert.equal(COUNTRY_PROFILES.NG.symbol, '₦');
    assert.equal(COUNTRY_PROFILES.NG.tax.ratePercent, 7.5);

    assert.equal(COUNTRY_PROFILES.KE.currency, 'KES');
    assert.equal(COUNTRY_PROFILES.KE.symbol, 'KSh');
    assert.equal(COUNTRY_PROFILES.KE.tax.ratePercent, 16.0);

    assert.equal(COUNTRY_PROFILES.GH.currency, 'GHS');
    assert.equal(COUNTRY_PROFILES.GH.symbol, 'GH₵');
    assert.equal(COUNTRY_PROFILES.GH.tax.ratePercent, 15.0);

    assert.equal(COUNTRY_PROFILES.GLOBAL.currency, 'USD');
    assert.equal(COUNTRY_PROFILES.GLOBAL.symbol, '$');
    assert.equal(COUNTRY_PROFILES.GLOBAL.tax.ratePercent, 8.25);
  });

  it('formatCurrency formats NGN, KES, GHS, and USD correctly', () => {
    // Nigeria Naira
    const ngn = formatCurrency(15000, 'NGN');
    assert.ok(ngn.includes('₦') && ngn.includes('15,000'));

    // Kenya Shilling
    const kes = formatCurrency(4500, 'KES');
    assert.ok(kes.includes('KSh') && kes.includes('4,500'));

    // Ghana Cedi
    const ghs = formatCurrency(350.5, 'GHS');
    assert.ok(ghs.includes('GH₵') && (ghs.includes('350.50') || ghs.includes('350.5')));

    // US Dollar
    const usd = formatCurrency(125.75, 'USD');
    assert.ok(usd.includes('$') && usd.includes('125.75'));

    // Negative amounts
    const neg = formatCurrency(-500, 'NGN');
    assert.ok(neg.startsWith('-'));

    // Zero & NaN safety
    assert.equal(formatCurrency(0, 'NGN'), '₦0');
    assert.equal(formatCurrency(NaN as any, 'KES'), 'KSh 0');
  });

  it('calculateRegionalCartTotals dynamically computes VAT based on country tax rate', () => {
    const mockItems = [
      { product: { sellingPrice: 1000 }, quantity: 2 }, // 2000
      { product: { price: 500 }, quantity: 1 },         // 500 -> subtotal 2500
    ];

    // Nigeria 7.5%
    const ngTotals = calculateRegionalCartTotals(mockItems, COUNTRY_PROFILES.NG.tax, true);
    assert.equal(ngTotals.subtotal, 2500);
    assert.equal(ngTotals.vatAmount, 187.5);
    assert.equal(ngTotals.totalAmount, 2687.5);
    assert.equal(ngTotals.itemCount, 3);

    // Kenya 16%
    const keTotals = calculateRegionalCartTotals(mockItems, COUNTRY_PROFILES.KE.tax, true);
    assert.equal(keTotals.subtotal, 2500);
    assert.equal(keTotals.vatAmount, 400); // 16% of 2500
    assert.equal(keTotals.totalAmount, 2900);

    // VAT disabled
    const noVat = calculateRegionalCartTotals(mockItems, COUNTRY_PROFILES.KE.tax, false);
    assert.equal(noVat.vatAmount, 0);
    assert.equal(noVat.totalAmount, 2500);
  });

  it('getAdaptersForCountry returns valid country-specific payment adapters plus Cash', () => {
    // Kenya
    const keAdapters = getAdaptersForCountry('KE');
    const keIds = keAdapters.map((a) => a.id);
    assert.ok(keIds.includes('mpesa_stk'));
    assert.ok(keIds.includes('airtel_money'));
    assert.ok(keIds.includes('pesalink'));
    assert.ok(keIds.includes('cash'));
    assert.ok(!keIds.includes('moniepoint_pos'));

    // Check that universal cash inherits Kenya KES
    const keCash = keAdapters.find((a) => a.id === 'cash');
    assert.equal(keCash?.currency, 'KES');

    // Ghana
    const ghAdapters = getAdaptersForCountry('GH');
    const ghIds = ghAdapters.map((a) => a.id);
    assert.ok(ghIds.includes('mtn_momo'));
    assert.ok(ghIds.includes('telecel_cash'));
    assert.ok(ghIds.includes('ghipss_instant'));
    assert.ok(ghIds.includes('cash'));

    // Nigeria
    const ngAdapters = getAdaptersForCountry('NG');
    const ngIds = ngAdapters.map((a) => a.id);
    assert.ok(ngIds.includes('moniepoint_pos'));
    assert.ok(ngIds.includes('opay_pos'));
    assert.ok(ngIds.includes('nibss_transfer'));
    assert.ok(ngIds.includes('cash'));

    // Global
    const globalAdapters = getAdaptersForCountry('GLOBAL');
    const globalIds = globalAdapters.map((a) => a.id);
    assert.ok(globalIds.includes('stripe_card'));
    assert.ok(globalIds.includes('wire_ach'));
    assert.ok(globalIds.includes('cash'));
  });

  it('Calculates adapter fees accurately per country rail formulas', () => {
    // Moniepoint: 0.5% capped at 1,000 NGN
    assert.equal(calculateAdapterFee('moniepoint_pos', 100000), 500);
    assert.equal(calculateAdapterFee('moniepoint_pos', 500000), 1000); // capped

    // M-Pesa: 0.5% capped at 200 KES (free under 100)
    assert.equal(calculateAdapterFee('mpesa_stk', 80), 0);
    assert.equal(calculateAdapterFee('mpesa_stk', 10000), 50);
    assert.equal(calculateAdapterFee('mpesa_stk', 100000), 200); // capped

    // MTN MoMo: 1% capped at 10 GHS
    assert.equal(calculateAdapterFee('mtn_momo', 500), 5);
    assert.equal(calculateAdapterFee('mtn_momo', 2000), 10); // capped

    // Stripe: 2.9% + 0.30 USD
    assert.equal(calculateAdapterFee('stripe_card', 100), 3.2);

    // Cash: always 0
    assert.equal(calculateAdapterFee('cash', 100000), 0);
  });

  it('M-Pesa STK Push adapter initiates with customer phone and verifies with alphanumeric receipt', () => {
    const mpesa = findPaymentAdapter('mpesa_stk');
    assert.ok(mpesa);
    assert.equal(mpesa.capabilities.supportsStkPush, true);
    assert.equal(mpesa.capabilities.requiresCustomerPhone, true);

    const initResult = mpesa.initiate({
      amount: 3200,
      currency: 'KES',
      orderId: 'ORD-991',
      receiptNumber: 'REC-KE-001',
      customerPhone: '254712345678',
    });

    assert.equal(initResult.success, true);
    assert.equal(initResult.checkoutType, 'stk_prompt');
    assert.ok(initResult.reference.startsWith('ws_CO_'));
    assert.ok(initResult.message.includes('254712345678'));

    const verifyResult = mpesa.verify(initResult.reference);
    assert.equal(verifyResult.verified, true);
    assert.equal(verifyResult.receiptCode.length, 10);
    assert.ok(verifyResult.message.includes('M-Pesa'));
  });
});
