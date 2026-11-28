import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  AGENT_TIER_METADATA,
  PAYOUT_STATUS_LABELS,
  REVENUE_TYPE_LABELS,
  computeAgentPortalMetrics,
} from '../utils/salesAgentLogic';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  ShieldCheck,
  Users,
  CheckCircle2,
  Landmark,
  ArrowLeft,
  Sparkles,
  Building2,
  Clock,
} from 'lucide-react';

export const AdminAgentOversightScreen: React.FC = () => {
  const {
    salesAgents,
    agentLeadLogs,
    agentCommissions,
    approveBatchAgentPayouts,
    navigateTo,
    setActiveAgentId,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [selectedCommissionIds, setSelectedCommissionIds] = useState<string[]>([]);
  const [batchSuccessCount, setBatchSuccessCount] = useState<number | null>(null);

  const globalMetrics = computeAgentPortalMetrics('all', agentLeadLogs, agentCommissions);

  const payableCommissions = agentCommissions.filter(
    (c) => c.payoutStatus === 'pending_7day_hold' || c.payoutStatus === 'approved_ready'
  );

  const toggleSelectCommission = (id: string) => {
    setSelectedCommissionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBatchApproveAndPay = async () => {
    setIsProcessingBatch(true);
    try {
      const targetIds =
        selectedCommissionIds.length > 0
          ? selectedCommissionIds
          : payableCommissions.map((c) => c.id);
      const count = await approveBatchAgentPayouts(targetIds);
      setBatchSuccessCount(count);
      setSelectedCommissionIds([]);
      setTimeout(() => setBatchSuccessCount(null), 4000);
    } finally {
      setIsProcessingBatch(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 bg-[#F8FAFC] text-slate-900">
      {/* Header */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-slate-900 text-white">
              Platform Super Admin • Partner Commission Settlement
            </span>
            <span className="text-[11px] font-mono font-bold uppercase px-2.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Friday Batch Settlement Engine
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Sales Agent Network & Weekly Commission Payouts
          </h1>
          <p className="text-xs text-slate-500">
            Review field agent tiers, aggregate store conversions this month, and clear verified partner commissions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigateTo('/app/agent/dashboard', 'agent_portal')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Open Field Agent Portal</span>
          </button>

          <button
            type="button"
            disabled={isProcessingBatch || payableCommissions.length === 0}
            onClick={handleBatchApproveAndPay}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white text-xs font-bold transition cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isProcessingBatch
                ? 'Clearing Batch Payouts...'
                : `Approve & Mark Payouts as Paid (${
                    selectedCommissionIds.length > 0
                      ? selectedCommissionIds.length
                      : payableCommissions.length
                  })`}
            </span>
          </button>
        </div>
      </div>

      {batchSuccessCount !== null && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Batch Payout Disbursed: {batchSuccessCount} agent commission record(s) marked as PAID OUT for bank transfer batch processing.
            </span>
          </div>
          <span className="font-mono text-[11px] uppercase">Bank Batch Cleared</span>
        </div>
      )}

      {/* Aggregate Field Performance Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="text-xs font-semibold text-slate-500">Registered Sales Agents</div>
          <div className="mt-2 text-2xl font-mono font-black text-slate-900 tabular-nums">
            {salesAgents.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Scout, Closer & Channel Partner tiers
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="text-xs font-semibold text-slate-500">Total Stores Converted (Month)</div>
          <div className="mt-2 text-2xl font-mono font-black text-blue-700 tabular-nums">
            {globalMetrics.convertedStoresCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Across {globalMetrics.totalLeadsLogged} logged field demos
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="text-xs font-semibold text-slate-500">Pending / Ready Payout Batch ({currencySymbol})</div>
          <div className="mt-2 text-2xl font-mono font-black text-[#2563EB] tabular-nums">
            {formatAmount(globalMetrics.pendingCommissionsNaira)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            {payableCommissions.length} unpaid commission entries
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="text-xs font-semibold text-slate-500">Total Commissions Paid Out ({currencySymbol})</div>
          <div className="mt-2 text-2xl font-mono font-black text-emerald-700 tabular-nums">
            {formatAmount(globalMetrics.paidOutNaira)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 font-mono">
            Settled via Friday bank batch
          </div>
        </div>
      </div>

      {/* Registered Sales Agents & Partner Tiers Directory */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Registered Sales Agents & Partner Tiers
            </h2>
            <p className="text-xs text-slate-500">
              Active field reps, unique referral codes, settlement bank accounts, and store conversion counts.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-[#E2E8F0] text-slate-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4">Agent Name & Contact</th>
                <th className="py-3 px-4">Referral Code</th>
                <th className="py-3 px-4">Partner Tier</th>
                <th className="py-3 px-4">Friday Payout Bank</th>
                <th className="py-3 px-4 text-right">Converted Stores</th>
                <th className="py-3 px-4 text-right">Pending ({currencySymbol})</th>
                <th className="py-3 px-4 text-right">Paid Out ({currencySymbol})</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {salesAgents.map((agent) => {
                const metrics = computeAgentPortalMetrics(
                  agent.id,
                  agentLeadLogs,
                  agentCommissions
                );
                const tierInfo = AGENT_TIER_METADATA[agent.tier] || AGENT_TIER_METADATA.scout;
                return (
                  <tr key={agent.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{agent.fullName}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{agent.phoneNumber}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-block whitespace-nowrap px-2.5 py-1 rounded bg-slate-900 text-white font-mono text-[11px] font-bold">
                        {agent.referralCode}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-block whitespace-nowrap px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase">
                        {tierInfo.label}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{agent.bankName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {agent.accountNumber} • {agent.accountName}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                      {metrics.convertedStoresCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#2563EB] tabular-nums">
                      {formatAmount(metrics.pendingCommissionsNaira)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 tabular-nums">
                      {formatAmount(metrics.paidOutNaira)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveAgentId(agent.id);
                          navigateTo('/app/agent/dashboard', 'agent_portal');
                        }}
                        className="px-2.5 py-1 rounded border border-[#E2E8F0] hover:bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                      >
                        Inspect Rep
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Batch Payout Generator Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="p-5 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Weekly Batch Payout Generator (All Agent Commissions)
            </h2>
            <p className="text-xs text-slate-500">
              Select specific rows or click <strong>Approve & Mark Payouts as Paid</strong> to settle all verified commissions.
            </p>
          </div>
          <button
            type="button"
            disabled={isProcessingBatch || payableCommissions.length === 0}
            onClick={handleBatchApproveAndPay}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-bold transition cursor-pointer"
          >
            <Landmark className="w-3.5 h-3.5 text-emerald-400" />
            <span>Approve & Mark Payouts as Paid</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-[#E2E8F0] text-slate-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4 w-8">Select</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Sales Agent</th>
                <th className="py-3 px-4">Referred Store</th>
                <th className="py-3 px-4">Plan / Revenue Type</th>
                <th className="py-3 px-4 text-right">Gross Paid</th>
                <th className="py-3 px-4 text-right">Commission ({currencySymbol})</th>
                <th className="py-3 px-4">Payout Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agentCommissions.map((comm) => {
                const agent = salesAgents.find((a) => a.id === comm.agentId);
                const statusBadge =
                  PAYOUT_STATUS_LABELS[comm.payoutStatus] ||
                  PAYOUT_STATUS_LABELS.pending_7day_hold;
                const isPayable =
                  comm.payoutStatus === 'pending_7day_hold' ||
                  comm.payoutStatus === 'approved_ready';
                const isChecked = selectedCommissionIds.includes(comm.id);

                return (
                  <tr key={comm.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        disabled={!isPayable}
                        checked={isChecked}
                        onChange={() => toggleSelectCommission(comm.id)}
                        className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer disabled:opacity-40"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(comm.createdAt).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">
                        {agent?.fullName || 'Partner Rep'}
                      </div>
                      <div className="font-mono text-[10px] text-blue-700">
                        {agent?.referralCode || 'AGENT-LEKKI-04'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {comm.storeName || 'Merchant Store'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{comm.subscriptionTier}</div>
                      <div className="text-[10px] text-slate-500">
                        {REVENUE_TYPE_LABELS[comm.revenueType] || comm.revenueType}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatAmount(comm.grossAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-black text-slate-900 tabular-nums">
                      {formatAmount(comm.commissionEarned)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadge.badgeClass}`}
                      >
                        {statusBadge.label}
                      </span>
                    </td>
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
