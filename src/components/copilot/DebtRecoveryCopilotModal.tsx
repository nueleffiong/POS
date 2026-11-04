import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  getDebtAgingBuckets,
  generateDebtReminderMessage,
} from '../../utils/aiCopilotLogic';
import { CustomerDebt } from '../../types/paysync';
import {
  MessageSquare,
  Clock,
  Send,
  Copy,
  Check,
  ShieldCheck,
  X,
  CreditCard,
  Building2,
  AlertOctagon,
  Sparkles,
} from 'lucide-react';
import { formatNaira } from '../../utils/reconciliation';

export const DebtRecoveryCopilotModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  targetDebt?: CustomerDebt | null;
}> = ({ isOpen, onClose, targetDebt = null }) => {
  const { customerDebts, currentTenant, recordDebtRepayment } = usePaySync();
  const { buckets, totalOutstanding, overdueCount } = getDebtAgingBuckets(customerDebts);

  const [activeDebt, setActiveDebt] = useState<CustomerDebt | null>(
    targetDebt || (customerDebts.length > 0 ? customerDebts[0] : null)
  );
  const [tone, setTone] = useState<'friendly' | 'formal' | 'urgent'>('friendly');
  const [copied, setCopied] = useState(false);
  const [repaymentSimulated, setRepaymentSimulated] = useState(false);

  if (!isOpen) return null;

  const currentSelected = activeDebt || customerDebts[0];

  const reminderText = currentSelected
    ? generateDebtReminderMessage(
        currentSelected,
        currentTenant.businessName,
        '8093829104',
        'Moniepoint MFB',
        tone
      )
    : '';

  const handleCopy = () => {
    navigator.clipboard?.writeText(reminderText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSimulatePayment = () => {
    if (!currentSelected) return;
    setRepaymentSimulated(true);
    setTimeout(() => {
      recordDebtRepayment(currentSelected.id, currentSelected.balanceDue);
      setRepaymentSimulated(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-tight">
                AGENT 3: Customer Credit & Debt Recovery Copilot
              </h3>
              <p className="text-xs text-slate-400">
                Automated debt aging buckets & polite WhatsApp settlement recovery
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Aging Buckets Overview */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                Customer Debt Aging Analysis
              </span>
              <span className="text-slate-500 font-semibold">
                Total Outstanding:{' '}
                <strong className="text-rose-600 font-mono tabular-nums">
                  {formatNaira(totalOutstanding)}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <div className="text-[10px] text-emerald-700 font-semibold">0–7 Days (Current)</div>
                <div className="text-base font-black text-emerald-900 font-mono tabular-nums mt-0.5">
                  {formatNaira(buckets.recent.total)}
                </div>
                <div className="text-[10px] text-emerald-600 mt-1">{buckets.recent.count} Customers</div>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <div className="text-[10px] text-amber-700 font-semibold">8–14 Days (Follow-up)</div>
                <div className="text-base font-black text-amber-900 font-mono tabular-nums mt-0.5">
                  {formatNaira(buckets.moderate.total)}
                </div>
                <div className="text-[10px] text-amber-600 mt-1">{buckets.moderate.count} Customers</div>
              </div>

              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <div className="text-[10px] text-rose-700 font-semibold">15–30+ Days (High Risk)</div>
                <div className="text-base font-black text-rose-900 font-mono tabular-nums mt-0.5">
                  {formatNaira(buckets.overdue.total)}
                </div>
                <div className="text-[10px] text-rose-600 mt-1">{buckets.overdue.count} Overdue Account(s)</div>
              </div>
            </div>
          </div>

          {/* Select Customer Debtor */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
              Select Customer Account to Follow Up:
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {customerDebts.map((d) => {
                const isSelected = currentSelected?.id === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setActiveDebt(d)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-xs">{d.customerName}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Inv: {d.invoiceRef} • {d.phone || d.phoneNumber}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-rose-600 tabular-nums">
                        {formatNaira(d.balanceDue)}
                      </div>
                      <span
                        className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold uppercase ${
                          d.status === 'overdue'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tone Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
              Select AI Reminder Tone:
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'friendly', label: 'Friendly Courtesy', desc: 'Gentle, high-retention tone' },
                { id: 'formal', label: 'Formal Store Notice', desc: 'Professional account statement' },
                { id: 'urgent', label: 'Urgent Settlement', desc: 'Overdue high-risk collection' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTone(t.id as any)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    tone === t.id
                      ? 'border-purple-600 bg-purple-50 text-purple-900 font-bold'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-xs">{t.label}</div>
                  <div className="text-[10px] text-slate-500 font-normal">{t.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Formatted Message Preview */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              WhatsApp Message Preview (With Instant Moniepoint Transfer Link)
            </label>
            <div className="p-3.5 bg-[#0B2B26] text-emerald-200 font-mono text-xs rounded-xl whitespace-pre-wrap leading-relaxed border border-emerald-900 max-h-44 overflow-y-auto">
              {reminderText}
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopy}
              className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied to Clipboard!' : 'Copy WhatsApp Reminder'}</span>
            </button>

            <button
              type="button"
              disabled={repaymentSimulated}
              onClick={handleSimulatePayment}
              className="py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {repaymentSimulated
                  ? 'Verifying Incoming Transfer...'
                  : `[Demo] Simulate Customer Transfer (${formatNaira(currentSelected?.balanceDue || 0)})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
