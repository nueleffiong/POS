import {
  BankAccount,
  LedgerEntry,
  OperatingExpense,
  Order,
  POSTerminal,
  PaymentRailFeeKey,
  ProcessingFeeRule,
  SplitLeg,
} from '../types/paysync';
import { calculateAdapterFee } from './paymentAdapters';
import { calculatePOSFee } from './reconciliation';

export type CardAndBankFeeSourceType =
  | 'pos_rail'
  | 'bank_reconciliation'
  | 'bank_ledger';

export type FeeAttributionKind =
  | 'configured_rule'
  | 'manual_entry'
  | 'reconciled_entry';

export interface CardAndBankFeeItem {
  id: string;
  date: number;
  refId: string;
  ledgerRefId: string;
  sourceType: CardAndBankFeeSourceType;
  feeSourceKind: FeeAttributionKind;
  sourceLabel: string;
  channelOrAccount: string;
  feeRateHint: string;
  grossOrderAmount?: number;
  feeAmount: number;
  orderId?: string;
  ledgerEntryId?: string;
  expenseId?: string;
  isEditable?: boolean;
}

export interface BookkeepingPnlSummary {
  grossRevenue: number;
  cogs: number;
  grossProfit: number;
  posFees: number;
  cardAndBankFees: number;
  operatingExpenses: number;
  netProfit: number;
  feeBreakdown: CardAndBankFeeItem[];
  posFeeCount: number;
  bankFeeCount: number;
  posFeeSubtotal: number;
  bankFeeSubtotal: number;
  configuredRuleFeeCount: number;
  manualOrReconciledFeeCount: number;
  kpiSourceLabel: string;
}

export const DEFAULT_PAYMENT_RAIL_FEE_RULES: Record<
  PaymentRailFeeKey,
  ProcessingFeeRule
> = {
  card_pos: {
    mode: 'percentage',
    percentageRate: 0.5,
    flatFeeAmount: 0,
    feeCap: 1000,
  },
  bank_transfer: {
    mode: 'flat',
    percentageRate: 0,
    flatFeeAmount: 50,
    feeCap: null,
  },
  cash: {
    mode: 'none',
    percentageRate: 0,
    flatFeeAmount: 0,
    feeCap: null,
  },
  stablecoin_usd: {
    mode: 'none',
    percentageRate: 0,
    flatFeeAmount: 0,
    feeCap: null,
  },
};

export const PAYMENT_RAIL_LABELS: Record<
  PaymentRailFeeKey,
  { title: string; subtitle: string }
> = {
  card_pos: {
    title: 'Card / POS Terminal',
    subtitle: 'Physical Moniepoint, OPay, PalmPay & card gateway swipes',
  },
  bank_transfer: {
    title: 'Bank Transfer',
    subtitle: 'Instant bank transfers, NIP / virtual accounts & wire credits',
  },
  cash: {
    title: 'Cash',
    subtitle: 'Physical cash drawer & till handling fee (usually 0%)',
  },
  stablecoin_usd: {
    title: 'Stablecoin / USD',
    subtitle: 'USDT / USDC & cross-border digital dollar settlements',
  },
};

/**
 * Deterministic 2-decimal currency rounding that avoids IEEE-754 drift and -0.
 */
