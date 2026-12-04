import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrency,
  GLOBAL_CURRENCIES,
  getCrossExchangeRate,
  calculateForeignTenderConversion,
  generateDefaultQueueTag,
  createParkedOrder,
  recallParkedOrderFromQueue,
  discardParkedOrderWithPin,
  discardParkedOrderDirect,
  formatHeldCartTimestamp,
  getQuickTenderDenominations,
} from './currency';

describe('Global Multi-Currency Engine & POS Multi-Customer Queue Tests', () => {
  it('formatCurrency dynamically formats USD, EUR, GBP, NGN, KES, ZAR, and GHS using Intl.NumberFormat', () => {
    assert.equal(formatCurrency(1250, 'USD'), '$1,250.00');
    assert.equal(formatCurrency(950.5, 'EUR'), '€950.50');
    assert.equal(formatCurrency(820, 'GBP'), '£820.00');
    assert.equal(formatCurrency(185000, 'NGN'), '₦185,000');
    assert.equal(formatCurrency(4500, 'KES'), 'KSh 4,500');
    assert.equal(formatCurrency(1200, 'ZAR'), 'R1,200.00');
    assert.equal(formatCurrency(350.5, 'GHS'), 'GH₵350.50');

    // Negative and zero edge cases
    assert.equal(formatCurrency(-450, 'USD'), '-$450.00');
    assert.equal(formatCurrency(0, 'NGN'), '₦0');
    assert.equal(formatCurrency(NaN as any, 'KES'), 'KSh 0');
  });

  it('GLOBAL_CURRENCIES maps ISO-3 country codes (USA, GBR, EUR, NGA, KEN, ZAF, GHA) accurately', () => {
    assert.equal(GLOBAL_CURRENCIES.USD.countryCodeIso3, 'USA');
    assert.equal(GLOBAL_CURRENCIES.GBP.countryCodeIso3, 'GBR');
    assert.equal(GLOBAL_CURRENCIES.EUR.countryCodeIso3, 'EUR');
    assert.equal(GLOBAL_CURRENCIES.NGN.countryCodeIso3, 'NGA');
    assert.equal(GLOBAL_CURRENCIES.KES.countryCodeIso3, 'KEN');
    assert.equal(GLOBAL_CURRENCIES.ZAR.countryCodeIso3, 'ZAF');
    assert.equal(GLOBAL_CURRENCIES.GHS.countryCodeIso3, 'GHA');
  });

  it('calculates foreign cash and stablecoin tender conversions accurately at POS checkout', () => {
    // Accepting USD cash in a Nigerian store (Bill: ₦48,000, Rate: 1 USD = ₦1,600, Tendered: $50)
    const usdInNigeria = calculateForeignTenderConversion({
      billTotalInBase: 48000,
      baseCurrency: 'NGN',
      tenderCurrency: 'USD',
      tenderAmountReceived: 50,
    });
    assert.equal(usdInNigeria.effectiveExchangeRate, 1600);
    assert.equal(usdInNigeria.requiredTenderAmount, 30);
    assert.equal(usdInNigeria.equivalentInBaseCurrency, 80000);
    assert.equal(usdInNigeria.changeDueInBaseCurrency, 32000);
    assert.equal(usdInNigeria.changeDueInTenderCurrency, 20);
    assert.equal(usdInNigeria.isSufficient, true);

    // Accepting EUR in a Kenyan boutique with manager custom FX override (Bill: KSh 14,000, Rate: 1 EUR = KSh 140, Tendered: €100)
    const eurInKenya = calculateForeignTenderConversion({
      billTotalInBase: 14000,
      baseCurrency: 'KES',
      tenderCurrency: 'EUR',
      tenderAmountReceived: 100,
      customRateBasePerUnitTender: 140,
    });
    assert.equal(eurInKenya.effectiveExchangeRate, 140);
    assert.equal(eurInKenya.requiredTenderAmount, 100);
    assert.equal(eurInKenya.equivalentInBaseCurrency, 14000);
    assert.equal(eurInKenya.changeDueInBaseCurrency, 0);
    assert.equal(eurInKenya.isSufficient, true);

    // Insufficient foreign tender detection
    const shortTender = calculateForeignTenderConversion({
      billTotalInBase: 48000,
      baseCurrency: 'NGN',
      tenderCurrency: 'USD',
      tenderAmountReceived: 20, // $20 = ₦32,000 < ₦48,000
    });
    assert.equal(shortTender.isSufficient, false);
    assert.equal(shortTender.shortfallInBaseCurrency, 16000);
  });

  it('creates, recalls, and manager-PIN discards parked POS orders in the multi-customer queue', () => {
    const defaultTag = generateDefaultQueueTag(1731379284912);
    assert.equal(defaultTag, 'Customer #284912');

    const mockItems: any = [
      { product: { id: 'p1', name: 'Peak Milk Tin', price: 4200, costPrice: 3500 }, quantity: 2 },
      { product: { id: 'p2', name: 'Red Jacket Boutique', price: 18500, costPrice: 12000 }, quantity: 1 },
    ];

    const order1 = createParkedOrder({
      queueTag: 'Customer #3 - Red Jacket',
      items: mockItems,
      subtotal: 26900,
      vatAmount: 2017.5,
      totalAmount: 28917.5,
      isVatApplied: true,
      orderType: 'retail',
      baseCurrency: 'NGN',
      now: 1731379200000,
    });

    const order2 = createParkedOrder({
      queueTag: 'Table 4 - VIP Dine-In',
      items: [{ product: { id: 'p3', name: 'Jollof Combo', price: 6500, costPrice: 3000 } as any, quantity: 3 }],
      subtotal: 19500,
      vatAmount: 1462.5,
      totalAmount: 20962.5,
      isVatApplied: true,
      orderType: 'dine_in',
      baseCurrency: 'NGN',
      now: 1731379250000,
    });

    assert.equal(order1.itemCount, 3);
    assert.equal(order1.queueTag, 'Customer #3 - Red Jacket');
    assert.equal(order2.itemCount, 3);

    const queue = [order1, order2];

    // Recall Order 1
    const recallResult = recallParkedOrderFromQueue(queue, order1.id);
    assert.ok(recallResult.recalledOrder);
    assert.equal(recallResult.recalledOrder?.queueTag, 'Customer #3 - Red Jacket');
    assert.equal(recallResult.remainingQueue.length, 1);
    assert.equal(recallResult.remainingQueue[0].id, order2.id);

    // Discard Order 2 with wrong PIN -> blocked
    const badPinDiscard = discardParkedOrderWithPin(recallResult.remainingQueue, order2.id, '0000');
    assert.equal(badPinDiscard.success, false);
    assert.equal(badPinDiscard.remainingQueue.length, 1);

    // Discard Order 2 with valid Manager PIN (4829) -> removed
    const validPinDiscard = discardParkedOrderWithPin(recallResult.remainingQueue, order2.id, '4829');
    assert.equal(validPinDiscard.success, true);
    assert.equal(validPinDiscard.discardedOrder?.queueTag, 'Table 4 - VIP Dine-In');
    assert.equal(validPinDiscard.remainingQueue.length, 0);

    // Direct discard when voidSale PIN rule is disabled
    const directDiscard = discardParkedOrderDirect([order1], order1.id);
    assert.equal(directDiscard.success, true);
    assert.equal(directDiscard.remainingQueue.length, 0);
  });

  it('formats held cart relative timestamps cleanly without raw minute overflows', () => {
    const now = new Date('2026-12-03T12:00:00Z').getTime();
    assert.equal(formatHeldCartTimestamp(now - 20_000, now), 'Just now');
    assert.equal(formatHeldCartTimestamp(now - 14 * 60_000, now), '14m ago');
    assert.equal(formatHeldCartTimestamp(now - 2 * 3600_000, now), '2h ago');

    const older = now - 29582 * 60_000;
    const formattedOlder = formatHeldCartTimestamp(older, now);
    assert.ok(formattedOlder.includes('·'), `Expected calendar format with separator, got: ${formattedOlder}`);
    assert.ok(!formattedOlder.includes('mins ago'), 'Must never show raw huge minute counts');
  });

  it('generates 4 currency-scaled quick-tender cash denominations (Exact + 3 bills)', () => {
    const usdBills = getQuickTenderDenominations(43.5, 'USD');
    assert.equal(usdBills.length, 4);
    assert.equal(usdBills[0].isExact, true);
    assert.equal(usdBills[0].amount, 43.5);
    assert.ok(usdBills.slice(1).every((b) => b.amount > 43.5));

    const ngnBills = getQuickTenderDenominations(18400, 'NGN');
    assert.equal(ngnBills.length, 4);
    assert.equal(ngnBills[0].isExact, true);
    assert.equal(ngnBills[1].amount, 20000);
    assert.ok(ngnBills[2].amount > ngnBills[1].amount);
    assert.ok(ngnBills[3].amount > ngnBills[2].amount);
  });
});
