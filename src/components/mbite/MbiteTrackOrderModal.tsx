import React, { useState } from 'react';
import {
  StandaloneMbiteOrder,
  findMbiteOrderByRefOrId,
} from '../../utils/standaloneMbiteLogic';
import { PackageSearch, X, ArrowRight, AlertCircle } from 'lucide-react';

interface MbiteTrackOrderModalProps {
  isOpen: boolean;
  orders: StandaloneMbiteOrder[];
  onClose: () => void;
  onNavigateToOrder: (orderRef: string) => void;
}

export const MbiteTrackOrderModal: React.FC<MbiteTrackOrderModalProps> = ({
  isOpen,
  orders,
  onClose,
  onNavigateToOrder,
}) => {
  const [orderInput, setOrderInput] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = findMbiteOrderByRefOrId(orders, orderInput);
    if (!matched) {
      setErrorText(
        'No Mbite order found with that reference. Check your WhatsApp receipt (e.g. MB-89402) and try again.'
      );
      return;
    }
    setErrorText(null);
    setOrderInput('');
    onClose();
    onNavigateToOrder(matched.orderRef);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Track Mbite Order"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <PackageSearch className="w-4 h-4" />
            </div>
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 font-bold block">
                Mbite Buyer Protection
              </span>
              <h2 className="text-sm font-extrabold">Track Your Order &amp; Escrow</h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close track order modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Enter your Mbite Order Reference ID from your WhatsApp checkout summary to inspect
            live shipment status, chat with the vendor, confirm delivery, or open an escrow dispute.
          </p>

          <div>
            <label htmlFor="mbite-track-order-input" className="block font-bold text-slate-800 mb-1.5">
              Order Number *
            </label>
            <input
              id="mbite-track-order-input"
              type="text"
              required
              autoFocus
              value={orderInput}
              onChange={(e) => {
                setOrderInput(e.target.value);
                if (errorText) setErrorText(null);
              }}
              placeholder="e.g. MB-89402 or #MB-89402"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 font-mono text-sm text-slate-900 uppercase"
            />
          </div>

          {errorText && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorText}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Track Order</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
