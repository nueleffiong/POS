import React from 'react';
import { Order, ShiftSession } from '../types/paysync';
import {
  OfflineOutboxRecord,
  LocalVaultHealthMetrics,
} from '../services/offlineSyncEngine';
import { usePaySync } from '../context/PaySyncContext';
import {
  X,
  Database,
  RefreshCw,
  Download,
  Printer,
  CheckCircle,
  Clock,
  AlertTriangle,
  Wifi,
  WifiOff,
  HardDrive,
  QrCode,
  ShieldCheck,
} from 'lucide-react';

interface OfflineOutboxDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  isOffline: boolean;
  outboxRecords: OfflineOutboxRecord[];
  vaultHealth: LocalVaultHealthMetrics;
  activeShiftSession: ShiftSession | null;
  onSyncNow: () => Promise<void>;
  onRefreshSnapshot: () => Promise<void>;
  onExportBackup: (format: 'json' | 'csv') => void;
  onReprintReceipt: (order: Order) => void;
}

export const OfflineOutboxDrawer: React.FC<OfflineOutboxDrawerProps> = ({
  isOpen,
  onClose,
  isOffline,
  outboxRecords,
  vaultHealth,
  activeShiftSession,
  onSyncNow,
  onRefreshSnapshot,
  onExportBackup,
  onReprintReceipt,
}) => {
  const { formatAmount } = usePaySync();
  const [actionFeedback, setActionFeedback] = React.useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  if (!isOpen) return null;

  const triggerToast = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 4000);
  };

  const handleManualSync = async () => {
    await onSyncNow();
    triggerToast('✓ Outbox FIFO batch replay completed with client_tx_id idempotency.');
  };

  const handleSnapshotRefresh = async () => {
    setIsRefreshing(true);
    await onRefreshSnapshot();
    setIsRefreshing(false);
    triggerToast('✓ Local Vault catalog, recipe BOMs, and customer loyalty cache refreshed.');
  };

  const formattedSnapshotTime = vaultHealth.lastCatalogSnapshotIso
    ? new Date(vaultHealth.lastCatalogSnapshotIso).toLocaleTimeString('en-NG', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Just now';

  const storageKb = Math.max(12, Math.round(vaultHealth.estimatedStorageBytes / 1024));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#09090B]/50 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-[#F7F7F5] h-full shadow-2xl border-l border-[#E4E4E7] flex flex-col overflow-hidden">
        {/* Slide-Over Header */}
        <div className="px-5 py-4 bg-[#09090B] text-white flex items-center justify-between border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center">
              <Database className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30">
                  MBITEOS_LOCAL_VAULT
                </span>
                {isOffline ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#E11D48]/20 text-rose-300 border border-[#E11D48]/40">
                    <WifiOff className="w-3 h-3" />
                    <span>OFFLINE VAULT ACTIVE</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#10B981]/20 text-emerald-300 border border-[#10B981]/40">
                    <Wifi className="w-3 h-3" />
                    <span>CLOUD CONNECTED</span>
                  </span>
                )}
              </div>
              <h2 className="text-sm font-bold text-white mt-1">
                MbiteOS IndexedDB Vault &amp; Outbox Queue
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close Offline Outbox Drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Banner */}
        {actionFeedback && (
          <div className="px-5 py-2.5 bg-emerald-950 text-emerald-300 border-b border-emerald-800 font-mono text-xs flex items-center justify-between shrink-0">
            <span>{actionFeedback}</span>
            <button
              type="button"
              onClick={() => setActionFeedback(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Drawer Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* 1. Local Vault Health Cards */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-slate-700" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Local Vault Health &amp; Object Stores
                </h3>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                {vaultHealth.isIdbAvailable ? 'IndexedDB Ready (<5ms Lookup)' : 'Memory Vault Active'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Last Snapshot Time
                </div>
                <div className="font-mono text-xs font-extrabold text-slate-900 mt-1">
                  {formattedSnapshotTime}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">Auto-syncs every 5m</div>
              </div>

              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Cached Branch SKUs
                </div>
                <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                  {vaultHealth.totalCachedSkus} SKUs
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  + {vaultHealth.totalCachedCustomers} Customers
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Pending Outbox Queue
                </div>
                <div className="font-mono text-sm font-extrabold text-[#2563EB] mt-1 tabular-nums">
                  {vaultHealth.pendingOutboxCount} Sales
                </div>
                <div className="font-mono text-[10px] text-slate-600 mt-0.5 tabular-nums">
                  {formatAmount(vaultHealth.pendingOutboxTotalNaira)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[10px] font-semibold uppercase text-slate-500">
                  Local Storage Footprint
                </div>
                <div className="font-mono text-sm font-extrabold text-slate-900 mt-1 tabular-nums">
                  {storageKb} KB
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">4 Object Stores</div>
              </div>
            </div>

            {/* Active Shift & Bank Vault Snapshot Bar */}
            <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-slate-600">Cached Shift Bank &amp; Terminal:</span>
                <strong className="font-mono text-slate-900">
                  {activeShiftSession?.assignedBankName || 'Primary Bank Account'}
                  {activeShiftSession?.assignedBankAccountNumber
                    ? ` • ${activeShiftSession.assignedBankAccountNumber}`
                    : ''}
                </strong>
              </div>
              <span className="font-mono text-[11px] text-slate-600">
                {activeShiftSession?.terminalIdentifier || 'POS Terminal #1'}
              </span>
            </div>
          </div>

          {/* 2. Manual Action Controls */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              Manual Vault &amp; Outbox Controls
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualSync}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${vaultHealth.syncingProgress ? 'animate-spin' : ''}`}
                />
                <span>
                  {vaultHealth.syncingProgress
                    ? `Syncing Outbox (${vaultHealth.syncingProgress.current}/${vaultHealth.syncingProgress.total})...`
                    : `Sync Now (${vaultHealth.pendingOutboxCount} Pending)`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSnapshotRefresh}
                disabled={isRefreshing}
                className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Database className={`w-3.5 h-3.5 text-blue-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>Refresh Local Catalog Snapshot</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportBackup('csv');
                  triggerToast('✓ Exported Offline Outbox Ledger Backup (.CSV)');
                }}
                className="px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 border border-[#E2E8F0] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Export Offline Ledger Backup (CSV)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onExportBackup('json');
                  triggerToast('✓ Exported Encrypted Offline Shift Backup (.JSON)');
                }}
                className="px-3 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 border border-[#E2E8F0] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {/* 3. Pending & Synced Outbox Ledger Table */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                  Offline Outbox Transaction Queue (FIFO Idempotent Ledger)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Deterministic <code className="font-mono">client_tx_id</code> prevents duplicate invoices during network retries.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-slate-700">
                {outboxRecords.length} Total Record{outboxRecords.length === 1 ? '' : 's'}
              </span>
            </div>

            {outboxRecords.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
                <div className="text-xs font-bold text-slate-800">
                  Outbox Queue is Empty — All Local Sales Synchronized
                </div>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  When the POS switches to Offline Mode (or if a cloud request takes longer than 3000ms), completed checkouts are immediately written to <code className="font-mono">offline_outbox_queue</code> here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-bold uppercase text-slate-500">
                      <th className="py-2.5 px-3">Invoice # &amp; Token</th>
                      <th className="py-2.5 px-3">Time</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Payment</th>
                      <th className="py-2.5 px-3">Captured IMEI/Serial</th>
                      <th className="py-2.5 px-3">Sync Status</th>
                      <th className="py-2.5 px-3 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {outboxRecords.map((rec) => {
                      const capturedImeis = rec.line_items_payload
                        .map((li) => li.serial_or_imei_number)
                        .filter(Boolean);
                      const timeStr = new Date(rec.created_at_iso).toLocaleTimeString('en-NG', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      });

                      return (
                        <tr key={rec.client_tx_id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-3">
                            <div className="font-mono font-bold text-slate-900">
                              {rec.invoice_payload.receipt_number}
                            </div>
                            <div
                              className="font-mono text-[10px] text-slate-500 truncate max-w-[140px]"
                              title={rec.client_tx_id}
                            >
                              {rec.sync_token_short}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums">
                            {timeStr}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-extrabold text-slate-900 tabular-nums">
                            {formatAmount(rec.invoice_payload.total_amount)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-mono text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-[#E2E8F0]">
                              {rec.invoice_payload.payment_method}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[10px]">
                            {capturedImeis.length > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200 font-bold">
                                <QrCode className="w-3 h-3 text-indigo-600" />
                                <span>{capturedImeis.join(', ')}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {rec.sync_status === 'synced' ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span>SYNCED</span>
                              </span>
                            ) : rec.sync_status === 'syncing' ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                                <RefreshCw className="w-3 h-3 text-blue-600 animate-spin" />
                                <span>SYNCING</span>
                              </span>
                            ) : rec.sync_status === 'conflict_flagged' ? (
                              <span
                                className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200"
                                title={rec.conflict_notes}
                              >
                                <AlertTriangle className="w-3 h-3 text-rose-600" />
                                <span>VARIANCE QUEUED</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25">
                                <Clock className="w-3 h-3 text-[#2563EB]" />
                                <span>PENDING SYNC</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                onReprintReceipt(rec.full_order_snapshot);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition"
                              title="Reprint Offline Verified Thermal Receipt"
                            >
                              <Printer className="w-3 h-3 text-emerald-400" />
                              <span>Reprint Offline Receipt</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
