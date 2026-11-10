import React from 'react';
import { Order } from '../types/paysync';
import { formatCurrency } from '../utils/paymentAdapters';
import { Printer, CheckCircle, ShieldCheck, X, Award, Gift, Send } from 'lucide-react';

interface ThermalReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({ order, onClose }) => {
  if (!order) return null;

  const handlePrint = () => {
    window.print();
  };

  const currency = (order.currency as any) || 'NGN';
  const formatAmt = (val: number) => formatCurrency(val, currency);

  const formattedDate = new Date(order.createdAt).toLocaleString(
    order.countryCode === 'KE' ? 'en-KE' : order.countryCode === 'GH' ? 'en-GH' : 'en-NG',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
    }
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[92vh] flex flex-col overflow-hidden border border-[#E2E8F0]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-[#0A0F1D] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span className="font-mono font-bold text-xs tracking-wider uppercase">
              ESC/POS 80MM THERMAL RECEIPT UNLOCKED
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 rounded-md cursor-pointer"
            aria-label="Close receipt modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Body (Stylized 80mm ESC/POS Thermal Slip) */}
        <div className="p-5 overflow-y-auto bg-[#F8FAFC] flex justify-center">
          <div
            id="thermal-receipt-printable"
            className="w-full max-w-[350px] bg-white p-5 shadow-xs border border-[#E2E8F0] text-slate-800 font-mono text-xs leading-relaxed"
          >
            {/* Store Branding Header */}
            <div className="text-center pb-3.5 border-b border-dashed border-slate-400">
              <h2 className="text-base font-extrabold uppercase tracking-tight text-slate-900">
                EKO MEGA SUPERMARKET LTD
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                14 Allen Avenue, Ikeja, Lagos State
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                TIN: 10482910-0001 • ESC/POS STANDARD
              </p>
            </div>

            {/* Receipt & Shift Terminal Meta */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No:</span>
                <span className="font-bold text-slate-900">{order.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date/Time:</span>
                <span className="tabular-nums">{formattedDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier:</span>
                <span className="font-semibold text-slate-900">{order.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">POS Terminal:</span>
                <span className="font-bold text-slate-900">
                  {order.terminalIdentifier || order.terminalId}
                </span>
              </div>
              {order.shiftBankAccountLabel && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Shift Bank:</span>
                  <span className="font-bold text-slate-900">{order.shiftBankAccountLabel}</span>
                </div>
              )}
            </div>

            {/* Itemized Table */}
            <div className="py-3 border-b border-dashed border-slate-400">
              <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase pb-1 border-b border-slate-200">
                <span>Item</span>
                <span className="text-right">Qty x Price = Total</span>
              </div>
              <div className="space-y-2 pt-2 text-[11px]">
                {order.items.map((item, index) => {
                  const lineTotal = item.product.price * item.quantity;
                  return (
                    <div key={index} className="space-y-0.5">
                      <div className="font-semibold text-slate-900">{item.product.name}</div>
                      <div className="flex justify-between text-slate-600 tabular-nums text-[10px]">
                        <span>
                          {item.quantity} x {formatAmt(item.product.price)}
                        </span>
                        <span className="font-bold text-slate-900">{formatAmt(lineTotal)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totals & Loyalty / Gift Card Deductions */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span>{formatAmt(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>VAT ({order.taxRatePercent ?? 7.5}%):</span>
                <span>{formatAmt(order.vatAmount)}</span>
              </div>

              {(order.loyaltyDiscountAmount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Loyalty Points Redeemed ({order.loyaltyPointsRedeemed} pts):</span>
                  <span>-{formatAmt(order.loyaltyDiscountAmount || 0)}</span>
                </div>
              )}

              {(order.giftCardAmountDeducted || 0) > 0 && (
                <div className="flex justify-between text-blue-700 font-bold">
                  <span>Gift Card ({order.giftCardCodeRedeemed}):</span>
                  <span>-{formatAmt(order.giftCardAmountDeducted || 0)}</span>
                </div>
              )}

              <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-200">
                <span>TOTAL PAID:</span>
                <span>{formatAmt(order.totalAmount)}</span>
              </div>
            </div>

            {/* Customer Loyalty & Multichannel Summary */}
            {(order.customerName || (order.loyaltyPointsEarned || 0) > 0) && (
              <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
                <div className="font-bold uppercase text-[10px] text-slate-500 flex items-center gap-1">
                  <Award className="w-3 h-3 text-emerald-600" />
                  <span>Customer Loyalty & Rewards Ledger:</span>
                </div>
                {order.customerName && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">Customer:</span>
                    <span className="font-bold text-slate-900">
                      {order.customerName} ({order.customerPhone})
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Points Earned This Sale:</span>
                  <span>+{order.loyaltyPointsEarned || 0} pts</span>
                </div>
                {order.multichannelAlertsSent && (
                  <div className="mt-1.5 p-2 rounded bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-900 flex items-center gap-1.5">
                    <Send className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>SMS, Email & WhatsApp receipt + points balance dispatched.</span>
                  </div>
                )}
              </div>
            )}

            {/* Payment Method & Settlement Details */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="font-bold uppercase text-[10px] text-slate-500">Payment Log:</div>
              <div className="flex justify-between tabular-nums">
                <span className="capitalize text-slate-600">Method:</span>
                <span className="font-bold text-slate-900 uppercase">
                  {order.paymentMethod.replace('_', ' ')}
                </span>
              </div>
              {order.rrn && (
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Terminal Ref / RRN:</span>
                  <span className="font-mono font-bold">{order.rrn}</span>
                </div>
              )}
            </div>

            {/* Footer Stamp */}
            <div className="pt-3 text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>TERMINAL PAYMENT CONFIRMED</span>
              </div>
              <div className="text-[10px] font-semibold text-slate-700 pt-1">
                *** THANK YOU FOR SHOPPING WITH US ***
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-white border-t border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs font-mono text-slate-500">
            ESC/POS 80mm • Auto-Cutter Ready
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-[#E2E8F0] transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print ESC/POS Receipt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
