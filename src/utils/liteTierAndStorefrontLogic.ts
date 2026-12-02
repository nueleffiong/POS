import { Order, Product, SubscriptionTier } from '../types/paysync';
import { formatCurrency } from './currency';
import {
  formatDeviceSerialLines,
  formatPrescriptionReceiptLines,
} from './mbiteUpgradesLogic';
import {
  buildReceiptCustomerDisplayRows,
  formatReceiptCustomerBlockLines,
  resolveOrderCustomerDetails,
} from './receiptCustomerLogic';

export const LITE_MAX_BRANCHES = 1;
export const LITE_MAX_SKUS = 300;
export const LITE_BRANCH_RESTRICTION_MESSAGE =
  'Multi-branch management is unlocked on the Pro and Enterprise plans.';
export const LITE_SKU_CAPACITY_MESSAGE =
  'Lite Plan inventory capacity is limited to 300 SKUs max. Upgrade to Pro or Enterprise for unlimited catalog capacity.';

export interface BranchCreationGuardResult {
  allowed: boolean;
  maxBranches: number;
  currentBranches: number;
  upgradeMessage: string | null;
}

export function evaluateBranchCreationGuard(
  tier: SubscriptionTier,
  currentBranchCount: number
): BranchCreationGuardResult {
  if (tier === 'Starter') {
    const allowed = currentBranchCount < LITE_MAX_BRANCHES;
    return {
      allowed,
      maxBranches: LITE_MAX_BRANCHES,
      currentBranches: currentBranchCount,
      upgradeMessage: allowed ? null : LITE_BRANCH_RESTRICTION_MESSAGE,
    };
  }

  const maxBranches = tier === 'Growth' ? 5 : 999;
  const allowed = currentBranchCount < maxBranches;
  return {
    allowed,
    maxBranches,
    currentBranches: currentBranchCount,
    upgradeMessage: allowed
      ? null
      : 'You have reached the maximum branch limit for your current plan.',
  };
}

export interface SkuCapacityGuardResult {
  allowed: boolean;
  maxSkus: number;
  currentSkus: number;
  remainingSkus: number;
  usagePercent: number;
  upgradeMessage: string | null;
}

export function evaluateSkuCapacityGuard(
  tier: SubscriptionTier,
  currentSkuCount: number,
  skusToAdd = 1
): SkuCapacityGuardResult {
  const maxSkus = tier === 'Starter' ? LITE_MAX_SKUS : tier === 'Growth' ? 10000 : 999999;
  const remainingSkus = Math.max(0, maxSkus - currentSkuCount);
  const allowed = currentSkuCount + skusToAdd <= maxSkus;
  const usagePercent = Math.min(100, Math.round((currentSkuCount / maxSkus) * 100));

  return {
    allowed,
    maxSkus,
    currentSkus: currentSkuCount,
    remainingSkus,
    usagePercent,
    upgradeMessage: allowed ? null : LITE_SKU_CAPACITY_MESSAGE,
  };
}

export function sanitizeWhatsAppPhone(phone: string, defaultDialCode = '234'): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 11) {
    return `${defaultDialCode}${digits.slice(1)}`;
  }
  return digits;
}

export interface DigitalReceiptContext {
  storeName: string;
  branchName: string;
  order: Order;
  currency?: string;
  loyaltyEnabled?: boolean;
}

