import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AnalyticsVerticalId,
  BusinessVerticalType,
  CashierShift,
  CashierShiftPaymentTotals,
  Order,
  Product,
} from '../types/paysync';
import { formatDeviceSerialLines } from './mbiteUpgradesLogic';
import { calculatePOSFee } from './reconciliation';

export type AnalyticsTimeframePreset =
  | 'today'
  | 'yesterday'
  | 'week_7d'
  | 'month_30d'
  | 'quarter_90d'
  | 'year_12m'
  | 'all_time'
  | 'custom';

export interface PeriodWindow {
  startMs: number;
  endMs: number;
  label: string;
  granularity: 'hourly' | 'daily' | 'weekly' | 'monthly';
}

export const ANALYTICS_VERTICAL_OPTIONS: {
  id: AnalyticsVerticalId;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'supermarket_grocery', label: 'Supermarket & Grocery', shortLabel: 'Supermarket' },
  { id: 'phones_gadgets', label: 'Phones, Gadgets & Accessories', shortLabel: 'Phones & Gadgets' },
  { id: 'pharmacy', label: 'Pharmacy & Health', shortLabel: 'Pharmacy' },
  { id: 'fashion_beauty', label: 'Fashion, Beauty & Social Commerce', shortLabel: 'Fashion & Beauty' },
  { id: 'solar_energy', label: 'Solar & Energy Dealers', shortLabel: 'Solar & Energy' },
  { id: 'wholesale_fmcg', label: 'B2B / FMCG Distributors', shortLabel: 'Wholesale & FMCG' },
  { id: 'liquor_drinks', label: 'Wholesale & Liquor Stores', shortLabel: 'Liquor & Drinks' },
  { id: 'hardware_building', label: 'Hardware & Building Materials', shortLabel: 'Hardware & Building' },
  { id: 'general_retail', label: 'General Retail', shortLabel: 'General Retail' },
];

export function mapBusinessVerticalToAnalytics(
  v: BusinessVerticalType | AnalyticsVerticalId | string | undefined
): AnalyticsVerticalId {
  switch (v) {
    case 'phones_and_gadgets':
    case 'phones_gadgets':
      return 'phones_gadgets';
    case 'pharmacy':
      return 'pharmacy';
    case 'boutique':
    case 'fashion_beauty':
      return 'fashion_beauty';
    case 'supermarket':
    case 'supermarket_grocery':
      return 'supermarket_grocery';
    case 'solar_energy':
      return 'solar_energy';
    case 'wholesale_fmcg':
      return 'wholesale_fmcg';
    case 'liquor_drinks':
      return 'liquor_drinks';
    case 'hardware_building':
      return 'hardware_building';
    default:
      return 'general_retail';
  }
}

export function mapAnalyticsToBusinessVertical(v: AnalyticsVerticalId): BusinessVerticalType {
  switch (v) {
    case 'phones_gadgets':
      return 'phones_and_gadgets';
    case 'pharmacy':
      return 'pharmacy';
    case 'fashion_beauty':
      return 'boutique';
    case 'supermarket_grocery':
      return 'supermarket';
    case 'solar_energy':
      return 'solar_energy';
    case 'wholesale_fmcg':
      return 'wholesale_fmcg';
    case 'liquor_drinks':
      return 'liquor_drinks';
    case 'hardware_building':
      return 'hardware_building';
    default:
      return 'general_retail';
  }
}

export function isOrderVoidedOrRefunded(order: Order): boolean {
  return (
    order.status === 'voided' ||
    order.refundStatus === 'voided' ||
    order.refundStatus === 'refunded'
  );
}

export function getOrderDisplayStatus(order: Order): 'completed' | 'voided' | 'refunded' {
  if (order.refundStatus === 'refunded') return 'refunded';
  if (order.status === 'voided' || order.refundStatus === 'voided') return 'voided';
  return 'completed';
}

export function getOrderChannel(order: Order): 'mbite_pos' | 'mbite_storefront' {
  return order.channel || 'mbite_pos';
}

export function getOrderDiscountTotal(order: Order): number {
  return (
    Number(order.discountTotal || 0) +
    Number(order.loyaltyDiscountAmount || 0)
  );
}

export function classifyPaymentRail(
  order: Order
): 'cash' | 'bankTransfer' | 'cardPos' | 'voucher' | 'storefrontEscrow' | 'split' {
  if (order.paymentMethod === 'split') return 'split';
  if (order.channel === 'mbite_storefront') return 'storefrontEscrow';
  if (
    (Number(order.giftCardRedeemedAmount || 0) > 0 || Number(order.giftCardAmountDeducted || 0) > 0) &&
    Number(order.totalAmount || 0) === 0
  ) {
    return 'voucher';
  }
  const effectiveMethod = order.isCreditOrPartPayment
    ? order.depositPaymentMethod || 'cash'
    : order.paymentMethod;
  switch (effectiveMethod) {
    case 'cash':
      return 'cash';
    case 'bank_transfer':
    case 'squad_transfer':
    case 'nibss_transfer':
    case 'wire_ach':
    case 'pesalink':
    case 'ghipss_instant':
      return 'bankTransfer';
    default:
      return 'cardPos';
  }
}

/**
 * Recomputes live X-Report / Z-Report metrics for a shift from attributed orders.
 */
export function recomputeShiftMetrics(shift: CashierShift, orders: Order[]): CashierShift {
  const shiftOrders = orders.filter((o) => {
    if (o.shiftId && o.shiftId === shift.id) return true;
    // Fallback time-window + cashier attribution for legacy orders without shiftId
    if (!o.shiftId && o.channel !== 'mbite_storefront') {
      const cashierMatch =
        (o.cashierId && o.cashierId === shift.cashierId) ||
        o.cashierName.toLowerCase().includes(shift.cashierName.split(' ')[0].toLowerCase());
      const endBound = shift.closedAt ?? Date.now() + 60_000;
      return cashierMatch && o.createdAt >= shift.openedAt && o.createdAt <= endBound;
    }
    return false;
  });

  if (shiftOrders.length === 0 && shift.status === 'closed_z_locked' && shift.transactionCount > 0) {
    return shift;
  }

  const totalsByPayment: CashierShiftPaymentTotals = {
    cash: 0,
    bankTransfer: 0,
    cardPos: 0,
    voucher: 0,
    split: 0,
  };

  let grossSales = 0;
  let discountsTotal = 0;
  let refundsVoidsTotal = 0;
  let taxCollected = 0;
  let transactionCount = 0;
  let unitsSoldCount = 0;

  for (const order of shiftOrders) {
    const voucherUsed =
      Number(order.giftCardRedeemedAmount || 0) || Number(order.giftCardAmountDeducted || 0);
    if (isOrderVoidedOrRefunded(order)) {
      refundsVoidsTotal += Number(order.totalAmount || 0);
      continue;
    }

    transactionCount += 1;
    grossSales += Number(order.totalAmount || 0);
    discountsTotal += getOrderDiscountTotal(order);
    taxCollected += Number(order.vatAmount || 0);
    unitsSoldCount += order.items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    if (voucherUsed > 0) {
      totalsByPayment.voucher += voucherUsed;
    }

    if (order.paymentMethod === 'split' && order.splitLegs && order.splitLegs.length > 0) {
      totalsByPayment.split += Number(order.totalAmount || 0);
      for (const leg of order.splitLegs) {
        if (leg.method === 'cash') {
          totalsByPayment.cash += Number(leg.amount || 0);
        } else if (
          leg.method === 'bank_transfer' ||
          leg.method === 'squad_transfer' ||
          leg.method === 'nibss_transfer'
        ) {
          totalsByPayment.bankTransfer += Number(leg.amount || 0);
        } else {
          totalsByPayment.cardPos += Number(leg.amount || 0);
        }
      }
    } else {
      const rail = classifyPaymentRail(order);
      const netTender = order.isCreditOrPartPayment
        ? Math.max(0, Number(order.amountPaidToday ?? 0))
        : Math.max(0, Number(order.totalAmount || 0));
      if (rail === 'cash') totalsByPayment.cash += netTender;
      else if (rail === 'bankTransfer' || rail === 'storefrontEscrow')
        totalsByPayment.bankTransfer += netTender;
      else if (rail === 'cardPos') totalsByPayment.cardPos += netTender;
      else if (rail === 'split') totalsByPayment.split += netTender;
    }
  }

  const expectedCashTotal = Number(shift.openingFloat || 0) + totalsByPayment.cash;
  const cashVariance =
    shift.declaredCashCount !== undefined
      ? Number((shift.declaredCashCount - expectedCashTotal).toFixed(2))
      : shift.cashVariance;

  return {
    ...shift,
    totalsByPayment,
    grossSales: Number(grossSales.toFixed(2)),
    discountsTotal: Number(discountsTotal.toFixed(2)),
    refundsVoidsTotal: Number(refundsVoidsTotal.toFixed(2)),
    taxCollected: Number(taxCollected.toFixed(2)),
    transactionCount,
    unitsSoldCount,
    expectedCashTotal: Number(expectedCashTotal.toFixed(2)),
    cashVariance,
  };
}

export interface BlindCloseShiftResult {
  closedShift: CashierShift;
  expectedCashTotal: number;
  declaredCashCount: number;
  cashVariance: number;
  varianceStatus: 'BALANCED' | 'OVER' | 'SHORT';
}

/**
 * Blind Cash Declaration close: computes Expected Cash from Opening Float + Cash Sales,
 * locks Over/Short Variance, increments zReportNumber, and marks shift immutable.
 */
export function closeShiftWithBlindCount(params: {
  shift: CashierShift;
  orders: Order[];
  declaredCashCount: number;
  nextZReportNumber: number;
  closedBy: string;
  closingNotes?: string;
  closedAt?: number;
}): BlindCloseShiftResult {
  const { shift, orders, declaredCashCount, nextZReportNumber, closedBy, closingNotes } = params;
  const live = recomputeShiftMetrics(shift, orders);
  const expectedCashTotal = Number(live.expectedCashTotal.toFixed(2));
  const cleanDeclared = Math.max(0, Number(declaredCashCount) || 0);
  const cashVariance = Number((cleanDeclared - expectedCashTotal).toFixed(2));
  const varianceStatus: 'BALANCED' | 'OVER' | 'SHORT' =
    Math.abs(cashVariance) < 0.01 ? 'BALANCED' : cashVariance > 0 ? 'OVER' : 'SHORT';

  const closedShift: CashierShift = {
    ...live,
    status: 'closed_z_locked',
    closedAt: params.closedAt ?? Date.now(),
    declaredCashCount: cleanDeclared,
    expectedCashTotal,
    cashVariance,
    zReportNumber: nextZReportNumber,
    closedBy,
    closingNotes: closingNotes?.trim() || undefined,
  };

  return {
    closedShift,
    expectedCashTotal,
    declaredCashCount: cleanDeclared,
    cashVariance,
    varianceStatus,
  };
}

