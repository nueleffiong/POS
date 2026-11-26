import React, { useState, useEffect } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import {
  getDebtAgingBuckets,
  generateDebtReminderMessage,
} from '../../utils/aiCopilotLogic';
import { CustomerDebt } from '../../types/paysync';
import {
  Copy,
  Check,
  X,
  CreditCard,
  Sparkles,
  UserPlus,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrency } from '../../utils/paymentAdapters';
import { AddManualDebtorDrawer } from './AddManualDebtorDrawer';

export const DebtRecoveryCopilotModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  targetDebt?: CustomerDebt | null;
}> = ({ isOpen, onClose, targetDebt = null }) => {
  const {
    customerDebts,
    currentTenant,
    recordDebtRepayment,
    markDebtSettled,
    activeCurrency,
  } = usePaySync();
  const { buckets, totalOutstanding } = getDebtAgingBuckets(customerDebts);

  const [activeDebtId, setActiveDebtId] = useState<string | null>(
    targetDebt?.id || (customerDebts.length > 0 ? customerDebts[0].id : null)
  );
  const [tone, setTone] = useState<'friendly' | 'formal' | 'urgent'>('friendly');
  const [copied, setCopied] = useState(false);
  const [partialAmount, setPartialAmount] = useState('');
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);

  useEffect(() => {
    if (targetDebt?.id) {
      setActiveDebtId(targetDebt.id);
    }
  }, [targetDebt]);

  if (!isOpen) return null;

  const currentSelected =
    customerDebts.find((d) => d.id === activeDebtId) || customerDebts[0] || null;

  const fmt = (v: number) => formatCurrency(v, activeCurrency);

  const reminderText = currentSelected
    ? generateDebtReminderMessage(
        currentSelected,
        currentTenant.businessName,
        '8093829104',
        'Moniepoint MFB',
        tone
      )
    : 'Add a customer debtor account to generate WhatsApp settlement reminders.';

  const handleCopy = () => {
    navigator.clipboard?.writeText(reminderText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRecordPartial = () => {
    if (!currentSelected) return;
    const amt = Number(partialAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    recordDebtRepayment(currentSelected.id, Math.min(amt, currentSelected.balanceDue));
    setPartialAmount('');
  };

  const handleMarkSettled = () => {
    if (!currentSelected || currentSelected.balanceDue <= 0) return;
    markDebtSettled(currentSelected.id);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Agent 3 Credit and Debt Recovery Copilot"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-[#E4E4E7] w-full max-w-3xl overflow-hidden max-h-[92vh] flex flex-col">
          {/* Header */}
          <div className="px-5 py-4 bg-white border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#10B981]" />
              </div>
              <div>
                <h3 className="font-bold text-sm tracking-tight text-[#09090B]">
                  Agent 3: Credit &amp; Debt Recovery Copilot
                </h3>
                <p className="font-mono text-[10px] uppercase text-zinc-500">
                  AGING BUCKETS · WHATSAPP REMINDERS · MANUAL DEBTOR ENTRY
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddDrawerOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
                <span>+ Add Debtor Manually</span>
              </button>
              <button
                type="button"
                aria-label="Close Debt Recovery Copilot"
                onClick={onClose}
                className="w-8 h-8 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Content Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-xs bg-[#F7F7F5]/60">
            {/* Aging Buckets Overview (Tactile Spatial OS — Zero Amber/Gold) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  CUSTOMER DEBT AGING ANALYSIS
                </span>
                <span className="text-zinc-600 font-medium">
                  Total Outstanding:{' '}
                  <strong className="text-[#E11D48] font-mono font-bold tabular-nums">
                    {fmt(totalOutstanding)}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-white border border-[#E4E4E7] rounded-xl">
                  <div className="font-mono text-[10px] uppercase text-[#10B981] font-bold">
                    0–7 DAYS (CURRENT)
                  </div>
                  <div className="text-base font-bold text-[#09090B] font-mono tabular-nums mt-1">
                    {fmt(buckets.recent.total)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {buckets.recent.count} Account(s)
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-[#E4E4E7] rounded-xl">
                  <div className="font-mono text-[10px] uppercase text-[#2563EB] font-bold">
                    8–14 DAYS (FOLLOW-UP)
                  </div>
                  <div className="text-base font-bold text-[#09090B] font-mono tabular-nums mt-1">
                    {fmt(buckets.moderate.total)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {buckets.moderate.count} Account(s)
                  </div>
                </div>

                <div className="p-3.5 bg-white border border-[#E4E4E7] rounded-xl">
                  <div className="font-mono text-[10px] uppercase text-[#E11D48] font-bold">
                    15–30+ DAYS (OVERDUE)
                  </div>
                  <div className="text-base font-bold text-[#09090B] font-mono tabular-nums mt-1">
                    {fmt(buckets.overdue.total)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {buckets.overdue.count} Overdue Account(s)
                  </div>
                </div>
              </div>
            </div>

            {/* Select Customer Debtor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  SELECT DEBTOR ACCOUNT ({customerDebts.length})
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {customerDebts.map((d) => {
                  const isSelected = currentSelected?.id === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setActiveDebtId(d.id)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#2563EB] bg-[#2563EB]/[0.05]'
                          : 'border-[#E4E4E7] bg-white hover:border-zinc-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#09090B] text-xs truncate">
                          {d.customerName}
                        </div>
                        <div className="text-[10px] text-zinc-500 font-mono truncate">
                          {d.invoiceRef} · {d.phone || d.phoneNumber}
                        </div>
                        {d.notes && (
                          <div className="text-[10px] text-zinc-500 truncate mt-0.5">{d.notes}</div>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono font-bold tabular-nums ${
                            d.balanceDue > 0 ? 'text-[#E11D48]' : 'text-[#10B981]'
                          }`}
                        >
                          {fmt(d.balanceDue)}
                        </div>
                        <span
                          className={`inline-block mt-0.5 font-mono text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${
                            d.status === 'cleared'
                              ? 'bg-[#10B981]/[0.08] text-[#10B981] border-[#10B981]/25'
                              : d.status === 'overdue'
                              ? 'bg-[#E11D48]/[0.08] text-[#E11D48] border-[#E11D48]/25'
                              : 'bg-[#2563EB]/[0.08] text-[#2563EB] border-[#2563EB]/25'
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
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                WHATSAPP REMINDER TONE
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'friendly', label: 'Friendly Courtesy', desc: 'Gentle, high-retention tone' },
                  { id: 'formal', label: 'Formal Notice', desc: 'Account statement format' },
                  { id: 'urgent', label: 'Urgent Settlement', desc: 'Overdue collection notice' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTone(t.id as 'friendly' | 'formal' | 'urgent')}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      tone === t.id
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.06] text-[#09090B]'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.label}</div>
                    <div className="text-[10px] text-zinc-500">{t.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Formatted Message Preview */}
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                WHATSAPP REMINDER PREVIEW
              </div>
              <div className="p-3.5 bg-[#09090B] text-zinc-100 font-mono text-[11px] rounded-xl whitespace-pre-wrap leading-relaxed border border-zinc-800 max-h-40 overflow-y-auto">
                {reminderText}
              </div>
            </div>

            {/* Actions: Copy Reminder + Partial Repayment + Mark Settled */}
            <div className="p-4 rounded-xl bg-white border border-[#E4E4E7] space-y-3">
              {currentSelected && currentSelected.balanceDue > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max={currentSelected.balanceDue}
                    value={partialAmount}
                    onChange={(e) => setPartialAmount(e.target.value)}
                    placeholder={`Partial repayment (max ${currentSelected.balanceDue})`}
                    className="flex-1 min-w-[180px] px-3 py-2 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl font-mono text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!partialAmount || Number(partialAmount) <= 0}
                    onClick={handleRecordPartial}
                    className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Record Repayment</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="py-2.5 px-3 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] font-semibold text-xs border border-[#E4E4E7] transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#10B981]" />
                  ) : (
                    <Copy className="w-4 h-4 text-[#2563EB]" />
                  )}
                  <span>{copied ? 'WhatsApp Reminder Copied' : 'Generate & Copy WhatsApp Reminder'}</span>
                </button>

                <button
                  type="button"
                  disabled={!currentSelected || currentSelected.balanceDue <= 0}
                  onClick={handleMarkSettled}
                  className="py-2.5 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer tactile-btn-shadow"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  <span>
                    {currentSelected && currentSelected.balanceDue > 0
                      ? `Mark Settled (${fmt(currentSelected.balanceDue)})`
                      : 'Account Cleared'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AddManualDebtorDrawer
        isOpen={addDrawerOpen}
        onClose={() => setAddDrawerOpen(false)}
        onCreated={(created) => setActiveDebtId(created.id)}
      />
    </>
  );
};
