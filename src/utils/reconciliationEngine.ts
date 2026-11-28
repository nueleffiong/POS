import {
  BankSource,
  BankStatementLine,
  CustomerDebt,
  MissingBankCreditFlag,
  OperatingExpense,
  Order,
  ReconciliationRun,
  ReconciliationRunSummary,
} from '../types/paysync';

// ============================================================================
// INTEGER MINOR-UNIT (KOBO) ARITHMETIC — ZERO FLOATING POINT DRIFT
// ============================================================================

export function toKobo(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined || amount === '') return 0;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) return 0;
    return Math.round(amount * 100);
  }
  const cleaned = String(amount)
    .replace(/[₦$€£,\s]/g, '')
    .replace(/^(NGN|KES|GHS|ZAR|USD|EUR|GBP)/i, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '--') return 0;
  const isParenNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
  const numericStr = isParenNegative ? `-${cleaned.slice(1, -1)}` : cleaned;
  const parsed = Number(numericStr);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

export function fromKobo(kobo: number): number {
  return Math.round(kobo) / 100;
}

export function toIsoDate(input: string | number | Date | null | undefined): string {
  if (input === null || input === undefined || input === '') {
    return new Date().toISOString().slice(0, 10);
  }
  if (typeof input === 'number') {
    // Handle Excel serial date numbers (e.g., 45600) vs Unix ms timestamps
    if (input > 20000 && input < 80000) {
      const excelEpoch = Date.UTC(1899, 11, 30);
      return new Date(excelEpoch + input * 86400000).toISOString().slice(0, 10);
    }
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
  }
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? new Date().toISOString().slice(0, 10) : input.toISOString().slice(0, 10);
  }
  const raw = String(input).trim();
  // Already ISO YYYY-MM-DD
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY (Nigerian / UK bank statement standard)
  const dmyMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    let year = Number(dmyMatch[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

export function dateDiffDays(isoA: string, isoB: string): number {
  const a = Date.parse(`${toIsoDate(isoA)}T00:00:00Z`);
  const b = Date.parse(`${toIsoDate(isoB)}T00:00:00Z`);
  return Math.round((a - b) / 86400000);
}

export function detectBankSource(text: string): BankSource {
  const upper = (text || '').toUpperCase();
  if (upper.includes('MONIEPOINT')) return 'Moniepoint';
  if (upper.includes('OPAY')) return 'OPay';
  if (upper.includes('GTBANK') || upper.includes('GUARANTY') || upper.includes('GTCO')) return 'GTBank';
  if (upper.includes('ZENITH')) return 'Zenith';
  if (upper.includes('ACCESS')) return 'Access';
  if (upper.includes('PAYSTACK')) return 'Paystack';
  if (upper.includes('MONNIFY')) return 'Monnify';
  return 'Other';
}

// ============================================================================
// STAGE 1A: SHEET / CSV COLUMN AUTO-DETECTION & COLUMN MAPPER FALLBACK
// ============================================================================

export interface RawStatementRow {
  id?: string;
  date: string;
  valueDate?: string;
  narration: string;
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number | null;
}

export interface StatementColumnMapping {
  date: string;
  valueDate?: string;
  narration: string;
  reference?: string;
  debit: string;
  credit: string;
  runningBalance?: string;
}

export interface SheetParseResult {
  needsColumnMapping: boolean;
  headers: string[];
  previewRows: Record<string, unknown>[];
  suggestedMapping: Partial<StatementColumnMapping>;
  rows: RawStatementRow[];
  openingBalance: number;
  closingBalance: number;
}

const HEADER_MATCHERS = {
  date: ['trans date', 'transaction date', 'tx date', 'posting date', 'post date', 'date'],
  valueDate: ['value date', 'val date', 'settlement date'],
  narration: ['narration', 'description', 'remarks', 'details', 'memo', 'particulars', 'transaction details'],
  reference: ['session id', 'session_id', 'reference', 'ref', 'ref no', 'transaction ref', 'trans ref', 'rrn'],
  debit: ['debit', 'withdrawal', 'withdrawals', 'dr', 'money out', 'outflow', 'debit amount'],
  credit: ['credit', 'deposit', 'deposits', 'cr', 'money in', 'inflow', 'credit amount'],
  runningBalance: ['running balance', 'balance', 'closing balance', 'avail balance', 'ledger balance', 'bal'],
};

function findBestHeader(headers: string[], candidates: string[], exclude: Set<string>): string | undefined {
  const normalized = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase().replace(/[_\s]+/g, ' ') }));
  for (const cand of candidates) {
    const exact = normalized.find((h) => !exclude.has(h.raw) && h.norm === cand);
    if (exact) return exact.raw;
  }
  for (const cand of candidates) {
    const partial = normalized.find((h) => !exclude.has(h.raw) && h.norm.includes(cand));
    if (partial) return partial.raw;
  }
  return undefined;
}

