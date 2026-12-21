import type { ReceiptPrintPaperFormat } from './printIsolation';
import type { CartItem, Order } from '../types/paysync';
import { computeCartItemPricing } from './wholesaleDistributionLogic';

export interface PrintableReceiptItemLine {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  unitLabel?: string;
  serialNumbers?: string[];
  warrantyNote?: string;
}

export interface PrintableReceiptPayload {
  mode: 'sale' | 'test';
  format: ReceiptPrintPaperFormat;
  receiptNumber: string;
  createdAtIso: string;
  storeName: string;
  branchName: string;
  branchAddress?: string;
  branchPhone?: string;
  tinLabel?: string;
  tinNumber?: string;
  logoDataUrl?: string;
  showLogo?: boolean;
  cashierName: string;
  terminalLabel?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerCompanyOrTin?: string;
  receiptNote?: string;
  currencyCode: string;
  currencySymbol: string;
  items: PrintableReceiptItemLine[];
  subtotal: number;
  taxLabel: string;
  taxRatePercent: number;
  taxMode: 'exclusive' | 'inclusive';
  taxAmount: number;
  discountAmount: number;
  grandTotal: number;
  amountPaid?: number;
  balanceDue?: number;
  paymentMethodLabel: string;
  rrn?: string;
  referenceId: string;
  transactionHash: string;
  footerNote?: string;
  qrValue: string;
}

const CURRENCY_SYMBOL_MAP: Record<string, string> = {
  NGN: '₦',
  KES: 'KSh',
  GHS: 'GH₵',
  ZAR: 'R',
  USD: '$',
  GBP: '£',
  EUR: '€',
  AED: 'AED ',
  UGX: 'USh ',
  TZS: 'TSh ',
  RWF: 'RF ',
};

export function resolvePrintableCurrencySymbol(currencyCode?: string): string {
  const code = String(currencyCode || 'NGN').trim().toUpperCase();
  return CURRENCY_SYMBOL_MAP[code] || `${code} `;
}

