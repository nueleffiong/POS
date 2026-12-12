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
        'No Mbite order found with that reference. Check your WhatsApp receipt (e.g. MB-10001) and try again.'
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
      className="fixed inset-0 z-50 bg-[#0E1015]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#151823] rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-4 bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#4635F5] text-white flex items-center justify-center shrink-0">
              <PackageSearch className="w-4 h-4" />
            </div>
            <div>
              <span className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] font-semibold block">
                //order_tracking
              </span>
              <h2 className="text-sm font-bold tracking-[-0.01em] text-[#0E1015] dark:text-[#FAFAFA]">
                Track Order &amp; Escrow Vault
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close track order modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#4B5563] dark:text-zinc-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="p-6 space-y-4 text-xs">
          <p className="text-[#4B5563] dark:text-zinc-400 leading-relaxed">
            Enter your Mbite Order Reference from your checkout receipt to inspect shipment status,
            chat with the merchant, confirm delivery, or open an escrow dispute.
          </p>

          <div>
            <label
              htmlFor="mbite-track-order-input"
              className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1.5"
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
              placeholder="e.g. MB-10001"
              className="w-full px-4 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#0E1015] focus:outline-none focus:border-[#4635F5] font-mono text-sm text-[#0E1015] dark:text-[#FAFAFA] uppercase"
            />
          </div>

          {errorText && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 dark:bg-[#E11D48]/15 border border-rose-200 dark:border-[#E11D48]/30 text-[#E11D48] flex items-start gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E11D48]" />
              <span>{errorText}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:border-[#4635F5] text-[#4B5563] dark:text-zinc-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
