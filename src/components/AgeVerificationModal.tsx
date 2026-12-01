import React from 'react';
import { ShieldAlert, Check, Trash2, X } from 'lucide-react';
import type { Product } from '../types/paysync';
import { calculateAgeCutoffDate } from '../utils/globalCommercialLogic';

interface AgeVerificationModalProps {
  open: boolean;
  minAgeRequired: number;
  restrictedProducts: Product[];
  onConfirmAge: () => void;
  onRemoveRestrictedItems: () => void;
  onCancel: () => void;
}

export const AgeVerificationModal: React.FC<AgeVerificationModalProps> = ({
  open,
  minAgeRequired,
  restrictedProducts,
  onConfirmAge,
  onRemoveRestrictedItems,
  onCancel,
}) => {
  if (!open) return null;

  const cutoff = calculateAgeCutoffDate(minAgeRequired);

  return (
    <div
      data-testid="age-verification-modal"
      className="fixed inset-0 z-[75] bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white border border-[#E4E4E7] rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
            <span className="text-sm font-bold text-[#09090B]">
              Verify Customer Age ({cutoff.minAge}+)
            </span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-zinc-500 hover:bg-[#F7F7F5] cursor-pointer"
            aria-label="Close age verification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-center space-y-1">
            <div className="text-xs font-semibold text-zinc-600">
              Check valid photo ID before completing this sale
            </div>
            <div className="text-xs text-zinc-500">Customer must be born on or before</div>
            <div
              data-testid="age-cutoff-date"
              className="text-2xl font-extrabold font-mono text-[#09090B] tracking-tight pt-0.5"
            >
              {cutoff.displayDate}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Age-Restricted Items in Cart ({restrictedProducts.length})
            </div>
            <div className="max-h-32 overflow-y-auto divide-y divide-[#E4E4E7] border border-[#E4E4E7] rounded-xl bg-white">
              {restrictedProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-[#09090B] truncate">{prod.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-[#E11D48]/10 text-[#E11D48] font-mono text-[10px] font-bold shrink-0">
                    {prod.minAgeRequired || cutoff.minAge}+ ID
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={onConfirmAge}
              data-testid="age-confirm-btn"
              className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 text-[#10B981]" />
              <span>ID Checked — Confirm Age ✓</span>
            </button>
            <button
              type="button"
              onClick={onRemoveRestrictedItems}
              data-testid="age-remove-restricted-btn"
              className="w-full py-2.5 px-4 rounded-xl border border-[#E11D48]/40 bg-white hover:bg-[#E11D48]/[0.05] text-[#E11D48] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove Restricted Items</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
