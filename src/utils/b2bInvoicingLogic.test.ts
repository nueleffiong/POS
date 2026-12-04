import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsolidatedWaybillLines,
  buildCustomerStatement,
  buildDefaultMilestones,
  buildUbl21InvoiceJson,
  calculateInvoiceFinancials,
  calculateInvoiceLineItem,
  computeAdvanceNextRunDate,
  computeInvoiceStatus,
  evaluateInvoiceDunningStatus,
  generateFiscalIrn,
  validateMilestones,
} from './b2bInvoicingLogic';
import { B2BInvoice, BusinessEntity, CreditDebitNote, SignedWaybillRecord } from '../types/paysync';

test('generates compliant IRN format and computes WHT + retention net cash collectible accurately', () => {
  const irn = generateFiscalIrn('INV-2026-0042', 'MBT001', '2026-12-02');
  assert.equal(irn, 'INV-2026-0042-MBT001-20261202');

  const line1 = calculateInvoiceLineItem({
    id: 'l1',
    description: 'Felicity 5kVA Hybrid Inverter',
    qty: 2,
    unitPrice: 500000,
    taxCategory: 'STANDARD',
    standardTaxRate: 7.5,
    taxMode: 'exclusive',
    unitCode: 'EA',
  });
  const line2 = calculateInvoiceLineItem({
    id: 'l2',
    description: 'Zero-rated medical supply',
    qty: 1,
    unitPrice: 100000,
    taxCategory: 'ZERO_RATED',
    standardTaxRate: 7.5,
    taxMode: 'exclusive',
    unitCode: 'EA',
  });

  assert.equal(line1.taxAmount, 75000);
  assert.equal(line1.lineTotal, 1075000);
  assert.equal(line2.taxAmount, 0);
  assert.equal(line2.lineTotal, 100000);

  const fin = calculateInvoiceFinancials({
    lineItems: [line1, line2],
    whtEnabled: true,
    whtRatePercent: 5,
    retentionPercent: 5,
    amountPaid: 0,
    taxMode: 'exclusive',
  });

  assert.equal(fin.subtotal, 1100000);
  assert.equal(fin.taxTotal, 75000);
  assert.equal(fin.grandTotal, 1175000);
  assert.equal(fin.whtAmount, 55000); // 5% of 1,100,000 subtotal
  assert.equal(fin.retentionHeldAmount, 58750); // 5% of 1,175,000 grandTotal
  assert.equal(fin.netCashCollectible, 1061250);
  assert.equal(fin.balanceDue, 1061250);
  assert.equal(fin.taxSummaryByCategory.length, 2);

  // Paying exact netCashCollectible settles balanceDue to 0.00 (retention does not create overdue debt)
  const settled = calculateInvoiceFinancials({
    lineItems: [line1, line2],
    whtEnabled: true,
    whtRatePercent: 5,
    retentionPercent: 5,
    amountPaid: 1061250,
    taxMode: 'exclusive',
  });
  assert.equal(settled.balanceDue, 0);
  assert.equal(
    computeInvoiceStatus({
      status: 'sent',
      balanceDue: settled.balanceDue,
      amountPaid: 1061250,
      dueDate: '2026-01-01',
      activityLog: [],
    }),
    'paid'
  );
});

test('validates milestones sum strictly to 100% and builds default 50/30/20 schedule', () => {
  assert.equal(
    validateMilestones([
      { label: 'Deposit', percentage: 50 },
      { label: 'Delivery', percentage: 30 },
    ]).valid,
    false
  );
  assert.equal(
    validateMilestones([
      { label: 'Deposit', percentage: 50 },
      { label: 'Delivery', percentage: 30 },
      { label: 'Sign-Off', percentage: 20 },
    ]).valid,
    true
  );

  const defaults = buildDefaultMilestones(100000, '2026-12-01', '2026-12-31');
  assert.equal(defaults.length, 3);
  assert.equal(
    defaults.reduce((s, m) => s + m.amount, 0),
    100000
  );
});

