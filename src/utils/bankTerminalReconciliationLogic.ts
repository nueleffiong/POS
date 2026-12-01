import type {
  BankAccount,
  BusinessVerticalType,
  CashierShift,
  Order,
  POSReceiptReconciliationMeta,
  POSTerminal,
  PaymentMethod,
  StaffMember,
} from '../types/paysync';

/**
 * Strict vertical visibility rules for POS Register Terminal.
 */
export function shouldShowQsrOrderTypes(vertical: BusinessVerticalType | string): boolean {
  return vertical === 'qsr_eatery' || vertical === 'qsr_restaurant';
}

export function shouldShowPharmacyRx(vertical: BusinessVerticalType | string): boolean {
  return vertical === 'pharmacy';
}

/**
 * Deduplicate category chips cleanly so overlapping category names (e.g.
 * "Beverages & Drinks" alongside "Beverages & Pantry" or case duplicates)
 * never clutter or clip the POS filter bar.
 */
export function deduplicatePosCategories(
  customCategories: string[],
  productCategories: string[]
): string[] {
  const raw = [...(customCategories || []), ...(productCategories || [])]
    .map((c) => (c || '').trim())
    .filter((c) => c.length > 0 && c.toLowerCase() !== 'all');

  const seenExact = new Set<string>();
  const seenPrimaryToken = new Map<string, string>();
  const result: string[] = [];

  for (const label of raw) {
    const normalized = label.toLowerCase().replace(/\s+/g, ' ');
    if (seenExact.has(normalized)) continue;

    // Extract leading word/stem before '&' or '/' to prevent near-duplicate pairs
    // such as "Beverages & Drinks" and "Beverages & Pantry" appearing side by side.
    const primarySegment = normalized.split(/[&/]/)[0].trim();
    const isCompound = normalized.includes('&') || normalized.includes('/');
    if (isCompound && primarySegment.length >= 5 && seenPrimaryToken.has(primarySegment)) {
      continue;
    }

    seenExact.add(normalized);
    if (primarySegment.length >= 5 && !seenPrimaryToken.has(primarySegment)) {
      seenPrimaryToken.set(primarySegment, label);
    }
    result.push(label);
  }

  return ['All', ...result];
}

/**
 * Resolve a cashier's default Transfer Bank Account and Physical POS Machine
 * strictly within the active branch (falling back to branch default / active account).
 */
export function resolveCashierDefaultSettlement(params: {
  staffMember?: StaffMember | null;
  bankAccounts: BankAccount[];
  posTerminals: POSTerminal[];
  branchId: string;
}): {
  bankAccount: BankAccount | null;
  posTerminal: POSTerminal | null;
} {
  const { staffMember, bankAccounts, posTerminals, branchId } = params;

  const activeBranchAccounts = bankAccounts.filter(
    (acc) => acc.active && (branchId === 'all' || acc.branchId === branchId)
  );
  const fallbackAccounts = activeBranchAccounts.length > 0
    ? activeBranchAccounts
    : bankAccounts.filter((acc) => acc.active);

  let bankAccount: BankAccount | null = null;
  if (staffMember?.defaultBankAccountId) {
    bankAccount =
      fallbackAccounts.find((a) => a.id === staffMember.defaultBankAccountId) || null;
  }
  if (!bankAccount) {
    bankAccount =
      fallbackAccounts.find((a) => a.isDefaultForTransfers) ||
      fallbackAccounts[0] ||
      null;
  }

  const activeBranchTerminals = posTerminals.filter(
    (term) => term.active && (branchId === 'all' || term.branchId === branchId)
  );
  const fallbackTerminals = activeBranchTerminals.length > 0
    ? activeBranchTerminals
    : posTerminals.filter((term) => term.active);

  let posTerminal: POSTerminal | null = null;
  if (staffMember?.defaultPosTerminalId) {
    posTerminal =
      fallbackTerminals.find((t) => t.id === staffMember.defaultPosTerminalId) || null;
  }
  if (!posTerminal && staffMember?.id) {
    posTerminal =
      fallbackTerminals.find((t) => t.defaultCashierId === staffMember.id) || null;
  }

  return { bankAccount, posTerminal };
}

/**
 * Stamp structured reconciliation metadata onto every Transfer, Card / POS, or Split Pay receipt.
 */
