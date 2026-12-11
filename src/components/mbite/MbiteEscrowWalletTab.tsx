import React, { useEffect, useMemo, useState } from 'react';
import {
  Wallet,
  Lock,
  ArrowUpRight,
  ArrowDownLeft,
  Landmark,
  Smartphone,
  Coins,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  type MbitePayoutRailType,
  type MbitePayoutRequest,
  type MbitePlatformPayoutConfig,
  type MbiteTeamRole,
  type MbiteVendorPayoutDestination,
  MBITE_TEAM_ROLE_PERMISSIONS,
  calculateWithdrawalProcessingFee,
  canRoleTriggerWalletWithdrawal,
  computeVendorEscrowWalletSummary,
  createVendorWithdrawalRequest,
  formatPayoutDestinationSummary,
  validatePayoutDestinationForRail,
} from '../../utils/mbiteGrowthWalletLogic';

interface MbiteEscrowWalletTabProps {
  vendor: StandaloneMbiteVendor;
  orders: StandaloneMbiteOrder[];
  activeTeamRole: MbiteTeamRole;
  payoutDestination: MbiteVendorPayoutDestination;
  onSavePayoutDestination: (next: MbiteVendorPayoutDestination) => void;
  payoutRequests: MbitePayoutRequest[];
  onSubmitPayoutRequest: (req: MbitePayoutRequest) => void;
  platformPayoutConfig: MbitePlatformPayoutConfig;
  onOpenSuperAdminPayouts?: () => void;
  onNotify?: (msg: string) => void;
}

const NIGERIAN_BANKS = [
  'GTBank (Guaranty Trust Bank)',
  'Moniepoint MFB',
  'OPay Digital Services',
  'Zenith Bank PLC',
  'Access Bank PLC',
  'United Bank for Africa (UBA)',
  'First Bank of Nigeria',
  'Kuda Microfinance Bank',
  'Providus Bank',
];

