import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Package,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import { ExpiryNotificationSeverity } from '../types/paysync';
import {
  formatDailyExpiringSoonReportCsv,
  formatDailyExpiringSoonWhatsAppSummary,
} from '../utils/expiryNotificationLogic';

const THRESHOLD_OPTIONS = [14, 30, 60, 90] as const;

export const DailyExpiringSoonReportView: React.FC = () => {
  const {
    currentTenant,
    countryProfile,
    expiryThresholdDays,
    setExpiryThresholdDays,
    dailyExpiringSoonReport,
    regenerateDailyExpiringSoonReport,
    launchExpiryClearanceCampaign,
    navigateTo,
    formatAmount,
  } = useMbiteCore();

  const [severityFilter, setSeverityFilter] = useState<'all' | ExpiryNotificationSeverity>('all');
  const [copiedWhatsApp, setCopiedWhatsApp] = useState<boolean>(false);
  const [exportedCsv, setExportedCsv] = useState<boolean>(false);

  const filteredItems = useMemo(() => {
    if (severityFilter === 'all') return dailyExpiringSoonReport.items;
    return dailyExpiringSoonReport.items.filter((item) => item.severity === severityFilter);
  }, [dailyExpiringSoonReport.items, severityFilter]);

  const handleExportCsv = () => {
    const csv = formatDailyExpiringSoonReportCsv(dailyExpiringSoonReport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MbiteOS-Expiring-Soon-${dailyExpiringSoonReport.reportDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedCsv(true);
    setTimeout(() => setExportedCsv(false), 2500);
  };

  const handleCopyWhatsApp = () => {
    const text = formatDailyExpiringSoonWhatsAppSummary(
      dailyExpiringSoonReport,
      currentTenant.businessName,
      countryProfile.symbol || '$'
    );
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedWhatsApp(true);
    setTimeout(() => setCopiedWhatsApp(false), 2500);
  };

  const generatedTimeLabel = new Date(dailyExpiringSoonReport.generatedAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const { summary } = dailyExpiringSoonReport;

  return (
    <div data-testid="owner-daily-expiring-soon-report" className="space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold tracking-tight text-[#09090B]">
                Daily &ldquo;Expiring Soon&rdquo; Report
              </h2>
              <span className="px-2.5 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[11px] font-bold text-[#09090B]">
                {dailyExpiringSoonReport.reportDate}
              </span>
              <span className="font-mono text-[11px] text-zinc-500">
                Generated {generatedTimeLabel} · {dailyExpiringSoonReport.branchLabel}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              Automated daily stock-expiry briefing listing every active batch expiring within{' '}
              <strong className="font-mono text-[#09090B]">{expiryThresholdDays} days</strong> plus
              expired quarantined items.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Window selector */}
            <div
              role="group"
              aria-label="Report horizon days"
              className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]"
            >
              {THRESHOLD_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  data-testid={`report-horizon-${days}d-btn`}
                  onClick={() => setExpiryThresholdDays(days)}
                  className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] font-bold transition cursor-pointer ${
                    expiryThresholdDays === days
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>

            <button
              type="button"
              data-testid="refresh-daily-expiry-report-btn"
              onClick={() => regenerateDailyExpiringSoonReport()}
              className="px-3 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Refresh Report</span>
            </button>

            <button
              type="button"
              data-testid="copy-daily-expiry-whatsapp-btn"
              onClick={handleCopyWhatsApp}
              className="px-3 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedWhatsApp ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Brief Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Copy WhatsApp Brief</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="export-daily-expiry-csv-btn"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer tactile-btn-shadow"
            >
              {exportedCsv ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>CSV Exported</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV ↓</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 p-4 space-y-1">
            <div className="text-xs font-semibold text-zinc-500">Flagged Batches</div>
            <div className="font-mono text-2xl font-extrabold text-[#09090B] tabular-nums">
              {summary.totalFlaggedSkus}
            </div>
            <div className="font-mono text-[11px] text-zinc-500">
              {summary.totalAtRiskUnits.toLocaleString()} total units at risk
            </div>
          </div>

          <div className="rounded-xl border border-[#E11D48]/25 bg-[#E11D48]/[0.04] p-4 space-y-1">
            <div className="text-xs font-semibold text-[#E11D48]">Expired &amp; Critical (≤14d)</div>
            <div className="font-mono text-2xl font-extrabold text-[#E11D48] tabular-nums">
              {summary.expiredCount + summary.criticalCount}
            </div>
            <div className="font-mono text-[11px] text-zinc-600">
              {summary.expiredCount} expired · {summary.criticalCount} critical ≤14d
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] bg-white p-4 space-y-1">
            <div className="text-xs font-semibold text-zinc-500">Cost Value at Risk</div>
            <div className="font-mono text-2xl font-extrabold text-[#09090B] tabular-nums">
              {formatAmount(summary.totalCostAtRisk)}
            </div>
            <div className="text-[11px] text-zinc-500">Capital exposure if unsold</div>
          </div>

          <div className="rounded-xl border border-[#E4E4E7] bg-white p-4 space-y-1">
            <div className="text-xs font-semibold text-zinc-500">Retail Value at Risk</div>
            <div className="font-mono text-2xl font-extrabold text-[#2563EB] tabular-nums">
              {formatAmount(summary.totalRetailAtRisk)}
            </div>
            <div className="text-[11px] text-zinc-500">Recoverable via clearance promo</div>
          </div>
        </div>
      </div>

      {/* Filter Bar + Itemized Table */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${summary.totalFlaggedSkus})` },
                { id: 'expired', label: `Expired (${summary.expiredCount})` },
                { id: 'critical', label: `Critical ≤14d (${summary.criticalCount})` },
                { id: 'warning', label: `Warning ≤30d (${summary.warningCount})` },
                { id: 'upcoming', label: `Upcoming (${summary.upcomingCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSeverityFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer border ${
                  severityFilter === f.id
                    ? 'bg-[#09090B] text-white border-[#09090B]'
                    : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {summary.totalFlaggedSkus > 0 && (
              <button
                type="button"
                onClick={() => launchExpiryClearanceCampaign()}
                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Launch 15% Clearance Promo</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-zinc-500" />
              <span>Manage Stock</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                <th className="py-3 px-5">Product &amp; SKU</th>
                <th className="py-3 px-4">Batch</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Cost at Risk</th>
                <th className="py-3 px-5">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-zinc-500">
                    No inventory items match this filter for today&apos;s report.
                  </td>
                </tr>
              ) : (
                filteredItems.map((row) => {
                  const isExpired = row.severity === 'expired';
                  const isCritical = row.severity === 'critical';
                  const pillStyle = isExpired
                    ? 'bg-[#E11D48] text-white'
                    : isCritical
                    ? 'bg-[#E11D48]/[0.1] text-[#E11D48] border border-[#E11D48]/30'
                    : row.severity === 'warning'
                    ? 'bg-[#2563EB]/[0.1] text-[#2563EB] border border-[#2563EB]/25'
                    : 'bg-[#F7F7F5] text-zinc-700 border border-[#E4E4E7]';

                  return (
                    <tr key={`${row.productId}-${row.expiryDate}`} className="hover:bg-[#F7F7F5]/60">
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-[#09090B]">{row.productName}</div>
                        <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                          {row.sku} · {row.category}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-700 whitespace-nowrap">
                        {row.batchNumber}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#09090B] whitespace-nowrap">
                        {row.expiryDate}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase ${pillStyle}`}
                        >
                          {isExpired
                            ? `EXPIRED (${Math.abs(row.daysRemaining)}d ago)`
                            : `${row.daysRemaining}d left`}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                        {row.stockQty.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#E11D48] tabular-nums whitespace-nowrap">
                        {formatAmount(row.costAtRisk)}
                      </td>
                      <td className="py-3.5 px-5">
                        <span className="inline-flex items-center gap-1.5 text-zinc-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span>{row.recommendedAction}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
