export type BusinessVerticalType =
  | 'supermarket'
  | 'pharmacy'
  | 'boutique'
  | 'phones_and_gadgets'
  | 'homeware'
  | 'qsr_eatery'
  | 'general_retail';

export type AnalyticsVerticalId =
  | 'general_retail'
  | 'phones_gadgets'
  | 'pharmacy'
  | 'fashion_beauty'
  | 'supermarket_grocery';

export type AppRoute =
  | '/'
  | '/landing'
  | '/dashboard'
  | '/pos/sales-shifts'
  | '/pos/analytics'
  | '/login'
  | '/admin/login'
  | '/register'
  | '/onboarding'
  | '/app/login'
  | '/app/signup'
  | '/app/forgot-password'
  | '/app/billing'
  | '/app/admin'
  | '/app/admin/merchants'
  | '/app/admin/pricing-manager'
  | '/app/dashboard'
  | '/app/pos'
  | '/app/pos/queue'
  | '/app/dashboard/inventory'
  | '/app/dashboard/shifts'
  | '/app/dashboard/campaigns'
  | '/app/dashboard/ai-sentinel'
  | '/app/dashboard/branches'
  | '/app/dashboard/settings/business-profile'
  | '/app/dashboard/settings/branches'
  | '/app/dashboard/settings/bank-accounts'
  | '/app/dashboard/settings/regional-setup'
  | '/app/dashboard/settings/team-roles'
  | '/app/dashboard/settings/billing'
  | '/app/dashboard/ledger-stream'
  | '/app/dashboard/settings/terminals'
  | '/app/dashboard/settings/hardware'
  | '/app/dashboard/settings/hardware-payments'
  | '/app/dashboard/settings/storefront'
  | '/app/dashboard/mbite'
  | '/app/dashboard/mbite-storefront'
  | '/app/admin/mbite'
  | '/app/admin/mbite/stores'
  | '/app/admin/mbite/billing'
  | '/app/admin/mbite/moderation'
  | '/app/admin/mbite/broadcast'
  | '/app/admin/mbite/support'
  | '/app/admin/support'
  | '/admin/mbite'
  | '/admin/mbite/stores'
  | '/admin/mbite/billing'
  | '/admin/mbite/moderation'
  | '/admin/mbite/broadcast'
  | '/admin/mbite/support'
  | '/admin/mbite/escrow'
  | '/admin/mbite/disputes'
  | '/admin/mbite/payouts'
  | '/admin/mbite/vault'
  | '/app/admin/escrow'
  | '/app/admin/disputes'
  | '/app/admin/payouts'
  | '/app/admin/vault'
  | '/app/admin/mbite/escrow'
  | '/app/admin/mbite/disputes'
  | '/app/admin/mbite/payouts'
  | '/app/admin/mbite/vault'
  | '/mbite'
  | '/mbite/register'
  | '/mbite/login'
  | '/mbite/dashboard'
  | '/mbite/dashboard/products'
  | '/mbite/dashboard/payments'
  | '/mbite/dashboard/analytics'
  | '/mbite/dashboard/support'
  | '/app/dashboard/support'
  | '/mbite/dashboard/orders'
  | '/mbite/dashboard/settings'
  | '/mbite/dashboard/settings/escrow'
  | '/mbite/dashboard/settings/branding'
  | '/mbite/dashboard/settings/domain'
  | '/mbite/dashboard/settings/team'
  | '/mbite/dashboard/wallet'
  | '/mbite/dashboard/delivery'
  | '/mbite/dashboard/marketing'
  | '/mbite/dashboard/social'
  | '/mbite/dashboard/customers'
  | '/app/dashboard/orders'
  | '/app/dashboard/settings'
  | '/app/dashboard/settings/escrow'
  | '/app/dashboard/settings/branding'
  | '/app/dashboard/settings/domain'
  | '/app/dashboard/settings/team'
  | '/app/dashboard/wallet'
  | '/app/dashboard/delivery'
  | '/app/dashboard/marketing'
  | '/app/dashboard/social'
  | '/app/dashboard/customers'
  | '/mbite/zara-luxe-lagos'
  | `/mbite/${string}`
  | `/store/${string}`
  | `/order/${string}`
  | `/mbite/order/${string}`
  | '/store/ikeja'
  | '/store/alaba'
  | '/store/uyo'
  | '/app/agent'
  | '/app/agent/dashboard'
  | '/app/agent/leads'
  | '/app/agent/earnings'
  | '/app/dashboard/admin/agents';

