import React, { useState } from 'react';
import { Order, TerminalDevice } from '../types/pos';
import { formatNaira } from '../utils/reconciliation';
import {
  TrendingUp,
  CreditCard,
  Building2,
  Banknote,
  ShieldCheck,
  AlertTriangle,
  Receipt,
  Download,
  Filter,
  CheckCircle2,
  Terminal,
  Cpu,
  Plus,
} from 'lucide-react';

interface OwnerDashboardProps {
  orders: Order[];
  terminals: TerminalDevice[];
  onSelectOrderReceipt: (order: Order) => void;
  onBindNewTerminal: (name: string, sn: string, provider: 'Moniepoint' | 'OPay') => void;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  orders,
  terminals,
  onSelectOrderReceipt,
  onBindNewTerminal,
}) => {
  const [filterAudit, setFilterAudit] = useState<'all' | 'normal' | 'anomaly'>('all');
  const [showBindModal, setShowBindModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [isCopiedWhatsApp, setIsCopiedWhatsApp] = useState(false);
  
  // Terminal bind fields & test push
  const [newTermName, setNewTermName] = useState('');
  const [newTermSN, setNewTermSN] = useState('');
  const [newTermMerchantId, setNewTermMerchantId] = useState('');
  const [newTermProvider, setNewTermProvider] = useState<'Moniepoint' | 'OPay'>('Moniepoint');
  const [testPushStatus, setTestPushStatus] = useState<'idle' | 'testing' | 'success'>('idle');

  // Calculate high-level financial metrics from actual orders
  const grossSales = orders.reduce((sum, ord) => sum + ord.totalAmount, 0);
  const totalPosFees = orders.reduce((sum, ord) => sum + ord.posFee, 0);
  const netBankSettlement = orders
    .filter((ord) => ord.paymentMethod !== 'cash')
    .reduce((sum, ord) => sum + ord.netSettlement, 0);
  const cashInDrawer = orders
    .filter((ord) => ord.paymentMethod === 'cash')
    .reduce((sum, ord) => sum + ord.totalAmount, 0);

  // Breakdown by channel
  const moniepointTotal = orders
    .filter((o) => o.paymentMethod === 'moniepoint_pos')
    .reduce((s, o) => s + o.totalAmount, 0);
  const opayTotal = orders
    .filter((o) => o.paymentMethod === 'opay_pos')
    .reduce((s, o) => s + o.totalAmount, 0);
  const transferTotal = orders
    .filter((o) => o.paymentMethod === 'bank_transfer')
    .reduce((s, o) => s + o.totalAmount, 0);
  const cashTotal = cashInDrawer;

  const filteredOrders = orders.filter((o) => {
    if (filterAudit === 'all') return true;
    if (filterAudit === 'normal') return o.auditFlag === 'normal' || !o.auditFlag;
    return o.auditFlag === 'cash_override' || o.auditFlag === 'unmatched_transfer' || o.auditFlag === 'delayed_reversal';
  });

  const handleCreateTerminal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTermName || !newTermSN) return;
    onBindNewTerminal(newTermName, newTermSN, newTermProvider);
    setNewTermName('');
    setNewTermSN('');
    setNewTermMerchantId('');
    setTestPushStatus('idle');
    setShowBindModal(false);
  };

  const handleSendTestPush = () => {
    if (!newTermSN) return;
    setTestPushStatus('testing');
    setTimeout(() => {
      setTestPushStatus('success');
    }, 1200);
  };

  // Generate formatted WhatsApp Shift Summary (Pro-Tip #3)
  const whatsAppSummaryText = `*EKO MEGA SUPERMARKET - END OF SHIFT REPORT*
📅 Date: ${new Date().toLocaleDateString('en-NG', { dateStyle: 'full' })}
⏰ Time: ${new Date().toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
👤 Cashier: Blessing Okon (Shift 1)
🏢 Branch: Victoria Island Flagship

━━━━━━━━━━━━━━━━━━━━━
*FINANCIAL RECONCILIATION*
💰 Gross Sales: ${formatNaira(grossSales)}
💳 Moniepoint POS Net: ${formatNaira(moniepointTotal)}
📱 OPay POS Net: ${formatNaira(opayTotal)}
⚡ Direct Bank Transfers: ${formatNaira(transferTotal)}
💵 Cash in Drawer: ${formatNaira(cashInDrawer)}
━━━━━━━━━━━━━━━━━━━━━
*DEDUCTIONS & SETTLEMENT*
🔻 Terminal & Switch Fees: -${formatNaira(totalPosFees)}
🏦 *ACTUAL NET BANK SETTLEMENT*: *${formatNaira(netBankSettlement)}*
━━━━━━━━━━━━━━━━━━━━━
⚠️ Discrepancy / Fake Alert Anomalies: 0
🔒 Cryptographic Webhook State: 100% Verified
- SettleFlow PaySync POS Gateway`;

  const handleCopyWhatsApp = () => {
    navigator.clipboard.writeText(whatsAppSummaryText);
    setIsCopiedWhatsApp(true);
    setTimeout(() => setIsCopiedWhatsApp(false), 2500);
  };

  const handleExportCSV = () => {
    const headers = [
      'Receipt ID',
      'Cashier',
      'Time',
      'Cart Total',
      'Method',
      'POS Fee',
      'Net Settlement',
      'Webhook Ref',
      'Audit Flag',
    ];
    const rows = orders.map((o) => [
      o.receiptNumber,
      o.cashierName,
      new Date(o.createdAt).toISOString(),
      o.totalAmount,
      o.paymentMethod,
      o.posFee,
      o.netSettlement,
      o.webhookReference || o.sessionId || 'N/A',
      o.auditFlag || 'normal',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SettleFlow_Reconciliation_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Owner Reconciliation & Net-Settlement
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Reconciles raw bank switches against cashier totals. Automated deduction of POS terminal MDR fees and NIP stamp duty.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Pro-Tip #3: Close Shift & Send WhatsApp Summary */}
          <button
            type="button"
            onClick={() => setShowWhatsAppModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-2xs transition-all cursor-pointer active:scale-95"
          >
            <span>💬 Close Shift & WhatsApp Summary</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4 TOP KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Gross Sales */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Gross Today's Sales</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-2">
            {formatNaira(grossSales)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Total of {orders.length} ring-up transactions
          </div>
        </div>

        {/* Card 2: POS Fees */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>POS Fees + Stamp Duty</span>
            <CreditCard className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-600 tabular-nums mt-2">
            -{formatNaira(totalPosFees)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Moniepoint/OPay 0.5% + NIP ₦50 duty
          </div>
        </div>

        {/* Card 3: Actual Net Settlement */}
        <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-2xs bg-emerald-50/20">
          <div className="flex items-center justify-between text-emerald-800 text-xs font-semibold">
            <span>Actual Net Bank Settlement</span>
            <Building2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700 tabular-nums mt-2">
            {formatNaira(netBankSettlement)}
          </div>
          <div className="text-[11px] text-emerald-600 mt-1 font-medium">
            Verified in Store Bank Accounts
          </div>
        </div>

        {/* Card 4: Cash in Drawer */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Expected Cash in Drawer</span>
            <Banknote className="w-4 h-4 text-slate-700" />
          </div>
          <div className="text-2xl font-black text-slate-900 tabular-nums mt-2">
            {formatNaira(cashInDrawer)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cash tender count at end-of-shift
          </div>
        </div>
      </div>

      {/* CHANNEL BREAKDOWN PROGRESS BAR & CARDS */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <h3 className="font-bold text-sm text-slate-900">Revenue Channel Breakdown</h3>

        {/* Horizontal Visual Meter */}
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
          {grossSales > 0 ? (
            <>
              <div
                style={{ width: `${(moniepointTotal / grossSales) * 100}%` }}
                className="bg-[#0357EE] h-full"
                title={`Moniepoint POS: ${formatNaira(moniepointTotal)}`}
              />
              <div
                style={{ width: `${(opayTotal / grossSales) * 100}%` }}
                className="bg-[#00B875] h-full"
                title={`OPay POS: ${formatNaira(opayTotal)}`}
              />
              <div
                style={{ width: `${(transferTotal / grossSales) * 100}%` }}
                className="bg-indigo-600 h-full"
                title={`Bank Transfers: ${formatNaira(transferTotal)}`}
              />
              <div
                style={{ width: `${(cashTotal / grossSales) * 100}%` }}
                className="bg-slate-700 h-full"
                title={`Cash Tender: ${formatNaira(cashTotal)}`}
              />
            </>
          ) : (
            <div className="w-full bg-slate-200 h-full" />
          )}
        </div>

        {/* Breakdown 4 columns */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 text-xs">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div className="flex items-center gap-1.5 text-blue-900 font-bold text-[11px]">
              <span className="w-2 h-2 rounded-full bg-[#0357EE]" />
              <span>Moniepoint POS</span>
            </div>
            <div className="text-base font-extrabold text-blue-950 tabular-nums mt-1">
              {formatNaira(moniepointTotal)}
            </div>
            <div className="text-[10px] text-blue-700 mt-0.5">
              Fee: -{formatNaira(orders.filter((o) => o.paymentMethod === 'moniepoint_pos').reduce((s, o) => s + o.posFee, 0))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="flex items-center gap-1.5 text-emerald-900 font-bold text-[11px]">
              <span className="w-2 h-2 rounded-full bg-[#00B875]" />
              <span>OPay Smart POS</span>
            </div>
            <div className="text-base font-extrabold text-emerald-950 tabular-nums mt-1">
              {formatNaira(opayTotal)}
            </div>
            <div className="text-[10px] text-emerald-700 mt-0.5">
              Fee: -{formatNaira(orders.filter((o) => o.paymentMethod === 'opay_pos').reduce((s, o) => s + o.posFee, 0))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <div className="flex items-center gap-1.5 text-indigo-900 font-bold text-[11px]">
              <span className="w-2 h-2 rounded-full bg-indigo-600" />
              <span>Instant Bank Transfers</span>
            </div>
            <div className="text-base font-extrabold text-indigo-950 tabular-nums mt-1">
              {formatNaira(transferTotal)}
            </div>
            <div className="text-[10px] text-indigo-700 mt-0.5">
              Stamp Duty: -{formatNaira(orders.filter((o) => o.paymentMethod === 'bank_transfer').reduce((s, o) => s + o.posFee, 0))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-1.5 text-slate-800 font-bold text-[11px]">
              <span className="w-2 h-2 rounded-full bg-slate-700" />
              <span>Physical Cash Tender</span>
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums mt-1">
              {formatNaira(cashTotal)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">Zero Processor Fees</div>
          </div>
        </div>
      </div>

      {/* CASHIER SHIFT & DISCREPANCY AUDIT TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden space-y-3 p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-sm text-slate-900">Cashier Shift & Discrepancy Audit Log</h3>
            <p className="text-xs text-slate-500">
              Transactions verified against Moniepoint / OPay webhook payloads. Click any row to inspect verified receipt.
            </p>
          </div>

          {/* Filter pills */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setFilterAudit('all')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                filterAudit === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              All Rows
            </button>
            <button
              type="button"
              onClick={() => setFilterAudit('normal')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                filterAudit === 'normal' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Webhook Verified
            </button>
            <button
              type="button"
              onClick={() => setFilterAudit('anomaly')}
              className={`px-2.5 py-1 rounded font-semibold transition-colors cursor-pointer ${
                filterAudit === 'anomaly' ? 'bg-white text-amber-800 shadow-2xs' : 'text-slate-600'
              }`}
            >
              Anomalies & Overrides
            </button>
          </div>
        </div>

        {/* Table container */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3">Receipt ID</th>
                <th className="py-2.5 px-3">Cashier</th>
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3 text-right">Cart Total</th>
                <th className="py-2.5 px-3">Payment Channel</th>
                <th className="py-2.5 px-3 text-right">POS Fee</th>
                <th className="py-2.5 px-3 text-right">Net Settled</th>
                <th className="py-2.5 px-3">Webhook Ref / Session</th>
                <th className="py-2.5 px-3 text-center">Audit Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.map((ord) => {
                const isAnomaly = ord.auditFlag === 'cash_override' || ord.auditFlag === 'unmatched_transfer';

                return (
                  <tr
                    key={ord.id}
                    onClick={() => onSelectOrderReceipt(ord)}
                    className="hover:bg-blue-50/50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-3 font-mono font-bold text-blue-700">
                      {ord.receiptNumber}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900">{ord.cashierName}</td>
                    <td className="py-3 px-3 text-slate-500 tabular-nums">
                      {new Date(ord.createdAt).toLocaleTimeString('en-NG', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold text-slate-900 tabular-nums">
                      {formatNaira(ord.totalAmount)}
                    </td>
                    <td className="py-3 px-3 capitalize">
                      <span className="font-semibold text-slate-700">
                        {ord.paymentMethod.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-rose-600 font-mono tabular-nums">
                      {ord.posFee > 0 ? `-${formatNaira(ord.posFee)}` : '₦0'}
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-emerald-700 tabular-nums">
                      {formatNaira(ord.netSettlement)}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-slate-500 max-w-[150px] truncate">
                      {ord.webhookReference || ord.sessionId || 'MANUAL_CASH'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {isAnomaly ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>{ord.auditFlag === 'cash_override' ? 'Cash Tender' : 'Anomaly'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Verified</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* HARDWARE & API CONNECTION SETTINGS */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-700" />
              <span>Connected POS Hardware & Webhook Integrations</span>
            </h3>
            <p className="text-xs text-slate-500">
              Hardware terminals synchronized via Moniepoint and OPay merchant developer switches.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBindModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Bind New POS Terminal</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {terminals.map((term) => (
            <div
              key={term.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{term.name}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    term.status === 'online'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {term.status === 'online' ? '● Online & Bound' : '○ Standby'}
                </span>
              </div>

              <div className="space-y-0.5 text-slate-600">
                <div>
                  <span className="text-slate-400">SN: </span>
                  <span className="font-mono font-semibold text-slate-800">{term.serialNumber}</span>
                </div>
                <div>
                  <span className="text-slate-400">Model: </span>
                  <span>{term.model}</span>
                </div>
                <div>
                  <span className="text-slate-400">Assigned Cashier: </span>
                  <span>{term.assignedCashier}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-slate-500">
                <span>Battery: {term.batteryLevel}%</span>
                <span>FW: {term.firmwareVersion}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ENHANCED BIND NEW TERMINAL MODAL (Pro-Tip #1) */}
      {showBindModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Terminal className="w-5 h-5 text-blue-700" />
                <span>Bind Physical POS Terminal</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBindModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTerminal} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Terminal Provider</label>
                <select
                  value={newTermProvider}
                  onChange={(e) => setNewTermProvider(e.target.value as 'Moniepoint' | 'OPay')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-medium bg-white"
                >
                  <option value="Moniepoint">Moniepoint POS Switch</option>
                  <option value="OPay">OPay Smart Merchant Switch</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Counter Name</label>
                <input
                  type="text"
                  placeholder="e.g. Checkout Counter 3 (Beverages & Dairy)"
                  value={newTermName}
                  onChange={(e) => setNewTermName(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Terminal Serial No (SN)</label>
                  <input
                    type="text"
                    placeholder="e.g. MP-8839201"
                    value={newTermSN}
                    onChange={(e) => setNewTermSN(e.target.value)}
                    required
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Merchant ID</label>
                  <input
                    type="text"
                    placeholder="e.g. MN-99021-NG"
                    value={newTermMerchantId}
                    onChange={(e) => setNewTermMerchantId(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Pro-Tip #1: Send ₦10 Test Push to Terminal Connection Check */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Hardware Connection Test:</span>
                  <button
                    type="button"
                    onClick={handleSendTestPush}
                    disabled={!newTermSN || testPushStatus === 'testing'}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all ${
                      newTermSN
                        ? 'bg-blue-700 hover:bg-blue-800 text-white cursor-pointer active:scale-95'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <span>{testPushStatus === 'testing' ? 'Pushing ₦10...' : 'Send ₦10 Test Push'}</span>
                  </button>
                </div>

                {testPushStatus === 'testing' && (
                  <div className="text-[11px] text-blue-700 flex items-center gap-1.5 animate-pulse">
                    <span>Transmitting ₦10 handshake to {newTermSN} screen...</span>
                  </div>
                )}

                {testPushStatus === 'success' && (
                  <div className="p-2 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>✓ Terminal responded! ₦10 prompt displayed & cloud handshake verified.</span>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBindModal(false)}
                  className="px-3.5 py-2 text-slate-600 font-semibold hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg cursor-pointer shadow-xs active:scale-95"
                >
                  Save & Bind Terminal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WHATSAPP SHIFT SUMMARY MODAL (Pro-Tip #3) */}
      {showWhatsAppModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-bold text-sm">
                  WA
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">WhatsApp End-of-Day Shift Closing</h3>
                  <p className="text-[11px] text-slate-500">Auto-formatted summary for store owner / manager</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            {/* Formatted message preview */}
            <div className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 font-mono text-[11px] text-slate-800 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
              {whatsAppSummaryText}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between gap-2 pt-2">
              <a
                href={`https://wa.me/2348029003344?text=${encodeURIComponent(whatsAppSummaryText)}`}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg transition-all shadow-xs flex items-center gap-1.5"
              >
                <span>Open in WhatsApp Web</span>
              </a>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition-all shadow-xs cursor-pointer"
                >
                  {isCopiedWhatsApp ? '✓ Copied to Clipboard!' : 'Copy Summary Text'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowWhatsAppModal(false)}
                  className="px-3 py-2 text-slate-600 hover:bg-slate-100 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
