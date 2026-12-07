import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReconciledLedgerEntries,
  calculateFeeFromRule,
  computeBookkeepingPnlSummary,
  formatFeeRuleSummary,
  isCardAndBankFeeExpense,
  resolveConfiguredOrderFee,
  resolveRailProcessingFee,
  roundCurrency2,
} from './bookkeepingFeesLogic';
import {
  BankAccount,
  LedgerEntry,
  OperatingExpense,
  Order,
  POSTerminal,
  ProcessingFeeRule,
} from '../types/paysync';

function makeBaseOrder(overrides: Partial<Order>): Order {
  return {
    id: 'ord-1',
    receiptNumber: 'REC-001',
    items: [],
    subtotal: 10000,
    vatAmount: 0,
    totalAmount: 10000,
    isVatApplied: false,
    paymentMethod: 'cash',
    status: 'paid',
    createdAt: 1700000000000,
    cashierName: 'Blessing Okon',
    terminalId: 'TERM-01',
    posFee: 0,
    netSettlement: 10000,
    cogsAmount: 7000,
    grossProfit: 3000,
    ...overrides,
  };
}

test('roundCurrency2 prevents floating point drift and negative zero', () => {
  assert.equal(roundCurrency2(212.31 + 99.44 + 327.88), 639.63);
  assert.equal(roundCurrency2(0.1 + 0.2), 0.3);
  assert.equal(Object.is(roundCurrency2(-0), 0), true);
});

test('calculateFeeFromRule handles none, percentage, flat, percentage_plus_flat, and fee cap', () => {
  const noneRule: ProcessingFeeRule = { mode: 'none', percentageRate: 2, flatFeeAmount: 50, feeCap: 100 };
  assert.equal(calculateFeeFromRule(noneRule, 50000), 0);

  const pctCapped: ProcessingFeeRule = { mode: 'percentage', percentageRate: 1.5, flatFeeAmount: 0, feeCap: 1200 };
  assert.equal(calculateFeeFromRule(pctCapped, 20000), 300);
  assert.equal(calculateFeeFromRule(pctCapped, 200000), 1200);

  const flatRule: ProcessingFeeRule = { mode: 'flat', percentageRate: 0, flatFeeAmount: 75, feeCap: null };
  assert.equal(calculateFeeFromRule(flatRule, 1500), 75);

  const comboRule: ProcessingFeeRule = { mode: 'percentage_plus_flat', percentageRate: 2.9, flatFeeAmount: 0.3, feeCap: null };
  assert.equal(calculateFeeFromRule(comboRule, 100), 3.2);

  assert.equal(formatFeeRuleSummary(pctCapped), '1.5% (cap 1200)');
});

test('resolveRailProcessingFee applies Nigeria rail rules and global adapter rules', () => {
  assert.equal(resolveRailProcessingFee('cash', 50000), 0);
  assert.equal(resolveRailProcessingFee('bank_transfer', 23400), 50);
  assert.equal(resolveRailProcessingFee('bank_transfer', 8000), 0);
  assert.equal(resolveRailProcessingFee('moniepoint_pos', 32000), 160);
  assert.equal(resolveRailProcessingFee('opay_pos', 450000), 1000);
  assert.equal(resolveRailProcessingFee('stripe_card', 100), 3.2);
});

test('resolveConfiguredOrderFee prioritizes manual override > terminal/bank rule > payment rail rule', () => {
  const bankAccounts: BankAccount[] = [
    {
      id: 'ba-1',
      businessId: 'biz-1',
      branchId: 'ikeja',
      label: 'GTB Transfer',
      bankName: 'GTBank',
      accountNumber: '0142891033',
      accountName: 'Store Ltd',
      currencyCode: 'NGN',
      isDefaultForTransfers: true,
      active: true,
      feeRule: { mode: 'flat', percentageRate: 0, flatFeeAmount: 100, feeCap: null },
    },
  ];
  const posTerminals: POSTerminal[] = [
    {
      id: 'term-1',
      businessId: 'biz-1',
      branchId: 'ikeja',
      label: 'Moniepoint POS #1',
      provider: 'Moniepoint',
      terminalId: '2044MP01',
      settlementBankAccountId: 'ba-1',
      active: true,
      feeRule: { mode: 'percentage', percentageRate: 1.0, flatFeeAmount: 0, feeCap: 1500 },
    },
  ];

  const posOrder = makeBaseOrder({
    paymentMethod: 'moniepoint_pos',
    totalAmount: 50000,
    terminalId: '2044MP01',
    posFee: 250,
  });
  assert.equal(
    resolveConfiguredOrderFee({ order: posOrder, bankAccounts, posTerminals }).feeAmount,
    500
  );

  const transferOrder = makeBaseOrder({
    paymentMethod: 'bank_transfer',
    totalAmount: 25000,
    assignedBankAccountNumber: '0142891033',
    posFee: 50,
  });
  assert.equal(
    resolveConfiguredOrderFee({ order: transferOrder, bankAccounts, posTerminals }).feeAmount,
    100
  );

  const manualOverrideOrder = makeBaseOrder({
    ...posOrder,
    manualPosFeeOverride: 425.5,
  });
  const manualRes = resolveConfiguredOrderFee({ order: manualOverrideOrder, bankAccounts, posTerminals });
  assert.equal(manualRes.feeAmount, 425.5);
  assert.equal(manualRes.sourceKind, 'manual_entry');
});