export function parseBankStatementSheetRows(
  rawRows: Record<string, unknown>[],
  customMapping?: StatementColumnMapping
): SheetParseResult {
  if (!rawRows || rawRows.length === 0) {
    return {
      needsColumnMapping: false,
      headers: [],
      previewRows: [],
      suggestedMapping: {},
      rows: [],
      openingBalance: 0,
      closingBalance: 0,
    };
  }

  const headerSet = new Set<string>();
  for (const row of rawRows.slice(0, 15)) {
    Object.keys(row || {}).forEach((k) => {
      if (k && !k.startsWith('__EMPTY')) headerSet.add(k);
    });
  }
  const headers = Array.from(headerSet);

  const used = new Set<string>();
  const pick = (key: keyof typeof HEADER_MATCHERS) => {
    const match = findBestHeader(headers, HEADER_MATCHERS[key], used);
    if (match) used.add(match);
    return match;
  };

  const suggestedMapping: Partial<StatementColumnMapping> = customMapping
    ? { ...customMapping }
    : {
        date: pick('date'),
        valueDate: pick('valueDate'),
        narration: pick('narration'),
        reference: pick('reference'),
        debit: pick('debit'),
        credit: pick('credit'),
        runningBalance: pick('runningBalance'),
      };

  const activeMap = customMapping || suggestedMapping;
  const hasCoreColumns = Boolean(
    activeMap.date && activeMap.narration && activeMap.debit && activeMap.credit
  );

  if (!hasCoreColumns) {
    return {
      needsColumnMapping: true,
      headers,
      previewRows: rawRows.slice(0, 6),
      suggestedMapping,
      rows: [],
      openingBalance: 0,
      closingBalance: 0,
    };
  }

  const rows: RawStatementRow[] = [];
  rawRows.forEach((raw, idx) => {
    const narration = String(raw[activeMap.narration!] ?? '').trim();
    const debitKobo = Math.abs(toKobo(raw[activeMap.debit!] as any));
    const creditKobo = Math.abs(toKobo(raw[activeMap.credit!] as any));
    const hasBalanceCell =
      activeMap.runningBalance &&
      raw[activeMap.runningBalance] !== undefined &&
      raw[activeMap.runningBalance] !== null &&
      String(raw[activeMap.runningBalance]).trim() !== '';
    const runningBalance = hasBalanceCell
      ? fromKobo(toKobo(raw[activeMap.runningBalance!] as any))
      : null;

    // Skip empty trailing/header summary rows with no financial activity and no narration
    if (!narration && debitKobo === 0 && creditKobo === 0) return;
    if (/^(opening balance|balance b\/f|brought forward)$/i.test(narration) && debitKobo === 0 && creditKobo === 0) {
      return;
    }

    const dateIso = toIsoDate(raw[activeMap.date!] as any);
    const valueDateIso = activeMap.valueDate && raw[activeMap.valueDate]
      ? toIsoDate(raw[activeMap.valueDate] as any)
      : dateIso;
    const reference = activeMap.reference
      ? String(raw[activeMap.reference] ?? '').trim()
      : `REF-${idx + 1}`;

    rows.push({
      id: `row-${idx + 1}`,
      date: dateIso,
      valueDate: valueDateIso,
      narration: narration || 'Bank Entry',
      reference: reference || `REF-${idx + 1}`,
      debit: fromKobo(debitKobo),
      credit: fromKobo(creditKobo),
      runningBalance,
    });
  });

  // Infer opening & closing balances deterministically from running balances if present
  let openingBalance = 0;
  let closingBalance = 0;

  // Check if rawRows had an explicit Opening Balance row
  const explicitOpeningRow = rawRows.find((r) => {
    const narr = String(r[activeMap.narration!] ?? '').trim();
    return /^(opening balance|balance b\/f|brought forward)/i.test(narr);
  });

  if (explicitOpeningRow && activeMap.runningBalance && explicitOpeningRow[activeMap.runningBalance] !== undefined) {
    openingBalance = fromKobo(toKobo(explicitOpeningRow[activeMap.runningBalance] as any));
  } else if (rows.length > 0 && rows[0].runningBalance !== null) {
    const first = rows[0];
    openingBalance = fromKobo(toKobo(first.runningBalance) - toKobo(first.credit) + toKobo(first.debit));
  }

  if (rows.length > 0 && rows[rows.length - 1].runningBalance !== null) {
    closingBalance = rows[rows.length - 1].runningBalance!;
  } else {
    const totalCreditsKobo = rows.reduce((acc, r) => acc + toKobo(r.credit), 0);
    const totalDebitsKobo = rows.reduce((acc, r) => acc + toKobo(r.debit), 0);
    closingBalance = fromKobo(toKobo(openingBalance) + totalCreditsKobo - totalDebitsKobo);
  }

  return {
    needsColumnMapping: false,
    headers,
    previewRows: rawRows.slice(0, 6),
    suggestedMapping,
    rows,
    openingBalance,
    closingBalance,
  };
}

// ============================================================================
// STAGE 1B: MANDATORY DETERMINISTIC BALANCE INTEGRITY CHECK (GATE)
// ============================================================================

export interface BalanceVerificationResult {
  openingBalance: number;
  closingBalance: number;
  computedClosingBalance: number;
  driftAmount: number;
  balanceIntegrityPassed: boolean;
  brokenRowIds: string[];
  validatedRows: Array<
    RawStatementRow & {
      id: string;
      balanceContinuityValid: boolean;
      expectedRunningBalance: number | null;
    }
  >;
}

export function verifyStatementBalanceIntegrity(params: {
  openingBalance: number;
  closingBalance: number;
  rows: RawStatementRow[];
}): BalanceVerificationResult {
  const openingKobo = toKobo(params.openingBalance);
  const statedClosingKobo = toKobo(params.closingBalance);

  let runningKobo = openingKobo;
  let totalCreditsKobo = 0;
  let totalDebitsKobo = 0;
  const brokenRowIds: string[] = [];

  const validatedRows = params.rows.map((row, idx) => {
    const id = row.id || `stmt-row-${idx + 1}`;
    const creditKobo = Math.abs(toKobo(row.credit));
    const debitKobo = Math.abs(toKobo(row.debit));

    totalCreditsKobo += creditKobo;
    totalDebitsKobo += debitKobo;

    const expectedKobo = runningKobo + creditKobo - debitKobo;
    let balanceContinuityValid = true;

    if (row.runningBalance !== null && row.runningBalance !== undefined) {
      const actualRowBalanceKobo = toKobo(row.runningBalance);
      balanceContinuityValid = actualRowBalanceKobo === expectedKobo;
      if (!balanceContinuityValid) {
        brokenRowIds.push(id);
      }
      // Advance runningKobo using expectedKobo if valid, or actualRowBalanceKobo if row itself broke so subsequent rows aren't all cascade-flagged erroneously
      runningKobo = actualRowBalanceKobo;
    } else {
      runningKobo = expectedKobo;
    }

    return {
      ...row,
      id,
      debit: fromKobo(debitKobo),
      credit: fromKobo(creditKobo),
      balanceContinuityValid,
      expectedRunningBalance: fromKobo(expectedKobo),
    };
  });

  const computedClosingKobo = openingKobo + totalCreditsKobo - totalDebitsKobo;
  const driftKobo = computedClosingKobo - statedClosingKobo;
  const balanceIntegrityPassed = driftKobo === 0 && brokenRowIds.length === 0;

  return {
    openingBalance: fromKobo(openingKobo),
    closingBalance: fromKobo(statedClosingKobo),
    computedClosingBalance: fromKobo(computedClosingKobo),
    driftAmount: fromKobo(Math.abs(driftKobo)),
    balanceIntegrityPassed,
    brokenRowIds,
    validatedRows,
  };
}

// ============================================================================
// STAGE 2A: DETERMINISTIC DEBIT / BANK CHARGE NARRATION CLASSIFIER
// ============================================================================

export interface DebitNarrationClassification {
  vendorName: string;
  category: string;
  customCategory: string;
  hasVatInvoice: boolean;
  isBankCharge: boolean;
  aiClassified?: boolean;
}