export type ActiveModule =
  | 'landing'
  | 'onboarding'
  | 'cashier'
  | 'inventory'
  | 'bookkeeping'
  | 'owner'
  | 'branches_hub'
  | 'business_profile'
  | 'business_wizard'
  | 'shifts_hub'
  | 'campaigns_hub'
  | 'ai_sentinel'
  | 'ledger_stream'
  | 'bank_accounts'
  | 'terminals_hub'
  | 'hardware_hub'
  | 'storefront_settings'
  | 'public_storefront'
  | 'regional_setup'
  | 'team_roles'
  | 'billing'
  | 'copilot'
  | 'agent_portal'
  | 'admin_agents'
  | 'admin'
  | 'superadmin';

export interface RegisteredBankAccount {
  id: string;
  orgId: string;
  branchId: string;
  branchName?: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isActive: boolean;
  createdAt?: string | number;
}

export interface CustomerProfile {
  id: string;
  orgId: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  address?: string;
  companyOrTin?: string;
  loyaltyPointsBalance: number;
  totalSpend: number;
  createdAt?: string | number;
}

export interface ReceiptCustomerDetails {
  customerId?: string;
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  companyOrTin?: string;
  receiptNote?: string;
}

export type LoyaltyCampaignType = 'points_multiplier' | 'discount_tier' | 'gift_card';
export type LoyaltyCampaignStatus = 'active' | 'paused' | 'exhausted';

export interface LoyaltyCampaign {
  id: string;
  orgId: string;
  campaignName: string;
  campaignType: LoyaltyCampaignType;
  budgetAllocated: number;
  budgetSpent: number;
  rewardValue: number;
  status: LoyaltyCampaignStatus;
  createdAt?: string | number;
}

export interface GiftCard {
  id: string;
  orgId: string;
  code: string;
  initialValue: number;
  currentBalance: number;
  isRedeemed: boolean;
  expiresAt?: string | number;
  createdAt?: string | number;
}

export type AIInsightSeverity = 'info' | 'warning' | 'action_required';

export interface AIAutopilotInsight {
  id: string;
  orgId: string;
  insightType: string;
  severity: AIInsightSeverity;
  message: string;
  isRead: boolean;
  createdAt?: string | number;
}

export interface MerchantSettlementAccount {
  id: string;
  orgId: string;
  branchId: string;
  branchName?: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isPrimary: boolean;
  isActive?: boolean;
  createdAt?: string | number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: StaffRole;
  storeName: string;
  branchId: string;
  branchName: string;
  avatarUrl?: string;
}

export type SecurityActionType =
  | 'cart_void'
  | 'item_deletion'
  | 'price_override'
  | 'custom_discount'
  | 'pin_reset'
  | 'stock_adjustment';

export interface SecurityAuditLog {
  id: string;
  timestamp: number;
  actionType: SecurityActionType;
  authorizedBy: string;
  supervisorPinMasked: string;
  cashierName: string;
  branchName: string;
  details: string;
  amount?: number;
}

export type SubscriptionTier = 'Starter' | 'Growth' | 'Enterprise';

export interface SaaSInvoice {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  planName: SubscriptionTier;
  amount: number;
  paymentChannel: 'Monnify Virtual Transfer' | 'OPay Card Gateway' | 'Bank Wire';
  status: 'paid' | 'pending' | 'failed';
  paidAt: number;
  reference: string;
  receiptUrl?: string;
  merchantName: string;
  merchantEmail: string;
}

export interface SubscriptionDetails {
  tier: SubscriptionTier;
  status: 'active' | 'trial' | 'expiring' | 'past_due' | 'expired';
  expiresAt: number;
  monthlyPrice: number;
  terminalsIncluded: number;
  branchesIncluded: number;
  autoRenew: boolean;
}

export type ProductCategory =
  | 'All'
  | 'Provisions'
  | 'Beverages'
  | 'Household'
  | 'Pharmacy'
  | 'Bulk Cartons'
  | 'Groceries'
  | 'Snacks & Bakery'
  | 'Food & Grains'
  | 'Dairy & Beverages'
  | 'Toiletries & Household'
  | 'Drinks & Alcohol'
  | 'Snacks & Confectionery'
  | 'Baby & Mothercare'
  | string;

