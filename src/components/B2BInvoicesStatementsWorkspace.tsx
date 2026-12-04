import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  MessageSquare,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Receipt,
  Repeat,
  Search,
  Send,
  Truck,
  X,
  CreditCard,
  Eye,
  Ban,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import {
  B2BInvoice,
  B2BInvoiceKind,
  RecurringInvoiceFrequency,
} from '../types/paysync';
import { formatMoney } from '../utils/formatMoney';
import {
  buildCustomerStatement,
  buildInvoiceReminderWhatsAppUrl,
  buildStatementWhatsAppUrl,
  calculateInvoiceLineItem,
  evaluateInvoiceDunningStatus,
  roundMoney2,
} from '../utils/b2bInvoicingLogic';
import {
  downloadB2BInvoicePdf,
  downloadCreditDebitNotePdf,
  downloadCustomerStatementPdf,
  downloadUbl21JsonFile,
} from '../utils/b2bInvoicePdfGenerator';
import {
  B2BInvoiceBuilderModal,
  ConsolidateWaybillsModal,
} from './B2BInvoiceBuilderModal';
import { ClientHostedInvoicePreview } from './ClientHostedInvoicePreview';

export type InvoicesSubTab =
  | 'all_invoices'
  | 'quotes'
  | 'recurring'
  | 'credit_statements';

type StatusFilter = 'all' | 'unpaid' | 'overdue' | 'partially_paid' | 'paid' | 'draft';
type StatementRangePreset = 'this_month' | 'last_90d' | 'this_year' | 'custom';

interface B2BInvoicesStatementsWorkspaceProps {
  initialSubTab?: InvoicesSubTab;
  initialCustomerId?: string;
  initialOpenNewInvoice?: boolean;
}

export const B2BInvoicesStatementsWorkspace: React.FC<
  B2BInvoicesStatementsWorkspaceProps
