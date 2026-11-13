import React, { useState, useMemo, useEffect } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  StandaloneMbiteCartItem,
  StandaloneMbiteOrder,
  StandaloneMbitePricingPlan,
  StandaloneMbiteModerationItem,
  StandaloneMbiteBroadcast,
  INITIAL_STANDALONE_VENDORS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_ORDERS,
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_MBITE_MODERATION_QUEUE,
  INITIAL_MBITE_BROADCASTS,
  sanitizeMbiteStoreSlug,
  validateVendorStep1Credentials,
  validateVendorStep2Kyc,
  computeStandaloneVendorAnalytics,
  formatStandaloneMbiteWhatsAppCheckout,
} from '../../utils/standaloneMbiteLogic';
import { MbiteSuperAdminControlTower } from './MbiteSuperAdminControlTower';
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
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_STANDALONE_VENDORS;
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
  ]);

  const activeVendor = useMemo(() => {
    return (
      vendors.find((v) => v.storeSlug === activeVendorSlug) ||
      vendors[0] ||
      INITIAL_STANDALONE_VENDORS[0]
    );
  }, [vendors, activeVendorSlug]);

  // Route parsing
  const normalizedPath = currentPath.replace(/\/+$/, '') || '/mbite';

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
        activeVendor.storefrontClickThroughs || 1428
      ),
    [vendorOrders, activeVendor.storefrontClickThroughs]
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
  const [whatsappDispatchModal, setWhatsappDispatchModal] = useState<{
    messageText: string;
    whatsappUrl: string;
    totalAmount: number;
    itemCount: number;
    orderRef: string;
  } | null>(null);
  const [copiedStoreUrl, setCopiedStoreUrl] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const copyStoreUrl = (slug: string) => {
    navigator.clipboard?.writeText(`https://mbite.store/${slug}`);
    setCopiedStoreUrl(true);
    setTimeout(() => setCopiedStoreUrl(false), 2500);
  };

  // Determine which view to render based on currentPath
  const isAdminRoute =
    normalizedPath.startsWith('/app/admin/mbite') ||
    normalizedPath.startsWith('/admin/mbite') ||
    normalizedPath.startsWith('/mbite/admin');
  const isLandingRoute = normalizedPath === '/mbite';
  const isRegisterRoute = normalizedPath === '/mbite/register';
  const isLoginRoute = normalizedPath === '/mbite/login';
  const isDashboardRoute = normalizedPath.startsWith('/mbite/dashboard');

  const dashboardTab: 'analytics' | 'products' | 'payments' = useMemo(() => {
    if (normalizedPath === '/mbite/dashboard/products') return 'products';
    if (normalizedPath === '/mbite/dashboard/payments') return 'payments';
    return 'analytics';
  }, [normalizedPath]);

  // Public store slug resolution when path is /mbite/[store-slug]
  const publicStoreVendor = useMemo(() => {
    if (isAdminRoute || isLandingRoute || isRegisterRoute || isLoginRoute || isDashboardRoute) {
      return activeVendor;
    }
    const slugFromUrl = normalizedPath.replace(/^\/mbite\//, '').split('/')[0];
    return (
      vendors.find((v) => v.storeSlug.toLowerCase() === slugFromUrl.toLowerCase()) ||
      activeVendor
    );
  }, [
    isAdminRoute,
    isLandingRoute,
    isRegisterRoute,
    isLoginRoute,
    isDashboardRoute,
    normalizedPath,
    vendors,
    activeVendor,
  ]);

  const publicStoreProducts = useMemo(() => {
    const list = products.filter(
      (p) => p.vendorSlug === publicStoreVendor.storeSlug && !p.isUnpublishedByAdmin
    );
    return list.length > 0 ? list : products.filter((p) => !p.isUnpublishedByAdmin);
  }, [products, publicStoreVendor.storeSlug]);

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

  const buyerCartTotal = useMemo(
    () => buyerCart.reduce((sum, i) => sum + i.product.price * i.quantity, 0),
    [buyerCart]
  );

  const buyerCartCount = useMemo(
    () => buyerCart.reduce((sum, i) => sum + i.quantity, 0),
    [buyerCart]
  );

  const handleBuyerCompleteOrderViaWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (buyerCart.length === 0) return;

    const payload = formatStandaloneMbiteWhatsAppCheckout({
      vendor: publicStoreVendor,
      buyerName: buyerName.trim() || 'Instagram / WhatsApp Shopper',
      buyerPhone: buyerPhone.trim() || 'Not provided',
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
    });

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
      paymentStatus: 'pending_payment',
      createdAt: Date.now(),
    };

    setOrders((prev) => [newOrder, ...prev]);
    setVendors((prev) =>
      prev.map((v) =>
        v.storeSlug === publicStoreVendor.storeSlug
          ? { ...v, storefrontClickThroughs: (v.storefrontClickThroughs || 1428) + 1 }
          : v
      )
    );
    setWhatsappDispatchModal(payload);
  };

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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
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
              onClick={() => onNavigate('/mbite/dashboard/products')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                dashboardTab === 'payments'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>Payment Account Settings</span>
            </button>
          </div>
        </header>

        <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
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
                            {formatCurrency(ord.totalAmount, activeVendor.currency)}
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
                            {ord.paymentStatus === 'pending_payment' ? (
                              <button
                                type="button"
                                onClick={() => handleMarkOrderPaid(ord.id)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
                              >
                                Mark Payment Received
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-slate-400">
                                Verified
                              </span>
                            )}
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
        </main>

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

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Public Storefront Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center font-black text-white shrink-0">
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
              </div>
              <div className="font-mono text-[11px] text-emerald-400 truncate">
                mbite.store/{publicStoreVendor.storeSlug} • WhatsApp: {publicStoreVendor.whatsappPhone}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Vendor Dashboard
            </button>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>
                Cart ({buyerCartCount}) • {formatCurrency(buyerCartTotal, publicStoreVendor.currency)}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Searchable Product Grid */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Verified Vendor Payment Banner */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-900">
                {publicStoreVendor.tagline}
              </div>
              <div className="text-[11px] text-slate-500">
                Select items below and click <strong>Complete Order via WhatsApp</strong> to send your order directly to the vendor.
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

          {/* Search & Category Filter */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Search products by name, category, or SKU..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {publicCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setStoreCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                    storeCategory === cat
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredPublicProducts.map((prod) => {
              const inCart = buyerCart.find((i) => i.product.id === prod.id);
              const available = prod.inStock && prod.stock > 0;
              return (
                <div
                  key={prod.id}
                  className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden flex flex-col justify-between shadow-2xs"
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
                    <span className="font-mono text-base font-black text-slate-900">
                      {formatCurrency(prod.price, publicStoreVendor.currency)}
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
                        className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer transition"
                      >
                        {available ? 'Add to Bag' : 'Sold Out'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 Columns: Persistent Cart & 1-Click WhatsApp Checkout Drawer */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 sticky top-20">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Your Order Bag ({buyerCartCount})
              </h2>
            </div>
            <span className="font-mono text-xs font-bold text-emerald-700">
              {formatCurrency(buyerCartTotal, publicStoreVendor.currency)}
            </span>
          </div>

          {buyerCart.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Your bag is empty. Tap <strong>Add to Bag</strong> on any item to start your WhatsApp order.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {buyerCart.map((item) => (
                <div
                  key={item.product.id}
                  className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs"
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
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatCurrency(item.product.price, publicStoreVendor.currency)} ×{' '}
                        {item.quantity}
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
              ))}
            </div>
          )}

          {/* Vendor Saved Payment Account Summary */}
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1">
            <div className="font-bold text-emerald-950 flex items-center justify-between">
              <span>Vendor Payment Account:</span>
              <span className="font-mono text-[10px] text-emerald-700">VERIFIED</span>
            </div>
            <div className="font-mono font-extrabold text-emerald-900">
              {publicStoreVendor.bankDetails.bankName} • {publicStoreVendor.bankDetails.accountNumber}
            </div>
            <div className="font-mono text-[10px] text-emerald-800">
              {publicStoreVendor.bankDetails.accountName}
            </div>
          </div>

          <form onSubmit={handleBuyerCompleteOrderViaWhatsApp} className="space-y-3 text-xs">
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

            <button
              type="submit"
              disabled={buyerCart.length === 0}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
            >
              <Send className="w-4 h-4" />
              <span>Complete Order via WhatsApp</span>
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
    </div>
  );
};