test('consolidates multiple signed waybills and evaluates dunning & late fee eligibility', () => {
  const waybills: SignedWaybillRecord[] = [
    {
      id: 'wb-1',
      waybillNumber: 'WB-104',
      businessId: 'biz-ekomega',
      branchId: 'ikeja',
      customerId: 'c1',
      customerName: 'Buka Express',
      deliveredAt: '2026-11-20',
      signedBy: 'Chef Titi',
      items: [{ description: 'Power Oil 3L', qty: 10, unitCode: 'CTN', unitPrice: 11200 }],
    },
    {
      id: 'wb-2',
      waybillNumber: 'WB-108',
      businessId: 'biz-ekomega',
      branchId: 'ikeja',
      customerId: 'c1',
      customerName: 'Buka Express',
      deliveredAt: '2026-11-24',
      signedBy: 'Chef Titi',
      items: [{ description: 'Semovita 5kg', qty: 5, unitCode: 'BAG', unitPrice: 8900 }],
    },
  ];
  const lines = buildConsolidatedWaybillLines(waybills, 7.5, 'exclusive');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].description.startsWith('[WB-104]'));
  assert.ok(lines[1].description.startsWith('[WB-108]'));

  const nowMs = Date.parse('2026-12-10T12:00:00Z');
  const dunning = evaluateInvoiceDunningStatus(
    { status: 'overdue', balanceDue: 200000, dueDate: '2026-12-01' },
    {
      defaultPaymentTermsDays: 14,
      autoReminderDaysBeforeDue: 3,
      autoReminderDaysAfterOverdue: [1, 7, 14],
      autoLateFeeEnabled: true,
      lateFeePercent: 2.5,
      lateFeeGraceDays: 5,
      defaultWhtRate: 5,
    },
    nowMs
  );
  assert.equal(dunning.isOverdue, true);
  assert.equal(dunning.lateFeeEligible, true);
  assert.equal(dunning.suggestedLateFeeAmount, 5000);
  assert.ok(dunning.badgeText?.includes('Late Fee Eligible'));

  assert.equal(computeAdvanceNextRunDate('2026-12-02', 'monthly'), '2027-01-02');
  assert.equal(computeAdvanceNextRunDate('2026-12-02', 'weekly'), '2026-12-09');
});

test('computes customer statement aging buckets, ledger running balance, and valid UBL 2.1 JSON', () => {
  const nowMs = Date.parse('2026-12-02T12:00:00Z');
  const invoices: B2BInvoice[] = [
    {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0001',
      businessId: 'biz-ekomega',
      branchId: 'ikeja',
      customerId: 'c1',
      customerName: 'Buka Express',
      customerTaxId: 'TIN-55401928-0001',
      currencyCode: 'NGN',
      issueDate: '2026-09-15',
      dueDate: '2026-09-29', // > 60 days overdue
      invoiceKind: 'B2B',
      documentTypeCode: '380',
      lineItems: [
        calculateInvoiceLineItem({
          id: 'i1',
          description: 'Bulk Stock',
          qty: 1,
          unitPrice: 100000,
          taxCategory: 'STANDARD',
          standardTaxRate: 7.5,
          unitCode: 'EA',
        }),
      ],
      eInvoiceMeta: {
        irn: 'INV-2026-0001-MBT001-20260915',
        status: 'payload_ready',
        serviceId: 'MBT001',
      },
      subtotal: 100000,
      taxTotal: 7500,
      grandTotal: 107500,
      netCashCollectible: 107500,
      amountPaid: 50000,
      balanceDue: 57500,
      status: 'overdue',
      payments: [
        {
          id: 'p1',
          paidAt: '2026-10-10',
          amount: 50000,
          paymentChannel: 'Bank Transfer',
        },
      ],
      activityLog: [],
    },
  ];

  const creditNotes: CreditDebitNote[] = [
    {
      id: 'cn-1',
      noteNumber: 'CN-2026-001',
      businessId: 'biz-ekomega',
      type: 'credit_note',
      originalInvoiceId: 'inv-1',
      originalInvoiceNumber: 'INV-2026-0001',
      customerId: 'c1',
      customerName: 'Buka Express',
      reason: 'Damaged cartons returned',
      amount: 7500,
      taxAmount: 0,
      currencyCode: 'NGN',
      status: 'applied_to_invoice',
      appliedToInvoiceId: 'inv-1',
      createdAt: '2026-11-05',
    },
  ];

  const stmt = buildCustomerStatement({
    customerId: 'c1',
    invoices,
    creditNotes,
    startDate: '2026-10-01',
    endDate: '2026-12-02',
    currencyCode: 'NGN',
    nowMs,
  });

  assert.equal(stmt.openingBalance, 107500);
  assert.equal(stmt.totalPaid, 50000);
  assert.equal(stmt.totalCreditNotes, 7500);
  assert.equal(stmt.closingBalanceDue, 50000);
  assert.equal(stmt.aging.days60Plus, 57500);

  const ubl = buildUbl21InvoiceJson(
    invoices[0],
    {
      id: 'biz-ekomega',
      name: 'Eko Mega Supermarket Ltd',
      domain: 'ekomega.ng',
      businessType: 'supermarket',
      categories: [],
      brands: [],
      defaultBranchId: 'ikeja',
      countryCode: 'NG',
      currencyCode: 'NGN',
      dateFormat: 'DD/MM/YYYY',
      paperSize: 'A4',
      taxLabel: 'VAT',
      taxIdLabel: 'TIN',
      taxRegistrationNumber: '10482910-0001',
      taxRatePercent: 7.5,
      taxMode: 'exclusive',
    } as BusinessEntity,
    null
  );

  assert.equal(ubl.UBLVersionID, '2.1');
  assert.equal(ubl.invoice_kind, 'B2B');
  assert.equal(ubl.irn, 'INV-2026-0001-MBT001-20260915');
  assert.ok(ubl.AccountingSupplierParty);
  assert.ok(ubl.AccountingCustomerParty);
  assert.ok(ubl.LegalMonetaryTotal);
  assert.ok(Array.isArray(ubl.InvoiceLine));
});
