import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  anonymizeCustomerProfile,
  buildReturnCalculation,
  calculateAgeCutoffDate,
  calculateLandedCostAllocation,
  computePurchaseOrderStatus,
  generateQuickBooksCsv,
  generateXeroCsv,
  getCartAgeRestriction,
  getDefaultMinAgeForCountry,
  validateManagerOverridePin,
} from './globalCommercialLogic';
import type { CustomerProfile, OperatingExpense, Order, Product, StaffMember } from '../types/paysync';

const sampleProduct: Product = {
  id: 'prod-1',
  sku: 'LIQ-HEN-700',
  barcode: '3245990001234',
  name: 'Hennessy VS Cognac 700ml',
  category: 'Spirits & Wine',
  costPrice: 40000,
  sellingPrice: 55000,
  price: 55000,
  stock: 20,
  reorderLevel: 5,
  unit: 'Bottle',
  expiryDate: '2030-12-31',
  ageRestricted: true,
};

describe('Global Commercial & Stripe Terminal Logic', () => {
  test('calculateLandedCostAllocation converts FX and allocates freight/customs by value and by quantity', () => {
    const byValue = calculateLandedCostAllocation({
      exchangeRateToLocal: 1500,
      items: [
        { productId: 'p1', sku: 'INV-5K', productName: '5kVA Inverter', baseUnitsReceived: 2, unitCostSupplier: 400 },
        { productId: 'p2', sku: 'PAN-550', productName: '550W Solar Panel', baseUnitsReceived: 10, unitCostSupplier: 80 },
      ],
      landedCosts: {
        freight: 200000,
        customsDuty: 100000,
        clearingOther: 20000,
        allocationMethod: 'by_value',
      },
    });

    assert.equal(byValue.totalSupplierCostLocal, 2400000);
    assert.equal(byValue.totalExtraLandedCosts, 320000);
    assert.equal(byValue.grandTotalLandedCost, 2720000);
    assert.equal(byValue.lines[0].trueLandedUnitCost, 680000);
    assert.equal(byValue.lines[1].trueLandedUnitCost, 136000);

    const byQty = calculateLandedCostAllocation({
      exchangeRateToLocal: 1,
      items: [
        { productId: 'p1', sku: 'A', productName: 'Item A', baseUnitsReceived: 2, unitCostSupplier: 100 },
        { productId: 'p2', sku: 'B', productName: 'Item B', baseUnitsReceived: 6, unitCostSupplier: 10 },
      ],
      landedCosts: {
        freight: 80,
        customsDuty: 0,
        clearingOther: 0,
        allocationMethod: 'by_qty',
      },
    });

    assert.equal(byQty.lines[0].trueLandedUnitCost, 110);
    assert.equal(byQty.lines[1].trueLandedUnitCost, 20);
  });

  test('age check defaults to 21 for US and 18 elsewhere and computes exact calendar cutoff date', () => {
    assert.equal(getDefaultMinAgeForCountry('US'), 21);
    assert.equal(getDefaultMinAgeForCountry('GB'), 18);
    assert.equal(getDefaultMinAgeForCountry('NG'), 18);

    const refNow = new Date(2026, 10, 28);
    const usCutoff = calculateAgeCutoffDate(21, refNow);
    assert.equal(usCutoff.isoDate, '2005-11-28');

    const cartCheckUs = getCartAgeRestriction([{ product: sampleProduct, quantity: 1 }], 'US');
    assert.equal(cartCheckUs.requiresCheck, true);
    assert.equal(cartCheckUs.minAgeRequired, 21);

    const cartCheckGb = getCartAgeRestriction([{ product: sampleProduct, quantity: 1 }], 'GB');
    assert.equal(cartCheckGb.minAgeRequired, 18);
  });

  test('validateManagerOverridePin approves active Owner/Manager PINs and rejects Cashier PINs', () => {
    const staff: StaffMember[] = [
      {
        id: 'st-1',
        businessId: 'biz-1',
        name: 'Chief Owner',
        email: 'owner@shop.com',
        phone: '0800',
        branchId: 'b1',
        role: 'owner',
        pin: '1234',
        overridePin: '1234',
        status: 'active',
        lastActive: 'Just now',
      },
      {
        id: 'st-2',
        businessId: 'biz-1',
        name: 'Floor Cashier',
        email: 'cashier@shop.com',
        phone: '0801',
        branchId: 'b1',
        role: 'cashier',
        pin: '9999',
        status: 'active',
        lastActive: 'Just now',
      },
    ];

    const okRes = validateManagerOverridePin({
      pin: '1234',
      staffMembers: staff,
      activeBusinessId: 'biz-1',
    });
    assert.equal(okRes.isValid, true);
    assert.equal(okRes.approver?.name, 'Chief Owner');

    const cashierPinRes = validateManagerOverridePin({
      pin: '9999',
      staffMembers: staff,
      activeBusinessId: 'biz-1',
    });
    assert.equal(cashierPinRes.isValid, false);
  });

  test('buildReturnCalculation separates good restock vs damaged quarantine and prevents over-returns', () => {
    const mockOrder = {
      id: 'ord-1',
      receiptNumber: 'REC-101',
      items: [{ product: sampleProduct, quantity: 3 }],
      subtotal: 165000,
      vatAmount: 0,
      totalAmount: 165000,
    } as Order;

    const validReturn = buildReturnCalculation({
      order: mockOrder,
      selectedItems: [
        {
          sku: 'LIQ-HEN-700',
          productId: 'prod-1',
          productName: sampleProduct.name,
          qtyReturned: 1,
          maxQty: 3,
          unitPrice: 55000,
          condition: 'sellable',
        },
        {
          sku: 'LIQ-DMG-01',
          productId: 'prod-2',
          productName: 'Broken Glass Bottle',
          qtyReturned: 2,
          maxQty: 2,
          unitPrice: 10000,
          condition: 'damaged_quarantine',
        },
      ],
    });

    assert.equal(validReturn.valid, true);
    assert.equal(validReturn.refundTotal, 75000);
    assert.equal(validReturn.sellableRestockBySku['LIQ-HEN-700'], 1);
    assert.equal(validReturn.damagedQuarantineBySku['LIQ-DMG-01'], 2);

    const overReturn = buildReturnCalculation({
      order: mockOrder,
      selectedItems: [
        {
          sku: 'LIQ-HEN-700',
          productName: sampleProduct.name,
          qtyReturned: 5,
          maxQty: 3,
          unitPrice: 55000,
          condition: 'sellable',
        },
      ],
    });
    assert.equal(overReturn.valid, false);
  });

  test('computePurchaseOrderStatus transitions cleanly between sent, partial, and received', () => {
    assert.equal(
      computePurchaseOrderStatus([
        { productId: 'p1', sku: 'S1', productName: 'A', unitMode: 'base', orderedQty: 10, receivedQty: 0, unitCostSupplier: 100 },
      ]),
      'sent'
    );
    assert.equal(
      computePurchaseOrderStatus([
        { productId: 'p1', sku: 'S1', productName: 'A', unitMode: 'base', orderedQty: 10, receivedQty: 4, unitCostSupplier: 100 },
      ]),
      'partial'
    );
    assert.equal(
      computePurchaseOrderStatus([
        { productId: 'p1', sku: 'S1', productName: 'A', unitMode: 'base', orderedQty: 10, receivedQty: 10, unitCostSupplier: 100 },
      ]),
      'received'
    );
  });

  test('generateXeroCsv and generateQuickBooksCsv produce exact required headers and sanitize formula cells', () => {
    const orders: Order[] = [
      {
        id: 'o1',
        receiptNumber: 'REC-500',
        items: [{ product: sampleProduct, quantity: 2, effectiveUnitPrice: 55000 }],
        subtotal: 110000,
        vatAmount: 8250,
        totalAmount: 118250,
        isVatApplied: true,
        paymentMethod: 'stripe_card',
        status: 'paid',
        createdAt: Date.UTC(2026, 10, 28),
        cashierName: 'Blessing',
        terminalId: 't1',
        posFee: 0,
        netSettlement: 118250,
        cogsAmount: 80000,
        grossProfit: 30000,
        customerName: '=HYPERLINK("bad")',
      },
    ];
    const expenses: OperatingExpense[] = [
      {
        id: 'e1',
        date: Date.UTC(2026, 10, 28),
        category: 'Utilities / Electricity',
        amount: 25000,
        description: 'Monthly power bill',
        accountPaidFrom: 'Primary Bank Account',
        recordedBy: 'Owner',
        receiptNumber: 'EXP-100',
      },
    ];

    const xero = generateXeroCsv({ orders, expenses });
    assert.ok(
      xero.startsWith(
        'ContactName,InvoiceNumber,InvoiceDate,DueDate,Description,Quantity,UnitAmount,AccountCode,TaxType'
      )
    );
    assert.ok(xero.includes(`"'=HYPERLINK(""bad"")"`));

    const qb = generateQuickBooksCsv({ orders, expenses });
    assert.ok(
      qb.startsWith('Date,Transaction Type,No.,Name,Memo/Description,Account,Amount')
    );
    assert.ok(qb.includes('Sales Receipt'));
    assert.ok(qb.includes('-25000.00'));
  });

  test('anonymizeCustomerProfile strips PII while retaining financial balances', () => {
    const cust: CustomerProfile = {
      id: 'cust-99',
      fullName: 'Adaeze Obi',
      phoneNumber: '+234 803 111 2222',
      email: 'adaeze@example.com',
      address: '12 Lekki Phase 1',
      loyaltyPointsBalance: 450,
      storeCreditBalance: 12000,
      marketingConsent: true,
      totalSpend: 185000,
    };

    const anon = anonymizeCustomerProfile(cust);
    assert.equal(anon.fullName, 'Anonymized Customer');
    assert.equal(anon.phoneNumber, 'REDACTED');
    assert.equal(anon.email, undefined);
    assert.equal(anon.marketingConsent, false);
    assert.equal(anon.storeCreditBalance, 12000);
    assert.equal(anon.totalSpend, 185000);
    assert.equal(anon.isAnonymized, true);
  });
});
