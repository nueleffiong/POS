import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Printer,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  BankAccount,
  POSTerminal,
  POSTerminalProvider,
  PaymentRailFeeKey,
  ProcessingFeeMode,
  ProcessingFeeRule,
} from '../types/paysync';
import { getReceiptPrintPageCssRule, triggerIsolatedDomPrint } from '../utils/printIsolation';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  calculateFeeFromRule,
  DEFAULT_PAYMENT_RAIL_FEE_RULES,
  formatFeeRuleSummary,
  PAYMENT_RAIL_LABELS,
} from '../utils/bookkeepingFeesLogic';

const POS_TERMINAL_PROVIDERS: POSTerminalProvider[] = [
  'Moniepoint',
  'OPay',
  'PalmPay',
  'Traditional Bank POS',
  'Stripe Terminal',
  'Other',
];

const PAYMENT_RAIL_KEYS: PaymentRailFeeKey[] = [
  'card_pos',
  'bank_transfer',
  'cash',
  'stablecoin_usd',
];

const FEE_MODE_OPTIONS: { value: ProcessingFeeMode; label: string }[] = [
  { value: 'none', label: 'None (0%)' },
  { value: 'percentage', label: 'Percentage (%)' },
  { value: 'flat', label: 'Flat Amount' },
  { value: 'percentage_plus_flat', label: 'Percentage + Flat' },
];

