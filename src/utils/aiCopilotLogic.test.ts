import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPredictiveRestockAlerts,
  generateWhatsAppPurchaseOrder,
  getDebtAgingBuckets,
  generateDebtReminderMessage,
  parseVoiceStockIntake,
  queryPaySyncCFO,
  calculateMarginHealth,
  getMarginCompressionAlerts,
  evaluateShiftRiskLevel,
  evaluateCustomerRetention,
  generateLoyaltyWhatsAppOffer,
} from './aiCopilotLogic';
import { Product, CustomerDebt, ShiftReport, CustomerRetentionProfile } from '../types/paysync';

const MOCK_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    sku: 'IND-SP-40',
    barcode: '615110001001',
    name: 'Indomie Super Pack Carton (40 pcs)',
    category: 'Bulk Cartons',
    costPrice: 12200,
    sellingPrice: 14500,
    price: 14500,
    stock: 8, // below reorderLevel 10
    reorderLevel: 10,
    unit: 'carton',
    expiryDate: '2027-06-15',
    supplierName: 'Dufil Prima Foods Depot',
  },
  {
    id: 'prod-2',
    sku: 'PEAK-400',
    barcode: '615110001002',
    name: 'Peak Milk Refill Pouch 400g',
    category: 'Provisions',
    costPrice: 3400,
    sellingPrice: 4200,
    price: 4200,
    stock: 60, // well above reorderLevel 15
    reorderLevel: 15,
    unit: 'pouch',
    expiryDate: '2027-11-20',
    supplierName: 'WAMPCO Distribution Hub',
  },
];

const MOCK_DEBTS: CustomerDebt[] = [
  {
    id: 'd-1',
    customerName: 'Alhaji Danladi',
    phone: '08031112233',
    totalCredit: 45000,
    amountPaid: 0,
    balanceDue: 45000,
    invoiceRef: 'INV-401',
    dueDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'active',
  },
  {
    id: 'd-2',
    customerName: 'Madam Grace Supermarket',
    phone: '08028889900',
    totalCredit: 80000,
    amountPaid: 30000,
    balanceDue: 50000,
    invoiceRef: 'INV-398',
    dueDate: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
    status: 'overdue',
  },
];

test('AGENT 2: getPredictiveRestockAlerts flags items needing restock', () => {
  const alerts = getPredictiveRestockAlerts(MOCK_PRODUCTS, []);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].productName, 'Indomie Super Pack Carton (40 pcs)');
  assert.ok(alerts[0].daysRemaining >= 0);
  assert.ok(['critical', 'high', 'medium'].includes(alerts[0].urgency));
  assert.ok(alerts[0].recommendedRestockQty >= 20);
});

test('AGENT 2: generateWhatsAppPurchaseOrder creates complete wholesale text', () => {
  const alerts = getPredictiveRestockAlerts(MOCK_PRODUCTS, []);
  const poText = generateWhatsAppPurchaseOrder(alerts[0], 'Eko Mega Supermarket', 'Babatunde');
  assert.match(poText, /OFFICIAL WHOLESALE PURCHASE ORDER/);
  assert.match(poText, /Indomie Super Pack Carton/);
  assert.match(poText, /Dufil Prima Foods Depot/);
});

test('AGENT 3: getDebtAgingBuckets categorizes debts into aging periods', () => {
  const summary = getDebtAgingBuckets(MOCK_DEBTS);
  assert.equal(summary.totalOutstanding, 95000);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.buckets.recent.count, 1);
  assert.equal(summary.buckets.overdue.count, 1);
});

test('AGENT 3: generateDebtReminderMessage generates polite text with Moniepoint details', () => {
  const msg = generateDebtReminderMessage(MOCK_DEBTS[0], 'Eko Mega Supermarket', '8093829104', 'Moniepoint MFB', 'friendly');
  assert.match(msg, /Alhaji Danladi/);
  assert.match(msg, /8093829104/);
  assert.match(msg, /Moniepoint MFB/);
  assert.match(msg, /45,000/);
});

test('AGENT 4: parseVoiceStockIntake parses quantity, cost, selling price and profit margin', () => {
  const speech = 'We just bought 2 cartons of Coca-Cola for ₦18,000 total, selling price is ₦1,000 per bottle.';
  const parsed = parseVoiceStockIntake(speech);
  assert.equal(parsed.quantity, 2);
  assert.match(parsed.productName, /Coca-Cola/);
  assert.equal(parsed.totalCost, 18000);
  assert.equal(parsed.costPerUnit, 9000);
  assert.equal(parsed.sellingPrice, 1000); // parsed selling price
});