export const MbiteEscrowWalletTab: React.FC<MbiteEscrowWalletTabProps> = ({
  vendor,
  orders,
  activeTeamRole,
  payoutDestination,
  onSavePayoutDestination,
  payoutRequests,
  onSubmitPayoutRequest,
  platformPayoutConfig,
  onOpenSuperAdminPayouts,
  onNotify,
}) => {
  const currency = vendor.currency || 'NGN';
  const canWithdraw = canRoleTriggerWalletWithdrawal(activeTeamRole);

  const walletSummary = useMemo(
    () =>
      computeVendorEscrowWalletSummary({
        vendorSlug: vendor.storeSlug,
        orders,
        payoutRequests,
      }),
    [vendor.storeSlug, orders, payoutRequests]
  );

  // Payout destination form state
  const [draftDest, setDraftDest] = useState<MbiteVendorPayoutDestination>(payoutDestination);
  const [destError, setDestError] = useState<string | null>(null);
  const [destSavedBanner, setDestSavedBanner] = useState(false);

  useEffect(() => {
    setDraftDest(payoutDestination);
  }, [payoutDestination]);

  // Withdraw Funds modal state
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('');
  const [withdrawRail, setWithdrawRail] = useState<MbitePayoutRailType>(
    payoutDestination.preferredRail
  );
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Ledger filter
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'releases' | 'withdrawals'>('all');

  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'releases') {
      return walletSummary.ledgerEntries.filter((e) => e.type === 'escrow_release');
    }
    if (ledgerFilter === 'withdrawals') {
      return walletSummary.ledgerEntries.filter((e) => e.type === 'withdrawal_request');
    }
    return walletSummary.ledgerEntries;
  }, [walletSummary.ledgerEntries, ledgerFilter]);

  const activeRailConfig = platformPayoutConfig.rails[withdrawRail];
  const numericWithdrawAmount = Math.max(0, Math.round(Number(withdrawAmountInput) || 0));
  const feePreview = calculateWithdrawalProcessingFee(numericWithdrawAmount, activeRailConfig);

  const handleSaveDestination = (e: React.FormEvent) => {
    e.preventDefault();
    setDestError(null);
    const check = validatePayoutDestinationForRail(draftDest, draftDest.preferredRail);
    if (!check.valid) {
      setDestError(check.error || 'Please complete your payout destination details.');
      return;
    }
    const stamped: MbiteVendorPayoutDestination = {
      ...draftDest,
      updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    };
    onSavePayoutDestination(stamped);
    setDestSavedBanner(true);
    setTimeout(() => setDestSavedBanner(false), 3000);
    onNotify?.(
      `Saved payout destination: ${formatPayoutDestinationSummary(stamped, stamped.preferredRail)}`
    );
  };

  const openWithdrawModal = () => {
    if (!canWithdraw) return;
    setWithdrawError(null);
    const preferredEnabled = platformPayoutConfig.rails[payoutDestination.preferredRail]?.enabled;
    const fallbackRail = (
      ['ngn_bank_transfer', 'mobile_money', 'usdt_usdc'] as MbitePayoutRailType[]
    ).find((r) => platformPayoutConfig.rails[r].enabled);
    setWithdrawRail(
      preferredEnabled
        ? payoutDestination.preferredRail
        : fallbackRail || payoutDestination.preferredRail
    );
    setWithdrawAmountInput(
      walletSummary.availableForWithdrawal > 0
        ? String(Math.min(walletSummary.availableForWithdrawal, 25000))
        : ''
    );
    setWithdrawModalOpen(true);
  };

  const handleSubmitWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    const res = createVendorWithdrawalRequest({
      vendor,
      actorRole: activeTeamRole,
      amount: Number(withdrawAmountInput),
      rail: withdrawRail,
      destination: payoutDestination,
      availableBalance: walletSummary.availableForWithdrawal,
      platformConfig: platformPayoutConfig,
    });

    if (!res.success || !res.request) {
      setWithdrawError(res.error || 'Unable to submit withdrawal request.');
      return;
    }

    onSubmitPayoutRequest(res.request);
    setWithdrawModalOpen(false);
    setWithdrawAmountInput('');
    onNotify?.(
      `Withdrawal request ${res.request.requestRef} (${formatCurrency(
        res.request.amount,
        currency
      )}) submitted for Super Admin approval.`
    );
  };

  return (
    <section aria-label="Vendor In-App Escrow Wallet" className="space-y-6 pb-16">
      {/* Header Row */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8]">
            //treasury_ledger · Merchant Settlement Wallet
          </div>
          <h1 className="text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            In-App Escrow Wallet &amp; Payouts
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl">
            Track released escrow balances, monitor funds locked awaiting buyer delivery sign-off, and withdraw to your verified bank, Mobile Money, or USDT/USDC destination.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenSuperAdminPayouts && (
            <button
              type="button"
              onClick={onOpenSuperAdminPayouts}
              className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#0E1015] dark:text-white text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0"
            >
              Super Admin Payout Queue
            </button>
          )}

          {canWithdraw ? (
            <button
              type="button"
              onClick={openWithdrawModal}
              disabled={walletSummary.availableForWithdrawal <= 0}
              className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <ArrowUpRight className="w-4 h-4 text-[#10B981]" />
              <span>Withdraw Funds</span>
            </button>
          ) : (
            <div
              data-testid="wallet-withdraw-rbac-lock"
              className="px-4 py-2 rounded-full border border-[#C7D2FE] dark:border-[#4635F5]/35 bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Withdrawals Restricted to Owner</span>
            </div>
          )}
        </div>
      </div>

      {/* RBAC Notice for Non-Owner Roles */}
      {!canWithdraw && (
        <div
          role="status"
          className="rounded-[18px] border border-[#C7D2FE] dark:border-[#4635F5]/35 bg-[#EEF0FF] dark:bg-[#4635F5]/10 p-4 flex items-start gap-3 text-xs text-[#0E1015] dark:text-white"
        >
          <ShieldAlert className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-extrabold">
              Read-Only Wallet View ({MBITE_TEAM_ROLE_PERMISSIONS[activeTeamRole].label})
            </div>
            <p className="text-[#4B5563] dark:text-slate-300">
              Team RBAC is enforced: Admin / Manager and Fulfillment roles cannot trigger withdrawals or modify payout destinations. Switch to the Store Owner role in Team &amp; Roles to initiate a payout.
            </p>
          </div>
        </div>
      )}

      {/* Two Primary JetBrains Mono Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          data-testid="wallet-available-card"
          className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] dark:text-slate-400">
              AVAILABLE FOR WITHDRAWAL
            </span>
            <Wallet className="w-4 h-4 text-[#10B981]" />
          </div>
          <div className="font-mono text-3xl font-extrabold text-[#0E1015] dark:text-white tabular-nums tracking-[-0.03em]">
            {formatCurrency(walletSummary.availableForWithdrawal, currency)}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#4B5563] dark:text-slate-400 border-t border-[#E5E7EB] dark:border-[#262938] pt-3">
            <span>
              Released Total:{' '}
              <strong className="text-[#0E1015] dark:text-white">
                {formatCurrency(walletSummary.releasedEscrowTotal, currency)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Pending Approval:{' '}
              <strong className="text-[#4635F5] dark:text-[#818CF8]">
                {formatCurrency(walletSummary.pendingWithdrawalsTotal, currency)}
              </strong>
            </span>
          </div>
        </div>

        <div
          data-testid="wallet-locked-card"
          className="bg-lifi-routing-wash rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#4B5563] dark:text-slate-400">
              LOCKED IN ESCROW
            </span>
            <Lock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
          </div>
          <div className="font-mono text-3xl font-extrabold text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-[-0.03em]">
            {formatCurrency(walletSummary.lockedInEscrow, currency)}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[#4B5563] dark:text-slate-400 border-t border-[#E5E7EB] dark:border-[#262938] pt-3">
            <span>
              Awaiting Buyer Delivery Sign-Off:{' '}
              <strong className="text-[#0E1015] dark:text-white">
                {walletSummary.lockedOrdersCount} active order
                {walletSummary.lockedOrdersCount === 1 ? '' : 's'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total Paid Out:{' '}
              <strong className="text-[#10B981]">
                {formatCurrency(walletSummary.paidWithdrawalsTotal, currency)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main 12-Column Split: Destination Settings (4 cols) + Ledger Table (8 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Cols: Withdrawal & Payout Destination Settings */}
        <div className="lg:col-span-4 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-5">
          <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-3.5">
            <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
              Payout Destination Settings
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
              Choose where Mbite settles your approved escrow withdrawals.
            </p>
          </div>

          <form onSubmit={handleSaveDestination} className="space-y-4">
            {/* Rail Selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#0E1015] dark:text-slate-200">Preferred Payout Rail</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                {(
                  [
                    { id: 'ngn_bank_transfer', label: 'Bank', Icon: Landmark },
                    { id: 'mobile_money', label: 'MoMo', Icon: Smartphone },
                    { id: 'usdt_usdc', label: 'USDT', Icon: Coins },
                  ] as const
                ).map(({ id, label, Icon }) => {
                  const cfg = platformPayoutConfig.rails[id];
                  const active = draftDest.preferredRail === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!canWithdraw}
                      onClick={() =>
                        setDraftDest((prev) => ({ ...prev, preferredRail: id }))
                      }
                      aria-pressed={active}
                      className={`px-2 py-2 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition whitespace-nowrap ${
                        active
                          ? 'bg-[#4635F5] text-white'
                          : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                      } ${!cfg.enabled ? 'opacity-50' : ''}`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
              {!platformPayoutConfig.rails[draftDest.preferredRail].enabled && (
                <div className="text-[11px] font-semibold text-[#E11D48]">
                  Note: This rail is currently disabled in Super Admin Payout Configuration.
                </div>
              )}
            </div>

            {/* Dynamic Rail Inputs */}
            {draftDest.preferredRail === 'ngn_bank_transfer' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="wallet-bank-name" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    Bank Name
                  </label>
                  <select
                    id="wallet-bank-name"
                    disabled={!canWithdraw}
                    value={draftDest.bankName}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, bankName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  >
                    {NIGERIAN_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="wallet-bank-number"
                    className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
                  >
                    10-Digit Account Number
                  </label>
                  <input
                    id="wallet-bank-number"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.accountNumber}
                    onChange={(e) =>
                      setDraftDest((prev) => ({
                        ...prev,
                        accountNumber: e.target.value.replace(/\D/g, '').slice(0, 10),
                      }))
                    }
                    placeholder="0458921044"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="wallet-bank-holder"
                    className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
                  >
                    Account Holder Name
                  </label>
                  <input
                    id="wallet-bank-holder"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.accountName}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, accountName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
              </div>
            )}

            {draftDest.preferredRail === 'mobile_money' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="wallet-momo-provider" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    Mobile Money Provider
                  </label>
                  <input
                    id="wallet-momo-provider"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.mobileMoneyProvider}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, mobileMoneyProvider: e.target.value }))
                    }
                    placeholder="e.g. OPay / MTN MoMo / M-Pesa"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="wallet-momo-number" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    Registered Phone Number
                  </label>
                  <input
                    id="wallet-momo-number"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.mobileMoneyNumber}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, mobileMoneyNumber: e.target.value }))
                    }
                    placeholder="+234 803 123 4567"
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="wallet-momo-name" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    Wallet Account Name
                  </label>
                  <input
                    id="wallet-momo-name"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.mobileMoneyAccountName}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, mobileMoneyAccountName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
              </div>
            )}

            {draftDest.preferredRail === 'usdt_usdc' && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="wallet-crypto-net" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    Stablecoin Network
                  </label>
                  <select
                    id="wallet-crypto-net"
                    disabled={!canWithdraw}
                    value={draftDest.cryptoNetwork}
                    onChange={(e) =>
                      setDraftDest((prev) => ({
                        ...prev,
                        cryptoNetwork: e.target.value as 'TRC20' | 'ERC20',
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  >
                    <option value="TRC20">USDT / USDC (TRC20 — Tron)</option>
                    <option value="ERC20">USDT / USDC (ERC20 — Ethereum)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="wallet-crypto-addr" className="block text-xs font-bold text-[#0E1015] dark:text-slate-200">
                    USDT / USDC Wallet Address
                  </label>
                  <input
                    id="wallet-crypto-addr"
                    type="text"
                    disabled={!canWithdraw}
                    value={draftDest.cryptoWalletAddress}
                    onChange={(e) =>
                      setDraftDest((prev) => ({ ...prev, cryptoWalletAddress: e.target.value }))
                    }
                    placeholder="TX9k8pL3..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Platform Rail Fee & Limit Info */}
            <div className="rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-3 font-mono text-[11px] text-[#4B5563] dark:text-slate-400 flex items-center justify-between gap-2">
              <span>
                Min:{' '}
                <strong className="text-[#0E1015] dark:text-white">
                  {formatCurrency(
                    platformPayoutConfig.rails[draftDest.preferredRail].minWithdrawal,
                    currency
                  )}
                </strong>
              </span>
              <span>
                Fee:{' '}
                <strong className="text-[#0E1015] dark:text-white">
                  {platformPayoutConfig.rails[draftDest.preferredRail].feeType === 'percent'
                    ? `${platformPayoutConfig.rails[draftDest.preferredRail].feeValue}%`
                    : formatCurrency(
                        platformPayoutConfig.rails[draftDest.preferredRail].feeValue,
                        currency
                      )}
                </strong>
              </span>
            </div>

            {destError && (
              <div
                role="alert"
                className="p-2.5 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] text-xs font-semibold"
              >
                {destError}
              </div>
            )}

            {destSavedBanner && (
              <div className="p-2.5 rounded-xl border border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Payout destination saved.</span>
              </div>
            )}

            {canWithdraw && (
              <button
                type="submit"
                className="w-full py-2.5 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-extrabold cursor-pointer transition"
              >
                Save Payout Destination
              </button>
            )}
          </form>
        </div>

        {/* Right 8 Cols: Escrow Releases & Withdrawal History Ledger */}
        <div className="lg:col-span-8 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] overflow-hidden">
          <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                Escrow Wallet Ledger &amp; Withdrawal History
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                All buyer-confirmed escrow credits and withdrawal requests with live statuses.
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'releases', label: 'Escrow Releases' },
                  { id: 'withdrawals', label: 'Withdrawals' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition whitespace-nowrap ${
                    ledgerFilter === tab.id
                      ? 'bg-[#4635F5] text-white'
                      : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredLedger.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#4B5563] dark:text-slate-400">
                No wallet ledger entries match the current filter.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[11px] font-bold text-[#4B5563] dark:text-slate-400">
                    <th className="py-3 px-4">Reference &amp; Activity</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938] text-xs">
                  {filteredLedger.map((entry) => {
                    const isCredit = entry.direction === 'credit';
                    return (
                      <tr key={entry.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60 transition-colors">
                        <td className="py-3.5 px-4 max-w-[340px]">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                entry.status === 'rejected'
                                  ? 'border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48]'
                                  : isCredit
                                  ? 'border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                                  : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[#0E1015] dark:text-white truncate">{entry.title}</div>
                              <div className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                                {entry.subtitle}
                              </div>
                              <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 mt-0.5 truncate">
                                {entry.entryRef} · {entry.timestamp}
                                {entry.transactionRef && (
                                  <span className="text-[#059669] dark:text-[#10B981] font-semibold">
                                    {' '}
                                    · Tx: {entry.transactionRef}
                                  </span>
                                )}
                                {entry.rejectionReason && (
                                  <span className="text-[#E11D48] font-semibold">
                                    {' '}
                                    · {entry.rejectionReason}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {entry.status === 'paid' || entry.status === 'released' ? (
                            <span className="inline-flex items-center gap-1 text-[#059669] dark:text-[#10B981] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{entry.statusLabel}</span>
                            </span>
                          ) : entry.status === 'pending_approval' ? (
                            <span className="inline-flex items-center gap-1 text-[#4635F5] dark:text-[#818CF8] font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>{entry.statusLabel}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#E11D48] font-bold">
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{entry.statusLabel}</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={`text-sm font-black ${
                              entry.status === 'rejected'
                                ? 'text-[#059669] dark:text-[#10B981]'
                                : isCredit
                                ? 'text-[#059669] dark:text-[#10B981]'
                                : 'text-[#0E1015] dark:text-white'
                            }`}
                          >
                            {isCredit ? '+' : '−'}
                            {formatCurrency(entry.amount, currency)}
                          </div>
                          {entry.fee !== undefined && entry.status !== 'rejected' && (
                            <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
                              Fee {formatCurrency(entry.fee, currency)} · Net{' '}
                              {formatCurrency(entry.netAmount || 0, currency)}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Withdraw Funds Modal */}
      {withdrawModalOpen && canWithdraw && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Withdraw Escrow Wallet Funds"
          className="fixed inset-0 z-50 bg-[#0E1015]/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] font-bold">
                  //escrow_payout · MBITE WALLET
                </div>
                <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">Withdraw Available Funds</h3>
              </div>
              <button
                type="button"
                aria-label="Close withdraw modal"
                onClick={() => setWithdrawModalOpen(false)}
                className="p-1.5 rounded-full text-[#4B5563] dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#1B1F2E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWithdrawal} className="p-5 space-y-4 text-xs">
              <div className="rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-3.5 flex items-center justify-between">
                <span className="font-semibold text-[#4B5563] dark:text-slate-400">Available Balance</span>
                <span className="font-mono text-base font-black text-[#0E1015] dark:text-white tabular-nums">
                  {formatCurrency(walletSummary.availableForWithdrawal, currency)}
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="withdraw-rail-select" className="block font-bold text-[#0E1015] dark:text-slate-200">
                  Payout Rail
                </label>
                <select
                  id="withdraw-rail-select"
                  value={withdrawRail}
                  onChange={(e) => {
                    setWithdrawRail(e.target.value as MbitePayoutRailType);
                    setWithdrawError(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-semibold text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                >
                  {(
                    ['ngn_bank_transfer', 'mobile_money', 'usdt_usdc'] as MbitePayoutRailType[]
                  ).map((r) => {
                    const cfg = platformPayoutConfig.rails[r];
                    return (
                      <option key={r} value={r} disabled={!cfg.enabled}>
                        {cfg.label}
                        {!cfg.enabled ? ' (Disabled by Super Admin)' : ` · Min ${formatCurrency(cfg.minWithdrawal, currency)}`}
                      </option>
                    );
                  })}
                </select>
                <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                  Destination: {formatPayoutDestinationSummary(payoutDestination, withdrawRail)}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="withdraw-amount-input" className="font-bold text-[#0E1015] dark:text-slate-200">
                    Withdrawal Amount ({currency})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setWithdrawAmountInput(String(walletSummary.availableForWithdrawal))
                    }
                    className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8] hover:underline cursor-pointer"
                  >
                    Use Max
                  </button>
                </div>
                <input
                  id="withdraw-amount-input"
                  type="number"
                  min={1}
                  max={walletSummary.availableForWithdrawal}
                  value={withdrawAmountInput}
                  onChange={(e) => {
                    setWithdrawAmountInput(e.target.value);
                    if (withdrawError) setWithdrawError(null);
                  }}
                  placeholder="Enter amount"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono text-sm font-bold text-[#0E1015] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#4635F5]"
                />
              </div>

              <div className="rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-3.5 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between text-[#4B5563] dark:text-slate-400">
                  <span>Requested Amount</span>
                  <span className="tabular-nums">{formatCurrency(numericWithdrawAmount, currency)}</span>
                </div>
                <div className="flex justify-between text-[#4B5563] dark:text-slate-400">
                  <span>
                    Processing Fee (
                    {activeRailConfig.feeType === 'percent'
                      ? `${activeRailConfig.feeValue}%`
                      : 'Flat'}
                    )
                  </span>
                  <span className="tabular-nums">−{formatCurrency(feePreview.fee, currency)}</span>
                </div>
                <div className="flex justify-between font-black text-[#0E1015] dark:text-white border-t border-[#E5E7EB] dark:border-[#262938] pt-1.5 text-xs">
                  <span>Net Settlement Payout</span>
                  <span className="tabular-nums text-[#10B981]">{formatCurrency(feePreview.netAmount, currency)}</span>
                </div>
              </div>

              {withdrawError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] font-semibold"
                >
                  {withdrawError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWithdrawModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#4B5563] dark:text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-extrabold cursor-pointer"
                >
                  Submit Payout Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
