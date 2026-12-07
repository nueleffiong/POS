import type {
  OperatingExpense,
  PayCadence,
  PayrollLineAdjustmentItem,
  PayrollRun,
  PayrollRunItem,
  StaffAdvanceOrDeduction,
  StaffCompensationProfile,
  StaffMember,
  StaffRole,
} from '../types/paysync';
import { roundCurrency2 } from './bookkeepingFeesLogic';

export function canManageHrPayroll(role?: StaffRole | string | null): boolean {
  return role === 'owner' || role === 'paysyncos_internal_admin';
}

export function getPayCadenceLabel(cadence: PayCadence): string {
  return cadence === 'bi_weekly' ? 'Bi-Weekly' : 'Monthly';
}

export function getDefaultJobTitleForRole(role: StaffRole): string {
  switch (role) {
    case 'owner':
      return 'Store Owner / Director';
    case 'paysyncos_internal_admin':
      return 'Platform Administrator';
    case 'manager':
      return 'Branch Manager';
    case 'supervisor':
      return 'Shift Supervisor';
    case 'stock_manager':
      return 'Inventory & Stock Lead';
    case 'hr_payroll':
      return 'People Ops Coordinator';
    case 'cashier':
      return 'POS Cashier';
    case 'sales_agent':
      return 'Field Sales Representative';
    default:
      return 'Store Staff';
  }
}

export function sumLineItems(
  items: PayrollLineAdjustmentItem[] | undefined | null
): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  return roundCurrency2(
    items.reduce((sum, item) => sum + Math.max(0, Number(item?.amount) || 0), 0)
  );
}

export function computePayrollLineTotals(params: {
  basePay: number;
  allowanceItems?: PayrollLineAdjustmentItem[];
  allowanceAmount?: number;
  deductionItems?: PayrollLineAdjustmentItem[];
  deductionAmount?: number;
}): {
  allowanceAmount: number;
  deductionAmount: number;
  netPay: number;
} {
  const base = roundCurrency2(Math.max(0, Number(params.basePay) || 0));
  const allowanceAmount =
    params.allowanceItems !== undefined
      ? sumLineItems(params.allowanceItems)
      : roundCurrency2(Math.max(0, Number(params.allowanceAmount) || 0));
  const deductionAmount =
    params.deductionItems !== undefined
      ? sumLineItems(params.deductionItems)
      : roundCurrency2(Math.max(0, Number(params.deductionAmount) || 0));
  const netPay = Math.max(0, roundCurrency2(base + allowanceAmount - deductionAmount));

  return {
    allowanceAmount,
    deductionAmount,
    netPay,
  };
}

export function buildDefaultCompensationProfile(
  staff: StaffMember,
  businessId: string
): StaffCompensationProfile {
  const defaultsByRole: Record<
    StaffRole,
    { basePay: number; transport: number; housing: number; cadence: PayCadence }
  > = {
    owner: { basePay: 450000, transport: 30000, housing: 45000, cadence: 'monthly' },
    paysyncos_internal_admin: {
      basePay: 450000,
      transport: 30000,
      housing: 45000,
      cadence: 'monthly',
    },
    hr_payroll: { basePay: 220000, transport: 15000, housing: 20000, cadence: 'monthly' },
    manager: { basePay: 220000, transport: 15000, housing: 25000, cadence: 'monthly' },
    supervisor: { basePay: 145000, transport: 10000, housing: 15000, cadence: 'monthly' },
    stock_manager: { basePay: 135000, transport: 10000, housing: 10000, cadence: 'monthly' },
    cashier: { basePay: 85000, transport: 10000, housing: 5000, cadence: 'monthly' },
    sales_agent: { basePay: 75000, transport: 10000, housing: 5000, cadence: 'monthly' },
  };
  const preset = defaultsByRole[staff.role] || defaultsByRole.cashier;

  const allowanceItems: PayrollLineAdjustmentItem[] = [
    { id: `alw-tr-${staff.id}`, label: 'Transport Allowance', amount: preset.transport },
    { id: `alw-hs-${staff.id}`, label: 'Housing Allowance', amount: preset.housing },
  ];

  return {
    staffId: staff.id,
    businessId,
    branchId: staff.branchId,
    jobTitle: getDefaultJobTitleForRole(staff.role),
    payCadence: preset.cadence,
    basePay: preset.basePay,
    allowanceItems,
    fixedAllowance: sumLineItems(allowanceItems),
    defaultTaxOrDeduction: 0,
    bankName: 'GTBank',
    accountNumber: '',
    accountName: staff.name,
    updatedAt: Date.now(),
  };
}

export function formatBankDetailsSummary(
  profile: Pick<StaffCompensationProfile, 'bankName' | 'accountNumber'>
): string {
  const bank = (profile.bankName || '').trim();
  const acct = (profile.accountNumber || '').trim();
  if (!bank && !acct) return 'Bank details pending';
  if (!acct) return bank;
  const masked = acct.length > 4 ? `••••${acct.slice(-4)}` : acct;
  return `${bank || 'Bank'} · ${masked}`;
}

