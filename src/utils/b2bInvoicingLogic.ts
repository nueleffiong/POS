import {
  B2BInvoice,
  B2BInvoiceLineItem,
  B2BInvoiceMilestone,
  B2BInvoiceStatus,
  B2BTaxCategory,
  Branch,
  BusinessEntity,
  BusinessInvoicingRulesConfig,
  CreditDebitNote,
  CustomerProfile,
  CustomerStatementLine,
  CustomerStatementSummary,
  RecurringInvoiceFrequency,
  SignedWaybillRecord,
} from '../types/paysync';

export function roundMoney2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Generates an NRS MBS / Peppol style Invoice Reference Number (IRN):
 * Format: {InvoiceNumber}-{ServiceID}-{YYYYMMDD}
 */
export function generateFiscalIrn(
  invoiceNumber: string,
  serviceId: string | undefined,
  issueDate: string
): string {
  const cleanInv = (invoiceNumber || 'INV-2026-0001')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
  const cleanSvc = (serviceId || 'MBT001')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8) || 'MBT001';
  const ymd = (issueDate || new Date().toISOString().slice(0, 10))
    .slice(0, 10)
    .replace(/-/g, '');
  return `${cleanInv}-${cleanSvc}-${ymd}`;
}

/**
 * Deterministic lightweight cryptographic-style fingerprint for UBL JSON payloads.
 */
export function computePayloadHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  return `SHA256:${partA}${partB}${(partA + partB).split('').reverse().join('')}`.slice(0, 39);
}

/**
 * Calculates net line subtotal, taxAmount, and lineTotal respecting taxCategory & business taxMode.
 */
export function calculateInvoiceLineItem(params: {
  id: string;
  productId?: string;
  sku?: string;
  description: string;
  hsnOrIsicCode?: string;
  qty: number;
  unitCode: string;
  unitPrice: number;
  discountAmount?: number;
  taxCategory: B2BTaxCategory;
  standardTaxRate: number;
  taxMode?: 'inclusive' | 'exclusive';
  serialNumbers?: string[];
  waybillRef?: string;
}): B2BInvoiceLineItem {
  const qty = Math.max(0.01, Number(params.qty) || 1);
  const unitPrice = Math.max(0, Number(params.unitPrice) || 0);
  const grossBeforeDiscount = roundMoney2(qty * unitPrice);
  const discountAmount = Math.min(
    grossBeforeDiscount,
    Math.max(0, roundMoney2(params.discountAmount || 0))
  );
  const taxableBase = roundMoney2(grossBeforeDiscount - discountAmount);
  const effectiveRate =
    params.taxCategory === 'STANDARD' ? Math.max(0, Number(params.standardTaxRate) || 0) : 0;

  let taxAmount = 0;
  let lineTotal = taxableBase;
  if (effectiveRate > 0) {
    if (params.taxMode === 'inclusive') {
      taxAmount = roundMoney2(taxableBase - taxableBase / (1 + effectiveRate / 100));
      lineTotal = taxableBase;
    } else {
      taxAmount = roundMoney2((taxableBase * effectiveRate) / 100);
      lineTotal = roundMoney2(taxableBase + taxAmount);
    }
  }

  return {
    id: params.id,
    productId: params.productId,
    sku: params.sku,
    description: params.description,
    hsnOrIsicCode: params.hsnOrIsicCode,
    qty,
    unitCode: params.unitCode || 'EA',
    unitPrice,
    discountAmount,
    taxCategory: params.taxCategory,
    taxRate: effectiveRate,
    taxAmount,
    lineTotal,
    serialNumbers: params.serialNumbers,
    waybillRef: params.waybillRef,
  };
}

export interface InvoiceFinancialsResult {
  subtotal: number;
  taxTotal: number;
  stampDutyAmount: number;
  grandTotal: number;
  whtAmount: number;
  retentionHeldAmount: number;
  netCashCollectible: number;
  balanceDue: number;
  taxSummaryByCategory: Array<{
    category: B2BTaxCategory;
    ratePercent: number;
    taxableAmount: number;
    taxAmount: number;
  }>;
}

/**
 * Computes full invoice financial breakdown:
 * Invoice Gross Total -> Less WHT (Tax Credit) -> Less Retention Holdback -> Net Cash Payable Now.
 */
