import React from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { ActiveModule } from '../types/paysync';
import { getAudioEnabled, setAudioEnabled } from '../utils/speech';
import { COUNTRY_PROFILES, CountryCode } from '../utils/paymentAdapters';
import {
  Store,
  ShoppingCart,
  Package,
  BookOpen,
  LayoutDashboard,
  ShieldAlert,
  Zap,
  Wifi,
  WifiOff,
  Volume2,
  VolumeX,
  Radio,
  ChevronDown,
  MapPin,
  Check,
  Globe,
  CreditCard,
  LogIn,
  LogOut,
  Bot,
  Sparkles,
  Cpu,
  Users,
  KeyRound,
  Coins,
  Activity,
  Smartphone,
} from 'lucide-react';
import { canAccessModule } from '../utils/rbacLogic';

export const PaySyncTopBar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    currentTenant,
    tenants,
    setCurrentTenant,
    unclaimedTransfersCount,
    isOffline,
    toggleOffline,
    offlineQueue,
    simulateIncomingWebhook,
    bankRails,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    currentUser,
    isAuthenticated,
    logout,
    loginWithDemoAccount,
    navigateTo,
    nationwideBankAlert,
    dismissNationwideBankAlert,
    activeBranchTopic,
    selectedCountry,
    activeCurrency,
    countryProfile,
    setCountryProfile,
    activeShiftSession,
  } = usePaySync();

  const [audioActive, setAudioActiveState] = React.useState<boolean>(getAudioEnabled());
  const [tenantDropdownOpen, setTenantDropdownOpen] = React.useState<boolean>(false);
  const [branchDropdownOpen, setBranchDropdownOpen] = React.useState<boolean>(false);
  const [userDropdownOpen, setUserDropdownOpen] = React.useState<boolean>(false);
  const [countryDropdownOpen, setCountryDropdownOpen] = React.useState<boolean>(false);

  const toggleAudio = () => {
    const next = !audioActive;
    setAudioEnabled(next);
    setAudioActiveState(next);
  };

  const navItems: { id: ActiveModule; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'landing', label: 'Public Portal', icon: <Store className="w-4 h-4" /> },
    {
      id: 'cashier',
      label: 'Cashier POS & Shield',
      icon: <ShoppingCart className="w-4 h-4" />,
      badge: unclaimedTransfersCount > 0 ? unclaimedTransfersCount : undefined,
    },
    { id: 'inventory', label: 'Inventory & Restock', icon: <Package className="w-4 h-4" /> },
    { id: 'bookkeeping', label: 'Bookkeeping & P&L', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'owner', label: 'Owner Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'ledger_stream',
      label: 'Live Bank Ledger Stream',
      icon: <Activity className="w-4 h-4 text-emerald-400" />,
      badge: unclaimedTransfersCount > 0 ? unclaimedTransfersCount : undefined,
    },
    { id: 'terminals_hub', label: 'Terminals & Virtual Accounts', icon: <Smartphone className="w-4 h-4 text-blue-400" /> },
    { id: 'team_roles', label: 'Team Roles & RBAC', icon: <Users className="w-4 h-4 text-indigo-400" /> },
    { id: 'regional_setup', label: 'Regional Setup', icon: <Globe className="w-4 h-4 text-emerald-400" /> },
    { id: 'hardware_hub', label: 'Payment Rails & Hardware', icon: <Cpu className="w-4 h-4 text-emerald-400" /> },
    { id: 'billing', label: 'SaaS Billing', icon: <CreditCard className="w-4 h-4 text-emerald-400" /> },
    { id: 'copilot', label: 'AI Copilot', icon: <Bot className="w-4 h-4 text-blue-400" /> },
    { id: 'superadmin', label: 'SaaS Super Admin', icon: <ShieldAlert className="w-4 h-4 text-amber-400" /> },
  ];

  // RBAC filtered navigation: Floor Cashiers only see Cashier POS and Public Portal!
  const visibleNavItems = navItems.filter((item) => {
    if (!currentUser) return item.id === 'landing' || item.id === 'cashier';
    const access = canAccessModule(currentUser.role, item.id);
    return access.allowed;
  });

  return (
    <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white shadow-md">
      {/* Top Banner: Rail Health & Fast Action Controls */}
      <div className="bg-slate-950 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80">
        {/* Left: Interbank Rail Status */}
        <div className="flex items-center gap-3 overflow-x-auto py-0.5 scrollbar-none text-[11px]">
          <span className="flex items-center gap-1.5 text-slate-400 font-semibold tracking-wider uppercase text-[10px] shrink-0">
            <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
            Switch Live:
          </span>
          {bankRails.slice(0, 3).map((rail) => (
            <div
              key={rail.id}
              className="inline-flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 px-2 py-0.5 rounded text-slate-300 shrink-0"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  rail.status === 'optimal' || rail.status === 'instant' || rail.status === 'fast'
                    ? 'bg-emerald-400'
                    : rail.status === 'degraded' || rail.status === 'delay'
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
                }`}
              />
              <span className="font-medium text-slate-200">{rail.bankName || rail.rail}</span>
              <span className="text-slate-400 text-[10px] tabular-nums">{rail.successRate ?? rail.uptime}%</span>
            </div>
          ))}
        </div>

        {/* Right: Simulator & Network Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Active Drawer Shift Status Pill */}
          {activeShiftSession && activeShiftSession.status === 'active' && (
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-900 transition cursor-pointer"
              title="Active till drawer float initialized. Click to view POS till."
            >
              <Coins className="w-3 h-3 text-emerald-400" />
              <span>Till Float: ₦{activeShiftSession.startingFloat.toLocaleString()}</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </button>
          )}

          {/* Simulate Bank Webhook Button */}
          <button
            type="button"
            onClick={() => simulateIncomingWebhook()}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-md shadow-sm transition-all hover:scale-[1.02] cursor-pointer"
            title="Simulate incoming bank transfer / webhook event"
          >
            <Zap className="w-3.5 h-3.5 text-emerald-200 fill-emerald-200" />
            <span>Simulate Bank Webhook</span>
          </button>

          {/* Offline Mode Switch */}
          <button
            type="button"
            onClick={toggleOffline}
            className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
              isOffline
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30 ring-1 ring-amber-400/40'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
            title="Toggle offline resilience mode (IndexedDB local sync)"
          >
            {isOffline ? (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>🟠 Offline Mode — Local Sync Active</span>
                {offlineQueue.length > 0 && (
                  <span className="bg-amber-500 text-black text-[10px] px-1.5 py-0.2 rounded font-bold">
                    {offlineQueue.length}
                  </span>
                )}
              </>
            ) : (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span>Online</span>
              </>
            )}
          </button>

          {/* Voice Alert Toggle */}
          <button
            type="button"
            onClick={toggleAudio}
            className="flex items-center gap-1 text-[11px] text-slate-300 hover:text-white px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 transition cursor-pointer"
            title={audioActive ? 'Voice alerts active' : 'Voice alerts muted'}
          >
            {audioActive ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            )}
            <span className="hidden sm:inline">{audioActive ? 'Voice ON' : 'Voice OFF'}</span>
          </button>

          {/* Tenant Switcher Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setTenantDropdownOpen(!tenantDropdownOpen)}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium px-2.5 py-1 rounded border border-slate-700 transition cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-blue-400" />
              <span className="max-w-[130px] truncate">{currentTenant.businessName}</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {tenantDropdownOpen && (
              <div className="absolute right-0 mt-1 w-64 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl py-1 z-50 text-xs">
                <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] uppercase font-bold text-slate-400">
                  Switch Active Merchant Store
                </div>
                {tenants.map((tenant) => (
                  <button
                    key={tenant.id}
                    type="button"
                    onClick={() => {
                      setCurrentTenant(tenant);
                      setTenantDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-800 transition ${
                      currentTenant.id === tenant.id ? 'bg-blue-600/20 text-blue-300 font-semibold' : 'text-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-medium text-white">{tenant.businessName}</div>
                      <div className="text-[10px] text-slate-400">{tenant.location}</div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                      {tenant.subscriptionTier}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* User Role Switcher Dropdown */}
          <div className="relative">
            {isAuthenticated && currentUser ? (
              <button
                type="button"
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium px-2.5 py-1 rounded border border-slate-700 transition cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="max-w-[120px] truncate">{currentUser.name}</span>
                <span className="text-[9px] uppercase px-1 rounded bg-blue-600/30 text-blue-300 font-bold border border-blue-500/30">
                  {currentUser.role}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo('/app/login')}
                className="flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-2.5 py-1 rounded transition cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
            )}

            {userDropdownOpen && isAuthenticated && (
              <div className="absolute right-0 mt-1 w-60 bg-slate-900 border border-slate-700 rounded-lg shadow-2xl py-1 z-50 text-xs">
                <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] uppercase font-bold text-slate-400">
                  Switch Active Role (RBAC Testing)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    loginWithDemoAccount('owner');
                    setUserDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-center justify-between text-slate-200 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-white">Chief Emeka Okafor</div>
                    <div className="text-[10px] text-slate-400">Owner • Full Privileges</div>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-600 text-white font-bold">Owner</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    loginWithDemoAccount('supervisor');
                    setUserDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-center justify-between text-slate-200 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-white">Babatunde Adeleke</div>
                    <div className="text-[10px] text-slate-400">Supervisor • PIN 4829</div>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-indigo-600 text-white font-bold">Supervisor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    loginWithDemoAccount('cashier');
                    setUserDropdownOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-800 flex items-center justify-between text-slate-200 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-white">Blessing Okon</div>
                    <div className="text-[10px] text-slate-400">Cashier • Till #01</div>
                  </div>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold">Cashier</span>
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
        </div>
      </div>

      {/* Nationwide Bank Switch Weather Alert Banner */}
      {nationwideBankAlert?.active && (
        <div className="bg-gradient-to-r from-amber-950 via-amber-900/90 to-amber-950 border-b border-amber-500/40 px-4 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2 text-amber-200">
          <div className="flex items-center gap-2 overflow-hidden">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            <span className="font-extrabold uppercase tracking-wider text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded border border-amber-500/40 shrink-0">
              🚨 NATIONWIDE SWITCH ADVISORY
            </span>
            <span className="font-bold text-white shrink-0">
              {nationwideBankAlert.bankName}:
            </span>
            <span className="text-amber-200/90 truncate text-[11px]">
              {nationwideBankAlert.issue} — {nationwideBankAlert.impact}. <span className="text-amber-300 font-medium">({nationwideBankAlert.recommendedAction})</span>
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0 text-[10px]">
            <span className="text-amber-300/80 hidden lg:inline">
              Scoped Channel: <code className="bg-black/40 px-1.5 py-0.5 rounded text-amber-300 font-mono">{activeBranchTopic}</code>
            </span>
            <button
              type="button"
              onClick={dismissNationwideBankAlert}
              className="text-amber-300 hover:text-white font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Navigation Row */}
      <div className="px-4 py-2 flex items-center justify-between gap-4">
        {/* Left Section: Brand Logo & Branch Selector */}
        <div className="flex items-center gap-4 shrink-0">
          <div
            onClick={() => setActiveModule('landing')}
            className="flex items-center gap-2.5 cursor-pointer hover:opacity-90 transition shrink-0"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-extrabold text-white text-base shadow-md">
              ₦
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold tracking-tight text-base text-white">PaySync</span>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-400 px-1.5 py-0.2 rounded border border-blue-500/30">
                  POS
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-none">Instant NIBSS & Terminal Reconciliation</p>
            </div>
          </div>

          {/* Persistent Branch Switcher Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBranchDropdownOpen(!branchDropdownOpen)}
              className="flex items-center gap-2 bg-slate-800/90 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 transition shadow-xs cursor-pointer"
              title="Switch active branch context"
            >
              <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="font-bold text-slate-100 max-w-[170px] truncate">
                {activeBranchId === 'all' ? 'All Branches' : activeBranch.name}
              </span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 font-mono font-medium border border-blue-500/30 shrink-0">
                {activeBranchId === 'all' ? 'Consolidated' : activeBranch.code}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {branchDropdownOpen && (
              <div className="absolute left-0 mt-1.5 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl py-1.5 z-50 text-xs divide-y divide-slate-800">
                <div className="px-3 py-2 text-[10px] uppercase font-bold tracking-wider text-slate-400 flex items-center justify-between">
                  <span>Switch Active Store Branch</span>
                  <span className="text-slate-500 font-normal">Real-Time Context</span>
                </div>

                <div className="py-1">
                  {branches.map((b) => {
                    const isSelected = activeBranchId === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setActiveBranchId(b.id);
                          setBranchDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2.5 flex items-start justify-between hover:bg-slate-800/80 transition cursor-pointer ${
                          isSelected ? 'bg-blue-600/20 text-blue-300 font-bold' : 'text-slate-200'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">📍</span>
                            <span className="font-semibold text-white">{b.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 pl-4">{b.address}</div>
                          <div className="text-[10px] text-slate-400 pl-4 flex items-center gap-2 pt-0.5 font-medium">
                            <span className="text-emerald-400">{b.activeCashiers} Cashiers Active</span>
                            <span>•</span>
                            <span>{b.terminalsCount} Terminals Bound</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-blue-400 shrink-0 mt-1" />}
                      </button>
                    );
                  })}

                  {/* Consolidated All Branches */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveBranchId('all');
                      setBranchDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 flex items-start justify-between hover:bg-slate-800/80 transition border-t border-slate-800 cursor-pointer ${
                      activeBranchId === 'all' ? 'bg-blue-600/20 text-blue-300 font-bold' : 'text-slate-200'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span className="font-semibold text-white">🌐 All Branches (Consolidated View)</span>
                      </div>
                      <div className="text-[11px] text-slate-400 pl-5">Aggregate totals across Ikeja, Alaba & Uyo</div>
                    </div>
                    {activeBranchId === 'all' && <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Country & Multi-Region Profile Switcher Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setCountryDropdownOpen(!countryDropdownOpen)}
              className="flex items-center gap-1.5 bg-slate-800/90 hover:bg-slate-800 text-white text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 transition shadow-xs cursor-pointer"
              title="Switch Country Profile & Regional Payment Rails"
            >
              <span className="text-sm">{countryProfile.flag}</span>
              <span className="font-bold text-slate-100">{countryProfile.code}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono font-medium border border-emerald-500/30 shrink-0">
                {countryProfile.symbol} {countryProfile.currency}
              </span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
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
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-base">{profile.flag}</span>
                            <span className="font-semibold text-white">{profile.name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 font-mono border border-slate-700">
                              {profile.currency} ({profile.symbol})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 pl-6 flex items-center gap-1.5">
                            <span>{profile.tax.name}: <strong className="text-slate-300">{profile.tax.ratePercent}%</strong></span>
                            <span>•</span>
                            <span className="truncate max-w-[120px]">{profile.defaultAdapters.slice(0, 2).join(', ')}</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0 ml-2" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RBAC-Scoped Module Selector Pills */}
        <nav className="flex items-center gap-1 overflow-x-auto py-1 scrollbar-none">
          {visibleNavItems.map((item) => {
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'ledger_stream') {
                    navigateTo('/app/dashboard/ledger-stream', 'ledger_stream');
                  } else if (item.id === 'terminals_hub') {
                    navigateTo('/app/dashboard/settings/terminals', 'terminals_hub');
                  } else if (item.id === 'hardware_hub') {
                    navigateTo('/app/dashboard/settings/hardware-payments', 'hardware_hub');
                  } else if (item.id === 'regional_setup') {
                    navigateTo('/app/dashboard/settings/regional-setup', 'regional_setup');
                  } else if (item.id === 'team_roles') {
                    navigateTo('/app/dashboard/settings/team-roles', 'team_roles');
                  } else if (item.id === 'cashier') {
                    navigateTo('/app/pos', 'cashier');
                  } else if (item.id === 'landing') {
                    navigateTo('/', 'landing');
                  } else {
                    navigateTo('/app/dashboard', item.id);
                  }
                }}
                className={`relative flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full animate-pulse">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
