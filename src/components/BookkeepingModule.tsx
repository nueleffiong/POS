import React, { useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { useI18n } from '../context/I18nContext';
import { OperatingExpense, CustomerDebt } from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  BookOpen,
  TrendingUp,
  Download,
  Plus,
  CheckCircle,
  AlertCircle,
  X,
  Fuel,
  Users,
  MessageSquare,
  Bot,
  Sparkles,
  UserPlus,
  ChevronDown,
  FileSpreadsheet,
  Gift,
  ArrowUpRight,
  CreditCard,
  Building2,
  Edit2,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { DebtRecoveryCopilotModal } from './copilot/DebtRecoveryCopilotModal';
import { AddManualDebtorDrawer } from './copilot/AddManualDebtorDrawer';
import { getDebtAgingBuckets } from '../utils/aiCopilotLogic';
import { computeRecoverableInputVat, resolveExpenseCategoryLabel } from '../utils/mbiteUpgradesLogic';
import { generateQuickBooksCsv, generateXeroCsv } from '../utils/globalCommercialLogic';
import {
  buildReconciledLedgerEntries,
  CardAndBankFeeItem,
  CardAndBankFeeSourceType,
  isCardAndBankFeeExpense,
  roundCurrency2,
} from '../utils/bookkeepingFeesLogic';

export const BookkeepingModule: React.FC = () => {
  const {
    pnlMetrics,
    giftCardLiabilitySummary,
    ledgerEntries,
    expenses,
    recordExpense,
    recordManualFeeAdjustment,
    deleteManualFeeAdjustment,
    updateOrderFeeOverride,
    updateBankFeeExpenseAmount,
    customerDebts,
    recordDebtRepayment,
    markDebtSettled,
    reconciliationRuns,
    orders,
    currentTenant,
    regionalTax,
    activeBusiness,
    activeGlobalCountry,
    activeCurrencyCode,
    formatAmount,
  } = usePaySync();

  const { t } = useI18n();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const taxRatePercent = activeBusiness.taxRatePercent ?? regionalTax?.ratePercent ?? activeGlobalCountry.defaultTaxRate;
  const taxLabel = activeBusiness.taxLabel || activeGlobalCountry.taxLabel || 'VAT';
  const taxAuthorityShort = taxLabel;
  const taxAuthorityFull =
    activeGlobalCountry.taxAuthority || regionalTax?.regulator || 'Tax Authority';

  // Active Tab (4 clean single-row tabs only)
  const [activeTab, setActiveTab] = useState<'pnl' | 'ledger' | 'expenses' | 'debtors'>('pnl');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Ledger Filters & Fee Breakdown Drawer
  const [accountFilter, setAccountFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [feeBreakdownOpen, setFeeBreakdownOpen] = useState<boolean>(false);
  const [feeSourceFilter, setFeeSourceFilter] = useState<'all' | CardAndBankFeeSourceType>('all');

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [selectedDebt, setSelectedDebt] = useState<CustomerDebt | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState<number>(0);
  const [vatExportNotice, setVatExportNotice] = useState<string | null>(null);

  // Copilot Debt Recovery Modal & Manual Debtor Drawer
  const [copilotDebtModalOpen, setCopilotDebtModalOpen] = useState(false);
  const [selectedCopilotDebt, setSelectedCopilotDebt] = useState<CustomerDebt | null>(null);
  const [manualDebtorDrawerOpen, setManualDebtorDrawerOpen] = useState(false);

  // Expense Form
  const [expenseForm, setExpenseForm] = useState({
    category: 'Utilities / Electricity' as OperatingExpense['category'],
    customCategory: '',
    hasVatInvoice: false,
    amount: 150,
    description: 'Monthly Electricity & Store Utilities Bill',
    accountPaidFrom: 'Cash Drawer' as OperatingExpense['accountPaidFrom'],
    beneficiary: 'City Power & Utilities',
    receiptNumber: `EXP-UTL-${Math.floor(100 + Math.random() * 900)}`,
  });
  const [expenseFormError, setExpenseFormError] = useState<string | null>(null);

  // Manual Fee Adjustment / Override Modal
  const [feeEditModalOpen, setFeeEditModalOpen] = useState(false);
  const [feeEditTarget, setFeeEditTarget] = useState<{
    kind: 'new_manual' | 'manual_ledger' | 'order_override' | 'bank_expense';
    id?: string;
    refId: string;
    description: string;
    account: string;
    amount: number;
    hasExistingOverride?: boolean;
  } | null>(null);
  const [feeEditError, setFeeEditError] = useState<string | null>(null);

  const reconciledLedger = useMemo(
    () => buildReconciledLedgerEntries(ledgerEntries, pnlMetrics.feeBreakdown, orders),
    [ledgerEntries, pnlMetrics.feeBreakdown, orders]
  );

  const ledgerAccountOptions = useMemo(() => {
    const base = new Set<string>([
      'Primary Bank Account',
      'Moniepoint MFB',
      'OPay Merchant',
      'Card Settlement Account',
      'Cash Drawer',
      'General Safe',
    ]);
    reconciledLedger.forEach((entry) => {
      if (entry.account) base.add(entry.account);
    });
    return Array.from(base);
  }, [reconciledLedger]);

  const filteredLedger = useMemo(
    () =>
      reconciledLedger.filter((entry) => {
        const matchesAccount = accountFilter === 'All' || entry.account === accountFilter;
        const matchesType = typeFilter === 'All' || entry.type === typeFilter;
        return matchesAccount && matchesType;
      }),
    [reconciledLedger, accountFilter, typeFilter]
  );

  const filteredFeeLedgerTotal = useMemo(
    () =>
      roundCurrency2(
        filteredLedger
          .filter((entry) => entry.type === 'pos_fee')
          .reduce((sum, entry) => sum + (entry.debit || 0), 0)
      ),
    [filteredLedger]
  );

  const filteredFeeBreakdown = useMemo(() => {
    if (feeSourceFilter === 'all') return pnlMetrics.feeBreakdown;
    if (feeSourceFilter === 'bank_reconciliation') {
      return pnlMetrics.feeBreakdown.filter((item) => item.sourceType !== 'pos_rail');
    }
    return pnlMetrics.feeBreakdown.filter((item) => item.sourceType === feeSourceFilter);
  }, [pnlMetrics.feeBreakdown, feeSourceFilter]);

  const handleJumpToFeeLedger = () => {
    setFeeBreakdownOpen(false);
    setAccountFilter('All');
    setTypeFilter('pos_fee');
    setActiveTab('ledger');
  };

  const openAddManualFeeModal = () => {
    setFeeEditTarget({
      kind: 'new_manual',
      refId: `ADJ-FEE-${Math.floor(1000 + Math.random() * 9000)}`,
      description: 'Manual Card / Bank Processing Fee Adjustment',
      account: ledgerAccountOptions[0] || 'Primary Bank Account',
      amount: 0,
    });
    setFeeEditError(null);
    setFeeEditModalOpen(true);
  };

  const openEditBreakdownFeeModal = (item: CardAndBankFeeItem) => {
    if (item.orderId) {
      setFeeEditTarget({
        kind: 'order_override',
        id: item.orderId,
        refId: item.refId,
        description: `${item.sourceLabel} (${item.refId})`,
        account: item.channelOrAccount,
        amount: item.feeAmount,
        hasExistingOverride: item.feeSourceKind === 'manual_entry',
      });
    } else if (item.expenseId) {
      setFeeEditTarget({
        kind: 'bank_expense',
        id: item.expenseId,
        refId: item.refId,
        description: item.sourceLabel,
        account: item.channelOrAccount,
        amount: item.feeAmount,
      });
    } else {
      setFeeEditTarget({
        kind: 'manual_ledger',
        id: item.ledgerEntryId,
        refId: item.refId,
        description: item.sourceLabel,
        account: item.channelOrAccount,
        amount: item.feeAmount,
      });
    }
    setFeeEditError(null);
    setFeeEditModalOpen(true);
  };

  const openEditLedgerFeeModal = (entry: (typeof reconciledLedger)[number]) => {
    const matchedBreakdown = pnlMetrics.feeBreakdown.find(
      (item) =>
        `ledg-proj-${item.id}` === entry.id ||
        item.ledgerEntryId === entry.id ||
        item.ledgerRefId.toUpperCase() === entry.refId.toUpperCase() ||
        item.refId.toUpperCase() === entry.refId.toUpperCase()
    );
    if (matchedBreakdown) {
      openEditBreakdownFeeModal(matchedBreakdown);
      return;
    }
    setFeeEditTarget({
      kind: 'manual_ledger',
      id: entry.id,
      refId: entry.refId,
      description: entry.description,
      account: entry.account,
      amount: entry.debit || 0,
    });
    setFeeEditError(null);
    setFeeEditModalOpen(true);
  };

  const handleSaveFeeAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeEditTarget) return;

    const cleanAmount = roundCurrency2(Number(feeEditTarget.amount) || 0);
    if (feeEditTarget.kind === 'new_manual' || feeEditTarget.kind === 'manual_ledger') {
      if (cleanAmount <= 0) {
        setFeeEditError('Please enter a fee amount greater than zero.');
        return;
      }
      if (!feeEditTarget.description.trim()) {
        setFeeEditError('Please provide a description for this fee entry.');
        return;
      }
      recordManualFeeAdjustment({
        id: feeEditTarget.kind === 'manual_ledger' ? feeEditTarget.id : undefined,
        refId: feeEditTarget.refId,
        description: feeEditTarget.description,
        account: feeEditTarget.account,
        amount: cleanAmount,
      });
    } else if (feeEditTarget.kind === 'order_override' && feeEditTarget.id) {
      if (cleanAmount < 0) {
        setFeeEditError('Fee amount cannot be negative.');
        return;
      }
      updateOrderFeeOverride(feeEditTarget.id, cleanAmount);
    } else if (feeEditTarget.kind === 'bank_expense' && feeEditTarget.id) {
      if (cleanAmount < 0) {
        setFeeEditError('Fee amount cannot be negative.');
        return;
      }
      updateBankFeeExpenseAmount(feeEditTarget.id, cleanAmount);
    }

    setFeeEditModalOpen(false);
    setFeeEditTarget(null);
  };

  // Calculate 7.5% Output VAT Collected & Recoverable Input VAT on Expenses
  const totalVatCollected = orders.reduce((sum, o) => sum + (o.vatAmount || 0), 0);
  const totalRecoverableInputVat = expenses.reduce((sum, e) => sum + (e.inputVatAmount || 0), 0);
  const taxableTurnover = orders.filter((o) => o.isVatApplied).reduce((sum, o) => sum + o.subtotal, 0);
  const previewInputVat = computeRecoverableInputVat(
    expenseForm.amount,
    expenseForm.hasVatInvoice,
    regionalTax?.ratePercent || 7.5
  );

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (expenseForm.amount <= 0) return;
    if (expenseForm.category === 'Others' && !expenseForm.customCategory.trim()) {
      setExpenseFormError('Please specify a custom expense category when "Others" is selected.');
      return;
    }

    const inputVatAmount = computeRecoverableInputVat(
      expenseForm.amount,
      expenseForm.hasVatInvoice,
      regionalTax?.ratePercent || 7.5
    );

    recordExpense({
      category: expenseForm.category,
      customCategory: expenseForm.category === 'Others' ? expenseForm.customCategory.trim() : undefined,
      hasVatInvoice: expenseForm.hasVatInvoice,
      inputVatAmount,
      amount: expenseForm.amount,
      description: expenseForm.description,
      accountPaidFrom: expenseForm.accountPaidFrom,
      beneficiary: expenseForm.beneficiary,
      recordedBy: 'Blessing Okon (Store Cashier)',
      receiptNumber: expenseForm.receiptNumber,
    });

    setExpenseFormError(null);
    setExpenseForm({
      category: 'Diesel / Generator Fuel',
      customCategory: '',
      hasVatInvoice: false,
      amount: 15000,
      description: '',
      accountPaidFrom: 'Cash Drawer',
      beneficiary: '',
      receiptNumber: `EXP-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setExpenseModalOpen(false);
  };

  const handleSaveDebtRepayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDebt || repaymentAmount <= 0) return;

    recordDebtRepayment(selectedDebt.id, repaymentAmount);
    setDebtModalOpen(false);
    setSelectedDebt(null);
  };

  const handleExportVAT = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        `MBITEOS - ${taxAuthorityShort} ${taxRatePercent}% VAT REMITTANCE SCHEDULE`,
        `Tax Authority: ${taxAuthorityFull}`,
        `Business: ${currentTenant.businessName}`,
        `Date: ${new Date().toISOString().slice(0, 10)}`,
        '',
        `Receipt Number,Date,Cashier,Payment Method,Subtotal (${activeCurrencyCode}),${taxLabel} ${taxRatePercent}% (${activeCurrencyCode}),Total Gross (${activeCurrencyCode})`,
        ...orders.map(
          (o) =>
            `${o.receiptNumber},${new Date(o.createdAt).toLocaleDateString()},${o.cashierName},${o.paymentMethod},${o.subtotal},${o.vatAmount},${o.totalAmount}`
        ),
        '',
        `OPERATING EXPENSES & RECOVERABLE INPUT ${taxLabel.toUpperCase()}`,
        `Date,Receipt Ref,Category,Description,Vendor / Paid To,Amount (${activeCurrencyCode}),${taxLabel} Invoice,Recoverable Input ${taxLabel} (${activeCurrencyCode})`,
        ...expenses.map(
          (e) =>
            `"${new Date(e.date).toLocaleDateString()}","${e.receiptNumber || e.id}","${resolveExpenseCategoryLabel(
              e.category,
              e.customCategory
            )}","${(e.description || '').replace(/"/g, '""')}","${e.beneficiary || 'Direct Store Vendor'}",${e.amount},${
              e.hasVatInvoice ? 'YES' : 'NO'
            },${e.inputVatAmount || 0}`
        ),
        '',
        `Total Taxable Turnover,${taxableTurnover}`,
        `Total Output VAT Collected,${totalVatCollected}`,
        `Total Recoverable Input VAT,${totalRecoverableInputVat}`,
        `Net VAT Payable to ${taxAuthorityShort},${Math.max(0, totalVatCollected - totalRecoverableInputVat)}`,
        '',
        'AGENT 4 — SIGNED-OFF BANK RECONCILIATION SUMMARY',
        ...(reconciliationRuns.filter((r) => r.status === 'signed_off').length > 0
          ? [
              'Bank Account,Period,Signed Off By,Opening Balance,Closing Balance,Drift,Match Rate (%),Bank Credits,Bank Debits,Fee Variances',
              ...reconciliationRuns
                .filter((r) => r.status === 'signed_off')
                .map(
                  (r) =>
                    `"${r.bankName} (${r.accountMasked})","${r.periodStart} to ${r.periodEnd}","${r.signedOffBy || 'Store Owner'}",${r.openingBalance},${r.closingBalance},${r.driftAmount},${r.summary.matchRatePercent},${r.summary.totalBankCredits},${r.summary.totalBankDebits},${r.summary.totalFeeVariancesAmount}`
                ),
            ]
          : ['Status,No signed-off bank reconciliation periods recorded yet']),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${taxAuthorityShort}_Tax_Pack_${currentTenant.businessName.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setVatExportNotice(`${taxAuthorityShort} Tax Pack CSV downloaded successfully.`);
    setTimeout(() => setVatExportNotice(null), 4000);
  };

  const handleExportLedger = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        'MBITEOS DOUBLE-ENTRY GENERAL LEDGER',
        `Business: ${currentTenant.businessName}`,
        '',
        `Date,Ref ID,Description,Account,Type,Debit (${activeCurrencyCode}),Credit (${activeCurrencyCode}),Balance (${activeCurrencyCode})`,
        ...reconciledLedger.map(
          (l) =>
            `"${new Date(l.date).toLocaleString()}","${l.refId}","${l.description}","${l.account}","${l.type}",${l.debit},${l.credit},${l.netBalance}`
        ),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `MbiteOS_General_Ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const triggerCsvDownload = (csvBody: string, filename: string, notice: string) => {
    const blob = new Blob([csvBody], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
    setVatExportNotice(notice);
    setTimeout(() => setVatExportNotice(null), 4500);
  };

  const handleExportXeroCsv = () => {
    const csv = generateXeroCsv({
      orders,
      expenses,
      business: {
        name: activeBusiness.name,
        taxLabel: activeBusiness.taxLabel,
        taxRatePercent: activeBusiness.taxRatePercent,
      },
    });
    triggerCsvDownload(
      csv,
      `MbiteOS_Xero_Export_${activeBusiness.name.replace(/\s+/g, '_')}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`,
      'Xero Accounting CSV downloaded (ContactName, InvoiceNumber, AccountCode, TaxType).'
    );
  };

  const handleExportQuickBooksCsv = () => {
    const csv = generateQuickBooksCsv({ orders, expenses });
    triggerCsvDownload(
      csv,
      `MbiteOS_QuickBooks_Export_${activeBusiness.name.replace(/\s+/g, '_')}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`,
      'QuickBooks Online CSV downloaded (Date, Transaction Type, Account, Amount).'
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
            {t('bookkeeping.title')}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {t('bookkeeping.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Primary Obsidian Record Expense Button */}
          <button
            type="button"
            data-testid="bookkeeping-record-expense-btn"
            onClick={() => setExpenseModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
          >
            <Plus className="w-3.5 h-3.5 text-[#10B981]" />
            <span>{t('bookkeeping.recordExpense')}</span>
          </button>

          {/* Secondary White Export Tax Pack & Accountant Dropdown */}
          <div className="relative">
            <button
              type="button"
              data-testid="bookkeeping-export-tax-btn"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <span>{t('bookkeeping.exportTaxPack')}</span>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
            </button>

            {exportMenuOpen && (
              <div
                data-testid="bookkeeping-export-dropdown"
                className="absolute end-0 mt-1.5 w-64 bg-white border border-[#E4E4E7] rounded-xl shadow-lg py-1.5 z-40"
              >
                <button
                  type="button"
                  data-testid="export-tax-schedule-opt"
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleExportVAT();
                  }}
                  className="w-full px-3.5 py-2.5 text-start hover:bg-[#F7F7F5] flex items-center gap-2.5 text-xs font-semibold text-[#09090B] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                  <div>
                    <div>Tax &amp; P&amp;L Schedule (PDF / CSV)</div>
                    <div className="text-[10.5px] font-normal text-zinc-500">
                      {taxAuthorityShort} filing summary &amp; profit sheet
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="export-xero-csv-opt"
                  onClick={handleExportXeroCsv}
                  className="w-full px-3.5 py-2.5 text-start hover:bg-[#F7F7F5] flex items-center gap-2.5 text-xs font-semibold text-[#09090B] cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <div>
                    <div>Export for Xero (.csv)</div>
                    <div className="text-[10.5px] font-normal text-zinc-500">
                      Invoices, expenses &amp; account codes
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  data-testid="export-quickbooks-csv-opt"
                  onClick={handleExportQuickBooksCsv}
                  className="w-full px-3.5 py-2.5 text-start hover:bg-[#F7F7F5] flex items-center gap-2.5 text-xs font-semibold text-[#09090B] cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <div>
                    <div>Export for QuickBooks (.csv)</div>
                    <div className="text-[10.5px] font-normal text-zinc-500">
                      Sales receipts, invoices &amp; expenses
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {vatExportNotice && (
        <div className="p-3 bg-[#10B981]/[0.08] border border-[#10B981]/30 text-[#10B981] text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          <span>{vatExportNotice}</span>
        </div>
      )}

      {/* P&L Cards Grid (Live Real-time Calculated!) */}
      <div data-testid="bookkeeping-pnl-kpi-strip" className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {/* 1. Gross Revenue */}
        <div className="bg-white dark:bg-[#111113] p-3.5 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] spatial-card">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('bookkeeping.kpi.grossSales')}
          </div>
          <div
            dir="ltr"
            className="text-base xl:text-lg font-mono font-black text-[#09090B] dark:text-[#FAFAFA] tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            {formatAmount(pnlMetrics.grossRevenue)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 mt-0.5">{orders.length} Rung Orders</div>
        </div>

        {/* 2. COGS */}
        <div className="bg-white dark:bg-[#111113] p-3.5 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] spatial-card">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('bookkeeping.kpi.cogs')}
          </div>
          <div
            dir="ltr"
            className="text-base xl:text-lg font-mono font-black text-[#E11D48] tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            -{formatAmount(pnlMetrics.cogs)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 mt-0.5">Wholesale purchase basis</div>
        </div>

        {/* 3. Gross Profit */}
        <div className="bg-white dark:bg-[#111113] p-3.5 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] spatial-card">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('bookkeeping.kpi.grossProfit')}
          </div>
          <div
            dir="ltr"
            className="text-base xl:text-lg font-mono font-black text-[#10B981] tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            {formatAmount(pnlMetrics.grossProfit)}
          </div>
          <div className="text-[10px] font-mono text-[#10B981] font-semibold mt-0.5">
            {pnlMetrics.grossRevenue > 0
              ? `${Math.round((pnlMetrics.grossProfit / pnlMetrics.grossRevenue) * 100)}% Gross Margin`
              : '0%'}
          </div>
        </div>

        {/* 4. Card & Bank Processing Fees (Interactive Breakdown Trigger) */}
        <button
          type="button"
          data-testid="bookkeeping-card-bank-fees-kpi"
          onClick={() => {
            setFeeSourceFilter('all');
            setFeeBreakdownOpen(true);
          }}
          className="bg-white dark:bg-[#111113] p-3.5 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB] dark:hover:border-[#2563EB] text-start transition cursor-pointer group spatial-card flex flex-col justify-between"
        >
          <div className="w-full flex items-center justify-between gap-1">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t('bookkeeping.kpi.cardBankFees')}
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-[#2563EB] opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition shrink-0" />
          </div>
          <div
            dir="ltr"
            className="text-base xl:text-lg font-mono font-black text-[#2563EB] tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            -{formatAmount(pnlMetrics.posFees)}
          </div>
          <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center justify-between gap-1 w-full">
            <span data-testid="bookkeeping-fees-source-label" className="truncate">
              {pnlMetrics.feeBreakdown.length > 0
                ? `${pnlMetrics.kpiSourceLabel} · ${pnlMetrics.feeBreakdown.length}`
                : 'No fee entries'}
            </span>
            <span className="text-[#2563EB] font-semibold shrink-0">Inspect</span>
          </div>
        </button>

        {/* 5. Operating Expenses */}
        <div className="bg-white dark:bg-[#111113] p-3.5 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] spatial-card">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('bookkeeping.kpi.operatingExpenses')}
          </div>
          <div
            dir="ltr"
            className="text-base xl:text-lg font-mono font-black text-zinc-700 dark:text-zinc-200 tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            -{formatAmount(pnlMetrics.operatingExpenses)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 mt-0.5">Utilities, Fuel &amp; Staff</div>
        </div>

        {/* 6. True Net Profit */}
        <div className="bg-[#09090B] dark:bg-[#18181B] p-3.5 rounded-2xl border border-[#09090B] dark:border-[#27272A] text-white tactile-btn-shadow">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
            {t('bookkeeping.kpi.netProfit')}
          </div>
          <div
            dir="ltr"
            className="text-lg xl:text-xl font-mono font-black text-[#10B981] tabular-nums mt-1 inline-block whitespace-nowrap [unicode-bidi:isolate]"
          >
            {formatAmount(pnlMetrics.netProfit)}
          </div>
          <div className="text-[10px] font-mono text-zinc-400 mt-0.5">After all fees &amp; overhead</div>
        </div>
      </div>

      {/* Gift Card Liability Ledger Summary Strip */}
      <div
        data-testid="bookkeeping-giftcard-liability-card"
        className="bg-white rounded-2xl border border-[#E4E4E7] spatial-card px-4 py-3 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3 min-w-[220px]">
          <div className="w-9 h-9 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/20 flex items-center justify-center shrink-0">
            <Gift className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#09090B] flex items-center gap-2">
              <span>Gift Card Liability</span>
              <span className="px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-[10px] font-mono font-semibold text-zinc-600">
                {giftCardLiabilitySummary.activeCardsCount} active
              </span>
            </div>
            <p className="text-[11px] text-zinc-500">
              Prepaid gift card sales stay in Liability until redeemed at POS checkout.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 sm:gap-7">
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              Unredeemed Liability
            </div>
            <div
              dir="ltr"
              className="text-sm font-mono font-black text-[#2563EB] tabular-nums"
            >
              {formatAmount(giftCardLiabilitySummary.unredeemedLiability)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              Sold / Reloaded (POS)
            </div>
            <div
              dir="ltr"
              className="text-sm font-mono font-bold text-[#09090B] tabular-nums"
            >
              {formatAmount(giftCardLiabilitySummary.soldViaPosAmount)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
              Redeemed to Sales
            </div>
            <div
              dir="ltr"
              className="text-sm font-mono font-bold text-[#10B981] tabular-nums"
            >
              {formatAmount(giftCardLiabilitySummary.totalRedeemedAmount)}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Sub-Tabs: Single Clean Row (4 Tabs Only) */}
      <div
        data-testid="bookkeeping-tab-bar"
        className="flex items-center justify-between border-b border-[#E4E4E7] pb-3 gap-3 overflow-x-auto"
      >
        <div className="flex items-center gap-2 flex-nowrap">
          <button
            type="button"
            data-testid="bookkeeping-tab-pnl"
            onClick={() => setActiveTab('pnl')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'pnl'
                ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{t('bookkeeping.tab.pnl')}</span>
          </button>

          <button
            type="button"
            data-testid="bookkeeping-tab-ledger"
            onClick={() => setActiveTab('ledger')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'ledger'
                ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t('bookkeeping.tab.ledger')}</span>
            <span
              dir="ltr"
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                activeTab === 'ledger' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] dark:bg-zinc-800 text-zinc-500 dark:text-zinc-300'
              }`}
            >
              {reconciledLedger.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="bookkeeping-tab-expenses"
            onClick={() => setActiveTab('expenses')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'expenses'
                ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
            }`}
          >
            <Fuel className="w-3.5 h-3.5" />
            <span>{t('bookkeeping.tab.expenses')}</span>
            <span
              dir="ltr"
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                activeTab === 'expenses' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] text-zinc-500'
              }`}
            >
              {expenses.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="bookkeeping-tab-debtors"
            onClick={() => setActiveTab('debtors')}
            className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'debtors'
                ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{t('bookkeeping.tab.debtors')}</span>
            <span
              dir="ltr"
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                activeTab === 'debtors' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] text-zinc-500'
              }`}
            >
              {customerDebts.length}
            </span>
          </button>
        </div>

        {activeTab === 'ledger' && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="ledger-add-manual-fee-btn"
              onClick={openAddManualFeeModal}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Add Fee Adjustment</span>
            </button>
            <button
              type="button"
              onClick={handleExportLedger}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[#09090B] dark:text-[#FAFAFA] rounded-xl text-xs font-semibold border border-[#E4E4E7] dark:border-[#27272A] transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-zinc-500" />
              <span>Export CSV</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: P&L & TAX */}
      {activeTab === 'pnl' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Detailed P&L Breakdown Card */}
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 spatial-card space-y-4">
            <h3 className="font-bold text-sm text-[#09090B] dark:text-[#FAFAFA] border-b border-[#E4E4E7] dark:border-[#27272A] pb-2.5">
              Income Statement Summary (Current Period)
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-1">
                <span className="font-medium text-zinc-600 dark:text-zinc-300">Gross Sales Revenue:</span>
                <span dir="ltr" className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                  {formatAmount(pnlMetrics.grossRevenue)}
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-[#E4E4E7]/70 dark:border-[#27272A] text-[#E11D48]">
                <span>Less: Cost of Goods Sold (COGS):</span>
                <span dir="ltr" className="font-mono font-semibold tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                  -{formatAmount(pnlMetrics.cogs)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 bg-[#F7F7F5] dark:bg-[#18181B] px-3 rounded-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                <span>GROSS OPERATING PROFIT:</span>
                <span dir="ltr" className="font-mono text-[#10B981] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                  {formatAmount(pnlMetrics.grossProfit)}
                </span>
              </div>

              <button
                type="button"
                data-testid="bookkeeping-income-fees-row"
                onClick={() => {
                  setFeeSourceFilter('all');
                  setFeeBreakdownOpen(true);
                }}
                className="w-full flex justify-between items-center py-1.5 px-2.5 -mx-2.5 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-[#2563EB]/[0.06] dark:hover:bg-[#2563EB]/10 transition cursor-pointer group"
              >
                <span className="flex items-center gap-2 text-start">
                  <span className="group-hover:text-[#09090B] dark:group-hover:text-white transition">
                    Less: Card &amp; Bank Processing Fees:
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/[0.08] border border-[#2563EB]/20 text-[#2563EB] font-mono text-[10px] font-semibold whitespace-nowrap">
                    {pnlMetrics.feeBreakdown.length} entries
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <span dir="ltr" className="font-mono font-semibold text-[#2563EB] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                    -{formatAmount(pnlMetrics.posFees)}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#2563EB] opacity-60 group-hover:opacity-100 transition" />
                </span>
              </button>

              <div className="flex justify-between items-center py-1 text-zinc-600 dark:text-zinc-300">
                <span>Less: Store Operating Expenses (Utilities, Rent, Staff):</span>
                <span dir="ltr" className="font-mono font-semibold text-[#E11D48] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                  -{formatAmount(pnlMetrics.operatingExpenses)}
                </span>
              </div>

              <div className="pt-3 border-t-2 border-[#09090B] dark:border-[#FAFAFA] flex justify-between items-baseline text-sm">
                <span className="font-black text-[#09090B] dark:text-[#FAFAFA] uppercase tracking-tight">TRUE NET PROFIT:</span>
                <span dir="ltr" className="text-lg font-mono font-black text-[#10B981] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                  {formatAmount(pnlMetrics.netProfit)}
                </span>
              </div>
            </div>
          </div>

          {/* Active Jurisdiction Tax Compliance Box */}
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 spatial-card space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E4E4E7] pb-2.5">
              <h3 className="font-bold text-sm text-[#09090B]">
                {taxAuthorityFull} ({taxLabel} Tracker)
              </h3>
              <span dir="ltr" className="px-2.5 py-0.5 rounded-full bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] font-mono text-[10px] font-bold whitespace-nowrap inline-block [unicode-bidi:isolate]">
                {taxLabel} {taxRatePercent}% ({activeBusiness.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-[#2563EB]/[0.04] border border-[#2563EB]/20 rounded-xl space-y-2">
                <div className="flex justify-between">
                  <span className="text-zinc-600">Total Taxable Turnover:</span>
                  <span dir="ltr" className="font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                    {formatAmount(taxableTurnover)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-600">Recoverable Input {taxLabel}:</span>
                  <span dir="ltr" className="font-mono font-semibold text-[#10B981] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                    -{formatAmount(totalRecoverableInputVat)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-1.5 border-t border-[#2563EB]/15">
                  <span className="font-bold text-[#09090B]">
                    <span dir="ltr">{taxRatePercent}%</span> {taxLabel} Collected:
                  </span>
                  <span dir="ltr" className="text-base font-mono font-black text-[#2563EB] tabular-nums whitespace-nowrap inline-block [unicode-bidi:isolate]">
                    {formatAmount(totalVatCollected)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-zinc-500 leading-relaxed">
                MbiteOS separates sales revenue from statutory {taxLabel} collected at checkout so tax
                funds stay ring-fenced from daily operating cash.
              </p>

              <button
                type="button"
                onClick={handleExportVAT}
                className="w-full py-2.5 bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer tactile-btn-shadow"
              >
                <Download className="w-4 h-4" />
                <span>Download {taxAuthorityShort} Monthly Tax Pack</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GENERAL LEDGER TABLE */}
      {activeTab === 'ledger' && (
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] spatial-card overflow-hidden">
          {/* Filters Bar */}
          <div className="p-4 bg-[#F7F7F5] dark:bg-[#18181B] border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Account:</span>
                <select
                  aria-label="Filter ledger by account"
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg text-xs font-medium text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="All">All Bank Accounts</option>
                  {ledgerAccountOptions.map((acct) => (
                    <option key={acct} value={acct}>
                      {acct}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-zinc-500 dark:text-zinc-400 font-medium">Type:</span>
                <select
                  aria-label="Filter ledger by transaction type"
                  data-testid="ledger-type-filter"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg text-xs font-medium text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="All">All Transaction Types</option>
                  <option value="sale">Sales Orders</option>
                  <option value="pos_fee">Card &amp; Bank Fees</option>
                  <option value="expense">Operating Expenses</option>
                  <option value="restock">Stock Restock (GRN)</option>
                  <option value="debt_repayment">Debt Repayment</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
              Showing <strong className="text-[#09090B] dark:text-[#FAFAFA]">{filteredLedger.length}</strong> immutable records
            </div>
          </div>

          {typeFilter === 'pos_fee' && (
            <div
              data-testid="ledger-pos-fee-summary-bar"
              className="px-4 py-2.5 bg-[#2563EB]/[0.06] dark:bg-[#2563EB]/10 border-b border-[#2563EB]/20 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2 text-[#09090B] dark:text-[#FAFAFA]">
                <CreditCard className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>
                  <strong>Card &amp; Bank Fees Filter:</strong> {filteredLedger.length} fee entries totaling{' '}
                  <span dir="ltr" className="font-mono font-bold text-[#2563EB] tabular-nums">
                    -{formatAmount(filteredFeeLedgerTotal)}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openAddManualFeeModal}
                  className="px-2.5 py-1 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-semibold hover:opacity-90 transition cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 text-[#10B981]" />
                  <span>Add Fee Entry</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFeeBreakdownOpen(true)}
                  className="px-2.5 py-1 rounded-lg border border-[#2563EB]/30 text-[#2563EB] font-semibold hover:bg-[#2563EB]/10 transition cursor-pointer"
                >
                  Source Breakdown
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter('All')}
                  className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-200 font-semibold hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Show All Types
                </button>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5]/70 dark:bg-[#18181B] text-zinc-500 dark:text-zinc-400 uppercase font-mono font-bold text-[10px] tracking-wider border-b border-[#E4E4E7] dark:border-[#27272A]">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Ref Number</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Settlement Account</th>
                  <th className="py-3 px-4 text-center">Type</th>
                  <th className="py-3 px-4 text-right">Debit / Out ({currencySymbol})</th>
                  <th className="py-3 px-4 text-right">Credit / In ({currencySymbol})</th>
                  <th className="py-3 px-4 text-right">Net Balance ({currencySymbol})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {filteredLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/70 transition">
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      {new Date(entry.date).toLocaleString(activeGlobalCountry.locale || 'en-US')}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">{entry.refId}</td>
                    <td className="py-3 px-4 max-w-xs text-zinc-700 dark:text-zinc-200">
                      <div>{entry.description}</div>
                      {entry.type === 'pos_fee' && (
                        <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                          {entry.feeSource === 'manual_entry'
                            ? 'Manual adjustment'
                            : entry.feeSource === 'reconciled_entry'
                            ? 'Reconciled bank charge'
                            : 'Configured rail rule'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-medium text-zinc-600 dark:text-zinc-300">{entry.account}</td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            entry.type === 'sale'
                              ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25'
                              : entry.type === 'pos_fee'
                              ? 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25'
                              : entry.type === 'expense'
                              ? 'bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/25'
                              : entry.type === 'restock'
                              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-[#E4E4E7] dark:border-[#27272A]'
                              : 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25'
                          }`}
                        >
                          {entry.type === 'pos_fee' ? 'card/bank fee' : entry.type.replace('_', ' ')}
                        </span>
                        {entry.type === 'pos_fee' && (
                          <button
                            type="button"
                            onClick={() => openEditLedgerFeeModal(entry)}
                            title="Edit fee amount"
                            className="p-1 rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-zinc-500 hover:text-[#2563EB] hover:border-[#2563EB] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-[#E11D48] tabular-nums">
                      {entry.debit > 0 ? formatAmount(entry.debit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#10B981] tabular-nums">
                      {entry.credit > 0 ? formatAmount(entry.credit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                      {formatAmount(entry.netBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: OPERATING EXPENSES */}
      {activeTab === 'expenses' && (
        <div
          data-testid="bookkeeping-expenses-card"
          className="bg-white rounded-2xl border border-[#E4E4E7] spatial-card overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-[#F7F7F5] border-b border-[#E4E4E7] flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-[#09090B]">
              Operating Expenses
            </h3>
            <span className="font-mono text-[11px] text-zinc-500">
              {expenses.length} recorded voucher{expenses.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5]/60 text-zinc-500 uppercase font-mono font-bold text-[10px] tracking-wider border-b border-[#E4E4E7]">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Vendor / Paid To</th>
                  <th className="py-3 px-4">Paid From</th>
                  <th className="py-3 px-4 text-right">Amount ({currencySymbol})</th>
                  <th className="py-3 px-4">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-[11px] text-zinc-500">
                      {new Date(exp.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-[#09090B]">
                        {resolveExpenseCategoryLabel(exp.category, exp.customCategory)}
                      </span>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                        {exp.receiptNumber && (
                          <span className="text-[10px] text-zinc-400 font-mono">{exp.receiptNumber}</span>
                        )}
                        {(exp.status === 'paid' || exp.linkedPayrollRunId) && (
                          <span className="px-1.5 py-0.5 rounded bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] font-mono text-[9px] font-bold uppercase">
                            {exp.status === 'paid' ? 'Paid' : 'Synced'}
                            {exp.linkedPayrollRunId ? ` · Payroll ${exp.linkedPayrollRunId.slice(-6).toUpperCase()}` : ''}
                          </span>
                        )}
                        {isCardAndBankFeeExpense(exp) && (
                          <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] font-mono text-[9px] font-bold">
                            CLASSIFIED IN CARD &amp; BANK FEES
                          </span>
                        )}
                        {exp.hasVatInvoice && (exp.inputVatAmount || 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] font-mono text-[9px] font-bold">
                            INPUT {taxLabel.toUpperCase()}: {formatAmount(exp.inputVatAmount || 0, exp.currencyCode)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-zinc-700">{exp.description}</td>
                    <td className="py-3 px-4 font-medium text-[#09090B]">
                      {exp.beneficiary || 'Direct Store Vendor'}
                    </td>
                    <td className="py-3 px-4 text-zinc-600">{exp.accountPaidFrom}</td>
                    <td className="py-3 px-4 text-end font-bold text-[#E11D48] font-mono tabular-nums">
                      <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                        {formatAmount(exp.amount, exp.currencyCode)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-zinc-500 text-[11px]">{exp.recordedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DEBTORS & WHOLESALE CREDIT */}
      {activeTab === 'debtors' && (() => {
        const aging = getDebtAgingBuckets(customerDebts);
        const totalOutstanding = customerDebts.reduce((s, d) => s + d.balanceDue, 0);

        return (
          <div className="space-y-4">
            {/* AGENT 3: DEBT RECOVERY COPILOT HERO BANNER */}
            <div className="bg-[#09090B] rounded-2xl p-4 text-white border border-[#27272A] tactile-btn-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 uppercase tracking-wider">
                        Agent 3
                      </span>
                      <h4 className="text-xs font-bold text-white">Credit & Debt Recovery Copilot</h4>
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Predictive aging analysis &amp; 1-click WhatsApp payment links with instant bank settlement details.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
                  <button
                    type="button"
                    onClick={() => setManualDebtorDrawerOpen(true)}
                    className="px-3.5 py-1.5 bg-[#09090B] hover:bg-zinc-800 text-white font-semibold rounded-xl text-xs border border-white/20 transition flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>+ Add Debtor Manually</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstOverdue = customerDebts.find((d) => d.balanceDue > 0) || customerDebts[0];
                      setSelectedCopilotDebt(firstOverdue || null);
                      setCopilotDebtModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-[#10B981] hover:bg-emerald-600 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-white" />
                    <span>Draft WhatsApp Reminders</span>
                  </button>
                </div>
              </div>

              {/* AGING BUCKETS */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white/5 rounded-lg p-3 border border-emerald-500/30">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400"></span> 0 – 7 Days (Fresh)
                    </span>
                    <span className="text-[10px] bg-emerald-950/70 text-emerald-300 px-1.5 py-0.5 rounded font-mono font-bold">
                      {aging.bucket0to7.length} customers
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-white">
                    {formatAmount(aging.bucket0to7.reduce((s, d) => s + d.balanceDue, 0))}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">Gentle check-in &amp; order appreciation</p>
                </div>

                <div className="bg-white/5 rounded-lg p-3 border border-blue-500/30">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-blue-300 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-400"></span> 8 – 14 Days (Due)
                    </span>
                    <span className="text-[10px] bg-blue-950/70 text-blue-300 px-1.5 py-0.5 rounded font-mono font-bold">
                      {aging.bucket8to14.length} customers
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-blue-200">
                    {formatAmount(aging.bucket8to14.reduce((s, d) => s + d.balanceDue, 0))}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">Formal invoice &amp; bank transfer details</p>
                </div>

                <div className="bg-white/5 rounded-lg p-3 border border-rose-500/40">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-rose-300 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-400"></span> 15 – 30+ Days (Overdue)
                    </span>
                    <span className="text-[10px] bg-rose-950/70 text-rose-300 px-1.5 py-0.5 rounded font-mono font-bold">
                      {aging.bucket15Plus.length} customers
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-rose-300">
                    {formatAmount(aging.bucket15Plus.reduce((s, d) => s + d.balanceDue, 0))}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">Immediate store follow-up / urgent recovery</p>
                </div>
              </div>
            </div>

            {/* DEBTORS TABLE */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
                    Wholesale Customer Credit &amp; Debt Book
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Recover credit issued to regular trade buyers &amp; commercial accounts
                  </p>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  Total Outstanding:{' '}
                  <span className="text-rose-600 tabular-nums">{formatAmount(totalOutstanding)}</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Phone Number</th>
                      <th className="py-3 px-4">Issue Date</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4 text-right">Total Credit ({currencySymbol})</th>
                      <th className="py-3 px-4 text-right">Paid ({currencySymbol})</th>
                      <th className="py-3 px-4 text-right">Balance Due ({currencySymbol})</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerDebts.map((debt) => (
                      <tr key={debt.id} className="hover:bg-[#F7F7F5]/60">
                        <td className="py-3 px-4">
                          <div className="font-bold text-[#09090B]">{debt.customerName}</div>
                          {debt.notes && (
                            <div className="text-[10px] text-zinc-500 truncate max-w-[200px]">
                              {debt.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-zinc-600 font-mono text-[11px]">
                          {debt.phone || debt.phoneNumber}
                        </td>
                        <td className="py-3 px-4 text-zinc-500 font-mono text-[11px]">{debt.dateIssued}</td>
                        <td className="py-3 px-4 text-zinc-500 font-mono text-[11px]">{debt.dueDate}</td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-zinc-700 tabular-nums">
                          {formatAmount(debt.totalCredit)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-[#10B981] tabular-nums">
                          {formatAmount(debt.amountPaid)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#E11D48] tabular-nums">
                          {formatAmount(debt.balanceDue)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border ${
                              debt.status === 'cleared'
                                ? 'bg-[#10B981]/[0.1] text-[#10B981] border-[#10B981]/25'
                                : debt.status === 'overdue'
                                ? 'bg-[#E11D48]/[0.1] text-[#E11D48] border-[#E11D48]/25'
                                : 'bg-[#2563EB]/[0.1] text-[#2563EB] border-[#2563EB]/25'
                            }`}
                          >
                            {debt.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {debt.balanceDue > 0 ? (
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDebt(debt);
                                  setRepaymentAmount(debt.balanceDue);
                                  setDebtModalOpen(true);
                                }}
                                className="px-2.5 py-1 bg-[#09090B] hover:bg-zinc-800 text-white rounded-lg text-[11px] font-semibold transition cursor-pointer"
                              >
                                Record Payment
                              </button>
                              <button
                                type="button"
                                onClick={() => markDebtSettled(debt.id)}
                                className="px-2 py-1 bg-[#10B981]/[0.1] hover:bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/25 rounded-lg text-[11px] font-semibold transition cursor-pointer"
                              >
                                Mark Settled
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCopilotDebt(debt);
                                  setCopilotDebtModalOpen(true);
                                }}
                                className="px-2 py-1 bg-[#2563EB]/[0.08] hover:bg-[#2563EB]/15 text-[#2563EB] border border-[#2563EB]/25 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                                title="Draft WhatsApp Reminder via Agent 3 Copilot"
                              >
                                <MessageSquare className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[#10B981] font-mono font-bold text-[11px]">CLEARED ✓</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* RIGHT-HAND SLIDE-OVER DRAWER: RECORD EXPENSE */}
      {expenseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Store Operating Expense"
          data-testid="bookkeeping-expense-drawer"
          className="fixed inset-0 z-50 flex justify-end bg-[#09090B]/45 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpenseModalOpen(false);
          }}
        >
          <aside className="bg-white w-full max-w-md h-full border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  OPERATING LEDGER
                </span>
                <h3 className="font-bold text-base tracking-tight text-[#09090B]">
                  Record Store Operating Expense
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close expense drawer"
                onClick={() => setExpenseModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              {expenseFormError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-[#E11D48] font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{expenseFormError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="expense-category-select"
                  className="block font-semibold text-[#09090B] mb-1.5"
                >
                  Expense Category *
                </label>
                <select
                  id="expense-category-select"
                  value={expenseForm.category}
                  onChange={(e) => {
                    setExpenseForm({ ...expenseForm, category: e.target.value as any });
                    setExpenseFormError(null);
                  }}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl text-xs bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-medium text-[#09090B]"
                >
                  <option value="Utilities / Electricity">Utilities / Electricity</option>
                  <option value="Fuel & Power">Fuel &amp; Generator</option>
                  <option value="Payroll & Staff Salaries">Payroll &amp; Staff Salaries</option>
                  <option value="Cashier & Staff Wages">Staff Wages &amp; Payroll</option>
                  <option value="Store Rent & Plaza Levies">Store Rent &amp; Property</option>
                  <option value="Waste & Security">Waste &amp; Security</option>
                  <option value="Shop Maintenance & Repairs">Maintenance &amp; Repairs</option>
                  <option value="Packaging & Supplies">Packaging &amp; Supplies</option>
                  <option value="Others">Others</option>
                </select>
              </div>

              {expenseForm.category === 'Others' && (
                <div className="p-3.5 rounded-xl bg-[#2563EB]/[0.04] border border-[#2563EB]/25 space-y-1.5">
                  <label
                    htmlFor="custom-expense-category-input"
                    className="block font-semibold text-[#09090B]"
                  >
                    Specify Custom Expense Category *
                  </label>
                  <input
                    id="custom-expense-category-input"
                    type="text"
                    required
                    value={expenseForm.customCategory}
                    onChange={(e) => {
                      setExpenseForm({ ...expenseForm, customCategory: e.target.value });
                      setExpenseFormError(null);
                    }}
                    placeholder="Equipment Servicing, Security, Local Permit"
                    className="w-full px-3 py-2 bg-white border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:border-[#2563EB] focus:outline-none"
                  />
                  <p className="font-mono text-[10px] text-zinc-500">
                    Stored as: <strong className="text-[#09090B]">{resolveExpenseCategoryLabel('Others', expenseForm.customCategory)}</strong>
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="expense-amount-input"
                    className="block font-semibold text-[#09090B] mb-1.5"
                  >
                    Amount Paid ({currencySymbol}) *
                  </label>
                  <input
                    id="expense-amount-input"
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2.5 border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none rounded-xl text-xs font-mono font-bold tabular-nums text-[#09090B]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="expense-account-select"
                    className="block font-semibold text-[#09090B] mb-1.5"
                  >
                    Paid From Account
                  </label>
                  <select
                    id="expense-account-select"
                    value={expenseForm.accountPaidFrom}
                    onChange={(e) => setExpenseForm({ ...expenseForm, accountPaidFrom: e.target.value as any })}
                    className="w-full px-3 py-2.5 border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none rounded-xl text-xs font-medium text-[#09090B]"
                  >
                    <option value="Cash Drawer">Cash Drawer</option>
                    <option value="Primary Bank Account">Primary Bank Account</option>
                    <option value="Card Settlement Account">Card Settlement Account</option>
                    <option value="General Safe">General Safe</option>
                  </select>
                </div>
              </div>

              {/* Optional Supplier Tax Invoice Toggle */}
              <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] cursor-pointer">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={expenseForm.hasVatInvoice}
                    onChange={(e) =>
                      setExpenseForm({ ...expenseForm, hasVatInvoice: e.target.checked })
                    }
                    className="mt-0.5 rounded border-zinc-300 text-[#2563EB] cursor-pointer"
                  />
                  <div>
                    <span className="font-semibold text-[#09090B] block">
                      Supplier issued a {taxLabel} Invoice
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Computes recoverable Input {taxLabel} ({taxRatePercent}%) for Mbite Tax &amp; Books
                    </span>
                  </div>
                </div>
                {expenseForm.hasVatInvoice && (
                  <span className="font-mono text-[11px] font-bold text-[#10B981] shrink-0 tabular-nums">
                    +{formatAmount(previewInputVat)}
                  </span>
                )}
              </label>

              <div>
                <label
                  htmlFor="expense-beneficiary-input"
                  className="block font-semibold text-[#09090B] mb-1.5"
                >
                  Vendor / Paid To *
                </label>
                <input
                  id="expense-beneficiary-input"
                  type="text"
                  required
                  value={expenseForm.beneficiary}
                  onChange={(e) => setExpenseForm({ ...expenseForm, beneficiary: e.target.value })}
                  placeholder="e.g. TotalEnergies Lekki, Mikano Service Center"
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none rounded-xl text-xs text-[#09090B]"
                />
              </div>

              <div>
                <label
                  htmlFor="expense-description-input"
                  className="block font-semibold text-[#09090B] mb-1.5"
                >
                  Description &amp; Reason *
                </label>
                <textarea
                  id="expense-description-input"
                  rows={2}
                  required
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  placeholder="Enter voucher notes or invoice reference..."
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none rounded-xl text-xs text-[#09090B]"
                />
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2 border border-[#E4E4E7] rounded-xl text-zinc-700 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  Record Voucher &amp; Deduct
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* MODAL: RECORD DEBT REPAYMENT */}
      {debtModalOpen && selectedDebt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200">
            <div className="px-5 py-4 bg-emerald-800 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Record Debt Repayment</h3>
              <button
                type="button"
                onClick={() => setDebtModalOpen(false)}
                className="text-emerald-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDebtRepayment} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="font-bold text-slate-900 text-sm">{selectedDebt.customerName}</div>
                <div className="text-slate-500">Phone: {selectedDebt.phoneNumber}</div>
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="text-slate-600">Total Outstanding:</span>
                  <span className="font-bold text-rose-600 tabular-nums">
                    {formatAmount(selectedDebt.balanceDue)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Repayment Amount Tendered ({currencySymbol}) *</label>
                <input
                  type="number"
                  min="1"
                  max={selectedDebt.balanceDue}
                  required
                  value={repaymentAmount}
                  onChange={(e) => setRepaymentAmount(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-base font-bold tabular-nums text-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDebtModalOpen(false)}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-xs"
                >
                  Confirm Credit Repayment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AGENT 3 COPILOT: DEBT RECOVERY MODAL */}
      <DebtRecoveryCopilotModal
        isOpen={copilotDebtModalOpen}
        targetDebt={selectedCopilotDebt}
        onClose={() => setCopilotDebtModalOpen(false)}
      />

      {/* MANUAL DEBTOR SLIDE-OVER DRAWER */}
      <AddManualDebtorDrawer
        isOpen={manualDebtorDrawerOpen}
        onClose={() => setManualDebtorDrawerOpen(false)}
      />

      {/* MODAL: CARD & BANK PROCESSING FEES BREAKDOWN */}
      {feeBreakdownOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Card and Bank Processing Fees Breakdown"
          data-testid="bookkeeping-fee-breakdown-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/55 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFeeBreakdownOpen(false);
          }}
        >
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3 bg-[#F7F7F5] dark:bg-[#18181B]">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                  FEE SOURCE TRANSPARENCY
                </div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Card &amp; Bank Processing Fees Breakdown
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close fee breakdown modal"
                onClick={() => setFeeBreakdownOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary Split Strip */}
            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A]">
                <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <CreditCard className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>POS &amp; Payment Rails</span>
                </div>
                <div dir="ltr" className="text-base font-mono font-black text-[#09090B] dark:text-[#FAFAFA] tabular-nums mt-1">
                  -{formatAmount(pnlMetrics.posFeeSubtotal)}
                </div>
                <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                  {pnlMetrics.posFeeCount} settled rail transaction{pnlMetrics.posFeeCount === 1 ? '' : 's'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A]">
                <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <Building2 className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Bank &amp; Reconciliation</span>
                </div>
                <div dir="ltr" className="text-base font-mono font-black text-[#09090B] dark:text-[#FAFAFA] tabular-nums mt-1">
                  -{formatAmount(pnlMetrics.bankFeeSubtotal)}
                </div>
                <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                  {pnlMetrics.bankFeeCount} bank / PSP settlement entr{pnlMetrics.bankFeeCount === 1 ? 'y' : 'ies'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#09090B] dark:bg-[#18181B] border border-[#09090B] dark:border-[#2563EB]/40 text-white">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
                  Total Card &amp; Bank Fees
                </div>
                <div dir="ltr" className="text-base font-mono font-black text-[#2563EB] tabular-nums mt-1">
                  -{formatAmount(pnlMetrics.posFees)}
                </div>
                <div className="text-[10px] font-mono text-zinc-400">
                  Matches Income Statement 1:1
                </div>
              </div>
            </div>

            {/* Source Filter Bar */}
            <div className="px-4 py-2.5 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFeeSourceFilter('all')}
                  className={`px-2.5 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                    feeSourceFilter === 'all'
                      ? 'bg-[#09090B] text-white border-[#09090B] dark:bg-[#FAFAFA] dark:text-[#09090B]'
                      : 'bg-white dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A]'
                  }`}
                >
                  All ({pnlMetrics.feeBreakdown.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFeeSourceFilter('pos_rail')}
                  className={`px-2.5 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                    feeSourceFilter === 'pos_rail'
                      ? 'bg-[#09090B] text-white border-[#09090B] dark:bg-[#FAFAFA] dark:text-[#09090B]'
                      : 'bg-white dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A]'
                  }`}
                >
                  POS &amp; Payment Rails ({pnlMetrics.posFeeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFeeSourceFilter('bank_reconciliation')}
                  className={`px-2.5 py-1 rounded-lg font-semibold border transition cursor-pointer ${
                    feeSourceFilter === 'bank_reconciliation'
                      ? 'bg-[#09090B] text-white border-[#09090B] dark:bg-[#FAFAFA] dark:text-[#09090B]'
                      : 'bg-white dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A]'
                  }`}
                >
                  Bank &amp; Ledger ({pnlMetrics.bankFeeCount})
                </button>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10.5px] text-zinc-600 dark:text-zinc-300">
                  {pnlMetrics.kpiSourceLabel}
                </span>
                <button
                  type="button"
                  data-testid="add-manual-fee-btn"
                  onClick={openAddManualFeeModal}
                  className="px-2.5 py-1 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-semibold hover:opacity-90 transition cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3 text-[#10B981]" />
                  <span>Add Fee Entry</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-y-auto">
              {filteredFeeBreakdown.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No fee entries recorded for this filter.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#F7F7F5] dark:bg-[#18181B] border-b border-[#E4E4E7] dark:border-[#27272A] text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <tr>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Reference</th>
                      <th className="py-2.5 px-4">Payment Rail / Source</th>
                      <th className="py-2.5 px-4 text-right">Gross Tender</th>
                      <th className="py-2.5 px-4 text-right">Fee Deducted</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                    {filteredFeeBreakdown.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/60">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          {new Date(item.date).toLocaleDateString(activeGlobalCountry.locale || 'en-US')}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] whitespace-nowrap">
                          {item.refId}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {item.sourceLabel}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-semibold ${
                                item.feeSourceKind === 'manual_entry'
                                  ? 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25'
                                  : item.feeSourceKind === 'reconciled_entry'
                                  ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25'
                                  : 'bg-[#F7F7F5] dark:bg-[#18181B] text-zinc-600 dark:text-zinc-400 border border-[#E4E4E7] dark:border-[#27272A]'
                              }`}
                            >
                              {item.feeSourceKind === 'manual_entry'
                                ? 'Manual'
                                : item.feeSourceKind === 'reconciled_entry'
                                ? 'Reconciled'
                                : 'Rule'}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-zinc-500 dark:text-zinc-400 font-mono">
                            {item.channelOrAccount} · {item.feeRateHint}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-zinc-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                          {item.grossOrderAmount ? formatAmount(item.grossOrderAmount) : 'Bank Entry'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#2563EB] tabular-nums whitespace-nowrap">
                          -{formatAmount(item.feeAmount)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditBreakdownFeeModal(item)}
                              title="Edit fee amount"
                              className="px-2 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:border-[#2563EB] text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3 h-3 text-[#2563EB]" />
                              <span>Edit</span>
                            </button>
                            {item.orderId && item.feeSourceKind === 'manual_entry' && (
                              <button
                                type="button"
                                onClick={() => updateOrderFeeOverride(item.orderId!, null)}
                                title="Reset to configured rule"
                                className="p-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:border-[#2563EB] text-zinc-500 hover:text-[#2563EB] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            {item.ledgerEntryId && (
                              <button
                                type="button"
                                onClick={() => deleteManualFeeAdjustment(item.ledgerEntryId!)}
                                title="Delete manual fee entry"
                                className="p-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:border-[#E11D48] text-zinc-500 hover:text-[#E11D48] cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-[#F7F7F5] dark:bg-[#18181B] border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                Net Profit = Gross Profit ({formatAmount(pnlMetrics.grossProfit)}) − Fees ({formatAmount(pnlMetrics.posFees)}) − OpEx ({formatAmount(pnlMetrics.operatingExpenses)})
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFeeBreakdownOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  data-testid="fee-breakdown-jump-ledger-btn"
                  onClick={handleJumpToFeeLedger}
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-bold hover:opacity-90 transition flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Filter General Ledger by Fees</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT MANUAL FEE ADJUSTMENT */}
      {feeEditModalOpen && feeEditTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manual Card and Bank Fee Adjustment"
          data-testid="manual-fee-adjustment-modal"
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#09090B]/55 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setFeeEditModalOpen(false);
              setFeeEditTarget(null);
            }
          }}
        >
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-[#F7F7F5] dark:bg-[#18181B] border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                  BOOKKEEPING FEE SYNC
                </div>
                <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {feeEditTarget.kind === 'new_manual'
                    ? 'Add Manual Card / Bank Fee Entry'
                    : feeEditTarget.kind === 'order_override'
                    ? `Override Fee for ${feeEditTarget.refId}`
                    : `Edit Fee Entry (${feeEditTarget.refId})`}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close fee adjustment modal"
                onClick={() => {
                  setFeeEditModalOpen(false);
                  setFeeEditTarget(null);
                }}
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFeeAdjustment} className="p-5 space-y-4 text-xs">
              {feeEditError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{feeEditError}</span>
                </div>
              )}

              {(feeEditTarget.kind === 'new_manual' || feeEditTarget.kind === 'manual_ledger') && (
                <>
                  <div>
                    <label htmlFor="fee-adj-ref" className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Reference ID *
                    </label>
                    <input
                      id="fee-adj-ref"
                      type="text"
                      dir="ltr"
                      value={feeEditTarget.refId}
                      onChange={(e) =>
                        setFeeEditTarget((p) => (p ? { ...p, refId: e.target.value } : p))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label htmlFor="fee-adj-desc" className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Description *
                    </label>
                    <input
                      id="fee-adj-desc"
                      type="text"
                      value={feeEditTarget.description}
                      onChange={(e) =>
                        setFeeEditTarget((p) => (p ? { ...p, description: e.target.value } : p))
                      }
                      placeholder="e.g. Monthly POS maintenance fee or bank SMS charge"
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label htmlFor="fee-adj-account" className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Settlement / Bank Account
                    </label>
                    <select
                      id="fee-adj-account"
                      value={feeEditTarget.account}
                      onChange={(e) =>
                        setFeeEditTarget((p) => (p ? { ...p, account: e.target.value } : p))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                    >
                      {ledgerAccountOptions.map((acct) => (
                        <option key={acct} value={acct}>
                          {acct}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {(feeEditTarget.kind === 'order_override' || feeEditTarget.kind === 'bank_expense') && (
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] space-y-1">
                  <div className="font-bold text-[#09090B] dark:text-[#FAFAFA]">{feeEditTarget.description}</div>
                  <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    Account / Rail: {feeEditTarget.account}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="fee-adj-amount" className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Fee Amount ({currencySymbol}) *
                </label>
                <input
                  id="fee-adj-amount"
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  data-testid="manual-fee-amount-input"
                  value={feeEditTarget.amount}
                  onChange={(e) =>
                    setFeeEditTarget((p) =>
                      p ? { ...p, amount: Math.max(0, parseFloat(e.target.value) || 0) } : p
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] font-mono font-bold text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Updates Card &amp; Bank Fees, General Ledger, and True Net Profit immediately.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <div>
                  {feeEditTarget.kind === 'order_override' &&
                    feeEditTarget.hasExistingOverride &&
                    feeEditTarget.id && (
                      <button
                        type="button"
                        onClick={() => {
                          updateOrderFeeOverride(feeEditTarget.id!, null);
                          setFeeEditModalOpen(false);
                          setFeeEditTarget(null);
                        }}
                        className="px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-zinc-700 dark:text-zinc-300 hover:border-[#2563EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Reset to Rule</span>
                      </button>
                    )}
                  {feeEditTarget.kind === 'manual_ledger' && feeEditTarget.id && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteManualFeeAdjustment(feeEditTarget.id!);
                        setFeeEditModalOpen(false);
                        setFeeEditTarget(null);
                      }}
                      className="px-3 py-2 rounded-xl border border-[#E11D48]/30 text-[#E11D48] hover:bg-[#E11D48]/10 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFeeEditModalOpen(false);
                      setFeeEditTarget(null);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="save-manual-fee-btn"
                    className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-bold hover:opacity-90 cursor-pointer"
                  >
                    Save Fee
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
