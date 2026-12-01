import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldShowQsrOrderTypes,
  shouldShowPharmacyRx,
  deduplicatePosCategories,
  resolveCashierDefaultSettlement,
  buildReceiptReconciliationMeta,
  formatShiftSettlementPill,
  filterAndSummarizePosSalesForReconciliation,
} from './bankTerminalReconciliationLogic';
import type { BankAccount, Order, POSTerminal, StaffMember } from '../types/paysync';

const SAMPLE_ACCOUNTS: BankAccount[] = [
  {
    id: 'ba-1',
    businessId: 'biz-ekomega',
    branchId: 'ikeja',
    label: 'Main Counter Moniepoint',
    bankName: 'Moniepoint MFB',
    accountNumber: '8093829104',
    accountName: 'EkoMega Retail Ltd',
    currencyCode: 'NGN',
    isDefaultForTransfers: true,
    active: true,
  },
  {
    id: 'ba-2',
    businessId: 'biz-ekomega',
    branchId: 'ikeja',
    label: 'OPay Till #2',
    bankName: 'OPay Business',
    accountNumber: '6100442219',
    accountName: 'EkoMega Retail Ltd',
    currencyCode: 'NGN',
    isDefaultForTransfers: false,
    active: true,
  },
];

const SAMPLE_TERMINALS: POSTerminal[] = [
  {
    id: 'term-1',
    businessId: 'biz-ekomega',
    branchId: 'ikeja',
    label: 'Moniepoint POS #1',
    provider: 'Moniepoint',
    terminalId: '2044MP01',
    settlementBankAccountId: 'ba-1',
    defaultCashierId: 'stf-1',
    active: true,
  },
  {
    id: 'term-2',
    businessId: 'biz-ekomega',
    branchId: 'ikeja',
    label: 'OPay POS #2',
    provider: 'OPay',
    terminalId: '2044OP02',
    settlementBankAccountId: 'ba-2',
    defaultCashierId: 'stf-3',
    active: true,
  },
];

test('industry visibility guards hide QSR order types and Pharmacy Rx on wrong verticals', () => {
  assert.equal(shouldShowQsrOrderTypes('qsr_eatery'), true);
  assert.equal(shouldShowQsrOrderTypes('qsr_restaurant'), true);
  assert.equal(shouldShowQsrOrderTypes('supermarket'), false);
  assert.equal(shouldShowQsrOrderTypes('solar_energy'), false);

  assert.equal(shouldShowPharmacyRx('pharmacy'), true);
  assert.equal(shouldShowPharmacyRx('supermarket'), false);
  assert.equal(shouldShowPharmacyRx('hardware_building'), false);
});

test('deduplicatePosCategories removes overlapping Beverages variants and exact duplicates', () => {
  const deduped = deduplicatePosCategories(
    ['Beverages & Drinks', 'Beverages & Pantry', 'Groceries', 'groceries'],
    ['Beverages & Drinks', 'Personal Care', 'All']
  );
  assert.deepEqual(deduped, ['All', 'Beverages & Drinks', 'Groceries', 'Personal Care']);
});

test('resolveCashierDefaultSettlement prefers staff defaults then branch default account & assigned terminal', () => {
  const cashierWithExplicit: StaffMember = {
    id: 'stf-1',
    name: 'Blessing Okon',
    role: 'cashier',
    branchId: 'ikeja',
    phone: '0801',
    email: 'b@test.com',
    pin: '1234',
    status: 'active',
    lastActive: 'Now',
    defaultBankAccountId: 'ba-2',
    defaultPosTerminalId: 'term-1',
  };

  const res1 = resolveCashierDefaultSettlement({
    staffMember: cashierWithExplicit,
    bankAccounts: SAMPLE_ACCOUNTS,
    posTerminals: SAMPLE_TERMINALS,
    branchId: 'ikeja',
  });
  assert.equal(res1.bankAccount?.id, 'ba-2');
  assert.equal(res1.posTerminal?.id, 'term-1');

  const cashierWithoutDefaults: StaffMember = {
    ...cashierWithExplicit,
    id: 'stf-3',
    defaultBankAccountId: undefined,
    defaultPosTerminalId: undefined,
  };
  const res2 = resolveCashierDefaultSettlement({
    staffMember: cashierWithoutDefaults,
    bankAccounts: SAMPLE_ACCOUNTS,
    posTerminals: SAMPLE_TERMINALS,
    branchId: 'ikeja',
  });
  assert.equal(res2.bankAccount?.id, 'ba-1'); // Branch default for transfers
  assert.equal(res2.posTerminal?.id, 'term-2'); // Matched via terminal.defaultCashierId
});

