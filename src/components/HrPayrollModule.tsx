import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import type {
  EmployeeDepartment,
  EmployeeDirectoryStatus,
  EmployeeEmploymentType,
  EmployeeGender,
  EmployeeHrDocumentItem,
  PayCadence,
  PayStructureMode,
  PayrollLineAdjustmentItem,
  PayrollRun,
  PayrollRunItem,
  StaffMember,
  StaffRole,
} from '../types/paysync';
import {
  EMPLOYEE_DEPARTMENTS,
  EMPLOYEE_EMPLOYMENT_TYPES,
  EMPLOYEE_STATUS_OPTIONS,
  buildDefaultCompensationProfile,
  buildDefaultHrDocuments,
  canManageHrPayroll,
  computeNigerianStatutoryDeductions,
  computePayrollLineTotals,
  exportStaffRosterCsv,
  generateBankPayoutCsv,
  generateEmployeeImportTemplateCsv,
  generateUniqueFourDigitPin,
  getDefaultDepartmentForRole,
  getDefaultJobTitleForRole,
  getPayCadenceLabel,
  isPosPinUniqueAmongActiveStaff,
  maskComplianceId,
  parseAndValidateEmployeeImportCsv,
  resolveEmployeeNubanSandboxPreview,
  sumLineItems,
} from '../utils/hrPayrollLogic';
import {
  NIGERIAN_CBN_BANKS,
  findCbnBankByCodeOrName,
  isValidNubanDigits,
} from '../utils/mbiteNubanPayoutLogic';
import { getReceiptPrintPageCssRule, triggerIsolatedDomPrint } from '../utils/printIsolation';

type HrTab = 'payroll' | 'roster';
type EmployeeDrawerTab = 'personal' | 'job_pos' | 'comp_bank' | 'compliance_docs';

interface EmployeeDrawerFormState {
  id?: string;
  // Tab 1: Personal & Emergency
  name: string;
  email: string;
  phone: string;
  gender: EmployeeGender;
  dateOfBirth: string;
  residentialAddress: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhone: string;
  guarantorVerified: boolean;
  // Tab 2: Job, Branch & POS Access
  jobTitle: string;
  department: EmployeeDepartment;
  branchId: string;
  secondaryBranchId: string;
  employmentType: EmployeeEmploymentType;
  hireDate: string;
  status: EmployeeDirectoryStatus;
  role: StaffRole;
  pin: string;
  // Tab 3: Compensation & Bank Payout
  payStructure: PayStructureMode;
  payCadence: PayCadence;
  basePay: string;
  housingAllowance: string;
  transportAllowance: string;
  posSalesCommissionPercent: string;
  applyPayeTax: boolean;
  applyPension: boolean;
  applyNhf: boolean;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  nubanVerified: boolean;
  nubanVerifiedAt?: string;
  // Tab 4: Compliance & Docs
  ninInput: string;
  bvnInput: string;
  taxId: string;
  pensionPfa: string;
  rsaPin: string;
  hrDocuments: EmployeeHrDocumentItem[];
}

