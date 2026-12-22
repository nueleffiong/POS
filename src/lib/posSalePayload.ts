import type { Order } from '../types/paysync';
import { computeCartItemPricing } from '../utils/wholesaleDistributionLogic';
import { isGiftCardCartItem } from '../utils/posRewardsAndPromosLogic';
import type {
  PosPaymentMethod,
  PosSaleItemPayload,
  PosSalePayload,
  PosSalePaymentPayload,
} from './outbox';

/**
 * Maps a completed POS Order onto the process_pos_sale payload contract
 * (see SUPABASE_MIGRATION.md). Pure and synchronous so it is unit-testable
 * and so checkout can decide, before the receipt opens, whether this sale
 * can be represented in Supabase exactly.
 *
 * Identifier reality (Phase 1): the app's business/branch/product/customer/
 * shift/cashier ids are Firestore-era strings, not Supabase UUIDs, and the
 * paysync-pos project has no bootstrap rows yet. Enqueueing a payload with
 * a non-UUID business_id would only dead-letter on sync, so enqueueing is
 * gated on VITE_SUPABASE_BUSINESS_ID / VITE_SUPABASE_BRANCH_ID holding the
 * UUIDs created at bootstrap. Until then checkout behaves exactly as
 * before. Optional ids (product/customer/shift/cashier) are passed through
 * only when they already are UUIDs, otherwise null — snapshots
 * (product_name/sku) still land; stock/customer-spend linkage starts once
 * catalogue/customer sync gives those rows Supabase ids.
 *
 * Sales that cannot be represented exactly return { ok: false, reason }
 * and are NOT enqueued (the existing Firestore/offline paths still record
 * them): part-payment/credit with a balance due (the RPC requires full
 * cover), gift-card liability sales, unsettled split legs, and any order
 * whose recomputed total disagrees with the amount actually charged.
 */

export interface SupabasePosMapping {
  businessId: string;
  branchId: string;
}

export type BuildPosSalePayloadResult =
  | { ok: true; payload: PosSalePayload }
  | { ok: false; reason: string };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function uuidOrNull(value: string | null | undefined): string | null {
  return isUuid(value) ? value.trim() : null;
}

/** Major units (naira) -> integer kobo. Rounds half away from zero. */
export function toKobo(amountMajor: number): number {
  if (!Number.isFinite(amountMajor)) return 0;
  return Math.round(Math.abs(amountMajor) * 100) * Math.sign(amountMajor || 1);
}

/**
 * Reads the bootstrap mapping from Vite env. Returns null when unset or
 * not UUIDs — the signal to leave checkout on its existing paths.
 */
export function readSupabasePosMapping(
  env: Record<string, string | undefined> | undefined =
    typeof import.meta !== 'undefined' ? import.meta.env : undefined,
): SupabasePosMapping | null {
  const businessId = env?.VITE_SUPABASE_BUSINESS_ID?.trim();
  const branchId = env?.VITE_SUPABASE_BRANCH_ID?.trim();
  if (!isUuid(businessId) || !isUuid(branchId)) return null;
  return { businessId, branchId };
}

