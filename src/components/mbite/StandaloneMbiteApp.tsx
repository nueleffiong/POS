import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  StandaloneMbiteCartItem,
  StandaloneMbiteOrder,
  StandaloneMbitePricingPlan,
  StandaloneMbiteModerationItem,
  StandaloneMbiteBroadcast,
  StandaloneMbiteSupportTicket,
  StandaloneMbiteFiatCurrency,
  StandaloneMbitePaymentMethod,
  StandaloneMbiteCryptoNetwork,
  StandaloneMbiteDeliveryZone,
  StandaloneMbiteCoupon,
  StandaloneMbiteCouponType,
  MbiteSupportCategory,
  INITIAL_STANDALONE_VENDORS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_ORDERS,
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_MBITE_MODERATION_QUEUE,
  INITIAL_MBITE_BROADCASTS,
  INITIAL_MBITE_SUPPORT_TICKETS,
  DEFAULT_MBITE_DELIVERY_ZONES,
  DEFAULT_MBITE_MARKETING_CONFIG,
  sanitizeMbiteStoreSlug,
  validateVendorStep1Credentials,
  validateVendorStep2Kyc,
  computeStandaloneVendorAnalytics,
  formatStandaloneMbiteWhatsAppCheckout,
  createMbiteSupportTicket,
  appendMbiteSupportMessage,
  updateMbiteSupportTicketStatus,
  computeMbiteSupportCounts,
  normalizeStandaloneMbiteVendor,
  convertMbiteAmount,
  evaluateMbiteCoupon,
  computeMbiteCheckoutBreakdown,
  buildWhatsAppCartRecoveryLink,
  releaseMbiteEscrowFunds,
  flagMbiteEscrowDispute,
  buildMbiteCustomerCrmProfiles,
  findMbiteOrderByRefOrId,
  appendMbiteOrderChatMessage,
  markMbiteOrderChatReadByVendor,
  computeMbiteVendorUnreadOrderChatsCount,
  submitMbiteOrderDispute,
  createMbiteDisputeSupportTicket,
  formatSupportTimestamp,
  MbiteCustomerSegment,
  MbiteMarketingCampaignLog,
  StandaloneMbiteCatalogLayout,
  getMbiteBrandThemePalette,
  updateVendorBrandingConfig,
  parseMbiteStorefrontQueryParams,
  resolveMbiteAutocartProduct,
} from '../../utils/standaloneMbiteLogic';
import {
  DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  logVendorDispatchTelemetry,
  type PlatformEscrowAccountsConfig,
} from '../../utils/escrow';
import { MbiteSuperAdminControlTower } from './MbiteSuperAdminControlTower';
import { MbiteEscrowSettingsTab } from './MbiteEscrowSettingsTab';
import { MbiteBrandingSettingsTab } from './MbiteBrandingSettingsTab';
import { MbiteSocialSyncTab } from './MbiteSocialSyncTab';
import { MbiteCustomersCrmTab } from './MbiteCustomersCrmTab';
import { MbiteWhatsAppCampaignGenerator } from './MbiteWhatsAppCampaignGenerator';
import { MbiteBuyerOrderTrackingView } from './MbiteBuyerOrderTrackingView';
import { MbiteTrackOrderModal } from './MbiteTrackOrderModal';
import { MbiteVendorOrderChatDrawer } from './MbiteVendorOrderChatDrawer';
import { formatCurrency } from '../../utils/currency';
import { ProductImageUpload } from '../ProductImageUpload';
import {
  Store,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  ShoppingBag,
  Search,
  Plus,
  Minus,
  Trash2,
  Edit3,
  Landmark,
  Phone,
  Lock,
  LogOut,
  BarChart3,
  Package,
  CreditCard,
  Send,
  HelpCircle,
  ChevronDown,
  Eye,
  UserCheck,
  AlertCircle,
  X,
  Globe,
  Ban,
  MessageCircle,
  Headphones,
  MessageSquare,
  Truck,
  Tag,
  Coins,
  Megaphone,
  Wallet,
  Clock,
  Smartphone,
  Zap,
  ClipboardList,
  Users,
  PackageSearch,
  Upload,
  FileCheck2,
  Palette,
  LayoutGrid,
  List,
  Share2,
} from 'lucide-react';

interface StandaloneMbiteAppProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  userRole?: string | null;
  onSetUserRole?: (role: 'paysyncos_internal_admin' | 'owner') => void;
}

const STORAGE_KEYS = {
  VENDORS: 'mbite_standalone_vendors_v2',
  ACTIVE_VENDOR_SLUG: 'mbite_standalone_active_slug_v2',
  AUTH_SESSION: 'mbite_standalone_auth_v2',
  PRODUCTS: 'mbite_standalone_products_v2',
  ORDERS: 'mbite_standalone_orders_v2',
  PRICING_PLANS: 'mbite_standalone_pricing_plans_v1',
  MODERATION_QUEUE: 'mbite_standalone_moderation_v1',
  BROADCASTS: 'mbite_standalone_broadcasts_v1',
  SUPPORT_TICKETS: 'mbite_standalone_support_tickets_v1',
  CAMPAIGN_LOGS: 'mbite_standalone_campaign_logs_v1',
  PLATFORM_ESCROW_ACCOUNTS: 'mbite_standalone_platform_escrow_accounts_v1',
};

const NIGERIAN_BANKS = [
  'GTBank (Guaranty Trust Bank)',
  'Moniepoint MFB',
  'OPay Digital Services',
  'Zenith Bank PLC',
  'Access Bank PLC',
  'United Bank for Africa (UBA)',
  'First Bank of Nigeria',
  'Kuda Microfinance Bank',
  'PalmPay Limited',
  'Fidelity Bank PLC',
];

const STANDALONE_FAQ_ITEMS = [
  {
    q: 'Do I need a PaySyncOS POS terminal to use Mbite Storefront?',
    a: 'No! Mbite Storefront is a 100% standalone SaaS built specifically for independent WhatsApp, Instagram, and Facebook vendors. You only need your smartphone.',
  },
  {
    q: 'Does Mbite charge any commission on my WhatsApp sales?',
    a: 'Zero commission (0%). Buyers pay 100% of the order amount directly into your verified bank account displayed on your storefront and WhatsApp order summary.',
  },
  {
    q: 'Why does Mbite require Anti-Fraud Vendor KYC during onboarding?',
    a: 'To protect social media shoppers from fake pages and protect legitimate vendors from impersonation. Verified stores earn the green "KYC Verified Vendor" trust seal.',
  },
  {
    q: 'How fast do product photos load for my customers on 3G/4G?',
    a: 'Every product image uploaded in your dashboard is automatically compressed client-side to 800px width (under 50KB) so your catalog opens in under 1 second.',
  },
];

