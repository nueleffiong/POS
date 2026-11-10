import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { LedgerEntry, OperatingExpense, CustomerDebt } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import {
  BookOpen,
  DollarSign,
  TrendingUp,
  Receipt,
  FileSpreadsheet,
  Download,
  Plus,
  Filter,
  CheckCircle,
  AlertCircle,
  X,
  CreditCard,
  Building2,
  Banknote,
  Fuel,
  Users,
  MessageSquare,
  Bot,
  Clock,
  Sparkles,
  Scale,
  Database,
} from 'lucide-react';
import { DebtRecoveryCopilotModal } from './copilot/DebtRecoveryCopilotModal';
import { getDebtAgingBuckets } from '../utils/aiCopilotLogic';
import { ShiftAuditComponent } from './ShiftAuditComponent';
import { OfflineSyncDashboard } from './OfflineSyncDashboard';

export const BookkeepingModule: React.FC = () => {
  const {
    pnlMetrics,
    ledgerEntries,
    expenses,
    recordExpense,
    customerDebts,
    recordDebtRepayment,
    orders,
    currentTenant,
    offlineSyncQueue,
  } = usePaySync();

  const pendingSyncCount = offlineSyncQueue.filter(
    (item) => item.status === 'pending_sync' || item.status === 'conflict_flagged'
  ).length;

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'pnl' | 'ledger' | 'expenses' | 'debtors' | 'shift_audit' | 'offline_sync'
  >('pnl');

  // Ledger Filters
  const [accountFilter, setAccountFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');

  // Modals
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [selectedDebt, setSelectedDebt] = useState<CustomerDebt | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState<number>(0);
  const [vatExportNotice, setVatExportNotice] = useState<string | null>(null);

  // Copilot Debt Recovery Modal
  const [copilotDebtModalOpen, setCopilotDebtModalOpen] = useState(false);
  const [selectedCopilotDebt, setSelectedCopilotDebt] = useState<CustomerDebt | null>(null);

  // Expense Form
  const [expenseForm, setExpenseForm] = useState({
    category: 'Diesel / Generator Fuel' as OperatingExpense['category'],
    amount: 15000,
    description: '50 Litres Diesel for Standby Generator (6pm-10pm shift)',
    accountPaidFrom: 'Cash Drawer' as OperatingExpense['accountPaidFrom'],
    beneficiary: 'TotalEnergies Lekki',
    receiptNumber: `EXP-DSL-${Math.floor(100 + Math.random() * 900)}`,
  });

  const filteredLedger = ledgerEntries.filter((entry) => {
    const matchesAccount = accountFilter === 'All' || entry.account === accountFilter;
    const matchesType = typeFilter === 'All' || entry.type === typeFilter;
    return matchesAccount && matchesType;
  });

  // Calculate 7.5% VAT Collected
  const totalVatCollected = orders.reduce((sum, o) => sum + (o.vatAmount || 0), 0);
  const taxableTurnover = orders.filter((o) => o.isVatApplied).reduce((sum, o) => sum + o.subtotal, 0);

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (expenseForm.amount <= 0) return;

    recordExpense({
      category: expenseForm.category,
      amount: expenseForm.amount,
      description: expenseForm.description,
      accountPaidFrom: expenseForm.accountPaidFrom,
      beneficiary: expenseForm.beneficiary,
      recordedBy: 'Blessing Okon (Store Cashier)',
      receiptNumber: expenseForm.receiptNumber,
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
        'PAYSYNC NIGERIA - FIRS 7.5% VAT REMITTANCE SCHEDULE',
        `Business: ${currentTenant.businessName}`,
        `Date: ${new Date().toISOString().slice(0, 10)}`,
        '',
        'Receipt Number,Date,Cashier,Payment Method,Subtotal (₦),VAT 7.5% (₦),Total Gross (₦)',
        ...orders.map(
          (o) =>
            `${o.receiptNumber},${new Date(o.createdAt).toLocaleDateString()},${o.cashierName},${o.paymentMethod},${o.subtotal},${o.vatAmount},${o.totalAmount}`
        ),
        '',
        `Total Taxable Turnover,${taxableTurnover}`,
        `Total 7.5% VAT Payable to FIRS,${totalVatCollected}`,
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `FIRS_VAT_Remittance_${currentTenant.businessName.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setVatExportNotice('FIRS VAT Schedule CSV downloaded successfully for tax filing!');
    setTimeout(() => setVatExportNotice(null), 4000);
  };

  const handleExportLedger = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [
        'PAYSYNC DOUBLE-ENTRY GENERAL LEDGER',
        `Business: ${currentTenant.businessName}`,
        '',
        'Date,Ref ID,Description,Account,Type,Debit (₦),Credit (₦),Balance (₦)',
        ...ledgerEntries.map(
          (l) =>
            `"${new Date(l.date).toLocaleString()}","${l.refId}","${l.description}","${l.account}","${l.type}",${l.debit},${l.credit},${l.netBalance}`
        ),
      ].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PaySync_General_Ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bookkeeping & Automated P&L Ledger</h1>
          <p className="text-xs text-slate-500">
            Immutable double-entry cashbook, terminal fee deductions, operational overhead & FIRS VAT schedule
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Record Expense Button */}
          <button
            type="button"
            onClick={() => setExpenseModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Fuel className="w-4 h-4 text-amber-400" />
            <span>Record Expense (Diesel/Power)</span>
          </button>

          {/* Export FIRS VAT Schedule */}
          <button
            type="button"
            onClick={handleExportVAT}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export FIRS VAT Schedule</span>
          </button>
        </div>
      </div>

      {vatExportNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600" />
          <span>{vatExportNotice}</span>
        </div>
      )}

      {/* P&L Cards Grid (Live Real-time Calculated!) */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {/* 1. Gross Revenue */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Gross Sales (GMV)</div>
          <div className="text-lg font-black text-slate-900 tabular-nums mt-1">
            {formatNaira(pnlMetrics.grossRevenue)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{orders.length} Rung Orders</div>
        </div>

        {/* 2. COGS */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cost of Goods (COGS)</div>
          <div className="text-lg font-black text-rose-600 tabular-nums mt-1">
            -{formatNaira(pnlMetrics.cogs)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Wholesale purchase basis</div>
        </div>

        {/* 3. Gross Profit */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Gross Profit Margin</div>
          <div className="text-lg font-black text-emerald-600 tabular-nums mt-1">
            {formatNaira(pnlMetrics.grossProfit)}
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            {pnlMetrics.grossRevenue > 0
              ? `${Math.round((pnlMetrics.grossProfit / pnlMetrics.grossRevenue) * 100)}% Gross Margin`
              : '0%'}
          </div>
        </div>

        {/* 4. POS Gateway Fees */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">POS Fees & Stamp Duty</div>
          <div className="text-lg font-black text-amber-600 tabular-nums mt-1">
            -{formatNaira(pnlMetrics.posFees)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Moniepoint/OPay Switch</div>
        </div>

        {/* 5. Operating Expenses */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Operating Expenses</div>
          <div className="text-lg font-black text-slate-700 tabular-nums mt-1">
            -{formatNaira(pnlMetrics.operatingExpenses)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Diesel, NEPA, Staff</div>
        </div>

        {/* 6. True Net Profit */}
        <div className="bg-gradient-to-br from-blue-900 to-indigo-950 p-3.5 rounded-xl text-white shadow-md">
          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">True Net Profit</div>
          <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
            {formatNaira(pnlMetrics.netProfit)}
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">After all fees & fuel</div>
        </div>
      </div>

      {/* PERSISTENT OFFLINE SYNC & NIBSS QUEUE STATUS DASHBOARD */}
      <OfflineSyncDashboard forceExpanded={activeTab === 'offline_sync'} />

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between border-b border-slate-200 pb-2 gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('pnl')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'pnl' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>P&L Statement & VAT</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'ledger' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>General Ledger ({ledgerEntries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'expenses' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Fuel className="w-4 h-4" />
            <span>Operating Expenses ({expenses.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('debtors')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'debtors' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Debtors & Wholesale Credit ({customerDebts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('shift_audit')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'shift_audit' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Scale className="w-4 h-4" />
            <span>Shift Audit & Drawer Reconciler</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('offline_sync')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'offline_sync'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Database className="w-4 h-4" />
            <span>Offline Sync &amp; NIBSS Queue ({pendingSyncCount})</span>
          </button>
        </div>

        {activeTab === 'ledger' && (
          <button
            type="button"
            onClick={handleExportLedger}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium border border-slate-300 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* TAB 1: P&L BREAKDOWN & FIRS VAT */}
      {activeTab === 'pnl' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Detailed P&L Breakdown Card */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-slate-900 border-b border-slate-200 pb-2">
              Income Statement Summary (Current Accounting Period)
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-1">
                <span className="font-medium text-slate-600">Gross Sales Revenue:</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatNaira(pnlMetrics.grossRevenue)}
                </span>
              </div>

              <div className="flex justify-between items-center py-1 border-b border-slate-100 text-rose-600">
                <span>Less: Cost of Goods Sold (COGS):</span>
                <span className="font-semibold tabular-nums">-{formatNaira(pnlMetrics.cogs)}</span>
              </div>

              <div className="flex justify-between items-center py-1.5 bg-slate-50 px-2 rounded-md font-bold text-slate-900">
                <span>GROSS OPERATING PROFIT:</span>
                <span className="text-emerald-700 tabular-nums">{formatNaira(pnlMetrics.grossProfit)}</span>
              </div>

              <div className="flex justify-between items-center py-1 text-slate-600">
                <span>Less: Moniepoint & OPay Terminal Switch Fees (0.5% capped):</span>
                <span className="font-semibold text-amber-600 tabular-nums">
                  -{formatNaira(pnlMetrics.posFees)}
                </span>
              </div>

              <div className="flex justify-between items-center py-1 text-slate-600">
                <span>Less: Store Operating Expenses (Diesel, Power, Staff):</span>
                <span className="font-semibold text-rose-600 tabular-nums">
                  -{formatNaira(pnlMetrics.operatingExpenses)}
                </span>
              </div>

              <div className="pt-2 border-t-2 border-slate-800 flex justify-between items-baseline text-sm">
                <span className="font-black text-slate-900 uppercase">TRUE NET PROFIT (BANKABLE):</span>
                <span className="text-lg font-black text-emerald-600 tabular-nums">
                  {formatNaira(pnlMetrics.netProfit)}
                </span>
              </div>
            </div>
          </div>

          {/* FIRS 7.5% VAT Tax Compliance Box */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-bold text-sm text-slate-900">Federal Inland Revenue (FIRS) VAT Tracker</h3>
              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                Statutory 7.5% Rate
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Taxable Turnover:</span>
                  <span className="font-bold text-slate-900 tabular-nums">{formatNaira(taxableTurnover)}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-blue-900">7.5% VAT Collected & Accrued:</span>
                  <span className="text-base font-black text-blue-700 tabular-nums">
                    {formatNaira(totalVatCollected)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                PaySync separates sales revenue from statutory tax collected at checkout. This ensures the merchant
                does not spend collected VAT as operational revenue.
              </p>

              <button
                type="button"
                onClick={handleExportVAT}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Generate FIRS Monthly Return Schedule</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GENERAL LEDGER TABLE */}
      {activeTab === 'ledger' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-4">
          {/* Filters Bar */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Account:</span>
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs font-medium"
                >
                  <option value="All">All Bank Accounts</option>
                  <option value="Moniepoint MFB">Moniepoint MFB</option>
                  <option value="OPay Merchant">OPay Merchant</option>
                  <option value="Cash Drawer">Cash Drawer</option>
                  <option value="General Safe">General Safe</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Type:</span>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="px-2.5 py-1 bg-white border border-slate-300 rounded-md text-xs font-medium"
                >
                  <option value="All">All Transaction Types</option>
                  <option value="sale">Sales Orders</option>
                  <option value="pos_fee">Switch Fees</option>
                  <option value="expense">Operating Expenses</option>
                  <option value="restock">Stock Restock (GRN)</option>
                  <option value="debt_repayment">Debt Repayment</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Showing <strong className="text-slate-900">{filteredLedger.length}</strong> immutable records
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Ref Number</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Settlement Account</th>
                  <th className="py-3 px-4 text-center">Type</th>
                  <th className="py-3 px-4 text-right">Debit / Out (₦)</th>
                  <th className="py-3 px-4 text-right">Credit / In (₦)</th>
                  <th className="py-3 px-4 text-right">Net Balance (₦)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(entry.date).toLocaleString('en-NG')}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{entry.refId}</td>
                    <td className="py-3 px-4 max-w-xs text-slate-800">{entry.description}</td>
                    <td className="py-3 px-4 font-medium text-slate-700">{entry.account}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          entry.type === 'sale'
                            ? 'bg-emerald-100 text-emerald-800'
                            : entry.type === 'pos_fee'
                            ? 'bg-amber-100 text-amber-800'
                            : entry.type === 'expense'
                            ? 'bg-rose-100 text-rose-800'
                            : entry.type === 'restock'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {entry.type.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-rose-600 tabular-nums">
                      {entry.debit > 0 ? formatNaira(entry.debit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 tabular-nums">
                      {entry.credit > 0 ? formatNaira(entry.credit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatNaira(entry.netBalance)}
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
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
              Operational Overheads & Fuel Vouchers
            </h3>
            <button
              type="button"
              onClick={() => setExpenseModalOpen(true)}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-amber-400" />
              <span>Log New Expense</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Beneficiary</th>
                  <th className="py-3 px-4">Paid From</th>
                  <th className="py-3 px-4 text-right">Amount (₦)</th>
                  <th className="py-3 px-4">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {new Date(exp.date).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-slate-900">{exp.category}</span>
                      {exp.receiptNumber && (
                        <div className="text-[10px] text-slate-400 font-mono">{exp.receiptNumber}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{exp.description}</td>
                    <td className="py-3 px-4 font-medium text-slate-800">{exp.beneficiary}</td>
                    <td className="py-3 px-4 text-slate-600">{exp.accountPaidFrom}</td>
                    <td className="py-3 px-4 text-right font-bold text-rose-600 tabular-nums">
                      {formatNaira(exp.amount)}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">{exp.recordedBy}</td>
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
            <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-blue-950 rounded-xl p-4 text-white shadow-sm border border-indigo-800/40">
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
                      Predictive aging analysis & 1-click WhatsApp payment links with Moniepoint virtual accounts.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const firstOverdue = customerDebts.find((d) => d.balanceDue > 0);
                    if (firstOverdue) {
                      setSelectedCopilotDebt(firstOverdue);
                      setCopilotDebtModalOpen(true);
                    }
                  }}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs transition flex items-center gap-1.5 self-start md:self-auto shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Draft WhatsApp Reminders</span>
                </button>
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
                    {formatNaira(aging.bucket0to7.reduce((s, d) => s + d.balanceDue, 0))}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">Gentle check-in & order appreciation</p>
                </div>

                <div className="bg-white/5 rounded-lg p-3 border border-amber-500/30">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-amber-300 font-semibold flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-400"></span> 8 – 14 Days (Due)
                    </span>
                    <span className="text-[10px] bg-amber-950/70 text-amber-300 px-1.5 py-0.5 rounded font-mono font-bold">
                      {aging.bucket8to14.length} customers
                    </span>
                  </div>
                  <div className="text-base font-bold tabular-nums text-amber-200">
                    {formatNaira(aging.bucket8to14.reduce((s, d) => s + d.balanceDue, 0))}
                  </div>
                  <p className="text-[10px] text-slate-300 mt-0.5">Formal invoice & Moniepoint transfer details</p>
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
                    {formatNaira(aging.bucket15Plus.reduce((s, d) => s + d.balanceDue, 0))}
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
                    Wholesale Customer Credit & Debt Book
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Recover credit issued to regular neighborhood buyers & restaurants
                  </p>
                </div>
                <div className="text-xs font-bold text-slate-900">
                  Total Outstanding:{' '}
                  <span className="text-rose-600 tabular-nums">{formatNaira(totalOutstanding)}</span>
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
                      <th className="py-3 px-4 text-right">Total Credit (₦)</th>
                      <th className="py-3 px-4 text-right">Paid (₦)</th>
                      <th className="py-3 px-4 text-right">Balance Due (₦)</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customerDebts.map((debt) => (
                      <tr key={debt.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">{debt.customerName}</td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">{debt.phoneNumber}</td>
                        <td className="py-3 px-4 text-slate-500 text-[11px]">{debt.dateIssued}</td>
                        <td className="py-3 px-4 text-slate-500 text-[11px]">{debt.dueDate}</td>
                        <td className="py-3 px-4 text-right font-medium text-slate-700 tabular-nums">
                          {formatNaira(debt.totalCredit)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-emerald-600 tabular-nums">
                          {formatNaira(debt.amountPaid)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-rose-600 tabular-nums">
                          {formatNaira(debt.balanceDue)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              debt.status === 'cleared'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {debt.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {debt.balanceDue > 0 ? (
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedDebt(debt);
                                  setRepaymentAmount(debt.balanceDue);
                                  setDebtModalOpen(true);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-bold transition cursor-pointer"
                              >
                                Record Payment
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCopilotDebt(debt);
                                  setCopilotDebtModalOpen(true);
                                }}
                                className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[11px] font-semibold transition cursor-pointer flex items-center gap-1"
                                title="Draft WhatsApp Reminder via AI Copilot"
                              >
                                <MessageSquare className="w-3 h-3 text-emerald-600" />
                                <span>WhatsApp</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-emerald-600 font-semibold text-[11px]">Cleared ✓</span>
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

      {/* TAB 5: SHIFT AUDIT & CASH DRAWER RECONCILIATION */}
      {activeTab === 'shift_audit' && <ShiftAuditComponent />}

      {/* MODAL: RECORD EXPENSE */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Fuel className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Record Store Operating Expense</h3>
              </div>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Expense Category *</label>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value as any })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  <option value="Diesel / Generator Fuel">Diesel / Generator Fuel</option>
                  <option value="NEPA / Power Utility">NEPA / Power Utility Bill</option>
                  <option value="Cashier & Staff Wages">Cashier & Staff Daily Wages</option>
                  <option value="Store Rent & Plaza Levies">Store Rent & Plaza Levies</option>
                  <option value="Shop Maintenance & Repairs">Shop Maintenance & Repairs</option>
                  <option value="Packaging & Nylon Bags">Packaging & Nylon Bags</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount Paid (₦) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Paid From Account</label>
                  <select
                    value={expenseForm.accountPaidFrom}
                    onChange={(e) => setExpenseForm({ ...expenseForm, accountPaidFrom: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="Cash Drawer">Cash Drawer</option>
                    <option value="Moniepoint MFB">Moniepoint MFB</option>
                    <option value="OPay Merchant">OPay Merchant</option>
                    <option value="General Safe">General Safe</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Vendor / Beneficiary Name</label>
                <input
                  type="text"
                  required
                  value={expenseForm.beneficiary}
                  onChange={(e) => setExpenseForm({ ...expenseForm, beneficiary: e.target.value })}
                  placeholder="e.g. TotalEnergies Lekki, NNPC Filling Station"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description & Reason</label>
                <textarea
                  rows={2}
                  required
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold shadow-xs transition"
                >
                  Record Voucher & Deduct
                </button>
              </div>
            </form>
          </div>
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
                    {formatNaira(selectedDebt.balanceDue)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Repayment Amount Tendered (₦) *</label>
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
    </div>
  );
};
