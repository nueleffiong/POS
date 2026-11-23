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
      className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] flex items-center justify-center text-[#09090B]">
              <PackageSearch className="w-4 h-4" />
            </div>
            <div>
              <span className="font-mono text-[10px] text-[#10B981] font-semibold block">
                [ MBITE ESCROW PORTAL ]
              </span>
              <h2 className="text-sm font-bold tracking-[-0.01em] text-[#09090B]">
                Track Your Order &amp; Escrow
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close track order modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-zinc-600 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="p-6 space-y-4 text-xs">
          <p className="text-zinc-600 leading-relaxed">
            Enter your Mbite Order Reference from your checkout receipt to inspect shipment status,
            chat with the vendor, confirm delivery, or open an escrow dispute.
          </p>

          <div>
            <label
              htmlFor="mbite-track-order-input"
              className="block font-semibold text-[#09090B] mb-1.5"
            >
              Order Reference *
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
              placeholder="e.g. MB-89402"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] font-mono text-sm text-[#09090B] uppercase"
            />
          </div>

          {errorText && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{errorText}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E4E4E7]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
