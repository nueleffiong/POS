import React, { useMemo, useState } from 'react';
import {
  Building2,
  CreditCard,
  Plus,
  Edit2,
  CheckCircle2,
  Star,
  Power,
  X,
  Upload,
  Receipt,
  UserCheck,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import { BankAccount, POSTerminal, POSTerminalProvider } from '../types/paysync';

const POS_TERMINAL_PROVIDERS: POSTerminalProvider[] = [
  'Moniepoint',
  'OPay',
  'PalmPay',
  'Traditional Bank POS',
  'Stripe Terminal',
  'Other',
];

export const BankAccountsAndTerminalsSection: React.FC<{
  onBanner?: (message: string) => void;
}> = ({ onBanner }) => {
  const {
    branches,
    activeBranchId,
    activeCurrencyCode,
    bankAccounts,
    posTerminals,
    staffMembers,
    addBankAccount,
    updateBankAccount,
    setDefaultTransferBankAccount,
    toggleBankAccountActive,
    addPosTerminal,
    updatePosTerminal,
    togglePosTerminalActive,
  } = usePaySync();

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');

  // Bank Account Modal state
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBankAccount, setEditingBankAccount] = useState<BankAccount | null>(null);
  const [bankForm, setBankForm] = useState({
    label: '',
    bankName: '',
    accountNumber: '',
    accountName: '',
    branchId: activeBranchId,
    currencyCode: activeCurrencyCode,
    isDefaultForTransfers: false,
  });
  const [bankFormError, setBankFormError] = useState<string | null>(null);

  // POS Terminal Modal state
  const [terminalModalOpen, setTerminalModalOpen] = useState(false);
  const [editingTerminal, setEditingTerminal] = useState<POSTerminal | null>(null);
  const [terminalForm, setTerminalForm] = useState({
    label: '',
    provider: 'Moniepoint' as POSTerminalProvider,
    terminalId: '',
    branchId: activeBranchId,
    settlementBankAccountId: '',
    defaultCashierId: '',
  });
  const [terminalFormError, setTerminalFormError] = useState<string | null>(null);

  const visibleBankAccounts = useMemo(
    () =>
      selectedBranchFilter === 'all'
        ? bankAccounts
        : bankAccounts.filter((b) => b.branchId === selectedBranchFilter),
    [bankAccounts, selectedBranchFilter]
  );

  const visiblePosTerminals = useMemo(
    () =>
      selectedBranchFilter === 'all'
        ? posTerminals
        : posTerminals.filter((t) => t.branchId === selectedBranchFilter),
    [posTerminals, selectedBranchFilter]
  );

  const branchNameFor = (branchId: string) =>
    branches.find((b) => b.id === branchId)?.name || 'Main Branch';

  const bankAccountsForTerminalBranch = useMemo(
    () =>
      bankAccounts.filter(
        (b) => b.active && (b.branchId === terminalForm.branchId || bankAccounts.length === 1)
      ),
    [bankAccounts, terminalForm.branchId]
  );

  const assignableStaffForTerminalBranch = useMemo(
    () =>
      staffMembers.filter(
        (s) =>
          s.status !== 'suspended' &&
          (s.role === 'cashier' || s.role === 'supervisor' || s.role === 'manager') &&
          (s.branchId === terminalForm.branchId || branches.length <= 1)
      ),
    [staffMembers, terminalForm.branchId, branches.length]
  );

  const openAddBankModal = () => {
    setEditingBankAccount(null);
    const branchId = selectedBranchFilter !== 'all' ? selectedBranchFilter : activeBranchId;
    const branchHasAny = bankAccounts.some((b) => b.branchId === branchId && b.active);
    setBankForm({
      label: '',
      bankName: '',
      accountNumber: '',
      accountName: '',
      branchId,
      currencyCode: activeCurrencyCode,
      isDefaultForTransfers: !branchHasAny,
    });
    setBankFormError(null);
    setBankModalOpen(true);
  };

  const openEditBankModal = (acct: BankAccount) => {
    setEditingBankAccount(acct);
    setBankForm({
      label: acct.label,
      bankName: acct.bankName,
      accountNumber: acct.accountNumber,
      accountName: acct.accountName,
      branchId: acct.branchId,
      currencyCode: acct.currencyCode,
      isDefaultForTransfers: acct.isDefaultForTransfers,
    });
    setBankFormError(null);
    setBankModalOpen(true);
  };

  const handleSaveBankAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankForm.label.trim() || !bankForm.bankName.trim() || !bankForm.accountNumber.trim() || !bankForm.accountName.trim()) {
      setBankFormError('Please fill in the label, bank name, account number, and account name.');
      return;
    }
    if (editingBankAccount) {
      updateBankAccount(editingBankAccount.id, {
        label: bankForm.label.trim(),
        bankName: bankForm.bankName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        accountName: bankForm.accountName.trim(),
        branchId: bankForm.branchId,
        currencyCode: bankForm.currencyCode.trim() || activeCurrencyCode,
        isDefaultForTransfers: bankForm.isDefaultForTransfers,
      });
      onBanner?.(`Updated bank account "${bankForm.label.trim()}".`);
    } else {
      addBankAccount({
        label: bankForm.label.trim(),
        bankName: bankForm.bankName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        accountName: bankForm.accountName.trim(),
        branchId: bankForm.branchId,
        currencyCode: bankForm.currencyCode.trim() || activeCurrencyCode,
        isDefaultForTransfers: bankForm.isDefaultForTransfers,
        active: true,
      });
      onBanner?.(`Added bank account "${bankForm.label.trim()}" for transfers.`);
    }
    setBankModalOpen(false);
  };

  const openAddTerminalModal = () => {
    setEditingTerminal(null);
    const branchId = selectedBranchFilter !== 'all' ? selectedBranchFilter : activeBranchId;
    const defaultAcct =
      bankAccounts.find((b) => b.branchId === branchId && b.isDefaultForTransfers && b.active) ||
      bankAccounts.find((b) => b.branchId === branchId && b.active) ||
      bankAccounts.find((b) => b.active);
    setTerminalForm({
      label: '',
      provider: 'Moniepoint',
      terminalId: '',
      branchId,
      settlementBankAccountId: defaultAcct?.id || '',
      defaultCashierId: '',
    });
    setTerminalFormError(null);
    setTerminalModalOpen(true);
  };

  const openEditTerminalModal = (terminal: POSTerminal) => {
    setEditingTerminal(terminal);
    setTerminalForm({
      label: terminal.label,
      provider: terminal.provider,
      terminalId: terminal.terminalId,
      branchId: terminal.branchId,
      settlementBankAccountId: terminal.settlementBankAccountId,
      defaultCashierId: terminal.defaultCashierId || '',
    });
    setTerminalFormError(null);
    setTerminalModalOpen(true);
  };

  const handleSaveTerminal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalForm.label.trim() || !terminalForm.terminalId.trim()) {
      setTerminalFormError('Please enter both a machine name and a Terminal ID.');
      return;
    }
    if (!terminalForm.settlementBankAccountId) {
      setTerminalFormError('Please select the bank account where this POS machine settles funds.');
      return;
    }
    if (editingTerminal) {
      updatePosTerminal(editingTerminal.id, {
        label: terminalForm.label.trim(),
        provider: terminalForm.provider,
        terminalId: terminalForm.terminalId.trim().toUpperCase(),
        branchId: terminalForm.branchId,
        settlementBankAccountId: terminalForm.settlementBankAccountId,
        defaultCashierId: terminalForm.defaultCashierId || undefined,
      });
      onBanner?.(`Updated POS machine "${terminalForm.label.trim()}".`);
    } else {
      addPosTerminal({
        label: terminalForm.label.trim(),
        provider: terminalForm.provider,
        terminalId: terminalForm.terminalId.trim().toUpperCase(),
        branchId: terminalForm.branchId,
        settlementBankAccountId: terminalForm.settlementBankAccountId,
        defaultCashierId: terminalForm.defaultCashierId || undefined,
        active: true,
      });
      onBanner?.(`Added POS machine "${terminalForm.label.trim()}" (ID: ${terminalForm.terminalId.trim().toUpperCase()}).`);
    }
    setTerminalModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Branch Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-500">
            Configure the bank accounts cashiers receive transfers into and link every physical POS card machine to its settlement account and default cashier.
          </p>
        </div>
        {branches.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="bank-terminal-branch-filter" className="text-xs font-medium text-zinc-500">
              Branch:
            </label>
            <select
              id="bank-terminal-branch-filter"
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB]"
            >
              <option value="all">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* SECTION A — BANK ACCOUNTS FOR TRANSFERS */}
      <section
        data-testid="bank-accounts-section"
        className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center text-[#09090B]">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B] tracking-tight">
                Bank Accounts for Transfers
              </h2>
              <p className="text-xs text-zinc-500">
                Shown to cashiers at checkout and tracked automatically in Bank Reconciliation.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="add-bank-account-btn"
            onClick={openAddBankModal}
            className="px-3.5 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bank Account</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {visibleBankAccounts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#09090B]">No bank accounts configured yet</p>
              <p className="text-xs text-zinc-500">
                Add your store transfer bank account so cashiers know exactly where customers should pay.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Label</th>
                  <th className="py-3 px-4">Bank Name</th>
                  <th className="py-3 px-4">Account Number</th>
                  <th className="py-3 px-4">Account Name</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {visibleBankAccounts.map((acct) => (
                  <tr
                    key={acct.id}
                    className={`hover:bg-[#F7F7F5]/60 transition ${!acct.active ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#09090B] flex items-center gap-2">
                        <span>{acct.label}</span>
                        {acct.isDefaultForTransfers && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB] text-[10px] font-semibold">
                            Default
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-700 font-medium">{acct.bankName}</td>
                    <td className="py-3.5 px-4 font-mono text-[#09090B] font-semibold" dir="ltr">
                      {acct.accountNumber}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-600">{acct.accountName}</td>
                    <td className="py-3.5 px-4 text-zinc-600">{branchNameFor(acct.branchId)}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          acct.active
                            ? 'bg-[#10B981]/10 text-[#059669]'
                            : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            acct.active ? 'bg-[#10B981]' : 'bg-zinc-400'
                          }`}
                        />
                        {acct.active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {!acct.isDefaultForTransfers && acct.active && (
                          <button
                            type="button"
                            onClick={() => {
                              setDefaultTransferBankAccount(acct.id);
                              onBanner?.(`Set "${acct.label}" as the default transfer account.`);
                            }}
                            className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Star className="w-3 h-3 text-[#2563EB] shrink-0" />
                            <span>Set Default</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBankModal(acct)}
                          className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3 shrink-0" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleBankAccountActive(acct.id);
                            onBanner?.(
                              acct.active
                                ? `Disabled bank account "${acct.label}".`
                                : `Re-enabled bank account "${acct.label}".`
                            );
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                            acct.active
                              ? 'border-[#E4E4E7] bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-600 hover:text-[#E11D48]'
                              : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#059669]'
                          }`}
                        >
                          <Power className="w-3 h-3 shrink-0" />
                          <span>{acct.active ? 'Disable' : 'Enable'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* SECTION B — PHYSICAL BANK POS MACHINES */}
      <section
        data-testid="pos-terminals-section"
        className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center text-[#09090B]">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B] tracking-tight">
                Physical Bank POS Machines
              </h2>
              <p className="text-xs text-zinc-500">
                Link Moniepoint, OPay, PalmPay, or traditional card terminals to their settlement bank account and default cashier.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="add-pos-terminal-btn"
            onClick={openAddTerminalModal}
            className="px-3.5 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add POS Machine</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {visiblePosTerminals.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#09090B]">No physical POS machines added yet</p>
              <p className="text-xs text-zinc-500">
                Add your store card terminals so every card sale and cashier shift reconciles cleanly by Terminal ID.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Machine Name</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Terminal ID</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Settles Into Bank Account</th>
                  <th className="py-3 px-4">Assigned Cashier</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {visiblePosTerminals.map((term) => {
                  const settlementBank = bankAccounts.find((b) => b.id === term.settlementBankAccountId);
                  const assignedCashier = staffMembers.find((s) => s.id === term.defaultCashierId);
                  return (
                    <tr
                      key={term.id}
                      className={`hover:bg-[#F7F7F5]/60 transition ${!term.active ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3.5 px-4 font-semibold text-[#09090B]">{term.label}</td>
                      <td className="py-3.5 px-4 text-zinc-700">{term.provider}</td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#09090B]" dir="ltr">
                        {term.terminalId}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-600">{branchNameFor(term.branchId)}</td>
                      <td className="py-3.5 px-4">
                        {settlementBank ? (
                          <div>
                            <div className="font-medium text-[#09090B]">{settlementBank.label}</div>
                            <div className="text-[11px] text-zinc-500 font-mono" dir="ltr">
                              {settlementBank.bankName} ···{settlementBank.accountNumber.slice(-4)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-400">Not linked</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {assignedCashier ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-medium">
                            <UserCheck className="w-3 h-3 text-[#2563EB]" />
                            <span>{assignedCashier.name}</span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">Unassigned (Any cashier)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            term.active
                              ? 'bg-[#10B981]/10 text-[#059669]'
                              : 'bg-zinc-100 text-zinc-500'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              term.active ? 'bg-[#10B981]' : 'bg-zinc-400'
                            }`}
                          />
                          {term.active ? 'Active' : 'Disabled'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditTerminalModal(term)}
                            className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              togglePosTerminalActive(term.id);
                              onBanner?.(
                                term.active
                                  ? `Disabled POS machine "${term.label}".`
                                  : `Re-enabled POS machine "${term.label}".`
                              );
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              term.active
                                ? 'border-[#E4E4E7] bg-white hover:bg-rose-50 hover:border-rose-200 text-zinc-600 hover:text-[#E11D48]'
                                : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#059669]'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>{term.active ? 'Disable' : 'Enable'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* ADD / EDIT BANK ACCOUNT MODAL */}
      {bankModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingBankAccount ? 'Edit Bank Account' : 'Add Bank Account'}
          data-testid="bank-account-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBankModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#09090B]">
                  {editingBankAccount ? 'Edit Bank Account' : 'Add Bank Account for Transfers'}
                </h3>
                <p className="text-xs text-zinc-500">
                  Cashiers will see this account number when taking bank transfers.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setBankModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBankAccount} className="p-5 space-y-4">
              {bankFormError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{bankFormError}</span>
                </div>
              )}

              <div>
                <label htmlFor="bank-label-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Account Label *
                </label>
                <input
                  id="bank-label-input"
                  type="text"
                  value={bankForm.label}
                  onChange={(e) => setBankForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder="e.g. Main Counter Moniepoint"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bank-name-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Bank Name *
                  </label>
                  <input
                    id="bank-name-input"
                    type="text"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="e.g. Moniepoint MFB"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-acct-num-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Account Number *
                  </label>
                  <input
                    id="bank-acct-num-input"
                    type="text"
                    dir="ltr"
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder="e.g. 8093829104"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm font-mono text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bank-acct-name-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Account Name *
                </label>
                <input
                  id="bank-acct-name-input"
                  type="text"
                  value={bankForm.accountName}
                  onChange={(e) => setBankForm((p) => ({ ...p, accountName: e.target.value }))}
                  placeholder="e.g. Mbite Supermart Ltd"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bank-branch-select" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Branch
                  </label>
                  <select
                    id="bank-branch-select"
                    value={bankForm.branchId}
                    onChange={(e) => setBankForm((p) => ({ ...p, branchId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bank-currency-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Currency
                  </label>
                  <input
                    id="bank-currency-input"
                    type="text"
                    value={bankForm.currencyCode}
                    onChange={(e) => setBankForm((p) => ({ ...p, currencyCode: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm font-mono text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankForm.isDefaultForTransfers}
                  onChange={(e) => setBankForm((p) => ({ ...p, isDefaultForTransfers: e.target.checked }))}
                  className="w-4 h-4 rounded accent-[#09090B]"
                />
                <span className="text-xs font-medium text-[#09090B]">
                  Set as default transfer bank account for this branch
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-bank-account-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {editingBankAccount ? 'Save Changes' : 'Add Bank Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT PHYSICAL POS MACHINE MODAL */}
      {terminalModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingTerminal ? 'Edit POS Machine' : 'Add POS Machine'}
          data-testid="pos-terminal-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTerminalModalOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#09090B]">
                  {editingTerminal ? 'Edit Physical POS Machine' : 'Add Physical POS Machine'}
                </h3>
                <p className="text-xs text-zinc-500">
                  Link this card terminal to its settlement bank account and default cashier.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setTerminalModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTerminal} className="p-5 space-y-4">
              {terminalFormError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{terminalFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="terminal-label-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Machine Name *
                  </label>
                  <input
                    id="terminal-label-input"
                    type="text"
                    value={terminalForm.label}
                    onChange={(e) => setTerminalForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Moniepoint POS #1"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="terminal-provider-select" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Provider *
                  </label>
                  <select
                    id="terminal-provider-select"
                    value={terminalForm.provider}
                    onChange={(e) =>
                      setTerminalForm((p) => ({ ...p, provider: e.target.value as POSTerminalProvider }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  >
                    {POS_TERMINAL_PROVIDERS.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="terminal-id-input" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Terminal ID *
                  </label>
                  <input
                    id="terminal-id-input"
                    type="text"
                    dir="ltr"
                    value={terminalForm.terminalId}
                    onChange={(e) => setTerminalForm((p) => ({ ...p, terminalId: e.target.value }))}
                    placeholder="e.g. 2044MP01"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] text-sm font-mono text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="terminal-branch-select" className="block text-xs font-semibold text-zinc-700 mb-1">
                    Branch *
                  </label>
                  <select
                    id="terminal-branch-select"
                    value={terminalForm.branchId}
                    onChange={(e) => {
                      const nextBranch = e.target.value;
                      const branchBank =
                        bankAccounts.find((b) => b.branchId === nextBranch && b.isDefaultForTransfers && b.active) ||
                        bankAccounts.find((b) => b.branchId === nextBranch && b.active) ||
                        bankAccounts.find((b) => b.active);
                      setTerminalForm((p) => ({
                        ...p,
                        branchId: nextBranch,
                        settlementBankAccountId: branchBank?.id || p.settlementBankAccountId,
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="terminal-bank-select" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Settles Into Bank Account *
                </label>
                <select
                  id="terminal-bank-select"
                  value={terminalForm.settlementBankAccountId}
                  onChange={(e) =>
                    setTerminalForm((p) => ({ ...p, settlementBankAccountId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Select settlement bank account...</option>
                  {(bankAccountsForTerminalBranch.length > 0 ? bankAccountsForTerminalBranch : bankAccounts).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label} — {b.bankName} ({b.accountNumber})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="terminal-cashier-select" className="block text-xs font-semibold text-zinc-700 mb-1">
                  Assigned Default Cashier (Optional)
                </label>
                <select
                  id="terminal-cashier-select"
                  value={terminalForm.defaultCashierId}
                  onChange={(e) =>
                    setTerminalForm((p) => ({ ...p, defaultCashierId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-sm text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Unassigned (Any cashier on shift)</option>
                  {assignableStaffForTerminalBranch.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setTerminalModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-pos-terminal-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {editingTerminal ? 'Save Changes' : 'Add POS Machine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export const ReceiptBrandingPreferencesPanel: React.FC<{
  onBanner?: (message: string) => void;
}> = ({ onBanner }) => {
  const { activeBusiness, activeBranch, updateBusinessReceiptPreferences } = usePaySync();

  const [footerNote, setFooterNote] = useState(
    activeBusiness?.receiptFooterNote || 'Goods sold in good condition are eligible for return within 7 days with original receipt.'
  );
  const [showLogo, setShowLogo] = useState(activeBusiness?.showLogoOnReceipt !== false);
  const [promptCustomer, setPromptCustomer] = useState(Boolean(activeBusiness?.promptCustomerDetailsOnPos));
  const [logoPreview, setLogoPreview] = useState<string | undefined>(activeBusiness?.logoDataUrl);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (dataUrl) {
        setLogoPreview(dataUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessReceiptPreferences({
      logoDataUrl: logoPreview,
      receiptFooterNote: footerNote.trim(),
      showLogoOnReceipt: showLogo,
      promptCustomerDetailsOnPos: promptCustomer,
    });
    onBanner?.('Saved receipt branding and checkout preferences.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-[#E4E4E7]">
          <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center text-[#09090B]">
            <Receipt className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#09090B]">Receipt Branding &amp; Preferences</h2>
            <p className="text-xs text-zinc-500">
              Customize your store logo, return policy footer, and POS customer prompt rules.
            </p>
          </div>
        </div>

        {/* Store Logo Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-700">Store Logo on Printed &amp; PDF Receipts</label>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center overflow-hidden shrink-0">
              {logoPreview ? (
                <img src={logoPreview} alt="Store logo preview" className="w-full h-full object-contain p-1.5" />
              ) : (
                <span className="font-bold text-lg text-zinc-400">
                  {(activeBusiness?.name || 'M').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Logo</span>
                  <input type="file" accept="image/*" onChange={handleLogoFileChange} className="hidden" />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={() => setLogoPreview(undefined)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#E11D48] hover:bg-rose-50 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-zinc-500">PNG, JPG, or SVG. Recommended square or wide mark.</p>
            </div>
          </div>
        </div>

        {/* Return Policy / Footer Note */}
        <div className="space-y-1.5">
          <label htmlFor="receipt-footer-textarea" className="block text-xs font-semibold text-zinc-700">
            Return Policy &amp; Receipt Footer Note
          </label>
          <textarea
            id="receipt-footer-textarea"
            rows={3}
            value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)}
            placeholder="Thank you for shopping with us..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        {/* Toggles */}
        <div className="space-y-3 pt-2 border-t border-[#E4E4E7]">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#09090B]">Show Store Logo on Receipts</div>
              <div className="text-[11px] text-zinc-500">Include your brand logo at the top of thermal slips and A4 invoices</div>
            </div>
            <input
              type="checkbox"
              checked={showLogo}
              onChange={(e) => setShowLogo(e.target.checked)}
              className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer pt-2.5 border-t border-[#E4E4E7]">
            <div>
              <div className="text-xs font-semibold text-[#09090B]">Prompt for Customer Details on POS</div>
              <div className="text-[11px] text-zinc-500">Remind cashiers to attach customer phone or name before completing a sale</div>
            </div>
            <input
              type="checkbox"
              checked={promptCustomer}
              onChange={(e) => setPromptCustomer(e.target.checked)}
              className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
            />
          </label>
        </div>

        <div className="flex items-center justify-end pt-3 border-t border-[#E4E4E7]">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* Live Thermal Receipt Preview */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">80mm Receipt Preview</h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Live</span>
          </span>
        </div>

        <div className="mx-auto max-w-[300px] bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl p-5 font-mono text-[11px] text-[#09090B] space-y-3">
          <div className="text-center space-y-1.5 border-b border-dashed border-zinc-300 pb-3">
            {showLogo && logoPreview && (
              <img src={logoPreview} alt="Receipt logo" className="h-10 mx-auto object-contain" />
            )}
            <div className="font-bold text-xs uppercase">{activeBusiness?.name || 'Mbite Store'}</div>
            <div className="text-[10px] text-zinc-500">{activeBranch?.address || 'Main Store Location'}</div>
            <div className="text-[10px] text-zinc-500">OFFICIAL RECEIPT</div>
          </div>

          <div className="space-y-1 text-[10px] border-b border-dashed border-zinc-300 pb-2.5">
            <div className="flex justify-between">
              <span>Sample Item × 2</span>
              <span>4,500.00</span>
            </div>
            <div className="flex justify-between font-bold pt-1">
              <span>TOTAL PAID</span>
              <span>4,500.00</span>
            </div>
          </div>

          <div className="text-center text-[10px] text-zinc-600 leading-relaxed">
            {footerNote || 'Thank you for your patronage!'}
          </div>
        </div>
      </div>
    </div>
  );
};
