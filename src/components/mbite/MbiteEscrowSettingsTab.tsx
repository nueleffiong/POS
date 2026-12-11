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
        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            Escrow Vault Balance Held
          </span>
          <div className="font-mono text-2xl font-black text-[#4635F5] dark:text-[#818CF8] tabular-nums tracking-[-0.02em]">
            {formatCurrency(analytics.escrowHeldAmount, currency)}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            Awaiting buyer delivery confirmation ({analytics.escrowHeldCount} order
            {analytics.escrowHeldCount === 1 ? '' : 's'})
          </span>
        </div>

        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            Released Vault Payouts
          </span>
          <div className="font-mono text-2xl font-black text-[#10B981] tabular-nums tracking-[-0.02em]">
            {formatCurrency(analytics.escrowReleasedAmount, currency)}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            Safely settled into {vendor.bankDetails.bankName}
          </span>
        </div>

        <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-1">
          <span className="font-mono text-[10px] font-bold uppercase text-[#4B5563] dark:text-slate-400">
            Storefront Trust Seal
          </span>
          <div className="pt-1 flex items-center gap-2">
            {isEnabled ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 border border-[#A7F3D0] dark:border-[#10B981]/30 text-[#059669] dark:text-[#10B981] font-mono text-xs font-extrabold">
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                <span>Mbite Verified Secure</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400 font-mono text-xs font-bold">
                <Lock className="w-3.5 h-3.5" />
                <span>Escrow Disabled</span>
              </span>
            )}
          </div>
          <span className="text-[11px] text-[#4B5563] dark:text-slate-400 block">
            {isEnabled
              ? 'Badge visible on public storefront header'
              : 'Enable escrow below to show trust seal'}
          </span>
        </div>
      </div>

      {/* Escrow Activation & Configuration Panel */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E7EB] dark:border-[#262938] pb-5">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[11px] font-mono font-bold text-[#4635F5] dark:text-[#818CF8]">
              //escrow_vault · SECURE VAULT SETTLEMENT
            </div>
            <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
              Mbite Escrow Protection &amp; Verified Trust Badges
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 leading-relaxed">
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
              className={`px-4 py-2.5 rounded-full font-extrabold text-xs inline-flex items-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0 border ${
                isEnabled
                  ? 'bg-[#10B981] hover:bg-[#059669] border-[#10B981] text-white'
                  : 'bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isEnabled ? 'Escrow Protection Active' : 'Enable Escrow Protection'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStorefront}
              className="px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#0E1015] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Preview Badge</span>
            </button>
          </div>
        </div>

        {/* Escrow Rules Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-[18px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
            <div className="font-bold text-[#0E1015] dark:text-white">1. Buyer Opt-In (+1% Fee)</div>
            <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Shoppers check <em>&ldquo;Protect this order with Mbite Escrow (+1% vault fee)&rdquo;</em>{' '}
              inside your checkout bag before dispatching to WhatsApp.
            </p>
          </div>

          <div className="p-4 rounded-[18px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
            <div className="font-bold text-[#0E1015] dark:text-white">2. Vault Hold State</div>
            <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Escrow orders enter <span className="font-mono font-bold text-[#4635F5] dark:text-[#818CF8]">escrow_held</span>{' '}
              status in your Vault instead of immediate direct payout until courier delivery completes.
            </p>
          </div>

          <div className="p-4 rounded-[18px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-1.5">
            <div className="font-bold text-[#0E1015] dark:text-white">3. Delivery Release</div>
            <p className="text-[#4B5563] dark:text-slate-400 leading-relaxed">
              Click <strong>Confirm Delivery &amp; Release Funds</strong> once the buyer signs off to
              credit your settled payout balance instantly.
            </p>
          </div>
        </div>
      </div>

      {/* Live Orders Held in Escrow */}
      <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
              Active Orders Held in Mbite Escrow ({heldOrders.length})
            </h3>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Release vault funds upon buyer sign-off or courier waybill confirmation.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenOrdersHub}
            className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] dark:hover:bg-[#1B1F2E] text-xs font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Open Orders Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {heldOrders.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#4B5563] dark:text-slate-400">
            No orders are currently held in escrow. Buyers who opt into Mbite Escrow at checkout will
            appear here for delivery release.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-400 uppercase font-mono text-[10px] border-b border-[#E5E7EB] dark:border-[#262938]">
                  <th className="py-2.5 px-4">Order Ref</th>
                  <th className="py-2.5 px-4">Buyer</th>
                  <th className="py-2.5 px-4 text-right">Escrow Total</th>
                  <th className="py-2.5 px-4 text-right">1% Vault Fee</th>
                  <th className="py-2.5 px-4 text-center">Vault State</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
                {heldOrders.map((ord) => {
                  const orderCurrency = ord.currency || currency;
                  const isDisputed = ord.escrowStatus === 'disputed';
                  return (
                    <tr key={ord.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60">
                      <td className="py-3 px-4 font-mono font-bold text-[#0E1015] dark:text-white whitespace-nowrap">
                        #{ord.orderRef}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#0E1015] dark:text-white">{ord.buyerName}</div>
                        <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">{ord.buyerPhone}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-extrabold text-[#0E1015] dark:text-white tabular-nums whitespace-nowrap">
                        {formatCurrency(ord.totalAmount, orderCurrency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[#4B5563] dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatCurrency(ord.escrowFee || 0, orderCurrency)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isDisputed ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] font-mono text-[10px] font-bold uppercase">
                            <AlertTriangle className="w-3 h-3" />
                            <span>DISPUTE FLAGGED</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/15 border border-[#C7D2FE] dark:border-[#4635F5]/30 text-[#4635F5] dark:text-[#818CF8] font-mono text-[10px] font-bold uppercase">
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
                              className="px-3 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#0E1015] dark:text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>
                                Chat ({ord.orderMessages?.length || 0})
                                {ord.unreadByVendor ? ' · New' : ''}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onReleaseEscrowFunds(ord.id)}
                            className="px-3.5 py-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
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