export function classifyDebitNarrationDeterministically(narration: string): DebitNarrationClassification {
  const raw = (narration || '').trim();
  const upper = raw.toUpperCase();

  // 1. Bank charges, EMTL, Stamp Duty, SMS Alerts, NIP Fees
  if (
    /EMTL|ELECTRONIC MONEY TRANSFER LEVY|STAMP DUTY|SMS ALERT|NIP CHARGE|NIP FEE|TRANSFER FEE|COMMISSION ON TURNOVER|ACCT MAINT|ACCOUNT MAINT|CARD MAINT|VAT ON CHARGE|POS CHARGE|BANK CHARGE/.test(
      upper
    )
  ) {
    return {
      vendorName: upper.includes('EMTL') || upper.includes('LEVY')
        ? 'CBN / NIBSS EMTL Levy'
        : upper.includes('SMS')
        ? 'Bank SMS Alert Fee'
        : 'Bank & Transfer Charges',
      category: 'Others',
      customCategory: 'Bank Charges & Stamp Duty',
      hasVatInvoice: false,
      isBankCharge: true,
    };
  }

  // 2. Fuel / Diesel
  if (/DIESEL|TOTALENERGIES|MRS OIL|OANDO|ARDONVA|CONOIL|MOBIL|FUEL|AGO|PMS|GENERATOR/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Fuel / Diesel Station',
      category: 'Diesel / Generator Fuel',
      customCategory: '',
      hasVatInvoice: true,
      isBankCharge: false,
    };
  }

  // 3. Power / NEPA / DisCos
  if (/EKEDC|IKEDC|AEDC|PHED|IBEDC|EEDC|KAEDCO|NEPA|PREPAID METER|ELECTRICITY|POWER UTILITY/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Power Utility (DisCo)',
      category: 'NEPA / Power Utility',
      customCategory: '',
      hasVatInvoice: true,
      isBankCharge: false,
    };
  }

  // 4. Wholesale Supplier / Restock
  if (/DANGOTE|BUA|NESTLE|UNILEVER|PZ CUSSONS|NIGERIAN BREWERIES|RESTOCK|WHOLESALE|DISTRIBUTOR|SUPPLIER|DIST\//.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Wholesale Supplier',
      category: 'Others',
      customCategory: 'Supplier Restock',
      hasVatInvoice: true,
      isBankCharge: false,
    };
  }

  // 5. Salaries / Wages
  if (/SALARY|SALARIES|WAGES|PAYROLL|STAFF PAY/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Staff Payroll',
      category: 'Cashier & Staff Wages',
      customCategory: '',
      hasVatInvoice: false,
      isBankCharge: false,
    };
  }

  // 6. Store Rent / Plaza Levies
  if (/RENT|PLAZA|LANDLORD|SERVICE CHARGE|LAWMA|SECURITY/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Plaza / Facility Management',
      category: 'Store Rent & Plaza Levies',
      customCategory: '',
      hasVatInvoice: false,
      isBankCharge: false,
    };
  }

  // 7. Logistics / Delivery
  if (/GIG LOGISTICS|GIGL|DHL|FEDEX|DISPATCH|DELIVERY|WAYBILL|COURIER/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Logistics Partner',
      category: 'Logistics',
      customCategory: '',
      hasVatInvoice: true,
      isBankCharge: false,
    };
  }

  // 8. Packaging
  if (/NYLON|PACKAGING|CARTON|POLYBAG|THERMAL ROLL|RECEIPT ROLL/.test(upper)) {
    return {
      vendorName: extractVendorFromNarration(raw) || 'Packaging Supplier',
      category: 'Packaging & Nylon Bags',
      customCategory: '',
      hasVatInvoice: true,
      isBankCharge: false,
    };
  }

  return {
    vendorName: extractVendorFromNarration(raw) || 'Direct Bank Vendor',
    category: 'Others',
    customCategory: 'General Operating Expense',
    hasVatInvoice: false,
    isBankCharge: false,
  };
}

