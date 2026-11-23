import React from 'react';
import {
  StandaloneMbiteOrder,
  StandaloneMbiteVendor,
  StandaloneMbiteAnalytics,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import { ShieldCheck, Lock, CheckCircle2, ArrowRight, ExternalLink, AlertTriangle, MessageSquare } from 'lucide-react';

interface MbiteEscrowSettingsTabProps {
  vendor: StandaloneMbiteVendor;
  analytics: StandaloneMbiteAnalytics;
  escrowOrders: StandaloneMbiteOrder[];
  onToggleEscrowEnabled: (nextValue: boolean) => void;
  onReleaseEscrowFunds: (orderId: string) => void;
  onOpenStorefront: () => void;
  onOpenOrdersHub: () => void;
  onOpenOrderChat?: (orderId: string) => void;
}

export const MbiteEscrowSettingsTab: React.FC<MbiteEscrowSettingsTabProps> = ({
  vendor,
  analytics,
  escrowOrders,
  onToggleEscrowEnabled,
  onReleaseEscrowFunds,
  onOpenStorefront,
  onOpenOrdersHub,
  onOpenOrderChat,
}) => {
  const isEnabled = vendor.escrowEnabled ?? true;
  const currency = vendor.currency || 'NGN';
  const heldOrders = escrowOrders.filter((o) => o.paymentStatus === 'escrow_held');

  return (
    <section aria-label="Mbite Escrow Protection Settings" className="space-y-6">
      {/* Escrow Vault Summary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <span className="text-[11px] font-bold uppercase text-zinc-500">
            Escrow Vault Balance Held
          </span>
          <div className="font-mono text-2xl font-black text-[#09090B] tabular-nums">
            {formatCurrency(analytics.escrowHeldAmount, currency)}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            Awaiting buyer delivery confirmation ({analytics.escrowHeldCount} order
            {analytics.escrowHeldCount === 1 ? '' : 's'})
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <span className="text-[11px] font-bold uppercase text-zinc-500">
            Released Vault Payouts
          </span>
          <div className="font-mono text-2xl font-black text-emerald-700 tabular-nums">
            {formatCurrency(analytics.escrowReleasedAmount, currency)}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            Safely settled into {vendor.bankDetails.bankName}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-1">
          <span className="text-[11px] font-bold uppercase text-zinc-500">
            Storefront Trust Seal
          </span>
          <div className="pt-1 flex items-center gap-2">
            {isEnabled ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-xs font-extrabold">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Mbite Verified Secure</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] text-zinc-600 font-mono text-xs font-bold">
                <Lock className="w-3.5 h-3.5" />
                <span>Escrow Disabled</span>
              </span>
            )}
          </div>
          <span className="text-[11px] text-zinc-500 block">
            {isEnabled
              ? 'Badge visible on public storefront header'
              : 'Enable escrow below to show trust seal'}
          </span>
        </div>
      </div>

      {/* Escrow Activation & Configuration Panel */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E7] pb-5">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[11px] font-mono font-bold uppercase text-emerald-700">
              SECURE VAULT SETTLEMENT
            </div>
            <h2 className="text-base font-extrabold text-[#09090B]">
              Mbite Escrow Protection &amp; Verified Trust Badges
            </h2>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Give social media buyers extra confidence on first-time orders. When enabled, your
              public storefront displays the <strong>Mbite Verified Secure</strong> badge and buyers
              can opt into escrow protection at checkout for a flat <strong>+1% vault fee</strong>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              role="switch"
              aria-checked={isEnabled}
              aria-label="Toggle Mbite Escrow Protection"
              onClick={() => onToggleEscrowEnabled(!isEnabled)}
              className={`px-4 py-2.5 rounded-xl font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0 border ${
                isEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-[#F7F7F5] hover:bg-[#F4F4F5] border-[#E4E4E7] text-zinc-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isEnabled ? 'Escrow Protection Active' : 'Enable Escrow Protection'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStorefront}
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-[#F4F4F5] text-zinc-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Badge</span>
            </button>
          </div>
        </div>

        {/* Escrow Rules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5">
            <div className="font-bold text-[#09090B]">1. Buyer Opt-In (+1% Fee)</div>
            <p className="text-zinc-600 leading-relaxed">
              Shoppers check <em>&ldquo;Protect this order with Mbite Escrow (+1% vault fee)&rdquo;</em>{' '}
              inside your checkout bag before dispatching to WhatsApp.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5">
            <div className="font-bold text-[#09090B]">2. Vault Hold State</div>
            <p className="text-zinc-600 leading-relaxed">
              Escrow orders enter <span className="font-mono font-bold text-zinc-800">escrow_held</span>{' '}
              status in your Vault instead of immediate direct payout until courier delivery completes.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5">
            <div className="font-bold text-[#09090B]">3. Delivery Release</div>
            <p className="text-zinc-600 leading-relaxed">
              Click <strong>Confirm Delivery &amp; Release Funds</strong> once the buyer signs off to
              credit your settled payout balance instantly.
            </p>
          </div>
        </div>
      </div>

      {/* Live Orders Held in Escrow */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#09090B]">
              Active Orders Held in Mbite Escrow ({heldOrders.length})
            </h3>
            <p className="text-xs text-zinc-500">
              Release vault funds upon buyer sign-off or courier waybill confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOrdersHub}
            className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-[#F4F4F5] text-xs font-bold text-zinc-700 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Orders Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {heldOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No orders are currently held in escrow. Buyers who opt into Mbite Escrow at checkout will
            appear here for delivery release.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-mono text-[10px] border-b border-[#E4E4E7]">
                  <th className="py-2.5 px-4">Order Ref</th>
                  <th className="py-2.5 px-4">Buyer</th>
                  <th className="py-2.5 px-4 text-right">Escrow Total</th>
                  <th className="py-2.5 px-4 text-right">1% Vault Fee</th>
                  <th className="py-2.5 px-4 text-center">Vault State</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {heldOrders.map((ord) => {
                  const orderCurrency = ord.currency || currency;
                  const isDisputed = ord.escrowStatus === 'disputed';
                  return (
                    <tr key={ord.id} className="hover:bg-[#F7F7F5]">
                      <td className="py-3 px-4 font-mono font-bold text-[#09090B] whitespace-nowrap">
                        #{ord.orderRef}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#09090B]">{ord.buyerName}</div>
                        <div className="font-mono text-[11px] text-zinc-500">{ord.buyerPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-[#09090B] tabular-nums whitespace-nowrap">
                        {formatCurrency(ord.totalAmount, orderCurrency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-zinc-600 tabular-nums whitespace-nowrap">
                        {formatCurrency(ord.escrowFee || 0, orderCurrency)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isDisputed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[10px] font-bold uppercase">
                            <AlertTriangle className="w-3 h-3" />
                            <span>DISPUTE FLAGGED</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-mono text-[10px] font-bold uppercase">
                            <Lock className="w-3 h-3" />
                            <span>ESCROW_HELD</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {onOpenOrderChat && (
                            <button
                              type="button"
                              onClick={() => onOpenOrderChat(ord.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F4F4F5] text-zinc-800 font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                              <span>
                                Chat ({ord.orderMessages?.length || 0})
                                {ord.unreadByVendor ? ' · New' : ''}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onReleaseEscrowFunds(ord.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm Delivery &amp; Release Funds</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
