import React from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { computeWorkspaceTelemetryKpis } from '../utils/mbiteOsBrand';

interface MbiteOsBentoKpiStripProps {
  className?: string;
}

export const MbiteOsBentoKpiStrip: React.FC<MbiteOsBentoKpiStripProps> = ({ className = '' }) => {
  const { orders, products, offlineQueue, offlineSyncQueue, formatAmount, isOffline } = usePaySync();

  const pendingSyncCount =
    offlineQueue.length +
    offlineSyncQueue.filter(
      (item) => item.status === 'pending_sync' || item.status === 'conflict_flagged'
    ).length;

  const kpis = computeWorkspaceTelemetryKpis({
    orders,
    products,
    pendingOfflineSyncCount: pendingSyncCount,
  });

  return (
    <section
      aria-label="Workspace Telemetry Summary"
      data-testid="mbiteos-bento-kpi-strip"
      className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 ${className}`}
    >
      {/* 1. Today's Gross Sales */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 spatial-card flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            TODAY&apos;S GROSS SALES
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase text-[#10B981]">
            LIVE LEDGER
          </span>
        </div>
        <div className="font-mono text-xl font-bold text-[#09090B] tabular-nums tracking-tight">
          {formatAmount(kpis.todaysGrossSales)}
        </div>
        <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
          {orders.filter((o) => o.status !== 'voided').length} settled receipts
        </div>
      </div>

      {/* 2. Net Cash vs. Transfer */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 spatial-card flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            NET CASH VS. TRANSFER
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase text-[#2563EB] tabular-nums">
            {kpis.cashSharePct}% CASH
          </span>
        </div>
        <div className="font-mono text-sm font-bold text-[#09090B] tabular-nums flex items-baseline gap-1.5 flex-wrap">
          <span>{formatAmount(kpis.cashSalesTotal)}</span>
          <span className="text-zinc-400 font-normal">/</span>
          <span className="text-[#2563EB]">{formatAmount(kpis.transferAndCardTotal)}</span>
        </div>
        <div className="text-[11px] text-zinc-500 font-mono">
          Cash Drawer · Bank &amp; POS Rails
        </div>
      </div>

      {/* 3. Low Stock Alerts */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 spatial-card flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            LOW STOCK ALERTS
          </span>
          <span
            className={`font-mono text-[10px] font-semibold uppercase ${
              kpis.lowStockCount > 0 ? 'text-[#E11D48]' : 'text-[#10B981]'
            }`}
          >
            {kpis.lowStockCount > 0 ? 'ACTION NEEDED' : 'HEALTHY'}
          </span>
        </div>
        <div
          className={`font-mono text-xl font-bold tabular-nums tracking-tight ${
            kpis.lowStockCount > 0 ? 'text-[#E11D48]' : 'text-[#09090B]'
          }`}
        >
          {kpis.lowStockCount} SKUs
        </div>
        <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
          {kpis.outOfStockCount} out of stock · {products.length} total SKUs
        </div>
      </div>

      {/* 4. Pending Offline Sync */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 spatial-card flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
            PENDING OFFLINE SYNC
          </span>
          <span
            className={`font-mono text-[10px] font-semibold uppercase ${
              isOffline || kpis.pendingOfflineSyncCount > 0
                ? 'text-[#E11D48]'
                : 'text-[#10B981]'
            }`}
          >
            {isOffline ? '[ OFFLINE ]' : '[ SYNC: LIVE ]'}
          </span>
        </div>
        <div
          className={`font-mono text-xl font-bold tabular-nums tracking-tight ${
            kpis.pendingOfflineSyncCount > 0 ? 'text-[#E11D48]' : 'text-[#10B981]'
          }`}
        >
          {kpis.pendingOfflineSyncCount > 0
            ? `[ OFFLINE_QUEUE: ${kpis.pendingOfflineSyncCount} ]`
            : '0 QUEUED'}
        </div>
        <div className="text-[11px] text-zinc-500 font-mono">
          IndexedDB local vault ready
        </div>
      </div>
    </section>
  );
};