test('AGENT 1: queryPaySyncCFO responds to profit and pidgin queries accurately', () => {
  const context = {
    grossSales: 1450000,
    netProfit: 421550,
    cogs: 1020000,
    posFees: 8450,
    operatingExpenses: 45000,
    ordersCount: 84,
    topCashierName: 'Blessing Okon',
    topCashierSales: 940000,
    topCashierTickets: 312,
    activeBranchName: 'Ikeja and Alaba',
    unclaimedTransfersCount: 0,
  };

  const profitAnswer = queryPaySyncCFO('How much cash profit did we clear today after Moniepoint fees?', context);
  assert.match(profitAnswer, /421,550/);
  assert.match(profitAnswer, /1,450,000/);

  const cashierAnswer = queryPaySyncCFO('Which cashier sold the most items this week?', context);
  assert.match(cashierAnswer, /Blessing Okon/);
  assert.match(cashierAnswer, /940,000/);

  const pidginAnswer = queryPaySyncCFO('How market be today Chief?', context);
  assert.match(pidginAnswer, /Market dey move well/);
});

test('MODULE 8 - AGENT 2: calculateMarginHealth & getMarginCompressionAlerts computes 6.2% margin & ₦5,400 target for Peak Milk', () => {
  const health = calculateMarginHealth(4500, 4800, 15, 20);
  assert.equal(health.marginPercent, 6.2);
  assert.equal(health.recommendedRetailPrice, 5400);
  assert.equal(health.isBelowThreshold, true);
  assert.equal(health.status, 'critical');

  const compressedProducts: Product[] = [
    {
      ...MOCK_PRODUCTS[1],
      name: 'Peak Milk Refill (400g)',
      previousCostPrice: 3900,
      costPrice: 4500,
      sellingPrice: 4800,
      price: 4800,
    },
  ];
  const alerts = getMarginCompressionAlerts(compressedProducts, 15, 20);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].marginPercent, 6.2);
  assert.equal(alerts[0].recommendedRetailPrice, 5400);
  assert.match(alerts[0].alertMessage, /Margin Compression Alert/);
  assert.match(alerts[0].alertMessage, /Peak Milk Refill/);
  assert.match(alerts[0].alertMessage, /6\.2% margin/);
  assert.match(alerts[0].alertMessage, /5,400/);
});

test('MODULE 8 - AGENT 3: evaluateShiftRiskLevel flags High Void Frequency, Unassociated Drawer Openings & Shortage Deviations', () => {
  const highRiskShift: ShiftReport = {
    id: 'sh-1',
    cashierName: 'Chinedu Eze',
    cashierId: 'st-3',
    branchId: 'alaba',
    branchName: 'Alaba Wholesale Depot',
    counterName: 'Counter #03',
    startTime: Date.now() - 28800000,
    endTime: Date.now(),
    ticketsCount: 45,
    grossSales: 380000,
    expectedCash: 95000,
    declaredCash: 89500,
    cashVariance: -5500,
    posSales: 200000,
    transferSales: 85000,
    status: 'flagged',
    voidsAfterCashCount: 5,
    unassociatedDrawerOpenings: 3,
    fourteenDayAvgShortage: 500,
  };

  const result = evaluateShiftRiskLevel(highRiskShift, 500);
  assert.equal(result.riskLevel, 'High Priority Audit Required');
  assert.ok(result.reasons.length >= 2);
});

test('MODULE 8 - AGENT 4: evaluateCustomerRetention & generateLoyaltyWhatsAppOffer flags churn risk and drafts offer', () => {
  const profiles: CustomerRetentionProfile[] = [
    {
      id: 'cust-1',
      customerName: 'Mrs. Adebayo',
      phone: '08034459921',
      favoriteProduct: 'Cerelac Baby Cereal',
      favoriteCategory: 'Baby & Mothercare',
      expectedCycleDays: 7,
      daysSinceLastVisit: 10,
      lastPurchaseDate: '10 days ago',
      lifetimeSpend: 285000,
      visitsCount: 15,
      branchId: 'ikeja',
      status: 'Active Regular',
      discountPercent: 5,
    },
  ];

  const evaluation = evaluateCustomerRetention(profiles);
  assert.equal(evaluation.atRiskCount, 1);
  assert.equal(evaluation.profiles[0].status, 'At Risk of Churn');

  const msg = generateLoyaltyWhatsAppOffer(evaluation.profiles[0], 'PaySync Supermarket');
  assert.match(msg, /Hello Mrs\. Adebayo, we missed you this week at PaySync Supermarket!/);
  assert.match(msg, /cerelac baby cereal is fully stocked/);
  assert.match(msg, /5% off your next purchase/);
});