export function formatDigitalReceiptWhatsAppText(ctx: DigitalReceiptContext): string {
  const { storeName, branchName, order } = ctx;
  const currency = ctx.currency || order.currency || 'NGN';
  const fmt = (amount: number) => formatCurrency(amount, currency);

  const bankName =
    order.assignedBankName ||
    (order.shiftBankAccountLabel ? order.shiftBankAccountLabel.split('•')[0].trim() : 'Moniepoint MFB');
  const bankAccNo =
    order.assignedBankAccountNumber ||
    (order.shiftBankAccountLabel && order.shiftBankAccountLabel.includes('•')
      ? order.shiftBankAccountLabel.split('•')[1].trim()
      : '8093829104');

  const itemLines = order.items
    .map((item) => {
      const unitPrice = item.product.sellingPrice || item.product.price;
      const lineTotal = unitPrice * item.quantity;
      const serialLines = formatDeviceSerialLines(item);
      const baseLine = `• ${item.quantity}x ${item.product.name} — ${fmt(lineTotal)}`;
      return serialLines.length > 0
        ? `${baseLine}\n  ${serialLines.join('\n  ')}`
        : baseLine;
    })
    .join('\n');

  const rxBlockLines = order.prescription
    ? [`------------------------------`, ...formatPrescriptionReceiptLines(order.prescription)]
    : [];

  const customerDetails = resolveOrderCustomerDetails(order);
  const customerLines = formatReceiptCustomerBlockLines(customerDetails);

  const lines = [
    `*${storeName.toUpperCase()} — OFFICIAL DIGITAL RECEIPT*`,
    `Outlet: ${branchName}`,
    `Receipt No: ${order.receiptNumber}`,
    `Date: ${new Date(order.createdAt).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })}`,
    `Cashier: ${order.cashierName}`,
    `------------------------------`,
    ...customerLines,
    `------------------------------`,
    `*ITEMIZED PURCHASE:*`,
    itemLines,
    ...rxBlockLines,
    `------------------------------`,
    `Subtotal: ${fmt(order.subtotal)}`,
    `VAT (${order.taxRatePercent ?? 7.5}%): ${fmt(order.vatAmount)}`,
    ...((order.promoDiscountAmount || 0) > 0
      ? [
          `Promo Discount${
            order.promoCodeUsed
              ? ` (${order.promoCodeUsed})`
              : order.promoCampaignName
              ? ` (${order.promoCampaignName})`
              : ''
          }: -${fmt(order.promoDiscountAmount || 0)}`,
        ]
      : []),
    ...((order.manualDiscountAmount || 0) > 0
      ? [`Manual Discount: -${fmt(order.manualDiscountAmount || 0)}`]
      : []),
    ...((order.loyaltyDiscountAmount || 0) > 0
      ? [
          `Loyalty Points Redeemed (${order.loyaltyPointsRedeemed || 0} pts): -${fmt(
            order.loyaltyDiscountAmount || 0
          )}`,
        ]
      : []),
    ...((order.giftCardAmountDeducted || 0) > 0
      ? [
          `Gift Card Used (${order.giftCardCodeRedeemed || 'Applied'}): -${fmt(
            order.giftCardAmountDeducted || 0
          )}`,
          ...(order.giftCardRemainingBalanceAfter !== undefined
            ? [`Gift Card Remaining Balance: ${fmt(order.giftCardRemainingBalanceAfter)}`]
            : []),
        ]
      : []),
    `*TOTAL PAID: ${fmt(order.totalAmount)}*`,
    `Payment Method: ${order.paymentMethod.replace(/_/g, ' ').toUpperCase()}`,
    ...(ctx.loyaltyEnabled !== false &&
    ((order.loyaltyPointsEarned || 0) > 0 || order.customerLoyaltyBalanceAfter !== undefined)
      ? [
          `Loyalty Points: +${order.loyaltyPointsEarned || 0} pts earned | Updated Balance: ${(
            order.customerLoyaltyBalanceAfter ??
            order.loyaltyPointsEarned ??
            0
          ).toLocaleString()} pts`,
        ]
      : []),
    ...(order.soldGiftCardCodes && order.soldGiftCardCodes.length > 0
      ? [`Gift Cards Issued: ${order.soldGiftCardCodes.map((g) => g.code).join(', ')}`]
      : []),
    `------------------------------`,
    `*SHIFT BANK ACCOUNT DETAILS:*`,
    `Bank: ${bankName}`,
    `Account No: ${bankAccNo}`,
    `Terminal: ${order.terminalIdentifier || order.terminalId || 'POS Register #1'}`,
    `Thank you for shopping with ${storeName}!`,
  ];

  return lines.join('\n');
}