export type BranchId = 'ikeja' | 'alaba' | 'uyo' | 'all' | string;

export interface Branch {
  id: string;
  name: string;
  code: string;
  type: 'supermarket' | 'wholesale_depot' | 'retail_branch' | string;
  address: string;
  phone: string;
  managerName: string;
  managerPhone?: string;
  managerEmail?: string;
  isActive?: boolean;
  activeCashiers: number;
  terminalsCount: number;
  dailyTarget: number;
  accentColor: string;
}

export type StaffRole =
  | 'cashier'
  | 'supervisor'
  | 'manager'
  | 'stock_manager'
  | 'owner'
  | 'sales_agent'
  | 'paysyncos_internal_admin';

export interface StaffRoleDefinition {
  role: StaffRole;
  title: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  permissions: string[];
  requiresPin: boolean;
  canOverrideSupervisor: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  branchId: string;
  phone: string;
  email: string;
  pin: string; // 4-digit PIN for supervisor overrides or checkout
  status: 'active' | 'suspended';
  lastActive: string;
  shiftSchedule?: string;
  salesCountToday?: number;
  activeShiftId?: string | null;
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  productId: string;
  productName: string;
  sku: string;
  fromBranchId: string;
  toBranchId: string;
  quantity: number;
  requestedBy: string;
  approvedBy?: string;
  status: 'completed' | 'in_transit' | 'pending';
  timestamp: number;
  notes?: string;
}

export type ShiftRiskLevel = 'Low Risk' | 'Medium Risk' | 'High Priority Audit Required';

export interface ShiftSession {
  id: string;
  cashierId: string;
  cashierName: string;
  branchId: string;
  branchName: string;
  counterName: string;
  assignedBankAccountId?: string;
  assignedBankName?: string;
  assignedBankAccountNumber?: string;
  assignedBankAccountName?: string;
  terminalIdentifier?: string;
  clockInTime: number;
  clockOutTime?: number;
  startingFloat: number;
  totalCashSales: number;
  totalTransferSales: number;
  totalPosSales: number;
  expectedCash?: number;
  actualCashCounted?: number;
  cashDiscrepancy?: number;
  discrepancyType?: 'balanced' | 'shortage' | 'excess';
  status: 'active' | 'closed';
  notes?: string;
}

export interface CashierShiftPaymentTotals {
  cash: number;
  bankTransfer: number;
  cardPos: number;
  voucher: number;
  split: number;
}

export interface CashierShift {
  id: string;
  shiftCode: string; // e.g. SHF-2026-014
  cashierId: string;
  cashierName: string;
  registerName: string;
  branchId?: string;
  branchName?: string;
  openedAt: number;
  closedAt?: number;
  status: 'open' | 'closed_z_locked';
  openingFloat: number;
  declaredCashCount?: number;
  expectedCashTotal: number;
  cashVariance?: number; // declared - expected
  totalsByPayment: CashierShiftPaymentTotals;
  grossSales: number;
  discountsTotal: number;
  refundsVoidsTotal: number;
  taxCollected: number;
  transactionCount: number;
  unitsSoldCount: number;
  zReportNumber?: number;
  closedBy?: string;
  closingNotes?: string;
}

export interface ShiftReport {
  id: string;
  cashierName: string;
  cashierId: string;
  branchId: string;
  branchName: string;
  counterName: string;
  startTime: number;
  endTime: number;
  ticketsCount: number;
  grossSales: number;
  expectedCash: number;
  declaredCash: number;
  cashVariance: number;
  posSales: number;
  transferSales: number;
  status: 'closed' | 'active' | 'flagged' | 'reviewed';
  notes?: string;
  voidsAfterCashCount?: number;
  unassociatedDrawerOpenings?: number;
  fourteenDayAvgShortage?: number;
  riskLevel?: ShiftRiskLevel;
  auditDetails?: {
    auditedBy: string;
    auditedAt: number;
    reason: string;
    denominations?: Record<string, number>;
    hasLedgerAdjustment?: boolean;
    cashExpensesDeducted?: number;
    startingFloat?: number;
  };
}

export type VatCategory = 'standard_7_5' | 'zero_rated' | 'exempt';

export interface DeviceSerialUnit {
  id: string;
  imei?: string;
  serialNumber?: string;
  status: 'available' | 'sold';
  soldReceiptId?: string;
  addedAt?: number;
}

