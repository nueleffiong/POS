import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Check,
  ClipboardList,
  Coins,
  Copy,
  Globe,
  Headphones,
  Landmark,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Palette,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import { getCurrencySymbol } from '../../utils/formatMoney';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';
import {
  MBITE_TEAM_ROLE_PERMISSIONS,
  type MbiteTeamRole,
} from '../../utils/mbiteGrowthWalletLogic';

export type MbiteDashboardTabId =
  | 'analytics'
  | 'orders'
  | 'products'
  | 'payments'
  | 'settings'
  | 'delivery'
  | 'marketing'
  | 'social'
  | 'customers'
  | 'branding'
  | 'escrow'
  | 'wallet'
  | 'domain'
  | 'team'
  | 'support';

interface NavItemDef {
  id: MbiteDashboardTabId;
  label: string;
  breadcrumb: string;
  route: string;
  section: 'CORE COMMERCE' | 'ESCROW & TREASURY' | 'GROWTH & WORKSPACE' | 'SETTINGS & SUPPORT';
  icon: React.ReactNode;
  badgeText?: string;
  badgeTone?: 'cobalt' | 'mint' | 'amber';
}

interface MbiteDashboardWorkspaceShellProps {
  vendor: StandaloneMbiteVendor;
  activeTab: MbiteDashboardTabId;
  activeTeamRole: MbiteTeamRole;
  isImpersonatingStore: boolean;
  productsCount: number;
  pendingOrdersCount: number;
  unreadChatsCount: number;
  escrowHeldCount: number;
  availableWalletBalance: number;
  activeSupportCount: number;
  copiedStoreUrl: boolean;
  onNavigate: (route: string) => void;
  onExitImpersonation: () => void;
  onCopyStoreUrl: () => void;
  onOpenUpgradeModal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

function getStoreMonogram(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'MB';
}

function formatCompactBalance(amount: number, currency: string): string {
  const symbol = getCurrencySymbol(currency);
  if (amount >= 1_000_000) {
    return `${symbol}${(amount / 1_000_000).toFixed(1)}m`;
  }
  if (amount >= 1_000) {
    return `${symbol}${Math.round(amount / 1_000)}k`;
  }
  return formatCurrency(amount, currency as any);
}

export const MbiteDashboardWorkspaceShell: React.FC<MbiteDashboardWorkspaceShellProps> = ({
  vendor,
  activeTab,
  activeTeamRole,
  isImpersonatingStore,
  productsCount,
  pendingOrdersCount,
  unreadChatsCount,
  escrowHeldCount,
  availableWalletBalance,
  activeSupportCount,
  copiedStoreUrl,
  onNavigate,
  onExitImpersonation,
  onCopyStoreUrl,
  onOpenUpgradeModal,
  onSignOut,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [quickJumpOpen, setQuickJumpOpen] = useState(false);
  const [quickJumpQuery, setQuickJumpQuery] = useState('');

  const ordersBadgeTotal = pendingOrdersCount + unreadChatsCount;

  const navItems: NavItemDef[] = useMemo(
    () => [
      {
        id: 'analytics',
        label: 'Overview & Analytics',
        breadcrumb: 'Overview & Escrow Treasury',
        route: '/mbite/dashboard/analytics',
        section: 'CORE COMMERCE',
        icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'orders',
        label: 'Orders & Chat',
        breadcrumb: 'Orders & Cart Recovery',
        route: '/mbite/dashboard/orders',
        section: 'CORE COMMERCE',
        icon: <ClipboardList className="w-4 h-4 shrink-0" />,
        badgeText: ordersBadgeTotal > 0 ? String(ordersBadgeTotal) : undefined,
        badgeTone: 'cobalt',
      },
      {
        id: 'products',
        label: `Catalog (${productsCount} SKUs)`,
        breadcrumb: 'Catalog & Inventory',
        route: '/mbite/dashboard/products',
        section: 'CORE COMMERCE',
        icon: <Package className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'wallet',
        label: 'Escrow Wallet',
        breadcrumb: 'Escrow Wallet & Withdrawals',
        route: '/app/dashboard/wallet',
        section: 'ESCROW & TREASURY',
        icon: <Wallet className="w-4 h-4 shrink-0" />,
        badgeText: formatCompactBalance(availableWalletBalance, vendor.currency || 'NGN'),
        badgeTone: 'mint',
      },
      {
        id: 'escrow',
        label: 'Dispute Center',
        breadcrumb: 'Escrow Protection & Disputes',
        route: '/mbite/dashboard/settings/escrow',
        section: 'ESCROW & TREASURY',
        icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
        badgeText: escrowHeldCount > 0 ? String(escrowHeldCount) : undefined,
        badgeTone: 'cobalt',
      },
      {
        id: 'payments',
        label: 'Payout Accounts',
        breadcrumb: 'Verified Payout Accounts',
        route: '/mbite/dashboard/payments',
        section: 'ESCROW & TREASURY',
        icon: <Landmark className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'social',
        label: 'Social Sync & DMs',
        breadcrumb: 'Social Commerce Sync',
        route: '/app/dashboard/social',
        section: 'GROWTH & WORKSPACE',
        icon: <Share2 className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'branding',
        label: 'Branding & UI',
        breadcrumb: 'Storefront Branding & Theme',
        route: '/app/dashboard/settings/branding',
        section: 'GROWTH & WORKSPACE',
        icon: <Palette className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'domain',
        label: 'Custom Domain',
        breadcrumb: 'Custom Domain & SSL',
        route: '/app/dashboard/settings/domain',
        section: 'GROWTH & WORKSPACE',
        icon: <Globe className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'team',
        label: 'Team & RBAC',
        breadcrumb: 'Team Invites & Permissions',
        route: '/app/dashboard/settings/team',
        section: 'GROWTH & WORKSPACE',
        icon: <UserCheck className="w-4 h-4 shrink-0" />,
        badgeText:
          activeTeamRole !== 'owner'
            ? MBITE_TEAM_ROLE_PERMISSIONS[activeTeamRole].shortLabel
            : undefined,
        badgeTone: 'amber',
      },
      {
        id: 'customers',
        label: 'Customers CRM',
        breadcrumb: 'Customer CRM & Segments',
        route: '/mbite/dashboard/customers',
        section: 'SETTINGS & SUPPORT',
        icon: <Users className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'marketing',
        label: 'Marketing & Coupons',
        breadcrumb: 'Marketing & Coupons',
        route: '/mbite/dashboard/marketing',
        section: 'SETTINGS & SUPPORT',
        icon: <Megaphone className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'delivery',
        label: 'Delivery Zones',
        breadcrumb: 'Delivery Zones & Rates',
        route: '/mbite/dashboard/delivery',
        section: 'SETTINGS & SUPPORT',
        icon: <Truck className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'settings',
        label: 'Currency & Crypto',
        breadcrumb: 'Multi-Currency & USDT',
        route: '/mbite/dashboard/settings',
        section: 'SETTINGS & SUPPORT',
        icon: <Coins className="w-4 h-4 shrink-0" />,
      },
      {
        id: 'support',
        label: 'Support & Help',
        breadcrumb: 'Merchant Support Inbox',
        route: '/mbite/dashboard/support',
        section: 'SETTINGS & SUPPORT',
        icon: <Headphones className="w-4 h-4 shrink-0" />,
        badgeText: activeSupportCount > 0 ? String(activeSupportCount) : undefined,
        badgeTone: 'amber',
      },
    ],
    [
      ordersBadgeTotal,
      productsCount,
      availableWalletBalance,
      vendor.currency,
      escrowHeldCount,
      activeTeamRole,
      activeSupportCount,
    ]
  );

  const activeNavItem = navItems.find((item) => item.id === activeTab) || navItems[0];
  const sections: NavItemDef['section'][] = [
    'CORE COMMERCE',
    'ESCROW & TREASURY',
    'GROWTH & WORKSPACE',
    'SETTINGS & SUPPORT',
  ];

  // Keyboard shortcut Cmd+K / Ctrl+K for Quick Jump
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickJumpOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickJumpOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredQuickJumpItems = useMemo(() => {
    const q = quickJumpQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.breadcrumb.toLowerCase().includes(q) ||
        item.section.toLowerCase().includes(q)
    );
  }, [navItems, quickJumpQuery]);

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Top Store Identity Card (Matches Reference Screenshot 2) */}
      <div className="p-3.5 pb-2">
        <button
          type="button"
          onClick={() => {
            onNavigate('/mbite/dashboard/analytics');
            setMobileNavOpen(false);
          }}
          className="w-full p-2.5 rounded-2xl bg-white border border-[#E4E4E7] hover:border-zinc-300 transition-colors flex items-center gap-3 text-left cursor-pointer shadow-[0_1px_2px_rgba(9,9,11,0.03)]"
        >
          <span className="w-9 h-9 rounded-xl bg-[#09090B] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
            {getStoreMonogram(vendor.storeName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#09090B] truncate">
              {vendor.storeName}
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold text-[#059669] mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
              <span className="truncate">KYC {vendor.kycStatus.toUpperCase()}</span>
            </div>
          </div>
        </button>
      </div>

      {/* Grouped Navigation Sections */}
      <nav aria-label="Merchant Workspace Navigation" className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {sections.map((section) => {
          const items = navItems.filter((item) => item.section === section);
          return (
            <div key={section} className="space-y-1">
              <div className="px-2.5 font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
                {section}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = item.id === activeTab;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.route);
                        setMobileNavOpen(false);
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

                      {item.badgeText && item.badgeTone === 'cobalt' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB] text-white font-mono text-[10px] font-bold tabular-nums shrink-0">
                          {item.badgeText}
                        </span>
                      )}
                      {item.badgeText && item.badgeTone === 'mint' && (
                        <span className="font-mono text-[11px] font-semibold text-[#059669] tabular-nums shrink-0">
                          {item.badgeText}
                        </span>
                      )}
                      {item.badgeText && item.badgeTone === 'amber' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 font-mono text-[10px] font-bold shrink-0">
                          {item.badgeText}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Workspace Controls */}
      <div className="p-3 border-t border-[#E4E4E7] space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenUpgradeModal}
            className="px-2.5 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-zinc-300 text-[#09090B] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3 h-3 text-[#2563EB]" />
            <span>{vendor.planTier || 'Pro'} Plan</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/app/admin/escrow')}
            className="px-2.5 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-zinc-300 text-zinc-700 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <ShieldCheck className="w-3 h-3 text-zinc-500" />
            <span>Admin</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full px-2.5 py-1.5 rounded-xl text-zinc-500 hover:text-rose-600 hover:bg-rose-50/70 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] text-[#09090B] flex flex-col">
      {isImpersonatingStore && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-950 px-4 py-2 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Super Admin Impersonation: Viewing{' '}
              <strong>{vendor.storeName}</strong> (mbite.store/{vendor.storeSlug})
            </span>
          </div>
          <button
            type="button"
            onClick={onExitImpersonation}
            className="px-3 py-1 rounded-lg bg-[#09090B] text-white font-mono text-[11px] font-semibold cursor-pointer"
          >
            Exit to Super Admin Tower
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Fixed Spatial Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 bg-[#F7F7F5] border-r border-[#E4E4E7] sticky top-0 h-screen">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#09090B]/30 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-[#F7F7F5] border-r border-[#E4E4E7] h-full flex flex-col shadow-xl">
              <div className="flex items-center justify-between px-4 pt-3">
                <span className="font-mono text-[11px] font-semibold text-zinc-500 uppercase">
                  Workspace Menu
                </span>
                <button
                  type="button"
                  aria-label="Close workspace navigation"
                  onClick={() => setMobileNavOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white text-zinc-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Spatial Breadcrumb Bar (Matches Reference Screenshot 2) */}
          <header className="sticky top-0 z-30 h-16 bg-[#F7F7F5]/90 backdrop-blur-md border-b border-[#E4E4E7] px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open workspace navigation"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#E4E4E7] text-[#09090B] cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 text-sm min-w-0 truncate">
                <button
                  type="button"
                  onClick={() => onNavigate('/mbite/dashboard/analytics')}
                  className="text-zinc-400 hover:text-zinc-600 font-medium cursor-pointer shrink-0"
                >
                  Workspace
                </button>
                <span className="text-zinc-300" aria-hidden="true">
                  /
                </span>
                <h1 className="font-bold tracking-[-0.015em] text-[#09090B] truncate">
                  {activeNavItem.breadcrumb}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setQuickJumpOpen(true)}
                aria-label="Quick Jump Navigation"
                className="hidden sm:inline-flex items-center justify-between gap-4 px-3 py-1.5 rounded-xl bg-white border border-[#E4E4E7] hover:border-zinc-300 text-zinc-500 text-xs cursor-pointer transition-colors min-w-[164px]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Quick Jump...</span>
                </span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-500">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={onCopyStoreUrl}
                title="Copy storefront link"
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:border-zinc-300 text-xs font-medium text-zinc-700 cursor-pointer transition-colors whitespace-nowrap"
              >
                {copiedStoreUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span className="text-[#059669]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate(`/store/${vendor.storeSlug}`)}
                className="px-3.5 sm:px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Storefront</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6 pb-24">
            {children}
          </main>
        </div>
      </div>

      {/* Quick Jump Command Modal (⌘K) */}
      {quickJumpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Jump Command Palette"
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-[#09090B]/35 backdrop-blur-xs"
          onClick={() => setQuickJumpOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-[#E4E4E7] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#E4E4E7] flex items-center gap-2.5">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={quickJumpQuery}
                onChange={(e) => setQuickJumpQuery(e.target.value)}
                placeholder="Jump to workspace view (Orders, Wallet, Branding, Domain...)"
                className="w-full text-sm text-[#09090B] placeholder:text-zinc-400 focus:outline-none bg-transparent"
              />
              <button
                type="button"
                aria-label="Close Quick Jump"
                onClick={() => setQuickJumpOpen(false)}
                className="p-1 rounded-lg hover:bg-[#F7F7F5] text-zinc-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {filteredQuickJumpItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.route);
                    setQuickJumpOpen(false);
                    setQuickJumpQuery('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-[#F7F7F5] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-zinc-500">{item.icon}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#09090B] truncate">
                        {item.label}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-400 truncate">
                        {item.section}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </button>
              ))}
              {filteredQuickJumpItems.length === 0 && (
                <div className="py-8 text-center text-xs text-zinc-500">
                  No matching workspace views for &ldquo;{quickJumpQuery}&rdquo;
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