test('computeBookkeepingPnlSummary applies configured rules, includes manual adjustments, and keeps True Net Profit synced', () => {
  const orders: Order[] = [
    makeBaseOrder({
      id: 'ord-1',
      receiptNumber: 'REC-1042',
      totalAmount: 23400,
      cogsAmount: 19000,
      paymentMethod: 'bank_transfer',
      posFee: 50,
      createdAt: 1700000010000,
    }),
    makeBaseOrder({
      id: 'ord-2',
      receiptNumber: 'REC-1039',
      totalAmount: 32000,
      cogsAmount: 26400,
      paymentMethod: 'opay_pos',
      posFee: 160,
      createdAt: 1700000020000,
    }),
    makeBaseOrder({
      id: 'ord-void',
      receiptNumber: 'REC-VOID',
      totalAmount: 50000,
      cogsAmount: 40000,
      paymentMethod: 'moniepoint_pos',
      posFee: 250,
      status: 'voided',
      refundStatus: 'voided',
      createdAt: 1700000030000,
    }),
  ];

  const expenses: OperatingExpense[] = [
    {
      id: 'exp-1',
      category: 'Fuel & Power',
      description: 'Generator diesel',
      amount: 1000,
      accountPaidFrom: 'Cash Drawer',
      date: 1700000040000,
      recordedBy: 'Admin',
      receiptNumber: 'EXP-1',
    },
    {
      id: 'exp-bank-fee',
      category: 'Others',
      customCategory: 'Bank & PSP Settlement Fees',
      description: 'Reconciled PSP batch fee variance',
      amount: 340.63,
      accountPaidFrom: 'Moniepoint MFB',
      date: 1700000050000,
      recordedBy: 'Owner',
      receiptNumber: 'BNK-STL-09',
    },
  ];

  const ledgerEntries: LedgerEntry[] = [
    {
      id: 'ledg-dup',
      date: 1700000010000,
      refId: 'FEE-REC-1042',
      description: 'Bank Transfer Processing Fee (REC-1042)',
      account: 'Primary Bank Account',
      type: 'pos_fee',
      debit: 50,
      credit: 0,
      netBalance: 100000,
    },
    {
      id: 'ledg-manual',
      date: 1700000060000,
      refId: 'ADJ-CARD-01',
      description: 'Manual Monthly Terminal Maintenance Charge',
      account: 'Primary Bank Account',
      type: 'pos_fee',
      debit: 125.5,
      credit: 0,
      netBalance: 99874.5,
      feeSource: 'manual_entry',
    },
  ];

  // Configure custom 1% rate for card_pos (32000 * 1% = 320 instead of 160) & ₦0 for bank_transfer
  const summary = computeBookkeepingPnlSummary({
    orders,
    expenses,
    ledgerEntries,
    paymentRailFeeRules: {
      card_pos: { mode: 'percentage', percentageRate: 1, flatFeeAmount: 0, feeCap: 1000 },
      bank_transfer: { mode: 'none', percentageRate: 0, flatFeeAmount: 0, feeCap: null },
    },
  });

  // Voided order excluded: grossRevenue = 23400 + 32000 = 55400, cogs = 45400, grossProfit = 10000
  assert.equal(summary.grossRevenue, 55400);
  assert.equal(summary.cogs, 45400);
  assert.equal(summary.grossProfit, 10000);

  // Fees: 0 (REC-1042 set to none) + 320 (REC-1039 at 1%) + 340.63 (bank variance) + 125.50 (manual) = 786.13
  assert.equal(summary.posFeeSubtotal, 320);
  assert.equal(summary.bankFeeSubtotal, 466.13);
  assert.equal(summary.posFees, 786.13);
  assert.equal(summary.configuredRuleFeeCount, 1);
  assert.equal(summary.manualOrReconciledFeeCount, 2);
  assert.equal(summary.kpiSourceLabel, 'Configured rules · Manual entries');

  // Operating expenses exclude bank/PSP fee so no double subtraction
  assert.equal(summary.operatingExpenses, 1000);

  // True Net Profit = 10000 - 786.13 - 1000 = 8213.87
  assert.equal(summary.netProfit, 8213.87);

  // Ledger reconciliation keeps manual entry, updates REC-1039 to 320, drops stale REC-1042 auto fee
  const unified = buildReconciledLedgerEntries(ledgerEntries, summary.feeBreakdown, orders);
  const feeRows = unified.filter((r) => r.type === 'pos_fee');
  assert.equal(feeRows.some((r) => r.refId === 'FEE-REC-1042'), false);
  assert.equal(
    roundCurrency2(feeRows.reduce((s, r) => s + r.debit, 0)),
    roundCurrency2(summary.posFees - 340.63 + 340.63)
  );
});

test('isCardAndBankFeeExpense matches bank reconciliation fee categories cleanly', () => {
  assert.equal(
    isCardAndBankFeeExpense({
      category: 'Others',
      customCategory: 'Bank & PSP Settlement Fees',
    }),
    true
  );
  assert.equal(
    isCardAndBankFeeExpense({
      category: 'Fuel & Power',
    }),
    false
  );
});