export function roundCurrency2(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Calculates a processing fee from a merchant-configured ProcessingFeeRule.
 */
export function calculateFeeFromRule(
  rule: ProcessingFeeRule | null | undefined,
  grossAmount: number
): number {
  if (!rule || rule.mode === 'none' || !Number.isFinite(grossAmount) || grossAmount <= 0) {
    return 0;
  }

  const pctRate = Math.max(0, Number(rule.percentageRate) || 0);
  const flatFee = Math.max(0, Number(rule.flatFeeAmount) || 0);

  let rawFee = 0;
  if (rule.mode === 'percentage') {
    rawFee = grossAmount * (pctRate / 100);
  } else if (rule.mode === 'flat') {
    rawFee = flatFee;
  } else if (rule.mode === 'percentage_plus_flat') {
    rawFee = grossAmount * (pctRate / 100) + flatFee;
  }

  if (
    (rule.mode === 'percentage' || rule.mode === 'percentage_plus_flat') &&
    rule.feeCap != null &&
    Number.isFinite(rule.feeCap) &&
    rule.feeCap > 0
  ) {
    rawFee = Math.min(rawFee, rule.feeCap);
  }

  return roundCurrency2(Math.max(0, rawFee));
}

/**
 * Produces a concise human-readable summary of a ProcessingFeeRule.
 */
export function formatFeeRuleSummary(
  rule: ProcessingFeeRule | null | undefined,
  formatFlatFn?: (amount: number) => string
): string {
  if (!rule || rule.mode === 'none') return 'None (0%)';
  const fmtFlat = formatFlatFn || ((n: number) => `${roundCurrency2(n)}`);
  const pctStr = `${Number(rule.percentageRate || 0)}%`;
  const capStr =
    rule.feeCap != null && Number.isFinite(rule.feeCap) && rule.feeCap > 0
      ? ` (cap ${fmtFlat(rule.feeCap)})`
      : '';

  if (rule.mode === 'percentage') {
    return `${pctStr}${capStr}`;
  }
  if (rule.mode === 'flat') {
    return `${fmtFlat(rule.flatFeeAmount || 0)} flat`;
  }
  return `${pctStr} + ${fmtFlat(rule.flatFeeAmount || 0)}${capStr}`;
}

export function mapPaymentMethodToRailKey(paymentMethod: string): PaymentRailFeeKey {
  const normalized = (paymentMethod || '').toLowerCase();
  if (normalized === 'cash') return 'cash';
  if (
    normalized.includes('usdt') ||
    normalized.includes('usdc') ||
    normalized.includes('crypto') ||
    normalized.includes('stablecoin')
  ) {
    return 'stablecoin_usd';
  }
  if (
    normalized === 'bank_transfer' ||
    normalized === 'nibss_transfer' ||
    normalized === 'squad_transfer' ||
    normalized === 'wire_ach' ||
    normalized === 'pesalink' ||
    normalized === 'ghipss_instant'
  ) {
    return 'bank_transfer';
  }
  return 'card_pos';
}

/**
 * Resolves the payment-rail processing fee for a given method and gross tender amount
 * using system defaults when no custom rule is configured.
 */
export function resolveRailProcessingFee(
  paymentMethod: string,
  grossAmount: number,
  splitLegs?: SplitLeg[]
): number {
  if (!Number.isFinite(grossAmount) || grossAmount <= 0) return 0;

  if (paymentMethod === 'split' && Array.isArray(splitLegs) && splitLegs.length > 0) {
    const legTotal = splitLegs.reduce(
      (sum, leg) => sum + resolveRailProcessingFee(leg.method, leg.amount),
      0
    );
    return roundCurrency2(legTotal);
  }

  if (paymentMethod === 'cash') return 0;

  if (
    paymentMethod === 'moniepoint_pos' ||
    paymentMethod === 'opay_pos' ||
    paymentMethod === 'bank_transfer'
  ) {
    return roundCurrency2(calculatePOSFee(paymentMethod, grossAmount));
  }

  return roundCurrency2(calculateAdapterFee(paymentMethod, grossAmount));
}

export interface ResolvedOrderFeeResult {
  feeAmount: number;
  sourceKind: FeeAttributionKind;
  rateHint: string;
  matchedSourceName?: string;
}

/**
 * Resolves the authoritative processing fee for an order by checking:
 * 1. Explicit manual order override (`manualPosFeeOverride`)
 * 2. Matched POS Terminal fee rule (for card/POS orders)
 * 3. Matched Bank Account fee rule (for bank transfer orders)
 * 4. Business-level Payment Rail fee rule (`card_pos`, `bank_transfer`, `cash`, `stablecoin_usd`)
 * 5. Historical order `posFee` or default rail fee calculation
 */
export function resolveConfiguredOrderFee(params: {
  order: Pick<
    Order,
    | 'paymentMethod'
    | 'totalAmount'
    | 'posFee'
    | 'manualPosFeeOverride'
    | 'splitLegs'
    | 'terminalId'
    | 'branchId'
    | 'assignedBankAccountNumber'
    | 'reconciliationMeta'
  >;
  bankAccounts?: BankAccount[];
  posTerminals?: POSTerminal[];
  paymentRailFeeRules?: Partial<Record<PaymentRailFeeKey, ProcessingFeeRule>>;
  formatFlatFn?: (amount: number) => string;
}): ResolvedOrderFeeResult {
  const {
    order,
    bankAccounts = [],
    posTerminals = [],
    paymentRailFeeRules,
    formatFlatFn,
  } = params;

  if (
    typeof order.manualPosFeeOverride === 'number' &&
    Number.isFinite(order.manualPosFeeOverride)
  ) {
    return {
      feeAmount: roundCurrency2(Math.max(0, order.manualPosFeeOverride)),
      sourceKind: 'manual_entry',
      rateHint: 'Manual fee adjustment',
    };
  }

  if (
    order.paymentMethod === 'split' &&
    Array.isArray(order.splitLegs) &&
    order.splitLegs.length > 0
  ) {
    let totalSplitFee = 0;
    let usedConfiguredRule = false;
    const hints: string[] = [];

    for (const leg of order.splitLegs) {
      const legResult = resolveConfiguredOrderFee({
        order: {
          ...order,
          paymentMethod: leg.method,
          totalAmount: leg.amount,
          splitLegs: undefined,
          posFee: undefined as unknown as number,
          manualPosFeeOverride: undefined,
        },
        bankAccounts,
        posTerminals,
        paymentRailFeeRules,
        formatFlatFn,
      });
      totalSplitFee += legResult.feeAmount;
      if (legResult.matchedSourceName) {
        usedConfiguredRule = true;
        hints.push(legResult.rateHint);
      }
    }

    if (!usedConfiguredRule && typeof order.posFee === 'number' && Number.isFinite(order.posFee)) {
      return {
        feeAmount: roundCurrency2(order.posFee),
        sourceKind: 'configured_rule',
        rateHint: 'Split rail default',
      };
    }

    return {
      feeAmount: roundCurrency2(totalSplitFee),
      sourceKind: 'configured_rule',
      rateHint: hints.length > 0 ? hints.join(' + ') : 'Split rail rules',
      matchedSourceName: usedConfiguredRule ? 'Split Rules' : undefined,
    };
  }

  const railKey = mapPaymentMethodToRailKey(order.paymentMethod);

  // Match POS terminal if card_pos
  const matchedTerminal =
    railKey === 'card_pos'
      ? posTerminals.find(
          (t) =>
            (order.reconciliationMeta?.posTerminalId &&
              t.id === order.reconciliationMeta.posTerminalId) ||
            (order.reconciliationMeta?.posTerminalCode &&
              t.terminalId === order.reconciliationMeta.posTerminalCode) ||
            (order.terminalId && t.terminalId === order.terminalId)
        )
      : undefined;

  // Match Bank Account if bank_transfer (or via terminal settlement)
  const matchedBank =
    railKey === 'bank_transfer'
      ? bankAccounts.find(
          (b) =>
            (order.reconciliationMeta?.bankAccountId &&
              b.id === order.reconciliationMeta.bankAccountId) ||
            (order.assignedBankAccountNumber &&
              b.accountNumber === order.assignedBankAccountNumber) ||
            (order.reconciliationMeta?.accountNumber &&
              b.accountNumber === order.reconciliationMeta.accountNumber)
        ) ||
        bankAccounts.find(
          (b) =>
            b.active &&
            b.isDefaultForTransfers &&
            (!order.branchId || b.branchId === order.branchId)
        )
      : undefined;

  let activeRule: ProcessingFeeRule | undefined;
  let sourceLabelPrefix = '';

  if (railKey === 'card_pos' && matchedTerminal?.feeRule) {
    activeRule = matchedTerminal.feeRule;
    sourceLabelPrefix = matchedTerminal.label;
  } else if (railKey === 'bank_transfer' && matchedBank?.feeRule) {
    activeRule = matchedBank.feeRule;
    sourceLabelPrefix = matchedBank.label;
  } else if (paymentRailFeeRules?.[railKey]) {
    activeRule = paymentRailFeeRules[railKey];
    sourceLabelPrefix = PAYMENT_RAIL_LABELS[railKey].title;
  }

  if (activeRule) {
    return {
      feeAmount: calculateFeeFromRule(activeRule, order.totalAmount),
      sourceKind: 'configured_rule',
      rateHint: `${sourceLabelPrefix} (${formatFeeRuleSummary(activeRule, formatFlatFn)})`,
      matchedSourceName: sourceLabelPrefix,
    };
  }

  // Fallback to recorded posFee or system rail default
  const fallbackFee =
    typeof order.posFee === 'number' && Number.isFinite(order.posFee)
      ? roundCurrency2(order.posFee)
      : resolveRailProcessingFee(order.paymentMethod, order.totalAmount, order.splitLegs);

  const meta = formatPaymentRailLabel(order.paymentMethod);
  return {
    feeAmount: fallbackFee,
    sourceKind: 'configured_rule',
    rateHint: meta.rateHint,
  };
}

export function formatPaymentRailLabel(paymentMethod: string): {
  channelLabel: string;
  rateHint: string;
  accountName: string;
} {
  switch (paymentMethod) {
    case 'moniepoint_pos':
      return {
        channelLabel: 'Moniepoint POS',
        rateHint: '0.5% POS Switch (cap ₦1,000)',
        accountName: 'Moniepoint MFB',
      };
    case 'opay_pos':
      return {
        channelLabel: 'OPay POS',
        rateHint: '0.5% POS Switch (cap ₦1,000)',
        accountName: 'OPay Merchant',
      };
    case 'bank_transfer':
      return {
        channelLabel: 'Bank Transfer (NIP)',
        rateHint: 'CBN NIP Stamp Duty',
        accountName: 'Primary Bank Account',
      };
    case 'split':
      return {
        channelLabel: 'Split Tender (POS + Transfer)',
        rateHint: 'Combined rail charges',
        accountName: 'Card Settlement Account',
      };
    case 'stripe_card':
      return {
        channelLabel: 'Card Gateway',
        rateHint: '2.9% + fixed card fee',
        accountName: 'Card Settlement Account',
      };
    case 'mpesa_stk':
      return {
        channelLabel: 'M-Pesa Paybill / STK',
        rateHint: 'Mobile money tariff',
        accountName: 'Card Settlement Account',
      };
    case 'mtn_momo':
      return {
        channelLabel: 'MTN MoMo',
        rateHint: 'Mobile money tariff',
        accountName: 'Card Settlement Account',
      };
    default:
      return {
        channelLabel: paymentMethod.replace(/_/g, ' ').toUpperCase(),
        rateHint: 'Payment rail charge',
        accountName: 'Card Settlement Account',
      };
  }
}

/**
 * Identifies operating expense records that represent Bank / PSP settlement fees or bank charges
 * so they are reported under Card & Bank Fees rather than double-subtracted in Operating Expenses.
 */
export function isCardAndBankFeeExpense(
  expense: Pick<OperatingExpense, 'category' | 'customCategory'>
): boolean {
  const combined = `${expense.category || ''} ${expense.customCategory || ''}`.toLowerCase();
  return (
    combined.includes('bank & psp settlement fee') ||
    combined.includes('bank charges') ||
    combined.includes('stamp duty') ||
    combined.includes('card & bank fee') ||
    combined.includes('payment processing fee')
  );
}

function normalizeRef(value?: string): string {
  return (value || '').trim().toUpperCase();
}

/**
 * Computes exact, reconcilable Bookkeeping P&L totals and item-level Card & Bank Fee attribution.
 * Guarantees:
 *   grossProfit = roundCurrency2(grossRevenue - cogs)
 *   cardAndBankFees = roundCurrency2(sum(feeBreakdown.feeAmount))
 *   netProfit = roundCurrency2(grossProfit - cardAndBankFees - operatingExpenses)
 */
export function computeBookkeepingPnlSummary(params: {
  orders: Order[];
  expenses: OperatingExpense[];
  ledgerEntries?: LedgerEntry[];
  bankAccounts?: BankAccount[];
  posTerminals?: POSTerminal[];
  paymentRailFeeRules?: Partial<Record<PaymentRailFeeKey, ProcessingFeeRule>>;
  formatFlatFn?: (amount: number) => string;
}): BookkeepingPnlSummary {
  const {
    orders,
    expenses,
    ledgerEntries = [],
    bankAccounts = [],
    posTerminals = [],
    paymentRailFeeRules,
    formatFlatFn,
  } = params;

  const activeOrders = orders.filter(
    (o) => o.status !== 'voided' && o.refundStatus !== 'voided'
  );

  const grossRevenue = roundCurrency2(
    activeOrders.reduce(
      (sum, o) => sum + Math.max(0, (o.totalAmount || 0) - (o.giftCardLiabilitySold || 0)),
      0
    )
  );

  const cogs = roundCurrency2(
    activeOrders.reduce((sum, o) => sum + Math.max(0, o.cogsAmount || 0), 0)
  );

  const grossProfit = roundCurrency2(grossRevenue - cogs);

  const feeBreakdown: CardAndBankFeeItem[] = [];
  const coveredOrderRefs = new Set<string>();
  const coveredExpenseRefs = new Set<string>();

  // 1. Payment-rail fees from completed non-voided POS & Storefront orders
  for (const order of activeOrders) {
    const receiptNorm = normalizeRef(order.receiptNumber);
    if (receiptNorm) {
      coveredOrderRefs.add(receiptNorm);
      coveredOrderRefs.add(`FEE-${receiptNorm}`);
    }

    const resolved = resolveConfiguredOrderFee({
      order,
      bankAccounts,
      posTerminals,
      paymentRailFeeRules,
      formatFlatFn,
    });
    const feeAmount = roundCurrency2(resolved.feeAmount);
    if (feeAmount <= 0) continue;

    const meta = formatPaymentRailLabel(order.paymentMethod);

    feeBreakdown.push({
      id: `fee-order-${order.id}`,
      date: order.createdAt || Date.now(),
      refId: order.receiptNumber || order.id,
      ledgerRefId: order.receiptNumber ? `FEE-${order.receiptNumber}` : `FEE-${order.id}`,
      sourceType: 'pos_rail',
      feeSourceKind: resolved.sourceKind,
      sourceLabel: `${meta.channelLabel} Processing Fee`,
      channelOrAccount: resolved.matchedSourceName || meta.channelLabel,
      feeRateHint: resolved.rateHint,
      grossOrderAmount: roundCurrency2(order.totalAmount || 0),
      feeAmount,
      orderId: order.id,
      isEditable: true,
    });
  }

  // 2. Bank Reconciliation PSP settlement variances & bank charge vouchers
  const feeExpenses: OperatingExpense[] = [];
  const storeOperatingExpenses: OperatingExpense[] = [];

  for (const expense of expenses) {
    if (isCardAndBankFeeExpense(expense)) {
      feeExpenses.push(expense);
    } else {
      storeOperatingExpenses.push(expense);
    }
  }

  for (const exp of feeExpenses) {
    const feeAmount = roundCurrency2(exp.amount || 0);
    if (feeAmount <= 0) continue;

    const expRef = exp.receiptNumber || exp.id;
    const normExpRef = normalizeRef(expRef);
    if (normExpRef) {
      coveredExpenseRefs.add(normExpRef);
      coveredExpenseRefs.add(`FEE-${normExpRef}`);
    }

    feeBreakdown.push({
      id: `fee-exp-${exp.id}`,
      date: exp.date || Date.now(),
      refId: expRef,
      ledgerRefId: expRef.startsWith('FEE-') ? expRef : `FEE-${expRef}`,
      sourceType: 'bank_reconciliation',
      feeSourceKind: 'reconciled_entry',
      sourceLabel: exp.customCategory || exp.category || 'Bank & PSP Settlement Fee',
      channelOrAccount: exp.accountPaidFrom || 'Primary Bank Account',
      feeRateHint: exp.beneficiary ? `Settled via ${exp.beneficiary}` : 'Bank statement variance',
      feeAmount,
      expenseId: exp.id,
      isEditable: true,
    });
  }

  // 3. Standalone General Ledger fee entries (exclude auto duplicates tied to orders or bank expenses)
  for (const entry of ledgerEntries) {
    if (entry.type !== 'pos_fee') continue;
    const feeAmount = roundCurrency2(entry.debit || 0);
    if (feeAmount <= 0) continue;

    const isExplicitManual = entry.feeSource === 'manual_entry';
    const normRef = normalizeRef(entry.refId);
    const matchesOrderRef =
      !isExplicitManual &&
      ((normRef && coveredOrderRefs.has(normRef)) ||
        Array.from(coveredOrderRefs).some(
          (ref) => !ref.startsWith('FEE-') && entry.description?.toUpperCase().includes(`(${ref})`)
        ));
    const matchesExpenseRef =
      !isExplicitManual &&
      ((normRef && coveredExpenseRefs.has(normRef)) ||
        Array.from(coveredExpenseRefs).some(
          (ref) => !ref.startsWith('FEE-') && entry.description?.toUpperCase().includes(ref)
        ));

    if (matchesOrderRef || matchesExpenseRef) continue;

    feeBreakdown.push({
      id: `fee-ledg-${entry.id}`,
      date: entry.date || Date.now(),
      refId: entry.refId || entry.id,
      ledgerRefId: entry.refId || entry.id,
      sourceType: 'bank_ledger',
      feeSourceKind: entry.feeSource || 'manual_entry',
      sourceLabel: entry.description || 'Manual / Bank Ledger Fee',
      channelOrAccount: entry.account || 'Primary Bank Account',
      feeRateHint:
        entry.feeSource === 'manual_entry'
          ? 'Manual fee adjustment'
          : 'Direct bank ledger charge',
      feeAmount,
      ledgerEntryId: entry.id,
      isEditable: true,
    });
  }

  // Sort newest first for clear drill-down inspection
  feeBreakdown.sort((a, b) => b.date - a.date);

  const posFeeItems = feeBreakdown.filter((item) => item.sourceType === 'pos_rail');
  const bankFeeItems = feeBreakdown.filter((item) => item.sourceType !== 'pos_rail');

  const posFeeSubtotal = roundCurrency2(
    posFeeItems.reduce((sum, item) => sum + item.feeAmount, 0)
  );
  const bankFeeSubtotal = roundCurrency2(
    bankFeeItems.reduce((sum, item) => sum + item.feeAmount, 0)
  );
  const posFees = roundCurrency2(posFeeSubtotal + bankFeeSubtotal);

  const operatingExpenses = roundCurrency2(
    storeOperatingExpenses.reduce((sum, e) => sum + (e.amount || 0), 0)
  );

  const netProfit = roundCurrency2(grossProfit - posFees - operatingExpenses);

  const configuredRuleFeeCount = feeBreakdown.filter(
    (item) => item.feeSourceKind === 'configured_rule'
  ).length;
  const manualOrReconciledFeeCount = feeBreakdown.filter(
    (item) => item.feeSourceKind !== 'configured_rule'
  ).length;

  let kpiSourceLabel = 'No fee entries';
  if (configuredRuleFeeCount > 0 && manualOrReconciledFeeCount > 0) {
    kpiSourceLabel = 'Configured rules · Manual entries';
  } else if (configuredRuleFeeCount > 0) {
    kpiSourceLabel = 'Configured rail rules';
  } else if (manualOrReconciledFeeCount > 0) {
    kpiSourceLabel = 'Manual / reconciled entries';
  }

  return {
    grossRevenue,
    cogs,
    grossProfit,
    posFees,
    cardAndBankFees: posFees,
    operatingExpenses,
    netProfit,
    feeBreakdown,
    posFeeCount: posFeeItems.length,
    bankFeeCount: bankFeeItems.length,
    posFeeSubtotal,
    bankFeeSubtotal,
    configuredRuleFeeCount,
    manualOrReconciledFeeCount,
    kpiSourceLabel,
  };
}

/**
 * Ensures General Ledger -> Card & Bank Fees strictly mirrors the resolved configured rules,
 * manual overrides, and reconciled bank charges without stale duplicates.
 */
export function buildReconciledLedgerEntries(
  ledgerEntries: LedgerEntry[],
  feeBreakdown: CardAndBankFeeItem[],
  orders: Order[] = []
): LedgerEntry[] {
  const activeOrderRefs = new Set(
    orders
      .filter((o) => o.status !== 'voided' && o.refundStatus !== 'voided')
      .map((o) => normalizeRef(o.receiptNumber))
      .filter(Boolean)
  );

  // Keep non-fee rows plus explicit manual fee rows; re-project order/reconciled fees cleanly
  const feeItemByLedgerRef = new Map<string, CardAndBankFeeItem>();
  for (const item of feeBreakdown) {
    feeItemByLedgerRef.set(normalizeRef(item.ledgerRefId), item);
    feeItemByLedgerRef.set(normalizeRef(item.refId), item);
  }

  const keptEntries: LedgerEntry[] = [];
  const coveredBreakdownIds = new Set<string>();

  for (const entry of ledgerEntries) {
    if (entry.type !== 'pos_fee') {
      keptEntries.push(entry);
      continue;
    }

    if (entry.feeSource === 'manual_entry') {
      const matched = feeBreakdown.find((i) => i.ledgerEntryId === entry.id);
      if (matched) coveredBreakdownIds.add(matched.id);
      keptEntries.push(entry);
      continue;
    }

    const normRef = normalizeRef(entry.refId);
    const matchedItem =
      feeItemByLedgerRef.get(normRef) ||
      feeBreakdown.find(
        (i) =>
          i.refId && entry.description?.toUpperCase().includes(`(${normalizeRef(i.refId)})`)
      );

    if (matchedItem) {
      coveredBreakdownIds.add(matchedItem.id);
      keptEntries.push({
        ...entry,
        debit: matchedItem.feeAmount,
        description: `${matchedItem.sourceLabel} (${matchedItem.refId})`,
        feeSource: matchedItem.feeSourceKind,
      });
      continue;
    }

    // If an auto-generated fee row belonged to an active order whose fee rule was set to 0%, drop the stale ₦ row
    const bareRef = normRef.startsWith('FEE-') ? normRef.slice(4) : normRef;
    const isStaleZeroOrderFee =
      activeOrderRefs.has(bareRef) ||
      Array.from(activeOrderRefs).some((ref) =>
        entry.description?.toUpperCase().includes(`(${ref})`)
      );
    if (!isStaleZeroOrderFee) {
      keptEntries.push(entry);
    }
  }

  let runningNetAnchor =
    keptEntries.length > 0 ? keptEntries[0].netBalance : 1300000;

  for (const item of feeBreakdown) {
    if (coveredBreakdownIds.has(item.id)) continue;

    runningNetAnchor = roundCurrency2(runningNetAnchor - item.feeAmount);
    const accountLabel =
      item.channelOrAccount === 'Moniepoint POS'
        ? 'Moniepoint MFB'
        : item.channelOrAccount === 'OPay POS'
        ? 'OPay Merchant'
        : item.channelOrAccount === 'Bank Transfer (NIP)'
        ? 'Primary Bank Account'
        : item.channelOrAccount || 'Card Settlement Account';

    keptEntries.push({
      id: `ledg-proj-${item.id}`,
      date: item.date,
      refId: item.ledgerRefId,
      description: `${item.sourceLabel} (${item.refId})`,
      account: accountLabel,
      type: 'pos_fee',
      debit: item.feeAmount,
      credit: 0,
      netBalance: runningNetAnchor,
      feeSource: item.feeSourceKind,
    });
  }

  return keptEntries.sort((a, b) => b.date - a.date);
}