export const StandaloneMbiteApp: React.FC<StandaloneMbiteAppProps> = ({
  currentPath,
  onNavigate,
  userRole,
  onSetUserRole,
}) => {
  const [internalAdminRole, setInternalAdminRole] = useState<string>(
    userRole || 'paysyncos_internal_admin'
  );
  const [isImpersonatingStore, setIsImpersonatingStore] = useState<boolean>(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);

  // Persistent Standalone Vendors
  const [vendors, setVendors] = useState<StandaloneMbiteVendor[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VENDORS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((v: StandaloneMbiteVendor) => normalizeStandaloneMbiteVendor(v));
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_STANDALONE_VENDORS.map((v) => normalizeStandaloneMbiteVendor(v));
  });

  // Active logged-in vendor slug
  const [activeVendorSlug, setActiveVendorSlug] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ACTIVE_VENDOR_SLUG) || 'zara-luxe-lagos';
    } catch {
      return 'zara-luxe-lagos';
    }
  });

  const [isVendorAuthenticated, setIsVendorAuthenticated] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      return saved ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  // Persistent Standalone Products
  const [products, setProducts] = useState<StandaloneMbiteProduct[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_STANDALONE_PRODUCTS;
  });

  // Persistent Standalone Orders
  const [orders, setOrders] = useState<StandaloneMbiteOrder[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_STANDALONE_ORDERS;
  });

  // Persistent Super Admin Pricing Plans
  const [pricingPlans, setPricingPlans] = useState<StandaloneMbitePricingPlan[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRICING_PLANS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_MBITE_PRICING_PLANS;
  });

  // Persistent Content Moderation Queue
  const [moderationQueue, setModerationQueue] = useState<StandaloneMbiteModerationItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MODERATION_QUEUE);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_MBITE_MODERATION_QUEUE;
  });

  // Persistent Merchant Broadcasts
  const [broadcasts, setBroadcasts] = useState<StandaloneMbiteBroadcast[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BROADCASTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_MBITE_BROADCASTS;
  });

  // Persistent Real-Time Support Tickets (Merchant <-> Super Admin Inbox)
  const [supportTickets, setSupportTickets] = useState<StandaloneMbiteSupportTicket[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUPPORT_TICKETS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_MBITE_SUPPORT_TICKETS;
  });

  // Persistent Official Central Platform Escrow Accounts (Configured by Super Admin)
  const [platformEscrowAccounts, setPlatformEscrowAccounts] = useState<PlatformEscrowAccountsConfig>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.PLATFORM_ESCROW_ACCOUNTS);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && Array.isArray(parsed.bankAccounts)) return parsed;
        }
      } catch {
        // ignore
      }
      return DEFAULT_PLATFORM_ESCROW_ACCOUNTS;
    }
  );

  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.SUPPORT_TICKETS && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setSupportTickets(parsed);
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.ORDERS && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setOrders(parsed);
        } catch {
          // ignore
        }
      }
      if (e.key === STORAGE_KEYS.PLATFORM_ESCROW_ACCOUNTS && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && Array.isArray(parsed.bankAccounts)) setPlatformEscrowAccounts(parsed);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VENDORS, JSON.stringify(vendors));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_VENDOR_SLUG, activeVendorSlug);
      localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(isVendorAuthenticated));
      localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
      localStorage.setItem(STORAGE_KEYS.PRICING_PLANS, JSON.stringify(pricingPlans));
      localStorage.setItem(STORAGE_KEYS.MODERATION_QUEUE, JSON.stringify(moderationQueue));
      localStorage.setItem(STORAGE_KEYS.BROADCASTS, JSON.stringify(broadcasts));
      localStorage.setItem(STORAGE_KEYS.SUPPORT_TICKETS, JSON.stringify(supportTickets));
      localStorage.setItem(
        STORAGE_KEYS.PLATFORM_ESCROW_ACCOUNTS,
        JSON.stringify(platformEscrowAccounts)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [
    vendors,
    activeVendorSlug,
    isVendorAuthenticated,
    products,
    orders,
    pricingPlans,
    moderationQueue,
    broadcasts,
    supportTickets,
    platformEscrowAccounts,
  ]);

  const activeVendor = useMemo(() => {
    const found =
      vendors.find((v) => v.storeSlug === activeVendorSlug) ||
      vendors[0] ||
      INITIAL_STANDALONE_VENDORS[0];
    return normalizeStandaloneMbiteVendor(found);
  }, [vendors, activeVendorSlug]);

  // Route & query parameter parsing
  const [pathOnly, pathQuery] = currentPath.split('?');
  const normalizedPath = pathOnly.replace(/\/+$/, '') || '/mbite';
  const effectiveSearchQuery =
    pathQuery
      ? `?${pathQuery}`
      : typeof window !== 'undefined'
      ? window.location.search || ''
      : '';

  // UI Notifications
  const [toastBanner, setToastBanner] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastBanner(msg);
    setTimeout(() => setToastBanner(null), 4000);
  };

  // ============================================================================
  // 1. REGISTRATION & 2-STEP ANTI-FRAUD KYC STATE (/mbite/register)
  // ============================================================================
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [regStoreName, setRegStoreName] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regSlug, setRegSlug] = useState('');
  const [regKycMandatory, setRegKycMandatory] = useState<boolean>(true);
  const [regKycType, setRegKycType] = useState<'BVN' | 'NIN' | 'CAC_RC'>('BVN');
  const [regKycIdNumber, setRegKycIdNumber] = useState('');
  const [regBankName, setRegBankName] = useState(NIGERIAN_BANKS[0]);
  const [regAccountNumber, setRegAccountNumber] = useState('');
  const [regAccountName, setRegAccountName] = useState('');
  const [regError, setRegError] = useState<string | null>(null);

  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    const check = validateVendorStep1Credentials({
      storeName: regStoreName,
      ownerFullName: regOwnerName,
      email: regEmail,
      whatsappPhone: regPhone,
      password: regPassword,
      storeSlug: regSlug || regStoreName,
    });
    if (!check.valid) {
      setRegError(check.error);
      return;
    }
    setRegSlug(check.normalizedSlug);
    if (!regAccountName.trim()) {
      setRegAccountName(regStoreName.trim().toUpperCase());
    }
    setRegStep(2);
  };

  const handleStep2CompleteRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    const kycCheck = validateVendorStep2Kyc({
      kycMandatory: regKycMandatory,
      kycVerificationType: regKycType,
      kycIdNumber: regKycIdNumber,
      bankName: regBankName,
      accountNumber: regAccountNumber,
      accountName: regAccountName,
    });
    if (!kycCheck.valid) {
      setRegError(kycCheck.error);
      return;
    }

    const finalSlug = sanitizeMbiteStoreSlug(regSlug || regStoreName);
    const newVendor: StandaloneMbiteVendor = {
      id: `vendor-${Date.now()}`,
      storeName: regStoreName.trim(),
      ownerFullName: regOwnerName.trim(),
      email: regEmail.trim().toLowerCase(),
      whatsappPhone: regPhone.trim(),
      password: regPassword,
      storeSlug: finalSlug,
      tagline: `Welcome to ${regStoreName.trim()} — Browse our verified catalog & checkout via WhatsApp.`,
      currency: 'NGN',
      kycStatus: regKycIdNumber.trim().length >= 6 ? 'verified' : 'pending',
      kycVerificationType: regKycType,
      kycIdNumber: regKycIdNumber.trim() || 'DEFERRED-KYC',
      kycMandatory: regKycMandatory,
      bankDetails: {
        bankName: regBankName,
        accountNumber: regAccountNumber.replace(/\D/g, ''),
        accountName: regAccountName.trim().toUpperCase(),
        verifiedAt: new Date().toISOString().slice(0, 10),
      },
      storefrontClickThroughs: 1,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    // Seed 2 starter products for the newly registered store so their storefront is immediately live
    const starterProducts: StandaloneMbiteProduct[] = [
      {
        id: `prod-${Date.now()}-1`,
        vendorSlug: finalSlug,
        name: `${regStoreName.trim()} Signature Best-Seller Pack`,
        sku: 'MB-SIG-01',
        category: 'Featured Collection',
        price: 25000,
        stock: 15,
        inStock: true,
        description: 'Ready for immediate dispatch via WhatsApp checkout.',
        imageUrl:
          'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80',
      },
    ];

    setVendors((prev) => [newVendor, ...prev.filter((v) => v.storeSlug !== finalSlug)]);
    setProducts((prev) => [...starterProducts, ...prev]);
    setActiveVendorSlug(finalSlug);
    setIsVendorAuthenticated(true);
    showToast(`✓ Store "mbite.store/${finalSlug}" verified & launched!`);
    onNavigate('/mbite/dashboard/analytics');
  };

  // ============================================================================
  // 2. LOGIN & SIGN-OUT STATE (/mbite/login)
  // ============================================================================
  const [loginEmail, setLoginEmail] = useState('zara@zaraluxelagos.com');
  const [loginPassword, setLoginPassword] = useState('password123');
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleVendorLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError('Please enter your vendor email and password.');
      return;
    }
    const found =
      vendors.find((v) => v.email.toLowerCase() === loginEmail.trim().toLowerCase()) ||
      vendors[0];
    setActiveVendorSlug(found.storeSlug);
    setIsVendorAuthenticated(true);
    showToast(`✓ Welcome back, ${found.storeName}!`);
    onNavigate('/mbite/dashboard/analytics');
  };

  const handleVendorSignOut = () => {
    setIsVendorAuthenticated(false);
    showToast('Signed out of Mbite Vendor Dashboard.');
    onNavigate('/mbite/login');
  };

  // ============================================================================
  // 3. DASHBOARD STATE (/mbite/dashboard/*)
  // ============================================================================
  const vendorProducts = useMemo(
    () => products.filter((p) => p.vendorSlug === activeVendor.storeSlug),
    [products, activeVendor.storeSlug]
  );

  const vendorOrders = useMemo(
    () => orders.filter((o) => o.vendorSlug === activeVendor.storeSlug),
    [orders, activeVendor.storeSlug]
  );

  const vendorAnalytics = useMemo(
    () =>
      computeStandaloneVendorAnalytics(
        vendorOrders,
        activeVendor.storefrontClickThroughs || 1428,
        activeVendor.currency || 'NGN'
      ),
    [vendorOrders, activeVendor.storefrontClickThroughs, activeVendor.currency]
  );

  // Payment Account Settings Form
  const [payBankName, setPayBankName] = useState(activeVendor.bankDetails.bankName);
  const [payAccNumber, setPayAccNumber] = useState(activeVendor.bankDetails.accountNumber);
  const [payAccName, setPayAccName] = useState(activeVendor.bankDetails.accountName);
  const [payWhatsapp, setPayWhatsapp] = useState(activeVendor.whatsappPhone);

  useEffect(() => {
    setPayBankName(activeVendor.bankDetails.bankName);
    setPayAccNumber(activeVendor.bankDetails.accountNumber);
    setPayAccName(activeVendor.bankDetails.accountName);
    setPayWhatsapp(activeVendor.whatsappPhone);
  }, [activeVendor]);

  const handleSavePaymentAccountSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAcc = payAccNumber.replace(/\D/g, '');
    if (cleanAcc.length !== 10) {
      showToast('⚠️ Account Number must be a valid 10-digit NUBAN number.');
      return;
    }
    if (!payAccName.trim()) {
      showToast('⚠️ Please provide your verified Bank Account Name.');
      return;
    }
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug
          ? {
              ...v,
              whatsappPhone: payWhatsapp.trim() || v.whatsappPhone,
              bankDetails: {
                bankName: payBankName,
                accountNumber: cleanAcc,
                accountName: payAccName.trim().toUpperCase(),
                verifiedAt: new Date().toISOString().slice(0, 10),
              },
            }
          : v
      )
    );
    showToast(
      `✓ Verified payout account (${payBankName} • ${cleanAcc}) saved & synced to checkout!`
    );
  };

  // Product CRUD Modal / Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState('Perfumes & Oud');
  const [prodPrice, setProdPrice] = useState('35000');
  const [prodStock, setProdStock] = useState('20');
  const [prodInStock, setProdInStock] = useState(true);
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');

  const handleSaveProductCrud = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    const numericPrice = Math.max(0, Number(prodPrice) || 0);
    const numericStock = Math.max(0, Number(prodStock) || 0);
    const code = prodSku.trim() || `MB-${Math.floor(100 + Math.random() * 900)}`;

    if (editingProductId) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === editingProductId
            ? {
                ...p,
                name: prodName.trim(),
                sku: code,
                category: prodCategory,
                price: numericPrice,
                stock: numericStock,
                inStock: prodInStock && numericStock > 0,
                description: prodDesc.trim(),
                imageUrl: prodImageUrl,
              }
            : p
        )
      );
      showToast(`✓ Updated "${prodName.trim()}" on mbite.store/${activeVendor.storeSlug}`);
    } else {
      const created: StandaloneMbiteProduct = {
        id: `mb-prod-${Date.now()}`,
        vendorSlug: activeVendor.storeSlug,
        name: prodName.trim(),
        sku: code,
        category: prodCategory,
        price: numericPrice,
        stock: numericStock,
        inStock: prodInStock && numericStock > 0,
        description:
          prodDesc.trim() || 'Available for immediate WhatsApp order & dispatch.',
        imageUrl: prodImageUrl,
      };
      setProducts((prev) => [created, ...prev]);
      showToast(`✓ Added "${created.name}" to your Mbite catalog!`);
    }

    setEditingProductId(null);
    setProdName('');
    setProdSku('');
    setProdPrice('35000');
    setProdStock('20');
    setProdInStock(true);
    setProdDesc('');
    setProdImageUrl('');
  };

  const handleStartEditProduct = (prod: StandaloneMbiteProduct) => {
    setEditingProductId(prod.id);
    setProdName(prod.name);
    setProdSku(prod.sku);
    setProdCategory(prod.category);
    setProdPrice(String(prod.price));
    setProdStock(String(prod.stock));
    setProdInStock(prod.inStock);
    setProdDesc(prod.description);
    setProdImageUrl(prod.imageUrl);
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    showToast('Product removed from catalog.');
  };

  const handleToggleProductStockStatus = (prod: StandaloneMbiteProduct) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === prod.id
          ? {
              ...p,
              inStock: !p.inStock,
              stock: !p.inStock && p.stock === 0 ? 10 : p.stock,
            }
          : p
      )
    );
  };

  const handleMarkOrderPaid = (orderId: string) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, paymentStatus: 'paid' } : o))
    );
    showToast('✓ Customer payment confirmed! Total Sales Amount updated.');
  };

  // ============================================================================
  // 3B. NEW VENDOR FEATURES STATE (CART RECOVERY, MULTI-CURRENCY/CRYPTO, ZONES, MARKETING, ESCROW & CRM)
  // ============================================================================
  // 1) Orders & Cart Recovery
  const [orderRecoveryFilter, setOrderRecoveryFilter] = useState<
    'all' | 'pending' | 'escrow_held' | 'paid' | 'chats'
  >('all');
  const [orderRecoverySearch, setOrderRecoverySearch] = useState('');
  const [recoveryPreviewModal, setRecoveryPreviewModal] = useState<{
    order: StandaloneMbiteOrder;
    messageText: string;
    whatsappUrl: string;
  } | null>(null);
  const [activeVendorChatOrderId, setActiveVendorChatOrderId] = useState<string | null>(null);

  const pendingRecoveryCount = useMemo(
    () =>
      vendorOrders.filter(
        (o) => o.paymentStatus !== 'paid' && o.paymentStatus !== 'escrow_held'
      ).length,
    [vendorOrders]
  );

  const unreadOrderChatsCount = useMemo(
    () => computeMbiteVendorUnreadOrderChatsCount(vendorOrders),
    [vendorOrders]
  );

  const activeVendorChatOrder = useMemo(
    () => vendorOrders.find((o) => o.id === activeVendorChatOrderId) || null,
    [vendorOrders, activeVendorChatOrderId]
  );

  const handleOpenVendorOrderChat = (orderId: string) => {
    setActiveVendorChatOrderId(orderId);
    setOrders((prev) => markMbiteOrderChatReadByVendor(prev, orderId));
  };

  const handleSendVendorOrderChatReply = (orderId: string, body: string) => {
    setOrders((prev) =>
      appendMbiteOrderChatMessage(prev, {
        orderId,
        senderRole: 'vendor',
        senderName: activeVendor.storeName,
        body,
      })
    );
  };

  const handleLogVendorDispatch = (params: {
    orderId: string;
    courierName: string;
    trackingWaybill: string;
    dispatchReceiptRef?: string;
  }) => {
    setOrders((prev) =>
      logVendorDispatchTelemetry(prev, {
        ...params,
        vendorStoreName: activeVendor.storeName,
        timestampLabel: formatSupportTimestamp(new Date()),
      })
    );
    showToast(
      `✓ Logged dispatch telemetry (${params.courierName} · ${params.trackingWaybill}) & notified buyer.`
    );
  };

  const [inlineDispatchOrderId, setInlineDispatchOrderId] = useState<string | null>(null);
  const [inlineCourierInput, setInlineCourierInput] = useState('DHL Express Nigeria');
  const [inlineWaybillInput, setInlineWaybillInput] = useState('');
  const [inlineReceiptInput, setInlineReceiptInput] = useState('');

  const filteredVendorOrders = useMemo(() => {
    const q = orderRecoverySearch.trim().toLowerCase();
    return vendorOrders.filter((o) => {
      if (
        orderRecoveryFilter === 'pending' &&
        (o.paymentStatus === 'paid' ||
          o.paymentStatus === 'escrow_funded' ||
          o.paymentStatus === 'escrow_held' ||
          o.paymentStatus === 'escrow_frozen' ||
          o.paymentStatus === 'refunded')
      ) {
        return false;
      }
      if (
        orderRecoveryFilter === 'escrow_held' &&
        o.paymentStatus !== 'escrow_funded' &&
        o.paymentStatus !== 'escrow_held' &&
        o.paymentStatus !== 'escrow_frozen'
      ) {
        return false;
      }
      if (orderRecoveryFilter === 'paid' && o.paymentStatus !== 'paid') return false;
      if (
        orderRecoveryFilter === 'chats' &&
        !o.unreadByVendor &&
        (!o.orderMessages || o.orderMessages.length === 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderRef.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        o.buyerPhone.toLowerCase().includes(q)
      );
    });
  }, [vendorOrders, orderRecoveryFilter, orderRecoverySearch]);

  const handleTriggerWhatsAppReminder = (order: StandaloneMbiteOrder) => {
    const { messageText, whatsappUrl } = buildWhatsAppCartRecoveryLink({
      order,
      vendor: activeVendor,
    });
    const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, reminderSentAt: stamp } : o))
    );
    setRecoveryPreviewModal({ order, messageText, whatsappUrl });
    showToast(`✓ Cart recovery reminder prepared for ${order.buyerName} (#${order.orderRef})`);
  };

  // Escrow Protection & CRM Segmentation + Campaign Logs
  const [preselectedCampaignSegment, setPreselectedCampaignSegment] = useState<
    'all' | MbiteCustomerSegment
  >('all');
  const [campaignLogs, setCampaignLogs] = useState<MbiteMarketingCampaignLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CAMPAIGN_LOGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CAMPAIGN_LOGS, JSON.stringify(campaignLogs));
    } catch {
      // ignore
    }
  }, [campaignLogs]);

  const crmCustomers = useMemo(
    () => buildMbiteCustomerCrmProfiles(vendorOrders, activeVendor.currency || 'NGN'),
    [vendorOrders, activeVendor.currency]
  );

  const vendorProductCategories = useMemo(() => {
    const set = new Set<string>();
    vendorProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [vendorProducts]);

  const handleToggleEscrowEnabled = (nextValue: boolean) => {
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug ? { ...v, escrowEnabled: nextValue } : v
      )
    );
    showToast(
      nextValue
        ? '✓ Mbite Escrow Protection activated! "Mbite Verified Secure" badge is now live on your storefront.'
        : 'Mbite Escrow Protection paused for your storefront.'
    );
  };

  const handleReleaseEscrowFunds = (orderId: string) => {
    setOrders((prev) => releaseMbiteEscrowFunds(prev, orderId));
    showToast('✓ Delivery confirmed! Escrow funds released to your settled payout balance.');
  };

  const handleFlagEscrowDispute = (orderId: string) => {
    setOrders((prev) =>
      flagMbiteEscrowDispute(prev, orderId, 'Flagged for delivery verification review')
    );
    showToast('⚠️ Escrow order flagged for delivery inspection.');
  };

  // 2) Currency & Crypto Settings
  const [cfgCurrencies, setCfgCurrencies] = useState<StandaloneMbiteFiatCurrency[]>(
    activeVendor.acceptedCurrencies || ['NGN', 'GHS', 'KES', 'USD']
  );
  const [cfgMomoProvider, setCfgMomoProvider] = useState(
    activeVendor.mobileMoneyDetails?.provider || 'MTN MoMo / M-Pesa Merchant'
  );
  const [cfgMomoNumber, setCfgMomoNumber] = useState(
    activeVendor.mobileMoneyDetails?.number || activeVendor.whatsappPhone
  );
  const [cfgMomoName, setCfgMomoName] = useState(
    activeVendor.mobileMoneyDetails?.accountName || activeVendor.bankDetails.accountName
  );
  const [cfgCryptoEnabled, setCfgCryptoEnabled] = useState<boolean>(
    activeVendor.cryptoSettings?.enabled ?? true
  );
  const [cfgTrc20Address, setCfgTrc20Address] = useState(
    activeVendor.cryptoSettings?.trc20Address || ''
  );
  const [cfgErc20Address, setCfgErc20Address] = useState(
    activeVendor.cryptoSettings?.erc20Address || ''
  );
  const [cfgPreferredNetwork, setCfgPreferredNetwork] = useState<StandaloneMbiteCryptoNetwork>(
    activeVendor.cryptoSettings?.preferredNetwork || 'TRC20'
  );

  // 3) Delivery Zones
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [zoneNameInput, setZoneNameInput] = useState('');
  const [zoneDescInput, setZoneDescInput] = useState('');
  const [zoneRateInput, setZoneRateInput] = useState('2500');
  const [zoneActiveInput, setZoneActiveInput] = useState(true);

  // 4) Marketing & Coupons
  const [mktBannerEnabled, setMktBannerEnabled] = useState<boolean>(
    activeVendor.marketingConfig?.bannerEnabled ?? true
  );
  const [mktBannerText, setMktBannerText] = useState(
    activeVendor.marketingConfig?.bannerText ||
      DEFAULT_MBITE_MARKETING_CONFIG.bannerText
  );
  const [cpnCodeInput, setCpnCodeInput] = useState('');
  const [cpnTypeInput, setCpnTypeInput] = useState<StandaloneMbiteCouponType>('percentage');
  const [cpnValueInput, setCpnValueInput] = useState('10');
  const [cpnMinOrderInput, setCpnMinOrderInput] = useState('0');

  useEffect(() => {
    const norm = normalizeStandaloneMbiteVendor(activeVendor);
    setCfgCurrencies(norm.acceptedCurrencies || ['NGN', 'GHS', 'KES', 'USD']);
    setCfgMomoProvider(norm.mobileMoneyDetails?.provider || 'MTN MoMo / M-Pesa Merchant');
    setCfgMomoNumber(norm.mobileMoneyDetails?.number || norm.whatsappPhone);
    setCfgMomoName(norm.mobileMoneyDetails?.accountName || norm.bankDetails.accountName);
    setCfgCryptoEnabled(norm.cryptoSettings?.enabled ?? true);
    setCfgTrc20Address(norm.cryptoSettings?.trc20Address || '');
    setCfgErc20Address(norm.cryptoSettings?.erc20Address || '');
    setCfgPreferredNetwork(norm.cryptoSettings?.preferredNetwork || 'TRC20');
    setMktBannerEnabled(norm.marketingConfig?.bannerEnabled ?? true);
    setMktBannerText(norm.marketingConfig?.bannerText || '');
  }, [activeVendor]);

  const handleToggleAcceptedCurrency = (code: StandaloneMbiteFiatCurrency) => {
    setCfgCurrencies((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev; // Keep at least 1 currency
        return prev.filter((c) => c !== code);
      }
      return [...prev, code];
    });
  };

  const handleSaveCurrencyCryptoSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (cfgCryptoEnabled && !cfgTrc20Address.trim() && !cfgErc20Address.trim()) {
      showToast('⚠️ Provide at least one TRC20 or ERC20 wallet address to enable USDT/USDC checkout.');
      return;
    }
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug
          ? {
              ...v,
              acceptedCurrencies: cfgCurrencies,
              mobileMoneyDetails: {
                provider: cfgMomoProvider.trim() || 'MTN MoMo / M-Pesa',
                number: cfgMomoNumber.trim() || v.whatsappPhone,
                accountName: cfgMomoName.trim().toUpperCase() || v.bankDetails.accountName,
              },
              cryptoSettings: {
                enabled: cfgCryptoEnabled,
                trc20Address: cfgTrc20Address.trim(),
                erc20Address: cfgErc20Address.trim(),
                preferredNetwork: cfgPreferredNetwork,
              },
            }
          : v
      )
    );
    showToast('✓ Multi-currency & stablecoin payment settings saved to storefront!');
  };

  const handleSaveDeliveryZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneNameInput.trim()) return;
    const rate = Math.max(0, Number(zoneRateInput) || 0);
    const currentZones = activeVendor.deliveryZones || DEFAULT_MBITE_DELIVERY_ZONES;

    let nextZones: StandaloneMbiteDeliveryZone[];
    if (editingZoneId) {
      nextZones = currentZones.map((z) =>
        z.id === editingZoneId
          ? {
              ...z,
              name: zoneNameInput.trim(),
              description: zoneDescInput.trim(),
              flatRate: rate,
              isActive: zoneActiveInput,
            }
          : z
      );
      showToast(`✓ Updated delivery zone "${zoneNameInput.trim()}"`);
    } else {
      const created: StandaloneMbiteDeliveryZone = {
        id: `zone-${Date.now()}`,
        name: zoneNameInput.trim(),
        description: zoneDescInput.trim() || 'Flat rate courier dispatch',
        flatRate: rate,
        isActive: zoneActiveInput,
      };
      nextZones = [...currentZones, created];
      showToast(`✓ Added delivery zone "${created.name}"`);
    }

    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug ? { ...v, deliveryZones: nextZones } : v
      )
    );
    setEditingZoneId(null);
    setZoneNameInput('');
    setZoneDescInput('');
    setZoneRateInput('2500');
    setZoneActiveInput(true);
  };

  const handleToggleZoneActive = (zoneId: string) => {
    const currentZones = activeVendor.deliveryZones || DEFAULT_MBITE_DELIVERY_ZONES;
    const nextZones = currentZones.map((z) =>
      z.id === zoneId ? { ...z, isActive: !z.isActive } : z
    );
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug ? { ...v, deliveryZones: nextZones } : v
      )
    );
  };

  const handleDeleteZone = (zoneId: string) => {
    const currentZones = activeVendor.deliveryZones || DEFAULT_MBITE_DELIVERY_ZONES;
    const nextZones = currentZones.filter((z) => z.id !== zoneId);
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug ? { ...v, deliveryZones: nextZones } : v
      )
    );
    showToast('Delivery zone removed.');
  };

  const handleSaveMarketingBanner = (e: React.FormEvent) => {
    e.preventDefault();
    setVendors((prev) =>
      updateVendorBrandingConfig(prev, activeVendor.storeSlug, {
        announcementTicker: mktBannerText.trim(),
        announcementEnabled: mktBannerEnabled,
      })
    );
    showToast(
      mktBannerEnabled
        ? '✓ Storefront flash sale announcement banner published live!'
        : 'Announcement banner paused on public storefront.'
    );
  };

  const handleCreateCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = cpnCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleanCode) return;
    const currentConfig = activeVendor.marketingConfig || DEFAULT_MBITE_MARKETING_CONFIG;
    if (currentConfig.coupons.some((c) => c.code.toUpperCase() === cleanCode)) {
      showToast(`⚠️ Coupon code "${cleanCode}" already exists.`);
      return;
    }
    const newCoupon: StandaloneMbiteCoupon = {
      id: `cpn-${Date.now()}`,
      code: cleanCode,
      type: cpnTypeInput,
      value: cpnTypeInput === 'free_shipping' ? 0 : Math.max(1, Number(cpnValueInput) || 10),
      minOrderAmount: Math.max(0, Number(cpnMinOrderInput) || 0),
      isActive: true,
      usageCount: 0,
    };
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug
          ? {
              ...v,
              marketingConfig: {
                ...currentConfig,
                coupons: [newCoupon, ...currentConfig.coupons],
              },
            }
          : v
      )
    );
    setCpnCodeInput('');
    setCpnValueInput('10');
    setCpnMinOrderInput('0');
    showToast(`✓ Promo coupon "${cleanCode}" is now active on checkout!`);
  };

  const handleToggleCoupon = (couponId: string) => {
    const currentConfig = activeVendor.marketingConfig || DEFAULT_MBITE_MARKETING_CONFIG;
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug
          ? {
              ...v,
              marketingConfig: {
                ...currentConfig,
                coupons: currentConfig.coupons.map((c) =>
                  c.id === couponId ? { ...c, isActive: !c.isActive } : c
                ),
              },
            }
          : v
      )
    );
  };

  const handleDeleteCoupon = (couponId: string) => {
    const currentConfig = activeVendor.marketingConfig || DEFAULT_MBITE_MARKETING_CONFIG;
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === activeVendor.storeSlug
          ? {
              ...v,
              marketingConfig: {
                ...currentConfig,
                coupons: currentConfig.coupons.filter((c) => c.id !== couponId),
              },
            }
          : v
      )
    );
    showToast('Coupon deleted.');
  };

  // ============================================================================
  // 4. PUBLIC STOREFRONT & 1-CLICK WHATSAPP CHECKOUT (/mbite/[store-slug])
  // ============================================================================
  const [storeSearch, setStoreSearch] = useState('');
  const [storeCategory, setStoreCategory] = useState('All');
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [buyerCart, setBuyerCart] = useState<StandaloneMbiteCartItem[]>(() => [
    { product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 1 },
  ]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerNote, setBuyerNote] = useState('');
  const [selectedStoreCurrency, setSelectedStoreCurrency] = useState<string>('NGN');
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<StandaloneMbitePaymentMethod>('Direct Bank Transfer');
  const [selectedCryptoNetwork, setSelectedCryptoNetwork] =
    useState<StandaloneMbiteCryptoNetwork>('TRC20');
  const [selectedDeliveryZoneId, setSelectedDeliveryZoneId] = useState<string>('zone-local-1');
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [promoFeedback, setPromoFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [cryptoCopiedFeedback, setCryptoCopiedFeedback] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [escrowSelected, setEscrowSelected] = useState(false);
  const [escrowPaymentReference, setEscrowPaymentReference] = useState('');
  const [escrowProofFileName, setEscrowProofFileName] = useState('');
  const [escrowProofError, setEscrowProofError] = useState<string | null>(null);
  const [whatsappDispatchModal, setWhatsappDispatchModal] = useState<{
    messageText: string;
    whatsappUrl: string;
    totalAmount: number;
    itemCount: number;
    orderRef: string;
  } | null>(null);
  const [copiedStoreUrl, setCopiedStoreUrl] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [trackOrderModalOpen, setTrackOrderModalOpen] = useState(false);
  const [storeCatalogLayout, setStoreCatalogLayout] =
    useState<StandaloneMbiteCatalogLayout>('grid');
  const [highlightedSku, setHighlightedSku] = useState<string | null>(null);
  const [socialQuickCheckoutModalOpen, setSocialQuickCheckoutModalOpen] = useState(false);
  const lastAutocartKeyRef = useRef<string>('');

  const copyStoreUrl = (slug: string) => {
    navigator.clipboard?.writeText(`https://mbite.store/${slug}`).catch(() => {});
    setCopiedStoreUrl(true);
    setTimeout(() => setCopiedStoreUrl(false), 2500);
  };

  // Support Center & Quick-Help Widget State
  const vendorSupportTickets = useMemo(
    () =>
      supportTickets.filter(
        (t) => t.vendorId === activeVendor.id || t.vendorSlug === activeVendor.storeSlug
      ),
    [supportTickets, activeVendor.id, activeVendor.storeSlug]
  );

  const vendorSupportCounts = useMemo(
    () => computeMbiteSupportCounts(vendorSupportTickets),
    [vendorSupportTickets]
  );

  const [selectedMerchantTicketId, setSelectedMerchantTicketId] = useState<string>('');
  const [showNewTicketForm, setShowNewTicketForm] = useState<boolean>(false);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketCategory, setNewTicketCategory] = useState<MbiteSupportCategory>('General Help');
  const [newTicketMessage, setNewTicketMessage] = useState('');
  const [merchantReplyText, setMerchantReplyText] = useState('');
  const [quickHelpOpen, setQuickHelpOpen] = useState<boolean>(false);
  const [quickHelpMessage, setQuickHelpMessage] = useState('');

  const activeMerchantTicket = useMemo(() => {
    return (
      vendorSupportTickets.find((t) => t.id === selectedMerchantTicketId) ||
      vendorSupportTickets[0] ||
      null
    );
  }, [vendorSupportTickets, selectedMerchantTicketId]);

  const handleSelectMerchantTicket = (ticketId: string) => {
    setSelectedMerchantTicketId(ticketId);
    setShowNewTicketForm(false);
    setSupportTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId && t.unreadByMerchant ? { ...t, unreadByMerchant: false } : t
      )
    );
  };

  const handleCreateSupportTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTicketMessage.trim()) return;
    const created = createMbiteSupportTicket({
      vendor: activeVendor,
      subject: newTicketSubject.trim() || 'Storefront Support Request',
      category: newTicketCategory,
      initialMessage: newTicketMessage,
    });
    setSupportTickets((prev) => [created, ...prev]);
    setSelectedMerchantTicketId(created.id);
    setNewTicketSubject('');
    setNewTicketMessage('');
    setShowNewTicketForm(false);
    showToast(`✓ Support ticket #${created.ticketRef} sent to Mbite Super Admin team!`);
  };

  const handleSendMerchantReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMerchantTicket || !merchantReplyText.trim()) return;
    setSupportTickets((prev) =>
      appendMbiteSupportMessage(prev, {
        ticketId: activeMerchantTicket.id,
        senderRole: 'merchant',
        senderName: activeVendor.ownerFullName || activeVendor.storeName,
        body: merchantReplyText,
      })
    );
    setMerchantReplyText('');
  };

  const handleQuickHelpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickHelpMessage.trim()) return;
    if (activeMerchantTicket && activeMerchantTicket.status !== 'Resolved') {
      setSupportTickets((prev) =>
        appendMbiteSupportMessage(prev, {
          ticketId: activeMerchantTicket.id,
          senderRole: 'merchant',
          senderName: activeVendor.ownerFullName || activeVendor.storeName,
          body: quickHelpMessage,
        })
      );
      showToast(`✓ Message added to ticket #${activeMerchantTicket.ticketRef}`);
    } else {
      const created = createMbiteSupportTicket({
        vendor: activeVendor,
        subject: quickHelpMessage.trim().slice(0, 60),
        category: 'General Help',
        initialMessage: quickHelpMessage,
      });
      setSupportTickets((prev) => [created, ...prev]);
      setSelectedMerchantTicketId(created.id);
      showToast(`✓ Started support chat #${created.ticketRef}`);
    }
    setQuickHelpMessage('');
  };

  // Determine which view to render based on currentPath
  const isAdminRoute =
    normalizedPath.startsWith('/app/admin/mbite') ||
    normalizedPath.startsWith('/admin/mbite') ||
    normalizedPath === '/app/admin/support' ||
    normalizedPath === '/app/admin/escrow' ||
    normalizedPath === '/app/admin/disputes' ||
    normalizedPath.startsWith('/mbite/admin');
  const isLandingRoute = normalizedPath === '/mbite';
  const isRegisterRoute = normalizedPath === '/mbite/register';
  const isLoginRoute = normalizedPath === '/mbite/login';
  const isOrderTrackingRoute =
    normalizedPath.startsWith('/order/') || normalizedPath.startsWith('/mbite/order/');
  const isDashboardRoute =
    normalizedPath.startsWith('/mbite/dashboard') ||
    normalizedPath === '/app/dashboard/support' ||
    normalizedPath === '/app/dashboard/orders' ||
    normalizedPath === '/app/dashboard/settings' ||
    normalizedPath === '/app/dashboard/settings/escrow' ||
    normalizedPath === '/app/dashboard/settings/branding' ||
    normalizedPath === '/app/dashboard/delivery' ||
    normalizedPath === '/app/dashboard/marketing' ||
    normalizedPath === '/app/dashboard/social' ||
    normalizedPath === '/app/dashboard/customers';

  const dashboardTab:
    | 'analytics'
    | 'products'
    | 'payments'
    | 'support'
    | 'orders'
    | 'settings'
    | 'escrow'
    | 'branding'
    | 'delivery'
    | 'marketing'
    | 'social'
    | 'customers' = useMemo(() => {
    if (normalizedPath === '/mbite/dashboard/products') return 'products';
    if (normalizedPath === '/mbite/dashboard/payments') return 'payments';
    if (
      normalizedPath === '/mbite/dashboard/support' ||
      normalizedPath === '/app/dashboard/support'
    ) {
      return 'support';
    }
    if (
      normalizedPath === '/mbite/dashboard/orders' ||
      normalizedPath === '/app/dashboard/orders'
    ) {
      return 'orders';
    }
    if (
      normalizedPath === '/mbite/dashboard/settings/branding' ||
      normalizedPath === '/app/dashboard/settings/branding'
    ) {
      return 'branding';
    }
    if (
      normalizedPath === '/mbite/dashboard/settings/escrow' ||
      normalizedPath === '/app/dashboard/settings/escrow'
    ) {
      return 'escrow';
    }
    if (
      normalizedPath === '/mbite/dashboard/settings' ||
      normalizedPath === '/app/dashboard/settings'
    ) {
      return 'settings';
    }
    if (
      normalizedPath === '/mbite/dashboard/delivery' ||
      normalizedPath === '/app/dashboard/delivery'
    ) {
      return 'delivery';
    }
    if (
      normalizedPath === '/mbite/dashboard/marketing' ||
      normalizedPath === '/app/dashboard/marketing'
    ) {
      return 'marketing';
    }
    if (
      normalizedPath === '/mbite/dashboard/social' ||
      normalizedPath === '/app/dashboard/social'
    ) {
      return 'social';
    }
    if (
      normalizedPath === '/mbite/dashboard/customers' ||
      normalizedPath === '/app/dashboard/customers'
    ) {
      return 'customers';
    }
    return 'analytics';
  }, [normalizedPath]);

  // Public store slug resolution when path is /mbite/[store-slug]
  const publicStoreVendor = useMemo(() => {
    if (
      isOrderTrackingRoute ||
      isAdminRoute ||
      isLandingRoute ||
      isRegisterRoute ||
      isLoginRoute ||
      isDashboardRoute
    ) {
      return activeVendor;
    }
    const slugFromUrl = normalizedPath.replace(/^\/(mbite|store)\//, '').split('/')[0];
    const matched =
      vendors.find((v) => v.storeSlug.toLowerCase() === slugFromUrl.toLowerCase()) ||
      activeVendor;
    return normalizeStandaloneMbiteVendor(matched);
  }, [
    isOrderTrackingRoute,
    isAdminRoute,
    isLandingRoute,
    isRegisterRoute,
    isLoginRoute,
    isDashboardRoute,
    normalizedPath,
    vendors,
    activeVendor,
  ]);

  const activePublicZones = useMemo(
    () => (publicStoreVendor.deliveryZones || []).filter((z) => z.isActive),
    [publicStoreVendor.deliveryZones]
  );

  const selectedDeliveryZone = useMemo(() => {
    if (!selectedDeliveryZoneId || selectedDeliveryZoneId === 'pickup') return null;
    return (
      activePublicZones.find((z) => z.id === selectedDeliveryZoneId) ||
      activePublicZones[0] ||
      null
    );
  }, [activePublicZones, selectedDeliveryZoneId]);

  useEffect(() => {
    const allowed = publicStoreVendor.acceptedCurrencies || ['NGN'];
    if (!allowed.includes(selectedStoreCurrency as StandaloneMbiteFiatCurrency)) {
      setSelectedStoreCurrency(allowed[0] || publicStoreVendor.currency || 'NGN');
    }
  }, [publicStoreVendor, selectedStoreCurrency]);

  useEffect(() => {
    setStoreCatalogLayout(
      publicStoreVendor.brandingConfig?.catalogLayout === 'list' ? 'list' : 'grid'
    );
    setBannerDismissed(false);
  }, [
    publicStoreVendor.storeSlug,
    publicStoreVendor.brandingConfig?.catalogLayout,
    publicStoreVendor.brandingConfig?.announcementTicker,
    publicStoreVendor.brandingConfig?.announcementEnabled,
  ]);

  useEffect(() => {
    if (
      selectedPaymentMethod === 'USDT/USDC Crypto Payment' &&
      !publicStoreVendor.cryptoSettings?.enabled
    ) {
      setSelectedPaymentMethod('Direct Bank Transfer');
    }
  }, [publicStoreVendor.cryptoSettings?.enabled, selectedPaymentMethod]);

  const publicStoreProducts = useMemo(() => {
    const list = products.filter(
      (p) => p.vendorSlug === publicStoreVendor.storeSlug && !p.isUnpublishedByAdmin
    );
    return list.length > 0 ? list : products.filter((p) => !p.isUnpublishedByAdmin);
  }, [products, publicStoreVendor.storeSlug]);

  const isPublicStorefrontRoute =
    !isOrderTrackingRoute &&
    !isAdminRoute &&
    !isLandingRoute &&
    !isRegisterRoute &&
    !isLoginRoute &&
    !isDashboardRoute;

  const storefrontQueryParams = useMemo(
    () => parseMbiteStorefrontQueryParams(effectiveSearchQuery),
    [effectiveSearchQuery]
  );

  useEffect(() => {
    if (!isPublicStorefrontRoute) {
      lastAutocartKeyRef.current = '';
      return;
    }
    if (!storefrontQueryParams.sku) return;

    const matchedProduct = resolveMbiteAutocartProduct(
      publicStoreProducts,
      storefrontQueryParams.sku
    );
    if (!matchedProduct) return;

    const triggerKey = `${publicStoreVendor.storeSlug}|${matchedProduct.sku}|${storefrontQueryParams.autocart}`;
    if (lastAutocartKeyRef.current === triggerKey) return;
    lastAutocartKeyRef.current = triggerKey;

    setHighlightedSku(matchedProduct.sku);

    if (storefrontQueryParams.autocart && matchedProduct.inStock && matchedProduct.stock > 0) {
      setBuyerCart([{ product: matchedProduct, quantity: 1 }]);
      setSocialQuickCheckoutModalOpen(true);
      setCartDrawerOpen(true);
      showToast(`✓ Added ${matchedProduct.name} (${matchedProduct.sku}) directly to your checkout bag!`);
    }
  }, [
    isPublicStorefrontRoute,
    publicStoreVendor.storeSlug,
    publicStoreProducts,
    storefrontQueryParams.sku,
    storefrontQueryParams.autocart,
  ]);

  const publicCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    publicStoreProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [publicStoreProducts]);

  const filteredPublicProducts = useMemo(() => {
    return publicStoreProducts.filter((p) => {
      const matchesCat = storeCategory === 'All' || p.category === storeCategory;
      const matchesQuery =
        !storeSearch.trim() ||
        p.name.toLowerCase().includes(storeSearch.toLowerCase()) ||
        p.sku.toLowerCase().includes(storeSearch.toLowerCase()) ||
        p.category.toLowerCase().includes(storeSearch.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [publicStoreProducts, storeCategory, storeSearch]);

  const addToBuyerCart = (product: StandaloneMbiteProduct) => {
    if (!product.inStock || product.stock <= 0) return;
    setBuyerCart((prev) => {
      const found = prev.find((i) => i.product.id === product.id);
      if (found) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stock, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
    showToast(`Added "${product.name}" to bag`);
  };

  const updateBuyerCartQty = (productId: string, delta: number) => {
    setBuyerCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId
            ? { ...i, quantity: Math.max(0, Math.min(i.product.stock, i.quantity + delta)) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const publicCheckoutBreakdown = useMemo(
    () =>
      computeMbiteCheckoutBreakdown({
        items: buyerCart,
        baseCurrency: publicStoreVendor.currency || 'NGN',
        displayCurrency: selectedStoreCurrency || publicStoreVendor.currency || 'NGN',
        deliveryZone: selectedDeliveryZone,
        couponCode: appliedPromoCode,
        coupons: publicStoreVendor.marketingConfig?.coupons || [],
        escrowEnabled: publicStoreVendor.escrowEnabled ?? true,
        escrowSelected,
      }),
    [
      buyerCart,
      publicStoreVendor.currency,
      publicStoreVendor.marketingConfig?.coupons,
      publicStoreVendor.escrowEnabled,
      selectedStoreCurrency,
      selectedDeliveryZone,
      appliedPromoCode,
      escrowSelected,
    ]
  );

  const buyerCartTotal = publicCheckoutBreakdown.finalTotal;

  const buyerCartCount = useMemo(
    () => buyerCart.reduce((sum, i) => sum + i.quantity, 0),
    [buyerCart]
  );

  const handleApplyPromoCode = () => {
    const clean = promoCodeInput.trim().toUpperCase();
    if (!clean) {
      setPromoFeedback({ type: 'error', text: 'Enter a promo code to apply.' });
      return;
    }
    const evalRes = evaluateMbiteCoupon({
      code: clean,
      coupons: publicStoreVendor.marketingConfig?.coupons || [],
      subtotalInDisplayCurrency: publicCheckoutBreakdown.subtotal,
      deliveryFeeInDisplayCurrency: publicCheckoutBreakdown.deliveryFeeRaw,
      baseCurrency: publicStoreVendor.currency || 'NGN',
      displayCurrency: selectedStoreCurrency,
    });
    if (!evalRes.valid) {
      setPromoFeedback({ type: 'error', text: evalRes.error || 'Invalid promo code.' });
      return;
    }
    setAppliedPromoCode(clean);
    setPromoFeedback({
      type: 'success',
      text:
        evalRes.coupon?.type === 'free_shipping'
          ? `✓ ${clean} applied — Free delivery unlocked!`
          : `✓ ${clean} applied — Saving ${formatCurrency(
              evalRes.discountAmount,
              selectedStoreCurrency
            )}`,
    });
  };

  const handleCopyCryptoAddressAndVerify = () => {
    const net = selectedCryptoNetwork;
    const isEscrow = publicCheckoutBreakdown.escrowProtected;
    const addr = isEscrow
      ? net === 'ERC20'
        ? platformEscrowAccounts.crypto.erc20Address
        : platformEscrowAccounts.crypto.trc20Address
      : net === 'ERC20'
      ? publicStoreVendor.cryptoSettings?.erc20Address || ''
      : publicStoreVendor.cryptoSettings?.trc20Address || '';
    if (!addr) return;
    navigator.clipboard?.writeText(addr).catch(() => {});
    setCryptoCopiedFeedback(true);
    setTimeout(() => setCryptoCopiedFeedback(false), 3500);
  };

  const handleBuyerCompleteOrderViaWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (buyerCart.length === 0) return;

    const isEscrow = publicCheckoutBreakdown.escrowProtected;
    if (isEscrow && !escrowPaymentReference.trim() && !escrowProofFileName) {
      setEscrowProofError(
        'Please enter your Payment Reference / Transfer TX Hash or upload a transfer screenshot before confirming.'
      );
      return;
    }
    setEscrowProofError(null);

    const cleanProofRef = escrowPaymentReference.trim() || escrowProofFileName || undefined;

    const payload = formatStandaloneMbiteWhatsAppCheckout({
      vendor: publicStoreVendor,
      buyerName: buyerName.trim() || 'Instagram / WhatsApp Shopper',
      buyerPhone: buyerPhone.trim() || 'Not provided',
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
      displayCurrency: selectedStoreCurrency,
      paymentMethod: selectedPaymentMethod,
      cryptoNetwork: selectedCryptoNetwork,
      deliveryZone: selectedDeliveryZone,
      couponCode: appliedPromoCode,
      escrowSelected,
      platformEscrowAccounts: isEscrow ? platformEscrowAccounts : undefined,
      paymentReference: isEscrow ? cleanProofRef : undefined,
      initialEscrowStatus: isEscrow ? 'escrow_funded' : undefined,
    });

    const timestampNow = formatSupportTimestamp(new Date());

    const newOrder: StandaloneMbiteOrder = {
      id: `mb-ord-${Date.now()}`,
      orderRef: payload.orderRef,
      vendorSlug: publicStoreVendor.storeSlug,
      buyerName: buyerName.trim() || 'Instagram / WhatsApp Shopper',
      buyerPhone: buyerPhone.trim() || 'Not provided',
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
      totalAmount: payload.totalAmount,
      paymentStatus: payload.escrowProtected ? 'escrow_funded' : 'Pending WhatsApp Transfer',
      currency: payload.currency,
      paymentMethod: selectedPaymentMethod,
      cryptoNetwork:
        selectedPaymentMethod === 'USDT/USDC Crypto Payment' ? selectedCryptoNetwork : undefined,
      deliveryZoneName: selectedDeliveryZone?.name || 'Store Pickup (Free)',
      deliveryFee: payload.deliveryFee,
      couponCode: payload.appliedCouponCode || undefined,
      discountAmount: payload.discountAmount,
      escrowProtected: payload.escrowProtected,
      escrowFee: payload.escrowFee,
      escrowStatus: payload.escrowProtected ? 'escrow_funded' : undefined,
      escrowFundedAt: payload.escrowProtected ? timestampNow : undefined,
      escrowProofAttachmentName:
        payload.escrowProtected && escrowProofFileName ? escrowProofFileName : undefined,
      vaultId: payload.splitRouting?.vaultId,
      vaultHeldPrincipal: payload.splitRouting?.heldPrincipalAmount,
      platformFeeCaptured: payload.splitRouting?.platformFeeCaptured,
      transferReceiptRef:
        (isEscrow && escrowPaymentReference.trim()) || payload.splitRouting?.transferReceiptRef,
      fulfillmentStatus: payload.escrowProtected ? 'escrow_secured' : 'pending_transfer',
      whatsappMessageText: payload.messageText,
      whatsappUrl: payload.whatsappUrl,
      orderMessages: [
        {
          id: `ord-msg-init-${Date.now()}`,
          senderRole: 'system',
          senderName: payload.escrowProtected ? 'Mbite Escrow Vault' : 'Mbite Order Desk',
          body: payload.escrowProtected
            ? `${formatCurrency(payload.totalAmount, payload.currency)} funded into Mbite Official Central Escrow Account (Ref: ${cleanProofRef || payload.orderRef}). Status: escrow_funded — Super Admin Escrow Vault alerted.`
            : `Order #${payload.orderRef} logged for WhatsApp transfer checkout with ${publicStoreVendor.storeName}.`,
          createdAt: timestampNow,
        },
      ],
      createdAt: Date.now(),
    };

    const nextOrders = [newOrder, ...orders];
    setOrders(nextOrders);
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(nextOrders));
    } catch {
      // ignore quota error
    }

    setVendors((prev) =>
      prev.map((v) => {
        if (v.storeSlug !== publicStoreVendor.storeSlug) return v;
        const mkt = v.marketingConfig;
        const updatedCoupons =
          mkt && payload.appliedCouponCode
            ? mkt.coupons.map((c) =>
                c.code.toUpperCase() === payload.appliedCouponCode?.toUpperCase()
                  ? { ...c, usageCount: c.usageCount + 1 }
                  : c
              )
            : mkt?.coupons || [];
        return {
          ...v,
          storefrontClickThroughs: (v.storefrontClickThroughs || 1428) + 1,
          ...(mkt ? { marketingConfig: { ...mkt, coupons: updatedCoupons } } : {}),
        };
      })
    );

    if (payload.escrowProtected) {
      showToast(
        `✓ Escrow funded (#${payload.orderRef}) — Super Admin Escrow Vault alerted!`
      );
    }

    setEscrowPaymentReference('');
    setEscrowProofFileName('');
    setEscrowProofError(null);

    // Simultaneously trigger WhatsApp prefilled link safely and redirect to /order/[order_id]
    try {
      const waAnchor = document.createElement('a');
      waAnchor.href = payload.whatsappUrl;
      waAnchor.target = '_blank';
      waAnchor.rel = 'noopener noreferrer';
      waAnchor.style.display = 'none';
      document.body.appendChild(waAnchor);
      waAnchor.click();
      document.body.removeChild(waAnchor);
    } catch {
      // fallback link remains clickable inside /order/[order_id] header
    }

    setWhatsappDispatchModal(null);
    setSocialQuickCheckoutModalOpen(false);
    setCartDrawerOpen(false);
    onNavigate(`/order/${payload.orderRef}`);
  };

  // ============================================================================
  // VIEW 0A: BUYER ORDER TRACKING & DISPUTE PORTAL (/order/[order_id])
  // ============================================================================
  if (isOrderTrackingRoute) {
    const requestedOrderId = normalizedPath
      .replace(/^\/mbite\/order\//, '')
      .replace(/^\/order\//, '')
      .split('/')[0];
    const trackedOrder = findMbiteOrderByRefOrId(orders, requestedOrderId);
    const trackedVendor = trackedOrder
      ? normalizeStandaloneMbiteVendor(
          vendors.find((v) => v.storeSlug === trackedOrder.vendorSlug) ||
            INITIAL_STANDALONE_VENDORS[0]
        )
      : null;

    return (
      <MbiteBuyerOrderTrackingView
        order={trackedOrder}
        vendor={trackedVendor}
        requestedOrderId={requestedOrderId}
        onConfirmDeliveryRelease={(orderId) => {
          setOrders((prev) => releaseMbiteEscrowFunds(prev, orderId));
        }}
        onSubmitDispute={({ orderId, reason, evidence, attachmentName }) => {
          setOrders((prev) =>
            submitMbiteOrderDispute(prev, { orderId, reason, evidence, attachmentName })
          );
          if (trackedOrder && trackedVendor) {
            const disputeTicket = createMbiteDisputeSupportTicket({
              order: trackedOrder,
              vendor: trackedVendor,
              reason,
              evidence,
              attachmentName,
            });
            setSupportTickets((prev) => [disputeTicket, ...prev]);
          }
        }}
        onSendOrderChatMessage={(orderId, body, senderName) => {
          setOrders((prev) =>
            appendMbiteOrderChatMessage(prev, {
              orderId,
              senderRole: 'buyer',
              senderName,
              body,
            })
          );
        }}
        onLookupOrder={(orderRefInput) => {
          const clean = orderRefInput.trim().replace(/^#/, '');
          if (clean) onNavigate(`/order/${clean}`);
        }}
        onNavigateToStore={(slug) => onNavigate(`/mbite/${slug}`)}
      />
    );
  }

  // ============================================================================
  // VIEW 0: MBITE SUPER ADMIN CONTROL TOWER (/app/admin/mbite/* & /admin/mbite/*)
  // ============================================================================
  if (isAdminRoute) {
    return (
      <MbiteSuperAdminControlTower
        currentPath={normalizedPath}
        userRole={internalAdminRole}
        onSetUserRole={(nextRole) => {
          setInternalAdminRole(nextRole);
          onSetUserRole?.(nextRole);
        }}
        vendors={vendors}
        setVendors={setVendors}
        products={products}
        setProducts={setProducts}
        pricingPlans={pricingPlans}
        onPublishPricingPlans={(updated) => setPricingPlans(updated)}
        moderationQueue={moderationQueue}
        setModerationQueue={setModerationQueue}
        broadcasts={broadcasts}
        setBroadcasts={setBroadcasts}
        supportTickets={supportTickets}
        setSupportTickets={setSupportTickets}
        orders={orders}
        setOrders={setOrders}
        platformEscrowAccounts={platformEscrowAccounts}
        onSavePlatformEscrowAccounts={setPlatformEscrowAccounts}
        onImpersonateVendor={(slug) => {
          setActiveVendorSlug(slug);
          setIsVendorAuthenticated(true);
          setIsImpersonatingStore(true);
          onNavigate('/mbite/dashboard/analytics');
        }}
        onNavigate={onNavigate}
      />
    );
  }

  // ============================================================================
  // VIEW 1: HIGH-CONVERTING STANDALONE LANDING PAGE (/mbite)
  // ============================================================================
  if (isLandingRoute) {
    const proPlan =
      pricingPlans.find((p) => p.id === 'Pro') || INITIAL_MBITE_PRICING_PLANS[2];

    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
        {/* Top Standalone Navigation Bar */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#E2E8F0] px-4 sm:px-6 py-3.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-black shadow-xs shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-extrabold text-base tracking-tight text-slate-900">
                    Mbite Storefront
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold">
                    mbite.store
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 hidden sm:block">
                  Standalone Social Commerce OS for WhatsApp, Instagram &amp; Facebook Vendors
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('/app/admin/mbite/stores')}
                className="px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-700 text-xs font-mono font-bold cursor-pointer transition"
              >
                Super Admin Tower
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/zara-luxe-lagos')}
                className="px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-700 text-xs font-bold cursor-pointer transition"
              >
                View Live Demo
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/login')}
                className="px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-800 text-xs font-bold cursor-pointer transition"
              >
                Vendor Login
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/dashboard/analytics')}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
              >
                Vendor Dashboard
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/register')}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
              >
                <span>Create Your Free Store</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>BUILT FOR INDEPENDENT WHATSAPP, INSTAGRAM &amp; FACEBOOK VENDORS</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-[1.12]">
              Turn Your WhatsApp &amp; Instagram DMs Into a Professional Online Store in 60 Seconds.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Stop typing prices and bank details manually in chats. Give your buyers a sleek mobile storefront link, automated carts, and 1-click WhatsApp checkout.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('/mbite/register')}
                className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer transition shadow-sm"
              >
                <span>Create Your Free Store</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/mbite/zara-luxe-lagos')}
                className="px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-900 font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer transition"
              >
                <Eye className="w-4 h-4 text-emerald-600" />
                <span>View Live Demo</span>
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-6 text-xs text-slate-500 font-mono">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> 0% Commission on Sales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Anti-Fraud Vendor KYC Seal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Instant Link: mbite.store/my-brand
              </span>
            </div>
          </div>

          {/* Interactive Storefront Preview Card */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-lg overflow-hidden">
            <div className="bg-[#0F172A] text-white px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="font-mono text-xs font-bold text-emerald-300">
                  mbite.store/zara-luxe-lagos
                </span>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                KYC VERIFIED VENDOR
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Zara Luxe &amp; Scents Lagos
                  </h2>
                  <p className="text-xs text-slate-500">
                    Arabian Perfumes, Silk Abayas &amp; Skincare
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                  6 Items Live
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {INITIAL_STANDALONE_PRODUCTS.slice(0, 2).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-28 w-full object-cover"
                    />
                    <div className="p-2.5 space-y-1">
                      <div className="text-xs font-bold text-slate-900 truncate">{item.name}</div>
                      <div className="font-mono text-xs font-extrabold text-emerald-700">
                        {formatCurrency(item.price, 'NGN')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs space-y-1">
                <div className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Verified Vendor Payout Account:</span>
                </div>
                <div className="font-mono text-[11px] font-bold text-emerald-900">
                  GTBank • 0458921044 • ZARA LUXE AND SCENTS
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/mbite/zara-luxe-lagos')}
                className="w-full py-3 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <ShoppingBag className="w-4 h-4 text-emerald-400" />
                <span>Test Live Customer Checkout Demo</span>
              </button>
            </div>
          </div>
        </section>

        {/* Targeted Social Commerce Value Props */}
        <section className="bg-white border-y border-[#E2E8F0] py-14 px-4 sm:px-6">
          <div className="max-w-7xl mx-auto space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="font-mono text-xs font-bold uppercase text-emerald-700">
                WHY 15,000+ SOCIAL SELLERS SWITCHED TO MBITE
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                Built for WhatsApp Status, Instagram Bio &amp; TikTok Sellers
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <CreditCard className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  No Commission on Sales
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Keep 100% of your profits. Buyers transfer directly into your verified bank account without middleman settlement delays or transaction cuts.
                </p>
              </div>

              <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
                  <Send className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Instant WhatsApp Orders
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Buyers browse your catalog and send formatted orders straight to your WhatsApp chat with item quantities, totals, and delivery addresses pre-filled.
                </p>
              </div>

              <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Verified Payment Accounts
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Add your bank details securely so buyers pay the right account every time, backed by Anti-Fraud Vendor KYC verification.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Published Pricing Tiers & FAQ Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-10">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold uppercase">
                  LIVE TRANSPARENT VENDOR PRICING (NGN &amp; USD)
                </span>
                <h3 className="text-2xl font-extrabold text-slate-900 mt-1">
                  Simple Monthly Plans for Every Social Seller
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500">
                Featured Pro Plan: {formatCurrency(proPlan.monthlyPriceNgn, 'NGN')}/mo (${proPlan.monthlyPriceUsd}/mo)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {pricingPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={`bg-white rounded-2xl border p-6 space-y-4 flex flex-col justify-between shadow-2xs ${
                    plan.id === 'Pro'
                      ? 'border-emerald-500 ring-1 ring-emerald-500/30'
                      : 'border-[#E2E8F0]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[10px] font-bold uppercase">
                        {plan.id} Tier
                      </span>
                      {plan.id === 'Pro' && (
                        <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold">
                          MOST POPULAR
                        </span>
                      )}
                    </div>
                    <h4 className="text-lg font-extrabold text-slate-900">{plan.name}</h4>
                    <div className="font-mono">
                      <span className="text-2xl font-black text-slate-900">
                        {formatCurrency(plan.monthlyPriceNgn, 'NGN')}
                      </span>
                      <span className="text-xs text-slate-500">
                        /mo • (${plan.monthlyPriceUsd}/mo)
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Annual: {formatCurrency(plan.annualPriceNgn, 'NGN')}/yr (${plan.annualPriceUsd}/yr)
                      </div>
                    </div>

                    <ul className="space-y-2 text-xs text-slate-700 border-t border-[#E2E8F0] pt-3">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          Up to <strong className="font-mono">{plan.maxProductsLimit.toLocaleString()}</strong> Products
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          {plan.featureFlags.customDomainSupport
                            ? 'Custom Domain Support (.com / .ng)'
                            : 'Standard mbite.store/[slug] Link'}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          {plan.featureFlags.analyticsAccess
                            ? 'Full Sales & Click-Through Analytics'
                            : 'Basic WhatsApp Order Routing'}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/mbite/register')}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer transition"
                  >
                    Start with {plan.name}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Vendor FAQs */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-emerald-600" />
              <h3 className="text-lg font-extrabold text-slate-900">
                Frequently Asked Questions for Online Vendors
              </h3>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {STANDALONE_FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between text-left font-bold text-sm text-slate-900 cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: SECURE VENDOR ONBOARDING & ANTI-FRAUD KYC (/mbite/register)
  // ============================================================================
  if (isRegisterRoute) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
        <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3.5">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Mbite Home</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-slate-500">Already have a store?</span>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/login')}
                className="px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-bold text-slate-800 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-2xl mx-auto w-full px-4 py-10">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 shadow-xs space-y-6">
            {/* Step Progress Indicator */}
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
              <div>
                <span className="font-mono text-[11px] font-bold uppercase text-emerald-700">
                  STEP {regStep} OF 2 • STANDALONE VENDOR ONBOARDING
                </span>
                <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
                  {regStep === 1
                    ? 'Step 1 — Account Credentials & Store Slug'
                    : 'Step 2 — Anti-Fraud Vendor KYC & Verified Payout Bank'}
                </h1>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-xs font-bold">
                <span
                  className={`px-2.5 py-1 rounded ${
                    regStep === 1
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  1. Account
                </span>
                <span
                  className={`px-2.5 py-1 rounded ${
                    regStep === 2
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  2. KYC &amp; Bank
                </span>
              </div>
            </div>

            {regError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{regError}</span>
              </div>
            )}

            {regStep === 1 ? (
              <form onSubmit={handleStep1Continue} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Store / Brand Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bella Hair Studio"
                      value={regStoreName}
                      onChange={(e) => {
                        setRegStoreName(e.target.value);
                        if (!regSlug) {
                          setRegSlug(sanitizeMbiteStoreSlug(e.target.value));
                        }
                      }}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Owner Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bella Okafor"
                      value={regOwnerName}
                      onChange={(e) => setRegOwnerName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="vendor@brand.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      WhatsApp Phone Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 0803 123 4567"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Account Password *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="At least 6 characters"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Store URL Slug *
                    </label>
                    <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                      <span className="px-2.5 py-2.5 bg-slate-100 text-slate-500 font-mono text-[11px] border-r border-[#E2E8F0]">
                        mbite.store/
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="my-brand"
                        value={regSlug}
                        onChange={(e) => setRegSlug(sanitizeMbiteStoreSlug(e.target.value))}
                        className="w-full px-2.5 py-2.5 font-mono font-bold text-slate-900 bg-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <span>Continue to Step 2: Anti-Fraud KYC</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleStep2CompleteRegistration} className="space-y-4 text-xs">
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-emerald-950">
                      <UserCheck className="w-4 h-4 text-emerald-700" />
                      <span>Anti-Fraud Identity Verification Mode</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRegKycMandatory(!regKycMandatory)}
                      className="px-2.5 py-1 rounded bg-white border border-emerald-300 font-mono text-[10px] font-bold text-emerald-800 cursor-pointer"
                    >
                      {regKycMandatory ? 'Mode: Mandatory KYC' : 'Mode: Optional KYC'}
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-900">
                    Ensures only verified human vendors can publish a store link, protecting buyers from scam storefronts and fake alerts.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Verification Document Type
                    </label>
                    <select
                      value={regKycType}
                      onChange={(e) => setRegKycType(e.target.value as any)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-bold text-slate-900"
                    >
                      <option value="BVN">Bank Verification Number (BVN)</option>
                      <option value="NIN">National ID Number (NIN)</option>
                      <option value="CAC_RC">Official Business Reg (CAC RC/BN)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {regKycType} Number {regKycMandatory ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      required={regKycMandatory}
                      placeholder={
                        regKycType === 'CAC_RC' ? 'e.g. RC-1948201' : '11-digit BVN or NIN'
                      }
                      value={regKycIdNumber}
                      onChange={(e) => setRegKycIdNumber(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
                  <div className="font-extrabold text-slate-900">
                    Verified Payout Bank Account (Displayed on Customer Checkouts)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Bank Name *
                      </label>
                      <select
                        value={regBankName}
                        onChange={(e) => setRegBankName(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-900"
                      >
                        {NIGERIAN_BANKS.map((bank) => (
                          <option key={bank} value={bank}>
                            {bank}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        10-Digit Account Number *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={10}
                        placeholder="0123456789"
                        value={regAccountNumber}
                        onChange={(e) => setRegAccountNumber(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Verified Account Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BELLA HAIR STUDIO ENTERPRISE"
                      value={regAccountName}
                      onChange={(e) => setRegAccountName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900 uppercase"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="px-4 py-3 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Complete KYC &amp; Launch Storefront</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // VIEW 3: STANDALONE VENDOR LOGIN (/mbite/login)
  // ============================================================================
  if (isLoginRoute) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
        <header className="bg-white border-b border-[#E2E8F0] px-4 sm:px-6 py-3.5">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Mbite Home</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/register')}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              Create Free Store
            </button>
          </div>
        </header>

        <main className="max-w-md mx-auto w-full px-4 py-14">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 shadow-xs space-y-5">
            <div className="space-y-1">
              <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                STANDALONE VENDOR PORTAL
              </span>
              <h1 className="text-xl font-extrabold text-slate-900">
                Sign In to Mbite Storefront
              </h1>
              <p className="text-xs text-slate-500">
                Manage your mobile product catalog, verified bank details, and WhatsApp order analytics.
              </p>
            </div>

            {toastBanner && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
                {toastBanner}
              </div>
            )}

            {loginError && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
                {loginError}
              </div>
            )}

            <form onSubmit={handleVendorLogin} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Vendor Email *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold text-xs sm:text-sm cursor-pointer transition"
              >
                Sign In to Vendor Cockpit
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // VIEW 4: STANDALONE VENDOR DASHBOARD & MANAGEMENT COCKPIT (/mbite/dashboard/*)
  // ============================================================================
  if (isDashboardRoute) {
    const activePlanTier = activeVendor.planTier || 'Pro';

    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
        {isImpersonatingStore && (
          <div className="bg-amber-500 text-slate-950 px-4 py-2 text-xs font-extrabold flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4" />
              <span>
                SUPER ADMIN IMPERSONATION MODE: Viewing merchant cockpit for{' '}
                <strong>{activeVendor.storeName}</strong> (mbite.store/{activeVendor.storeSlug})
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsImpersonatingStore(false);
                onNavigate('/app/admin/mbite/stores');
              }}
              className="px-3 py-1 rounded-lg bg-slate-950 text-white font-mono text-[11px] font-bold cursor-pointer"
            >
              Exit Impersonation → Super Admin Tower
            </button>
          </div>
        )}

        {/* Top Cockpit Header */}
        <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-3">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                onClick={() => onNavigate('/mbite')}
                className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center font-black text-white cursor-pointer shrink-0"
              >
                <Store className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-sm sm:text-base text-white">
                    {activeVendor.storeName}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                    KYC {activeVendor.kycStatus.toUpperCase()} ({activeVendor.kycVerificationType})
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-mono text-[10px] font-bold uppercase">
                    {activePlanTier} Plan
                  </span>
                </div>
                <div className="font-mono text-[11px] text-emerald-400">
                  https://mbite.store/{activeVendor.storeSlug}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowUpgradeModal(true)}
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Upgrade / Plans</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/app/admin/mbite/stores')}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-mono font-bold cursor-pointer"
              >
                Super Admin
              </button>

              <button
                type="button"
                onClick={() => copyStoreUrl(activeVendor.storeSlug)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedStoreUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied Store Link!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate(`/mbite/${activeVendor.storeSlug}`)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Public Storefront</span>
              </button>

              <button
                type="button"
                onClick={handleVendorSignOut}
                className="px-3 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="max-w-7xl mx-auto pt-3 mt-3 border-t border-slate-800 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'analytics'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Sales &amp; Order Analytics</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/orders')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'orders'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Orders &amp; Cart Recovery</span>
              {pendingRecoveryCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-extrabold">
                  {pendingRecoveryCount}
                </span>
              )}
              {unreadOrderChatsCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-400 text-slate-950 font-extrabold">
                  {unreadOrderChatsCount} chat
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/products')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'products'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Catalog &amp; Inventory Manager ({vendorProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/payments')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'payments'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Payment Account Settings</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/settings')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'settings'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Currency &amp; Crypto</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/delivery')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'delivery'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Delivery Zones</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/marketing')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'marketing'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Marketing &amp; Coupons</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/app/dashboard/social')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'social'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Social Sync &amp; DMs</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/customers')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'customers'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Customers CRM</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/app/dashboard/settings/branding')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'branding'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Branding &amp; UI</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/settings/escrow')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'escrow'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Escrow Protection</span>
              {vendorAnalytics.escrowHeldCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-indigo-400 text-slate-950 font-extrabold">
                  {vendorAnalytics.escrowHeldCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/support')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                dashboardTab === 'support'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Support &amp; Help</span>
              {vendorSupportCounts.activeCount > 0 && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 font-extrabold">
                  {vendorSupportCounts.activeCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6 pb-24">
          {toastBanner && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center justify-between">
              <span>{toastBanner}</span>
              <button
                type="button"
                onClick={() => setToastBanner(null)}
                className="font-mono text-emerald-800"
              >
                ✕
              </button>
            </div>
          )}

          {/* Always Show the 4 Core Analytics Cards at the top of Analytics or Overview */}
          {dashboardTab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Total Sales Amount
                  </span>
                  <div className="font-mono text-2xl font-black text-slate-900 tabular-nums">
                    {formatCurrency(vendorAnalytics.totalSalesAmount, activeVendor.currency)}
                  </div>
                  <span className="text-[11px] text-emerald-700 font-semibold block">
                    ✓ Settled directly to {activeVendor.bankDetails.bankName}
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Pending Sales Transactions
                  </span>
                  <div className="font-mono text-2xl font-black text-amber-600 tabular-nums">
                    {vendorAnalytics.pendingSalesTransactions}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    WhatsApp orders awaiting transfer confirmation
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Pending Customer Payments
                  </span>
                  <div className="font-mono text-2xl font-black text-rose-600 tabular-nums">
                    {formatCurrency(vendorAnalytics.pendingCustomerPayments, activeVendor.currency)}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    Expected bank transfer inflow from buyers
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Storefront Click-Throughs
                  </span>
                  <div className="font-mono text-2xl font-black text-blue-600 tabular-nums">
                    {vendorAnalytics.storefrontClickThroughs.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    Bio link &amp; WhatsApp status visits
                  </span>
                </div>
              </div>

              {/* Recent WhatsApp Orders Table */}
              <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Recent WhatsApp Storefront Orders ({vendorOrders.length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Confirm incoming bank transfers to move orders from Pending Customer Payments to Total Sales.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                        <th className="py-2.5 px-4">Order Ref</th>
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-4">Delivery Address</th>
                        <th className="py-2.5 px-4 text-right">Order Amount</th>
                        <th className="py-2.5 px-4 text-center">Payment Status</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {vendorOrders.map((ord) => (
                        <tr key={ord.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">
                            #{ord.orderRef}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{ord.buyerName}</div>
                            <div className="font-mono text-[11px] text-slate-500">
                              {ord.buyerPhone}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                            {ord.deliveryAddress}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                            {formatCurrency(ord.totalAmount, ord.currency || activeVendor.currency)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                                ord.paymentStatus === 'paid'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {ord.paymentStatus === 'paid' ? 'PAID' : 'PENDING PAYMENT'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenVendorOrderChat(ord.id)}
                                className={`px-2.5 py-1 rounded border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                  ord.unreadByVendor
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                    : 'border-[#E2E8F0] bg-white hover:bg-slate-100 text-slate-700'
                                }`}
                              >
                                <MessageSquare className="w-3 h-3 text-emerald-600" />
                                <span>
                                  Chat ({ord.orderMessages?.length || 0})
                                  {ord.unreadByVendor ? ' · New' : ''}
                                </span>
                              </button>
                              {ord.paymentStatus !== 'paid' ? (
                                <button
                                  type="button"
                                  onClick={() => handleMarkOrderPaid(ord.id)}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                >
                                  Mark Payment Received
                                </button>
                              ) : (
                                <span className="font-mono text-[11px] text-slate-400">
                                  Verified
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CATALOG & INVENTORY MANAGER (/mbite/dashboard/products) */}
          {dashboardTab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 5 Cols: Add / Edit Product Form */}
              <form
                onSubmit={handleSaveProductCrud}
                className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {editingProductId ? 'Edit Product in Catalog' : 'Add New Product to Storefront'}
                  </h2>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(null);
                        setProdName('');
                        setProdSku('');
                        setProdImageUrl('');
                      }}
                      className="text-xs font-bold text-rose-600 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oud Mood Elixir 100ml"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Category</label>
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">SKU Code</label>
                    <input
                      type="text"
                      placeholder="ZARA-007"
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Price (₦) *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Available Stock *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Short Product Description
                  </label>
                  <input
                    type="text"
                    placeholder="Key highlights, sizes or scent notes"
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Compressed Product Photo (Max 800px)
                  </label>
                  <ProductImageUpload
                    value={prodImageUrl}
                    onChange={(url) => setProdImageUrl(url)}
                    category={prodCategory}
                    skuCode={prodSku || 'MB-SKU'}
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer transition"
                >
                  {editingProductId ? 'Save Product Changes' : 'Add Product to Mbite Store'}
                </button>
              </form>

              {/* Right 7 Cols: Product Catalog CRUD Table */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Storefront Products ({vendorProducts.length})
                  </h2>
                  <span className="font-mono text-xs text-slate-500">
                    mbite.store/{activeVendor.storeSlug}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4 text-right">Price</th>
                        <th className="py-2.5 px-4 text-center">Stock Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {vendorProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              {prod.imageUrl ? (
                                <img
                                  src={prod.imageUrl}
                                  alt={prod.name}
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-[#E2E8F0] flex items-center justify-center font-mono text-[10px] text-slate-400 shrink-0">
                                  IMG
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {prod.sku} • {prod.category}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900">
                            {formatCurrency(prod.price, activeVendor.currency)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleProductStockStatus(prod)}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase cursor-pointer ${
                                prod.inStock && prod.stock > 0
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {prod.inStock && prod.stock > 0
                                ? `IN STOCK (${prod.stock})`
                                : 'OUT OF STOCK'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleStartEditProduct(prod)}
                                aria-label={`Edit ${prod.name}`}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-100 text-slate-700 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(prod.id)}
                                aria-label={`Delete ${prod.name}`}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PAYMENT ACCOUNT SETTINGS (/mbite/dashboard/payments) */}
          {dashboardTab === 'payments' && (
            <div className="max-w-2xl bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-5 text-xs">
              <div className="border-b border-[#E2E8F0] pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Verified Payout Bank Account Settings
                  </h2>
                  <p className="text-xs text-slate-500">
                    Displayed automatically on customer checkout summaries and 1-click WhatsApp order payloads.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold">
                  KYC VERIFIED
                </span>
              </div>

              <form onSubmit={handleSavePaymentAccountSettings} className="space-y-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Name *</label>
                  <select
                    value={payBankName}
                    onChange={(e) => setPayBankName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-900"
                  >
                    {NIGERIAN_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Account Number (10 Digits) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={payAccNumber}
                      onChange={(e) => setPayAccNumber(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Account Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={payAccName}
                      onChange={(e) => setPayAccName(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900 uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    WhatsApp Order Receiving Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={payWhatsapp}
                    onChange={(e) => setPayWhatsapp(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                  />
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold cursor-pointer transition"
                >
                  Save Payment Account Settings
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: SUPPORT & HELP INBOX (/mbite/dashboard/support & /app/dashboard/support) */}
          {dashboardTab === 'support' && (
            <section
              aria-label="Mbite Merchant Support & Help Center"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left 4 Cols: Ticket List & New Ticket Button */}
              <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden shadow-2xs">
                <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Support &amp; Help Center
                    </h2>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Direct line to Mbite Super Admin Team
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewTicketForm(true)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </button>
                </div>

                <div className="divide-y divide-[#E2E8F0] max-h-[540px] overflow-y-auto">
                  {vendorSupportTickets.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
                      <div className="text-xs font-bold text-slate-700">
                        No support chats yet
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Start a conversation with our team anytime.
                      </p>
                    </div>
                  ) : (
                    vendorSupportTickets.map((ticket) => {
                      const isSelected = !showNewTicketForm && activeMerchantTicket?.id === ticket.id;
                      const lastMsg = ticket.messages[ticket.messages.length - 1];
                      return (
                        <button
                          key={ticket.id}
                          type="button"
                          onClick={() => handleSelectMerchantTicket(ticket.id)}
                          className={`w-full text-left p-4 space-y-1.5 transition cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-50/50 border-l-4 border-l-emerald-600'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {ticket.unreadByMerchant && (
                                <span
                                  className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"
                                  title="New reply from Mbite Support"
                                />
                              )}
                              <span className="font-mono text-[11px] font-bold text-slate-500">
                                #{ticket.ticketRef}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 truncate">
                                • {ticket.category}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase shrink-0 border ${
                                ticket.status === 'Open'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : ticket.status === 'In Progress'
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 line-clamp-1">
                            {ticket.subject}
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-1">
                            {lastMsg?.body}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400">
                            Updated {ticket.updatedAt}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right 8 Cols: New Ticket Composer OR Live Chat Conversation */}
              <div className="lg:col-span-8">
                {showNewTicketForm || !activeMerchantTicket ? (
                  <form
                    onSubmit={handleCreateSupportTicket}
                    className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-4 shadow-2xs text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase text-emerald-700">
                          MBITE MERCHANT HELP DESK
                        </span>
                        <h3 className="text-base font-extrabold text-slate-900">
                          Start a New Support Request
                        </h3>
                      </div>
                      {activeMerchantTicket && (
                        <button
                          type="button"
                          onClick={() => setShowNewTicketForm(false)}
                          className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Back to Active Thread
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Topic / Subject *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Custom domain DNS check or payout question"
                          value={newTicketSubject}
                          onChange={(e) => setNewTicketSubject(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Category</label>
                        <select
                          value={newTicketCategory}
                          onChange={(e) =>
                            setNewTicketCategory(e.target.value as MbiteSupportCategory)
                          }
                          className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-bold text-slate-900"
                        >
                          <option value="General Help">General Help</option>
                          <option value="Payout & Bank">Payout &amp; Bank</option>
                          <option value="Custom Domain">Custom Domain</option>
                          <option value="Catalog & Images">Catalog &amp; Images</option>
                          <option value="KYC & Compliance">KYC &amp; Compliance</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        How can the Mbite team help you? *
                      </label>
                      <textarea
                        rows={4}
                        required
                        placeholder="Describe your question or issue clearly..."
                        value={newTicketMessage}
                        onChange={(e) => setNewTicketMessage(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="font-mono text-[11px] text-slate-500">
                        Store: mbite.store/{activeVendor.storeSlug} • {activePlanTier} Plan
                      </span>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-2 cursor-pointer transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Support Chat</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden shadow-2xs flex flex-col">
                    {/* Ticket Conversation Header */}
                    <div className="p-4 sm:p-5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#0F172A] text-white">
                            #{activeMerchantTicket.ticketRef}
                          </span>
                          <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                            {activeMerchantTicket.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border ${
                              activeMerchantTicket.status === 'Open'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : activeMerchantTicket.status === 'In Progress'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {activeMerchantTicket.status}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          {activeMerchantTicket.subject}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('/app/admin/support')}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-mono font-bold cursor-pointer"
                          title="Inspect Super Admin Inbox View"
                        >
                          Super Admin Inbox →
                        </button>
                      </div>
                    </div>

                    {/* Message Feed */}
                    <div className="p-5 space-y-4 bg-[#F8FAFC]/60 min-h-[300px] max-h-[420px] overflow-y-auto">
                      {activeMerchantTicket.messages.map((msg) => {
                        const isMerchant = msg.senderRole === 'merchant';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMerchant ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs border ${
                                isMerchant
                                  ? 'bg-[#0F172A] text-white border-slate-800'
                                  : 'bg-white text-slate-800 border-[#E2E8F0]'
                              }`}
                            >
                              <div
                                className={`flex items-center gap-2 mb-1 font-mono text-[10px] font-bold ${
                                  isMerchant ? 'text-emerald-300' : 'text-emerald-700'
                                }`}
                              >
                                <span>{msg.senderName}</span>
                                <span>•</span>
                                <span>{msg.createdAt}</span>
                              </div>
                              <p className="whitespace-pre-wrap">{msg.body}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Merchant Instant Message Input */}
                    <form
                      onSubmit={handleSendMerchantReply}
                      className="p-4 bg-white border-t border-[#E2E8F0] flex flex-col sm:flex-row gap-3"
                    >
                      <input
                        type="text"
                        aria-label="Type a message to Mbite Support"
                        placeholder="Type your reply to the Mbite support team..."
                        value={merchantReplyText}
                        onChange={(e) => setMerchantReplyText(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900 font-medium"
                      />
                      <button
                        type="submit"
                        disabled={!merchantReplyText.trim()}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Message</span>
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 5: ORDERS & CART RECOVERY (/mbite/dashboard/orders & /app/dashboard/orders) */}
          {dashboardTab === 'orders' && (
            <section aria-label="Orders and WhatsApp Cart Recovery" className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Total Initiated Orders
                  </span>
                  <div className="font-mono text-2xl font-black text-slate-900 tabular-nums">
                    {vendorOrders.length}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    Logged across WhatsApp storefront checkouts
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Pending WhatsApp Transfers
                  </span>
                  <div className="font-mono text-2xl font-black text-amber-600 tabular-nums">
                    {pendingRecoveryCount}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    Abandoned / awaiting buyer transfer proof
                  </span>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-slate-500">
                    Recoverable Order Value
                  </span>
                  <div className="font-mono text-2xl font-black text-emerald-700 tabular-nums">
                    {formatCurrency(vendorAnalytics.pendingCustomerPayments, activeVendor.currency)}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    Ready for 1-click WhatsApp follow-up
                  </span>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Orders &amp; Automated WhatsApp Cart Recovery
                    </h2>
                    <p className="text-xs text-slate-500">
                      Every WhatsApp checkout is logged as <span className="font-mono font-bold text-amber-700">Pending WhatsApp Transfer</span> until verified. Follow up in 1 click to recover abandoned bags.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={orderRecoverySearch}
                        onChange={(e) => setOrderRecoverySearch(e.target.value)}
                        placeholder="Search ref, buyer, phone..."
                        className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
                      />
                    </div>
                    {(['all', 'pending', 'escrow_held', 'paid', 'chats'] as const).map((filterKey) => (
                      <button
                        key={filterKey}
                        type="button"
                        onClick={() => setOrderRecoveryFilter(filterKey)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                          orderRecoveryFilter === filterKey
                            ? 'bg-[#0F172A] text-white'
                            : 'bg-[#F8FAFC] border border-[#E2E8F0] text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {filterKey === 'all'
                          ? 'All Orders'
                          : filterKey === 'pending'
                          ? 'Pending / Abandoned'
                          : filterKey === 'escrow_held'
                          ? 'Escrow Held'
                          : filterKey === 'paid'
                          ? 'Paid'
                          : `Order Chats${unreadOrderChatsCount > 0 ? ` (${unreadOrderChatsCount} New)` : ''}`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                        <th className="py-2.5 px-4">Order Ref</th>
                        <th className="py-2.5 px-4">Customer</th>
                        <th className="py-2.5 px-4">Items &amp; Channel</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                        <th className="py-2.5 px-4 text-center">Status</th>
                        <th className="py-2.5 px-4 text-right">Recovery &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {filteredVendorOrders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                            No orders match the current filter.
                          </td>
                        </tr>
                      ) : (
                        filteredVendorOrders.map((ord) => {
                          const isEscrowFrozen =
                            ord.paymentStatus === 'escrow_frozen' ||
                            ord.escrowStatus === 'escrow_frozen' ||
                            ord.escrowStatus === 'disputed' ||
                            ord.fulfillmentStatus === 'disputed';
                          const isEscrowRefunded =
                            ord.paymentStatus === 'refunded' || ord.escrowStatus === 'refunded';
                          const isEscrowHeld =
                            (ord.paymentStatus === 'escrow_held' ||
                              ord.paymentStatus === 'escrow_funded') &&
                            !isEscrowFrozen &&
                            !isEscrowRefunded;
                          const isPending =
                            ord.paymentStatus !== 'paid' &&
                            !isEscrowHeld &&
                            !isEscrowFrozen &&
                            !isEscrowRefunded;
                          const orderCurrency = ord.currency || activeVendor.currency || 'NGN';
                          const isDispatchFormOpen = inlineDispatchOrderId === ord.id;
                          return (
                            <React.Fragment key={ord.id}>
                              <tr className="hover:bg-slate-50">
                                <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                                  <div>#{ord.orderRef}</div>
                                  {ord.reminderSentAt && (
                                    <div className="text-[10px] text-emerald-700 flex items-center gap-1 mt-0.5">
                                      <Clock className="w-3 h-3" />
                                      <span>Reminded {ord.reminderSentAt}</span>
                                    </div>
                                  )}
                                  {ord.escrowProtected && (
                                    <div className="text-[10px] text-indigo-700 flex items-center gap-1 mt-0.5">
                                      <ShieldCheck className="w-3 h-3" />
                                      <span>
                                        {ord.escrowStatus === 'released'
                                          ? 'Settled / Completed'
                                          : isEscrowFrozen
                                          ? 'escrow_frozen'
                                          : isEscrowRefunded
                                          ? 'Refunded from Vault'
                                          : 'Mbite Escrow (+1%)'}
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900">{ord.buyerName}</div>
                                  <div className="font-mono text-[11px] text-slate-500">
                                    {ord.buyerPhone}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-slate-600">
                                  <div className="font-medium text-slate-800 line-clamp-1">
                                    {ord.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
                                  </div>
                                  <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                                    {ord.paymentMethod || 'Direct Bank Transfer'}
                                    {ord.deliveryZoneName ? ` • ${ord.deliveryZoneName}` : ''}
                                    {ord.couponCode ? ` • Promo: ${ord.couponCode}` : ''}
                                  </div>
                                  {(ord.courierName || ord.trackingWaybill || ord.dispatchReceiptRef) && (
                                    <div className="font-mono text-[10px] text-indigo-700 font-semibold mt-1 flex flex-wrap items-center gap-1.5">
                                      <Truck className="w-3 h-3" />
                                      <span>
                                        {ord.courierName || 'Courier'} • Waybill:{' '}
                                        {ord.trackingWaybill || 'Logged'}
                                        {ord.dispatchReceiptRef ? ` • Receipt: ${ord.dispatchReceiptRef}` : ''}
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                                  {formatCurrency(ord.totalAmount, orderCurrency)}
                                </td>
                                <td className="py-3 px-4 text-center whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-1 rounded font-mono text-[10px] font-bold border inline-flex items-center gap-1 ${
                                      ord.paymentStatus === 'paid'
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                        : isEscrowFrozen
                                        ? 'bg-rose-50 text-rose-800 border-rose-200'
                                        : isEscrowRefunded
                                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                                        : isEscrowHeld
                                        ? 'bg-amber-50 text-amber-800 border-amber-300'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                  >
                                    {ord.paymentStatus === 'paid'
                                      ? ord.escrowProtected
                                        ? 'Settled / Completed'
                                        : 'PAID'
                                      : isEscrowFrozen
                                      ? 'escrow_frozen'
                                      : isEscrowRefunded
                                      ? 'Refunded'
                                      : isEscrowHeld
                                      ? 'Secured in Escrow'
                                      : ord.paymentStatus === 'Pending WhatsApp Transfer'
                                      ? 'Pending WhatsApp Transfer'
                                      : 'Pending Payment'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenVendorOrderChat(ord.id)}
                                      aria-label={`Order Chat for #${ord.orderRef}`}
                                      className={`px-2.5 py-1.5 rounded-lg border font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                                        ord.unreadByVendor
                                          ? 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900'
                                          : 'border-[#E2E8F0] bg-white hover:bg-slate-100 text-slate-800'
                                      }`}
                                    >
                                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>
                                        Order Chat ({ord.orderMessages?.length || 0})
                                        {ord.unreadByVendor ? ' · New' : ''}
                                      </span>
                                    </button>
                                    {(isEscrowHeld || isEscrowFrozen || ord.escrowProtected) && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isDispatchFormOpen) {
                                            setInlineDispatchOrderId(null);
                                          } else {
                                            setInlineDispatchOrderId(ord.id);
                                            setInlineCourierInput(
                                              ord.courierName || 'DHL Express Nigeria'
                                            );
                                            setInlineWaybillInput(ord.trackingWaybill || '');
                                            setInlineReceiptInput(ord.dispatchReceiptRef || '');
                                          }
                                        }}
                                        className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                                      >
                                        <Truck className="w-3.5 h-3.5 text-indigo-600" />
                                        <span>
                                          {ord.trackingWaybill ? 'Update Waybill' : 'Log Dispatch / Waybill'}
                                        </span>
                                      </button>
                                    )}
                                    {isEscrowHeld && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleReleaseEscrowFunds(ord.id)}
                                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>Confirm Delivery &amp; Release Funds</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleFlagEscrowDispute(ord.id)}
                                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] cursor-pointer"
                                        >
                                          Flag Dispute
                                        </button>
                                      </>
                                    )}
                                    {isPending && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleTriggerWhatsAppReminder(ord)}
                                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                                        >
                                          <MessageCircle className="w-3.5 h-3.5" />
                                          <span>Send WhatsApp Reminder</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleMarkOrderPaid(ord.id)}
                                          className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                                        >
                                          Mark Paid
                                        </button>
                                      </>
                                    )}
                                    {!isPending && !isEscrowHeld && !isEscrowFrozen && (
                                      <span className="font-mono text-[11px] text-emerald-700 font-bold">
                                        {isEscrowRefunded ? 'Refunded' : '✓ Settled / Completed'}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              {isDispatchFormOpen && (
                                <tr className="bg-indigo-50/40 border-b border-[#E2E8F0]">
                                  <td colSpan={6} className="px-4 py-3">
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!inlineWaybillInput.trim()) return;
                                        handleLogVendorDispatch({
                                          orderId: ord.id,
                                          courierName:
                                            inlineCourierInput.trim() || 'Courier Partner',
                                          trackingWaybill: inlineWaybillInput.trim(),
                                          dispatchReceiptRef:
                                            inlineReceiptInput.trim() || undefined,
                                        });
                                        setInlineDispatchOrderId(null);
                                      }}
                                      className="flex flex-wrap items-end gap-2.5 text-xs"
                                    >
                                      <div className="min-w-[170px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-indigo-950 mb-1">
                                          Courier Partner
                                        </label>
                                        <input
                                          type="text"
                                          value={inlineCourierInput}
                                          onChange={(e) => setInlineCourierInput(e.target.value)}
                                          placeholder="e.g. GIG Logistics / DHL"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-slate-900"
                                        />
                                      </div>
                                      <div className="min-w-[180px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-indigo-950 mb-1">
                                          Tracking Waybill # *
                                        </label>
                                        <input
                                          type="text"
                                          required
                                          value={inlineWaybillInput}
                                          onChange={(e) => setInlineWaybillInput(e.target.value)}
                                          placeholder="e.g. GIG-LAG-992014"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono text-slate-900"
                                        />
                                      </div>
                                      <div className="min-w-[170px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-indigo-950 mb-1">
                                          Dispatch Receipt Ref
                                        </label>
                                        <input
                                          type="text"
                                          value={inlineReceiptInput}
                                          onChange={(e) => setInlineReceiptInput(e.target.value)}
                                          placeholder="e.g. RCP-DISPATCH-894"
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono text-slate-900"
                                        />
                                      </div>
                                      <button
                                        type="submit"
                                        className="px-3.5 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-bold cursor-pointer"
                                      >
                                        Save &amp; Notify Buyer
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setInlineDispatchOrderId(null)}
                                        className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-slate-600 font-bold cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </form>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* TAB 6: MULTI-CURRENCY & STABLECOIN SETTINGS (/mbite/dashboard/settings & /app/dashboard/settings) */}
          {dashboardTab === 'settings' && (
            <section aria-label="Currency and Crypto Settings" className="max-w-3xl space-y-6">
              <form
                onSubmit={handleSaveCurrencyCryptoSettings}
                className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-6 text-xs"
              >
                <div className="border-b border-[#E2E8F0] pb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-emerald-700">
                      CROSS-BORDER CHECKOUT &amp; STABLECOIN RAILS
                    </span>
                    <h2 className="text-base font-extrabold text-slate-900">
                      Currency &amp; Crypto Payment Settings
                    </h2>
                    <p className="text-xs text-slate-500">
                      Enable international buyers to switch fiat currencies and pay via USDT/USDC or Mobile Money.
                    </p>
                  </div>
                </div>

                {/* Accepted Fiat Currencies */}
                <div className="space-y-3">
                  <div className="font-bold text-slate-800">
                    Accepted Storefront Fiat Currencies
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        { code: 'NGN', label: 'NGN (₦ Naira)', rateHint: 'Base Currency' },
                        { code: 'GHS', label: 'GHS (GH₵ Cedi)', rateHint: 'Ghana Buyers' },
                        { code: 'KES', label: 'KES (KSh)', rateHint: 'Kenya Buyers' },
                        { code: 'USD', label: 'USD ($ Dollar)', rateHint: 'Diaspora / Global' },
                      ] as const
                    ).map((item) => {
                      const checked = cfgCurrencies.includes(item.code);
                      return (
                        <label
                          key={item.code}
                          className={`p-3 rounded-xl border cursor-pointer flex items-start gap-2.5 transition ${
                            checked
                              ? 'border-emerald-500 bg-emerald-50/40'
                              : 'border-[#E2E8F0] bg-[#F8FAFC]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAcceptedCurrency(item.code)}
                            className="mt-0.5 accent-emerald-600"
                          />
                          <div>
                            <div className="font-mono font-extrabold text-slate-900">
                              {item.label}
                            </div>
                            <div className="text-[10px] text-slate-500">{item.rateHint}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Money Details */}
                <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
                  <div className="flex items-center gap-2 font-bold text-slate-800">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <span>Mobile Money Collection Details (MoMo / M-Pesa)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Provider</label>
                      <input
                        type="text"
                        value={cfgMomoProvider}
                        onChange={(e) => setCfgMomoProvider(e.target.value)}
                        placeholder="MTN MoMo / M-Pesa"
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">MoMo Number</label>
                      <input
                        type="text"
                        value={cfgMomoNumber}
                        onChange={(e) => setCfgMomoNumber(e.target.value)}
                        placeholder="+233 24 000 1122"
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Registered Name</label>
                      <input
                        type="text"
                        value={cfgMomoName}
                        onChange={(e) => setCfgMomoName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono uppercase text-slate-900"
                      />
                    </div>
                  </div>
                </div>

                {/* USDT / USDC Stablecoin Settings */}
                <div className="space-y-4 pt-4 border-t border-[#E2E8F0]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-emerald-600" />
                      <div>
                        <div className="font-bold text-slate-900">
                          USDT / USDC Stablecoin Payment Option
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Display your verified TRC20 / ERC20 wallet address at storefront checkout.
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={cfgCryptoEnabled}
                        onChange={(e) => setCfgCryptoEnabled(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      <span>{cfgCryptoEnabled ? 'Enabled on Checkout' : 'Disabled'}</span>
                    </label>
                  </div>

                  {cfgCryptoEnabled && (
                    <div className="space-y-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          Preferred Default Network
                        </label>
                        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5">
                          {(['TRC20', 'ERC20'] as const).map((net) => (
                            <button
                              key={net}
                              type="button"
                              onClick={() => setCfgPreferredNetwork(net)}
                              className={`px-3 py-1 rounded-md font-mono text-xs font-bold cursor-pointer ${
                                cfgPreferredNetwork === net
                                  ? 'bg-[#0F172A] text-white'
                                  : 'text-slate-600'
                              }`}
                            >
                              {net}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          USDT / USDC TRC20 (Tron) Wallet Address
                        </label>
                        <input
                          type="text"
                          value={cfgTrc20Address}
                          onChange={(e) => setCfgTrc20Address(e.target.value)}
                          placeholder="TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE"
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white font-mono text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          USDT / USDC ERC20 (Ethereum) Wallet Address
                        </label>
                        <input
                          type="text"
                          value={cfgErc20Address}
                          onChange={(e) => setCfgErc20Address(e.target.value)}
                          placeholder="0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white font-mono text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-end">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold cursor-pointer transition"
                  >
                    Save Currency &amp; Crypto Settings
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 7: SMART DELIVERY FEE CALCULATOR & ZONE MANAGER (/mbite/dashboard/delivery & /app/dashboard/delivery) */}
          {dashboardTab === 'delivery' && (
            <section
              aria-label="Delivery Zone Manager"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              <form
                onSubmit={handleSaveDeliveryZone}
                className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
              >
                <div className="border-b border-[#E2E8F0] pb-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-emerald-700">
                      SHIPPING RATE ENGINE
                    </span>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      {editingZoneId ? 'Edit Delivery Zone' : 'Add Custom Delivery Zone'}
                    </h2>
                  </div>
                  {editingZoneId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingZoneId(null);
                        setZoneNameInput('');
                        setZoneDescInput('');
                        setZoneRateInput('2500');
                      }}
                      className="text-xs font-bold text-rose-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Zone Name *</label>
                  <input
                    type="text"
                    required
                    value={zoneNameInput}
                    onChange={(e) => setZoneNameInput(e.target.value)}
                    placeholder="e.g. Zone 4: Express Airport Dispatch"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Coverage / Dispatch ETA Note
                  </label>
                  <input
                    type="text"
                    value={zoneDescInput}
                    onChange={(e) => setZoneDescInput(e.target.value)}
                    placeholder="e.g. Same-day rider within 3 hours"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Flat Delivery Rate ({activeVendor.currency || 'NGN'}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={zoneRateInput}
                    onChange={(e) => setZoneRateInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900"
                  />
                </div>

                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zoneActiveInput}
                    onChange={(e) => setZoneActiveInput(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Active on public storefront checkout</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer transition"
                >
                  {editingZoneId ? 'Save Zone Changes' : 'Add Delivery Zone'}
                </button>
              </form>

              <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-slate-900">
                      Configured Delivery Zones ({(activeVendor.deliveryZones || []).length})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Buyers pick a zone at checkout; fees auto-calculate and append to WhatsApp summaries.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                        <th className="py-2.5 px-4">Delivery Zone</th>
                        <th className="py-2.5 px-4 text-right">Flat Rate</th>
                        <th className="py-2.5 px-4 text-center">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {(activeVendor.deliveryZones || []).map((zone) => (
                        <tr key={zone.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{zone.name}</div>
                            <div className="text-[11px] text-slate-500">{zone.description}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatCurrency(zone.flatRate, activeVendor.currency)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleZoneActive(zone.id)}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border cursor-pointer ${
                                zone.isActive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                            >
                              {zone.isActive ? 'ACTIVE' : 'PAUSED'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                aria-label={`Edit ${zone.name}`}
                                onClick={() => {
                                  setEditingZoneId(zone.id);
                                  setZoneNameInput(zone.name);
                                  setZoneDescInput(zone.description || '');
                                  setZoneRateInput(String(zone.flatRate));
                                  setZoneActiveInput(zone.isActive);
                                }}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-100 text-slate-700 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${zone.name}`}
                                onClick={() => handleDeleteZone(zone.id)}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* TAB 8: MARKETING, FLASH BANNERS & COUPONS (/mbite/dashboard/marketing & /app/dashboard/marketing) */}
          {dashboardTab === 'marketing' && (
            <section aria-label="Marketing and Discount Coupons" className="space-y-6">
              {/* Top Card: Flash Sale Announcement Ticker Banner */}
              <form
                onSubmit={handleSaveMarketingBanner}
                className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <div>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        Top Ticker Flash Sale Announcement Banner
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Renders cleanly at the top of mbite.store/{activeVendor.storeSlug} to drive instant promo code conversions.
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer font-bold">
                    <input
                      type="checkbox"
                      checked={mktBannerEnabled}
                      onChange={(e) => setMktBannerEnabled(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    <span>{mktBannerEnabled ? 'Banner Live' : 'Banner Paused'}</span>
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={mktBannerText}
                    onChange={(e) => setMktBannerText(e.target.value)}
                    placeholder="⚡ Weekend Clearance: Use code SAVE10 for 10% off!"
                    className="flex-1 px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    Save Announcement Banner
                  </button>
                </div>

                {mktBannerEnabled && mktBannerText.trim() && (
                  <div className="rounded-lg bg-emerald-950 text-emerald-100 px-4 py-2 text-center font-bold text-xs border border-emerald-800">
                    {mktBannerText}
                  </div>
                )}
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Create Coupon Form */}
                <form
                  onSubmit={handleCreateCoupon}
                  className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
                >
                  <div className="border-b border-[#E2E8F0] pb-3">
                    <span className="font-mono text-[10px] font-bold uppercase text-emerald-700">
                      PROMO CODE BUILDER
                    </span>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Create Digital Discount Coupon
                    </h3>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Coupon Code *</label>
                    <input
                      type="text"
                      required
                      value={cpnCodeInput}
                      onChange={(e) => setCpnCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. DETTY20 or VIP5000"
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold uppercase text-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Discount Type</label>
                      <select
                        value={cpnTypeInput}
                        onChange={(e) =>
                          setCpnTypeInput(e.target.value as StandaloneMbiteCouponType)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-bold text-slate-900"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed Amount ({activeVendor.currency})</option>
                        <option value="free_shipping">Free Delivery</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        {cpnTypeInput === 'percentage'
                          ? 'Discount (%)'
                          : cpnTypeInput === 'fixed'
                          ? `Discount (${activeVendor.currency})`
                          : 'Waived Fee'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        disabled={cpnTypeInput === 'free_shipping'}
                        value={cpnTypeInput === 'free_shipping' ? '0' : cpnValueInput}
                        onChange={(e) => setCpnValueInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900 disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Minimum Order Subtotal ({activeVendor.currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={cpnMinOrderInput}
                      onChange={(e) => setCpnMinOrderInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer transition"
                  >
                    Publish Coupon Code
                  </button>
                </form>

                {/* Coupons List Table */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                  <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Storefront Discount Coupons (
                      {(activeVendor.marketingConfig?.coupons || []).length})
                    </h3>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                          <th className="py-2.5 px-4">Code</th>
                          <th className="py-2.5 px-4">Reward Rule</th>
                          <th className="py-2.5 px-4 text-center">Redemptions</th>
                          <th className="py-2.5 px-4 text-center">Status</th>
                          <th className="py-2.5 px-4 text-right">Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {(activeVendor.marketingConfig?.coupons || []).map((cpn) => (
                          <tr key={cpn.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-black text-slate-900">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 border border-[#E2E8F0]">
                                <Tag className="w-3 h-3 text-emerald-600" />
                                {cpn.code}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700 font-semibold">
                              {cpn.type === 'percentage'
                                ? `${cpn.value}% Off Subtotal`
                                : cpn.type === 'fixed'
                                ? `${formatCurrency(cpn.value, activeVendor.currency)} Off`
                                : 'Free Delivery Zone Fee'}
                              {cpn.minOrderAmount && cpn.minOrderAmount > 0 ? (
                                <span className="block font-mono text-[10px] text-slate-500">
                                  Min order: {formatCurrency(cpn.minOrderAmount, activeVendor.currency)}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-slate-700 tabular-nums">
                              {cpn.usageCount}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleToggleCoupon(cpn.id)}
                                className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border cursor-pointer ${
                                  cpn.isActive
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                {cpn.isActive ? 'ACTIVE' : 'PAUSED'}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                aria-label={`Delete coupon ${cpn.code}`}
                                onClick={() => handleDeleteCoupon(cpn.id)}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Feature 3: Automated WhatsApp Marketing & CRM Re-engagement Engine */}
              <MbiteWhatsAppCampaignGenerator
                vendor={activeVendor}
                customers={crmCustomers}
                availableCategories={vendorProductCategories}
                coupons={activeVendor.marketingConfig?.coupons || []}
                initialTargetSegment={preselectedCampaignSegment}
                campaignLogs={campaignLogs}
                onLogCampaign={(log) => setCampaignLogs((prev) => [log, ...prev])}
                onNotify={showToast}
              />
            </section>
          )}

          {/* TAB 9: SMART CUSTOMER SEGMENTATION CRM (/mbite/dashboard/customers & /app/dashboard/customers) */}
          {dashboardTab === 'customers' && (
            <MbiteCustomersCrmTab
              customers={crmCustomers}
              baseCurrency={activeVendor.currency || 'NGN'}
              onTargetSegmentInMarketing={(seg) => {
                setPreselectedCampaignSegment(seg);
                onNavigate('/mbite/dashboard/marketing');
              }}
            />
          )}

          {/* TAB 10: MBITE ESCROW PROTECTION SETTINGS (/mbite/dashboard/settings/escrow & /app/dashboard/settings/escrow) */}
          {dashboardTab === 'escrow' && (
            <MbiteEscrowSettingsTab
              vendor={activeVendor}
              analytics={vendorAnalytics}
              escrowOrders={vendorOrders}
              onToggleEscrowEnabled={handleToggleEscrowEnabled}
              onReleaseEscrowFunds={handleReleaseEscrowFunds}
              onOpenStorefront={() => onNavigate(`/mbite/${activeVendor.storeSlug}`)}
              onOpenOrdersHub={() => {
                setOrderRecoveryFilter('escrow_held');
                onNavigate('/mbite/dashboard/orders');
              }}
              onOpenOrderChat={handleOpenVendorOrderChat}
            />
          )}

          {/* TAB 11: STOREFRONT UI CUSTOMIZATION & BRANDING HUB (/mbite/dashboard/settings/branding & /app/dashboard/settings/branding) */}
          {dashboardTab === 'branding' && (
            <MbiteBrandingSettingsTab
              vendor={activeVendor}
              products={vendorProducts}
              onSaveBranding={(updates) => {
                setVendors((prev) =>
                  updateVendorBrandingConfig(prev, activeVendor.storeSlug, updates)
                );
                if (updates.announcementTicker !== undefined) {
                  setMktBannerText(updates.announcementTicker);
                }
                if (updates.announcementEnabled !== undefined) {
                  setMktBannerEnabled(updates.announcementEnabled);
                }
              }}
              onOpenStorefront={() => onNavigate(`/store/${activeVendor.storeSlug}`)}
              onNotify={showToast}
            />
          )}

          {/* TAB 12: SOCIAL COMMERCE SYNC & DM LINK GENERATOR (/mbite/dashboard/social & /app/dashboard/social) */}
          {dashboardTab === 'social' && (
            <MbiteSocialSyncTab
              vendor={activeVendor}
              products={vendorProducts}
              onTestAutocartUrl={(localPreviewPath) => onNavigate(localPreviewPath)}
              onNotify={showToast}
            />
          )}
        </main>

        {/* Vendor Order-Locked Chat Drawer */}
        <MbiteVendorOrderChatDrawer
          order={activeVendorChatOrder}
          vendor={activeVendor}
          onClose={() => setActiveVendorChatOrderId(null)}
          onSendVendorReply={handleSendVendorOrderChatReply}
          onLogDispatchTelemetry={handleLogVendorDispatch}
          onOpenBuyerPortal={(orderRef) => {
            setActiveVendorChatOrderId(null);
            onNavigate(`/order/${orderRef}`);
          }}
        />

        {/* Cart Recovery WhatsApp Reminder Modal */}
        {recoveryPreviewModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Send WhatsApp Cart Recovery Reminder"
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-lg w-full overflow-hidden">
              <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-emerald-400" />
                  <div>
                    <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold block">
                      WHATSAPP CART RECOVERY
                    </span>
                    <h3 className="text-sm font-extrabold">
                      Follow Up on Order #{recoveryPreviewModal.order.orderRef}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRecoveryPreviewModal(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="text-slate-600">
                  Prefilled recovery message for{' '}
                  <strong className="text-slate-900">
                    {recoveryPreviewModal.order.buyerName}
                  </strong>{' '}
                  ({recoveryPreviewModal.order.buyerPhone}):
                </div>
                <pre className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11px] text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {recoveryPreviewModal.messageText}
                </pre>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(recoveryPreviewModal.messageText)
                        .catch(() => {});
                      showToast('✓ Recovery message copied to clipboard!');
                    }}
                    className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Message</span>
                  </button>
                  <a
                    href={recoveryPreviewModal.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open WhatsApp (wa.me)</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FLOATING QUICK-HELP BUTTON & COMPACT DRAWER (fixed bottom-6 right-6 z-40) */}
        {quickHelpOpen && (
          <div
            role="dialog"
            aria-label="Mbite Quick-Help Support Chat"
            className="fixed bottom-20 right-6 z-40 w-[340px] max-w-[calc(100vw-3rem)] bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-[#0F172A] text-white px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center">
                  <Headphones className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">Mbite Quick-Help</div>
                  <div className="font-mono text-[10px] text-emerald-300">
                    Connected to Super Admin Inbox
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Quick-Help"
                onClick={() => setQuickHelpOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 bg-[#F8FAFC] max-h-60 overflow-y-auto space-y-2.5 text-xs">
              {activeMerchantTicket ? (
                <>
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-500">
                    <span>Active Thread: #{activeMerchantTicket.ticketRef}</span>
                    <span className="font-bold text-slate-700">{activeMerchantTicket.status}</span>
                  </div>
                  {activeMerchantTicket.messages.slice(-3).map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl px-3 py-2 border ${
                        m.senderRole === 'merchant'
                          ? 'bg-[#0F172A] text-white border-slate-800 ml-6'
                          : 'bg-white text-slate-800 border-[#E2E8F0] mr-6'
                      }`}
                    >
                      <div className="font-mono text-[9px] opacity-75 mb-0.5">{m.senderName}</div>
                      <div>{m.body}</div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="text-slate-600 bg-white border border-[#E2E8F0] rounded-xl p-3">
                  Need help with your store link, bank details, or catalog? Send a quick message below!
                </div>
              )}
            </div>

            <form onSubmit={handleQuickHelpSubmit} className="p-3 bg-white border-t border-[#E2E8F0] space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ask Mbite support anything..."
                  value={quickHelpMessage}
                  onChange={(e) => setQuickHelpMessage(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
                />
                <button
                  type="submit"
                  disabled={!quickHelpMessage.trim()}
                  aria-label="Send Quick-Help Message"
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuickHelpOpen(false);
                  onNavigate('/mbite/dashboard/support');
                }}
                className="w-full py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                Open Full Support &amp; Help Inbox →
              </button>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={() => setQuickHelpOpen((prev) => !prev)}
          aria-label="Quick Help Support Chat"
          className="fixed bottom-6 right-6 z-40 px-4 py-3 rounded-full bg-[#0F172A] hover:bg-slate-800 text-white border border-slate-700 shadow-xl inline-flex items-center gap-2 text-xs font-extrabold cursor-pointer transition"
        >
          <MessageCircle className="w-4 h-4 text-emerald-400" />
          <span>Quick Help</span>
          {vendorSupportCounts.activeCount > 0 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-black">
              {vendorSupportCounts.activeCount}
            </span>
          )}
        </button>

        {/* Merchant Upgrade Screen Modal (Synced Live with Super Admin Plan Publisher) */}
        {showUpgradeModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Upgrade Mbite Storefront Plan"
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-4xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-indigo-700">
                    MBITE MERCHANT UPGRADE PLANS
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Switch or Upgrade Your Storefront Subscription
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {pricingPlans.map((plan) => {
                  const isCurrent = activePlanTier === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-xl border p-4 space-y-3 flex flex-col justify-between ${
                        isCurrent
                          ? 'border-emerald-500 bg-emerald-50/30'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold uppercase text-slate-700">
                            {plan.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-[10px] font-bold">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div className="font-mono">
                          <span className="text-xl font-black text-slate-900">
                            {formatCurrency(plan.monthlyPriceNgn, 'NGN')}
                          </span>
                          <span className="text-xs text-slate-500">
                            /mo (${plan.monthlyPriceUsd}/mo)
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-[#E2E8F0]">
                          <div>• Max Products: {plan.maxProductsLimit.toLocaleString()} SKUs</div>
                          <div>
                            • Custom Domain: {plan.featureFlags.customDomainSupport ? 'Yes' : 'No'}
                          </div>
                          <div>
                            • Analytics: {plan.featureFlags.analyticsAccess ? 'Included' : 'Basic'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setVendors((prev) =>
                            prev.map((v) =>
                              v.id === activeVendor.id ? { ...v, planTier: plan.id } : v
                            )
                          );
                          setShowUpgradeModal(false);
                          showToast(`✓ Store switched to ${plan.name} (${plan.id} Tier)!`);
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer transition"
                      >
                        {isCurrent ? 'Active Plan' : `Select ${plan.id} Plan`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 5: PUBLIC STOREFRONT & 1-CLICK WHATSAPP CHECKOUT (/mbite/[store-slug])
  // ============================================================================
  if (publicStoreVendor.status === 'Suspended') {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <Ban className="w-6 h-6" />
          </div>
          <span className="px-2.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[10px] font-bold uppercase inline-block">
            Storefront Temporarily Suspended
          </span>
          <h1 className="text-xl font-extrabold text-slate-900">
            {publicStoreVendor.storeName} is Currently Unavailable
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Public access to <span className="font-mono font-bold">mbite.store/{publicStoreVendor.storeSlug}</span> has been temporarily paused by Mbite Trust &amp; Safety administration.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
            >
              Return to Mbite Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/admin/mbite/stores')}
              className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 text-xs font-mono font-bold cursor-pointer"
            >
              Super Admin Control Tower
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeBrandTheme = getMbiteBrandThemePalette(
    publicStoreVendor.brandingConfig?.primaryAccentColor
  );
  const announcementTickerText =
    publicStoreVendor.brandingConfig?.announcementTicker?.trim() ||
    publicStoreVendor.marketingConfig?.bannerText?.trim() ||
    '';
  const announcementTickerEnabled =
    publicStoreVendor.brandingConfig?.announcementEnabled !== undefined
      ? publicStoreVendor.brandingConfig.announcementEnabled
      : Boolean(publicStoreVendor.marketingConfig?.bannerEnabled);
  const showAnnouncementBanner =
    !bannerDismissed && announcementTickerEnabled && Boolean(announcementTickerText);
  const customHeaderBannerUrl = publicStoreVendor.brandingConfig?.headerBannerUrl?.trim() || '';

  const acceptedFiatList = publicStoreVendor.acceptedCurrencies || ['NGN'];
  const cryptoEnabled = publicCheckoutBreakdown.escrowProtected
    ? Boolean(platformEscrowAccounts.crypto.enabled)
    : Boolean(publicStoreVendor.cryptoSettings?.enabled);
  const activeWalletAddress = publicCheckoutBreakdown.escrowProtected
    ? selectedCryptoNetwork === 'ERC20'
      ? platformEscrowAccounts.crypto.erc20Address
      : platformEscrowAccounts.crypto.trc20Address
    : selectedCryptoNetwork === 'ERC20'
    ? publicStoreVendor.cryptoSettings?.erc20Address || ''
    : publicStoreVendor.cryptoSettings?.trc20Address || '';
  const usdtTotalEquivalent = convertMbiteAmount({
    amountInBase: publicCheckoutBreakdown.finalTotal,
    fromCurrency: selectedStoreCurrency,
    toCurrency: 'USD',
  });

  return (
    <div
      data-testid="public-storefront-root"
      data-brand-accent={activeBrandTheme.id}
      data-catalog-layout={storeCatalogLayout}
      className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col"
    >
      {/* Top Ticker Announcement Banner (Slim <= 40px Flash Sale Bar) */}
      {showAnnouncementBanner && (
        <div
          role="region"
          aria-label="Storefront Flash Sale Announcement"
          data-testid="storefront-announcement-ticker"
          className={`${activeBrandTheme.tickerBarClass} border-b px-4 py-2 text-xs font-bold flex items-center justify-center relative`}
        >
          <div className="flex items-center gap-2 truncate pr-6">
            {!announcementTickerText.startsWith('⚡') && (
              <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span className="truncate">{announcementTickerText}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setBannerDismissed(true)}
            className="absolute right-3 opacity-80 hover:opacity-100 p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Public Storefront Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl ${activeBrandTheme.iconBgClass} flex items-center justify-center font-black text-white shrink-0`}
            >
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {publicStoreVendor.storeName}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" /> KYC VERIFIED VENDOR
                </span>
                {publicStoreVendor.escrowEnabled && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 font-mono text-[10px] font-bold">
                    <Lock className="w-3 h-3" /> Mbite Verified Secure
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] text-emerald-400 truncate">
                mbite.store/{publicStoreVendor.storeSlug} • WhatsApp: {publicStoreVendor.whatsappPhone}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto max-w-full">
            {acceptedFiatList.length > 1 && (
              <div className="inline-flex items-center gap-1.5 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-400" />
                <label htmlFor="mbite-currency-select" className="sr-only">
                  Display Currency
                </label>
                <select
                  id="mbite-currency-select"
                  aria-label="Storefront Currency Switcher"
                  value={selectedStoreCurrency}
                  onChange={(e) => setSelectedStoreCurrency(e.target.value)}
                  className="bg-transparent text-white font-mono text-xs font-bold focus:outline-none cursor-pointer"
                >
                  {acceptedFiatList.map((code) => (
                    <option key={code} value={code} className="bg-slate-900 text-white">
                      {code}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Vendor Dashboard
            </button>
            <button
              type="button"
              onClick={() => setTrackOrderModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <PackageSearch className="w-3.5 h-3.5" />
              <span>Track Order</span>
            </button>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className={`px-3.5 py-2 rounded-xl ${activeBrandTheme.primaryButtonClass} text-white text-xs font-mono font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Cart ({buyerCartCount}) • {formatCurrency(buyerCartTotal, selectedStoreCurrency)}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Custom Storefront Header Banner Image (Directly below navigation bar when configured) */}
      {customHeaderBannerUrl && (
        <div
          data-testid="storefront-header-banner"
          className="w-full border-b border-[#E2E8F0] bg-slate-900 relative overflow-hidden"
        >
          <div className="max-w-7xl mx-auto relative h-40 sm:h-52 w-full overflow-hidden">
            <img
              src={customHeaderBannerUrl}
              alt={`${publicStoreVendor.storeName} Storefront Header Banner`}
              className="w-full h-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent flex items-end p-4 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3 w-full">
                <div className="space-y-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${activeBrandTheme.subtleSurfaceClass}`}
                  >
                    {activeBrandTheme.label} Theme • Official Brand Storefront
                  </span>
                  <h2 className="text-lg sm:text-2xl font-extrabold text-white">
                    {publicStoreVendor.storeName}
                  </h2>
                  <p className="text-xs text-slate-200 max-w-2xl line-clamp-1">
                    {publicStoreVendor.tagline}
                  </p>
                </div>
                <div className="font-mono text-[11px] text-slate-200 bg-slate-950/70 border border-slate-700 rounded-lg px-3 py-1.5">
                  mbite.store/{publicStoreVendor.storeSlug}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Searchable Product Catalog (Grid or List View) */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Verified Vendor Payment Banner */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-900">
                {publicStoreVendor.tagline}
              </div>
              <div className="text-[11px] text-slate-500">
                Select items below, pick your delivery zone &amp; preferred currency, and click <strong>Complete Order via WhatsApp</strong>.
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs shrink-0">
              <div className="font-bold text-emerald-950 flex items-center gap-1">
                <Landmark className="w-3.5 h-3.5 text-emerald-700" />
                <span>Verified Payment Account:</span>
              </div>
              <div className="font-mono text-[11px] font-extrabold text-emerald-900">
                {publicStoreVendor.bankDetails.bankName} • {publicStoreVendor.bankDetails.accountNumber}
              </div>
              <div className="font-mono text-[10px] text-emerald-800">
                {publicStoreVendor.bankDetails.accountName}
              </div>
            </div>
          </div>

          {/* Search, Category Filter & Catalog Layout Switcher */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={storeSearch}
                  onChange={(e) => setStoreSearch(e.target.value)}
                  placeholder="Search products by name, category, or SKU..."
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
                />
              </div>

              <div
                role="group"
                aria-label="Catalog View Mode"
                className="inline-flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1 shrink-0 self-start sm:self-auto"
              >
                <button
                  type="button"
                  onClick={() => setStoreCatalogLayout('grid')}
                  aria-pressed={storeCatalogLayout === 'grid'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    storeCatalogLayout === 'grid'
                      ? `${activeBrandTheme.activeTabClass} shadow-2xs`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Grid View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStoreCatalogLayout('list')}
                  aria-pressed={storeCatalogLayout === 'list'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                    storeCatalogLayout === 'list'
                      ? `${activeBrandTheme.activeTabClass} shadow-2xs`
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>List View</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {publicCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setStoreCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    storeCategory === cat
                      ? activeBrandTheme.activeTabClass
                      : 'bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Catalog: Modern Image-Forward Grid vs. Compact List View */}
          {storeCatalogLayout === 'list' ? (
            <div
              data-testid="storefront-catalog-list"
              className="space-y-2.5"
            >
              {filteredPublicProducts.map((prod) => {
                const inCart = buyerCart.find((i) => i.product.id === prod.id);
                const available = prod.inStock && prod.stock > 0;
                const convertedUnitPrice = convertMbiteAmount({
                  amountInBase: prod.price,
                  fromCurrency: publicStoreVendor.currency || 'NGN',
                  toCurrency: selectedStoreCurrency,
                });
                const isHighlightedItem =
                  Boolean(highlightedSku) &&
                  prod.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();
                return (
                  <div
                    key={prod.id}
                    data-highlighted-sku={isHighlightedItem ? prod.sku : undefined}
                    className={`bg-white rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-2xs ${
                      isHighlightedItem
                        ? 'border-emerald-600 ring-2 ring-emerald-500/25'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-16 h-16 rounded-lg bg-slate-100 border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center">
                        {prod.imageUrl ? (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Package className="w-6 h-6 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase text-slate-500">
                            {prod.category} • {prod.sku}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                              available
                                ? activeBrandTheme.subtleSurfaceClass
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {available ? `${prod.stock} in stock` : 'Out of Stock'}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 truncate">
                          {prod.name}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-1">{prod.description}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E2E8F0] shrink-0">
                      <span className="font-mono text-base font-black text-slate-900 tabular-nums">
                        {formatCurrency(convertedUnitPrice, selectedStoreCurrency)}
                      </span>

                      {inCart ? (
                        <div className="inline-flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateBuyerCartQty(prod.id, -1)}
                            className="p-1 text-slate-700 hover:text-slate-950 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-bold">{inCart.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateBuyerCartQty(prod.id, 1)}
                            className="p-1 text-slate-700 hover:text-slate-950 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!available}
                          onClick={() => addToBuyerCart(prod)}
                          className={`px-3.5 py-2 rounded-lg ${activeBrandTheme.primaryButtonClass} disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition`}
                        >
                          {available ? 'Add to Bag' : 'Sold Out'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              data-testid="storefront-catalog-grid"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
            >
              {filteredPublicProducts.map((prod) => {
                const inCart = buyerCart.find((i) => i.product.id === prod.id);
                const available = prod.inStock && prod.stock > 0;
                const convertedUnitPrice = convertMbiteAmount({
                  amountInBase: prod.price,
                  fromCurrency: publicStoreVendor.currency || 'NGN',
                  toCurrency: selectedStoreCurrency,
                });
                const isHighlightedItem =
                  Boolean(highlightedSku) &&
                  prod.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();
                return (
                  <div
                    key={prod.id}
                    data-highlighted-sku={isHighlightedItem ? prod.sku : undefined}
                    className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between shadow-2xs ${
                      isHighlightedItem
                        ? 'border-emerald-600 ring-2 ring-emerald-500/25'
                        : 'border-[#E2E8F0]'
                    }`}
                  >
                    <div>
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                        {prod.imageUrl ? (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="h-48 w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="h-48 w-full flex flex-col items-center justify-center text-slate-400">
                            <Package className="w-8 h-8 mb-1" />
                            <span className="font-mono text-[10px]">{prod.category}</span>
                          </div>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            available
                              ? 'bg-emerald-950/90 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-900/90 text-rose-300 border border-rose-500/40'
                          }`}
                        >
                          {available ? `${prod.stock} in stock` : 'Out of Stock'}
                        </span>
                      </div>

                      <div className="p-4 space-y-1.5">
                        <div className="text-[10px] font-mono uppercase text-slate-500">
                          {prod.category} • {prod.sku}
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 line-clamp-1">
                          {prod.name}
                        </h3>
                        <p className="text-xs text-slate-500 line-clamp-2">{prod.description}</p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <span className="font-mono text-base font-black text-slate-900 tabular-nums">
                        {formatCurrency(convertedUnitPrice, selectedStoreCurrency)}
                      </span>

                      {inCart ? (
                        <div className="inline-flex items-center gap-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateBuyerCartQty(prod.id, -1)}
                            className="p-1 text-slate-700 hover:text-slate-950 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-bold">{inCart.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateBuyerCartQty(prod.id, 1)}
                            className="p-1 text-slate-700 hover:text-slate-950 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!available}
                          onClick={() => addToBuyerCart(prod)}
                          className={`px-3.5 py-2 rounded-lg ${activeBrandTheme.primaryButtonClass} disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition`}
                        >
                          {available ? 'Add to Bag' : 'Sold Out'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 4 Columns: Persistent Cart & 1-Click WhatsApp Checkout Drawer */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 sticky top-20">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className={`w-4 h-4 ${activeBrandTheme.accentTextClass}`} />
              <h2 className="text-sm font-extrabold text-slate-900">
                Your Order Bag ({buyerCartCount})
              </h2>
            </div>
            <span className={`font-mono text-xs font-bold ${activeBrandTheme.accentTextClass} tabular-nums`}>
              {formatCurrency(buyerCartTotal, selectedStoreCurrency)}
            </span>
          </div>

          {buyerCart.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Your bag is empty. Tap <strong>Add to Bag</strong> on any item to start your WhatsApp order.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {buyerCart.map((item) => {
                const unitDisplay = convertMbiteAmount({
                  amountInBase: item.product.price,
                  fromCurrency: publicStoreVendor.currency || 'NGN',
                  toCurrency: selectedStoreCurrency,
                });
                const isHighlightedCartItem =
                  Boolean(highlightedSku) &&
                  item.product.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();
                return (
                  <div
                    key={item.product.id}
                    data-testid={isHighlightedCartItem ? 'highlighted-autocart-item' : undefined}
                    className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${
                      isHighlightedCartItem
                        ? 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500/30'
                        : 'bg-[#F8FAFC] border-[#E2E8F0]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.product.imageUrl && (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-9 h-9 rounded-md object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatCurrency(unitDisplay, selectedStoreCurrency)} × {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateBuyerCartQty(item.product.id, -1)}
                        className="p-1 rounded border border-[#E2E8F0] bg-white cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-xs font-bold px-1">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateBuyerCartQty(item.product.id, 1)}
                        className="p-1 rounded border border-[#E2E8F0] bg-white cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Promo / Discount Coupon Input Box */}
          <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0] text-xs">
            <label htmlFor="mbite-promo-input" className="block font-bold text-slate-700">
              Promo / Discount Code
            </label>
            <div className="flex gap-2">
              <input
                id="mbite-promo-input"
                type="text"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. SAVE10)"
                className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold uppercase text-slate-900"
              />
              <button
                type="button"
                onClick={handleApplyPromoCode}
                className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-bold cursor-pointer whitespace-nowrap"
              >
                Apply
              </button>
            </div>
            {appliedPromoCode && (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[11px] font-bold">
                <span>Promo Active: {appliedPromoCode}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromoCode('');
                    setPromoCodeInput('');
                    setPromoFeedback(null);
                  }}
                  className="text-rose-600 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}
            {promoFeedback && !appliedPromoCode && (
              <div
                className={`text-[11px] font-bold ${
                  promoFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {promoFeedback.text}
              </div>
            )}
          </div>

          {/* Smart Delivery Zone Selector & Fee Breakdown */}
          <div className="space-y-2 pt-2 border-t border-[#E2E8F0] text-xs">
            <label htmlFor="mbite-delivery-zone" className="block font-bold text-slate-700">
              Delivery Zone
            </label>
            <select
              id="mbite-delivery-zone"
              aria-label="Select Delivery Zone"
              value={selectedDeliveryZone?.id || 'pickup'}
              onChange={(e) => setSelectedDeliveryZoneId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-semibold text-slate-900"
            >
              {activePublicZones.map((zone) => {
                const convertedRate = convertMbiteAmount({
                  amountInBase: zone.flatRate,
                  fromCurrency: publicStoreVendor.currency || 'NGN',
                  toCurrency: selectedStoreCurrency,
                });
                return (
                  <option key={zone.id} value={zone.id}>
                    {zone.name} — {formatCurrency(convertedRate, selectedStoreCurrency)}
                  </option>
                );
              })}
              <option value="pickup">Store Pickup — Free</option>
            </select>

              {publicStoreVendor.escrowEnabled && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200 bg-indigo-50/60 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={escrowSelected}
                    onChange={(e) => setEscrowSelected(e.target.checked)}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <div className="space-y-0.5">
                    <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Protect this order with Mbite Escrow (+1% vault fee)</span>
                    </div>
                    <div className="text-[11px] text-indigo-800">
                      Funds stay locked in Mbite Escrow Vault until you confirm delivery.
                    </div>
                  </div>
                </label>
              )}

              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Items Subtotal</span>
                  <span className="font-mono font-bold tabular-nums">
                    {formatCurrency(publicCheckoutBreakdown.subtotal, selectedStoreCurrency)}
                  </span>
                </div>
                {publicCheckoutBreakdown.discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-bold">
                    <span>Discount ({publicCheckoutBreakdown.appliedCoupon?.code})</span>
                    <span className="font-mono tabular-nums">
                      -{formatCurrency(publicCheckoutBreakdown.discountAmount, selectedStoreCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-600">
                  <span>Delivery ({selectedDeliveryZone?.name || 'Pickup'})</span>
                  <span className="font-mono font-bold tabular-nums">
                    {publicCheckoutBreakdown.shippingDiscount > 0
                      ? 'FREE'
                      : formatCurrency(publicCheckoutBreakdown.netDeliveryFee, selectedStoreCurrency)}
                  </span>
                </div>
                {publicCheckoutBreakdown.escrowProtected && (
                  <div className="flex items-center justify-between text-indigo-800 font-bold">
                    <span>Mbite Escrow Fee (1%)</span>
                    <span className="font-mono tabular-nums">
                      +{formatCurrency(publicCheckoutBreakdown.escrowFee, selectedStoreCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-slate-900 font-extrabold text-sm">
                  <span>
                    {publicCheckoutBreakdown.escrowProtected
                      ? 'Total Payable to Mbite Escrow'
                      : 'Total Payable'}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(publicCheckoutBreakdown.finalTotal, selectedStoreCurrency)}
                  </span>
                </div>
              </div>
            </div>

          {/* Multi-Rail Payment Method Switcher */}
          <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0] text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-700">Payment Method</span>
              {publicCheckoutBreakdown.escrowProtected && (
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800">
                  CENTRAL ESCROW VAULT
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  'Direct Bank Transfer',
                  'Mobile Money',
                  ...(cryptoEnabled ? (['USDT/USDC Crypto Payment'] as const) : []),
                ] as StandaloneMbitePaymentMethod[]
              ).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSelectedPaymentMethod(method)}
                  className={`w-full text-left px-3 py-2 rounded-lg border font-bold flex items-center justify-between cursor-pointer transition ${
                    selectedPaymentMethod === method
                      ? 'border-emerald-600 bg-emerald-50/70 text-emerald-950'
                      : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {method === 'Direct Bank Transfer' && <Landmark className="w-3.5 h-3.5" />}
                    {method === 'Mobile Money' && <Smartphone className="w-3.5 h-3.5" />}
                    {method === 'USDT/USDC Crypto Payment' && <Wallet className="w-3.5 h-3.5" />}
                    <span>{method}</span>
                  </span>
                  {selectedPaymentMethod === method && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                </button>
              ))}
            </div>

            {/* Dynamic Payment Instructions (Routes to Mbite Official Central Escrow Accounts when Escrow Checked) */}
            {selectedPaymentMethod === 'Direct Bank Transfer' &&
              (publicCheckoutBreakdown.escrowProtected ? (
                <div
                  aria-label="Mbite Official Central Escrow Bank Account"
                  className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs space-y-2"
                >
                  <div className="font-bold text-indigo-950 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Mbite Official Central Escrow Account:</span>
                    </span>
                    <span className="font-mono text-[10px] text-indigo-700 uppercase font-bold">
                      PROTECTED VAULT
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {platformEscrowAccounts.bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-2 rounded-lg bg-white border border-indigo-200/80 space-y-0.5"
                      >
                        <div className="font-mono font-extrabold text-indigo-950">
                          {acc.bankName} • {acc.accountNumber}
                        </div>
                        <div className="font-mono text-[10px] text-indigo-800">
                          {acc.accountName}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="text-[11px] text-indigo-900">
                    Do not pay the vendor directly. Transfer exact{' '}
                    <strong className="font-mono">
                      {formatCurrency(publicCheckoutBreakdown.finalTotal, selectedStoreCurrency)}
                    </strong>{' '}
                    to Mbite&apos;s central escrow account above.
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
                  <div className="font-bold text-emerald-950 flex items-center justify-between">
                    <span>Vendor Bank Account:</span>
                    <span className="font-mono text-[10px] text-emerald-700">VERIFIED</span>
                  </div>
                  <div className="font-mono font-extrabold text-emerald-900">
                    {publicStoreVendor.bankDetails.bankName} •{' '}
                    {publicStoreVendor.bankDetails.accountNumber}
                  </div>
                  <div className="font-mono text-[10px] text-emerald-800">
                    {publicStoreVendor.bankDetails.accountName}
                  </div>
                </div>
              ))}

            {selectedPaymentMethod === 'Mobile Money' &&
              (publicCheckoutBreakdown.escrowProtected ? (
                <div
                  aria-label="Mbite Official Central Escrow Mobile Money"
                  className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs space-y-1"
                >
                  <div className="font-bold text-indigo-950 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-indigo-700" />
                      <span>Mbite Central Escrow Mobile Money:</span>
                    </span>
                    <span className="font-mono text-[10px] text-indigo-700">ESCROW MOMO</span>
                  </div>
                  <div className="font-mono font-extrabold text-indigo-950">
                    {platformEscrowAccounts.mobileMoney.provider} •{' '}
                    {platformEscrowAccounts.mobileMoney.number}
                  </div>
                  <div className="font-mono text-[10px] text-indigo-800">
                    {platformEscrowAccounts.mobileMoney.accountName}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1">
                  <div className="font-bold text-blue-950 flex items-center justify-between">
                    <span>Mobile Money Account:</span>
                    <span className="font-mono text-[10px] text-blue-700">MOMO / M-PESA</span>
                  </div>
                  <div className="font-mono font-extrabold text-blue-900">
                    {publicStoreVendor.mobileMoneyDetails?.provider} •{' '}
                    {publicStoreVendor.mobileMoneyDetails?.number}
                  </div>
                  <div className="font-mono text-[10px] text-blue-800">
                    {publicStoreVendor.mobileMoneyDetails?.accountName}
                  </div>
                </div>
              ))}

            {selectedPaymentMethod === 'USDT/USDC Crypto Payment' && cryptoEnabled && (
              <div className="p-3 rounded-xl bg-slate-900 text-white border border-slate-700 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300">
                    {publicCheckoutBreakdown.escrowProtected
                      ? 'Mbite Central Escrow Wallet (USDT / USDC)'
                      : 'USDT / USDC Stablecoin'}
                  </span>
                  <div className="inline-flex rounded border border-slate-700 bg-slate-800 p-0.5">
                    {(['TRC20', 'ERC20'] as const).map((net) => (
                      <button
                        key={net}
                        type="button"
                        onClick={() => setSelectedCryptoNetwork(net)}
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer ${
                          selectedCryptoNetwork === net
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-300'
                        }`}
                      >
                        {net}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="font-mono text-xs text-slate-200">
                  Exact Amount:{' '}
                  <strong className="text-emerald-400">
                    {usdtTotalEquivalent.toFixed(2)} USDT / USDC
                  </strong>
                </div>

                <div className="p-2 rounded bg-slate-950 border border-slate-800 font-mono text-[11px] break-all text-slate-200">
                  {activeWalletAddress || 'No wallet address configured'}
                </div>

                <button
                  type="button"
                  onClick={handleCopyCryptoAddressAndVerify}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  {cryptoCopiedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Address Copied! Include TX Hash Below</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Address &amp; Verify Transfer</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <form onSubmit={handleBuyerCompleteOrderViaWhatsApp} className="space-y-3 text-xs pt-2 border-t border-[#E2E8F0]">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Your Full Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Chioma Nwosu"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Your WhatsApp / Phone Number *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 0803 123 4567"
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Delivery Address *</label>
              <input
                type="text"
                required
                placeholder="Street address, area & city"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
              />
            </div>

            {/* Payment Proof & Verification Upload when Escrow Protected */}
            {publicCheckoutBreakdown.escrowProtected && (
              <div className="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5">
                <div className="font-bold text-indigo-950 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>Payment Proof &amp; Verification Upload</span>
                </div>
                <div>
                  <label
                    htmlFor="mbite-escrow-payment-ref"
                    className="block font-bold text-indigo-950 mb-1"
                  >
                    Payment Reference Number or TX Hash *
                  </label>
                  <input
                    id="mbite-escrow-payment-ref"
                    aria-label="Payment Reference Number or TX Hash"
                    type="text"
                    placeholder="e.g. MON-TRF-998811 or 0xTXHASH..."
                    value={escrowPaymentReference}
                    onChange={(e) => {
                      setEscrowPaymentReference(e.target.value);
                      if (escrowProofError) setEscrowProofError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mbite-escrow-proof-upload"
                    className="block font-bold text-indigo-950 mb-1"
                  >
                    Upload Transfer Screenshot / Proof
                  </label>
                  <label
                    htmlFor="mbite-escrow-proof-upload"
                    className="w-full px-3 py-2 rounded-lg border border-dashed border-indigo-300 bg-white hover:bg-indigo-50/40 flex items-center justify-between gap-2 cursor-pointer text-[11px] font-semibold text-indigo-900"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Upload className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span className="truncate">
                        {escrowProofFileName || 'Choose screenshot / receipt file...'}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 shrink-0">
                      Attach
                    </span>
                  </label>
                  <input
                    id="mbite-escrow-proof-upload"
                    aria-label="Upload Transfer Screenshot or Proof"
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        setEscrowProofFileName(file.name);
                        if (escrowProofError) setEscrowProofError(null);
                      }
                    }}
                  />
                </div>
                {escrowProofError && (
                  <div
                    role="alert"
                    className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                  >
                    {escrowProofError}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={buyerCart.length === 0}
              className={`w-full py-3 px-4 rounded-xl disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-sm ${
                publicCheckoutBreakdown.escrowProtected
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : activeBrandTheme.primaryButtonClass
              }`}
            >
              {publicCheckoutBreakdown.escrowProtected ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>I Have Paid Into Mbite Escrow</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Complete Order via WhatsApp</span>
                </>
              )}
            </button>
          </form>
        </div>
      </main>

      {/* WhatsApp Order Dispatch Modal */}
      {whatsappDispatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <span className="font-mono text-[10px] uppercase text-emerald-400 font-bold block">
                    MBITE 1-CLICK WHATSAPP CHECKOUT
                  </span>
                  <h3 className="text-sm font-extrabold">
                    Order #{whatsappDispatchModal.orderRef} Ready for WhatsApp
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappDispatchModal(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <pre className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11px] text-slate-800 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                {whatsappDispatchModal.messageText}
              </pre>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setWhatsappDispatchModal(null)}
                  className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-slate-700 font-bold cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={whatsappDispatchModal.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Send Order in WhatsApp (wa.me)</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Streamlined Express Social DM Checkout Modal (Triggered by ?sku=...&autocart=true or Cart Button) */}
      {socialQuickCheckoutModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Express Social DM Checkout"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto">
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between sticky top-0 z-10">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase text-emerald-400 font-bold">
                  EXPRESS SOCIAL CHECKOUT · {publicStoreVendor.storeName}
                </div>
                <h2 className="text-sm sm:text-base font-extrabold truncate">
                  {highlightedSku
                    ? `Preloaded SKU ${highlightedSku} — Fast DM Checkout`
                    : 'Your Order Bag Checkout'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Browse Full Catalog"
                onClick={() => {
                  setSocialQuickCheckoutModalOpen(false);
                  setCartDrawerOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer shrink-0"
              >
                Browse Catalog
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {/* Preloaded Highlighted Cart Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Selected Item{buyerCart.length === 1 ? '' : 's'} ({buyerCartCount})
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(buyerCartTotal, selectedStoreCurrency)}
                  </span>
                </div>

                {buyerCart.map((item) => {
                  const unitDisplay = convertMbiteAmount({
                    amountInBase: item.product.price,
                    fromCurrency: publicStoreVendor.currency || 'NGN',
                    toCurrency: selectedStoreCurrency,
                  });
                  const isHighlighted =
                    Boolean(highlightedSku) &&
                    item.product.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();
                  return (
                    <div
                      key={item.product.id}
                      data-testid={isHighlighted ? 'modal-highlighted-autocart-sku' : undefined}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                        isHighlighted
                          ? 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-[#F8FAFC] border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#E2E8F0]"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-[#E2E8F0] flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-mono text-[10px] font-bold text-emerald-700">
                            {item.product.sku} · {item.product.category}
                          </div>
                          <div className="font-extrabold text-slate-900 truncate">
                            {item.product.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                            {formatCurrency(unitDisplay, selectedStoreCurrency)} × {item.quantity}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.product.name}`}
                          onClick={() => updateBuyerCartQty(item.product.id, -1)}
                          className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-xs font-bold px-1.5">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.product.name}`}
                          onClick={() => updateBuyerCartQty(item.product.id, 1)}
                          className="p-1.5 rounded-lg border border-[#E2E8F0] bg-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Delivery Zone & Escrow Opt-In */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0]">
                <div>
                  <label
                    htmlFor="modal-delivery-zone"
                    className="block font-bold text-slate-700 mb-1"
                  >
                    Delivery Zone
                  </label>
                  <select
                    id="modal-delivery-zone"
                    value={selectedDeliveryZone?.id || 'pickup'}
                    onChange={(e) => setSelectedDeliveryZoneId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-900"
                  >
                    {activePublicZones.map((zone) => {
                      const convertedRate = convertMbiteAmount({
                        amountInBase: zone.flatRate,
                        fromCurrency: publicStoreVendor.currency || 'NGN',
                        toCurrency: selectedStoreCurrency,
                      });
                      return (
                        <option key={zone.id} value={zone.id}>
                          {zone.name} — {formatCurrency(convertedRate, selectedStoreCurrency)}
                        </option>
                      );
                    })}
                    <option value="pickup">Store Pickup — Free</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="modal-payment-method"
                    className="block font-bold text-slate-700 mb-1"
                  >
                    Payment Method
                  </label>
                  <select
                    id="modal-payment-method"
                    value={selectedPaymentMethod}
                    onChange={(e) =>
                      setSelectedPaymentMethod(e.target.value as StandaloneMbitePaymentMethod)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-slate-900"
                  >
                    <option value="Direct Bank Transfer">Direct Bank Transfer</option>
                    <option value="Mobile Money">Mobile Money</option>
                    {cryptoEnabled && (
                      <option value="USDT/USDC Crypto Payment">USDT/USDC Crypto Payment</option>
                    )}
                  </select>
                </div>
              </div>

              {publicStoreVendor.escrowEnabled && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-indigo-200 bg-indigo-50/60 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={escrowSelected}
                    onChange={(e) => setEscrowSelected(e.target.checked)}
                    className="mt-0.5 accent-indigo-600"
                  />
                  <div className="space-y-0.5">
                    <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Protect this order with Mbite Escrow (+1% vault fee)</span>
                    </div>
                    <div className="text-[11px] text-indigo-800">
                      Funds stay locked in Mbite Central Escrow Vault until you confirm delivery.
                    </div>
                  </div>
                </label>
              )}

              {/* Totals Summary */}
              <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1 font-mono">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(publicCheckoutBreakdown.subtotal, selectedStoreCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Delivery</span>
                  <span>
                    {publicCheckoutBreakdown.shippingDiscount > 0
                      ? 'FREE'
                      : formatCurrency(publicCheckoutBreakdown.netDeliveryFee, selectedStoreCurrency)}
                  </span>
                </div>
                {publicCheckoutBreakdown.escrowProtected && (
                  <div className="flex items-center justify-between text-indigo-800 font-bold">
                    <span>Mbite Escrow Fee (1%)</span>
                    <span>
                      +{formatCurrency(publicCheckoutBreakdown.escrowFee, selectedStoreCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-slate-900 font-black text-sm">
                  <span>Total Payable</span>
                  <span>
                    {formatCurrency(publicCheckoutBreakdown.finalTotal, selectedStoreCurrency)}
                  </span>
                </div>
              </div>

              {/* Dynamic Account Destination Preview */}
              {selectedPaymentMethod === 'Direct Bank Transfer' && (
                <div
                  className={`p-3 rounded-xl border space-y-1 ${
                    publicCheckoutBreakdown.escrowProtected
                      ? 'bg-indigo-50/80 border-indigo-200 text-indigo-950'
                      : 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  }`}
                >
                  <div className="font-bold">
                    {publicCheckoutBreakdown.escrowProtected
                      ? 'Mbite Official Central Escrow Account:'
                      : 'Verified Vendor Bank Account:'}
                  </div>
                  <div className="font-mono font-extrabold">
                    {publicCheckoutBreakdown.escrowProtected
                      ? `${platformEscrowAccounts.bankAccounts[0]?.bankName} • ${platformEscrowAccounts.bankAccounts[0]?.accountNumber}`
                      : `${publicStoreVendor.bankDetails.bankName} • ${publicStoreVendor.bankDetails.accountNumber}`}
                  </div>
                </div>
              )}

              {/* Streamlined Checkout Form */}
              <form onSubmit={handleBuyerCompleteOrderViaWhatsApp} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="modal-buyer-name"
                      className="block font-bold text-slate-700 mb-1"
                    >
                      Your Full Name *
                    </label>
                    <input
                      id="modal-buyer-name"
                      type="text"
                      required
                      placeholder="e.g. Chioma Nwosu"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-buyer-phone"
                      className="block font-bold text-slate-700 mb-1"
                    >
                      WhatsApp / Phone Number *
                    </label>
                    <input
                      id="modal-buyer-phone"
                      type="text"
                      required
                      placeholder="e.g. 0803 123 4567"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-buyer-address"
                    className="block font-bold text-slate-700 mb-1"
                  >
                    Delivery Address *
                  </label>
                  <input
                    id="modal-buyer-address"
                    type="text"
                    required
                    placeholder="Street address, area & city"
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                  />
                </div>

                {publicCheckoutBreakdown.escrowProtected && (
                  <div>
                    <label
                      htmlFor="modal-escrow-ref"
                      className="block font-bold text-indigo-950 mb-1"
                    >
                      Payment Reference Number or TX Hash *
                    </label>
                    <input
                      id="modal-escrow-ref"
                      type="text"
                      placeholder="e.g. MON-TRF-998811"
                      value={escrowPaymentReference}
                      onChange={(e) => {
                        setEscrowPaymentReference(e.target.value);
                        if (escrowProofError) setEscrowProofError(null);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white font-mono text-slate-900"
                    />
                    {escrowProofError && (
                      <div
                        role="alert"
                        className="mt-1.5 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                      >
                        {escrowProofError}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    disabled={buyerCart.length === 0}
                    className={`flex-1 py-3 px-4 rounded-xl disabled:opacity-50 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-sm ${
                      publicCheckoutBreakdown.escrowProtected
                        ? 'bg-indigo-600 hover:bg-indigo-700'
                        : activeBrandTheme.primaryButtonClass
                    }`}
                  >
                    {publicCheckoutBreakdown.escrowProtected ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>I Have Paid Into Mbite Escrow</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Complete Order via WhatsApp</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSocialQuickCheckoutModalOpen(false);
                      setCartDrawerOpen(false);
                    }}
                    className="py-3 px-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Continue Shopping
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <MbiteTrackOrderModal
        isOpen={trackOrderModalOpen}
        orders={orders}
        onClose={() => setTrackOrderModalOpen(false)}
        onNavigateToOrder={(orderRef) => onNavigate(`/order/${orderRef}`)}
      />
    </div>
  );
};
