import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Landmark,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import type { MbiteSellerEscrowScorecard } from '../../utils/mbiteStorefrontPlatformLogic';

interface MbiteSellerScorecardPageProps {
  scorecard: MbiteSellerEscrowScorecard;
  onNavigateToStore: (slug: string) => void;
  onStartEscrowDeal?: () => void;
}

export const MbiteSellerScorecardPage: React.FC<MbiteSellerScorecardPageProps> = ({
  scorecard,
  onNavigateToStore,
  onStartEscrowDeal,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyShareLink = () => {
    navigator.clipboard?.writeText(scorecard.shareableUrl).catch(() => undefined);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div
      data-testid="seller-escrow-scorecard-page"
      className="min-h-screen bg-lifi-wash text-[#0E1015] dark:text-[#FAFAFA] pb-16"
    >
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0E1015]/95 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#262938]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigateToStore(scorecard.vendorSlug)}
              className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#151823] flex items-center justify-center cursor-pointer shrink-0 hover:border-[#4635F5]"
              aria-label="Back to Storefront"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-sm truncate">{scorecard.storeName}</span>
              <span className="text-[#4B5563]" aria-hidden="true">
                /
              </span>
              <span className="font-mono text-xs text-[#10B981] font-semibold whitespace-nowrap">
                //verified_scorecard
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:border-[#4635F5]"
            >
              {copiedUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#4B5563]" />
                  <span>Copy Scorecard</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigateToStore(scorecard.vendorSlug)}
              className="px-4 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Shop Store</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {/* Identity Header Card */}
        <section className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 space-y-6 shadow-[0_8px_28px_rgba(70,53,245,0.05)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#4635F5] text-white font-mono text-sm font-bold flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
                  <span>mbite.store/seller/{scorecard.vendorSlug}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#10B981] font-semibold">
                    {scorecard.kycVerified ? 'Identity Verified' : 'Verification Pending'}
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0E1015] dark:text-[#FAFAFA]">
                  {scorecard.storeName}
                </h1>
                <p className="text-xs sm:text-sm text-[#4B5563] dark:text-zinc-400 leading-relaxed max-w-xl">
                  {scorecard.tagline}
                </p>
              </div>
            </div>

            {onStartEscrowDeal && (
              <button
                type="button"
                onClick={onStartEscrowDeal}
                className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Open Protected Escrow Deal</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-5 border-t border-[#E5E7EB] dark:border-[#262938]">
            <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center gap-3">
              <BadgeCheck
                className={`w-5 h-5 shrink-0 ${
                  scorecard.kycVerified ? 'text-[#10B981]' : 'text-[#4B5563]'
                }`}
              />
              <div>
                <div className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA]">
                  {scorecard.kycVerified
                    ? `Identity Verified (${scorecard.kycTypeLabel})`
                    : 'KYC Under Review'}
                </div>
                <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                  Merchant profile matched
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center gap-3">
              <Landmark
                className={`w-5 h-5 shrink-0 ${
                  scorecard.payoutBankVerified ? 'text-[#10B981]' : 'text-[#4B5563]'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA]">
                  {scorecard.payoutBankVerified
                    ? 'Payout Bank Verified'
                    : 'Payout Bank Pending'}
                </div>
                <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400 truncate">
                  {scorecard.payoutDestinationLabel}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center gap-3">
              <Wallet
                className={`w-5 h-5 shrink-0 ${
                  scorecard.internationalPayoutVerified ? 'text-[#4635F5]' : 'text-[#4B5563]'
                }`}
              />
              <div>
                <div className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA]">
                  {scorecard.internationalPayoutVerified
                    ? 'USD & Stablecoin Ready'
                    : 'NGN Domestic Rails'}
                </div>
                <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                  {scorecard.internationalPayoutVerified
                    ? 'USDC Base & USDT TRC-20 active'
                    : 'NIBSS instant settlement'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Quantitative Scorecard Metrics */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
              //completed_deals
            </div>
            <div className="font-mono text-3xl font-extrabold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums">
              {scorecard.completedEscrowDeals}
            </div>
            <div className="font-mono text-[11px] text-[#10B981]">
              {scorecard.activeEscrowDeals} active deal(s) in vault
            </div>
          </div>

          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
              //on_time_dispatch
            </div>
            <div className="font-mono text-3xl font-extrabold text-[#4635F5] dark:text-[#818CF8] tabular-nums">
              {scorecard.onTimeDispatchRatePercent.toFixed(1)}%
            </div>
            <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
              Verified courier &amp; vault handoff
            </div>
          </div>

          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
              //dispute_free_rate
            </div>
            <div className="font-mono text-3xl font-extrabold text-[#10B981] tabular-nums">
              {scorecard.disputeFreeRatePercent.toFixed(1)}%
            </div>
            <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
              Clean buyer inspection releases
            </div>
          </div>

          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
              //median_pin_release
            </div>
            <div className="font-mono text-3xl font-extrabold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums inline-flex items-center gap-1.5">
              <Clock className="w-5 h-5 text-[#4635F5]" />
              <span>{scorecard.averageReleaseHours}h</span>
            </div>
            <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
              From funding to buyer sign-off
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