test('buildReceiptReconciliationMeta stamps Transfer, Card/POS, and Split receipts but ignores Cash', () => {
  assert.equal(
    buildReceiptReconciliationMeta({
      paymentMethod: 'cash',
      bankAccount: SAMPLE_ACCOUNTS[0],
      posTerminal: SAMPLE_TERMINALS[0],
    }),
    undefined
  );

  const transferMeta = buildReceiptReconciliationMeta({
    paymentMethod: 'bank_transfer',
    bankAccount: SAMPLE_ACCOUNTS[0],
    posTerminal: SAMPLE_TERMINALS[0],
    transferRef: 'NIP-9981',
  });
  assert.equal(transferMeta?.bankAccountId, 'ba-1');
  assert.equal(transferMeta?.accountNumber, '8093829104');
  assert.equal(transferMeta?.transferRef, 'NIP-9981');
  assert.equal(transferMeta?.posTerminalId, undefined);

  const posMeta = buildReceiptReconciliationMeta({
    paymentMethod: 'moniepoint_pos',
    bankAccount: SAMPLE_ACCOUNTS[0],
    posTerminal: SAMPLE_TERMINALS[0],
  });
  assert.equal(posMeta?.posTerminalId, 'term-1');
  assert.equal(posMeta?.posTerminalCode, '2044MP01');
  assert.equal(posMeta?.bankAccountId, 'ba-1');
});

test('formatShiftSettlementPill displays clean bank suffix and terminal label', () => {
  const pill = formatShiftSettlementPill({
    fallbackAccount: SAMPLE_ACCOUNTS[0],
    fallbackTerminal: SAMPLE_TERMINALS[0],
  });
  assert.equal(pill, 'Moniepoint ···9104 · Moniepoint POS #1');
});

test('filterAndSummarizePosSalesForReconciliation filters accurately by Bank Account, POS Terminal, and Cashier', () => {
  const mockOrders: Order[] = [
    {
      id: 'o1',
      receiptNumber: 'REC-001',
      items: [],
      subtotal: 10000,
      vatAmount: 0,
      totalAmount: 10000,
      isVatApplied: false,
      paymentMethod: 'bank_transfer',
      status: 'paid',
      createdAt: Date.now(),
      cashierName: 'Blessing Okon',
      terminalId: 'MP-1',
      posFee: 0,
      netSettlement: 10000,
      cogsAmount: 7000,
      grossProfit: 3000,
      reconciliationMeta: {
        bankAccountId: 'ba-1',
        bankName: 'Moniepoint MFB',
        accountNumber: '8093829104',
        transferRef: 'TRF-100',
      },
    },
    {
      id: 'o2',
      receiptNumber: 'REC-002',
      items: [],
      subtotal: 25000,
      vatAmount: 0,
      totalAmount: 25000,
      isVatApplied: false,
      paymentMethod: 'opay_pos',
      status: 'paid',
      createdAt: Date.now(),
      cashierName: 'Chidi Obi',
      terminalId: '2044OP02',
      posFee: 100,
      netSettlement: 24900,
      cogsAmount: 18000,
      grossProfit: 7000,
      reconciliationMeta: {
        bankAccountId: 'ba-2',
        bankName: 'OPay Business',
        accountNumber: '6100442219',
        posTerminalId: 'term-2',
        posTerminalLabel: 'OPay POS #2',
        posTerminalCode: '2044OP02',
      },
    },
    {
      id: 'o3',
      receiptNumber: 'REC-003',
      items: [],
      subtotal: 5000,
      vatAmount: 0,
      totalAmount: 5000,
      isVatApplied: false,
      paymentMethod: 'cash',
      status: 'paid',
      createdAt: Date.now(),
      cashierName: 'Blessing Okon',
      terminalId: 'CASH',
      posFee: 0,
      netSettlement: 5000,
      cogsAmount: 3000,
      grossProfit: 2000,
    },
  ];

  const all = filterAndSummarizePosSalesForReconciliation({
    orders: mockOrders,
    bankAccounts: SAMPLE_ACCOUNTS,
    posTerminals: SAMPLE_TERMINALS,
    bankAccountId: 'all',
    posTerminalId: 'all',
    cashierName: 'all',
  });
  assert.equal(all.rows.length, 2); // Cash ignored
  assert.equal(all.totalExpectedPos, 35000);
  assert.equal(all.totalBankCredited, 34900);
  assert.equal(all.totalVariance, -100);

  const onlyOp2 = filterAndSummarizePosSalesForReconciliation({
    orders: mockOrders,
    bankAccounts: SAMPLE_ACCOUNTS,
    posTerminals: SAMPLE_TERMINALS,
    bankAccountId: 'all',
    posTerminalId: 'term-2',
    cashierName: 'all',
  });
  assert.equal(onlyOp2.rows.length, 1);
  assert.equal(onlyOp2.rows[0].receiptNumber, 'REC-002');
  assert.equal(onlyOp2.rows[0].cashierName, 'Chidi Obi');
});
