import React, { useState } from 'react';
import { X, UserPlus, AlertCircle, CheckCircle2 } from 'lucide-react';
import { usePaySync } from '../../context/PaySyncContext';
import { CustomerDebt } from '../../types/paysync';
import { buildManualCustomerDebt } from '../../utils/mbiteUpgradesLogic';
import { formatCurrency } from '../../utils/paymentAdapters';

interface AddManualDebtorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: (debt: CustomerDebt) => void;
}

export const AddManualDebtorDrawer: React.FC<AddManualDebtorDrawerProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const { addCustomerDebt, activeCurrency } = usePaySync();

  const defaultDue = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [amountOwed, setAmountOwed] = useState('');
  const [amountPaid, setAmountPaid] = useState('0');
  const [dueDate, setDueDate] = useState(defaultDue);
  const [invoiceRef, setInvoiceRef] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const numericOwed = Math.max(0, Number(amountOwed) || 0);
  const numericPaid = Math.min(numericOwed, Math.max(0, Number(amountPaid) || 0));
  const liveBalance = Math.max(0, numericOwed - numericPaid);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = buildManualCustomerDebt({
      customerName,
      phone,
      amountOwed: numericOwed,
      amountPaid: numericPaid,
      dueDate,
      invoiceRef,
      notes,
    });
    if (!res.valid || !res.debt) {
      setErrorMsg(res.error || 'Please check required debtor fields.');
      return;
    }

    addCustomerDebt(res.debt);
    setErrorMsg(null);
    setCustomerName('');
    setPhone('');
    setAmountOwed('');
    setAmountPaid('0');
    setDueDate(defaultDue);
    setInvoiceRef('');
    setNotes('');
    onCreated?.(res.debt);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-[#09090B]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Add Debtor Manually"
    >
      <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#09090B] text-white flex items-center justify-center">
              <UserPlus className="w-4 h-4 text-[#10B981]" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-[#09090B]">
                Add Debtor Manually
              </h3>
              <p className="font-mono text-[10px] uppercase text-zinc-500">
                AGENT 3 · CREDIT RECOVERY LEDGER
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Add Debtor Drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Form */}
        <form onSubmit={handleSubmit} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-[#E11D48] flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="manual-debtor-name"
              className="block font-semibold text-[#09090B] mb-1.5"
            >
              Debtor Full Name *
            </label>
            <input
              id="manual-debtor-name"
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Chidi Obi Trading Enterprises"
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="manual-debtor-phone"
              className="block font-semibold text-[#09090B] mb-1.5"
            >
              Phone / WhatsApp Number *
            </label>
            <input
              id="manual-debtor-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +234 803 555 1234"
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="manual-debtor-owed"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Amount Owed ({activeCurrency}) *
              </label>
              <input
                id="manual-debtor-owed"
                type="number"
                min="1"
                step="any"
                required
                value={amountOwed}
                onChange={(e) => setAmountOwed(e.target.value)}
                placeholder="150000"
                className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono font-bold text-[#09090B] tabular-nums focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-debtor-paid"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Amount Paid So Far
              </label>
              <input
                id="manual-debtor-paid"
                type="number"
                min="0"
                step="any"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono text-[#09090B] tabular-nums focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {/* Live Computed Balance Pill */}
          <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase text-zinc-500">
              COMPUTED BALANCE DUE
            </span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                liveBalance > 0 ? 'text-[#E11D48]' : 'text-[#10B981]'
              }`}
            >
              {formatCurrency(liveBalance, activeCurrency)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="manual-debtor-due"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Due Date *
              </label>
              <input
                id="manual-debtor-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-debtor-ref"
                className="block font-semibold text-[#09090B] mb-1.5"
              >
                Invoice Reference
              </label>
              <input
                id="manual-debtor-ref"
                type="text"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                placeholder="INV-CR-204"
                className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs font-mono uppercase text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-debtor-notes"
              className="block font-semibold text-[#09090B] mb-1.5"
            >
              Items / Invoice Reference &amp; Notes
            </label>
            <textarea
              id="manual-debtor-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. 5 cartons Golden Penny Pasta + 2 drums Kings Oil taken on 7-day credit"
              className="w-full px-3 py-2.5 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none resize-none"
            />
          </div>

          <div className="pt-4 border-t border-[#E4E4E7] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Save Debtor Account</span>
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
};
