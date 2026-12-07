export type BusinessVerticalType =
  | 'supermarket'
  | 'pharmacy'
  | 'boutique'
  | 'phones_and_gadgets'
  | 'homeware'
  | 'qsr_eatery'
  | 'general_retail'
  | 'solar_energy'
  | 'wholesale_fmcg'
  | 'liquor_drinks'
  | 'hardware_building';

export type AnalyticsVerticalId =
  | 'general_retail'
  | 'phones_gadgets'
  | 'pharmacy'
  | 'fashion_beauty'
  | 'supermarket_grocery'
  | 'solar_energy'
  | 'wholesale_fmcg'
  | 'liquor_drinks'
  | 'hardware_building';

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
  | '/app/dashboard/admin/agents'
  | '/finance/invoices'
  | '/finance/reconciliation'
  | '/workspace/branches'
  | '/workspace/hr-payroll'
  | '/inventory/suppliers'
  | `/invoice/${string}`;

export type ActiveModule =
  | 'landing'
  | 'onboarding'
  | 'cashier'
  | 'inventory'
  | 'suppliers_restock'
  | 'invoices_hub'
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
  | 'bank_reconciliation'
  | 'terminals_hub'
  | 'hardware_hub'
  | 'storefront_settings'
  | 'public_storefront'
  | 'regional_setup'
  | 'team_roles'
  | 'hr_payroll'
  | 'billing'
  | 'copilot'
  | 'agent_portal'
  | 'admin_agents'
  | 'admin'
  | 'superadmin';

export interface BusinessTaxComponent {
  id: string;
  name: string;
  ratePercent: number;
}

export type UiLanguageCode = 'en' | 'fr' | 'ar' | 'es' | 'pt';
export type ReceiptLanguageCode =
  | 'match_ui'
  | 'en'
  | 'fr'
  | 'ar'
  | 'en_ar_bilingual'
  | 'es'
  | 'pt';

export type BusinessWorkspaceMode =
  | 'pos_and_b2b'
  | 'b2b_invoicing_only'
  | 'retail_pos_only';

export interface BusinessEntity {
  id: string;
  name: string;
  domain: string;
  businessType: BusinessVerticalType;
  workspaceMode?: BusinessWorkspaceMode;
  categories: string[];
  brands: string[];
  defaultBranchId: string;
  // Per-business Global Locale, ISO 4217 Currency & Flexible Tax settings
  countryCode: string; // ISO 3166-1 alpha-2 (e.g., 'US', 'GB', 'NG', 'AE', 'KE', 'IN', 'JP')
  currencyCode: string; // ISO 4217 (e.g., 'USD', 'GBP', 'NGN', 'AED', 'KWD', 'JPY')
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  paperSize: 'A4' | 'LETTER';
  taxLabel: string; // e.g., 'VAT', 'GST', 'Sales Tax', 'TVA'
  taxIdLabel: string; // e.g., 'EIN', 'VAT No.', 'TRN', 'TIN', 'GSTIN', 'ABN', 'KRA PIN'
  taxRegistrationNumber?: string;
  taxRatePercent: number;
  taxMode: 'inclusive' | 'exclusive';
  taxComponents?: BusinessTaxComponent[];
  localPaymentLabels?: string[];
  // Per-business Localization & Receipt Language settings
  uiLanguage?: UiLanguageCode;
  receiptLanguage?: ReceiptLanguageCode;
  // Onboarding branding, tax toggle & post-onboarding checklist state
  logoDataUrl?: string;
  taxEnabled?: boolean;
  hasSampleData?: boolean;
  sampleDataBannerDismissed?: boolean;
  onboardingChecklistDismissed?: boolean;
  onboardingCompletedAt?: string;
  // Receipt Branding & Preferences
  receiptFooterNote?: string;
  promptCustomerDetailsOnPos?: boolean;
  showLogoOnReceipt?: boolean;
  // Per-business Loyalty Points Configuration (synced with rules.loyalty)
  loyaltyConfig?: BusinessLoyaltyConfig;
  // Per-business Rules & Policies Engine configuration
  rules?: BusinessRulesConfig;
  // Per-business Payment Rail Processing Fee Rules
  paymentRailFeeRules?: Partial<Record<PaymentRailFeeKey, ProcessingFeeRule>>;
}

export type DiscountStackingPolicy =
  | 'best_single_only'
  | 'allow_stacking'
  | 'campaign_blocks_manual';

