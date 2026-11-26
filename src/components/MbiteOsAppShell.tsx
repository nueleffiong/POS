import React, { useEffect, useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { ActiveModule } from '../types/paysync';
import { COUNTRY_PROFILES, CountryCode } from '../utils/paymentAdapters';
import { canAccessModule } from '../utils/rbacLogic';
import { getTierFeatureEntitlements } from '../utils/routeAndTierGuardLogic';
import {
  MBITE_OS_RETAIL_BADGE,
  MBITE_OS_SECONDARY_ITEMS,
  filterQuickJumpMatches,
  getMbiteOsBreadcrumb,
  getMbiteOsSidebarSections,
  type MbiteOsNavItem,
} from '../utils/mbiteOsBrand';
import { MbiteOsLogo } from './MbiteOsLogo';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Globe,
  Landmark,
  LogIn,
  LogOut,
  Menu,
  Package,
  PauseCircle,
  Printer,
  Radar,
  Search,
  ShieldAlert,
  ShoppingCart,
  Store,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

interface MbiteOsAppShellProps {
  children: React.ReactNode;
}

const getNavIcon = (item: MbiteOsNavItem) => {
  if (item.actionHint === 'open_held_carts') return <PauseCircle className="w-4 h-4 shrink-0" />;
  switch (item.id) {
    case 'cashier':
      return <ShoppingCart className="w-4 h-4 shrink-0" />;
    case 'shifts_hub':
      return <Clock className="w-4 h-4 shrink-0" />;
    case 'inventory':
      return <Package className="w-4 h-4 shrink-0" />;
    case 'branches_hub':
      return <Building2 className="w-4 h-4 shrink-0" />;
    case 'storefront_settings':
      return <Store className="w-4 h-4 shrink-0" />;
    case 'bookkeeping':
      return <BookOpen className="w-4 h-4 shrink-0" />;
    case 'bank_accounts':
      return <Landmark className="w-4 h-4 shrink-0" />;
    case 'owner':
      return <BarChart3 className="w-4 h-4 shrink-0" />;
    case 'campaigns_hub':
      return <Users className="w-4 h-4 shrink-0" />;
    case 'team_roles':
      return <Users className="w-4 h-4 shrink-0" />;
    case 'hardware_hub':
      return <Printer className="w-4 h-4 shrink-0" />;
    default:
      return <Store className="w-4 h-4 shrink-0" />;
  }
};

export const MbiteOsAppShell: React.FC<MbiteOsAppShellProps> = ({ children }) => {
  const {
    activeModule,
    currentRoute,
    currentTenant,
    isOffline,
    toggleOffline,
    offlineQueue,
    offlineSyncQueue,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    currentUser,
    isAuthenticated,
    logout,
    loginWithDemoAccount,
    navigateTo,
    selectedCountry,
    countryProfile,
    setCountryProfile,
    subscription,
    parkedOrders,
    setIsQueueDrawerOpen,
    products,
    addToCart,
    formatAmount,
    cashierAnomalies,
  } = usePaySync();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');

  const tierEntitlements = getTierFeatureEntitlements(subscription.tier);
  const isLiteTier = subscription.tier === 'Starter';

  const pendingSyncCount =
    offlineQueue.length +
    offlineSyncQueue.filter(
      (item) => item.status === 'pending_sync' || item.status === 'conflict_flagged'
    ).length;

  const unresolvedAlertsCount = useMemo(
    () => cashierAnomalies.filter((a) => a.status !== 'resolved').length,
    [cashierAnomalies]
  );

  const canViewAlertsBell =
    !isLiteTier &&
    Boolean(currentUser) &&
    canAccessModule(currentUser!.role, 'ai_sentinel').allowed;

  const sidebarSections = useMemo(
    () => getMbiteOsSidebarSections({ role: currentUser?.role, isLiteTier }),
    [currentUser?.role, isLiteTier]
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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
        setBranchMenuOpen(false);
        setUserMenuOpen(false);
        setCountryMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleNavClick = (item: MbiteOsNavItem) => {
    setMobileDrawerOpen(false);
    if (item.actionHint === 'open_held_carts') {
      navigateTo('/app/pos/queue', 'cashier');
      setIsQueueDrawerOpen(true);
      return;
    }
    navigateTo(item.route as any, item.id);
  };

  const handleSecondaryClick = (moduleId: ActiveModule, route: string) => {
    setMobileDrawerOpen(false);
    navigateTo(route as any, moduleId);
  };

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex flex-col h-full">
      {/* Top Brand Header & Collapse Control */}
      <div className="h-14 px-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-2 shrink-0">
        <MbiteOsLogo
          compact={collapsed}
          badge={collapsed ? null : MBITE_OS_RETAIL_BADGE}
          onClick={() => navigateTo('/', 'landing')}
        />
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex w-7 h-7 rounded-lg border border-[#E4E4E7] bg-white hover:bg-zinc-100 text-zinc-600 hover:text-[#09090B] items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Close navigation sidebar"
          className="lg:hidden w-7 h-7 rounded-lg border border-[#E4E4E7] bg-white text-zinc-600 flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Pinned Store / Branch Switcher Card with Live Network Status */}
      {!collapsed && (
        <div className="p-3 border-b border-[#E4E4E7] shrink-0 relative">
          <button
            type="button"
            data-testid="sidebar-branch-switcher"
            onClick={() => setBranchMenuOpen((o) => !o)}
            className="w-full text-left p-3 rounded-xl bg-white border border-[#E4E4E7] hover:border-[#09090B]/40 spatial-card transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#09090B] tracking-tight truncate">
                  {currentTenant?.businessName || 'MbiteOS Retail'}
                </div>
                <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                  {activeBranchId === 'all' ? 'All Branches (Consolidated)' : activeBranch.name}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#E4E4E7]/80">
              <span
                data-testid="sidebar-network-pill"
                className={`font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1.5 ${
                  isOffline ? 'text-[#E11D48]' : 'text-[#10B981]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOffline ? 'bg-[#E11D48]' : 'bg-[#10B981]'
                  }`}
                />
                {isOffline ? 'OFFLINE MODE' : 'ONLINE & SYNCED'}
              </span>
              <span className="font-mono text-[10px] text-zinc-500">
                {activeBranchId === 'all' ? 'ALL' : activeBranch.code}
              </span>
            </div>
          </button>

          {branchMenuOpen && (
            <div className="absolute left-3 right-3 mt-1.5 bg-white border border-[#E4E4E7] rounded-xl shadow-xl py-1.5 z-50 text-xs divide-y divide-[#E4E4E7]">
              <div className="px-3 py-1.5 flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  Switch Branch
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBranchMenuOpen(false);
                    navigateTo('/app/dashboard/branches', 'branches_hub');
                  }}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Manage
                </button>
              </div>
              <div className="py-1 max-h-56 overflow-y-auto">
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
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F7F7F5] cursor-pointer ${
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
                  className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#F7F7F5] border-t border-[#E4E4E7] cursor-pointer ${
                    activeBranchId === 'all' ? 'text-[#2563EB] font-semibold' : 'text-zinc-700'
                  }`}
                >
                  <span>All Branches (Consolidated)</span>
                  {activeBranchId === 'all' && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                </button>
              </div>
              <div className="px-3 py-2">
                <button
                  type="button"
                  onClick={() => {
                    toggleOffline();
                    setBranchMenuOpen(false);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[11px] font-mono font-bold text-[#09090B] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isOffline ? (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Go Online &amp; Sync</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-[#E11D48]" />
                      <span>Simulate Offline Mode</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4 Grouped Sidebar Navigation Sections */}
      <nav
        aria-label="MbiteOS Workspace Navigation"
        className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5"
      >
        {sidebarSections.map((section) => (
          <div key={section.id} className="space-y-1">
            {!collapsed && (
              <div className="px-2.5 pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const isHeldCartsItem = item.actionHint === 'open_held_carts';
              const isActive = isHeldCartsItem
                ? currentRoute === '/app/pos/queue'
                : activeModule === item.id && currentRoute !== '/app/pos/queue';

              return (
                <button
                  key={`${section.id}-${item.label}`}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  onClick={() => handleNavClick(item)}
                  className={`w-full flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                  } py-2 rounded-xl text-[13px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#09090B] text-white font-semibold tactile-btn-shadow'
                      : 'text-zinc-700 hover:bg-white hover:text-[#09090B] hover:border-[#E4E4E7]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span className={isActive ? 'text-white' : 'text-zinc-500'}>
                      {getNavIcon(item)}
                    </span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && isHeldCartsItem && parkedOrders.length > 0 && (
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[#2563EB]/10 text-[#2563EB]'
                      }`}
                    >
                      {parkedOrders.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        {/* Secondary / Admin Utilities */}
        {!collapsed && visibleSecondaryItems.length > 0 && (
          <div className="space-y-1 pt-3 border-t border-[#E4E4E7]">
            <div className="px-2.5 pb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              EXTENSIONS &amp; ADMIN
            </div>
            {visibleSecondaryItems.map((item) => {
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSecondaryClick(item.id, item.route)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#2563EB] text-white font-semibold'
                      : 'text-zinc-600 hover:bg-white hover:text-[#09090B]'
                  }`}
                >
                  {item.id === 'ai_sentinel' ? (
                    <Radar className="w-3.5 h-3.5 shrink-0" />
                  ) : item.id === 'billing' ? (
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  ) : item.id === 'regional_setup' ? (
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                  ) : item.id === 'superadmin' ? (
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Users className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Bottom Active User & RBAC Role Switcher */}
      <div className="p-3 border-t border-[#E4E4E7] shrink-0 relative">
        {isAuthenticated && currentUser ? (
          <>
            <button
              type="button"
              data-testid="sidebar-user-switcher"
              onClick={() => setUserMenuOpen((o) => !o)}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center p-2' : 'justify-between p-2.5'
              } rounded-xl bg-white border border-[#E4E4E7] hover:border-[#09090B]/40 transition-colors cursor-pointer`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#09090B] text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                  {currentUser.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                {!collapsed && (
                  <div className="min-w-0 text-left">
                    <div className="text-xs font-bold text-[#09090B] truncate">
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
              {!collapsed && <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
            </button>

            {userMenuOpen && (
              <div className="absolute left-3 right-3 bottom-16 bg-white border border-[#E4E4E7] rounded-xl shadow-2xl py-1.5 z-50 text-xs divide-y divide-[#E4E4E7]">
                <div className="px-3 py-1.5 font-mono text-[10px] font-bold uppercase text-zinc-500">
                  Switch Workspace Role
                </div>
                <div className="py-1">
                  {[
                    { role: 'owner' as const, name: 'Chief Emeka Okafor', sub: 'Owner · Full Access' },
                    { role: 'supervisor' as const, name: 'Babatunde Adeleke', sub: 'Supervisor · PIN 4829' },
                    { role: 'cashier' as const, name: 'Blessing Okon', sub: 'Cashier · Till #01' },
                    { role: 'sales_agent' as const, name: 'Tunde Bakare', sub: 'Sales Agent · Partner' },
                    {
                      role: 'paysyncos_internal_admin' as const,
                      name: 'MbiteOS Platform Admin',
                      sub: 'Super Admin Tower',
                    },
                  ].map((acct) => (
                    <button
                      key={acct.role}
                      type="button"
                      onClick={() => {
                        loginWithDemoAccount(acct.role as any);
                        setUserMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#F7F7F5] transition-colors cursor-pointer"
                    >
                      <div className="font-semibold text-[#09090B]">{acct.name}</div>
                      <div className="font-mono text-[10px] text-zinc-500">{acct.sub}</div>
                    </button>
                  ))}
                </div>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setUserMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-[#E11D48] hover:bg-[#E11D48]/[0.05] flex items-center gap-2 font-semibold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={() => navigateTo('/login')}
            className="w-full py-2 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer tactile-btn-shadow"
          >
            <LogIn className="w-3.5 h-3.5" />
            {!collapsed && <span>Sign In</span>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-[#F7F7F5] text-[#09090B] flex overflow-x-hidden">
      {/* Desktop Collapsible 240px Left Sidebar Rail */}
      <aside
        data-testid="mbiteos-sidebar-rail"
        className={`hidden lg:flex flex-col shrink-0 bg-[#F7F7F5] border-r border-[#E4E4E7] sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[240px]'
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
          className="lg:hidden fixed inset-0 z-50 flex bg-[#09090B]/40 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
        >
          <aside className="w-[260px] max-w-[85vw] h-full bg-[#F7F7F5] border-r border-[#E4E4E7] shadow-2xl">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Right Main Column: 56px Floating Top Command Bar + Active Workspace View */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header
          data-testid="mbiteos-top-command-bar"
          className="sticky top-0 z-30 h-14 bg-white/80 backdrop-blur-md border-b border-[#E4E4E7] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0"
        >
          {/* Left: Mobile Drawer Button + Current Breadcrumb Path */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline font-mono text-[11px] uppercase text-zinc-400">
                {breadcrumb.section}
              </span>
              <span className="hidden sm:inline text-zinc-300">/</span>
              <span className="font-bold tracking-tight text-[#09090B] truncate">
                {breadcrumb.page}
              </span>
            </div>
          </div>

          {/* Right: ⌘K Quick Search, Offline Queue Telemetry, Currency, Open Register CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="cmd-k-trigger"
              onClick={() => setQuickSearchOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F7F7F5] hover:bg-zinc-200/60 border border-[#E4E4E7] text-xs text-zinc-600 hover:text-[#09090B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="hidden md:inline">Quick Search / Barcode Jump</span>
              <kbd className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-[#E4E4E7] text-zinc-500">
                ⌘K
              </kbd>
            </button>

            {/* Offline Queue Telemetry Indicator */}
            <button
              type="button"
              data-testid="topbar-sync-indicator"
              onClick={toggleOffline}
              title="Click to toggle Offline Resilience Mode"
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono text-[10px] font-bold uppercase cursor-pointer transition-colors whitespace-nowrap ${
                isOffline || pendingSyncCount > 0
                  ? 'bg-[#E11D48]/[0.06] border-[#E11D48]/30 text-[#E11D48]'
                  : 'bg-[#10B981]/[0.06] border-[#10B981]/30 text-[#10B981]'
              }`}
            >
              {isOffline ? (
                <WifiOff className="w-3 h-3 shrink-0" />
              ) : (
                <Wifi className="w-3 h-3 shrink-0" />
              )}
              <span>
                {pendingSyncCount > 0
                  ? `[ OFFLINE_QUEUE: ${pendingSyncCount} ]`
                  : isOffline
                  ? '[ OFFLINE_MODE ]'
                  : '[ SYNC: LIVE ]'}
              </span>
            </button>

            {/* Compact Regional Currency Switcher */}
            <div className="relative hidden xl:block">
              <button
                type="button"
                onClick={() => setCountryMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] font-mono text-[11px] font-semibold text-[#09090B] cursor-pointer whitespace-nowrap"
              >
                <span>{countryProfile.flag}</span>
                <span>{countryProfile.currency}</span>
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </button>
              {countryMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 bg-white border border-[#E4E4E7] rounded-xl shadow-xl py-1 z-50 text-xs">
                  {(Object.keys(COUNTRY_PROFILES) as CountryCode[]).map((code) => {
                    const prof = COUNTRY_PROFILES[code];
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => {
                          setCountryProfile(code);
                          setCountryMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-[#F7F7F5] cursor-pointer ${
                          selectedCountry === code ? 'font-bold text-[#2563EB]' : 'text-[#09090B]'
                        }`}
                      >
                        <span>
                          {prof.flag} {prof.name}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">{prof.currency}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Subtle Alerts Bell Icon */}
            {canViewAlertsBell && (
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
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E11D48] text-white font-mono text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unresolvedAlertsCount}
                  </span>
                )}
              </button>
            )}

            {/* Primary Obsidian CTA: Open Register ↗ */}
            <button
              type="button"
              data-testid="topbar-open-register-btn"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-3.5 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors tactile-btn-shadow whitespace-nowrap shrink-0"
            >
              <span>Open Register</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Active Content Surface */}
        <main className="flex-1 w-full min-w-0 pb-24 overflow-x-hidden">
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
                quickJumpMatches.map((match) => (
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
                    className="w-full text-left px-4 py-3 hover:bg-[#F7F7F5] flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#09090B] truncate">{match.title}</div>
                      <div className="font-mono text-[10px] text-zinc-500 truncate mt-0.5">
                        {match.subtitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {match.product && (
                        <span className="font-mono text-xs font-bold text-[#09090B] tabular-nums">
                          {formatAmount(match.product.price)}
                        </span>
                      )}
                      <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                        {match.badge}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
