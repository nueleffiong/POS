import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultCompensationProfile,
  buildDraftPayrollRun,
  buildPayrollBookkeepingExpensePayload,
  canManageHrPayroll,
  computePayrollLineTotals,
  generateBankPayoutCsv,
  getPayCadenceLabel,
  recalculatePayrollRunTotals,
  sumLineItems,
} from './hrPayrollLogic';
import type {
  StaffAdvanceOrDeduction,
  StaffCompensationProfile,
  StaffMember,
} from '../types/paysync';

const SAMPLE_STAFF: StaffMember[] = [
  {
    id: 'stf-1',
    name: 'Blessing Okon',
    role: 'cashier',
    branchId: 'ikeja',
    phone: '0803-441-2918',
    email: 'blessing@store.ng',
    pin: '1122',
    status: 'active',
    lastActive: 'Active now',
  },
  {
    id: 'stf-4',
    name: 'Babatunde Adeleke',
    role: 'manager',
    branchId: 'ikeja',
    phone: '0802-119-4829',
    email: 'babatunde@store.ng',
    pin: '4829',
    status: 'active',
    lastActive: 'Active now',
  },
  {
    id: 'stf-6',
    name: 'Kemi Adeyemi',
    role: 'hr_payroll',
    branchId: 'ikeja',
    phone: '0805-221-8891',
    email: 'kemi@store.ng',
    pin: '6677',
    status: 'active',
    lastActive: 'Active now',
  },
];

test('canManageHrPayroll strictly restricts HR & Payroll to Owner and Admin roles only', () => {
  assert.equal(canManageHrPayroll('owner'), true);
  assert.equal(canManageHrPayroll('paysyncos_internal_admin'), true);

  assert.equal(canManageHrPayroll('hr_payroll'), false);
  assert.equal(canManageHrPayroll('cashier'), false);
  assert.equal(canManageHrPayroll('supervisor'), false);
  assert.equal(canManageHrPayroll('manager'), false);
  assert.equal(canManageHrPayroll('stock_manager'), false);
  assert.equal(canManageHrPayroll('sales_agent'), false);
  assert.equal(canManageHrPayroll(null), false);
});

test('sumLineItems, getPayCadenceLabel, and computePayrollLineTotals calculate Net Pay safely', () => {
  assert.equal(getPayCadenceLabel('monthly'), 'Monthly');
  assert.equal(getPayCadenceLabel('bi_weekly'), 'Bi-Weekly');

  const allowanceSum = sumLineItems([
    { id: 'a1', label: 'Transport', amount: 15000.25 },
    { id: 'a2', label: 'Housing', amount: 25000.5 },
  ]);
  assert.equal(allowanceSum, 40000.75);

  const line = computePayrollLineTotals({
    basePay: 100000,
    allowanceItems: [
      { id: 'a1', label: 'Transport', amount: 15000 },
      { id: 'a2', label: 'Housing', amount: 10000 },
    ],
    deductionItems: [
      { id: 'd1', label: 'Mid-Month Advance', amount: 30000 },
      { id: 'd2', label: 'PAYE', amount: 5000 },
    ],
  });
  assert.equal(line.allowanceAmount, 25000);
  assert.equal(line.deductionAmount, 35000);
  assert.equal(line.netPay, 90000);

  // Never goes negative when deductions exceed gross earnings
  const clamped = computePayrollLineTotals({
    basePay: 50000,
    allowanceItems: [],
    deductionItems: [{ id: 'd1', label: 'Loan', amount: 80000 }],
  });
  assert.equal(clamped.netPay, 0);
});

