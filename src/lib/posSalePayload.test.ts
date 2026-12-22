import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Order, Product } from '../types/paysync';
import {
  allocateKobo,
  buildPosSalePayload,
  isUuid,
  readSupabasePosMapping,
  toKobo,
} from './posSalePayload';

const MAPPING = {
  businessId: '11111111-1111-4111-8111-111111111111',
  branchId: '22222222-2222-4222-8222-222222222222',
};
const PRODUCT_UUID = '33333333-3333-4333-8333-333333333333';
let uuidCounter = 0;
const newUuid = () =>
  `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`;

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-firestore-1',
    sku: 'BEV-001',
    barcode: '123',
    name: 'Coke 50cl',
    category: 'Beverages' as Product['category'],
    costPrice: 300,
    sellingPrice: 500,
    price: 500,
    stock: 10,
    reorderLevel: 1,
    unit: 'Bottle',
    expiryDate: '',
    ...overrides,
  };
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-pos-1',
    receiptNumber: 'REC-0001',
    items: [{ product: product(), quantity: 2, effectiveUnitPrice: 500 }],
    subtotal: 1000,
    vatAmount: 0,
    totalAmount: 1000,
    isVatApplied: false,
    paymentMethod: 'cash',
    status: 'paid',
    createdAt: Date.parse('2026-12-21T13:40:00Z'),
    cashierName: 'Cashier',
    terminalId: 'POS-1',
    posFee: 0,
    netSettlement: 1000,
    cogsAmount: 600,
    grossProfit: 400,
    currencyCode: 'NGN',
    ...overrides,
  };
}

