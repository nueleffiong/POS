import React from 'react';
import { Store, ShieldCheck, Activity, Terminal, ArrowUpRight, CheckCircle2 } from 'lucide-react';

export type ActiveTab = 'cashier' | 'listener' | 'dashboard' | 'hardware';

interface TopNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  unclaimedTransfersCount: number;
  cashierName: string;
  activeTerminalSN: string;
  onOpenNewSale?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onTabChange,
  unclaimedTransfersCount,
  cashierName,
  activeTerminalSN,
  onOpenNewSale,
}) => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-8 h-16">
        {/* Zone 1: Single text element wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-blue-700 flex items-center justify-center text-white shadow-xs">
            <Store className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap leading-none">
              SettleFlow
            </span>
            <span className="text-[11px] font-medium text-slate-500 mt-0.5">
              Terminal {activeTerminalSN} · {cashierName}
            </span>
          </div>
        </div>

        {/* Zone 2: Navigation Links */}
        <nav className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onTabChange('cashier')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'cashier'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Store className="w-4 h-4" />
            <span>Cashier Mode</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('listener')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap relative cursor-pointer ${
              activeTab === 'listener'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Transfer Listener</span>
            {unclaimedTransfersCount > 0 && (
              <span className="bg-amber-500 text-white text-[11px] font-bold px-1.5 py-0.2 rounded-full tabular-nums animate-bounce">
                {unclaimedTransfersCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'dashboard'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Owner Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('hardware')}
            className={`flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'hardware'
                ? 'bg-emerald-50 text-emerald-800'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Terminal className="w-4 h-4" />
            <span>Terminals</span>
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-55 motion-safe:animate-ping [animation-duration:2.8s]" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse [animation-duration:2.8s]" />
            </span>
            <span>POS Sync Active</span>
          </div>
          {activeTab !== 'cashier' ? (
            <button
              type="button"
              onClick={() => onTabChange('cashier')}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Back to POS Register</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNewSale}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Clear / Reset Cart</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