export interface BusinessRulesConfig {
  discountsAndCampaigns: {
    allowManualDiscounts: boolean;
    quickDiscountPresets: number[];
    cashierMaxDiscountPercent: number;
    maxTotalCartDiscountPercent: number;
    stackingPolicy: DiscountStackingPolicy;
    allowDiscountsOnWholesale: boolean;
    autoApplyBestCampaign: boolean;
  };
  loyalty: {
    enabled: boolean;
    spendAmountPerPoint: number;
    pointsEarnedPerUnit: number;
    pointRedemptionValue: number;
    minPointsToRedeem: number;
    maxCartPercentPayableWithPoints: number;
    earnOnWholesaleOrders: boolean;
    earnOnDiscountedOrders: boolean;
    pointsExpiryMonths: number | null;
    tiers: {
      silverMinSpend: number;
      vipMinSpend: number;
      vipPointsMultiplier: number;
    };
  };
  giftCards: {
    enabled: boolean;
    codePrefix: string;
    minIssueAmount: number;
    maxIssueAmount: number;
    defaultExpiryDays: number | null;
    allowPartialRedemption: boolean;
    allowTopUpReload: boolean;
    autoRestoreBalanceOnReturn: boolean;
  };
  posGuardrails: {
    pinRequiredFor: {
      discountOverCap: boolean;
      returnsAndRefunds: boolean;
      voidSale: boolean;
      creditLimitOverride: boolean;
      manualPriceEdit: boolean;
    };
    returnWindowDays: number;
    allowNegativeStockSales: boolean;
    requireCustomerAboveAmount: number | null;
  };
  invoicingRules: BusinessInvoicingRulesConfig;
}

export interface BusinessInvoicingRulesConfig {
  defaultPaymentTermsDays: number;
  autoReminderDaysBeforeDue: number;
  autoReminderDaysAfterOverdue: number[];
  autoLateFeeEnabled: boolean;
  lateFeePercent: number;
  lateFeeGraceDays: number;
  defaultWhtRate: number;
  fiscalServiceId?: string;
}

export interface BusinessLoyaltyConfig {
  enabled: boolean;
  spendUnitForOnePoint: number; // e.g. 100
  pointRedemptionValue: number; // e.g. 1
  minPointsToRedeem: number; // e.g. 50
  maxCartRedemptionPercent: number; // default 50
}

export type ProcessingFeeMode =
  | 'none'
  | 'percentage'
  | 'flat'
  | 'percentage_plus_flat';

export type PaymentRailFeeKey =
  | 'card_pos'
  | 'bank_transfer'
  | 'cash'
  | 'stablecoin_usd';

export interface ProcessingFeeRule {
  mode: ProcessingFeeMode;
  percentageRate: number;
  flatFeeAmount: number;
  feeCap?: number | null;
}

export interface BankAccount {
  id: string;
  businessId: string;
  branchId: string;
  label: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  currencyCode: string;
  isDefaultForTransfers: boolean;
  active: boolean;
  feeRule?: ProcessingFeeRule;
}

export type POSTerminalProvider =
  | 'Moniepoint'
  | 'OPay'
  | 'PalmPay'
  | 'Traditional Bank POS'
  | 'Stripe Terminal'
  | 'Other';

export interface POSTerminal {
  id: string;
  businessId: string;
  branchId: string;
  label: string;
  provider: POSTerminalProvider;
  terminalId: string;
  settlementBankAccountId: string;
  defaultCashierId?: string;
  active: boolean;
  feeRule?: ProcessingFeeRule;
}

export interface POSReceiptReconciliationMeta {
  bankAccountId?: string;
  bankName?: string;
  accountNumber?: string;
  posTerminalId?: string;
  posTerminalLabel?: string;
  posTerminalCode?: string;
  transferRef?: string;
}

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
  businessId?: string;
  orgId?: string;
  fullName: string;
  name?: string;
  phoneNumber: string;
  phone?: string;
  email?: string;
  address?: string;
  companyOrTin?: string;
  loyaltyPointsBalance: number;
  loyaltyPoints?: number;
  visitCount?: number;
  lastVisit?: string;
  tier?: 'Bronze' | 'Silver' | 'Gold' | 'VIP';
  priceTier?: 'retail' | 'wholesale';
  creditLimit?: number;
  storeCreditBalance?: number;
  marketingConsent?: boolean;
  consentUpdatedAt?: string;
  isAnonymized?: boolean;
  anonymizedAt?: string;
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