export function buildReceiptReconciliationMeta(params: {
  paymentMethod: PaymentMethod | 'split';
  bankAccount?: BankAccount | null;
  posTerminal?: POSTerminal | null;
  transferRef?: string;
}): POSReceiptReconciliationMeta | undefined {
  const { paymentMethod, bankAccount, posTerminal, transferRef } = params;

  const isTransfer =
    paymentMethod === 'bank_transfer' ||
    paymentMethod === 'nibss_transfer' ||
    paymentMethod === 'squad_transfer' ||
    paymentMethod === 'wire_ach';
  const isCardPos =
    paymentMethod === 'moniepoint_pos' ||
    paymentMethod === 'opay_pos' ||
    paymentMethod === 'squad_pos' ||
    paymentMethod === 'stripe_card';
  const isSplit = paymentMethod === 'split' || paymentMethod === 'part_payment_credit';

  if (!isTransfer && !isCardPos && !isSplit) {
    return undefined;
  }

  const meta: POSReceiptReconciliationMeta = {};
  if (bankAccount) {
    meta.bankAccountId = bankAccount.id;
    meta.bankName = bankAccount.bankName;
    meta.accountNumber = bankAccount.accountNumber;
  }
  if ((isCardPos || isSplit) && posTerminal) {
    meta.posTerminalId = posTerminal.id;
    meta.posTerminalLabel = posTerminal.label;
    meta.posTerminalCode = posTerminal.terminalId;
  }
  if (transferRef && transferRef.trim()) {
    meta.transferRef = transferRef.trim();
  }

  return Object.keys(meta).length > 0 ? meta : undefined;
}

/**
 * Format compact 1-line settlement pill for the POS toolbar (e.g. "Moniepoint ···9104 · POS #1").
 */
export function formatShiftSettlementPill(params: {
  shift?: CashierShift | null;
  fallbackAccount?: BankAccount | null;
  fallbackTerminal?: POSTerminal | null;
}): string {
  const { shift, fallbackAccount, fallbackTerminal } = params;
  const bankLabel = shift?.assignedBankLabel || fallbackAccount?.bankName || '';
  const acctNum = shift?.assignedBankAccountNumber || fallbackAccount?.accountNumber || '';
  const last4 = acctNum.replace(/\s+/g, '').slice(-4);
  const shortBank = bankLabel
    ? `${bankLabel.split(' ')[0]}${last4 ? ` ···${last4}` : ''}`
    : 'No Bank Set';

  const termLabel = shift?.assignedPosTerminalLabel || fallbackTerminal?.label || '';
  if (termLabel) {
    const shortTerm = termLabel.length > 18 ? `${termLabel.slice(0, 16)}…` : termLabel;
    return `${shortBank} · ${shortTerm}`;
  }
  return `${shortBank} · Transfer Only`;
}

export interface PosReconciliationRow {
  orderId: string;
  receiptNumber: string;
  createdAt: number;
  cashierName: string;
  paymentChannel: 'Transfer' | 'Card / POS' | 'Split';
  bankAccountId?: string;
  bankAccountLabel: string;
  bankAccountNumber?: string;
  posTerminalId?: string;
  posTerminalLabel: string;
  posTerminalCode?: string;
  transferRef?: string;
  expectedPosAmount: number;
  bankCreditedAmount: number;
  variance: number;
  status: 'matched' | 'pending_credit' | 'fee_deducted';
}

export interface PosReconciliationBreakdown {
  rows: PosReconciliationRow[];
  totalExpectedPos: number;
  totalTransferExpected: number;
  totalCardPosExpected: number;
  totalBankCredited: number;
  totalVariance: number;
  matchedCount: number;
  pendingCount: number;
}

/**
 * Filter & summarize POS Transfer / Card / Split sales by Bank Account, POS Terminal, and Cashier
 * for end-of-day reconciliation.
 */
