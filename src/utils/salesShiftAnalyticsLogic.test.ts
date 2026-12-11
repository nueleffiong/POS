import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateShiftItemsSold,
  buildSeedShiftsAndOrders,
  closeShiftWithBlindCount,
  computeCashierLeaderboard,
  computeMultiPeriodAnalytics,
  exportAnalyticsBundleCsv,
  exportShiftItemsCsv,
  exportShiftZReportPdf,
  formatAnalyticsYAxisTick,
  formatPeriodComparison,
  recomputeShiftMetrics,
  resolvePeriodRange,
} from './salesShiftAnalyticsLogic';
import { INITIAL_PRODUCTS } from '../data/paysyncMockData';

const FIXED_NOW = new Date('2026-11-26T14:30:00Z').getTime();

test('seed shifts and orders hydrate 4 shifts and multi-period receipts across 12 months', () => {
  const { seedShifts, seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  assert.equal(seedShifts.length, 4);
  assert.equal(seedShifts[0].status, 'open');
  assert.equal(seedShifts[1].status, 'closed_z_locked');
  assert.ok(seedOrders.length >= 14);
  assert.ok(seedShifts[0].grossSales > 0);
  assert.ok(seedShifts[0].transactionCount >= 3);
});

test('blind cash declaration computes exact Over/Short/Balanced variance and locks Z-report', () => {
  const { seedShifts, seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  const openShift = seedShifts[0];
  const live = recomputeShiftMetrics(openShift, seedOrders);

  // Balanced close
  const balanced = closeShiftWithBlindCount({
    shift: live,
    orders: seedOrders,
    declaredCashCount: live.expectedCashTotal,
    nextZReportNumber: 14,
    closedBy: 'Chief Emeka Okafor',
    closedAt: FIXED_NOW,
  });
  assert.equal(balanced.varianceStatus, 'BALANCED');
  assert.equal(balanced.cashVariance, 0);
  assert.equal(balanced.closedShift.status, 'closed_z_locked');
  assert.equal(balanced.closedShift.zReportNumber, 14);

  // Short close
  const shortClose = closeShiftWithBlindCount({
    shift: live,
    orders: seedOrders,
    declaredCashCount: live.expectedCashTotal - 2500,
    nextZReportNumber: 15,
    closedBy: 'Chief Emeka Okafor',
    closedAt: FIXED_NOW,
  });
  assert.equal(shortClose.varianceStatus, 'SHORT');
  assert.equal(shortClose.cashVariance, -2500);

  // Over close
  const overClose = closeShiftWithBlindCount({
    shift: live,
    orders: seedOrders,
    declaredCashCount: live.expectedCashTotal + 1200,
    nextZReportNumber: 16,
    closedBy: 'Chief Emeka Okafor',
    closedAt: FIXED_NOW,
  });
  assert.equal(overClose.varianceStatus, 'OVER');
  assert.equal(overClose.cashVariance, 1200);
});

test('aggregateShiftItemsSold summarizes SKUs with IMEI/Serials and Rx tags for a shift', () => {
  const { seedShifts, seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  const items = aggregateShiftItemsSold(seedShifts[0].id, seedOrders);
  assert.ok(items.length >= 4);
  const hasImei = items.some((i) => i.imeiSerials.some((s) => s.includes('358920104829101')));
  const hasRx = items.some((i) => i.rxRefs.some((r) => r.includes('RX-2026-0812')));
  assert.equal(hasImei, true);
  assert.equal(hasRx, true);
});

test('cashier leaderboard flags high void rate (>3%) and expands per-cashier items sold', () => {
  const { seedShifts, seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  const window = resolvePeriodRange('month_30d', undefined, undefined, FIXED_NOW);
  const rows = computeCashierLeaderboard({
    orders: seedOrders,
    shifts: seedShifts,
    startMs: window.startMs,
    endMs: window.endMs,
  });
  assert.ok(rows.length >= 4);
  const chidinma = rows.find((r) => r.cashierName === 'Chidinma O.');
  assert.ok(chidinma);
  assert.equal(chidinma.voidsRefundsCount, 1);
  assert.equal(chidinma.isVoidFlagged, true);
  assert.ok(chidinma.itemsSold.length >= 2);
});

test('multi-period vertical analytics computes KPIs, trends, heatmap, and all 4 vertical intelligence views', () => {
  const { seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  const snap = computeMultiPeriodAnalytics({
    orders: seedOrders,
    products: INITIAL_PRODUCTS,
    preset: 'year_12m',
    channelFilter: 'all',
    cashierFilter: 'all',
    nowMs: FIXED_NOW,
  });

  assert.ok(snap.kpis.grossSales > 0);
  assert.ok(snap.kpis.netSales > 0);
  assert.ok(snap.kpis.unitsSold === snap.kpis.posUnits + snap.kpis.storefrontUnits);
  assert.equal(snap.trendSeries.length, 12);
  assert.equal(snap.heatmap.length, 7 * 15);
  assert.ok(snap.verticalIntel.phonesGadgets.serializedUnitsSold >= 3);
  assert.ok(snap.verticalIntel.phonesGadgets.accessoryAttachRatePct > 0);
  assert.ok(snap.verticalIntel.pharmacy.rxSalesTotal > 0);
  assert.ok(snap.verticalIntel.fashionBeauty.diasporaGiftOrders >= 2);
  assert.ok(snap.verticalIntel.supermarketGeneral.avgBasketItems > 0);
});

test('CSV and PDF exporters generate valid non-empty outputs without DOM dependencies', () => {
  const { seedShifts, seedOrders } = buildSeedShiftsAndOrders(INITIAL_PRODUCTS, FIXED_NOW);
  const shift = seedShifts[0];
  const items = aggregateShiftItemsSold(shift.id, seedOrders);
  const csv = exportShiftItemsCsv(shift, items);
  assert.ok(csv.includes(shift.shiftCode));
  assert.ok(csv.includes('SKU'));

  const pdfDoc = exportShiftZReportPdf({
    storeName: 'Eko Mega Supermarket Ltd',
    shift,
    items,
  });
  assert.ok(pdfDoc);

  const snap = computeMultiPeriodAnalytics({
    orders: seedOrders,
    products: INITIAL_PRODUCTS,
    preset: 'month_30d',
    channelFilter: 'all',
    cashierFilter: 'all',
    nowMs: FIXED_NOW,
  });
  const bundleCsv = exportAnalyticsBundleCsv({
    snapshot: snap,
    shifts: seedShifts,
    includeMargins: true,
  });
  assert.ok(bundleCsv.includes('Gross Profit'));
});

test('formatPeriodComparison caps extreme percentages and labels empty prior periods cleanly', () => {
  const capped = formatPeriodComparison({
    currentSales: 14_452_639,
    previousSales: 277_887,
    vsLabel: 'vs last month',
  });
  assert.ok(capped);
  assert.equal(capped.isCapped, true);
  assert.equal(capped.label, '+999%+ vs last month');

  const newActive = formatPeriodComparison({
    currentSales: 450_000,
    previousSales: 0,
    vsLabel: 'vs last month',
  });
  assert.ok(newActive);
  assert.equal(newActive.label, 'New active period');

  const normalNegative = formatPeriodComparison({
    currentSales: 80_000,
    previousSales: 100_000,
    vsLabel: 'vs last week',
  });
  assert.ok(normalNegative);
  assert.equal(normalNegative.tone, 'negative');
  assert.equal(normalNegative.label, '-20.0% vs last week');

  assert.equal(formatAnalyticsYAxisTick(0, '₦'), '₦0');
  assert.equal(formatAnalyticsYAxisTick(2_500_000, '₦'), '₦2.5M');
  assert.equal(formatAnalyticsYAxisTick(10_000_000, '₦'), '₦10.0M');
  assert.equal(formatAnalyticsYAxisTick(45_000, '₦'), '₦45k');
});

