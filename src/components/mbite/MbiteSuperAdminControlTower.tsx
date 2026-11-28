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
  INITIAL_STANDALONE_ORDERS,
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
  INITIAL_MBITE_PAYOUT_REQUESTS,
  type MbitePayoutRequest,
  type MbitePlatformPayoutConfig,
} from '../../utils/mbiteGrowthWalletLogic';
import { MbiteSuperAdminPayoutsTab } from './MbiteSuperAdminPayoutsTab';
import { MbiteSuperAdminVaultTab } from './MbiteSuperAdminVaultTab';
import { formatCurrency } from '../../utils/currency';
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
} from 'lucide-react';

export type MbiteAdminTab =
  | 'stores'
  | 'billing'
  | 'moderation'
  | 'broadcast'
  | 'support'
  | 'escrow'
  | 'disputes'
  | 'payouts'
  | 'vault';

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
  onImpersonateVendor: (vendorSlug: string) => void;
  onNavigate: (path: string) => void;
}

export const MbiteSuperAdminControlTower: React.FC<MbiteSuperAdminControlTowerProps> = ({
  currentPath,
  userRole,
  onSetUserRole,
  vendors,
  setVendors,
  products,
  setProducts,
  orders = INITIAL_STANDALONE_ORDERS,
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
  payoutRequests = INITIAL_MBITE_PAYOUT_REQUESTS,
  setPayoutRequests,
  onImpersonateVendor,
  onNavigate,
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
    return 'stores';
  }, [currentPath]);

  const [adminMobileNavOpen, setAdminMobileNavOpen] = useState(false);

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
      sentBy: 'PaySyncOS Internal Admin',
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
      <div className="min-h-screen w-full overflow-x-hidden bg-spatial-dots text-[#09090B] flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-[#E4E4E7] p-8 text-center space-y-5 shadow-[0_6px_24px_rgba(9,9,11,0.04)]">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-mono text-[10px] font-semibold uppercase">
            403 Forbidden · Restricted Internal Control Tower
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[#09090B]">
            Mbite Super Admin Authorization Required
          </h1>
          <p className="text-xs text-zinc-600 leading-relaxed">
            Access to Super Admin controls is strictly restricted to internal platform administrators (
            <span className="font-mono font-semibold text-[#059669]">
              paysyncos_internal_admin
            </span>
            ). Standard merchant sessions cannot view platform-wide stores or treasury controls.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onSetUserRole('paysyncos_internal_admin')}
              className="px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              <span>Authenticate as Internal Admin</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-semibold cursor-pointer transition-colors"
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
    escrow: 'Escrow Vault & Payouts',
    disputes: 'Arbitration & Disputes',
    payouts: 'Wallet Rules & Payout Approvals',
    vault: 'Platform Vault Accounts & PSP Rails',
  };

  const adminNavSections: {
    title: string;
    items: {
      id: MbiteAdminTab;
      label: string;
      icon: React.ReactNode;
      badge?: string;
      badgeTone?: 'cobalt' | 'mint' | 'rose' | 'amber';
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
          label: 'Escrow Vault & Ledger',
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
          className="w-full p-2.5 rounded-2xl bg-white border border-[#E4E4E7] hover:border-zinc-300 transition-colors flex items-center gap-3 text-left cursor-pointer shadow-[0_1px_2px_rgba(9,9,11,0.03)]"
        >
          <span className="w-9 h-9 rounded-xl bg-[#09090B] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
            M.
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#09090B] truncate">
              Mbite Control Tower
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[#059669] mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
              <span className="truncate">INTERNAL ADMIN</span>
            </div>
          </div>
        </button>
      </div>

      <nav aria-label="Mbite Super Admin Navigation Tabs" className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {adminNavSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-2.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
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
                    className={`w-full px-2.5 py-2 rounded-xl text-[13px] flex items-center justify-between gap-2 transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white border border-[#E4E4E7] text-[#09090B] font-semibold shadow-[0_1px_2px_rgba(9,9,11,0.04)]'
                        : 'border border-transparent text-zinc-600 hover:text-[#09090B] hover:bg-white/60 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className={isActive ? 'text-[#09090B]' : 'text-zinc-400'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-bold tabular-nums shrink-0 ${
                          item.badgeTone === 'cobalt'
                            ? 'bg-[#2563EB] text-white'
                            : item.badgeTone === 'rose'
                            ? 'bg-rose-100 text-rose-700'
                            : item.badgeTone === 'amber'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-[#ECFDF5] text-[#059669]'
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

      <div className="p-3 border-t border-[#E4E4E7] space-y-1.5">
        <button
          type="button"
          onClick={() => onSetUserRole('owner')}
          title="Test non-admin role restriction"
          className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-zinc-300 text-zinc-600 hover:text-[#09090B] font-mono text-[11px] font-semibold cursor-pointer transition-colors"
        >
          Simulate Non-Admin Role
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] text-[#09090B] flex">
      {/* Desktop Left Spatial Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-[#F7F7F5] border-r border-[#E4E4E7] sticky top-0 h-screen">
        {renderAdminSidebar()}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {adminMobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#09090B]/30 backdrop-blur-xs"
            onClick={() => setAdminMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#F7F7F5] border-r border-[#E4E4E7] h-full flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-4 pt-3">
              <span className="font-mono text-[11px] font-semibold text-zinc-500 uppercase">
                Super Admin Menu
              </span>
              <button
                type="button"
                aria-label="Close admin navigation"
                onClick={() => setAdminMobileNavOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white text-zinc-500 cursor-pointer"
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
        <header className="sticky top-0 z-30 h-16 bg-[#F7F7F5]/90 backdrop-blur-md border-b border-[#E4E4E7] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open admin navigation"
              onClick={() => setAdminMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white border border-[#E4E4E7] text-[#09090B] cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-zinc-400 font-medium shrink-0">Super Admin</span>
              <span className="text-zinc-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold tracking-[-0.015em] text-[#09090B] truncate">
                {adminBreadcrumbMap[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-zinc-700 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-zinc-500" />
              <span>Public Landing</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <span>Vendor Cockpit</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Container */}
        <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24">
          {adminToast && (
            <div className="p-3.5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs font-semibold flex items-center justify-between gap-3">
              <span>{adminToast}</span>
              <button
                type="button"
                onClick={() => setAdminToast(null)}
                className="font-mono text-[#059669] hover:text-[#064E3B] cursor-pointer px-2"
              >
                ✕
              </button>
            </div>
          )}

          {/* 1. HIGH-LEVEL KPI METRIC CARDS (Tactile Spatial OS Strip) */}
          <section
            aria-label="Mbite Super Admin High-Level KPIs"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                TOTAL ACTIVE STORES
              </div>
              <div className="font-mono text-2xl font-bold text-[#09090B] tabular-nums tracking-tight">
                {kpis.totalActiveStores}
                <span className="text-xs font-normal text-zinc-400 ml-1.5">
                  / {kpis.totalStoresCount} total
                </span>
              </div>
              <div className="font-mono text-[11px] font-medium text-[#059669]">
                Live on mbite.store
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                MONTHLY RECURRING REVENUE
              </div>
              <div className="font-mono text-2xl font-bold text-[#2563EB] tabular-nums tracking-tight">
                {formatCurrency(kpis.monthlyRecurringRevenueNgn, 'NGN')}
              </div>
              <div className="font-mono text-[11px] text-zinc-500">
                ${kpis.monthlyRecurringRevenueUsd.toFixed(2)} USD / mo
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                TOTAL PRODUCTS HOSTED
              </div>
              <div className="font-mono text-2xl font-bold text-[#09090B] tabular-nums tracking-tight">
                {kpis.totalProductsHosted.toLocaleString()}
              </div>
              <div className="font-mono text-[11px] text-zinc-500">
                Active merchant catalog SKUs
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
              <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                PENDING CUSTOM DOMAINS
              </div>
              <div className="font-mono text-2xl font-bold text-[#2563EB] tabular-nums tracking-tight">
                {kpis.pendingCustomDomainRequests}
              </div>
              <div className="font-mono text-[11px] text-zinc-500">
                Awaiting DNS CNAME SSL check
              </div>
            </div>
          </section>

        {/* ==========================================================================
            TAB 1: ALL STORES DIRECTORY (/app/admin/mbite/stores)
           ========================================================================== */}
        {activeTab === 'stores' && (
          <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] shadow-2xs overflow-visible">
            {/* Search & Filter Bar */}
            <div className="p-5 border-b border-[#E4E4E7] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-extrabold text-[#09090B]">
                  Mbite Standalone Stores Directory
                </h2>
                <p className="text-xs text-zinc-500">
                  Search stores by name, slug, or owner email; impersonate merchant views, switch plan tiers, or suspend violating storefronts.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[260px]">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search stores by name, slug, or owner email"
                    placeholder="Search store name, slug, or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
                  />
                </div>

                <div className="flex items-center gap-1.5 bg-[#F7F7F5] p-1 rounded-lg border border-[#E4E4E7]">
                  {(['All', 'Active', 'Suspended', 'Trial'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
                        statusFilter === status
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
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
                  <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono text-[10px] border-b border-[#E4E4E7]">
                    <th className="py-3 px-4">Store Name</th>
                    <th className="py-3 px-4">Slug URL</th>
                    <th className="py-3 px-4">Owner Phone / Email</th>
                    <th className="py-3 px-4 text-right">Products Count</th>
                    <th className="py-3 px-4 text-center">Plan Tier</th>
                    <th className="py-3 px-4 text-center">Status Badge</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {filteredVendors.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-zinc-500">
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
                        <tr key={vendor.id} className="hover:bg-[#F7F7F5]/80 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-extrabold text-[#09090B]">{vendor.storeName}</div>
                            <div className="text-[11px] text-zinc-500 flex items-center gap-1.5 mt-0.5">
                              <span>{vendor.ownerFullName}</span>
                              {vendor.kycStatus === 'verified' && (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-[9px] font-bold">
                                  KYC {vendor.kycVerificationType}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() => onNavigate(`/mbite/${vendor.storeSlug}`)}
                              className="font-mono text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>mbite.store/{vendor.storeSlug}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                            {vendor.customDomainRequest?.status === 'pending' && (
                              <div className="font-mono text-[10px] text-amber-700 mt-0.5">
                                Custom Domain Pending: {vendor.customDomainRequest.domain}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-mono text-xs font-semibold text-zinc-800">
                              {vendor.whatsappPhone}
                            </div>
                            <div className="text-[11px] text-zinc-500">{vendor.email}</div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono text-sm font-extrabold text-[#09090B] tabular-nums">
                            {prodCount}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                                tier === 'Pro'
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  : tier === 'Starter'
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : 'bg-[#F4F4F5] text-zinc-700 border-[#E4E4E7]'
                              }`}
                            >
                              {tier}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                                status === 'Active'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : status === 'Trial'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-rose-50 text-rose-800 border-rose-200'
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
                                className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-[#F4F4F5] text-zinc-800 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>Actions</span>
                                <MoreVertical className="w-3.5 h-3.5 text-zinc-500" />
                              </button>
                            </div>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                aria-label={`Super Admin Actions for ${vendor.storeName}`}
                                className="absolute right-4 mt-1.5 w-60 rounded-xl bg-white border border-[#E4E4E7] shadow-xl z-50 text-left py-1.5 divide-y divide-[#E4E4E7]"
                              >
                                <div className="py-1">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenDropdownVendorId(null);
                                      onImpersonateVendor(vendor.storeSlug);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-bold text-zinc-800 hover:bg-[#F7F7F5] flex items-center gap-2 cursor-pointer"
                                  >
                                    <UserCheck className="w-4 h-4 text-emerald-600" />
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
                                      className="w-full px-3.5 py-2 text-xs font-bold text-zinc-800 hover:bg-[#F7F7F5] flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-indigo-600" />
                                        <span>Change Plan Tier</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-zinc-400">
                                        {tier} ▾
                                      </span>
                                    </button>

                                    {isTierSubmenuOpen && (
                                      <div className="px-3 py-2 bg-[#F7F7F5] border-y border-[#E4E4E7] flex items-center gap-1.5">
                                        {(['Free', 'Starter', 'Pro'] as const).map((tOption) => (
                                          <button
                                            key={tOption}
                                            type="button"
                                            onClick={() =>
                                              handleSwitchStorePlanTier(vendor, tOption)
                                            }
                                            className={`flex-1 py-1 px-2 rounded text-[11px] font-mono font-bold cursor-pointer border ${
                                              tier === tOption
                                                ? 'bg-[#09090B] text-white border-[#09090B]'
                                                : 'bg-white text-zinc-700 border-[#E4E4E7] hover:bg-[#F4F4F5]'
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
                                    className="w-full px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50/60 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Ban className="w-4 h-4 text-amber-600" />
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
                                    className="w-full px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 text-rose-600" />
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
            <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  LIVE SAAS PRICING ENGINE
                </span>
                <h2 className="text-base font-extrabold text-[#09090B] mt-1">
                  Mbite Plan Editor &amp; Instant Pricing Publisher
                </h2>
                <p className="text-xs text-zinc-500">
                  Update plan names, monthly/annual prices in NGN &amp; USD, maximum product limits, and feature entitlements. Publishing pushes live to the public Mbite landing page and vendor upgrade screens.
                </p>
              </div>

              <button
                type="submit"
                className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer transition shadow-xs"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Publish Pricing Updates</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {draftPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-4 flex flex-col justify-between shadow-2xs"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
                      <span className="px-2.5 py-1 rounded bg-[#09090B] text-white font-mono text-xs font-bold uppercase">
                        {plan.id} Tier
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        Updated: {plan.updatedAt}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        Plan Display Name
                      </label>
                      <input
                        type="text"
                        aria-label={`${plan.id} Plan Display Name`}
                        value={plan.name}
                        onChange={(e) =>
                          handleUpdateDraftPlanField(plan.id, 'name', e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs font-extrabold text-[#09090B]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs font-bold text-[#09090B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs font-bold text-[#09090B]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs font-bold text-[#09090B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs font-bold text-[#09090B]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-zinc-700 mb-1">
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
                        className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs font-bold text-[#09090B]"
                      />
                    </div>

                    {/* Feature Flags */}
                    <div className="pt-2 border-t border-[#E4E4E7] space-y-2">
                      <div className="text-[11px] font-extrabold uppercase text-zinc-500 font-mono">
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
                          className="flex items-center justify-between p-2 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-zinc-800">{label}</span>
                          <input
                            type="checkbox"
                            checked={plan.featureFlags[flagKey]}
                            onChange={() => handleToggleDraftFeatureFlag(plan.id, flagKey)}
                            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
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
          <section className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold text-[#09090B]">
                  Mbite Content Moderation &amp; Anti-Scam Queue
                </h2>
                <p className="text-xs text-zinc-500">
                  Review stores or products flagged by automated filters or buyer reports and instantly unpublish violating listings.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-[#F7F7F5] p-1 rounded-lg border border-[#E4E4E7]">
                {(['all', 'flagged', 'unpublished', 'cleared'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setModFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase cursor-pointer transition ${
                      modFilter === st
                        ? 'bg-[#09090B] text-white'
                        : 'text-zinc-600 hover:text-[#09090B]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#E4E4E7]">
              {filteredModerationItems.map((item) => (
                <div
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F7F7F5]/70"
                >
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                          item.severity === 'high'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {item.severity} severity • {item.flaggedSource}
                      </span>
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        mbite.store/{item.storeSlug}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        • {item.reportedAt}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-[#09090B]">
                      {item.itemTitle}{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        ({item.storeName})
                      </span>
                    </h3>

                    <p className="text-xs text-zinc-600 leading-relaxed">{item.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                        item.status === 'flagged'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : item.status === 'unpublished'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}
                    >
                      {item.status}
                    </span>

                    {item.status !== 'unpublished' && (
                      <button
                        type="button"
                        onClick={() => handleUnpublishModerationItem(item.id)}
                        className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Unpublish Listing</span>
                      </button>
                    )}

                    {item.status === 'flagged' && (
                      <button
                        type="button"
                        onClick={() => handleClearModerationFlag(item.id)}
                        className="px-3.5 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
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
              className="lg:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-4 text-xs"
            >
              <div className="border-b border-[#E4E4E7] pb-3">
                <h2 className="text-sm font-extrabold text-[#09090B]">
                  Dispatch Merchant Broadcast
                </h2>
                <p className="text-xs text-zinc-500">
                  Send platform announcements to Mbite vendors via WhatsApp, Email, and Vendor Cockpit banners.
                </p>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Broadcast Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Holiday Traffic Surge Readiness"
                  value={bcastTitle}
                  onChange={(e) => setBcastTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-[#09090B] font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">
                  Target Vendor Plan Segment
                </label>
                <select
                  value={bcastAudience}
                  onChange={(e) => setBcastAudience(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-bold text-[#09090B]"
                >
                  <option value="All">All Mbite Stores ({vendors.length})</option>
                  <option value="Pro">Pro Tier Vendors Only</option>
                  <option value="Starter">Starter Tier Vendors Only</option>
                  <option value="Free">Free Tier Vendors Only</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Delivery Channels</label>
                <div className="flex flex-wrap gap-2">
                  {(['WhatsApp', 'Email', 'Dashboard Banner'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleBroadcastChannel(ch)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        bcastChannels.includes(ch)
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      {bcastChannels.includes(ch) ? '✓ ' : ''}
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Announcement Message *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Write your announcement to Mbite merchants..."
                  value={bcastMessage}
                  onChange={(e) => setBcastMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-[#09090B]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Send className="w-4 h-4 text-emerald-400" />
                <span>Send Merchant Broadcast</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#09090B]">
                  Recent Platform Broadcast Log ({broadcasts.length})
                </h2>
                <span className="font-mono text-xs text-zinc-500">Live Delivery Feed</span>
              </div>

              <div className="divide-y divide-[#E4E4E7]">
                {broadcasts.map((b) => (
                  <div key={b.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-[#09090B]">{b.title}</span>
                      <span className="font-mono text-[11px] text-zinc-500">{b.sentAt}</span>
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">{b.message}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-[#F4F4F5] text-zinc-700 font-bold">
                        Segment: {b.audienceTier} ({b.recipientsCount} stores)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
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
            <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden shadow-2xs">
              <div className="p-4 border-b border-[#E4E4E7] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-extrabold text-[#09090B]">
                      Merchant Support Inbox
                    </h2>
                    <p className="text-[11px] text-zinc-500 font-mono">
                      {supportCounts.open} Open • {supportCounts.inProgress} In Progress • {supportCounts.resolved} Resolved
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold">
                    LIVE SYNC
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search support threads by store, slug, email, or ticket"
                    placeholder="Search store, slug, or ticket #..."
                    value={supportSearch}
                    onChange={(e) => setSupportSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(['All', 'Open', 'In Progress', 'Resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSupportStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition border ${
                        supportStatusFilter === st
                          ? 'bg-[#09090B] text-white border-[#09090B]'
                          : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7] hover:bg-[#F4F4F5]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-[#E4E4E7] max-h-[600px] overflow-y-auto">
                {filteredSupportTickets.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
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
                            ? 'bg-[#09090B]/5 border-l-4 border-l-emerald-600'
                            : 'hover:bg-[#F7F7F5]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {ticket.unreadByAdmin && (
                              <span
                                className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                                title="Unread merchant reply"
                              />
                            )}
                            <span className="font-mono text-[11px] font-bold text-zinc-500">
                              #{ticket.ticketRef}
                            </span>
                            <span className="text-xs font-extrabold text-[#09090B] truncate">
                              {vendor?.storeName || ticket.vendorSlug}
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

                        <div className="text-xs font-bold text-zinc-800 line-clamp-1">
                          {ticket.subject}
                        </div>

                        <div className="text-[11px] text-zinc-500 line-clamp-1">
                          {lastMsg?.body}
                        </div>

                        <div className="flex items-center justify-between pt-0.5 font-mono text-[10px] text-zinc-400">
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
                <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden shadow-2xs flex flex-col">
                  {/* Merchant Metadata Card */}
                  <div className="bg-[#F7F7F5] border-b border-[#E4E4E7] p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#09090B] text-white">
                            #{selectedTicket.ticketRef}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-zinc-200/80 text-zinc-700 font-mono text-[10px] font-bold uppercase">
                            {selectedTicket.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase border ${
                              selectedTicket.status === 'Open'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : selectedTicket.status === 'In Progress'
                                ? 'bg-blue-50 text-blue-800 border-blue-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {selectedTicket.status}
                          </span>
                        </div>
                        <h3 className="text-base font-extrabold text-[#09090B]">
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
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                              selectedTicket.status === st
                                ? 'bg-[#09090B] text-white border-[#09090B]'
                                : 'bg-white text-zinc-700 border-[#E4E4E7] hover:bg-[#F4F4F5]'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleUpdateTicketStatus(selectedTicket.id, 'Resolved')}
                          disabled={selectedTicket.status === 'Resolved'}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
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

                    {/* Merchant Metadata Strip: Store Name, Slug, Email, WhatsApp Number, Active Subscription Plan */}
                    <div
                      aria-label="Merchant Metadata"
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-3 border-t border-[#E4E4E7]"
                    >
                      <div className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                          Store Name
                        </div>
                        <div className="text-xs font-extrabold text-[#09090B] truncate">
                          {selectedTicketVendor?.storeName || selectedTicket.vendorSlug}
                        </div>
                      </div>

                      <div className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                          Store Slug
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(
                              `/mbite/${selectedTicketVendor?.storeSlug || selectedTicket.vendorSlug}`
                            )
                          }
                          className="w-full text-left font-mono text-xs font-bold text-emerald-700 hover:underline truncate block cursor-pointer"
                        >
                          mbite.store/{selectedTicketVendor?.storeSlug || selectedTicket.vendorSlug}
                        </button>
                      </div>

                      <div className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold flex items-center gap-1">
                          <Mail className="w-3 h-3 shrink-0" /> Email
                        </div>
                        <div className="font-mono text-[11px] font-semibold text-zinc-800 truncate">
                          {selectedTicketVendor?.email || 'vendor@mbite.store'}
                        </div>
                      </div>

                      <div className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold flex items-center gap-1">
                          <Phone className="w-3 h-3 shrink-0" /> WhatsApp
                        </div>
                        <div className="font-mono text-[11px] font-bold text-zinc-800 truncate">
                          {selectedTicketVendor?.whatsappPhone || 'Not listed'}
                        </div>
                      </div>

                      <div className="bg-white rounded-lg border border-[#E4E4E7] px-3 py-2 min-w-0">
                        <div className="text-[10px] font-mono uppercase text-zinc-400 font-bold">
                          Active Plan
                        </div>
                        <div className="font-mono text-xs font-extrabold text-indigo-700 uppercase truncate">
                          {selectedTicketVendor?.planTier || 'Pro'} Plan
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Conversation History */}
                  <div className="p-5 space-y-4 bg-[#F7F7F5]/60 min-h-[300px] max-h-[420px] overflow-y-auto">
                    {selectedTicket.messages.map((msg) => {
                      const isAdmin = msg.senderRole === 'super_admin';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-2xs border ${
                              isAdmin
                                ? 'bg-[#09090B] text-white border-zinc-800'
                                : 'bg-white text-zinc-800 border-[#E4E4E7]'
                            }`}
                          >
                            <div
                              className={`flex items-center gap-2 mb-1 font-mono text-[10px] font-bold ${
                                isAdmin ? 'text-emerald-300' : 'text-zinc-500'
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
                    className="p-4 bg-white border-t border-[#E4E4E7] flex flex-col sm:flex-row gap-3"
                  >
                    <input
                      type="text"
                      aria-label="Write a Super Admin support reply"
                      placeholder={`Reply to ${selectedTicketVendor?.storeName || selectedTicket.vendorSlug} in real time...`}
                      value={adminReplyText}
                      onChange={(e) => setAdminReplyText(e.target.value)}
                      className="flex-1 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B] font-medium"
                    />
                    <button
                      type="submit"
                      disabled={!adminReplyText.trim()}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Reply</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-12 text-center space-y-2">
                  <MessageSquare className="w-8 h-8 text-zinc-300 mx-auto" />
                  <div className="text-sm font-extrabold text-zinc-800">
                    Select a merchant support thread
                  </div>
                  <p className="text-xs text-zinc-500">
                    Choose a ticket on the left to inspect store metadata and respond in real time.
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ==========================================================================
            TAB 6: ESCROW VAULT & PAYOUTS (/app/admin/escrow)
           ========================================================================== */}
        {activeTab === 'escrow' && (
          <section aria-label="Super Admin Escrow Vault & Payouts" className="space-y-6">
            {/* Funded Buyer Transfer Alert Banner */}
            {escrowTelemetry.fundedOrdersCount > 0 && (
              <div
                role="status"
                className="p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-extrabold text-amber-950">
                      {escrowTelemetry.fundedOrdersCount} New Buyer Escrow Transfer
                      {escrowTelemetry.fundedOrdersCount === 1 ? '' : 's'} Logged Into Mbite Central Vault (
                      <span className="font-mono">
                        {formatCurrency(escrowTelemetry.fundedOrdersAmount, 'NGN')}
                      </span>
                      )
                    </div>
                    <div className="text-amber-900">
                      Review transfer references &amp; uploaded proofs, then confirm delivery or release merchant payout when fulfilled.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEscrowStatusFilter('escrow_funded')}
                  className="px-3.5 py-2 rounded-lg bg-amber-900 hover:bg-amber-950 text-white font-extrabold text-xs cursor-pointer"
                >
                  Filter Funded ({escrowTelemetry.fundedOrdersCount})
                </button>
              </div>
            )}

            {/* Real-Time Financial Telemetry Cards (4 Metrics) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                    TOTAL FUNDS LOCKED IN ESCROW
                  </span>
                  <Lock className="w-4 h-4 text-[#2563EB] shrink-0" />
                </div>
                <div
                  data-testid="escrow-vault-total-funds"
                  className="font-mono text-2xl font-bold text-[#2563EB] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.totalFundsInEscrowVault, 'NGN')}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  {escrowTelemetry.fundedOrdersCount} funded · {escrowTelemetry.pendingPayoutReleasesCount - escrowTelemetry.fundedOrdersCount} held · {escrowTelemetry.frozenDisputesCount} disputed
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                    PLATFORM ESCROW FEES (1%)
                  </span>
                  <TrendingUp className="w-4 h-4 text-[#10B981] shrink-0" />
                </div>
                <div
                  data-testid="escrow-platform-fees-collected"
                  className="font-mono text-2xl font-bold text-[#059669] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.platformEscrowFeesCollected, 'NGN')}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  1% vault fee across {escrowTelemetry.totalEscrowTransactions} orders
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                    PENDING MERCHANT PAYOUTS
                  </span>
                  <Truck className="w-4 h-4 text-amber-600 shrink-0" />
                </div>
                <div
                  data-testid="escrow-pending-payout-releases"
                  className="font-mono text-2xl font-bold text-[#09090B] tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.pendingPayoutReleasesAmount, 'NGN')}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  {escrowTelemetry.pendingPayoutReleasesCount} orders awaiting release
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-400">
                    ACTIVE DISPUTES
                  </span>
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                </div>
                <div
                  data-testid="escrow-disputed-funds"
                  className="font-mono text-2xl font-bold text-rose-600 tabular-nums tracking-tight"
                >
                  {formatCurrency(escrowTelemetry.frozenDisputesAmount, 'NGN')}
                </div>
                <div className="text-[11px] text-zinc-500 font-mono">
                  {escrowTelemetry.frozenDisputesCount} frozen dispute{escrowTelemetry.frozenDisputesCount === 1 ? '' : 's'} in arbitration
                </div>
              </div>
            </div>

            {/* Active Central Platform Escrow Accounts Summary Strip */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669]">
                    CENTRAL ESCROW ACCOUNTS ACTIVE
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    Updated {platformEscrowAccounts.updatedAt}
                  </span>
                </div>
                <div className="text-xs text-zinc-700 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {platformEscrowAccounts.bankAccounts[0] && (
                    <span className="font-mono">
                      <strong className="text-[#09090B]">
                        {platformEscrowAccounts.bankAccounts[0].bankName}
                      </strong>{' '}
                      • {platformEscrowAccounts.bankAccounts[0].accountNumber}
                    </span>
                  )}
                  <span className="font-mono text-zinc-600">
                    MoMo: {platformEscrowAccounts.mobileMoney.number}
                  </span>
                  <span className="font-mono text-zinc-600">
                    TRC20: {platformEscrowAccounts.crypto.trc20Address.slice(0, 12)}...
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={openConfigureAccountsModal}
                className="px-4 py-2 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0 transition whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Configure Platform Escrow Accounts</span>
              </button>
            </div>

            {/* Filterable Escrow Transactions Table */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
              <div className="p-5 border-b border-[#E4E4E7] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB]">
                      CENTRALIZED ESCROW LEDGER
                    </span>
                  </div>
                  <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#09090B]">
                    Escrow Transaction Ledger &amp; Merchant Payouts
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Manage buyer transfers into Mbite&apos;s central accounts, release payouts to verified vendor banks, or issue refunds.
                  </p>
                </div>

                <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      aria-label="Search escrow transactions"
                      value={escrowSearchQuery}
                      onChange={(e) => setEscrowSearchQuery(e.target.value)}
                      placeholder="Search order ref, store..."
                      className="pl-8 pr-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-xs text-[#09090B] w-44"
                    />
                  </div>
                  <div className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] overflow-x-auto max-w-full">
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
                        className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                          escrowStatusFilter === item.key
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600 hover:text-[#09090B]'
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
                    <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono text-[10px] border-b border-[#E4E4E7]">
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Store Name</th>
                      <th className="py-3 px-4">Buyer Name</th>
                      <th className="py-3 px-4 text-right">Total Principal</th>
                      <th className="py-3 px-4 text-right">Mbite 1% Fee</th>
                      <th className="py-3 px-4 text-center">Escrow Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {filteredEscrowOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-xs text-zinc-500">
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
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : normStatus === 'escrow_frozen'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : normStatus === 'refunded'
                            ? 'bg-[#F4F4F5] text-zinc-700 border-zinc-300'
                            : normStatus === 'escrow_funded'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : 'bg-amber-50 text-amber-800 border-amber-300';

                        return (
                          <tr key={ord.id} className="hover:bg-[#F7F7F5]">
                            <td className="py-3.5 px-4 font-mono whitespace-nowrap">
                              <div className="font-extrabold text-[#09090B]">#{ord.orderRef}</div>
                              <div className="text-[10px] text-zinc-500">
                                {ord.vaultId || `VLT-${ord.orderRef}`}
                              </div>
                              {ord.transferReceiptRef && (
                                <div className="text-[10px] text-indigo-700 font-semibold">
                                  Ref: {ord.transferReceiptRef}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#09090B]">
                                {vendor?.storeName || ord.vendorSlug}
                              </div>
                              <div className="font-mono text-[11px] text-emerald-700">
                                mbite.store/{ord.vendorSlug}
                              </div>
                              {vendor && (
                                <div className="font-mono text-[10px] text-zinc-500">
                                  {vendor.bankDetails.bankName} • {vendor.bankDetails.accountNumber}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-[#09090B]">{ord.buyerName}</div>
                              <div className="font-mono text-[10px] text-zinc-500">
                                {ord.buyerPhone}
                                {ord.trackingWaybill ? ` · Waybill: ${ord.trackingWaybill}` : ''}
                              </div>
                              {ord.escrowProofAttachmentName && (
                                <div className="font-mono text-[10px] text-emerald-700">
                                  Proof: {ord.escrowProofAttachmentName}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                              {formatCurrency(heldPrincipal, currency)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                              +{formatCurrency(ord.escrowFee || 0, currency)}
                            </td>
                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold border inline-block ${badgeStyle}`}
                              >
                                {displayLabel}
                              </span>
                              <div className="font-mono text-[9px] text-zinc-400 mt-0.5">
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
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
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
                                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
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
                                  className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Scale className="w-3 h-3 text-emerald-400" />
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
                className="p-4 rounded-xl bg-emerald-950 text-white border border-emerald-700 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{lastArbitrationBanner.summary}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastArbitrationBanner(null)}
                    className="text-emerald-300 hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {lastArbitrationBanner.notifications.length > 0 && (
                  <div className="space-y-1 font-mono text-[11px] text-emerald-100/90 pl-6">
                    {lastArbitrationBanner.notifications.map((note, idx) => (
                      <div key={idx}>• {note}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 4 Columns: Centralized Dispute Inbox (escrow_frozen) */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden shadow-2xs">
                <div className="p-4 border-b border-[#E4E4E7] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-mono text-[10px] font-bold uppercase text-rose-700">
                        ARBITRATION QUEUE
                      </span>
                      <h2 className="text-sm font-extrabold text-[#09090B]">
                        Escrow Disputes Inbox ({arbitrationOrders.length})
                      </h2>
                    </div>
                    <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('escrow_frozen')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          disputeFilterMode === 'escrow_frozen'
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600'
                        }`}
                      >
                        Frozen ({escrowTelemetry.frozenDisputesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('all')}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          disputeFilterMode === 'all'
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600'
                        }`}
                      >
                        All Cases
                      </button>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[#E4E4E7] max-h-[600px] overflow-y-auto">
                  {arbitrationOrders.length === 0 ? (
                    <div className="p-6 text-center space-y-2 text-xs text-zinc-500">
                      <p>No active frozen disputes in queue.</p>
                      <button
                        type="button"
                        onClick={() => setDisputeFilterMode('all')}
                        className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-zinc-800 font-bold cursor-pointer"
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
                            isSelected ? 'bg-[#09090B] text-white' : 'hover:bg-[#F7F7F5] text-[#09090B]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-extrabold">
                              #{ord.orderRef}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                                normStatus === 'escrow_frozen'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                                  : normStatus === 'released'
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                  : normStatus === 'refunded'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                  : 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40'
                              }`}
                            >
                              {normStatus}
                            </span>
                          </div>
                          <div className="text-xs font-bold truncate">
                            {vendor?.storeName || ord.vendorSlug} ↔ {ord.buyerName}
                          </div>
                          <div
                            className={`text-[11px] line-clamp-1 ${
                              isSelected ? 'text-zinc-300' : 'text-zinc-500'
                            }`}
                          >
                            {ord.escrowDisputeReason || 'Escrow Vault Inspection'}
                          </div>
                          <div className="flex items-center justify-between font-mono text-[11px] pt-1">
                            <span>{formatCurrency(ord.totalAmount, currency)}</span>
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
                  <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-10 text-center text-xs text-zinc-500">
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
                        className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden shadow-2xs space-y-6 p-5 sm:p-6"
                      >
                        {/* Header */}
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E7] pb-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-black text-[#09090B]">
                                Order #{ord.orderRef}
                              </span>
                              <span className="px-2.5 py-0.5 rounded font-mono text-[11px] font-bold border bg-rose-50 text-rose-800 border-rose-200">
                                {normStatus}
                              </span>
                              <span className="font-mono text-xs text-zinc-500">
                                Vault: {ord.vaultId || `VLT-${ord.orderRef}`}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600 mt-1">
                              Vendor:{' '}
                              <strong className="text-[#09090B]">
                                {vendor?.storeName || ord.vendorSlug}
                              </strong>{' '}
                              · Buyer: <strong className="text-[#09090B]">{ord.buyerName}</strong> (
                              <span className="font-mono">{ord.buyerPhone}</span>)
                            </p>
                          </div>

                          <div className="text-right font-mono">
                            <div className="text-[10px] uppercase text-zinc-500">
                              Held Vault Principal
                            </div>
                            <div className="text-lg font-black text-[#09090B] tabular-nums">
                              {formatCurrency(heldPrincipal, currency)}
                            </div>
                            <div className="text-[11px] text-emerald-700 font-bold">
                              +1% Platform Fee: {formatCurrency(ord.escrowFee || 0, currency)}
                            </div>
                          </div>
                        </div>

                        {/* Metadata Grid: Transfer Receipts & Courier Delivery Proof */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2">
                            <div className="font-mono text-[10px] font-bold uppercase text-zinc-500 flex items-center gap-1.5">
                              <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Transfer Receipt &amp; Settlement Vault</span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px] text-zinc-700">
                              <div>
                                Transfer Receipt Ref:{' '}
                                <strong className="text-[#09090B]">
                                  {ord.transferReceiptRef || `TRF-${ord.orderRef}-VERIFIED`}
                                </strong>
                              </div>
                              <div>
                                Payment Rail:{' '}
                                <strong className="text-[#09090B]">
                                  {ord.paymentMethod || 'Direct Bank Transfer'}
                                </strong>
                              </div>
                              {vendor && (
                                <div>
                                  Vendor Payout Bank:{' '}
                                  <strong className="text-[#09090B]">
                                    {vendor.bankDetails.bankName} • {vendor.bankDetails.accountNumber}
                                  </strong>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2">
                            <div className="font-mono text-[10px] font-bold uppercase text-zinc-500 flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-indigo-600" />
                              <span>Delivery Proof &amp; Courier Waybill</span>
                            </div>
                            <div className="space-y-1 font-mono text-[11px] text-zinc-700">
                              <div>
                                Courier Service:{' '}
                                <strong className="text-[#09090B]">
                                  {ord.courierName || 'GIG Logistics / Dispatch Rider'}
                                </strong>
                              </div>
                              <div>
                                Waybill Number:{' '}
                                <strong className="text-[#09090B]">
                                  {ord.trackingWaybill || 'Awaiting waybill upload'}
                                </strong>
                              </div>
                              <div>
                                Dispatch Receipt:{' '}
                                <strong className="text-[#09090B]">
                                  {ord.dispatchReceiptRef || 'DSP-VERIFIED'}
                                </strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Dispute Claim & Buyer Evidence */}
                        <div className="p-4 rounded-xl bg-rose-50/80 border border-rose-200 space-y-1.5 text-xs">
                          <div className="font-extrabold text-rose-950 flex items-center justify-between">
                            <span>
                              Reported Dispute Reason:{' '}
                              {ord.escrowDisputeReason || 'Escrow Inspection Requested'}
                            </span>
                            {ord.escrowDisputedAt && (
                              <span className="font-mono text-[10px] text-rose-700">
                                {ord.escrowDisputedAt}
                              </span>
                            )}
                          </div>
                          <p className="text-rose-900 leading-relaxed">
                            {ord.escrowDisputeEvidence ||
                              'Buyer requested Super Admin inspection of courier waybill and item condition before releasing escrow principal.'}
                          </p>
                          {ord.escrowDisputeAttachmentName && (
                            <div className="font-mono text-[11px] font-bold text-rose-800 pt-1">
                              Attached Proof File: {ord.escrowDisputeAttachmentName}
                            </div>
                          )}
                        </div>

                        {/* Full In-App Order-Locked Chat Logs Between Buyer & Vendor */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-extrabold uppercase tracking-wider text-zinc-600 flex items-center gap-1.5">
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Full In-App Order-Locked Chat Transcript (#{ord.orderRef})</span>
                            </h3>
                            <span className="font-mono text-[10px] text-zinc-500">
                              {chatLogs.length} messages
                            </span>
                          </div>
                          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] max-h-64 overflow-y-auto space-y-2.5 text-xs">
                            {chatLogs.length === 0 ? (
                              <div className="text-zinc-500 text-center py-4">
                                No chat messages logged for this order.
                              </div>
                            ) : (
                              chatLogs.map((msg) => (
                                <div
                                  key={msg.id}
                                  className="p-3 rounded-lg bg-white border border-[#E4E4E7] space-y-1"
                                >
                                  <div className="flex items-center justify-between font-mono text-[10px] text-zinc-500">
                                    <span className="font-bold uppercase text-zinc-800">
                                      [{msg.senderRole}] {msg.senderName}
                                    </span>
                                    <span>{msg.createdAt}</span>
                                  </div>
                                  <p className="text-zinc-700 leading-relaxed">{msg.body}</p>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Super Admin Arbitration Decision Controls */}
                        <div className="pt-4 border-t border-[#E4E4E7] space-y-3 text-xs">
                          <div>
                            <label
                              htmlFor="super-admin-arbitration-notes"
                              className="block font-bold text-zinc-700 mb-1"
                            >
                              Super Admin Arbitration Notes (Included in WhatsApp &amp; Email Dispatch)
                            </label>
                            <input
                              id="super-admin-arbitration-notes"
                              type="text"
                              value={arbitrationNotesInput}
                              onChange={(e) => setArbitrationNotesInput(e.target.value)}
                              placeholder="Enter official ruling summary for buyer & vendor notification..."
                              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-[#09090B]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleExecuteArbitrationRuling(ord.id, 'release_to_vendor')
                              }
                              className="flex-1 min-w-[240px] py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                            >
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Rule in Favor of Vendor (Release Funds)</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleExecuteArbitrationRuling(ord.id, 'refund_to_buyer')
                              }
                              className="flex-1 min-w-[240px] py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-xs"
                            >
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              <span>Issue Refund to Buyer (From Vault)</span>
                            </button>
                          </div>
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
        </main>
      </div>

      {/* SECURE DELETE STORE CONFIRMATION MODAL */}
      {storePendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-store-modal-title"
          className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="delete-store-modal-title" className="text-sm font-extrabold text-[#09090B]">
                    Confirm Permanent Store Deletion
                  </h3>
                  <span className="font-mono text-[10px] text-rose-600 uppercase font-bold">
                    Destructive Super Admin Action
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStorePendingDelete(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-[#09090B]">{storePendingDelete.storeName}</strong> (
              <span className="font-mono text-zinc-800">
                mbite.store/{storePendingDelete.storeSlug}
              </span>
              )? This will immediately remove the storefront and unpublish all hosted catalog items.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setStorePendingDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-bold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteStore}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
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
              className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 id="release-payout-modal-title" className="text-sm font-extrabold text-[#09090B]">
                        Release Payout to Merchant
                      </h3>
                      <span className="font-mono text-[10px] text-emerald-700 uppercase font-bold">
                        Order #{ord.orderRef}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPayoutModalOrderId(null)}
                    className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5">
                  <div className="text-[10px] font-mono uppercase text-zinc-500 font-bold">
                    Destination Verified Vendor Bank Account
                  </div>
                  <div className="font-bold text-[#09090B]">
                    {vendor?.storeName || ord.vendorSlug}
                  </div>
                  <div className="font-mono text-xs font-extrabold text-emerald-800">
                    {vendor?.bankDetails.bankName || 'Verified Settlement Bank'} •{' '}
                    {vendor?.bankDetails.accountNumber || '0000000000'}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-600">
                    {vendor?.bankDetails.accountName || 'VERIFIED MERCHANT'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                  <span className="font-bold text-emerald-950">Net Principal to Settle:</span>
                  <span className="font-mono text-base font-black text-emerald-900 tabular-nums">
                    {formatCurrency(principal, currency)}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => setPayoutModalOrderId(null)}
                    className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-bold text-zinc-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleExecuteArbitrationRuling(ord.id, 'release_to_vendor');
                      setPayoutModalOrderId(null);
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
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
              className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-6 space-y-4 shadow-2xl text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                      <ShieldAlert className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 id="issue-refund-modal-title" className="text-sm font-extrabold text-[#09090B]">
                        Issue Refund to Buyer
                      </h3>
                      <span className="font-mono text-[10px] text-rose-700 uppercase font-bold">
                        Order #{ord.orderRef}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRefundModalOrderId(null)}
                    className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1">
                  <div className="font-bold text-[#09090B]">Buyer: {ord.buyerName}</div>
                  <div className="font-mono text-[11px] text-zinc-600">
                    Phone: {ord.buyerPhone} · Ref: {ord.transferReceiptRef || `TRF-${ord.orderRef}`}
                  </div>
                  <div className="font-mono text-sm font-black text-rose-700 pt-1 tabular-nums">
                    Refund Amount: {formatCurrency(principal, currency)}
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Refund Audit Reason
                  </label>
                  <input
                    type="text"
                    value={refundModalNotes}
                    onChange={(e) => setRefundModalNotes(e.target.value)}
                    placeholder="e.g. Buyer cancellation approved / delivery SLA missed"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-[#09090B]"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => setRefundModalOrderId(null)}
                    className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-bold text-zinc-700 cursor-pointer"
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
                      setSupportTickets(result.supportTickets);
                      setRefundModalOrderId(null);
                      triggerToast(result.notificationSummary);
                    }}
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSavePlatformEscrowAccountsForm}
            className="bg-white rounded-2xl border border-[#E4E4E7] max-w-2xl w-full p-6 space-y-5 shadow-2xl text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="config-escrow-accounts-title" className="text-sm font-extrabold text-[#09090B]">
                    Configure Platform Escrow Accounts
                  </h3>
                  <span className="font-mono text-[10px] text-indigo-700 uppercase font-bold">
                    Official Central Vault Accounts Displayed on Buyer Escrow Checkouts
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigAccountsModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Official Bank Accounts */}
            <div className="space-y-3">
              <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                Official Bank Transfer Accounts
              </div>
              {draftEscrowAccounts.bankAccounts.map((acc, idx) => (
                <div
                  key={acc.id}
                  className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] grid grid-cols-1 sm:grid-cols-3 gap-2 items-center"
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
                    className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-white font-bold text-[#09090B]"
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
                    className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-white font-mono font-bold text-[#09090B]"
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
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-white font-mono text-[#09090B]"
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
                        className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Add Bank Account Inline */}
              <div className="p-3 rounded-xl border border-dashed border-[#E4E4E7] bg-white grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <input
                  type="text"
                  value={newBankName}
                  onChange={(e) => setNewBankName(e.target.value)}
                  placeholder="New Bank (e.g. Zenith MFB)"
                  className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-[#09090B]"
                />
                <input
                  type="text"
                  value={newBankNumber}
                  onChange={(e) => setNewBankNumber(e.target.value)}
                  placeholder="Account Number"
                  className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[#09090B]"
                />
                <input
                  type="text"
                  value={newBankAccountName}
                  onChange={(e) => setNewBankAccountName(e.target.value)}
                  placeholder="Account Title"
                  className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[#09090B]"
                />
                <button
                  type="button"
                  onClick={handleAddDraftBankAccount}
                  className="px-3 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Bank</span>
                </button>
              </div>
            </div>

            {/* Official Mobile Money */}
            <div className="space-y-2 pt-2 border-t border-[#E4E4E7]">
              <div className="font-mono text-[10px] font-bold uppercase text-zinc-500 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-blue-600" />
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
                  className="px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-[#09090B] font-bold"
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
                  className="px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono font-bold text-[#09090B]"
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
                  className="px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[#09090B]"
                />
              </div>
            </div>

            {/* Official USDT/USDC Crypto Wallets */}
            <div className="space-y-2 pt-2 border-t border-[#E4E4E7]">
              <div className="font-mono text-[10px] font-bold uppercase text-zinc-500 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Official Central Crypto Wallets (USDT / USDC)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">TRC20 Central Address</label>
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
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[11px] text-[#09090B]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">ERC20 Central Address</label>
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
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-[11px] text-[#09090B]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setConfigAccountsModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-bold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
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