> = ({ initialSubTab = 'all_invoices', initialCustomerId, initialOpenNewInvoice }) => {
  const {
    b2bInvoices,
    quotes,
    recurringInvoices,
    creditDebitNotes,
    signedWaybills,
    customers,
    bankAccounts,
    activeBusiness,
    activeBranch,
    activeBusinessRules,
    activeCurrencyCode,
    convertQuoteToB2BInvoice,
    recordB2BInvoicePayment,
    markInvoiceViewedByClient,
    sendInvoiceReminder,
    voidB2BInvoice,
    createCreditDebitNote,
    applyCreditNoteToInvoice,
    createRecurringInvoiceSchedule,
    toggleRecurringScheduleStatus,
    runRecurringScheduleNow,
  } = useMbiteCore();

  const currency = activeBusiness?.currencyCode || activeCurrencyCode || 'NGN';
  const dunningRules = activeBusinessRules.invoicingRules;

  const [subTab, setSubTab] = useState<InvoicesSubTab>(initialSubTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [kindFilter, setKindFilter] = useState<'ALL' | B2BInvoiceKind>('ALL');
  const [openMenuInvoiceId, setOpenMenuInvoiceId] = useState<string | null>(null);

  // Builder & Waybill Consolidation modals
  const [builderOpen, setBuilderOpen] = useState(Boolean(initialOpenNewInvoice));
  const [builderCustomerId, setBuilderCustomerId] = useState<string | undefined>(
    initialCustomerId
  );
  const [consolidateOpen, setConsolidateOpen] = useState(false);

  // Interactive Hosted Client Preview Modal
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);

  // Record Payment Modal (WHT-Aware)
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<B2BInvoice | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payBankId, setPayBankId] = useState<string>('');
  const [payChannel, setPayChannel] = useState<string>('Bank Transfer');
  const [payRef, setPayRef] = useState<string>('');
  const [payMilestoneId, setPayMilestoneId] = useState<string>('');
  const [payClientDeductedWht, setPayClientDeductedWht] = useState<boolean>(false);
  const [payWhtRate, setPayWhtRate] = useState<number>(dunningRules.defaultWhtRate || 5);
  const [payWhtCertRef, setPayWhtCertRef] = useState<string>('');
  const [payError, setPayError] = useState<string | null>(null);

  // Send Reminder Modal
  const [reminderInvoice, setReminderInvoice] = useState<B2BInvoice | null>(null);

  // Issue Credit / Debit Note Modal
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteType, setNoteType] = useState<'credit_note' | 'debit_note'>('credit_note');
  const [noteOrigInvoiceId, setNoteOrigInvoiceId] = useState<string>('');
  const [noteReason, setNoteReason] = useState<string>('');
  const [noteAmount, setNoteAmount] = useState<number>(0);
  const [noteTaxAmount, setNoteTaxAmount] = useState<number>(0);

  // Apply Credit Note Modal
  const [applyingNoteId, setApplyingNoteId] = useState<string | null>(null);
  const [applyTargetInvoiceId, setApplyTargetInvoiceId] = useState<string>('');

  // New Recurring Schedule Modal
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recCustomerId, setRecCustomerId] = useState(customers[0]?.id || '');
  const [recFrequency, setRecFrequency] = useState<RecurringInvoiceFrequency>('monthly');
  const [recNextRunDate, setRecNextRunDate] = useState(
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
  );
  const [recAutoReminder, setRecAutoReminder] = useState(true);
  const [recLineDesc, setRecLineDesc] = useState('');
  const [recLineAmount, setRecLineAmount] = useState<number>(0);

  // Customer Statement Generator state (default to a customer with B2B invoices so statement shows live ledger)
  const [statementCustomerId, setStatementCustomerId] = useState<string>(
    initialCustomerId || b2bInvoices[0]?.customerId || customers[0]?.id || ''
  );
  const [statementPreset, setStatementPreset] = useState<StatementRangePreset>('last_90d');
  const [stmtCustomStart, setStmtCustomStart] = useState(
    new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
  );
  const [stmtCustomEnd, setStmtCustomEnd] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialCustomerId) {
      setStatementCustomerId(initialCustomerId);
      setBuilderCustomerId(initialCustomerId);
    }
  }, [initialCustomerId]);

  useEffect(() => {
    if (initialCustomerId) return;
    const hasMatchInBiz = b2bInvoices.some((i) => i.customerId === statementCustomerId);
    if (!hasMatchInBiz && b2bInvoices[0]?.customerId) {
      setStatementCustomerId(b2bInvoices[0].customerId);
    }
  }, [activeBusiness?.id, b2bInvoices, initialCustomerId, statementCustomerId]);

  useEffect(() => {
    if (initialOpenNewInvoice) {
      setBuilderOpen(true);
    }
  }, [initialOpenNewInvoice]);

  // Listen to CRM deep-link event even if already mounted
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as
        | { subTab?: InvoicesSubTab; customerId?: string; openNewInvoice?: boolean }
        | undefined;
      if (!detail) return;
      if (detail.subTab) setSubTab(detail.subTab);
      if (detail.customerId) {
        setStatementCustomerId(detail.customerId);
        setBuilderCustomerId(detail.customerId);
      }
      if (detail.openNewInvoice) setBuilderOpen(true);
    };
    window.addEventListener('mbite:open-invoices-hub', handler);
    return () => window.removeEventListener('mbite:open-invoices-hub', handler);
  }, []);

  // 4 Executive KPI Metrics
  const kpis = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let totalUnpaid = 0;
    let overdueTotal = 0;
    let overdueCount = 0;
    let whtPending = 0;
    let collectedThisMonth = 0;

    for (const inv of b2bInvoices) {
      if (inv.status === 'void' || inv.status === 'draft') continue;
      if (inv.balanceDue > 0.01) {
        totalUnpaid = roundMoney2(totalUnpaid + inv.balanceDue);
      }
      if (inv.status === 'overdue' && inv.balanceDue > 0.01) {
        overdueTotal = roundMoney2(overdueTotal + inv.balanceDue);
        overdueCount += 1;
      }
      if (inv.whtApplied?.enabled && !inv.whtApplied.certificateReceived && inv.whtApplied.whtAmount > 0) {
        whtPending = roundMoney2(whtPending + inv.whtApplied.whtAmount);
      }
      if (inv.payments && inv.payments.length > 0) {
        for (const p of inv.payments) {
          if (p.paidAt.startsWith(monthPrefix)) {
            collectedThisMonth = roundMoney2(collectedThisMonth + p.amount);
          }
        }
      } else if (inv.amountPaid > 0 && inv.issueDate.startsWith(monthPrefix)) {
        collectedThisMonth = roundMoney2(collectedThisMonth + inv.amountPaid);
      }
    }

    return { totalUnpaid, overdueTotal, overdueCount, whtPending, collectedThisMonth };
  }, [b2bInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return b2bInvoices.filter((inv) => {
      if (kindFilter !== 'ALL' && inv.invoiceKind !== kindFilter) return false;
      if (statusFilter === 'unpaid') {
        if (inv.status === 'paid' || inv.status === 'void' || inv.status === 'draft') return false;
      } else if (statusFilter !== 'all' && inv.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.purchaseOrderRef || '').toLowerCase().includes(q)
      );
    });
  }, [b2bInvoices, searchQuery, statusFilter, kindFilter]);

  const unbilledWaybillsCount = useMemo(
    () => signedWaybills.filter((w) => !w.billedInvoiceId).length,
    [signedWaybills]
  );

  const previewInvoice = useMemo(
    () => b2bInvoices.find((i) => i.id === previewInvoiceId) || null,
    [b2bInvoices, previewInvoiceId]
  );

  // Statement Date Range Resolution
  const statementDates = useMemo(() => {
    const now = new Date();
    const end = now.toISOString().slice(0, 10);
    if (statementPreset === 'this_month') {
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { start, end };
    }
    if (statementPreset === 'this_year') {
      return { start: `${now.getFullYear()}-01-01`, end };
    }
    if (statementPreset === 'custom') {
      return { start: stmtCustomStart, end: stmtCustomEnd };
    }
    return {
      start: new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10),
      end,
    };
  }, [statementPreset, stmtCustomStart, stmtCustomEnd]);

  const activeStatementCustomer = useMemo(
    () => customers.find((c) => c.id === statementCustomerId) || customers[0],
    [customers, statementCustomerId]
  );

  const customerStatement = useMemo(() => {
    if (!activeStatementCustomer) return null;
    return buildCustomerStatement({
      customerId: activeStatementCustomer.id,
      invoices: b2bInvoices,
      creditNotes: creditDebitNotes,
      startDate: statementDates.start,
      endDate: statementDates.end,
      currencyCode: currency,
    });
  }, [activeStatementCustomer, b2bInvoices, creditDebitNotes, statementDates, currency]);

  const openRecordPaymentModal = (inv: B2BInvoice) => {
    const nextMs = inv.milestones?.find((m) => m.status !== 'paid');
    const suggestedAmt = nextMs ? Math.min(inv.balanceDue, nextMs.amount) : inv.balanceDue;
    setPaymentModalInvoice(inv);
    setPayMilestoneId(nextMs?.id || '');
    setPayAmount(suggestedAmt);
    setPayBankId(inv.bankAccountId || bankAccounts[0]?.id || '');
    setPayChannel('Bank Transfer');
    setPayRef('');
    setPayClientDeductedWht(false);
    setPayWhtRate(inv.whtApplied?.ratePercent || dunningRules.defaultWhtRate || 5);
    setPayWhtCertRef(inv.whtApplied?.whtCreditNoteRef || '');
    setPayError(null);
    setOpenMenuInvoiceId(null);
  };

  const whtPreviewOnPayment = useMemo(() => {
    if (!paymentModalInvoice || !payClientDeductedWht) return 0;
    return roundMoney2((paymentModalInvoice.subtotal * Math.max(0, payWhtRate)) / 100);
  }, [paymentModalInvoice, payClientDeductedWht, payWhtRate]);

  const projectedBalanceAfterPayment = useMemo(() => {
    if (!paymentModalInvoice) return 0;
    const prevWht = paymentModalInvoice.whtApplied?.enabled ? paymentModalInvoice.whtApplied.whtAmount : 0;
    const effectiveWht = payClientDeductedWht ? whtPreviewOnPayment : prevWht;
    const netCollectible = Math.max(
      0,
      roundMoney2(
        paymentModalInvoice.grandTotal -
          effectiveWht -
          (paymentModalInvoice.retentionHeldAmount || 0)
      )
    );
    return Math.max(0, roundMoney2(netCollectible - (paymentModalInvoice.amountPaid + payAmount)));
  }, [paymentModalInvoice, payClientDeductedWht, whtPreviewOnPayment, payAmount]);

  const handleConfirmRecordPayment = () => {
    if (!paymentModalInvoice) return;
    const res = recordB2BInvoicePayment({
      invoiceId: paymentModalInvoice.id,
      amount: payAmount,
      bankAccountId: payBankId || undefined,
      paymentChannel: payChannel,
      reference: payRef,
      milestoneId: payMilestoneId || undefined,
      clientDeductedWht: payClientDeductedWht,
      whtRatePercent: payWhtRate,
      whtCertRef: payWhtCertRef,
    });
    if (!res.ok) {
      setPayError(res.error || 'Could not record payment.');
      return;
    }
    setPaymentModalInvoice(null);
  };

  const openNoteModalForInvoice = (inv?: B2BInvoice) => {
    setNoteType('credit_note');
    setNoteOrigInvoiceId(inv?.id || b2bInvoices[0]?.id || '');
    setNoteReason('');
    setNoteAmount(0);
    setNoteTaxAmount(0);
    setNoteModalOpen(true);
    setOpenMenuInvoiceId(null);
  };

  const handleCreateNote = () => {
    if (!noteOrigInvoiceId || !noteReason.trim() || noteAmount <= 0) return;
    createCreditDebitNote({
      type: noteType,
      originalInvoiceId: noteOrigInvoiceId,
      reason: noteReason,
      amount: noteAmount,
      taxAmount: noteTaxAmount,
    });
    setNoteModalOpen(false);
    setSubTab('credit_statements');
  };

  const handleCreateRecurring = () => {
    const cust = customers.find((c) => c.id === recCustomerId);
    if (!recTitle.trim() || !cust || !recLineDesc.trim() || recLineAmount <= 0) return;
    const line = calculateInvoiceLineItem({
      id: `recln-${Date.now()}`,
      description: recLineDesc.trim(),
      qty: 1,
      unitCode: 'SERVICE',
      unitPrice: recLineAmount,
      taxCategory: 'STANDARD',
      standardTaxRate: activeBusiness?.taxRatePercent ?? 7.5,
      taxMode: activeBusiness?.taxMode ?? 'exclusive',
    });
    createRecurringInvoiceSchedule({
      title: recTitle.trim(),
      customerId: cust.id,
      customerName: cust.fullName,
      frequency: recFrequency,
      nextRunDate: recNextRunDate,
      autoSendReminder: recAutoReminder,
      lineItems: [line],
    });
    setRecurringModalOpen(false);
    setRecTitle('');
    setRecLineDesc('');
    setRecLineAmount(0);
  };

  const getBankForInvoice = (inv: B2BInvoice) =>
    bankAccounts.find((b) => b.id === inv.bankAccountId) ||
    bankAccounts[0] ||
    null;

  const getStatusLabel = (status: B2BInvoice['status']) => {
    switch (status) {
      case 'paid':
        return { text: 'Paid', cls: 'text-[#10B981]' };
      case 'overdue':
        return { text: 'Overdue', cls: 'text-[#E11D48]' };
      case 'partially_paid':
        return { text: 'Partially Paid', cls: 'text-[#2563EB]' };
      case 'viewed':
        return { text: 'Viewed', cls: 'text-[#2563EB]' };
      case 'sent':
        return { text: 'Sent', cls: 'text-zinc-600 dark:text-zinc-300' };
      case 'draft':
        return { text: 'Draft', cls: 'text-zinc-500' };
      case 'void':
        return { text: 'Void', cls: 'text-zinc-400 line-through' };
    }
  };

  return (
    <div data-testid="b2b-invoices-workspace" className="space-y-5">
      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          data-testid="kpi-unpaid-receivables"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Total Unpaid Receivables
          </div>
          <div className="font-mono text-xl font-bold text-[#09090B] dark:text-white mt-1.5 tabular-nums">
            {formatMoney(kpis.totalUnpaid, currency)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1">
            Net collectible across open B2B invoices
          </div>
        </div>

        <div
          data-testid="kpi-overdue-invoices"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Overdue Invoices
          </div>
          <div className="font-mono text-xl font-bold text-[#E11D48] mt-1.5 tabular-nums">
            {formatMoney(kpis.overdueTotal, currency)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1">
            {kpis.overdueCount} {kpis.overdueCount === 1 ? 'invoice' : 'invoices'} past due date
          </div>
        </div>

        <div
          data-testid="kpi-wht-pending"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            WHT Credits Pending
          </div>
          <div className="font-mono text-xl font-bold text-[#2563EB] mt-1.5 tabular-nums">
            {formatMoney(kpis.whtPending, currency)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1">
            Awaiting client tax credit receipts
          </div>
        </div>

        <div
          data-testid="kpi-collected-month"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Collected This Month
          </div>
          <div className="font-mono text-xl font-bold text-[#10B981] mt-1.5 tabular-nums">
            {formatMoney(kpis.collectedThisMonth, currency)}
          </div>
          <div className="text-[11px] text-zinc-500 mt-1">
            Synced to Bookkeeping &amp; Bank Vaults
          </div>
        </div>
      </div>

      {/* 4 Clean Sub-Tabs + Primary Action Bar */}
      <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Invoices and Statements sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] self-start"
        >
          {(
            [
              { id: 'all_invoices', label: `All Invoices (${b2bInvoices.length})` },
              {
                id: 'quotes',
                label: `Quotes to Invoice (${quotes.filter((q) => q.status === 'open').length})`,
              },
              { id: 'recurring', label: `Recurring Billing (${recurringInvoices.length})` },
              { id: 'credit_statements', label: 'Credit Notes & Customer Statements' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-testid={`invoices-subtab-${t.id}`}
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-[#09090B] dark:bg-white text-white dark:text-[#09090B]'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="consolidate-waybills-btn"
            onClick={() => setConsolidateOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[#09090B] dark:text-white border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Truck className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Consolidate Waybills</span>
            {unbilledWaybillsCount > 0 && (
              <span className="font-mono text-[11px] text-[#2563EB]">
                ({unbilledWaybillsCount})
              </span>
            )}
          </button>
          <button
            type="button"
            data-testid="new-b2b-invoice-btn"
            onClick={() => {
              setBuilderCustomerId(undefined);
              setBuilderOpen(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white hover:opacity-90 text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: ALL INVOICES */}
      {subTab === 'all_invoices' && (
        <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-visible">
          {/* Filter Strip */}
          <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="invoices-search-input"
                placeholder="Search Invoice #, Client, or PO #..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unpaid', label: 'Unpaid' },
                    { id: 'overdue', label: 'Overdue' },
                    { id: 'partially_paid', label: 'Partially Paid' },
                    { id: 'paid', label: 'Paid' },
                    { id: 'draft', label: 'Draft' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`invoices-filter-status-${st.id}`}
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                      statusFilter === st.id
                        ? 'bg-white dark:bg-zinc-800 text-[#09090B] dark:text-white shadow-xs'
                        : 'text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                {(['ALL', 'B2B', 'B2G', 'B2C'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    data-testid={`invoices-filter-kind-${k}`}
                    onClick={() => setKindFilter(k)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition cursor-pointer ${
                      kindFilter === k
                        ? 'bg-[#2563EB] text-white'
                        : 'text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
                    }`}
                  >
                    {k === 'ALL' ? 'All Kinds' : k}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hairline Invoices Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="b2b-invoices-table">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-zinc-900/40 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-3 px-4">Invoice # &amp; Kind</th>
                  <th className="py-3 px-4">Customer &amp; PO Ref</th>
                  <th className="py-3 px-4">Issue / Due Date</th>
                  <th className="py-3 px-4 text-right">Total &amp; WHT / Retention</th>
                  <th className="py-3 px-4 text-right">Balance Due</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-zinc-500">
                      No invoices match the current filter. Click{' '}
                      <span className="font-semibold text-[#09090B] dark:text-white">
                        New Invoice
                      </span>{' '}
                      to create one.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const st = getStatusLabel(inv.status);
                    const viewsCount = inv.activityLog.filter(
                      (a) => a.event === 'viewed_by_client'
                    ).length;
                    const dunning = evaluateInvoiceDunningStatus(inv, dunningRules);
                    return (
                      <tr
                        key={inv.id}
                        data-testid={`invoice-row-${inv.invoiceNumber}`}
                        className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40 transition-colors"
                      >
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-mono font-bold text-[#09090B] dark:text-white">
                            {inv.invoiceNumber}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#2563EB]">
                              {inv.invoiceKind}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {inv.milestones && inv.milestones.length > 0
                                ? `${inv.milestones.filter((m) => m.status === 'paid').length}/${inv.milestones.length} milestones`
                                : inv.linkedWaybillIds && inv.linkedWaybillIds.length > 0
                                ? `${inv.linkedWaybillIds.length} waybills`
                                : 'Standard'}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="font-semibold text-[#09090B] dark:text-white">
                            {inv.customerName}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5 font-mono">
                            {inv.purchaseOrderRef ? `PO: ${inv.purchaseOrderRef}` : 'No PO Ref'}
                            {inv.customerTaxId ? ` · ${inv.customerTaxId}` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top font-mono tabular-nums text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          <div className="whitespace-nowrap">{inv.issueDate}</div>
                          <div
                            className={`text-[11px] mt-0.5 whitespace-nowrap ${
                              inv.status === 'overdue'
                                ? 'text-[#E11D48] font-semibold'
                                : 'text-zinc-500'
                            }`}
                          >
                            Due {inv.dueDate}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums">
                          <div className="font-semibold text-[#09090B] dark:text-white">
                            {formatMoney(inv.grandTotal, inv.currencyCode)}
                          </div>
                          <div className="text-[11px] text-zinc-500 mt-0.5">
                            {inv.whtApplied?.enabled
                              ? `WHT -${formatMoney(inv.whtApplied.whtAmount, inv.currencyCode)}`
                              : ''}
                            {inv.whtApplied?.enabled && inv.retentionHeldAmount ? ' · ' : ''}
                            {inv.retentionHeldAmount
                              ? `Ret. -${formatMoney(inv.retentionHeldAmount, inv.currencyCode)}`
                              : ''}
                            {!inv.whtApplied?.enabled && !inv.retentionHeldAmount
                              ? `Net ${formatMoney(inv.netCashCollectible, inv.currencyCode)}`
                              : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums">
                          <div
                            data-testid={`invoice-balance-${inv.invoiceNumber}`}
                            className={`font-bold ${
                              inv.balanceDue <= 0.01
                                ? 'text-[#10B981]'
                                : inv.status === 'overdue'
                                ? 'text-[#E11D48]'
                                : 'text-[#09090B] dark:text-white'
                            }`}
                          >
                            {formatMoney(inv.balanceDue, inv.currencyCode)}
                          </div>
                          {inv.amountPaid > 0 && (
                            <div className="text-[11px] text-[#10B981] mt-0.5">
                              Paid {formatMoney(inv.amountPaid, inv.currencyCode)}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className={`font-semibold ${st.cls}`}>{st.text}</div>
                          <div className="text-[11px] text-zinc-500 mt-0.5 flex flex-col gap-0.5">
                            {viewsCount > 0 && (
                              <span
                                data-testid={`invoice-viewed-count-${inv.invoiceNumber}`}
                                className="inline-flex items-center gap-1 text-zinc-500"
                              >
                                <Eye className="w-3 h-3" />
                                Viewed {viewsCount}×
                              </span>
                            )}
                            {dunning.badgeText && (
                              <span
                                className={
                                  dunning.badgeTone === 'crimson'
                                    ? 'text-[#E11D48] font-medium'
                                    : 'text-[#2563EB] font-medium'
                                }
                              >
                                {dunning.badgeText}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 relative">
                            <button
                              type="button"
                              data-testid={`invoice-view-client-btn-${inv.invoiceNumber}`}
                              onClick={() => setPreviewInvoiceId(inv.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-[#09090B] dark:text-white border border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              View Client Link
                            </button>
                            {inv.balanceDue > 0.01 && inv.status !== 'void' && (
                              <button
                                type="button"
                                data-testid={`invoice-record-payment-btn-${inv.invoiceNumber}`}
                                onClick={() => openRecordPaymentModal(inv)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] hover:opacity-90 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Record Payment
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid={`invoice-download-pdf-btn-${inv.invoiceNumber}`}
                              onClick={() =>
                                downloadB2BInvoicePdf({
                                  invoice: inv,
                                  business: activeBusiness,
                                  branch: activeBranch,
                                  bankAccount: getBankForInvoice(inv),
                                })
                              }
                              aria-label={`Download PDF for ${inv.invoiceNumber}`}
                              title="Download Formal PDF"
                              className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            <div className="relative">
                              <button
                                type="button"
                                data-testid={`invoice-more-btn-${inv.invoiceNumber}`}
                                aria-label={`More actions for ${inv.invoiceNumber}`}
                                onClick={() =>
                                  setOpenMenuInvoiceId((cur) =>
                                    cur === inv.id ? null : inv.id
                                  )
                                }
                                className="p-1.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>

                              {openMenuInvoiceId === inv.id && (
                                <div
                                  data-testid={`invoice-more-menu-${inv.invoiceNumber}`}
                                  className="absolute right-0 mt-1.5 w-48 z-30 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] shadow-lg py-1.5 text-left"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReminderInvoice(inv);
                                      setOpenMenuInvoiceId(null);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs text-[#09090B] dark:text-zinc-100 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Send className="w-3.5 h-3.5 text-[#2563EB]" />
                                    <span>Send Reminder</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openNoteModalForInvoice(inv)}
                                    className="w-full px-3.5 py-2 text-xs text-[#09090B] dark:text-zinc-100 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Receipt className="w-3.5 h-3.5 text-zinc-500" />
                                    <span>Issue Credit Note</span>
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`invoice-export-ubl-btn-${inv.invoiceNumber}`}
                                    onClick={() => {
                                      downloadUbl21JsonFile({
                                        invoice: inv,
                                        business: activeBusiness,
                                        branch: activeBranch,
                                      });
                                      setOpenMenuInvoiceId(null);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs text-[#09090B] dark:text-zinc-100 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    <FileCode2 className="w-3.5 h-3.5 text-[#10B981]" />
                                    <span>Export UBL 2.1 JSON</span>
                                  </button>
                                  {inv.status !== 'void' && inv.status !== 'paid' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        voidB2BInvoice(inv.id);
                                        setOpenMenuInvoiceId(null);
                                      }}
                                      className="w-full px-3.5 py-2 text-xs text-[#E11D48] hover:bg-[#E11D48]/5 flex items-center gap-2 cursor-pointer border-t border-[#E4E4E7] dark:border-[#27272A] mt-1 pt-2"
                                    >
                                      <Ban className="w-3.5 h-3.5" />
                                      <span>Void Invoice</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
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
      )}

      {/* SUB-TAB 2: QUOTES TO INVOICE */}
      {subTab === 'quotes' && (
        <div
          data-testid="quotes-to-invoice-panel"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
            <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
              Proforma Quotes Ready for Billing
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Convert any quote into a Standard or 3-stage Milestone Invoice carrying over all SKUs, serial specs, and tax rates.
            </p>
          </div>
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {quotes.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500">
                No proforma quotes saved for this business yet.
              </div>
            ) : (
              quotes.map((q) => (
                <div
                  key={q.id}
                  data-testid={`quote-convert-row-${q.quoteNo}`}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F7F7F5]/50 dark:hover:bg-zinc-900/40"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#09090B] dark:text-white">
                        {q.quoteNo}
                      </span>
                      <span aria-hidden="true" className="text-zinc-300">
                        ·
                      </span>
                      <span className="font-semibold text-[#09090B] dark:text-zinc-100">
                        {q.customerDetails.fullName}
                      </span>
                      <span aria-hidden="true" className="text-zinc-300">
                        ·
                      </span>
                      <span
                        className={`font-semibold capitalize ${
                          q.status === 'converted'
                            ? 'text-[#10B981]'
                            : q.status === 'expired'
                            ? 'text-[#E11D48]'
                            : 'text-[#2563EB]'
                        }`}
                      >
                        {q.status}
                        {q.convertedReceiptNumber ? ` (${q.convertedReceiptNumber})` : ''}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500">
                      {q.items.length} line item(s) · Valid until{' '}
                      <span className="font-mono">{q.validUntil}</span> · Total{' '}
                      <span className="font-mono font-bold text-[#09090B] dark:text-white tabular-nums">
                        {formatMoney(q.total, q.currencyCode || currency)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={`convert-quote-standard-${q.quoteNo}`}
                      disabled={q.status === 'converted'}
                      onClick={() => {
                        const created = convertQuoteToB2BInvoice(q.id, 'standard');
                        if (created) setSubTab('all_invoices');
                      }}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 disabled:opacity-40 text-[#09090B] dark:text-white border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Convert to Standard Invoice
                    </button>
                    <button
                      type="button"
                      data-testid={`convert-quote-milestone-${q.quoteNo}`}
                      disabled={q.status === 'converted'}
                      onClick={() => {
                        const created = convertQuoteToB2BInvoice(q.id, 'milestone');
                        if (created) setSubTab('all_invoices');
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-[#09090B] text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      Convert to Milestone Invoice
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: RECURRING BILLING */}
      {subTab === 'recurring' && (
        <div
          data-testid="recurring-billing-panel"
          className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
                Recurring Invoice Schedules
              </h3>
              <p className="text-xs text-zinc-500 mt-0.5">
                Automate retainers, preventive servicing contracts, and regular B2B crate supply invoices.
              </p>
            </div>
            <button
              type="button"
              data-testid="new-recurring-schedule-btn"
              onClick={() => setRecurringModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Recurring Schedule</span>
            </button>
          </div>

          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {recurringInvoices.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500">
                No recurring billing schedules configured for this business yet.
              </div>
            ) : (
              recurringInvoices.map((rec) => {
                const cycleTotal = rec.lineItems.reduce((s, l) => s + l.lineTotal, 0);
                return (
                  <div
                    key={rec.id}
                    data-testid={`recurring-row-${rec.id}`}
                    className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F7F7F5]/50 dark:hover:bg-zinc-900/40"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <Repeat className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span className="font-bold text-[#09090B] dark:text-white">
                          {rec.title}
                        </span>
                        <span aria-hidden="true" className="text-zinc-300">
                          ·
                        </span>
                        <span
                          className={`font-semibold uppercase text-[11px] ${
                            rec.status === 'active' ? 'text-[#10B981]' : 'text-zinc-500'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                        <span>{rec.customerName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{rec.frequency}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Next run: <span className="font-mono">{rec.nextRunDate}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          data-testid={`recurring-count-${rec.id}`}
                          className="font-mono"
                        >
                          {rec.invoicesGeneratedCount} generated
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-[#09090B] dark:text-white tabular-nums">
                          {formatMoney(cycleTotal, rec.currencyCode)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid={`run-recurring-now-${rec.id}`}
                        onClick={() => {
                          const inv = runRecurringScheduleNow(rec.id);
                          if (inv) setSubTab('all_invoices');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Run Next Invoice Now
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleRecurringScheduleStatus(rec.id)}
                        className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {rec.status === 'active' ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CREDIT NOTES & CUSTOMER STATEMENTS */}
      {subTab === 'credit_statements' && (
        <div data-testid="credit-notes-statements-panel" className="space-y-6">
          {/* Top Section: Formal Credit & Debit Notes Ledger */}
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
                  Formal Credit Notes (381) &amp; Debit Notes (383)
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Every adjustment note links strictly to an existing invoice and original fiscal IRN.
                </p>
              </div>
              <button
                type="button"
                data-testid="issue-credit-debit-note-btn"
                onClick={() => openNoteModalForInvoice()}
                className="px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Issue Credit / Debit Note</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-zinc-900/40 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    <th className="py-2.5 px-4">Note #</th>
                    <th className="py-2.5 px-4">Customer &amp; Original Invoice</th>
                    <th className="py-2.5 px-4">Reason</th>
                    <th className="py-2.5 px-4 text-right">Total Value</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                  {creditDebitNotes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        No credit or debit notes issued for this business yet.
                      </td>
                    </tr>
                  ) : (
                    creditDebitNotes.map((note) => {
                      const openUnpaidForCustomer = b2bInvoices.filter(
                        (i) => i.customerId === note.customerId && i.balanceDue > 0.01 && i.status !== 'void'
                      );
                      return (
                        <tr key={note.id} data-testid={`credit-note-row-${note.noteNumber}`}>
                          <td className="py-3 px-4 font-mono font-bold text-[#09090B] dark:text-white">
                            <div>{note.noteNumber}</div>
                            <div className="text-[11px] font-normal text-zinc-500">
                              {note.type === 'credit_note' ? 'Credit Note' : 'Debit Note'} ·{' '}
                              {note.createdAt}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#09090B] dark:text-white">
                              {note.customerName}
                            </div>
                            <div className="text-[11px] font-mono text-zinc-500">
                              Ref {note.originalInvoiceNumber}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300 max-w-xs">
                            {note.reason}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                            {formatMoney(note.amount + note.taxAmount, note.currencyCode)}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                note.status === 'applied_to_invoice'
                                  ? 'text-[#10B981]'
                                  : 'text-[#2563EB]'
                              }`}
                            >
                              {note.status === 'applied_to_invoice'
                                ? `Applied (${note.appliedToInvoiceNumber})`
                                : 'Open'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {note.type === 'credit_note' &&
                                note.status === 'open' &&
                                openUnpaidForCustomer.length > 0 && (
                                  <button
                                    type="button"
                                    data-testid={`apply-credit-note-btn-${note.noteNumber}`}
                                    onClick={() => {
                                      setApplyingNoteId(note.id);
                                      setApplyTargetInvoiceId(openUnpaidForCustomer[0].id);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Apply Credit to Unpaid Invoice
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() =>
                                  downloadCreditDebitNotePdf({
                                    note,
                                    business: activeBusiness,
                                    branch: activeBranch,
                                  })
                                }
                                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                                aria-label={`Download PDF for ${note.noteNumber}`}
                              >
                                <Download className="w-3.5 h-3.5" />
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

          {/* Bottom Section: Customer Statement of Account Generator */}
          <div
            data-testid="customer-statement-generator"
            className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-[#09090B] dark:text-white">
                  Customer Statement of Account
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Chronological receivables ledger with 4-bucket aging summary, A4 PDF download, and WhatsApp share.
                </p>
              </div>
              {customerStatement && activeStatementCustomer && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="download-statement-pdf-btn"
                    onClick={() =>
                      downloadCustomerStatementPdf({
                        statement: customerStatement,
                        customer: activeStatementCustomer,
                        business: activeBusiness,
                        branch: activeBranch,
                      })
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Statement PDF</span>
                  </button>
                  <a
                    href={buildStatementWhatsAppUrl({
                      statement: customerStatement,
                      customer: activeStatementCustomer,
                      businessName: activeBusiness?.name || 'MbiteOS Store',
                      formatMoneyFn: formatMoney,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="share-statement-whatsapp-link"
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Share Statement on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>

            {/* Statement Controls */}
            <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center gap-3 bg-[#F7F7F5]/40 dark:bg-zinc-900/30">
              <div className="flex-1 min-w-[220px] max-w-sm">
                <select
                  aria-label="Select customer for statement"
                  data-testid="statement-customer-select"
                  value={statementCustomerId}
                  onChange={(e) => setStatementCustomerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                {(
                  [
                    { id: 'this_month', label: 'This Month' },
                    { id: 'last_90d', label: 'Last 90 Days' },
                    { id: 'this_year', label: 'This Year' },
                    { id: 'custom', label: 'Custom' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setStatementPreset(p.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      statementPreset === p.id
                        ? 'bg-[#2563EB] text-white'
                        : 'text-zinc-500 hover:text-[#09090B] dark:hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {statementPreset === 'custom' && (
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={stmtCustomStart}
                    onChange={(e) => setStmtCustomStart(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs"
                  />
                  <span className="text-xs text-zinc-400">to</span>
                  <input
                    type="date"
                    value={stmtCustomEnd}
                    onChange={(e) => setStmtCustomEnd(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs"
                  />
                </div>
              )}
            </div>

            {customerStatement && (
              <div className="p-5 space-y-5">
                {/* 4-Bucket Aging Summary Strip (JetBrains Mono) */}
                <div
                  data-testid="statement-aging-strip"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Current
                    </div>
                    <div className="font-mono text-base font-bold text-[#09090B] dark:text-white mt-1 tabular-nums">
                      {formatMoney(customerStatement.aging.current, currency)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      1–30 Days Overdue
                    </div>
                    <div className="font-mono text-base font-bold text-[#2563EB] mt-1 tabular-nums">
                      {formatMoney(customerStatement.aging.days1to30, currency)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      31–60 Days Overdue
                    </div>
                    <div className="font-mono text-base font-bold text-[#E11D48] mt-1 tabular-nums">
                      {formatMoney(customerStatement.aging.days31to60, currency)}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      60+ Days Overdue
                    </div>
                    <div className="font-mono text-base font-bold text-[#E11D48] mt-1 tabular-nums">
                      {formatMoney(customerStatement.aging.days60Plus, currency)}
                    </div>
                  </div>
                </div>

                {/* Chronological Ledger */}
                <div className="overflow-x-auto border border-[#E4E4E7] dark:border-[#27272A] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F7F7F5] dark:bg-zinc-900 border-b border-[#E4E4E7] dark:border-[#27272A] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Reference</th>
                        <th className="py-2.5 px-4">Description</th>
                        <th className="py-2.5 px-4 text-right">Debit</th>
                        <th className="py-2.5 px-4 text-right">Credit</th>
                        <th className="py-2.5 px-4 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                      <tr className="bg-[#F7F7F5]/40 dark:bg-zinc-900/40 font-semibold">
                        <td className="py-2.5 px-4 font-mono">{customerStatement.startDate}</td>
                        <td className="py-2.5 px-4 font-mono text-zinc-500">OPENING</td>
                        <td className="py-2.5 px-4">Opening Balance Brought Forward</td>
                        <td className="py-2.5 px-4 text-right font-mono">—</td>
                        <td className="py-2.5 px-4 text-right font-mono">—</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatMoney(customerStatement.openingBalance, currency)}
                        </td>
                      </tr>
                      {customerStatement.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2.5 px-4 font-mono text-zinc-600 dark:text-zinc-300">
                            {line.date}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-semibold">{line.reference}</td>
                          <td className="py-2.5 px-4 text-zinc-700 dark:text-zinc-300">
                            {line.description}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {line.debit > 0 ? formatMoney(line.debit, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#10B981]">
                            {line.credit > 0 ? formatMoney(line.credit, currency) : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                            {formatMoney(line.runningBalance, currency)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#09090B] text-white font-bold">
                        <td className="py-3 px-4 font-mono">{customerStatement.endDate}</td>
                        <td className="py-3 px-4 font-mono">CLOSING</td>
                        <td className="py-3 px-4">Closing Balance Due</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatMoney(customerStatement.totalInvoiced, currency)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#10B981]">
                          {formatMoney(
                            customerStatement.totalPaid +
                              customerStatement.totalWhtCredits +
                              customerStatement.totalCreditNotes,
                            currency
                          )}
                        </td>
                        <td
                          data-testid="statement-closing-balance"
                          className="py-3 px-4 text-right font-mono tabular-nums"
                        >
                          {formatMoney(customerStatement.closingBalanceDue, currency)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODALS */}
      <B2BInvoiceBuilderModal
        open={builderOpen}
        preselectedCustomerId={builderCustomerId}
        onClose={() => setBuilderOpen(false)}
        onCreated={() => setSubTab('all_invoices')}
      />

      <ConsolidateWaybillsModal
        open={consolidateOpen}
        onClose={() => setConsolidateOpen(false)}
        onConsolidated={() => setSubTab('all_invoices')}
      />

      {previewInvoice && (
        <ClientHostedInvoicePreview
          invoice={previewInvoice}
          business={activeBusiness}
          branch={activeBranch}
          bankAccount={getBankForInvoice(previewInvoice)}
          onClose={() => setPreviewInvoiceId(null)}
          onViewed={markInvoiceViewedByClient}
          onPayOnline={(params) =>
            recordB2BInvoicePayment({
              invoiceId: params.invoiceId,
              amount: params.amount,
              bankAccountId: previewInvoice.bankAccountId || bankAccounts[0]?.id,
              paymentChannel: params.paymentChannel,
              reference: params.reference,
              milestoneId: params.milestoneId,
            })
          }
        />
      )}

      {/* Record Payment Modal (WHT-Aware) */}
      {paymentModalInvoice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Record Invoice Payment"
        >
          <div
            data-testid="record-payment-modal"
            className="w-full max-w-lg bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#10B981]" />
                <div>
                  <h3 className="text-sm font-bold">
                    Record Payment · {paymentModalInvoice.invoiceNumber}
                  </h3>
                  <p className="text-xs text-zinc-500">{paymentModalInvoice.customerName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalInvoice(null)}
                aria-label="Close record payment modal"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {payError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 text-[#E11D48] font-semibold">
                  {payError}
                </div>
              )}

              {paymentModalInvoice.milestones && paymentModalInvoice.milestones.length > 0 && (
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Applying to Milestone
                  </label>
                  <select
                    value={payMilestoneId}
                    onChange={(e) => {
                      setPayMilestoneId(e.target.value);
                      const ms = paymentModalInvoice.milestones?.find(
                        (m) => m.id === e.target.value
                      );
                      if (ms) setPayAmount(Math.min(paymentModalInvoice.balanceDue, ms.amount));
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                  >
                    <option value="">General Payment Against Balance</option>
                    {paymentModalInvoice.milestones
                      .filter((m) => m.status !== 'paid')
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({formatMoney(m.amount, paymentModalInvoice.currencyCode)})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Cash / Transfer Amount Received
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    data-testid="record-payment-amount-input"
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono font-bold text-right"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Payment Channel
                  </label>
                  <select
                    value={payChannel}
                    onChange={(e) => setPayChannel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="POS Terminal / Card">POS Terminal / Card</option>
                    <option value="Cash Deposit">Cash Deposit</option>
                    <option value="Mobile Money / M-Pesa">Mobile Money / M-Pesa</option>
                    <option value="Cheque Cleared">Cheque Cleared</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Receiving Branch Bank Account
                  </label>
                  <select
                    value={payBankId}
                    onChange={(e) => setPayBankId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                  >
                    {bankAccounts.length === 0 ? (
                      <option value="">General Bank Vault</option>
                    ) : (
                      bankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bankName} · {b.accountNumber.slice(-4)}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-zinc-700 dark:text-zinc-300">
                    Bank Transfer / Narration Ref
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="e.g. NIBSS-992841"
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono"
                  />
                </div>
              </div>

              {/* WHT Deduction Awareness */}
              <div className="p-3.5 rounded-xl bg-[#2563EB]/5 border border-[#2563EB]/20 space-y-3">
                <label className="flex items-center gap-2 font-semibold text-[#09090B] dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="record-payment-wht-checkbox"
                    checked={payClientDeductedWht}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPayClientDeductedWht(checked);
                      if (checked) {
                        const whtAmt = roundMoney2(
                          (paymentModalInvoice.subtotal * payWhtRate) / 100
                        );
                        const adjustedNet = Math.max(
                          0,
                          roundMoney2(
                            paymentModalInvoice.grandTotal -
                              whtAmt -
                              (paymentModalInvoice.retentionHeldAmount || 0) -
                              paymentModalInvoice.amountPaid
                          )
                        );
                        setPayAmount(adjustedNet);
                      }
                    }}
                  />
                  <span>Client Deducted Withholding Tax (WHT)</span>
                </label>

                {payClientDeductedWht && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        WHT Rate (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step="0.5"
                        data-testid="record-payment-wht-rate"
                        value={payWhtRate}
                        onChange={(e) => {
                          const r = Number(e.target.value) || 0;
                          setPayWhtRate(r);
                          const whtAmt = roundMoney2((paymentModalInvoice.subtotal * r) / 100);
                          const adjustedNet = Math.max(
                            0,
                            roundMoney2(
                              paymentModalInvoice.grandTotal -
                                whtAmt -
                                (paymentModalInvoice.retentionHeldAmount || 0) -
                                paymentModalInvoice.amountPaid
                            )
                          );
                          setPayAmount(adjustedNet);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-right"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        WHT Certificate / Receipt Ref
                      </label>
                      <input
                        type="text"
                        data-testid="record-payment-wht-cert-input"
                        value={payWhtCertRef}
                        onChange={(e) => setPayWhtCertRef(e.target.value)}
                        placeholder="e.g. WHT-CERT-2026-81"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
                <span className="text-zinc-600 dark:text-zinc-400">
                  Projected Remaining Balance
                </span>
                <span
                  data-testid="record-payment-projected-balance"
                  className={`font-mono font-bold tabular-nums ${
                    projectedBalanceAfterPayment <= 0.01 ? 'text-[#10B981]' : 'text-[#09090B] dark:text-white'
                  }`}
                >
                  {formatMoney(projectedBalanceAfterPayment, paymentModalInvoice.currencyCode)}
                </span>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPaymentModalInvoice(null)}
                className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-record-payment-btn"
                onClick={handleConfirmRecordPayment}
                className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Confirm &amp; Post to Bookkeeping</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Reminder Modal */}
      {reminderInvoice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send Payment Reminder"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Send Payment Reminder · {reminderInvoice.invoiceNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReminderInvoice(null)}
                className="p-1.5 rounded-lg text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] space-y-1.5 text-zinc-700 dark:text-zinc-300">
                <p>Hello {reminderInvoice.customerName},</p>
                <p>
                  Friendly reminder regarding Invoice{' '}
                  <span className="font-mono font-bold">{reminderInvoice.invoiceNumber}</span> (Due{' '}
                  <span className="font-mono">{reminderInvoice.dueDate}</span>).
                </p>
                <p>
                  Outstanding balance:{' '}
                  <span className="font-mono font-bold text-[#09090B] dark:text-white">
                    {formatMoney(reminderInvoice.balanceDue, reminderInvoice.currencyCode)}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sendInvoiceReminder(reminderInvoice.id, 'email');
                    setReminderInvoice(null);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold cursor-pointer"
                >
                  Log Email Reminder
                </button>
                <a
                  href={buildInvoiceReminderWhatsAppUrl({
                    invoice: reminderInvoice,
                    businessName: activeBusiness?.name || 'MbiteOS',
                    formattedBalance: formatMoney(
                      reminderInvoice.balanceDue,
                      reminderInvoice.currencyCode
                    ),
                    paymentLink:
                      typeof window !== 'undefined'
                        ? `${window.location.origin}/invoice/${reminderInvoice.id}`
                        : `/invoice/${reminderInvoice.id}`,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    sendInvoiceReminder(reminderInvoice.id, 'whatsapp');
                    setReminderInvoice(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send via WhatsApp</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Issue Credit / Debit Note Modal */}
      {noteModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Issue Credit or Debit Note"
        >
          <div
            data-testid="issue-note-modal"
            className="w-full max-w-md bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <h3 className="text-sm font-bold">Issue Formal Credit / Debit Note</h3>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setNoteType('credit_note')}
                  className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                    noteType === 'credit_note'
                      ? 'bg-[#09090B] dark:bg-white text-white dark:text-[#09090B]'
                      : 'text-zinc-500'
                  }`}
                >
                  Credit Note (381)
                </button>
                <button
                  type="button"
                  onClick={() => setNoteType('debit_note')}
                  className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                    noteType === 'debit_note'
                      ? 'bg-[#09090B] dark:bg-white text-white dark:text-[#09090B]'
                      : 'text-zinc-500'
                  }`}
                >
                  Debit Note (383)
                </button>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Linked Original Invoice</label>
                <select
                  data-testid="note-orig-invoice-select"
                  value={noteOrigInvoiceId}
                  onChange={(e) => setNoteOrigInvoiceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                >
                  {b2bInvoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.invoiceNumber} — {i.customerName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Adjustment Reason</label>
                <input
                  type="text"
                  data-testid="note-reason-input"
                  value={noteReason}
                  onChange={(e) => setNoteReason(e.target.value)}
                  placeholder="e.g. Returned damaged units or volume rebate"
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold">Net Amount ({currency})</label>
                  <input
                    type="number"
                    min={0}
                    data-testid="note-amount-input"
                    value={noteAmount}
                    onChange={(e) => setNoteAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-right"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Tax Adjustment</label>
                  <input
                    type="number"
                    min={0}
                    value={noteTaxAmount}
                    onChange={(e) => setNoteTaxAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-right"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-issue-note-btn"
                  onClick={handleCreateNote}
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] font-bold cursor-pointer"
                >
                  Issue Note
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Apply Credit Note to Unpaid Invoice Modal */}
      {applyingNoteId && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Apply Credit Note to Unpaid Invoice"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold">Apply Credit Note to Unpaid Invoice</h3>
            <div className="space-y-1">
              <label className="font-semibold">Choose Unpaid Invoice</label>
              <select
                value={applyTargetInvoiceId}
                onChange={(e) => setApplyTargetInvoiceId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
              >
                {b2bInvoices
                  .filter((i) => i.balanceDue > 0.01 && i.status !== 'void')
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.invoiceNumber} — {i.customerName} (Due{' '}
                      {formatMoney(i.balanceDue, i.currencyCode)})
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyingNoteId(null)}
                className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-apply-credit-note-btn"
                onClick={() => {
                  applyCreditNoteToInvoice(applyingNoteId, applyTargetInvoiceId);
                  setApplyingNoteId(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
              >
                Apply Credit Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Recurring Schedule Modal */}
      {recurringModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="New Recurring Invoice Schedule"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111113] text-[#09090B] dark:text-zinc-100 rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-xl p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">New Recurring Billing Schedule</h3>
              <button
                type="button"
                onClick={() => setRecurringModalOpen(false)}
                className="p-1 text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Schedule Title</label>
              <input
                type="text"
                value={recTitle}
                onChange={(e) => setRecTitle(e.target.value)}
                placeholder="e.g. Monthly Lounge Crate Supply"
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Customer</label>
              <select
                value={recCustomerId}
                onChange={(e) => setRecCustomerId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Frequency</label>
                <select
                  value={recFrequency}
                  onChange={(e) =>
                    setRecFrequency(e.target.value as RecurringInvoiceFrequency)
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
                >
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annually">Annually</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Next Billing Date</label>
                <input
                  type="date"
                  value={recNextRunDate}
                  onChange={(e) => setRecNextRunDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Primary Billed Item / Retainer Description</label>
              <input
                type="text"
                value={recLineDesc}
                onChange={(e) => setRecLineDesc(e.target.value)}
                placeholder="e.g. Monthly Preventive Servicing & Inspection"
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Amount ({currency}, excl. tax)</label>
              <input
                type="number"
                min={0}
                value={recLineAmount}
                onChange={(e) => setRecLineAmount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-right"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={recAutoReminder}
                onChange={(e) => setRecAutoReminder(e.target.checked)}
              />
              <span>Auto-send payment reminder before due date</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRecurringModalOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateRecurring}
                className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] font-bold cursor-pointer"
              >
                Save Schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