test('buildDraftPayrollRun carries pending salary advances/deductions, recalculates totals, syncs Bookkeeping expense, and exports Bank CSV', () => {
  const profiles: StaffCompensationProfile[] = [
    {
      ...buildDefaultCompensationProfile(SAMPLE_STAFF[0], 'biz-1'),
      jobTitle: 'Lead Cashier',
      payCadence: 'monthly',
      basePay: 90000,
      allowanceItems: [
        { id: 'alw-1', label: 'Transport Allowance', amount: 10000 },
        { id: 'alw-2', label: 'Housing Allowance', amount: 5000 },
      ],
      fixedAllowance: 15000,
      bankName: 'Moniepoint MFB',
      accountNumber: '8093829104',
    },
    {
      ...buildDefaultCompensationProfile(SAMPLE_STAFF[1], 'biz-1'),
      jobTitle: 'Branch Manager',
      payCadence: 'bi_weekly',
      basePay: 200000,
      allowanceItems: [{ id: 'alw-3', label: 'Transport Allowance', amount: 25000 }],
      fixedAllowance: 25000,
      bankName: 'GTBank',
      accountNumber: '0123456789',
    },
  ];

  const advances: StaffAdvanceOrDeduction[] = [
    {
      id: 'adv-101',
      businessId: 'biz-1',
      branchId: 'ikeja',
      staffId: 'stf-1',
      staffName: 'Blessing Okon',
      kind: 'advance',
      label: 'Mid-month medical advance',
      amount: 12000,
      recordedDate: '2026-12-12',
      status: 'pending',
      createdBy: 'Chief Emeka Okafor',
      createdAt: 1700000000000,
    },
    {
      id: 'adv-102',
      businessId: 'biz-1',
      branchId: 'ikeja',
      staffId: 'stf-1',
      staffName: 'Blessing Okon',
      kind: 'advance',
      label: 'Prior settled advance',
      amount: 5000,
      recordedDate: '2026-11-15',
      status: 'applied',
      appliedPayrollRunId: 'payrun-old',
      createdBy: 'Chief Emeka Okafor',
      createdAt: 1699000000000,
    },
  ];

  const draft = buildDraftPayrollRun({
    id: 'payrun-dec-2026',
    businessId: 'biz-1',
    branchId: 'ikeja',
    payPeriodLabel: 'December 2026',
    payPeriodStart: '2026-12-01',
    payPeriodEnd: '2026-12-31',
    staffMembers: SAMPLE_STAFF.slice(0, 2),
    compensationProfiles: profiles,
    pendingAdvancesAndDeductions: advances,
  });

  assert.equal(draft.items.length, 2);
  // Blessing: 90,000 base + 15,000 allowances - 12,000 pending advance = 93,000
  assert.equal(draft.items[0].allowanceAmount, 15000);
  assert.equal(draft.items[0].deductionAmount, 12000);
  assert.deepEqual(draft.items[0].appliedAdvanceIds, ['adv-101']);
  assert.equal(draft.items[0].netPay, 93000);
  // Babatunde: 200,000 base + 25,000 allowances = 225,000
  assert.equal(draft.items[1].netPay, 225000);
  assert.equal(draft.totalBasePay, 290000);
  assert.equal(draft.totalAllowances, 40000);
  assert.equal(draft.totalDeductions, 12000);
  assert.equal(draft.totalNetPay, 318000);

  // Syncing again with the same existingRun should NOT double-apply adv-101
  const resynced = buildDraftPayrollRun({
    id: 'payrun-dec-2026',
    businessId: 'biz-1',
    branchId: 'ikeja',
    payPeriodLabel: 'December 2026',
    payPeriodStart: '2026-12-01',
    payPeriodEnd: '2026-12-31',
    staffMembers: SAMPLE_STAFF.slice(0, 2),
    compensationProfiles: profiles,
    pendingAdvancesAndDeductions: advances,
    existingRun: draft,
  });
  assert.equal(resynced.items[0].deductionAmount, 12000);
  assert.equal(resynced.totalNetPay, 318000);

  // Edit Blessing's allowances manually
  const adjusted = recalculatePayrollRunTotals({
    ...resynced,
    paymentReference: 'PAY-DEC2026-01',
    items: resynced.items.map((item, idx) =>
      idx === 0
        ? {
            ...item,
            allowanceItems: [
              ...item.allowanceItems,
              { id: 'alw-spot', label: 'Meal Stipend', amount: 5000 },
            ],
          }
        : item
    ),
  });
  assert.equal(adjusted.items[0].allowanceAmount, 20000);
  assert.equal(adjusted.items[0].netPay, 98000);
  assert.equal(adjusted.totalNetPay, 323000);

  const expense = buildPayrollBookkeepingExpensePayload({
    run: adjusted,
    accountPaidFrom: 'Primary Bank Account',
    recordedBy: 'Chief Emeka Okafor',
    currencyCode: 'NGN',
  });
  assert.equal(expense.category, 'Payroll & Staff Salaries');
  assert.equal(expense.status, 'paid');
  assert.equal(expense.linkedPayrollRunId, 'payrun-dec-2026');
  assert.equal(expense.amount, 323000);
  assert.equal(expense.receiptNumber, 'PAY-DEC2026-01');

  const csv = generateBankPayoutCsv(adjusted, 'Eko Mega Mart', 'NGN');
  assert.ok(csv.includes('Blessing Okon'));
  assert.ok(csv.includes('Moniepoint MFB'));
  assert.ok(csv.includes('8093829104'));
  assert.ok(csv.includes('323000.00'));
});

