import React, { useState } from 'react';
import {
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  Info,
  CheckCircle2,
  ChevronRight,
  RefreshCw,
  ArrowRight,
  Zap,
  Award,
  Clock,
  Calendar,
  Send,
  QrCode,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';

export const AIAutopilotWatchtowerScreen: React.FC = () => {
  const {
    aiAutopilotInsights,
    markAIInsightRead,
    runLiveAIAutopilotScan,
    launchExpiryClearanceCampaign,
    loyaltyCampaigns,
    topUpLoyaltyCampaignBudget,
    navigateTo,
    formatAmount,
  } = usePaySync();

  const [severityFilter, setSeverityFilter] = useState<'all' | 'action_required' | 'warning' | 'info'>('all');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const handleTriggerDiagnosticScan = async () => {
    setIsScanning(true);
    try {
      const count = await runLiveAIAutopilotScan();
      setActionBanner(
        `AI Autopilot Sentinel evaluated ${count} live telemetry signals across near-expiry FEFO batches, serial/recipe variances, campaign budgets, and shift drawers.`
      );
      setTimeout(() => setActionBanner(null), 5000);
    } finally {
      setIsScanning(false);
    }
  };

  const handleQuickRemediate = async (insightId: string, insightType: string) => {
    await markAIInsightRead(insightId);
    if (insightType === 'expiry_guardrail') {
      await launchExpiryClearanceCampaign(insightId);
      setActionBanner(
        'Launched 15% Clearance Discount Campaign via WhatsApp/SMS for near-expiry Pharmacy & Supermarket batches.'
      );
    } else if (insightType === 'serial_variance') {
      navigateTo('/app/dashboard/shifts', 'shifts_hub');
    } else if (insightType === 'campaign_budget') {
      const criticalCamp = loyaltyCampaigns[1] || loyaltyCampaigns[0];
      if (criticalCamp) {
        await topUpLoyaltyCampaignBudget(criticalCamp.id, 100000);
        setActionBanner(
          `Auto-remediated: Topped up "${criticalCamp.campaignName}" by ${formatAmount(100000)} and marked insight resolved.`
        );
      }
    } else if (insightType === 'shift_discrepancy') {
      navigateTo('/app/dashboard/shifts', 'shifts_hub');
    } else if (insightType === 'churn_dropoff') {
      navigateTo('/app/dashboard/campaigns', 'campaigns_hub');
    } else {
      setActionBanner('Insight acknowledged and logged in executive telemetry.');
    }
    setTimeout(() => setActionBanner(null), 5000);
  };

  const filteredInsights = aiAutopilotInsights.filter(
    (ins) => severityFilter === 'all' || ins.severity === severityFilter
  );

  const actionRequiredCount = aiAutopilotInsights.filter(
    (i) => i.severity === 'action_required' && !i.isRead
  ).length;
  const warningCount = aiAutopilotInsights.filter(
    (i) => i.severity === 'warning' && !i.isRead
  ).length;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 px-4 sm:px-6 py-5 pb-28">
      <div className="max-w-7xl mx-auto flex flex-col gap-4 space-y-4">
        {/* Hero Header Card (Non-Sticky to prevent card overlaps) */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                <span>Autonomous Intelligence</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-blue-600 font-bold">AI Sentinel Watchtower</span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  SENTINEL ONLINE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                AI Autopilot Sentinel & Anti-Fraud Watchtower
              </h1>
              <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
                Autonomous monitoring of Pharmacy/Supermarket 30–60 day expiry guardrails, POS void rates, QSR recipe BOM depletion mismatches, shift float shortages, and loyalty campaign ROI.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleTriggerDiagnosticScan}
                disabled={isScanning}
                className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 text-emerald-400 shrink-0 ${isScanning ? 'animate-spin' : ''}`} />
                <span>{isScanning ? 'Scanning Telemetry...' : 'Run Live Diagnostic Scan'}</span>
              </button>
            </div>
          </div>
        </div>

        {actionBanner && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-900 font-semibold">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="break-words">{actionBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-emerald-700 font-bold cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* Dedicated Featured Guardrail Cards (Expiry Guardrail + Serial/Variance Alert) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* 1. Expiry Guardrail Alert Card */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex flex-col justify-between gap-4 shadow-2xs">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-blue-100 text-blue-900">
                        EXPIRY GUARDRAIL ALERT (30–60 DAYS)
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">FEFO WATCH</span>
                    </div>
                    <h2 className="text-sm font-extrabold text-slate-900 mt-1">
                      Near-Expiry Pharmacy & Supermarket Batches Flagged
                    </h2>
                  </div>
                </div>
                <span className="font-mono text-xs font-black text-blue-800 bg-blue-50 px-2.5 py-1 rounded border border-blue-200 shrink-0">
                  3 Batches • {formatAmount(1430000)}
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Batches <code className="font-mono bg-slate-100 px-1 rounded">#GSK-9021</code> (Augmentin 625mg),{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">#LON-4410</code> (Lonart DS), and{' '}
                <code className="font-mono bg-slate-100 px-1 rounded">#DN-2026-09</code> (Dano Full Cream 800g) expire within 32–42 days. Strictly expired batches are automatically locked out at POS checkout.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => handleQuickRemediate('aaaa2222-2222-4222-8222-222222222205', 'expiry_guardrail')}
                className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer inline-flex items-center justify-center gap-2 shadow-2xs"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>Launch 15% WhatsApp Clearance</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                className="py-2 px-3 text-center text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
              >
                Inspect Batches →
              </button>
            </div>
          </div>

          {/* 2. Serial / Recipe / Shift Variance Alert Card */}
          <div className="bg-white rounded-xl border border-rose-300 p-5 flex flex-col justify-between gap-4 shadow-2xs">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-rose-100 text-rose-900">
                        SERIAL / VARIANCE ALERT
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">ANTI-FRAUD</span>
                    </div>
                    <h2 className="text-sm font-extrabold text-slate-900 mt-1">
                      Void Rate, Recipe BOM Depletion & Shift Float Audit
                    </h2>
                  </div>
                </div>
                <span className="font-mono text-xs font-black text-rose-700 bg-rose-50 px-2.5 py-1 rounded border border-rose-200 shrink-0">
                  -{formatAmount(7500)} Float
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Flagged unusual post-tender void rate (4 voids in 35 mins on Counter #02), a 1.8kg recipe BOM depletion mismatch, and a <strong className="font-mono text-rose-700">-{formatAmount(7500)}</strong> cashier shift float shortage on Terminal #3.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => handleQuickRemediate('aaaa2222-2222-4222-8222-222222222206', 'serial_variance')}
                className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white transition cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <span>Audit Shift Float & Void Log</span>
                <ArrowRight className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/app/pos', 'cashier')}
                className="py-2 px-3 text-center text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
              >
                Verify POS Serial Guard →
              </button>
            </div>
          </div>
        </div>

        {/* Top Watchtower Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                Action Required Alerts
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {actionRequiredCount}
              </div>
              <span className="text-[11px] text-slate-500 block">
                Expiry guardrails, serial & shift variances
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
                Warning Advisories
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {warningCount}
              </div>
              <span className="text-[11px] text-slate-500 block">
                VIP customer repeat-purchase drop-offs
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
                Total Insights Logged
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {aiAutopilotInsights.length}
              </div>
              <span className="text-[11px] text-slate-500 block">
                Real-time branch anomaly telemetry
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Signals' },
                { id: 'action_required', label: 'Action Required' },
                { id: 'warning', label: 'Warnings' },
                { id: 'info', label: 'Info & ROI' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSeverityFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  severityFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/campaigns', 'campaigns_hub')}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5"
            >
              <Award className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Campaign Budgets</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/shifts', 'shifts_hub')}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Shift Audits</span>
            </button>
          </div>
        </div>

        {/* Insights Stream */}
        <div className="flex flex-col gap-4 space-y-4">
          {filteredInsights.map((insight) => {
            const isAction = insight.severity === 'action_required';
            const isWarn = insight.severity === 'warning';

            return (
              <div
                key={insight.id}
                className={`p-5 rounded-xl border transition-all ${
                  insight.isRead
                    ? 'bg-white/80 border-[#E2E8F0] opacity-75'
                    : isAction
                      ? 'bg-white border-rose-300 shadow-2xs'
                      : isWarn
                        ? 'bg-white border-amber-300 shadow-2xs'
                        : 'bg-white border-[#E2E8F0]'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                        isAction
                          ? 'bg-rose-50 border-rose-200 text-rose-600'
                          : isWarn
                            ? 'bg-amber-50 border-amber-200 text-amber-600'
                            : 'bg-blue-50 border-blue-200 text-blue-600'
                      }`}
                    >
                      {isAction ? (
                        <ShieldAlert className="w-4 h-4" />
                      ) : isWarn ? (
                        <AlertTriangle className="w-4 h-4" />
                      ) : (
                        <Info className="w-4 h-4" />
                      )}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                            isAction
                              ? 'bg-rose-100 text-rose-800'
                              : isWarn
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {insight.severity.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-slate-600 uppercase">
                          TYPE: {insight.insightType}
                        </span>
                        {!insight.isRead && (
                          <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            NEW SIGNAL
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-slate-900 leading-relaxed break-words">
                        {insight.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {insight.insightType === 'expiry_guardrail' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>Launch 15% WhatsApp Clearance</span>
                      </button>
                    )}

                    {insight.insightType === 'serial_variance' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <span>Audit Variance & Shift Float</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}

                    {insight.insightType === 'campaign_budget' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <Zap className="w-4 h-4 shrink-0" />
                        <span>Top Up +{formatAmount(100000)}</span>
                      </button>
                    )}

                    {insight.insightType === 'shift_discrepancy' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <span>Audit Shift Drawer</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}

                    {insight.insightType === 'churn_dropoff' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <span>Open Loyalty Hub</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}

                    {!insight.isRead && (
                      <button
                        type="button"
                        onClick={() => markAIInsightRead(insight.id)}
                        className="w-full sm:w-auto py-3 px-4 text-center text-sm font-medium rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
