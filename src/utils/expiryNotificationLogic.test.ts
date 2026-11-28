import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutomatedExpiryNotifications,
  computeDaysUntilExpiryDeterministic,
  evaluateProductExpiryStatus,
  formatDailyExpiringSoonReportCsv,
  formatDailyExpiringSoonWhatsAppSummary,
  generateDailyExpiringSoonReport,
} from './expiryNotificationLogic';
import { Product } from '../types/paysync';

const FIXED_NOW = Date.UTC(2026, 10, 28, 12, 0, 0); // 2026-11-28

const sampleProducts: Product[] = [
  {
    id: 'p-expired',
    sku: 'PHM-EXP-01',
    barcode: 'PHM-EXP-01',
    name: 'Pediatric Cough Syrup 100ml',
    category: 'Pharmacy',
    price: 2000,
    sellingPrice: 2000,
    costPrice: 1400,
    stock: 10,
    reorderLevel: 5,
    unit: 'Bottle',
    batchNumber: 'B-EXP-01',
    expiryDate: '2026-11-20', // 8 days ago
    branchStock: { ikeja: 10, alaba: 0, uyo: 0 },
  },
  {
    id: 'p-critical',
    sku: 'PHM-AUG-625',
    barcode: 'PHM-AUG-625',
    name: 'Augmentin 625mg Duo Tablets',
    category: 'Pharmacy',
    price: 18500,
    sellingPrice: 18500,
    costPrice: 14000,
    stock: 5,
    reorderLevel: 3,
    unit: 'Pack',
    batchNumber: 'GSK-9021',
    expiryDate: '2026-12-08', // 10 days left
    branchStock: { ikeja: 5, alaba: 2, uyo: 0 },
  },
  {
    id: 'p-warning',
    sku: 'DANO-FC-800',
    barcode: 'DANO-FC-800',
    name: 'Dano Full Cream Milk 800g',
    category: 'Provisions',
    price: 6900,
    sellingPrice: 6900,
    costPrice: 5200,
    stock: 12,
    reorderLevel: 4,
    unit: 'Pouch',
    batchNumber: 'DN-2026-09',
    expiryDate: '2026-12-20', // 22 days left
    branchStock: { ikeja: 12, alaba: 4, uyo: 0 },
  },
  {
    id: 'p-upcoming',
    sku: 'SUP-OAT-500',
    barcode: 'SUP-OAT-500',
    name: 'Quaker Oats 500g Tin',
    category: 'Provisions',
    price: 4500,
    sellingPrice: 4500,
    costPrice: 3200,
    stock: 20,
    reorderLevel: 5,
    unit: 'Tin',
    batchNumber: 'QK-45',
    expiryDate: '2027-01-12', // 45 days left
    branchStock: { ikeja: 20, alaba: 0, uyo: 0 },
  },
  {
    id: 'p-safe',
    sku: 'SOL-FEL-5KVA',
    barcode: 'SOL-FEL-5KVA',
    name: 'Felicity 5kVA Solar Inverter',
    category: 'Inverters & Hybrid',
    price: 590000,
    sellingPrice: 590000,
    costPrice: 495000,
    stock: 8,
    reorderLevel: 2,
    unit: 'Unit',
    expiryDate: '2029-12-31',
    branchStock: { ikeja: 8, alaba: 0, uyo: 0 },
  },
  {
    id: 'p-zero-stock',
    sku: 'PHM-ZERO-01',
    barcode: 'PHM-ZERO-01',
    name: 'Out of Stock Near Expiry Drug',
    category: 'Pharmacy',
    price: 3000,
    sellingPrice: 3000,
    costPrice: 2000,
    stock: 0,
    reorderLevel: 5,
    unit: 'Pack',
    expiryDate: '2026-12-02', // 4 days left but 0 stock
    branchStock: { ikeja: 0, alaba: 0, uyo: 0 },
  },
];

test('computeDaysUntilExpiryDeterministic calculates exact UTC day offsets', () => {
  assert.equal(computeDaysUntilExpiryDeterministic('2026-11-28', FIXED_NOW), 0);
  assert.equal(computeDaysUntilExpiryDeterministic('2026-12-08', FIXED_NOW), 10);
  assert.equal(computeDaysUntilExpiryDeterministic('2026-11-20', FIXED_NOW), -8);
});

test('evaluateProductExpiryStatus classifies expired, critical, warning, upcoming, and safe accurately', () => {
  assert.equal(evaluateProductExpiryStatus('2026-11-20', 60, FIXED_NOW)?.severity, 'expired');
  assert.equal(evaluateProductExpiryStatus('2026-12-08', 60, FIXED_NOW)?.severity, 'critical');
  assert.equal(evaluateProductExpiryStatus('2026-12-20', 60, FIXED_NOW)?.severity, 'warning');
  assert.equal(evaluateProductExpiryStatus('2027-01-12', 60, FIXED_NOW)?.severity, 'upcoming');
  assert.equal(evaluateProductExpiryStatus('2027-01-12', 30, FIXED_NOW)?.severity, 'safe');
  assert.equal(evaluateProductExpiryStatus('2029-12-31', 60, FIXED_NOW)?.isFlagged, false);
});

test('buildAutomatedExpiryNotifications skips zero-stock items, preserves acknowledged state, and sorts by urgency', () => {
  const ackId = 'exp-notif-p-critical-2026-12-08';
  const notifications = buildAutomatedExpiryNotifications({
    products: sampleProducts,
    branchId: 'ikeja',
    thresholdDays: 60,
    acknowledgedIds: [ackId],
    nowMs: FIXED_NOW,
  });

  assert.equal(notifications.length, 4);
  assert.equal(notifications[0].productId, 'p-expired');
  assert.equal(notifications[1].productId, 'p-critical');
  assert.equal(notifications[1].acknowledged, true);
  assert.equal(notifications[2].productId, 'p-warning');
  assert.equal(notifications[2].acknowledged, false);
  assert.equal(notifications[3].productId, 'p-upcoming');
});

test('generateDailyExpiringSoonReport aggregates summary counts and at-risk financials accurately', () => {
  const report = generateDailyExpiringSoonReport({
    products: sampleProducts,
    branchId: 'ikeja',
    branchLabel: 'Ikeja Supermarket (Main)',
    thresholdDays: 60,
    nowMs: FIXED_NOW,
  });

  assert.equal(report.reportDate, '2026-11-28');
  assert.equal(report.summary.totalFlaggedSkus, 4);
  assert.equal(report.summary.expiredCount, 1);
  assert.equal(report.summary.criticalCount, 1);
  assert.equal(report.summary.warningCount, 1);
  assert.equal(report.summary.upcomingCount, 1);
  assert.equal(report.summary.totalAtRiskUnits, 10 + 5 + 12 + 20);
  // Cost: 10*1400 (14,000) + 5*14000 (70,000) + 12*5200 (62,400) + 20*3200 (64,000) = 210,400
  assert.equal(report.summary.totalCostAtRisk, 210400);

  const csv = formatDailyExpiringSoonReportCsv(report);
  assert.match(csv, /^Report Date,Branch,SKU,Product Name/);
  assert.match(csv, /PHM-AUG-625/);

  const wa = formatDailyExpiringSoonWhatsAppSummary(report, 'Eko Mega Supermarket Ltd', '₦');
  assert.match(wa, /DAILY EXPIRING SOON REPORT \(2026-11-28\)/);
  assert.match(wa, /₦210,400/);
});