export function recalculatePayrollRunTotals(run: PayrollRun): PayrollRun {
  let totalBasePay = 0;
  let totalAllowances = 0;
  let totalDeductions = 0;
  let totalNetPay = 0;

  const updatedItems: PayrollRunItem[] = run.items.map((item) => {
    const cleanBase = roundCurrency2(Math.max(0, Number(item.basePay) || 0));
    const computed = computePayrollLineTotals({
      basePay: cleanBase,
      allowanceItems: item.allowanceItems,
      allowanceAmount: item.allowanceAmount,
      deductionItems: item.deductionItems,
      deductionAmount: item.deductionAmount,
    });

    totalBasePay = roundCurrency2(totalBasePay + cleanBase);
    totalAllowances = roundCurrency2(totalAllowances + computed.allowanceAmount);
    totalDeductions = roundCurrency2(totalDeductions + computed.deductionAmount);
    totalNetPay = roundCurrency2(totalNetPay + computed.netPay);

    return {
      ...item,
      basePay: cleanBase,
      allowanceAmount: computed.allowanceAmount,
      deductionAmount: computed.deductionAmount,
      netPay: computed.netPay,
    };
  });

  return {
    ...run,
    items: updatedItems,
    totalBasePay,
    totalAllowances,
    totalDeductions,
    totalNetPay,
  };
}

export function buildDraftPayrollRun(params: {
  id?: string;
  businessId: string;
  branchId: string;
  payPeriodLabel: string;
  payPeriodStart: string;
  payPeriodEnd: string;
  staffMembers: StaffMember[];
  compensationProfiles: StaffCompensationProfile[];
  pendingAdvancesAndDeductions: StaffAdvanceOrDeduction[];
  existingRun?: PayrollRun | null;
  nowMs?: number;
}): PayrollRun {
  const {
    id,
    businessId,
    branchId,
    payPeriodLabel,
    payPeriodStart,
    payPeriodEnd,
    staffMembers,
    compensationProfiles,
    pendingAdvancesAndDeductions,
    existingRun,
    nowMs = Date.now(),
  } = params;

  const eligibleStaff = staffMembers.filter(
    (staff) =>
      staff.status === 'active' &&
      staff.role !== 'sales_agent' &&
      staff.role !== 'paysyncos_internal_admin' &&
      (branchId === 'all' || staff.branchId === branchId)
  );

  const items: PayrollRunItem[] = eligibleStaff.map((staff) => {
    const profile =
      compensationProfiles.find(
        (p) => p.staffId === staff.id && p.businessId === businessId
      ) ||
      compensationProfiles.find((p) => p.staffId === staff.id) ||
      buildDefaultCompensationProfile(staff, businessId);

    const existingItem = existingRun?.items.find((i) => i.staffId === staff.id);

    const basePay = roundCurrency2(
      Math.max(0, Number(existingItem?.basePay ?? profile.basePay) || 0)
    );

    const allowanceItems: PayrollLineAdjustmentItem[] = Array.isArray(existingItem?.allowanceItems)
      ? existingItem.allowanceItems.map((a) => ({
          id: a.id,
          label: a.label,
          amount: roundCurrency2(Math.max(0, Number(a.amount) || 0)),
        }))
      : Array.isArray(profile.allowanceItems) && profile.allowanceItems.length > 0
      ? profile.allowanceItems.map((a) => ({
          id: `${a.id}-${nowMs}`,
          label: a.label,
          amount: roundCurrency2(Math.max(0, Number(a.amount) || 0)),
        }))
      : profile.fixedAllowance > 0
      ? [
          {
            id: `alw-${staff.id}-${nowMs}`,
            label: 'Monthly Allowance',
            amount: roundCurrency2(Math.max(0, Number(profile.fixedAllowance) || 0)),
          },
        ]
      : [];

    const deductionItems: PayrollLineAdjustmentItem[] = Array.isArray(existingItem?.deductionItems)
      ? existingItem.deductionItems.map((d) => ({
          id: d.id,
          label: d.label,
          amount: roundCurrency2(Math.max(0, Number(d.amount) || 0)),
        }))
      : profile.defaultTaxOrDeduction > 0
      ? [
          {
            id: `ded-def-${staff.id}`,
            label: 'Standard Deduction / PAYE',
            amount: roundCurrency2(Math.max(0, Number(profile.defaultTaxOrDeduction) || 0)),
          },
        ]
      : [];

    const appliedAdvanceIds = new Set<string>(existingItem?.appliedAdvanceIds || []);

    const pendingForStaff = pendingAdvancesAndDeductions.filter(
      (adv) =>
        adv.staffId === staff.id &&
        adv.businessId === businessId &&
        adv.status === 'pending'
    );

    for (const adv of pendingForStaff) {
      const advLineId = `adv-${adv.id}`;
      const alreadyIncluded =
        appliedAdvanceIds.has(adv.id) || deductionItems.some((d) => d.id === advLineId);
      if (!alreadyIncluded) {
        deductionItems.push({
          id: advLineId,
          label: `${adv.kind === 'advance' ? 'Salary Advance' : 'Deduction'}: ${adv.label}`,
          amount: roundCurrency2(Math.max(0, Number(adv.amount) || 0)),
        });
        appliedAdvanceIds.add(adv.id);
      }
    }

    const totals = computePayrollLineTotals({
      basePay,
      allowanceItems,
      deductionItems,
    });

    return {
      staffId: staff.id,
      staffName: staff.name,
      role: staff.role,
      jobTitle: profile.jobTitle?.trim() || getDefaultJobTitleForRole(staff.role),
      branchId: profile.branchId || staff.branchId,
      payCadence: profile.payCadence,
      basePay,
      allowanceItems,
      allowanceAmount: totals.allowanceAmount,
      deductionItems,
      deductionAmount: totals.deductionAmount,
      appliedAdvanceIds: Array.from(appliedAdvanceIds),
      netPay: totals.netPay,
      bankName: profile.bankName || '',
      accountNumber: profile.accountNumber || '',
      accountName: profile.accountName || staff.name,
      bankDetailsSummary: formatBankDetailsSummary(profile),
      notes: existingItem?.notes,
    };
  });

  const baseRun: PayrollRun = {
    id: id || existingRun?.id || `payrun-${nowMs}`,
    businessId,
    branchId,
    payPeriodLabel,
    payPeriodStart,
    payPeriodEnd,
    status: existingRun?.status || 'draft',
    items,
    totalBasePay: 0,
    totalAllowances: 0,
    totalDeductions: 0,
    totalNetPay: 0,
    accountPaidFrom: existingRun?.accountPaidFrom || 'Primary Bank Account',
    paymentReference: existingRun?.paymentReference,
    paidAt: existingRun?.paidAt,
    approvedBy: existingRun?.approvedBy,
    approvedAt: existingRun?.approvedAt,
    syncedExpenseId: existingRun?.syncedExpenseId,
    createdAt: existingRun?.createdAt || nowMs,
  };

  return recalculatePayrollRunTotals(baseRun);
}

