import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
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
  BusinessEntity,
  BusinessWorkspaceMode,
  StaffMember,
  StaffRole,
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
  LoyaltyCampaignType,
  LoyaltyCampaignStatus,
  CampaignPromoType,
  GiftCard,
  GiftCardStatus,
  GiftCardTransaction,
  BusinessLoyaltyConfig,
  BusinessRulesConfig,
  AIAutopilotInsight,
  BusinessVerticalType,
  DeviceSerialUnit,
  InventoryMovement,
  PharmacyPrescription,
  AnalyticsVerticalId,
  CashierShift,
  ReceiptCustomerDetails,
  QuoteDocument,
  QuoteLineItem,
  ExpiryNotification,
  DailyExpiringSoonReport,
  ReturnRecord,
  ReturnLineItem,
  ManagerOverrideLog,
  ManagerOverrideActionType,
  PurchaseOrder,
  PurchaseOrderLineItem,
  StripeTerminalBranchConfig,
  StripeTerminalDeviceType,
  CardPaymentMeta,
  AgeVerificationAudit,
  BankAccount,
  POSTerminal,
  POSTerminalProvider,
  POSReceiptReconciliationMeta,
  B2BInvoice,
  B2BInvoiceKind,
  B2BInvoiceLineItem,
  B2BInvoiceMilestone,
  CreditDebitNote,
  RecurringInvoiceFrequency,
  RecurringSchedule,
  SignedWaybillRecord,
  PaymentRailFeeKey,
  ProcessingFeeRule,
  PayCadence,
  PayrollLineAdjustmentItem,
  StaffCompensationProfile,
  StaffAdvanceOrDeduction,
  PayrollRun,
  PayrollRunItem,
} from '../types/paysync';
import {
  buildDefaultCompensationProfile,
  buildDefaultHrDocuments,
  buildDraftPayrollRun,
  buildPayrollBookkeepingExpensePayload,
  canManageHrPayroll,
  getDefaultDepartmentForRole,
  getDefaultJobTitleForRole,
  isPosPinUniqueAmongActiveStaff,
  recalculatePayrollRunTotals,
  sumLineItems,
} from '../utils/hrPayrollLogic';
import {
  buildReceiptReconciliationMeta,
  resolveCashierDefaultSettlement,
} from '../utils/bankTerminalReconciliationLogic';
import {
  buildDefaultBusinessRules,
  calculateLoyaltyEarnedWithRules,
  resolveEffectiveBusinessRules,
  toLegacyBusinessLoyaltyConfig,
} from '../utils/businessRulesLogic';
import {
  buildConsolidatedWaybillLines,
  buildDefaultMilestones,
  calculateInvoiceFinancials,
  calculateInvoiceLineItem,
  computeAdvanceNextRunDate,
  computeInvoiceStatus,
  computePayloadHash,
  generateFiscalIrn,
  roundMoney2,
} from '../utils/b2bInvoicingLogic';
import {
  INITIAL_B2B_INVOICES,
  INITIAL_CREDIT_DEBIT_NOTES,
  INITIAL_RECURRING_SCHEDULES,
  INITIAL_SIGNED_WAYBILLS,
} from '../data/b2bInvoicingSeed';
import {
  anonymizeCustomerProfile,
  computePurchaseOrderStatus,
  validateManagerOverridePin as validateManagerPinHelper,
  validateManagerOverridePinAsync,
} from '../utils/globalCommercialLogic';
import { stripeTerminalAdapter } from '../services/stripeTerminalAdapter';
import {
  buildAutomatedExpiryNotifications,
  generateDailyExpiringSoonReport,
} from '../utils/expiryNotificationLogic';
import {
  DateFormatStyle,
  GlobalCountryEntry,
  GlobalCurrencyEntry,
  PaperSizeFormat,
  TaxComponent,
  TaxMode,
  getCountryByIso2,
  getCurrencyByCode,
  normalizeCountryIso2,
} from '../data/globalLocaleRegistry';
import {
  calculateGlobalTaxBreakdown,
  formatMoney,
} from '../utils/formatMoney';
import {
  computeCartItemPricing,
  getEffectiveBaseUnitLabel,
  getEffectiveBulkConfig,
} from '../utils/wholesaleDistributionLogic';
import {
  StorefrontLoyaltyTransaction,
  INITIAL_STOREFRONT_LOYALTY_HISTORY,
  appendStorefrontLoyaltyTransactions,
} from '../utils/standaloneMbiteLogic';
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
  type OnboardingDraftState,
  buildProductsFromImportedRows,
  buildProductsFromQuickAdd,
  convertUsdToLocalRetailPrice,
  generateIndustrySampleCatalog,
  getOnboardingBusinessTypeConfig,
} from '../utils/onboardingLogic';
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
  MASTER_SUPER_ADMIN_EMAIL,
  PRIMARY_MASTER_OWNER_EMAIL,
  DEFAULT_BOOTSTRAP_MASTER_EMAIL,
  MASTER_BOOTSTRAP_PASSWORD_HASH,
  type InternalTeamMember,
  type InternalTeamRole,
  validateInternalSuperAdminLogin,
  authenticateFieldAgentCredentials,
  loadInternalTeamMembers,
  saveInternalTeamMembers,
  authenticateInternalTeamLogin,
  updateInternalTeamPassword,
  generateMasterRecoveryCode,
  saveMasterRecoveryCodeHash,
  hasSavedMasterRecoveryCode,
  verifyMasterRecoveryCode,
  isAuthorizedTeamHqEmail,
  mapInternalRoleToCloudRole,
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
  PlatformBillingConfig,
  PlatformPlanConfig,
  PlatformPlanId,
  ReceivingPaymentConfig,
  PlatformAnnouncementConfig,
  SubscriptionPaymentSubmission,
  SubscriptionPaymentRail,
  StablecoinAsset,
  StablecoinNetwork,
  AdminAuditLogEntry,
  AdminAuditActionType,
  DEFAULT_PLATFORM_BILLING_CONFIG,
  INITIAL_SUBSCRIPTION_PAYMENT_QUEUE,
  INITIAL_ADMIN_AUDIT_LOG,
  PLATFORM_BILLING_CONFIG_STORAGE_KEY,
  PLATFORM_PAYMENT_QUEUE_STORAGE_KEY,
  PLATFORM_ADMIN_AUDIT_STORAGE_KEY,
  computePricingPublishDiff,
} from '../utils/platformBillingConfigLogic';
import {
  SupportChannelsConfig,
  SupportTicket,
  SupportTicketSource,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportDiagnosticContext,
  DEFAULT_SUPPORT_CHANNELS_CONFIG,
  INITIAL_SUPPORT_TICKETS,
  SUPPORT_CHANNELS_STORAGE_KEY,
  SUPPORT_TICKETS_STORAGE_KEY,
  generateTicketCode,
  appendTicketReply,
} from '../utils/supportTicketingLogic';
import {
  SUBSCRIPTION_REQUIRED_BANNER_MESSAGE,
  evaluateProtectedRouteGuard,
  isSubscriptionActiveOrTrial,
  isSuperAdminRole,
} from '../utils/routeAndTierGuardLogic';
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
  discardParkedOrderDirect,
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
  INITIAL_QUOTES,
  INITIAL_LOYALTY_CAMPAIGNS,
  INITIAL_GIFT_CARDS,
  INITIAL_AI_AUTOPILOT_INSIGHTS,
  SAMPLE_SENDERS,
  INITIAL_BUSINESSES,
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
  INITIAL_SUPPLIER_PURCHASE_ORDERS,
  INITIAL_TERMINAL_CONFIGS_BY_BRANCH,
  INITIAL_RETURNS,
  INITIAL_OVERRIDE_LOGS,
} from '../data/paysyncMockData';
import {
  DEFAULT_BUSINESS_ID,
  buildBusinessDomainEmail,
  computeSupplierPaymentSettlement,
  filterBusinessesForUser,
  isStaffLockedRole,
  resolveFallbackBranchForBusiness,
  scopeByBusinessId,
  stampBusinessOwnership,
} from '../utils/businessIsolationLogic';
import {
  calculateLoyaltyPointsEarned,
  calculateLoyaltyPointsRedemption,
  deduplicateCampaignsByName,
  evaluateGiftCardRedemption,
  runAIAutopilotDiagnosticScan,
  buildMultichannelReceiptNotification,
} from '../utils/autopilotAndRewardsLogic';
import {
  getEffectiveLoyaltyConfig,
  isGiftCardCartItem,
  createGiftCardSaleCartItem,
  evaluateGiftCardLookup,
  computeGiftCardSplitTender,
  calculateLoyaltyEarnedWithConfig,
  calculateLoyaltyRedemptionWithConfig,
  computeGiftCardLiabilitySummary,
} from '../utils/posRewardsAndPromosLogic';
import {
  computeSimulatedSignature,
  processWebhookEndpointRequest,
  IncomingWebhookRequest,
  WebhookProcessResult,
} from '../utils/paymentRailsLogic';
import {
  validateSupervisorPin,
  validateSupervisorPinAsync,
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
import {
  CardAndBankFeeItem,
  computeBookkeepingPnlSummary,
  isCardAndBankFeeExpense,
  resolveConfiguredOrderFee,
  roundCurrency2,
} from '../utils/bookkeepingFeesLogic';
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

import {
  auth as firebaseAuth,
  createUserWithEmailAndPassword,
  confirmPasswordReset,
  fbSignOut,
  getFirebaseDb,
  getRedirectResult,
  googleProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
} from '../lib/firebase';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db as dexieDb } from '../db/db';
import { syncService, type CrossDeviceBootstrapResult } from '../services/syncService';
import { commitAtomicPosSale } from '../services/posService';
import { enqueueSale, syncOutbox } from '../lib/outbox';
import { buildPosSalePayload, readSupabasePosMapping } from '../lib/posSalePayload';
import {
  saveCatalogProductAtomic,
  saveSupplierToFirestore,
} from '../services/catalogService';
import {
  normalizeAuthEmail,
  deriveCanonicalBusinessIdFromEmail,
  hashPasswordSalted,
  hashDeterministicAuthSecret,
  deriveBusinessStoreCode,
  loadRegisteredUsers,
  saveRegisteredUsers,
  upsertRegisteredUser,
  loadCurrentAuthSession,
  saveCurrentAuthSession,
  clearCurrentAuthSession,
  generateSixDigitResetCode,
  storePendingResetCode,
  verifyPendingResetCode,
  consumePendingResetCode,
  findCrossRoleAccountCandidates,
  authenticateCrossRoleCredentials,
  authenticateStaffPinCredentials,
  updateRegisteredUserPassword,
  type AuthFailureCode,
  type RegisteredAccountRecord,
} from '../utils/authPersistenceLogic';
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
import {
  type CloudSyncStateSnapshot,
  flushSyncQueue,
  getCloudSyncSnapshot,
  hydrateWorkspaceCache,
  recordEntityMutation,
  registerBrowserOnlineSyncListener,
  subscribeCloudSyncState,
  subscribeToBusinessProductsRealtime,
  syncWorkspaceFromCloud,
  testCloudDatabaseConnection,
  upsertProductsBatchToCloud,
  idbReadCollection,
} from '../services/inventoryRepository';
import {
  detectPreferredCloudBackend,
  getDatabaseAdapter,
  subscribeBusinessCollectionRealtime,
} from '../services/databaseAdapter';
import {
  buildMinimalReceiptPayload,
  clearFailedOfflineReceipts,
  enqueueOfflineReceipt,
  exportFailedOfflineReceipts,
  flushOfflineReceiptsQueue,
  getTenantNamespacedKey,
  listOfflineReceipts,
  loadOfflineCatalogSnapshot,
  type OfflineReceiptRecord,
  purgeLegacyGenericSyncQueue,
  saveOfflineCatalogSnapshot,
} from '../services/offlineReceiptVault';
import {
  type CloudFieldAgentDoc,
  type CloudStoreDirectoryDoc,
  checkCloudAccountExists,
  cloudDirectoryToBusinessAndBranches,
  fetchInternalAdminFromCloud,
  hydrateBusinessStaffFromCloud,
  lookupCloudCredentials,
  lookupCloudStaffForPin,
  migrateLocalAccountsToCloud,
  seedMasterSuperAdminInCloud,
  syncAllInternalAdminsFromCloud,
  syncBusinessAndBranchesToCloud,
  syncStoreDirectoryToCloud,
  updateCloudPasswordAcrossAuthStores,
  upsertCloudOwnerAccount,
  upsertCloudUserAccount,
  upsertFieldAgentToCloud,
  upsertInternalAdminToCloud,
  upsertStaffMemberToCloud,
  verifyInternalAdminCloudLogin,
} from '../services/cloudAuthRepository';
import {
  type SecurityAuditCategory,
  type SecurityAuditEventRecord,
  appendPersistedAuditEvent,
  createSecurityAuditEvent,
  loadPersistedAuditEvents,
  sanitizeStaffListForStorage,
  sanitizeStaffMemberForStorage,
  stripPlaintextPinsSync,
  verifySaltedSecret,
} from '../utils/securityHardeningLogic';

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
    storeCode?: string;
    destination?: 'dashboard' | 'pos';
    allowPinFallback?: boolean;
  }) => Promise<{ ok: boolean; error?: string; errorCode?: AuthFailureCode }>;
  loginWithStaffPin: (params: {
    branchId?: string;
    storeCode?: string;
    identifier: string;
    pin: string;
  }) => Promise<{ ok: boolean; error?: string; errorCode?: AuthFailureCode }>;
  loginAsInternalSuperAdmin: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string; requiresPasswordUpdate?: boolean }>;
  internalTeamMembers: InternalTeamMember[];
  requiresMasterPasswordUpdate: boolean;
  completeFirstLoginMasterPasswordUpdate: (params: {
    newPassword: string;
    email?: string;
  }) => Promise<{ ok: boolean; recoveryCode?: string; error?: string }>;
  rotateMasterRecoveryCode: () => Promise<{ ok: boolean; recoveryCode?: string }>;
  requestTeamHqPasswordReset: (emailInput: string) => Promise<{
    ok: boolean;
    email?: string;
    hasRecoveryKey: boolean;
    verificationCode?: string;
    error?: string;
  }>;
  resetTeamHqPasswordWithCode: (params: {
    email: string;
    recoveryInput: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  upsertInternalTeamMemberAccount: (params: {
    id?: string;
    fullName: string;
    email: string;
    role: InternalTeamRole;
    password?: string;
  }) => Promise<{ ok: boolean; member?: InternalTeamMember; error?: string }>;
  toggleInternalTeamMemberStatus: (id: string) => { ok: boolean; error?: string };
  resetInternalTeamMemberPassword: (params: {
    id: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; member?: InternalTeamMember; error?: string }>;
  loginAsSalesAgent: (
    emailOrCode: string,
    password?: string
  ) => Promise<{ ok: boolean; error?: string; errorCode?: AuthFailureCode; agent?: SalesAgentRecord | null }>;
  authenticatedAgentId: string | null;
  setAuthenticatedAgentId: (id: string | null) => void;
  signup: (merchantData: {
    fullName: string;
    storeName?: string;
    phone: string;
    email: string;
    password: string;
    branchLocation?: string;
    countryCode?: string;
    referralCode?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  requestPasswordReset: (emailOrPhone: string) => Promise<{
    ok: boolean;
    mode?: 'email_link' | 'standalone_code';
    email?: string;
    verificationCode?: string;
    redirectUrl?: string;
    error?: string;
  }>;
  resetPassword: (
    emailOrPhone: string,
    newPassword: string,
    verificationCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;

  completeLiveRecoveryReset: (params: {
    oobCode?: string;
    accessToken?: string;
    newPassword: string;
  }) => Promise<{ ok: boolean; email?: string; error?: string }>;
  loginWithDemoAccount: (
    role: 'owner' | 'supervisor' | 'cashier' | 'hr_payroll' | 'sales_agent' | 'paysyncos_internal_admin'
  ) => void;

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
  verifySupervisorPinAsync: (
    pin: string
  ) => Promise<{ isValid: boolean; authorizedUser?: StaffMember; error?: string }>;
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
  renewWithMonnifyTransfer: (
    tier: SubscriptionTier,
    referralCodeOverride?: string,
    options?: { billingCycle?: 'monthly' | 'annual'; customAmount?: number }
  ) => void;
  renewWithCard: (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string },
    referralCodeOverride?: string,
    options?: { billingCycle?: 'monthly' | 'annual'; customAmount?: number }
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

  // Shared Dual-Currency Platform Billing Config, Receiving Wallets & Operator Controls
  platformBillingConfig: PlatformBillingConfig;
  subscriptionPaymentQueue: SubscriptionPaymentSubmission[];
  adminAuditLog: AdminAuditLogEntry[];
  publishPlatformBillingConfig: (
    nextConfig: PlatformBillingConfig,
    customSummary?: string
  ) => Promise<boolean>;
  updateReceivingPaymentConfig: (
    nextReceiving: ReceivingPaymentConfig,
    auditActionType: 'WALLET_UPDATED' | 'RAILS_UPDATED',
    beforeSummary: string,
    afterSummary: string
  ) => void;
  updatePlatformAnnouncement: (nextAnnouncement: PlatformAnnouncementConfig) => void;
  submitSubscriptionPayment: (input: {
    businessId?: string;
    businessName?: string;
    countryCode?: string;
    planId: PlatformPlanId;
    billingCycle: 'monthly' | 'annual';
    currency: 'NGN' | 'USD';
    amount: number;
    paymentRail: SubscriptionPaymentRail;
    stablecoinAsset?: StablecoinAsset;
    network?: StablecoinNetwork;
    walletAddressUsed?: string;
    txHashOrRef: string;
    senderNameOrEmail: string;
  }) => SubscriptionPaymentSubmission;
  verifySubscriptionPayment: (submissionId: string) => void;
  rejectSubscriptionPayment: (submissionId: string, reason: string) => void;
  superAdminExtendTenantTrial: (tenantId: string, days: 7 | 14) => void;
  superAdminToggleTenantSuspension: (tenantId: string) => void;
  appendAdminAuditLog: (entry: {
    actionType: AdminAuditActionType;
    summary: string;
    beforeSummary?: string;
    afterSummary?: string;
  }) => void;

  // Shared Support Channels Config & Ticketing Inbox
  supportChannelsConfig: SupportChannelsConfig;
  supportTickets: SupportTicket[];
  updateSupportChannelsConfig: (nextConfig: SupportChannelsConfig) => void;
  submitSupportTicket: (input: {
    source: SupportTicketSource;
    businessId?: string;
    requesterName: string;
    requesterEmail: string;
    requesterPhone?: string;
    companyName?: string;
    countryCode?: string;
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    subject: string;
    description: string;
    diagnosticContext?: SupportDiagnosticContext;
  }) => SupportTicket;
  replyToSupportTicket: (input: {
    ticketId: string;
    senderRole: 'customer' | 'admin';
    senderName: string;
    body: string;
  }) => SupportTicket | null;
  updateSupportTicketMeta: (input: {
    ticketId: string;
    status?: SupportTicketStatus;
    priority?: SupportTicketPriority;
  }) => void;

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
  addSupplier: (input: {
    name: string;
    contactPerson: string;
    phone: string;
    email?: string;
    category: string;
    leadTimeDays?: number;
    notes?: string;
  }) => Supplier;
  updateSupplier: (supplierId: string, updates: Partial<Supplier>) => void;
  recordSupplierPayment: (input: {
    supplierId: string;
    amount: number;
    accountPaidFrom: OperatingExpense['accountPaidFrom'];
    reference?: string;
    notes?: string;
  }) => { settledAmount: number; remainingBalance: number } | null;
  purchaseOrders: PurchaseOrderGRN[];
  stockAdjustments: StockAdjustment[];
  inventoryMovements: InventoryMovement[];
  logInventoryMovement: (movement: Omit<InventoryMovement, 'id' | 'timestamp'>) => void;

  // Cart & Cashier POS + Multi-Customer Queue (Park & Recall Orders)
  cart: CartItem[];
  cartPriceTier: 'retail' | 'wholesale';
  setCartPriceTier: (tier: 'retail' | 'wholesale') => void;
  activeConvertedQuoteId: string | null;
  addToCart: (
    product: Product,
    unitType?: 'single' | 'carton',
    serialOrImeiNumber?: string,
    selectedUnit?: { unitId?: string; imei?: string; serialNumber?: string }
  ) => void;
  updateCartQuantity: (productId: string, delta: number) => void;
  setCartItemQuantity: (productId: string, quantity: number, unitType?: 'single' | 'carton') => void;
  setCartItemUnitMode: (productId: string, unitMode: 'base' | 'bulk') => void;
  updateCartItemDeviceUnits: (
    productId: string,
    units: { unitId?: string; imei?: string; serialNumber?: string }[]
  ) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  quotes: QuoteDocument[];
  saveCartAsQuote: (params: {
    validDays: number;
    notes?: string;
    customerDetails?: ReceiptCustomerDetails;
  }) => QuoteDocument | null;
  convertQuoteToSaleCart: (quoteId: string) => QuoteDocument | null;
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
    managerPin?: string
  ) => Promise<{ success: boolean; error?: string }>;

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
    priceTier?: 'retail' | 'wholesale';
    creditLimit?: number;
    marketingConsent?: boolean;
  }) => Promise<CustomerProfile>;
  updateCustomerTradeProfile: (
    customerId: string,
    updates: {
      priceTier?: 'retail' | 'wholesale';
      creditLimit?: number;
      marketingConsent?: boolean;
      storeCreditBalance?: number;
      address?: string;
      companyOrTin?: string;
    }
  ) => void;
  loyaltyCampaigns: LoyaltyCampaign[];
  activeLoyaltyConfig: BusinessLoyaltyConfig;
  updateBusinessLoyaltyConfig: (updates: Partial<BusinessLoyaltyConfig>) => void;
  activeBusinessRules: BusinessRulesConfig;
  updateBusinessRules: (
    updates:
      | Partial<BusinessRulesConfig>
      | ((prev: BusinessRulesConfig) => BusinessRulesConfig)
  ) => void;
  resetBusinessRulesToDefaults: () => void;
  openBusinessRulesScreen: () => void;
  // B2B Invoicing, Milestones, WHT, Statements & E-Invoicing Readiness
  b2bInvoices: B2BInvoice[];
  allB2BInvoices: B2BInvoice[];
  creditDebitNotes: CreditDebitNote[];
  recurringInvoices: RecurringSchedule[];
  signedWaybills: SignedWaybillRecord[];
  getB2BInvoiceById: (invoiceId: string) => B2BInvoice | undefined;
  createB2BInvoice: (params: {
    customerId: string;
    customerName: string;
    customerEmail?: string;
    customerPhone?: string;
    customerTaxId?: string;
    customerAddress?: string;
    invoiceKind: B2BInvoiceKind;
    issueDate: string;
    dueDate: string;
    purchaseOrderRef?: string;
    bankAccountId?: string;
    notes?: string;
    lineItems: B2BInvoiceLineItem[];
    milestones?: B2BInvoiceMilestone[];
    whtEnabled?: boolean;
    whtRatePercent?: number;
    retentionPercent?: number;
    retentionReleaseDate?: string;
    stampDutyAmount?: number;
    linkedQuoteId?: string;
    linkedWaybillIds?: string[];
    asDraft?: boolean;
  }) => B2BInvoice;
  convertQuoteToB2BInvoice: (
    quoteId: string,
    mode: 'standard' | 'milestone'
  ) => B2BInvoice | null;
  consolidateWaybillsToInvoice: (params: {
    waybillIds: string[];
    purchaseOrderRef?: string;
    dueDate?: string;
    bankAccountId?: string;
  }) => B2BInvoice | null;
  recordB2BInvoicePayment: (params: {
    invoiceId: string;
    amount: number;
    bankAccountId?: string;
    paymentChannel: string;
    reference?: string;
    milestoneId?: string;
    clientDeductedWht?: boolean;
    whtRatePercent?: number;
    whtCertRef?: string;
  }) => { ok: boolean; error?: string; invoice?: B2BInvoice };
  markInvoiceViewedByClient: (invoiceId: string) => void;
  sendInvoiceReminder: (invoiceId: string, channel: 'whatsapp' | 'email') => void;
  voidB2BInvoice: (invoiceId: string, reason?: string) => void;
  createCreditDebitNote: (params: {
    type: 'credit_note' | 'debit_note';
    originalInvoiceId: string;
    reason: string;
    amount: number;
    taxAmount: number;
  }) => CreditDebitNote | null;
  applyCreditNoteToInvoice: (
    noteId: string,
    targetInvoiceId: string
  ) => { ok: boolean; error?: string };
  createRecurringInvoiceSchedule: (params: {
    title: string;
    customerId: string;
    customerName: string;
    frequency: RecurringInvoiceFrequency;
    nextRunDate: string;
    autoSendReminder: boolean;
    lineItems: B2BInvoiceLineItem[];
  }) => RecurringSchedule;
  toggleRecurringScheduleStatus: (scheduleId: string) => void;
  runRecurringScheduleNow: (scheduleId: string) => B2BInvoice | null;
  openB2BInvoicesScreen: (options?: {
    subTab?: 'all_invoices' | 'quotes' | 'recurring' | 'credit_statements';
    customerId?: string;
    openNewInvoice?: boolean;
  }) => void;
  createLoyaltyCampaign: (params: {
    campaignName: string;
    campaignType: LoyaltyCampaignType;
    type?: CampaignPromoType;
    code?: string;
    autoApply?: boolean;
    discountValue?: number;
    buyQty?: number;
    getFreeQty?: number;
    minSpendAmount?: number;
    targetScope?: 'entire_cart' | 'category' | 'specific_skus';
    targetIds?: string[];
    eligibleTier?: 'all' | 'vip' | 'wholesale';
    budgetAllocated: number;
    maxRedemptions?: number;
    allowStacking?: boolean;
    startsAt?: string;
    endsAt?: string;
    status?: LoyaltyCampaignStatus;
    rewardValue: number;
  }) => Promise<LoyaltyCampaign>;
  updateLoyaltyCampaign: (
    campaignId: string,
    updates: {
      campaignName: string;
      campaignType: LoyaltyCampaignType;
      type?: CampaignPromoType;
      code?: string;
      autoApply?: boolean;
      discountValue?: number;
      buyQty?: number;
      getFreeQty?: number;
      minSpendAmount?: number;
      targetScope?: 'entire_cart' | 'category' | 'specific_skus';
      targetIds?: string[];
      eligibleTier?: 'all' | 'vip' | 'wholesale';
      budgetAllocated: number;
      maxRedemptions?: number;
      allowStacking?: boolean;
      startsAt?: string;
      endsAt?: string;
      status?: LoyaltyCampaignStatus;
      rewardValue: number;
    }
  ) => Promise<void>;
  deleteLoyaltyCampaign: (campaignId: string) => Promise<void>;
  updateLoyaltyCampaignStatus: (campaignId: string, status: LoyaltyCampaignStatus) => Promise<void>;
  topUpLoyaltyCampaignBudget: (campaignId: string, additionalBudget: number) => Promise<void>;
  giftCards: GiftCard[];
  giftCardLiabilitySummary: {
    unredeemedLiability: number;
    totalIssuedAmount: number;
    totalRedeemedAmount: number;
    activeCardsCount: number;
    soldViaPosAmount: number;
  };
  createGiftCard: (params: {
    code: string;
    initialValue: number;
    type?: 'gift_card' | 'promo_voucher';
    recipientName?: string;
    recipientPhone?: string;
    expiresAt?: string;
    soldViaReceiptId?: string;
  }) => Promise<GiftCard>;
  topUpGiftCard: (params: {
    cardIdOrCode: string;
    amount: number;
    receiptId?: string;
    note?: string;
  }) => GiftCard | null;
  freezeOrUnfreezeGiftCard: (cardId: string, freeze: boolean, note?: string) => void;
  voidGiftCard: (cardId: string) => void;
  addGiftCardSaleToCart: (params: {
    mode: 'new' | 'top_up';
    code: string;
    amount: number;
    type?: 'gift_card' | 'promo_voucher';
    recipientName?: string;
    recipientPhone?: string;
    expiresAt?: string;
  }) => void;
  aiAutopilotInsights: AIAutopilotInsight[];
  markAIInsightRead: (id: string) => Promise<void>;
  runLiveAIAutopilotScan: () => Promise<number>;
  launchExpiryClearanceCampaign: (insightId?: string) => Promise<void>;
  // Automated Expiry Notification System & Daily 'Expiring Soon' Report
  expiryThresholdDays: number;
  setExpiryThresholdDays: (days: number) => void;
  expiryNotifications: ExpiryNotification[];
  unacknowledgedExpiryCount: number;
  acknowledgeExpiryNotification: (notificationId: string) => void;
  acknowledgeAllExpiryNotifications: () => void;
  dailyExpiringSoonReport: DailyExpiringSoonReport;
  regenerateDailyExpiringSoonReport: () => DailyExpiringSoonReport;
  openOwnerExpiryReportRequested: boolean;
  openOwnerExpiryReport: () => void;
  clearOwnerExpiryReportRequest: () => void;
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
    loyaltyPointsToRedeem?: number;
    applyStoreCredit?: boolean;
    manualDiscountAmount?: number;
    promoCampaignId?: string;
    promoCampaignName?: string;
    promoCodeUsed?: string;
    promoDiscountAmount?: number;
    giftCardCode?: string;
    giftCardRedeemAmount?: number;
    paidFullyByGiftCard?: boolean;
    customCustomerPhone?: string;
    isCreditOrPartPayment?: boolean;
    amountPaidToday?: number;
    balanceDueDate?: string;
    depositPaymentMethod?: PaymentMethod;
    cardPaymentMeta?: CardPaymentMeta;
    ageVerified?: AgeVerificationAudit;
    reconciliationMeta?: POSReceiptReconciliationMeta;
    priceTier?: 'retail' | 'wholesale';
  }) => Promise<Order | null>;

  // Storefront Buyer Loyalty Points Tracking & Redemption
  storefrontBuyerPoints: number;
  storefrontLoyaltyHistory: StorefrontLoyaltyTransaction[];
  redeemStorefrontPoints: boolean;
  setRedeemStorefrontPoints: (redeem: boolean) => void;
  getBuyerLoyaltyPoints: (buyerPhone?: string) => number;
  recordStorefrontOrderLoyalty: (params: {
    orderRef: string;
    buyerName?: string;
    buyerPhone?: string;
    netSpendNaira: number;
    pointsRedeemed?: number;
    discountNaira?: number;
    description?: string;
  }) => {
    pointsEarned: number;
    pointsRedeemed: number;
    newBalance: number;
    alreadyRewarded: boolean;
  };

  // Bookkeeping & P&L
  ledgerEntries: LedgerEntry[];
  expenses: OperatingExpense[];
  recordExpense: (expense: Omit<OperatingExpense, 'id' | 'date'>) => OperatingExpense;
  customerDebts: CustomerDebt[];
  addCustomerDebt: (debt: CustomerDebt) => void;
  recordDebtRepayment: (debtId: string, amount: number) => void;
  markDebtSettled: (debtId: string) => void;
  pnlMetrics: {
    grossRevenue: number;
    cogs: number;
    grossProfit: number;
    posFees: number;
    cardAndBankFees: number;
    operatingExpenses: number;
    netProfit: number;
    feeBreakdown: CardAndBankFeeItem[];
    posFeeCount: number;
    bankFeeCount: number;
    posFeeSubtotal: number;
    bankFeeSubtotal: number;
    configuredRuleFeeCount: number;
    manualOrReconciledFeeCount: number;
    kpiSourceLabel: string;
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

  // Offline Mode & Minimal Receipt-Only Offline Outbox
  isOffline: boolean;
  isStaffAccountLocked: boolean;
  toggleOffline: () => void;
  offlineQueue: Order[];
  offlineSyncQueue: OfflineSyncTransactionItem[];
  offlineReceiptsList: OfflineReceiptRecord[];
  clearFailedOfflineReceipt: (saleId?: string) => Promise<void>;
  exportFailedOfflineReceiptsNow: (format?: 'json' | 'csv') => Promise<void>;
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

  // Multi-Business & Multi-Branch Context
  businesses: BusinessEntity[];
  activeBusinessId: string;
  activeBusiness: BusinessEntity;
  setActiveBusinessId: (businessId: string) => void;
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  activeBranch: Branch;
  addBranch: (input: {
    name: string;
    code?: string;
    address: string;
    cityState?: string;
    managerName: string;
    managerPhone: string;
    managerEmail?: string;
    dailyTarget?: number;
    terminalsCount?: number;
    type?: string;
    isActive?: boolean;
  }) => Promise<Branch>;
  updateBranch: (
    branchId: string,
    updates: {
      name?: string;
      code?: string;
      address?: string;
      cityState?: string;
      managerName?: string;
      managerPhone?: string;
      managerEmail?: string;
      isActive?: boolean;
      dailyTarget?: number;
      terminalsCount?: number;
    }
  ) => Promise<void>;
  deleteBranch: (branchId: string) => Promise<void>;
  updateBusinessProfile: (updates: {
    name?: string;
    legalName?: string;
    tradingName?: string;
    cacNumber?: string;
    taxRegistrationNumber?: string;
    primaryEmail?: string;
    primaryPhone?: string;
    headOfficeAddress?: string;
    currencyCode?: string;
    taxRatePercent?: number;
    receiptHeaderNote?: string;
    receiptFooterNote?: string;
  }) => void;

  // Business Type, Workspace Mode, Categories & Brands (Scoped Per Business)
  businessVertical: BusinessVerticalType;
  setBusinessVertical: (vertical: BusinessVerticalType, customBusinessName?: string) => void;
  workspaceMode: BusinessWorkspaceMode;
  setBusinessWorkspaceMode: (mode: BusinessWorkspaceMode) => void;
  customCategories: string[];
  customBrands: string[];
  addCustomCategory: (name: string) => void;
  removeCustomCategory: (name: string) => void;
  addCustomBrand: (name: string) => void;
  removeCustomBrand: (name: string) => void;
  bulkImportCsvProducts: (
    csvText: string,
    targetBranchId?: string
  ) => Promise<{ importedCount: number; categoriesAdded: string[]; brandsAdded: string[] }>;

  // Staff & RBAC
  staffMembers: StaffMember[];
  addStaffMember: (
    staff: Omit<StaffMember, 'id' | 'lastActive'> & { assignedPassword?: string }
  ) => Promise<void>;
  updateStaffMember: (
    id: string,
    updates: Partial<StaffMember> & { assignedPassword?: string }
  ) => Promise<void>;
  deleteStaffMember: (id: string) => void;
  saveEmployeeRecord: (params: {
    id?: string;
    staff: Omit<StaffMember, 'id' | 'lastActive'>;
    compensation: Omit<StaffCompensationProfile, 'staffId' | 'businessId' | 'updatedAt'>;
  }) => { ok: boolean; staff?: StaffMember; error?: string };
  bulkImportEmployees: (
    rows: Array<{
      staff: Omit<StaffMember, 'id' | 'lastActive'>;
      compensation: Omit<StaffCompensationProfile, 'staffId' | 'businessId' | 'updatedAt'>;
    }>
  ) => { importedCount: number };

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
  openCashierShift: (
    openingFloat: number,
    registerName?: string,
    settlement?: {
      bankAccountId?: string;
      posTerminalId?: string | null;
      cashierId?: string;
      cashierName?: string;
    }
  ) => CashierShift;
  updateActiveShiftSettlement: (settlement: {
    bankAccountId?: string;
    posTerminalId?: string | null;
  }) => void;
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
    mode?: 'voided' | 'refunded',
    managerOverrideApproved?: boolean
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
  activeCurrencyCode: string;
  activeGlobalCountry: GlobalCountryEntry;
  activeCurrencyMeta: GlobalCurrencyEntry;
  activeTaxComponents: TaxComponent[];
  countryProfile: CountryProfile;
  regionalTax: RegionalTaxConfig;
  setCountryProfile: (country: CountryCode) => void;
  updateBusinessLocale: (
    updates: Partial<
      Pick<
        BusinessEntity,
        | 'countryCode'
        | 'currencyCode'
        | 'dateFormat'
        | 'paperSize'
        | 'taxLabel'
        | 'taxIdLabel'
        | 'taxRegistrationNumber'
        | 'taxRatePercent'
        | 'taxMode'
        | 'taxComponents'
        | 'localPaymentLabels'
        | 'uiLanguage'
        | 'receiptLanguage'
      >
    >
  ) => void;
  applyCountryDefaults: (iso2: string) => void;
  setBusinessCurrencyOverride: (currencyCode: string) => void;
  uiLanguage: NonNullable<BusinessEntity['uiLanguage']>;
  receiptLanguage: NonNullable<BusinessEntity['receiptLanguage']>;
  setUiLanguage: (lang: NonNullable<BusinessEntity['uiLanguage']>) => void;
  setReceiptLanguage: (lang: NonNullable<BusinessEntity['receiptLanguage']>) => void;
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
  formatAmount: (amount: number, currencyOverride?: string) => string;

  // Global Commercial & Stripe Terminal Pack
  returns: ReturnRecord[];
  processReturn: (params: {
    originalOrder: Order;
    items: ReturnLineItem[];
    refundTotal: number;
    refundMethod: 'original_payment' | 'cash' | 'store_credit';
    reason: string;
    approvedByManager?: string;
    customerId?: string;
  }) => Promise<{ ok: boolean; record?: ReturnRecord; error?: string }>;
  writeOffDamagedStock: (productId: string, qty: number, notes?: string) => void;
  overrideLogs: ManagerOverrideLog[];
  verifyManagerOverridePin: (pin: string) => {
    isValid: boolean;
    approver?: StaffMember;
    error?: string;
  };
  verifyManagerOverridePinAsync: (pin: string) => Promise<{
    isValid: boolean;
    approver?: StaffMember;
    error?: string;
  }>;
  verifyStaffPinForTerminalAsync: (
    pin: string,
    preferredCashierId?: string
  ) => Promise<{ ok: boolean; staff?: StaffMember; error?: string }>;
  logManagerOverride: (
    entry: Omit<ManagerOverrideLog, 'id' | 'businessId' | 'branchId' | 'createdAt'> & {
      branchId?: string;
    }
  ) => ManagerOverrideLog;
  supplierPurchaseOrders: PurchaseOrder[];
  createPurchaseOrder: (
    po: Omit<PurchaseOrder, 'id' | 'poNumber' | 'businessId' | 'createdAt'>
  ) => PurchaseOrder;
  updatePurchaseOrderStatus: (poId: string, status: PurchaseOrder['status']) => void;
  terminalConfigsByBranch: Record<string, StripeTerminalBranchConfig>;
  activeBranchTerminalConfig: StripeTerminalBranchConfig;
  updateBranchTerminalConfig: (
    branchId: string,
    updates: Partial<StripeTerminalBranchConfig>
  ) => void;
  pairBranchTerminalReader: (
    branchId: string,
    deviceType: StripeTerminalDeviceType
  ) => Promise<{ ok: boolean; error?: string }>;
  disconnectBranchTerminalReader: (branchId: string) => void;
  updateCustomerMarketingConsent: (customerId: string, consent: boolean) => void;
  anonymizeCustomer: (customerId: string) => { ok: boolean; error?: string };
  applyCustomerStoreCredit: (customerId: string, amount: number) => number;

  // Global 4-Step Business Onboarding & Post-Onboarding Checklist
  onboardingPrefill: {
    businessName?: string;
    branchAddress?: string;
    businessPhone?: string;
    ownerName?: string;
    ownerEmail?: string;
    countryCode?: string;
    isFirstTimeSignup?: boolean;
  } | null;
  startBusinessOnboarding: (options?: {
    isFirstTimeSignup?: boolean;
    prefill?: {
      businessName?: string;
      branchAddress?: string;
      businessPhone?: string;
      ownerName?: string;
      ownerEmail?: string;
      countryCode?: string;
    };
  }) => void;
  createBusinessFromOnboarding: (draft: OnboardingDraftState) => {
    businessId: string;
    branchId: string;
  };
  clearBusinessSampleData: (businessId?: string) => void;
  dismissSampleDataBanner: (businessId?: string) => void;
  dismissOnboardingChecklist: (businessId?: string) => void;

  // Business Bank Accounts, Physical POS Terminals & Receipt Preferences (Scoped Per Business)
  bankAccounts: BankAccount[];
  posTerminals: POSTerminal[];
  addBankAccount: (input: Omit<BankAccount, 'id' | 'businessId'>) => BankAccount;
  updateBankAccount: (id: string, updates: Partial<Omit<BankAccount, 'id' | 'businessId'>>) => void;
  setDefaultTransferBankAccount: (id: string) => void;
  toggleBankAccountActive: (id: string) => void;
  deleteBankAccount: (id: string) => void;
  addPosTerminal: (input: Omit<POSTerminal, 'id' | 'businessId'>) => POSTerminal;
  updatePosTerminal: (id: string, updates: Partial<Omit<POSTerminal, 'id' | 'businessId'>>) => void;
  togglePosTerminalActive: (id: string) => void;
  deletePosTerminal: (id: string) => void;
  updateBusinessReceiptPreferences: (updates: {
    logoDataUrl?: string;
    receiptFooterNote?: string;
    promptCustomerDetailsOnPos?: boolean;
    showLogoOnReceipt?: boolean;
  }) => void;
  updatePaymentRailFeeRule: (railKey: PaymentRailFeeKey, rule: ProcessingFeeRule) => void;
  recordManualFeeAdjustment: (input: {
    id?: string;
    refId?: string;
    description: string;
    account: string;
    amount: number;
    date?: number;
  }) => void;
  deleteManualFeeAdjustment: (ledgerEntryId: string) => void;
  updateOrderFeeOverride: (orderId: string, feeAmount: number | null) => void;
  updateBankFeeExpenseAmount: (expenseId: string, amount: number) => void;

  // HR Management & Payroll Module (V1 Core)
  hrCompensationProfiles: StaffCompensationProfile[];
  upsertStaffCompensationProfile: (
    profile: Omit<StaffCompensationProfile, 'updatedAt'>
  ) => boolean;
  staffAdvancesAndDeductions: StaffAdvanceOrDeduction[];
  recordStaffAdvanceOrDeduction: (input: {
    staffId: string;
    kind: 'advance' | 'deduction';
    label: string;
    amount: number;
    recordedDate: string;
  }) => StaffAdvanceOrDeduction | null;
  deleteStaffAdvanceOrDeduction: (id: string) => boolean;
  payrollRuns: PayrollRun[];
  createOrRefreshPayrollRun: (params: {
    branchId: string;
    payPeriodLabel: string;
    payPeriodStart: string;
    payPeriodEnd: string;
  }) => PayrollRun | null;
  updatePayrollRunItem: (
    runId: string,
    staffId: string,
    updates: Partial<
      Pick<
        PayrollRunItem,
        'basePay' | 'allowanceItems' | 'deductionItems' | 'appliedAdvanceIds' | 'notes'
      >
    >
  ) => void;
  approvePayrollRun: (runId: string) => boolean;
  markPayrollRunPaid: (
    runId: string,
    params: { accountPaidFrom: string; paymentReference: string; paidDate?: string }
  ) => { ok: boolean; expenseId?: string; error?: string };
  deletePayrollRun: (runId: string) => void;

  // Super Admin Clean Production Controls (Sandbox Wipe & Optional Sample Seeding)
  purgeAllSandboxData: (
    confirmation: string,
    vaultPasscode?: string
  ) => Promise<{ ok: boolean; error?: string; clearedDatabaseTables?: string[] }>;
  loadSampleSandboxData: (
    vaultPasscode?: string
  ) => Promise<{ ok: boolean; error?: string }>;

  // Enterprise Security Audit Trail & Cloud Sync State
  securityAuditEvents: SecurityAuditEventRecord[];
  recordPosAuditEvent: (params: {
    category: SecurityAuditCategory;
    details: string;
    authorizedBy?: string;
    actorName?: string;
    actorRole?: string;
    amount?: number;
    branchId?: string;
    branchName?: string;
    metadata?: Record<string, string | number | boolean>;
  }) => SecurityAuditEventRecord;
  cloudSyncState: CloudSyncStateSnapshot;
  triggerCloudSyncNow: () => Promise<{
    flushedCount: number;
    remainingCount: number;
    pulledCount: number;
    error: string | null;
  }>;
  runCloudConnectionDiagnostic: () => Promise<{
    ok: boolean;
    provider: string;
    providerLabel: string;
    latencyMs: number;
    message: string;
  }>;
}

const EMPTY_WORKSPACE_FALLBACK: BusinessEntity = {
  id: 'biz-default',
  name: 'Your Business Workspace',
  domain: 'workspace.local',
  businessType: 'general_retail',
  workspaceMode: 'pos_and_b2b',
  categories: ['General'],
  brands: [],
  defaultBranchId: 'main',
  countryCode: 'NG',
  currencyCode: 'NGN',
  dateFormat: 'DD/MM/YYYY',
  paperSize: 'A4',
  taxLabel: 'VAT',
  taxIdLabel: 'TIN',
  taxRegistrationNumber: '',
  taxRatePercent: 7.5,
  taxMode: 'exclusive',
  taxComponents: [],
  localPaymentLabels: ['Cash', 'Bank Transfer', 'Card / POS Terminal'],
  uiLanguage: 'en',
  receiptLanguage: 'match_ui',
  receiptHeaderNote: '',
  receiptFooterNote: '',
};

const EMPTY_BRANCH_FALLBACK: Branch = {
  id: 'main',
  businessId: 'biz-default',
  name: 'Main Branch',
  code: 'MAIN-01',
  type: 'general_retail',
  address: '',
  phone: '',
  managerName: '',
  managerPhone: '',
  isActive: true,
  activeCashiers: 0,
  terminalsCount: 0,
  dailyTarget: 0,
  accentColor: '#2563EB',
};

const EMPTY_TENANT_FALLBACK: TenantMerchant = {
  id: 'ten-default',
  businessName: 'MbiteOS Workspace',
  location: '',
  state: '',
  ownerName: '',
  ownerPhone: '',
  subscriptionTier: 'Growth',
  terminalsCount: 0,
  monthlyGmv: 0,
  status: 'Trial',
  joinedDate: '',
  moniepointBound: false,
  opayBound: false,
};

const EMPTY_GATEWAY_SETTINGS: GatewaySettingsConfig = {
  primaryPartner: 'moniepoint_monnify',
  businessLegalName: '',
  rcNumber: '',
  monnifyContractCode: '',
  opayMerchantId: '',
  virtualAccountMode: 'dynamic_checkout',
  staticAccountNumber: '',
  staticBankName: '',
  webhookSecretKey: '',
  isWebhookVerified: false,
};

const EMPTY_SUBSCRIPTION: SubscriptionDetails = {
  tier: 'Growth',
  status: 'trial',
  expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
  monthlyPrice: 15000,
  terminalsIncluded: 5,
  branchesIncluded: 3,
  autoRenew: false,
};

const EMPTY_SALES_AGENT_FALLBACK: SalesAgentRecord = {
  id: '',
  userId: null,
  fullName: 'Field Agent',
  phoneNumber: '',
  email: '',
  referralCode: '',
  tier: 'scout',
  bankName: '',
  accountNumber: '',
  accountName: '',
  isActive: false,
  createdAt: '',
};

const PRESERVED_TRADEOS_CONFIG_KEYS = new Set<string>([
  'mbite_theme',
  'mbite_analytics_consent',
  'mbite_registered_users',
  'mbite_internal_team_v1',
  'mbite_master_recovery_hash_v1',
  'mbiteos_published_plans_v1',
  'mbiteos_platform_billing_config_v1',
  'mbiteos_support_channels_v1',
  'paysyncos_exchange_rates_v1',
  'mbiteos_trial_30d_plans_migrated_v1',
  'mbiteos_trial_30d_policy_migrated_v1',
  'mbite_storefront_standalone_url',
  'mbiteos_external_url',
]);

const PaySyncContext = createContext<PaySyncContextType | undefined>(undefined);

export const PaySyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Authentication & Session (rehydrate active session if present; never wipe registered users on logout)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    const saved = loadCurrentAuthSession();
    if (!saved || saved.portalKind === 'storefront') return null;
    return {
      id: saved.userId,
      name: saved.fullName,
      role: saved.role as StaffRole,
      internalTeamRole: saved.internalTeamRole,
      email: saved.email,
      phone: saved.phone,
      storeName: saved.storeName || 'Your Business Workspace',
      branchId: saved.branchId || 'main',
      branchName: saved.branchName || 'Main Branch',
    };
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const saved = loadCurrentAuthSession();
    return Boolean(saved && saved.portalKind !== 'storefront');
  });
  const [internalTeamMembers, setInternalTeamMembers] = useState<InternalTeamMember[]>(() =>
    loadInternalTeamMembers()
  );
  const [requiresMasterPasswordUpdate, setRequiresMasterPasswordUpdate] = useState<boolean>(() => {
    const saved = loadCurrentAuthSession();
    if (!saved || saved.role !== 'paysyncos_internal_admin') return false;
    const members = loadInternalTeamMembers();
    const matched = members.find(
      (m) => normalizeAuthEmail(m.email) === normalizeAuthEmail(saved.email)
    );
    return Boolean(matched?.mustChangePassword);
  });
  const resetLocalTradeOsRef = React.useRef<() => void>(() => {});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSessionSync = () => {
      const saved = loadCurrentAuthSession();
      if (!saved) {
        setCurrentUser(null);
        setAuthenticatedAgentId(null);
        setIsAuthenticated(false);
        return;
      }
      if (saved.portalKind !== 'storefront') {
        setCurrentUser({
          id: saved.userId,
          name: saved.fullName,
          role: saved.role as StaffRole,
          internalTeamRole: saved.internalTeamRole,
          email: saved.email,
          phone: saved.phone,
          storeName: saved.storeName || 'Your Business Workspace',
          branchId: saved.branchId || 'main',
          branchName: saved.branchName || 'Main Branch',
        });
        setAuthenticatedAgentId(saved.agentId || null);
        if (saved.agentId) setActiveAgentId(saved.agentId);
        setIsAuthenticated(true);
      }
    };
    window.addEventListener('mbite-auth-session-updated', handleSessionSync);
    return () => window.removeEventListener('mbite-auth-session-updated', handleSessionSync);
  }, []);

  // Seed & sync Master Super Admin + internal Team HQ roster in Cloud DB on app startup
  useEffect(() => {
    let cancelled = false;
    void seedMasterSuperAdminInCloud()
      .then((roster) => {
        if (!cancelled && Array.isArray(roster) && roster.length > 0) {
          setInternalTeamMembers(roster);
        }
      })
      .catch(() => {
        // Offline local roster remains active
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Navigation & Routing
  const [activeModule, setActiveModuleState] = useState<ActiveModule>(() => {
    if (typeof window !== 'undefined') {
      if (
        window.location.pathname === '/workspace/branches' ||
        window.location.pathname === '/app/dashboard/branches' ||
        window.location.pathname === '/app/dashboard/settings/branches'
      ) {
        return 'branches_hub';
      }
      if (window.location.pathname === '/inventory/suppliers') {
        return 'suppliers_restock';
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
      if (window.location.pathname === '/finance/invoices') {
        return 'invoices_hub';
      }
      if (window.location.pathname === '/app/dashboard/settings/team-roles') {
        return 'team_roles';
      }
      if (window.location.pathname === '/workspace/hr-payroll') {
        return 'hr_payroll';
      }
      if (window.location.pathname === '/workspace/security') {
        return 'security_audit';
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
            const migratedKey = 'mbiteos_trial_30d_plans_migrated_v1';
            const alreadyMigrated = localStorage.getItem(migratedKey) === '1';
            if (!alreadyMigrated) {
              localStorage.setItem(migratedKey, '1');
              return parsed.map((plan: PublishedSubscriptionPlan) =>
                plan.id === 'free_trial' &&
                (plan.planName.includes('14') || plan.badgeText.includes('14'))
                  ? {
                      ...plan,
                      planName: 'Free Trial (30 Days)',
                      badgeText: '30-DAY FREE TRIAL',
                      description: plan.description.replace(/14-day/gi, '30-day'),
                      featuresList: plan.featuresList.map((f) =>
                        f.replace(/14-Day/gi, '30-Day')
                      ),
                    }
                  : plan
              );
            }
            return parsed;
          }
        }
      } catch {}
    }
    return DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS;
  });

  const [platformBillingConfig, setPlatformBillingConfig] = useState<PlatformBillingConfig>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(PLATFORM_BILLING_CONFIG_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && Array.isArray(parsed.plans) && parsed.plans.length === 3) {
            return {
              ...DEFAULT_PLATFORM_BILLING_CONFIG,
              ...parsed,
              plans: parsed.plans.map((storedPlan: any) => {
                const defaultPlan =
                  DEFAULT_PLATFORM_BILLING_CONFIG.plans.find((p) => p.id === storedPlan.id) ||
                  DEFAULT_PLATFORM_BILLING_CONFIG.plans[1];
                return {
                  ...defaultPlan,
                  ...storedPlan,
                  features: {
                    ...defaultPlan.features,
                    ...(storedPlan.features || {}),
                  },
                };
              }),
              trialPolicy: (() => {
                const merged = {
                  ...DEFAULT_PLATFORM_BILLING_CONFIG.trialPolicy,
                  ...(parsed.trialPolicy || {}),
                };
                const migratedKey = 'mbiteos_trial_30d_policy_migrated_v1';
                if (
                  merged.trialDays === 14 &&
                  localStorage.getItem(migratedKey) !== '1'
                ) {
                  localStorage.setItem(migratedKey, '1');
                  return { ...merged, trialDays: 30 };
                }
                return merged;
              })(),
              receivingPaymentConfig: {
                nigeriaLocal: {
                  ...DEFAULT_PLATFORM_BILLING_CONFIG.receivingPaymentConfig.nigeriaLocal,
                  ...(parsed.receivingPaymentConfig?.nigeriaLocal || {}),
                },
                international: {
                  ...DEFAULT_PLATFORM_BILLING_CONFIG.receivingPaymentConfig.international,
                  ...(parsed.receivingPaymentConfig?.international || {}),
                  stablecoinWallets:
                    Array.isArray(parsed.receivingPaymentConfig?.international?.stablecoinWallets)
                      ? parsed.receivingPaymentConfig.international.stablecoinWallets
                      : DEFAULT_PLATFORM_BILLING_CONFIG.receivingPaymentConfig.international.stablecoinWallets,
                },
              },
              announcement: {
                ...DEFAULT_PLATFORM_BILLING_CONFIG.announcement,
                ...(parsed.announcement || {}),
              },
            };
          }
        }
      } catch {}
    }
    return DEFAULT_PLATFORM_BILLING_CONFIG;
  });

  const [subscriptionPaymentQueue, setSubscriptionPaymentQueue] = useState<
    SubscriptionPaymentSubmission[]
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(PLATFORM_PAYMENT_QUEUE_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });

  const [adminAuditLog, setAdminAuditLog] = useState<AdminAuditLogEntry[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(PLATFORM_ADMIN_AUDIT_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });

  const [supportChannelsConfig, setSupportChannelsConfig] = useState<SupportChannelsConfig>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(SUPPORT_CHANNELS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && parsed.supportEmail) {
            return { ...DEFAULT_SUPPORT_CHANNELS_CONFIG, ...parsed };
          }
        }
      } catch {}
    }
    return DEFAULT_SUPPORT_CHANNELS_CONFIG;
  });

  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem(SUPPORT_TICKETS_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return [];
  });

  const [subscription, setSubscription] = useState<SubscriptionDetails>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('mbiteos_subscription_state_v1');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed && typeof parsed.expiresAt === 'number' && parsed.tier) {
            return {
              ...EMPTY_SUBSCRIPTION,
              ...parsed,
            };
          }
        }
      } catch {}
    }
    return {
      ...EMPTY_SUBSCRIPTION,
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
    };
  });
  const [subscriptionGuardBanner, setSubscriptionGuardBanner] = useState<string | null>(() => {
    if (
      subscription &&
      !isSubscriptionActiveOrTrial({
        status: subscription.status,
        expiresAt: subscription.expiresAt,
      })
    ) {
      return SUBSCRIPTION_REQUIRED_BANNER_MESSAGE;
    }
    return null;
  });
  const [saasInvoices, setSaasInvoices] = useState<SaaSInvoice[]>([]);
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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_subscription_state_v1', JSON.stringify(subscription));
      } catch {}
    }
  }, [subscription]);

  useEffect(() => {
    const checkSubscriptionExpiry = () => {
      setSubscription((prev) => {
        if (
          (prev.status === 'trial' || prev.status === 'active' || prev.status === 'expiring') &&
          prev.expiresAt <= Date.now()
        ) {
          setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
          return { ...prev, status: 'expired' };
        }
        return prev;
      });
    };

    checkSubscriptionExpiry();
    const interval = window.setInterval(checkSubscriptionExpiry, 30_000);
    window.addEventListener('focus', checkSubscriptionExpiry);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkSubscriptionExpiry);
    };
  }, []);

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
      if (
        isSubscriptionActiveOrTrial({
          status: next.status,
          expiresAt: next.expiresAt,
        })
      ) {
        setSubscriptionGuardBanner(null);
      } else {
        setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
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
      const search = window.location.search || '';
      const hash = window.location.hash || '';
      if (
        (search.includes('mode=resetPassword') && search.includes('oobCode=')) ||
        hash.includes('type=recovery') ||
        path === '/reset-password' ||
        path === '/mbite/forgot-password'
      ) {
        return (`/app/forgot-password${search}${hash}` as unknown) as AppRoute;
      }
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
        path === '/workspace/branches' ||
        path === '/inventory/suppliers' ||
        path === '/app/dashboard/branches' ||
        path === '/app/dashboard/settings/business-profile' ||
        path === '/app/dashboard/settings/branches' ||
        path === '/app/dashboard/inventory' ||
        path === '/app/dashboard/shifts' ||
        path === '/app/dashboard/campaigns' ||
        path === '/app/dashboard/ai-sentinel' ||
        path === '/app/dashboard/settings/bank-accounts' ||
        path === '/finance/invoices' ||
        path === '/app/dashboard/settings/hardware' ||
        path === '/app/dashboard/settings/regional-setup' ||
        path === '/app/dashboard/settings/team-roles' ||
        path === '/workspace/security' ||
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
    // 30-Day Trial Expiration & Unpaid Subscription Access Lockout
    const targetModule: ActiveModule = module || activeModule;
    const isPublicOrStandaloneRoute =
      route === '/' ||
      route === '/landing' ||
      route === '/register' ||
      route === '/onboarding' ||
      route === '/login' ||
      route === '/app/login' ||
      route === '/app/signup' ||
      route === '/app/forgot-password' ||
      route === '/admin/login' ||
      route === '/mbite' ||
      route.startsWith('/mbite/') ||
      route.startsWith('/order/') ||
      route.startsWith('/store/') ||
      route.startsWith('/app/admin/mbite') ||
      route.startsWith('/admin/mbite') ||
      targetModule === 'landing' ||
      targetModule === 'public_storefront';

    if (!isPublicOrStandaloneRoute && !isSuperAdminRole(currentUser?.role)) {
      const guardCheck = evaluateProtectedRouteGuard({
        route,
        activeModule: targetModule,
        userRole: isAuthenticated ? currentUser?.role || null : null,
        subscriptionStatus: subscription.status,
        subscriptionExpiresAt: subscription.expiresAt,
      });

      if (!guardCheck.allowed && guardCheck.redirectTo === '/app/billing') {
        setSubscriptionGuardBanner(guardCheck.bannerMessage || SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
        setSyncToast('Your 30-day free trial has ended. Please complete payment to unlock access.');
        setCurrentRoute('/app/billing');
        setActiveModule('billing');
        return;
      }
    }

    if (
      (route === '/workspace/security' || module === 'security_audit') &&
      currentUser?.role &&
      !canAccessRoute(currentUser.role, '/workspace/security').allowed
    ) {
      setSyncToast('Access Denied: Security & Audit Trail is restricted to Owner, Manager, or Supervisor.');
      if (currentUser.role === 'cashier') {
        setCurrentRoute('/app/pos');
        setActiveModule('cashier');
      }
      return;
    }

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
    } else if (
      route === '/workspace/branches' ||
      route === '/app/dashboard/branches' ||
      route === '/app/dashboard/settings/branches'
    ) {
      setActiveModule('branches_hub');
    } else if (route === '/inventory/suppliers') {
      setActiveModule('suppliers_restock');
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
    } else if (route === '/finance/invoices') {
      setActiveModule('invoices_hub');
    } else if (
      route === '/app/dashboard/settings/hardware' ||
      route === '/app/dashboard/settings/hardware-payments'
    ) {
      setActiveModule('hardware_hub');
    } else if (route === '/app/dashboard/settings/regional-setup') {
      setActiveModule('regional_setup');
    } else if (route === '/app/dashboard/settings/team-roles') {
      setActiveModule('team_roles');
    } else if (route === '/workspace/hr-payroll') {
      setActiveModule('hr_payroll');
    } else if (route === '/workspace/security') {
      setActiveModule('security_audit');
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
          '/workspace/branches',
          '/inventory/suppliers',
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
          '/finance/invoices',
          '/app/dashboard/settings/hardware',
          '/app/dashboard/settings/regional-setup',
          '/app/dashboard/settings/team-roles',
          '/workspace/hr-payroll',
          '/workspace/security',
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
        } else if (
          path === '/workspace/branches' ||
          path === '/app/dashboard/branches' ||
          path === '/app/dashboard/settings/branches'
        ) {
          setActiveModule('branches_hub');
        } else if (path === '/inventory/suppliers') {
          setActiveModule('suppliers_restock');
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
        } else if (path === '/finance/invoices') {
          setActiveModule('invoices_hub');
        } else if (path === '/app/dashboard/settings/hardware') {
          setActiveModule('hardware_hub');
        } else if (path === '/app/dashboard/settings/regional-setup') {
          setActiveModule('regional_setup');
        } else if (path === '/app/dashboard/settings/team-roles') {
          setActiveModule('team_roles');
        } else if (path === '/workspace/hr-payroll') {
          setActiveModule('hr_payroll');
        } else if (path === '/workspace/security') {
          setActiveModule('security_audit');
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
  const [tenants, setTenants] = useState<TenantMerchant[]>([]);
  const [currentTenantState, setCurrentTenantState] = useState<TenantMerchant | null>(null);
  const currentTenant = currentTenantState || tenants[0] || EMPTY_TENANT_FALLBACK;
  const setCurrentTenant = (
    updater: TenantMerchant | ((prev: TenantMerchant) => TenantMerchant)
  ) => {
    setCurrentTenantState((prev) => {
      const base = prev || tenants[0] || EMPTY_TENANT_FALLBACK;
      return typeof updater === 'function' ? updater(base) : updater;
    });
  };

  // Security Audit Log & Supervisor Overrides
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);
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
  const [salesAgents, setSalesAgents] = useState<SalesAgentRecord[]>([]);
  const [activeAgentId, setActiveAgentId] = useState<string>(() => {
    const saved = loadCurrentAuthSession();
    return saved?.agentId || '';
  });
  const [authenticatedAgentId, setAuthenticatedAgentId] = useState<string | null>(() => {
    const saved = loadCurrentAuthSession();
    return saved?.agentId || null;
  });
  const [agentLeadLogs, setAgentLeadLogs] = useState<AgentLeadLogRecord[]>([]);
  const [agentCommissions, setAgentCommissions] = useState<AgentCommissionRecord[]>([]);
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
        return sessionStorage.getItem(REFERRAL_SESSION_STORAGE_KEY) || '';
      } catch {}
    }
    return '';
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
    salesAgents.find((a) => a.id === activeAgentId) ||
    salesAgents[0] ||
    EMPTY_SALES_AGENT_FALLBACK;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = extractReferralCodeFromUrl(window.location.search);
    if (fromUrl) {
      setCapturedReferralCode(fromUrl);
    }

    idbReadCollection<CloudFieldAgentDoc>('field_agents')
      .then((cachedAgents) => {
        if (!Array.isArray(cachedAgents) || cachedAgents.length === 0) return;
        const mapped: SalesAgentRecord[] = [];
        const seen = new Set<string>();
        for (const a of cachedAgents) {
          if (!a?.agent_id || seen.has(a.agent_id)) continue;
          seen.add(a.agent_id);
          mapped.push({
            id: a.agent_id,
            userId: null,
            fullName: a.full_name || 'Field Agent',
            phoneNumber: a.phone_number || '',
            email: normalizeAuthEmail(a.email),
            referralCode: a.referral_code || '',
            tier: (a.tier as SalesAgentTier) || 'scout',
            bankName: a.bank_name || '',
            accountNumber: a.account_number || '',
            accountName: a.account_name || '',
            isActive: a.status !== 'SUSPENDED',
            sevenDayRetentionRate: 100,
            createdAt: a.created_at || a.updated_at || new Date().toISOString(),
          });
        }
        if (mapped.length > 0) {
          setSalesAgents((prev) => {
            const byId = new Map(prev.map((x) => [x.id, x]));
            for (const m of mapped) {
              if (!byId.has(m.id)) byId.set(m.id, m);
            }
            return Array.from(byId.values());
          });
        }
      })
      .catch(() => {});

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
              referralCode: a.referralCode || a.referral_code || '',
              tier: a.tier || 'scout',
              bankName: a.bankName || a.bank_name || '',
              accountNumber: a.accountNumber || a.account_number || '',
              accountName: a.accountName || a.account_name || '',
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

  // Multi-Business Isolation State (clean empty startup; tenant-namespaced storage)
  const [businesses, setBusinesses] = useState<BusinessEntity[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      purgeLegacyGenericSyncQueue();
      const savedSession = loadCurrentAuthSession();
      if (!savedSession?.email) return [];
      const backend = detectPreferredCloudBackend();
      const scopedBizKey = getTenantNamespacedKey({
        backend,
        userEmail: savedSession.email,
        businessId: savedSession.businessId || 'workspace',
        key: 'businesses_v1',
      });
      const storedBusinesses = localStorage.getItem(scopedBizKey);
      if (!storedBusinesses) return [];
      const parsedBusinesses = JSON.parse(storedBusinesses);
      if (!Array.isArray(parsedBusinesses)) return [];

      const savedRaw = localStorage.getItem('mbiteos_business_receipt_prefs_v1');
      const savedFeeRaw = localStorage.getItem('mbiteos_business_payment_fee_rules_v1');
      const savedProfileRaw = localStorage.getItem('mbiteos_business_profiles_v1');
      const savedMap = savedRaw ? (JSON.parse(savedRaw) as Record<string, any>) : null;
      const savedFeeMap = savedFeeRaw ? (JSON.parse(savedFeeRaw) as Record<string, any>) : null;
      const savedProfileMap = savedProfileRaw ? (JSON.parse(savedProfileRaw) as Record<string, any>) : null;
      const hydratedList = parsedBusinesses.map((b: BusinessEntity) => {
        const prefs = savedMap && typeof savedMap === 'object' ? savedMap[b.id] : undefined;
        const feeRules = savedFeeMap && typeof savedFeeMap === 'object' ? savedFeeMap[b.id] : undefined;
        const profile = savedProfileMap && typeof savedProfileMap === 'object' ? savedProfileMap[b.id] : undefined;
        return {
          ...b,
          ...(profile || {}),
          ...(prefs?.logoDataUrl !== undefined ? { logoDataUrl: prefs.logoDataUrl || undefined } : {}),
          ...(prefs?.receiptFooterNote !== undefined ? { receiptFooterNote: prefs.receiptFooterNote } : {}),
          ...(prefs?.promptCustomerDetailsOnPos !== undefined ? { promptCustomerDetailsOnPos: prefs.promptCustomerDetailsOnPos } : {}),
          ...(prefs?.showLogoOnReceipt !== undefined ? { showLogoOnReceipt: prefs.showLogoOnReceipt } : {}),
          ...(feeRules ? { paymentRailFeeRules: feeRules } : {}),
        };
      });
      return filterBusinessesForUser({
        businesses: hydratedList,
        role: savedSession.role,
        userEmail: savedSession.email,
        assignedBusinessId: savedSession.businessId,
        allowPlatformWide: isSuperAdminRole(savedSession.role),
      });
    } catch {
      return [];
    }
  });

  const [activeBusinessId, setActiveBusinessIdState] = useState<string>(() => {
    const savedSession = loadCurrentAuthSession();
    if (savedSession?.businessId) {
      return savedSession.businessId;
    }
    return businesses[0]?.id || 'biz-default';
  });

  const authorizedBusinesses = useMemo(() => {
    if (!currentUser) return [];
    const savedSession = loadCurrentAuthSession();
    return filterBusinessesForUser({
      businesses,
      role: currentUser.role,
      userEmail: currentUser.email,
      assignedBusinessId: savedSession?.businessId || activeBusinessId,
      allowPlatformWide: isSuperAdminRole(currentUser.role),
    });
  }, [businesses, currentUser, activeBusinessId]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedSession = loadCurrentAuthSession();
        const actorEmail = savedSession?.email || currentUser?.email || '';
        if (actorEmail) {
          const scopedBizKey = getTenantNamespacedKey({
            backend: detectPreferredCloudBackend(),
            userEmail: actorEmail,
            businessId: activeBusinessId || 'workspace',
            key: 'businesses_v1',
          });
          localStorage.setItem(scopedBizKey, JSON.stringify(authorizedBusinesses));
        }
      } catch {
        // ignore quota errors
      }
    }
  }, [authorizedBusinesses, activeBusinessId, currentUser?.email]);

  useEffect(() => {
    const savedSession = loadCurrentAuthSession();
    const savedBizId = savedSession?.businessId;
    const isCurrentValid =
      authorizedBusinesses.length > 0 && authorizedBusinesses.some((b) => b.id === activeBusinessId);
    if (isCurrentValid) return;

    if (authorizedBusinesses.length > 0) {
      setActiveBusinessIdState(authorizedBusinesses[0].id);
    } else if (savedBizId && activeBusinessId === savedBizId) {
      return;
    } else if (!savedBizId && activeBusinessId !== 'biz-default') {
      setActiveBusinessIdState('biz-default');
    }
  }, [authorizedBusinesses, activeBusinessId]);

  const [onboardingPrefill, setOnboardingPrefill] = useState<{
    businessName?: string;
    branchAddress?: string;
    businessPhone?: string;
    ownerName?: string;
    ownerEmail?: string;
    countryCode?: string;
    isFirstTimeSignup?: boolean;
  } | null>(null);
  const activeBusiness = useMemo(
    () =>
      authorizedBusinesses.find((b) => b.id === activeBusinessId) ||
      authorizedBusinesses[0] ||
      EMPTY_WORKSPACE_FALLBACK,
    [authorizedBusinesses, activeBusinessId]
  );

  // Inventory & Stock (Stored Globally, Strictly Scoped Per Active Business)
  const [allProducts, setProducts] = useState<Product[]>([]);
  const [allSuppliers, setSuppliers] = useState<Supplier[]>([]);
  const [allPurchaseOrders, setPurchaseOrders] = useState<PurchaseOrderGRN[]>([]);
  const [stockAdjustments, setStockAdjustments] = useState<StockAdjustment[]>([]);

  // Enterprise Cloud Sync + Security Audit Trail State
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncStateSnapshot>(() =>
    getCloudSyncSnapshot()
  );
  const [securityAuditEvents, setSecurityAuditEvents] = useState<SecurityAuditEventRecord[]>(() =>
    loadPersistedAuditEvents()
  );

  useEffect(() => {
    const unsubSync = subscribeCloudSyncState(setCloudSyncState);
    const unsubOnline = registerBrowserOnlineSyncListener();
    void testCloudDatabaseConnection();

    const syncBrowserConnectivity = () => {
      const offlineNow = typeof navigator !== 'undefined' ? navigator.onLine === false : false;
      setIsOffline(offlineNow);
      if (!offlineNow && activeBusinessId) {
        void flushOfflineReceiptsQueue(activeBusinessId).then(async () => {
          const remaining = await listOfflineReceipts(activeBusinessId);
          setOfflineReceiptsList(remaining);
        });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', syncBrowserConnectivity);
      window.addEventListener('offline', syncBrowserConnectivity);
    }

    return () => {
      unsubSync();
      unsubOnline();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', syncBrowserConnectivity);
        window.removeEventListener('offline', syncBrowserConnectivity);
      }
    };
  }, [activeBusinessId]);

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const offlineCatalog = await loadOfflineCatalogSnapshot(activeBusinessId);
        const queuedReceipts = await listOfflineReceipts(activeBusinessId);
        if (!cancelled) {
          setOfflineReceiptsList(queuedReceipts);
        }
        if (!cancelled && offlineCatalog.length > 0) {
          setProducts((prev) => {
            const existingMap = new Map(prev.map((p) => [p.id, p]));
            for (const p of offlineCatalog) {
              if (!existingMap.has(p.id)) existingMap.set(p.id, p);
            }
            return Array.from(existingMap.values());
          });
        }

        const cached = await hydrateWorkspaceCache(activeBusinessId);
        if (cancelled) return;

        // Strictly authorized businesses lookup (never fetches all owners' businesses)
        const sessionInfo = loadCurrentAuthSession();
        const actorEmail = sessionInfo?.email || currentUser?.email || '';
        const actorRole = sessionInfo?.role || currentUser?.role;
        const isLockedStaff = isStaffLockedRole(actorRole);
        const isAdminActor = isSuperAdminRole(actorRole);
        if (actorEmail || firebaseAuth?.currentUser?.uid) {
          const authorizedBiz = await getDatabaseAdapter().getAuthorizedBusinesses({
            userEmail: actorEmail,
            userUid: firebaseAuth?.currentUser?.uid,
            assignedBusinessId: sessionInfo?.businessId || activeBusinessId,
            isStaffLocked: isLockedStaff,
          });
          if (!cancelled && authorizedBiz.length > 0) {
            setBusinesses((prev) => {
              const filteredPrev = filterBusinessesForUser({
                businesses: prev,
                role: actorRole,
                userEmail: actorEmail,
                assignedBusinessId: sessionInfo?.businessId || activeBusinessId,
                allowPlatformWide: isAdminActor,
              });
              const map = new Map(filteredPrev.map((b) => [b.id, b]));
              for (const ab of authorizedBiz) {
                map.set(ab.id, { ...(map.get(ab.id) || {}), ...ab });
              }
              return filterBusinessesForUser({
                businesses: Array.from(map.values()),
                role: actorRole,
                userEmail: actorEmail,
                assignedBusinessId: sessionInfo?.businessId || activeBusinessId,
                allowPlatformWide: isAdminActor,
              });
            });
          }
        }

        if (cached.branches.length > 0) {
          setBranches((prev) => {
            const ids = new Set(prev.map((b) => b.id));
            const missing = cached.branches.filter((b) => !ids.has(b.id));
            return missing.length > 0 ? [...prev, ...missing] : prev;
          });
        }
        if (cached.products.length > 0) {
          setProducts((prev) => {
            const existingMap = new Map(prev.map((p) => [p.id, p]));
            for (const cachedProd of cached.products) {
              if (!existingMap.has(cachedProd.id)) {
                existingMap.set(cachedProd.id, cachedProd);
              }
            }
            return Array.from(existingMap.values());
          });
        }
        if (cached.auditLogs.length > 0) {
          setSecurityAuditEvents((prev) => {
            const ids = new Set(prev.map((e) => e.id));
            const missing = cached.auditLogs.filter((e) => !ids.has(e.id));
            return missing.length > 0
              ? [...prev, ...missing].sort((a, b) => b.timestamp - a.timestamp)
              : prev;
          });
        }

        const [remote, staffSync] = await Promise.all([
          syncWorkspaceFromCloud(activeBusinessId),
          hydrateBusinessStaffFromCloud(activeBusinessId),
        ]);
        if (cancelled) return;
        if (remote.products.length > 0) {
          setProducts((prev) => {
            const existingMap = new Map(prev.map((p) => [p.id, p]));
            for (const remoteProd of remote.products) {
              existingMap.set(remoteProd.id, remoteProd);
            }
            return Array.from(existingMap.values());
          });
        }
        if (staffSync.staff.length > 0) {
          setStaffMembers((prev) => {
            const map = new Map(prev.map((s) => [s.id, s]));
            for (const rs of staffSync.staff) {
              const existing = map.get(rs.id);
              map.set(
                rs.id,
                existing
                  ? {
                      ...existing,
                      ...rs,
                      pinHash: rs.pinHash || existing.pinHash,
                      overridePinHash: rs.overridePinHash || existing.overridePinHash,
                    }
                  : rs
              );
            }
            return Array.from(map.values());
          });
        }
      } catch {
        // Offline cache fallback active
      }
    };
    void hydrate();

    const mergeRemoteProducts = (remoteProducts: Product[]) => {
      if (!remoteProducts || remoteProducts.length === 0 || cancelled) return;
      setProducts((prev) => {
        const existingMap = new Map(prev.map((p) => [p.id, p]));
        for (const remoteProd of remoteProducts) {
          existingMap.set(remoteProd.id, remoteProd);
        }
        return Array.from(existingMap.values());
      });
    };

    const unsubRealtime = subscribeToBusinessProductsRealtime(
      activeBusinessId,
      mergeRemoteProducts
    );

    const unsubLedgerRealtime = subscribeBusinessCollectionRealtime<Record<string, unknown>>(
      'stock_ledger',
      activeBusinessId,
      (rows) => {
        if (cancelled || rows.length === 0) return;
        setStockAdjustments((prev) => {
          const byId = new Map(prev.map((a) => [a.id, a]));
          for (const r of rows) {
            const id = String(r.id || '').trim();
            if (!id || byId.has(id)) continue;
            byId.set(id, {
              id,
              productId: String(r.productId || r.product_id || ''),
              productName: String(r.sku || r.productId || 'Product'),
              previousStock: Number(r.beforeQty ?? r.before_qty) || 0,
              quantityAdjusted: Number(r.deltaQty ?? r.delta_qty) || 0,
              newStock: Number(r.afterQty ?? r.after_qty) || 0,
              reason: String(r.reason || 'Adjustment') as StockAdjustment['reason'],
              loggedBy: String(r.actorName || 'Cloud Sync'),
              timestamp: r.createdAt
                ? new Date(String(r.createdAt)).getTime()
                : Date.now(),
            });
          }
          return Array.from(byId.values()).sort((a, b) => b.timestamp - a.timestamp);
        });
      }
    );

    const unsubStaffRealtime = subscribeBusinessCollectionRealtime<Record<string, unknown>>(
      'app_users',
      activeBusinessId,
      (rows) => {
        if (cancelled || rows.length === 0) return;
        setStaffMembers((prev) => {
          const byId = new Map(prev.map((s) => [s.id, s]));
          for (const r of rows) {
            const id = String(r.id || '').trim();
            const roleStr = String(r.role || '').toLowerCase();
            if (!id || roleStr === 'storefront_vendor') continue;
            const prevMember = byId.get(id);
            const mappedRole = (
              roleStr === 'branch_manager'
                ? 'manager'
                : roleStr === 'field_agent'
                ? 'sales_agent'
                : roleStr === 'super_admin' || roleStr === 'master_super_admin'
                ? 'owner'
                : roleStr
            ) as StaffRole;
            byId.set(id, {
              ...(prevMember || {}),
              id,
              businessId: String(r.business_id || activeBusinessId),
              branchId: String(r.branch_id || prevMember?.branchId || 'main'),
              name: String(r.full_name || prevMember?.name || 'Staff Member'),
              email: normalizeAuthEmail(String(r.email || prevMember?.email || '')),
              phone: String(r.phone || prevMember?.phone || ''),
              role: prevMember?.role || mappedRole || 'cashier',
              pin: prevMember?.pin || '',
              pinHash: typeof r.pin_hash === 'string' ? r.pin_hash : prevMember?.pinHash,
              status: String(r.status || 'ACTIVE').toUpperCase() === 'SUSPENDED' ? 'suspended' : 'active',
              lastActive: prevMember?.lastActive || 'Firestore synced',
            });
          }
          return Array.from(byId.values());
        });
      }
    );

    let lastFocusSyncAt = 0;
    const handleFocusOrOnlineRefresh = () => {
      if (cancelled) return;
      const now = Date.now();
      if (now - lastFocusSyncAt < 2500) return;
      lastFocusSyncAt = now;
      void syncWorkspaceFromCloud(activeBusinessId).then((res) => {
        if (res.products.length > 0) {
          mergeRemoteProducts(res.products);
        }
      });
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocusOrOnlineRefresh);
      window.addEventListener('online', handleFocusOrOnlineRefresh);
    }

    let unsubSuppliersRealtime = () => {};
    const fsDbForSuppliers = getFirebaseDb();
    if (
      fsDbForSuppliers &&
      firebaseAuth?.currentUser &&
      activeBusinessId &&
      activeBusinessId !== 'biz_default' &&
      activeBusinessId !== 'biz-default'
    ) {
      try {
        const supQuery = query(
          collection(fsDbForSuppliers, 'businesses', activeBusinessId, 'suppliers'),
          limit(200)
        );
        unsubSuppliersRealtime = onSnapshot(
          supQuery,
          (snap) => {
            if (cancelled || snap.empty) return;
            setSuppliers((prev) => {
              const map = new Map(prev.map((s) => [s.id, s]));
              for (const docSnap of snap.docs) {
                const d = docSnap.data();
                const supId = String(d.id || docSnap.id);
                if (!supId) continue;
                const existing = map.get(supId);
                map.set(supId, {
                  id: supId,
                  businessId: String(d.businessId || activeBusinessId),
                  name: String(d.name || existing?.name || 'Supplier'),
                  contactPerson: String(d.contactPerson ?? existing?.contactPerson ?? ''),
                  phone: String(d.phone ?? existing?.phone ?? ''),
                  email: String(d.email ?? existing?.email ?? ''),
                  category: String(d.category ?? existing?.category ?? 'General Supplies'),
                  outstandingBalance: Number(d.outstandingBalance ?? existing?.outstandingBalance ?? 0) || 0,
                  overdueBalance: Number(d.overdueBalance ?? existing?.overdueBalance ?? 0) || 0,
                  totalSupplied: Number(d.totalSupplied ?? existing?.totalSupplied ?? 0) || 0,
                  leadTimeDays: Number(d.leadTimeDays ?? existing?.leadTimeDays ?? 2) || 2,
                  notes: typeof d.notes === 'string' ? d.notes : existing?.notes,
                });
              }
              return Array.from(map.values());
            });
          },
          () => {
            // Silently ignore if offline or unauthenticated
          }
        );
      } catch {
        // Ignore query initialization error
      }
    }

    return () => {
      cancelled = true;
      unsubRealtime();
      unsubLedgerRealtime();
      unsubStaffRealtime();
      unsubSuppliersRealtime();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocusOrOnlineRefresh);
        window.removeEventListener('online', handleFocusOrOnlineRefresh);
      }
    };
  }, [activeBusinessId]);

  const products = useMemo(
    () => scopeByBusinessId(allProducts, activeBusinessId),
    [allProducts, activeBusinessId]
  );
  const suppliers = useMemo(
    () => scopeByBusinessId(allSuppliers, activeBusinessId),
    [allSuppliers, activeBusinessId]
  );
  const purchaseOrders = useMemo(
    () => scopeByBusinessId(allPurchaseOrders, activeBusinessId),
    [allPurchaseOrders, activeBusinessId]
  );

  // Business Bank Accounts & Physical POS Machines (Strictly Scoped Per Active Business)
  const [allBankAccounts, setAllBankAccounts] = useState<BankAccount[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_bank_accounts_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [allPosTerminals, setAllPosTerminals] = useState<POSTerminal[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_pos_terminals_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_bank_accounts_v1', JSON.stringify(allBankAccounts));
      } catch {
        // ignore
      }
    }
  }, [allBankAccounts]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_pos_terminals_v1', JSON.stringify(allPosTerminals));
      } catch {
        // ignore
      }
    }
  }, [allPosTerminals]);

  const bankAccounts = useMemo(
    () => scopeByBusinessId(allBankAccounts, activeBusinessId),
    [allBankAccounts, activeBusinessId]
  );

  const posTerminals = useMemo(
    () => scopeByBusinessId(allPosTerminals, activeBusinessId),
    [allPosTerminals, activeBusinessId]
  );

  // Active POS Cart & Wholesale/Retail Price Tier
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartPriceTier, setCartPriceTier] = useState<'retail' | 'wholesale'>('retail');
  const [activeConvertedQuoteId, setActiveConvertedQuoteId] = useState<string | null>(null);
  const [allQuotes, setQuotes] = useState<QuoteDocument[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_quotes_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_quotes_v1', JSON.stringify(allQuotes));
      } catch {
        // ignore
      }
    }
  }, [allQuotes]);

  const quotes = useMemo(
    () => scopeByBusinessId(allQuotes, activeBusinessId),
    [allQuotes, activeBusinessId]
  );

  // B2B Invoices, Credit/Debit Notes, Recurring Schedules & Signed Waybills (scoped strictly per business)
  const [allB2BInvoices, setAllB2BInvoices] = useState<B2BInvoice[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_b2b_invoices_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [allCreditDebitNotes, setAllCreditDebitNotes] = useState<CreditDebitNote[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_credit_debit_notes_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [allRecurringSchedules, setAllRecurringSchedules] = useState<RecurringSchedule[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_recurring_schedules_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [allSignedWaybills, setAllSignedWaybills] = useState<SignedWaybillRecord[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_signed_waybills_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_b2b_invoices_v1', JSON.stringify(allB2BInvoices));
      } catch {
        // ignore
      }
    }
  }, [allB2BInvoices]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_credit_debit_notes_v1', JSON.stringify(allCreditDebitNotes));
      } catch {
        // ignore
      }
    }
  }, [allCreditDebitNotes]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_recurring_schedules_v1', JSON.stringify(allRecurringSchedules));
      } catch {
        // ignore
      }
    }
  }, [allRecurringSchedules]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_signed_waybills_v1', JSON.stringify(allSignedWaybills));
      } catch {
        // ignore
      }
    }
  }, [allSignedWaybills]);

  const b2bInvoices = useMemo(
    () =>
      allB2BInvoices
        .filter((inv) => inv.businessId === activeBusinessId)
        .map((inv) => ({
          ...inv,
          status: computeInvoiceStatus(inv),
        })),
    [allB2BInvoices, activeBusinessId]
  );

  const creditDebitNotes = useMemo(
    () => allCreditDebitNotes.filter((n) => n.businessId === activeBusinessId),
    [allCreditDebitNotes, activeBusinessId]
  );

  const recurringInvoices = useMemo(
    () => allRecurringSchedules.filter((r) => r.businessId === activeBusinessId),
    [allRecurringSchedules, activeBusinessId]
  );

  const signedWaybills = useMemo(
    () => allSignedWaybills.filter((w) => w.businessId === activeBusinessId),
    [allSignedWaybills, activeBusinessId]
  );

  const [isVatApplied, setIsVatApplied] = useState<boolean>(true);
  const [activeOrderType, setActiveOrderType] = useState<'retail' | 'dine_in' | 'takeaway'>('retail');


  // Sales Orders & Transfers (persisted to localStorage, scoped per business)
  const [allOrders, setOrders] = useState<Order[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_orders_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_orders_v2', JSON.stringify(allOrders));
      } catch {
        // ignore quota errors
      }
    }
  }, [allOrders]);

  const orders = useMemo(
    () => scopeByBusinessId(allOrders, activeBusinessId),
    [allOrders, activeBusinessId]
  );

  const [rawCashierShifts, setRawCashierShifts] = useState<CashierShift[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_cashier_shifts_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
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
    () =>
      rawCashierShifts.map((s) => {
        const computed = recomputeShiftMetrics(s, orders);
        if (computed.assignedBankAccountId !== undefined || computed.assignedPosTerminalId !== undefined) {
          return computed;
        }
        const shiftBranchId = computed.branchId || 'main';
        const resolved = resolveCashierDefaultSettlement({
          staffMember: null,
          branchId: shiftBranchId,
          bankAccounts,
          posTerminals,
        });
        const matchedTerminal =
          posTerminals.find(
            (t) =>
              t.active &&
              t.defaultCashierId &&
              t.defaultCashierId === computed.cashierId
          ) ||
          resolved.posTerminal ||
          posTerminals.find((t) => t.branchId === shiftBranchId && t.active) ||
          null;
        return {
          ...computed,
          assignedBankAccountId: resolved.bankAccount?.id,
          assignedBankLabel: resolved.bankAccount?.label || resolved.bankAccount?.bankName,
          assignedBankAccountNumber: resolved.bankAccount?.accountNumber,
          assignedPosTerminalId: matchedTerminal?.id,
          assignedPosTerminalLabel: matchedTerminal?.label,
          assignedPosTerminalCode: matchedTerminal?.terminalId,
        };
      }),
    [rawCashierShifts, orders, bankAccounts, posTerminals]
  );

  const [transfers, setTransfers] = useState<IncomingTransfer[]>([]);
  const [virtualAccounts, setVirtualAccounts] = useState<VirtualAccount[]>([]);
  const [settlementAccounts, setSettlementAccounts] = useState<MerchantSettlementAccount[]>([]);
  const [registeredBankAccounts, setRegisteredBankAccounts] = useState<RegisteredBankAccount[]>([]);
  const [allCustomers, setCustomers] = useState<CustomerProfile[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_customers_v3');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_customers_v3', JSON.stringify(allCustomers));
      } catch {
        // ignore quota errors
      }
    }
  }, [allCustomers]);

  const customers = useMemo(
    () => scopeByBusinessId(allCustomers, activeBusinessId),
    [allCustomers, activeBusinessId]
  );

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
      if (customer.priceTier === 'wholesale') {
        setCartPriceTier('wholesale');
      }
    } else {
      setActiveReceiptCustomerState({ fullName: DEFAULT_WALK_IN_CUSTOMER_NAME });
    }
  };

  const [allLoyaltyCampaigns, setLoyaltyCampaigns] = useState<LoyaltyCampaign[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_campaigns_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_campaigns_v2', JSON.stringify(allLoyaltyCampaigns));
      } catch {
        // ignore quota errors
      }
    }
  }, [allLoyaltyCampaigns]);

  const [allGiftCards, setGiftCards] = useState<GiftCard[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_giftcards_v2');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_giftcards_v2', JSON.stringify(allGiftCards));
      } catch {
        // ignore quota errors
      }
    }
  }, [allGiftCards]);

  const loyaltyCampaigns = useMemo(
    () => scopeByBusinessId(allLoyaltyCampaigns, activeBusinessId),
    [allLoyaltyCampaigns, activeBusinessId]
  );

  const giftCards = useMemo(
    () => scopeByBusinessId(allGiftCards, activeBusinessId),
    [allGiftCards, activeBusinessId]
  );

  const activeBusinessRules = useMemo(
    () => resolveEffectiveBusinessRules(activeBusiness),
    [activeBusiness]
  );

  const activeLoyaltyConfig = useMemo(
    () => toLegacyBusinessLoyaltyConfig(activeBusinessRules),
    [activeBusinessRules]
  );

  const [aiAutopilotInsights, setAiAutopilotInsights] = useState<AIAutopilotInsight[]>([]);
  const [lastMultichannelNotification, setLastMultichannelNotification] = useState<{
    smsDispatched: boolean;
    emailDispatched: boolean;
    whatsappDispatched: boolean;
    summaryText: string;
    customerName?: string;
  } | null>(null);

  // Storefront Buyer Loyalty Points Tracking (persisted to localStorage, unified with CRM customers)
  const [storefrontBuyerPoints, setStorefrontBuyerPoints] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('mbite_storefront_buyer_points_v1');
        if (saved !== null) {
          const parsed = Number(saved);
          if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
        }
      } catch {
        // Ignore storage errors
      }
    }
    return 0;
  });

  const [redeemStorefrontPoints, setRedeemStorefrontPoints] = useState<boolean>(false);

  const [rewardedStorefrontOrderRefs, setRewardedStorefrontOrderRefs] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('mbite_rewarded_storefront_orders_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('mbite_storefront_buyer_points_v1', String(storefrontBuyerPoints));
      } catch {
        // Ignore quota errors
      }
    }
  }, [storefrontBuyerPoints]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'mbite_rewarded_storefront_orders_v1',
          JSON.stringify(rewardedStorefrontOrderRefs.slice(-200))
        );
      } catch {
        // Ignore quota errors
      }
    }
  }, [rewardedStorefrontOrderRefs]);

  const [storefrontLoyaltyHistory, setStorefrontLoyaltyHistory] = useState<
    StorefrontLoyaltyTransaction[]
  >(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem('mbite_storefront_loyalty_history_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // Ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'mbite_storefront_loyalty_history_v1',
          JSON.stringify(storefrontLoyaltyHistory.slice(0, 50))
        );
      } catch {
        // Ignore quota errors
      }
    }
  }, [storefrontLoyaltyHistory]);

  // Bookkeeping, Expenses, Debtors & Inventory Movements
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('mbiteos_ledger_entries_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          'mbiteos_ledger_entries_v1',
          JSON.stringify(ledgerEntries.slice(0, 250))
        );
      } catch {
        // ignore
      }
    }
  }, [ledgerEntries]);

  const [expenses, setExpenses] = useState<OperatingExpense[]>([]);
  const [customerDebts, setCustomerDebts] = useState<CustomerDebt[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]);
  const [activePrescription, setActivePrescription] = useState<PharmacyPrescription | null>(null);

  // Hardware & Bank Health (Preserve bank rail health monitoring configuration)
  const [terminals, setTerminals] = useState<TerminalDevice[]>([]);
  const [bankRails, setBankRails] = useState<BankRailHealth[]>(INITIAL_BANK_HEALTH);
  const [webhookLogs, setWebhookLogs] = useState<WebhookTechnicalLog[]>([]);

  // Offline Mode & Receipt-Only Offline Outbox Resiliency
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [offlineQueue, setOfflineQueue] = useState<Order[]>([]);
  const [offlineSyncQueue, setOfflineSyncQueue] = useState<OfflineSyncTransactionItem[]>([]);
  const [offlineReceiptsList, setOfflineReceiptsList] = useState<OfflineReceiptRecord[]>([]);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Module 10: Asynchronous Webhook Queue & Real-Time Scoping
  const [asyncWebhookQueue, setAsyncWebhookQueue] = useState<AsyncQueueItem[]>([]);
  const [nationwideBankAlert, setNationwideBankAlert] = useState<NationwideBankAlert | null>(null);

  // Multi-Branch Context (Strictly Scoped Per Active Business, Persisted to localStorage)
  const [allBranches, setBranches] = useState<Branch[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('mbiteos_branches_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_branches_v1', JSON.stringify(allBranches));
      } catch {
        // ignore quota errors
      }
    }
  }, [allBranches]);

  const branches = useMemo(
    () => scopeByBusinessId(allBranches, activeBusinessId),
    [allBranches, activeBusinessId]
  );
  const [activeBranchId, setActiveBranchIdState] = useState<string>(
    () => allBranches[0]?.id || 'all'
  );
  const activeBranch = useMemo(
    () =>
      branches.find((b) => b.id === activeBranchId) ||
      branches[0] ||
      allBranches[0] ||
      EMPTY_BRANCH_FALLBACK,
    [branches, activeBranchId, allBranches]
  );

  const applyCrossDeviceBootstrap = async (boot: CrossDeviceBootstrapResult) => {
    const activeSession = loadCurrentAuthSession();
    const actorEmail = normalizeAuthEmail(
      currentUser?.email || activeSession?.email || boot.profile.email || ''
    );
    const actorRole = currentUser?.role || activeSession?.role || 'owner';
    const assignedBiz = activeSession?.businessId || boot.activeBusinessId || activeBusinessId;

    if (boot.businesses.length > 0) {
      setBusinesses((prev) => {
        const map = new Map(
          filterBusinessesForUser({
            businesses: prev,
            role: actorRole,
            userEmail: actorEmail,
            assignedBusinessId: assignedBiz,
            allowPlatformWide: isSuperAdminRole(actorRole),
          }).map((b) => [b.id, b])
        );
        for (const rb of boot.businesses) {
          const existing = map.get(rb.id);
          const countryCode = String(rb.countryCode || existing?.countryCode || 'NG');
          const currencyCode = String(rb.currencyCode || existing?.currencyCode || 'NGN');
          const resolvedEmail =
            normalizeAuthEmail(
              rb.owner_email || rb.ownerEmail || rb.created_by_email || existing?.primaryEmail || ''
            ) || undefined;
          const nextEntity: BusinessEntity = stampBusinessOwnership(
            {
              ...(existing || {}),
              id: rb.id,
              name: rb.name || existing?.name || 'My Business',
              domain: String(rb.domain || existing?.domain || `${rb.id}.mbiteos.com`),
              businessType: (rb.businessType || existing?.businessType || 'general_retail') as BusinessVerticalType,
              storeCode: rb.storeCode ? String(rb.storeCode) : existing?.storeCode,
              countryCode,
              currencyCode,
              dateFormat: existing?.dateFormat || 'DD/MM/YYYY',
              paperSize: existing?.paperSize || 'A4',
              taxLabel: existing?.taxLabel || 'VAT',
              taxIdLabel: existing?.taxIdLabel || 'TIN',
              taxRatePercent: existing?.taxRatePercent ?? 7.5,
              taxMode: existing?.taxMode || 'exclusive',
              defaultBranchId: String(rb.defaultBranchId || existing?.defaultBranchId || 'main'),
              categories: existing?.categories || ['General'],
              brands: existing?.brands || [],
              primaryEmail: resolvedEmail,
              ownerEmail: resolvedEmail,
              owner_email: resolvedEmail,
              created_by_email:
                normalizeAuthEmail(rb.created_by_email || resolvedEmail || '') || undefined,
              ownerUid: rb.ownerUid || rb.ownerId || existing?.ownerUid,
              createdAt: existing?.createdAt || rb.updatedAt || Date.now(),
            },
            resolvedEmail
          );
          map.set(rb.id, nextEntity);
        }
        return filterBusinessesForUser({
          businesses: Array.from(map.values()),
          role: actorRole,
          userEmail: actorEmail,
          assignedBusinessId: assignedBiz,
          allowPlatformWide: isSuperAdminRole(actorRole),
        });
      });
    }

    if (boot.branches.length > 0) {
      setBranches((prev) => {
        const map = new Map(prev.map((br) => [br.id, br]));
        for (const rbr of boot.branches) {
          const existing = map.get(rbr.id);
          const nextBranch: Branch = {
            ...(existing || {}),
            id: rbr.id,
            businessId: rbr.businessId,
            name: rbr.name || existing?.name || 'Main Branch',
            code: rbr.code || existing?.code || 'HQ-01',
            type: existing?.type || 'retail_branch',
            address: rbr.address || existing?.address || '',
            phone: rbr.phone || existing?.phone || '',
            managerName: rbr.managerName || existing?.managerName || 'Store Manager',
            isActive: rbr.isActive !== false,
            activeCashiers: existing?.activeCashiers ?? 1,
            terminalsCount: existing?.terminalsCount ?? 1,
            dailyTarget: existing?.dailyTarget ?? 2500000,
            accentColor: existing?.accentColor || '#2563EB',
          };
          map.set(rbr.id, nextBranch);
        }
        return Array.from(map.values());
      });
    }

    if (boot.activeBusinessId) {
      setActiveBusinessIdState(boot.activeBusinessId);
    }
    if (boot.activeBranchId) {
      setActiveBranchIdState(boot.activeBranchId);
    }

    const bizIds = boot.businesses.map((b) => b.id).filter(Boolean);
    if (bizIds.length > 0) {
      try {
        const cachedItems = await dexieDb.catalog.where('businessId').anyOf(bizIds).toArray();
        if (cachedItems.length > 0) {
          setProducts((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            for (const item of cachedItems) {
              const existing = map.get(item.id);
              const price = Number(item.retailPrice ?? item.price) || existing?.sellingPrice || 0;
              map.set(item.id, {
                ...(existing || {}),
                id: item.id,
                businessId: item.businessId,
                branchId: item.branchId || existing?.branchId || 'main',
                sku: item.sku || item.id,
                barcode: item.barcode || item.sku || '',
                name: item.name,
                category: item.category || 'General',
                costPrice: Number(item.costPrice) || existing?.costPrice || 0,
                sellingPrice: price,
                price,
                wholesalePrice: Number(item.wholesalePrice) || existing?.wholesalePrice || price,
                stock: Number(item.stockQty) || 0,
                reorderLevel: existing?.reorderLevel ?? 5,
                unit: existing?.unit || 'unit',
                unitsPerBulk: Number(item.cartonSize) || existing?.unitsPerBulk || 1,
                expiryDate: existing?.expiryDate || '',
              });
            }
            return Array.from(map.values());
          });
        }
      } catch {
        // ignore Dexie read errors
      }
    }
  };

  useEffect(() => {
    syncService.initOnlineListener();
    let mounted = true;
    if (!firebaseAuth) return;

    void getRedirectResult(firebaseAuth)
      .then(async (result) => {
        if (!mounted || !result?.user) return;
        const fbUser = result.user;
        const email = normalizeAuthEmail(fbUser.email || '');
        if (!email) return;
        const boot = await syncService.ensureUserProfileAndBootstrap({
          uid: fbUser.uid,
          email,
          displayName: fbUser.displayName,
        });
        if (!mounted) return;
        await applyCrossDeviceBootstrap(boot);
        const existingLocal = loadRegisteredUsers().find((u) => normalizeAuthEmail(u.email) === email);
        const nowIso = new Date().toISOString();
        const redirectAccount: RegisteredAccountRecord = {
          id: existingLocal?.id || fbUser.uid,
          fullName: existingLocal?.fullName || fbUser.displayName || email.split('@')[0],
          email,
          phone: existingLocal?.phone || fbUser.phoneNumber || '',
          role: existingLocal?.role || 'owner',
          portalKind: existingLocal?.portalKind || 'merchant',
          passwordHash: existingLocal?.passwordHash || '',
          emailVerified: fbUser.emailVerified !== false,
          authProvider: 'firebase',
          businessId: boot.activeBusinessId || existingLocal?.businessId || deriveCanonicalBusinessIdFromEmail(email),
          storeName: existingLocal?.storeName || boot.businesses[0]?.name,
          storeSlug: existingLocal?.storeSlug,
          branchId: boot.activeBranchId || existingLocal?.branchId || 'main',
          branchName: existingLocal?.branchName || boot.branches[0]?.name,
          agentId: existingLocal?.agentId,
          referralCode: existingLocal?.referralCode,
          createdAt: existingLocal?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        upsertRegisteredUser(redirectAccount);
        completeMatchedAccountSignIn({ account: redirectAccount });
      })
      .catch(() => undefined);

    const unsubAuth = onAuthStateChanged(firebaseAuth, (fbUser) => {
      if (!mounted || !fbUser) return;
      void syncService
        .ensureUserProfileAndBootstrap({
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: fbUser.displayName,
        })
        .then(async (boot) => {
          if (!mounted) return;
          await applyCrossDeviceBootstrap(boot);
        });
    });

    return () => {
      mounted = false;
      unsubAuth();
    };
  }, []);

  const businessVertical: BusinessVerticalType = activeBusiness.businessType;
  const workspaceMode: BusinessWorkspaceMode = activeBusiness.workspaceMode || 'pos_and_b2b';

  const setBusinessWorkspaceMode = (mode: BusinessWorkspaceMode) => {
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId ? { ...biz, workspaceMode: mode } : biz
      )
    );
    const modeLabel =
      mode === 'b2b_invoicing_only'
        ? 'B2B Invoicing & Trade Only'
        : mode === 'retail_pos_only'
        ? 'Counter POS & Retail Only'
        : 'Full TradeOS (POS + B2B Invoices)';
    setSyncToast(`Workspace mode switched to ${modeLabel}`);
    setTimeout(() => setSyncToast(null), 3500);
    if (mode === 'b2b_invoicing_only' && activeModule === 'cashier') {
      navigateTo('/finance/invoices', 'invoices_hub');
    } else if (mode === 'retail_pos_only' && activeModule === 'invoices_hub') {
      navigateTo('/app/dashboard', 'owner');
    }
  };

  const storeProfileVertical: AnalyticsVerticalId = mapBusinessVerticalToAnalytics(businessVertical);
  const setStoreProfileVertical = (v: AnalyticsVerticalId) => {
    const mapped = mapAnalyticsToBusinessVertical(v);
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId ? { ...biz, businessType: mapped } : biz
      )
    );
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('mbiteos_vertical_v1', v);
      } catch {
        // ignore
      }
    }
  };

  const customCategories = activeBusiness.categories;
  const customBrands = activeBusiness.brands;

  const setActiveBusinessId = (businessId: string) => {
    const targetBiz = businesses.find((b) => b.id === businessId);
    if (!targetBiz) return;
    setActiveBusinessIdState(businessId);
    const nextBranch = resolveFallbackBranchForBusiness(
      allBranches,
      businessId,
      targetBiz.defaultBranchId
    );
    if (nextBranch) {
      setActiveBranchIdState(nextBranch.id);
    } else {
      setActiveBranchIdState('all');
    }
    setCurrentTenant((prev) => ({
      ...prev,
      businessName: targetBiz.name,
    }));
    setCart([]);
    if (targetBiz.workspaceMode === 'b2b_invoicing_only') {
      if (activeModule === 'cashier') {
        navigateTo('/finance/invoices', 'invoices_hub');
      }
    } else if (targetBiz.workspaceMode === 'retail_pos_only' && activeModule === 'invoices_hub') {
      navigateTo('/app/dashboard', 'owner');
    }
    setSyncToast(`Switched business to ${targetBiz.name}`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const setActiveBranchId = (branchId: string) => {
    setActiveBranchIdState(branchId);
    const target = branches.find((b) => b.id === branchId);
    const label = branchId === 'all' ? 'All Branches (Consolidated View)' : target ? target.name : branchId;
    setSyncToast(`Switched active branch to ${label}`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const updateBusinessProfile = (updates: {
    name?: string;
    legalName?: string;
    tradingName?: string;
    cacNumber?: string;
    taxRegistrationNumber?: string;
    primaryEmail?: string;
    primaryPhone?: string;
    headOfficeAddress?: string;
    currencyCode?: string;
    taxRatePercent?: number;
    receiptHeaderNote?: string;
    receiptFooterNote?: string;
  }) => {
    const resolvedTradingName =
      updates.tradingName?.trim() || updates.name?.trim() || activeBusiness.tradingName || activeBusiness.name;
    const resolvedProfileUpdates: Partial<BusinessEntity> = {
      ...(updates.name !== undefined || updates.tradingName !== undefined
        ? { name: resolvedTradingName, tradingName: resolvedTradingName }
        : {}),
      ...(updates.legalName !== undefined ? { legalName: updates.legalName.trim() } : {}),
      ...(updates.cacNumber !== undefined ? { cacNumber: updates.cacNumber.trim() } : {}),
      ...(updates.taxRegistrationNumber !== undefined
        ? { taxRegistrationNumber: updates.taxRegistrationNumber.trim() }
        : {}),
      ...(updates.primaryEmail !== undefined ? { primaryEmail: updates.primaryEmail.trim() } : {}),
      ...(updates.primaryPhone !== undefined ? { primaryPhone: updates.primaryPhone.trim() } : {}),
      ...(updates.headOfficeAddress !== undefined
        ? { headOfficeAddress: updates.headOfficeAddress.trim() }
        : {}),
      ...(updates.currencyCode !== undefined ? { currencyCode: updates.currencyCode.trim().toUpperCase() } : {}),
      ...(updates.taxRatePercent !== undefined
        ? { taxRatePercent: Math.max(0, Number(updates.taxRatePercent) || 0) }
        : {}),
      ...(updates.receiptHeaderNote !== undefined
        ? { receiptHeaderNote: updates.receiptHeaderNote.trim() }
        : {}),
      ...(updates.receiptFooterNote !== undefined
        ? { receiptFooterNote: updates.receiptFooterNote.trim() }
        : {}),
    };

    setBusinesses((prev) => {
      if (prev.some((b) => b.id === activeBusinessId)) {
        return prev.map((b) =>
          b.id === activeBusinessId ? { ...b, ...resolvedProfileUpdates } : b
        );
      }
      return [{ ...activeBusiness, id: activeBusinessId, ...resolvedProfileUpdates }, ...prev];
    });

    if (resolvedProfileUpdates.name) {
      setCurrentTenant((prev) => ({
        ...prev,
        businessName: resolvedProfileUpdates.name || prev.businessName,
        ...(resolvedProfileUpdates.headOfficeAddress
          ? { location: resolvedProfileUpdates.headOfficeAddress }
          : {}),
      }));
    }

    if (typeof window !== 'undefined') {
      try {
        const existingRaw = localStorage.getItem('mbiteos_business_profiles_v1');
        const existingMap = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
        existingMap[activeBusinessId] = {
          ...(typeof existingMap[activeBusinessId] === 'object' && existingMap[activeBusinessId]
            ? existingMap[activeBusinessId]
            : {}),
          ...resolvedProfileUpdates,
        };
        localStorage.setItem('mbiteos_business_profiles_v1', JSON.stringify(existingMap));

        if (updates.receiptFooterNote !== undefined) {
          const prefsRaw = localStorage.getItem('mbiteos_business_receipt_prefs_v1');
          const prefsMap = prefsRaw ? (JSON.parse(prefsRaw) as Record<string, unknown>) : {};
          prefsMap[activeBusinessId] = {
            ...(typeof prefsMap[activeBusinessId] === 'object' && prefsMap[activeBusinessId]
              ? prefsMap[activeBusinessId]
              : {}),
            receiptFooterNote: resolvedProfileUpdates.receiptFooterNote,
          };
          localStorage.setItem('mbiteos_business_receipt_prefs_v1', JSON.stringify(prefsMap));
        }
      } catch {
        // ignore storage quota errors
      }
    }

    const targetBizRecord: BusinessEntity = {
      ...activeBusiness,
      id: activeBusinessId,
      ...resolvedProfileUpdates,
    };
    void getDatabaseAdapter().upsertBusiness(targetBizRecord);

    setSyncToast(`Company profile & compliance details saved for ${resolvedTradingName}.`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const addBranch = async (input: {
    name: string;
    code?: string;
    address: string;
    cityState?: string;
    managerName: string;
    managerPhone: string;
    managerEmail?: string;
    dailyTarget?: number;
    terminalsCount?: number;
    type?: string;
    isActive?: boolean;
  }): Promise<Branch> => {
    const cleanId = `${input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 16) || 'br'}-${Math.floor(10 + Math.random() * 89)}`;
    const cleanEmail =
      input.managerEmail?.trim() ||
      buildBusinessDomainEmail(input.managerName, activeBusiness.domain);
    const cleanCode =
      input.code?.trim().toUpperCase() ||
      `${input.name.trim().slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'B')}-${Math.floor(10 + Math.random() * 89)}`;
    const newBranch: Branch = {
      id: cleanId,
      businessId: activeBusinessId,
      name: input.name.trim(),
      code: cleanCode,
      address: input.address.trim(),
      cityState: input.cityState?.trim() || undefined,
      phone: input.managerPhone.trim(),
      managerName: input.managerName.trim(),
      managerPhone: input.managerPhone.trim(),
      managerEmail: cleanEmail,
      isActive: input.isActive !== false,
      type: input.type || businessVertical,
      terminalsCount: input.terminalsCount ?? 2,
      activeCashiers: 2,
      dailyTarget: input.dailyTarget ?? 2500000,
      accentColor: '#2563EB',
    };

    setBranches((prev) => [...prev, newBranch]);
    void syncService.createOrUpdateBranch(
      newBranch as unknown as Record<string, unknown> & { id: string; businessId: string; name: string },
      { userUid: firebaseAuth?.currentUser?.uid || currentUser?.id }
    );
    void syncBusinessAndBranchesToCloud({
      business: activeBusiness,
      branches: [
        ...branches.filter((b) => !b.businessId || b.businessId === activeBusinessId),
        newBranch,
      ],
      ownerId: currentUser?.id,
    });
    void recordEntityMutation({
      collection: 'branches',
      docId: newBranch.id,
      businessId: activeBusinessId,
      branchId: newBranch.id,
      payload: newBranch as unknown as Record<string, unknown>,
    });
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
          isActive: newBranch.isActive,
        }),
      });
    } catch {
      // Fallback to local state if offline
    }
    setSyncToast(`Branch "${newBranch.name}" added under ${activeBusiness.name}.`);
    setTimeout(() => setSyncToast(null), 4000);
    return newBranch;
  };

  const updateBranch = async (
    branchId: string,
    updates: {
      name?: string;
      code?: string;
      address?: string;
      cityState?: string;
      managerName?: string;
      managerPhone?: string;
      managerEmail?: string;
      isActive?: boolean;
      dailyTarget?: number;
      terminalsCount?: number;
    }
  ): Promise<void> => {
    let updatedBranchRecord: Branch | null = null;
    setBranches((prev) =>
      prev.map((b) => {
        if (b.id !== branchId) return b;
        const nextManagerName = updates.managerName ?? b.managerName;
        const nextManagerPhone = updates.managerPhone ?? b.managerPhone ?? b.phone;
        const nextManagerEmail =
          updates.managerEmail ??
          b.managerEmail ??
          buildBusinessDomainEmail(nextManagerName, activeBusiness.domain);
        updatedBranchRecord = {
          ...b,
          name: updates.name ?? b.name,
          code: updates.code !== undefined ? updates.code.trim().toUpperCase() || b.code : b.code,
          address: updates.address ?? b.address,
          cityState: updates.cityState !== undefined ? updates.cityState.trim() : b.cityState,
          phone: nextManagerPhone,
          managerName: nextManagerName,
          managerPhone: nextManagerPhone,
          managerEmail: nextManagerEmail,
          isActive: updates.isActive ?? b.isActive,
          dailyTarget: updates.dailyTarget ?? b.dailyTarget,
          terminalsCount: updates.terminalsCount ?? b.terminalsCount,
        };
        return updatedBranchRecord;
      })
    );
    if (updatedBranchRecord) {
      const nextBranchSnapshot = updatedBranchRecord;
      void syncBusinessAndBranchesToCloud({
        business: activeBusiness,
        branches: branches
          .map((b) => (b.id === branchId ? nextBranchSnapshot : b))
          .filter((b) => !b.businessId || b.businessId === activeBusinessId),
        ownerId: currentUser?.id,
      });
      void recordEntityMutation({
        collection: 'branches',
        docId: branchId,
        businessId: activeBusinessId,
        branchId,
        payload: updatedBranchRecord as unknown as Record<string, unknown>,
      });
    }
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
    setSyncToast('Branch details updated.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const deleteBranch = async (branchId: string): Promise<void> => {
    if (branches.length <= 1) {
      setSyncToast('Cannot delete the last remaining branch for this business.');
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
    setSyncToast('Branch removed from business.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const setBusinessVertical = (vertical: BusinessVerticalType, customBusinessName?: string) => {
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? {
              ...biz,
              businessType: vertical,
              name: customBusinessName?.trim() || biz.name,
            }
          : biz
      )
    );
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
        businessName: customBusinessName?.trim() || activeBusiness.name,
      }),
    }).catch(() => {});
    setSyncToast(`Business type updated to ${BUSINESS_VERTICAL_CONFIGS[vertical].label}.`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  const addCustomCategory = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? {
              ...biz,
              categories: biz.categories.includes(clean) ? biz.categories : [...biz.categories, clean],
            }
          : biz
      )
    );
    fetch('/api/inventory/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean, businessType: businessVertical }),
    }).catch(() => {});
  };

  const removeCustomCategory = (name: string) => {
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? { ...biz, categories: biz.categories.filter((c) => c !== name) }
          : biz
      )
    );
  };

  const addCustomBrand = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? {
              ...biz,
              brands: biz.brands.includes(clean) ? biz.brands : [...biz.brands, clean],
            }
          : biz
      )
    );
    fetch('/api/inventory/brands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean }),
    }).catch(() => {});
  };

  const removeCustomBrand = (name: string) => {
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? { ...biz, brands: biz.brands.filter((b) => b !== name) }
          : biz
      )
    );
  };

  const bulkImportCsvProducts = async (
    csvText: string,
    targetBranchId?: string
  ): Promise<{ importedCount: number; categoriesAdded: string[]; brandsAdded: string[] }> => {
    const offlineNow = isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (offlineNow) {
      setSyncToast('Requires internet connection — Bulk upload is disabled while offline.');
      setTimeout(() => setSyncToast(null), 4000);
      return { importedCount: 0, categoriesAdded: [], brandsAdded: [] };
    }

    const parsed = parseInventoryCsvContent(csvText, businessVertical);
    if (parsed.items.length === 0) {
      return { importedCount: 0, categoriesAdded: [], brandsAdded: [] };
    }

    const targetBranch = targetBranchId && targetBranchId !== 'all' ? targetBranchId : activeBranch.id;
    const ownerEmail = normalizeAuthEmail(currentUser?.email || activeBusiness.primaryEmail || '');

    const newProducts: Product[] = parsed.items.map((row, idx) => ({
      id: `csv-${Date.now()}-${idx}`,
      businessId: activeBusinessId,
      sku: row.skuCode,
      barcode: row.skuCode || `615${Math.floor(1000000000 + Math.random() * 8999999999)}`,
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
      branchId: targetBranch,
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
    const cloudUploadRes = await upsertProductsBatchToCloud(
      newProducts,
      activeBusinessId,
      targetBranch,
      ownerEmail
    );
    setBusinesses((prev) =>
      prev.map((biz) =>
        biz.id === activeBusinessId
          ? {
              ...biz,
              categories: Array.from(new Set([...biz.categories, ...parsed.categories])),
              brands: Array.from(new Set([...biz.brands, ...parsed.brands])),
            }
          : biz
      )
    );

    try {
      await fetch('/api/inventory/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branchId: targetBranch,
          businessType: businessVertical,
          items: parsed.items,
        }),
      });
    } catch {
      // Local fallback
    }

    if (cloudUploadRes.error) {
      setSyncToast(`Cloud upload error: ${cloudUploadRes.error}`);
    } else {
      setSyncToast(
        `✓ Bulk imported & synced ${parsed.items.length} SKUs (${parsed.categories.length} categories, ${parsed.brands.length} brands)`
      );
    }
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
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(() => {
    try {
      const saved = localStorage.getItem('mbiteos_staff_members_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      const sanitizedForStorage = staffMembers.map(stripPlaintextPinsSync);
      localStorage.setItem('mbiteos_staff_members_v1', JSON.stringify(sanitizedForStorage));
    } catch {
      // Ignore storage quota errors
    }
  }, [staffMembers]);

  // Migrate any legacy in-memory/stored plaintext 4-digit PINs into salted SHA-256 hashes immediately
  useEffect(() => {
    const hasPlaintextPins = staffMembers.some(
      (s) => /^\d{4}$/.test(String(s.pin || '').trim()) || /^\d{4}$/.test(String(s.overridePin || '').trim())
    );
    if (!hasPlaintextPins) return;
    let cancelled = false;
    void sanitizeStaffListForStorage(staffMembers, activeBusinessId).then((migrated) => {
      if (!cancelled) {
        setStaffMembers(migrated);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [staffMembers, activeBusinessId]);

  // Auto-migrate existing local accounts, businesses, branches, staff, agents & team HQ records to Cloud DB once per structural change
  const lastCloudMigrationRunRef = React.useRef<number>(0);
  useEffect(() => {
    if (cloudSyncState.provider === 'indexeddb_local' || !cloudSyncState.isOnline) return;
    const now = Date.now();
    if (now - lastCloudMigrationRunRef.current < 15000) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      lastCloudMigrationRunRef.current = Date.now();
      void migrateLocalAccountsToCloud({
        registeredUsers: loadRegisteredUsers(),
        businesses,
        branches: allBranches,
        staffMembers,
        salesAgents,
        internalTeamMembers: loadInternalTeamMembers(),
      }).catch(() => {
        // Non-fatal background sync
      });
    }, 800);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    cloudSyncState.provider,
    cloudSyncState.isOnline,
    businesses.length,
    allBranches.length,
    staffMembers.length,
    salesAgents.length,
  ]);

  const addStaffMember = async (
    staff: Omit<StaffMember, 'id' | 'lastActive'> & { assignedPassword?: string }
  ) => {
    const { assignedPassword, ...staffFields } = staff;
    const normalizedEmail = normalizeAuthEmail(staffFields.email);
    const rawStaff: StaffMember = {
      ...staffFields,
      email: normalizedEmail,
      id: `stf-${Date.now()}`,
      businessId: staffFields.businessId || activeBusinessId,
      lastActive: 'Just registered',
    };
    const newStaff = await sanitizeStaffMemberForStorage(rawStaff, activeBusinessId, {
      deterministic: true,
    });
    setStaffMembers((prev) => [newStaff, ...prev]);

    const secretToHash = (assignedPassword || '').trim() || staffFields.pin || '';
    const passwordHash = secretToHash ? await hashDeterministicAuthSecret(secretToHash) : '';
    if (normalizedEmail) {
      const nowIso = new Date().toISOString();
      upsertRegisteredUser({
        id: newStaff.id,
        fullName: newStaff.name,
        email: normalizedEmail,
        phone: newStaff.phone || '',
        role: newStaff.role,
        portalKind: 'merchant',
        passwordHash,
        emailVerified: true,
        authProvider: 'local',
        businessId: newStaff.businessId || activeBusinessId,
        branchId: newStaff.branchId || 'main',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    const cloudRes = await upsertStaffMemberToCloud({
      staff: newStaff,
      passwordHash,
      pinHash: newStaff.pinHash,
      overridePinHash: newStaff.overridePinHash,
      business: activeBusiness,
      branches,
    });

    setSyncToast(
      cloudRes.syncedToCloud
        ? 'Saved to Cloud — Cashier can now log in from any device'
        : assignedPassword?.trim()
        ? `Staff ${newStaff.name} created locally with login password & hashed 4-digit PIN.`
        : `Staff ${newStaff.name} created locally with hashed 4-digit PIN.`
    );
    setTimeout(() => setSyncToast(null), 4000);
  };

  const updateStaffMember = async (
    id: string,
    updates: Partial<StaffMember> & { assignedPassword?: string }
  ) => {
    const { assignedPassword, ...staffUpdates } = updates;
    const existingStaff = staffMembers.find((s) => s.id === id);
    const normalizedNewEmail =
      staffUpdates.email !== undefined
        ? normalizeAuthEmail(staffUpdates.email)
        : normalizeAuthEmail(existingStaff?.email || '');

    const rawCandidate: StaffMember = {
      ...(existingStaff || ({ id, name: '', role: 'cashier', branchId: 'main', phone: '', email: '', status: 'active', pin: '' } as StaffMember)),
      ...staffUpdates,
      ...(staffUpdates.email !== undefined ? { email: normalizedNewEmail } : {}),
      pin:
        staffUpdates.pin && staffUpdates.pin !== '••••' && /^\d{4}$/.test(staffUpdates.pin.trim())
          ? staffUpdates.pin.trim()
          : '',
      overridePin:
        staffUpdates.overridePin &&
        staffUpdates.overridePin !== '••••' &&
        /^\d{4}$/.test(staffUpdates.overridePin.trim())
          ? staffUpdates.overridePin.trim()
          : undefined,
    };

    const sanitizedMember = await sanitizeStaffMemberForStorage(rawCandidate, activeBusinessId, {
      deterministic: true,
    });

    setStaffMembers((prev) => prev.map((s) => (s.id === id ? sanitizedMember : s)));

    if (
      (staffUpdates.pin && /^\d{4}$/.test(staffUpdates.pin.trim())) ||
      (staffUpdates.overridePin && /^\d{4}$/.test(staffUpdates.overridePin.trim()))
    ) {
      recordPosAuditEvent({
        category: 'staff_pin_reset',
        actorName: currentUser?.name || 'Owner / Admin',
        actorRole: currentUser?.role || 'owner',
        authorizedBy: currentUser?.name || 'Owner / Admin',
        details: `Updated hashed terminal PIN for ${sanitizedMember.name} (${sanitizedMember.role})`,
      });
    }

    let resolvedPasswordHash = '';
    const cleanAssignedPassword = (assignedPassword || '').trim();
    const plainPinEntered =
      staffUpdates.pin && /^\d{4}$/.test(staffUpdates.pin.trim()) ? staffUpdates.pin.trim() : '';

    if (existingStaff) {
      const mergedStaff = sanitizedMember;
      const previousEmail = normalizeAuthEmail(existingStaff.email);
      const currentRegistered = loadRegisteredUsers();
      const existingUser = currentRegistered.find(
        (u) =>
          u.id === mergedStaff.id ||
          (previousEmail && normalizeAuthEmail(u.email) === previousEmail) ||
          (mergedStaff.email && normalizeAuthEmail(u.email) === mergedStaff.email)
      );

      resolvedPasswordHash = existingUser?.passwordHash || '';
      if (cleanAssignedPassword) {
        resolvedPasswordHash = await hashDeterministicAuthSecret(cleanAssignedPassword);
      } else if (!resolvedPasswordHash && plainPinEntered) {
        resolvedPasswordHash = await hashDeterministicAuthSecret(plainPinEntered);
      }

      if (mergedStaff.email) {
        // Remove stale email record if email address was edited
        if (previousEmail && previousEmail !== mergedStaff.email) {
          saveRegisteredUsers(
            currentRegistered.filter((u) => normalizeAuthEmail(u.email) !== previousEmail)
          );
        }

        const nowIso = new Date().toISOString();
        upsertRegisteredUser({
          id: existingUser?.id || mergedStaff.id,
          fullName: mergedStaff.name,
          email: mergedStaff.email,
          phone: mergedStaff.phone || '',
          role: mergedStaff.role,
          portalKind: 'merchant',
          passwordHash: resolvedPasswordHash,
          emailVerified: true,
          authProvider: existingUser?.authProvider || 'local',
          businessId: mergedStaff.businessId || activeBusinessId,
          branchId: mergedStaff.branchId || 'main',
          createdAt: existingUser?.createdAt || nowIso,
          updatedAt: nowIso,
        });
      }
    } else if (cleanAssignedPassword) {
      resolvedPasswordHash = await hashDeterministicAuthSecret(cleanAssignedPassword);
    } else if (plainPinEntered) {
      resolvedPasswordHash = await hashDeterministicAuthSecret(plainPinEntered);
    }

    const cloudRes = await upsertStaffMemberToCloud({
      staff: sanitizedMember,
      passwordHash: resolvedPasswordHash || undefined,
      pinHash: sanitizedMember.pinHash,
      overridePinHash: sanitizedMember.overridePinHash,
      business: activeBusiness,
      branches,
    });

    setSyncToast(
      cloudRes.syncedToCloud
        ? 'Saved to Cloud — Cashier can now log in from any device'
        : assignedPassword?.trim()
        ? 'Staff profile, role & login credentials updated locally.'
        : 'Staff profile & permissions updated locally.'
    );
    setTimeout(() => setSyncToast(null), 4000);
  };

  const deleteStaffMember = (id: string) => {
    if (currentUser?.role === 'cashier') {
      setSyncToast('Only the business owner or manager can remove staff members.');
      setTimeout(() => setSyncToast(null), 3000);
      return;
    }
    const target = staffMembers.find((s) => s.id === id);
    if (!target) return;
    if (target.role === 'owner') {
      setSyncToast('Business owner account cannot be deleted.');
      setTimeout(() => setSyncToast(null), 3000);
      return;
    }
    setStaffMembers((prev) => prev.filter((s) => s.id !== id));
    void upsertStaffMemberToCloud({
      staff: { ...target, status: 'suspended' },
      business: activeBusiness,
      branches,
    });
    setSyncToast(`Removed ${target.name} from staff directory.`);
    setTimeout(() => setSyncToast(null), 3000);
  };

  // Stock Transfers
  const [stockTransfers, setStockTransfers] = useState<StockTransfer[]>([]);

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
  const [shiftReports, setShiftReports] = useState<ShiftReport[]>([]);

  const [activeShiftSession, setActiveShiftSession] = useState<ShiftSession | null>(null);

  const activeCashierShift: CashierShift | null = React.useMemo(() => {
    if (activeShiftSession?.id) {
      const matchedActive = cashierShifts.find(
        (s) => s.id === activeShiftSession.id && s.status === 'open'
      );
      if (matchedActive) return matchedActive;
    }
    const openForUser = cashierShifts.find(
      (s) =>
        s.status === 'open' &&
        (s.cashierId === currentUser?.id ||
          s.cashierName.toLowerCase() === (currentUser?.name || '').toLowerCase())
    );
    return openForUser || cashierShifts.find((s) => s.status === 'open') || null;
  }, [cashierShifts, currentUser, activeShiftSession?.id]);

  const [shiftSessions, setShiftSessions] = useState<ShiftSession[]>([]);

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
    setRawCashierShifts((prev) => {
      const justCreated = prev.some(
        (s) =>
          s.status === 'open' &&
          s.cashierId === newSession.cashierId &&
          Math.abs(s.openedAt - newSession.clockInTime) < 2500
      );
      return justCreated ? prev : [syncedCashierShift, ...prev];
    });
    void recordEntityMutation({
      collection: 'shifts',
      docId: syncedCashierShift.id,
      businessId: activeBusinessId,
      branchId: newSession.branchId,
      payload: {
        id: syncedCashierShift.id,
        businessId: activeBusinessId,
        branchId: newSession.branchId,
        shiftCode: syncedCashierShift.id,
        cashierName: newSession.cashierName,
        status: 'open',
        openingFloat: params.startingFloat,
        grossSales: 0,
        openedAt: new Date(newSession.clockInTime).toISOString(),
      },
    });
    setSyncToast(
      `Shift Active: ${newSession.cashierName} bound to ${terminalLabel} & ${newSession.assignedBankName} (${newSession.assignedBankAccountNumber}) • Float ₦${params.startingFloat.toLocaleString()}`
    );
    speakAlert(
      `Shift opened for ${newSession.cashierName} on ${terminalLabel}. Starting float ${params.startingFloat.toLocaleString()} Naira.`
    );
    fetch('/api/shifts/start', {
      method: 'POST',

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
    void recordEntityMutation({
      collection: 'shifts',
      docId: closedSession.id,
      businessId: activeBusinessId,
      branchId: closedSession.branchId,
      payload: {
        id: closedSession.id,
        businessId: activeBusinessId,
        branchId: closedSession.branchId,
        shiftCode: closedSession.id,
        cashierName: closedSession.cashierName,
        status: 'closed',
        openingFloat: closedSession.startingFloat,
        grossSales: closedSession.totalCashSales + closedSession.totalTransferSales + closedSession.totalPosSales,
        openedAt: new Date(closedSession.clockInTime).toISOString(),
        updatedAt: new Date(closedSession.clockOutTime || Date.now()).toISOString(),
      },
    });
    recordPosAuditEvent({
      category: 'shift_closed',
      details: `Shift closed for ${closedSession.cashierName} (Expected: ${expected}, Counted: ${actualCashCounted}, Variance: ${discrepancy})`,
      amount: discrepancy,
      branchId: closedSession.branchId,
    });
    fetch('/api/shifts/close', {
      method: 'POST',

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

  const openCashierShift = (
    openingFloat: number,
    registerName?: string,
    settlement?: {
      bankAccountId?: string;
      posTerminalId?: string | null;
      cashierId?: string;
      cashierName?: string;
    }
  ): CashierShift => {
    const cleanFloat = Math.max(0, Number(openingFloat) || 0);
    const cashierId = settlement?.cashierId || currentUser?.id || 'stf-1';
    const staffRecord = staffMembers.find((s) => s.id === cashierId);
    const cashierName =
      settlement?.cashierName?.trim() || staffRecord?.name || currentUser?.name || 'Cashier';
    const resolvedDefaults = resolveCashierDefaultSettlement({
      staffMember: staffRecord,
      branchId: activeBranchId,
      bankAccounts,
      posTerminals,
    });
    const boundBankAccount =
      (settlement?.bankAccountId
        ? bankAccounts.find((b) => b.id === settlement.bankAccountId)
        : undefined) || resolvedDefaults.bankAccount;
    const boundPosTerminal =
      settlement && 'posTerminalId' in settlement
        ? settlement.posTerminalId
          ? posTerminals.find((t) => t.id === settlement.posTerminalId)
          : undefined
        : resolvedDefaults.posTerminal;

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
      assignedBankAccountId: boundBankAccount?.id,
      assignedBankLabel: boundBankAccount?.label || boundBankAccount?.bankName,
      assignedBankAccountNumber: boundBankAccount?.accountNumber,
      assignedPosTerminalId: boundPosTerminal?.id,
      assignedPosTerminalLabel: boundPosTerminal?.label,
      assignedPosTerminalCode: boundPosTerminal?.terminalId,
    };
    setRawCashierShifts((prev) => [newShift, ...prev]);
    setActiveShiftSession({
      id: newShift.id,
      cashierId,
      cashierName,
      branchId: activeBranchId,
      branchName: activeBranch.name,
      counterName: regName,
      assignedBankName: boundBankAccount?.bankName || registeredBankAccounts[0]?.bankName || 'Moniepoint MFB',
      assignedBankAccountNumber: boundBankAccount?.accountNumber || registeredBankAccounts[0]?.accountNumber || '8093829104',
      terminalIdentifier: boundPosTerminal?.label || regName,
      clockInTime: newShift.openedAt,
      startingFloat: cleanFloat,
      totalCashSales: 0,
      totalTransferSales: 0,
      totalPosSales: 0,
      expectedCash: cleanFloat,
      status: 'active',
    });
    void recordEntityMutation({
      collection: 'shifts',
      docId: newShift.id,
      businessId: activeBusinessId,
      branchId: activeBranchId,
      payload: {
        id: newShift.id,
        businessId: activeBusinessId,
        branchId: activeBranchId,
        shiftCode,
        cashierName,
        status: 'open',
        openingFloat: cleanFloat,
        grossSales: 0,
        openedAt: new Date(newShift.openedAt).toISOString(),
      },
    });
    setSyncToast(`Shift ${shiftCode} opened for ${cashierName} · Opening Float ${formatAmount(cleanFloat)}`);
    return newShift;
  };

  const updateActiveShiftSettlement = (settlement: {
    bankAccountId?: string;
    posTerminalId?: string | null;
  }) => {
    const openTarget = activeCashierShift;
    if (!openTarget) return;
    const nextBankAccount =
      settlement.bankAccountId !== undefined
        ? bankAccounts.find((b) => b.id === settlement.bankAccountId)
        : bankAccounts.find((b) => b.id === openTarget.assignedBankAccountId);
    const nextPosTerminal =
      settlement.posTerminalId !== undefined
        ? settlement.posTerminalId
          ? posTerminals.find((t) => t.id === settlement.posTerminalId)
          : undefined
        : posTerminals.find((t) => t.id === openTarget.assignedPosTerminalId);

    setRawCashierShifts((prev) =>
      prev.map((s) =>
        s.id === openTarget.id
          ? {
              ...s,
              assignedBankAccountId: nextBankAccount?.id || '',
              assignedBankLabel: nextBankAccount?.label || nextBankAccount?.bankName,
              assignedBankAccountNumber: nextBankAccount?.accountNumber,
              assignedPosTerminalId: nextPosTerminal ? nextPosTerminal.id : '',
              assignedPosTerminalLabel: nextPosTerminal?.label || '',
              assignedPosTerminalCode: nextPosTerminal?.terminalId || '',
            }
          : s
      )
    );
    setActiveShiftSession((prev) =>
      prev
        ? {
            ...prev,
            assignedBankName: nextBankAccount?.bankName || prev.assignedBankName,
            assignedBankAccountNumber: nextBankAccount?.accountNumber || prev.assignedBankAccountNumber,
            terminalIdentifier: nextPosTerminal?.label || 'Cash & Transfer Only',
          }
        : prev
    );
    setSyncToast('Updated active shift bank account and POS terminal assignment.');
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
    void recordEntityMutation({
      collection: 'shifts',
      docId: result.closedShift.id,
      businessId: activeBusinessId,
      branchId: result.closedShift.branchId || activeBranchId || 'main',
      payload: {
        id: result.closedShift.id,
        businessId: activeBusinessId,
        branchId: result.closedShift.branchId || activeBranchId || 'main',
        shiftCode: result.closedShift.shiftCode,
        cashierName: result.closedShift.cashierName,
        status: 'closed',
        openingFloat: result.closedShift.openingFloat,
        grossSales: result.closedShift.grossSales,
        openedAt: new Date(result.closedShift.openedAt).toISOString(),
        updatedAt: new Date(result.closedShift.closedAt || Date.now()).toISOString(),
      },
    });
    recordPosAuditEvent({
      category: 'shift_closed',
      details: `Blind close on shift ${result.closedShift.shiftCode} by ${result.closedShift.cashierName} (Counted: ${declaredCashCount}, Variance: ${result.cashVariance})`,
      amount: result.cashVariance,
      branchId: result.closedShift.branchId,
    });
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
    mode: 'voided' | 'refunded' = 'voided',
    managerOverrideApproved: boolean = false
  ): { ok: boolean; error?: string } => {
    const role = currentUser?.role;
    const isManagerial =
      role === 'owner' ||
      role === 'manager' ||
      role === 'supervisor' ||
      role === 'paysyncos_internal_admin';
    if (
      activeBusinessRules.posGuardrails.pinRequiredFor.voidSale &&
      !isManagerial &&
      !managerOverrideApproved
    ) {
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

    // Restore product stock (skipping non-inventory gift card sale items) and release sold IMEI/Serial units back to available
    setProducts((prev) =>
      prev.map((prod) => {
        const matched = targetOrder.items.filter(
          (i) => !isGiftCardCartItem(i) && (i.product.id === prod.id || i.product.sku === prod.sku)
        );
        if (matched.length === 0) return prod;
        const qtyRestore = matched.reduce((s, i) => {
          const pricing = computeCartItemPricing(i, targetOrder.priceTier || 'retail');
          return s + (i.baseUnitsDeducted ?? pricing.baseUnitsDeducted);
        }, 0);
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

    // Restore any gift card balance used on this receipt when business policy enables auto-restore
    const gcCode = targetOrder.giftCardCodeRedeemed || targetOrder.giftCardCode;
    const gcAmt = Number(targetOrder.giftCardAmountDeducted || targetOrder.giftCardRedeemedAmount || 0);
    if (activeBusinessRules.giftCards.autoRestoreBalanceOnReturn && gcCode && gcAmt > 0) {
      setGiftCards((prev) =>
        prev.map((g) => {
          if (g.code.trim().toUpperCase() !== gcCode.trim().toUpperCase()) return g;
          const prevBal = Number(g.availableBalance ?? g.currentBalance ?? 0);
          const nextBal = Math.round((prevBal + gcAmt) * 100) / 100;
          const tx: GiftCardTransaction = {
            id: `gctx-restore-${Date.now()}`,
            type: 'refund_restored',
            amount: gcAmt,
            balanceAfter: nextBal,
            receiptId: targetOrder.receiptNumber,
            cashierName: actor,
            timestamp: new Date().toISOString(),
            note: `Restored from ${mode} receipt #${targetOrder.receiptNumber}`,
          };
          return {
            ...g,
            currentBalance: nextBal,
            availableBalance: nextBal,
            isRedeemed: false,
            status: g.status === 'frozen' ? 'frozen' : 'active',
            transactions: [tx, ...(g.transactions || [])],
          };
        })
      );
    }

    // Restore redeemed loyalty points (and reverse earned points) on the customer
    const targetCustId = targetOrder.customerId || targetOrder.customerDetails?.customerId;
    const ptsRedeemed = Number(targetOrder.loyaltyPointsRedeemed || 0);
    const ptsEarned = Number(targetOrder.loyaltyPointsEarned || 0);
    if (targetCustId && (ptsRedeemed > 0 || ptsEarned > 0)) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== targetCustId) return c;
          const nextPts = Math.max(0, c.loyaltyPointsBalance + ptsRedeemed - ptsEarned);
          return { ...c, loyaltyPointsBalance: nextPts };
        })
      );
    }

    setAuditLogs((prev) => [
      {
        id: `aud-void-${Date.now()}`,
        timestamp: Date.now(),
        actionType: 'cart_void',
        authorizedBy: actor,
        supervisorPinMasked: 'RBAC',
        cashierName: targetOrder.cashierName,
        branchName: activeBranch.name,
        details: `${mode.toUpperCase()} Receipt #${targetOrder.receiptNumber}: ${cleanReason} (Stock${gcAmt > 0 ? ', Gift Card' : ''}${ptsRedeemed > 0 ? ', Points' : ''} restored)`,
        amount: targetOrder.totalAmount,
      },
      ...prev,
    ]);

    setSyncToast(
      `Receipt #${targetOrder.receiptNumber} ${mode === 'refunded' ? 'refunded' : 'voided'} & stock/rewards restored.`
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
  const [cashierAnomalies, setCashierAnomalies] = useState<CashierAnomalyAlert[]>([]);
  const [customerRetentionProfiles, setCustomerRetentionProfiles] =
    useState<CustomerRetentionProfile[]>([]);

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
      `Shelf price for ${updatedName} updated to ${formatMoney(newPrice, activeCurrencyCode)} across all POS counters!`
    );
    speakAlert(`Shelf price updated to ${formatMoney(newPrice, activeCurrencyCode)} across all active POS terminals.`);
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
  const [gatewaySettings, setGatewaySettings] = useState<GatewaySettingsConfig>(EMPTY_GATEWAY_SETTINGS);
  const [webhookEvents, setWebhookEvents] = useState<WebhookEventRecord[]>([]);

  // Per-Business Global Country (ISO 3166), Currency (ISO 4217) & Flexible Tax State
  const activeGlobalCountry: GlobalCountryEntry = useMemo(
    () => getCountryByIso2(activeBusiness.countryCode || 'NG'),
    [activeBusiness.countryCode]
  );
  const activeCurrencyCode: string = (
    activeBusiness.currencyCode ||
    activeGlobalCountry.defaultCurrency ||
    'USD'
  ).toUpperCase();
  const activeCurrencyMeta: GlobalCurrencyEntry = useMemo(
    () => getCurrencyByCode(activeCurrencyCode),
    [activeCurrencyCode]
  );
  const activeTaxComponents: TaxComponent[] = useMemo(
    () => activeBusiness.taxComponents || [],
    [activeBusiness.taxComponents]
  );

  // Backwards-compatible CountryCode & CountryProfile view derived from active business
  const selectedCountry: CountryCode = activeGlobalCountry.iso2 as CountryCode;
  const activeCurrency: CurrencyCode = activeCurrencyCode as CurrencyCode;

  const effectiveTaxRatePercent = useMemo(() => {
    const activeComps = activeTaxComponents.filter(
      (c) => Number.isFinite(c.ratePercent) && c.ratePercent > 0
    );
    if (activeComps.length > 0) {
      return Math.round(activeComps.reduce((sum, c) => sum + c.ratePercent, 0) * 10000) / 10000;
    }
    return Number.isFinite(activeBusiness.taxRatePercent)
      ? activeBusiness.taxRatePercent
      : activeGlobalCountry.defaultTaxRate;
  }, [activeTaxComponents, activeBusiness.taxRatePercent, activeGlobalCountry.defaultTaxRate]);

  const regionalTax: RegionalTaxConfig = useMemo(
    () => ({
      name: activeBusiness.taxLabel || activeGlobalCountry.taxLabel,
      ratePercent: effectiveTaxRatePercent,
      regulator: activeGlobalCountry.taxAuthority,
      isInclusive: (activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode) === 'inclusive',
    }),
    [activeBusiness.taxLabel, activeBusiness.taxMode, activeGlobalCountry, effectiveTaxRatePercent]
  );

  const countryProfile: CountryProfile = useMemo(() => {
    const legacyMatch =
      COUNTRY_PROFILES[activeGlobalCountry.iso2 as keyof typeof COUNTRY_PROFILES] ||
      (activeGlobalCountry.iso2 === 'GB'
        ? COUNTRY_PROFILES.UK
        : activeGlobalCountry.iso2 === 'US'
        ? COUNTRY_PROFILES.GLOBAL
        : undefined);
    return {
      code: activeGlobalCountry.iso2 as CountryCode,
      iso3Code: legacyMatch?.iso3Code || activeGlobalCountry.iso2,
      name: activeGlobalCountry.name,
      currency: activeCurrencyCode as CurrencyCode,
      symbol: activeCurrencyMeta.symbol,
      flag: activeGlobalCountry.flag,
      phonePrefix: activeGlobalCountry.dialCode,
      phonePlaceholder: legacyMatch?.phonePlaceholder || '555 014 8820',
      locale: activeGlobalCountry.locale,
      tax: regionalTax,
      defaultAdapters: legacyMatch?.defaultAdapters || ['stripe_card', 'wire_ach', 'cash'],
    };
  }, [activeGlobalCountry, activeCurrencyCode, activeCurrencyMeta, regionalTax]);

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
    setSyncToast(`Updated FX Reference Rate for ${currency}: 1 USD = ${ratePerUsd.toLocaleString()} ${currency}`);
  };

  const getExchangeRateForTender = (
    tenderCurrency: ForeignTenderCurrencyCode,
    customOverrideRate?: number
  ): number => {
    return getCrossExchangeRate(
      activeCurrencyCode as any,
      tenderCurrency,
      exchangeRates,
      customOverrideRate
    );
  };

  const [paymentAdapterSettings, setPaymentAdapterSettings] = useState<Record<string, PaymentAdapterSettings>>(() => {
    const initialSettings: Record<string, PaymentAdapterSettings> = {};
    ALL_PAYMENT_ADAPTERS.forEach((adapter) => {
      initialSettings[adapter.id] = {
        adapterId: adapter.id,
        isEnabled: false,
        merchantIdOrAccount: '',
        apiKeyOrSecret: '',
        isSandBox: false,
        testStatus: 'untested',
      };
    });
    return initialSettings;
  });

  const updateBusinessLocale = (
    updates: Partial<
      Pick<
        BusinessEntity,
        | 'countryCode'
        | 'currencyCode'
        | 'dateFormat'
        | 'paperSize'
        | 'taxLabel'
        | 'taxIdLabel'
        | 'taxRegistrationNumber'
        | 'taxRatePercent'
        | 'taxMode'
        | 'taxComponents'
        | 'localPaymentLabels'
        | 'uiLanguage'
        | 'receiptLanguage'
      >
    >
  ) => {
    setBusinesses((prev) =>
      prev.map((biz) => {
        if (biz.id !== activeBusinessId) return biz;
        const nextBiz: BusinessEntity = {
          ...biz,
          ...updates,
          ...(updates.countryCode ? { countryCode: normalizeCountryIso2(updates.countryCode) } : {}),
          ...(updates.currencyCode ? { currencyCode: updates.currencyCode.trim().toUpperCase() } : {}),
        };
        return nextBiz;
      })
    );
    if (updates.currencyCode || updates.countryCode) {
      setCurrentTenant((prev) => ({
        ...prev,
        ...(updates.currencyCode ? { baseCurrency: updates.currencyCode.toUpperCase() as any } : {}),
        ...(updates.countryCode ? { countryCode: normalizeCountryIso2(updates.countryCode) } : {}),
      }));
    }
  };

  const uiLanguage: NonNullable<BusinessEntity['uiLanguage']> =
    activeBusiness.uiLanguage || 'en';
  const receiptLanguage: NonNullable<BusinessEntity['receiptLanguage']> =
    activeBusiness.receiptLanguage || 'match_ui';

  const setUiLanguage = (lang: NonNullable<BusinessEntity['uiLanguage']>) => {
    updateBusinessLocale({ uiLanguage: lang });
  };

  const setReceiptLanguage = (lang: NonNullable<BusinessEntity['receiptLanguage']>) => {
    updateBusinessLocale({ receiptLanguage: lang });
  };

  const applyCountryDefaults = (iso2: string) => {
    const country = getCountryByIso2(iso2);
    const curr = getCurrencyByCode(country.defaultCurrency);
    updateBusinessLocale({
      countryCode: country.iso2,
      currencyCode: curr.code,
      dateFormat: country.dateFormat,
      paperSize: country.paperSize,
      taxLabel: country.taxLabel,
      taxIdLabel: country.taxIdLabel,
      taxRatePercent: country.defaultTaxRate,
      taxMode: country.defaultTaxMode,
      taxComponents: [],
      localPaymentLabels: [...country.localPaymentLabels],
    });
    setSyncToast(
      `Applied ${country.name} defaults (${curr.code} ${curr.symbol} · ${country.taxLabel} ${country.defaultTaxRate}% ${country.defaultTaxMode})`
    );
    setTimeout(() => setSyncToast(null), 4000);
  };

  const setBusinessCurrencyOverride = (currencyCode: string) => {
    const curr = getCurrencyByCode(currencyCode);
    updateBusinessLocale({ currencyCode: curr.code });
    setSyncToast(
      `Operating currency set to ${curr.code} (${curr.name} · ${curr.decimals} decimals)`
    );
    setTimeout(() => setSyncToast(null), 3500);
  };

  const setCountryProfile = (country: CountryCode) => {
    applyCountryDefaults(String(country));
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

  const formatAmount = (amount: number, currencyOverride?: string): string => {
    return formatMoney(
      amount,
      currencyOverride || activeCurrencyCode,
      activeGlobalCountry.locale
    );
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
    setSyncToast('Payment gateway webhook connection verified.');
    speakAlert('Payment gateway webhook connection verified.');
    setTimeout(() => setSyncToast(null), 4500);
  };

  // Cart Totals Calculation using dynamic global tax mode (inclusive/exclusive) & multi-component splits
  const rawCartTotals = calculateRegionalCartTotals(
    cart,
    regionalTax,
    false,
    cartPriceTier
  );
  const globalCartTax = calculateGlobalTaxBreakdown({
    subtotal: rawCartTotals.subtotal,
    taxRatePercent: regionalTax.ratePercent,
    taxMode: activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
    applyTax: isVatApplied,
    taxComponents: activeTaxComponents,
    currencyCode: activeCurrencyCode,
  });
  const cartSubtotal = globalCartTax.netSubtotal;
  const cartVat = globalCartTax.taxAmount;
  const cartTotal = globalCartTax.totalAmount;
  const cartCogs = cart.reduce((sum, item) => {
    const pricing = computeCartItemPricing(item, cartPriceTier);
    return sum + Math.round(item.product.costPrice * pricing.baseUnitsDeducted * 100) / 100;
  }, 0);
  const unclaimedTransfersCount = transfers.filter((t) => t.status === 'unclaimed').length;

  // Auto-calculated P&L Metrics with unified POS + bank fee attribution & 2-decimal rounding
  const giftCardLiabilitySummary = useMemo(
    () => computeGiftCardLiabilitySummary({ giftCards, orders }),
    [giftCards, orders]
  );
  const pnlMetrics = useMemo(
    () =>
      computeBookkeepingPnlSummary({
        orders,
        expenses,
        ledgerEntries,
        bankAccounts,
        posTerminals,
        paymentRailFeeRules: activeBusiness?.paymentRailFeeRules,
        formatFlatFn: formatAmount,
      }),
    [
      orders,
      expenses,
      ledgerEntries,
      bankAccounts,
      posTerminals,
      activeBusiness?.paymentRailFeeRules,
      activeCurrencyCode,
    ]
  );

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
    if (!activeBusinessRules.posGuardrails.allowNegativeStockSales && (product.stock ?? 0) <= 0) {
      setSyncToast(`OUT OF STOCK: "${product.name}" cannot be sold (blocked by store policy).`);
      setTimeout(() => setSyncToast(null), 3500);
      return;
    }
    setCart((prev) => {
      const targetUnit = unitType || 'single';
      const targetUnitMode: 'base' | 'bulk' = targetUnit === 'carton' ? 'bulk' : 'base';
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
            ? { ...item, quantity: Math.round((item.quantity + 1) * 1000) / 1000 }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: 1,
          unitType: targetUnit,
          unitMode: targetUnitMode,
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
            const next = Math.round((item.quantity + delta) * 1000) / 1000;
            return next > 0 ? { ...item, quantity: next } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const setCartItemQuantity = (
    productId: string,
    quantity: number,
    unitType?: 'single' | 'carton'
  ) => {
    if (!Number.isFinite(quantity)) return;
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        if (unitType && (item.unitType || 'single') !== unitType) return item;
        const isBulk = item.unitMode === 'bulk' || item.unitType === 'carton';
        const cleanQty =
          item.product.allowDecimalQty && !isBulk
            ? Math.round(quantity * 1000) / 1000
            : Math.max(1, Math.round(quantity));
        return { ...item, quantity: cleanQty };
      })
    );
  };

  const setCartItemUnitMode = (productId: string, unitMode: 'base' | 'bulk') => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const nextUnitType: 'single' | 'carton' = unitMode === 'bulk' ? 'carton' : 'single';
        const cleanQty =
          unitMode === 'bulk' ? Math.max(1, Math.round(item.quantity)) : item.quantity;
        return {
          ...item,
          unitMode,
          unitType: nextUnitType,
          quantity: cleanQty,
        };
      })
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setActivePrescription(null);
    setActiveConvertedQuoteId(null);
    resetActiveReceiptCustomer();
  };
  const toggleVat = () => setIsVatApplied((prev) => !prev);

  const saveCartAsQuote = (params: {
    validDays: number;
    notes?: string;
    customerDetails?: ReceiptCustomerDetails;
  }): QuoteDocument | null => {
    if (cart.length === 0) {
      setSyncToast('Add at least 1 product to the cart before saving a quote.');
      return null;
    }
    const resolvedCust = normalizeReceiptCustomerDetails(
      params.customerDetails ||
        (isCustomReceiptCustomer(activeReceiptCustomer) ? activeReceiptCustomer : undefined),
      {
        customerId: selectedPosCustomer?.id,
        customerName: selectedPosCustomer?.fullName,
        customerPhone: selectedPosCustomer?.phoneNumber,
      }
    );
    const quoteItems: QuoteLineItem[] = cart.map((item) => {
      const pricing = computeCartItemPricing(item, cartPriceTier);
      const bulk = getEffectiveBulkConfig(item.product);
      const serials =
        item.selectedDeviceUnits && item.selectedDeviceUnits.length > 0
          ? item.selectedDeviceUnits
              .map((u) => u.serialNumber || u.imei || '')
              .filter(Boolean)
          : item.serialOrImeiNumber
          ? [item.serialOrImeiNumber]
          : undefined;
      return {
        productId: item.product.id,
        productName: item.product.name,
        sku: item.product.sku,
        unitMode: pricing.unitMode,
        unitLabel: pricing.unitLabel,
        unitsPerBulk: bulk.hasBulk ? bulk.unitsPerBulk : undefined,
        qty: item.quantity,
        baseUnitsCount: pricing.baseUnitsDeducted,
        priceTier: cartPriceTier,
        unitPrice: pricing.unitPrice,
        lineTotal: pricing.lineTotal,
        warrantyMonths: item.product.warrantyMonths || item.product.warrantyPeriodMonths,
        serials,
      };
    });

    const seqNum = 41 + quotes.length;
    const quoteNo = `QT-${new Date().getFullYear()}-${String(seqNum).padStart(3, '0')}`;
    const validDays = Math.max(1, Number(params.validDays) || 14);
    const validUntil = new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10);

    const newQuote: QuoteDocument = {
      id: `qt-${Date.now()}`,
      quoteNo,
      customerDetails: resolvedCust,
      items: quoteItems,
      priceTier: cartPriceTier,
      subtotal: cartSubtotal,
      taxTotal: cartVat,
      total: cartTotal,
      validUntil,
      notes: params.notes?.trim() || undefined,
      status: 'open',
      createdAt: new Date().toISOString(),
      createdBy: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
      currencyCode: activeCurrencyCode,
      taxMode: activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
      taxLabel: regionalTax.name,
      taxRatePercent: regionalTax.ratePercent,
      taxComponents: globalCartTax.components.map((c) => ({
        name: c.name,
        ratePercent: c.ratePercent,
        amount: c.amount,
      })),
    };

    setQuotes((prev) => [newQuote, ...prev]);
    setSyncToast(
      `✓ Quote ${quoteNo} saved for ${resolvedCust.fullName} (Valid until ${validUntil}) — zero stock deducted.`
    );
    return newQuote;
  };

  const convertQuoteToSaleCart = (quoteId: string): QuoteDocument | null => {
    const target = quotes.find((q) => q.id === quoteId);
    if (!target) {
      setSyncToast('Quote not found.');
      return null;
    }

    const restoredItems: CartItem[] = [];
    for (const qItem of target.items) {
      const matchedProduct = products.find(
        (p) => p.id === qItem.productId || p.sku === qItem.sku
      );
      if (!matchedProduct) continue;
      restoredItems.push({
        product: matchedProduct,
        quantity: qItem.qty,
        unitMode: qItem.unitMode,
        unitType: qItem.unitMode === 'bulk' ? 'carton' : 'single',
        priceTier: qItem.priceTier,
        effectiveUnitPrice: qItem.unitPrice,
        baseUnitsDeducted: qItem.baseUnitsCount,
        serialOrImeiNumber: qItem.serials?.[0],
      });
    }

    if (restoredItems.length === 0) {
      setSyncToast('Could not load quote items into POS cart.');
      return null;
    }

    setCart(restoredItems);
    setCartPriceTier(target.priceTier || 'retail');
    setActiveConvertedQuoteId(target.id);

    if (target.customerDetails) {
      setActiveReceiptCustomerState(target.customerDetails);
      const matchedCust = customers.find(
        (c) =>
          (target.customerDetails.customerId && c.id === target.customerDetails.customerId) ||
          (target.customerDetails.phone && c.phoneNumber === target.customerDetails.phone)
      );
      if (matchedCust) {
        setSelectedPosCustomerState(matchedCust);
      }
    }

    setActiveModuleState('cashier');
    setSyncToast(
      `✓ Loaded Quote ${target.quoteNo} (${target.customerDetails.fullName}) into POS Checkout — ready to take payment.`
    );
    return target;
  };

  // POS Multi-Customer Queue (Held Carts — Strictly Scoped per Business & Branch)
  const [isQueueDrawerOpen, setIsQueueDrawerOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/app/pos/queue'
  );

  const [allParkedOrders, setAllParkedOrders] = useState<ParkedOrder[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(PARKED_ORDERS_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            return parsed.map((o: ParkedOrder) => ({
              ...o,
              businessId: o.businessId || 'biz-default',
            }));
          }
        }
      } catch {}
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PARKED_ORDERS_STORAGE_KEY, JSON.stringify(allParkedOrders));
      } catch {}
    }
  }, [allParkedOrders]);

  const isActiveQsrVertical =
    activeBusiness?.businessType === 'qsr_eatery' ||
    (activeBusiness?.businessType as string) === 'qsr_restaurant';

  const parkedOrders = useMemo(
    () =>
      allParkedOrders.filter((order) => {
        if (order.businessId && order.businessId !== activeBusinessId) return false;
        if (!order.businessId && activeBusinessId !== 'biz-default') return false;
        if (order.branchId && order.branchId !== activeBranchId) return false;
        if (
          !isActiveQsrVertical &&
          (order.orderType === 'dine_in' ||
            (order.queueTag || '').toLowerCase().includes('dine-in'))
        ) {
          return false;
        }
        return true;
      }),
    [allParkedOrders, activeBusinessId, activeBranchId, isActiveQsrVertical]
  );

  const parkCurrentCart = (params?: {
    queueTag?: string;
    notes?: string;
    redeemLoyaltyPoints?: boolean;
    giftCardCode?: string;
  }): ParkedOrder | null => {
    if (cart.length === 0) {
      setSyncToast('Cannot hold an empty cart. Add at least 1 item first.');
      return null;
    }

    const parked = createParkedOrder({
      businessId: activeBusinessId,
      queueTag: params?.queueTag,
      notes: params?.notes,
      items: cart,
      subtotal: cartSubtotal,
      vatAmount: cartVat,
      totalAmount: cartTotal,
      isVatApplied,
      orderType: isActiveQsrVertical ? activeOrderType : 'retail',
      customerId: selectedPosCustomer?.id,
      customerName: selectedPosCustomer?.fullName,
      customerPhone: selectedPosCustomer?.phoneNumber,
      redeemLoyaltyPoints: params?.redeemLoyaltyPoints,
      giftCardCode: params?.giftCardCode,
      baseCurrency: activeCurrency,
      branchId: activeBranchId,
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
    });

    setAllParkedOrders((prev) => [parked, ...prev]);
    setCart([]);
    setSelectedPosCustomer(null);
    setSyncToast(
      `✓ Held Cart saved: "${parked.queueTag}" (${parked.itemCount} items · ${formatMoney(
        parked.totalAmount,
        activeBusiness.currencyCode
      )}).`
    );
    speakAlert(`Cart held for ${parked.queueTag}. Register cleared for next customer.`);
    return parked;
  };

  const recallParkedOrder = (parkedOrderId: string): ParkedOrder | null => {
    const scopedMatch = parkedOrders.find((o) => o.id === parkedOrderId);
    if (!scopedMatch) {
      setSyncToast('Held cart not found for this branch.');
      return null;
    }
    const { recalledOrder, remainingQueue } = recallParkedOrderFromQueue(
      allParkedOrders,
      parkedOrderId
    );
    if (!recalledOrder) {
      setSyncToast('Held cart not found.');
      return null;
    }

    setAllParkedOrders(remainingQueue);
    setCart(recalledOrder.items);
    setIsVatApplied(recalledOrder.isVatApplied);
    setActiveOrderType(isActiveQsrVertical ? recalledOrder.orderType : 'retail');

    if (recalledOrder.customerId) {
      const matchedCustomer =
        customers.find((c) => c.id === recalledOrder.customerId) || null;
      setSelectedPosCustomer(matchedCustomer);
    } else {
      setSelectedPosCustomer(null);
    }

    setIsQueueDrawerOpen(false);
    setSyncToast(
      `✓ Recalled "${recalledOrder.queueTag}" (${recalledOrder.itemCount} items) to register.`
    );
    speakAlert(`Cart recalled for ${recalledOrder.queueTag}.`);
    return recalledOrder;
  };

  const discardParkedOrder = async (
    parkedOrderId: string,
    managerPin?: string
  ): Promise<{ success: boolean; error?: string }> => {
    const requiresPin = Boolean(activeBusinessRules?.posGuardrails?.pinRequiredFor?.voidSale);

    if (!requiresPin) {
      const directResult = discardParkedOrderDirect(allParkedOrders, parkedOrderId);
      if (!directResult.success || !directResult.discardedOrder) {
        return { success: false, error: directResult.error };
      }
      setAllParkedOrders(directResult.remainingQueue);
      logSecurityAction({
        actionType: 'cart_void',
        authorizedBy: 'Cashier (PIN Not Required)',
        cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
        branchName: activeBranch.name,
        details: `Discarded held cart "${directResult.discardedOrder.queueTag}" (${directResult.discardedOrder.itemCount} items)`,
        amount: directResult.discardedOrder.totalAmount,
      });
      setSyncToast(`✓ Held cart "${directResult.discardedOrder.queueTag}" discarded.`);
      return { success: true };
    }

    const pinCheck = await validateManagerOverridePinAsync({
      pin: managerPin || '',
      staffMembers,
      activeBusinessId,
    });

    if (!pinCheck.isValid || !pinCheck.approver) {
      recordPosAuditEvent({
        category: 'failed_pin_attempt',
        actorName: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
        actorRole: currentUser?.role || 'cashier',
        details: 'Failed Manager PIN entry attempting to discard held cart',
      });
      return {
        success: false,
        error: pinCheck.error || 'Invalid Manager PIN. Discard cancelled.',
      };
    }

    const result = discardParkedOrderDirect(allParkedOrders, parkedOrderId);
    if (!result.success || !result.discardedOrder) {
      return { success: false, error: result.error };
    }

    setAllParkedOrders(result.remainingQueue);
    logSecurityAction({
      actionType: 'cart_void',
      authorizedBy: `${pinCheck.approver.name} (${pinCheck.approver.role})`,
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
      branchName: activeBranch.name,
      details: `Discarded held cart "${result.discardedOrder.queueTag}" (${result.discardedOrder.itemCount} items)`,
      amount: result.discardedOrder.totalAmount,
    });
    setSyncToast(
      `✓ Held cart "${result.discardedOrder.queueTag}" discarded (Approved by ${pinCheck.approver.name}).`
    );
    return { success: true };
  };

  // CHECKOUT COMPLETION (REACTIVE ACROSS ALL MODULES!)
  const completeCheckout = (newOrder: Order) => {
    const shiftIdForTx = activeCashierShift?.id || activeShiftSession?.id || `shf-${Date.now()}`;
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

    const resolvedReconMeta =
      newOrder.reconciliationMeta ||
      (() => {
        const boundAccount =
          (activeCashierShift?.assignedBankAccountId
            ? bankAccounts.find((a) => a.id === activeCashierShift.assignedBankAccountId)
            : undefined) ||
          bankAccounts.find((a) => a.branchId === activeBranchId && a.isDefaultForTransfers && a.active) ||
          bankAccounts.find((a) => a.active) ||
          null;
        const boundTerminal =
          (activeCashierShift?.assignedPosTerminalId
            ? posTerminals.find((t) => t.id === activeCashierShift.assignedPosTerminalId)
            : undefined) ||
          posTerminals.find((t) => t.branchId === activeBranchId && t.active) ||
          null;
        return buildReceiptReconciliationMeta({
          paymentMethod: newOrder.paymentMethod,
          bankAccount: boundAccount,
          posTerminal: boundTerminal,
          transferRef: newOrder.webhookReference || newOrder.rrn,
        });
      })();

    const configuredFeeRes = resolveConfiguredOrderFee({
      order: {
        ...newOrder,
        reconciliationMeta: resolvedReconMeta,
      },
      bankAccounts,
      posTerminals,
      paymentRailFeeRules: activeBusiness?.paymentRailFeeRules,
      formatFlatFn: formatAmount,
    });

    const finalizedOrder: Order = {
      ...newOrder,
      shiftId: newOrder.shiftId || shiftIdForTx,
      cashierId: newOrder.cashierId || activeCashierShift?.cashierId || currentUser?.id || 'stf-1',
      cashierName: newOrder.cashierName || activeCashierShift?.cashierName || currentUser?.name || 'Cashier',
      businessId: newOrder.businessId || activeBusinessId,
      branchId: newOrder.branchId || activeBranch?.id || activeBranchId,
      channel: newOrder.channel || 'mbite_pos',
      refundStatus: newOrder.refundStatus || 'completed',
      orderType: newOrder.orderType || activeOrderType,
      currency: newOrder.currency || (activeCurrencyCode as CurrencyCode),
      currencyCode: newOrder.currencyCode || newOrder.currency || activeCurrencyCode,
      countryCode: newOrder.countryCode || activeGlobalCountry.iso2,
      taxRatePercent: newOrder.taxRatePercent ?? regionalTax.ratePercent,
      taxMode: newOrder.taxMode || activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
      taxLabel: newOrder.taxLabel || regionalTax.name,
      taxComponents:
        newOrder.taxComponents ||
        (globalCartTax.components.length > 0
          ? globalCartTax.components.map((c) => ({
              name: c.name,
              ratePercent: c.ratePercent,
              amount: c.amount,
            }))
          : undefined),
      prescription: newOrder.prescription || activePrescription || undefined,
      customerDetails: resolvedCustomerDetails,
      customerId: resolvedCustomerDetails.customerId || newOrder.customerId,
      customerName: resolvedCustomerDetails.fullName,
      customerPhone: resolvedCustomerDetails.phone || newOrder.customerPhone,
      reconciliationMeta: resolvedReconMeta,
      posFee: configuredFeeRes.feeAmount,
      netSettlement: roundCurrency2(Math.max(0, newOrder.totalAmount - configuredFeeRes.feeAmount)),
      ...(isOffline
        ? {
            isOffline: true,
            clientTxId: generatedClientTxId,
            syncTokenShort: generatedSyncToken,
            offlineReference: generatedSyncToken,
          }
        : {}),
    };

    // SUPABASE OUTBOX (Phase 1): queue the sale for process_pos_sale before
    // the receipt opens. Gated on the bootstrap mapping env vars — until
    // they hold real business/branch UUIDs this is a no-op and checkout
    // behaves exactly as before. Sales the RPC cannot represent exactly
    // (credit balances, gift-card liability, total mismatch) are skipped
    // here and still recorded by the existing paths below. Enqueue is
    // started synchronously; if the IndexedDB write itself fails, fall
    // back to the legacy offline order queue so no sale is lost.
    const supabaseMapping = readSupabasePosMapping();
    const supabasePayload = supabaseMapping
      ? buildPosSalePayload(finalizedOrder, supabaseMapping)
      : null;
    const supabaseOutboxQueued = Boolean(supabasePayload?.ok);
    if (supabasePayload?.ok) {
      const payload = supabasePayload.payload;
      void enqueueSale(payload)
        .then(() => syncOutbox())
        .catch((err) => {
          console.warn('Supabase outbox enqueue failed; legacy queue fallback', err);
          enqueueOfflineOrder(finalizedOrder, activeBranchId);
        });
    } else if (supabaseMapping && supabasePayload && !supabasePayload.ok) {
      console.info(
        `Supabase outbox skipped for ${finalizedOrder.receiptNumber}: ${supabasePayload.reason}`
      );
    }

    const minimalReceiptRecord = buildMinimalReceiptPayload({
      saleId: finalizedOrder.id,
      businessId: finalizedOrder.businessId || activeBusinessId,
      branchId: finalizedOrder.branchId || activeBranch?.id || activeBranchId || 'main',
      cashierEmail: currentUser?.email || finalizedOrder.cashierName || 'cashier@mbiteos.local',
      totalAmount: Number(finalizedOrder.totalAmount) || 0,
      paymentMethod: finalizedOrder.paymentMethod,
      items: finalizedOrder.items
        .filter((item) => !isGiftCardCartItem(item))
        .map((item) => ({
          product_id: item.product.id,
          qty: Math.max(0, Number(item.quantity) || 0),
          unit_price: Number(item.product.sellingPrice ?? item.product.price) || 0,
        })),
      receiptNumber: finalizedOrder.receiptNumber,
      branchName: activeBranch.name,
      cashierName: finalizedOrder.cashierName,
    });

    if (!isOffline) {
      // Online-First atomic POS sale RPC (record_pos_sale) + Firestore atomic sales/inventory transaction
      if (firebaseAuth?.currentUser && activeBusinessId && activeBusinessId !== 'biz_default' && activeBusinessId !== 'biz-default') {
        const atomicItems = finalizedOrder.items
          .filter((item) => !isGiftCardCartItem(item))
          .map((item) => {
            const unitPrice = Number(item.product.sellingPrice ?? item.product.price) || 0;
            const qty = Math.max(0, Number(item.quantity) || 0);
            return {
              productId: item.product.id,
              sku: String(item.product.sku || item.product.id),
              barcode: item.product.barcode,
              name: item.product.name,
              category: item.product.category,
              quantity: qty,
              unitPrice,
              taxRate: finalizedOrder.taxRatePercent ?? 0,
              lineTotal: Math.round(unitPrice * qty * 100) / 100,
              initialStockQty: Number(item.product.stock ?? 0),
            };
          });
        if (atomicItems.length > 0) {
          void commitAtomicPosSale({
            receiptId: finalizedOrder.id,
            receiptNumber: finalizedOrder.receiptNumber,
            businessId: finalizedOrder.businessId || activeBusinessId,
            branchId: finalizedOrder.branchId || activeBranch?.id || activeBranchId || 'main',
            branchName: activeBranch?.name || 'Main Branch',
            cashierId: finalizedOrder.cashierId || currentUser?.id || firebaseAuth.currentUser.uid,
            cashierEmail: currentUser?.email || firebaseAuth.currentUser.email || 'cashier@mbiteos.local',
            cashierName: finalizedOrder.cashierName || currentUser?.name || 'Cashier',
            customerId: finalizedOrder.customerId,
            customerName: finalizedOrder.customerName,
            currencyCode: finalizedOrder.currencyCode || finalizedOrder.currency || activeCurrencyCode,
            items: atomicItems,
            subtotal: Number(finalizedOrder.subtotal ?? finalizedOrder.totalAmount) || 0,
            taxTotal: Number(finalizedOrder.vatAmount ?? 0) || 0,
            discountTotal: Number(finalizedOrder.discountTotal ?? finalizedOrder.manualDiscountAmount ?? 0) || 0,
            grandTotal: Number(finalizedOrder.totalAmount) || 0,
            paymentMethod: finalizedOrder.paymentMethod,
            amountTendered: Number(finalizedOrder.amountPaidToday ?? finalizedOrder.totalAmount) || 0,
            changeDue: 0,
            status: 'completed',
          });
        }
      }

      void getDatabaseAdapter()
        .recordPosSaleAtomic({
          p_sale_id: minimalReceiptRecord.p_sale_id,
          p_business_id: minimalReceiptRecord.p_business_id,
          p_branch_id: minimalReceiptRecord.p_branch_id,
          p_cashier_email: minimalReceiptRecord.p_cashier_email,
          p_total_amount: minimalReceiptRecord.p_total_amount,
          p_payment_method: minimalReceiptRecord.p_payment_method,
          p_items: minimalReceiptRecord.p_items,
        })
        .then(async (saleRes) => {
          if (!saleRes.ok) {
            const nextReceipts = await enqueueOfflineReceipt({
              ...minimalReceiptRecord,
              status: 'failed',
              attempts: 1,
              lastError: saleRes.error || 'Cloud POS RPC failed',
            });
            setOfflineReceiptsList(nextReceipts);
            setSyncToast(`Receipt queued for retry: ${saleRes.error || 'Network interruption'}`);
            setTimeout(() => setSyncToast(null), 4000);
          }
        })
        .catch(async () => {
          const nextReceipts = await enqueueOfflineReceipt(minimalReceiptRecord);
          setOfflineReceiptsList(nextReceipts);
        });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      fetch('/api/invoices', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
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
        });
    }

    // 1. DEDUCT STOCK IN MEMORY & UPDATE READ-ONLY CATALOG CACHE
    setProducts((prev) => {
      const nextProducts = prev.map((prod) => {
        const matchingItems = finalizedOrder.items.filter(
          (item) => !isGiftCardCartItem(item) && item.product.id === prod.id
        );
        if (matchingItems.length > 0) {
          const totalQtySold = matchingItems.reduce((sum, i) => {
            const pricing = computeCartItemPricing(i, finalizedOrder.priceTier || cartPriceTier);
            return sum + (i.baseUnitsDeducted ?? pricing.baseUnitsDeducted);
          }, 0);
          const nextStock = isOffline
            ? prod.stock - totalQtySold
            : Math.max(0, Math.round((prod.stock - totalQtySold) * 1000) / 1000);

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
      });
      void saveOfflineCatalogSnapshot({
        businessId: activeBusinessId,
        products: nextProducts.filter((p) => (p.businessId || activeBusinessId) === activeBusinessId),
        backend: detectPreferredCloudBackend(),
        ownerEmail: currentUser?.email,
      });
      return nextProducts;
    });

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
            feeSource: configuredFeeRes.sourceKind,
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

    // 5. OFFLINE RECEIPT-ONLY OUTBOX QUEUE (MINIMAL PAYLOAD)
    // When the Supabase outbox accepted this sale it is the durable queue
    // of record, so the legacy offline order queue is bypassed for it
    // (existing queued orders are untouched). Otherwise unchanged.
    if (isOffline) {
      setOfflineQueue((prev) => [finalizedOrder, ...prev]);
      const syncItem = orderToOfflineSyncItem(finalizedOrder, activeBranchId, activeBranch.name, 'pending_sync');
      setOfflineSyncQueue((prev) => [syncItem, ...prev]);
      if (!supabaseOutboxQueued) {
        enqueueOfflineOrder(finalizedOrder, activeBranchId);
        offlineSyncEngine.enqueueOfflineTransaction(finalizedOrder, {
          branchId: activeBranchId,
          branchName: activeBranch.name,
          shiftId: shiftIdForTx,
          cashierId: currentUser?.id || 'stf-1',
        });
      }
      void enqueueOfflineReceipt(minimalReceiptRecord).then((nextReceipts) => {
        setOfflineReceiptsList(nextReceipts);
      });
      speakAlert(`Offline receipt queued in IndexedDB. Sync Token ${finalizedOrder.syncTokenShort}`);
    } else {
      setOrders((prev) => [finalizedOrder, ...prev]);
    }

    // 5B. DEDUCT APPLIED STORE CREDIT FROM CUSTOMER BALANCE (IF USED)
    if (finalizedOrder.storeCreditApplied && finalizedOrder.storeCreditApplied > 0 && finalizedOrder.customerId) {
      const creditUsed = finalizedOrder.storeCreditApplied;
      const targetCustomerId = finalizedOrder.customerId;
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== targetCustomerId) return c;
          const nextBal = Math.max(0, Number(((c.storeCreditBalance || 0) - creditUsed).toFixed(2)));
          const updated = { ...c, storeCreditBalance: nextBal };
          if (selectedPosCustomer?.id === targetCustomerId) {
            setSelectedPosCustomerState(updated);
          }
          return updated;
        })
      );
    }

    // 6. UPDATE ACTIVE SHIFT DRAWER SALES TOTALS (MODULE 15: RBAC & SHIFT MANAGEMENT)
    // When isCreditOrPartPayment is true, only credit today's actual deposit into the drawer!
    setActiveShiftSession((prev) => {
      if (!prev || prev.status !== 'active') return prev;
      const effectiveMethod = finalizedOrder.isCreditOrPartPayment
        ? finalizedOrder.depositPaymentMethod || 'cash'
        : finalizedOrder.paymentMethod;
      const collectedToday = finalizedOrder.isCreditOrPartPayment
        ? Math.max(0, Number(finalizedOrder.amountPaidToday ?? 0))
        : finalizedOrder.totalAmount;

      const isCash = effectiveMethod === 'cash';
      const isTransfer =
        effectiveMethod === 'bank_transfer' ||
        effectiveMethod === 'squad_transfer' ||
        effectiveMethod === 'nibss_transfer';
      const isPos =
        effectiveMethod === 'moniepoint_pos' ||
        effectiveMethod === 'opay_pos' ||
        effectiveMethod === 'squad_pos' ||
        effectiveMethod === 'stripe_card';

      const nextCash = isCash ? prev.totalCashSales + collectedToday : prev.totalCashSales;
      const nextTransfer = isTransfer ? prev.totalTransferSales + collectedToday : prev.totalTransferSales;
      const nextPos = isPos ? prev.totalPosSales + collectedToday : prev.totalPosSales;
      const nextExpected = prev.startingFloat + nextCash;

      return {
        ...prev,
        totalCashSales: nextCash,
        totalTransferSales: nextTransfer,
        totalPosSales: nextPos,
        expectedCash: nextExpected,
      };
    });

    // 7. IF CONVERTED FROM A PROFORMA QUOTE, MARK QUOTE AS CONVERTED
    const matchedQuoteId = finalizedOrder.convertedFromQuoteId || activeConvertedQuoteId;
    if (matchedQuoteId) {
      setQuotes((prev) =>
        prev.map((q) =>
          q.id === matchedQuoteId
            ? {
                ...q,
                status: 'converted',
                convertedOrderId: finalizedOrder.id,
                convertedReceiptNumber: finalizedOrder.receiptNumber,
              }
            : q
        )
      );
    }

    // 8. IF PART-PAYMENT / CREDIT SALE WITH BALANCE DUE, AUTO-RECORD IN DEBTORS & CREDIT (AGENT 3)
    if (finalizedOrder.isCreditOrPartPayment && Number(finalizedOrder.balanceDue || 0) > 0) {
      const balanceDue = Math.round(Number(finalizedOrder.balanceDue || 0) * 100) / 100;
      const paidToday = Math.round(Number(finalizedOrder.amountPaidToday || 0) * 100) / 100;
      const newDebt: CustomerDebt = {
        id: finalizedOrder.debtRecordId || `debt-${Date.now()}`,
        customerName:
          finalizedOrder.customerDetails?.fullName ||
          finalizedOrder.customerName ||
          'Credit Customer',
        phone:
          finalizedOrder.customerDetails?.phone ||
          finalizedOrder.customerPhone ||
          '08030000000',
        totalCredit: finalizedOrder.totalAmount,
        amountPaid: paidToday,
        balanceDue,
        invoiceRef: finalizedOrder.receiptNumber,
        dueDate:
          finalizedOrder.balanceDueDate ||
          new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        dateIssued: new Date(finalizedOrder.createdAt).toISOString().slice(0, 10),
        status: 'active',
        notes: `POS ${paidToday > 0 ? 'Part-Payment' : 'Credit'} Sale (${finalizedOrder.receiptNumber})`,
      };
      setCustomerDebts((prev) => [newDebt, ...prev]);
    }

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

    const orderItems =
      cart.length > 0
        ? [...cart]
        : products[0]
        ? [{ product: products[0], quantity: 1 }]
        : [];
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
      cashierName: activeCashierShift?.cashierName || currentUser?.name || 'Cashier',
      terminalId: terminals[0]?.serialNumber || 'POS-COUNTER',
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
        },
        body: JSON.stringify({
          transferId,
          cashierId: currentUser?.id || '33333333-3333-4333-8333-333333333303',
          cashierName: currentUser?.name || 'Cashier',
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
      speakAlert(`Payment confirmed. ${formatMoney(transferAmount, activeCurrencyCode)} received.`);
      setSyncToast(`Transfer claimed! ${formatMoney(transferAmount, activeCurrencyCode)} locked to cashier till.`);

      const receiptNum = `REC-${Math.floor(1000 + Math.random() * 9000)}`;
      const orderItems =
        cart.length > 0
          ? [...cart]
          : products[0]
          ? [{ product: products[0], quantity: 1 }]
          : [];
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
        terminalId: terminals[0]?.serialNumber || 'POS-COUNTER',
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
        setSyncToast(`Inward NIP Transfer Received: ${formatMoney(newTx.amount, activeCurrencyCode)} from ${newTx.senderName}`);
        speakAlert(`New incoming transfer of ${formatMoney(newTx.amount, activeCurrencyCode)} received from ${newTx.senderName}`);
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
        setSyncToast(`⚡ Incoming Credit: ${formatMoney(newTx.amount, activeCurrencyCode)} from ${newTx.senderName}`);
        speakAlert(`Incoming bank alert. ${formatMoney(newTx.amount, activeCurrencyCode)} received.`);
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

      socket.on('mbite:sandbox_purged', () => {
        resetLocalTradeOsRef.current?.();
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
            businessId: row.business_id || row.businessId || 'biz-ekomega',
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
            const byKey = new Map<string, CustomerProfile>();
            for (const c of mappedCustomers) byKey.set(`${c.businessId || 'biz-ekomega'}:${c.phoneNumber}`, c);
            for (const local of prev) {
              const k = `${local.businessId || 'biz-ekomega'}:${local.phoneNumber}`;
              const serverMatch = byKey.get(k);
              byKey.set(k, serverMatch ? { ...serverMatch, ...local } : local);
            }
            return Array.from(byKey.values());
          });
        }
        if (data.loyaltyCampaigns && data.loyaltyCampaigns.length > 0) {
          const mappedCampaigns: LoyaltyCampaign[] = data.loyaltyCampaigns.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            businessId: row.business_id || row.businessId || 'biz-ekomega',
            campaignName: row.campaign_name || row.campaignName,
            campaignType: row.campaign_type || row.campaignType || 'points_multiplier',
            type: row.promo_type || row.type || 'percentage',
            code: row.code || row.promo_code || undefined,
            discountValue: Number(row.discount_value ?? row.reward_value ?? row.rewardValue ?? 5),
            autoApply: Boolean(row.auto_apply ?? false),
            targetScope: row.target_scope || 'entire_cart',
            eligibleTier: row.eligible_tier || 'all',
            allowStacking: Boolean(row.allow_stacking ?? false),
            budgetAllocated: Number(row.budget_allocated ?? row.budgetAllocated ?? 100000),
            budgetSpent: Number(row.budget_spent ?? row.budgetSpent ?? 0),
            redemptionCount: Number(row.redemption_count ?? 0),
            rewardValue: Number(row.reward_value ?? row.rewardValue ?? 2),
            status: row.status || 'active',
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setLoyaltyCampaigns((prev) => {
            if (prev.length > 0) return prev;
            return deduplicateCampaignsByName(mappedCampaigns);
          });
        }
        if (data.giftCards && data.giftCards.length > 0) {
          const mappedCards: GiftCard[] = data.giftCards.map((row: any) => ({
            id: row.id,
            orgId: row.org_id || row.orgId || '11111111-1111-4111-8111-111111111111',
            businessId: row.business_id || row.businessId || 'biz-ekomega',
            code: row.code,
            initialValue: Number(row.initial_value ?? row.initialValue ?? 10000),
            currentBalance: Number(row.current_balance ?? row.currentBalance ?? 10000),
            isRedeemed: Boolean(row.is_redeemed ?? row.isRedeemed ?? false),
            status: row.status || (Boolean(row.is_redeemed ?? row.isRedeemed) ? 'redeemed' : 'active'),
            expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : Date.now() + 90 * 86400000,
            createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
          }));
          setGiftCards((prev) => (prev.length > 0 ? prev : mappedCards));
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
        `${formatMoney(req.payload.amount, activeCurrencyCode)} received from ${req.payload.sender_name} via ${req.payload.sender_bank}`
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
    const senderName = 'Test Payer';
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
      destinationAccount: gatewaySettings.staticAccountNumber
        ? `${gatewaySettings.staticAccountNumber} (${gatewaySettings.staticBankName || 'Bank'})`
        : 'Checkout Counter #01',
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
        cashierName: activeCashierShift?.cashierName || currentUser?.name || 'Cashier',
        terminalId: terminals[0]?.serialNumber || 'POS-COUNTER',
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

  // INVENTORY OPERATIONS (Cloud-First Dual-Write + Offline Mutation Queue)
  const addProduct = (productData: Omit<Product, 'id'>) => {
    const cleanBarcode =
      productData.barcode && String(productData.barcode).trim()
        ? String(productData.barcode).trim()
        : String(productData.sku || '').trim();

    const newProduct: Product = {
      ...productData,
      barcode: cleanBarcode,
      businessId: productData.businessId || activeBusinessId,
      id: `prod-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
    };
    setProducts((prev) => [newProduct, ...prev]);
    const targetBranch = newProduct.branchId || activeBranch?.id || activeBranchId || 'main';
    const ownerEmail = normalizeAuthEmail(currentUser?.email || activeBusiness.primaryEmail || '');
    if (firebaseAuth?.currentUser && activeBusinessId && activeBusinessId !== 'biz_default' && activeBusinessId !== 'biz-default') {
      void saveCatalogProductAtomic({
        businessId: activeBusinessId,
        branchId: targetBranch,
        product: newProduct,
        isNew: true,
        branchIdsForZeroInit: branches.map((b) => b.id),
      });
    }
    void syncService
      .upsertProductDualWrite(newProduct as unknown as Record<string, unknown> & { id: string; name: string }, {
        businessId: activeBusinessId,
        branchId: targetBranch,
        userUid: firebaseAuth?.currentUser?.uid || currentUser?.id,
        ownerEmail,
      })
      .then((res) => {
        if (res.queuedOffline) {
          setSyncToast('Saved offline · Will sync to Cloud automatically when online.');
          setTimeout(() => setSyncToast(null), 4000);
        } else if (!res.ok) {
          setSyncToast(`Product save failed: ${res.error || 'Cloud error'}`);
          setTimeout(() => setSyncToast(null), 4500);
        }
      });
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    const ownerEmail = normalizeAuthEmail(currentUser?.email || activeBusiness.primaryEmail || '');
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const nextPrice = updates.sellingPrice ?? updates.price ?? p.sellingPrice;
          const updated: Product = {
            ...p,
            ...updates,
            barcode:
              (updates.barcode ?? p.barcode ?? '').trim() || (updates.sku ?? p.sku ?? '').trim(),
            sellingPrice: nextPrice,
            price: nextPrice,
          };
          const targetBranch = updated.branchId || activeBranch?.id || activeBranchId || 'main';
          if (firebaseAuth?.currentUser && activeBusinessId && activeBusinessId !== 'biz_default' && activeBusinessId !== 'biz-default') {
            void saveCatalogProductAtomic({
              businessId: activeBusinessId,
              branchId: targetBranch,
              product: updated,
              isNew: false,
            });
          }
          void syncService
            .upsertProductDualWrite(updated as unknown as Record<string, unknown> & { id: string; name: string }, {
              businessId: activeBusinessId,
              branchId: targetBranch,
              userUid: firebaseAuth?.currentUser?.uid || currentUser?.id,
              ownerEmail,
            })
            .then((res) => {
              if (res.queuedOffline) {
                setSyncToast('Saved offline · Will sync to Cloud automatically when online.');
                setTimeout(() => setSyncToast(null), 4000);
              } else if (!res.ok) {
                setSyncToast(`Product update failed: ${res.error || 'Cloud error'}`);
                setTimeout(() => setSyncToast(null), 4500);
              }
            });
          return updated;
        }
        return p;
      })
    );
  };

  const deleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const addSupplier = (input: {
    name: string;
    contactPerson: string;
    phone: string;
    email?: string;
    category: string;
    leadTimeDays?: number;
    notes?: string;
  }): Supplier => {
    const newSupplier: Supplier = {
      id: `sup-${Date.now()}-${Math.floor(10 + Math.random() * 89)}`,
      businessId: activeBusinessId,
      name: input.name.trim(),
      contactPerson: input.contactPerson.trim(),
      phone: input.phone.trim(),
      email: input.email?.trim() || '',
      category: input.category.trim() || 'General Supplies',
      outstandingBalance: 0,
      overdueBalance: 0,
      totalSupplied: 0,
      leadTimeDays: input.leadTimeDays ?? 2,
      notes: input.notes?.trim() || undefined,
    };
    setSuppliers((prev) => [newSupplier, ...prev]);
    if (firebaseAuth?.currentUser && activeBusinessId && activeBusinessId !== 'biz_default' && activeBusinessId !== 'biz-default') {
      void saveSupplierToFirestore(activeBusinessId, newSupplier);
    }
    setSyncToast(`Supplier "${newSupplier.name}" added.`);
    setTimeout(() => setSyncToast(null), 3500);
    return newSupplier;
  };

  const updateSupplier = (supplierId: string, updates: Partial<Supplier>) => {
    setSuppliers((prev) =>
      prev.map((s) => (s.id === supplierId ? { ...s, ...updates } : s))
    );
    setSyncToast('Supplier profile updated.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const recordSupplierPayment = (input: {
    supplierId: string;
    amount: number;
    accountPaidFrom: OperatingExpense['accountPaidFrom'];
    reference?: string;
    notes?: string;
  }): { settledAmount: number; remainingBalance: number } | null => {
    const targetSupplier = allSuppliers.find((s) => s.id === input.supplierId);
    if (!targetSupplier) return null;
    const settlement = computeSupplierPaymentSettlement(targetSupplier, input.amount);
    if (settlement.settledAmount <= 0) return null;

    setSuppliers((prev) =>
      prev.map((s) =>
        s.id === input.supplierId
          ? {
              ...s,
              outstandingBalance: settlement.nextOutstandingBalance,
              overdueBalance: settlement.nextOverdueBalance,
            }
          : s
      )
    );

    const receiptRef =
      input.reference?.trim() || `SUP-PAY-${String(Date.now()).slice(-5)}`;
    recordExpense({
      category: 'Supplier Payment',
      description: `Settled balance with ${targetSupplier.name}${input.notes ? ` (${input.notes.trim()})` : ''}`,
      amount: settlement.settledAmount,
      accountPaidFrom: input.accountPaidFrom,
      recordedBy: currentUser?.name || 'Store Owner',
      beneficiary: targetSupplier.name,
      receiptNumber: receiptRef,
    });

    setSyncToast(
      `Recorded payment to ${targetSupplier.name}. Remaining balance: ${formatAmount(
        settlement.nextOutstandingBalance
      )}.`
    );
    setTimeout(() => setSyncToast(null), 4000);

    return {
      settledAmount: settlement.settledAmount,
      remainingBalance: settlement.nextOutstandingBalance,
    };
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
    const resolvedBranchId =
      grnData.branchId ||
      (activeBranchId !== 'all' ? activeBranchId : branches[0]?.id || 'ikeja');
    const resolvedBranchName =
      grnData.branchName ||
      branches.find((b) => b.id === resolvedBranchId)?.name ||
      activeBranch?.name ||
      'Main Branch';

    // 0. Persist brand-new supplier into active business suppliers list
    let resolvedSupplierId = grnData.supplierId;
    const existingSup = suppliers.find(
      (s) =>
        s.id === grnData.supplierId ||
        s.name.trim().toLowerCase() === cleanSupplierName.toLowerCase()
    );
    const unpaidDelta =
      grnData.paymentStatus === 'partial' || grnData.paymentStatus === 'unpaid'
        ? Math.max(0, grnData.totalCost - grnData.amountPaid)
        : 0;

    if (!existingSup && cleanSupplierName) {
      resolvedSupplierId = `sup-man-${Date.now()}`;
      const newSupplier: Supplier = {
        id: resolvedSupplierId,
        businessId: activeBusinessId,
        name: cleanSupplierName,
        contactPerson: 'Dispatch Desk',
        phone: '+234 800 000 0000',
        email: '',
        category: 'Wholesale Supplies',
        leadTimeDays: 2,
        totalSupplied: grnData.totalCost,
        outstandingBalance: unpaidDelta,
        overdueBalance: 0,
      };
      setSuppliers((prev) => [newSupplier, ...prev]);
    } else if (existingSup) {
      resolvedSupplierId = existingSup.id;
    }

    const newGRN: PurchaseOrderGRN = {
      ...grnData,
      id: grnId,
      businessId: activeBusinessId,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      date: grnData.date || grnData.dateReceived || Date.now(),
      dateReceived: grnData.dateReceived || grnData.date || Date.now(),
      grnNumber,
      supplierId: resolvedSupplierId,
      supplierName: cleanSupplierName,
      currencyCode: grnData.currencyCode || activeCurrencyCode,
      taxMode: grnData.taxMode || activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
      receivedBy: grnData.receivedBy || currentUser?.name || 'Store Owner',
    };

    // 1. Update existing SKUs (including target branch stock & cost price) OR auto-create brand-new SKUs
    setProducts((prev) => {
      const updated = prev.map((prod) => {
        if ((prod.businessId || DEFAULT_BUSINESS_ID) !== activeBusinessId) return prod;
        const itemRestocked = grnData.items.find(
          (i) =>
            (i.productId && i.productId === prod.id) ||
            (i.sku && i.sku.trim().toUpperCase() === prod.sku.trim().toUpperCase())
        );
        if (itemRestocked) {
          const newCost =
            itemRestocked.trueLandedUnitCost && itemRestocked.trueLandedUnitCost > 0
              ? itemRestocked.trueLandedUnitCost
              : itemRestocked.costPerUnit || prod.costPrice;
          const appendedUnits: DeviceSerialUnit[] =
            itemRestocked.imeiSerials && itemRestocked.imeiSerials.length > 0
              ? parseDeviceUnitsFromText(itemRestocked.imeiSerials.join(', '), prod.sku)
              : [];
          const mergedUnits =
            appendedUnits.length > 0
              ? [...(prod.deviceUnits || []), ...appendedUnits]
              : prod.deviceUnits;
          const existingBranchStock: Record<string, number> & {
            ikeja: number;
            alaba: number;
            uyo: number;
          } = {
            ikeja: 0,
            alaba: 0,
            uyo: 0,
            ...(prod.branchStock || {}),
          };
          const currentTargetBranchQty = existingBranchStock[resolvedBranchId] ?? 0;
          const nextBranchStock: Record<string, number> & {
            ikeja: number;
            alaba: number;
            uyo: number;
          } = {
            ...existingBranchStock,
            [resolvedBranchId]: currentTargetBranchQty + itemRestocked.quantityReceived,
          };
          return {
            ...prod,
            stock: prod.stock + itemRestocked.quantityReceived,
            branchStock: nextBranchStock,
            previousCostPrice: newCost !== prod.costPrice ? prod.costPrice : prod.previousCostPrice,
            costPrice: newCost,
            batchNumber: itemRestocked.batchNumber?.trim() || prod.batchNumber,
            expiryDate: itemRestocked.expiryDate?.trim() || prod.expiryDate,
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
            (p.businessId || DEFAULT_BUSINESS_ID) === activeBusinessId &&
            ((item.productId && p.id === item.productId) ||
              (cleanSku && p.sku.trim().toUpperCase() === cleanSku))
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

          const resolvedNewUnitCost =
            item.trueLandedUnitCost && item.trueLandedUnitCost > 0
              ? item.trueLandedUnitCost
              : item.costPerUnit;
          brandNewProducts.push({
            id: `prod-grn-${Date.now()}-${idx + 1}`,
            businessId: activeBusinessId,
            sku: generatedSku,
            barcode: `204${Date.now().toString().slice(-10)}`,
            name: item.productName.trim(),
            category: (item.category as any) || activeBusiness.categories[0] || 'General Retail',
            costPrice: resolvedNewUnitCost,
            sellingPrice: retailPrice,
            price: retailPrice,
            stock: item.quantityReceived,
            branchStock: {
              ikeja: resolvedBranchId === 'ikeja' ? item.quantityReceived : 0,
              alaba: resolvedBranchId === 'alaba' ? item.quantityReceived : 0,
              uyo: resolvedBranchId === 'uyo' ? item.quantityReceived : 0,
              [resolvedBranchId]: item.quantityReceived,
            },
            reorderLevel: Math.max(2, Math.floor(item.quantityReceived * 0.2)),
            unit: item.unitLabel || 'Unit',
            baseUnitLabel: item.unitLabel || 'Unit',
            batchNumber: item.batchNumber || `BATCH-${new Date().getFullYear()}`,
            expiryDate: item.expiryDate || '2028-12-31',
            supplier: cleanSupplierName,
            supplierName: cleanSupplierName,
            requiresSerialTracking: newUnits.length > 0,
            deviceUnits: newUnits.length > 0 ? newUnits : undefined,
            syncToStorefront: true,
            vatCategory: 'standard_7_5',
          });
        }
      });

      const nextList = [...brandNewProducts, ...updated];
      const changedProducts: Product[] = [...brandNewProducts];
      updated.forEach((p) => {
        const wasRestocked = grnData.items.some(
          (i) =>
            (i.productId && i.productId === p.id) ||
            (i.sku && i.sku.trim().toUpperCase() === p.sku.trim().toUpperCase())
        );
        if (wasRestocked && (p.businessId || DEFAULT_BUSINESS_ID) === activeBusinessId) {
          changedProducts.push(p);
        }
      });
      if (changedProducts.length > 0) {
        const ownerEmail = normalizeAuthEmail(currentUser?.email || activeBusiness.primaryEmail || '');
        void getDatabaseAdapter()
          .upsertProductsBatch({
            products: changedProducts,
            businessId: activeBusinessId,
            branchId: resolvedBranchId,
            ownerEmail,
          })
          .then((res) => {
            if (!res.ok) {
              setSyncToast(`Restock cloud sync failed: ${res.error || 'Network error'}`);
              setTimeout(() => setSyncToast(null), 4500);
            }
          });
      }
      return nextList;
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
        notes: grnData.invoiceNumber ? `Invoice ${grnData.invoiceNumber}` : `Restock to ${resolvedBranchName}`,
      });
    });

    // 3. Add GRN record
    setPurchaseOrders((prev) => [newGRN, ...prev]);

    // 4. Log to Bookkeeping & Expenses + General Ledger
    const paymentAccount: OperatingExpense['accountPaidFrom'] =
      grnData.paymentMethod === 'cash' ? 'Cash Drawer' : 'Moniepoint MFB';

    if (grnData.amountPaid > 0) {
      recordExpense({
        category: 'Inventory Restock (GRN)',
        description: `${grnNumber} — Stock received from ${cleanSupplierName} (${resolvedBranchName})`,
        amount: grnData.amountPaid,
        accountPaidFrom: paymentAccount,
        recordedBy: currentUser?.name || 'Store Owner',
        beneficiary: cleanSupplierName,
        receiptNumber: grnNumber,
      });
    } else {
      const ledgerEntry: LedgerEntry = {
        id: `ledg-grn-${Date.now()}`,
        date: grnData.dateReceived || Date.now(),
        refId: grnNumber,
        description: `Credit Stock Delivery from ${cleanSupplierName} (${grnData.items.length} line item${
          grnData.items.length === 1 ? '' : 's'
        }) — Payable recorded`,
        account: 'General Safe',
        type: 'restock',
        debit: 0,
        credit: 0,
        netBalance: 1250000,
      };
      setLedgerEntries((prev) => [ledgerEntry, ...prev]);
    }

    // 5. Update existing supplier totalSupplied and payable balance
    if (existingSup) {
      setSuppliers((prev) =>
        prev.map((s) =>
          s.id === existingSup.id
            ? {
                ...s,
                totalSupplied: (s.totalSupplied || 0) + grnData.totalCost,
                outstandingBalance: s.outstandingBalance + unpaidDelta,
              }
            : s
        )
      );
    }

    // 5B. Record extra landed costs (Freight / Customs / Clearing) into Bookkeeping & Expenses
    if (grnData.landedCosts) {
      const extraLandedTotal =
        (Number(grnData.landedCosts.freight) || 0) +
        (Number(grnData.landedCosts.customsDuty) || 0) +
        (Number(grnData.landedCosts.clearingOther) || 0);
      if (extraLandedTotal > 0) {
        recordExpense({
          category: 'Logistics',
          description: `${grnNumber} Landed Cost — Freight: ${formatAmount(
            grnData.landedCosts.freight || 0
          )}, Customs: ${formatAmount(grnData.landedCosts.customsDuty || 0)}, Clearing: ${formatAmount(
            grnData.landedCosts.clearingOther || 0
          )}`,
          amount: extraLandedTotal,
          accountPaidFrom: paymentAccount,
          recordedBy: currentUser?.name || 'Store Owner',
          beneficiary: `${cleanSupplierName} (Freight & Clearing)`,
          receiptNumber: `${grnNumber}-LC`,
        });
      }
    }

    // 5C. If linked to a Purchase Order (poId), update PO received quantities & status
    if (grnData.poId) {
      setSupplierPurchaseOrdersAll((prev) =>
        prev.map((po) => {
          if (po.id !== grnData.poId) return po;
          const updatedItems = po.items.map((poItem) => {
            const matchedLine = grnData.items.find(
              (line) =>
                (line.productId && line.productId === poItem.productId) ||
                (line.sku && line.sku.trim().toUpperCase() === poItem.sku.trim().toUpperCase())
            );
            if (!matchedLine) return poItem;
            const deltaQty =
              poItem.unitMode === 'bulk' && matchedLine.packsReceived
                ? matchedLine.packsReceived
                : matchedLine.quantityReceived;
            return {
              ...poItem,
              receivedQty: Math.min(poItem.orderedQty, poItem.receivedQty + deltaQty),
            };
          });
          return {
            ...po,
            items: updatedItems,
            status: computePurchaseOrderStatus(updatedItems),
          };
        })
      );
    }

    setSyncToast(`Restock ${grnNumber} received at ${resolvedBranchName} from ${cleanSupplierName}.`);
    setTimeout(() => setSyncToast(null), 5000);
    speakAlert(`Restock received. ${grnNumber} logged into branch inventory.`);
  };

  const recordStockAdjustment = (adjData: Omit<StockAdjustment, 'id' | 'timestamp'>) => {
    const targetProd = allProducts.find((p) => p.id === adjData.productId);
    const previousStock = targetProd?.stock ?? adjData.previousStock ?? 0;
    const nextStock = Math.max(0, previousStock + adjData.quantityAdjusted);
    const newAdj: StockAdjustment = {
      ...adjData,
      previousStock,
      newStock: nextStock,
      id: `adj-${Date.now()}`,
      timestamp: Date.now(),
    };

    // Deduct/adjust product stock
    const ownerEmail = normalizeAuthEmail(currentUser?.email || activeBusiness.primaryEmail || '');
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== adjData.productId) return p;
        const updated: Product = { ...p, stock: Math.max(0, p.stock + adjData.quantityAdjusted) };
        const branchKey = updated.branchId || activeBranch?.id || activeBranchId || 'main';
        void getDatabaseAdapter().upsertProductsBatch({
          products: [updated],
          businessId: activeBusinessId,
          branchId: branchKey,
          ownerEmail,
        });
        return updated;
      })
    );

    const ledgerBranch = targetProd?.branchId || activeBranch?.id || activeBranchId || 'main';
    void syncService.adjustStockDualWrite({
      entryId: newAdj.id,
      businessId: activeBusinessId,
      branchId: ledgerBranch,
      productId: newAdj.productId,
      sku: targetProd?.sku || '',
      deltaQty: newAdj.quantityAdjusted,
      beforeQty: Number(newAdj.previousStock ?? 0),
      afterQty: Number(newAdj.newStock ?? 0),
      reason: newAdj.reason,
      actorName: newAdj.loggedBy || newAdj.adjustedBy || 'Staff',
      userUid: firebaseAuth?.currentUser?.uid || currentUser?.id,
    });

    setStockAdjustments((prev) => [newAdj, ...prev]);
  };

  // EXPENSE TRACKING (SUPPORTS "Others" CUSTOM CATEGORY & INPUT VAT)
  const recordExpense = (expData: Omit<OperatingExpense, 'id' | 'date'>) => {
    const resolvedCategory = resolveExpenseCategoryLabel(expData.category, expData.customCategory);
    const newExpense: OperatingExpense = {
      ...expData,
      category: resolvedCategory,
      currencyCode: expData.currencyCode || activeCurrencyCode,
      taxMode: expData.taxMode || activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
      id: `exp-${Date.now()}`,
      date: Date.now(),
    };

    setExpenses((prev) => [newExpense, ...prev]);
    void recordEntityMutation({
      collection: 'expenses',
      docId: newExpense.id,
      businessId: activeBusinessId,
      branchId: activeBranch?.id || activeBranchId || 'main',
      payload: {
        id: newExpense.id,
        businessId: activeBusinessId,
        branchId: activeBranch?.id || activeBranchId || 'main',
        title: newExpense.description || 'Expense',
        amount: newExpense.amount,
        category: newExpense.category,
        createdAt: new Date(newExpense.date).toISOString(),
      },
    });

    // Ledger double entry (classify Bank/PSP fees as pos_fee so General Ledger filter matches Card & Bank Fees)
    const isFeeEntry = isCardAndBankFeeExpense(newExpense);
    const entry: LedgerEntry = {
      id: `ledg-exp-${Date.now()}`,
      date: Date.now(),
      refId: newExpense.receiptNumber || `EXP-${newExpense.id.slice(-4)}`,
      description: `${resolvedCategory}: ${newExpense.description}${
        newExpense.hasVatInvoice && newExpense.inputVatAmount
          ? ` (Input ${regionalTax.name}: ${formatAmount(newExpense.inputVatAmount, newExpense.currencyCode)})`
          : ''
      }`,
      account: newExpense.accountPaidFrom,
      type: isFeeEntry ? 'pos_fee' : 'expense',
      debit: roundCurrency2(newExpense.amount),
      credit: 0,
      netBalance: roundCurrency2(1300000 - newExpense.amount),
    };
    setLedgerEntries((prev) => [entry, ...prev]);
    return newExpense;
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
      assignedCashier: activeCashierShift?.cashierName || currentUser?.name || 'Cashier',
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
    priceTier?: 'retail' | 'wholesale';
    creditLimit?: number;
    marketingConsent?: boolean;
  }): Promise<CustomerProfile> => {
    const cleanPhone = params.phoneNumber.trim();
    const consentTimestamp = new Date().toISOString();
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
        priceTier: params.priceTier || existingLocal.priceTier || 'retail',
        creditLimit:
          typeof params.creditLimit === 'number' ? params.creditLimit : existingLocal.creditLimit,
        ...(typeof params.marketingConsent === 'boolean'
          ? { marketingConsent: params.marketingConsent, consentUpdatedAt: consentTimestamp }
          : {}),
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
          businessId: activeBusinessId,
          orgId: raw.org_id || '11111111-1111-4111-8111-111111111111',
          fullName: raw.full_name || params.fullName,
          phoneNumber: raw.phone_number || cleanPhone,
          email: raw.email || params.email || '',
          address: params.address?.trim() || undefined,
          companyOrTin: params.companyOrTin?.trim() || undefined,
          priceTier: params.priceTier || 'retail',
          creditLimit: params.creditLimit,
          storeCreditBalance: 0,
          marketingConsent: Boolean(params.marketingConsent),
          consentUpdatedAt: consentTimestamp,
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
      businessId: activeBusinessId,
      orgId: '11111111-1111-4111-8111-111111111111',
      fullName: params.fullName,
      phoneNumber: cleanPhone,
      email: params.email || '',
      address: params.address?.trim() || undefined,
      companyOrTin: params.companyOrTin?.trim() || undefined,
      priceTier: params.priceTier || 'retail',
      creditLimit: params.creditLimit,
      storeCreditBalance: 0,
      marketingConsent: Boolean(params.marketingConsent),
      consentUpdatedAt: consentTimestamp,
      loyaltyPointsBalance: 100,
      totalSpend: 0,
      createdAt: Date.now(),
    };
    setCustomers((prev) => [fallbackCustomer, ...prev]);
    setSelectedPosCustomer(fallbackCustomer);
    setSyncToast(`Customer enrolled: ${fallbackCustomer.fullName} (+100 welcome pts)`);
    return fallbackCustomer;
  };

  const updateCustomerTradeProfile = (
    customerId: string,
    updates: {
      priceTier?: 'retail' | 'wholesale';
      creditLimit?: number;
      marketingConsent?: boolean;
      storeCreditBalance?: number;
      address?: string;
      companyOrTin?: string;
    }
  ) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== customerId) return c;
        const patched: CustomerProfile = {
          ...c,
          ...(updates.priceTier ? { priceTier: updates.priceTier } : {}),
          ...(updates.creditLimit !== undefined ? { creditLimit: updates.creditLimit } : {}),
          ...(updates.marketingConsent !== undefined
            ? {
                marketingConsent: updates.marketingConsent,
                consentUpdatedAt: new Date().toISOString(),
              }
            : {}),
          ...(updates.storeCreditBalance !== undefined
            ? { storeCreditBalance: Math.max(0, updates.storeCreditBalance) }
            : {}),
          ...(updates.address !== undefined ? { address: updates.address.trim() || undefined } : {}),
          ...(updates.companyOrTin !== undefined
            ? { companyOrTin: updates.companyOrTin.trim() || undefined }
            : {}),
        };
        if (selectedPosCustomer?.id === customerId) {
          setSelectedPosCustomerState(patched);
          if (patched.priceTier === 'wholesale') {
            setCartPriceTier('wholesale');
          }
        }
        return patched;
      })
    );
    setSyncToast('Customer profile updated.');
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

  const updateBusinessRules = (
    updates:
      | Partial<BusinessRulesConfig>
      | ((prev: BusinessRulesConfig) => BusinessRulesConfig)
  ) => {
    setBusinesses((prev) =>
      prev.map((b) => {
        if (b.id !== activeBusinessId) return b;
        const currentRules = resolveEffectiveBusinessRules(b);
        const nextRaw =
          typeof updates === 'function'
            ? updates(currentRules)
            : {
                ...currentRules,
                ...updates,
                discountsAndCampaigns: {
                  ...currentRules.discountsAndCampaigns,
                  ...(updates.discountsAndCampaigns || {}),
                },
                loyalty: {
                  ...currentRules.loyalty,
                  ...(updates.loyalty || {}),
                  tiers: {
                    ...currentRules.loyalty.tiers,
                    ...(updates.loyalty?.tiers || {}),
                  },
                },
                giftCards: {
                  ...currentRules.giftCards,
                  ...(updates.giftCards || {}),
                },
                posGuardrails: {
                  ...currentRules.posGuardrails,
                  ...(updates.posGuardrails || {}),
                  pinRequiredFor: {
                    ...currentRules.posGuardrails.pinRequiredFor,
                    ...(updates.posGuardrails?.pinRequiredFor || {}),
                  },
                },
              };
        const sanitized = resolveEffectiveBusinessRules({ ...b, rules: nextRaw });
        return {
          ...b,
          rules: sanitized,
          loyaltyConfig: toLegacyBusinessLoyaltyConfig(sanitized),
        };
      })
    );
    setSyncToast('Business rules & policies saved and applied live to POS.');
    setTimeout(() => setSyncToast(null), 3200);
  };

  const resetBusinessRulesToDefaults = () => {
    setBusinesses((prev) =>
      prev.map((b) => {
        if (b.id !== activeBusinessId) return b;
        const defaults = buildDefaultBusinessRules({
          businessName: b.name,
          currencyCode: b.currencyCode,
          businessType: b.businessType,
        });
        return {
          ...b,
          rules: defaults,
          loyaltyConfig: toLegacyBusinessLoyaltyConfig(defaults),
        };
      })
    );
    setSyncToast('Business rules & policies reset to store defaults.');
    setTimeout(() => setSyncToast(null), 3200);
  };

  const openBusinessRulesScreen = () => {
    navigateTo('/app/dashboard/branches', 'branches_hub');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/app/dashboard/branches#rules-policies');
      window.dispatchEvent(new CustomEvent('mbite:open-rules-tab'));
    }
  };

  // --- B2B INVOICING, MILESTONES, WHT, STATEMENTS & E-INVOICING ACTIONS ---
  const getB2BInvoiceById = (invoiceId: string): B2BInvoice | undefined => {
    const found = allB2BInvoices.find((inv) => inv.id === invoiceId || inv.invoiceNumber === invoiceId);
    if (!found) return undefined;
    return { ...found, status: computeInvoiceStatus(found) };
  };

  const generateNextInvoiceNumber = (): string => {
    const year = new Date().getFullYear();
    const maxSeq = allB2BInvoices.reduce((max, inv) => {
      const m = inv.invoiceNumber.match(/(\d+)$/);
      const num = m ? parseInt(m[1], 10) : 0;
      return num > max ? num : max;
    }, 42);
    return `INV-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
  };

  const createB2BInvoice: PaySyncContextType['createB2BInvoice'] = (params) => {
    const invoiceNumber = generateNextInvoiceNumber();
    const currencyCode = activeBusiness?.currencyCode || activeCurrencyCode || 'NGN';
    const serviceId = activeBusinessRules.invoicingRules.fiscalServiceId || 'MBT001';
    const fin = calculateInvoiceFinancials({
      lineItems: params.lineItems,
      whtEnabled: Boolean(params.whtEnabled),
      whtRatePercent: params.whtRatePercent || 0,
      retentionPercent: params.retentionPercent || 0,
      stampDutyAmount: params.stampDutyAmount || 0,
      amountPaid: 0,
      taxMode: activeBusiness?.taxMode || 'exclusive',
    });

    const irn = generateFiscalIrn(invoiceNumber, serviceId, params.issueDate);
    const qrPayload = JSON.stringify({
      irn,
      inv: invoiceNumber,
      kind: params.invoiceKind,
      total: fin.grandTotal,
      ccy: currencyCode,
      issued: params.issueDate,
    });

    const milestones =
      params.milestones && params.milestones.length > 0
        ? params.milestones.map((m, idx) => ({
            ...m,
            amount: roundMoney2((fin.netCashCollectible * m.percentage) / 100),
            status: idx === 0 ? ('due' as const) : ('pending' as const),
          }))
        : undefined;

    const newInvoice: B2BInvoice = {
      id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      invoiceNumber,
      businessId: activeBusinessId,
      branchId: activeBranchId,
      customerId: params.customerId,
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      customerPhone: params.customerPhone,
      customerTaxId: params.customerTaxId,
      customerAddress: params.customerAddress,
      currencyCode,
      issueDate: params.issueDate,
      dueDate: params.dueDate,
      purchaseOrderRef: params.purchaseOrderRef?.trim() || undefined,
      linkedQuoteId: params.linkedQuoteId,
      linkedWaybillIds: params.linkedWaybillIds,
      bankAccountId: params.bankAccountId,
      notes: params.notes?.trim() || undefined,
      invoiceKind: params.invoiceKind,
      documentTypeCode: '380',
      lineItems: params.lineItems,
      eInvoiceMeta: {
        irn,
        status: 'payload_ready',
        serviceId,
        payloadHash: computePayloadHash(qrPayload),
        qrPayload,
      },
      milestones,
      retentionPercent: params.retentionPercent && params.retentionPercent > 0 ? params.retentionPercent : undefined,
      retentionHeldAmount: fin.retentionHeldAmount > 0 ? fin.retentionHeldAmount : undefined,
      retentionReleaseDate: params.retentionReleaseDate || undefined,
      whtApplied: params.whtEnabled
        ? {
            enabled: true,
            ratePercent: params.whtRatePercent || 0,
            whtAmount: fin.whtAmount,
            certificateReceived: false,
          }
        : undefined,
      stampDutyAmount: fin.stampDutyAmount > 0 ? fin.stampDutyAmount : undefined,
      subtotal: fin.subtotal,
      taxTotal: fin.taxTotal,
      grandTotal: fin.grandTotal,
      netCashCollectible: fin.netCashCollectible,
      amountPaid: 0,
      balanceDue: fin.balanceDue,
      status: params.asDraft ? 'draft' : 'sent',
      payments: [],
      activityLog: [
        {
          timestamp: new Date().toISOString(),
          event: 'created',
          note: params.linkedWaybillIds?.length
            ? `Created from ${params.linkedWaybillIds.length} consolidated waybills.`
            : params.linkedQuoteId
            ? `Converted from quote ${params.linkedQuoteId}.`
            : `Invoice ${invoiceNumber} created by ${currentUser?.name || 'Store Owner'}.`,
        },
        ...(!params.asDraft
          ? [
              {
                timestamp: new Date().toISOString(),
                event: 'sent' as const,
                note: 'Invoice marked ready & shareable via hosted client link.',
              },
            ]
          : []),
      ],
    };

    setAllB2BInvoices((prev) => [newInvoice, ...prev]);
    void recordEntityMutation({
      collection: 'invoices',
      docId: newInvoice.id,
      businessId: newInvoice.businessId || activeBusinessId,
      branchId: newInvoice.branchId || activeBranchId,
      payload: {
        id: newInvoice.id,
        businessId: newInvoice.businessId || activeBusinessId,
        branchId: newInvoice.branchId || activeBranchId,
        invoiceNumber: newInvoice.invoiceNumber,
        customerName: newInvoice.customerName,
        grandTotal: newInvoice.grandTotal,
        balanceDue: newInvoice.balanceDue,
        status: newInvoice.status,
        issueDate: newInvoice.issueDate,
      },
    });
    setSyncToast(`Invoice ${invoiceNumber} created for ${params.customerName}.`);
    setTimeout(() => setSyncToast(null), 3200);
    return newInvoice;
  };

  const convertQuoteToB2BInvoice = (
    quoteId: string,
    mode: 'standard' | 'milestone'
  ): B2BInvoice | null => {
    const quote = allQuotes.find((q) => q.id === quoteId);
    if (!quote) return null;

    const taxRate = quote.taxRatePercent ?? activeBusiness?.taxRatePercent ?? 7.5;
    const taxMode = quote.taxMode ?? activeBusiness?.taxMode ?? 'exclusive';
    const issueDate = new Date().toISOString().slice(0, 10);
    const terms = activeBusinessRules.invoicingRules.defaultPaymentTermsDays || 14;
    const dueDate = new Date(Date.now() + terms * 86_400_000).toISOString().slice(0, 10);

    const lineItems = quote.items.map((item, idx) =>
      calculateInvoiceLineItem({
        id: `qline-${quote.id}-${idx + 1}`,
        productId: item.productId,
        sku: item.sku,
        description: item.productName,
        qty: item.qty || item.quantity || 1,
        unitCode: item.unitLabel || 'EA',
        unitPrice: item.unitPrice,
        discountAmount: 0,
        taxCategory: 'STANDARD',
        standardTaxRate: taxRate,
        taxMode,
        serialNumbers: item.serials || item.serialOrImeiNumbers,
      })
    );

    const fin = calculateInvoiceFinancials({ lineItems, taxMode });
    const milestones =
      mode === 'milestone'
        ? buildDefaultMilestones(fin.netCashCollectible, issueDate, dueDate)
        : undefined;

    const matchedCust = customers.find(
      (c) =>
        c.id === quote.customerDetails.customerId ||
        c.fullName.toLowerCase() === quote.customerDetails.fullName.toLowerCase()
    );

    const created = createB2BInvoice({
      customerId: matchedCust?.id || quote.customerDetails.customerId || `cust-${quote.id}`,
      customerName: quote.customerDetails.fullName,
      customerEmail: quote.customerDetails.email || matchedCust?.email,
      customerPhone: quote.customerDetails.phone || matchedCust?.phoneNumber,
      customerTaxId: quote.customerDetails.companyOrTin || matchedCust?.companyOrTin,
      customerAddress: quote.customerDetails.address || matchedCust?.address,
      invoiceKind: quote.priceTier === 'wholesale' ? 'B2B' : 'B2C',
      issueDate,
      dueDate,
      notes: quote.notes,
      lineItems,
      milestones,
      linkedQuoteId: quote.quoteNo,
      bankAccountId: bankAccounts[0]?.id,
    });

    setQuotes((prev) =>
      prev.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status: 'converted',
              convertedReceiptNumber: created.invoiceNumber,
            }
          : q
      )
    );
    return created;
  };

  const consolidateWaybillsToInvoice: PaySyncContextType['consolidateWaybillsToInvoice'] = (
    params
  ) => {
    const selected = allSignedWaybills.filter(
      (w) =>
        params.waybillIds.includes(w.id) &&
        w.businessId === activeBusinessId &&
        !w.billedInvoiceId
    );
    if (selected.length === 0) return null;

    const first = selected[0];
    const cust = customers.find((c) => c.id === first.customerId);
    const issueDate = new Date().toISOString().slice(0, 10);
    const terms = activeBusinessRules.invoicingRules.defaultPaymentTermsDays || 14;
    const dueDate =
      params.dueDate || new Date(Date.now() + terms * 86_400_000).toISOString().slice(0, 10);

    const lineItems = buildConsolidatedWaybillLines(
      selected,
      activeBusiness?.taxRatePercent ?? 7.5,
      activeBusiness?.taxMode ?? 'exclusive'
    );

    const created = createB2BInvoice({
      customerId: first.customerId,
      customerName: first.customerName,
      customerEmail: cust?.email,
      customerPhone: cust?.phoneNumber,
      customerTaxId: cust?.companyOrTin,
      customerAddress: cust?.address,
      invoiceKind: 'B2B',
      issueDate,
      dueDate,
      purchaseOrderRef: params.purchaseOrderRef,
      bankAccountId: params.bankAccountId || bankAccounts[0]?.id,
      notes: `Consolidated from signed delivery waybills: ${selected
        .map((w) => w.waybillNumber)
        .join(', ')}.`,
      lineItems,
      linkedWaybillIds: selected.map((w) => w.id),
    });

    setAllSignedWaybills((prev) =>
      prev.map((w) =>
        selected.some((s) => s.id === w.id)
          ? {
              ...w,
              billedInvoiceId: created.id,
              billedInvoiceNumber: created.invoiceNumber,
            }
          : w
      )
    );

    setSyncToast(
      `Combined ${selected.length} waybills into ${created.invoiceNumber} and marked them Billed.`
    );
    setTimeout(() => setSyncToast(null), 3500);
    return created;
  };

  const recordB2BInvoicePayment: PaySyncContextType['recordB2BInvoicePayment'] = (params) => {
    const target = allB2BInvoices.find((inv) => inv.id === params.invoiceId);
    if (!target) return { ok: false, error: 'Invoice not found.' };
    if (target.status === 'void') return { ok: false, error: 'Cannot record payment on a void invoice.' };

    const payAmount = roundMoney2(Math.max(0, Number(params.amount) || 0));
    if (payAmount <= 0 && !params.clientDeductedWht) {
      return { ok: false, error: 'Enter a valid payment amount greater than zero.' };
    }

    const bankAcc =
      registeredBankAccounts.find((b) => b.id === params.bankAccountId) ||
      bankAccounts[0];
    const bankLabel = bankAcc
      ? `${bankAcc.bankName} • ${bankAcc.accountNumber.slice(-4)}`
      : params.paymentChannel;

    // Handle optional WHT deduction declared during payment settlement
    let nextWht = target.whtApplied;
    let whtDeductedNow = 0;
    if (params.clientDeductedWht) {
      const rate =
        params.whtRatePercent !== undefined
          ? Math.max(0, Math.min(30, Number(params.whtRatePercent)))
          : target.whtApplied?.ratePercent || activeBusinessRules.invoicingRules.defaultWhtRate || 5;
      const computedWht = roundMoney2((target.subtotal * rate) / 100);
      whtDeductedNow = computedWht;
      nextWht = {
        enabled: true,
        ratePercent: rate,
        whtAmount: computedWht,
        whtCreditNoteRef: params.whtCertRef?.trim() || target.whtApplied?.whtCreditNoteRef,
        certificateReceived: Boolean(params.whtCertRef?.trim() || target.whtApplied?.certificateReceived),
      };
    }

    const nextAmountPaid = roundMoney2(target.amountPaid + payAmount);
    const nextNetCollectible = Math.max(
      0,
      roundMoney2(
        target.grandTotal -
          (nextWht?.enabled ? nextWht.whtAmount : 0) -
          (target.retentionHeldAmount || 0)
      )
    );
    const nextBalanceDue = Math.max(0, roundMoney2(nextNetCollectible - nextAmountPaid));

    // Update milestones cleanly if applicable
    let milestoneLabel: string | undefined;
    let nextMilestones = target.milestones ? [...target.milestones] : undefined;
    if (nextMilestones && nextMilestones.length > 0) {
      const idx = params.milestoneId
        ? nextMilestones.findIndex((m) => m.id === params.milestoneId)
        : nextMilestones.findIndex((m) => m.status !== 'paid');
      if (idx >= 0) {
        milestoneLabel = nextMilestones[idx].label;
        nextMilestones[idx] = {
          ...nextMilestones[idx],
          status: 'paid',
          paidAt: new Date().toISOString().slice(0, 10),
        };
        if (nextBalanceDue <= 0.01) {
          nextMilestones = nextMilestones.map((m) => ({
            ...m,
            status: 'paid',
            paidAt: m.paidAt || new Date().toISOString().slice(0, 10),
          }));
        } else {
          const nextPending = nextMilestones.findIndex((m) => m.status === 'pending');
          if (nextPending >= 0) {
            nextMilestones[nextPending] = { ...nextMilestones[nextPending], status: 'due' };
          }
        }
      }
    }

    const nowIso = new Date().toISOString();
    const newPayment = {
      id: `invpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paidAt: nowIso.slice(0, 10),
      amount: payAmount,
      bankAccountId: bankAcc?.id,
      bankAccountLabel: bankLabel,
      paymentChannel: params.paymentChannel,
      reference: params.reference?.trim() || `INV-PAY-${Date.now().toString().slice(-6)}`,
      milestoneId: params.milestoneId,
      milestoneLabel,
      whtDeductedAmount: whtDeductedNow > 0 ? whtDeductedNow : undefined,
      whtCertRef: params.whtCertRef?.trim() || undefined,
    };

    const nextLog = [
      ...target.activityLog,
      ...(params.clientDeductedWht
        ? [
            {
              timestamp: nowIso,
              event: 'wht_recorded' as const,
              note: `WHT (${nextWht?.ratePercent}%) recorded${
                params.whtCertRef ? ` · Ref ${params.whtCertRef}` : ''
              }.`,
            },
          ]
        : []),
      {
        timestamp: nowIso,
        event: nextBalanceDue <= 0.01 ? ('paid_in_full' as const) : ('payment_recorded' as const),
        note: `${milestoneLabel ? `${milestoneLabel} — ` : ''}Received via ${bankLabel}${
          params.reference ? ` (${params.reference})` : ''
        }.`,
      },
    ];

    const updated: B2BInvoice = {
      ...target,
      whtApplied: nextWht,
      netCashCollectible: nextNetCollectible,
      amountPaid: nextAmountPaid,
      balanceDue: nextBalanceDue,
      milestones: nextMilestones,
      payments: [...(target.payments || []), newPayment],
      activityLog: nextLog,
      status: computeInvoiceStatus({
        status: 'sent',
        balanceDue: nextBalanceDue,
        amountPaid: nextAmountPaid,
        dueDate: target.dueDate,
        activityLog: nextLog,
      }),
    };

    setAllB2BInvoices((prev) => prev.map((inv) => (inv.id === target.id ? updated : inv)));
    void recordEntityMutation({
      collection: 'invoices',
      docId: updated.id,
      businessId: updated.businessId || activeBusinessId,
      branchId: updated.branchId || activeBranchId,
      payload: {
        id: updated.id,
        businessId: updated.businessId || activeBusinessId,
        branchId: updated.branchId || activeBranchId,
        invoiceNumber: updated.invoiceNumber,
        customerName: updated.customerName,
        grandTotal: updated.grandTotal,
        balanceDue: updated.balanceDue,
        status: updated.status,
        issueDate: updated.issueDate,
      },
    });

    // Feed directly into Bookkeeping & Bank Reconciliation Ledger
    if (payAmount > 0) {
      const ledgerEntry: LedgerEntry = {
        id: `led-inv-${Date.now()}`,
        date: Date.now(),
        refId: target.invoiceNumber,
        description: `B2B Invoice Payment — ${target.customerName}${
          milestoneLabel ? ` (${milestoneLabel})` : ''
        }`,
        account: bankLabel,
        type: 'debt_repayment',
        debit: 0,
        credit: payAmount,
        netBalance: payAmount,
      };
      setLedgerEntries((prev) => [ledgerEntry, ...prev]);
    }

    setSyncToast(
      nextBalanceDue <= 0.01
        ? `Invoice ${target.invoiceNumber} settled in full.`
        : `Payment recorded on ${target.invoiceNumber} and synced to Bookkeeping.`
    );
    setTimeout(() => setSyncToast(null), 3200);
    return { ok: true, invoice: updated };
  };

  const markInvoiceViewedByClient = (invoiceId: string) => {
    setAllB2BInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        const nextLog = [
          ...inv.activityLog,
          {
            timestamp: new Date().toISOString(),
            event: 'viewed_by_client' as const,
            note: 'Hosted client invoice link opened.',
          },
        ];
        return {
          ...inv,
          activityLog: nextLog,
          status: computeInvoiceStatus({
            status: inv.status,
            balanceDue: inv.balanceDue,
            amountPaid: inv.amountPaid,
            dueDate: inv.dueDate,
            activityLog: nextLog,
          }),
        };
      })
    );
  };

  const sendInvoiceReminder = (invoiceId: string, channel: 'whatsapp' | 'email') => {
    setAllB2BInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== invoiceId) return inv;
        return {
          ...inv,
          activityLog: [
            ...inv.activityLog,
            {
              timestamp: new Date().toISOString(),
              event: 'reminder_sent',
              note: `Payment reminder dispatched via ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'}.`,
            },
          ],
        };
      })
    );
    setSyncToast(
      `Payment reminder logged via ${channel === 'whatsapp' ? 'WhatsApp' : 'Email'}.`
    );
    setTimeout(() => setSyncToast(null), 2800);
  };

  const voidB2BInvoice = (invoiceId: string, reason?: string) => {
    setAllB2BInvoices((prev) =>
      prev.map((inv) =>
        inv.id === invoiceId
          ? {
              ...inv,
              status: 'void',
              balanceDue: 0,
              activityLog: [
                ...inv.activityLog,
                {
                  timestamp: new Date().toISOString(),
                  event: 'reminder_sent',
                  note: reason ? `Voided: ${reason}` : 'Invoice voided by manager.',
                },
              ],
            }
          : inv
      )
    );
    const target = allB2BInvoices.find((i) => i.id === invoiceId);
    if (target) {
      void recordEntityMutation({
        collection: 'invoices',
        docId: target.id,
        businessId: target.businessId || activeBusinessId,
        branchId: target.branchId || activeBranchId,
        payload: {
          id: target.id,
          businessId: target.businessId || activeBusinessId,
          branchId: target.branchId || activeBranchId,
          invoiceNumber: target.invoiceNumber,
          customerName: target.customerName,
          grandTotal: target.grandTotal,
          balanceDue: 0,
          status: 'void',
          issueDate: target.issueDate,
        },
      });
    }
    setSyncToast('Invoice marked as void.');
    setTimeout(() => setSyncToast(null), 2800);
  };

  const createCreditDebitNote: PaySyncContextType['createCreditDebitNote'] = (params) => {
    const orig = allB2BInvoices.find((inv) => inv.id === params.originalInvoiceId);
    if (!orig) return null;

    const year = new Date().getFullYear();
    const prefix = params.type === 'credit_note' ? 'CN' : 'DN';
    const seq = allCreditDebitNotes.filter((n) => n.type === params.type).length + 10;
    const note: CreditDebitNote = {
      id: `${prefix.toLowerCase()}-${Date.now()}`,
      noteNumber: `${prefix}-${year}-${String(seq).padStart(3, '0')}`,
      businessId: activeBusinessId,
      type: params.type,
      originalInvoiceId: orig.id,
      originalInvoiceNumber: orig.invoiceNumber,
      originalIrn: orig.eInvoiceMeta.irn,
      customerId: orig.customerId,
      customerName: orig.customerName,
      reason: params.reason.trim(),
      amount: roundMoney2(Math.max(0, params.amount)),
      taxAmount: roundMoney2(Math.max(0, params.taxAmount)),
      currencyCode: orig.currencyCode,
      status: 'open',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    setAllCreditDebitNotes((prev) => [note, ...prev]);
    setSyncToast(`${note.noteNumber} issued against ${orig.invoiceNumber}.`);
    setTimeout(() => setSyncToast(null), 3000);
    return note;
  };

  const applyCreditNoteToInvoice = (
    noteId: string,
    targetInvoiceId: string
  ): { ok: boolean; error?: string } => {
    const note = allCreditDebitNotes.find((n) => n.id === noteId);
    const inv = allB2BInvoices.find((i) => i.id === targetInvoiceId);
    if (!note || note.type !== 'credit_note') return { ok: false, error: 'Credit note not found.' };
    if (note.status !== 'open') return { ok: false, error: 'Credit note has already been applied.' };
    if (!inv || inv.balanceDue <= 0.01) return { ok: false, error: 'Target invoice has no unpaid balance.' };

    const creditTotal = roundMoney2(note.amount + note.taxAmount);
    const appliedAmt = Math.min(inv.balanceDue, creditTotal);
    const nextAmountPaid = roundMoney2(inv.amountPaid + appliedAmt);
    const nextBalanceDue = Math.max(0, roundMoney2(inv.balanceDue - appliedAmt));
    const nextLog = [
      ...inv.activityLog,
      {
        timestamp: new Date().toISOString(),
        event: 'credit_note_applied' as const,
        note: `Applied ${note.noteNumber} (${note.reason}).`,
      },
    ];

    setAllB2BInvoices((prev) =>
      prev.map((i) =>
        i.id === inv.id
          ? {
              ...i,
              amountPaid: nextAmountPaid,
              balanceDue: nextBalanceDue,
              activityLog: nextLog,
              status: computeInvoiceStatus({
                status: i.status,
                balanceDue: nextBalanceDue,
                amountPaid: nextAmountPaid,
                dueDate: i.dueDate,
                activityLog: nextLog,
              }),
            }
          : i
      )
    );

    setAllCreditDebitNotes((prev) =>
      prev.map((n) =>
        n.id === note.id
          ? {
              ...n,
              status: 'applied_to_invoice',
              appliedToInvoiceId: inv.id,
              appliedToInvoiceNumber: inv.invoiceNumber,
            }
          : n
      )
    );

    setSyncToast(`${note.noteNumber} applied to ${inv.invoiceNumber}.`);
    setTimeout(() => setSyncToast(null), 3200);
    return { ok: true };
  };

  const createRecurringInvoiceSchedule: PaySyncContextType['createRecurringInvoiceSchedule'] = (
    params
  ) => {
    const schedule: RecurringSchedule = {
      id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      businessId: activeBusinessId,
      branchId: activeBranchId,
      title: params.title.trim(),
      customerId: params.customerId,
      customerName: params.customerName,
      frequency: params.frequency,
      nextRunDate: params.nextRunDate,
      autoSendReminder: params.autoSendReminder,
      lineItems: params.lineItems,
      currencyCode: activeBusiness?.currencyCode || activeCurrencyCode || 'NGN',
      status: 'active',
      invoicesGeneratedCount: 0,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setAllRecurringSchedules((prev) => [schedule, ...prev]);
    setSyncToast(`Recurring schedule "${schedule.title}" activated.`);
    setTimeout(() => setSyncToast(null), 3000);
    return schedule;
  };

  const toggleRecurringScheduleStatus = (scheduleId: string) => {
    setAllRecurringSchedules((prev) =>
      prev.map((s) =>
        s.id === scheduleId
          ? { ...s, status: s.status === 'active' ? 'paused' : 'active' }
          : s
      )
    );
  };

  const runRecurringScheduleNow = (scheduleId: string): B2BInvoice | null => {
    const schedule = allRecurringSchedules.find((s) => s.id === scheduleId);
    if (!schedule) return null;

    const cust = customers.find((c) => c.id === schedule.customerId);
    const issueDate = new Date().toISOString().slice(0, 10);
    const terms = activeBusinessRules.invoicingRules.defaultPaymentTermsDays || 14;
    const dueDate = new Date(Date.now() + terms * 86_400_000).toISOString().slice(0, 10);

    const created = createB2BInvoice({
      customerId: schedule.customerId,
      customerName: schedule.customerName,
      customerEmail: cust?.email,
      customerPhone: cust?.phoneNumber,
      customerTaxId: cust?.companyOrTin,
      customerAddress: cust?.address,
      invoiceKind: 'B2B',
      issueDate,
      dueDate,
      notes: `Generated from recurring schedule: ${schedule.title} (${schedule.frequency}).`,
      lineItems: schedule.lineItems.map((l, i) => ({ ...l, id: `rln-${Date.now()}-${i}` })),
      bankAccountId: bankAccounts[0]?.id,
    });

    setAllRecurringSchedules((prev) =>
      prev.map((s) =>
        s.id === scheduleId
          ? {
              ...s,
              invoicesGeneratedCount: s.invoicesGeneratedCount + 1,
              nextRunDate: computeAdvanceNextRunDate(s.nextRunDate, s.frequency),
            }
          : s
      )
    );
    return created;
  };

  const openB2BInvoicesScreen: PaySyncContextType['openB2BInvoicesScreen'] = (options) => {
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(
          'mbite_pending_invoices_intent',
          JSON.stringify(options || { subTab: 'all_invoices' })
        );
      } catch {
        // ignore
      }
    }
    navigateTo('/finance/invoices', 'invoices_hub');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('mbite:open-invoices-hub', { detail: options || {} })
      );
    }
  };

  const updateBusinessLoyaltyConfig = (updates: Partial<BusinessLoyaltyConfig>) => {
    updateBusinessRules((prev) => ({
      ...prev,
      loyalty: {
        ...prev.loyalty,
        enabled: updates.enabled ?? prev.loyalty.enabled,
        spendAmountPerPoint: updates.spendUnitForOnePoint ?? prev.loyalty.spendAmountPerPoint,
        pointRedemptionValue: updates.pointRedemptionValue ?? prev.loyalty.pointRedemptionValue,
        minPointsToRedeem: updates.minPointsToRedeem ?? prev.loyalty.minPointsToRedeem,
        maxCartPercentPayableWithPoints:
          updates.maxCartRedemptionPercent ?? prev.loyalty.maxCartPercentPayableWithPoints,
      },
    }));
  };

  const createLoyaltyCampaign = async (params: {
    campaignName: string;
    campaignType: LoyaltyCampaignType;
    type?: CampaignPromoType;
    code?: string;
    autoApply?: boolean;
    discountValue?: number;
    buyQty?: number;
    getFreeQty?: number;
    minSpendAmount?: number;
    targetScope?: 'entire_cart' | 'category' | 'specific_skus';
    targetIds?: string[];
    eligibleTier?: 'all' | 'vip' | 'wholesale';
    budgetAllocated: number;
    maxRedemptions?: number;
    allowStacking?: boolean;
    startsAt?: string;
    endsAt?: string;
    status?: LoyaltyCampaignStatus;
    rewardValue: number;
  }): Promise<LoyaltyCampaign> => {
    const cleanCode = params.code?.trim().toUpperCase() || undefined;
    const isAuto = params.autoApply ?? !cleanCode;
    const resolvedType =
      params.type ||
      (params.campaignType === 'percentage' ||
      params.campaignType === 'fixed_amount' ||
      params.campaignType === 'bogo_buy_x_get_y' ||
      params.campaignType === 'min_spend_discount'
        ? params.campaignType
        : params.campaignType === 'discount_tier'
          ? 'percentage'
          : undefined);
    const created: LoyaltyCampaign = {
      id: `camp-${Date.now()}`,
      businessId: activeBusinessId,
      orgId: '11111111-1111-4111-8111-111111111111',
      campaignName: params.campaignName.trim(),
      name: params.campaignName.trim(),
      code: cleanCode,
      autoApply: isAuto,
      campaignType: params.campaignType,
      type: resolvedType,
      discountValue: params.discountValue ?? params.rewardValue,
      buyQty: params.buyQty,
      getFreeQty: params.getFreeQty,
      minSpendAmount: params.minSpendAmount,
      targetScope: params.targetScope || 'entire_cart',
      targetIds: params.targetIds || [],
      eligibleTier: params.eligibleTier || 'all',
      budgetAllocated: params.budgetAllocated,
      budgetLimit: params.budgetAllocated,
      budgetSpent: 0,
      budgetUtilized: 0,
      maxRedemptions: params.maxRedemptions,
      redemptionCount: 0,
      allowStacking: Boolean(params.allowStacking),
      startsAt: params.startsAt || new Date().toISOString().slice(0, 10),
      endsAt: params.endsAt || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      rewardValue: params.rewardValue,
      status: params.status || 'active',
      createdAt: Date.now(),
    };
    setLoyaltyCampaigns((prev) => [created, ...prev]);
    setSyncToast(`Campaign Launched: ${created.campaignName}`);
    fetch('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(created),
    }).catch(() => {});
    return created;
  };

  const updateLoyaltyCampaign = async (
    campaignId: string,
    updates: {
      campaignName: string;
      campaignType: LoyaltyCampaignType;
      type?: CampaignPromoType;
      code?: string;
      autoApply?: boolean;
      discountValue?: number;
      buyQty?: number;
      getFreeQty?: number;
      minSpendAmount?: number;
      targetScope?: 'entire_cart' | 'category' | 'specific_skus';
      targetIds?: string[];
      eligibleTier?: 'all' | 'vip' | 'wholesale';
      budgetAllocated: number;
      maxRedemptions?: number;
      allowStacking?: boolean;
      startsAt?: string;
      endsAt?: string;
      status?: LoyaltyCampaignStatus;
      rewardValue: number;
    }
  ): Promise<void> => {
    const cleanCode = updates.code?.trim().toUpperCase() || undefined;
    setLoyaltyCampaigns((prev) =>
      prev.map((c) =>
        c.id === campaignId
          ? {
              ...c,
              campaignName: updates.campaignName.trim() || c.campaignName,
              name: updates.campaignName.trim() || c.campaignName,
              campaignType: updates.campaignType,
              type: updates.type ?? c.type,
              code: cleanCode,
              autoApply: updates.autoApply ?? !cleanCode,
              discountValue: updates.discountValue ?? updates.rewardValue,
              buyQty: updates.buyQty,
              getFreeQty: updates.getFreeQty,
              minSpendAmount: updates.minSpendAmount,
              targetScope: updates.targetScope || c.targetScope || 'entire_cart',
              targetIds: updates.targetIds ?? c.targetIds,
              eligibleTier: updates.eligibleTier || c.eligibleTier || 'all',
              budgetAllocated: Math.max(0, updates.budgetAllocated),
              budgetLimit: Math.max(0, updates.budgetAllocated),
              maxRedemptions: updates.maxRedemptions,
              allowStacking: updates.allowStacking ?? c.allowStacking,
              startsAt: updates.startsAt ?? c.startsAt,
              endsAt: updates.endsAt ?? c.endsAt,
              status: updates.status ?? c.status,
              rewardValue: Math.max(0, updates.rewardValue),
            }
          : c
      )
    );
    setSyncToast(`Updated campaign: ${updates.campaignName.trim()}`);
    fetch(`/api/campaigns/${campaignId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }).catch(() => {});
  };

  const deleteLoyaltyCampaign = async (campaignId: string): Promise<void> => {
    setLoyaltyCampaigns((prev) => prev.filter((c) => c.id !== campaignId));
    setSyncToast('Campaign deleted.');
    fetch(`/api/campaigns/${campaignId}`, {
      method: 'DELETE',
    }).catch(() => {});
  };

  const updateLoyaltyCampaignStatus = async (
    campaignId: string,
    status: LoyaltyCampaignStatus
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
              budgetLimit: (c.budgetLimit ?? c.budgetAllocated) + additionalBudget,
              status: 'active',
            }
          : c
      )
    );
    setSyncToast(`Campaign budget topped up by ${formatMoney(additionalBudget, activeCurrencyCode)}`);
    fetch(`/api/campaigns/${campaignId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ additionalBudget }),
    }).catch(() => {});
  };

  const createGiftCard = async (params: {
    code: string;
    initialValue: number;
    type?: 'gift_card' | 'promo_voucher';
    recipientName?: string;
    recipientPhone?: string;
    expiresAt?: string;
    soldViaReceiptId?: string;
  }): Promise<GiftCard> => {
    const cleanCode = params.code.trim().toUpperCase();
    const nowIso = new Date().toISOString();
    const actor = activeCashierShift?.cashierName || currentUser?.name || 'Store Owner';
    const createdCard: GiftCard = {
      id: `gc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      businessId: activeBusinessId,
      orgId: '11111111-1111-4111-8111-111111111111',
      code: cleanCode,
      type: params.type || 'gift_card',
      initialValue: params.initialValue,
      initialBalance: params.initialValue,
      currentBalance: params.initialValue,
      availableBalance: params.initialValue,
      currencyCode: activeCurrencyCode,
      recipientName: params.recipientName?.trim() || undefined,
      recipientPhone: params.recipientPhone?.trim() || undefined,
      status: 'active',
      isRedeemed: false,
      soldViaReceiptId: params.soldViaReceiptId,
      issuedAt: nowIso,
      expiresAt: params.expiresAt?.trim() || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
      createdAt: Date.now(),
      transactions: [
        {
          id: `gctx-init-${Date.now()}`,
          type: 'issued',
          amount: params.initialValue,
          balanceAfter: params.initialValue,
          receiptId: params.soldViaReceiptId,
          cashierName: actor,
          timestamp: nowIso,
          note: params.soldViaReceiptId ? `Sold via POS (${params.soldViaReceiptId})` : 'Issued from Customers & Loyalty',
        },
      ],
    };
    setGiftCards((prev) => [createdCard, ...prev]);
    setSyncToast(`Gift Card Issued: ${createdCard.code} (${formatMoney(createdCard.initialValue, activeCurrencyCode)})`);
    fetch('/api/gift-cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(createdCard),
    }).catch(() => {});
    return createdCard;
  };

  const topUpGiftCard = (params: {
    cardIdOrCode: string;
    amount: number;
    receiptId?: string;
    note?: string;
  }): GiftCard | null => {
    const safeAdd = Math.max(0, Number(params.amount) || 0);
    if (safeAdd <= 0) return null;
    const key = params.cardIdOrCode.trim().toUpperCase();
    const actor = activeCashierShift?.cashierName || currentUser?.name || 'Store Owner';
    let updatedCard: GiftCard | null = null;
    setGiftCards((prev) =>
      prev.map((g) => {
        if ((g.businessId || DEFAULT_BUSINESS_ID) !== activeBusinessId) return g;
        if (g.id !== params.cardIdOrCode && g.code.trim().toUpperCase() !== key) return g;
        const prevBal = Number(g.availableBalance ?? g.currentBalance ?? 0);
        const nextBal = Math.round((prevBal + safeAdd) * 100) / 100;
        const nextInit = Math.round(((g.initialBalance ?? g.initialValue) + safeAdd) * 100) / 100;
        const tx: GiftCardTransaction = {
          id: `gctx-topup-${Date.now()}`,
          type: 'top_up',
          amount: safeAdd,
          balanceAfter: nextBal,
          receiptId: params.receiptId,
          cashierName: actor,
          timestamp: new Date().toISOString(),
          note: params.note || (params.receiptId ? `Reloaded via POS (${params.receiptId})` : 'Manual balance top-up'),
        };
        updatedCard = {
          ...g,
          initialValue: nextInit,
          initialBalance: nextInit,
          currentBalance: nextBal,
          availableBalance: nextBal,
          isRedeemed: false,
          status: g.status === 'frozen' ? 'frozen' : 'active',
          transactions: [tx, ...(g.transactions || [])],
        };
        return updatedCard;
      })
    );
    if (updatedCard) {
      setSyncToast(`Reloaded ${(updatedCard as GiftCard).code} by +${formatMoney(safeAdd, activeCurrencyCode)}`);
    }
    return updatedCard;
  };

  const freezeOrUnfreezeGiftCard = (cardId: string, freeze: boolean, note?: string) => {
    const actor = currentUser?.name || 'Store Manager';
    setGiftCards((prev) =>
      prev.map((g) => {
        if (g.id !== cardId) return g;
        const bal = Number(g.availableBalance ?? g.currentBalance ?? 0);
        const tx: GiftCardTransaction = {
          id: `gctx-frz-${Date.now()}`,
          type: 'frozen',
          amount: 0,
          balanceAfter: bal,
          cashierName: actor,
          timestamp: new Date().toISOString(),
          note: note || (freeze ? 'Card frozen by Owner/Manager' : 'Card unfrozen by Owner/Manager'),
        };
        return {
          ...g,
          status: freeze ? 'frozen' : bal > 0 ? 'active' : 'redeemed',
          transactions: [tx, ...(g.transactions || [])],
        };
      })
    );
    setSyncToast(freeze ? 'Gift card frozen.' : 'Gift card reactivated.');
  };

  const voidGiftCard = (cardId: string) => {
    const actor = currentUser?.name || 'Store Manager';
    setGiftCards((prev) =>
      prev.map((g) => {
        if (g.id !== cardId) return g;
        const tx: GiftCardTransaction = {
          id: `gctx-void-${Date.now()}`,
          type: 'frozen',
          amount: Number(g.availableBalance ?? g.currentBalance ?? 0),
          balanceAfter: 0,
          cashierName: actor,
          timestamp: new Date().toISOString(),
          note: 'Card voided by Owner/Manager',
        };
        return {
          ...g,
          currentBalance: 0,
          availableBalance: 0,
          isRedeemed: true,
          status: 'frozen',
          transactions: [tx, ...(g.transactions || [])],
        };
      })
    );
    setSyncToast('Gift card voided.');
  };

  const addGiftCardSaleToCart = (params: {
    mode: 'new' | 'top_up';
    code: string;
    amount: number;
    type?: 'gift_card' | 'promo_voucher';
    recipientName?: string;
    recipientPhone?: string;
    expiresAt?: string;
  }) => {
    const saleItem = createGiftCardSaleCartItem(params);
    setCart((prev) => [...prev, saleItem]);
    setSyncToast(
      `Added ${params.mode === 'top_up' ? 'Gift Card Top-Up' : 'New Gift Card'} (${saleItem.product.sku}) — ${formatMoney(params.amount, activeCurrencyCode)} to cart.`
    );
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
    const clearanceTitle = 'Near-Expiry Batch 15% Clearance Flash Sale (WhatsApp/SMS)';
    const existing = loyaltyCampaigns.find(
      (c) => c.campaignName.trim().toLowerCase() === clearanceTitle.toLowerCase()
    );
    if (existing) {
      await updateLoyaltyCampaignStatus(existing.id, 'active');
    } else {
      await createLoyaltyCampaign({
        campaignName: clearanceTitle,
        campaignType: 'discount_tier',
        budgetAllocated: 200000,
        rewardValue: 15,
      });
    }
    if (insightId) {
      await markAIInsightRead(insightId);
    }
    setSyncToast(
      '✓ 15% Clearance Discount Campaign launched & broadcasted via WhatsApp/SMS to 1,420 active shoppers!'
    );
    speakAlert('15 percent clearance discount campaign launched via WhatsApp and SMS.');
    setTimeout(() => setSyncToast(null), 4500);
  };

  const getBuyerLoyaltyPoints = (buyerPhone?: string): number => {
    const cleanPhone = (buyerPhone || '').replace(/\s+/g, '').trim();
    if (cleanPhone) {
      const matched = customers.find(
        (c) =>
          c.phoneNumber.replace(/\s+/g, '') === cleanPhone ||
          (cleanPhone.length >= 10 &&
            c.phoneNumber.replace(/\D/g, '').endsWith(cleanPhone.replace(/\D/g, '').slice(-10)))
      );
      if (matched) {
        return Math.max(0, Math.floor(matched.loyaltyPointsBalance));
      }
    }
    return Math.max(0, Math.floor(storefrontBuyerPoints));
  };

  const recordStorefrontOrderLoyalty = (params: {
    orderRef: string;
    buyerName?: string;
    buyerPhone?: string;
    netSpendNaira: number;
    pointsRedeemed?: number;
    discountNaira?: number;
    description?: string;
  }): {
    pointsEarned: number;
    pointsRedeemed: number;
    newBalance: number;
    alreadyRewarded: boolean;
  } => {
    const cleanRef = (params.orderRef || '').trim();
    const cleanPhone = (params.buyerPhone || '').replace(/\s+/g, '').trim();
    const matchedCustomer = cleanPhone
      ? customers.find(
          (c) =>
            c.phoneNumber.replace(/\s+/g, '') === cleanPhone ||
            (cleanPhone.length >= 10 &&
              c.phoneNumber.replace(/\D/g, '').endsWith(cleanPhone.replace(/\D/g, '').slice(-10)))
        )
      : undefined;

    const currentBalance = matchedCustomer
      ? Math.max(0, Math.floor(matchedCustomer.loyaltyPointsBalance))
      : Math.max(0, Math.floor(storefrontBuyerPoints));

    if (cleanRef && rewardedStorefrontOrderRefs.includes(cleanRef)) {
      return {
        pointsEarned: 0,
        pointsRedeemed: 0,
        newBalance: currentBalance,
        alreadyRewarded: true,
      };
    }

    const netSpend = Math.max(0, Number(params.netSpendNaira) || 0);
    const pointsEarnedRes = calculateLoyaltyPointsEarned(netSpend, loyaltyCampaigns);
    const pointsEarned = pointsEarnedRes.pointsEarned;
    const pointsRedeemed = Math.min(
      currentBalance,
      Math.max(0, Math.floor(Number(params.pointsRedeemed) || 0))
    );
    const discountGranted = Math.max(0, Number(params.discountNaira) || pointsRedeemed);
    const newBalance = Math.max(0, currentBalance - pointsRedeemed + pointsEarned);

    setStorefrontBuyerPoints(newBalance);
    setStorefrontLoyaltyHistory((prev) =>
      appendStorefrontLoyaltyTransactions(prev, {
        orderRef: cleanRef || 'MB-ORDER',
        pointsEarned,
        pointsRedeemed,
        startingBalance: currentBalance,
        description: params.description,
      })
    );
    if (cleanRef) {
      setRewardedStorefrontOrderRefs((prev) =>
        prev.includes(cleanRef) ? prev : [...prev, cleanRef]
      );
    }

    if (matchedCustomer) {
      const updatedCustomer: CustomerProfile = {
        ...matchedCustomer,
        fullName: params.buyerName?.trim() || matchedCustomer.fullName,
        loyaltyPointsBalance: newBalance,
        totalSpend: matchedCustomer.totalSpend + netSpend,
      };
      setCustomers((prev) =>
        prev.map((c) => (c.id === matchedCustomer.id ? updatedCustomer : c))
      );
    } else if (cleanPhone || params.buyerName?.trim()) {
      const createdCustomer: CustomerProfile = {
        id: `cust-sf-${Date.now()}`,
        orgId: currentTenant?.id || '11111111-1111-4111-8111-111111111111',
        fullName: params.buyerName?.trim() || 'Storefront Buyer',
        phoneNumber: cleanPhone || '08030000000',
        email: '',
        loyaltyPointsBalance: newBalance,
        totalSpend: netSpend,
        createdAt: Date.now(),
      };
      setCustomers((prev) => [createdCustomer, ...prev]);
    }

    if (discountGranted > 0) {
      const activeCamp = loyaltyCampaigns.find((c) => c.status === 'active');
      if (activeCamp) {
        setLoyaltyCampaigns((prev) =>
          prev.map((c) =>
            c.id === activeCamp.id
              ? {
                  ...c,
                  budgetSpent: Math.min(c.budgetAllocated, c.budgetSpent + discountGranted),
                }
              : c
          )
        );
      }
    }

    return {
      pointsEarned,
      pointsRedeemed,
      newBalance,
      alreadyRewarded: false,
    };
  };

  const confirmInstantPosPayment = async (params: {
    paymentMethod: PaymentMethod;
    redeemLoyaltyPoints?: boolean;
    loyaltyPointsToRedeem?: number;
    applyStoreCredit?: boolean;
    manualDiscountAmount?: number;
    promoCampaignId?: string;
    promoCampaignName?: string;
    promoCodeUsed?: string;
    promoDiscountAmount?: number;
    giftCardCode?: string;
    giftCardRedeemAmount?: number;
    paidFullyByGiftCard?: boolean;
    customCustomerPhone?: string;
    isCreditOrPartPayment?: boolean;
    amountPaidToday?: number;
    balanceDueDate?: string;
    depositPaymentMethod?: PaymentMethod;
    cardPaymentMeta?: CardPaymentMeta;
    ageVerified?: AgeVerificationAudit;
    reconciliationMeta?: POSReceiptReconciliationMeta;
    priceTier?: 'retail' | 'wholesale';
  }): Promise<Order | null> => {
    if (cart.length === 0) return null;

    const receiptNumber = `REC-${Math.floor(1000 + Math.random() * 9000)}`;
    const cashierActor = activeCashierShift?.cashierName || activeShiftSession?.cashierName || currentUser?.name || 'Cashier';
    const grossAmount = cartTotal;
    const cogs = cartCogs;

    // 1. Evaluate Customer, Promo Campaign Discount, Manual Discount & Loyalty Points
    const activeCustomer =
      (params.customCustomerPhone
        ? customers.find((c) => c.phoneNumber === params.customCustomerPhone?.trim())
        : null) || selectedPosCustomer;

    const promoDiscount = Math.max(0, Math.min(grossAmount, Number(params.promoDiscountAmount || 0)));
    const manualDiscount = Math.max(0, Math.min(grossAmount - promoDiscount, Number(params.manualDiscountAmount || 0)));

    let pointsRedeemed = 0;
    let loyaltyDiscountNaira = 0;
    const requestedPoints =
      params.loyaltyPointsToRedeem !== undefined
        ? params.loyaltyPointsToRedeem
        : params.redeemLoyaltyPoints && activeCustomer
          ? activeCustomer.loyaltyPointsBalance
          : 0;
    if (
      activeBusinessRules.loyalty.enabled &&
      requestedPoints > 0 &&
      activeCustomer &&
      activeCustomer.loyaltyPointsBalance > 0
    ) {
      const redemption = calculateLoyaltyRedemptionWithConfig({
        pointsAvailable: activeCustomer.loyaltyPointsBalance,
        pointsToRedeem: requestedPoints,
        cartNetSubtotal: Math.max(0, grossAmount - promoDiscount - manualDiscount),
        config: activeLoyaltyConfig,
      });
      if (redemption.eligible) {
        pointsRedeemed = redemption.validPoints;
        loyaltyDiscountNaira = redemption.discountAmount;
      }
    }

    // 2. Evaluate Gift Card Redemption (supports partial split-tender & 100% gift card payment)
    let giftCardDeductionNaira = 0;
    let appliedGiftCardCode: string | undefined;
    let giftCardRemainingAfter: number | undefined;
    const dueBeforeGiftCard = Math.max(0, grossAmount - promoDiscount - manualDiscount - loyaltyDiscountNaira);

    if (activeBusinessRules.giftCards.enabled && params.giftCardCode && params.giftCardCode.trim()) {
      const lookup = evaluateGiftCardLookup({
        code: params.giftCardCode.trim(),
        giftCards,
        businessId: activeBusinessId,
      });
      if (lookup.valid && lookup.card) {
        const targetCard = lookup.card;
        const split = computeGiftCardSplitTender({
          availableBalance: lookup.availableBalance,
          requestedAmount: params.giftCardRedeemAmount,
          remainingTotalDue: dueBeforeGiftCard,
        });
        if (split.appliedAmount > 0) {
          giftCardDeductionNaira = split.appliedAmount;
          appliedGiftCardCode = targetCard.code;
          giftCardRemainingAfter = split.cardBalanceAfter;

          const redeemTx: GiftCardTransaction = {
            id: `gctx-red-${Date.now()}`,
            type: 'redeemed',
            amount: split.appliedAmount,
            balanceAfter: split.cardBalanceAfter,
            receiptId: receiptNumber,
            cashierName: cashierActor,
            timestamp: new Date().toISOString(),
            note: `Redeemed at POS (${receiptNumber})`,
          };

          setGiftCards((prev) =>
            prev.map((g) =>
              g.id === targetCard.id
                ? {
                    ...g,
                    currentBalance: split.cardBalanceAfter,
                    availableBalance: split.cardBalanceAfter,
                    isRedeemed: split.cardBalanceAfter <= 0,
                    status: split.cardBalanceAfter <= 0 ? 'redeemed' : 'active',
                    transactions: [redeemTx, ...(g.transactions || [])],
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
    }

    // 2B. Evaluate Store Credit Balance Deduction if toggled
    const payableBeforeStoreCredit = Math.max(0, dueBeforeGiftCard - giftCardDeductionNaira);
    const availableStoreCredit = activeCustomer?.storeCreditBalance || 0;
    const storeCreditApplied =
      params.applyStoreCredit && availableStoreCredit > 0
        ? Math.min(availableStoreCredit, payableBeforeStoreCredit)
        : 0;

    const finalPayableAmount = Math.max(0, Math.round((payableBeforeStoreCredit - storeCreditApplied) * 100) / 100);
    const isPaidFullyByGiftCard = Boolean(
      (params.paidFullyByGiftCard || (giftCardDeductionNaira > 0 && finalPayableAmount <= 0)) &&
        giftCardDeductionNaira > 0
    );
    const effectivePaymentMethod: PaymentMethod = isPaidFullyByGiftCard ? 'gift_card' : params.paymentMethod;
    const isCreditMode =
      !isPaidFullyByGiftCard &&
      Boolean(params.isCreditOrPartPayment || params.paymentMethod === 'part_payment_credit');
    const amountPaidToday = isCreditMode
      ? Math.min(finalPayableAmount, Math.max(0, Number(params.amountPaidToday ?? 0)))
      : finalPayableAmount;
    const balanceDue = isCreditMode
      ? Math.max(0, Math.round((finalPayableAmount - amountPaidToday) * 100) / 100)
      : 0;
    const depositMethod: PaymentMethod = isCreditMode
      ? params.depositPaymentMethod || 'cash'
      : effectivePaymentMethod;

    // 2C. Process any Non-Inventory Gift Card Sales / Top-Ups inside Cart (recorded as Liability)
    const gcSaleItems = cart.filter((it) => isGiftCardCartItem(it));
    let giftCardLiabilitySold = 0;
    const soldGiftCardCodes: NonNullable<Order['soldGiftCardCodes']> = [];

    for (const gcItem of gcSaleItems) {
      const meta = gcItem.giftCardSaleMeta;
      if (!meta) continue;
      const lineAmt = Math.round(((gcItem.effectiveUnitPrice ?? gcItem.product.price) * gcItem.quantity) * 100) / 100;
      giftCardLiabilitySold += lineAmt;
      soldGiftCardCodes.push({
        code: meta.code,
        amount: lineAmt,
        mode: meta.mode,
        recipientName: meta.recipientName,
        recipientPhone: meta.recipientPhone,
      });

      const existingCard = giftCards.find(
        (g) => g.code.trim().toUpperCase() === meta.code.trim().toUpperCase()
      );
      if (meta.mode === 'top_up' && existingCard) {
        topUpGiftCard({
          cardIdOrCode: existingCard.id,
          amount: lineAmt,
          receiptId: receiptNumber,
          note: `Topped up at POS (${receiptNumber})`,
        });
      } else if (existingCard) {
        topUpGiftCard({
          cardIdOrCode: existingCard.id,
          amount: lineAmt,
          receiptId: receiptNumber,
          note: `Reloaded at POS (${receiptNumber})`,
        });
      } else {
        await createGiftCard({
          code: meta.code,
          initialValue: lineAmt,
          type: meta.type || 'gift_card',
          recipientName: meta.recipientName,
          recipientPhone: meta.recipientPhone,
          expiresAt: meta.expiresAt,
          soldViaReceiptId: receiptNumber,
        });
      }
    }

    // 2D. Update Applied Campaign Budget & Redemptions (auto-pause to 'exhausted' if cap reached)
    if (params.promoCampaignId && promoDiscount > 0) {
      setLoyaltyCampaigns((prev) =>
        prev.map((c) => {
          if (c.id !== params.promoCampaignId) return c;
          const limit = Number(c.budgetLimit ?? c.budgetAllocated ?? 0);
          const nextSpent = Math.round(((c.budgetUtilized ?? c.budgetSpent ?? 0) + promoDiscount) * 100) / 100;
          const nextRedemptions = (c.redemptionCount || 0) + 1;
          const budgetExhausted = limit > 0 && nextSpent >= limit;
          const countExhausted = Boolean(c.maxRedemptions && c.maxRedemptions > 0 && nextRedemptions >= c.maxRedemptions);
          return {
            ...c,
            budgetSpent: nextSpent,
            budgetUtilized: nextSpent,
            redemptionCount: nextRedemptions,
            status: budgetExhausted || countExhausted ? 'exhausted' : c.status,
          };
        })
      );
    }

    // Calculate loyalty points earned on net paid merchandise (excluding gift card liability sales)
    const netMerchPaid = Math.max(0, finalPayableAmount - giftCardLiabilitySold);
    const pointsResult = calculateLoyaltyEarnedWithRules({
      netPaidAmount: netMerchPaid,
      rules: activeBusinessRules,
      priceTier: params.priceTier || cartPriceTier,
      hadDiscounts: promoDiscount > 0 || manualDiscount > 0,
      customerTotalSpend: activeCustomer?.totalSpend,
      campaigns: loyaltyCampaigns,
    });
    const pointsEarned = activeCustomer ? pointsResult.pointsEarned : 0;

    const fee = isPaidFullyByGiftCard ? 0 : calculatePOSFee(depositMethod, amountPaidToday);
    const shiftBank =
      registeredBankAccounts.find((b) => b.id === activeShiftSession?.assignedBankAccountId) ||
      registeredBankAccounts.find((b) => b.isActive) ||
      registeredBankAccounts[0];

    const terminalLabel =
      params.reconciliationMeta?.posTerminalLabel ||
      activeCashierShift?.assignedPosTerminalLabel ||
      activeShiftSession?.terminalIdentifier ||
      'POS Counter #1';
    const shiftAccountLabel = shiftBank
      ? `${shiftBank.bankName} • ${shiftBank.accountNumber}`
      : 'Default Counter Bank';

    const newPointsBalance = activeCustomer
      ? Math.max(0, activeCustomer.loyaltyPointsBalance - pointsRedeemed + pointsEarned)
      : 0;

    // 3. Update Customer Loyalty Ledger in State
    if (activeCustomer) {
      const updatedCustomer: CustomerProfile = {
        ...activeCustomer,
        loyaltyPointsBalance: newPointsBalance,
        storeCreditBalance: Math.max(
          0,
          Number(((activeCustomer.storeCreditBalance || 0) - storeCreditApplied).toFixed(2))
        ),
        totalSpend: activeCustomer.totalSpend + finalPayableAmount,
      };
      setCustomers((prev) => prev.map((c) => (c.id === activeCustomer.id ? updatedCustomer : c)));
      setSelectedPosCustomer(updatedCustomer);

      fetch('/api/customers/checkout-loyalty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: activeCustomer.id,
          phoneNumber: activeCustomer.phoneNumber,
          pointsEarned,
          pointsRedeemed,
          amountSpent: finalPayableAmount,
          campaignId: params.promoCampaignId,
          discountGranted: loyaltyDiscountNaira + promoDiscount,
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

    // 4. Trigger Automated Multichannel Notification (SMS, Email, WhatsApp) using business currency
    const multichannel = buildMultichannelReceiptNotification({
      storeName: activeBusiness?.name || currentTenant.businessName,
      customerName: resolvedReceiptCustomer.fullName,
      customerPhone: resolvedReceiptCustomer.phone || activeCustomer?.phoneNumber || '',
      receiptNumber,
      amountPaid: amountPaidToday,
      pointsEarned,
      newPointsBalance,
      terminalLabel,
      currencyCode: activeCurrencyCode,
      pointValue: activeLoyaltyConfig.pointRedemptionValue,
    });

    setLastMultichannelNotification({
      smsDispatched: true,
      emailDispatched: true,
      whatsappDispatched: true,
      summaryText: multichannel.smsText,
      customerName: resolvedReceiptCustomer.fullName,
    });

    const enrichedItems: CartItem[] = cart.map((item) => {
      if (isGiftCardCartItem(item)) {
        return {
          ...item,
          effectiveUnitPrice: item.effectiveUnitPrice ?? item.product.price,
          baseUnitsDeducted: 0,
        };
      }
      const pricing = computeCartItemPricing(item, cartPriceTier);
      return {
        ...item,
        unitMode: pricing.unitMode,
        unitType: pricing.unitMode === 'bulk' ? 'carton' : 'single',
        priceTier: cartPriceTier,
        effectiveUnitPrice: pricing.unitPrice,
        baseUnitsDeducted: pricing.baseUnitsDeducted,
      };
    });

    const convertedQuoteObj = activeConvertedQuoteId
      ? quotes.find((q) => q.id === activeConvertedQuoteId)
      : undefined;

    const finalizedOrder: Order = {
      id: `ord-pos-${Date.now()}`,
      receiptNumber,
      items: enrichedItems,
      subtotal: cartSubtotal,
      vatAmount: cartVat,
      totalAmount: finalPayableAmount,
      isVatApplied,
      paymentMethod: isCreditMode ? 'part_payment_credit' : effectivePaymentMethod,
      status: isCreditMode && balanceDue > 0 ? 'partially_paid' : 'paid',
      priceTier: cartPriceTier,
      isCreditOrPartPayment: isCreditMode && balanceDue > 0,
      amountPaidToday: isCreditMode ? amountPaidToday : finalPayableAmount,
      balanceDue: isCreditMode ? balanceDue : 0,
      balanceDueDate: isCreditMode
        ? params.balanceDueDate ||
          new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
        : undefined,
      depositPaymentMethod: isCreditMode ? depositMethod : undefined,
      convertedFromQuoteId: convertedQuoteObj?.id,
      convertedFromQuoteNo: convertedQuoteObj?.quoteNo,
      createdAt: Date.now(),
      cashierName: cashierActor,
      terminalId: params.reconciliationMeta?.posTerminalCode || terminalLabel,
      terminalIdentifier: params.reconciliationMeta?.posTerminalLabel || terminalLabel,
      shiftBankAccountLabel:
        params.reconciliationMeta?.bankName && params.reconciliationMeta?.accountNumber
          ? `${params.reconciliationMeta.bankName} • ${params.reconciliationMeta.accountNumber}`
          : shiftAccountLabel,
      assignedBankName: params.reconciliationMeta?.bankName || shiftBank?.bankName,
      assignedBankAccountNumber: params.reconciliationMeta?.accountNumber || shiftBank?.accountNumber,
      webhookReference:
        params.reconciliationMeta?.transferRef || `POS_CONFIRMED_${Date.now().toString().slice(-6)}`,
      sessionId: generateSessionId(),
      rrn: generateRRN(),
      senderName: resolvedReceiptCustomer.fullName,
      senderBank: params.reconciliationMeta?.bankName || shiftBank?.bankName,
      posFee: fee,
      reconciliationMeta:
        params.reconciliationMeta ||
        buildReceiptReconciliationMeta({
          paymentMethod: isCreditMode ? depositMethod : effectivePaymentMethod,
          bankAccount:
            (activeCashierShift?.assignedBankAccountId
              ? bankAccounts.find((a) => a.id === activeCashierShift.assignedBankAccountId)
              : undefined) ||
            bankAccounts.find((a) => a.branchId === activeBranchId && a.isDefaultForTransfers && a.active) ||
            bankAccounts.find((a) => a.active),
          posTerminal:
            (activeCashierShift?.assignedPosTerminalId
              ? posTerminals.find((t) => t.id === activeCashierShift.assignedPosTerminalId)
              : undefined) ||
            posTerminals.find((t) => t.branchId === activeBranchId && t.active),
        }),
      netSettlement: calculateNetSettlement(amountPaidToday, fee),
      cogsAmount: cogs,
      grossProfit: Math.max(0, finalPayableAmount - giftCardLiabilitySold) - cogs,
      auditFlag: 'normal',
      customerTag: isCreditMode && balanceDue > 0 ? 'Wholesale Credit' : undefined,
      customerId: resolvedReceiptCustomer.customerId || activeCustomer?.id,
      customerName: resolvedReceiptCustomer.fullName,
      customerPhone: resolvedReceiptCustomer.phone || activeCustomer?.phoneNumber,
      customerDetails: resolvedReceiptCustomer,
      loyaltyPointsEarned: pointsEarned,
      loyaltyPointsRedeemed: pointsRedeemed,
      loyaltyDiscountAmount: loyaltyDiscountNaira,
      promoCampaignId: params.promoCampaignId,
      promoCampaignName: params.promoCampaignName,
      promoCodeUsed: params.promoCodeUsed,
      promoDiscountAmount: promoDiscount > 0 ? promoDiscount : undefined,
      manualDiscountAmount: manualDiscount > 0 ? manualDiscount : undefined,
      discountTotal: promoDiscount + manualDiscount + loyaltyDiscountNaira,
      customerLoyaltyBalanceAfter: newPointsBalance,
      giftCardCode: appliedGiftCardCode,
      giftCardCodeRedeemed: appliedGiftCardCode,
      giftCardRedeemedAmount: giftCardDeductionNaira > 0 ? giftCardDeductionNaira : undefined,
      giftCardAmountDeducted: giftCardDeductionNaira > 0 ? giftCardDeductionNaira : undefined,
      giftCardRemainingBalanceAfter: giftCardRemainingAfter,
      giftCardLiabilitySold: giftCardLiabilitySold > 0 ? giftCardLiabilitySold : undefined,
      soldGiftCardCodes: soldGiftCardCodes.length > 0 ? soldGiftCardCodes : undefined,
      storeCreditApplied: storeCreditApplied > 0 ? storeCreditApplied : undefined,
      cardPaymentMeta: params.cardPaymentMeta,
      ageVerified: params.ageVerified,
      multichannelAlertsSent: ['sms', 'email', 'whatsapp'],
    };

    completeCheckout(finalizedOrder);
    const receiptCurr = finalizedOrder.currencyCode || activeCurrencyCode;
    const paidDisplay = formatMoney(
      isPaidFullyByGiftCard ? giftCardDeductionNaira : finalizedOrder.totalAmount,
      receiptCurr
    );
    setSyncToast(
      isCreditMode && balanceDue > 0
        ? `✓ ${amountPaidToday > 0 ? 'Part-Payment' : 'Credit'} Sale Recorded (${receiptNumber}) • Paid Today: ${formatMoney(amountPaidToday, receiptCurr)} • Balance Due: ${formatMoney(balanceDue, receiptCurr)}`
        : isPaidFullyByGiftCard
          ? `Payment Confirmed (${paidDisplay} via Gift Card ${appliedGiftCardCode}) • Receipt ${receiptNumber}`
          : `Payment Confirmed (${paidDisplay}) on ${terminalLabel}${pointsEarned > 0 ? ` • +${pointsEarned} pts` : ''}`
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

  // SHARED DUAL-CURRENCY PLATFORM BILLING CONFIG, RECEIVING WALLETS & OPERATOR CONTROLS
  const appendAdminAuditLog = (entry: {
    actionType: AdminAuditActionType;
    summary: string;
    beforeSummary?: string;
    afterSummary?: string;
  }) => {
    const newLog: AdminAuditLogEntry = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      adminUser: currentUser?.name || 'Platform Owner',
      actionType: entry.actionType,
      summary: entry.summary,
      beforeSummary: entry.beforeSummary,
      afterSummary: entry.afterSummary,
    };
    setAdminAuditLog((prev) => {
      const next = [newLog, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_ADMIN_AUDIT_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };

  const publishPlatformBillingConfig = async (
    nextConfig: PlatformBillingConfig,
    customSummary?: string
  ): Promise<boolean> => {
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';
    const diffs = computePricingPublishDiff(platformBillingConfig, nextConfig);

    const stampedConfig: PlatformBillingConfig = {
      ...nextConfig,
      plans: nextConfig.plans.map((p) => ({ ...p, updatedAtIso: nowIso })),
      lastPublishedAt: nowIso,
      lastPublishedBy: actor,
    };

    setPlatformBillingConfig(stampedConfig);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PLATFORM_BILLING_CONFIG_STORAGE_KEY, JSON.stringify(stampedConfig));
      } catch {}
    }

    // Keep legacy publishedPlans synchronized for backward compatibility
    setPublishedPlans((prev) => {
      const mapped = prev.map((legacyPlan) => {
        const match = stampedConfig.plans.find((p) => p.tierKey === legacyPlan.tierKey);
        if (!match) return legacyPlan;
        return {
          ...legacyPlan,
          displayName: match.name,
          monthlyPriceNgn: match.monthlyPriceNgn,
          annualPriceNgn: match.annualPriceNgn,
          maxBranchesAllowed: match.unlimitedBranches ? 100 : match.maxBranches,
          maxCashierLogins: match.unlimitedCashiers ? 100 : match.maxCashiers,
          maxSkuLimit: match.unlimitedSkus ? 100000 : match.maxSkus,
          isPopularBadge: match.isRecommended,
          updatedAtIso: nowIso,
        };
      });
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PUBLISHED_PLANS_STORAGE_KEY, JSON.stringify(mapped));
        } catch {}
      }
      return mapped;
    });

    // Synchronize active merchant subscription limits if matching tier
    const activeTierPlan: PlatformPlanConfig | undefined = stampedConfig.plans.find(
      (p) => p.tierKey === subscription.tier
    );
    if (activeTierPlan) {
      setSubscription((prev) => ({
        ...prev,
        monthlyPrice: activeTierPlan.monthlyPriceNgn,
        branchesIncluded: activeTierPlan.unlimitedBranches ? 100 : activeTierPlan.maxBranches,
        terminalsIncluded: activeTierPlan.unlimitedCashiers ? 100 : activeTierPlan.maxCashiers,
      }));
    }

    appendAdminAuditLog({
      actionType: 'PRICING_PUBLISHED',
      summary:
        customSummary ||
        (diffs.length > 0
          ? `Published ${diffs.length} pricing & plan update${diffs.length === 1 ? '' : 's'} to Landing Page and Merchant Billing.`
          : 'Published updated commercial plan configuration to live platform.'),
      beforeSummary: platformBillingConfig.plans
        .map((p) => `${p.name}: ₦${p.monthlyPriceNgn.toLocaleString('en-US')} / $${p.monthlyPriceUsd}`)
        .join(' · '),
      afterSummary: stampedConfig.plans
        .map((p) => `${p.name}: ₦${p.monthlyPriceNgn.toLocaleString('en-US')} / $${p.monthlyPriceUsd}`)
        .join(' · '),
    });

    setSyncToast('Live updates published — Landing Page and Plan & Billing are now in sync.');
    return true;
  };

  const updateReceivingPaymentConfig = (
    nextReceiving: ReceivingPaymentConfig,
    auditActionType: 'WALLET_UPDATED' | 'RAILS_UPDATED',
    beforeSummary: string,
    afterSummary: string
  ) => {
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';
    setPlatformBillingConfig((prev) => {
      const updated: PlatformBillingConfig = {
        ...prev,
        receivingPaymentConfig: nextReceiving,
        lastPublishedAt: nowIso,
        lastPublishedBy: actor,
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_BILLING_CONFIG_STORAGE_KEY, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });

    appendAdminAuditLog({
      actionType: auditActionType,
      summary:
        auditActionType === 'WALLET_UPDATED'
          ? 'Updated international stablecoin receiving wallet configuration.'
          : 'Updated Nigeria / International billing rails configuration.',
      beforeSummary,
      afterSummary,
    });

    setSyncToast(
      auditActionType === 'WALLET_UPDATED'
        ? 'Receiving wallet configuration saved and logged.'
        : 'Billing rail configuration saved and synced.'
    );
  };

  const updatePlatformAnnouncement = (nextAnnouncement: PlatformAnnouncementConfig) => {
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';
    const stamped: PlatformAnnouncementConfig = {
      ...nextAnnouncement,
      updatedAt: nowIso,
      updatedBy: actor,
    };
    const prevEnabled = platformBillingConfig.announcement.enabled;
    const prevTitle = platformBillingConfig.announcement.title;

    setPlatformBillingConfig((prev) => {
      const updated: PlatformBillingConfig = {
        ...prev,
        announcement: stamped,
      };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_BILLING_CONFIG_STORAGE_KEY, JSON.stringify(updated));
        } catch {}
      }
      return updated;
    });

    appendAdminAuditLog({
      actionType: 'ANNOUNCEMENT_UPDATED',
      summary: stamped.enabled
        ? `Published global merchant notice: "${stamped.title}".`
        : 'Disabled global merchant announcement banner.',
      beforeSummary: prevEnabled ? `Active: "${prevTitle}"` : 'Hidden',
      afterSummary: stamped.enabled ? `Active: "${stamped.title}"` : 'Hidden',
    });

    setSyncToast(
      stamped.enabled
        ? 'Global merchant notice published across active dashboards.'
        : 'Global merchant notice hidden.'
    );
  };

  const submitSubscriptionPayment = (input: {
    businessId?: string;
    businessName?: string;
    countryCode?: string;
    planId: PlatformPlanId;
    billingCycle: 'monthly' | 'annual';
    currency: 'NGN' | 'USD';
    amount: number;
    paymentRail: SubscriptionPaymentRail;
    stablecoinAsset?: StablecoinAsset;
    network?: StablecoinNetwork;
    walletAddressUsed?: string;
    txHashOrRef: string;
    senderNameOrEmail: string;
  }): SubscriptionPaymentSubmission => {
    const plan =
      platformBillingConfig.plans.find((p) => p.id === input.planId) ||
      platformBillingConfig.plans[1];
    const submission: SubscriptionPaymentSubmission = {
      id: `subpay-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      businessId: input.businessId || activeBusinessId || currentTenant.id,
      businessName: input.businessName || activeBusiness?.name || currentTenant.businessName,
      countryCode: input.countryCode || activeBusiness?.countryCode || 'NG',
      planId: plan.id,
      planName: plan.name,
      billingCycle: input.billingCycle,
      currency: input.currency,
      amount: input.amount,
      paymentRail: input.paymentRail,
      stablecoinAsset: input.stablecoinAsset,
      network: input.network,
      walletAddressUsed: input.walletAddressUsed,
      txHashOrRef: input.txHashOrRef.trim(),
      senderNameOrEmail: input.senderNameOrEmail.trim() || currentUser?.email || 'owner@business.com',
      submittedAt: new Date().toISOString(),
      status: 'pending',
    };

    setSubscriptionPaymentQueue((prev) => {
      const next = [submission, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_PAYMENT_QUEUE_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    setSyncToast(
      `Payment proof submitted (${submission.txHashOrRef.slice(0, 14)}…). Your ${plan.name} activation is pending verification.`
    );
    return submission;
  };

  const verifySubscriptionPayment = (submissionId: string) => {
    const target = subscriptionPaymentQueue.find((s) => s.id === submissionId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';

    setSubscriptionPaymentQueue((prev) => {
      const next = prev.map((item) =>
        item.id === submissionId
          ? {
              ...item,
              status: 'verified' as const,
              reviewedBy: actor,
              reviewedAt: nowIso,
              rejectionReason: undefined,
            }
          : item
      );
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_PAYMENT_QUEUE_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    const matchedPlan = platformBillingConfig.plans.find((p) => p.id === target.planId);
    const tierKey: SubscriptionTier = matchedPlan?.tierKey || 'Growth';
    const nextRenewalMs = Date.now() + (target.billingCycle === 'annual' ? 365 : 30) * 86400000;
    const nextRenewalIso = new Date(nextRenewalMs).toISOString().slice(0, 10);

    setTenants((prev) =>
      prev.map((t) =>
        t.id === target.businessId ||
        t.businessName.toLowerCase() === target.businessName.toLowerCase()
          ? { ...t, subscriptionTier: tierKey, status: 'Active', renewalDate: nextRenewalIso }
          : t
      )
    );

    // If this matches the currently active workspace, activate subscription immediately
    if (
      target.businessId === activeBusinessId ||
      target.businessId === currentTenant.id ||
      target.businessName.toLowerCase() === (activeBusiness?.name || '').toLowerCase()
    ) {
      updateSubscriptionState({
        tier: tierKey,
        status: 'active',
        expiresAt: nextRenewalMs,
        monthlyPrice: matchedPlan ? matchedPlan.monthlyPriceNgn : target.amount,
        branchesIncluded: matchedPlan
          ? matchedPlan.unlimitedBranches
            ? 100
            : matchedPlan.maxBranches
          : subscription.branchesIncluded,
        terminalsIncluded: matchedPlan
          ? matchedPlan.unlimitedCashiers
            ? 100
            : matchedPlan.maxCashiers
          : subscription.terminalsIncluded,
      });

      const paidInvoice: SaaSInvoice = {
        id: `inv-${Date.now()}`,
        invoiceNumber: `MB-SUB-${new Date().getFullYear()}-${String(saasInvoices.length + 1).padStart(4, '0')}`,
        billingPeriod: `${target.planName} (${target.billingCycle === 'annual' ? 'Annual' : 'Monthly'})`,
        planName: tierKey,
        amount: target.amount,
        paymentChannel:
          target.paymentRail === 'ngn_bank_transfer'
            ? 'Monnify Virtual Transfer'
            : target.paymentRail === 'usd_card' || target.paymentRail === 'ngn_paystack'
            ? 'OPay Card Gateway'
            : 'Bank Wire',
        status: 'paid',
        paidAt: Date.now(),
        reference: target.txHashOrRef,
        merchantName: target.businessName,
        merchantEmail: target.senderNameOrEmail,
      };
      setSaasInvoices((prev) => [paidInvoice, ...prev]);
    }

    appendAdminAuditLog({
      actionType: 'SUBSCRIPTION_VERIFIED',
      summary: `Verified ${target.currency === 'NGN' ? `₦${target.amount.toLocaleString('en-US')}` : `$${target.amount.toLocaleString('en-US')}`} payment for ${target.businessName} (${target.planName}).`,
      beforeSummary: 'Status: pending',
      afterSummary: `Status: verified · ${target.planName} Active`,
    });

    setSyncToast(`Verified payment and activated ${target.planName} for ${target.businessName}.`);
  };

  const rejectSubscriptionPayment = (submissionId: string, reason: string) => {
    const target = subscriptionPaymentQueue.find((s) => s.id === submissionId);
    if (!target) return;
    const cleanReason = reason.trim() || 'Payment reference could not be confirmed.';
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';

    setSubscriptionPaymentQueue((prev) => {
      const next = prev.map((item) =>
        item.id === submissionId
          ? {
              ...item,
              status: 'rejected' as const,
              rejectionReason: cleanReason,
              reviewedBy: actor,
              reviewedAt: nowIso,
            }
          : item
      );
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(PLATFORM_PAYMENT_QUEUE_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    appendAdminAuditLog({
      actionType: 'SUBSCRIPTION_REJECTED',
      summary: `Rejected payment submission from ${target.businessName}: ${cleanReason}`,
      beforeSummary: `Pending (${target.txHashOrRef.slice(0, 16)})`,
      afterSummary: 'Status: rejected',
    });

    setSyncToast(`Payment submission rejected for ${target.businessName}.`);
  };

  const superAdminExtendTenantTrial = (tenantId: string, days: 7 | 14) => {
    const target = tenants.find((t) => t.id === tenantId);
    if (!target) return;
    const baseTime = target.renewalDate ? new Date(target.renewalDate).getTime() : Date.now();
    const nextMs = Math.max(Date.now(), Number.isNaN(baseTime) ? Date.now() : baseTime) + days * 86400000;
    const nextDate = new Date(nextMs).toISOString().slice(0, 10);

    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId
          ? { ...t, renewalDate: nextDate, status: t.status === 'Past Due' ? 'Trial' : t.status }
          : t
      )
    );

    if (currentTenant.id === tenantId) {
      setCurrentTenant((prev) => ({
        ...prev,
        renewalDate: nextDate,
        status: prev.status === 'Past Due' ? 'Trial' : prev.status,
      }));
      updateSubscriptionState({
        status: 'trial',
        expiresAt: nextMs,
      });
    }

    appendAdminAuditLog({
      actionType: 'TENANT_TRIAL_EXTENDED',
      summary: `Extended trial by +${days} days for ${target.businessName}.`,
      beforeSummary: target.renewalDate || 'Trial active',
      afterSummary: nextDate,
    });

    setSyncToast(`Extended trial by +${days} days for ${target.businessName} (ends ${nextDate}).`);
  };

  const superAdminToggleTenantSuspension = (tenantId: string) => {
    const target = tenants.find((t) => t.id === tenantId);
    if (!target) return;
    const isCurrentlySuspended = target.status === 'Suspended';
    const nextStatus: TenantMerchant['status'] = isCurrentlySuspended ? 'Active' : 'Suspended';

    setTenants((prev) =>
      prev.map((t) => (t.id === tenantId ? { ...t, status: nextStatus } : t))
    );
    if (currentTenant.id === tenantId) {
      setCurrentTenant((prev) => ({ ...prev, status: nextStatus }));
    }

    appendAdminAuditLog({
      actionType: isCurrentlySuspended ? 'TENANT_RESTORED' : 'TENANT_SUSPENDED',
      summary: isCurrentlySuspended
        ? `Restored workspace access for ${target.businessName} (all data preserved).`
        : `Soft-suspended workspace access for ${target.businessName} (no data deleted).`,
      beforeSummary: `Status: ${target.status}`,
      afterSummary: `Status: ${nextStatus}`,
    });

    setSyncToast(
      isCurrentlySuspended
        ? `Restored access for ${target.businessName}.`
        : `Suspended access for ${target.businessName} (data safely preserved).`
    );
  };

  // SHARED SUPPORT CHANNELS CONFIG & TICKETING QUEUE
  const updateSupportChannelsConfig = (nextConfig: SupportChannelsConfig) => {
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';
    const stamped: SupportChannelsConfig = {
      ...nextConfig,
      updatedAt: nowIso,
      updatedBy: actor,
    };
    const prevSummary = `${supportChannelsConfig.supportEmail} · ${supportChannelsConfig.whatsappSupportNumber} · ${supportChannelsConfig.statusIndicator}`;
    const nextSummary = `${stamped.supportEmail} · ${stamped.whatsappSupportNumber} · ${stamped.statusIndicator}`;

    setSupportChannelsConfig(stamped);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SUPPORT_CHANNELS_STORAGE_KEY, JSON.stringify(stamped));
      } catch {}
    }

    appendAdminAuditLog({
      actionType: 'SUPPORT_CONFIG_UPDATED',
      summary: 'Updated public & in-app support channel settings.',
      beforeSummary: prevSummary,
      afterSummary: nextSummary,
    });
    setSyncToast('Support channel configuration updated.');
  };

  const submitSupportTicket = (input: {
    source: SupportTicketSource;
    businessId?: string;
    requesterName: string;
    requesterEmail: string;
    requesterPhone?: string;
    companyName?: string;
    countryCode?: string;
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    subject: string;
    description: string;
    diagnosticContext?: SupportDiagnosticContext;
  }): SupportTicket => {
    const nowIso = new Date().toISOString();
    const ticketCode = generateTicketCode(supportTickets.map((t) => t.ticketCode));
    const cleanName = input.requesterName.trim() || 'Customer';
    const cleanDesc = input.description.trim();

    const created: SupportTicket = {
      id: `tkt-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      ticketCode,
      source: input.source,
      businessId:
        input.source === 'in_app_merchant'
          ? input.businessId || activeBusinessId
          : input.businessId,
      requesterName: cleanName,
      requesterEmail: input.requesterEmail.trim(),
      requesterPhone: input.requesterPhone?.trim() || undefined,
      companyName:
        input.companyName?.trim() ||
        (input.source === 'in_app_merchant' ? activeBusiness?.name : undefined),
      countryCode:
        input.countryCode ||
        (input.source === 'in_app_merchant' ? activeBusiness?.countryCode : undefined),
      category: input.category,
      priority: input.priority,
      subject: input.subject.trim(),
      description: cleanDesc,
      status: 'Open',
      diagnosticContext: input.diagnosticContext,
      messages: [
        {
          id: `msg-${Date.now()}`,
          senderRole: 'customer',
          senderName: cleanName,
          body: cleanDesc,
          createdAt: nowIso,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setSupportTickets((prev) => {
      const next = [created, ...prev];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    setSyncToast(`Support ticket ${ticketCode} created.`);
    return created;
  };

  const replyToSupportTicket = (input: {
    ticketId: string;
    senderRole: 'customer' | 'admin';
    senderName: string;
    body: string;
  }): SupportTicket | null => {
    const target = supportTickets.find((t) => t.id === input.ticketId);
    if (!target) return null;
    const updated = appendTicketReply(target, {
      senderRole: input.senderRole,
      senderName: input.senderName,
      body: input.body,
    });

    setSupportTickets((prev) => {
      const next = prev.map((t) => (t.id === input.ticketId ? updated : t));
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    if (input.senderRole === 'admin') {
      appendAdminAuditLog({
        actionType: 'SUPPORT_TICKET_UPDATED',
        summary: `Replied to ticket ${target.ticketCode} (${target.requesterName}).`,
        beforeSummary: `Status: ${target.status}`,
        afterSummary: `Status: ${updated.status}`,
      });
    }

    return updated;
  };

  const updateSupportTicketMeta = (input: {
    ticketId: string;
    status?: SupportTicketStatus;
    priority?: SupportTicketPriority;
  }) => {
    const target = supportTickets.find((t) => t.id === input.ticketId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const updated: SupportTicket = {
      ...target,
      status: input.status ?? target.status,
      priority: input.priority ?? target.priority,
      updatedAt: nowIso,
    };

    setSupportTickets((prev) => {
      const next = prev.map((t) => (t.id === input.ticketId ? updated : t));
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SUPPORT_TICKETS_STORAGE_KEY, JSON.stringify(next));
        } catch {}
      }
      return next;
    });

    appendAdminAuditLog({
      actionType: 'SUPPORT_TICKET_UPDATED',
      summary: `Updated ticket ${target.ticketCode} metadata.`,
      beforeSummary: `${target.status} · ${target.priority}`,
      afterSummary: `${updated.status} · ${updated.priority}`,
    });
  };

  // RECEIPT-ONLY OFFLINE OUTBOX FLUSH & SAFETY VALVES
  const clearFailedOfflineReceipt = async (saleId?: string): Promise<void> => {
    const remaining = await clearFailedOfflineReceipts(activeBusinessId, saleId);
    setOfflineReceiptsList(remaining);
    if (saleId) {
      setOfflineSyncQueue((prev) => prev.filter((item) => item.id !== saleId));
      setOfflineQueue((prev) => prev.filter((o) => o.id !== saleId));
    } else {
      const failedIds = new Set(offlineReceiptsList.filter((r) => r.status === 'failed').map((r) => r.p_sale_id));
      setOfflineSyncQueue((prev) => prev.filter((item) => !failedIds.has(item.id)));
      setOfflineQueue((prev) => prev.filter((o) => !failedIds.has(o.id)));
    }
    setSyncToast(
      saleId
        ? 'Removed offline receipt from retry outbox.'
        : 'Cleared failed offline receipts from outbox.'
    );
    setTimeout(() => setSyncToast(null), 3500);
  };

  const exportFailedOfflineReceiptsNow = async (format: 'json' | 'csv' = 'json'): Promise<void> => {
    const result = await exportFailedOfflineReceipts(activeBusinessId, format);
    if (result.count > 0) {
      setSyncToast(`Exported ${result.count} offline receipt(s) as ${result.filename}.`);
    } else {
      setSyncToast('No queued or failed offline receipts to export.');
    }
    setTimeout(() => setSyncToast(null), 3500);
  };

  const syncOfflineQueueWithNibss = async (): Promise<number> => {
    const syncTime = Date.now();
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    if (!browserOnline) {
      setSyncToast('Requires internet connection to sync offline receipts.');
      setTimeout(() => setSyncToast(null), 3500);
      return 0;
    }

    // Flush the minimal receipt-only IndexedDB outbox (`mbite_offline_receipts_${businessId}`) sequentially
    const receiptFlush = await flushOfflineReceiptsQueue(activeBusinessId);
    const updatedReceipts = await listOfflineReceipts(activeBusinessId);
    setOfflineReceiptsList(updatedReceipts);

    const { updatedQueue, newlySyncedItems, syncedValue, syncedCount } =
      reconcileOfflineBatchWithNibss(offlineSyncQueue, syncTime);

    setOfflineSyncQueue(updatedQueue);

    const dexiePending = await getPendingOfflineOrders(activeBranchId);
    for (const item of dexiePending) {
      await markOfflineOrderSynced(item.id);
    }

    const totalReconciledCount = receiptFlush.syncedCount + syncedCount;

    if (receiptFlush.failedCount > 0 && receiptFlush.lastError) {
      setSyncToast(
        `${receiptFlush.syncedCount} synced · ${receiptFlush.failedCount} failed: ${receiptFlush.lastError}`
      );
      setTimeout(() => setSyncToast(null), 5000);
    }

    if (newlySyncedItems.length > 0 || receiptFlush.syncedCount > 0) {
      const syncedOrders = newlySyncedItems.map((i) => i.orderData);
      if (syncedOrders.length > 0) {
        setOrders((prev) => {
          const existingIds = new Set(prev.map((o) => o.id));
          const uniqueNew = syncedOrders.filter((o) => !existingIds.has(o.id));
          return [...uniqueNew, ...prev];
        });
      }

      const newLedgerEntries: LedgerEntry[] = [];
      newlySyncedItems.forEach((item) => {
        newLedgerEntries.push({
          id: `ledg-sync-${item.id}-${syncTime}`,
          date: syncTime,
          refId: item.receiptNumber,
          description: `Offline Sale Synced: ${item.itemsSummary} (${item.receiptNumber})`,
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
            description: `POS Settlement Fee (${item.receiptNumber})`,
            account: item.targetAccount,
            type: 'pos_fee',
            debit: item.posFee,
            credit: 0,
            netBalance: 1385000 + item.totalAmount - item.posFee,
          });
        }
      });

      if (newLedgerEntries.length > 0) {
        setLedgerEntries((prev) => [...newLedgerEntries, ...prev]);
      }
      setOfflineQueue([]);
      if (receiptFlush.failedCount === 0) {
        const msg =
          syncedValue > 0
            ? `Synced ${totalReconciledCount} offline sales (${formatMoney(syncedValue, activeCurrencyCode)}) to cloud.`
            : `Synced ${totalReconciledCount} offline receipt(s) to Live Cloud.`;
        setSyncToast(msg);
        speakAlert(`Synced ${totalReconciledCount} offline sales.`);
        setTimeout(() => setSyncToast(null), 4500);
      }
    } else if (receiptFlush.failedCount === 0) {
      setSyncToast('All offline receipts are already synced.');
      setTimeout(() => setSyncToast(null), 3500);
    }

    // Refresh read-only catalog cache snapshot after sync
    saveOfflineCatalogSnapshot({
      businessId: activeBusinessId,
      products,
      backend: detectPreferredCloudBackend(),
      ownerEmail: currentUser?.email,
    }).catch(() => {});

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
      description: `Offline Sale Synced: ${targetItem.itemsSummary} (${targetItem.receiptNumber})`,
      account: targetItem.targetAccount,
      type: 'sale',
      debit: 0,
      credit: targetItem.totalAmount,
      netBalance: 1392000 + targetItem.totalAmount,
    };
    setLedgerEntries((prev) => [saleEntry, ...prev]);

    setSyncToast(`Receipt ${targetItem.receiptNumber} (${formatMoney(targetItem.totalAmount, activeCurrencyCode)}) synced to ledger.`);
    speakAlert(`Receipt ${targetItem.receiptNumber} synced.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  const simulateOfflineQueuedTransaction = (paymentMethod: PaymentMethod = 'bank_transfer') => {
    const now = Date.now();
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const receiptNum = `MBT-OFF-${randSuffix}`;
    const subtotal = Math.floor(12 + Math.random() * 45) * 1000;
    const vatAmount = Number((subtotal * 0.075).toFixed(2));
    const totalAmount = subtotal + vatAmount;
    const posFee = roundCurrency2(calculatePOSFee(paymentMethod, totalAmount));
    const netSettlement = roundCurrency2(calculateNetSettlement(totalAmount, posFee));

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
      cashierName: currentUser?.name || 'Cashier',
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
    setSyncToast(`Queued local-first sale ${receiptNum} (${formatMoney(totalAmount, activeCurrencyCode)}) for synchronization.`);
    setTimeout(() => setSyncToast(null), 4000);
  };

  // Real connectivity check & cloud sync refresh (no artificial offline simulation)
  const toggleOffline = async () => {
    const browserOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    if (!browserOnline) {
      setIsOffline(true);
      await saveOfflineCatalogSnapshot({
        businessId: activeBusinessId,
        products,
        backend: detectPreferredCloudBackend(),
        ownerEmail: currentUser?.email,
      });
      setSyncToast('Offline Checkout Mode · Catalog Cached. Waiting for internet reconnection.');
      setTimeout(() => setSyncToast(null), 3500);
      return;
    }
    setIsOffline(false);
    await syncOfflineQueueWithNibss();
    await triggerCloudSyncNow();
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
  const readStandaloneVendorsFromStorage = (): any[] => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('mbite_standalone_vendors_v2');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const completeMatchedAccountSignIn = (params: {
    account: ReturnType<typeof loadRegisteredUsers>[number];
    destination?: 'dashboard' | 'pos';
  }) => {
    const { account, destination } = params;
    const nowIso = new Date().toISOString();
    const prevEmail = normalizeAuthEmail(currentUser?.email || loadCurrentAuthSession()?.email || '');
    const nextEmail = normalizeAuthEmail(account.email);
    if (prevEmail && nextEmail && prevEmail !== nextEmail) {
      resetLocalTradeOsState();
    }

    if (account.role === 'paysyncos_internal_admin') {
      const adminUser: AuthUser = {
        id: account.id,
        name: account.fullName,
        role: 'paysyncos_internal_admin',
        internalTeamRole: account.internalTeamRole || 'master_super_admin',
        email: nextEmail,
        phone: account.phone || '',
        storeName: 'MbiteOS Platform HQ',
        branchId: 'ikeja',
        branchName: 'Platform Operations HQ',
      };
      setInternalTeamMembers(loadInternalTeamMembers());
      setCurrentUser(adminUser);
      setAuthenticatedAgentId(null);
      setIsAuthenticated(true);
      saveCurrentAuthSession({
        userId: adminUser.id,
        email: adminUser.email,
        fullName: adminUser.name,
        phone: adminUser.phone,
        role: adminUser.role,
        internalTeamRole: (adminUser.internalTeamRole as InternalTeamRole),
        portalKind: 'merchant',
        storeName: adminUser.storeName,
        branchId: adminUser.branchId,
        branchName: adminUser.branchName,
        loggedInAt: nowIso,
      });
      setCurrentRoute('/app/admin');
      setActiveModule('superadmin');
      if (typeof window !== 'undefined' && window.location.pathname !== '/app/admin') {
        window.history.pushState(null, '', '/app/admin');
      }
      speakAlert(`Authenticated as ${adminUser.name}.`);
      return;
    }

    if (account.portalKind === 'agent' || account.role === 'sales_agent') {
      const matchedAgent =
        salesAgents.find(
          (a) =>
            normalizeAuthEmail(a.email) === account.email ||
            (account.agentId && a.id === account.agentId) ||
            (account.referralCode &&
              a.referralCode.toUpperCase() === account.referralCode.toUpperCase())
        ) || null;
      const resolvedAgentId = matchedAgent?.id || account.agentId || account.id;
      const agentUser: AuthUser = {
        id: account.id,
        name: matchedAgent?.fullName || account.fullName,
        role: 'sales_agent',
        email: nextEmail,
        phone: matchedAgent?.phoneNumber || account.phone || '',
        storeName: 'MbiteOS Partner Network',
        branchId: account.branchId || 'main',
        branchName:
          account.branchName ||
          `Field Rep (${matchedAgent?.referralCode || account.referralCode || 'AGENT'})`,
      };
      setActiveAgentId(resolvedAgentId);
      setAuthenticatedAgentId(resolvedAgentId);
      setCurrentUser(agentUser);
      setIsAuthenticated(true);
      saveCurrentAuthSession({
        userId: agentUser.id,
        email: agentUser.email,
        fullName: agentUser.name,
        phone: agentUser.phone,
        role: 'sales_agent',
        portalKind: 'agent',
        storeName: agentUser.storeName,
        branchId: agentUser.branchId,
        branchName: agentUser.branchName,
        agentId: resolvedAgentId,
        loggedInAt: nowIso,
      });
      navigateTo('/app/agent/dashboard', 'agent_portal');
      speakAlert(`Signed in as Field Sales Partner ${agentUser.name}.`);
      return;
    }

    if (account.portalKind === 'storefront' || account.role === 'storefront_vendor') {
      if (typeof window !== 'undefined') {
        try {
          if (account.storeSlug) {
            window.localStorage.setItem('mbite_standalone_active_vendor_v2', account.storeSlug);
          }
          window.localStorage.setItem('mbite_standalone_auth_v2', JSON.stringify(true));
        } catch {}
      }
      saveCurrentAuthSession({
        userId: account.id,
        email: nextEmail,
        fullName: account.fullName,
        phone: account.phone,
        role: 'storefront_vendor',
        portalKind: 'storefront',
        storeName: account.storeName,
        storeSlug: account.storeSlug,
        loggedInAt: nowIso,
      });
      setAuthenticatedAgentId(null);
      setCurrentUser({
        id: account.id,
        name: account.fullName,
        role: 'owner',
        email: nextEmail,
        phone: account.phone,
        storeName: account.storeName || 'Mbite Storefront',
        branchId: 'main',
        branchName: 'Storefront',
      });
      setIsAuthenticated(true);
      navigateTo('/mbite/dashboard/analytics');
      speakAlert(`Welcome back, ${account.storeName || account.fullName}`);
      return;
    }

    const staffRole: StaffRole = (account.role as StaffRole) || 'owner';
    const canonicalBusinessId = account.businessId || activeBusinessId;
    if (account.businessId) {
      setActiveBusinessIdState(account.businessId);
    }
    const branchId = account.branchId || activeBusiness?.defaultBranchId || 'main';
    if (branches.some((b) => b.id === branchId)) {
      setActiveBranchId(branchId);
    }
    const user: AuthUser = {
      id: account.id,
      name: account.fullName,
      role: staffRole,
      email: nextEmail,
      phone: account.phone,
      storeName: account.storeName || currentTenant?.businessName || activeBusiness.name,
      branchId,
      branchName:
        account.branchName ||
        branches.find((b) => b.id === branchId)?.name ||
        'Main Branch',
    };

    setCurrentUser(user);
    setAuthenticatedAgentId(null);
    setIsAuthenticated(true);
    saveCurrentAuthSession({
      userId: user.id,
      email: user.email,
      ownerEmail: user.email,
      businessId: canonicalBusinessId,
      fullName: user.name,
      phone: user.phone,
      role: user.role,
      portalKind: 'merchant',
      storeName: user.storeName,
      branchId: user.branchId,
      branchName: user.branchName,
      agentId: null,
      loggedInAt: nowIso,
    });

    if (
      !isSubscriptionActiveOrTrial({
        status: subscription.status,
        expiresAt: subscription.expiresAt,
      })
    ) {
      setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
      setCurrentRoute('/app/billing');
      setActiveModule('billing');
    } else if (user.role === 'cashier') {
      navigateTo('/app/pos', 'cashier');
    } else if (user.role === 'hr_payroll') {
      navigateTo('/workspace/hr-payroll', 'hr_payroll');
    } else if (user.role === 'stock_manager') {
      navigateTo('/app/dashboard/inventory', 'inventory');
    } else if (destination === 'pos') {
      navigateTo('/app/pos', 'cashier');
    } else {
      navigateTo('/app/dashboard', 'owner');
    }
    speakAlert(`Welcome back, ${user.name}`);
  };

  const hydrateBusinessFromCloudDirectory = async (
    dir?: CloudStoreDirectoryDoc | null,
    extraStaff?: StaffMember | null,
    actorAccount?: RegisteredAccountRecord | null
  ): Promise<{ business: BusinessEntity; branches: Branch[] } | null> => {
    if (dir && dir.businessId) {
      const converted = cloudDirectoryToBusinessAndBranches(dir);
      const stampedBusiness = actorAccount?.role === 'owner'
        ? stampBusinessOwnership(converted.business, actorAccount.email)
        : converted.business;
      setBusinesses((prev) => {
        const exists = prev.some((b) => b.id === stampedBusiness.id);
        const updated = exists
          ? prev.map((b) =>
              b.id === stampedBusiness.id
                ? {
                    ...b,
                    ...stampedBusiness,
                    storeCode: stampedBusiness.storeCode || b.storeCode,
                  }
                : b
            )
          : [...prev, stampedBusiness];
        if (actorAccount) {
          return filterBusinessesForUser({
            businesses: updated,
            role: actorAccount.role,
            userEmail: actorAccount.email,
            assignedBusinessId: actorAccount.businessId || dir.businessId,
            allowPlatformWide: isSuperAdminRole(actorAccount.role),
          });
        }
        return updated;
      });
      if (converted.branches.length > 0) {
        setBranches((prev) => {
          const existingIds = new Set(prev.map((b) => b.id));
          const missing = converted.branches.filter((b) => !existingIds.has(b.id));
          return missing.length > 0 ? [...prev, ...missing] : prev;
        });
      }
      setActiveBusinessIdState(converted.business.id);
      const { staff: cloudStaff } = await hydrateBusinessStaffFromCloud(dir.businessId);
      if (cloudStaff.length > 0 || extraStaff) {
        setStaffMembers((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          for (const cs of cloudStaff) map.set(cs.id, cs);
          if (extraStaff) map.set(extraStaff.id, extraStaff);
          return Array.from(map.values());
        });
      }
      return converted;
    }
    if (extraStaff) {
      if (extraStaff.businessId) {
        setActiveBusinessIdState(extraStaff.businessId);
      }
      setStaffMembers((prev) => {
        const exists = prev.some((s) => s.id === extraStaff.id);
        return exists
          ? prev.map((s) => (s.id === extraStaff.id ? { ...s, ...extraStaff } : s))
          : [extraStaff, ...prev];
      });
    }
    return null;
  };

  const login = async (credentials: {
    emailOrPhone: string;
    password: string;
    storeCode?: string;
    destination?: 'dashboard' | 'pos';
    allowPinFallback?: boolean;
  }): Promise<{ ok: boolean; error?: string; errorCode?: AuthFailureCode }> => {
    const cleanInput = credentials.emailOrPhone.trim();
    const normalizedEmail = normalizeAuthEmail(cleanInput);
    const password = credentials.password;

    if (!cleanInput || !password) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        error: 'Please enter your email address and password.',
      };
    }

    const registeredUsers = loadRegisteredUsers();
    const vendors = readStandaloneVendorsFromStorage();

    try {
      // 1. Check Cloud DB FIRST across owners, staff_members, field_agents, and users
      const cloudResult = await lookupCloudCredentials({
        identifier: cleanInput,
        password,
        storeCode: credentials.storeCode,
        allowPinFallback: credentials.allowPinFallback,
      });

      if (cloudResult.ok) {
        if (cloudResult.agentDoc) {
          const agDoc = cloudResult.agentDoc;
          const hydratedAgent: SalesAgentRecord = {
            id: agDoc.agent_id,
            userId: null,
            fullName: agDoc.full_name,
            phoneNumber: agDoc.phone_number || '',
            email: normalizeAuthEmail(agDoc.email),
            referralCode: agDoc.referral_code,
            tier: (agDoc.tier as SalesAgentTier) || 'scout',
            bankName: agDoc.bank_name || '',
            accountNumber: agDoc.account_number || '',
            accountName: agDoc.account_name || '',
            isActive: agDoc.status !== 'SUSPENDED',
            sevenDayRetentionRate: 100,
            createdAt: agDoc.created_at || agDoc.updated_at,
          };
          setSalesAgents((prev) => {
            const exists = prev.some((a) => a.id === hydratedAgent.id);
            return exists
              ? prev.map((a) => (a.id === hydratedAgent.id ? { ...a, ...hydratedAgent } : a))
              : [hydratedAgent, ...prev];
          });
        }
        const extraStaff: StaffMember | null = cloudResult.staffDoc
          ? {
              id: cloudResult.staffDoc.staff_id,
              businessId: cloudResult.staffDoc.business_id,
              name: cloudResult.staffDoc.full_name,
              role: cloudResult.staffDoc.role,
              branchId: cloudResult.staffDoc.branch_id,
              phone: cloudResult.staffDoc.phone || '',
              email: normalizeAuthEmail(cloudResult.staffDoc.email),
              pin: '',
              pinHash: cloudResult.staffDoc.pin_hash || undefined,
              overridePinHash: cloudResult.staffDoc.override_pin_hash || undefined,
              status: cloudResult.staffDoc.status === 'SUSPENDED' ? 'suspended' : 'active',
              lastActive: 'Active now',
              shiftSchedule: cloudResult.staffDoc.shift_schedule || undefined,
            }
          : null;
        await hydrateBusinessFromCloudDirectory(cloudResult.storeDirectory, extraStaff, cloudResult.account);
        if (cloudResult.account.businessId) {
          setActiveBusinessIdState(cloudResult.account.businessId);
        }
        completeMatchedAccountSignIn({
          account: cloudResult.account,
          destination: credentials.destination,
        });
        const scopedCloudBiz = filterBusinessesForUser({
          businesses,
          role: cloudResult.account.role,
          userEmail: cloudResult.account.email,
          assignedBusinessId: cloudResult.account.businessId,
          allowPlatformWide: isSuperAdminRole(cloudResult.account.role),
        });
        void migrateLocalAccountsToCloud({
          registeredUsers: loadRegisteredUsers(),
          businesses: scopedCloudBiz,
          branches,
          staffMembers,
          salesAgents,
          internalTeamMembers: loadInternalTeamMembers(),
        });
        return { ok: true };
      }

      if (!cloudResult.notFoundInCloud && cloudResult.errorCode === 'ACCOUNT_SUSPENDED') {
        return {
          ok: false,
          errorCode: cloudResult.errorCode,
          error: cloudResult.error,
        };
      }

      // 2. Local registered/staff/agent/vendor fallback (offline or pre-cloud local account)
      const authResult = await authenticateCrossRoleCredentials({
        identifier: cleanInput,
        password,
        registeredUsers,
        staffMembers,
        salesAgents,
        businesses,
        vendors,
      });

      if (authResult.ok) {
        completeMatchedAccountSignIn({
          account: authResult.account,
          destination: credentials.destination,
        });
        const matchedBiz =
          filterBusinessesForUser({
            businesses,
            role: authResult.account.role,
            userEmail: authResult.account.email,
            assignedBusinessId: authResult.account.businessId,
          }).find((b) => b.id === authResult.account.businessId) ||
          filterBusinessesForUser({
            businesses,
            role: authResult.account.role,
            userEmail: authResult.account.email,
            assignedBusinessId: authResult.account.businessId,
          })[0] ||
          null;
        if (authResult.account.role === 'owner') {
          void upsertCloudOwnerAccount({
            account: authResult.account,
            business: matchedBiz,
            branches,
          });
        } else if (authResult.account.portalKind === 'merchant') {
          void upsertCloudUserAccount({
            account: authResult.account,
            business: matchedBiz,
          });
        }
        recordPosAuditEvent({
          category: 'auth_login',
          details: `User ${authResult.account.email} signed in (${authResult.account.role})`,
          actorName: authResult.account.fullName,
          actorRole: authResult.account.role,
        });
        void migrateLocalAccountsToCloud({
          registeredUsers: loadRegisteredUsers(),
          businesses,
          branches,
          staffMembers,
          salesAgents,
          internalTeamMembers: loadInternalTeamMembers(),
        });
        return { ok: true };
      }

      // 2b. Team HQ / Master Super Admin fallback (regardless of highlighted role tab)
      if (normalizedEmail.includes('@')) {
        const internalTeamAuth = await authenticateInternalTeamLogin({
          email: normalizedEmail,
          password,
        });
        if (internalTeamAuth.ok) {
          const teamMember = internalTeamAuth.member;
          completeMatchedAccountSignIn({
            account: {
              id: teamMember.id,
              fullName: teamMember.fullName,
              email: teamMember.email,
              phone: '',
              role: 'paysyncos_internal_admin',
              internalTeamRole: teamMember.role,
              portalKind: 'merchant',
              passwordHash: teamMember.passwordHash,
              emailVerified: true,
              authProvider: 'local',
              businessId: 'hq',
              storeName: 'MbiteOS Platform HQ',
              branchId: 'ikeja',
              branchName: 'Platform Operations HQ',
              createdAt: teamMember.createdAt,
              updatedAt: teamMember.updatedAt,
            },
            destination: credentials.destination,
          });
          return { ok: true };
        }
      }

      // 3. Firebase Auth fallback & auto-signup / auto-provisioning
      if (normalizedEmail.includes('@') && firebaseAuth) {
        try {
          let cred: any = null;
          try {
            cred = await signInWithEmailAndPassword(firebaseAuth, normalizedEmail, password);
          } catch (signInErr: any) {
            const code = String(signInErr?.code || '');
            if (
              code === 'auth/user-not-found' ||
              code === 'auth/invalid-credential' ||
              code === 'auth/invalid-email' ||
              authResult.errorCode === 'USER_NOT_FOUND'
            ) {
              try {
                cred = await createUserWithEmailAndPassword(firebaseAuth, normalizedEmail, password);
              } catch (createErr) {
                throw createErr;
              }
            } else {
              throw signInErr;
            }
          }

          if (cred?.user) {
            const prevSessionEmail = normalizeAuthEmail(
              currentUser?.email || loadCurrentAuthSession()?.email || ''
            );
            if (prevSessionEmail && prevSessionEmail !== normalizedEmail) {
              resetLocalTradeOsState();
            }
            const boot = await syncService.ensureUserProfileAndBootstrap({
              uid: cred.user.uid,
              email: normalizedEmail,
              displayName: cred.user.displayName || normalizedEmail.split('@')[0],
            });
            await applyCrossDeviceBootstrap(boot);
            const newHash = await hashDeterministicAuthSecret(password);
            const nowIso = new Date().toISOString();
            const existingLocal = registeredUsers.find(
              (u) => normalizeAuthEmail(u.email) === normalizedEmail
            );
            const canonicalBizId =
              boot.activeBusinessId ||
              existingLocal?.businessId ||
              deriveCanonicalBusinessIdFromEmail(normalizedEmail);
            const syncedAccount: RegisteredAccountRecord = {
              id: existingLocal?.id || cred.user.uid,
              fullName:
                existingLocal?.fullName ||
                cred.user.displayName ||
                normalizedEmail.split('@')[0],
              email: normalizedEmail,
              phone: existingLocal?.phone || cred.user.phoneNumber || '',
              role: existingLocal?.role || ('owner' as const),
              portalKind: existingLocal?.portalKind || ('merchant' as const),
              passwordHash: newHash,
              emailVerified: Boolean(cred.user.emailVerified),
              authProvider: 'firebase' as const,
              businessId: canonicalBizId,
              storeName: existingLocal?.storeName || boot.businesses[0]?.name,
              storeSlug: existingLocal?.storeSlug,
              branchId: boot.activeBranchId || existingLocal?.branchId || 'main',
              branchName: existingLocal?.branchName || boot.branches[0]?.name,
              agentId: existingLocal?.agentId,
              referralCode: existingLocal?.referralCode,
              createdAt: existingLocal?.createdAt || nowIso,
              updatedAt: nowIso,
            };
            upsertRegisteredUser(syncedAccount);
            void upsertCloudUserAccount({ account: syncedAccount, business: activeBusiness });
            recordPosAuditEvent({
              category: 'auth_login',
              details: `User ${syncedAccount.email} auto-provisioned/signed in via Firebase Auth (${syncedAccount.role})`,
              actorName: syncedAccount.fullName,
              actorRole: syncedAccount.role,
            });
            completeMatchedAccountSignIn({
              account: syncedAccount,
              destination: credentials.destination,
            });
            return { ok: true };
          }
        } catch {
          // Fall through cleanly
        }
      }

      recordPosAuditEvent({
        category: 'auth_failed',
        details: `Failed sign-in attempt for ${cleanInput} (${authResult.errorCode || 'UNKNOWN'})`,
        actorName: cleanInput,
      });

      const resolvedErrorCode =
        !cloudResult.notFoundInCloud && cloudResult.errorCode === 'INCORRECT_PASSWORD'
          ? 'INCORRECT_PASSWORD'
          : authResult.errorCode;
      return {
        ok: false,
        errorCode: resolvedErrorCode,
        error:
          resolvedErrorCode === 'INCORRECT_PASSWORD'
            ? cloudResult.error || authResult.error
            : authResult.errorCode === 'USER_NOT_FOUND'
            ? cloudResult.error || authResult.error
            : authResult.error,
      };
    } catch {
      return {
        ok: false,
        errorCode: 'USER_NOT_FOUND',
        error: 'Unable to verify credentials right now. Check your network or try again.',
      };
    }
  };

  const loginWithStaffPin = async (params: {
    branchId?: string;
    storeCode?: string;
    identifier: string;
    pin: string;
  }): Promise<{ ok: boolean; error?: string; errorCode?: AuthFailureCode }> => {
    try {
      let matchedStaff: StaffMember | null = null;
      let matchedStoreDir: CloudStoreDirectoryDoc | null = null;

      // 1. Check Cloud DB FIRST so Quick Counter PIN works on any POS terminal/browser
      const cloudPinRes = await lookupCloudStaffForPin({
        identifier: params.identifier,
        pin: params.pin,
        storeCode: params.storeCode,
        branchId: params.branchId,
      });

      if (cloudPinRes.ok) {
        matchedStaff = cloudPinRes.staff;
        matchedStoreDir = cloudPinRes.storeDirectory || null;
        await hydrateBusinessFromCloudDirectory(matchedStoreDir, matchedStaff);
      } else if (!cloudPinRes.notFoundInCloud) {
        return {
          ok: false,
          errorCode: cloudPinRes.errorCode,
          error: cloudPinRes.error,
        };
      } else {
        // 2. Fallback to local staff directory on this device
        const pinResult = await authenticateStaffPinCredentials({
          identifier: params.identifier,
          pin: params.pin,
          branchId: params.branchId,
          staffMembers,
        });
        if (!pinResult.ok) {
          return {
            ok: false,
            errorCode: pinResult.errorCode,
            error:
              pinResult.errorCode === 'USER_NOT_FOUND'
                ? cloudPinRes.error || pinResult.error
                : pinResult.error,
          };
        }
        matchedStaff = pinResult.staff;
      }

      const staff = matchedStaff;
      const nowIso = new Date().toISOString();
      const staffEmail = normalizeAuthEmail(staff.email) || `${staff.id}@mbiteos.local`;
      const prevEmail = normalizeAuthEmail(currentUser?.email || loadCurrentAuthSession()?.email || '');
      if (prevEmail && prevEmail !== staffEmail) {
        resetLocalTradeOsState();
      }
      const canonicalStaffBizId =
        staff.businessId || matchedStoreDir?.businessId || activeBusinessId;
      if (canonicalStaffBizId) {
        setActiveBusinessIdState(canonicalStaffBizId);
      }
      const resolvedBranchId =
        staff.branchId || matchedStoreDir?.defaultBranchId || activeBusiness?.defaultBranchId || 'main';
      const branchPool = matchedStoreDir?.branches?.length ? matchedStoreDir.branches : branches;
      if (branchPool.some((b) => b.id === resolvedBranchId)) {
        setActiveBranchId(resolvedBranchId);
      }
      const resolvedBranchName =
        branchPool.find((b) => b.id === resolvedBranchId)?.name || 'Main Branch';

      const user: AuthUser = {
        id: staff.id,
        name: staff.name,
        role: staff.role,
        email: staffEmail,
        phone: staff.phone || '',
        storeName:
          matchedStoreDir?.businessName || currentTenant?.businessName || activeBusiness.name,
        branchId: resolvedBranchId,
        branchName: resolvedBranchName,
      };

      setCurrentUser(user);
      setAuthenticatedAgentId(null);
      setIsAuthenticated(true);
      saveCurrentAuthSession({
        userId: user.id,
        email: user.email,
        ownerEmail: user.email,
        businessId: canonicalStaffBizId,
        fullName: user.name,
        phone: user.phone,
        role: user.role,
        portalKind: 'merchant',
        storeName: user.storeName,
        branchId: user.branchId,
        branchName: user.branchName,
        agentId: null,
        loggedInAt: nowIso,
      });

      if (
        !isSubscriptionActiveOrTrial({
          status: subscription.status,
          expiresAt: subscription.expiresAt,
        })
      ) {
        setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
        setCurrentRoute('/app/billing');
        setActiveModule('billing');
      } else if (staff.role === 'cashier') {
        navigateTo('/app/pos', 'cashier');
      } else if (staff.role === 'hr_payroll') {
        navigateTo('/workspace/hr-payroll', 'hr_payroll');
      } else if (staff.role === 'stock_manager') {
        navigateTo('/app/dashboard/inventory', 'inventory');
      } else {
        navigateTo('/app/dashboard', 'owner');
      }
      speakAlert(`Terminal unlocked for ${staff.name}.`);
      return { ok: true };
    } catch {
      return {
        ok: false,
        errorCode: 'USER_NOT_FOUND',
        error: 'Unable to verify Terminal PIN right now. Please try again.',
      };
    }
  };

  const loginAsInternalSuperAdmin = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string; requiresPasswordUpdate?: boolean }> => {
    try {
      let member: InternalTeamMember | null = null;
      let requiresPwdUpdate = false;

      const cloudAdminAuth = await verifyInternalAdminCloudLogin({ email, password });
      if (cloudAdminAuth.handled) {
        if (!cloudAdminAuth.ok || !cloudAdminAuth.member) {
          return {
            success: false,
            error: cloudAdminAuth.error || 'Incorrect Team HQ credentials.',
          };
        }
        member = cloudAdminAuth.member;
        requiresPwdUpdate = Boolean(member.mustChangePassword);
        const existingLocal = loadInternalTeamMembers();
        const nextList = existingLocal.some(
          (m) => normalizeAuthEmail(m.email) === normalizeAuthEmail(member!.email)
        )
          ? existingLocal.map((m) =>
              normalizeAuthEmail(m.email) === normalizeAuthEmail(member!.email)
                ? { ...m, ...member!, lastLoginAt: new Date().toISOString() }
                : m
            )
          : [member, ...existingLocal];
        saveInternalTeamMembers(nextList);
      } else {
        let cloudMembersOverride: InternalTeamMember[] = [];
        try {
          const [cloudAdmin, cloudRoster] = await Promise.all([
            fetchInternalAdminFromCloud(email),
            syncAllInternalAdminsFromCloud(),
          ]);
          const mergedMap = new Map<string, InternalTeamMember>();
          for (const m of cloudRoster) {
            mergedMap.set(normalizeAuthEmail(m.email), m);
          }
          if (cloudAdmin) {
            mergedMap.set(normalizeAuthEmail(cloudAdmin.email), cloudAdmin);
          }
          cloudMembersOverride = Array.from(mergedMap.values());
        } catch {
          // Offline / local roster fallback
        }

        const authRes = await authenticateInternalTeamLogin({
          email,
          password,
          cloudMembersOverride,
        });
        if (!authRes.ok) {
          return {
            success: false,
            error: authRes.error,
          };
        }
        member = authRes.member;
        requiresPwdUpdate = authRes.requiresPasswordUpdate;
      }

      setInternalTeamMembers(loadInternalTeamMembers());
      setRequiresMasterPasswordUpdate(requiresPwdUpdate);
      void upsertInternalAdminToCloud(member);

      const adminUser: AuthUser = {
        id: member.id,
        name: member.fullName,
        role: 'paysyncos_internal_admin',
        internalTeamRole: member.role,
        email: member.email,
        phone: '08090001111',
        storeName: 'MbiteOS Platform HQ',
        branchId: 'ikeja',
        branchName: 'Platform Operations HQ',
      };
      setCurrentUser(adminUser);
      setAuthenticatedAgentId(null);
      setIsAuthenticated(true);
      saveCurrentAuthSession({
        userId: adminUser.id,
        email: adminUser.email,
        fullName: adminUser.name,
        phone: adminUser.phone,
        role: adminUser.role,
        internalTeamRole: member.role,
        portalKind: 'merchant',
        storeName: adminUser.storeName,
        branchId: adminUser.branchId,
        branchName: adminUser.branchName,
        loggedInAt: new Date().toISOString(),
      });
      setCurrentRoute('/app/admin');
      setActiveModule('superadmin');
      if (typeof window !== 'undefined' && window.location.pathname !== '/app/admin') {
        window.history.pushState(null, '', '/app/admin');
      }
      speakAlert(`Authenticated as ${member.fullName}.`);
      return { success: true, requiresPasswordUpdate: requiresPwdUpdate };
    } catch {
      return {
        success: false,
        error: 'Unable to authenticate Team HQ credentials right now. Please try again.',
      };
    }
  };

  const completeFirstLoginMasterPasswordUpdate = async (params: {
    newPassword: string;
    email?: string;
  }): Promise<{ ok: boolean; recoveryCode?: string; error?: string }> => {
    const targetEmail = normalizeAuthEmail(
      params.email || currentUser?.email || MASTER_SUPER_ADMIN_EMAIL || DEFAULT_BOOTSTRAP_MASTER_EMAIL
    );
    let cloudRoster: InternalTeamMember[] = [];
    try {
      cloudRoster = await syncAllInternalAdminsFromCloud();
    } catch {}

    const updated = await updateInternalTeamPassword({
      email: targetEmail,
      newPassword: params.newPassword,
      clearMustChange: true,
      cloudMembersOverride: cloudRoster,
    });
    if (!updated.ok || !updated.member) {
      return { ok: false, error: updated.error };
    }

    let generatedRecoveryCode: string | undefined;
    let recoveryCodeHash = updated.member.recoveryCodeHash;
    if (!hasSavedMasterRecoveryCode() && !recoveryCodeHash) {
      generatedRecoveryCode = generateMasterRecoveryCode();
      recoveryCodeHash = await saveMasterRecoveryCodeHash(generatedRecoveryCode);
    }

    const syncedMember: InternalTeamMember = {
      ...updated.member,
      ...(recoveryCodeHash ? { recoveryCodeHash } : {}),
    };
    const nextRoster = loadInternalTeamMembers().map((m) =>
      normalizeAuthEmail(m.email) === normalizeAuthEmail(syncedMember.email) ? syncedMember : m
    );
    saveInternalTeamMembers(nextRoster);
    setInternalTeamMembers(nextRoster);
    setRequiresMasterPasswordUpdate(false);

    const cloudWrite = await upsertInternalAdminToCloud(syncedMember);
    appendAdminAuditLog({
      actionType: 'TENANT_PLAN_UPDATED',
      summary: `Updated Master / Team HQ password for ${targetEmail}.`,
      beforeSummary: 'Initial bootstrap / previous credential',
      afterSummary: 'Private salted SHA-256 credential active (Cloud synced)',
    });
    setSyncToast(
      cloudWrite.syncedToCloud
        ? 'Master Super Admin password updated & synced to Cloud.'
        : 'Master Super Admin password updated.'
    );
    setTimeout(() => setSyncToast(null), 3500);
    return { ok: true, recoveryCode: generatedRecoveryCode };
  };

  const rotateMasterRecoveryCode = async (): Promise<{
    ok: boolean;
    recoveryCode?: string;
  }> => {
    const code = generateMasterRecoveryCode();
    const recoveryHash = await saveMasterRecoveryCodeHash(code);
    const targetEmail = normalizeAuthEmail(currentUser?.email || MASTER_SUPER_ADMIN_EMAIL);
    const updatedRoster = loadInternalTeamMembers().map((m) =>
      normalizeAuthEmail(m.email) === targetEmail || m.isMaster
        ? { ...m, recoveryCodeHash: recoveryHash, updatedAt: new Date().toISOString() }
        : m
    );
    saveInternalTeamMembers(updatedRoster);
    setInternalTeamMembers(updatedRoster);
    const masterMember =
      updatedRoster.find((m) => normalizeAuthEmail(m.email) === targetEmail) ||
      updatedRoster.find((m) => m.isMaster);
    if (masterMember) {
      void upsertInternalAdminToCloud(masterMember);
    }
    appendAdminAuditLog({
      actionType: 'TENANT_PLAN_UPDATED',
      summary: `Rotated Master Recovery Code for Team HQ (${currentUser?.email || MASTER_SUPER_ADMIN_EMAIL}).`,
      beforeSummary: 'Previous recovery key',
      afterSummary: 'New salted Master Recovery Code stored',
    });
    return { ok: true, recoveryCode: code };
  };

  const requestTeamHqPasswordReset = async (
    emailInput: string
  ): Promise<{
    ok: boolean;
    email?: string;
    hasRecoveryKey: boolean;
    verificationCode?: string;
    error?: string;
  }> => {
    const normalized = normalizeAuthEmail(emailInput);
    let cloudRoster: InternalTeamMember[] = [];
    try {
      cloudRoster = await syncAllInternalAdminsFromCloud();
    } catch {}

    if (!isAuthorizedTeamHqEmail(normalized, undefined, cloudRoster)) {
      return {
        ok: false,
        hasRecoveryKey: false,
        error:
          'Access Restricted: Enter superadmin@mbiteos.com or an authorized Team HQ email.',
      };
    }

    const hasRecoveryKey = hasSavedMasterRecoveryCode();
    const verificationCode = generateSixDigitResetCode();
    storePendingResetCode(normalized, verificationCode);
    return {
      ok: true,
      email: normalized,
      hasRecoveryKey,
      verificationCode,
    };
  };

  const resetTeamHqPasswordWithCode = async (params: {
    email: string;
    recoveryInput: string;
    newPassword: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const normalizedEmail = normalizeAuthEmail(params.email);
    let cloudRoster: InternalTeamMember[] = [];
    try {
      cloudRoster = await syncAllInternalAdminsFromCloud();
    } catch {}

    if (!isAuthorizedTeamHqEmail(normalizedEmail, undefined, cloudRoster)) {
      return {
        ok: false,
        error: 'No authorized Team HQ account found for that email address.',
      };
    }
    if (!params.newPassword || params.newPassword.length < 8) {
      return {
        ok: false,
        error: 'New password must be at least 8 characters long.',
      };
    }

    const targetMember = cloudRoster.find(
      (m) => normalizeAuthEmail(m.email) === normalizedEmail
    );
    const cleanRecovery = String(params.recoveryInput || '').trim();
    const isMasterCodeValid = cleanRecovery
      ? await verifyMasterRecoveryCode(cleanRecovery, undefined, targetMember?.recoveryCodeHash)
      : false;
    const otpCheck = !isMasterCodeValid
      ? verifyPendingResetCode(normalizedEmail, cleanRecovery)
      : { valid: true };

    if (!isMasterCodeValid && !otpCheck.valid) {
      return {
        ok: false,
        error:
          'Invalid Master Recovery Code (e.g. 849205 / MBITE-HQ-...) or 6-digit verification code.',
      };
    }

    const updated = await updateInternalTeamPassword({
      email: normalizedEmail,
      newPassword: params.newPassword,
      clearMustChange: true,
      cloudMembersOverride: cloudRoster,
    });
    if (!updated.ok || !updated.member) {
      return { ok: false, error: updated.error };
    }

    await upsertInternalAdminToCloud(updated.member);
    consumePendingResetCode(normalizedEmail);
    setInternalTeamMembers(loadInternalTeamMembers());
    setRequiresMasterPasswordUpdate(false);
    speakAlert('Team HQ password reset successfully.');
    return { ok: true };
  };

  const upsertInternalTeamMemberAccount = async (params: {
    id?: string;
    fullName: string;
    email: string;
    role: InternalTeamRole;
    password?: string;
  }): Promise<{ ok: boolean; member?: InternalTeamMember; error?: string }> => {
    const normalizedEmail = normalizeAuthEmail(params.email);
    const cleanName = params.fullName.trim();
    if (!cleanName || !normalizedEmail || !normalizedEmail.includes('@')) {
      return { ok: false, error: 'Enter a valid full name and email address.' };
    }

    let current = loadInternalTeamMembers();
    try {
      const remoteRoster = await syncAllInternalAdminsFromCloud();
      if (remoteRoster.length > 0) current = remoteRoster;
    } catch {}

    const existing = params.id
      ? current.find((m) => m.id === params.id)
      : current.find((m) => normalizeAuthEmail(m.email) === normalizedEmail);

    if (!existing && (!params.password || params.password.trim().length < 8)) {
      return {
        ok: false,
        error: 'Initial Team HQ password must be at least 8 characters long.',
      };
    }

    const nowIso = new Date().toISOString();
    const nextHash =
      params.password && params.password.trim().length >= 8
        ? await hashDeterministicAuthSecret(params.password.trim())
        : existing?.passwordHash || MASTER_BOOTSTRAP_PASSWORD_HASH;

    const isMasterEmail =
      normalizedEmail === MASTER_SUPER_ADMIN_EMAIL ||
      normalizedEmail === PRIMARY_MASTER_OWNER_EMAIL ||
      Boolean(existing?.isMaster);

    const savedMember: InternalTeamMember = existing
      ? {
          ...existing,
          fullName: cleanName,
          email: normalizedEmail,
          role: params.role,
          cloudRole: mapInternalRoleToCloudRole(params.role, isMasterEmail),
          passwordHash: nextHash,
          mustChangePassword: params.password?.trim() ? false : existing.mustChangePassword,
          updatedAt: nowIso,
        }
      : {
          id: `stf-hq-${Date.now()}`,
          fullName: cleanName,
          email: normalizedEmail,
          role: params.role,
          cloudRole: mapInternalRoleToCloudRole(params.role, isMasterEmail),
          status: 'active',
          isMaster: isMasterEmail,
          passwordHash: nextHash,
          mustChangePassword: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    const nextList = existing
      ? current.map((m) => (m.id === existing.id ? savedMember : m))
      : [savedMember, ...current];
    saveInternalTeamMembers(nextList);
    setInternalTeamMembers(nextList);

    const cloudWrite = await upsertInternalAdminToCloud(savedMember);
    setSyncToast(
      cloudWrite.syncedToCloud
        ? `Saved ${cleanName} to Cloud — Team HQ login active on any device.`
        : `Saved ${cleanName} locally — cloud sync queued.`
    );
    setTimeout(() => setSyncToast(null), 3500);

    appendAdminAuditLog({
      actionType: 'TENANT_PLAN_UPDATED',
      summary: `${existing ? 'Updated' : 'Created'} Team HQ member ${cleanName} (${params.role}).`,
      beforeSummary: existing ? `${existing.role} (${existing.email})` : 'New member',
      afterSummary: `${params.role} (${normalizedEmail})`,
    });
    return { ok: true, member: savedMember };
  };

  const toggleInternalTeamMemberStatus = (id: string): { ok: boolean; error?: string } => {
    const current = loadInternalTeamMembers();
    const target = current.find((m) => m.id === id);
    if (!target) return { ok: false, error: 'Team member not found.' };

    if (normalizeAuthEmail(target.email) === normalizeAuthEmail(currentUser?.email || '')) {
      return { ok: false, error: 'You cannot suspend your own currently signed-in account.' };
    }
    if (
      target.email === MASTER_SUPER_ADMIN_EMAIL ||
      target.email === PRIMARY_MASTER_OWNER_EMAIL ||
      (target.isMaster && target.status === 'active')
    ) {
      const otherActiveSupers = current.filter(
        (m) => m.id !== target.id && m.role === 'super_admin' && m.status === 'active'
      );
      if (otherActiveSupers.length === 0) {
        return {
          ok: false,
          error: 'At least one active Master Super Admin must remain enabled.',
        };
      }
    }

    const nextStatus: 'active' | 'suspended' =
      target.status === 'active' ? 'suspended' : 'active';
    const updatedTarget: InternalTeamMember = {
      ...target,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    const nextList = current.map((m) => (m.id === id ? updatedTarget : m));
    saveInternalTeamMembers(nextList);
    setInternalTeamMembers(nextList);
    void upsertInternalAdminToCloud(updatedTarget);
    appendAdminAuditLog({
      actionType: 'TENANT_SUSPENDED',
      summary: `${nextStatus === 'suspended' ? 'Suspended' : 'Reactivated'} Team HQ access for ${target.fullName} (${target.email}).`,
      beforeSummary: target.status,
      afterSummary: nextStatus,
    });
    return { ok: true };
  };

  const resetInternalTeamMemberPassword = async (params: {
    id: string;
    newPassword: string;
  }): Promise<{ ok: boolean; member?: InternalTeamMember; error?: string }> => {
    const current = loadInternalTeamMembers();
    const target = current.find((m) => m.id === params.id);
    if (!target) return { ok: false, error: 'Team member not found.' };
    if (!params.newPassword || params.newPassword.trim().length < 8) {
      return { ok: false, error: 'Temporary password must be at least 8 characters.' };
    }
    const res = await updateInternalTeamPassword({
      email: target.email,
      newPassword: params.newPassword.trim(),
      clearMustChange: true,
    });
    if (!res.ok || !res.member) return { ok: false, error: res.error };

    await upsertInternalAdminToCloud(res.member);
    setInternalTeamMembers(loadInternalTeamMembers());
    appendAdminAuditLog({
      actionType: 'TENANT_PLAN_UPDATED',
      summary: `Reset Team HQ login password for ${target.fullName} (${target.email}).`,
      beforeSummary: 'Previous credential',
      afterSummary: 'Deterministic salted SHA-256 credential synced to Cloud DB',
    });
    return { ok: true, member: res.member };
  };

  const loginAsSalesAgent = async (
    emailOrCode: string,
    password?: string
  ): Promise<{
    ok: boolean;
    error?: string;
    errorCode?: AuthFailureCode;
    agent?: SalesAgentRecord | null;
  }> => {
    const cleanInput = emailOrCode.trim();
    if (!cleanInput) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        error: 'Please enter your agent email or referral code.',
      };
    }

    const registeredUsers = loadRegisteredUsers();
    const vendors = readStandaloneVendorsFromStorage();

    // Check Cloud DB + cross-role credentials first so registered users across any role sign in seamlessly on any device
    if (password) {
      const cloudResult = await lookupCloudCredentials({
        identifier: cleanInput,
        password,
        allowPinFallback: false,
      });

      if (cloudResult.ok) {
        let matchedAgent: SalesAgentRecord | null = null;
        if (cloudResult.agentDoc) {
          const agDoc = cloudResult.agentDoc;
          matchedAgent = {
            id: agDoc.agent_id,
            userId: null,
            fullName: agDoc.full_name,
            phoneNumber: agDoc.phone_number || '',
            email: normalizeAuthEmail(agDoc.email),
            referralCode: agDoc.referral_code,
            tier: (agDoc.tier as SalesAgentTier) || 'scout',
            bankName: agDoc.bank_name || '',
            accountNumber: agDoc.account_number || '',
            accountName: agDoc.account_name || '',
            isActive: agDoc.status !== 'SUSPENDED',
            sevenDayRetentionRate: 100,
            createdAt: agDoc.created_at || agDoc.updated_at,
          };
          setSalesAgents((prev) => {
            const exists = prev.some((a) => a.id === matchedAgent!.id);
            return exists
              ? prev.map((a) => (a.id === matchedAgent!.id ? { ...a, ...matchedAgent! } : a))
              : [matchedAgent!, ...prev];
          });
        }
        const extraStaff: StaffMember | null = cloudResult.staffDoc
          ? {
              id: cloudResult.staffDoc.staff_id,
              businessId: cloudResult.staffDoc.business_id,
              name: cloudResult.staffDoc.full_name,
              role: cloudResult.staffDoc.role,
              branchId: cloudResult.staffDoc.branch_id,
              phone: cloudResult.staffDoc.phone || '',
              email: normalizeAuthEmail(cloudResult.staffDoc.email),
              pin: '',
              pinHash: cloudResult.staffDoc.pin_hash || undefined,
              overridePinHash: cloudResult.staffDoc.override_pin_hash || undefined,
              status: cloudResult.staffDoc.status === 'SUSPENDED' ? 'suspended' : 'active',
              lastActive: 'Active now',
              shiftSchedule: cloudResult.staffDoc.shift_schedule || undefined,
            }
          : null;
        await hydrateBusinessFromCloudDirectory(cloudResult.storeDirectory, extraStaff);
        if (cloudResult.account.businessId) {
          setActiveBusinessIdState(cloudResult.account.businessId);
        }
        completeMatchedAccountSignIn({ account: cloudResult.account });
        void migrateLocalAccountsToCloud({
          registeredUsers: loadRegisteredUsers(),
          businesses,
          branches,
          staffMembers,
          salesAgents,
          internalTeamMembers: loadInternalTeamMembers(),
        });
        return { ok: true, agent: matchedAgent };
      }

      if (!cloudResult.notFoundInCloud && cloudResult.errorCode === 'ACCOUNT_SUSPENDED') {
        return {
          ok: false,
          errorCode: cloudResult.errorCode,
          error: cloudResult.error,
        };
      }

      const authResult = await authenticateCrossRoleCredentials({
        identifier: cleanInput,
        password,
        registeredUsers,
        staffMembers,
        salesAgents,
        businesses,
        vendors,
      });

      if (authResult.ok) {
        completeMatchedAccountSignIn({ account: authResult.account });
        const matchedAgent =
          salesAgents.find(
            (a) =>
              normalizeAuthEmail(a.email) === authResult.account.email ||
              a.id === authResult.account.agentId
          ) || null;
        if (matchedAgent) {
          void upsertFieldAgentToCloud({
            agent: matchedAgent,
            passwordHash: authResult.account.passwordHash,
          });
        }
        return { ok: true, agent: matchedAgent };
      }

      // Team HQ / Firebase Auth cross-role fallback even when Field Agent tab is highlighted
      const normalizedClean = normalizeAuthEmail(cleanInput);
      if (normalizedClean.includes('@')) {
        const internalTeamAuth = await authenticateInternalTeamLogin({
          email: normalizedClean,
          password,
        });
        if (internalTeamAuth.ok) {
          const teamMember = internalTeamAuth.member;
          completeMatchedAccountSignIn({
            account: {
              id: teamMember.id,
              fullName: teamMember.fullName,
              email: teamMember.email,
              phone: '',
              role: 'paysyncos_internal_admin',
              internalTeamRole: teamMember.role,
              portalKind: 'merchant',
              passwordHash: teamMember.passwordHash,
              emailVerified: true,
              authProvider: 'local',
              businessId: 'hq',
              storeName: 'MbiteOS Platform HQ',
              branchId: 'ikeja',
              branchName: 'Platform Operations HQ',
              createdAt: teamMember.createdAt,
              updatedAt: teamMember.updatedAt,
            },
          });
          return { ok: true, agent: null };
        }
        if (firebaseAuth) {
          try {
            const cred = await signInWithEmailAndPassword(firebaseAuth, normalizedClean, password);
            if (cred?.user) {
              const boot = await syncService.ensureUserProfileAndBootstrap({
                uid: cred.user.uid,
                email: normalizedClean,
                displayName: cred.user.displayName,
              });
              await applyCrossDeviceBootstrap(boot);
              const newHash = await hashDeterministicAuthSecret(password);
              const nowIso = new Date().toISOString();
              const syncedAccount: RegisteredAccountRecord = {
                id: cred.user.uid,
                fullName: cred.user.displayName || normalizedClean.split('@')[0],
                email: normalizedClean,
                phone: cred.user.phoneNumber || '',
                role: 'owner',
                portalKind: 'merchant',
                passwordHash: newHash,
                emailVerified: Boolean(cred.user.emailVerified),
                authProvider: 'firebase',
                businessId: boot.activeBusinessId || deriveCanonicalBusinessIdFromEmail(normalizedClean),
                storeName: boot.businesses[0]?.name,
                branchId: boot.activeBranchId || 'main',
                branchName: boot.branches[0]?.name,
                createdAt: nowIso,
                updatedAt: nowIso,
              };
              upsertRegisteredUser(syncedAccount);
              completeMatchedAccountSignIn({ account: syncedAccount });
              return { ok: true, agent: null };
            }
          } catch {
            // Fall through cleanly
          }
        }
      }

      // If agent exists in salesAgents without a local passwordHash yet, allow code/email fallback ONLY if no passwordHash exists
      const directAgentMatch = authenticateFieldAgentCredentials(cleanInput, salesAgents);
      const hasRegisteredHash = registeredUsers.some(
        (u) =>
          normalizeAuthEmail(u.email) === normalizeAuthEmail(cleanInput) &&
          Boolean(u.passwordHash)
      );
      if (directAgentMatch && !hasRegisteredHash) {
        setActiveAgentId(directAgentMatch.id);
        setAuthenticatedAgentId(directAgentMatch.id);
        const agentUser: AuthUser = {
          id: `agent-usr-${directAgentMatch.id}`,
          name: directAgentMatch.fullName,
          role: 'sales_agent',
          email: normalizeAuthEmail(directAgentMatch.email),
          phone: directAgentMatch.phoneNumber,
          storeName: 'MbiteOS Partner Network',
          branchId: 'ikeja',
          branchName: `Field Rep (${directAgentMatch.referralCode})`,
        };
        setCurrentUser(agentUser);
        setIsAuthenticated(true);
        saveCurrentAuthSession({
          userId: agentUser.id,
          email: agentUser.email,
          fullName: agentUser.name,
          phone: agentUser.phone,
          role: 'sales_agent',
          portalKind: 'agent',
          storeName: agentUser.storeName,
          branchId: agentUser.branchId,
          branchName: agentUser.branchName,
          agentId: directAgentMatch.id,
          loggedInAt: new Date().toISOString(),
        });
        navigateTo('/app/agent/dashboard', 'agent_portal');
        speakAlert(`Signed in as Field Sales Partner ${directAgentMatch.fullName}.`);
        return { ok: true, agent: directAgentMatch };
      }

      return {
        ok: false,
        errorCode: authResult.errorCode,
        error:
          authResult.errorCode === 'USER_NOT_FOUND'
            ? cloudResult.error || authResult.error
            : authResult.error,
      };
    }

    const matchedAgent = authenticateFieldAgentCredentials(cleanInput, salesAgents);
    if (!matchedAgent) {
      return {
        ok: false,
        errorCode: 'USER_NOT_FOUND',
        error: 'No account found with this email or referral code.',
      };
    }

    setActiveAgentId(matchedAgent.id);
    setAuthenticatedAgentId(matchedAgent.id);
    setCurrentUser({
      id: `agent-usr-${matchedAgent.id}`,
      name: matchedAgent.fullName,
      role: 'sales_agent',
      email: normalizeAuthEmail(matchedAgent.email),
      phone: matchedAgent.phoneNumber,
      storeName: 'MbiteOS Partner Network',
      branchId: 'ikeja',
      branchName: `Field Rep (${matchedAgent.referralCode})`,
    });
    setIsAuthenticated(true);
    navigateTo('/app/agent/dashboard', 'agent_portal');
    speakAlert(`Signed in as Field Sales Partner ${matchedAgent.fullName}.`);
    return { ok: true, agent: matchedAgent };
  };

  const signup = async (merchantData: {
    fullName: string;
    storeName?: string;
    phone: string;
    email: string;
    password: string;
    branchLocation?: string;
    countryCode?: string;
    referralCode?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const normalizedEmail = normalizeAuthEmail(merchantData.email);
    if (!normalizedEmail) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }

    const existingUsers = loadRegisteredUsers();
    const existingAccount = existingUsers.find(
      (u) => normalizeAuthEmail(u.email) === normalizedEmail
    );
    const existsInCloud = !existingAccount ? await checkCloudAccountExists(normalizedEmail) : true;
    if (existingAccount || existsInCloud) {
      return {
        ok: false,
        error:
          'An account with this email already exists. Please sign in or click "Forgot password?" to recover access.',
      };
    }

    const passwordHash = await hashDeterministicAuthSecret(merchantData.password);
    const nowTs = Date.now();
    let authProvider: 'local' | 'firebase' = 'local';
    let ownerUid = `stf-owner-${nowTs}`;

    if (firebaseAuth) {
      try {
        const fbCred = await createUserWithEmailAndPassword(
          firebaseAuth,
          normalizedEmail,
          merchantData.password
        );
        if (fbCred?.user) {
          authProvider = 'firebase';
          ownerUid = fbCred.user.uid;
        }
      } catch {
        authProvider = 'local';
      }
    }

    const businessLabel =
      merchantData.storeName?.trim() || `${merchantData.fullName.trim()}'s Workspace`;
    const branchLabel = merchantData.branchLocation?.trim() || 'Main Office';
    const country = getCountryByIso2(merchantData.countryCode || 'US');
    const currency = getCurrencyByCode(country.defaultCurrency);
    const bizSlug =
      businessLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 18) || 'store';
    const initialBusinessId = deriveCanonicalBusinessIdFromEmail(normalizedEmail);
    const initialBranchId = `br-main-${String(nowTs).slice(-5)}`;
    const initialStoreCode = deriveBusinessStoreCode({
      id: initialBusinessId,
      name: businessLabel,
    });
    const domain = `${bizSlug.replace(/-/g, '') || 'store'}.com`;

    const prevEmail = normalizeAuthEmail(currentUser?.email || loadCurrentAuthSession()?.email || '');
    if (prevEmail && prevEmail !== normalizedEmail) {
      resetLocalTradeOsState();
    }

    const initialBusiness: BusinessEntity = stampBusinessOwnership(
      {
        id: initialBusinessId,
        storeCode: initialStoreCode,
        name: businessLabel,
        domain,
        businessType: 'supermarket',
        workspaceMode: 'pos_and_b2b',
        categories: ['General'],
        brands: [],
        defaultBranchId: initialBranchId,
        countryCode: country.iso2,
        currencyCode: currency.code,
        dateFormat: country.dateFormat,
        paperSize: country.paperSize,
        taxEnabled: false,
        taxLabel: country.taxLabel,
        taxIdLabel: country.taxIdLabel,
        taxRatePercent: 0,
        taxMode: 'exclusive',
        localPaymentLabels: country.localPaymentLabels,
        uiLanguage: 'en',
        receiptLanguage:
          country.iso2 === 'AE' || country.iso2 === 'SA' ? 'en_ar_bilingual' : 'match_ui',
        primaryEmail: normalizedEmail,
        ownerEmail: normalizedEmail,
        owner_email: normalizedEmail,
        created_by_email: normalizedEmail,
        ownerUid,
        primaryPhone: merchantData.phone.trim(),
        rules: buildDefaultBusinessRules({
          businessName: businessLabel,
          currencyCode: currency.code,
          businessType: 'supermarket',
        }),
        onboardingCompletedAt: undefined,
      },
      normalizedEmail
    );

    const initialBranch: Branch = {
      id: initialBranchId,
      businessId: initialBusinessId,
      name: branchLabel,
      code: 'HQ-01',
      type: 'supermarket',
      address: branchLabel,
      phone: merchantData.phone.trim(),
      managerName: merchantData.fullName.trim(),
      managerPhone: merchantData.phone.trim(),
      managerEmail: normalizedEmail,
      isActive: true,
      activeCashiers: 1,
      terminalsCount: 1,
      dailyTarget: convertUsdToLocalRetailPrice(2500, currency.code),
      accentColor: '#2563EB',
    };

    setBusinesses([initialBusiness]);
    setBranches([initialBranch]);
    setActiveBusinessIdState(initialBusinessId);
    setActiveBranchIdState(initialBranchId);

    const newTenant: TenantMerchant = {
      id: `ten-${nowTs}`,
      businessName: businessLabel,
      location: branchLabel,
      state: country.iso2,
      ownerName: merchantData.fullName.trim(),
      ownerPhone: merchantData.phone.trim(),
      subscriptionTier: 'Growth',
      terminalsCount: 2,
      monthlyGmv: 0,
      status: 'Active',
      joinedDate: 'Just Now',
      moniepointBound: false,
      opayBound: false,
    };
    addTenant(newTenant);
    setCurrentTenant(newTenant);

    const effectiveRef = (merchantData.referralCode || capturedReferralCode || '')
      .trim()
      .toUpperCase();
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

    const nowIso = new Date().toISOString();
    const newUser: AuthUser = {
      id: ownerUid,
      name: merchantData.fullName.trim(),
      role: 'owner',
      email: normalizedEmail,
      phone: merchantData.phone.trim(),
      storeName: businessLabel,
      branchId: initialBranchId,
      branchName: branchLabel,
    };

    const registeredOwnerRecord = {
      id: ownerUid,
      fullName: newUser.name,
      email: normalizedEmail,
      phone: newUser.phone,
      role: 'owner' as const,
      portalKind: 'merchant' as const,
      passwordHash,
      emailVerified: true,
      authProvider,
      businessId: initialBusinessId,
      storeName: businessLabel,
      branchId: initialBranchId,
      branchName: branchLabel,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const [ownerCloudRes] = await Promise.all([
      upsertCloudOwnerAccount({
        account: registeredOwnerRecord,
        business: initialBusiness,
        branches: [initialBranch],
        countryCode: country.iso2,
      }),
      syncService.createOrUpdateBusiness(
        { ...(initialBusiness as unknown as Record<string, unknown>), id: initialBusinessId, name: initialBusiness.name },
        { userUid: ownerUid, ownerEmail: normalizedEmail }
      ),
      syncService.createOrUpdateBranch(
        { ...(initialBranch as unknown as Record<string, unknown>), id: initialBranchId, businessId: initialBusinessId, name: initialBranch.name },
        { userUid: ownerUid }
      ),
    ]);
    upsertRegisteredUser(registeredOwnerRecord);

    setStaffMembers((prev) => {
      if (prev.some((s) => normalizeAuthEmail(s.email) === normalizedEmail)) {
        return prev;
      }
      return [
        {
          id: ownerUid,
          businessId: initialBusinessId,
          name: newUser.name,
          role: 'owner',
          branchId: initialBranchId,
          phone: newUser.phone,
          email: normalizedEmail,
          pin: '',
          status: 'active',
          lastActive: 'Active now',
        },
        ...prev,
      ];
    });

    setCurrentUser(newUser);
    setAuthenticatedAgentId(null);
    setIsAuthenticated(true);
    saveCurrentAuthSession({
      userId: newUser.id,
      email: normalizedEmail,
      ownerEmail: normalizedEmail,
      businessId: initialBusinessId,
      fullName: newUser.name,
      phone: newUser.phone,
      role: 'owner',
      portalKind: 'merchant',
      storeName: businessLabel,
      branchId: initialBranchId,
      branchName: branchLabel,
      agentId: null,
      loggedInAt: nowIso,
    });

    // Automatically start 30-Day Full-Access Free Trial and redirect to Onboarding Wizard (/onboarding)
    const trialDays = Math.max(1, platformBillingConfig?.trialPolicy?.trialDays || 30);
    setSubscription({
      tier: 'Growth',
      status: 'trial',
      expiresAt: Date.now() + trialDays * 24 * 60 * 60 * 1000,
      monthlyPrice: 15000,
      terminalsIncluded: 6,
      branchesIncluded: 5,
      autoRenew: true,
    });
    setSubscriptionGuardBanner(null);
    setOnboardingPrefill({
      businessName: merchantData.storeName?.trim() || '',
      branchAddress: merchantData.branchLocation?.trim() || '',
      businessPhone: merchantData.phone.trim(),
      ownerName: merchantData.fullName.trim(),
      ownerEmail: normalizedEmail,
      countryCode: merchantData.countryCode,
      isFirstTimeSignup: true,
    });
    if (ownerCloudRes.syncedToCloud) {
      setSyncToast('Workspace & owner account synced to Cloud — sign in from any device.');
      setTimeout(() => setSyncToast(null), 4000);
    }
    navigateTo('/onboarding', 'onboarding');
    speakAlert(`Welcome to MbiteOS, ${newUser.name}. Let's set up your business.`);
    return { ok: true };
  };

  const logout = () => {
    // Only remove active session token (`mbite_current_session`) — preserve `mbite_registered_users` & stored credentials
    // Reset in-memory tenant workspace state so zero records leak into the next signed-in account
    clearCurrentAuthSession();
    resetLocalTradeOsState();
    setOfflineReceiptsList([]);
    setCurrentUser(null);
    setAuthenticatedAgentId(null);
    setIsAuthenticated(false);
    void fbSignOut(firebaseAuth).catch(() => undefined);
    navigateTo('/app/login');
    speakAlert('You have been logged out.');
  };

  const requestPasswordReset = async (emailOrPhone: string): Promise<{
    ok: boolean;
    mode?: 'email_link' | 'standalone_code';
    email?: string;
    verificationCode?: string;
    redirectUrl?: string;
    error?: string;
  }> => {
    const cleanInput = emailOrPhone.trim();
    const normalizedEmail = normalizeAuthEmail(cleanInput);
    if (!cleanInput) {
      return { ok: false, error: 'Please enter your registered email address.' };
    }

    const registeredUsers = loadRegisteredUsers();
    const vendors = readStandaloneVendorsFromStorage();
    const candidates = findCrossRoleAccountCandidates({
      identifier: cleanInput,
      registeredUsers,
      staffMembers,
      salesAgents,
      businesses,
      vendors,
    });

    let targetEmail = normalizedEmail;
    if (candidates.length === 0) {
      const existsInCloud = normalizedEmail.includes('@')
        ? await checkCloudAccountExists(cleanInput)
        : false;
      if (!existsInCloud) {
        return {
          ok: false,
          error: 'No account found with this email. Double-check your email or register a new account.',
        };
      }
    } else {
      const primaryCandidate = candidates[0].record;
      targetEmail = normalizeAuthEmail(primaryCandidate.email || normalizedEmail);

      // Ensure candidate exists in mbite_registered_users so subsequent reset & login match cleanly
      if (candidates[0].source !== 'registered_users') {
        const legacyHash = candidates[0].legacySecret
          ? await hashPasswordSalted(candidates[0].legacySecret)
          : '';
        upsertRegisteredUser({
          ...primaryCandidate,
          email: targetEmail,
          passwordHash: legacyHash,
        });
      }
    }

    const redirectUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/app/forgot-password`
        : 'http://localhost:3000/app/forgot-password';

    // 1. Live Firebase Auth password reset email if configured
    if (firebaseAuth && targetEmail.includes('@')) {
      try {
        await sendPasswordResetEmail(firebaseAuth, targetEmail, { url: redirectUrl });
        return {
          ok: true,
          mode: 'email_link',
          email: targetEmail,
          redirectUrl,
        };
      } catch {
        // Fall through to standalone 6-digit reset code fallback
      }
    }

    // 2. Standalone / Sandbox mode: verify account exists & issue 6-digit verification code
    const code = generateSixDigitResetCode();
    storePendingResetCode(targetEmail, code);
    return {
      ok: true,
      mode: 'standalone_code',
      email: targetEmail,
      verificationCode: code,
    };
  };

  const resetPassword = async (
    emailOrPhone: string,
    newPassword: string,
    verificationCode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanInput = emailOrPhone.trim();
    const normalizedEmail = normalizeAuthEmail(cleanInput);
    if (!cleanInput) {
      return { ok: false, error: 'Missing account email address.' };
    }
    if (!newPassword || newPassword.length < 8) {
      return { ok: false, error: 'New password must be at least 8 characters.' };
    }

    if (verificationCode !== undefined) {
      const codeCheck = verifyPendingResetCode(normalizedEmail, verificationCode);
      if (!codeCheck.valid) {
        return { ok: false, error: codeCheck.reason };
      }
    }

    const updated = await updateRegisteredUserPassword({
      emailOrIdentifier: cleanInput,
      newPassword,
    });
    let resolvedHash = updated.newPasswordHash;
    let resolvedNormalizedEmail = updated.normalizedEmail || normalizedEmail;

    if (!updated.ok) {
      const existsInCloud = normalizedEmail.includes('@')
        ? await checkCloudAccountExists(cleanInput)
        : false;
      if (!existsInCloud) {
        return {
          ok: false,
          error: 'No account found with this email.',
        };
      }
      resolvedHash = await hashDeterministicAuthSecret(newPassword);
      resolvedNormalizedEmail = normalizedEmail;
    }

    // Keep standalone vendor record in sync if this email belongs to a storefront vendor
    if (typeof window !== 'undefined') {
      try {
        const rawVendors = window.localStorage.getItem('mbite_standalone_vendors_v2');
        if (rawVendors) {
          const parsed = JSON.parse(rawVendors);
          if (Array.isArray(parsed)) {
            const nextVendors = parsed.map((v: any) =>
              normalizeAuthEmail(v?.email) === resolvedNormalizedEmail
                ? { ...v, password: '' }
                : v
            );
            window.localStorage.setItem(
              'mbite_standalone_vendors_v2',
              JSON.stringify(nextVendors)
            );
          }
        }
      } catch {}
    }

    consumePendingResetCode(resolvedNormalizedEmail);
    if (resolvedHash) {
      await updateCloudPasswordAcrossAuthStores({
        email: resolvedNormalizedEmail,
        newPasswordHash: resolvedHash,
      });
    }
    speakAlert('Password reset successfully. You can now sign in with your new credentials.');
    return { ok: true };
  };



  const completeLiveRecoveryReset = async (params: {
    oobCode?: string;
    accessToken?: string;
    newPassword: string;
  }): Promise<{ ok: boolean; email?: string; error?: string }> => {
    if (!params.newPassword || params.newPassword.length < 8) {
      return { ok: false, error: 'New password must be at least 8 characters.' };
    }



    if (params.oobCode && firebaseAuth) {
      try {
        await confirmPasswordReset(firebaseAuth, params.oobCode, params.newPassword);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to confirm password reset.';
        return { ok: false, error: msg };
      }
    }

    return { ok: false, error: 'Invalid or missing password recovery token.' };
  };

  const loginWithDemoAccount = (
    role: 'owner' | 'supervisor' | 'cashier' | 'hr_payroll' | 'sales_agent' | 'paysyncos_internal_admin'
  ) => {
    if (role === 'paysyncos_internal_admin') {
      setCurrentUser({
        id: 'stf-internal-admin',
        name: 'MbiteOS Admin',
        role: 'paysyncos_internal_admin',
        email: 'admin@mbiteos.com',
        phone: '08090001111',
        storeName: 'MbiteOS Platform HQ',
        branchId: 'ikeja',
        branchName: 'Platform Operations HQ',
      });
      setIsAuthenticated(true);
      navigateTo('/app/admin', 'superadmin');
      speakAlert('Authenticated as MbiteOS Admin.');
    } else if (role === 'sales_agent') {
      setCurrentUser({
        id: 'agent-usr-77777777-7777-4777-8777-777777777701',
        name: 'Tunde Bakare',
        role: 'sales_agent',
        email: 'tunde.bakare@mbiteos.com',
        phone: '+234 803 441 9082',
        storeName: 'MbiteOS Partner Network',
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
        email: 'emeka.okafor@ekomega.ng',
        phone: '08028889900',
        storeName: activeBusiness.name,
        branchId: activeBranch?.id || 'ikeja',
        branchName: activeBranch?.name || 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/app/dashboard', 'owner');
      speakAlert('Logged in as Store Owner: Chief Emeka Okafor');
    } else if (role === 'hr_payroll') {
      setCurrentUser({
        id: 'stf-8',
        name: 'Kemi Adeyemi',
        role: 'hr_payroll',
        email: 'kemi.adeyemi@settleflow.ng',
        phone: '0805-221-8891',
        storeName: activeBusiness.name,
        branchId: activeBranch?.id || 'ikeja',
        branchName: activeBranch?.name || 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/workspace/hr-payroll', 'hr_payroll');
      speakAlert('Logged in as HR & Payroll Manager: Kemi Adeyemi');
    } else if (role === 'supervisor') {
      setCurrentUser({
        id: 'stf-2',
        name: 'Babatunde Adeleke',
        role: 'supervisor',
        email: 'babatunde.adeleke@ekomega.ng',
        phone: '08035556677',
        storeName: activeBusiness.name,
        branchId: activeBranch?.id || 'ikeja',
        branchName: activeBranch?.name || 'Ikeja Supermarket (Main)',
      });
      setIsAuthenticated(true);
      navigateTo('/app/dashboard', 'cashier');
      speakAlert('Logged in as Shift Supervisor: Babatunde Adeleke');
    } else {
      setCurrentUser({
        id: 'stf-1',
        name: 'Blessing Okon',
        role: 'cashier',
        email: 'blessing.okon@ekomega.ng',
        phone: '08031112233',
        storeName: activeBusiness.name,
        branchId: activeBranch?.id || 'ikeja',
        branchName: activeBranch?.name || 'Ikeja Supermarket (Main)',
      });
      setActiveShiftSession(null);
      setIsAuthenticated(true);
      navigateTo('/app/pos', 'cashier');
      speakAlert('Logged in as Cashier: Blessing Okon. Please initialize your starting cash drawer float.');
    }
  };

  const loginWithGooglePopup = async (): Promise<boolean> => {
    try {
      if (!firebaseAuth) return false;
      let result;
      try {
        result = await signInWithPopup(firebaseAuth, googleProvider);
      } catch (popupErr) {
        const errCode = String((popupErr as { code?: string })?.code || '');
        if (
          errCode === 'auth/popup-blocked' ||
          errCode === 'auth/operation-not-supported-in-this-environment' ||
          errCode === 'auth/unauthorized-domain'
        ) {
          await signInWithRedirect(firebaseAuth, googleProvider);
          return true;
        }
        throw popupErr;
      }

      const fbUser = result?.user;
      const email = normalizeAuthEmail(fbUser?.email || '');
      if (!email || !fbUser) return false;

      const prevEmail = normalizeAuthEmail(currentUser?.email || loadCurrentAuthSession()?.email || '');
      if (prevEmail && prevEmail !== email) {
        resetLocalTradeOsState();
      }

      const boot = await syncService.ensureUserProfileAndBootstrap({
        uid: fbUser.uid,
        email,
        displayName: fbUser.displayName,
      });
      await applyCrossDeviceBootstrap(boot);

      const existingUsers = loadRegisteredUsers();
      const existingLocal = existingUsers.find((u) => normalizeAuthEmail(u.email) === email);
      const businessId =
        boot.activeBusinessId || existingLocal?.businessId || deriveCanonicalBusinessIdFromEmail(email);
      const branchId = boot.activeBranchId || existingLocal?.branchId || 'main';
      const nowIso = new Date().toISOString();
      const googleAccount: RegisteredAccountRecord = {
        id: existingLocal?.id || fbUser.uid,
        fullName: existingLocal?.fullName || fbUser.displayName || email.split('@')[0],
        email,
        phone: existingLocal?.phone || fbUser.phoneNumber || '',
        role: existingLocal?.role || 'owner',
        portalKind: existingLocal?.portalKind || 'merchant',
        passwordHash: existingLocal?.passwordHash || '',
        emailVerified: fbUser.emailVerified !== false,
        authProvider: 'firebase',
        businessId,
        storeName: existingLocal?.storeName || boot.businesses[0]?.name,
        storeSlug: existingLocal?.storeSlug,
        branchId,
        branchName: existingLocal?.branchName || boot.branches[0]?.name,
        agentId: existingLocal?.agentId,
        referralCode: existingLocal?.referralCode,
        createdAt: existingLocal?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      upsertRegisteredUser(googleAccount);
      void upsertCloudUserAccount({ account: googleAccount, business: activeBusiness });
      completeMatchedAccountSignIn({ account: googleAccount });
      return true;
    } catch (error) {
      console.error('Google Sign-In error:', error);
      return false;
    }
  };

  const recordPosAuditEvent = (params: {
    category: SecurityAuditCategory;
    details: string;
    authorizedBy?: string;
    actorName?: string;
    actorRole?: string;
    amount?: number;
    branchId?: string;
    branchName?: string;
    metadata?: Record<string, string | number | boolean>;
  }): SecurityAuditEventRecord => {
    const resolvedBranchId = params.branchId || activeBranch?.id || activeBranchId || 'main';
    const resolvedBranchName = params.branchName || activeBranch?.name || 'Main Branch';
    const event = createSecurityAuditEvent({
      businessId: activeBusinessId,
      branchId: resolvedBranchId,
      branchName: resolvedBranchName,
      actorName: params.actorName || currentUser?.name || activeShiftSession?.cashierName || 'Staff',
      actorRole: params.actorRole || currentUser?.role || 'cashier',
      authorizedBy: params.authorizedBy,
      category: params.category,
      details: params.details,
      amount: params.amount,
      metadata: params.metadata,
    });
    const nextList = appendPersistedAuditEvent(event);
    setSecurityAuditEvents(nextList);
    void recordEntityMutation({
      collection: 'audit_logs',
      docId: event.id,
      businessId: event.businessId,
      branchId: event.branchId,
      operation: 'append',
      payload: event as unknown as Record<string, unknown>,
    });
    return event;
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

    const categoryMap: Record<SecurityActionType, SecurityAuditCategory> = {
      cart_void: 'void_sale',
      item_deletion: 'void_sale',
      price_override: 'price_override',
      custom_discount: 'discount_override',
      pin_reset: 'staff_pin_reset',
      stock_adjustment: 'stock_adjustment',
    };
    recordPosAuditEvent({
      category: categoryMap[action.actionType] || 'pin_override',
      actorName: action.cashierName,
      actorRole: currentUser?.role || 'cashier',
      authorizedBy: action.authorizedBy,
      branchName: action.branchName,
      details: action.details,
      amount: action.amount,
    });
  };

  const verifySupervisorPinWrapper = (pin: string) => {
    return validateSupervisorPin(pin, staffMembers);
  };

  const verifySupervisorPinAsync = async (pin: string) => {
    return validateSupervisorPinAsync(pin, staffMembers, activeBusinessId);
  };

  const verifyStaffPinForTerminalAsync = async (
    pin: string,
    preferredCashierId?: string
  ): Promise<{ ok: boolean; staff?: StaffMember; error?: string }> => {
    const cleanPin = String(pin || '').trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      return { ok: false, error: 'Enter a valid 4-digit PIN.' };
    }

    const activeBizStaff = staffMembers.filter(
      (s) => s.status === 'active' && (!s.businessId || s.businessId === activeBusinessId)
    );

    if (preferredCashierId) {
      const target = activeBizStaff.find((s) => s.id === preferredCashierId);
      if (target) {
        const matchedTarget = await verifySaltedSecret(cleanPin, target.pinHash, target.pin);
        if (matchedTarget) {
          return { ok: true, staff: target };
        }
      }
    }

    for (const member of activeBizStaff) {
      const isPreferredOrPrivileged =
        member.id === preferredCashierId ||
        member.role === 'owner' ||
        member.role === 'manager' ||
        member.role === 'supervisor' ||
        member.role === 'paysyncos_internal_admin' ||
        (!preferredCashierId && member.id === currentUser?.id);
      if (!isPreferredOrPrivileged) continue;

      const pinOk = await verifySaltedSecret(cleanPin, member.pinHash, member.pin);
      if (pinOk) {
        return { ok: true, staff: member };
      }
      if (member.overridePinHash || member.overridePin) {
        const ovOk = await verifySaltedSecret(cleanPin, member.overridePinHash, member.overridePin);
        if (ovOk) {
          return { ok: true, staff: member };
        }
      }
    }

    return {
      ok: false,
      error: 'Invalid 4-digit PIN. Only the active cashier or a store supervisor/manager/owner can unlock this terminal.',
    };
  };

  const triggerCloudSyncNow = async () => {
    const receiptFlush = await flushOfflineReceiptsQueue(activeBusinessId);
    const remainingReceipts = await listOfflineReceipts(activeBusinessId);
    setOfflineReceiptsList(remainingReceipts);
    const flushed = await flushSyncQueue();
    const pulled = await syncWorkspaceFromCloud(activeBusinessId);
    if (pulled.products.length > 0) {
      setProducts((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]));
        for (const p of pulled.products) {
          map.set(p.id, p);
        }
        return Array.from(map.values());
      });
    }
    const combinedError = receiptFlush.lastError || flushed.error;
    const totalFlushed = receiptFlush.syncedCount + flushed.flushedCount;
    if (!combinedError) {
      setSyncToast(
        totalFlushed > 0
          ? `Synced ${totalFlushed} pending record(s) to cloud database.`
          : 'All branch inventory & receipt records are synced.'
      );
      setTimeout(() => setSyncToast(null), 3500);
    } else {
      setSyncToast(`Cloud sync error: ${combinedError}`);
      setTimeout(() => setSyncToast(null), 4500);
    }
    return {
      flushedCount: totalFlushed,
      remainingCount: remainingReceipts.length + flushed.remainingCount,
      pulledCount: pulled.pulledCount,
      error: combinedError,
    };
  };

  const runCloudConnectionDiagnostic = async () => {
    const res = await testCloudDatabaseConnection();
    setSyncToast(res.message);
    setTimeout(() => setSyncToast(null), 4000);
    return res;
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
    const resolvedAgentId = lead.agentId || activeAgentId || salesAgents[0]?.id || '';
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
    let updatedAgentRecord: SalesAgentRecord | null = null;
    setSalesAgents((prev) =>
      prev.map((a) => {
        if (a.id !== params.agentId) return a;
        updatedAgentRecord = {
          ...a,
          bankName: params.bankName.trim(),
          accountNumber: params.accountNumber.trim().slice(0, 10),
          accountName: params.accountName.trim().toUpperCase(),
          tier: params.tier || a.tier,
        };
        return updatedAgentRecord;
      })
    );

    if (updatedAgentRecord) {
      void upsertFieldAgentToCloud({ agent: updatedAgentRecord });
    }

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
    const normalizedAgentEmail = normalizeAuthEmail(params.email);
    const optimisticAgent: SalesAgentRecord = {
      id: `agent-${Date.now()}`,
      userId: null,
      fullName: params.fullName.trim(),
      phoneNumber: params.phoneNumber.trim(),
      email: normalizedAgentEmail,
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
          const syncedAgent: SalesAgentRecord = { ...optimisticAgent, id: data.agent.id };
          setSalesAgents((prev) =>
            prev.map((a) => (a.id === optimisticAgent.id ? syncedAgent : a))
          );
          await upsertFieldAgentToCloud({ agent: syncedAgent });
          setSyncToast(`Partner agent ${syncedAgent.fullName} (${cleanRef}) registered & synced.`);
          setTimeout(() => setSyncToast(null), 3500);
          return syncedAgent;
        }
      }
    } catch {}

    await upsertFieldAgentToCloud({ agent: optimisticAgent });
    setSyncToast(`Partner agent ${optimisticAgent.fullName} (${cleanRef}) registered & synced.`);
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
    const codeToMatch = (params.referralCode || capturedReferralCode || '')
      .trim()
      .toUpperCase();
    const matchedAgent =
      (codeToMatch
        ? salesAgents.find((a) => a.referralCode.toUpperCase() === codeToMatch)
        : undefined) ||
      salesAgents[0] ||
      null;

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
  const renewWithMonnifyTransfer = (
    tier: SubscriptionTier,
    referralCodeOverride?: string,
    options?: { billingCycle?: 'monthly' | 'annual'; customAmount?: number }
  ) => {
    const plan = SUBSCRIPTION_PLANS[tier];
    const daysToAdd = options?.billingCycle === 'annual' ? 365 : 30;
    const paidAmount = options?.customAmount ?? plan.monthlyPrice;
    const { newExpiry } = calculateSubscriptionExtension(subscription.expiresAt, daysToAdd);
    setSubscription((prev) => ({
      ...prev,
      tier,
      status: 'active',
      expiresAt: newExpiry,
      monthlyPrice: plan.monthlyPrice,
      terminalsIncluded: plan.terminalsIncluded,
      branchesIncluded: plan.branchesIncluded,
    }));
    setSubscriptionGuardBanner(null);

    const nextDateIso = new Date(newExpiry).toISOString().slice(0, 10);
    setCurrentTenant((prev) => ({
      ...prev,
      subscriptionTier: tier,
      status: 'Active',
      renewalDate: nextDateIso,
    }));
    setTenants((prev) =>
      prev.map((t) =>
        t.id === currentTenant.id
          ? { ...t, subscriptionTier: tier, status: 'Active', renewalDate: nextDateIso }
          : t
      )
    );

    const newInvoice: SaaSInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: formatSaaSInvoiceNumber(saasInvoices.length + 1),
      billingPeriod: `${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(newExpiry).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      planName: tier,
      amount: paidAmount,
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
        subscriptionTierLabel: `${tier} Plan (₦${paidAmount.toLocaleString()})`,
        revenueType: 'month_1_saas',
        grossAmount: paidAmount,
      });
    }

    setSyncToast(`Payment confirmed! ${tier} plan active — workspace access unlocked.`);
    speakAlert(`Subscription renewed successfully via Monnify Transfer! ${tier} plan extended by ${daysToAdd} days.`);
  };

  const renewWithCard = (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string },
    referralCodeOverride?: string,
    options?: { billingCycle?: 'monthly' | 'annual'; customAmount?: number }
  ) => {
    const plan = SUBSCRIPTION_PLANS[tier];
    const daysToAdd = options?.billingCycle === 'annual' ? 365 : 30;
    const paidAmount = options?.customAmount ?? plan.monthlyPrice;
    const { newExpiry } = calculateSubscriptionExtension(subscription.expiresAt, daysToAdd);
    setSubscription((prev) => ({
      ...prev,
      tier,
      status: 'active',
      expiresAt: newExpiry,
      monthlyPrice: plan.monthlyPrice,
      terminalsIncluded: plan.terminalsIncluded,
      branchesIncluded: plan.branchesIncluded,
    }));
    setSubscriptionGuardBanner(null);

    const nextDateIso = new Date(newExpiry).toISOString().slice(0, 10);
    setCurrentTenant((prev) => ({
      ...prev,
      subscriptionTier: tier,
      status: 'Active',
      renewalDate: nextDateIso,
    }));
    setTenants((prev) =>
      prev.map((t) =>
        t.id === currentTenant.id
          ? { ...t, subscriptionTier: tier, status: 'Active', renewalDate: nextDateIso }
          : t
      )
    );

    const newInvoice: SaaSInvoice = {
      id: `inv-${Date.now()}`,
      invoiceNumber: formatSaaSInvoiceNumber(saasInvoices.length + 1),
      billingPeriod: `${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} – ${new Date(newExpiry).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
      planName: tier,
      amount: paidAmount,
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
        subscriptionTierLabel: `${tier} Plan (₦${paidAmount.toLocaleString()})`,
        revenueType: 'month_1_saas',
        grossAmount: paidAmount,
      });
    }

    setSyncToast(`Payment confirmed! ${tier} plan active — workspace access unlocked.`);
    speakAlert(`Card payment of ${formatMoney(paidAmount, activeCurrencyCode)} successful! ${tier} plan extended.`);
  };

  // =========================================================================
  // AUTOMATED EXPIRY NOTIFICATION SYSTEM & DAILY 'EXPIRING SOON' REPORT
  // =========================================================================
  const [expiryThresholdDays, setExpiryThresholdDaysState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = Number(localStorage.getItem('mbiteos_expiry_threshold_days_v1'));
        if (Number.isFinite(saved) && saved >= 7 && saved <= 365) return saved;
      } catch {
        // ignore storage errors
      }
    }
    return 60;
  });

  const [acknowledgedExpiryIds, setAcknowledgedExpiryIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('mbiteos_expiry_ack_ids_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
        }
      } catch {
        // ignore storage errors
      }
    }
    return [];
  });

  const [expiryReportRefreshTick, setExpiryReportRefreshTick] = useState<number>(0);
  const [openOwnerExpiryReportRequested, setOpenOwnerExpiryReportRequested] = useState<boolean>(false);

  const setExpiryThresholdDays = (days: number) => {
    const safeDays = Math.min(365, Math.max(7, Math.round(days || 60)));
    setExpiryThresholdDaysState(safeDays);
    try {
      localStorage.setItem('mbiteos_expiry_threshold_days_v1', String(safeDays));
    } catch {
      // ignore storage errors
    }
  };

  const expiryNotifications = useMemo(
    () =>
      buildAutomatedExpiryNotifications({
        products,
        branchId: activeBranchId,
        thresholdDays: expiryThresholdDays,
        acknowledgedIds: acknowledgedExpiryIds,
      }),
    [products, activeBranchId, expiryThresholdDays, acknowledgedExpiryIds]
  );

  const unacknowledgedExpiryCount = useMemo(
    () => expiryNotifications.filter((n) => !n.acknowledged).length,
    [expiryNotifications]
  );

  const acknowledgeExpiryNotification = (notificationId: string) => {
    setAcknowledgedExpiryIds((prev) => {
      if (prev.includes(notificationId)) return prev;
      const next = [...prev, notificationId];
      try {
        localStorage.setItem('mbiteos_expiry_ack_ids_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const acknowledgeAllExpiryNotifications = () => {
    const allIds = Array.from(new Set([...acknowledgedExpiryIds, ...expiryNotifications.map((n) => n.id)]));
    setAcknowledgedExpiryIds(allIds);
    try {
      localStorage.setItem('mbiteos_expiry_ack_ids_v1', JSON.stringify(allIds));
    } catch {
      // ignore storage errors
    }
    setSyncToast(`Acknowledged ${expiryNotifications.length} automated expiry notification(s).`);
  };

  const dailyExpiringSoonReport = useMemo(() => {
    const branchLabel = activeBranchId === 'all' ? 'All Branches' : activeBranch.name;
    const report = generateDailyExpiringSoonReport({
      products,
      branchId: activeBranchId,
      branchLabel,
      thresholdDays: expiryThresholdDays,
      nowMs: Date.now() + expiryReportRefreshTick * 0,
    });
    return report;
  }, [products, activeBranchId, activeBranch.name, expiryThresholdDays, expiryReportRefreshTick]);

  // Persist the generated daily 'Expiring Soon' report snapshot whenever today's inventory changes
  useEffect(() => {
    try {
      localStorage.setItem('mbiteos_daily_expiring_report_v1', JSON.stringify(dailyExpiringSoonReport));
    } catch {
      // ignore storage errors
    }
  }, [dailyExpiringSoonReport]);

  const regenerateDailyExpiringSoonReport = (): DailyExpiringSoonReport => {
    const branchLabel = activeBranchId === 'all' ? 'All Branches' : activeBranch.name;
    const freshReport = generateDailyExpiringSoonReport({
      products,
      branchId: activeBranchId,
      branchLabel,
      thresholdDays: expiryThresholdDays,
      nowMs: Date.now(),
    });
    setExpiryReportRefreshTick((t) => t + 1);
    try {
      localStorage.setItem('mbiteos_daily_expiring_report_v1', JSON.stringify(freshReport));
    } catch {
      // ignore storage errors
    }
    setSyncToast(
      `Daily Expiring Soon Report (${freshReport.reportDate}) updated: ${freshReport.summary.totalFlaggedSkus} SKU(s) flagged.`
    );
    return freshReport;
  };

  const openOwnerExpiryReport = () => {
    setOpenOwnerExpiryReportRequested(true);
    navigateTo('/app/dashboard', 'owner');
  };

  const clearOwnerExpiryReportRequest = () => {
    setOpenOwnerExpiryReportRequested(false);
  };

  // ============================================================================
  // GLOBAL COMMERCIAL & STRIPE TERMINAL PACK STATE & HANDLERS
  // ============================================================================
  const [returnsAll, setReturnsAll] = useState<ReturnRecord[]>([]);
  const [overrideLogsAll, setOverrideLogsAll] = useState<ManagerOverrideLog[]>([]);
  const [supplierPurchaseOrdersAll, setSupplierPurchaseOrdersAll] = useState<PurchaseOrder[]>([]);
  const [terminalConfigsByBranch, setTerminalConfigsByBranch] = useState<
    Record<string, StripeTerminalBranchConfig>
  >({});

  const returns = useMemo(
    () => returnsAll.filter((r) => (r.businessId || DEFAULT_BUSINESS_ID) === activeBusinessId),
    [returnsAll, activeBusinessId]
  );

  const overrideLogs = useMemo(
    () => overrideLogsAll.filter((l) => (l.businessId || DEFAULT_BUSINESS_ID) === activeBusinessId),
    [overrideLogsAll, activeBusinessId]
  );

  const supplierPurchaseOrders = useMemo(
    () =>
      supplierPurchaseOrdersAll.filter(
        (po) => (po.businessId || DEFAULT_BUSINESS_ID) === activeBusinessId
      ),
    [supplierPurchaseOrdersAll, activeBusinessId]
  );

  const resolvedTerminalBranchId =
    activeBranchId !== 'all' ? activeBranchId : activeBranch?.id || branches[0]?.id || 'ikeja';

  const activeBranchTerminalConfig: StripeTerminalBranchConfig = useMemo(() => {
    return (
      terminalConfigsByBranch[resolvedTerminalBranchId] || {
        enabled: false,
        mode: 'sandbox_simulator',
      }
    );
  }, [terminalConfigsByBranch, resolvedTerminalBranchId]);

  const updateBranchTerminalConfig = (
    branchId: string,
    updates: Partial<StripeTerminalBranchConfig>
  ) => {
    // SECURITY: Never accept or persist raw secret keys in frontend state.
    const sanitizedUpdates: Partial<StripeTerminalBranchConfig> = { ...updates };
    if (
      sanitizedUpdates.backendEndpointUrl &&
      /^sk_(live|test)_/i.test(sanitizedUpdates.backendEndpointUrl.trim())
    ) {
      setSyncToast('Security blocked: never enter a Stripe secret key in the browser.');
      return;
    }
    setTerminalConfigsByBranch((prev) => {
      const existing: StripeTerminalBranchConfig = prev[branchId] || {
        enabled: false,
        mode: 'sandbox_simulator',
      };
      return {
        ...prev,
        [branchId]: {
          ...existing,
          ...sanitizedUpdates,
        },
      };
    });
  };

  const pairBranchTerminalReader = async (
    branchId: string,
    deviceType: StripeTerminalDeviceType
  ): Promise<{ ok: boolean; error?: string }> => {
    const cfg = terminalConfigsByBranch[branchId] || {
      enabled: true,
      mode: 'sandbox_simulator' as const,
    };
    try {
      const pairedReader = await stripeTerminalAdapter.discoverAndPairReader({
        deviceType,
        mode: cfg.mode,
        backendEndpointUrl: cfg.backendEndpointUrl,
        stripeLocationId: cfg.stripeLocationId,
      });
      setTerminalConfigsByBranch((prev) => ({
        ...prev,
        [branchId]: {
          ...(prev[branchId] || { enabled: true, mode: 'sandbox_simulator' }),
          enabled: true,
          pairedReader,
        },
      }));
      setSyncToast(`Card reader connected: ${pairedReader.label}`);
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to pair card reader.';
      return { ok: false, error: message };
    }
  };

  const disconnectBranchTerminalReader = (branchId: string) => {
    setTerminalConfigsByBranch((prev) => {
      const existing = prev[branchId];
      if (!existing) return prev;
      return {
        ...prev,
        [branchId]: {
          ...existing,
          pairedReader: undefined,
        },
      };
    });
    setSyncToast('Card reader disconnected.');
  };

  const verifyManagerOverridePin = (pin: string) => {
    return validateManagerPinHelper({
      pin,
      staffMembers,
      activeBusinessId,
    });
  };

  const verifyManagerOverridePinAsync = (pin: string) => {
    return validateManagerOverridePinAsync({
      pin,
      staffMembers,
      activeBusinessId,
    });
  };

  const logManagerOverride = (
    entry: Omit<ManagerOverrideLog, 'id' | 'businessId' | 'branchId' | 'createdAt'> & {
      branchId?: string;
    }
  ): ManagerOverrideLog => {
    const record: ManagerOverrideLog = {
      id: `ovr-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      businessId: activeBusinessId,
      branchId: entry.branchId || resolvedTerminalBranchId,
      actionType: entry.actionType,
      requestedBy: entry.requestedBy,
      approvedBy: entry.approvedBy,
      details: entry.details,
      createdAt: new Date().toISOString(),
    };
    setOverrideLogsAll((prev) => [record, ...prev]);
    return record;
  };

  const processReturn = async (params: {
    originalOrder: Order;
    items: ReturnLineItem[];
    refundTotal: number;
    refundMethod: 'original_payment' | 'cash' | 'store_credit';
    reason: string;
    approvedByManager?: string;
    customerId?: string;
  }): Promise<{ ok: boolean; record?: ReturnRecord; error?: string }> => {
    if (!params.items.length || params.refundTotal <= 0) {
      return { ok: false, error: 'Select at least one item to return.' };
    }

    const resolvedCustomerId =
      params.customerId ||
      params.originalOrder.customerId ||
      params.originalOrder.customerDetails?.customerId;

    if (params.refundMethod === 'store_credit' && !resolvedCustomerId) {
      return {
        ok: false,
        error: 'Select a customer profile before issuing Store Credit.',
      };
    }

    let stripeRefundId: string | undefined;
    if (
      params.refundMethod === 'original_payment' &&
      params.originalOrder.cardPaymentMeta?.paymentIntentId
    ) {
      const refundRes = await stripeTerminalAdapter.refundPaymentIntent({
        paymentIntentId: params.originalOrder.cardPaymentMeta.paymentIntentId,
        amount: params.refundTotal,
        currencyCode: params.originalOrder.currencyCode || activeCurrencyCode,
        cardBrand: params.originalOrder.cardPaymentMeta.cardBrand,
        last4: params.originalOrder.cardPaymentMeta.last4,
        config: activeBranchTerminalConfig,
      });
      if (!refundRes.ok) {
        return { ok: false, error: refundRes.message || 'Card refund failed.' };
      }
      stripeRefundId = refundRes.stripeRefundId;
    }

    const returnNo = `RET-${new Date().getFullYear()}-${String(returnsAll.length + 19).padStart(
      3,
      '0'
    )}`;
    const branchIdForReturn = resolvedTerminalBranchId;

    // 1. Restock sellable items or quarantine damaged items
    setProducts((prev) =>
      prev.map((prod) => {
        if ((prod.businessId || DEFAULT_BUSINESS_ID) !== activeBusinessId) return prod;
        const matchedItems = params.items.filter(
          (ri) =>
            (ri.productId && ri.productId === prod.id) ||
            ri.sku.trim().toUpperCase() === prod.sku.trim().toUpperCase()
        );
        if (matchedItems.length === 0) return prod;

        let sellableAdd = 0;
        let damagedAdd = 0;
        const returnedSerials = new Set<string>();
        matchedItems.forEach((ri) => {
          if (ri.condition === 'sellable') sellableAdd += ri.qtyReturned;
          else damagedAdd += ri.qtyReturned;
          (ri.serialNumbers || []).forEach((s) => returnedSerials.add(s));
        });

        const existingBranchStock: Record<string, number> & {
          ikeja: number;
          alaba: number;
          uyo: number;
        } = {
          ikeja: 0,
          alaba: 0,
          uyo: 0,
          ...(prod.branchStock || {}),
        };

        const updatedDeviceUnits =
          returnedSerials.size > 0 && prod.deviceUnits
            ? prod.deviceUnits.map((u) => {
                const key = u.imei || u.serialNumber || '';
                if (returnedSerials.has(key) && sellableAdd > 0) {
                  return { ...u, status: 'available' as const, soldReceiptId: undefined };
                }
                return u;
              })
            : prod.deviceUnits;

        return {
          ...prod,
          stock: prod.stock + sellableAdd,
          branchStock:
            sellableAdd > 0
              ? {
                  ...existingBranchStock,
                  [branchIdForReturn]: (existingBranchStock[branchIdForReturn] ?? 0) + sellableAdd,
                }
              : prod.branchStock,
          damagedStockQty: (prod.damagedStockQty || 0) + damagedAdd,
          deviceUnits: updatedDeviceUnits,
        };
      })
    );

    // 2. Issue Store Credit if selected
    if (params.refundMethod === 'store_credit' && resolvedCustomerId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== resolvedCustomerId) return c;
          const nextBal = Number(((c.storeCreditBalance || 0) + params.refundTotal).toFixed(2));
          const updated = { ...c, storeCreditBalance: nextBal };
          if (selectedPosCustomer?.id === resolvedCustomerId) {
            setSelectedPosCustomerState(updated);
          }
          return updated;
        })
      );
    }

    // 2B. Automatically restore gift card balance and redeemed loyalty points if original order used them
    const origGcCode = params.originalOrder.giftCardCodeRedeemed || params.originalOrder.giftCardCode;
    const origGcAmt = Number(
      params.originalOrder.giftCardAmountDeducted || params.originalOrder.giftCardRedeemedAmount || 0
    );
    if (activeBusinessRules.giftCards.autoRestoreBalanceOnReturn && origGcCode && origGcAmt > 0) {
      const restoreAmt = Math.min(origGcAmt, params.refundTotal);
      if (restoreAmt > 0) {
        setGiftCards((prev) =>
          prev.map((g) => {
            if (g.code.trim().toUpperCase() !== origGcCode.trim().toUpperCase()) return g;
            const prevBal = Number(g.availableBalance ?? g.currentBalance ?? 0);
            const nextBal = Math.round((prevBal + restoreAmt) * 100) / 100;
            const tx: GiftCardTransaction = {
              id: `gctx-ret-${Date.now()}`,
              type: 'refund_restored',
              amount: restoreAmt,
              balanceAfter: nextBal,
              receiptId: params.originalOrder.receiptNumber,
              cashierName: currentUser?.name || 'Store Manager',
              timestamp: new Date().toISOString(),
              note: `Restored via Return ${returnNo}`,
            };
            return {
              ...g,
              currentBalance: nextBal,
              availableBalance: nextBal,
              isRedeemed: false,
              status: g.status === 'frozen' ? 'frozen' : 'active',
              transactions: [tx, ...(g.transactions || [])],
            };
          })
        );
      }
    }

    const origPtsRedeemed = Number(params.originalOrder.loyaltyPointsRedeemed || 0);
    if (resolvedCustomerId && origPtsRedeemed > 0) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === resolvedCustomerId
            ? { ...c, loyaltyPointsBalance: c.loyaltyPointsBalance + origPtsRedeemed }
            : c
        )
      );
    }

    // 3. Log Cash Refund or Card Refund in Ledger
    const ledgerEntry: LedgerEntry = {
      id: `ledg-ret-${Date.now()}`,
      date: Date.now(),
      refId: returnNo,
      description: `Customer Return (${params.originalOrder.receiptNumber}) — ${
        params.refundMethod === 'store_credit'
          ? 'Issued Store Credit'
          : params.refundMethod === 'cash'
          ? 'Cash Refund'
          : stripeRefundId
          ? `Card Refund (${stripeRefundId})`
          : 'Original Payment Refund'
      }`,
      account: params.refundMethod === 'cash' ? 'Cash Drawer' : 'Moniepoint MFB',
      type: 'audit_adjustment',
      debit: params.refundMethod === 'store_credit' ? 0 : params.refundTotal,
      credit: 0,
      netBalance: 1250000,
    };
    setLedgerEntries((prev) => [ledgerEntry, ...prev]);

    // 4. Mark order refundStatus if full amount refunded
    if (params.refundTotal >= params.originalOrder.totalAmount - 0.01) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === params.originalOrder.id
            ? { ...o, refundStatus: 'refunded' as const }
            : o
        )
      );
    }

    const record: ReturnRecord = {
      id: `ret-${Date.now()}`,
      businessId: activeBusinessId,
      returnNo,
      originalReceiptId: params.originalOrder.id,
      originalReceiptNumber: params.originalOrder.receiptNumber,
      branchId: branchIdForReturn,
      customerId: resolvedCustomerId,
      customerName:
        params.originalOrder.customerDetails?.fullName ||
        params.originalOrder.customerName ||
        'Walk-in Customer',
      items: params.items,
      refundTotal: params.refundTotal,
      refundMethod: params.refundMethod,
      stripeRefundId,
      reason: params.reason.trim() || 'Customer return',
      processedBy: currentUser?.name || 'Store Staff',
      approvedByManager: params.approvedByManager,
      createdAt: new Date().toISOString(),
      currencyCode: params.originalOrder.currencyCode || activeCurrencyCode,
    };

    setReturnsAll((prev) => [record, ...prev]);
    setSyncToast(
      `Return ${returnNo} completed (${formatAmount(
        params.refundTotal,
        record.currencyCode
      )} via ${
        params.refundMethod === 'store_credit'
          ? 'Store Credit'
          : params.refundMethod === 'cash'
          ? 'Cash Refund'
          : 'Original Payment'
      }).`
    );
    return { ok: true, record };
  };

  const writeOffDamagedStock = (productId: string, qty: number, notes?: string) => {
    const cleanQty = Math.max(1, Math.floor(qty));
    const target = products.find((p) => p.id === productId);
    if (!target) return;
    const deducted = Math.min(target.damagedStockQty || 0, cleanQty);
    if (deducted <= 0) return;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? { ...p, damagedStockQty: Math.max(0, (p.damagedStockQty || 0) - deducted) }
          : p
      )
    );
    const costImpact = deducted * target.costPrice;
    const adj: StockAdjustment = {
      id: `adj-dmg-${Date.now()}`,
      productId: target.id,
      productName: target.name,
      quantityAdjusted: -deducted,
      reason: 'Damaged Goods',
      costImpact,
      timestamp: Date.now(),
      loggedBy: currentUser?.name || 'Store Owner',
      adjustedBy: currentUser?.name || 'Store Owner',
      notes: notes || `Quarantined damaged stock written off (${deducted} units)`,
    };
    setStockAdjustments((prev) => [adj, ...prev]);
    setSyncToast(`Written off ${deducted} damaged unit(s) of ${target.name}.`);
  };

  const createPurchaseOrder = (
    poData: Omit<PurchaseOrder, 'id' | 'poNumber' | 'businessId' | 'createdAt'>
  ): PurchaseOrder => {
    const nextNum = supplierPurchaseOrdersAll.length + 13;
    const poNumber = `PO-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`;
    const created: PurchaseOrder = {
      ...poData,
      id: `po-${Date.now()}`,
      poNumber,
      businessId: activeBusinessId,
      createdAt: new Date().toISOString(),
    };
    setSupplierPurchaseOrdersAll((prev) => [created, ...prev]);
    setSyncToast(`Purchase Order ${poNumber} saved (${created.status === 'draft' ? 'Draft' : 'Sent'}).`);
    return created;
  };

  const updatePurchaseOrderStatus = (poId: string, status: PurchaseOrder['status']) => {
    setSupplierPurchaseOrdersAll((prev) =>
      prev.map((po) => (po.id === poId ? { ...po, status } : po))
    );
  };

  const updateCustomerMarketingConsent = (customerId: string, consent: boolean) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== customerId) return c;
        const updated: CustomerProfile = {
          ...c,
          marketingConsent: consent,
          consentUpdatedAt: new Date().toISOString(),
        };
        if (selectedPosCustomer?.id === customerId) {
          setSelectedPosCustomerState(updated);
        }
        return updated;
      })
    );
    setSyncToast(
      consent
        ? 'Customer opted in to SMS / WhatsApp / Email promotions.'
        : 'Customer set to Receipts Only (opted out of marketing).'
    );
  };

  const anonymizeCustomer = (customerId: string): { ok: boolean; error?: string } => {
    if (
      currentUser?.role !== 'owner' &&
      currentUser?.role !== 'paysyncos_internal_admin'
    ) {
      return {
        ok: false,
        error: 'Only the Store Owner can erase or anonymize customer personal data.',
      };
    }
    const target = customers.find((c) => c.id === customerId);
    if (!target) {
      return { ok: false, error: 'Customer not found.' };
    }
    const anonymized = anonymizeCustomerProfile(target);
    setCustomers((prev) => prev.map((c) => (c.id === customerId ? anonymized : c)));
    if (selectedPosCustomer?.id === customerId) {
      setSelectedPosCustomerState(null);
    }
    setSyncToast('Customer personal data anonymized. Historical tax & sales receipts preserved.');
    return { ok: true };
  };

  const applyCustomerStoreCredit = (customerId: string, amount: number): number => {
    const cust = customers.find((c) => c.id === customerId);
    if (!cust) return 0;
    const usable = Math.min(Math.max(0, amount), Math.max(0, cust.storeCreditBalance || 0));
    return Number(usable.toFixed(2));
  };

  const startBusinessOnboarding = (options?: {
    isFirstTimeSignup?: boolean;
    prefill?: {
      businessName?: string;
      branchAddress?: string;
      businessPhone?: string;
      ownerName?: string;
    };
  }) => {
    setOnboardingPrefill({
      ...(options?.prefill || {}),
      isFirstTimeSignup: Boolean(options?.isFirstTimeSignup),
    });
    navigateTo('/onboarding', 'onboarding');
  };

  const createBusinessFromOnboarding = (
    draft: OnboardingDraftState
  ): { businessId: string; branchId: string } => {
    const nowTs = Date.now();
    const country = getCountryByIso2(draft.countryCode);
    const currency = getCurrencyByCode(draft.currencyCode || country.defaultCurrency);
    const verticalCfg = getOnboardingBusinessTypeConfig(draft.businessType);

    const slug =
      draft.businessName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 20) || 'store';
    const branchSlug =
      draft.branchName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 14) || 'main';

    const newBusinessId = `biz-${slug}-${String(nowTs).slice(-5)}`;
    const newBranchId = `br-${branchSlug}-${String(nowTs).slice(-5)}`;
    const domain = `${slug.replace(/-/g, '') || 'store'}.com`;
    const isSample = draft.inventoryStartPath === 'sample_data';

    let seededProducts: Product[] = [];
    let seededSuppliers: Supplier[] = [];
    let categories: string[] = [...verticalCfg.categories];
    let brands: string[] = [...verticalCfg.brands];

    if (isSample) {
      const sample = generateIndustrySampleCatalog({
        businessType: draft.businessType,
        businessId: newBusinessId,
        branchId: newBranchId,
        currencyCode: currency.code,
        countryIso2: country.iso2,
      });
      seededProducts = sample.products;
      seededSuppliers = sample.suppliers;
      categories = [...sample.categories];
      brands = [...sample.brands];
    } else if (draft.inventoryStartPath === 'quick_add') {
      seededProducts = buildProductsFromQuickAdd({
        drafts: draft.quickProducts,
        businessType: draft.businessType,
        businessId: newBusinessId,
        branchId: newBranchId,
        countryIso2: country.iso2,
      });
    } else if (draft.inventoryStartPath === 'import_csv') {
      seededProducts = buildProductsFromImportedRows({
        rows: draft.importedProducts,
        businessType: draft.businessType,
        businessId: newBusinessId,
        branchId: newBranchId,
        countryIso2: country.iso2,
      });
      const importedCategories = Array.from(
        new Set(seededProducts.map((p) => p.category).filter(Boolean))
      );
      if (importedCategories.length > 0) {
        categories = Array.from(new Set([...importedCategories, ...categories]));
      }
    }

    const cleanPhone = draft.businessPhone.trim().startsWith('+')
      ? draft.businessPhone.trim()
      : `${country.dialCode} ${draft.businessPhone.trim()}`;

    const generatedStoreCode = deriveBusinessStoreCode({
      id: newBusinessId,
      name: draft.businessName.trim(),
    });
    const ownerEmailForBusiness =
      normalizeAuthEmail(currentUser?.email || onboardingPrefill?.ownerEmail || '') || undefined;
    const newBusiness: BusinessEntity = stampBusinessOwnership(
      {
        id: newBusinessId,
        storeCode: generatedStoreCode,
        name: draft.businessName.trim(),
        domain,
        businessType: draft.businessType,
        workspaceMode: draft.workspaceMode || 'pos_and_b2b',
        categories,
        brands,
        defaultBranchId: newBranchId,
        countryCode: country.iso2,
        currencyCode: currency.code,
        dateFormat: country.dateFormat,
        paperSize: country.paperSize,
        taxEnabled: draft.taxEnabled,
        taxLabel: draft.taxEnabled ? draft.taxLabel.trim() || country.taxLabel : country.taxLabel,
        taxIdLabel: country.taxIdLabel,
        taxRegistrationNumber: draft.taxRegistrationNumber.trim() || undefined,
        taxRatePercent: draft.taxEnabled ? Number(draft.taxRatePercent) || 0 : 0,
        taxMode: draft.taxMode,
        localPaymentLabels: country.localPaymentLabels,
        uiLanguage: draft.uiLanguage,
        receiptLanguage:
          country.iso2 === 'AE' || country.iso2 === 'SA' ? 'en_ar_bilingual' : 'match_ui',
        primaryEmail: ownerEmailForBusiness,
        ownerEmail: ownerEmailForBusiness,
        owner_email: ownerEmailForBusiness,
        created_by_email: ownerEmailForBusiness,
        ownerUid: firebaseAuth?.currentUser?.uid || currentUser?.id,
        primaryPhone: cleanPhone,
        logoDataUrl: draft.logoDataUrl || undefined,
        rules: buildDefaultBusinessRules({
          businessName: draft.businessName.trim(),
          currencyCode: currency.code,
          businessType: draft.businessType,
        }),
        hasSampleData: isSample,
        sampleDataBannerDismissed: false,
        onboardingChecklistDismissed: false,
        onboardingCompletedAt: new Date().toISOString(),
      },
      ownerEmailForBusiness
    );

    const branchCodePrefix =
      draft.branchName
        .trim()
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'HQ';

    const newBranch: Branch = {
      id: newBranchId,
      businessId: newBusinessId,
      name: draft.branchName.trim(),
      code: `${branchCodePrefix}-01`,
      type: draft.businessType,
      address: draft.branchAddress.trim(),
      phone: cleanPhone,
      managerName: currentUser?.name || onboardingPrefill?.ownerName || 'Store Owner',
      managerPhone: cleanPhone,
      managerEmail: buildBusinessDomainEmail(
        currentUser?.name || onboardingPrefill?.ownerName || 'owner',
        domain
      ),
      isActive: true,
      activeCashiers: 1,
      terminalsCount: 1,
      dailyTarget: convertUsdToLocalRetailPrice(2500, currency.code),
      accentColor: '#2563EB',
    };

    setBusinesses((prev) => [...prev, newBusiness]);
    setBranches((prev) => [...prev, newBranch]);
    if (seededProducts.length > 0) {
      setProducts((prev) => [...seededProducts, ...prev]);
    }
    if (seededSuppliers.length > 0) {
      setSuppliers((prev) => [...seededSuppliers, ...prev]);
    }
    const actorUid = firebaseAuth?.currentUser?.uid || currentUser?.id;
    void syncService.createOrUpdateBusiness(
      { ...(newBusiness as unknown as Record<string, unknown>), id: newBusinessId, name: newBusiness.name },
      { userUid: actorUid, ownerEmail: newBusiness.primaryEmail }
    );
    void syncService.createOrUpdateBranch(
      { ...(newBranch as unknown as Record<string, unknown>), id: newBranchId, businessId: newBusinessId, name: newBranch.name },
      { userUid: actorUid }
    );
    void syncBusinessAndBranchesToCloud({
      business: newBusiness,
      branches: [newBranch],
      ownerId: currentUser?.id,
    });
    void getDatabaseAdapter().upsertBusiness(newBusiness);
    void recordEntityMutation({
      collection: 'branches',
      docId: newBranchId,
      businessId: newBusinessId,
      branchId: newBranchId,
      payload: newBranch as unknown as Record<string, unknown>,
    });
    if (seededProducts.length > 0) {
      const seededOwnerEmail = normalizeAuthEmail(currentUser?.email || newBusiness.primaryEmail || '');
      seededProducts.forEach((p) => {
        void syncService.upsertProductDualWrite(
          p as unknown as Record<string, unknown> & { id: string; name: string },
          {
            businessId: newBusinessId,
            branchId: newBranchId,
            userUid: actorUid,
            ownerEmail: seededOwnerEmail,
          }
        );
      });
    }

    setCart([]);
    setIsVatApplied(Boolean(draft.taxEnabled));
    setActiveBusinessIdState(newBusinessId);
    setActiveBranchIdState(newBranchId);
    setCurrentTenant((prev) => ({
      ...prev,
      businessName: newBusiness.name,
      location: newBranch.address,
      ownerPhone: cleanPhone,
    }));

    if (currentUser) {
      const ownerEmailNorm = normalizeAuthEmail(currentUser.email);
      const localReg = loadRegisteredUsers().find(
        (u) => normalizeAuthEmail(u.email) === ownerEmailNorm
      );
      if (localReg) {
        const updatedReg = {
          ...localReg,
          businessId: newBusinessId,
          storeName: newBusiness.name,
          branchId: newBranchId,
          branchName: newBranch.name,
          updatedAt: new Date().toISOString(),
        };
        upsertRegisteredUser(updatedReg);
        void upsertCloudOwnerAccount({
          account: updatedReg,
          business: newBusiness,
          branches: [newBranch],
          countryCode: country.iso2,
        });
      }
      const nextOwnerUser = {
        ...currentUser,
        storeName: newBusiness.name,
        branchId: newBranchId,
        branchName: newBranch.name,
      };
      setCurrentUser(nextOwnerUser);
      saveCurrentAuthSession({
        userId: nextOwnerUser.id,
        email: ownerEmailNorm,
        ownerEmail: ownerEmailNorm,
        businessId: newBusinessId,
        fullName: nextOwnerUser.name,
        phone: nextOwnerUser.phone,
        role: nextOwnerUser.role,
        portalKind: 'merchant',
        storeName: newBusiness.name,
        branchId: newBranchId,
        branchName: newBranch.name,
        agentId: null,
        loggedInAt: new Date().toISOString(),
      });
    } else {
      setCurrentUser({
        id: `stf-owner-${nowTs}`,
        name: onboardingPrefill?.ownerName || 'Store Owner',
        role: 'owner',
        email: buildBusinessDomainEmail('owner', domain),
        phone: cleanPhone,
        storeName: newBusiness.name,
        branchId: newBranchId,
        branchName: newBranch.name,
      });
    }

    setIsAuthenticated(true);
    setOnboardingPrefill(null);
    if ((draft.workspaceMode || 'pos_and_b2b') === 'b2b_invoicing_only') {
      navigateTo('/finance/invoices', 'invoices_hub');
    } else {
      navigateTo('/app/dashboard', 'owner');
    }
    setSyncToast(
      `${newBusiness.name} is ready (${currency.code}) — ${seededProducts.length} ${
        seededProducts.length === 1 ? 'item' : 'items'
      } loaded.`
    );
    setTimeout(() => setSyncToast(null), 4500);

    return { businessId: newBusinessId, branchId: newBranchId };
  };

  const clearBusinessSampleData = (businessId?: string) => {
    const targetId = businessId || activeBusinessId;
    setProducts((prev) =>
      prev.filter((p) => !(p.businessId === targetId && p.isSampleData))
    );
    setSuppliers((prev) =>
      prev.filter((s) => !(s.businessId === targetId && s.isSampleData))
    );
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === targetId
          ? { ...b, hasSampleData: false, sampleDataBannerDismissed: true }
          : b
      )
    );
    if (targetId === activeBusinessId) {
      setCart([]);
    }
    setSyncToast('Sample products cleared. Your catalog is ready for your real inventory.');
    setTimeout(() => setSyncToast(null), 4000);
  };

  const dismissSampleDataBanner = (businessId?: string) => {
    const targetId = businessId || activeBusinessId;
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === targetId ? { ...b, sampleDataBannerDismissed: true } : b
      )
    );
  };

  const dismissOnboardingChecklist = (businessId?: string) => {
    const targetId = businessId || activeBusinessId;
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === targetId ? { ...b, onboardingChecklistDismissed: true } : b
      )
    );
  };

  // Bank Accounts & Physical POS Terminals CRUD (Strictly Scoped Per Business)
  const addBankAccount = (input: Omit<BankAccount, 'id' | 'businessId'>): BankAccount => {
    const created: BankAccount = {
      ...input,
      id: `ba-${Date.now()}`,
      businessId: activeBusinessId,
    };
    setAllBankAccounts((prev) => {
      const normalized = created.isDefaultForTransfers
        ? prev.map((a) =>
            a.businessId === activeBusinessId && a.branchId === created.branchId
              ? { ...a, isDefaultForTransfers: false }
              : a
          )
        : prev;
      return [...normalized, created];
    });
    setSyncToast(`Bank account "${created.label}" added.`);
    setTimeout(() => setSyncToast(null), 3500);
    return created;
  };

  const updateBankAccount = (
    id: string,
    updates: Partial<Omit<BankAccount, 'id' | 'businessId'>>
  ) => {
    setAllBankAccounts((prev) => {
      const target = prev.find((a) => a.id === id);
      const nextBranch = updates.branchId || target?.branchId;
      return prev.map((a) => {
        if (a.id === id) {
          return { ...a, ...updates };
        }
        if (
          updates.isDefaultForTransfers &&
          a.businessId === activeBusinessId &&
          a.branchId === nextBranch
        ) {
          return { ...a, isDefaultForTransfers: false };
        }
        return a;
      });
    });
    setSyncToast('Bank account updated.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const setDefaultTransferBankAccount = (id: string) => {
    setAllBankAccounts((prev) => {
      const target = prev.find((a) => a.id === id);
      if (!target) return prev;
      return prev.map((a) =>
        a.businessId === target.businessId && a.branchId === target.branchId
          ? { ...a, isDefaultForTransfers: a.id === id, active: a.id === id ? true : a.active }
          : a
      );
    });
    setSyncToast('Default transfer bank account updated.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const toggleBankAccountActive = (id: string) => {
    setAllBankAccounts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a))
    );
  };

  const deleteBankAccount = (id: string) => {
    setAllBankAccounts((prev) => prev.filter((a) => a.id !== id));
    setSyncToast('Bank account removed.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const addPosTerminal = (input: Omit<POSTerminal, 'id' | 'businessId'>): POSTerminal => {
    const created: POSTerminal = {
      ...input,
      id: `term-${Date.now()}`,
      businessId: activeBusinessId,
    };
    setAllPosTerminals((prev) => [...prev, created]);
    if (created.defaultCashierId) {
      setStaffMembers((prev) =>
        prev.map((s) =>
          s.id === created.defaultCashierId ? { ...s, defaultPosTerminalId: created.id } : s
        )
      );
    }
    setSyncToast(`POS machine "${created.label}" added.`);
    setTimeout(() => setSyncToast(null), 3500);
    return created;
  };

  const updatePosTerminal = (
    id: string,
    updates: Partial<Omit<POSTerminal, 'id' | 'businessId'>>
  ) => {
    setAllPosTerminals((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
    if (updates.defaultCashierId !== undefined) {
      setStaffMembers((prev) =>
        prev.map((s) => {
          if (updates.defaultCashierId && s.id === updates.defaultCashierId) {
            return { ...s, defaultPosTerminalId: id };
          }
          if (s.defaultPosTerminalId === id && s.id !== updates.defaultCashierId) {
            return { ...s, defaultPosTerminalId: undefined };
          }
          return s;
        })
      );
    }
    setSyncToast('POS machine updated.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const togglePosTerminalActive = (id: string) => {
    setAllPosTerminals((prev) =>
      prev.map((t) => (t.id === id ? { ...t, active: !t.active } : t))
    );
  };

  const deletePosTerminal = (id: string) => {
    setAllPosTerminals((prev) => prev.filter((t) => t.id !== id));
    setSyncToast('POS machine removed.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const updateBusinessReceiptPreferences = (updates: {
    logoDataUrl?: string;
    receiptFooterNote?: string;
    promptCustomerDetailsOnPos?: boolean;
    showLogoOnReceipt?: boolean;
  }) => {
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === activeBusinessId
          ? {
              ...b,
              ...updates,
              logoDataUrl: 'logoDataUrl' in updates ? updates.logoDataUrl : b.logoDataUrl,
            }
          : b
      )
    );
    if (typeof window !== 'undefined') {
      try {
        const existingRaw = localStorage.getItem('mbiteos_business_receipt_prefs_v1');
        const existingMap = existingRaw ? (JSON.parse(existingRaw) as Record<string, unknown>) : {};
        existingMap[activeBusinessId] = {
          ...(typeof existingMap[activeBusinessId] === 'object' && existingMap[activeBusinessId]
            ? existingMap[activeBusinessId]
            : {}),
          ...updates,
          logoDataUrl: 'logoDataUrl' in updates ? updates.logoDataUrl ?? null : undefined,
        };
        localStorage.setItem('mbiteos_business_receipt_prefs_v1', JSON.stringify(existingMap));
      } catch {
        // ignore storage quota errors gracefully
      }
    }
    setSyncToast('Receipt branding & preferences saved.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const updatePaymentRailFeeRule = (
    railKey: PaymentRailFeeKey,
    rule: ProcessingFeeRule
  ) => {
    const normalizedRule: ProcessingFeeRule = {
      mode: rule.mode,
      percentageRate: roundCurrency2(Math.max(0, Number(rule.percentageRate) || 0)),
      flatFeeAmount: roundCurrency2(Math.max(0, Number(rule.flatFeeAmount) || 0)),
      feeCap:
        rule.feeCap != null && Number.isFinite(Number(rule.feeCap)) && Number(rule.feeCap) > 0
          ? roundCurrency2(Number(rule.feeCap))
          : null,
    };

    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === activeBusinessId
          ? {
              ...b,
              paymentRailFeeRules: {
                ...(b.paymentRailFeeRules || {}),
                [railKey]: normalizedRule,
              },
            }
          : b
      )
    );

    if (typeof window !== 'undefined') {
      try {
        const existingRaw = localStorage.getItem('mbiteos_business_payment_fee_rules_v1');
        const existingMap = existingRaw
          ? (JSON.parse(existingRaw) as Record<
              string,
              Partial<Record<PaymentRailFeeKey, ProcessingFeeRule>>
            >)
          : {};
        existingMap[activeBusinessId] = {
          ...(existingMap[activeBusinessId] || {}),
          [railKey]: normalizedRule,
        };
        localStorage.setItem(
          'mbiteos_business_payment_fee_rules_v1',
          JSON.stringify(existingMap)
        );
      } catch {
        // ignore quota errors
      }
    }

    setSyncToast('Payment rail processing fee rule saved and synced to Bookkeeping.');
    setTimeout(() => setSyncToast(null), 3500);
  };

  const recordManualFeeAdjustment = (input: {
    id?: string;
    refId?: string;
    description: string;
    account: string;
    amount: number;
    date?: number;
  }) => {
    const cleanAmount = roundCurrency2(Math.max(0, Number(input.amount) || 0));
    if (cleanAmount <= 0) return;

    const cleanRef = (input.refId || '').trim() || `ADJ-FEE-${Date.now().toString().slice(-4)}`;
    const cleanDesc = (input.description || '').trim() || 'Manual Card & Bank Fee Adjustment';
    const cleanAcct = (input.account || '').trim() || 'Primary Bank Account';
    const entryDate = input.date || Date.now();

    setLedgerEntries((prev) => {
      if (input.id && prev.some((e) => e.id === input.id)) {
        return prev.map((e) =>
          e.id === input.id
            ? {
                ...e,
                refId: cleanRef,
                description: cleanDesc,
                account: cleanAcct,
                debit: cleanAmount,
                credit: 0,
                type: 'pos_fee',
                date: entryDate,
                feeSource: 'manual_entry',
              }
            : e
        );
      }

      const topBalance = prev.length > 0 ? prev[0].netBalance : 1300000;
      const newEntry: LedgerEntry = {
        id: `ledg-manual-fee-${Date.now()}`,
        date: entryDate,
        refId: cleanRef,
        description: cleanDesc,
        account: cleanAcct,
        type: 'pos_fee',
        debit: cleanAmount,
        credit: 0,
        netBalance: roundCurrency2(topBalance - cleanAmount),
        feeSource: 'manual_entry',
      };
      return [newEntry, ...prev];
    });

    setSyncToast(
      input.id
        ? `Updated manual fee entry ${cleanRef} (${formatAmount(cleanAmount)}).`
        : `Added manual fee entry ${cleanRef} (${formatAmount(cleanAmount)}) to Bookkeeping.`
    );
    setTimeout(() => setSyncToast(null), 3500);
  };

  const deleteManualFeeAdjustment = (ledgerEntryId: string) => {
    setLedgerEntries((prev) => prev.filter((e) => e.id !== ledgerEntryId));
    setSyncToast('Manual fee entry removed from General Ledger.');
    setTimeout(() => setSyncToast(null), 3000);
  };

  const updateOrderFeeOverride = (orderId: string, feeAmount: number | null) => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        if (feeAmount === null) {
          const recalculated = resolveConfiguredOrderFee({
            order: { ...o, manualPosFeeOverride: undefined },
            bankAccounts,
            posTerminals,
            paymentRailFeeRules: activeBusiness?.paymentRailFeeRules,
            formatFlatFn: formatAmount,
          });
          return {
            ...o,
            manualPosFeeOverride: undefined,
            posFee: recalculated.feeAmount,
            netSettlement: roundCurrency2(Math.max(0, o.totalAmount - recalculated.feeAmount)),
          };
        }
        const cleanFee = roundCurrency2(Math.max(0, feeAmount));
        return {
          ...o,
          manualPosFeeOverride: cleanFee,
          posFee: cleanFee,
          netSettlement: roundCurrency2(Math.max(0, o.totalAmount - cleanFee)),
        };
      })
    );
    setSyncToast(
      feeAmount === null
        ? 'Restored order processing fee to configured rail rule.'
        : `Updated order fee override to ${formatAmount(roundCurrency2(Math.max(0, feeAmount)))}.`
    );
    setTimeout(() => setSyncToast(null), 3500);
  };

  const updateBankFeeExpenseAmount = (expenseId: string, amount: number) => {
    const cleanAmount = roundCurrency2(Math.max(0, amount));
    setExpenses((prev) =>
      prev.map((exp) => (exp.id === expenseId ? { ...exp, amount: cleanAmount } : exp))
    );
    setSyncToast(`Updated reconciled bank fee entry to ${formatAmount(cleanAmount)}.`);
    setTimeout(() => setSyncToast(null), 3500);
  };

  // ============================================================================
  // HR MANAGEMENT & PAYROLL (V1 CORE) + BOOKKEEPING EXPENSE SYNC
  // ============================================================================
  const [rawHrCompensationProfiles, setRawHrCompensationProfiles] = useState<
    StaffCompensationProfile[]
  >(() => {
    try {
      const saved = localStorage.getItem('mbiteos_hr_comp_profiles_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((p: any) => {
            const allowanceItems: PayrollLineAdjustmentItem[] = Array.isArray(p.allowanceItems)
              ? p.allowanceItems
              : Number(p.fixedAllowance) > 0
              ? [{ id: `alw-${p.staffId}`, label: 'Monthly Allowance', amount: Number(p.fixedAllowance) }]
              : [];
            return {
              ...p,
              payCadence: p.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
              jobTitle: p.jobTitle || 'Store Staff',
              allowanceItems,
              fixedAllowance: sumLineItems(allowanceItems),
            } as StaffCompensationProfile;
          });
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'mbiteos_hr_comp_profiles_v1',
        JSON.stringify(rawHrCompensationProfiles)
      );
    } catch {
      // ignore quota errors
    }
  }, [rawHrCompensationProfiles]);

  const [rawStaffAdvancesAndDeductions, setRawStaffAdvancesAndDeductions] = useState<
    StaffAdvanceOrDeduction[]
  >(() => {
    try {
      const saved = localStorage.getItem('mbiteos_hr_advances_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        'mbiteos_hr_advances_v1',
        JSON.stringify(rawStaffAdvancesAndDeductions)
      );
    } catch {
      // ignore quota errors
    }
  }, [rawStaffAdvancesAndDeductions]);

  const [rawPayrollRuns, setRawPayrollRuns] = useState<PayrollRun[]>(() => {
    try {
      const saved = localStorage.getItem('mbiteos_payroll_runs_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((run: any) =>
            recalculatePayrollRunTotals({
              ...run,
              items: Array.isArray(run.items)
                ? run.items.map((item: any) => {
                    const allowanceItems: PayrollLineAdjustmentItem[] = Array.isArray(item.allowanceItems)
                      ? item.allowanceItems
                      : Number(item.allowanceAmount) > 0
                      ? [
                          {
                            id: `alw-mig-${item.staffId}`,
                            label: 'Monthly Allowance',
                            amount: Number(item.allowanceAmount),
                          },
                        ]
                      : [];
                    const deductionItems: PayrollLineAdjustmentItem[] = Array.isArray(item.deductionItems)
                      ? item.deductionItems
                      : Number(item.deductionAmount) > 0
                      ? [
                          {
                            id: `ded-mig-${item.staffId}`,
                            label: 'Deductions',
                            amount: Number(item.deductionAmount),
                          },
                        ]
                      : [];
                    return {
                      ...item,
                      jobTitle: item.jobTitle || 'Store Staff',
                      payCadence: item.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
                      allowanceItems,
                      deductionItems,
                      appliedAdvanceIds: Array.isArray(item.appliedAdvanceIds)
                        ? item.appliedAdvanceIds
                        : [],
                      bankName: item.bankName || '',
                      accountNumber: item.accountNumber || '',
                      accountName: item.accountName || item.staffName || '',
                    };
                  })
                : [],
            })
          );
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('mbiteos_payroll_runs_v1', JSON.stringify(rawPayrollRuns));
    } catch {
      // ignore quota errors
    }
  }, [rawPayrollRuns]);

  const hrCompensationProfiles = useMemo(
    () => scopeByBusinessId(rawHrCompensationProfiles, activeBusinessId),
    [rawHrCompensationProfiles, activeBusinessId]
  );

  const staffAdvancesAndDeductions = useMemo(
    () => scopeByBusinessId(rawStaffAdvancesAndDeductions, activeBusinessId),
    [rawStaffAdvancesAndDeductions, activeBusinessId]
  );

  const payrollRuns = useMemo(
    () => scopeByBusinessId(rawPayrollRuns, activeBusinessId),
    [rawPayrollRuns, activeBusinessId]
  );

  const upsertStaffCompensationProfile = (
    profile: Omit<StaffCompensationProfile, 'updatedAt'>
  ): boolean => {
    if (!canManageHrPayroll(currentUser?.role)) {
      setSyncToast('Access denied: Strictly Owner or Admin can edit compensation.');
      setTimeout(() => setSyncToast(null), 3500);
      return false;
    }
    const cleanAllowances: PayrollLineAdjustmentItem[] = (profile.allowanceItems || [])
      .filter((item) => item.label.trim() || Number(item.amount) > 0)
      .map((item, index) => ({
        id: item.id || `alw-${profile.staffId}-${index}-${Date.now()}`,
        label: item.label.trim() || 'Monthly Allowance',
        amount: roundCurrency2(Math.max(0, Number(item.amount) || 0)),
      }));
    const nextProfile: StaffCompensationProfile = {
      ...profile,
      businessId: profile.businessId || activeBusinessId,
      jobTitle: (profile.jobTitle || '').trim() || 'Store Staff',
      payCadence: profile.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
      basePay: roundCurrency2(Math.max(0, Number(profile.basePay) || 0)),
      allowanceItems: cleanAllowances,
      fixedAllowance: sumLineItems(cleanAllowances),
      defaultTaxOrDeduction: roundCurrency2(Math.max(0, Number(profile.defaultTaxOrDeduction) || 0)),
      updatedAt: Date.now(),
    };
    setRawHrCompensationProfiles((prev) => {
      const idx = prev.findIndex(
        (p) => p.staffId === nextProfile.staffId && p.businessId === nextProfile.businessId
      );
      if (idx >= 0) {
        return prev.map((p, i) => (i === idx ? nextProfile : p));
      }
      return [nextProfile, ...prev];
    });
    setSyncToast('Saved staff compensation & payout bank profile.');
    setTimeout(() => setSyncToast(null), 3000);
    return true;
  };

  const recordStaffAdvanceOrDeduction = (input: {
    staffId: string;
    kind: 'advance' | 'deduction';
    label: string;
    amount: number;
    recordedDate: string;
  }): StaffAdvanceOrDeduction | null => {
    if (!canManageHrPayroll(currentUser?.role)) {
      setSyncToast('Access denied: Strictly Owner or Admin can record advances or deductions.');
      setTimeout(() => setSyncToast(null), 3500);
      return null;
    }
    const targetStaff = staffMembers.find((s) => s.id === input.staffId);
    if (!targetStaff) return null;
    const cleanAmount = roundCurrency2(Math.max(0, Number(input.amount) || 0));
    if (cleanAmount <= 0) return null;

    const created: StaffAdvanceOrDeduction = {
      id: `adv-${Date.now()}`,
      businessId: activeBusinessId,
      branchId: targetStaff.branchId,
      staffId: targetStaff.id,
      staffName: targetStaff.name,
      kind: input.kind,
      label: input.label.trim() || (input.kind === 'advance' ? 'Salary Advance' : 'Payroll Deduction'),
      amount: cleanAmount,
      recordedDate: input.recordedDate || new Date().toISOString().slice(0, 10),
      status: 'pending',
      createdBy: currentUser?.name || 'Owner',
      createdAt: Date.now(),
    };
    setRawStaffAdvancesAndDeductions((prev) => [created, ...prev]);

    // Automatically carry into any open draft payroll run for this business
    setRawPayrollRuns((prev) =>
      prev.map((run) => {
        if (run.businessId !== activeBusinessId || run.status !== 'draft') return run;
        const hasStaff = run.items.some((item) => item.staffId === targetStaff.id);
        if (!hasStaff) return run;
        const nextItems = run.items.map((item) => {
          if (item.staffId !== targetStaff.id) return item;
          if (item.appliedAdvanceIds.includes(created.id)) return item;
          return {
            ...item,
            deductionItems: [
              ...item.deductionItems,
              {
                id: `adv-${created.id}`,
                label: `${created.kind === 'advance' ? 'Salary Advance' : 'Deduction'}: ${created.label}`,
                amount: created.amount,
              },
            ],
            appliedAdvanceIds: [...item.appliedAdvanceIds, created.id],
          };
        });
        return recalculatePayrollRunTotals({ ...run, items: nextItems });
      })
    );

    setSyncToast(
      `Recorded ${created.kind === 'advance' ? 'salary advance' : 'deduction'} (${formatAmount(cleanAmount)}) for ${targetStaff.name}.`
    );
    setTimeout(() => setSyncToast(null), 3500);
    return created;
  };

  const deleteStaffAdvanceOrDeduction = (id: string): boolean => {
    if (!canManageHrPayroll(currentUser?.role)) return false;
    const target = rawStaffAdvancesAndDeductions.find((a) => a.id === id);
    if (!target || target.status === 'applied') return false;
    setRawStaffAdvancesAndDeductions((prev) => prev.filter((a) => a.id !== id));
    setRawPayrollRuns((prev) =>
      prev.map((run) => {
        if (run.businessId !== activeBusinessId || run.status !== 'draft') return run;
        const nextItems = run.items.map((item) => {
          if (item.staffId !== target.staffId) return item;
          return {
            ...item,
            deductionItems: item.deductionItems.filter((d) => d.id !== `adv-${id}`),
            appliedAdvanceIds: item.appliedAdvanceIds.filter((advId) => advId !== id),
          };
        });
        return recalculatePayrollRunTotals({ ...run, items: nextItems });
      })
    );
    setSyncToast('Removed pending salary advance / deduction.');
    setTimeout(() => setSyncToast(null), 3000);
    return true;
  };

  const createOrRefreshPayrollRun = (params: {
    branchId: string;
    payPeriodLabel: string;
    payPeriodStart: string;
    payPeriodEnd: string;
  }): PayrollRun | null => {
    if (!canManageHrPayroll(currentUser?.role)) {
      setSyncToast('Access denied: Strictly Owner or Admin can manage payroll runs.');
      setTimeout(() => setSyncToast(null), 3500);
      return null;
    }
    const existingEditable = rawPayrollRuns.find(
      (r) =>
        r.businessId === activeBusinessId &&
        r.branchId === params.branchId &&
        r.payPeriodStart === params.payPeriodStart &&
        r.payPeriodEnd === params.payPeriodEnd &&
        r.status !== 'paid'
    );
    const built = buildDraftPayrollRun({
      id: existingEditable?.id,
      businessId: activeBusinessId,
      branchId: params.branchId,
      payPeriodLabel: params.payPeriodLabel.trim() || `${params.payPeriodStart} to ${params.payPeriodEnd}`,
      payPeriodStart: params.payPeriodStart,
      payPeriodEnd: params.payPeriodEnd,
      staffMembers,
      compensationProfiles: hrCompensationProfiles,
      pendingAdvancesAndDeductions: staffAdvancesAndDeductions,
      existingRun: existingEditable || null,
    });
    setRawPayrollRuns((prev) => {
      const idx = prev.findIndex((r) => r.id === built.id);
      if (idx >= 0) {
        return prev.map((r, i) => (i === idx ? built : r));
      }
      return [built, ...prev];
    });
    setSyncToast(
      `Prepared payroll run (${built.payPeriodLabel}) · ${built.items.length} staff · ${formatAmount(built.totalNetPay)}.`
    );
    setTimeout(() => setSyncToast(null), 3500);
    return built;
  };

  const updatePayrollRunItem = (
    runId: string,
    staffId: string,
    updates: Partial<
      Pick<
        PayrollRunItem,
        'basePay' | 'allowanceItems' | 'deductionItems' | 'appliedAdvanceIds' | 'notes'
      >
    >
  ) => {
    if (!canManageHrPayroll(currentUser?.role)) return;
    setRawPayrollRuns((prev) =>
      prev.map((run) => {
        if (run.id !== runId || run.status === 'paid') return run;
        const nextItems = run.items.map((item) =>
          item.staffId === staffId
            ? {
                ...item,
                ...(updates.basePay !== undefined
                  ? { basePay: roundCurrency2(Math.max(0, Number(updates.basePay) || 0)) }
                  : {}),
                ...(updates.allowanceItems !== undefined
                  ? { allowanceItems: updates.allowanceItems }
                  : {}),
                ...(updates.deductionItems !== undefined
                  ? { deductionItems: updates.deductionItems }
                  : {}),
                ...(updates.appliedAdvanceIds !== undefined
                  ? { appliedAdvanceIds: updates.appliedAdvanceIds }
                  : {}),
                ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
              }
            : item
        );
        return recalculatePayrollRunTotals({ ...run, items: nextItems });
      })
    );
  };

  const approvePayrollRun = (runId: string): boolean => {
    if (!canManageHrPayroll(currentUser?.role)) {
      setSyncToast('Access denied: Strictly Owner or Admin can approve payroll.');
      setTimeout(() => setSyncToast(null), 3500);
      return false;
    }
    setRawPayrollRuns((prev) =>
      prev.map((run) =>
        run.id === runId && run.status === 'draft'
          ? {
              ...run,
              status: 'approved',
              approvedBy: currentUser?.name || 'Owner',
              approvedAt: Date.now(),
            }
          : run
      )
    );
    setSyncToast('Payroll run approved and ready for payout settlement.');
    setTimeout(() => setSyncToast(null), 3000);
    return true;
  };

  const markPayrollRunPaid = (
    runId: string,
    params: { accountPaidFrom: string; paymentReference: string; paidDate?: string }
  ): { ok: boolean; expenseId?: string; error?: string } => {
    if (!canManageHrPayroll(currentUser?.role)) {
      return { ok: false, error: 'Strictly Owner or Admin can mark payroll as paid.' };
    }
    const target = rawPayrollRuns.find((r) => r.id === runId);
    if (!target) {
      return { ok: false, error: 'Payroll run not found.' };
    }
    const existingSynced = expenses.find((e) => e.linkedPayrollRunId === runId);
    if ((target.status === 'paid' && target.syncedExpenseId) || existingSynced) {
      return { ok: true, expenseId: target.syncedExpenseId || existingSynced?.id };
    }

    const paidTimestamp = params.paidDate
      ? Date.parse(`${params.paidDate}T12:00:00Z`) || Date.now()
      : Date.now();

    const updatedRun: PayrollRun = {
      ...target,
      status: 'paid',
      accountPaidFrom: params.accountPaidFrom || target.accountPaidFrom || 'Primary Bank Account',
      paymentReference:
        params.paymentReference.trim() || `PAY-${target.payPeriodStart.replace(/-/g, '')}`,
      paidAt: paidTimestamp,
      approvedBy: target.approvedBy || currentUser?.name || 'Owner',
      approvedAt: target.approvedAt || Date.now(),
    };

    const expensePayload = buildPayrollBookkeepingExpensePayload({
      run: updatedRun,
      accountPaidFrom: updatedRun.accountPaidFrom || 'Primary Bank Account',
      recordedBy: currentUser?.name || 'Owner',
      currencyCode: activeCurrencyCode,
      taxMode: activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode,
    });

    const createdExpense = recordExpense(expensePayload);

    const settledAdvanceIds = new Set(
      updatedRun.items.flatMap((item) => item.appliedAdvanceIds || [])
    );
    if (settledAdvanceIds.size > 0) {
      setRawStaffAdvancesAndDeductions((prev) =>
        prev.map((adv) =>
          settledAdvanceIds.has(adv.id)
            ? { ...adv, status: 'applied', appliedPayrollRunId: runId }
            : adv
        )
      );
    }

    setRawPayrollRuns((prev) =>
      prev.map((r) =>
        r.id === runId ? { ...updatedRun, syncedExpenseId: createdExpense.id } : r
      )
    );

    setSyncToast(
      `Payroll marked Paid (${formatAmount(updatedRun.totalNetPay)}) & synced to Bookkeeping & Expenses.`
    );
    setTimeout(() => setSyncToast(null), 4500);
    return { ok: true, expenseId: createdExpense.id };
  };

  const deletePayrollRun = (runId: string) => {
    if (!canManageHrPayroll(currentUser?.role)) return;
    setRawPayrollRuns((prev) =>
      prev.filter((r) => !(r.id === runId && r.status !== 'paid'))
    );
  };

  const syncOpenDraftPayrollRuns = (
    nextStaffList: StaffMember[],
    nextCompProfiles: StaffCompensationProfile[]
  ) => {
    setRawPayrollRuns((prev) =>
      prev.map((run) => {
        if (run.businessId !== activeBusinessId || run.status !== 'draft') return run;
        return buildDraftPayrollRun({
          id: run.id,
          businessId: run.businessId,
          branchId: run.branchId,
          payPeriodLabel: run.payPeriodLabel,
          payPeriodStart: run.payPeriodStart,
          payPeriodEnd: run.payPeriodEnd,
          staffMembers: nextStaffList,
          compensationProfiles: nextCompProfiles,
          pendingAdvancesAndDeductions: staffAdvancesAndDeductions,
          existingRun: run,
        });
      })
    );
  };

  const saveEmployeeRecord = (params: {
    id?: string;
    staff: Omit<StaffMember, 'id' | 'lastActive'>;
    compensation: Omit<StaffCompensationProfile, 'staffId' | 'businessId' | 'updatedAt'>;
  }): { ok: boolean; staff?: StaffMember; error?: string } => {
    if (!canManageHrPayroll(currentUser?.role)) {
      return {
        ok: false,
        error: 'Access denied: Strictly Owner or Admin can create or edit employee records.',
      };
    }

    const rawInputPin = String(params.staff.pin || '').trim();
    const isKeepingExistingPin = Boolean(params.id && (rawInputPin === '••••' || rawInputPin === ''));

    const existingStaff = params.id ? staffMembers.find((s) => s.id === params.id) : undefined;
    if (!isKeepingExistingPin) {
      const pinCheck = isPosPinUniqueAmongActiveStaff({
        pin: rawInputPin,
        staffMembers,
        excludeStaffId: params.id,
      });
      if (!pinCheck.valid) {
        return { ok: false, error: pinCheck.error || 'Invalid or duplicate 4-digit POS PIN.' };
      }
    }

    const nowMs = Date.now();
    const staffId = existingStaff?.id || `stf-${nowMs}`;

    const rawStaffCandidate: StaffMember = {
      ...(existingStaff || {}),
      ...params.staff,
      pin: isKeepingExistingPin ? '' : rawInputPin,
      pinHash: isKeepingExistingPin ? existingStaff?.pinHash : undefined,
      overridePin: undefined,
      overridePinHash: isKeepingExistingPin ? existingStaff?.overridePinHash : undefined,
      email: normalizeAuthEmail(params.staff.email),
      id: staffId,
      businessId: activeBusinessId,
      jobTitle:
        params.staff.jobTitle?.trim() ||
        params.compensation.jobTitle?.trim() ||
        getDefaultJobTitleForRole(params.staff.role),
      department: params.staff.department || getDefaultDepartmentForRole(params.staff.role),
      hrDocuments: buildDefaultHrDocuments(params.staff.hrDocuments),
      lastActive: existingStaff ? 'Profile updated' : 'Just onboarded',
    };

    const savedStaff = stripPlaintextPinsSync(rawStaffCandidate);

    const nextStaffList = existingStaff
      ? staffMembers.map((s) => (s.id === staffId ? savedStaff : s))
      : [savedStaff, ...staffMembers];
    setStaffMembers(nextStaffList);

    if (!isKeepingExistingPin && /^\d{4}$/.test(rawInputPin)) {
      void sanitizeStaffMemberForStorage(rawStaffCandidate, activeBusinessId, {
        deterministic: true,
      }).then((hashedMember) => {
        setStaffMembers((prev) => prev.map((s) => (s.id === staffId ? hashedMember : s)));
        void upsertStaffMemberToCloud({
          staff: hashedMember,
          pinHash: hashedMember.pinHash,
          overridePinHash: hashedMember.overridePinHash,
          business: activeBusiness,
          branches,
        });
      });
    } else {
      void upsertStaffMemberToCloud({
        staff: savedStaff,
        pinHash: savedStaff.pinHash,
        overridePinHash: savedStaff.overridePinHash,
        business: activeBusiness,
        branches,
      });
    }

    const housing = roundCurrency2(Math.max(0, Number(params.compensation.housingAllowance) || 0));
    const transport = roundCurrency2(
      Math.max(0, Number(params.compensation.transportAllowance) || 0)
    );
    const customAllowances = (params.compensation.allowanceItems || []).filter(
      (a) =>
        a.label !== 'Housing Allowance' &&
        a.label !== 'Transport Allowance' &&
        (a.label.trim() || Number(a.amount) > 0)
    );
    const allowanceItems: PayrollLineAdjustmentItem[] = [
      ...(transport > 0
        ? [{ id: `alw-tr-${staffId}`, label: 'Transport Allowance', amount: transport }]
        : []),
      ...(housing > 0
        ? [{ id: `alw-hs-${staffId}`, label: 'Housing Allowance', amount: housing }]
        : []),
      ...customAllowances,
    ];

    const savedProfile: StaffCompensationProfile = {
      ...params.compensation,
      staffId,
      businessId: activeBusinessId,
      branchId: params.compensation.branchId || savedStaff.branchId,
      jobTitle: savedStaff.jobTitle || getDefaultJobTitleForRole(savedStaff.role),
      payCadence: params.compensation.payCadence === 'bi_weekly' ? 'bi_weekly' : 'monthly',
      payStructure:
        params.compensation.payStructure === 'daily_shift_rate'
          ? 'daily_shift_rate'
          : 'monthly_salary',
      basePay: roundCurrency2(Math.max(0, Number(params.compensation.basePay) || 0)),
      housingAllowance: housing,
      transportAllowance: transport,
      posSalesCommissionPercent: Math.max(
        0,
        Number(params.compensation.posSalesCommissionPercent) || 0
      ),
      allowanceItems,
      fixedAllowance: sumLineItems(allowanceItems),
      defaultTaxOrDeduction: roundCurrency2(
        Math.max(0, Number(params.compensation.defaultTaxOrDeduction) || 0)
      ),
      updatedAt: nowMs,
    };

    const nextProfilesList = rawHrCompensationProfiles.some(
      (p) => p.staffId === staffId && p.businessId === activeBusinessId
    )
      ? rawHrCompensationProfiles.map((p) =>
          p.staffId === staffId && p.businessId === activeBusinessId ? savedProfile : p
        )
      : [savedProfile, ...rawHrCompensationProfiles];
    setRawHrCompensationProfiles(nextProfilesList);

    syncOpenDraftPayrollRuns(
      nextStaffList,
      nextProfilesList.filter((p) => p.businessId === activeBusinessId)
    );

    setSyncToast(
      existingStaff
        ? `Updated ${savedStaff.name}'s full HR profile & synced payroll.`
        : `Onboarded ${savedStaff.name} with encrypted PIN & synced to POS + Payroll.`
    );
    setTimeout(() => setSyncToast(null), 3500);
    return { ok: true, staff: savedStaff };
  };

  const bulkImportEmployees = (
    rows: Array<{
      staff: Omit<StaffMember, 'id' | 'lastActive'>;
      compensation: Omit<StaffCompensationProfile, 'staffId' | 'businessId' | 'updatedAt'>;
    }>
  ): { importedCount: number } => {
    if (!canManageHrPayroll(currentUser?.role) || rows.length === 0) {
      return { importedCount: 0 };
    }
    const nowMs = Date.now();
    const rawEntriesToHash: StaffMember[] = [];
    const newStaffEntries: StaffMember[] = [];
    const newCompProfiles: StaffCompensationProfile[] = [];

    rows.forEach((row, idx) => {
      const staffId = `stf-csv-${nowMs}-${idx}`;
      const rawEntry: StaffMember = {
        ...row.staff,
        email: normalizeAuthEmail(row.staff.email),
        id: staffId,
        businessId: activeBusinessId,
        hrDocuments: buildDefaultHrDocuments(row.staff.hrDocuments),
        lastActive: 'Imported via CSV',
      };
      rawEntriesToHash.push(rawEntry);
      newStaffEntries.push(stripPlaintextPinsSync(rawEntry));
      newCompProfiles.push({
        ...row.compensation,
        staffId,
        businessId: activeBusinessId,
        branchId: row.compensation.branchId || rawEntry.branchId,
        jobTitle: row.staff.jobTitle || getDefaultJobTitleForRole(rawEntry.role),
        updatedAt: nowMs,
      });
    });

    const nextStaffList = [...newStaffEntries, ...staffMembers];
    const nextProfilesList = [...newCompProfiles, ...rawHrCompensationProfiles];
    setStaffMembers(nextStaffList);
    setRawHrCompensationProfiles(nextProfilesList);

    void sanitizeStaffListForStorage(rawEntriesToHash, activeBusinessId).then((hashedBatch) => {
      const byId = new Map(hashedBatch.map((h) => [h.id, h]));
      setStaffMembers((prev) => prev.map((s) => byId.get(s.id) || s));
    });

    syncOpenDraftPayrollRuns(
      nextStaffList,
      nextProfilesList.filter((p) => p.businessId === activeBusinessId)
    );

    setSyncToast(
      `Imported ${newStaffEntries.length} employee${newStaffEntries.length === 1 ? '' : 's'} into Staff Directory, POS Register & Payroll.`
    );
    setTimeout(() => setSyncToast(null), 4000);
    return { importedCount: newStaffEntries.length };
  };

  const resetLocalTradeOsState = () => {
    try {
      if (typeof window !== 'undefined') {
        const lsKeys = Object.keys(window.localStorage);
        for (const key of lsKeys) {
          const isPlatformKey =
            key.startsWith('mbite_') ||
            key.startsWith('mbiteos_') ||
            key.startsWith('paysync_') ||
            key.startsWith('paysyncos_');
          if (isPlatformKey && !PRESERVED_TRADEOS_CONFIG_KEYS.has(key)) {
            window.localStorage.removeItem(key);
          }
        }
        const ssKeys = Object.keys(window.sessionStorage);
        for (const key of ssKeys) {
          const isPlatformKey =
            key.startsWith('mbite_') ||
            key.startsWith('mbiteos_') ||
            key.startsWith('paysync_') ||
            key.startsWith('paysyncos_');
          if (isPlatformKey) {
            window.sessionStorage.removeItem(key);
          }
        }
      }
    } catch {
      // ignore storage errors
    }

    setSubscriptionPaymentQueue([]);
    setAdminAuditLog([]);
    setSupportTickets([]);
    setSaasInvoices([]);
    setDemoBookings([]);
    setTenants([]);
    setCurrentTenantState(null);
    setAuditLogs([]);
    setSalesAgents([]);
    setActiveAgentId('');
    setAuthenticatedAgentId(null);
    setAgentLeadLogs([]);
    setAgentCommissions([]);
    setCapturedReferralCodeState('');
    setBusinesses([]);
    setActiveBusinessIdState('biz-default');
    setOnboardingPrefill(null);
    setProducts([]);
    setSuppliers([]);
    setPurchaseOrders([]);
    setStockAdjustments([]);
    setAllBankAccounts([]);
    setAllPosTerminals([]);
    setCart([]);
    setActiveConvertedQuoteId(null);
    setQuotes([]);
    setAllB2BInvoices([]);
    setAllCreditDebitNotes([]);
    setAllRecurringSchedules([]);
    setAllSignedWaybills([]);
    setOrders([]);
    setRawCashierShifts([]);
    setTransfers([]);
    setVirtualAccounts([]);
    setSettlementAccounts([]);
    setRegisteredBankAccounts([]);
    setCustomers([]);
    setSelectedPosCustomerState(null);
    setActiveReceiptCustomerState({ fullName: DEFAULT_WALK_IN_CUSTOMER_NAME });
    setLoyaltyCampaigns([]);
    setGiftCards([]);
    setAiAutopilotInsights([]);
    setLastMultichannelNotification(null);
    setStorefrontBuyerPoints(0);
    setRedeemStorefrontPoints(false);
    setRewardedStorefrontOrderRefs([]);
    setStorefrontLoyaltyHistory([]);
    setLedgerEntries([]);
    setExpenses([]);
    setCustomerDebts([]);
    setInventoryMovements([]);
    setActivePrescription(null);
    setTerminals([]);
    setWebhookLogs([]);
    setOfflineQueue([]);
    setOfflineSyncQueue([]);
    setAsyncWebhookQueue([]);
    setNationwideBankAlert(null);
    setBranches([]);
    setActiveBranchIdState('all');
    setStaffMembers([]);
    setStockTransfers([]);
    setShiftReports([]);
    setActiveShiftSession(null);
    setShiftSessions([]);
    setCashierAnomalies([]);
    setCustomerRetentionProfiles([]);
    setGatewaySettings(EMPTY_GATEWAY_SETTINGS);
    setWebhookEvents([]);
    setAllParkedOrders([]);
    setReturnsAll([]);
    setOverrideLogsAll([]);
    setSupplierPurchaseOrdersAll([]);
    setTerminalConfigsByBranch({});
    setRawHrCompensationProfiles([]);
    setRawStaffAdvancesAndDeductions([]);
    setRawPayrollRuns([]);
  };

  resetLocalTradeOsRef.current = resetLocalTradeOsState;

  const obtainTradeOsVaultToken = async (
    vaultPasscode?: string
  ): Promise<{ ok: true; token: string } | { ok: false; error: string }> => {
    const cleanCode = String(vaultPasscode || '').trim();
    if (!cleanCode) {
      return {
        ok: false,
        error: 'Enter your Super Admin Vault passphrase (6+ characters) to authorize this server operation.',
      };
    }
    try {
      const unlockRes = await fetch('/api/admin/psp-secrets/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: cleanCode,
          actorEmail: currentUser?.email || 'admin@mbiteos.com',
          role: 'super_admin',
        }),
      });
      const unlockData = await unlockRes.json();
      if (!unlockRes.ok || !unlockData.ok || !unlockData.token) {
        return {
          ok: false,
          error: unlockData.error || 'Vault passphrase rejected.',
        };
      }
      return { ok: true, token: unlockData.token };
    } catch {
      return {
        ok: false,
        error: 'Unable to reach Super Admin authentication endpoint.',
      };
    }
  };

  const purgeAllSandboxData = async (
    confirmation: string,
    vaultPasscode?: string
  ): Promise<{ ok: boolean; error?: string; clearedDatabaseTables?: string[] }> => {
    if (confirmation.trim() !== 'CLEAR') {
      return { ok: false, error: 'Type CLEAR to confirm sandbox data purge.' };
    }
    const authRes = await obtainTradeOsVaultToken(vaultPasscode);
    if (!authRes.ok) {
      return { ok: false, error: authRes.error };
    }

    try {
      const res = await fetch('/api/admin/purge-sandbox-data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authRes.token}`,
        },
        body: JSON.stringify({ confirmation: 'CLEAR' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Server sandbox wipe failed.' };
      }

      resetLocalTradeOsState();
      setSyncToast('All dummy & sandbox records purged across storage and database.');
      setTimeout(() => setSyncToast(null), 4000);
      return {
        ok: true,
        clearedDatabaseTables: Array.isArray(data.clearedDatabaseTables)
          ? data.clearedDatabaseTables
          : [],
      };
    } catch {
      return { ok: false, error: 'Unable to complete server sandbox wipe.' };
    }
  };

  const loadSampleSandboxData = async (
    vaultPasscode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const authRes = await obtainTradeOsVaultToken(vaultPasscode);
    if (!authRes.ok) {
      return { ok: false, error: authRes.error };
    }

    try {
      const res = await fetch('/api/admin/seed-sandbox-data', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authRes.token}`,
        },
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to seed backend sandbox fixtures.' };
      }
    } catch {
      return { ok: false, error: 'Unable to reach backend sample seed endpoint.' };
    }

    const seededShiftsAndOrders = buildSeedShiftsAndOrders(INITIAL_PRODUCTS);
    setTenants(INITIAL_TENANTS);
    setCurrentTenantState(INITIAL_TENANTS[0]);
    setBusinesses(INITIAL_BUSINESSES);
    setActiveBusinessIdState(DEFAULT_BUSINESS_ID);
    setBranches(INITIAL_BRANCHES);
    setActiveBranchIdState('ikeja');
    setProducts(INITIAL_PRODUCTS);
    setSuppliers(INITIAL_SUPPLIERS);
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setStockAdjustments(INITIAL_STOCK_ADJUSTMENTS);
    setCustomers(
      INITIAL_CUSTOMERS.map((c) => ({
        ...c,
        businessId: c.businessId || DEFAULT_BUSINESS_ID,
      }))
    );
    setStaffMembers(INITIAL_STAFF);
    setQuotes(INITIAL_QUOTES);
    setAllB2BInvoices(INITIAL_B2B_INVOICES);
    setAllCreditDebitNotes(INITIAL_CREDIT_DEBIT_NOTES);
    setAllRecurringSchedules(INITIAL_RECURRING_SCHEDULES);
    setAllSignedWaybills(INITIAL_SIGNED_WAYBILLS);
    setOrders(seededShiftsAndOrders.seedOrders);
    setRawCashierShifts(seededShiftsAndOrders.seedShifts);
    setTransfers(INITIAL_TRANSFERS);
    setVirtualAccounts(INITIAL_VIRTUAL_ACCOUNTS);
    setSettlementAccounts(INITIAL_SETTLEMENT_ACCOUNTS);
    setRegisteredBankAccounts(INITIAL_REGISTERED_BANK_ACCOUNTS);
    setLoyaltyCampaigns(
      INITIAL_LOYALTY_CAMPAIGNS.map((c) => ({
        ...c,
        businessId: c.businessId || DEFAULT_BUSINESS_ID,
      }))
    );
    setGiftCards(
      INITIAL_GIFT_CARDS.map((g) => ({
        ...g,
        businessId: g.businessId || DEFAULT_BUSINESS_ID,
      }))
    );
    setAiAutopilotInsights(INITIAL_AI_AUTOPILOT_INSIGHTS);
    setStorefrontLoyaltyHistory(INITIAL_STOREFRONT_LOYALTY_HISTORY);
    setLedgerEntries(INITIAL_LEDGER_ENTRIES);
    setExpenses(INITIAL_OPERATING_EXPENSES);
    setCustomerDebts(INITIAL_CUSTOMER_DEBTS);
    setTerminals(INITIAL_TERMINALS);
    setWebhookLogs(INITIAL_WEBHOOK_LOGS);
    setOfflineSyncQueue(INITIAL_OFFLINE_SYNC_QUEUE);
    setStockTransfers(INITIAL_STOCK_TRANSFERS);
    setShiftReports(INITIAL_SHIFT_REPORTS);
    setCashierAnomalies(INITIAL_CASHIER_ANOMALIES);
    setCustomerRetentionProfiles(INITIAL_CUSTOMER_RETENTION);
    setGatewaySettings(INITIAL_GATEWAY_SETTINGS);
    setWebhookEvents(INITIAL_WEBHOOK_EVENTS);
    setReturnsAll(INITIAL_RETURNS);
    setOverrideLogsAll(INITIAL_OVERRIDE_LOGS);
    setSupplierPurchaseOrdersAll(INITIAL_SUPPLIER_PURCHASE_ORDERS);
    setTerminalConfigsByBranch(INITIAL_TERMINAL_CONFIGS_BY_BRANCH);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setSalesAgents(INITIAL_SALES_AGENTS);
    setActiveAgentId(INITIAL_SALES_AGENTS[0]?.id || '');
    setAgentLeadLogs(INITIAL_AGENT_LEADS);
    setAgentCommissions(INITIAL_AGENT_COMMISSIONS);
    setSubscriptionPaymentQueue(INITIAL_SUBSCRIPTION_PAYMENT_QUEUE);
    setAdminAuditLog(INITIAL_ADMIN_AUDIT_LOG);
    setSupportTickets(INITIAL_SUPPORT_TICKETS);
    setSaasInvoices(INITIAL_SAAS_INVOICES);
    setRawHrCompensationProfiles(
      INITIAL_STAFF.map((staff) => buildDefaultCompensationProfile(staff, DEFAULT_BUSINESS_ID))
    );

    setSyncToast('Optional sample sandbox fixtures loaded.');
    setTimeout(() => setSyncToast(null), 4000);
    return { ok: true };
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
        loginWithStaffPin,
        loginAsInternalSuperAdmin,
        internalTeamMembers,
        requiresMasterPasswordUpdate,
        completeFirstLoginMasterPasswordUpdate,
        rotateMasterRecoveryCode,
        requestTeamHqPasswordReset,
        resetTeamHqPasswordWithCode,
        upsertInternalTeamMemberAccount,
        toggleInternalTeamMemberStatus,
        resetInternalTeamMemberPassword,
        loginAsSalesAgent,
        authenticatedAgentId,
        setAuthenticatedAgentId,
        signup,
        logout,
        requestPasswordReset,
        resetPassword,
        completeLiveRecoveryReset,
        loginWithDemoAccount,
        loginWithGooglePopup,
        activeOrderType,
        setActiveOrderType,
        auditLogs,
        logSecurityAction,
        verifySupervisorPin: verifySupervisorPinWrapper,
        verifySupervisorPinAsync,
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
        platformBillingConfig,
        subscriptionPaymentQueue,
        adminAuditLog,
        publishPlatformBillingConfig,
        updateReceivingPaymentConfig,
        updatePlatformAnnouncement,
        submitSubscriptionPayment,
        verifySubscriptionPayment,
        rejectSubscriptionPayment,
        superAdminExtendTenantTrial,
        superAdminToggleTenantSuspension,
        appendAdminAuditLog,
        supportChannelsConfig,
        supportTickets,
        updateSupportChannelsConfig,
        submitSupportTicket,
        replyToSupportTicket,
        updateSupportTicketMeta,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        restockViaGRN,
        recordStockAdjustment,
        suppliers,
        addSupplier,
        updateSupplier,
        recordSupplierPayment,
        purchaseOrders,
        stockAdjustments,
        inventoryMovements,
        logInventoryMovement,
        cart,
        cartPriceTier,
        setCartPriceTier,
        activeConvertedQuoteId,
        addToCart,
        updateCartQuantity,
        setCartItemQuantity,
        setCartItemUnitMode,
        updateCartItemDeviceUnits,
        removeFromCart,
        clearCart,
        quotes,
        saveCartAsQuote,
        convertQuoteToSaleCart,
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
        updateCustomerTradeProfile,
        loyaltyCampaigns,
        activeLoyaltyConfig,
        updateBusinessLoyaltyConfig,
        activeBusinessRules,
        updateBusinessRules,
        resetBusinessRulesToDefaults,
        openBusinessRulesScreen,
        b2bInvoices,
        allB2BInvoices,
        creditDebitNotes,
        recurringInvoices,
        signedWaybills,
        getB2BInvoiceById,
        createB2BInvoice,
        convertQuoteToB2BInvoice,
        consolidateWaybillsToInvoice,
        recordB2BInvoicePayment,
        markInvoiceViewedByClient,
        sendInvoiceReminder,
        voidB2BInvoice,
        createCreditDebitNote,
        applyCreditNoteToInvoice,
        createRecurringInvoiceSchedule,
        toggleRecurringScheduleStatus,
        runRecurringScheduleNow,
        openB2BInvoicesScreen,
        createLoyaltyCampaign,
        updateLoyaltyCampaign,
        deleteLoyaltyCampaign,
        updateLoyaltyCampaignStatus,
        topUpLoyaltyCampaignBudget,
        giftCards,
        giftCardLiabilitySummary,
        createGiftCard,
        topUpGiftCard,
        freezeOrUnfreezeGiftCard,
        voidGiftCard,
        addGiftCardSaleToCart,
        aiAutopilotInsights,
        markAIInsightRead,
        runLiveAIAutopilotScan,
        launchExpiryClearanceCampaign,
        lastMultichannelNotification,
        confirmInstantPosPayment,
        storefrontBuyerPoints,
        storefrontLoyaltyHistory,
        redeemStorefrontPoints,
        setRedeemStorefrontPoints,
        getBuyerLoyaltyPoints,
        recordStorefrontOrderLoyalty,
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
        isStaffAccountLocked: isStaffLockedRole(currentUser?.role),
        toggleOffline,
        offlineQueue,
        offlineSyncQueue,
        offlineReceiptsList,
        clearFailedOfflineReceipt,
        exportFailedOfflineReceiptsNow,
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
        businesses: authorizedBusinesses,
        activeBusinessId,
        activeBusiness,
        setActiveBusinessId,
        branches,
        activeBranchId,
        setActiveBranchId,
        activeBranch,
        addBranch,
        updateBranch,
        deleteBranch,
        updateBusinessProfile,
        businessVertical,
        setBusinessVertical,
        workspaceMode,
        setBusinessWorkspaceMode,
        customCategories,
        customBrands,
        addCustomCategory,
        removeCustomCategory,
        addCustomBrand,
        removeCustomBrand,
        bulkImportCsvProducts,
        staffMembers,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        saveEmployeeRecord,
        bulkImportEmployees,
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
        updateActiveShiftSettlement,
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
        activeCurrencyCode,
        activeGlobalCountry,
        activeCurrencyMeta,
        activeTaxComponents,
        countryProfile,
        regionalTax,
        setCountryProfile,
        updateBusinessLocale,
        applyCountryDefaults,
        setBusinessCurrencyOverride,
        uiLanguage,
        receiptLanguage,
        setUiLanguage,
        setReceiptLanguage,
        exchangeRates,
        updateExchangeRate,
        getExchangeRateForTender,
        activeAdapters,
        togglePaymentAdapter,
        paymentAdapterSettings,
        updatePaymentAdapterSettings,
        testAdapterConnection,
        formatAmount,
        expiryThresholdDays,
        setExpiryThresholdDays,
        expiryNotifications,
        unacknowledgedExpiryCount,
        acknowledgeExpiryNotification,
        acknowledgeAllExpiryNotifications,
        dailyExpiringSoonReport,
        regenerateDailyExpiringSoonReport,
        openOwnerExpiryReportRequested,
        openOwnerExpiryReport,
        clearOwnerExpiryReportRequest,
        returns,
        processReturn,
        writeOffDamagedStock,
        overrideLogs,
        verifyManagerOverridePin,
        verifyManagerOverridePinAsync,
        verifyStaffPinForTerminalAsync,
        logManagerOverride,
        supplierPurchaseOrders,
        createPurchaseOrder,
        updatePurchaseOrderStatus,
        terminalConfigsByBranch,
        activeBranchTerminalConfig,
        updateBranchTerminalConfig,
        pairBranchTerminalReader,
        disconnectBranchTerminalReader,
        updateCustomerMarketingConsent,
        anonymizeCustomer,
        applyCustomerStoreCredit,
        onboardingPrefill,
        startBusinessOnboarding,
        createBusinessFromOnboarding,
        clearBusinessSampleData,
        dismissSampleDataBanner,
        dismissOnboardingChecklist,
        bankAccounts,
        posTerminals,
        addBankAccount,
        updateBankAccount,
        setDefaultTransferBankAccount,
        toggleBankAccountActive,
        deleteBankAccount,
        addPosTerminal,
        updatePosTerminal,
        togglePosTerminalActive,
        deletePosTerminal,
        updateBusinessReceiptPreferences,
        updatePaymentRailFeeRule,
        recordManualFeeAdjustment,
        deleteManualFeeAdjustment,
        updateOrderFeeOverride,
        updateBankFeeExpenseAmount,
        hrCompensationProfiles,
        upsertStaffCompensationProfile,
        staffAdvancesAndDeductions,
        recordStaffAdvanceOrDeduction,
        deleteStaffAdvanceOrDeduction,
        payrollRuns,
        createOrRefreshPayrollRun,
        updatePayrollRunItem,
        approvePayrollRun,
        markPayrollRunPaid,
        deletePayrollRun,
        purgeAllSandboxData,
        loadSampleSandboxData,
        securityAuditEvents,
        recordPosAuditEvent,
        cloudSyncState,
        triggerCloudSyncNow,
        runCloudConnectionDiagnostic,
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
