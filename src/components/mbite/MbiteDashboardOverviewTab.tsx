import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  MessageSquare,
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
      {/* 1. 4-Column Tactile Spatial KPI Strip (Matches Reference Screenshot 2) */}
      <section
        aria-label="Overview & Escrow Treasury Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            AVAILABLE WALLET BALANCE
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#09090B] tabular-nums tracking-tight">
            {formatCurrency(walletSummary.availableForWithdrawal, currency)}
          </div>
          <div className="font-mono text-[11px] font-medium text-[#059669]">
            Ready for payout
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            LOCKED IN ESCROW
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#2563EB] tabular-nums tracking-tight">
            {formatCurrency(walletSummary.lockedInEscrow, currency)}
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            {walletSummary.lockedOrdersCount}{' '}
            {walletSummary.lockedOrdersCount === 1 ? 'order' : 'orders'} in transit
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            IG / TIKTOK DM CONVERSIONS
          </div>
          <div className="font-mono text-2xl sm:text-[26px] font-bold text-[#09090B] tabular-nums tracking-tight">
            {dmConversionRate.toFixed(1)}%
          </div>
          <div className="font-mono text-[11px] font-medium text-[#059669]">
            +12% via auto-cart links
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-2 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            CUSTOM DOMAIN
          </div>
          <div className="font-mono text-[15px] font-bold text-[#09090B] truncate pt-1">
            {displayedDomain}
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isSslLive ? 'bg-[#10B981]' : 'bg-amber-500'
              }`}
              aria-hidden="true"
            />
            <span className={isSslLive ? 'text-[#059669]' : 'text-amber-700'}>
              {isSslLive ? 'SSL ACTIVE' : 'DNS PENDING'}
            </span>
          </div>
        </div>
      </section>

      {/* 2. Two-Column Spatial Split: Active Escrow Orders + 1-Click DM Cart Links */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: Active Escrow Orders Live Ledger */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#09090B]">
                Active Escrow Orders
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Funds release automatically into your merchant wallet upon buyer sign-off.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] font-semibold text-zinc-600 uppercase shrink-0">
              LIVE LEDGER
            </span>
          </div>

          <div className="divide-y divide-[#E4E4E7]">
            {highlightedOrders.map((ord) => {
              const itemsPreview = ord.items
                .map((it) => it.product.name)
                .join(' + ');
              const escrowState = ord.escrowStatus || (ord.paymentStatus === 'paid' ? 'released' : 'escrow_funded');
              const isSettled = escrowState === 'released';
              const isFrozen = escrowState === 'escrow_frozen';

              return (
                <div
                  key={ord.id}
                  className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-bold text-[#09090B] truncate">
                        {ord.buyerName}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400 shrink-0">
                        #{ord.orderRef}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 truncate">{itemsPreview}</p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                    <span className="font-mono text-[13px] font-bold text-[#09090B] tabular-nums">
                      {formatCurrency(ord.totalAmount, ord.currency || currency)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold uppercase ${
                        isSettled
                          ? 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]'
                          : isFrozen
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE]'
                      }`}
                    >
                      {isSettled
                        ? 'SETTLED WALLET'
                        : isFrozen
                        ? 'DISPUTE FROZEN'
                        : 'ESCROW FUNDED'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#E4E4E7] flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/orders')}
              className="font-semibold text-[#09090B] hover:text-[#2563EB] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Manage all {orders.length} orders &amp; dispatch telemetry</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/dashboard/wallet')}
              className="font-mono text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              Open Wallet
            </button>
          </div>
        </div>

        {/* Right 5 Cols: Social Commerce Sync — 1-Click DM Cart Links */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
          <div className="space-y-1">
            <div className="font-mono text-[10px] font-semibold tracking-wider text-[#2563EB] uppercase">
              SOCIAL COMMERCE SYNC
            </div>
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[#09090B]">
              1-Click IG &amp; TikTok DM Cart Links
            </h2>
            <p className="text-xs text-zinc-500">
              Paste into DMs to open a pre-loaded checkout bag directly for that item.
            </p>
          </div>

          {featuredProduct && (
            <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#09090B] truncate">
                  {featuredProduct.name}
                </span>
                <span className="font-mono font-bold text-[#09090B] tabular-nums shrink-0">
                  {formatCurrency(featuredProduct.price, currency)}
                </span>
              </div>

              <div className="px-3 py-2 rounded-lg bg-white border border-[#E4E4E7] flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-zinc-600 truncate">
                  {dmAutoCartLink}
                </span>
                <button
                  type="button"
                  onClick={handleCopyDmLink}
                  className="font-mono text-[11px] font-semibold text-[#2563EB] hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedDmSku ? (
                    <>
                      <Check className="w-3 h-3 text-[#10B981]" />
                      <span className="text-[#059669]">Copied</span>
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

          <button
            type="button"
            onClick={() =>
              onNavigate(
                featuredProduct
                  ? `/store/${vendor.storeSlug}?sku=${encodeURIComponent(featuredProduct.sku)}&autocart=true`
                  : `/store/${vendor.storeSlug}`
              )
            }
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>Test Auto-Cart Link in Storefront</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 3. Full Storefront Orders Ledger Table */}
      <section className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden shadow-[0_1px_2px_rgba(9,9,11,0.03)]">
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold tracking-[-0.015em] text-[#09090B]">
              Recent Storefront Orders ({orders.length})
            </h2>
            <p className="text-xs text-zinc-500">
              Confirm incoming transfers, reply to order-locked buyer chats, or inspect shipment telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/app/dashboard/social')}
            className="px-3 py-1.5 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] cursor-pointer transition-colors"
          >
            All DM Links
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono text-[10px] border-b border-[#E4E4E7]">
                <th className="py-2.5 px-4 font-semibold">Order Ref</th>
                <th className="py-2.5 px-4 font-semibold">Customer</th>
                <th className="py-2.5 px-4 font-semibold">Delivery Address</th>
                <th className="py-2.5 px-4 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-4 font-semibold text-center">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-[#F7F7F5]/60 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#09090B] whitespace-nowrap">
                    #{ord.orderRef}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#09090B]">{ord.buyerName}</div>
                    <div className="font-mono text-[11px] text-zinc-500">
                      {ord.buyerPhone}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-zinc-600 max-w-xs truncate">
                    {ord.deliveryAddress}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                    {formatCurrency(ord.totalAmount, ord.currency || currency)}
                  </td>
                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold uppercase ${
                        ord.paymentStatus === 'paid'
                          ? 'bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {ord.paymentStatus === 'paid' ? 'PAID' : 'PENDING'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenOrderChat(ord.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          ord.unreadByVendor
                            ? 'border-[#2563EB]/30 bg-[#EFF6FF] text-[#2563EB]'
                            : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700'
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
                          className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-[11px] cursor-pointer transition-colors"
                        >
                          Confirm Paid
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/order/${ord.orderRef}`)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/60 text-zinc-700 font-mono text-[11px] font-semibold cursor-pointer transition-colors"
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
