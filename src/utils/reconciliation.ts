import { CartItem, PaymentMethod, SplitLeg } from '../types/pos';

export const VAT_RATE = 0.075; // 7.5% Nigerian VAT rate

export function calculateCartTotals(items: CartItem[], applyVat: boolean = true) {
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const vatAmount = applyVat ? Math.round(subtotal * VAT_RATE) : 0;
  const totalAmount = subtotal + vatAmount;

  return {
    subtotal,
    vatAmount,
    totalAmount,
    itemCount: items.reduce((count, item) => count + item.quantity, 0),
  };
}

export function formatNaira(amount: number): string {
  if (isNaN(amount)) return '₦0';
  return '₦' + Math.round(amount).toLocaleString('en-NG');
}

/**
 * Calculates POS terminal merchant fee or NIP stamp duty
 * - Moniepoint: 0.5% capped at ₦1,000
 * - OPay: 0.5% capped at ₦1,000
 * - Bank Transfer: Nigerian NIP statutory stamp duty of ₦50 for transfers >= ₦10,000
 * - Cash: ₦0 fee
 */
export function calculatePOSFee(method: PaymentMethod, amount: number): number {
  if (amount <= 0) return 0;

  switch (method) {
    case 'moniepoint_pos':
    case 'opay_pos': {
      const percentageFee = Math.round(amount * 0.005); // 0.5%
      return Math.min(percentageFee, 1000);
    }
    case 'bank_transfer': {
      // CBN Stamp Duty: ₦50 on transactions of ₦10,000 and above
      return amount >= 10000 ? 50 : 0;
    }
    case 'cash':
    default:
      return 0;
  }
}

export function calculateNetSettlement(grossAmount: number, fee: number): number {
  return Math.max(0, grossAmount - fee);
}

export function calculateSplitPaymentProgress(legs: SplitLeg[], totalRequired: number) {
  const paidAmount = legs
    .filter((leg) => leg.status === 'paid' || leg.status === 'verified')
    .reduce((sum, leg) => sum + leg.amount, 0);

  const remainingAmount = Math.max(0, totalRequired - paidAmount);
  const isFullyPaid = remainingAmount === 0 && legs.length > 0;
  const progressPercent = totalRequired > 0 ? Math.min(100, (paidAmount / totalRequired) * 100) : 0;

  return {
    paidAmount,
    remainingAmount,
    isFullyPaid,
    progressPercent,
  };
}

export function generateSessionId(): string {
  // NIBSS 30-digit session ID format: 999001 + 6 digits date + 18 digits random/counter
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomSuffix = Math.floor(Math.random() * 1e16).toString().padStart(16, '0');
  return `999001${dateStr}${randomSuffix}`;
}

export function generateRRN(): string {
  // 12-digit Retrieval Reference Number
  return Math.floor(100000000000 + Math.random() * 900000000000).toString();
}

export function generateVirtualAccountNumber(counterNumber: string = '04'): string {
  // Moniepoint MFB 10-digit virtual account
  const prefix = '8093';
  const middle = Math.floor(1000 + Math.random() * 9000).toString();
  return `${prefix}${middle}${counterNumber.slice(-2)}`;
}
