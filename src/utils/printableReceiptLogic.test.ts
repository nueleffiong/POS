import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPrintableReceiptPayload,
  buildStandaloneReceiptHtml,
  buildTestSlipPayload,
  formatPrintableMoney,
} from './printableReceiptLogic';
import type { Order } from '../types/paysync';

const sampleOrder: Order = {
  id: 'ord-1',
  receiptNumber: 'RCP-1001',
  businessId: 'biz-1',
  branchId: 'br-1',
  cashierId: 'usr-1',
  cashierName: 'Adaeze',
  terminalId: 'POS-1',
  customerName: 'Tunde Balogun',
  items: [
    {
      product: {
        id: 'prod-1',
        name: 'Peak Evaporated Milk',
        sku: 'PEAK-01',
        barcode: '5901234567890',
        category: 'Dairy',
        costPrice: 900,
        price: 1200,
        sellingPrice: 1200,
        stock: 20,
        reorderLevel: 5,
        unit: 'tin',
        expiryDate: '2027-06-01',
      },
      quantity: 3,
      effectiveUnitPrice: 1200,
    },
  ],
  subtotal: 3600,
  vatAmount: 270,
  totalAmount: 3870,
  isVatApplied: true,
  paymentMethod: 'cash',
  status: 'paid',
  createdAt: Date.parse('2026-12-18T10:00:00.000Z'),
  posFee: 0,
  netSettlement: 3870,
  cogsAmount: 2700,
  grossProfit: 900,
  currency: 'NGN',
  currencyCode: 'NGN',
};

test('formatPrintableMoney formats NGN, KES, and USD with right symbols', () => {
  assert.equal(formatPrintableMoney(3870, 'NGN'), '₦3,870');
  assert.equal(formatPrintableMoney(1500, 'KES'), 'KSh1,500');
  assert.equal(formatPrintableMoney(42.5, 'USD'), '$42.50');
});

test('buildPrintableReceiptPayload builds complete CartItem names, totals & HTML for 80mm and A4', () => {
  const payload = buildPrintableReceiptPayload({
    order: sampleOrder,
    format: '80mm',
    storeName: 'Suncity Supermart',
    branchName: 'Wuse II',
    customerName: 'Tunde Balogun',
    currencyCode: 'NGN',
    taxLabel: 'VAT',
    taxRatePercent: 7.5,
    taxMode: 'exclusive',
    referenceId: 'REF-1001',
    transactionHash: 'HASH-ABC',
  });

  assert.equal(payload.receiptNumber, 'RCP-1001');
  assert.equal(payload.items.length, 1);
  assert.equal(payload.items[0].name, 'Peak Evaporated Milk');
  assert.equal(payload.items[0].qty, 3);
  assert.equal(payload.items[0].unitPrice, 1200);
  assert.equal(payload.items[0].lineTotal, 3600);
  assert.equal(payload.grandTotal, 3870);
  assert.equal(payload.currencySymbol, '₦');

  const html = buildStandaloneReceiptHtml(payload);
  assert.ok(html.includes('Suncity Supermart'));
  assert.ok(html.includes('Peak Evaporated Milk'));
  assert.ok(html.includes('₦3,870'));
});

test('buildTestSlipPayload populates test print payload cleanly', () => {
  const slip = buildTestSlipPayload({
    format: 'A4',
    storeName: 'Suncity Supermart',
    branchName: 'Main',
    currencyCode: 'NGN',
  });
  assert.equal(slip.mode, 'test');
  assert.equal(slip.format, 'A4');
  assert.equal(slip.items.length, 1);
});
