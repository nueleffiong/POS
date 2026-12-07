import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import type {
  PayCadence,
  PayrollLineAdjustmentItem,
  PayrollRun,
  PayrollRunItem,
  StaffMember,
} from '../types/paysync';
import {
  buildDefaultCompensationProfile,
  canManageHrPayroll,
  computePayrollLineTotals,
  generateBankPayoutCsv,
  getDefaultJobTitleForRole,
  getPayCadenceLabel,
  sumLineItems,
} from '../utils/hrPayrollLogic';
import { getReceiptPrintPageCssRule, triggerIsolatedDomPrint } from '../utils/printIsolation';

type HrTab = 'payroll' | 'roster';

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
  } = usePaySync();

  const hasAccess = canManageHrPayroll(currentUser?.role);

  const [activeTab, setActiveTab] = useState<HrTab>('payroll');
  const [branchFilter, setBranchFilter] = useState<string>('all');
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

  // Scoped active staff (exclude sales agents & internal admins from store payroll)
  const payrollEligibleStaff = useMemo(
    () =>
      staffMembers.filter(
        (s) =>
          s.status === 'active' &&
          s.role !== 'sales_agent' &&
          s.role !== 'paysyncos_internal_admin'
      ),
    [staffMembers]
  );

  const filteredRosterStaff = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return payrollEligibleStaff.filter((s) => {
      if (branchFilter !== 'all' && s.branchId !== branchFilter) return false;
      if (!q) return true;
      const profile =
        hrCompensationProfiles.find((p) => p.staffId === s.id) ||
        buildDefaultCompensationProfile(s, activeBusiness.id);
      return (
        s.name.toLowerCase().includes(q) ||
        (profile.jobTitle || '').toLowerCase().includes(q) ||
        (profile.bankName || '').toLowerCase().includes(q)
      );
    });
  }, [
    payrollEligibleStaff,
    branchFilter,
    rosterSearch,
    hrCompensationProfiles,
    activeBusiness.id,
  ]);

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

  // Handlers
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
            <span>Compensation Roster</span>
            <Users className="w-4 h-4 text-[#09090B] dark:text-[#FAFAFA]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]">
            {payrollEligibleStaff.length} Staff
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {cadenceSummary.monthly} Monthly · {cadenceSummary.biWeekly} Bi-Weekly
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
          <span>Compensation Roster ({filteredRosterStaff.length})</span>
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

      {/* TAB 2: EMPLOYEE COMPENSATION ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative max-w-sm w-full">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Search employee, job title, or bank..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              Showing {filteredRosterStaff.length} salaried employee{filteredRosterStaff.length === 1 ? '' : 's'}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden spatial-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]/60 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-4">Employee &amp; Job Title</th>
                    <th className="py-3 px-3">Branch Assignment</th>
                    <th className="py-3 px-3">Pay Frequency</th>
                    <th className="py-3 px-3 text-right">Base Salary</th>
                    <th className="py-3 px-3 text-right">Default Allowances</th>
                    <th className="py-3 px-3">Bank Payout Details</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                  {filteredRosterStaff.map((staff) => {
                    const profile = getProfileForStaff(staff);
                    const staffPending = pendingAdvances.filter(
                      (a) => a.staffId === staff.id
                    );
                    const staffPendingSum = staffPending.reduce((s, a) => s + a.amount, 0);

                    return (
                      <tr
                        key={staff.id}
                        className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                            {staff.name}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {profile.jobTitle || getDefaultJobTitleForRole(staff.role)}
                          </div>
                          {staffPending.length > 0 && (
                            <div className="mt-1 font-mono text-[10px] font-bold text-[#E11D48]">
                              {staffPending.length} pending advance/deduction (-{formatAmount(staffPendingSum)})
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-zinc-700 dark:text-zinc-300 font-medium">
                          {getBranchName(profile.branchId || staff.branchId)}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-mono text-[11px] font-semibold text-[#2563EB]">
                            {getPayCadenceLabel(profile.payCadence)}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          {formatAmount(profile.basePay)}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="font-mono tabular-nums font-semibold text-[#10B981]">
                            +{formatAmount(profile.fixedAllowance)}
                          </div>
                          {profile.allowanceItems && profile.allowanceItems.length > 0 && (
                            <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                              {profile.allowanceItems
                                .map((a) => `${a.label}: ${formatAmount(a.amount)}`)
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                            {profile.bankName || 'Bank pending'}
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            {profile.accountNumber || 'No account number'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAdvanceModal(staff.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#E11D48]/50 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                            >
                              <CreditCard className="w-3 h-3 text-[#E11D48]" />
                              <span>Advance / Deduction</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`edit-comp-${staff.id}`}
                              onClick={() => openCompensationEditor(staff)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-[11px] font-bold hover:opacity-90 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Configure Pay</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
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
    </div>
  );
};
