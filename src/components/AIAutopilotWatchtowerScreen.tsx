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
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';

export const AIAutopilotWatchtowerScreen: React.FC = () => {
  const {
    aiAutopilotInsights,
    markAIInsightRead,
    runLiveAIAutopilotScan,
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
      setActionBanner(`AI Autopilot Watchtower evaluated ${count} live telemetry signals across campaigns, customer repeat cycles, and shift drawers.`);
      setTimeout(() => setActionBanner(null), 5000);
    } finally {
      setIsScanning(false);
    }
  };

  const handleQuickRemediate = async (insightId: string, insightType: string) => {
    await markAIInsightRead(insightId);
    if (insightType === 'campaign_budget') {
      const criticalCamp = loyaltyCampaigns[1] || loyaltyCampaigns[0];
      if (criticalCamp) {
        await topUpLoyaltyCampaignBudget(criticalCamp.id, 100000);
        setActionBanner(`Auto-remediated: Topped up "${criticalCamp.campaignName}" by ${formatAmount(100000)} and marked insight resolved.`);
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
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20">
      {/* Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 sticky top-14 z-30">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Autonomous Intelligence</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">AI Autopilot Watchtower</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                SENTINEL ONLINE
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              AI Autopilot Watchtower & Telemetry Command Center
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Continuous autonomous monitoring of reward campaign budget burn, customer repeat-purchase drop-offs, and shift drawer discrepancies across all branches.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleTriggerDiagnosticScan}
              disabled={isScanning}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 text-emerald-400 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Scanning Telemetry...' : 'Run Live Diagnostic Scan'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {actionBanner && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="text-emerald-700 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Top Watchtower Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 block">
                Action Required Alerts
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {actionRequiredCount}
              </div>
              <span className="text-[11px] text-slate-500">
                Budget exhaustion & shift variances
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
              <ShieldAlert className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 block">
                Warning Advisories
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {warningCount}
              </div>
              <span className="text-[11px] text-slate-500">
                VIP customer repeat-purchase drop-offs
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 block">
                Total Insights Logged
              </span>
              <div className="text-2xl font-mono font-black text-slate-900 mt-1 tabular-nums">
                {aiAutopilotInsights.length}
              </div>
              <span className="text-[11px] text-slate-500">
                Table: <code className="font-mono">ai_autopilot_insights</code>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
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

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/campaigns', 'campaigns_hub')}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5"
            >
              <Award className="w-3.5 h-3.5 text-blue-600" />
              <span>Campaign Budgets</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/shifts', 'shifts_hub')}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:bg-slate-50 font-bold text-slate-700 cursor-pointer flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Shift Audits</span>
            </button>
          </div>
        </div>

        {/* Insights Stream */}
        <div className="space-y-3">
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
                      ? 'bg-white border-rose-300 shadow-xs'
                      : isWarn
                        ? 'bg-white border-amber-300 shadow-xs'
                        : 'bg-white border-[#E2E8F0]'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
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

                    <div className="space-y-1.5">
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

                      <p className="text-sm font-semibold text-slate-900 leading-relaxed">
                        {insight.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {insight.insightType === 'campaign_budget' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Top Up +₦100,000</span>
                      </button>
                    )}

                    {insight.insightType === 'shift_discrepancy' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <span>Audit Shift Drawer</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {insight.insightType === 'churn_dropoff' && (
                      <button
                        type="button"
                        onClick={() => handleQuickRemediate(insight.id, insight.insightType)}
                        className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <span>Open Loyalty Hub</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {!insight.isRead && (
                      <button
                        type="button"
                        onClick={() => markAIInsightRead(insight.id)}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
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
