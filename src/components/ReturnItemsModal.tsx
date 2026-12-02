import React, { useMemo, useState } from 'react';
import {
  RotateCcw,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  CreditCard,
  Banknote,
  Wallet,
} from 'lucide-react';
import type { Order, ReturnRecord } from '../types/paysync';
import { useMbiteCore } from '../context/MbiteCoreContext';
import { buildReturnCalculation } from '../utils/globalCommercialLogic';
import { evaluateReturnWindowPolicy } from '../utils/businessRulesLogic';
import { downloadCreditNotePdf } from '../utils/receiptPdfGenerator';
import { ManagerOverrideModal } from './ManagerOverrideModal';

interface ReturnItemsModalProps {
  order: Order;
  onClose: () => void;
  onCompleted?: (record: ReturnRecord) => void;
}

interface LineDraft {
  sku: string;
  productId: string;
  productName: string;
  maxQty: number;
  unitPrice: number;
  qtyReturned: number;
  condition: 'sellable' | 'damaged_quarantine';
  availableSerials: string[];
  selectedSerials: string[];
}

export const ReturnItemsModal: React.FC<ReturnItemsModalProps> = ({
  order,
  onClose,
  onCompleted,
}) => {
  const {
    currentUser,
    customers,
    activeBusiness,
    activeBusinessRules,
    activeBranch,
    activeGlobalCountry,
    processReturn,
    formatAmount,
  } = useMbiteCore();

  const returnWindowEval = useMemo(
    () =>
      evaluateReturnWindowPolicy(
        order.createdAt,
        activeBusinessRules.posGuardrails.returnWindowDays
      ),
    [order.createdAt, activeBusinessRules.posGuardrails.returnWindowDays]
  );

  const currencyCode = order.currencyCode || order.currency || activeBusiness.currencyCode || 'USD';

  const [lines, setLines] = useState<LineDraft[]>(() =>
    order.items.map((item) => {
      const unitPrice =
        item.effectiveUnitPrice ?? item.product.sellingPrice ?? item.product.price ?? 0;
      const serials = (item.selectedDeviceUnits || [])
        .map((u) => u.imei || u.serialNumber || '')
        .filter(Boolean);
      if (item.serialOrImeiNumber && !serials.includes(item.serialOrImeiNumber)) {
        serials.push(item.serialOrImeiNumber);
      }
      return {
        sku: item.product.sku,
        productId: item.product.id,
        productName: item.product.name,
        maxQty: item.quantity,
        unitPrice,
        qtyReturned: 0,
        condition: 'sellable',
        availableSerials: serials,
        selectedSerials: [],
      };
    })
  );

  const [refundMethod, setRefundMethod] = useState<'original_payment' | 'cash' | 'store_credit'>(
    order.cardPaymentMeta ? 'original_payment' : 'cash'
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    order.customerId || order.customerDetails?.customerId || ''
  );
  const [reason, setReason] = useState<string>('Customer changed mind');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showManagerPin, setShowManagerPin] = useState(false);
  const [completedRecord, setCompletedRecord] = useState<ReturnRecord | null>(null);

  const calc = useMemo(
    () =>
      buildReturnCalculation({
        order,
        selectedItems: lines.map((l) => ({
          sku: l.sku,
          productId: l.productId,
          productName: l.productName,
          qtyReturned: l.qtyReturned,
          maxQty: l.maxQty,
          unitPrice: l.unitPrice,
          condition: l.condition,
          serialNumbers: l.selectedSerials,
        })),
      }),
    [order, lines]
  );

  const updateLine = (idx: number, patch: Partial<LineDraft>) => {
    setErrorMsg(null);
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const toggleSerial = (idx: number, serial: string) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const exists = l.selectedSerials.includes(serial);
        const nextSerials = exists
          ? l.selectedSerials.filter((s) => s !== serial)
          : [...l.selectedSerials, serial];
        return {
          ...l,
          selectedSerials: nextSerials,
          qtyReturned: Math.max(l.qtyReturned, nextSerials.length),
        };
      })
    );
  };

  const executeReturn = async (approvedByManager?: string) => {
    if (!calc.valid) {
      setErrorMsg(calc.error || 'Select at least one item to return.');
      return;
    }
    if (refundMethod === 'store_credit' && !selectedCustomerId) {
      setErrorMsg('Link a customer profile below to issue Store Credit.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const res = await processReturn({
      originalOrder: order,
      items: calc.items,
      refundTotal: calc.refundTotal,
      refundMethod,
      reason,
      approvedByManager,
      customerId: selectedCustomerId || undefined,
    });
    setSubmitting(false);

    if (!res.ok || !res.record) {
      setErrorMsg(res.error || 'Could not process return.');
      return;
    }

    setCompletedRecord(res.record);
    onCompleted?.(res.record);
  };

  const handleConfirmClick = () => {
    setErrorMsg(null);
    if (!calc.valid) {
      setErrorMsg(calc.error || 'Select at least one item quantity to return.');
      return;
    }
    if (refundMethod === 'store_credit' && !selectedCustomerId) {
      setErrorMsg('Select a customer profile to receive Store Credit.');
      return;
    }
    const requiresPinForReturn =
      returnWindowEval.isOutsideWindow ||
      (currentUser?.role === 'cashier' &&
        activeBusinessRules.posGuardrails.pinRequiredFor.returnsAndRefunds);
    if (requiresPinForReturn) {
      setShowManagerPin(true);
      return;
    }
    void executeReturn();
  };

  const handleDownloadCreditNote = () => {
    if (!completedRecord) return;
    downloadCreditNotePdf({
      storeName: activeBusiness.name,
      branchName: activeBranch?.name,
      branchAddress: activeBranch?.address,
      branchPhone: activeBranch?.phone,
      paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
      dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
      returnRecord: completedRecord,
    });
  };

  return (
    <div
      data-testid="return-items-modal"
      className="fixed inset-0 z-[72] bg-zinc-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-white border border-[#E4E4E7] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center">
              <RotateCcw className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#09090B]">Return / Refund Items</h3>
              <p className="text-[11px] font-mono text-zinc-500">
                Receipt #{order.receiptNumber} · Original Total {formatAmount(order.totalAmount, currencyCode)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-500 hover:bg-[#F7F7F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {completedRecord ? (
          <div className="p-6 space-y-5 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7 text-[#10B981]" />
            </div>
            <div>
              <h4 className="text-base font-bold text-[#09090B]">
                Return Processed · <span className="font-mono">{completedRecord.returnNo}</span>
              </h4>
              <p className="text-xs text-zinc-500 mt-1">
                Refunded{' '}
                <span className="font-mono font-bold text-[#09090B]">
                  {formatAmount(completedRecord.refundTotal, completedRecord.currencyCode)}
                </span>{' '}
                via{' '}
                {completedRecord.refundMethod === 'store_credit'
                  ? 'Customer Store Credit'
                  : completedRecord.refundMethod === 'cash'
                  ? 'Cash Refund'
                  : completedRecord.stripeRefundId
                  ? `Original Card (${completedRecord.stripeRefundId})`
                  : 'Original Payment Method'}
                .
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleDownloadCreditNote}
                data-testid="download-credit-note-btn"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Credit Note PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-bold text-zinc-700 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-5 overflow-y-auto space-y-4">
              {returnWindowEval.isOutsideWindow && (
                <div
                  data-testid="return-outside-window-warning"
                  className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 flex items-start gap-2.5 text-xs text-[#E11D48]"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Outside Standard Return Window</div>
                    <p className="mt-0.5 text-[11px]">{returnWindowEval.warningMessage}</p>
                  </div>
                </div>
              )}

              {/* Line Items Table */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  1. Select Items, Quantities &amp; Stock Condition
                </div>
                <div className="divide-y divide-[#E4E4E7] border border-[#E4E4E7] rounded-xl overflow-hidden">
                  {lines.map((line, idx) => (
                    <div key={`${line.sku}-${idx}`} className="p-3.5 bg-white space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#09090B] truncate">
                            {line.productName}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500">
                            {line.sku} · Sold {line.maxQty} × {formatAmount(line.unitPrice, currencyCode)}
                          </div>
                        </div>

                        {/* Qty Stepper */}
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-zinc-500">Return Qty:</span>
                          <input
                            type="number"
                            min={0}
                            max={line.maxQty}
                            step="1"
                            value={line.qtyReturned}
                            data-testid={`return-qty-${idx}`}
                            onChange={(e) => {
                              const v = Math.max(
                                0,
                                Math.min(line.maxQty, Number(e.target.value) || 0)
                              );
                              updateLine(idx, { qtyReturned: v });
                            }}
                            className="w-16 px-2 py-1.5 text-xs font-mono font-bold text-center border border-[#E4E4E7] rounded-lg focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                      </div>

                      {line.qtyReturned > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E4E7]/70">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateLine(idx, { condition: 'sellable' })}
                              data-testid={`return-cond-good-${idx}`}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                line.condition === 'sellable'
                                  ? 'bg-[#10B981]/10 border-[#10B981]/40 text-[#059669]'
                                  : 'bg-white border-[#E4E4E7] text-zinc-500 hover:bg-[#F7F7F5]'
                              }`}
                            >
                              Good — Back to Stock
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLine(idx, { condition: 'damaged_quarantine' })}
                              data-testid={`return-cond-damaged-${idx}`}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                line.condition === 'damaged_quarantine'
                                  ? 'bg-[#E11D48]/10 border-[#E11D48]/40 text-[#E11D48]'
                                  : 'bg-white border-[#E4E4E7] text-zinc-500 hover:bg-[#F7F7F5]'
                              }`}
                            >
                              Damaged / Warranty Hold
                            </button>
                          </div>
                          <div className="text-xs font-mono font-bold text-[#09090B]">
                            {formatAmount(line.qtyReturned * line.unitPrice, currencyCode)}
                          </div>
                        </div>
                      )}

                      {line.availableSerials.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10.5px] font-semibold text-zinc-500">
                            Serial / IMEI:
                          </span>
                          {line.availableSerials.map((sn) => {
                            const checked = line.selectedSerials.includes(sn);
                            return (
                              <button
                                key={sn}
                                type="button"
                                onClick={() => toggleSerial(idx, sn)}
                                className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] font-semibold cursor-pointer ${
                                  checked
                                    ? 'bg-[#2563EB]/10 border-[#2563EB]/40 text-[#2563EB]'
                                    : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600'
                                }`}
                              >
                                {sn}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Refund Method */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  2. Refund Method
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setRefundMethod('original_payment')}
                    data-testid="refund-method-original"
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      refundMethod === 'original_payment'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05]'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5]'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 text-[#2563EB] mb-1" />
                    <div className="text-xs font-bold text-[#09090B]">Original Payment</div>
                    <div className="text-[10.5px] text-zinc-500 mt-0.5">
                      {order.cardPaymentMeta
                        ? `Auto-refund ${order.cardPaymentMeta.cardBrand} ••${order.cardPaymentMeta.last4}`
                        : 'Reverse original tender'}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRefundMethod('cash')}
                    data-testid="refund-method-cash"
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      refundMethod === 'cash'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05]'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5]'
                    }`}
                  >
                    <Banknote className="w-4 h-4 text-[#10B981] mb-1" />
                    <div className="text-xs font-bold text-[#09090B]">Cash Refund</div>
                    <div className="text-[10.5px] text-zinc-500 mt-0.5">
                      Payout directly from cash drawer
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRefundMethod('store_credit')}
                    data-testid="refund-method-store-credit"
                    className={`p-3 rounded-xl border text-start transition-all cursor-pointer ${
                      refundMethod === 'store_credit'
                        ? 'border-[#2563EB] bg-[#2563EB]/[0.05]'
                        : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5]'
                    }`}
                  >
                    <Wallet className="w-4 h-4 text-[#09090B] mb-1" />
                    <div className="text-xs font-bold text-[#09090B]">Issue Store Credit</div>
                    <div className="text-[10.5px] text-zinc-500 mt-0.5">
                      Instant credit on customer account
                    </div>
                  </button>
                </div>

                {refundMethod === 'store_credit' && (
                  <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                    <label className="block text-[11px] font-bold text-zinc-600 mb-1">
                      Customer Account for Store Credit
                    </label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      data-testid="return-credit-customer-select"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E4E4E7] rounded-xl text-[#09090B]"
                    >
                      <option value="">Select a customer...</option>
                      {customers
                        .filter((c) => !c.isAnonymized)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.fullName} ({c.phoneNumber}) — Current Credit:{' '}
                            {formatAmount(c.storeCreditBalance || 0, currencyCode)}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Reason */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                  3. Return Reason
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Defective seal, wrong pack size, customer exchange"
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E4E4E7] rounded-xl text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {errorMsg && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-[#F7F7F5] border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10.5px] font-bold uppercase text-zinc-500">Refund Total</div>
                <div
                  dir="ltr"
                  data-testid="return-total-preview"
                  className="text-lg font-extrabold font-mono text-[#09090B]"
                >
                  {formatAmount(calc.refundTotal, currencyCode)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-bold text-zinc-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || calc.refundTotal <= 0}
                  onClick={handleConfirmClick}
                  data-testid="confirm-return-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  {submitting
                    ? 'Processing Return...'
                    : currentUser?.role === 'cashier'
                    ? 'Request Manager PIN & Refund'
                    : 'Complete Return & Credit Note'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ManagerOverrideModal
        open={showManagerPin}
        actionType="return_refund"
        actionTitle={`Authorize Return (${order.receiptNumber})`}
        actionDetails={`Refund ${formatAmount(calc.refundTotal, currencyCode)} via ${refundMethod.replace(
          /_/g,
          ' '
        )}`}
        onApproved={(approver) => {
          setShowManagerPin(false);
          void executeReturn(approver.name);
        }}
        onCancel={() => setShowManagerPin(false)}
      />
    </div>
  );
};