export function buildPayrollBookkeepingExpensePayload(params: {
  run: PayrollRun;
  accountPaidFrom: string;
  recordedBy: string;
  currencyCode: string;
  taxMode?: 'inclusive' | 'exclusive';
}): Omit<OperatingExpense, 'id' | 'date'> {
  const { run, accountPaidFrom, recordedBy, currencyCode, taxMode = 'exclusive' } = params;
  const normalizedRef =
    run.paymentReference?.trim() || `PAY-${run.payPeriodStart.replace(/-/g, '')}`;
  return {
    category: 'Payroll & Staff Salaries',
    status: 'paid',
    linkedPayrollRunId: run.id,
    description: `Payroll Run (${run.payPeriodLabel}) · ${run.items.length} staff`,
    amount: roundCurrency2(Math.max(0, run.totalNetPay)),
    currencyCode,
    taxMode,
    accountPaidFrom: accountPaidFrom || 'Primary Bank Account',
    recordedBy: recordedBy || 'Owner',
    beneficiary: 'Store Staff Payroll',
    receiptNumber: normalizedRef,
    hasVatInvoice: false,
  };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateBankPayoutCsv(
  run: PayrollRun,
  businessName: string,
  currencyCode: string
): string {
  const headers = [
    'Business',
    'Pay Period',
    'Employee',
    'Role / Job Title',
    'Branch',
    'Pay Frequency',
    'Bank Name',
    'Account Number',
    'Account Name',
    'Base Salary',
    'Allowances',
    'Deductions / Advances',
    'Net Pay',
    'Currency',
    'Payment Reference',
    'Status',
  ];

  const rows = run.items.map((item) =>
    [
      businessName,
      run.payPeriodLabel,
      item.staffName,
      item.jobTitle,
      item.branchId,
      getPayCadenceLabel(item.payCadence),
      item.bankName,
      item.accountNumber,
      item.accountName,
      item.basePay.toFixed(2),
      item.allowanceAmount.toFixed(2),
      item.deductionAmount.toFixed(2),
      item.netPay.toFixed(2),
      currencyCode,
      run.paymentReference || '',
      run.status.toUpperCase(),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const summaryRow = [
    businessName,
    run.payPeriodLabel,
    'TOTAL PAYOUT',
    '',
    run.branchId,
    '',
    '',
    '',
    `${run.items.length} staff`,
    run.totalBasePay.toFixed(2),
    run.totalAllowances.toFixed(2),
    run.totalDeductions.toFixed(2),
    run.totalNetPay.toFixed(2),
    currencyCode,
    run.paymentReference || '',
    run.status.toUpperCase(),
  ]
    .map(escapeCsvCell)
    .join(',');

  return [headers.map(escapeCsvCell).join(','), ...rows, summaryRow].join('\n');
}