export interface PharmacyPrescription {
  patientName: string;
  rxReference?: string;
  prescribingDoctor?: string;
  dispensingPharmacist: string;
  dosageInstructions: string;
  attachedItemSkus?: string[];
  createdAt?: number;
}

export interface InventoryMovement {
  id: string;
  idempotencyKey: string;
  type: 'restock' | 'sale' | 'adjustment';
  sku: string;
  productId?: string;
  productName: string;
  quantityDelta: number;
  referenceId: string;
  supplierName?: string;
  timestamp: number;
  notes?: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: ProductCategory;
  costPrice: number;
  previousCostPrice?: number;
  sellingPrice: number;
  price: number; // Aliased for POS compatibility
  storefrontPrice?: number;
  vatCategory?: VatCategory;
  syncToStorefront?: boolean;
  stock: number;
  branchId?: string;
  branchStock?: Record<string, number> & {
    ikeja: number;
    alaba: number;
    uyo: number;
  };
  reorderLevel: number;
  unit: string;
  cartonRatio?: number;
  wholesaleCartonPrice?: number;
  batchNumber?: string;
  expiryDate: string;
  requiresSerialTracking?: boolean;
  deviceUnits?: DeviceSerialUnit[];
  variantMetadata?: Record<string, string>;
  totalUnitsSold?: number;
  totalRevenueGenerated?: number;
  brand?: string;
  supplierName?: string;
  supplier?: string;
  businessType?: BusinessVerticalType;
  variantMeta?: string;
  imageUrl?: string;
  image_url?: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  unitType?: 'single' | 'carton';
  serialOrImeiNumber?: string;
  selectedDeviceUnits?: {
    unitId?: string;
    imei?: string;
    serialNumber?: string;
  }[];
}

export type CountryCode = 'NG' | 'KE' | 'GH' | 'ZA' | 'UK' | 'EU' | 'GLOBAL';
export type CurrencyCode = 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'USD' | 'EUR' | 'GBP';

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
  status: 'paid' | 'partially_paid' | 'pending' | 'voided';
  createdAt: number;
  cashierName: string;
  terminalId: string;
  terminalIdentifier?: string;
  shiftBankAccountLabel?: string;
  webhookReference?: string;
  sessionId?: string;
  rrn?: string;
  senderName?: string;
  senderBank?: string;
  posFee: number;
  netSettlement: number;
  cogsAmount: number;
  grossProfit: number;
  customerTag?: 'Walk-in' | 'Wholesale Credit' | 'VIP Customer';
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerDetails?: ReceiptCustomerDetails;
  loyaltyPointsEarned?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  customerLoyaltyBalanceAfter?: number;
  giftCardCode?: string;
  giftCardCodeRedeemed?: string;
  giftCardRedeemedAmount?: number;
  giftCardAmountDeducted?: number;
  assignedBankName?: string;
  assignedBankAccountNumber?: string;
  notificationsDispatched?: ('sms' | 'email' | 'whatsapp')[];
  multichannelAlertsSent?: ('sms' | 'email' | 'whatsapp')[];
  isOffline?: boolean;
  offlineReference?: string;
  clientTxId?: string;
  syncTokenShort?: string;
  auditFlag?: 'normal' | 'unmatched_transfer' | 'cash_override' | 'delayed_reversal';
  currency?: CurrencyCode;
  countryCode?: CountryCode | string;
  paymentAdapterId?: string;
  taxRatePercent?: number;
  orderType?: 'retail' | 'dine_in' | 'takeaway';
  foreignTenderCurrency?: string;
  foreignTenderAmount?: number;
  exchangeRateApplied?: number;
  foreignTenderChangeLocal?: number;
  prescription?: PharmacyPrescription;
  // Sales, Shifts & Multi-Period Vertical Analytics attribution
  shiftId?: string;
  cashierId?: string;
  channel?: 'mbite_pos' | 'mbite_storefront';
  refundStatus?: 'completed' | 'voided' | 'refunded';
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: number;
  discountTotal?: number;
  isDiasporaGift?: boolean;
}

export type POSReceipt = Order;

export interface VirtualAccount {
  id: string;
  businessId: string;
  branchId: string;
  branchName?: string;
  terminalId?: string | null;
  terminalName?: string;
  provider: 'moniepoint' | 'opay' | 'squad' | 'paystack' | string;
  accountNumber: string;
  accountName: string;
  isActive: boolean;
  createdAt?: number;
}

