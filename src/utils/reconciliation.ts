export const VAT_RATE = 0.075; // 7.5% Nigerian VAT rate

export interface GenericProduct {
  price?: number;
  sellingPrice?: number;
  costPrice?: number;
}

export interface GenericCartItem {
  product: GenericProduct;
  quantity: number;
}

export function calculateCartTotals(items: any[], applyVat: boolean = true) {
  const subtotal = items.reduce((sum, item) => {
    const unitPrice =
      typeof item.product.price === 'number'
        ? item.product.price
        : typeof item.product.sellingPrice === 'number'
        ? item.product.sellingPrice
        : 0;
    return sum + unitPrice * item.quantity;
  }, 0);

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
export function calculatePOSFee(method: string, amount: number): number {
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

export function calculateSplitPaymentProgress(legs: any[], totalRequired: number) {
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

/**
 * Generates a realistic Nigerian NIBSS 30-digit Instant Payment Session ID
 * Standard format: 999001 (NIBSS Switch Code) + YYYYMMDD + 16 random digits
 */
export function generateSessionId(): string {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randomDigits = Math.floor(1000000000000000 + Math.random() * 9000000000000000).toString();
  return `999001${dateStr}${randomDigits}`.slice(0, 30);
}

/**
 * Generates a standard 12-digit Retrieval Reference Number (RRN)
 */
export function generateRRN(): string {
  return Math.floor(100000000000 + Math.random() * 900000000000).toString();
}

/**
 * Generates dynamic reserved virtual account number
 * Format: 80 + counterId + 7 random digits (Moniepoint MFB 9-digit / 10-digit NUBAN)
 */
export function generateVirtualAccountNumber(counterId: string = '01'): string {
  const digits = Math.floor(1000000 + Math.random() * 9000000).toString();
  return `80${counterId}${digits}`;
}
