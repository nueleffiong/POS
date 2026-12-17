import React, { useEffect, useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { useI18n } from '../context/I18nContext';
import { TranslationKey } from '../i18n/translations';
import { ActiveModule } from '../types/paysync';
import { canAccessModule } from '../utils/rbacLogic';
import {
  SUBSCRIPTION_REQUIRED_BANNER_MESSAGE,
  getTierFeatureEntitlements,
  getTrialCountdownState,
  isSuperAdminRole,
} from '../utils/routeAndTierGuardLogic';
import { isHrPayrollEnabledForTier } from '../utils/platformBillingConfigLogic';
import {
  MBITE_OS_RETAIL_BADGE,
  MBITE_OS_SECONDARY_ITEMS,
  filterQuickJumpMatches,
  getMbiteOsBreadcrumb,
  getMbiteOsSidebarSections,
  type MbiteOsNavItem,
} from '../utils/mbiteOsBrand';
import { MbiteOsLogo } from './MbiteOsLogo';
import { OfflineSyncModal } from './OfflineSyncDashboard';
import { TopBarLanguageSwitcher, TopBarLocaleQuickSwitcher } from './GlobalLocalePickers';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Globe,
  Landmark,
  LifeBuoy,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Package,
  PauseCircle,
  Plus,
  Printer,
  Radar,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { getBusinessTypeLabel } from '../utils/businessIsolationLogic';
import { SampleDataBanner } from './GettingStartedCard';
import { SupportHubDrawer } from './SupportHubDrawer';
import { resolveMbiteStorefrontUrl } from '../utils/ecosystemLinksLogic';

interface MbiteOsAppShellProps {
  children: React.ReactNode;
}

const getNavIcon = (item: MbiteOsNavItem) => {
  if (item.actionHint === 'open_held_carts') {
    return <PauseCircle className="w-4 h-4 shrink-0 stroke-[1.75]" />;
  }
  switch (item.id) {
    case 'cashier':
      return <ShoppingCart className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'shifts_hub':
      return <Clock className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'inventory':
      return <Package className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'suppliers_restock':
      return <Truck className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'branches_hub':
      return <Building2 className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'storefront_settings':
      return <Store className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'invoices_hub':
      return <FileText className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'bookkeeping':
      return <BookOpen className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'bank_accounts':
      return <Landmark className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'owner':
      return <BarChart3 className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'campaigns_hub':
      return <Users className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'team_roles':
      return <ShieldCheck className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'hr_payroll':
      return <Briefcase className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'hardware_hub':
      return <Printer className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    case 'security_audit':
      return <Lock className="w-4 h-4 shrink-0 stroke-[1.75]" />;
    default:
      return <Store className="w-4 h-4 shrink-0 stroke-[1.75]" />;
  }
};

export const MbiteOsAppShell: React.FC<MbiteOsAppShellProps> = ({ children }) => {
  const {
    activeModule,
    currentRoute,
    currentTenant,
    isOffline,
    isStaffAccountLocked,
    offlineQueue,
    offlineSyncQueue,
    offlineReceiptsList,
    businesses,
    activeBusinessId,
    activeBusiness,
    setActiveBusinessId,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    currentUser,
    isAuthenticated,
    logout,
    navigateTo,
    activeGlobalCountry,
    activeCurrencyCode,
    applyCountryDefaults,
    setBusinessCurrencyOverride,
    subscription,
    setSubscriptionGuardBanner,
    parkedOrders,
    setIsQueueDrawerOpen,
    products,
    addToCart,
    formatAmount,
    cashierAnomalies,
    startBusinessOnboarding,
    workspaceMode,
    platformBillingConfig,
    bankAccounts,
    cloudSyncState,
  } = usePaySync();
  const { t, isRtl } = useI18n();
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState<string | null>(null);
  const [merchantSupportOpen, setMerchantSupportOpen] = useState(false);

  const getSectionLabel = (sectionId: string, fallback: string): string => {
    const map: Record<string, TranslationKey> = {
      point_of_sale: 'nav.section.point_of_sale',
      inventory_catalog: 'nav.section.inventory_catalog',
      finance_ledger: 'nav.section.finance_ledger',
      workspace: 'nav.section.workspace',
    };
    return map[sectionId] ? t(map[sectionId]) : fallback;
  };

  const getItemLabel = (item: { id: ActiveModule; label: string; actionHint?: string }): string => {
    if (item.actionHint === 'open_held_carts') return t('nav.item.held_carts');
    const map: Partial<Record<ActiveModule, TranslationKey>> = {
      cashier: 'nav.item.cashier',
      inventory: 'nav.item.inventory',
      suppliers_restock: 'nav.item.suppliers_restock',
      storefront_settings: 'nav.item.storefront_settings',
      bookkeeping: 'nav.item.bookkeeping',
      owner: 'nav.item.owner',
      branches_hub: 'nav.item.branches_hub',
      campaigns_hub: 'nav.item.campaigns_hub',
      team_roles: 'nav.item.team_roles',
      hr_payroll: 'nav.item.hr_payroll',
      hardware_hub: 'nav.item.hardware_hub',
      ai_sentinel: 'nav.item.ai_sentinel',
      regional_setup: 'nav.item.regional_setup',
      billing: 'nav.item.billing',
      agent_portal: 'nav.item.agent_portal',
      superadmin: 'nav.item.superadmin',
    };
    const key = map[item.id];
    return key ? t(key) : item.label;
  };

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [offlineSyncModalOpen, setOfflineSyncModalOpen] = useState(false);
  const [trialBannerDismissed, setTrialBannerDismissed] = useState(false);

  const tierEntitlements = getTierFeatureEntitlements(subscription.tier);
  const isLiteTier = subscription.tier === 'Starter';

  const pendingReceiptCount = offlineReceiptsList.filter((r) => r.status === 'pending' || r.status === 'failed').length;
  const pendingSyncCount =
    pendingReceiptCount + offlineQueue.length + (cloudSyncState?.pendingCount || 0);
  const effectiveOffline = isOffline || cloudSyncState?.isOnline === false;

  const unresolvedAlertsCount = useMemo(
    () => cashierAnomalies.filter((a) => a.status !== 'resolved').length,
    [cashierAnomalies]
  );

  const canViewAlertsBell =
    !isLiteTier &&
    Boolean(currentUser) &&
    canAccessModule(currentUser!.role, 'ai_sentinel').allowed;

  const hrPayrollEnabled = isHrPayrollEnabledForTier(platformBillingConfig, subscription.tier);

  const storefrontLaunchUrl = useMemo(() => {
    const primaryBank =
      bankAccounts.find((b) => b.branchId === activeBranchId && b.isDefaultForTransfers && b.active) ||
      bankAccounts.find((b) => b.isDefaultForTransfers && b.active) ||
      bankAccounts.find((b) => b.active);
    return resolveMbiteStorefrontUrl({
      includeSso: Boolean(activeBusiness),
      ssoMerchant: activeBusiness
        ? {
            businessName: activeBusiness.tradingName || activeBusiness.name,
            bankName: primaryBank?.bankName,
            accountNumber: primaryBank?.accountNumber,
            accountName: primaryBank?.accountName,
            email: activeBusiness.primaryEmail || currentUser?.email,
            phone: activeBusiness.primaryPhone || currentUser?.phone,
            countryCode: activeGlobalCountry?.iso2,
            currencyCode: activeCurrencyCode,
          }
        : null,
    });
  }, [activeBusiness, activeBranchId, bankAccounts, currentUser, activeGlobalCountry, activeCurrencyCode]);

  const sidebarSections = useMemo(
    () =>
      getMbiteOsSidebarSections({
        role: currentUser?.role,
        isLiteTier,
        workspaceMode,
        hrPayrollEnabled,
      }),
    [currentUser?.role, isLiteTier, workspaceMode, hrPayrollEnabled]
  );

  const visibleSecondaryItems = useMemo(
    () =>
      MBITE_OS_SECONDARY_ITEMS.filter((item) => {
        if (isLiteTier && item.requiresPro) return false;
        if (!currentUser) return false;
        return canAccessModule(currentUser.role, item.id).allowed;
      }),
    [currentUser, isLiteTier]
  );

  const breadcrumb = useMemo(
    () => getMbiteOsBreadcrumb(activeModule, currentRoute),
    [activeModule, currentRoute]
  );

  const quickJumpMatches = useMemo(
    () =>
      filterQuickJumpMatches({
        query: quickSearchQuery,
        products,
        role: currentUser?.role,
      }),
    [quickSearchQuery, products, currentUser?.role]
  );

  const trialCountdown = useMemo(
    () =>
      getTrialCountdownState({
        status: subscription.status,
        expiresAt: subscription.expiresAt,
      }),
    [subscription.status, subscription.expiresAt]
  );

  const isWorkspaceLocked =
    trialCountdown.isExpired && !isSuperAdminRole(currentUser?.role);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isWorkspaceLocked) {
          setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
          navigateTo('/app/billing', 'billing');
          return;
        }
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
        setOfflineSyncModalOpen(false);
        setBranchMenuOpen(false);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isWorkspaceLocked]);

  const handleNavClick = (item: MbiteOsNavItem) => {
    setMobileDrawerOpen(false);
    if (isWorkspaceLocked && item.id !== 'billing') {
      setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
      navigateTo('/app/billing', 'billing');
      return;
    }
    if (item.actionHint === 'open_held_carts') {
      navigateTo('/app/pos/queue', 'cashier');
      setIsQueueDrawerOpen(true);
      return;
    }
    navigateTo(item.route as any, item.id);
  };

  const handleSecondaryClick = (moduleId: ActiveModule, route: string) => {
    setMobileDrawerOpen(false);
    if (isWorkspaceLocked && moduleId !== 'billing') {
      setSubscriptionGuardBanner(SUBSCRIPTION_REQUIRED_BANNER_MESSAGE);
      navigateTo('/app/billing', 'billing');
      return;
    }
    navigateTo(route as any, moduleId);
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      {/* Top Brand Header & Collapse Control */}
      <div className="h-14 px-3.5 border-b border-[#E4E7EC] dark:border-[#27272A] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#111113]">
        <MbiteOsLogo
          compact={collapsed}
          badge={collapsed ? null : MBITE_OS_RETAIL_BADGE}
          onClick={() => navigateTo('/', 'landing')}
        />
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex w-7 h-7 rounded-lg border border-[#E4E7EC] dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-[#F8F9FC] dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-[#0E1015] dark:hover:text-white items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          {collapsed ? (
            <ChevronRight className={`w-3.5 h-3.5 stroke-[1.75] ${isRtl ? 'rotate-180' : ''}`} />
          ) : (
            <ChevronLeft className={`w-3.5 h-3.5 stroke-[1.75] ${isRtl ? 'rotate-180' : ''}`} />
          )}
        </button>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Close navigation sidebar"
          className="lg:hidden w-7 h-7 rounded-lg border border-[#E4E7EC] dark:border-[#27272A] bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[1.75]" />
        </button>
      </div>

      {/* Pinned Store / Branch Switcher Card with Live Network Status */}
      {!collapsed && (
        <div className="p-2.5 border-b border-[#E4E7EC] dark:border-[#27272A] shrink-0 relative">
          <div className="w-full rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E7EC] dark:border-[#27272A] hover:border-[#0E1015]/30 dark:hover:border-zinc-700 spatial-card transition-colors overflow-hidden">
            <button
              type="button"
              data-testid="sidebar-branch-switcher"
              onClick={() => setBranchMenuOpen((o) => !o)}
              className="w-full text-start p-3 pb-2.5 cursor-pointer flex items-center justify-between gap-2 hover:bg-[#F8F9FC] dark:hover:bg-zinc-900/60 transition-colors"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0E1015] dark:text-white tracking-tight truncate">
                  {currentTenant?.businessName || 'MbiteOS Retail'}
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {activeBranchId === 'all' ? t('shell.allBranches') : activeBranch.name}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 stroke-[1.75] text-zinc-400 shrink-0" />
            </button>

            <button
              type="button"
              data-testid="sidebar-network-pill"
              onClick={() => {
                setBranchMenuOpen(false);
                setOfflineSyncModalOpen(true);
              }}
              title="View offline sales & cloud database sync queue"
              className="w-full px-3 py-2 border-t border-[#E4E7EC] dark:border-[#27272A] flex items-center justify-between gap-2 hover:bg-[#F8F9FC] dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
            >
              <span
                className={`font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1.5 ${
                  effectiveOffline || pendingSyncCount > 0
                    ? 'text-[#E11D48]'
                    : 'text-[#10B981]'
                }`}
              >
                <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                      effectiveOffline || pendingSyncCount > 0
                        ? 'bg-[#E11D48]'
                        : 'bg-[#10B981]'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                      effectiveOffline || pendingSyncCount > 0
                        ? 'bg-[#E11D48]'
                        : 'bg-[#10B981]'
                    }`}
                  />
                </span>
                {effectiveOffline
                  ? pendingSyncCount > 0
                    ? `OFFLINE · ${pendingSyncCount} PENDING SYNC`
                    : t('shell.offlineMode')
                  : pendingSyncCount > 0
                  ? `${pendingSyncCount} ${t('shell.pendingSync')}`
                  : t('shell.onlineSynced')}
              </span>
              <span dir="ltr" className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                {activeBranchId === 'all' ? 'ALL' : activeBranch.code}
              </span>
            </button>
          </div>

          {branchMenuOpen && (
            <div className="absolute inset-x-2.5 mt-1.5 bg-white dark:bg-[#111113] border border-[#E4E7EC] dark:border-[#27272A] rounded-2xl shadow-xl py-1.5 z-50 text-xs divide-y divide-[#E4E7EC] dark:divide-[#27272A]">
              {/* Switch Business Section */}
              <div>
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                    {isStaffAccountLocked ? 'Assigned Business' : t('shell.switchBusiness')}
                  </span>
                  {!isStaffAccountLocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setBranchMenuOpen(false);
                        navigateTo('/workspace/branches', 'branches_hub');
                      }}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      {t('shell.manage')}
                    </button>
                  )}
                </div>
                <div className="py-1 max-h-40 overflow-y-auto">
                  {(isStaffAccountLocked
                    ? businesses.filter((b) => b.id === activeBusinessId)
                    : businesses
                  ).map((biz) => {
                    const isCurrentBiz = biz.id === activeBusinessId;
                    return (
                      <button
                        key={biz.id}
                        type="button"
                        disabled={isStaffAccountLocked}
                        data-testid={`switch-business-${biz.id}`}
                        onClick={() => {
                          if (isStaffAccountLocked) return;
                          setActiveBusinessId(biz.id);
                          setBranchMenuOpen(false);
                        }}
                        className={`w-full text-start px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F7F7F5] ${
                          isStaffAccountLocked ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          isCurrentBiz
                            ? 'bg-[#2563EB]/[0.06] text-[#2563EB] font-semibold'
                            : 'text-[#09090B]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs">{biz.name}</div>
                          <div className="text-[10px] text-zinc-500 truncate">
                            {isStaffAccountLocked
                              ? 'Staff Terminal Locked'
                              : getBusinessTypeLabel(biz.businessType)}
                          </div>
                        </div>
                        {isCurrentBiz && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                {!isStaffAccountLocked && (
                  <div className="px-2 pb-1.5 pt-1 border-t border-[#E4E4E7]/70">
                    <button
                      type="button"
                      data-testid="create-new-business-btn"
                      onClick={() => {
                        setBranchMenuOpen(false);
                        startBusinessOnboarding({ isFirstTimeSignup: false });
                      }}
                      className="w-full px-2.5 py-2 rounded-lg text-xs font-semibold text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span>Create New Business</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Switch Branch Section (Scoped to Active Business) */}
              <div>
                <div className="px-3 py-1.5 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                    {activeBusiness.name.split(' ')[0]}
                  </span>
                  <span dir="ltr" className="font-mono text-[10px] text-zinc-400">
                    {branches.length}
                  </span>
                </div>
                <div className="py-1 max-h-44 overflow-y-auto">
                  {branches.map((b, idx) => {
                  const selected = activeBranchId === b.id;
                  const locked = !tierEntitlements.allowMultiBranchSwitching && idx > 0;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          setBranchMenuOpen(false);
                          navigateTo('/app/billing', 'billing');
                          return;
                        }
                        setActiveBranchId(b.id);
                        setBranchMenuOpen(false);
                      }}
                      className={`w-full text-start px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F7F7F5] cursor-pointer ${
                        selected ? 'bg-[#2563EB]/[0.06] text-[#2563EB] font-semibold' : 'text-[#09090B]'
                      } ${locked ? 'opacity-50' : ''}`}
                    >
                      <span className="truncate">{b.name}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                    </button>
                  );
                })}
                  <button
                    type="button"
                    onClick={() => {
                      if (!tierEntitlements.allowMultiBranchSwitching) {
                        setBranchMenuOpen(false);
                        navigateTo('/app/billing', 'billing');
                        return;
                      }
                      setActiveBranchId('all');
                      setBranchMenuOpen(false);
                    }}
                    className={`w-full text-start px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F7F7F5] border-t border-[#E4E4E7] cursor-pointer ${
                      activeBranchId === 'all' ? 'text-[#2563EB] font-semibold' : 'text-zinc-700'
                    }`}
                  >
                    <span>{t('shell.allBranches')}</span>
                    {activeBranchId === 'all' && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4 Grouped Sidebar Navigation Sections */}
      <nav
        aria-label="MbiteOS Workspace Navigation"
        className="flex-1 overflow-y-auto scrollbar-thin px-2.5 py-2.5"
      >
        {sidebarSections.map((section) => (
          <div key={section.id} className="mt-4 first:mt-0 space-y-0.5">
            {!collapsed && (
              <div className="px-3 mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 text-start">
                {getSectionLabel(section.id, section.title)}
              </div>
            )}
            {section.items.map((item) => {
              const isHeldCartsItem = item.actionHint === 'open_held_carts';
              const isStorefrontSync = item.id === 'storefront_settings';
              const itemLocked = isWorkspaceLocked && item.id !== 'billing';
              const isActive =
                !itemLocked &&
                (isHeldCartsItem
                  ? currentRoute === '/app/pos/queue'
                  : activeModule === item.id && currentRoute !== '/app/pos/queue');
              const localizedLabel = getItemLabel(item);

              if (isStorefrontSync && !itemLocked) {
                return (
                  <a
                    key={`${section.id}-${item.label}`}
                    href={storefrontLaunchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`nav-item-${item.id}`}
                    title={collapsed ? localizedLabel : 'Open Mbite Storefront Standalone'}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`group w-full flex items-center text-start ${
                      collapsed ? 'justify-center px-2' : 'justify-between px-3'
                    } py-2 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 hover:text-[#0E1015] dark:hover:text-white`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="text-zinc-500 dark:text-zinc-400 group-hover:text-[#0E1015] dark:group-hover:text-white">
                        {getNavIcon(item)}
                      </span>
                      {!collapsed && <span className="truncate">{localizedLabel}</span>}
                    </span>
                    {!collapsed && (
                      <ArrowUpRight
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 shrink-0 stroke-[1.75] transition-colors text-zinc-400 group-hover:text-[#2563EB] ${
                          isRtl ? '-scale-x-100' : ''
                        }`}
                      />
                    )}
                  </a>
                );
              }

              return (
                <button
                  key={`${section.id}-${item.label}`}
                  type="button"
                  data-testid={
                    isHeldCartsItem ? 'nav-item-held_carts' : `nav-item-${item.id}`
                  }
                  title={
                    itemLocked
                      ? `${localizedLabel} — Complete payment to unlock`
                      : collapsed
                      ? localizedLabel
                      : undefined
                  }
                  onClick={() => handleNavClick(item)}
                  className={`group w-full flex items-center text-start ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-2 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer ${
                    itemLocked
                      ? 'text-zinc-400 dark:text-zinc-600 opacity-65 hover:bg-[#E11D48]/[0.05] hover:text-[#E11D48]'
                      : isActive
                      ? 'bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015] font-semibold tactile-btn-shadow'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 hover:text-[#0E1015] dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={
                        itemLocked
                          ? 'text-zinc-400 dark:text-zinc-600 group-hover:text-[#E11D48]'
                          : isActive
                          ? 'text-white dark:text-[#0E1015]'
                          : 'text-zinc-500 dark:text-zinc-400 group-hover:text-[#0E1015] dark:group-hover:text-white'
                      }
                    >
                      {getNavIcon(item)}
                    </span>
                    {!collapsed && <span className="truncate">{localizedLabel}</span>}
                  </span>
                  {!collapsed && itemLocked && (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#E11D48]/80" aria-hidden="true" />
                  )}
                  {!collapsed && !itemLocked && isHeldCartsItem && parkedOrders.length > 0 && (
                    <span
                      dir="ltr"
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ${
                        isActive
                          ? 'bg-white/20 dark:bg-[#0E1015]/15 text-white dark:text-[#0E1015]'
                          : 'bg-[#2563EB]/10 text-[#2563EB]'
                      }`}
                    >
                      {parkedOrders.length}
                    </span>
                  )}
                  {!collapsed && !itemLocked && isStorefrontSync && (
                    <ArrowUpRight
                      aria-hidden="true"
                      className={`w-3.5 h-3.5 shrink-0 stroke-[1.75] transition-colors ${
                        isActive
                          ? 'text-zinc-300 dark:text-zinc-600'
                          : 'text-zinc-400 group-hover:text-[#2563EB]'
                      } ${isRtl ? '-scale-x-100' : ''}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {/* Secondary / Admin Utilities */}
        {!collapsed && visibleSecondaryItems.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#E4E7EC] dark:border-[#27272A] space-y-0.5">
            <div className="px-3 mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400 dark:text-zinc-500 text-start">
              {t('nav.section.extensions')}
            </div>
            {visibleSecondaryItems.map((item) => {
              const itemLocked = isWorkspaceLocked && item.id !== 'billing';
              const isActive =
                activeModule === item.id || (isWorkspaceLocked && item.id === 'billing');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSecondaryClick(item.id, item.route)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium text-start transition-colors cursor-pointer ${
                    itemLocked
                      ? 'text-zinc-400 dark:text-zinc-600 opacity-65 hover:bg-[#E11D48]/[0.05] hover:text-[#E11D48]'
                      : isActive
                      ? item.id === 'billing' && isWorkspaceLocked
                        ? 'bg-[#E11D48] text-white font-semibold'
                        : 'bg-[#2563EB] text-white font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-white dark:hover:bg-zinc-900 hover:text-[#0E1015] dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.id === 'ai_sentinel' ? (
                      <Radar className="w-4 h-4 shrink-0 stroke-[1.75]" />
                    ) : item.id === 'billing' ? (
                      <CreditCard className="w-4 h-4 shrink-0 stroke-[1.75]" />
                    ) : item.id === 'regional_setup' ? (
                      <Globe className="w-4 h-4 shrink-0 stroke-[1.75]" />
                    ) : item.id === 'superadmin' ? (
                      <ShieldAlert className="w-4 h-4 shrink-0 stroke-[1.75]" />
                    ) : (
                      <Users className="w-4 h-4 shrink-0 stroke-[1.75]" />
                    )}
                    <span className="truncate">{getItemLabel(item)}</span>
                  </span>
                  {itemLocked ? (
                    <Lock className="w-3.5 h-3.5 shrink-0 text-[#E11D48]/80" aria-hidden="true" />
                  ) : (
                    item.id === 'billing' &&
                    isWorkspaceLocked && (
                      <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/20 text-white shrink-0">
                        Due
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Docked Unified Bottom Utility Footer (Help & Support + User Card) */}
      <div className="border-t border-[#E4E7EC] dark:border-[#27272A] bg-white dark:bg-[#111113] shrink-0 relative">
        <button
          type="button"
          data-testid="sidebar-help-support-btn"
          onClick={() => {
            setMobileDrawerOpen(false);
            setMerchantSupportOpen(true);
          }}
          className={`w-full flex items-center ${
            collapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'
          } hover:bg-[#F8F9FC] dark:hover:bg-zinc-900/60 text-xs font-semibold text-[#0E1015] dark:text-zinc-100 transition-colors cursor-pointer`}
          title="Help & Support"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <LifeBuoy className="w-4 h-4 stroke-[1.75] text-[#2563EB] shrink-0" />
            {!collapsed && <span className="truncate">Help &amp; Support</span>}
          </span>
          {!collapsed && (
            <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
          )}
        </button>

        <div className="border-t border-[#E4E7EC] dark:border-[#27272A]">
          {isAuthenticated && currentUser ? (
            <>
              <button
                type="button"
                data-testid="sidebar-user-switcher"
                onClick={() => setUserMenuOpen((o) => !o)}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'
                } hover:bg-[#F8F9FC] dark:hover:bg-zinc-900/60 transition-colors cursor-pointer`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-lg bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015] font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                    {currentUser.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  {!collapsed && (
                    <div className="min-w-0 text-start">
                      <div className="text-xs font-bold text-[#0E1015] dark:text-white truncate">
                        {currentUser.name}
                      </div>
                      <div className="font-mono text-[10px] uppercase text-[#2563EB] font-semibold truncate">
                        {currentUser.role === 'paysyncos_internal_admin'
                          ? 'SUPER ADMIN'
                          : currentUser.role}
                      </div>
                    </div>
                  )}
                </div>
                {!collapsed && (
                  <ChevronDown className="w-3.5 h-3.5 stroke-[1.75] text-zinc-400 shrink-0" />
                )}
              </button>

              {userMenuOpen && (
                <div className="absolute inset-x-2.5 bottom-14 bg-white dark:bg-[#111113] border border-[#E4E7EC] dark:border-[#27272A] rounded-2xl shadow-2xl py-1.5 z-50 text-xs divide-y divide-[#E4E7EC] dark:divide-[#27272A]">
                  <div className="px-3 py-2">
                    <div className="font-semibold text-[#0E1015] dark:text-white truncate">
                      {currentUser.name}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                      {currentUser.email}
                    </div>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        navigateTo('/login');
                      }}
                      className="w-full text-start px-3 py-2 hover:bg-[#F8F9FC] dark:hover:bg-zinc-900 transition-colors cursor-pointer font-semibold text-[#0E1015] dark:text-white"
                    >
                      Switch Account
                    </button>
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setUserMenuOpen(false);
                      }}
                      className="w-full text-start px-3 py-2 text-[#E11D48] hover:bg-[#E11D48]/[0.05] flex items-center gap-2 font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
                      <span>{t('shell.signOut')}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-2.5">
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="w-full py-2 px-3 rounded-xl bg-[#0E1015] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#0E1015] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer tactile-btn-shadow"
              >
                <LogIn className="w-3.5 h-3.5 stroke-[1.75]" />
                {!collapsed && <span>{t('shell.signIn')}</span>}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`w-full max-w-full bg-[#F8F9FC] dark:bg-[#09090B] text-[#0E1015] dark:text-zinc-100 flex overflow-x-hidden ${
        activeModule === 'cashier' ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Desktop Collapsible Sidebar Rail (RTL-safe border-e) */}
      <aside
        data-testid="mbiteos-sidebar-rail"
        className={`hidden lg:flex flex-col shrink-0 bg-[#F8F9FC] dark:bg-[#09090B] border-e border-[#E4E7EC] dark:border-[#27272A] sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[252px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="MbiteOS Mobile Navigation"
          className="lg:hidden fixed inset-0 z-50 flex bg-[#0E1015]/40 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <aside className="w-[260px] max-w-[85vw] h-full bg-[#F8F9FC] dark:bg-[#09090B] border-e border-[#E4E7EC] dark:border-[#27272A] shadow-2xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Right Main Column: 56px Top Command Bar + Active Workspace View */}
      <div
        className={`flex-1 min-w-0 max-w-full flex flex-col ${
          activeModule === 'cashier' ? 'min-h-screen lg:h-full lg:min-h-0' : ''
        }`}
      >
        <header
          data-testid="mbiteos-top-command-bar"
          className={`z-30 h-14 w-full bg-white/85 dark:bg-[#111113]/85 backdrop-blur-md border-b border-[#E4E4E7] dark:border-[#27272A] px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 ${
            activeModule === 'cashier' ? 'sticky top-0 lg:static' : 'sticky top-0'
          }`}
        >
          {/* Left: Mobile Drawer Button + Current Breadcrumb Path */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 hover:bg-zinc-200/70 text-[#09090B] dark:text-zinc-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs min-w-0 flex-1 overflow-hidden whitespace-nowrap">
              <span className="hidden sm:inline font-mono text-[11px] uppercase text-zinc-400 shrink-0">
                {(() => {
                  const sectionMap: Record<string, Parameters<typeof t>[0]> = {
                    'POINT OF SALE': 'nav.section.point_of_sale',
                    'INVENTORY & CATALOG': 'nav.section.inventory_catalog',
                    'FINANCE & LEDGER': 'nav.section.finance_ledger',
                    WORKSPACE: 'nav.section.workspace',
                    'EXTENSIONS & ADMIN': 'nav.section.extensions',
                  };
                  const key = sectionMap[breadcrumb.section.toUpperCase()];
                  return key ? t(key) : breadcrumb.section;
                })()}
              </span>
              <span className="hidden sm:inline text-zinc-300 shrink-0">/</span>
              <span className="font-bold tracking-tight text-[#09090B] dark:text-white truncate block min-w-0">
                {getItemLabel({
                  id: activeModule,
                  label: breadcrumb.page,
                  actionHint: currentRoute === '/app/pos/queue' ? 'open_held_carts' : undefined,
                })}
              </span>
            </div>
          </div>

          {/* Right: ⌘K Quick Search, Offline Queue Telemetry, Language, Currency, Open Register CTA */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!isWorkspaceLocked && activeModule !== 'cashier' && (
              <button
                type="button"
                data-testid="cmd-k-trigger"
                onClick={() => setQuickSearchOpen(true)}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#F7F7F5] hover:bg-zinc-200/60 border border-[#E4E4E7] text-xs text-zinc-600 hover:text-[#09090B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="hidden xl:inline">{t('shell.quickSearch')}</span>
                <kbd dir="ltr" className="hidden sm:inline font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-[#E4E4E7] text-zinc-500">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Live Cloud & Offline Receipt Outbox Status Indicator */}
            <button
              type="button"
              data-testid="topbar-sync-indicator"
              onClick={() => setOfflineSyncModalOpen(true)}
              title="View live cloud status & offline receipt outbox"
              className={`relative hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono text-[10px] font-bold uppercase cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                effectiveOffline || pendingSyncCount > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-[#10B981]/[0.08] border-[#10B981]/30 text-emerald-800'
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-full ring-1 motion-safe:animate-pulse [animation-duration:3s] ${
                  effectiveOffline || pendingSyncCount > 0
                    ? 'ring-amber-400/35'
                    : 'ring-[#10B981]/25'
                }`}
              />
              <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                    effectiveOffline || pendingSyncCount > 0 ? 'bg-amber-500' : 'bg-[#10B981]'
                  }`}
                />
                <span
                  className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                    effectiveOffline || pendingSyncCount > 0 ? 'bg-amber-500' : 'bg-[#10B981]'
                  }`}
                />
              </span>
              <span className="relative">
                {effectiveOffline
                  ? pendingSyncCount > 0
                    ? `OFFLINE CHECKOUT MODE · ${pendingSyncCount} QUEUED`
                    : 'OFFLINE CHECKOUT MODE · Catalog Cached'
                  : cloudSyncState?.provider === 'indexeddb_local' ||
                    cloudSyncState?.connectionStatus === 'local_cache_only'
                  ? 'FIREBASE CONFIG REQUIRED'
                  : pendingSyncCount > 0
                  ? `ONLINE · ${pendingSyncCount} QUEUED`
                  : 'ONLINE · FIRESTORE LIVE'}
              </span>
            </button>

            {/* Quick Globe Language Switcher (UI Language + EN/AR Bilingual Receipts) */}
            <TopBarLanguageSwitcher
              onOpenFullSettings={() => {
                if (typeof window !== 'undefined') {
                  window.location.hash = '#region-tax';
                }
                navigateTo('/workspace/branches', 'branches_hub');
              }}
            />

            {/* Searchable Global Country & Currency Quick Switcher */}
            <TopBarLocaleQuickSwitcher
              countryIso2={activeGlobalCountry.iso2}
              currencyCode={activeCurrencyCode}
              onSelectCountry={(iso2) => applyCountryDefaults(iso2)}
              onSelectCurrency={(code) => setBusinessCurrencyOverride(code)}
              onOpenFullSettings={() => {
                if (typeof window !== 'undefined') {
                  window.location.hash = '#region-tax';
                }
                navigateTo('/workspace/branches', 'branches_hub');
              }}
            />

            {/* Compact Trial Status Pill in Top Navigation Bar */}
            {!isSuperAdminRole(currentUser?.role) &&
              !isWorkspaceLocked &&
              trialCountdown.shouldShowTrialPromptBanner && (
                <button
                  type="button"
                  data-testid="topbar-trial-pill"
                  onClick={() => navigateTo('/app/billing', 'billing')}
                  className={`items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    trialBannerDismissed ? 'inline-flex' : 'hidden xl:inline-flex'
                  } ${
                    trialCountdown.isExpiringSoon
                      ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/30 text-[#E11D48] hover:bg-[#E11D48]/15'
                      : 'bg-[#EEF0FF] border-[#2563EB]/25 text-[#2563EB] hover:bg-[#E0E7FF]'
                  }`}
                >
                  <span className="font-mono tabular-nums">
                    Trial: {trialCountdown.daysRemaining}d left
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Upgrade</span>
                </button>
              )}

            {/* Subtle Alerts Bell Icon */}
            {!isWorkspaceLocked && canViewAlertsBell && (
              <button
                type="button"
                data-testid="topbar-alerts-bell"
                onClick={() => navigateTo('/app/dashboard/ai-sentinel', 'ai_sentinel')}
                aria-label={
                  unresolvedAlertsCount > 0
                    ? `Alerts (${unresolvedAlertsCount} unresolved)`
                    : 'Alerts'
                }
                title={
                  unresolvedAlertsCount > 0
                    ? `${unresolvedAlertsCount} unresolved alerts`
                    : 'Alerts'
                }
                className={`relative w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  activeModule === 'ai_sentinel'
                    ? 'bg-[#09090B] border-[#09090B] text-white'
                    : 'bg-white border-[#E4E4E7] text-zinc-600 hover:bg-[#F7F7F5] hover:text-[#09090B]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {unresolvedAlertsCount > 0 && (
                  <span
                    dir="ltr"
                    className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D48] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums"
                  >
                    {unresolvedAlertsCount}
                  </span>
                )}
              </button>
            )}

            {/* Primary Obsidian CTA: Open Register ↗ or Payment Required CTA when locked */}
            {isWorkspaceLocked ? (
              <button
                type="button"
                data-testid="topbar-payment-required-btn"
                onClick={() => navigateTo('/app/billing', 'billing')}
                className="px-3 py-1.5 rounded-full bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Pay to Unlock</span>
              </button>
            ) : (
              activeModule !== 'cashier' &&
              workspaceMode !== 'b2b_invoicing_only' && (
                <button
                  type="button"
                  data-testid="topbar-open-register-btn"
                  onClick={() => navigateTo('/app/pos', 'cashier')}
                  className="px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition-colors tactile-btn-shadow whitespace-nowrap shrink-0"
                >
                  <span className="hidden min-[380px]:inline">{t('shell.openRegister')}</span>
                  <span className="min-[380px]:hidden">POS</span>
                  <ArrowUpRight className={`w-3.5 h-3.5 ${isRtl ? '-scale-x-100' : ''}`} />
                </button>
              )
            )}
          </div>
        </header>

        {/* 30-Day Trial Countdown / Hard Lockout Payment Banner */}
        {!isSuperAdminRole(currentUser?.role) &&
          (isWorkspaceLocked ? (
            <div
              role="alert"
              data-testid="shell-trial-locked-banner"
              className="shrink-0 bg-[#E11D48] text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs border-b border-[#BE123C]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 shrink-0" />
                <span className="font-semibold">
                  Your 30-day free trial has ended. Workspace &amp; POS access is blocked until payment is completed.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/billing', 'billing')}
                className="px-3 py-1 rounded-full bg-white text-[#E11D48] hover:bg-zinc-100 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Make Payment to Unlock</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            trialCountdown.shouldShowTrialPromptBanner &&
            !trialBannerDismissed && (
              <div
                role="status"
                data-testid="shell-trial-countdown-banner"
                className={`shrink-0 border-b px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
                  trialCountdown.isExpiringSoon
                    ? 'bg-[#E11D48]/[0.07] border-[#E11D48]/25 text-[#BE123C] dark:text-[#FDA4AF]'
                    : 'bg-[#EEF0FF]/70 border-[#E4E4E7] dark:border-[#27272A] dark:bg-[#2563EB]/10 text-[#0E1015] dark:text-zinc-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />
                  <span className="font-medium leading-snug">
                    <strong>30-Day Free Trial:</strong>{' '}
                    <span className="font-mono font-bold tabular-nums">
                      {trialCountdown.daysRemaining} day{trialCountdown.daysRemaining === 1 ? '' : 's'}
                    </span>{' '}
                    left (ends{' '}
                    <span className="font-mono tabular-nums">
                      {new Date(subscription.expiresAt).toISOString().slice(0, 10)}
                    </span>
                    ).
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigateTo('/app/billing', 'billing')}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                      trialCountdown.isExpiringSoon
                        ? 'bg-[#E11D48] text-white hover:bg-[#BE123C]'
                        : 'bg-[#09090B] text-white hover:bg-zinc-800 dark:bg-white dark:text-[#09090B]'
                    }`}
                  >
                    <span>Activate Plan &amp; Pay</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="dismiss-trial-banner-btn"
                    onClick={() => setTrialBannerDismissed(true)}
                    aria-label="Dismiss trial banner"
                    className="p-1 rounded-lg text-zinc-500 hover:text-[#09090B] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          ))}

        {/* Optional Global Platform Announcement Banner (Controlled by Super Admin) */}
        {platformBillingConfig.announcement.enabled &&
          dismissedAnnouncementAt !== platformBillingConfig.announcement.updatedAt && (
            <div
              role="status"
              className={`shrink-0 border-b px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs ${
                platformBillingConfig.announcement.tone === 'alert'
                  ? 'bg-[#E11D48]/10 border-[#E11D48]/25 text-[#BE123C]'
                  : platformBillingConfig.announcement.tone === 'success'
                  ? 'bg-[#10B981]/10 border-[#10B981]/25 text-[#047857]'
                  : 'bg-[#2563EB]/10 border-[#2563EB]/25 text-[#1D4ED8]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold shrink-0">
                  {platformBillingConfig.announcement.title}:
                </span>
                <span className="truncate">{platformBillingConfig.announcement.message}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDismissedAnnouncementAt(platformBillingConfig.announcement.updatedAt)
                }
                aria-label="Dismiss announcement"
                className="p-1 rounded hover:bg-black/5 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

        {/* Main Active Content Surface */}
        <main
          className={`flex-1 w-full max-w-full min-w-0 overflow-x-hidden ${
            activeModule === 'cashier' ? 'min-h-0 flex flex-col lg:overflow-hidden pb-0' : 'pb-24'
          }`}
        >
          {!isWorkspaceLocked &&
            activeBusiness?.hasSampleData &&
            !activeBusiness.sampleDataBannerDismissed && (
              <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 pt-4">
                <SampleDataBanner />
              </div>
            )}
          {children}
        </main>
      </div>

      {/* ⌘K Quick Search & Barcode Jump Modal */}
      {quickSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Search and Barcode Jump"
          data-testid="cmd-k-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/40 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuickSearchOpen(false);
          }}
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E4E4E7] flex items-center gap-3">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                placeholder="Scan barcode, type SKU, product name, or jump to module..."
                value={quickSearchQuery}
                onChange={(e) => setQuickSearchQuery(e.target.value)}
                className="flex-1 bg-transparent text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setQuickSearchOpen(false)}
                className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[#E4E4E7] bg-[#F7F7F5] text-zinc-500 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-[#E4E4E7]">
              {quickJumpMatches.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No matching SKUs or workspace modules for &ldquo;{quickSearchQuery}&rdquo;.
                </div>
              ) : (
                quickJumpMatches.map((match) =>
                  match.moduleId === 'storefront_settings' ? (
                    <a
                      key={match.id}
                      href={storefrontLaunchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        setQuickSearchOpen(false);
                        setQuickSearchQuery('');
                      }}
                      className="w-full text-start px-4 py-3 hover:bg-[#F7F7F5] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#09090B] truncate">{match.title} ↗</div>
                        <div dir="ltr" className="font-mono text-[10px] text-zinc-500 truncate mt-0.5 text-start">
                          {match.subtitle}
                        </div>
                      </div>
                      <span dir="ltr" className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600 shrink-0">
                        {match.badge}
                      </span>
                    </a>
                  ) : (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => {
                        if (match.type === 'product' && match.product) {
                          addToCart(match.product, 'single');
                          navigateTo('/app/pos', 'cashier');
                        } else if (match.moduleId && match.route) {
                          navigateTo(match.route as any, match.moduleId);
                        }
                        setQuickSearchOpen(false);
                        setQuickSearchQuery('');
                      }}
                      className="w-full text-start px-4 py-3 hover:bg-[#F7F7F5] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#09090B] truncate">{match.title}</div>
                        <div dir="ltr" className="font-mono text-[10px] text-zinc-500 truncate mt-0.5 text-start">
                          {match.subtitle}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {match.product && (
                          <span dir="ltr" className="font-mono text-xs font-bold text-[#09090B] tabular-nums">
                            {formatAmount(match.product.price)}
                          </span>
                        )}
                        <span dir="ltr" className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                          {match.badge}
                        </span>
                      </div>
                    </button>
                  )
                )
              )}
            </div>
          </div>
        </div>
      )}

      {/* Offline Sales Sync Modal (triggered from sidebar status pill or topbar sync badge) */}
      <OfflineSyncModal
        isOpen={offlineSyncModalOpen}
        onClose={() => setOfflineSyncModalOpen(false)}
      />

      {/* In-App Merchant Support Hub Slide-Over Drawer */}
      <SupportHubDrawer
        isOpen={merchantSupportOpen}
        onClose={() => setMerchantSupportOpen(false)}
        mode="in_app_merchant"
        initialTab="open"
      />
    </div>
  );
};
