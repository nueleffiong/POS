import React, { useMemo, useState } from 'react';
import type {
  CartItem,
  PaymentMethod,
  SplitLeg,
  Order,
  BankAccount,
  POSTerminal,
  POSReceiptReconciliationMeta,
} from '../types/paysync';
import { usePaySync } from '../context/PaySyncContext';
import { getQuickTenderDenominations } from '../utils/currency';
import { formatMoney } from '../utils/formatMoney';
import { buildReceiptReconciliationMeta } from '../utils/bankTerminalReconciliationLogic';
import {
  X,
  Banknote,
  Building2,
  CreditCard,
  Split,
  Copy,
  Check,
  Plus,
  Trash2,
  Printer,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  CalendarClock,
} from 'lucide-react';

export type CompletePaymentNormalizedMode =
  | 'cash'
  | 'bank_transfer'
  | 'card_pos'
  | 'split'
  | 'part_payment_credit';

export interface CompletePaymentConfirmPayload {
  method: PaymentMethod | 'split';
  selectedBankAccount?: BankAccount;
  selectedPosTerminal?: POSTerminal;
  transferRef?: string;
  cardAuthRef?: string;
  amountTendered?: number;
  changeDue?: number;
  splitLegs?: SplitLeg[];
  reconciliationMeta?: POSReceiptReconciliationMeta;
  orderFallback?: Order;
}

interface CheckoutModalProps {
  items: CartItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  activeMethod: PaymentMethod | 'split';
  cashierName: string;
  activeBankAccount?: BankAccount;
  branchBankAccounts?: BankAccount[];
  activePosTerminal?: POSTerminal;
  branchPosTerminals?: POSTerminal[];
  isTerminalReaderConnected?: boolean;
  initialTransferRef?: string;
  onLaunchTapToPay?: () => void;
  onOpenBankSettings?: () => void;
  onClose: () => void;
  onConfirmPayment?: (payload: CompletePaymentConfirmPayload) => Promise<void> | void;
  onPaymentSuccess?: (order: Order) => void;
}