export function filterAndSummarizePosSalesForReconciliation(params: {
  orders: Order[];
  bankAccounts: BankAccount[];
  posTerminals: POSTerminal[];
  bankAccountId: string; // 'all' or specific id
  posTerminalId: string; // 'all' or specific id
  cashierName: string; // 'all' or exact cashier name
}): PosReconciliationBreakdown {
  const { orders, bankAccounts, posTerminals, bankAccountId, posTerminalId, cashierName } = params;

  const accountMap = new Map(bankAccounts.map((a) => [a.id, a]));
  const terminalMap = new Map(posTerminals.map((t) => [t.id, t]));
  const defaultAccount =
    bankAccounts.find((a) => a.isDefaultForTransfers && a.active) || bankAccounts[0];

  const rows: PosReconciliationRow[] = [];

  for (const order of orders) {
    if (order.status === 'voided' || order.refundStatus === 'voided') continue;

    const isTransfer =
      order.paymentMethod === 'bank_transfer' ||
      order.paymentMethod === 'nibss_transfer' ||
      order.paymentMethod === 'squad_transfer' ||
      order.paymentMethod === 'wire_ach';
    const isCardPos =
      order.paymentMethod === 'moniepoint_pos' ||
      order.paymentMethod === 'opay_pos' ||
      order.paymentMethod === 'squad_pos' ||
      order.paymentMethod === 'stripe_card';
    const isSplit = order.paymentMethod === 'split';

    if (!isTransfer && !isCardPos && !isSplit) continue;

    const meta = order.reconciliationMeta;
    const matchedTerm =
      (meta?.posTerminalId ? terminalMap.get(meta.posTerminalId) : undefined) ||
      posTerminals.find(
        (t) =>
          (meta?.posTerminalCode && t.terminalId === meta.posTerminalCode) ||
          (order.terminalId && t.terminalId === order.terminalId)
      );

    const matchedAccount =
      (meta?.bankAccountId ? accountMap.get(meta.bankAccountId) : undefined) ||
      (matchedTerm ? accountMap.get(matchedTerm.settlementBankAccountId) : undefined) ||
      bankAccounts.find(
        (a) =>
          (meta?.accountNumber && a.accountNumber === meta.accountNumber) ||
          (order.assignedBankAccountNumber && a.accountNumber === order.assignedBankAccountNumber)
      ) ||
      defaultAccount;

    const resolvedAccountId = meta?.bankAccountId || matchedAccount?.id;
    const resolvedTerminalId = meta?.posTerminalId || matchedTerm?.id;

    if (bankAccountId !== 'all' && resolvedAccountId !== bankAccountId) continue;
    if (posTerminalId !== 'all' && resolvedTerminalId !== posTerminalId) continue;
    if (
      cashierName !== 'all' &&
      (order.cashierName || '').trim().toLowerCase() !== cashierName.trim().toLowerCase()
    ) {
      continue;
    }

    const expected = Number(order.totalAmount) || 0;
    const isUnmatched = order.auditFlag === 'unmatched_transfer' || order.status === 'pending';
    const credited = isUnmatched ? 0 : Number(order.netSettlement ?? expected);
    const variance = Number((credited - expected).toFixed(2));
    const status: PosReconciliationRow['status'] = isUnmatched
      ? 'pending_credit'
      : variance < 0
      ? 'fee_deducted'
      : 'matched';

    rows.push({
      orderId: order.id,
      receiptNumber: order.receiptNumber,
      createdAt: order.createdAt,
      cashierName: order.cashierName || 'Cashier',
      paymentChannel: isTransfer ? 'Transfer' : isCardPos ? 'Card / POS' : 'Split',
      bankAccountId: resolvedAccountId,
      bankAccountLabel:
        matchedAccount?.label ||
        meta?.bankName ||
        order.assignedBankName ||
        'Primary Bank Account',
      bankAccountNumber:
        meta?.accountNumber || matchedAccount?.accountNumber || order.assignedBankAccountNumber,
      posTerminalId: resolvedTerminalId,
      posTerminalLabel:
        meta?.posTerminalLabel ||
        matchedTerm?.label ||
        (isCardPos ? order.terminalIdentifier || order.terminalId || 'POS Machine' : '—'),
      posTerminalCode:
        meta?.posTerminalCode || matchedTerm?.terminalId || (isCardPos ? order.terminalId : undefined),
      transferRef: meta?.transferRef || order.webhookReference || order.rrn,
      expectedPosAmount: expected,
      bankCreditedAmount: credited,
      variance,
      status,
    });
  }

  let totalExpectedPos = 0;
  let totalTransferExpected = 0;
  let totalCardPosExpected = 0;
  let totalBankCredited = 0;
  let matchedCount = 0;
  let pendingCount = 0;

  for (const r of rows) {
    totalExpectedPos += r.expectedPosAmount;
    if (r.paymentChannel === 'Transfer') totalTransferExpected += r.expectedPosAmount;
    if (r.paymentChannel === 'Card / POS') totalCardPosExpected += r.expectedPosAmount;
    totalBankCredited += r.bankCreditedAmount;
    if (r.status === 'pending_credit') pendingCount += 1;
    else matchedCount += 1;
  }

  return {
    rows,
    totalExpectedPos: Number(totalExpectedPos.toFixed(2)),
    totalTransferExpected: Number(totalTransferExpected.toFixed(2)),
    totalCardPosExpected: Number(totalCardPosExpected.toFixed(2)),
    totalBankCredited: Number(totalBankCredited.toFixed(2)),
    totalVariance: Number((totalBankCredited - totalExpectedPos).toFixed(2)),
    matchedCount,
    pendingCount,
  };
}
