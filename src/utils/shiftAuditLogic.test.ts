import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  calculateDrawerExpectedCash,
  calculateDenominationTotal,
  evaluateAuditDiscrepancy,
  computeAuditSummaryMetrics,
  buildAuditLedgerEntry,
} from './shiftAuditLogic';

describe('Shift Audit & Cash Drawer Reconciler Logic', () => {
  describe('calculateDrawerExpectedCash', () => {
    it('calculates expected cash as float + cash sales when no expenses exist', () => {
      const result = calculateDrawerExpectedCash({
        startingFloat: 25000,
        cashSales: 154500,
      });
      assert.strictEqual(result, 179500);
    });

    it('deducts cash expenses/payouts from the drawer', () => {
      const result = calculateDrawerExpectedCash({
        startingFloat: 25000,
        cashSales: 154500,
        cashExpenses: 12000, // e.g. generator diesel
      });
      assert.strictEqual(result, 167500);
    });

    it('safely handles missing or negative values by treating them as 0', () => {
      const result = calculateDrawerExpectedCash({
        startingFloat: -500,
        cashSales: 50000,
        cashExpenses: -100,
      });
      assert.strictEqual(result, 50000);
    });
  });

  describe('calculateDenominationTotal', () => {
    it('calculates total value for Nigerian currency notes accurately', () => {
      const total = calculateDenominationTotal({
        n1000: 50,  // 50,000
        n500: 40,   // 20,000
        n200: 25,   // 5,000
        n100: 30,   // 3,000
        n50: 20,    // 1,000
      });
      assert.strictEqual(total, 79000);
    });

    it('handles partial denominations correctly', () => {
      const total = calculateDenominationTotal({
        n1000: 10,
        n500: 4,
      });
      assert.strictEqual(total, 12000);
    });

    it('handles empty input gracefully', () => {
      assert.strictEqual(calculateDenominationTotal({}), 0);
    });
  });

  describe('evaluateAuditDiscrepancy', () => {
    it('evaluates exact match as balanced with Low Risk', () => {
      const res = evaluateAuditDiscrepancy(150000, 150000);
      assert.strictEqual(res.discrepancyType, 'balanced');
      assert.strictEqual(res.variance, 0);
      assert.strictEqual(res.isFlaggedAuditRequired, false);
      assert.strictEqual(res.riskLevel, 'Low Risk');
      assert.strictEqual(res.status, 'balanced');
      assert.match(res.formattedVariance, /Balanced/);
    });

    it('evaluates minor discrepancy (< ₦2,000) as Medium Risk and not flagged', () => {
      const res = evaluateAuditDiscrepancy(100000, 99500); // ₦500 shortage
      assert.strictEqual(res.discrepancyType, 'shortage');
      assert.strictEqual(res.variance, -500);
      assert.strictEqual(res.isFlaggedAuditRequired, false);
      assert.strictEqual(res.riskLevel, 'Medium Risk');
      assert.strictEqual(res.status, 'reviewed');
      assert.match(res.formattedVariance, /-₦500 \(Shortage\)/);
    });

    it('flags major discrepancy (>= ₦2,000) as High Priority Audit Required', () => {
      const res = evaluateAuditDiscrepancy(120000, 115000); // ₦5,000 shortage
      assert.strictEqual(res.discrepancyType, 'shortage');
      assert.strictEqual(res.variance, -5000);
      assert.strictEqual(res.isFlaggedAuditRequired, true);
      assert.strictEqual(res.riskLevel, 'High Priority Audit Required');
      assert.strictEqual(res.status, 'flagged');
      assert.match(res.formattedVariance, /-₦5,000 \(Shortage\)/);
    });

    it('evaluates cash excess correctly', () => {
      const res = evaluateAuditDiscrepancy(80000, 83500); // ₦3,500 excess
      assert.strictEqual(res.discrepancyType, 'excess');
      assert.strictEqual(res.variance, 3500);
      assert.strictEqual(res.isFlaggedAuditRequired, true);
      assert.strictEqual(res.riskLevel, 'High Priority Audit Required');
      assert.match(res.formattedVariance, /\+₦3,500 \(Excess\)/);
    });
  });

  describe('computeAuditSummaryMetrics', () => {
    it('computes accurate summary metrics across multiple shifts', () => {
      const shifts = [
        { expectedCash: 100000, declaredCash: 100000, cashVariance: 0, status: 'closed' },
        { expectedCash: 80000, declaredCash: 78000, cashVariance: -2000, status: 'flagged' },
        { expectedCash: 50000, declaredCash: 51000, cashVariance: 1000, status: 'closed' },
        { expectedCash: 120000, declaredCash: 110000, cashVariance: -10000, status: 'flagged' },
      ];

      const metrics = computeAuditSummaryMetrics(shifts);

      assert.strictEqual(metrics.totalExpectedCash, 350000);
      assert.strictEqual(metrics.totalCollectedCash, 339000);
      assert.strictEqual(metrics.netVariance, -11000);
      assert.strictEqual(metrics.totalShortages, 12000);
      assert.strictEqual(metrics.totalExcesses, 1000);
      assert.strictEqual(metrics.balancedCount, 1);
      assert.strictEqual(metrics.flaggedCount, 2);
      assert.strictEqual(metrics.totalAuditedShifts, 4);
      assert.strictEqual(metrics.reconciliationAccuracyRate, 25);
    });
  });

  describe('buildAuditLedgerEntry', () => {
    it('returns null if createLedgerAdjustment is false', () => {
      const entry = buildAuditLedgerEntry({
        shiftId: 'shift-101',
        cashierName: 'Amina Lawal',
        managerName: 'Chidi Okonkwo',
        expectedCash: 100000,
        actualCash: 95000,
        variance: -5000,
        reason: 'Unrecorded Cash Expense',
        managerNotes: 'Approved generator fuel',
        createLedgerAdjustment: false,
        timestamp: Date.now(),
      });
      assert.strictEqual(entry, null);
    });

    it('returns null if variance is 0', () => {
      const entry = buildAuditLedgerEntry({
        shiftId: 'shift-102',
        cashierName: 'Amina Lawal',
        managerName: 'Chidi Okonkwo',
        expectedCash: 100000,
        actualCash: 100000,
        variance: 0,
        reason: 'Verified Balanced',
        managerNotes: 'Clean shift',
        createLedgerAdjustment: true,
        timestamp: Date.now(),
      });
      assert.strictEqual(entry, null);
    });

    it('creates a debit adjustment entry for a cash shortage', () => {
      const timestamp = 1715000000000;
      const entry = buildAuditLedgerEntry({
        shiftId: 'shift-103',
        cashierName: 'Emeka Nwosu',
        managerName: 'Kemi Adebayo',
        expectedCash: 50000,
        actualCash: 48000,
        variance: -2000,
        reason: 'Cashier Change Error',
        managerNotes: 'Change error during peak lunch rush',
        createLedgerAdjustment: true,
        timestamp,
      });

      assert.ok(entry);
      assert.strictEqual(entry.type, 'Debit');
      assert.strictEqual(entry.debit, 2000);
      assert.strictEqual(entry.credit, 0);
      assert.strictEqual(entry.refId, 'AUDIT-shift-103');
      assert.strictEqual(entry.account, 'Cash Drawer Float & Till');
      assert.match(entry.description, /Cashier Change Error for Emeka Nwosu/);
    });

    it('creates a credit adjustment entry for cash excess', () => {
      const entry = buildAuditLedgerEntry({
        shiftId: 'shift-104',
        cashierName: 'Ibrahim Bello',
        managerName: 'Kemi Adebayo',
        expectedCash: 40000,
        actualCash: 41500,
        variance: 1500,
        reason: 'Customer Overpayment',
        managerNotes: 'Customer left change without receipt',
        createLedgerAdjustment: true,
        timestamp: 1715000000000,
      });

      assert.ok(entry);
      assert.strictEqual(entry.type, 'Credit');
      assert.strictEqual(entry.credit, 1500);
      assert.strictEqual(entry.debit, 0);
      assert.strictEqual(entry.refId, 'AUDIT-shift-104');
    });
  });
});
