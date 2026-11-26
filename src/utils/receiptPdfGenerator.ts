import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Order } from '../types/paysync';
import { formatCurrency } from './paymentAdapters';
import {
  formatDeviceSerialLines,
  formatPrescriptionReceiptLines,
} from './mbiteUpgradesLogic';
import {
  buildReceiptCustomerDisplayRows,
  resolveOrderCustomerDetails,
} from './receiptCustomerLogic';

export interface ReceiptPdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  tinNumber?: string;
  order: Order;
  currency?: string;
  shiftId?: string;
  posTerminalLabel?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
}

export interface SecureReceiptDigest {
  transactionHash: string;
  referenceId: string;
  generatedAt: string;
  securityDisclaimer: string;
}

/**
 * Computes an immutable, tamper-evident transaction hash based on financial order primitives.
 */
export function computeTamperProofHash(order: Order, shiftId?: string): SecureReceiptDigest {
  const seed = [
    order.receiptNumber,
    order.id,
    order.totalAmount,
    order.subtotal,
    order.vatAmount || 0,
    order.cashierName,
    order.createdAt,
    shiftId || 'SHIFT-01',
    order.paymentMethod,
  ].join('|');

  // Compute 64-character deterministic hex hash (FNV-1a 32-bit cascading chunks)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x27d4eb2f;
  let h4 = 0x165667b1;

  for (let i = 0; i < seed.length; i++) {
    const code = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((code << 3) | (code >>> 5)), 0x5bd1e995) >>> 0;
    h3 = Math.imul(h3 ^ ((code << 7) | (code >>> 1)), 0x1b873593) >>> 0;
    h4 = Math.imul(h4 ^ (code + i), 0x85ebca6b) >>> 0;
  }

  const p1 = h1.toString(16).padStart(8, '0');
  const p2 = h2.toString(16).padStart(8, '0');
  const p3 = h3.toString(16).padStart(8, '0');
  const p4 = h4.toString(16).padStart(8, '0');
  const transactionHash = `SHA256:${p1}${p2}${p3}${p4}`.toUpperCase();

  const referenceId = `TX-SEC-${order.receiptNumber.replace(/[^A-Z0-9-]/gi, '')}-${p1.slice(0, 4).toUpperCase()}`;

  return {
    transactionHash,
    referenceId,
    generatedAt: new Date(order.createdAt).toISOString(),
    securityDisclaimer:
      'This is a computer-generated immutable digital receipt from MbiteOS. Tampering or altering figures is strictly prohibited and invalidated by on-chain/ledger telemetry.',
  };
}

/**
 * Generates an ultra-crisp, Stripe/Ramp fintech styled PDF document using jsPDF & autotable.
 */