export interface ShiftItemSoldRow {
  sku: string;
  productName: string;
  category: string;
  qtySold: number;
  unitPrice: number;
  unitCost: number;
  totalRevenue: number;
  imeiSerials: string[];
  rxRefs: string[];
}

export function aggregateShiftItemsSold(shiftId: string, orders: Order[]): ShiftItemSoldRow[] {
  const map = new Map<string, ShiftItemSoldRow>();
  const shiftOrders = orders.filter((o) => o.shiftId === shiftId && !isOrderVoidedOrRefunded(o));

  for (const order of shiftOrders) {
    const rxTag = order.prescription
      ? `${order.prescription.rxReference || 'RX'} · ${order.prescription.patientName}`
      : null;

    for (const item of order.items) {
      const sku = item.product.sku || item.product.id;
      const unitPrice = Number(item.product.sellingPrice || item.product.price || 0);
      const unitCost = Number(item.product.costPrice || 0);
      const qty = Number(item.quantity || 0);
      const serialLines = formatDeviceSerialLines(item);

      const existing = map.get(sku);
      if (existing) {
        existing.qtySold += qty;
        existing.totalRevenue += unitPrice * qty;
        for (const s of serialLines) {
          if (!existing.imeiSerials.includes(s)) existing.imeiSerials.push(s);
        }
        if (rxTag && !existing.rxRefs.includes(rxTag)) {
          existing.rxRefs.push(rxTag);
        }
      } else {
        map.set(sku, {
          sku,
          productName: item.product.name,
          category: item.product.category || 'General Retail',
          qtySold: qty,
          unitPrice,
          unitCost,
          totalRevenue: unitPrice * qty,
          imeiSerials: [...serialLines],
          rxRefs: rxTag ? [rxTag] : [],
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.totalRevenue - a.totalRevenue);
}

export interface CashierLeaderboardRow {
  cashierId: string;
  cashierName: string;
  totalSales: number;
  receiptCount: number;
  aov: number;
  unitsSold: number;
  topSellingItem: string;
  discountsGiven: number;
  voidsRefundsCount: number;
  voidsRefundsValue: number;
  voidRatePct: number;
  isVoidFlagged: boolean;
  cumulativeCashVariance: number;
  shiftsCount: number;
  itemsSold: ShiftItemSoldRow[];
}

export function computeCashierLeaderboard(params: {
  orders: Order[];
  shifts: CashierShift[];
  startMs: number;
  endMs: number;
}): CashierLeaderboardRow[] {
  const { orders, shifts, startMs, endMs } = params;
  const scopedOrders = orders.filter(
    (o) => o.createdAt >= startMs && o.createdAt <= endMs && getOrderChannel(o) === 'mbite_pos'
  );
  const scopedShifts = shifts.filter((s) => s.openedAt >= startMs && s.openedAt <= endMs);

  const cashierMap = new Map<
    string,
    {
      cashierId: string;
      cashierName: string;
      totalSales: number;
      receiptCount: number;
      unitsSold: number;
      discountsGiven: number;
      voidsRefundsCount: number;
      voidsRefundsValue: number;
      cumulativeCashVariance: number;
      shiftsCount: number;
      itemMap: Map<string, ShiftItemSoldRow>;
    }
  >();

  const ensureCashier = (id: string, name: string) => {
    const cleanName = name.replace(/\s*\(Shift.*?\)\s*/gi, '').trim() || 'Cashier';
    const key = cleanName.toLowerCase();
    let entry = cashierMap.get(key);
    if (!entry) {
      entry = {
        cashierId: id || key,
        cashierName: cleanName,
        totalSales: 0,
        receiptCount: 0,
        unitsSold: 0,
        discountsGiven: 0,
        voidsRefundsCount: 0,
        voidsRefundsValue: 0,
        cumulativeCashVariance: 0,
        shiftsCount: 0,
        itemMap: new Map(),
      };
      cashierMap.set(key, entry);
    }
    return entry;
  };

  for (const s of scopedShifts) {
    const entry = ensureCashier(s.cashierId, s.cashierName);
    entry.shiftsCount += 1;
    entry.cumulativeCashVariance += Number(s.cashVariance || 0);
  }

  for (const order of scopedOrders) {
    const entry = ensureCashier(order.cashierId || order.cashierName, order.cashierName);
    if (isOrderVoidedOrRefunded(order)) {
      entry.voidsRefundsCount += 1;
      entry.voidsRefundsValue += Number(order.totalAmount || 0);
      continue;
    }

    entry.receiptCount += 1;
    entry.totalSales += Number(order.totalAmount || 0);
    entry.discountsGiven += getOrderDiscountTotal(order);

    const rxTag = order.prescription
      ? `${order.prescription.rxReference || 'RX'} · ${order.prescription.patientName}`
      : null;

    for (const item of order.items) {
      const qty = Number(item.quantity || 0);
      const unitPrice = Number(item.product.sellingPrice || item.product.price || 0);
      const unitCost = Number(item.product.costPrice || 0);
      entry.unitsSold += qty;

      const sku = item.product.sku || item.product.id;
      const existing = entry.itemMap.get(sku);
      const serialLines = formatDeviceSerialLines(item);
      if (existing) {
        existing.qtySold += qty;
        existing.totalRevenue += unitPrice * qty;
        serialLines.forEach((l) => {
          if (!existing.imeiSerials.includes(l)) existing.imeiSerials.push(l);
        });
        if (rxTag && !existing.rxRefs.includes(rxTag)) existing.rxRefs.push(rxTag);
      } else {
        entry.itemMap.set(sku, {
          sku,
          productName: item.product.name,
          category: item.product.category || 'General Retail',
          qtySold: qty,
          unitPrice,
          unitCost,
          totalRevenue: unitPrice * qty,
          imeiSerials: [...serialLines],
          rxRefs: rxTag ? [rxTag] : [],
        });
      }
    }
  }

  return Array.from(cashierMap.values())
    .map((entry) => {
      const itemsSold = Array.from(entry.itemMap.values()).sort(
        (a, b) => b.totalRevenue - a.totalRevenue
      );
      const aov = entry.receiptCount > 0 ? entry.totalSales / entry.receiptCount : 0;
      const grossDenominator = entry.totalSales + entry.voidsRefundsValue;
      const voidRatePct =
        grossDenominator > 0 ? (entry.voidsRefundsValue / grossDenominator) * 100 : 0;
      return {
        cashierId: entry.cashierId,
        cashierName: entry.cashierName,
        totalSales: Number(entry.totalSales.toFixed(2)),
        receiptCount: entry.receiptCount,
        aov: Number(aov.toFixed(2)),
        unitsSold: entry.unitsSold,
        topSellingItem: itemsSold[0]?.productName || '—',
        discountsGiven: Number(entry.discountsGiven.toFixed(2)),
        voidsRefundsCount: entry.voidsRefundsCount,
        voidsRefundsValue: Number(entry.voidsRefundsValue.toFixed(2)),
        voidRatePct: Number(voidRatePct.toFixed(1)),
        isVoidFlagged: voidRatePct > 3,
        cumulativeCashVariance: Number(entry.cumulativeCashVariance.toFixed(2)),
        shiftsCount: entry.shiftsCount,
        itemsSold,
      };
    })
    .sort((a, b) => b.totalSales - a.totalSales);
}

/**
 * Resolves exact timestamp bounds and chart granularity for each multi-period preset.
 */
export function resolvePeriodRange(
  preset: AnalyticsTimeframePreset,
  customStart?: string,
  customEnd?: string,
  nowMs: number = Date.now()
): PeriodWindow {
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).getTime();
  const DAY = 86_400_000;

  switch (preset) {
    case 'today':
      return {
        startMs: startOfToday,
        endMs: endOfToday,
        label: 'Today (Hourly)',
        granularity: 'hourly',
      };
    case 'yesterday':
      return {
        startMs: startOfToday - DAY,
        endMs: startOfToday - 1,
        label: 'Yesterday',
        granularity: 'hourly',
      };
    case 'week_7d':
      return {
        startMs: startOfToday - 6 * DAY,
        endMs: endOfToday,
        label: 'This Week (7D)',
        granularity: 'daily',
      };
    case 'month_30d':
      return {
        startMs: startOfToday - 29 * DAY,
        endMs: endOfToday,
        label: 'This Month (30D)',
        granularity: 'daily',
      };
    case 'quarter_90d':
      return {
        startMs: startOfToday - 89 * DAY,
        endMs: endOfToday,
        label: 'This Quarter (90D)',
        granularity: 'weekly',
      };
    case 'year_12m':
      return {
        startMs: startOfToday - 364 * DAY,
        endMs: endOfToday,
        label: 'This Year (12M)',
        granularity: 'monthly',
      };
    case 'custom': {
      const s = customStart ? new Date(`${customStart}T00:00:00`).getTime() : startOfToday - 29 * DAY;
      const e = customEnd ? new Date(`${customEnd}T23:59:59.999`).getTime() : endOfToday;
      const safeStart = Number.isFinite(s) ? s : startOfToday - 29 * DAY;
      const safeEnd = Number.isFinite(e) && e >= safeStart ? e : endOfToday;
      const spanDays = (safeEnd - safeStart) / DAY;
      const granularity: PeriodWindow['granularity'] =
        spanDays <= 2 ? 'hourly' : spanDays <= 45 ? 'daily' : spanDays <= 140 ? 'weekly' : 'monthly';
      return {
        startMs: safeStart,
        endMs: safeEnd,
        label: `${new Date(safeStart).toISOString().slice(0, 10)} → ${new Date(safeEnd).toISOString().slice(0, 10)}`,
        granularity,
      };
    }
    case 'all_time':
    default:
      return {
        startMs: startOfToday - 365 * 2 * DAY,
        endMs: endOfToday,
        label: 'All Time',
        granularity: 'monthly',
      };
  }
}

export function getPreviousPeriodRange(current: PeriodWindow): { startMs: number; endMs: number } {
  const duration = Math.max(3_600_000, current.endMs - current.startMs + 1);
  return {
    startMs: current.startMs - duration,
    endMs: current.startMs - 1,
  };
}

export function computePercentDelta(current: number, previous: number): number | null {
  if (previous === 0) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

export interface AnalyticsTrendPoint {
  label: string;
  revenue: number;
  units: number;
  transactions: number;
}

export interface PaymentRailSummary {
  id: 'cash' | 'bankTransfer' | 'cardPos' | 'storefrontEscrow' | 'voucher';
  label: string;
  amount: number;
  pct: number;
  color: string;
}

export interface ProductMixRow {
  sku: string;
  productName: string;
  category: string;
  unitsSold: number;
  grossRevenue: number;
  sharePct: number;
  currentStock: number;
  grossMarginPct: number;
}

export interface HeatmapCell {
  dayIndex: number; // 0 = Mon ... 6 = Sun
  dayLabel: string;
  hour: number; // 8..22
  revenue: number;
  count: number;
  intensity: number; // 0..1
}

export interface VoidAuditByCashier {
  cashierName: string;
  discountsValue: number;
  voidsValue: number;
  voidsCount: number;
  totalLeakage: number;
}

export interface MultiPeriodAnalyticsSnapshot {
  window: PeriodWindow;
  kpis: {
    grossSales: number;
    netSales: number;
    grossSalesDeltaPct: number | null;
    transactions: number;
    transactionsDeltaPct: number | null;
    aov: number;
    aovDeltaPct: number | null;
    unitsSold: number;
    posUnits: number;
    storefrontUnits: number;
    unitsDeltaPct: number | null;
    grossProfit: number;
    grossMarginPct: number;
    grossProfitDeltaPct: number | null;
    cashVsDigitalLabel: string;
  };
  trendSeries: AnalyticsTrendPoint[];
  paymentRails: PaymentRailSummary[];
  heatmap: HeatmapCell[];
  peakHourLabel: string;
  busiestDayLabel: string;
  topSellers: ProductMixRow[];
  slowMovers: ProductMixRow[];
  categoryShare: { category: string; revenue: number; pct: number }[];
  auditStrip: {
    totalDiscounts: number;
    totalVoidsRefunds: number;
    voidCount: number;
    byCashier: VoidAuditByCashier[];
  };
  verticalIntel: {
    phonesGadgets: {
      serializedUnitsSold: number;
      accessoryAttachRatePct: number;
      topModels: { name: string; sku: string; units: number; revenue: number }[];
      imeiDirectory: {
        imeiOrSerial: string;
        productName: string;
        sku: string;
        receiptNumber: string;
        soldAt: number;
        cashierName: string;
        customerName: string;
        warrantyUntil: string;
      }[];
    };
    pharmacy: {
      rxSalesTotal: number;
      otcSalesTotal: number;
      rxSharePct: number;
      prescriptionsByAttendant: { attendant: string; count: number; revenue: number }[];
      zeroRatedPharmaSales: number;
      standardTaxableSales: number;
      topDispensed: { name: string; sku: string; units: number; revenue: number }[];
    };
    fashionBeauty: {
      posSales: number;
      storefrontSales: number;
      storefrontSharePct: number;
      diasporaGiftOrders: number;
      diasporaGiftVolume: number;
      topCollections: { category: string; revenue: number; units: number }[];
      repeatCustomerRatePct: number;
    };
    supermarketGeneral: {
      fastestSkus: { name: string; sku: string; units: number; revenue: number }[];
      avgBasketItems: number;
      cashPct: number;
      transferPct: number;
      lowStockVelocityAlerts: {
        sku: string;
        name: string;
        stock: number;
        reorderLevel: number;
        unitsSoldInPeriod: number;
      }[];
    };
  };
}

const PHONE_KEYWORDS = ['iphone', 'samsung', 'galaxy', 'phone', 'pixel', 'tecno', 'infinix', 'macbook', 'ipad', 'smartphones'];
const ACCESSORY_KEYWORDS = ['charger', 'case', 'guard', 'powerbank', 'airpods', 'earbud', 'cable', 'accessor', 'adapter', 'oraimo', 'anker'];

export function computeMultiPeriodAnalytics(params: {
  orders: Order[];
  products: Product[];
  preset: AnalyticsTimeframePreset;
  customStart?: string;
  customEnd?: string;
  channelFilter: 'all' | 'mbite_pos' | 'mbite_storefront';
  cashierFilter: string; // 'all' or cashierName
  nowMs?: number;
}): MultiPeriodAnalyticsSnapshot {
  const { orders, products, preset, customStart, customEnd, channelFilter, cashierFilter } = params;
  const nowMs = params.nowMs ?? Date.now();
  const window = resolvePeriodRange(preset, customStart, customEnd, nowMs);
  const prevWindow = getPreviousPeriodRange(window);

  const matchesScope = (o: Order) => {
    if (channelFilter !== 'all' && getOrderChannel(o) !== channelFilter) return false;
    if (cashierFilter !== 'all') {
      const cleanOrderCashier = o.cashierName.replace(/\s*\(Shift.*?\)\s*/gi, '').trim().toLowerCase();
      if (cleanOrderCashier !== cashierFilter.trim().toLowerCase()) return false;
    }
    return true;
  };

  const periodAllOrders = orders.filter(
    (o) => o.createdAt >= window.startMs && o.createdAt <= window.endMs && matchesScope(o)
  );
  const prevAllOrders = orders.filter(
    (o) => o.createdAt >= prevWindow.startMs && o.createdAt <= prevWindow.endMs && matchesScope(o)
  );

  const completed = periodAllOrders.filter((o) => !isOrderVoidedOrRefunded(o));
  const voided = periodAllOrders.filter((o) => isOrderVoidedOrRefunded(o));
  const prevCompleted = prevAllOrders.filter((o) => !isOrderVoidedOrRefunded(o));

  const totalDiscounts = completed.reduce((s, o) => s + getOrderDiscountTotal(o), 0);
  const totalVoidsRefunds = voided.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const netSales = completed.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const grossSales = netSales + totalDiscounts + totalVoidsRefunds;

  const prevNetSales = prevCompleted.reduce((s, o) => s + Number(o.totalAmount || 0), 0);
  const prevDiscounts = prevCompleted.reduce((s, o) => s + getOrderDiscountTotal(o), 0);
  const prevGrossSales = prevNetSales + prevDiscounts;

  const transactions = completed.length;
  const prevTransactions = prevCompleted.length;
  const aov = transactions > 0 ? netSales / transactions : 0;
  const prevAov = prevTransactions > 0 ? prevNetSales / prevTransactions : 0;

  let posUnits = 0;
  let storefrontUnits = 0;
  let totalCogs = 0;
  for (const o of completed) {
    const u = o.items.reduce((s, i) => s + Number(i.quantity || 0), 0);
    if (getOrderChannel(o) === 'mbite_storefront') storefrontUnits += u;
    else posUnits += u;
    const orderCogs =
      o.cogsAmount > 0
        ? o.cogsAmount
        : o.items.reduce((s, i) => s + Number(i.product.costPrice || 0) * i.quantity, 0);
    totalCogs += orderCogs;
  }
  const unitsSold = posUnits + storefrontUnits;
  const prevUnitsSold = prevCompleted.reduce(
    (s, o) => s + o.items.reduce((is, i) => is + Number(i.quantity || 0), 0),
    0
  );

  const grossProfit = netSales - totalCogs;
  const grossMarginPct = netSales > 0 ? (grossProfit / netSales) * 100 : 0;
  const prevCogs = prevCompleted.reduce(
    (s, o) =>
      s +
      (o.cogsAmount > 0
        ? o.cogsAmount
        : o.items.reduce((is, i) => is + Number(i.product.costPrice || 0) * i.quantity, 0)),
    0
  );
  const prevGrossProfit = prevNetSales - prevCogs;

  // Payment Rail Breakdown
  const railBuckets = {
    cash: 0,
    bankTransfer: 0,
    cardPos: 0,
    storefrontEscrow: 0,
    voucher: 0,
  };

  for (const o of completed) {
    const voucherUsed =
      Number(o.giftCardRedeemedAmount || 0) || Number(o.giftCardAmountDeducted || 0);
    if (voucherUsed > 0) railBuckets.voucher += voucherUsed;

    if (o.paymentMethod === 'split' && o.splitLegs && o.splitLegs.length > 0) {
      for (const leg of o.splitLegs) {
        if (leg.method === 'cash') railBuckets.cash += leg.amount;
        else if (
          leg.method === 'bank_transfer' ||
          leg.method === 'squad_transfer' ||
          leg.method === 'nibss_transfer'
        )
          railBuckets.bankTransfer += leg.amount;
        else railBuckets.cardPos += leg.amount;
      }
    } else {
      const rail = classifyPaymentRail(o);
      if (rail === 'cash') railBuckets.cash += o.totalAmount;
      else if (rail === 'bankTransfer') railBuckets.bankTransfer += o.totalAmount;
      else if (rail === 'storefrontEscrow') railBuckets.storefrontEscrow += o.totalAmount;
      else if (rail === 'voucher') railBuckets.voucher += o.totalAmount;
      else railBuckets.cardPos += o.totalAmount;
    }
  }

  const railTotal = Object.values(railBuckets).reduce((s, v) => s + v, 0);
  const paymentRails: PaymentRailSummary[] = [
    {
      id: 'cash',
      label: 'Cash Drawer',
      amount: railBuckets.cash,
      pct: railTotal > 0 ? Number(((railBuckets.cash / railTotal) * 100).toFixed(1)) : 0,
      color: '#09090B',
    },
    {
      id: 'bankTransfer',
      label: 'Bank Transfer (NIBSS)',
      amount: railBuckets.bankTransfer,
      pct: railTotal > 0 ? Number(((railBuckets.bankTransfer / railTotal) * 100).toFixed(1)) : 0,
      color: '#2563EB',
    },
    {
      id: 'cardPos',
      label: 'Card / BYOT POS',
      amount: railBuckets.cardPos,
      pct: railTotal > 0 ? Number(((railBuckets.cardPos / railTotal) * 100).toFixed(1)) : 0,
      color: '#10B981',
    },
    {
      id: 'storefrontEscrow',
      label: 'Storefront Escrow',
      amount: railBuckets.storefrontEscrow,
      pct: railTotal > 0 ? Number(((railBuckets.storefrontEscrow / railTotal) * 100).toFixed(1)) : 0,
      color: '#3F3F46',
    },
    {
      id: 'voucher',
      label: 'Gift Vouchers',
      amount: railBuckets.voucher,
      pct: railTotal > 0 ? Number(((railBuckets.voucher / railTotal) * 100).toFixed(1)) : 0,
      color: '#71717A',
    },
  ];

  const cashPct = paymentRails[0].pct;
  const digitalPct = Number((100 - cashPct).toFixed(1));
  const cashVsDigitalLabel = `${cashPct}% Cash · ${digitalPct}% Digital`;

  // Dynamic Revenue & Units Trend Series
  const trendMap = new Map<string, AnalyticsTrendPoint>();
  const bucketKeys: string[] = [];

  if (window.granularity === 'hourly') {
    for (let h = 8; h <= 22; h++) {
      const label = h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
      bucketKeys.push(label);
      trendMap.set(label, { label, revenue: 0, units: 0, transactions: 0 });
    }
    for (const o of completed) {
      const h = Math.min(22, Math.max(8, new Date(o.createdAt).getHours()));
      const label = h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`;
      const pt = trendMap.get(label)!;
      pt.revenue += o.totalAmount;
      pt.units += o.items.reduce((s, i) => s + i.quantity, 0);
      pt.transactions += 1;
    }
  } else if (window.granularity === 'daily') {
    const daysCount = Math.min(31, Math.max(1, Math.round((window.endMs - window.startMs) / 86_400_000) + 1));
    for (let i = 0; i < daysCount; i++) {
      const d = new Date(window.startMs + i * 86_400_000);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      if (!trendMap.has(label)) {
        bucketKeys.push(label);
        trendMap.set(label, { label, revenue: 0, units: 0, transactions: 0 });
      }
    }
    for (const o of completed) {
      const label = new Date(o.createdAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const pt = trendMap.get(label);
      if (pt) {
        pt.revenue += o.totalAmount;
        pt.units += o.items.reduce((s, i) => s + i.quantity, 0);
        pt.transactions += 1;
      }
    }
  } else if (window.granularity === 'weekly') {
    const weeks = 13;
    const weekSpan = (window.endMs - window.startMs) / weeks;
    for (let i = 0; i < weeks; i++) {
      const label = `W${i + 1}`;
      bucketKeys.push(label);
      trendMap.set(label, { label, revenue: 0, units: 0, transactions: 0 });
    }
    for (const o of completed) {
      const idx = Math.min(weeks - 1, Math.max(0, Math.floor((o.createdAt - window.startMs) / weekSpan)));
      const pt = trendMap.get(`W${idx + 1}`)!;
      pt.revenue += o.totalAmount;
      pt.units += o.items.reduce((s, i) => s + i.quantity, 0);
      pt.transactions += 1;
    }
  } else {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const curMonth = new Date(nowMs).getMonth();
    for (let i = 11; i >= 0; i--) {
      const idx = (curMonth - i + 12) % 12;
      const label = months[idx];
      bucketKeys.push(label);
      trendMap.set(label, { label, revenue: 0, units: 0, transactions: 0 });
    }
    for (const o of completed) {
      const label = months[new Date(o.createdAt).getMonth()];
      const pt = trendMap.get(label);
      if (pt) {
        pt.revenue += o.totalAmount;
        pt.units += o.items.reduce((s, i) => s + i.quantity, 0);
        pt.transactions += 1;
      }
    }
  }

  const trendSeries = bucketKeys.map((k) => {
    const pt = trendMap.get(k)!;
    return { ...pt, revenue: Math.round(pt.revenue) };
  });

  // Peak Hours (8 AM – 10 PM) & Busiest Days Heatmap
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const heatGrid = new Map<string, { revenue: number; count: number }>();
  const hourTotals = new Map<number, number>();
  const dayTotals = new Map<number, number>();
  let maxCellRev = 0;

  for (const o of completed) {
    const dt = new Date(o.createdAt);
    const jsDay = dt.getDay(); // 0=Sun..6=Sat
    const monIdx = jsDay === 0 ? 6 : jsDay - 1;
    const hr = Math.min(22, Math.max(8, dt.getHours()));
    const key = `${monIdx}-${hr}`;
    const cell = heatGrid.get(key) || { revenue: 0, count: 0 };
    cell.revenue += o.totalAmount;
    cell.count += 1;
    heatGrid.set(key, cell);
    if (cell.revenue > maxCellRev) maxCellRev = cell.revenue;
    hourTotals.set(hr, (hourTotals.get(hr) || 0) + o.totalAmount);
    dayTotals.set(monIdx, (dayTotals.get(monIdx) || 0) + o.totalAmount);
  }

  const heatmap: HeatmapCell[] = [];
  for (let d = 0; d < 7; d++) {
    for (let h = 8; h <= 22; h++) {
      const cell = heatGrid.get(`${d}-${h}`) || { revenue: 0, count: 0 };
      heatmap.push({
        dayIndex: d,
        dayLabel: dayLabels[d],
        hour: h,
        revenue: Math.round(cell.revenue),
        count: cell.count,
        intensity: maxCellRev > 0 ? Number((cell.revenue / maxCellRev).toFixed(2)) : 0,
      });
    }
  }

  let peakHour = 14;
  let peakHourRev = -1;
  hourTotals.forEach((rev, hr) => {
    if (rev > peakHourRev) {
      peakHourRev = rev;
      peakHour = hr;
    }
  });
  const peakHourLabel =
    peakHourRev > 0
      ? `${peakHour === 12 ? '12 PM' : peakHour > 12 ? `${peakHour - 12} PM` : `${peakHour} AM`} – ${
          peakHour + 1 === 12 ? '12 PM' : peakHour + 1 > 12 ? `${peakHour - 11} PM` : `${peakHour + 1} AM`
        }`
      : '—';

  let busiestDayIdx = 5;
  let busiestDayRev = -1;
  dayTotals.forEach((rev, idx) => {
    if (rev > busiestDayRev) {
      busiestDayRev = rev;
      busiestDayIdx = idx;
    }
  });
  const busiestDayLabel = busiestDayRev > 0 ? dayLabels[busiestDayIdx] : '—';

  // Product Mix & Category Share
  const skuAgg = new Map<
    string,
    {
      sku: string;
      productName: string;
      category: string;
      unitsSold: number;
      grossRevenue: number;
      cogs: number;
      currentStock: number;
    }
  >();
  const productBySku = new Map<string, Product>();
  products.forEach((p) => productBySku.set(p.sku, p));

  const catTotals = new Map<string, { revenue: number; units: number }>();

  for (const o of completed) {
    for (const item of o.items) {
      const sku = item.product.sku || item.product.id;
      const rev = Number(item.product.sellingPrice || item.product.price || 0) * item.quantity;
      const cogs = Number(item.product.costPrice || 0) * item.quantity;
      const cat = item.product.category || 'General Retail';
      const liveProd = productBySku.get(sku);
      const currStock = liveProd ? liveProd.stock : item.product.stock;

      const cur = skuAgg.get(sku);
      if (cur) {
        cur.unitsSold += item.quantity;
        cur.grossRevenue += rev;
        cur.cogs += cogs;
      } else {
        skuAgg.set(sku, {
          sku,
          productName: item.product.name,
          category: cat,
          unitsSold: item.quantity,
          grossRevenue: rev,
          cogs,
          currentStock: currStock,
        });
      }

      const catEntry = catTotals.get(cat) || { revenue: 0, units: 0 };
      catEntry.revenue += rev;
      catEntry.units += item.quantity;
      catTotals.set(cat, catEntry);
    }
  }

  const allProductRows: ProductMixRow[] = Array.from(skuAgg.values()).map((r) => ({
    sku: r.sku,
    productName: r.productName,
    category: r.category,
    unitsSold: r.unitsSold,
    grossRevenue: Math.round(r.grossRevenue),
    sharePct: netSales > 0 ? Number(((r.grossRevenue / netSales) * 100).toFixed(1)) : 0,
    currentStock: r.currentStock,
    grossMarginPct:
      r.grossRevenue > 0 ? Number((((r.grossRevenue - r.cogs) / r.grossRevenue) * 100).toFixed(1)) : 0,
  }));

  const topSellers = [...allProductRows].sort((a, b) => b.grossRevenue - a.grossRevenue).slice(0, 10);

  // Slow movers include catalog products with 0 or lowest units sold
  const slowMoverCandidates: ProductMixRow[] = products.map((p) => {
    const sold = skuAgg.get(p.sku);
    const rev = sold ? sold.grossRevenue : 0;
    const cogs = sold ? sold.cogs : 0;
    return {
      sku: p.sku,
      productName: p.name,
      category: p.category || 'General Retail',
      unitsSold: sold ? sold.unitsSold : 0,
      grossRevenue: Math.round(rev),
      sharePct: netSales > 0 ? Number(((rev / netSales) * 100).toFixed(1)) : 0,
      currentStock: p.stock,
      grossMarginPct:
        rev > 0
          ? Number((((rev - cogs) / rev) * 100).toFixed(1))
          : p.sellingPrice > 0
          ? Number((((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100).toFixed(1))
          : 0,
    };
  });
  const slowMovers = slowMoverCandidates
    .sort((a, b) => a.unitsSold - b.unitsSold || b.currentStock - a.currentStock)
    .slice(0, 8);

  const totalCatRev = Array.from(catTotals.values()).reduce((s, c) => s + c.revenue, 0);
  const categoryShare = Array.from(catTotals.entries())
    .map(([category, v]) => ({
      category,
      revenue: Math.round(v.revenue),
      pct: totalCatRev > 0 ? Number(((v.revenue / totalCatRev) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Discounts, Voids & Refunds Audit Strip by Cashier
  const auditMap = new Map<string, VoidAuditByCashier>();
  for (const o of periodAllOrders) {
    const cName = o.cashierName.replace(/\s*\(Shift.*?\)\s*/gi, '').trim() || 'Storefront';
    const cur = auditMap.get(cName) || {
      cashierName: cName,
      discountsValue: 0,
      voidsValue: 0,
      voidsCount: 0,
      totalLeakage: 0,
    };
    if (isOrderVoidedOrRefunded(o)) {
      cur.voidsValue += o.totalAmount;
      cur.voidsCount += 1;
    } else {
      cur.discountsValue += getOrderDiscountTotal(o);
    }
    cur.totalLeakage = cur.discountsValue + cur.voidsValue;
    auditMap.set(cName, cur);
  }
  const auditByCashier = Array.from(auditMap.values())
    .filter((a) => a.totalLeakage > 0 || a.voidsCount > 0)
    .sort((a, b) => b.totalLeakage - a.totalLeakage);

  // === ADAPTIVE VERTICAL INTELLIGENCE ===
  // 1. Phones & Gadgets
  let serializedUnitsSold = 0;
  let phoneOrdersCount = 0;
  let phoneOrdersWithAccessory = 0;
  const phoneModelsMap = new Map<string, { name: string; sku: string; units: number; revenue: number }>();
  const imeiDirectory: MultiPeriodAnalyticsSnapshot['verticalIntel']['phonesGadgets']['imeiDirectory'] = [];

  for (const o of completed) {
    let hasPhone = false;
    let hasAccessory = false;
    for (const item of o.items) {
      const lower = `${item.product.name} ${item.product.category}`.toLowerCase();
      const isPhone = PHONE_KEYWORDS.some((k) => lower.includes(k));
      const isAcc = ACCESSORY_KEYWORDS.some((k) => lower.includes(k));
      if (isPhone) hasPhone = true;
      if (isAcc) hasAccessory = true;

      const serials = formatDeviceSerialLines(item);
      if (serials.length > 0) {
        serializedUnitsSold += serials.length;
        for (const s of serials) {
          const warrantyDate = new Date(o.createdAt + 365 * 86_400_000).toISOString().slice(0, 10);
          imeiDirectory.push({
            imeiOrSerial: s,
            productName: item.product.name,
            sku: item.product.sku,
            receiptNumber: o.receiptNumber,
            soldAt: o.createdAt,
            cashierName: o.cashierName,
            customerName: o.customerName || 'Walk-in Buyer',
            warrantyUntil: warrantyDate,
          });
        }
      }

      if (isPhone || item.product.requiresSerialTracking) {
        const cur = phoneModelsMap.get(item.product.sku) || {
          name: item.product.name,
          sku: item.product.sku,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity;
        cur.revenue += item.product.sellingPrice * item.quantity;
        phoneModelsMap.set(item.product.sku, cur);
      }
    }
    if (hasPhone) {
      phoneOrdersCount += 1;
      if (hasAccessory) phoneOrdersWithAccessory += 1;
    }
  }
  const accessoryAttachRatePct =
    phoneOrdersCount > 0 ? Number(((phoneOrdersWithAccessory / phoneOrdersCount) * 100).toFixed(1)) : 0;

  // 2. Pharmacy
  let rxSalesTotal = 0;
  let otcSalesTotal = 0;
  let zeroRatedPharmaSales = 0;
  let standardTaxableSales = 0;
  const rxAttendantMap = new Map<string, { attendant: string; count: number; revenue: number }>();
  const dispensedMap = new Map<string, { name: string; sku: string; units: number; revenue: number }>();

  for (const o of completed) {
    if (o.prescription) {
      rxSalesTotal += o.totalAmount;
      const att = o.prescription.dispensingPharmacist || o.cashierName;
      const cur = rxAttendantMap.get(att) || { attendant: att, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += o.totalAmount;
      rxAttendantMap.set(att, cur);
    } else {
      otcSalesTotal += o.totalAmount;
    }

    for (const item of o.items) {
      const lineRev = item.product.sellingPrice * item.quantity;
      const lowerCat = `${item.product.category} ${item.product.name}`.toLowerCase();
      const isPharma =
        item.product.businessType === 'pharmacy' ||
        lowerCat.includes('pharma') ||
        lowerCat.includes('antibiotic') ||
        lowerCat.includes('antimalarial') ||
        lowerCat.includes('tablet') ||
        lowerCat.includes('paracetamol') ||
        lowerCat.includes('vitamin');

      if (item.product.vatCategory === 'zero_rated' || item.product.vatCategory === 'exempt' || isPharma) {
        zeroRatedPharmaSales += lineRev;
      } else {
        standardTaxableSales += lineRev;
      }

      if (isPharma || o.prescription) {
        const cur = dispensedMap.get(item.product.sku) || {
          name: item.product.name,
          sku: item.product.sku,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity;
        cur.revenue += lineRev;
        dispensedMap.set(item.product.sku, cur);
      }
    }
  }
  const rxDenominator = rxSalesTotal + otcSalesTotal;
  const rxSharePct = rxDenominator > 0 ? Number(((rxSalesTotal / rxDenominator) * 100).toFixed(1)) : 0;

  // 3. Fashion, Beauty & Social Commerce
  let posSalesTotal = 0;
  let storefrontSalesTotal = 0;
  let diasporaGiftOrders = 0;
  let diasporaGiftVolume = 0;
  const customerOrderCounts = new Map<string, number>();

  for (const o of completed) {
    if (getOrderChannel(o) === 'mbite_storefront') storefrontSalesTotal += o.totalAmount;
    else posSalesTotal += o.totalAmount;

    if (o.isDiasporaGift) {
      diasporaGiftOrders += 1;
      diasporaGiftVolume += o.totalAmount;
    }
    const custKey = (o.customerPhone || o.customerName || '').trim().toLowerCase();
    if (custKey && custKey !== 'walk-in' && custKey !== 'walk-in customer') {
      customerOrderCounts.set(custKey, (customerOrderCounts.get(custKey) || 0) + 1);
    }
  }
  const namedCustomers = customerOrderCounts.size;
  const repeatCustomers = Array.from(customerOrderCounts.values()).filter((c) => c >= 2).length;
  const repeatCustomerRatePct =
    namedCustomers > 0 ? Number(((repeatCustomers / namedCustomers) * 100).toFixed(1)) : 0;

  const topCollections = Array.from(catTotals.entries())
    .map(([category, v]) => ({ category, revenue: Math.round(v.revenue), units: v.units }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // 4. Supermarket & General Retail
  const fastestSkus = [...allProductRows]
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 5)
    .map((r) => ({ name: r.productName, sku: r.sku, units: r.unitsSold, revenue: r.grossRevenue }));
  const avgBasketItems = transactions > 0 ? Number((unitsSold / transactions).toFixed(1)) : 0;
  const lowStockVelocityAlerts = products
    .filter((p) => p.stock <= Math.max(5, p.reorderLevel || 8))
    .map((p) => ({
      sku: p.sku,
      name: p.name,
      stock: p.stock,
      reorderLevel: p.reorderLevel || 8,
      unitsSoldInPeriod: skuAgg.get(p.sku)?.unitsSold || 0,
    }))
    .sort((a, b) => b.unitsSoldInPeriod - a.unitsSoldInPeriod || a.stock - b.stock)
    .slice(0, 5);

  return {
    window,
    kpis: {
      grossSales: Math.round(grossSales),
      netSales: Math.round(netSales),
      grossSalesDeltaPct: computePercentDelta(grossSales, prevGrossSales),
      transactions,
      transactionsDeltaPct: computePercentDelta(transactions, prevTransactions),
      aov: Math.round(aov),
      aovDeltaPct: computePercentDelta(aov, prevAov),
      unitsSold,
      posUnits,
      storefrontUnits,
      unitsDeltaPct: computePercentDelta(unitsSold, prevUnitsSold),
      grossProfit: Math.round(grossProfit),
      grossMarginPct: Number(grossMarginPct.toFixed(1)),
      grossProfitDeltaPct: computePercentDelta(grossProfit, prevGrossProfit),
      cashVsDigitalLabel,
    },
    trendSeries,
    paymentRails,
    heatmap,
    peakHourLabel,
    busiestDayLabel,
    topSellers,
    slowMovers,
    categoryShare,
    auditStrip: {
      totalDiscounts: Math.round(totalDiscounts),
      totalVoidsRefunds: Math.round(totalVoidsRefunds),
      voidCount: voided.length,
      byCashier: auditByCashier,
    },
    verticalIntel: {
      phonesGadgets: {
        serializedUnitsSold,
        accessoryAttachRatePct,
        topModels: Array.from(phoneModelsMap.values())
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 5),
        imeiDirectory,
      },
      pharmacy: {
        rxSalesTotal: Math.round(rxSalesTotal),
        otcSalesTotal: Math.round(otcSalesTotal),
        rxSharePct,
        prescriptionsByAttendant: Array.from(rxAttendantMap.values()).sort(
          (a, b) => b.count - a.count
        ),
        zeroRatedPharmaSales: Math.round(zeroRatedPharmaSales),
        standardTaxableSales: Math.round(standardTaxableSales),
        topDispensed: Array.from(dispensedMap.values())
          .sort((a, b) => b.units - a.units)
          .slice(0, 5),
      },
      fashionBeauty: {
        posSales: Math.round(posSalesTotal),
        storefrontSales: Math.round(storefrontSalesTotal),
        storefrontSharePct:
          posSalesTotal + storefrontSalesTotal > 0
            ? Number(((storefrontSalesTotal / (posSalesTotal + storefrontSalesTotal)) * 100).toFixed(1))
            : 0,
        diasporaGiftOrders,
        diasporaGiftVolume: Math.round(diasporaGiftVolume),
        topCollections,
        repeatCustomerRatePct,
      },
      supermarketGeneral: {
        fastestSkus,
        avgBasketItems,
        cashPct: paymentRails[0].pct,
        transferPct: paymentRails[1].pct,
        lowStockVelocityAlerts,
      },
    },
  };
}

/**
 * Generates deterministic multi-cashier historical shifts & multi-period orders (Today -> 90D -> 12M)
 * so every timeframe tab & vertical panel has rich, live, mathematically reconciled data immediately.
 */
export function buildSeedShiftsAndOrders(products: Product[], nowMs: number = Date.now()): {
  seedShifts: CashierShift[];
  seedOrders: Order[];
} {
  const DAY = 86_400_000;
  const HOUR = 3_600_000;

  const findProd = (skuPart: string, fallbackIdx: number): Product =>
    products.find((p) => p.sku.toLowerCase().includes(skuPart.toLowerCase())) ||
    products[fallbackIdx % Math.max(1, products.length)] ||
    {
      id: `seed-prod-${fallbackIdx}`,
      sku: `SKU-SEED-${fallbackIdx}`,
      barcode: `61500000000${fallbackIdx}`,
      name: 'Standard Retail Pack',
      category: 'Provisions',
      costPrice: 3000,
      sellingPrice: 4500,
      price: 4500,
      stock: 40,
      reorderLevel: 8,
      unit: 'pack',
      expiryDate: '2027-12-31',
    };

  const pIndomie = findProd('IND-SP-40', 0);
  const pPeak = findProd('PEAK-RF-400', 1);
  const pOil = findProd('POW-OIL-3L', 2);
  const pAugmentin = findProd('PHM-AUG-625', 13);
  const pLonart = findProd('PHM-LON-DS', 14);
  const pIphone = findProd('GAD-IP16PM-256', 21);
  const pSamsung = findProd('GAD-S24U-256', 20);
  const pPowerbank = findProd('GAD-ORM-27K', 23);
  const pAirpods = findProd('GAD-AIRP-P2', 22);
  const pAdire = findProd('BTQ-ADIRE-L', 17);
  const pOud = findProd('BTQ-OUD-100', 19);

  // Shifts
  const shiftTodayOpen: CashierShift = {
    id: 'shf-2026-014',
    shiftCode: 'SHF-2026-014',
    cashierId: 'stf-1',
    cashierName: 'Blessing Okon',
    registerName: 'Ikeja Till #01 · Moniepoint',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    openedAt: nowMs - 3.5 * HOUR,
    status: 'open',
    openingFloat: 15000,
    expectedCashTotal: 15000,
    totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
    grossSales: 0,
    discountsTotal: 0,
    refundsVoidsTotal: 0,
    taxCollected: 0,
    transactionCount: 0,
    unitsSoldCount: 0,
  };

  const shiftYesterday: CashierShift = {
    id: 'shf-2026-013',
    shiftCode: 'SHF-2026-013',
    cashierId: 'stf-tunde',
    cashierName: 'Tunde A.',
    registerName: 'Ikeja Till #02 · OPay',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    openedAt: nowMs - 1 * DAY - 6 * HOUR,
    closedAt: nowMs - 1 * DAY + 2 * HOUR,
    status: 'closed_z_locked',
    openingFloat: 20000,
    declaredCashCount: 0, // filled after recompute below
    expectedCashTotal: 20000,
    cashVariance: 0,
    totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
    grossSales: 0,
    discountsTotal: 0,
    refundsVoidsTotal: 0,
    taxCollected: 0,
    transactionCount: 0,
    unitsSoldCount: 0,
    zReportNumber: 13,
    closedBy: 'Chief Emeka Okafor',
    closingNotes: 'Balanced Z-Report sign-off. Zero drawer variance.',
  };

  const shiftWeekAgo: CashierShift = {
    id: 'shf-2026-012',
    shiftCode: 'SHF-2026-012',
    cashierId: 'stf-chidinma',
    cashierName: 'Chidinma O.',
    registerName: 'Gadgets Counter #01',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    openedAt: nowMs - 5 * DAY - 5 * HOUR,
    closedAt: nowMs - 5 * DAY + 3 * HOUR,
    status: 'closed_z_locked',
    openingFloat: 25000,
    declaredCashCount: 0,
    expectedCashTotal: 25000,
    cashVariance: -1500,
    totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
    grossSales: 0,
    discountsTotal: 0,
    refundsVoidsTotal: 0,
    taxCollected: 0,
    transactionCount: 0,
    unitsSoldCount: 0,
    zReportNumber: 12,
    closedBy: 'Chief Emeka Okafor',
    closingNotes: 'Minor ₦1,500 rush-hour change discrepancy logged.',
  };

  const shiftMonthAgo: CashierShift = {
    id: 'shf-2026-011',
    shiftCode: 'SHF-2026-011',
    cashierId: 'stf-ibrahim',
    cashierName: 'Ibrahim K.',
    registerName: 'Pharmacy & Wholesale Desk',
    branchId: 'alaba',
    branchName: 'Alaba Wholesale Depot',
    openedAt: nowMs - 22 * DAY - 4 * HOUR,
    closedAt: nowMs - 22 * DAY + 4 * HOUR,
    status: 'closed_z_locked',
    openingFloat: 15000,
    declaredCashCount: 0,
    expectedCashTotal: 15000,
    cashVariance: 500,
    totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
    grossSales: 0,
    discountsTotal: 0,
    refundsVoidsTotal: 0,
    taxCollected: 0,
    transactionCount: 0,
    unitsSoldCount: 0,
    zReportNumber: 11,
    closedBy: 'Chief Emeka Okafor',
    closingNotes: '₦500 overage sealed in cash vault envelope.',
  };

  const makeOrder = (cfg: {
    id: string;
    receiptNumber: string;
    shiftId?: string;
    cashierId: string;
    cashierName: string;
    channel: 'mbite_pos' | 'mbite_storefront';
    createdAt: number;
    paymentMethod: Order['paymentMethod'];
    items: Order['items'];
    discountTotal?: number;
    status?: Order['status'];
    refundStatus?: Order['refundStatus'];
    voidReason?: string;
    voidedBy?: string;
    customerName?: string;
    customerPhone?: string;
    prescription?: Order['prescription'];
    isDiasporaGift?: boolean;
    giftCardRedeemedAmount?: number;
  }): Order => {
    const rawSubtotal = cfg.items.reduce(
      (s, i) => s + Number(i.product.sellingPrice || i.product.price || 0) * i.quantity,
      0
    );
    const discount = cfg.discountTotal || 0;
    const subtotal = Math.max(0, rawSubtotal - discount);
    const vatAmount = Math.round(subtotal * 0.075);
    const totalAmount = subtotal + vatAmount;
    const cogsAmount = cfg.items.reduce(
      (s, i) => s + Number(i.product.costPrice || 0) * i.quantity,
      0
    );
    const posFee = calculatePOSFee(cfg.paymentMethod, totalAmount);
    return {
      id: cfg.id,
      receiptNumber: cfg.receiptNumber,
      items: cfg.items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied: true,
      paymentMethod: cfg.paymentMethod,
      status: cfg.status || 'paid',
      refundStatus: cfg.refundStatus || (cfg.status === 'voided' ? 'voided' : 'completed'),
      voidReason: cfg.voidReason,
      voidedBy: cfg.voidedBy,
      createdAt: cfg.createdAt,
      cashierId: cfg.cashierId,
      cashierName: cfg.cashierName,
      shiftId: cfg.shiftId,
      channel: cfg.channel,
      terminalId: cfg.channel === 'mbite_storefront' ? 'WEB-STOREFRONT' : 'TERM-IKJ-01',
      posFee,
      netSettlement: totalAmount - posFee,
      cogsAmount,
      grossProfit: totalAmount - cogsAmount - posFee,
      discountTotal: discount,
      customerName: cfg.customerName || 'Walk-in Customer',
      customerPhone: cfg.customerPhone,
      prescription: cfg.prescription,
      isDiasporaGift: cfg.isDiasporaGift,
      giftCardRedeemedAmount: cfg.giftCardRedeemedAmount,
      currency: 'NGN',
    };
  };

  const seedOrders: Order[] = [
    // Today — Open Shift (Blessing Okon)
    makeOrder({
      id: 'ord-hist-01',
      receiptNumber: 'MBT-2601',
      shiftId: shiftTodayOpen.id,
      cashierId: 'stf-1',
      cashierName: 'Blessing Okon',
      channel: 'mbite_pos',
      createdAt: nowMs - 2.6 * HOUR,
      paymentMethod: 'cash',
      items: [
        { product: pIndomie, quantity: 2 },
        { product: pPeak, quantity: 3 },
      ],
      customerName: 'Nnamdi Udensi',
      customerPhone: '+2348031122334',
    }),
    makeOrder({
      id: 'ord-hist-02',
      receiptNumber: 'MBT-2602',
      shiftId: shiftTodayOpen.id,
      cashierId: 'stf-1',
      cashierName: 'Blessing Okon',
      channel: 'mbite_pos',
      createdAt: nowMs - 1.8 * HOUR,
      paymentMethod: 'bank_transfer',
      items: [
        {
          product: pIphone,
          quantity: 1,
          serialOrImeiNumber: '358920104829101',
          selectedDeviceUnits: [{ imei: '358920104829101', serialNumber: 'F2LZN981A1' }],
        },
        { product: pPowerbank, quantity: 1 },
      ],
      discountTotal: 15000,
      customerName: 'Kemi Adeola',
      customerPhone: '+2348094411223',
    }),
    makeOrder({
      id: 'ord-hist-03',
      receiptNumber: 'MBT-2603',
      shiftId: shiftTodayOpen.id,
      cashierId: 'stf-1',
      cashierName: 'Blessing Okon',
      channel: 'mbite_pos',
      createdAt: nowMs - 0.9 * HOUR,
      paymentMethod: 'moniepoint_pos',
      items: [
        { product: pAugmentin, quantity: 2 },
        { product: pLonart, quantity: 2 },
      ],
      customerName: 'Zainab Bello',
      customerPhone: '+2348027766554',
      prescription: {
        patientName: 'Zainab Bello',
        rxReference: 'RX-2026-0812',
        prescribingDoctor: 'Dr. Chioma Adebayo',
        dispensingPharmacist: 'Pharm. Blessing Okon',
        dosageInstructions: '1 tablet twice daily after food for 7 days',
      },
    }),
    // Today — Storefront Escrow Order (Diaspora Gift)
    makeOrder({
      id: 'ord-hist-04',
      receiptNumber: 'WEB-9041',
      cashierId: 'web-storefront',
      cashierName: 'Mbite Storefront',
      channel: 'mbite_storefront',
      createdAt: nowMs - 1.4 * HOUR,
      paymentMethod: 'bank_transfer',
      items: [
        { product: pAdire, quantity: 2 },
        { product: pOud, quantity: 1 },
      ],
      customerName: 'Toluwanimi Bankole (UK Gift)',
      customerPhone: '+447911223344',
      isDiasporaGift: true,
    }),

    // Yesterday — Tunde A. (Closed Z-013)
    makeOrder({
      id: 'ord-hist-05',
      receiptNumber: 'MBT-2591',
      shiftId: shiftYesterday.id,
      cashierId: 'stf-tunde',
      cashierName: 'Tunde A.',
      channel: 'mbite_pos',
      createdAt: nowMs - 1 * DAY - 4 * HOUR,
      paymentMethod: 'cash',
      items: [
        { product: pOil, quantity: 3 },
        { product: pIndomie, quantity: 2 },
      ],
      customerName: 'Nnamdi Udensi',
      customerPhone: '+2348031122334',
    }),
    makeOrder({
      id: 'ord-hist-06',
      receiptNumber: 'MBT-2592',
      shiftId: shiftYesterday.id,
      cashierId: 'stf-tunde',
      cashierName: 'Tunde A.',
      channel: 'mbite_pos',
      createdAt: nowMs - 1 * DAY - 1.5 * HOUR,
      paymentMethod: 'opay_pos',
      items: [
        {
          product: pSamsung,
          quantity: 1,
          serialOrImeiNumber: '354829109912304',
          selectedDeviceUnits: [{ imei: '354829109912304', serialNumber: 'R5CX4019K2' }],
        },
        { product: pAirpods, quantity: 1 },
      ],
      customerName: 'Femi Otedola Jr.',
      customerPhone: '+2348038881122',
    }),
    makeOrder({
      id: 'ord-hist-07',
      receiptNumber: 'MBT-2593',
      shiftId: shiftYesterday.id,
      cashierId: 'stf-tunde',
      cashierName: 'Tunde A.',
      channel: 'mbite_pos',
      createdAt: nowMs - 1 * DAY - 0.5 * HOUR,
      paymentMethod: 'cash',
      items: [{ product: pPeak, quantity: 4 }],
      status: 'voided',
      refundStatus: 'voided',
      voidReason: 'Duplicate barcode scan at checkout',
      voidedBy: 'Chief Emeka Okafor',
      customerName: 'Walk-in Customer',
    }),

    // 5 Days Ago — Chidinma O. (Closed Z-012)
    makeOrder({
      id: 'ord-hist-08',
      receiptNumber: 'MBT-2540',
      shiftId: shiftWeekAgo.id,
      cashierId: 'stf-chidinma',
      cashierName: 'Chidinma O.',
      channel: 'mbite_pos',
      createdAt: nowMs - 5 * DAY - 3 * HOUR,
      paymentMethod: 'cash',
      items: [
        { product: pAdire, quantity: 1 },
        { product: pOud, quantity: 2 },
      ],
      discountTotal: 5000,
      customerName: 'Kemi Adeola',
      customerPhone: '+2348094411223',
    }),
    makeOrder({
      id: 'ord-hist-09',
      receiptNumber: 'MBT-2541',
      shiftId: shiftWeekAgo.id,
      cashierId: 'stf-chidinma',
      cashierName: 'Chidinma O.',
      channel: 'mbite_pos',
      createdAt: nowMs - 5 * DAY - 1 * HOUR,
      paymentMethod: 'bank_transfer',
      items: [
        {
          product: pIphone,
          quantity: 1,
          serialOrImeiNumber: '358920104829209',
          selectedDeviceUnits: [{ imei: '358920104829209', serialNumber: 'F2LZN981B9' }],
        },
      ],
      customerName: 'Seyi Makinde',
      customerPhone: '+2348051234567',
    }),
    makeOrder({
      id: 'ord-hist-10',
      receiptNumber: 'MBT-2542',
      shiftId: shiftWeekAgo.id,
      cashierId: 'stf-chidinma',
      cashierName: 'Chidinma O.',
      channel: 'mbite_pos',
      createdAt: nowMs - 5 * DAY,
      paymentMethod: 'moniepoint_pos',
      items: [{ product: pPowerbank, quantity: 6 }],
      status: 'voided',
      refundStatus: 'refunded',
      voidReason: 'Customer switched to 65W charger model',
      voidedBy: 'Chief Emeka Okafor',
      customerName: 'Walk-in Customer',
    }),

    // 22 Days Ago — Ibrahim K. (Closed Z-011)
    makeOrder({
      id: 'ord-hist-11',
      receiptNumber: 'MBT-2410',
      shiftId: shiftMonthAgo.id,
      cashierId: 'stf-ibrahim',
      cashierName: 'Ibrahim K.',
      channel: 'mbite_pos',
      createdAt: nowMs - 22 * DAY - 2 * HOUR,
      paymentMethod: 'cash',
      items: [
        { product: pAugmentin, quantity: 3 },
        { product: pLonart, quantity: 5 },
      ],
      customerName: 'Alhaji Musa Danjuma',
      customerPhone: '+2348035551100',
      prescription: {
        patientName: 'Musa Danjuma',
        rxReference: 'RX-2026-0611',
        prescribingDoctor: 'Dr. Tunde Adeyemi',
        dispensingPharmacist: 'Pharm. Ibrahim K.',
        dosageInstructions: '1 tab BD for 5 days; complete antimalarial course',
      },
    }),
    makeOrder({
      id: 'ord-hist-12',
      receiptNumber: 'WEB-8820',
      cashierId: 'web-storefront',
      cashierName: 'Mbite Storefront',
      channel: 'mbite_storefront',
      createdAt: nowMs - 16 * DAY,
      paymentMethod: 'bank_transfer',
      items: [
        { product: pOud, quantity: 3 },
        { product: pAdire, quantity: 1 },
      ],
      customerName: 'Chisom Nwosu (US Gift)',
      customerPhone: '+14045550199',
      isDiasporaGift: true,
    }),

    // 55 & 110 Days Ago — Quarter & Year longitudinal points
    makeOrder({
      id: 'ord-hist-13',
      receiptNumber: 'MBT-2190',
      cashierId: 'stf-tunde',
      cashierName: 'Tunde A.',
      channel: 'mbite_pos',
      createdAt: nowMs - 55 * DAY,
      paymentMethod: 'moniepoint_pos',
      items: [
        { product: pIndomie, quantity: 12 },
        { product: pOil, quantity: 8 },
        { product: pPeak, quantity: 10 },
      ],
      customerName: 'Nnamdi Udensi',
      customerPhone: '+2348031122334',
    }),
    makeOrder({
      id: 'ord-hist-14',
      receiptNumber: 'WEB-8410',
      cashierId: 'web-storefront',
      cashierName: 'Mbite Storefront',
      channel: 'mbite_storefront',
      createdAt: nowMs - 115 * DAY,
      paymentMethod: 'bank_transfer',
      items: [
        {
          product: pSamsung,
          quantity: 1,
          serialOrImeiNumber: '354829109900112',
          selectedDeviceUnits: [{ imei: '354829109900112', serialNumber: 'R5CX4000Z8' }],
        },
        { product: pPowerbank, quantity: 2 },
      ],
      customerName: 'Kemi Adeola',
      customerPhone: '+2348094411223',
      isDiasporaGift: true,
    }),
  ];

  // Recompute exact shift totals from seedOrders and lock historical declaredCashCounts cleanly
  const recomputedOpen = recomputeShiftMetrics(shiftTodayOpen, seedOrders);

  const recomputedYesterday = recomputeShiftMetrics(shiftYesterday, seedOrders);
  recomputedYesterday.declaredCashCount = recomputedYesterday.expectedCashTotal;
  recomputedYesterday.cashVariance = 0;

  const recomputedWeekAgo = recomputeShiftMetrics(shiftWeekAgo, seedOrders);
  recomputedWeekAgo.declaredCashCount = Math.max(0, recomputedWeekAgo.expectedCashTotal - 1500);
  recomputedWeekAgo.cashVariance = -1500;

  const recomputedMonthAgo = recomputeShiftMetrics(shiftMonthAgo, seedOrders);
  recomputedMonthAgo.declaredCashCount = recomputedMonthAgo.expectedCashTotal + 500;
  recomputedMonthAgo.cashVariance = 500;

  return {
    seedShifts: [recomputedOpen, recomputedYesterday, recomputedWeekAgo, recomputedMonthAgo],
    seedOrders,
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportShiftItemsCsv(shift: CashierShift, items: ShiftItemSoldRow[]): string {
  const headers = ['Shift Code', 'Cashier', 'SKU', 'Product Name', 'Category', 'Qty Sold', 'Unit Price', 'Total Revenue', 'IMEI / Serials', 'Rx Refs'];
  const rows = items.map((i) => [
    shift.shiftCode,
    shift.cashierName,
    i.sku,
    i.productName,
    i.category,
    i.qtySold,
    i.unitPrice,
    i.totalRevenue,
    i.imeiSerials.join(' ; '),
    i.rxRefs.join(' ; '),
  ]);
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))].join('\n');
  triggerCsvDownload(`MbiteOS_${shift.shiftCode}_Items_Sold.csv`, csv);
  return csv;
}

export function exportShiftZReportPdf(params: {
  storeName: string;
  shift: CashierShift;
  items: ShiftItemSoldRow[];
  currencySymbol?: string;
}): jsPDF {
  const { storeName, shift, items, currencySymbol = 'NGN ' } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fmt = (n: number) => `${currencySymbol}${Math.round(n).toLocaleString()}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${storeName} — ${shift.status === 'open' ? 'LIVE X-REPORT' : `Z-REPORT #${shift.zReportNumber ?? 'LOCKED'}`}`, 40, 48);

  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.text(`SHIFT CODE: ${shift.shiftCode}   |   CASHIER: ${shift.cashierName}   |   REGISTER: ${shift.registerName}`, 40, 66);
  doc.text(
    `OPENED: ${new Date(shift.openedAt).toLocaleString()}   |   CLOSED: ${
      shift.closedAt ? new Date(shift.closedAt).toLocaleString() : 'OPEN (LIVE)'
    }`,
    40,
    80
  );
  const bankLine = shift.assignedBankLabel
    ? `${shift.assignedBankLabel}${shift.assignedBankAccountNumber ? ` (${shift.assignedBankAccountNumber})` : ''}`
    : 'Default Store Bank Account';
  const posLine = shift.assignedPosTerminalLabel
    ? `${shift.assignedPosTerminalLabel}${shift.assignedPosTerminalCode ? ` [ID: ${shift.assignedPosTerminalCode}]` : ''}`
    : 'Cash & Transfer Only';
  doc.text(`BANK ACCOUNT: ${bankLine}   |   POS MACHINE: ${posLine}`, 40, 94);

  autoTable(doc, {
    startY: 108,
    head: [['Financial Metric', 'Amount']],
    body: [
      ['Opening Cash Float', fmt(shift.openingFloat)],
      ['Cash Sales', fmt(shift.totalsByPayment.cash)],
      ['Bank Transfer (NIBSS)', fmt(shift.totalsByPayment.bankTransfer)],
      ['Card / BYOT POS', fmt(shift.totalsByPayment.cardPos)],
      ['Gift Vouchers Redeemed', fmt(shift.totalsByPayment.voucher)],
      ['Discounts Granted', fmt(shift.discountsTotal)],
      ['Voids / Refunds', fmt(shift.refundsVoidsTotal)],
      ['Tax Collected (VAT)', fmt(shift.taxCollected)],
      ['Gross Sales', fmt(shift.grossSales)],
      ['Expected Cash in Drawer', fmt(shift.expectedCashTotal)],
      ['Declared Cash Counted', shift.declaredCashCount !== undefined ? fmt(shift.declaredCashCount) : 'PENDING CLOSE'],
      [
        'Over / Short Variance',
        shift.cashVariance !== undefined
          ? `${shift.cashVariance === 0 ? 'BALANCED ' : shift.cashVariance > 0 ? '+OVER ' : '-SHORT '}${fmt(Math.abs(shift.cashVariance))}`
          : 'OPEN SHIFT',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    styles: { font: 'courier', fontSize: 9 },
  });

  const nextY = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 22 : 340;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Exact Items & Goods Sold (${items.length} SKUs · ${shift.unitsSoldCount} Units)`, 40, nextY);

  autoTable(doc, {
    startY: nextY + 10,
    head: [['SKU', 'Product Name', 'Category', 'Qty', 'Unit Price', 'Revenue']],
    body: items.map((i) => [
      i.sku,
      i.productName,
      i.category,
      String(i.qtySold),
      fmt(i.unitPrice),
      fmt(i.totalRevenue),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    styles: { font: 'courier', fontSize: 8 },
  });

  if (typeof window !== 'undefined') {
    doc.save(`MbiteOS_${shift.shiftCode}_${shift.status === 'open' ? 'XReport' : 'ZReport'}.pdf`);
  }
  return doc;
}

export function exportAnalyticsBundleCsv(params: {
  snapshot: MultiPeriodAnalyticsSnapshot;
  shifts: CashierShift[];
  includeMargins: boolean;
}): string {
  const { snapshot, shifts, includeMargins } = params;
  const lines: string[] = [];
  lines.push('SECTION,METRIC,VALUE');
  lines.push(`SUMMARY,Period,${escapeCsvCell(snapshot.window.label)}`);
  lines.push(`SUMMARY,Gross Sales,${snapshot.kpis.grossSales}`);
  lines.push(`SUMMARY,Net Sales,${snapshot.kpis.netSales}`);
  lines.push(`SUMMARY,Transactions,${snapshot.kpis.transactions}`);
  lines.push(`SUMMARY,Average Order Value,${snapshot.kpis.aov}`);
  lines.push(`SUMMARY,Total Units Sold,${snapshot.kpis.unitsSold}`);
  if (includeMargins) {
    lines.push(`SUMMARY,Gross Profit,${snapshot.kpis.grossProfit}`);
    lines.push(`SUMMARY,Gross Margin %,${snapshot.kpis.grossMarginPct}`);
  }
  lines.push('');
  lines.push('CASHIER SHIFTS,Shift Code,Cashier,Status,Transactions,Units,Gross Sales,Expected Cash,Declared Cash,Variance');
  for (const s of shifts) {
    lines.push(
      [
        'SHIFT',
        s.shiftCode,
        s.cashierName,
        s.status,
        s.transactionCount,
        s.unitsSoldCount,
        s.grossSales,
        s.expectedCashTotal,
        s.declaredCashCount ?? '',
        s.cashVariance ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  lines.push('');
  lines.push('ITEMIZED GOODS SOLD,SKU,Product Name,Category,Units Sold,Revenue,% Share,Current Stock' + (includeMargins ? ',Margin %' : ''));
  for (const p of snapshot.topSellers) {
    const row = [
      'ITEM',
      p.sku,
      p.productName,
      p.category,
      p.unitsSold,
      p.grossRevenue,
      p.sharePct,
      p.currentStock,
    ];
    if (includeMargins) row.push(p.grossMarginPct);
    lines.push(row.map(escapeCsvCell).join(','));
  }

  const csv = lines.join('\n');
  triggerCsvDownload(`MbiteOS_Analytics_${snapshot.window.label.replace(/[^a-zA-Z0-9]+/g, '_')}.csv`, csv);
  return csv;
}

export function exportAnalyticsExecutivePdf(params: {
  storeName: string;
  snapshot: MultiPeriodAnalyticsSnapshot;
  shifts: CashierShift[];
  includeMargins: boolean;
  currencySymbol?: string;
}): jsPDF {
  const { storeName, snapshot, shifts, includeMargins, currencySymbol = 'NGN ' } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const fmt = (n: number) => `${currencySymbol}${Math.round(n).toLocaleString()}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${storeName} — MbiteOS Executive Analytics Summary`, 40, 48);
  doc.setFont('courier', 'normal');
  doc.setFontSize(9);
  doc.text(`PERIOD: ${snapshot.window.label}   |   GENERATED: ${new Date().toLocaleString()}`, 40, 66);

  const kpiRows: [string, string][] = [
    ['Gross Sales', fmt(snapshot.kpis.grossSales)],
    ['Net Sales (After Discounts & Voids)', fmt(snapshot.kpis.netSales)],
    ['Completed Transactions', String(snapshot.kpis.transactions)],
    ['Average Order Value (AOV)', fmt(snapshot.kpis.aov)],
    ['Total Units Sold (POS / Storefront)', `${snapshot.kpis.unitsSold} (${snapshot.kpis.posUnits} POS / ${snapshot.kpis.storefrontUnits} Web)`],
    ['Peak Hour / Busiest Day', `${snapshot.peakHourLabel} · ${snapshot.busiestDayLabel}`],
  ];
  if (includeMargins) {
    kpiRows.push(['Gross Profit & Margin', `${fmt(snapshot.kpis.grossProfit)} (${snapshot.kpis.grossMarginPct}%)`]);
  }

  autoTable(doc, {
    startY: 82,
    head: [['Executive Metric', 'Value']],
    body: kpiRows,
    theme: 'grid',
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    styles: { font: 'courier', fontSize: 9 },
  });

  const y1 = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 20 : 280;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Top-Selling SKUs', 40, y1);
  autoTable(doc, {
    startY: y1 + 8,
    head: [['SKU', 'Product', 'Units', 'Revenue', 'Share %']],
    body: snapshot.topSellers.slice(0, 8).map((p) => [
      p.sku,
      p.productName,
      String(p.unitsSold),
      fmt(p.grossRevenue),
      `${p.sharePct}%`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    styles: { font: 'courier', fontSize: 8 },
  });

  const y2 = (doc as any).lastAutoTable?.finalY ? (doc as any).lastAutoTable.finalY + 20 : 500;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Cashier Shift Summary', 40, y2);
  autoTable(doc, {
    startY: y2 + 8,
    head: [['Shift', 'Cashier', 'Status', 'Receipts', 'Gross Sales', 'Variance']],
    body: shifts.slice(0, 8).map((s) => [
      s.shiftCode,
      s.cashierName,
      s.status === 'open' ? 'OPEN' : `Z-#${s.zReportNumber ?? ''}`,
      String(s.transactionCount),
      fmt(s.grossSales),
      s.cashVariance !== undefined ? fmt(s.cashVariance) : 'OPEN',
    ]),
    theme: 'grid',
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    styles: { font: 'courier', fontSize: 8 },
  });

  if (typeof window !== 'undefined') {
    doc.save(`MbiteOS_Executive_Summary_${snapshot.window.label.replace(/[^a-zA-Z0-9]+/g, '_')}.pdf`);
  }
  return doc;
}

export interface PeriodComparisonDisplay {
  pct: number;
  tone: 'positive' | 'negative' | 'neutral';
  label: string;
  isCapped: boolean;
}

export function formatPeriodComparison(params: {
  currentSales: number;
  previousSales: number;
  vsLabel: string;
  minimalPriorThreshold?: number;
}): PeriodComparisonDisplay | null {
  const { currentSales, previousSales, vsLabel, minimalPriorThreshold = 0 } = params;

  if (currentSales <= 0 && previousSales <= 0) {
    return null;
  }

  if (previousSales <= minimalPriorThreshold) {
    if (currentSales > 0) {
      return {
        pct: 0,
        tone: 'positive',
        label: 'New active period',
        isCapped: false,
      };
    }
    return null;
  }

  const rawPct = ((currentSales - previousSales) / previousSales) * 100;
  if (rawPct > 999) {
    return {
      pct: 999,
      tone: 'positive',
      label: `+999%+ ${vsLabel}`,
      isCapped: true,
    };
  }

  const roundedPct = Number(rawPct.toFixed(1));
  const sign = roundedPct > 0 ? '+' : '';
  return {
    pct: roundedPct,
    tone: roundedPct > 0 ? 'positive' : roundedPct < 0 ? 'negative' : 'neutral',
    label: `${sign}${roundedPct.toFixed(1)}% ${vsLabel}`,
    isCapped: false,
  };
}

export function formatAnalyticsYAxisTick(val: number, currencySymbol: string): string {
  if (!Number.isFinite(val) || val <= 0) {
    return `${currencySymbol}0`;
  }
  if (val >= 1_000_000) {
    return `${currencySymbol}${(val / 1_000_000).toFixed(1)}M`;
  }
  if (val >= 1_000) {
    return `${currencySymbol}${Math.round(val / 1_000)}k`;
  }
  return `${currencySymbol}${Math.round(val)}`;
}

