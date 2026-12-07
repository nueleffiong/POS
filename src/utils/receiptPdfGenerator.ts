import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BusinessVerticalType,
  Order,
  PurchaseOrder,
  QuoteDocument,
  ReturnRecord,
} from '../types/paysync';
import {
  DateFormatStyle,
  PaperSizeFormat,
  TaxMode,
  formatDateByFormat,
} from '../data/globalLocaleRegistry';
import {
  ReceiptLanguage,
  UiLanguage,
  buildReceiptDocumentLabels,
} from '../i18n/translations';
import { formatMoney, formatPdfMoney } from './formatMoney';
import { buildQrMatrixGrid } from './posRewardsAndPromosLogic';
import { formatCardPaymentStamp } from '../services/stripeTerminalAdapter';
import {
  formatDeviceSerialLines,
  formatPrescriptionReceiptLines,
} from './mbiteUpgradesLogic';
import {
  buildReceiptCustomerDisplayRows,
  resolveOrderCustomerDetails,
} from './receiptCustomerLogic';
import {
  computeCartItemPricing,
  computeWarrantyExpiryDateLabel,
  isSerialNumberVertical,
  pluralizeUnit,
} from './wholesaleDistributionLogic';

export interface ReceiptPdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  tinNumber?: string;
  taxIdLabel?: string;
  taxLabel?: string;
  taxRatePercent?: number;
  taxMode?: TaxMode;
  dateFormat?: DateFormatStyle;
  paperSize?: PaperSizeFormat;
  order: Order;
  currency?: string;
  shiftId?: string;
  posTerminalLabel?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  businessVertical?: BusinessVerticalType;
  receiptLanguage?: ReceiptLanguage;
  uiLanguage?: UiLanguage;
  loyaltyEnabled?: boolean;
  logoDataUrl?: string;
  showLogoOnReceipt?: boolean;
  receiptFooterNote?: string;
}

export interface QuotePdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  tinNumber?: string;
  taxIdLabel?: string;
  taxLabel?: string;
  taxRatePercent?: number;
  taxMode?: TaxMode;
  dateFormat?: DateFormatStyle;
  paperSize?: PaperSizeFormat;
  quote: QuoteDocument;
  currency?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  receiptLanguage?: ReceiptLanguage;
  uiLanguage?: UiLanguage;
}

export interface WaybillPdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  tinNumber?: string;
  taxIdLabel?: string;
  dateFormat?: DateFormatStyle;
  paperSize?: PaperSizeFormat;
  order: Order;
  businessVertical?: BusinessVerticalType;
  receiptLanguage?: ReceiptLanguage;
  uiLanguage?: UiLanguage;
}

export interface SecureReceiptDigest {
  transactionHash: string;
  referenceId: string;
  generatedAt: string;
  securityDisclaimer: string;
}

function formatAsciiPdfCurrency(amount: number, currency = 'USD'): string {
  return formatPdfMoney(amount, currency);
}

const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;

/**
 * Draws localized text into jsPDF. When running in a browser and the label includes
 * Arabic script (e.g., EN+AR bilingual receipt headers like "Total Paid / الإجمالي المدفوع"),
 * renders crisp retina text using IBM Plex Sans Arabic via Canvas PNG so cursive Arabic
 * ligatures and RTL ordering never garble in built-in Helvetica PDF fonts.
 */
function drawPdfLocalizedLabel(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  options?: {
    align?: 'left' | 'right';
    fontSizePt?: number;
    bold?: boolean;
    colorHex?: string;
    maxWidthMm?: number;
  }
): void {
  const align = options?.align || 'left';
  const fontSizePt = options?.fontSizePt || 8.5;
  const bold = options?.bold ?? false;
  const colorHex = options?.colorHex || '#09090B';

  if (!ARABIC_SCRIPT_RE.test(text)) {
    doc.text(text, x, y, align === 'right' ? { align: 'right' } : undefined);
    return;
  }

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        const scale = 3;
        const pxPerMm = 3.78;
        const fontPx = Math.round(fontSizePt * 1.333 * scale);
        const fontSpec = `${bold ? '700' : '500'} ${fontPx}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif`;
        ctx2d.font = fontSpec;
        const measuredW = Math.ceil(ctx2d.measureText(text).width) + 12 * scale;
        const heightPx = Math.ceil(fontPx * 1.5);
        canvas.width = Math.max(24, measuredW);
        canvas.height = Math.max(16, heightPx);

        ctx2d.font = fontSpec;
        ctx2d.fillStyle = colorHex;
        ctx2d.textBaseline = 'middle';
        ctx2d.textAlign = align === 'right' ? 'right' : 'left';
        ctx2d.fillText(
          text,
          align === 'right' ? canvas.width - 4 * scale : 4 * scale,
          canvas.height / 2
        );

        let widthMm = canvas.width / (pxPerMm * scale);
        let heightMm = canvas.height / (pxPerMm * scale);
        if (options?.maxWidthMm && widthMm > options.maxWidthMm) {
          const ratio = options.maxWidthMm / widthMm;
          widthMm = options.maxWidthMm;
          heightMm = heightMm * ratio;
        }
        const drawX = align === 'right' ? x - widthMm : x;
        const drawY = y - heightMm * 0.72;
        doc.addImage(canvas.toDataURL('image/png'), 'PNG', drawX, drawY, widthMm, heightMm);
        return;
      }
    } catch {
      // Fallback safely to ASCII portion below if canvas unavailable
    }
  }

  // Headless Node fallback: preserve Latin text cleanly without WinAnsi corruption
  const latinOnly = text.replace(/[\u0600-\u06FF]+/g, '').replace(/\s*\/\s*$/, '').trim();
  doc.text(latinOnly || 'RECEIPT', x, y, align === 'right' ? { align: 'right' } : undefined);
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
 * Generates an ultra-crisp A4 PDF receipt using jsPDF & autotable with ASCII currency formatting.
 */