/** Split `totalKobo` across lines by gross weight; exact sum, largest remainder. */
export function allocateKobo(totalKobo: number, weights: number[]): number[] {
  const result = weights.map(() => 0);
  const weightSum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (totalKobo <= 0 || weightSum <= 0) return result;
  const exact = weights.map((w) => (totalKobo * Math.max(0, w)) / weightSum);
  let assigned = 0;
  exact.forEach((value, i) => {
    result[i] = Math.floor(value);
    assigned += result[i];
  });
  const byRemainder = exact
    .map((value, i) => ({ i, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (let k = 0; assigned < totalKobo && k < byRemainder.length; k += 1) {
    result[byRemainder[k].i] += 1;
    assigned += 1;
  }
  return result;
}

const PAYMENT_METHODS: Record<string, PosPaymentMethod> = {
  cash: 'cash',
  bank_transfer: 'bank_transfer',
  moniepoint_pos: 'moniepoint_pos',
  opay_pos: 'opay_pos',
  squad_pos: 'squad_pos',
  squad_transfer: 'squad_transfer',
  nibss_transfer: 'nibss_transfer',
  mpesa_stk: 'mpesa_stk',
  airtel_money: 'airtel_money',
  pesalink: 'pesalink',
  mtn_momo: 'mtn_momo',
  telecel_cash: 'telecel_cash',
  ghipss_instant: 'ghipss_instant',
  stripe_card: 'stripe_card',
  wire_ach: 'wire_ach',
};

const METHOD_PROVIDER: Partial<Record<PosPaymentMethod, string>> = {
  moniepoint_pos: 'moniepoint',
  opay_pos: 'opay',
  squad_pos: 'squad',
  squad_transfer: 'squad',
  stripe_card: 'stripe',
};

export interface BuildPosSalePayloadOptions {
  /** Injectable for tests; defaults to crypto.randomUUID via outbox. */
  newUuid?: () => string;
}

export function buildPosSalePayload(
  order: Order,
  mapping: SupabasePosMapping,
  options: BuildPosSalePayloadOptions = {},
): BuildPosSalePayloadResult {
  const newUuid = options.newUuid ?? (() => crypto.randomUUID());

  if (!isUuid(mapping.businessId) || !isUuid(mapping.branchId)) {
    return { ok: false, reason: 'supabase_mapping_not_configured' };
  }
  if (order.status === 'voided' || order.refundStatus === 'voided') {
    return { ok: false, reason: 'voided_order' };
  }
  if (
    order.isCreditOrPartPayment ||
    order.paymentMethod === 'part_payment_credit' ||
    Number(order.balanceDue || 0) > 0
  ) {
    // The RPC completes only fully-covered sales; credit balances have no
    // Supabase model yet.
    return { ok: false, reason: 'credit_or_part_payment' };
  }
  if (Number(order.giftCardLiabilitySold || 0) > 0 || order.items.some(isGiftCardCartItem)) {
    // Gift-card sales are a liability, not merchandise revenue/stock.
    return { ok: false, reason: 'gift_card_liability_sale' };
  }

  const merchandise = order.items.filter((item) => !isGiftCardCartItem(item));
  if (merchandise.length === 0) return { ok: false, reason: 'no_merchandise_items' };

  const lines = merchandise.map((item) => {
    const pricing = computeCartItemPricing(item, order.priceTier || 'retail');
    const unitPriceMajor =
      item.effectiveUnitPrice ?? pricing.unitPrice ?? item.product.sellingPrice ?? item.product.price;
    const quantity = Math.round((Number(item.quantity) || 0) * 1000) / 1000;
    const unitPriceKobo = toKobo(Number(unitPriceMajor) || 0);
    return {
      item,
      quantity,
      unitPriceKobo,
      // Server line gross: round(qty * unit_price_kobo).
      grossKobo: Math.round(quantity * unitPriceKobo),
      costPriceKobo: toKobo(Number(item.product.costPrice) || 0),
    };
  });
  if (lines.some((l) => l.quantity <= 0)) {
    return { ok: false, reason: 'non_positive_quantity' };
  }

  const grossKobo = lines.reduce((s, l) => s + l.grossKobo, 0);
  const discountKobo = toKobo(
    Number(
      order.discountTotal ??
        (Number(order.promoDiscountAmount || 0) +
          Number(order.manualDiscountAmount || 0) +
          Number(order.loyaltyDiscountAmount || 0)),
    ) || 0,
  );
  // Tax-exclusive: vatAmount was added on top of the item prices.
  // Tax-inclusive: it is already inside them, so tax_kobo stays 0 rather
  // than double-counting (the tax split remains on the Firestore order).
  const taxKobo =
    order.isVatApplied && order.taxMode !== 'inclusive'
      ? toKobo(Number(order.vatAmount) || 0)
      : 0;

  const expectedTotalKobo = grossKobo - discountKobo + taxKobo;
  const giftCardTenderKobo = toKobo(
    Number(order.giftCardRedeemedAmount ?? order.giftCardAmountDeducted ?? 0) || 0,
  );
  const storeCreditTenderKobo = toKobo(Number(order.storeCreditApplied || 0) || 0);
  const chargedKobo =
    toKobo(Number(order.totalAmount) || 0) + giftCardTenderKobo + storeCreditTenderKobo;

  if (expectedTotalKobo < 0 || Math.abs(expectedTotalKobo - chargedKobo) > 1) {
    // Never enqueue a sale the RPC would reject or silently reprice.
    return { ok: false, reason: 'total_mismatch_local' };
  }
  if (discountKobo > grossKobo) return { ok: false, reason: 'discount_exceeds_gross' };

  const discounts = allocateKobo(discountKobo, lines.map((l) => l.grossKobo));
  const taxes = allocateKobo(taxKobo, lines.map((l) => l.grossKobo));
  const items: PosSaleItemPayload[] = lines.map((line, i) => ({
    product_id: uuidOrNull(line.item.product.id),
    product_name: line.item.product.name,
    sku: line.item.product.sku?.trim() ? line.item.product.sku : null,
    quantity: line.quantity,
    unit_price_kobo: line.unitPriceKobo,
    cost_price_kobo: line.costPriceKobo,
    discount_kobo: Math.min(discounts[i], line.grossKobo),
    tax_kobo: taxes[i],
  }));

  // Payments. Order has no cash-tendered/change fields, so the main leg is
  // the exact amount charged (change_kobo will be 0 server-side).
  const payments: PosSalePaymentPayload[] = [];
  const paidAt = new Date(order.createdAt || Date.now()).toISOString();

  if (order.paymentMethod === 'split') {
    const legs = order.splitLegs || [];
    if (legs.length === 0 || legs.some((leg) => leg.status === 'pending')) {
      return { ok: false, reason: 'unsettled_split_legs' };
    }
    for (const leg of legs) {
      const method = PAYMENT_METHODS[leg.method];
      if (!method) return { ok: false, reason: `unsupported_payment_method:${leg.method}` };
      const amountKobo = toKobo(Number(leg.amount) || 0);
      if (amountKobo <= 0) return { ok: false, reason: 'non_positive_payment_leg' };
      payments.push({
        method,
        provider: null,
        amount_kobo: amountKobo,
        status: leg.status === 'verified' ? 'verified' : 'paid',
        reference: leg.reference?.trim() ? leg.reference : null,
        sender_name: leg.senderName?.trim() ? leg.senderName : null,
        sender_bank: leg.senderBank?.trim() ? leg.senderBank : null,
        paid_at: paidAt,
      });
    }
  } else if (order.paymentMethod === 'gift_card') {
    // Fully gift-card-covered: giftCardTenderKobo is the whole total.
    if (giftCardTenderKobo <= 0) return { ok: false, reason: 'gift_card_tender_missing' };
  } else {
    const method = PAYMENT_METHODS[order.paymentMethod];
    if (!method) {
      return { ok: false, reason: `unsupported_payment_method:${order.paymentMethod}` };
    }
    const amountKobo = toKobo(Number(order.totalAmount) || 0);
    if (amountKobo > 0) {
      payments.push({
        method,
        provider: METHOD_PROVIDER[method] ?? null,
        amount_kobo: amountKobo,
        status: 'paid',
        reference: order.rrn?.trim() || order.webhookReference?.trim() || null,
        sender_name:
          method === 'bank_transfer' && order.senderName?.trim() ? order.senderName : null,
        sender_bank:
          method === 'bank_transfer' && order.senderBank?.trim() ? order.senderBank : null,
        paid_at: paidAt,
      });
    }
  }

  if (giftCardTenderKobo > 0) {
    payments.push({
      method: 'other',
      provider: 'gift_card',
      amount_kobo: giftCardTenderKobo,
      status: 'paid',
      reference: order.giftCardCodeRedeemed?.trim() || order.giftCardCode?.trim() || null,
      sender_name: null,
      sender_bank: null,
      paid_at: paidAt,
    });
  }
  if (storeCreditTenderKobo > 0) {
    payments.push({
      method: 'other',
      provider: 'store_credit',
      amount_kobo: storeCreditTenderKobo,
      status: 'paid',
      reference: null,
      sender_name: null,
      sender_bank: null,
      paid_at: paidAt,
    });
  }

  const tenderedKobo = payments.reduce((s, p) => s + p.amount_kobo, 0);
  if (payments.length === 0 || tenderedKobo < expectedTotalKobo) {
    return { ok: false, reason: 'payments_do_not_cover_total' };
  }

  const currency = (order.currencyCode || order.currency || 'NGN').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, reason: 'bad_currency' };

  return {
    ok: true,
    payload: {
      id: newUuid(),
      idempotency_key: newUuid(),
      business_id: mapping.businessId,
      branch_id: mapping.branchId,
      customer_id: uuidOrNull(order.customerId),
      shift_id: uuidOrNull(order.shiftId),
      // Null defaults to the signed-in Supabase user server-side; the app's
      // staff ids are not Supabase auth UUIDs.
      cashier_id: uuidOrNull(order.cashierId),
      receipt_number: order.receiptNumber,
      currency,
      client_created_at: paidAt,
      expected_total_kobo: expectedTotalKobo,
      items,
      payments,
    },
  };
}
