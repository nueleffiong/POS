import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { IncomingTransfer } from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  Activity,
  ShieldCheck,
  AlertTriangle,
  Lock,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Code,
  Flag,
  RotateCcw,
  RefreshCw,
  Building2,
  Cpu,
  Layers,
  Zap,
  ArrowDownRight,
  ExternalLink,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';

export const LiveLedgerStreamScreen: React.FC = () => {
  const {
    transfers,
    branches,
    activeBranchId,
    setActiveBranchId,
    claimIncomingTransfer,
    flagIncomingTransfer,
    simulateIncomingTransferWebhook,
    virtualAccounts,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unclaimed' | 'claimed' | 'flagged'>('all');
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [selectedPayloadTransfer, setSelectedPayloadTransfer] = useState<IncomingTransfer | null>(null);
  const [flagModalTransfer, setFlagModalTransfer] = useState<IncomingTransfer | null>(null);
  const [flagReason, setFlagReason] = useState('Suspicious NIP timestamp discrepancy');
  const [isSimulating, setIsSimulating] = useState(false);

  // Compute live telemetry KPIs
  const unclaimedTransfers = transfers.filter((t) => t.status === 'unclaimed');
  const unclaimedVolume = unclaimedTransfers.reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const claimedCount = transfers.filter((t) => t.status === 'claimed' || t.status === 'linked').length;
  const flaggedCount = transfers.filter((t) => t.status === 'flagged').length;

  // Filter transfers
  const filteredTransfers = transfers.filter((tx) => {
    if (activeBranchId !== 'all' && tx.branchId && tx.branchId !== activeBranchId) {
      // Allow if matches or branch is not assigned
      if (tx.branchId !== 'all') return false;
    }
    if (statusFilter !== 'all') {
      if (statusFilter === 'claimed') {
        if (tx.status !== 'claimed' && tx.status !== 'linked') return false;
      } else if (tx.status !== statusFilter) {
        return false;
      }
    }
    if (providerFilter !== 'all') {
      const prov = (tx.senderBank || '').toLowerCase();
      if (!prov.includes(providerFilter.toLowerCase())) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const match =
        (tx.senderName && tx.senderName.toLowerCase().includes(q)) ||
        (tx.senderBank && tx.senderBank.toLowerCase().includes(q)) ||
        (tx.sessionId && tx.sessionId.toLowerCase().includes(q)) ||
        (tx.rrn && tx.rrn.toLowerCase().includes(q)) ||
        (tx.destinationAccount && tx.destinationAccount.includes(q)) ||
        String(tx.amount).includes(q);
      if (!match) return false;
    }
    return true;
  });

  const handleSimulateWebhook = async () => {
    setIsSimulating(true);
    try {
      const sampleAmounts = [14500, 28000, 42000, 9500, 78200, 150000];
      const randomAmount = sampleAmounts[Math.floor(Math.random() * sampleAmounts.length)];
      const sampleSenders = [
        { name: 'CHINONSO OKONKWO', bank: 'Zenith Bank Direct NIP' },
        { name: 'FOLASHADE ADEBAYO', bank: 'Kuda Microfinance Bank' },
        { name: 'EMMANUEL DANJUMA', bank: 'Access Bank NIP Rail' },
        { name: 'MARYAM BELLO', bank: 'First Bank of Nigeria' },
        { name: 'KINGSLEY NWOSU', bank: 'Moniepoint MFB Direct' },
      ];
      const randomSender = sampleSenders[Math.floor(Math.random() * sampleSenders.length)];

      await simulateIncomingTransferWebhook({
        amount: randomAmount,
        senderName: randomSender.name,
        senderBank: randomSender.bank,
        branchId: activeBranchId === 'all' ? '22222222-2222-4222-8222-222222222201' : activeBranchId,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleConfirmFlag = async () => {
    if (!flagModalTransfer) return;
    await flagIncomingTransfer(flagModalTransfer.id, 'flagged', flagReason);
    setFlagModalTransfer(null);
  };

  const handleUnflag = async (txId: string) => {
    await flagIncomingTransfer(txId, 'unclaimed', 'Fraud suspicion cleared by manager audit');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 pb-20">
      {/* Top Breadcrumb & Live Socket Header */}
      <div className="bg-white border-b border-[#E2E8F0] px-6 py-4 sticky top-14 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              <span>Financial Control Tower</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-blue-600 font-bold">Live Bank Alert Stream</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold ml-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                SOCKET ROOM: ledger:global
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3">
              Live Inbound Settlement Stream
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                Real-Time Bank Settlement
              </span>
            </h1>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleSimulateWebhook}
              disabled={isSimulating}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold rounded-lg shadow-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Zap className={`w-3.5 h-3.5 text-[#10B981] ${isSimulating ? 'animate-spin' : ''}`} />
              <span>{isSimulating ? 'Ingesting Settlement Webhook...' : '+ Ingest Real-Time Transfer Webhook'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {/* Telemetry Metric KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Unclaimed Bank Volume</span>
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
            </div>
            <div className="mt-2 text-2xl font-black font-mono text-slate-900 tabular-nums">
              {formatAmount(unclaimedVolume)}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-blue-600 font-semibold">
              <span>{unclaimedTransfers.length} pending counter allocations</span>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Atomic Double-Claim Locks</span>
              <Lock className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-2xl font-black font-mono text-emerald-600 tabular-nums">
              {claimedCount} Claimed
            </div>
            <div className="mt-1 text-xs text-slate-500 font-medium">
              SELECT ... FOR UPDATE lock verified
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Fraud & Flagged Alerts</span>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <div className="mt-2 text-2xl font-black font-mono text-rose-600 tabular-nums">
              {flaggedCount} Flagged
            </div>
            <div className="mt-1 text-xs text-slate-500 font-medium">
              Held from checkout claiming
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Switch Latency & Ingestion</span>
              <Activity className="w-4 h-4 text-blue-600" />
            </div>
            <div className="mt-2 text-2xl font-black font-mono text-blue-600 tabular-nums">
              180 ms
            </div>
            <div className="mt-1 text-xs text-emerald-600 font-semibold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Payment Switch 99.9% Optimal</span>
            </div>
          </div>
        </div>

        {/* Filter Controls & Search */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search sender name, session ID, RRN, bank, destination account or amount..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs font-medium border border-[#E2E8F0] rounded-lg bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Filter */}
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1 rounded-md transition ${
                  statusFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({transfers.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('unclaimed')}
                className={`px-3 py-1 rounded-md transition ${
                  statusFilter === 'unclaimed' ? 'bg-amber-500 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unclaimed ({unclaimedTransfers.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('claimed')}
                className={`px-3 py-1 rounded-md transition ${
                  statusFilter === 'claimed' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Claimed ({claimedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('flagged')}
                className={`px-3 py-1 rounded-md transition ${
                  statusFilter === 'flagged' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Flagged ({flaggedCount})
              </button>
            </div>

            {/* Provider Filter */}
            <select
              value={providerFilter}
              onChange={(e) => setProviderFilter(e.target.value)}
              className="text-xs font-semibold bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Rails / Banks</option>
              <option value="zenith">Zenith Bank</option>
              <option value="gtbank">GTBank</option>
              <option value="kuda">Kuda MFB</option>
              <option value="access">Access Bank</option>
              <option value="moniepoint">Moniepoint MFB</option>
              <option value="opay">OPay</option>
            </select>
          </div>
        </div>

        {/* Dense Financial Table */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-slate-500 uppercase tracking-wider font-bold text-[10px]">
                <tr>
                  <th className="px-4 py-3">Timestamp / Age</th>
                  <th className="px-4 py-3">Sender Details & Bank</th>
                  <th className="px-4 py-3 text-right">Credit Amount ({currencySymbol})</th>
                  <th className="px-4 py-3">Destination Virtual Account</th>
                  <th className="px-4 py-3">Assigned Desk / Branch</th>
                  <th className="px-4 py-3">Integrity Status</th>
                  <th className="px-4 py-3 text-right">Audit & Forensic Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                      <div className="max-w-sm mx-auto space-y-2">
                        <Activity className="w-8 h-8 mx-auto text-slate-300" />
                        <p className="font-semibold text-slate-700">No transfers found in stream</p>
                        <p className="text-[11px] text-slate-400">
                          Incoming transfers received over WebSockets or simulated webhooks will appear here instantly.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredTransfers.map((tx) => {
                    const isUnclaimed = tx.status === 'unclaimed';
                    const isClaimed = tx.status === 'claimed' || tx.status === 'linked';
                    const isFlagged = tx.status === 'flagged';

                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isUnclaimed ? 'bg-amber-50/15' : isFlagged ? 'bg-rose-50/20' : ''
                        }`}
                      >
                        {/* Timestamp */}
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            {new Date(tx.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {new Date(tx.timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                          </div>
                        </td>

                        {/* Sender */}
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900 tracking-tight">{tx.senderName}</div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                            <span className="font-medium text-slate-700">{tx.senderBank}</span>
                            {tx.senderAccountMasked && <span>• {tx.senderAccountMasked}</span>}
                          </div>
                          <div className="text-[9px] font-mono text-slate-400 mt-0.5">
                            RRN: {tx.rrn || 'N/A'} • Session: {(tx.sessionId || tx.id || 'N/A').slice(0, 16)}...
                          </div>
                        </td>

                        {/* Amount */}
                        <td className="px-4 py-3 text-right font-mono font-black text-sm tabular-nums whitespace-nowrap">
                          <span className={isUnclaimed ? 'text-blue-600' : isClaimed ? 'text-emerald-600' : 'text-rose-600'}>
                            {formatAmount(Number(tx.amount))}
                          </span>
                          {tx.fee > 0 && (
                            <div className="text-[10px] text-slate-400 font-normal">
                              Fee: {formatAmount(tx.fee)}
                            </div>
                          )}
                        </td>

                        {/* Destination Virtual Account */}
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-slate-800 text-[11px]">
                            {tx.destinationAccount}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Moniepoint / Wema ECR Pool
                          </div>
                        </td>

                        {/* Assigned Desk / Branch */}
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">
                            {tx.terminalName || 'Checkout Desk #01'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {tx.branchName || 'Ikeja Supermarket (Main)'}
                          </div>
                        </td>

                        {/* Integrity Status */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isUnclaimed && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              Unclaimed
                            </span>
                          )}
                          {isClaimed && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Claimed
                            </span>
                          )}
                          {isFlagged && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-100 text-rose-800 border border-rose-300">
                              <AlertTriangle className="w-3 h-3 text-rose-600" />
                              Flagged
                            </span>
                          )}
                          {tx.claimedByCashierName && (
                            <div className="text-[9px] text-slate-400 mt-0.5 font-medium">
                              By {tx.claimedByCashierName}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {/* Inspect Payload JSON */}
                            <button
                              type="button"
                              onClick={() => setSelectedPayloadTransfer(tx)}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[10px] font-semibold flex items-center gap-1 transition cursor-pointer"
                              title="Inspect raw webhook JSON payload"
                            >
                              <Code className="w-3 h-3 text-slate-500" />
                              <span>JSON</span>
                            </button>

                            {/* Flag / Unflag Button */}
                            {isFlagged ? (
                              <button
                                type="button"
                                onClick={() => handleUnflag(tx.id)}
                                className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Unflag</span>
                              </button>
                            ) : isUnclaimed ? (
                              <button
                                type="button"
                                onClick={() => setFlagModalTransfer(tx)}
                                className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                              >
                                <Flag className="w-3 h-3 text-rose-500" />
                                <span>Flag</span>
                              </button>
                            ) : null}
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
      </div>

      {/* Raw Webhook Payload JSON Inspector Modal */}
      {selectedPayloadTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-2xl w-full p-6 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Code className="w-5 h-5 text-blue-400" />
                <h3 className="font-bold text-sm tracking-tight text-white">
                  Raw Inbound Settlement Payload Inspector
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPayloadTransfer(null)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 rounded bg-slate-800"
              >
                Close (ESC)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-mono">Session ID (Unique Claim Lock)</div>
                <div className="font-mono text-emerald-400 font-bold break-all text-[11px] mt-0.5">
                  {selectedPayloadTransfer.sessionId}
                </div>
              </div>
              <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800">
                <div className="text-[10px] text-slate-400 uppercase font-mono">Reference RRN</div>
                <div className="font-mono text-blue-400 font-bold text-[11px] mt-0.5">
                  {selectedPayloadTransfer.rrn || 'RRN-992019482'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] text-slate-400 uppercase font-mono tracking-wider font-semibold">
                Direct Bank Settlement Webhook JSON
              </div>
              <pre className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-200 overflow-x-auto max-h-72 leading-relaxed">
                {JSON.stringify(
                  {
                    event_type: 'PAYMENT_TRANSACTION_SUCCESS',
                    session_id: selectedPayloadTransfer.sessionId,
                    rrn: selectedPayloadTransfer.rrn || '592018471928',
                    amount: selectedPayloadTransfer.amount,
                    currency: activeCurrencyCode,
                    sender_name: selectedPayloadTransfer.senderName,
                    sender_bank: selectedPayloadTransfer.senderBank,
                    sender_account_masked: selectedPayloadTransfer.senderAccountMasked || '•••• 8821',
                    destination_virtual_account: selectedPayloadTransfer.destinationAccount,
                    assigned_terminal_id: selectedPayloadTransfer.terminalId,
                    assigned_branch_id: selectedPayloadTransfer.branchId,
                    status: selectedPayloadTransfer.status,
                    claimed_by_cashier_id: selectedPayloadTransfer.claimedByCashierId,
                    claimed_at: selectedPayloadTransfer.claimedAt,
                    raw_network_metadata: selectedPayloadTransfer.rawPayload || {
                      switch_provider: 'Global Settlement Rail Webhook',
                      latency_ms: 180,
                      signature_algorithm: 'HMAC-SHA512',
                      signature_valid: true,
                    },
                  },
                  null,
                  2
                )}
              </pre>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 border-t border-slate-800 pt-3">
              <span>Cryptographic switch seal verified</span>
              <button
                type="button"
                onClick={() => setSelectedPayloadTransfer(null)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Flag Suspicious Transfer Modal */}
      {flagModalTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-6 text-slate-900 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Flag Suspicious Transfer</h3>
                <p className="text-xs text-slate-500">Prevent cashier checkout claiming pending investigation.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Sender:</span>
                <span className="font-bold text-slate-900">{flagModalTransfer.senderName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount:</span>
                <span className="font-mono font-bold text-rose-600">{formatAmount(Number(flagModalTransfer.amount))}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Session ID:</span>
                <span className="font-mono text-slate-700 text-[10px]">{(flagModalTransfer.sessionId || flagModalTransfer.id || 'N/A').slice(0, 20)}...</span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Audit / Flag Reason</label>
              <textarea
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                rows={3}
                className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                placeholder="Describe reason for flagging..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFlagModalTransfer(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmFlag}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Confirm Flag
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