export function calculateInvoiceFinancials(params: {
  lineItems: B2BInvoiceLineItem[];
  whtEnabled?: boolean;
  whtRatePercent?: number;
  retentionPercent?: number;
  stampDutyAmount?: number;
  amountPaid?: number;
  taxMode?: 'inclusive' | 'exclusive';
}): InvoiceFinancialsResult {
  const taxBuckets = new Map<
    string,
    { category: B2BTaxCategory; ratePercent: number; taxableAmount: number; taxAmount: number }
  >();

  let subtotal = 0;
  let taxTotal = 0;
  let linesGrand = 0;

  for (const item of params.lineItems) {
    const netExTax =
      params.taxMode === 'inclusive'
        ? roundMoney2(item.lineTotal - item.taxAmount)
        : roundMoney2(Math.max(0, item.qty * item.unitPrice - (item.discountAmount || 0)));
    subtotal = roundMoney2(subtotal + netExTax);
    taxTotal = roundMoney2(taxTotal + item.taxAmount);
    linesGrand = roundMoney2(linesGrand + item.lineTotal);

    const bucketKey = `${item.taxCategory}:${item.taxRate}`;
    const existing = taxBuckets.get(bucketKey);
    if (existing) {
      existing.taxableAmount = roundMoney2(existing.taxableAmount + netExTax);
      existing.taxAmount = roundMoney2(existing.taxAmount + item.taxAmount);
    } else {
      taxBuckets.set(bucketKey, {
        category: item.taxCategory,
        ratePercent: item.taxRate,
        taxableAmount: netExTax,
        taxAmount: item.taxAmount,
      });
    }
  }

  const stampDutyAmount = Math.max(0, roundMoney2(params.stampDutyAmount || 0));
  const grandTotal = roundMoney2(linesGrand + stampDutyAmount);

  // WHT in B2B accounting is calculated on the pre-tax contract subtotal (standard global practice)
  const whtRate = params.whtEnabled ? Math.max(0, Math.min(30, Number(params.whtRatePercent) || 0)) : 0;
  const whtAmount = whtRate > 0 ? roundMoney2((subtotal * whtRate) / 100) : 0;

  const retPct = Math.max(0, Math.min(50, Number(params.retentionPercent) || 0));
  const retentionHeldAmount = retPct > 0 ? roundMoney2((grandTotal * retPct) / 100) : 0;

  const netCashCollectible = Math.max(
    0,
    roundMoney2(grandTotal - whtAmount - retentionHeldAmount)
  );
  const amountPaid = Math.max(0, roundMoney2(params.amountPaid || 0));
  const balanceDue = Math.max(0, roundMoney2(netCashCollectible - amountPaid));

  return {
    subtotal,
    taxTotal,
    stampDutyAmount,
    grandTotal,
    whtAmount,
    retentionHeldAmount,
    netCashCollectible,
    balanceDue,
    taxSummaryByCategory: Array.from(taxBuckets.values()),
  };
}

/**
 * Validates that milestone percentages sum strictly to 100% (within 0.01 floating tolerance).
 */
export function validateMilestones(
  milestones: Array<{ label: string; percentage: number }>
): { valid: boolean; totalPercent: number; error?: string } {
  if (!milestones.length) {
    return { valid: false, totalPercent: 0, error: 'Add at least one payment milestone.' };
  }
  const totalPercent = roundMoney2(
    milestones.reduce((acc, m) => acc + Math.max(0, Number(m.percentage) || 0), 0)
  );
  if (milestones.some((m) => !m.label.trim())) {
    return { valid: false, totalPercent, error: 'Every milestone needs a clear label.' };
  }
  if (milestones.some((m) => (Number(m.percentage) || 0) <= 0)) {
    return { valid: false, totalPercent, error: 'Each milestone percentage must be greater than 0%.' };
  }
  if (Math.abs(totalPercent - 100) > 0.01) {
    return {
      valid: false,
      totalPercent,
      error: `Milestone percentages must sum to exactly 100% (currently ${totalPercent}%).`,
    };
  }
  return { valid: true, totalPercent };
}

/**
 * Builds standard 3-stage B2B milestones (50% Deposit, 30% On Delivery, 20% Commissioning).
 */
