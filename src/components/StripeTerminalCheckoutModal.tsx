import React, { useState } from 'react';
import { Wifi, X, CreditCard, Smartphone, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { CardPaymentMeta, StripeTerminalBranchConfig } from '../types/paysync';
import { stripeTerminalAdapter } from '../services/stripeTerminalAdapter';
import { formatMoney } from '../utils/formatMoney';

interface StripeTerminalCheckoutModalProps {
  open: boolean;
  amount: number;
  currencyCode: string;
  config: StripeTerminalBranchConfig;
  description: string;
  onApproved: (meta: CardPaymentMeta) => void;
  onCancel: () => void;
}

export const StripeTerminalCheckoutModal: React.FC<StripeTerminalCheckoutModalProps> = ({
  open,
  amount,
  currencyCode,
  config,
  description,
  onApproved,
  onCancel,
}) => {
  const [processing, setProcessing] = useState(false);
  const [declinedMsg, setDeclinedMsg] = useState<string | null>(null);
  const [approvedMeta, setApprovedMeta] = useState<CardPaymentMeta | null>(null);

  if (!open) return null;

  const readerLabel = config.pairedReader?.label || 'Tap to Pay on Phone (NFC)';
  const isSimulator = config.mode !== 'live_backend';

  const runCharge = async (
    outcome?: 'approve_visa_tap' | 'approve_apple_pay_mc' | 'decline'
  ) => {
    setProcessing(true);
    setDeclinedMsg(null);
    const result = await stripeTerminalAdapter.processPayment(
      {
        amount,
        currencyCode,
        description,
        config,
      },
      outcome ? { outcome } : undefined
    );
    setProcessing(false);

    if (!result.ok || !result.meta) {
      setDeclinedMsg(result.error || 'Card payment declined. Ask customer to try again.');
      return;
    }

    setApprovedMeta(result.meta);
    setTimeout(() => {
      onApproved(result.meta!);
      setApprovedMeta(null);
      setDeclinedMsg(null);
    }, 350);
  };

  return (
    <div
      data-testid="stripe-terminal-checkout-modal"
      className="fixed inset-0 z-[70] bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-white border border-[#E4E4E7] rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#10B981]" />
            <span className="text-xs font-bold text-[#09090B]">Waiting for Tap or Card</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDeclinedMsg(null);
              setApprovedMeta(null);
              onCancel();
            }}
            className="p-1 rounded-lg text-zinc-500 hover:bg-[#F7F7F5] cursor-pointer"
            aria-label="Cancel card checkout"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Center Terminal Stage */}
        <div className="p-6 text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#2563EB]/10 border border-[#2563EB]/25 flex items-center justify-center relative">
            {approvedMeta ? (
              <CheckCircle2 className="w-8 h-8 text-[#10B981]" />
            ) : (
              <>
                <span className="absolute inset-0 rounded-2xl border-2 border-[#2563EB]/30 animate-ping" />
                <Wifi className="w-8 h-8 text-[#2563EB] rotate-90 relative z-10" />
              </>
            )}
          </div>

          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Amount to Collect
            </div>
            <div
              dir="ltr"
              data-testid="stripe-modal-amount"
              className="text-3xl font-extrabold font-mono text-[#09090B] tabular-nums mt-1"
            >
              {formatMoney(amount, currencyCode)}
            </div>
            <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-[11px] font-semibold text-zinc-700">
              <Smartphone className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{readerLabel}</span>
            </div>
          </div>

          {approvedMeta && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-bold text-[#059669]">
              Approved · {approvedMeta.cardBrand} •••• {approvedMeta.last4} · Auth{' '}
              <span className="font-mono">{approvedMeta.authCode}</span>
            </div>
          )}

          {declinedMsg && (
            <div
              data-testid="stripe-declined-banner"
              className="px-3.5 py-2.5 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48] flex items-start gap-2 text-start"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{declinedMsg}</span>
            </div>
          )}

          {/* Action Controls */}
          {isSimulator ? (
            <div className="space-y-2 pt-2">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-zinc-400">
                Demo Simulator Actions
              </div>
              <button
                type="button"
                disabled={processing || Boolean(approvedMeta)}
                onClick={() => runCharge('approve_visa_tap')}
                data-testid="stripe-sim-approve-visa"
                className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4 text-[#10B981]" />
                <span>Approve Tap (Visa ••4242)</span>
              </button>
              <button
                type="button"
                disabled={processing || Boolean(approvedMeta)}
                onClick={() => runCharge('approve_apple_pay_mc')}
                data-testid="stripe-sim-approve-apple-pay"
                className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Approve Apple Pay (MC ••8819)</span>
              </button>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={processing || Boolean(approvedMeta)}
                  onClick={() => runCharge('decline')}
                  data-testid="stripe-sim-decline"
                  className="py-2 px-3 rounded-xl border border-[#E11D48]/30 bg-white hover:bg-[#E11D48]/[0.04] text-[#E11D48] text-xs font-bold transition-colors cursor-pointer"
                >
                  Simulate Declined Card
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={onCancel}
                  className="py-2 px-3 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={processing || Boolean(approvedMeta)}
                onClick={() => runCharge()}
                data-testid="stripe-live-collect-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${processing ? 'animate-spin' : ''}`} />
                <span>{processing ? 'Waiting for Reader...' : 'Send Amount to Paired Reader'}</span>
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={onCancel}
                className="w-full py-2 px-4 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