const ProcessingFeeRuleEditor: React.FC<{
  value: ProcessingFeeRule;
  onChange: (next: ProcessingFeeRule) => void;
  formatAmount: (amount: number) => string;
  currencySymbol: string;
  defaultSampleAmount: number;
  allowInherit?: boolean;
  isCustomEnabled?: boolean;
  onToggleCustom?: (enabled: boolean) => void;
  inheritedLabel?: string;
  inheritedRule?: ProcessingFeeRule;
  testIdPrefix?: string;
}> = ({
  value,
  onChange,
  formatAmount,
  currencySymbol,
  defaultSampleAmount,
  allowInherit = false,
  isCustomEnabled = true,
  onToggleCustom,
  inheritedLabel = 'Payment Method Default',
  inheritedRule,
  testIdPrefix = 'fee-rule',
}) => {
  const [sampleAmount, setSampleAmount] = useState<number>(defaultSampleAmount);

  useEffect(() => {
    setSampleAmount(defaultSampleAmount);
  }, [defaultSampleAmount]);

  const activePreviewRule = !allowInherit || isCustomEnabled ? value : inheritedRule || value;
  const previewFee = calculateFeeFromRule(activePreviewRule, sampleAmount);
  const netSettlement = Math.max(0, sampleAmount - previewFee);
  const effectivePct = sampleAmount > 0 ? ((previewFee / sampleAmount) * 100).toFixed(2) : '0.00';

  const showPercentage = value.mode === 'percentage' || value.mode === 'percentage_plus_flat';
  const showFlat = value.mode === 'flat' || value.mode === 'percentage_plus_flat';

  return (
    <div
      data-testid={`${testIdPrefix}-editor`}
      className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#2563EB]" />
          <span className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
            Processing Fee Rule
          </span>
        </div>
        {allowInherit && onToggleCustom && (
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              data-testid={`${testIdPrefix}-custom-toggle`}
              checked={isCustomEnabled}
              onChange={(e) => onToggleCustom(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
            />
            <span>Custom rule</span>
          </label>
        )}
      </div>

      {allowInherit && !isCustomEnabled ? (
        <div className="text-[11px] text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#111113] px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A]">
          <span>
            Inheriting <strong className="text-[#09090B] dark:text-[#FAFAFA]">{inheritedLabel}</strong>
          </span>
          <span className="font-mono font-semibold text-[#2563EB]">
            {formatFeeRuleSummary(inheritedRule, formatAmount)}
          </span>
        </div>
      ) : (
        <>
          {/* Mode Selector */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {FEE_MODE_OPTIONS.map((opt) => {
              const selected = value.mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`${testIdPrefix}-mode-${opt.value}`}
                  onClick={() =>
                    onChange({
                      ...value,
                      mode: opt.value,
                    })
                  }
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer text-center ${
                    selected
                      ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#09090B] dark:border-[#FAFAFA]'
                      : 'bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Numeric Inputs */}
          {value.mode !== 'none' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {showPercentage && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    Percentage Rate (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    dir="ltr"
                    data-testid={`${testIdPrefix}-pct-input`}
                    value={value.percentageRate ?? 0}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        percentageRate: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}

              {showFlat && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    Flat Fee ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    data-testid={`${testIdPrefix}-flat-input`}
                    value={value.flatFeeAmount ?? 0}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        flatFeeAmount: Math.max(0, parseFloat(e.target.value) || 0),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}

              {showPercentage && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                    Fee Cap ({currencySymbol}, opt.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    dir="ltr"
                    placeholder="No cap"
                    data-testid={`${testIdPrefix}-cap-input`}
                    value={value.feeCap ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      onChange({
                        ...value,
                        feeCap: raw === '' ? null : Math.max(0, parseFloat(raw) || 0),
                      });
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] text-xs font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Live Sample Calculator Preview */}
      <div
        data-testid={`${testIdPrefix}-preview`}
        className="p-2.5 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-2.5 text-[11px]"
      >
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500 dark:text-zinc-400 font-medium">Test on:</span>
          <div className="relative flex items-center">
            <span className="absolute left-2 font-mono text-zinc-400 pointer-events-none">
              {currencySymbol}
            </span>
            <input
              type="number"
              min="0"
              step="any"
              dir="ltr"
              aria-label="Sample transaction amount for fee preview"
              data-testid={`${testIdPrefix}-sample-input`}
              value={sampleAmount}
              onChange={(e) => setSampleAmount(Math.max(0, parseFloat(e.target.value) || 0))}
              className="w-28 pl-6 pr-2 py-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
          <div>
            <span className="text-zinc-500 dark:text-zinc-400">Fee: </span>
            <span
              dir="ltr"
              data-testid={`${testIdPrefix}-preview-fee`}
              className="font-bold text-[#2563EB]"
            >
              -{formatAmount(previewFee)}
            </span>
            <span className="text-zinc-400 ml-1">({effectivePct}%)</span>
          </div>
          <div>
            <span className="text-zinc-500 dark:text-zinc-400">Net: </span>
            <span dir="ltr" className="font-bold text-[#10B981]">
              {formatAmount(netSettlement)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const BankAccountsAndTerminalsSection: React.FC<{
  onBanner?: (message: string) => void;
}> = ({ onBanner }) => {
  const {
    branches,
    activeBranchId,
    activeCurrencyCode,
    activeBusiness,
    bankAccounts,
    posTerminals,
    staffMembers,
    formatAmount,
    addBankAccount,
    updateBankAccount,
    setDefaultTransferBankAccount,
    toggleBankAccountActive,
    addPosTerminal,
    updatePosTerminal,
    togglePosTerminalActive,
    updatePaymentRailFeeRule,
  } = usePaySync();

  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const defaultSampleAmount =
    activeCurrencyCode === 'NGN'
      ? 10000
      : activeCurrencyCode === 'KES'
      ? 5000
      : activeCurrencyCode === 'GHS'
      ? 500
      : 100;

  const effectiveRailRules = useMemo<Record<PaymentRailFeeKey, ProcessingFeeRule>>(
    () => ({
      card_pos: activeBusiness?.paymentRailFeeRules?.card_pos || DEFAULT_PAYMENT_RAIL_FEE_RULES.card_pos,
      bank_transfer:
        activeBusiness?.paymentRailFeeRules?.bank_transfer || DEFAULT_PAYMENT_RAIL_FEE_RULES.bank_transfer,
      cash: activeBusiness?.paymentRailFeeRules?.cash || DEFAULT_PAYMENT_RAIL_FEE_RULES.cash,
      stablecoin_usd:
        activeBusiness?.paymentRailFeeRules?.stablecoin_usd || DEFAULT_PAYMENT_RAIL_FEE_RULES.stablecoin_usd,
    }),
    [activeBusiness?.paymentRailFeeRules]
  );

  const [railRuleDrafts, setRailRuleDrafts] =
    useState<Record<PaymentRailFeeKey, ProcessingFeeRule>>(effectiveRailRules);

  useEffect(() => {
    setRailRuleDrafts(effectiveRailRules);
  }, [effectiveRailRules]);

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');

  // Bank Account Modal state
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBankAccount, setEditingBankAccount] = useState<BankAccount | null>(null);
  const [bankForm, setBankForm] = useState<{
    label: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    branchId: string;
    currencyCode: string;
    isDefaultForTransfers: boolean;
    useCustomFeeRule: boolean;
    feeRule: ProcessingFeeRule;
  }>({
    label: '',
    bankName: '',
    accountNumber: '',
    accountName: '',
    branchId: activeBranchId,
    currencyCode: activeCurrencyCode,
    isDefaultForTransfers: false,
    useCustomFeeRule: false,
    feeRule: { ...DEFAULT_PAYMENT_RAIL_FEE_RULES.bank_transfer },
  });
  const [bankFormError, setBankFormError] = useState<string | null>(null);

  // POS Terminal Modal state
  const [terminalModalOpen, setTerminalModalOpen] = useState(false);
  const [editingTerminal, setEditingTerminal] = useState<POSTerminal | null>(null);
  const [terminalForm, setTerminalForm] = useState<{
    label: string;
    provider: POSTerminalProvider;
    terminalId: string;
    branchId: string;
    settlementBankAccountId: string;
    defaultCashierId: string;
    useCustomFeeRule: boolean;
    feeRule: ProcessingFeeRule;
  }>({
    label: '',
    provider: 'Moniepoint',
    terminalId: '',
    branchId: activeBranchId,
    settlementBankAccountId: '',
    defaultCashierId: '',
    useCustomFeeRule: false,
    feeRule: { ...DEFAULT_PAYMENT_RAIL_FEE_RULES.card_pos },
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
      useCustomFeeRule: false,
      feeRule: { ...effectiveRailRules.bank_transfer },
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
      useCustomFeeRule: Boolean(acct.feeRule),
      feeRule: acct.feeRule ? { ...acct.feeRule } : { ...effectiveRailRules.bank_transfer },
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
    const feeRulePayload = bankForm.useCustomFeeRule ? bankForm.feeRule : undefined;

    if (editingBankAccount) {
      updateBankAccount(editingBankAccount.id, {
        label: bankForm.label.trim(),
        bankName: bankForm.bankName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        accountName: bankForm.accountName.trim(),
        branchId: bankForm.branchId,
        currencyCode: bankForm.currencyCode.trim() || activeCurrencyCode,
        isDefaultForTransfers: bankForm.isDefaultForTransfers,
        feeRule: feeRulePayload,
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
        feeRule: feeRulePayload,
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
      useCustomFeeRule: false,
      feeRule: { ...effectiveRailRules.card_pos },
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
      useCustomFeeRule: Boolean(terminal.feeRule),
      feeRule: terminal.feeRule ? { ...terminal.feeRule } : { ...effectiveRailRules.card_pos },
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
    const feeRulePayload = terminalForm.useCustomFeeRule ? terminalForm.feeRule : undefined;

    if (editingTerminal) {
      updatePosTerminal(editingTerminal.id, {
        label: terminalForm.label.trim(),
        provider: terminalForm.provider,
        terminalId: terminalForm.terminalId.trim().toUpperCase(),
        branchId: terminalForm.branchId,
        settlementBankAccountId: terminalForm.settlementBankAccountId,
        defaultCashierId: terminalForm.defaultCashierId || undefined,
        feeRule: feeRulePayload,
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
        feeRule: feeRulePayload,
        active: true,
      });
      onBanner?.(`Added POS machine "${terminalForm.label.trim()}" (ID: ${terminalForm.terminalId.trim().toUpperCase()}).`);
    }
    setTerminalModalOpen(false);
  };

  const isRuleDirty = (railKey: PaymentRailFeeKey) => {
    const saved = effectiveRailRules[railKey];
    const draft = railRuleDrafts[railKey];
    return (
      saved.mode !== draft.mode ||
      (saved.percentageRate || 0) !== (draft.percentageRate || 0) ||
      (saved.flatFeeAmount || 0) !== (draft.flatFeeAmount || 0) ||
      (saved.feeCap ?? null) !== (draft.feeCap ?? null)
    );
  };

  return (
    <div className="space-y-6">
      {/* Branch Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Configure bank transfer accounts, link physical POS machines, and set processing fee rules synced automatically to Bookkeeping.
          </p>
        </div>
        {branches.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="bank-terminal-branch-filter" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Branch:
            </label>
            <select
              id="bank-terminal-branch-filter"
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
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
        className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-[#09090B] dark:text-[#FAFAFA]">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] tracking-tight">
                Bank Accounts for Transfers
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Shown to cashiers at checkout and tracked automatically in Bank Reconciliation.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="add-bank-account-btn"
            onClick={openAddBankModal}
            className="px-3.5 py-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Bank Account</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {visibleBankAccounts.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">No bank accounts configured yet</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Add your store transfer bank account so cashiers know exactly where customers should pay.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Label</th>
                  <th className="py-3 px-4">Bank Name</th>
                  <th className="py-3 px-4">Account Number</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Processing Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {visibleBankAccounts.map((acct) => (
                  <tr
                    key={acct.id}
                    className={`hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/70 transition ${!acct.active ? 'opacity-60' : ''}`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-2">
                        <span>{acct.label}</span>
                        {acct.isDefaultForTransfers && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2563EB]/10 text-[#2563EB] text-[10px] font-semibold">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{acct.accountName}</div>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-700 dark:text-zinc-300 font-medium">{acct.bankName}</td>
                    <td className="py-3.5 px-4 font-mono text-[#09090B] dark:text-[#FAFAFA] font-semibold" dir="ltr">
                      {acct.accountNumber}
                    </td>
                    <td className="py-3.5 px-4 text-zinc-600 dark:text-zinc-400">{branchNameFor(acct.branchId)}</td>
                    <td className="py-3.5 px-4">
                      {acct.feeRule ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#2563EB] font-mono text-[11px] font-semibold">
                          {formatFeeRuleSummary(acct.feeRule, formatAmount)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-400 font-mono text-[11px]">
                          Method Default ({formatFeeRuleSummary(effectiveRailRules.bank_transfer, formatAmount)})
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          acct.active
                            ? 'bg-[#10B981]/10 text-[#10B981]'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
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
                            className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Star className="w-3 h-3 text-[#2563EB] shrink-0" />
                            <span>Set Default</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditBankModal(acct)}
                          className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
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
                              ? 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-rose-50 hover:border-rose-200 text-zinc-600 dark:text-zinc-300 hover:text-[#E11D48]'
                              : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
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
        className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-[#09090B] dark:text-[#FAFAFA]">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] tracking-tight">
                Physical Bank POS Machines
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Link Moniepoint, OPay, PalmPay, or traditional card terminals to their settlement bank account and fee rule.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="add-pos-terminal-btn"
            onClick={openAddTerminalModal}
            className="px-3.5 py-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add POS Machine</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          {visiblePosTerminals.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">No physical POS machines added yet</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Add your store card terminals so every card sale and cashier shift reconciles cleanly by Terminal ID.
              </p>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Machine Name</th>
                  <th className="py-3 px-4">Terminal ID</th>
                  <th className="py-3 px-4">Settles Into Bank Account</th>
                  <th className="py-3 px-4">Assigned Cashier</th>
                  <th className="py-3 px-4">Processing Fee</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {visiblePosTerminals.map((term) => {
                  const settlementBank = bankAccounts.find((b) => b.id === term.settlementBankAccountId);
                  const assignedCashier = staffMembers.find((s) => s.id === term.defaultCashierId);
                  return (
                    <tr
                      key={term.id}
                      className={`hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/70 transition ${!term.active ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">{term.label}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {term.provider} · {branchNameFor(term.branchId)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]" dir="ltr">
                        {term.terminalId}
                      </td>
                      <td className="py-3.5 px-4">
                        {settlementBank ? (
                          <div>
                            <div className="font-medium text-[#09090B] dark:text-[#FAFAFA]">{settlementBank.label}</div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono" dir="ltr">
                              {settlementBank.bankName} ···{settlementBank.accountNumber.slice(-4)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-zinc-400">Not linked</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {assignedCashier ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] font-medium">
                            <UserCheck className="w-3 h-3 text-[#2563EB]" />
                            <span>{assignedCashier.name}</span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">Unassigned (Any cashier)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {term.feeRule ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#2563EB] font-mono text-[11px] font-semibold">
                            {formatFeeRuleSummary(term.feeRule, formatAmount)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-400 font-mono text-[11px]">
                            Method Default ({formatFeeRuleSummary(effectiveRailRules.card_pos, formatAmount)})
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            term.active
                              ? 'bg-[#10B981]/10 text-[#10B981]'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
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
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditTerminalModal(term)}
                            className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                                ? 'border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-rose-50 hover:border-rose-200 text-zinc-600 dark:text-zinc-300 hover:text-[#E11D48]'
                                : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]'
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

      {/* SECTION C — PAYMENT METHOD FEE RULES */}
      <section
        data-testid="payment-rail-fee-rules-section"
        className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/25 flex items-center justify-center text-[#2563EB]">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] tracking-tight">
                Payment Method Processing Fee Rules
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Set default fees per tender rail when a specific terminal or bank account does not define its own custom rule. Updates sync live to Bookkeeping &amp; True Net Profit.
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {PAYMENT_RAIL_KEYS.map((railKey) => {
            const labelInfo = PAYMENT_RAIL_LABELS[railKey];
            const draftRule = railRuleDrafts[railKey];
            const savedRule = effectiveRailRules[railKey];
            const dirty = isRuleDirty(railKey);

            return (
              <div
                key={railKey}
                data-testid={`rail-fee-card-${railKey}`}
                className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-2">
                      <span>{labelInfo.title}</span>
                      {dirty && (
                        <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/10 border border-[#2563EB]/25 text-[#2563EB] font-mono text-[10px] font-semibold">
                          Unsaved
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {labelInfo.subtitle}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {formatFeeRuleSummary(savedRule, formatAmount)}
                  </span>
                </div>

                <ProcessingFeeRuleEditor
                  value={draftRule}
                  onChange={(nextRule) =>
                    setRailRuleDrafts((prev) => ({
                      ...prev,
                      [railKey]: nextRule,
                    }))
                  }
                  formatAmount={formatAmount}
                  currencySymbol={currencySymbol}
                  defaultSampleAmount={defaultSampleAmount}
                  testIdPrefix={`rail-${railKey}`}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    data-testid={`reset-rail-fee-${railKey}`}
                    onClick={() => {
                      const def = { ...DEFAULT_PAYMENT_RAIL_FEE_RULES[railKey] };
                      setRailRuleDrafts((prev) => ({ ...prev, [railKey]: def }));
                      updatePaymentRailFeeRule(railKey, def);
                      onBanner?.(`Reset ${labelInfo.title} fee rule to default (${formatFeeRuleSummary(def, formatAmount)}).`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Default</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`save-rail-fee-${railKey}`}
                    onClick={() => {
                      updatePaymentRailFeeRule(railKey, draftRule);
                      onBanner?.(`Saved ${labelInfo.title} processing fee rule (${formatFeeRuleSummary(draftRule, formatAmount)}).`);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      dirty
                        ? 'bg-[#2563EB] hover:bg-blue-700 text-white'
                        : 'bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Save Rule</span>
                  </button>
                </div>
              </div>
            );
          })}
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
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {editingBankAccount ? 'Edit Bank Account' : 'Add Bank Account for Transfers'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Cashiers will see this account number when taking bank transfers.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setBankModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBankAccount} className="p-5 space-y-4 overflow-y-auto">
              {bankFormError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{bankFormError}</span>
                </div>
              )}

              <div>
                <label htmlFor="bank-label-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Account Label *
                </label>
                <input
                  id="bank-label-input"
                  type="text"
                  value={bankForm.label}
                  onChange={(e) => setBankForm((p) => ({ ...p, label: e.target.value }))}
                  placeholder="e.g. Main Counter Moniepoint"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bank-name-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Bank Name *
                  </label>
                  <input
                    id="bank-name-input"
                    type="text"
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="e.g. Moniepoint MFB"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-acct-num-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Account Number *
                  </label>
                  <input
                    id="bank-acct-num-input"
                    type="text"
                    dir="ltr"
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder="e.g. 8093829104"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm font-mono text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bank-acct-name-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Account Name *
                </label>
                <input
                  id="bank-acct-name-input"
                  type="text"
                  value={bankForm.accountName}
                  onChange={(e) => setBankForm((p) => ({ ...p, accountName: e.target.value }))}
                  placeholder="e.g. Mbite Supermart Ltd"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bank-branch-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Branch
                  </label>
                  <select
                    id="bank-branch-select"
                    value={bankForm.branchId}
                    onChange={(e) => setBankForm((p) => ({ ...p, branchId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bank-currency-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Currency
                  </label>
                  <input
                    id="bank-currency-input"
                    type="text"
                    value={bankForm.currencyCode}
                    onChange={(e) => setBankForm((p) => ({ ...p, currencyCode: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm font-mono text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <ProcessingFeeRuleEditor
                value={bankForm.feeRule}
                onChange={(nextRule) => setBankForm((p) => ({ ...p, feeRule: nextRule }))}
                formatAmount={formatAmount}
                currencySymbol={currencySymbol}
                defaultSampleAmount={defaultSampleAmount}
                allowInherit
                isCustomEnabled={bankForm.useCustomFeeRule}
                onToggleCustom={(enabled) => setBankForm((p) => ({ ...p, useCustomFeeRule: enabled }))}
                inheritedLabel="Bank Transfer Default"
                inheritedRule={effectiveRailRules.bank_transfer}
                testIdPrefix="bank-fee-rule"
              />

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankForm.isDefaultForTransfers}
                  onChange={(e) => setBankForm((p) => ({ ...p, isDefaultForTransfers: e.target.checked }))}
                  className="w-4 h-4 rounded accent-[#09090B]"
                />
                <span className="text-xs font-medium text-[#09090B] dark:text-[#FAFAFA]">
                  Set as default transfer bank account for this branch
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setBankModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-bank-account-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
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
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {editingTerminal ? 'Edit Physical POS Machine' : 'Add Physical POS Machine'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Link this card terminal to its settlement bank account and fee rule.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setTerminalModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTerminal} className="p-5 space-y-4 overflow-y-auto">
              {terminalFormError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{terminalFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="terminal-label-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Machine Name *
                  </label>
                  <input
                    id="terminal-label-input"
                    type="text"
                    value={terminalForm.label}
                    onChange={(e) => setTerminalForm((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Moniepoint POS #1"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="terminal-provider-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Provider *
                  </label>
                  <select
                    id="terminal-provider-select"
                    value={terminalForm.provider}
                    onChange={(e) =>
                      setTerminalForm((p) => ({ ...p, provider: e.target.value as POSTerminalProvider }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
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
                  <label htmlFor="terminal-id-input" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    Terminal ID *
                  </label>
                  <input
                    id="terminal-id-input"
                    type="text"
                    dir="ltr"
                    value={terminalForm.terminalId}
                    onChange={(e) => setTerminalForm((p) => ({ ...p, terminalId: e.target.value }))}
                    placeholder="e.g. 2044MP01"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm font-mono text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label htmlFor="terminal-branch-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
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
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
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
                <label htmlFor="terminal-bank-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Settles Into Bank Account *
                </label>
                <select
                  id="terminal-bank-select"
                  value={terminalForm.settlementBankAccountId}
                  onChange={(e) =>
                    setTerminalForm((p) => ({ ...p, settlementBankAccountId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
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
                <label htmlFor="terminal-cashier-select" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Assigned Default Cashier (Optional)
                </label>
                <select
                  id="terminal-cashier-select"
                  value={terminalForm.defaultCashierId}
                  onChange={(e) =>
                    setTerminalForm((p) => ({ ...p, defaultCashierId: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-sm text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">Unassigned (Any cashier on shift)</option>
                  {assignableStaffForTerminalBranch.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <ProcessingFeeRuleEditor
                value={terminalForm.feeRule}
                onChange={(nextRule) => setTerminalForm((p) => ({ ...p, feeRule: nextRule }))}
                formatAmount={formatAmount}
                currencySymbol={currencySymbol}
                defaultSampleAmount={defaultSampleAmount}
                allowInherit
                isCustomEnabled={terminalForm.useCustomFeeRule}
                onToggleCustom={(enabled) => setTerminalForm((p) => ({ ...p, useCustomFeeRule: enabled }))}
                inheritedLabel="Card / POS Terminal Default"
                inheritedRule={effectiveRailRules.card_pos}
                testIdPrefix="terminal-fee-rule"
              />

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <button
                  type="button"
                  onClick={() => setTerminalModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-pos-terminal-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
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
  const {
    activeBusiness,
    activeBranch,
    activeCurrencyCode,
    formatAmount,
    updateBusinessReceiptPreferences,
  } = usePaySync();

  const defaultFooterNote =
    'Goods sold in good condition are eligible for return within 7 days with original receipt.';

  const [footerNote, setFooterNote] = useState(
    activeBusiness?.receiptFooterNote || defaultFooterNote
  );
  const [showLogo, setShowLogo] = useState(activeBusiness?.showLogoOnReceipt !== false);
  const [promptCustomer, setPromptCustomer] = useState(
    Boolean(activeBusiness?.promptCustomerDetailsOnPos)
  );
  const [logoPreview, setLogoPreview] = useState<string | undefined>(activeBusiness?.logoDataUrl);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const sampleReceiptPrintRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setFooterNote(activeBusiness?.receiptFooterNote || defaultFooterNote);
    setShowLogo(activeBusiness?.showLogoOnReceipt !== false);
    setPromptCustomer(Boolean(activeBusiness?.promptCustomerDetailsOnPos));
    setLogoPreview(activeBusiness?.logoDataUrl);
    setLogoLoadError(false);
  }, [
    activeBusiness?.id,
    activeBusiness?.logoDataUrl,
    activeBusiness?.receiptFooterNote,
    activeBusiness?.showLogoOnReceipt,
    activeBusiness?.promptCustomerDetailsOnPos,
  ]);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (dataUrl) {
        setLogoPreview(dataUrl);
        setLogoLoadError(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveLogo = () => {
    setLogoPreview(undefined);
    setLogoLoadError(false);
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

  const handleTestPrint = () => {
    const ok = triggerIsolatedDomPrint({
      sourceElement: sampleReceiptPrintRef.current,
      pageCssRule: getReceiptPrintPageCssRule('80mm'),
      contentWidthCss: '80mm',
      contentPaddingCss: '6mm',
    });
    if (ok) {
      onBanner?.('Test receipt sent to print preview with your current logo and footer.');
    }
  };

  const sampleLineAmount = formatAmount(4500, activeCurrencyCode);
  const effectiveShowLogo = showLogo && Boolean(logoPreview) && !logoLoadError;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
          <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-[#09090B] dark:text-[#FAFAFA]">
            <Receipt className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
              Receipt Branding &amp; Preferences
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Customize your store logo, return policy footer, and POS customer prompt rules.
            </p>
          </div>
        </div>

        {/* Store Logo Upload */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Store Logo on Printed &amp; PDF Receipts
          </label>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center overflow-hidden shrink-0">
              {logoPreview && !logoLoadError ? (
                <img
                  src={logoPreview}
                  alt="Store logo preview"
                  className="w-full h-full object-contain p-1.5"
                  onError={() => setLogoLoadError(true)}
                />
              ) : (
                <span className="font-bold text-lg text-zinc-400">
                  {(activeBusiness?.name || 'M').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{logoPreview ? 'Replace Logo' : 'Upload Logo'}</span>
                  <input type="file" accept="image/*" onChange={handleLogoFileChange} className="hidden" />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    data-testid="remove-receipt-logo-btn"
                    className="px-3 py-1.5 rounded-lg border border-[#E11D48]/30 bg-white dark:bg-[#18181B] hover:bg-[#E11D48]/10 text-xs font-semibold text-[#E11D48] inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove Logo</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                PNG, JPG, or SVG. Embedded automatically on printed receipts &amp; PDFs.
              </p>
            </div>
          </div>
        </div>

        {/* Return Policy / Footer Note */}
        <div className="space-y-1.5">
          <label
            htmlFor="receipt-footer-textarea"
            className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
          >
            Return Policy &amp; Receipt Footer Note
          </label>
          <textarea
            id="receipt-footer-textarea"
            rows={3}
            value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)}
            placeholder="Thank you for shopping with us..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
          />
        </div>

        {/* Toggles */}
        <div className="space-y-3 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Show Store Logo on Receipts
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Include your brand logo at the top of thermal slips and A4 invoices
              </div>
            </div>
            <input
              type="checkbox"
              checked={showLogo}
              onChange={(e) => setShowLogo(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2563EB] cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 cursor-pointer pt-2.5 border-t border-[#E4E4E7] dark:border-[#27272A]">
            <div>
              <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Prompt for Customer Details on POS
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Remind cashiers to attach customer phone or name before completing a sale
              </div>
            </div>
            <input
              type="checkbox"
              checked={promptCustomer}
              onChange={(e) => setPromptCustomer(e.target.checked)}
              className="w-4 h-4 rounded accent-[#2563EB] cursor-pointer"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <button
            type="button"
            onClick={handleTestPrint}
            data-testid="test-print-branding-btn"
            className="px-4 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[#09090B] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Test Print</span>
          </button>
          <button
            type="submit"
            data-testid="save-receipt-branding-btn"
            className="px-4 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Save Preferences</span>
          </button>
        </div>
      </form>

      {/* Live Thermal Receipt Preview */}
      <div className="lg:col-span-5 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            80mm Receipt Preview
          </h3>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981]">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Print Ready</span>
          </span>
        </div>

        <div
          ref={sampleReceiptPrintRef}
          data-testid="branding-80mm-receipt-preview"
          className="mx-auto max-w-[290px] bg-white border border-[#E4E4E7] rounded-xl p-4 font-mono text-[11px] text-[#09090B] space-y-2.5 shadow-xs"
        >
          <div className="text-center space-y-1 border-b border-dashed border-zinc-300 pb-2.5">
            {effectiveShowLogo && logoPreview && (
              <img
                src={logoPreview}
                alt="Receipt logo"
                data-testid="branding-preview-logo-img"
                className="mbite-receipt-logo"
                style={{
                  maxHeight: '44px',
                  width: 'auto',
                  maxWidth: '160px',
                  objectFit: 'contain',
                  display: 'block',
                  margin: '0 auto 6px',
                }}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  setLogoLoadError(true);
                }}
              />
            )}
            <div className="font-bold text-xs uppercase tracking-tight">
              {activeBusiness?.name || 'Mbite Store'}
            </div>
            <div className="text-[10px] text-zinc-500">
              {activeBranch?.address || 'Main Store Location'}
            </div>
            <div className="text-[9.5px] font-bold tracking-wider text-zinc-600">
              OFFICIAL RECEIPT ({activeCurrencyCode})
            </div>
          </div>

          <div className="space-y-1 text-[10px] border-b border-dashed border-zinc-300 pb-2 tabular-nums">
            <div className="flex justify-between gap-2">
              <span>Sample Item × 2</span>
              <span>{sampleLineAmount}</span>
            </div>
            <div className="flex justify-between gap-2 font-bold pt-1 border-t border-zinc-200">
              <span>TOTAL PAID</span>
              <span>{sampleLineAmount}</span>
            </div>
          </div>

          <div className="text-center text-[10px] text-zinc-600 leading-relaxed pt-0.5">
            {footerNote.trim() || 'Thank you for your patronage!'}
          </div>
        </div>
      </div>
    </div>
  );
};
