import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  FileBarChart2,
  Sparkles,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';

const THRESHOLD_OPTIONS = [14, 30, 60, 90] as const;

export const AutomatedExpiryNotificationPanel: React.FC = () => {
  const {
    expiryThresholdDays,
    setExpiryThresholdDays,
    expiryNotifications,
    unacknowledgedExpiryCount,
    acknowledgeExpiryNotification,
    acknowledgeAllExpiryNotifications,
    dailyExpiringSoonReport,
    launchExpiryClearanceCampaign,
    openOwnerExpiryReport,
    formatAmount,
  } = useMbiteCore();

  const [expanded, setExpanded] = useState<boolean>(true);
  const [showReviewed, setShowReviewed] = useState<boolean>(false);

  const visibleNotifications = showReviewed
    ? expiryNotifications
    : expiryNotifications.filter((n) => !n.acknowledged);

  const expiredCount = dailyExpiringSoonReport.summary.expiredCount;
  const approachingCount =
    dailyExpiringSoonReport.summary.criticalCount +
    dailyExpiringSoonReport.summary.warningCount +
    dailyExpiringSoonReport.summary.upcomingCount;

  return (
    <section
      aria-label="Automated Expiry Notification Monitor"
      data-testid="inventory-expiry-notification-panel"
      className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-b border-[#E4E4E7] bg-[#F7F7F5]/60">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
              unacknowledgedExpiryCount > 0
                ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/25 text-[#E11D48]'
                : 'bg-[#10B981]/[0.08] border-[#10B981]/25 text-[#10B981]'
            }`}
          >
            <Bell className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#09090B] tracking-tight">
                Automated Expiry Notifications
              </h2>
              {unacknowledgedExpiryCount > 0 ? (
                <span
                  data-testid="expiry-unacknowledged-badge"
                  className="px-2 py-0.5 rounded-md bg-[#E11D48] text-white font-mono text-[10px] font-bold"
                >
                  {unacknowledgedExpiryCount} UNREVIEWED
                </span>
              ) : (
                <span
                  data-testid="expiry-unacknowledged-badge"
                  className="px-2 py-0.5 rounded-md bg-[#10B981]/[0.1] text-[#10B981] border border-[#10B981]/25 font-mono text-[10px] font-bold"
                >
                  ALL REVIEWED
                </span>
              )}
              <span className="font-mono text-[11px] text-zinc-500">
                Daily Report {dailyExpiringSoonReport.reportDate} · {approachingCount} expiring soon
                {expiredCount > 0 ? ` · ${expiredCount} expired` : ''}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Continuously monitors active inventory batches and feeds the Owner Dashboard&apos;s daily
              &ldquo;Expiring Soon&rdquo; report. At-risk cost:{' '}
              <strong className="font-mono text-[#09090B]">
                {formatAmount(dailyExpiringSoonReport.summary.totalCostAtRisk)}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Alert Lead-Time Window Selector */}
          <div
            role="group"
            aria-label="Expiry alert threshold window"
            className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-white border border-[#E4E4E7]"
          >
            {THRESHOLD_OPTIONS.map((days) => {
              const active = expiryThresholdDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  data-testid={`expiry-threshold-${days}d-btn`}
                  onClick={() => setExpiryThresholdDays(days)}
                  className={`px-2 py-1 rounded-md font-mono text-[10px] font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5]'
                  }`}
                >
                  {days}d
                </button>
              );
            })}
          </div>

          {unacknowledgedExpiryCount > 0 && (
            <button
              type="button"
              data-testid="expiry-acknowledge-all-btn"
              onClick={acknowledgeAllExpiryNotifications}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Acknowledge All</span>
            </button>
          )}

          {expiryNotifications.length > 0 && (
            <button
              type="button"
              data-testid="expiry-launch-clearance-btn"
              onClick={() => launchExpiryClearanceCampaign()}
              className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Launch Clearance</span>
            </button>
          )}

          <button
            type="button"
            data-testid="inventory-open-daily-expiry-report-btn"
            onClick={openOwnerExpiryReport}
            className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer tactile-btn-shadow"
          >
            <FileBarChart2 className="w-3.5 h-3.5" />
            <span>Open Daily Report →</span>
          </button>

          <button
            type="button"
            aria-label={expanded ? 'Collapse expiry notifications' : 'Expand expiry notifications'}
            onClick={() => setExpanded((prev) => !prev)}
            className="p-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600 cursor-pointer"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expandable Notification Feed */}
      {expanded && (
        <div className="p-4 space-y-2.5">
          {expiryNotifications.length === 0 ? (
            <div className="py-5 text-center text-xs text-zinc-500">
              No active stock batches expire within the next{' '}
              <span className="font-mono font-bold text-[#09090B]">{expiryThresholdDays} days</span>.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] text-zinc-500 px-1">
                <span>
                  Showing {visibleNotifications.length} of {expiryNotifications.length} flagged
                  batch{expiryNotifications.length === 1 ? '' : 'es'} (next {expiryThresholdDays}{' '}
                  days)
                </span>
                {expiryNotifications.some((n) => n.acknowledged) && (
                  <button
                    type="button"
                    onClick={() => setShowReviewed((prev) => !prev)}
                    className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    {showReviewed ? 'Hide reviewed alerts' : 'Show reviewed alerts'}
                  </button>
                )}
              </div>

              {visibleNotifications.length === 0 ? (
                <div className="py-4 px-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-xs text-zinc-600 flex items-center justify-between">
                  <span>
                    All {expiryNotifications.length} expiry alerts for today have been reviewed.
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowReviewed(true)}
                    className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    View all →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#E4E4E7] border border-[#E4E4E7] rounded-xl overflow-hidden">
                  {visibleNotifications.map((notif) => {
                    const isExpired = notif.severity === 'expired';
                    const isCritical = notif.severity === 'critical';
                    const badgeClasses = isExpired
                      ? 'bg-[#E11D48] text-white'
                      : isCritical
                      ? 'bg-[#E11D48]/[0.1] text-[#E11D48] border border-[#E11D48]/30'
                      : notif.severity === 'warning'
                      ? 'bg-[#2563EB]/[0.1] text-[#2563EB] border border-[#2563EB]/25'
                      : 'bg-[#F7F7F5] text-zinc-700 border border-[#E4E4E7]';

                    const badgeText = isExpired
                      ? `EXPIRED ${Math.abs(notif.daysRemaining)}D AGO`
                      : `${notif.daysRemaining}D LEFT`;

                    return (
                      <div
                        key={notif.id}
                        data-testid={`expiry-notification-row-${notif.sku}`}
                        className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white ${
                          notif.acknowledged ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${badgeClasses}`}
                            >
                              {badgeText}
                            </span>
                            <span className="text-xs font-bold text-[#09090B] truncate">
                              {notif.productName}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-500">
                              {notif.sku} · {notif.batchNumber}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-600">
                            <span className="font-mono">
                              Exp: <strong className="text-[#09090B]">{notif.expiryDate}</strong>
                            </span>
                            <span className="font-mono">
                              Stock: <strong className="text-[#09090B]">{notif.stockQty} units</strong>
                            </span>
                            <span className="font-mono">
                              Cost Risk:{' '}
                              <strong className="text-[#E11D48]">
                                {formatAmount(notif.costAtRisk)}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#2563EB] font-medium">
                              <AlertTriangle className="w-3 h-3" />
                              {notif.recommendedAction}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {notif.acknowledged ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10B981]/[0.1] text-[#10B981] font-mono text-[10px] font-bold">
                              <Check className="w-3 h-3" />
                              Reviewed
                            </span>
                          ) : (
                            <button
                              type="button"
                              data-testid={`ack-expiry-btn-${notif.sku}`}
                              onClick={() => acknowledgeExpiryNotification(notif.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1 transition cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Acknowledge</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