export type LoyaltyCampaignType =
  | 'points_multiplier'
  | 'discount_tier'
  | 'gift_card'
  | 'percentage'
  | 'fixed_amount'
  | 'bogo_buy_x_get_y'
  | 'min_spend_discount';

export type CampaignPromoType =
  | 'percentage'
  | 'fixed_amount'
  | 'bogo_buy_x_get_y'
  | 'min_spend_discount';

export type LoyaltyCampaignStatus = 'active' | 'scheduled' | 'paused' | 'exhausted';

export interface LoyaltyCampaign {
  id: string;
  businessId?: string;
  orgId: string;
  campaignName: string;
  name?: string;
  code?: string;
  autoApply?: boolean;
  campaignType: LoyaltyCampaignType;
  type?: CampaignPromoType;
  discountValue?: number;
  buyQty?: number;
  getFreeQty?: number;
  minSpendAmount?: number;
  targetScope?: 'entire_cart' | 'category' | 'specific_skus';
  targetIds?: string[];
  eligibleTier?: 'all' | 'vip' | 'wholesale';
  budgetAllocated: number;
  budgetLimit?: number;
  budgetSpent: number;
  budgetUtilized?: number;
  maxRedemptions?: number;
  redemptionCount?: number;
  allowStacking?: boolean;
  startsAt?: string | number;
  endsAt?: string | number;
  rewardValue: number;
  status: LoyaltyCampaignStatus;
  createdAt?: string | number;
}

export type GiftCardStatus = 'active' | 'redeemed' | 'frozen' | 'expired';

export interface GiftCardTransaction {
  id: string;
  type: 'issued' | 'top_up' | 'redeemed' | 'refund_restored' | 'frozen';
  amount: number;
  balanceAfter: number;
  receiptId?: string;
  cashierName: string;
  timestamp: string;
  note?: string;
}

export interface GiftCard {
  id: string;
  businessId?: string;
  orgId: string;
  code: string;
  type?: 'gift_card' | 'promo_voucher';
  initialValue: number;
  initialBalance?: number;
  currentBalance: number;
  availableBalance?: number;
  currencyCode?: string;
  recipientName?: string;
  recipientPhone?: string;
  status?: GiftCardStatus;
  isRedeemed: boolean;
  soldViaReceiptId?: string;
  issuedAt?: string;
  expiresAt?: string | number;
  createdAt?: string | number;
  transactions?: GiftCardTransaction[];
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
  businessId?: string;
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
  | 'hr_payroll'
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
  businessId?: string;
  name: string;
  role: StaffRole;
  branchId: string;
  phone: string;
  email: string;
  pin: string; // 4-digit PIN for supervisor overrides or checkout
  overridePin?: string; // 4-digit Manager Override PIN (Store Owner / Manager)
  status: 'active' | 'suspended';
  lastActive: string;
  shiftSchedule?: string;
  salesCountToday?: number;
  activeShiftId?: string | null;
  defaultBankAccountId?: string;
  defaultPosTerminalId?: string;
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
  // Bound Bank Account & Physical POS Machine for this shift
  assignedBankAccountId?: string;
  assignedBankLabel?: string;
  assignedBankAccountNumber?: string;
  assignedPosTerminalId?: string;
  assignedPosTerminalLabel?: string;
  assignedPosTerminalCode?: string;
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
  businessId?: string;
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
  reorderPoint?: number;
  unit: string;
  // Wholesale, Trade & Distribution Pack fields
  baseUnitLabel?: string; // default 'Unit' — e.g. 'Bottle', 'Piece', 'Bag', 'Meter', 'Kg', 'Panel'
  allowDecimalQty?: boolean; // enables fractional checkout like 2.5 m or 0.5 kg
  bulkUnitLabel?: string; // e.g. 'Crate', 'Carton', 'Roll', 'Bundle', 'Pallet'
  unitsPerBulk?: number; // e.g. 12 bottles/crate, 40 packs/carton, 100 meters/roll
  wholesalePrice?: number; // per base unit wholesale price
  bulkPrice?: number; // price for a full Crate/Carton/Roll
  warrantyMonths?: number; // e.g. 12, 24, 60 months for inverters, lithium batteries, solar panels, tools
  warrantyPeriodMonths?: number;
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
  // Global Commercial: Damaged Stock Quarantine & Age-Restricted ID Check
  damagedStockQty?: number;
  ageRestricted?: boolean;
  minAgeRequired?: number;
  isSampleData?: boolean;
}

