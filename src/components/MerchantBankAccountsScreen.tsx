import React, { useState, useEffect } from 'react';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ShieldCheck,
  ChevronRight,
  Sparkles,
  ArrowRight,
  Landmark,
  Check,
  Terminal,
  Power,
  Clock,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  NIGERIAN_BANKS,
  resolveNubanAccountName,
  maskNuban,
} from '../utils/bankAccountLogic';

export const MerchantBankAccountsScreen: React.FC = () => {
  const {
    currentBranch,
    branches,
    currentTenant,
    registeredBankAccounts,
    saveRegisteredBankAccount,
    toggleRegisteredBankAccountActive,
    deleteRegisteredBankAccount,
    activeShiftSession,
    shiftSessions,
    navigateTo,
  } = usePaySync();

  const [selectedBank, setSelectedBank] = useState<string>(NIGERIAN_BANKS[0].name);
  const [accountNumber, setAccountNumber] = useState<string>('');
  const [customAccountName, setCustomAccountName] = useState<string>('');
  const [targetBranchId, setTargetBranchId] = useState<string>(currentBranch?.id || 'ikeja');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [isResolving, setIsResolving] = useState<boolean>(false);
  const [resolvedAccount, setResolvedAccount] = useState<{
    verified: boolean;
    accountName: string;
    confidence: number;
  } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessToast, setSaveSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    if (currentBranch?.id) {
      setTargetBranchId(currentBranch.id);
    }
  }, [currentBranch]);

  useEffect(() => {
    const cleanNumber = accountNumber.replace(/\D/g, '');
    if (cleanNumber.length === 10) {
      setIsResolving(true);
      const timer = setTimeout(() => {
        const resolved = resolveNubanAccountName(
          selectedBank,
          cleanNumber,
          currentTenant?.businessName || 'EKO MEGA SUPERMARKET LTD'
        );
        setResolvedAccount(resolved);
        if (resolved.verified && !customAccountName) {
          setCustomAccountName(resolved.accountName);
        }
        setIsResolving(false);
      }, 280);
      return () => clearTimeout(timer);
    } else {
      setResolvedAccount(null);
      setIsResolving(false);
    }
  }, [accountNumber, selectedBank, currentTenant]);

  const handleSaveVaultAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNumber = accountNumber.replace(/\D/g, '');
    if (cleanNumber.length !== 10) return;

    const finalAccountName =
      customAccountName.trim() ||
      resolvedAccount?.accountName ||
      `${currentTenant?.businessName || 'EKO MEGA SUPERMARKET LTD'} - POS SETTLEMENT`;

    setIsSaving(true);
    try {
      await saveRegisteredBankAccount({
        branchId: targetBranchId,
        bankName: selectedBank,
        accountNumber: cleanNumber,
        accountName: finalAccountName.toUpperCase(),
        isActive,
      });

      setSaveSuccessToast(
        `Registered ${selectedBank} (${cleanNumber}) into The Vault for shift terminal assignment.`
      );
      setTimeout(() => setSaveSuccessToast(null), 4000);

      setAccountNumber('');
      setCustomAccountName('');
      setResolvedAccount(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 pb-28">
      {/* Top Structural Header */}
      <div className="relative bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Settings & Treasury</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">The Vault • Bank Account Registry</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                ZERO API KEYS • PHYSICAL TERMINAL VAULT
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Bank Account Registry (The Vault)
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Register and manage your existing commercial bank accounts used across your physical POS terminals (Moniepoint, OPay, Squad, GTBank). Assign these accounts directly to cashier shifts for end-of-day reconciliation.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/shifts', 'shifts_hub')}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition cursor-pointer"
            >
              <Clock className="w-4 h-4 text-emerald-400" />
              <span>Assign Shift & Terminal</span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {saveSuccessToast && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-semibold">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessToast}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveSuccessToast(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer font-bold"
            >
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (5 Cols): Register Bank Account in The Vault */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5">
            <div className="flex items-center gap-2.5 pb-4 border-b border-[#E2E8F0]">
              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Add Business Bank Account to Vault</h2>
                <p className="text-[11px] text-slate-500">
                  Table: <code className="font-mono text-slate-700">registered_bank_accounts</code>
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveVaultAccount} className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Operating Branch</label>
                <select
                  value={targetBranchId}
                  onChange={(e) => setTargetBranchId(e.target.value)}
                  className="w-full text-xs font-semibold border border-[#E2E8F0] rounded-lg px-3 py-2 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Bank / POS Settlement Institution</label>
                <select
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="w-full text-xs font-semibold border border-[#E2E8F0] rounded-lg px-3 py-2 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {NIGERIAN_BANKS.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name} {b.popular ? '★' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">10-Digit Account Number (NUBAN)</label>
                  <span className="text-[10px] font-mono text-slate-400">
                    {accountNumber.length}/10 digits
                  </span>
                </div>
                <div className="relative">
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="e.g. 8093829104"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                    className="w-full pl-3 pr-9 py-2 text-sm font-mono font-bold tracking-widest border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {isResolving && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                  {!isResolving && resolvedAccount?.verified && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Registered Account Name</label>
                <input
                  type="text"
                  placeholder="e.g. EKO MEGA SUPERMARKET LTD - SHIFT 1"
                  value={customAccountName}
                  onChange={(e) => setCustomAccountName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {accountNumber.length === 10 && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    resolvedAccount?.verified
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {isResolving ? (
                    <div className="flex items-center gap-2 text-slate-500 font-medium">
                      <Sparkles className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
                      <span>Resolving corporate account title...</span>
                    </div>
                  ) : resolvedAccount?.verified ? (
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between text-[10px] font-bold text-emerald-700 uppercase">
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          Verified Corporate Account
                        </span>
                        <span className="font-mono">{resolvedAccount.confidence}% Match</span>
                      </div>
                      <div className="font-mono font-bold text-xs text-emerald-900">
                        {customAccountName || resolvedAccount.accountName}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-amber-800 font-medium">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Enter account name manually above to register in The Vault.</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0]">
                <div>
                  <span className="text-xs font-bold text-slate-800">Active for Shift Assignment</span>
                  <p className="text-[10px] text-slate-500">
                    Allows managers to bind this account to active cashier POS shifts
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </div>

              <button
                type="submit"
                disabled={accountNumber.length !== 10 || isSaving}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Registering in Vault...' : 'Register Account in The Vault'}</span>
              </button>
            </form>
          </div>

          {/* Right Column (7 Cols): Registered Bank Accounts Vault Table */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Registered Vault Accounts</h2>
                  <p className="text-[11px] text-slate-500">
                    Designated bank accounts linked to physical POS terminals & floor shifts
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-slate-700 bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded">
                    {registeredBankAccounts.filter((a) => a.isActive).length} ACTIVE / {registeredBankAccounts.length} TOTAL
                  </span>
                </div>
              </div>

              {registeredBankAccounts.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2 border border-dashed border-[#E2E8F0] rounded-xl">
                  <Building2 className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="font-semibold text-slate-700 text-xs">No bank accounts in The Vault yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {registeredBankAccounts.map((acc) => {
                    const isUsedInActiveShift =
                      activeShiftSession?.status === 'active' &&
                      (activeShiftSession.assignedBankAccountId === acc.id ||
                        activeShiftSession.assignedBankAccountNumber === acc.accountNumber);

                    const historicalShiftsCount = shiftSessions.filter(
                      (s) =>
                        s.assignedBankAccountId === acc.id ||
                        s.assignedBankAccountNumber === acc.accountNumber
                    ).length;

                    return (
                      <div
                        key={acc.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isUsedInActiveShift
                            ? 'bg-emerald-50/30 border-emerald-300'
                            : acc.isActive
                              ? 'bg-white border-[#E2E8F0]'
                              : 'bg-slate-50 border-[#E2E8F0] opacity-75'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center flex-wrap gap-2">
                              <span className="font-black text-slate-900 text-sm tracking-tight">
                                {acc.bankName}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                                  acc.isActive
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-200 text-slate-600'
                                }`}
                              >
                                {acc.isActive ? 'ACTIVE IN VAULT' : 'PAUSED'}
                              </span>
                              {isUsedInActiveShift && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  <Terminal className="w-3 h-3" />
                                  BOUND TO: {activeShiftSession?.terminalIdentifier || 'Moniepoint Terminal #1'}
                                </span>
                              )}
                            </div>

                            <div className="font-mono text-xs font-bold text-slate-900 flex items-center gap-2 pt-0.5">
                              <span className="bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded">
                                {acc.accountNumber}
                              </span>
                              <span className="text-slate-400">•</span>
                              <span className="text-slate-500 font-normal">
                                {maskNuban(acc.accountNumber)}
                              </span>
                            </div>

                            <div className="text-xs font-bold text-slate-700 pt-0.5">
                              {acc.accountName}
                            </div>

                            <div className="text-[11px] text-slate-500 flex items-center flex-wrap gap-3 pt-1">
                              <span>
                                Branch: <strong className="text-slate-700">{acc.branchName || 'Ikeja Supermarket (Main)'}</strong>
                              </span>
                              <span>•</span>
                              <span className="font-mono">
                                Shifts Linked: <strong>{historicalShiftsCount + (isUsedInActiveShift ? 1 : 0)}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E2E8F0]">
                            <button
                              type="button"
                              onClick={() => toggleRegisteredBankAccountActive(acc.id, !acc.isActive)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 text-[11px] font-bold text-slate-700 flex items-center gap-1.5 transition cursor-pointer"
                            >
                              <Power className="w-3.5 h-3.5 text-slate-500" />
                              <span>{acc.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteRegisteredBankAccount(acc.id)}
                              className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 transition cursor-pointer"
                              title="Remove account from Vault"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Operational Protocol Note */}
            <div className="bg-[#0A0F1D] text-white rounded-xl p-5 border border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Physical POS Terminal & Shift Account Binding Architecture</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Merchants operate their existing physical POS terminals (Moniepoint, OPay, Squad, Zenith, GTBank) without complex developer API keys or virtual account webhooks. When a manager opens a shift, they bind the cashier to a specific physical terminal and a designated bank account from The Vault for crystal-clear payment routing and end-of-day drawer reconciliation.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