export function formatPrintableMoney(amount: number, currencyCode?: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const symbol = resolvePrintableCurrencySymbol(currencyCode);
  const abs = Math.abs(safe);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

function normalizeReceiptItem(item: CartItem, idx: number, defaultPriceTier: 'retail' | 'wholesale'): PrintableReceiptItemLine {
  const anyItem = item as any;
  const qty = Number(item.quantity ?? anyItem.qty ?? 1) || 1;

  const hasProduct = Boolean(item.product && typeof item.product === 'object');
  const pricing = hasProduct
    ? computeCartItemPricing(item, item.priceTier || defaultPriceTier)
    : null;

  const unitPrice =
    Number(
      item.effectiveUnitPrice ??
        pricing?.unitPrice ??
        anyItem.unitPrice ??
        anyItem.price ??
        0
    ) || 0;

  const lineTotal =
    typeof anyItem.lineTotal === 'number' && Number.isFinite(anyItem.lineTotal)
      ? anyItem.lineTotal
      : Math.round(unitPrice * qty * 100) / 100;

  const serialNumbers: string[] = [];
  if (item.serialOrImeiNumber) serialNumbers.push(item.serialOrImeiNumber);
  if (Array.isArray(item.selectedDeviceUnits)) {
    item.selectedDeviceUnits.forEach((u) => {
      const code = u?.imei || u?.serialNumber;
      if (code) serialNumbers.push(code);
    });
  }

  const warrantyMonths =
    item.product?.warrantyMonths ?? item.product?.warrantyPeriodMonths ?? 0;

  return {
    id: item.product?.id || anyItem.productId || anyItem.id || `line-${idx}`,
    name: item.product?.name || anyItem.name || 'Item',
    qty,
    unitPrice,
    lineTotal,
    unitLabel: pricing?.unitDisplayLabel,
    serialNumbers: serialNumbers.length > 0 ? serialNumbers : undefined,
    warrantyNote: warrantyMonths > 0 ? `${warrantyMonths} mo warranty` : undefined,
  };
}

export function buildPrintableReceiptPayload(input: {
  order: Order;
  format: ReceiptPrintPaperFormat;
  storeName: string;
  branchName: string;
  branchAddress?: string;
  branchPhone?: string;
  tinLabel?: string;
  tinNumber?: string;
  logoDataUrl?: string;
  showLogo?: boolean;
  terminalLabel?: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customerCompanyOrTin?: string;
  receiptNote?: string;
  currencyCode: string;
  taxLabel: string;
  taxRatePercent: number;
  taxMode: 'exclusive' | 'inclusive';
  referenceId: string;
  transactionHash: string;
  footerNote?: string;
}): PrintableReceiptPayload {
  const { order } = input;
  const anyOrder = order as any;
  const defaultPriceTier = anyOrder.priceTier === 'wholesale' ? 'wholesale' : 'retail';

  const items: PrintableReceiptItemLine[] = (order.items || []).map((item, idx) =>
    normalizeReceiptItem(item, idx, defaultPriceTier)
  );

  const discountAmount =
    (Number(anyOrder.promoDiscountAmount) || 0) +
    (Number(anyOrder.manualDiscountAmount) || 0) +
    (Number(order.loyaltyDiscountAmount) || 0) +
    (Number(order.giftCardAmountDeducted) || 0);

  const createdAtDate =
    typeof order.createdAt === 'number'
      ? new Date(order.createdAt)
      : new Date(order.createdAt || Date.now());

  const grandTotal = Number(order.totalAmount ?? anyOrder.grandTotal ?? 0) || 0;
  const amountPaidRaw = anyOrder.amountPaidToday ?? anyOrder.amountPaid;
  const balanceDueRaw = anyOrder.balanceDue;

  return {
    mode: 'sale',
    format: input.format,
    receiptNumber: order.receiptNumber || order.id,
    createdAtIso: Number.isNaN(createdAtDate.getTime())
      ? new Date().toISOString()
      : createdAtDate.toISOString(),
    storeName: input.storeName || 'MbiteOS Store',
    branchName: input.branchName || 'Main Branch',
    branchAddress: input.branchAddress,
    branchPhone: input.branchPhone,
    tinLabel: input.tinLabel,
    tinNumber: input.tinNumber,
    logoDataUrl: input.logoDataUrl,
    showLogo: input.showLogo !== false,
    cashierName: order.cashierName || 'Cashier',
    terminalLabel: input.terminalLabel || order.terminalIdentifier || 'POS Terminal #1',
    customerName: input.customerName || 'Walk-In Customer',
    customerPhone: input.customerPhone,
    customerAddress: input.customerAddress,
    customerCompanyOrTin: input.customerCompanyOrTin,
    receiptNote: input.receiptNote,
    currencyCode: input.currencyCode,
    currencySymbol: resolvePrintableCurrencySymbol(input.currencyCode),
    items,
    subtotal: Number(order.subtotal) || 0,
    taxLabel: input.taxLabel || 'VAT',
    taxRatePercent: Number(input.taxRatePercent) || 0,
    taxMode: input.taxMode,
    taxAmount: Number(order.vatAmount) || 0,
    discountAmount,
    grandTotal,
    amountPaid: typeof amountPaidRaw === 'number' ? amountPaidRaw : undefined,
    balanceDue: typeof balanceDueRaw === 'number' ? balanceDueRaw : undefined,
    paymentMethodLabel: String(order.paymentMethod || 'cash')
      .replace(/_/g, ' ')
      .toUpperCase(),
    rrn: order.rrn,
    referenceId: input.referenceId,
    transactionHash: input.transactionHash,
    footerNote: input.footerNote,
    qrValue: `MBITE|${order.receiptNumber || order.id}|${input.referenceId}`,
  };
}

export function buildTestSlipPayload(input: {
  format: ReceiptPrintPaperFormat;
  storeName: string;
  branchName: string;
  currencyCode: string;
  logoDataUrl?: string;
  showLogo?: boolean;
}): PrintableReceiptPayload {
  return {
    mode: 'test',
    format: input.format,
    receiptNumber: `TEST-${input.format.toUpperCase()}`,
    createdAtIso: new Date().toISOString(),
    storeName: input.storeName || 'MbiteOS Store',
    branchName: input.branchName || 'Main Branch',
    logoDataUrl: input.logoDataUrl,
    showLogo: input.showLogo !== false,
    cashierName: 'System Diagnostic',
    customerName: 'Alignment Check',
    currencyCode: input.currencyCode,
    currencySymbol: resolvePrintableCurrencySymbol(input.currencyCode),
    items: [
      {
        id: 'test-1',
        name: 'Sample Thermal Line Item',
        qty: 1,
        unitPrice: 12500,
        lineTotal: 12500,
      },
    ],
    subtotal: 12500,
    taxLabel: 'VAT',
    taxRatePercent: 0,
    taxMode: 'inclusive',
    taxAmount: 0,
    discountAmount: 0,
    grandTotal: 12500,
    paymentMethodLabel: 'TEST ALIGNMENT',
    referenceId: `TEST-${input.format.toUpperCase()}`,
    transactionHash: 'OK-CALIBRATION',
    qrValue: `MBITE-TEST-${input.format.toUpperCase()}`,
  };
}

function escapeHtml(raw: string | undefined): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildStandaloneReceiptHtml(payload: PrintableReceiptPayload): string {
  const money = (v: number) => formatPrintableMoney(v, payload.currencyCode);
  const widthCss = payload.format === '58mm' ? '58mm' : payload.format === 'A4' ? '210mm' : '80mm';
  const rows = payload.items
    .map(
      (item) => `
      <tr>
        <td style="padding:6px 0;border-bottom:1px dashed #d4d4d8;">
          <div style="font-weight:700;">${escapeHtml(item.name)}</div>
          <div style="font-size:11px;color:#52525b;">${item.qty}${item.unitLabel ? ` ${escapeHtml(item.unitLabel)}` : ''} × ${escapeHtml(money(item.unitPrice))}</div>
        </td>
        <td style="padding:6px 0;border-bottom:1px dashed #d4d4d8;text-align:right;font-family:monospace;font-weight:700;">
          ${escapeHtml(money(item.lineTotal))}
        </td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Receipt ${escapeHtml(payload.receiptNumber)}</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; background: #fff; color: #09090B; margin: 0; padding: 16px; }
  .sheet { max-width: ${widthCss}; margin: 0 auto; border: 1px solid #e4e4e7; padding: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
</style>
</head>
<body>
  <div class="sheet">
    <div style="text-align:center;border-bottom:1px dashed #a1a1aa;padding-bottom:10px;margin-bottom:10px;">
      <div style="font-size:15px;font-weight:800;text-transform:uppercase;">${escapeHtml(payload.storeName)}</div>
      <div style="font-size:11px;color:#52525b;">${escapeHtml(payload.branchName)}</div>
      ${payload.branchAddress ? `<div style="font-size:11px;color:#71717a;">${escapeHtml(payload.branchAddress)}</div>` : ''}
      ${payload.tinNumber ? `<div style="font-size:11px;color:#52525b;">${escapeHtml(payload.tinLabel || 'TIN')}: ${escapeHtml(payload.tinNumber)}</div>` : ''}
    </div>
    <div style="font-size:11px;margin-bottom:10px;border-bottom:1px dashed #a1a1aa;padding-bottom:8px;">
      <div><strong>Receipt #:</strong> ${escapeHtml(payload.receiptNumber)}</div>
      <div><strong>Date:</strong> ${escapeHtml(new Date(payload.createdAtIso).toLocaleString())}</div>
      <div><strong>Cashier:</strong> ${escapeHtml(payload.cashierName)}</div>
      <div><strong>Customer:</strong> ${escapeHtml(payload.customerName)}</div>
    </div>
    <table><tbody>${rows}</tbody></table>
    <div style="margin-top:10px;padding-top:8px;border-top:1px dashed #a1a1aa;font-size:12px;">
      <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${escapeHtml(money(payload.subtotal))}</span></div>
      <div style="display:flex;justify-content:space-between;"><span>${escapeHtml(payload.taxLabel)} (${payload.taxRatePercent}%)</span><span>${escapeHtml(money(payload.taxAmount))}</span></div>
      ${payload.discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Discounts</span><span>-${escapeHtml(money(payload.discountAmount))}</span></div>` : ''}
      <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:800;margin-top:6px;padding-top:6px;border-top:1px solid #09090b;">
        <span>TOTAL</span><span>${escapeHtml(money(payload.grandTotal))}</span>
      </div>
    </div>
    <div style="margin-top:10px;font-size:10px;color:#52525b;text-align:center;">
      <div>Method: ${escapeHtml(payload.paymentMethodLabel)}</div>
      <div>Ref: ${escapeHtml(payload.referenceId)}</div>
      <div>${escapeHtml(payload.footerNote || '*** THANK YOU FOR SHOPPING WITH US ***')}</div>
    </div>
  </div>
</body>
</html>`;
}