export const HrPayrollModule: React.FC = () => {
  const {
    currentUser,
    activeBusiness,
    activeCurrencyCode,
    branches,
    staffMembers,
    bankAccounts,
    expenses,
    formatAmount,
    navigateTo,
    hrCompensationProfiles,
    upsertStaffCompensationProfile,
    staffAdvancesAndDeductions,
    recordStaffAdvanceOrDeduction,
    deleteStaffAdvanceOrDeduction,
    payrollRuns,
    createOrRefreshPayrollRun,
    updatePayrollRunItem,
    approvePayrollRun,
    markPayrollRunPaid,
    deletePayrollRun,
    saveEmployeeRecord,
    bulkImportEmployees,
  } = usePaySync();

  const hasAccess = canManageHrPayroll(currentUser?.role);

  const [activeTab, setActiveTab] = useState<HrTab>('payroll');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [rosterSearch, setRosterSearch] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  // New Payroll Run modal
  const [newRunModalOpen, setNewRunModalOpen] = useState(false);
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonthPrefix = todayIso.slice(0, 7);
  const currentMonthLabel = new Date().toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const lastDayOfCurrentMonth = String(
    new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()
  ).padStart(2, '0');

  const [newRunForm, setNewRunForm] = useState({
    branchId: 'all',
    payPeriodLabel: currentMonthLabel,
    payPeriodStart: `${currentMonthPrefix}-01`,
    payPeriodEnd: `${currentMonthPrefix}-${lastDayOfCurrentMonth}`,
  });

  // Compensation editor modal
  const [editingStaffComp, setEditingStaffComp] = useState<StaffMember | null>(null);
  const [compForm, setCompForm] = useState<{
    branchId: string;
    jobTitle: string;
    payCadence: PayCadence;
    basePay: string;
    allowanceItems: PayrollLineAdjustmentItem[];
    defaultTaxOrDeduction: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  }>({
    branchId: 'ikeja',
    jobTitle: '',
    payCadence: 'monthly',
    basePay: '0',
    allowanceItems: [],
    defaultTaxOrDeduction: '0',
    bankName: 'GTBank',
    accountNumber: '',
    accountName: '',
  });

  // Quick Advance / Deduction modal
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceForm, setAdvanceForm] = useState<{
    staffId: string;
    kind: 'advance' | 'deduction';
    label: string;
    amount: string;
    recordedDate: string;
  }>({
    staffId: '',
    kind: 'advance',
    label: '',
    amount: '',
    recordedDate: todayIso,
  });

  // Editable Payroll Line modal
  const [editingPayrollLine, setEditingPayrollLine] = useState<{
    runId: string;
    item: PayrollRunItem;
  } | null>(null);
  const [lineForm, setLineForm] = useState<{
    basePay: string;
    allowanceItems: PayrollLineAdjustmentItem[];
    deductionItems: PayrollLineAdjustmentItem[];
    notes: string;
  }>({
    basePay: '0',
    allowanceItems: [],
    deductionItems: [],
    notes: '',
  });

  // Mark Paid & Sync Bookkeeping modal
  const [payoutModalOpen, setPayoutModalOpen] = useState(false);
  const [payoutAccount, setPayoutAccount] = useState('Primary Bank Account');
  const [payoutDate, setPayoutDate] = useState(todayIso);
  const [payoutRef, setPayoutRef] = useState('');

  // Payslip preview + print ref
  const [payslipPreview, setPayslipPreview] = useState<{
    run: PayrollRun;
    item: PayrollRunItem;
  } | null>(null);
  const payslipPrintRef = useRef<HTMLDivElement | null>(null);

  // Employee 4-Tab Onboarding & Full Profile Drawer state
  const [employeeDrawerOpen, setEmployeeDrawerOpen] = useState(false);
  const [employeeDrawerTab, setEmployeeDrawerTab] = useState<EmployeeDrawerTab>('personal');
  const [employeeDrawerError, setEmployeeDrawerError] = useState<string | null>(null);
  const [nubanResolving, setNubanResolving] = useState(false);
  const [nubanLookupError, setNubanLookupError] = useState<string | null>(null);
  const [employeeForm, setEmployeeForm] = useState<EmployeeDrawerFormState>(() => ({
    name: '',
    email: '',
    phone: '',
    gender: 'Prefer not to say',
    dateOfBirth: '',
    residentialAddress: '',
    emergencyContactName: '',
    emergencyContactRelationship: '',
    emergencyContactPhone: '',
    guarantorVerified: false,
    jobTitle: 'POS Cashier',
    department: 'POS & Cashiers',
    branchId: branches[0]?.id || 'ikeja',
    secondaryBranchId: '',
    employmentType: 'Full-Time',
    hireDate: todayIso,
    status: 'active',
    role: 'cashier',
    pin: '1000',
    payStructure: 'monthly_salary',
    payCadence: 'monthly',
    basePay: '85000',
    housingAllowance: '5000',
    transportAllowance: '10000',
    posSalesCommissionPercent: '0',
    applyPayeTax: false,
    applyPension: false,
    applyNhf: false,
    bankCode: NIGERIAN_CBN_BANKS[0].code,
    bankName: NIGERIAN_CBN_BANKS[0].name,
    accountNumber: '',
    accountName: '',
    nubanVerified: false,
    ninInput: '',
    bvnInput: '',
    taxId: '',
    pensionPfa: '',
    rsaPin: '',
    hrDocuments: buildDefaultHrDocuments(),
  }));

  // Bulk CSV Employee Import Modal state
  const [bulkCsvModalOpen, setBulkCsvModalOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkCsvFileName, setBulkCsvFileName] = useState('');

  // All store staff visible in Staff Directory (excludes external sales_agent & internal admin)
  const directoryStaff = useMemo(
    () =>
      staffMembers.filter(
        (s) => s.role !== 'sales_agent' && s.role !== 'paysyncos_internal_admin'
      ),
    [staffMembers]
  );

  // Scoped active staff for payroll calculation & advance assignment
  const payrollEligibleStaff = useMemo(
    () => directoryStaff.filter((s) => s.status === 'active'),
    [directoryStaff]
  );

  const filteredRosterStaff = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return directoryStaff.filter((s) => {
      if (
        branchFilter !== 'all' &&
        s.branchId !== branchFilter &&
        s.secondaryBranchId !== branchFilter
      ) {
        return false;
      }
      const dept = s.department || getDefaultDepartmentForRole(s.role);
      if (departmentFilter !== 'all' && dept !== departmentFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      const profile =
        hrCompensationProfiles.find((p) => p.staffId === s.id) ||
        buildDefaultCompensationProfile(s, activeBusiness.id);
      return (
        s.name.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.jobTitle || profile.jobTitle || '').toLowerCase().includes(q) ||
        dept.toLowerCase().includes(q) ||
        (profile.bankName || '').toLowerCase().includes(q) ||
        (profile.accountNumber || '').toLowerCase().includes(q)
      );
    });
  }, [
    directoryStaff,
    branchFilter,
    departmentFilter,
    statusFilter,
    rosterSearch,
    hrCompensationProfiles,
    activeBusiness.id,
  ]);

  const parsedBulkCsvRows = useMemo(
    () =>
      parseAndValidateEmployeeImportCsv({
        csvText: bulkCsvText,
        branches,
        existingStaff: staffMembers,
      }),
    [bulkCsvText, branches, staffMembers]
  );

  const validBulkCsvRows = useMemo(
    () => parsedBulkCsvRows.filter((r) => r.valid),
    [parsedBulkCsvRows]
  );

  const filteredRuns = useMemo(() => {
    if (branchFilter === 'all') return payrollRuns;
    return payrollRuns.filter(
      (r) =>
        r.branchId === branchFilter ||
        r.branchId === 'all' ||
        r.items.some((i) => i.branchId === branchFilter)
    );
  }, [payrollRuns, branchFilter]);

  const activeRun = useMemo(() => {
    if (filteredRuns.length === 0) return null;
    return filteredRuns.find((r) => r.id === selectedRunId) || filteredRuns[0];
  }, [filteredRuns, selectedRunId]);

  // Branch filter inside the Payroll Run items table
  const visibleRunItems = useMemo(() => {
    if (!activeRun) return [];
    if (branchFilter === 'all') return activeRun.items;
    return activeRun.items.filter((item) => item.branchId === branchFilter);
  }, [activeRun, branchFilter]);

  const visibleRunTotals = useMemo(() => {
    return visibleRunItems.reduce(
      (acc, item) => ({
        basePay: acc.basePay + item.basePay,
        allowances: acc.allowances + item.allowanceAmount,
        deductions: acc.deductions + item.deductionAmount,
        netPay: acc.netPay + item.netPay,
      }),
      { basePay: 0, allowances: 0, deductions: 0, netPay: 0 }
    );
  }, [visibleRunItems]);

  const getBranchName = (bId: string): string => {
    if (bId === 'all') return 'All Branches';
    return branches.find((b) => b.id === bId)?.name || bId;
  };

  const getProfileForStaff = (staff: StaffMember) =>
    hrCompensationProfiles.find((p) => p.staffId === staff.id) ||
    buildDefaultCompensationProfile(staff, activeBusiness.id);

  // KPI metrics
  const paidPayrollSyncedTotal = useMemo(
    () =>
      expenses
        .filter((e) => e.category === 'Payroll & Staff Salaries' || Boolean(e.linkedPayrollRunId))
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0),
    [expenses]
  );

  const pendingAdvances = useMemo(
    () => staffAdvancesAndDeductions.filter((a) => a.status === 'pending'),
    [staffAdvancesAndDeductions]
  );

  const pendingAdvancesTotal = useMemo(
    () => pendingAdvances.reduce((sum, a) => sum + (Number(a.amount) || 0), 0),
    [pendingAdvances]
  );

  const cadenceSummary = useMemo(() => {
    let monthly = 0;
    let biWeekly = 0;
    for (const staff of payrollEligibleStaff) {
      const p = getProfileForStaff(staff);
      if (p.payCadence === 'bi_weekly') biWeekly += 1;
      else monthly += 1;
    }
    return { monthly, biWeekly };
  }, [payrollEligibleStaff, hrCompensationProfiles, activeBusiness.id]);

  // Automatic NUBAN Lookup inside Employee Drawer when 10 digits are entered
  useEffect(() => {
    if (!employeeDrawerOpen) return;
    const cleanDigits = employeeForm.accountNumber.replace(/\D/g, '');
    if (!isValidNubanDigits(cleanDigits)) {
      setNubanResolving(false);
      setNubanLookupError(null);
      return;
    }

    let cancelled = false;
    const resolveNuban = async () => {
      setNubanResolving(true);
      setNubanLookupError(null);
      try {
        const res = await fetch('/api/mbite/payouts/resolve-nuban', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            bankCode: employeeForm.bankCode,
            accountNumber: cleanDigits,
            sellerName: employeeForm.name.trim() || undefined,
          }),
        });
        const data = res.ok ? await res.json() : null;
        if (cancelled) return;
        if (data?.ok && data.accountName) {
          setEmployeeForm((prev) => ({
            ...prev,
            accountName: String(data.accountName),
            nubanVerified: true,
            nubanVerifiedAt: new Date().toISOString().slice(0, 10),
          }));
          setNubanResolving(false);
          return;
        }
      } catch {
        // Fallback smoothly to deterministic sandbox NUBAN resolver
      }

      if (cancelled) return;
      const preview = resolveEmployeeNubanSandboxPreview({
        bankCodeOrName: employeeForm.bankCode || employeeForm.bankName,
        accountNumber: cleanDigits,
        employeeName: employeeForm.name,
      });
      if (preview.ok) {
        setEmployeeForm((prev) => ({
          ...prev,
          bankCode: preview.bankCode,
          bankName: preview.bankName,
          accountName: preview.accountName,
          nubanVerified: true,
          nubanVerifiedAt: new Date().toISOString().slice(0, 10),
        }));
        setNubanLookupError(null);
      } else {
        setEmployeeForm((prev) => ({
          ...prev,
          nubanVerified: false,
          accountName: '',
        }));
        setNubanLookupError(preview.error || 'Could not resolve NUBAN account.');
      }
      setNubanResolving(false);
    };

    const timer = setTimeout(resolveNuban, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    employeeDrawerOpen,
    employeeForm.accountNumber,
    employeeForm.bankCode,
    employeeForm.bankName,
    employeeForm.name,
  ]);

  // Handlers
  const openCreateEmployeeDrawer = () => {
    const defaultBranchId =
      branchFilter !== 'all' ? branchFilter : branches[0]?.id || 'ikeja';
    const uniquePin = generateUniqueFourDigitPin(staffMembers);
    const defaultBank = NIGERIAN_CBN_BANKS[0];
    setEmployeeDrawerError(null);
    setNubanLookupError(null);
    setEmployeeDrawerTab('personal');
    setEmployeeForm({
      id: undefined,
      name: '',
      email: '',
      phone: '',
      gender: 'Prefer not to say',
      dateOfBirth: '',
      residentialAddress: '',
      emergencyContactName: '',
      emergencyContactRelationship: '',
      emergencyContactPhone: '',
      guarantorVerified: false,
      jobTitle: 'POS Cashier',
      department: 'POS & Cashiers',
      branchId: defaultBranchId,
      secondaryBranchId: '',
      employmentType: 'Full-Time',
      hireDate: todayIso,
      status: 'active',
      role: 'cashier',
      pin: uniquePin,
      payStructure: 'monthly_salary',
      payCadence: 'monthly',
      basePay: '85000',
      housingAllowance: '5000',
      transportAllowance: '10000',
      posSalesCommissionPercent: '0',
      applyPayeTax: false,
      applyPension: false,
      applyNhf: false,
      bankCode: defaultBank.code,
      bankName: defaultBank.name,
      accountNumber: '',
      accountName: '',
      nubanVerified: false,
      ninInput: '',
      bvnInput: '',
      taxId: '',
      pensionPfa: '',
      rsaPin: '',
      hrDocuments: buildDefaultHrDocuments(),
    });
    setEmployeeDrawerOpen(true);
  };

  const openEditEmployeeDrawer = (staff: StaffMember) => {
    const profile = getProfileForStaff(staff);
    const matchedBank =
      findCbnBankByCodeOrName(profile.bankCode || profile.bankName || '') ||
      NIGERIAN_CBN_BANKS[0];
    setEmployeeDrawerError(null);
    setNubanLookupError(null);
    setEmployeeDrawerTab('personal');
    setEmployeeForm({
      id: staff.id,
      name: staff.name,
      email: staff.email || '',
      phone: staff.phone || '',
      gender: staff.gender || 'Prefer not to say',
      dateOfBirth: staff.dateOfBirth || '',
      residentialAddress: staff.residentialAddress || '',
      emergencyContactName: staff.emergencyContactName || '',
      emergencyContactRelationship: staff.emergencyContactRelationship || '',
      emergencyContactPhone: staff.emergencyContactPhone || '',
      guarantorVerified: Boolean(staff.guarantorVerified),
      jobTitle: profile.jobTitle || staff.jobTitle || getDefaultJobTitleForRole(staff.role),
      department: staff.department || getDefaultDepartmentForRole(staff.role),
      branchId: profile.branchId || staff.branchId || branches[0]?.id || 'ikeja',
      secondaryBranchId: staff.secondaryBranchId || '',
      employmentType: staff.employmentType || 'Full-Time',
      hireDate: staff.hireDate || todayIso,
      status: staff.status || 'active',
      role: staff.role,
      pin: staff.pinHash || staff.pin ? '••••' : generateUniqueFourDigitPin(staffMembers, staff.id),
      payStructure: profile.payStructure || 'monthly_salary',
      payCadence: profile.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
      basePay: String(profile.basePay ?? 0),
      housingAllowance: String(profile.housingAllowance ?? 0),
      transportAllowance: String(profile.transportAllowance ?? 0),
      posSalesCommissionPercent: String(profile.posSalesCommissionPercent ?? 0),
      applyPayeTax: Boolean(profile.applyPayeTax),
      applyPension: Boolean(profile.applyPension),
      applyNhf: Boolean(profile.applyNhf),
      bankCode: matchedBank.code,
      bankName: profile.bankName || matchedBank.name,
      accountNumber: profile.accountNumber || '',
      accountName: profile.accountName || staff.name,
      nubanVerified: Boolean(profile.nubanVerified),
      nubanVerifiedAt: profile.nubanVerifiedAt,
      ninInput: staff.ninMasked || '',
      bvnInput: staff.bvnMasked || '',
      taxId: staff.taxId || '',
      pensionPfa: staff.pensionPfa || '',
      rsaPin: staff.rsaPin || '',
      hrDocuments: buildDefaultHrDocuments(staff.hrDocuments),
    });
    setEmployeeDrawerOpen(true);
  };

  const handleSaveEmployeeDrawer = (e: React.FormEvent) => {
    e.preventDefault();
    setEmployeeDrawerError(null);

    if (!employeeForm.name.trim()) {
      setEmployeeDrawerTab('personal');
      setEmployeeDrawerError('Full Name is required.');
      return;
    }
    if (!employeeForm.email.trim() && !employeeForm.phone.trim()) {
      setEmployeeDrawerTab('personal');
      setEmployeeDrawerError('Provide at least an Email or Phone Number.');
      return;
    }

    const pinCheck = isPosPinUniqueAmongActiveStaff({
      pin: employeeForm.pin,
      staffMembers,
      excludeStaffId: employeeForm.id,
    });
    if (!pinCheck.valid) {
      setEmployeeDrawerTab('job_pos');
      setEmployeeDrawerError(pinCheck.error || 'Invalid 4-digit POS Register PIN.');
      return;
    }

    const cleanAcct = employeeForm.accountNumber.replace(/\D/g, '');
    if (cleanAcct && !isValidNubanDigits(cleanAcct)) {
      setEmployeeDrawerTab('comp_bank');
      setEmployeeDrawerError('Bank account number must be a valid 10-digit NUBAN.');
      return;
    }

    const housing = Math.max(0, Number(employeeForm.housingAllowance) || 0);
    const transport = Math.max(0, Number(employeeForm.transportAllowance) || 0);
    const allowanceItems: PayrollLineAdjustmentItem[] = [
      ...(transport > 0
        ? [{ id: `alw-tr-${employeeForm.id || 'new'}`, label: 'Transport Allowance', amount: transport }]
        : []),
      ...(housing > 0
        ? [{ id: `alw-hs-${employeeForm.id || 'new'}`, label: 'Housing Allowance', amount: housing }]
        : []),
    ];

    const res = saveEmployeeRecord({
      id: employeeForm.id,
      staff: {
        name: employeeForm.name.trim(),
        email:
          employeeForm.email.trim() ||
          `${employeeForm.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.')}@store.ng`,
        phone: employeeForm.phone.trim() || '0800-000-0000',
        gender: employeeForm.gender,
        dateOfBirth: employeeForm.dateOfBirth || undefined,
        residentialAddress: employeeForm.residentialAddress.trim() || undefined,
        emergencyContactName: employeeForm.emergencyContactName.trim() || undefined,
        emergencyContactRelationship:
          employeeForm.emergencyContactRelationship.trim() || undefined,
        emergencyContactPhone: employeeForm.emergencyContactPhone.trim() || undefined,
        guarantorVerified: employeeForm.guarantorVerified,
        jobTitle:
          employeeForm.jobTitle.trim() || getDefaultJobTitleForRole(employeeForm.role),
        department: employeeForm.department,
        branchId: employeeForm.branchId || branches[0]?.id || 'ikeja',
        secondaryBranchId: employeeForm.secondaryBranchId || undefined,
        employmentType: employeeForm.employmentType,
        hireDate: employeeForm.hireDate || todayIso,
        status: employeeForm.status,
        role: employeeForm.role,
        pin: employeeForm.pin.trim(),
        ninMasked: employeeForm.ninInput.trim()
          ? maskComplianceId(employeeForm.ninInput.trim())
          : undefined,
        bvnMasked: employeeForm.bvnInput.trim()
          ? maskComplianceId(employeeForm.bvnInput.trim())
          : undefined,
        taxId: employeeForm.taxId.trim() || undefined,
        pensionPfa: employeeForm.pensionPfa.trim() || undefined,
        rsaPin: employeeForm.rsaPin.trim() || undefined,
        hrDocuments: employeeForm.hrDocuments,
      },
      compensation: {
        branchId: employeeForm.branchId || branches[0]?.id || 'ikeja',
        jobTitle:
          employeeForm.jobTitle.trim() || getDefaultJobTitleForRole(employeeForm.role),
        payCadence: employeeForm.payCadence,
        payStructure: employeeForm.payStructure,
        basePay: Math.max(0, Number(employeeForm.basePay) || 0),
        housingAllowance: housing,
        transportAllowance: transport,
        posSalesCommissionPercent: Math.max(
          0,
          Number(employeeForm.posSalesCommissionPercent) || 0
        ),
        applyPayeTax: employeeForm.applyPayeTax,
        applyPension: employeeForm.applyPension,
        applyNhf: employeeForm.applyNhf,
        allowanceItems,
        fixedAllowance: sumLineItems(allowanceItems),
        defaultTaxOrDeduction: 0,
        bankCode: employeeForm.bankCode,
        bankName: employeeForm.bankName,
        accountNumber: cleanAcct,
        accountName: employeeForm.accountName.trim() || employeeForm.name.trim(),
        nubanVerified: Boolean(cleanAcct && employeeForm.nubanVerified),
        nubanVerifiedAt: employeeForm.nubanVerifiedAt,
      },
    });

    if (!res.ok) {
      setEmployeeDrawerError(res.error || 'Could not save employee record.');
      return;
    }

    setEmployeeDrawerOpen(false);
  };

  const handleDownloadSampleEmployeeCsv = () => {
    const csv = generateEmployeeImportTemplateCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mbiteos-employee-import-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportStaffRosterCsv = () => {
    const csv = exportStaffRosterCsv({
      staffMembers: directoryStaff,
      compensationProfiles: hrCompensationProfiles,
      branches,
      businessName: activeBusiness.name,
      currencyCode: activeCurrencyCode,
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mbiteos-staff-directory-${todayIso}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleBulkCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBulkCsvText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleCommitBulkCsvImport = () => {
    if (validBulkCsvRows.length === 0) return;
    bulkImportEmployees(
      validBulkCsvRows.map((row) => ({
        staff: row.staff,
        compensation: row.compensation,
      }))
    );
    setBulkCsvModalOpen(false);
    setBulkCsvText('');
    setBulkCsvFileName('');
  };

  const openCompensationEditor = (staff: StaffMember) => {
    const profile = getProfileForStaff(staff);
    setEditingStaffComp(staff);
    setCompForm({
      branchId: profile.branchId || staff.branchId,
      jobTitle: profile.jobTitle || getDefaultJobTitleForRole(staff.role),
      payCadence: profile.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
      basePay: String(profile.basePay ?? 0),
      allowanceItems:
        profile.allowanceItems && profile.allowanceItems.length > 0
          ? profile.allowanceItems.map((a) => ({ ...a }))
          : [{ id: `alw-tr-${staff.id}`, label: 'Transport Allowance', amount: 0 }],
      defaultTaxOrDeduction: String(profile.defaultTaxOrDeduction ?? 0),
      bankName: profile.bankName || '',
      accountNumber: profile.accountNumber || '',
      accountName: profile.accountName || staff.name,
    });
  };

  const handleSaveCompensation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaffComp) return;
    const cleanAllowances = compForm.allowanceItems
      .filter((a) => a.label.trim() || Number(a.amount) > 0)
      .map((a, idx) => ({
        id: a.id || `alw-${editingStaffComp.id}-${idx}-${Date.now()}`,
        label: a.label.trim() || 'Allowance',
        amount: Math.max(0, Number(a.amount) || 0),
      }));
    const ok = upsertStaffCompensationProfile({
      staffId: editingStaffComp.id,
      businessId: activeBusiness.id,
      branchId: compForm.branchId || editingStaffComp.branchId,
      jobTitle: compForm.jobTitle.trim() || getDefaultJobTitleForRole(editingStaffComp.role),
      payCadence: compForm.payCadence,
      basePay: Math.max(0, Number(compForm.basePay) || 0),
      allowanceItems: cleanAllowances,
      fixedAllowance: sumLineItems(cleanAllowances),
      defaultTaxOrDeduction: Math.max(0, Number(compForm.defaultTaxOrDeduction) || 0),
      bankName: compForm.bankName.trim(),
      accountNumber: compForm.accountNumber.trim(),
      accountName: compForm.accountName.trim() || editingStaffComp.name,
    });
    if (ok) {
      setEditingStaffComp(null);
    }
  };

  const openAdvanceModal = (staffId?: string) => {
    const defaultStaffId = staffId || payrollEligibleStaff[0]?.id || '';
    setAdvanceForm({
      staffId: defaultStaffId,
      kind: 'advance',
      label: '',
      amount: '',
      recordedDate: todayIso,
    });
    setAdvanceModalOpen(true);
  };

  const handleCreateAdvanceOrDeduction = (e: React.FormEvent) => {
    e.preventDefault();
    const amountVal = Math.max(0, Number(advanceForm.amount) || 0);
    if (!advanceForm.staffId || amountVal <= 0) return;
    const created = recordStaffAdvanceOrDeduction({
      staffId: advanceForm.staffId,
      kind: advanceForm.kind,
      label: advanceForm.label,
      amount: amountVal,
      recordedDate: advanceForm.recordedDate,
    });
    if (created) {
      setAdvanceModalOpen(false);
    }
  };

  const openLineEditor = (runId: string, item: PayrollRunItem) => {
    setEditingPayrollLine({ runId, item });
    setLineForm({
      basePay: String(item.basePay),
      allowanceItems:
        item.allowanceItems.length > 0
          ? item.allowanceItems.map((a) => ({ ...a }))
          : [],
      deductionItems:
        item.deductionItems.length > 0
          ? item.deductionItems.map((d) => ({ ...d }))
          : [],
      notes: item.notes || '',
    });
  };

  const handleSavePayrollLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPayrollLine) return;
    const cleanAllowances = lineForm.allowanceItems
      .filter((a) => a.label.trim() || Number(a.amount) > 0)
      .map((a, idx) => ({
        id: a.id || `alw-line-${idx}-${Date.now()}`,
        label: a.label.trim() || 'Allowance',
        amount: Math.max(0, Number(a.amount) || 0),
      }));
    const cleanDeductions = lineForm.deductionItems
      .filter((d) => d.label.trim() || Number(d.amount) > 0)
      .map((d, idx) => ({
        id: d.id || `ded-line-${idx}-${Date.now()}`,
        label: d.label.trim() || 'Deduction',
        amount: Math.max(0, Number(d.amount) || 0),
      }));
    updatePayrollRunItem(editingPayrollLine.runId, editingPayrollLine.item.staffId, {
      basePay: Math.max(0, Number(lineForm.basePay) || 0),
      allowanceItems: cleanAllowances,
      deductionItems: cleanDeductions,
      notes: lineForm.notes.trim() || undefined,
    });
    setEditingPayrollLine(null);
  };

  const handleBuildNewRun = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createOrRefreshPayrollRun(newRunForm);
    if (created) {
      setSelectedRunId(created.id);
      setNewRunModalOpen(false);
    }
  };

  const openMarkPaidModal = (run: PayrollRun) => {
    const defaultAcct =
      bankAccounts.find((b) => b.active && b.isDefaultForTransfers) ||
      bankAccounts.find((b) => b.active);
    setPayoutAccount(
      defaultAcct
        ? `${defaultAcct.bankName} · ${defaultAcct.accountNumber}`
        : run.accountPaidFrom || 'Primary Bank Account'
    );
    setPayoutDate(todayIso);
    setPayoutRef(
      run.paymentReference || `PAY-${run.payPeriodStart.replace(/-/g, '')}`
    );
    setPayoutModalOpen(true);
  };

  const handleConfirmMarkPaid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRun) return;
    const res = markPayrollRunPaid(activeRun.id, {
      accountPaidFrom: payoutAccount,
      paymentReference: payoutRef,
      paidDate: payoutDate,
    });
    if (res.ok) {
      setPayoutModalOpen(false);
    }
  };

  const handleExportCsv = (run: PayrollRun) => {
    const csv = generateBankPayoutCsv(run, activeBusiness.name, activeCurrencyCode);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll-payout-${run.payPeriodStart}-${run.branchId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintPayslip = () => {
    if (!payslipPrintRef.current) return;
    triggerIsolatedDomPrint({
      sourceElement: payslipPrintRef.current,
      pageCssRule: getReceiptPrintPageCssRule('A4'),
      contentWidthCss: '190mm',
      contentPaddingCss: '6mm',
    });
  };

  // Strict RBAC screen for non-Owner/non-Admin roles
  if (!hasAccess) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-8 text-center space-y-4 spatial-card">
          <div className="w-12 h-12 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#E11D48]">
            RBAC PROTECTION · OWNER &amp; ADMIN ONLY
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            HR &amp; Payroll Access Restricted
          </h1>
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Salary figures, compensation profiles, payroll runs, and Bookkeeping salary sync are strictly restricted to <strong>Owner</strong> and <strong>Admin</strong> accounts.
          </p>
        </div>
      </div>
    );
  }

  const lineEditPreview = computePayrollLineTotals({
    basePay: Number(lineForm.basePay) || 0,
    allowanceItems: lineForm.allowanceItems,
    deductionItems: lineForm.deductionItems,
  });

  const compAllowancePreview = sumLineItems(compForm.allowanceItems);

  return (
    <div
      data-testid="hr-payroll-module"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>OWNER &amp; ADMIN WORKSPACE · PAYROLL ENGINE</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA] mt-1">
            HR &amp; Payroll
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Manage employee base salaries, itemized allowances, salary advances &amp; deductions, printable payslips, and automatic Bookkeeping expense sync.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs">
            <Building2 className="w-3.5 h-3.5 text-zinc-500" />
            <select
              aria-label="Filter by Branch"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="bg-transparent text-[#09090B] dark:text-[#FAFAFA] font-semibold focus:outline-none cursor-pointer"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            data-testid="hr-record-advance-btn"
            onClick={() => openAdvanceModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-[#09090B] dark:text-[#FAFAFA] text-xs font-semibold transition cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Record Advance / Deduction</span>
          </button>

          <button
            type="button"
            data-testid="hr-new-run-btn"
            onClick={() => {
              setNewRunForm((prev) => ({ ...prev, branchId: branchFilter }));
              setNewRunModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-bold transition cursor-pointer tactile-btn-shadow"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Payroll Run</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 spatial-card">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <span>Active Run Net Payroll</span>
            <Wallet className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {formatAmount(activeRun ? visibleRunTotals.netPay : 0)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {activeRun
              ? `${activeRun.payPeriodLabel} · ${visibleRunItems.length} staff`
              : 'No payroll run selected'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 spatial-card">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <span>Paid Payroll Synced</span>
            <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#10B981]">
            {formatAmount(paidPayrollSyncedTotal)}
          </div>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard', 'bookkeeping')}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
          >
            <span>Posted to Bookkeeping &amp; Expenses</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 spatial-card">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <span>Staff Directory</span>
            <Users className="w-4 h-4 text-[#09090B] dark:text-[#FAFAFA]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {directoryStaff.length} Staff
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {payrollEligibleStaff.length} Active · {cadenceSummary.monthly} Monthly
          </div>
        </div>

        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 spatial-card">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            <span>Pending Advances / Deductions</span>
            <Banknote className="w-4 h-4 text-[#E11D48]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#E11D48]">
            {formatAmount(pendingAdvancesTotal)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {pendingAdvances.length} open item{pendingAdvances.length === 1 ? '' : 's'} carried to draft
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <button
          type="button"
          data-testid="hr-tab-payroll"
          onClick={() => setActiveTab('payroll')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'payroll'
              ? 'border-[#09090B] dark:border-[#FAFAFA] text-[#09090B] dark:text-[#FAFAFA]'
              : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Payroll Runs ({filteredRuns.length})</span>
        </button>

        <button
          type="button"
          data-testid="hr-tab-roster"
          onClick={() => setActiveTab('roster')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'roster'
              ? 'border-[#09090B] dark:border-[#FAFAFA] text-[#09090B] dark:text-[#FAFAFA]'
              : 'border-transparent text-zinc-500 hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Staff Directory ({filteredRosterStaff.length})</span>
        </button>
      </div>

      {/* TAB 1: PAYROLL RUNS */}
      {activeTab === 'payroll' && (
        <div className="space-y-4">
          {filteredRuns.length === 0 ? (
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-10 text-center space-y-3 spatial-card">
              <FileText className="w-8 h-8 text-zinc-400 mx-auto" />
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                No payroll runs found for this filter
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Create a draft payroll run to calculate base salaries, itemized allowances, and carried-over advances.
              </p>
              <button
                type="button"
                onClick={() => setNewRunModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Build Payroll Run</span>
              </button>
            </div>
          ) : (
            activeRun && (
              <>
                {/* Run Selector & Status Bar */}
                <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-4 spatial-card">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div>
                        <label className="block font-mono text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                          Pay Period
                        </label>
                        <select
                          aria-label="Select Pay Period"
                          value={activeRun.id}
                          onChange={(e) => setSelectedRunId(e.target.value)}
                          className="px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                        >
                          {filteredRuns.map((run) => (
                            <option key={run.id} value={run.id}>
                              {run.payPeriodLabel} ({getBranchName(run.branchId)}) · {run.status.toUpperCase()}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="pt-4 flex flex-wrap items-center gap-2">
                        <span
                          data-testid="payroll-run-status-badge"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold uppercase border ${
                            activeRun.status === 'paid'
                              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                              : activeRun.status === 'approved'
                              ? 'bg-[#2563EB]/10 border-[#2563EB]/30 text-[#2563EB]'
                              : 'bg-zinc-100 dark:bg-zinc-800 border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              activeRun.status === 'paid'
                                ? 'bg-[#10B981]'
                                : activeRun.status === 'approved'
                                ? 'bg-[#2563EB]'
                                : 'bg-zinc-500'
                            }`}
                          />
                          {activeRun.status}
                        </span>

                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {activeRun.payPeriodStart} → {activeRun.payPeriodEnd}
                        </span>
                      </div>
                    </div>

                    {/* Lifecycle Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      {activeRun.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() =>
                            createOrRefreshPayrollRun({
                              branchId: activeRun.branchId,
                              payPeriodLabel: activeRun.payPeriodLabel,
                              payPeriodStart: activeRun.payPeriodStart,
                              payPeriodEnd: activeRun.payPeriodEnd,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>Sync Roster &amp; Advances</span>
                        </button>
                      )}

                      {activeRun.status === 'draft' && (
                        <button
                          type="button"
                          data-testid="hr-approve-run-btn"
                          onClick={() => approvePayrollRun(activeRun.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Run</span>
                        </button>
                      )}

                      {activeRun.status !== 'paid' && (
                        <button
                          type="button"
                          data-testid="hr-mark-paid-btn"
                          onClick={() => openMarkPaidModal(activeRun)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Mark Paid &amp; Sync Bookkeeping</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid="hr-export-csv-btn"
                        onClick={() => handleExportCsv(activeRun)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-zinc-500" />
                        <span>Export Bank Payout CSV</span>
                      </button>

                      {activeRun.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => deletePayrollRun(activeRun.id)}
                          title="Delete draft payroll run"
                          className="inline-flex items-center justify-center w-8 h-8 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-[#E11D48] hover:border-[#E11D48]/40 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bookkeeping Sync Receipt Banner when Paid */}
                  {activeRun.status === 'paid' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-[#09090B] dark:text-[#FAFAFA]">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#10B981]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Paid &amp; Synced to Bookkeeping</span>
                        </span>
                        <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                          Ref: {activeRun.paymentReference || 'N/A'}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                          Account: {activeRun.accountPaidFrom || 'Primary Bank Account'}
                        </span>
                        {activeRun.paidAt && (
                          <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                            Paid {new Date(activeRun.paidAt).toISOString().slice(0, 10)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo('/app/dashboard', 'bookkeeping')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        <span>View in Bookkeeping &amp; Expenses</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Editable Payroll Run Table */}
                <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden spatial-card">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]/60 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          <th className="py-3 px-4">Employee &amp; Role</th>
                          <th className="py-3 px-3">Pay Freq</th>
                          <th className="py-3 px-3 text-right">Base Salary</th>
                          <th className="py-3 px-3 text-right">Allowances (+)</th>
                          <th className="py-3 px-3 text-right">Deductions / Advances (-)</th>
                          <th className="py-3 px-3 text-right">Net Pay</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                        {visibleRunItems.map((item) => (
                          <tr
                            key={item.staffId}
                            className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                                {item.staffName}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                {item.jobTitle} · {getBranchName(item.branchId)}
                              </div>
                              <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                                {item.bankDetailsSummary}
                              </div>
                            </td>
                            <td className="py-3.5 px-3">
                              <span className="font-mono text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                                {getPayCadenceLabel(item.payCadence)}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {formatAmount(item.basePay)}
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <div className="font-mono tabular-nums font-semibold text-[#10B981]">
                                +{formatAmount(item.allowanceAmount)}
                              </div>
                              {item.allowanceItems.length > 0 && (
                                <div className="font-mono text-[10px] text-zinc-400 mt-0.5 truncate max-w-[180px] ml-auto">
                                  {item.allowanceItems
                                    .map((a) => `${a.label}`)
                                    .join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              <div
                                className={`font-mono tabular-nums font-semibold ${
                                  item.deductionAmount > 0
                                    ? 'text-[#E11D48]'
                                    : 'text-zinc-400'
                                }`}
                              >
                                -{formatAmount(item.deductionAmount)}
                              </div>
                              {item.deductionItems.length > 0 && (
                                <div className="font-mono text-[10px] text-zinc-400 mt-0.5 truncate max-w-[190px] ml-auto">
                                  {item.deductionItems
                                    .map((d) => `${d.label}`)
                                    .join(', ')}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {formatAmount(item.netPay)}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {activeRun.status !== 'paid' && (
                                  <button
                                    type="button"
                                    onClick={() => openLineEditor(activeRun.id, item)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB] text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3 text-[#2563EB]" />
                                    <span>Edit Lines</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`view-payslip-${item.staffId}`}
                                  onClick={() => setPayslipPreview({ run: activeRun, item })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-[11px] font-bold hover:opacity-90 cursor-pointer"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>View Payslip</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]/60 font-mono text-xs font-bold">
                          <td className="py-3.5 px-4 text-[#09090B] dark:text-[#FAFAFA]" colSpan={2}>
                            RUN TOTAL ({visibleRunItems.length} EMPLOYEES)
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
                            {formatAmount(visibleRunTotals.basePay)}
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums text-[#10B981]">
                            +{formatAmount(visibleRunTotals.allowances)}
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums text-[#E11D48]">
                            -{formatAmount(visibleRunTotals.deductions)}
                          </td>
                          <td className="py-3.5 px-3 text-right tabular-nums text-sm text-[#09090B] dark:text-[#FAFAFA]">
                            {formatAmount(visibleRunTotals.netPay)}
                          </td>
                          <td className="py-3.5 px-4" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}

      {/* TAB 2: STAFF DIRECTORY & ONBOARDING */}
      {activeTab === 'roster' && (
        <div className="space-y-6">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative min-w-[240px] flex-1 max-w-xs">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Search name, phone, title, bank..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <select
                aria-label="Filter by Department"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer focus:outline-none focus:border-[#2563EB]"
              >
                <option value="all">All Departments</option>
                {EMPLOYEE_DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Employment Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer focus:outline-none focus:border-[#2563EB]"
              >
                <option value="all">All Statuses</option>
                {EMPLOYEE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="hr-export-staff-csv-btn"
                onClick={handleExportStaffRosterCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-zinc-500" />
                <span>Export Staff Roster (CSV)</span>
              </button>

              <button
                type="button"
                data-testid="hr-bulk-import-csv-btn"
                onClick={() => setBulkCsvModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Bulk Import CSV</span>
              </button>

              <button
                type="button"
                data-testid="hr-add-employee-btn"
                onClick={openCreateEmployeeDrawer}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-bold cursor-pointer tactile-btn-shadow"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Employee</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden spatial-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]/60 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Employee &amp; Status</th>
                    <th className="py-3 px-3">Job, Dept &amp; POS PIN</th>
                    <th className="py-3 px-3">Branch Assignment</th>
                    <th className="py-3 px-3 text-right">Pay Structure &amp; Base</th>
                    <th className="py-3 px-3">Bank Payout &amp; Docs</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                  {filteredRosterStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        No employees match your current search or filter selection.
                      </td>
                    </tr>
                  ) : (
                    filteredRosterStaff.map((staff) => {
                      const profile = getProfileForStaff(staff);
                      const staffPending = pendingAdvances.filter((a) => a.staffId === staff.id);
                      const staffPendingSum = staffPending.reduce((s, a) => s + a.amount, 0);
                      const dept = staff.department || getDefaultDepartmentForRole(staff.role);
                      const docsUploadedCount = buildDefaultHrDocuments(staff.hrDocuments).filter(
                        (d) => d.status === 'uploaded'
                      ).length;

                      return (
                        <tr
                          key={staff.id}
                          className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                                {staff.name}
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full font-mono text-[9.5px] font-bold uppercase border ${
                                  staff.status === 'active'
                                    ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                                    : staff.status === 'on_leave'
                                    ? 'bg-[#2563EB]/10 border-[#2563EB]/30 text-[#2563EB]'
                                    : staff.status === 'suspended'
                                    ? 'bg-[#E11D48]/10 border-[#E11D48]/30 text-[#E11D48]'
                                    : 'bg-zinc-100 dark:bg-zinc-800 border-zinc-300 dark:border-zinc-700 text-zinc-500'
                                }`}
                              >
                                {EMPLOYEE_STATUS_OPTIONS.find((o) => o.value === staff.status)?.label ||
                                  staff.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono">
                              {staff.phone} {staff.email ? `· ${staff.email}` : ''}
                            </div>
                            {staffPending.length > 0 && (
                              <div className="mt-1 font-mono text-[10px] font-bold text-[#E11D48]">
                                {staffPending.length} pending advance/deduction (-
                                {formatAmount(staffPendingSum)})
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {profile.jobTitle || staff.jobTitle || getDefaultJobTitleForRole(staff.role)}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-[10px] font-semibold text-zinc-600 dark:text-zinc-300">
                                {dept}
                              </span>
                              <span
                                className="px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB] font-mono text-[10px] font-bold"
                                title="Salted SHA-256 hash stored"
                              >
                                PIN: ••••
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="font-semibold text-zinc-800 dark:text-zinc-200">
                              {getBranchName(profile.branchId || staff.branchId)}
                            </div>
                            {staff.secondaryBranchId && (
                              <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                + {getBranchName(staff.secondaryBranchId)}
                              </div>
                            )}
                            <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                              {staff.employmentType || 'Full-Time'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right">
                            <div className="font-mono tabular-nums font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {formatAmount(profile.basePay)}
                              <span className="text-[10px] font-normal text-zinc-400 ml-1">
                                {profile.payStructure === 'daily_shift_rate' ? '/day' : '/mo'}
                              </span>
                            </div>
                            <div className="font-mono tabular-nums text-[10.5px] text-[#10B981] font-semibold mt-0.5">
                              +{formatAmount(profile.fixedAllowance)} allow ·{' '}
                              <span className="text-[#2563EB]">
                                {getPayCadenceLabel(profile.payCadence)}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                                {profile.bankName || 'Bank pending'}
                              </span>
                              {profile.nubanVerified && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#10B981]/10 border border-[#10B981]/30 text-[9.5px] font-mono font-bold text-[#10B981]">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Verified NUBAN
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                              {profile.accountNumber || 'No account number'}
                            </div>
                            <div className="font-mono text-[10px] mt-0.5">
                              <span
                                className={
                                  docsUploadedCount === 3
                                    ? 'text-[#10B981] font-semibold'
                                    : 'text-zinc-400'
                                }
                              >
                                HR Docs: {docsUploadedCount}/3
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                data-testid={`edit-employee-profile-${staff.id}`}
                                onClick={() => openEditEmployeeDrawer(staff)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-[11px] font-bold hover:opacity-90 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit Profile</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`edit-comp-${staff.id}`}
                                onClick={() => openCompensationEditor(staff)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB] text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                              >
                                <Wallet className="w-3 h-3 text-[#2563EB]" />
                                <span>Pay Setup</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openAdvanceModal(staff.id)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#E11D48]/50 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                                title="Record Salary Advance or Deduction"
                              >
                                <CreditCard className="w-3 h-3 text-[#E11D48]" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Salary Advances & Deductions Ledger */}
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden spatial-card">
            <div className="px-4 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Salary Advances &amp; Deductions Log
                </h2>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Pending entries automatically carry into open Draft payroll runs and mark Applied once paid.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAdvanceModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Add Entry</span>
              </button>
            </div>

            {staffAdvancesAndDeductions.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No salary advances or deductions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]/60 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-3">Employee</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Reason / Label</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                    {staffAdvancesAndDeductions.map((adv) => (
                      <tr key={adv.id} className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500">
                          {adv.recordedDate}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {adv.staffName}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                            {adv.kind === 'advance' ? 'Salary Advance' : 'Deduction'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-zinc-600 dark:text-zinc-300">
                          {adv.label}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#E11D48]">
                          -{formatAmount(adv.amount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`font-mono text-[10px] font-bold uppercase ${
                              adv.status === 'applied' ? 'text-[#10B981]' : 'text-[#2563EB]'
                            }`}
                          >
                            {adv.status === 'applied' ? 'Applied & Settled' : 'Pending Next Draft'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {adv.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => deleteStaffAdvanceOrDeduction(adv.id)}
                              className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                              title="Remove pending advance/deduction"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: NEW PAYROLL RUN */}
      {newRunModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Create Draft Payroll Run
              </h2>
              <button
                type="button"
                onClick={() => setNewRunModalOpen(false)}
                className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBuildNewRun} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Branch Scope
                </label>
                <select
                  value={newRunForm.branchId}
                  onChange={(e) =>
                    setNewRunForm((prev) => ({ ...prev, branchId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="all">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Pay Period Label
                </label>
                <input
                  type="text"
                  required
                  value={newRunForm.payPeriodLabel}
                  onChange={(e) =>
                    setNewRunForm((prev) => ({ ...prev, payPeriodLabel: e.target.value }))
                  }
                  placeholder="e.g., December 2026"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Period Start
                  </label>
                  <input
                    type="date"
                    required
                    value={newRunForm.payPeriodStart}
                    onChange={(e) =>
                      setNewRunForm((prev) => ({ ...prev, payPeriodStart: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Period End
                  </label>
                  <input
                    type="date"
                    required
                    value={newRunForm.payPeriodEnd}
                    onChange={(e) =>
                      setNewRunForm((prev) => ({ ...prev, payPeriodEnd: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewRunModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-bold cursor-pointer"
                >
                  Build Draft Run
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIGURE COMPENSATION & PAYOUT DETAILS */}
      {editingStaffComp && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Compensation &amp; Payout Details
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {editingStaffComp.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaffComp(null)}
                className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCompensation} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Branch Assignment
                  </label>
                  <select
                    value={compForm.branchId}
                    onChange={(e) =>
                      setCompForm((prev) => ({ ...prev, branchId: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Role / Job Title
                  </label>
                  <input
                    type="text"
                    required
                    value={compForm.jobTitle}
                    onChange={(e) =>
                      setCompForm((prev) => ({ ...prev, jobTitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Pay Frequency
                  </label>
                  <select
                    value={compForm.payCadence}
                    onChange={(e) =>
                      setCompForm((prev) => ({
                        ...prev,
                        payCadence: e.target.value as PayCadence,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="bi_weekly">Bi-Weekly</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Base Salary ({activeCurrencyCode})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={compForm.basePay}
                    onChange={(e) =>
                      setCompForm((prev) => ({ ...prev, basePay: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>

              {/* Itemized Default Monthly Allowances */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3 space-y-2.5 bg-[#F7F7F5]/60 dark:bg-[#09090B]/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Default Monthly Allowances ({formatAmount(compAllowancePreview)})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCompForm((prev) => ({
                        ...prev,
                        allowanceItems: [
                          ...prev.allowanceItems,
                          { id: `alw-${Date.now()}`, label: 'Meal Allowance', amount: 0 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Allowance</span>
                  </button>
                </div>
                {compForm.allowanceItems.map((alw, index) => (
                  <div key={alw.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={alw.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCompForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.map((item, i) =>
                            i === index ? { ...item, label: val } : item
                          ),
                        }));
                      }}
                      placeholder="Allowance label (e.g. Transport)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={alw.amount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setCompForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.map((item, i) =>
                            i === index ? { ...item, amount: val } : item
                          ),
                        }));
                      }}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-mono text-right text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCompForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.filter((_, i) => i !== index),
                        }))
                      }
                      className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Default Recurring Deduction / PAYE ({activeCurrencyCode})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={compForm.defaultTaxOrDeduction}
                  onChange={(e) =>
                    setCompForm((prev) => ({
                      ...prev,
                      defaultTaxOrDeduction: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>

              {/* Bank Details */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3 space-y-3">
                <div className="font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Bank Payout Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={compForm.bankName}
                      onChange={(e) =>
                        setCompForm((prev) => ({ ...prev, bankName: e.target.value }))
                      }
                      placeholder="e.g. GTBank"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                      Account Number
                    </label>
                    <input
                      type="text"
                      value={compForm.accountNumber}
                      onChange={(e) =>
                        setCompForm((prev) => ({
                          ...prev,
                          accountNumber: e.target.value,
                        }))
                      }
                      placeholder="10-digit NUBAN / IBAN"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                      Account Name
                    </label>
                    <input
                      type="text"
                      value={compForm.accountName}
                      onChange={(e) =>
                        setCompForm((prev) => ({ ...prev, accountName: e.target.value }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStaffComp(null)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-bold cursor-pointer"
                >
                  Save Compensation Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RECORD SALARY ADVANCE / DEDUCTION */}
      {advanceModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Record Salary Advance / Deduction
              </h2>
              <button
                type="button"
                onClick={() => setAdvanceModalOpen(false)}
                className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Mid-month advances or approved deductions automatically carry into the employee&apos;s next open Draft payroll run.
            </p>
            <form onSubmit={handleCreateAdvanceOrDeduction} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Employee
                </label>
                <select
                  required
                  value={advanceForm.staffId}
                  onChange={(e) =>
                    setAdvanceForm((prev) => ({ ...prev, staffId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                >
                  {payrollEligibleStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({getBranchName(s.branchId)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Entry Type
                  </label>
                  <select
                    value={advanceForm.kind}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({
                        ...prev,
                        kind: e.target.value as 'advance' | 'deduction',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="advance">Salary Advance</option>
                    <option value="deduction">Approved Deduction</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={advanceForm.recordedDate}
                    onChange={(e) =>
                      setAdvanceForm((prev) => ({ ...prev, recordedDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Label / Reason
                </label>
                <input
                  type="text"
                  required
                  value={advanceForm.label}
                  onChange={(e) =>
                    setAdvanceForm((prev) => ({ ...prev, label: e.target.value }))
                  }
                  placeholder="e.g., Mid-month family advance"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Amount ({activeCurrencyCode})
                </label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={advanceForm.amount}
                  onChange={(e) =>
                    setAdvanceForm((prev) => ({ ...prev, amount: e.target.value }))
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdvanceModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-bold cursor-pointer"
                >
                  Save &amp; Carry to Draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT EMPLOYEE PAYROLL LINE ITEMS */}
      {editingPayrollLine && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Edit Payroll Line — {editingPayrollLine.item.staffName}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {editingPayrollLine.item.jobTitle} · {getBranchName(editingPayrollLine.item.branchId)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingPayrollLine(null)}
                className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayrollLine} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Base Salary ({activeCurrencyCode})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={lineForm.basePay}
                  onChange={(e) =>
                    setLineForm((prev) => ({ ...prev, basePay: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>

              {/* Allowances (+) */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3 space-y-2 bg-[#F7F7F5]/60 dark:bg-[#09090B]/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#10B981]">
                    Allowances (+ {formatAmount(lineEditPreview.allowanceAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLineForm((prev) => ({
                        ...prev,
                        allowanceItems: [
                          ...prev.allowanceItems,
                          { id: `alw-item-${Date.now()}`, label: 'Special Allowance', amount: 0 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Allowance</span>
                  </button>
                </div>
                {lineForm.allowanceItems.length === 0 && (
                  <div className="text-[11px] text-zinc-400">No allowances on this line.</div>
                )}
                {lineForm.allowanceItems.map((alw, index) => (
                  <div key={alw.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={alw.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLineForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.map((item, i) =>
                            i === index ? { ...item, label: val } : item
                          ),
                        }));
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={alw.amount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setLineForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.map((item, i) =>
                            i === index ? { ...item, amount: val } : item
                          ),
                        }));
                      }}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-mono text-right text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLineForm((prev) => ({
                          ...prev,
                          allowanceItems: prev.allowanceItems.filter((_, i) => i !== index),
                        }))
                      }
                      className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Deductions / Advances (-) */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3 space-y-2 bg-[#F7F7F5]/60 dark:bg-[#09090B]/40">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#E11D48]">
                    Deductions &amp; Advances (- {formatAmount(lineEditPreview.deductionAmount)})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLineForm((prev) => ({
                        ...prev,
                        deductionItems: [
                          ...prev.deductionItems,
                          { id: `ded-item-${Date.now()}`, label: 'Deduction', amount: 0 },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Deduction</span>
                  </button>
                </div>
                {lineForm.deductionItems.length === 0 && (
                  <div className="text-[11px] text-zinc-400">No deductions or advances on this line.</div>
                )}
                {lineForm.deductionItems.map((ded, index) => (
                  <div key={ded.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ded.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLineForm((prev) => ({
                          ...prev,
                          deductionItems: prev.deductionItems.map((item, i) =>
                            i === index ? { ...item, label: val } : item
                          ),
                        }));
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={ded.amount}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        setLineForm((prev) => ({
                          ...prev,
                          deductionItems: prev.deductionItems.map((item, i) =>
                            i === index ? { ...item, amount: val } : item
                          ),
                        }));
                      }}
                      className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-mono text-right text-[#09090B] dark:text-[#FAFAFA]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setLineForm((prev) => ({
                          ...prev,
                          deductionItems: prev.deductionItems.filter((_, i) => i !== index),
                        }))
                      }
                      className="text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Payslip Note (Optional)
                </label>
                <input
                  type="text"
                  value={lineForm.notes}
                  onChange={(e) =>
                    setLineForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Optional note shown on employee payslip"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>

              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]">
                <span className="font-mono text-[11px] font-bold uppercase">
                  Recalculated Net Pay
                </span>
                <span className="font-mono text-base font-bold tabular-nums">
                  {formatAmount(lineEditPreview.netPay)}
                </span>
              </div>

              <div className="pt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPayrollLine(null)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  Apply Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MARK PAID & SYNC BOOKKEEPING */}
      {payoutModalOpen && activeRun && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Confirm Payroll Settlement &amp; Bookkeeping Sync
              </h2>
              <button
                type="button"
                onClick={() => setPayoutModalOpen(false)}
                className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3.5 py-3 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-xs space-y-1">
              <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                {activeRun.payPeriodLabel} · {activeRun.items.length} Employees
              </div>
              <div className="font-mono text-lg font-bold text-[#10B981] tabular-nums">
                {formatAmount(activeRun.totalNetPay)}
              </div>
              <div className="text-[11px] text-zinc-600 dark:text-zinc-300">
                Marking Paid automatically records a single <strong>Payroll &amp; Staff Salaries</strong> expense in Bookkeeping &amp; Expenses and settles applied advances.
              </div>
            </div>
            <form onSubmit={handleConfirmMarkPaid} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Account Paid From
                </label>
                <select
                  value={payoutAccount}
                  onChange={(e) => setPayoutAccount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="Primary Bank Account">Primary Bank Account</option>
                  {bankAccounts
                    .filter((b) => b.active)
                    .map((b) => {
                      const label = `${b.bankName} · ${b.accountNumber}`;
                      return (
                        <option key={b.id} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  <option value="Store Cash Vault">Store Cash Vault</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={payoutDate}
                    onChange={(e) => setPayoutDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                    Payout Reference
                  </label>
                  <input
                    type="text"
                    required
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayoutModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-mark-paid-btn"
                  className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Confirm Paid &amp; Post Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL / DRAWER: VIEW & PRINT PAYSLIP */}
      {payslipPreview && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between sticky top-0 bg-white dark:bg-[#111113] z-10">
              <div className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Employee Payslip — {payslipPreview.item.staffName}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="print-payslip-btn"
                  onClick={handlePrintPayslip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayslipPreview(null)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Isolated Printable Payslip Paper Surface */}
            <div className="p-5 bg-[#F7F7F5] dark:bg-[#09090B]">
              <div
                ref={payslipPrintRef}
                className="bg-white text-[#09090B] rounded-xl border border-[#E4E4E7] p-6 space-y-5"
              >
                {/* Business Header */}
                <div className="flex items-start justify-between gap-4 border-b border-[#E4E4E7] pb-4">
                  <div className="space-y-1">
                    {activeBusiness.logoDataUrl &&
                      activeBusiness.showLogoOnReceipt !== false && (
                        <img
                          src={activeBusiness.logoDataUrl}
                          alt={`${activeBusiness.name} logo`}
                          className="mbite-receipt-logo"
                          style={{
                            maxHeight: '44px',
                            width: 'auto',
                            objectFit: 'contain',
                            display: 'block',
                            marginBottom: '6px',
                          }}
                        />
                      )}
                    <div className="text-lg font-bold tracking-tight text-[#09090B]">
                      {activeBusiness.name}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {branches.find((b) => b.id === payslipPreview.item.branchId)?.address ||
                        getBranchName(payslipPreview.item.branchId)}
                    </div>
                    {(branches.find((b) => b.id === payslipPreview.item.branchId)?.phone ||
                      activeBusiness.domain) && (
                      <div className="font-mono text-[11px] text-zinc-500">
                        {branches.find((b) => b.id === payslipPreview.item.branchId)?.phone ||
                          activeBusiness.domain}
                      </div>
                    )}
                  </div>
                  <div className="text-right space-y-1">
                    <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#2563EB]">
                      OFFICIAL PAYSLIP
                    </div>
                    <div className="text-sm font-bold text-[#09090B]">
                      {payslipPreview.run.payPeriodLabel}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      {payslipPreview.run.payPeriodStart} → {payslipPreview.run.payPeriodEnd}
                    </div>
                    <div className="font-mono text-[11px] font-bold uppercase text-[#10B981]">
                      {payslipPreview.run.status.toUpperCase()}
                      {payslipPreview.run.paymentReference
                        ? ` · ${payslipPreview.run.paymentReference}`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Employee & Payout Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#F7F7F5] rounded-xl p-4 text-xs border border-[#E4E4E7]">
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                      Employee Details
                    </div>
                    <div className="text-sm font-bold text-[#09090B]">
                      {payslipPreview.item.staffName}
                    </div>
                    <div className="text-zinc-600">
                      {payslipPreview.item.jobTitle} · {getBranchName(payslipPreview.item.branchId)}
                    </div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      Pay Frequency: {getPayCadenceLabel(payslipPreview.item.payCadence)}
                    </div>
                  </div>
                  <div className="space-y-1 sm:text-right">
                    <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                      Bank Payout Account
                    </div>
                    <div className="font-bold text-[#09090B]">
                      {payslipPreview.item.bankName || 'Primary Bank Account'}
                    </div>
                    <div className="font-mono text-zinc-700">
                      {payslipPreview.item.accountNumber || 'Pending account number'}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {payslipPreview.item.accountName || payslipPreview.item.staffName}
                    </div>
                  </div>
                </div>

                {/* Itemized Earnings & Deductions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#F7F7F5] border-b border-[#E4E4E7] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                      Earnings (Base Salary + Allowances)
                    </div>
                    <div className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-700">Base Salary</span>
                        <span className="font-mono tabular-nums font-semibold">
                          {formatAmount(payslipPreview.item.basePay)}
                        </span>
                      </div>
                      {payslipPreview.item.allowanceItems.map((alw) => (
                        <div key={alw.id} className="flex items-center justify-between">
                          <span className="text-zinc-700">{alw.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#10B981]">
                            +{formatAmount(alw.amount)}
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between font-bold">
                        <span>Gross Earnings</span>
                        <span className="font-mono tabular-nums">
                          {formatAmount(
                            payslipPreview.item.basePay + payslipPreview.item.allowanceAmount
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#F7F7F5] border-b border-[#E4E4E7] font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                      Deductions &amp; Salary Advances
                    </div>
                    <div className="p-3.5 space-y-2">
                      {payslipPreview.item.deductionItems.length === 0 ? (
                        <div className="text-zinc-400">No deductions recorded for this period.</div>
                      ) : (
                        payslipPreview.item.deductionItems.map((ded) => (
                          <div key={ded.id} className="flex items-center justify-between">
                            <span className="text-zinc-700">{ded.label}</span>
                            <span className="font-mono tabular-nums font-semibold text-[#E11D48]">
                              -{formatAmount(ded.amount)}
                            </span>
                          </div>
                        ))
                      )}
                      <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between font-bold">
                        <span>Total Deductions</span>
                        <span className="font-mono tabular-nums text-[#E11D48]">
                          -{formatAmount(payslipPreview.item.deductionAmount)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {payslipPreview.item.notes && (
                  <div className="text-xs text-zinc-600 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5">
                    <strong>Note:</strong> {payslipPreview.item.notes}
                  </div>
                )}

                {/* Net Pay Total */}
                <div className="rounded-xl bg-[#09090B] text-white px-5 py-4 flex items-center justify-between">
                  <div>
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      NET TAKE-HOME PAY ({activeCurrencyCode})
                    </div>
                    <div className="text-[11px] text-zinc-300 mt-0.5">
                      Paid via {payslipPreview.run.accountPaidFrom || 'Bank Transfer'}
                    </div>
                  </div>
                  <div className="font-mono text-2xl font-bold tabular-nums">
                    {formatAmount(payslipPreview.item.netPay)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DRAWER: 4-TAB COMPLETE EMPLOYEE ONBOARDING & PROFILE EDITOR */}
      {employeeDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex justify-end">
          <div
            data-testid="employee-profile-drawer"
            className="bg-white dark:bg-[#111113] border-l border-[#E4E4E7] dark:border-[#27272A] max-w-2xl w-full h-full flex flex-col shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between shrink-0">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                  {employeeForm.id ? 'EMPLOYEE MASTER RECORD' : 'NEW EMPLOYEE ONBOARDING'}
                </div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-0.5">
                  {employeeForm.id
                    ? `Edit Profile — ${employeeForm.name || 'Employee'}`
                    : 'Onboard New Store Employee'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEmployeeDrawerOpen(false)}
                className="p-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4-Tab Bar */}
            <div className="px-6 pt-3 pb-2 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap gap-1.5 shrink-0 bg-[#F7F7F5]/60 dark:bg-[#09090B]/40">
              {(
                [
                  { id: 'personal', label: '1. Personal & Emergency' },
                  { id: 'job_pos', label: '2. Job, Branch & POS' },
                  { id: 'comp_bank', label: '3. Pay & Bank Payout' },
                  { id: 'compliance_docs', label: '4. Compliance & Docs' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`employee-drawer-tab-${tab.id}`}
                  onClick={() => setEmployeeDrawerTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    employeeDrawerTab === tab.id
                      ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                      : 'bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 hover:border-[#2563EB]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Form Content */}
            <form
              onSubmit={handleSaveEmployeeDrawer}
              className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs"
            >
              {employeeDrawerError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{employeeDrawerError}</span>
                </div>
              )}

              {/* TAB 1: PERSONAL & EMERGENCY */}
              {employeeDrawerTab === 'personal' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Full Legal Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={employeeForm.name}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, name: e.target.value }))
                        }
                        placeholder="e.g., Chinedu Okafor"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        value={employeeForm.email}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                        placeholder="staff@company.ng"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        value={employeeForm.phone}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, phone: e.target.value }))
                        }
                        placeholder="0803 123 4567"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Gender
                      </label>
                      <select
                        value={employeeForm.gender}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            gender: e.target.value as EmployeeGender,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={employeeForm.dateOfBirth}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Residential Address
                      </label>
                      <input
                        type="text"
                        value={employeeForm.residentialAddress}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            residentialAddress: e.target.value,
                          }))
                        }
                        placeholder="Street address, area & city"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                  </div>

                  {/* Emergency Contact / Guarantor */}
                  <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-[#09090B]/40 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        Emergency Contact &amp; Guarantor
                      </div>
                      <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#10B981] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={employeeForm.guarantorVerified}
                          onChange={(e) =>
                            setEmployeeForm((prev) => ({
                              ...prev,
                              guarantorVerified: e.target.checked,
                            }))
                          }
                          className="rounded accent-[#10B981]"
                        />
                        <span>Guarantor Verified</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                          Guarantor / Contact Name
                        </label>
                        <input
                          type="text"
                          value={employeeForm.emergencyContactName}
                          onChange={(e) =>
                            setEmployeeForm((prev) => ({
                              ...prev,
                              emergencyContactName: e.target.value,
                            }))
                          }
                          placeholder="Full name"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                          Relationship
                        </label>
                        <input
                          type="text"
                          value={employeeForm.emergencyContactRelationship}
                          onChange={(e) =>
                            setEmployeeForm((prev) => ({
                              ...prev,
                              emergencyContactRelationship: e.target.value,
                            }))
                          }
                          placeholder="e.g., Spouse, Sibling"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                          Contact Phone
                        </label>
                        <input
                          type="tel"
                          value={employeeForm.emergencyContactPhone}
                          onChange={(e) =>
                            setEmployeeForm((prev) => ({
                              ...prev,
                              emergencyContactPhone: e.target.value,
                            }))
                          }
                          placeholder="0802 000 0000"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: JOB, BRANCH & POS ACCESS */}
              {employeeDrawerTab === 'job_pos' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Job Title
                      </label>
                      <input
                        type="text"
                        value={employeeForm.jobTitle}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, jobTitle: e.target.value }))
                        }
                        placeholder="e.g., Senior POS Cashier"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Department
                      </label>
                      <select
                        value={employeeForm.department}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            department: e.target.value as EmployeeDepartment,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        {EMPLOYEE_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Primary Branch
                      </label>
                      <select
                        value={employeeForm.branchId}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, branchId: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name} ({b.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Secondary Branch (Optional)
                      </label>
                      <select
                        value={employeeForm.secondaryBranchId}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            secondaryBranchId: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        <option value="">None (Primary branch only)</option>
                        {branches
                          .filter((b) => b.id !== employeeForm.branchId)
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Employment Type
                      </label>
                      <select
                        value={employeeForm.employmentType}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            employmentType: e.target.value as EmployeeEmploymentType,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        {EMPLOYEE_EMPLOYMENT_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Hire Date
                      </label>
                      <input
                        type="date"
                        value={employeeForm.hireDate}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, hireDate: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Employment Status
                      </label>
                      <select
                        value={employeeForm.status}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            status: e.target.value as EmployeeDirectoryStatus,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        {EMPLOYEE_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        RBAC System Role
                      </label>
                      <select
                        value={employeeForm.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as StaffRole;
                          setEmployeeForm((prev) => ({
                            ...prev,
                            role: nextRole,
                            department: getDefaultDepartmentForRole(nextRole),
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        <option value="cashier">POS Cashier</option>
                        <option value="supervisor">Shift Supervisor</option>
                        <option value="manager">Branch Manager</option>
                        <option value="stock_manager">Inventory &amp; Stock Lead</option>
                        <option value="hr_payroll">People Ops / HR</option>
                        <option value="owner">Owner / Admin</option>
                      </select>
                    </div>
                  </div>

                  {/* 4-Digit POS Register PIN */}
                  {(() => {
                    const pinStatus = isPosPinUniqueAmongActiveStaff({
                      pin: employeeForm.pin,
                      staffMembers,
                      excludeStaffId: employeeForm.id,
                    });
                    return (
                      <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-[#09090B]/40 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                            <KeyRound className="w-3.5 h-3.5 text-[#2563EB]" />
                            <span>4-Digit POS Register PIN</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setEmployeeForm((prev) => ({
                                ...prev,
                                pin: generateUniqueFourDigitPin(staffMembers, prev.id),
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-bold text-[#2563EB] hover:border-[#2563EB] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Auto-Generate Unique PIN</span>
                          </button>
                        </div>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={employeeForm.pin}
                          onChange={(e) =>
                            setEmployeeForm((prev) => ({
                              ...prev,
                              pin: e.target.value.replace(/\D/g, '').slice(0, 4),
                            }))
                          }
                          placeholder={employeeForm.id ? '•••• (keep existing)' : '4 digits (e.g., 4192)'}
                          className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-mono text-sm font-bold tracking-[0.25em] text-[#09090B] dark:text-[#FAFAFA]"
                        />
                        <div
                          className={`text-[11px] font-semibold flex items-center gap-1.5 ${
                            pinStatus.valid ? 'text-[#10B981]' : 'text-[#E11D48]'
                          }`}
                        >
                          {pinStatus.valid ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {employeeForm.pin === '••••'
                                  ? 'Existing hashed PIN preserved. Type 4 digits or Auto-Generate to rotate.'
                                  : 'Unique POS Register PIN ready for cashier terminal sign-in.'}
                              </span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>{pinStatus.error}</span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* TAB 3: COMPENSATION & VERIFIED BANK PAYOUT */}
              {employeeDrawerTab === 'comp_bank' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Pay Structure
                      </label>
                      <select
                        value={employeeForm.payStructure}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            payStructure: e.target.value as PayStructureMode,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        <option value="monthly_salary">Monthly Salary</option>
                        <option value="daily_shift_rate">Daily Shift Rate</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Pay Cadence
                      </label>
                      <select
                        value={employeeForm.payCadence}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            payCadence: e.target.value as PayCadence,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      >
                        <option value="monthly">Monthly</option>
                        <option value="bi_weekly">Bi-Weekly</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        {employeeForm.payStructure === 'daily_shift_rate'
                          ? `Daily Shift Rate (${activeCurrencyCode})`
                          : `Base Salary (${activeCurrencyCode})`}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={employeeForm.basePay}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, basePay: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        POS Sales Commission (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.1"
                        value={employeeForm.posSalesCommissionPercent}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            posSalesCommissionPercent: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Housing Allowance ({activeCurrencyCode})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={employeeForm.housingAllowance}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            housingAllowance: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Transport Allowance ({activeCurrencyCode})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={employeeForm.transportAllowance}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({
                            ...prev,
                            transportAllowance: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                  </div>

                  {/* Statutory Toggles + Live Breakdown */}
                  {(() => {
                    const monthlyBase =
                      employeeForm.payStructure === 'daily_shift_rate'
                        ? (Number(employeeForm.basePay) || 0) * 22
                        : Number(employeeForm.basePay) || 0;
                    const housingVal = Math.max(0, Number(employeeForm.housingAllowance) || 0);
                    const transportVal = Math.max(0, Number(employeeForm.transportAllowance) || 0);
                    const stat = computeNigerianStatutoryDeductions({
                      basicSalary: monthlyBase,
                      housingAllowance: housingVal,
                      transportAllowance: transportVal,
                      applyPayeTax: employeeForm.applyPayeTax,
                      applyPension: employeeForm.applyPension,
                      applyNhf: employeeForm.applyNhf,
                    });
                    const estGross = monthlyBase + housingVal + transportVal;
                    const estNet = Math.max(0, estGross - stat.totalStatutoryDeductions);

                    return (
                      <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-[#09090B]/40 p-4 space-y-3">
                        <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          Nigerian Statutory Deductions
                        </div>
                        <div className="flex flex-wrap gap-4">
                          <label className="inline-flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={employeeForm.applyPayeTax}
                              onChange={(e) =>
                                setEmployeeForm((prev) => ({
                                  ...prev,
                                  applyPayeTax: e.target.checked,
                                }))
                              }
                              className="rounded accent-[#2563EB]"
                            />
                            <span>Apply PAYE Tax</span>
                          </label>
                          <label className="inline-flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={employeeForm.applyPension}
                              onChange={(e) =>
                                setEmployeeForm((prev) => ({
                                  ...prev,
                                  applyPension: e.target.checked,
                                }))
                              }
                              className="rounded accent-[#2563EB]"
                            />
                            <span>Apply Pension (8% Employee)</span>
                          </label>
                          <label className="inline-flex items-center gap-2 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={employeeForm.applyNhf}
                              onChange={(e) =>
                                setEmployeeForm((prev) => ({
                                  ...prev,
                                  applyNhf: e.target.checked,
                                }))
                              }
                              className="rounded accent-[#2563EB]"
                            />
                            <span>Apply NHF (2.5%)</span>
                          </label>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px]">
                          <div>
                            <div className="text-zinc-400 text-[10px]">EST. MONTHLY GROSS</div>
                            <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {formatAmount(estGross)}
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-400 text-[10px]">PAYE / PENSION / NHF</div>
                            <div className="font-bold text-[#E11D48]">
                              -{formatAmount(stat.totalStatutoryDeductions)}
                            </div>
                          </div>
                          <div className="sm:col-span-2 sm:text-right">
                            <div className="text-zinc-400 text-[10px]">EST. MONTHLY NET PAY</div>
                            <div className="font-bold text-sm text-[#10B981]">
                              {formatAmount(estNet)}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Bank Payout & Automatic 10-Digit NUBAN Resolver */}
                  <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Verified Bank Payout Destination (NUBAN)</span>
                      </div>
                      {nubanResolving ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#2563EB]">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>Verifying account name...</span>
                        </span>
                      ) : employeeForm.nubanVerified ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 text-[10px] font-mono font-bold text-[#10B981]">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Verified NUBAN</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                          Nigerian Bank (CBN)
                        </label>
                        <select
                          value={employeeForm.bankCode}
                          onChange={(e) => {
                            const selected = NIGERIAN_CBN_BANKS.find(
                              (b) => b.code === e.target.value
                            );
                            setEmployeeForm((prev) => ({
                              ...prev,
                              bankCode: e.target.value,
                              bankName: selected?.name || prev.bankName,
                              nubanVerified: false,
                            }));
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                        >
                          {NIGERIAN_CBN_BANKS.map((bank) => (
                            <option key={bank.code} value={bank.code}>
                              {bank.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                          10-Digit NUBAN Account Number
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={10}
                          value={employeeForm.accountNumber}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                            setEmployeeForm((prev) => ({
                              ...prev,
                              accountNumber: digits,
                              nubanVerified: false,
                            }));
                          }}
                          placeholder="Enter 10-digit NUBAN"
                          className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                        Resolved Account Holder Name
                      </label>
                      <input
                        type="text"
                        value={employeeForm.accountName}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, accountName: e.target.value }))
                        }
                        placeholder="Auto-resolved when 10 digits are entered"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                      />
                      {nubanLookupError && (
                        <div className="mt-1 text-[11px] font-semibold text-[#E11D48]">
                          {nubanLookupError}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: COMPLIANCE IDS & HR DOCUMENTS */}
              {employeeDrawerTab === 'compliance_docs' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        NIN (National ID Number)
                      </label>
                      <input
                        type="text"
                        value={employeeForm.ninInput}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, ninInput: e.target.value }))
                        }
                        placeholder="11-digit NIN"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                      {employeeForm.ninInput.trim() && (
                        <div className="mt-1 font-mono text-[10px] text-zinc-500">
                          Stored masked preview: {maskComplianceId(employeeForm.ninInput)}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        BVN (Bank Verification Number)
                      </label>
                      <input
                        type="text"
                        value={employeeForm.bvnInput}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, bvnInput: e.target.value }))
                        }
                        placeholder="11-digit BVN"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                      {employeeForm.bvnInput.trim() && (
                        <div className="mt-1 font-mono text-[10px] text-zinc-500">
                          Stored masked preview: {maskComplianceId(employeeForm.bvnInput)}
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Tax ID (TIN)
                      </label>
                      <input
                        type="text"
                        value={employeeForm.taxId}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, taxId: e.target.value }))
                        }
                        placeholder="FIRS / State PAYE TIN"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Pension PFA Name
                      </label>
                      <input
                        type="text"
                        value={employeeForm.pensionPfa}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, pensionPfa: e.target.value }))
                        }
                        placeholder="e.g., Stanbic IBTC Pension, ARM"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                        Pension RSA PIN
                      </label>
                      <input
                        type="text"
                        value={employeeForm.rsaPin}
                        onChange={(e) =>
                          setEmployeeForm((prev) => ({ ...prev, rsaPin: e.target.value }))
                        }
                        placeholder="e.g., PEN100492817412"
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[#09090B] dark:text-[#FAFAFA]"
                      />
                    </div>
                  </div>

                  {/* HR Documents Checklist */}
                  <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3">
                    <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      HR Onboarding Documents Checklist
                    </div>
                    <div className="space-y-2.5">
                      {employeeForm.hrDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]"
                        >
                          <div>
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {doc.label}
                            </div>
                            <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                              {doc.status === 'uploaded'
                                ? `${doc.fileName || 'Document attached'} · Uploaded ${doc.uploadedAt || todayIso}`
                                : 'Awaiting upload or verification'}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border ${
                                doc.status === 'uploaded'
                                  ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
                                  : 'bg-[#E11D48]/10 border-[#E11D48]/30 text-[#E11D48]'
                              }`}
                            >
                              {doc.status === 'uploaded' ? 'Uploaded' : 'Missing'}
                            </span>

                            <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-semibold text-[#2563EB] hover:border-[#2563EB] cursor-pointer">
                              <span>Upload File</span>
                              <input
                                type="file"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  setEmployeeForm((prev) => ({
                                    ...prev,
                                    hrDocuments: prev.hrDocuments.map((d) =>
                                      d.key === doc.key
                                        ? {
                                            ...d,
                                            status: 'uploaded',
                                            fileName: f.name,
                                            uploadedAt: todayIso,
                                          }
                                        : d
                                    ),
                                  }));
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                setEmployeeForm((prev) => ({
                                  ...prev,
                                  hrDocuments: prev.hrDocuments.map((d) =>
                                    d.key === doc.key
                                      ? {
                                          ...d,
                                          status:
                                            d.status === 'uploaded' ? 'missing' : 'uploaded',
                                          fileName:
                                            d.status === 'uploaded'
                                              ? undefined
                                              : `${doc.key}.pdf`,
                                          uploadedAt:
                                            d.status === 'uploaded' ? undefined : todayIso,
                                        }
                                      : d
                                  ),
                                }))
                              }
                              className="px-2 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-[10.5px] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                            >
                              {doc.status === 'uploaded' ? 'Clear' : 'Mark On File'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Drawer Sticky Bottom Bar */}
              <div className="pt-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {employeeDrawerTab !== 'personal' && (
                    <button
                      type="button"
                      onClick={() => {
                        const order: EmployeeDrawerTab[] = [
                          'personal',
                          'job_pos',
                          'comp_bank',
                          'compliance_docs',
                        ];
                        const idx = order.indexOf(employeeDrawerTab);
                        if (idx > 0) setEmployeeDrawerTab(order[idx - 1]);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                    >
                      Previous
                    </button>
                  )}
                  {employeeDrawerTab !== 'compliance_docs' && (
                    <button
                      type="button"
                      onClick={() => {
                        const order: EmployeeDrawerTab[] = [
                          'personal',
                          'job_pos',
                          'comp_bank',
                          'compliance_docs',
                        ];
                        const idx = order.indexOf(employeeDrawerTab);
                        if (idx < order.length - 1) setEmployeeDrawerTab(order[idx + 1]);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB] text-xs font-bold cursor-pointer"
                    >
                      Next Section
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEmployeeDrawerOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="save-employee-profile-btn"
                    className="px-5 py-2 rounded-full bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-bold cursor-pointer tactile-btn-shadow"
                  >
                    Save Employee Record
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: BULK CSV EMPLOYEE IMPORT */}
      {bulkCsvModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            data-testid="bulk-csv-employee-modal"
            className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                  BULK EMPLOYEE ONBOARDING
                </div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-0.5">
                  Bulk Import Employees via CSV
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBulkCsvModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                <div className="space-y-0.5">
                  <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    1. Download CSV Template or Upload Your Sheet
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Supports branch codes, departments, 4-digit POS PINs, salary structures, and 10-digit NUBANs.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSampleEmployeeCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Download Sample CSV Template</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{bulkCsvFileName ? bulkCsvFileName : 'Upload CSV File'}</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleBulkCsvFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                  Paste CSV Data (or preview uploaded file)
                </label>
                <textarea
                  rows={5}
                  value={bulkCsvText}
                  onChange={(e) => setBulkCsvText(e.target.value)}
                  placeholder="Full Name,Email,Phone,Department,Branch Code,RBAC Role,POS PIN,Base Salary,Bank Name,Account Number..."
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]"
                />
              </div>

              {/* Validation Preview Table */}
              {parsedBulkCsvRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Validation Preview ({parsedBulkCsvRows.length} rows)
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      <span className="text-[#10B981] font-bold">
                        {validBulkCsvRows.length} Valid
                      </span>
                      <span className="text-zinc-400">·</span>
                      <span className="text-[#E11D48] font-bold">
                        {parsedBulkCsvRows.length - validBulkCsvRows.length} Errors
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-x-auto max-h-64">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-[10px] font-bold uppercase text-zinc-500">
                          <th className="py-2 px-3">Row</th>
                          <th className="py-2 px-3">Employee</th>
                          <th className="py-2 px-3">Branch &amp; Dept</th>
                          <th className="py-2 px-3">PIN</th>
                          <th className="py-2 px-3 text-right">Base Pay</th>
                          <th className="py-2 px-3">Validation Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-[11px]">
                        {parsedBulkCsvRows.map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="py-2 px-3 font-mono text-zinc-500">
                              #{row.rowNumber}
                            </td>
                            <td className="py-2 px-3 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {row.staff.name || 'Missing Name'}
                            </td>
                            <td className="py-2 px-3 text-zinc-600 dark:text-zinc-300">
                              {getBranchName(row.staff.branchId)} · {row.staff.department}
                            </td>
                            <td className="py-2 px-3 font-mono">{row.staff.pin ? '••••' : '—'}</td>
                            <td className="py-2 px-3 text-right font-mono">
                              {formatAmount(row.compensation.basePay)}
                            </td>
                            <td className="py-2 px-3">
                              {row.valid ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#10B981]/10 text-[#10B981] font-mono font-bold text-[10px]">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Ready
                                </span>
                              ) : (
                                <span className="text-[#E11D48] font-semibold">
                                  {row.errors.join(' ')}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-end gap-2 bg-[#F7F7F5]/60 dark:bg-[#09090B]/40">
              <button
                type="button"
                onClick={() => setBulkCsvModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={validBulkCsvRows.length === 0}
                onClick={handleCommitBulkCsvImport}
                data-testid="commit-bulk-csv-import-btn"
                className="px-5 py-2 rounded-full bg-[#09090B] dark:bg-[#FAFAFA] disabled:opacity-40 text-white dark:text-[#09090B] text-xs font-bold cursor-pointer"
              >
                Import {validBulkCsvRows.length} Valid Employee
                {validBulkCsvRows.length === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
