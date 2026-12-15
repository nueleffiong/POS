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
  StandaloneMbiteProductType,
  getMbiteBrandThemePalette,
  updateVendorBrandingConfig,
  parseMbiteStorefrontQueryParams,
  resolveMbiteAutocartProduct,
  filterStandaloneCatalogProducts,
} from '../../utils/standaloneMbiteLogic';
import {
  normalizeAuthEmail,
  hashPasswordSalted,
  loadRegisteredUsers,
  upsertRegisteredUser,
  authenticateCrossRoleCredentials,
  saveCurrentAuthSession,
  clearCurrentAuthSession,
  loadCurrentAuthSession,
} from '../../utils/authPersistenceLogic';
import {
  DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  logVendorDispatchTelemetry,
  type PlatformEscrowAccountsConfig,
} from '../../utils/escrow';
import { MbiteSuperAdminControlTower } from './MbiteSuperAdminControlTower';
import { MbiteEscrowSettingsTab } from './MbiteEscrowSettingsTab';
import { MbiteBrandingSettingsTab } from './MbiteBrandingSettingsTab';
import { MbiteSocialSyncTab } from './MbiteSocialSyncTab';
import { MbiteCustomDomainTab } from './MbiteCustomDomainTab';
import { MbiteTeamAccessTab } from './MbiteTeamAccessTab';
import { MbiteEscrowWalletTab } from './MbiteEscrowWalletTab';
import { MbiteCustomersCrmTab } from './MbiteCustomersCrmTab';
import { MbiteWhatsAppCampaignGenerator } from './MbiteWhatsAppCampaignGenerator';
import { MbiteBuyerOrderTrackingView } from './MbiteBuyerOrderTrackingView';
import { MbiteTrackOrderModal } from './MbiteTrackOrderModal';
import { MbiteVendorOrderChatDrawer } from './MbiteVendorOrderChatDrawer';
import { MbiteStorefrontBagDrawer } from './MbiteStorefrontBagDrawer';
import { MbiteQuickEscrowDrawer } from './MbiteQuickEscrowDrawer';
import { MbiteDealRoomPage } from './MbiteDealRoomPage';
import { MbiteSellerScorecardPage } from './MbiteSellerScorecardPage';
import { io as createSocketClient } from 'socket.io-client';
import { MbiteLandingPage } from './MbiteLandingPage';
import { MbiteDashboardWorkspaceShell } from './MbiteDashboardWorkspaceShell';
import { MbiteDashboardOverviewTab } from './MbiteDashboardOverviewTab';
import { MbiteRiderDispatchPortal } from './MbiteRiderDispatchPortal';
import { MbitePaymentGatewaysTab } from './MbitePaymentGatewaysTab';
import { MbitePayoutAccountsTab } from './MbitePayoutAccountsTab';
import { formatVerifiedPayoutDestinationSummary } from '../../utils/mbiteNubanPayoutLogic';
import {
  recordEntityMutation,
  syncEscrowDealsFromCloud,
} from '../../services/inventoryRepository';
import {
  INITIAL_QUICK_ESCROW_LINKS,
  computeDeterministicFileHash,
  buildWatermarkedDownloadToken,
  dispenseLicenseKeyFromPool,
  computeSellerEscrowScorecard,
  validateImeiOrSerial,
  type MbiteQuickEscrowLink,
} from '../../utils/mbiteStorefrontPlatformLogic';
import {
  parseSsoMerchantParam,
  type SsoMerchantPayload,
} from '../../utils/ecosystemLinksLogic';
import {
  appendEscrowSettlementLedgerEntries,
  calculateEscrowFeeSplitBreakdown,
  createEscrowDealAndLedgerEntries,
  createInitialDualCheckoutLedgerState,
  getVendorDualCheckoutConfig,
  resolveEffectiveCartCheckoutMode,
  resolveOrUpsertGlobalBuyerIdentity,
  type GlobalBuyerIdentity,
  type MbiteDirectGatewayId,
  type MbiteEscrowCollectionRail,
  type MbiteEscrowDeal,
  type MbiteEscrowLedgerEntry,
  type MbiteProductCheckoutModeOverride,
  type MbiteVirtualAccountRecord,
} from '../../utils/mbiteDualCheckoutLogic';
import {
  buildRiderWhatsAppDispatchUrl,
  toNgnKobo,
  type MbiteDiasporaGiftPayload,
  type MbiteDynamicVirtualAccount,
  type MbiteSettlementCurrency,
} from '../../utils/mbiteVirtualEscrowLogic';
import {
  INITIAL_MBITE_TEAM_MEMBERS,
  INITIAL_MBITE_PAYOUT_CONFIG,
  INITIAL_MBITE_PAYOUT_REQUESTS,
  MBITE_TEAM_ROLE_PERMISSIONS,
  createDefaultCustomDomainConfig,
  buildDefaultPayoutDestination,
  canRoleAccessMbiteTab,
  computeVendorEscrowWalletSummary,
  type MbiteCustomDomainConfig,
  type MbiteTeamMember,
  type MbiteTeamRole,
  type MbiteVendorPayoutDestination,
  type MbitePayoutRequest,
  type MbitePlatformPayoutConfig,
} from '../../utils/mbiteGrowthWalletLogic';
import { formatCurrency } from '../../utils/currency';
import { ProductImageUpload } from '../ProductImageUpload';
import { useMbiteCore } from '../../context/MbiteCoreContext';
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
  Gift,
  Sun,
  Moon,
  Hash,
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
  CUSTOM_DOMAINS: 'mbite_standalone_custom_domains_v1',
  TEAM_MEMBERS: 'mbite_standalone_team_members_v1',
  ACTIVE_TEAM_ROLE: 'mbite_standalone_active_team_role_v1',
  PAYOUT_DESTINATIONS: 'mbite_standalone_payout_destinations_v1',
  PAYOUT_REQUESTS: 'mbite_standalone_payout_requests_v1',
  PLATFORM_PAYOUT_CONFIG: 'mbite_standalone_platform_payout_config_v1',
  GLOBAL_BUYERS: 'mbite_standalone_global_buyers_v1',
  ESCROW_DEALS: 'mbite_standalone_escrow_deals_v1',
  VIRTUAL_ACCOUNTS: 'mbite_standalone_virtual_accounts_v1',
  ESCROW_LEDGER_ENTRIES: 'mbite_standalone_escrow_ledger_v1',
  QUICK_ESCROW_LINKS: 'mbite_standalone_quick_escrow_v1',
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

const PRESERVED_STANDALONE_CONFIG_KEYS = new Set<string>([
  STORAGE_KEYS.PRICING_PLANS,
  STORAGE_KEYS.PLATFORM_ESCROW_ACCOUNTS,
  STORAGE_KEYS.PLATFORM_PAYOUT_CONFIG,
  'mbite_storefront_standalone_url',
  'mbiteos_external_url',
]);

const EMPTY_STANDALONE_VENDOR: StandaloneMbiteVendor = normalizeStandaloneMbiteVendor({
  id: '',
  storeSlug: '',
  storeName: 'No Store Selected',
  ownerFullName: '',
  email: '',
  whatsappPhone: '',
  tagline: '',
  status: 'Trial',
  planTier: 'Free',
  currency: 'NGN',
  acceptedCurrencies: ['NGN'],
  escrowEnabled: true,
  kycStatus: 'pending',
  kycVerificationType: 'BVN',
  kycIdNumber: '',
  kycMandatory: true,
  bankDetails: {
    bankName: '',
    accountNumber: '',
    accountName: '',
  },
  deliveryZones: [],
  storefrontClickThroughs: 0,
  createdAt: '',
});

