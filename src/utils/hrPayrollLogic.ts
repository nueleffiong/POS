import type {
  Branch,
  EmployeeDepartment,
  EmployeeDirectoryStatus,
  EmployeeEmploymentType,
  EmployeeGender,
  EmployeeHrDocumentItem,
  OperatingExpense,
  PayCadence,
  PayStructureMode,
  PayrollLineAdjustmentItem,
  PayrollRun,
  PayrollRunItem,
  StaffAdvanceOrDeduction,
  StaffCompensationProfile,
  StaffMember,
  StaffRole,
} from '../types/paysync';
import { roundCurrency2 } from './bookkeepingFeesLogic';
import {
  NIGERIAN_CBN_BANKS,
  findCbnBankByCodeOrName,
  isValidNubanDigits,
} from './mbiteNubanPayoutLogic';

export const EMPLOYEE_DEPARTMENTS: EmployeeDepartment[] = [
  'POS & Cashiers',
  'Inventory & Warehouse',
  'Accounts & Admin',
  'Management',
  'Security & Logistics',
];

export const EMPLOYEE_EMPLOYMENT_TYPES: EmployeeEmploymentType[] = [
  'Full-Time',
  'Shift / Part-Time',
  'Contract',
];

export const EMPLOYEE_STATUS_OPTIONS: Array<{
  value: EmployeeDirectoryStatus;
  label: string;
}> = [
  { value: 'active', label: 'Active' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'exited', label: 'Exited' },
];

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

export function getDefaultDepartmentForRole(role: StaffRole): EmployeeDepartment {
  switch (role) {
    case 'owner':
    case 'manager':
    case 'supervisor':
      return 'Management';
    case 'stock_manager':
      return 'Inventory & Warehouse';
    case 'hr_payroll':
      return 'Accounts & Admin';
    case 'cashier':
    default:
      return 'POS & Cashiers';
  }
}

export function buildDefaultHrDocuments(
  existing?: EmployeeHrDocumentItem[] | null
): EmployeeHrDocumentItem[] {
  const templates: Array<{
    key: EmployeeHrDocumentItem['key'];
    label: string;
  }> = [
    { key: 'offer_letter', label: 'Signed Offer Letter' },
    { key: 'government_id', label: 'Government ID' },
    { key: 'guarantor_form', label: 'Guarantor Form' },
  ];
  return templates.map((tpl) => {
    const found = Array.isArray(existing) ? existing.find((d) => d.key === tpl.key) : undefined;
    return (
      found || {
        id: `doc-${tpl.key}`,
        key: tpl.key,
        label: tpl.label,
        status: 'missing',
      }
    );
  });
}

export function maskComplianceId(raw?: string | null, visibleDigits = 4): string {
  const clean = (raw || '').replace(/\s+/g, '').trim();
  if (!clean) return '';
  if (clean.includes('•') || clean.includes('*')) return clean;
  if (clean.length <= visibleDigits) return clean;
  return `${'•'.repeat(Math.max(4, clean.length - visibleDigits))}${clean.slice(-visibleDigits)}`;
}

export function isPosPinUniqueAmongActiveStaff(params: {
  pin: string;
  staffMembers: StaffMember[];
  excludeStaffId?: string;
}): { valid: boolean; conflictStaffName?: string; error?: string } {
  const clean = (params.pin || '').trim();
  if (clean === '••••' && params.excludeStaffId) {
    const existing = params.staffMembers.find((s) => s.id === params.excludeStaffId);
    if (existing?.pinHash || /^\d{4}$/.test(existing?.pin || '')) {
      return { valid: true };
    }
  }
  if (!/^\d{4}$/.test(clean)) {
    return {
      valid: false,
      error: 'POS Register PIN must be exactly 4 numeric digits.',
    };
  }
  const conflict = params.staffMembers.find(
    (s) =>
      s.id !== params.excludeStaffId &&
      (s.status === 'active' || s.status === 'on_leave') &&
      s.pin === clean
  );
  if (conflict) {
    return {
      valid: false,
      conflictStaffName: conflict.name,
      error: `PIN ${clean} is already assigned to ${conflict.name}. Each active employee needs a unique 4-digit PIN.`,
    };
  }
  return { valid: true };
}

