import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { TenantMerchant, BankRailHealth } from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';
import { speakAlert } from '../utils/speech';
import {
  AGENT_TIER_METADATA,
  DEMO_STATUS_LABELS,
  PAYOUT_STATUS_LABELS,
  REVENUE_TYPE_LABELS,
  SalesAgentTier,
} from '../utils/salesAgentLogic';
import {
  mapMerchantSubscriptionRow,
  computeSuperAdminPlatformOverview,
} from '../utils/superAdminCommandLogic';
import {
  ShieldAlert,
  Server,
  Zap,
  Building,
  Users,
  TrendingUp,
  Activity,
  CheckCircle2,
  Plus,
  Sliders,
  X,
  ExternalLink,
  Cpu,
  Lock,
  Landmark,
  Store,
  Phone,
  Clock,
  Camera,
  UserPlus,
  Search,
  Tag,
  Edit,
  Trash2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  DynamicPlanId,
  PublishedSubscriptionPlan,
  SuperAdminTierChangeInput,
  DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS,
  updateDraftSubscriptionPlan,
} from '../utils/pricingPublisherAndTierAdminLogic';

export type SuperAdminCommandTab =
  | 'overview'
  | 'merchants'
  | 'agents_leads'
  | 'commissions_payouts'
  | 'pricing_publisher';

interface SuperAdminModuleProps {
  initialTab?: SuperAdminCommandTab;
}

