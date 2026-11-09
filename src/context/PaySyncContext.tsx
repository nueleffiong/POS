import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  ActiveModule,
  Product,
  CartItem,
  Order,
  IncomingTransfer,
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
} from '../types/paysync';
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

interface PaySyncContextType {
  // Portal & App Routing
  currentRoute: AppRoute;
  setCurrentRoute: (route: AppRoute) => void;
  navigateTo: (route: AppRoute, module?: ActiveModule) => void;

  // Authentication & Session
  currentUser: AuthUser | null;
  setCurrentUser: (user: AuthUser | null) => void;
  isAuthenticated: boolean;
  login: (credentials: { emailOrPhone: string; password: string }) => boolean;
  signup: (merchantData: {
    fullName: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
    branchLocation: string;
  }) => void;
  logout: () => void;
  resetPassword: (emailOrPhone: string, newPassword: string) => boolean;
  loginWithDemoAccount: (role: 'owner' | 'supervisor' | 'cashier') => void;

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

  // SaaS Subscription Billing
  subscription: SubscriptionDetails;
  saasInvoices: SaaSInvoice[];
  renewWithMonnifyTransfer: (tier: SubscriptionTier) => void;
  renewWithCard: (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string }
  ) => void;

  // Navigation
  activeModule: ActiveModule;
  setActiveModule: (module: ActiveModule) => void;

  // Tenant / Business Context
  currentTenant: TenantMerchant;
  setCurrentTenant: (tenant: TenantMerchant) => void;
  tenants: TenantMerchant[];
  addTenant: (tenantData: Partial<TenantMerchant>) => void;
  updateTenantStatus: (id: string, status: TenantMerchant['status']) => void;
  extendTenantSubscription: (id: string, plan: TenantMerchant['subscriptionTier']) => void;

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

  // Cart & Cashier POS
  cart: CartItem[];
  addToCart: (product: Product, unitType?: 'single' | 'carton') => void;
  updateCartQuantity: (productId: string, delta: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  isVatApplied: boolean;
  toggleVat: () => void;
  cartSubtotal: number;
  cartVat: number;
  cartTotal: number;
  cartCogs: number;

  // Checkout & Transactions
  orders: Order[];
  completeCheckout: (order: Order) => void;
  transfers: IncomingTransfer[];
  linkTransferToCart: (transfer: IncomingTransfer) => void;
  unclaimedTransfersCount: number;

  // Bookkeeping & P&L
  ledgerEntries: LedgerEntry[];
  expenses: OperatingExpense[];
  recordExpense: (expense: Omit<OperatingExpense, 'id' | 'date'>) => void;
  customerDebts: CustomerDebt[];
  recordDebtRepayment: (debtId: string, amount: number) => void;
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

  // Offline Mode
  isOffline: boolean;
  toggleOffline: () => void;
  offlineQueue: Order[];
  syncToast: string | null;

  // Modals & Drawers
  onboardingModalOpen: boolean;
  setOnboardingModalOpen: (open: boolean) => void;
  receiptModalOrder: Order | null;
  setReceiptModalOrder: (order: Order | null) => void;
  activeCheckoutMethod: PaymentMethod | 'split' | null;
  setActiveCheckoutMethod: (method: PaymentMethod | 'split' | null) => void;
  isListenerDrawerOpen: boolean;
  setIsListenerDrawerOpen: (open: boolean) => void;

  // Multi-Branch Context
  branches: Branch[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  activeBranch: Branch;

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
  }) => ShiftSession;
  endCashierShift: (
    actualCashCounted: number,
    notes?: string
  ) => { session: ShiftSession; discrepancy: number; isBalanced: boolean };
  isShiftActive: boolean;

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
  const [currentUser, setCurrentUser] = useState<AuthUser | null>({
    id: 'stf-4',
    name: 'Chief Emeka Okafor',
    role: 'owner',
    email: 'emeka@paysync.ng',
    phone: '08028889900',
    storeName: 'Eko Mega Supermarket Ltd',
    branchId: 'ikeja',
    branchName: 'Ikeja Supermarket (Main)',
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);

  // Navigation & Routing
  const [activeModule, setActiveModuleState] = useState<ActiveModule>(() => {
    if (typeof window !== 'undefined') {
      if (window.location.pathname === '/app/dashboard/settings/hardware-payments') {
        return 'hardware_hub';
      }
      if (window.location.pathname === '/app/dashboard/settings/regional-setup') {
        return 'regional_setup';
      }
      if (window.location.pathname === '/app/dashboard/settings/team-roles') {
        return 'team_roles';
      }
      if (window.location.pathname === '/app/pos') {
        return 'cashier';
      }
      if (window.location.pathname === '/') {
        return 'landing';
      }
    }
    return 'landing';
  });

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
        path === '/app/login' ||
        path === '/app/signup' ||
        path === '/app/forgot-password' ||
        path === '/app/dashboard/settings/hardware-payments' ||
        path === '/app/dashboard/settings/regional-setup' ||
        path === '/app/dashboard/settings/team-roles' ||
        path === '/app/pos' ||
        path.startsWith('/app')
      ) {
        return path as AppRoute;
      }
    }
    return '/'; // Marketing portal default
  });

  const setCurrentRoute = (route: AppRoute) => {
    setCurrentRouteState(route);
    if (typeof window !== 'undefined' && window.location.pathname !== route) {
      window.history.pushState(null, '', route);
    }
  };

  const navigateTo = (route: AppRoute, module?: ActiveModule) => {
    // RBAC Route & Module Protection Guard:
    if (currentUser?.role === 'cashier') {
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
    } else if (route === '/app/dashboard/settings/hardware-payments') {
      setActiveModule('hardware_hub');
    } else if (route === '/app/dashboard/settings/regional-setup') {
      setActiveModule('regional_setup');
    } else if (route === '/app/dashboard/settings/team-roles') {
      setActiveModule('team_roles');
    } else if (route === '/app/pos') {
      setActiveModule('cashier');
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname as AppRoute;
      if (
        [
          '/',
          '/app/login',
          '/app/signup',
          '/app/forgot-password',
          '/app/dashboard',
          '/app/pos',
          '/app/dashboard/settings/hardware-payments',
          '/app/dashboard/settings/regional-setup',
          '/app/dashboard/settings/team-roles',
        ].includes(path)
      ) {
        setCurrentRouteState(path);
        if (path === '/app/dashboard/settings/hardware-payments') {
          setActiveModule('hardware_hub');
        } else if (path === '/app/dashboard/settings/regional-setup') {
          setActiveModule('regional_setup');
        } else if (path === '/app/dashboard/settings/team-roles') {
          setActiveModule('team_roles');
        } else if (path === '/app/pos') {
          setActiveModule('cashier');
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

  // SaaS Subscription Billing
  const [subscription, setSubscription] = useState<SubscriptionDetails>(INITIAL_SUBSCRIPTION);
  const [saasInvoices, setSaasInvoices] = useState<SaaSInvoice[]>(INITIAL_SAAS_INVOICES);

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

  // Sales Orders & Transfers
  const [orders, setOrders] = useState<Order[]>([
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
  ]);

  const [transfers, setTransfers] = useState<IncomingTransfer[]>(INITIAL_TRANSFERS);

  // Bookkeeping, Expenses, Debtors
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(INITIAL_LEDGER_ENTRIES);
  const [expenses, setExpenses] = useState<OperatingExpense[]>(INITIAL_OPERATING_EXPENSES);
  const [customerDebts, setCustomerDebts] = useState<CustomerDebt[]>(INITIAL_CUSTOMER_DEBTS);

  // Hardware & Bank Health
  const [terminals, setTerminals] = useState<TerminalDevice[]>(INITIAL_TERMINALS);
  const [bankRails, setBankRails] = useState<BankRailHealth[]>(INITIAL_BANK_HEALTH);
  const [webhookLogs, setWebhookLogs] = useState<WebhookTechnicalLog[]>(INITIAL_WEBHOOK_LOGS);

  // Offline Mode & Local Storage Resiliency
  const [isOffline, setIsOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<Order[]>([]);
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

  // Multi-Branch Context
  const [branches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [activeBranchId, setActiveBranchIdState] = useState<string>('ikeja');
  const activeBranch = branches.find((b) => b.id === activeBranchId) || branches[0];

  const setActiveBranchId = (branchId: string) => {
    setActiveBranchIdState(branchId);
    const target = branches.find((b) => b.id === branchId);
    const label = branchId === 'all' ? 'All Branches (Consolidated View)' : target ? target.name : branchId;
    setSyncToast(`Switched context to ${label}`);
    setTimeout(() => setSyncToast(null), 3500);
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
    clockInTime: Date.now() - 1000 * 60 * 60 * 3, // 3 hours ago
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
  }): ShiftSession => {
    const newSession: ShiftSession = {
      id: `shf-sess-${Date.now()}`,
      cashierId: params.cashierId || currentUser?.id || 'stf-1',
      cashierName: params.cashierName || currentUser?.name || 'Floor Cashier',
      branchId: currentUser?.branchId || activeBranchId,
      branchName: activeBranch.name,
      counterName: params.counterName || 'Checkout Counter #01',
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
    setSyncToast(`Cash drawer float initialized at ₦${params.startingFloat.toLocaleString()}. Shift active.`);
    speakAlert(`Cash drawer float initialized at ${params.startingFloat.toLocaleString()} Naira. Shift is active.`);
    return newSession;
  };

  const endCashierShift = (
    actualCashCounted: number,
    notes?: string
  ): { session: ShiftSession; discrepancy: number; isBalanced: boolean } => {
    const current = activeShiftSession;
    const expected = current ? current.startingFloat + current.totalCashSales : actualCashCounted;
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
          notes: notes || 'Physical drawer count signed off.',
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
          expectedCash: 10000,
          actualCashCounted,
          cashDiscrepancy: discrepancy,
          discrepancyType,
          status: 'closed',
          notes: notes || 'Physical drawer count signed off.',
        };

    setActiveShiftSession(null);
    setShiftSessions((prev) => [closedSession, ...prev.filter((s) => s.id !== closedSession.id)]);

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
      notes: notes || `Physical drawer reconciliation: ${discrepancyType}`,
      riskLevel: Math.abs(discrepancy) >= 2000 ? 'High Priority Audit Required' : 'Low Risk',
    };
    setShiftReports((prev) => [report, ...prev]);

    setSyncToast(
      `Shift ended: Drawer ${
        discrepancy === 0
          ? 'balanced'
          : `${discrepancy < 0 ? 'shortage' : 'excess'} ₦${Math.abs(discrepancy).toLocaleString()}`
      }.`
    );
    speakAlert(
      discrepancy === 0
        ? 'Shift closed. Cash drawer is perfectly balanced.'
        : `Shift closed. Discrepancy of ${Math.abs(discrepancy).toLocaleString()} Naira recorded.`
    );

    return {
      session: closedSession,
      discrepancy,
      isBalanced: discrepancy === 0,
    };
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
  const addToCart = (product: Product, unitType: 'single' | 'carton' = 'single') => {
    setCart((prev) => {
      const targetUnit = unitType || 'single';
      const existing = prev.find(
        (item) => item.product.id === product.id && (item.unitType || 'single') === targetUnit
      );
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id && (item.unitType || 'single') === targetUnit
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...prev, { product, quantity: 1, unitType: targetUnit }];
    });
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

  const clearCart = () => setCart([]);
  const toggleVat = () => setIsVatApplied((prev) => !prev);

  // CHECKOUT COMPLETION (REACTIVE ACROSS ALL MODULES!)
  const completeCheckout = (newOrder: Order) => {
    const finalizedOrder: Order = {
      ...newOrder,
      currency: newOrder.currency || activeCurrency,
      countryCode: newOrder.countryCode || selectedCountry,
      taxRatePercent: newOrder.taxRatePercent ?? regionalTax.ratePercent,
      ...(isOffline
        ? {
            isOffline: true,
            offlineReference: `OFFLINE-SY-${Math.floor(1000 + Math.random() * 9000)}`,
          }
        : {}),
    };

    // 1. DEDUCT STOCK FROM INVENTORY IN REAL TIME
    setProducts((prev) =>
      prev.map((prod) => {
        const cartMatch = finalizedOrder.items.find((item) => item.product.id === prod.id);
        if (cartMatch) {
          return {
            ...prod,
            stock: Math.max(0, prod.stock - cartMatch.quantity),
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
        channel: incomingEntry.channel,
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
      enqueueOfflineOrder(finalizedOrder, activeBranchId);
      speakAlert(`Offline sale stored locally. Reference ${finalizedOrder.offlineReference}`);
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

  const restockViaGRN = (grnData: Omit<PurchaseOrderGRN, 'id' | 'grnNumber'>) => {
    const grnId = `grn-${Date.now()}`;
    const grnNumber = `GRN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newGRN: PurchaseOrderGRN = {
      ...grnData,
      id: grnId,
      grnNumber,
    };

    // 1. Increase stock in products & track previousCostPrice for Margin Sentinel
    setProducts((prev) =>
      prev.map((prod) => {
        const itemRestocked = grnData.items.find((i) => i.productId === prod.id);
        if (itemRestocked) {
          const newCost = itemRestocked.costPerUnit || prod.costPrice;
          return {
            ...prod,
            stock: prod.stock + itemRestocked.quantityReceived,
            previousCostPrice: newCost !== prod.costPrice ? prod.costPrice : prod.previousCostPrice,
            costPrice: newCost,
          };
        }
        return prod;
      })
    );

    // 2. Add GRN record
    setPurchaseOrders((prev) => [newGRN, ...prev]);

    // 3. Log to General Ledger as restock
    const ledgerEntry: LedgerEntry = {
      id: `ledg-grn-${Date.now()}`,
      date: Date.now(),
      refId: grnNumber,
      description: `Stock Purchase Received from ${grnData.supplierName}`,
      account: 'General Safe',
      type: 'restock',
      debit: grnData.amountPaid,
      credit: 0,
      netBalance: 1250000 - grnData.amountPaid,
    };
    setLedgerEntries((prev) => [ledgerEntry, ...prev]);

    // Update supplier balance if partial
    if (grnData.paymentStatus === 'partial' || grnData.paymentStatus === 'unpaid') {
      const balance = grnData.totalCost - grnData.amountPaid;
      setSuppliers((prev) =>
        prev.map((s) => (s.id === grnData.supplierId ? { ...s, outstandingBalance: s.outstandingBalance + balance } : s))
      );
    }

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

  // EXPENSE TRACKING
  const recordExpense = (expData: Omit<OperatingExpense, 'id' | 'date'>) => {
    const newExpense: OperatingExpense = {
      ...expData,
      id: `exp-${Date.now()}`,
      date: Date.now(),
    };

    setExpenses((prev) => [newExpense, ...prev]);

    // Ledger double entry
    const entry: LedgerEntry = {
      id: `ledg-exp-${Date.now()}`,
      date: Date.now(),
      refId: newExpense.receiptNumber || `EXP-${newExpense.id.slice(-4)}`,
      description: `${newExpense.category}: ${newExpense.description}`,
      account: newExpense.accountPaidFrom,
      type: 'expense',
      debit: newExpense.amount,
      credit: 0,
      netBalance: 1300000 - newExpense.amount,
    };
    setLedgerEntries((prev) => [entry, ...prev]);
  };

  // DEBT REPAYMENT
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

  // OFFLINE TOGGLE & FLUSH SYNC (MODULE 10)
  const toggleOffline = async () => {
    if (!isOffline) {
      setIsOffline(true);
      speakAlert('Offline Mode enabled. Sales will be saved to local queue.');
    } else {
      setIsOffline(false);
      // Reconcile and push pending records from Dexie queue
      const dexiePending = await getPendingOfflineOrders(activeBranchId);
      const ordersToSync = offlineQueue.length > 0 ? offlineQueue : dexiePending.map((p) => p.orderData);
      const queuedCount = ordersToSync.length;

      if (queuedCount > 0) {
        setOrders((prev) => [...ordersToSync, ...prev]);
        setOfflineQueue([]);
        for (const item of dexiePending) {
          await markOfflineOrderSynced(item.id);
        }
        setSyncToast('All offline records successfully synced.');
        speakAlert('All offline records successfully synced.');
        setTimeout(() => setSyncToast(null), 4500);
      } else {
        setSyncToast('Network Restored: POS back online with live NIBSS cloud switch.');
        setTimeout(() => setSyncToast(null), 4000);
      }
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
  const login = (credentials: { emailOrPhone: string; password: string }): boolean => {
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
          name: 'Store Manager',
          role: 'owner',
          email: credentials.emailOrPhone,
          phone: '08012345678',
          storeName: currentTenant.businessName,
          branchId: 'ikeja',
          branchName: 'Ikeja Supermarket (Main)',
        };

    setCurrentUser(user);
    setIsAuthenticated(true);
    navigateTo('/app/dashboard', 'cashier');
    speakAlert(`Welcome back, ${user.name}`);
    return true;
  };

  const signup = (merchantData: {
    fullName: string;
    storeName: string;
    phone: string;
    email: string;
    password: string;
    branchLocation: string;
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
    navigateTo('/app/dashboard', 'cashier');
    speakAlert(`Merchant registration successful! Welcome to PaySync POS, ${merchantData.fullName}`);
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

  const loginWithDemoAccount = (role: 'owner' | 'supervisor' | 'cashier') => {
    if (role === 'owner') {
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
      setIsAuthenticated(true);
      navigateTo('/app/pos', 'cashier');
      speakAlert('Logged in as Cashier: Blessing Okon');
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

  // SAAS BILLING ACTIONS
  const renewWithMonnifyTransfer = (tier: SubscriptionTier) => {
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
    speakAlert(`Subscription renewed successfully via Monnify Transfer! ${tier} plan extended by 30 days.`);
  };

  const renewWithCard = (
    tier: SubscriptionTier,
    cardDetails: { cardNumber: string; expiry: string; cvv: string; cardholderName: string }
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
        signup,
        logout,
        resetPassword,
        loginWithDemoAccount,
        auditLogs,
        logSecurityAction,
        verifySupervisorPin: verifySupervisorPinWrapper,
        supervisorModalState,
        requestSupervisorAuthorization,
        closeSupervisorModal,
        subscription,
        saasInvoices,
        renewWithMonnifyTransfer,
        renewWithCard,
        activeModule,
        setActiveModule,
        currentTenant,
        setCurrentTenant,
        tenants,
        addTenant,
        updateTenantStatus,
        extendTenantSubscription,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        restockViaGRN,
        recordStockAdjustment,
        suppliers,
        purchaseOrders,
        stockAdjustments,
        cart,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        isVatApplied,
        toggleVat,
        cartSubtotal,
        cartVat,
        cartTotal,
        cartCogs,
        orders,
        completeCheckout,
        transfers,
        linkTransferToCart,
        unclaimedTransfersCount,
        ledgerEntries,
        expenses,
        recordExpense,
        customerDebts,
        recordDebtRepayment,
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
        syncToast,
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
        isShiftActive: !!activeShiftSession && activeShiftSession.status === 'active',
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
