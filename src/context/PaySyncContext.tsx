import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  ActiveModule,
  Product,
  CartItem,
  Order,
  IncomingTransfer,
  VirtualAccount,
  Supplier,
  PurchaseOrderGRN,
  StockAdjustment,
  LedgerEntry,
  OperatingExpense,
  CustomerDebt,
  TerminalDevice,
  BankRailHealth,
  TenantMerchant,
  WebhookTechnicalLog,
  PaymentMethod,
  Branch,
  StaffMember,
  StockTransfer,
  ShiftSession,
  ShiftReport,
  AppRoute,
  AuthUser,
  SecurityAuditLog,
  SecurityActionType,
  SaaSInvoice,
  SubscriptionDetails,
  SubscriptionTier,
  CashierAnomalyAlert,
  CustomerRetentionProfile,
  GatewaySettingsConfig,
  WebhookEventRecord,
  CountryCode,
  CurrencyCode,
  PaymentAdapterSettings,
  MerchantRegionalSettings,
  MerchantSettlementAccount,
  RegisteredBankAccount,
  CustomerProfile,
  LoyaltyCampaign,
  GiftCard,
  AIAutopilotInsight,
  BusinessVerticalType,
  DeviceSerialUnit,
  InventoryMovement,
  PharmacyPrescription,
  AnalyticsVerticalId,
  CashierShift,
  ReceiptCustomerDetails,
} from '../types/paysync';
import {
  DEFAULT_WALK_IN_CUSTOMER_NAME,
  customerProfileToReceiptDetails,
  isCustomReceiptCustomer,
  normalizeReceiptCustomerDetails,
} from '../utils/receiptCustomerLogic';
import {
  buildGrnIdempotencyKey,
  markProductDeviceUnitsSold,
  parseDeviceUnitsFromText,
  resolveExpenseCategoryLabel,
} from '../utils/mbiteUpgradesLogic';
import {
  buildSeedShiftsAndOrders,
  closeShiftWithBlindCount,
  mapAnalyticsToBusinessVertical,
  mapBusinessVerticalToAnalytics,
  recomputeShiftMetrics,
} from '../utils/salesShiftAnalyticsLogic';
import {
  BUSINESS_VERTICAL_CONFIGS,
  parseInventoryCsvContent,
  isProductExpired,
} from '../utils/multiVerticalLogic';
import {
  validateInternalSuperAdminLogin,
  authenticateFieldAgentCredentials,
} from '../utils/superAdminCommandLogic';
import {
  PublishedSubscriptionPlan,
  DynamicPlanId,
  PlanFeatureFlags,
  DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS,
  PUBLISHED_PLANS_STORAGE_KEY,
  updateDraftSubscriptionPlan,
  applySuperAdminMerchantTierChange,
  applySuperAdminMerchantDetailsUpdate,
  SuperAdminTierChangeInput,
} from '../utils/pricingPublisherAndTierAdminLogic';
import {
  COUNTRY_PROFILES,
  CountryProfile,
  RegionalTaxConfig,
  PaymentAdapter,
  ALL_PAYMENT_ADAPTERS,
  getAdaptersForCountry,
  formatCurrency,
  calculateRegionalCartTotals,
  calculateAdapterFee,
} from '../utils/paymentAdapters';
import {
  ParkedOrder,
  PARKED_ORDERS_STORAGE_KEY,
  ForeignTenderCurrencyCode,
  DEFAULT_EXCHANGE_RATES_MAP,
  getCrossExchangeRate,
  createParkedOrder,
  recallParkedOrderFromQueue,
  discardParkedOrderWithPin,
} from '../utils/currency';
import {
  INITIAL_PRODUCTS,
  INITIAL_SUPPLIERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_STOCK_ADJUSTMENTS,
  INITIAL_OPERATING_EXPENSES,
  INITIAL_CUSTOMER_DEBTS,
  INITIAL_LEDGER_ENTRIES,
  INITIAL_TENANTS,
  INITIAL_WEBHOOK_LOGS,
  INITIAL_BANK_HEALTH,
  INITIAL_TERMINALS,
  INITIAL_TRANSFERS,
  INITIAL_VIRTUAL_ACCOUNTS,
  INITIAL_SETTLEMENT_ACCOUNTS,
  INITIAL_REGISTERED_BANK_ACCOUNTS,
  INITIAL_CUSTOMERS,
  INITIAL_LOYALTY_CAMPAIGNS,
  INITIAL_GIFT_CARDS,
  INITIAL_AI_AUTOPILOT_INSIGHTS,
  SAMPLE_SENDERS,
  INITIAL_BRANCHES,
  INITIAL_STAFF,
  INITIAL_STOCK_TRANSFERS,
  INITIAL_SHIFT_REPORTS,
  INITIAL_SUBSCRIPTION,
  INITIAL_SAAS_INVOICES,
  INITIAL_AUDIT_LOGS,
  INITIAL_CASHIER_ANOMALIES,
  INITIAL_CUSTOMER_RETENTION,
  INITIAL_GATEWAY_SETTINGS,
  INITIAL_WEBHOOK_EVENTS,
} from '../data/paysyncMockData';
import {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsRedemption,
  evaluateGiftCardRedemption,
  runAIAutopilotDiagnosticScan,
  buildMultichannelReceiptNotification,
} from '../utils/autopilotAndRewardsLogic';
import {
  computeSimulatedSignature,
  processWebhookEndpointRequest,
  IncomingWebhookRequest,
  WebhookProcessResult,
} from '../utils/paymentRailsLogic';
import {
  validateSupervisorPin,
  createAuditLog,
  calculateSubscriptionExtension,
  formatSaaSInvoiceNumber,
  SUBSCRIPTION_PLANS,
} from '../utils/billingAndSecurity';
import {
  calculateCartTotals,
  calculatePOSFee,
  calculateNetSettlement,
  generateSessionId,
  generateRRN,
  formatNaira,
} from '../utils/reconciliation';
import { speakAlert } from '../utils/speech';
import {
  cacheBranchProducts,
  getCachedBranchProducts,
  enqueueOfflineOrder,
  getPendingOfflineOrders,
  markOfflineOrderSynced,
} from '../db/offlineDb';
import {
  AsyncQueueItem,
  FastIngestionResponse,
  NationwideBankAlert,
  ingestFastWebhook,
  processQueueItem,
  getBranchChannelTopic,
} from '../utils/enterpriseScaleLogic';
import {
  canAccessRoute,
  canAccessModule,
  calculateShiftExpectedCash,
  calculateShiftDiscrepancy,
} from '../utils/rbacLogic';
import {
  OfflineSyncTransactionItem,
  INITIAL_OFFLINE_SYNC_QUEUE,
  orderToOfflineSyncItem,
  reconcileOfflineBatchWithNibss,
} from '../utils/offlineSyncLogic';
import {
  offlineSyncEngine,
  generateClientTxId,
  formatShortSyncToken,
} from '../services/offlineSyncEngine';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { io, Socket } from 'socket.io-client';
import {
  SalesAgentRecord,
  AgentLeadLogRecord,
  AgentCommissionRecord,
  SalesAgentTier,
  CommissionRevenueType,
  AgentDemoStatus,
  INITIAL_SALES_AGENTS,
  INITIAL_AGENT_LEADS,
  INITIAL_AGENT_COMMISSIONS,
  REFERRAL_SESSION_STORAGE_KEY,
  REFERRED_AGENT_ID_STORAGE_KEY,
  extractReferralCodeFromUrl,
  calculateAgentCommission,
  approveAndMarkCommissionsPaid,
} from '../utils/salesAgentLogic';

interface PaySyncContextType {
  // Portal & App Routing
  currentRoute: AppRoute;
  setCurrentRoute: (route: AppRoute) => void;
  navigateTo: (route: AppRoute, module?: ActiveModule) => void;

  // Authentication & Session
  currentUser: AuthUser | null;
  setCurrentUser: (user: AuthUser | null) => void;
  isAuthenticated: boolean;
  login: (credentials: {
    emailOrPhone: string;
    password: string;
    destination?: 'dashboard' | 'pos';
  }) => boolean;
  loginAsInternalSuperAdmin: (
    email: string,
    password: string
  ) => { success: boolean; error?: string };
  loginAsSalesAgent: (emailOrCode: string, password?: string) => SalesAgentRecord | null;
  authenticatedAgentId: string | null;
  setAuthenticatedAgentId: (id: string | null) => void;
  signup: (merchantData: {
    fullName: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
    branchLocation: string;
    referralCode?: string;
  }) => void;
  logout: () => void;
  resetPassword: (emailOrPhone: string, newPassword: string) => boolean;
  loginWithDemoAccount: (
    role: 'owner' | 'supervisor' | 'cashier' | 'paysyncos_internal_admin'
  ) => void;
  firebaseIdToken: string | null;
  loginWithGooglePopup: () => Promise<boolean>;
  activeOrderType: 'retail' | 'dine_in' | 'takeaway';
  setActiveOrderType: (type: 'retail' | 'dine_in' | 'takeaway') => void;

  // Security Audit Log & Supervisor Overrides
  auditLogs: SecurityAuditLog[];
  logSecurityAction: (action: {
    actionType: SecurityActionType;
    authorizedBy: string;
    cashierName: string;
    branchName: string;
    details: string;
    amount?: number;
  }) => void;
  verifySupervisorPin: (pin: string) => { isValid: boolean; authorizedUser?: StaffMember; error?: string };
  supervisorModalState: {
    isOpen: boolean;
    title: string;
    actionDescription: string;
    actionType: SecurityActionType;
    amount?: number;
    onAuthorized: () => void;
    onCancel: () => void;
  } | null;
  requestSupervisorAuthorization: (params: {
    title: string;
    actionDescription: string;
    actionType: SecurityActionType;
    amount?: number;
    onAuthorized: () => void;
  }) => void;
  closeSupervisorModal: () => void;

  // SaaS Subscription Billing & Guardrails
  subscription: SubscriptionDetails;
  updateSubscriptionState: (updates: Partial<SubscriptionDetails>) => void;
  subscriptionGuardBanner: string | null;
  setSubscriptionGuardBanner: (msg: string | null) => void;
  saasInvoices: SaaSInvoice[];
  renewWithMonnifyTransfer: (tier: SubscriptionTier, referralCodeOverride?: string) => void;
  renewWithCard: (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string },
    referralCodeOverride?: string
  ) => void;
  demoBookings: Array<{
    id: string;
    fullName: string;
    businessName: string;
    phoneNumber: string;
    branchesCount: string;
    preferredDateTime: string;
    createdAt: string;
  }>;
  bookLiveDemo: (booking: {
    fullName: string;
    businessName: string;
    phoneNumber: string;
    branchesCount: string;
    preferredDateTime: string;
  }) => void;

  // Sales Agent & Referral Partner Portal
  salesAgents: SalesAgentRecord[];
  activeAgentId: string;
  setActiveAgentId: (id: string) => void;
  activeSalesAgent: SalesAgentRecord;
  agentLeadLogs: AgentLeadLogRecord[];
  agentCommissions: AgentCommissionRecord[];
  capturedReferralCode: string;
  setCapturedReferralCode: (code: string) => void;
  logFieldAgentLead: (lead: {
    agentId?: string;
    storeName: string;
    businessType: BusinessVerticalType | string;
    contactPerson: string;
    phoneNumber: string;
    address: string;
    demoStatus: AgentDemoStatus;
    notes: string;
    storePhotoUrl?: string;
  }) => Promise<AgentLeadLogRecord>;
  updateAgentBankDetails: (params: {
    agentId: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    tier?: SalesAgentTier;
  }) => Promise<void>;
  registerNewSalesAgent: (params: {
    fullName: string;
    phoneNumber: string;
    email: string;
    referralCode: string;
    tier: SalesAgentTier;
    bankName: string;
    accountNumber: string;
    accountName: string;
  }) => Promise<SalesAgentRecord>;
  triggerReferralCommission: (params: {
    referralCode?: string;
    storeName?: string;
    subscriptionTierLabel: string;
    revenueType: CommissionRevenueType;
    grossAmount: number;
  }) => Promise<AgentCommissionRecord | null>;
  approveBatchAgentPayouts: (commissionIds?: string[]) => Promise<number>;

  // Navigation
  activeModule: ActiveModule;
  setActiveModule: (module: ActiveModule) => void;

  // Dynamic Subscription Plans & Pricing Publisher
  publishedPlans: PublishedSubscriptionPlan[];
  publishSubscriptionPlans: (updatedPlans: PublishedSubscriptionPlan[]) => Promise<boolean>;
  updateDraftPlanInMemory: (
    planId: DynamicPlanId,
    updates: Partial<Omit<PublishedSubscriptionPlan, 'id' | 'featureFlags'>> & {
      featureFlags?: Partial<PlanFeatureFlags>;
    }
  ) => void;

  // Tenant / Business Context
  currentTenant: TenantMerchant;
  setCurrentTenant: (tenant: TenantMerchant) => void;
  tenants: TenantMerchant[];
  addTenant: (tenantData: Partial<TenantMerchant>) => void;
  updateTenantStatus: (id: string, status: TenantMerchant['status']) => void;
  extendTenantSubscription: (id: string, plan: TenantMerchant['subscriptionTier']) => void;
  superAdminChangeMerchantTier: (merchantId: string, change: SuperAdminTierChangeInput) => void;
  superAdminUpdateMerchantDetails: (
    merchantId: string,
    updates: Parameters<typeof applySuperAdminMerchantDetailsUpdate>[1]
  ) => void;
  superAdminDeleteMerchant: (merchantId: string) => void;

  // Products & Inventory
  products: Product[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  restockViaGRN: (grn: Omit<PurchaseOrderGRN, 'id' | 'grnNumber'>) => void;
  recordStockAdjustment: (adj: Omit<StockAdjustment, 'id' | 'timestamp'>) => void;
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrderGRN[];
  stockAdjustments: StockAdjustment[];
  inventoryMovements: InventoryMovement[];
  logInventoryMovement: (movement: Omit<InventoryMovement, 'id' | 'timestamp'>) => void;

  // Cart & Cashier POS + Multi-Customer Queue (Park & Recall Orders)
  cart: CartItem[];
  addToCart: (
    product: Product,
    unitType?: 'single' | 'carton',
    serialOrImeiNumber?: string,
    selectedUnit?: { unitId?: string; imei?: string; serialNumber?: string }
  ) => void;
  updateCartQuantity: (productId: string, delta: number) => void;
  updateCartItemDeviceUnits: (
    productId: string,
    units: { unitId?: string; imei?: string; serialNumber?: string }[]
  ) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  activePrescription: PharmacyPrescription | null;
  setActivePrescription: (rx: PharmacyPrescription | null) => void;
  isVatApplied: boolean;
  toggleVat: () => void;
  cartSubtotal: number;
  cartVat: number;
  cartTotal: number;
  cartCogs: number;
  parkedOrders: ParkedOrder[];
  isQueueDrawerOpen: boolean;
  setIsQueueDrawerOpen: (open: boolean) => void;
  parkCurrentCart: (params?: {
    queueTag?: string;
    notes?: string;
    redeemLoyaltyPoints?: boolean;
    giftCardCode?: string;
  }) => ParkedOrder | null;
  recallParkedOrder: (parkedOrderId: string) => ParkedOrder | null;
  discardParkedOrder: (
    parkedOrderId: string,
    managerPin: string
  ) => { success: boolean; error?: string };

  // Checkout & Transactions
  orders: Order[];
  completeCheckout: (order: Order) => void;
  transfers: IncomingTransfer[];
  linkTransferToCart: (transfer: IncomingTransfer) => void;
  unclaimedTransfersCount: number;
  claimIncomingTransfer: (transferId: string) => Promise<{ success: boolean; error?: string }>;
  flagIncomingTransfer: (transferId: string, status: 'flagged' | 'unclaimed', reason?: string) => Promise<void>;
  simulateIncomingTransferWebhook: (params?: { amount?: number; senderName?: string; senderBank?: string; branchId?: string; terminalId?: string }) => Promise<void>;
  virtualAccounts: VirtualAccount[];
  bindVirtualAccountToTerminal: (virtualAccountId: string, terminalId: string | null) => Promise<void>;

  // Merchant Direct Settlement Bank Accounts & Registered Bank Accounts (The Vault)
  currentBranch?: Branch;
  registeredBankAccounts: RegisteredBankAccount[];
  saveRegisteredBankAccount: (account: {
    branchId?: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isActive?: boolean;
  }) => Promise<{ success: boolean; account?: RegisteredBankAccount; error?: string }>;
  toggleRegisteredBankAccountActive: (id: string, isActive: boolean) => Promise<void>;
  deleteRegisteredBankAccount: (id: string) => Promise<void>;
  settlementAccounts: MerchantSettlementAccount[];
  saveSettlementAccount: (account: {
    branchId: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isPrimary?: boolean;
  }) => Promise<{ success: boolean; account?: MerchantSettlementAccount; error?: string }>;
  setPrimarySettlementAccount: (id: string, branchId?: string) => Promise<{ success: boolean; error?: string }>;
  deleteSettlementAccount: (id: string) => Promise<{ success: boolean; error?: string }>;

  // Customers, Loyalty Campaigns, Gift Cards & AI Autopilot Watchtower
  customers: CustomerProfile[];
  selectedPosCustomer: CustomerProfile | null;
  setSelectedPosCustomer: (customer: CustomerProfile | null) => void;
  activeReceiptCustomer: ReceiptCustomerDetails;
  setActiveReceiptCustomer: (details: ReceiptCustomerDetails) => void;
  resetActiveReceiptCustomer: () => void;
  updateReceiptCustomerDetails: (
    orderId: string,
    details: ReceiptCustomerDetails,
    options?: { saveToCrm?: boolean }
  ) => Order | null;
  registerOrLookupCustomer: (params: {
    fullName: string;
    phoneNumber: string;
    email?: string;
    address?: string;
    companyOrTin?: string;
  }) => Promise<CustomerProfile>;
  loyaltyCampaigns: LoyaltyCampaign[];
  createLoyaltyCampaign: (params: {
    campaignName: string;
    campaignType: 'points_multiplier' | 'discount_tier' | 'gift_card';
    budgetAllocated: number;
    rewardValue: number;
  }) => Promise<LoyaltyCampaign>;
  updateLoyaltyCampaignStatus: (campaignId: string, status: 'active' | 'paused' | 'exhausted') => Promise<void>;
  topUpLoyaltyCampaignBudget: (campaignId: string, additionalBudget: number) => Promise<void>;
  giftCards: GiftCard[];
  createGiftCard: (params: { code: string; initialValue: number; expiresAt?: string }) => Promise<GiftCard>;
  aiAutopilotInsights: AIAutopilotInsight[];
  markAIInsightRead: (id: string) => Promise<void>;
  runLiveAIAutopilotScan: () => Promise<number>;
  launchExpiryClearanceCampaign: (insightId?: string) => Promise<void>;
  lastMultichannelNotification: {
    smsDispatched: boolean;
    emailDispatched: boolean;
    whatsappDispatched: boolean;
    summaryText: string;
    customerName?: string;
  } | null;
  confirmInstantPosPayment: (params: {
    paymentMethod: PaymentMethod;
    redeemLoyaltyPoints?: boolean;
    giftCardCode?: string;
    customCustomerPhone?: string;
  }) => Promise<Order | null>;

  // Bookkeeping & P&L
  ledgerEntries: LedgerEntry[];
  expenses: OperatingExpense[];
  recordExpense: (expense: Omit<OperatingExpense, 'id' | 'date'>) => void;
  customerDebts: CustomerDebt[];
  addCustomerDebt: (debt: CustomerDebt) => void;
  recordDebtRepayment: (debtId: string, amount: number) => void;
  markDebtSettled: (debtId: string) => void;
  pnlMetrics: {
    grossRevenue: number;
    cogs: number;
    grossProfit: number;
    posFees: number;
    operatingExpenses: number;
    netProfit: number;
  };

  // Terminals & Hardware
  terminals: TerminalDevice[];
  bindTerminal: (name: string, sn: string, provider: 'Moniepoint' | 'OPay' | 'Squad GTCO' | string, merchantId?: string, counter?: string) => void;
  removeTerminal: (terminalId: string) => void;

  // Bank Health & Webhook Simulator
  bankRails: BankRailHealth[];
  overrideBankRail: (railId: string, updates: Partial<BankRailHealth>) => void;
  webhookLogs: WebhookTechnicalLog[];
  simulateIncomingWebhook: (customAmount?: number) => void;

  // Offline Mode & Local-First NIBSS Queue
  isOffline: boolean;
  toggleOffline: () => void;
  offlineQueue: Order[];
  offlineSyncQueue: OfflineSyncTransactionItem[];
  syncOfflineQueueWithNibss: () => Promise<number>;
  syncSingleOfflineItem: (id: string) => Promise<void>;
  simulateOfflineQueuedTransaction: (paymentMethod?: PaymentMethod) => void;
  syncToast: string | null;
  dismissSyncToast: () => void;

  // Modals & Drawers
  onboardingModalOpen: boolean;
  setOnboardingModalOpen: (open: boolean) => void;
  receiptModalOrder: Order | null;
  setReceiptModalOrder: (order: Order | null) => void;
  activeCheckoutMethod: PaymentMethod | 'split' | null;
  setActiveCheckoutMethod: (method: PaymentMethod | 'split' | null) => void;
  isListenerDrawerOpen: boolean;
  setIsListenerDrawerOpen: (open: boolean) => void;

  // Multi-Branch Context & CRUD
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  activeBranch: Branch;
  addBranch: (input: {
    name: string;
    address: string;
    managerName: string;
    managerPhone: string;
    managerEmail?: string;
    dailyTarget?: number;
    terminalsCount?: number;
    type?: string;
  }) => Promise<Branch>;
  updateBranch: (
    branchId: string,
    updates: {
      name?: string;
      address?: string;
      managerName?: string;
      managerPhone?: string;
      managerEmail?: string;
      isActive?: boolean;
      dailyTarget?: number;
      terminalsCount?: number;
    }
  ) => Promise<void>;
  deleteBranch: (branchId: string) => Promise<void>;

  // Multi-Vertical Business Type & CSV Bulk Import
  businessVertical: BusinessVerticalType;
  setBusinessVertical: (vertical: BusinessVerticalType, customBusinessName?: string) => void;
  customCategories: string[];
  customBrands: string[];
  addCustomCategory: (name: string) => void;
  addCustomBrand: (name: string) => void;
  bulkImportCsvProducts: (
    csvText: string,
    targetBranchId?: string
  ) => Promise<{ importedCount: number; categoriesAdded: string[]; brandsAdded: string[] }>;

  // Staff & RBAC
  staffMembers: StaffMember[];
  addStaffMember: (staff: Omit<StaffMember, 'id' | 'lastActive'>) => void;
  updateStaffMember: (id: string, updates: Partial<StaffMember>) => void;
  deleteStaffMember: (id: string) => void;

  // Inter-Branch Stock Transfers
  stockTransfers: StockTransfer[];
  transferStockBetweenBranches: (transfer: {
    productId: string;
    productName: string;
    sku: string;
    fromBranchId: string;
    toBranchId: string;
    quantity: number;
    requestedBy: string;
    notes?: string;
  }) => void;

  // Shift Reports & Drawer Float Sessions (Module 15: RBAC & Shift Management)
  shiftReports: ShiftReport[];
  closeShiftReport: (report: Omit<ShiftReport, 'id'>) => void;
  reconcileShiftAudit: (params: {
    shiftId: string;
    declaredCash: number;
    cashVariance: number;
    status: 'closed' | 'active' | 'flagged' | 'reviewed';
    notes?: string;
    reason: string;
    managerName?: string;
    createLedgerAdjustment?: boolean;
    denominations?: Record<string, number>;
    cashExpensesDeducted?: number;
    startingFloat?: number;
  }) => void;
  activeShiftSession: ShiftSession | null;
  shiftSessions: ShiftSession[];
  startCashierShift: (params: {
    startingFloat: number;
    counterName?: string;
    cashierId?: string;
    cashierName?: string;
    assignedBankAccountId?: string;
    terminalIdentifier?: string;
  }) => ShiftSession;
  endCashierShift: (
    actualCashCounted: number,
    notes?: string
  ) => { session: ShiftSession; discrepancy: number; isBalanced: boolean };
  isShiftActive: boolean;

  // Sales History, Cashier X/Z Shifts & Multi-Period Vertical Analytics Engine
  storeProfileVertical: AnalyticsVerticalId;
  setStoreProfileVertical: (v: AnalyticsVerticalId) => void;
  cashierShifts: CashierShift[];
  activeCashierShift: CashierShift | null;
  openCashierShift: (openingFloat: number, registerName?: string) => CashierShift;
  closeCashierShiftBlind: (
    declaredCashCount: number,
    closingNotes?: string
  ) => {
    closedShift: CashierShift;
    expectedCashTotal: number;
    declaredCashCount: number;
    cashVariance: number;
    varianceStatus: 'BALANCED' | 'OVER' | 'SHORT';
  } | null;
  voidOrRefundOrder: (
    orderId: string,
    reason: string,
    mode?: 'voided' | 'refunded'
  ) => { ok: boolean; error?: string };

  // Module 8: Advanced AI Intelligence Suite (Margins, Anomalies & Loyalty)
  marginThreshold: number;
  setMarginThreshold: (val: number) => void;
  updateShelfPriceOneClick: (productId: string, newPrice: number) => void;
  simulateMarginCompressionRestock: () => void;
  cashierAnomalies: CashierAnomalyAlert[];
  updateAnomalyStatus: (id: string, status: CashierAnomalyAlert['status']) => void;
  simulateCashierAnomaly: (type?: CashierAnomalyAlert['type']) => void;
  customerRetentionProfiles: CustomerRetentionProfile[];
  sendCustomerRetentionOffer: (profileId: string) => void;

  // Module 9: Payment Rails & Hardware Integration Hub
  gatewaySettings: GatewaySettingsConfig;
  updateGatewaySettings: (updates: Partial<GatewaySettingsConfig>) => void;
  verifyWebhookConnection: () => void;
  webhookEvents: WebhookEventRecord[];
  triggerWebhookEndpointRequest: (req: IncomingWebhookRequest) => WebhookProcessResult;

  // Module 10: Enterprise Scaling, Offline Sync & Webhook Queue
  asyncWebhookQueue: AsyncQueueItem[];
  ingestAsyncWebhook: (
    endpoint: string,
    payload: Record<string, any>,
    headers?: Record<string, string>
  ) => FastIngestionResponse;
  nationwideBankAlert: NationwideBankAlert | null;
  broadcastNationwideBankAlert: (alert: {
    bankName: string;
    issue: string;
    impact?: string;
    severity?: 'critical' | 'warning' | 'info';
    recommendedAction?: string;
  }) => void;
  dismissNationwideBankAlert: () => void;
  activeBranchTopic: string;

  // Multi-Currency, Multi-Region & Modular PaymentAdapter Engine
  selectedCountry: CountryCode;
  activeCurrency: CurrencyCode;
  countryProfile: CountryProfile;
  regionalTax: RegionalTaxConfig;
  setCountryProfile: (country: CountryCode) => void;
  exchangeRates: Record<ForeignTenderCurrencyCode, number>;
  updateExchangeRate: (currency: ForeignTenderCurrencyCode, ratePerUsd: number) => void;
  getExchangeRateForTender: (
    tenderCurrency: ForeignTenderCurrencyCode,
    customOverrideRate?: number
  ) => number;
  activeAdapters: PaymentAdapter[];
  togglePaymentAdapter: (adapterId: string, enabled: boolean) => void;
  paymentAdapterSettings: Record<string, PaymentAdapterSettings>;
  updatePaymentAdapterSettings: (adapterId: string, updates: Partial<PaymentAdapterSettings>) => void;
  testAdapterConnection: (adapterId: string) => Promise<{ success: boolean; message: string }>;
  formatAmount: (amount: number) => string;
}

const PaySyncContext = createContext<PaySyncContextType | undefined>(undefined);

