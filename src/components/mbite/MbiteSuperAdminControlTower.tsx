import React, { useState, useMemo } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  StandaloneMbiteOrder,
  StandaloneMbitePricingPlan,
  StandaloneMbiteModerationItem,
  StandaloneMbiteBroadcast,
  StandaloneMbitePlanTier,
  StandaloneMbiteStoreStatus,
  StandaloneMbiteSupportTicket,
  MbiteSupportTicketStatus,
  canAccessMbiteSuperAdmin,
  computeMbiteSuperAdminKpis,
  filterMbiteAdminStores,
  applyMbiteStorePlanChange,
  toggleMbiteStoreSuspension,
  deleteMbiteStoreById,
  unpublishFlaggedModerationItem,
  appendMbiteSupportMessage,
  updateMbiteSupportTicketStatus,
  filterMbiteSupportTickets,
  computeMbiteSupportCounts,
  convertMbiteAmount,
  formatSupportTimestamp,
} from '../../utils/standaloneMbiteLogic';
import {
  computeSuperAdminEscrowTelemetry,
  getNormalizedEscrowStatus,
  getEscrowDisplayStatusLabel,
  getOrderVaultPrincipal,
  resolveSuperAdminEscrowArbitration,
  DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  type MbiteEscrowVaultStatus,
  type PlatformEscrowAccountsConfig,
  type PlatformEscrowBankAccount,
} from '../../utils/escrow';
import {
  INITIAL_MBITE_PAYOUT_CONFIG,
  type MbitePayoutRequest,
  type MbitePlatformPayoutConfig,
} from '../../utils/mbiteGrowthWalletLogic';
import {
  calculateEscrowGatewayCost,
  computeCentralEscrowLedgerSummary,
  createInitialDualCheckoutLedgerState,
  mapDealStatusToEscrowStage,
  verifyDealLedgerBalanced,
  type GlobalBuyerIdentity,
  type MbiteEscrowDeal,
  type MbiteEscrowLedgerEntry,
  type MbiteVirtualAccountRecord,
} from '../../utils/mbiteDualCheckoutLogic';
import { MbiteSuperAdminPayoutsTab } from './MbiteSuperAdminPayoutsTab';
import { MbiteSuperAdminVaultTab } from './MbiteSuperAdminVaultTab';
import { formatCurrency } from '../../utils/currency';
import { formatVerifiedPayoutDestinationSummary } from '../../utils/mbiteNubanPayoutLogic';
import { calculatePartialSplitSettlement } from '../../utils/mbiteStorefrontPlatformLogic';
import {
  ShieldCheck,
  ShieldAlert,
  Store,
  Search,
  MoreVertical,
  ExternalLink,
  Trash2,
  UserCheck,
  Ban,
  CheckCircle2,
  Sparkles,
  Megaphone,
  AlertTriangle,
  Globe,
  CreditCard,
  Package,
  TrendingUp,
  ArrowLeft,
  Lock,
  Send,
  X,
  RefreshCw,
  MessageSquare,
  Headphones,
  Mail,
  Phone,
  Truck,
  Landmark,
  Scale,
  Plus,
  Smartphone,
  Wallet,
  Settings,
  Menu,
  ArrowUpRight,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Users,
  Layers,
  Link2,
} from 'lucide-react';
import { MbiteEcosystemSwitcher } from './MbiteEcosystemSwitcher';
import {
  DEFAULT_MBITEOS_URL,
  DEFAULT_MBITE_STOREFRONT_URL,
  getEnvMbiteOsUrl,
  getEnvMbiteStorefrontUrl,
  isPlaceholderEcosystemUrl,
  loadSavedMbiteOsUrl,
  loadSavedStorefrontUrl,
  resolveMbiteOsUrl,
  resolveMbiteStorefrontUrl,
  saveMbiteOsUrlOverride,
  saveStorefrontUrlOverride,
} from '../../utils/ecosystemLinksLogic';

export type MbiteAdminTab =
  | 'stores'
  | 'billing'
  | 'moderation'
  | 'broadcast'
  | 'support'
  | 'escrow'
  | 'disputes'
  | 'payouts'
  | 'vault'
  | 'settings';

