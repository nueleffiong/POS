import React, { useState, useMemo } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  calculateDrawerExpectedCash,
  calculateDenominationTotal,
  evaluateAuditDiscrepancy,
  computeAuditSummaryMetrics,
  CashDenominations,
  AuditDiscrepancyReason,
} from '../utils/shiftAuditLogic';
import { ShiftReport } from '../types/paysync';
import {
  Scale,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Printer,
  Calculator,
  Building2,
  ShieldAlert,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  DollarSign,
  Info,
  Sparkles,
  Clock,
  User,
  X,
  RefreshCw,
} from 'lucide-react';

export const ShiftAuditComponent: React.FC = () => {
  const {
    shiftReports,
    activeShiftSession,
    shiftSessions,
    expenses,
    reconcileShiftAudit,
    currentUser,
    currentTenant,
    branches,
    formatAmount,
    activeCurrencyCode,
    activeCurrencyMeta,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  // Filters
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'balanced' | 'flagged' | 'high_priority'>('All');

  // Active Audit Modal State
  const [isAuditModalOpen, setIsAuditModalOpen] = useState(false);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  const [countMode, setCountMode] = useState<'denominations' | 'direct'>('denominations');

  // Denominations form
  const [denominations, setDenominations] = useState<CashDenominations>({
    n1000: 0,
    n500: 0,
    n200: 0,
    n100: 0,
    n50: 0,
  });

  // Direct manual cash input
  const [directCashInput, setDirectCashInput] = useState<number>(0);

  // Cash Expenses paid from drawer during this shift
  const [customCashExpense, setCustomCashExpense] = useState<number>(0);

  // Sign-off
  const [auditReason, setAuditReason] = useState<AuditDiscrepancyReason>('Verified Balanced');
  const [managerNotes, setManagerNotes] = useState<string>('');
  const [createLedgerAdj, setCreateLedgerAdj] = useState<boolean>(true);

  // Thermal Slip Modal
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [activeSlipReport, setActiveSlipReport] = useState<ShiftReport | null>(null);

  // Combine historical shiftReports with active shift session if present
  const allAuditableShifts = useMemo(() => {
    const list: ShiftReport[] = [...shiftReports];

    if (activeShiftSession) {
      // Check if already in list
      const exists = list.some((s) => s.id === activeShiftSession.id);
      if (!exists) {
        list.unshift({
          id: activeShiftSession.id,
          cashierName: activeShiftSession.cashierName,
          cashierId: activeShiftSession.cashierId,
          branchId: activeShiftSession.branchId,
          branchName: activeShiftSession.branchName,
          counterName: activeShiftSession.counterName,
          startTime: activeShiftSession.clockInTime,
          endTime: Date.now(),
          ticketsCount: 14,
          grossSales:
            activeShiftSession.totalCashSales +
            (activeShiftSession.totalPosSales ?? 0) +
            (activeShiftSession.totalTransferSales ?? 0),
          expectedCash: activeShiftSession.expectedCash ?? (activeShiftSession.startingFloat + activeShiftSession.totalCashSales),
          declaredCash: activeShiftSession.actualCashCounted ?? activeShiftSession.expectedCash ?? (activeShiftSession.startingFloat + activeShiftSession.totalCashSales),
          cashVariance: activeShiftSession.cashDiscrepancy ?? 0,
          posSales: activeShiftSession.totalPosSales ?? 0,
          transferSales: activeShiftSession.totalTransferSales ?? 0,
          status: (activeShiftSession.status as any) || 'active',
          riskLevel: 'Low Risk',
          notes: 'Active cashier drawer session currently open',
        });
      }
    }

    return list;
  }, [shiftReports, activeShiftSession]);

  // Aggregate Metrics
  const summaryMetrics = useMemo(() => {
    return computeAuditSummaryMetrics(allAuditableShifts);
  }, [allAuditableShifts]);

  // Filtered shifts for table
  const filteredShifts = useMemo(() => {
    return allAuditableShifts.filter((shift) => {
      const matchBranch = branchFilter === 'All' || shift.branchName.includes(branchFilter) || shift.branchId === branchFilter;
      const absVariance = Math.abs(shift.cashVariance || 0);

      let matchStatus = true;
      if (statusFilter === 'balanced') {
        matchStatus = (shift.cashVariance || 0) === 0;
      } else if (statusFilter === 'flagged') {
        matchStatus = shift.status === 'flagged' || absVariance > 0;
      } else if (statusFilter === 'high_priority') {
        matchStatus = absVariance >= 2000;
      }

      return matchBranch && matchStatus;
    });
  }, [allAuditableShifts, branchFilter, statusFilter]);

  // Target shift currently being audited in modal
  const targetShift = useMemo(() => {
    return allAuditableShifts.find((s) => s.id === selectedShiftId) || allAuditableShifts[0];
  }, [allAuditableShifts, selectedShiftId]);

  // Calculate actual cash collected from current modal input
  const actualCashCollected = useMemo(() => {
    if (countMode === 'direct') {
      return directCashInput;
    }
    return calculateDenominationTotal(denominations);
  }, [countMode, directCashInput, denominations]);

  // System expected total calculation:
  // If target shift has starting float details, use them; otherwise baseline from expectedCash
  const startingFloatValue = targetShift?.auditDetails?.startingFloat ?? (targetShift?.id === activeShiftSession?.id ? (activeShiftSession?.startingFloat ?? 10000) : 10000);
  const cashSalesValue = targetShift ? Math.max(0, targetShift.expectedCash - startingFloatValue) : 0;
  const systemExpectedCash = calculateDrawerExpectedCash({
    startingFloat: startingFloatValue,
    cashSales: cashSalesValue,
    cashExpenses: customCashExpense,
  });

  // Discrepancy evaluation
  const discrepancyEval = useMemo(() => {
    return evaluateAuditDiscrepancy(systemExpectedCash, actualCashCollected, 2000);
  }, [systemExpectedCash, actualCashCollected]);

  // Open audit modal for a specific shift
  const handleOpenAuditModal = (shift: ShiftReport) => {
    setSelectedShiftId(shift.id);

    // If shift was previously audited, preload denominations or values
    if (shift.auditDetails?.denominations) {
      setDenominations({
        n1000: shift.auditDetails.denominations.n1000 || 0,
        n500: shift.auditDetails.denominations.n500 || 0,
        n200: shift.auditDetails.denominations.n200 || 0,
        n100: shift.auditDetails.denominations.n100 || 0,
        n50: shift.auditDetails.denominations.n50 || 0,
      });
      setCountMode('denominations');
    } else {
      // Default to declared cash or exact expected
      setDirectCashInput(shift.declaredCash || shift.expectedCash);
      // Also calculate rough denominations
      const target = shift.declaredCash || shift.expectedCash;
      setDenominations({
        n1000: Math.floor(target / 1000),
        n500: Math.floor((target % 1000) / 500),
        n200: 0,
        n100: 0,
        n50: 0,
      });
      setCountMode('denominations');
    }

    setCustomCashExpense(shift.auditDetails?.cashExpensesDeducted || 0);
    setAuditReason((shift.auditDetails?.reason as any) || (Math.abs(shift.cashVariance) >= 2000 ? 'Cashier Change Error' : 'Verified Balanced'));
    setManagerNotes(shift.notes || '');
    setCreateLedgerAdj(Math.abs(shift.cashVariance) > 0);
    setIsAuditModalOpen(true);
  };

  // Submit and finalize reconciliation
  const handleSaveAudit = () => {
    if (!targetShift) return;

    reconcileShiftAudit({
      shiftId: targetShift.id,
      declaredCash: actualCashCollected,
      cashVariance: discrepancyEval.variance,
      status: discrepancyEval.status === 'balanced' ? 'closed' : discrepancyEval.status,
      notes: managerNotes,
      reason: auditReason,
      managerName: currentUser?.name || 'Store Manager',
      createLedgerAdjustment: createLedgerAdj,
      denominations: countMode === 'denominations' ? { ...denominations } : undefined,
      cashExpensesDeducted: customCashExpense,
      startingFloat: startingFloatValue,
    });

    setIsAuditModalOpen(false);
  };

  // Open printable thermal slip
  const handleViewThermalSlip = (shift: ShiftReport) => {
    setActiveSlipReport(shift);
    setSlipModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Overview Header & Callout */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-blue-50 text-blue-700 rounded-lg">
                <Scale className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold text-slate-900">
                Cash Drawer Reconciliation & Shift Audit
              </h2>
            </div>
            <p className="text-xs text-slate-500 max-w-2xl">
              Compare physical cash collected against system-calculated drawer totals{' '}
              <code className="text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded font-mono text-[11px]">
                (Starting Float + Cash Sales - Cash Payouts)
              </code>
              . Flag discrepancies ≥ {formatAmount(2000)} for mandatory supervisor investigation and post automated double-entry ledger adjustments.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeShiftSession && (
              <button
                type="button"
                onClick={() => {
                  const activeInList = allAuditableShifts.find((s) => s.id === activeShiftSession.id);
                  if (activeInList) handleOpenAuditModal(activeInList);
                }}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Audit Active Drawer Till</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Summary KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {/* Expected Cash */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            System-Expected Cash
          </div>
          <div className="text-lg font-black text-slate-900 font-mono mt-1">
            {formatAmount(summaryMetrics.totalExpectedCash)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Calculated drawer baseline</div>
        </div>

        {/* Collected Cash */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Physical Cash Counted
          </div>
          <div className="text-lg font-black text-blue-700 font-mono mt-1">
            {formatAmount(summaryMetrics.totalCollectedCash)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Verified drawer cash count</div>
        </div>

        {/* Net Cash Variance */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Net Cash Variance
          </div>
          <div
            className={`text-lg font-black font-mono mt-1 ${
              summaryMetrics.netVariance === 0
                ? 'text-emerald-600'
                : summaryMetrics.netVariance < 0
                ? 'text-rose-600'
                : 'text-blue-600'
            }`}
          >
            {summaryMetrics.netVariance === 0
              ? `${formatAmount(0)} (Balanced)`
              : summaryMetrics.netVariance < 0
              ? `-${formatAmount(Math.abs(summaryMetrics.netVariance))}`
              : `+${formatAmount(summaryMetrics.netVariance)}`}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Shortages: -{formatAmount(summaryMetrics.totalShortages)}
          </div>
        </div>

        {/* Compliance Rate */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Balanced Till Rate
          </div>
          <div className="text-lg font-black text-emerald-600 font-mono mt-1">
            {summaryMetrics.reconciliationAccuracyRate}%
          </div>
          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
            {summaryMetrics.balancedCount} of {summaryMetrics.totalAuditedShifts} shifts balanced
          </div>
        </div>

        {/* High-Risk Flagged Shifts */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Discrepancy Flags (≥{formatAmount(2000)})
          </div>
          <div
            className={`text-lg font-black font-mono mt-1 ${
              summaryMetrics.flaggedCount > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {summaryMetrics.flaggedCount} Shifts
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Requiring supervisor sign-off</div>
        </div>
      </div>

      {/* Main Shift Audits Table with Filters */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {/* Table Filter Bar */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700">Filter By Branch:</span>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="All">All Operating Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>

            <span className="text-xs font-bold text-slate-700 ml-2">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-medium text-slate-700 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
            >
              <option value="All">All Shift Audits</option>
              <option value="balanced">Balanced Only ({formatAmount(0)})</option>
              <option value="flagged">Discrepancies / Flagged</option>
              <option value="high_priority">High Priority (≥ {formatAmount(2000)})</option>
            </select>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Showing <span className="font-bold text-slate-800">{filteredShifts.length}</span> recorded shifts
          </div>
        </div>

        {/* Shift Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-600 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Shift & Cashier</th>
                <th className="py-3 px-4">Branch & Counter</th>
                <th className="py-3 px-4 text-right">System Expected</th>
                <th className="py-3 px-4 text-right">Counted Cash</th>
                <th className="py-3 px-4 text-right">Variance</th>
                <th className="py-3 px-4 text-center">Audit Status</th>
                <th className="py-3 px-4">Audited By / Notes</th>
                <th className="py-3 px-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No shifts found matching the selected filters.
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => {
                  const isCurrentActive = shift.id === activeShiftSession?.id;
                  const variance = shift.cashVariance || 0;
                  const isBalanced = variance === 0;
                  const isSevere = Math.abs(variance) >= 2000;

                  return (
                    <tr
                      key={shift.id}
                      className={`hover:bg-slate-50/80 transition ${
                        isCurrentActive ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center font-bold text-slate-700 text-xs">
                            {shift.cashierName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{shift.cashierName}</span>
                              {isCurrentActive && (
                                <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 text-[9px] font-bold rounded-sm uppercase tracking-wide">
                                  Live Till
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              ID: {shift.id.slice(0, 14)} • {new Date(shift.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">{shift.branchName}</div>
                        <div className="text-[10px] text-slate-500">{shift.counterName}</div>
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                        {formatAmount(shift.expectedCash)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold text-blue-700">
                        {formatAmount(shift.declaredCash || shift.expectedCash)}
                      </td>

                      <td className="py-3 px-4 text-right font-mono font-bold">
                        {isBalanced ? (
                          <span className="text-emerald-600">{formatAmount(0)} (Balanced)</span>
                        ) : variance < 0 ? (
                          <span className="text-rose-600">-{formatAmount(Math.abs(variance))}</span>
                        ) : (
                          <span className="text-blue-600">+{formatAmount(variance)}</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center">
                        {isBalanced ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Balanced
                          </span>
                        ) : isSevere ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-full text-[10px] font-bold animate-pulse">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Mandatory Flag
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[10px] font-bold">
                            <Info className="w-3 h-3 text-blue-600" />
                            Minor Variance
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-xs text-slate-700 font-medium truncate max-w-xs">
                          {shift.auditDetails?.reason || shift.notes || (isBalanced ? 'Drawer verified balanced' : 'Under manager review')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {shift.auditDetails?.auditedBy
                            ? `Audited by ${shift.auditDetails.auditedBy}`
                            : 'Pending audit sign-off'}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenAuditModal(shift)}
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded text-xs font-bold transition cursor-pointer"
                            title="Audit / Reconcile Drawer"
                          >
                            Reconcile
                          </button>
                          <button
                            type="button"
                            onClick={() => handleViewThermalSlip(shift)}
                            className="p-1 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-100 transition cursor-pointer"
                            title="Print Thermal Audit Slip"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: INTERACTIVE DRAWER AUDIT & RECONCILIATION MODAL */}
      {/* ========================================================= */}
      {isAuditModalOpen && targetShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl overflow-hidden my-6">
            {/* Modal Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
                  <Calculator className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-bold text-base text-white">
                    Shift Cash Audit & Drawer Reconciler
                  </h3>
                  <p className="text-xs text-slate-300">
                    Cashier: <span className="text-white font-semibold">{targetShift.cashierName}</span> •{' '}
                    Branch: <span className="text-white font-semibold">{targetShift.branchName}</span> ({targetShift.counterName})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Step 1: System-Calculated Drawer Baseline */}
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-blue-600" />
                    <span>System-Calculated Drawer Baseline</span>
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    Formula: Starting Float + Cash Sales - Cash Payouts
                  </span>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="text-[10px] text-slate-500 font-medium">Starting Drawer Float</div>
                    <div className="font-mono font-bold text-slate-800 mt-0.5">
                      {formatAmount(startingFloatValue)}
                    </div>
                  </div>

                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="text-[10px] text-slate-500 font-medium">(+) Total Cash Sales</div>
                    <div className="font-mono font-bold text-emerald-600 mt-0.5">
                      +{formatAmount(cashSalesValue)}
                    </div>
                  </div>

                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="text-[10px] text-slate-500 font-medium">(-) Cash Payouts / Petty Cash</div>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-rose-600 font-mono font-bold">-{currencySymbol}</span>
                      <input
                        type="number"
                        min="0"
                        value={customCashExpense}
                        onChange={(e) => setCustomCashExpense(Number(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 text-xs font-mono font-bold text-rose-600 focus:outline-hidden focus:ring-1 focus:ring-rose-500"
                      />
                    </div>
                  </div>

                  <div className="bg-blue-50/80 p-2.5 rounded-lg border border-blue-200">
                    <div className="text-[10px] text-blue-800 font-bold uppercase tracking-wider">
                      (=) Expected Drawer Total
                    </div>
                    <div className="font-mono font-black text-blue-900 text-sm mt-0.5">
                      {formatAmount(systemExpectedCash)}
                    </div>
                  </div>
                </div>

                {/* Auxiliary Electronic Rails for Reference */}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500 border-t border-slate-200">
                  <span>
                    Card POS Payments: <strong className="font-mono text-slate-700">{formatAmount(targetShift.posSales)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Bank Transfers: <strong className="font-mono text-slate-700">{formatAmount(targetShift.transferSales)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Total Shift Turnover: <strong className="font-mono text-slate-700">{formatAmount(targetShift.grossSales)}</strong>
                  </span>
                </div>
              </div>

              {/* Step 2: Physical Cash Verification (Denomination Counter) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-emerald-600" />
                    <span>Physical Cash Drawer Count</span>
                  </h4>

                  <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setCountMode('denominations')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                        countMode === 'denominations'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Denomination Counter (Notes)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCountMode('direct')}
                      className={`px-2.5 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                        countMode === 'direct'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Lump Sum Quick Input
                    </button>
                  </div>
                </div>

                {countMode === 'denominations' ? (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {/* 1,000 note */}
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <label className="text-[11px] font-bold text-slate-700 block">{currencySymbol}1,000 Note</label>
                        <input
                          type="number"
                          min="0"
                          value={denominations.n1000 || ''}
                          onChange={(e) =>
                            setDenominations({ ...denominations, n1000: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          placeholder="Count"
                          className="w-full mt-1 px-2 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-center"
                        />
                        <div className="text-[10px] text-slate-400 font-mono mt-1 text-right">
                          ={formatAmount((denominations.n1000 || 0) * 1000)}
                        </div>
                      </div>

                      {/* 500 note */}
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <label className="text-[11px] font-bold text-slate-700 block">{currencySymbol}500 Note</label>
                        <input
                          type="number"
                          min="0"
                          value={denominations.n500 || ''}
                          onChange={(e) =>
                            setDenominations({ ...denominations, n500: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          placeholder="Count"
                          className="w-full mt-1 px-2 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-center"
                        />
                        <div className="text-[10px] text-slate-400 font-mono mt-1 text-right">
                          ={formatAmount((denominations.n500 || 0) * 500)}
                        </div>
                      </div>

                      {/* 200 note */}
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <label className="text-[11px] font-bold text-slate-700 block">{currencySymbol}200 Note</label>
                        <input
                          type="number"
                          min="0"
                          value={denominations.n200 || ''}
                          onChange={(e) =>
                            setDenominations({ ...denominations, n200: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          placeholder="Count"
                          className="w-full mt-1 px-2 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-center"
                        />
                        <div className="text-[10px] text-slate-400 font-mono mt-1 text-right">
                          ={formatAmount((denominations.n200 || 0) * 200)}
                        </div>
                      </div>

                      {/* 100 note */}
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <label className="text-[11px] font-bold text-slate-700 block">{currencySymbol}100 Note</label>
                        <input
                          type="number"
                          min="0"
                          value={denominations.n100 || ''}
                          onChange={(e) =>
                            setDenominations({ ...denominations, n100: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          placeholder="Count"
                          className="w-full mt-1 px-2 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-center"
                        />
                        <div className="text-[10px] text-slate-400 font-mono mt-1 text-right">
                          ={formatAmount((denominations.n100 || 0) * 100)}
                        </div>
                      </div>

                      {/* 50 note */}
                      <div className="bg-white p-3 rounded-lg border border-slate-200">
                        <label className="text-[11px] font-bold text-slate-700 block">{currencySymbol}50 Note</label>
                        <input
                          type="number"
                          min="0"
                          value={denominations.n50 || ''}
                          onChange={(e) =>
                            setDenominations({ ...denominations, n50: Math.max(0, parseInt(e.target.value) || 0) })
                          }
                          placeholder="Count"
                          className="w-full mt-1 px-2 py-1.5 border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-center"
                        />
                        <div className="text-[10px] text-slate-400 font-mono mt-1 text-right">
                          ={formatAmount((denominations.n50 || 0) * 50)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-xs">
                      <span className="text-slate-500">Total Calculated Physical Cash:</span>
                      <span className="font-mono font-black text-slate-900 text-sm">
                        {formatAmount(actualCashCollected)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Direct Lump Sum Count ({currencySymbol} {activeCurrencyMeta.name})
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={directCashInput}
                      onChange={(e) => setDirectCashInput(Math.max(0, Number(e.target.value) || 0))}
                      placeholder="Enter verified physical cash count"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono font-bold text-slate-900 bg-white"
                    />
                  </div>
                )}
              </div>

              {/* Step 3: Real-Time Variance Callout & Audit Flag */}
              <div
                className={`p-4 rounded-xl border ${
                  discrepancyEval.discrepancyType === 'balanced'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : discrepancyEval.isFlaggedAuditRequired
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-blue-50 border-blue-200 text-blue-900'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      {discrepancyEval.discrepancyType === 'balanced' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : discrepancyEval.isFlaggedAuditRequired ? (
                        <AlertTriangle className="w-5 h-5 text-rose-600" />
                      ) : (
                        <Info className="w-5 h-5 text-blue-600" />
                      )}
                      <span className="font-bold text-sm">
                        Reconciliation Result:{' '}
                        {discrepancyEval.discrepancyType === 'balanced'
                          ? 'Drawer Perfectly Balanced'
                          : discrepancyEval.discrepancyType === 'shortage'
                          ? `Shortage of ${formatAmount(Math.abs(discrepancyEval.variance))}`
                          : `Excess of ${formatAmount(discrepancyEval.variance)}`}
                      </span>
                    </div>

                    <p className="text-xs mt-1 opacity-90">
                      System Expected: <strong className="font-mono">{formatAmount(systemExpectedCash)}</strong> vs{' '}
                      Physical Counted: <strong className="font-mono">{formatAmount(actualCashCollected)}</strong>
                    </p>

                    {discrepancyEval.isFlaggedAuditRequired && (
                      <p className="text-xs font-bold text-rose-700 mt-2 flex items-center gap-1">
                        <ShieldAlert className="w-4 h-4 text-rose-600" />
                        <span>MANDATORY SUPERVISOR AUDIT FLAG: Variance exceeds {formatAmount(2000)} threshold.</span>
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                        discrepancyEval.riskLevel === 'Low Risk'
                          ? 'bg-emerald-100 text-emerald-800'
                          : discrepancyEval.riskLevel === 'Medium Risk'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-rose-100 text-rose-800 animate-pulse'
                      }`}
                    >
                      {discrepancyEval.riskLevel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 4: Manager Sign-off & Double-Entry Ledger Posting */}
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Manager Sign-Off & Accounting Disposition
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Discrepancy Resolution Reason
                    </label>
                    <select
                      value={auditReason}
                      onChange={(e) => setAuditReason(e.target.value as any)}
                      className="w-full text-xs bg-white border border-slate-300 rounded-lg p-2.5 font-medium text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                    >
                      <option value="Verified Balanced">Verified Balanced (Clean Count)</option>
                      <option value="Cashier Change Error">Cashier Change Error (Rush Hour Shortage)</option>
                      <option value="Unrecorded Cash Expense">Unrecorded Cash Expense (Approved Diesel / Fuel)</option>
                      <option value="Counterfeit Bill Confiscated">Counterfeit Bill Confiscated / Voided</option>
                      <option value="Customer Overpayment">Customer Overpayment / Tip Left in Till</option>
                      <option value="Cash Drop Timing Mismatch">Cash Drop / Safe Transfer Timing Mismatch</option>
                      <option value="Pending Investigation">Pending Investigation (High Priority Escalation)</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1">
                      Auditing Manager
                    </label>
                    <input
                      type="text"
                      disabled
                      value={`${currentUser?.name || 'Store Manager'} (${currentUser?.role?.toUpperCase() || 'MANAGER'})`}
                      className="w-full text-xs bg-slate-100 border border-slate-300 rounded-lg p-2.5 font-semibold text-slate-600 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Manager Audit Notes & Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={managerNotes}
                    onChange={(e) => setManagerNotes(e.target.value)}
                    placeholder="Enter investigative details, witness verification, or reason for variance..."
                    className="w-full text-xs border border-slate-300 rounded-lg p-2.5 font-normal text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Ledger Adjustment Checkbox */}
                {discrepancyEval.variance !== 0 && (
                  <div className="p-3 bg-blue-50 rounded-xl border border-blue-200 flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="ledgerAdj"
                      checked={createLedgerAdj}
                      onChange={(e) => setCreateLedgerAdj(e.target.checked)}
                      className="mt-1 h-4 w-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                    <label htmlFor="ledgerAdj" className="text-xs text-slate-700 cursor-pointer">
                      <strong className="text-blue-900 block">
                        Post Automatic General Ledger Adjustment to 'Cash Drawer Float & Till'
                      </strong>
                      Creates a double-entry{' '}
                      <span className="font-mono font-bold">
                        {discrepancyEval.variance < 0 ? 'Debit' : 'Credit'}
                      </span>{' '}
                      entry of{' '}
                      <span className="font-mono font-bold">
                        {formatAmount(Math.abs(discrepancyEval.variance))}
                      </span>{' '}
                      in the permanent bookkeeping ledger to balance the cashbook account.
                    </label>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsAuditModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleSaveAudit();
                  }}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Finalize & Record Shift Audit</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: THERMAL SHIFT AUDIT SLIP (80mm RECEIPT PREVIEW) */}
      {/* ========================================================= */}
      {slipModalOpen && activeSlipReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Printer className="w-4 h-4 text-slate-700" />
                <span>Thermal Audit Slip (80mm)</span>
              </h3>
              <button
                type="button"
                onClick={() => setSlipModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Thermal Printout Preview Card */}
            <div className="bg-[#F7F7F5] p-4 rounded-xl border border-[#E4E4E7] font-mono text-[11px] text-slate-800 space-y-2 shadow-inner">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <div className="font-black text-sm uppercase tracking-wider">{currentTenant.businessName}</div>
                <div className="text-[10px] text-slate-500">{activeSlipReport.branchName}</div>
                <div className="text-[10px] text-slate-500">TILL AUDIT & CASH CLEARANCE SLIP</div>
              </div>

              <div className="space-y-1 py-1 text-[10px]">
                <div className="flex justify-between">
                  <span>Shift ID:</span>
                  <span className="font-bold">{activeSlipReport.id.slice(0, 14)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cashier:</span>
                  <span className="font-bold">{activeSlipReport.cashierName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Counter:</span>
                  <span>{activeSlipReport.counterName}</span>
                </div>
                <div className="flex justify-between">
                  <span>Audit Date:</span>
                  <span>{new Date(activeSlipReport.auditDetails?.auditedAt || activeSlipReport.endTime).toLocaleString()}</span>
                </div>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Starting Float:</span>
                  <span>{formatAmount(activeSlipReport.auditDetails?.startingFloat ?? 10000)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cash Sales:</span>
                  <span>{formatAmount(Math.max(0, activeSlipReport.expectedCash - 10000))}</span>
                </div>
                {activeSlipReport.auditDetails?.cashExpensesDeducted ? (
                  <div className="flex justify-between text-rose-600">
                    <span>Cash Expenses:</span>
                    <span>-{formatAmount(activeSlipReport.auditDetails.cashExpensesDeducted)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                  <span>Expected In Drawer:</span>
                  <span>{formatAmount(activeSlipReport.expectedCash)}</span>
                </div>
                <div className="flex justify-between font-bold text-blue-700">
                  <span>Counted Cash:</span>
                  <span>{formatAmount(activeSlipReport.declaredCash)}</span>
                </div>
                <div
                  className={`flex justify-between font-black text-xs border-t border-dashed border-slate-300 pt-1 ${
                    activeSlipReport.cashVariance === 0
                      ? 'text-emerald-700'
                      : activeSlipReport.cashVariance < 0
                      ? 'text-rose-700'
                      : 'text-blue-700'
                  }`}
                >
                  <span>VARIANCE:</span>
                  <span>
                    {activeSlipReport.cashVariance === 0
                      ? `${formatAmount(0)} (BALANCED)`
                      : activeSlipReport.cashVariance < 0
                      ? `-${formatAmount(Math.abs(activeSlipReport.cashVariance))} (SHORTAGE)`
                      : `+${formatAmount(activeSlipReport.cashVariance)} (EXCESS)`}
                  </span>
                </div>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 text-[9px] text-slate-600 space-y-0.5">
                <div>Reason: {activeSlipReport.auditDetails?.reason || 'Verified'}</div>
                <div>Auditor: {activeSlipReport.auditDetails?.auditedBy || 'Manager'}</div>
                <div className="text-center pt-2 text-[8px] text-slate-400">
                  *** IMMUTABLE GENERAL LEDGER AUDIT RECORD ***
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSlipModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSlipModalOpen(false);
                }}
                className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Thermal Slip</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
