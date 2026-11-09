/**
 * Pure business logic for Manager Shift Cash Audits & Drawer Reconciliation
 * Used in BookkeepingModule's Shift Audit component
 */

export interface CashDenominations {
  [key: string]: number;
  n1000: number; // ₦1,000 notes
  n500: number;  // ₦500 notes
  n200: number;  // ₦200 notes
  n100: number;  // ₦100 notes
  n50: number;   // ₦50 notes
}

export interface DrawerBreakdownInput {
  startingFloat: number;
  cashSales: number;
  cashExpenses?: number; // Cash paid out of drawer (e.g. diesel, generator fuel)
}

export interface AuditEvaluationResult {
  expectedCash: number;
  actualCash: number;
  variance: number;
  discrepancyType: 'balanced' | 'shortage' | 'excess';
  formattedVariance: string;
  isFlaggedAuditRequired: boolean;
  riskLevel: 'Low Risk' | 'Medium Risk' | 'High Priority Audit Required';
  status: 'balanced' | 'flagged' | 'reviewed';
}

export interface AuditSummaryMetrics {
  totalExpectedCash: number;
  totalCollectedCash: number;
  netVariance: number;
  totalShortages: number;
  totalExcesses: number;
  balancedCount: number;
  flaggedCount: number;
  totalAuditedShifts: number;
  reconciliationAccuracyRate: number; // e.g. 95%
}

/**
 * Calculates system-expected physical cash drawer total:
 * Starting Float + Total Cash Sales - Cash Drawer Expenses
 */
export function calculateDrawerExpectedCash(input: DrawerBreakdownInput): number {
  const float = Math.max(0, input.startingFloat || 0);
  const sales = Math.max(0, input.cashSales || 0);
  const expenses = Math.max(0, input.cashExpenses || 0);
  return float + sales - expenses;
}

/**
 * Calculates total cash sum from counted Nigerian currency note denominations
 */
export function calculateDenominationTotal(denominations: Partial<CashDenominations>): number {
  const n1000 = Math.max(0, denominations.n1000 || 0) * 1000;
  const n500 = Math.max(0, denominations.n500 || 0) * 500;
  const n200 = Math.max(0, denominations.n200 || 0) * 200;
  const n100 = Math.max(0, denominations.n100 || 0) * 100;
  const n50 = Math.max(0, denominations.n50 || 0) * 50;
  return n1000 + n500 + n200 + n100 + n50;
}

/**
 * Evaluates manager physical cash count against system expected cash
 * Flags variances >= ₦2,000 threshold for mandatory investigation
 */
export function evaluateAuditDiscrepancy(
  expectedCash: number,
  actualCash: number,
  shortageThreshold: number = 2000
): AuditEvaluationResult {
  const variance = actualCash - expectedCash;
  const absVariance = Math.abs(variance);

  let discrepancyType: 'balanced' | 'shortage' | 'excess' = 'balanced';
  if (variance < 0) {
    discrepancyType = 'shortage';
  } else if (variance > 0) {
    discrepancyType = 'excess';
  }

  const isFlagged = absVariance >= shortageThreshold;

  let riskLevel: 'Low Risk' | 'Medium Risk' | 'High Priority Audit Required' = 'Low Risk';
  if (absVariance >= shortageThreshold) {
    riskLevel = 'High Priority Audit Required';
  } else if (absVariance > 0) {
    riskLevel = 'Medium Risk';
  }

  const formattedVariance =
    discrepancyType === 'balanced'
      ? '₦0 (Balanced)'
      : discrepancyType === 'shortage'
      ? `-₦${absVariance.toLocaleString()} (Shortage)`
      : `+₦${absVariance.toLocaleString()} (Excess)`;

  return {
    expectedCash,
    actualCash,
    variance,
    discrepancyType,
    formattedVariance,
    isFlaggedAuditRequired: isFlagged,
    riskLevel,
    status: isFlagged ? 'flagged' : discrepancyType === 'balanced' ? 'balanced' : 'reviewed',
  };
}

/**
 * Computes aggregate reconciliation metrics across all past and current shifts
 */
export function computeAuditSummaryMetrics(
  shifts: Array<{
    expectedCash: number;
    declaredCash: number;
    cashVariance?: number;
    status?: string;
  }>
): AuditSummaryMetrics {
  let totalExpected = 0;
  let totalCollected = 0;
  let totalShortages = 0;
  let totalExcesses = 0;
  let balancedCount = 0;
  let flaggedCount = 0;

  for (const shift of shifts) {
    const expected = shift.expectedCash || 0;
    const collected = shift.declaredCash || 0;
    const variance = shift.cashVariance !== undefined ? shift.cashVariance : collected - expected;

    totalExpected += expected;
    totalCollected += collected;

    if (variance < 0) {
      totalShortages += Math.abs(variance);
    } else if (variance > 0) {
      totalExcesses += variance;
    } else {
      balancedCount++;
    }

    if (Math.abs(variance) >= 2000 || shift.status === 'flagged') {
      flaggedCount++;
    }
  }

  const totalAudited = shifts.length;
  const accuracyRate =
    totalAudited > 0 ? Math.round((balancedCount / totalAudited) * 100) : 100;

  return {
    totalExpectedCash: totalExpected,
    totalCollectedCash: totalCollected,
    netVariance: totalCollected - totalExpected,
    totalShortages,
    totalExcesses,
    balancedCount,
    flaggedCount,
    totalAuditedShifts: totalAudited,
    reconciliationAccuracyRate: accuracyRate,
  };
}

export type AuditDiscrepancyReason =
  | 'Verified Balanced'
  | 'Cashier Change Error'
  | 'Unrecorded Cash Expense'
  | 'Counterfeit Bill Confiscated'
  | 'Customer Overpayment'
  | 'Cash Drop Timing Mismatch'
  | 'Pending Investigation';

export interface AuditResolutionPayload {
  shiftId: string;
  cashierName: string;
  managerName: string;
  expectedCash: number;
  actualCash: number;
  variance: number;
  reason: AuditDiscrepancyReason;
  managerNotes: string;
  createLedgerAdjustment: boolean;
  timestamp: number;
}

export function buildAuditLedgerEntry(payload: AuditResolutionPayload) {
  if (!payload.createLedgerAdjustment || payload.variance === 0) {
    return null;
  }

  const isShortage = payload.variance < 0;
  const absAmount = Math.abs(payload.variance);

  return {
    id: `led-adj-${Date.now()}`,
    refId: `AUDIT-${payload.shiftId}`,
    date: payload.timestamp,
    account: 'Cash Drawer Float & Till',
    type: isShortage ? ('Debit' as const) : ('Credit' as const),
    debit: isShortage ? absAmount : 0,
    credit: isShortage ? 0 : absAmount,
    netBalance: payload.variance,
    description: `Shift Audit Adjustment: ${payload.reason} for ${payload.cashierName} (Audited by ${payload.managerName})`,
  };
}
