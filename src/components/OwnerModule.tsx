import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { TerminalDevice, Order, StaffMember, StaffRole } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import { speakAlert } from '../utils/speech';
import { STAFF_ROLE_TEMPLATES } from '../data/paysyncMockData';
import {
  LayoutDashboard,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Building2,
  Banknote,
  Send,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle,
  Plus,
  RefreshCw,
  Radio,
  X,
  Printer,
  ChevronRight,
  Users,
  KeyRound,
  ShieldAlert,
  ArrowRight,
  TrendingUp,
  Clock,
  MapPin,
  Lock,
  Eye,
  EyeOff,
  UserCheck,
  Percent,
  HeartHandshake,
} from 'lucide-react';
import { MarginSentinelBanner } from './copilot/MarginSentinelBanner';
import { CashierAnomalyFeedTab } from './copilot/CashierAnomalyFeedTab';
import { CustomerRetentionTab } from './copilot/CustomerRetentionTab';
import { PaymentRailsHardwareHub } from './PaymentRailsHardwareHub';
import { evaluateShiftRiskLevel } from '../utils/aiCopilotLogic';

export const OwnerModule: React.FC = () => {
  const {
    orders,
    terminals,
    bindTerminal,
    currentTenant,
    setReceiptModalOrder,
    pnlMetrics,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    staffMembers,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    shiftReports,
    closeShiftReport,
    auditLogs,
    cashierAnomalies,
    customerRetentionProfiles,
    navigateTo,
    subscription,
  } = usePaySync();

  const isLiteTier = subscription.tier === 'Starter';

  // Active module tab
  const [activeTab, setActiveTab] = useState<
    'analytics' | 'anomaly_sentinel' | 'customer_retention' | 'staff_rbac' | 'hardware' | 'audit_log'
  >('analytics');

  // Shift closing state
  const [openingFloat, setOpeningFloat] = useState<number>(10000);
  const [actualCashCounted, setActualCashCounted] = useState<number>(23760);
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  // Hardware test push state
  const [testingTerminalId, setTestingTerminalId] = useState<string | null>(null);
  const [testSuccessTerminalId, setTestSuccessTerminalId] = useState<string | null>(null);

  // Add terminal modal
  const [bindModalOpen, setBindModalOpen] = useState(false);
  const [terminalForm, setTerminalForm] = useState({
    name: '',
    serialNumber: '',
    provider: 'Moniepoint' as 'Moniepoint' | 'OPay',
    merchantId: '',
    counter: 'Checkout Counter #02',
  });

  // Staff Management State & Modals
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [pinResetModalStaff, setPinResetModalStaff] = useState<StaffMember | null>(null);
  const [newPinValue, setNewPinValue] = useState('1234');
  const [showPins, setShowPins] = useState<Record<string, boolean>>({});

  const [staffForm, setStaffForm] = useState<{
    name: string;
    role: StaffRole;
    branchId: string;
    phone: string;
    email: string;
    pin: string;
    status: 'active' | 'suspended';
    shiftSchedule: string;
  }>({
    name: '',
    role: 'cashier',
    branchId: 'ikeja',
    phone: '',
    email: '',
    pin: '2244',
    status: 'active',
    shiftSchedule: 'Morning Shift (07:30 - 15:30)',
  });

  // Calculate settlement breakdown by channel
  const moniepointOrders = orders.filter((o) => o.paymentMethod === 'moniepoint_pos');
  const opayOrders = orders.filter((o) => o.paymentMethod === 'opay_pos');
  const transferOrders = orders.filter((o) => o.paymentMethod === 'bank_transfer');
  const cashOrders = orders.filter((o) => o.paymentMethod === 'cash');

  const moniepointGross = moniepointOrders.reduce((s, o) => s + o.totalAmount, 0);
  const moniepointFee = moniepointOrders.reduce((s, o) => s + o.posFee, 0);
  const moniepointNet = moniepointOrders.reduce((s, o) => s + o.netSettlement, 0);

  const opayGross = opayOrders.reduce((s, o) => s + o.totalAmount, 0);
  const opayFee = opayOrders.reduce((s, o) => s + o.posFee, 0);
  const opayNet = opayOrders.reduce((s, o) => s + o.netSettlement, 0);

  const transferGross = transferOrders.reduce((s, o) => s + o.totalAmount, 0);
  const transferFee = transferOrders.reduce((s, o) => s + o.posFee, 0);
  const transferNet = transferOrders.reduce((s, o) => s + o.netSettlement, 0);

  const cashGross = cashOrders.reduce((s, o) => s + o.totalAmount, 0);

  // Overall Financial Totals
  const totalGrossSales = moniepointGross + opayGross + transferGross + cashGross;
  const totalNetBankSettlement = moniepointNet + opayNet + transferNet;
  const totalFeesDeducted = moniepointFee + opayFee + transferFee;
  const totalCashInDrawers = openingFloat + cashGross;

  // Cash discrepancy calculation
  const expectedCashInDrawer = openingFloat + cashGross;
  const cashDiscrepancy = actualCashCounted - expectedCashInDrawer;

  // Handle Send ₦10 Test Push
  const handleTestPush = (term: TerminalDevice) => {
    setTestingTerminalId(term.id);
    speakAlert(`Initiating 10 Naira test push to ${term.name} with serial number ${term.serialNumber}`);

    setTimeout(() => {
      setTestingTerminalId(null);
      setTestSuccessTerminalId(term.id);
      speakAlert(`Connection verified. Terminal ${term.name} is synchronized with PaySync cloud.`);
      setTimeout(() => setTestSuccessTerminalId(null), 4000);
    }, 1800);
  };

  const handleSaveBindTerminal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalForm.serialNumber) return;

    bindTerminal(
      terminalForm.name || `${terminalForm.provider} Smart POS`,
      terminalForm.serialNumber,
      terminalForm.provider,
      terminalForm.merchantId,
      terminalForm.counter
    );

    setBindModalOpen(false);
    speakAlert(`Hardware terminal ${terminalForm.serialNumber} bound to store.`);
  };

  const handleSaveNewStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffForm.name || !staffForm.pin) return;

    addStaffMember({
      name: staffForm.name,
      role: staffForm.role,
      branchId: staffForm.branchId,
      phone: staffForm.phone || '0800-000-0000',
      email: staffForm.email || `${staffForm.name.toLowerCase().replace(/\s+/g, '.')}@settleflow.ng`,
      pin: staffForm.pin,
      status: staffForm.status,
      shiftSchedule: staffForm.shiftSchedule,
      salesCountToday: 0,
    });

    setStaffModalOpen(false);
    setStaffForm({
      name: '',
      role: 'cashier',
      branchId: activeBranchId !== 'all' ? activeBranchId : 'ikeja',
      phone: '',
      email: '',
      pin: `${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'active',
      shiftSchedule: 'Morning Shift (07:30 - 15:30)',
    });
  };

  const handleConfirmPinReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinResetModalStaff) return;
    updateStaffMember(pinResetModalStaff.id, { pin: newPinValue });
    setPinResetModalStaff(null);
  };

  const togglePinVisibility = (staffId: string) => {
    setShowPins((prev) => ({ ...prev, [staffId]: !prev[staffId] }));
  };

  const whatsAppText = `*PAYSYNC DAILY STORE CLOSING SUMMARY*
🏪 *Store:* ${currentTenant.businessName}
📍 *Active Branch Context:* ${activeBranchId === 'all' ? 'All Branches (Consolidated)' : activeBranch.name}
📅 *Date:* ${new Date().toLocaleDateString('en-NG', { dateStyle: 'full' })}
👤 *Reporting Supervisor:* Babatunde Adeleke

💰 *SALES SETTLEMENT OVERVIEW:*
• Gross Sales Today: ${formatNaira(totalGrossSales)} (+14.8% vs yesterday)
• Total Verified Transactions: ${orders.length}
• Net Bank Settlement Expected: ${formatNaira(totalNetBankSettlement)}
• Total Switch Fees & Stamp Duty Deducted: ${formatNaira(totalFeesDeducted)}

💳 *NET BANKABLE BY CHANNEL:*
• Moniepoint POS Net: ${formatNaira(moniepointNet)} (Gross: ${formatNaira(moniepointGross)}, Fee: ${formatNaira(moniepointFee)})
• OPay POS Net: ${formatNaira(opayNet)} (Gross: ${formatNaira(opayGross)}, Fee: ${formatNaira(opayFee)})
• NIBSS Bank Transfers Net: ${formatNaira(transferNet)} (Gross: ${formatNaira(transferGross)}, Fee: ${formatNaira(transferFee)})
• Cash Collected in Drawer: ${formatNaira(cashGross)}

⚠️ *CASH DRAWER RECONCILIATION:*
• Opening Cash Float: ${formatNaira(openingFloat)}
• Expected Drawer Total: ${formatNaira(expectedCashInDrawer)}
• Actual Physical Count: ${formatNaira(actualCashCounted)}
• Discrepancy / Variance: ${
    cashDiscrepancy === 0
      ? '₦0.00 (PERFECTLY BALANCED ✓)'
      : cashDiscrepancy > 0
      ? `+${formatNaira(cashDiscrepancy)} (EXCESS CASH)`
      : `-${formatNaira(Math.abs(cashDiscrepancy))} (SHORTAGE / DEFICIT)`
  }

✅ *Security Check:* Strict Webhook Print Lock active. Zero fake alert losses recorded today across counters.`;

  const handleCopyWhatsApp = () => {
    navigator.clipboard.writeText(whatsAppText);
    setCopiedWhatsApp(true);
    setTimeout(() => setCopiedWhatsApp(false), 3000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Merchant Owner & Executive Management</h1>
            <span className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
              <span>📍</span>
              <span>
                {isLiteTier
                  ? `${branches[0]?.name || activeBranch.name} (Single Outlet — Lite Plan)`
                  : activeBranchId === 'all'
                  ? 'Consolidated All Branches'
                  : activeBranch.name}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time net bank reconciliation, staff RBAC role delegation & shift drawer audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Regional Payment & Hardware Setup Screen (Module 14) */}
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/regional-setup', 'regional_setup')}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-emerald-400" />
            <span>Regional Payment & Hardware Setup</span>
          </button>

          {/* Shift Closing WhatsApp Report Trigger */}
          <button
            type="button"
            onClick={() => setWhatsAppModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Generate WhatsApp Shift Closing</span>
          </button>

          {/* Add Staff Button */}
          <button
            type="button"
            onClick={() => {
              setStaffForm((prev) => ({
                ...prev,
                branchId: activeBranchId !== 'all' ? activeBranchId : 'ikeja',
                pin: `${Math.floor(1000 + Math.random() * 9000)}`,
              }));
              setStaffModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Staff</span>
          </button>
        </div>
      </div>

      {/* MODULE 8 - AGENT 2: INFLATION & MARGIN SENTINEL BANNER */}
      <MarginSentinelBanner />

      {/* Main Module Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeTab === 'analytics' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Analytics & Shift Reports</span>
        </button>

        {!isLiteTier && (
          <button
            type="button"
            onClick={() => setActiveTab('anomaly_sentinel')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
              activeTab === 'anomaly_sentinel'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-rose-500" />
            <span>
              Anomaly & Risk Feed ({cashierAnomalies.filter((a) => a.status !== 'resolved').length})
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('customer_retention')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeTab === 'customer_retention'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <HeartHandshake className="w-4 h-4 text-emerald-500" />
          <span>Customer Insights & Retention ({customerRetentionProfiles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('staff_rbac')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeTab === 'staff_rbac' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Staff & Roles (RBAC) ({staffMembers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hardware')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeTab === 'hardware' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Payment Rails & Hardware Hub ({terminals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audit_log')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 shrink-0 cursor-pointer ${
            activeTab === 'audit_log' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Reconciled Audit Ledger ({orders.length})</span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: HIGH-CONTRAST ANALYTICS & SHIFT REPORTS (REQUIREMENT 5) */}
      {/* ============================================================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* 4 HIGH-CONTRAST TOP KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Gross Sales Today (GMV) */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  Gross Sales Today (GMV)
                </span>
                <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                  <TrendingUp className="w-3 h-3" />
                  +14.8%
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                {formatNaira(totalGrossSales)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>{orders.length} verified receipts</span>
                <span className="text-slate-400">vs yesterday: {formatNaira(totalGrossSales * 0.86)}</span>
              </div>
            </div>

            {/* 2. Net Bank Settlement */}
            <div className="bg-white p-5 rounded-xl border border-emerald-200 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Net Bank Settlement
                </span>
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                  Settled into Bank
                </span>
              </div>
              <div className="text-2xl font-black text-emerald-900 font-mono tabular-nums">
                {formatNaira(totalNetBankSettlement)}
              </div>
              <div className="mt-2 pt-2 border-t border-emerald-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Direct credit to MFB</span>
                <span className="text-emerald-700 font-semibold font-mono">
                  {totalGrossSales > 0 ? Math.round((totalNetBankSettlement / totalGrossSales) * 100) : 0}% of GMV
                </span>
              </div>
            </div>

            {/* 3. Total Cash in Drawers */}
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-600" />
                  Total Cash in Drawers
                </span>
                <span className="text-[10px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-mono">
                  Till #01 & #02
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900 font-mono tabular-nums">
                {formatNaira(totalCashInDrawers)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Rung cash: {formatNaira(cashGross)}</span>
                <span className="text-slate-400">Float: {formatNaira(openingFloat)}</span>
              </div>
            </div>

            {/* 4. Switch Fees & Stamp Duty Deducted */}
            <div className="bg-white p-5 rounded-xl border border-rose-200 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Gateway Fees & Stamp Duty
                </span>
                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                  NIBSS / ECR
                </span>
              </div>
              <div className="text-2xl font-black text-rose-700 font-mono tabular-nums">
                -{formatNaira(totalFeesDeducted)}
              </div>
              <div className="mt-2 pt-2 border-t border-rose-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Moniepoint + OPay fees</span>
                <span className="text-slate-500 font-mono">₦50 EMTL incl.</span>
              </div>
            </div>
          </div>

          {/* PAYMENT CHANNEL BREAKDOWN (VISUAL BAR & CARDS) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Payment Channel Breakdown (Live Split)</h2>
                <p className="text-xs text-slate-500">
                  Compare settlement speed, gross volume, and deduction overhead across Moniepoint, OPay, Transfers and Cash
                </p>
              </div>
              <div className="text-xs font-mono font-bold text-slate-700">
                Total Rung: {formatNaira(totalGrossSales)}
              </div>
            </div>

            {/* Visual Proportional Progress Bar */}
            {(() => {
              const mpShare = totalGrossSales > 0 ? (moniepointGross / totalGrossSales) * 100 : 35;
              const opayShare = totalGrossSales > 0 ? (opayGross / totalGrossSales) * 100 : 25;
              const transferShare = totalGrossSales > 0 ? (transferGross / totalGrossSales) * 100 : 25;
              const cashShare = totalGrossSales > 0 ? (cashGross / totalGrossSales) * 100 : 15;

              return (
                <div className="space-y-2">
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                    <div style={{ width: `${mpShare}%` }} className="bg-[#0357EE] h-full" title={`Moniepoint: ${mpShare.toFixed(1)}%`} />
                    <div style={{ width: `${opayShare}%` }} className="bg-[#00B875] h-full" title={`OPay: ${opayShare.toFixed(1)}%`} />
                    <div style={{ width: `${transferShare}%` }} className="bg-[#4F46E5] h-full" title={`Bank Transfers: ${transferShare.toFixed(1)}%`} />
                    <div style={{ width: `${cashShare}%` }} className="bg-[#475569] h-full" title={`Cash: ${cashShare.toFixed(1)}%`} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 text-xs font-semibold text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#0357EE]" />
                      <span>Moniepoint POS ({mpShare.toFixed(1)}%)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#00B875]" />
                      <span>OPay POS ({opayShare.toFixed(1)}%)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#4F46E5]" />
                      <span>Bank Transfers ({transferShare.toFixed(1)}%)</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-3 h-3 rounded-sm bg-[#475569]" />
                      <span>Cash In Till ({cashShare.toFixed(1)}%)</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 4 Detailed Rail Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {/* Moniepoint POS */}
              <div className="p-3.5 rounded-lg border border-blue-200 bg-blue-50/40">
                <div className="flex items-center justify-between text-xs font-bold text-blue-900 mb-1">
                  <span>Moniepoint POS</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-blue-800 font-mono">
                    {moniepointOrders.length} sales
                  </span>
                </div>
                <div className="text-lg font-black text-blue-950 font-mono tabular-nums">{formatNaira(moniepointNet)}</div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Gross: {formatNaira(moniepointGross)}</span>
                  <span className="text-rose-600 font-mono">Fee: -{formatNaira(moniepointFee)}</span>
                </div>
              </div>

              {/* OPay POS */}
              <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/40">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900 mb-1">
                  <span>OPay POS</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-mono">
                    {opayOrders.length} sales
                  </span>
                </div>
                <div className="text-lg font-black text-emerald-950 font-mono tabular-nums">{formatNaira(opayNet)}</div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Gross: {formatNaira(opayGross)}</span>
                  <span className="text-rose-600 font-mono">Fee: -{formatNaira(opayFee)}</span>
                </div>
              </div>

              {/* Instant Bank Transfers */}
              <div className="p-3.5 rounded-lg border border-indigo-200 bg-indigo-50/40">
                <div className="flex items-center justify-between text-xs font-bold text-indigo-900 mb-1">
                  <span>Instant Transfers</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 font-mono">
                    {transferOrders.length} sales
                  </span>
                </div>
                <div className="text-lg font-black text-indigo-950 font-mono tabular-nums">{formatNaira(transferNet)}</div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Gross: {formatNaira(transferGross)}</span>
                  <span className="text-rose-600 font-mono">Fee: -{formatNaira(transferFee)}</span>
                </div>
              </div>

              {/* Cash */}
              <div className="p-3.5 rounded-lg border border-slate-300 bg-slate-50">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-1">
                  <span>Cash Payments</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 font-mono">
                    {cashOrders.length} sales
                  </span>
                </div>
                <div className="text-lg font-black text-slate-900 font-mono tabular-nums">{formatNaira(cashGross)}</div>
                <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                  <span>Gross Collected</span>
                  <span className="text-emerald-700 font-bold">₦0.00 fee</span>
                </div>
              </div>
            </div>
          </div>

          {/* SHIFT PERFORMANCE TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Shift Performance & Drawer Reconciliation History</h2>
                <p className="text-xs text-slate-500">
                  Track individual cashier turnover, tickets rung, declared vs expected drawer cash, and discrepancies
                </p>
              </div>
              <span className="text-xs text-slate-500 font-semibold">
                Archived Shifts: <strong className="text-slate-900">{shiftReports.length}</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Cashier & Counter</th>
                    <th className="py-3 px-4">Branch Location</th>
                    <th className="py-3 px-4 text-center">Tickets</th>
                    <th className="py-3 px-4 text-right">Gross Sales (₦)</th>
                    <th className="py-3 px-4 text-right">Expected Cash (₦)</th>
                    <th className="py-3 px-4 text-right">Counted Cash (₦)</th>
                    <th className="py-3 px-4 text-center">Variance / Audit</th>
                    <th className="py-3 px-4 text-center">Risk Indicator</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shiftReports.map((shf) => {
                    const riskEval = evaluateShiftRiskLevel(shf);
                    return (
                      <tr key={shf.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{shf.cashierName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{shf.counterName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700">
                            <span>📍</span>
                            <span>{shf.branchName.split(' (')[0]}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono font-bold text-slate-800">
                          {shf.ticketsCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatNaira(shf.grossSales)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-slate-600 tabular-nums">
                          {formatNaira(shf.expectedCash)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatNaira(shf.declaredCash)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                              shf.cashVariance === 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : shf.cashVariance < 0
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {shf.cashVariance === 0
                              ? '₦0.00 (Balanced)'
                              : shf.cashVariance > 0
                              ? `+${formatNaira(shf.cashVariance)}`
                              : `-${formatNaira(Math.abs(shf.cashVariance))}`}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                              riskEval.riskLevel === 'High Priority Audit Required'
                                ? 'bg-rose-100 text-rose-800 border-rose-300'
                                : riskEval.riskLevel === 'Medium Risk'
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            {riskEval.riskLevel}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700">
                            {shf.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* ACTIVE SHIFT CASH DRAWER AUDIT & FLOATS */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Active Drawer Count & Variance Calculator (Blessing Okon - Till #01)
                </h2>
                <p className="text-xs text-slate-500">
                  Detect cashier drawer shortages or unrecorded cash handovers in real time
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                    cashDiscrepancy === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : cashDiscrepancy < 0
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {cashDiscrepancy === 0 ? (
                    <>
                      <CheckCircle className="w-4 h-4 text-emerald-600" />
                      <span>Drawer Perfectly Balanced (₦0.00)</span>
                    </>
                  ) : cashDiscrepancy < 0 ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      <span>Cash Shortage: {formatNaira(Math.abs(cashDiscrepancy))}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>Cash Excess: +{formatNaira(cashDiscrepancy)}</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Shift Opening Cash Float (₦)</label>
                <input
                  type="number"
                  min="0"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold font-mono tabular-nums"
                />
                <span className="text-[10px] text-slate-400">Cash provided for change in morning</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Rung Cash Sales in Shift (₦)</label>
                <input
                  type="text"
                  readOnly
                  value={formatNaira(cashGross)}
                  className="w-full px-3 py-2 border border-slate-200 bg-slate-100 rounded-lg text-sm font-bold font-mono tabular-nums text-slate-700"
                />
                <span className="text-[10px] text-slate-400">Sum of cash transactions rung up</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Expected Cash in Drawer (₦)</label>
                <input
                  type="text"
                  readOnly
                  value={formatNaira(expectedCashInDrawer)}
                  className="w-full px-3 py-2 border border-blue-200 bg-blue-50/60 rounded-lg text-sm font-black font-mono tabular-nums text-blue-900"
                />
                <span className="text-[10px] text-blue-600">Opening float + Cash sales</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Actual Physical Count (₦) *</label>
                <input
                  type="number"
                  min="0"
                  value={actualCashCounted}
                  onChange={(e) => setActualCashCounted(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border-2 border-emerald-500 rounded-lg text-sm font-black font-mono tabular-nums text-slate-900 focus:outline-none"
                />
                <span className="text-[10px] text-slate-500">Counted paper notes in physical drawer</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: STAFF MANAGEMENT & ROLES (RBAC) (REQUIREMENT 3) */}
      {/* ========================================================= */}
      {activeTab === 'staff_rbac' && (
        <div className="space-y-6">
          {/* PRESET ROLE TEMPLATES (4 CLEAN CARDS) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Preset Role Templates</h2>
                <p className="text-xs text-slate-500">
                  Pre-configured permissions eliminate endless checkboxes and keep access control clear
                </p>
              </div>
              <span className="text-xs text-slate-500 font-semibold">4 Standard Retail Templates</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {Object.values(STAFF_ROLE_TEMPLATES).map((tmpl) => (
                <div
                  key={tmpl.role}
                  className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${tmpl.badgeBg}`}>
                        {tmpl.badgeText}
                      </span>
                      {tmpl.requiresPin && (
                        <span className="text-[10px] text-slate-400 font-mono flex items-center gap-0.5">
                          <Lock className="w-3 h-3 text-slate-400" />
                          PIN
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-slate-900">{tmpl.title}</h3>
                    <p className="text-xs text-slate-500 leading-relaxed">{tmpl.description}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                      Included Capabilities:
                    </span>
                    <ul className="space-y-1 text-[11px] text-slate-600">
                      {tmpl.permissions.slice(0, 3).map((perm, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* STAFF DIRECTORY TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-0">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Active Staff Directory</h2>
                <p className="text-xs text-slate-500">
                  Manage assigned branch, phone number, and 4-digit PIN for cashier overrides
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStaffForm((prev) => ({
                    ...prev,
                    branchId: activeBranchId !== 'all' ? activeBranchId : 'ikeja',
                    pin: `${Math.floor(1000 + Math.random() * 9000)}`,
                  }));
                  setStaffModalOpen(true);
                }}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff Member</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                    <th className="py-3 px-4">Staff Name & Contact</th>
                    <th className="py-3 px-4">Assigned Branch</th>
                    <th className="py-3 px-4">Role Template</th>
                    <th className="py-3 px-4">Phone Number</th>
                    <th className="py-3 px-4 text-center">4-Digit Security PIN</th>
                    <th className="py-3 px-4 text-center">Account Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {staffMembers.map((staff) => {
                    const branch = branches.find((b) => b.id === staff.branchId);
                    const roleTmpl = STAFF_ROLE_TEMPLATES[staff.role];
                    const isPinShown = showPins[staff.id];

                    return (
                      <tr key={staff.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-800 font-bold flex items-center justify-center text-xs">
                              {staff.name.charAt(0)}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">{staff.name}</div>
                              <div className="text-[10px] text-slate-400">{staff.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium border border-slate-200">
                            <span>📍</span>
                            <span>{branch?.name.split(' (')[0] || staff.branchId}</span>
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${roleTmpl.badgeBg}`}>
                            {roleTmpl.title}
                          </span>
                        </td>

                        <td className="py-3 px-4 font-mono text-slate-700 text-[11px] font-medium">
                          {staff.phone}
                        </td>

                        {/* 4-Digit Security PIN */}
                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md font-mono text-xs">
                            <Lock className="w-3 h-3 text-slate-400" />
                            <span className="font-bold tracking-widest text-slate-900">
                              {isPinShown ? staff.pin : '••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => togglePinVisibility(staff.id)}
                              className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                              title={isPinShown ? 'Hide PIN' : 'Reveal PIN'}
                            >
                              {isPinShown ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateStaffMember(staff.id, {
                                status: staff.status === 'active' ? 'suspended' : 'active',
                              })
                            }
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer transition ${
                              staff.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                            }`}
                          >
                            {staff.status}
                          </button>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPinResetModalStaff(staff);
                                setNewPinValue(`${Math.floor(1000 + Math.random() * 9000)}`);
                              }}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold border border-slate-300 transition cursor-pointer"
                              title="Reset 4-Digit Security PIN"
                            >
                              Reset PIN
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteStaffMember(staff.id)}
                              className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                              title="Remove Staff"
                            >
                              <X className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 3: PAYMENT RAILS & HARDWARE HUB       */}
      {/* ========================================= */}
      {activeTab === 'hardware' && <PaymentRailsHardwareHub />}

      {/* ========================================= */}
      {/* TAB 4: RECONCILED AUDIT LEDGER */}
      {/* ========================================= */}
      {activeTab === 'audit_log' && (
        <div className="space-y-6">
          {/* Supervisor Security Overrides Log */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Supervisor Dual-Control Security Trail</h2>
                  <p className="text-xs text-slate-500">
                    Audit log of cart cancellations, line-item deletions, and custom price overrides requiring 4-digit PIN authorization.
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-full">
                {auditLogs.length} Security Actions Recorded
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Action Type</th>
                    <th className="py-2.5 px-3">Authorized By</th>
                    <th className="py-2.5 px-3">Cashier</th>
                    <th className="py-2.5 px-3">Branch Outlet</th>
                    <th className="py-2.5 px-3">Details</th>
                    <th className="py-2.5 px-3 text-right">Value (₦)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.actionType === 'cart_void'
                              ? 'bg-rose-100 text-rose-800'
                              : log.actionType === 'item_deletion'
                              ? 'bg-amber-100 text-amber-800'
                              : log.actionType === 'custom_discount'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {log.actionType === 'cart_void'
                            ? 'Void Cart'
                            : log.actionType === 'item_deletion'
                            ? 'Delete Item'
                            : log.actionType === 'custom_discount'
                            ? 'Custom Discount'
                            : log.actionType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {log.authorizedBy}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {log.cashierName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">
                        {log.branchName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 max-w-xs truncate">
                        {log.details}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                        {log.amount !== undefined ? formatNaira(log.amount) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Today's Reconciled Transaction Log</h2>
                <p className="text-xs text-slate-500">
                  Verified payment receipts with cryptographic webhook reference, gateway switch fees & net settlement
                </p>
              </div>
            <span className="text-xs text-slate-500">
              Showing <strong className="text-slate-800">{orders.length}</strong> transactions
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-4">Payment Rail</th>
                  <th className="py-3 px-4">Reference / Session ID</th>
                  <th className="py-3 px-4 text-right">Gross (₦)</th>
                  <th className="py-3 px-4 text-right">Switch Fee (₦)</th>
                  <th className="py-3 px-4 text-right">Net Bankable (₦)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{order.receiptNumber}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          order.paymentMethod === 'moniepoint_pos'
                            ? 'bg-blue-100 text-blue-800'
                            : order.paymentMethod === 'opay_pos'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.paymentMethod === 'bank_transfer'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {order.paymentMethod === 'moniepoint_pos'
                          ? 'Moniepoint POS'
                          : order.paymentMethod === 'opay_pos'
                          ? 'OPay POS'
                          : order.paymentMethod === 'bank_transfer'
                          ? 'Bank Transfer'
                          : 'Cash'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      <div>{order.webhookReference || order.offlineReference || 'REF-CASH-DIR'}</div>
                      {order.senderName && (
                        <div className="text-[10px] text-slate-400">
                          {order.senderName} ({order.senderBank})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatNaira(order.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-rose-600 tabular-nums">
                      -{formatNaira(order.posFee)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      {formatNaira(order.netSettlement)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        Verified Paid
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => setReceiptModalOrder(order)}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                      >
                        Thermal Slip
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* ============================================================== */}
      {/* TAB: CASHIER FRAUD & ANOMALY SENTINEL (MODULE 8 - AGENT 3) */}
      {/* ============================================================== */}
      {activeTab === 'anomaly_sentinel' && <CashierAnomalyFeedTab />}

      {/* ============================================================== */}
      {/* TAB: CUSTOMER INSIGHTS & RETENTION (MODULE 8 - AGENT 4) */}
      {/* ============================================================== */}
      {activeTab === 'customer_retention' && <CustomerRetentionTab />}

      {/* ========================================= */}
      {/* MODAL 1: WHATSAPP SHIFT CLOSING */}
      {/* ========================================= */}
      {whatsAppModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 animate-fadeIn">
            <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-5 h-5 text-emerald-200" />
                <h3 className="font-bold text-sm">WhatsApp Shift Closing Report</h3>
              </div>
              <button
                type="button"
                onClick={() => setWhatsAppModalOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-600">
                This report is formatted specifically for WhatsApp. It gives the business owner instant visibility into
                actual bank settlements, net fees, and physical drawer cash counts without calling the store.
              </p>

              <div className="bg-slate-900 text-emerald-300 font-mono text-[11px] p-4 rounded-xl max-h-64 overflow-y-auto whitespace-pre-wrap leading-relaxed border border-slate-800">
                {whatsAppText}
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold border border-slate-300 transition cursor-pointer"
                >
                  {copiedWhatsApp ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedWhatsApp ? 'Copied to Clipboard!' : 'Copy Formatted Text'}</span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(whatsAppText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-md transition"
                >
                  <Send className="w-4 h-4" />
                  <span>Send via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* MODAL 2: ADD NEW STAFF MEMBER */}
      {/* ========================================= */}
      {staffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 animate-fadeIn">
            <div className="px-6 py-4 bg-blue-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-300" />
                <h3 className="font-bold text-sm">Add New Staff Member</h3>
              </div>
              <button
                type="button"
                onClick={() => setStaffModalOpen(false)}
                className="text-blue-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewStaff} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Staff Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Samuel Adeyemi"
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              {/* Preset Role Template Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Role Template (RBAC) *</label>
                <select
                  value={staffForm.role}
                  onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as StaffRole })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  <option value="cashier">Cashier - Ring sales & push POS amounts</option>
                  <option value="supervisor">Store Supervisor - Supervisor PIN override auth</option>
                  <option value="stock_manager">Stock Manager - Restock GRN & branch transfers</option>
                  <option value="owner">Business Owner (Admin) - Full financial visibility</option>
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  {STAFF_ROLE_TEMPLATES[staffForm.role]?.description}
                </p>
              </div>

              {/* Assigned Branch */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Branch *</label>
                  <select
                    value={staffForm.branchId}
                    onChange={(e) => setStaffForm({ ...staffForm, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">4-Digit Security PIN *</label>
                  <input
                    type="text"
                    maxLength={4}
                    required
                    pattern="[0-9]{4}"
                    placeholder="e.g. 4829"
                    value={staffForm.pin}
                    onChange={(e) => setStaffForm({ ...staffForm, pin: e.target.value.replace(/\D/g, '') })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-black tracking-widest text-center text-blue-900 bg-blue-50/50"
                  />
                </div>
              </div>

              {/* Phone & Email */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="tel"
                    placeholder="0802-123-4567"
                    value={staffForm.phone}
                    onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Shift Schedule</label>
                  <input
                    type="text"
                    value={staffForm.shiftSchedule}
                    onChange={(e) => setStaffForm({ ...staffForm, shiftSchedule: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStaffModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs transition cursor-pointer"
                >
                  Save Staff Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* MODAL 3: PIN RESET MODAL */}
      {/* ========================================= */}
      {pinResetModalStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden border border-slate-200 animate-fadeIn">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm">Reset Security PIN</h3>
              </div>
              <button
                type="button"
                onClick={() => setPinResetModalStaff(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmPinReset} className="p-6 space-y-4 text-xs">
              <p className="text-slate-600">
                Enter a new 4-digit supervisor or checkout authorization PIN for{' '}
                <strong className="text-slate-900">{pinResetModalStaff.name}</strong>.
              </p>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">New 4-Digit PIN *</label>
                <input
                  type="text"
                  maxLength={4}
                  required
                  pattern="[0-9]{4}"
                  value={newPinValue}
                  onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-4 py-3 border-2 border-blue-500 rounded-xl text-lg font-mono font-black tracking-widest text-center text-slate-900 focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPinResetModalStaff(null)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs transition cursor-pointer"
                >
                  Confirm PIN Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* MODAL 4: BIND TERMINAL */}
      {/* ========================================= */}
      {bindModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 animate-fadeIn">
            <div className="px-6 py-4 bg-blue-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">Bind New Hardware POS Terminal</h3>
              <button
                type="button"
                onClick={() => setBindModalOpen(false)}
                className="text-blue-200 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBindTerminal} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Terminal Provider</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTerminalForm({ ...terminalForm, provider: 'Moniepoint' })}
                    className={`p-2.5 rounded-lg border text-left font-bold cursor-pointer ${
                      terminalForm.provider === 'Moniepoint'
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    Moniepoint Smart POS
                  </button>
                  <button
                    type="button"
                    onClick={() => setTerminalForm({ ...terminalForm, provider: 'OPay' })}
                    className={`p-2.5 rounded-lg border text-left font-bold cursor-pointer ${
                      terminalForm.provider === 'OPay'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    OPay Omni Smart Q2
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Terminal Serial Number (SN) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MP-9948201 or OP-881290"
                  value={terminalForm.serialNumber}
                  onChange={(e) => setTerminalForm({ ...terminalForm, serialNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                />
                <span className="text-[10px] text-slate-400">Found on the barcode label under terminal battery</span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Assigned Counter Name</label>
                <input
                  type="text"
                  value={terminalForm.counter}
                  onChange={(e) => setTerminalForm({ ...terminalForm, counter: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setBindModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs transition cursor-pointer"
                >
                  Bind Device
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