export function generateUniqueFourDigitPin(
  staffMembers: StaffMember[],
  excludeStaffId?: string
): string {
  const taken = new Set(
    staffMembers
      .filter(
        (s) =>
          s.id !== excludeStaffId &&
          (s.status === 'active' || s.status === 'on_leave') &&
          /^\d{4}$/.test(s.pin)
      )
      .map((s) => s.pin)
  );
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = String(1000 + Math.floor(Math.random() * 9000));
    if (!taken.has(candidate)) return candidate;
  }
  for (let code = 1001; code <= 9999; code += 1) {
    const candidate = String(code);
    if (!taken.has(candidate)) return candidate;
  }
  return '4092';
}

export function computeNigerianStatutoryDeductions(params: {
  basicSalary: number;
  housingAllowance?: number;
  transportAllowance?: number;
  applyPayeTax?: boolean;
  applyPension?: boolean;
  applyNhf?: boolean;
}): {
  payeMonthly: number;
  pensionMonthly: number;
  nhfMonthly: number;
  totalStatutoryDeductions: number;
} {
  const basic = Math.max(0, Number(params.basicSalary) || 0);
  const housing = Math.max(0, Number(params.housingAllowance) || 0);
  const transport = Math.max(0, Number(params.transportAllowance) || 0);
  const pensionable = basic + housing + transport;

  const pensionMonthly = params.applyPension ? roundCurrency2(pensionable * 0.08) : 0;
  const nhfMonthly = params.applyNhf ? roundCurrency2(basic * 0.025) : 0;

  let payeMonthly = 0;
  if (params.applyPayeTax && pensionable > 0) {
    const annualGross = pensionable * 12;
    const annualPensionAndNhf = (pensionMonthly + nhfMonthly) * 12;
    const cra = Math.max(200000, annualGross * 0.01) + annualGross * 0.2;
    const taxableIncome = Math.max(0, annualGross - cra - annualPensionAndNhf);

    if (taxableIncome <= 0) {
      payeMonthly = roundCurrency2((annualGross * 0.01) / 12);
    } else {
      const brackets: Array<[number, number]> = [
        [300000, 0.07],
        [300000, 0.11],
        [500000, 0.15],
        [500000, 0.19],
        [1600000, 0.21],
        [Number.POSITIVE_INFINITY, 0.24],
      ];
      let remaining = taxableIncome;
      let annualTax = 0;
      for (const [cap, rate] of brackets) {
        if (remaining <= 0) break;
        const slice = Math.min(remaining, cap);
        annualTax += slice * rate;
        remaining -= slice;
      }
      const minimumTax = annualGross * 0.01;
      payeMonthly = roundCurrency2(Math.max(annualTax, minimumTax) / 12);
    }
  }

  return {
    payeMonthly,
    pensionMonthly,
    nhfMonthly,
    totalStatutoryDeductions: roundCurrency2(payeMonthly + pensionMonthly + nhfMonthly),
  };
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
    jobTitle: staff.jobTitle || getDefaultJobTitleForRole(staff.role),
    payCadence: preset.cadence,
    payStructure: 'monthly_salary',
    basePay: preset.basePay,
    housingAllowance: preset.housing,
    transportAllowance: preset.transport,
    posSalesCommissionPercent: 0,
    applyPayeTax: false,
    applyPension: false,
    applyNhf: false,
    allowanceItems,
    fixedAllowance: sumLineItems(allowanceItems),
    defaultTaxOrDeduction: 0,
    bankCode: '058',
    bankName: 'GTBank',
    accountNumber: '',
    accountName: staff.name,
    nubanVerified: false,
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

export function resolveEmployeeNubanSandboxPreview(params: {
  bankCodeOrName: string;
  accountNumber: string;
  employeeName?: string;
}): {
  ok: boolean;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  error?: string;
} {
  const cleanAcc = (params.accountNumber || '').replace(/\D/g, '').slice(0, 10);
  const bank =
    findCbnBankByCodeOrName(params.bankCodeOrName) ||
    NIGERIAN_CBN_BANKS[0];

  if (!isValidNubanDigits(cleanAcc)) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: cleanAcc,
      accountName: '',
      error: 'Enter a valid 10-digit NUBAN account number.',
    };
  }

  if (/^(\d)\1{9}$/.test(cleanAcc)) {
    return {
      ok: false,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: cleanAcc,
      accountName: '',
      error: `Account ${cleanAcc} could not be resolved at ${bank.shortName}.`,
    };
  }

  const cleanEmp = (params.employeeName || '').trim().toUpperCase();
  if (cleanEmp) {
    return {
      ok: true,
      bankCode: bank.code,
      bankName: bank.name,
      accountNumber: cleanAcc,
      accountName: cleanEmp,
    };
  }

  const firstPool = ['CHUKWUMA', 'OLUWASEUN', 'AMAKA', 'YUSUF', 'IFEANYI', 'FOLASHADE', 'NGOZI'];
  const lastPool = ['OKAFOR', 'ADEYEMI', 'BELLO', 'EZEOBI', 'BAKARE', 'IBRAHIM', 'OKON'];
  const seed = parseInt(cleanAcc.slice(-4), 10) || 17;
  return {
    ok: true,
    bankCode: bank.code,
    bankName: bank.name,
    accountNumber: cleanAcc,
    accountName: `${firstPool[seed % firstPool.length]} ${lastPool[seed % lastPool.length]}`,
  };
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

    const computedMonthlyBase =
      profile.payStructure === 'daily_shift_rate'
        ? roundCurrency2(Math.max(0, Number(profile.basePay) || 0) * 22)
        : roundCurrency2(Math.max(0, Number(profile.basePay) || 0));

    const basePay = roundCurrency2(
      Math.max(0, Number(existingItem?.basePay ?? computedMonthlyBase) || 0)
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

    const statutory = computeNigerianStatutoryDeductions({
      basicSalary: computedMonthlyBase,
      housingAllowance: profile.housingAllowance,
      transportAllowance: profile.transportAllowance,
      applyPayeTax: profile.applyPayeTax,
      applyPension: profile.applyPension,
      applyNhf: profile.applyNhf,
    });

    const deductionItems: PayrollLineAdjustmentItem[] = Array.isArray(existingItem?.deductionItems)
      ? existingItem.deductionItems.map((d) => ({
          id: d.id,
          label: d.label,
          amount: roundCurrency2(Math.max(0, Number(d.amount) || 0)),
        }))
      : [
          ...(statutory.payeMonthly > 0
            ? [{ id: `ded-paye-${staff.id}`, label: 'PAYE Tax', amount: statutory.payeMonthly }]
            : []),
          ...(statutory.pensionMonthly > 0
            ? [
                {
                  id: `ded-pen-${staff.id}`,
                  label: 'Pension (8% Employee)',
                  amount: statutory.pensionMonthly,
                },
              ]
            : []),
          ...(statutory.nhfMonthly > 0
            ? [
                {
                  id: `ded-nhf-${staff.id}`,
                  label: 'NHF Contribution (2.5%)',
                  amount: statutory.nhfMonthly,
                },
              ]
            : []),
          ...(profile.defaultTaxOrDeduction > 0
            ? [
                {
                  id: `ded-def-${staff.id}`,
                  label: 'Standard Deduction / PAYE',
                  amount: roundCurrency2(Math.max(0, Number(profile.defaultTaxOrDeduction) || 0)),
                },
              ]
            : []),
        ];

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
      jobTitle: profile.jobTitle?.trim() || staff.jobTitle || getDefaultJobTitleForRole(staff.role),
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

// ============================================================================
// BULK CSV EMPLOYEE IMPORT & DIRECTORY EXPORT
// ============================================================================

export function parseCsvLineCells(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export interface ParsedEmployeeImportRow {
  rowNumber: number;
  valid: boolean;
  errors: string[];
  staff: Omit<StaffMember, 'id' | 'lastActive'>;
  compensation: Omit<StaffCompensationProfile, 'staffId' | 'businessId' | 'updatedAt'>;
}

export function generateEmployeeImportTemplateCsv(): string {
  const headers = [
    'Full Name',
    'Email',
    'Phone',
    'Gender',
    'Date Of Birth',
    'Residential Address',
    'Job Title',
    'Department',
    'Branch Code',
    'Employment Type',
    'Hire Date',
    'Status',
    'RBAC Role',
    'POS PIN',
    'Pay Structure',
    'Base Salary',
    'Housing Allowance',
    'Transport Allowance',
    'POS Commission %',
    'Apply PAYE',
    'Apply Pension',
    'Apply NHF',
    'Bank Name',
    'Account Number (10-digit NUBAN)',
    'Account Name',
    'Emergency Contact Name',
    'Emergency Relationship',
    'Emergency Phone',
  ];

  const sampleRows = [
    [
      'Amina Yusuf',
      'amina.yusuf@ekomega.ng',
      '08035519201',
      'Female',
      '1996-04-12',
      '22 Toyin Street, Ikeja, Lagos',
      'Senior POS Cashier',
      'POS & Cashiers',
      'IKJ-01',
      'Full-Time',
      '2026-01-15',
      'active',
      'cashier',
      '4192',
      'monthly_salary',
      '95000',
      '10000',
      '15000',
      '0.5',
      'yes',
      'yes',
      'no',
      'GTBank (Guaranty Trust Bank)',
      '0123456791',
      'AMINA YUSUF',
      'Ibrahim Yusuf',
      'Spouse',
      '08023341122',
    ],
    [
      'Tunde Balogun',
      'tunde.balogun@ekomega.ng',
      '08124490122',
      'Male',
      '1993-09-23',
      '11 Admiralty Road, Lekki, Lagos',
      'Warehouse Dispatch Supervisor',
      'Inventory & Warehouse',
      'LEK-02',
      'Full-Time',
      '2026-02-01',
      'active',
      'stock_manager',
      '8412',
      'monthly_salary',
      '155000',
      '20000',
      '15000',
      '0',
      'yes',
      'yes',
      'yes',
      'Moniepoint MFB',
      '8093829199',
      'TUNDE BALOGUN',
      'Sadiq Balogun',
      'Brother',
      '08059918822',
    ],
  ];

  return [
    headers.map(escapeCsvCell).join(','),
    ...sampleRows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\n');
}

function normalizeHeaderKey(header: string): string {
  return header
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseBoolFlag(raw: string): boolean {
  const clean = (raw || '').trim().toLowerCase();
  return clean === 'yes' || clean === 'true' || clean === '1' || clean === 'y';
}

function normalizeDepartment(raw: string, role: StaffRole): EmployeeDepartment {
  const clean = (raw || '').trim().toLowerCase();
  const exact = EMPLOYEE_DEPARTMENTS.find((d) => d.toLowerCase() === clean);
  if (exact) return exact;
  if (clean.includes('inventory') || clean.includes('warehouse') || clean.includes('stock')) {
    return 'Inventory & Warehouse';
  }
  if (clean.includes('account') || clean.includes('admin') || clean.includes('hr')) {
    return 'Accounts & Admin';
  }
  if (clean.includes('manage')) return 'Management';
  if (clean.includes('security') || clean.includes('logistic')) return 'Security & Logistics';
  if (clean.includes('pos') || clean.includes('cashier')) return 'POS & Cashiers';
  return getDefaultDepartmentForRole(role);
}

function normalizeRole(raw: string): StaffRole {
  const clean = (raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (
    clean === 'cashier' ||
    clean === 'supervisor' ||
    clean === 'manager' ||
    clean === 'stock_manager' ||
    clean === 'hr_payroll' ||
    clean === 'owner'
  ) {
    return clean;
  }
  if (clean.includes('super')) return 'supervisor';
  if (clean.includes('branch_manager') || clean.includes('manager')) return 'manager';
  if (clean.includes('stock') || clean.includes('inventory')) return 'stock_manager';
  if (clean.includes('hr') || clean.includes('payroll')) return 'hr_payroll';
  return 'cashier';
}

function normalizeStatus(raw: string): EmployeeDirectoryStatus {
  const clean = (raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (clean === 'active' || clean === 'on_leave' || clean === 'suspended' || clean === 'exited') {
    return clean;
  }
  if (clean.includes('leave')) return 'on_leave';
  if (clean.includes('suspend')) return 'suspended';
  if (clean.includes('exit') || clean.includes('terminat')) return 'exited';
  return 'active';
}

function normalizeEmploymentType(raw: string): EmployeeEmploymentType {
  const clean = (raw || '').trim().toLowerCase();
  if (clean.includes('shift') || clean.includes('part')) return 'Shift / Part-Time';
  if (clean.includes('contract')) return 'Contract';
  return 'Full-Time';
}

function normalizeGender(raw: string): EmployeeGender | undefined {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return undefined;
  if (clean === 'male' || clean === 'm') return 'Male';
  if (clean === 'female' || clean === 'f') return 'Female';
  if (clean.includes('prefer')) return 'Prefer not to say';
  return 'Other';
}

export function parseAndValidateEmployeeImportCsv(params: {
  csvText: string;
  branches: Branch[];
  existingStaff: StaffMember[];
}): ParsedEmployeeImportRow[] {
  const lines = (params.csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) return [];

  const headerCells = parseCsvLineCells(lines[0]).map(normalizeHeaderKey);
  const colIndex = (...aliases: string[]): number =>
    headerCells.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const idxName = colIndex('fullname', 'name', 'employeename');
  const idxEmail = colIndex('email');
  const idxPhone = colIndex('phone', 'phonenumber');
  const idxGender = colIndex('gender');
  const idxDob = colIndex('dateofbirth', 'dob');
  const idxAddress = colIndex('residentialaddress', 'address');
  const idxJobTitle = colIndex('jobtitle', 'title');
  const idxDept = colIndex('department', 'dept');
  const idxBranch = colIndex('branchcode', 'branchid', 'branch');
  const idxEmpType = colIndex('employmenttype');
  const idxHireDate = colIndex('hiredate');
  const idxStatus = colIndex('status');
  const idxRole = colIndex('rbacrole', 'role');
  const idxPin = colIndex('pospin', 'pin');
  const idxPayStruct = colIndex('paystructure');
  const idxBase = colIndex('basesalary', 'basepay', 'salary');
  const idxHousing = colIndex('housing');
  const idxTransport = colIndex('transport');
  const idxCommission = colIndex('commission');
  const idxPaye = colIndex('applypaye', 'paye');
  const idxPension = colIndex('applypension', 'pension');
  const idxNhf = colIndex('applynhf', 'nhf');
  const idxBank = colIndex('bankname', 'bank');
  const idxAccNum = colIndex('accountnumber', 'nuban');
  const idxAccName = colIndex('accountname');
  const idxEmergName = colIndex('emergencycontactname', 'emergencyname');
  const idxEmergRel = colIndex('emergencyrelationship', 'relationship');
  const idxEmergPhone = colIndex('emergencyphone');

  const seenPinsInBatch = new Set<string>();
  const results: ParsedEmployeeImportRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLineCells(lines[i]);
    const getCell = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');

    const fullName = getCell(idxName);
    const email = getCell(idxEmail);
    const phone = getCell(idxPhone);
    const gender = normalizeGender(getCell(idxGender));
    const dateOfBirth = getCell(idxDob);
    const residentialAddress = getCell(idxAddress);
    const role = normalizeRole(getCell(idxRole));
    const jobTitle = getCell(idxJobTitle) || getDefaultJobTitleForRole(role);
    const department = normalizeDepartment(getCell(idxDept), role);
    const rawBranch = getCell(idxBranch);
    const employmentType = normalizeEmploymentType(getCell(idxEmpType));
    const hireDate = getCell(idxHireDate) || new Date().toISOString().slice(0, 10);
    const status = normalizeStatus(getCell(idxStatus));
    const rawPin = getCell(idxPin).replace(/\D/g, '').slice(0, 4);

    const rawPayStructure = getCell(idxPayStruct).toLowerCase();
    const payStructure: PayStructureMode = rawPayStructure.includes('daily')
      ? 'daily_shift_rate'
      : 'monthly_salary';
    const basePay = roundCurrency2(Math.max(0, Number(getCell(idxBase).replace(/,/g, '')) || 0));
    const housingAllowance = roundCurrency2(
      Math.max(0, Number(getCell(idxHousing).replace(/,/g, '')) || 0)
    );
    const transportAllowance = roundCurrency2(
      Math.max(0, Number(getCell(idxTransport).replace(/,/g, '')) || 0)
    );
    const posSalesCommissionPercent = Math.max(
      0,
      Number(getCell(idxCommission).replace(/%/g, '')) || 0
    );
    const applyPayeTax = parseBoolFlag(getCell(idxPaye));
    const applyPension = parseBoolFlag(getCell(idxPension));
    const applyNhf = parseBoolFlag(getCell(idxNhf));

    const rawBank = getCell(idxBank);
    const matchedBank = findCbnBankByCodeOrName(rawBank);
    const bankName = matchedBank?.name || rawBank || 'GTBank (Guaranty Trust Bank)';
    const bankCode = matchedBank?.code || '058';
    const rawAccNum = getCell(idxAccNum).replace(/\D/g, '');
    const rawAccName = getCell(idxAccName);

    const emergencyContactName = getCell(idxEmergName);
    const emergencyContactRelationship = getCell(idxEmergRel);
    const emergencyContactPhone = getCell(idxEmergPhone);

    const errors: string[] = [];

    if (!fullName) errors.push('Full Name is required.');
    if (!phone && !email) errors.push('Provide at least a Phone Number or Email.');

    const matchedBranch =
      params.branches.find(
        (b) =>
          b.id.toLowerCase() === rawBranch.toLowerCase() ||
          b.code.toLowerCase() === rawBranch.toLowerCase() ||
          b.name.toLowerCase() === rawBranch.toLowerCase()
      ) || params.branches[0];

    if (rawBranch && !params.branches.some(
      (b) =>
        b.id.toLowerCase() === rawBranch.toLowerCase() ||
        b.code.toLowerCase() === rawBranch.toLowerCase() ||
        b.name.toLowerCase() === rawBranch.toLowerCase()
    )) {
      errors.push(`Branch "${rawBranch}" was not found.`);
    }

    if (!/^\d{4}$/.test(rawPin)) {
      errors.push('POS PIN must be 4 numeric digits.');
    } else if (seenPinsInBatch.has(rawPin)) {
      errors.push(`Duplicate POS PIN ${rawPin} inside CSV batch.`);
    } else {
      const pinCheck = isPosPinUniqueAmongActiveStaff({
        pin: rawPin,
        staffMembers: params.existingStaff,
      });
      if (!pinCheck.valid && pinCheck.error) {
        errors.push(pinCheck.error);
      }
    }

    let nubanVerified = false;
    let resolvedAccName = rawAccName || fullName.toUpperCase();
    if (rawAccNum) {
      if (!isValidNubanDigits(rawAccNum)) {
        errors.push('Account Number must be exactly 10 digits (NUBAN).');
      } else {
        const preview = resolveEmployeeNubanSandboxPreview({
          bankCodeOrName: bankCode || bankName,
          accountNumber: rawAccNum,
          employeeName: fullName,
        });
        nubanVerified = preview.ok;
        if (!rawAccName && preview.accountName) {
          resolvedAccName = preview.accountName;
        }
      }
    }

    if (rawPin && /^\d{4}$/.test(rawPin)) {
      seenPinsInBatch.add(rawPin);
    }

    const allowanceItems: PayrollLineAdjustmentItem[] = [
      ...(transportAllowance > 0
        ? [{ id: `alw-tr-csv-${i}`, label: 'Transport Allowance', amount: transportAllowance }]
        : []),
      ...(housingAllowance > 0
        ? [{ id: `alw-hs-csv-${i}`, label: 'Housing Allowance', amount: housingAllowance }]
        : []),
    ];

    results.push({
      rowNumber: i + 1,
      valid: errors.length === 0,
      errors,
      staff: {
        name: fullName,
        role,
        branchId: matchedBranch?.id || 'ikeja',
        phone: phone || '0800-000-0000',
        email:
          email ||
          `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@store.ng`,
        pin: rawPin || '0000',
        status,
        gender,
        dateOfBirth: dateOfBirth || undefined,
        residentialAddress: residentialAddress || undefined,
        emergencyContactName: emergencyContactName || undefined,
        emergencyContactRelationship: emergencyContactRelationship || undefined,
        emergencyContactPhone: emergencyContactPhone || undefined,
        guarantorVerified: Boolean(emergencyContactName && emergencyContactPhone),
        jobTitle,
        department,
        employmentType,
        hireDate,
        hrDocuments: buildDefaultHrDocuments(),
      },
      compensation: {
        branchId: matchedBranch?.id || 'ikeja',
        jobTitle,
        payCadence: 'monthly',
        payStructure,
        basePay,
        housingAllowance,
        transportAllowance,
        posSalesCommissionPercent,
        applyPayeTax,
        applyPension,
        applyNhf,
        allowanceItems,
        fixedAllowance: sumLineItems(allowanceItems),
        defaultTaxOrDeduction: 0,
        bankCode,
        bankName,
        accountNumber: rawAccNum,
        accountName: resolvedAccName,
        nubanVerified,
        nubanVerifiedAt: nubanVerified ? new Date().toISOString().slice(0, 10) : undefined,
      },
    });
  }

  return results;
}

export function exportStaffRosterCsv(params: {
  staffMembers: StaffMember[];
  compensationProfiles: StaffCompensationProfile[];
  branches: Branch[];
  businessName: string;
  currencyCode: string;
}): string {
  const headers = [
    'Business',
    'Employee Name',
    'Job Title',
    'Department',
    'Primary Branch',
    'Employment Type',
    'Status',
    'RBAC Role',
    'POS PIN',
    'Email',
    'Phone',
    'Pay Structure',
    'Base Pay',
    'Housing Allowance',
    'Transport Allowance',
    'POS Commission %',
    'Currency',
    'Bank Name',
    'Account Number',
    'Account Name',
    'NUBAN Verified',
    'Emergency Contact',
    'Emergency Phone',
    'Tax ID (TIN)',
    'Pension PFA',
    'RSA PIN',
    'HR Documents Uploaded',
  ];

  const rows = params.staffMembers.map((staff) => {
    const profile =
      params.compensationProfiles.find((p) => p.staffId === staff.id) ||
      buildDefaultCompensationProfile(staff, staff.businessId || '');
    const branch = params.branches.find((b) => b.id === (profile.branchId || staff.branchId));
    const docsUploaded = buildDefaultHrDocuments(staff.hrDocuments).filter(
      (d) => d.status === 'uploaded'
    ).length;

    return [
      params.businessName,
      staff.name,
      profile.jobTitle || staff.jobTitle || getDefaultJobTitleForRole(staff.role),
      staff.department || getDefaultDepartmentForRole(staff.role),
      branch ? `${branch.name} (${branch.code})` : staff.branchId,
      staff.employmentType || 'Full-Time',
      staff.status,
      staff.role,
      staff.pinHash ? '•••• (Hashed)' : '••••',
      staff.email,
      staff.phone,
      profile.payStructure === 'daily_shift_rate' ? 'Daily Shift Rate' : 'Monthly Salary',
      profile.basePay.toFixed(2),
      (profile.housingAllowance ?? 0).toFixed(2),
      (profile.transportAllowance ?? 0).toFixed(2),
      String(profile.posSalesCommissionPercent ?? 0),
      params.currencyCode,
      profile.bankName || '',
      profile.accountNumber || '',
      profile.accountName || staff.name,
      profile.nubanVerified ? 'YES' : 'NO',
      staff.emergencyContactName || '',
      staff.emergencyContactPhone || '',
      staff.taxId || '',
      staff.pensionPfa || '',
      staff.rsaPin || '',
      `${docsUploaded}/3`,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