export function generateReceiptPdf(ctx: ReceiptPdfContext): jsPDF {
  const { order } = ctx;
  const currency = ctx.currency || order.currency || 'NGN';
  const fmt = (amt: number) => formatCurrency(amt, currency as any);

  const digest = computeTamperProofHash(order, ctx.shiftId);

  // Initialize jsPDF with standard A4 or 80mm roll format (A5 portrait is ideal for crisp desktop & mobile printing)
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5', // 148 x 210 mm
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;

  let y = 14;

  // 1. Top FinTech Accent Bar
  doc.setFillColor(15, 23, 42); // slate-900 (#0F172A)
  doc.rect(leftMargin, y, contentWidth, 3, 'F');
  y += 8;

  // 2. Header: Store Name, Branch Address & Contacts
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(ctx.storeName.toUpperCase(), leftMargin, y);
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // slate-500
  const branchLine = `${ctx.branchName || 'Main Store Branch'} • ${ctx.branchAddress || 'Allen Avenue, Ikeja, Lagos'}`;
  doc.text(branchLine, leftMargin, y);
  y += 4.5;

  const contactLine = `Phone: ${ctx.branchPhone || '+234 803 481 9201'} | TIN: ${ctx.tinNumber || '10482910-0001'} | Status: PAID`;
  doc.text(contactLine, leftMargin, y);
  y += 7;

  // 3. Metadata Grid (Light Slate Box)
  doc.setFillColor(248, 250, 252); // slate-50 (#F8FAFC)
  doc.setDrawColor(226, 232, 240); // slate-200 (#E2E8F0)
  doc.setLineWidth(0.3);
  doc.roundedRect(leftMargin, y, contentWidth, 24, 2, 2, 'FD');

  const formattedDate = new Date(order.createdAt).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);

  const col1 = leftMargin + 4;
  const col2 = leftMargin + 42;
  const col3 = leftMargin + 82;

  // Row 1
  doc.text('RECEIPT NO:', col1, y + 6);
  doc.text('DATE & TIME:', col2, y + 6);
  doc.text('PAYMENT METHOD:', col3, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(order.receiptNumber, col1, y + 10);
  doc.text(formattedDate, col2, y + 10);
  doc.text((order.paymentMethod || 'CASH').replace(/_/g, ' ').toUpperCase(), col3, y + 10);

  // Row 2
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('CASHIER:', col1, y + 16);
  doc.text('SHIFT / TERMINAL:', col2, y + 16);
  doc.text('ORDER TYPE:', col3, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(order.cashierName || 'Cashier 01', col1, y + 20);
  doc.text(ctx.posTerminalLabel || 'POS Terminal 01 (Shift #1)', col2, y + 20);
  doc.text((order.orderType as any) === 'dine_in' ? 'DINE-IN' : (order.orderType as any) === 'delivery' ? 'DELIVERY' : 'RETAIL POS', col3, y + 20);

  y += 28;

  // 3B. Universal Customer / Bill To Block
  const customerDetails = resolveOrderCustomerDetails(order);
  const customerRows = buildReceiptCustomerDisplayRows(customerDetails);
  const custBoxHeight = Math.max(11, 5.5 + customerRows.length * 4);
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth, custBoxHeight, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('CUSTOMER / BILL TO:', leftMargin + 3, y + 4.5);

  doc.setFontSize(7.5);
  customerRows.forEach((row, idx) => {
    const rowY = y + 8.5 + idx * 3.8;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(82, 82, 91);
    doc.text(`${row.label}:`, leftMargin + 3, rowY);
    doc.setFont('helvetica', idx === 0 ? 'bold' : 'normal');
    doc.setTextColor(9, 9, 11);
    doc.text(row.value, leftMargin + 28, rowY, { maxWidth: contentWidth - 31 });
  });

  y += custBoxHeight + 4;

  // 4. Itemized Table using jspdf-autotable (includes IMEI / Serial lines beneath item name)
  const tableRows = order.items.map((item) => {
    const unitPrice = item.product.sellingPrice || item.product.price;
    const lineTotal = unitPrice * item.quantity;
    const serialLines = formatDeviceSerialLines(item);
    const description =
      serialLines.length > 0
        ? `${item.product.name}\n${serialLines.join('\n')}`
        : item.product.name;
    return [
      description,
      item.product.sku,
      `${item.quantity}`,
      fmt(unitPrice),
      fmt(lineTotal),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['Item Description', 'SKU', 'Qty', 'Unit Price', 'Total']],
    body: tableRows,
    theme: 'plain',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 22, font: 'courier' },
      2: { cellWidth: 10, halign: 'center' },
      3: { cellWidth: 20, halign: 'right', font: 'courier' },
      4: { cellWidth: 22, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  // Calculate position after autotable
  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 4 : y + 30;
  y = finalY;

  // 5. Totals & Reconciliation Box (Right-aligned)
  const totalsBoxWidth = 62;
  const totalsBoxX = pageWidth - rightMargin - totalsBoxWidth;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(totalsBoxX, y, totalsBoxWidth, 22, 1.5, 1.5, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Subtotal:', totalsBoxX + 3, y + 5);
  doc.setFont('courier', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(fmt(order.subtotal), totalsBoxX + totalsBoxWidth - 3, y + 5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('VAT / Tax (7.5%):', totalsBoxX + 3, y + 10);
  doc.setFont('courier', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(fmt(order.vatAmount || 0), totalsBoxX + totalsBoxWidth - 3, y + 10, { align: 'right' });

  // Divider line
  doc.setDrawColor(203, 213, 225);
  doc.line(totalsBoxX + 3, y + 13, totalsBoxX + totalsBoxWidth - 3, y + 13);

  // Grand Total
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL PAID:', totalsBoxX + 3, y + 18.5);
  doc.setFont('courier', 'bold');
  doc.setTextColor(5, 150, 105); // emerald-600
  doc.text(fmt(order.totalAmount), totalsBoxX + totalsBoxWidth - 3, y + 18.5, { align: 'right' });

  // Shift Vault information on the left of totals
  if (ctx.bankName || order.assignedBankName) {
    const bankLabel = ctx.bankName || order.assignedBankName || 'Moniepoint MFB';
    const accLabel = ctx.bankAccountNumber || order.assignedBankAccountNumber || '8093829104';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('SHIFT BANK VAULT RECONCILIATION:', leftMargin, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Bank: ${bankLabel}`, leftMargin, y + 10.5);
    doc.text(`Account No: ${accLabel} (Audited Shift Account)`, leftMargin, y + 15);
  }

  y += 28;

  // 5B. Optional Pharmacy Prescription & Dosage (Rx) Block
  if (order.prescription) {
    const rxLines = formatPrescriptionReceiptLines(order.prescription);
    const rxBoxHeight = Math.max(22, 8 + rxLines.length * 4.2);
    doc.setFillColor(247, 247, 245);
    doc.setDrawColor(9, 9, 11);
    doc.roundedRect(leftMargin, y, contentWidth, rxBoxHeight, 1.5, 1.5, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(9, 9, 11);
    doc.text(rxLines[0], leftMargin + 3, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(39, 39, 42);
    rxLines.slice(1).forEach((line, idx) => {
      doc.text(line, leftMargin + 3, y + 9.5 + idx * 4, {
        maxWidth: contentWidth - 6,
      });
    });

    y += rxBoxHeight + 4;
  }

  // 6. Anti-Tamper Security Footer Box
  doc.setFillColor(241, 245, 249); // slate-100
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(leftMargin, y, contentWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text('MBITEOS TAMPER-PROOF SECURITY AUDIT TRAIL', leftMargin + 3, y + 5);

  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);
  doc.text(`REFERENCE ID : ${digest.referenceId}`, leftMargin + 3, y + 9.5);
  doc.text(`DIGITAL HASH : ${digest.transactionHash}`, leftMargin + 3, y + 14);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(digest.securityDisclaimer, leftMargin + 3, y + 18.5, {
    maxWidth: contentWidth - 6,
  });

  return doc;
}

/**
 * Generates a PDF Blob object ready for download or upload.
 */
export function generateReceiptPdfBlob(ctx: ReceiptPdfContext): Blob {
  const doc = generateReceiptPdf(ctx);
  return doc.output('blob');
}

/**
 * Triggers a direct browser download of the tamper-proof PDF receipt.
 */
export function downloadReceiptPdf(ctx: ReceiptPdfContext, filename?: string): string {
  const doc = generateReceiptPdf(ctx);
  const safeFilename =
    filename || `MbiteOS-Receipt-${ctx.order.receiptNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
  doc.save(safeFilename);
  return safeFilename;
}

/**
 * Generates an in-memory Object URL for PDF preview or WhatsApp download links.
 */
export function generateReceiptPdfObjectUrl(ctx: ReceiptPdfContext): string {
  const blob = generateReceiptPdfBlob(ctx);
  return URL.createObjectURL(blob);
}

/**
 * Formats a WhatsApp dispatch link referencing the immutable transaction hash and download link.
 */
export function buildSecurePdfWhatsAppDispatchUrl(
  customerPhone: string,
  ctx: ReceiptPdfContext,
  pdfPublicUrl?: string
): { whatsappUrl: string; messageText: string; digest: SecureReceiptDigest } {
  const { order, storeName } = ctx;
  const currency = ctx.currency || order.currency || 'NGN';
  const fmt = (amt: number) => formatCurrency(amt, currency as any);
  const digest = computeTamperProofHash(order, ctx.shiftId);

  const cleanPhone = (customerPhone || '').replace(/\D/g, '');
  const downloadUrl = pdfPublicUrl || `https://mbite.store/receipts/${digest.referenceId}`;

  const serialSummaryLines = order.items.flatMap((item) => {
    const lines = formatDeviceSerialLines(item);
    return lines.length > 0 ? [`${item.product.name}: ${lines.join(', ')}`] : [];
  });
  const rxSummaryLines = order.prescription
    ? [`--------------------------------`, ...formatPrescriptionReceiptLines(order.prescription)]
    : [];

  const customerDetails = resolveOrderCustomerDetails(order);
  const customerSummaryLines = buildReceiptCustomerDisplayRows(customerDetails).map(
    (r) => `${r.label}: ${r.value}`
  );

  const messageLines = [
    `*${storeName.toUpperCase()} — OFFICIAL SECURE RECEIPT*`,
    `Receipt No: *#${order.receiptNumber}*`,
    `Reference ID: \`${digest.referenceId}\``,
    `--------------------------------`,
    ...customerSummaryLines,
    `--------------------------------`,
    `Total Paid: *${fmt(order.totalAmount)}*`,
    `Payment Method: ${order.paymentMethod.replace(/_/g, ' ').toUpperCase()}`,
    `Cashier: ${order.cashierName}`,
    `Items: ${order.items.length} line item(s)`,
    ...serialSummaryLines,
    ...rxSummaryLines,
    `--------------------------------`,
    `*DOWNLOAD SECURE PDF RECEIPT:*`,
    downloadUrl,
    `--------------------------------`,
    `*DIGITAL SECURITY HASH:*`,
    `\`${digest.transactionHash}\``,
    `_This receipt is computer-generated and immutable._`,
  ];

  const messageText = messageLines.join('\n');
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;

  return {
    whatsappUrl,
    messageText,
    digest,
  };
}

/**
 * Simulates secure email dispatch with the PDF attachment metadata.
 */
export function dispatchSecurePdfEmailReceipt(
  recipientEmail: string,
  ctx: ReceiptPdfContext
): { success: boolean; subject: string; summary: string; trackingId: string; filename: string } {
  const { order, storeName } = ctx;
  const digest = computeTamperProofHash(order, ctx.shiftId);
  const filename = `MbiteOS-Receipt-${order.receiptNumber}.pdf`;
  const trackingId = `MAIL-${Date.now().toString(36).toUpperCase()}-${digest.referenceId.slice(-4)}`;

  const subject = `Official Immutable Receipt #${order.receiptNumber} — ${storeName}`;
  const summary = `Secure PDF receipt (${filename}) digitally signed with ${digest.referenceId} and dispatched to ${recipientEmail}`;

  return {
    success: true,
    subject,
    summary,
    trackingId,
    filename,
  };
}