export function buildWhatsAppReceiptUrl(phone: string, ctx: DigitalReceiptContext): string {
  const cleanPhone = sanitizeWhatsAppPhone(phone);
  const text = formatDigitalReceiptWhatsAppText(ctx);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`;
}

export function generateDigitalReceiptHtmlEmail(
  ctx: DigitalReceiptContext,
  recipientEmail: string
): { subject: string; htmlBody: string; plainSummary: string } {
  const { storeName, branchName, order } = ctx;
  const currency = ctx.currency || order.currency || 'NGN';
  const fmt = (amount: number) => formatCurrency(amount, currency);

  const bankName =
    order.assignedBankName ||
    (order.shiftBankAccountLabel ? order.shiftBankAccountLabel.split('•')[0].trim() : 'Moniepoint MFB');
  const bankAccNo =
    order.assignedBankAccountNumber ||
    (order.shiftBankAccountLabel && order.shiftBankAccountLabel.includes('•')
      ? order.shiftBankAccountLabel.split('•')[1].trim()
      : '8093829104');

  const rowsHtml = order.items
    .map((item) => {
      const unitPrice = item.product.sellingPrice || item.product.price;
      const lineTotal = unitPrice * item.quantity;
      return `<tr>
        <td style="padding:6px 0;border-bottom:1px solid #E2E8F0;">${item.product.name}</td>
        <td style="padding:6px 0;border-bottom:1px solid #E2E8F0;text-align:center;">${item.quantity}</td>
        <td style="padding:6px 0;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;">${fmt(lineTotal)}</td>
      </tr>`;
    })
    .join('');

  const customerRowsHtml = buildReceiptCustomerDisplayRows(resolveOrderCustomerDetails(order))
    .map(
      (r) =>
        `<div style="font-size:12px;margin:2px 0;"><strong>${r.label}:</strong> ${r.value}</div>`
    )
    .join('');

  const subject = `Receipt ${order.receiptNumber} from ${storeName} (${fmt(order.totalAmount)})`;
  const htmlBody = `<div style="font-family:'Plus Jakarta Sans',sans-serif;max-width:480px;margin:0 auto;border:1px solid #E4E4E7;border-radius:12px;padding:20px;background:#FFFFFF;color:#09090B;">
    <h2 style="margin:0 0 4px;font-size:18px;">${storeName}</h2>
    <p style="margin:0 0 12px;font-size:12px;color:#71717A;">${branchName} • Receipt ${order.receiptNumber}</p>
    <div style="margin:0 0 12px;padding:10px;background:#F7F7F5;border:1px solid #E4E4E7;border-radius:8px;">${customerRowsHtml}</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr style="border-bottom:2px solid #0F172A;text-align:left;">
          <th style="padding:6px 0;">Item</th>
          <th style="padding:6px 0;text-align:center;">Qty</th>
          <th style="padding:6px 0;text-align:right;">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div style="margin-top:12px;padding-top:12px;border-top:1px dashed #CBD5E1;font-size:13px;">
      <p style="margin:4px 0;display:flex;justify-content:space-between;"><span>Subtotal:</span> <strong>${fmt(order.subtotal)}</strong></p>
      <p style="margin:4px 0;display:flex;justify-content:space-between;"><span>VAT:</span> <strong>${fmt(order.vatAmount)}</strong></p>
      ${(order.promoDiscountAmount || 0) > 0 ? `<p style="margin:4px 0;display:flex;justify-content:space-between;color:#059669;"><span>Promo Discount${order.promoCodeUsed ? ` (${order.promoCodeUsed})` : ''}:</span> <strong>-${fmt(order.promoDiscountAmount || 0)}</strong></p>` : ''}
      ${(order.loyaltyDiscountAmount || 0) > 0 ? `<p style="margin:4px 0;display:flex;justify-content:space-between;color:#059669;"><span>Points Redeemed (${order.loyaltyPointsRedeemed || 0} pts):</span> <strong>-${fmt(order.loyaltyDiscountAmount || 0)}</strong></p>` : ''}
      ${(order.giftCardAmountDeducted || 0) > 0 ? `<p style="margin:4px 0;display:flex;justify-content:space-between;color:#2563EB;"><span>Gift Card (${order.giftCardCodeRedeemed || 'Applied'}):</span> <strong>-${fmt(order.giftCardAmountDeducted || 0)}</strong></p>` : ''}
      ${(order.giftCardAmountDeducted || 0) > 0 && order.giftCardRemainingBalanceAfter !== undefined ? `<p style="margin:2px 0;display:flex;justify-content:space-between;font-size:11px;color:#52525B;"><span>Gift Card Remaining Balance:</span> <strong>${fmt(order.giftCardRemainingBalanceAfter)}</strong></p>` : ''}
      <p style="margin:8px 0;font-size:16px;font-weight:800;">TOTAL PAID: ${fmt(order.totalAmount)}</p>
      ${ctx.loyaltyEnabled !== false && ((order.loyaltyPointsEarned || 0) > 0 || order.customerLoyaltyBalanceAfter !== undefined) ? `<p style="margin:4px 0;font-size:12px;color:#059669;"><strong>Loyalty Points:</strong> +${order.loyaltyPointsEarned || 0} pts earned &middot; Balance: ${(order.customerLoyaltyBalanceAfter ?? order.loyaltyPointsEarned ?? 0).toLocaleString()} pts</p>` : ''}
    </div>
    <div style="margin-top:12px;padding:10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;font-size:12px;">
      <strong>Shift Bank Account Verified:</strong> ${bankName} • ${bankAccNo}
    </div>
    <p style="margin-top:12px;font-size:11px;color:#64748B;">Sent to ${recipientEmail}</p>
  </div>`;

  return {
    subject,
    htmlBody,
    plainSummary: `HTML Receipt ${order.receiptNumber} (${fmt(order.totalAmount)}) dispatched to ${recipientEmail}`,
  };
}

export function formatStorefrontSlug(storeName: string): string {
  return (
    (storeName || 'store')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'store'
  );
}

export function getPublicStorefrontDomainUrl(
  storeName: string,
  domainPrefix: 'mbite' | 'paysync' = 'mbite'
): string {
  const slug = formatStorefrontSlug(storeName);
  return domainPrefix === 'mbite' ? `mbite.store/${slug}` : `paysyncos.store/${slug}`;
}

export interface StorefrontCartItem {
  product: Product;
  quantity: number;
}

export interface StorefrontWhatsAppOrderInput {
  storeName: string;
  branchName: string;
  branchId: string;
  merchantWhatsAppPhone: string;
  customerName: string;
  customerPhone: string;
  deliveryMode: 'pickup' | 'delivery';
  deliveryAddress?: string;
  customerNote?: string;
  items: StorefrontCartItem[];
  currency?: string;
  shiftBankName?: string;
  shiftBankAccountNumber?: string;
  domainPrefix?: 'mbite' | 'paysync';
}

export function formatStorefrontWhatsAppOrderMessage(
  input: StorefrontWhatsAppOrderInput
): { messageText: string; subtotal: number; itemCount: number } {
  const currency = input.currency || 'NGN';
  const fmt = (val: number) => formatCurrency(val, currency);

  const subtotal = input.items.reduce((sum, item) => {
    const unitPrice = item.product.sellingPrice || item.product.price;
    return sum + unitPrice * item.quantity;
  }, 0);

  const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);

  const itemLines = input.items
    .map((item, idx) => {
      const unitPrice = item.product.sellingPrice || item.product.price;
      const lineTotal = unitPrice * item.quantity;
      return `${idx + 1}. ${item.product.name} (x${item.quantity}) - ${fmt(lineTotal)}`;
    })
    .join('\n');

  const storeUrl = getPublicStorefrontDomainUrl(input.storeName, input.domainPrefix || 'mbite');

  const lines = [
    `Hello! New order from Mbite Storefront for ${input.storeName}:`,
    itemLines,
    `Total: ${fmt(subtotal)}`,
    `Delivery Address: ${
      input.deliveryMode === 'delivery'
        ? input.deliveryAddress?.trim() || 'Not specified'
        : 'In-Store Pickup (' + input.branchName + ')'
    }`,
    `Customer: ${input.customerName || 'Online Shopper'} (${input.customerPhone || 'N/A'})`,
    ...(input.customerNote ? [`Note: ${input.customerNote}`] : []),
    `Store URL: https://${storeUrl}`,
    ...(input.shiftBankName && input.shiftBankAccountNumber
      ? [
          `Payment Bank Vault: ${input.shiftBankName} • Acc: ${input.shiftBankAccountNumber}`,
        ]
      : []),
  ];

  return {
    messageText: lines.join('\n'),
    subtotal,
    itemCount,
  };
}

export function buildStorefrontWhatsAppOrderUrl(
  input: StorefrontWhatsAppOrderInput
): { whatsappUrl: string; messageText: string; subtotal: number; itemCount: number } {
  const { messageText, subtotal, itemCount } = formatStorefrontWhatsAppOrderMessage(input);
  const cleanPhone = sanitizeWhatsAppPhone(input.merchantWhatsAppPhone);
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;
  return {
    whatsappUrl,
    messageText,
    subtotal,
    itemCount,
  };
}
