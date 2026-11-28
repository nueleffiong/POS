import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCartItemPricing,
  computeWarrantyExpiryDateLabel,
  convertGrnReceivedToBaseUnits,
  evaluateCustomerCreditLimit,
  formatDualPackStock,
  getEffectiveBaseUnitLabel,
  getEffectiveBulkConfig,
  isSerialNumberVertical,
} from './wholesaleDistributionLogic';
import { CartItem, CustomerDebt, CustomerProfile, Product } from '../types/paysync';

const sampleDrinkProduct: Product = {
  id: 'prod-drink-1',
  name: 'Trophy Lager Beer 60cl',
  sku: 'DRK-TRP-600',
  barcode: 'DRK-TRP-600',
  category: 'Beverages',
  price: 900,
  sellingPrice: 900,
  costPrice: 650,
  stock: 173,
  reorderPoint: 24,
  reorderLevel: 24,
  unit: 'Bottle',
  expiryDate: '2027-12-31',
  baseUnitLabel: 'Bottle',
  bulkUnitLabel: 'Crate',
  unitsPerBulk: 12,
  wholesalePrice: 780,
  bulkPrice: 9000,
};

const sampleCableProduct: Product = {
  id: 'prod-cable-1',
  name: '6mm Armored Solar DC Cable',
  sku: 'SOL-CBL-6MM',
  barcode: 'SOL-CBL-6MM',
  category: 'Solar & Energy',
  price: 2400,
  sellingPrice: 2400,
  costPrice: 1750,
  stock: 250,
  reorderPoint: 50,
  reorderLevel: 50,
  unit: 'Meter',
  expiryDate: '2030-12-31',
  baseUnitLabel: 'Meter',
  allowDecimalQty: true,
  bulkUnitLabel: 'Roll',
  unitsPerBulk: 100,
  wholesalePrice: 2100,
  bulkPrice: 205000,
};

test('formatDualPackStock renders readable dual pack and unit stock in base units', () => {
  const dual = formatDualPackStock(173, sampleDrinkProduct);
  assert.equal(dual.hasBulk, true);
  assert.equal(dual.packsCount, 14);
  assert.equal(dual.remainderUnits, 5);
  assert.equal(dual.primaryLabel, '14 Crates, 5 Bottles');
  assert.equal(dual.totalBaseLabel, '173 total');
});

test('computeCartItemPricing handles single unit vs crate/pack mode and wholesale price tier', () => {
  const singleRetailItem: CartItem = {
    product: sampleDrinkProduct,
    quantity: 3,
    unitMode: 'base',
  };
  const singleRetail = computeCartItemPricing(singleRetailItem, 'retail');
  assert.equal(singleRetail.unitPrice, 900);
  assert.equal(singleRetail.lineTotal, 2700);
  assert.equal(singleRetail.baseUnitsDeducted, 3);
  assert.equal(singleRetail.isWholesaleApplied, false);

  const singleWholesale = computeCartItemPricing(singleRetailItem, 'wholesale');
  assert.equal(singleWholesale.unitPrice, 780);
  assert.equal(singleWholesale.lineTotal, 2340);
  assert.equal(singleWholesale.baseUnitsDeducted, 3);
  assert.equal(singleWholesale.isWholesaleApplied, true);

  const crateItem: CartItem = {
    product: sampleDrinkProduct,
    quantity: 2,
    unitMode: 'bulk',
  };
  const cratePricing = computeCartItemPricing(crateItem, 'retail');
  assert.equal(cratePricing.unitMode, 'bulk');
  assert.equal(cratePricing.unitPrice, 9000);
  assert.equal(cratePricing.lineTotal, 18000);
  assert.equal(cratePricing.baseUnitsDeducted, 24);
  assert.equal(cratePricing.unitLabel, 'Crate (12)');
});

test('computeCartItemPricing supports fractional decimal quantities for cables, pipes, and grain', () => {
  const cableCartItem: CartItem = {
    product: sampleCableProduct,
    quantity: 2.5,
    unitMode: 'base',
  };
  const cablePricing = computeCartItemPricing(cableCartItem, 'retail');
  assert.equal(cablePricing.unitPrice, 2400);
  assert.equal(cablePricing.lineTotal, 6000);
  assert.equal(cablePricing.baseUnitsDeducted, 2.5);
});

