import React, { useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { SupabaseSyncCard } from './SupabaseSyncCard';
import {
  computeOfflineSyncMetrics,
  getPlainOfflineSyncStatusLabel,
  type OfflineSyncTransactionItem,
} from '../utils/offlineSyncLogic';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';

interface OfflineSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const formatPaymentMethodPlain = (method: OfflineSyncTransactionItem['paymentMethod']): string => {
  switch (method) {
    case 'bank_transfer':
      return 'Bank Transfer';
    case 'moniepoint_pos':
    case 'opay_pos':
      return 'Card Terminal';
    case 'cash':
      return 'Cash';
    default:
      return String(method).replace(/_/g, ' ');
  }
};

export const OfflineSyncModal: React.FC<OfflineSyncModalProps> = ({ isOpen, onClose }) => {
  const {
    offlineSyncQueue,
    offlineReceiptsList,
    clearFailedOfflineReceipt,
    exportFailedOfflineReceiptsNow,
    isOffline,
    syncOfflineQueueWithNibss,
    syncSingleOfflineItem,
    formatAmount,
    cloudSyncState,
    triggerCloudSyncNow,
    activeBusinessId,
  } = usePaySync();

  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingItemId, setSyncingItemId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);

  const metrics = useMemo(
    () => computeOfflineSyncMetrics(offlineSyncQueue, isOffline),
    [offlineSyncQueue, isOffline]
  );

  const queuedReceiptsCount = useMemo(
    () => offlineReceiptsList.filter((r) => r.status === 'pending' || r.status === 'failed').length,
    [offlineReceiptsList]
  );
  const failedReceiptsCount = useMemo(
    () => offlineReceiptsList.filter((r) => r.status === 'failed').length,
    [offlineReceiptsList]
  );
  const queuedReceiptsValue = useMemo(
    () =>
      offlineReceiptsList
        .filter((r) => r.status === 'pending')
        .reduce((sum, r) => sum + (Number(r.p_total_amount) || 0), 0),
    [offlineReceiptsList]
  );
  const failedReceiptsValue = useMemo(
    () =>
      offlineReceiptsList
        .filter((r) => r.status === 'failed')
        .reduce((sum, r) => sum + (Number(r.p_total_amount) || 0), 0),
    [offlineReceiptsList]
  );

  const actionableCount = Math.max(metrics.pendingCount + metrics.conflictCount, queuedReceiptsCount);

  if (!isOpen) return null;

  const handleSyncAll = async () => {
    if (isSyncingAll || actionableCount === 0) return;
    setIsSyncingAll(true);
    setStatusNotice(null);
    await new Promise((r) => setTimeout(r, 300));
    const syncedCount = await syncOfflineQueueWithNibss();
    setIsSyncingAll(false);
    if (syncedCount > 0) {
      setStatusNotice(`Synced ${syncedCount} offline sale${syncedCount === 1 ? '' : 's'} to Live Cloud.`);
      setTimeout(() => setStatusNotice(null), 4000);
    }
  };

  const handleSyncSingle = async (item: OfflineSyncTransactionItem) => {
    setSyncingItemId(item.id);
    setStatusNotice(null);
    await new Promise((r) => setTimeout(r, 250));
    await syncSingleOfflineItem(item.id);
    setSyncingItemId(null);
    setStatusNotice(`Receipt ${item.receiptNumber} synced successfully.`);
    setTimeout(() => setStatusNotice(null), 3500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Offline Sales Sync"
      data-testid="offline-sync-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/45 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                isOffline
                  ? 'bg-amber-50 border-amber-300 text-amber-700'
                  : actionableCount > 0
                  ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]'
                  : 'bg-[#10B981]/[0.08] border-[#10B981]/25 text-[#10B981]'
              }`}
            >
              {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold tracking-tight text-[#09090B]">
                  Offline Receipt Outbox &amp; Cloud Sync
                </h2>
                <span
                  data-testid="offline-sync-modal-badge"
                  className={`font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                    isOffline
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : actionableCount > 0
                      ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]'
                      : 'bg-[#10B981]/[0.08] border-[#10B981]/25 text-[#10B981]'
                  }`}
                >
                  {isOffline
                    ? 'OFFLINE CHECKOUT MODE · Catalog Cached'
                    : actionableCount > 0
                    ? `${actionableCount} Queued Receipt(s)`
                    : 'ONLINE · FIRESTORE LIVE'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                Minimal POS receipts queued offline under{' '}
                <span className="font-mono text-[11px]">mbite_offline_receipts_{activeBusinessId}</span>{' '}
                replay idempotently on reconnect.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {actionableCount > 0 && (
              <button
                type="button"
                data-testid="offline-sync-all-btn"
                disabled={isSyncingAll || isOffline}
                title={isOffline ? 'Requires internet connection' : 'Replay queued offline receipts now'}
                onClick={handleSyncAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
                <span>{isSyncingAll ? 'Syncing...' : `Sync All Now (${actionableCount})`}</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close offline sync modal"
              data-testid="offline-sync-modal-close"
              onClick={onClose}
              className="p-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-500 hover:text-[#09090B] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <SupabaseSyncCard />

        {/* Summary Strip */}
        <div className="px-6 py-3.5 bg-[#F7F7F5] border-b border-[#E4E4E7] grid grid-cols-3 gap-3 shrink-0">
          <div className="bg-white rounded-xl border border-[#E4E4E7] px-3.5 py-2.5">
            <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
              Queued Receipts
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-mono font-black text-[#2563EB] tabular-nums">
                {Math.max(metrics.pendingCount, queuedReceiptsCount - failedReceiptsCount)}
              </span>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {formatAmount(
                  queuedReceiptsValue ||
                    offlineSyncQueue
                      .filter((i) => i.status === 'pending_sync')
                      .reduce((sum, i) => sum + i.totalAmount, 0)
                )}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E4E4E7] px-3.5 py-2.5">
            <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
              Failed Receipts
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-mono font-black text-[#E11D48] tabular-nums">
                {Math.max(metrics.conflictCount, failedReceiptsCount)}
              </span>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {formatAmount(
                  failedReceiptsValue ||
                    offlineSyncQueue
                      .filter((i) => i.status === 'conflict_flagged')
                      .reduce((sum, i) => sum + i.totalAmount, 0)
                )}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#E4E4E7] px-3.5 py-2.5">
            <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
              Synced
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg font-mono font-black text-[#10B981] tabular-nums">
                {metrics.syncedCount}
              </span>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {formatAmount(metrics.totalSyncedValue)}
              </span>
            </div>
          </div>
        </div>

        {/* Cloud Database & Safety Valve Controls Strip */}
        <div
          data-testid="cloud-sync-modal-strip"
          className="px-6 py-3 bg-white border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                !cloudSyncState.isOnline || isOffline
                  ? 'bg-amber-500'
                  : cloudSyncState.pendingCount > 0
                  ? 'bg-[#2563EB]'
                  : 'bg-[#10B981]'
              }`}
            />
            <span className="font-bold text-[#09090B]">
              Cloud Sync ({cloudSyncState.providerLabel})
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              · {queuedReceiptsCount} receipt(s) queued
              {cloudSyncState.lastSyncedAt
                ? ` · Last synced ${new Date(cloudSyncState.lastSyncedAt).toLocaleTimeString()}`
                : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(offlineReceiptsList.length > 0 || failedReceiptsCount > 0) && (
              <>
                <button
                  type="button"
                  data-testid="offline-export-failed-btn"
                  onClick={() => void exportFailedOfflineReceiptsNow('json')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-semibold cursor-pointer"
                  title="Download queued or failed offline receipts as JSON"
                >
                  <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Export Failed Receipts</span>
                </button>
                {failedReceiptsCount > 0 && (
                  <button
                    type="button"
                    data-testid="offline-clear-failed-btn"
                    onClick={() => void clearFailedOfflineReceipt()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#E11D48] text-xs font-semibold cursor-pointer"
                    title="Clear permanently failed receipts from the retry outbox"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Failed ({failedReceiptsCount})</span>
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              data-testid="cloud-sync-now-btn"
              disabled={isCloudSyncing || !cloudSyncState.isOnline || isOffline}
              onClick={async () => {
                setIsCloudSyncing(true);
                try {
                  await syncOfflineQueueWithNibss();
                  const res = await triggerCloudSyncNow();
                  if (res.error) {
                    setStatusNotice(`Cloud sync warning: ${res.error}`);
                  } else {
                    setStatusNotice(
                      `Cloud sync complete (${res.flushedCount} flushed, ${res.pulledCount} pulled).`
                    );
                  }
                } finally {
                  setIsCloudSyncing(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isCloudSyncing ? 'animate-spin' : ''}`} />
              <span>{isCloudSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>

        {statusNotice && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-[#10B981] text-xs font-semibold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Receipt-Only Outbox Table */}
        <div className="overflow-auto flex-1">
          {offlineReceiptsList.length > 0 && (
            <div className="border-b border-[#E4E4E7]">
              <div className="px-4 py-2 bg-[#F7F7F5] border-b border-[#E4E4E7] flex items-center justify-between text-[10px] font-mono font-bold uppercase text-zinc-500">
                <span>Minimal Idempotent Receipt Outbox ({offlineReceiptsList.length})</span>
                <span>Scope: {activeBusinessId}</span>
              </div>
              <table className="w-full text-left text-xs border-collapse">
                <tbody className="divide-y divide-[#E4E4E7]">
                  {offlineReceiptsList.map((rec) => (
                    <tr key={rec.p_sale_id} className="hover:bg-[#F7F7F5]/60">
                      <td className="py-3 px-4 font-mono font-bold text-[#09090B]">
                        <div>{rec.receiptNumber || rec.p_sale_id}</div>
                        <div className="text-[10px] text-zinc-500 font-normal">
                          {rec.p_items.length} item(s) · {rec.p_cashier_email}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-zinc-600">{rec.p_payment_method}</td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                        {formatAmount(rec.p_total_amount)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${
                            rec.status === 'failed'
                              ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/25 text-[#E11D48]'
                              : 'bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]'
                          }`}
                        >
                          {rec.status === 'failed' ? 'Failed' : 'Queued'}
                        </span>
                        {rec.lastError && (
                          <div className="text-[10px] text-[#E11D48] mt-0.5 max-w-[180px] mx-auto">
                            {rec.lastError}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void clearFailedOfflineReceipt(rec.p_sale_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#E11D48] text-[11px] font-semibold cursor-pointer"
                          title="Discard this failed receipt from outbox"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {offlineSyncQueue.length === 0 && offlineReceiptsList.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500">
              No offline sales queued. All POS receipts are synced.
            </div>
          ) : offlineSyncQueue.length === 0 ? null : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono font-bold text-[10px] tracking-wider border-b border-[#E4E4E7]">
                  <th className="py-3 px-4">Receipt #</th>
                  <th className="py-3 px-3">Branch &amp; Cashier</th>
                  <th className="py-3 px-3">Payment</th>
                  <th className="py-3 px-3 text-right">Amount</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {offlineSyncQueue.map((item) => {
                  const statusLabel = getPlainOfflineSyncStatusLabel(item.status);
                  const isRowSyncing = syncingItemId === item.id;
                  return (
                    <tr key={item.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono font-bold text-[#09090B] whitespace-nowrap">
                          {item.receiptNumber}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate max-w-[175px] mt-0.5">
                          {item.itemsSummary}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 align-top">
                        <div className="font-semibold text-[#09090B] leading-snug">
                          {item.branchName}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">{item.cashierName}</div>
                      </td>
                      <td className="py-3.5 px-3 align-top">
                        <div className="font-medium text-[#09090B] whitespace-nowrap">
                          {formatPaymentMethodPlain(item.paymentMethod)}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 whitespace-nowrap">
                          {item.targetAccount}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right align-top font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                        {formatAmount(item.totalAmount)}
                      </td>
                      <td className="py-3.5 px-3 text-center align-top">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border whitespace-nowrap ${
                            item.status === 'synced'
                              ? 'bg-[#10B981]/[0.1] border-[#10B981]/25 text-[#10B981]'
                              : item.status === 'conflict_flagged'
                              ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/25 text-[#E11D48]'
                              : 'bg-[#2563EB]/[0.08] border-[#2563EB]/25 text-[#2563EB]'
                          }`}
                        >
                          {item.status === 'synced' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : item.status === 'conflict_flagged' ? (
                            <AlertTriangle className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                        {item.status === 'conflict_flagged' && item.failureReason && (
                          <div className="text-[10px] text-[#E11D48] mt-1 max-w-[165px] mx-auto leading-tight">
                            {item.failureReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right align-top whitespace-nowrap">
                        {item.status === 'synced' ? (
                          <span className="font-mono text-[11px] font-semibold text-[#10B981]">
                            Done
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isRowSyncing || isSyncingAll}
                            onClick={() => handleSyncSingle(item)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              item.status === 'conflict_flagged'
                                ? 'bg-[#E11D48] hover:bg-rose-700 text-white'
                                : 'bg-[#09090B] hover:bg-zinc-800 text-white'
                            }`}
                          >
                            {isRowSyncing
                              ? 'Syncing...'
                              : item.status === 'conflict_flagged'
                              ? 'Retry'
                              : 'Sync Now'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export const OfflineSyncDashboard = OfflineSyncModal;