import {
  computeNigerianStatutoryDeductions,
  exportStaffRosterCsv,
  generateEmployeeImportTemplateCsv,
  isPosPinUniqueAmongActiveStaff,
  maskComplianceId,
  parseAndValidateEmployeeImportCsv,
} from './hrPayrollLogic';
import type { Branch } from '../types/paysync';

test('isPosPinUniqueAmongActiveStaff enforces 4-digit format and blocks duplicate active PINs', () => {
  assert.equal(
    isPosPinUniqueAmongActiveStaff({ pin: '123', staffMembers: SAMPLE_STAFF }).valid,
    false
  );
  const dup = isPosPinUniqueAmongActiveStaff({
    pin: '1122',
    staffMembers: SAMPLE_STAFF,
  });
  assert.equal(dup.valid, false);
  assert.equal(dup.conflictStaffName, 'Blessing Okon');

  // Same employee editing own profile is allowed
  assert.equal(
    isPosPinUniqueAmongActiveStaff({
      pin: '1122',
      staffMembers: SAMPLE_STAFF,
      excludeStaffId: 'stf-1',
    }).valid,
    true
  );

  // Fresh 4-digit PIN succeeds
  assert.equal(
    isPosPinUniqueAmongActiveStaff({
      pin: '8842',
      staffMembers: SAMPLE_STAFF,
    }).valid,
    true
  );
});

test('computeNigerianStatutoryDeductions computes PAYE, Pension 8%, and NHF 2.5% when enabled', () => {
  const result = computeNigerianStatutoryDeductions({
    basicSalary: 200000,
    housingAllowance: 30000,
    transportAllowance: 20000,
    applyPayeTax: true,
    applyPension: true,
    applyNhf: true,
  });
  // Pension = 8% of 250,000 = 20,000; NHF = 2.5% of 200,000 = 5,000; PAYE > 0
  assert.equal(result.pensionMonthly, 20000);
  assert.equal(result.nhfMonthly, 5000);
  assert.ok(result.payeMonthly > 0);
  assert.equal(
    result.totalStatutoryDeductions,
    result.payeMonthly + result.pensionMonthly + result.nhfMonthly
  );
  assert.equal(maskComplianceId('12345678901'), '•••••••8901');
});

test('generateEmployeeImportTemplateCsv, parseAndValidateEmployeeImportCsv, and exportStaffRosterCsv round-trip safely', () => {
  const branches: Branch[] = [
    {
      id: 'ikeja',
      name: 'Ikeja Supermarket (Main)',
      code: 'IKJ-01',
      type: 'supermarket',
      address: '14 Allen Ave',
      phone: '08030001111',
      managerName: 'Babatunde',
      activeCashiers: 2,
      terminalsCount: 2,
      dailyTarget: 1000000,
      accentColor: '#2563EB',
    },
    {
      id: 'alaba',
      name: 'Lekki & Alaba Flagship Hub',
      code: 'LEK-02',
      type: 'wholesale_depot',
      address: '24 Admiralty Way',
      phone: '08090002222',
      managerName: 'Emeka',
      activeCashiers: 2,
      terminalsCount: 2,
      dailyTarget: 2000000,
      accentColor: '#10B981',
    },
  ];

  const template = generateEmployeeImportTemplateCsv();
  const parsed = parseAndValidateEmployeeImportCsv({
    csvText: template,
    branches,
    existingStaff: SAMPLE_STAFF,
  });
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].valid, true);
  assert.equal(parsed[0].staff.name, 'Amina Yusuf');
  assert.equal(parsed[0].staff.branchId, 'ikeja');
  assert.equal(parsed[0].compensation.nubanVerified, true);
  assert.equal(parsed[1].valid, true);
  assert.equal(parsed[1].staff.branchId, 'alaba');

  // Duplicate PIN against existing staff should fail validation
  const badCsv = template.replace('4192', '1122');
  const parsedBad = parseAndValidateEmployeeImportCsv({
    csvText: badCsv,
    branches,
    existingStaff: SAMPLE_STAFF,
  });
  assert.equal(parsedBad[0].valid, false);
  assert.ok(parsedBad[0].errors.some((e) => e.includes('already assigned')));

  const rosterCsv = exportStaffRosterCsv({
    staffMembers: SAMPLE_STAFF,
    compensationProfiles: [],
    branches,
    businessName: 'Eko Mega Supermarket Ltd',
    currencyCode: 'NGN',
  });
  assert.ok(rosterCsv.includes('Blessing Okon'));
  assert.ok(rosterCsv.includes('Ikeja Supermarket (Main) (IKJ-01)'));
});

