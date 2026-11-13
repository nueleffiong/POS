import React, { useState, useMemo } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  StandaloneMbitePricingPlan,
  StandaloneMbiteModerationItem,
  StandaloneMbiteBroadcast,
  StandaloneMbitePlanTier,
  StandaloneMbiteStoreStatus,
  canAccessMbiteSuperAdmin,
  computeMbiteSuperAdminKpis,
  filterMbiteAdminStores,
  applyMbiteStorePlanChange,
  toggleMbiteStoreSuspension,
  deleteMbiteStoreById,
  unpublishFlaggedModerationItem,
} from '../../utils/standaloneMbiteLogic';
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
} from 'lucide-react';

export type MbiteAdminTab = 'stores' | 'billing' | 'moderation' | 'broadcast';

interface MbiteSuperAdminControlTowerProps {
  currentPath: string;
  userRole: string | null;
  onSetUserRole: (role: 'paysyncos_internal_admin' | 'owner') => void;
  vendors: StandaloneMbiteVendor[];
  setVendors: React.Dispatch<React.SetStateAction<StandaloneMbiteVendor[]>>;
  products: StandaloneMbiteProduct[];
  setProducts: React.Dispatch<React.SetStateAction<StandaloneMbiteProduct[]>>;
  pricingPlans: StandaloneMbitePricingPlan[];
  onPublishPricingPlans: (plans: StandaloneMbitePricingPlan[]) => void;
  moderationQueue: StandaloneMbiteModerationItem[];
  setModerationQueue: React.Dispatch<React.SetStateAction<StandaloneMbiteModerationItem[]>>;
  broadcasts: StandaloneMbiteBroadcast[];
  setBroadcasts: React.Dispatch<React.SetStateAction<StandaloneMbiteBroadcast[]>>;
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
  pricingPlans,
  onPublishPricingPlans,
  moderationQueue,
  setModerationQueue,
  broadcasts,
  setBroadcasts,
  onImpersonateVendor,
  onNavigate,
}) => {
  // Resolve active tab from URL path (/app/admin/mbite/* or /admin/mbite/*)
  const activeTab: MbiteAdminTab = useMemo(() => {
    const clean = currentPath.toLowerCase();
    if (clean.endsWith('/billing')) return 'billing';
    if (clean.endsWith('/moderation')) return 'moderation';
    if (clean.endsWith('/broadcast')) return 'broadcast';
    return 'stores';
  }, [currentPath]);

  const handleSelectTab = (tab: MbiteAdminTab) => {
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
      '✓ Published Mbite Pricing Updates! Live prices synced to /mbite public pricing page and merchant upgrade screens.'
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
      <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-lg w-full bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-5 shadow-xs">
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px] font-bold uppercase">
            403 Forbidden • Restricted Internal Control Tower
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Mbite Super Admin Authorization Required
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Access to <span className="font-mono font-bold text-slate-800">/app/admin/mbite/*</span> is strictly restricted to internal platform administrators (<span className="font-mono font-bold text-emerald-700">auth.user.role === &apos;paysyncos_internal_admin&apos;</span>). Standard vendor and merchant sessions cannot view platform-wide stores or pricing controls.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onSetUserRole('paysyncos_internal_admin')}
              className="px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Authenticate as Internal Admin (paysyncos_internal_admin)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition"
            >
              Back to Mbite Landing
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Top Super Admin Bar */}
      <header className="sticky top-0 z-40 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-black shadow-xs shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  Mbite Storefront Super Admin Control Tower
                </h1>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                  role: paysyncos_internal_admin
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Standalone Vendor SaaS Governance • Global Store Directory, Plan Pricing Publisher &amp; Content Moderation
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSetUserRole('owner')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-mono font-bold cursor-pointer transition"
              title="Test non-admin role restriction"
            >
              Simulate Non-Admin Role
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>Public Mbite Landing (/mbite)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Vendor Cockpit</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6 pb-24">
        {adminToast && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center justify-between shadow-2xs">
            <span>{adminToast}</span>
            <button
              type="button"
              onClick={() => setAdminToast(null)}
              className="font-mono text-emerald-800 hover:text-emerald-950 cursor-pointer px-2"
            >
              ✕
            </button>
          </div>
        )}

        {/* 1. HIGH-LEVEL KPI METRIC CARDS (JetBrains Mono) */}
        <section
          aria-label="Mbite Super Admin High-Level KPIs"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Total Active Mbite Stores
              </span>
              <Store className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 tabular-nums">
              {kpis.totalActiveStores}
              <span className="text-xs font-normal text-slate-400 ml-1.5">
                / {kpis.totalStoresCount} total
              </span>
            </div>
            <div className="text-[11px] text-emerald-700 font-semibold">
              ✓ Live on mbite.store/[slug]
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Monthly Recurring Revenue (MRR)
              </span>
              <TrendingUp className="w-4 h-4 text-blue-600" />
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 tabular-nums">
              {formatCurrency(kpis.monthlyRecurringRevenueNgn, 'NGN')}
            </div>
            <div className="font-mono text-[11px] text-slate-500">
              USD Equivalent: ${kpis.monthlyRecurringRevenueUsd.toFixed(2)} / mo
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Total Products Hosted
              </span>
              <Package className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="font-mono text-2xl font-black text-slate-900 tabular-nums">
              {kpis.totalProductsHosted.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-500">
              800px compressed catalog items
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">
                Pending Custom Domain Requests
              </span>
              <Globe className="w-4 h-4 text-amber-600" />
            </div>
            <div className="font-mono text-2xl font-black text-amber-600 tabular-nums">
              {kpis.pendingCustomDomainRequests}
            </div>
            <div className="text-[11px] text-slate-500">
              Awaiting DNS CNAME verification
            </div>
          </div>
        </section>

        {/* 2. TABBED SUPER ADMIN NAVIGATION */}
        <nav
          aria-label="Mbite Super Admin Navigation Tabs"
          className="bg-white rounded-xl border border-[#E2E8F0] p-2 flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            onClick={() => handleSelectTab('stores')}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === 'stores'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>All Stores Directory</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
              {vendors.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('billing')}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === 'billing'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Subscription &amp; Pricing Plans</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('moderation')}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === 'moderation'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Content Moderation Queue</span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-500 font-bold">
              {moderationQueue.filter((m) => m.status === 'flagged').length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('broadcast')}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
              activeTab === 'broadcast'
                ? 'bg-[#0F172A] text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>Merchant Broadcasts</span>
          </button>
        </nav>

        {/* ==========================================================================
            TAB 1: ALL STORES DIRECTORY (/app/admin/mbite/stores)
           ========================================================================== */}
        {activeTab === 'stores' && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xs overflow-visible">
            {/* Search & Filter Bar */}
            <div className="p-5 border-b border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h2 className="text-base font-extrabold text-slate-900">
                  Mbite Standalone Stores Directory
                </h2>
                <p className="text-xs text-slate-500">
                  Search stores by name, slug, or owner email; impersonate merchant views, switch plan tiers, or suspend violating storefronts.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-[260px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    aria-label="Search stores by name, slug, or owner email"
                    placeholder="Search store name, slug, or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs text-slate-900"
                  />
                </div>

                <div className="flex items-center gap-1.5 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]">
                  {(['All', 'Active', 'Suspended', 'Trial'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition ${
                        statusFilter === status
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600 hover:text-slate-900'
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
                  <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                    <th className="py-3 px-4">Store Name</th>
                    <th className="py-3 px-4">Slug URL</th>
                    <th className="py-3 px-4">Owner Phone / Email</th>
                    <th className="py-3 px-4 text-right">Products Count</th>
                    <th className="py-3 px-4 text-center">Plan Tier</th>
                    <th className="py-3 px-4 text-center">Status Badge</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredVendors.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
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
                        <tr key={vendor.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-extrabold text-slate-900">{vendor.storeName}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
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
                            <div className="font-mono text-xs font-semibold text-slate-800">
                              {vendor.whatsappPhone}
                            </div>
                            <div className="text-[11px] text-slate-500">{vendor.email}</div>
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                            {prodCount}
                          </td>

                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase border ${
                                tier === 'Pro'
                                  ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                  : tier === 'Starter'
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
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
                                className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <span>Actions</span>
                                <MoreVertical className="w-3.5 h-3.5 text-slate-500" />
                              </button>
                            </div>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                aria-label={`Super Admin Actions for ${vendor.storeName}`}
                                className="absolute right-4 mt-1.5 w-60 rounded-xl bg-white border border-[#E2E8F0] shadow-xl z-50 text-left py-1.5 divide-y divide-[#E2E8F0]"
                              >
                                <div className="py-1">
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenDropdownVendorId(null);
                                      onImpersonateVendor(vendor.storeSlug);
                                    }}
                                    className="w-full px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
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
                                      className="w-full px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-indigo-600" />
                                        <span>Change Plan Tier</span>
                                      </span>
                                      <span className="font-mono text-[10px] text-slate-400">
                                        {tier} ▾
                                      </span>
                                    </button>

                                    {isTierSubmenuOpen && (
                                      <div className="px-3 py-2 bg-[#F8FAFC] border-y border-[#E2E8F0] flex items-center gap-1.5">
                                        {(['Free', 'Starter', 'Pro'] as const).map((tOption) => (
                                          <button
                                            key={tOption}
                                            type="button"
                                            onClick={() =>
                                              handleSwitchStorePlanTier(vendor, tOption)
                                            }
                                            className={`flex-1 py-1 px-2 rounded text-[11px] font-mono font-bold cursor-pointer border ${
                                              tier === tOption
                                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                                : 'bg-white text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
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
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  LIVE SAAS PRICING ENGINE
                </span>
                <h2 className="text-base font-extrabold text-slate-900 mt-1">
                  Mbite Plan Editor &amp; Instant Pricing Publisher
                </h2>
                <p className="text-xs text-slate-500">
                  Update plan names, monthly/annual prices in NGN &amp; USD, maximum product limits, and feature entitlements. Publishing pushes live to <span className="font-mono">/mbite</span> and vendor upgrade screens.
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
                  className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 flex flex-col justify-between shadow-2xs"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                      <span className="px-2.5 py-1 rounded bg-[#0F172A] text-white font-mono text-xs font-bold uppercase">
                        {plan.id} Tier
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        Updated: {plan.updatedAt}
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Plan Display Name
                      </label>
                      <input
                        type="text"
                        aria-label={`${plan.id} Plan Display Name`}
                        value={plan.name}
                        onChange={(e) =>
                          handleUpdateDraftPlanField(plan.id, 'name', e.target.value)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs font-extrabold text-slate-900"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Monthly Price (NGN ₦)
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          Annual Price (NGN ₦)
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                          className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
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
                        className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-slate-900"
                      />
                    </div>

                    {/* Feature Flags */}
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                      <div className="text-[11px] font-extrabold uppercase text-slate-500 font-mono">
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
                          className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs cursor-pointer"
                        >
                          <span className="font-semibold text-slate-800">{label}</span>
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
          <section className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Mbite Content Moderation &amp; Anti-Scam Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Review stores or products flagged by automated filters or buyer reports and instantly unpublish violating listings.
                </p>
              </div>

              <div className="flex items-center gap-1.5 bg-[#F8FAFC] p-1 rounded-lg border border-[#E2E8F0]">
                {(['all', 'flagged', 'unpublished', 'cleared'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setModFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold uppercase cursor-pointer transition ${
                      modFilter === st
                        ? 'bg-[#0F172A] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {filteredModerationItems.map((item) => (
                <div
                  key={item.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70"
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
                      <span className="font-mono text-[11px] text-slate-400">
                        • {item.reportedAt}
                      </span>
                    </div>

                    <h3 className="text-sm font-extrabold text-slate-900">
                      {item.itemTitle}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({item.storeName})
                      </span>
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed">{item.reason}</p>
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
                        className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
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
              className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
            >
              <div className="border-b border-[#E2E8F0] pb-3">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Dispatch Merchant Broadcast
                </h2>
                <p className="text-xs text-slate-500">
                  Send platform announcements to Mbite vendors via WhatsApp, Email, and Vendor Cockpit banners.
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Broadcast Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Holiday Traffic Surge Readiness"
                  value={bcastTitle}
                  onChange={(e) => setBcastTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Target Vendor Plan Segment
                </label>
                <select
                  value={bcastAudience}
                  onChange={(e) => setBcastAudience(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-bold text-slate-900"
                >
                  <option value="All">All Mbite Stores ({vendors.length})</option>
                  <option value="Pro">Pro Tier Vendors Only</option>
                  <option value="Starter">Starter Tier Vendors Only</option>
                  <option value="Free">Free Tier Vendors Only</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Delivery Channels</label>
                <div className="flex flex-wrap gap-2">
                  {(['WhatsApp', 'Email', 'Dashboard Banner'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleBroadcastChannel(ch)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                        bcastChannels.includes(ch)
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                      }`}
                    >
                      {bcastChannels.includes(ch) ? '✓ ' : ''}
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Announcement Message *</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Write your announcement to Mbite merchants..."
                  value={bcastMessage}
                  onChange={(e) => setBcastMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Send className="w-4 h-4 text-emerald-400" />
                <span>Send Merchant Broadcast</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Recent Platform Broadcast Log ({broadcasts.length})
                </h2>
                <span className="font-mono text-xs text-slate-500">Live Delivery Feed</span>
              </div>

              <div className="divide-y divide-[#E2E8F0]">
                {broadcasts.map((b) => (
                  <div key={b.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-sm text-slate-900">{b.title}</span>
                      <span className="font-mono text-[11px] text-slate-500">{b.sentAt}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{b.message}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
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
      </main>

      {/* SECURE DELETE STORE CONFIRMATION MODAL */}
      {storePendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-store-modal-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="delete-store-modal-title" className="text-sm font-extrabold text-slate-900">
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
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-900">{storePendingDelete.storeName}</strong> (
              <span className="font-mono text-slate-800">
                mbite.store/{storePendingDelete.storeSlug}
              </span>
              )? This will immediately remove the storefront and unpublish all hosted catalog items.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setStorePendingDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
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
    </div>
  );
};