function extractVendorFromNarration(narration: string): string {
  const cleaned = narration.replace(/\s+/g, ' ').trim();
  const toMatch = cleaned.match(/(?:TRANSFER TO|TRF TO|TO)\s+([A-Za-z0-9\s.&'-]{3,40}?)(?:\/|-|$)/i);
  if (toMatch && toMatch[1]) {
    return toTitleCase(toMatch[1].trim());
  }
  const slashParts = cleaned
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p.length >= 3 && !/^(NIP|TRF|POS|WEB|MBT|PAY|RESTOCK|PAYMENT|TRANSFER)$/i.test(p));
  if (slashParts.length > 0) {
    return toTitleCase(slashParts[0].slice(0, 36));
  }
  return toTitleCase(cleaned.slice(0, 32));
}

function toTitleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ============================================================================
// STAGE 2B: 4-TIER DETERMINISTIC RECONCILIATION ENGINE + MISSING CREDITS RADAR
// ============================================================================

export function isNonCashEligibleOrder(order: Order): boolean {
  if (!order) return false;
  if (order.status === 'voided' || order.refundStatus === 'voided' || order.refundStatus === 'refunded') {
    return false;
  }
  if (order.paymentMethod === 'cash') return false;
  return toKobo(order.totalAmount) > 0;
}

function isPspBatchNarration(narration: string, reference: string): { isPsp: boolean; pspName: string } {
  const combined = `${narration} ${reference}`.toUpperCase();
  if (combined.includes('PAYSTACK')) return { isPsp: true, pspName: 'Paystack Settlement' };
  if (combined.includes('MONNIFY')) return { isPsp: true, pspName: 'Monnify Settlement' };
  if (combined.includes('FLUTTERWAVE')) return { isPsp: true, pspName: 'Flutterwave Settlement' };
  if (combined.includes('MONIEPOINT POS SETTLEMENT') || combined.includes('MONIEPOINT SETTLEMENT')) {
    return { isPsp: true, pspName: 'Moniepoint POS Settlement' };
  }
  if (combined.includes('SQUAD') && combined.includes('SETTLEMENT')) {
    return { isPsp: true, pspName: 'Squad GTCO Settlement' };
  }
  if (combined.includes('SETTLEMENT BATCH') || combined.includes('PSP SETTLEMENT')) {
    return { isPsp: true, pspName: 'PSP Batch Settlement' };
  }
  return { isPsp: false, pspName: '' };
}

function findMatchingPspBatch(
  creditKobo: number,
  lineDateIso: string,
  candidates: Order[]
): { orders: Order[]; grossKobo: number; varianceKobo: number } | null {
  // Filter orders within prior 72h to +24h window
  const eligible = candidates
    .filter((o) => {
      const diff = dateDiffDays(lineDateIso, toIsoDate(o.createdAt));
      return diff >= -1 && diff <= 3;
    })
    .slice(0, 14); // Bounded subset search for guaranteed sub-millisecond performance

  if (eligible.length === 0) return null;

  const isFeeValid = (grossKobo: number): boolean => {
    if (grossKobo <= creditKobo) return false;
    const variance = grossKobo - creditKobo;
    const minFee = Math.max(100, Math.round(grossKobo * 0.001)); // 0.1% min (at least ₦1)
    const maxFee = Math.round(grossKobo * 0.035) + 5000; // 3.5% + ₦50 EMTL
    return variance >= minFee && variance <= maxFee;
  };

  let best: { orders: Order[]; grossKobo: number; varianceKobo: number; score: number } | null = null;

  const evaluate = (subset: Order[]) => {
    const grossKobo = subset.reduce((s, o) => s + toKobo(o.totalAmount), 0);
    if (!isFeeValid(grossKobo)) return;
    const varianceKobo = grossKobo - creditKobo;
    // Prefer typical Nigerian PSP fee rate (~1.5% + ₦50) and multi-order batches
    const idealFee = Math.round(grossKobo * 0.015) + 5000;
    const distance = Math.abs(varianceKobo - idealFee);
    const multiOrderBonus = subset.length >= 2 ? 0 : 100000;
    const score = distance + multiOrderBonus;
    if (!best || score < best.score) {
      best = { orders: subset, grossKobo, varianceKobo, score };
    }
  };

  // Check singles, pairs, triples, and full eligible batch
  for (let i = 0; i < eligible.length; i++) {
    evaluate([eligible[i]]);
    for (let j = i + 1; j < eligible.length; j++) {
      evaluate([eligible[i], eligible[j]]);
      for (let k = j + 1; k < eligible.length; k++) {
        evaluate([eligible[i], eligible[j], eligible[k]]);
      }
    }
  }
  if (eligible.length >= 4) {
    evaluate(eligible);
  }

  const chosen = best as { orders: Order[]; grossKobo: number; varianceKobo: number; score: number } | null;
  return chosen ? { orders: chosen.orders, grossKobo: chosen.grossKobo, varianceKobo: chosen.varianceKobo } : null;
}

function matchDebtorByNarrationOrAmount(
  narration: string,
  creditKobo: number,
  debtors: CustomerDebt[]
): CustomerDebt | null {
  const activeDebtors = debtors.filter((d) => d.status !== 'cleared' && toKobo(d.balanceDue) > 0);
  if (activeDebtors.length === 0) return null;

  const normNarr = narration.toUpperCase();
  const digitsNarr = narration.replace(/\D/g, '');

  let bestDebtor: CustomerDebt | null = null;
  let bestScore = 0;

  for (const debtor of activeDebtors) {
    let score = 0;
    const nameTokens = debtor.customerName
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !['LTD', 'LIMITED', 'ENTERPRISE', 'ENTERPRISES', 'STORES', 'STORE', 'MALL', 'ALHAJI', 'CHIEF', 'MRS', 'MR'].includes(t));

    const matchedTokens = nameTokens.filter((token) => normNarr.includes(token));
    if (matchedTokens.length >= 2) score += 70;
    else if (matchedTokens.length === 1) score += 45;

    const debtorDigits = (debtor.phone || debtor.phoneNumber || '').replace(/\D/g, '');
    if (debtorDigits.length >= 7 && digitsNarr.includes(debtorDigits.slice(-7))) {
      score += 65;
    }

    if (toKobo(debtor.balanceDue) === creditKobo) {
      score += 50;
    } else if (creditKobo > 0 && creditKobo < toKobo(debtor.balanceDue) && matchedTokens.length >= 1) {
      score += 20;
    }

    if (score >= 45 && score > bestScore) {
      bestScore = score;
      bestDebtor = debtor;
    }
  }

  return bestDebtor;
}

export function recomputeReconciliationSummary(
  lines: BankStatementLine[],
  missingPosReceipts: MissingBankCreditFlag[]
): ReconciliationRunSummary {
  let matchedCount = 0;
  let feeVarianceCount = 0;
  let splitMatchedCount = 0;
  let unrecordedCreditsCount = 0;
  let unloggedDebitsCount = 0;
  let excludedCount = 0;

  let totalBankCreditsKobo = 0;
  let totalBankDebitsKobo = 0;
  let totalUnrecordedCreditsKobo = 0;
  let totalUnloggedDebitsKobo = 0;
  let totalFeeVariancesKobo = 0;
  let unresolvedLineExceptions = 0;

  for (const line of lines) {
    totalBankCreditsKobo += toKobo(line.credit);
    totalBankDebitsKobo += toKobo(line.debit);

    switch (line.matchStatus) {
      case 'matched':
        matchedCount++;
        break;
      case 'split_matched':
        splitMatchedCount++;
        break;
      case 'fee_variance':
        feeVarianceCount++;
        totalFeeVariancesKobo += toKobo(line.feeVarianceAmount || 0);
        if (!line.resolved) unresolvedLineExceptions++;
        break;
      case 'unrecorded_credit':
        unrecordedCreditsCount++;
        if (!line.resolved) {
          totalUnrecordedCreditsKobo += toKobo(line.credit);
          unresolvedLineExceptions++;
        }
        break;
      case 'unlogged_debit':
        unloggedDebitsCount++;
        if (!line.resolved) {
          totalUnloggedDebitsKobo += toKobo(line.debit);
          unresolvedLineExceptions++;
        }
        break;
      case 'excluded':
        excludedCount++;
        break;
    }
  }

  const openMissing = missingPosReceipts.filter((m) => m.status === 'open');
  const totalMissingCreditsKobo = openMissing.reduce((s, m) => s + toKobo(m.amount), 0);

  const reconciledLineCount = lines.filter(
    (l) =>
      l.matchStatus === 'matched' ||
      l.matchStatus === 'split_matched' ||
      l.matchStatus === 'excluded' ||
      Boolean(l.resolved)
  ).length;

  const totalDenominator = lines.length + openMissing.length;
  const matchRatePercent =
    totalDenominator === 0
      ? 100
      : Math.round((reconciledLineCount / totalDenominator) * 1000) / 10;

  return {
    totalLines: lines.length,
    matchedCount,
    feeVarianceCount,
    splitMatchedCount,
    unrecordedCreditsCount,
    unloggedDebitsCount,
    excludedCount,
    missingCreditsCount: missingPosReceipts.length,
    openMissingCreditsCount: openMissing.length,
    totalBankCredits: fromKobo(totalBankCreditsKobo),
    totalBankDebits: fromKobo(totalBankDebitsKobo),
    totalMissingCreditsAmount: fromKobo(totalMissingCreditsKobo),
    totalUnrecordedCreditsAmount: fromKobo(totalUnrecordedCreditsKobo),
    totalUnloggedDebitsAmount: fromKobo(totalUnloggedDebitsKobo),
    totalFeeVariancesAmount: fromKobo(totalFeeVariancesKobo),
    matchRatePercent,
    unresolvedExceptionsCount: unresolvedLineExceptions + openMissing.length,
  };
}

export interface RunReconciliationEngineInput {
  runId?: string;
  bankName: string;
  accountMasked: string;
  fileName: string;
  sourceFormat: ReconciliationRun['sourceFormat'];
  openingBalance: number;
  closingBalance: number;
  rows: RawStatementRow[];
  orders: Order[];
  expenses: OperatingExpense[];
  debtors: CustomerDebt[];
  aiClassifications?: Record<
    string,
    {
      vendorName: string;
      category: string;
      customCategory: string;
      hasVatInvoice: boolean;
    }
  >;
}

export function runFourTierReconciliationEngine(input: RunReconciliationEngineInput): ReconciliationRun {
  const runId = input.runId || `rec-${Date.now()}`;
  const bankSource = detectBankSource(input.bankName);

  // Stage 1: Mandatory Deterministic Balance Verification
  const verification = verifyStatementBalanceIntegrity({
    openingBalance: input.openingBalance,
    closingBalance: input.closingBalance,
    rows: input.rows,
  });

  const sortedDates = verification.validatedRows.map((r) => toIsoDate(r.date)).sort();
  const periodStart = sortedDates[0] || new Date().toISOString().slice(0, 10);
  const periodEnd = sortedDates[sortedDates.length - 1] || periodStart;

  const eligibleOrders = input.orders.filter(isNonCashEligibleOrder);
  const consumedOrderIds = new Set<string>();
  const consumedExpenseIds = new Set<string>();

  // Initialize normalized lines
  const lines: BankStatementLine[] = verification.validatedRows.map((row) => ({
    id: row.id,
    runId,
    date: toIsoDate(row.date),
    valueDate: toIsoDate(row.valueDate || row.date),
    narration: row.narration,
    reference: row.reference,
    debit: row.debit,
    credit: row.credit,
    runningBalance: row.runningBalance,
    bankSource,
    balanceContinuityValid: row.balanceContinuityValid,
    expectedRunningBalance: row.expectedRunningBalance,
    matchStatus: row.credit > 0 ? 'unrecorded_credit' : 'unlogged_debit',
    matchTier: 'unmatched',
    matchConfidence: 0,
    matchedOrderIds: [],
    resolved: false,
  }));

  // --------------------------------------------------------------------------
  // TIER 1: Exact Reference OR Exact Amount (±48h) against POS & Storefront
  // --------------------------------------------------------------------------
  // Pass 1A: Exact Reference + Exact Amount first
  for (const line of lines) {
    if (toKobo(line.credit) <= 0) continue;
    const creditKobo = toKobo(line.credit);
    const refUpper = `${line.reference} ${line.narration}`.toUpperCase();

    const exactRefOrder = eligibleOrders.find((order) => {
      if (consumedOrderIds.has(order.id)) return false;
      if (toKobo(order.totalAmount) !== creditKobo) return false;
      const refs = [order.sessionId, order.webhookReference, order.rrn, order.receiptNumber]
        .filter((r): r is string => Boolean(r && r.trim().length >= 5))
        .map((r) => r.trim().toUpperCase());
      return refs.some((r) => refUpper.includes(r));
    });

    if (exactRefOrder) {
      consumedOrderIds.add(exactRefOrder.id);
      line.matchStatus = 'matched';
      line.matchTier = 'tier_1_exact';
      line.matchConfidence = 100;
      line.matchedOrderIds = [exactRefOrder.id];
      line.resolved = true;
    }
  }

  // Pass 1B: Exact Amount within ±48h (excluding PSP settlement lines so Tier 2 handles net batches cleanly)
  for (const line of lines) {
    if (toKobo(line.credit) <= 0 || line.matchStatus === 'matched') continue;
    if (isPspBatchNarration(line.narration, line.reference).isPsp) continue;

    const creditKobo = toKobo(line.credit);
    const exactAmountOrder = eligibleOrders.find((order) => {
      if (consumedOrderIds.has(order.id)) return false;
      if (toKobo(order.totalAmount) !== creditKobo) return false;
      const dayDiff = Math.abs(dateDiffDays(line.date, toIsoDate(order.createdAt)));
      return dayDiff <= 2;
    });

    if (exactAmountOrder) {
      consumedOrderIds.add(exactAmountOrder.id);
      line.matchStatus = 'matched';
      line.matchTier = 'tier_1_exact';
      line.matchConfidence = 96;
      line.matchedOrderIds = [exactAmountOrder.id];
      line.resolved = true;
    }
  }

  // --------------------------------------------------------------------------
  // TIER 2: PSP Batch Settlement (Gross-to-Net Fee Variance Isolation)
  // --------------------------------------------------------------------------
  for (const line of lines) {
    if (toKobo(line.credit) <= 0 || line.matchStatus === 'matched') continue;
    const pspCheck = isPspBatchNarration(line.narration, line.reference);
    if (!pspCheck.isPsp) continue;

    const unconsumedOrders = eligibleOrders.filter((o) => !consumedOrderIds.has(o.id));
    const batch = findMatchingPspBatch(toKobo(line.credit), line.date, unconsumedOrders);
    if (batch) {
      batch.orders.forEach((o) => consumedOrderIds.add(o.id));
      line.matchStatus = 'fee_variance';
      line.matchTier = 'tier_2_psp_batch';
      line.matchConfidence = 92;
      line.matchedOrderIds = batch.orders.map((o) => o.id);
      line.grossBatchAmount = fromKobo(batch.grossKobo);
      line.feeVarianceAmount = fromKobo(batch.varianceKobo);
      line.suggestedAction = {
        type: 'post_fee',
        label: 'Post Fee to Expenses & Reconcile',
        vendorName: pspCheck.pspName,
        category: 'Others',
        customCategory: 'Bank & PSP Settlement Fees',
        hasVatInvoice: false,
      };
    }
  }

  // --------------------------------------------------------------------------
  // TIER 3A: Split Customer Transfers (2 Credits Same Day -> 1 POS Receipt)
  // --------------------------------------------------------------------------
  const unmatchedCreditIndices = lines
    .map((l, idx) => ({ l, idx }))
    .filter(({ l }) => toKobo(l.credit) > 0 && l.matchStatus === 'unrecorded_credit');

  const consumedSplitLineIds = new Set<string>();
  for (let i = 0; i < unmatchedCreditIndices.length; i++) {
    const a = unmatchedCreditIndices[i].l;
    if (consumedSplitLineIds.has(a.id)) continue;

    for (let j = i + 1; j < unmatchedCreditIndices.length; j++) {
      const b = unmatchedCreditIndices[j].l;
      if (consumedSplitLineIds.has(b.id)) continue;
      if (Math.abs(dateDiffDays(a.date, b.date)) > 1) continue;

      const combinedKobo = toKobo(a.credit) + toKobo(b.credit);
      const matchingOrder = eligibleOrders.find((order) => {
        if (consumedOrderIds.has(order.id)) return false;
        if (toKobo(order.totalAmount) !== combinedKobo) return false;
        return Math.abs(dateDiffDays(a.date, toIsoDate(order.createdAt))) <= 2;
      });

      if (matchingOrder) {
        consumedOrderIds.add(matchingOrder.id);
        consumedSplitLineIds.add(a.id);
        consumedSplitLineIds.add(b.id);

        for (const splitLine of [a, b]) {
          splitLine.matchStatus = 'split_matched';
          splitLine.matchTier = 'tier_3_split_or_debtor';
          splitLine.matchConfidence = 91;
          splitLine.matchedOrderIds = [matchingOrder.id];
          splitLine.resolved = true;
          splitLine.resolvedActionNote = `Split transfer pair matched to ${matchingOrder.receiptNumber}`;
        }
        break;
      }
    }
  }

  // --------------------------------------------------------------------------
  // TIER 3B: Agent 3 Debtor Recovery Match for Remaining Unrecorded Credits
  // --------------------------------------------------------------------------
  for (const line of lines) {
    if (toKobo(line.credit) <= 0 || line.matchStatus !== 'unrecorded_credit') continue;

    const matchedDebtor = matchDebtorByNarrationOrAmount(
      line.narration,
      toKobo(line.credit),
      input.debtors
    );

    if (matchedDebtor) {
      line.matchTier = 'tier_3_split_or_debtor';
      line.matchConfidence = 88;
      line.matchedDebtorId = matchedDebtor.id;
      line.suggestedAction = {
        type: 'apply_debtor',
        targetId: matchedDebtor.id,
        label: `Apply to Debtor: ${matchedDebtor.customerName}`,
      };
    } else {
      line.matchTier = 'unmatched';
      line.matchConfidence = 35;
      line.suggestedAction = {
        type: 'log_missed_sale',
        label: '+ Log Missed POS Sale',
      };
    }
  }

  // --------------------------------------------------------------------------
  // TIER 4: Outgoing Debits vs Record Expenses + Bank Charge / Supplier Parser
  // --------------------------------------------------------------------------
  for (const line of lines) {
    if (toKobo(line.debit) <= 0) continue;
    const debitKobo = toKobo(line.debit);

    const matchedExpense = input.expenses.find((exp) => {
      if (consumedExpenseIds.has(exp.id)) return false;
      if (toKobo(exp.amount) !== debitKobo) return false;
      const dayDiff = Math.abs(dateDiffDays(line.date, toIsoDate(exp.date)));
      return dayDiff <= 3;
    });

    if (matchedExpense) {
      consumedExpenseIds.add(matchedExpense.id);
      line.matchStatus = 'matched';
      line.matchTier = 'tier_4_expense';
      line.matchConfidence = 95;
      line.matchedExpenseId = matchedExpense.id;
      line.resolved = true;
      continue;
    }

    const aiOverride = input.aiClassifications?.[line.id];
    const deterministicClass = classifyDebitNarrationDeterministically(line.narration);

    const vendorName = aiOverride?.vendorName || deterministicClass.vendorName;
    const category = aiOverride?.category || deterministicClass.category;
    const customCategory = aiOverride?.customCategory ?? deterministicClass.customCategory;
    const hasVatInvoice =
      aiOverride !== undefined ? aiOverride.hasVatInvoice : deterministicClass.hasVatInvoice;

    line.matchStatus = 'unlogged_debit';
    line.matchTier = 'unmatched';
    line.matchConfidence = deterministicClass.isBankCharge ? 94 : aiOverride ? 86 : 78;
    line.suggestedAction = {
      type: 'post_expense',
      label: 'Post to Record Expenses',
      vendorName,
      category,
      customCategory,
      hasVatInvoice,
      aiClassified: Boolean(aiOverride),
    };
  }

  // --------------------------------------------------------------------------
  // REVERSE PASS: Missing Bank Credits Radar (Fake Alert / Unsettled Transfer)
  // --------------------------------------------------------------------------
  const missingPosReceipts: MissingBankCreditFlag[] = eligibleOrders
    .filter((order) => {
      if (consumedOrderIds.has(order.id)) return false;
      const orderDateIso = toIsoDate(order.createdAt);
      return orderDateIso >= periodStart && orderDateIso <= periodEnd;
    })
    .map((order) => ({
      id: `miss-${order.id}`,
      orderId: order.id,
      receiptNumber: order.receiptNumber,
      createdAt: order.createdAt,
      amount: order.totalAmount,
      paymentMethod: order.paymentMethod,
      cashierName: order.cashierName || 'Floor Cashier',
      customerName: order.customerDetails?.fullName || order.customerName || 'Walk-In Customer',
      reference: order.sessionId || order.webhookReference || order.rrn || order.receiptNumber,
      channel: order.channel || 'mbite_pos',
      status: 'open',
    }));

  const summary = recomputeReconciliationSummary(lines, missingPosReceipts);

  return {
    id: runId,
    bankName: input.bankName,
    bankSource,
    accountMasked: input.accountMasked,
    fileName: input.fileName,
    sourceFormat: input.sourceFormat,
    periodStart,
    periodEnd,
    openingBalance: verification.openingBalance,
    closingBalance: verification.closingBalance,
    computedClosingBalance: verification.computedClosingBalance,
    balanceIntegrityPassed: verification.balanceIntegrityPassed,
    driftAmount: verification.driftAmount,
    lines,
    missingPosReceipts,
    status: !verification.balanceIntegrityPassed
      ? 'draft'
      : summary.unresolvedExceptionsCount > 0
      ? 'needs_review'
      : 'needs_review',
    createdAt: Date.now(),
    summary,
  };
}

// ============================================================================
// 1-CLICK DEMO STATEMENT GENERATOR (15 ROWS, ₦0.00 DRIFT, ALL 5 SCENARIOS)
// ============================================================================

export interface GeneratedSampleStatement {
  bankName: string;
  accountMasked: string;
  fileName: string;
  openingBalance: number;
  closingBalance: number;
  rows: RawStatementRow[];
  seededMissingOrder?: Order;
}

export function generateSampleMoniepointGtbankStatement(params: {
  orders: Order[];
  expenses: OperatingExpense[];
  debtors: CustomerDebt[];
}): GeneratedSampleStatement {
  const nonCashOrders = params.orders
    .filter(isNonCashEligibleOrder)
    .sort((a, b) => b.createdAt - a.createdAt);

  const activeDebtor =
    params.debtors.find((d) => d.status !== 'cleared' && d.balanceDue > 0) || {
      id: 'debt-sample-1',
      customerName: 'Alhaji Musa Provisions',
      phone: '08031112233',
      totalCredit: 45000,
      amountPaid: 0,
      balanceDue: 45000,
      invoiceRef: 'INV-WH-204',
      dueDate: new Date().toISOString().slice(0, 10),
      status: 'overdue' as const,
    };

  const primaryDate = nonCashOrders[0]
    ? toIsoDate(nonCashOrders[0].createdAt)
    : new Date().toISOString().slice(0, 10);

  // Pick orders for each scenario cleanly so there are no collisions
  // Index 0 -> intentionally OMITTED as the Fake Alert / Missing Bank Credit!
  const fakeAlertOrder = nonCashOrders[0];

  // Next 2 orders -> Tier 2 PSP Gross-to-Net Batch Settlement (or fallback if <3 orders)
  const batchOrders = nonCashOrders.slice(1, 3);
  // Next 1 order -> Tier 3 Split Customer Transfer (2 transfers summing to 1 receipt)
  const splitOrder = nonCashOrders[3];
  // Remaining up to 4 orders -> Tier 1 Exact Matches
  const tier1Orders = nonCashOrders.slice(4, 8);

  const rawEntries: Array<{
    date: string;
    narration: string;
    reference: string;
    debit: number;
    credit: number;
  }> = [];

  // 1. Tier 1 exact matches (fill up to 4 rows)
  tier1Orders.forEach((order, i) => {
    const oDate = toIsoDate(order.createdAt);
    rawEntries.push({
      date: oDate,
      narration: `NIP/TRF FROM ${(order.senderName || order.customerName || 'CUSTOMER').toUpperCase()}/${order.receiptNumber}`,
      reference: order.sessionId || order.webhookReference || order.receiptNumber || `NIBSS-T1-${1001 + i}`,
      debit: 0,
      credit: order.totalAmount,
    });
  });

  // Pad Tier 1 style matched/unrecorded sales if store had fewer than 4 extra orders
  while (rawEntries.length < 4) {
    const idx = rawEntries.length + 1;
    rawEntries.push({
      date: primaryDate,
      narration: `MONIEPOINT/INCOMING TRF/WALK-IN CUSTOMER #${idx}`,
      reference: `MNP-2026-00${idx}84`,
      debit: 0,
      credit: idx === 1 ? 18500 : idx === 2 ? 24000 : idx === 3 ? 12750 : 31200,
    });
  }

  // 2. Tier 2 PSP Gross-to-Net Batch Settlement (Net of 1.5% + ₦50 EMTL)
  if (batchOrders.length > 0) {
    const grossKobo = batchOrders.reduce((s, o) => s + toKobo(o.totalAmount), 0);
    const feeKobo = Math.round(grossKobo * 0.015) + 5000;
    const netKobo = grossKobo - feeKobo;
    const batchDate = toIsoDate(batchOrders[0].createdAt);
    rawEntries.push({
      date: batchDate,
      narration: `PAYSTACK SETTLEMENT BATCH/${batchOrders.map((o) => o.receiptNumber).join('+')}`,
      reference: `PSTK-SET-${batchDate.replace(/-/g, '')}-01`,
      debit: 0,
      credit: fromKobo(netKobo),
    });
  } else {
    rawEntries.push({
      date: primaryDate,
      narration: 'PAYSTACK SETTLEMENT BATCH/ONLINE STOREFRONT PAYOUT',
      reference: 'PSTK-SET-20260412-01',
      debit: 0,
      credit: 98450,
    });
  }

  // 3. Tier 3A Split Customer Transfer (2 same-day credits summing to 1 receipt)
  if (splitOrder) {
    const totalKobo = toKobo(splitOrder.totalAmount);
    const firstHalfKobo = Math.round(totalKobo * 0.6);
    const secondHalfKobo = totalKobo - firstHalfKobo;
    const splitDate = toIsoDate(splitOrder.createdAt);
    const custName = (splitOrder.customerName || 'CHIDI OKONKWO').toUpperCase();
    rawEntries.push({
      date: splitDate,
      narration: `NIP/GTB/PART 1 PAYMENT - ${custName}`,
      reference: `GTB-SPL-A-${splitOrder.id.slice(-4).toUpperCase()}`,
      debit: 0,
      credit: fromKobo(firstHalfKobo),
    });
    rawEntries.push({
      date: splitDate,
      narration: `NIP/OPAY/PART 2 BALANCE - ${custName}`,
      reference: `OPY-SPL-B-${splitOrder.id.slice(-4).toUpperCase()}`,
      debit: 0,
      credit: fromKobo(secondHalfKobo),
    });
  } else {
    rawEntries.push({
      date: primaryDate,
      narration: 'NIP/GTB/PART 1 PAYMENT - CHIDI OKONKWO',
      reference: 'GTB-SPL-A-8821',
      debit: 0,
      credit: 15000,
    });
    rawEntries.push({
      date: primaryDate,
      narration: 'NIP/OPAY/PART 2 BALANCE - CHIDI OKONKWO',
      reference: 'OPY-SPL-B-8822',
      debit: 0,
      credit: 10000,
    });
  }

  // 4. Tier 3B Unrecorded Incoming Transfer matching an active Agent 3 Debtor
  const debtorPayAmount =
    activeDebtor.balanceDue > 0 ? activeDebtor.balanceDue : 45000;
  rawEntries.push({
    date: primaryDate,
    narration: `NIP/ZENITH/TRF FROM ${activeDebtor.customerName.toUpperCase()}/INVOICE SETTLEMENT`,
    reference: `ZEN-DBT-${Date.now().toString().slice(-5)}`,
    debit: 0,
    credit: debtorPayAmount,
  });

  // 5. Additional unrecorded walk-in transfer (missed POS ring-up)
  rawEntries.push({
    date: primaryDate,
    narration: 'NIP/ACCESS/TRF FROM BLESSING ADEYEMI/DIRECT COUNTER TRANSFER',
    reference: 'ACC-UNREC-77319',
    debit: 0,
    credit: 16500,
  });

  // 6. Tier 4 Matched existing expenses (up to 2 rows)
  const recentExpenses = params.expenses.slice(0, 2);
  recentExpenses.forEach((exp, idx) => {
    rawEntries.push({
      date: toIsoDate(exp.date),
      narration: `NIP/OUTWARD TRF TO ${(exp.beneficiary || exp.category || 'VENDOR').toUpperCase()}/${exp.description.slice(0, 24).toUpperCase()}`,
      reference: exp.receiptNumber || `EXP-REF-40${idx + 1}`,
      debit: exp.amount,
      credit: 0,
    });
  });

  // 7. Required Unlogged Bank Debits (Dangote Restock + EMTL ₦50 + Bank Charges + Utility)
  rawEntries.push({
    date: primaryDate,
    narration: 'NIP/TRANSFER TO DANGOTE DIST/RESTOCK',
    reference: 'NIP-OUT-8849201',
    debit: 85000,
    credit: 0,
  });
  rawEntries.push({
    date: primaryDate,
    narration: 'ELECTRONIC MONEY TRANSFER LEVY 50.00',
    reference: 'EMTL-CBN-00941',
    debit: 50,
    credit: 0,
  });
  rawEntries.push({
    date: primaryDate,
    narration: 'SMS ALERT CHARGE / MONTHLY NIBSS NOTIFICATION FEE',
    reference: 'SMS-CHG-00942',
    debit: 250,
    credit: 0,
  });
  rawEntries.push({
    date: primaryDate,
    narration: 'NIP/TRANSFER TO EKEDC PREPAID METER/SHOP POWER TOPUP',
    reference: 'EKEDC-PWR-44102',
    debit: 22500,
    credit: 0,
  });

  // Trim or pad to exact 15 rows
  while (rawEntries.length < 15) {
    rawEntries.push({
      date: primaryDate,
      narration: 'NIP CHARGE / OUTWARD TRANSFER COMMISSION',
      reference: `NIP-FEE-${rawEntries.length + 100}`,
      debit: 53.75,
      credit: 0,
    });
  }
  const final15 = rawEntries.slice(0, 15);

  // Sort chronologically by date so running balance reads naturally
  final15.sort((a, b) => a.date.localeCompare(b.date));

  // Build exact integer kobo running balances (guaranteed ₦0.00 drift)
  const openingKobo = toKobo(1420500); // ₦1,420,500.00
  let runningKobo = openingKobo;

  const rows: RawStatementRow[] = final15.map((entry, idx) => {
    const creditKobo = toKobo(entry.credit);
    const debitKobo = toKobo(entry.debit);
    runningKobo = runningKobo + creditKobo - debitKobo;
    return {
      id: `sample-row-${idx + 1}`,
      date: entry.date,
      valueDate: entry.date,
      narration: entry.narration,
      reference: entry.reference,
      debit: fromKobo(debitKobo),
      credit: fromKobo(creditKobo),
      runningBalance: fromKobo(runningKobo),
    };
  });

  return {
    bankName: 'Moniepoint MFB / GTBank Settlement',
    accountMasked: '•••• 4821',
    fileName: `Moniepoint_GTBank_Statement_${primaryDate}.csv`,
    openingBalance: fromKobo(openingKobo),
    closingBalance: fromKobo(runningKobo),
    rows,
    seededMissingOrder: fakeAlertOrder,
  };
}

// ============================================================================
// REPORT EXPORTS: CSV & MONOCHROME PRINT-READY PDF
// ============================================================================

export function buildReconciliationCsv(run: ReconciliationRun, businessName: string): string {
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const headerSection = [
    'MBITEOS AGENT 4 — BANK & SALES RECONCILIATION AUDIT REPORT',
    `Business,${escape(businessName)}`,
    `Bank Account,${escape(`${run.bankName} (${run.accountMasked})`)}`,
    `Statement Period,${run.periodStart} to ${run.periodEnd}`,
    `Run Status,${run.status.toUpperCase()}`,
    `Signed Off By,${escape(run.signedOffBy || 'Pending Store Owner Sign-Off')}`,
    `Opening Balance,${run.openingBalance.toFixed(2)}`,
    `Closing Balance (Stated),${run.closingBalance.toFixed(2)}`,
    `Closing Balance (Computed),${run.computedClosingBalance.toFixed(2)}`,
    `Balance Integrity Drift,${run.driftAmount.toFixed(2)}`,
    `Match Rate (%),${run.summary.matchRatePercent}`,
    `Open Missing Bank Credits (Fake Alert Radar),${run.summary.openMissingCreditsCount}`,
    '',
    'BANK STATEMENT RECONCILIATION LINES',
    'Date,Reference,Narration,Debit,Credit,Running Balance,Status,Match Tier,Confidence (%),Fee Variance,Linked Orders / Notes',
    ...run.lines.map((l) =>
      [
        l.date,
        escape(l.reference),
        escape(l.narration),
        l.debit.toFixed(2),
        l.credit.toFixed(2),
        l.runningBalance !== null ? l.runningBalance.toFixed(2) : '',
        l.matchStatus,
        l.matchTier || 'unmatched',
        l.matchConfidence,
        (l.feeVarianceAmount || 0).toFixed(2),
        escape(l.resolvedActionNote || l.matchedOrderIds.join('; ')),
      ].join(',')
    ),
    '',
    'MISSING BANK CREDITS (POS RECEIPTS NOT FOUND IN BANK STATEMENT)',
    'Receipt #,Date,Cashier,Customer,Payment Method,Amount,Status,Resolution Note',
    ...run.missingPosReceipts.map((m) =>
      [
        escape(m.receiptNumber),
        toIsoDate(m.createdAt),
        escape(m.cashierName),
        escape(m.customerName || 'Walk-In Customer'),
        escape(m.paymentMethod),
        m.amount.toFixed(2),
        m.status,
        escape(m.resolutionNote || ''),
      ].join(',')
    ),
  ];

  return headerSection.join('\n');
}

export async function exportReconciliationPdf(
  run: ReconciliationRun,
  businessName: string,
  currencySymbol: string = 'NGN '
): Promise<void> {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const money = (n: number) => `${currencySymbol}${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(9, 9, 11);
  doc.text('MBITEOS — BANK & SALES RECONCILIATION REPORT', 40, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `${businessName}  |  ${run.bankName} (${run.accountMasked})  |  Period: ${run.periodStart} to ${run.periodEnd}`,
    40,
    56
  );
  doc.text(
    `Balance Integrity: ${run.balanceIntegrityPassed ? 'VERIFIED (0.00 DRIFT)' : `MISMATCH (${money(run.driftAmount)})`}  |  Match Rate: ${run.summary.matchRatePercent}%  |  Status: ${run.status.toUpperCase()}${run.signedOffBy ? ` (Signed off by ${run.signedOffBy})` : ''}`,
    40,
    70
  );

  autoTable(doc, {
    startY: 84,
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Opening Balance', money(run.openingBalance), 'Total Bank Credits', money(run.summary.totalBankCredits)],
      ['Closing Balance', money(run.closingBalance), 'Total Bank Debits', money(run.summary.totalBankDebits)],
      ['Missing Bank Credits', `${run.summary.openMissingCreditsCount} (${money(run.summary.totalMissingCreditsAmount)})`, 'Unrecorded Credits', `${run.summary.unrecordedCreditsCount} (${money(run.summary.totalUnrecordedCreditsAmount)})`],
      ['PSP Fee Variances', `${run.summary.feeVarianceCount} (${money(run.summary.totalFeeVariancesAmount)})`, 'Unlogged Debits', `${run.summary.unloggedDebitsCount} (${money(run.summary.totalUnloggedDebitsAmount)})`],
    ],
    theme: 'grid',
    styles: { fontSize: 8, textColor: [9, 9, 11], lineColor: [228, 228, 231] },
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
  });

  const nextY = ((doc as any).lastAutoTable?.finalY || 175) + 18;
  autoTable(doc, {
    startY: nextY,
    head: [['Date', 'Reference', 'Narration', 'Debit', 'Credit', 'Status', 'Tier']],
    body: run.lines.map((l) => [
      l.date,
      l.reference,
      l.narration.slice(0, 56),
      l.debit > 0 ? money(l.debit) : '—',
      l.credit > 0 ? money(l.credit) : '—',
      l.resolved ? `${l.matchStatus} (resolved)` : l.matchStatus,
      l.matchTier || 'unmatched',
    ]),
    theme: 'striped',
    styles: { fontSize: 7.5, textColor: [9, 9, 11], lineColor: [228, 228, 231] },
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
  });

  doc.save(`MbiteOS_Reconciliation_${run.periodStart}_${run.periodEnd}.pdf`);
}