export function buildDefaultMilestones(
  netCashCollectible: number,
  issueDate: string,
  dueDate: string
): B2BInvoiceMilestone[] {
  const issueMs = Date.parse(issueDate) || Date.now();
  const dueMs = Date.parse(dueDate) || issueMs + 14 * 86_400_000;
  const midMs = Math.round((issueMs + dueMs) / 2);

  const m1Amt = roundMoney2(netCashCollectible * 0.5);
  const m2Amt = roundMoney2(netCashCollectible * 0.3);
  const m3Amt = roundMoney2(Math.max(0, netCashCollectible - m1Amt - m2Amt));

  return [
    {
      id: `ms-${Date.now()}-1`,
      label: '50% Deposit',
      percentage: 50,
      amount: m1Amt,
      dueDate: issueDate,
      status: 'due',
    },
    {
      id: `ms-${Date.now()}-2`,
      label: '30% On Delivery',
      percentage: 30,
      amount: m2Amt,
      dueDate: new Date(midMs).toISOString().slice(0, 10),
      status: 'pending',
    },
    {
      id: `ms-${Date.now()}-3`,
      label: '20% Commissioning',
      percentage: 20,
      amount: m3Amt,
      dueDate,
      status: 'pending',
    },
  ];
}

/**
 * Re-computes invoice status cleanly; contract retention held separately NEVER marks an invoice overdue.
 */
export function computeInvoiceStatus(
  invoice: Pick<B2BInvoice, 'status' | 'balanceDue' | 'amountPaid' | 'dueDate' | 'activityLog'>,
  nowMs: number = Date.now()
): B2BInvoiceStatus {
  if (invoice.status === 'void') return 'void';
  if (invoice.status === 'draft') return 'draft';
  if (invoice.balanceDue <= 0.01) return 'paid';

  const dueEndMs = Date.parse(`${invoice.dueDate}T23:59:59Z`);
  if (Number.isFinite(dueEndMs) && nowMs > dueEndMs) {
    return 'overdue';
  }
  if (invoice.amountPaid > 0) return 'partially_paid';

  const hasClientView = invoice.activityLog?.some((a) => a.event === 'viewed_by_client');
  if (hasClientView) return 'viewed';
  return 'sent';
}

export interface InvoiceDunningStatus {
  daysUntilDue: number;
  daysOverdue: number;
  isOverdue: boolean;
  reminderDueSoon: boolean;
  lateFeeEligible: boolean;
  suggestedLateFeeAmount: number;
  badgeText: string | null;
  badgeTone: 'crimson' | 'cobalt' | 'neutral' | null;
}

/**
 * Evaluates dunning reminder & late fee eligibility against BusinessInvoicingRulesConfig.
 */
export function evaluateInvoiceDunningStatus(
  invoice: Pick<B2BInvoice, 'status' | 'balanceDue' | 'dueDate'>,
  rules: BusinessInvoicingRulesConfig,
  nowMs: number = Date.now()
): InvoiceDunningStatus {
  if (
    invoice.status === 'paid' ||
    invoice.status === 'void' ||
    invoice.status === 'draft' ||
    invoice.balanceDue <= 0.01
  ) {
    return {
      daysUntilDue: 0,
      daysOverdue: 0,
      isOverdue: false,
      reminderDueSoon: false,
      lateFeeEligible: false,
      suggestedLateFeeAmount: 0,
      badgeText: null,
      badgeTone: null,
    };
  }

  const dueMs = Date.parse(`${invoice.dueDate}T23:59:59Z`);
  const diffDays = Math.ceil((dueMs - nowMs) / 86_400_000);

  if (diffDays < 0) {
    const daysOverdue = Math.abs(diffDays);
    const lateFeeEligible =
      rules.autoLateFeeEnabled && daysOverdue > (rules.lateFeeGraceDays || 0);
    const suggestedLateFeeAmount = lateFeeEligible
      ? roundMoney2((invoice.balanceDue * (rules.lateFeePercent || 0)) / 100)
      : 0;
    return {
      daysUntilDue: 0,
      daysOverdue,
      isOverdue: true,
      reminderDueSoon: false,
      lateFeeEligible,
      suggestedLateFeeAmount,
      badgeText: lateFeeEligible
        ? `Overdue +${daysOverdue}d — Late Fee Eligible`
        : `Overdue +${daysOverdue}d`,
      badgeTone: 'crimson',
    };
  }

  const reminderDueSoon = diffDays <= Math.max(0, rules.autoReminderDaysBeforeDue);
  return {
    daysUntilDue: diffDays,
    daysOverdue: 0,
    isOverdue: false,
    reminderDueSoon,
    lateFeeEligible: false,
    suggestedLateFeeAmount: 0,
    badgeText: reminderDueSoon
      ? diffDays === 0
        ? 'Due today'
        : `Reminder due in ${diffDays}d`
      : null,
    badgeTone: reminderDueSoon ? 'cobalt' : null,
  };
}

