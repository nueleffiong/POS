import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Sliders,
  Search,
  Landmark,
  Smartphone,
  Coins,
  X,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import {
  type MbitePayoutRailType,
  type MbitePayoutRequest,
  type MbitePayoutRequestStatus,
  type MbitePlatformPayoutConfig,
  approveMerchantPayoutRequest,
  rejectMerchantPayoutRequest,
} from '../../utils/mbiteGrowthWalletLogic';

interface MbiteSuperAdminPayoutsTabProps {
  payoutConfig: MbitePlatformPayoutConfig;
  onSavePayoutConfig: (next: MbitePlatformPayoutConfig) => void;
  payoutRequests: MbitePayoutRequest[];
  setPayoutRequests: React.Dispatch<React.SetStateAction<MbitePayoutRequest[]>>;
  onNotify?: (msg: string) => void;
}

export const MbiteSuperAdminPayoutsTab: React.FC<MbiteSuperAdminPayoutsTabProps> = ({
  payoutConfig,
  onSavePayoutConfig,
  payoutRequests,
  setPayoutRequests,
  onNotify,
}) => {
  const [draftConfig, setDraftConfig] = useState<MbitePlatformPayoutConfig>(payoutConfig);
  const [statusFilter, setStatusFilter] = useState<'all' | MbitePayoutRequestStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Approve modal state
  const [approveModalRequest, setApproveModalRequest] = useState<MbitePayoutRequest | null>(null);
  const [txRefInput, setTxRefInput] = useState('');

  // Reject modal state
  const [rejectModalRequest, setRejectModalRequest] = useState<MbitePayoutRequest | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  useEffect(() => {
    setDraftConfig(payoutConfig);
  }, [payoutConfig]);

  const metrics = useMemo(() => {
    let pendingCount = 0;
    let pendingAmount = 0;
    let paidAmount = 0;
    let rejectedCount = 0;
    for (const r of payoutRequests) {
      if (r.status === 'pending_approval') {
        pendingCount += 1;
        pendingAmount += r.amount;
      } else if (r.status === 'paid') {
        paidAmount += r.amount;
      } else if (r.status === 'rejected') {
        rejectedCount += 1;
      }
    }
    return { pendingCount, pendingAmount, paidAmount, rejectedCount };
  }, [payoutRequests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payoutRequests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.requestRef.toLowerCase().includes(q) ||
        r.storeName.toLowerCase().includes(q) ||
        r.destinationSummary.toLowerCase().includes(q)
      );
    });
  }, [payoutRequests, statusFilter, searchQuery]);

  const handleToggleRail = (rail: MbitePayoutRailType) => {
    setDraftConfig((prev) => ({
      ...prev,
      rails: {
        ...prev.rails,
        [rail]: {
          ...prev.rails[rail],
          enabled: !prev.rails[rail].enabled,
        },
      },
    }));
  };

  const handleUpdateRailField = (
    rail: MbitePayoutRailType,
    field: 'minWithdrawal' | 'feeValue' | 'feeType',
    value: number | 'flat' | 'percent'
  ) => {
    setDraftConfig((prev) => ({
      ...prev,
      rails: {
        ...prev.rails,
        [rail]: {
          ...prev.rails[rail],
          [field]: value,
        },
      },
    }));
  };

  const handleSaveRailConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const stamped: MbitePlatformPayoutConfig = {
      ...draftConfig,
      updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    onSavePayoutConfig(stamped);
    onNotify?.(
      'Platform payout rail configuration saved and synced to all merchant escrow wallets.'
    );
  };

  const handleConfirmApprove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveModalRequest) return;
    setPayoutRequests((prev) =>
      approveMerchantPayoutRequest(prev, approveModalRequest.id, txRefInput)
    );
    onNotify?.(
      `Approved & marked ${approveModalRequest.requestRef} (${formatCurrency(
        approveModalRequest.amount,
        approveModalRequest.currency
      )}) as Paid.`
    );
    setApproveModalRequest(null);
    setTxRefInput('');
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalRequest) return;
    setPayoutRequests((prev) =>
      rejectMerchantPayoutRequest(prev, rejectModalRequest.id, rejectReasonInput)
    );
    onNotify?.(
      `Rejected ${rejectModalRequest.requestRef} — ${formatCurrency(
        rejectModalRequest.amount,
        rejectModalRequest.currency
      )} automatically credited back to ${rejectModalRequest.storeName}'s Available Balance.`
    );
    setRejectModalRequest(null);
    setRejectReasonInput('');
  };

  const railOrder: { id: MbitePayoutRailType; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'ngn_bank_transfer', Icon: Landmark },
    { id: 'mobile_money', Icon: Smartphone },
    { id: 'usdt_usdc', Icon: Coins },
  ];

  return (
    <section aria-label="Super Admin Wallet Configuration and Merchant Payout Approvals" className="space-y-6">
      {/* Summary Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="text-xs font-bold text-zinc-500">Pending Payout Approvals</div>
          <div className="font-mono text-2xl font-black text-amber-700 tabular-nums">
            {formatCurrency(metrics.pendingAmount, 'NGN')}
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            {metrics.pendingCount} request{metrics.pendingCount === 1 ? '' : 's'} awaiting review
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="text-xs font-bold text-zinc-500">Total Approved &amp; Paid Out</div>
          <div className="font-mono text-2xl font-black text-emerald-700 tabular-nums">
            {formatCurrency(metrics.paidAmount, 'NGN')}
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            Settled to verified merchant accounts
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <div className="text-xs font-bold text-zinc-500">Rejected &amp; Refunded to Wallet</div>
          <div className="font-mono text-2xl font-black text-[#09090B] tabular-nums">
            {metrics.rejectedCount}
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            Auto-credited back to merchant Available Balance
          </div>
        </div>
      </div>

      {/* 1. Platform Payout Rail Configuration */}
      <form
        onSubmit={handleSaveRailConfig}
        className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
          <div>
            <div className="font-mono text-[11px] font-semibold text-zinc-500">
              Platform Settlement Rules
            </div>
            <h2 className="text-base font-extrabold text-[#09090B] flex items-center gap-2 mt-0.5">
              <Sliders className="w-4 h-4 text-zinc-600" />
              <span>Platform Payout Rail Configuration</span>
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Enable or disable merchant withdrawal rails and set minimum withdrawal limits and processing fees.
            </p>
          </div>

          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap shrink-0"
          >
            Save Payout Configuration
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {railOrder.map(({ id, Icon }) => {
            const rail = draftConfig.rails[id];
            return (
              <div
                key={id}
                className={`rounded-xl border p-4 space-y-3.5 transition ${
                  rail.enabled
                    ? 'border-[#E4E4E7] bg-[#F7F7F5]'
                    : 'border-[#E4E4E7] bg-[#F4F4F5]/70 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 text-zinc-700 shrink-0" />
                    <span className="text-xs font-extrabold text-[#09090B] truncate">
                      {rail.label}
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-zinc-700 shrink-0">
                    <input
                      type="checkbox"
                      aria-label={`Enable ${rail.label}`}
                      checked={rail.enabled}
                      onChange={() => handleToggleRail(id)}
                      className="w-4 h-4 accent-emerald-600 rounded"
                    />
                    <span>{rail.enabled ? 'Enabled' : 'Disabled'}</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="space-y-1">
                    <label
                      htmlFor={`min-wdr-${id}`}
                      className="block text-[11px] font-bold text-zinc-600"
                    >
                      Min Limit
                    </label>
                    <input
                      id={`min-wdr-${id}`}
                      type="number"
                      min={0}
                      value={rail.minWithdrawal}
                      onChange={(e) =>
                        handleUpdateRailField(
                          id,
                          'minWithdrawal',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-md border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#09090B]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`fee-val-${id}`}
                      className="block text-[11px] font-bold text-zinc-600"
                    >
                      Fee ({rail.feeType === 'percent' ? '%' : 'Flat Amount'})
                    </label>
                    <input
                      id={`fee-val-${id}`}
                      type="number"
                      step={rail.feeType === 'percent' ? '0.1' : '10'}
                      min={0}
                      value={rail.feeValue}
                      onChange={(e) =>
                        handleUpdateRailField(
                          id,
                          'feeValue',
                          Math.max(0, Number(e.target.value) || 0)
                        )
                      }
                      className="w-full px-2.5 py-1.5 rounded-md border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#09090B]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-1">
                  <span>{rail.settlementEta}</span>
                  <select
                    aria-label={`Fee type for ${rail.label}`}
                    value={rail.feeType}
                    onChange={(e) =>
                      handleUpdateRailField(
                        id,
                        'feeType',
                        e.target.value as 'flat' | 'percent'
                      )
                    }
                    className="px-2 py-0.5 rounded border border-[#E4E4E7] bg-white font-mono text-[10px] text-zinc-700"
                  >
                    <option value="flat">Flat Fee</option>
                    <option value="percent">% Rate</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </form>

      {/* 2. Merchant Payout Approval Queue */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
        <div className="p-5 border-b border-[#E4E4E7] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-extrabold text-[#09090B]">
              Merchant Payout Approval Queue
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Review vendor escrow wallet withdrawals, mark paid with settlement reference, or reject to credit funds back.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search payout requests"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID or store..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B] w-48"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pending_approval', label: 'Pending' },
                  { id: 'paid', label: 'Paid' },
                  { id: 'rejected', label: 'Rejected' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredRequests.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500">
              No vendor withdrawal requests match the selected filter.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] text-[11px] font-bold text-zinc-500">
                  <th className="py-3 px-4">Request ID</th>
                  <th className="py-3 px-4">Store Name</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Payout Destination</th>
                  <th className="py-3 px-4">Current Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] text-xs">
                {filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-[#F7F7F5]/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono">
                      <div className="font-bold text-[#09090B]">{req.requestRef}</div>
                      <div className="text-[10px] text-zinc-400">{req.requestedAt}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#09090B]">{req.storeName}</div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        mbite.store/{req.vendorSlug}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-black text-[#09090B]">
                        {formatCurrency(req.amount, req.currency)}
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        Net {formatCurrency(req.netPayoutAmount, req.currency)} (Fee{' '}
                        {formatCurrency(req.processingFee, req.currency)})
                      </div>
                    </td>

                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-mono text-[11px] text-zinc-700 break-words">
                        {req.destinationSummary}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {req.status === 'pending_approval' && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Pending Approval</span>
                        </span>
                      )}
                      {req.status === 'paid' && (
                        <div>
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Paid</span>
                          </span>
                          {req.transactionRef && (
                            <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                              Ref: {req.transactionRef}
                            </div>
                          )}
                        </div>
                      )}
                      {req.status === 'rejected' && (
                        <div>
                          <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Rejected</span>
                          </span>
                          {req.rejectionReason && (
                            <div className="text-[10px] text-zinc-500 mt-0.5 max-w-[180px] truncate">
                              {req.rejectionReason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {req.status === 'pending_approval' ? (
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            aria-label={`Approve and mark paid for ${req.requestRef}`}
                            onClick={() => {
                              setApproveModalRequest(req);
                              setTxRefInput('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer transition whitespace-nowrap"
                          >
                            Approve &amp; Mark Paid
                          </button>
                          <button
                            type="button"
                            aria-label={`Reject request ${req.requestRef}`}
                            onClick={() => {
                              setRejectModalRequest(req);
                              setRejectReasonInput('');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer transition whitespace-nowrap"
                          >
                            Reject Request
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-zinc-400">
                          {req.reviewedAt || 'Completed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Approve & Mark Paid Modal */}
      {approveModalRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Approve and Mark Merchant Payout Paid"
          className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#09090B] text-white flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] text-emerald-400 font-bold">
                  SUPER ADMIN PAYOUT SETTLEMENT
                </div>
                <h3 className="text-sm font-extrabold">
                  Approve &amp; Mark Paid — {approveModalRequest.requestRef}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close approve modal"
                onClick={() => setApproveModalRequest(null)}
                className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmApprove} className="p-5 space-y-4 text-xs">
              <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-3.5 space-y-1 font-mono text-[11px]">
                <div className="font-sans font-bold text-[#09090B] text-xs">
                  {approveModalRequest.storeName}
                </div>
                <div className="text-zinc-600">{approveModalRequest.destinationSummary}</div>
                <div className="pt-1 text-sm font-black text-emerald-700 tabular-nums">
                  Net Payout: {formatCurrency(approveModalRequest.netPayoutAmount, approveModalRequest.currency)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="superadmin-tx-ref-input"
                  className="block font-bold text-zinc-800"
                >
                  Transaction Reference or Blockchain Hash (Optional)
                </label>
                <input
                  id="superadmin-tx-ref-input"
                  type="text"
                  value={txRefInput}
                  onChange={(e) => setTxRefInput(e.target.value)}
                  placeholder="e.g. NIP-20261121-98412 or 0xTXHASH..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white font-mono text-xs text-[#09090B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApproveModalRequest(null)}
                  className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  Confirm &amp; Mark Paid
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Request Modal */}
      {rejectModalRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reject Merchant Payout Request"
          className="fixed inset-0 z-50 bg-[#09090B]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#09090B] text-white flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] text-rose-400 font-bold">
                  RETURN FUNDS TO MERCHANT WALLET
                </div>
                <h3 className="text-sm font-extrabold">
                  Reject Request — {rejectModalRequest.requestRef}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close reject modal"
                onClick={() => setRejectModalRequest(null)}
                className="p-1.5 rounded-lg text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmReject} className="p-5 space-y-4 text-xs">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-950">
                Rejecting this request will automatically credit{' '}
                <strong className="font-mono">
                  {formatCurrency(rejectModalRequest.amount, rejectModalRequest.currency)}
                </strong>{' '}
                back into <strong>{rejectModalRequest.storeName}</strong>&apos;s Available Balance.
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="superadmin-reject-reason"
                  className="block font-bold text-zinc-800"
                >
                  Rejection Reason (Visible in Vendor Wallet Ledger)
                </label>
                <input
                  id="superadmin-reject-reason"
                  type="text"
                  value={rejectReasonInput}
                  onChange={(e) => setRejectReasonInput(e.target.value)}
                  placeholder="e.g. Account name mismatch — update destination and re-submit"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalRequest(null)}
                  className="px-4 py-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-extrabold cursor-pointer"
                >
                  Reject &amp; Refund to Wallet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