function normalizeMethodMode(
  rawMethod: PaymentMethod | 'split'
): CompletePaymentNormalizedMode {
  if (rawMethod === 'cash') return 'cash';
  if (
    rawMethod === 'bank_transfer' ||
    rawMethod === 'nibss_transfer' ||
    rawMethod === 'squad_transfer'
  ) {
    return 'bank_transfer';
  }
  if (rawMethod === 'split') return 'split';
  if (rawMethod === 'part_payment_credit') return 'part_payment_credit';
  return 'card_pos';
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  items,
  subtotal,
  vatAmount,
  totalAmount,
  isVatApplied,
  activeMethod,
  cashierName,
  activeBankAccount,
  branchBankAccounts,
  activePosTerminal,
  branchPosTerminals,
  isTerminalReaderConnected = false,
  initialTransferRef = '',
  onLaunchTapToPay,
  onOpenBankSettings,
  onClose,
  onConfirmPayment,
  onPaymentSuccess,
}) => {
  const {
    activeBusiness,
    activeBranch,
    activeBranchId,
    bankAccounts,
    posTerminals,
    gatewaySettings,
    activeReceiptCustomer,
  } = usePaySync();

  const currencyCode = activeBusiness?.currencyCode || 'USD';
  const taxLabel = activeBusiness?.taxLabel || 'Tax';
  const mode = normalizeMethodMode(activeMethod);

  // Branch-scoped active bank accounts & POS terminals strictly tied to active business/branch
  const availableBankAccounts = useMemo(() => {
    if (branchBankAccounts && branchBankAccounts.length > 0) return branchBankAccounts;
    return bankAccounts.filter(
      (b) => b.active && b.branchId === activeBranchId && b.businessId === activeBusiness?.id
    );
  }, [branchBankAccounts, bankAccounts, activeBranchId, activeBusiness?.id]);

  const availablePosTerminals = useMemo(() => {
    if (branchPosTerminals && branchPosTerminals.length > 0) return branchPosTerminals;
    return posTerminals.filter(
      (t) => t.active && t.branchId === activeBranchId && t.businessId === activeBusiness?.id
    );
  }, [branchPosTerminals, posTerminals, activeBranchId, activeBusiness?.id]);

  // Selected transfer bank account (defaults strictly to shift-bound account)
  const [selectedBankId, setSelectedBankId] = useState<string>(
    () => activeBankAccount?.id || availableBankAccounts[0]?.id || ''
  );
  const effectiveBankAccount = useMemo(
    () =>
      availableBankAccounts.find((b) => b.id === selectedBankId) ||
      activeBankAccount ||
      availableBankAccounts[0],
    [availableBankAccounts, selectedBankId, activeBankAccount]
  );

  // Selected physical POS terminal (defaults strictly to shift-bound terminal)
  const [selectedPosId, setSelectedPosId] = useState<string>(
    () => activePosTerminal?.id || availablePosTerminals[0]?.id || ''
  );
  const effectivePosTerminal = useMemo(
    () =>
      availablePosTerminals.find((t) => t.id === selectedPosId) ||
      activePosTerminal ||
      availablePosTerminals[0],
    [availablePosTerminals, selectedPosId, activePosTerminal]
  );

  const terminalLinkedBank = useMemo(() => {
    if (!effectivePosTerminal?.settlementBankAccountId) return effectiveBankAccount;
    return (
      bankAccounts.find((b) => b.id === effectivePosTerminal.settlementBankAccountId) ||
      effectiveBankAccount
    );
  }, [effectivePosTerminal, bankAccounts, effectiveBankAccount]);

  // Real webhook check — ONLY true when verified for this business in settings
  const hasLiveBankWebhook = Boolean(
    gatewaySettings?.isWebhookVerified &&
      gatewaySettings?.webhookSecretKey?.trim() &&
      (activeBusiness?.id === 'biz-ekomega' ||
        gatewaySettings.businessLegalName === activeBusiness?.name)
  );

  // Cash state
  const [tenderedInput, setTenderedInput] = useState<string>(() => String(totalAmount));
  const quickBills = useMemo(
    () => getQuickTenderDenominations(totalAmount, currencyCode),
    [totalAmount, currencyCode]
  );
  const tenderedAmount = Math.max(0, Number(tenderedInput) || 0);
  const changeDue = Math.max(0, tenderedAmount - totalAmount);
  const cashShortfall = Math.max(0, totalAmount - tenderedAmount);
  const isCashSufficient = tenderedAmount + 0.0001 >= totalAmount;

  // Transfer state
  const [transferRef, setTransferRef] = useState<string>(initialTransferRef);
  const [copiedAccount, setCopiedAccount] = useState<boolean>(false);

  // Card / POS state
  const [cardAuthRef, setCardAuthRef] = useState<string>('');

  // Split Pay state (strictly active currency + Cash / Transfer / Card POS)
  const [splitLegs, setSplitLegs] = useState<SplitLeg[]>(() => {
    const firstLeg = Math.round(totalAmount * 0.5);
    const secondLeg = Math.max(0, Math.round((totalAmount - firstLeg) * 100) / 100);
    return [
      { id: 'leg-1', method: 'cash', amount: firstLeg, status: 'pending' },
      { id: 'leg-2', method: 'bank_transfer', amount: secondLeg, status: 'pending' },
    ];
  });
  const splitAllocatedTotal = useMemo(
    () => splitLegs.reduce((sum, leg) => sum + (Number(leg.amount) || 0), 0),
    [splitLegs]
  );
  const splitRemaining = Math.round((totalAmount - splitAllocatedTotal) * 100) / 100;
  const isSplitBalanced =
    splitLegs.length >= 2 &&
    Math.abs(splitRemaining) <= 0.01 &&
    splitLegs.every((leg) => Number(leg.amount) > 0);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const handleCopyAccountNumber = () => {
    if (!effectiveBankAccount?.accountNumber) return;
    try {
      navigator.clipboard.writeText(effectiveBankAccount.accountNumber);
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const buildFallbackOrder = (
    resolvedMethod: PaymentMethod | 'split',
    reconMeta?: POSReceiptReconciliationMeta,
    legs?: SplitLeg[]
  ): Order => {
    const now = Date.now();
    const stamp = now.toString().slice(-6);
    const cogsAmount = items.reduce(
      (sum, item) => sum + (item.product.costPrice || 0) * item.quantity,
      0
    );
    return {
      id: `ORD-${stamp}`,
      businessId: activeBusiness?.id,
      branchId: activeBranchId,
      receiptNumber: `RCP-${stamp}`,
      items,
      subtotal,
      vatAmount,
      totalAmount,
      isVatApplied,
      paymentMethod: resolvedMethod,
      splitLegs: legs,
      status: 'paid',
      createdAt: now,
      cashierName,
      terminalId: effectivePosTerminal?.terminalId || activeBranch?.name || 'Counter',
      webhookReference:
        transferRef.trim() ||
        cardAuthRef.trim() ||
        `${resolvedMethod.toUpperCase()}-${stamp}`,
      posFee: 0,
      netSettlement: totalAmount,
      cogsAmount,
      grossProfit: subtotal - cogsAmount,
      currencyCode,
      taxLabel,
      taxRatePercent: activeBusiness?.taxRatePercent,
      taxMode: activeBusiness?.taxMode,
      reconciliationMeta: reconMeta,
      assignedBankName: reconMeta?.bankName,
      assignedBankAccountNumber: reconMeta?.accountNumber,
      terminalIdentifier: reconMeta?.posTerminalCode,
    };
  };

  const dispatchConfirmation = async (payload: CompletePaymentConfirmPayload) => {
    setIsSubmitting(true);
    try {
      if (onConfirmPayment) {
        await onConfirmPayment(payload);
      } else if (onPaymentSuccess && payload.orderFallback) {
        onPaymentSuccess(payload.orderFallback);
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmCash = async () => {
    if (!isCashSufficient || isSubmitting) return;
    const reconMeta = buildReceiptReconciliationMeta({
      paymentMethod: 'cash',
    });
    await dispatchConfirmation({
      method: 'cash',
      amountTendered: tenderedAmount,
      changeDue,
      reconciliationMeta: reconMeta,
      orderFallback: buildFallbackOrder('cash', reconMeta),
    });
  };

  const handleConfirmTransfer = async () => {
    if (isSubmitting) return;
    const reconMeta = buildReceiptReconciliationMeta({
      paymentMethod: 'bank_transfer',
      bankAccount: effectiveBankAccount,
      transferRef: transferRef.trim() || undefined,
    });
    await dispatchConfirmation({
      method: 'bank_transfer',
      selectedBankAccount: effectiveBankAccount,
      transferRef: transferRef.trim() || undefined,
      reconciliationMeta: reconMeta,
      orderFallback: buildFallbackOrder('bank_transfer', reconMeta),
    });
  };

  const handleConfirmCardPos = async () => {
    if (isSubmitting) return;
    const reconMeta = buildReceiptReconciliationMeta({
      paymentMethod: 'moniepoint_pos',
      bankAccount: terminalLinkedBank,
      posTerminal: effectivePosTerminal,
      transferRef: cardAuthRef.trim() || undefined,
    });
    await dispatchConfirmation({
      method: 'moniepoint_pos',
      selectedBankAccount: terminalLinkedBank,
      selectedPosTerminal: effectivePosTerminal,
      cardAuthRef: cardAuthRef.trim() || undefined,
      reconciliationMeta: reconMeta,
      orderFallback: buildFallbackOrder('moniepoint_pos', reconMeta),
    });
  };

  const handleConfirmSplit = async () => {
    if (!isSplitBalanced || isSubmitting) return;
    const confirmedLegs: SplitLeg[] = splitLegs.map((leg) => ({
      ...leg,
      status: 'paid',
      reference:
        leg.method === 'bank_transfer'
          ? transferRef.trim() || undefined
          : leg.method === 'moniepoint_pos'
          ? cardAuthRef.trim() || undefined
          : undefined,
    }));
    const hasTransferLeg = confirmedLegs.some((l) => l.method === 'bank_transfer');
    const hasCardLeg = confirmedLegs.some((l) => l.method === 'moniepoint_pos');
    const reconMeta = buildReceiptReconciliationMeta({
      paymentMethod: hasTransferLeg ? 'bank_transfer' : hasCardLeg ? 'moniepoint_pos' : 'cash',
      bankAccount: hasTransferLeg ? effectiveBankAccount : hasCardLeg ? terminalLinkedBank : undefined,
      posTerminal: hasCardLeg ? effectivePosTerminal : undefined,
      transferRef: transferRef.trim() || cardAuthRef.trim() || undefined,
    });
    await dispatchConfirmation({
      method: 'split',
      selectedBankAccount: hasTransferLeg ? effectiveBankAccount : undefined,
      selectedPosTerminal: hasCardLeg ? effectivePosTerminal : undefined,
      transferRef: transferRef.trim() || undefined,
      cardAuthRef: cardAuthRef.trim() || undefined,
      splitLegs: confirmedLegs,
      reconciliationMeta: reconMeta,
      orderFallback: buildFallbackOrder('split', reconMeta, confirmedLegs),
    });
  };

  const handleConfirmCreditSale = async () => {
    if (isSubmitting) return;
    const reconMeta = buildReceiptReconciliationMeta({
      paymentMethod: 'cash',
      bankAccount: effectiveBankAccount,
      posTerminal: effectivePosTerminal,
    });
    await dispatchConfirmation({
      method: 'part_payment_credit',
      selectedBankAccount: effectiveBankAccount,
      selectedPosTerminal: effectivePosTerminal,
      reconciliationMeta: reconMeta,
      orderFallback: buildFallbackOrder('part_payment_credit', reconMeta),
    });
  };

  const modeHeaderMeta: Record<
    CompletePaymentNormalizedMode,
    { label: string; subtitle: string; icon: React.ReactNode }
  > = {
    cash: {
      label: 'Cash Payment',
      subtitle: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${activeBranch?.name || 'Register'}`,
      icon: <Banknote className="w-4 h-4" />,
    },
    bank_transfer: {
      label: 'Bank Transfer',
      subtitle: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · Shift-bound branch account`,
      icon: <Building2 className="w-4 h-4" />,
    },
    card_pos: {
      label: isTerminalReaderConnected ? 'Tap-to-Pay / Card POS' : 'Card / POS Machine',
      subtitle: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · Shift-bound terminal`,
      icon: <CreditCard className="w-4 h-4" />,
    },
    split: {
      label: 'Split Payment',
      subtitle: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${currencyCode} multi-tender`,
      icon: <Split className="w-4 h-4" />,
    },
    part_payment_credit: {
      label: 'Part-Pay / Credit',
      subtitle: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${activeReceiptCustomer?.fullName || 'Customer'}`,
      icon: <CalendarClock className="w-4 h-4" />,
    },
  };

  const currentMeta = modeHeaderMeta[mode];

  return (
    <div
      data-testid="complete-payment-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complete-payment-title"
      className="fixed inset-0 z-50 bg-[#09090B]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Compact Modal Header */}
        <div className="shrink-0 px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] flex items-center justify-center shrink-0">
              {currentMeta.icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="complete-payment-title"
                  className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] truncate"
                >
                  Complete Payment
                </h2>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
                  · {currentMeta.label}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Complete Payment modal"
            className="p-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Total Due Strip */}
          <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                Total Due
              </span>
              {isVatApplied && vatAmount > 0 && (
                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Subtotal {formatMoney(subtotal, currencyCode)} + {taxLabel}{' '}
                  {formatMoney(vatAmount, currencyCode)}
                </span>
              )}
            </div>
            <span
              data-testid="complete-payment-total-due"
              className="text-xl font-bold font-mono tabular-nums text-[#09090B] dark:text-[#FAFAFA]"
            >
              {formatMoney(totalAmount, currencyCode)}
            </span>
          </div>

          {/* 1. CASH PAYMENT PANEL */}
          {mode === 'cash' && (
            <div data-testid="complete-payment-cash-panel" className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="cash-tendered-input"
                  className="block text-xs font-semibold text-[#09090B] dark:text-zinc-200"
                >
                  Amount Tendered ({currencyCode})
                </label>
                <input
                  id="cash-tendered-input"
                  data-testid="cash-tendered-input"
                  type="number"
                  step="any"
                  min={0}
                  autoFocus
                  value={tenderedInput}
                  onChange={(e) => setTenderedInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-mono text-lg font-bold tabular-nums text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              {/* 4 Dynamic Currency-Scaled Quick-Tender Denomination Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickBills.map((bill, idx) => {
                  const isActive = Math.abs(tenderedAmount - bill.amount) < 0.01;
                  return (
                    <button
                      key={`${bill.amount}-${idx}`}
                      type="button"
                      data-testid={bill.isExact ? 'quick-tender-exact' : `quick-tender-${idx}`}
                      onClick={() => setTenderedInput(String(bill.amount))}
                      className={`py-2 px-2.5 rounded-xl border font-mono text-xs font-semibold tabular-nums transition cursor-pointer truncate ${
                        isActive
                          ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#09090B] dark:border-[#FAFAFA]'
                          : 'bg-[#F7F7F5] dark:bg-[#18181B] text-[#09090B] dark:text-zinc-200 border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB]'
                      }`}
                    >
                      {bill.isExact ? 'Exact' : formatMoney(bill.amount, currencyCode)}
                    </button>
                  );
                })}
              </div>

              {/* Live Change Due / Shortfall */}
              <div className="p-3.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] flex items-center justify-between gap-2">
                {isCashSufficient ? (
                  <>
                    <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                      Change Due
                    </span>
                    <span
                      data-testid="cash-change-due"
                      className="text-lg font-bold font-mono tabular-nums text-[#10B981]"
                    >
                      {formatMoney(changeDue, currencyCode)}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-xs font-semibold text-[#E11D48] inline-flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Short by</span>
                    </span>
                    <span className="text-base font-bold font-mono tabular-nums text-[#E11D48]">
                      {formatMoney(cashShortfall, currencyCode)}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 2. BANK TRANSFER PANEL (SHIFT-BOUND ACCOUNT ONLY) */}
          {mode === 'bank_transfer' && (
            <div data-testid="complete-payment-transfer-panel" className="space-y-4">
              {availableBankAccounts.length > 1 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-switch-bank-account"
                    className="block text-xs font-semibold text-[#09090B] dark:text-zinc-200"
                  >
                    Switch Account
                  </label>
                  <select
                    id="checkout-switch-bank-account"
                    data-testid="checkout-switch-bank-select"
                    value={effectiveBankAccount?.id || ''}
                    onChange={(e) => setSelectedBankId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  >
                    {availableBankAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.label} — {acc.bankName} ({acc.accountNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Neutral Shift-Bound Branch Bank Account Card */}
              {effectiveBankAccount ? (
                <div
                  data-testid="shift-bound-bank-card"
                  className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {effectiveBankAccount.bankName}
                    </span>
                    {hasLiveBankWebhook && (
                      <span
                        data-testid="live-bank-alert-badge"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Live Bank Alert Connected</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      data-testid="transfer-account-number"
                      className="font-mono text-xl font-bold tracking-wider tabular-nums text-[#09090B] dark:text-[#FAFAFA]"
                    >
                      {effectiveBankAccount.accountNumber}
                    </span>
                    <button
                      type="button"
                      data-testid="copy-bank-account-btn"
                      onClick={handleCopyAccountNumber}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:border-[#2563EB] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                    >
                      {copiedAccount ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          <span className="text-[#10B981]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400">Account Name</span>
                    <span
                      data-testid="transfer-account-name"
                      className="font-semibold text-[#09090B] dark:text-[#FAFAFA] text-right truncate"
                    >
                      {effectiveBankAccount.accountName}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-xs space-y-2">
                  <p className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    No branch bank account assigned yet
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Add your settlement bank account in Bank Accounts settings to display transfer details at checkout.
                  </p>
                  {onOpenBankSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBankSettings();
                      }}
                      className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Configure Branch Bank Account →
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="transfer-sender-ref-input"
                  className="block text-xs font-semibold text-[#09090B] dark:text-zinc-200"
                >
                  Sender Name / Transfer Ref (Optional)
                </label>
                <input
                  id="transfer-sender-ref-input"
                  data-testid="checkout-transfer-ref-input"
                  type="text"
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="e.g. Jane Doe · Ref 849201"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs text-[#09090B] dark:text-[#FAFAFA] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>
          )}

          {/* 3. CARD / POS TERMINAL PANEL */}
          {mode === 'card_pos' && (
            <div data-testid="complete-payment-card-panel" className="space-y-4">
              {isTerminalReaderConnected && onLaunchTapToPay && (
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Smartphone className="w-4 h-4 text-[#10B981] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Stripe Tap-to-Pay Connected
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Accept contactless cards directly on this device
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchTapToPay();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:opacity-90 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Tap Card
                  </button>
                </div>
              )}

              {availablePosTerminals.length > 1 && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-switch-pos-terminal"
                    className="block text-xs font-semibold text-[#09090B] dark:text-zinc-200"
                  >
                    Switch POS Terminal
                  </label>
                  <select
                    id="checkout-switch-pos-terminal"
                    value={effectivePosTerminal?.id || ''}
                    onChange={(e) => setSelectedPosId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  >
                    {availablePosTerminals.map((term) => (
                      <option key={term.id} value={term.id}>
                        {term.label} · {term.provider} (ID: {term.terminalId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Shift-Bound Physical Bank POS Machine Card */}
              {effectivePosTerminal ? (
                <div
                  data-testid="shift-bound-pos-card"
                  className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      {effectivePosTerminal.label}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400 font-medium">
                      {effectivePosTerminal.provider}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                    <span className="text-zinc-500 dark:text-zinc-400">Terminal ID</span>
                    <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {effectivePosTerminal.terminalId}
                    </span>
                  </div>
                  {terminalLinkedBank && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-500 dark:text-zinc-400">Settlement Bank</span>
                      <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 text-right truncate">
                        {terminalLinkedBank.bankName} · {terminalLinkedBank.accountNumber}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-xs space-y-1.5">
                  <p className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    No physical POS machine assigned to this shift
                  </p>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Process the card on your counter terminal and confirm below, or bind a POS machine in Bank &amp; POS Settings.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="card-auth-rrn-input"
                  className="block text-xs font-semibold text-[#09090B] dark:text-zinc-200"
                >
                  Auth / RRN Reference (Optional)
                </label>
                <input
                  id="card-auth-rrn-input"
                  data-testid="checkout-card-auth-input"
                  type="text"
                  value={cardAuthRef}
                  onChange={(e) => setCardAuthRef(e.target.value)}
                  placeholder="e.g. RRN 0048291042"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] placeholder:font-sans placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>
          )}

          {/* 4. SPLIT PAYMENT PANEL (ACTIVE CURRENCY + SHIFT BINDINGS ONLY) */}
          {mode === 'split' && (
            <div data-testid="complete-payment-split-panel" className="space-y-3.5">
              <div className="space-y-2">
                {splitLegs.map((leg, idx) => (
                  <div
                    key={leg.id}
                    className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center gap-2"
                  >
                    <select
                      aria-label={`Split payment method ${idx + 1}`}
                      value={leg.method}
                      onChange={(e) => {
                        const nextMethod = e.target.value as PaymentMethod;
                        setSplitLegs((prev) =>
                          prev.map((l) => (l.id === leg.id ? { ...l, method: nextMethod } : l))
                        );
                      }}
                      className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Transfer</option>
                      <option value="moniepoint_pos">Card / POS</option>
                    </select>

                    <input
                      type="number"
                      min={0}
                      step="any"
                      aria-label={`Split payment amount ${idx + 1}`}
                      value={leg.amount}
                      onChange={(e) => {
                        const nextVal = Math.max(0, Number(e.target.value) || 0);
                        setSplitLegs((prev) =>
                          prev.map((l) => (l.id === leg.id ? { ...l, amount: nextVal } : l))
                        );
                      }}
                      className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#09090B] font-mono text-xs font-bold tabular-nums text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                    />

                    {splitLegs.length > 2 && (
                      <button
                        type="button"
                        aria-label="Remove split leg"
                        onClick={() =>
                          setSplitLegs((prev) => prev.filter((l) => l.id !== leg.id))
                        }
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-[#E11D48] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setSplitLegs((prev) => [
                      ...prev,
                      {
                        id: `leg-${Date.now()}`,
                        method: 'moniepoint_pos',
                        amount: Math.max(0, splitRemaining),
                        status: 'pending',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Payment Method</span>
                </button>

                <span
                  className={`font-mono font-semibold tabular-nums ${
                    Math.abs(splitRemaining) <= 0.01
                      ? 'text-[#10B981]'
                      : 'text-[#E11D48]'
                  }`}
                >
                  {Math.abs(splitRemaining) <= 0.01
                    ? 'Balanced'
                    : splitRemaining > 0
                    ? `Remaining: ${formatMoney(splitRemaining, currencyCode)}`
                    : `Over by: ${formatMoney(Math.abs(splitRemaining), currencyCode)}`}
                </span>
              </div>

              {/* Compact shift-bound info when Transfer or Card leg is present */}
              {splitLegs.some((l) => l.method === 'bank_transfer') && effectiveBankAccount && (
                <div className="px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Transfer To</span>
                  <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                    {effectiveBankAccount.bankName} · {effectiveBankAccount.accountNumber}
                  </span>
                </div>
              )}

              {splitLegs.some((l) => l.method === 'moniepoint_pos') && effectivePosTerminal && (
                <div className="px-3 py-2 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Card Terminal</span>
                  <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                    {effectivePosTerminal.label} ({effectivePosTerminal.terminalId})
                  </span>
                </div>
              )}
            </div>
          )}

          {/* 5. PART-PAY / CREDIT SUMMARY PANEL */}
          {mode === 'part_payment_credit' && (
            <div data-testid="complete-payment-credit-panel" className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-500 dark:text-zinc-400">Customer</span>
                  <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {activeReceiptCustomer?.fullName || 'Walk-in Customer'}
                  </span>
                </div>
                {activeReceiptCustomer?.phone && (
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Phone</span>
                    <span className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                      {activeReceiptCustomer.phone}
                    </span>
                  </div>
                )}
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Uses your active business credit guardrails and shift settlement bindings in{' '}
                <span className="font-mono font-semibold">{currencyCode}</span>.
              </p>
            </div>
          )}
        </div>

        {/* Clean Pinned Action Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer transition"
          >
            Cancel
          </button>

          {mode === 'cash' && (
            <button
              type="button"
              data-testid="confirm-cash-payment-btn"
              disabled={!isCashSufficient || isSubmitting}
              onClick={handleConfirmCash}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Confirm Cash &amp; Print Receipt</span>
            </button>
          )}

          {mode === 'bank_transfer' && (
            <button
              type="button"
              data-testid="confirm-transfer-payment-btn"
              disabled={isSubmitting}
              onClick={handleConfirmTransfer}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Confirm Transfer &amp; Print Receipt</span>
            </button>
          )}

          {mode === 'card_pos' && (
            <button
              type="button"
              data-testid="confirm-card-payment-btn"
              disabled={isSubmitting}
              onClick={handleConfirmCardPos}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Confirm Card Payment &amp; Print Receipt</span>
            </button>
          )}

          {mode === 'split' && (
            <button
              type="button"
              data-testid="confirm-split-payment-btn"
              disabled={!isSplitBalanced || isSubmitting}
              onClick={handleConfirmSplit}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Confirm Split Payment &amp; Print Receipt</span>
            </button>
          )}

          {mode === 'part_payment_credit' && (
            <button
              type="button"
              data-testid="confirm-credit-payment-btn"
              disabled={isSubmitting}
              onClick={handleConfirmCreditSale}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Confirm Credit Sale &amp; Print Receipt</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
