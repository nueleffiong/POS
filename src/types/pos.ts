export type ProductCategory = 'All' | 'Beverages' | 'Groceries' | 'Household' | 'Pharmacy' | 'Snacks & Bakery';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  barcode: string;
  stock: number;
  unit: string;
  image?: string;
  brand?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type PaymentMethod =
  | 'moniepoint_pos'
  | 'opay_pos'
  | 'squad_pos'
  | 'squad_transfer'
  | 'bank_transfer'
  | 'nibss_transfer'
  | 'mpesa_stk'
  | 'airtel_money'
  | 'pesalink'
  | 'mtn_momo'
  | 'telecel_cash'
  | 'ghipss_instant'
  | 'stripe_card'
  | 'wire_ach'
  | 'cash';

export interface SplitLeg {
  id: string;
  method: PaymentMethod;
  amount: number;
  status: 'pending' | 'verified' | 'paid';
  reference?: string;
  senderName?: string;
  senderBank?: string;
  timestamp?: number;
}

export type OrderStatus = 'pending' | 'partially_paid' | 'paid' | 'failed' | 'reversed';

export interface Order {
  id: string;
  receiptNumber: string;
  items: CartItem[];
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  paymentMethod: PaymentMethod | 'split';
  splitLegs?: SplitLeg[];
  status: OrderStatus;
  createdAt: number;
  cashierName: string;
  terminalId: string;
  // Webhook / settlement verification details
  webhookReference?: string;
  sessionId?: string;
  rrn?: string;
  senderName?: string;
  senderBank?: string;
  posFee: number;
  netSettlement: number;
  auditFlag?: 'normal' | 'unmatched_transfer' | 'cash_override' | 'delayed_reversal';
  isOffline?: boolean;
  offlineReference?: string;
  currency?: string;
  countryCode?: string;
  taxRatePercent?: number;
  paymentAdapterId?: string;
  foreignTenderCurrency?: string;
  foreignTenderAmount?: number;
  exchangeRateApplied?: number;
  foreignTenderChangeLocal?: number;
}

export interface IncomingTransfer {
  id: string;
  sessionId: string;
  rrn: string;
  amount: number;
  senderName: string;
  senderBank: string;
  senderAccountMasked: string;
  destinationAccount: string;
  channel: 'moniepoint_pos' | 'opay_pos' | 'squad_pos' | 'nip_transfer';
  timestamp: number;
  status: 'unclaimed' | 'linked';
  linkedReceiptId?: string;
  fee: number;
}

export interface TerminalDevice {
  id: string;
  name: string;
  serialNumber: string;
  provider: 'Moniepoint' | 'OPay' | 'Squad GTCO' | string;
  merchantId?: string;
  model: string;
  status: 'online' | 'busy' | 'offline';
  assignedCashier: string;
  batteryLevel: number;
  firmwareVersion: string;
  lastPing: number;
}

export interface BranchConfig {
  id: string;
  name: string;
  monnifyContractCode: string;
  opayMerchantId: string;
  whatsappAlertNumber: string;
  requireWebhookBeforePrint: boolean;
}

export interface BankRailHealth {
  id: string;
  rail: string;
  uptime: number;
  status: 'instant' | 'fast' | 'delay' | 'failure';
  note: string;
  latencySeconds: number;
}