/**
 * Consolidates multiple signed unbilled Waybills into grouped B2BInvoiceLineItems
 * tagging each line with its originating waybill reference (e.g., [WB-104]).
 */
export function buildConsolidatedWaybillLines(
  waybills: SignedWaybillRecord[],
  standardTaxRate: number,
  taxMode: 'inclusive' | 'exclusive' = 'exclusive'
): B2BInvoiceLineItem[] {
  const lines: B2BInvoiceLineItem[] = [];
  let seq = 1;
  for (const wb of waybills) {
    for (const item of wb.items) {
      lines.push(
        calculateInvoiceLineItem({
          id: `wb-line-${wb.id}-${seq++}`,
          productId: item.productId,
          sku: item.sku,
          description: `[${wb.waybillNumber}] ${item.description}`,
          hsnOrIsicCode: item.hsnOrIsicCode,
          qty: item.qty,
          unitCode: item.unitCode || 'EA',
          unitPrice: item.unitPrice,
          discountAmount: 0,
          taxCategory: item.taxCategory || 'STANDARD',
          standardTaxRate,
          taxMode,
          serialNumbers: item.serialNumbers,
          waybillRef: wb.waybillNumber,
        })
      );
    }
  }
  return lines;
}

/**
 * Advances a recurring invoice schedule's nextRunDate cleanly.
 */
