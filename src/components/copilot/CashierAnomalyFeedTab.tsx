import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { AnomalyPatternType, CashierAnomalyAlert, ShiftRiskLevel } from '../../types/paysync';
import { evaluateShiftRiskLevel } from '../../utils/aiCopilotLogic';
import { getCurrencySymbol } from '../../utils/formatMoney';
import {
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Eye,
  Lock,
  Activity,
  RotateCcw,
  Banknote,
  Zap,
  Clock,
  Filter,
} from 'lucide-react';

export const CashierAnomalyFeedTab: React.FC = () => {
  const {
    cashierAnomalies,
    updateAnomalyStatus,
    simulateCashierAnomaly,
    shiftReports,
    activeBranchId,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const [patternFilter, setPatternFilter] = useState<'all' | AnomalyPatternType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CashierAnomalyAlert['status']>('all');

  const branchFilteredAnomalies = cashierAnomalies.filter((a) =>
    activeBranchId === 'all' ? true : a.branchId === activeBranchId
  );

  const filteredAnomalies = branchFilteredAnomalies.filter((a) => {
    const matchesPattern = patternFilter === 'all' || a.type === patternFilter;
    const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
    return matchesPattern && matchesStatus;
  });

  const highVoidCount = branchFilteredAnomalies.filter((a) => a.type === 'high_void_frequency').length;
  const drawerPopCount = branchFilteredAnomalies.filter(
    (a) => a.type === 'unassociated_drawer_opening'
  ).length;
  const shortageDevCount = branchFilteredAnomalies.filter(
    (a) => a.type === 'shift_shortage_deviation'
  ).length;
  const totalExposure = branchFilteredAnomalies
    .filter((a) => a.status !== 'resolved')
    .reduce((s, a) => s + a.estimatedExposure, 0);

  const renderRiskBadge = (risk: ShiftRiskLevel) => {
    if (risk === 'High Priority Audit Required') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 uppercase tracking-wider">
          <ShieldAlert className="w-3 h-3 text-rose-600" />
          <span>High Priority Audit Required</span>
        </span>
      );
    }
    if (risk === 'Medium Risk') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 uppercase tracking-wider">
          <AlertTriangle className="w-3 h-3 text-amber-600" />
          <span>Medium Risk</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase tracking-wider">
        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
        <span>Low Risk</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Sentinel Banner */}
      <div className="bg-linear-to-r from-slate-900 via-slate-900 to-rose-950 rounded-2xl p-5 text-white shadow-md border border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/30 flex items-center justify-center text-rose-400 shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-400/30 uppercase tracking-wider">
                  Agent 3 • Silent Sentinel
                </span>
                <h2 className="text-base font-bold text-white">
                  Cashier Fraud & Operational Anomaly Detection Feed
                </h2>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Continuously audits POS keystrokes, RJ11 physical cash drawer kick-triggers, and 14-day rolling
                shift variance to stop pocket-skimming and post-cash void leakage.
              </p>
            </div>
          </div>

          {/* Live Anomaly Simulator Triggers */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => simulateCashierAnomaly('high_void_frequency')}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>Simulate Post-Cash Void</span>
            </button>
            <button
              type="button"
              onClick={() => simulateCashierAnomaly('unassociated_drawer_opening')}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              <span>+ Drawer Pop</span>
            </button>
            <button
              type="button"
              onClick={() => simulateCashierAnomaly('shift_shortage_deviation')}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              <span>+ Shortage Spike</span>
            </button>
          </div>
        </div>

        {/* 4 Sentinel KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>1. High Void Frequency</span>
              <RotateCcw className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {highVoidCount} <span className="text-xs font-normal text-slate-400">flags</span>
            </div>
            <div className="text-[10px] text-rose-300 mt-0.5">
              Post-cash cart & line-item cancellations
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>2. Unassociated Drawer Pops</span>
              <Lock className="w-4 h-4 text-amber-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {drawerPopCount} <span className="text-xs font-normal text-slate-400">events</span>
            </div>
            <div className="text-[10px] text-amber-300 mt-0.5">
              Physical drawer opened without POS sale
            </div>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>3. 14-Day Shortage Deviations</span>
              <Activity className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-white mt-1">
              {shortageDevCount} <span className="text-xs font-normal text-slate-400">shifts</span>
            </div>
            <div className="text-[10px] text-indigo-300 mt-0.5">
              Statistical variance &gt; 2.5σ branch norm
            </div>
          </div>

          <div className="bg-rose-950/60 border border-rose-500/40 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs text-rose-200">
              <span>Unresolved Exposure Risk</span>
              <Banknote className="w-4 h-4 text-rose-400" />
            </div>
            <div className="text-xl font-black font-mono tabular-nums text-rose-300 mt-1">
              {formatAmount(totalExposure)}
            </div>
            <div className="text-[10px] text-rose-200 mt-0.5">
              Protected by supervisor audit lock
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500 font-bold uppercase text-[10px] mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            Pattern Filter:
          </span>
          {[
            { id: 'all', label: 'All Patterns' },
            { id: 'high_void_frequency', label: 'High Void Frequency' },
            { id: 'unassociated_drawer_opening', label: 'Unassociated Drawer Openings' },
            { id: 'shift_shortage_deviation', label: 'Shift Shortage Deviations' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPatternFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                patternFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {(['all', 'open', 'investigating', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-md font-semibold capitalize transition cursor-pointer ${
                statusFilter === st
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Real-Time Anomaly Feed Cards */}
      <div className="space-y-3">
        {filteredAnomalies.map((anom) => (
          <div
            key={anom.id}
            className={`p-4 rounded-xl bg-white border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 transition ${
              anom.riskLevel === 'High Priority Audit Required' && anom.status !== 'resolved'
                ? 'border-rose-300 ring-1 ring-rose-100'
                : 'border-slate-200'
            }`}
          >
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {renderRiskBadge(anom.riskLevel)}
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {anom.type === 'high_void_frequency'
                    ? 'PATTERN #1: HIGH VOID FREQUENCY'
                    : anom.type === 'unassociated_drawer_opening'
                    ? 'PATTERN #2: UNASSOCIATED DRAWER POP'
                    : 'PATTERN #3: 14-DAY SHORTAGE DEVIATION'}
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                  <Clock className="w-3 h-3" />
                  {new Date(anom.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>

              <h3 className="text-sm font-bold text-slate-900">{anom.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{anom.description}</p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <div>
                  <span className="text-slate-400">Cashier: </span>
                  <strong className="text-slate-900">{anom.cashierName}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Counter: </span>
                  <strong className="text-slate-800 font-mono">{anom.counterName}</strong>
                </div>
                <div>
                  <span className="text-slate-400">Branch: </span>
                  <strong className="text-slate-800">{anom.branchName}</strong>
                </div>
                <div className="px-2 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-800">
                  {anom.metricLabel}: <strong>{anom.metricValue}</strong>
                </div>
              </div>
            </div>

            {/* Right: Exposure & Audit Status Actions */}
            <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-2 shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
              <div className="text-left md:text-right">
                <div className="text-[10px] uppercase font-bold text-slate-400">Est. Leakage Exposure</div>
                <div className="text-base font-black font-mono tabular-nums text-rose-600">
                  {formatAmount(anom.estimatedExposure)}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {anom.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => updateAnomalyStatus(anom.id, 'investigating')}
                    className="px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Flag for Audit</span>
                  </button>
                )}
                {anom.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => updateAnomalyStatus(anom.id, 'resolved')}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Resolved</span>
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                    ✓ Audit Resolved
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Shift Reconciliation Risk Assessment Table */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Shift Reconciliation Risk Matrix (14-Day Window)
            </h3>
            <p className="text-xs text-slate-500">
              Evaluates every closed and active shift against post-cash void counts, unlinked drawer pops, and
              branch shortage averages
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                <th className="py-3 px-4">Cashier & Counter</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4 text-center">Post-Cash Voids</th>
                <th className="py-3 px-4 text-center">Unlinked Drawer Pops</th>
                <th className="py-3 px-4 text-right">Cash Variance ({currencySymbol})</th>
                <th className="py-3 px-4 text-right">14-Day Avg Shortage</th>
                <th className="py-3 px-4 text-center">AI Risk Indicator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shiftReports.map((shf) => {
                const riskEval = evaluateShiftRiskLevel(shf);
                return (
                  <tr key={shf.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{shf.cashierName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{shf.counterName}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{shf.branchName.split(' (')[0]}</td>
                    <td className="py-3 px-4 text-center font-mono font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          (shf.voidsAfterCashCount ?? 0) >= 3
                            ? 'bg-rose-100 text-rose-800'
                            : (shf.voidsAfterCashCount ?? 0) > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {shf.voidsAfterCashCount ?? 0}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          (shf.unassociatedDrawerOpenings ?? 0) >= 2
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {shf.unassociatedDrawerOpenings ?? 0}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        shf.cashVariance < 0 ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    >
                      {shf.cashVariance === 0 ? formatAmount(0) : formatAmount(shf.cashVariance)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">
                      -{formatAmount(shf.fourteenDayAvgShortage ?? 350)}
                    </td>
                    <td className="py-3 px-4 text-center">{renderRiskBadge(riskEval.riskLevel)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
