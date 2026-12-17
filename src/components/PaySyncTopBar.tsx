import React from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { ActiveModule } from '../types/paysync';
import { getAudioEnabled, setAudioEnabled } from '../utils/speech';
import { COUNTRY_PROFILES, CountryCode } from '../utils/paymentAdapters';
import { BUSINESS_VERTICAL_CONFIGS } from '../utils/multiVerticalLogic';
import {
  Store,
  ShoppingCart,
  Package,
  BookOpen,
  LayoutDashboard,
  ShieldAlert,
  Wifi,
  WifiOff,
  Volume2,
  VolumeX,
  ChevronDown,
  MapPin,
  Check,
  Globe,
  CreditCard,
  LogIn,
  LogOut,
  Bot,
  Users,
  Coins,
  Landmark,
  Gift,
  Radar,
  Clock,
  Building2,
  UserCheck,
  Menu,
  X,
  Printer,
  Lock,
  Compass,
} from 'lucide-react';
import { canAccessModule } from '../utils/rbacLogic';
import { getTierFeatureEntitlements } from '../utils/routeAndTierGuardLogic';
import { PWAInstallButton } from './PWAInstallButton';
import { resolveMbiteStorefrontUrl } from '../utils/ecosystemLinksLogic';

export const PaySyncTopBar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    currentTenant,
    tenants,
    setCurrentTenant,
    isOffline,
    toggleOffline,
    offlineQueue,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    currentUser,
    isAuthenticated,
    logout,
    navigateTo,
    selectedCountry,
    countryProfile,
    setCountryProfile,
    activeShiftSession,
    aiAutopilotInsights,
    businessVertical,
    subscription,
    updateSubscriptionState,
    parkedOrders,
    setIsQueueDrawerOpen,
    formatAmount,
    activeBusiness,
    bankAccounts,
  } = usePaySync();

  const externalStorefrontUrl = React.useMemo(() => {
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
            currencyCode: activeBusiness.currencyCode,
          }
        : null,
    });
  }, [activeBusiness, activeBranchId, bankAccounts, currentUser]);

  const tierEntitlements = getTierFeatureEntitlements(subscription.tier);
  const isLiteTier = subscription.tier === 'Starter';

  const [audioActive, setAudioActiveState] = React.useState<boolean>(getAudioEnabled());
  const [branchDropdownOpen, setBranchDropdownOpen] = React.useState<boolean>(false);
  const [userDropdownOpen, setUserDropdownOpen] = React.useState<boolean>(false);
  const [countryDropdownOpen, setCountryDropdownOpen] = React.useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState<boolean>(false);

  const toggleAudio = () => {
    const next = !audioActive;
    setAudioEnabled(next);
    setAudioActiveState(next);
  };

  const unreadAiCount = aiAutopilotInsights.filter((ins) => !ins.isRead).length;

  const navItems: { id: ActiveModule; label: string; shortLabel: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'landing', label: 'Public Portal', shortLabel: 'Home', icon: <Store className="w-4 h-4" /> },
    {
      id: 'cashier',
      label: 'Cashier POS',
      shortLabel: 'POS Till',
      icon: <ShoppingCart className="w-4 h-4" />,
    },
    {
      id: 'branches_hub',
      label: 'Branches & Managers',
      shortLabel: 'Branches',
      icon: <Building2 className="w-4 h-4 text-blue-400" />,
    },
    {
      id: 'business_profile',
      label: 'Business Type & Verticals',
      shortLabel: 'Verticals',
      icon: <Store className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'inventory',
      label: 'Branch Inventory & SKUs',
      shortLabel: 'Inventory',
      icon: <Package className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'storefront_settings',
      label: 'Mbite Storefront',
      shortLabel: 'Mbite Store',
      icon: <Store className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'hardware_hub',
      label: 'Hardware & Peripherals',
      shortLabel: 'Hardware',
      icon: <Printer className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'shifts_hub',
      label: 'Shift & Terminal Binding',
      shortLabel: 'Shifts',
      icon: <Clock className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'bank_accounts',
      label: 'Bank Account Vault',
      shortLabel: 'Vault',
      icon: <Landmark className="w-4 h-4 text-emerald-400" />,
    },
    {
      id: 'campaigns_hub',
      label: 'Loyalty & Gift Cards',
      shortLabel: 'Rewards',
      icon: <Gift className="w-4 h-4 text-amber-400" />,
    },
    {
      id: 'ai_sentinel',
      label: 'AI Autopilot Sentinel',
      shortLabel: 'Autopilot',
      icon: <Radar className="w-4 h-4 text-blue-400" />,
      badge: unreadAiCount > 0 ? unreadAiCount : undefined,
    },
    { id: 'bookkeeping', label: 'Bookkeeping & P&L', shortLabel: 'P&L', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'owner', label: 'Owner Dashboard', shortLabel: 'Owner', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'team_roles', label: 'Team Roles & RBAC', shortLabel: 'Team', icon: <Users className="w-4 h-4 text-indigo-400" /> },
    { id: 'regional_setup', label: 'Regional Setup', shortLabel: 'Region', icon: <Globe className="w-4 h-4 text-emerald-400" /> },
    { id: 'billing', label: 'SaaS Billing', shortLabel: 'Billing', icon: <CreditCard className="w-4 h-4 text-emerald-400" /> },
    { id: 'agent_portal', label: 'Sales Agent Portal', shortLabel: 'Agents', icon: <Users className="w-4 h-4 text-emerald-400" /> },
    { id: 'copilot', label: 'AI Copilot', shortLabel: 'Copilot', icon: <Bot className="w-4 h-4 text-blue-400" /> },
    { id: 'superadmin', label: 'SaaS Super Admin', shortLabel: 'Admin', icon: <ShieldAlert className="w-4 h-4 text-amber-400" /> },
  ];

  // RBAC + Lite Tier filtered navigation: Hide AI Autopilot Sentinel on Lite Tier
  const visibleNavItems = navItems.filter((item) => {
    if (isLiteTier && item.id === 'ai_sentinel') return false;
    if (!currentUser) return item.id === 'landing' || item.id === 'cashier';
    const access = canAccessModule(currentUser.role, item.id);
    return access.allowed;
  });

  const handleModuleNavigation = (moduleId: ActiveModule) => {
    setMobileMenuOpen(false);
    if (moduleId === 'branches_hub') {
      navigateTo('/app/dashboard/branches', 'branches_hub');
    } else if (moduleId === 'business_profile') {
      navigateTo('/app/dashboard/settings/business-profile', 'business_profile');
    } else if (moduleId === 'inventory') {
      navigateTo('/app/dashboard/inventory', 'inventory');
    } else if (moduleId === 'storefront_settings') {
      navigateTo('/app/dashboard/mbite', 'storefront_settings');
    } else if (moduleId === 'hardware_hub') {
      navigateTo('/app/dashboard/settings/hardware', 'hardware_hub');
    } else if (moduleId === 'shifts_hub') {
      navigateTo('/app/dashboard/shifts', 'shifts_hub');
    } else if (moduleId === 'campaigns_hub') {
      navigateTo('/app/dashboard/campaigns', 'campaigns_hub');
    } else if (moduleId === 'ai_sentinel') {
      navigateTo('/app/dashboard/ai-sentinel', 'ai_sentinel');
    } else if (moduleId === 'bank_accounts') {
      navigateTo('/app/dashboard/settings/bank-accounts', 'bank_accounts');
    } else if (moduleId === 'regional_setup') {
      navigateTo('/app/dashboard/settings/regional-setup', 'regional_setup');
    } else if (moduleId === 'team_roles') {
      navigateTo('/app/dashboard/settings/team-roles', 'team_roles');
    } else if (moduleId === 'billing') {
      navigateTo('/app/dashboard/settings/billing', 'billing');
    } else if (moduleId === 'agent_portal') {
      navigateTo('/app/agent/dashboard', 'agent_portal');
    } else if (moduleId === 'admin_agents') {
      navigateTo('/app/dashboard/admin/agents', 'admin_agents');
    } else if (moduleId === 'cashier') {
      navigateTo('/app/pos', 'cashier');
    } else if (moduleId === 'landing') {
      navigateTo('/', 'landing');
    } else {
      navigateTo('/app/dashboard', moduleId);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white shadow-md">
        {/* Tier 1: Platform Command & Global Context Bar */}
        <div className="bg-slate-950 px-3 sm:px-4 lg:px-6 py-2 text-xs flex items-center justify-between gap-3 border-b border-slate-800/80 w-full">
          {/* Left: Brand Logo, Branch Switcher, Country Selector & Context Badges */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Brand Logo */}
            <div
              onClick={() => setActiveModule('landing')}
              className="flex items-center gap-1.5 sm:gap-2 cursor-pointer hover:opacity-90 transition shrink-0"
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#09090B] flex items-center justify-center font-extrabold text-white text-sm sm:text-base shadow-md shrink-0">
                M
              </div>
              <div className="flex items-center gap-1">
                <span className="font-extrabold tracking-tight text-sm sm:text-base text-white">Mbite</span>
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-400 px-1 py-0.2 rounded border border-blue-500/30">
                  OS
                </span>
              </div>
            </div>

            {/* Persistent Branch Switcher Dropdown */}
            <div className="relative min-w-0 shrink-0">
              <button
                type="button"
                onClick={() => setBranchDropdownOpen(!branchDropdownOpen)}
                className="flex items-center gap-1 sm:gap-1.5 bg-slate-800/90 hover:bg-slate-800 text-white text-xs font-semibold px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 transition shadow-xs cursor-pointer max-w-full"
                title="Switch active branch context"
              >
                <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span className="font-bold text-slate-100 max-w-[80px] sm:max-w-[140px] truncate">
                  {activeBranchId === 'all' ? 'All Branches' : activeBranch.name.split(' (')[0]}
                </span>
                <span className="hidden md:inline text-[10px] px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 font-mono font-medium border border-blue-500/30 shrink-0">
                  {activeBranchId === 'all' ? 'Consolidated' : activeBranch.code}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {branchDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-72 sm:w-84 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 text-xs divide-y divide-slate-800">
                  <div className="px-3 py-2 text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Switch Active Store Branch</span>
                    <button
                      type="button"
                      onClick={() => {
                        setBranchDropdownOpen(false);
                        navigateTo('/app/dashboard/settings/branches', 'branches_hub');
                      }}
                      className="text-blue-400 hover:text-blue-300 font-bold cursor-pointer"
                    >
                      + Add / Edit Branches
                    </button>
                  </div>

                  <div className="py-1 max-h-72 overflow-y-auto">
                    {!tierEntitlements.allowMultiBranchSwitching && (
                      <div className="px-3 py-2 bg-amber-950/60 border-b border-amber-500/30 text-[11px] text-amber-300 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 font-semibold">
                          <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                          <span>Lite Plan: 1 Branch Limit</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBranchDropdownOpen(false);
                            navigateTo('/app/billing', 'billing');
                          }}
                          className="text-[10px] font-mono font-bold underline text-amber-200 hover:text-white cursor-pointer"
                        >
                          Upgrade to Pro →
                        </button>
                      </div>
                    )}
                    {branches.map((b, idx) => {
                      const isSelected = activeBranchId === b.id;
                      const isLockedByLiteTier = !tierEntitlements.allowMultiBranchSwitching && idx > 0;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            if (isLockedByLiteTier) {
                              setBranchDropdownOpen(false);
                              navigateTo('/app/billing', 'billing');
                              return;
                            }
                            setActiveBranchId(b.id);
                            setBranchDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2.5 flex items-start justify-between hover:bg-slate-800/80 transition cursor-pointer ${
                            isSelected ? 'bg-blue-600/20 text-blue-300 font-bold' : 'text-slate-200'
                          } ${isLockedByLiteTier ? 'opacity-60' : ''}`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm">📍</span>
                              <span className="font-semibold text-white">{b.name}</span>
                              {isLockedByLiteTier && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-mono uppercase">
                                  <Lock className="w-2.5 h-2.5" /> Pro
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400 pl-4">{b.address}</div>
                            <div className="text-[10px] text-blue-300 pl-4 font-medium">
                              Manager: <strong>{b.managerName || 'Assigned'}</strong>
                            </div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-blue-400 shrink-0 mt-1" />}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        if (!tierEntitlements.allowMultiBranchSwitching) {
                          setBranchDropdownOpen(false);
                          navigateTo('/app/billing', 'billing');
                          return;
                        }
                        setActiveBranchId('all');
                        setBranchDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 flex items-start justify-between hover:bg-slate-800/80 transition border-t border-slate-800 cursor-pointer ${
                        activeBranchId === 'all' ? 'bg-blue-600/20 text-blue-300 font-bold' : 'text-slate-200'
                      } ${!tierEntitlements.allowMultiBranchSwitching ? 'opacity-60' : ''}`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="font-semibold text-white">🌐 All Branches (Consolidated)</span>
                          {!tierEntitlements.allowMultiBranchSwitching && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-mono uppercase">
                              <Lock className="w-2.5 h-2.5" /> Pro
                            </span>
                          )}
                        </div>
                      </div>
                      {activeBranchId === 'all' && <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Persistent Country / Regional Currency Switcher Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
                className="flex items-center gap-1.5 bg-slate-800/90 hover:bg-slate-800 text-white text-xs font-semibold px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 transition shadow-xs cursor-pointer"
                title="Switch Country Profile & Regional Payment Rails"
              >
                <span className="text-sm">{countryProfile.flag}</span>
                <span className="font-bold text-slate-100 hidden sm:inline">{countryProfile.code}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono font-medium border border-emerald-500/30 shrink-0">
                  {countryProfile.symbol} {countryProfile.currency}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {countryDropdownOpen && (
                <div className="absolute left-0 mt-1.5 w-76 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 text-xs divide-y divide-slate-800">
                  <div className="px-3 py-2 text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-between">
                    <span>Merchant Country & Tax Profile</span>
                    <span className="text-emerald-400 font-mono text-[9px] uppercase">Multi-Region</span>
                  </div>
                  <div className="py-1">
                    {(Object.keys(COUNTRY_PROFILES) as CountryCode[]).map((code) => {
                      const profile = COUNTRY_PROFILES[code];
                      const isSelected = selectedCountry === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => {
                            setCountryProfile(code);
                            setCountryDropdownOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-800/80 transition cursor-pointer ${
                            isSelected ? 'bg-emerald-600/20 text-emerald-300 font-bold' : 'text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-base">{profile.flag}</span>
                            <span className="font-semibold text-white">{profile.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 font-mono border border-slate-700">
                              {profile.currency} ({profile.symbol})
                            </span>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0 ml-2" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Business Vertical Pill (hidden on narrow/standard screens to prevent crowding) */}
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/settings/business-profile', 'business_profile')}
              className="hidden 2xl:inline-flex items-center gap-1.5 bg-blue-950/90 border border-blue-500/40 px-2.5 py-1 rounded-lg text-blue-300 font-bold shrink-0 cursor-pointer hover:bg-blue-900 transition"
              title="Switch Business Vertical or Configure Store Profile"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>{BUSINESS_VERTICAL_CONFIGS[businessVertical].label}</span>
            </button>

            {/* Branch Manager Badge (hidden on compact screens) */}
            <div className="hidden 2xl:inline-flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 px-2.5 py-1 rounded-lg text-slate-300 shrink-0 text-[11px]">
              <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-slate-400">Manager:</span>
              <span className="font-semibold text-white truncate max-w-[110px]">
                {activeBranchId === 'all'
                  ? 'All Branch Managers'
                  : activeBranch.managerName || 'Assigned Manager'}
              </span>
            </div>
          </div>

          {/* Right: Plan Tier Switcher, Shift Float, Network Resilience, Profile & Mobile Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 justify-end">
            {/* Quick Plan Tier Toggle */}
            <button
              type="button"
              onClick={() => {
                const nextTier = isLiteTier ? 'Growth' : 'Starter';
                updateSubscriptionState({
                  tier: nextTier,
                  status: 'active',
                  monthlyPrice: nextTier === 'Starter' ? 6500 : 15000,
                  branchesIncluded: nextTier === 'Starter' ? 1 : 5,
                  terminalsIncluded: nextTier === 'Starter' ? 2 : 15,
                });
                if (nextTier === 'Starter' && activeBranchId === 'all') {
                  setActiveBranchId(branches[0]?.id || 'ikeja');
                }
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition cursor-pointer shrink-0 ${
                isLiteTier
                  ? 'bg-emerald-950/90 hover:bg-emerald-900 border-emerald-500/50 text-emerald-300'
                  : 'bg-blue-950/90 hover:bg-blue-900 border-blue-500/50 text-blue-300'
              }`}
              title={`Click to switch between Starter (${formatAmount(6500)}/mo) and Pro (${formatAmount(15000)}/mo)`}
            >
              <span>{isLiteTier ? `Plan: Lite ${formatAmount(6500)}` : `Plan: Pro ${formatAmount(15000)}`}</span>
            </button>

            {/* Held Carts Indicator */}
            <button
              type="button"
              onClick={() => {
                navigateTo('/app/pos/queue', 'cashier');
                setIsQueueDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2563EB]/15 hover:bg-[#2563EB]/25 border border-[#2563EB]/40 text-blue-200 text-[11px] font-semibold transition cursor-pointer font-mono tabular-nums shrink-0"
              title="Open Held Carts Drawer"
            >
              <span>Held Carts ({parkedOrders.length})</span>
            </button>

            {/* Active Drawer Shift Status Pill */}
            {activeShiftSession && activeShiftSession.status === 'active' && (
              <button
                type="button"
                onClick={() => navigateTo('/app/pos', 'cashier')}
                className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-900 transition cursor-pointer font-mono tabular-nums"
                title="Active till drawer float initialized. Click to view POS till."
              >
                <Coins className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>Float: {formatAmount(activeShiftSession.startingFloat)}</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              </button>
            )}

            {/* Onboarding Setup Wizard Button */}
            <button
              type="button"
              onClick={() => navigateTo('/onboarding', 'onboarding')}
              className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold transition cursor-pointer"
              title="Open 4-Step Store Setup & Guided Tour Wizard"
            >
              <Compass className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>Setup Wizard</span>
            </button>

            {/* Installable PWA Button */}
            <div className="hidden 2xl:block">
              <PWAInstallButton />
            </div>

            {/* Live Connectivity & Receipt Outbox Pill (Real navigator.onLine state — no artificial offline toggle) */}
            <button
              type="button"
              onClick={toggleOffline}
              data-testid="paysync-topbar-connectivity-pill"
              className={`relative flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                isOffline
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/50 hover:bg-amber-500/25'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
              }`}
              title={
                isOffline
                  ? 'Offline Checkout Mode · Catalog Cached — click to retry sync when internet returns'
                  : 'Connected to Live Cloud — click to refresh cloud sync'
              }
            >
              <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                <span
                  className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                    isOffline ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                    isOffline ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                />
              </span>
              {isOffline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden md:inline">OFFLINE CHECKOUT MODE · Catalog Cached</span>
                  <span className="md:hidden">OFFLINE</span>
                  {offlineQueue.length > 0 && (
                    <span className="bg-amber-500 text-black text-[10px] px-1.5 py-0.2 rounded-full font-bold shrink-0">
                      {offlineQueue.length}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="hidden sm:inline">ONLINE · FIRESTORE LIVE</span>
                </>
              )}
            </button>

            {/* Voice Alert Toggle */}
            <button
              type="button"
              onClick={toggleAudio}
              className="hidden xl:inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
              title={audioActive ? 'Voice alerts active' : 'Voice alerts muted'}
            >
              {audioActive ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span className="hidden 2xl:inline">{audioActive ? 'Voice ON' : 'Voice OFF'}</span>
            </button>

            {/* User Role Switcher Dropdown */}
            <div className="relative shrink-0">
              {isAuthenticated && currentUser ? (
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                  className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border border-slate-700 transition cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="max-w-[75px] sm:max-w-[110px] truncate font-semibold">{currentUser.name}</span>
                  <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-blue-600/30 text-blue-300 font-bold border border-blue-500/30 shrink-0">
                    {currentUser.role}
                  </span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateTo('/app/login')}
                  className="flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign In</span>
                </button>
              )}

              {userDropdownOpen && isAuthenticated && (
                <div className="absolute right-0 mt-1.5 w-60 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-slate-800">
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Signed In Account
                    </div>
                    <div className="font-semibold text-white truncate mt-0.5">
                      {currentUser?.name || 'Active User'}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {currentUser?.email || currentUser?.phone || currentUser?.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUserDropdownOpen(false);
                      navigateTo('/app/login');
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-center justify-between text-slate-200 cursor-pointer"
                  >
                    <span>Switch Account</span>
                  </button>
                  <div className="border-t border-slate-800 mt-1 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setUserDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 text-rose-400 hover:bg-rose-950/40 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile & Tablet Modules Drawer Toggle (< lg) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-slate-700 cursor-pointer shrink-0"
            >
              {mobileMenuOpen ? <X className="w-3.5 h-3.5 text-rose-400 shrink-0" /> : <Menu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
              <span>Modules</span>
            </button>
          </div>
        </div>

        {/* Tier 2: Dedicated Desktop Module Navigation Ribbon (Desktop / Tablet lg+) */}
        <nav
          aria-label="Desktop Primary Navigation Ribbon"
          className="hidden lg:flex items-center gap-2 px-3 sm:px-4 lg:px-6 py-2 bg-slate-900 border-b border-slate-800 text-white overflow-x-auto scrollbar-none w-full"
        >
          {visibleNavItems.map((item) => {
            const isActive = activeModule === item.id;
            if (item.id === 'storefront_settings') {
              return (
                <a
                  key={item.id}
                  href={externalStorefrontUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer text-slate-300 hover:text-white hover:bg-slate-800/80"
                >
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate">{item.label} ↗</span>
                </a>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleModuleNavigation(item.id)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs font-bold'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
                {item.id === 'ai_sentinel' && !tierEntitlements.allowAiSentinel && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[9px] font-mono uppercase shrink-0">
                    <Lock className="w-2.5 h-2.5" /> Pro
                  </span>
                )}
                {item.badge !== undefined && tierEntitlements.allowAiSentinel && (
                  <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full animate-pulse shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Mobile & Tablet Slide-Down Module Drawer (< lg) */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-slate-950 border-t border-slate-800 px-4 py-4 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
              <span className="font-mono uppercase font-bold text-slate-300">
                All MbiteOS Workspace Modules
              </span>
              <span className="text-[11px] font-mono text-emerald-400">
                Role: {currentUser?.role.toUpperCase() || 'GUEST'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {visibleNavItems.map((item) => {
                const isActive = activeModule === item.id;
                if (item.id === 'storefront_settings') {
                  return (
                    <a
                      key={item.id}
                      href={externalStorefrontUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 p-3 rounded-xl text-xs font-bold text-left border transition cursor-pointer bg-slate-900 text-slate-200 border-slate-800 hover:bg-slate-800"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <span className="truncate">{item.label} ↗</span>
                    </a>
                  );
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleModuleNavigation(item.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-xl text-xs font-bold text-left border transition cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                        : 'bg-slate-900 text-slate-200 border-slate-800 hover:bg-slate-800'
                    }`}
                  >
                    <span className="shrink-0">{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Mobile & Tablet Fixed Bottom Thumb Navigation Bar (< lg) */}
      <nav
        aria-label="Mobile Primary Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0F172A] border-t border-slate-800 text-white px-2 py-1.5 grid grid-cols-5 gap-1 shadow-2xl"
      >
        <button
          type="button"
          onClick={() => handleModuleNavigation('cashier')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
            activeModule === 'cashier' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <ShoppingCart className="w-4 h-4 mb-0.5" />
          <span>POS Till</span>
        </button>

        <button
          type="button"
          onClick={() => handleModuleNavigation('inventory')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
            activeModule === 'inventory' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Package className="w-4 h-4 mb-0.5" />
          <span>Inventory</span>
        </button>

        <button
          type="button"
          onClick={() => handleModuleNavigation('branches_hub')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
            activeModule === 'branches_hub' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4 mb-0.5" />
          <span>Branches</span>
        </button>

        <button
          type="button"
          onClick={() => handleModuleNavigation('shifts_hub')}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
            activeModule === 'shifts_hub' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4 mb-0.5" />
          <span>Shifts</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
            mobileMenuOpen ? 'bg-slate-700 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Menu className="w-4 h-4 mb-0.5" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
};