export const SuperAdminModule: React.FC<SuperAdminModuleProps> = ({
  initialTab = 'overview',
}) => {
  const {
    tenants,
    currentTenant,
    setCurrentTenant,
    addTenant,
    superAdminChangeMerchantTier,
    superAdminUpdateMerchantDetails,
    superAdminDeleteMerchant,
    publishedPlans,
    publishSubscriptionPlans,
    updateDraftPlanInMemory,
    bankRails,
    overrideBankRail,
    webhookLogs,
    simulateIncomingWebhook,
    setActiveModule,
    navigateTo,
    salesAgents,
    agentLeadLogs,
    agentCommissions,
    approveBatchAgentPayouts,
    registerNewSalesAgent,
    setActiveAgentId,
    branches,
    currentUser,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const [activeTab, setActiveTab] = useState<SuperAdminCommandTab>(initialTab);

  // Tab 2: Merchants & Subscriptions search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('All');

  // Tab 3: Sales Agents & Field Leads search & filter
  const [agentSearch, setAgentSearch] = useState('');
  const [leadStatusFilter, setLeadStatusFilter] = useState('All');
  const [showEnrollAgentModal, setShowEnrollAgentModal] = useState(false);
  const [newAgentForm, setNewAgentForm] = useState({
    fullName: '',
    phoneNumber: '',
    email: '',
    referralCode: '',
    tier: 'scout' as SalesAgentTier,
    bankName: 'Moniepoint MFB',
    accountNumber: '',
    accountName: '',
  });

  // Tab 4: Agent Commissions & Payout Admin state
  const [selectedCommissionIds, setSelectedCommissionIds] = useState<string[]>([]);
  const [payoutAgentFilter, setPayoutAgentFilter] = useState<string>('all');
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [batchSuccessCount, setBatchSuccessCount] = useState<number | null>(null);

  // Provision Store Modal
  const [provisionModalOpen, setProvisionModalOpen] = useState(false);
  const [upgradeModalTenant, setUpgradeModalTenant] = useState<TenantMerchant | null>(null);
  const [tierChangePackage, setTierChangePackage] = useState<
    'FreeTrial' | 'Starter' | 'Growth' | 'Enterprise'
  >('Growth');
  const [tierChangeExtendDays, setTierChangeExtendDays] = useState<number>(30);
  const [tierChangeStatus, setTierChangeStatus] = useState<TenantMerchant['status']>('Active');

  // Edit Merchant Details Modal
  const [editingMerchant, setEditingMerchant] = useState<TenantMerchant | null>(null);
  const [editMerchantForm, setEditMerchantForm] = useState({
    businessName: '',
    ownerName: '',
    ownerPhone: '',
    location: '',
    status: 'Active' as TenantMerchant['status'],
    branchesCount: 1,
    terminalsCount: 2,
  });

  // Delete / Suspend Merchant Confirmation Modal
  const [deletingMerchant, setDeletingMerchant] = useState<TenantMerchant | null>(null);

  // Dynamic Pricing Manager State (Draft plans before publishing to live)
  const [draftPlans, setDraftPlans] = useState<PublishedSubscriptionPlan[]>(publishedPlans);
  const [isPublishingPricing, setIsPublishingPricing] = useState(false);
  const [publishSuccessBanner, setPublishSuccessBanner] = useState<string | null>(null);

  // Sync draftPlans whenever publishedPlans changes externally
  React.useEffect(() => {
    setDraftPlans(publishedPlans);
  }, [publishedPlans]);

  const [newStoreForm, setNewStoreForm] = useState({
    businessName: '',
    ownerName: '',
    ownerPhone: '',
    location: '',
    state: 'Lagos',
    subscriptionTier: 'Growth' as TenantMerchant['subscriptionTier'],
    terminalsCount: 2,
  });

  const overviewMetrics = computeSuperAdminPlatformOverview({
    tenants,
    extraBranchCount: Math.max(0, branches.length - 3),
    agents: salesAgents,
    leads: agentLeadLogs,
    commissions: agentCommissions,
  });

  const merchantRows = tenants
    .map((t, idx) => ({
      raw: t,
      row: mapMerchantSubscriptionRow(t, idx),
    }))
    .filter(({ row }) => {
      const matchesSearch =
        row.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.ownerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        row.location.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTier =
        tierFilter === 'All' ||
        row.tierDisplayName.toLowerCase() === tierFilter.toLowerCase() ||
        row.tierKey === tierFilter;
      return matchesSearch && matchesTier;
    });

  const filteredAgents = salesAgents.filter(
    (ag) =>
      ag.fullName.toLowerCase().includes(agentSearch.toLowerCase()) ||
      ag.referralCode.toLowerCase().includes(agentSearch.toLowerCase()) ||
      ag.phoneNumber.includes(agentSearch)
  );

  const filteredLeads = agentLeadLogs.filter((lead) => {
    const matchesStatus =
      leadStatusFilter === 'All' || lead.demoStatus === leadStatusFilter;
    const matchesSearch =
      !agentSearch.trim() ||
      lead.storeName.toLowerCase().includes(agentSearch.toLowerCase()) ||
      lead.contactPerson.toLowerCase().includes(agentSearch.toLowerCase()) ||
      lead.phoneNumber.includes(agentSearch);
    return matchesStatus && matchesSearch;
  });

  const filteredCommissions =
    payoutAgentFilter === 'all'
      ? agentCommissions
      : agentCommissions.filter((c) => c.agentId === payoutAgentFilter);

  const payableCommissions = filteredCommissions.filter(
    (c) => c.payoutStatus !== 'paid_out'
  );

  const toggleSelectCommission = (id: string) => {
    setSelectedCommissionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPayable = () => {
    if (selectedCommissionIds.length === payableCommissions.length) {
      setSelectedCommissionIds([]);
    } else {
      setSelectedCommissionIds(payableCommissions.map((c) => c.id));
    }
  };

  const handleBatchApproveAndPay = async () => {
    const targetIds =
      selectedCommissionIds.length > 0
        ? selectedCommissionIds
        : payableCommissions.map((c) => c.id);
    if (targetIds.length === 0) return;

    setIsProcessingBatch(true);
    try {
      const count = await approveBatchAgentPayouts(targetIds);
      setBatchSuccessCount(count);
      setSelectedCommissionIds([]);
      setTimeout(() => setBatchSuccessCount(null), 4000);
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const handleSaveNewTenant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreForm.businessName) return;

    addTenant({
      businessName: newStoreForm.businessName,
      ownerName: newStoreForm.ownerName,
      ownerPhone: newStoreForm.ownerPhone,
      location: newStoreForm.location || `${newStoreForm.state}, Nigeria`,
      state: newStoreForm.state,
      subscriptionTier: newStoreForm.subscriptionTier,
      terminalsCount: newStoreForm.terminalsCount,
    });

    setProvisionModalOpen(false);
    speakAlert(`New tenant ${newStoreForm.businessName} provisioned on MbiteOS.`);
  };

  const handleEnrollNewAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentForm.fullName.trim() || !newAgentForm.referralCode.trim()) return;
    await registerNewSalesAgent({
      fullName: newAgentForm.fullName.trim(),
      phoneNumber: newAgentForm.phoneNumber.trim() || '08030009999',
      email: newAgentForm.email.trim() || 'partner@mbiteos.com',
      referralCode: newAgentForm.referralCode.trim().toUpperCase(),
      tier: newAgentForm.tier,
      bankName: newAgentForm.bankName,
      accountNumber: newAgentForm.accountNumber.trim() || '8140928371',
      accountName: newAgentForm.accountName.trim().toUpperCase() || newAgentForm.fullName.trim().toUpperCase(),
    });
    setShowEnrollAgentModal(false);
    setNewAgentForm({
      fullName: '',
      phoneNumber: '',
      email: '',
      referralCode: '',
      tier: 'scout',
      bankName: 'Moniepoint MFB',
      accountNumber: '',
      accountName: '',
    });
  };

  const handleImpersonate = (tenant: TenantMerchant) => {
    setCurrentTenant(tenant);
    speakAlert(`Impersonating ${tenant.businessName}. Switched to Cashier workspace.`);
    setActiveModule('cashier');
  };

  const handleToggleRailStatus = (rail: BankRailHealth) => {
    const nextStatus =
      rail.status === 'optimal' || rail.status === 'instant' || rail.status === 'fast'
        ? 'delay'
        : rail.status === 'delay' || rail.status === 'degraded'
        ? 'failure'
        : 'instant';
    overrideBankRail(rail.id, {
      status: nextStatus as any,
      uptime: nextStatus === 'instant' ? 99.8 : nextStatus === 'delay' ? 84.5 : 0.0,
      successRate: nextStatus === 'instant' ? 99.8 : nextStatus === 'delay' ? 84.5 : 0.0,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 bg-[#F8FAFC] text-slate-900">
      {/* Super Admin Top Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0F172A] text-white p-6 rounded-2xl border border-slate-800 shadow-lg">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider border border-amber-500/30">
              Consolidated SaaS Super Admin &amp; Agent Command Tower
            </span>
            <span className="text-xs font-mono text-emerald-400">
              Role: {currentUser?.role || 'paysyncos_internal_admin'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
            MbiteOS Platform HQ &amp; Field Partner Settlement Center
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Monitor platform MRR, manage multi-branch merchant subscriptions, audit field sales agent store leads, and execute weekly Naira commission payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowEnrollAgentModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
            <span>+ Enroll Sales Agent</span>
          </button>

          <button
            type="button"
            onClick={() => setProvisionModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Provision Merchant Store</span>
          </button>
        </div>
      </div>

      {/* 4 Consolidated Super Admin Navigation Tabs */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-1.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'overview'
              ? 'bg-[#0F172A] text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-emerald-400" />
          <span>1. Platform Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('merchants')}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'merchants'
              ? 'bg-[#0F172A] text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Building className="w-3.5 h-3.5 text-blue-400" />
          <span>2. Merchants &amp; Subscriptions</span>
          <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-600 font-mono text-[10px]">
            {tenants.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('agents_leads')}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'agents_leads'
              ? 'bg-[#0F172A] text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Users className="w-3.5 h-3.5 text-amber-400" />
          <span>3. Sales Agents &amp; Field Leads</span>
          <span className="px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-700 font-mono text-[10px]">
            {salesAgents.length} Reps • {agentLeadLogs.length} Leads
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('commissions_payouts');
            if (typeof window !== 'undefined') window.history.pushState(null, '', '/app/admin');
          }}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'commissions_payouts'
              ? 'bg-[#0F172A] text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Landmark className="w-3.5 h-3.5 text-emerald-400" />
          <span>4. Agent Commissions &amp; Payout Admin</span>
          <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 font-mono text-[10px]">
            {payableCommissions.length} Payable
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('pricing_publisher');
            if (typeof window !== 'undefined') window.history.pushState(null, '', '/app/admin/pricing-manager');
          }}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
            activeTab === 'pricing_publisher'
              ? 'bg-[#0F172A] text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Tag className="w-3.5 h-3.5 text-purple-400" />
          <span>5. Dynamic Pricing Publisher</span>
          <span className="px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-700 font-mono text-[10px]">
            {draftPlans.length} Plans
          </span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: PLATFORM OVERVIEW                                              */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top 4 Platform Telemetry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-xl border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Platform MRR ({currencySymbol})
              </div>
              <div className="text-2xl font-mono font-black text-slate-900 tabular-nums mt-1.5">
                {formatAmount(overviewMetrics.totalMrrNaira)}
              </div>
              <div className="text-[11px] text-emerald-700 font-semibold mt-1">
                Lite ({formatAmount(6500)}), Pro ({formatAmount(15000)}) &amp; Enterprise ({formatAmount(45000)})
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Active Merchant Organizations
              </div>
              <div className="text-2xl font-mono font-black text-slate-900 tabular-nums mt-1.5">
                {overviewMetrics.activeOrganizationsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                +18 new retail chains onboarded this month
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Active Branch Count
              </div>
              <div className="text-2xl font-mono font-black text-blue-700 tabular-nums mt-1.5">
                {overviewMetrics.totalBranchesCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Isolated branch ledgers &amp; physical POS counters
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-[#E2E8F0]">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                System Health &amp; Pending Agent Payouts
              </div>
              <div className="text-2xl font-mono font-black text-emerald-700 tabular-nums mt-1.5">
                99.98% Uptime
              </div>
              <div className="text-[11px] font-mono text-[#2563EB] mt-1">
                Friday Payout Queue: <strong>{formatAmount(overviewMetrics.payableCommissionsNaira)}</strong>
              </div>
            </div>
          </div>

          {/* System Health Telemetry & Quick Command Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Interbank Switch & System Health Telemetry */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    System Health Telemetry &amp; Banking Rail Uptime
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live health across Moniepoint, OPay, GTCO Squad, and offline PWA sync clusters.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => simulateIncomingWebhook()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Run Telemetry Ping
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0] text-xs">
                {bankRails.map((rail) => (
                  <div
                    key={rail.id}
                    className="p-3.5 flex items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{rail.bankName || rail.rail}</div>
                      <div className="text-[11px] text-slate-500">{rail.note}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-slate-800">
                        {rail.uptime.toFixed(1)}% uptime
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleRailStatus(rail)}
                        className={`px-2.5 py-1 rounded font-mono text-[10px] font-bold uppercase border cursor-pointer ${
                          rail.status === 'instant' || rail.status === 'optimal' || rail.status === 'fast'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : rail.status === 'delay' || rail.status === 'degraded'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {rail.status}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Navigation to Consolidated Tabs */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
              <h2 className="text-sm font-bold text-slate-900">
                Super Admin Command Shortcuts
              </h2>
              <div className="space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('merchants')}
                  className="w-full p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-slate-900">Merchants &amp; Subscriptions</div>
                    <div className="text-[11px] text-slate-500">
                      Inspect Lite, Pro &amp; Enterprise stores ({tenants.length} active)
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('agents_leads')}
                  className="w-full p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-slate-900">Sales Agents &amp; Field Leads</div>
                    <div className="text-[11px] text-slate-500">
                      {salesAgents.length} field reps • {agentLeadLogs.length} store visits logged
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('commissions_payouts')}
                  className="w-full p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-left flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-bold text-emerald-950">
                      Agent Commissions &amp; Payout Admin
                    </div>
                    <div className="text-[11px] text-emerald-800 font-mono">
                      {payableCommissions.length} pending ({formatAmount(overviewMetrics.payableCommissionsNaira)})
                    </div>
                  </div>
                  <Landmark className="w-4 h-4 text-emerald-700" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MERCHANTS & SUBSCRIPTIONS                                      */}
      {/* ===================================================================== */}
      {activeTab === 'merchants' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="p-4 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search store name, owner, or city..."
                  className="pl-8 pr-3 py-1.5 bg-white border border-[#E2E8F0] rounded-lg text-xs min-w-[240px]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-semibold">Tier:</span>
                <select
                  aria-label="Filter Merchants by Subscription Tier"
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-[#E2E8F0] rounded-lg text-xs font-bold"
                >
                  <option value="All">All Tiers</option>
                  <option value="Lite">Lite Plan ({formatAmount(6500)}/mo)</option>
                  <option value="Pro">Pro Plan ({formatAmount(15000)}/mo)</option>
                  <option value="Enterprise">Enterprise Plan ({formatAmount(45000)}/mo)</option>
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Showing <strong className="text-slate-900">{merchantRows.length}</strong> merchant organizations
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase font-semibold text-[10px] tracking-wider border-b border-[#E2E8F0]">
                  <th className="py-3 px-4">Store / Organization</th>
                  <th className="py-3 px-4">Owner Contact</th>
                  <th className="py-3 px-4 text-center">Subscription Tier</th>
                  <th className="py-3 px-4 text-center">Branch Count</th>
                  <th className="py-3 px-4 text-center">Renewal Date</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Monthly GMV ({currencySymbol})</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {merchantRows.map(({ raw, row }) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <span>{row.businessName}</span>
                        {currentTenant.id === row.id && (
                          <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-mono font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">{row.location}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800">{row.ownerName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{row.ownerPhone}</div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-mono text-[11px] font-bold border ${
                          row.tierDisplayName === 'Enterprise'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : row.tierDisplayName === 'Pro'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-slate-100 text-slate-800 border-slate-300'
                        }`}
                      >
                        {row.tierDisplayName} ({formatAmount(row.monthlyPriceNaira)}/mo)
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-900">
                      {row.branchesCount} {row.branchesCount === 1 ? 'Branch' : 'Branches'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono text-slate-700">
                      {row.renewalDate}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                          row.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : row.status === 'Trial'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {formatAmount(row.monthlyGmv)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleImpersonate(raw)}
                          className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[10px] font-bold transition cursor-pointer"
                        >
                          Inspect Store
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeModalTenant(raw);
                            setTierChangePackage(
                              raw.isFreeTrialPlan
                                ? 'FreeTrial'
                                : (raw.subscriptionTier as any)
                            );
                            setTierChangeStatus(raw.status);
                            setTierChangeExtendDays(30);
                          }}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded text-[10px] font-bold border border-blue-200 cursor-pointer"
                        >
                          Change Tier
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMerchant(raw);
                            setEditMerchantForm({
                              businessName: raw.businessName,
                              ownerName: raw.ownerName,
                              ownerPhone: raw.ownerPhone,
                              location: raw.location,
                              status: raw.status,
                              branchesCount: raw.branchesCount || 1,
                              terminalsCount: raw.terminalsCount || 2,
                            });
                          }}
                          className="px-2 py-1 bg-white hover:bg-slate-50 text-slate-700 rounded text-[10px] font-semibold border border-[#E2E8F0] cursor-pointer"
                          title="Edit Business Name, Phone, and Details"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMerchant(raw)}
                          className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded text-[10px] font-bold border border-rose-200 cursor-pointer"
                          title="Suspend or Delete Merchant Organization"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: SALES AGENTS & FIELD LEADS                                     */}
      {/* ===================================================================== */}
      {activeTab === 'agents_leads' && (
        <div className="space-y-6">
          {/* Search & Filter Bar */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={agentSearch}
                  onChange={(e) => setAgentSearch(e.target.value)}
                  placeholder="Filter by agent name, referral code, or store lead..."
                  className="pl-8 pr-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs min-w-[260px]"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-semibold">Lead Demo Status:</span>
                <select
                  aria-label="Filter Field Leads by Demo Status"
                  value={leadStatusFilter}
                  onChange={(e) => setLeadStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs font-bold"
                >
                  <option value="All">All Field Leads ({agentLeadLogs.length})</option>
                  <option value="visited">Visited Store</option>
                  <option value="demo_completed">Demo Completed</option>
                  <option value="csv_collected">CSV Catalog Collected</option>
                  <option value="converted_paid">Converted (Paid SaaS)</option>
                  <option value="rejected">Not Interested</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowEnrollAgentModal(true)}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              <span>+ Register New Sales Agent</span>
            </button>
          </div>

          {/* Section 3A: All Field Sales Agents Directory */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Registered Field Sales Agents &amp; Referral Partners ({filteredAgents.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Scouts, Closers, and Channel Partners with unique referral attribution codes.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Field Rep Name &amp; Contact</th>
                    <th className="py-3 px-4">Unique Referral Code</th>
                    <th className="py-3 px-4">Partner Tier</th>
                    <th className="py-3 px-4 text-right">Converted Stores</th>
                    <th className="py-3 px-4 text-right">Field Leads Logged</th>
                    <th className="py-3 px-4">Settlement Bank Account</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredAgents.map((ag) => {
                    const agLeads = agentLeadLogs.filter((l) => l.agentId === ag.id);
                    const agCommissions = agentCommissions.filter((c) => c.agentId === ag.id);
                    const convertedStores = new Set([
                      ...agLeads
                        .filter((l) => l.demoStatus === 'converted_paid')
                        .map((l) => l.storeName),
                      ...agCommissions.map((c) => c.storeName || c.orgId || 'Merchant Store'),
                    ]).size;
                    const tierMeta = AGENT_TIER_METADATA[ag.tier];

                    return (
                      <tr key={ag.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{ag.fullName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {ag.phoneNumber} • {ag.email}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-1 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                            {ag.referralCode}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono text-[11px] font-bold">
                            {tierMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                          {convertedStores} Stores
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-700">
                          {agLeads.length} Visits
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800">{ag.bankName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {ag.accountNumber} • {ag.accountName}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPayoutAgentFilter(ag.id);
                                setActiveTab('commissions_payouts');
                              }}
                              className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 font-bold text-[11px] cursor-pointer"
                            >
                              View Payouts
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveAgentId(ag.id);
                                navigateTo('/app/agent/dashboard', 'agent_portal');
                              }}
                              className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[11px] cursor-pointer"
                            >
                              Open Rep View
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3B: Live Field Lead Logs Submitted by Agents */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Live Field Store Lead Logs ({filteredLeads.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time store scouting reports, manager contacts, demo statuses, and storefront photos logged by field reps.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4">Store Name &amp; Vertical</th>
                    <th className="py-3 px-4">Manager Contact &amp; Phone</th>
                    <th className="py-3 px-4">Scouting Field Rep</th>
                    <th className="py-3 px-4">Demo Status</th>
                    <th className="py-3 px-4">Field Notes</th>
                    <th className="py-3 px-4 text-center">Storefront Photo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredLeads.map((lead) => {
                    const rep = salesAgents.find((a) => a.id === lead.agentId);
                    const statusMeta = DEMO_STATUS_LABELS[lead.demoStatus];
                    return (
                      <tr key={lead.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{lead.storeName}</div>
                          <div className="text-[11px] text-slate-500">
                            {lead.businessType.replace(/_/g, ' ').toUpperCase()} • {lead.address}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800">{lead.contactPerson}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {lead.phoneNumber}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">
                            {rep?.fullName || 'Field Agent'}
                          </div>
                          <div className="text-[10px] font-mono text-blue-700">
                            {rep?.referralCode || 'AGENT-LEKKI-04'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded font-mono text-[10px] font-bold border ${statusMeta.tone}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs text-slate-600">
                          {lead.notes || 'Store demo completed on site.'}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {lead.storePhotoUrl ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px] font-bold">
                              <Camera className="w-3 h-3" /> Verified Photo
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-400">
                              GPS Logged
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: AGENT COMMISSIONS & PAYOUT ADMIN                               */}
      {/* ===================================================================== */}
      {activeTab === 'commissions_payouts' && (
        <div className="space-y-5">
          {batchSuccessCount !== null && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center justify-between text-xs font-bold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Batch Settlement Completed: {batchSuccessCount} agent commission record(s) marked as PAID OUT with bank payout timestamps.
                </span>
              </div>
              <span className="font-mono text-[11px] text-emerald-700">Status: PAID OUT</span>
            </div>
          )}

          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Centralized Agent Commission Ledger &amp; Weekly Batch Payouts
                </h2>
                <p className="text-xs text-slate-500">
                  Review agent bank details, verify 7-day active shift retention holds, and approve weekly partner settlements.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Filter Commissions by Sales Agent"
                  value={payoutAgentFilter}
                  onChange={(e) => setPayoutAgentFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold text-slate-800"
                >
                  <option value="all">All Sales Agents ({agentCommissions.length})</option>
                  {salesAgents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.fullName} ({ag.referralCode})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={toggleSelectAllPayable}
                  className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  {selectedCommissionIds.length === payableCommissions.length &&
                  payableCommissions.length > 0
                    ? 'Deselect All'
                    : `Select All Payable (${payableCommissions.length})`}
                </button>

                <button
                  type="button"
                  disabled={isProcessingBatch || payableCommissions.length === 0}
                  onClick={handleBatchApproveAndPay}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isProcessingBatch
                      ? 'Settling Payouts...'
                      : `Approve & Mark Selected Payouts as Paid (${
                          selectedCommissionIds.length > 0
                            ? selectedCommissionIds.length
                            : payableCommissions.length
                        })`}
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-3 px-4 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all payable commissions"
                        checked={
                          payableCommissions.length > 0 &&
                          selectedCommissionIds.length === payableCommissions.length
                        }
                        onChange={toggleSelectAllPayable}
                        className="rounded border-slate-300"
                      />
                    </th>
                    <th className="py-3 px-4">Sales Agent &amp; Referral Code</th>
                    <th className="py-3 px-4">Converted Store &amp; Plan</th>
                    <th className="py-3 px-4">Revenue Type</th>
                    <th className="py-3 px-4 text-right">Gross Paid ({currencySymbol})</th>
                    <th className="py-3 px-4 text-right">Commission Earned ({currencySymbol})</th>
                    <th className="py-3 px-4">Agent Bank Details</th>
                    <th className="py-3 px-4">Payout Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredCommissions.map((comm) => {
                    const agent = salesAgents.find((a) => a.id === comm.agentId);
                    const statusBadge = PAYOUT_STATUS_LABELS[comm.payoutStatus];
                    const isPayable = comm.payoutStatus !== 'paid_out';
                    const isSelected = selectedCommissionIds.includes(comm.id);

                    return (
                      <tr
                        key={comm.id}
                        className={`hover:bg-slate-50/80 ${
                          isSelected ? 'bg-emerald-50/40' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <input
                            type="checkbox"
                            aria-label={`Select commission for ${comm.storeName || 'store'}`}
                            disabled={!isPayable}
                            checked={isSelected}
                            onChange={() => toggleSelectCommission(comm.id)}
                            className="rounded border-slate-300 disabled:opacity-40"
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">
                            {agent?.fullName || 'Field Agent'}
                          </div>
                          <div className="text-[11px] font-mono text-blue-600 font-bold">
                            {agent?.referralCode || 'AGENT-LEKKI-04'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{comm.storeName || 'Converted Merchant'}</div>
                          <div className="text-[11px] text-slate-500">
                            {comm.subscriptionTier}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-[11px] font-semibold text-slate-700">
                            {REVENUE_TYPE_LABELS[comm.revenueType]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                          {formatAmount(comm.grossAmount)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 tabular-nums">
                          {formatAmount(comm.commissionEarned)}
                          <span className="block text-[10px] font-normal text-slate-400">
                            ({comm.commissionPercentage}% rate)
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {agent ? (
                            <div className="text-[11px]">
                              <div className="font-bold text-slate-800">{agent.bankName}</div>
                              <div className="font-mono text-slate-600">
                                {agent.accountNumber} • {agent.accountName}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded font-mono text-[10px] font-bold border ${statusBadge.badgeClass}`}
                          >
                            {statusBadge.label}
                          </span>
                          {comm.paidAt && (
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                              Paid {new Date(comm.paidAt).toLocaleDateString()}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {isPayable ? (
                            <button
                              type="button"
                              onClick={() => approveBatchAgentPayouts([comm.id])}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          ) : (
                            <span className="text-[11px] font-mono text-emerald-700 font-bold">
                              ✓ Settled
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: DYNAMIC TIER PLAN PUBLISHING TOOL (/app/admin/pricing-manager) */}
      {/* ===================================================================== */}
      {activeTab === 'pricing_publisher' && (
        <div className="space-y-6">
          {publishSuccessBanner && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center justify-between text-xs font-bold shadow-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{publishSuccessBanner}</span>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 uppercase">
                Status: Live Synchronized
              </span>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[10px] font-mono font-bold uppercase tracking-wider border border-purple-500/30">
                    Live Supabase / Database Publisher
                  </span>
                  <span className="text-[11px] font-mono text-emerald-400">
                    Auto-Sync Active (Landing + Billing)
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white mt-1">
                  Dynamic Tier Plan Publishing Tool
                </h2>
                <p className="text-xs text-slate-300 max-w-2xl mt-0.5">
                  Update public plan prices, cashier/branch limits, and feature flags without touching source code. Clicking <strong>Publish Tier Updates</strong> immediately synchronizes the public landing page and in-app upgrade modals.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDraftPlans(DEFAULT_PUBLISHED_SUBSCRIPTION_PLANS)}
                  className="px-3 py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  disabled={isPublishingPricing}
                  onClick={async () => {
                    setIsPublishingPricing(true);
                    try {
                      await publishSubscriptionPlans(draftPlans);
                      setPublishSuccessBanner(
                        'Published Tier Updates! Public landing page and merchant billing reflect new prices immediately.'
                      );
                      setTimeout(() => setPublishSuccessBanner(null), 5000);
                    } finally {
                      setIsPublishingPricing(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold shadow-md shadow-purple-500/20 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isPublishingPricing ? 'animate-spin' : ''}`} />
                  <span>{isPublishingPricing ? 'Publishing Updates...' : 'Publish Tier Updates to Live'}</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {draftPlans.map((plan) => {
                  const isTrial = plan.id === 'free_trial';
                  return (
                    <div
                      key={plan.id}
                      className={`p-5 rounded-xl border transition-all ${
                        plan.popular
                          ? 'border-purple-300 bg-purple-50/20 shadow-xs'
                          : 'border-[#E2E8F0] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0] mb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded bg-slate-900 text-white">
                            {plan.id.toUpperCase()}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {plan.planName}
                          </span>
                        </div>
                        {plan.popular && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px] font-bold border border-emerald-300">
                            RECOMMENDED
                          </span>
                        )}
                      </div>

                      <div className="space-y-3.5 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Plan Name
                          </label>
                          <input
                            type="text"
                            value={plan.planName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftPlans((prev) =>
                                updateDraftSubscriptionPlan(prev, plan.id, { planName: val })
                              );
                            }}
                            className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-bold"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Monthly Price ({activeCurrencyCode} {currencySymbol})
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={500}
                              value={plan.monthlyPriceNgn}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftPlans((prev) =>
                                  updateDraftSubscriptionPlan(prev, plan.id, {
                                    monthlyPriceNgn: val,
                                    annualPriceNgn: val * 10,
                                  })
                                );
                              }}
                              className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Annual Price ({activeCurrencyCode} {currencySymbol})
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={5000}
                              value={plan.annualPriceNgn}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftPlans((prev) =>
                                  updateDraftSubscriptionPlan(prev, plan.id, {
                                    annualPriceNgn: val,
                                  })
                                );
                              }}
                              className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Plan Description (Public & In-App)
                          </label>
                          <textarea
                            rows={2}
                            value={plan.description}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftPlans((prev) =>
                                updateDraftSubscriptionPlan(prev, plan.id, { description: val })
                              );
                            }}
                            className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Max Branches
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={plan.maxBranchesAllowed}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftPlans((prev) =>
                                  updateDraftSubscriptionPlan(prev, plan.id, {
                                    maxBranchesAllowed: val,
                                  })
                                );
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Max Cashiers
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={plan.maxCashierLogins}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftPlans((prev) =>
                                  updateDraftSubscriptionPlan(prev, plan.id, {
                                    maxCashierLogins: val,
                                  })
                                );
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">
                              Max SKUs
                            </label>
                            <input
                              type="number"
                              min={50}
                              value={plan.maxSkus}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDraftPlans((prev) =>
                                  updateDraftSubscriptionPlan(prev, plan.id, {
                                    maxSkus: val,
                                  })
                                );
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-mono"
                            />
                          </div>
                        </div>

                        {/* Toggleable Feature Flags */}
                        <div className="pt-2 border-t border-[#E2E8F0] space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Toggleable Feature Guardrails
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E2E8F0] cursor-pointer hover:bg-slate-50">
                              <input
                                type="checkbox"
                                checked={plan.featureFlags.has_expiry_guardrails}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDraftPlans((prev) =>
                                    updateDraftSubscriptionPlan(prev, plan.id, {
                                      featureFlags: { has_expiry_guardrails: checked },
                                    })
                                  );
                                }}
                                className="rounded border-slate-300 text-purple-600"
                              />
                              <span className="text-[11px] font-semibold text-slate-800">
                                Expiry Guardrails
                              </span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E2E8F0] cursor-pointer hover:bg-slate-50">
                              <input
                                type="checkbox"
                                checked={plan.featureFlags.has_imei_tracking}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDraftPlans((prev) =>
                                    updateDraftSubscriptionPlan(prev, plan.id, {
                                      featureFlags: { has_imei_tracking: checked },
                                    })
                                  );
                                }}
                                className="rounded border-slate-300 text-purple-600"
                              />
                              <span className="text-[11px] font-semibold text-slate-800">
                                15-Digit IMEI Tracking
                              </span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E2E8F0] cursor-pointer hover:bg-slate-50">
                              <input
                                type="checkbox"
                                checked={plan.featureFlags.has_ai_sentinel}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDraftPlans((prev) =>
                                    updateDraftSubscriptionPlan(prev, plan.id, {
                                      featureFlags: { has_ai_sentinel: checked },
                                    })
                                  );
                                }}
                                className="rounded border-slate-300 text-purple-600"
                              />
                              <span className="text-[11px] font-semibold text-slate-800">
                                AI Sentinel Watchtower
                              </span>
                            </label>

                            <label className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E2E8F0] cursor-pointer hover:bg-slate-50">
                              <input
                                type="checkbox"
                                checked={plan.featureFlags.has_multi_branch}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDraftPlans((prev) =>
                                    updateDraftSubscriptionPlan(prev, plan.id, {
                                      featureFlags: { has_multi_branch: checked },
                                    })
                                  );
                                }}
                                className="rounded border-slate-300 text-purple-600"
                              />
                              <span className="text-[11px] font-semibold text-slate-800">
                                Multi-Branch Switching
                              </span>
                            </label>
                          </div>
                        </div>

                        {/* Live Feature Preview */}
                        <div className="pt-2 border-t border-[#E2E8F0]">
                          <div className="text-[10px] font-mono text-slate-400 uppercase font-bold mb-1">
                            Live Synced Features Preview:
                          </div>
                          <ul className="space-y-1">
                            {plan.featuresList.map((f, i) => (
                              <li
                                key={i}
                                className="flex items-center gap-1.5 text-[11px] text-slate-600"
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Enroll New Field Sales Agent */}
      {showEnrollAgentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-blue-600">
                  Partner Network Onboarding
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Enroll New Field Sales Agent
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollAgentModal(false)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEnrollNewAgent} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newAgentForm.fullName}
                  onChange={(e) =>
                    setNewAgentForm({ ...newAgentForm, fullName: e.target.value })
                  }
                  placeholder="e.g. Chinedu Eze"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Referral Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={newAgentForm.referralCode}
                    onChange={(e) =>
                      setNewAgentForm({
                        ...newAgentForm,
                        referralCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="AGENT-VI-08"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Partner Tier</label>
                  <select
                    value={newAgentForm.tier}
                    onChange={(e) =>
                      setNewAgentForm({
                        ...newAgentForm,
                        tier: e.target.value as SalesAgentTier,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-semibold"
                  >
                    <option value="scout">Scout (50% Month 1)</option>
                    <option value="closer">Closer (50% M1 + 15% M2)</option>
                    <option value="channel_partner">Channel Partner (20% Recurring)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={newAgentForm.phoneNumber}
                    onChange={(e) =>
                      setNewAgentForm({ ...newAgentForm, phoneNumber: e.target.value })
                    }
                    placeholder="0803 000 0000"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    value={newAgentForm.email}
                    onChange={(e) =>
                      setNewAgentForm({ ...newAgentForm, email: e.target.value })
                    }
                    placeholder="rep@mbiteos.com"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    value={newAgentForm.bankName}
                    onChange={(e) =>
                      setNewAgentForm({ ...newAgentForm, bankName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    10-Digit NUBAN
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={newAgentForm.accountNumber}
                    onChange={(e) =>
                      setNewAgentForm({
                        ...newAgentForm,
                        accountNumber: e.target.value.replace(/\D/g, ''),
                      })
                    }
                    placeholder="8140928371"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEnrollAgentModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save &amp; Activate Rep Code
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Provision New Merchant Store */}
      {provisionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E8F0] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Provision New Merchant Store
                </h3>
                <p className="text-xs text-slate-500">
                  Instant multi-tenant store setup with isolated branch inventory
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProvisionModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNewTenant} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Store / Supermarket Name *
                </label>
                <input
                  type="text"
                  required
                  value={newStoreForm.businessName}
                  onChange={(e) =>
                    setNewStoreForm({ ...newStoreForm, businessName: e.target.value })
                  }
                  placeholder="e.g. Surulere Mega Mart"
                  className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Proprietor Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStoreForm.ownerName}
                    onChange={(e) =>
                      setNewStoreForm({ ...newStoreForm, ownerName: e.target.value })
                    }
                    placeholder="Alhaji Musa"
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStoreForm.ownerPhone}
                    onChange={(e) =>
                      setNewStoreForm({ ...newStoreForm, ownerPhone: e.target.value })
                    }
                    placeholder="0803..."
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subscription Plan
                  </label>
                  <select
                    value={newStoreForm.subscriptionTier}
                    onChange={(e) =>
                      setNewStoreForm({
                        ...newStoreForm,
                        subscriptionTier: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg bg-white"
                  >
                    <option value="Starter">Lite Plan ({formatAmount(6500)}/mo)</option>
                    <option value="Growth">Pro Plan ({formatAmount(15000)}/mo)</option>
                    <option value="Enterprise">Enterprise ({formatAmount(45000)}/mo)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    POS Terminals
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={newStoreForm.terminalsCount}
                    onChange={(e) =>
                      setNewStoreForm({
                        ...newStoreForm,
                        terminalsCount: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setProvisionModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Activate Store License
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Change Merchant Tier & Extend Subscription */}
      {upgradeModalTenant && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-[#E2E8F0] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-purple-600">
                  Super Admin Tier Override
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Change Tier &amp; Extend Subscription
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeModalTenant(null)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-xs">
              <div className="font-bold text-slate-900">{upgradeModalTenant.businessName}</div>
              <div className="text-[11px] text-slate-500">
                Current Package: <strong className="text-slate-800">{upgradeModalTenant.subscriptionTier}</strong> • Status: {upgradeModalTenant.status}
              </div>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Target Subscription Tier
                </label>
                <select
                  aria-label="Select Target Subscription Tier"
                  value={tierChangePackage}
                  onChange={(e) => setTierChangePackage(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-bold bg-white"
                >
                  <option value="FreeTrial">Free Trial (14 Days Trial Access)</option>
                  <option value="Starter">Lite Plan ({formatAmount(6500)}/mo - 1 Branch, 2 Cashiers)</option>
                  <option value="Growth">Pro Plan ({formatAmount(15000)}/mo - Multi-Branch, AI Sentinel)</option>
                  <option value="Enterprise">Enterprise Plan ({formatAmount(45000)}/mo - Unlimited Multi-Branch)</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Extend Subscription (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={tierChangeExtendDays}
                    onChange={(e) => setTierChangeExtendDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400">e.g. +30 days grace period</span>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Merchant Status
                  </label>
                  <select
                    aria-label="Select Merchant Status"
                    value={tierChangeStatus}
                    onChange={(e) => setTierChangeStatus(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-bold bg-white"
                  >
                    <option value="Active">Active (Healthy)</option>
                    <option value="Trial">Trial (Evaluating)</option>
                    <option value="Past Due">Past Due (Grace)</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUpgradeModalTenant(null)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    superAdminChangeMerchantTier(upgradeModalTenant.id, {
                      targetPackage: tierChangePackage,
                      extendDays: tierChangeExtendDays,
                      status: tierChangeStatus,
                    });
                    setUpgradeModalTenant(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold cursor-pointer"
                >
                  Apply Tier Update
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Merchant Organization Details */}
      {editingMerchant && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-[#E2E8F0] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-blue-600">
                  Merchant Account Administration
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Merchant Organization Details
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMerchant(null)}
                className="text-slate-400 hover:text-slate-700 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                superAdminUpdateMerchantDetails(editingMerchant.id, editMerchantForm);
                setEditingMerchant(null);
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Business / Store Name *
                </label>
                <input
                  type="text"
                  required
                  value={editMerchantForm.businessName}
                  onChange={(e) =>
                    setEditMerchantForm({ ...editMerchantForm, businessName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Owner / Contact Person *
                  </label>
                  <input
                    type="text"
                    required
                    value={editMerchantForm.ownerName}
                    onChange={(e) =>
                      setEditMerchantForm({ ...editMerchantForm, ownerName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={editMerchantForm.ownerPhone}
                    onChange={(e) =>
                      setEditMerchantForm({ ...editMerchantForm, ownerPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Location / City *
                  </label>
                  <input
                    type="text"
                    required
                    value={editMerchantForm.location}
                    onChange={(e) =>
                      setEditMerchantForm({ ...editMerchantForm, location: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Account Status
                  </label>
                  <select
                    aria-label="Select Account Status"
                    value={editMerchantForm.status}
                    onChange={(e) =>
                      setEditMerchantForm({
                        ...editMerchantForm,
                        status: e.target.value as TenantMerchant['status'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-bold bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Trial">Trial</option>
                    <option value="Past Due">Past Due</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Allocated Branches
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editMerchantForm.branchesCount}
                    onChange={(e) =>
                      setEditMerchantForm({
                        ...editMerchantForm,
                        branchesCount: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    POS Terminals
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={editMerchantForm.terminalsCount}
                    onChange={(e) =>
                      setEditMerchantForm({
                        ...editMerchantForm,
                        terminalsCount: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMerchant(null)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Deactivate / Delete Merchant Organization */}
      {deletingMerchant && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 border border-rose-200 shadow-xl space-y-4">
            <div className="flex items-center gap-3 border-b border-[#E2E8F0] pb-3 text-rose-600">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Delete Merchant Organization?
                </h3>
                <p className="text-xs text-rose-600">
                  Permanent removal from MbiteOS Cloud Directory
                </p>
              </div>
            </div>

            <div className="p-3 bg-rose-50/50 rounded-xl border border-rose-100 text-xs space-y-1">
              <div className="font-bold text-slate-900">{deletingMerchant.businessName}</div>
              <div className="text-slate-600">
                Proprietor: {deletingMerchant.ownerName} ({deletingMerchant.ownerPhone})
              </div>
              <div className="text-[11px] text-rose-700 font-medium">
                This will unregister this store, purge local caching, and unlink associated POS terminals. If this store is temporarily delinquent, consider setting Status to <strong>Suspended</strong> instead.
              </div>
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingMerchant(null)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-700 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  superAdminUpdateMerchantDetails(deletingMerchant.id, { status: 'Suspended' });
                  setDeletingMerchant(null);
                }}
                className="px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer text-xs"
              >
                Suspend Only
              </button>
              <button
                type="button"
                onClick={() => {
                  superAdminDeleteMerchant(deletingMerchant.id);
                  setDeletingMerchant(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer text-xs"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
