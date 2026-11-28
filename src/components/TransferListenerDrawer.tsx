import React, { useState } from 'react';
import { IncomingTransfer, CartItem } from '../types/pos';
import { usePaySync } from '../context/PaySyncContext';
import {
  ShieldCheck,
  Search,
  Link,
  Clock,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Building,
  RefreshCw,
} from 'lucide-react';

interface TransferListenerDrawerProps {
  transfers: IncomingTransfer[];
  activeCartTotal: number;
  hasActiveCart: boolean;
  onLinkTransferToCart: (transfer: IncomingTransfer) => void;
  onClaimTransferAtomic?: (transfer: IncomingTransfer) => void;
  onRefreshFeed?: () => void;
}

export const TransferListenerDrawer: React.FC<TransferListenerDrawerProps> = ({
  transfers,
  activeCartTotal,
  hasActiveCart,
  onLinkTransferToCart,
  onClaimTransferAtomic,
  onRefreshFeed,
}) => {
  const { formatAmount } = usePaySync();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unclaimed' | 'linked'>('all');

  const filteredTransfers = transfers.filter((tx) => {
    const matchesFilter =
      filterStatus === 'all' ? true : filterStatus === 'unclaimed' ? tx.status === 'unclaimed' : tx.status === 'linked';

    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchesFilter;

    return (
      matchesFilter &&
      (tx.senderName.toLowerCase().includes(query) ||
        tx.senderBank.toLowerCase().includes(query) ||
        tx.senderAccountMasked.includes(query) ||
        tx.rrn.includes(query) ||
        tx.sessionId.includes(query) ||
        (tx.linkedReceiptId && tx.linkedReceiptId.toLowerCase().includes(query)))
    );
  });

  const getTimeAgo = (timestamp: number) => {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ago`;
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:px-6 space-y-6">
      {/* Header Banner */}
      <div className="p-5 rounded-2xl bg-slate-900 text-white shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-[11px] font-bold uppercase tracking-wider mb-2">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
            <span>Anti-Fake Alert Shield</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Real-Time Bank Transfer Listener
          </h1>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Stream of raw inbound credits verified directly by bank settlement webhooks. Protects store
            cashiers from forged transfer screenshots and uncredited payments.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-white/10 p-3 rounded-xl backdrop-blur-xs">
          <div className="text-right">
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
              Listener Status
            </div>
            <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5 justify-end mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Direct Socket Open</span>
            </div>
          </div>
          {onRefreshFeed && (
            <button
              type="button"
              onClick={onRefreshFeed}
              className="p-2 bg-white/10 hover:bg-white/20 rounded-lg text-white transition-colors cursor-pointer"
              title="Refresh webhook stream"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Reversal / Fake Alert Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Disputed alert? Search customer name, bank, last 4 digits (e.g. 4892), RRN or Session ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 focus:bg-white transition-all"
            />
          </div>

          {/* Filter segment */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filterStatus === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Shifts ({transfers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('unclaimed')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  filterStatus === 'unclaimed'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unclaimed ({transfers.filter((t) => t.status === 'unclaimed').length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('linked')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                filterStatus === 'linked'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Linked ({transfers.filter((t) => t.status === 'linked').length})
            </button>
          </div>
        </div>
      </div>

      {/* Transfer Cards List */}
      <div className="space-y-3">
        {filteredTransfers.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-xl border border-slate-200 text-slate-500 space-y-2">
            <HelpCircle className="w-10 h-10 mx-auto text-slate-300" />
            <h3 className="font-bold text-sm text-slate-800">No matching transfers found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              If the customer claims they have been debited, check for pending bank delays on their
              banking app or advise them to check their bank rail weather status.
            </p>
          </div>
        ) : (
          filteredTransfers.map((tx) => {
            const isAmountMatch = hasActiveCart && Math.abs(tx.amount - activeCartTotal) < 1;

            return (
              <div
                key={tx.id}
                className={`bg-white p-4 rounded-xl border transition-all hover:shadow-md ${
                  tx.status === 'unclaimed'
                    ? isAmountMatch
                      ? 'border-indigo-400 ring-2 ring-indigo-200 bg-indigo-50/20'
                      : 'border-blue-200 bg-blue-50/10'
                    : 'border-slate-200 opacity-90'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  {/* Left: Transfer detail */}
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-lg font-black text-slate-900 tabular-nums">
                        {formatAmount(tx.amount)}
                      </span>

                      {/* Status Badge */}
                      {tx.status === 'unclaimed' ? (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                          Unclaimed / Unmatched
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Linked to {tx.linkedReceiptId || 'Receipt'}</span>
                        </span>
                      )}

                      {isAmountMatch && tx.status === 'unclaimed' && (
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-600 text-white animate-pulse">
                          ★ Exact Match to Current Cart!
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900">{tx.senderName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-medium text-slate-600">
                        {tx.senderBank} ({tx.senderAccountMasked})
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500 font-mono text-[11px]">
                        RRN: {tx.rrn}
                      </span>
                    </div>

                    <div className="text-[10px] text-slate-400 font-mono break-all">
                      Settlement Ref: {tx.sessionId}
                    </div>
                  </div>

                  {/* Right: Time & One-Click Match Action */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 shrink-0">
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                      <Clock className="w-3 h-3" />
                      <span>{getTimeAgo(tx.timestamp)}</span>
                    </div>

                    {tx.status === 'unclaimed' && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {onClaimTransferAtomic && (
                          <button
                            type="button"
                            onClick={() => onClaimTransferAtomic(tx)}
                            className="px-3 py-1.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                            title="Execute atomic SELECT ... FOR UPDATE claim and print receipt"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
                            <span>Claim & Print</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onLinkTransferToCart(tx)}
                          className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95 ${
                            isAmountMatch
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white ring-2 ring-indigo-300'
                              : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          <Link className="w-3.5 h-3.5" />
                          <span>Link to Cart</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