interface MbiteSuperAdminControlTowerProps {
  currentPath: string;
  userRole: string | null;
  onSetUserRole: (role: 'paysyncos_internal_admin' | 'owner') => void;
  vendors: StandaloneMbiteVendor[];
  setVendors: React.Dispatch<React.SetStateAction<StandaloneMbiteVendor[]>>;
  products: StandaloneMbiteProduct[];
  setProducts: React.Dispatch<React.SetStateAction<StandaloneMbiteProduct[]>>;
  orders?: StandaloneMbiteOrder[];
  setOrders?: React.Dispatch<React.SetStateAction<StandaloneMbiteOrder[]>>;
  pricingPlans: StandaloneMbitePricingPlan[];
  onPublishPricingPlans: (plans: StandaloneMbitePricingPlan[]) => void;
  moderationQueue: StandaloneMbiteModerationItem[];
  setModerationQueue: React.Dispatch<React.SetStateAction<StandaloneMbiteModerationItem[]>>;
  broadcasts: StandaloneMbiteBroadcast[];
  setBroadcasts: React.Dispatch<React.SetStateAction<StandaloneMbiteBroadcast[]>>;
  supportTickets: StandaloneMbiteSupportTicket[];
  setSupportTickets: React.Dispatch<React.SetStateAction<StandaloneMbiteSupportTicket[]>>;
  platformEscrowAccounts?: PlatformEscrowAccountsConfig;
  onSavePlatformEscrowAccounts?: (config: PlatformEscrowAccountsConfig) => void;
  platformPayoutConfig?: MbitePlatformPayoutConfig;
  onSavePlatformPayoutConfig?: (config: MbitePlatformPayoutConfig) => void;
  payoutRequests?: MbitePayoutRequest[];
  setPayoutRequests?: React.Dispatch<React.SetStateAction<MbitePayoutRequest[]>>;
  globalBuyers?: GlobalBuyerIdentity[];
  escrowDeals?: MbiteEscrowDeal[];
  virtualAccounts?: MbiteVirtualAccountRecord[];
  escrowLedgerEntries?: MbiteEscrowLedgerEntry[];
  onSettleEscrowDeal?: (
    dealId: string,
    action: 'release_to_merchant' | 'refund_to_buyer'
  ) => void;
  onImpersonateVendor: (vendorSlug: string) => void;
  onNavigate: (path: string) => void;
  onPurgeAllSandboxData?: (
    confirmation: string,
    vaultPasscode?: string
  ) => Promise<{ ok: boolean; error?: string; clearedDatabaseTables?: string[] }>;
  onLoadSampleSandboxData?: (
    vaultPasscode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

export const MbiteSuperAdminControlTower: React.FC<MbiteSuperAdminControlTowerProps> = ({
  currentPath,
  userRole,
  onSetUserRole,
  vendors,
  setVendors,
  products,
  setProducts,
  orders = [],
  setOrders,
  pricingPlans,
  onPublishPricingPlans,
  moderationQueue,
  setModerationQueue,
  broadcasts,
  setBroadcasts,
  supportTickets,
  setSupportTickets,
  platformEscrowAccounts = DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  onSavePlatformEscrowAccounts,
  platformPayoutConfig = INITIAL_MBITE_PAYOUT_CONFIG,
  onSavePlatformPayoutConfig,
  payoutRequests = [],
  setPayoutRequests,
  globalBuyers,
  escrowDeals,
  virtualAccounts,
  escrowLedgerEntries,
  onSettleEscrowDeal,
  onImpersonateVendor,
  onNavigate,
  onPurgeAllSandboxData,
  onLoadSampleSandboxData,
}) => {
  // Resolve active tab from URL path (/app/admin/mbite/*, /admin/mbite/*, /app/admin/support, /app/admin/escrow, /app/admin/disputes, /app/admin/payouts, /app/admin/vault)
  const activeTab: MbiteAdminTab = useMemo(() => {
    const clean = currentPath.toLowerCase();
    if (clean.endsWith('/billing')) return 'billing';
    if (clean.endsWith('/moderation')) return 'moderation';
    if (clean.endsWith('/broadcast')) return 'broadcast';
    if (clean.endsWith('/support')) return 'support';
    if (clean.endsWith('/escrow')) return 'escrow';
    if (clean.endsWith('/disputes')) return 'disputes';
    if (clean.endsWith('/payouts')) return 'payouts';
    if (clean.endsWith('/vault')) return 'vault';
    if (clean.endsWith('/settings')) return 'settings';
    return 'stores';
  }, [currentPath]);

  const [adminMobileNavOpen, setAdminMobileNavOpen] = useState(false);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');
  const [settingsVaultPasscode, setSettingsVaultPasscode] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [ecosystemMbiteOsInput, setEcosystemMbiteOsInput] = useState<string>(() =>
    loadSavedMbiteOsUrl()
  );
  const [ecosystemStorefrontInput, setEcosystemStorefrontInput] = useState<string>(() =>
    loadSavedStorefrontUrl()
  );

  const handleSelectTab = (tab: MbiteAdminTab) => {
    if (tab === 'escrow' || tab === 'disputes' || tab === 'payouts' || tab === 'vault') {
      onNavigate(`/app/admin/${tab}`);
      return;
    }
    const prefix = currentPath.startsWith('/admin/mbite') ? '/admin/mbite' : '/app/admin/mbite';
    onNavigate(`${prefix}/${tab}`);
  };

  // Toast feedback
  const [adminToast, setAdminToast] = useState<string | null>(null);
  const triggerToast = (msg: string) => {
    setAdminToast(msg);
    setTimeout(() => setAdminToast(null), 4500);
  };

  // KPI Metrics
  const kpis = useMemo(
    () => computeMbiteSuperAdminKpis(vendors, products, pricingPlans),
    [vendors, products, pricingPlans]
  );

  // Tab 1: Stores Directory State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | StandaloneMbiteStoreStatus>('All');
  const [openDropdownVendorId, setOpenDropdownVendorId] = useState<string | null>(null);
  const [tierSubmenuVendorId, setTierSubmenuVendorId] = useState<string | null>(null);
  const [storePendingDelete, setStorePendingDelete] = useState<StandaloneMbiteVendor | null>(null);

  const filteredVendors = useMemo(
    () => filterMbiteAdminStores(vendors, searchQuery, statusFilter),
    [vendors, searchQuery, statusFilter]
  );

  const productCountBySlug = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      if (!p.isUnpublishedByAdmin) {
        map[p.vendorSlug] = (map[p.vendorSlug] || 0) + 1;
      }
    }
    return map;
  }, [products]);

  // Tab 2: Pricing Plan Publisher Draft State
  const [draftPlans, setDraftPlans] = useState<StandaloneMbitePricingPlan[]>(pricingPlans);

  // Keep draft synced if external pricingPlans change
  React.useEffect(() => {
    setDraftPlans(pricingPlans);
  }, [pricingPlans]);

  const handleUpdateDraftPlanField = (
    planId: StandaloneMbitePlanTier,
    field: keyof Omit<StandaloneMbitePricingPlan, 'id' | 'featureFlags' | 'updatedAt'>,
    value: string | number
  ) => {
    setDraftPlans((prev) =>
      prev.map((p) => (p.id === planId ? { ...p, [field]: value } : p))
    );
  };

  const handleToggleDraftFeatureFlag = (
    planId: StandaloneMbitePlanTier,
    flag: keyof StandaloneMbitePricingPlan['featureFlags']
  ) => {
    setDraftPlans((prev) =>
      prev.map((p) =>
        p.id === planId
          ? {
              ...p,
              featureFlags: {
                ...p.featureFlags,
                [flag]: !p.featureFlags[flag],
              },
            }
          : p
      )
    );
  };

  const handlePublishPlansSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stamped = draftPlans.map((p) => ({
      ...p,
      monthlyPriceNgn: Math.max(0, Number(p.monthlyPriceNgn) || 0),
      annualPriceNgn: Math.max(0, Number(p.annualPriceNgn) || 0),
      monthlyPriceUsd: Math.max(0, Number(p.monthlyPriceUsd) || 0),
      annualPriceUsd: Math.max(0, Number(p.annualPriceUsd) || 0),
      maxProductsLimit: Math.max(1, Number(p.maxProductsLimit) || 1),
      updatedAt: new Date().toISOString().slice(0, 10),
    }));
    onPublishPricingPlans(stamped);
    triggerToast(
      '✓ Published Mbite Pricing Updates! Live prices synced to the public pricing page and merchant upgrade screens.'
    );
  };

  // Tab 3: Moderation Queue Handlers
  const [modFilter, setModFilter] = useState<'all' | 'flagged' | 'unpublished' | 'cleared'>('all');

  const filteredModerationItems = useMemo(() => {
    if (modFilter === 'all') return moderationQueue;
    return moderationQueue.filter((item) => item.status === modFilter);
  }, [moderationQueue, modFilter]);

  const handleUnpublishModerationItem = (moderationId: string) => {
    const result = unpublishFlaggedModerationItem(
      moderationQueue,
      products,
      vendors,
      moderationId
    );
    setModerationQueue(result.updatedModeration);
    setProducts(result.updatedProducts);
    setVendors(result.updatedVendors);
    if (result.targetItem) {
      triggerToast(
        `✓ Unpublished violating ${result.targetItem.targetType}: "${result.targetItem.itemTitle}" (${result.targetItem.storeName}).`
      );
    }
  };

  const handleClearModerationFlag = (moderationId: string) => {
    setModerationQueue((prev) =>
      prev.map((m) => (m.id === moderationId ? { ...m, status: 'cleared' } : m))
    );
    triggerToast('✓ Listing cleared and approved for public storefront display.');
  };

  // Tab 4: Merchant Broadcasts State
  const [bcastTitle, setBcastTitle] = useState('');
  const [bcastMessage, setBcastMessage] = useState('');
  const [bcastAudience, setBcastAudience] = useState<'All' | StandaloneMbitePlanTier>('All');
  const [bcastChannels, setBcastChannels] = useState<
    ('WhatsApp' | 'Email' | 'Dashboard Banner')[]
  >(['WhatsApp', 'Dashboard Banner']);

  const toggleBroadcastChannel = (ch: 'WhatsApp' | 'Email' | 'Dashboard Banner') => {
    setBcastChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handleSendMerchantBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcastTitle.trim() || !bcastMessage.trim()) return;
    const recipientStores =
      bcastAudience === 'All'
        ? vendors
        : vendors.filter((v) => (v.planTier || 'Pro') === bcastAudience);

    const newBcast: StandaloneMbiteBroadcast = {
      id: `bcast-${Date.now()}`,
      title: bcastTitle.trim(),
      message: bcastMessage.trim(),
      audienceTier: bcastAudience,
      channels: bcastChannels.length > 0 ? bcastChannels : ['Dashboard Banner'],
      sentBy: 'MbiteOS Admin',
      sentAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      recipientsCount: recipientStores.length,
    };

    setBroadcasts((prev) => [newBcast, ...prev]);
    setBcastTitle('');
    setBcastMessage('');
    triggerToast(
      `✓ Broadcast "${newBcast.title}" dispatched to ${newBcast.recipientsCount} Mbite stores via ${newBcast.channels.join(', ')}.`
    );
  };

  // Tab 5: Centralized Support Inbox State
  const [supportSearch, setSupportSearch] = useState('');
  const [supportStatusFilter, setSupportStatusFilter] = useState<'All' | MbiteSupportTicketStatus>('All');
  const [selectedTicketId, setSelectedTicketId] = useState<string>(
    () => supportTickets[0]?.id || ''
  );
  const [adminReplyText, setAdminReplyText] = useState('');

  const supportCounts = useMemo(
    () => computeMbiteSupportCounts(supportTickets),
    [supportTickets]
  );

  const filteredSupportTickets = useMemo(
    () => filterMbiteSupportTickets(supportTickets, vendors, supportSearch, supportStatusFilter),
    [supportTickets, vendors, supportSearch, supportStatusFilter]
  );

  const selectedTicket = useMemo(() => {
    return (
      supportTickets.find((t) => t.id === selectedTicketId) ||
      filteredSupportTickets[0] ||
      supportTickets[0] ||
      null
    );
  }, [supportTickets, selectedTicketId, filteredSupportTickets]);

  const selectedTicketVendor = useMemo(() => {
    if (!selectedTicket) return null;
    return (
      vendors.find(
        (v) => v.id === selectedTicket.vendorId || v.storeSlug === selectedTicket.vendorSlug
      ) || null
    );
  }, [selectedTicket, vendors]);

  const handleSelectSupportTicket = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setSupportTickets((prev) =>
      prev.map((t) => (t.id === ticketId && t.unreadByAdmin ? { ...t, unreadByAdmin: false } : t))
    );
  };

  const handleSendAdminSupportReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !adminReplyText.trim()) return;
    setSupportTickets((prev) =>
      appendMbiteSupportMessage(prev, {
        ticketId: selectedTicket.id,
        senderRole: 'super_admin',
        senderName: 'Mbite Super Admin Support',
        body: adminReplyText,
      })
    );
    setAdminReplyText('');
    triggerToast(
      `✓ Reply sent to ${selectedTicketVendor?.storeName || selectedTicket.vendorSlug} (${selectedTicket.ticketRef}).`
    );
  };

  const handleUpdateTicketStatus = (ticketId: string, nextStatus: MbiteSupportTicketStatus) => {
    setSupportTickets((prev) => updateMbiteSupportTicketStatus(prev, ticketId, nextStatus));
    triggerToast(`✓ Ticket status updated to "${nextStatus}".`);
  };

  // Tab 6 & 7: Escrow Vault & Payouts (/app/admin/escrow) & Arbitration Command Center (/app/admin/disputes)
  const [escrowStatusFilter, setEscrowStatusFilter] = useState<'All' | MbiteEscrowVaultStatus>('All');
  const [escrowSearchQuery, setEscrowSearchQuery] = useState('');
  const [disputeFilterMode, setDisputeFilterMode] = useState<'escrow_frozen' | 'all'>('escrow_frozen');
  const [selectedDisputeOrderId, setSelectedDisputeOrderId] = useState<string>('');
  const [arbitrationNotesInput, setArbitrationNotesInput] = useState<string>('');
  const [splitBuyerPercent, setSplitBuyerPercent] = useState<number>(50);
  const [lastArbitrationBanner, setLastArbitrationBanner] = useState<{
    orderRef: string;
    summary: string;
    notifications: string[];
  } | null>(null);

  // Payout Release, Buyer Refund & Platform Account Config Modals
  const [payoutModalOrderId, setPayoutModalOrderId] = useState<string | null>(null);
  const [refundModalOrderId, setRefundModalOrderId] = useState<string | null>(null);
  const [refundModalNotes, setRefundModalNotes] = useState<string>('');
  const [configAccountsModalOpen, setConfigAccountsModalOpen] = useState<boolean>(false);
  const [draftEscrowAccounts, setDraftEscrowAccounts] = useState<PlatformEscrowAccountsConfig>(
    platformEscrowAccounts
  );
  const [newBankName, setNewBankName] = useState('');
  const [newBankNumber, setNewBankNumber] = useState('');
  const [newBankAccountName, setNewBankAccountName] = useState('MBITE ESCROW VAULT SETTLEMENT LTD');

  const openConfigureAccountsModal = () => {
    setDraftEscrowAccounts({
      ...platformEscrowAccounts,
      bankAccounts: platformEscrowAccounts.bankAccounts.map((b) => ({ ...b })),
      mobileMoney: { ...platformEscrowAccounts.mobileMoney },
      crypto: { ...platformEscrowAccounts.crypto },
    });
    setConfigAccountsModalOpen(true);
  };

  const handleAddDraftBankAccount = () => {
    const cleanNumber = newBankNumber.replace(/\s+/g, '');
    if (!newBankName.trim() || !cleanNumber) return;
    const nextAcc: PlatformEscrowBankAccount = {
      id: `mbite-escrow-bank-${Date.now()}`,
      bankName: newBankName.trim(),
      accountNumber: cleanNumber,
      accountName: newBankAccountName.trim() || 'MBITE ESCROW VAULT SETTLEMENT LTD',
      isPrimary: draftEscrowAccounts.bankAccounts.length === 0,
    };
    setDraftEscrowAccounts((prev) => ({
      ...prev,
      bankAccounts: [...prev.bankAccounts, nextAcc],
    }));
    setNewBankName('');
    setNewBankNumber('');
  };

  const handleSavePlatformEscrowAccountsForm = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: PlatformEscrowAccountsConfig = {
      ...draftEscrowAccounts,
      updatedAt: formatSupportTimestamp(new Date()),
    };
    onSavePlatformEscrowAccounts?.(updated);
    setConfigAccountsModalOpen(false);
    triggerToast('✓ Updated Mbite Official Platform Escrow Accounts. Live on all escrow checkouts.');
  };

  const [expandedEscrowDealId, setExpandedEscrowDealId] = useState<string | null>(null);
  const [globalBuyerSearchQuery, setGlobalBuyerSearchQuery] = useState<string>('');
  const [dealStatusFilter, setDealStatusFilter] = useState<
    'All' | MbiteEscrowDeal['status']
  >('All');

  const fallbackDualLedger = useMemo(
    () => createInitialDualCheckoutLedgerState(orders),
    [orders]
  );

  const resolvedGlobalBuyers = globalBuyers ?? fallbackDualLedger.globalBuyers;
  const resolvedEscrowDeals = escrowDeals ?? fallbackDualLedger.escrowDeals;
  const resolvedVirtualAccounts = virtualAccounts ?? fallbackDualLedger.virtualAccounts;
  const resolvedLedgerEntries = escrowLedgerEntries ?? fallbackDualLedger.ledgerEntries;

  const centralLedgerSummary = useMemo(
    () =>
      computeCentralEscrowLedgerSummary({
        deals: resolvedEscrowDeals,
        entries: resolvedLedgerEntries,
        globalBuyers: resolvedGlobalBuyers,
        virtualAccounts: resolvedVirtualAccounts,
      }),
    [resolvedEscrowDeals, resolvedLedgerEntries, resolvedGlobalBuyers, resolvedVirtualAccounts]
  );

  const filteredCentralDeals = useMemo(() => {
    const q = escrowSearchQuery.trim().toLowerCase();
    return resolvedEscrowDeals.filter((d) => {
      if (dealStatusFilter !== 'All' && d.status !== dealStatusFilter) return false;
      if (!q) return true;
      return (
        d.dealId.toLowerCase().includes(q) ||
        d.orderRef.toLowerCase().includes(q) ||
        d.buyerName.toLowerCase().includes(q) ||
        d.buyer_user_id.toLowerCase().includes(q) ||
        d.vendorName.toLowerCase().includes(q) ||
        d.vendorSlug.toLowerCase().includes(q) ||
        (d.virtualAccountNumber || '').toLowerCase().includes(q) ||
        (d.cryptoReferenceTag || '').toLowerCase().includes(q)
      );
    });
  }, [resolvedEscrowDeals, dealStatusFilter, escrowSearchQuery]);

  const filteredGlobalBuyers = useMemo(() => {
    const q = globalBuyerSearchQuery.trim().toLowerCase();
    if (!q) return resolvedGlobalBuyers;
    return resolvedGlobalBuyers.filter(
      (b) =>
        b.buyer_user_id.toLowerCase().includes(q) ||
        b.displayName.toLowerCase().includes(q) ||
        b.normalizedEmail.toLowerCase().includes(q) ||
        b.normalizedPhone.toLowerCase().includes(q) ||
        b.merchantSlugsVisited.some((slug) => slug.toLowerCase().includes(q)) ||
        b.orderRefs.some((ref) => ref.toLowerCase().includes(q))
    );
  }, [resolvedGlobalBuyers, globalBuyerSearchQuery]);

  const escrowTelemetry = useMemo(
    () =>
      computeSuperAdminEscrowTelemetry(
        orders,
        (amount, fromCurrency, toCurrency) =>
          convertMbiteAmount({ amountInBase: amount, fromCurrency, toCurrency }),
        'NGN'
      ),
    [orders]
  );

  const allEscrowOrders = useMemo(
    () => orders.filter((o) => getNormalizedEscrowStatus(o) !== null),
    [orders]
  );

  const filteredEscrowOrders = useMemo(() => {
    const q = escrowSearchQuery.trim().toLowerCase();
    return allEscrowOrders.filter((o) => {
      const normStatus = getNormalizedEscrowStatus(o);
      if (escrowStatusFilter !== 'All' && normStatus !== escrowStatusFilter) return false;
      if (!q) return true;
      const vendor = vendors.find((v) => v.storeSlug === o.vendorSlug);
      return (
        o.orderRef.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        o.buyerPhone.toLowerCase().includes(q) ||
        o.vendorSlug.toLowerCase().includes(q) ||
        (vendor?.storeName.toLowerCase().includes(q) ?? false) ||
        (o.trackingWaybill?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allEscrowOrders, escrowStatusFilter, escrowSearchQuery, vendors]);

  const arbitrationOrders = useMemo(() => {
    return allEscrowOrders.filter((o) => {
      const normStatus = getNormalizedEscrowStatus(o);
      if (disputeFilterMode === 'escrow_frozen') {
        return normStatus === 'escrow_frozen';
      }
      return (
        normStatus === 'escrow_frozen' ||
        Boolean(o.escrowDisputeReason) ||
        Boolean(o.arbitrationDecision)
      );
    });
  }, [allEscrowOrders, disputeFilterMode]);

  const activeArbitrationOrder = useMemo(() => {
    return (
      arbitrationOrders.find(
        (o) => o.id === selectedDisputeOrderId || o.orderRef === selectedDisputeOrderId
      ) ||
      allEscrowOrders.find(
        (o) => o.id === selectedDisputeOrderId || o.orderRef === selectedDisputeOrderId
      ) ||
      arbitrationOrders[0] ||
      allEscrowOrders[0] ||
      null
    );
  }, [arbitrationOrders, allEscrowOrders, selectedDisputeOrderId]);

  const handleExecuteArbitrationRuling = (
    orderId: string,
    decision: 'release_to_vendor' | 'refund_to_buyer'
  ) => {
    const targetOrder = orders.find((o) => o.id === orderId);
    const stamp = formatSupportTimestamp(new Date());
    const result = resolveSuperAdminEscrowArbitration({
      orders,
      supportTickets,
      vendors,
      orderId,
      decision,
      adminNotes: arbitrationNotesInput,
      timestampLabel: stamp,
    });
    if (setOrders) {
      setOrders(result.orders);
    }
    if (targetOrder) {
      onSettleEscrowDeal?.(
        targetOrder.escrowDealId || `ED-${targetOrder.orderRef}`,
        decision === 'release_to_vendor' ? 'release_to_merchant' : 'refund_to_buyer'
      );
    }
    setSupportTickets(result.supportTickets);
    setArbitrationNotesInput('');
    if (result.resolvedOrder) {
      setLastArbitrationBanner({
        orderRef: result.resolvedOrder.orderRef,
        summary: result.notificationSummary,
        notifications: result.resolvedOrder.notificationsSent || [],
      });
    }
    triggerToast(result.notificationSummary);
  };

  const handleExecutePartialSplitSettlement = (ord: StandaloneMbiteOrder) => {
    const heldPrincipal = getOrderVaultPrincipal(ord);
    const currency = ord.currency || 'NGN';
    const split = calculatePartialSplitSettlement({
      heldPrincipal,
      buyerRefundPercent: splitBuyerPercent,
      currency,
    });
    const stamp = formatSupportTimestamp(new Date());
    const noteBody =
      arbitrationNotesInput.trim() ||
      `Partial split settlement (${split.buyerRefundPercent}% Buyer Refund / ${split.sellerReleasePercent}% Seller Payout).`;

    if (setOrders) {
      setOrders(
        orders.map((o) =>
          o.id === ord.id
            ? {
                ...o,
                paymentStatus: 'paid',
                escrowStatus: 'released',
                fulfillmentStatus: 'delivered',
                settlementStatusLabel: `Split Settlement (${split.buyerRefundPercent}% Buyer / ${split.sellerReleasePercent}% Seller)`,
                escrowReleasedAt: stamp,
                arbitrationDecision: 'release_to_vendor',
                arbitrationNotes: noteBody,
                splitSettlement: {
                  buyerRefundPercent: split.buyerRefundPercent,
                  buyerRefundAmount: split.buyerRefundAmount,
                  sellerReleaseAmount: split.sellerReleaseAmount,
                  resolvedAt: stamp,
                  notes: noteBody,
                },
                orderMessages: [
                  ...(o.orderMessages || []),
                  {
                    id: `ord-msg-split-${Date.now()}`,
                    senderRole: 'system',
                    senderName: 'Mbite Arbitration Desk',
                    body: `Arbitration split executed: ${formatCurrency(split.buyerRefundAmount, currency)} (${split.buyerRefundPercent}%) refunded to buyer; ${formatCurrency(split.sellerReleaseAmount, currency)} (${split.sellerReleasePercent}%) settled to seller. Note: ${noteBody}`,
                    createdAt: stamp,
                  },
                ],
              }
            : o
        )
      );
    }

    onSettleEscrowDeal?.(
      ord.escrowDealId || `ED-${targetOrderOrRef(ord)}`,
      split.buyerRefundPercent >= 50 ? 'refund_to_buyer' : 'release_to_merchant'
    );
    setArbitrationNotesInput('');
    setLastArbitrationBanner({
      orderRef: ord.orderRef,
      summary: `Split Settlement Executed: ${split.buyerRefundPercent}% Buyer (${formatCurrency(split.buyerRefundAmount, currency)}) / ${split.sellerReleasePercent}% Seller (${formatCurrency(split.sellerReleaseAmount, currency)}).`,
      notifications: [
        `Buyer Refunded ${formatCurrency(split.buyerRefundAmount, currency)}`,
        `Seller Released ${formatCurrency(split.sellerReleaseAmount, currency)}`,
      ],
    });
    triggerToast(
      `✓ Executed ${split.buyerRefundPercent}/${split.sellerReleasePercent} split settlement on #${ord.orderRef}`
    );
  };

  const targetOrderOrRef = (ord: StandaloneMbiteOrder) => ord.orderRef;

  // Store Actions Handlers
  const handleSwitchStorePlanTier = (
    vendor: StandaloneMbiteVendor,
    newTier: StandaloneMbitePlanTier
  ) => {
    setVendors((prev) => applyMbiteStorePlanChange(prev, vendor.id, newTier));
    setOpenDropdownVendorId(null);
    setTierSubmenuVendorId(null);
    triggerToast(`✓ Changed ${vendor.storeName} plan tier to ${newTier}.`);
  };

  const handleToggleSuspendStore = (vendor: StandaloneMbiteVendor) => {
    const { updatedVendors, newStatus } = toggleMbiteStoreSuspension(vendors, vendor.id);
    setVendors(updatedVendors);
    setOpenDropdownVendorId(null);
    triggerToast(
      newStatus === 'Suspended'
        ? `⚠️ Suspended mbite.store/${vendor.storeSlug}. Public storefront visibility disabled.`
        : `✓ Activated mbite.store/${vendor.storeSlug}. Public storefront is now live.`
    );
  };

  const handleConfirmDeleteStore = () => {
    if (!storePendingDelete) return;
    const { updatedVendors, updatedProducts, deletedVendor } = deleteMbiteStoreById(
      vendors,
      products,
      storePendingDelete.id
    );
    setVendors(updatedVendors);
    setProducts(updatedProducts);
    setStorePendingDelete(null);
    setOpenDropdownVendorId(null);
    if (deletedVendor) {
      triggerToast(`Deleted store "${deletedVendor.storeName}" (mbite.store/${deletedVendor.storeSlug}).`);
    }
  };

  // ============================================================================
  // STRICT ROLE GUARD: auth.user.role === 'paysyncos_internal_admin'
  // ============================================================================
  if (!canAccessMbiteSuperAdmin(userRole)) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-lifi-canvas dark:bg-[#0E1015] text-[#0E1015] dark:text-white flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-lg w-full bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-8 text-center space-y-5 shadow-[0_12px_40px_rgba(14,16,21,0.06)]">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] font-mono text-[10px] font-semibold uppercase">
            403 Forbidden · Restricted Internal Control Tower
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Mbite Super Admin Authorization Required
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
            Access to Super Admin controls is strictly restricted to internal platform administrators (
            <span className="font-mono font-semibold text-[#059669] dark:text-[#10B981]">
              paysyncos_internal_admin
            </span>
            ). Standard merchant sessions cannot view platform-wide stores or treasury controls.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onSetUserRole('paysyncos_internal_admin')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Authenticate as Internal Admin</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Back to Mbite Landing
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pendingPayoutsCount = payoutRequests.filter(
    (r) => r.status === 'pending_approval'
  ).length;
  const flaggedModerationCount = moderationQueue.filter(
    (m) => m.status === 'flagged'
  ).length;

  const adminBreadcrumbMap: Record<MbiteAdminTab, string> = {
    stores: 'All Stores Directory',
    billing: 'Subscription & Pricing Plans',
    moderation: 'Content Moderation Queue',
    broadcast: 'Merchant Broadcasts',
    support: 'Support Inbox',
    escrow: 'Escrow Treasury & Ledger',
    disputes: 'Arbitration & Disputes',
    payouts: 'Wallet Rules & Payout Approvals',
    vault: 'Platform Vault Accounts & PSP Rails',
    settings: 'Settings / Diagnostics & Sandbox Wipe',
  };

  const adminNavSections: {
    title: string;
    items: {
      id: MbiteAdminTab;
      label: string;
      icon: React.ReactNode;
      badge?: string;
      badgeTone?: 'cobalt' | 'mint' | 'rose';
    }[];
  }[] = [
    {
      title: 'ESCROW & CUSTODY',
      items: [
        {
          id: 'vault',
          label: 'Platform Vault Accounts',
          icon: <KeyRound className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'escrow',
          label: 'Escrow Treasury & Ledger',
          icon: <Lock className="w-4 h-4 shrink-0" />,
          badge: String(escrowTelemetry.totalEscrowTransactions),
          badgeTone: 'cobalt',
        },
        {
          id: 'payouts',
          label: 'Payout Approvals',
          icon: <Wallet className="w-4 h-4 shrink-0" />,
          badge: String(pendingPayoutsCount),
          badgeTone: pendingPayoutsCount > 0 ? 'cobalt' : 'mint',
        },
        {
          id: 'disputes',
          label: 'Arbitration & Disputes',
          icon: <Scale className="w-4 h-4 shrink-0" />,
          badge: String(escrowTelemetry.frozenDisputesCount),
          badgeTone: escrowTelemetry.frozenDisputesCount > 0 ? 'rose' : 'mint',
        },
      ],
    },
    {
      title: 'PLATFORM GOVERNANCE',
      items: [
        {
          id: 'stores',
          label: 'All Stores Directory',
          icon: <Store className="w-4 h-4 shrink-0" />,
          badge: String(vendors.length),
          badgeTone: 'mint',
        },
        {
          id: 'billing',
          label: 'Plans & Pricing',
          icon: <CreditCard className="w-4 h-4 shrink-0" />,
        },
        {
          id: 'moderation',
          label: 'Content Moderation',
          icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
          badge: flaggedModerationCount > 0 ? String(flaggedModerationCount) : undefined,
          badgeTone: 'rose',
        },
      ],
    },
    {
      title: 'MERCHANT OPS',
      items: [
        {
          id: 'support',
          label: 'Support Inbox',
          icon: <Headphones className="w-4 h-4 shrink-0" />,
          badge: supportCounts.activeCount > 0 ? String(supportCounts.activeCount) : undefined,
          badgeTone: 'cobalt',
        },
        {
          id: 'broadcast',
          label: 'Merchant Broadcasts',
          icon: <Megaphone className="w-4 h-4 shrink-0" />,
        },
      ],
    },
    {
      title: 'SYSTEM & DIAGNOSTICS',
      items: [
        {
          id: 'settings',
          label: 'Settings / Diagnostics',
          icon: <Settings className="w-4 h-4 shrink-0" />,
        },
      ],
    },
  ];

  const renderAdminSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="p-3.5 pb-2">
        <button
          type="button"
          onClick={() => {
            handleSelectTab('escrow');
            setAdminMobileNavOpen(false);
          }}
          className="w-full p-2.5 rounded-[18px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] hover:border-[#4635F5]/40 transition-colors flex items-center gap-3 text-left cursor-pointer shadow-[0_2px_8px_rgba(14,16,21,0.03)]"
        >
          <span className="w-9 h-9 rounded-xl bg-[#4635F5] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
            M.
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#0E1015] dark:text-white truncate">
              Mbite Control Tower
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[#10B981] mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
              <span className="truncate">INTERNAL ADMIN</span>
            </div>
          </div>
        </button>
      </div>

      <nav aria-label="Mbite Super Admin Navigation Tabs" className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {adminNavSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-2.5 font-mono text-[10px] font-semibold tracking-wider text-[#4B5563] dark:text-slate-400 uppercase">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleSelectTab(item.id);
                      setAdminMobileNavOpen(false);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full px-3 py-2 rounded-full text-[13px] flex items-center justify-between gap-2 transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/20 border border-[#C7D2FE] dark:border-[#4635F5]/40 text-[#4635F5] dark:text-[#818CF8] font-semibold shadow-[0_2px_8px_rgba(70,53,245,0.08)]'
                        : 'border border-transparent text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white hover:bg-white/80 dark:hover:bg-[#151823]/70 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? 'text-[#4635F5] dark:text-[#818CF8]' : 'text-[#4B5563] dark:text-slate-400'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                          item.badgeTone === 'cobalt'
                            ? 'bg-[#4635F5] text-white'
                            : item.badgeTone === 'rose'
                            ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48]'
                            : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
        <button
          type="button"
          onClick={() => onSetUserRole('owner')}
          title="Test non-admin role restriction"
          className="w-full px-3 py-2 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] hover:border-[#4635F5]/40 text-[#4B5563] dark:text-slate-300 hover:text-[#0E1015] dark:hover:text-white font-mono text-[11px] font-semibold cursor-pointer transition-colors"
        >
          Simulate Non-Admin Role
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white flex">
      {/* Desktop Left Spatial Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-[#F8F9FC] dark:bg-[#0E1015] border-r border-[#E5E7EB] dark:border-[#262938] sticky top-0 h-screen">
        {renderAdminSidebar()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {adminMobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0E1015]/40 backdrop-blur-xs"
            onClick={() => setAdminMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#F8F9FC] dark:bg-[#0E1015] border-r border-[#E5E7EB] dark:border-[#262938] h-full flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-4 pt-3">
              <span className="font-mono text-[11px] font-semibold text-[#4B5563] dark:text-slate-400 uppercase">
                //control_tower
              </span>
              <button
                type="button"
                aria-label="Close admin navigation"
                onClick={() => setAdminMobileNavOpen(false)}
                className="p-1.5 rounded-full hover:bg-white dark:hover:bg-[#151823] text-[#4B5563] dark:text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderAdminSidebar()}
          </aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Spatial Breadcrumb Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-[#151823]/85 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#262938] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setAdminMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="font-mono text-[11px] text-[#4635F5] dark:text-[#818CF8] font-semibold shrink-0">
                //control_tower
              </span>
              <span className="text-[#E5E7EB] dark:text-[#262938]" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white truncate">
                {adminBreadcrumbMap[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <MbiteEcosystemSwitcher compact className="hidden md:inline-flex" />
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
              <span>Public Landing</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
            >
              <span>Vendor Cockpit</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Container */}
        <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24">
          {adminToast && (
            <div className="p-3.5 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#065F46] dark:text-[#10B981] text-xs font-semibold flex items-center justify-between gap-3">
              <span>{adminToast}</span>
              <button
                type="button"
                onClick={() => setAdminToast(null)}
                className="font-mono text-[#059669] dark:text-[#10B981] hover:opacity-80 cursor-pointer px-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* 1. HIGH-LEVEL KPI METRIC CARDS */}
          <section
            aria-label="Mbite Super Admin High-Level KPIs"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-[#4B5563] dark:text-slate-400 uppercase">
                TOTAL ACTIVE STORES
              </div>
              <div className="font-mono text-2xl font-bold text-[#0E1015] dark:text-white tabular-nums tracking-tight">
                {kpis.totalActiveStores}
                <span className="text-xs font-normal text-[#4B5563] dark:text-slate-400 ml-1.5">
                  / {kpis.totalStoresCount} total
                </span>
              </div>
              <div className="font-mono text-[11px] font-medium text-[#10B981]">
                Live on mbite.store
              </div>
            </div>

            <div className="bg-lifi-routing-wash dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-[#4635F5] dark:text-[#818CF8] uppercase">
                MONTHLY RECURRING REVENUE
              </div>
              <div className="font-mono text-2xl font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-tight">
                {formatCurrency(kpis.monthlyRecurringRevenueNgn, 'NGN')}
              </div>
              <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                ${kpis.monthlyRecurringRevenueUsd.toFixed(2)} USD / mo
              </div>
            </div>

            <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-[#4B5563] dark:text-slate-400 uppercase">
                TOTAL PRODUCTS HOSTED
              </div>
              <div className="font-mono text-2xl font-bold text-[#0E1015] dark:text-white tabular-nums tracking-tight">
                {kpis.totalProductsHosted.toLocaleString()}
              </div>
              <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                Active merchant catalog SKUs
              </div>
            </div>

            <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-[#4B5563] dark:text-slate-400 uppercase">
                PENDING CUSTOM DOMAINS
              </div>
              <div className="font-mono text-2xl font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-tight">
                {kpis.pendingCustomDomainRequests}
              </div>
              <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                Awaiting DNS CNAME SSL check
              </div>
            </div>
          </section>

        {/* ==========================================================================
            TAB 1: ALL STORES DIRECTORY (/app/admin/mbite/stores)
           ========================================================================== */}
        {activeTab === 'stores' && (
          <section className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-visible">
            {/* Search & Filter Bar */}
            <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                  Mbite Standalone Stores Directory
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  Search stores by name, slug, or owner email; impersonate merchant views, switch plan tiers, or suspend violating storefronts.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[260px]">
                  <Search className="w-4 h-4 text-[#4B5563] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search stores by name, slug, or owner email"
                    placeholder="Search store name, slug, or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="flex items-center gap-1 bg-[#F8F9FC] dark:bg-[#0E1015] p-1 rounded-full border border-[#E5E7EB] dark:border-[#262938]">
                  {(['All', 'Active', 'Suspended', 'Trial'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
                        statusFilter === status
                          ? 'bg-[#4635F5] text-white'
                          : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Store Management Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                    <th className="py-3 px-4">Store Name</th>
                    <th className="py-3 px-4">Slug URL</th>
                    <th className="py-3 px-4">Owner Phone / Email</th>
                    <th className="py-3 px-4 text-right">Products Count</th>
                    <th className="py-3 px-4 text-center">Plan Tier</th>
                    <th className="py-3 px-4 text-center">Status Badge</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                  {filteredVendors.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#4B5563] dark:text-slate-400">
                        No Mbite stores match your current search or status filter.
                      </td>
                    </tr>
                  ) : (
                    filteredVendors.map((vendor) => {
                      const status = vendor.status || 'Active';
                      const tier = vendor.planTier || 'Pro';
                      const prodCount = productCountBySlug[vendor.storeSlug] ?? 0;
                      const isMenuOpen = openDropdownVendorId === vendor.id;
                      const isTierSubmenuOpen = tierSubmenuVendorId === vendor.id;

                      return (
                        <tr key={vendor.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-extrabold text-[#0E1015] dark:text-white">{vendor.storeName}</div>
                            <div className="text-[11px] text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>{vendor.ownerFullName}</span>
                              {vendor.kycStatus === 'verified' && (
                                <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-[9px] font-bold">
                                  KYC {vendor.kycVerificationType}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => onNavigate(`/mbite/${vendor.storeSlug}`)}
                              className="font-mono text-xs font-bold text-[#10B981] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>mbite.store/{vendor.storeSlug}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            {vendor.customDomainRequest?.status === 'pending' && (
                              <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] mt-0.5">
                                Custom Domain Pending: {vendor.customDomainRequest.domain}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-mono text-xs font-semibold text-[#0E1015] dark:text-slate-200">
                              {vendor.whatsappPhone}
                            </div>
                            <div className="text-[11px] text-[#4B5563] dark:text-slate-400">{vendor.email}</div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono text-sm font-extrabold text-[#0E1015] dark:text-white tabular-nums">
                            {prodCount}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase border ${
                                tier === 'Pro'
                                  ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                  : tier === 'Starter'
                                  ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                  : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                              }`}
                            >
                              {tier}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase border ${
                                status === 'Active'
                                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                  : status === 'Trial'
                                  ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                  : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                              }`}
                            >
                              {status}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right relative">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                aria-label={`Actions for ${vendor.storeName}`}
                                onClick={() => {
                                  setOpenDropdownVendorId(isMenuOpen ? null : vendor.id);
                                  setTierSubmenuVendorId(null);
                                }}
                                className="px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#1E2235] text-[#0E1015] dark:text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>Actions</span>
                                <MoreVertical className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400" />
                              </button>
                            </div>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                aria-label={`Super Admin Actions for ${vendor.storeName}`}
                                className="absolute right-4 mt-1.5 w-60 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] shadow-xl z-50 text-left py-1.5 divide-y divide-[#E5E7EB] dark:divide-[#262938]"
                              >
                                <div className="py-1">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenDropdownVendorId(null);
                                      onImpersonateVendor(vendor.storeSlug);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-bold text-[#0E1015] dark:text-white hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] flex items-center gap-2 cursor-pointer"
                                  >
                                    <UserCheck className="w-4 h-4 text-[#10B981]" />
                                    <span>Impersonate Store</span>
                                  </button>

                                  <div className="relative">
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() =>
                                        setTierSubmenuVendorId(
                                          isTierSubmenuOpen ? null : vendor.id
                                        )
                                      }
                                      className="w-full px-3.5 py-2 text-xs font-bold text-[#0E1015] dark:text-white hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                                        <span>Change Plan Tier</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                                        {tier} ▾
                                      </span>
                                    </button>

                                    {isTierSubmenuOpen && (
                                      <div className="px-3 py-2 bg-[#F8F9FC] dark:bg-[#0E1015] border-y border-[#E5E7EB] dark:border-[#262938] flex items-center gap-1.5">
                                        {(['Free', 'Starter', 'Pro'] as const).map((tOption) => (
                                          <button
                                            key={tOption}
                                            type="button"
                                            onClick={() =>
                                              handleSwitchStorePlanTier(vendor, tOption)
                                            }
                                            className={`flex-1 py-1 px-2 rounded-full text-[11px] font-mono font-bold cursor-pointer border ${
                                              tier === tOption
                                                ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                                : 'bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                                            }`}
                                          >
                                            {tOption}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => handleToggleSuspendStore(vendor)}
                                    className="w-full px-3.5 py-2 text-xs font-bold text-[#E11D48] hover:bg-[#FFF1F2] dark:hover:bg-[#E11D48]/10 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Ban className="w-4 h-4 text-[#E11D48]" />
                                    <span>
                                      {status === 'Suspended'
                                        ? 'Activate Store'
                                        : 'Suspend / Activate Store'}
                                    </span>
                                  </button>
                                </div>

                                <div className="py-1">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenDropdownVendorId(null);
                                      setStorePendingDelete(vendor);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-bold text-[#E11D48] hover:bg-[#FFF1F2] dark:hover:bg-[#E11D48]/10 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 text-[#E11D48]" />
                                    <span>Delete Store</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 2: SUBSCRIPTION & PRICING PLANS PUBLISHER (/app/admin/mbite/billing)
           ========================================================================== */}
        {activeTab === 'billing' && (
          <form onSubmit={handlePublishPlansSubmit} className="space-y-6">
            <div className="bg-lifi-routing-wash dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0] dark:border-[#10B981]/30">
                  LIVE SAAS PRICING ENGINE
                </span>
                <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white mt-1.5">
                  Mbite Plan Editor &amp; Instant Pricing Publisher
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  Update plan names, monthly/annual prices in NGN &amp; USD, maximum product limits, and feature entitlements. Publishing pushes live to the public Mbite landing page and vendor upgrade screens.
                </p>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Publish Pricing Updates</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {draftPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] p-5 space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                      <span className="px-3 py-1 rounded-full bg-[#4635F5] text-white font-mono text-xs font-bold uppercase">
                        {plan.id} Tier
                      </span>
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                        Updated: {plan.updatedAt}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                        Plan Display Name
                      </label>
                      <input
                        type="text"
                        aria-label={`${plan.id} Plan Display Name`}
                        value={plan.name}
                        onChange={(e) =>
                          handleUpdateDraftPlanField(plan.id, 'name', e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs font-extrabold text-[#0E1015] dark:text-white"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#4B5563] dark:text-slate-400 mb-1">
                          Monthly Price (Base Currency)
                        </label>
                        <input
                          type="number"
                          min="0"
                          aria-label={`${plan.id} Monthly Price NGN`}
                          value={plan.monthlyPriceNgn}
                          onChange={(e) =>
                            handleUpdateDraftPlanField(
                              plan.id,
                              'monthlyPriceNgn',
                              Number(e.target.value)
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4B5563] dark:text-slate-400 mb-1">
                          Annual Price (Base Currency)
                        </label>
                        <input
                          type="number"
                          min="0"
                          aria-label={`${plan.id} Annual Price NGN`}
                          value={plan.annualPriceNgn}
                          onChange={(e) =>
                            handleUpdateDraftPlanField(
                              plan.id,
                              'annualPriceNgn',
                              Number(e.target.value)
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#4B5563] dark:text-slate-400 mb-1">
                          Monthly Price (USD $)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          aria-label={`${plan.id} Monthly Price USD`}
                          value={plan.monthlyPriceUsd}
                          onChange={(e) =>
                            handleUpdateDraftPlanField(
                              plan.id,
                              'monthlyPriceUsd',
                              Number(e.target.value)
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#4B5563] dark:text-slate-400 mb-1">
                          Annual Price (USD $)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          aria-label={`${plan.id} Annual Price USD`}
                          value={plan.annualPriceUsd}
                          onChange={(e) =>
                            handleUpdateDraftPlanField(
                              plan.id,
                              'annualPriceUsd',
                              Number(e.target.value)
                            )
                          }
                          className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#4B5563] dark:text-slate-400 mb-1">
                        Maximum Product Catalog Limit (SKUs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        aria-label={`${plan.id} Max Products Limit`}
                        value={plan.maxProductsLimit}
                        onChange={(e) =>
                          handleUpdateDraftPlanField(
                            plan.id,
                            'maxProductsLimit',
                            Number(e.target.value)
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                      />
                    </div>

                    {/* Feature Flags */}
                    <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938] space-y-2">
                      <div className="text-[11px] font-extrabold uppercase text-[#4B5563] dark:text-slate-400 font-mono">
                        Feature Entitlement Flags
                      </div>

                      {(
                        [
                          ['customDomainSupport', 'Custom Domain Support (.com / .ng)'],
                          ['analyticsAccess', 'Sales & Click-Through Analytics Access'],
                          ['verifiedKycBadge', 'Anti-Fraud KYC Verified Trust Seal'],
                          ['priorityWhatsAppRouting', '1-Click WhatsApp Checkout Routing'],
                        ] as const
                      ).map(([flagKey, label]) => (
                        <label
                          key={flagKey}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-[#0E1015] dark:text-slate-200">{label}</span>
                          <input
                            type="checkbox"
                            checked={plan.featureFlags[flagKey]}
                            onChange={() => handleToggleDraftFeatureFlag(plan.id, flagKey)}
                            className="w-4 h-4 accent-[#10B981] rounded cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </form>
        )}

        {/* ==========================================================================
            TAB 3: CONTENT MODERATION QUEUE (/app/admin/mbite/moderation)
           ========================================================================== */}
        {activeTab === 'moderation' && (
          <section className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden">
            <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                  Mbite Content Moderation &amp; Anti-Scam Queue
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  Review stores or products flagged by automated filters or buyer reports and instantly unpublish violating listings.
                </p>
              </div>

              <div className="flex items-center gap-1 bg-[#F8F9FC] dark:bg-[#0E1015] p-1 rounded-full border border-[#E5E7EB] dark:border-[#262938]">
                {(['all', 'flagged', 'unpublished', 'cleared'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setModFilter(st)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase cursor-pointer transition ${
                      modFilter === st
                        ? 'bg-[#4635F5] text-white'
                        : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
              {filteredModerationItems.map((item) => (
                <div
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase ${
                          item.severity === 'high'
                            ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border border-[#FECDD3] dark:border-[#E11D48]/30'
                            : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border border-[#C7D2FE] dark:border-[#4635F5]/30'
                        }`}
                      >
                        {item.severity} severity • {item.flaggedSource}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#10B981]">
                        mbite.store/{item.storeSlug}
                      </span>
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                        • {item.reportedAt}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      {item.itemTitle}{' '}
                      <span className="text-xs font-normal text-[#4B5563] dark:text-slate-400">
                        ({item.storeName})
                      </span>
                    </h3>

                    <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">{item.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-bold uppercase border ${
                        item.status === 'flagged'
                          ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                          : item.status === 'unpublished'
                          ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                          : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                      }`}
                    >
                      {item.status}
                    </span>

                    {item.status !== 'unpublished' && (
                      <button
                        type="button"
                        onClick={() => handleUnpublishModerationItem(item.id)}
                        className="px-4 py-2 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Unpublish Listing</span>
                      </button>
                    )}

                    {item.status === 'flagged' && (
                      <button
                        type="button"
                        onClick={() => handleClearModerationFlag(item.id)}
                        className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Approve / Clear Flag</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 4: MERCHANT BROADCASTS (/app/admin/mbite/broadcast)
           ========================================================================== */}
        {activeTab === 'broadcast' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSendMerchantBroadcast}
              className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] p-5 space-y-4 text-xs"
            >
              <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  Dispatch Merchant Broadcast
                </h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
                  Send platform announcements to Mbite vendors via WhatsApp, Email, and Vendor Cockpit banners.
                </p>
              </div>

              <div>
                <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">Broadcast Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Holiday Traffic Surge Readiness"
                  value={bcastTitle}
                  onChange={(e) => setBcastTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">
                  Target Vendor Plan Segment
                </label>
                <select
                  value={bcastAudience}
                  onChange={(e) => setBcastAudience(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                >
                  <option value="All">All Mbite Stores ({vendors.length})</option>
                  <option value="Pro">Pro Tier Vendors Only</option>
                  <option value="Starter">Starter Tier Vendors Only</option>
                  <option value="Free">Free Tier Vendors Only</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">Delivery Channels</label>
                <div className="flex flex-wrap gap-2">
                  {(['WhatsApp', 'Email', 'Dashboard Banner'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleBroadcastChannel(ch)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                        bcastChannels.includes(ch)
                          ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981]'
                          : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400'
                      }`}
                    >
                      {bcastChannels.includes(ch) ? '✓ ' : ''}
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1">Announcement Message *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Write your announcement to Mbite merchants..."
                  value={bcastMessage}
                  onChange={(e) => setBcastMessage(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
              >
                <Send className="w-4 h-4" />
                <span>Send Merchant Broadcast</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  Recent Platform Broadcast Log ({broadcasts.length})
                </h2>
                <span className="font-mono text-xs text-[#4B5563] dark:text-slate-400">Live Delivery Feed</span>
              </div>

              <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                {broadcasts.map((b) => (
                  <div key={b.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-[#0E1015] dark:text-white">{b.title}</span>
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">{b.sentAt}</span>
                    </div>
                    <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">{b.message}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px]">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 font-bold">
                        Segment: {b.audienceTier} ({b.recipientsCount} stores)
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border border-[#A7F3D0] dark:border-[#10B981]/30 font-bold">
                        Channels: {b.channels.join(' + ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==========================================================================
            TAB 5: CENTRALIZED SUPPORT INBOX (/app/admin/mbite/support & /app/admin/support)
           ========================================================================== */}
        {activeTab === 'support' && (
          <section
            aria-label="Mbite Super Admin Support Command Center"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
          >
            {/* Left 4 Cols: All Merchant Threads + Status Filters */}
            <div className="lg:col-span-4 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden">
              <div className="p-4 border-b border-[#E5E7EB] dark:border-[#262938] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                      Merchant Support Inbox
                    </h2>
                    <p className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                      {supportCounts.open} Open • {supportCounts.inProgress} In Progress • {supportCounts.resolved} Resolved
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-[10px] font-bold">
                    LIVE SYNC
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search support threads by store, slug, email, or ticket"
                    placeholder="Search store, slug, or ticket #..."
                    value={supportSearch}
                    onChange={(e) => setSupportSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Open', 'In Progress', 'Resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSupportStatusFilter(st)}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition border ${
                        supportStatusFilter === st
                          ? 'bg-[#4635F5] text-white border-[#4635F5]'
                          : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 border-[#E5E7EB] dark:border-[#262938]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] max-h-[600px] overflow-y-auto">
                {filteredSupportTickets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#4B5563] dark:text-slate-400">
                    No merchant support tickets match this filter.
                  </div>
                ) : (
                  filteredSupportTickets.map((ticket) => {
                    const vendor = vendors.find(
                      (v) => v.id === ticket.vendorId || v.storeSlug === ticket.vendorSlug
                    );
                    const isSelected = selectedTicket?.id === ticket.id;
                    const lastMsg = ticket.messages[ticket.messages.length - 1];

                    return (
                      <button
                        key={ticket.id}
                        type="button"
                        onClick={() => handleSelectSupportTicket(ticket.id)}
                        className={`w-full text-left p-4 space-y-1.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 border-l-4 border-l-[#4635F5]'
                            : 'hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {ticket.unreadByAdmin && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"
                                title="Unread merchant reply"
                              />
                            )}
                            <span className="font-mono text-[11px] font-bold text-[#4B5563] dark:text-slate-400">
                              #{ticket.ticketRef}
                            </span>
                            <span className="text-xs font-extrabold text-[#0E1015] dark:text-white truncate">
                              {vendor?.storeName || ticket.vendorSlug}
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

                        <div className="text-xs font-bold text-[#0E1015] dark:text-slate-200 line-clamp-1">
                          {ticket.subject}
                        </div>

                        <div className="text-[11px] text-[#4B5563] dark:text-slate-400 line-clamp-1">
                          {lastMsg?.body}
                        </div>

                        <div className="flex items-center justify-between pt-0.5 font-mono text-[10px] text-[#4B5563] dark:text-slate-500">
                          <span>mbite.store/{ticket.vendorSlug}</span>
                          <span>{ticket.updatedAt}</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right 8 Cols: Active Chat Thread + Merchant Metadata + 1-Click Ticket Resolution */}
            <div className="lg:col-span-8 space-y-4">
              {selectedTicket ? (
                <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden flex flex-col">
                  {/* Merchant Metadata Card */}
                  <div className="bg-lifi-routing-wash dark:bg-[#0E1015] border-b border-[#E5E7EB] dark:border-[#262938] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#4635F5] text-white">
                            #{selectedTicket.ticketRef}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300 font-mono text-[10px] font-bold uppercase">
                            {selectedTicket.category}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase border ${
                              selectedTicket.status === 'Open'
                                ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                                : selectedTicket.status === 'In Progress'
                                ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#C7D2FE] dark:border-[#4635F5]/30'
                                : 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                            }`}
                          >
                            {selectedTicket.status}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                          {selectedTicket.subject}
                        </h3>
                      </div>

                      {/* Ticket Status Transition & 1-Click Resolve */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['Open', 'In Progress'] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleUpdateTicketStatus(selectedTicket.id, st)}
                            className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                              selectedTicket.status === st
                                ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                : 'bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleUpdateTicketStatus(selectedTicket.id, 'Resolved')}
                          disabled={selectedTicket.status === 'Resolved'}
                          className="px-3.5 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {selectedTicket.status === 'Resolved'
                              ? 'Ticket Resolved'
                              : 'Resolve Ticket'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Merchant Metadata Strip */}
                    <div
                      aria-label="Merchant Metadata"
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]"
                    >
                      <div className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold">
                          Store Name
                        </div>
                        <div className="text-xs font-extrabold text-[#0E1015] dark:text-white truncate">
                          {selectedTicketVendor?.storeName || selectedTicket.vendorSlug}
                        </div>
                      </div>

                      <div className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold">
                          Store Slug
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(
                              `/mbite/${selectedTicketVendor?.storeSlug || selectedTicket.vendorSlug}`
                            )
                          }
                          className="w-full text-left font-mono text-xs font-bold text-[#10B981] hover:underline truncate block cursor-pointer"
                        >
                          mbite.store/{selectedTicketVendor?.storeSlug || selectedTicket.vendorSlug}
                        </button>
                      </div>

                      <div className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold flex items-center gap-1">
                          <Mail className="w-3 h-3 shrink-0" /> Email
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-[#0E1015] dark:text-slate-200 truncate">
                          {selectedTicketVendor?.email || 'vendor@mbite.store'}
                        </div>
                      </div>

                      <div className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold flex items-center gap-1">
                          <Phone className="w-3 h-3 shrink-0" /> WhatsApp
                        </div>
                        <div className="font-mono text-[11px] font-bold text-[#0E1015] dark:text-slate-200 truncate">
                          {selectedTicketVendor?.whatsappPhone || 'Not listed'}
                        </div>
                      </div>

                      <div className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold">
                          Active Plan
                        </div>
                        <div className="font-mono text-xs font-extrabold text-[#4635F5] dark:text-[#818CF8] uppercase truncate">
                          {selectedTicketVendor?.planTier || 'Pro'} Plan
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Conversation History */}
                  <div className="p-5 space-y-4 bg-[#F8F9FC] dark:bg-[#0E1015] min-h-[300px] max-h-[420px] overflow-y-auto">
                    {selectedTicket.messages.map((msg) => {
                      const isAdmin = msg.senderRole === 'super_admin';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-[18px] px-4 py-3 text-xs leading-relaxed border ${
                              isAdmin
                                ? 'bg-[#4635F5] text-white border-[#4635F5]'
                                : 'bg-white dark:bg-[#151823] text-[#0E1015] dark:text-slate-200 border-[#E5E7EB] dark:border-[#262938]'
                            }`}
                          >
                            <div
                              className={`flex items-center gap-2 mb-1 font-mono text-[10px] font-bold ${
                                isAdmin ? 'text-white/80' : 'text-[#4B5563] dark:text-slate-400'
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

                  {/* Super Admin Instant Reply Composer */}
                  <form
                    onSubmit={handleSendAdminSupportReply}
                    className="p-4 bg-white dark:bg-[#151823] border-t border-[#E5E7EB] dark:border-[#262938] flex flex-col sm:flex-row gap-3"
                  >
                    <input
                      type="text"
                      aria-label="Write a Super Admin support reply"
                      placeholder={`Reply to ${selectedTicketVendor?.storeName || selectedTicket.vendorSlug} in real time...`}
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white font-medium"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyText.trim()}
                      className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Reply</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] p-12 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-[#4B5563]/40 dark:text-slate-600 mx-auto" />
                  <div className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                    Select a merchant support thread
                  </div>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400">
                    Choose a ticket on the left to inspect store metadata and respond in real time.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 6: CENTRAL ESCROW LEDGER & RECONCILIATION (/app/admin/escrow)
           ========================================================================== */}
        {activeTab === 'escrow' && (
          <section aria-label="Super Admin Escrow Vault & Payouts" className="space-y-6">
            {/* Funded Buyer Transfer Alert Banner */}
            {escrowTelemetry.fundedOrdersCount > 0 && (
              <div
                role="status"
                className="p-4 rounded-[20px] bg-lifi-routing-wash dark:bg-[#151823] border border-[#C7D2FE] dark:border-[#4635F5]/30 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-[#EEF0FF] dark:bg-[#4635F5]/20 border border-[#C7D2FE] dark:border-[#4635F5]/40 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-extrabold text-[#0E1015] dark:text-white">
                      {escrowTelemetry.fundedOrdersCount} New Buyer Escrow Transfer
                      {escrowTelemetry.fundedOrdersCount === 1 ? '' : 's'} Logged Into Mbite Central Vault (
                      <span className="font-mono">
                        {formatCurrency(escrowTelemetry.fundedOrdersAmount, 'NGN')}
                      </span>
                      )
                    </div>
                    <div className="text-[#4B5563] dark:text-slate-300">
                      Review deal-specific virtual accounts &amp; transfer references, then release merchant payouts when delivered.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEscrowStatusFilter('escrow_funded')}
                  className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold text-xs cursor-pointer transition"
                >
                  Filter Funded ({escrowTelemetry.fundedOrdersCount})
                </button>
              </div>
            )}

            {/* Real-Time Financial Telemetry Cards (4 Metrics) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-lifi-routing-wash dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4635F5] dark:text-[#818CF8]">
                    RING-FENCED ESCROW LIABILITY (HELD)
                  </span>
                  <Lock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                </div>
                <div
                  data-testid="escrow-vault-total-funds"
                  className="font-mono text-2xl font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.totalFundsInEscrowVault, 'NGN')}
                </div>
                <div className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                  {escrowTelemetry.fundedOrdersCount} funded · {escrowTelemetry.pendingPayoutReleasesCount - escrowTelemetry.fundedOrdersCount} held · {escrowTelemetry.frozenDisputesCount} disputed
                </div>
              </div>

              <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] dark:text-slate-400">
                    PLATFORM ESCROW FEE REVENUE (EARNED)
                  </span>
                  <TrendingUp className="w-4 h-4 text-[#10B981] shrink-0" />
                </div>
                <div
                  data-testid="escrow-platform-fees-collected"
                  className="font-mono text-2xl font-bold text-[#10B981] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.platformEscrowFeesCollected, 'NGN')}
                </div>
                <div className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                  Net fee: {formatCurrency(centralLedgerSummary.totalNetPlatformFeeNgn, 'NGN')} · Cost: {formatCurrency(centralLedgerSummary.totalGatewayCostNgn, 'NGN')}
                </div>
              </div>

              <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] dark:text-slate-400">
                    PENDING &amp; RELEASED PAYOUTS
                  </span>
                  <Truck className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                </div>
                <div
                  data-testid="escrow-pending-payout-releases"
                  className="font-mono text-2xl font-bold text-[#0E1015] dark:text-white tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.pendingPayoutReleasesAmount, 'NGN')}
                </div>
                <div className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                  Released Payouts: {formatCurrency(centralLedgerSummary.totalReleasedVolumeNgn, 'NGN')} ({centralLedgerSummary.releasedDealsCount} deals)
                </div>
              </div>

              <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] dark:text-slate-400">
                    ACTIVE DYNAMIC ACCOUNTS &amp; DISPUTES
                  </span>
                  <ShieldAlert className="w-4 h-4 text-[#E11D48] shrink-0" />
                </div>
                <div
                  data-testid="escrow-disputed-funds"
                  className="font-mono text-2xl font-bold text-[#E11D48] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.frozenDisputesAmount, 'NGN')}
                </div>
                <div className="text-[11px] text-[#4B5563] dark:text-slate-400 font-mono">
                  {centralLedgerSummary.activeDynamicAccountsCount} active dynamic NUBAN/crypto · {centralLedgerSummary.uniqueGlobalBuyersCount} global buyers
                </div>
              </div>
            </div>

            {/* Central Double-Entry Integrity + Official Escrow Accounts Summary Strip */}
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981]">
                    CENTRAL ESCROW ACCOUNTS ACTIVE
                  </span>
                  <span
                    className={`font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                      centralLedgerSummary.unbalancedDealsCount === 0
                        ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8]'
                        : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48]'
                    }`}
                  >
                    {centralLedgerSummary.unbalancedDealsCount === 0
                      ? `DOUBLE-ENTRY BALANCED · ${resolvedLedgerEntries.length} ENTRIES`
                      : `${centralLedgerSummary.unbalancedDealsCount} UNBALANCED DEAL(S)`}
                  </span>
                  <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                    Updated {platformEscrowAccounts.updatedAt}
                  </span>
                </div>
                <div className="text-xs text-[#4B5563] dark:text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {platformEscrowAccounts.bankAccounts[0] && (
                    <span className="font-mono">
                      <strong className="text-[#0E1015] dark:text-white">
                        {platformEscrowAccounts.bankAccounts[0].bankName}
                      </strong>{' '}
                      • {platformEscrowAccounts.bankAccounts[0].accountNumber}
                    </span>
                  )}
                  <span className="font-mono text-[#4B5563] dark:text-slate-400">
                    MoMo: {platformEscrowAccounts.mobileMoney.number}
                  </span>
                  <span className="font-mono text-[#4B5563] dark:text-slate-400">
                    TRC20: {platformEscrowAccounts.crypto.trc20Address.slice(0, 12)}...
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={openConfigureAccountsModal}
                className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0 transition whitespace-nowrap shadow-[0_4px_14px_rgba(70,53,245,0.22)]"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Configure Platform Escrow Accounts</span>
              </button>
            </div>

            {/* MAPPED CENTRAL ESCROW RECONCILIATION LEDGER (escrow_deals & virtual_accounts) */}
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_4px_20px_rgba(14,16,21,0.04)] overflow-hidden">
              <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] inline-flex items-center gap-1">
                      <Layers className="w-3 h-3" />
                      DOUBLE-ENTRY RECONCILIATION
                    </span>
                    <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                      {resolvedEscrowDeals.length} Deals · {resolvedVirtualAccounts.length} Deal Virtual Accounts
                    </span>
                  </div>
                  <h2 className="text-[15px] font-bold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                    Escrow Treasury &amp; Double-Entry Reconciliation Ledger
                  </h2>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400">
                    Maps every <code className="font-mono">Dynamic NUBAN / Crypto Ref</code> → <code className="font-mono">Deal ID</code> → <code className="font-mono">Buyer</code> → <code className="font-mono">Seller</code> → <code className="font-mono">Gross Amount</code> → <code className="font-mono">Gateway Cost</code> → <code className="font-mono">Net Platform Fee</code> → <code className="font-mono">Status</code>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search mapped treasury ledger"
                      value={escrowSearchQuery}
                      onChange={(e) => setEscrowSearchQuery(e.target.value)}
                      placeholder="Search NUBAN, Deal ID, buyer..."
                      className="pl-8 pr-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white w-52"
                    />
                  </div>
                  <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] overflow-x-auto max-w-full">
                    {(
                      [
                        { key: 'All', label: 'All Deals' },
                        { key: 'funded_held', label: 'Funds Locked' },
                        { key: 'disputed_frozen', label: 'Disputed' },
                        { key: 'released_to_merchant', label: 'Released' },
                        { key: 'refunded_to_buyer', label: 'Refunded' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => setDealStatusFilter(f.key)}
                        className={`px-3 py-1 rounded-full font-mono text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                          dealStatusFilter === f.key
                            ? 'bg-[#4635F5] text-white'
                            : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                      <th className="py-3 px-4">Dynamic NUBAN / Crypto Ref</th>
                      <th className="py-3 px-4">Deal ID</th>
                      <th className="py-3 px-4">Buyer</th>
                      <th className="py-3 px-4">Seller</th>
                      <th className="py-3 px-4 text-right">Gross Amount</th>
                      <th className="py-3 px-4 text-right">Gateway Cost</th>
                      <th className="py-3 px-4 text-right">Net Platform Fee</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                    {filteredCentralDeals.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-xs text-[#4B5563] dark:text-slate-400">
                          No mapped escrow deals match the active filter.
                        </td>
                      </tr>
                    ) : (
                      filteredCentralDeals.map((deal) => {
                        const bal = verifyDealLedgerBalanced(deal.dealId, resolvedLedgerEntries);
                        const dealEntries = resolvedLedgerEntries.filter(
                          (e) => e.dealId === deal.dealId
                        );
                        const feeCost = calculateEscrowGatewayCost({
                          grossAmount: deal.grossAmount,
                          escrowFeeTotal: deal.escrowFeeTotal,
                          rail: deal.collectionRail,
                          currency: deal.currency,
                        });
                        const gatewayCostVal = deal.gatewayCost ?? feeCost.gatewayCost;
                        const netPlatformFeeVal = deal.netPlatformFee ?? feeCost.netPlatformFee;
                        const canonicalStage =
                          deal.escrowStage || mapDealStatusToEscrowStage(deal.status);
                        const isExpanded = expandedEscrowDealId === deal.dealId;
                        const canSettleDeal =
                          deal.status === 'funded_held' || deal.status === 'disputed_frozen';

                        const statusBadge =
                          deal.status === 'released_to_merchant'
                            ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                            : deal.status === 'disputed_frozen'
                            ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                            : deal.status === 'refunded_to_buyer'
                            ? 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                            : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#4635F5]/25 dark:border-[#4635F5]/35';

                        return (
                          <React.Fragment key={deal.dealId}>
                            <tr className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 transition-colors">
                              <td className="py-3 px-4 min-w-[200px]">
                                <div className="font-mono font-bold text-[#0E1015] dark:text-white">
                                  {deal.virtualAccountNumber || deal.cryptoReferenceTag || deal.collectionRail.toUpperCase()}
                                </div>
                                <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] truncate max-w-[220px]">
                                  {deal.virtualAccountName || `MBITE ESCROW / ${deal.buyerName.toUpperCase()}`}
                                </div>
                                <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
                                  {deal.virtualAccountBank || deal.collectionRail}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono whitespace-nowrap">
                                <div className="font-bold text-[#0E1015] dark:text-white">
                                  {deal.dealId}
                                </div>
                                <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
                                  Order #{deal.orderRef}
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="font-semibold text-[#0E1015] dark:text-white">
                                  {deal.buyerName}
                                </div>
                                <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8]">
                                  {deal.buyer_user_id}
                                </div>
                              </td>
                              <td className="py-3 px-4 min-w-[200px]">
                                <div className="font-semibold text-[#0E1015] dark:text-white">
                                  {deal.vendorName}
                                </div>
                                <div className="font-mono text-[10px] text-[#10B981]">
                                  mbite.store/{deal.vendorSlug}
                                </div>
                                {deal.status === 'released_to_merchant' &&
                                  (() => {
                                    const dealVendor = vendors.find(
                                      (v) => v.storeSlug === deal.vendorSlug
                                    );
                                    const destInfo = formatVerifiedPayoutDestinationSummary({
                                      vendor: dealVendor,
                                      currency: deal.currency,
                                      collectionRail: deal.collectionRail,
                                    });
                                    const destSummary =
                                      deal.payoutDestinationSummary || destInfo.summary;
                                    const txRef =
                                      deal.payoutTransferRef || `NIBSS-SET-${deal.orderRef}`;
                                    return (
                                      <div
                                        data-testid={`treasury-payout-dest-${deal.dealId}`}
                                        className="mt-1 pt-1 border-t border-[#E5E7EB] dark:border-[#262938] font-mono text-[10px] text-[#4B5563] dark:text-slate-300"
                                      >
                                        <div className="truncate max-w-[260px]" title={destSummary}>
                                          {destSummary}
                                        </div>
                                        <div className="text-[9px] text-[#059669] dark:text-[#10B981]">
                                          Ref: {txRef}
                                        </div>
                                      </div>
                                    );
                                  })()}
                              </td>
                              <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                                <div className="font-bold text-[#0E1015] dark:text-white tabular-nums">
                                  {formatCurrency(deal.buyerTotalPayable, deal.currency)}
                                </div>
                                <div className="text-[10px] text-[#4B5563] dark:text-slate-400 tabular-nums">
                                  Seller net: {formatCurrency(deal.netMerchantPayout, deal.currency)}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold text-[#4B5563] dark:text-slate-300 tabular-nums whitespace-nowrap">
                                -{formatCurrency(gatewayCostVal, deal.currency)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                                <div className="font-bold text-[#10B981] tabular-nums">
                                  +{formatCurrency(netPlatformFeeVal, deal.currency)}
                                </div>
                                <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
                                  {deal.escrowFeeSplitMode === 'split_50_50'
                                    ? `50/50 (${formatCurrency(deal.buyerFeeShare, deal.currency)}/${formatCurrency(deal.sellerFeeShare, deal.currency)})`
                                    : deal.escrowFeeSplitMode === 'seller'
                                    ? '100% Seller'
                                    : '100% Buyer'}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center whitespace-nowrap">
                                <div className="inline-flex flex-col items-center gap-1">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${statusBadge}`}
                                  >
                                    {canonicalStage}
                                  </span>
                                  <span
                                    className={`font-mono text-[9px] font-bold ${
                                      bal.balanced ? 'text-[#10B981]' : 'text-[#E11D48]'
                                    }`}
                                  >
                                    {bal.balanced ? 'BALANCED' : `VARIANCE ${bal.variance}`} · {dealEntries.length} rows
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  {canSettleDeal && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const matchingOrder = orders.find(
                                            (o) =>
                                              o.id === deal.orderId ||
                                              o.orderRef === deal.orderRef ||
                                              o.escrowDealId === deal.dealId
                                          );
                                          if (matchingOrder) {
                                            setPayoutModalOrderId(matchingOrder.id);
                                          } else {
                                            onSettleEscrowDeal?.(deal.dealId, 'release_to_merchant');
                                            triggerToast(
                                              `✓ Released central escrow deal ${deal.dealId} to ${deal.vendorName}.`
                                            );
                                          }
                                        }}
                                        className="px-3 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-[11px] font-bold cursor-pointer transition-colors"
                                      >
                                        Release Payout
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const matchingOrder = orders.find(
                                            (o) =>
                                              o.id === deal.orderId ||
                                              o.orderRef === deal.orderRef ||
                                              o.escrowDealId === deal.dealId
                                          );
                                          if (matchingOrder) {
                                            setRefundModalOrderId(matchingOrder.id);
                                            setRefundModalNotes('');
                                          } else {
                                            onSettleEscrowDeal?.(deal.dealId, 'refund_to_buyer');
                                            triggerToast(
                                              `✓ Refunded central escrow deal ${deal.dealId} to ${deal.buyerName}.`
                                            );
                                          }
                                        }}
                                        className="px-3 py-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 hover:bg-[#FFE4E6] text-[#E11D48] text-[11px] font-bold cursor-pointer transition-colors"
                                      >
                                        Refund
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedEscrowDealId(isExpanded ? null : deal.dealId)
                                    }
                                    className="px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1E2231] text-[#0E1015] dark:text-white text-[11px] font-mono font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <span>Entries</span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3 h-3" />
                                    ) : (
                                      <ChevronDown className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-[#F8F9FC] dark:bg-[#0E1015]/80">
                                <td colSpan={9} className="px-6 py-4">
                                  <div className="rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <div className="font-mono font-bold text-[#0E1015] dark:text-white">
                                        Double-Entry Ledger Journal · {deal.dealId}
                                      </div>
                                      <div className="font-mono flex items-center gap-3 text-[#4B5563] dark:text-slate-300">
                                        <span>
                                          Debits:{' '}
                                          <strong className="text-[#0E1015] dark:text-white">
                                            {formatCurrency(bal.totalDebits, deal.currency)}
                                          </strong>
                                        </span>
                                        <span>
                                          Credits:{' '}
                                          <strong className="text-[#0E1015] dark:text-white">
                                            {formatCurrency(bal.totalCredits, deal.currency)}
                                          </strong>
                                        </span>
                                        <span
                                          className={`px-2.5 py-0.5 rounded-full font-bold ${
                                            bal.balanced
                                              ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                                              : 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48]'
                                          }`}
                                        >
                                          {bal.balanced ? 'ZERO VARIANCE' : `VARIANCE ${bal.variance}`}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="overflow-x-auto">
                                      <table className="w-full text-left font-mono text-[11px]">
                                        <thead>
                                          <tr className="text-[#4B5563] dark:text-slate-400 border-b border-[#E5E7EB] dark:border-[#262938]">
                                            <th className="py-1.5 pr-3">Entry ID</th>
                                            <th className="py-1.5 pr-3">Account Code</th>
                                            <th className="py-1.5 pr-3">Description</th>
                                            <th className="py-1.5 pr-3 text-right">Debit</th>
                                            <th className="py-1.5 text-right">Credit</th>
                                          </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                                          {dealEntries.map((entry) => (
                                            <tr key={entry.id}>
                                              <td className="py-2 pr-3 text-[#4B5563] dark:text-slate-400">
                                                {entry.id}
                                              </td>
                                              <td className="py-2 pr-3 font-bold text-[#4635F5] dark:text-[#818CF8]">
                                                {entry.accountCode}
                                              </td>
                                              <td className="py-2 pr-3 font-sans text-[#0E1015] dark:text-slate-300">
                                                {entry.description}
                                              </td>
                                              <td className="py-2 pr-3 text-right font-bold text-[#0E1015] dark:text-white tabular-nums">
                                                {entry.direction === 'debit'
                                                  ? formatCurrency(entry.amount, entry.currency)
                                                  : '—'}
                                              </td>
                                              <td className="py-2 text-right font-bold text-[#10B981] tabular-nums">
                                                {entry.direction === 'credit'
                                                  ? formatCurrency(entry.amount, entry.currency)
                                                  : '—'}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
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

            {/* UNIFIED MULTI-MERCHANT GLOBAL BUYER IDENTITIES DIRECTORY */}
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] overflow-hidden">
              <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      GLOBAL BUYER IDENTITY GRAPH
                    </span>
                    <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                      {resolvedGlobalBuyers.length} Unified Buyer Profiles
                    </span>
                  </div>
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0E1015] dark:text-white">
                    Unified Multi-Merchant Global Buyer Identities (<code className="font-mono">buyer_user_id</code>)
                  </h2>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400">
                    One buyer profile deduplicated across Mbite storefronts by normalized email &amp; phone across both Direct and Escrow checkouts.
                  </p>
                </div>

                <div className="relative shrink-0">
                  <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search global buyer identities"
                    value={globalBuyerSearchQuery}
                    onChange={(e) => setGlobalBuyerSearchQuery(e.target.value)}
                    placeholder="Search BYR ID, email, store..."
                    className="pl-9 pr-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white w-60"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                      <th className="py-3 px-4">Global Buyer ID</th>
                      <th className="py-3 px-4">Buyer &amp; Normalized Contact</th>
                      <th className="py-3 px-4">Merchants Visited</th>
                      <th className="py-3 px-4">Order Refs</th>
                      <th className="py-3 px-4 text-right">Escrow / Direct Orders</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                    {filteredGlobalBuyers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-[#4B5563] dark:text-slate-400">
                          No unified buyer identities match your search.
                        </td>
                      </tr>
                    ) : (
                      filteredGlobalBuyers.map((buyer) => (
                        <tr key={buyer.buyer_user_id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-[#4635F5] dark:text-[#818CF8] whitespace-nowrap">
                            {buyer.buyer_user_id}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-[#0E1015] dark:text-white">
                              {buyer.displayName}
                            </div>
                            <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                              {buyer.normalizedEmail || 'No email'} · +{buyer.normalizedPhone || 'No phone'}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {buyer.merchantSlugsVisited.map((slug) => (
                                <span
                                  key={slug}
                                  className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/20 dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8]"
                                >
                                  {slug}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-[#4B5563] dark:text-slate-300">
                            {buyer.orderRefs.join(', ')}
                          </td>
                          <td className="py-3 px-4 text-right font-mono whitespace-nowrap">
                            <span className="font-bold text-[#10B981]">
                              {buyer.totalEscrowOrdersCount} Escrow
                            </span>
                            <span className="text-[#4B5563] dark:text-slate-500 mx-1.5">·</span>
                            <span className="font-bold text-[#0E1015] dark:text-white">
                              {buyer.totalDirectOrdersCount} Direct
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Filterable Escrow Transactions Table */}
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] overflow-hidden">
              <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/20 dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8]">
                      CENTRALIZED ESCROW LEDGER
                    </span>
                  </div>
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#0E1015] dark:text-white">
                    Escrow Transaction Ledger &amp; Merchant Payouts
                  </h2>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400">
                    Manage buyer transfers into Mbite&apos;s central accounts, release payouts to verified vendor banks, or issue refunds.
                  </p>
                </div>

                <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search escrow transactions"
                      value={escrowSearchQuery}
                      onChange={(e) => setEscrowSearchQuery(e.target.value)}
                      placeholder="Search order ref, store..."
                      className="pl-9 pr-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white w-48"
                    />
                  </div>
                  <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] overflow-x-auto max-w-full">
                    {(
                      [
                        { key: 'All', label: 'All' },
                        { key: 'escrow_funded', label: 'Funded' },
                        { key: 'escrow_held', label: 'Held' },
                        { key: 'released', label: 'Released' },
                        { key: 'refunded', label: 'Refunded' },
                        { key: 'escrow_frozen', label: 'Disputed' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setEscrowStatusFilter(item.key)}
                        className={`px-3 py-1 rounded-full font-mono text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                          escrowStatusFilter === item.key
                            ? 'bg-[#4635F5] text-white'
                            : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Store Name</th>
                      <th className="py-3 px-4">Buyer Name</th>
                      <th className="py-3 px-4 text-right">Total Principal</th>
                      <th className="py-3 px-4 text-right">Mbite 1% Fee</th>
                      <th className="py-3 px-4 text-center">Escrow Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                    {filteredEscrowOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-xs text-[#4B5563] dark:text-slate-400">
                          No escrow transactions match filter &ldquo;{escrowStatusFilter}&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      filteredEscrowOrders.map((ord) => {
                        const normStatus = getNormalizedEscrowStatus(ord) || 'escrow_held';
                        const displayLabel = getEscrowDisplayStatusLabel(normStatus);
                        const vendor = vendors.find((v) => v.storeSlug === ord.vendorSlug);
                        const currency = ord.currency || vendor?.currency || 'NGN';
                        const heldPrincipal = getOrderVaultPrincipal(ord);
                        const canSettleOrRefund =
                          normStatus === 'escrow_funded' ||
                          normStatus === 'escrow_held' ||
                          normStatus === 'escrow_frozen';
                        const badgeStyle =
                          normStatus === 'released'
                            ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                            : normStatus === 'escrow_frozen'
                            ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                            : normStatus === 'refunded'
                            ? 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                            : normStatus === 'escrow_funded'
                            ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#4635F5]/25 dark:border-[#4635F5]/35'
                            : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white border-[#E5E7EB] dark:border-[#262938]';

                        return (
                          <tr key={ord.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 transition-colors">
                            <td className="py-3.5 px-4 font-mono whitespace-nowrap">
                              <div className="font-extrabold text-[#0E1015] dark:text-white">
                                #{ord.orderRef}
                              </div>
                              <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
                                {ord.escrowDealId || ord.vaultId || `VLT-${ord.orderRef}`}
                              </div>
                              {ord.transferReceiptRef && (
                                <div className="text-[10px] text-[#4635F5] dark:text-[#818CF8] font-semibold">
                                  Ref: {ord.transferReceiptRef}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#0E1015] dark:text-white">
                                {vendor?.storeName || ord.vendorSlug}
                              </div>
                              <div className="font-mono text-[11px] text-[#10B981]">
                                mbite.store/{ord.vendorSlug}
                              </div>
                              {vendor && (
                                <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                                  {vendor.bankDetails.bankName} • {vendor.bankDetails.accountNumber}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#0E1015] dark:text-white">
                                {ord.buyerName}
                              </div>
                              <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                                {ord.buyerPhone}
                                {ord.globalBuyerId ? ` · ${ord.globalBuyerId}` : ''}
                                {ord.trackingWaybill ? ` · Waybill: ${ord.trackingWaybill}` : ''}
                              </div>
                              {ord.escrowProofAttachmentName && (
                                <div className="font-mono text-[10px] text-[#10B981]">
                                  Proof: {ord.escrowProofAttachmentName}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-[#0E1015] dark:text-white tabular-nums whitespace-nowrap">
                              {formatCurrency(heldPrincipal, currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-[#10B981] tabular-nums whitespace-nowrap">
                              +{formatCurrency(ord.escrowFee || 0, currency)}
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border inline-block ${badgeStyle}`}
                              >
                                {displayLabel}
                              </span>
                              <div className="font-mono text-[9px] text-[#4B5563] dark:text-slate-500 mt-0.5">
                                {normStatus}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {canSettleOrRefund && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setPayoutModalOrderId(ord.id)}
                                      className="px-3 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Release Payout to Merchant</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRefundModalOrderId(ord.id);
                                        setRefundModalNotes('');
                                      }}
                                      className="px-3 py-1.5 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 hover:bg-[#FFE4E6] text-[#E11D48] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <ShieldAlert className="w-3 h-3" />
                                      <span>Issue Refund to Buyer</span>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedDisputeOrderId(ord.id);
                                    setDisputeFilterMode('all');
                                    handleSelectTab('disputes');
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Scale className="w-3 h-3" />
                                  <span>Inspect</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 7: ARBITRATION COMMAND CENTER (/app/admin/disputes)
           ========================================================================== */}
        {activeTab === 'disputes' && (
          <section aria-label="Super Admin Arbitration Command Center" className="space-y-5">
            {lastArbitrationBanner && (
              <div
                role="status"
                className="p-4 rounded-[20px] bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#065F46] dark:text-[#ECFDF5] border border-[#A7F3D0] dark:border-[#10B981]/30 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-[#059669] dark:text-[#10B981] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{lastArbitrationBanner.summary}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastArbitrationBanner(null)}
                    className="text-[#059669] dark:text-[#10B981] hover:opacity-75 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {lastArbitrationBanner.notifications.length > 0 && (
                  <div className="space-y-1 font-mono text-[11px] opacity-90 pl-6">
                    {lastArbitrationBanner.notifications.map((note, idx) => (
                      <div key={idx}>• {note}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 4 Columns: Centralized Dispute Inbox (escrow_frozen) */}
              <div className="lg:col-span-4 bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] overflow-hidden">
                <div className="p-4 border-b border-[#E5E7EB] dark:border-[#262938] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                        //arbitration_queue
                      </span>
                      <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                        Escrow Disputes Inbox ({arbitrationOrders.length})
                      </h2>
                    </div>
                    <div className="inline-flex rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-1 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('escrow_frozen')}
                        className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                          disputeFilterMode === 'escrow_frozen'
                            ? 'bg-[#4635F5] text-white'
                            : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                        }`}
                      >
                        Frozen ({escrowTelemetry.frozenDisputesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('all')}
                        className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                          disputeFilterMode === 'all'
                            ? 'bg-[#4635F5] text-white'
                            : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                        }`}
                      >
                        All Cases
                      </button>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] max-h-[600px] overflow-y-auto">
                  {arbitrationOrders.length === 0 ? (
                    <div className="p-6 text-center space-y-2.5 text-xs text-[#4B5563] dark:text-slate-400">
                      <p>No active frozen disputes in queue.</p>
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('all')}
                        className="px-4 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white font-bold cursor-pointer hover:border-[#4635F5]/40 transition-colors"
                      >
                        Show Resolved &amp; Held Escrow Cases
                      </button>
                    </div>
                  ) : (
                    arbitrationOrders.map((ord) => {
                      const isSelected = activeArbitrationOrder?.id === ord.id;
                      const normStatus = getNormalizedEscrowStatus(ord) || 'escrow_held';
                      const vendor = vendors.find((v) => v.storeSlug === ord.vendorSlug);
                      const currency = ord.currency || vendor?.currency || 'NGN';
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => setSelectedDisputeOrderId(ord.id)}
                          className={`w-full text-left p-4 space-y-1.5 transition cursor-pointer ${
                            isSelected
                              ? 'bg-[#EEF0FF] dark:bg-[#4635F5]/20 border-l-4 border-l-[#4635F5] text-[#0E1015] dark:text-white'
                              : 'hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/70 text-[#0E1015] dark:text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold">
                              #{ord.orderRef}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                                normStatus === 'escrow_frozen'
                                  ? 'bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30'
                                  : normStatus === 'released'
                                  ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] border-[#A7F3D0] dark:border-[#10B981]/30'
                                  : normStatus === 'refunded'
                                  ? 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                                  : 'bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] border-[#4635F5]/25 dark:border-[#4635F5]/35'
                              }`}
                            >
                              {normStatus}
                            </span>
                          </div>
                          <div className="text-xs font-bold truncate">
                            {vendor?.storeName || ord.vendorSlug} ↔ {ord.buyerName}
                          </div>
                          <div className="text-[11px] line-clamp-1 text-[#4B5563] dark:text-slate-400">
                            {ord.escrowDisputeReason || 'Escrow Vault Inspection'}
                          </div>
                          <div className="flex items-center justify-between font-mono text-[11px] pt-1 text-[#4B5563] dark:text-slate-300">
                            <span className="font-bold text-[#0E1015] dark:text-white">
                              {formatCurrency(ord.totalAmount, currency)}
                            </span>
                            <span>{ord.orderMessages?.length || 0} chat logs</span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right 8 Columns: Detailed Inspection Drawer / Panel */}
              <div className="lg:col-span-8">
                {!activeArbitrationOrder ? (
                  <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] p-10 text-center text-xs text-[#4B5563] dark:text-slate-400">
                    Select an escrow case from the left inbox to inspect metadata, waybill proof, chat logs, and issue an arbitration ruling.
                  </div>
                ) : (
                  (() => {
                    const ord = activeArbitrationOrder;
                    const vendor = vendors.find((v) => v.storeSlug === ord.vendorSlug);
                    const currency = ord.currency || vendor?.currency || 'NGN';
                    const normStatus = getNormalizedEscrowStatus(ord) || 'escrow_held';
                    const heldPrincipal = getOrderVaultPrincipal(ord);
                    const chatLogs = ord.orderMessages || [];

                    return (
                      <div
                        aria-label={`Arbitration Inspection Panel for #${ord.orderRef}`}
                        className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_2px_10px_rgba(14,16,21,0.03)] overflow-hidden space-y-6 p-5 sm:p-6"
                      >
                        {/* Header */}
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-black text-[#0E1015] dark:text-white">
                                Order #{ord.orderRef}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold border bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] border-[#FECDD3] dark:border-[#E11D48]/30">
                                {normStatus}
                              </span>
                              <span className="font-mono text-xs text-[#4B5563] dark:text-slate-400">
                                Vault: {ord.vaultId || `VLT-${ord.orderRef}`}
                              </span>
                            </div>
                            <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-1">
                              Vendor:{' '}
                              <strong className="text-[#0E1015] dark:text-white">
                                {vendor?.storeName || ord.vendorSlug}
                              </strong>{' '}
                              · Buyer: <strong className="text-[#0E1015] dark:text-white">{ord.buyerName}</strong> (
                              <span className="font-mono">{ord.buyerPhone}</span>)
                            </p>
                          </div>

                          <div className="text-right font-mono">
                            <div className="text-[10px] uppercase text-[#4B5563] dark:text-slate-400">
                              Held Vault Principal
                            </div>
                            <div className="text-lg font-black text-[#0E1015] dark:text-white tabular-nums">
                              {formatCurrency(heldPrincipal, currency)}
                            </div>
                            <div className="text-[11px] text-[#059669] dark:text-[#10B981] font-bold">
                              +1% Platform Fee: {formatCurrency(ord.escrowFee || 0, currency)}
                            </div>
                          </div>
                        </div>

                        {/* Metadata Grid: Transfer Receipts & Courier Delivery Proof */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="p-4 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-2">
                            <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5">
                              <Landmark className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Transfer Receipt &amp; Settlement Vault</span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px] text-[#4B5563] dark:text-slate-300">
                              <div>
                                Transfer Receipt Ref:{' '}
                                <strong className="text-[#0E1015] dark:text-white">
                                  {ord.transferReceiptRef || `TRF-${ord.orderRef}-VERIFIED`}
                                </strong>
                              </div>
                              <div>
                                Payment Rail:{' '}
                                <strong className="text-[#0E1015] dark:text-white">
                                  {ord.paymentMethod || 'Direct Bank Transfer'}
                                </strong>
                              </div>
                              {vendor && (
                                <div>
                                  Vendor Payout Bank:{' '}
                                  <strong className="text-[#0E1015] dark:text-white">
                                    {vendor.bankDetails.bankName} • {vendor.bankDetails.accountNumber}
                                  </strong>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="p-4 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-2">
                            <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
                              <span>Delivery Proof &amp; Courier Waybill</span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px] text-[#4B5563] dark:text-slate-300">
                              <div>
                                Courier Service:{' '}
                                <strong className="text-[#0E1015] dark:text-white">
                                  {ord.courierName || 'GIG Logistics / Dispatch Rider'}
                                </strong>
                              </div>
                              <div>
                                Waybill Number:{' '}
                                <strong className="text-[#0E1015] dark:text-white">
                                  {ord.trackingWaybill || 'Awaiting waybill upload'}
                                </strong>
                              </div>
                              <div>
                                Dispatch Receipt:{' '}
                                <strong className="text-[#0E1015] dark:text-white">
                                  {ord.dispatchReceiptRef || 'DSP-VERIFIED'}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Dispute Claim & Buyer Evidence */}
                        <div className="p-4 rounded-[20px] bg-[#FFF1F2] dark:bg-[#E11D48]/10 border border-[#FECDD3] dark:border-[#E11D48]/30 space-y-1.5 text-xs">
                          <div className="font-extrabold text-[#9F1239] dark:text-[#FDA4AF] flex items-center justify-between">
                            <span>
                              Reported Dispute Reason:{' '}
                              {ord.escrowDisputeReason || 'Escrow Inspection Requested'}
                            </span>
                            {ord.escrowDisputedAt && (
                              <span className="font-mono text-[10px] text-[#E11D48]">
                                {ord.escrowDisputedAt}
                              </span>
                            )}
                          </div>
                          <p className="text-[#881337] dark:text-rose-200 leading-relaxed">
                            {ord.escrowDisputeEvidence ||
                              'Buyer requested Super Admin inspection of courier waybill and item condition before releasing escrow principal.'}
                          </p>
                          {ord.escrowDisputeAttachmentName && (
                            <div className="font-mono text-[11px] font-bold text-[#E11D48] pt-1">
                              Attached Proof File: {ord.escrowDisputeAttachmentName}
                            </div>
                          )}
                        </div>

                        {/* Full In-App Order-Locked Chat Logs Between Buyer & Vendor */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563] dark:text-slate-300 flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Full In-App Order-Locked Chat Transcript (#{ord.orderRef})</span>
                            </h3>
                            <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                              {chatLogs.length} messages
                            </span>
                          </div>
                          <div className="p-4 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] max-h-64 overflow-y-auto space-y-2.5 text-xs">
                            {chatLogs.length === 0 ? (
                              <div className="text-[#4B5563] dark:text-slate-400 text-center py-4">
                                No chat messages logged for this order.
                              </div>
                            ) : (
                              chatLogs.map((msg) => (
                                <div
                                  key={msg.id}
                                  className="p-3 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-1"
                                >
                                  <div className="flex items-center justify-between font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                                    <span className="font-bold uppercase text-[#0E1015] dark:text-white">
                                      [{msg.senderRole}] {msg.senderName}
                                    </span>
                                    <span>{msg.createdAt}</span>
                                  </div>
                                  <p className="text-[#4B5563] dark:text-slate-300 leading-relaxed">{msg.body}</p>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Super Admin Arbitration Decision Controls */}
                        <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] space-y-3 text-xs">
                          <div>
                            <label
                              htmlFor="super-admin-arbitration-notes"
                              className="block font-bold text-[#0E1015] dark:text-white mb-1.5"
                            >
                              Super Admin Arbitration Notes (Included in WhatsApp &amp; Email Dispatch)
                            </label>
                            <input
                              id="super-admin-arbitration-notes"
                              type="text"
                              value={arbitrationNotesInput}
                              onChange={(e) => setArbitrationNotesInput(e.target.value)}
                              placeholder="Enter official ruling summary for buyer & vendor notification..."
                              className="w-full px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleExecuteArbitrationRuling(ord.id, 'release_to_vendor')
                              }
                              className="flex-1 min-w-[220px] py-3 px-5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>100% Release to Seller</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleExecuteArbitrationRuling(ord.id, 'refund_to_buyer')
                              }
                              className="flex-1 min-w-[220px] py-3 px-5 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                            >
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              <span>100% Refund to Buyer</span>
                            </button>
                          </div>

                          {/* Partial Split Settlement (0% - 100%) */}
                          {(() => {
                            const previewSplit = calculatePartialSplitSettlement({
                              heldPrincipal,
                              buyerRefundPercent: splitBuyerPercent,
                              currency,
                            });
                            return (
                              <div className="p-4 rounded-[20px] border border-[#4635F5]/25 dark:border-[#4635F5]/35 bg-lifi-routing-wash space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                                      //proportional_split_arbitration
                                    </div>
                                    <div className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                                      Partial Split Settlement ({previewSplit.buyerRefundPercent}% Buyer / {previewSplit.sellerReleasePercent}% Seller)
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    data-testid="execute-partial-split-btn"
                                    onClick={() => handleExecutePartialSplitSettlement(ord)}
                                    className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
                                  >
                                    Execute {previewSplit.buyerRefundPercent}/{previewSplit.sellerReleasePercent} Split
                                  </button>
                                </div>

                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  aria-label="Buyer Refund Percentage Split"
                                  value={splitBuyerPercent}
                                  onChange={(e) => setSplitBuyerPercent(Number(e.target.value))}
                                  className="w-full accent-[#4635F5] cursor-pointer"
                                />

                                <div className="grid grid-cols-2 gap-3 font-mono text-[11px]">
                                  <div className="p-3 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938]">
                                    <div className="text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                                      Buyer Refund ({previewSplit.buyerRefundPercent}%)
                                    </div>
                                    <div className="font-bold text-[#E11D48] tabular-nums">
                                      {formatCurrency(previewSplit.buyerRefundAmount, currency)}
                                    </div>
                                  </div>
                                  <div className="p-3 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938]">
                                    <div className="text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                                      Seller Payout ({previewSplit.sellerReleasePercent}%)
                                    </div>
                                    <div className="font-bold text-[#10B981] tabular-nums">
                                      {formatCurrency(previewSplit.sellerReleaseAmount, currency)}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 8: WALLET CONFIGURATION & MERCHANT PAYOUT APPROVALS (/app/admin/payouts)
           ========================================================================== */}
        {activeTab === 'payouts' && (
          <MbiteSuperAdminPayoutsTab
            payoutConfig={platformPayoutConfig}
            onSavePayoutConfig={(nextCfg) => onSavePlatformPayoutConfig?.(nextCfg)}
            payoutRequests={payoutRequests}
            setPayoutRequests={setPayoutRequests || (() => {})}
            onNotify={triggerToast}
          />
        )}

        {/* ==========================================================================
            TAB 9: PLATFORM VAULT ACCOUNTS, PSP WEBHOOK RAILS & ENCRYPTED SECRET VAULT (/app/admin/vault)
           ========================================================================== */}
        {activeTab === 'vault' && (
          <MbiteSuperAdminVaultTab
            platformEscrowAccounts={platformEscrowAccounts}
            onOpenConfigureCustodyAccounts={() => setConfigAccountsModalOpen(true)}
            onToast={triggerToast}
          />
        )}

        {/* ==========================================================================
            TAB 10: SETTINGS / DIAGNOSTICS & PRODUCTION DATA WIPE
           ========================================================================== */}
        {activeTab === 'settings' && (
          <section
            data-testid="mbite-admin-settings-panel"
            className="space-y-6"
          >
            <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-2 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4635F5] dark:text-[#818CF8]">
                //system_diagnostics · //production_hygiene
              </div>
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
                Workspace State &amp; Sandbox Controls
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl leading-relaxed">
                New production deployments start completely clean without pre-seeded sample merchants, orders, or demo escrow deals. Core system settings—including platform pricing tiers, escrow custody rails, and double-entry ledger rules—remain intact across resets.
              </p>
            </div>

            {settingsSuccess && (
              <div className="p-4 rounded-2xl bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#065F46] dark:text-[#10B981] text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{settingsSuccess}</span>
              </div>
            )}

            {settingsError && (
              <div className="p-4 rounded-2xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{settingsError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Control 1: Purge All Dummy / Sandbox Records */}
              <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#FECDD3] dark:border-[#E11D48]/35 p-6 flex flex-col justify-between gap-5 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                      Production Clean Wipe
                    </span>
                    <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 tabular-nums">
                      {vendors.length} stores · {orders.length} orders · {escrowDeals?.length ?? 0} deals
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                    Purge All Dummy / Sandbox Records
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Wipes all stores, products, buyer orders, escrow deals, virtual accounts, ledger postings, moderation items, and browser storage keys across the workspace and backend. Keeps platform fee rules, pricing plans, custody rails, and theme preference intact.
                  </p>
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="button"
                    data-testid="mbite-open-purge-modal-btn"
                    onClick={() => {
                      setSettingsError(null);
                      setSettingsSuccess(null);
                      setPurgeConfirmText('');
                      setPurgeModalOpen(true);
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Purge All Dummy / Sandbox Records</span>
                  </button>
                </div>
              </div>

              {/* Control 2: Load Sample Sandbox Data (Optional) */}
              <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 flex flex-col justify-between gap-5 shadow-[0_2px_10px_rgba(14,16,21,0.03)]">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                      Optional QA Fixtures
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                    Load Sample Sandbox Data (Optional)
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Explicitly populates sample stores, products, buyer escrow orders, and deal room fixtures for internal demos or QA walkthroughs. Never executed automatically on startup.
                  </p>
                  <div>
                    <label className="block font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 mb-1">
                      Super Admin Vault Passphrase (for server sandbox sync)
                    </label>
                    <input
                      type="password"
                      value={settingsVaultPasscode}
                      onChange={(e) => setSettingsVaultPasscode(e.target.value)}
                      placeholder="Enter 6+ char Vault passphrase"
                      className="w-full px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-xs text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="button"
                    data-testid="mbite-load-sample-data-btn"
                    disabled={settingsBusy}
                    onClick={async () => {
                      if (!onLoadSampleSandboxData) return;
                      setSettingsBusy(true);
                      setSettingsError(null);
                      setSettingsSuccess(null);
                      try {
                        const res = await onLoadSampleSandboxData(settingsVaultPasscode);
                        if (!res.ok) {
                          setSettingsError(res.error || 'Unable to load sample sandbox data.');
                        } else {
                          setSettingsSuccess('Loaded optional sample sandbox data for testing.');
                          triggerToast('✓ Loaded sample sandbox data for testing.');
                        }
                      } finally {
                        setSettingsBusy(false);
                      }
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#0E1015] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#0E1015] text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-opacity disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${settingsBusy ? 'animate-spin' : ''}`} />
                    <span>Load Sample Sandbox Data (Optional)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Control 3: Ecosystem Settings (External MbiteOS & Storefront URLs) */}
            <div
              data-testid="mbite-admin-ecosystem-settings-card"
              className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 space-y-5 shadow-[0_2px_10px_rgba(14,16,21,0.03)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#4635F5] dark:text-[#818CF8] flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>//ecosystem_settings</span>
                  </div>
                  <h3 className="text-base font-extrabold text-[#0E1015] dark:text-white">
                    Mbite Ecosystem Switcher URLs
                  </h3>
                  <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl">
                    Configure where the Mbite Ecosystem Switcher routes when merchants or admins open MbiteOS Retail &amp; POS in a new tab.
                  </p>
                </div>

                <a
                  href={resolveMbiteOsUrl({ overrideUrl: ecosystemMbiteOsInput })}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="mbite-admin-test-mbiteos-link"
                  className="px-4 py-2 rounded-full bg-[#0E1015] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#0E1015] text-xs font-bold inline-flex items-center gap-1.5 transition-opacity shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Open MbiteOS Retail &amp; POS</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSettingsError(null);
                  setSettingsSuccess(null);
                  const osRes = saveMbiteOsUrlOverride(ecosystemMbiteOsInput);
                  if (!osRes.ok) {
                    setSettingsError(osRes.error || 'Invalid MbiteOS URL.');
                    return;
                  }
                  const storeRes = saveStorefrontUrlOverride(ecosystemStorefrontInput);
                  if (!storeRes.ok) {
                    setSettingsError(storeRes.error || 'Invalid Storefront URL.');
                    return;
                  }
                  setEcosystemMbiteOsInput(osRes.savedUrl);
                  setEcosystemStorefrontInput(storeRes.savedUrl);
                  setSettingsSuccess('Saved Ecosystem Switcher URLs to workspace configuration.');
                  triggerToast('✓ Ecosystem URLs updated.');
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="mbite-admin-mbiteos-url-input"
                      className="block font-bold text-[#0E1015] dark:text-white"
                    >
                      External MbiteOS Retail &amp; POS URL
                    </label>
                    <input
                      id="mbite-admin-mbiteos-url-input"
                      type="url"
                      value={ecosystemMbiteOsInput}
                      onChange={(e) => setEcosystemMbiteOsInput(e.target.value)}
                      placeholder={getEnvMbiteOsUrl() || DEFAULT_MBITEOS_URL}
                      className="w-full px-3.5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                    />
                    <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                      Active target:{' '}
                      <span className="text-[#4635F5] dark:text-[#818CF8]">
                        {resolveMbiteOsUrl({ overrideUrl: ecosystemMbiteOsInput })}
                      </span>
                      {getEnvMbiteOsUrl() && !isPlaceholderEcosystemUrl(getEnvMbiteOsUrl())
                        ? ' (VITE_MBITEOS_URL env active)'
                        : ''}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="mbite-admin-storefront-url-input"
                      className="block font-bold text-[#0E1015] dark:text-white"
                    >
                      Published Storefront Base URL (Optional Override)
                    </label>
                    <input
                      id="mbite-admin-storefront-url-input"
                      type="url"
                      value={ecosystemStorefrontInput}
                      onChange={(e) => setEcosystemStorefrontInput(e.target.value)}
                      placeholder={getEnvMbiteStorefrontUrl() || DEFAULT_MBITE_STOREFRONT_URL}
                      className="w-full px-3.5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-xs text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                    />
                    <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                      Active target:{' '}
                      <span className="text-[#4635F5] dark:text-[#818CF8]">
                        {resolveMbiteStorefrontUrl({ overrideUrl: ecosystemStorefrontInput })}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="submit"
                    data-testid="mbite-admin-save-ecosystem-btn"
                    className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Save Ecosystem URLs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      saveMbiteOsUrlOverride('');
                      saveStorefrontUrlOverride('');
                      setEcosystemMbiteOsInput('');
                      setEcosystemStorefrontInput('');
                      setSettingsError(null);
                      setSettingsSuccess('Reset ecosystem URLs to environment/default values.');
                    }}
                    className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-300 font-semibold cursor-pointer hover:border-[#4635F5]"
                  >
                    Reset to Default
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}
        </main>
      </div>

      {/* CLEAR CONFIRMATION MODAL FOR PURGE ALL SANDBOX RECORDS */}
      {purgeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mbite-purge-modal-title"
          className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="mbite-purge-modal-title" className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                    Confirm Sandbox Data Wipe
                  </h3>
                  <span className="font-mono text-[10px] text-[#E11D48] uppercase font-bold">
                    Requires Exact Confirmation: CLEAR
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#4B5563] dark:text-slate-300 leading-relaxed">
              This will permanently remove all sample or test stores, products, deals, orders, ledger postings, and connected database sandbox rows while preserving core system configuration.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                  Type <code className="font-mono text-[#E11D48]">CLEAR</code> to confirm *
                </label>
                <input
                  type="text"
                  aria-label="Type CLEAR to confirm sandbox purge"
                  value={purgeConfirmText}
                  onChange={(e) => setPurgeConfirmText(e.target.value)}
                  placeholder="CLEAR"
                  className="w-full px-3.5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-white focus:outline-none focus:border-[#E11D48]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#0E1015] dark:text-white mb-1">
                  Super Admin Vault Passphrase *
                </label>
                <input
                  type="password"
                  aria-label="Super Admin Vault Passphrase"
                  value={settingsVaultPasscode}
                  onChange={(e) => setSettingsVaultPasscode(e.target.value)}
                  placeholder="Enter Vault passphrase (6+ chars)"
                  className="w-full px-3.5 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white focus:outline-none focus:border-[#4635F5]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] font-bold text-[#4B5563] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="mbite-confirm-purge-btn"
                disabled={purgeConfirmText.trim() !== 'CLEAR' || settingsBusy}
                onClick={async () => {
                  if (!onPurgeAllSandboxData) return;
                  setSettingsBusy(true);
                  setSettingsError(null);
                  setSettingsSuccess(null);
                  try {
                    const res = await onPurgeAllSandboxData(
                      purgeConfirmText.trim(),
                      settingsVaultPasscode
                    );
                    if (!res.ok) {
                      setSettingsError(res.error || 'Failed to purge sandbox records.');
                    } else {
                      setPurgeModalOpen(false);
                      setPurgeConfirmText('');
                      setSettingsSuccess(
                        'All dummy/sandbox records wiped. Workspace reset to clean production state.'
                      );
                      triggerToast('✓ All dummy / sandbox records purged.');
                    }
                  } finally {
                    setSettingsBusy(false);
                  }
                }}
                className="px-5 py-2 rounded-full bg-[#E11D48] hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold cursor-pointer"
              >
                {settingsBusy ? 'Purging...' : 'Confirm & Purge Records'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SECURE DELETE STORE CONFIRMATION MODAL */}
      {storePendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-store-modal-title"
          className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="delete-store-modal-title" className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                    Confirm Permanent Store Deletion
                  </h3>
                  <span className="font-mono text-[10px] text-[#E11D48] uppercase font-bold">
                    Destructive Super Admin Action
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStorePendingDelete(null)}
                className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#4B5563] dark:text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-[#0E1015] dark:text-white">{storePendingDelete.storeName}</strong> (
              <span className="font-mono text-[#0E1015] dark:text-white">
                mbite.store/{storePendingDelete.storeSlug}
              </span>
              )? This will immediately remove the storefront and unpublish all hosted catalog items.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
              <button
                type="button"
                onClick={() => setStorePendingDelete(null)}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] text-xs font-bold text-[#4B5563] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteStore}
                className="px-5 py-2 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Delete Store
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RELEASE PAYOUT TO MERCHANT VERIFICATION MODAL */}
      {payoutModalOrderId &&
        (() => {
          const ord = orders.find((o) => o.id === payoutModalOrderId);
          if (!ord) return null;
          const vendor = vendors.find((v) => v.storeSlug === ord.vendorSlug);
          const principal = getOrderVaultPrincipal(ord);
          const currency = ord.currency || vendor?.currency || 'NGN';
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="release-payout-modal-title"
              className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] flex items-center justify-center">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 id="release-payout-modal-title" className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                        Release Payout to Merchant
                      </h3>
                      <span className="font-mono text-[10px] text-[#059669] dark:text-[#10B981] uppercase font-bold">
                        Order #{ord.orderRef}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutModalOrderId(null)}
                    className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-[#4B5563] dark:text-slate-400 font-bold">
                    Destination Verified Seller Payout Account
                  </div>
                  <div className="font-bold text-[#0E1015] dark:text-white">
                    {vendor?.storeName || ord.vendorSlug}
                  </div>
                  <div className="font-mono text-xs font-extrabold text-[#059669] dark:text-[#10B981]">
                    {
                      formatVerifiedPayoutDestinationSummary({
                        vendor,
                        currency,
                      }).summary
                    }
                  </div>
                  <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                    {vendor?.bankDetails.bankName || 'Verified Settlement Bank'} •{' '}
                    {vendor?.bankDetails.accountNumber || '0000000000'}
                  </div>
                </div>

                <div className="p-4 rounded-[20px] bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 flex items-center justify-between">
                  <span className="font-bold text-[#065F46] dark:text-[#ECFDF5]">Net Principal to Settle:</span>
                  <span className="font-mono text-base font-black text-[#059669] dark:text-[#10B981] tabular-nums">
                    {formatCurrency(principal, currency)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="button"
                    onClick={() => setPayoutModalOrderId(null)}
                    className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] font-bold text-[#4B5563] dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleExecuteArbitrationRuling(ord.id, 'release_to_vendor');
                      setPayoutModalOrderId(null);
                    }}
                    className="px-5 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-bold cursor-pointer"
                  >
                    Confirm &amp; Release Payout
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ISSUE REFUND TO BUYER MODAL */}
      {refundModalOrderId &&
        (() => {
          const ord = orders.find((o) => o.id === refundModalOrderId);
          if (!ord) return null;
          const principal = getOrderVaultPrincipal(ord);
          const currency = ord.currency || 'NGN';
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="issue-refund-modal-title"
              className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 id="issue-refund-modal-title" className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                        Issue Refund to Buyer
                      </h3>
                      <span className="font-mono text-[10px] text-[#E11D48] uppercase font-bold">
                        Order #{ord.orderRef}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRefundModalOrderId(null)}
                    className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 rounded-[20px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-1">
                  <div className="font-bold text-[#0E1015] dark:text-white">Buyer: {ord.buyerName}</div>
                  <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                    Phone: {ord.buyerPhone} · Ref: {ord.transferReceiptRef || `TRF-${ord.orderRef}`}
                  </div>
                  <div className="font-mono text-sm font-black text-[#E11D48] pt-1 tabular-nums">
                    Refund Amount: {formatCurrency(principal, currency)}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1.5">
                    Refund Audit Reason
                  </label>
                  <input
                    type="text"
                    value={refundModalNotes}
                    onChange={(e) => setRefundModalNotes(e.target.value)}
                    placeholder="e.g. Buyer cancellation approved / delivery SLA missed"
                    className="w-full px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
                  <button
                    type="button"
                    onClick={() => setRefundModalOrderId(null)}
                    className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] font-bold text-[#4B5563] dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const stamp = formatSupportTimestamp(new Date());
                      const result = resolveSuperAdminEscrowArbitration({
                        orders,
                        supportTickets,
                        vendors,
                        orderId: ord.id,
                        decision: 'refund_to_buyer',
                        adminNotes:
                          refundModalNotes.trim() ||
                          'Super Admin approved full principal refund to buyer from Central Escrow Vault.',
                        timestampLabel: stamp,
                      });
                      setOrders?.(result.orders);
                      onSettleEscrowDeal?.(
                        ord.escrowDealId || `ED-${ord.orderRef}`,
                        'refund_to_buyer'
                      );
                      setSupportTickets(result.supportTickets);
                      setRefundModalOrderId(null);
                      triggerToast(result.notificationSummary);
                    }}
                    className="px-5 py-2 rounded-full bg-[#E11D48] hover:bg-rose-700 text-white font-bold cursor-pointer"
                  >
                    Confirm &amp; Issue Refund
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* CONFIGURE PLATFORM ESCROW ACCOUNTS MODAL */}
      {configAccountsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="config-escrow-accounts-title"
          className="fixed inset-0 z-50 bg-[#0E1015]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSavePlatformEscrowAccountsForm}
            className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] max-w-2xl w-full p-6 space-y-5 shadow-2xl text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#262938] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#4635F5]/25 dark:border-[#4635F5]/35 text-[#4635F5] dark:text-[#818CF8] flex items-center justify-center">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="config-escrow-accounts-title" className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                    Configure Platform Escrow Accounts
                  </h3>
                  <span className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] uppercase font-bold">
                    Official Central Vault Accounts Displayed on Buyer Escrow Checkouts
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigAccountsModalOpen(false)}
                className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-400 hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Official Bank Accounts */}
            <div className="space-y-3">
              <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
                Official Bank Transfer Accounts
              </div>
              {draftEscrowAccounts.bankAccounts.map((acc, idx) => (
                <div
                  key={acc.id}
                  className="p-3 rounded-[16px] bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
                >
                  <input
                    type="text"
                    aria-label={`Escrow Bank Name ${idx + 1}`}
                    value={acc.bankName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftEscrowAccounts((prev) => ({
                        ...prev,
                        bankAccounts: prev.bankAccounts.map((b) =>
                          b.id === acc.id ? { ...b, bankName: val } : b
                        ),
                      }));
                    }}
                    placeholder="Bank Name"
                    className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-bold text-[#0E1015] dark:text-white"
                  />
                  <input
                    type="text"
                    aria-label={`Escrow Account Number ${idx + 1}`}
                    value={acc.accountNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftEscrowAccounts((prev) => ({
                        ...prev,
                        bankAccounts: prev.bankAccounts.map((b) =>
                          b.id === acc.id ? { ...b, accountNumber: val } : b
                        ),
                      }));
                    }}
                    placeholder="Account Number"
                    className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono font-bold text-[#0E1015] dark:text-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      aria-label={`Escrow Account Name ${idx + 1}`}
                      value={acc.accountName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftEscrowAccounts((prev) => ({
                          ...prev,
                          bankAccounts: prev.bankAccounts.map((b) =>
                            b.id === acc.id ? { ...b, accountName: val } : b
                          ),
                        }));
                      }}
                      placeholder="Account Name"
                      className="flex-1 min-w-0 px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] font-mono text-[#0E1015] dark:text-white"
                    />
                    {draftEscrowAccounts.bankAccounts.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove bank account ${acc.bankName}`}
                        onClick={() =>
                          setDraftEscrowAccounts((prev) => ({
                            ...prev,
                            bankAccounts: prev.bankAccounts.filter((b) => b.id !== acc.id),
                          }))
                        }
                        className="p-2 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] hover:bg-[#FFE4E6] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Add Bank Account Inline */}
              <div className="p-3 rounded-[16px] border border-dashed border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <input
                  type="text"
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="New Bank (e.g. Zenith MFB)"
                  className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white"
                />
                <input
                  type="text"
                  value={newBankNumber}
                  onChange={(e) => setNewBankNumber(e.target.value)}
                  placeholder="Account Number"
                  className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                />
                <input
                  type="text"
                  value={newBankAccountName}
                  onChange={(e) => setNewBankAccountName(e.target.value)}
                  placeholder="Account Title"
                  className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddDraftBankAccount}
                  className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Bank</span>
                </button>
              </div>
            </div>

            {/* Official Mobile Money */}
            <div className="space-y-2 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
                <span>Official Mobile Money Number</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  aria-label="Mobile Money Provider"
                  value={draftEscrowAccounts.mobileMoney.provider}
                  onChange={(e) =>
                    setDraftEscrowAccounts((prev) => ({
                      ...prev,
                      mobileMoney: { ...prev.mobileMoney, provider: e.target.value },
                    }))
                  }
                  placeholder="Provider"
                  className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white font-bold"
                />
                <input
                  type="text"
                  aria-label="Mobile Money Number"
                  value={draftEscrowAccounts.mobileMoney.number}
                  onChange={(e) =>
                    setDraftEscrowAccounts((prev) => ({
                      ...prev,
                      mobileMoney: { ...prev.mobileMoney, number: e.target.value },
                    }))
                  }
                  placeholder="MoMo Number"
                  className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-white"
                />
                <input
                  type="text"
                  aria-label="Mobile Money Account Name"
                  value={draftEscrowAccounts.mobileMoney.accountName}
                  onChange={(e) =>
                    setDraftEscrowAccounts((prev) => ({
                      ...prev,
                      mobileMoney: { ...prev.mobileMoney, accountName: e.target.value },
                    }))
                  }
                  placeholder="Account Title"
                  className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[#0E1015] dark:text-white"
                />
              </div>
            </div>

            {/* Official USDT/USDC Crypto Wallets */}
            <div className="space-y-2 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Official Central Crypto Wallets (USDT / USDC)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">TRC20 Central Address</label>
                  <input
                    type="text"
                    aria-label="TRC20 Central Wallet Address"
                    value={draftEscrowAccounts.crypto.trc20Address}
                    onChange={(e) =>
                      setDraftEscrowAccounts((prev) => ({
                        ...prev,
                        crypto: { ...prev.crypto, trc20Address: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[11px] text-[#0E1015] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0E1015] dark:text-white mb-1">ERC20 Central Address</label>
                  <input
                    type="text"
                    aria-label="ERC20 Central Wallet Address"
                    value={draftEscrowAccounts.crypto.erc20Address}
                    onChange={(e) =>
                      setDraftEscrowAccounts((prev) => ({
                        ...prev,
                        crypto: { ...prev.crypto, erc20Address: e.target.value },
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-[11px] text-[#0E1015] dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
              <button
                type="button"
                onClick={() => setConfigAccountsModalOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] font-bold text-[#4B5563] dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-bold cursor-pointer"
              >
                Save Platform Escrow Accounts
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
