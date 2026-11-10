import React, { useState } from 'react';
import {
  Clock,
  Terminal,
  Landmark,
  UserCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Banknote,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import { PHYSICAL_POS_TERMINAL_LABELS } from '../data/paysyncMockData';

export const ShiftAssignmentScreen: React.FC = () => {
  const {
    staffMembers,
    registeredBankAccounts,
    activeShiftSession,
    shiftSessions,
    startCashierShift,
    endCashierShift,
    formatAmount,
    navigateTo,
  } = usePaySync();

  const activeVaultAccounts = registeredBankAccounts.filter((b) => b.isActive);
  const cashiersList = staffMembers.filter((s) => s.role === 'cashier' || s.role === 'supervisor');

  const [selectedCashierId, setSelectedCashierId] = useState<string>(cashiersList[0]?.id || 'stf-1');
  const [startingFloatInput, setStartingFloatInput] = useState<string>('15000');
  const [selectedTerminalLabel, setSelectedTerminalLabel] = useState<string>(PHYSICAL_POS_TERMINAL_LABELS[0]);
  const [customTerminalInput, setCustomTerminalInput] = useState<string>('');
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>(
    activeVaultAccounts[0]?.id || registeredBankAccounts[0]?.id || ''
  );

  // End-of-day reconciliation state
  const [closingCashInput, setClosingCashInput] = useState<string>(
    activeShiftSession ? String(activeShiftSession.expectedCash) : '23760'
  );
  const [closingNotes, setClosingNotes] = useState<string>('');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const cashierObj = staffMembers.find((s) => s.id === selectedCashierId);
    const floatVal = Math.max(0, Number(startingFloatInput) || 0);
    const terminalLabel = customTerminalInput.trim() || selectedTerminalLabel;

    const session = startCashierShift({
      startingFloat: floatVal,
      cashierId: selectedCashierId,
      cashierName: cashierObj?.name || 'Blessing Okon',
      counterName: terminalLabel,
      assignedBankAccountId: selectedBankAccountId,
      terminalIdentifier: terminalLabel,
    });

    setClosingCashInput(String(session.expectedCash));
    setBannerNotice(
      `Opened Shift for ${session.cashierName} • Bound to ${session.terminalIdentifier} & ${session.assignedBankName} (${session.assignedBankAccountNumber})`
    );
    setTimeout(() => setBannerNotice(null), 5000);
  };

  const handleCloseActiveShift = (e: React.FormEvent) => {
    e.preventDefault();
    const counted = Math.max(0, Number(closingCashInput) || 0);
    const res = endCashierShift(counted, closingNotes || 'End-of-day manager reconciliation.');
    setBannerNotice(
      `Shift Reconciled & Closed • Counted ${formatAmount(counted)} (${
        res.isBalanced ? 'ZERO VARIANCE' : `Variance: ${formatAmount(res.discrepancy)}`
      })`
    );
    setClosingNotes('');
    setTimeout(() => setBannerNotice(null), 5000);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20">
      {/* Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 sticky top-14 z-30">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Operations & Security</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">Shift Assignment & Terminal Binding</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                MANDATORY FLOAT GUARDRAIL
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Shift Assignment & Physical POS Terminal Binding
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Open floor shifts by selecting the cashier, declaring the starting cash drawer float, and binding their active physical POS terminal and designated Vault bank account for end-of-day reconciliation.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/settings/bank-accounts', 'bank_accounts')}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-[#E2E8F0] rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2"
            >
              <Landmark className="w-4 h-4 text-blue-600" />
              <span>Manage Bank Vault</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2"
            >
              <Terminal className="w-4 h-4 text-emerald-400" />
              <span>Open Cashier POS</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {bannerNotice && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{bannerNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-emerald-700 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (5 Cols): Open & Assign Shift Form */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#E2E8F0]">
              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Open & Bind Cashier Shift</h2>
                <p className="text-[11px] text-slate-500">
                  Links cashier drawer float to physical terminal & Vault bank account
                </p>
              </div>
            </div>

            <form onSubmit={handleOpenShift} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">1. Assign Floor Cashier</label>
                <select
                  value={selectedCashierId}
                  onChange={(e) => setSelectedCashierId(e.target.value)}
                  className="w-full text-xs font-bold border border-[#E2E8F0] rounded-lg px-3 py-2.5 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {cashiersList.map((staff) => (
                    <option key={staff.id} value={staff.id}>
                      {staff.name} ({staff.role.toUpperCase()} • {staff.shiftSchedule || 'Day Shift'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  2. Starting Cash Drawer Float (Mandatory)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                    ₦
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={startingFloatInput}
                    onChange={(e) => setStartingFloatInput(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-sm font-mono font-bold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  {[10000, 15000, 25000, 50000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStartingFloatInput(String(preset))}
                      className="px-2 py-1 text-[10px] font-mono font-bold rounded border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      ₦{preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  3. Active Physical POS Terminal (<code className="font-mono">terminal_identifier</code>)
                </label>
                <select
                  value={selectedTerminalLabel}
                  onChange={(e) => setSelectedTerminalLabel(e.target.value)}
                  className="w-full text-xs font-bold border border-[#E2E8F0] rounded-lg px-3 py-2.5 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PHYSICAL_POS_TERMINAL_LABELS.map((label) => (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Or type custom terminal label (e.g. Moniepoint Terminal #3)"
                  value={customTerminalInput}
                  onChange={(e) => setCustomTerminalInput(e.target.value)}
                  className="w-full mt-1.5 px-3 py-2 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  4. Designated Shift Bank Account (From The Vault)
                </label>
                <select
                  value={selectedBankAccountId}
                  onChange={(e) => setSelectedBankAccountId(e.target.value)}
                  className="w-full text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg px-3 py-2.5 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {registeredBankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bankName} • {acc.accountNumber} ({acc.accountName.slice(0, 24)})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Clock className="w-4 h-4" />
                <span>Assign & Open Active Shift Session</span>
              </button>
            </form>
          </div>

          {/* Right Column (7 Cols): Active Shift Status & End-of-Day Reconciliation */}
          <div className="lg:col-span-7 space-y-6">
            {/* Active Shift Card */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      activeShiftSession?.status === 'active'
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-slate-300'
                    }`}
                  />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Current Floor Shift & Terminal Binding
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Real-time drawer float & physical POS terminal ledger
                    </p>
                  </div>
                </div>
                {activeShiftSession?.status === 'active' ? (
                  <span className="px-2.5 py-1 rounded text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    SHIFT ACTIVE • {activeShiftSession.cashierName.toUpperCase()}
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded text-[10px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200">
                    NO ACTIVE SHIFT
                  </span>
                )}
              </div>

              {activeShiftSession ? (
                <div className="space-y-4">
                  {/* Bound Terminal & Bank Account Banner */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#0A0F1D] text-white border border-slate-800">
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                        Bound Physical POS Terminal
                      </span>
                      <div className="text-sm font-mono font-bold text-white">
                        {activeShiftSession.terminalIdentifier || 'Moniepoint Terminal #1'}
                      </div>
                      <span className="text-[11px] text-slate-400 block">
                        Cashier: <strong className="text-slate-200">{activeShiftSession.cashierName}</strong>
                      </span>
                    </div>

                    <div className="space-y-1 sm:border-l sm:border-slate-800 sm:pl-4">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-blue-400" />
                        Designated Shift Bank Account
                      </span>
                      <div className="text-sm font-mono font-bold text-emerald-400">
                        {activeShiftSession.assignedBankName || 'Moniepoint MFB'} •{' '}
                        {activeShiftSession.assignedBankAccountNumber || '8093829104'}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400 block truncate">
                        {activeShiftSession.assignedBankAccountName || 'EKO MEGA SUPERMARKET LTD'}
                      </span>
                    </div>
                  </div>

                  {/* Telemetry Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Starting Float
                      </span>
                      <span className="text-sm font-mono font-black text-slate-900 tabular-nums">
                        {formatAmount(activeShiftSession.startingFloat)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Cash Sales
                      </span>
                      <span className="text-sm font-mono font-black text-emerald-700 tabular-nums">
                        {formatAmount(activeShiftSession.totalCashSales)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        POS + Transfer Sales
                      </span>
                      <span className="text-sm font-mono font-black text-blue-700 tabular-nums">
                        {formatAmount(
                          activeShiftSession.totalPosSales + activeShiftSession.totalTransferSales
                        )}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                        Expected Drawer Cash
                      </span>
                      <span className="text-sm font-mono font-black text-emerald-900 tabular-nums">
                        {formatAmount(activeShiftSession.expectedCash ?? 0)}
                      </span>
                    </div>
                  </div>

                  {/* End-of-Day Reconciliation Form */}
                  <form
                    onSubmit={handleCloseActiveShift}
                    className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Banknote className="w-4 h-4 text-slate-600" />
                        End-of-Day Physical Cash Count Reconciliation
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Expected: {formatAmount(activeShiftSession.expectedCash ?? 0)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                          Physical Cash Counted in Drawer (₦)
                        </label>
                        <input
                          type="number"
                          value={closingCashInput}
                          onChange={(e) => setClosingCashInput(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                          Handover / Audit Note
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Verified Moniepoint batch slip #091"
                          value={closingNotes}
                          onChange={(e) => setClosingNotes(e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-[#E2E8F0] rounded-lg bg-white"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Close Shift & Reconcile Drawer</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="p-6 text-center bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0] space-y-2">
                  <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto" />
                  <p className="text-xs font-bold text-slate-800">
                    No active shift session is currently open.
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Use the form on the left to assign a cashier, declare starting float, and bind a physical POS terminal.
                  </p>
                </div>
              )}
            </div>

            {/* Historical Shift Sessions Log */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h3 className="text-sm font-bold text-slate-900">Shift Assignment & Reconciliation Ledger</h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {shiftSessions.length} Shift Records
                </span>
              </div>

              <div className="space-y-2.5">
                {shiftSessions.map((sess) => {
                  const variance = sess.cashDiscrepancy || 0;
                  return (
                    <div
                      key={sess.id}
                      className="p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{sess.cashierName}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-700 font-bold">
                            {sess.terminalIdentifier || sess.counterName}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                              sess.status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {sess.status}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-600">
                          Bank Vault: <strong>{sess.assignedBankName || 'Moniepoint MFB'}</strong> (
                          {sess.assignedBankAccountNumber || '8093829104'})
                        </div>
                      </div>

                      <div className="text-right font-mono space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 tabular-nums">
                          Float: {formatAmount(sess.startingFloat)} • Expected:{' '}
                          {formatAmount(sess.expectedCash ?? 0)}
                        </div>
                        {sess.status === 'closed' && (
                          <div
                            className={`text-[11px] font-bold ${
                              variance === 0
                                ? 'text-emerald-600'
                                : variance < 0
                                  ? 'text-rose-600'
                                  : 'text-amber-600'
                            }`}
                          >
                            Counted: {formatAmount(sess.actualCashCounted ?? sess.expectedCash ?? 0)} (
                            {variance === 0
                              ? 'Balanced'
                              : `${variance > 0 ? '+' : ''}${formatAmount(variance)}`}
                            )
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
