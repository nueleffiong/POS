import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  B2BInvoice,
  BankAccount,
  Branch,
  BusinessEntity,
  CreditDebitNote,
  CustomerProfile,
  CustomerStatementSummary,
} from '../types/paysync';
import { formatPdfMoney } from './formatMoney';
import { buildQrMatrixGrid } from './posRewardsAndPromosLogic';
import {
  buildUbl21InvoiceJson,
  calculateInvoiceFinancials,
  generateFiscalIrn,
} from './b2bInvoicingLogic';

/**
 * Draws a crisp black-on-white QR verification code directly onto a jsPDF document.
 */
function drawPdfQrCode(doc: jsPDF, payload: string, x: number, y: number, sizeMm: number): void {
  const matrix = buildQrMatrixGrid(payload, 'M');
  if (!matrix.length) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(212, 212, 216);
    doc.setLineWidth(0.25);
    doc.rect(x - 1.5, y - 1.5, sizeMm + 3, sizeMm + 3, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(9, 9, 11);
    doc.text(payload.slice(0, 18) || 'QR N/A', x + sizeMm / 2, y + sizeMm / 2, { align: 'center' });
    return;
  }
  const count = matrix.length;
  const quiet = 2; // 2mm quiet zone around real modules
  const innerSize = Math.max(4, sizeMm - quiet * 2);
  const cell = innerSize / count;

  // Crisp white quiet zone & hairline border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(212, 212, 216);
  doc.setLineWidth(0.25);
  doc.rect(x, y, sizeMm, sizeMm, 'FD');

  doc.setFillColor(9, 9, 11);
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r]?.[c]) {
        doc.rect(x + quiet + c * cell, y + quiet + r * cell, cell + 0.04, cell + 0.04, 'F');
      }
    }
  }
}

/**
 * Generates a procurement-grade A4 PDF for a B2B/B2G/B2C Invoice with:
 * - Zero clipped currency symbols via formatPdfMoney
 * - Full Seller & Buyer Tax IDs
 * - Fiscal E-Invoice Block (Invoice Kind, IRN, crisp black-on-white QR code)
 * - Itemized line table with HSN/ISIC & Tax Category
 * - Tax Summary by Category (Standard / Zero-Rated / Exempt)
 * - Milestone table (if enabled)
 * - WHT & Contract Retention breakdown -> Net Cash Payable Now
 * - Branch Bank Account payment instructions
 */