export interface IncomingTransfer {
  id: string;
  branchId?: string;
  branchName?: string;
  terminalId?: string | null;
  terminalName?: string;
  sessionId: string;
  rrn?: string;
  amount: number;
  senderName: string;
  senderBank: string;
  senderAccountMasked?: string;
  destinationAccount: string;
  channel?: 'moniepoint_pos' | 'opay_pos' | 'squad_pos' | 'nip_transfer' | string;
  timestamp: number;
  status: 'unclaimed' | 'processing' | 'claimed' | 'flagged' | 'linked';
  linkedReceiptId?: string;
  fee: number;
  claimedByCashierId?: string;
  claimedByCashierName?: string;
  claimedAt?: number;
  rawPayload?: any;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  category: string;
  outstandingBalance: number;
  leadTimeDays?: number;
}

export interface PurchaseOrderGRN {
  id: string;
  grnNumber: string;
  supplierId: string;
  supplierName: string;
  invoiceRef?: string;
  invoiceNumber?: string;
  date?: number;
  dateReceived?: number;
  totalCost: number;
  amountPaid: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  receivedBy?: string;
  notes?: string;
  items: {
    productId: string;
    sku?: string;
    productName: string;
    category?: string;
    sellingPrice?: number;
    isNewSku?: boolean;
    quantityReceived: number;
    costPerUnit: number;
    totalCost?: number;
    imeiSerials?: string[];
  }[];
}

export interface StockAdjustment {
  id: string;
  productId: string;
  productName: string;
  quantityAdjusted: number; // negative for shrinkage/damaged
  reason: 'Damaged Goods' | 'Expired Stock' | 'Staff Shortage' | 'Audit Correction' | 'Inventory Count Correction' | 'Supplier Return' | 'Customer Return';
  costImpact?: number;
  timestamp: number;
  loggedBy?: string;
  adjustedBy?: string;
  previousStock?: number;
  newStock?: number;
  notes?: string;
}

export interface LedgerEntry {
  id: string;
  date: number;
  refId: string;
  description: string;
  account: 'Moniepoint MFB' | 'OPay Merchant' | 'Cash Drawer' | 'General Safe' | 'Cash Drawer Float & Till' | string;
  type: 'sale' | 'cogs' | 'pos_fee' | 'expense' | 'restock' | 'debt_repayment' | 'audit_adjustment';
  debit: number; // money out
  credit: number; // money in
  netBalance: number;
}

export interface OperatingExpense {
  id: string;
  category:
    | 'Fuel / Diesel'
    | 'Staff Salaries'
    | 'Power / NEPA'
    | 'Store Rent'
    | 'Security / LAWMA'
    | 'Logistics'
    | 'Packaging'
    | 'Diesel / Generator Fuel'
    | 'NEPA / Power Utility'
    | 'Cashier & Staff Wages'
    | 'Store Rent & Plaza Levies'
    | 'Shop Maintenance & Repairs'
    | 'Packaging & Nylon Bags'
    | 'Others'
    | string;
  customCategory?: string;
  hasVatInvoice?: boolean;
  inputVatAmount?: number;
  description: string;
  amount: number;
  accountPaidFrom: 'Moniepoint MFB' | 'OPay Merchant' | 'Cash Drawer' | 'General Safe';
  date: number;
  recordedBy: string;
  beneficiary?: string;
  receiptNumber?: string;
}

export interface CustomerDebt {
  id: string;
  customerName: string;
  phone: string;
  phoneNumber?: string;
  totalCredit: number;
  amountPaid: number;
  balanceDue: number;
  invoiceRef: string;
  dueDate: string;
  dateIssued?: string;
  daysOverdue?: number;
  notes?: string;
  status: 'active' | 'cleared' | 'overdue';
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
  assignedCounter: string;
  batteryLevel: number;
  firmwareVersion: string;
  lastPing: number;
}

export interface BankRailHealth {
  id: string;
  rail: string;
  bankName?: string;
  uptime: number;
  successRate?: number;
  status: 'instant' | 'fast' | 'delay' | 'failure' | 'optimal' | 'degraded' | 'down';
  note: string;
  latencySeconds: number;
  averageLatencySeconds?: number;
  channel?: string;
  lastUpdated?: number;
}