describe('toKobo / allocateKobo / mapping config', () => {
  it('converts naira to integer kobo', () => {
    assert.equal(toKobo(500), 50000);
    assert.equal(toKobo(10.255), 1026);
    assert.equal(toKobo(0), 0);
    assert.equal(toKobo(NaN), 0);
  });

  it('allocates exactly with largest remainder', () => {
    assert.deepEqual(allocateKobo(100, [1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(allocateKobo(0, [5, 5]), [0, 0]);
    const parts = allocateKobo(999, [70000, 30000]);
    assert.equal(parts[0] + parts[1], 999);
  });

  it('mapping is null until bootstrap UUIDs are configured', () => {
    assert.equal(readSupabasePosMapping({}), null);
    assert.equal(
      readSupabasePosMapping({
        VITE_SUPABASE_BUSINESS_ID: 'biz-default',
        VITE_SUPABASE_BRANCH_ID: MAPPING.branchId,
      }),
      null,
    );
    assert.deepEqual(
      readSupabasePosMapping({
        VITE_SUPABASE_BUSINESS_ID: MAPPING.businessId,
        VITE_SUPABASE_BRANCH_ID: MAPPING.branchId,
      }),
      MAPPING,
    );
    assert.equal(isUuid(MAPPING.businessId), true);
    assert.equal(isUuid('stf-1'), false);
  });
});

describe('buildPosSalePayload', () => {
  it('maps a cash sale with snapshots and null non-UUID ids', () => {
    uuidCounter = 0;
    const result = buildPosSalePayload(
      order({ customerId: 'cust-1', shiftId: 'shf-1', cashierId: 'stf-1' }),
      MAPPING,
      { newUuid },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const p = result.payload;
    assert.notEqual(p.id, p.idempotency_key);
    assert.equal(p.business_id, MAPPING.businessId);
    assert.equal(p.customer_id, null);
    assert.equal(p.shift_id, null);
    assert.equal(p.cashier_id, null);
    assert.equal(p.expected_total_kobo, 100000);
    assert.deepEqual(p.items, [
      {
        product_id: null, // Firestore id: snapshot only, no stock linkage yet
        product_name: 'Coke 50cl',
        sku: 'BEV-001',
        quantity: 2,
        unit_price_kobo: 50000,
        cost_price_kobo: 30000,
        discount_kobo: 0,
        tax_kobo: 0,
      },
    ]);
    assert.equal(p.payments.length, 1);
    assert.equal(p.payments[0].method, 'cash');
    assert.equal(p.payments[0].amount_kobo, 100000);
    assert.equal(p.client_created_at, '2026-12-21T13:40:00.000Z');
  });

  it('passes through UUID product/customer ids', () => {
    const result = buildPosSalePayload(
      order({
        items: [
          { product: product({ id: PRODUCT_UUID }), quantity: 1, effectiveUnitPrice: 500 },
        ],
        subtotal: 500,
        totalAmount: 500,
        customerId: PRODUCT_UUID,
      }),
      MAPPING,
      { newUuid },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.payload.items[0].product_id, PRODUCT_UUID);
    assert.equal(result.payload.customer_id, PRODUCT_UUID);
  });

  it('allocates discount and tax-exclusive VAT across lines, total exact', () => {
    const result = buildPosSalePayload(
      order({
        items: [
          { product: product(), quantity: 1, effectiveUnitPrice: 700 },
          {
            product: product({ id: 'p2', sku: 'BEV-002', name: 'Fanta' }),
            quantity: 1,
            effectiveUnitPrice: 300,
          },
        ],
        subtotal: 1000,
        vatAmount: 75,
        isVatApplied: true,
        taxMode: 'exclusive',
        discountTotal: 100,
        totalAmount: 975,
      }),
      MAPPING,
      { newUuid },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const p = result.payload;
    assert.equal(p.expected_total_kobo, 97500);
    assert.equal(p.items.reduce((s, i) => s + i.discount_kobo, 0), 10000);
    assert.equal(p.items.reduce((s, i) => s + i.tax_kobo, 0), 7500);
    assert.equal(p.payments[0].amount_kobo, 97500);
  });

  it('does not double-count tax-inclusive VAT', () => {
    const result = buildPosSalePayload(
      order({ vatAmount: 69.77, isVatApplied: true, taxMode: 'inclusive' }),
      MAPPING,
      { newUuid },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.payload.items[0].tax_kobo, 0);
    assert.equal(result.payload.expected_total_kobo, 100000);
  });

  it('maps split legs and gift-card/store-credit tenders', () => {
    const split = buildPosSalePayload(
      order({
        paymentMethod: 'split',
        splitLegs: [
          { id: 'l1', method: 'cash', amount: 600, status: 'paid' },
          {
            id: 'l2',
            method: 'bank_transfer',
            amount: 400,
            status: 'verified',
            reference: 'TRF-1',
          },
        ],
      }),
      MAPPING,
      { newUuid },
    );
    assert.equal(split.ok, true);
    if (split.ok) {
      assert.deepEqual(
        split.payload.payments.map((p) => [p.method, p.amount_kobo, p.status]),
        [
          ['cash', 60000, 'paid'],
          ['bank_transfer', 40000, 'verified'],
        ],
      );
    }

    const tendered = buildPosSalePayload(
      order({
        totalAmount: 700,
        giftCardRedeemedAmount: 200,
        giftCardCodeRedeemed: 'GC-1',
        storeCreditApplied: 100,
      }),
      MAPPING,
      { newUuid },
    );
    assert.equal(tendered.ok, true);
    if (tendered.ok) {
      assert.deepEqual(
        tendered.payload.payments.map((p) => [p.provider, p.amount_kobo]),
        [
          [null, 70000],
          ['gift_card', 20000],
          ['store_credit', 10000],
        ],
      );
    }
  });

  it('skips sales the RPC cannot represent exactly', () => {
    const credit = buildPosSalePayload(
      order({
        paymentMethod: 'part_payment_credit',
        isCreditOrPartPayment: true,
        amountPaidToday: 400,
        balanceDue: 600,
        status: 'partially_paid',
      }),
      MAPPING,
      { newUuid },
    );
    assert.deepEqual(credit, { ok: false, reason: 'credit_or_part_payment' });

    const mismatch = buildPosSalePayload(order({ totalAmount: 900 }), MAPPING, {
      newUuid,
    });
    assert.deepEqual(mismatch, { ok: false, reason: 'total_mismatch_local' });

    const pendingSplit = buildPosSalePayload(
      order({
        paymentMethod: 'split',
        splitLegs: [{ id: 'l1', method: 'cash', amount: 1000, status: 'pending' }],
      }),
      MAPPING,
      { newUuid },
    );
    assert.deepEqual(pendingSplit, { ok: false, reason: 'unsettled_split_legs' });

    const giftSale = buildPosSalePayload(
      order({ giftCardLiabilitySold: 1000 }),
      MAPPING,
      { newUuid },
    );
    assert.deepEqual(giftSale, { ok: false, reason: 'gift_card_liability_sale' });

    const unconfigured = buildPosSalePayload(
      order(),
      { businessId: 'biz-default', branchId: 'main' },
      { newUuid },
    );
    assert.deepEqual(unconfigured, {
      ok: false,
      reason: 'supabase_mapping_not_configured',
    });
  });
});