export function generateB2BInvoicePdf(params: {
  invoice: B2BInvoice;
  business?: BusinessEntity | null;
  branch?: Branch | null;
  bankAccount?: BankAccount | null;
}): jsPDF {
  const { invoice, business, branch, bankAccount } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: business?.paperSize === 'LETTER' ? 'letter' : 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const currency = invoice.currencyCode || business?.currencyCode || 'NGN';
  const money = (v: number) => formatPdfMoney(v, currency);
  const taxIdLabel = business?.taxIdLabel || 'TIN';
  const taxLabel = business?.taxLabel || 'VAT';
  const irn =
    invoice.eInvoiceMeta.irn ||
    generateFiscalIrn(invoice.invoiceNumber, invoice.eInvoiceMeta.serviceId, invoice.issueDate);

  const fin = calculateInvoiceFinancials({
    lineItems: invoice.lineItems,
    whtEnabled: Boolean(invoice.whtApplied?.enabled),
    whtRatePercent: invoice.whtApplied?.ratePercent || 0,
    retentionPercent: invoice.retentionPercent || 0,
    stampDutyAmount: invoice.stampDutyAmount || 0,
    amountPaid: invoice.amountPaid,
    taxMode: business?.taxMode || 'exclusive',
  });

  // Top Header Band (crisp Obsidian accent bar on pure white paper)
  doc.setFillColor(9, 9, 11);
  doc.rect(0, 0, pageWidth, 3, 'F');

  // Seller Info (Left)
  doc.setTextColor(9, 9, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(business?.name || 'MbiteOS Business', margin, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  let leftY = 21.5;
  if (branch?.name) {
    doc.text(`${branch.name}${branch.address ? ` — ${branch.address}` : ''}`, margin, leftY);
    leftY += 4.2;
  }
  if (business?.taxRegistrationNumber) {
    doc.text(`Seller ${taxIdLabel}: ${business.taxRegistrationNumber}`, margin, leftY);
    leftY += 4.2;
  }
  if (branch?.phone || business?.domain) {
    doc.text(
      [branch?.phone, business?.domain].filter(Boolean).join(' · '),
      margin,
      leftY
    );
    leftY += 4.2;
  }

  // Right Header: Invoice Title + Fiscal E-Invoice Block + QR Code
  const qrSize = 22;
  const qrX = pageWidth - margin - qrSize;
  const qrY = 12;
  drawPdfQrCode(doc, invoice.eInvoiceMeta.qrPayload || irn, qrX, qrY, qrSize);

  const metaRightX = qrX - 5;
  doc.setTextColor(9, 9, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('COMMERCIAL INVOICE', metaRightX, 16, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(`${invoice.invoiceNumber}  [${invoice.invoiceKind} · 380]`, metaRightX, 21.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(`Issue Date: ${invoice.issueDate}  |  Due Date: ${invoice.dueDate}`, metaRightX, 26.5, {
    align: 'right',
  });
  if (invoice.purchaseOrderRef) {
    doc.text(`PO Reference: ${invoice.purchaseOrderRef}`, metaRightX, 30.8, { align: 'right' });
  }
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(37, 99, 235);
  doc.text(`IRN: ${irn}`, metaRightX, 35.2, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Structured E-Invoice Ready (Sandbox)', pageWidth - margin, qrY + qrSize + 4.5, {
    align: 'right',
  });

  // Divider
  let y = Math.max(leftY + 4, 43);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Bill To & Contract Metadata Box
  doc.setTextColor(113, 113, 122);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('BILL TO (BUYER)', margin, y);
  doc.text('INVOICE SUMMARY', pageWidth / 2 + 6, y);

  y += 4.5;
  doc.setTextColor(9, 9, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(invoice.customerName, margin, y);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.text(`Balance Due: ${money(invoice.balanceDue)}`, pageWidth / 2 + 6, y);

  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(63, 63, 70);
  let buyerY = y;
  if (invoice.customerTaxId) {
    doc.text(`Buyer ${taxIdLabel}: ${invoice.customerTaxId}`, margin, buyerY);
    buyerY += 4;
  }
  if (invoice.customerAddress) {
    const addrLines = doc.splitTextToSize(invoice.customerAddress, pageWidth / 2 - margin - 6);
    doc.text(addrLines, margin, buyerY);
    buyerY += addrLines.length * 3.8;
  }
  if (invoice.customerPhone || invoice.customerEmail) {
    doc.text(
      [invoice.customerPhone, invoice.customerEmail].filter(Boolean).join(' · '),
      margin,
      buyerY
    );
    buyerY += 4;
  }

  let rightInfoY = y;
  doc.text(`Status: ${invoice.status.replace(/_/g, ' ').toUpperCase()}`, pageWidth / 2 + 6, rightInfoY);
  rightInfoY += 4;
  doc.text(`Currency: ${currency}`, pageWidth / 2 + 6, rightInfoY);
  rightInfoY += 4;
  if (invoice.linkedWaybillIds && invoice.linkedWaybillIds.length > 0) {
    doc.text(`Consolidated Waybills: ${invoice.linkedWaybillIds.length} delivery notes`, pageWidth / 2 + 6, rightInfoY);
    rightInfoY += 4;
  }

  y = Math.max(buyerY, rightInfoY) + 5;

  // Itemized Table
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Item Description', 'HSN/ISIC', 'Qty', 'Unit Price', 'Tax Cat.', 'Line Total']],
    body: invoice.lineItems.map((line) => {
      const descParts = [line.description];
      if (line.sku) descParts.push(`SKU: ${line.sku}`);
      if (line.serialNumbers && line.serialNumbers.length > 0) {
        descParts.push(`S/N: ${line.serialNumbers.join(', ')}`);
      }
      return [
        descParts.join('\n'),
        line.hsnOrIsicCode || '—',
        `${line.qty} ${line.unitCode}`,
        money(line.unitPrice),
        line.taxCategory === 'STANDARD'
          ? `${line.taxRate}%`
          : line.taxCategory === 'ZERO_RATED'
          ? '0% Zero'
          : 'Exempt',
        money(line.lineTotal),
      ];
    }),
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      textColor: [9, 9, 11],
      cellPadding: 3,
      lineColor: [228, 228, 231],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8,
    },
    columnStyles: {
      0: { cellWidth: 66 },
      1: { cellWidth: 20, font: 'courier', fontSize: 7.6 },
      2: { cellWidth: 20, halign: 'right', font: 'courier' },
      3: { cellWidth: 26, halign: 'right', font: 'courier' },
      4: { cellWidth: 20, halign: 'center' },
      5: { cellWidth: 30, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 30) + 6;

  // Left: Itemized Tax Summary by Category | Right: Totals & WHT/Retention Box
  const leftColWidth = (pageWidth - margin * 2) * 0.48;
  const rightColX = margin + leftColWidth + 8;
  const rightColW = pageWidth - margin - rightColX;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(9, 9, 11);
  doc.text(`TAX BREAKDOWN (${taxLabel})`, margin, y);

  autoTable(doc, {
    startY: y + 2.5,
    margin: { left: margin, right: pageWidth - margin - leftColWidth },
    head: [['Category', 'Rate', 'Taxable', 'Tax']],
    body: fin.taxSummaryByCategory.map((t) => [
      t.category === 'STANDARD'
        ? 'Standard'
        : t.category === 'ZERO_RATED'
        ? 'Zero-Rated'
        : 'Exempt',
      `${t.ratePercent}%`,
      money(t.taxableAmount),
      money(t.taxAmount),
    ]),
    styles: {
      fontSize: 7.4,
      cellPadding: 2,
      textColor: [24, 24, 27],
      lineColor: [228, 228, 231],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [244, 244, 245],
      textColor: [9, 9, 11],
      fontStyle: 'bold',
    },
    columnStyles: {
      1: { halign: 'right', font: 'courier' },
      2: { halign: 'right', font: 'courier' },
      3: { halign: 'right', font: 'courier' },
    },
  });

  const taxTableFinalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 24;

  // Totals Column (Right)
  let totY = y + 1;
  const addTotalRow = (label: string, val: string, opts?: { bold?: boolean; accent?: [number, number, number] }) => {
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.bold ? 9 : 8.2);
    doc.setTextColor(...(opts?.accent || [63, 63, 70]));
    doc.text(label, rightColX, totY);
    doc.setFont('courier', opts?.bold ? 'bold' : 'normal');
    doc.setTextColor(...(opts?.accent || [9, 9, 11]));
    doc.text(val, rightColX + rightColW, totY, { align: 'right' });
    totY += opts?.bold ? 5.5 : 4.5;
  };

  addTotalRow('Subtotal (Excl. Tax)', money(fin.subtotal));
  addTotalRow(`${taxLabel} Total`, money(fin.taxTotal));
  if (fin.stampDutyAmount > 0) {
    addTotalRow('Stamp Duty', money(fin.stampDutyAmount));
  }
  addTotalRow('Invoice Gross Total', money(fin.grandTotal), { bold: true });

  if (invoice.whtApplied?.enabled && fin.whtAmount > 0) {
    addTotalRow(
      `Less WHT (${invoice.whtApplied.ratePercent}% Tax Credit)`,
      `-${money(fin.whtAmount)}`,
      { accent: [37, 99, 235] }
    );
  }
  if (fin.retentionHeldAmount > 0) {
    addTotalRow(
      `Less Contract Retention (${invoice.retentionPercent}%)`,
      `-${money(fin.retentionHeldAmount)}`,
      { accent: [82, 82, 91] }
    );
  }

  doc.setDrawColor(212, 212, 216);
  doc.line(rightColX, totY - 1.5, rightColX + rightColW, totY - 1.5);
  totY += 2.5;
  addTotalRow('Net Cash Payable', money(fin.netCashCollectible), { bold: true });
  if (invoice.amountPaid > 0) {
    addTotalRow('Amount Paid to Date', `-${money(invoice.amountPaid)}`, {
      accent: [16, 185, 129],
    });
  }
  addTotalRow('Balance Due Now', money(invoice.balanceDue), {
    bold: true,
    accent: invoice.balanceDue > 0 ? [9, 9, 11] : [16, 185, 129],
  });

  y = Math.max(taxTableFinalY, totY) + 6;

  // Milestone Table (if enabled)
  if (invoice.milestones && invoice.milestones.length > 0) {
    if (y > 235) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(9, 9, 11);
    doc.text('CONTRACT MILESTONE SCHEDULE', margin, y);
    autoTable(doc, {
      startY: y + 2.5,
      margin: { left: margin, right: margin },
      head: [['Stage / Milestone', 'Share', 'Due Date', 'Status', 'Amount']],
      body: invoice.milestones.map((m) => [
        m.label,
        `${m.percentage}%`,
        m.dueDate,
        m.status.toUpperCase(),
        money(m.amount),
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.4, textColor: [9, 9, 11] },
      headStyles: { fillColor: [244, 244, 245], textColor: [9, 9, 11], fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'right', font: 'courier' },
        4: { halign: 'right', font: 'courier', fontStyle: 'bold' },
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || y + 24) + 6;
  }

  // Bank Transfer Payment Box + Notes
  if (y > 250) {
    doc.addPage();
    y = 16;
  }

  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 23, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(9, 9, 11);
  doc.text('BANK TRANSFER PAYMENT INSTRUCTIONS', margin + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(63, 63, 70);
  if (bankAccount) {
    doc.text(
      `Bank: ${bankAccount.bankName}   |   Account Name: ${bankAccount.accountName}`,
      margin + 4,
      y + 11.5
    );
    doc.setFont('courier', 'bold');
    doc.text(
      `Account Number: ${bankAccount.accountNumber}   |   Payment Reference: ${invoice.invoiceNumber}`,
      margin + 4,
      y + 16.5
    );
  } else {
    doc.text(
      `Please reference ${invoice.invoiceNumber} on your bank transfer or pay online via your client invoice link.`,
      margin + 4,
      y + 12
    );
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Fiscal Payload Fingerprint: ${invoice.eInvoiceMeta.payloadHash || 'READY'} · UBL 2.1 / Peppol BIS 3.0 Ready`,
    margin + 4,
    y + 21
  );

  if (invoice.notes) {
    y += 28;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(82, 82, 91);
    const noteLines = doc.splitTextToSize(`Notes: ${invoice.notes}`, pageWidth - margin * 2);
    doc.text(noteLines, margin, y);
  }

  return doc;
}

export function downloadB2BInvoicePdf(params: {
  invoice: B2BInvoice;
  business?: BusinessEntity | null;
  branch?: Branch | null;
  bankAccount?: BankAccount | null;
}): string {
  const doc = generateB2BInvoicePdf(params);
  const filename = `MbiteOS-Invoice-${params.invoice.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Generates and downloads a formal A4 Credit Note (381) or Debit Note (383) PDF.
 */
export function downloadCreditDebitNotePdf(params: {
  note: CreditDebitNote;
  business?: BusinessEntity | null;
  branch?: Branch | null;
}): string {
  const { note, business, branch } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const money = (v: number) => formatPdfMoney(v, note.currencyCode || business?.currencyCode || 'NGN');
  const isCredit = note.type === 'credit_note';

  doc.setFillColor(9, 9, 11);
  doc.rect(0, 0, pageWidth, 3, 'F');

  doc.setTextColor(9, 9, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(business?.name || 'MbiteOS Business', margin, 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(isCredit ? 'CREDIT NOTE [381]' : 'DEBIT NOTE [383]', pageWidth - margin, 16, {
    align: 'right',
  });

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.5);
  doc.text(note.noteNumber, pageWidth - margin, 22, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(
    [branch?.name, business?.taxRegistrationNumber ? `${business.taxIdLabel}: ${business.taxRegistrationNumber}` : '']
      .filter(Boolean)
      .join(' · '),
    margin,
    22
  );
  doc.text(`Issued: ${note.createdAt.slice(0, 10)}`, pageWidth - margin, 27, { align: 'right' });

  drawPdfQrCode(
    doc,
    JSON.stringify({ note: note.noteNumber, origInv: note.originalInvoiceNumber, irn: note.originalIrn }),
    pageWidth - margin - 20,
    31,
    20
  );

  doc.setTextColor(9, 9, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Customer: ${note.customerName}`, margin, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(`Original Invoice Reference: ${note.originalInvoiceNumber}`, margin, 42);
  if (note.originalIrn) {
    doc.setFont('courier', 'normal');
    doc.text(`Original IRN: ${note.originalIrn}`, margin, 47);
  }

  autoTable(doc, {
    startY: 58,
    margin: { left: margin, right: margin },
    head: [['Adjustment Reason', 'Net Amount', 'Tax Adjustment', 'Total Note Value']],
    body: [
      [
        note.reason,
        money(note.amount),
        money(note.taxAmount),
        money(note.amount + note.taxAmount),
      ],
    ],
    styles: { fontSize: 8.5, cellPadding: 3.5, textColor: [9, 9, 11] },
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255] },
    columnStyles: {
      1: { halign: 'right', font: 'courier' },
      2: { halign: 'right', font: 'courier' },
      3: { halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  const filename = `MbiteOS-${isCredit ? 'CreditNote' : 'DebitNote'}-${note.noteNumber}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Generates and downloads a Customer Statement of Account A4 PDF with 4-bucket Aging Summary.
 */
export function downloadCustomerStatementPdf(params: {
  statement: CustomerStatementSummary;
  customer: CustomerProfile;
  business?: BusinessEntity | null;
  branch?: Branch | null;
}): string {
  const { statement, customer, business, branch } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const money = (v: number) => formatPdfMoney(v, statement.currencyCode);

  doc.setFillColor(9, 9, 11);
  doc.rect(0, 0, pageWidth, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(9, 9, 11);
  doc.text(business?.name || 'MbiteOS Business', margin, 15);
  doc.text('STATEMENT OF ACCOUNT', pageWidth - margin, 15, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(branch?.address || branch?.name || '', margin, 21);
  doc.text(`Period: ${statement.startDate} to ${statement.endDate}`, pageWidth - margin, 21, {
    align: 'right',
  });

  doc.setDrawColor(228, 228, 231);
  doc.line(margin, 25, pageWidth - margin, 25);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(9, 9, 11);
  doc.text(customer.fullName, margin, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(82, 82, 91);
  if (customer.companyOrTin) doc.text(`Tax ID: ${customer.companyOrTin}`, margin, 37);
  if (customer.address) doc.text(customer.address, margin, 42);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(9, 9, 11);
  doc.text(`Closing Balance Due: ${money(statement.closingBalanceDue)}`, pageWidth - margin, 34, {
    align: 'right',
  });

  // Aging Strip Table
  autoTable(doc, {
    startY: 48,
    margin: { left: margin, right: margin },
    head: [['Current', '1–30 Days Overdue', '31–60 Days Overdue', '60+ Days Overdue']],
    body: [
      [
        money(statement.aging.current),
        money(statement.aging.days1to30),
        money(statement.aging.days31to60),
        money(statement.aging.days60Plus),
      ],
    ],
    styles: { font: 'courier', fontSize: 8.5, halign: 'right', textColor: [9, 9, 11], cellPadding: 3 },
    headStyles: { fillColor: [244, 244, 245], textColor: [63, 63, 70], font: 'helvetica', halign: 'right' },
  });

  const agingEndY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 66) + 6;

  autoTable(doc, {
    startY: agingEndY,
    margin: { left: margin, right: margin },
    head: [['Date', 'Reference', 'Activity Description', 'Debit', 'Credit', 'Balance']],
    body: [
      [statement.startDate, 'OPENING', 'Opening Balance Brought Forward', '', '', money(statement.openingBalance)],
      ...statement.lines.map((l) => [
        l.date,
        l.reference,
        l.description,
        l.debit > 0 ? money(l.debit) : '—',
        l.credit > 0 ? money(l.credit) : '—',
        money(l.runningBalance),
      ]),
      [
        statement.endDate,
        'CLOSING',
        'Closing Balance Due',
        money(statement.totalInvoiced),
        money(statement.totalPaid + statement.totalWhtCredits + statement.totalCreditNotes),
        money(statement.closingBalanceDue),
      ],
    ],
    styles: { fontSize: 8, cellPadding: 2.8, textColor: [9, 9, 11] },
    headStyles: { fillColor: [9, 9, 11], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { font: 'courier', cellWidth: 22 },
      1: { font: 'courier', cellWidth: 28 },
      3: { font: 'courier', halign: 'right', cellWidth: 26 },
      4: { font: 'courier', halign: 'right', cellWidth: 26 },
      5: { font: 'courier', halign: 'right', fontStyle: 'bold', cellWidth: 28 },
    },
  });

  const safeCust = customer.fullName.replace(/[^a-zA-Z0-9-]/g, '_').slice(0, 24);
  const filename = `MbiteOS-Statement-${safeCust}-${statement.endDate}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Triggers browser download of a valid UBL 2.1 / Peppol BIS 3.0 & NRS MBS JSON payload.
 */
export function downloadUbl21JsonFile(params: {
  invoice: B2BInvoice;
  business?: BusinessEntity | null;
  branch?: Branch | null;
}): string {
  const payload = buildUbl21InvoiceJson(params.invoice, params.business, params.branch);
  const json = JSON.stringify(payload, null, 2);
  const filename = `UBL21-${params.invoice.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.json`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  return filename;
}
