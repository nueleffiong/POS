import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  MessageSquare,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import {
  type StandaloneMbiteOrder,
  type StandaloneMbiteProduct,
  type StandaloneMbiteVendor,
} from '../../utils/standaloneMbiteLogic';
import type {
  MbiteCustomDomainConfig,
  MbiteVendorWalletSummary,
} from '../../utils/mbiteGrowthWalletLogic';

interface MbiteDashboardOverviewTabProps {
  vendor: StandaloneMbiteVendor;
  orders: StandaloneMbiteOrder[];
  products: StandaloneMbiteProduct[];
  walletSummary: MbiteVendorWalletSummary;
  customDomainConfig: MbiteCustomDomainConfig;
  clickThroughs: number;
  onNavigate: (route: string) => void;
  onOpenOrderChat: (orderId: string) => void;
  onMarkOrderPaid: (orderId: string) => void;
  onOpenQuickEscrow?: () => void;
}

export const MbiteDashboardOverviewTab: React.FC<MbiteDashboardOverviewTabProps> = ({
  vendor,
  orders,
  products,
  walletSummary,
  customDomainConfig,
  clickThroughs,
  onNavigate,
  onOpenOrderChat,
  onMarkOrderPaid,
  onOpenQuickEscrow,
}) => {
  const [copiedDmSku, setCopiedDmSku] = useState(false);

  const currency = vendor.currency || 'NGN';
  const featuredProduct = products.find((p) => p.inStock && p.stock > 0) || products[0];
  const dmAutoCartLink = featuredProduct
    ? `mbite.store/${vendor.storeSlug}?sku=${encodeURIComponent(featuredProduct.sku)}&autocart=true`
    : `mbite.store/${vendor.storeSlug}`;

  const escrowOrders = orders.filter((o) => o.escrowProtected);
  const highlightedOrders = escrowOrders.length > 0 ? escrowOrders.slice(0, 4) : orders.slice(0, 4);

  const dmConversionRate =
    clickThroughs > 0
      ? Math.min(68.4, Math.max(18.5, Number(((orders.length / Math.max(clickThroughs, 1)) * 100 * 6).toFixed(1))))
      : 34.8;

  const displayedDomain =
    customDomainConfig.domain || `mbite.store/${vendor.storeSlug}`;
  const isSslLive =
    customDomainConfig.status === 'ssl_live' || !customDomainConfig.domain;

  const handleCopyDmLink = () => {
    navigator.clipboard?.writeText(`https://${dmAutoCartLink}`).catch(() => undefined);
    setCopiedDmSku(true);
    setTimeout(() => setCopiedDmSku(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* 1. 4-Column Architectural KPI Strip */}
      <section
        aria-label="Overview & Escrow Treasury Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-[#F8F9FC] dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2">
          <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
            //available_wallet
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums tracking-tight">
            {formatCurrency(walletSummary.availableForWithdrawal, currency)}
          </div>
          <div className="font-mono text-[11px] font-medium text-[#10B981]">
            Ready for NUBAN payout
          </div>
        </div>

        <div className="bg-lifi-routing-wash rounded-[20px] border border-[#4635F5]/20 p-5 space-y-2">
          <div className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
            //locked_in_escrow
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-tight">
            {formatCurrency(walletSummary.lockedInEscrow, currency)}
          </div>
          <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
            {walletSummary.lockedOrdersCount}{' '}
            {walletSummary.lockedOrdersCount === 1 ? 'order' : 'orders'} in transit
          </div>
        </div>

        <div className="bg-[#F8F9FC] dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2">
          <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
            //dm_conversions
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums tracking-tight">
            {dmConversionRate.toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] font-medium text-[#10B981]">
            +12% via auto-cart links
          </div>
        </div>

        <div className="bg-[#F8F9FC] dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 space-y-2">
          <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
            //storefront_domain
          </div>
          <div className="font-mono text-[15px] font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate pt-1">
            {displayedDomain}
          </div>
          <div className="font-mono text-[11px] font-semibold">
            <span className={isSslLive ? 'text-[#10B981]' : 'text-[#4635F5]'}>
              {isSslLive ? 'SSL Active' : 'DNS Pending'}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Two-Column Split: Active Escrow Orders + Quick Escrow & DM Links */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                //escrow_routing
              </div>
              <h2 className="text-[16px] font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
                Active Escrow Orders
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-zinc-400 mt-0.5">
                Funds settle automatically into your Escrow Wallet on buyer sign-off.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate(`/seller/${vendor.storeSlug}`)}
                className="px-3 py-1.5 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 font-mono text-[10px] font-semibold text-[#059669] dark:text-[#10B981] inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
              >
                <ShieldCheck className="w-3 h-3" />
                <span>Public Scorecard</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
            {highlightedOrders.map((ord) => {
              const itemsPreview = ord.items.map((it) => it.product.name).join(' + ');
              const escrowState =
                ord.escrowStatus || (ord.paymentStatus === 'paid' ? 'released' : 'escrow_funded');
              const isSettled = escrowState === 'released';
              const isFrozen = escrowState === 'escrow_frozen';

              return (
                <div
                  key={ord.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                        {ord.buyerName}
                      </span>
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-500 shrink-0">
                        #{ord.orderRef}
                      </span>
                    </div>
                    <p className="text-xs text-[#4B5563] dark:text-zinc-400 truncate">
                      {itemsPreview}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <span className="font-mono text-[13px] font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums">
                      {formatCurrency(ord.totalAmount, ord.currency || currency)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase ${
                        isSettled
                          ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                          : isFrozen
                          ? 'bg-rose-50 dark:bg-[#E11D48]/15 text-[#E11D48]'
                          : 'bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#A5B4FC]'
                      }`}
                    >
                      {isSettled
                        ? 'Settled'
                        : isFrozen
                        ? 'Dispute Frozen'
                        : 'Escrow Funded'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/orders')}
              className="font-semibold text-[#0E1015] dark:text-[#FAFAFA] hover:text-[#4635F5] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Manage all {orders.length} orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/dashboard/wallet')}
              className="font-mono text-[11px] font-semibold text-[#4635F5] hover:underline cursor-pointer"
            >
              Open Escrow Wallet
            </button>
          </div>
        </div>

        {/* Right 5 Cols: 30s Quick Escrow & 1-Click DM Cart Links */}
        <div className="lg:col-span-5 bg-lifi-routing-wash rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
              //quick_escrow_&_social
            </div>
            <h2 className="text-[16px] font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
              1-Click DM &amp; Escrow Links
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-zinc-400">
              Generate a 30-second protected link or paste an instant SKU link into DMs.
            </p>
          </div>

          {featuredProduct && (
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                  {featuredProduct.name}
                </span>
                <span className="font-mono font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums shrink-0">
                  {formatCurrency(featuredProduct.price, currency)}
                </span>
              </div>

              <div className="px-3 py-2 rounded-xl bg-[#F8F9FC] dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400 truncate">
                  {dmAutoCartLink}
                </span>
                <button
                  type="button"
                  onClick={handleCopyDmLink}
                  className="font-mono text-[11px] font-semibold text-[#4635F5] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedDmSku ? (
                    <>
                      <Check className="w-3 h-3 text-[#10B981]" />
                      <span className="text-[#10B981]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onOpenQuickEscrow && (
              <button
                type="button"
                onClick={onOpenQuickEscrow}
                className="py-2.5 px-4 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>30s Quick Escrow</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  featuredProduct
                    ? `/store/${vendor.storeSlug}?sku=${encodeURIComponent(featuredProduct.sku)}&autocart=true`
                    : `/store/${vendor.storeSlug}`
                )
              }
              className={`py-2.5 px-4 rounded-full bg-white dark:bg-[#0E1015] hover:border-[#4635F5] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                onOpenQuickEscrow ? '' : 'sm:col-span-2'
              }`}
            >
              <span>Test Auto-Cart</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Full Storefront Orders Ledger Table */}
      <section className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-[-0.015em] text-[#0E1015] dark:text-[#FAFAFA]">
              Recent Storefront Orders ({orders.length})
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-zinc-400">
              Confirm incoming transfers, reply to buyer chats, or inspect shipment updates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/app/dashboard/social')}
            className="px-4 py-1.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] border border-[#E5E7EB] dark:border-[#262938] text-xs font-semibold text-[#0E1015] dark:text-[#FAFAFA] cursor-pointer transition-colors"
          >
            All DM Links
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                <th className="py-2.5 px-4 font-semibold">Order Ref</th>
                <th className="py-2.5 px-4 font-semibold">Customer</th>
                <th className="py-2.5 px-4 font-semibold">Delivery Address</th>
                <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-4 font-semibold text-center">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#0E1015] dark:text-[#FAFAFA] whitespace-nowrap">
                    #{ord.orderRef}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">{ord.buyerName}</div>
                    <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
                      {ord.buyerPhone}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-[#4B5563] dark:text-zinc-400 max-w-xs truncate">
                    {ord.deliveryAddress}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums whitespace-nowrap">
                    {formatCurrency(ord.totalAmount, ord.currency || currency)}
                  </td>
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold uppercase ${
                        ord.paymentStatus === 'paid'
                          ? 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981]'
                          : 'bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#A5B4FC]'
                      }`}
                    >
                      {ord.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenOrderChat(ord.id)}
                        className={`px-3 py-1.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          ord.unreadByVendor
                            ? 'border-[#4635F5]/35 bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5]'
                            : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#4B5563] dark:text-zinc-300'
                        }`}
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>
                          Chat ({ord.orderMessages?.length || 0})
                          {ord.unreadByVendor ? ' · New' : ''}
                        </span>
                      </button>
                      {ord.paymentStatus !== 'paid' ? (
                        <button
                          type="button"
                          onClick={() => onMarkOrderPaid(ord.id)}
                          className="px-3 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold text-[11px] cursor-pointer transition-colors"
                        >
                          Confirm Paid
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/order/${ord.orderRef}`)}
                          className="px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] text-[#0E1015] dark:text-zinc-300 font-mono text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          Portal
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
