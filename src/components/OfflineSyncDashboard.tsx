import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  computeOfflineSyncMetrics,
  OfflineSyncTransactionItem,
  OfflineSyncStatus,
} from '../utils/offlineSyncLogic';
import { formatNaira } from '../utils/reconciliation';
import {
  CloudOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Database,
  Zap,
  Plus,
  ChevronDown,
  ChevronUp,
  Hash,
  Server,
  ArrowUpRight,
  Radio,
  Check,
  Eye,
  X,
} from 'lucide-react';

interface OfflineSyncDashboardProps {
  /** If true, forces the full queue table expanded (e.g. when on the dedicated Offline Sync tab) */
  forceExpanded?: boolean;
}

export const OfflineSyncDashboard: React.FC<OfflineSyncDashboardProps> = ({
  forceExpanded = false,
}) => {
  const {
    isOffline,
    toggleOffline,
    offlineSyncQueue,
    syncOfflineQueueWithNibss,
    syncSingleOfflineItem,
    simulateOfflineQueuedTransaction,
    bankRails,
  } = usePaySync();

  const [isQueueExpanded, setIsQueueExpanded] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | OfflineSyncStatus>('ALL');
  const [isSyncingAll, setIsSyncingAll] = useState<boolean>(false);
  const [syncingItemId, setSyncingItemId] = useState<string | null>(null);
  const [inspectedItem, setInspectedItem] = useState<OfflineSyncTransactionItem | null>(null);

  const metrics = computeOfflineSyncMetrics(offlineSyncQueue, isOffline);
  const nibssRail =
    bankRails.find((r) => (r.bankName || '').toLowerCase().includes('nibss')) || bankRails[0];
  const nibssLatency = (nibssRail as any)?.latencyMs ?? 180;

  const showTable = forceExpanded || isQueueExpanded;

  const filteredQueue = offlineSyncQueue.filter((item) => {
    if (statusFilter === 'ALL') return true;
    return item.status === statusFilter;
  });

  const handleSyncAll = async () => {
    if (isSyncingAll) return;
    setIsSyncingAll(true);
    setTimeout(async () => {
      await syncOfflineQueueWithNibss();
      setIsSyncingAll(false);
    }, 350);
  };

  const handleSyncSingle = async (id: string) => {
    if (syncingItemId) return;
    setSyncingItemId(id);
    setTimeout(async () => {
      await syncSingleOfflineItem(id);
      setSyncingItemId(null);
    }, 250);
  };

  const pendingPlusConflictCount = metrics.pendingCount + metrics.conflictCount;

  return (
    <div
      id="offline-sync-dashboard"
      className="bg-white rounded-2xl border border-[#E4E4E7] spatial-card overflow-hidden transition-all"
    >
      {/* Top Persistent Telemetry Header Bar */}
      <div className="bg-[#09090B] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              isOffline
                ? 'bg-[#E11D48]/20 border-[#E11D48]/40 text-[#E11D48]'
                : pendingPlusConflictCount > 0
                ? 'bg-[#2563EB]/20 border-[#2563EB]/40 text-[#60A5FA]'
                : 'bg-[#10B981]/20 border-[#10B981]/40 text-[#10B981]'
            }`}
          >
            {isOffline ? (
              <CloudOff className="w-5 h-5" />
            ) : (
              <Database className="w-5 h-5" />
            )}
          </div>

          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-zinc-900 text-zinc-300 border border-zinc-700">
                PERSISTENT LOCAL-FIRST ENGINE
              </span>
              <h2 className="text-sm font-bold tracking-tight text-white">
                Offline Sync &amp; NIBSS Queue Status Dashboard
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  isOffline
                    ? 'bg-[#E11D48]/20 text-rose-300 border border-[#E11D48]/40'
                    : pendingPlusConflictCount > 0
                    ? 'bg-[#2563EB]/20 text-blue-300 border border-[#2563EB]/40'
                    : 'bg-[#10B981]/20 text-emerald-300 border border-[#10B981]/40'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isOffline
                      ? 'bg-[#E11D48]'
                      : pendingPlusConflictCount > 0
                      ? 'bg-[#2563EB]'
                      : 'bg-[#10B981]'
                  }`}
                />
                {isOffline
                  ? 'OFFLINE BUFFERING (INDEXEDDB)'
                  : pendingPlusConflictCount > 0
                  ? `${pendingPlusConflictCount} PENDING NIBSS SYNC`
                  : '100% NIBSS SYNCHRONIZED'}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5 font-mono">
              Dexie.js Local Store • NIBSS NIP Switch ({nibssLatency}ms) • SHA-256 Double-Entry Idempotency Guard
            </p>
          </div>
        </div>

        {/* Action Controls in Persistent Header */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => simulateOfflineQueuedTransaction('bank_transfer')}
            className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#60A5FA]" />
            <span>+ Simulate Local-First Sale</span>
          </button>

          <button
            type="button"
            onClick={toggleOffline}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 border cursor-pointer ${
              isOffline
                ? 'bg-[#E11D48]/20 hover:bg-[#E11D48]/30 text-rose-200 border-[#E11D48]/40'
                : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border-zinc-700'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{isOffline ? 'Switch to Online Mode' : 'Simulate Offline Outage'}</span>
          </button>

          <button
            type="button"
            disabled={pendingPlusConflictCount === 0 || isSyncingAll}
            onClick={handleSyncAll}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer ${
              pendingPlusConflictCount > 0
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
            <span>
              {isSyncingAll
                ? 'Syncing with NIBSS...'
                : pendingPlusConflictCount > 0
                ? `Sync Queue with NIBSS (${pendingPlusConflictCount})`
                : 'All Queue Synced ✓'}
            </span>
          </button>

          {!forceExpanded && (
            <button
              type="button"
              onClick={() => setIsQueueExpanded((prev) => !prev)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
              title={isQueueExpanded ? 'Collapse Queue Table' : 'Expand Queue Table'}
            >
              {isQueueExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Persistent KPI Strip & NIBSS Progress Bar */}
      <div className="p-4 bg-[#F7F7F5] border-b border-[#E4E4E7] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* KPI 1: Pending Local-First Queue */}
          <div className="bg-white p-3.5 rounded-xl border border-[#E4E4E7] flex items-start justify-between">
            <div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                Pending NIBSS Sync Queue
              </div>
              <div className="text-xl font-black font-mono text-[#09090B] mt-1">
                {pendingPlusConflictCount}{' '}
                <span className="text-xs font-normal text-zinc-500">transactions</span>
              </div>
              <div className="text-[10px] font-mono text-[#2563EB] font-semibold mt-0.5">
                {pendingPlusConflictCount > 0
                  ? `Oldest queued ${metrics.oldestPendingAgeMinutes}m ago • Est. flush ${metrics.estimatedFlushSeconds}s`
                  : 'Zero backlog • Real-time cloud commit'}
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-[#2563EB]/[0.08] border border-[#2563EB]/20 flex items-center justify-center text-[#2563EB]">
              <Clock className="w-4 h-4" />
            </div>
          </div>

          {/* KPI 2: Unreconciled Naira Value & VAT */}
          <div className="bg-white p-3.5 rounded-xl border border-[#E2E8F0] flex items-start justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Queued Value Pending Ledger
              </div>
              <div className="text-xl font-black font-mono text-blue-700 mt-1 tabular-nums">
                {formatNaira(metrics.totalPendingValue)}
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                Includes <strong className="text-slate-700">{formatNaira(metrics.totalPendingVat)}</strong> accrued 7.5% FIRS VAT
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
              <Server className="w-4 h-4" />
            </div>
          </div>

          {/* KPI 3: NIBSS Timeout / Retry Guard */}
          <div className="bg-white p-3.5 rounded-xl border border-[#E2E8F0] flex items-start justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Switch Timeout / Retry Guard
              </div>
              <div
                className={`text-xl font-black font-mono mt-1 ${
                  metrics.conflictCount > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {metrics.conflictCount}{' '}
                <span className="text-xs font-normal text-slate-500">flagged</span>
              </div>
              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                {metrics.conflictCount > 0
                  ? 'HTTP 504 retry locked via SHA-256 hash'
                  : 'No NIBSS switch collisions'}
              </div>
            </div>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                metrics.conflictCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-600'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>

          {/* KPI 4: Reconciled Local-First Volume */}
          <div className="bg-white p-3.5 rounded-xl border border-[#E2E8F0] flex items-start justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Synced Local-First Volume
              </div>
              <div className="text-xl font-black font-mono text-emerald-600 mt-1 tabular-nums">
                {formatNaira(metrics.totalSyncedValue)}
              </div>
              <div className="text-[10px] font-mono text-emerald-700 font-semibold mt-0.5">
                {metrics.syncedCount} of {metrics.totalQueueCount} records committed ({metrics.syncCompletionPercent}%)
              </div>
            </div>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Queue Synchronization Progress Bar */}
        <div className="bg-white px-4 py-2.5 rounded-xl border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <Hash className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-bold text-slate-800">NIBSS &amp; Double-Entry Synchronization Pipeline:</span>
            <span className="font-mono text-slate-600 text-[11px]">
              {metrics.syncedCount}/{metrics.totalQueueCount} Local IndexedDB Packets Reconciled
            </span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-64">
            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
              <div
                className={`h-full transition-all duration-500 ${
                  metrics.syncCompletionPercent === 100
                    ? 'bg-emerald-500'
                    : 'bg-blue-600'
                }`}
                style={{ width: `${metrics.syncCompletionPercent}%` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-slate-900 w-10 text-right">
              {metrics.syncCompletionPercent}%
            </span>
          </div>
        </div>
      </div>

      {/* Expandable Local-First Transactions Queue Table */}
      {showTable && (
        <div className="divide-y divide-[#E2E8F0]">
          {/* Filter Bar */}
          <div className="px-5 py-3 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 font-semibold mr-1">Filter Queue:</span>
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({offlineSyncQueue.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('pending_sync')}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === 'pending_sync'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-[#2563EB]/[0.06] text-[#2563EB] border border-[#2563EB]/25 hover:bg-[#2563EB]/[0.12]'
                }`}
              >
                Pending NIBSS ({metrics.pendingCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('conflict_flagged')}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === 'conflict_flagged'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                Timeout / Retry ({metrics.conflictCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('synced')}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold transition cursor-pointer ${
                  statusFilter === 'synced'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                Synced to Ledger ({metrics.syncedCount})
              </button>
            </div>

            <div className="text-[11px] font-mono text-slate-500">
              Showing <strong className="text-slate-900">{filteredQueue.length}</strong> local-first packets
            </div>
          </div>

          {/* Queue Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-[#E2E8F0]">
                  <th className="py-3 px-4">Receipt &amp; Local Ref</th>
                  <th className="py-3 px-4">Branch &amp; Cashier</th>
                  <th className="py-3 px-4">NIBSS Session ID &amp; SHA-256 Hash</th>
                  <th className="py-3 px-4">Rail &amp; Target Ledger</th>
                  <th className="py-3 px-4 text-right">Gross / VAT (₦)</th>
                  <th className="py-3 px-4 text-center">NIBSS Sync Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredQueue.map((item) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-[#F7F7F5] transition ${
                      item.status === 'conflict_flagged'
                        ? 'bg-[#E11D48]/[0.03]'
                        : item.status === 'pending_sync'
                        ? 'bg-[#2563EB]/[0.03]'
                        : ''
                    }`}
                  >
                    {/* Receipt & Local Ref */}
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900">{item.receiptNumber}</div>
                      <div className="text-[10px] font-mono text-blue-700 font-semibold">
                        {item.offlineReference}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                        {item.itemsSummary}
                      </div>
                    </td>

                    {/* Branch & Cashier */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{item.branchName}</div>
                      <div className="text-[10px] text-slate-500">
                        Cashier: {item.cashierName} •{' '}
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </td>

                    {/* NIBSS Session ID & Hash */}
                    <td className="py-3 px-4 font-mono">
                      <div className="text-[11px] text-slate-800 font-semibold">
                        NIP: {item.nibssSessionId.slice(0, 12)}...{item.nibssSessionId.slice(-6)}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span>{item.contentHash.slice(0, 22)}...</span>
                      </div>
                      {item.failureReason && (
                        <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                          ⚠ {item.failureReason}
                        </div>
                      )}
                    </td>

                    {/* Payment Rail & Target Ledger Account */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800 uppercase text-[11px]">
                        {item.paymentMethod.replace('_', ' ')}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <span>➔ {item.targetAccount}</span>
                      </div>
                    </td>

                    {/* Gross & VAT */}
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <div className="font-extrabold text-slate-900">
                        {formatNaira(item.totalAmount)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        VAT: {formatNaira(item.vatAmount)} • Fee: {formatNaira(item.posFee)}
                      </div>
                    </td>

                    {/* Sync Status */}
                    <td className="py-3 px-4 text-center">
                      {item.status === 'pending_sync' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                          PENDING NIBSS
                        </span>
                      )}
                      {item.status === 'conflict_flagged' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          RETRY LOCKED ({item.retryCount})
                        </span>
                      )}
                      {item.status === 'synced' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          SYNCED TO LEDGER
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.status !== 'synced' ? (
                          <button
                            type="button"
                            disabled={syncingItemId === item.id}
                            onClick={() => handleSyncSingle(item.id)}
                            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold text-white transition flex items-center gap-1 cursor-pointer ${
                              item.status === 'conflict_flagged'
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : 'bg-blue-600 hover:bg-blue-700'
                            }`}
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${syncingItemId === item.id ? 'animate-spin' : ''}`}
                            />
                            <span>
                              {item.status === 'conflict_flagged' ? 'Retry NIBSS' : 'Sync Now'}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[10px] font-mono text-emerald-700 font-semibold px-2 py-1">
                            Committed ✓
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setInspectedItem(item)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer"
                          title="Inspect Local-First NIBSS Packet"
                        >
                          <Eye className="w-3.5 h-3.5" />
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

      {/* Modal: Inspect Local-First NIBSS Packet & Cryptographic Hash */}
      {inspectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-5 py-4 bg-[#0A0F1D] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-400" />
                <h3 className="font-mono font-bold text-xs uppercase tracking-wider">
                  Local-First NIBSS Packet Inspector • {inspectedItem.receiptNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedItem(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-500">Offline Reference:</span>
                  <span className="font-bold text-blue-700">{inspectedItem.offlineReference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">NIBSS NIP Session ID:</span>
                  <span className="font-bold text-slate-900">{inspectedItem.nibssSessionId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Target Double-Entry Account:</span>
                  <span className="font-bold text-slate-900">{inspectedItem.targetAccount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Gross / Net Settlement:</span>
                  <span className="font-bold text-emerald-700">
                    {formatNaira(inspectedItem.totalAmount)} / {formatNaira(inspectedItem.netSettlement)}
                  </span>
                </div>
              </div>

              <div className="bg-slate-900 text-slate-200 p-3.5 rounded-xl font-mono text-[11px] space-y-1.5">
                <div className="text-slate-400 text-[10px] uppercase font-bold">
                  SHA-256 Local Idempotency Content Hash:
                </div>
                <div className="text-emerald-400 break-all">{inspectedItem.contentHash}</div>
                <p className="text-[10px] text-zinc-400 font-sans pt-1">
                  This deterministic content hash is stored in browser IndexedDB (Dexie.js) and sent in the{' '}
                  <code className="text-[#60A5FA]">X-MbiteOS-Idempotency-Key</code> header to prevent double-crediting the General Ledger when retrying NIBSS timeouts.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                {inspectedItem.status !== 'synced' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSyncSingle(inspectedItem.id);
                      setInspectedItem(null);
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-mono font-bold text-xs cursor-pointer"
                  >
                    Force Sync Packet Now
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