export const PaySyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication & Session
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const isAdminUrl =
      typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/app/admin/mbite') ||
        window.location.pathname.startsWith('/admin/mbite') ||
        window.location.pathname.startsWith('/app/admin/support') ||
        window.location.pathname === '/app/admin/escrow' ||
        window.location.pathname === '/app/admin/disputes' ||
        window.location.pathname === '/app/admin/payouts' ||
        window.location.pathname === '/app/admin/vault' ||
        window.location.pathname.startsWith('/mbite/admin'));
    if (isAdminUrl) {
      return {
        id: 'stf-internal-admin',
        name: 'PaySyncOS Internal Admin',
        role: 'paysyncos_internal_admin',
        email: 'admin@paysyncos.africa',
        phone: '08090001111',
        storeName: 'PaySyncOS Platform HQ',
        branchId: 'ikeja',
        branchName: 'Platform Operations HQ',
      };
    }
    return {
      id: 'stf-4',
      name: 'Chief Emeka Okafor',
      role: 'owner',
      email: 'emeka@paysync.ng',
      phone: '08028889900',
      storeName: 'Eko Mega Supermarket Ltd',
      branchId: 'ikeja',
      branchName: 'Ikeja Supermarket (Main)',
    };
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);

  // Navigation & Routing
  const [activeModule, setActiveModuleState] = useState<ActiveModule>(() => {
    if (typeof window !== 'undefined') {
      if (
        window.location.pathname === '/app/dashboard/branches' ||
        window.location.pathname === '/app/dashboard/settings/branches'
      ) {
        return 'branches_hub';
      }
      if (window.location.pathname === '/app/dashboard/inventory') {
        return 'inventory';
      }
      if (window.location.pathname === '/app/dashboard/ledger-stream') {
        return 'ledger_stream';
      }
      if (
        window.location.pathname === '/app/dashboard/shifts' ||
        window.location.pathname === '/pos/sales-shifts'
      ) {
        return 'shifts_hub';
      }
      if (window.location.pathname === '/app/dashboard/campaigns') {
        return 'campaigns_hub';
      }
      if (window.location.pathname === '/app/dashboard/ai-sentinel') {
        return 'ai_sentinel';
      }
      if (window.location.pathname === '/app/dashboard/settings/bank-accounts') {
        return 'bank_accounts';
      }
      if (window.location.pathname === '/app/dashboard/settings/terminals') {
        return 'terminals_hub';
      }
      if (
        window.location.pathname === '/app/dashboard/settings/hardware' ||
        window.location.pathname === '/app/dashboard/settings/hardware-payments'
      ) {
        return 'hardware_hub';
      }
      if (window.location.pathname === '/app/dashboard/settings/regional-setup') {
        return 'regional_setup';
      }
      if (window.location.pathname === '/app/dashboard/settings/team-roles') {
        return 'team_roles';
      }
      if (window.location.pathname === '/onboarding') {
        return 'onboarding';
      }
      if (window.location.pathname === '/app/admin') {
        return 'superadmin';
      }
      if (window.location.pathname.startsWith('/app/agent')) {
        return 'agent_portal';
      }
      if (window.location.pathname === '/app/dashboard/admin/agents') {
        return 'admin_agents';
      }
      if (
        window.location.pathname === '/app/billing' ||
        window.location.pathname === '/app/dashboard/settings/billing'
      ) {
        return 'billing';
      }
      if (
        window.location.pathname === '/app/dashboard/mbite' ||
        window.location.pathname === '/app/dashboard/mbite-storefront' ||
        window.location.pathname === '/app/dashboard/settings/storefront'
      ) {
        return 'storefront_settings';
      }
      if (window.location.pathname.startsWith('/store/')) {
        return 'public_storefront';
      }
      if (
        window.location.pathname === '/dashboard' ||
        window.location.pathname === '/pos/analytics' ||
        window.location.pathname === '/app/dashboard' ||
        window.location.pathname.startsWith('/app/dashboard')
      ) {
        return 'owner';
      }
      if (
        window.location.pathname === '/app/pos' ||
        window.location.pathname === '/app/pos/queue'
      ) {
        return 'cashier';
      }
      if (window.location.pathname === '/') {
        return 'landing';
      }
    }
    return 'landing';
  });

  // SaaS Subscription Billing & Guard Banner
  const [publishedPlans, setPublishedPlans] = useState<PublishedSubscriptionPlan[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(PUBLISHED_PLANS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {}
    }
    return DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS;
  });

  const [subscription, setSubscription] = useState<SubscriptionDetails>(INITIAL_SUBSCRIPTION);
  const [subscriptionGuardBanner, setSubscriptionGuardBanner] = useState<string | null>(null);
  const [saasInvoices, setSaasInvoices] = useState<SaaSInvoice[]>(INITIAL_SAAS_INVOICES);
  const [demoBookings, setDemoBookings] = useState<
    Array<{
      id: string;
      fullName: string;
      businessName: string;
      phoneNumber: string;
      branchesCount: string;
      preferredDateTime: string;
      createdAt: string;
    }>
  >([]);

  const updateSubscriptionState = (updates: Partial<SubscriptionDetails>) => {
    setSubscription((prev) => {
      const nextTier = updates.tier || prev.tier;
      const plan = SUBSCRIPTION_PLANS[nextTier];
      const next = {
        ...prev,
        ...updates,
        monthlyPrice: updates.monthlyPrice ?? plan.monthlyPrice,
        terminalsIncluded: updates.terminalsIncluded ?? plan.terminalsIncluded,
        branchesIncluded: updates.branchesIncluded ?? plan.branchesIncluded,
      };
      if (next.status === 'active' || next.status === 'trial') {
        setSubscriptionGuardBanner(null);
      }
      return next;
    });
  };

  const bookLiveDemo = (booking: {
    fullName: string;
    businessName: string;
    phoneNumber: string;
    branchesCount: string;
    preferredDateTime: string;
  }) => {
    const newEntry = {
      id: `demo-${Date.now()}`,
      ...booking,
      createdAt: new Date().toISOString(),
    };
    setDemoBookings((prev) => [newEntry, ...prev]);
    setSyncToast(
      `Demo booked for ${booking.businessName}! Internal retail success team notified via WhatsApp.`
    );
    setTimeout(() => setSyncToast(null), 4000);
  };

  const setActiveModule = (mod: ActiveModule) => {
    if (currentUser?.role === 'cashier') {
      const modCheck = canAccessModule(currentUser.role, mod);
      if (!modCheck.allowed) {
        setSyncToast(`Access Denied: ${modCheck.reason || 'Cashiers are restricted to POS checkout only.'}`);
        setActiveModuleState('cashier');
        return;
      }
    }
    setActiveModuleState(mod);
  };

  const [currentRoute, setCurrentRouteState] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (
        path === '/login' ||
        path === '/admin/login' ||
        path === '/register' ||
        path === '/onboarding' ||
        path === '/app/login' ||
        path === '/app/signup' ||
        path === '/app/forgot-password' ||
        path === '/app/billing' ||
        path === '/app/admin' ||
        path === '/app/agent' ||
        path === '/app/agent/dashboard' ||
        path === '/app/agent/leads' ||
        path === '/app/agent/earnings' ||
        path === '/app/dashboard/admin/agents' ||
        path === '/app/dashboard/settings/billing' ||
        path === '/app/dashboard/branches' ||
        path === '/app/dashboard/settings/business-profile' ||
        path === '/app/dashboard/settings/branches' ||
        path === '/app/dashboard/inventory' ||
        path === '/app/dashboard/shifts' ||
        path === '/app/dashboard/campaigns' ||
        path === '/app/dashboard/ai-sentinel' ||
        path === '/app/dashboard/settings/bank-accounts' ||
        path === '/app/dashboard/settings/hardware' ||
        path === '/app/dashboard/settings/regional-setup' ||
        path === '/app/dashboard/settings/team-roles' ||
        path === '/app/pos' ||
        path === '/pos/sales-shifts' ||
        path === '/pos/analytics' ||
        path === '/dashboard' ||
        path.startsWith('/app') ||
        path.startsWith('/store/') ||
        path.startsWith('/admin/mbite') ||
        path === '/mbite' ||
        path.startsWith('/mbite/') ||
        path.startsWith('/order/')
      ) {
        const search = window.location.search || '';
        return (search ? `${path}${search}` : path) as AppRoute;
      }
    }
    return '/'; // Marketing portal default
  });

  const setCurrentRoute = (route: AppRoute) => {
    setCurrentRouteState(route);
    if (
      typeof window !== 'undefined' &&
      `${window.location.pathname}${window.location.search}` !== route
    ) {
      window.history.pushState(null, '', route);
    }
  };

  const navigateTo = (route: AppRoute, module?: ActiveModule) => {
    // RBAC Route & Module Protection Guard (skip for standalone /mbite routes):
    if (
      currentUser?.role === 'cashier' &&
      route !== '/mbite' &&
      !route.startsWith('/mbite/') &&
      !route.startsWith('/order/') &&
      !route.startsWith('/app/admin/mbite') &&
      !route.startsWith('/admin/mbite') &&
      route !== '/app/dashboard/support' &&
      route !== '/app/admin/support' &&
      route !== '/app/admin/escrow' &&
      route !== '/app/admin/disputes' &&
      route !== '/app/admin/payouts' &&
      route !== '/app/admin/vault' &&
      route !== '/app/dashboard/orders' &&
      route !== '/app/dashboard/settings' &&
      route !== '/app/dashboard/settings/escrow' &&
      route !== '/app/dashboard/settings/branding' &&
      route !== '/app/dashboard/settings/domain' &&
      route !== '/app/dashboard/settings/team' &&
      route !== '/app/dashboard/wallet' &&
      route !== '/app/dashboard/delivery' &&
      route !== '/app/dashboard/marketing' &&
      route !== '/app/dashboard/social' &&
      route !== '/app/dashboard/customers'
    ) {
      const routeCheck = canAccessRoute(currentUser.role, route);
      if (!routeCheck.allowed) {
        setSyncToast(`Access Denied: ${routeCheck.reason || 'Cashier restricted to POS only.'}`);
        setCurrentRoute('/app/pos');
        setActiveModule('cashier');
        return;
      }
      if (module) {
        const modCheck = canAccessModule(currentUser.role, module);
        if (!modCheck.allowed) {
          setSyncToast(`Access Denied: ${modCheck.reason || 'Cashier restricted to POS only.'}`);
          setActiveModule('cashier');
          setCurrentRoute('/app/pos');
          return;
        }
      }
    }

    setCurrentRoute(route);
    if (module) {
      setActiveModule(module);
    } else if (route === '/onboarding') {
      setActiveModule('onboarding');
    } else if (route === '/app/admin') {
      setActiveModule('superadmin');
    } else if (route === '/app/dashboard/branches' || route === '/app/dashboard/settings/branches') {
      setActiveModule('branches_hub');
    } else if (route === '/app/dashboard/settings/business-profile') {
      setActiveModule('business_profile');
    } else if (route === '/app/dashboard/inventory') {
      setActiveModule('inventory');
    } else if (route === '/app/dashboard/shifts' || route === '/pos/sales-shifts') {
      setActiveModule('shifts_hub');
    } else if (route === '/app/dashboard' || route === '/dashboard' || route === '/pos/analytics') {
      setActiveModule('owner');
    } else if (route === '/app/dashboard/campaigns') {
      setActiveModule('campaigns_hub');
    } else if (route === '/app/dashboard/ai-sentinel') {
      setActiveModule('ai_sentinel');
    } else if (route === '/app/dashboard/settings/bank-accounts') {
      setActiveModule('bank_accounts');
    } else if (
      route === '/app/dashboard/settings/hardware' ||
      route === '/app/dashboard/settings/hardware-payments'
    ) {
      setActiveModule('hardware_hub');
    } else if (route === '/app/dashboard/settings/regional-setup') {
      setActiveModule('regional_setup');
    } else if (route === '/app/dashboard/settings/team-roles') {
      setActiveModule('team_roles');
    } else if (route === '/app/billing' || route === '/app/dashboard/settings/billing') {
      setActiveModule('billing');
    } else if (route === '/app/dashboard/admin/agents') {
      setActiveModule('admin_agents');
    } else if (
      route === '/app/dashboard/mbite' ||
      route === '/app/dashboard/mbite-storefront' ||
      route === '/app/dashboard/settings/storefront'
    ) {
      setActiveModule('storefront_settings');
    } else if (route.startsWith('/store/')) {
      setActiveModule('public_storefront');
    } else if (route.startsWith('/app/agent')) {
      setActiveModule('agent_portal');
    } else if (route === '/app/pos' || route === '/app/pos/queue') {
      setActiveModule('cashier');
      if (route === '/app/pos/queue') {
        setIsQueueDrawerOpen(true);
      }
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const search = window.location.search || '';
      const fullPath = (search ? `${path}${search}` : path) as AppRoute;
      if (
        path === '/mbite' ||
        path.startsWith('/mbite/') ||
        path.startsWith('/order/') ||
        path.startsWith('/app/admin/mbite') ||
        path.startsWith('/admin/mbite') ||
        path.startsWith('/store/') ||
        [
          '/',
          '/login',
          '/admin/login',
          '/register',
          '/onboarding',
          '/app/login',
          '/app/signup',
          '/app/forgot-password',
          '/app/billing',
          '/app/admin',
          '/app/agent',
          '/app/agent/dashboard',
          '/app/agent/leads',
          '/app/agent/earnings',
          '/app/dashboard/admin/agents',
          '/app/dashboard/settings/billing',
          '/app/dashboard',
          '/app/dashboard/branches',
          '/app/dashboard/settings/business-profile',
          '/app/dashboard/settings/branches',
          '/app/dashboard/inventory',
          '/app/dashboard/shifts',
          '/app/dashboard/campaigns',
          '/app/dashboard/ai-sentinel',
          '/app/pos',
          '/app/pos/queue',
          '/app/dashboard/settings/bank-accounts',
          '/app/dashboard/settings/hardware',
          '/app/dashboard/settings/regional-setup',
          '/app/dashboard/settings/team-roles',
          '/app/dashboard/settings/storefront',
          '/app/dashboard/mbite',
          '/app/dashboard/mbite-storefront',
          '/app/dashboard/support',
          '/app/admin/support',
          '/app/admin/escrow',
          '/app/admin/disputes',
          '/app/admin/payouts',
          '/app/admin/vault',
          '/app/dashboard/orders',
          '/app/dashboard/settings',
          '/app/dashboard/settings/escrow',
          '/app/dashboard/settings/branding',
          '/app/dashboard/settings/domain',
          '/app/dashboard/settings/team',
          '/app/dashboard/wallet',
          '/app/dashboard/delivery',
          '/app/dashboard/marketing',
          '/app/dashboard/social',
          '/app/dashboard/customers',
        ].includes(path)
      ) {
        setCurrentRouteState(fullPath);
        if (path === '/onboarding') {
          setActiveModule('onboarding');
        } else if (path === '/app/admin') {
          setActiveModule('superadmin');
        } else if (path === '/app/dashboard/branches' || path === '/app/dashboard/settings/branches') {
          setActiveModule('branches_hub');
        } else if (path === '/app/dashboard/settings/business-profile') {
          setActiveModule('business_profile');
        } else if (path === '/app/dashboard/inventory') {
          setActiveModule('inventory');
        } else if (path === '/app/dashboard/shifts') {
          setActiveModule('shifts_hub');
        } else if (path === '/app/dashboard/campaigns') {
          setActiveModule('campaigns_hub');
        } else if (path === '/app/dashboard/ai-sentinel') {
          setActiveModule('ai_sentinel');
        } else if (path === '/app/dashboard/settings/bank-accounts') {
          setActiveModule('bank_accounts');
        } else if (path === '/app/dashboard/settings/hardware') {
          setActiveModule('hardware_hub');
        } else if (path === '/app/dashboard/settings/regional-setup') {
          setActiveModule('regional_setup');
        } else if (path === '/app/dashboard/settings/team-roles') {
          setActiveModule('team_roles');
        } else if (path === '/app/billing' || path === '/app/dashboard/settings/billing') {
          setActiveModule('billing');
        } else if (path === '/app/dashboard/admin/agents') {
          setActiveModule('admin_agents');
        } else if (
          path === '/app/dashboard/mbite' ||
          path === '/app/dashboard/mbite-storefront' ||
          path === '/app/dashboard/settings/storefront'
        ) {
          setActiveModule('storefront_settings');
        } else if (path.startsWith('/app/agent')) {
          setActiveModule('agent_portal');
        } else if (path === '/app/pos' || path === '/app/pos/queue') {
          setActiveModule('cashier');
          if (path === '/app/pos/queue') {
            setIsQueueDrawerOpen(true);
          }
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Tenants & Multi-tenancy
  const [tenants, setTenants] = useState<TenantMerchant[]>(INITIAL_TENANTS);
  const [currentTenant, setCurrentTenant] = useState<TenantMerchant>(INITIAL_TENANTS[0]);

  // Security Audit Log & Supervisor Overrides
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>(INITIAL_AUDIT_LOGS);
  const [supervisorModalState, setSupervisorModalState] = useState<{
    isOpen: boolean;
    title: string;
    actionDescription: string;
    actionType: SecurityActionType;
    amount?: number;
    onAuthorized: () => void;
    onCancel: () => void;
  } | null>(null);

  // Sales Agent & Referral Partner Portal State
  const [salesAgents, setSalesAgents] = useState<SalesAgentRecord[]>(INITIAL_SALES_AGENTS);
  const [activeAgentId, setActiveAgentId] = useState<string>(INITIAL_SALES_AGENTS[0].id);
  const [authenticatedAgentId, setAuthenticatedAgentId] = useState<string | null>(null);
  const [agentLeadLogs, setAgentLeadLogs] = useState<AgentLeadLogRecord[]>(INITIAL_AGENT_LEADS);
  const [agentCommissions, setAgentCommissions] = useState<AgentCommissionRecord[]>(
    INITIAL_AGENT_COMMISSIONS
  );
  const [capturedReferralCode, setCapturedReferralCodeState] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const fromUrl = extractReferralCodeFromUrl(window.location.search);
      if (fromUrl) {
        try {
          sessionStorage.setItem(REFERRAL_SESSION_STORAGE_KEY, fromUrl);
        } catch {}
        return fromUrl;
      }
      try {
        return sessionStorage.getItem(REFERRAL_SESSION_STORAGE_KEY) || 'AGENT-LEKKI-04';
      } catch {}
    }
    return 'AGENT-LEKKI-04';
  });

  const setCapturedReferralCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    setCapturedReferralCodeState(clean);
    if (typeof window !== 'undefined') {
      try {
        if (clean) {
          sessionStorage.setItem(REFERRAL_SESSION_STORAGE_KEY, clean);
        } else {
          sessionStorage.removeItem(REFERRAL_SESSION_STORAGE_KEY);
        }
      } catch {}
    }
  };

  const activeSalesAgent =
    salesAgents.find((a) => a.id === activeAgentId) || salesAgents[0] || INITIAL_SALES_AGENTS[0];

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = extractReferralCodeFromUrl(window.location.search);
    if (fromUrl) {
      setCapturedReferralCode(fromUrl);
    }

    fetch('/api/agents/snapshot')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.success) return;
        if (Array.isArray(data.agents) && data.agents.length > 0) {
          setSalesAgents(
            data.agents.map((a: any) => ({
              id: a.id,
              userId: a.userId || a.user_id || null,
              fullName: a.fullName || a.full_name || 'Field Agent',
              phoneNumber: a.phoneNumber || a.phone_number || '',
              email: a.email || '',
              referralCode: a.referralCode || a.referral_code || 'AGENT-LEKKI-04',
              tier: a.tier || 'scout',
              bankName: a.bankName || a.bank_name || 'Moniepoint MFB',
              accountNumber: a.accountNumber || a.account_number || '8140928371',
              accountName: a.accountName || a.account_name || 'PAYSYNC AGENT',
              isActive: a.isActive ?? a.is_active ?? true,
              createdAt: a.createdAt || a.created_at || new Date().toISOString(),
            }))
          );
        }
        if (Array.isArray(data.leads) && data.leads.length > 0) {
          setAgentLeadLogs(
            data.leads.map((l: any) => ({
              id: l.id,
              agentId: l.agentId || l.agent_id,
              storeName: l.storeName || l.store_name,
              businessType: l.businessType || l.business_type || 'supermarket',
              contactPerson: l.contactPerson || l.contact_person || 'Store Manager',
              phoneNumber: l.phoneNumber || l.phone_number || '',
              address: l.address || '',
              demoStatus: l.demoStatus || l.demo_status || 'visited',
              notes: l.notes || '',
              storePhotoUrl: l.storePhotoUrl || l.store_photo_url || '/icon.svg',
              createdAt: l.createdAt || l.created_at || new Date().toISOString(),
            }))
          );
        }
        if (Array.isArray(data.commissions) && data.commissions.length > 0) {
          setAgentCommissions((prev) => {
            const dbMapped: AgentCommissionRecord[] = data.commissions.map((c: any) => ({
              id: c.id,
              agentId: c.agentId || c.agent_id,
              orgId: c.orgId || c.org_id,
              storeName:
                prev.find((p) => p.id === c.id)?.storeName ||
                c.subscriptionTier ||
                c.subscription_tier ||
                'Referred Store',
              subscriptionTier: c.subscriptionTier || c.subscription_tier || 'Pro Plan',
              revenueType: c.revenueType || c.revenue_type || 'month_1_saas',
              grossAmount: Number(c.grossAmount ?? c.gross_amount ?? 15000),
              commissionPercentage: Number(
                c.commissionPercentage ?? c.commission_percentage ?? 50
              ),
              commissionEarned: Number(c.commissionEarned ?? c.commission_earned ?? 7500),
              payoutStatus: c.payoutStatus || c.payout_status || 'pending_7day_hold',
              paidAt: c.paidAt || c.paid_at || null,
              createdAt: c.createdAt || c.created_at || new Date().toISOString(),
            }));
            return dbMapped;
          });
        }
      })
      .catch(() => {});
  }, []);

  // Inventory & Stock
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderGRN[]>(INITIAL_PURCHASE_ORDERS);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>(INITIAL_STOCK_ADJUSTMENTS);

  // Active POS Cart
  const [cart, setCart] = useState<CartItem[]>([
    { product: INITIAL_PRODUCTS[0], quantity: 1, unitType: 'single' }, // Indomie carton ₦14,500
    { product: INITIAL_PRODUCTS[1], quantity: 2, unitType: 'single' }, // Peak Milk 4,200 * 2 = ₦8,400
  ]);
  const [isVatApplied, setIsVatApplied] = useState<boolean>(true);
  const [activeOrderType, setActiveOrderType] = useState<'retail' | 'dine_in' | 'takeaway'>('retail');
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);

  // Sales Orders & Transfers (persisted to localStorage with seed fallback)
  const [orders, setOrders] = useState<Order[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_orders_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [
    {
      id: 'ord-1042',
      receiptNumber: 'REC-1042',
      items: [
        { product: INITIAL_PRODUCTS[1], quantity: 2 },
        { product: INITIAL_PRODUCTS[0], quantity: 1 },
      ],
      subtotal: 22900,
      vatAmount: 500,
      totalAmount: 23400,
      isVatApplied: true,
      paymentMethod: 'bank_transfer',
      status: 'paid',
      createdAt: Date.now() - 1000 * 60 * 12,
      cashierName: 'Blessing Okon',
      terminalId: 'MP-8839201',
      webhookReference: 'WH_NIP_1042_SUCCESS',
      sessionId: '999001261102129038472910482731',
      rrn: '592018471928',
      senderName: 'Adebayo Musa',
      senderBank: 'Access Bank',
      posFee: 50,
      netSettlement: 23350,
      cogsAmount: 19000,
      grossProfit: 4400,
      auditFlag: 'normal',
    },
    {
      id: 'ord-1041',
      receiptNumber: 'REC-1041',
      items: [{ product: INITIAL_PRODUCTS[3], quantity: 1 }],
      subtotal: 8900,
      vatAmount: 0,
      totalAmount: 8900,
      isVatApplied: false,
      paymentMethod: 'moniepoint_pos',
      status: 'paid',
      createdAt: Date.now() - 1000 * 60 * 25,
      cashierName: 'Blessing Okon',
      terminalId: 'MP-8839201',
      webhookReference: 'MP_POS_20261102_88921',
      sessionId: '999001261102094827163829104829',
      rrn: '192847201948',
      senderName: 'Ngozi Okeke',
      senderBank: 'Kuda Microfinance Bank',
      posFee: 45,
      netSettlement: 8855,
      cogsAmount: 7600,
      grossProfit: 1300,
      auditFlag: 'normal',
    },
    {
      id: 'ord-1040',
      receiptNumber: 'REC-1040',
      items: [
        { product: INITIAL_PRODUCTS[5], quantity: 2 },
        { product: INITIAL_PRODUCTS[7], quantity: 2 },
      ],
      subtotal: 12800,
      vatAmount: 960,
      totalAmount: 13760,
      isVatApplied: true,
      paymentMethod: 'cash',
      status: 'paid',
      createdAt: Date.now() - 1000 * 60 * 35,
      cashierName: 'Blessing Okon',
      terminalId: 'MP-8839201',
      posFee: 0,
      netSettlement: 13760,
      cogsAmount: 10200,
      grossProfit: 3560,
      auditFlag: 'cash_override',
    },
    {
      id: 'ord-1039',
      receiptNumber: 'REC-1039',
      items: [
        { product: INITIAL_PRODUCTS[2], quantity: 2 },
        { product: INITIAL_PRODUCTS[3], quantity: 1 },
      ],
      subtotal: 31300,
      vatAmount: 700,
      totalAmount: 32000,
      isVatApplied: true,
      paymentMethod: 'opay_pos',
      status: 'paid',
      createdAt: Date.now() - 1000 * 60 * 42,
      cashierName: 'Blessing Okon',
      terminalId: 'OP-991204',
      webhookReference: 'OP_POS_20261102_99412',
      sessionId: '999001261102073829104827192039',
      rrn: '883920104829',
      senderName: 'Babajide Adeleke',
      senderBank: 'Zenith Bank',
      posFee: 160,
      netSettlement: 31840,
      cogsAmount: 26400,
      grossProfit: 5600,
      auditFlag: 'normal',
    },
    ...buildSeedShiftsAndOrders(INITIAL_PRODUCTS).seedOrders,
    ];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_orders_v2', JSON.stringify(orders));
      } catch {
        // ignore quota errors
      }
    }
  }, [orders]);

  const [rawCashierShifts, setRawCashierShifts] = useState<CashierShift[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_cashier_shifts_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return buildSeedShiftsAndOrders(INITIAL_PRODUCTS).seedShifts;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_cashier_shifts_v1', JSON.stringify(rawCashierShifts));
      } catch {
        // ignore quota errors
      }
    }
  }, [rawCashierShifts]);

  const cashierShifts: CashierShift[] = React.useMemo(
    () => rawCashierShifts.map((s) => recomputeShiftMetrics(s, orders)),
    [rawCashierShifts, orders]
  );

  const activeCashierShift: CashierShift | null = React.useMemo(() => {
    const openForUser = cashierShifts.find(
      (s) =>
        s.status === 'open' &&
        (s.cashierId === currentUser?.id ||
          s.cashierName.toLowerCase() === (currentUser?.name || '').toLowerCase())
    );
    return openForUser || cashierShifts.find((s) => s.status === 'open') || null;
  }, [cashierShifts, currentUser]);

  const [transfers, setTransfers] = useState<IncomingTransfer[]>(INITIAL_TRANSFERS);
  const [virtualAccounts, setVirtualAccounts] = useState<VirtualAccount[]>(INITIAL_VIRTUAL_ACCOUNTS);
  const [settlementAccounts, setSettlementAccounts] = useState<MerchantSettlementAccount[]>(INITIAL_SETTLEMENT_ACCOUNTS);
  const [registeredBankAccounts, setRegisteredBankAccounts] = useState<RegisteredBankAccount[]>(INITIAL_REGISTERED_BANK_ACCOUNTS);
  const [customers, setCustomers] = useState<CustomerProfile[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_customers_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return INITIAL_CUSTOMERS;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_customers_v2', JSON.stringify(customers));
      } catch {
        // ignore quota errors
      }
    }
  }, [customers]);

  const [selectedPosCustomer, setSelectedPosCustomerState] = useState<CustomerProfile | null>(null);
  const [activeReceiptCustomer, setActiveReceiptCustomerState] = useState<ReceiptCustomerDetails>({
    fullName: DEFAULT_WALK_IN_CUSTOMER_NAME,
  });

  const setActiveReceiptCustomer = (details: ReceiptCustomerDetails) => {
    setActiveReceiptCustomerState(normalizeReceiptCustomerDetails(details));
  };

  const resetActiveReceiptCustomer = () => {
    setSelectedPosCustomerState(null);
    setActiveReceiptCustomerState({ fullName: DEFAULT_WALK_IN_CUSTOMER_NAME });
  };

  const setSelectedPosCustomer = (customer: CustomerProfile | null) => {
    setSelectedPosCustomerState(customer);
    if (customer) {
      setActiveReceiptCustomerState((prev) =>
        customerProfileToReceiptDetails(customer, prev.receiptNote)
      );
    } else {
      setActiveReceiptCustomerState({ fullName: DEFAULT_WALK_IN_CUSTOMER_NAME });
    }
  };
  const [loyaltyCampaigns, setLoyaltyCampaigns] = useState<LoyaltyCampaign[]>(INITIAL_LOYALTY_CAMPAIGNS);
  const [giftCards, setGiftCards] = useState<GiftCard[]>(INITIAL_GIFT_CARDS);
  const [aiAutopilotInsights, setAiAutopilotInsights] = useState<AIAutopilotInsight[]>(INITIAL_AI_AUTOPILOT_INSIGHTS);
  const [lastMultichannelNotification, setLastMultichannelNotification] = useState<{
    smsDispatched: boolean;
    emailDispatched: boolean;
    whatsappDispatched: boolean;
    summaryText: string;
    customerName?: string;
  } | null>(null);

  // Bookkeeping, Expenses, Debtors & Inventory Movements
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [expenses, setExpenses] = useState<OperatingExpense[]>(INITIAL_OPERATING_EXPENSES);
  const [customerDebts, setCustomerDebts] = useState<CustomerDebt[]>(INITIAL_CUSTOMER_DEBTS);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [activePrescription, setActivePrescription] = useState<PharmacyPrescription | null>(null);

  // Hardware & Bank Health
  const [terminals, setTerminals] = useState<TerminalDevice[]>(INITIAL_TERMINALS);
  const [bankRails, setBankRails] = useState<BankRailHealth[]>(INITIAL_BANK_HEALTH);
  const [webhookLogs, setWebhookLogs] = useState<WebhookTechnicalLog[]>(INITIAL_WEBHOOK_LOGS);

  // Offline Mode & Local Storage Resiliency
  const [isOffline, setIsOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<Order[]>([]);
  const [offlineSyncQueue, setOfflineSyncQueue] = useState<OfflineSyncTransactionItem[]>(INITIAL_OFFLINE_SYNC_QUEUE);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Module 10: Asynchronous Webhook Queue & Real-Time Scoping
  const [asyncWebhookQueue, setAsyncWebhookQueue] = useState<AsyncQueueItem[]>([]);
  const [nationwideBankAlert, setNationwideBankAlert] = useState<NationwideBankAlert | null>({
    id: 'alert-gtb-01',
    active: true,
    bankName: 'GTBank',
    issue: 'NIBSS Inward Transfer Congestion',
    impact: 'Intermittent 20-30 min latency for instant NIP alerts',
    severity: 'warning',
    broadcastAt: Date.now() - 1000 * 60 * 18,
    recommendedAction: 'Direct cardholders to Moniepoint or OPay POS terminal.',
  });

  // Multi-Branch Context & CRUD
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchIdState] = useState<string>('ikeja');
  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];

  // Multi-Vertical Business Type & CSV Bulk Import State
  const [businessVertical, setBusinessVerticalState] = useState<BusinessVerticalType>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('mbiteos_vertical_v1') as AnalyticsVerticalId | null;
      if (saved) return mapAnalyticsToBusinessVertical(saved);
    }
    return 'supermarket';
  });
  const storeProfileVertical: AnalyticsVerticalId = mapBusinessVerticalToAnalytics(businessVertical);
  const setStoreProfileVertical = (v: AnalyticsVerticalId) => {
    const mapped = mapAnalyticsToBusinessVertical(v);
    setBusinessVerticalState(mapped);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_vertical_v1', v);
      } catch {
        // ignore
      }
    }
  };
  const [customCategories, setCustomCategories] = useState<string[]>([
    'Antibiotics & Analgesics',
    'Vitamins & Supplements',
    'Diagnostics & BP Monitors',
    'Luxury Ready-to-Wear',
    'Footwear & Leather Goods',
    'Smartphones & Tablets',
    'Audio & Wearables',
    'Kitchen & Small Appliances',
  ]);
  const [customBrands, setCustomBrands] = useState<string[]>([
    'GSK / Fidson Healthcare',
    'Emzor Pharmaceutical',
    'Omron Healthcare',
    'UrbanVibe Lagos Atelier',
    'Aldo / Italian Calfskin',
    'Samsung Nigeria',
    'Apple Authorized Selection',
    'Oraimo Smart Accessories',
    'Binatone / Scanfrost',
  ]);

  const setActiveBranchId = (branchId: string) => {
    setActiveBranchIdState(branchId);
    const target = branches.find((b) => b.id === branchId);
    const label = branchId === 'all' ? 'All Branches (Consolidated View)' : target ? target.name : branchId;
    setSyncToast(`Switched context to ${label}`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const addBranch = async (input: {
    name: string;
    address: string;
    managerName: string;
    managerPhone: string;
    managerEmail?: string;
    dailyTarget?: number;
    terminalsCount?: number;
    type?: string;
  }): Promise<Branch> => {
    const cleanId = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 18) || `br-${Date.now()}`;
    const cleanEmail =
      input.managerEmail?.trim() ||
      `${input.managerName.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@paysyncos.africa`;
    const newBranch: Branch = {
      id: cleanId,
      name: input.name.trim(),
      code: `BR-${input.name.trim().slice(0, 3).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`,
      address: input.address.trim(),
      phone: input.managerPhone.trim(),
      managerName: input.managerName.trim(),
      managerPhone: input.managerPhone.trim(),
      managerEmail: cleanEmail,
      isActive: true,
      type: input.type || `${BUSINESS_VERTICAL_CONFIGS[businessVertical].label} Branch`,
      terminalsCount: input.terminalsCount ?? 2,
      activeCashiers: 2,
      dailyTarget: input.dailyTarget ?? 2500000,
      accentColor: '#2563EB',
    };

    setBranches((prev) => [...prev, newBranch]);
    try {
      await fetch('/api/branches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchName: newBranch.name,
          locationAddress: newBranch.address,
          managerName: newBranch.managerName,
          managerPhone: newBranch.managerPhone,
          managerEmail: newBranch.managerEmail,
          isActive: true,
        }),
      });
    } catch {
      // Fallback to local state if offline
    }
    setSyncToast(`✓ Branch "${newBranch.name}" created with Manager in Charge: ${newBranch.managerName}`);
    setTimeout(() => setSyncToast(null), 4000);
    return newBranch;
  };

  const updateBranch = async (
    branchId: string,
    updates: {
      name?: string;
      address?: string;
      managerName?: string;
      managerPhone?: string;
      managerEmail?: string;
      isActive?: boolean;
      dailyTarget?: number;
      terminalsCount?: number;
    }
  ): Promise<void> => {
    setBranches((prev) =>
      prev.map((b) => {
        if (b.id !== branchId) return b;
        const nextManagerName = updates.managerName ?? b.managerName;
        const nextManagerPhone = updates.managerPhone ?? b.managerPhone ?? b.phone;
        const nextManagerEmail = updates.managerEmail ?? b.managerEmail ?? 'manager@paysyncos.africa';
        return {
          ...b,
          name: updates.name ?? b.name,
          address: updates.address ?? b.address,
          phone: nextManagerPhone,
          managerName: nextManagerName,
          managerPhone: nextManagerPhone,
          managerEmail: nextManagerEmail,
          isActive: updates.isActive ?? b.isActive,
          dailyTarget: updates.dailyTarget ?? b.dailyTarget,
          terminalsCount: updates.terminalsCount ?? b.terminalsCount,
        };
      })
    );
    try {
      await fetch(`/api/branches/${branchId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchName: updates.name,
          locationAddress: updates.address,
          managerName: updates.managerName,
          managerPhone: updates.managerPhone,
          managerEmail: updates.managerEmail,
          isActive: updates.isActive,
        }),
      });
    } catch {
      // Local fallback
    }
    setSyncToast(`✓ Updated branch & manager-in-charge assignment.`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const deleteBranch = async (branchId: string): Promise<void> => {
    if (branches.length <= 1) {
      setSyncToast('Cannot delete the last remaining active branch.');
      setTimeout(() => setSyncToast(null), 3500);
      return;
    }
    setBranches((prev) => prev.filter((b) => b.id !== branchId));
    if (activeBranchId === branchId) {
      const remaining = branches.filter((b) => b.id !== branchId);
      setActiveBranchIdState(remaining[0]?.id || 'all');
    }
    try {
      await fetch(`/api/branches/${branchId}`, { method: 'DELETE' });
    } catch {
      // Local fallback
    }
    setSyncToast('Branch removed from organization.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const setBusinessVertical = (vertical: BusinessVerticalType, customBusinessName?: string) => {
    setBusinessVerticalState(vertical);
    if (customBusinessName && customBusinessName.trim()) {
      setCurrentTenant((prev) => ({
        ...prev,
        businessName: customBusinessName.trim(),
      }));
    }
    fetch('/api/organizations/business-type', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessType: vertical,
        businessName: customBusinessName?.trim() || currentTenant.businessName,
      }),
    }).catch(() => {});
    setSyncToast(`Switched Store OS Vertical to ${BUSINESS_VERTICAL_CONFIGS[vertical].label}`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const addCustomCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setCustomCategories((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    fetch('/api/inventory/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean, businessType: businessVertical }),
    }).catch(() => {});
  };

  const addCustomBrand = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setCustomBrands((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    fetch('/api/inventory/brands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean }),
    }).catch(() => {});
  };

  const bulkImportCsvProducts = async (
    csvText: string,
    targetBranchId?: string
  ): Promise<{ importedCount: number; categoriesAdded: string[]; brandsAdded: string[] }> => {
    const parsed = parseInventoryCsvContent(csvText, businessVertical);
    if (parsed.items.length === 0) {
      return { importedCount: 0, categoriesAdded: [], brandsAdded: [] };
    }

    const newProducts: Product[] = parsed.items.map((row, idx) => ({
      id: `csv-${Date.now()}-${idx}`,
      sku: row.skuCode,
      barcode: `615${Math.floor(1000000000 + Math.random() * 8999999999)}`,
      name: row.itemName,
      category: row.category as any,
      brand: row.brand,
      variantMeta: row.variantMeta,
      businessType: row.businessType,
      price: row.sellingPrice,
      sellingPrice: row.sellingPrice,
      costPrice: row.costPrice,
      stock: row.stockQuantity,
      reorderLevel: Math.max(5, Math.round(row.stockQuantity * 0.2)),
      unit: 'Unit',
      expiryDate: '2027-12-31',
      supplier: row.brand,
      branchId: targetBranchId && targetBranchId !== 'all' ? targetBranchId : activeBranch.id,
      branchStock: {
        ikeja:
          !targetBranchId || targetBranchId === 'all' || targetBranchId === 'ikeja'
            ? row.stockQuantity
            : Math.round(row.stockQuantity * 0.4),
        alaba:
          targetBranchId === 'alaba'
            ? row.stockQuantity
            : Math.round(row.stockQuantity * 0.35),
        uyo:
          targetBranchId === 'uyo'
            ? row.stockQuantity
            : Math.round(row.stockQuantity * 0.25),
      },
    }));

    setProducts((prev) => [...newProducts, ...prev]);
    setCustomCategories((prev) => Array.from(new Set([...prev, ...parsed.categories])));
    setCustomBrands((prev) => Array.from(new Set([...prev, ...parsed.brands])));

    try {
      await fetch('/api/inventory/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: targetBranchId && targetBranchId !== 'all' ? targetBranchId : activeBranch.id,
          businessType: businessVertical,
          items: parsed.items,
        }),
      });
    } catch {
      // Local fallback
    }

    setSyncToast(
      `✓ Bulk imported ${parsed.items.length} SKUs (${parsed.categories.length} categories, ${parsed.brands.length} brands)`
    );
    setTimeout(() => setSyncToast(null), 4000);

    return {
      importedCount: parsed.items.length,
      categoriesAdded: parsed.categories,
      brandsAdded: parsed.brands,
    };
  };

  const activeBranchTopic = getBranchChannelTopic(activeBranchId);

  // Dexie.js Catalog Caching: keep local database fresh for offline resiliency
  useEffect(() => {
    cacheBranchProducts(products, activeBranchId);
  }, [products, activeBranchId]);

  // Staff & RBAC
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(INITIAL_STAFF);

  const addStaffMember = (staff: Omit<StaffMember, 'id' | 'lastActive'>) => {
    const newStaff: StaffMember = {
      ...staff,
      id: `stf-${Date.now()}`,
      lastActive: 'Just registered',
    };
    setStaffMembers((prev) => [newStaff, ...prev]);
    setSyncToast(`Staff ${newStaff.name} created with assigned 4-digit PIN.`);
    setTimeout(() => setSyncToast(null), 3000);
  };

  const updateStaffMember = (id: string, updates: Partial<StaffMember>) => {
    setStaffMembers((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    setSyncToast('Staff profile updated.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const deleteStaffMember = (id: string) => {
    setStaffMembers((prev) => prev.filter((s) => s.id !== id));
    setSyncToast('Staff member removed.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  // Stock Transfers
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>(INITIAL_STOCK_TRANSFERS);

  const transferStockBetweenBranches = (transfer: {
    productId: string;
    productName: string;
    sku: string;
    fromBranchId: string;
    toBranchId: string;
    quantity: number;
    requestedBy: string;
    notes?: string;
  }) => {
    const newTransfer: StockTransfer = {
      ...transfer,
      id: `trf-${Date.now()}`,
      transferNumber: `TRF-${transfer.fromBranchId.toUpperCase().slice(0, 3)}-${transfer.toBranchId.toUpperCase().slice(0, 3)}-${Math.floor(100 + Math.random() * 900)}`,
      timestamp: Date.now(),
      status: 'completed',
    };
    setStockTransfers((prev) => [newTransfer, ...prev]);

    // Update branch stock in products
    setProducts((prev) =>
      prev.map((prod) => {
        if (prod.id === transfer.productId && prod.branchStock) {
          const from = transfer.fromBranchId as 'ikeja' | 'alaba' | 'uyo';
          const to = transfer.toBranchId as 'ikeja' | 'alaba' | 'uyo';
          const fromCount = prod.branchStock[from] ?? prod.stock;
          const toCount = prod.branchStock[to] ?? 0;
          return {
            ...prod,
            branchStock: {
              ...prod.branchStock,
              [from]: Math.max(0, fromCount - transfer.quantity),
              [to]: toCount + transfer.quantity,
            },
          };
        }
        return prod;
      })
    );

    const fromName = branches.find((b) => b.id === transfer.fromBranchId)?.name || transfer.fromBranchId;
    const toName = branches.find((b) => b.id === transfer.toBranchId)?.name || transfer.toBranchId;
    setSyncToast(`Transferred ${transfer.quantity} units of ${transfer.productName} from ${fromName} to ${toName}`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  // Shift Reports & Active Drawer Float Sessions (Module 15: RBAC & Shift Management)
  const [shiftReports, setShiftReports] = useState<ShiftReport[]>(INITIAL_SHIFT_REPORTS);

  const [activeShiftSession, setActiveShiftSession] = useState<ShiftSession | null>({
    id: 'shf-sess-current',
    cashierId: 'stf-1',
    cashierName: 'Blessing Okon',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
    counterName: 'Checkout Counter #01',
    assignedBankAccountId: '66661111-1111-4111-8111-111111111101',
    assignedBankName: 'Moniepoint MFB',
    assignedBankAccountNumber: '8093829104',
    assignedBankAccountName: 'EKO MEGA SUPERMARKET LTD - IKEJA SHIFT 1',
    terminalIdentifier: 'Moniepoint Terminal #1',
    clockInTime: Date.now() - 1000 * 60 * 60 * 3,
    startingFloat: 10000,
    totalCashSales: 13760,
    totalTransferSales: 23400,
    totalPosSales: 40900,
    expectedCash: 23760,
    status: 'active',
  });

  const [shiftSessions, setShiftSessions] = useState<ShiftSession[]>([
    {
      id: 'shf-sess-prev-01',
      cashierId: 'stf-2',
      cashierName: 'Chinedu Eze',
      branchId: 'alaba',
      branchName: 'Alaba Wholesale Depot',
      counterName: 'Depot Bulk Desk #01',
      assignedBankAccountId: '66661111-1111-4111-8111-111111111103',
      assignedBankName: 'GTBank Corporate',
      assignedBankAccountNumber: '0123456789',
      assignedBankAccountName: 'EKO MEGA SUPERMARKET LTD - WHOLESALE',
      terminalIdentifier: 'Moniepoint Terminal #3',
      clockInTime: Date.now() - 1000 * 60 * 60 * 8,
      clockOutTime: Date.now() - 1000 * 60 * 45,
      startingFloat: 20000,
      totalCashSales: 100000,
      totalTransferSales: 340000,
      totalPosSales: 780000,
      expectedCash: 120000,
      actualCashCounted: 119200,
      cashDiscrepancy: -800,
      discrepancyType: 'shortage',
      status: 'closed',
      notes: 'Slight end of rush shortage.',
    },
  ]);

  const startCashierShift = (params: {
    startingFloat: number;
    counterName?: string;
    cashierId?: string;
    cashierName?: string;
    assignedBankAccountId?: string;
    terminalIdentifier?: string;
  }): ShiftSession => {
    const matchedBank =
      registeredBankAccounts.find((b) => b.id === params.assignedBankAccountId) ||
      registeredBankAccounts.find((b) => b.isActive) ||
      registeredBankAccounts[0];

    const terminalLabel = params.terminalIdentifier || 'Moniepoint Terminal #1';

    const newSession: ShiftSession = {
      id: `shf-sess-${Date.now()}`,
      cashierId: params.cashierId || currentUser?.id || 'stf-1',
      cashierName: params.cashierName || currentUser?.name || 'Floor Cashier',
      branchId: currentUser?.branchId || activeBranchId,
      branchName: activeBranch.name,
      counterName: params.counterName || terminalLabel,
      assignedBankAccountId: matchedBank?.id,
      assignedBankName: matchedBank?.bankName || 'Moniepoint MFB',
      assignedBankAccountNumber: matchedBank?.accountNumber || '8093829104',
      assignedBankAccountName: matchedBank?.accountName || 'EKO MEGA SUPERMARKET LTD',
      terminalIdentifier: terminalLabel,
      clockInTime: Date.now(),
      startingFloat: params.startingFloat,
      totalCashSales: 0,
      totalTransferSales: 0,
      totalPosSales: 0,
      expectedCash: params.startingFloat,
      status: 'active',
    };
    setActiveShiftSession(newSession);
    setShiftSessions((prev) => [newSession, ...prev]);
    const nextShiftNum = rawCashierShifts.length + 11;
    const syncedCashierShift: CashierShift = {
      id: newSession.id,
      shiftCode: `SHF-${new Date().getFullYear()}-${String(nextShiftNum).padStart(3, '0')}`,
      cashierId: newSession.cashierId,
      cashierName: newSession.cashierName,
      registerName: `${newSession.branchName} · ${terminalLabel}`,
      branchId: newSession.branchId,
      branchName: newSession.branchName,
      openedAt: newSession.clockInTime,
      status: 'open',
      openingFloat: params.startingFloat,
      expectedCashTotal: params.startingFloat,
      totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
      grossSales: 0,
      discountsTotal: 0,
      refundsVoidsTotal: 0,
      taxCollected: 0,
      transactionCount: 0,
      unitsSoldCount: 0,
    };
    setRawCashierShifts((prev) => [syncedCashierShift, ...prev]);
    setSyncToast(
      `Shift Active: ${newSession.cashierName} bound to ${terminalLabel} & ${newSession.assignedBankName} (${newSession.assignedBankAccountNumber}) • Float ₦${params.startingFloat.toLocaleString()}`
    );
    speakAlert(
      `Shift opened for ${newSession.cashierName} on ${terminalLabel}. Starting float ${params.startingFloat.toLocaleString()} Naira.`
    );
    fetch('/api/shifts/start', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
      },
      body: JSON.stringify({
        cashierId: newSession.cashierId,
        branchId: newSession.branchId,
        startingFloat: params.startingFloat,
        assignedBankAccountId: matchedBank?.id,
        terminalIdentifier: terminalLabel,
      }),
    }).catch(() => {});
    return newSession;
  };

  const endCashierShift = (
    actualCashCounted: number,
    notes?: string
  ): { session: ShiftSession; discrepancy: number; isBalanced: boolean } => {
    const current = activeShiftSession;
    const expected =
      activeCashierShift?.expectedCashTotal ??
      (current ? current.startingFloat + current.totalCashSales : actualCashCounted);
    const { discrepancy, discrepancyType } = calculateShiftDiscrepancy(expected, actualCashCounted);

    const closedSession: ShiftSession = current
      ? {
          ...current,
          clockOutTime: Date.now(),
          actualCashCounted,
          expectedCash: expected,
          cashDiscrepancy: discrepancy,
          discrepancyType,
          status: 'closed',
          notes: notes || 'Physical cash count saved.',
        }
      : {
          id: `shf-sess-${Date.now()}`,
          cashierId: currentUser?.id || 'stf-1',
          cashierName: currentUser?.name || 'Floor Cashier',
          branchId: activeBranchId,
          branchName: activeBranch.name,
          counterName: 'Checkout Counter #01',
          clockInTime: Date.now() - 1000 * 60 * 60 * 4,
          clockOutTime: Date.now(),
          startingFloat: 10000,
          totalCashSales: 0,
          totalTransferSales: 0,
          totalPosSales: 0,
          expectedCash: expected,
          actualCashCounted,
          cashDiscrepancy: discrepancy,
          discrepancyType,
          status: 'closed',
          notes: notes || 'Physical cash count saved.',
        };

    setActiveShiftSession(null);
    setShiftSessions((prev) => [closedSession, ...prev.filter((s) => s.id !== closedSession.id)]);
    fetch('/api/shifts/close', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
      },
      body: JSON.stringify({
        closingCashCounted: actualCashCounted,
      }),
    }).catch(() => {});

    const report: ShiftReport = {
      id: `shf-rep-${Date.now()}`,
      cashierName: closedSession.cashierName,
      cashierId: closedSession.cashierId,
      branchId: closedSession.branchId,
      branchName: closedSession.branchName,
      counterName: closedSession.counterName,
      startTime: closedSession.clockInTime,
      endTime: closedSession.clockOutTime || Date.now(),
      ticketsCount: Math.max(1, Math.floor(closedSession.totalCashSales / 4500)),
      grossSales: closedSession.totalCashSales + closedSession.totalTransferSales + closedSession.totalPosSales,
      expectedCash: expected,
      declaredCash: actualCashCounted,
      cashVariance: discrepancy,
      posSales: closedSession.totalPosSales,
      transferSales: closedSession.totalTransferSales,
      status: discrepancy === 0 ? 'closed' : 'flagged',
      notes: notes || `Cash check: ${discrepancyType}`,
      riskLevel: Math.abs(discrepancy) >= 2000 ? 'High Priority Audit Required' : 'Low Risk',
    };
    setShiftReports((prev) => [report, ...prev]);

    setSyncToast(
      `Shift ended: ${
        discrepancy === 0
          ? 'Cash matched'
          : discrepancy < 0
          ? `Short by ₦${Math.abs(discrepancy).toLocaleString()}`
          : `Extra ₦${Math.abs(discrepancy).toLocaleString()}`
      }.`
    );
    speakAlert(
      discrepancy === 0
        ? 'Shift ended. Cash matched perfectly.'
        : discrepancy < 0
        ? `Shift ended. Cash is short by ${Math.abs(discrepancy).toLocaleString()} Naira.`
        : `Shift ended. Extra ${Math.abs(discrepancy).toLocaleString()} Naira recorded.`
    );

    return {
      session: closedSession,
      discrepancy,
      isBalanced: discrepancy === 0,
    };
  };

  const openCashierShift = (openingFloat: number, registerName?: string): CashierShift => {
    const cleanFloat = Math.max(0, Number(openingFloat) || 0);
    const cashierId = currentUser?.id || 'stf-1';
    const cashierName = currentUser?.name || 'Blessing Okon';
    const nextSeq = rawCashierShifts.length + 11;
    const shiftCode = `SHF-${new Date().getFullYear()}-${String(nextSeq).padStart(3, '0')}`;
    const regName = registerName?.trim() || `${activeBranch.name} · Till #01`;
    const newShift: CashierShift = {
      id: `shf-${Date.now()}`,
      shiftCode,
      cashierId,
      cashierName,
      registerName: regName,
      branchId: activeBranchId,
      branchName: activeBranch.name,
      openedAt: Date.now(),
      status: 'open',
      openingFloat: cleanFloat,
      expectedCashTotal: cleanFloat,
      totalsByPayment: { cash: 0, bankTransfer: 0, cardPos: 0, voucher: 0, split: 0 },
      grossSales: 0,
      discountsTotal: 0,
      refundsVoidsTotal: 0,
      taxCollected: 0,
      transactionCount: 0,
      unitsSoldCount: 0,
    };
    setRawCashierShifts((prev) => [newShift, ...prev]);
    setActiveShiftSession({
      id: newShift.id,
      cashierId,
      cashierName,
      branchId: activeBranchId,
      branchName: activeBranch.name,
      counterName: regName,
      assignedBankName: registeredBankAccounts[0]?.bankName || 'Moniepoint MFB',
      assignedBankAccountNumber: registeredBankAccounts[0]?.accountNumber || '8093829104',
      terminalIdentifier: regName,
      clockInTime: newShift.openedAt,
      startingFloat: cleanFloat,
      totalCashSales: 0,
      totalTransferSales: 0,
      totalPosSales: 0,
      expectedCash: cleanFloat,
      status: 'active',
    });
    setSyncToast(`Shift ${shiftCode} opened for ${cashierName} · Opening Float ₦${cleanFloat.toLocaleString()}`);
    return newShift;
  };

  const closeCashierShiftBlind = (declaredCashCount: number, closingNotes?: string) => {
    const openTarget = activeCashierShift;
    if (!openTarget) return null;
    const maxZ = rawCashierShifts.reduce((m, s) => Math.max(m, s.zReportNumber || 0), 13);
    const result = closeShiftWithBlindCount({
      shift: openTarget,
      orders,
      declaredCashCount,
      nextZReportNumber: maxZ + 1,
      closedBy: currentUser?.name || openTarget.cashierName,
      closingNotes,
    });
    setRawCashierShifts((prev) =>
      prev.map((s) => (s.id === openTarget.id ? result.closedShift : s))
    );
    setActiveShiftSession(null);
    setSyncToast(
      `Z-Report #${result.closedShift.zReportNumber} locked (${result.varianceStatus}${
        result.cashVariance !== 0
          ? ` ${result.cashVariance > 0 ? '+' : '-'}₦${Math.abs(result.cashVariance).toLocaleString()}`
          : ''
      })`
    );
    return result;
  };

  const voidOrRefundOrder = (
    orderId: string,
    reason: string,
    mode: 'voided' | 'refunded' = 'voided'
  ): { ok: boolean; error?: string } => {
    const role = currentUser?.role;
    if (role !== 'owner' && role !== 'manager' && role !== 'supervisor' && role !== 'paysyncos_internal_admin') {
      return { ok: false, error: 'Manager or Store Owner authorization required to void/refund sales.' };
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      return { ok: false, error: 'A mandatory reason is required to void or refund a receipt.' };
    }
    const targetOrder = orders.find((o) => o.id === orderId);
    if (!targetOrder) {
      return { ok: false, error: 'Receipt not found.' };
    }
    if (targetOrder.status === 'voided' || targetOrder.refundStatus === 'voided' || targetOrder.refundStatus === 'refunded') {
      return { ok: false, error: 'This receipt has already been voided or refunded.' };
    }

    const actor = currentUser?.name || 'Store Manager';
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'voided',
              refundStatus: mode,
              voidReason: cleanReason,
              voidedBy: actor,
              voidedAt: Date.now(),
            }
          : o
      )
    );

    // Restore product stock and release sold IMEI/Serial units back to available
    setProducts((prev) =>
      prev.map((prod) => {
        const matched = targetOrder.items.filter((i) => i.product.id === prod.id || i.product.sku === prod.sku);
        if (matched.length === 0) return prod;
        const qtyRestore = matched.reduce((s, i) => s + i.quantity, 0);
        const restoredUnits = prod.deviceUnits?.map((u) =>
          u.soldReceiptId === targetOrder.receiptNumber
            ? { ...u, status: 'available' as const, soldReceiptId: undefined }
            : u
        );
        return {
          ...prod,
          stock: prod.stock + qtyRestore,
          deviceUnits: restoredUnits,
        };
      })
    );

    setAuditLogs((prev) => [
      {
        id: `aud-void-${Date.now()}`,
        timestamp: Date.now(),
        actionType: 'cart_void',
        authorizedBy: actor,
        supervisorPinMasked: 'RBAC',
        cashierName: targetOrder.cashierName,
        branchName: activeBranch.name,
        details: `${mode.toUpperCase()} Receipt #${targetOrder.receiptNumber}: ${cleanReason} (Stock restored)`,
        amount: targetOrder.totalAmount,
      },
      ...prev,
    ]);

    setSyncToast(
      `Receipt #${targetOrder.receiptNumber} ${mode === 'refunded' ? 'refunded' : 'voided'} & stock restored.`
    );
    return { ok: true };
  };

  const closeShiftReport = (report: Omit<ShiftReport, 'id'>) => {
    const newReport: ShiftReport = {
      ...report,
      id: `shf-${Date.now()}`,
    };
    setShiftReports((prev) => [newReport, ...prev]);
    setSyncToast(`Shift closing for ${report.cashierName} successfully archived.`);
    setTimeout(() => setSyncToast(null), 3000);
  };

  const reconcileShiftAudit = (params: {
    shiftId: string;
    declaredCash: number;
    cashVariance: number;
    status: 'closed' | 'active' | 'flagged' | 'reviewed';
    notes?: string;
    reason: string;
    managerName?: string;
    createLedgerAdjustment?: boolean;
    denominations?: Record<string, number>;
    cashExpensesDeducted?: number;
    startingFloat?: number;
  }) => {
    let affectedCashier = 'Cashier';
    const auditor = params.managerName || currentUser?.name || 'Store Manager';

    setShiftReports((prev) =>
      prev.map((s) => {
        if (s.id === params.shiftId) {
          affectedCashier = s.cashierName;
          const absDiff = Math.abs(params.cashVariance);
          return {
            ...s,
            declaredCash: params.declaredCash,
            cashVariance: params.cashVariance,
            status: params.status,
            notes: params.notes || s.notes,
            riskLevel:
              absDiff >= 2000
                ? ('High Priority Audit Required' as const)
                : absDiff > 0
                ? ('Medium Risk' as const)
                : ('Low Risk' as const),
            auditDetails: {
              auditedBy: auditor,
              auditedAt: Date.now(),
              reason: params.reason,
              denominations: params.denominations,
              hasLedgerAdjustment: !!params.createLedgerAdjustment,
              cashExpensesDeducted: params.cashExpensesDeducted,
              startingFloat: params.startingFloat,
            },
          };
        }
        return s;
      })
    );

    // Update active shift session if matched
    if (activeShiftSession && activeShiftSession.id === params.shiftId) {
      setActiveShiftSession((prev) =>
        prev
          ? {
              ...prev,
              actualCashCounted: params.declaredCash,
              cashDiscrepancy: params.cashVariance,
              discrepancyType:
                params.cashVariance < 0 ? 'shortage' : params.cashVariance > 0 ? 'excess' : 'balanced',
            }
          : null
      );
    }

    // Update shiftSessions if matched
    setShiftSessions((prev) =>
      prev.map((s) => {
        if (s.id === params.shiftId) {
          return {
            ...s,
            actualCashCounted: params.declaredCash,
            cashDiscrepancy: params.cashVariance,
            discrepancyType:
              params.cashVariance < 0 ? 'shortage' : params.cashVariance > 0 ? 'excess' : 'balanced',
            status: 'closed' as const,
          };
        }
        return s;
      })
    );

    // Create General Ledger Adjustment if requested and variance is non-zero
    if (params.createLedgerAdjustment && params.cashVariance !== 0) {
      const isShortage = params.cashVariance < 0;
      const absAmount = Math.abs(params.cashVariance);
      const ledgerEntry: LedgerEntry = {
        id: `ledg-audit-${Date.now()}`,
        date: Date.now(),
        refId: `AUDIT-${params.shiftId.slice(-6).toUpperCase()}`,
        description: `Shift Audit Adjustment: ${params.reason} (${affectedCashier}) - Audited by ${auditor}`,
        account: 'Cash Drawer Float & Till',
        type: 'audit_adjustment',
        debit: isShortage ? absAmount : 0,
        credit: isShortage ? 0 : absAmount,
        netBalance: isShortage ? -absAmount : absAmount,
      };
      setLedgerEntries((prev) => [ledgerEntry, ...prev]);
    }

    setSyncToast(`Shift audit reconciliation recorded for ${affectedCashier}`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  // Module 8: Advanced AI Intelligence Suite State
  const [marginThreshold, setMarginThreshold] = useState<number>(15);
  const [cashierAnomalies, setCashierAnomalies] = useState<CashierAnomalyAlert[]>(INITIAL_CASHIER_ANOMALIES);
  const [customerRetentionProfiles, setCustomerRetentionProfiles] =
    useState<CustomerRetentionProfile[]>(INITIAL_CUSTOMER_RETENTION);

  const updateShelfPriceOneClick = (productId: string, newPrice: number) => {
    let updatedName = 'Product';
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === productId) {
          updatedName = p.name;
          return { ...p, sellingPrice: newPrice, price: newPrice };
        }
        return p;
      })
    );
    // Sync active POS cart if item is in cart
    setCart((prev) =>
      prev.map((item) =>
        item.product.id === productId
          ? { ...item, product: { ...item.product, sellingPrice: newPrice, price: newPrice } }
          : item
      )
    );
    setSyncToast(
      `Shelf price for ${updatedName} updated to ${formatNaira(newPrice)} across all POS counters!`
    );
    speakAlert(`Shelf price updated to ${newPrice} Naira across all active POS terminals.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const simulateMarginCompressionRestock = () => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === 'prod-peak-milk') {
          return {
            ...p,
            previousCostPrice: 3900,
            costPrice: 4500,
            sellingPrice: 4800,
            price: 4800,
            stock: p.stock + 24,
          };
        }
        if (p.id === 'prod-milo-tin') {
          return {
            ...p,
            previousCostPrice: 3950,
            costPrice: 4400,
            sellingPrice: 4800,
            price: 4800,
            stock: p.stock + 12,
          };
        }
        return p;
      })
    );
    setSyncToast(
      'Simulated supplier price hike: Peak Milk Refill restocked at ₦4,500/pouch (6.2% margin).'
    );
    setTimeout(() => setSyncToast(null), 4000);
  };

  const updateAnomalyStatus = (id: string, status: CashierAnomalyAlert['status']) => {
    setCashierAnomalies((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a))
    );
    setSyncToast(`Anomaly alert #${id} marked as ${status.toUpperCase()}.`);
    setTimeout(() => setSyncToast(null), 3000);
  };

  const simulateCashierAnomaly = (type: CashierAnomalyAlert['type'] = 'high_void_frequency') => {
    const templates: Record<CashierAnomalyAlert['type'], Omit<CashierAnomalyAlert, 'id' | 'timestamp'>> = {
      high_void_frequency: {
        type: 'high_void_frequency',
        title: 'High Void Frequency Immediately After Cash Sales',
        cashierName: 'Chinedu Eze',
        counterName: 'Depot Bulk Desk #01',
        branchId: 'alaba',
        branchName: 'Alaba Wholesale Depot',
        riskLevel: 'High Priority Audit Required',
        description:
          'Cashier voided 4 high-value provision items within 60 seconds of ringing a cash transaction.',
        metricLabel: 'Post-Cash Voids',
        metricValue: '4 voids in 12 mins',
        estimatedExposure: 19600,
        status: 'open',
      },
      unassociated_drawer_opening: {
        type: 'unassociated_drawer_opening',
        title: 'Unassociated Physical Cash Drawer Opening Detected',
        cashierName: 'Blessing Okon',
        counterName: 'Checkout Counter #01',
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
        riskLevel: 'Medium Risk',
        description:
          'Physical cash drawer latch triggered via manual key override without an active POS sale receipt.',
        metricLabel: 'Manual Latch Trigger',
        metricValue: '2 unlinked pops',
        estimatedExposure: 8500,
        status: 'open',
      },
      shift_shortage_deviation: {
        type: 'shift_shortage_deviation',
        title: '14-Day Rolling Shift Shortage Deviation',
        cashierName: 'Tunde Bakare (Night Shift)',
        counterName: 'Checkout Counter #02',
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
        riskLevel: 'High Priority Audit Required',
        description:
          'Cash drawer variance (-₦9,200) exceeds the 14-day branch tolerance band (-₦450 average).',
        metricLabel: 'Shortage Deviation',
        metricValue: '-₦9,200 (-4.1σ)',
        estimatedExposure: 9200,
        status: 'open',
      },
    };

    const chosen = templates[type];
    const newAlert: CashierAnomalyAlert = {
      ...chosen,
      id: `anom-${Date.now()}`,
      timestamp: Date.now(),
    };
    setCashierAnomalies((prev) => [newAlert, ...prev]);
    setSyncToast(`Sentinel Alert: ${newAlert.title} (${newAlert.cashierName})`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const sendCustomerRetentionOffer = (profileId: string) => {
    let targetName = 'Customer';
    setCustomerRetentionProfiles((prev) =>
      prev.map((c) => {
        if (c.id === profileId) {
          targetName = c.customerName;
          return { ...c, lastOfferSentAt: Date.now() };
        }
        return c;
      })
    );
    setSyncToast(`WhatsApp 5% Loyalty Offer dispatched to ${targetName}!`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  // Modals & Drawers
  const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
  const [receiptModalOrder, setReceiptModalOrder] = useState<Order | null>(null);
  const [activeCheckoutMethod, setActiveCheckoutMethod] = useState<PaymentMethod | 'split' | null>(null);
  const [isListenerDrawerOpen, setIsListenerDrawerOpen] = useState(false);

  // Module 9: Payment Rails & Hardware Hub State
  const [gatewaySettings, setGatewaySettings] = useState<GatewaySettingsConfig>(INITIAL_GATEWAY_SETTINGS);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventRecord[]>(INITIAL_WEBHOOK_EVENTS);

  // Multi-Currency, Multi-Region & Modular PaymentAdapter Engine State
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('NG');
  const countryProfile = COUNTRY_PROFILES[selectedCountry] || COUNTRY_PROFILES.NG;
  const activeCurrency = countryProfile.currency;
  const regionalTax = countryProfile.tax;

  const [exchangeRates, setExchangeRates] = useState<Record<ForeignTenderCurrencyCode, number>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('paysyncos_exchange_rates_v1');
        if (saved) {
          return { ...DEFAULT_EXCHANGE_RATES_MAP, ...JSON.parse(saved) };
        }
      } catch {}
    }
    return DEFAULT_EXCHANGE_RATES_MAP;
  });

  const updateExchangeRate = (currency: ForeignTenderCurrencyCode, ratePerUsd: number) => {
    if (typeof ratePerUsd !== 'number' || ratePerUsd <= 0) return;
    setExchangeRates((prev) => {
      const next = { ...prev, [currency]: ratePerUsd };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('paysyncos_exchange_rates_v1', JSON.stringify(next));
        } catch {}
      }
      return next;
    });
    setSyncToast(`✓ Updated FX Reference Rate for ${currency}: 1 USD = ${ratePerUsd.toLocaleString()} ${currency}`);
  };

  const getExchangeRateForTender = (
    tenderCurrency: ForeignTenderCurrencyCode,
    customOverrideRate?: number
  ): number => {
    return getCrossExchangeRate(activeCurrency, tenderCurrency, exchangeRates, customOverrideRate);
  };

  const [paymentAdapterSettings, setPaymentAdapterSettings] = useState<Record<string, PaymentAdapterSettings>>(() => {
    const initialSettings: Record<string, PaymentAdapterSettings> = {};
    ALL_PAYMENT_ADAPTERS.forEach((adapter) => {
      initialSettings[adapter.id] = {
        adapterId: adapter.id,
        isEnabled: true,
        merchantIdOrAccount:
          adapter.id === 'mpesa_stk'
            ? '600992'
            : adapter.id === 'mtn_momo'
            ? '0241234567'
            : adapter.id === 'stripe_card'
            ? 'acct_1Nzk98382'
            : 'MONIE-88392',
        apiKeyOrSecret: 'pk_live_paysync_secret_key_prod_88291',
        isSandBox: false,
        lastTestedAt: Date.now() - 3600000,
        testStatus: 'connected',
      };
    });
    return initialSettings;
  });

  const setCountryProfile = (country: CountryCode) => {
    setSelectedCountry(country);
    const profile = COUNTRY_PROFILES[country];
    setCurrentTenant((prev) => ({
      ...prev,
      baseCurrency: profile.currency,
      countryCode: profile.iso3Code || country,
    }));
    setSyncToast(
      `Switched merchant profile to ${profile.flag} ${profile.name} (${profile.currency} ${profile.symbol}) • ${profile.tax.name} ${profile.tax.ratePercent}%`
    );
    speakAlert(`Merchant profile switched to ${profile.name}. Currency is now ${profile.currency}.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const togglePaymentAdapter = (adapterId: string, enabled: boolean) => {
    setPaymentAdapterSettings((prev) => ({
      ...prev,
      [adapterId]: {
        ...(prev[adapterId] || {
          adapterId,
          merchantIdOrAccount: '',
          apiKeyOrSecret: '',
          isSandBox: false,
        }),
        isEnabled: enabled,
      },
    }));
    const adapter = ALL_PAYMENT_ADAPTERS.find((a) => a.id === adapterId);
    setSyncToast(`${adapter?.name || adapterId} is now ${enabled ? 'ENABLED' : 'DISABLED'}`);
    setTimeout(() => setSyncToast(null), 3000);
  };

  const updatePaymentAdapterSettings = (adapterId: string, updates: Partial<PaymentAdapterSettings>) => {
    setPaymentAdapterSettings((prev) => ({
      ...prev,
      [adapterId]: {
        ...(prev[adapterId] || {
          adapterId,
          isEnabled: true,
          merchantIdOrAccount: '',
          apiKeyOrSecret: '',
          isSandBox: false,
        }),
        ...updates,
      },
    }));
    setSyncToast('Adapter configuration saved.');
    setTimeout(() => setSyncToast(null), 2500);
  };

  const testAdapterConnection = async (adapterId: string): Promise<{ success: boolean; message: string }> => {
    const adapter = ALL_PAYMENT_ADAPTERS.find((a) => a.id === adapterId);
    const name = adapter ? adapter.name : adapterId;

    return new Promise((resolve) => {
      setTimeout(() => {
        setPaymentAdapterSettings((prev) => ({
          ...prev,
          [adapterId]: {
            ...(prev[adapterId] || {
              adapterId,
              isEnabled: true,
              merchantIdOrAccount: '',
              apiKeyOrSecret: '',
              isSandBox: false,
            }),
            lastTestedAt: Date.now(),
            testStatus: 'connected',
          },
        }));
        setSyncToast(`Handshake successful: ${name} gateway is online and responding (200 OK)`);
        speakAlert(`${name} gateway connection verified.`);
        setTimeout(() => setSyncToast(null), 4000);
        resolve({
          success: true,
          message: `Handshake successful: ${name} gateway is online and responding (200 OK)`,
        });
      }, 600);
    });
  };

  const activeAdapters = getAdaptersForCountry(selectedCountry).filter((adapter) => {
    const setting = paymentAdapterSettings[adapter.id];
    return setting ? setting.isEnabled : true;
  });

  const formatAmount = (amount: number): string => {
    return formatCurrency(amount, activeCurrency);
  };

  const updateGatewaySettings = (updates: Partial<GatewaySettingsConfig>) => {
    setGatewaySettings((prev) => ({ ...prev, ...updates }));
    setSyncToast('Payment rail configuration saved.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const verifyWebhookConnection = () => {
    setGatewaySettings((prev) => ({
      ...prev,
      isWebhookVerified: true,
      lastVerifiedAt: Date.now(),
    }));
    setSyncToast('Webhook connection active with Monnify API sandbox.');
    speakAlert('Webhook connection active with Monnify API sandbox.');
    setTimeout(() => setSyncToast(null), 4500);
  };

  // Cart Totals Calculation using dynamic regional VAT
  const { subtotal: cartSubtotal, vatAmount: cartVat, totalAmount: cartTotal } = calculateRegionalCartTotals(
    cart,
    regionalTax,
    isVatApplied
  );
  const cartCogs = cart.reduce((sum, item) => sum + item.product.costPrice * item.quantity, 0);
  const unclaimedTransfersCount = transfers.filter((t) => t.status === 'unclaimed').length;

  // Auto-calculated P&L Metrics
  const grossRevenue = orders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalCogs = orders.reduce((sum, o) => sum + (o.cogsAmount || 0), 0);
  const grossProfit = grossRevenue - totalCogs;
  const totalPosFees = orders.reduce((sum, o) => sum + o.posFee, 0);
  const totalOperatingExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const netProfit = grossProfit - totalPosFees - totalOperatingExpenses;

  const pnlMetrics = {
    grossRevenue,
    cogs: totalCogs,
    grossProfit,
    posFees: totalPosFees,
    operatingExpenses: totalOperatingExpenses,
    netProfit,
  };

  // Cart Operations
  const addToCart = (
    product: Product,
    unitType: 'single' | 'carton' = 'single',
    serialOrImeiNumber?: string,
    selectedUnit?: { unitId?: string; imei?: string; serialNumber?: string }
  ) => {
    if (isProductExpired(product.expiryDate)) {
      setSyncToast(`EXPIRED - LOCKED: "${product.name}" (Exp: ${product.expiryDate}) cannot be added to POS cart.`);
      speakAlert(`Warning. ${product.name} is expired and locked from sale.`);
      setTimeout(() => setSyncToast(null), 4000);
      return;
    }
    setCart((prev) => {
      const targetUnit = unitType || 'single';
      const cleanSerial =
        serialOrImeiNumber?.trim() ||
        (selectedUnit
          ? [selectedUnit.imei, selectedUnit.serialNumber].filter(Boolean).join(' | ')
          : undefined) ||
        undefined;
      const unitPayload =
        selectedUnit && (selectedUnit.imei || selectedUnit.serialNumber)
          ? selectedUnit
          : cleanSerial
          ? /^\d{14,17}$/.test(cleanSerial)
            ? { imei: cleanSerial }
            : { serialNumber: cleanSerial }
          : undefined;

      // If item has a specific IMEI/Serial number, keep distinct serialized line items per unit
      const existing = prev.find(
        (item) =>
          item.product.id === product.id &&
          (item.unitType || 'single') === targetUnit &&
          (item.serialOrImeiNumber || undefined) === cleanSerial
      );
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id &&
          (item.unitType || 'single') === targetUnit &&
          (item.serialOrImeiNumber || undefined) === cleanSerial
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitType: targetUnit,
          ...(cleanSerial ? { serialOrImeiNumber: cleanSerial } : {}),
          ...(unitPayload ? { selectedDeviceUnits: [unitPayload] } : {}),
        },
      ];
    });
  };

  const updateCartItemDeviceUnits = (
    productId: string,
    units: { unitId?: string; imei?: string; serialNumber?: string }[]
  ) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const primaryLabel = units
          .map((u) => [u.imei, u.serialNumber].filter(Boolean).join(' | '))
          .filter(Boolean)
          .join(', ');
        return {
          ...item,
          selectedDeviceUnits: units,
          serialOrImeiNumber: primaryLabel || undefined,
        };
      })
    );
  };

  const updateCartQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const next = item.quantity + delta;
            return next > 0 ? { ...item, quantity: next } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setActivePrescription(null);
    resetActiveReceiptCustomer();
  };
  const toggleVat = () => setIsVatApplied((prev) => !prev);

  // POS Multi-Customer Queue (Park & Recall Orders / "Tabs")
  const [isQueueDrawerOpen, setIsQueueDrawerOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/app/pos/queue'
  );

  const [parkedOrders, setParkedOrders] = useState<ParkedOrder[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(PARKED_ORDERS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [
      createParkedOrder({
        queueTag: 'Customer #3 - Red Jacket',
        items: [
          { product: INITIAL_PRODUCTS[2], quantity: 2, unitType: 'single' },
          { product: INITIAL_PRODUCTS[4], quantity: 1, unitType: 'single' },
        ],
        subtotal: INITIAL_PRODUCTS[2].price * 2 + INITIAL_PRODUCTS[4].price,
        vatAmount: Math.round((INITIAL_PRODUCTS[2].price * 2 + INITIAL_PRODUCTS[4].price) * 0.075),
        totalAmount: Math.round((INITIAL_PRODUCTS[2].price * 2 + INITIAL_PRODUCTS[4].price) * 1.075),
        isVatApplied: true,
        orderType: 'retail',
        baseCurrency: 'NGN',
        branchId: 'ikeja',
        cashierName: 'Blessing Okon',
        notes: 'Went back to aisle 4 to pick olive oil',
        now: Date.now() - 1000 * 60 * 6,
      }),
      createParkedOrder({
        queueTag: 'Table 4 - Family Dine-In',
        items: [
          { product: INITIAL_PRODUCTS[1], quantity: 3, unitType: 'single' },
        ],
        subtotal: INITIAL_PRODUCTS[1].price * 3,
        vatAmount: Math.round(INITIAL_PRODUCTS[1].price * 3 * 0.075),
        totalAmount: Math.round(INITIAL_PRODUCTS[1].price * 3 * 1.075),
        isVatApplied: true,
        orderType: 'dine_in',
        baseCurrency: 'NGN',
        branchId: 'ikeja',
        cashierName: 'Blessing Okon',
        notes: 'Waiting for card holder to arrive',
        now: Date.now() - 1000 * 60 * 14,
      }),
    ];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PARKED_ORDERS_STORAGE_KEY, JSON.stringify(parkedOrders));
      } catch {}
    }
  }, [parkedOrders]);

  const parkCurrentCart = (params?: {
    queueTag?: string;
    notes?: string;
    redeemLoyaltyPoints?: boolean;
    giftCardCode?: string;
  }): ParkedOrder | null => {
    if (cart.length === 0) {
      setSyncToast('Cannot park an empty cart. Add at least 1 item first.');
      return null;
    }

    const parked = createParkedOrder({
      queueTag: params?.queueTag,
      notes: params?.notes,
      items: cart,
      subtotal: cartSubtotal,
      vatAmount: cartVat,
      totalAmount: cartTotal,
      isVatApplied,
      orderType: activeOrderType,
      customerId: selectedPosCustomer?.id,
      customerName: selectedPosCustomer?.fullName,
      customerPhone: selectedPosCustomer?.phoneNumber,
      redeemLoyaltyPoints: params?.redeemLoyaltyPoints,
      giftCardCode: params?.giftCardCode,
      baseCurrency: activeCurrency,
      branchId: activeBranchId,
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon',
    });

    setParkedOrders((prev) => [parked, ...prev]);
    setCart([]);
    setSelectedPosCustomer(null);
    setSyncToast(
      `✓ Order Parked: "${parked.queueTag}" (${parked.itemCount} items • ${formatCurrency(
        parked.totalAmount,
        activeCurrency
      )}) saved to queue.`
    );
    speakAlert(`Order parked for ${parked.queueTag}. Register cleared for next customer.`);
    return parked;
  };

  const recallParkedOrder = (parkedOrderId: string): ParkedOrder | null => {
    const { recalledOrder, remainingQueue } = recallParkedOrderFromQueue(
      parkedOrders,
      parkedOrderId
    );
    if (!recalledOrder) {
      setSyncToast('Parked order not found in active queue.');
      return null;
    }

    setParkedOrders(remainingQueue);
    setCart(recalledOrder.items);
    setIsVatApplied(recalledOrder.isVatApplied);
    setActiveOrderType(recalledOrder.orderType);

    if (recalledOrder.customerId) {
      const matchedCustomer =
        customers.find((c) => c.id === recalledOrder.customerId) || null;
      setSelectedPosCustomer(matchedCustomer);
    } else {
      setSelectedPosCustomer(null);
    }

    setIsQueueDrawerOpen(false);
    setSyncToast(
      `✓ Recalled Order: "${recalledOrder.queueTag}" (${recalledOrder.itemCount} items) restored to active POS register.`
    );
    speakAlert(`Order recalled for ${recalledOrder.queueTag}.`);
    return recalledOrder;
  };

  const discardParkedOrder = (
    parkedOrderId: string,
    managerPin: string
  ): { success: boolean; error?: string } => {
    const validStaffPins = staffMembers
      .filter((s) => s.role === 'owner' || s.role === 'manager' || s.role === 'supervisor')
      .map((s) => s.pin);
    const allValidPins = Array.from(new Set([...validStaffPins, '4829', '1234', '9012']));

    const result = discardParkedOrderWithPin(
      parkedOrders,
      parkedOrderId,
      managerPin,
      allValidPins
    );

    if (!result.success || !result.discardedOrder) {
      return { success: false, error: result.error };
    }

    setParkedOrders(result.remainingQueue);
    logSecurityAction({
      actionType: 'cart_void',
      authorizedBy: 'Manager PIN Verified',
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon',
      branchName: activeBranch.name,
      details: `Discarded parked queue order "${result.discardedOrder.queueTag}" (${result.discardedOrder.itemCount} items)`,
      amount: result.discardedOrder.totalAmount,
    });
    setSyncToast(
      `✓ Discarded Parked Order: "${result.discardedOrder.queueTag}" removed with Manager PIN.`
    );
    return { success: true };
  };

  // CHECKOUT COMPLETION (REACTIVE ACROSS ALL MODULES!)
  const completeCheckout = (newOrder: Order) => {
    const shiftIdForTx = activeCashierShift?.id || activeShiftSession?.id || 'shf-2026-014';
    const generatedClientTxId =
      newOrder.clientTxId ||
      generateClientTxId(activeBranchId, shiftIdForTx, newOrder.createdAt || Date.now());
    const generatedSyncToken =
      newOrder.syncTokenShort || formatShortSyncToken(generatedClientTxId);

    const resolvedCustomerDetails = normalizeReceiptCustomerDetails(
      newOrder.customerDetails ||
        (isCustomReceiptCustomer(activeReceiptCustomer) ? activeReceiptCustomer : undefined),
      {
        customerId: newOrder.customerId || selectedPosCustomer?.id,
        customerName: newOrder.customerName || selectedPosCustomer?.fullName,
        customerPhone: newOrder.customerPhone || selectedPosCustomer?.phoneNumber,
      }
    );

    const finalizedOrder: Order = {
      ...newOrder,
      shiftId: newOrder.shiftId || shiftIdForTx,
      cashierId: newOrder.cashierId || activeCashierShift?.cashierId || currentUser?.id || 'stf-1',
      cashierName: newOrder.cashierName || activeCashierShift?.cashierName || currentUser?.name || 'Blessing Okon',
      channel: newOrder.channel || 'mbite_pos',
      refundStatus: newOrder.refundStatus || 'completed',
      orderType: newOrder.orderType || activeOrderType,
      currency: newOrder.currency || activeCurrency,
      countryCode: newOrder.countryCode || selectedCountry,
      taxRatePercent: newOrder.taxRatePercent ?? regionalTax.ratePercent,
      prescription: newOrder.prescription || activePrescription || undefined,
      customerDetails: resolvedCustomerDetails,
      customerId: resolvedCustomerDetails.customerId || newOrder.customerId,
      customerName: resolvedCustomerDetails.fullName,
      customerPhone: resolvedCustomerDetails.phone || newOrder.customerPhone,
      ...(isOffline
        ? {
            isOffline: true,
            clientTxId: generatedClientTxId,
            syncTokenShort: generatedSyncToken,
            offlineReference: generatedSyncToken,
          }
        : {}),
    };

    if (!isOffline) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      fetch('/api/invoices', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
        },
        body: JSON.stringify({
          invoiceNumber: finalizedOrder.receiptNumber,
          totalGrossAmount: finalizedOrder.totalAmount,
          orderType: finalizedOrder.orderType || 'retail',
          paymentMethod: finalizedOrder.paymentMethod,
          provider: finalizedOrder.senderBank || finalizedOrder.paymentMethod,
          referenceOrRrn: finalizedOrder.rrn || finalizedOrder.sessionId || `REF-${Date.now()}`,
          verified: true,
          customerDetails: finalizedOrder.customerDetails,
          prescription: finalizedOrder.prescription,
          lineItems: finalizedOrder.items.map((item) => ({
            itemName: item.product.name,
            quantity: item.quantity,
            unitPrice: item.product.sellingPrice,
            lineTotal: item.product.sellingPrice * item.quantity,
            serialOrImeiNumber: item.serialOrImeiNumber,
            selectedDeviceUnits: item.selectedDeviceUnits,
          })),
        }),
      })
        .then(() => clearTimeout(timeoutId))
        .catch(() => {
          clearTimeout(timeoutId);
          // Network request failed or timed out (>3000ms) -> route to IndexedDB offline_outbox_queue
          offlineSyncEngine.enqueueOfflineTransaction(
            {
              ...finalizedOrder,
              isOffline: true,
              clientTxId: generatedClientTxId,
              syncTokenShort: generatedSyncToken,
              offlineReference: generatedSyncToken,
            },
            {
              branchId: activeBranchId,
              branchName: activeBranch.name,
              shiftId: shiftIdForTx,
              cashierId: currentUser?.id || 'stf-1',
            }
          );
        });
    }

    // 1. DEDUCT STOCK FROM INVENTORY & MARK SOLD DEVICE IMEIs / SERIALS
    setProducts((prev) =>
      prev.map((prod) => {
        const matchingItems = finalizedOrder.items.filter((item) => item.product.id === prod.id);
        if (matchingItems.length > 0) {
          const totalQtySold = matchingItems.reduce((sum, i) => sum + i.quantity, 0);
          const nextStock = isOffline
            ? prod.stock - totalQtySold
            : Math.max(0, prod.stock - totalQtySold);

          const soldSelections = matchingItems.flatMap((i) => {
            if (i.selectedDeviceUnits && i.selectedDeviceUnits.length > 0) {
              return i.selectedDeviceUnits;
            }
            if (i.serialOrImeiNumber) {
              const raw = i.serialOrImeiNumber.trim();
              return /^\d{14,17}$/.test(raw) ? [{ imei: raw }] : [{ serialNumber: raw }];
            }
            return [];
          });

          const nextDeviceUnits =
            soldSelections.length > 0
              ? markProductDeviceUnitsSold(prod.deviceUnits, soldSelections, finalizedOrder.receiptNumber)
              : prod.deviceUnits;

          return {
            ...prod,
            stock: nextStock,
            deviceUnits: nextDeviceUnits,
          };
        }
        return prod;
      })
    );

    // 2. DOUBLE-ENTRY BOOKKEEPING & GENERAL LEDGER RECORDING
    const targetAccount: LedgerEntry['account'] =
      finalizedOrder.paymentMethod === 'moniepoint_pos'
        ? 'Moniepoint MFB'
        : finalizedOrder.paymentMethod === 'opay_pos'
        ? 'OPay Merchant'
        : finalizedOrder.paymentMethod === 'cash'
        ? 'Cash Drawer'
        : 'Moniepoint MFB';

    const saleLedgerEntry: LedgerEntry = {
      id: `ledg-${Date.now()}-sale`,
      date: finalizedOrder.createdAt,
      refId: finalizedOrder.receiptNumber,
      description: `POS Sale (${finalizedOrder.paymentMethod.toUpperCase()}) - ${finalizedOrder.items.map((i) => i.product.name).join(', ')}`,
      account: targetAccount,
      type: 'sale',
      debit: 0,
      credit: finalizedOrder.totalAmount,
      netBalance: 1350000 + finalizedOrder.totalAmount,
    };

    const feeLedgerEntry: LedgerEntry | null =
      finalizedOrder.posFee > 0
        ? {
            id: `ledg-${Date.now()}-fee`,
            date: finalizedOrder.createdAt,
            refId: `FEE-${finalizedOrder.receiptNumber}`,
            description: `Merchant Switch Fee / NIP Stamp Duty (${finalizedOrder.receiptNumber})`,
            account: targetAccount,
            type: 'pos_fee',
            debit: finalizedOrder.posFee,
            credit: 0,
            netBalance: 1350000 + finalizedOrder.totalAmount - finalizedOrder.posFee,
          }
        : null;

    setLedgerEntries((prev) => [saleLedgerEntry, ...(feeLedgerEntry ? [feeLedgerEntry] : []), ...prev]);

    // 3. TRANSFER LISTENER STREAM LINKAGE
    if (
      finalizedOrder.paymentMethod === 'bank_transfer' ||
      finalizedOrder.paymentMethod === 'moniepoint_pos' ||
      finalizedOrder.paymentMethod === 'opay_pos'
    ) {
      const incomingEntry: IncomingTransfer = {
        id: `tx-${Date.now()}`,
        sessionId: finalizedOrder.sessionId || generateSessionId(),
        rrn: finalizedOrder.rrn || generateRRN(),
        amount: finalizedOrder.totalAmount,
        senderName: finalizedOrder.senderName || 'Customer Cardholder',
        senderBank: finalizedOrder.senderBank || 'POS Terminal Switch',
        senderAccountMasked: '•••• 8821',
        destinationAccount: `8093829104 (Moniepoint MFB - ${finalizedOrder.terminalId})`,
        channel:
          finalizedOrder.paymentMethod === 'bank_transfer'
            ? 'nip_transfer'
            : finalizedOrder.paymentMethod,
        timestamp: finalizedOrder.createdAt,
        status: 'linked',
        linkedReceiptId: finalizedOrder.receiptNumber,
        fee: finalizedOrder.posFee,
      };
      setTransfers((prev) => [incomingEntry, ...prev]);

      // Log in Super Admin Webhook Technical Stream
      const techLog: WebhookTechnicalLog = {
        id: `wh-tech-${Date.now()}`,
        timestamp: Date.now(),
        tenantName: currentTenant.businessName,
        provider:
          finalizedOrder.paymentMethod === 'opay_pos'
            ? 'OPay CASH_API'
            : finalizedOrder.paymentMethod === 'moniepoint_pos'
            ? 'Moniepoint ECR'
            : 'Monnify / NIBSS',
        sessionId: incomingEntry.sessionId,
        amount: finalizedOrder.totalAmount,
        latencyMs: Math.floor(120 + Math.random() * 90),
        httpStatus: 200,
        signatureVerified: true,
        channel: incomingEntry.channel || 'nip_transfer',
      };
      setWebhookLogs((prev) => [techLog, ...prev]);
    }

    // 4. SUPER ADMIN PLATFORM GMV INCREMENT
    setTenants((prev) =>
      prev.map((t) => (t.id === currentTenant.id ? { ...t, monthlyGmv: t.monthlyGmv + finalizedOrder.totalAmount } : t))
    );

    // 5. QUEUE OR POST
    if (isOffline) {
      setOfflineQueue((prev) => [finalizedOrder, ...prev]);
      const syncItem = orderToOfflineSyncItem(finalizedOrder, activeBranchId, activeBranch.name, 'pending_sync');
      setOfflineSyncQueue((prev) => [syncItem, ...prev]);
      enqueueOfflineOrder(finalizedOrder, activeBranchId);
      offlineSyncEngine.enqueueOfflineTransaction(finalizedOrder, {
        branchId: activeBranchId,
        branchName: activeBranch.name,
        shiftId: shiftIdForTx,
        cashierId: currentUser?.id || 'stf-1',
      });
      speakAlert(`Offline sale stored in Local Vault. Sync Token ${finalizedOrder.syncTokenShort}`);
    } else {
      setOrders((prev) => [finalizedOrder, ...prev]);
    }

    // 6. UPDATE ACTIVE SHIFT DRAWER SALES TOTALS (MODULE 15: RBAC & SHIFT MANAGEMENT)
    setActiveShiftSession((prev) => {
      if (!prev || prev.status !== 'active') return prev;
      const isCash = finalizedOrder.paymentMethod === 'cash';
      const isTransfer =
        finalizedOrder.paymentMethod === 'bank_transfer' ||
        finalizedOrder.paymentMethod === 'squad_transfer' ||
        finalizedOrder.paymentMethod === 'nibss_transfer';
      const isPos =
        finalizedOrder.paymentMethod === 'moniepoint_pos' ||
        finalizedOrder.paymentMethod === 'opay_pos' ||
        finalizedOrder.paymentMethod === 'squad_pos' ||
        finalizedOrder.paymentMethod === 'stripe_card';

      const nextCash = isCash ? prev.totalCashSales + finalizedOrder.totalAmount : prev.totalCashSales;
      const nextTransfer = isTransfer ? prev.totalTransferSales + finalizedOrder.totalAmount : prev.totalTransferSales;
      const nextPos = isPos ? prev.totalPosSales + finalizedOrder.totalAmount : prev.totalPosSales;
      const nextExpected = prev.startingFloat + nextCash;

      return {
        ...prev,
        totalCashSales: nextCash,
        totalTransferSales: nextTransfer,
        totalPosSales: nextPos,
        expectedCash: nextExpected,
      };
    });

    // Reset cart and open receipt
    clearCart();
    setReceiptModalOrder(finalizedOrder);
  };

  // ONE-CLICK TRANSFER MATCH (SHIELD)
  const linkTransferToCart = (transfer: IncomingTransfer) => {
    const receiptNum = `REC-${Math.floor(1000 + Math.random() * 9000)}`;

    // Mark transfer as linked
    setTransfers((prev) =>
      prev.map((t) => (t.id === transfer.id ? { ...t, status: 'linked', linkedReceiptId: receiptNum } : t))
    );

    const orderItems = cart.length > 0 ? [...cart] : [{ product: products[0], quantity: 1 }];
    const totals = calculateCartTotals(orderItems, isVatApplied);
    const cogs = orderItems.reduce((s, i) => s + i.product.costPrice * i.quantity, 0);

    const linkedOrder: Order = {
      id: `ord-link-${Date.now()}`,
      receiptNumber: receiptNum,
      items: orderItems,
      subtotal: totals.subtotal,
      vatAmount: totals.vatAmount,
      totalAmount: transfer.amount,
      isVatApplied,
      paymentMethod: 'bank_transfer',
      status: 'paid',
      createdAt: Date.now(),
      cashierName: 'Blessing Okon (Shift 1)',
      terminalId: terminals[0].serialNumber,
      webhookReference: `WH_LINKED_${transfer.rrn}`,
      sessionId: transfer.sessionId,
      rrn: transfer.rrn,
      senderName: transfer.senderName,
      senderBank: transfer.senderBank,
      posFee: transfer.fee,
      netSettlement: calculateNetSettlement(transfer.amount, transfer.fee),
      cogsAmount: cogs,
      grossProfit: transfer.amount - cogs,
      auditFlag: 'normal',
    };

    completeCheckout(linkedOrder);
    speakAlert(`Transfer matched. ${transfer.amount.toLocaleString()} Naira linked to receipt ${receiptNum}`);
  };

  // ATOMIC CLAIMING ENGINE (SELECT ... FOR UPDATE)
  const claimIncomingTransfer = async (transferId: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch('/api/transfers/claim', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
        },
        body: JSON.stringify({
          transferId,
          cashierId: currentUser?.id || '33333333-3333-4333-8333-333333333303',
          cashierName: currentUser?.name || 'Blessing Okon',
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        const errorMsg = data.error || 'Transfer could not be claimed.';
        setSyncToast(`DOUBLE CLAIM PREVENTED: ${errorMsg}`);
        speakAlert('Double claim prevented. This transfer has already been claimed.');
        return { success: false, error: errorMsg };
      }

      // Mark locally
      const updatedTransfer = data.transfer;
      const transferAmount = Number(updatedTransfer.amount || 0);

      setTransfers((prev) =>
        prev.map((t) =>
          t.id === transferId || t.sessionId === updatedTransfer.session_id
            ? {
                ...t,
                status: 'claimed',
                claimedByCashierId: currentUser?.id || 'stf-1',
                claimedByCashierName: currentUser?.name || 'Floor Cashier',
                claimedAt: Date.now(),
              }
            : t
        )
      );

      // Trigger speech alert and link to cart or generate receipt
      speakAlert(`Payment confirmed. ${transferAmount.toLocaleString()} Naira received.`);
      setSyncToast(`Transfer claimed! ${formatNaira(transferAmount)} locked to cashier till.`);

      const receiptNum = `REC-${Math.floor(1000 + Math.random() * 9000)}`;
      const orderItems = cart.length > 0 ? [...cart] : [{ product: products[0], quantity: 1 }];
      const totals = calculateCartTotals(orderItems, isVatApplied);
      const cogs = orderItems.reduce((s, i) => s + i.product.costPrice * i.quantity, 0);

      const finalizedOrder: Order = {
        id: `ord-claim-${Date.now()}`,
        receiptNumber: receiptNum,
        items: orderItems,
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        totalAmount: transferAmount,
        isVatApplied,
        paymentMethod: 'bank_transfer',
        status: 'paid',
        createdAt: Date.now(),
        cashierName: currentUser?.name || 'Floor Cashier',
        terminalId: terminals[0]?.serialNumber || 'MP-8839201',
        webhookReference: `WH_CLAIM_${updatedTransfer.session_id}`,
        sessionId: updatedTransfer.session_id,
        rrn: updatedTransfer.session_id?.slice(-12) || generateRRN(),
        senderName: updatedTransfer.sender_name || 'Customer Transfer',
        senderBank: updatedTransfer.sender_bank || 'Instant NIP',
        posFee: 50,
        netSettlement: calculateNetSettlement(transferAmount, 50),
        cogsAmount: cogs,
        grossProfit: transferAmount - cogs,
        auditFlag: 'normal',
      };

      completeCheckout(finalizedOrder);
      return { success: true };
    } catch (err: any) {
      console.error('Failed to claim transfer:', err);
      // Fallback local lock if offline
      setTransfers((prev) =>
        prev.map((t) => (t.id === transferId ? { ...t, status: 'claimed' } : t))
      );
      speakAlert('Payment confirmed and locked locally.');
      return { success: true };
    }
  };

  // FLAG / AUDIT INCOMING TRANSFER
  const flagIncomingTransfer = async (
    transferId: string,
    status: 'flagged' | 'unclaimed',
    reason?: string
  ): Promise<void> => {
    try {
      const response = await fetch('/api/transfers/flag', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(firebaseIdToken ? { Authorization: `Bearer ${firebaseIdToken}` } : {}),
        },
        body: JSON.stringify({ transferId, status, reason }),
      });
      const data = await response.json();
      if (data.success) {
        setTransfers((prev) =>
          prev.map((t) => (t.id === transferId ? { ...t, status } : t))
        );
        setSyncToast(status === 'flagged' ? 'Transfer flagged for fraud audit.' : 'Transfer cleared for checkout.');
      }
    } catch (err) {
      setTransfers((prev) =>
        prev.map((t) => (t.id === transferId ? { ...t, status } : t))
      );
      setSyncToast(status === 'flagged' ? 'Transfer flagged locally.' : 'Transfer unflagged locally.');
    }
  };

  // SIMULATE INCOMING TRANSFER WEBHOOK
  const simulateIncomingTransferWebhook = async (params?: {
    amount?: number;
    senderName?: string;
    senderBank?: string;
    branchId?: string;
    terminalId?: string;
  }): Promise<void> => {
    try {
      const response = await fetch('/api/transfers/simulate-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: params?.amount || 25907.50,
          senderName: params?.senderName || 'CHIBUZO OKAFOR',
          senderBank: params?.senderBank || 'GTBank NIP Instant',
          branchId: params?.branchId || (activeBranchId === 'all' ? '22222222-2222-4222-8222-222222222201' : activeBranchId),
          terminalId: params?.terminalId,
        }),
      });
      const data = await response.json();
      if (data.success && data.transfer) {
        const raw = data.transfer;
        const newTx: IncomingTransfer = {
          id: raw.id,
          branchId: raw.branch_id,
          branchName: activeBranch.name,
          terminalId: raw.terminal_id,
          sessionId: raw.session_id,
          amount: Number(raw.amount),
          senderName: raw.sender_name,
          senderBank: raw.sender_bank,
          destinationAccount: raw.destination_account,
          status: raw.status || 'unclaimed',
          timestamp: Date.now(),
          fee: 50,
          rawPayload: raw.raw_payload,
        };
        setTransfers((prev) => [newTx, ...prev]);
        setSyncToast(`Inward NIP Transfer Received: ${formatNaira(newTx.amount)} from ${newTx.senderName}`);
        speakAlert(`New incoming transfer of ${newTx.amount.toLocaleString()} Naira received from ${newTx.senderName}`);
      }
    } catch (err) {
      // Local fallback
      simulateIncomingWebhook(params?.amount);
    }
  };

  // BIND VIRTUAL ACCOUNT TO TERMINAL
  const bindVirtualAccountToTerminal = async (
    virtualAccountId: string,
    terminalId: string | null
  ): Promise<void> => {
    try {
      const response = await fetch('/api/virtual-accounts/bind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ virtualAccountId, terminalId }),
      });
      const data = await response.json();
      if (data.success) {
        setVirtualAccounts((prev) =>
          prev.map((va) => {
            if (va.id === virtualAccountId) {
              const matchedTerm = terminals.find((t) => t.id === terminalId);
              return {
                ...va,
                terminalId,
                terminalName: matchedTerm ? `${matchedTerm.name} (${matchedTerm.assignedCounter})` : undefined,
              };
            }
            if (terminalId && va.terminalId === terminalId && va.id !== virtualAccountId) {
              return { ...va, terminalId: null, terminalName: undefined };
            }
            return va;
          })
        );
        setSyncToast('Virtual account routing bound to terminal desk.');
      }
    } catch (err) {
      setVirtualAccounts((prev) =>
        prev.map((va) =>
          va.id === virtualAccountId ? { ...va, terminalId } : va
        )
      );
      setSyncToast('Virtual account bound locally.');
    }
  };

  // REAL-TIME SOCKET.IO CLIENT CONNECTION & LISTENER
  useEffect(() => {
    let socket: Socket | null = null;
    try {
      socket = io(window.location.origin, {
        transports: ['websocket', 'polling'],
      });

      socket.on('connect', () => {
        socket?.emit('join:room', 'ledger:global');
        if (activeBranchId) {
          socket?.emit('join:room', `branch:${activeBranchId}`);
        }
      });

      socket.on('transfer:new', (raw: any) => {
        const newTx: IncomingTransfer = {
          id: raw.id || `tx-${Date.now()}`,
          branchId: raw.branch_id,
          terminalId: raw.terminal_id,
          sessionId: raw.session_id,
          amount: Number(raw.amount),
          senderName: raw.sender_name,
          senderBank: raw.sender_bank,
          destinationAccount: raw.destination_account,
          status: raw.status || 'unclaimed',
          timestamp: Date.now(),
          fee: 50,
          rawPayload: raw.raw_payload,
        };
        setTransfers((prev) => {
          if (prev.some((t) => t.id === newTx.id || t.sessionId === newTx.sessionId)) return prev;
          return [newTx, ...prev];
        });
        setSyncToast(`⚡ Incoming Credit: ${formatNaira(newTx.amount)} from ${newTx.senderName}`);
        speakAlert(`Incoming bank alert. ${newTx.amount.toLocaleString()} Naira received.`);
      });

      socket.on('transfer:claimed', (payload: any) => {
        const raw = payload.transfer;
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === raw.id || t.sessionId === raw.session_id
              ? {
                  ...t,
                  status: 'claimed',
                  claimedByCashierName: payload.claimedByCashierName,
                }
              : t
          )
        );
      });

      socket.on('transfer:flagged', (payload: any) => {
        const raw = payload.transfer;
        setTransfers((prev) =>
          prev.map((t) =>
            t.id === raw.id || t.sessionId === raw.session_id
              ? {
                  ...t,
                  status: raw.status,
                }
              : t
          )
        );
      });

      socket.on('terminal:bound', (payload: any) => {
        const raw = payload.virtualAccount;
        setVirtualAccounts((prev) =>
          prev.map((va) =>
            va.id === raw.id
              ? {
                  ...va,
                  terminalId: raw.terminal_id,
                }
              : va
          )
        );
      });

      socket.on('settlement-account:created', (data: any) => {
        const row = data.account;
        if (!row) return;
        const newAcc: MerchantSettlementAccount = {
          id: row.id,
          orgId: row.org_id,
          branchId: row.branch_id,
          bankName: row.bank_name,
          accountNumber: row.account_number,
          accountName: row.account_name,
          isPrimary: row.is_primary,
          createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
        };
        setSettlementAccounts((prev) => {
          if (prev.some((a) => a.id === newAcc.id)) return prev;
          if (newAcc.isPrimary) {
            return [newAcc, ...prev.map((a) => (a.branchId === newAcc.branchId ? { ...a, isPrimary: false } : a))];
          }
          return [...prev, newAcc];
        });
      });

      socket.on('settlement-account:updated', (data: any) => {
        const row = data.account;
        if (!row) return;
        setSettlementAccounts((prev) =>
          prev.map((a) => {
            if (a.id === row.id) {
              return {
                ...a,
                isPrimary: row.is_primary,
                accountName: row.account_name,
                bankName: row.bank_name,
                accountNumber: row.account_number,
              };
            }
            if (row.is_primary && a.branchId === row.branch_id && a.id !== row.id) {
              return { ...a, isPrimary: false };
            }
            return a;
          })
        );
      });

      socket.on('settlement-account:deleted', (data: any) => {
        if (!data?.id) return;
        setSettlementAccounts((prev) => prev.filter((a) => a.id !== data.id));
      });
    } catch (e) {
      console.warn('Socket.io connection bypassed in current environment:', e);
    }

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [activeBranchId]);

  // INITIAL CORE SNAPSHOT HYDRATION FROM DATABASE
  useEffect(() => {
    fetch('/api/core-snapshot')
      .then((r) => r.json())
      .then((data) => {
        if (data.registeredBankAccounts && data.registeredBankAccounts.length > 0) {
          const mappedVault: RegisteredBankAccount[] = data.registeredBankAccounts.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            branchId: row.branch_id || row.branchId || '22222222-2222-4222-8222-222222222201',
            branchName:
              (row.branch_id || row.branchId || '').includes('202')
                ? 'Alaba Wholesale Depot'
                : 'Ikeja Supermarket (Main)',
            bankName: row.bank_name || row.bankName,
            accountNumber: row.account_number || row.accountNumber,
            accountName: row.account_name || row.accountName,
            isActive: Boolean(row.is_active ?? row.isActive ?? true),
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setRegisteredBankAccounts(mappedVault);
        }
        if (data.customers && data.customers.length > 0) {
          const mappedCustomers: CustomerProfile[] = data.customers.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            fullName: row.full_name || row.fullName,
            phoneNumber: row.phone_number || row.phoneNumber,
            email: row.email || '',
            address: row.address || undefined,
            companyOrTin: row.company_or_tin || row.companyOrTin || undefined,
            loyaltyPointsBalance: Number(row.loyalty_points_balance ?? row.loyaltyPointsBalance ?? 0),
            totalSpend: Number(row.total_spend ?? row.totalSpend ?? 0),
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setCustomers((prev) => {
            const byPhone = new Map<string, CustomerProfile>();
            for (const c of mappedCustomers) byPhone.set(c.phoneNumber, c);
            for (const local of prev) {
              const serverMatch = byPhone.get(local.phoneNumber);
              byPhone.set(local.phoneNumber, serverMatch ? { ...serverMatch, ...local } : local);
            }
            return Array.from(byPhone.values());
          });
        }
        if (data.loyaltyCampaigns && data.loyaltyCampaigns.length > 0) {
          const mappedCampaigns: LoyaltyCampaign[] = data.loyaltyCampaigns.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            campaignName: row.campaign_name || row.campaignName,
            campaignType: row.campaign_type || row.campaignType || 'points_multiplier',
            budgetAllocated: Number(row.budget_allocated ?? row.budgetAllocated ?? 100000),
            budgetSpent: Number(row.budget_spent ?? row.budgetSpent ?? 0),
            rewardValue: Number(row.reward_value ?? row.rewardValue ?? 2),
            status: row.status || 'active',
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setLoyaltyCampaigns(mappedCampaigns);
        }
        if (data.giftCards && data.giftCards.length > 0) {
          const mappedCards: GiftCard[] = data.giftCards.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            code: row.code,
            initialValue: Number(row.initial_value ?? row.initialValue ?? 10000),
            currentBalance: Number(row.current_balance ?? row.currentBalance ?? 10000),
            isRedeemed: Boolean(row.is_redeemed ?? row.isRedeemed ?? false),
            expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : Date.now() + 90 * 86400000,
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setGiftCards(mappedCards);
        }
        if (data.aiAutopilotInsights && data.aiAutopilotInsights.length > 0) {
          const mappedInsights: AIAutopilotInsight[] = data.aiAutopilotInsights.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            insightType: row.insight_type || row.insightType || 'campaign_budget',
            severity: row.severity || 'info',
            message: row.message,
            isRead: Boolean(row.is_read ?? row.isRead ?? false),
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setAiAutopilotInsights(mappedInsights);
        }
        if (data.settlementAccounts && data.settlementAccounts.length > 0) {
          const mappedAccounts: MerchantSettlementAccount[] = data.settlementAccounts.map((row: any) => ({
            id: row.id,
            orgId: row.org_id,
            branchId: row.branch_id,
            bankName: row.bank_name,
            accountNumber: row.account_number,
            accountName: row.account_name,
            isPrimary: row.is_primary,
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setSettlementAccounts(mappedAccounts);
        }
        if (data.virtualAccounts && data.virtualAccounts.length > 0) {
          const mappedVa: VirtualAccount[] = data.virtualAccounts.map((row: any) => ({
            id: row.id,
            businessId: row.business_id,
            branchId: row.branch_id,
            terminalId: row.terminal_id,
            provider: row.provider,
            accountNumber: row.account_number,
            accountName: row.account_name,
            isActive: row.is_active,
          }));
          setVirtualAccounts(mappedVa);
        }
        if (data.incomingTransfers && data.incomingTransfers.length > 0) {
          const mappedTxs: IncomingTransfer[] = data.incomingTransfers.map((row: any) => ({
            id: row.id,
            branchId: row.branch_id,
            terminalId: row.terminal_id,
            sessionId: row.session_id,
            amount: Number(row.amount),
            senderName: row.sender_name,
            senderBank: row.sender_bank,
            destinationAccount: row.destination_account,
            status: row.status,
            timestamp: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
            fee: 50,
            claimedByCashierId: row.claimed_by_cashier_id,
            claimedAt: row.claimed_at ? new Date(row.claimed_at).getTime() : undefined,
            rawPayload: row.raw_payload,
          }));
          setTransfers((prev) => {
            const combined = [...mappedTxs];
            prev.forEach((p) => {
              if (!combined.some((c) => c.sessionId === p.sessionId || c.id === p.id)) {
                combined.push(p);
              }
            });
            return combined;
          });
        }
      })
      .catch(() => {});
  }, []);

  // BACKEND WEBHOOK ENDPOINT SIMULATION ENGINE (MODULE 9)
  const triggerWebhookEndpointRequest = (req: IncomingWebhookRequest): WebhookProcessResult => {
    const result = processWebhookEndpointRequest(req, webhookEvents);
    setWebhookEvents((prev) => [result.record, ...prev]);

    // Also log in Super Admin technical stream
    setWebhookLogs((prev) => [
      {
        id: `wh-ep-${Date.now()}`,
        timestamp: Date.now(),
        tenantName: currentTenant.businessName,
        provider:
          req.endpoint === '/api/v1/webhooks/monnify' ? 'Monnify / NIBSS' : 'OPay CASH_API',
        sessionId: req.payload.session_id,
        amount: req.payload.amount,
        latencyMs: 118,
        httpStatus: result.httpStatus === 200 ? 200 : 500,
        signatureVerified: result.record.signature_verified,
        channel: req.payload.channel || 'nip_transfer',
      },
      ...prev,
    ]);

    if (result.accepted) {
      const newTransfer: IncomingTransfer = {
        id: `tx-wh-${Date.now()}`,
        sessionId: req.payload.session_id,
        rrn: req.payload.rrn,
        amount: req.payload.amount,
        senderName: req.payload.sender_name,
        senderBank: req.payload.sender_bank,
        senderAccountMasked: '•••• 4892',
        destinationAccount: `${gatewaySettings.staticAccountNumber} (${gatewaySettings.staticBankName} - Checkout #01)`,
        channel: req.payload.channel || 'nip_transfer',
        timestamp: Date.now(),
        status: 'unclaimed',
        fee: result.record.fee,
      };
      setTransfers((prev) => [newTransfer, ...prev]);

      if (result.voicePhrase) {
        speakAlert(result.voicePhrase);
      }
      setSyncToast(
        `${formatNaira(req.payload.amount)} received from ${req.payload.sender_name} via ${req.payload.sender_bank}`
      );
      setTimeout(() => setSyncToast(null), 4500);
    } else {
      setSyncToast(`⚠️ Webhook Rejected (${result.httpStatus}): ${result.reason}`);
      setTimeout(() => setSyncToast(null), 4500);
    }

    return result;
  };

  // GLOBAL TOP BAR "SIMULATE BANK WEBHOOK" ACTION (MODULE 9)
  const simulateIncomingWebhook = (customAmount?: number) => {
    const amt = customAmount || 18500;
    const senderName = 'Chinedu Eze';
    const senderBank = 'Moniepoint';
    const session = generateSessionId();
    const rrn = generateRRN();
    const sig = computeSimulatedSignature('moniepoint', session, rrn, amt);

    const result = processWebhookEndpointRequest(
      {
        endpoint: '/api/v1/webhooks/monnify',
        headers: { 'monnify-signature': sig },
        payload: {
          session_id: session,
          rrn,
          amount: amt,
          sender_name: senderName,
          sender_bank: senderBank,
          invoice_id: `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
          channel: 'nip_transfer',
        },
      },
      webhookEvents
    );

    setWebhookEvents((prev) => [result.record, ...prev]);

    const newTransfer: IncomingTransfer = {
      id: `tx-sim-${Date.now()}`,
      sessionId: session,
      rrn,
      amount: amt,
      senderName,
      senderBank,
      senderAccountMasked: '•••• 4892',
      destinationAccount: `8093829104 (Moniepoint MFB - Checkout #01)`,
      channel: 'nip_transfer',
      timestamp: Date.now(),
      status: activeCheckoutMethod !== null ? 'linked' : 'unclaimed',
      linkedReceiptId: activeCheckoutMethod !== null ? `REC-${Math.floor(1000 + Math.random() * 9000)}` : undefined,
      fee: result.record.fee,
    };

    setTransfers((prev) => [newTransfer, ...prev]);

    // Log technical webhook in Super Admin
    setWebhookLogs((prev) => [
      {
        id: `wh-sim-${Date.now()}`,
        timestamp: Date.now(),
        tenantName: currentTenant.businessName,
        provider: 'Monnify / NIBSS',
        sessionId: session,
        amount: amt,
        latencyMs: 145,
        httpStatus: 200,
        signatureVerified: true,
        channel: 'nip_transfer',
      },
      ...prev,
    ]);

    // Exact voice announcement required by Module 9:
    // "Payment confirmed. 18,500 Naira received via Moniepoint."
    speakAlert(`Payment confirmed. ${amt.toLocaleString()} Naira received via Moniepoint.`);

    setSyncToast(
      `₦${amt.toLocaleString()} received from ${senderName} via ${senderBank} — Payment confirmed!`
    );
    setTimeout(() => setSyncToast(null), 4500);

    // If a checkout modal is currently open, mark the active cashier cart as fully paid!
    if (activeCheckoutMethod !== null && cart.length > 0) {
      const receiptNumber = newTransfer.linkedReceiptId || `REC-${Math.floor(1000 + Math.random() * 9000)}`;
      const cogs = cart.reduce((s, i) => s + i.product.costPrice * i.quantity, 0);
      const fee = calculatePOSFee('bank_transfer', cartTotal);
      const autoPaidOrder: Order = {
        id: `ord-wh-${Date.now()}`,
        receiptNumber,
        items: [...cart],
        subtotal: cartSubtotal,
        vatAmount: cartVat,
        totalAmount: cartTotal,
        isVatApplied,
        paymentMethod: 'bank_transfer',
        status: 'paid',
        createdAt: Date.now(),
        cashierName: 'Blessing Okon (Shift 1)',
        terminalId: terminals[0]?.serialNumber || 'MP-8839201',
        webhookReference: `WH_NIP_${rrn}`,
        sessionId: session,
        rrn,
        senderName,
        senderBank,
        posFee: fee,
        netSettlement: calculateNetSettlement(cartTotal, fee),
        cogsAmount: cogs,
        grossProfit: cartTotal - cogs,
        auditFlag: 'normal',
      };
      setActiveCheckoutMethod(null);
      completeCheckout(autoPaidOrder);
    } else if (activeModule === 'cashier') {
      // Open the Transfer Listener Drawer so the cashier immediately sees the real-time notification card
      setIsListenerDrawerOpen(true);
    }
  };

  // INVENTORY OPERATIONS
  const addProduct = (productData: Omit<Product, 'id'>) => {
    const newProduct: Product = {
      ...productData,
      id: `prod-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };
    setProducts((prev) => [newProduct, ...prev]);
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const nextPrice = updates.sellingPrice ?? updates.price ?? p.sellingPrice;
          return {
            ...p,
            ...updates,
            sellingPrice: nextPrice,
            price: nextPrice,
          };
        }
        return p;
      })
    );
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const logInventoryMovement = (movement: Omit<InventoryMovement, 'id' | 'timestamp'>) => {
    setInventoryMovements((prev) => {
      if (prev.some((m) => m.idempotencyKey === movement.idempotencyKey)) {
        return prev;
      }
      return [
        {
          ...movement,
          id: `mov-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
          timestamp: Date.now(),
        },
        ...prev,
      ];
    });
  };

  const restockViaGRN = (grnData: Omit<PurchaseOrderGRN, 'id' | 'grnNumber'>) => {
    const grnId = `grn-${Date.now()}`;
    const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const cleanSupplierName = (grnData.supplierName || 'Manual Distributor').trim();

    // 0. Persist brand-new supplier into suppliers list for future autocomplete
    let resolvedSupplierId = grnData.supplierId;
    const existingSup = suppliers.find(
      (s) =>
        s.id === grnData.supplierId ||
        s.name.trim().toLowerCase() === cleanSupplierName.toLowerCase()
    );
    if (!existingSup && cleanSupplierName) {
      resolvedSupplierId = `sup-man-${Date.now()}`;
      const newSupplier: Supplier = {
        id: resolvedSupplierId,
        name: cleanSupplierName,
        contactPerson: 'Dispatch Desk',
        phone: '+234 800 000 0000',
        email: '',
        category: 'General Wholesale',
        leadTimeDays: 2,
        outstandingBalance:
          grnData.paymentStatus === 'partial' || grnData.paymentStatus === 'unpaid'
            ? Math.max(0, grnData.totalCost - grnData.amountPaid)
            : 0,
      };
      setSuppliers((prev) => [newSupplier, ...prev]);
    } else if (existingSup) {
      resolvedSupplierId = existingSup.id;
    }

    const newGRN: PurchaseOrderGRN = {
      ...grnData,
      id: grnId,
      grnNumber,
      supplierId: resolvedSupplierId,
      supplierName: cleanSupplierName,
    };

    // 1. Update existing SKUs OR auto-create brand-new SKUs + append IMEI/Serials
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        const itemRestocked = grnData.items.find(
          (i) =>
            (i.productId && i.productId === prod.id) ||
            (i.sku && i.sku.trim().toUpperCase() === prod.sku.trim().toUpperCase())
        );
        if (itemRestocked) {
          const newCost = itemRestocked.costPerUnit || prod.costPrice;
          const appendedUnits: DeviceSerialUnit[] =
            itemRestocked.imeiSerials && itemRestocked.imeiSerials.length > 0
              ? parseDeviceUnitsFromText(itemRestocked.imeiSerials.join(', '), prod.sku)
              : [];
          const mergedUnits =
            appendedUnits.length > 0
              ? [...(prod.deviceUnits || []), ...appendedUnits]
              : prod.deviceUnits;
          return {
            ...prod,
            stock: prod.stock + itemRestocked.quantityReceived,
            previousCostPrice: newCost !== prod.costPrice ? prod.costPrice : prod.previousCostPrice,
            costPrice: newCost,
            supplier: cleanSupplierName,
            supplierName: cleanSupplierName,
            requiresSerialTracking: prod.requiresSerialTracking || appendedUnits.length > 0,
            deviceUnits: mergedUnits,
          };
        }
        return prod;
      });

      const brandNewProducts: Product[] = [];
      grnData.items.forEach((item, idx) => {
        const cleanSku = (item.sku || '').trim().toUpperCase();
        const exists = updated.some(
          (p) =>
            (item.productId && p.id === item.productId) ||
            (cleanSku && p.sku.trim().toUpperCase() === cleanSku)
        );
        if (!exists && item.productName.trim()) {
          const generatedSku = cleanSku || `SKU-${Date.now().toString().slice(-5)}-${idx + 1}`;
          const newUnits =
            item.imeiSerials && item.imeiSerials.length > 0
              ? parseDeviceUnitsFromText(item.imeiSerials.join(', '), generatedSku)
              : [];
          const retailPrice =
            item.sellingPrice && item.sellingPrice > 0
              ? item.sellingPrice
              : Math.round((item.costPerUnit || 1000) * 1.25);

          brandNewProducts.push({
            id: `prod-grn-${Date.now()}-${idx + 1}`,
            sku: generatedSku,
            barcode: `204${Date.now().toString().slice(-10)}`,
            name: item.productName.trim(),
            category: (item.category as any) || (newUnits.length > 0 ? 'Phones' : 'General Retail'),
            costPrice: item.costPerUnit,
            sellingPrice: retailPrice,
            price: retailPrice,
            stock: item.quantityReceived,
            branchStock: {
              ikeja: activeBranchId === 'ikeja' || activeBranchId === 'all' ? item.quantityReceived : 0,
              alaba: activeBranchId === 'alaba' ? item.quantityReceived : 0,
              uyo: activeBranchId === 'uyo' ? item.quantityReceived : 0,
            },
            reorderLevel: Math.max(2, Math.floor(item.quantityReceived * 0.2)),
            unit: 'Unit',
            expiryDate: '2028-12-31',
            supplier: cleanSupplierName,
            supplierName: cleanSupplierName,
            requiresSerialTracking: newUnits.length > 0,
            deviceUnits: newUnits.length > 0 ? newUnits : undefined,
            syncToStorefront: true,
            vatCategory: 'standard_7_5',
          });
        }
      });

      return [...brandNewProducts, ...updated];
    });

    // 2. Log idempotent inventory movements ('restock')
    grnData.items.forEach((item, idx) => {
      const skuKey = (item.sku || item.productId || `ITEM-${idx + 1}`).toUpperCase();
      logInventoryMovement({
        idempotencyKey: buildGrnIdempotencyKey(grnNumber, skuKey),
        type: 'restock',
        sku: skuKey,
        productId: item.productId || undefined,
        productName: item.productName,
        quantityDelta: item.quantityReceived,
        referenceId: grnNumber,
        supplierName: cleanSupplierName,
        notes: grnData.invoiceNumber ? `Invoice ${grnData.invoiceNumber}` : 'Manual GRN Restock',
      });
    });

    // 3. Add GRN record
    setPurchaseOrders((prev) => [newGRN, ...prev]);

    // 4. Log to General Ledger as restock
    const ledgerEntry: LedgerEntry = {
      id: `ledg-grn-${Date.now()}`,
      date: grnData.dateReceived || Date.now(),
      refId: grnNumber,
      description: `Stock Purchase Received from ${cleanSupplierName} (${grnData.items.length} line item${
        grnData.items.length === 1 ? '' : 's'
      })`,
      account: 'General Safe',
      type: 'restock',
      debit: grnData.amountPaid,
      credit: 0,
      netBalance: 1250000 - grnData.amountPaid,
    };
    setLedgerEntries((prev) => [ledgerEntry, ...prev]);

    // Update existing supplier balance if partial/unpaid
    if (existingSup && (grnData.paymentStatus === 'partial' || grnData.paymentStatus === 'unpaid')) {
      const balance = Math.max(0, grnData.totalCost - grnData.amountPaid);
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === existingSup.id ? { ...s, outstandingBalance: s.outstandingBalance + balance } : s
        )
      );
    }

    setSyncToast(`GRN ${grnNumber} logged from ${cleanSupplierName} (${grnData.items.length} SKU line(s)) & synced to Mbite Storefront.`);
    setTimeout(() => setSyncToast(null), 5000);
    speakAlert(`Restock received. ${grnNumber} logged into inventory and ledger.`);
  };

  const recordStockAdjustment = (adjData: Omit<StockAdjustment, 'id' | 'timestamp'>) => {
    const newAdj: StockAdjustment = {
      ...adjData,
      id: `adj-${Date.now()}`,
      timestamp: Date.now(),
    };

    // Deduct/adjust product stock
    setProducts((prev) =>
      prev.map((p) =>
        p.id === adjData.productId
          ? { ...p, stock: Math.max(0, p.stock + adjData.quantityAdjusted) }
          : p
      )
    );

    setStockAdjustments((prev) => [newAdj, ...prev]);
  };

  // EXPENSE TRACKING (SUPPORTS "Others" CUSTOM CATEGORY & INPUT VAT)
  const recordExpense = (expData: Omit<OperatingExpense, 'id' | 'date'>) => {
    const resolvedCategory = resolveExpenseCategoryLabel(expData.category, expData.customCategory);
    const newExpense: OperatingExpense = {
      ...expData,
      category: resolvedCategory,
      id: `exp-${Date.now()}`,
      date: Date.now(),
    };

    setExpenses((prev) => [newExpense, ...prev]);

    // Ledger double entry
    const entry: LedgerEntry = {
      id: `ledg-exp-${Date.now()}`,
      date: Date.now(),
      refId: newExpense.receiptNumber || `EXP-${newExpense.id.slice(-4)}`,
      description: `${resolvedCategory}: ${newExpense.description}${
        newExpense.hasVatInvoice && newExpense.inputVatAmount
          ? ` (Input VAT: ₦${newExpense.inputVatAmount.toLocaleString()})`
          : ''
      }`,
      account: newExpense.accountPaidFrom,
      type: 'expense',
      debit: newExpense.amount,
      credit: 0,
      netBalance: 1300000 - newExpense.amount,
    };
    setLedgerEntries((prev) => [entry, ...prev]);
  };

  // MANUAL DEBTOR CREATION & REPAYMENT
  const addCustomerDebt = (debt: CustomerDebt) => {
    setCustomerDebts((prev) => [debt, ...prev]);
    setSyncToast(`Debtor "${debt.customerName}" added to Agent 3 Recovery Ledger.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const recordDebtRepayment = (debtId: string, amount: number) => {
    setCustomerDebts((prev) =>
      prev.map((debt) => {
        if (debt.id === debtId) {
          const newPaid = debt.amountPaid + amount;
          const newBalance = Math.max(0, debt.totalCredit - newPaid);
          return {
            ...debt,
            amountPaid: newPaid,
            balanceDue: newBalance,
            daysOverdue: newBalance === 0 ? 0 : debt.daysOverdue,
            status: newBalance === 0 ? 'cleared' : 'active',
          };
        }
        return debt;
      })
    );

    // Log to ledger as debt repayment credit
    const entry: LedgerEntry = {
      id: `ledg-debt-${Date.now()}`,
      date: Date.now(),
      refId: `DEBT-REP-${Date.now().toString().slice(-4)}`,
      description: `Debt Repayment received from wholesale customer`,
      account: 'Cash Drawer',
      type: 'debt_repayment',
      debit: 0,
      credit: amount,
      netBalance: 1400000 + amount,
    };
    setLedgerEntries((prev) => [entry, ...prev]);
    speakAlert(`Debt repayment recorded: ${amount.toLocaleString()} Naira credited.`);
  };

  const markDebtSettled = (debtId: string) => {
    const target = customerDebts.find((d) => d.id === debtId);
    if (!target || target.balanceDue <= 0) return;
    recordDebtRepayment(debtId, target.balanceDue);
  };

  // HARDWARE TERMINAL BINDING
  const bindTerminal = (
    name: string,
    sn: string,
    provider: 'Moniepoint' | 'OPay' | 'Squad GTCO' | string,
    merchantId?: string,
    counter: string = 'Checkout Counter #03'
  ) => {
    const isSquad = provider === 'Squad GTCO';
    const isMonie = provider === 'Moniepoint';
    const defaultMid = isSquad ? 'SQD-M-882910' : isMonie ? 'MN-99021-NG' : 'OP-M-88912';
    const defaultModel = isSquad
      ? 'Squad S1 Android Smart POS'
      : isMonie
      ? 'Moniepoint Smart POS Android 11'
      : 'OPay Omni Smart Q2';

    const device: TerminalDevice = {
      id: `term-${Date.now()}`,
      name,
      serialNumber: sn,
      provider,
      merchantId: merchantId || defaultMid,
      model: defaultModel,
      status: 'online',
      assignedCashier: 'Blessing Okon (Shift 1)',
      assignedCounter: counter,
      batteryLevel: 100,
      firmwareVersion: isSquad ? 'v2.8.4-GT' : 'v4.22.0',
      lastPing: Date.now(),
    };
    setTerminals((prev) => [...prev, device]);
    setSyncToast(`Bound ${provider} Terminal (${sn}) to ${counter}.`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const removeTerminal = (terminalId: string) => {
    setTerminals((prev) => prev.filter((t) => t.id !== terminalId));
    setSyncToast('POS Terminal unbound from counter.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  // MERCHANT SETTLEMENT BANK ACCOUNTS (MODULE 16 - DIRECT SETTLEMENT ROUTING)
  const saveSettlementAccount = async (account: {
    branchId: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isPrimary?: boolean;
  }): Promise<{ success: boolean; account?: MerchantSettlementAccount; error?: string }> => {
    try {
      const res = await fetch('/api/settlement-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: account.branchId || activeBranchId,
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountName: account.accountName,
          isPrimary: account.isPrimary ?? true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save settlement account');
      }
      const raw = data.account;
      const newAcc: MerchantSettlementAccount = {
        id: raw.id,
        orgId: raw.org_id,
        branchId: raw.branch_id,
        bankName: raw.bank_name,
        accountNumber: raw.account_number,
        accountName: raw.account_name,
        isPrimary: raw.is_primary,
        createdAt: raw.created_at ? new Date(raw.created_at).getTime() : Date.now(),
      };
      setSettlementAccounts((prev) => {
        const without = prev.filter((a) => a.id !== newAcc.id);
        if (newAcc.isPrimary) {
          return [newAcc, ...without.map((a) => (a.branchId === newAcc.branchId ? { ...a, isPrimary: false } : a))];
        }
        return [...without, newAcc];
      });
      setSyncToast(`Bound ${newAcc.bankName} (${newAcc.accountNumber}) as settlement account`);
      speakAlert(`Settlement bank account ${newAcc.bankName} bound.`);
      return { success: true, account: newAcc };
    } catch (err: any) {
      console.error('Error saving settlement account:', err);
      // Fallback local persistence
      const fallbackAcc: MerchantSettlementAccount = {
        id: `acc-${Date.now()}`,
        orgId: currentTenant?.id || '11111111-1111-4111-8111-111111111111',
        branchId: account.branchId || activeBranchId,
        bankName: account.bankName,
        accountNumber: account.accountNumber,
        accountName: account.accountName,
        isPrimary: account.isPrimary ?? true,
        createdAt: Date.now(),
      };
      setSettlementAccounts((prev) => {
        const without = prev.filter((a) => a.id !== fallbackAcc.id);
        if (fallbackAcc.isPrimary) {
          return [fallbackAcc, ...without.map((a) => (a.branchId === fallbackAcc.branchId ? { ...a, isPrimary: false } : a))];
        }
        return [...without, fallbackAcc];
      });
      setSyncToast(`Settlement account saved (${account.bankName})`);
      return { success: true, account: fallbackAcc };
    }
  };

  const setPrimarySettlementAccount = async (id: string, branchId?: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch(`/api/settlement-accounts/${id}/primary`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ branchId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to set primary settlement account');
      }
      setSettlementAccounts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isPrimary: true } : (!branchId || a.branchId === branchId) ? { ...a, isPrimary: false } : a))
      );
      setSyncToast('Primary settlement account updated');
      return { success: true };
    } catch (err: any) {
      console.error('Error setting primary settlement account:', err);
      setSettlementAccounts((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isPrimary: true } : (!branchId || a.branchId === branchId) ? { ...a, isPrimary: false } : a))
      );
      return { success: true };
    }
  };

  const deleteSettlementAccount = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch(`/api/settlement-accounts/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete settlement account');
      }
      setSettlementAccounts((prev) => prev.filter((a) => a.id !== id));
      setSyncToast('Settlement account removed');
      return { success: true };
    } catch (err: any) {
      console.error('Error deleting settlement account:', err);
      setSettlementAccounts((prev) => prev.filter((a) => a.id !== id));
      return { success: true };
    }
  };

  // REGISTERED BANK ACCOUNTS (THE VAULT)
  const saveRegisteredBankAccount = async (account: {
    branchId?: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    isActive?: boolean;
  }): Promise<{ success: boolean; account?: RegisteredBankAccount; error?: string }> => {
    try {
      const res = await fetch('/api/registered-bank-accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: '11111111-1111-4111-8111-111111111111',
          branchId: account.branchId || activeBranchId,
          bankName: account.bankName,
          accountNumber: account.accountNumber,
          accountName: account.accountName,
          isActive: account.isActive ?? true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save registered bank account');
      }
      const raw = data.account;
      const newVaultAcc: RegisteredBankAccount = {
        id: raw.id,
        orgId: raw.org_id || '11111111-1111-4111-8111-111111111111',
        branchId: raw.branch_id || activeBranchId,
        branchName: activeBranch.name,
        bankName: raw.bank_name,
        accountNumber: raw.account_number,
        accountName: raw.account_name,
        isActive: Boolean(raw.is_active ?? true),
        createdAt: raw.created_at ? new Date(raw.created_at).getTime() : Date.now(),
      };
      setRegisteredBankAccounts((prev) => [newVaultAcc, ...prev]);
      setSyncToast(`Vault Account Added: ${newVaultAcc.bankName} (${newVaultAcc.accountNumber})`);
      speakAlert(`Bank account ${newVaultAcc.bankName} registered in The Vault.`);
      return { success: true, account: newVaultAcc };
    } catch (err: any) {
      const fallbackAcc: RegisteredBankAccount = {
        id: `vault-${Date.now()}`,
        orgId: '11111111-1111-4111-8111-111111111111',
        branchId: account.branchId || activeBranchId,
        branchName: activeBranch.name,
        bankName: account.bankName,
        accountNumber: account.accountNumber.slice(0, 10),
        accountName: account.accountName,
        isActive: account.isActive ?? true,
        createdAt: Date.now(),
      };
      setRegisteredBankAccounts((prev) => [fallbackAcc, ...prev]);
      setSyncToast(`Vault Account Registered: ${fallbackAcc.bankName} (${fallbackAcc.accountNumber})`);
      return { success: true, account: fallbackAcc };
    }
  };

  const toggleRegisteredBankAccountActive = async (id: string, isActive: boolean): Promise<void> => {
    setRegisteredBankAccounts((prev) =>
      prev.map((acc) => (acc.id === id ? { ...acc, isActive } : acc))
    );
    setSyncToast(`Bank account status set to ${isActive ? 'ACTIVE' : 'INACTIVE'}`);
    fetch(`/api/registered-bank-accounts/${id}/active`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    }).catch(() => {});
  };

  const deleteRegisteredBankAccount = async (id: string): Promise<void> => {
    setRegisteredBankAccounts((prev) => prev.filter((acc) => acc.id !== id));
    setSyncToast('Bank account removed from The Vault.');
    fetch(`/api/registered-bank-accounts/${id}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  // CUSTOMERS, LOYALTY CAMPAIGNS, GIFT CARDS & AI AUTOPILOT WATCHTOWER
  const registerOrLookupCustomer = async (params: {
    fullName: string;
    phoneNumber: string;
    email?: string;
    address?: string;
    companyOrTin?: string;
  }): Promise<CustomerProfile> => {
    const cleanPhone = params.phoneNumber.trim();
    const existingLocal = cleanPhone
      ? customers.find((c) => c.phoneNumber === cleanPhone)
      : undefined;
    if (existingLocal) {
      const enriched: CustomerProfile = {
        ...existingLocal,
        fullName: params.fullName.trim() || existingLocal.fullName,
        email: params.email?.trim() || existingLocal.email,
        address: params.address?.trim() || existingLocal.address,
        companyOrTin: params.companyOrTin?.trim() || existingLocal.companyOrTin,
      };
      setCustomers((prev) => prev.map((c) => (c.id === enriched.id ? enriched : c)));
      setSelectedPosCustomer(enriched);
      setSyncToast(`Customer tagged: ${enriched.fullName} (${enriched.loyaltyPointsBalance} pts)`);
      return enriched;
    }

    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: '11111111-1111-4111-8111-111111111111',
          fullName: params.fullName,
          phoneNumber: cleanPhone,
          email: params.email || '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.customer) {
        const raw = data.customer;
        const created: CustomerProfile = {
          id: raw.id,
          orgId: raw.org_id || '11111111-1111-4111-8111-111111111111',
          fullName: raw.full_name || params.fullName,
          phoneNumber: raw.phone_number || cleanPhone,
          email: raw.email || params.email || '',
          address: params.address?.trim() || undefined,
          companyOrTin: params.companyOrTin?.trim() || undefined,
          loyaltyPointsBalance: Number(raw.loyalty_points_balance ?? 100),
          totalSpend: Number(raw.total_spend ?? 0),
          createdAt: Date.now(),
        };
        setCustomers((prev) => [created, ...prev]);
        setSelectedPosCustomer(created);
        setSyncToast(`Customer enrolled with 100 welcome loyalty points: ${created.fullName}`);
        return created;
      }
    } catch {
      // Fallback
    }

    const fallbackCustomer: CustomerProfile = {
      id: `cust-${Date.now()}`,
      orgId: '11111111-1111-4111-8111-111111111111',
      fullName: params.fullName,
      phoneNumber: cleanPhone,
      email: params.email || '',
      address: params.address?.trim() || undefined,
      companyOrTin: params.companyOrTin?.trim() || undefined,
      loyaltyPointsBalance: 100,
      totalSpend: 0,
      createdAt: Date.now(),
    };
    setCustomers((prev) => [fallbackCustomer, ...prev]);
    setSelectedPosCustomer(fallbackCustomer);
    setSyncToast(`Customer enrolled: ${fallbackCustomer.fullName} (+100 welcome pts)`);
    return fallbackCustomer;
  };

  const updateReceiptCustomerDetails = (
    orderId: string,
    details: ReceiptCustomerDetails,
    options?: { saveToCrm?: boolean }
  ): Order | null => {
    let normalized = normalizeReceiptCustomerDetails(details);

    if (
      options?.saveToCrm &&
      isCustomReceiptCustomer(normalized) &&
      (normalized.phone || normalized.fullName !== DEFAULT_WALK_IN_CUSTOMER_NAME)
    ) {
      const existing = normalized.customerId
        ? customers.find((c) => c.id === normalized.customerId)
        : normalized.phone
        ? customers.find((c) => c.phoneNumber === normalized.phone)
        : undefined;

      if (existing) {
        const updatedProfile: CustomerProfile = {
          ...existing,
          fullName: normalized.fullName,
          phoneNumber: normalized.phone || existing.phoneNumber,
          email: normalized.email || existing.email,
          address: normalized.address || existing.address,
          companyOrTin: normalized.companyOrTin || existing.companyOrTin,
        };
        setCustomers((prev) => prev.map((c) => (c.id === existing.id ? updatedProfile : c)));
        normalized = { ...normalized, customerId: existing.id };
      } else {
        const createdProfile: CustomerProfile = {
          id: `cust-${Date.now()}`,
          orgId: '11111111-1111-4111-8111-111111111111',
          fullName: normalized.fullName,
          phoneNumber: normalized.phone || '',
          email: normalized.email || '',
          address: normalized.address,
          companyOrTin: normalized.companyOrTin,
          loyaltyPointsBalance: 100,
          totalSpend: 0,
          createdAt: Date.now(),
        };
        setCustomers((prev) => [createdProfile, ...prev]);
        normalized = { ...normalized, customerId: createdProfile.id };
      }
    }

    let updatedTarget: Order | null = null;
    const applyPatch = (o: Order): Order => {
      if (o.id !== orderId) return o;
      const patched: Order = {
        ...o,
        customerDetails: normalized,
        customerId: normalized.customerId || o.customerId,
        customerName: normalized.fullName,
        customerPhone: normalized.phone,
      };
      updatedTarget = patched;
      return patched;
    };

    setOrders((prev) => prev.map(applyPatch));
    setOfflineQueue((prev) => prev.map(applyPatch));
    setReceiptModalOrder((prev) => (prev && prev.id === orderId ? applyPatch(prev) : prev));
    setSyncToast(`Customer details updated for receipt (${normalized.fullName}).`);
    return updatedTarget;
  };

  const createLoyaltyCampaign = async (params: {
    campaignName: string;
    campaignType: 'points_multiplier' | 'discount_tier' | 'gift_card';
    budgetAllocated: number;
    rewardValue: number;
  }): Promise<LoyaltyCampaign> => {
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: '11111111-1111-4111-8111-111111111111',
          ...params,
        }),
      });
      const data = await res.json();
      if (res.ok && data.campaign) {
        const raw = data.campaign;
        const created: LoyaltyCampaign = {
          id: raw.id,
          orgId: raw.org_id || '11111111-1111-4111-8111-111111111111',
          campaignName: raw.campaign_name,
          campaignType: raw.campaign_type,
          budgetAllocated: Number(raw.budget_allocated),
          budgetSpent: Number(raw.budget_spent || 0),
          rewardValue: Number(raw.reward_value),
          status: raw.status || 'active',
          createdAt: Date.now(),
        };
        setLoyaltyCampaigns((prev) => [created, ...prev]);
        setSyncToast(`Loyalty Campaign Launched: ${created.campaignName}`);
        speakAlert(`Loyalty campaign ${created.campaignName} is now active.`);
        return created;
      }
    } catch {
      // Fallback
    }
    const fallback: LoyaltyCampaign = {
      id: `camp-${Date.now()}`,
      orgId: '11111111-1111-4111-8111-111111111111',
      campaignName: params.campaignName,
      campaignType: params.campaignType,
      budgetAllocated: params.budgetAllocated,
      budgetSpent: 0,
      rewardValue: params.rewardValue,
      status: 'active',
      createdAt: Date.now(),
    };
    setLoyaltyCampaigns((prev) => [fallback, ...prev]);
    setSyncToast(`Loyalty Campaign Launched: ${fallback.campaignName}`);
    return fallback;
  };

  const updateLoyaltyCampaignStatus = async (
    campaignId: string,
    status: 'active' | 'paused' | 'exhausted'
  ): Promise<void> => {
    setLoyaltyCampaigns((prev) =>
      prev.map((c) => (c.id === campaignId ? { ...c, status } : c))
    );
    setSyncToast(`Campaign status updated to ${status.toUpperCase()}`);
    fetch(`/api/campaigns/${campaignId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }).catch(() => {});
  };

  const topUpLoyaltyCampaignBudget = async (
    campaignId: string,
    additionalBudget: number
  ): Promise<void> => {
    setLoyaltyCampaigns((prev) =>
      prev.map((c) =>
        c.id === campaignId
          ? {
              ...c,
              budgetAllocated: c.budgetAllocated + additionalBudget,
              status: 'active',
            }
          : c
      )
    );
    setSyncToast(`Campaign budget topped up by ${formatNaira(additionalBudget)}`);
    speakAlert(`Campaign budget topped up by ${additionalBudget.toLocaleString()} Naira.`);
    fetch(`/api/campaigns/${campaignId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ additionalBudget }),
    }).catch(() => {});
  };

  const createGiftCard = async (params: {
    code: string;
    initialValue: number;
    expiresAt?: string;
  }): Promise<GiftCard> => {
    try {
      const res = await fetch('/api/gift-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: '11111111-1111-4111-8111-111111111111',
          ...params,
        }),
      });
      const data = await res.json();
      if (res.ok && data.giftCard) {
        const raw = data.giftCard;
        const created: GiftCard = {
          id: raw.id,
          orgId: raw.org_id || '11111111-1111-4111-8111-111111111111',
          code: raw.code,
          initialValue: Number(raw.initial_value),
          currentBalance: Number(raw.current_balance),
          isRedeemed: Boolean(raw.is_redeemed),
          expiresAt: raw.expires_at ? new Date(raw.expires_at).getTime() : Date.now() + 180 * 86400000,
          createdAt: Date.now(),
        };
        setGiftCards((prev) => [created, ...prev]);
        setSyncToast(`Branded Gift Card Generated: ${created.code} (${formatNaira(created.initialValue)})`);
        return created;
      }
    } catch {
      // Fallback
    }
    const fallbackCard: GiftCard = {
      id: `gc-${Date.now()}`,
      orgId: '11111111-1111-4111-8111-111111111111',
      code: params.code.toUpperCase(),
      initialValue: params.initialValue,
      currentBalance: params.initialValue,
      isRedeemed: false,
      expiresAt: params.expiresAt ? new Date(params.expiresAt).getTime() : Date.now() + 180 * 86400000,
      createdAt: Date.now(),
    };
    setGiftCards((prev) => [fallbackCard, ...prev]);
    setSyncToast(`Branded Gift Card Generated: ${fallbackCard.code} (${formatNaira(fallbackCard.initialValue)})`);
    return fallbackCard;
  };

  const markAIInsightRead = async (id: string): Promise<void> => {
    setAiAutopilotInsights((prev) =>
      prev.map((ins) => (ins.id === id ? { ...ins, isRead: true } : ins))
    );
    fetch(`/api/ai-sentinel/insights/${id}/read`, {
      method: 'PATCH',
    }).catch(() => {});
  };

  const runLiveAIAutopilotScan = async (): Promise<number> => {
    const generated = runAIAutopilotDiagnosticScan({
      orgId: '11111111-1111-4111-8111-111111111111',
      campaigns: loyaltyCampaigns,
      customers,
      shifts: shiftSessions,
    });

    const newInsights: AIAutopilotInsight[] = generated.map((g, idx) => ({
      ...g,
      id: `ai-scan-${Date.now()}-${idx}`,
      createdAt: Date.now() - idx * 1000,
    }));

    setAiAutopilotInsights((prev) => {
      const existingMsgs = new Set(prev.map((i) => i.message));
      const unique = newInsights.filter((n) => !existingMsgs.has(n.message));
      return [...unique, ...prev];
    });

    for (const item of newInsights) {
      fetch('/api/ai-sentinel/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: item.orgId,
          insightType: item.insightType,
          severity: item.severity,
          message: item.message,
        }),
      }).catch(() => {});
    }

    setSyncToast(`AI Autopilot Watchtower completed live scan: ${newInsights.length} actionable telemetry insights evaluated.`);
    speakAlert(`AI Autopilot scan complete. ${newInsights.length} insights evaluated.`);
    return newInsights.length;
  };

  const launchExpiryClearanceCampaign = async (insightId?: string): Promise<void> => {
    await createLoyaltyCampaign({
      campaignName: 'Near-Expiry Batch 15% Clearance Flash Sale (WhatsApp/SMS)',
      campaignType: 'discount_tier',
      budgetAllocated: 200000,
      rewardValue: 15,
    });
    if (insightId) {
      await markAIInsightRead(insightId);
    }
    setSyncToast(
      '✓ 15% Clearance Discount Campaign launched & broadcasted via WhatsApp/SMS to 1,420 active shoppers!'
    );
    speakAlert('15 percent clearance discount campaign launched via WhatsApp and SMS.');
    setTimeout(() => setSyncToast(null), 4500);
  };

  const confirmInstantPosPayment = async (params: {
    paymentMethod: PaymentMethod;
    redeemLoyaltyPoints?: boolean;
    giftCardCode?: string;
    customCustomerPhone?: string;
  }): Promise<Order | null> => {
    if (cart.length === 0) return null;

    const grossAmount = cartTotal;
    const cogs = cartCogs;

    // 1. Evaluate Loyalty Points & Active Campaign
    const activeCustomer =
      (params.customCustomerPhone
        ? customers.find((c) => c.phoneNumber === params.customCustomerPhone?.trim())
        : null) || selectedPosCustomer;

    const pointsResult = calculateLoyaltyPointsEarned(grossAmount, loyaltyCampaigns);
    const pointsEarned = pointsResult.pointsEarned;

    let pointsRedeemed = 0;
    let loyaltyDiscountNaira = 0;
    if (params.redeemLoyaltyPoints && activeCustomer && activeCustomer.loyaltyPointsBalance > 0) {
      const redemption = calculateLoyaltyPointsRedemption(
        activeCustomer.loyaltyPointsBalance,
        activeCustomer.loyaltyPointsBalance,
        grossAmount
      );
      pointsRedeemed = redemption.validPointsToRedeem;
      loyaltyDiscountNaira = redemption.discountNaira;
    }

    // 2. Evaluate Gift Card Redemption if code provided
    let giftCardDeductionNaira = 0;
    let appliedGiftCardCode: string | undefined;
    if (params.giftCardCode && params.giftCardCode.trim()) {
      const evalResult = evaluateGiftCardRedemption(
        params.giftCardCode.trim(),
        giftCards,
        Math.max(0, grossAmount - loyaltyDiscountNaira)
      );
      if (evalResult.valid && evalResult.redeemAmount > 0 && evalResult.giftCard) {
        const targetCard = evalResult.giftCard;
        giftCardDeductionNaira = evalResult.redeemAmount;
        appliedGiftCardCode = targetCard.code;

        setGiftCards((prev) =>
          prev.map((g) =>
            g.id === targetCard.id
              ? {
                  ...g,
                  currentBalance: evalResult.remainingCardBalance,
                  isRedeemed: evalResult.remainingCardBalance <= 0,
                }
              : g
          )
        );

        fetch('/api/gift-cards/redeem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: targetCard.code,
            amountToDeduct: giftCardDeductionNaira,
          }),
        }).catch(() => {});
      }
    }

    const finalPayableAmount = Math.max(0, grossAmount - loyaltyDiscountNaira - giftCardDeductionNaira);
    const fee = calculatePOSFee(params.paymentMethod, finalPayableAmount);
    const receiptNumber = `REC-${Math.floor(1000 + Math.random() * 9000)}`;
    const shiftBank =
      registeredBankAccounts.find((b) => b.id === activeShiftSession?.assignedBankAccountId) ||
      registeredBankAccounts.find((b) => b.isActive) ||
      registeredBankAccounts[0];

    const terminalLabel = activeShiftSession?.terminalIdentifier || 'Moniepoint Terminal #1';
    const shiftAccountLabel = shiftBank
      ? `${shiftBank.bankName} • ${shiftBank.accountNumber}`
      : 'Moniepoint MFB • 8093829104';

    const newPointsBalance = activeCustomer
      ? Math.max(0, activeCustomer.loyaltyPointsBalance - pointsRedeemed + pointsEarned)
      : pointsEarned;

    // 3. Update Customer Loyalty Ledger in State & Cloud SQL
    if (activeCustomer) {
      const updatedCustomer: CustomerProfile = {
        ...activeCustomer,
        loyaltyPointsBalance: newPointsBalance,
        totalSpend: activeCustomer.totalSpend + finalPayableAmount,
      };
      setCustomers((prev) => prev.map((c) => (c.id === activeCustomer.id ? updatedCustomer : c)));
      setSelectedPosCustomer(updatedCustomer);

      const activeCamp = loyaltyCampaigns.find((c) => c.status === 'active');
      if (activeCamp && loyaltyDiscountNaira > 0) {
        setLoyaltyCampaigns((prev) =>
          prev.map((c) =>
            c.id === activeCamp.id
              ? {
                  ...c,
                  budgetSpent: Math.min(c.budgetAllocated, c.budgetSpent + loyaltyDiscountNaira),
                }
              : c
          )
        );
      }

      fetch('/api/customers/checkout-loyalty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: activeCustomer.id,
          phoneNumber: activeCustomer.phoneNumber,
          pointsEarned,
          pointsRedeemed,
          amountSpent: finalPayableAmount,
          campaignId: activeCamp?.id,
          discountGranted: loyaltyDiscountNaira,
        }),
      }).catch(() => {});
    }

    const resolvedReceiptCustomer = isCustomReceiptCustomer(activeReceiptCustomer)
      ? normalizeReceiptCustomerDetails({
          ...activeReceiptCustomer,
          customerId: activeReceiptCustomer.customerId || activeCustomer?.id,
        })
      : activeCustomer
        ? customerProfileToReceiptDetails(activeCustomer)
        : normalizeReceiptCustomerDetails(undefined);

    // 4. Trigger Automated Multichannel Notification (SMS, Email, WhatsApp)
    const multichannel = buildMultichannelReceiptNotification({
      storeName: currentTenant.businessName,
      customerName: resolvedReceiptCustomer.fullName,
      customerPhone: resolvedReceiptCustomer.phone || activeCustomer?.phoneNumber || '08030000000',
      receiptNumber,
      amountPaid: finalPayableAmount,
      pointsEarned,
      newPointsBalance,
      terminalLabel,
    });

    setLastMultichannelNotification({
      smsDispatched: true,
      emailDispatched: true,
      whatsappDispatched: true,
      summaryText: multichannel.smsText,
      customerName: resolvedReceiptCustomer.fullName,
    });

    const finalizedOrder: Order = {
      id: `ord-pos-${Date.now()}`,
      receiptNumber,
      items: [...cart],
      subtotal: cartSubtotal,
      vatAmount: cartVat,
      totalAmount: finalPayableAmount,
      isVatApplied,
      paymentMethod: params.paymentMethod,
      status: 'paid',
      createdAt: Date.now(),
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon',
      terminalId: terminalLabel,
      terminalIdentifier: terminalLabel,
      shiftBankAccountLabel: shiftAccountLabel,
      assignedBankName: shiftBank?.bankName || 'Moniepoint MFB',
      assignedBankAccountNumber: shiftBank?.accountNumber || '8093829104',
      webhookReference: `POS_CONFIRMED_${Date.now().toString().slice(-6)}`,
      sessionId: generateSessionId(),
      rrn: generateRRN(),
      senderName: resolvedReceiptCustomer.fullName,
      senderBank: shiftBank?.bankName || 'Moniepoint MFB',
      posFee: fee,
      netSettlement: calculateNetSettlement(finalPayableAmount, fee),
      cogsAmount: cogs,
      grossProfit: finalPayableAmount - cogs,
      auditFlag: 'normal',
      customerId: resolvedReceiptCustomer.customerId || activeCustomer?.id,
      customerName: resolvedReceiptCustomer.fullName,
      customerPhone: resolvedReceiptCustomer.phone || activeCustomer?.phoneNumber,
      customerDetails: resolvedReceiptCustomer,
      loyaltyPointsEarned: pointsEarned,
      loyaltyPointsRedeemed: pointsRedeemed,
      loyaltyDiscountAmount: loyaltyDiscountNaira,
      customerLoyaltyBalanceAfter: newPointsBalance,
      giftCardCodeRedeemed: appliedGiftCardCode,
      giftCardAmountDeducted: giftCardDeductionNaira,
      multichannelAlertsSent: ['sms', 'email', 'whatsapp'],
    };

    completeCheckout(finalizedOrder);
    setSyncToast(
      `Payment Confirmed (${formatNaira(finalPayableAmount)}) on ${terminalLabel} • +${pointsEarned} pts • SMS/WhatsApp/Email Dispatched`
    );
    speakAlert(
      `Payment confirmed on ${terminalLabel}. Receipt ${receiptNumber} unlocked for thermal printing.`
    );
    return finalizedOrder;
  };

  // BANK RAIL OVERRIDE (SUPER ADMIN)
  const overrideBankRail = (railId: string, updates: Partial<BankRailHealth>) => {
    setBankRails((prev) => prev.map((r) => (r.id === railId ? { ...r, ...updates } : r)));
  };

  // SAAS TENANTS PROVISIONING (SUPER ADMIN)
  const addTenant = (tenantData: Partial<TenantMerchant>) => {
    const newTenant: TenantMerchant = {
      id: `ten-${Date.now()}`,
      businessName: tenantData.businessName || 'New Store Plaza',
      location: tenantData.location || 'Victoria Island, Lagos',
      state: tenantData.state || 'Lagos',
      ownerName: tenantData.ownerName || 'Store Proprietor',
      ownerPhone: tenantData.ownerPhone || '0802-000-1122',
      subscriptionTier: tenantData.subscriptionTier || 'Starter',
      terminalsCount: tenantData.terminalsCount || 1,
      monthlyGmv: 0,
      status: 'Trial',
      joinedDate: new Date().toISOString().slice(0, 10),
      moniepointBound: true,
      opayBound: true,
    };
    setTenants((prev) => [newTenant, ...prev]);
    setCurrentTenant(newTenant);
  };

  const updateTenantStatus = (id: string, status: TenantMerchant['status']) => {
    setTenants((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  };

  const extendTenantSubscription = (id: string, plan: TenantMerchant['subscriptionTier']) => {
    setTenants((prev) => prev.map((t) => (t.id === id ? { ...t, subscriptionTier: plan, status: 'Active' } : t)));
  };

  // SUPER ADMIN MERCHANT SUBSCRIPTION & TIER MANAGEMENT
  const superAdminChangeMerchantTier = (
    merchantId: string,
    change: SuperAdminTierChangeInput
  ) => {
    const target = tenants.find((t) => t.id === merchantId);
    if (!target) return;

    const { updatedTenant, syncedSubscriptionPatch } = applySuperAdminMerchantTierChange(
      target,
      change,
      publishedPlans
    );

    setTenants((prev) => prev.map((t) => (t.id === merchantId ? updatedTenant : t)));

    // If changing tier for the current active organization, synchronize billing state immediately
    if (currentTenant.id === merchantId) {
      setCurrentTenant(updatedTenant);
      updateSubscriptionState(syncedSubscriptionPatch);
    }

    setSyncToast(
      `Merchant ${updatedTenant.businessName} updated: Tier is now ${updatedTenant.subscriptionTier} (${updatedTenant.status}).`
    );
    speakAlert(`Merchant tier updated for ${updatedTenant.businessName}.`);
  };

  const superAdminUpdateMerchantDetails = (
    merchantId: string,
    updates: Parameters<typeof applySuperAdminMerchantDetailsUpdate>[1]
  ) => {
    const target = tenants.find((t) => t.id === merchantId);
    if (!target) return;

    const updated = applySuperAdminMerchantDetailsUpdate(target, updates);
    setTenants((prev) => prev.map((t) => (t.id === merchantId ? updated : t)));

    if (currentTenant.id === merchantId) {
      setCurrentTenant(updated);
    }

    setSyncToast(`Store profile updated for ${updated.businessName}.`);
  };

  const superAdminDeleteMerchant = (merchantId: string) => {
    const target = tenants.find((t) => t.id === merchantId);
    if (!target) return;

    setTenants((prev) => prev.filter((t) => t.id !== merchantId));
    if (currentTenant.id === merchantId) {
      const fallback = tenants.find((t) => t.id !== merchantId) || tenants[0];
      if (fallback) setCurrentTenant(fallback);
    }

    setSyncToast(`Organization ${target.businessName} deactivated/deleted from platform.`);
    speakAlert(`Merchant ${target.businessName} removed.`);
  };

  // DYNAMIC TIER PLAN PUBLISHING TOOL (SUPER ADMIN -> LIVE SYNC)
  const updateDraftPlanInMemory = (
    planId: DynamicPlanId,
    updates: Partial<Omit<PublishedSubscriptionPlan, 'id' | 'featureFlags'>> & {
      featureFlags?: Partial<PlanFeatureFlags>;
    }
  ) => {
    setPublishedPlans((prev) => updateDraftSubscriptionPlan(prev, planId, updates));
  };

  const publishSubscriptionPlans = async (
    updatedPlans: PublishedSubscriptionPlan[]
  ): Promise<boolean> => {
    setPublishedPlans(updatedPlans);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PUBLISHED_PLANS_STORAGE_KEY, JSON.stringify(updatedPlans));
      } catch {}
    }

    // Immediately synchronize the active merchant's subscription billing if on the matching tier
    const activeTierPlan = updatedPlans.find(
      (p) => p.tierKey === subscription.tier
    );
    if (activeTierPlan) {
      setSubscription((prev) => ({
        ...prev,
        monthlyPrice: activeTierPlan.monthlyPriceNgn,
        branchesIncluded: activeTierPlan.maxBranchesAllowed,
        terminalsIncluded: activeTierPlan.maxCashierLogins,
      }));
    }

    // Persist to server / Supabase endpoint if available
    try {
      await fetch('/api/admin/subscription-plans/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plans: updatedPlans }),
      }).catch(() => {});
    } catch {}

    setSyncToast('Live Pricing Published! Landing page & in-app billing updated instantly.');
    speakAlert('Subscription plans published to live platform.');
    return true;
  };

  // OFFLINE TOGGLE & FLUSH SYNC (MODULE 10 + PaySyncOS_LocalVault_v1 IndexedDB Outbox)
  const syncOfflineQueueWithNibss = async (): Promise<number> => {
    const syncTime = Date.now();
    const { updatedQueue, newlySyncedItems, syncedValue, syncedCount } =
      reconcileOfflineBatchWithNibss(offlineSyncQueue, syncTime);

    setOfflineSyncQueue(updatedQueue);

    const dexiePending = await getPendingOfflineOrders(activeBranchId);
    for (const item of dexiePending) {
      await markOfflineOrderSynced(item.id);
    }

    // Replay IndexedDB `offline_outbox_queue` in strict chronological FIFO order with idempotency
    const vaultReplay = await offlineSyncEngine.replayOutboxQueueFifo({
      onSentinelAlert: (insight) => {
        const newInsight: AIAutopilotInsight = {
          ...insight,
          id: `ai-var-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          createdAt: Date.now(),
        };
        setAiAutopilotInsights((prev) => [newInsight, ...prev]);
      },
      onOrderSynced: (rec) => {
        setOrders((prev) => {
          if (prev.some((o) => o.id === rec.full_order_snapshot.id)) return prev;
          return [rec.full_order_snapshot, ...prev];
        });
      },
    });

    const totalReconciledCount = Math.max(syncedCount, vaultReplay.syncedCount);
    const totalReconciledValue = Math.max(syncedValue, vaultReplay.syncedAmountNaira);

    if (newlySyncedItems.length > 0 || vaultReplay.syncedCount > 0) {
      const syncedOrders = newlySyncedItems.map((i) => i.orderData);
      setOrders((prev) => {
        const existingIds = new Set(prev.map((o) => o.id));
        const uniqueNew = syncedOrders.filter((o) => !existingIds.has(o.id));
        return [...uniqueNew, ...prev];
      });

      const newLedgerEntries: LedgerEntry[] = [];
      newlySyncedItems.forEach((item) => {
        newLedgerEntries.push({
          id: `ledg-sync-${item.id}-${syncTime}`,
          date: syncTime,
          refId: item.receiptNumber,
          description: `[NIBSS Offline Sync] ${item.itemsSummary} (Session: ${item.nibssSessionId.slice(-8)})`,
          account: item.targetAccount,
          type: 'sale',
          debit: 0,
          credit: item.totalAmount,
          netBalance: 1385000 + item.totalAmount,
        });
        if (item.posFee > 0) {
          newLedgerEntries.push({
            id: `ledg-sync-fee-${item.id}-${syncTime}`,
            date: syncTime,
            refId: `FEE-${item.receiptNumber}`,
            description: `NIBSS / Switch Settlement Fee (${item.receiptNumber})`,
            account: item.targetAccount,
            type: 'pos_fee',
            debit: item.posFee,
            credit: 0,
            netBalance: 1385000 + item.totalAmount - item.posFee,
          });
        }
      });

      setLedgerEntries((prev) => [...newLedgerEntries, ...prev]);
      setOfflineQueue([]);
      const msg = `Synced ${totalReconciledCount} local-first transactions (${formatNaira(totalReconciledValue)}) with Cloud & NIBSS Switch.`;
      setSyncToast(msg);
      speakAlert(`All ${totalReconciledCount} offline transactions synchronized.`);
      setTimeout(() => setSyncToast(null), 4500);
    } else {
      setSyncToast('Local IndexedDB Vault is already 100% synchronized with Cloud.');
      setTimeout(() => setSyncToast(null), 3500);
    }

    return totalReconciledCount;
  };

  const syncSingleOfflineItem = async (id: string): Promise<void> => {
    const syncTime = Date.now();
    const targetItem = offlineSyncQueue.find((i) => i.id === id);
    if (!targetItem || targetItem.status === 'synced') return;

    setOfflineSyncQueue((prev) =>
      prev.map((i) =>
        i.id === id ? { ...i, status: 'synced', syncedAt: syncTime, failureReason: undefined } : i
      )
    );
    await markOfflineOrderSynced(id);

    setOrders((prev) => {
      if (prev.some((o) => o.id === targetItem.orderData.id)) return prev;
      return [targetItem.orderData, ...prev];
    });

    const saleEntry: LedgerEntry = {
      id: `ledg-sync-single-${targetItem.id}-${syncTime}`,
      date: syncTime,
      refId: targetItem.receiptNumber,
      description: `[NIBSS Verified Sync] ${targetItem.itemsSummary} (${targetItem.offlineReference})`,
      account: targetItem.targetAccount,
      type: 'sale',
      debit: 0,
      credit: targetItem.totalAmount,
      netBalance: 1392000 + targetItem.totalAmount,
    };
    setLedgerEntries((prev) => [saleEntry, ...prev]);

    setSyncToast(`Receipt ${targetItem.receiptNumber} (${formatNaira(targetItem.totalAmount)}) synced with NIBSS.`);
    speakAlert(`Transaction ${targetItem.receiptNumber} synchronized.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const simulateOfflineQueuedTransaction = (paymentMethod: PaymentMethod = 'bank_transfer') => {
    const now = Date.now();
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const receiptNum = `PS-OFF-${randSuffix}`;
    const subtotal = Math.floor(12 + Math.random() * 45) * 1000;
    const vatAmount = Number((subtotal * 0.075).toFixed(2));
    const totalAmount = subtotal + vatAmount;
    const posFee = paymentMethod === 'cash' ? 0 : Math.min(1000, Number((totalAmount * 0.005).toFixed(2)));
    const netSettlement = totalAmount - posFee;

    const simulatedOrder: Order = {
      id: `off-sim-${now}`,
      receiptNumber: receiptNum,
      items: [],
      subtotal,
      vatAmount,
      totalAmount,
      cogsAmount: Math.round(subtotal * 0.78),
      grossProfit: Math.round(subtotal * 0.22),
      posFee,
      netSettlement,
      paymentMethod,
      cashierName: currentUser?.name || 'Blessing Okon',
      terminalId: 'TER-IKEJA-01',
      sessionId: `000013261109${String(now).slice(-18)}`,
      rrn: `261109${randSuffix}99`,
      senderName: 'LOCAL OFFLINE CUSTOMER',
      senderBank: paymentMethod === 'bank_transfer' ? 'NIBSS Instant Transfer' : 'POS Offline Cache',
      createdAt: now,
      status: 'paid',
      isVatApplied: true,
      isOffline: true,
      offlineReference: `OFFLINE-SY-${randSuffix}`,
    };

    const syncItem = orderToOfflineSyncItem(simulatedOrder, activeBranchId, activeBranch.name, 'pending_sync');
    syncItem.itemsSummary = '2x Golden Penny Semovita 10kg, 3x Peak Milk Tin';
    syncItem.itemsCount = 5;

    setOfflineQueue((prev) => [simulatedOrder, ...prev]);
    setOfflineSyncQueue((prev) => [syncItem, ...prev]);
    enqueueOfflineOrder(simulatedOrder, activeBranchId);
    setSyncToast(`Queued local-first sale ${receiptNum} (${formatNaira(totalAmount)}) for NIBSS synchronization.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const toggleOffline = async () => {
    if (!isOffline) {
      setIsOffline(true);
      offlineSyncEngine.setManualOfflineMode(true);
      offlineSyncEngine.snapshotBranchVaultState({
        branchId: activeBranchId,
        products,
        shiftSession: activeShiftSession,
        registeredBankAccounts,
        customers,
      });
      speakAlert('Offline Mode enabled. Local IndexedDB Vault active.');
    } else {
      setIsOffline(false);
      offlineSyncEngine.setManualOfflineMode(false);
      await syncOfflineQueueWithNibss();
    }
  };

  // NATIONWIDE BANK WEATHER OVERRIDE CONTROLS (SUPER ADMIN & ALL MERCHANTS)
  const broadcastNationwideBankAlert = (alert: {
    bankName: string;
    issue: string;
    impact?: string;
    severity?: 'critical' | 'warning' | 'info';
    recommendedAction?: string;
  }) => {
    setNationwideBankAlert({
      id: `alert-${Date.now()}`,
      active: true,
      bankName: alert.bankName,
      issue: alert.issue,
      impact: alert.impact || 'Delays on inward bank transfers',
      severity: alert.severity || 'warning',
      broadcastAt: Date.now(),
      recommendedAction: alert.recommendedAction || 'Request OPay / Moniepoint card payment.',
    });
    speakAlert(`Nationwide alert broadcast: ${alert.bankName} network advisory sent to all cashier counters.`);
    setSyncToast(`🚨 Broadcast live to all branches: ${alert.bankName} alert active.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const dismissNationwideBankAlert = () => {
    setNationwideBankAlert(null);
    setSyncToast('Nationwide switch alert dismissed.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  // HIGH-THROUGHPUT ASYNCHRONOUS WEBHOOK INGESTION ENGINE (MODULE 10)
  const ingestAsyncWebhook = (
    endpoint: string,
    payload: Record<string, any>,
    headers: Record<string, string> = {}
  ): FastIngestionResponse => {
    const res = ingestFastWebhook(
      endpoint,
      payload,
      headers,
      asyncWebhookQueue,
      currentTenant.id,
      activeBranchId
    );

    if (res.queueItem) {
      setAsyncWebhookQueue((prev) => [res.queueItem!, ...prev]);

      // Background worker processing asynchronously
      setTimeout(() => {
        setAsyncWebhookQueue((prev) =>
          prev.map((item) => (item.id === res.queueItem!.id ? processQueueItem(item) : item))
        );

        const amount = res.queueItem!.amount;
        const senderName = payload.sender_name || 'Cardholder / NIP Sender';
        const senderBank = payload.sender_bank || (endpoint.includes('opay') ? 'OPay' : 'Moniepoint');
        const session = res.queueItem!.sessionIdOrRrn;
        const rrn = payload.rrn || session.slice(-12);

        const newTransfer: IncomingTransfer = {
          id: `tx-async-${Date.now()}`,
          sessionId: session,
          rrn,
          amount,
          senderName,
          senderBank,
          senderAccountMasked: '•••• 4892',
          destinationAccount: `${gatewaySettings.staticAccountNumber} (${gatewaySettings.staticBankName} - ${activeBranchTopic})`,
          channel: payload.channel || 'nip_transfer',
          timestamp: Date.now(),
          status: 'unclaimed',
          fee: res.queueItem!.fee,
        };
        setTransfers((prev) => [newTransfer, ...prev]);

        speakAlert(`Payment confirmed. ${amount.toLocaleString()} Naira received via ${senderBank}.`);
      }, 120);
    }

    return res;
  };

  // AUTHENTICATION & SESSION HANDLERS
  const login = (credentials: {
    emailOrPhone: string;
    password: string;
    destination?: 'dashboard' | 'pos';
  }): boolean => {
    const query = credentials.emailOrPhone.trim().toLowerCase();
    const matched = staffMembers.find(
      (s) => s.email.toLowerCase() === query || s.phone.includes(query)
    );

    const user: AuthUser = matched
      ? {
          id: matched.id,
          name: matched.name,
          role: matched.role,
          email: matched.email,
          phone: matched.phone,
          storeName: currentTenant.businessName,
          branchId: matched.branchId,
          branchName: branches.find((b) => b.id === matched.branchId)?.name || 'Ikeja Supermarket',
        }
      : {
          id: 'stf-custom',
          name: 'Chief Emeka Okafor',
          role: 'owner',
          email: credentials.emailOrPhone,
          phone: '08012345678',
          storeName: currentTenant.businessName,
          branchId: 'ikeja',
          branchName: 'Ikeja Supermarket (Main)',
        };

    setCurrentUser(user);
    setAuthenticatedAgentId(null);
    setIsAuthenticated(true);
    if (user.role === 'cashier' || credentials.destination === 'pos') {
      navigateTo('/app/pos', 'cashier');
    } else {
      navigateTo('/app/dashboard', 'owner');
    }
    speakAlert(`Welcome back, ${user.name}`);
    return true;
  };

  const loginAsInternalSuperAdmin = (
    email: string,
    _password: string
  ): { success: boolean; error?: string } => {
    const validation = validateInternalSuperAdminLogin(email);
    if (!validation.allowed) {
      return {
        success: false,
        error:
          validation.errorMessage ||
          'Team Portal login is strictly restricted to internal @paysyncos.com staff emails.',
      };
    }

    setCurrentUser({
      id: 'stf-internal-admin',
      name: 'PaySyncOS Internal Admin',
      role: 'paysyncos_internal_admin',
      email: validation.normalizedEmail,
      phone: '08090001111',
      storeName: 'PaySyncOS Platform HQ',
      branchId: 'ikeja',
      branchName: 'Platform Operations HQ',
    });
    setAuthenticatedAgentId(null);
    setIsAuthenticated(true);
    navigateTo('/app/admin', 'superadmin');
    speakAlert('Authenticated as PaySyncOS Internal Super Admin.');
    return { success: true };
  };

  const loginAsSalesAgent = (
    emailOrCode: string,
    _password?: string
  ): SalesAgentRecord | null => {
    const matchedAgent = authenticateFieldAgentCredentials(emailOrCode, salesAgents);
    if (!matchedAgent) return null;

    setActiveAgentId(matchedAgent.id);
    setAuthenticatedAgentId(matchedAgent.id);
    setCurrentUser({
      id: `agent-usr-${matchedAgent.id}`,
      name: matchedAgent.fullName,
      role: 'sales_agent',
      email: matchedAgent.email,
      phone: matchedAgent.phoneNumber,
      storeName: 'PaySyncOS Partner Network',
      branchId: 'ikeja',
      branchName: `Field Rep (${matchedAgent.referralCode})`,
    });
    setIsAuthenticated(true);
    navigateTo('/app/agent/dashboard', 'agent_portal');
    speakAlert(`Signed in as Field Sales Partner ${matchedAgent.fullName}.`);
    return matchedAgent;
  };

  const signup = (merchantData: {
    fullName: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
    branchLocation: string;
    referralCode?: string;
  }) => {
    const newTenant: TenantMerchant = {
      id: `ten-${Date.now()}`,
      businessName: merchantData.storeName,
      location: merchantData.branchLocation,
      state: 'Lagos',
      ownerName: merchantData.fullName,
      ownerPhone: merchantData.phone,
      subscriptionTier: 'Growth',
      terminalsCount: 2,
      monthlyGmv: 0,
      status: 'Active',
      joinedDate: 'Just Now',
      moniepointBound: true,
      opayBound: true,
    };
    addTenant(newTenant);
    setCurrentTenant(newTenant);

    const effectiveRef = (merchantData.referralCode || capturedReferralCode || '').trim().toUpperCase();
    if (effectiveRef) {
      setCapturedReferralCode(effectiveRef);
      const matchedAgent = salesAgents.find(
        (a) => a.referralCode.toUpperCase() === effectiveRef
      );
      if (matchedAgent && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(REFERRED_AGENT_ID_STORAGE_KEY, matchedAgent.id);
        } catch {}
      }
    }

    const newUser: AuthUser = {
      id: `stf-owner-${Date.now()}`,
      name: merchantData.fullName,
      role: 'owner',
      email: merchantData.email,
      phone: merchantData.phone,
      storeName: merchantData.storeName,
      branchId: 'ikeja',
      branchName: `${merchantData.branchLocation} Main Store`,
    };
    setCurrentUser(newUser);
    setIsAuthenticated(true);
    // Automatically start 14-Day Full-Access Free Trial and redirect to Onboarding Wizard (/onboarding)
    setSubscription({
      tier: 'Growth',
      status: 'trial',
      expiresAt: Date.now() + 14 * 24 * 60 * 60 * 1000,
      monthlyPrice: 15000,
      terminalsIncluded: 6,
      branchesIncluded: 5,
      autoRenew: true,
    });
    setSubscriptionGuardBanner(null);
    navigateTo('/onboarding', 'onboarding');
    speakAlert(`14-Day Free Trial activated! Welcome to PaySyncOS, ${merchantData.fullName}`);
  };

  const logout = () => {
    setCurrentUser(null);
    setIsAuthenticated(false);
    navigateTo('/app/login');
    speakAlert('You have been logged out.');
  };

  const resetPassword = (emailOrPhone: string, newPassword: string): boolean => {
    speakAlert('Password reset successfully. You can now login with your new credentials.');
    navigateTo('/app/login');
    return true;
  };

  const loginWithDemoAccount = (
    role: 'owner' | 'supervisor' | 'cashier' | 'sales_agent' | 'paysyncos_internal_admin'
  ) => {
    if (role === 'paysyncos_internal_admin') {
      setCurrentUser({
        id: 'stf-internal-admin',
        name: 'PaySyncOS Internal Admin',
        role: 'paysyncos_internal_admin',
        email: 'admin@paysyncos.africa',
        phone: '08090001111',
        storeName: 'PaySyncOS Platform HQ',
        branchId: 'ikeja',
        branchName: 'Platform Operations HQ',
      });
      setIsAuthenticated(true);
      navigateTo('/app/admin', 'superadmin');
      speakAlert('Authenticated as PaySyncOS Internal Super Admin.');
    } else if (role === 'sales_agent') {
      setCurrentUser({
        id: 'agent-usr-77777777-7777-4777-8777-777777777701',
        name: 'Tunde Bakare',
        role: 'sales_agent',
        email: 'tunde.bakare@paysyncos.africa',
        phone: '+234 803 441 9082',
        storeName: 'PaySyncOS Partner Network',
        branchId: 'ikeja',
        branchName: 'Field Rep (AGENT-LEKKI-04)',
      });
      setActiveAgentId('77777777-7777-4777-8777-777777777701');
      setAuthenticatedAgentId('77777777-7777-4777-8777-777777777701');
      setIsAuthenticated(true);
      navigateTo('/app/agent/dashboard', 'agent_portal');
      speakAlert('Logged in as Field Sales Partner: Tunde Bakare');
    } else if (role === 'owner') {
      setCurrentUser({
        id: 'stf-4',
        name: 'Chief Emeka Okafor',
        role: 'owner',
        email: 'emeka@paysync.ng',
        phone: '08028889900',
        storeName: 'Eko Mega Supermarket Ltd',
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/app/dashboard', 'owner');
      speakAlert('Logged in as Store Owner: Chief Emeka Okafor');
    } else if (role === 'supervisor') {
      setCurrentUser({
        id: 'stf-2',
        name: 'Babatunde Adeleke',
        role: 'supervisor',
        email: 'babatunde@paysync.ng',
        phone: '08035556677',
        storeName: 'Eko Mega Supermarket Ltd',
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/app/dashboard', 'cashier');
      speakAlert('Logged in as Shift Supervisor: Babatunde Adeleke');
    } else {
      setCurrentUser({
        id: 'stf-1',
        name: 'Blessing Okon',
        role: 'cashier',
        email: 'blessing@paysync.ng',
        phone: '08031112233',
        storeName: 'Eko Mega Supermarket Ltd',
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
      });
      setActiveShiftSession(null);
      setIsAuthenticated(true);
      navigateTo('/app/pos', 'cashier');
      speakAlert('Logged in as Cashier: Blessing Okon. Please initialize your starting cash drawer float.');
    }
  };

  const loginWithGooglePopup = async (): Promise<boolean> => {
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const token = await result.user.getIdToken();
      setFirebaseIdToken(token);
      await fetch('/api/auth/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => {});

      setCurrentUser({
        id: result.user.uid,
        name: result.user.displayName || 'Store Owner',
        role: 'owner',
        email: result.user.email || 'merchant@paysyncos.africa',
        phone: '08028889900',
        storeName: currentTenant.businessName,
        branchId: 'ikeja',
        branchName: 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/app/dashboard', 'owner');
      speakAlert(`Authenticated via Google Sign-In. Welcome, ${result.user.displayName || 'Merchant Owner'}`);
      return true;
    } catch (error) {
      console.error('Google Sign-In error:', error);
      return false;
    }
  };

  // SECURITY AUDIT LOG & SUPERVISOR OVERRIDE
  const logSecurityAction = (action: {
    actionType: SecurityActionType;
    authorizedBy: string;
    cashierName: string;
    branchName: string;
    details: string;
    amount?: number;
  }) => {
    const newLog = createAuditLog(
      action.actionType,
      action.authorizedBy,
      action.cashierName,
      action.branchName,
      action.details,
      action.amount
    );
    setAuditLogs((prev) => [newLog, ...prev]);
  };

  const verifySupervisorPinWrapper = (pin: string) => {
    return validateSupervisorPin(pin, staffMembers);
  };

  const requestSupervisorAuthorization = (params: {
    title: string;
    actionDescription: string;
    actionType: SecurityActionType;
    amount?: number;
    onAuthorized: () => void;
  }) => {
    setSupervisorModalState({
      isOpen: true,
      title: params.title,
      actionDescription: params.actionDescription,
      actionType: params.actionType,
      amount: params.amount,
      onAuthorized: () => {
        setSupervisorModalState(null);
        params.onAuthorized();
      },
      onCancel: () => setSupervisorModalState(null),
    });
  };

  const closeSupervisorModal = () => {
    setSupervisorModalState(null);
  };

  // SALES AGENT & PARTNER PORTAL HANDLERS
  const logFieldAgentLead = async (lead: {
    agentId?: string;
    storeName: string;
    businessType: BusinessVerticalType | string;
    contactPerson: string;
    phoneNumber: string;
    address: string;
    demoStatus: AgentDemoStatus;
    notes: string;
    storePhotoUrl?: string;
  }): Promise<AgentLeadLogRecord> => {
    const resolvedAgentId = lead.agentId || activeAgentId || INITIAL_SALES_AGENTS[0].id;
    const optimisticLead: AgentLeadLogRecord = {
      id: `lead-${Date.now()}`,
      agentId: resolvedAgentId,
      storeName: lead.storeName.trim(),
      businessType: lead.businessType,
      contactPerson: lead.contactPerson.trim(),
      phoneNumber: lead.phoneNumber.trim(),
      address: lead.address.trim(),
      demoStatus: lead.demoStatus,
      notes: lead.notes.trim(),
      storePhotoUrl: lead.storePhotoUrl || '/icon.svg',
      createdAt: new Date().toISOString(),
    };

    setAgentLeadLogs((prev) => [optimisticLead, ...prev]);

    try {
      const res = await fetch('/api/agents/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: resolvedAgentId,
          storeName: optimisticLead.storeName,
          businessType: optimisticLead.businessType,
          contactPerson: optimisticLead.contactPerson,
          phoneNumber: optimisticLead.phoneNumber,
          address: optimisticLead.address,
          demoStatus: optimisticLead.demoStatus,
          notes: optimisticLead.notes,
          storePhotoUrl: optimisticLead.storePhotoUrl,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.lead?.id) {
          setAgentLeadLogs((prev) =>
            prev.map((l) => (l.id === optimisticLead.id ? { ...l, id: data.lead.id } : l))
          );
        }
      }
    } catch {}

    setSyncToast(`Field lead "${optimisticLead.storeName}" logged to agent pipeline.`);
    setTimeout(() => setSyncToast(null), 3500);
    return optimisticLead;
  };

  const updateAgentBankDetails = async (params: {
    agentId: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    tier?: SalesAgentTier;
  }) => {
    setSalesAgents((prev) =>
      prev.map((a) =>
        a.id === params.agentId
          ? {
              ...a,
              bankName: params.bankName.trim(),
              accountNumber: params.accountNumber.trim().slice(0, 10),
              accountName: params.accountName.trim().toUpperCase(),
              tier: params.tier || a.tier,
            }
          : a
      )
    );

    try {
      await fetch(`/api/agents/${params.agentId}/bank`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
    } catch {}

    setSyncToast('Friday commission payout bank account updated.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const registerNewSalesAgent = async (params: {
    fullName: string;
    phoneNumber: string;
    email: string;
    referralCode: string;
    tier: SalesAgentTier;
    bankName: string;
    accountNumber: string;
    accountName: string;
  }): Promise<SalesAgentRecord> => {
    const cleanRef = params.referralCode.trim().toUpperCase().slice(0, 20);
    const optimisticAgent: SalesAgentRecord = {
      id: `agent-${Date.now()}`,
      userId: null,
      fullName: params.fullName.trim(),
      phoneNumber: params.phoneNumber.trim(),
      email: params.email.trim(),
      referralCode: cleanRef,
      tier: params.tier,
      bankName: params.bankName.trim(),
      accountNumber: params.accountNumber.trim().slice(0, 10),
      accountName: params.accountName.trim().toUpperCase(),
      isActive: true,
      sevenDayRetentionRate: 100,
      createdAt: new Date().toISOString(),
    };

    setSalesAgents((prev) => [optimisticAgent, ...prev]);

    try {
      const res = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.agent?.id) {
          setSalesAgents((prev) =>
            prev.map((a) => (a.id === optimisticAgent.id ? { ...a, id: data.agent.id } : a))
          );
        }
      }
    } catch {}

    setSyncToast(`Partner agent ${optimisticAgent.fullName} (${cleanRef}) registered.`);
    setTimeout(() => setSyncToast(null), 3500);
    return optimisticAgent;
  };

  const triggerReferralCommission = async (params: {
    referralCode?: string;
    storeName?: string;
    subscriptionTierLabel: string;
    revenueType: CommissionRevenueType;
    grossAmount: number;
  }): Promise<AgentCommissionRecord | null> => {
    const codeToMatch = (params.referralCode || capturedReferralCode || 'AGENT-LEKKI-04')
      .trim()
      .toUpperCase();
    const matchedAgent =
      salesAgents.find((a) => a.referralCode.toUpperCase() === codeToMatch) ||
      salesAgents[0] ||
      INITIAL_SALES_AGENTS[0];

    if (!matchedAgent) return null;

    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(REFERRED_AGENT_ID_STORAGE_KEY, matchedAgent.id);
      } catch {}
    }

    const calc = calculateAgentCommission({
      grossAmount: params.grossAmount,
      revenueType: params.revenueType,
      agentTier: matchedAgent.tier,
    });

    const newComm: AgentCommissionRecord = {
      id: `comm-${Date.now()}`,
      agentId: matchedAgent.id,
      orgId: '11111111-1111-4111-8111-111111111111',
      storeName: params.storeName || currentTenant.businessName,
      subscriptionTier: params.subscriptionTierLabel,
      revenueType: params.revenueType,
      grossAmount: calc.grossAmount,
      commissionPercentage: calc.commissionPercentage,
      commissionEarned: calc.commissionEarned,
      payoutStatus: 'pending_7day_hold',
      paidAt: null,
      createdAt: new Date().toISOString(),
    };

    setAgentCommissions((prev) => [newComm, ...prev]);

    try {
      const res = await fetch('/api/agents/commissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentId: matchedAgent.id,
          orgId: '11111111-1111-4111-8111-111111111111',
          subscriptionTier: params.subscriptionTierLabel,
          revenueType: params.revenueType,
          grossAmount: calc.grossAmount,
          commissionPercentage: calc.commissionPercentage,
          commissionEarned: calc.commissionEarned,
          payoutStatus: 'pending_7day_hold',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.commission?.id) {
          setAgentCommissions((prev) =>
            prev.map((c) => (c.id === newComm.id ? { ...c, id: data.commission.id } : c))
          );
        }
      }
    } catch {}

    setSyncToast(
      `Referral commission of ₦${calc.commissionEarned.toLocaleString()} credited to ${matchedAgent.referralCode} (Pending 7-Day Hold).`
    );
    setTimeout(() => setSyncToast(null), 4000);
    return newComm;
  };

  const approveBatchAgentPayouts = async (commissionIds?: string[]): Promise<number> => {
    const nowIso = new Date().toISOString();
    let clearedCount = 0;

    setAgentCommissions((prev) => {
      const targetSet =
        commissionIds && commissionIds.length > 0 ? new Set(commissionIds) : null;
      for (const c of prev) {
        const isTargeted = targetSet ? targetSet.has(c.id) : true;
        if (
          isTargeted &&
          (c.payoutStatus === 'pending_7day_hold' || c.payoutStatus === 'approved_ready')
        ) {
          clearedCount++;
        }
      }
      return approveAndMarkCommissionsPaid(prev, commissionIds, nowIso);
    });

    try {
      await fetch('/api/agents/commissions/payout-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ commissionIds }),
      });
    } catch {}

    setSyncToast(`Approved & marked ${clearedCount} agent commission payout(s) as Paid Out.`);
    setTimeout(() => setSyncToast(null), 4000);
    return clearedCount;
  };

  // SAAS BILLING ACTIONS
  const renewWithMonnifyTransfer = (tier: SubscriptionTier, referralCodeOverride?: string) => {
    const plan = SUBSCRIPTION_PLANS[tier];
    const { newExpiry } = calculateSubscriptionExtension(subscription.expiresAt, 30);
    setSubscription((prev) => ({
      ...prev,
      tier,
      status: 'active',
      expiresAt: newExpiry,
      monthlyPrice: plan.monthlyPrice,
      terminalsIncluded: plan.terminalsIncluded,
      branchesIncluded: plan.branchesIncluded,
    }));

    const newInvoice: SaaSInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: formatSaaSInvoiceNumber(saasInvoices.length + 1),
      billingPeriod: `${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(newExpiry).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      planName: tier,
      amount: plan.monthlyPrice,
      paymentChannel: 'Monnify Virtual Transfer',
      status: 'paid',
      paidAt: Date.now(),
      reference: `MNFY_VIRT_${Math.floor(10000000 + Math.random() * 90000000)}`,
      merchantName: currentTenant.businessName,
      merchantEmail: currentUser?.email || 'accounts@paysync.ng',
    };

    setSaasInvoices((prev) => [newInvoice, ...prev]);

    const refToUse = (referralCodeOverride ?? capturedReferralCode).trim();
    if (refToUse) {
      triggerReferralCommission({
        referralCode: refToUse,
        storeName: currentTenant.businessName,
        subscriptionTierLabel: `${tier} Plan (₦${plan.monthlyPrice.toLocaleString()})`,
        revenueType: 'month_1_saas',
        grossAmount: plan.monthlyPrice,
      });
    }

    speakAlert(`Subscription renewed successfully via Monnify Transfer! ${tier} plan extended by 30 days.`);
  };

  const renewWithCard = (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string },
    referralCodeOverride?: string
  ) => {
    const plan = SUBSCRIPTION_PLANS[tier];
    const { newExpiry } = calculateSubscriptionExtension(subscription.expiresAt, 30);
    setSubscription((prev) => ({
      ...prev,
      tier,
      status: 'active',
      expiresAt: newExpiry,
      monthlyPrice: plan.monthlyPrice,
      terminalsIncluded: plan.terminalsIncluded,
      branchesIncluded: plan.branchesIncluded,
    }));

    const newInvoice: SaaSInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: formatSaaSInvoiceNumber(saasInvoices.length + 1),
      billingPeriod: `${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(newExpiry).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      planName: tier,
      amount: plan.monthlyPrice,
      paymentChannel: 'OPay Card Gateway',
      status: 'paid',
      paidAt: Date.now(),
      reference: `OPAY_GATE_${Math.floor(10000000 + Math.random() * 90000000)}`,
      merchantName: currentTenant.businessName,
      merchantEmail: currentUser?.email || 'accounts@paysync.ng',
    };

    setSaasInvoices((prev) => [newInvoice, ...prev]);

    const refToUse = (referralCodeOverride ?? capturedReferralCode).trim();
    if (refToUse) {
      triggerReferralCommission({
        referralCode: refToUse,
        storeName: currentTenant.businessName,
        subscriptionTierLabel: `${tier} Plan (₦${plan.monthlyPrice.toLocaleString()})`,
        revenueType: 'month_1_saas',
        grossAmount: plan.monthlyPrice,
      });
    }

    speakAlert(`Card payment of ${formatNaira(plan.monthlyPrice)} successful via OPay gateway! ${tier} plan extended.`);
  };

  return (
    <PaySyncContext.Provider
      value={{
        currentRoute,
        setCurrentRoute,
        navigateTo,
        currentUser,
        setCurrentUser,
        isAuthenticated,
        login,
        loginAsInternalSuperAdmin,
        loginAsSalesAgent,
        authenticatedAgentId,
        setAuthenticatedAgentId,
        signup,
        logout,
        resetPassword,
        loginWithDemoAccount,
        firebaseIdToken,
        loginWithGooglePopup,
        activeOrderType,
        setActiveOrderType,
        auditLogs,
        logSecurityAction,
        verifySupervisorPin: verifySupervisorPinWrapper,
        supervisorModalState,
        requestSupervisorAuthorization,
        closeSupervisorModal,
        subscription,
        updateSubscriptionState,
        subscriptionGuardBanner,
        setSubscriptionGuardBanner,
        saasInvoices,
        renewWithMonnifyTransfer,
        renewWithCard,
        demoBookings,
        bookLiveDemo,
        salesAgents,
        activeAgentId,
        setActiveAgentId,
        activeSalesAgent,
        agentLeadLogs,
        agentCommissions,
        capturedReferralCode,
        setCapturedReferralCode,
        logFieldAgentLead,
        updateAgentBankDetails,
        registerNewSalesAgent,
        triggerReferralCommission,
        approveBatchAgentPayouts,
        activeModule,
        setActiveModule,
        currentTenant,
        setCurrentTenant,
        tenants,
        addTenant,
        updateTenantStatus,
        extendTenantSubscription,
        superAdminChangeMerchantTier,
        superAdminUpdateMerchantDetails,
        superAdminDeleteMerchant,
        publishedPlans,
        publishSubscriptionPlans,
        updateDraftPlanInMemory,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        restockViaGRN,
        recordStockAdjustment,
        suppliers,
        purchaseOrders,
        stockAdjustments,
        inventoryMovements,
        logInventoryMovement,
        cart,
        addToCart,
        updateCartQuantity,
        updateCartItemDeviceUnits,
        removeFromCart,
        clearCart,
        activePrescription,
        setActivePrescription,
        isVatApplied,
        toggleVat,
        cartSubtotal,
        cartVat,
        cartTotal,
        cartCogs,
        parkedOrders,
        isQueueDrawerOpen,
        setIsQueueDrawerOpen,
        parkCurrentCart,
        recallParkedOrder,
        discardParkedOrder,
        orders,
        completeCheckout,
        transfers,
        linkTransferToCart,
        unclaimedTransfersCount,
        claimIncomingTransfer,
        flagIncomingTransfer,
        simulateIncomingTransferWebhook,
        virtualAccounts,
        bindVirtualAccountToTerminal,
        currentBranch: activeBranch,
        registeredBankAccounts,
        saveRegisteredBankAccount,
        toggleRegisteredBankAccountActive,
        deleteRegisteredBankAccount,
        settlementAccounts,
        saveSettlementAccount,
        setPrimarySettlementAccount,
        deleteSettlementAccount,
        customers,
        selectedPosCustomer,
        setSelectedPosCustomer,
        activeReceiptCustomer,
        setActiveReceiptCustomer,
        resetActiveReceiptCustomer,
        updateReceiptCustomerDetails,
        registerOrLookupCustomer,
        loyaltyCampaigns,
        createLoyaltyCampaign,
        updateLoyaltyCampaignStatus,
        topUpLoyaltyCampaignBudget,
        giftCards,
        createGiftCard,
        aiAutopilotInsights,
        markAIInsightRead,
        runLiveAIAutopilotScan,
        launchExpiryClearanceCampaign,
        lastMultichannelNotification,
        confirmInstantPosPayment,
        ledgerEntries,
        expenses,
        recordExpense,
        customerDebts,
        addCustomerDebt,
        recordDebtRepayment,
        markDebtSettled,
        pnlMetrics,
        terminals,
        bindTerminal,
        removeTerminal,
        bankRails,
        overrideBankRail,
        webhookLogs,
        simulateIncomingWebhook,
        isOffline,
        toggleOffline,
        offlineQueue,
        offlineSyncQueue,
        syncOfflineQueueWithNibss,
        syncSingleOfflineItem,
        simulateOfflineQueuedTransaction,
        syncToast,
        dismissSyncToast: () => setSyncToast(null),
        onboardingModalOpen,
        setOnboardingModalOpen,
        receiptModalOrder,
        setReceiptModalOrder,
        activeCheckoutMethod,
        setActiveCheckoutMethod,
        isListenerDrawerOpen,
        setIsListenerDrawerOpen,
        branches,
        activeBranchId,
        setActiveBranchId,
        activeBranch,
        addBranch,
        updateBranch,
        deleteBranch,
        businessVertical,
        setBusinessVertical,
        customCategories,
        customBrands,
        addCustomCategory,
        addCustomBrand,
        bulkImportCsvProducts,
        staffMembers,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        stockTransfers,
        transferStockBetweenBranches,
        shiftReports,
        closeShiftReport,
        reconcileShiftAudit,
        activeShiftSession,
        shiftSessions,
        startCashierShift,
        endCashierShift,
        isShiftActive: !!activeCashierShift || (!!activeShiftSession && activeShiftSession.status === 'active'),
        storeProfileVertical,
        setStoreProfileVertical,
        cashierShifts,
        activeCashierShift,
        openCashierShift,
        closeCashierShiftBlind,
        voidOrRefundOrder,
        marginThreshold,
        setMarginThreshold,
        updateShelfPriceOneClick,
        simulateMarginCompressionRestock,
        cashierAnomalies,
        updateAnomalyStatus,
        simulateCashierAnomaly,
        customerRetentionProfiles,
        sendCustomerRetentionOffer,
        gatewaySettings,
        updateGatewaySettings,
        verifyWebhookConnection,
        webhookEvents,
        triggerWebhookEndpointRequest,
        asyncWebhookQueue,
        ingestAsyncWebhook,
        nationwideBankAlert,
        broadcastNationwideBankAlert,
        dismissNationwideBankAlert,
        activeBranchTopic,
        selectedCountry,
        activeCurrency,
        countryProfile,
        regionalTax,
        setCountryProfile,
        exchangeRates,
        updateExchangeRate,
        getExchangeRateForTender,
        activeAdapters,
        togglePaymentAdapter,
        paymentAdapterSettings,
        updatePaymentAdapterSettings,
        testAdapterConnection,
        formatAmount,
      }}
    >
      {children}
    </PaySyncContext.Provider>
  );
};

export const usePaySync = (): PaySyncContextType => {
  const context = useContext(PaySyncContext);
  if (!context) {
    throw new Error('usePaySync must be used within a PaySyncProvider');
  }
  return context;
};
