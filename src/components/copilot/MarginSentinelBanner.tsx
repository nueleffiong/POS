import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { getMarginCompressionAlerts, MarginCompressionAlert } from '../../utils/aiCopilotLogic';
import { formatNaira } from '../../utils/reconciliation';
import {
  TrendingUp,
  AlertTriangle,
  Zap,
  CheckCircle2,
  SlidersHorizontal,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

export const MarginSentinelBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    products,
    marginThreshold,
    setMarginThreshold,
    updateShelfPriceOneClick,
    simulateMarginCompressionRestock,
  } = usePaySync();

  const [targetMarkup, setTargetMarkup] = useState<number>(20);
  const [recentlyUpdatedIds, setRecentlyUpdatedIds] = useState<string[]>([]);

  const alerts = getMarginCompressionAlerts(products, marginThreshold, targetMarkup);

  const handleApplyNewPrice = (alert: MarginCompressionAlert) => {
    updateShelfPriceOneClick(alert.productId, alert.recommendedRetailPrice);
    setRecentlyUpdatedIds((prev) => [...prev, alert.productId]);
    setTimeout(() => {
      setRecentlyUpdatedIds((prev) => prev.filter((id) => id !== alert.productId));
    }, 3500);
  };

  const handleApplyAllPrices = () => {
    alerts.forEach((a) => {
      updateShelfPriceOneClick(a.productId, a.recommendedRetailPrice);
    });
  };

  return (
    <div className="bg-linear-to-r from-rose-500/10 via-amber-500/10 to-orange-500/10 border border-rose-300 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white uppercase tracking-wider">
                Inflation & Margin Sentinel
              </span>
              <h3 className="font-bold text-sm text-slate-900">
                Wholesale vs. Retail Margin Protection Agent
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                  alerts.length > 0
                    ? 'bg-rose-100 text-rose-800 border-rose-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                }`}
              >
                {alerts.length > 0
                  ? `${alerts.length} Compressed SKU${alerts.length > 1 ? 's' : ''} (<${marginThreshold}%)`
                  : `All SKUs Above ${marginThreshold}% Floor`}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Monitors GRN restock invoices against shelf prices in real time and recommends instant retail repricing.
            </p>
          </div>
        </div>

        {/* Controls: Threshold Selector & Simulate Inflation Hike */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white/90 border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span className="text-slate-600 font-medium">Min Margin Floor:</span>
            <select
              aria-label="Minimum Margin Threshold"
              value={marginThreshold}
              onChange={(e) => setMarginThreshold(Number(e.target.value))}
              className="font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer font-mono"
            >
              <option value={12}>12%</option>
              <option value={15}>15%</option>
              <option value={18}>18%</option>
              <option value={20}>20%</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white/90 border border-slate-300 rounded-lg px-2.5 py-1 text-xs">
            <span className="text-slate-600 font-medium">Target Markup:</span>
            <select
              aria-label="Target Markup Percentage"
              value={targetMarkup}
              onChange={(e) => setTargetMarkup(Number(e.target.value))}
              className="font-bold text-blue-700 bg-transparent focus:outline-none cursor-pointer font-mono"
            >
              <option value={18}>18%</option>
              <option value={20}>20%</option>
              <option value={25}>25%</option>
            </select>
          </div>

          {alerts.length > 1 && (
            <button
              type="button"
              onClick={handleApplyAllPrices}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Update All ({alerts.length}) Prices</span>
            </button>
          )}

          {alerts.length === 0 && (
            <button
              type="button"
              onClick={simulateMarginCompressionRestock}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Simulate Supplier Price Hike</span>
            </button>
          )}
        </div>
      </div>

      {/* Compressed Margin Alert Cards */}
      {alerts.length > 0 ? (
        <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'lg:grid-cols-2'} gap-3 pt-1`}>
          {alerts.map((alert) => {
            const isJustUpdated = recentlyUpdatedIds.includes(alert.productId);
            return (
              <div
                key={alert.productId}
                className="p-4 rounded-xl bg-white border border-rose-200 shadow-xs flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10px] font-bold">
                        {alert.sku}
                      </span>
                      <span className="font-bold text-xs text-slate-900">{alert.productName}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-600 text-white font-mono">
                      {alert.marginPercent}% Gross Margin
                    </span>
                  </div>

                  {/* Exact Prompt Warning Copy */}
                  <div className="p-2.5 rounded-lg bg-amber-50/90 border border-amber-200 text-xs text-slate-800 leading-relaxed">
                    <span className="font-semibold text-rose-700">⚠️ Margin Compression Alert:</span>{' '}
                    Recent restock of{' '}
                    <strong className="text-slate-900">
                      {alert.productName.replace(/\s*\([^)]*\)/g, '').trim()}
                    </strong>{' '}
                    (cost up from{' '}
                    <span className="font-mono font-semibold">{formatNaira(alert.previousCostPrice)}</span> to{' '}
                    <span className="font-mono font-bold text-rose-700">
                      {formatNaira(alert.currentCostPrice)}
                    </span>
                    ) leaves a tight{' '}
                    <strong className="text-rose-700 font-mono">{alert.marginPercent}% margin</strong> at current{' '}
                    <span className="font-mono font-semibold">{formatNaira(alert.currentRetailPrice)}</span> shelf
                    price. Recommended new retail price to maintain your {alert.targetMarginPercent}% target is{' '}
                    <strong className="text-emerald-700 font-mono underline">
                      {formatNaira(alert.recommendedRetailPrice)}
                    </strong>
                    .
                  </div>

                  {/* Cost vs Current vs Recommended Matrix */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">New Restock Cost</div>
                      <div className="font-bold text-slate-900 font-mono tabular-nums">
                        {formatNaira(alert.currentCostPrice)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200">
                      <div className="text-rose-700">Current Shelf Price</div>
                      <div className="font-bold text-rose-800 font-mono tabular-nums">
                        {formatNaira(alert.currentRetailPrice)} ({alert.marginPercent}%)
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200">
                      <div className="text-emerald-700">Recommended ({alert.targetMarginPercent}%)</div>
                      <div className="font-black text-emerald-800 font-mono tabular-nums">
                        {formatNaira(alert.recommendedRetailPrice)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* One-Click Update Shelf Price Action Button */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    Syncs live to all POS checkout counters
                  </span>
                  <button
                    type="button"
                    onClick={() => handleApplyNewPrice(alert)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs ${
                      isJustUpdated
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {isJustUpdated ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Shelf Price Updated!</span>
                      </>
                    ) : (
                      <>
                        <span>One-Click Update Shelf Price ({formatNaira(alert.recommendedRetailPrice)})</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-white/90 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>
              All {products.length} SKUs in catalog maintain healthy gross margins above your {marginThreshold}%
              protection threshold.
            </span>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            Click &ldquo;Simulate Supplier Price Hike&rdquo; above to test inflation alert
          </span>
        </div>
      )}
    </div>
  );
};