export interface CartItem {
  product: Product;
  quantity: number;
  unitType?: 'single' | 'carton';
  unitMode?: 'base' | 'bulk';
  priceTier?: 'retail' | 'wholesale';
  effectiveUnitPrice?: number;
  baseUnitsDeducted?: number;
  serialOrImeiNumber?: string;
  selectedDeviceUnits?: {
    unitId?: string;
    imei?: string;
    serialNumber?: string;
  }[];
  // Non-inventory Gift Card Sale / Top-Up line item metadata
  isGiftCardSale?: boolean;
  giftCardSaleMeta?: {
    mode: 'new' | 'top_up';
    code: string;
    type?: 'gift_card' | 'promo_voucher';
    recipientName?: string;
    recipientPhone?: string;
    expiresAt?: string;
  };
}

export interface QuoteLineItem {
  productId: string;
  productName: string;
  sku: string;
  unitMode: 'base' | 'bulk';
  unitLabel: string;
  unitsPerBulk?: number;
  qty: number;
  quantity?: number;
  baseUnitsCount: number;
  priceTier: 'retail' | 'wholesale';
  unitPrice: number;
  lineTotal: number;
  warrantyMonths?: number;
  serials?: string[];
  serialOrImeiNumbers?: string[];
  product?: Product;
}

export interface QuoteDocument {
  id: string;
  businessId?: string;
  quoteNo: string; // e.g. 'QT-2026-041'
  customerDetails: ReceiptCustomerDetails;
  items: QuoteLineItem[];
  priceTier: 'retail' | 'wholesale';
  subtotal: number;
  taxTotal: number;
  total: number;
  totalAmount?: number;
  validUntil: string; // ISO date string YYYY-MM-DD
  notes?: string;
  status: 'open' | 'converted' | 'expired';
  createdAt: string;
  createdBy: string;
  convertedOrderId?: string;
  convertedReceiptNumber?: string;
  // Historical currency & tax lock
  currencyCode?: string;
  taxMode?: 'inclusive' | 'exclusive';
  taxLabel?: string;
  taxRatePercent?: number;
  taxComponents?: Array<{ name: string; ratePercent: number; amount: number }>;
}

export type CountryCode = 'NG' | 'KE' | 'GH' | 'ZA' | 'UK' | 'EU' | 'GLOBAL' | (string & {});
export type CurrencyCode = 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'USD' | 'EUR' | 'GBP' | (string & {});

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
  | 'cash'
  | 'gift_card'
  | 'part_payment_credit';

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
  businessId?: string;
  branchId?: string;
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
  manualPosFeeOverride?: number;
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
  currencyCode?: string; // Historical locked ISO 4217 currency
  countryCode?: CountryCode | string;
  paymentAdapterId?: string;
  taxRatePercent?: number;
  taxMode?: 'inclusive' | 'exclusive'; // Historical locked tax mode
  taxLabel?: string;
  taxComponents?: Array<{ name: string; ratePercent: number; amount: number }>;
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
  // Wholesale, Trade & Distribution Pack fields
  priceTier?: 'retail' | 'wholesale';
  isCreditOrPartPayment?: boolean;
  amountPaidToday?: number;
  balanceDue?: number;
  balanceDueDate?: string;
  depositPaymentMethod?: PaymentMethod;
  convertedFromQuoteId?: string;
  convertedFromQuoteNo?: string;
  debtRecordId?: string;
  // Global Commercial & Stripe Terminal fields
  storeCreditApplied?: number;
  reconciliationMeta?: POSReceiptReconciliationMeta;
  cardPaymentMeta?: CardPaymentMeta;
  ageVerified?: AgeVerificationAudit;
  // Campaigns, Promo Codes & Gift Card Lifecycle fields
  promoCampaignId?: string;
  promoCampaignName?: string;
  promoCodeUsed?: string;
  promoDiscountAmount?: number;
  manualDiscountAmount?: number;
  giftCardRemainingBalanceAfter?: number;
  giftCardLiabilitySold?: number;
  soldGiftCardCodes?: Array<{
    code: string;
    amount: number;
    mode: 'new' | 'top_up';
    recipientName?: string;
    recipientPhone?: string;
  }>;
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
  businessId?: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  category: string;
  outstandingBalance: number;
  overdueBalance?: number;
  totalSupplied?: number;
  leadTimeDays?: number;
  notes?: string;
  isSampleData?: boolean;
}