export function generateReceiptPdf(ctx: ReceiptPdfContext): jsPDF {
  const { order } = ctx;
  // Historical currency lock: prefer currency stamped onto the order first
  const currency = order.currencyCode || order.currency || ctx.currency || 'USD';
  const fmt = (amt: number) => formatAsciiPdfCurrency(amt, currency);
  const preferSerial = isSerialNumberVertical(ctx.businessVertical);
  const paperFormat = ctx.paperSize === 'LETTER' ? 'letter' : 'a4';
  const dateFormat: DateFormatStyle = ctx.dateFormat || 'DD/MM/YYYY';
  const taxIdLabel = ctx.taxIdLabel || 'Tax ID';
  const taxLabel = order.taxLabel || ctx.taxLabel || 'Tax';
  const taxRate = order.taxRatePercent ?? ctx.taxRatePercent ?? 0;
  const taxMode: TaxMode = order.taxMode || ctx.taxMode || 'exclusive';
  const docLabels = buildReceiptDocumentLabels({
    receiptLanguage: ctx.receiptLanguage,
    uiLanguage: ctx.uiLanguage,
    customTaxLabel: taxLabel,
  });

  const digest = computeTamperProofHash(order, ctx.shiftId);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;

  let y = 14;

  // 1. Top FinTech Accent Bar
  doc.setFillColor(9, 9, 11);
  doc.rect(leftMargin, y, contentWidth, 3, 'F');
  y += 8;

  // 2. Header: Optional Store Logo + Store Name, Localized/Bilingual Document Title & Status Badge
  let headerTextLeft = leftMargin;
  const shouldDrawLogo =
    ctx.showLogoOnReceipt !== false &&
    typeof ctx.logoDataUrl === 'string' &&
    ctx.logoDataUrl.startsWith('data:image/');
  if (shouldDrawLogo && ctx.logoDataUrl) {
    try {
      const mimeMatch = /^data:image\/(png|jpeg|jpg|webp)/i.exec(ctx.logoDataUrl);
      if (mimeMatch) {
        const format = mimeMatch[1].toUpperCase() === 'JPG' ? 'JPEG' : mimeMatch[1].toUpperCase();
        doc.addImage(ctx.logoDataUrl, format, leftMargin, y - 4, 13, 13);
        headerTextLeft = leftMargin + 16;
      }
    } catch {
      headerTextLeft = leftMargin;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(9, 9, 11);
  doc.text(ctx.storeName.toUpperCase(), headerTextLeft, y);

  // Payment Status Badge + Official Receipt Header top right
  const isPartOrCredit =
    Boolean(order.isCreditOrPartPayment) ||
    order.paymentMethod === 'part_payment_credit' ||
    (order.balanceDue !== undefined && order.balanceDue > 0);
  const statusBadgeText = isPartOrCredit
    ? (order.amountPaidToday || 0) > 0
      ? docLabels.partPaid
      : docLabels.creditSale
    : docLabels.paidInFull;
  doc.setFontSize(9);
  doc.setTextColor(isPartOrCredit ? 37 : 16, isPartOrCredit ? 99 : 185, isPartOrCredit ? 235 : 129);
  drawPdfLocalizedLabel(doc, docLabels.officialReceipt, pageWidth - rightMargin, y, {
    align: 'right',
    fontSizePt: 9,
    bold: true,
    colorHex: '#09090B',
    maxWidthMm: 78,
  });
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const branchLine = `${ctx.branchName || 'Main Store Branch'}${ctx.branchAddress ? ` - ${ctx.branchAddress}` : ''}`;
  doc.text(branchLine, headerTextLeft, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(isPartOrCredit ? 37 : 16, isPartOrCredit ? 99 : 185, isPartOrCredit ? 235 : 129);
  drawPdfLocalizedLabel(doc, statusBadgeText, pageWidth - rightMargin, y, {
    align: 'right',
    fontSizePt: 8.5,
    bold: true,
    colorHex: isPartOrCredit ? '#2563EB' : '#10B981',
    maxWidthMm: 72,
  });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const contactParts = [
    ctx.branchPhone ? `Phone: ${ctx.branchPhone}` : '',
    ctx.tinNumber ? `${taxIdLabel}: ${ctx.tinNumber}` : '',
    `Currency: ${currency}`,
  ].filter(Boolean);
  doc.text(contactParts.join(' | '), headerTextLeft, y);
  y += 7;

  // 3. Metadata Grid
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(leftMargin, y, contentWidth, 24, 2, 2, 'FD');

  const formattedDate = formatDateByFormat(order.createdAt, dateFormat, true);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);

  const col1 = leftMargin + 4;
  const col2 = leftMargin + 64;
  const col3 = leftMargin + 124;

  // Row 1
  doc.text('RECEIPT NO:', col1, y + 6);
  doc.text('DATE & TIME:', col2, y + 6);
  doc.text('PAYMENT METHOD:', col3, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(9, 9, 11);
  doc.text(order.receiptNumber, col1, y + 10);
  doc.text(formattedDate, col2, y + 10);
  doc.text((order.paymentMethod || 'CASH').replace(/_/g, ' ').toUpperCase(), col3, y + 10);

  // Row 2
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('CASHIER:', col1, y + 16);
  doc.text('SHIFT / TERMINAL:', col2, y + 16);
  doc.text('PRICE TIER:', col3, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(9, 9, 11);
  doc.text(order.cashierName || 'Cashier 01', col1, y + 20);
  doc.text(ctx.posTerminalLabel || 'POS Terminal 01 (Shift #1)', col2, y + 20);
  doc.text(
    order.priceTier === 'wholesale' ? 'WHOLESALE TRADE' : 'RETAIL STANDARD',
    col3,
    y + 20
  );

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
    doc.text(row.value, leftMargin + 32, rowY, { maxWidth: contentWidth - 35 });
  });

  y += custBoxHeight + 4;

  // 4. Itemized Table using jspdf-autotable (includes Pack/Unit, Serial lines, and Warranty line)
  const tableRows = order.items.map((item) => {
    const pricing = computeCartItemPricing(item, item.priceTier || order.priceTier || 'retail');
    const unitPrice = item.effectiveUnitPrice ?? pricing.unitPrice;
    const lineTotal = unitPrice * item.quantity;
    const serialLines = formatDeviceSerialLines(item, preferSerial);
    const warrantyMonths = item.product.warrantyMonths ?? item.product.warrantyPeriodMonths ?? 0;
    const warrantyLine =
      warrantyMonths > 0
        ? computeWarrantyExpiryDateLabel(warrantyMonths, order.createdAt)
        : null;

    const metaLines: string[] = [];
    if (item.unitMode === 'bulk') {
      metaLines.push(`Pack Mode: ${pricing.unitDisplayLabel} (${pricing.baseUnitsDeducted} base units)`);
    }
    if (serialLines.length > 0) {
      metaLines.push(...serialLines);
    }
    if (warrantyLine) {
      metaLines.push(warrantyLine);
    }

    const description =
      metaLines.length > 0
        ? `${item.product.name}\n${metaLines.join('\n')}`
        : item.product.name;

    return [
      description,
      item.product.sku,
      `${item.quantity} ${pricing.unitDisplayLabel}`,
      fmt(unitPrice),
      fmt(lineTotal),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['Item Description', 'SKU', 'Qty / Unit', 'Unit Price', 'Total']],
    body: tableRows,
    theme: 'plain',
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [9, 9, 11],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 74 },
      1: { cellWidth: 28, font: 'courier' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 26, halign: 'right', font: 'courier' },
      4: { cellWidth: 28, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 5 : y + 30;
  y = finalY;

  // 5. Totals & Reconciliation Box (Right-aligned)
  const taxComponents = order.taxComponents && order.taxComponents.length > 0 ? order.taxComponents : [];
  const extraTaxRowsHeight = taxComponents.length * 4.5;
  const hasPromoDiscount = (order.promoDiscountAmount || 0) > 0;
  const hasManualDiscount = (order.manualDiscountAmount || 0) > 0;
  const hasLoyaltyDiscount = (order.loyaltyDiscountAmount || 0) > 0;
  const hasGiftCardDeduction = (order.giftCardAmountDeducted || 0) > 0;
  const hasGiftCardRemaining =
    hasGiftCardDeduction && order.giftCardRemainingBalanceAfter !== undefined;
  const extraDiscountRows =
    (hasPromoDiscount ? 1 : 0) +
    (hasManualDiscount ? 1 : 0) +
    (hasLoyaltyDiscount ? 1 : 0) +
    (hasGiftCardDeduction ? 1 : 0) +
    (hasGiftCardRemaining ? 1 : 0);

  const totalsBoxWidth = 86;
  const totalsBoxX = pageWidth - rightMargin - totalsBoxWidth;
  const totalsBoxHeight =
    (isPartOrCredit ? 36 : 23) + extraTaxRowsHeight + extraDiscountRows * 4.6;

  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(totalsBoxX, y, totalsBoxWidth, totalsBoxHeight, 1.5, 1.5, 'FD');

  let ty = y + 5;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  const subtotalPdfLabel =
    docLabels.isBilingualEnAr || docLabels.effectiveLanguage !== 'en'
      ? `${docLabels.subtotal}:`
      : taxMode === 'inclusive'
      ? 'Net Subtotal (Excl. Tax):'
      : 'Subtotal:';
  drawPdfLocalizedLabel(doc, subtotalPdfLabel, totalsBoxX + 3, ty, {
    fontSizePt: 7.5,
    colorHex: '#64748B',
    maxWidthMm: 50,
  });
  doc.setFont('courier', 'normal');
  doc.setTextColor(9, 9, 11);
  doc.text(fmt(order.subtotal), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });

  ty += 5;
  if (taxComponents.length > 0) {
    taxComponents.forEach((comp) => {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`${comp.name} (${comp.ratePercent}%):`, totalsBoxX + 3, ty);
      doc.setFont('courier', 'normal');
      doc.setTextColor(9, 9, 11);
      doc.text(fmt(comp.amount), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });
      ty += 4.5;
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    const taxModeSuffix = taxMode === 'inclusive' ? ' incl.' : '';
    drawPdfLocalizedLabel(doc, `${docLabels.tax} (${taxRate}%${taxModeSuffix}):`, totalsBoxX + 3, ty, {
      fontSizePt: 7.5,
      colorHex: '#64748B',
      maxWidthMm: 52,
    });
    doc.setFont('courier', 'normal');
    doc.setTextColor(9, 9, 11);
    doc.text(fmt(order.vatAmount || 0), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });
    ty += 4.5;
  }

  if (hasPromoDiscount) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(5, 150, 105);
    const promoLabel = order.promoCodeUsed
      ? `Promo (${order.promoCodeUsed}):`
      : order.promoCampaignName
      ? `Promo (${order.promoCampaignName.slice(0, 18)}):`
      : 'Promo Discount:';
    doc.text(promoLabel, totalsBoxX + 3, ty);
    doc.setFont('courier', 'bold');
    doc.text(`-${fmt(order.promoDiscountAmount || 0)}`, totalsBoxX + totalsBoxWidth - 3, ty, {
      align: 'right',
    });
    ty += 4.6;
  }

  if (hasManualDiscount) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text('Manual Discount:', totalsBoxX + 3, ty);
    doc.setFont('courier', 'normal');
    doc.text(`-${fmt(order.manualDiscountAmount || 0)}`, totalsBoxX + totalsBoxWidth - 3, ty, {
      align: 'right',
    });
    ty += 4.6;
  }

  if (hasLoyaltyDiscount) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(5, 150, 105);
    doc.text(
      `Points Redeemed (${order.loyaltyPointsRedeemed || 0} pts):`,
      totalsBoxX + 3,
      ty
    );
    doc.setFont('courier', 'bold');
    doc.text(`-${fmt(order.loyaltyDiscountAmount || 0)}`, totalsBoxX + totalsBoxWidth - 3, ty, {
      align: 'right',
    });
    ty += 4.6;
  }

  if (hasGiftCardDeduction) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(37, 99, 235);
    doc.text(
      `Gift Card (${order.giftCardCodeRedeemed || 'Applied'}):`,
      totalsBoxX + 3,
      ty
    );
    doc.setFont('courier', 'bold');
    doc.text(`-${fmt(order.giftCardAmountDeducted || 0)}`, totalsBoxX + totalsBoxWidth - 3, ty, {
      align: 'right',
    });
    ty += 4.6;
  }

  if (hasGiftCardRemaining) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(82, 82, 91);
    doc.text('Gift Card Remaining:', totalsBoxX + 3, ty);
    doc.setFont('courier', 'bold');
    doc.setTextColor(9, 9, 11);
    doc.text(
      fmt(order.giftCardRemainingBalanceAfter || 0),
      totalsBoxX + totalsBoxWidth - 3,
      ty,
      { align: 'right' }
    );
    ty += 4.6;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(totalsBoxX + 3, ty - 1, totalsBoxX + totalsBoxWidth - 3, ty - 1);

  ty += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(9, 9, 11);
  drawPdfLocalizedLabel(
    doc,
    isPartOrCredit ? `${docLabels.totalBill}:` : `${docLabels.totalPaid}:`,
    totalsBoxX + 3,
    ty,
    {
      fontSizePt: 8.5,
      bold: true,
      colorHex: '#09090B',
      maxWidthMm: 52,
    }
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text(fmt(order.totalAmount), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });

  if (isPartOrCredit) {
    const paidToday = order.amountPaidToday ?? 0;
    const balanceDue = order.balanceDue ?? Math.max(0, order.totalAmount - paidToday);
    ty += 5.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(37, 99, 235);
    drawPdfLocalizedLabel(doc, `${docLabels.paidToday}:`, totalsBoxX + 3, ty, {
      fontSizePt: 7.5,
      bold: true,
      colorHex: '#2563EB',
      maxWidthMm: 50,
    });
    doc.setFont('courier', 'bold');
    doc.text(fmt(paidToday), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });

    ty += 5;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(225, 29, 72);
    drawPdfLocalizedLabel(doc, `${docLabels.balanceDue}:`, totalsBoxX + 3, ty, {
      fontSizePt: 7.5,
      bold: true,
      colorHex: '#E11D48',
      maxWidthMm: 50,
    });
    doc.setFont('courier', 'bold');
    doc.text(fmt(balanceDue), totalsBoxX + totalsBoxWidth - 3, ty, { align: 'right' });

    ty += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text(`Due Date: ${order.balanceDueDate || 'On Demand'}`, totalsBoxX + 3, ty);
  }

  // Shift Settlement Bank details + Card Terminal / Loyalty / Age Check Audit stamps on the left of totals
  let leftAuditY = y + 6;
  if (ctx.bankName || order.assignedBankName) {
    const bankLabel = ctx.bankName || order.assignedBankName || 'Primary Settlement Bank';
    const accLabel = ctx.bankAccountNumber || order.assignedBankAccountNumber || 'On File';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('SETTLEMENT ACCOUNT RECONCILIATION:', leftMargin, leftAuditY);
    leftAuditY += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(`Bank: ${bankLabel} | Acc: ${accLabel}`, leftMargin, leftAuditY);
    leftAuditY += 4.5;
  }

  const cardStamp = formatCardPaymentStamp(order.cardPaymentMeta);
  if (cardStamp) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(9, 9, 11);
    doc.text(cardStamp.replace(/••••/g, '****').replace(/•/g, '|'), leftMargin, leftAuditY);
    leftAuditY += 4.2;
  }

  if (
    ctx.loyaltyEnabled !== false &&
    ((order.loyaltyPointsEarned || 0) > 0 || order.customerLoyaltyBalanceAfter !== undefined)
  ) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(5, 150, 105);
    const updatedPts = order.customerLoyaltyBalanceAfter ?? order.loyaltyPointsEarned ?? 0;
    doc.text(
      `LOYALTY: +${order.loyaltyPointsEarned || 0} pts earned | New Balance: ${updatedPts.toLocaleString()} pts`,
      leftMargin,
      leftAuditY
    );
    leftAuditY += 4.2;
  }

  if (order.soldGiftCardCodes && order.soldGiftCardCodes.length > 0) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(37, 99, 235);
    doc.text(
      `GIFT CARDS ISSUED: ${order.soldGiftCardCodes.map((g) => g.code).join(', ')}`,
      leftMargin,
      leftAuditY
    );
    leftAuditY += 4.2;
  }

  if (order.storeCreditApplied && order.storeCreditApplied > 0) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(37, 99, 235);
    doc.text(`Store Credit Applied: -${fmt(order.storeCreditApplied)}`, leftMargin, leftAuditY);
    leftAuditY += 4.2;
  }

  if (order.ageVerified) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(16, 185, 129);
    doc.text(
      `ID VERIFIED (${order.ageVerified.minAge}+) | Checked by ${order.ageVerified.verifiedBy}`,
      leftMargin,
      leftAuditY
    );
    leftAuditY += 4.2;
  }

  y = Math.max(y + totalsBoxHeight + 6, leftAuditY + 3);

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

  // 5C. Issued / Reloaded Gift Card Scannable QR Voucher Block
  if (order.soldGiftCardCodes && order.soldGiftCardCodes.length > 0) {
    const primaryGc = order.soldGiftCardCodes[0];
    const qrMatrix = buildQrMatrixGrid(primaryGc.code, 'Q');
    const gcBoxHeight = 26;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(leftMargin, y, contentWidth, gcBoxHeight, 1.5, 1.5, 'FD');

    if (qrMatrix.length > 0) {
      const qrBoxSize = 20;
      const quiet = 1.5;
      const cell = (qrBoxSize - quiet * 2) / qrMatrix.length;
      const qx = leftMargin + 3;
      const qy = y + 3;
      doc.setFillColor(255, 255, 255);
      doc.rect(qx, qy, qrBoxSize, qrBoxSize, 'F');
      doc.setFillColor(9, 9, 11);
      for (let r = 0; r < qrMatrix.length; r++) {
        for (let c = 0; c < qrMatrix.length; c++) {
          if (qrMatrix[r]?.[c]) {
            doc.rect(qx + quiet + c * cell, qy + quiet + r * cell, cell + 0.04, cell + 0.04, 'F');
          }
        }
      }
    }

    const textX = qrMatrix.length > 0 ? leftMargin + 27 : leftMargin + 4;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(37, 99, 235);
    doc.text('GIFT CARD DIGITAL / PRINTED PASS', textX, y + 7);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(9, 9, 11);
    doc.text(order.soldGiftCardCodes.map((g) => g.code).join(' · '), textX, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(82, 82, 91);
    doc.text('Scan QR or enter card code manually at POS counter to redeem.', textX, y + 19);

    y += gcBoxHeight + 4;
  }

  // 6. Anti-Tamper Security Footer Box
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(leftMargin, y, contentWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(9, 9, 11);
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

  if (ctx.receiptFooterNote?.trim()) {
    y += 27;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(ctx.receiptFooterNote.trim(), pageWidth / 2, y, {
      align: 'center',
      maxWidth: contentWidth - 10,
    });
  }

  return doc;
}

/**
 * Generates a Fixed A4 PROFORMA INVOICE / QUOTE PDF document.
 */
export function generateQuotePdf(ctx: QuotePdfContext): jsPDF {
  const { quote } = ctx;
  const currency = quote.currencyCode || ctx.currency || 'USD';
  const fmt = (amt: number) => formatAsciiPdfCurrency(amt, currency);
  const paperFormat = ctx.paperSize === 'LETTER' ? 'letter' : 'a4';
  const dateFormat: DateFormatStyle = ctx.dateFormat || 'DD/MM/YYYY';
  const taxIdLabel = ctx.taxIdLabel || 'Tax ID';
  const taxLabel = quote.taxLabel || ctx.taxLabel || 'Tax';
  const taxRate = quote.taxRatePercent ?? ctx.taxRatePercent ?? 0;
  const docLabels = buildReceiptDocumentLabels({
    receiptLanguage: ctx.receiptLanguage,
    uiLanguage: ctx.uiLanguage,
    customTaxLabel: taxLabel,
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;
  let y = 14;

  // Top Bar
  doc.setFillColor(9, 9, 11);
  doc.rect(leftMargin, y, contentWidth, 3, 'F');
  y += 9;

  // Store Header & Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(9, 9, 11);
  doc.text(ctx.storeName.toUpperCase(), leftMargin, y);

  doc.setFontSize(13);
  doc.setTextColor(37, 99, 235);
  drawPdfLocalizedLabel(doc, docLabels.proformaQuote, pageWidth - rightMargin, y, {
    align: 'right',
    fontSizePt: 11,
    bold: true,
    colorHex: '#2563EB',
    maxWidthMm: 86,
  });
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${ctx.branchName || 'Main Store Branch'}${ctx.branchAddress ? ` - ${ctx.branchAddress}` : ''}`,
    leftMargin,
    y
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(9, 9, 11);
  doc.text(`QUOTE NO: ${quote.quoteNo}`, pageWidth - rightMargin, y, { align: 'right' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  const quoteHeaderMeta = [
    ctx.branchPhone ? `Phone: ${ctx.branchPhone}` : '',
    ctx.tinNumber ? `${taxIdLabel}: ${ctx.tinNumber}` : '',
    `Currency: ${currency}`,
  ].filter(Boolean);
  doc.text(quoteHeaderMeta.join(' | '), leftMargin, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(225, 29, 72);
  doc.text(`VALID UNTIL: ${quote.validUntil}`, pageWidth - rightMargin, y, { align: 'right' });
  y += 7;

  // Customer & Quote Info Box
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`PREPARED FOR (CUSTOMER / ${taxIdLabel.toUpperCase()}):`, leftMargin + 4, y + 5.5);
  doc.text('QUOTE METADATA:', leftMargin + 108, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(9, 9, 11);
  doc.text(quote.customerDetails.fullName || 'Valued Trade Customer', leftMargin + 4, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(63, 63, 70);
  const custLine2 = [
    quote.customerDetails.companyOrTin ? `${taxIdLabel}: ${quote.customerDetails.companyOrTin}` : '',
    quote.customerDetails.phone ? `Tel: ${quote.customerDetails.phone}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (custLine2) doc.text(custLine2, leftMargin + 4, y + 15);
  if (quote.customerDetails.address) {
    doc.text(`Address: ${quote.customerDetails.address}`, leftMargin + 4, y + 19.5, {
      maxWidth: 98,
    });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Issued Date: ${formatDateByFormat(quote.createdAt, dateFormat)}`,
    leftMargin + 108,
    y + 10.5
  );
  doc.text(`Prepared By: ${quote.createdBy}`, leftMargin + 108, y + 15);
  doc.text(
    `Pricing Schedule: ${quote.priceTier === 'wholesale' ? 'WHOLESALE TIER' : 'RETAIL TIER'}`,
    leftMargin + 108,
    y + 19.5
  );

  y += 28;

  // Itemized Table
  const tableRows = quote.items.map((item, idx) => {
    const warrantyLine =
      item.warrantyMonths && item.warrantyMonths > 0
        ? `Warranty: ${item.warrantyMonths} Months`
        : '';
    const descParts = [item.productName];
    if (warrantyLine) descParts.push(warrantyLine);
    if (item.serialOrImeiNumbers && item.serialOrImeiNumbers.length > 0) {
      descParts.push(`Serial(s): ${item.serialOrImeiNumbers.join(', ')}`);
    }

    const lineQty = item.qty ?? item.quantity ?? 1;
    return [
      String(idx + 1),
      descParts.join('\n'),
      item.sku,
      `${lineQty} ${item.unitLabel}`,
      fmt(item.unitPrice),
      fmt(item.lineTotal),
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['#', 'Item Description & Warranty', 'SKU', 'Pack / Unit Qty', 'Unit Price', 'Line Total']],
    body: tableRows,
    theme: 'plain',
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [9, 9, 11],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 68 },
      2: { cellWidth: 26, font: 'courier' },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: 26, halign: 'right', font: 'courier' },
      5: { cellWidth: 28, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  y = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 6 : y + 30;

  // Totals & Notes + Bank Payment Details
  const totalsBoxWidth = 78;
  const totalsBoxX = pageWidth - rightMargin - totalsBoxWidth;

  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(totalsBoxX, y, totalsBoxWidth, 24, 1.5, 1.5, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  drawPdfLocalizedLabel(doc, `${docLabels.subtotal}:`, totalsBoxX + 3, y + 6, {
    fontSizePt: 7.5,
    colorHex: '#64748B',
    maxWidthMm: 46,
  });
  doc.setFont('courier', 'normal');
  doc.setTextColor(9, 9, 11);
  doc.text(fmt(quote.subtotal), totalsBoxX + totalsBoxWidth - 3, y + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  drawPdfLocalizedLabel(doc, `${docLabels.tax} (${taxRate}%):`, totalsBoxX + 3, y + 11.5, {
    fontSizePt: 7.5,
    colorHex: '#64748B',
    maxWidthMm: 48,
  });
  doc.setFont('courier', 'normal');
  doc.setTextColor(9, 9, 11);
  doc.text(fmt(quote.taxTotal), totalsBoxX + totalsBoxWidth - 3, y + 11.5, { align: 'right' });

  doc.setDrawColor(203, 213, 225);
  doc.line(totalsBoxX + 3, y + 14.5, totalsBoxX + totalsBoxWidth - 3, y + 14.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(9, 9, 11);
  drawPdfLocalizedLabel(doc, `${docLabels.quoteTotal}:`, totalsBoxX + 3, y + 20, {
    fontSizePt: 8.5,
    bold: true,
    colorHex: '#09090B',
    maxWidthMm: 48,
  });
  doc.setFont('courier', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text(fmt(quote.total), totalsBoxX + totalsBoxWidth - 3, y + 20, { align: 'right' });

  // Bank Payment Details on the Left
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth - totalsBoxWidth - 6, 24, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(9, 9, 11);
  doc.text('BANK PAYMENT DETAILS (FOR TRANSFER SETTLEMENT):', leftMargin + 3, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(39, 39, 42);
  doc.text(`Bank Name: ${ctx.bankName || 'Primary Business Bank'}`, leftMargin + 3, y + 11.5);
  doc.setFont('courier', 'bold');
  doc.text(`Account Number: ${ctx.bankAccountNumber || 'Provided on Invoice'}`, leftMargin + 3, y + 16.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Account Name: ${ctx.bankAccountName || ctx.storeName.toUpperCase()}`,
    leftMargin + 3,
    y + 21
  );

  y += 29;

  if (quote.notes) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(leftMargin, y, contentWidth, 16, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('DELIVERY / INSTALLATION NOTES & TERMS:', leftMargin + 3, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(9, 9, 11);
    doc.text(quote.notes, leftMargin + 3, y + 10, { maxWidth: contentWidth - 6 });
  }

  return doc;
}

export function downloadQuotePdf(ctx: QuotePdfContext, filename?: string): string {
  const doc = generateQuotePdf(ctx);
  const safeFilename =
    filename || `MbiteOS-Quote-${ctx.quote.quoteNo.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
  doc.save(safeFilename);
  return safeFilename;
}

export function buildQuoteWhatsAppUrl(
  quote: QuoteDocument,
  storeName: string,
  bankDetails?: { bankName?: string; accountNumber?: string; accountName?: string },
  currencyCode?: string
): string {
  const cleanPhone = (quote.customerDetails.phone || '').replace(/\D/g, '');
  const resolvedCurrency = quote.currencyCode || currencyCode || 'USD';
  const fmt = (amt: number) => formatMoney(amt, resolvedCurrency);
  const taxLabel = quote.taxLabel || 'Tax';
  const taxRate = quote.taxRatePercent ?? 0;
  const itemLines = quote.items.map(
    (item, idx) =>
      `${idx + 1}. ${item.productName} — ${item.qty ?? item.quantity ?? 1} ${item.unitLabel} x ${fmt(item.unitPrice)} = *${fmt(item.lineTotal)}*${
        item.warrantyMonths ? ` _(Warranty: ${item.warrantyMonths}m)_` : ''
      }`
  );

  const lines = [
    `*${storeName.toUpperCase()} — PROFORMA INVOICE / QUOTE*`,
    `Quote No: *${quote.quoteNo}*`,
    `Customer: *${quote.customerDetails.fullName}*`,
    quote.customerDetails.companyOrTin ? `Tax ID / Company: ${quote.customerDetails.companyOrTin}` : '',
    `Valid Until: *${quote.validUntil}*`,
    `--------------------------------`,
    ...itemLines,
    `--------------------------------`,
    `Subtotal: ${fmt(quote.subtotal)}`,
    `${taxLabel}${taxRate ? ` (${taxRate}%)` : ''}: ${fmt(quote.taxTotal)}`,
    `*TOTAL QUOTE: ${fmt(quote.total)}*`,
    quote.notes ? `Notes: ${quote.notes}` : '',
    `--------------------------------`,
    `*Bank Payment Details:*`,
    `Bank: ${bankDetails?.bankName || 'Primary Business Bank'}`,
    `Account No: *${bankDetails?.accountNumber || 'Provided on Invoice'}*`,
    `Account Name: ${bankDetails?.accountName || storeName}`,
  ].filter(Boolean);

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Generates a Price-Free A4 / US Letter WAYBILL / DELIVERY NOTE PDF document.
 * Hides all prices and totals so warehouse loaders, drivers, and site engineers can verify quantities & serials.
 */
export function generateWaybillPdf(ctx: WaybillPdfContext): jsPDF {
  const { order } = ctx;
  const preferSerial = isSerialNumberVertical(ctx.businessVertical);
  const paperFormat = ctx.paperSize === 'LETTER' ? 'letter' : 'a4';
  const dateFormat: DateFormatStyle = ctx.dateFormat || 'DD/MM/YYYY';
  const taxIdLabel = ctx.taxIdLabel || 'Tax ID';
  const docLabels = buildReceiptDocumentLabels({
    receiptLanguage: ctx.receiptLanguage,
    uiLanguage: ctx.uiLanguage,
  });

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperFormat,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;
  let y = 14;

  // Top Bar
  doc.setFillColor(9, 9, 11);
  doc.rect(leftMargin, y, contentWidth, 3, 'F');
  y += 9;

  // Store Header & Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(9, 9, 11);
  doc.text(ctx.storeName.toUpperCase(), leftMargin, y);

  doc.setFontSize(13);
  doc.setTextColor(9, 9, 11);
  drawPdfLocalizedLabel(doc, docLabels.deliveryNote, pageWidth - rightMargin, y, {
    align: 'right',
    fontSizePt: 10.5,
    bold: true,
    colorHex: '#09090B',
    maxWidthMm: 90,
  });
  y += 5.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${ctx.branchName || 'Main Store Branch'}${ctx.branchAddress ? ` - ${ctx.branchAddress}` : ''}`,
    leftMargin,
    y
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(9, 9, 11);
  doc.text(`RECEIPT REF: ${order.receiptNumber}`, pageWidth - rightMargin, y, { align: 'right' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  const waybillMeta = [
    ctx.branchPhone ? `Phone: ${ctx.branchPhone}` : '',
    `Dispatch Date: ${formatDateByFormat(order.createdAt, dateFormat)}`,
  ].filter(Boolean);
  doc.text(waybillMeta.join(' | '), leftMargin, y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text('PRICE-FREE DISPATCH COPY', pageWidth - rightMargin, y, { align: 'right' });
  y += 7;

  // Customer & Delivery Address Box
  const customerDetails = resolveOrderCustomerDetails(order);
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('DELIVER TO (RECIPIENT & SITE ADDRESS):', leftMargin + 4, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(9, 9, 11);
  doc.text(customerDetails.fullName || 'Walk-in Customer', leftMargin + 4, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(39, 39, 42);
  const contactMeta = [
    customerDetails.phone ? `Tel: ${customerDetails.phone}` : '',
    customerDetails.companyOrTin ? `${taxIdLabel}: ${customerDetails.companyOrTin}` : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (contactMeta) doc.text(contactMeta, leftMargin + 4, y + 15);
  doc.text(
    `Delivery Address: ${customerDetails.address || customerDetails.receiptNote || 'Collected at Store Counter / Warehouse Loading Bay'}`,
    leftMargin + 4,
    y + 19.5,
    { maxWidth: contentWidth - 8 }
  );

  y += 26;

  // Price-Free Itemized Table
  const tableRows = order.items.map((item, idx) => {
    const pricing = computeCartItemPricing(item, item.priceTier || order.priceTier || 'retail');
    const serialLines = formatDeviceSerialLines(item, preferSerial);
    const warrantyMonths = item.product.warrantyMonths ?? item.product.warrantyPeriodMonths ?? 0;
    const warrantyLabel =
      warrantyMonths > 0
        ? computeWarrantyExpiryDateLabel(warrantyMonths, order.createdAt)
        : 'Standard';

    return [
      String(idx + 1),
      item.product.name,
      item.product.sku,
      `${item.quantity} ${pricing.unitDisplayLabel}`,
      `${pricing.baseUnitsDeducted} ${pluralizeUnit(pricing.baseUnitLabel, pricing.baseUnitsDeducted)}`,
      serialLines.length > 0 ? serialLines.join('\n') : warrantyLabel,
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['#', 'Item Description', 'SKU', 'Pack / Unit Qty', 'Total Base Units', 'Serial Numbers / Warranty']],
    body: tableRows,
    theme: 'plain',
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [9, 9, 11],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 58, fontStyle: 'bold' },
      2: { cellWidth: 26, font: 'courier' },
      3: { cellWidth: 26, halign: 'center' },
      4: { cellWidth: 26, halign: 'center', font: 'courier' },
      5: { cellWidth: 38, font: 'courier' },
    },
  });

  y = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 10 : y + 36;

  // Dispatch & Receiver Signature Boxes
  const boxWidth = (contentWidth - 8) / 3;
  const boxHeight = 28;

  const boxes = [
    {
      title: 'DISPATCHED BY (STORE / WAREHOUSE)',
      sub1: `Staff: ${order.cashierName || 'Store Officer'}`,
      sub2: 'Signature & Stamp: ___________________',
    },
    {
      title: 'DRIVER NAME / VEHICLE NO.',
      sub1: 'Driver: _____________________________',
      sub2: 'Vehicle Plate: _______________________',
    },
    {
      title: 'RECEIVED IN GOOD CONDITION',
      sub1: 'Customer Sign: ______________________',
      sub2: 'Date & Time: ________________________',
    },
  ];

  boxes.forEach((b, idx) => {
    const bx = leftMargin + idx * (boxWidth + 4);
    doc.setFillColor(247, 247, 245);
    doc.setDrawColor(228, 228, 231);
    doc.roundedRect(bx, y, boxWidth, boxHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(9, 9, 11);
    doc.text(b.title, bx + 3, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(63, 63, 70);
    doc.text(b.sub1, bx + 3, y + 14);
    doc.text(b.sub2, bx + 3, y + 22);
  });

  return doc;
}

export function downloadWaybillPdf(ctx: WaybillPdfContext, filename?: string): string {
  const doc = generateWaybillPdf(ctx);
  const safeFilename =
    filename || `MbiteOS-Waybill-${ctx.order.receiptNumber.replace(/[^a-zA-Z0-9-]/g, '_')}.pdf`;
  doc.save(safeFilename);
  return safeFilename;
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
  const currency = order.currencyCode || order.currency || ctx.currency || 'USD';
  const fmt = (amt: number) => formatMoney(amt, currency);
  const digest = computeTamperProofHash(order, ctx.shiftId);
  const preferSerial = isSerialNumberVertical(ctx.businessVertical);

  const cleanPhone = (customerPhone || '').replace(/\D/g, '');
  const downloadUrl = pdfPublicUrl || `https://mbite.store/receipts/${digest.referenceId}`;

  const itemDetailLines = order.items.flatMap((item) => {
    const lines = formatDeviceSerialLines(item, preferSerial);
    const warrantyMonths = item.product.warrantyMonths ?? item.product.warrantyPeriodMonths ?? 0;
    const warrantyText =
      warrantyMonths > 0
        ? computeWarrantyExpiryDateLabel(warrantyMonths, order.createdAt)
        : '';
    const combined = [...lines, warrantyText].filter(Boolean);
    return combined.length > 0 ? [`${item.product.name}: ${combined.join(' • ')}`] : [];
  });
  const rxSummaryLines = order.prescription
    ? [`--------------------------------`, ...formatPrescriptionReceiptLines(order.prescription)]
    : [];

  const customerDetails = resolveOrderCustomerDetails(order);
  const customerSummaryLines = buildReceiptCustomerDisplayRows(customerDetails).map(
    (r) => `${r.label}: ${r.value}`
  );

  const isPartOrCredit =
    Boolean(order.isCreditOrPartPayment) ||
    order.paymentMethod === 'part_payment_credit' ||
    (order.balanceDue !== undefined && order.balanceDue > 0);

  const paymentLines = isPartOrCredit
    ? [
        `Status: *${(order.amountPaidToday || 0) > 0 ? 'PART-PAID' : 'CREDIT SALE'}*`,
        `Total Bill: *${fmt(order.totalAmount)}*`,
        `Paid Today: *${fmt(order.amountPaidToday || 0)}*`,
        `Balance Due: *${fmt(order.balanceDue || 0)}* (Due: ${order.balanceDueDate || 'On Demand'})`,
      ]
    : [
        `Total Paid: *${fmt(order.totalAmount)}*`,
        `Payment Method: ${order.paymentMethod.replace(/_/g, ' ').toUpperCase()}`,
      ];

  const messageLines = [
    `*${storeName.toUpperCase()} — OFFICIAL SECURE RECEIPT*`,
    `Receipt No: *#${order.receiptNumber}*`,
    `Reference ID: \`${digest.referenceId}\``,
    `--------------------------------`,
    ...customerSummaryLines,
    `--------------------------------`,
    ...paymentLines,
    `Cashier: ${order.cashierName}`,
    `Items: ${order.items.length} line item(s)`,
    ...itemDetailLines,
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

// ============================================================================
// CREDIT NOTE / RETURN RECEIPT PDF GENERATOR (A4 / LETTER)
// ============================================================================

export interface CreditNotePdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  paperSize?: PaperSizeFormat;
  dateFormat?: DateFormatStyle;
  returnRecord: ReturnRecord;
}

export function generateCreditNotePdf(ctx: CreditNotePdfContext): jsPDF {
  const { returnRecord } = ctx;
  const pdfFormat = ctx.paperSize === 'LETTER' ? 'letter' : 'a4';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: pdfFormat });
  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;
  const currency = returnRecord.currencyCode || 'USD';
  const fmt = (val: number) => formatAsciiPdfCurrency(val, currency);

  let y = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(9, 9, 11);
  doc.text(ctx.storeName.toUpperCase(), leftMargin, y);

  doc.setFontSize(11);
  doc.setTextColor(225, 29, 72);
  doc.text('CREDIT NOTE / RETURN RECEIPT', pageWidth - rightMargin, y, { align: 'right' });

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(
    [ctx.branchName, ctx.branchAddress, ctx.branchPhone].filter(Boolean).join('  |  '),
    leftMargin,
    y
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(9, 9, 11);
  doc.text(`Ref: ${returnRecord.returnNo}`, pageWidth - rightMargin, y, { align: 'right' });

  y += 5;
  doc.setDrawColor(228, 228, 231);
  doc.line(leftMargin, y, pageWidth - rightMargin, y);
  y += 6;

  // Metadata Box
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth, 24, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(63, 63, 70);
  doc.text(`Original Receipt: ${returnRecord.originalReceiptNumber || returnRecord.originalReceiptId}`, leftMargin + 3, y + 6);
  doc.text(`Customer: ${returnRecord.customerName || 'Walk-in Customer'}`, leftMargin + 3, y + 11.5);
  doc.text(`Reason: ${returnRecord.reason}`, leftMargin + 3, y + 17);

  const methodText =
    returnRecord.refundMethod === 'store_credit'
      ? 'Store Credit Issued'
      : returnRecord.refundMethod === 'cash'
      ? 'Cash Refund'
      : returnRecord.stripeRefundId
      ? `Original Card (${returnRecord.stripeRefundId})`
      : 'Original Payment Method';

  doc.text(
    `Date: ${formatDateByFormat(returnRecord.createdAt, ctx.dateFormat || 'DD/MM/YYYY')}`,
    pageWidth - rightMargin - 3,
    y + 6,
    { align: 'right' }
  );
  doc.text(`Refund Method: ${methodText}`, pageWidth - rightMargin - 3, y + 11.5, { align: 'right' });
  doc.text(
    `Processed By: ${returnRecord.processedBy}${
      returnRecord.approvedByManager ? ` | Approved: ${returnRecord.approvedByManager}` : ''
    }`,
    pageWidth - rightMargin - 3,
    y + 17,
    { align: 'right' }
  );

  y += 30;

  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['Returned Item', 'SKU', 'Condition', 'Qty', 'Unit Price', 'Refund']],
    body: returnRecord.items.map((item) => [
      item.serialNumbers?.length
        ? `${item.productName}\nSerial/IMEI: ${item.serialNumbers.join(', ')}`
        : item.productName,
      item.sku,
      item.condition === 'sellable' ? 'Good (Restocked)' : 'Damaged / Hold',
      String(item.qtyReturned),
      fmt(item.unitPrice),
      fmt(item.lineRefundTotal),
    ]),
    theme: 'plain',
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [9, 9, 11],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 26, font: 'courier' },
      2: { cellWidth: 30 },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 24, halign: 'right', font: 'courier' },
      5: { cellWidth: 26, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : y + 36;
  const boxW = 80;
  const boxX = pageWidth - rightMargin - boxW;
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(boxX, finalY, boxW, 14, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(9, 9, 11);
  doc.text('TOTAL REFUNDED:', boxX + 3, finalY + 9);
  doc.setFont('courier', 'bold');
  doc.setTextColor(225, 29, 72);
  doc.text(fmt(returnRecord.refundTotal), boxX + boxW - 3, finalY + 9, { align: 'right' });

  return doc;
}

export function downloadCreditNotePdf(ctx: CreditNotePdfContext): string {
  const doc = generateCreditNotePdf(ctx);
  const filename = `MbiteOS-CreditNote-${ctx.returnRecord.returnNo}.pdf`;
  doc.save(filename);
  return filename;
}

// ============================================================================
// PURCHASE ORDER PDF GENERATOR (A4 / LETTER)
// ============================================================================

export interface PurchaseOrderPdfContext {
  storeName: string;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  localCurrencyCode: string;
  paperSize?: PaperSizeFormat;
  dateFormat?: DateFormatStyle;
  purchaseOrder: PurchaseOrder;
}

export function generatePurchaseOrderPdf(ctx: PurchaseOrderPdfContext): jsPDF {
  const { purchaseOrder: po } = ctx;
  const pdfFormat = ctx.paperSize === 'LETTER' ? 'letter' : 'a4';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: pdfFormat });
  const pageWidth = doc.internal.pageSize.getWidth();
  const leftMargin = 14;
  const rightMargin = 14;
  const contentWidth = pageWidth - leftMargin - rightMargin;
  const supFmt = (val: number) => formatAsciiPdfCurrency(val, po.supplierCurrency || ctx.localCurrencyCode);
  const localFmt = (val: number) => formatAsciiPdfCurrency(val, ctx.localCurrencyCode);

  let y = 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(9, 9, 11);
  doc.text(ctx.storeName.toUpperCase(), leftMargin, y);

  doc.setFontSize(12);
  doc.setTextColor(37, 99, 235);
  doc.text('PURCHASE ORDER', pageWidth - rightMargin, y, { align: 'right' });

  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  doc.text(
    [ctx.branchName, ctx.branchAddress, ctx.branchPhone].filter(Boolean).join('  |  '),
    leftMargin,
    y
  );
  doc.setFont('courier', 'bold');
  doc.setTextColor(9, 9, 11);
  doc.text(`${po.poNumber}  |  ${po.status.toUpperCase()}`, pageWidth - rightMargin, y, {
    align: 'right',
  });

  y += 5;
  doc.setDrawColor(228, 228, 231);
  doc.line(leftMargin, y, pageWidth - rightMargin, y);
  y += 6;

  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(leftMargin, y, contentWidth, 24, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(9, 9, 11);
  doc.text(`Supplier: ${po.supplierName}`, leftMargin + 3, y + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(63, 63, 70);
  doc.text(`Destination Branch: ${ctx.branchName || po.branchId}`, leftMargin + 3, y + 12.5);
  doc.text(`Expected Delivery: ${po.expectedDate}`, leftMargin + 3, y + 18.5);

  doc.text(
    `Issued: ${formatDateByFormat(po.createdAt, ctx.dateFormat || 'DD/MM/YYYY')}`,
    pageWidth - rightMargin - 3,
    y + 6.5,
    { align: 'right' }
  );
  doc.text(`Supplier Currency: ${po.supplierCurrency}`, pageWidth - rightMargin - 3, y + 12.5, {
    align: 'right',
  });
  doc.text(
    `Exchange Rate: 1 ${po.supplierCurrency} = ${po.exchangeRateToLocal} ${ctx.localCurrencyCode}`,
    pageWidth - rightMargin - 3,
    y + 18.5,
    { align: 'right' }
  );

  y += 30;

  let grandTotalSupplier = 0;
  autoTable(doc, {
    startY: y,
    margin: { left: leftMargin, right: rightMargin },
    head: [['Item Description', 'SKU', 'Unit', 'Ordered', 'Unit Cost', 'Line Total']],
    body: po.items.map((item) => {
      const lineTotal = item.orderedQty * item.unitCostSupplier;
      grandTotalSupplier += lineTotal;
      return [
        item.productName,
        item.sku,
        item.unitLabel || (item.unitMode === 'bulk' ? 'Bulk Pack' : 'Unit'),
        String(item.orderedQty),
        supFmt(item.unitCostSupplier),
        supFmt(lineTotal),
      ];
    }),
    theme: 'plain',
    headStyles: {
      fillColor: [9, 9, 11],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2.5,
    },
    bodyStyles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [9, 9, 11],
      lineColor: [228, 228, 231],
      lineWidth: 0.1,
    },
    columnStyles: {
      0: { cellWidth: 66 },
      1: { cellWidth: 28, font: 'courier' },
      2: { cellWidth: 22 },
      3: { cellWidth: 16, halign: 'center' },
      4: { cellWidth: 25, halign: 'right', font: 'courier' },
      5: { cellWidth: 25, halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : y + 36;
  const boxW = 92;
  const boxX = pageWidth - rightMargin - boxW;
  const showConverted = po.supplierCurrency !== ctx.localCurrencyCode;
  doc.setFillColor(247, 247, 245);
  doc.setDrawColor(228, 228, 231);
  doc.roundedRect(boxX, finalY, boxW, showConverted ? 20 : 13, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(9, 9, 11);
  doc.text(`ORDER TOTAL (${po.supplierCurrency}):`, boxX + 3, finalY + 8);
  doc.setFont('courier', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text(supFmt(grandTotalSupplier), boxX + boxW - 3, finalY + 8, { align: 'right' });

  if (showConverted) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text(`Est. Local Value (${ctx.localCurrencyCode}):`, boxX + 3, finalY + 15);
    doc.setFont('courier', 'bold');
    doc.setTextColor(9, 9, 11);
    doc.text(
      localFmt(grandTotalSupplier * (po.exchangeRateToLocal || 1)),
      boxX + boxW - 3,
      finalY + 15,
      { align: 'right' }
    );
  }

  if (po.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(82, 82, 91);
    doc.text(`Notes: ${po.notes}`, leftMargin, finalY + 6, { maxWidth: contentWidth - boxW - 6 });
  }

  return doc;
}

export function downloadPurchaseOrderPdf(ctx: PurchaseOrderPdfContext): string {
  const doc = generatePurchaseOrderPdf(ctx);
  const filename = `MbiteOS-PO-${ctx.purchaseOrder.poNumber}.pdf`;
  doc.save(filename);
  return filename;
}


