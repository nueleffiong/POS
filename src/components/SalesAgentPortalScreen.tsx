import React, { useState, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  AGENT_TIER_METADATA,
  AgentDemoStatus,
  DEMO_STATUS_LABELS,
  PAYOUT_STATUS_LABELS,
  REVENUE_TYPE_LABELS,
  SalesAgentTier,
  computeAgentPortalMetrics,
  formatAgentSignupLink,
} from '../utils/salesAgentLogic';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  Copy,
  Check,
  Share2,
  UserPlus,
  Camera,
  MapPin,
  Store,
  Phone,
  User,
  CheckCircle2,
  Clock,
  Landmark,
  ArrowUpRight,
  FileSpreadsheet,
  Sparkles,
  Briefcase,
  TrendingUp,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';

type PortalTab = 'dashboard' | 'leads' | 'earnings';

export const SalesAgentPortalScreen: React.FC = () => {
  const {
    currentRoute,
    navigateTo,
    salesAgents,
    activeAgentId,
    setActiveAgentId,
    activeSalesAgent,
    agentLeadLogs,
    agentCommissions,
    logFieldAgentLead,
    updateAgentBankDetails,
    registerNewSalesAgent,
    setCapturedReferralCode,
    currentUser,
    authenticatedAgentId,
    loginAsSalesAgent,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const isInternalSuperAdmin = currentUser?.role === 'paysyncos_internal_admin';
  const [agentLoginModalOpen, setAgentLoginModalOpen] = useState(false);
  const [agentCredentialInput, setAgentCredentialInput] = useState('');
  const [agentLoginError, setAgentLoginError] = useState<string | null>(null);

  const deriveTabFromRoute = (route: string): PortalTab => {
    if (route === '/app/agent/leads') return 'leads';
    if (route === '/app/agent/earnings') return 'earnings';
    return 'dashboard';
  };

  const [activeTab, setActiveTab] = useState<PortalTab>(() => deriveTabFromRoute(currentRoute));
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // New Agent Self-Registration Modal
  const [showRegisterAgentModal, setShowRegisterAgentModal] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentPhone, setNewAgentPhone] = useState('');
  const [newAgentEmail, setNewAgentEmail] = useState('');
  const [newAgentCode, setNewAgentCode] = useState('AGENT-VI-12');
  const [newAgentTier, setNewAgentTier] = useState<SalesAgentTier>('scout');
  const [newAgentBank, setNewAgentBank] = useState('Moniepoint MFB');
  const [newAgentAccountNo, setNewAgentAccountNo] = useState('');
  const [newAgentAccountName, setNewAgentAccountName] = useState('');

  // Field Lead Form State
  const [leadStoreName, setLeadStoreName] = useState('');
  const [leadBusinessType, setLeadBusinessType] = useState('supermarket');
  const [leadManagerName, setLeadManagerName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadAddress, setLeadAddress] = useState('');
  const [leadDemoStatus, setLeadDemoStatus] = useState<AgentDemoStatus>('demo_completed');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadPhotoUrl, setLeadPhotoUrl] = useState<string>('');
  const [leadPhotoName, setLeadPhotoName] = useState<string>('');
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);

  // Bank Account Update Form State (for Weekly Friday Payouts)
  const [bankName, setBankName] = useState(activeSalesAgent.bankName);
  const [accountNumber, setAccountNumber] = useState(activeSalesAgent.accountNumber);
  const [accountName, setAccountName] = useState(activeSalesAgent.accountName);
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [bankSavedBanner, setBankSavedBanner] = useState(false);

  useEffect(() => {
    setActiveTab(deriveTabFromRoute(currentRoute));
  }, [currentRoute]);

  useEffect(() => {
    setBankName(activeSalesAgent.bankName);
    setAccountNumber(activeSalesAgent.accountNumber);
    setAccountName(activeSalesAgent.accountName);
  }, [activeSalesAgent]);

  const switchPortalTab = (tab: PortalTab) => {
    setActiveTab(tab);
    if (tab === 'dashboard') navigateTo('/app/agent/dashboard', 'agent_portal');
    if (tab === 'leads') navigateTo('/app/agent/leads', 'agent_portal');
    if (tab === 'earnings') navigateTo('/app/agent/earnings', 'agent_portal');
  };

  const agentMetrics = computeAgentPortalMetrics(
    activeSalesAgent.id,
    agentLeadLogs,
    agentCommissions
  );

  const scopedLeads = agentLeadLogs.filter((l) => l.agentId === activeSalesAgent.id);
  const scopedCommissions = agentCommissions.filter((c) => c.agentId === activeSalesAgent.id);

  const referralSignupUrl = formatAgentSignupLink(activeSalesAgent.referralCode);
  const tierMeta = AGENT_TIER_METADATA[activeSalesAgent.tier] || AGENT_TIER_METADATA.scout;

  const handleCopySignupLink = () => {
    navigator.clipboard?.writeText(referralSignupUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(activeSalesAgent.referralCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const message = encodeURIComponent(
      `Hello! Set up your store on MbiteOS (anti-fake alert POS, FEFO expiry guardrails & barcode sticker studio). Register with my partner referral link for fast white-glove onboarding: ${referralSignupUrl}`
    );
    window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer');
  };

  const handleTestReferralFlow = () => {
    setCapturedReferralCode(activeSalesAgent.referralCode);
    try {
      window.history.pushState(
        {},
        '',
        `/register?ref=${encodeURIComponent(activeSalesAgent.referralCode)}`
      );
    } catch {
      // ignore history errors
    }
    navigateTo('/register');
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLeadPhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLeadPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleQuickCameraCapture = () => {
    setLeadPhotoName('counter_pricelist_capture.svg');
    setLeadPhotoUrl('/icon.svg');
  };

  const handleSubmitFieldLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadStoreName.trim() || !leadManagerName.trim() || !leadPhone.trim()) return;
    setIsSubmittingLead(true);
    try {
      await logFieldAgentLead({
        agentId: activeSalesAgent.id,
        storeName: leadStoreName.trim(),
        businessType: leadBusinessType,
        contactPerson: leadManagerName.trim(),
        phoneNumber: leadPhone.trim(),
        address: leadAddress.trim() || 'Lekki / Victoria Island, Lagos',
        demoStatus: leadDemoStatus,
        notes:
          leadNotes.trim() ||
          `Field visit logged by ${activeSalesAgent.fullName} (${activeSalesAgent.referralCode}).`,
        storePhotoUrl: leadPhotoUrl || '/icon.svg',
      });
      setLeadStoreName('');
      setLeadManagerName('');
      setLeadPhone('');
      setLeadAddress('');
      setLeadNotes('');
      setLeadPhotoUrl('');
      setLeadPhotoName('');
    } finally {
      setIsSubmittingLead(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim()) return;
    setIsSavingBank(true);
    try {
      await updateAgentBankDetails({
        agentId: activeSalesAgent.id,
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim().slice(0, 10),
        accountName: accountName.trim().toUpperCase(),
      });
      setBankSavedBanner(true);
      setTimeout(() => setBankSavedBanner(false), 3000);
    } finally {
      setIsSavingBank(false);
    }
  };

  const handleRegisterNewAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim() || !newAgentPhone.trim() || !newAgentCode.trim()) return;
    await registerNewSalesAgent({
      fullName: newAgentName.trim(),
      phoneNumber: newAgentPhone.trim(),
      email: newAgentEmail.trim() || 'partner@paysyncos.africa',
      referralCode: newAgentCode.trim().toUpperCase(),
      tier: newAgentTier,
      bankName: newAgentBank.trim(),
      accountNumber: newAgentAccountNo.trim().slice(0, 10) || '0123456789',
      accountName: newAgentAccountName.trim().toUpperCase() || newAgentName.trim().toUpperCase(),
    });
    setShowRegisterAgentModal(false);
    setNewAgentName('');
    setNewAgentPhone('');
    setNewAgentEmail('');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 bg-[#F8FAFC] text-slate-900">
      {/* Top Partner Header & Active Agent Selector */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-slate-900 text-white">
              Sales Agent & Partner Portal
            </span>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              Tier: {tierMeta.label} ({tierMeta.month1Rate}% Month 1)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Field Scouting, Store Lead Pipeline & Naira Commission Ledger
          </h1>
          <p className="text-xs text-slate-500">
            Log store demos on the go, distribute your partner signup link, and track weekly Friday bank payouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isInternalSuperAdmin ? (
            /* Super Admin can inspect any field rep */
            <div className="flex items-center gap-2 bg-slate-50 border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
              <Briefcase className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="text-xs">
                <div className="text-[10px] font-semibold uppercase text-slate-400 leading-none">
                  Inspecting Field Rep
                </div>
                <select
                  aria-label="Select Active Sales Agent"
                  value={activeAgentId}
                  onChange={(e) => setActiveAgentId(e.target.value)}
                  className="font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer pr-1 text-xs mt-0.5"
                >
                  {salesAgents.map((ag) => (
                    <option key={ag.id} value={ag.id}>
                      {ag.fullName} ({ag.referralCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            /* Field Agent Personal Scoped Badge + Credential Switcher */
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs">
              <User className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <div>
                <div className="text-[10px] font-mono uppercase text-emerald-700 font-bold leading-none">
                  Personal Partner View
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {activeSalesAgent.fullName} ({activeSalesAgent.referralCode})
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAgentCredentialInput('');
                  setAgentLoginError(null);
                  setAgentLoginModalOpen(true);
                }}
                className="ml-2 px-2 py-1 rounded bg-white border border-emerald-300 text-[10px] font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                Switch Rep Login
              </button>
            </div>
          )}

          {isInternalSuperAdmin && (
            <button
              type="button"
              onClick={() => navigateTo('/app/admin', 'superadmin')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Super Admin Command Tower</span>
            </button>
          )}
        </div>
      </div>

      {/* Field Agent Personal Login Modal */}
      {agentLoginModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] max-w-sm w-full p-5 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-emerald-600">
                  Scoped Partner Session
                </span>
                <h3 className="text-sm font-bold text-slate-900">
                  Sign In with Your Agent Code or Email
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAgentLoginModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {agentLoginError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                {agentLoginError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await loginAsSalesAgent(agentCredentialInput);
                if (!res.ok) {
                  setAgentLoginError(
                    res.error ||
                      'Invalid Agent Code or Email. Verify your credentials with your administrator.'
                  );
                  return;
                }
                setAgentLoginModalOpen(false);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Referral Code or Registered Email *
                </label>
                <input
                  type="text"
                  required
                  value={agentCredentialInput}
                  onChange={(e) => setAgentCredentialInput(e.target.value)}
                  placeholder="e.g. AGENT-001"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono uppercase"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAgentLoginModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-slate-600 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Load My Agent Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sub-Route Navigation Bar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => switchPortalTab('dashboard')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'dashboard'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span>1. Referral Link & KPI Hub</span>
          </button>

          <button
            type="button"
            onClick={() => switchPortalTab('leads')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'leads'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>2. Field Lead & Store Logging</span>
            <span className="px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-600 font-mono text-[10px]">
              {scopedLeads.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchPortalTab('earnings')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 ${
              activeTab === 'earnings'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>3. Commission Ledger & Friday Payouts</span>
            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-700 font-mono text-[10px]">
              {scopedCommissions.length}
            </span>
          </button>
        </div>

        <div className="px-3 py-1 text-[11px] font-mono text-slate-500 hidden md:block">
          Active Code: <strong className="text-slate-900">{activeSalesAgent.referralCode}</strong>
        </div>
      </div>

      {/* TOP 4 METRIC CARDS (Formatted in JetBrains Mono) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Earnings ({currencySymbol})</span>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Lifetime
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-black text-slate-900 tabular-nums">
            {formatAmount(agentMetrics.totalEarningsNaira)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Paid Out: <strong className="text-emerald-700">{formatAmount(agentMetrics.paidOutNaira)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Pending Commissions ({currencySymbol})</span>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              Friday Queue
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-black text-[#2563EB] tabular-nums">
            {formatAmount(agentMetrics.pendingCommissionsNaira)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Ready to Clear: <strong className="text-blue-700">{formatAmount(agentMetrics.readyForPayoutNaira)}</strong>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Converted Stores (Count)</span>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              Paid SaaS
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-black text-slate-900 tabular-nums">
            {agentMetrics.convertedStoresCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            From {agentMetrics.totalLeadsLogged} field visits logged
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>7-Day Active Shift Retention Rate (%)</span>
            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-300">
              Anti-Clawback
            </span>
          </div>
          <div className="mt-2 text-2xl font-mono font-black text-emerald-700 tabular-nums">
            {agentMetrics.sevenDayRetentionRatePercent.toFixed(1)}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Stores actively running daily POS shifts
          </div>
        </div>
      </div>

      {/* SECTION A: REFERRAL HUB (/app/agent/dashboard) */}
      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Unique Referral Code & 1-Click Copy Signup Link Card */}
          <div className="lg:col-span-2 bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div>
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600">
                  Unique Partner Referral Attribution
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                  Share Your Merchant Onboarding Link
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  When a store owner opens your link, your referral code auto-applies at registration and subscription checkout.
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Partner Code</div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="mt-0.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-mono text-sm font-black tracking-wider cursor-pointer hover:bg-slate-800 transition"
                >
                  <span>{activeSalesAgent.referralCode}</span>
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Signup URL Box */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">
                Direct Merchant Signup Link (Auto-Applies <code className="font-mono text-blue-600">?ref={activeSalesAgent.referralCode}</code>)
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-[#E2E8F0] font-mono text-xs text-slate-800 select-all overflow-x-auto whitespace-nowrap">
                  {referralSignupUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopySignupLink}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer shrink-0"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copied Signup Link!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Signup Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Action Buttons: WhatsApp Share & Live Onboarding Simulation */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-emerald-700" />
                <span>Share via WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={handleTestReferralFlow}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold transition cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-blue-700" />
                <span>Test Partner Signup ({activeSalesAgent.referralCode})</span>
              </button>

              <button
                type="button"
                onClick={() => switchPortalTab('leads')}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
              >
                <Camera className="w-4 h-4 text-slate-700" />
                <span>Log New Store Visit</span>
              </button>
            </div>

            {/* Commission Schedule Breakdown */}
            <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-slate-500">Month 1 Subscription</div>
                <div className="text-base font-mono font-black text-slate-900 mt-0.5">
                  50% Instant Credit
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Earn <span className="font-mono font-bold text-slate-800">{formatAmount(7500)}</span> on every {formatAmount(15000)} Pro Plan
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-slate-500">White-Glove CSV Setup</div>
                <div className="text-base font-mono font-black text-slate-900 mt-0.5">
                  50% Setup Share
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Earn <span className="font-mono font-bold text-slate-800">{formatAmount(10000)}</span> on {formatAmount(20000)} catalog migration
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E2E8F0]">
                <div className="text-[11px] font-semibold text-slate-500">Recurring SaaS Renewals</div>
                <div className="text-base font-mono font-black text-slate-900 mt-0.5">
                  {tierMeta.renewalRate}% Monthly Residual
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Paid every Friday to your bank account
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Active Payout Bank Card & Recent Leads Snapshot */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase text-emerald-700">
                    Weekly Friday Settlement
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">Verified Payout Destination</h3>
                </div>
                <Landmark className="w-4 h-4 text-slate-500" />
              </div>

              <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Settlement Bank</span>
                  <span className="font-mono text-emerald-400 font-bold">ACTIVE</span>
                </div>
                <div className="text-sm font-bold">{activeSalesAgent.bankName}</div>
                <div className="text-xl font-mono font-black tracking-wider text-blue-400">
                  {activeSalesAgent.accountNumber}
                </div>
                <div className="text-[11px] font-mono text-slate-300 uppercase truncate">
                  {activeSalesAgent.accountName}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700">Recent Store Visits</span>
                  <button
                    type="button"
                    onClick={() => switchPortalTab('leads')}
                    className="text-blue-600 hover:text-blue-800 font-bold text-[11px] cursor-pointer"
                  >
                    View All ({scopedLeads.length}) →
                  </button>
                </div>
                <div className="divide-y divide-slate-100 border border-[#E2E8F0] rounded-lg overflow-hidden">
                  {scopedLeads.slice(0, 3).map((lead) => {
                    const statusBadge = DEMO_STATUS_LABELS[lead.demoStatus] || DEMO_STATUS_LABELS.visited;
                    return (
                      <div key={lead.id} className="p-2.5 bg-white flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{lead.storeName}</div>
                          <div className="text-[10px] text-slate-500 truncate">{lead.address}</div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${statusBadge.tone}`}
                        >
                          {statusBadge.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => switchPortalTab('earnings')}
              className="w-full py-2.5 px-4 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>Open Full Commission Ledger</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SECTION B: FIELD LEAD & STORE LOGGING VIEW (/app/agent/leads) */}
      {activeTab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Mobile-Responsive Field Scouting Form */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <span className="text-[10px] font-mono font-bold uppercase text-blue-600">
                Field Scouting & Demo Logger
              </span>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">
                Log New Store Visit & Counter Demo
              </h2>
              <p className="text-xs text-slate-500">
                Submitting immediately tags the store to <strong className="font-mono">{activeSalesAgent.referralCode}</strong>.
              </p>
            </div>

            <form onSubmit={handleSubmitFieldLead} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Store Name *</label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={leadStoreName}
                    onChange={(e) => setLeadStoreName(e.target.value)}
                    placeholder="e.g. HealthPlus Pharmacy Admiralty"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Business Type *</label>
                  <select
                    value={leadBusinessType}
                    onChange={(e) => setLeadBusinessType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium"
                  >
                    <option value="supermarket">Supermarket</option>
                    <option value="pharmacy">Pharmacy</option>
                    <option value="boutique">Boutique & Apparel</option>
                    <option value="phones_and_gadgets">Gadget & Phone Store</option>
                    <option value="qsr_eatery">QSR / Restaurant</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Demo Status *</label>
                  <select
                    value={leadDemoStatus}
                    onChange={(e) => setLeadDemoStatus(e.target.value as AgentDemoStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium"
                  >
                    <option value="visited">Visited (Intro Drop)</option>
                    <option value="demo_completed">Demo Completed</option>
                    <option value="csv_collected">CSV / Price List Collected</option>
                    <option value="converted_paid">Converted (Paid Subscription)</option>
                    <option value="rejected">Not Interested</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Manager / Owner Name *</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={leadManagerName}
                      onChange={(e) => setLeadManagerName(e.target.value)}
                      placeholder="e.g. Alhaji Musa Bello"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="tel"
                      required
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      placeholder="e.g. 0803 456 7890"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Physical Store Address *</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={leadAddress}
                    onChange={(e) => setLeadAddress(e.target.value)}
                    placeholder="e.g. 42 Allen Avenue, Ikeja, Lagos"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Camera Upload: Snap/Upload Picture of Store Counter or Price List */}
              <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-blue-600" />
                    <span>Store Counter / Price List Photo</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleQuickCameraCapture}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                  >
                    Snap Instant Counter Photo
                  </button>
                </div>

                <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-white hover:bg-slate-50 text-slate-600 font-semibold cursor-pointer transition">
                  <Camera className="w-4 h-4 text-slate-400" />
                  <span>
                    {leadPhotoName
                      ? `Attached: ${leadPhotoName}`
                      : 'Tap to Open Camera or Upload Price Sheet'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Field Notes & Hardware Needs</label>
                <textarea
                  rows={2}
                  value={leadNotes}
                  onChange={(e) => setLeadNotes(e.target.value)}
                  placeholder="e.g. Store has 2 USB barcode scanners and needs CSV import of 600 pharmacy items."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmittingLead}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {isSubmittingLead
                  ? 'Logging Warm Lead Profile...'
                  : 'Submit & Auto-Tag Store Lead'}
              </button>
            </form>
          </div>

          {/* Agent Field Pipeline Table */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden flex flex-col">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Logged Field Leads & Store Demo Pipeline
                </h3>
                <p className="text-xs text-slate-500">
                  Warm store profiles scouted by <strong>{activeSalesAgent.fullName}</strong> ({activeSalesAgent.referralCode}).
                </p>
              </div>
              <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-mono text-xs font-bold">
                {scopedLeads.length} Leads Logged
              </span>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#E2E8F0] text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Store & Vertical</th>
                    <th className="py-3 px-4">Manager & Phone</th>
                    <th className="py-3 px-4">Demo Status</th>
                    <th className="py-3 px-4">Counter / Notes</th>
                    <th className="py-3 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedLeads.map((lead) => {
                    const badge = DEMO_STATUS_LABELS[lead.demoStatus] || DEMO_STATUS_LABELS.visited;
                    return (
                      <tr key={lead.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{lead.storeName}</div>
                          <div className="text-[11px] text-slate-500 capitalize">
                            {lead.businessType.replace(/_/g, ' ')} • {lead.address}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{lead.contactPerson}</div>
                          <div className="font-mono text-[11px] text-slate-500">{lead.phoneNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${badge.tone}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-[11px] text-slate-600 line-clamp-2">{lead.notes}</div>
                          {lead.storePhotoUrl && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-blue-600 mt-0.5">
                              <Camera className="w-3 h-3" /> Counter Photo Attached
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(lead.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                          })}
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

      {/* SECTION C: COMMISSION LEDGER & PAYOUT TRACKER (/app/agent/earnings) */}
      {activeTab === 'earnings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Commission Ledger Table */}
          <div className="lg:col-span-8 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Transparent Commission Ledger & Payout Tracker
                </h2>
                <p className="text-xs text-slate-500">
                  Every subscription checkout or CSV setup fee linked to{' '}
                  <strong className="font-mono text-slate-800">{activeSalesAgent.referralCode}</strong>.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded">
                Total Earned: {formatAmount(agentMetrics.totalEarningsNaira)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#E2E8F0] text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Store Name</th>
                    <th className="py-3 px-4">Plan / Item</th>
                    <th className="py-3 px-4 text-right">Gross Paid</th>
                    <th className="py-3 px-4 text-right">Commission Rate (%)</th>
                    <th className="py-3 px-4 text-right">Your Earnings ({currencySymbol})</th>
                    <th className="py-3 px-4">Payout Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scopedCommissions.map((comm) => {
                    const statusBadge =
                      PAYOUT_STATUS_LABELS[comm.payoutStatus] ||
                      PAYOUT_STATUS_LABELS.pending_7day_hold;
                    return (
                      <tr key={comm.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(comm.createdAt).toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {comm.storeName || 'Referred Merchant Store'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{comm.subscriptionTier}</div>
                          <div className="text-[10px] text-slate-500">
                            {REVENUE_TYPE_LABELS[comm.revenueType] || comm.revenueType}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatAmount(comm.grossAmount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-blue-700 tabular-nums">
                          {comm.commissionPercentage}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-black text-slate-900 tabular-nums">
                          {formatAmount(comm.commissionEarned)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge.badgeClass}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Weekly Friday Payout Bank Account Update Form */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] p-5 sm:p-6 space-y-4">
            <div className="border-b border-[#E2E8F0] pb-3">
              <span className="text-[10px] font-mono font-bold uppercase text-emerald-700">
                Weekly Friday Payouts
              </span>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">
                Agent Settlement Bank Account
              </h3>
              <p className="text-xs text-slate-500">
                Verified commissions clear after the 7-day active shift hold and disburse every Friday at 4:00 PM WAT.
              </p>
            </div>

            {bankSavedBanner && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Friday payout bank coordinates updated!</span>
              </div>
            )}

            <form onSubmit={handleSaveBankDetails} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Settlement Bank Name *</label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold"
                >
                  <option value="Moniepoint MFB">Moniepoint Microfinance Bank</option>
                  <option value="OPay Digital">OPay Digital Services</option>
                  <option value="GTBank">Guaranty Trust Bank (GTBank)</option>
                  <option value="Access Bank">Access Bank PLC</option>
                  <option value="Zenith Bank">Zenith Bank PLC</option>
                  <option value="First Bank">First Bank of Nigeria</option>
                  <option value="UBA">United Bank for Africa (UBA)</option>
                  <option value="Kuda Bank">Kuda Microfinance Bank</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  10-Digit NUBAN Account Number *
                </label>
                <input
                  type="text"
                  maxLength={10}
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="8140928371"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono font-bold tracking-wider"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Verified Account Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="TUNDE BAKARE VENTURES"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/60 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono uppercase"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingBank}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
              >
                {isSavingBank ? 'Saving Bank Coordinates...' : 'Save Friday Payout Bank Account'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Enroll New Sales Agent / Partner */}
      {showRegisterAgentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">Enroll Field Sales Agent</h3>
                <p className="text-xs text-slate-500">Generate a unique referral code & payout ledger</p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterAgentModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRegisterNewAgent} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="e.g. Segun Adeyemi"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={newAgentPhone}
                    onChange={(e) => setNewAgentPhone(e.target.value)}
                    placeholder="0803 000 1122"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Referral Code *</label>
                  <input
                    type="text"
                    required
                    value={newAgentCode}
                    onChange={(e) => setNewAgentCode(e.target.value.toUpperCase())}
                    placeholder="AGENT-VI-12"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Partner Tier</label>
                  <select
                    value={newAgentTier}
                    onChange={(e) => setNewAgentTier(e.target.value as SalesAgentTier)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  >
                    <option value="scout">Field Scout</option>
                    <option value="closer">Senior Closer</option>
                    <option value="channel_partner">Channel Partner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payout Bank</label>
                  <input
                    type="text"
                    value={newAgentBank}
                    onChange={(e) => setNewAgentBank(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">10-Digit Account #</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={newAgentAccountNo}
                    onChange={(e) => setNewAgentAccountNo(e.target.value.replace(/\D/g, ''))}
                    placeholder="0123456789"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Account Name</label>
                  <input
                    type="text"
                    value={newAgentAccountName}
                    onChange={(e) => setNewAgentAccountName(e.target.value)}
                    placeholder="SEGUN ADEYEMI"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] font-mono uppercase"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterAgentModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Create Agent Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