export interface PurchaseOrderGRN {
  id: string;
  businessId?: string;
  grnNumber: string;
  supplierId: string;
  supplierName: string;
  branchId?: string;
  branchName?: string;
  invoiceRef?: string;
  invoiceNumber?: string;
  date?: number;
  dateReceived?: number;
  dueDate?: string;
  paymentMethod?: 'cash' | 'transfer' | 'credit';
  totalCost: number;
  amountPaid: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  currencyCode?: string; // Historical locked ISO 4217 currency
  taxMode?: 'inclusive' | 'exclusive';
  receivedBy?: string;
  notes?: string;
  poId?: string;
  poNumber?: string;
  landedCosts?: {
    freight: number;
    customsDuty: number;
    clearingOther: number;
    allocationMethod: 'by_value' | 'by_qty';
  };
  items: {
    productId: string;
    sku?: string;
    productName: string;
    category?: string;
    sellingPrice?: number;
    isNewSku?: boolean;
    quantityReceived: number;
    unitMode?: 'base' | 'bulk';
    unitLabel?: string;
    packsReceived?: number;
    unitsPerBulk?: number;
    costPerUnit: number;
    trueLandedUnitCost?: number;
    totalCost?: number;
    batchNumber?: string;
    expiryDate?: string;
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
  feeSource?: 'configured_rule' | 'manual_entry' | 'reconciled_entry';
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
    | 'Payroll & Staff Salaries'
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
  currencyCode?: string; // Historical locked ISO 4217 currency
  taxMode?: 'inclusive' | 'exclusive';
  accountPaidFrom: 'Primary Bank Account' | 'Card Settlement Account' | 'Cash Drawer' | 'General Safe' | 'Moniepoint MFB' | 'OPay Merchant' | string;
  date: number;
  recordedBy: string;
  beneficiary?: string;
  receiptNumber?: string;
  status?: 'paid' | 'pending' | string;
  linkedPayrollRunId?: string;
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

// ============================================================================
// AGENT 4: BANK & SALES RECONCILIATION AGENT (DETERMINISTIC LEDGER ENGINE)
// ============================================================================

export type BankSource =
  | 'Moniepoint'
  | 'OPay'
  | 'GTBank'
  | 'Zenith'
  | 'Access'
  | 'Paystack'
  | 'Monnify'
  | 'Other';

export type ReconciliationMatchStatus =
  | 'matched'
  | 'fee_variance'
  | 'split_matched'
  | 'unrecorded_credit'
  | 'unlogged_debit'
  | 'excluded';

export type ReconciliationMatchTier =
  | 'tier_1_exact'
  | 'tier_2_psp_batch'
  | 'tier_3_split_or_debtor'
  | 'tier_4_expense'
  | 'unmatched';

export interface BankStatementSuggestedAction {
  type: 'apply_debtor' | 'log_missed_sale' | 'post_fee' | 'post_expense' | 'exclude';
  targetId?: string;
  label: string;
  vendorName?: string;
  category?: string;
  customCategory?: string;
  hasVatInvoice?: boolean;
  aiClassified?: boolean;
}

export interface BankStatementLine {
  id: string;
  runId: string;
  date: string; // YYYY-MM-DD
  valueDate: string; // YYYY-MM-DD
  narration: string;
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number | null;
  bankSource: BankSource;
  balanceContinuityValid: boolean;
  expectedRunningBalance?: number | null;
  matchStatus: ReconciliationMatchStatus;
  matchTier?: ReconciliationMatchTier;
  matchConfidence: number; // 0-100
  matchedOrderIds: string[];
  matchedExpenseId?: string;
  matchedDebtorId?: string;
  feeVarianceAmount?: number;
  grossBatchAmount?: number;
  suggestedAction?: BankStatementSuggestedAction;
  resolved?: boolean;
  resolvedActionNote?: string;
  resolvedAt?: number;
  resolvedBy?: string;
  resolvedTargetId?: string;
}

export interface MissingBankCreditFlag {
  id: string;
  orderId: string;
  receiptNumber: string;
  createdAt: number;
  amount: number;
  paymentMethod: string;
  cashierName: string;
  customerName?: string;
  reference?: string;
  channel: 'mbite_pos' | 'mbite_storefront';
  status: 'open' | 'escalated_fake_alert' | 'manually_verified';
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: number;
}

export interface ReconciliationRunSummary {
  totalLines: number;
  matchedCount: number;
  feeVarianceCount: number;
  splitMatchedCount: number;
  unrecordedCreditsCount: number;
  unloggedDebitsCount: number;
  excludedCount: number;
  missingCreditsCount: number;
  openMissingCreditsCount: number;
  totalBankCredits: number;
  totalBankDebits: number;
  totalMissingCreditsAmount: number;
  totalUnrecordedCreditsAmount: number;
  totalUnloggedDebitsAmount: number;
  totalFeeVariancesAmount: number;
  matchRatePercent: number;
  unresolvedExceptionsCount: number;
}

export interface ReconciliationRun {
  id: string;
  bankName: string;
  bankSource: BankSource;
  accountMasked: string;
  fileName: string;
  sourceFormat: 'csv' | 'xlsx' | 'pdf' | 'image' | 'sample';
  periodStart: string;
  periodEnd: string;
  openingBalance: number;
  closingBalance: number;
  computedClosingBalance: number;
  balanceIntegrityPassed: boolean;
  driftAmount: number;
  lines: BankStatementLine[];
  missingPosReceipts: MissingBankCreditFlag[];
  status: 'draft' | 'needs_review' | 'signed_off';
  createdAt: number;
  signedOffBy?: string;
  signedOffAt?: number;
  summary: ReconciliationRunSummary;
}

export type ExpiryNotificationSeverity = 'expired' | 'critical' | 'warning' | 'upcoming';

export interface ExpiryNotification {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  category: string;
  batchNumber: string;
  expiryDate: string;
  daysRemaining: number;
  severity: ExpiryNotificationSeverity;
  stockQty: number;
  costAtRisk: number;
  retailAtRisk: number;
  recommendedAction: string;
  title: string;
  message: string;
  acknowledged: boolean;
  detectedAt: number;
}

export interface ExpiringSoonReportRow {
  productId: string;
  sku: string;
  productName: string;
  category: string;
  batchNumber: string;
  expiryDate: string;
  daysRemaining: number;
  severity: ExpiryNotificationSeverity;
  stockQty: number;
  costAtRisk: number;
  retailAtRisk: number;
  recommendedAction: string;
}

export interface DailyExpiringSoonReportSummary {
  totalFlaggedSkus: number;
  expiredCount: number;
  criticalCount: number;
  warningCount: number;
  upcomingCount: number;
  totalAtRiskUnits: number;
  totalCostAtRisk: number;
  totalRetailAtRisk: number;
}

export interface DailyExpiringSoonReport {
  id: string;
  reportDate: string;
  generatedAt: number;
  thresholdDays: number;
  branchId: string;
  branchLabel: string;
  summary: DailyExpiringSoonReportSummary;
  items: ExpiringSoonReportRow[];
}

// ============================================================================
// GLOBAL COMMERCIAL & STRIPE TERMINAL PACK TYPES
// ============================================================================

export type StripeTerminalDeviceType =
  | 'tap_to_pay_phone'
  | 'stripe_s700'
  | 'bbpos_wisepos_e'
  | 'stripe_m2';

export interface StripeTerminalPairedReader {
  id: string;
  label: string;
  deviceType: StripeTerminalDeviceType;
  status: 'connected' | 'disconnected';
  batteryLevel?: number;
}

export interface StripeTerminalBranchConfig {
  enabled: boolean;
  mode: 'sandbox_simulator' | 'live_backend';
  backendEndpointUrl?: string;
  stripeLocationId?: string;
  pairedReader?: StripeTerminalPairedReader;
}

export interface CardPaymentMeta {
  provider: 'stripe_terminal';
  paymentIntentId: string;
  cardBrand: string;
  last4: string;
  entryMethod: 'contactless_tap' | 'chip' | 'apple_pay' | 'google_pay';
  readerLabel: string;
  authCode: string;
}

export interface AgeVerificationAudit {
  minAge: number;
  verifiedBy: string;
  verifiedAt: string;
}

export interface ReturnLineItem {
  productId?: string;
  sku: string;
  productName: string;
  qtyReturned: number;
  unitPrice: number;
  lineRefundTotal: number;
  condition: 'sellable' | 'damaged_quarantine';
  serialNumbers?: string[];
}

export interface ReturnRecord {
  id: string;
  businessId: string;
  returnNo: string; // e.g. RET-2026-019
  originalReceiptId: string;
  originalReceiptNumber?: string;
  branchId: string;
  customerId?: string;
  customerName?: string;
  items: ReturnLineItem[];
  refundTotal: number;
  refundMethod: 'original_payment' | 'cash' | 'store_credit';
  stripeRefundId?: string;
  reason: string;
  processedBy: string;
  approvedByManager?: string;
  createdAt: string;
  currencyCode: string;
}

export type ManagerOverrideActionType =
  | 'discount_override'
  | 'credit_limit_override'
  | 'return_refund'
  | 'void_sale';

export interface ManagerOverrideLog {
  id: string;
  businessId: string;
  branchId: string;
  actionType: ManagerOverrideActionType;
  requestedBy: string;
  approvedBy: string;
  details: string;
  createdAt: string;
}

export interface PurchaseOrderLineItem {
  productId: string;
  sku: string;
  productName: string;
  unitMode: 'base' | 'bulk';
  unitLabel?: string;
  unitsPerBulk?: number;
  orderedQty: number;
  receivedQty: number;
  unitCostSupplier: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string; // e.g. PO-2026-012
  businessId: string;
  branchId: string;
  supplierId: string;
  supplierName: string;
  supplierCurrency: string;
  exchangeRateToLocal: number;
  expectedDate: string;
  status: 'draft' | 'sent' | 'partial' | 'received' | 'cancelled';
  items: PurchaseOrderLineItem[];
  notes?: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// B2B INVOICING, MILESTONES, WHT, STATEMENTS & GLOBAL E-INVOICING READINESS
// ---------------------------------------------------------------------------

export type B2BInvoiceKind = 'B2B' | 'B2G' | 'B2C';
export type B2BDocumentTypeCode = '380' | '381' | '383';
export type B2BTaxCategory = 'STANDARD' | 'ZERO_RATED' | 'EXEMPT';

export interface B2BInvoiceLineItem {
  id: string;
  productId?: string;
  sku?: string;
  description: string;
  hsnOrIsicCode?: string;
  qty: number;
  unitCode: string;
  unitPrice: number;
  discountAmount: number;
  taxCategory: B2BTaxCategory;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  serialNumbers?: string[];
  waybillRef?: string;
}

export interface B2BEInvoiceMeta {
  irn?: string;
  status: 'not_submitted' | 'payload_ready' | 'sandbox_validated';
  serviceId?: string;
  payloadHash?: string;
  qrPayload?: string;
}

export interface B2BInvoiceMilestone {
  id: string;
  label: string;
  percentage: number;
  amount: number;
  dueDate: string;
  status: 'pending' | 'due' | 'paid';
  paidAt?: string;
}

export interface B2BWhtApplied {
  enabled: boolean;
  ratePercent: number;
  whtAmount: number;
  whtCreditNoteRef?: string;
  certificateReceived: boolean;
}

export type B2BInvoiceStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'void';

export type B2BInvoiceActivityEvent =
  | 'created'
  | 'sent'
  | 'viewed_by_client'
  | 'reminder_sent'
  | 'payment_recorded'
  | 'wht_recorded'
  | 'credit_note_applied'
  | 'paid_in_full';

export interface B2BInvoiceActivityItem {
  timestamp: string;
  event: B2BInvoiceActivityEvent;
  note: string;
}

export interface B2BInvoicePaymentRecord {
  id: string;
  paidAt: string;
  amount: number;
  bankAccountId?: string;
  bankAccountLabel?: string;
  paymentChannel: string;
  reference?: string;
  milestoneId?: string;
  milestoneLabel?: string;
  whtDeductedAmount?: number;
  whtCertRef?: string;
}

export interface B2BInvoice {
  id: string;
  invoiceNumber: string;
  businessId: string;
  branchId: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerTaxId?: string;
  customerAddress?: string;
  currencyCode: string;
  issueDate: string;
  dueDate: string;
  purchaseOrderRef?: string;
  linkedQuoteId?: string;
  linkedWaybillIds?: string[];
  bankAccountId?: string;
  notes?: string;
  invoiceKind: B2BInvoiceKind;
  documentTypeCode: B2BDocumentTypeCode;
  lineItems: B2BInvoiceLineItem[];
  eInvoiceMeta: B2BEInvoiceMeta;
  milestones?: B2BInvoiceMilestone[];
  retentionPercent?: number;
  retentionHeldAmount?: number;
  retentionReleaseDate?: string;
  whtApplied?: B2BWhtApplied;
  stampDutyAmount?: number;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  netCashCollectible: number;
  amountPaid: number;
  balanceDue: number;
  status: B2BInvoiceStatus;
  payments?: B2BInvoicePaymentRecord[];
  activityLog: B2BInvoiceActivityItem[];
}

export interface CreditDebitNote {
  id: string;
  noteNumber: string;
  businessId: string;
  type: 'credit_note' | 'debit_note';
  originalInvoiceId: string;
  originalInvoiceNumber: string;
  originalIrn?: string;
  customerId: string;
  customerName: string;
  reason: string;
  amount: number;
  taxAmount: number;
  currencyCode: string;
  status: 'open' | 'applied_to_invoice' | 'refunded';
  appliedToInvoiceId?: string;
  appliedToInvoiceNumber?: string;
  createdAt: string;
}

export type RecurringInvoiceFrequency =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'annually';

export interface RecurringSchedule {
  id: string;
  businessId: string;
  branchId: string;
  title: string;
  customerId: string;
  customerName: string;
  frequency: RecurringInvoiceFrequency;
  nextRunDate: string;
  autoSendReminder: boolean;
  lineItems: B2BInvoiceLineItem[];
  currencyCode: string;
  status: 'active' | 'paused';
  invoicesGeneratedCount: number;
  createdAt?: string;
}

export interface SignedWaybillRecord {
  id: string;
  waybillNumber: string;
  businessId: string;
  branchId: string;
  customerId: string;
  customerName: string;
  deliveredAt: string;
  signedBy: string;
  vehicleOrDriver?: string;
  billedInvoiceId?: string;
  billedInvoiceNumber?: string;
  items: Array<{
    productId?: string;
    sku?: string;
    description: string;
    qty: number;
    unitCode: string;
    unitPrice: number;
    taxCategory?: B2BTaxCategory;
    hsnOrIsicCode?: string;
    serialNumbers?: string[];
  }>;
}

export interface CustomerStatementLine {
  id: string;
  date: string;
  type: 'invoice' | 'payment' | 'wht_deduction' | 'credit_note' | 'debit_note';
  reference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface CustomerStatementSummary {
  customerId: string;
  startDate: string;
  endDate: string;
  currencyCode: string;
  openingBalance: number;
  totalInvoiced: number;
  totalPaid: number;
  totalWhtCredits: number;
  totalCreditNotes: number;
  closingBalanceDue: number;
  aging: {
    current: number;
    days1to30: number;
    days31to60: number;
    days60Plus: number;
  };
  lines: CustomerStatementLine[];
}

export type PayCadence = 'monthly' | 'bi_weekly';

export interface PayrollLineAdjustmentItem {
  id: string;
  label: string;
  amount: number;
}

export interface StaffCompensationProfile {
  staffId: string;
  businessId: string;
  branchId: string;
  jobTitle: string;
  payCadence: PayCadence;
  basePay: number;
  allowanceItems: PayrollLineAdjustmentItem[];
  fixedAllowance: number;
  defaultTaxOrDeduction: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  updatedAt: number;
}

export interface StaffAdvanceOrDeduction {
  id: string;
  businessId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  kind: 'advance' | 'deduction';
  label: string;
  amount: number;
  recordedDate: string; // YYYY-MM-DD
  status: 'pending' | 'applied';
  appliedPayrollRunId?: string;
  createdBy: string;
  createdAt: number;
}

export type PayrollRunStatus = 'draft' | 'approved' | 'paid';

export interface PayrollRunItem {
  staffId: string;
  staffName: string;
  role: StaffRole;
  jobTitle: string;
  branchId: string;
  payCadence: PayCadence;
  basePay: number;
  allowanceItems: PayrollLineAdjustmentItem[];
  allowanceAmount: number;
  deductionItems: PayrollLineAdjustmentItem[];
  deductionAmount: number;
  appliedAdvanceIds: string[];
  netPay: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  bankDetailsSummary: string;
  notes?: string;
}

export interface PayrollRun {
  id: string;
  businessId: string;
  branchId: string; // 'all' or specific branch ID
  payPeriodLabel: string;
  payPeriodStart: string; // YYYY-MM-DD
  payPeriodEnd: string; // YYYY-MM-DD
  status: PayrollRunStatus;
  items: PayrollRunItem[];
  totalBasePay: number;
  totalAllowances: number;
  totalDeductions: number;
  totalNetPay: number;
  accountPaidFrom?: string;
  paymentReference?: string;
  paidAt?: number;
  approvedBy?: string;
  approvedAt?: number;
  syncedExpenseId?: string;
  createdAt: number;
}