const STANDALONE_FAQ_ITEMS = [
  {
    q: 'Do I need an MbiteOS POS terminal to use Mbite Storefront?',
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
  const {
    getBuyerLoyaltyPoints,
    redeemStorefrontPoints,
    setRedeemStorefrontPoints,
    recordStorefrontOrderLoyalty,
  } = useMbiteCore();

  const [internalAdminRole, setInternalAdminRole] = useState<string>(
    userRole || 'paysyncos_internal_admin'
  );
  const [isImpersonatingStore, setIsImpersonatingStore] = useState<boolean>(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [quickEscrowDrawerOpen, setQuickEscrowDrawerOpen] = useState<boolean>(false);
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      return (
        localStorage.getItem('mbite_theme') === 'dark' ||
        document.documentElement.classList.contains('dark')
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', isDarkTheme);
    try {
      localStorage.setItem('mbite_theme', isDarkTheme ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDarkTheme]);

  // Persistent Standalone Vendors (Clean empty startup by default)
  const [vendors, setVendors] = useState<StandaloneMbiteVendor[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VENDORS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((v: StandaloneMbiteVendor) => normalizeStandaloneMbiteVendor(v));
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Active logged-in vendor slug
  const [activeVendorSlug, setActiveVendorSlug] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.ACTIVE_VENDOR_SLUG) || '';
    } catch {
      return '';
    }
  });

  const [isVendorAuthenticated, setIsVendorAuthenticated] = useState<boolean>(() => {
    try {
      const unified = loadCurrentAuthSession();
      if (unified && unified.portalKind === 'storefront') return true;
      const saved = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      return saved ? Boolean(JSON.parse(saved)) : false;
    } catch {
      return false;
    }
  });

  // Persistent Standalone Products
  const [products, setProducts] = useState<StandaloneMbiteProduct[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Standalone Orders
  const [orders, setOrders] = useState<StandaloneMbiteOrder[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Unified Multi-Merchant Global Buyer Identities & Central Double-Entry Escrow Ledger
  const [globalBuyers, setGlobalBuyers] = useState<GlobalBuyerIdentity[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.GLOBAL_BUYERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [escrowDeals, setEscrowDeals] = useState<MbiteEscrowDeal[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ESCROW_DEALS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [virtualAccounts, setVirtualAccounts] = useState<MbiteVirtualAccountRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VIRTUAL_ACCOUNTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [escrowLedgerEntries, setEscrowLedgerEntries] = useState<MbiteEscrowLedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ESCROW_LEDGER_ENTRIES);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Super Admin Pricing Plans (Essential Core Config Preserved)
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
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Merchant Broadcasts
  const [broadcasts, setBroadcasts] = useState<StandaloneMbiteBroadcast[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BROADCASTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Real-Time Support Tickets (Merchant <-> Super Admin Inbox)
  const [supportTickets, setSupportTickets] = useState<StandaloneMbiteSupportTicket[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUPPORT_TICKETS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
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

  // Persistent Custom Domain Configs keyed by vendor storeSlug
  const [customDomainsBySlug, setCustomDomainsBySlug] = useState<
    Record<string, MbiteCustomDomainConfig>
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_DOMAINS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  // Persistent Team Members & Active Session RBAC Role
  const [teamMembers, setTeamMembers] = useState<MbiteTeamMember[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TEAM_MEMBERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [activeTeamRole, setActiveTeamRole] = useState<MbiteTeamRole>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ACTIVE_TEAM_ROLE) as MbiteTeamRole | null;
      if (saved === 'owner' || saved === 'admin_manager' || saved === 'fulfillment_support') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'owner';
  });

  // Persistent Payout Destinations keyed by vendor storeSlug
  const [payoutDestinationsBySlug, setPayoutDestinationsBySlug] = useState<
    Record<string, MbiteVendorPayoutDestination>
  >(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PAYOUT_DESTINATIONS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  // Persistent Vendor Escrow Wallet Withdrawal Requests (shared with Super Admin Payout Queue)
  const [payoutRequests, setPayoutRequests] = useState<MbitePayoutRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PAYOUT_REQUESTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Persistent Platform Payout Rail Config (Core system configuration preserved)
  const [platformPayoutConfig, setPlatformPayoutConfig] = useState<MbitePlatformPayoutConfig>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.PLATFORM_PAYOUT_CONFIG);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && parsed.rails) return parsed;
        }
      } catch {
        // ignore
      }
      return INITIAL_MBITE_PAYOUT_CONFIG;
    }
  );

  const [quickEscrowLinks, setQuickEscrowLinks] = useState<MbiteQuickEscrowLink[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.QUICK_ESCROW_LINKS);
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

  // Real-Time Socket.IO listener for instant NIBSS webhook & rider 4-digit PIN escrow releases
  useEffect(() => {
    let socket: ReturnType<typeof createSocketClient> | null = null;
    try {
      socket = createSocketClient({
        transports: ['websocket', 'polling'],
        reconnectionAttempts: 5,
      });

      socket.on('mbite:order_updated', (payload: any) => {
        const srvOrder = payload?.order;
        const srvDispatch = payload?.dispatch;
        if (!srvOrder?.orderRef) return;

        setOrders((prev) => {
          const exists = prev.some(
            (o) =>
              o.orderRef.toUpperCase() === String(srvOrder.orderRef).toUpperCase() ||
              o.id === srvOrder.id
          );
          if (!exists) return prev;
          return prev.map((o) => {
            if (
              o.orderRef.toUpperCase() !== String(srvOrder.orderRef).toUpperCase() &&
              o.id !== srvOrder.id
            ) {
              return o;
            }
            const nextReleased = srvOrder.status === 'delivered_released';
            const nextInTransit = srvOrder.status === 'in_transit';
            return {
              ...o,
              paymentStatus: nextReleased
                ? 'paid'
                : srvOrder.status === 'escrow_funded' || nextInTransit
                ? 'escrow_funded'
                : o.paymentStatus,
              escrowStatus: nextReleased
                ? 'released'
                : srvOrder.status === 'escrow_funded' || nextInTransit
                ? 'escrow_funded'
                : o.escrowStatus,
              fulfillmentStatus: nextReleased
                ? 'delivered'
                : nextInTransit
                ? 'dispatched'
                : o.fulfillmentStatus,
              settlementStatusLabel: nextReleased ? 'Settled / Completed' : o.settlementStatusLabel,
              escrowReleasedAt: nextReleased
                ? srvDispatch?.deliveredAt || formatSupportTimestamp(new Date())
                : o.escrowReleasedAt,
              dispatchedAt: nextInTransit
                ? srvDispatch?.pickedUpAt || o.dispatchedAt
                : o.dispatchedAt,
              nibssSessionId: srvOrder.nibssSessionId || o.nibssSessionId,
              deliveryPinDisplay: srvOrder.buyerNotifiedPin || o.deliveryPinDisplay,
              pinDeliveredTo: srvOrder.pinDeliveredTo || o.pinDeliveredTo,
              pinAttempts: typeof srvOrder.pinAttempts === 'number' ? srvOrder.pinAttempts : o.pinAttempts,
              pinLocked: typeof srvOrder.pinLocked === 'boolean' ? srvOrder.pinLocked : o.pinLocked,
              auditTrail: Array.isArray(srvOrder.auditTrail) ? srvOrder.auditTrail : o.auditTrail,
              riderDispatch: srvDispatch
                ? {
                    id: srvDispatch.id,
                    orderId: o.id,
                    orderRef: o.orderRef,
                    dispatchToken: srvDispatch.dispatchToken,
                    dispatchUrl:
                      srvDispatch.dispatchUrl ||
                      `https://mbite.store/dispatch/${srvDispatch.dispatchToken}`,
                    riderName: srvDispatch.riderName,
                    riderPhone: srvDispatch.riderPhone,
                    pickedUpAt: srvDispatch.pickedUpAt,
                    deliveredAt: srvDispatch.deliveredAt,
                    dropoffLat: srvDispatch.dropoffLat,
                    dropoffLng: srvDispatch.dropoffLng,
                    createdAt: srvDispatch.createdAt,
                  }
                : o.riderDispatch,
            };
          });
        });

        if (srvOrder.status === 'delivered_released') {
          showToast(
            `✓ Rider PIN verified for #${srvOrder.orderRef} — Escrow released to Available Balance!`
          );
        }
      });

      socket.on('mbite:sandbox_purged', () => {
        setVendors([]);
        setActiveVendorSlug('');
        setIsVendorAuthenticated(false);
        setProducts([]);
        setOrders([]);
        setGlobalBuyers([]);
        setEscrowDeals([]);
        setVirtualAccounts([]);
        setEscrowLedgerEntries([]);
        setModerationQueue([]);
        setBroadcasts([]);
        setSupportTickets([]);
        setCustomDomainsBySlug({});
        setTeamMembers([]);
        setPayoutDestinationsBySlug({});
        setPayoutRequests([]);
        setQuickEscrowLinks([]);
        setBuyerCart([]);
      });
    } catch {
      // ignore socket setup failure in offline environments
    }

    return () => {
      socket?.disconnect();
    };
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
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_DOMAINS,
        JSON.stringify(customDomainsBySlug)
      );
      localStorage.setItem(STORAGE_KEYS.TEAM_MEMBERS, JSON.stringify(teamMembers));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TEAM_ROLE, activeTeamRole);
      localStorage.setItem(
        STORAGE_KEYS.PAYOUT_DESTINATIONS,
        JSON.stringify(payoutDestinationsBySlug)
      );
      localStorage.setItem(STORAGE_KEYS.PAYOUT_REQUESTS, JSON.stringify(payoutRequests));
      localStorage.setItem(
        STORAGE_KEYS.PLATFORM_PAYOUT_CONFIG,
        JSON.stringify(platformPayoutConfig)
      );
      localStorage.setItem(STORAGE_KEYS.GLOBAL_BUYERS, JSON.stringify(globalBuyers));
      localStorage.setItem(STORAGE_KEYS.ESCROW_DEALS, JSON.stringify(escrowDeals));
      localStorage.setItem(STORAGE_KEYS.VIRTUAL_ACCOUNTS, JSON.stringify(virtualAccounts));
      localStorage.setItem(
        STORAGE_KEYS.ESCROW_LEDGER_ENTRIES,
        JSON.stringify(escrowLedgerEntries)
      );
      localStorage.setItem(STORAGE_KEYS.QUICK_ESCROW_LINKS, JSON.stringify(quickEscrowLinks));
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
    customDomainsBySlug,
    teamMembers,
    activeTeamRole,
    payoutDestinationsBySlug,
    payoutRequests,
    platformPayoutConfig,
    globalBuyers,
    escrowDeals,
    virtualAccounts,
    escrowLedgerEntries,
    quickEscrowLinks,
  ]);

  useEffect(() => {
    let cancelled = false;
    void syncEscrowDealsFromCloud(activeVendorSlug || undefined)
      .then((remoteDeals) => {
        if (cancelled || !Array.isArray(remoteDeals) || remoteDeals.length === 0) return;
        setEscrowDeals((prev) => {
          const map = new Map(prev.map((d) => [d.dealId, d]));
          for (const raw of remoteDeals) {
            const dealId = String(raw.dealId || raw.deal_id || '');
            if (!dealId) continue;
            const existing = map.get(dealId);
            if (!existing) {
              const splitRaw = String(raw.escrowFeeSplitMode || 'buyer');
              const validSplit: MbiteEscrowDeal['escrowFeeSplitMode'] =
                splitRaw === 'seller' || splitRaw === 'split_50_50' ? splitRaw : 'buyer';
              map.set(dealId, {
                dealId,
                orderId: String(raw.orderId || raw.order_id || dealId),
                orderRef: String(raw.orderRef || raw.order_ref || dealId),
                vendorSlug: String(raw.vendorSlug || raw.vendor_slug || activeVendorSlug || 'store'),
                vendorName: String(raw.vendorName || 'Mbite Storefront'),
                buyer_user_id: String(raw.buyer_user_id || raw.buyerEmail || raw.buyer_email || 'buyer'),
                buyerName: String(raw.buyerName || 'Storefront Buyer'),
                buyerEmail: String(raw.buyerEmail || raw.buyer_email || ''),
                buyerPhone: String(raw.buyerPhone || ''),
                currency: (raw.currency || 'NGN') as MbiteEscrowDeal['currency'],
                collectionRail: (raw.collectionRail || raw.collection_rail || 'monnify') as MbiteEscrowDeal['collectionRail'],
                escrowFeeSplitMode: validSplit,
                itemSubtotal: Number(raw.itemSubtotal ?? 0),
                deliveryFee: Number(raw.deliveryFee ?? 0),
                escrowFeeTotal: Number(raw.escrowFeeTotal ?? raw.totalEscrowFee ?? 0),
                buyerFeeShare: Number(raw.buyerFeeShare ?? raw.buyerEscrowFeeShare ?? 0),
                sellerFeeShare: Number(raw.sellerFeeShare ?? raw.merchantEscrowFeeShare ?? 0),
                buyerTotalPayable: Number(raw.buyerTotalPayable ?? raw.grossAmount ?? raw.gross_amount ?? 0),
                grossAmount: Number(raw.grossAmount ?? raw.gross_amount ?? 0),
                netMerchantPayout: Number(raw.netMerchantPayout ?? raw.net_merchant_payout ?? 0),
                status: (raw.status || 'escrow_funded') as MbiteEscrowDeal['status'],
                escrowStage: (raw.escrowStage || raw.escrow_stage || 'in_vault') as MbiteEscrowDeal['escrowStage'],
                createdAt: String(raw.createdAt || raw.updatedAt || raw.updated_at || new Date().toISOString()),
                settledAt: raw.settledAt ? String(raw.settledAt) : undefined,
              });
            } else {
              map.set(dealId, {
                ...existing,
                status: (raw.status || existing.status) as MbiteEscrowDeal['status'],
                escrowStage: (raw.escrowStage || raw.escrow_stage || existing.escrowStage) as MbiteEscrowDeal['escrowStage'],
              });
            }
          }
          return Array.from(map.values());
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeVendorSlug]);

  const activeVendor = useMemo(() => {
    const found =
      vendors.find((v) => v.storeSlug === activeVendorSlug) ||
      vendors[0] ||
      EMPTY_STANDALONE_VENDOR;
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
  const [ssoMerchantPrefill, setSsoMerchantPrefill] = useState<SsoMerchantPayload | null>(null);

  useEffect(() => {
    const parsed = parseSsoMerchantParam(effectiveSearchQuery);
    if (!parsed) return;
    setSsoMerchantPrefill(parsed);
    if (parsed.businessName) {
      setRegStoreName((prev) => prev || parsed.businessName || '');
      setRegSlug((prev) => prev || sanitizeMbiteStoreSlug(parsed.businessName || ''));
    }
    if (parsed.email) {
      setRegEmail((prev) => prev || parsed.email || '');
    }
    if (parsed.phone) {
      setRegPhone((prev) => prev || parsed.phone || '');
    }
    if (parsed.bankName) {
      const matchedBank = NIGERIAN_BANKS.find(
        (b) =>
          b.toLowerCase() === parsed.bankName!.toLowerCase() ||
          b.toLowerCase().includes(parsed.bankName!.toLowerCase())
      );
      setRegBankName(matchedBank || parsed.bankName);
    }
    if (parsed.accountNumber) {
      setRegAccountNumber((prev) => prev || parsed.accountNumber || '');
    }
    if (parsed.accountName) {
      setRegAccountName((prev) => prev || parsed.accountName || '');
    }
  }, [effectiveSearchQuery]);

  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    const normalizedEmail = normalizeAuthEmail(regEmail);
    const check = validateVendorStep1Credentials({
      storeName: regStoreName,
      ownerFullName: regOwnerName,
      email: normalizedEmail,
      whatsappPhone: regPhone,
      password: regPassword,
      storeSlug: regSlug || regStoreName,
    });
    if (!check.valid) {
      setRegError(check.error);
      return;
    }
    const existingRegistry = loadRegisteredUsers();
    const alreadyExists =
      existingRegistry.some((u) => normalizeAuthEmail(u.email) === normalizedEmail) ||
      vendors.some((v) => normalizeAuthEmail(v.email) === normalizedEmail);
    if (alreadyExists) {
      setRegError(
        'An account with this email already exists. Please sign in or use Forgot password.'
      );
      return;
    }
    setRegEmail(normalizedEmail);
    setRegSlug(check.normalizedSlug);
    if (!regAccountName.trim()) {
      setRegAccountName(regStoreName.trim().toUpperCase());
    }
    setRegStep(2);
  };

  const handleStep2CompleteRegistration = async (e: React.FormEvent) => {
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

    const normalizedEmail = normalizeAuthEmail(regEmail);
    const finalSlug = sanitizeMbiteStoreSlug(regSlug || regStoreName);
    const vendorId = `vendor-${Date.now()}`;
    const nowIso = new Date().toISOString();
    const passwordHash = await hashPasswordSalted(regPassword);

    upsertRegisteredUser({
      id: vendorId,
      fullName: regOwnerName.trim(),
      email: normalizedEmail,
      phone: regPhone.trim(),
      role: 'storefront_vendor',
      portalKind: 'storefront',
      passwordHash,
      emailVerified: true,
      authProvider: 'local',
      storeName: regStoreName.trim(),
      storeSlug: finalSlug,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const newVendor: StandaloneMbiteVendor = {
      id: vendorId,
      storeName: regStoreName.trim(),
      ownerFullName: regOwnerName.trim(),
      email: normalizedEmail,
      whatsappPhone: regPhone.trim(),
      password: '',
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

    // Seed 1 starter product for the newly registered store so their storefront is immediately live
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
    saveCurrentAuthSession({
      userId: vendorId,
      email: normalizedEmail,
      fullName: regOwnerName.trim(),
      phone: regPhone.trim(),
      role: 'storefront_vendor',
      portalKind: 'storefront',
      storeName: regStoreName.trim(),
      storeSlug: finalSlug,
      loggedInAt: nowIso,
    });
    showToast(`✓ Store "mbite.store/${finalSlug}" verified & launched!`);
    onNavigate('/mbite/dashboard/analytics');
  };

  // ============================================================================
  // 2. LOGIN & SIGN-OUT STATE (/mbite/login)
  // ============================================================================
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const handleVendorLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError(null);
    const normalizedEmail = normalizeAuthEmail(loginEmail);
    if (!normalizedEmail || !loginPassword) {
      setLoginError('Please enter your vendor email and password.');
      return;
    }

    setIsLoggingIn(true);
    try {
      const registeredUsers = loadRegisteredUsers();
      const authResult = await authenticateCrossRoleCredentials({
        identifier: normalizedEmail,
        password: loginPassword,
        registeredUsers,
        staffMembers: [],
        salesAgents: [],
        businesses: [],
        vendors,
      });

      if (!authResult.ok) {
        setLoginError(authResult.error);
        return;
      }

      const matchedAccount = authResult.account;
      const nowIso = new Date().toISOString();

      if (matchedAccount.portalKind !== 'storefront') {
        saveCurrentAuthSession({
          userId: matchedAccount.id,
          email: matchedAccount.email,
          fullName: matchedAccount.fullName,
          phone: matchedAccount.phone,
          role: matchedAccount.role,
          portalKind: matchedAccount.portalKind,
          storeName: matchedAccount.storeName,
          branchId: matchedAccount.branchId,
          branchName: matchedAccount.branchName,
          agentId: matchedAccount.agentId || null,
          loggedInAt: nowIso,
        });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('mbite-auth-session-updated'));
        }
        onNavigate(
          matchedAccount.portalKind === 'agent' ? '/app/agent/dashboard' : '/app/dashboard'
        );
        return;
      }

      const matchedVendor =
        vendors.find(
          (v) =>
            (matchedAccount.storeSlug && v.storeSlug === matchedAccount.storeSlug) ||
            normalizeAuthEmail(v.email) === matchedAccount.email
        ) || vendors[0];

      const resolvedSlug = matchedVendor?.storeSlug || matchedAccount.storeSlug || '';
      const resolvedStoreName = matchedVendor?.storeName || matchedAccount.storeName || 'Mbite Store';

      if (resolvedSlug) {
        setActiveVendorSlug(resolvedSlug);
      }
      saveCurrentAuthSession({
        userId: matchedAccount.id,
        email: matchedAccount.email,
        fullName: matchedAccount.fullName,
        phone: matchedAccount.phone,
        role: 'storefront_vendor',
        portalKind: 'storefront',
        storeName: resolvedStoreName,
        storeSlug: resolvedSlug,
        loggedInAt: nowIso,
      });
      setIsVendorAuthenticated(true);
      showToast(`✓ Welcome back, ${resolvedStoreName}!`);
      onNavigate('/mbite/dashboard/analytics');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleVendorSignOut = () => {
    clearCurrentAuthSession();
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

  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');
  const filteredVendorProducts = useMemo(
    () => filterStandaloneCatalogProducts(vendorProducts, catalogSearchQuery),
    [vendorProducts, catalogSearchQuery]
  );

  const vendorOrders = useMemo(
    () => orders.filter((o) => o.vendorSlug === activeVendor.storeSlug),
    [orders, activeVendor.storeSlug]
  );

  const vendorAnalytics = useMemo(
    () =>
      computeStandaloneVendorAnalytics(
        vendorOrders,
        activeVendor.storefrontClickThroughs || 0,
        activeVendor.currency || 'NGN'
      ),
    [vendorOrders, activeVendor.storefrontClickThroughs, activeVendor.currency]
  );

  // Product CRUD Modal / Form State
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCategory, setProdCategory] = useState('General');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodInStock, setProdInStock] = useState(true);
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodCheckoutMode, setProdCheckoutMode] =
    useState<MbiteProductCheckoutModeOverride>('inherit');
  const [prodType, setProdType] = useState<StandaloneMbiteProductType>('physical');
  const [prodVariantsInput, setProdVariantsInput] = useState('');
  const [prodDigitalFileName, setProdDigitalFileName] = useState('');
  const [prodDigitalFileSize, setProdDigitalFileSize] = useState('');
  const [prodLicenseKeysInput, setProdLicenseKeysInput] = useState('');

  const handleSaveProductCrud = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    const numericPrice = Math.max(0, Number(prodPrice) || 0);
    const numericStock = Math.max(0, Number(prodStock) || 0);
    const code = prodSku.trim() || `MB-${Math.floor(100 + Math.random() * 900)}`;

    const parsedVariants = prodVariantsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedLicensePool = prodLicenseKeysInput
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const digitalConfig =
      prodType === 'physical'
        ? undefined
        : {
            deliveryMode:
              prodType === 'digital_instant'
                ? ('license_key' as const)
                : ('milestone_vault' as const),
            fileName: prodDigitalFileName.trim() || `${code.toLowerCase()}-package.zip`,
            fileSizeLabel: prodDigitalFileSize.trim() || '24 MB',
            fileHash:
              prodType === 'digital_milestone'
                ? computeDeterministicFileHash(
                    prodDigitalFileName.trim() || `${code}-${prodName.trim()}`
                  )
                : undefined,
            licenseKeyPool: prodType === 'digital_instant' ? parsedLicensePool : undefined,
            watermarkText:
              prodType === 'digital_milestone'
                ? 'Watermarked for verified buyer on escrow release'
                : undefined,
          };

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
                checkoutModeOverride: prodCheckoutMode,
                productType: prodType,
                variants: parsedVariants.length > 0 ? parsedVariants : undefined,
                digitalConfig,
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
        checkoutModeOverride: prodCheckoutMode,
        productType: prodType,
        variants: parsedVariants.length > 0 ? parsedVariants : undefined,
        digitalConfig,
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
    setProdCheckoutMode('inherit');
    setProdType('physical');
    setProdVariantsInput('');
    setProdDigitalFileName('');
    setProdDigitalFileSize('');
    setProdLicenseKeysInput('');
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
    setProdCheckoutMode(prod.checkoutModeOverride || 'inherit');
    setProdType(prod.productType || 'physical');
    setProdVariantsInput((prod.variants || []).join(', '));
    setProdDigitalFileName(prod.digitalConfig?.fileName || '');
    setProdDigitalFileSize(prod.digitalConfig?.fileSizeLabel || '');
    setProdLicenseKeysInput((prod.digitalConfig?.licenseKeyPool || []).join('\n'));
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
    const targetOrder = orders.find((o) => o.id === orderId);
    if (targetOrder) {
      const netSpendNgn = convertMbiteAmount({
        amountInBase: targetOrder.totalAmount,
        fromCurrency: targetOrder.currency || activeVendor.currency || 'NGN',
        toCurrency: 'NGN',
      });
      const loyaltyRes = recordStorefrontOrderLoyalty({
        orderRef: targetOrder.orderRef,
        buyerName: targetOrder.buyerName,
        buyerPhone: targetOrder.buyerPhone,
        netSpendNaira: netSpendNgn,
        pointsRedeemed: targetOrder.loyaltyPointsRedeemed || 0,
        discountNaira: targetOrder.loyaltyDiscountAmount || 0,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                paymentStatus: 'paid',
                loyaltyPointsEarned: o.loyaltyPointsEarned || loyaltyRes.pointsEarned,
              }
            : o
        )
      );
      showToast(
        `✓ Customer payment confirmed!${
          !loyaltyRes.alreadyRewarded && loyaltyRes.pointsEarned > 0
            ? ` (+${loyaltyRes.pointsEarned} loyalty pts credited)`
            : ''
        }`
      );
      return;
    }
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
      `✓ Logged dispatch tracking (${params.courierName} · ${params.trackingWaybill}) & notified buyer.`
    );
  };

  const [inlineDispatchOrderId, setInlineDispatchOrderId] = useState<string | null>(null);
  const [inlineCourierInput, setInlineCourierInput] = useState('DHL Express Nigeria');
  const [inlineWaybillInput, setInlineWaybillInput] = useState('');
  const [inlineReceiptInput, setInlineReceiptInput] = useState('');
  const [inlineImeiInput, setInlineImeiInput] = useState('');
  const [inlineProofPhotoInput, setInlineProofPhotoInput] = useState('');
  const [inlineProofError, setInlineProofError] = useState<string | null>(null);
  const [riderNameInput, setRiderNameInput] = useState('');
  const [riderPhoneInput, setRiderPhoneInput] = useState('');
  const [riderDispatchBusy, setRiderDispatchBusy] = useState(false);
  const [copiedDispatchToken, setCopiedDispatchToken] = useState<string | null>(null);
  const [webhookSimulating, setWebhookSimulating] = useState(false);
  const [webhookSimError, setWebhookSimError] = useState<string | null>(null);

  const handleSavePreShipmentProof = (ord: StandaloneMbiteOrder) => {
    setInlineProofError(null);
    if (!inlineWaybillInput.trim() && !inlineProofPhotoInput.trim() && !inlineImeiInput.trim()) {
      setInlineProofError('Enter a courier waybill, sealed parcel photo filename, or IMEI/serial.');
      return;
    }
    if (inlineImeiInput.trim()) {
      const check = validateImeiOrSerial(inlineImeiInput.trim());
      if (!check.valid) {
        setInlineProofError(check.error || 'Invalid IMEI or serial number format.');
        return;
      }
    }
    const stamp = formatSupportTimestamp(new Date());
    setOrders((prev) =>
      prev.map((o) =>
        o.id === ord.id
          ? {
              ...o,
              courierName: inlineCourierInput.trim() || o.courierName,
              trackingWaybill: inlineWaybillInput.trim() || o.trackingWaybill,
              preShipmentProof: {
                courierName: inlineCourierInput.trim() || o.courierName || 'Verified Courier',
                waybillNumber: inlineWaybillInput.trim() || o.trackingWaybill || `WB-${ord.orderRef}`,
                itemPhotoName: inlineProofPhotoInput.trim() || `item-check-${ord.orderRef}.jpg`,
                sealedPackagePhotoName: inlineProofPhotoInput.trim()
                  ? `sealed-${inlineProofPhotoInput.trim()}`
                  : `sealed-parcel-${ord.orderRef}.jpg`,
                imeiOrSerial: inlineImeiInput.trim() || undefined,
                uploadedAt: stamp,
              },
            }
          : o
      )
    );
    showToast(`✓ Pre-shipment dispatch proof locked onto #${ord.orderRef}`);
  };

  const handleAssignIndependentBikeRider = async (ord: StandaloneMbiteOrder) => {
    if (!riderNameInput.trim() || !riderPhoneInput.trim() || riderDispatchBusy) return;
    setRiderDispatchBusy(true);
    try {
      // Ensure order is hydrated on the server ledger before issuing a dispatch token
      const principalNgn = Math.max(100, ord.vaultHeldPrincipal || ord.totalAmount - (ord.escrowFee || 0));
      await fetch('/api/mbite/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ord.id,
          orderRef: ord.orderRef,
          vendorSlug: ord.vendorSlug,
          storeName: activeVendor.storeName,
          buyerName: ord.buyerName,
          buyerPhone: ord.buyerPhone,
          deliveryAddress: ord.deliveryAddress,
          settlementCurrency: ord.settlementCurrency || ord.currency || 'NGN',
          displayAmount: ord.totalAmount,
          totalPayableKobo: toNgnKobo(ord.totalAmount, ord.settlementCurrency || ord.currency || 'NGN'),
          escrowPrincipalKobo: toNgnKobo(principalNgn, ord.settlementCurrency || ord.currency || 'NGN'),
          escrowFeeKobo: toNgnKobo(ord.escrowFee || 0, ord.settlementCurrency || ord.currency || 'NGN'),
          virtualAccountNumber: ord.virtualAccountNumber || `82${ord.orderRef.replace(/\D/g, '').padEnd(8, '0').slice(0, 8)}`,
          virtualAccountBank: ord.virtualAccountBank || 'Moniepoint Microfinance Bank',
          isGift: Boolean(ord.isGift),
          payerName: ord.payerName,
          payerContact: ord.payerContact,
          recipientName: ord.recipientName,
          recipientPhone: ord.recipientPhone,
          recipientAddress: ord.recipientAddress,
          giftNote: ord.giftNote,
          pinRouting: ord.pinRouting || 'recipient',
        }),
      });

      const res = await fetch('/api/mbite/dispatches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderRefOrId: ord.orderRef,
          riderName: riderNameInput.trim(),
          riderPhone: riderPhoneInput.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.dispatch) {
        showToast(`✗ ${data.error || 'Could not generate rider dispatch link.'}`);
        return;
      }

      setOrders((prev) =>
        prev.map((item) => {
          if (item.id !== ord.id) return item;
          return {
            ...item,
            courierName: data.dispatch.riderName,
            riderDispatch: {
              id: data.dispatch.id,
              orderId: item.id,
              orderRef: item.orderRef,
              dispatchToken: data.dispatch.dispatchToken,
              dispatchUrl: data.dispatch.dispatchUrl,
              riderName: data.dispatch.riderName,
              riderPhone: data.dispatch.riderPhone,
              createdAt: data.dispatch.createdAt,
            },
            auditTrail: data.order?.auditTrail || item.auditTrail,
          };
        })
      );
      setRiderNameInput('');
      setRiderPhoneInput('');
      showToast(`✓ Generated tokenized rider link for ${data.dispatch.riderName} (#${ord.orderRef})`);
    } catch {
      showToast('✗ Network error generating tokenized rider link.');
    } finally {
      setRiderDispatchBusy(false);
    }
  };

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
    const targetOrder = orders.find((o) => o.id === orderId);
    if (targetOrder) {
      const netSpendNgn = convertMbiteAmount({
        amountInBase: targetOrder.totalAmount,
        fromCurrency: targetOrder.currency || activeVendor.currency || 'NGN',
        toCurrency: 'NGN',
      });
      recordStorefrontOrderLoyalty({
        orderRef: targetOrder.orderRef,
        buyerName: targetOrder.buyerName,
        buyerPhone: targetOrder.buyerPhone,
        netSpendNaira: netSpendNgn,
        pointsRedeemed: targetOrder.loyaltyPointsRedeemed || 0,
        discountNaira: targetOrder.loyaltyDiscountAmount || 0,
      });
    }
    setOrders((prev) =>
      releaseMbiteEscrowFunds(prev, orderId).map((o) =>
        o.id === orderId && o.digitalVault
          ? {
              ...o,
              digitalVault: {
                ...o.digitalVault,
                isUnlocked: true,
                unlockedDownloadUrl: buildWatermarkedDownloadToken({
                  orderRef: o.orderRef,
                  fileName: o.digitalVault.fileName || 'deliverable.zip',
                  buyerName: o.buyerEmail || o.buyerPhone || o.buyerName,
                }).downloadUrl,
              },
            }
          : o
      )
    );
    if (targetOrder?.escrowDealId) {
      const deal = escrowDeals.find((d) => d.dealId === targetOrder.escrowDealId);
      if (deal) {
        const destInfo = formatVerifiedPayoutDestinationSummary({
          vendor: activeVendor,
          currency: deal.currency,
          collectionRail: deal.collectionRail,
        });
        const res = appendEscrowSettlementLedgerEntries({
          deal,
          action: 'release_to_merchant',
          existingEntries: escrowLedgerEntries,
          payoutDestinationSummary: destInfo.summary,
          payoutDestinationVerified: destInfo.verified,
        });
        setEscrowDeals((prev) =>
          prev.map((d) => (d.dealId === deal.dealId ? res.deal : d))
        );
        setEscrowLedgerEntries(res.ledgerEntries);
        void recordEntityMutation({
          collection: 'escrow_deals',
          docId: res.deal.dealId,
          businessId: res.deal.vendorSlug || 'storefront',
          branchId: 'storefront',
          payload: { ...res.deal, updatedAt: new Date().toISOString() },
        });
      }
    }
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
  const [buyerCart, setBuyerCart] = useState<StandaloneMbiteCartItem[]>([]);
  const [buyerName, setBuyerName] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');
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
  const [escrowSelected, setEscrowSelected] = useState(true);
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
  const [selectedVariantsByProductId, setSelectedVariantsByProductId] = useState<
    Record<string, string>
  >({});
  const lastAutocartKeyRef = useRef<string>('');

  const applyDigitalVaultToOrderAndCatalog = (params: {
    cart: StandaloneMbiteCartItem[];
    orderRef: string;
    buyerLabel: string;
    unlockedNow: boolean;
  }): StandaloneMbiteOrder['digitalVault'] | undefined => {
    const digitalItem = params.cart.find(
      (i) => i.product.productType === 'digital_instant' || i.product.productType === 'digital_milestone'
    );
    if (!digitalItem) return undefined;
    const prod = digitalItem.product;
    if (prod.productType === 'digital_instant') {
      const dispensed = dispenseLicenseKeyFromPool(prod);
      if (dispensed.dispensedKey) {
        setProducts((prev) =>
          prev.map((p) => (p.id === prod.id ? dispensed.updatedProduct : p))
        );
      }
      const instantToken = buildWatermarkedDownloadToken({
        orderRef: params.orderRef,
        fileName: prod.digitalConfig?.fileName || `${prod.sku}-license.txt`,
        buyerName: params.buyerLabel,
      });
      return {
        mode: 'digital_instant',
        fileName: prod.digitalConfig?.fileName || `${prod.sku}-license.txt`,
        fileSizeLabel: prod.digitalConfig?.fileSizeLabel || 'Instant Key',
        fileHash: computeDeterministicFileHash(`${prod.sku}-${params.orderRef}`),
        watermarkPreview: instantToken.watermarkLabel,
        dispensedLicenseKey: dispensed.dispensedKey || `KEY-${params.orderRef}-INSTANT`,
        unlockedDownloadUrl: instantToken.downloadUrl,
        isUnlocked: true,
      };
    }
    const fName = prod.digitalConfig?.fileName || `${prod.sku}-deliverable.zip`;
    const fHash =
      prod.digitalConfig?.fileHash || computeDeterministicFileHash(`${fName}-${params.orderRef}`);
    const milestoneToken = buildWatermarkedDownloadToken({
      orderRef: params.orderRef,
      fileName: fName,
      buyerName: params.buyerLabel,
    });
    return {
      mode: 'digital_milestone',
      fileName: fName,
      fileSizeLabel: prod.digitalConfig?.fileSizeLabel || '185 MB',
      fileHash: fHash,
      watermarkPreview: milestoneToken.watermarkLabel,
      watermarkPreviewLabel: milestoneToken.watermarkLabel,
      unlockedDownloadUrl: params.unlockedNow ? milestoneToken.downloadUrl : undefined,
      isUnlocked: params.unlockedNow,
    };
  };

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
    normalizedPath === '/app/admin/payouts' ||
    normalizedPath === '/app/admin/vault' ||
    normalizedPath.startsWith('/mbite/admin');
  const isLandingRoute = normalizedPath === '/mbite';
  const isRegisterRoute = normalizedPath === '/mbite/register';
  const isLoginRoute = normalizedPath === '/mbite/login';
  const isOrderTrackingRoute =
    normalizedPath.startsWith('/order/') || normalizedPath.startsWith('/mbite/order/');
  const isDealRoomRoute =
    normalizedPath.startsWith('/deal/') || normalizedPath.startsWith('/mbite/deal/');
  const isSellerScorecardRoute =
    normalizedPath.startsWith('/seller/') || normalizedPath.startsWith('/mbite/seller/');
  const isRiderDispatchRoute = normalizedPath.startsWith('/dispatch/');
  const isDashboardRoute =
    normalizedPath.startsWith('/mbite/dashboard') ||
    normalizedPath === '/app/dashboard/support' ||
    normalizedPath === '/app/dashboard/orders' ||
    normalizedPath === '/app/dashboard/settings' ||
    normalizedPath === '/app/dashboard/settings/escrow' ||
    normalizedPath === '/app/dashboard/settings/gateways' ||
    normalizedPath === '/app/dashboard/settings/branding' ||
    normalizedPath === '/app/dashboard/settings/domain' ||
    normalizedPath === '/app/dashboard/settings/team' ||
    normalizedPath === '/app/dashboard/wallet' ||
    normalizedPath === '/app/dashboard/delivery' ||
    normalizedPath === '/app/dashboard/marketing' ||
    normalizedPath === '/app/dashboard/social' ||
    normalizedPath === '/app/dashboard/customers';

  const dashboardTab:
    | 'analytics'
    | 'products'
    | 'payments'
    | 'gateways'
    | 'support'
    | 'orders'
    | 'settings'
    | 'escrow'
    | 'branding'
    | 'domain'
    | 'team'
    | 'wallet'
    | 'delivery'
    | 'marketing'
    | 'social'
    | 'customers' = useMemo(() => {
    if (normalizedPath === '/mbite/dashboard/products') return 'products';
    if (normalizedPath === '/mbite/dashboard/payments') return 'payments';
    if (
      normalizedPath === '/mbite/dashboard/gateways' ||
      normalizedPath === '/app/dashboard/settings/gateways'
    ) {
      return 'gateways';
    }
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
      normalizedPath === '/mbite/dashboard/settings/domain' ||
      normalizedPath === '/app/dashboard/settings/domain'
    ) {
      return 'domain';
    }
    if (
      normalizedPath === '/mbite/dashboard/settings/team' ||
      normalizedPath === '/app/dashboard/settings/team'
    ) {
      return 'team';
    }
    if (
      normalizedPath === '/mbite/dashboard/wallet' ||
      normalizedPath === '/app/dashboard/wallet'
    ) {
      return 'wallet';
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

  // Public store slug resolution when path is /mbite/[store-slug] or /storefront
  const publicStoreVendor = useMemo(() => {
    if (
      isOrderTrackingRoute ||
      isDealRoomRoute ||
      isSellerScorecardRoute ||
      isRiderDispatchRoute ||
      isAdminRoute ||
      isLandingRoute ||
      isRegisterRoute ||
      isLoginRoute ||
      isDashboardRoute
    ) {
      return activeVendor;
    }
    const slugFromUrl =
      normalizedPath === '/storefront'
        ? activeVendorSlug
        : normalizedPath.replace(/^\/(mbite|store)\//, '').split('/')[0];
    const matched =
      vendors.find((v) => v.storeSlug.toLowerCase() === slugFromUrl.toLowerCase()) ||
      EMPTY_STANDALONE_VENDOR;
    return normalizeStandaloneMbiteVendor(matched);
  }, [
    isOrderTrackingRoute,
    isDealRoomRoute,
    isSellerScorecardRoute,
    isRiderDispatchRoute,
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
    const allowed = Array.from(
      new Set([
        ...(publicStoreVendor.acceptedCurrencies || ['NGN']),
        'NGN',
        'USD',
        'GBP',
        'USDT',
      ])
    );
    if (!allowed.includes(selectedStoreCurrency)) {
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
    !isDealRoomRoute &&
    !isSellerScorecardRoute &&
    !isRiderDispatchRoute &&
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

  const addToBuyerCart = (product: StandaloneMbiteProduct, variantLabel?: string) => {
    if (!product.inStock || product.stock <= 0) return;
    const chosenVariant =
      variantLabel || selectedVariantsByProductId[product.id] || product.variants?.[0];
    setBuyerCart((prev) => {
      const found = prev.find(
        (i) => i.product.id === product.id && (i.variantLabel || '') === (chosenVariant || '')
      );
      if (found) {
        return prev.map((i) =>
          i.product.id === product.id && (i.variantLabel || '') === (chosenVariant || '')
            ? { ...i, quantity: Math.min(product.stock, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1, variantLabel: chosenVariant }];
    });
    showToast(`Added "${product.name}${chosenVariant ? ` (${chosenVariant})` : ''}" to bag`);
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

  const activeBuyerAvailablePoints = useMemo(
    () => getBuyerLoyaltyPoints(buyerPhone),
    [getBuyerLoyaltyPoints, buyerPhone]
  );

  const publicVendorDualConfig = useMemo(
    () => getVendorDualCheckoutConfig(publicStoreVendor),
    [publicStoreVendor]
  );

  const effectiveCartModeInfo = useMemo(() => {
    if (storefrontQueryParams.checkoutMode) {
      return {
        mode: storefrontQueryParams.checkoutMode,
        overrideReason:
          storefrontQueryParams.checkoutMode === 'escrow_only'
            ? 'Quick Escrow Link active — payment is protected by Mbite Central Escrow.'
            : storefrontQueryParams.checkoutMode === 'direct_only'
            ? 'Quick Direct Payment Link active — settles directly to merchant with zero escrow fee.'
            : undefined,
      };
    }
    return resolveEffectiveCartCheckoutMode(
      publicVendorDualConfig.storeCheckoutMode,
      buyerCart
    );
  }, [
    storefrontQueryParams.checkoutMode,
    publicVendorDualConfig.storeCheckoutMode,
    buyerCart,
  ]);

  const publicCheckoutBreakdown = useMemo(
    () =>
      computeMbiteCheckoutBreakdown({
        items: buyerCart,
        baseCurrency: publicStoreVendor.currency || 'NGN',
        displayCurrency: selectedStoreCurrency || publicStoreVendor.currency || 'NGN',
        deliveryZone: selectedDeliveryZone,
        couponCode: appliedPromoCode,
        coupons: publicStoreVendor.marketingConfig?.coupons || [],
        escrowEnabled:
          effectiveCartModeInfo.mode !== 'direct_only' &&
          (publicStoreVendor.escrowEnabled ?? true),
        escrowSelected:
          effectiveCartModeInfo.mode === 'escrow_only'
            ? true
            : effectiveCartModeInfo.mode === 'direct_only'
            ? false
            : escrowSelected,
        redeemLoyaltyPoints: redeemStorefrontPoints,
        availableLoyaltyPoints: activeBuyerAvailablePoints,
      }),
    [
      buyerCart,
      publicStoreVendor.currency,
      publicStoreVendor.marketingConfig?.coupons,
      publicStoreVendor.escrowEnabled,
      effectiveCartModeInfo.mode,
      selectedStoreCurrency,
      selectedDeliveryZone,
      appliedPromoCode,
      escrowSelected,
      redeemStorefrontPoints,
      activeBuyerAvailablePoints,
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
      redeemLoyaltyPoints: redeemStorefrontPoints,
      availableLoyaltyPoints: activeBuyerAvailablePoints,
    });

    const netSpendNgn = convertMbiteAmount({
      amountInBase: Math.max(
        0,
        payload.subtotal - payload.discountAmount - payload.loyaltyDiscountAmount
      ),
      fromCurrency: payload.currency,
      toCurrency: 'NGN',
    });
    const loyaltyRes = recordStorefrontOrderLoyalty({
      orderRef: payload.orderRef,
      buyerName: buyerName.trim() || 'Instagram / WhatsApp Shopper',
      buyerPhone: buyerPhone.trim(),
      netSpendNaira: netSpendNgn,
      pointsRedeemed: payload.loyaltyPointsRedeemed,
      discountNaira: payload.loyaltyPointsRedeemed,
    });
    setRedeemStorefrontPoints(false);

    const timestampNow = formatSupportTimestamp(new Date());
    const effectiveBuyerName = buyerName.trim() || 'Instagram / WhatsApp Shopper';
    const effectiveBuyerPhone = buyerPhone.trim() || 'Not provided';
    const effectiveBuyerEmail = buyerEmail.trim();

    const buyerResolution = resolveOrUpsertGlobalBuyerIdentity(globalBuyers, {
      buyerName: effectiveBuyerName,
      buyerEmail: effectiveBuyerEmail,
      buyerPhone: effectiveBuyerPhone,
      merchantSlug: publicStoreVendor.storeSlug,
      orderRef: payload.orderRef,
      checkoutModeUsed: payload.escrowProtected ? 'escrow' : 'direct',
    });
    setGlobalBuyers(buyerResolution.identities);

    let dealId: string | undefined;
    let escrowSplitCalc: ReturnType<typeof calculateEscrowFeeSplitBreakdown> | undefined;
    if (payload.escrowProtected) {
      dealId = `ED-${payload.orderRef}`;
      escrowSplitCalc = calculateEscrowFeeSplitBreakdown({
        itemSubtotal: payload.subtotal,
        deliveryFee: payload.deliveryFee,
        discountAmount: payload.discountAmount,
        loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
        escrowFeeRatePercent: publicVendorDualConfig.escrowFeeRatePercent,
        splitMode: publicVendorDualConfig.escrowFeeSplitMode,
        currency: payload.currency,
      });
      const dealPack = createEscrowDealAndLedgerEntries({
        dealId,
        orderId: `mb-ord-${Date.now()}`,
        orderRef: payload.orderRef,
        vendorSlug: publicStoreVendor.storeSlug,
        vendorName: publicStoreVendor.storeName,
        buyer_user_id: buyerResolution.buyer.buyer_user_id,
        buyerName: effectiveBuyerName,
        buyerEmail: effectiveBuyerEmail,
        buyerPhone: effectiveBuyerPhone,
        currency: payload.currency,
        rail: 'monnify',
        itemSubtotal: payload.subtotal,
        deliveryFee: payload.deliveryFee,
        discountAmount: payload.discountAmount,
        loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
        escrowFeeRatePercent: publicVendorDualConfig.escrowFeeRatePercent,
        splitMode: publicVendorDualConfig.escrowFeeSplitMode,
        markFundedNow: true,
      });
      setEscrowDeals((prev) => [dealPack.deal, ...prev]);
      setVirtualAccounts((prev) => [dealPack.virtualAccount, ...prev]);
      setEscrowLedgerEntries((prev) => [...dealPack.ledgerEntries, ...prev]);
      void recordEntityMutation({
        collection: 'escrow_deals',
        docId: dealPack.deal.dealId,
        businessId: dealPack.deal.vendorSlug || 'storefront',
        branchId: 'storefront',
        payload: { ...dealPack.deal, updatedAt: new Date().toISOString() },
      });
    }

    const finalOrderTotal =
      payload.escrowProtected && escrowSplitCalc
        ? escrowSplitCalc.totalPayableByBuyer
        : payload.totalAmount;

    const builtDigitalVault = applyDigitalVaultToOrderAndCatalog({
      cart: buyerCart,
      orderRef: payload.orderRef,
      buyerLabel: effectiveBuyerEmail || effectiveBuyerPhone || effectiveBuyerName,
      unlockedNow: !payload.escrowProtected,
    });

    const newOrder: StandaloneMbiteOrder = {
      id: `mb-ord-${Date.now()}`,
      orderRef: payload.orderRef,
      vendorSlug: publicStoreVendor.storeSlug,
      buyerName: effectiveBuyerName,
      buyerEmail: effectiveBuyerEmail || undefined,
      globalBuyerId: buyerResolution.buyer.buyer_user_id,
      buyerPhone: effectiveBuyerPhone,
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
      totalAmount: finalOrderTotal,
      paymentStatus: payload.escrowProtected ? 'escrow_funded' : 'Pending WhatsApp Transfer',
      currency: payload.currency,
      paymentMethod: selectedPaymentMethod,
      cryptoNetwork:
        selectedPaymentMethod === 'USDT/USDC Crypto Payment' ? selectedCryptoNetwork : undefined,
      deliveryZoneName: selectedDeliveryZone?.name || 'Store Pickup (Free)',
      deliveryFee: payload.deliveryFee,
      couponCode: payload.appliedCouponCode || undefined,
      discountAmount: payload.discountAmount,
      loyaltyPointsRedeemed: payload.loyaltyPointsRedeemed,
      loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
      loyaltyPointsEarned: loyaltyRes.pointsEarned,
      checkoutModeUsed: payload.escrowProtected ? 'escrow' : 'direct',
      escrowProtected: payload.escrowProtected,
      escrowDealId: dealId,
      escrowFee: escrowSplitCalc ? escrowSplitCalc.escrowFeeTotal : payload.escrowFee,
      escrowFeeSplitMode: payload.escrowProtected
        ? publicVendorDualConfig.escrowFeeSplitMode
        : undefined,
      buyerEscrowFeeShare: escrowSplitCalc?.buyerFeeShare,
      sellerEscrowFeeShare: escrowSplitCalc?.sellerFeeShare,
      netMerchantPayout: escrowSplitCalc?.netMerchantSettlement,
      escrowStatus: payload.escrowProtected ? 'escrow_funded' : undefined,
      escrowFundedAt: payload.escrowProtected ? timestampNow : undefined,
      escrowProofAttachmentName:
        payload.escrowProtected && escrowProofFileName ? escrowProofFileName : undefined,
      inspectionWindowHours: payload.escrowProtected ? 48 : undefined,
      digitalVault: builtDigitalVault,
      vaultId: payload.splitRouting?.vaultId,
      vaultHeldPrincipal: payload.splitRouting?.heldPrincipalAmount,
      platformFeeCaptured: escrowSplitCalc
        ? escrowSplitCalc.escrowFeeTotal
        : payload.splitRouting?.platformFeeCaptured,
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
            ? `${formatCurrency(finalOrderTotal, payload.currency)} funded into Mbite Official Central Escrow Account (Deal ${dealId}, Buyer ${buyerResolution.buyer.buyer_user_id}).`
            : `Order #${payload.orderRef} logged for direct merchant settlement with ${publicStoreVendor.storeName}.`,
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
        `✓ Escrow funded (#${payload.orderRef}) — +${loyaltyRes.pointsEarned} loyalty pts earned!`
      );
    } else if (loyaltyRes.pointsEarned > 0) {
      showToast(
        `✓ Order #${payload.orderRef} completed — +${loyaltyRes.pointsEarned} loyalty pts earned!`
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

  // Direct Instant Gateway Checkout (NO Escrow — Settles Directly via Merchant's Paystack/Monnify/Flw/Stripe/Crypto)
  const handleCompleteDirectGatewayCheckout = (params: {
    gatewayId: MbiteDirectGatewayId;
    directCryptoNetwork: 'USDT_TRC20' | 'USDC_BASE';
    buyerEmail: string;
  }) => {
    if (buyerCart.length === 0) return;

    const payload = formatStandaloneMbiteWhatsAppCheckout({
      vendor: publicStoreVendor,
      buyerName: buyerName.trim() || 'Direct Storefront Buyer',
      buyerPhone: buyerPhone.trim() || 'Not provided',
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
      displayCurrency: selectedStoreCurrency,
      paymentMethod:
        params.gatewayId === 'crypto_direct' ? 'USDT/USDC Crypto Payment' : 'Direct Bank Transfer',
      cryptoNetwork: params.directCryptoNetwork === 'USDC_BASE' ? 'ERC20' : 'TRC20',
      deliveryZone: selectedDeliveryZone,
      couponCode: appliedPromoCode,
      escrowSelected: false,
      redeemLoyaltyPoints: redeemStorefrontPoints,
      availableLoyaltyPoints: activeBuyerAvailablePoints,
    });

    const netSpendNgn = convertMbiteAmount({
      amountInBase: Math.max(
        0,
        payload.subtotal - payload.discountAmount - payload.loyaltyDiscountAmount
      ),
      fromCurrency: payload.currency,
      toCurrency: 'NGN',
    });
    const loyaltyRes = recordStorefrontOrderLoyalty({
      orderRef: payload.orderRef,
      buyerName: buyerName.trim() || 'Direct Storefront Buyer',
      buyerPhone: buyerPhone.trim(),
      netSpendNaira: netSpendNgn,
      pointsRedeemed: payload.loyaltyPointsRedeemed,
      discountNaira: payload.loyaltyPointsRedeemed,
    });
    setRedeemStorefrontPoints(false);

    const effectiveEmail = (params.buyerEmail || buyerEmail).trim();
    const buyerResolution = resolveOrUpsertGlobalBuyerIdentity(globalBuyers, {
      buyerName: buyerName.trim() || 'Direct Storefront Buyer',
      buyerEmail: effectiveEmail,
      buyerPhone: buyerPhone.trim(),
      merchantSlug: publicStoreVendor.storeSlug,
      orderRef: payload.orderRef,
      checkoutModeUsed: 'direct',
    });
    setGlobalBuyers(buyerResolution.identities);

    const timestampNow = formatSupportTimestamp(new Date());
    const directRef = `${params.gatewayId.toUpperCase()}-${payload.orderRef}`;
    const directDigitalVault = applyDigitalVaultToOrderAndCatalog({
      cart: buyerCart,
      orderRef: payload.orderRef,
      buyerLabel: effectiveEmail || buyerPhone.trim() || buyerName.trim() || 'Direct Buyer',
      unlockedNow: true,
    });
    const newOrder: StandaloneMbiteOrder = {
      id: `mb-ord-${Date.now()}`,
      orderRef: payload.orderRef,
      vendorSlug: publicStoreVendor.storeSlug,
      buyerName: buyerName.trim() || 'Direct Storefront Buyer',
      buyerEmail: effectiveEmail || undefined,
      globalBuyerId: buyerResolution.buyer.buyer_user_id,
      buyerPhone: buyerPhone.trim() || 'Not provided',
      deliveryAddress: buyerAddress.trim() || 'Lagos Doorstep Delivery',
      buyerNote: buyerNote.trim(),
      items: buyerCart,
      totalAmount: payload.totalAmount,
      paymentStatus: 'paid',
      currency: payload.currency,
      paymentMethod:
        params.gatewayId === 'crypto_direct' ? 'USDT/USDC Crypto Payment' : 'Direct Bank Transfer',
      deliveryZoneName: selectedDeliveryZone?.name || 'Store Pickup (Free)',
      deliveryFee: payload.deliveryFee,
      couponCode: payload.appliedCouponCode || undefined,
      discountAmount: payload.discountAmount,
      loyaltyPointsRedeemed: payload.loyaltyPointsRedeemed,
      loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
      loyaltyPointsEarned: loyaltyRes.pointsEarned,
      checkoutModeUsed: 'direct',
      directGatewayUsed: params.gatewayId,
      directGatewayRef: directRef,
      escrowProtected: false,
      escrowFee: 0,
      digitalVault: directDigitalVault,
      fulfillmentStatus: 'dispatched',
      settlementStatusLabel: `Settled Direct (${params.gatewayId.toUpperCase()})`,
      transferReceiptRef: directRef,
      whatsappMessageText: payload.messageText,
      whatsappUrl: payload.whatsappUrl,
      orderMessages: [
        {
          id: `ord-msg-direct-${Date.now()}`,
          senderRole: 'system',
          senderName: 'Merchant Direct Gateway',
          body: `${formatCurrency(payload.totalAmount, payload.currency)} settled directly via ${params.gatewayId.toUpperCase()} (Ref: ${directRef}). Zero escrow hold applied.`,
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
      // ignore
    }

    setCartDrawerOpen(false);
    setSocialQuickCheckoutModalOpen(false);
    showToast(
      `✓ Paid directly via ${params.gatewayId.toUpperCase()} (#${payload.orderRef}) — zero escrow hold!`
    );
    onNavigate(`/order/${payload.orderRef}`);
  };

  // Sandbox / Demo Instant Bank Webhook Auto-Verify Checkout Flow
  const handleSimulateInstantBankWebhook = async (params: {
    virtualAccount: MbiteDynamicVirtualAccount;
    settlementCurrency: MbiteSettlementCurrency;
    gift: MbiteDiasporaGiftPayload;
    escrowRail?: MbiteEscrowCollectionRail;
    buyerEmail?: string;
  }) => {
    if (buyerCart.length === 0 || webhookSimulating) return;
    setWebhookSimulating(true);
    setWebhookSimError(null);

    try {
      const effectiveBuyerName = params.gift.isGift
        ? params.gift.payerName || 'Diaspora Sender'
        : buyerName.trim() || 'Mbite Escrow Buyer';
      const effectiveBuyerPhone = params.gift.isGift
        ? params.gift.payerContact || '+44 7700 900111'
        : buyerPhone.trim() || '0803 123 4567';
      const effectiveDeliveryAddress = params.gift.isGift
        ? params.gift.recipientAddress || 'Lagos Doorstep Delivery'
        : buyerAddress.trim() || 'Lagos Doorstep Delivery';

      const payload = formatStandaloneMbiteWhatsAppCheckout({
        vendor: publicStoreVendor,
        buyerName: effectiveBuyerName,
        buyerPhone: effectiveBuyerPhone,
        deliveryAddress: effectiveDeliveryAddress,
        buyerNote: params.gift.isGift ? params.gift.giftNote : buyerNote.trim(),
        items: buyerCart,
        displayCurrency: params.settlementCurrency,
        paymentMethod:
          params.settlementCurrency === 'USDT'
            ? 'USDT/USDC Crypto Payment'
            : 'Direct Bank Transfer',
        cryptoNetwork: selectedCryptoNetwork,
        deliveryZone: selectedDeliveryZone,
        couponCode: appliedPromoCode,
        escrowSelected: true,
        platformEscrowAccounts,
        initialEscrowStatus: 'escrow_funded',
        redeemLoyaltyPoints: redeemStorefrontPoints,
        availableLoyaltyPoints: activeBuyerAvailablePoints,
      });

      const orderId = `mb-ord-${Date.now()}`;
      const totalPayableKobo = toNgnKobo(payload.totalAmount, params.settlementCurrency);
      const escrowFeeKobo = toNgnKobo(payload.escrowFee, params.settlementCurrency);
      const escrowPrincipalKobo = Math.max(100, totalPayableKobo - escrowFeeKobo);

      // 1. Register pending order with Dynamic Virtual Account on server
      const regRes = await fetch('/api/mbite/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: orderId,
          orderRef: payload.orderRef,
          vendorSlug: publicStoreVendor.storeSlug,
          storeName: publicStoreVendor.storeName,
          buyerName: effectiveBuyerName,
          buyerPhone: effectiveBuyerPhone,
          deliveryAddress: effectiveDeliveryAddress,
          settlementCurrency: params.settlementCurrency,
          displayAmount: payload.totalAmount,
          totalPayableKobo,
          escrowPrincipalKobo,
          escrowFeeKobo,
          virtualAccountNumber: params.virtualAccount.accountNumber,
          virtualAccountBank: params.virtualAccount.bankName,
          virtualAccountExpiresAt: params.virtualAccount.expiresAtIso,
          isGift: params.gift.isGift,
          payerName: params.gift.payerName,
          payerContact: params.gift.payerContact,
          recipientName: params.gift.recipientName,
          recipientPhone: params.gift.recipientPhone,
          recipientAddress: params.gift.recipientAddress,
          giftNote: params.gift.giftNote,
          pinRouting: params.gift.pinRouting,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok || !regData.ok) {
        throw new Error(regData.error || 'Failed to register virtual account order.');
      }

      // 2. Trigger server-signed HMAC-SHA512 instant bank webhook simulation
      const simRes = await fetch('/api/mbite/webhooks/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: params.virtualAccount.provider,
          virtual_account_number: params.virtualAccount.accountNumber,
          order_ref: payload.orderRef,
          amount_kobo: totalPayableKobo,
        }),
      });
      const simData = await simRes.json();
      if (!simRes.ok || !simData.ok || !simData.order) {
        throw new Error(simData.error || 'Instant bank webhook auto-verification failed.');
      }

      const netSpendNgn = convertMbiteAmount({
        amountInBase: Math.max(
          0,
          payload.subtotal - payload.discountAmount - payload.loyaltyDiscountAmount
        ),
        fromCurrency: params.settlementCurrency,
        toCurrency: 'NGN',
      });
      const loyaltyRes = recordStorefrontOrderLoyalty({
        orderRef: payload.orderRef,
        buyerName: effectiveBuyerName,
        buyerPhone: effectiveBuyerPhone,
        netSpendNaira: netSpendNgn,
        pointsRedeemed: payload.loyaltyPointsRedeemed,
        discountNaira: payload.loyaltyPointsRedeemed,
      });
      setRedeemStorefrontPoints(false);

      const timestampNow = formatSupportTimestamp(new Date());
      const srvOrder = simData.order;

      const effectiveEmail = (params.buyerEmail || buyerEmail).trim();
      const buyerResolution = resolveOrUpsertGlobalBuyerIdentity(globalBuyers, {
        buyerName: effectiveBuyerName,
        buyerEmail: effectiveEmail,
        buyerPhone: effectiveBuyerPhone,
        merchantSlug: publicStoreVendor.storeSlug,
        orderRef: payload.orderRef,
        checkoutModeUsed: 'escrow',
      });
      setGlobalBuyers(buyerResolution.identities);

      const dealId = `ED-${payload.orderRef}`;
      const dealPack = createEscrowDealAndLedgerEntries({
        dealId,
        orderId: srvOrder.id || orderId,
        orderRef: payload.orderRef,
        vendorSlug: publicStoreVendor.storeSlug,
        vendorName: publicStoreVendor.storeName,
        buyer_user_id: buyerResolution.buyer.buyer_user_id,
        buyerName: effectiveBuyerName,
        buyerEmail: effectiveEmail,
        buyerPhone: effectiveBuyerPhone,
        currency: params.settlementCurrency,
        rail: params.escrowRail || 'monnify',
        itemSubtotal: payload.subtotal,
        deliveryFee: payload.deliveryFee,
        discountAmount: payload.discountAmount,
        loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
        escrowFeeRatePercent: publicVendorDualConfig.escrowFeeRatePercent,
        splitMode: publicVendorDualConfig.escrowFeeSplitMode,
        markFundedNow: true,
      });
      setEscrowDeals((prev) => [dealPack.deal, ...prev]);
      setVirtualAccounts((prev) => [dealPack.virtualAccount, ...prev]);
      setEscrowLedgerEntries((prev) => [...dealPack.ledgerEntries, ...prev]);
      void recordEntityMutation({
        collection: 'escrow_deals',
        docId: dealPack.deal.dealId,
        businessId: dealPack.deal.vendorSlug || 'storefront',
        branchId: 'storefront',
        payload: { ...dealPack.deal, updatedAt: new Date().toISOString() },
      });

      const webhookDigitalVault = applyDigitalVaultToOrderAndCatalog({
        cart: buyerCart,
        orderRef: payload.orderRef,
        buyerLabel: effectiveEmail || effectiveBuyerPhone || effectiveBuyerName,
        unlockedNow: false,
      });

      const newOrder: StandaloneMbiteOrder = {
        id: srvOrder.id || orderId,
        orderRef: payload.orderRef,
        vendorSlug: publicStoreVendor.storeSlug,
        buyerName: effectiveBuyerName,
        buyerEmail: effectiveEmail || undefined,
        globalBuyerId: buyerResolution.buyer.buyer_user_id,
        buyerPhone: effectiveBuyerPhone,
        deliveryAddress: effectiveDeliveryAddress,
        buyerNote: params.gift.isGift ? params.gift.giftNote : buyerNote.trim(),
        items: buyerCart,
        totalAmount: dealPack.deal.buyerTotalPayable,
        paymentStatus: 'escrow_funded',
        currency: params.settlementCurrency,
        settlementCurrency: params.settlementCurrency,
        paymentMethod:
          params.settlementCurrency === 'USDT'
            ? 'USDT/USDC Crypto Payment'
            : 'Direct Bank Transfer',
        cryptoNetwork:
          params.settlementCurrency === 'USDT' ? selectedCryptoNetwork : undefined,
        deliveryZoneName: selectedDeliveryZone?.name || 'Store Pickup (Free)',
        deliveryFee: payload.deliveryFee,
        couponCode: payload.appliedCouponCode || undefined,
        discountAmount: payload.discountAmount,
        loyaltyPointsRedeemed: payload.loyaltyPointsRedeemed,
        loyaltyDiscountAmount: payload.loyaltyDiscountAmount,
        loyaltyPointsEarned: loyaltyRes.pointsEarned,
        checkoutModeUsed: 'escrow',
        escrowProtected: true,
        escrowDealId: dealId,
        escrowFee: dealPack.deal.escrowFeeTotal,
        escrowFeeSplitMode: dealPack.deal.escrowFeeSplitMode,
        buyerEscrowFeeShare: dealPack.deal.buyerFeeShare,
        sellerEscrowFeeShare: dealPack.deal.sellerFeeShare,
        netMerchantPayout: dealPack.deal.netMerchantPayout,
        escrowStatus: 'escrow_funded',
        escrowFundedAt: timestampNow,
        inspectionWindowHours: 48,
        digitalVault: webhookDigitalVault,
        vaultId: payload.splitRouting?.vaultId || `VLT-${payload.orderRef}`,
        vaultHeldPrincipal: dealPack.deal.netMerchantPayout,
        platformFeeCaptured: dealPack.deal.escrowFeeTotal,
        transferReceiptRef: simData.nibss_session_id,
        virtualAccountNumber: dealPack.virtualAccount.accountNumber,
        virtualAccountBank: dealPack.virtualAccount.bankName,
        virtualAccountExpiresAt: dealPack.virtualAccount.expiresAtIso,
        nibssSessionId: simData.nibss_session_id,
        deliveryPinHash: srvOrder.deliveryPinHash,
        deliveryPinDisplay: srvOrder.buyerNotifiedPin,
        pinDeliveredTo: simData.plain_pin_routed_to || srvOrder.pinDeliveredTo,
        pinAttempts: 0,
        pinLocked: false,
        isGift: params.gift.isGift,
        payerName: params.gift.isGift ? params.gift.payerName : undefined,
        payerContact: params.gift.isGift ? params.gift.payerContact : undefined,
        recipientName: params.gift.isGift ? params.gift.recipientName : undefined,
        recipientPhone: params.gift.isGift ? params.gift.recipientPhone : undefined,
        recipientAddress: params.gift.isGift ? params.gift.recipientAddress : undefined,
        giftNote: params.gift.isGift ? params.gift.giftNote : undefined,
        pinRouting: params.gift.pinRouting,
        auditTrail: srvOrder.auditTrail || [],
        fulfillmentStatus: 'escrow_secured',
        whatsappMessageText: payload.messageText,
        whatsappUrl: payload.whatsappUrl,
        orderMessages: [
          {
            id: `ord-msg-wh-${Date.now()}`,
            senderRole: 'system',
            senderName: 'Mbite Escrow Vault',
            body: `Auto-verified via ${params.virtualAccount.provider} Instant Bank Webhook (Deal ${dealId} · Account ${dealPack.virtualAccount.accountName}). 4-Digit Delivery PIN routed to ${simData.plain_pin_routed_to || effectiveBuyerName}.`,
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
        // ignore storage quota error
      }

      setCartDrawerOpen(false);
      setSocialQuickCheckoutModalOpen(false);
      showToast(
        `✓ Instant Bank Webhook verified (#${payload.orderRef}) — +${loyaltyRes.pointsEarned} loyalty pts earned!`
      );
      onNavigate(`/order/${payload.orderRef}`);
    } catch (err: any) {
      setWebhookSimError(err?.message || 'Unable to simulate payment webhook.');
    } finally {
      setWebhookSimulating(false);
    }
  };

  // ============================================================================
  // VIEW 000: 5-STATE QUICK ESCROW DEAL ROOM (/deal/:code) & SELLER SCORECARD (/seller/:slug)
  // ============================================================================
  if (isDealRoomRoute) {
    const requestedCode = normalizedPath
      .replace(/^\/mbite\/deal\//, '')
      .replace(/^\/deal\//, '')
      .split('/')[0]
      .toUpperCase();
    const matchedDealLink =
      quickEscrowLinks.find((l) => l.dealCode.toUpperCase() === requestedCode) || null;
    const dealVendor = normalizeStandaloneMbiteVendor(
      vendors.find((v) => v.storeSlug === matchedDealLink?.vendorSlug) ||
        vendors[0] ||
        EMPTY_STANDALONE_VENDOR
    );
    return (
      <MbiteDealRoomPage
        dealLink={matchedDealLink}
        requestedCode={requestedCode}
        vendor={dealVendor}
        onUpdateDealLink={(updated) => {
          setQuickEscrowLinks((prev) =>
            prev.map((l) => (l.dealCode === updated.dealCode ? updated : l))
          );
        }}
        onNavigateToStore={(slug) =>
          onNavigate(slug ? `/mbite/${slug}` : '/mbite/register')
        }
        onNavigateToScorecard={(slug) =>
          onNavigate(slug ? `/seller/${slug}` : '/mbite')
        }
      />
    );
  }

  if (isSellerScorecardRoute) {
    const requestedSlug = normalizedPath
      .replace(/^\/mbite\/seller\//, '')
      .replace(/^\/seller\//, '')
      .split('/')[0]
      .toLowerCase();
    const matchedVendorRecord =
      vendors.find((v) => v.storeSlug.toLowerCase() === requestedSlug) || vendors[0] || null;
    if (!matchedVendorRecord) {
      return (
        <div className="min-h-screen bg-lifi-canvas text-[#0E1015] dark:text-[#FAFAFA] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-7 space-y-4 text-center shadow-xs">
            <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
              //seller_scorecard
            </div>
            <h1 className="text-lg font-extrabold tracking-[-0.03em]">
              Seller Scorecard Unavailable
            </h1>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              No active merchant profile matched <span className="font-mono font-bold">{requestedSlug || 'this store'}</span>.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/register')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Launch Merchant Storefront
            </button>
          </div>
        </div>
      );
    }
    const matchedVendor = normalizeStandaloneMbiteVendor(matchedVendorRecord);
    const scorecard = computeSellerEscrowScorecard({
      vendor: matchedVendor,
      orders,
      escrowDeals,
    });
    return (
      <MbiteSellerScorecardPage
        scorecard={scorecard}
        onNavigateToStore={(slug) => onNavigate(`/mbite/${slug}`)}
        onStartEscrowDeal={() =>
          onNavigate(
            quickEscrowLinks[0]?.dealCode
              ? `/deal/${quickEscrowLinks[0].dealCode}`
              : '/deal/new'
          )
        }
      />
    );
  }

  // ============================================================================
  // VIEW 00: NO-APP LOCAL BIKE RIDER MOBILE PORTAL (/dispatch/[token])
  // ============================================================================
  if (isRiderDispatchRoute) {
    const dispatchToken = normalizedPath.replace(/^\/dispatch\//, '').split('/')[0] || '';
    return (
      <MbiteRiderDispatchPortal
        dispatchToken={dispatchToken}
        onOrderReleased={({ orderRef, dropoffLat, dropoffLng, deliveredAt }) => {
          const matchedOrd = orders.find(
            (o) => o.orderRef.toUpperCase() === orderRef.toUpperCase()
          );
          if (matchedOrd) {
            const netSpendNgn = convertMbiteAmount({
              amountInBase: matchedOrd.totalAmount,
              fromCurrency: matchedOrd.currency || 'NGN',
              toCurrency: 'NGN',
            });
            recordStorefrontOrderLoyalty({
              orderRef: matchedOrd.orderRef,
              buyerName: matchedOrd.buyerName,
              buyerPhone: matchedOrd.buyerPhone,
              netSpendNaira: netSpendNgn,
              pointsRedeemed: matchedOrd.loyaltyPointsRedeemed || 0,
              discountNaira: matchedOrd.loyaltyDiscountAmount || 0,
            });
          }
          setOrders((prev) =>
            prev.map((o) => {
              if (o.orderRef.toUpperCase() !== orderRef.toUpperCase()) return o;
              return {
                ...o,
                paymentStatus: 'paid',
                escrowStatus: 'released',
                fulfillmentStatus: 'delivered',
                settlementStatusLabel: 'Settled / Completed',
                escrowReleasedAt: deliveredAt || formatSupportTimestamp(new Date()),
                digitalVault: o.digitalVault
                  ? {
                      ...o.digitalVault,
                      isUnlocked: true,
                      unlockedDownloadUrl: buildWatermarkedDownloadToken({
                        orderRef: o.orderRef,
                        fileName: o.digitalVault.fileName || 'deliverable.zip',
                        buyerName: o.buyerEmail || o.buyerPhone || o.buyerName,
                      }).downloadUrl,
                    }
                  : o.digitalVault,
                riderDispatch: o.riderDispatch
                  ? {
                      ...o.riderDispatch,
                      deliveredAt: deliveredAt || formatSupportTimestamp(new Date()),
                      dropoffLat,
                      dropoffLng,
                    }
                  : o.riderDispatch,
              };
            })
          );
        }}
        onNavigate={onNavigate}
      />
    );
  }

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
            EMPTY_STANDALONE_VENDOR
        )
      : null;

    const trackedDeal = trackedOrder
      ? escrowDeals.find(
          (d) =>
            d.dealId === trackedOrder.escrowDealId ||
            d.orderId === trackedOrder.id ||
            d.orderRef === trackedOrder.orderRef
        ) || null
      : null;

    return (
      <MbiteBuyerOrderTrackingView
        order={trackedOrder}
        vendor={trackedVendor}
        escrowDeal={trackedDeal}
        requestedOrderId={requestedOrderId}
        onConfirmDeliveryRelease={(orderId) => {
          const matchedOrd = orders.find((o) => o.id === orderId);
          if (matchedOrd) {
            const netSpendNgn = convertMbiteAmount({
              amountInBase: matchedOrd.totalAmount,
              fromCurrency: matchedOrd.currency || 'NGN',
              toCurrency: 'NGN',
            });
            recordStorefrontOrderLoyalty({
              orderRef: matchedOrd.orderRef,
              buyerName: matchedOrd.buyerName,
              buyerPhone: matchedOrd.buyerPhone,
              netSpendNaira: netSpendNgn,
              pointsRedeemed: matchedOrd.loyaltyPointsRedeemed || 0,
              discountNaira: matchedOrd.loyaltyDiscountAmount || 0,
            });
          }
          setOrders((prev) =>
            releaseMbiteEscrowFunds(prev, orderId).map((o) =>
              o.id === orderId && o.digitalVault
                ? {
                    ...o,
                    digitalVault: {
                      ...o.digitalVault,
                      isUnlocked: true,
                      unlockedDownloadUrl: buildWatermarkedDownloadToken({
                        orderRef: o.orderRef,
                        fileName: o.digitalVault.fileName || 'deliverable.zip',
                        buyerName: o.buyerEmail || o.buyerPhone || o.buyerName,
                      }).downloadUrl,
                    },
                  }
                : o
            )
          );
          if (matchedOrd?.escrowDealId) {
            const deal = escrowDeals.find((d) => d.dealId === matchedOrd.escrowDealId);
            if (deal) {
              const dealVendor = vendors.find((v) => v.storeSlug === deal.vendorSlug);
              const destInfo = formatVerifiedPayoutDestinationSummary({
                vendor: dealVendor,
                currency: deal.currency,
                collectionRail: deal.collectionRail,
              });
              const settled = appendEscrowSettlementLedgerEntries({
                deal,
                action: 'release_to_merchant',
                existingEntries: escrowLedgerEntries,
                payoutDestinationSummary: destInfo.summary,
                payoutDestinationVerified: destInfo.verified,
              });
              setEscrowDeals((prev) =>
                prev.map((d) => (d.dealId === deal.dealId ? settled.deal : d))
              );
              setEscrowLedgerEntries(settled.ledgerEntries);
              void recordEntityMutation({
                collection: 'escrow_deals',
                docId: settled.deal.dealId,
                businessId: settled.deal.vendorSlug || 'storefront',
                branchId: 'storefront',
                payload: { ...settled.deal, updatedAt: new Date().toISOString() },
              });
            }
          }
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
        onOpenRiderPortal={(token) => onNavigate(`/dispatch/${token}`)}
      />
    );
  }

  // ============================================================================
  // VIEW 0: MBITE SUPER ADMIN CONTROL TOWER (/app/admin/mbite/* & /admin/mbite/*)
  // ============================================================================
  const obtainVaultBearerToken = async (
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
          actorEmail: 'superadmin@mbite.store',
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

  const handlePurgeAllMbiteSandboxData = async (
    confirmation: string,
    vaultPasscode?: string
  ): Promise<{ ok: boolean; error?: string; clearedDatabaseTables?: string[] }> => {
    if (confirmation.trim() !== 'CLEAR') {
      return { ok: false, error: 'Type CLEAR to confirm sandbox data purge.' };
    }
    const authRes = await obtainVaultBearerToken(vaultPasscode);
    if (!authRes.ok) {
      return { ok: false, error: authRes.error };
    }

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

    try {
      const allKeys = Object.keys(localStorage);
      for (const key of allKeys) {
        const isPlatformKey =
          key.startsWith('mbite_') ||
          key.startsWith('mbiteos_') ||
          key.startsWith('paysync_') ||
          key.startsWith('paysyncos_');
        if (
          isPlatformKey &&
          key !== 'mbite_theme' &&
          key !== 'mbite_analytics_consent' &&
          !PRESERVED_STANDALONE_CONFIG_KEYS.has(key)
        ) {
          localStorage.removeItem(key);
        }
      }
    } catch {
      // ignore storage errors
    }

    setVendors([]);
    setActiveVendorSlug('');
    setIsVendorAuthenticated(false);
    setProducts([]);
    setOrders([]);
    setGlobalBuyers([]);
    setEscrowDeals([]);
    setVirtualAccounts([]);
    setEscrowLedgerEntries([]);
    setModerationQueue([]);
    setBroadcasts([]);
    setSupportTickets([]);
    setCustomDomainsBySlug({});
    setTeamMembers([]);
    setPayoutDestinationsBySlug({});
    setPayoutRequests([]);
    setQuickEscrowLinks([]);
    setBuyerCart([]);

    return { ok: true, clearedDatabaseTables: data.clearedDatabaseTables || [] };
  };

  const handleLoadMbiteSampleSandboxData = async (
    vaultPasscode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const authRes = await obtainVaultBearerToken(vaultPasscode);
    if (!authRes.ok) {
      return { ok: false, error: authRes.error };
    }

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

    const seededVendors = INITIAL_STANDALONE_VENDORS.map((v) =>
      normalizeStandaloneMbiteVendor(v)
    );
    const seededLedger = createInitialDualCheckoutLedgerState(INITIAL_STANDALONE_ORDERS);

    setVendors(seededVendors);
    setActiveVendorSlug('zara-luxe-lagos');
    setIsVendorAuthenticated(true);
    setProducts(INITIAL_STANDALONE_PRODUCTS);
    setOrders(INITIAL_STANDALONE_ORDERS);
    setGlobalBuyers(seededLedger.globalBuyers);
    setEscrowDeals(seededLedger.escrowDeals);
    setVirtualAccounts(seededLedger.virtualAccounts);
    setEscrowLedgerEntries(seededLedger.ledgerEntries);
    setModerationQueue(INITIAL_MBITE_MODERATION_QUEUE);
    setBroadcasts(INITIAL_MBITE_BROADCASTS);
    setSupportTickets(INITIAL_MBITE_SUPPORT_TICKETS);
    setCustomDomainsBySlug({
      'zara-luxe-lagos': createDefaultCustomDomainConfig('shop.zaraluxelagos.com'),
    });
    setTeamMembers(INITIAL_MBITE_TEAM_MEMBERS);
    setPayoutRequests(INITIAL_MBITE_PAYOUT_REQUESTS);
    setQuickEscrowLinks(INITIAL_QUICK_ESCROW_LINKS);

    return { ok: true };
  };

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
        platformPayoutConfig={platformPayoutConfig}
        onSavePlatformPayoutConfig={setPlatformPayoutConfig}
        payoutRequests={payoutRequests}
        setPayoutRequests={setPayoutRequests}
        globalBuyers={globalBuyers}
        escrowDeals={escrowDeals}
        virtualAccounts={virtualAccounts}
        escrowLedgerEntries={escrowLedgerEntries}
        onSettleEscrowDeal={(dealId, action) => {
          const deal = escrowDeals.find((d) => d.dealId === dealId);
          if (!deal) return;
          const dealVendor = vendors.find((v) => v.storeSlug === deal.vendorSlug);
          const destInfo = formatVerifiedPayoutDestinationSummary({
            vendor: dealVendor,
            currency: deal.currency,
            collectionRail: deal.collectionRail,
          });
          const settled = appendEscrowSettlementLedgerEntries({
            deal,
            action,
            existingEntries: escrowLedgerEntries,
            payoutDestinationSummary: destInfo.summary,
            payoutDestinationVerified: destInfo.verified,
          });
          setEscrowDeals((prev) =>
            prev.map((d) => (d.dealId === dealId ? settled.deal : d))
          );
          setEscrowLedgerEntries(settled.ledgerEntries);
          void recordEntityMutation({
            collection: 'escrow_deals',
            docId: settled.deal.dealId,
            businessId: settled.deal.vendorSlug || 'storefront',
            branchId: 'storefront',
            payload: { ...settled.deal, updatedAt: new Date().toISOString() },
          });
        }}
        onImpersonateVendor={(slug) => {
          setActiveVendorSlug(slug);
          setIsVendorAuthenticated(true);
          setIsImpersonatingStore(true);
          onNavigate('/mbite/dashboard/analytics');
        }}
        onNavigate={onNavigate}
        onPurgeAllSandboxData={handlePurgeAllMbiteSandboxData}
        onLoadSampleSandboxData={handleLoadMbiteSampleSandboxData}
      />
    );
  }

  // ============================================================================
  // VIEW 1: HIGH-CONVERTING STANDALONE LANDING PAGE (/mbite)
  // ============================================================================
  if (isLandingRoute) {
    return (
      <MbiteLandingPage
        pricingPlans={pricingPlans}
        onNavigate={onNavigate}
        ssoMerchantPrefill={ssoMerchantPrefill}
      />
    );
  }

  // ============================================================================
  // VIEW 2: SECURE VENDOR ONBOARDING & ANTI-FRAUD KYC (/mbite/register)
  // ============================================================================
  if (isRegisterRoute) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-lifi-wash text-[#0E1015] dark:text-white flex flex-col">
        <div className="px-4 sm:px-6 pt-4">
          <header className="max-w-3xl mx-auto rounded-full bg-white/90 dark:bg-[#151823]/90 backdrop-blur-md border border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-5 py-2.5 shadow-2xs flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#4B5563] dark:text-slate-300 hover:text-[#0E1015] dark:hover:text-white cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Mbite</span>
            </button>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 hidden sm:inline">
                Already have a store?
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/login')}
                className="px-4 py-1.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#4635F5]/15 border border-[#E5E7EB] dark:border-[#262938] text-xs font-semibold text-[#0E1015] dark:text-white cursor-pointer transition-colors"
              >
                Sign In
              </button>
            </div>
          </header>
        </div>

        <main className="max-w-2xl mx-auto w-full px-4 py-10">
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 shadow-[0_6px_24px_rgba(14,16,21,0.05)] space-y-6">
            {/* Step Progress Indicator */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4635F5] dark:text-[#818CF8]">
                  //onboarding · STEP {regStep} OF 2
                </span>
                <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white mt-0.5">
                  {regStep === 1
                    ? 'Account Credentials & Store Slug'
                    : 'Anti-Fraud KYC & Verified Payout Bank'}
                </h1>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
                <span
                  className={`px-3 py-1 rounded-full ${
                    regStep === 1
                      ? 'bg-[#4635F5] text-white'
                      : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0] dark:border-[#10B981]/30'
                  }`}
                >
                  1. Account
                </span>
                <span
                  className={`px-3 py-1 rounded-full ${
                    regStep === 2
                      ? 'bg-[#4635F5] text-white'
                      : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border border-[#E5E7EB] dark:border-[#262938]'
                  }`}
                >
                  2. KYC &amp; Bank
                </span>
              </div>
            </div>

            {ssoMerchantPrefill && (
              <div
                data-testid="register-sso-prefill-notice"
                className="p-3.5 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/25 text-xs flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#4635F5] shrink-0" />
                  <span className="text-[#0E1015] dark:text-white">
                    Pre-filled from MbiteOS:{' '}
                    <strong>{ssoMerchantPrefill.businessName || 'Verified Business'}</strong>
                    {ssoMerchantPrefill.accountNumber
                      ? ` · ${ssoMerchantPrefill.bankName || 'NUBAN'} ${ssoMerchantPrefill.accountNumber}`
                      : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSsoMerchantPrefill(null)}
                  className="text-[11px] font-semibold text-[#4635F5] hover:underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {regError && (
              <div className="p-3.5 rounded-2xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{regError}</span>
              </div>
            )}

            {regStep === 1 ? (
              <form onSubmit={handleStep1Continue} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Owner Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bella Okafor"
                      value={regOwnerName}
                      onChange={(e) => setRegOwnerName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="vendor@brand.com"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      WhatsApp Phone Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 0803 123 4567"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Account Password *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="At least 6 characters"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Store URL Slug *
                    </label>
                    <div className="flex items-center rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] overflow-hidden focus-within:border-[#4635F5]">
                      <span className="px-2.5 py-2.5 bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] font-mono text-[11px] font-semibold border-r border-[#E5E7EB] dark:border-[#262938]">
                        mbite.store/
                      </span>
                      <input
                        type="text"
                        required
                        placeholder="my-brand"
                        value={regSlug}
                        onChange={(e) => setRegSlug(sanitizeMbiteStoreSlug(e.target.value))}
                        className="w-full px-2.5 py-2.5 font-mono font-bold text-[#0E1015] dark:text-white bg-transparent outline-none"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Continue to Step 2: Anti-Fraud KYC</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleStep2CompleteRegistration} className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold text-[#065F46] dark:text-[#ECFDF5]">
                      <UserCheck className="w-4 h-4 text-[#10B981]" />
                      <span>Anti-Fraud Identity Verification Mode</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRegKycMandatory(!regKycMandatory)}
                      className="px-3 py-1 rounded-full bg-white dark:bg-[#0E1015] border border-[#A7F3D0] dark:border-[#10B981]/30 font-mono text-[10px] font-bold text-[#059669] dark:text-[#10B981] cursor-pointer"
                    >
                      {regKycMandatory ? 'Mode: Mandatory KYC' : 'Mode: Optional KYC'}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#065F46] dark:text-emerald-200">
                    Ensures only verified human vendors can publish a store link, protecting buyers from scam storefronts and fake alerts.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Verification Document Type
                    </label>
                    <select
                      value={regKycType}
                      onChange={(e) => setRegKycType(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-bold text-[#0E1015] dark:text-white"
                    >
                      <option value="BVN">Bank Verification Number (BVN)</option>
                      <option value="NIN">National ID Number (NIN)</option>
                      <option value="CAC_RC">Official Business Reg (CAC RC/BN)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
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
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                <div className="border-t border-[#E5E7EB] dark:border-[#262938] pt-4 space-y-3">
                  <div className="font-extrabold text-[#0E1015] dark:text-white">
                    Verified Payout Bank Account (Displayed on Customer Checkouts)
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                        Bank Name *
                      </label>
                      <select
                        value={regBankName}
                        onChange={(e) => setRegBankName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-semibold text-[#0E1015] dark:text-white"
                      >
                        {regBankName && !NIGERIAN_BANKS.includes(regBankName) && (
                          <option value={regBankName}>{regBankName}</option>
                        )}
                        {NIGERIAN_BANKS.map((bank) => (
                          <option key={bank} value={bank}>
                            {bank}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                        10-Digit Account Number *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={10}
                        placeholder="0123456789"
                        value={regAccountNumber}
                        onChange={(e) => setRegAccountNumber(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                      Verified Account Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BELLA HAIR STUDIO ENTERPRISE"
                      value={regAccountName}
                      onChange={(e) => setRegAccountName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white uppercase"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRegStep(1)}
                    className="px-5 py-3 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] text-[#4B5563] dark:text-slate-300 font-bold cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#10B981]" />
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
      <div className="min-h-screen w-full overflow-x-hidden bg-lifi-wash text-[#0E1015] dark:text-white flex flex-col">
        <div className="px-4 sm:px-6 pt-4">
          <header className="max-w-3xl mx-auto rounded-full bg-white/90 dark:bg-[#151823]/90 backdrop-blur-md border border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-5 py-2.5 shadow-2xs flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#4B5563] dark:text-slate-300 hover:text-[#0E1015] dark:hover:text-white cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Mbite</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/register')}
              className="px-4 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Launch Store
            </button>
          </header>
        </div>

        <main className="max-w-md mx-auto w-full px-4 py-14">
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 shadow-[0_6px_24px_rgba(14,16,21,0.05)] space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[#4635F5] text-white font-mono text-[11px] font-bold flex items-center justify-center">
                  M.
                </span>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4635F5] dark:text-[#818CF8]">
                  //merchant_workspace
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                Sign in to Mbite
              </h1>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                Manage your mobile storefront, Escrow Vault payouts, DM checkout links, and verified settlement rails.
              </p>
            </div>

            {toastBanner && (
              <div className="p-3 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#065F46] dark:text-[#10B981] text-xs font-semibold">
                {toastBanner}
              </div>
            )}

            {loginError && (
              <div className="p-3 rounded-2xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold">
                {loginError}
              </div>
            )}

            <form onSubmit={handleVendorLogin} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-[#0E1015] dark:text-white mb-1.5">
                  Merchant Email *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:border-[#4635F5] focus:outline-none text-[#0E1015] dark:text-white font-medium"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block font-semibold text-[#0E1015] dark:text-white">
                    Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => onNavigate('/app/forgot-password?from=mbite')}
                    className="text-[11px] font-semibold text-[#4635F5] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:border-[#4635F5] focus:outline-none text-[#0E1015] dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={isLoggingIn}
                className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-60 text-white font-semibold text-xs sm:text-sm cursor-pointer transition-colors"
              >
                {isLoggingIn ? 'Signing in...' : 'Sign In to Workspace'}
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
    if (vendors.length === 0 || !activeVendor.storeSlug || (!isVendorAuthenticated && !isImpersonatingStore)) {
      return (
        <div className="min-h-screen w-full overflow-x-hidden bg-lifi-canvas text-[#0E1015] dark:text-white flex flex-col justify-center items-center px-4 py-16">
          <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center mx-auto">
              <Store className="w-6 h-6" />
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8] inline-block">
              //merchant_workspace
            </span>
            <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
              Launch Your First Storefront
            </h1>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Your workspace is clean and ready for live merchants. Register your store or sign in to add products, generate escrow links, and accept payments.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('/mbite/register')}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold cursor-pointer"
              >
                Create Storefront
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mbite/login')}
                className="px-5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white text-xs font-bold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </div>
      );
    }
    const activePlanTier = activeVendor.planTier || 'Pro';
    const activeWalletSummary = computeVendorEscrowWalletSummary({
      vendorSlug: activeVendor.storeSlug,
      orders,
      payoutRequests,
    });
    const activeCustomDomainConfig =
      customDomainsBySlug[activeVendor.storeSlug] ||
      createDefaultCustomDomainConfig(activeVendor.customDomainRequest?.domain);

    return (
      <>
        <MbiteDashboardWorkspaceShell
          vendor={activeVendor}
          activeTab={dashboardTab}
          activeTeamRole={activeTeamRole}
          isImpersonatingStore={isImpersonatingStore}
          productsCount={vendorProducts.length}
          pendingOrdersCount={pendingRecoveryCount}
          unreadChatsCount={unreadOrderChatsCount}
          escrowHeldCount={vendorAnalytics.escrowHeldCount}
          availableWalletBalance={activeWalletSummary.availableForWithdrawal}
          activeSupportCount={vendorSupportCounts.activeCount}
          copiedStoreUrl={copiedStoreUrl}
          onNavigate={onNavigate}
          onExitImpersonation={() => {
            setIsImpersonatingStore(false);
            onNavigate('/app/admin/mbite/stores');
          }}
          onCopyStoreUrl={() => copyStoreUrl(activeVendor.storeSlug)}
          onOpenUpgradeModal={() => setShowUpgradeModal(true)}
          onOpenQuickEscrow={() => setQuickEscrowDrawerOpen(true)}
          onSignOut={handleVendorSignOut}
        >
          {toastBanner && (
            <div className="p-3.5 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#065F46] dark:text-[#10B981] text-xs font-semibold flex items-center justify-between gap-3">
              <span>{toastBanner}</span>
              <button
                type="button"
                onClick={() => setToastBanner(null)}
                className="font-mono text-[#059669] dark:text-[#10B981] hover:opacity-75 cursor-pointer px-1"
              >
                ✕
              </button>
            </div>
          )}

          {/* Active RBAC Route Guard (enforced for restricted team roles on disallowed tabs) */}
          {(() => {
            const accessCheck = canRoleAccessMbiteTab(activeTeamRole, dashboardTab);
            if (accessCheck.allowed || dashboardTab === 'team') return null;
            return (
              <div
                data-testid="mbite-rbac-route-guard"
                className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-8 text-center max-w-xl mx-auto space-y-4 shadow-[0_2px_10px_rgba(14,16,21,0.03)]"
              >
                <div className="w-11 h-11 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/25 dark:border-[#4635F5]/35 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                  Role Restricted · {MBITE_TEAM_ROLE_PERMISSIONS[activeTeamRole].label}
                </div>
                <h2 className="text-base font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                  Access Restricted for Your Team Role
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                  {accessCheck.reason}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('/app/dashboard/orders')}
                    className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Go to Orders &amp; Buyer Chats
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTeamRole('owner')}
                    className="px-5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#4635F5]/15 text-[#0E1015] dark:text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Switch Role to Store Owner
                  </button>
                </div>
              </div>
            );
          })()}

          {/* TAB 1: OVERVIEW & ESCROW TREASURY (/mbite/dashboard/analytics) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'analytics' && (
              <MbiteDashboardOverviewTab
                vendor={activeVendor}
                orders={vendorOrders}
                products={vendorProducts}
                walletSummary={activeWalletSummary}
                customDomainConfig={activeCustomDomainConfig}
                clickThroughs={vendorAnalytics.storefrontClickThroughs}
                onNavigate={onNavigate}
                onOpenOrderChat={handleOpenVendorOrderChat}
                onMarkOrderPaid={handleMarkOrderPaid}
                onOpenQuickEscrow={() => setQuickEscrowDrawerOpen(true)}
              />
            )}

          {/* TAB 2: CATALOG & INVENTORY MANAGER (/mbite/dashboard/products) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 5 Cols: Add / Edit Product Form */}
              <form
                onSubmit={handleSaveProductCrud}
                className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-5 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8] block">
                      //catalog_editor
                    </span>
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      {editingProductId ? 'Edit Product in Catalog' : 'Add New Product to Storefront'}
                    </h2>
                  </div>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(null);
                        setProdName('');
                        setProdSku('');
                        setProdImageUrl('');
                      }}
                      className="text-xs font-bold text-[#E11D48] cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oud Mood Elixir 100ml"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">Category</label>
                    <input
                      type="text"
                      value={prodCategory}
                      onChange={(e) => setProdCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">SKU Code</label>
                    <input
                      type="text"
                      placeholder="ZARA-007"
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">Unit Price *</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">Available Stock *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono font-bold text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                    Short Product Description
                  </label>
                  <input
                    type="text"
                    placeholder="Key highlights, sizes or scent notes"
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                  />
                </div>

                {/* Product Fulfillment Type & Variants (Physical vs Digital Mode A / Mode B) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                      Product Fulfillment Type
                    </label>
                    <select
                      aria-label="Product Fulfillment Type"
                      value={prodType}
                      onChange={(e) => setProdType(e.target.value as StandaloneMbiteProductType)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white font-semibold"
                    >
                      <option value="physical">Physical Item (Shipped / Rider)</option>
                      <option value="digital_instant">Mode A: Digital Instant Key / File</option>
                      <option value="digital_milestone">Mode B: Digital Milestone Vault</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                      Variants (Comma-Separated)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 50ml, 100ml, Gold Box"
                      value={prodVariantsInput}
                      onChange={(e) => setProdVariantsInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                {prodType !== 'physical' && (
                  <div className="p-4 rounded-[20px] border border-[#4635F5]/25 dark:border-[#4635F5]/35 bg-lifi-routing-wash space-y-3">
                    <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      {prodType === 'digital_instant'
                        ? '//digital_vault · MODE A · AUTO-DISPENSED LICENSE KEYS'
                        : '//digital_vault · MODE B · WATERMARKED ESCROW DELIVERABLE'}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                          Deliverable File Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. brand-kit-v2.zip"
                          value={prodDigitalFileName}
                          onChange={(e) => setProdDigitalFileName(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-[#0E1015] dark:text-white mb-1">File Size</label>
                        <input
                          type="text"
                          placeholder="e.g. 142 MB"
                          value={prodDigitalFileSize}
                          onChange={(e) => setProdDigitalFileSize(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                        />
                      </div>
                    </div>
                    {prodType === 'digital_instant' && (
                      <div>
                        <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                          License Key Pool (1 per line or comma-separated)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="MB-KEY-901, MB-KEY-902"
                          value={prodLicenseKeysInput}
                          onChange={(e) => setProdLicenseKeysInput(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                    Per-Product Checkout Mode Override
                  </label>
                  <select
                    aria-label="Product Checkout Mode Override"
                    value={prodCheckoutMode}
                    onChange={(e) =>
                      setProdCheckoutMode(e.target.value as MbiteProductCheckoutModeOverride)
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white font-semibold"
                  >
                    <option value="inherit">Inherit Store Default</option>
                    <option value="direct_only">Direct Instant Payment Only (No Escrow)</option>
                    <option value="escrow_only">Mbite Escrow Protected Only</option>
                    <option value="buyer_choice">Let Buyer Choose at Checkout</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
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
                  className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer transition-colors"
                >
                  {editingProductId ? 'Save Product Changes' : 'Add Product to Mbite Store'}
                </button>
              </form>

              {/* Right 7 Cols: Product Catalog CRUD Table */}
              <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Storefront Products ({filteredVendorProducts.length}
                      {catalogSearchQuery.trim() ? ` of ${vendorProducts.length}` : ''})
                    </h2>
                    <span className="font-mono text-xs text-[#4B5563] dark:text-slate-400">
                      mbite.store/{activeVendor.storeSlug}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search storefront products"
                      data-testid="mbite-catalog-search-input"
                      value={catalogSearchQuery}
                      onChange={(e) => setCatalogSearchQuery(e.target.value)}
                      placeholder="Search catalog by product name, SKU, category, or variant..."
                      className="w-full pl-9 pr-9 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white placeholder:text-[#4B5563]/70 dark:placeholder:text-slate-500"
                    />
                    {catalogSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearchQuery('')}
                        aria-label="Clear catalog search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#E5E7EB]/60 dark:hover:bg-[#262938] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                        <th className="py-2.5 px-4">Product</th>
                        <th className="py-2.5 px-4 text-right">Price</th>
                        <th className="py-2.5 px-4 text-center">Stock Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                      {filteredVendorProducts.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 px-4 text-center text-xs text-[#4B5563] dark:text-slate-400">
                            <div className="font-bold text-[#0E1015] dark:text-white">
                              {catalogSearchQuery.trim()
                                ? `No storefront products match "${catalogSearchQuery.trim()}".`
                                : 'No products in your storefront catalog yet.'}
                            </div>
                            {catalogSearchQuery.trim() && (
                              <button
                                type="button"
                                onClick={() => setCatalogSearchQuery('')}
                                className="mt-2.5 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs font-semibold text-[#0E1015] dark:text-white hover:bg-[#E5E7EB]/50 cursor-pointer"
                              >
                                Clear Search
                              </button>
                            )}
                          </td>
                        </tr>
                      ) : (
                        filteredVendorProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              {prod.imageUrl ? (
                                <img
                                  src={prod.imageUrl}
                                  alt={prod.name}
                                  className="w-10 h-10 rounded-xl object-cover border border-[#E5E7EB] dark:border-[#262938] shrink-0"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-center font-mono text-[10px] text-[#4B5563] dark:text-slate-400 shrink-0">
                                  IMG
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="font-bold text-[#0E1015] dark:text-white truncate">{prod.name}</div>
                                <div className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono flex flex-wrap items-center gap-1.5">
                                  <span>
                                    {prod.sku} • {prod.category}
                                  </span>
                                  {prod.productType === 'digital_instant' && (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30">
                                      DIGITAL INSTANT
                                    </span>
                                  )}
                                  {prod.productType === 'digital_milestone' && (
                                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#4635F5]/25 dark:border-[#4635F5]/35">
                                      MILESTONE VAULT
                                    </span>
                                  )}
                                  {prod.checkoutModeOverride &&
                                    prod.checkoutModeOverride !== 'inherit' && (
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                                          prod.checkoutModeOverride === 'direct_only'
                                            ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                            : prod.checkoutModeOverride === 'escrow_only'
                                            ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#4635F5]/25 dark:border-[#4635F5]/35'
                                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                                        }`}
                                      >
                                        {prod.checkoutModeOverride === 'direct_only'
                                          ? 'DIRECT ONLY'
                                          : prod.checkoutModeOverride === 'escrow_only'
                                          ? 'ESCROW ONLY'
                                          : 'BUYER CHOICE'}
                                      </span>
                                    )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-[#0E1015] dark:text-white">
                            {formatCurrency(prod.price, activeVendor.currency)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleProductStockStatus(prod)}
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase cursor-pointer border ${
                                prod.inStock && prod.stock > 0
                                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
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
                                className="p-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(prod.id)}
                                aria-label={`Delete ${prod.name}`}
                                className="p-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 hover:bg-[#FFF1F2] dark:hover:bg-[#E11D48]/15 text-[#E11D48] cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PAYOUT & SETTLEMENT ACCOUNTS (/mbite/dashboard/payments) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'payments' && (
              <MbitePayoutAccountsTab
                vendor={activeVendor}
                onOpenPaymentRails={() => onNavigate('/mbite/dashboard/gateways')}
                onSavePayoutSettings={(updates) => {
                  setVendors((prev) =>
                    prev.map((v) =>
                      v.storeSlug === activeVendor.storeSlug
                        ? {
                            ...v,
                            whatsappPhone: updates.whatsappPhone,
                            bankDetails: updates.bankDetails,
                            ngnPayoutAccounts: updates.ngnPayoutAccounts,
                            internationalPayoutDestination: updates.internationalPayoutDestination,
                            cryptoSettings: updates.cryptoSettings || v.cryptoSettings,
                          }
                        : v
                    )
                  );
                  showToast('✓ Verified payout destination saved & synced to escrow releases!');
                }}
              />
            )}

          {/* TAB 3B: MERCHANT DIRECT PAYMENT GATEWAYS & ESCROW POLICY (/mbite/dashboard/gateways) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'gateways' && (
              <MbitePaymentGatewaysTab
                vendor={activeVendor}
                onSaveDualCheckoutConfig={(nextDualCfg) => {
                  setVendors((prev) =>
                    prev.map((v) =>
                      v.storeSlug === activeVendor.storeSlug
                        ? {
                            ...v,
                            escrowEnabled: nextDualCfg.storeCheckoutMode !== 'direct_only',
                            dualCheckoutConfig: nextDualCfg,
                          }
                        : v
                    )
                  );
                  showToast('✓ Direct payment gateways & checkout mode saved!');
                }}
              />
            )}

          {/* TAB 4: SUPPORT & HELP INBOX (/mbite/dashboard/support & /app/dashboard/support) */}
          {dashboardTab === 'support' && (
            <section
              aria-label="Mbite Merchant Support & Help Center"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left 4 Cols: Ticket List & New Ticket Button */}
              <div className="lg:col-span-4 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs">
                <div className="p-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8] block">
                      //support_inbox
                    </span>
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Support &amp; Help Center
                    </h2>
                    <p className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                      Direct line to Mbite Super Admin Team
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewTicketForm(true)}
                    className="px-3.5 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Chat</span>
                  </button>
                </div>

                <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] max-h-[540px] overflow-y-auto">
                  {vendorSupportTickets.length === 0 ? (
                    <div className="p-8 text-center space-y-2">
                      <MessageSquare className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                      <div className="text-xs font-bold text-[#0E1015] dark:text-white">
                        No support chats yet
                      </div>
                      <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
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
                              ? 'bg-[#EEF0FF]/70 dark:bg-[#4635F5]/10 border-l-4 border-l-[#4635F5]'
                              : 'hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {ticket.unreadByMerchant && (
                                <span
                                  className="w-2 h-2 rounded-full bg-[#4635F5] shrink-0"
                                  title="New reply from Mbite Support"
                                />
                              )}
                              <span className="font-mono text-[11px] font-bold text-[#4B5563] dark:text-slate-400">
                                #{ticket.ticketRef}
                              </span>
                              <span className="font-mono text-[10px] text-slate-400 truncate">
                                • {ticket.category}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase shrink-0 border ${
                                ticket.status === 'Open'
                                  ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                                  : ticket.status === 'In Progress'
                                  ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                  : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                              }`}
                            >
                              {ticket.status}
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-[#0E1015] dark:text-white line-clamp-1">
                            {ticket.subject}
                          </div>
                          <div className="text-[11px] text-[#4B5563] dark:text-slate-400 line-clamp-1">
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
                    className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-4 shadow-xs text-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                      <div>
                        <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                          //merchant_help_desk
                        </span>
                        <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                          Start a New Support Request
                        </h3>
                      </div>
                      {activeMerchantTicket && (
                        <button
                          type="button"
                          onClick={() => setShowNewTicketForm(false)}
                          className="px-3 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] text-xs font-bold text-[#4B5563] dark:text-slate-300 hover:text-[#0E1015] dark:hover:text-white cursor-pointer"
                        >
                          Back to Active Thread
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                          Topic / Subject *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Custom domain DNS check or payout question"
                          value={newTicketSubject}
                          onChange={(e) => setNewTicketSubject(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">Category</label>
                        <select
                          value={newTicketCategory}
                          onChange={(e) =>
                            setNewTicketCategory(e.target.value as MbiteSupportCategory)
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-bold text-[#0E1015] dark:text-white"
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
                      <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                        How can the Mbite team help you? *
                      </label>
                      <textarea
                        rows={4}
                        required
                        placeholder="Describe your question or issue clearly..."
                        value={newTicketMessage}
                        onChange={(e) => setNewTicketMessage(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                        Store: mbite.store/{activeVendor.storeSlug} • {activePlanTier} Plan
                      </span>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold inline-flex items-center gap-2 cursor-pointer transition"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Support Chat</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs flex flex-col">
                    {/* Ticket Conversation Header */}
                    <div className="p-4 sm:p-5 bg-lifi-wash border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015]">
                            #{activeMerchantTicket.ticketRef}
                          </span>
                          <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300">
                            {activeMerchantTicket.category}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border ${
                              activeMerchantTicket.status === 'Open'
                                ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                                : activeMerchantTicket.status === 'In Progress'
                                ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                            }`}
                          >
                            {activeMerchantTicket.status}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                          {activeMerchantTicket.subject}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onNavigate('/app/admin/support')}
                          className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white text-[11px] font-mono font-bold cursor-pointer"
                          title="Inspect Super Admin Inbox View"
                        >
                          Super Admin Inbox →
                        </button>
                      </div>
                    </div>

                    {/* Message Feed */}
                    <div className="p-5 space-y-4 bg-[#F8F9FC] dark:bg-[#0E1015] min-h-[300px] max-h-[420px] overflow-y-auto">
                      {activeMerchantTicket.messages.map((msg) => {
                        const isMerchant = msg.senderRole === 'merchant';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMerchant ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed border ${
                                isMerchant
                                  ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                  : 'bg-white dark:bg-[#151823] text-[#0E1015] dark:text-slate-100 border-[#E5E7EB] dark:border-[#262938]'
                              }`}
                            >
                              <div
                                className={`flex items-center gap-2 mb-1 font-mono text-[10px] font-bold ${
                                  isMerchant ? 'text-indigo-100' : 'text-[#4635F5] dark:text-[#818CF8]'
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
                      className="p-4 bg-white dark:bg-[#151823] border-t border-[#E5E7EB] dark:border-[#262938] flex flex-col sm:flex-row gap-3"
                    >
                      <input
                        type="text"
                        aria-label="Type a message to Mbite Support"
                        placeholder="Type your reply to the Mbite support team..."
                        value={merchantReplyText}
                        onChange={(e) => setMerchantReplyText(e.target.value)}
                        className="flex-1 px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white font-medium"
                      />
                      <button
                        type="submit"
                        disabled={!merchantReplyText.trim()}
                        className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition shrink-0"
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
                <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
                    Total Initiated Orders
                  </span>
                  <div className="font-mono text-2xl font-black text-[#0E1015] dark:text-white tabular-nums">
                    {vendorOrders.length}
                  </div>
                  <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
                    Logged across WhatsApp storefront checkouts
                  </span>
                </div>

                <div className="bg-lifi-routing-wash rounded-[20px] border border-[#C7D2FE] dark:border-[#4635F5]/30 p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    Pending WhatsApp Transfers
                  </span>
                  <div className="font-mono text-2xl font-black text-[#4635F5] dark:text-[#818CF8] tabular-nums">
                    {pendingRecoveryCount}
                  </div>
                  <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
                    Abandoned / awaiting buyer transfer proof
                  </span>
                </div>

                <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1">
                  <span className="text-[11px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
                    Recoverable Order Value
                  </span>
                  <div className="font-mono text-2xl font-black text-[#059669] dark:text-[#10B981] tabular-nums">
                    {formatCurrency(vendorAnalytics.pendingCustomerPayments, activeVendor.currency)}
                  </div>
                  <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
                    Ready for 1-click WhatsApp follow-up
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8] block">
                      //orders_hub
                    </span>
                    <h2 className="text-sm font-extrabold tracking-tight text-[#0E1015] dark:text-white">
                      Orders, Bike Rider Dispatch &amp; Cart Recovery
                    </h2>
                    <p className="text-xs text-[#4B5563] dark:text-slate-400">
                      Assign tokenized No-App Rider Links to <span className="font-mono font-bold text-[#4635F5] dark:text-[#818CF8]">ESCROW_FUNDED</span> orders for instant 4-digit PIN settlement, or follow up on pending bags in 1 click.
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
                        className="pl-8 pr-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                      />
                    </div>
                    {(['all', 'pending', 'escrow_held', 'paid', 'chats'] as const).map((filterKey) => (
                      <button
                        key={filterKey}
                        type="button"
                        onClick={() => setOrderRecoveryFilter(filterKey)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                          orderRecoveryFilter === filterKey
                            ? 'bg-[#4635F5] text-white'
                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300 hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235]'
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

                <div data-testid="merchant-orders-table-scroll" className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                        <th className="py-2.5 px-3">Order Ref</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3">Items &amp; Channel</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                        <th className="py-2.5 px-3 text-center">Status</th>
                        <th className="py-2.5 px-3 text-right">Recovery &amp; Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                      {filteredVendorOrders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs text-[#4B5563] dark:text-slate-400">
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
                              <tr className="hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235]/40 align-top">
                                <td className="py-3 px-3 font-mono font-bold text-[#0E1015] dark:text-white whitespace-nowrap">
                                  <div>#{ord.orderRef}</div>
                                  {ord.reminderSentAt && (
                                    <div className="text-[10px] text-[#10B981] flex items-center gap-1 mt-0.5">
                                      <Clock className="w-3 h-3" />
                                      <span>Reminded {ord.reminderSentAt}</span>
                                    </div>
                                  )}
                                  {ord.escrowProtected && (
                                    <div className="text-[10px] text-[#4635F5] dark:text-[#818CF8] flex items-center gap-1 mt-0.5">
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
                                <td className="py-3 px-3 max-w-[155px]">
                                  <div className="font-bold text-[#0E1015] dark:text-white truncate">{ord.buyerName}</div>
                                  <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                                    {ord.buyerPhone}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-[#4B5563] dark:text-slate-300 max-w-[300px]">
                                  <div className="font-medium text-[#0E1015] dark:text-slate-100 line-clamp-1">
                                    {ord.items.map((i) => `${i.product.name} (x${i.quantity})`).join(', ')}
                                  </div>
                                  <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 mt-0.5 truncate">
                                    {ord.virtualAccountBank || ord.paymentMethod || 'Direct Bank Transfer'}
                                    {ord.deliveryZoneName ? ` • ${ord.deliveryZoneName}` : ''}
                                    {ord.nibssSessionId ? ` • Ref ${ord.nibssSessionId.slice(-8)}` : ''}
                                  </div>
                                  {ord.isGift && (
                                    <div
                                      data-testid={`merchant-gift-note-banner-${ord.orderRef}`}
                                      className="mt-2 p-2.5 rounded-2xl border border-[#C7D2FE] dark:border-[#4635F5]/30 bg-[#EEF0FF]/70 dark:bg-[#4635F5]/10 space-y-1"
                                    >
                                      <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                                        <Gift className="w-3.5 h-3.5 shrink-0" />
                                        <span>GIFT ORDER · PRINTED GIFT CARD NOTE</span>
                                      </div>
                                      <p className="text-[11px] font-medium text-[#0E1015] dark:text-white italic leading-snug">
                                        &ldquo;{ord.giftNote || 'Gift order — omit price on printed packing slip.'}&rdquo;
                                      </p>
                                      <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-300">
                                        Recipient: {ord.recipientName || ord.buyerName} ({ord.recipientPhone || ord.buyerPhone}) · PIN →{' '}
                                        {ord.pinRouting === 'payer' ? 'Payer' : 'Recipient'}
                                      </div>
                                    </div>
                                  )}
                                  {ord.riderDispatch && (
                                    <div className="mt-2 p-2.5 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1.5 max-w-md">
                                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                                        <span className="font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1">
                                          <Truck className="w-3 h-3 text-[#4635F5] dark:text-[#818CF8]" />
                                          <span>
                                            Rider: {ord.riderDispatch.riderName} ({ord.riderDispatch.riderPhone})
                                          </span>
                                        </span>
                                        <span className="text-[#10B981] font-bold">
                                          {ord.riderDispatch.deliveredAt
                                            ? '● PIN VERIFIED'
                                            : ord.riderDispatch.pickedUpAt
                                            ? '● IN_TRANSIT'
                                            : '● LINK READY'}
                                        </span>
                                      </div>
                                      <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] truncate">
                                        {ord.riderDispatch.dispatchUrl}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard
                                              ?.writeText(ord.riderDispatch!.dispatchUrl)
                                              .catch(() => {});
                                            setCopiedDispatchToken(ord.riderDispatch!.dispatchToken);
                                            setTimeout(() => setCopiedDispatchToken(null), 2000);
                                          }}
                                          className="px-2.5 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] font-mono text-[10px] font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          {copiedDispatchToken === ord.riderDispatch.dispatchToken ? (
                                            <>
                                              <Check className="w-3 h-3 text-[#10B981]" />
                                              <span>Copied</span>
                                            </>
                                          ) : (
                                            <>
                                              <Copy className="w-3 h-3" />
                                              <span>Copy Link</span>
                                            </>
                                          )}
                                        </button>
                                        <a
                                          href={buildRiderWhatsAppDispatchUrl({
                                            riderName: ord.riderDispatch.riderName,
                                            riderPhone: ord.riderDispatch.riderPhone,
                                            orderRef: ord.orderRef,
                                            storeName: activeVendor.storeName,
                                            recipientName: ord.recipientName || ord.buyerName,
                                            deliveryAddress: ord.recipientAddress || ord.deliveryAddress,
                                            dispatchUrl: ord.riderDispatch.dispatchUrl,
                                            isGift: ord.isGift,
                                          })}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="px-2.5 py-1 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-mono text-[10px] font-bold inline-flex items-center gap-1"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          <span>Send via WhatsApp</span>
                                        </a>
                                        <button
                                          type="button"
                                          data-testid={`open-rider-portal-${ord.orderRef}`}
                                          onClick={() =>
                                            onNavigate(`/dispatch/${ord.riderDispatch!.dispatchToken}`)
                                          }
                                          className="px-2.5 py-1 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <ExternalLink className="w-3 h-3" />
                                          <span>Open Rider Link</span>
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                  {!ord.riderDispatch &&
                                    (ord.courierName || ord.trackingWaybill || ord.dispatchReceiptRef) && (
                                      <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] font-semibold mt-1 flex flex-wrap items-center gap-1.5">
                                        <Truck className="w-3 h-3" />
                                        <span>
                                          {ord.courierName || 'Courier'} • Waybill:{' '}
                                          {ord.trackingWaybill || 'Logged'}
                                          {ord.dispatchReceiptRef
                                            ? ` • Receipt: ${ord.dispatchReceiptRef}`
                                            : ''}
                                        </span>
                                      </div>
                                    )}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-extrabold text-[#0E1015] dark:text-white tabular-nums whitespace-nowrap">
                                  {formatCurrency(ord.totalAmount, orderCurrency)}
                                </td>
                                <td className="py-3 px-3 text-center whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold border inline-flex items-center gap-1 ${
                                      ord.paymentStatus === 'paid'
                                        ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                        : isEscrowFrozen
                                        ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                                        : isEscrowRefunded
                                        ? 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
                                        : isEscrowHeld
                                        ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                        : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                                    }`}
                                  >
                                    {ord.paymentStatus === 'paid'
                                      ? ord.escrowProtected
                                        ? '● DELIVERED & RELEASED'
                                        : 'PAID'
                                      : isEscrowFrozen
                                      ? '● ESCROW FROZEN'
                                      : isEscrowRefunded
                                      ? 'REFUNDED'
                                      : isEscrowHeld
                                      ? ord.fulfillmentStatus === 'dispatched'
                                        ? '● IN_TRANSIT'
                                        : '● ESCROW_FUNDED'
                                      : ord.paymentStatus === 'Pending WhatsApp Transfer'
                                      ? 'PENDING TRANSFER'
                                      : 'PENDING PAYMENT'}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[185px] max-w-[260px] ml-auto">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenVendorOrderChat(ord.id)}
                                      aria-label={`Order Chat for #${ord.orderRef}`}
                                      className={`px-2.5 py-1.5 rounded-full border font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                                        ord.unreadByVendor
                                          ? 'border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                                          : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white'
                                      }`}
                                    >
                                      <MessageSquare className="w-3 h-3 text-[#10B981]" />
                                      <span>
                                        Chat ({ord.orderMessages?.length || 0})
                                        {ord.unreadByVendor ? ' · New' : ''}
                                      </span>
                                    </button>
                                    {(isEscrowHeld || isEscrowFrozen || ord.escrowProtected) && (
                                      <button
                                        type="button"
                                        data-testid={`assign-rider-toggle-${ord.orderRef}`}
                                        onClick={() => {
                                          if (isDispatchFormOpen) {
                                            setInlineDispatchOrderId(null);
                                          } else {
                                            setInlineDispatchOrderId(ord.id);
                                            setRiderNameInput(ord.riderDispatch?.riderName || '');
                                            setRiderPhoneInput(ord.riderDispatch?.riderPhone || '');
                                            setInlineCourierInput(
                                              ord.courierName || 'DHL Express Nigeria'
                                            );
                                            setInlineWaybillInput(ord.trackingWaybill || '');
                                            setInlineReceiptInput(ord.dispatchReceiptRef || '');
                                          }
                                        }}
                                        className="px-2.5 py-1.5 rounded-full border border-[#C7D2FE] dark:border-[#4635F5]/30 bg-[#EEF0FF] dark:bg-[#4635F5]/15 hover:bg-[#E0E7FF] dark:hover:bg-[#4635F5]/25 text-[#4635F5] dark:text-[#818CF8] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                                      >
                                        <Truck className="w-3 h-3" />
                                        <span>
                                          {ord.riderDispatch ? 'Manage Rider' : 'Assign Bike Rider'}
                                        </span>
                                      </button>
                                    )}
                                    {isEscrowHeld && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleReleaseEscrowFunds(ord.id)}
                                          className="px-3 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                                        >
                                          <CheckCircle2 className="w-3 h-3 text-[#6EE7B7]" />
                                          <span>Release Funds</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleFlagEscrowDispute(ord.id)}
                                          className="px-2.5 py-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 hover:bg-[#FFE4E6] text-[#E11D48] font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                        >
                                          Dispute
                                        </button>
                                      </>
                                    )}
                                    {isPending && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleTriggerWhatsAppReminder(ord)}
                                          className="px-3 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                                        >
                                          <MessageCircle className="w-3 h-3" />
                                          <span>WhatsApp Reminder</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleMarkOrderPaid(ord.id)}
                                          className="px-2.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white font-bold text-[11px] cursor-pointer whitespace-nowrap"
                                        >
                                          Mark Paid
                                        </button>
                                      </>
                                    )}
                                    {!isPending && !isEscrowHeld && !isEscrowFrozen && (
                                      <span className="font-mono text-[10px] text-[#059669] dark:text-[#10B981] font-bold whitespace-nowrap">
                                        {isEscrowRefunded ? 'Refunded' : '✓ Settled / Completed'}
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                              {isDispatchFormOpen && (
                                <tr className="bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938]">
                                  <td colSpan={6} className="px-4 py-4 space-y-4">
                                    {/* Assign Independent Bike Rider (Tokenized No-App Web-Link) */}
                                    <form
                                      data-testid={`assign-bike-rider-form-${ord.orderRef}`}
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        handleAssignIndependentBikeRider(ord);
                                      }}
                                      className="p-4 rounded-2xl bg-white dark:bg-[#151823] border border-[#C7D2FE] dark:border-[#4635F5]/30 space-y-3"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                          <Truck className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                                          <span className="text-xs font-extrabold tracking-tight text-[#0E1015] dark:text-white">
                                            Assign Independent Bike Rider (No-App Web-Link)
                                          </span>
                                        </div>
                                        <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                                          ZERO LOGIN · 4-DIGIT PIN RELEASE
                                        </span>
                                      </div>

                                      <div className="flex flex-wrap items-end gap-2.5 text-xs">
                                        <div className="min-w-[180px] flex-1">
                                          <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                            Rider Name *
                                          </label>
                                          <input
                                            type="text"
                                            required
                                            data-testid="assign-rider-name-input"
                                            value={riderNameInput}
                                            onChange={(e) => setRiderNameInput(e.target.value)}
                                            placeholder="e.g. Tunde Express Bike"
                                            className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                                          />
                                        </div>
                                        <div className="min-w-[190px] flex-1">
                                          <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                            Rider WhatsApp / SMS Phone *
                                          </label>
                                          <input
                                            type="text"
                                            required
                                            data-testid="assign-rider-phone-input"
                                            value={riderPhoneInput}
                                            onChange={(e) => setRiderPhoneInput(e.target.value)}
                                            placeholder="e.g. 0809 551 0921"
                                            className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-[#0E1015] dark:text-white"
                                          />
                                        </div>
                                        <button
                                          type="submit"
                                          data-testid="generate-rider-link-btn"
                                          disabled={riderDispatchBusy}
                                          className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-50 text-white font-bold cursor-pointer whitespace-nowrap"
                                        >
                                          {riderDispatchBusy
                                            ? 'Generating Link...'
                                            : 'Generate Tokenized Rider Web-Link →'}
                                        </button>
                                      </div>
                                    </form>

                                    {/* Interstate Courier Waybill Fallback */}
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
                                      className="flex flex-wrap items-end gap-2.5 text-xs pt-2 border-t border-[#E5E7EB] dark:border-[#262938]"
                                    >
                                      <div className="min-w-[160px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                          Interstate Courier Partner
                                        </label>
                                        <input
                                          type="text"
                                          value={inlineCourierInput}
                                          onChange={(e) => setInlineCourierInput(e.target.value)}
                                          placeholder="e.g. GIG Logistics / DHL"
                                          className="w-full px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[#0E1015] dark:text-white"
                                        />
                                      </div>
                                      <div className="min-w-[160px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                          Tracking Waybill #
                                        </label>
                                        <input
                                          type="text"
                                          required
                                          value={inlineWaybillInput}
                                          onChange={(e) => setInlineWaybillInput(e.target.value)}
                                          placeholder="e.g. GIG-LAG-992014"
                                          className="w-full px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                                        />
                                      </div>
                                      <div className="min-w-[150px] flex-1">
                                        <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                          Dispatch Receipt Ref
                                        </label>
                                        <input
                                          type="text"
                                          value={inlineReceiptInput}
                                          onChange={(e) => setInlineReceiptInput(e.target.value)}
                                          placeholder="e.g. RCP-DISPATCH-894"
                                          className="w-full px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                                        />
                                      </div>
                                      <button
                                        type="submit"
                                        className="px-4 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white font-bold cursor-pointer"
                                      >
                                        Save Waybill
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setInlineDispatchOrderId(null)}
                                        className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-400 font-bold cursor-pointer"
                                      >
                                        Close
                                      </button>
                                    </form>

                                    {/* Pre-Shipment Proof & Serial/IMEI Lock */}
                                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-2.5 text-xs">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                                          PRE-SHIPMENT PROOF &amp; DEVICE SERIAL LOCK
                                        </span>
                                        {ord.preShipmentProof && (
                                          <span className="font-mono text-[10px] font-bold text-[#059669] dark:text-[#10B981]">
                                            ✓ Proof Saved ({ord.preShipmentProof.uploadedAt})
                                          </span>
                                        )}
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <div>
                                          <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                            Optional 15-Digit IMEI / Serial
                                          </label>
                                          <input
                                            type="text"
                                            value={inlineImeiInput}
                                            onChange={(e) => {
                                              setInlineImeiInput(e.target.value);
                                              if (inlineProofError) setInlineProofError(null);
                                            }}
                                            placeholder="e.g. 358240051111110"
                                            className="w-full px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                                          />
                                        </div>
                                        <div>
                                          <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                                            Sealed Parcel Photo Ref
                                          </label>
                                          <input
                                            type="text"
                                            value={inlineProofPhotoInput}
                                            onChange={(e) => {
                                              setInlineProofPhotoInput(e.target.value);
                                              if (inlineProofError) setInlineProofError(null);
                                            }}
                                            placeholder="e.g. parcel-sealed-1.jpg"
                                            className="w-full px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                                          />
                                        </div>
                                        <div className="flex items-end">
                                          <button
                                            type="button"
                                            onClick={() => handleSavePreShipmentProof(ord)}
                                            className="w-full px-3.5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer"
                                          >
                                            Lock Pre-Shipment Proof
                                          </button>
                                        </div>
                                      </div>
                                      {inlineProofError && (
                                        <div className="text-[11px] font-semibold text-[#E11D48]">
                                          {inlineProofError}
                                        </div>
                                      )}
                                    </div>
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'settings' && (
            <section aria-label="Currency and Crypto Settings" className="max-w-3xl space-y-6">
              <form
                onSubmit={handleSaveCurrencyCryptoSettings}
                className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-6 text-xs shadow-xs"
              >
                <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      //cross_border_rails
                    </span>
                    <h2 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                      Currency &amp; Crypto Payment Settings
                    </h2>
                    <p className="text-xs text-[#4B5563] dark:text-slate-400">
                      Enable international buyers to switch fiat currencies and pay via USDT/USDC or Mobile Money.
                    </p>
                  </div>
                </div>

                {/* Accepted Fiat Currencies */}
                <div className="space-y-3">
                  <div className="font-bold text-[#0E1015] dark:text-white">
                    Accepted Storefront Fiat Currencies
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        { code: 'NGN', label: 'NGN (Nigerian Naira)', rateHint: 'Nigeria Buyers' },
                        { code: 'GHS', label: 'GHS (GH₵ Cedi)', rateHint: 'Ghana Buyers' },
                        { code: 'KES', label: 'KES (KSh)', rateHint: 'Kenya Buyers' },
                        { code: 'USD', label: 'USD ($ Dollar)', rateHint: 'Diaspora / Global' },
                      ] as const
                    ).map((item) => {
                      const checked = cfgCurrencies.includes(item.code);
                      return (
                        <label
                          key={item.code}
                          className={`p-3 rounded-2xl border cursor-pointer flex items-start gap-2.5 transition ${
                            checked
                              ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15'
                              : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleAcceptedCurrency(item.code)}
                            className="mt-0.5 accent-[#4635F5]"
                          />
                          <div>
                            <div className="font-mono font-extrabold text-[#0E1015] dark:text-white">
                              {item.label}
                            </div>
                            <div className="text-[10px] text-[#4B5563] dark:text-slate-400">{item.rateHint}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Money Details */}
                <div className="space-y-3 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <div className="flex items-center gap-2 font-bold text-[#0E1015] dark:text-white">
                    <Smartphone className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                    <span>Mobile Money Collection Details (MoMo / M-Pesa)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">Provider</label>
                      <input
                        type="text"
                        value={cfgMomoProvider}
                        onChange={(e) => setCfgMomoProvider(e.target.value)}
                        placeholder="MTN MoMo / M-Pesa"
                        className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] text-[#0E1015] dark:text-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">MoMo Number</label>
                      <input
                        type="text"
                        value={cfgMomoNumber}
                        onChange={(e) => setCfgMomoNumber(e.target.value)}
                        placeholder="+233 24 000 1122"
                        className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">Registered Name</label>
                      <input
                        type="text"
                        value={cfgMomoName}
                        onChange={(e) => setCfgMomoName(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-mono uppercase text-[#0E1015] dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* USDT / USDC Stablecoin Settings */}
                <div className="space-y-4 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                      <div>
                        <div className="font-bold text-[#0E1015] dark:text-white">
                          USDT / USDC Stablecoin Payment Option
                        </div>
                        <div className="text-[11px] text-[#4B5563] dark:text-slate-400">
                          Display your verified TRC20 / ERC20 wallet address at storefront checkout.
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] cursor-pointer font-bold text-[#0E1015] dark:text-white">
                      <input
                        type="checkbox"
                        checked={cfgCryptoEnabled}
                        onChange={(e) => setCfgCryptoEnabled(e.target.checked)}
                        className="accent-[#4635F5]"
                      />
                      <span>{cfgCryptoEnabled ? 'Enabled on Checkout' : 'Disabled'}</span>
                    </label>
                  </div>

                  {cfgCryptoEnabled && (
                    <div className="space-y-3 bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] rounded-2xl p-4">
                      <div>
                        <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                          Preferred Default Network
                        </label>
                        <div className="inline-flex rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-0.5">
                          {(['TRC20', 'ERC20'] as const).map((net) => (
                            <button
                              key={net}
                              type="button"
                              onClick={() => setCfgPreferredNetwork(net)}
                              className={`px-3.5 py-1 rounded-full font-mono text-xs font-bold cursor-pointer ${
                                cfgPreferredNetwork === net
                                  ? 'bg-[#4635F5] text-white'
                                  : 'text-[#4B5563] dark:text-slate-400'
                              }`}
                            >
                              {net}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                          USDT / USDC TRC20 (Tron) Wallet Address
                        </label>
                        <input
                          type="text"
                          value={cfgTrc20Address}
                          onChange={(e) => setCfgTrc20Address(e.target.value)}
                          placeholder="TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                          USDT / USDC ERC20 (Ethereum) Wallet Address
                        </label>
                        <input
                          type="text"
                          value={cfgErc20Address}
                          onChange={(e) => setCfgErc20Address(e.target.value)}
                          placeholder="0x71C7656EC7ab88b098defB751B7401B5f6d8976F"
                          className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex items-center justify-end">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer transition"
                  >
                    Save Currency &amp; Crypto Settings
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* TAB 7: SMART DELIVERY FEE CALCULATOR & ZONE MANAGER (/mbite/dashboard/delivery & /app/dashboard/delivery) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'delivery' && (
            <section
              aria-label="Delivery Zone Manager"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              <form
                onSubmit={handleSaveDeliveryZone}
                className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4 text-xs shadow-xs"
              >
                <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      //shipping_engine
                    </span>
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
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
                      className="text-xs font-bold text-[#E11D48] cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">Zone Name *</label>
                  <input
                    type="text"
                    required
                    value={zoneNameInput}
                    onChange={(e) => setZoneNameInput(e.target.value)}
                    placeholder="e.g. Zone 4: Express Airport Dispatch"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] text-[#0E1015] dark:text-white font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                    Coverage / Dispatch ETA Note
                  </label>
                  <input
                    type="text"
                    value={zoneDescInput}
                    onChange={(e) => setZoneDescInput(e.target.value)}
                    placeholder="e.g. Same-day rider within 3 hours"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] text-[#0E1015] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                    Flat Delivery Rate ({activeVendor.currency || 'NGN'}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={zoneRateInput}
                    onChange={(e) => setZoneRateInput(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-mono font-bold text-[#0E1015] dark:text-white"
                  />
                </div>

                <label className="flex items-center gap-2 font-bold text-[#0E1015] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zoneActiveInput}
                    onChange={(e) => setZoneActiveInput(e.target.checked)}
                    className="accent-[#4635F5]"
                  />
                  <span>Active on public storefront checkout</span>
                </label>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer transition"
                >
                  {editingZoneId ? 'Save Zone Changes' : 'Add Delivery Zone'}
                </button>
              </form>

              <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Configured Delivery Zones ({(activeVendor.deliveryZones || []).length})
                    </h2>
                    <p className="text-xs text-[#4B5563] dark:text-slate-400">
                      Buyers pick a zone at checkout; fees auto-calculate and append to WhatsApp summaries.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                        <th className="py-2.5 px-4">Delivery Zone</th>
                        <th className="py-2.5 px-4 text-right">Flat Rate</th>
                        <th className="py-2.5 px-4 text-center">Status</th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                      {(activeVendor.deliveryZones || []).map((zone) => (
                        <tr key={zone.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235]/40">
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#0E1015] dark:text-white">{zone.name}</div>
                            <div className="text-[11px] text-[#4B5563] dark:text-slate-400">{zone.description}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-extrabold text-[#0E1015] dark:text-white tabular-nums whitespace-nowrap">
                            {formatCurrency(zone.flatRate, activeVendor.currency)}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleZoneActive(zone.id)}
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border cursor-pointer ${
                                zone.isActive
                                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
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
                                className="p-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#4B5563] dark:text-slate-300 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${zone.name}`}
                                onClick={() => handleDeleteZone(zone.id)}
                                className="p-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 hover:bg-[#FFF1F2] dark:hover:bg-[#E11D48]/15 text-[#E11D48] cursor-pointer"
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'marketing' && (
            <section aria-label="Marketing and Discount Coupons" className="space-y-6">
              {/* Top Card: Flash Sale Announcement Ticker Banner */}
              <form
                onSubmit={handleSaveMarketingBanner}
                className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4 text-xs shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                    <div>
                      <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                        Top Ticker Flash Sale Announcement Banner
                      </h2>
                      <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                        Renders cleanly at the top of mbite.store/{activeVendor.storeSlug} to drive instant promo code conversions.
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] cursor-pointer font-bold text-[#0E1015] dark:text-white">
                    <input
                      type="checkbox"
                      checked={mktBannerEnabled}
                      onChange={(e) => setMktBannerEnabled(e.target.checked)}
                      className="accent-[#4635F5]"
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
                    className="flex-1 px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer whitespace-nowrap"
                  >
                    Save Announcement Banner
                  </button>
                </div>

                {mktBannerEnabled && mktBannerText.trim() && (
                  <div className="rounded-full bg-[#0E1015] dark:bg-[#4635F5]/20 text-white px-4 py-2 text-center font-bold text-xs border border-[#262938] dark:border-[#4635F5]/40">
                    {mktBannerText}
                  </div>
                )}
              </form>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Create Coupon Form */}
                <form
                  onSubmit={handleCreateCoupon}
                  className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-4 text-xs shadow-xs"
                >
                  <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                    <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      //promo_builder
                    </span>
                    <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Create Digital Discount Coupon
                    </h3>
                  </div>

                  <div>
                    <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">Coupon Code *</label>
                    <input
                      type="text"
                      required
                      value={cpnCodeInput}
                      onChange={(e) => setCpnCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. DETTY20 or VIP5000"
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] font-mono font-bold uppercase text-[#0E1015] dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">Discount Type</label>
                      <select
                        value={cpnTypeInput}
                        onChange={(e) =>
                          setCpnTypeInput(e.target.value as StandaloneMbiteCouponType)
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-bold text-[#0E1015] dark:text-white"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed Amount ({activeVendor.currency})</option>
                        <option value="free_shipping">Free Delivery</option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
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
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-white disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-[#4B5563] dark:text-slate-300 mb-1">
                      Minimum Order Subtotal ({activeVendor.currency})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={cpnMinOrderInput}
                      onChange={(e) => setCpnMinOrderInput(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer transition"
                  >
                    Publish Coupon Code
                  </button>
                </form>

                {/* Coupons List Table */}
                <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shadow-xs">
                  <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Storefront Discount Coupons (
                      {(activeVendor.marketingConfig?.coupons || []).length})
                    </h3>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                          <th className="py-2.5 px-4">Code</th>
                          <th className="py-2.5 px-4">Reward Rule</th>
                          <th className="py-2.5 px-4 text-center">Redemptions</th>
                          <th className="py-2.5 px-4 text-center">Status</th>
                          <th className="py-2.5 px-4 text-right">Delete</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                        {(activeVendor.marketingConfig?.coupons || []).map((cpn) => (
                          <tr key={cpn.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235]/40">
                            <td className="py-3 px-4 font-mono font-black text-[#0E1015] dark:text-white">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8]">
                                <Tag className="w-3 h-3" />
                                {cpn.code}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[#0E1015] dark:text-slate-200 font-semibold">
                              {cpn.type === 'percentage'
                                ? `${cpn.value}% Off Subtotal`
                                : cpn.type === 'fixed'
                                ? `${formatCurrency(cpn.value, activeVendor.currency)} Off`
                                : 'Free Delivery Zone Fee'}
                              {cpn.minOrderAmount && cpn.minOrderAmount > 0 ? (
                                <span className="block font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                                  Min order: {formatCurrency(cpn.minOrderAmount, activeVendor.currency)}
                                </span>
                              ) : null}
                            </td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-[#0E1015] dark:text-slate-200 tabular-nums">
                              {cpn.usageCount}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <button
                                type="button"
                                onClick={() => handleToggleCoupon(cpn.id)}
                                className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border cursor-pointer ${
                                  cpn.isActive
                                    ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                    : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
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
                                className="p-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 hover:bg-[#FFF1F2] dark:hover:bg-[#E11D48]/15 text-[#E11D48] cursor-pointer"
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'customers' && (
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'escrow' && (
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'branding' && (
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
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'social' && (
              <MbiteSocialSyncTab
                vendor={activeVendor}
                products={vendorProducts}
                onTestAutocartUrl={(localPreviewPath) => onNavigate(localPreviewPath)}
                onNotify={showToast}
              />
            )}

          {/* TAB 13: CUSTOM DOMAIN CONNECTION (/app/dashboard/settings/domain) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'domain' && (
              <MbiteCustomDomainTab
                vendor={activeVendor}
                domainConfig={
                  customDomainsBySlug[activeVendor.storeSlug] ||
                  createDefaultCustomDomainConfig(activeVendor.customDomainRequest?.domain)
                }
                onUpdateDomainConfig={(nextDomainCfg) => {
                  setCustomDomainsBySlug((prev) => ({
                    ...prev,
                    [activeVendor.storeSlug]: nextDomainCfg,
                  }));
                }}
                onOpenStorefront={() => onNavigate(`/store/${activeVendor.storeSlug}`)}
                onNotify={showToast}
              />
            )}

          {/* TAB 14: TEAM INVITES, ACCESS & RBAC PERMISSIONS (/app/dashboard/settings/team) */}
          {dashboardTab === 'team' && (
            <MbiteTeamAccessTab
              vendor={activeVendor}
              teamMembers={teamMembers}
              setTeamMembers={setTeamMembers}
              activeTeamRole={activeTeamRole}
              onChangeActiveTeamRole={(nextRole) => {
                setActiveTeamRole(nextRole);
                showToast(
                  `Switched active dashboard preview role to ${MBITE_TEAM_ROLE_PERMISSIONS[nextRole].label}.`
                );
              }}
              onNotify={showToast}
            />
          )}

          {/* TAB 15: VENDOR IN-APP ESCROW WALLET (/app/dashboard/wallet) */}
          {canRoleAccessMbiteTab(activeTeamRole, dashboardTab).allowed &&
            dashboardTab === 'wallet' && (
              <MbiteEscrowWalletTab
                vendor={activeVendor}
                orders={orders}
                activeTeamRole={activeTeamRole}
                payoutDestination={
                  payoutDestinationsBySlug[activeVendor.storeSlug] ||
                  buildDefaultPayoutDestination(activeVendor)
                }
                onSavePayoutDestination={(nextDest) => {
                  setPayoutDestinationsBySlug((prev) => ({
                    ...prev,
                    [activeVendor.storeSlug]: nextDest,
                  }));
                }}
                payoutRequests={payoutRequests}
                onSubmitPayoutRequest={(req) => {
                  setPayoutRequests((prev) => [req, ...prev]);
                }}
                platformPayoutConfig={platformPayoutConfig}
                onOpenSuperAdminPayouts={() => onNavigate('/app/admin/payouts')}
                onNotify={showToast}
              />
            )}
        </MbiteDashboardWorkspaceShell>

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
            className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-lg w-full overflow-hidden">
              <div className="px-5 py-4 bg-lifi-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 flex items-center justify-center">
                    <MessageCircle className="w-4 h-4 text-[#059669] dark:text-[#10B981]" />
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase text-[#4635F5] dark:text-[#818CF8] font-bold block">
                      //whatsapp_cart_recovery
                    </span>
                    <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Follow Up on Order #{recoveryPreviewModal.order.orderRef}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRecoveryPreviewModal(null)}
                  className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="text-[#4B5563] dark:text-slate-400">
                  Prefilled recovery message for{' '}
                  <strong className="text-[#0E1015] dark:text-white">
                    {recoveryPreviewModal.order.buyerName}
                  </strong>{' '}
                  ({recoveryPreviewModal.order.buyerPhone}):
                </div>
                <pre className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#0E1015] dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {recoveryPreviewModal.messageText}
                </pre>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard
                        ?.writeText(recoveryPreviewModal.messageText)
                        .catch(() => {});
                      showToast('✓ Recovery message copied to clipboard!');
                    }}
                    className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Message</span>
                  </button>
                  <a
                    href={recoveryPreviewModal.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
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
            className="fixed bottom-20 right-6 z-40 w-[340px] max-w-[calc(100vw-3rem)] bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-lifi-wash border-b border-[#E5E7EB] dark:border-[#262938] px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#4635F5] flex items-center justify-center">
                  <Headphones className="w-4 h-4 text-white" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-[#0E1015] dark:text-white">Mbite Quick-Help</div>
                  <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8]">
                    Connected to Super Admin Inbox
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Quick-Help"
                onClick={() => setQuickHelpOpen(false)}
                className="p-1 text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 bg-[#F8F9FC] dark:bg-[#0E1015] max-h-60 overflow-y-auto space-y-2.5 text-xs">
              {activeMerchantTicket ? (
                <>
                  <div className="flex items-center justify-between font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                    <span>Active Thread: #{activeMerchantTicket.ticketRef}</span>
                    <span className="font-bold text-[#0E1015] dark:text-white">{activeMerchantTicket.status}</span>
                  </div>
                  {activeMerchantTicket.messages.slice(-3).map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-2xl px-3 py-2 border ${
                        m.senderRole === 'merchant'
                          ? 'bg-[#4635F5] text-white border-[#4635F5] ml-6'
                          : 'bg-white dark:bg-[#151823] text-[#0E1015] dark:text-slate-100 border-[#E5E7EB] dark:border-[#262938] mr-6'
                      }`}
                    >
                      <div className="font-mono text-[9px] opacity-75 mb-0.5">{m.senderName}</div>
                      <div>{m.body}</div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="text-[#4B5563] dark:text-slate-300 bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] rounded-2xl p-3">
                  Need help with your store link, bank details, or catalog? Send a quick message below!
                </div>
              )}
            </div>

            <form onSubmit={handleQuickHelpSubmit} className="p-3 bg-white dark:bg-[#151823] border-t border-[#E5E7EB] dark:border-[#262938] space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ask Mbite support anything..."
                  value={quickHelpMessage}
                  onChange={(e) => setQuickHelpMessage(e.target.value)}
                  className="flex-1 px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={!quickHelpMessage.trim()}
                  aria-label="Send Quick-Help Message"
                  className="px-3.5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white cursor-pointer"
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
                className="w-full py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[11px] font-bold text-[#0E1015] dark:text-white cursor-pointer"
              >
                Open Full Support &amp; Help Inbox →
              </button>
            </form>
          </div>
        )}

        {/* Merchant Upgrade Screen Modal (Synced Live with Super Admin Plan Publisher) */}
        {showUpgradeModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Upgrade Mbite Storefront Plan"
            className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-4xl w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    //subscription_plans
                  </span>
                  <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                    Switch or Upgrade Your Storefront Subscription
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUpgradeModal(false)}
                  className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white flex items-center justify-center cursor-pointer"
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
                      className={`rounded-[20px] border p-5 space-y-3 flex flex-col justify-between ${
                        isCurrent
                          ? 'border-[#4635F5] bg-lifi-routing-wash'
                          : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-xs font-bold uppercase text-[#0E1015] dark:text-white">
                            {plan.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#4635F5] text-white font-mono text-[10px] font-bold">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div className="font-mono">
                          <span className="text-xl font-black text-[#0E1015] dark:text-white">
                            {formatCurrency(plan.monthlyPriceNgn, 'NGN')}
                          </span>
                          <span className="text-xs text-[#4B5563] dark:text-slate-400">
                            /mo (${plan.monthlyPriceUsd}/mo)
                          </span>
                        </div>
                        <div className="text-xs text-[#4B5563] dark:text-slate-300 space-y-1 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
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
                        className={`w-full py-2 px-4 rounded-full text-xs font-bold cursor-pointer transition ${
                          isCurrent
                            ? 'bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white'
                            : 'bg-[#4635F5] hover:bg-[#3B49DF] text-white'
                        }`}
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

        <MbiteQuickEscrowDrawer
          isOpen={quickEscrowDrawerOpen}
          onClose={() => setQuickEscrowDrawerOpen(false)}
          vendor={activeVendor}
          recentLinks={quickEscrowLinks}
          onCreateQuickEscrowLink={(newLink) => {
            setQuickEscrowLinks((prev) => [newLink, ...prev]);
            showToast(`✓ Created Quick Escrow Link ${newLink.dealCode}`);
          }}
          onOpenDealRoom={(code) => {
            setQuickEscrowDrawerOpen(false);
            onNavigate(`/deal/${code}`);
          }}
        />
      </>
    );
  }

  // ============================================================================
  // VIEW 5: PUBLIC BUYER STOREFRONT — TACTILE SPATIAL OS EDITORIAL EDITION
  // ============================================================================
  if (!publicStoreVendor.storeSlug) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-lifi-canvas text-[#0E1015] dark:text-white flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8] inline-block">
            //storefront_not_found
          </span>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Storefront Not Launched Yet
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
            This store URL has not been claimed yet. Launch a verified storefront to publish your product catalog and escrow checkout links.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/register')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold cursor-pointer"
            >
              Launch Storefront
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white text-xs font-bold cursor-pointer"
            >
              Back to Mbite
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (publicStoreVendor.status === 'Suspended') {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-lifi-canvas text-[#0E1015] dark:text-white flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-md w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center mx-auto">
            <Ban className="w-6 h-6" />
          </div>
          <span className="font-mono text-[11px] font-semibold text-[#E11D48] inline-block">
            //storefront_suspended
          </span>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            {publicStoreVendor.storeName} is Currently Unavailable
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
            Public access to{' '}
            <span className="font-mono font-semibold text-[#0E1015] dark:text-white">
              mbite.store/{publicStoreVendor.storeSlug}
            </span>{' '}
            has been temporarily paused by Mbite Trust &amp; Safety administration.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold cursor-pointer"
            >
              Return to Mbite Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/admin/mbite/stores')}
              className="px-5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white text-xs font-bold cursor-pointer"
            >
              Super Admin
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

  const isBagSheetOpen = cartDrawerOpen || socialQuickCheckoutModalOpen;

  return (
    <div
      data-testid="public-storefront-root"
      data-brand-accent={activeBrandTheme.id}
      data-catalog-layout={storeCatalogLayout}
      className="min-h-screen w-full overflow-x-hidden bg-lifi-canvas text-[#0E1015] dark:text-white flex flex-col transition-colors"
    >
      {/* Slim Dismissible Announcement Ticker (<= 36px) */}
      {showAnnouncementBanner && (
        <div
          role="region"
          aria-label="Storefront Announcement"
          data-testid="storefront-announcement-ticker"
          className="bg-[#0E1015] dark:bg-[#151823] text-slate-100 border-b border-[#262938] px-4 py-1.5 text-[11px] font-medium flex items-center justify-center relative"
        >
          <div className="flex items-center gap-2 truncate pr-6">
            <span className="truncate tracking-tight">{announcementTickerText}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => setBannerDismissed(true)}
            className="absolute right-3 text-slate-400 hover:text-white p-1 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. Floating Glass Store Capsule Header */}
      <div className="sticky top-3 z-30 px-4 sm:px-6 mt-3">
        <header
          data-testid="floating-store-capsule"
          className="max-w-6xl mx-auto rounded-full bg-white/90 dark:bg-[#151823]/90 backdrop-blur-md border border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-5 py-2.5 shadow-sm flex items-center justify-between gap-3"
        >
          {/* Left: Circular Electric Indigo Monogram + Tight-Tracked Name + Signal Mint Escrow Verified */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#4635F5] flex items-center justify-center text-white font-mono text-[11px] font-bold shrink-0">
              {publicStoreVendor.storeName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase()}
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-[15px] font-extrabold tracking-[-0.025em] text-[#0E1015] dark:text-white truncate whitespace-nowrap">
                {publicStoreVendor.storeName}
              </h1>
              {publicStoreVendor.escrowEnabled && (
                <button
                  type="button"
                  data-testid="capsule-escrow-badge"
                  onClick={() => onNavigate(`/seller/${publicStoreVendor.storeSlug}`)}
                  className="hidden md:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 font-mono text-[10px] font-semibold text-[#059669] dark:text-[#10B981] tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  <span>ESCROW VERIFIED · SCORECARD</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Currency Switcher + Theme Toggle + Track Order + Electric Indigo Bag Drawer Pill */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {acceptedFiatList.length > 1 && (
              <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] px-2.5 py-1.5">
                <Globe className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 shrink-0" />
                <label htmlFor="mbite-currency-select" className="sr-only">
                  Display Currency
                </label>
                <select
                  id="mbite-currency-select"
                  aria-label="Storefront Currency Switcher"
                  value={selectedStoreCurrency}
                  onChange={(e) => setSelectedStoreCurrency(e.target.value)}
                  className="bg-transparent text-[#0E1015] dark:text-white font-mono text-[11px] font-semibold focus:outline-none cursor-pointer"
                >
                  {acceptedFiatList.map((code) => (
                    <option key={code} value={code} className="bg-white dark:bg-[#151823] text-[#0E1015] dark:text-white">
                      {code}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              aria-label={isDarkTheme ? 'Switch to Light mode' : 'Switch to Dark mode'}
              onClick={() => setIsDarkTheme((prev) => !prev)}
              className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              {isDarkTheme ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="hidden lg:inline-flex items-center text-xs font-medium text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap px-1"
            >
              Dashboard
            </button>

            <button
              type="button"
              onClick={() => setTrackOrderModalOpen(true)}
              className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <PackageSearch className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 shrink-0" />
              <span>Track Order</span>
            </button>

            <button
              type="button"
              data-testid="open-bag-drawer-btn"
              onClick={() => setCartDrawerOpen(true)}
              className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-xs whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Bag ({buyerCartCount})</span>
              {buyerCartTotal > 0 && (
                <span className="hidden sm:inline font-mono text-[11px] font-semibold text-indigo-100 tabular-nums border-l border-indigo-400/50 pl-2">
                  {formatCurrency(buyerCartTotal, selectedStoreCurrency)}
                </span>
              )}
            </button>
          </div>
        </header>
      </div>

      {/* Main Editorial Container */}
      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-5 pb-20 space-y-6 flex-1">
        {/* 2. Editorial Store Banner */}
        {customHeaderBannerUrl ? (
          <section
            data-testid="storefront-header-banner"
            aria-label="Storefront Editorial Cover"
            className="rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] overflow-hidden relative h-56 sm:h-72 shadow-xs"
          >
            <img
              src={customHeaderBannerUrl}
              alt={`${publicStoreVendor.storeName} Editorial Storefront Cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1015]/85 via-[#0E1015]/45 to-[#0E1015]/10 flex items-end p-6 sm:p-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 w-full">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-200 drop-shadow-xs">
                    <span>mbite.store/{publicStoreVendor.storeSlug}</span>
                    <span aria-hidden="true">·</span>
                    <span>KYC Verified Merchant</span>
                    {publicStoreVendor.escrowEnabled && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#6EE7B7] font-semibold">Escrow Protected</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-white text-balance">
                    {publicStoreVendor.storeName}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2">
                    {publicStoreVendor.tagline}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/seller/${publicStoreVendor.storeSlug}`)}
                    className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white font-mono text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Seller Scorecard
                  </button>
                  <button
                    type="button"
                    onClick={() => setCartDrawerOpen(true)}
                    className="px-4 py-2 rounded-full bg-white/95 hover:bg-white text-[#0E1015] font-mono text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Checkout · {formatCurrency(buyerCartTotal, selectedStoreCurrency)}
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section
            aria-label="Storefront Brand Summary"
            className="rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] bg-lifi-wash p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                <span>mbite.store/{publicStoreVendor.storeSlug}</span>
                <span aria-hidden="true">·</span>
                <span>KYC Verified Merchant</span>
                {publicStoreVendor.escrowEnabled && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#059669] dark:text-[#10B981] font-semibold">//escrow_verified</span>
                  </>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0E1015] dark:text-white text-balance">
                {publicStoreVendor.storeName}
              </h2>
              <p className="text-xs sm:text-sm text-[#4B5563] dark:text-slate-400 leading-relaxed">
                {publicStoreVendor.tagline}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(`/seller/${publicStoreVendor.storeSlug}`)}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[11px] font-semibold text-[#0E1015] dark:text-white hover:bg-[#F8F9FC] dark:hover:bg-[#1E2235] cursor-pointer"
              >
                Verified Scorecard
              </button>
              <span className="font-mono text-xs text-[#4B5563] dark:text-slate-400">
                {publicStoreProducts.length} curated items
              </span>
            </div>
          </section>
        )}

        {/* Horizontal Category Pill Bar + Instant Search + Grid/List Toggle */}
        <section
          aria-label="Catalog Filters and Search"
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1"
        >
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap pb-1 lg:pb-0 min-w-0 flex-1">
            {publicCategories.map((cat) => {
              const isSelected = storeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setStoreCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all whitespace-nowrap shrink-0 border ${
                    isSelected
                      ? activeBrandTheme.activeTabClass
                      : 'bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 hover:text-[#0E1015] dark:hover:text-white border-[#E5E7EB] dark:border-[#262938] hover:border-[#4635F5]/40'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Search Input & Grid/List Switcher */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative flex-1 lg:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search store products"
                value={storeSearch}
                onChange={(e) => setStoreSearch(e.target.value)}
                placeholder="Search items or SKU..."
                className="w-full pl-9 pr-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div
              role="group"
              aria-label="Catalog View Mode"
              className="inline-flex items-center rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-1 shrink-0"
            >
              <button
                type="button"
                onClick={() => setStoreCatalogLayout('grid')}
                aria-pressed={storeCatalogLayout === 'grid'}
                title="Image-Forward Grid View"
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  storeCatalogLayout === 'grid'
                    ? 'bg-[#4635F5] text-white'
                    : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setStoreCatalogLayout('list')}
                aria-pressed={storeCatalogLayout === 'list'}
                title="Compact List View"
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  storeCatalogLayout === 'list'
                    ? 'bg-[#4635F5] text-white'
                    : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. Spatial Editorial Product Catalog (Grid vs. Compact List View) */}
        {filteredPublicProducts.length === 0 ? (
          <div className="rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-12 text-center space-y-2">
            <Package className="w-6 h-6 text-slate-400 mx-auto" />
            <h3 className="text-sm font-bold text-[#0E1015] dark:text-white">No matching items</h3>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Try clearing your search filter or selecting another category above.
            </p>
            <button
              type="button"
              onClick={() => {
                setStoreSearch('');
                setStoreCategory('All');
              }}
              className="mt-2 px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : storeCatalogLayout === 'list' ? (
          <section
            data-testid="storefront-catalog-list"
            aria-label="Storefront Product List"
            className="space-y-3"
          >
            {filteredPublicProducts.map((prod) => {
              const inCart = buyerCart.find((i) => i.product.id === prod.id);
              const available = prod.inStock && prod.stock > 0;
              const convertedUnitPrice = convertMbiteAmount({
                amountInBase: prod.price,
                fromCurrency: publicStoreVendor.currency || 'NGN',
                toCurrency: selectedStoreCurrency,
              });
              const usdUnitEq = convertMbiteAmount({
                amountInBase: prod.price,
                fromCurrency: publicStoreVendor.currency || 'NGN',
                toCurrency: 'USD',
              });
              const isHighlightedItem =
                Boolean(highlightedSku) &&
                prod.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();

              return (
                <article
                  key={prod.id}
                  data-highlighted-sku={isHighlightedItem ? prod.sku : undefined}
                  className={`bg-white dark:bg-[#151823] rounded-[20px] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${
                    isHighlightedItem
                      ? 'border-[#10B981] ring-1 ring-[#10B981]/30'
                      : 'border-[#E5E7EB] dark:border-[#262938]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-20 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shrink-0 flex items-center justify-center">
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Package className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <span className="text-[#4B5563] dark:text-slate-400">{prod.sku}</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[#4B5563] dark:text-slate-400">{prod.category}</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-semibold uppercase ${
                            available ? 'text-[#059669] dark:text-[#10B981]' : 'text-[#E11D48]'
                          }`}
                        >
                          {available ? `${prod.stock} IN STOCK` : 'OUT OF STOCK'}
                        </span>
                        {prod.productType === 'digital_instant' && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0] dark:border-[#10B981]/30">
                            INSTANT KEY
                          </span>
                        )}
                        {prod.productType === 'digital_milestone' && (
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border border-[#C7D2FE] dark:border-[#4635F5]/30">
                            ESCROW VAULT
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-[15px] font-bold tracking-[-0.015em] text-[#0E1015] dark:text-white truncate">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-[#4B5563] dark:text-slate-400 line-clamp-1">
                        {prod.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#E5E7EB] dark:border-[#262938] shrink-0">
                    <div className="text-right">
                      <div className="font-mono text-[15px] font-semibold text-[#0E1015] dark:text-white tabular-nums">
                        {formatCurrency(convertedUnitPrice, selectedStoreCurrency)}
                      </div>
                      {selectedStoreCurrency !== 'USD' && (
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          ≈ ${usdUnitEq.toFixed(2)} USD
                        </div>
                      )}
                    </div>

                    {inCart ? (
                      <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-1">
                        <button
                          type="button"
                          aria-label={`Remove one ${prod.name}`}
                          onClick={() => updateBuyerCartQty(prod.id, -1)}
                          className="w-7 h-7 rounded-full bg-white dark:bg-[#151823] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white flex items-center justify-center cursor-pointer border border-[#E5E7EB] dark:border-[#262938]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-white w-6 text-center tabular-nums">
                          {inCart.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add one more ${prod.name}`}
                          onClick={() => updateBuyerCartQty(prod.id, 1)}
                          className="w-7 h-7 rounded-full bg-white dark:bg-[#151823] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white flex items-center justify-center cursor-pointer border border-[#E5E7EB] dark:border-[#262938]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => addToBuyerCart(prod)}
                        className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                          available
                            ? `${activeBrandTheme.primaryButtonClass} text-white cursor-pointer`
                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-slate-400 border border-[#E5E7EB] dark:border-[#262938] cursor-not-allowed'
                        }`}
                      >
                        {available ? '+ Add' : 'Sold Out'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <section
            data-testid="storefront-catalog-grid"
            aria-label="Storefront Product Catalog"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {filteredPublicProducts.map((prod) => {
              const inCart = buyerCart.find((i) => i.product.id === prod.id);
              const available = prod.inStock && prod.stock > 0;
              const convertedUnitPrice = convertMbiteAmount({
                amountInBase: prod.price,
                fromCurrency: publicStoreVendor.currency || 'NGN',
                toCurrency: selectedStoreCurrency,
              });
              const usdUnitEq = convertMbiteAmount({
                amountInBase: prod.price,
                fromCurrency: publicStoreVendor.currency || 'NGN',
                toCurrency: 'USD',
              });
              const activeVariant =
                selectedVariantsByProductId[prod.id] || prod.variants?.[0] || '';
              const isHighlightedItem =
                Boolean(highlightedSku) &&
                prod.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();

              return (
                <article
                  key={prod.id}
                  data-highlighted-sku={isHighlightedItem ? prod.sku : undefined}
                  className={`group bg-white dark:bg-[#151823] rounded-[24px] border overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isHighlightedItem
                      ? 'border-[#10B981] ring-1 ring-[#10B981]/30'
                      : 'border-[#E5E7EB] dark:border-[#262938]'
                  }`}
                >
                  <div>
                    {/* 4:5 Aspect-Ratio Editorial Photography inside LI.FI Inset Frame */}
                    <div className="p-3.5 pb-0">
                      <div className="relative aspect-[4/5] w-full rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB]/80 dark:border-[#262938] overflow-hidden">
                        {prod.imageUrl ? (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                            <Package className="w-8 h-8 mb-1.5" />
                            <span className="font-mono text-[11px]">{prod.category}</span>
                          </div>
                        )}
                        {(prod.productType === 'digital_instant' ||
                          prod.productType === 'digital_milestone') && (
                          <span
                            className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full font-mono text-[9px] font-bold uppercase backdrop-blur-xs border ${
                              prod.productType === 'digital_instant'
                                ? 'bg-[#10B981]/90 text-white border-[#10B981]'
                                : 'bg-[#4635F5]/90 text-white border-[#4635F5]'
                            }`}
                          >
                            {prod.productType === 'digital_instant'
                              ? 'INSTANT DIGITAL'
                              : 'ESCROW VAULT'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Clean Editorial Metadata & Copy */}
                    <div className="px-4 pt-3.5 pb-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="text-[#4B5563] dark:text-slate-400 truncate">{prod.sku}</span>
                        <span
                          className={`font-semibold uppercase shrink-0 ${
                            available ? 'text-[#059669] dark:text-[#10B981]' : 'text-[#E11D48]'
                          }`}
                        >
                          {available ? `${prod.stock} IN STOCK` : 'OUT OF STOCK'}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-bold tracking-[-0.015em] text-[#0E1015] dark:text-white line-clamp-1">
                        {prod.name}
                      </h3>
                      <p className="text-xs text-[#4B5563] dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {prod.description}
                      </p>

                      {prod.variants && prod.variants.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          {prod.variants.map((variant) => (
                            <button
                              key={variant}
                              type="button"
                              onClick={() =>
                                setSelectedVariantsByProductId((prev) => ({
                                  ...prev,
                                  [prod.id]: variant,
                                }))
                              }
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold border cursor-pointer transition-colors ${
                                activeVariant === variant
                                  ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
                              }`}
                            >
                              {variant}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Clean Footer: Tabular Price + Vendor Accent + Add to Bag */}
                  <div className="px-4 pb-4 pt-3 border-t border-[#E5E7EB]/80 dark:border-[#262938] flex items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-[15px] font-bold text-[#0E1015] dark:text-white tabular-nums block">
                        {formatCurrency(convertedUnitPrice, selectedStoreCurrency)}
                      </span>
                      {selectedStoreCurrency !== 'USD' && (
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums block">
                          ≈ ${usdUnitEq.toFixed(2)} USD
                        </span>
                      )}
                    </div>

                    {inCart ? (
                      <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-1">
                        <button
                          type="button"
                          aria-label={`Remove one ${prod.name}`}
                          onClick={() => updateBuyerCartQty(prod.id, -1)}
                          className="w-7 h-7 rounded-full bg-white dark:bg-[#151823] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white flex items-center justify-center cursor-pointer border border-[#E5E7EB] dark:border-[#262938]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-white w-6 text-center tabular-nums">
                          {inCart.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add one more ${prod.name}`}
                          onClick={() => updateBuyerCartQty(prod.id, 1)}
                          className="w-7 h-7 rounded-full bg-white dark:bg-[#151823] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white flex items-center justify-center cursor-pointer border border-[#E5E7EB] dark:border-[#262938]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => addToBuyerCart(prod, activeVariant || undefined)}
                        className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                          available
                            ? `${activeBrandTheme.primaryButtonClass} text-white cursor-pointer`
                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-slate-400 border border-[#E5E7EB] dark:border-[#262938] cursor-not-allowed'
                        }`}
                      >
                        {available ? '+ Add to Bag' : 'Sold Out'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Quiet Editorial Storefront Footer */}
        <footer className="pt-8 border-t border-[#E5E7EB] dark:border-[#262938] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#4B5563] dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0E1015] dark:text-white">
              {publicStoreVendor.storeName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">mbite.store/{publicStoreVendor.storeSlug}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">WhatsApp: {publicStoreVendor.whatsappPhone}</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate(`/seller/${publicStoreVendor.storeSlug}`)}
              className="hover:text-[#0E1015] dark:hover:text-white font-medium cursor-pointer transition-colors"
            >
              Escrow Scorecard
            </button>
            <button
              type="button"
              onClick={() => setTrackOrderModalOpen(true)}
              className="hover:text-[#0E1015] dark:hover:text-white font-medium cursor-pointer transition-colors"
            >
              Track an Order
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="hover:text-[#0E1015] dark:hover:text-white font-medium cursor-pointer transition-colors"
            >
              Vendor Portal
            </button>
          </div>
        </footer>
      </main>

      {/* Slide-Over Cart & Mbite Escrow Checkout Drawer */}
      <MbiteStorefrontBagDrawer
        isOpen={isBagSheetOpen}
        onClose={() => {
          setCartDrawerOpen(false);
          setSocialQuickCheckoutModalOpen(false);
        }}
        vendor={publicStoreVendor}
        brandTheme={activeBrandTheme}
        selectedCurrency={selectedStoreCurrency}
        onSelectCurrency={(cur) => setSelectedStoreCurrency(cur)}
        cart={buyerCart}
        cartCount={buyerCartCount}
        cartTotal={buyerCartTotal}
        highlightedSku={highlightedSku}
        onUpdateQty={updateBuyerCartQty}
        promoCodeInput={promoCodeInput}
        onPromoCodeInputChange={setPromoCodeInput}
        onApplyPromoCode={handleApplyPromoCode}
        appliedPromoCode={appliedPromoCode}
        onClearPromoCode={() => {
          setAppliedPromoCode('');
          setPromoCodeInput('');
          setPromoFeedback(null);
        }}
        promoFeedback={promoFeedback}
        activeZones={activePublicZones}
        selectedZone={selectedDeliveryZone}
        onSelectZoneId={setSelectedDeliveryZoneId}
        escrowSelected={escrowSelected}
        onToggleEscrow={setEscrowSelected}
        checkoutBreakdown={publicCheckoutBreakdown}
        selectedPaymentMethod={selectedPaymentMethod}
        onSelectPaymentMethod={setSelectedPaymentMethod}
        cryptoEnabled={cryptoEnabled}
        selectedCryptoNetwork={selectedCryptoNetwork}
        onSelectCryptoNetwork={setSelectedCryptoNetwork}
        activeWalletAddress={activeWalletAddress}
        usdtTotalEquivalent={usdtTotalEquivalent}
        cryptoCopiedFeedback={cryptoCopiedFeedback}
        onCopyCryptoAddress={handleCopyCryptoAddressAndVerify}
        platformEscrowAccounts={platformEscrowAccounts}
        buyerName={buyerName}
        onBuyerNameChange={setBuyerName}
        buyerEmail={buyerEmail}
        onBuyerEmailChange={setBuyerEmail}
        buyerPhone={buyerPhone}
        onBuyerPhoneChange={setBuyerPhone}
        buyerAddress={buyerAddress}
        onBuyerAddressChange={setBuyerAddress}
        escrowPaymentReference={escrowPaymentReference}
        onEscrowPaymentReferenceChange={(val) => {
          setEscrowPaymentReference(val);
          if (escrowProofError) setEscrowProofError(null);
        }}
        escrowProofFileName={escrowProofFileName}
        onEscrowProofFileChange={(fileName) => {
          setEscrowProofFileName(fileName);
          if (escrowProofError) setEscrowProofError(null);
        }}
        escrowProofError={escrowProofError}
        onSubmitOrder={handleBuyerCompleteOrderViaWhatsApp}
        onCompleteDirectGatewayCheckout={handleCompleteDirectGatewayCheckout}
        effectiveCartCheckoutMode={effectiveCartModeInfo.mode}
        checkoutModeOverrideReason={effectiveCartModeInfo.overrideReason}
        onSimulateInstantBankWebhook={handleSimulateInstantBankWebhook}
        webhookSimulating={webhookSimulating}
        webhookSimError={webhookSimError}
        availableLoyaltyPoints={activeBuyerAvailablePoints}
        redeemLoyaltyPoints={redeemStorefrontPoints}
        onToggleRedeemLoyaltyPoints={setRedeemStorefrontPoints}
      />

      {/* WhatsApp Order Dispatch Modal */}
      {whatsappDispatchModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 bg-lifi-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#10B981]" />
                <div>
                  <span className="font-mono text-[10px] text-[#059669] dark:text-[#10B981] font-semibold block">
                    //whatsapp_order_receipt
                  </span>
                  <h3 className="text-sm font-bold text-[#0E1015] dark:text-white">
                    Order {whatsappDispatchModal.orderRef} Ready
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappDispatchModal(null)}
                className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <pre className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#0E1015] dark:text-slate-200 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
                {whatsappDispatchModal.messageText}
              </pre>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
                <button
                  type="button"
                  onClick={() => setWhatsappDispatchModal(null)}
                  className="px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#0E1015] dark:text-white font-semibold cursor-pointer"
                >
                  Close
                </button>
                <a
                  href={whatsappDispatchModal.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>Send Order in WhatsApp</span>
                </a>
              </div>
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
