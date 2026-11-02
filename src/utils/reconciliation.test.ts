import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  calculatePOSFee,
  calculateNetSettlement,
  calculateSplitPaymentProgress,
  formatNaira,
} from './reconciliation';
import { CartItem, Product, SplitLeg } from '../types/pos';

const sampleProduct1: Product = {
  id: 'prod-1',
  name: 'Peak Milk Refill 400g',
  category: 'Groceries',
  price: 4200,
  barcode: '615110001234',
  stock: 45,
  unit: 'pouch',
};

const sampleProduct2: Product = {
  id: 'prod-2',
  name: 'Indomie Super Pack Carton',
  category: 'Groceries',
  price: 14500,
  barcode: '615110005678',
  stock: 20,
  unit: 'carton',
};

test('calculateCartTotals calculates subtotal, 7.5% VAT and total correctly', () => {
  const items: CartItem[] = [
    { product: sampleProduct1, quantity: 2 }, // 4200 * 2 = 8400
    { product: sampleProduct2, quantity: 1 }, // 14500
  ];
  // Subtotal = 22,900
  // VAT (7.5%) = 22900 * 0.075 = 1717.5 => 1718
  // Total = 22900 + 1718 = 24618
  const totalsWithVat = calculateCartTotals(items, true);
  assert.equal(totalsWithVat.subtotal, 22900);
  assert.equal(totalsWithVat.vatAmount, 1718);
  assert.equal(totalsWithVat.totalAmount, 24618);
  assert.equal(totalsWithVat.itemCount, 3);

  const totalsWithoutVat = calculateCartTotals(items, false);
  assert.equal(totalsWithoutVat.subtotal, 22900);
  assert.equal(totalsWithoutVat.vatAmount, 0);
  assert.equal(totalsWithoutVat.totalAmount, 22900);
});

test('calculatePOSFee applies 0.5% cap at 1000 for Moniepoint and OPay', () => {
  // 10,000 * 0.005 = 50
  assert.equal(calculatePOSFee('moniepoint_pos', 10000), 50);
  assert.equal(calculatePOSFee('opay_pos', 10000), 50);

  // 300,000 * 0.005 = 1,500 => capped at 1,000
  assert.equal(calculatePOSFee('moniepoint_pos', 300000), 1000);
  assert.equal(calculatePOSFee('opay_pos', 300000), 1000);

  // Bank transfer stamp duty: ₦50 for >= 10,000, ₦0 below
  assert.equal(calculatePOSFee('bank_transfer', 15000), 50);
  assert.equal(calculatePOSFee('bank_transfer', 9500), 0);

  // Cash has no fee
  assert.equal(calculatePOSFee('cash', 50000), 0);
});

test('calculateNetSettlement subtracts fees from gross properly', () => {
  const gross = 1450000;
  const fees = 8650;
  const net = calculateNetSettlement(gross, fees);
  assert.equal(net, 1441350);
});

test('calculateSplitPaymentProgress computes remaining and completion status', () => {
  const totalRequired = 45000;
  const legs: SplitLeg[] = [
    { id: '1', method: 'cash', amount: 15000, status: 'paid' },
    { id: '2', method: 'moniepoint_pos', amount: 20000, status: 'verified' },
    { id: '3', method: 'opay_pos', amount: 10000, status: 'pending' },
  ];

  const progressPart = calculateSplitPaymentProgress(legs, totalRequired);
  assert.equal(progressPart.paidAmount, 35000);
  assert.equal(progressPart.remainingAmount, 10000);
  assert.equal(progressPart.isFullyPaid, false);

  legs[2].status = 'verified';
  const progressComplete = calculateSplitPaymentProgress(legs, totalRequired);
  assert.equal(progressComplete.paidAmount, 45000);
  assert.equal(progressComplete.remainingAmount, 0);
  assert.equal(progressComplete.isFullyPaid, true);
});

test('formatNaira handles formatting gracefully', () => {
  assert.equal(formatNaira(14500), '₦14,500');
  assert.equal(formatNaira(0), '₦0');
});