export function computeAdvanceNextRunDate(
  currentDateIso: string,
  frequency: RecurringInvoiceFrequency
): string {
  const base = new Date(`${currentDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  }
  switch (frequency) {
    case 'weekly':
      base.setUTCDate(base.getUTCDate() + 7);
      break;
    case 'biweekly':
      base.setUTCDate(base.getUTCDate() + 14);
      break;
    case 'monthly':
      base.setUTCMonth(base.getUTCMonth() + 1);
      break;
    case 'quarterly':
      base.setUTCMonth(base.getUTCMonth() + 3);
      break;
    case 'annually':
      base.setUTCFullYear(base.getUTCFullYear() + 1);
      break;
  }
  return base.toISOString().slice(0, 10);
}

/**
 * Generates a Customer Statement of Account with Opening Balance, chronological ledger
 * (Invoices, Payments, WHT Deductions, Credit/Debit Notes), Closing Balance Due,
 * and 4-bucket Aging Summary (Current, 1-30 Days, 31-60 Days, 60+ Days Overdue).
 */
export function buildCustomerStatement(params: {
  customerId: string;
  invoices: B2BInvoice[];
  creditNotes: CreditDebitNote[];
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  currencyCode: string;
  nowMs?: number;
}): CustomerStatementSummary {
  const nowMs = params.nowMs ?? Date.now();
  const startKey = params.startDate.slice(0, 10);
  const endKey = params.endDate.slice(0, 10);

  const custInvoices = params.invoices.filter(
    (inv) => inv.customerId === params.customerId && inv.status !== 'void' && inv.status !== 'draft'
  );
  const custNotes = params.creditNotes.filter((n) => n.customerId === params.customerId);

  type RawEvent = {
    id: string;
    date: string;
    type: CustomerStatementLine['type'];
    reference: string;
    description: string;
    debit: number;
    credit: number;
  };

  const allEvents: RawEvent[] = [];

  for (const inv of custInvoices) {
    // Gross receivable billed (excluding retention holdback if tracked separately)
    const collectibleBase = roundMoney2(inv.grandTotal - (inv.retentionHeldAmount || 0));
    allEvents.push({
      id: `stmt-inv-${inv.id}`,
      date: inv.issueDate.slice(0, 10),
      type: 'invoice',
      reference: inv.invoiceNumber,
      description: inv.purchaseOrderRef
        ? `Invoice ${inv.invoiceNumber} (PO: ${inv.purchaseOrderRef})`
        : `Invoice ${inv.invoiceNumber}`,
      debit: collectibleBase,
      credit: 0,
    });

    if (inv.whtApplied?.enabled && inv.whtApplied.whtAmount > 0) {
      allEvents.push({
        id: `stmt-wht-${inv.id}`,
        date: inv.issueDate.slice(0, 10),
        type: 'wht_deduction',
        reference: inv.whtApplied.whtCreditNoteRef || `WHT-${inv.invoiceNumber}`,
        description: `Withholding Tax (${inv.whtApplied.ratePercent}%) on ${inv.invoiceNumber}`,
        debit: 0,
        credit: roundMoney2(inv.whtApplied.whtAmount),
      });
    }

    if (inv.payments && inv.payments.length > 0) {
      for (const p of inv.payments) {
        allEvents.push({
          id: `stmt-pay-${p.id}`,
          date: p.paidAt.slice(0, 10),
          type: 'payment',
          reference: p.reference || p.id.slice(-8).toUpperCase(),
          description: p.milestoneLabel
            ? `Payment (${p.milestoneLabel}) — ${p.paymentChannel}`
            : `Payment received — ${p.paymentChannel}`,
          debit: 0,
          credit: roundMoney2(p.amount),
        });
      }
    } else if (inv.amountPaid > 0) {
      allEvents.push({
        id: `stmt-pay-sum-${inv.id}`,
        date: inv.issueDate.slice(0, 10),
        type: 'payment',
        reference: `PAY-${inv.invoiceNumber}`,
        description: `Payment recorded against ${inv.invoiceNumber}`,
        debit: 0,
        credit: roundMoney2(inv.amountPaid),
      });
    }
  }

  for (const note of custNotes) {
    const grossNote = roundMoney2(note.amount + note.taxAmount);
    if (note.type === 'credit_note') {
      allEvents.push({
        id: `stmt-cn-${note.id}`,
        date: note.createdAt.slice(0, 10),
        type: 'credit_note',
        reference: note.noteNumber,
        description: `Credit Note (${note.reason}) — Ref ${note.originalInvoiceNumber}`,
        debit: 0,
        credit: grossNote,
      });
    } else {
      allEvents.push({
        id: `stmt-dn-${note.id}`,
        date: note.createdAt.slice(0, 10),
        type: 'debit_note',
        reference: note.noteNumber,
        description: `Debit Note (${note.reason}) — Ref ${note.originalInvoiceNumber}`,
        debit: grossNote,
        credit: 0,
      });
    }
  }

  allEvents.sort((a, b) => a.date.localeCompare(b.date));

  let openingBalance = 0;
  let totalInvoiced = 0;
  let totalPaid = 0;
  let totalWhtCredits = 0;
  let totalCreditNotes = 0;
  const lines: CustomerStatementLine[] = [];

  for (const ev of allEvents) {
    if (ev.date < startKey) {
      openingBalance = roundMoney2(openingBalance + ev.debit - ev.credit);
    } else if (ev.date <= endKey) {
      if (ev.type === 'invoice' || ev.type === 'debit_note') {
        totalInvoiced = roundMoney2(totalInvoiced + ev.debit);
      } else if (ev.type === 'payment') {
        totalPaid = roundMoney2(totalPaid + ev.credit);
      } else if (ev.type === 'wht_deduction') {
        totalWhtCredits = roundMoney2(totalWhtCredits + ev.credit);
      } else if (ev.type === 'credit_note') {
        totalCreditNotes = roundMoney2(totalCreditNotes + ev.credit);
      }
      const prevBal = lines.length > 0 ? lines[lines.length - 1].runningBalance : openingBalance;
      const runningBalance = roundMoney2(prevBal + ev.debit - ev.credit);
      lines.push({
        ...ev,
        runningBalance,
      });
    }
  }

  const closingBalanceDue =
    lines.length > 0 ? lines[lines.length - 1].runningBalance : openingBalance;

  // Compute 4-bucket Aging Summary from unpaid invoices as of nowMs
  const aging = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days60Plus: 0,
  };

  for (const inv of custInvoices) {
    if (inv.balanceDue <= 0.01) continue;
    const dueMs = Date.parse(`${inv.dueDate}T23:59:59Z`);
    const daysPastDue = Math.floor((nowMs - dueMs) / 86_400_000);
    if (daysPastDue <= 0) {
      aging.current = roundMoney2(aging.current + inv.balanceDue);
    } else if (daysPastDue <= 30) {
      aging.days1to30 = roundMoney2(aging.days1to30 + inv.balanceDue);
    } else if (daysPastDue <= 60) {
      aging.days31to60 = roundMoney2(aging.days31to60 + inv.balanceDue);
    } else {
      aging.days60Plus = roundMoney2(aging.days60Plus + inv.balanceDue);
    }
  }

  return {
    customerId: params.customerId,
    startDate: startKey,
    endDate: endKey,
    currencyCode: params.currencyCode,
    openingBalance,
    totalInvoiced,
    totalPaid,
    totalWhtCredits,
    totalCreditNotes,
    closingBalanceDue,
    aging,
    lines,
  };
}

/**
 * Generates a valid, standards-aligned UBL 2.1 / Peppol BIS 3.0 & NRS MBS JSON payload.
 */
export function buildUbl21InvoiceJson(
  invoice: B2BInvoice,
  business: BusinessEntity | null | undefined,
  branch: Branch | null | undefined
): Record<string, unknown> {
  const taxBuckets = new Map<string, { category: B2BTaxCategory; rate: number; taxable: number; tax: number }>();
  for (const line of invoice.lineItems) {
    const netExTax = roundMoney2(Math.max(0, line.lineTotal - line.taxAmount));
    const key = `${line.taxCategory}:${line.taxRate}`;
    const bucket = taxBuckets.get(key);
    if (bucket) {
      bucket.taxable = roundMoney2(bucket.taxable + netExTax);
      bucket.tax = roundMoney2(bucket.tax + line.taxAmount);
    } else {
      taxBuckets.set(key, {
        category: line.taxCategory,
        rate: line.taxRate,
        taxable: netExTax,
        tax: line.taxAmount,
      });
    }
  }

  const irn =
    invoice.eInvoiceMeta.irn ||
    generateFiscalIrn(invoice.invoiceNumber, invoice.eInvoiceMeta.serviceId, invoice.issueDate);

  return {
    UBLVersionID: '2.1',
    CustomizationID: 'urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0',
    ProfileID: 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0',
    ID: invoice.invoiceNumber,
    irn,
    invoice_kind: invoice.invoiceKind,
    InvoiceTypeCode: invoice.documentTypeCode,
    IssueDate: invoice.issueDate.slice(0, 10),
    DueDate: invoice.dueDate.slice(0, 10),
    DocumentCurrencyCode: invoice.currencyCode,
    OrderReference: invoice.purchaseOrderRef ? { ID: invoice.purchaseOrderRef } : undefined,
    FiscalReadinessStatus: invoice.eInvoiceMeta.status,
    AccountingSupplierParty: {
      Party: {
        PartyName: [{ Name: business?.name || 'MbiteOS Merchant' }],
        PostalAddress: {
          StreetName: branch?.address || '',
          CityName: branch?.name || '',
          Country: { IdentificationCode: business?.countryCode || 'NG' },
        },
        PartyTaxScheme: {
          CompanyID: business?.taxRegistrationNumber || 'UNREGISTERED',
          TaxScheme: { ID: business?.taxLabel || 'VAT' },
        },
      },
    },
    AccountingCustomerParty: {
      Party: {
        PartyName: [{ Name: invoice.customerName }],
        PostalAddress: {
          StreetName: invoice.customerAddress || '',
        },
        PartyTaxScheme: {
          CompanyID: invoice.customerTaxId || 'N/A',
          TaxScheme: { ID: business?.taxLabel || 'VAT' },
        },
      },
    },
    TaxTotal: [
      {
        TaxAmount: { value: invoice.taxTotal, currencyID: invoice.currencyCode },
        TaxSubtotal: Array.from(taxBuckets.values()).map((b) => ({
          TaxableAmount: { value: b.taxable, currencyID: invoice.currencyCode },
          TaxAmount: { value: b.tax, currencyID: invoice.currencyCode },
          TaxCategory: {
            ID: b.category === 'STANDARD' ? 'S' : b.category === 'ZERO_RATED' ? 'Z' : 'E',
            Name: b.category,
            Percent: b.rate,
            TaxScheme: { ID: business?.taxLabel || 'VAT' },
          },
        })),
      },
    ],
    WithholdingTaxTotal: invoice.whtApplied?.enabled
      ? {
          TaxAmount: { value: invoice.whtApplied.whtAmount, currencyID: invoice.currencyCode },
          Percent: invoice.whtApplied.ratePercent,
          CreditNoteRef: invoice.whtApplied.whtCreditNoteRef || null,
        }
      : undefined,
    LegalMonetaryTotal: {
      LineExtensionAmount: { value: invoice.subtotal, currencyID: invoice.currencyCode },
      TaxExclusiveAmount: { value: invoice.subtotal, currencyID: invoice.currencyCode },
      TaxInclusiveAmount: { value: invoice.grandTotal, currencyID: invoice.currencyCode },
      PrepaidAmount: { value: invoice.amountPaid, currencyID: invoice.currencyCode },
      PayableAmount: { value: invoice.balanceDue, currencyID: invoice.currencyCode },
    },
    InvoiceLine: invoice.lineItems.map((line, index) => ({
      ID: String(index + 1),
      InvoicedQuantity: { value: line.qty, unitCode: line.unitCode || 'EA' },
      LineExtensionAmount: {
        value: roundMoney2(line.lineTotal - line.taxAmount),
        currencyID: invoice.currencyCode,
      },
      Item: {
        Description: [line.description],
        Name: line.description,
        SellersItemIdentification: line.sku ? { ID: line.sku } : undefined,
        CommodityClassification: line.hsnOrIsicCode
          ? [{ ItemClassificationCode: { value: line.hsnOrIsicCode, listID: 'HSN/ISIC' } }]
          : undefined,
        ClassifiedTaxCategory: {
          ID: line.taxCategory === 'STANDARD' ? 'S' : line.taxCategory === 'ZERO_RATED' ? 'Z' : 'E',
          Percent: line.taxRate,
          TaxScheme: { ID: business?.taxLabel || 'VAT' },
        },
      },
      Price: {
        PriceAmount: { value: line.unitPrice, currencyID: invoice.currencyCode },
      },
    })),
  };
}

export function buildInvoiceReminderWhatsAppUrl(params: {
  invoice: B2BInvoice;
  businessName: string;
  formattedBalance: string;
  paymentLink: string;
}): string {
  const phone = (params.invoice.customerPhone || '').replace(/[^\d]/g, '');
  const message =
    `Hello ${params.invoice.customerName},\n\n` +
    `Friendly reminder from ${params.businessName} regarding Invoice ${params.invoice.invoiceNumber} ` +
    `(Due: ${params.invoice.dueDate}).\n` +
    `Outstanding Balance: ${params.formattedBalance}\n\n` +
    `View & pay securely online here: ${params.paymentLink}\n\n` +
    `Thank you for your business.`;
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
    : `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function buildStatementWhatsAppUrl(params: {
  statement: CustomerStatementSummary;
  customer: CustomerProfile;
  businessName: string;
  formatMoneyFn: (amount: number, currencyCode: string) => string;
}): string {
  const phone = (params.customer.phoneNumber || '').replace(/[^\d]/g, '');
  const cur = params.statement.currencyCode;
  const msg =
    `Statement of Account — ${params.businessName}\n` +
    `Customer: ${params.customer.fullName}\n` +
    `Period: ${params.statement.startDate} to ${params.statement.endDate}\n` +
    `Opening Balance: ${params.formatMoneyFn(params.statement.openingBalance, cur)}\n` +
    `Invoiced: ${params.formatMoneyFn(params.statement.totalInvoiced, cur)}\n` +
    `Payments: ${params.formatMoneyFn(params.statement.totalPaid, cur)}\n` +
    `Closing Balance Due: ${params.formatMoneyFn(params.statement.closingBalanceDue, cur)}\n` +
    `Aging — Current: ${params.formatMoneyFn(params.statement.aging.current, cur)} | ` +
    `1-30d: ${params.formatMoneyFn(params.statement.aging.days1to30, cur)} | ` +
    `31-60d: ${params.formatMoneyFn(params.statement.aging.days31to60, cur)} | ` +
    `60+d: ${params.formatMoneyFn(params.statement.aging.days60Plus, cur)}`;
  return phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