export interface TenantMerchant {
  id: string;
  businessName: string;
  location: string;
  state: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  baseCurrency?: CurrencyCode;
  countryCode?: string;
  subscriptionTier: 'Starter' | 'Growth' | 'Enterprise';
  isFreeTrialPlan?: boolean;
  branchesCount?: number;
  renewalDate?: string;
  terminalsCount: number;
  monthlyGmv: number;
  status: 'Active' | 'Trial' | 'Past Due' | 'Suspended';
  joinedDate: string;
  moniepointBound: boolean;
  opayBound: boolean;
  mbiteStorefrontEnabled?: boolean;
  mbiteStorefrontStatus?: 'live' | 'paused';
  mbiteCustomSlug?: string;
  mbiteWhatsappPhone?: string;
  mbiteWelcomeMessage?: string;
}

export interface WebhookTechnicalLog {
  id: string;
  timestamp: number;
  tenantName: string;
  provider: 'Monnify / NIBSS' | 'Moniepoint ECR' | 'OPay CASH_API' | string;
  sessionId: string;
  amount: number;
  latencyMs: number;
  httpStatus: 200 | 500;
  signatureVerified: boolean;
  channel: string;
}

export type AnomalyPatternType =
  | 'high_void_frequency'
  | 'unassociated_drawer_opening'
  | 'shift_shortage_deviation';

export interface CashierAnomalyAlert {
  id: string;
  type: AnomalyPatternType;
  title: string;
  cashierName: string;
  counterName: string;
  branchId: string;
  branchName: string;
  timestamp: number;
  riskLevel: ShiftRiskLevel;
  description: string;
  metricLabel: string;
  metricValue: string;
  estimatedExposure: number;
  status: 'open' | 'investigating' | 'resolved';
}

export interface CustomerRetentionProfile {
  id: string;
  customerName: string;
  phone: string;
  favoriteProduct: string;
  favoriteCategory: string;
  expectedCycleDays: number;
  daysSinceLastVisit: number;
  lastPurchaseDate: string;
  lifetimeSpend: number;
  visitsCount: number;
  branchId: string;
  status: 'Active Regular' | 'Due Soon' | 'At Risk of Churn';
  discountPercent: number;
  lastOfferSentAt?: number;
}

export type SettlementPartner = 'moniepoint_monnify' | 'opay_business' | 'squad_gtco';
export type VirtualAccountMode = 'dynamic_checkout' | 'static_counter';

export interface GatewaySettingsConfig {
  primaryPartner: SettlementPartner;
  businessLegalName: string;
  rcNumber: string;
  monnifyContractCode: string;
  opayMerchantId: string;
  squadMerchantId?: string;
  squadApiKey?: string;
  virtualAccountMode: VirtualAccountMode;
  staticAccountNumber: string;
  staticBankName: string;
  webhookSecretKey: string;
  isWebhookVerified: boolean;
  lastVerifiedAt?: number;
}

export interface WebhookEventRecord {
  id: string;
  endpoint: '/api/v1/webhooks/monnify' | '/api/v1/webhooks/opay' | '/api/v1/webhooks/squad';
  provider: 'moniepoint' | 'opay' | 'squad';
  session_id: string;
  rrn: string;
  amount: number;
  fee: number;
  net_amount: number;
  sender_name: string;
  sender_bank: string;
  is_claimed: boolean;
  signature_header: string;
  signature_verified: boolean;
  status: 'processed' | 'rejected_duplicate' | 'rejected_signature';
  http_status: 200 | 401 | 409;
  invoice_id?: string;
  invoice_status_after?: 'paid' | 'pending_payment';
  created_at: number;
}

export interface PaymentAdapterSettings {
  adapterId: string;
  isEnabled: boolean;
  merchantIdOrAccount: string;
  apiKeyOrSecret: string;
  passkeyOrPin?: string;
  isSandBox: boolean;
  lastTestedAt?: number;
  testStatus?: 'connected' | 'error' | 'untested';
}

export interface MerchantRegionalSettings {
  activeCountry: CountryCode;
  activeCurrency: CurrencyCode;
  customVatRate?: number;
  taxRegistrationNumber?: string; // FIRS TIN / KRA PIN / GRA TIN / IRS EIN
  adapters: Record<string, PaymentAdapterSettings>;
}

