import React, { useMemo, useState, useEffect } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Globe,
  ShieldCheck,
  Wallet,
  Building2,
  Megaphone,
  History,
  Plus,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  Eye,
  RotateCcw,
  Sparkles,
  Search,
  Clock,
  Lock,
  Unlock,
  X,
  Pencil,
  Trash2,
  Users,
  ArrowUpRight,
  SlidersHorizontal,
  LifeBuoy,
  Send,
  ChevronDown,
  ChevronUp,
  Database,
  ShieldAlert,
  KeyRound,
  RefreshCw,
  EyeOff,
  UserPlus,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import { getSupabaseEnvDiagnostics } from '../lib/supabase';
import {
  MASTER_SUPER_ADMIN_EMAIL,
  PRIMARY_MASTER_OWNER_EMAIL,
  INTERNAL_TEAM_ROLE_DEFINITIONS,
  type InternalTeamMember,
  type InternalTeamRole,
  canInternalRoleAccessTab,
  generateInternalTeamPassword,
  hasSavedMasterRecoveryCode,
} from '../utils/superAdminCommandLogic';
import { normalizeAuthEmail } from '../utils/authPersistenceLogic';
import {
  SUPABASE_RLS_SQL_TEMPLATE,
} from '../utils/securityHardeningLogic';
import {
  FIRESTORE_RULES_TEMPLATE,
  POSTGRES_MASTER_SCHEMA_AND_RPC_SQL,
} from '../utils/cloudSchemaTemplates';
import {
  type CloudBackendType,
  type MultiBackendDiagnosticsReport,
  detectPreferredCloudBackend,
  runMultiBackendDiagnostics,
  setPreferredCloudBackend,
} from '../services/databaseAdapter';
import {
  SupportChannelsConfig,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportSystemStatus,
  computeSupportQueueKpis,
} from '../utils/supportTicketingLogic';
import {
  PlatformBillingConfig,
  PlatformPlanConfig,
  PlatformPlanFeatures,
  PLATFORM_FEATURE_LABELS,
  DEFAULT_PLATFORM_BILLING_CONFIG,
  StablecoinAsset,
  StablecoinNetwork,
  StablecoinWalletConfig,
  NigeriaLocalRail,
  SubscriptionPaymentSubmission,
  calculateAnnualWith20PercentDiscount,
  getAnnualMonthlyEquivalent,
  validateStablecoinWalletAddress,
  maskWalletAddress,
  getBlockExplorerTxUrl,
  buildPlatformPlanFeatureBullets,
  computePricingPublishDiff,
  resolveMerchantBillingRegion,
} from '../utils/platformBillingConfigLogic';
import { PaymentQrBox } from './PaymentQrBox';
import type { SubscriptionTier, TenantMerchant } from '../types/paysync';
import { MbiteStorefrontConnectionCard } from './MbiteStorefrontConnectionCard';

export type SuperAdminCommandTab =
  | 'overview'
  | 'pricing_publisher'
  | 'wallets_rails'
  | 'payment_queue'
  | 'merchants'
  | 'announcements_audit'
  | 'commissions_payouts'
  | 'support_tickets'
  | 'team_admin_access'
  | 'settings_diagnostics';

interface SuperAdminModuleProps {
  initialTab?: SuperAdminCommandTab;
}

const STABLECOIN_NETWORKS: StablecoinNetwork[] = [
  'TRC-20',
  'Base',
  'BEP-20',
  'Polygon',
  'Solana',
  'ERC-20',
];

const FEATURE_KEYS: Array<keyof PlatformPlanFeatures> = [
  'offlinePosAndShifts',
  'fifoLandedCostAndAudit',
  'b2bInvoicingAndWht',
  'parsingInboxAndAccountantLinks',
  'kitsSerialsAndExpiryGuardrails',
  'tradeCreditKybAndRules',
  'multiBranchSwitching',
  'storefrontEscrowSync',
  'hrPayrollEnabled',
];

function formatDateTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const SuperAdminModule: React.FC<SuperAdminModuleProps> = ({
  initialTab = 'pricing_publisher',
}) => {
  const {
    platformBillingConfig,
    subscriptionPaymentQueue,
    adminAuditLog,
    publishPlatformBillingConfig,
    updateReceivingPaymentConfig,
    updatePlatformAnnouncement,
    verifySubscriptionPayment,
    rejectSubscriptionPayment,
    superAdminExtendTenantTrial,
    superAdminToggleTenantSuspension,
    superAdminChangeMerchantTier,
    appendAdminAuditLog,
    tenants,
    businesses,
    products,
    orders,
    b2bInvoices,
    ledgerEntries,
    staffMembers,
    webhookEvents,
    salesAgents,
    agentCommissions,
    approveBatchAgentPayouts,
    currentUser,
    supportChannelsConfig,
    supportTickets,
    updateSupportChannelsConfig,
    replyToSupportTicket,
    updateSupportTicketMeta,
    purgeAllSandboxData,
    loadSampleSandboxData,
    internalTeamMembers,
    requiresMasterPasswordUpdate,
    completeFirstLoginMasterPasswordUpdate,
    rotateMasterRecoveryCode,
    upsertInternalTeamMemberAccount,
    toggleInternalTeamMemberStatus,
    resetInternalTeamMemberPassword,
    cloudSyncState,
    triggerCloudSyncNow,
    runCloudConnectionDiagnostic,
    activeBusinessId,
  } = usePaySync();

  const currentTeamMember = useMemo(() => {
    const email = normalizeAuthEmail(currentUser?.email || '');
    return internalTeamMembers.find((m) => normalizeAuthEmail(m.email) === email) || null;
  }, [internalTeamMembers, currentUser?.email]);

  const currentInternalRole: InternalTeamRole =
    currentTeamMember?.role || currentUser?.internalTeamRole || 'super_admin';

  const normalizeInitialTab = (tab: SuperAdminCommandTab): SuperAdminCommandTab =>
    tab === 'overview' ? 'pricing_publisher' : tab;

  const [activeTab, setActiveTab] = useState<SuperAdminCommandTab>(() =>
    normalizeInitialTab(initialTab)
  );

  useEffect(() => {
    setActiveTab(normalizeInitialTab(initialTab));
  }, [initialTab]);

  // ---------------------------------------------------------------------------
  // TAB 1: PRICING PUBLISHER DRAFT STATE
  // ---------------------------------------------------------------------------
  const [draftConfig, setDraftConfig] = useState<PlatformBillingConfig>(() =>
    JSON.parse(JSON.stringify(platformBillingConfig))
  );
  const [showPublishConfirmModal, setShowPublishConfirmModal] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);

  // First-Login Master Password Update & Team HQ Access State
  const [firstLoginPw, setFirstLoginPw] = useState('');
  const [firstLoginConfirmPw, setFirstLoginConfirmPw] = useState('');
  const [firstLoginShowPw, setFirstLoginShowPw] = useState(false);
  const [firstLoginError, setFirstLoginError] = useState<string | null>(null);
  const [firstLoginBusy, setFirstLoginBusy] = useState(false);
  const [revealedMasterRecoveryCode, setRevealedMasterRecoveryCode] = useState<string | null>(null);

  const [masterSelfNewPw, setMasterSelfNewPw] = useState('');
  const [masterSelfConfirmPw, setMasterSelfConfirmPw] = useState('');
  const [masterSelfFeedback, setMasterSelfFeedback] = useState<string | null>(null);
  const [masterSelfError, setMasterSelfError] = useState<string | null>(null);
  const [hasRecoveryKeyConfigured, setHasRecoveryKeyConfigured] = useState<boolean>(() =>
    hasSavedMasterRecoveryCode()
  );

  const [teamMemberModalOpen, setTeamMemberModalOpen] = useState(false);
  const [editingTeamMember, setEditingTeamMember] = useState<InternalTeamMember | null>(null);
  const [teamFormName, setTeamFormName] = useState('');
  const [teamFormEmail, setTeamFormEmail] = useState('');
  const [teamFormRole, setTeamFormRole] = useState<InternalTeamRole>('operations_disputes');
  const [teamFormPassword, setTeamFormPassword] = useState('');
  const [teamFormShowPassword, setTeamFormShowPassword] = useState(false);
  const [teamFormError, setTeamFormError] = useState<string | null>(null);
  const [teamFormBusy, setTeamFormBusy] = useState(false);

  const [resetMemberTarget, setResetMemberTarget] = useState<InternalTeamMember | null>(null);
  const [resetMemberPw, setResetMemberPw] = useState('');
  const [resetMemberError, setResetMemberError] = useState<string | null>(null);
  const [ephemeralTeamInvite, setEphemeralTeamInvite] = useState<{
    fullName: string;
    email: string;
    roleLabel: string;
    tempPassword: string;
  } | null>(null);

  // Settings / Diagnostics & Sandbox Purge state
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');
  const [settingsVaultPasscode, setSettingsVaultPasscode] = useState('');
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [cloudDiagnosticResult, setCloudDiagnosticResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);
  const [selectedBackend, setSelectedBackend] = useState<CloudBackendType>(() =>
    detectPreferredCloudBackend()
  );
  const [multiBackendReport, setMultiBackendReport] =
    useState<MultiBackendDiagnosticsReport | null>(null);

  // Sync draft when external updates happen (e.g., rails/announcement edited on other tabs)
  useEffect(() => {
    setDraftConfig((prev) => ({
      ...prev,
      receivingPaymentConfig: platformBillingConfig.receivingPaymentConfig,
      announcement: platformBillingConfig.announcement,
    }));
  }, [platformBillingConfig.receivingPaymentConfig, platformBillingConfig.announcement]);

  const pendingPricingDiffs = useMemo(
    () => computePricingPublishDiff(platformBillingConfig, draftConfig),
    [platformBillingConfig, draftConfig]
  );

  const hasUnsavedPricingChanges = pendingPricingDiffs.length > 0;

  const updateDraftPlan = (
    planId: PlatformPlanConfig['id'],
    updater: (plan: PlatformPlanConfig) => PlatformPlanConfig
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => (p.id === planId ? updater(p) : p)),
    }));
  };

  const setRecommendedPlan = (planId: PlatformPlanConfig['id']) => {
    setDraftConfig((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => ({
        ...p,
        isRecommended: p.id === planId,
      })),
    }));
  };

  const handleResetPricingDefaults = () => {
    setDraftConfig((prev) => ({
      ...prev,
      acceptStablecoinsInternationally:
        DEFAULT_PLATFORM_BILLING_CONFIG.acceptStablecoinsInternationally,
      trialPolicy: { ...DEFAULT_PLATFORM_BILLING_CONFIG.trialPolicy },
      plans: JSON.parse(JSON.stringify(DEFAULT_PLATFORM_BILLING_CONFIG.plans)),
    }));
  };

  const handleConfirmPublishPricing = async () => {
    setIsPublishing(true);
    try {
      await publishPlatformBillingConfig(draftConfig);
      setShowPublishConfirmModal(false);
    } finally {
      setIsPublishing(false);
    }
  };

  // ---------------------------------------------------------------------------
  // TAB 2: RECEIVING PAYMENT WALLETS & BILLING RAILS STATE
  // ---------------------------------------------------------------------------
  const [ngDraft, setNgDraft] = useState(() => ({
    ...platformBillingConfig.receivingPaymentConfig.nigeriaLocal,
  }));
  const [usdCardDraft, setUsdCardDraft] = useState<boolean>(
    platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);
  const [walletAsset, setWalletAsset] = useState<StablecoinAsset>('USDT');
  const [walletNetwork, setWalletNetwork] = useState<StablecoinNetwork>('TRC-20');
  const [walletAddress, setWalletAddress] = useState('');
  const [walletMemo, setWalletMemo] = useState('');
  const [walletActive, setWalletActive] = useState(true);
  const [walletFormError, setWalletFormError] = useState<string | null>(null);
  const [pendingWalletSaveConfirm, setPendingWalletSaveConfirm] = useState<{
    title: string;
    detail: string;
    onConfirm: () => void;
  } | null>(null);

  // Checkout Preview Drawer state
  const [showCheckoutPreview, setShowCheckoutPreview] = useState(false);
  const [previewRegion, setPreviewRegion] = useState<'nigeria' | 'international'>('international');
  const [previewPlanId, setPreviewPlanId] = useState<PlatformPlanConfig['id']>('growth');
  const [previewCycle, setPreviewCycle] = useState<'monthly' | 'annual'>('monthly');
  const [previewIntlMethod, setPreviewIntlMethod] = useState<'card' | 'stablecoin'>('stablecoin');
  const [previewSelectedWalletId, setPreviewSelectedWalletId] = useState<string>('');

  useEffect(() => {
    setNgDraft({ ...platformBillingConfig.receivingPaymentConfig.nigeriaLocal });
    setUsdCardDraft(platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled);
  }, [platformBillingConfig.receivingPaymentConfig]);

  const activeStablecoinWallets = useMemo(
    () =>
      platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets.filter(
        (w) => w.active
      ),
    [platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets]
  );

  useEffect(() => {
    if (
      activeStablecoinWallets.length > 0 &&
      !activeStablecoinWallets.some((w) => w.id === previewSelectedWalletId)
    ) {
      setPreviewSelectedWalletId(activeStablecoinWallets[0].id);
    }
  }, [activeStablecoinWallets, previewSelectedWalletId]);

  const copyText = (id: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  };

  const openAddWalletModal = () => {
    setEditingWalletId(null);
    setWalletAsset('USDT');
    setWalletNetwork('TRC-20');
    setWalletAddress('');
    setWalletMemo('');
    setWalletActive(true);
    setWalletFormError(null);
    setShowWalletModal(true);
  };

  const openEditWalletModal = (w: StablecoinWalletConfig) => {
    setEditingWalletId(w.id);
    setWalletAsset(w.asset);
    setWalletNetwork(w.network);
    setWalletAddress(w.walletAddress);
    setWalletMemo(w.memoOrTag || '');
    setWalletActive(w.active);
    setWalletFormError(null);
    setShowWalletModal(true);
  };

  const handleSaveNigeriaRails = () => {
    const prevNg = platformBillingConfig.receivingPaymentConfig.nigeriaLocal;
    setPendingWalletSaveConfirm({
      title: 'Confirm Nigeria Billing Rail Update',
      detail: `Switch active NGN rail to "${ngDraft.activeRail.replace('_', ' ')}" and set bank account to ${ngDraft.bankName} · ${ngDraft.accountNumber} (${ngDraft.accountName}). This immediately updates checkout instructions for Nigerian merchants.`,
      onConfirm: () => {
        updateReceivingPaymentConfig(
          {
            ...platformBillingConfig.receivingPaymentConfig,
            nigeriaLocal: { ...ngDraft },
          },
          'RAILS_UPDATED',
          `${prevNg.activeRail} · ${prevNg.bankName} ${prevNg.accountNumber}`,
          `${ngDraft.activeRail} · ${ngDraft.bankName} ${ngDraft.accountNumber}`
        );
        setPendingWalletSaveConfirm(null);
      },
    });
  };

  const handleToggleUsdCard = (enabled: boolean) => {
    setUsdCardDraft(enabled);
    updateReceivingPaymentConfig(
      {
        ...platformBillingConfig.receivingPaymentConfig,
        international: {
          ...platformBillingConfig.receivingPaymentConfig.international,
          usdCardEnabled: enabled,
        },
      },
      'RAILS_UPDATED',
      `USD Card: ${platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled ? 'Enabled' : 'Disabled'}`,
      `USD Card: ${enabled ? 'Enabled' : 'Disabled'}`
    );
  };

  const handleSubmitWalletForm = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateStablecoinWalletAddress(walletNetwork, walletAddress);
    if (!validation.valid) {
      setWalletFormError(validation.error || 'Invalid public wallet address.');
      return;
    }

    const cleanAddress = walletAddress.trim();
    const cleanMemo = walletMemo.trim() || undefined;
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Platform Owner';
    const existingList =
      platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets;
    const prevWallet = editingWalletId
      ? existingList.find((w) => w.id === editingWalletId)
      : undefined;

    setPendingWalletSaveConfirm({
      title: editingWalletId
        ? 'Confirm Receiving Wallet Change'
        : 'Confirm New Receiving Wallet',
      detail: `Double-check that ${cleanAddress} is your official public ${walletAsset} (${walletNetwork}) receiving address. All international merchant crypto checkouts on ${walletNetwork} will immediately display this address and QR code.`,
      onConfirm: () => {
        const updatedList: StablecoinWalletConfig[] = editingWalletId
          ? existingList.map((w) =>
              w.id === editingWalletId
                ? {
                    ...w,
                    asset: walletAsset,
                    network: walletNetwork,
                    walletAddress: cleanAddress,
                    memoOrTag: cleanMemo,
                    active: walletActive,
                    lastUpdatedAt: nowIso,
                    updatedBy: actor,
                  }
                : w
            )
          : [
              ...existingList,
              {
                id: `wal-${Date.now()}`,
                asset: walletAsset,
                network: walletNetwork,
                walletAddress: cleanAddress,
                memoOrTag: cleanMemo,
                active: walletActive,
                lastUpdatedAt: nowIso,
                updatedBy: actor,
              },
            ];

        updateReceivingPaymentConfig(
          {
            ...platformBillingConfig.receivingPaymentConfig,
            international: {
              ...platformBillingConfig.receivingPaymentConfig.international,
              stablecoinWallets: updatedList,
            },
          },
          'WALLET_UPDATED',
          prevWallet
            ? `${prevWallet.asset} (${prevWallet.network}): ${maskWalletAddress(prevWallet.walletAddress)}`
            : 'New wallet slot',
          `${walletAsset} (${walletNetwork}): ${maskWalletAddress(cleanAddress)} · ${walletActive ? 'Active' : 'Inactive'}`
        );
        setShowWalletModal(false);
        setPendingWalletSaveConfirm(null);
      },
    });
  };

  const handleToggleWalletActive = (wallet: StablecoinWalletConfig) => {
    const nextActive = !wallet.active;
    const updatedList =
      platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets.map((w) =>
        w.id === wallet.id
          ? {
              ...w,
              active: nextActive,
              lastUpdatedAt: new Date().toISOString(),
              updatedBy: currentUser?.name || 'Platform Owner',
            }
          : w
      );

    updateReceivingPaymentConfig(
      {
        ...platformBillingConfig.receivingPaymentConfig,
        international: {
          ...platformBillingConfig.receivingPaymentConfig.international,
          stablecoinWallets: updatedList,
        },
      },
      'WALLET_UPDATED',
      `${wallet.asset} (${wallet.network}): ${wallet.active ? 'Active' : 'Paused'}`,
      `${wallet.asset} (${wallet.network}): ${nextActive ? 'Active' : 'Paused'}`
    );
  };

  const handleDeleteWallet = (wallet: StablecoinWalletConfig) => {
    setPendingWalletSaveConfirm({
      title: 'Remove Stablecoin Receiving Wallet?',
      detail: `Remove ${wallet.asset} (${wallet.network}) · ${maskWalletAddress(wallet.walletAddress)} from checkout options? Existing verified payments remain untouched.`,
      onConfirm: () => {
        const updatedList =
          platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets.filter(
            (w) => w.id !== wallet.id
          );
        updateReceivingPaymentConfig(
          {
            ...platformBillingConfig.receivingPaymentConfig,
            international: {
              ...platformBillingConfig.receivingPaymentConfig.international,
              stablecoinWallets: updatedList,
            },
          },
          'WALLET_UPDATED',
          `${wallet.asset} (${wallet.network}): ${maskWalletAddress(wallet.walletAddress)}`,
          'Removed'
        );
        setPendingWalletSaveConfirm(null);
      },
    });
  };

  // ---------------------------------------------------------------------------
  // TAB 3: PAYMENT QUEUE STATE
  // ---------------------------------------------------------------------------
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [queueSearch, setQueueSearch] = useState('');
  const [rejectModalItem, setRejectModalItem] = useState<SubscriptionPaymentSubmission | null>(
    null
  );
  const [rejectReason, setRejectReason] = useState('');

  const filteredQueue = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return subscriptionPaymentQueue.filter((item) => {
      if (queueFilter !== 'all' && item.status !== queueFilter) return false;
      if (!q) return true;
      return (
        item.businessName.toLowerCase().includes(q) ||
        item.txHashOrRef.toLowerCase().includes(q) ||
        item.planName.toLowerCase().includes(q) ||
        item.senderNameOrEmail.toLowerCase().includes(q)
      );
    });
  }, [subscriptionPaymentQueue, queueFilter, queueSearch]);

  const queueKpis = useMemo(() => {
    const verifiedNgn = subscriptionPaymentQueue
      .filter((s) => s.status === 'verified' && s.currency === 'NGN')
      .reduce((acc, s) => acc + s.amount, 0);
    const tenantNgnMrr = tenants
      .filter((t) => t.status === 'Active')
      .reduce((acc, t) => {
        const plan = platformBillingConfig.plans.find((p) => p.tierKey === t.subscriptionTier);
        return acc + (plan ? plan.monthlyPriceNgn : 0);
      }, 0);

    const verifiedUsd = subscriptionPaymentQueue
      .filter((s) => s.status === 'verified' && s.currency === 'USD')
      .reduce((acc, s) => acc + s.amount, 0);

    const pendingCount = subscriptionPaymentQueue.filter((s) => s.status === 'pending').length;

    const nowMs = Date.now();
    const expiringSoonCount = tenants.filter((t) => {
      if (t.status !== 'Trial' || !t.renewalDate) return false;
      const diffMs = new Date(t.renewalDate).getTime() - nowMs;
      return diffMs >= 0 && diffMs <= 72 * 3600 * 1000;
    }).length;

    return {
      monthlyNgn: tenantNgnMrr + verifiedNgn,
      monthlyUsd: verifiedUsd,
      pendingCount,
      expiringSoonCount,
    };
  }, [subscriptionPaymentQueue, tenants, platformBillingConfig.plans]);

  // ---------------------------------------------------------------------------
  // TAB 4: TENANT DIRECTORY STATE
  // ---------------------------------------------------------------------------
  const [tenantSearch, setTenantSearch] = useState('');
  const [compPlanTenant, setCompPlanTenant] = useState<TenantMerchant | null>(null);
  const [compSelectedTier, setCompSelectedTier] = useState<SubscriptionTier>('Growth');
  const [compBillingCycle, setCompBillingCycle] = useState<'Monthly' | 'Annual'>('Monthly');
  const [supportViewTenant, setSupportViewTenant] = useState<TenantMerchant | null>(null);

  const enrichedTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return tenants
      .map((tenant) => {
        const matchedBiz = businesses.find(
          (b) =>
            b.id === tenant.id ||
            b.name.toLowerCase() === tenant.businessName.toLowerCase()
        );
        const countryCode = matchedBiz?.countryCode || tenant.countryCode || 'NG';
        const region = resolveMerchantBillingRegion(countryCode);
        const workspaceMode = matchedBiz?.workspaceMode || 'full_trade_os';
        return {
          tenant,
          countryCode,
          region,
          workspaceMode,
          currencyCode: matchedBiz?.currencyCode || (region === 'nigeria' ? 'NGN' : 'USD'),
          vertical: matchedBiz?.businessType || 'general_retail',
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.tenant.businessName.toLowerCase().includes(q) ||
          row.tenant.ownerName.toLowerCase().includes(q) ||
          row.tenant.subscriptionTier.toLowerCase().includes(q) ||
          row.countryCode.toLowerCase().includes(q)
        );
      });
  }, [tenants, businesses, tenantSearch]);

  const handleApplyCompPlan = () => {
    if (!compPlanTenant) return;
    superAdminChangeMerchantTier(compPlanTenant.id, {
      targetPackage: compSelectedTier,
      status: 'Active',
      extendDays: compBillingCycle === 'Annual' ? 365 : 30,
    });
    appendAdminAuditLog({
      actionType: 'TENANT_PLAN_UPDATED',
      summary: `Updated ${compPlanTenant.businessName} to ${compSelectedTier} (${compBillingCycle}).`,
      beforeSummary: `${compPlanTenant.subscriptionTier} (${compPlanTenant.status})`,
      afterSummary: `${compSelectedTier} (Active · ${compBillingCycle})`,
    });
    setCompPlanTenant(null);
  };

  // ---------------------------------------------------------------------------
  // TAB 5: ANNOUNCEMENT BANNER DRAFT STATE
  // ---------------------------------------------------------------------------
  const [announcementDraft, setAnnouncementDraft] = useState(() => ({
    ...platformBillingConfig.announcement,
  }));

  useEffect(() => {
    setAnnouncementDraft({ ...platformBillingConfig.announcement });
  }, [platformBillingConfig.announcement]);

  // ---------------------------------------------------------------------------
  // TAB 7: SUPPORT & TICKETING QUEUE STATE
  // ---------------------------------------------------------------------------
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);
  const [supportChannelDraft, setSupportChannelDraft] = useState<SupportChannelsConfig>(() => ({
    ...supportChannelsConfig,
  }));
  useEffect(() => {
    setSupportChannelDraft({ ...supportChannelsConfig });
  }, [supportChannelsConfig]);

  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [ticketSourceFilter, setTicketSourceFilter] = useState<'all' | 'homepage' | 'in_app_merchant'>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [activeSupportTicketId, setActiveSupportTicketId] = useState<string | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');

  const supportKpis = useMemo(() => computeSupportQueueKpis(supportTickets), [supportTickets]);

  const filteredSupportTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return supportTickets.filter((t) => {
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      if (ticketSourceFilter !== 'all' && t.source !== ticketSourceFilter) return false;
      if (!q) return true;
      return (
        t.ticketCode.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q) ||
        t.requesterEmail.toLowerCase().includes(q) ||
        (t.companyName || '').toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q)
      );
    });
  }, [supportTickets, ticketStatusFilter, ticketSourceFilter, ticketSearch]);

  const activeSupportTicket = useMemo(
    () => supportTickets.find((t) => t.id === activeSupportTicketId) || null,
    [supportTickets, activeSupportTicketId]
  );

  // ---------------------------------------------------------------------------
  // TAB NAVIGATION ITEMS
  // ---------------------------------------------------------------------------
  const pendingQueueBadge = subscriptionPaymentQueue.filter((s) => s.status === 'pending').length;

  const tabs: Array<{
    id: SuperAdminCommandTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'pricing_publisher', label: 'Pricing Publisher', icon: SlidersHorizontal },
    { id: 'wallets_rails', label: 'Wallets & Billing Rails', icon: Wallet },
    {
      id: 'payment_queue',
      label: 'Payment Queue',
      icon: CreditCard,
      badge: pendingQueueBadge > 0 ? pendingQueueBadge : undefined,
    },
    { id: 'merchants', label: 'Tenant Directory', icon: Building2 },
    {
      id: 'support_tickets',
      label: 'Support & Tickets',
      icon: LifeBuoy,
      badge: supportKpis.openCount > 0 ? supportKpis.openCount : undefined,
    },
    { id: 'announcements_audit', label: 'Announcements & Audit', icon: Megaphone },
    { id: 'commissions_payouts', label: 'Partner Agents', icon: Users },
    { id: 'team_admin_access', label: 'Team & Admin Access', icon: KeyRound },
    { id: 'settings_diagnostics', label: 'Settings / Diagnostics', icon: Database },
  ];

  const visibleTabs = useMemo(
    () => tabs.filter((t) => canInternalRoleAccessTab(currentInternalRole, t.id)),
    [currentInternalRole, pendingQueueBadge, supportKpis.openCount]
  );

  useEffect(() => {
    if (
      visibleTabs.length > 0 &&
      !canInternalRoleAccessTab(currentInternalRole, activeTab)
    ) {
      setActiveTab(visibleTabs[0].id);
    }
  }, [currentInternalRole, activeTab, visibleTabs]);

  // Preview modal derived plan & wallet
  const previewPlan =
    platformBillingConfig.plans.find((p) => p.id === previewPlanId) ||
    platformBillingConfig.plans[1];
  const previewWallet =
    activeStablecoinWallets.find((w) => w.id === previewSelectedWalletId) ||
    activeStablecoinWallets[0];

  return (
    <div className="min-h-full bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] pb-12">
      {/* TOP PLATFORM COMMAND HEADER */}
      <div className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-0">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                  MbiteOS Super Admin · {INTERNAL_TEAM_ROLE_DEFINITIONS[currentInternalRole].label}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-medium text-[#047857] dark:text-[#34D399]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  Synced with Landing Page &amp; Merchant Billing
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                Platform Billing, Wallets &amp; Operator Console
              </h1>
              <p className="mt-1 text-sm text-[#52525B] dark:text-[#A1A1AA]">
                Manage NGN & USD commercial plans, stablecoin receiving wallets, incoming payment
                verifications, and merchant workspaces.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs">
                <div className="text-[10px] uppercase tracking-wider text-[#71717A]">
                  Last Live Sync
                </div>
                <div className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  {formatDateTimeShort(platformBillingConfig.lastPublishedAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckoutPreview(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3.5 py-2.5 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-[#27272A] transition-colors"
              >
                <Eye className="w-4 h-4 text-[#2563EB]" />
                Preview Checkout Modal
              </button>
            </div>
          </div>

          {/* HORIZONTAL TABS */}
          <nav
            aria-label="Super Admin sections"
            className="flex items-center gap-1 overflow-x-auto -mb-px"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`superadmin-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-3 text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#09090B] dark:border-[#FAFAFA] text-[#09090B] dark:text-[#FAFAFA]'
                      : 'border-transparent text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="inline-flex items-center justify-center rounded-md bg-[#2563EB] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* MAIN CONTENT CONTAINER */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* ================================================================= */}
        {/* TAB 1: DUAL-CURRENCY PRICING PUBLISHER                            */}
        {/* ================================================================= */}
        {activeTab === 'pricing_publisher' && (
          <div className="space-y-6">
            {/* Publisher Sticky Action Header */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Plan & Pricing Publisher
                  </h2>
                  {hasUnsavedPricingChanges ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-0.5 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" />
                      Unsaved Changes ({pendingPricingDiffs.length})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-xs font-semibold text-[#047857] dark:text-[#34D399]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Live Pricing Sync Active
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  All three commercial tiers publish directly to the Public Landing Page and
                  in-app Plan & Billing screen. Every new workspace starts with a full-featured
                  free trial automatically.
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={handleResetPricingDefaults}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#D4D4D8] hover:text-[#09090B] dark:hover:text-white transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
                <button
                  type="button"
                  onClick={() => setShowPublishConfirmModal(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7] transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Publish Live Updates
                </button>
              </div>
            </div>

            {/* Global Trial & Geo-Billing Policy Bar */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4 sm:p-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-2">
                    <Globe className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      Global Trial & Geo-Billing Policy
                    </div>
                    <div className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                      <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        Nigeria: NGN (₦)
                      </span>{' '}
                      ·{' '}
                      <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        All Other Countries: USD ($) + USDT / USDC
                      </span>{' '}
                      (pegged 1:1 to USD)
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="block">
                    <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Free Trial Length (days)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={draftConfig.trialPolicy.trialDays}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          trialPolicy: {
                            ...prev.trialPolicy,
                            trialDays: Math.max(1, Number(e.target.value) || 30),
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-[11px] font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Overdue Grace (days)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={draftConfig.trialPolicy.gracePeriodDays}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          trialPolicy: {
                            ...prev.trialPolicy,
                            gracePeriodDays: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 cursor-pointer self-end">
                    <input
                      type="checkbox"
                      checked={draftConfig.acceptStablecoinsInternationally}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          acceptStablecoinsInternationally: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 rounded accent-[#2563EB]"
                    />
                    <span className="text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      USDT / USDC Intl
                    </span>
                  </label>

                  <label className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 cursor-pointer self-end">
                    <input
                      type="checkbox"
                      checked={!draftConfig.trialPolicy.requireCardUpfront}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({
                          ...prev,
                          trialPolicy: {
                            ...prev.trialPolicy,
                            requireCardUpfront: !e.target.checked,
                          },
                        }))
                      }
                      className="h-3.5 w-3.5 rounded accent-[#10B981]"
                    />
                    <span className="text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      No Card Upfront
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* 3-Column Commercial Plan Editor Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {draftConfig.plans.map((plan) => {
                const liveBullets = buildPlatformPlanFeatureBullets(plan);
                const annualNgnMonthlyEq = getAnnualMonthlyEquivalent(plan.annualPriceNgn);
                const annualUsdMonthlyEq = getAnnualMonthlyEquivalent(plan.annualPriceUsd);

                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border bg-white dark:bg-[#111113] flex flex-col overflow-hidden ${
                      plan.isRecommended
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/25'
                        : 'border-[#E4E4E7] dark:border-[#27272A]'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/60 dark:bg-[#18181B]/60">
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                          {plan.tierKey} Tier
                        </span>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold">
                          <input
                            type="checkbox"
                            checked={plan.isRecommended}
                            onChange={() => setRecommendedPlan(plan.id)}
                            className="h-3.5 w-3.5 rounded accent-[#2563EB]"
                          />
                          <span
                            className={
                              plan.isRecommended
                                ? 'text-[#2563EB] dark:text-[#60A5FA]'
                                : 'text-[#71717A]'
                            }
                          >
                            Recommended
                          </span>
                        </label>
                      </div>

                      <input
                        type="text"
                        value={plan.name}
                        onChange={(e) =>
                          updateDraftPlan(plan.id, (p) => ({ ...p, name: e.target.value }))
                        }
                        aria-label={`${plan.tierKey} plan name`}
                        className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-3 py-1.5 text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />

                      <textarea
                        rows={2}
                        value={plan.description}
                        onChange={(e) =>
                          updateDraftPlan(plan.id, (p) => ({ ...p, description: e.target.value }))
                        }
                        aria-label={`${plan.tierKey} description`}
                        className="mt-2 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA] focus:border-[#2563EB] focus:outline-none resize-none"
                      />
                    </div>

                    {/* Dual Currency Pricing Inputs */}
                    <div className="p-4 space-y-4 flex-1">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                            Dual-Currency Pricing
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateDraftPlan(plan.id, (p) => ({
                                ...p,
                                annualPriceNgn: calculateAnnualWith20PercentDiscount(
                                  p.monthlyPriceNgn
                                ),
                                annualPriceUsd: calculateAnnualWith20PercentDiscount(
                                  p.monthlyPriceUsd
                                ),
                              }))
                            }
                            className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                          >
                            Apply 20% Annual Discount
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {/* NGN Box */}
                          <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-2.5 space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                              Nigeria Local (₦)
                            </div>
                            <label className="block">
                              <span className="text-[10px] text-[#71717A]">Monthly (NGN)</span>
                              <input
                                type="number"
                                min={0}
                                value={plan.monthlyPriceNgn}
                                onChange={(e) =>
                                  updateDraftPlan(plan.id, (p) => ({
                                    ...p,
                                    monthlyPriceNgn: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="mt-0.5 w-full rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2 py-1 font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-[#71717A]">
                                Annual (₦{annualNgnMonthlyEq.toLocaleString('en-US')}/mo)
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={plan.annualPriceNgn}
                                onChange={(e) =>
                                  updateDraftPlan(plan.id, (p) => ({
                                    ...p,
                                    annualPriceNgn: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="mt-0.5 w-full rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2 py-1 font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                              />
                            </label>
                          </div>

                          {/* USD Box */}
                          <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-2.5 space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                              International ($)
                            </div>
                            <label className="block">
                              <span className="text-[10px] text-[#71717A]">Monthly (USD)</span>
                              <input
                                type="number"
                                min={0}
                                value={plan.monthlyPriceUsd}
                                onChange={(e) =>
                                  updateDraftPlan(plan.id, (p) => ({
                                    ...p,
                                    monthlyPriceUsd: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="mt-0.5 w-full rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2 py-1 font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[10px] text-[#71717A]">
                                Annual (${annualUsdMonthlyEq.toLocaleString('en-US')}/mo)
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={plan.annualPriceUsd}
                                onChange={(e) =>
                                  updateDraftPlan(plan.id, (p) => ({
                                    ...p,
                                    annualPriceUsd: Math.max(0, Number(e.target.value) || 0),
                                  }))
                                }
                                className="mt-0.5 w-full rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2 py-1 font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Quotas with Explicit Unlimited Checkboxes */}
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA] mb-2">
                          Usage Limits & Quotas
                        </div>
                        <div className="space-y-2">
                          {[
                            {
                              label: 'Max Branches',
                              value: plan.maxBranches,
                              unlimited: plan.unlimitedBranches,
                              onValue: (v: number) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, maxBranches: v })),
                              onUnlimited: (u: boolean) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, unlimitedBranches: u })),
                            },
                            {
                              label: 'Max Cashiers / Staff',
                              value: plan.maxCashiers,
                              unlimited: plan.unlimitedCashiers,
                              onValue: (v: number) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, maxCashiers: v })),
                              onUnlimited: (u: boolean) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, unlimitedCashiers: u })),
                            },
                            {
                              label: 'Max Catalog SKUs',
                              value: plan.maxSkus,
                              unlimited: plan.unlimitedSkus,
                              onValue: (v: number) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, maxSkus: v })),
                              onUnlimited: (u: boolean) =>
                                updateDraftPlan(plan.id, (p) => ({ ...p, unlimitedSkus: u })),
                            },
                          ].map((quota) => (
                            <div
                              key={quota.label}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-2.5 py-1.5"
                            >
                              <span className="text-xs font-medium text-[#52525B] dark:text-[#D4D4D8]">
                                {quota.label}
                              </span>
                              <div className="flex items-center gap-2">
                                {quota.unlimited ? (
                                  <span className="font-mono text-xs font-semibold text-[#10B981]">
                                    Unlimited
                                  </span>
                                ) : (
                                  <input
                                    type="number"
                                    min={1}
                                    value={quota.value}
                                    onChange={(e) =>
                                      quota.onValue(Math.max(1, Number(e.target.value) || 1))
                                    }
                                    className="w-20 rounded border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 text-right font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                                  />
                                )}
                                <label className="inline-flex items-center gap-1 cursor-pointer text-[11px] text-[#71717A]">
                                  <input
                                    type="checkbox"
                                    checked={quota.unlimited}
                                    onChange={(e) => quota.onUnlimited(e.target.checked)}
                                    className="h-3.5 w-3.5 rounded accent-[#2563EB]"
                                  />
                                  <span>Unlimited</span>
                                </label>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* v1.0 Plain-English Feature Toggles */}
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA] mb-2">
                          Included Capabilities
                        </div>
                        <div className="space-y-1.5">
                          {FEATURE_KEYS.map((featKey) => (
                            <label
                              key={featKey}
                              className="flex items-start gap-2 text-xs text-[#27272A] dark:text-[#D4D4D8] cursor-pointer py-0.5"
                            >
                              <input
                                type="checkbox"
                                checked={plan.features[featKey]}
                                onChange={(e) =>
                                  updateDraftPlan(plan.id, (p) => ({
                                    ...p,
                                    features: {
                                      ...p.features,
                                      [featKey]: e.target.checked,
                                    },
                                  }))
                                }
                                className="mt-0.5 h-3.5 w-3.5 rounded accent-[#09090B] dark:accent-[#2563EB]"
                              />
                              <span className="leading-snug">
                                {PLATFORM_FEATURE_LABELS[featKey]}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Live Public Card Preview Footer */}
                    <div className="border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                          Live Public Card Preview
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          ₦{plan.monthlyPriceNgn.toLocaleString('en-US')} / ${plan.monthlyPriceUsd}
                        </span>
                      </div>
                      <ul className="space-y-1">
                        {liveBullets.slice(0, 5).map((bullet) => (
                          <li
                            key={bullet}
                            className="flex items-start gap-1.5 text-[11px] text-[#52525B] dark:text-[#A1A1AA]"
                          >
                            <Check className="w-3 h-3 text-[#10B981] shrink-0 mt-0.5" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                        {liveBullets.length > 5 && (
                          <li className="text-[11px] font-medium text-[#71717A] pl-4">
                            +{liveBullets.length - 5} more included capabilities
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 2: RECEIVING PAYMENT WALLETS & BILLING RAILS                  */}
        {/* ================================================================= */}
        {activeTab === 'wallets_rails' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LEFT COLUMN: NIGERIA BILLING RAILS (NGN) */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#52525B] dark:text-[#A1A1AA]">
                    NGN · Local Billing
                  </span>
                  <h2 className="mt-2 text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Nigeria Billing Rails (NGN ₦)
                  </h2>
                  <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Automatically shown to workspaces registered in Nigeria (NG).
                  </p>
                </div>
              </div>

              {/* Active Rail Selector */}
              <div>
                <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-2">
                  Primary NGN Payment Rail
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'paystack', label: 'Paystack' },
                      { id: 'monnify', label: 'Monnify' },
                      { id: 'bank_transfer', label: 'Direct Bank' },
                    ] as Array<{ id: NigeriaLocalRail; label: string }>
                  ).map((rail) => {
                    const selected = ngDraft.activeRail === rail.id;
                    return (
                      <button
                        key={rail.id}
                        type="button"
                        onClick={() => setNgDraft((prev) => ({ ...prev, activeRail: rail.id }))}
                        className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                            : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                        }`}
                      >
                        {rail.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* NGN Receiving Bank Account */}
              <div className="space-y-3 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
                <div className="text-xs font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Official NGN Receiving Bank Account
                </div>

                <label className="block">
                  <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Bank Name
                  </span>
                  <input
                    type="text"
                    value={ngDraft.bankName}
                    onChange={(e) => setNgDraft((prev) => ({ ...prev, bankName: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-sm text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Account Number (NUBAN)
                    </span>
                    <input
                      type="text"
                      value={ngDraft.accountNumber}
                      onChange={(e) =>
                        setNgDraft((prev) => ({
                          ...prev,
                          accountNumber: e.target.value.replace(/[^0-9]/g, '').slice(0, 10),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                      Account Name
                    </span>
                    <input
                      type="text"
                      value={ngDraft.accountName}
                      onChange={(e) =>
                        setNgDraft((prev) => ({ ...prev, accountName: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-sm text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="flex items-center justify-between rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      Auto-verify instant gateway transfers
                    </div>
                    <div className="text-[11px] text-[#71717A]">
                      Direct manual transfers still enter the Payment Queue for review.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={ngDraft.autoVerifyWebhooks}
                    onChange={(e) =>
                      setNgDraft((prev) => ({ ...prev, autoVerifyWebhooks: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-[#10B981]"
                  />
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSaveNigeriaRails}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7] transition-colors"
                >
                  Save Nigeria Billing Rails
                </button>
              </div>
            </div>

            {/* RIGHT COLUMN: INTERNATIONAL USD CARD + STABLECOIN WALLETS */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#52525B] dark:text-[#A1A1AA]">
                    USD · International Billing
                  </span>
                  <h2 className="mt-2 text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    USD Card & Stablecoin Receiving Wallets
                  </h2>
                  <p className="mt-0.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Shown automatically to all non-Nigeria workspaces. Active wallets appear live
                    inside merchant checkout.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddWalletModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-3 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7] shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Wallet
                </button>
              </div>

              {/* USD Card Toggle */}
              <label className="flex items-center justify-between rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3.5 py-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <CreditCard className="w-4 h-4 text-[#2563EB]" />
                  <div>
                    <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      International USD Card Payments (Stripe)
                    </div>
                    <div className="text-[11px] text-[#71717A]">
                      Visa, Mastercard & American Express billed in USD.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={usdCardDraft}
                  onChange={(e) => handleToggleUsdCard(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#2563EB]"
                />
              </label>

              {/* Calm Security Notice Banner */}
              <div className="flex items-start gap-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3.5 py-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#09090B] dark:text-[#FAFAFA]">
                    Public receiving addresses only.
                  </strong>{' '}
                  Never enter private keys or seed phrases. Every wallet edit requires
                  confirmation and is recorded in the Admin Audit Log.
                </span>
              </div>

              {/* Stablecoin Wallets List */}
              <div className="space-y-2.5">
                {platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets.map(
                  (wallet) => (
                    <div
                      key={wallet.id}
                      className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                            {wallet.asset}
                          </span>
                          <span className="rounded border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#111113] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                            {wallet.network}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              wallet.active
                                ? 'bg-[#10B981]/10 text-[#047857] dark:text-[#34D399]'
                                : 'bg-[#E4E4E7] dark:bg-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                wallet.active ? 'bg-[#10B981]' : 'bg-[#71717A]'
                              }`}
                            />
                            {wallet.active ? 'Active in Checkout' : 'Paused'}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center gap-2">
                          <code className="font-mono text-xs text-[#27272A] dark:text-[#D4D4D8] truncate">
                            {maskWalletAddress(wallet.walletAddress)}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(wallet.id, wallet.walletAddress)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                          >
                            {copiedId === wallet.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#10B981]" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>

                        <div className="mt-1 text-[10px] text-[#71717A]">
                          Updated {formatDateTimeShort(wallet.lastUpdatedAt)} by {wallet.updatedBy}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleWalletActive(wallet)}
                          className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2.5 py-1.5 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-[#27272A]"
                        >
                          {wallet.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditWalletModal(wallet)}
                          aria-label={`Edit ${wallet.asset} ${wallet.network} wallet`}
                          className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] p-1.5 text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWallet(wallet)}
                          aria-label={`Delete ${wallet.asset} ${wallet.network} wallet`}
                          className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] p-1.5 text-[#E11D48] hover:bg-[#E11D48]/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                )}

                {platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets
                  .length === 0 && (
                  <div className="rounded-lg border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-6 text-center text-xs text-[#71717A]">
                    No receiving wallets configured yet. Click <strong>Add Wallet</strong> to add
                    USDT or USDC settlement addresses.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 3: SUBSCRIPTION & PAYMENT QUEUE                               */}
        {/* ================================================================= */}
        {activeTab === 'payment_queue' && (
          <div className="space-y-6">
            {/* 4-Card KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Monthly Revenue — NGN
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  ₦{queueKpis.monthlyNgn.toLocaleString('en-US')}
                </div>
                <div className="mt-1 text-[11px] text-[#10B981] font-medium">
                  Active Nigeria workspaces + verified NGN
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Monthly Revenue — USD / Stablecoin
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  ${queueKpis.monthlyUsd.toLocaleString('en-US')}
                </div>
                <div className="mt-1 text-[11px] text-[#2563EB] font-medium">
                  Verified USD Card, USDT & USDC receipts
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Pending Manual / Crypto Verifications
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#2563EB]">
                  {queueKpis.pendingCount}
                </div>
                <div className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  Awaiting TxHash or NGN bank confirmation
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Trials Expiring in 72h
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#E11D48]">
                  {queueKpis.expiringSoonCount}
                </div>
                <div className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  Extend or follow up in Tenant Directory
                </div>
              </div>
            </div>

            {/* Verification Queue Table */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
              <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(['all', 'pending', 'verified', 'rejected'] as const).map((statusKey) => (
                    <button
                      key={statusKey}
                      type="button"
                      onClick={() => setQueueFilter(statusKey)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                        queueFilter === statusKey
                          ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                      }`}
                    >
                      {statusKey}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Search business, TxHash, or email..."
                    className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] pl-8 pr-3 py-1.5 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                      <th className="py-3 px-4">Business & Submitter</th>
                      <th className="py-3 px-4">Plan & Cycle</th>
                      <th className="py-3 px-4">Amount & Rail</th>
                      <th className="py-3 px-4">TxHash / Reference</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                    {filteredQueue.map((item) => {
                      const isCrypto =
                        item.paymentRail === 'usdt_crypto' || item.paymentRail === 'usdc_crypto';
                      const explorerUrl = isCrypto
                        ? getBlockExplorerTxUrl(item.network, item.txHashOrRef)
                        : null;

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/60"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {item.businessName}
                            </div>
                            <div className="text-[11px] text-[#71717A]">
                              {item.countryCode} · {item.senderNameOrEmail}
                            </div>
                            <div className="text-[10px] text-[#71717A]">
                              {formatDateTimeShort(item.submittedAt)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                              {item.planName}
                            </div>
                            <div className="text-[11px] capitalize text-[#71717A]">
                              {item.billingCycle}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {item.currency === 'NGN'
                                ? `₦${item.amount.toLocaleString('en-US')}`
                                : `$${item.amount.toLocaleString('en-US')}`}
                            </div>
                            <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                              {isCrypto
                                ? `${item.stablecoinAsset} · ${item.network}`
                                : item.paymentRail === 'ngn_bank_transfer'
                                ? 'NGN Bank Transfer'
                                : item.paymentRail === 'usd_card'
                                ? 'USD Card'
                                : 'NGN Paystack'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5">
                              <code className="rounded bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] px-2 py-0.5 font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]">
                                {item.txHashOrRef.length > 22
                                  ? `${item.txHashOrRef.slice(0, 10)}···${item.txHashOrRef.slice(-8)}`
                                  : item.txHashOrRef}
                              </code>
                              <button
                                type="button"
                                onClick={() => copyText(item.id, item.txHashOrRef)}
                                title="Copy reference"
                                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
                              >
                                {copiedId === item.id ? (
                                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {explorerUrl && (
                                <a
                                  href={explorerUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Inspect on block explorer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                                >
                                  Explorer
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {item.status === 'pending' && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA]">
                                <Clock className="w-3 h-3" />
                                Pending Review
                              </span>
                            )}
                            {item.status === 'verified' && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-semibold text-[#047857] dark:text-[#34D399]">
                                <CheckCircle2 className="w-3 h-3" />
                                Verified & Active
                              </span>
                            )}
                            {item.status === 'rejected' && (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#E11D48]/30 bg-[#E11D48]/10 px-2 py-0.5 text-[11px] font-semibold text-[#E11D48]">
                                  <AlertCircle className="w-3 h-3" />
                                  Rejected
                                </span>
                                {item.rejectionReason && (
                                  <div className="mt-1 text-[10px] text-[#E11D48] max-w-[200px]">
                                    {item.rejectionReason}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {item.status === 'pending' ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => verifySubscriptionPayment(item.id)}
                                  className="rounded-lg bg-[#10B981] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#059669] transition-colors"
                                >
                                  Verify & Activate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModalItem(item);
                                    setRejectReason('');
                                  }}
                                  className="rounded-lg border border-[#E11D48]/40 px-2.5 py-1.5 text-[11px] font-semibold text-[#E11D48] hover:bg-[#E11D48]/10 transition-colors"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#71717A]">
                                {item.reviewedBy ? `By ${item.reviewedBy}` : 'Reviewed'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {filteredQueue.length === 0 && (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-xs text-[#71717A]"
                        >
                          No payment submissions match this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 4: TENANT DIRECTORY & LIFECYCLE MANAGEMENT                    */}
        {/* ================================================================= */}
        {activeTab === 'merchants' && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
            <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Tenant Directory & Lifecycle Controls
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Extend trials, comp plans, inspect workspaces read-only, or soft-suspend
                  overdue accounts without deleting merchant records.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={tenantSearch}
                  onChange={(e) => setTenantSearch(e.target.value)}
                  placeholder="Search business, owner, or country..."
                  className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] pl-8 pr-3 py-1.5 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                    <th className="py-3 px-4">Business Name</th>
                    <th className="py-3 px-4">Country & Billing Rail</th>
                    <th className="py-3 px-4">Workspace Mode</th>
                    <th className="py-3 px-4">Plan & Status</th>
                    <th className="py-3 px-4">Branches / Cashiers</th>
                    <th className="py-3 px-4">Trial / Renewal</th>
                    <th className="py-3 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                  {enrichedTenants.map(({ tenant, countryCode, region, workspaceMode }) => (
                    <tr
                      key={tenant.id}
                      className="hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/60"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {tenant.businessName}
                        </div>
                        <div className="text-[11px] text-[#71717A]">{tenant.ownerName}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {countryCode} · {region === 'nigeria' ? 'NGN (₦)' : 'USD ($) + Crypto'}
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          {region === 'nigeria' ? 'Paystack / NGN Bank' : 'USD Card / USDT / USDC'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 text-[11px] font-medium text-[#27272A] dark:text-[#D4D4D8]">
                          {workspaceMode === 'b2b_invoicing_only'
                            ? 'B2B Invoicing Only'
                            : workspaceMode === 'retail_pos_only'
                            ? 'Retail POS Only'
                            : 'Full TradeOS'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {tenant.subscriptionTier}
                        </div>
                        <span
                          className={`mt-0.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            tenant.status === 'Active'
                              ? 'bg-[#10B981]/10 text-[#047857] dark:text-[#34D399]'
                              : tenant.status === 'Suspended' || tenant.status === 'Past Due'
                              ? 'bg-[#E11D48]/10 text-[#E11D48]'
                              : 'bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA]'
                          }`}
                        >
                          {tenant.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#09090B] dark:text-[#FAFAFA]">
                        {tenant.branchesCount || 1} / {tenant.terminalsCount || 1}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                        {formatDateOnly(tenant.renewalDate || tenant.joinedDate)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                          <button
                            type="button"
                            onClick={() => superAdminExtendTenantTrial(tenant.id, 7)}
                            className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2 py-1 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-[#27272A]"
                            title="Extend trial by 7 days"
                          >
                            +7d
                          </button>
                          <button
                            type="button"
                            onClick={() => superAdminExtendTenantTrial(tenant.id, 14)}
                            className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2 py-1 text-[11px] font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-[#27272A]"
                            title="Extend trial by 14 days"
                          >
                            +14d
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCompPlanTenant(tenant);
                              setCompSelectedTier(tenant.subscriptionTier);
                              setCompBillingCycle('Monthly');
                            }}
                            className="rounded-md border border-[#2563EB]/40 px-2 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/10"
                          >
                            Plan
                          </button>
                          <button
                            type="button"
                            onClick={() => superAdminToggleTenantSuspension(tenant.id)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                              tenant.status === 'Suspended'
                                ? 'border-[#10B981]/40 text-[#047857] dark:text-[#34D399] hover:bg-[#10B981]/10'
                                : 'border-[#E11D48]/40 text-[#E11D48] hover:bg-[#E11D48]/10'
                            }`}
                          >
                            {tenant.status === 'Suspended' ? (
                              <>
                                <Unlock className="w-3 h-3" />
                                Restore
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3" />
                                Suspend
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSupportViewTenant(tenant)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2 py-1 text-[11px] font-semibold text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white"
                            title="Open Read-Only Support View"
                          >
                            <Eye className="w-3 h-3" />
                            Inspect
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

        {/* ================================================================= */}
        {/* TAB 5: PLATFORM ANNOUNCEMENTS & IMMUTABLE ADMIN AUDIT LOG         */}
        {/* ================================================================= */}
        {activeTab === 'announcements_audit' && (
          <div className="space-y-6">
            {/* Global Merchant Announcement Banner Card */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Global Merchant Announcement Banner
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Publish maintenance windows, regulatory tax updates, or release notes across
                    merchant dashboards.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={announcementDraft.enabled}
                    onChange={(e) =>
                      setAnnouncementDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-[#10B981]"
                  />
                  <span className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {announcementDraft.enabled ? 'Visible to Merchants' : 'Hidden'}
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Notice Title
                  </span>
                  <input
                    type="text"
                    value={announcementDraft.title}
                    onChange={(e) =>
                      setAnnouncementDraft((prev) => ({ ...prev, title: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Notice Tone
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    {(['info', 'success', 'alert'] as const).map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setAnnouncementDraft((prev) => ({ ...prev, tone }))}
                        className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize ${
                          announcementDraft.tone === tone
                            ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                            : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA]'
                        }`}
                      >
                        {tone === 'info'
                          ? 'Info (Cobalt)'
                          : tone === 'success'
                          ? 'Release (Mint)'
                          : 'Urgent (Crimson)'}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Message
                </span>
                <textarea
                  rows={2}
                  value={announcementDraft.message}
                  onChange={(e) =>
                    setAnnouncementDraft((prev) => ({ ...prev, message: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-[#71717A]">
                  Last updated {formatDateTimeShort(platformBillingConfig.announcement.updatedAt)}
                </span>
                <button
                  type="button"
                  onClick={() => updatePlatformAnnouncement(announcementDraft)}
                  className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7]"
                >
                  Save Announcement
                </button>
              </div>
            </div>

            {/* Immutable Admin Audit Log */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
              <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#2563EB]" />
                  <div>
                    <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Immutable Admin Audit Log
                    </h2>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                      Chronological record of every price publish, wallet edit, payment approval,
                      and tenant action.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#71717A]">
                  {adminAuditLog.length} entries
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Admin User</th>
                      <th className="py-3 px-4">Action Type</th>
                      <th className="py-3 px-4">Summary & Before → After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                    {adminAuditLog.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 px-4 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA] whitespace-nowrap">
                          {formatDateTimeShort(entry.timestamp)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[#09090B] dark:text-[#FAFAFA] whitespace-nowrap">
                          {entry.adminUser}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="rounded border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#27272A] dark:text-[#D4D4D8]">
                            {entry.actionType.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#09090B] dark:text-[#FAFAFA]">
                            {entry.summary}
                          </div>
                          {(entry.beforeSummary || entry.afterSummary) && (
                            <div className="mt-1 font-mono text-[11px] text-[#71717A]">
                              <span>{entry.beforeSummary || '—'}</span>
                              <span className="mx-1.5 text-[#2563EB]">→</span>
                              <span className="text-[#09090B] dark:text-[#D4D4D8]">
                                {entry.afterSummary || '—'}
                              </span>
                            </div>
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

        {/* ================================================================= */}
        {/* TAB 6: PARTNER AGENTS & PAYOUTS                                   */}
        {/* ================================================================= */}
        {activeTab === 'commissions_payouts' && (
          <div className="space-y-5">
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Sales Partner Directory & Commission Payouts
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Track verified referral partners and settle approved commission batches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => approveBatchAgentPayouts()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7]"
              >
                Approve Pending Payouts
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] text-xs font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Active Field Partners ({salesAgents.length})
                </div>
                <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                  {salesAgents.map((agent) => (
                    <div key={agent.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {agent.fullName}
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          Code: <span className="font-mono font-semibold">{agent.referralCode}</span>{' '}
                          · {agent.bankName}
                        </div>
                      </div>
                      <span className="rounded border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2 py-0.5 font-mono text-[11px] font-semibold">
                        {agent.tier}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] text-xs font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Recent Commissions ({agentCommissions.length})
                </div>
                <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                  {agentCommissions.slice(0, 8).map((comm) => (
                    <div key={comm.id} className="p-4 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {comm.storeName}
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          {comm.subscriptionTier} · {comm.revenueType}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          ₦{comm.commissionEarned.toLocaleString('en-US')}
                        </div>
                        <span
                          className={`text-[10px] font-semibold capitalize ${
                            comm.payoutStatus === 'paid_out' ? 'text-[#10B981]' : 'text-[#2563EB]'
                          }`}
                        >
                          {comm.payoutStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 7: SUPPORT & TICKETING QUEUE                                  */}
        {/* ================================================================= */}
        {activeTab === 'support_tickets' && (
          <div className="space-y-6">
            {/* Top 4-Card KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Open Tickets
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {supportKpis.openCount}
                </div>
                <div className="mt-1 text-[11px] text-[#2563EB] font-medium">
                  Open &amp; in-progress requests
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Urgent / Billing Issues
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#E11D48]">
                  {supportKpis.urgentOrBillingCount}
                </div>
                <div className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  Priority onboarding &amp; payment help
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Waiting on Customer
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {supportKpis.waitingOnCustomerCount}
                </div>
                <div className="mt-1 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  Awaiting follow-up reply
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  Resolved (7d)
                </div>
                <div className="mt-2 font-mono text-2xl font-bold text-[#10B981]">
                  {supportKpis.resolved7dCount}
                </div>
                <div className="mt-1 text-[11px] text-[#10B981] font-medium">
                  Closed within past 7 days
                </div>
              </div>
            </div>

            {/* Collapsible Channel Settings Bar */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
              <button
                type="button"
                data-testid="toggle-support-channel-settings-btn"
                onClick={() => setChannelSettingsOpen((o) => !o)}
                className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Support Channel Settings
                  </span>
                  <span className="font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                    {supportChannelsConfig.supportEmail} · {supportChannelsConfig.whatsappSupportNumber} ·{' '}
                    {supportChannelsConfig.statusIndicator}
                  </span>
                </div>
                {channelSettingsOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#71717A] shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#71717A] shrink-0" />
                )}
              </button>

              {channelSettingsOpen && (
                <div className="p-5 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="block">
                      <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        Support Email
                      </span>
                      <input
                        type="email"
                        value={supportChannelDraft.supportEmail}
                        onChange={(e) =>
                          setSupportChannelDraft((prev) => ({
                            ...prev,
                            supportEmail: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        WhatsApp Support Number
                      </span>
                      <input
                        type="text"
                        value={supportChannelDraft.whatsappSupportNumber}
                        onChange={(e) =>
                          setSupportChannelDraft((prev) => ({
                            ...prev,
                            whatsappSupportNumber: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                        SLA Response Text
                      </span>
                      <input
                        type="text"
                        value={supportChannelDraft.responseSlaLabel}
                        onChange={(e) =>
                          setSupportChannelDraft((prev) => ({
                            ...prev,
                            responseSlaLabel: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={supportChannelDraft.whatsappEnabled}
                          onChange={(e) =>
                            setSupportChannelDraft((prev) => ({
                              ...prev,
                              whatsappEnabled: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded accent-[#10B981]"
                        />
                        <span>Show WhatsApp Priority Desk publicly &amp; in-app</span>
                      </label>

                      <label className="inline-flex items-center gap-2 text-xs font-medium">
                        <span className="text-[#52525B] dark:text-[#A1A1AA]">System Status:</span>
                        <select
                          value={supportChannelDraft.statusIndicator}
                          onChange={(e) =>
                            setSupportChannelDraft((prev) => ({
                              ...prev,
                              statusIndicator: e.target.value as SupportSystemStatus,
                            }))
                          }
                          className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                        >
                          <option value="All Systems Operational">All Systems Operational</option>
                          <option value="Scheduled Maintenance">Scheduled Maintenance</option>
                        </select>
                      </label>
                    </div>

                    <button
                      type="button"
                      data-testid="save-support-channel-settings-btn"
                      onClick={() => updateSupportChannelsConfig(supportChannelDraft)}
                      className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:opacity-90 cursor-pointer shrink-0"
                    >
                      Save Support Channel Settings
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Filterable Ticket Queue Table */}
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
              <div className="p-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'Open', 'In Progress', 'Waiting on Reply', 'Resolved'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTicketStatusFilter(st)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          ticketStatusFilter === st
                            ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                            : 'bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                        }`}
                      >
                        {st === 'all' ? 'All' : st}
                      </button>
                    )
                  )}

                  <select
                    aria-label="Filter by ticket source"
                    value={ticketSourceFilter}
                    onChange={(e) =>
                      setTicketSourceFilter(
                        e.target.value as 'all' | 'homepage' | 'in_app_merchant'
                      )
                    }
                    className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="all">All Sources</option>
                    <option value="homepage">Homepage</option>
                    <option value="in_app_merchant">In-App Merchant</option>
                  </select>
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder="Search Ticket ID, email, business..."
                    className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] pl-8 pr-3 py-1.5 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                      <th className="py-3 px-4">Ticket ID &amp; Source</th>
                      <th className="py-3 px-4">Requester &amp; Business</th>
                      <th className="py-3 px-4">Subject &amp; Category</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                    {filteredSupportTickets.map((t) => (
                      <tr
                        key={t.id}
                        data-testid={`support-ticket-row-${t.ticketCode}`}
                        onClick={() => {
                          setActiveSupportTicketId(t.id);
                          setAdminReplyText('');
                        }}
                        className="hover:bg-[#F7F7F5]/70 dark:hover:bg-[#18181B]/70 cursor-pointer"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                            {t.ticketCode}
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] font-semibold uppercase text-[#52525B] dark:text-[#A1A1AA]">
                            {t.source === 'homepage' ? 'HOMEPAGE LEAD' : 'ACTIVE MERCHANT'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                            {t.requesterName}
                          </div>
                          <div className="text-[11px] text-[#71717A]">
                            {t.requesterEmail}
                            {t.companyName ? ` · ${t.companyName}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                            {t.subject}
                          </div>
                          <div className="text-[11px] text-[#71717A]">
                            {t.category} · {t.messages.length} msg
                            {t.messages.length === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`font-mono text-[11px] font-bold ${
                              t.priority === 'Urgent'
                                ? 'text-[#E11D48]'
                                : t.priority === 'High'
                                ? 'text-[#2563EB]'
                                : 'text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          >
                            {t.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              t.status === 'Resolved'
                                ? 'text-[#10B981]'
                                : t.status === 'Waiting on Reply'
                                ? 'text-[#2563EB]'
                                : 'text-[#09090B] dark:text-[#FAFAFA]'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                          {formatDateTimeShort(t.updatedAt)}
                        </td>
                      </tr>
                    ))}

                    {filteredSupportTickets.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-xs text-[#71717A]">
                          No support tickets match the selected filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 8: SETTINGS / DIAGNOSTICS & PRODUCTION SANDBOX WIPE           */}
        {/* ================================================================= */}
        {activeTab === 'settings_diagnostics' && (
          <div data-testid="tradeos-admin-settings-panel" className="space-y-6">
            <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                  System Diagnostics · Clean Production State
                </span>
              </div>
              <h2 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Database Wipe &amp; Sandbox Fixture Controls
              </h2>
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] max-w-3xl leading-relaxed">
                New deployments initialize with zero sample merchants, zero dummy products, and zero simulated transactions so live businesses start with a clean ledger. Core platform configuration—including pricing plans, bank rails, exchange rates, role permissions, and double-entry chart of accounts—remains intact across purges.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
                {[
                  { label: 'Businesses', count: businesses.length },
                  { label: 'Products', count: products.length },
                  { label: 'POS Orders', count: orders.length },
                  { label: 'B2B Invoices', count: b2bInvoices.length },
                  { label: 'Ledger Rows', count: ledgerEntries.length },
                  { label: 'Staff Records', count: staffMembers.length },
                  { label: 'Webhooks', count: webhookEvents.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2.5"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                      {stat.label}
                    </div>
                    <div className="mt-0.5 font-mono text-base font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                      {stat.count}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {settingsSuccess && (
              <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-3 text-xs font-semibold text-[#047857] dark:text-[#34D399] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{settingsSuccess}</span>
              </div>
            )}

            {settingsError && (
              <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-4 py-3 text-xs font-semibold text-[#E11D48] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{settingsError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Control 1: Purge All Dummy / Sandbox Records */}
              <div className="rounded-xl border border-[#E11D48]/35 bg-white dark:bg-[#111113] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md border border-[#E11D48]/30 bg-[#E11D48]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                      Destructive Reset
                    </span>
                    <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                      {tenants.length} tenants · {businesses.length} workspaces
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Purge All Dummy / Sandbox Records
                  </h3>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    Clears all businesses, branches, SKUs, POS orders, B2B invoices, staff records, payroll runs, ledger entries, webhook events, and server database tables while preserving platform pricing, fee rules, and accounting codes.
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                  <button
                    type="button"
                    data-testid="tradeos-open-purge-modal-btn"
                    onClick={() => {
                      setSettingsError(null);
                      setSettingsSuccess(null);
                      setPurgeConfirmText('');
                      setPurgeModalOpen(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] hover:bg-rose-700 px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Purge All Dummy / Sandbox Records</span>
                  </button>
                </div>
              </div>

              {/* Control 2: Load Sample Sandbox Data (Optional) */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                      Optional QA Fixtures
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Load Sample Sandbox Data (Optional)
                  </h3>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                    Explicitly populates sample merchants, branches, SKU catalogs, POS orders, B2B invoices, and escrow fixtures for QA testing or guided walkthroughs. Never runs automatically on startup.
                  </p>
                  <label className="block pt-1">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#71717A] mb-1">
                      Super Admin Vault Passphrase
                    </span>
                    <input
                      type="password"
                      value={settingsVaultPasscode}
                      onChange={(e) => setSettingsVaultPasscode(e.target.value)}
                      placeholder="Enter 6+ char Super Admin Vault passphrase"
                      className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                  <button
                    type="button"
                    data-testid="tradeos-seed-sandbox-btn"
                    disabled={settingsBusy}
                    onClick={async () => {
                      setSettingsBusy(true);
                      setSettingsError(null);
                      setSettingsSuccess(null);
                      try {
                        const res = await loadSampleSandboxData(settingsVaultPasscode);
                        if (!res.ok) {
                          setSettingsError(res.error || 'Unable to load sample sandbox data.');
                        } else {
                          setSettingsSuccess(
                            'Loaded optional sample sandbox data across workspace and server store.'
                          );
                        }
                      } finally {
                        setSettingsBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white dark:text-[#09090B] transition cursor-pointer"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${settingsBusy ? 'animate-spin' : ''}`} />
                    <span>Load Sample Sandbox Data (Optional)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Cloud Database Connection Settings */}
            <div
              data-testid="superadmin-cloud-db-card"
              className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E4E4E7] dark:border-[#27272A] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                      <Database className="w-3 h-3" />
                      CLOUD PERSISTENCE &amp; INDEXEDDB SYNC
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase border ${
                        cloudSyncState.connectionStatus === 'connected'
                          ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#059669]'
                          : cloudSyncState.connectionStatus === 'offline' ||
                            cloudSyncState.connectionStatus === 'error'
                          ? 'bg-[#E11D48]/10 border-[#E11D48]/30 text-[#E11D48]'
                          : 'bg-[#2563EB]/10 border-[#2563EB]/30 text-[#2563EB]'
                      }`}
                    >
                      {cloudSyncState.connectionStatus === 'connected'
                        ? 'CONNECTED'
                        : cloudSyncState.connectionStatus === 'offline'
                        ? 'OFFLINE'
                        : cloudSyncState.connectionStatus === 'error'
                        ? 'SYNC ERROR'
                        : 'LOCAL INDEXEDDB CACHE'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1.5">
                    Cloud Database Connection Settings
                  </h3>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                    Unified multi-backend DatabaseAdapter supporting Supabase PostgreSQL, Firebase Cloud Firestore, and Google Cloud SQL (HTTPS Bridge) with IndexedDB read-only catalog cache &amp; receipt-only offline outbox.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Select active cloud backend"
                    data-testid="superadmin-backend-selector"
                    value={selectedBackend}
                    onChange={(e) => {
                      const next = e.target.value as CloudBackendType;
                      setSelectedBackend(next);
                      setPreferredCloudBackend(next);
                    }}
                    className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-2.5 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="supabase">Supabase PostgreSQL</option>
                    <option value="firestore">Firebase / Cloud Firestore</option>
                    <option value="cloud_sql">Google Cloud SQL (HTTPS)</option>
                  </select>
                  <button
                    type="button"
                    data-testid="superadmin-test-cloud-btn"
                    disabled={cloudSyncBusy}
                    onClick={async () => {
                      setCloudSyncBusy(true);
                      try {
                        const [res, report] = await Promise.all([
                          runCloudConnectionDiagnostic(),
                          runMultiBackendDiagnostics(),
                        ]);
                        setMultiBackendReport(report);
                        setCloudDiagnosticResult({
                          ok: res.ok,
                          message: res.message,
                          latencyMs: res.latencyMs,
                        });
                      } finally {
                        setCloudSyncBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] hover:bg-zinc-200/70 px-3.5 py-2 text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer disabled:opacity-50"
                  >
                    <Database className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Test All Backends</span>
                  </button>
                  <button
                    type="button"
                    data-testid="superadmin-cloud-sync-now-btn"
                    disabled={cloudSyncBusy || !cloudSyncState.isOnline}
                    onClick={async () => {
                      setCloudSyncBusy(true);
                      try {
                        const res = await triggerCloudSyncNow();
                        setCloudDiagnosticResult({
                          ok: !res.error,
                          message:
                            res.error ||
                            `Synced ${res.flushedCount} queued mutation(s) and pulled ${res.pulledCount} product record(s).`,
                          latencyMs: 0,
                        });
                      } finally {
                        setCloudSyncBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 px-3.5 py-2 text-xs font-bold text-white dark:text-[#09090B] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncBusy ? 'animate-spin' : ''}`} />
                    <span>Sync Now</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Active Provider</div>
                  <div className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1">
                    {cloudSyncState.providerLabel}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Network State</div>
                  <div
                    className={`text-xs font-bold mt-1 ${
                      cloudSyncState.isOnline ? 'text-[#10B981]' : 'text-[#E11D48]'
                    }`}
                  >
                    {cloudSyncState.isOnline ? 'Online' : 'Offline Mode'}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Pending Queue</div>
                  <div className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1 tabular-nums">
                    {cloudSyncState.pendingCount} mutation(s)
                  </div>
                </div>
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Last Synced</div>
                  <div className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1">
                    {cloudSyncState.lastSyncedAt
                      ? new Date(cloudSyncState.lastSyncedAt).toLocaleTimeString()
                      : 'Not synced yet'}
                  </div>
                </div>
              </div>

              {(() => {
                const envDiag = getSupabaseEnvDiagnostics();
                return (
                  <div
                    data-testid="superadmin-supabase-env-diagnostics"
                    className="grid grid-cols-1 sm:grid-cols-4 gap-3"
                  >
                    <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">VITE_SUPABASE_URL</div>
                      <div
                        className={`font-mono text-xs font-bold mt-1 ${
                          envDiag.urlLoaded ? 'text-[#10B981]' : 'text-[#E11D48]'
                        }`}
                      >
                        {envDiag.urlLoaded ? 'Loaded' : 'Missing'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">VITE_SUPABASE_ANON_KEY</div>
                      <div
                        className={`font-mono text-xs font-bold mt-1 ${
                          envDiag.anonKeyLoaded ? 'text-[#10B981]' : 'text-[#E11D48]'
                        }`}
                      >
                        {envDiag.anonKeyLoaded ? 'Loaded' : 'Missing'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">Active Business ID</div>
                      <div className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1 truncate">
                        {activeBusinessId}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3">
                      <div className="text-[10px] font-mono uppercase text-zinc-500">Synced Products</div>
                      <div className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1 tabular-nums">
                        {products.length} item(s)
                      </div>
                    </div>
                  </div>
                );
              })()}

              {cloudDiagnosticResult && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 ${
                    cloudDiagnosticResult.ok
                      ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#059669]'
                      : 'bg-[#E11D48]/10 border-[#E11D48]/30 text-[#E11D48]'
                  }`}
                >
                  <span>{cloudDiagnosticResult.message}</span>
                  {cloudDiagnosticResult.latencyMs > 0 && (
                    <span className="font-mono text-[11px] shrink-0">
                      {cloudDiagnosticResult.latencyMs}ms
                    </span>
                  )}
                </div>
              )}
              {multiBackendReport && (
                <div
                  data-testid="superadmin-multi-backend-report"
                  className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1"
                >
                  {multiBackendReport.backends.map((b) => (
                    <div
                      key={b.backend}
                      className={`rounded-xl border p-3.5 space-y-1.5 ${
                        b.connected
                          ? 'bg-[#10B981]/[0.06] border-[#10B981]/30'
                          : b.configured
                          ? 'bg-amber-50 border-amber-200'
                          : 'bg-[#F7F7F5] dark:bg-[#18181B] border-[#E4E4E7] dark:border-[#27272A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          {b.label}
                        </span>
                        <span
                          className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            b.connected
                              ? 'bg-[#10B981]/15 text-[#059669]'
                              : b.configured
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-zinc-200/80 text-zinc-600'
                          }`}
                        >
                          {b.connected ? 'LIVE' : b.configured ? 'CONFIGURED' : 'NOT CONFIGURED'}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-snug">
                        {b.message}
                      </div>
                      {b.latencyMs > 0 && (
                        <div className="font-mono text-[10px] text-zinc-500">{b.latencyMs}ms</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Security & Production Readiness (PostgreSQL Schema/RPC, Firestore Rules & RLS) */}
            <div
              data-testid="superadmin-security-readiness-card"
              className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-4"
            >
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#059669]">
                  <ShieldCheck className="w-3 h-3" />
                  CLOUD SCHEMA, ATOMIC RPC &amp; TENANT SECURITY TEMPLATES
                </span>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1.5">
                  Database Schemas, Atomic Checkout RPC &amp; Security Rules
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                  Copy embedded SQL (Supabase PostgreSQL &amp; Cloud SQL) or Firebase Firestore Rules enforcing strict tenant isolation and idempotent record_pos_sale checkout.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      postgresql_schema_and_rpc.sql
                    </span>
                    <button
                      type="button"
                      data-testid="copy-postgres-schema-btn"
                      onClick={() => copyText('postgres-master-sql', POSTGRES_MASTER_SCHEMA_AND_RPC_SQL)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                    >
                      {copiedId === 'postgres-master-sql' ? (
                        <>
                          <Check className="w-3 h-3 text-[#10B981]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy SQL</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 font-mono text-[10.5px] text-zinc-700 dark:text-zinc-300 overflow-x-auto max-h-56 leading-relaxed">
                    {POSTGRES_MASTER_SCHEMA_AND_RPC_SQL}
                  </pre>
                </div>

                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] overflow-hidden">
                  <div className="px-3.5 py-2 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
                    <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      firestore.rules
                    </span>
                    <button
                      type="button"
                      data-testid="copy-firestore-rules-btn"
                      onClick={() => copyText('firestore-rules', FIRESTORE_RULES_TEMPLATE)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                    >
                      {copiedId === 'firestore-rules' ? (
                        <>
                          <Check className="w-3 h-3 text-[#10B981]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Rules</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 font-mono text-[10.5px] text-zinc-700 dark:text-zinc-300 overflow-x-auto max-h-56 leading-relaxed">
                    {FIRESTORE_RULES_TEMPLATE}
                  </pre>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] overflow-hidden">
                <div className="px-3.5 py-2 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    supabase_rls.sql
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText('supabase-rls', SUPABASE_RLS_SQL_TEMPLATE)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] cursor-pointer"
                  >
                    {copiedId === 'supabase-rls' ? (
                      <>
                        <Check className="w-3 h-3 text-[#10B981]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy SQL</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-3 font-mono text-[10.5px] text-zinc-700 dark:text-zinc-300 overflow-x-auto max-h-48 leading-relaxed">
                  {SUPABASE_RLS_SQL_TEMPLATE}
                </pre>
              </div>
            </div>

            <MbiteStorefrontConnectionCard mode="superadmin" />
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB 9: TEAM & ADMIN ACCESS (MASTER SECURITY + INTERNAL RBAC)      */}
        {/* ================================================================= */}
        {activeTab === 'team_admin_access' &&
          canInternalRoleAccessTab(currentInternalRole, 'team_admin_access') && (
            <div data-testid="team-admin-access-panel" className="space-y-6">
              {/* Revealed Recovery Code Banner */}
              {revealedMasterRecoveryCode && (
                <div
                  data-testid="master-recovery-code-display"
                  className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase text-[#047857] dark:text-[#34D399]">
                        One-Time Master Recovery Key — Save Offline
                      </div>
                      <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] mt-0.5">
                        Keep this recovery code in a secure password manager
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText('master-recovery', revealedMasterRecoveryCode)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {copiedId === 'master-recovery' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Copied Key</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Recovery Key</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRevealedMasterRecoveryCode(null)}
                        className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 font-mono text-base font-bold tracking-wider text-[#09090B] select-all">
                    {revealedMasterRecoveryCode}
                  </div>
                </div>
              )}

              {/* One-Time Team Credential Invite Banner */}
              {ephemeralTeamInvite && (
                <div
                  data-testid="team-invite-banner"
                  className="rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.07] p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                        Team HQ Credential Invite Issued
                      </div>
                      <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        {ephemeralTeamInvite.fullName} · {ephemeralTeamInvite.roleLabel}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            'team-invite',
                            [
                              `MbiteOS Team HQ Access — ${ephemeralTeamInvite.fullName}`,
                              `Role: ${ephemeralTeamInvite.roleLabel}`,
                              `Sign-In URL: ${
                                typeof window !== 'undefined'
                                  ? `${window.location.origin}/admin/login`
                                  : '/admin/login'
                              }`,
                              `Email: ${ephemeralTeamInvite.email}`,
                              `Temporary Password: ${ephemeralTeamInvite.tempPassword}`,
                            ].join('\n')
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {copiedId === 'team-invite' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied Invite</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Team Credential Invite</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEphemeralTeamInvite(null)}
                        className="rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg bg-white border border-[#E4E4E7] px-3 py-2">
                      <span className="text-[10px] uppercase text-zinc-500 block">Team Email</span>
                      <span className="font-mono font-bold text-[#09090B]">
                        {ephemeralTeamInvite.email}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-[#E4E4E7] px-3 py-2">
                      <span className="text-[10px] uppercase text-zinc-500 block">
                        Temporary Password
                      </span>
                      <span className="font-mono font-bold text-[#09090B]">
                        {ephemeralTeamInvite.tempPassword}
                      </span>
                    </div>
                    <div className="rounded-lg bg-white border border-[#E4E4E7] px-3 py-2">
                      <span className="text-[10px] uppercase text-zinc-500 block">Portal URL</span>
                      <span className="font-mono font-bold text-[#2563EB]">/admin/login</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Master Admin Credentials & Team Assignment Summary Panel */}
              <div
                data-testid="master-admin-credentials-panel"
                className="rounded-xl border border-[#2563EB]/25 bg-white dark:bg-[#111113] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#09090B] text-white px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase">
                      MASTER_SUPER_ADMIN
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#047857]">
                      Cloud-Synced Across Devices
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Master Admin Credentials &amp; Team Assignment
                  </h2>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                    Primary Master account:{' '}
                    <code className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      {MASTER_SUPER_ADMIN_EMAIL}
                    </code>{' '}
                    · Sign-In Portal:{' '}
                    <code className="font-mono text-[#2563EB]">/admin/login</code> · Custom-domain
                    emails added below authenticate immediately from any device.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="copy-master-login-details-btn"
                    onClick={() =>
                      copyText(
                        'master-details',
                        [
                          'MbiteOS Master Super Admin (TEAM HQ)',
                          `Portal URL: ${
                            typeof window !== 'undefined'
                              ? `${window.location.origin}/admin/login`
                              : '/admin/login'
                          }`,
                          `Master Email: ${MASTER_SUPER_ADMIN_EMAIL}`,
                          'Role: MASTER_SUPER_ADMIN',
                          'Password & Recovery Code: Stored securely as salted SHA-256 hashes in Cloud DB.',
                        ].join('\n')
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-100 px-3 py-2 text-xs font-semibold text-[#09090B] cursor-pointer"
                  >
                    {copiedId === 'master-details' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Copied Master Info</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Copy Master Portal Info</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTeamMember(null);
                      setTeamFormName('');
                      setTeamFormEmail('');
                      setTeamFormRole('operations_disputes');
                      setTeamFormPassword(generateInternalTeamPassword());
                      setTeamFormShowPassword(true);
                      setTeamFormError(null);
                      setTeamMemberModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Assign Team Login</span>
                  </button>
                </div>
              </div>

              {/* Card 1: Master Super Admin Security & Recovery */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#047857]">
                        Master Owner Protection
                      </span>
                      <h2 className="mt-2 text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        Update Your Team HQ Password
                      </h2>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
                        Signed in as{' '}
                        <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          {currentUser?.email || MASTER_SUPER_ADMIN_EMAIL}
                        </span>
                      </p>
                    </div>
                  </div>

                  {masterSelfError && (
                    <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs font-semibold text-[#E11D48]">
                      {masterSelfError}
                    </div>
                  )}
                  {masterSelfFeedback && (
                    <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-2 text-xs font-semibold text-[#047857]">
                      {masterSelfFeedback}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setMasterSelfError(null);
                      setMasterSelfFeedback(null);
                      if (masterSelfNewPw.length < 8) {
                        setMasterSelfError('Master password must be at least 8 characters long.');
                        return;
                      }
                      if (masterSelfNewPw !== masterSelfConfirmPw) {
                        setMasterSelfError('Passwords do not match.');
                        return;
                      }
                      const res = await completeFirstLoginMasterPasswordUpdate({
                        newPassword: masterSelfNewPw,
                        email: currentUser?.email,
                      });
                      if (!res.ok) {
                        setMasterSelfError(res.error || 'Could not update password.');
                        return;
                      }
                      if (res.recoveryCode) {
                        setRevealedMasterRecoveryCode(res.recoveryCode);
                        setHasRecoveryKeyConfigured(true);
                      }
                      setMasterSelfNewPw('');
                      setMasterSelfConfirmPw('');
                      setMasterSelfFeedback('Private Team HQ password updated securely.');
                    }}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="password"
                        minLength={8}
                        value={masterSelfNewPw}
                        onChange={(e) => setMasterSelfNewPw(e.target.value)}
                        placeholder="New password (8+ chars)"
                        className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs"
                        required
                      />
                      <input
                        type="password"
                        minLength={8}
                        value={masterSelfConfirmPw}
                        onChange={(e) => setMasterSelfConfirmPw(e.target.value)}
                        placeholder="Confirm new password"
                        className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Save New Password
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                        Master Recovery Key
                      </span>
                      <span
                        className={`font-mono text-[11px] font-bold ${
                          hasRecoveryKeyConfigured ? 'text-[#10B981]' : 'text-[#E11D48]'
                        }`}
                      >
                        {hasRecoveryKeyConfigured ? 'Recovery Key Active' : 'Not Generated Yet'}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Master Recovery Code Protection
                    </h2>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                      Master Super Admin{' '}
                      <code className="font-mono text-[#09090B] dark:text-[#FAFAFA]">
                        {MASTER_SUPER_ADMIN_EMAIL}
                      </code>{' '}
                      (and <code className="font-mono">{PRIMARY_MASTER_OWNER_EMAIL}</code>) can reset
                      Team HQ access anytime on <code className="font-mono">/admin/login</code> via{' '}
                      <strong>Forgot password?</strong> using the Master Recovery Code. Only a salted
                      SHA-256 hash is stored.
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
                    <button
                      type="button"
                      data-testid="rotate-master-recovery-btn"
                      onClick={async () => {
                        const res = await rotateMasterRecoveryCode();
                        if (res.ok && res.recoveryCode) {
                          setRevealedMasterRecoveryCode(res.recoveryCode);
                          setHasRecoveryKeyConfigured(true);
                        }
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>
                        {hasRecoveryKeyConfigured
                          ? 'Rotate Master Recovery Code'
                          : 'Generate Master Recovery Code'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Card 2: Internal Team Roster & RBAC */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Internal MbiteOS Team &amp; RBAC Credentials
                    </h2>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                      Provision Team HQ logins with strict role scopes for Super Admin, Operations &amp;
                      Disputes, Merchant Onboarding, and Finance &amp; Treasury.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="add-internal-team-btn"
                    onClick={() => {
                      setEditingTeamMember(null);
                      setTeamFormName('');
                      setTeamFormEmail('');
                      setTeamFormRole('operations_disputes');
                      setTeamFormPassword(generateInternalTeamPassword());
                      setTeamFormShowPassword(true);
                      setTeamFormError(null);
                      setTeamMemberModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Internal Team Member</span>
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] font-mono text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                        <th className="py-3 px-4">Team Member</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">RBAC Role</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Last Sign-In</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                      {internalTeamMembers.map((member) => {
                        const roleDef = INTERNAL_TEAM_ROLE_DEFINITIONS[member.role];
                        return (
                          <tr
                            key={member.id}
                            data-testid={`team-member-row-${member.email}`}
                            className="hover:bg-[#F7F7F5]/60 dark:hover:bg-[#18181B]/60"
                          >
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                                <span>{member.fullName}</span>
                                {member.isMaster && (
                                  <span className="rounded bg-[#09090B] px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                                    MASTER
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#71717A]">
                                {member.mustChangePassword
                                  ? 'Pending first-login password change'
                                  : 'Private password active'}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]">
                              {member.email}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#2563EB]">{roleDef.label}</div>
                              <div className="text-[11px] text-[#71717A] max-w-xs truncate">
                                {roleDef.description}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                  member.status === 'active'
                                    ? 'bg-[#10B981]/10 text-[#047857]'
                                    : 'bg-[#E11D48]/10 text-[#E11D48]'
                                }`}
                              >
                                {member.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-[#71717A] whitespace-nowrap">
                              {formatDateTimeShort(member.lastLoginAt)}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTeamMember(member);
                                    setTeamFormName(member.fullName);
                                    setTeamFormEmail(member.email);
                                    setTeamFormRole(member.role);
                                    setTeamFormPassword('');
                                    setTeamFormShowPassword(false);
                                    setTeamFormError(null);
                                    setTeamMemberModalOpen(true);
                                  }}
                                  className="rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#F7F7F5] cursor-pointer"
                                >
                                  Edit Role
                                </button>
                                <button
                                  type="button"
                                  data-testid={`reset-team-login-${member.email}`}
                                  onClick={() => {
                                    setResetMemberTarget(member);
                                    setResetMemberPw(generateInternalTeamPassword());
                                    setResetMemberError(null);
                                  }}
                                  className="rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-[#2563EB]/20 cursor-pointer"
                                >
                                  Reset Login
                                </button>
                                <button
                                  type="button"
                                  data-testid={`toggle-team-status-${member.email}`}
                                  onClick={() => {
                                    const res = toggleInternalTeamMemberStatus(member.id);
                                    if (!res.ok && res.error) {
                                      setMasterSelfError(res.error);
                                    }
                                  }}
                                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                    member.status === 'active'
                                      ? 'border-[#E11D48]/30 text-[#E11D48] hover:bg-[#E11D48]/10'
                                      : 'border-[#10B981]/30 text-[#047857] hover:bg-[#10B981]/10'
                                  }`}
                                >
                                  {member.status === 'active' ? 'Suspend' : 'Reactivate'}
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
            </div>
          )}
      </div>

      {/* ================================================================= */}
      {/* MODAL: FIRST-LOGIN MASTER PASSWORD UPDATE PROMPT                  */}
      {/* ================================================================= */}
      {requiresMasterPasswordUpdate && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="first-login-master-password-modal"
          className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                  First-Login Security Setup
                </div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Set Your Private Master Password
                </h3>
                <p className="mt-1 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Replace the initial bootstrap password for{' '}
                  <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {currentUser?.email}
                  </span>{' '}
                  before managing platform controls. A Master Recovery Code will also be issued.
                </p>
              </div>
            </div>

            {firstLoginError && (
              <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs font-semibold text-[#E11D48]">
                {firstLoginError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (firstLoginBusy) return;
                setFirstLoginError(null);
                if (firstLoginPw.length < 8) {
                  setFirstLoginError('Master password must be at least 8 characters long.');
                  return;
                }
                if (firstLoginPw !== firstLoginConfirmPw) {
                  setFirstLoginError('Passwords do not match.');
                  return;
                }
                setFirstLoginBusy(true);
                try {
                  const res = await completeFirstLoginMasterPasswordUpdate({
                    newPassword: firstLoginPw,
                    email: currentUser?.email,
                  });
                  if (!res.ok) {
                    setFirstLoginError(res.error || 'Could not update Master password.');
                    return;
                  }
                  if (res.recoveryCode) {
                    setRevealedMasterRecoveryCode(res.recoveryCode);
                    setHasRecoveryKeyConfigured(true);
                    setActiveTab('team_admin_access');
                  }
                  setFirstLoginPw('');
                  setFirstLoginConfirmPw('');
                } finally {
                  setFirstLoginBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  New Private Password *
                </label>
                <div className="relative">
                  <input
                    data-testid="first-login-new-password-input"
                    type={firstLoginShowPw ? 'text' : 'password'}
                    minLength={8}
                    value={firstLoginPw}
                    onChange={(e) => setFirstLoginPw(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2.5 pr-10 text-xs"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setFirstLoginShowPw((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 cursor-pointer"
                  >
                    {firstLoginShowPw ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Confirm New Password *
                </label>
                <input
                  data-testid="first-login-confirm-password-input"
                  type={firstLoginShowPw ? 'text' : 'password'}
                  minLength={8}
                  value={firstLoginConfirmPw}
                  onChange={(e) => setFirstLoginConfirmPw(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2.5 text-xs"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="submit"
                  data-testid="first-login-save-password-btn"
                  disabled={firstLoginBusy}
                  className="w-full rounded-full bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] py-2.5 px-4 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {firstLoginBusy ? 'Securing Account...' : 'Lock In Master Password & Continue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT INTERNAL TEAM HQ MEMBER                         */}
      {/* ================================================================= */}
      {teamMemberModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="internal-team-modal"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                {editingTeamMember ? 'Edit Internal Team Role' : 'Add Internal Team Member'}
              </h3>
              <button
                type="button"
                onClick={() => setTeamMemberModalOpen(false)}
                className="p-1 text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {teamFormError && (
              <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 font-semibold text-[#E11D48]">
                {teamFormError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (teamFormBusy) return;
                setTeamFormError(null);
                setTeamFormBusy(true);
                try {
                  const res = await upsertInternalTeamMemberAccount({
                    id: editingTeamMember?.id,
                    fullName: teamFormName,
                    email: teamFormEmail,
                    role: teamFormRole,
                    password: teamFormPassword.trim() || undefined,
                  });
                  if (!res.ok || !res.member) {
                    setTeamFormError(res.error || 'Unable to save team member.');
                    return;
                  }
                  if (teamFormPassword.trim()) {
                    setEphemeralTeamInvite({
                      fullName: res.member.fullName,
                      email: res.member.email,
                      roleLabel: INTERNAL_TEAM_ROLE_DEFINITIONS[res.member.role].label,
                      tempPassword: teamFormPassword.trim(),
                    });
                  }
                  setTeamMemberModalOpen(false);
                } finally {
                  setTeamFormBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input
                  type="text"
                  data-testid="team-member-name-input"
                  value={teamFormName}
                  onChange={(e) => setTeamFormName(e.target.value)}
                  placeholder="e.g. Tunde Ops"
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Team Email Address (Any Domain) *</label>
                <input
                  type="email"
                  data-testid="team-member-email-input"
                  value={teamFormEmail}
                  onChange={(e) => setTeamFormEmail(e.target.value)}
                  placeholder="team@company.com or ops@mbiteos.com"
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Team HQ RBAC Role *</label>
                <select
                  data-testid="team-member-role-select"
                  value={teamFormRole}
                  onChange={(e) => setTeamFormRole(e.target.value as InternalTeamRole)}
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-semibold"
                >
                  {(Object.keys(INTERNAL_TEAM_ROLE_DEFINITIONS) as InternalTeamRole[]).map(
                    (roleKey) => (
                      <option key={roleKey} value={roleKey}>
                        {INTERNAL_TEAM_ROLE_DEFINITIONS[roleKey].label}
                      </option>
                    )
                  )}
                </select>
                <p className="mt-1 text-[11px] text-zinc-500">
                  {INTERNAL_TEAM_ROLE_DEFINITIONS[teamFormRole].description}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold">
                    {editingTeamMember ? 'Set New Password (Optional)' : 'Assigned Login Password *'}
                  </label>
                  <button
                    type="button"
                    data-testid="generate-team-member-password-btn"
                    onClick={() => {
                      setTeamFormPassword(generateInternalTeamPassword());
                      setTeamFormShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Password</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    data-testid="team-member-password-input"
                    type={teamFormShowPassword ? 'text' : 'password'}
                    value={teamFormPassword}
                    onChange={(e) => setTeamFormPassword(e.target.value)}
                    placeholder={
                      editingTeamMember ? 'Leave blank to keep existing password' : 'Minimum 8 chars'
                    }
                    className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 pr-10 font-mono"
                    required={!editingTeamMember}
                  />
                  <button
                    type="button"
                    onClick={() => setTeamFormShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-400 cursor-pointer"
                  >
                    {teamFormShowPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTeamMemberModalOpen(false)}
                  className="rounded-lg border border-[#E4E4E7] px-3.5 py-2 font-semibold text-zinc-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-team-member-btn"
                  disabled={teamFormBusy}
                  className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] px-4 py-2 font-bold cursor-pointer disabled:opacity-60"
                >
                  {teamFormBusy
                    ? 'Saving...'
                    : editingTeamMember
                    ? 'Save Role & Changes'
                    : 'Create Team Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: RESET TEAM HQ MEMBER LOGIN PASSWORD                        */}
      {/* ================================================================= */}
      {resetMemberTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="reset-team-password-modal"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-6 shadow-2xl space-y-4 text-xs">
            <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
              Reset Team Login — {resetMemberTarget.fullName}
            </h3>
            <p className="text-zinc-500">
              Issues a new temporary password for{' '}
              <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                {resetMemberTarget.email}
              </span>
              .
            </p>
            {resetMemberError && (
              <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 font-semibold text-[#E11D48]">
                {resetMemberError}
              </div>
            )}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold">Temporary Password</label>
                <button
                  type="button"
                  onClick={() => setResetMemberPw(generateInternalTeamPassword())}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Regenerate
                </button>
              </div>
              <input
                type="text"
                value={resetMemberPw}
                onChange={(e) => setResetMemberPw(e.target.value)}
                className="w-full rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono font-bold"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetMemberTarget(null)}
                className="rounded-lg border border-[#E4E4E7] px-3.5 py-2 font-semibold text-zinc-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-reset-team-password-btn"
                onClick={async () => {
                  setResetMemberError(null);
                  const res = await resetInternalTeamMemberPassword({
                    id: resetMemberTarget.id,
                    newPassword: resetMemberPw,
                  });
                  if (!res.ok) {
                    setResetMemberError(res.error || 'Could not reset password.');
                    return;
                  }
                  setEphemeralTeamInvite({
                    fullName: resetMemberTarget.fullName,
                    email: resetMemberTarget.email,
                    roleLabel: INTERNAL_TEAM_ROLE_DEFINITIONS[resetMemberTarget.role].label,
                    tempPassword: resetMemberPw.trim(),
                  });
                  setResetMemberTarget(null);
                }}
                className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] px-4 py-2 font-bold cursor-pointer"
              >
                Issue Temporary Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CLEAR CONFIRMATION FOR SANDBOX PURGE                       */}
      {/* ================================================================= */}
      {purgeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tradeos-purge-modal-title"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="tradeos-purge-modal-title"
                    className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    Confirm Full Sandbox Purge
                  </h3>
                  <div className="font-mono text-[10px] font-bold uppercase text-[#E11D48]">
                    Type CLEAR to Proceed
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
              This will permanently wipe all dummy/sandbox records across browser storage and connected backend database tables while keeping core platform pricing, fee rules, and accounting codes intact.
            </p>

            <div className="space-y-3">
              <label className="block">
                <span className="block font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Confirmation Phrase (<code className="font-mono text-[#E11D48]">CLEAR</code>) *
                </span>
                <input
                  type="text"
                  aria-label="Type CLEAR to confirm purge"
                  value={purgeConfirmText}
                  onChange={(e) => setPurgeConfirmText(e.target.value)}
                  placeholder="CLEAR"
                  className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] focus:border-[#E11D48] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-1">
                  Super Admin Vault Passphrase *
                </span>
                <input
                  type="password"
                  aria-label="Super Admin Vault Passphrase"
                  value={settingsVaultPasscode}
                  onChange={(e) => setSettingsVaultPasscode(e.target.value)}
                  placeholder="Enter 6+ char Vault passphrase"
                  className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E4E7] dark:border-[#27272A]">
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3.5 py-2 font-semibold text-[#52525B] dark:text-[#D4D4D8] hover:bg-[#F7F7F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="tradeos-confirm-purge-btn"
                disabled={purgeConfirmText.trim() !== 'CLEAR' || settingsBusy}
                onClick={async () => {
                  setSettingsBusy(true);
                  setSettingsError(null);
                  setSettingsSuccess(null);
                  try {
                    const res = await purgeAllSandboxData(
                      purgeConfirmText.trim(),
                      settingsVaultPasscode
                    );
                    if (!res.ok) {
                      setSettingsError(res.error || 'Failed to purge sandbox records.');
                    } else {
                      setPurgeModalOpen(false);
                      setPurgeConfirmText('');
                      setSettingsSuccess(
                        'All dummy and sandbox records purged across storage and database.'
                      );
                    }
                  } finally {
                    setSettingsBusy(false);
                  }
                }}
                className="rounded-lg bg-[#E11D48] hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 font-bold text-white cursor-pointer"
              >
                {settingsBusy ? 'Purging...' : 'Confirm & Purge Records'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DRAWER: SUPPORT TICKET THREAD INSPECTOR & ADMIN REPLY COMPOSER    */}
      {/* ================================================================= */}
      {activeSupportTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Support Ticket ${activeSupportTicket.ticketCode}`}
          data-testid="superadmin-ticket-inspector"
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveSupportTicketId(null);
          }}
        >
          <div className="w-full max-w-xl bg-white dark:bg-[#111113] border-l border-[#E4E4E7] dark:border-[#27272A] h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-start justify-between gap-3 shrink-0">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    {activeSupportTicket.ticketCode}
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    {activeSupportTicket.source === 'homepage'
                      ? 'HOMEPAGE LEAD'
                      : 'ACTIVE MERCHANT'}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {activeSupportTicket.subject}
                </h3>
                <p className="text-xs text-[#71717A]">
                  {activeSupportTicket.requesterName} · {activeSupportTicket.requesterEmail}
                  {activeSupportTicket.requesterPhone
                    ? ` · ${activeSupportTicket.requesterPhone}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSupportTicketId(null)}
                className="p-1.5 text-[#71717A] hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                aria-label="Close ticket inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Status & Priority Controls + Diagnostics */}
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] space-y-3 shrink-0">
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                    Ticket Status
                  </span>
                  <select
                    data-testid="superadmin-ticket-status-select"
                    value={activeSupportTicket.status}
                    onChange={(e) =>
                      updateSupportTicketMeta({
                        ticketId: activeSupportTicket.id,
                        status: e.target.value as SupportTicketStatus,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Waiting on Reply">Waiting on Reply</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                    Priority
                  </span>
                  <select
                    data-testid="superadmin-ticket-priority-select"
                    value={activeSupportTicket.priority}
                    onChange={(e) =>
                      updateSupportTicketMeta({
                        ticketId: activeSupportTicket.id,
                        priority: e.target.value as SupportTicketPriority,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2.5 py-1.5 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </label>
              </div>

              {activeSupportTicket.diagnosticContext && (
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-3 text-[11px] space-y-1">
                  <div className="font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Workspace Diagnostics</span>
                  </div>
                  <div className="text-[#52525B] dark:text-[#A1A1AA] font-mono">
                    {activeSupportTicket.diagnosticContext.businessName} ·{' '}
                    {activeSupportTicket.diagnosticContext.planName} ·{' '}
                    {activeSupportTicket.diagnosticContext.workspaceMode} ·{' '}
                    {activeSupportTicket.diagnosticContext.countryCode} ·{' '}
                    {activeSupportTicket.diagnosticContext.branchCount} branch(es) ·{' '}
                    {activeSupportTicket.diagnosticContext.pendingSyncCount} pending sync
                  </div>
                </div>
              )}
            </div>

            {/* Thread Timeline */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {activeSupportTicket.messages.map((msg) => {
                const isAdmin = msg.senderRole === 'admin';
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                      isAdmin
                        ? 'border-[#2563EB]/30 bg-[#2563EB]/[0.06]'
                        : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        {msg.senderName}
                      </span>
                      <span className="font-mono text-[10px] text-[#71717A]">
                        {formatDateTimeShort(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#27272A] dark:text-[#D4D4D8] leading-relaxed whitespace-pre-wrap">
                      {msg.body}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Admin Reply Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!adminReplyText.trim()) return;
                replyToSupportTicket({
                  ticketId: activeSupportTicket.id,
                  senderRole: 'admin',
                  senderName: currentUser?.name || 'MbiteOS Support',
                  body: adminReplyText.trim(),
                });
                setAdminReplyText('');
              }}
              className="p-4 border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] space-y-2.5 shrink-0"
            >
              <textarea
                rows={3}
                required
                data-testid="superadmin-ticket-reply-input"
                value={adminReplyText}
                onChange={(e) => setAdminReplyText(e.target.value)}
                placeholder="Write a reply visible in the merchant portal & homepage tracker..."
                className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#71717A]">
                  Replying updates thread &amp; records to Admin Audit Log.
                </span>
                <button
                  type="submit"
                  data-testid="superadmin-ticket-reply-submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Reply</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PUBLISH LIVE PRICING DIFF CONFIRMATION                     */}
      {/* ================================================================= */}
      {showPublishConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Confirm Live Pricing Publish
              </h3>
              <button
                type="button"
                onClick={() => setShowPublishConfirmModal(false)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[60vh] overflow-y-auto">
              <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                Publishing immediately updates the Public Landing Page and every merchant&apos;s
                Plan & Billing screen. Review exact changes below:
              </p>
              {pendingPricingDiffs.length > 0 ? (
                <ul className="space-y-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3.5">
                  {pendingPricingDiffs.map((diff) => (
                    <li
                      key={diff}
                      className="flex items-start gap-2 font-mono text-[11px] text-[#09090B] dark:text-[#FAFAFA]"
                    >
                      <span className="text-[#2563EB] font-bold">•</span>
                      <span>{diff}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  No numeric price or limit differences detected — re-syncing current commercial
                  plans to live platform.
                </div>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPublishConfirmModal(false)}
                className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isPublishing}
                onClick={handleConfirmPublishPricing}
                className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:bg-[#27272A] dark:hover:bg-[#E4E4E7] disabled:opacity-50"
              >
                {isPublishing ? 'Publishing…' : 'Confirm & Publish Live'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT STABLECOIN RECEIVING WALLET                     */}
      {/* ================================================================= */}
      {showWalletModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                {editingWalletId ? 'Edit Receiving Wallet' : 'Add Stablecoin Receiving Wallet'}
              </h3>
              <button
                type="button"
                onClick={() => setShowWalletModal(false)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWalletForm} className="p-5 space-y-4">
              <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                Public receiving addresses only. Never enter private keys or seed phrases.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Asset
                  </span>
                  <select
                    value={walletAsset}
                    onChange={(e) => setWalletAsset(e.target.value as StablecoinAsset)}
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    <option value="USDT">USDT</option>
                    <option value="USDC">USDC</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                    Network
                  </span>
                  <select
                    value={walletNetwork}
                    onChange={(e) => {
                      setWalletNetwork(e.target.value as StablecoinNetwork);
                      setWalletFormError(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                  >
                    {STABLECOIN_NETWORKS.map((net) => (
                      <option key={net} value={net}>
                        {net}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Public Receiving Wallet Address
                </span>
                <input
                  type="text"
                  required
                  value={walletAddress}
                  onChange={(e) => {
                    setWalletAddress(e.target.value);
                    setWalletFormError(null);
                  }}
                  placeholder={
                    walletNetwork === 'TRC-20'
                      ? 'T...'
                      : walletNetwork === 'Solana'
                      ? 'Solana Base58 public address'
                      : '0x...'
                  }
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Memo / Tag (optional)
                </span>
                <input
                  type="text"
                  value={walletMemo}
                  onChange={(e) => setWalletMemo(e.target.value)}
                  placeholder="Optional reference tag"
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={walletActive}
                  onChange={(e) => setWalletActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#10B981]"
                />
                <span>Active immediately in international checkout</span>
              </label>

              {walletFormError && (
                <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">
                  {walletFormError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWalletModal(false)}
                  className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B]"
                >
                  Continue to Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: MANDATORY WALLET / RAIL CHANGE CONFIRMATION                */}
      {/* ================================================================= */}
      {pendingWalletSaveConfirm && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {pendingWalletSaveConfirm.title}
                </h3>
                <p className="mt-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA] leading-relaxed">
                  {pendingWalletSaveConfirm.detail}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingWalletSaveConfirm(null)}
                className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={pendingWalletSaveConfirm.onConfirm}
                className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B]"
              >
                Confirm & Save to Audit Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: REJECT PAYMENT WITH REASON                                 */}
      {/* ================================================================= */}
      {rejectModalItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
              Reject Payment Submission
            </h3>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
              Provide a clear reason for <strong>{rejectModalItem.businessName}</strong> (Ref:{' '}
              <span className="font-mono">{rejectModalItem.txHashOrRef.slice(0, 18)}</span>):
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Amount received did not match invoice total, or wrong network selected."
              className="w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#E11D48] focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalItem(null)}
                className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  rejectSubscriptionPayment(rejectModalItem.id, rejectReason);
                  setRejectModalItem(null);
                }}
                className="rounded-lg bg-[#E11D48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE123C]"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: UPGRADE / COMP TENANT PLAN                                 */}
      {/* ================================================================= */}
      {compPlanTenant && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
              Upgrade or Comp Plan — {compPlanTenant.businessName}
            </h3>
            <div className="space-y-3">
              <label className="block">
                <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Commercial Tier
                </span>
                <select
                  value={compSelectedTier}
                  onChange={(e) => setCompSelectedTier(e.target.value as SubscriptionTier)}
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                >
                  {platformBillingConfig.plans.map((p) => (
                    <option key={p.id} value={p.tierKey}>
                      {p.name} (₦{p.monthlyPriceNgn.toLocaleString('en-US')} / ${p.monthlyPriceUsd})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="block text-xs font-medium text-[#52525B] dark:text-[#A1A1AA]">
                  Billing Cycle
                </span>
                <select
                  value={compBillingCycle}
                  onChange={(e) => setCompBillingCycle(e.target.value as 'Monthly' | 'Annual')}
                  className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Annual">Annual</option>
                </select>
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCompPlanTenant(null)}
                className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] px-3.5 py-2 text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyCompPlan}
                className="rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-white dark:text-[#09090B]"
              >
                Activate Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DRAWER: READ-ONLY SUPPORT VIEW FOR A TENANT                       */}
      {/* ================================================================= */}
      {supportViewTenant && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-md bg-white dark:bg-[#111113] border-l border-[#E4E4E7] dark:border-[#27272A] h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1 rounded bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#2563EB]">
                  Read-Only Support View
                </span>
                <h3 className="mt-1 text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {supportViewTenant.businessName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSupportViewTenant(null)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Owner</span>
                  <span className="font-semibold">{supportViewTenant.ownerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Plan Tier</span>
                  <span className="font-semibold">{supportViewTenant.subscriptionTier}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Status</span>
                  <span className="font-semibold">{supportViewTenant.status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Branches / Terminals</span>
                  <span className="font-mono font-semibold">
                    {supportViewTenant.branchesCount || 1} / {supportViewTenant.terminalsCount || 1}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#71717A]">Trial / Renewal Date</span>
                  <span className="font-mono">
                    {formatDateOnly(supportViewTenant.renewalDate || supportViewTenant.joinedDate)}
                  </span>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA] mb-2">
                  Recent Subscription Payments
                </div>
                <div className="space-y-2">
                  {subscriptionPaymentQueue
                    .filter(
                      (s) =>
                        s.businessId === supportViewTenant.id ||
                        s.businessName.toLowerCase() ===
                          supportViewTenant.businessName.toLowerCase()
                    )
                    .map((sub) => (
                      <div
                        key={sub.id}
                        className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] p-3 flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold">{sub.planName}</div>
                          <div className="font-mono text-[10px] text-[#71717A]">
                            {sub.txHashOrRef.slice(0, 20)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold">
                            {sub.currency === 'NGN'
                              ? `₦${sub.amount.toLocaleString('en-US')}`
                              : `$${sub.amount.toLocaleString('en-US')}`}
                          </div>
                          <div className="text-[10px] capitalize text-[#71717A]">{sub.status}</div>
                        </div>
                      </div>
                    ))}
                  {subscriptionPaymentQueue.filter(
                    (s) =>
                      s.businessId === supportViewTenant.id ||
                      s.businessName.toLowerCase() ===
                        supportViewTenant.businessName.toLowerCase()
                  ).length === 0 && (
                    <div className="text-[#71717A] py-3">
                      No manual or stablecoin payment proofs submitted yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* DRAWER: LIVE CHECKOUT EXPERIENCE PREVIEW (NGN vs USD / CRYPTO)    */}
      {/* ================================================================= */}
      {showCheckoutPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex justify-end">
          <div className="w-full max-w-lg bg-white dark:bg-[#111113] border-l border-[#E4E4E7] dark:border-[#27272A] h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Live Merchant Checkout Preview
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  Verify what Nigerian and International merchants see right now.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCheckoutPreview(false)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Region & Plan Selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewRegion('nigeria')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    previewRegion === 'nigeria'
                      ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  Nigerian Merchant (NGN ₦)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewRegion('international')}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    previewRegion === 'international'
                      ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                      : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA]'
                  }`}
                >
                  International (USD $ / Crypto)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={previewPlanId}
                  onChange={(e) => setPreviewPlanId(e.target.value as PlatformPlanConfig['id'])}
                  className="flex-1 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-1.5 text-xs font-semibold"
                >
                  {platformBillingConfig.plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-lg border border-[#E4E4E7] dark:border-[#27272A] p-0.5 bg-[#F7F7F5] dark:bg-[#18181B]">
                  {(['monthly', 'annual'] as const).map((cyc) => (
                    <button
                      key={cyc}
                      type="button"
                      onClick={() => setPreviewCycle(cyc)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize ${
                        previewCycle === cyc
                          ? 'bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] shadow-sm'
                          : 'text-[#71717A]'
                      }`}
                    >
                      {cyc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount Summary Box */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    {previewPlan.name}
                  </div>
                  <div className="text-[11px] capitalize text-[#71717A]">
                    {previewCycle} subscription
                  </div>
                </div>
                <div className="font-mono text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {previewRegion === 'nigeria'
                    ? `₦${(previewCycle === 'annual'
                        ? previewPlan.annualPriceNgn
                        : previewPlan.monthlyPriceNgn
                      ).toLocaleString('en-US')}`
                    : `$${(previewCycle === 'annual'
                        ? previewPlan.annualPriceUsd
                        : previewPlan.monthlyPriceUsd
                      ).toLocaleString('en-US')}`}
                </div>
              </div>

              {/* Region Specific Checkout Body */}
              {previewRegion === 'nigeria' ? (
                <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3 text-xs">
                  <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                    Active Rail:{' '}
                    <span className="uppercase font-mono">
                      {platformBillingConfig.receivingPaymentConfig.nigeriaLocal.activeRail.replace(
                        '_',
                        ' '
                      )}
                    </span>
                  </div>
                  <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Bank</span>
                      <span className="font-semibold">
                        {platformBillingConfig.receivingPaymentConfig.nigeriaLocal.bankName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Account Number</span>
                      <span className="font-mono font-bold">
                        {platformBillingConfig.receivingPaymentConfig.nigeriaLocal.accountNumber}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#71717A]">Account Name</span>
                      <span className="font-semibold">
                        {platformBillingConfig.receivingPaymentConfig.nigeriaLocal.accountName}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewIntlMethod('card')}
                      disabled={
                        !platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled
                      }
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-40 ${
                        previewIntlMethod === 'card'
                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                          : 'border-[#E4E4E7] dark:border-[#27272A]'
                      }`}
                    >
                      USD Card (Stripe)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewIntlMethod('stablecoin')}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                        previewIntlMethod === 'stablecoin'
                          ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                          : 'border-[#E4E4E7] dark:border-[#27272A]'
                      }`}
                    >
                      USDT / USDC (1:1 USD)
                    </button>
                  </div>

                  {previewIntlMethod === 'card' ? (
                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                      Merchant completes instant checkout in USD via Stripe Card.
                    </div>
                  ) : previewWallet ? (
                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-4">
                      <div className="flex flex-wrap gap-1.5">
                        {activeStablecoinWallets.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setPreviewSelectedWalletId(w.id)}
                            className={`rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                              previewWallet.id === w.id
                                ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                                : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                            }`}
                          >
                            {w.asset} · {w.network}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-col items-center">
                        <PaymentQrBox
                          value={previewWallet.walletAddress}
                          errorCorrectionLevel="M"
                          fallbackTitle="Wallet QR Unavailable"
                          label={`${previewWallet.asset} on ${previewWallet.network}`}
                        />
                      </div>

                      <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#71717A]">
                            Send Exact Amount ({previewWallet.asset} · {previewWallet.network})
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText('preview-wallet', previewWallet.walletAddress)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                          >
                            {copiedId === 'preview-wallet' ? (
                              <>
                                <Check className="w-3 h-3 text-[#10B981]" />
                                <span className="text-[#10B981]">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy Address</span>
                              </>
                            )}
                          </button>
                        </div>
                        <div className="mt-1 font-mono text-xs break-all text-[#09090B] dark:text-[#FAFAFA] select-all">
                          {previewWallet.walletAddress}
                        </div>
                      </div>

                      <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-[11px] text-[#E11D48]">
                        Send only <strong>{previewWallet.asset}</strong> over the{' '}
                        <strong>{previewWallet.network}</strong> network. Sending over another
                        network may result in permanent loss.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-6 text-center text-xs text-[#71717A]">
                      No active stablecoin wallets are enabled. Activate at least one wallet in
                      Wallets & Billing Rails.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
