import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReconciliationCsv,
  classifyDebitNarrationDeterministically,
  generateSampleMoniepointGtbankStatement,
  parseBankStatementSheetRows,
  runFourTierReconciliationEngine,
  toKobo,
  verifyStatementBalanceIntegrity,
} from './reconciliationEngine.ts';
import type { CustomerDebt, OperatingExpense, Order } from '../types/paysync.ts';

function makeOrder(overrides: Partial<Order>): Order {
  return {
    id: overrides.id || 'ord-1',
    receiptNumber: overrides.receiptNumber || 'MBT-1001',
    items: [],
    subtotal: overrides.totalAmount ?? 10000,
    vatAmount: 0,
    totalAmount: overrides.totalAmount ?? 10000,
    isVatApplied: false,
    paymentMethod: overrides.paymentMethod || 'bank_transfer',
    status: 'paid',
    createdAt: overrides.createdAt ?? Date.parse('2026-04-10T10:00:00Z'),
    cashierName: overrides.cashierName || 'Adaeze Nwosu',
    terminalId: 'term-1',
    posFee: 0,
    netSettlement: overrides.totalAmount ?? 10000,
    cogsAmount: 6000,
    grossProfit: 4000,
    ...overrides,
  };
}

describe('Agent 4 Deterministic Reconciliation Engine', () => {
  it('verifies exact balance integrity in integer kobo with zero floating-point drift', () => {
    const result = verifyStatementBalanceIntegrity({
      openingBalance: 100000.1,
      closingBalance: 100049.95,
      rows: [
        {
          id: 'r1',
          date: '2026-04-10',
          narration: 'Credit 1',
          reference: 'REF-1',
          debit: 0,
          credit: 100.2,
          runningBalance: 100100.3,
        },
        {
          id: 'r2',
          date: '2026-04-10',
          narration: 'EMTL Levy',
          reference: 'REF-2',
          debit: 50.35,
          credit: 0,
          runningBalance: 100049.95,
        },
      ],
    });

    assert.equal(result.balanceIntegrityPassed, true);
    assert.equal(result.driftAmount, 0);
    assert.equal(result.brokenRowIds.length, 0);
    assert.equal(toKobo(result.computedClosingBalance), toKobo(100049.95));
  });

  it('detects global closing drift and broken row running balances for inline repair', () => {
    const broken = verifyStatementBalanceIntegrity({
      openingBalance: 50000,
      closingBalance: 75000,
      rows: [
        {
          id: 'r1',
          date: '2026-04-10',
          narration: 'OCR misread digit',
          reference: 'REF-1',
          debit: 0,
          credit: 20000, // Should have been 25000
          runningBalance: 75000,
        },
      ],
    });

    assert.equal(broken.balanceIntegrityPassed, false);
    assert.equal(broken.driftAmount, 5000);
    assert.deepEqual(broken.brokenRowIds, ['r1']);
    assert.equal(broken.validatedRows[0].balanceContinuityValid, false);
  });

  it('auto-detects Nigerian/African bank columns and requests Column Mapper on unknown headers', () => {
    const auto = parseBankStatementSheetRows([
      {
        'Trans Date': '10/04/2026',
        Narration: 'NIP/TRF FROM CHUKA',
        'Session ID': '000013260410',
        Withdrawal: '',
        Deposit: '₦25,000.00',
        Balance: '₦125,000.00',
      },
    ]);

    assert.equal(auto.needsColumnMapping, false);
    assert.equal(auto.rows.length, 1);
    assert.equal(auto.rows[0].date, '2026-04-10');
    assert.equal(auto.rows[0].credit, 25000);
    assert.equal(auto.openingBalance, 100000);
    assert.equal(auto.closingBalance, 125000);

    const unknown = parseBankStatementSheetRows([
      { ColA: '2026-04-10', ColB: 'Transfer', ColC: '5000' },
    ]);
    assert.equal(unknown.needsColumnMapping, true);
    assert.deepEqual(unknown.headers, ['ColA', 'ColB', 'ColC']);
  });

  it('runs all 4 matching tiers and Reverse Pass Missing Bank Credits Radar accurately', () => {
    const orders: Order[] = [
      // Tier 1 exact match
      makeOrder({
        id: 'ord-t1',
        receiptNumber: 'MBT-T1-001',
        totalAmount: 35000,
        sessionId: 'NIBSS-998877',
        createdAt: Date.parse('2026-04-10T09:00:00Z'),
      }),
      // Tier 2 Paystack batch pair: 40,000 + 60,000 = 100,000 gross; fee = 1,550 -> 98,450 net
      makeOrder({
        id: 'ord-t2a',
        receiptNumber: 'MBT-T2-001',
        totalAmount: 40000,
        paymentMethod: 'moniepoint_pos',
        createdAt: Date.parse('2026-04-10T10:00:00Z'),
      }),
      makeOrder({
        id: 'ord-t2b',
        receiptNumber: 'MBT-T2-002',
        totalAmount: 60000,
        paymentMethod: 'moniepoint_pos',
        createdAt: Date.parse('2026-04-10T11:00:00Z'),
      }),
      // Tier 3A Split customer transfer: 18,000 + 12,000 = 30,000
      makeOrder({
        id: 'ord-t3-split',
        receiptNumber: 'MBT-T3-001',
        totalAmount: 30000,
        paymentMethod: 'bank_transfer',
        createdAt: Date.parse('2026-04-10T12:00:00Z'),
      }),
      // Reverse Pass Fake Alert (NOT in bank statement)
      makeOrder({
        id: 'ord-fake',
        receiptNumber: 'MBT-FAKE-999',
        totalAmount: 42500,
        paymentMethod: 'bank_transfer',
        createdAt: Date.parse('2026-04-10T14:00:00Z'),
      }),
      // Cash order (MUST NOT be flagged as missing bank credit)
      makeOrder({
        id: 'ord-cash',
        receiptNumber: 'MBT-CASH-111',
        totalAmount: 15000,
        paymentMethod: 'cash',
        createdAt: Date.parse('2026-04-10T15:00:00Z'),
      }),
    ];

    const expenses: OperatingExpense[] = [
      {
        id: 'exp-1',
        category: 'Diesel / Generator Fuel',
        description: 'Generator diesel refill',
        amount: 25000,
        accountPaidFrom: 'Moniepoint MFB',
        date: Date.parse('2026-04-10T08:00:00Z'),
        recordedBy: 'Chief Emeka',
      },
    ];

    const debtors: CustomerDebt[] = [
      {
        id: 'debt-1',
        customerName: 'Alhaji Musa Provisions',
        phone: '08031112233',
        totalCredit: 45000,
        amountPaid: 0,
        balanceDue: 45000,
        invoiceRef: 'INV-WH-09',
        dueDate: '2026-04-08',
        status: 'overdue',
      },
    ];

    const run = runFourTierReconciliationEngine({
      bankName: 'Moniepoint MFB',
      accountMasked: '•••• 4821',
      fileName: 'test-statement.csv',
      sourceFormat: 'csv',
      openingBalance: 500000,
      closingBalance: 598400, // 500000 + 35000 + 98450 + 18000 + 12000 + 45000 - 25000 - 85000 - 50 = 598400
      rows: [
        { id: 'l1', date: '2026-04-10', narration: 'NIP/TRF/NIBSS-998877', reference: 'NIBSS-998877', debit: 0, credit: 35000, runningBalance: 535000 },
        { id: 'l2', date: '2026-04-10', narration: 'PAYSTACK SETTLEMENT BATCH', reference: 'PSTK-01', debit: 0, credit: 98450, runningBalance: 633450 },
        { id: 'l3', date: '2026-04-10', narration: 'NIP/GTB PART 1 CHIDI', reference: 'SPL-1', debit: 0, credit: 18000, runningBalance: 651450 },
        { id: 'l4', date: '2026-04-10', narration: 'NIP/OPAY PART 2 CHIDI', reference: 'SPL-2', debit: 0, credit: 12000, runningBalance: 663450 },
        { id: 'l5', date: '2026-04-10', narration: 'NIP/TRF FROM ALHAJI MUSA PROVISIONS', reference: 'DBT-1', debit: 0, credit: 45000, runningBalance: 708450 },
        { id: 'l6', date: '2026-04-10', narration: 'TOTALENERGIES DIESEL', reference: 'EXP-1', debit: 25000, credit: 0, runningBalance: 683450 },
        { id: 'l7', date: '2026-04-10', narration: 'NIP/TRANSFER TO DANGOTE DIST/RESTOCK', reference: 'OUT-1', debit: 85000, credit: 0, runningBalance: 598450 },
        { id: 'l8', date: '2026-04-10', narration: 'ELECTRONIC MONEY TRANSFER LEVY 50.00', reference: 'EMTL-1', debit: 50, credit: 0, runningBalance: 598400 },
      ],
      orders,
      expenses,
      debtors,
    });

    assert.equal(run.balanceIntegrityPassed, true);
    assert.equal(run.driftAmount, 0);

    const byId = Object.fromEntries(run.lines.map((l) => [l.id, l]));
    assert.equal(byId.l1.matchStatus, 'matched');
    assert.equal(byId.l1.matchTier, 'tier_1_exact');

    assert.equal(byId.l2.matchStatus, 'fee_variance');
    assert.equal(byId.l2.matchTier, 'tier_2_psp_batch');
    assert.equal(byId.l2.feeVarianceAmount, 1550);
    assert.equal(byId.l2.grossBatchAmount, 100000);
    assert.equal(byId.l2.matchedOrderIds.length, 2);

    assert.equal(byId.l3.matchStatus, 'split_matched');
    assert.equal(byId.l4.matchStatus, 'split_matched');
    assert.deepEqual(byId.l3.matchedOrderIds, ['ord-t3-split']);

    assert.equal(byId.l5.matchStatus, 'unrecorded_credit');
    assert.equal(byId.l5.matchedDebtorId, 'debt-1');
    assert.equal(byId.l5.suggestedAction?.type, 'apply_debtor');

    assert.equal(byId.l6.matchStatus, 'matched');
    assert.equal(byId.l6.matchTier, 'tier_4_expense');

    assert.equal(byId.l7.matchStatus, 'unlogged_debit');
    assert.equal(byId.l7.suggestedAction?.customCategory, 'Supplier Restock');

    assert.equal(byId.l8.matchStatus, 'unlogged_debit');
    assert.equal(byId.l8.suggestedAction?.customCategory, 'Bank Charges & Stamp Duty');

    // Fake Alert Radar caught ord-fake and ignored ord-cash
    assert.equal(run.missingPosReceipts.length, 1);
    assert.equal(run.missingPosReceipts[0].orderId, 'ord-fake');

    // CSV export includes balance integrity and missing receipt
    const csv = buildReconciliationCsv(run, 'Eko Mega Supermarket Ltd');
    assert.ok(csv.includes('MBT-FAKE-999'));
    assert.ok(csv.includes('Balance Integrity Drift,0.00'));
  });

  it('classifies bank charges and supplier narrations deterministically', () => {
    const emtl = classifyDebitNarrationDeterministically('ELECTRONIC MONEY TRANSFER LEVY 50.00');
    assert.equal(emtl.category, 'Others');
    assert.equal(emtl.customCategory, 'Bank Charges & Stamp Duty');
    assert.equal(emtl.isBankCharge, true);

    const supplier = classifyDebitNarrationDeterministically('NIP/TRANSFER TO DANGOTE DIST/RESTOCK');
    assert.equal(supplier.category, 'Others');
    assert.equal(supplier.customCategory, 'Supplier Restock');
    assert.equal(supplier.hasVatInvoice, true);
  });

  it('generates a 15-row sample statement with ₦0.00 drift seeding all 5 reconciliation scenarios', () => {
    const sampleOrders: Order[] = [
      makeOrder({ id: 's-1', receiptNumber: 'MBT-S01', totalAmount: 54000, paymentMethod: 'bank_transfer' }),
      makeOrder({ id: 's-2', receiptNumber: 'MBT-S02', totalAmount: 32000, paymentMethod: 'moniepoint_pos' }),
      makeOrder({ id: 's-3', receiptNumber: 'MBT-S03', totalAmount: 48000, paymentMethod: 'moniepoint_pos' }),
      makeOrder({ id: 's-4', receiptNumber: 'MBT-S04', totalAmount: 25000, paymentMethod: 'bank_transfer' }),
      makeOrder({ id: 's-5', receiptNumber: 'MBT-S05', totalAmount: 19500, paymentMethod: 'bank_transfer', sessionId: 'SES-55011' }),
    ];
    const sampleDebtors: CustomerDebt[] = [
      {
        id: 'd-1',
        customerName: 'Mama Chinedu Stores',
        phone: '08055551234',
        totalCredit: 60000,
        amountPaid: 0,
        balanceDue: 60000,
        invoiceRef: 'INV-901',
        dueDate: '2026-04-09',
        status: 'overdue',
      },
    ];

    const sample = generateSampleMoniepointGtbankStatement({
      orders: sampleOrders,
      expenses: [],
      debtors: sampleDebtors,
    });

    assert.equal(sample.rows.length, 15);
    const run = runFourTierReconciliationEngine({
      bankName: sample.bankName,
      accountMasked: sample.accountMasked,
      fileName: sample.fileName,
      sourceFormat: 'sample',
      openingBalance: sample.openingBalance,
      closingBalance: sample.closingBalance,
      rows: sample.rows,
      orders: sampleOrders,
      expenses: [],
      debtors: sampleDebtors,
    });

    assert.equal(run.balanceIntegrityPassed, true);
    assert.equal(run.driftAmount, 0);
    assert.ok(run.missingPosReceipts.length >= 1, 'Expected seeded Missing Bank Credit (Fake Alert)');
    assert.ok(run.summary.feeVarianceCount >= 1, 'Expected seeded Gross-to-Net PSP Batch Settlement');
    assert.ok(run.summary.splitMatchedCount >= 2, 'Expected seeded Split Customer Transfer pair');
    assert.ok(
      run.lines.some((l) => l.suggestedAction?.type === 'apply_debtor'),
      'Expected seeded Agent 3 Debtor match'
    );
    assert.ok(run.summary.unloggedDebitsCount >= 2, 'Expected seeded Unlogged Bank Debits');
  });
});