test('computeWarrantyExpiryDateLabel formats warranty period and valid-until date cleanly', () => {
  const fixedDate = new Date('2026-05-15T10:00:00Z').getTime();
  const label = computeWarrantyExpiryDateLabel(24, fixedDate);
  assert.ok(label);
  assert.match(label!, /^Warranty: 24 Months \(Valid until May 15, 2028\)$/);
  assert.equal(computeWarrantyExpiryDateLabel(0, fixedDate), null);
});

test('isSerialNumberVertical returns true for solar_energy and hardware_building', () => {
  assert.equal(isSerialNumberVertical('solar_energy'), true);
  assert.equal(isSerialNumberVertical('hardware_building'), true);
  assert.equal(isSerialNumberVertical('electronics'), false);
  assert.equal(isSerialNumberVertical('supermarket'), false);
});

test('evaluateCustomerCreditLimit enforces credit limit guardrail and blocks cashier unless supervisor', () => {
  const customer: CustomerProfile = {
    id: 'cust-1',
    fullName: 'Engr. Kunle Solar Works',
    name: 'Engr. Kunle Solar Works',
    phoneNumber: '08031234567',
    phone: '08031234567',
    totalSpend: 1200000,
    visitCount: 8,
    lastVisit: '2026-03-01',
    loyaltyPointsBalance: 450,
    loyaltyPoints: 450,
    tier: 'Gold',
    priceTier: 'wholesale',
    creditLimit: 500000,
  };
  const existingDebts: CustomerDebt[] = [
    {
      id: 'debt-1',
      customerName: 'Engr. Kunle Solar Works',
      phone: '08031234567',
      invoiceRef: 'MBT-101',
      totalCredit: 300000,
      amountPaid: 100000,
      balanceDue: 200000,
      dueDate: '2026-04-01',
      status: 'active',
    },
  ];

  // New bill 450,000 with 100,000 deposit => new balance 350,000 + 200,000 existing = 550,000 > 500,000 limit
  const cashierEval = evaluateCustomerCreditLimit({
    customer,
    existingDebts,
    totalBill: 450000,
    amountPaidToday: 100000,
    userRole: 'cashier',
  });

  assert.equal(cashierEval.balanceDue, 350000);
  assert.equal(cashierEval.currentOwed, 200000);
  assert.equal(cashierEval.projectedTotalOwed, 550000);
  assert.equal(cashierEval.isExceeded, true);
  assert.equal(cashierEval.requiresManagerApproval, true);
  assert.equal(cashierEval.canProceed, false);
  assert.match(cashierEval.warningMessage || '', /Credit limit of ₦500,000 exceeded/);

  // Manager / Owner can override
  const ownerEval = evaluateCustomerCreditLimit({
    customer,
    existingDebts,
    totalBill: 450000,
    amountPaidToday: 100000,
    userRole: 'owner',
  });
  assert.equal(ownerEval.isExceeded, true);
  assert.equal(ownerEval.requiresManagerApproval, false);
  assert.equal(ownerEval.canProceed, true);
});

test('convertGrnReceivedToBaseUnits multiplies packs into base units accurately', () => {
  const res = convertGrnReceivedToBaseUnits(10, 7800, 'bulk', 12);
  assert.equal(res.baseUnitsAdded, 120);
  assert.equal(res.effectiveBaseUnitCost, 650);

  const singleRes = convertGrnReceivedToBaseUnits(15, 650, 'base', 12);
  assert.equal(singleRes.baseUnitsAdded, 15);
  assert.equal(singleRes.effectiveBaseUnitCost, 650);
});

test('getEffectiveBaseUnitLabel and getEffectiveBulkConfig fallback cleanly', () => {
  assert.equal(getEffectiveBaseUnitLabel(sampleDrinkProduct), 'Bottle');
  const bulk = getEffectiveBulkConfig(sampleDrinkProduct);
  assert.equal(bulk.hasBulk, true);
  assert.equal(bulk.bulkUnitLabel, 'Crate');
  assert.equal(bulk.unitsPerBulk, 12);
});
