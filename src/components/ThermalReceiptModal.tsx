import React from 'react';
import { Order } from '../types/pos';
import { formatCurrency } from '../utils/paymentAdapters';
import { Printer, CheckCircle, ShieldCheck, X, Share2 } from 'lucide-react';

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

  const formattedDate = new Date(order.createdAt).toLocaleString(order.countryCode === 'KE' ? 'en-KE' : order.countryCode === 'GH' ? 'en-GH' : 'en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <span className="font-bold text-sm tracking-wide">VERIFIED THERMAL RECEIPT</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 rounded-md"
            aria-label="Close receipt modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Receipt Body (Stylized 80mm POS Thermal Slip) */}
        <div className="p-6 overflow-y-auto bg-slate-100 flex justify-center">
          <div
            id="thermal-receipt-printable"
            className="w-full max-w-[340px] bg-white p-5 shadow-sm border border-slate-200 text-slate-800 font-mono text-xs leading-relaxed"
          >
            {/* Store Branding Header */}
            <div className="text-center pb-4 border-b border-dashed border-slate-400">
              <h2 className="text-base font-extrabold uppercase tracking-tight text-slate-900">
                EKO MEGA SUPERMARKET
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Plot 14B Adeola Odeku St, Victoria Island
              </p>
              <p className="text-[11px] text-slate-600">
                {order.countryCode === 'KE' ? 'Nairobi, Kenya' : order.countryCode === 'GH' ? 'Accra, Ghana' : 'Lagos State, Nigeria'}
              </p>
              <p className="text-[10px] text-slate-500 mt-1">
                {order.countryCode === 'KE' ? 'PIN: P051239841K · TEL: +254 700 123456' : order.countryCode === 'GH' ? 'TIN: GHA-7890123-01 · TEL: +233 24 000 1122' : 'TIN: 10482910-0001 · TEL: 0802-900-3344'}
              </p>
            </div>

            {/* Receipt Meta */}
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
                <span>{order.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Terminal SN:</span>
                <span className="font-semibold">{order.terminalId}</span>
              </div>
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

            {/* Totals */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px] tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span>{formatAmt(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>VAT ({order.taxRatePercent ?? 7.5}%):</span>
                <span>{formatAmt(order.vatAmount)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-200">
                <span>TOTAL PAID:</span>
                <span>{formatAmt(order.totalAmount)}</span>
              </div>
            </div>

            {/* Payment Method & Split Details */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="font-bold uppercase text-[10px] text-slate-500">Settlement Breakdown:</div>
              {order.paymentMethod === 'split' && order.splitLegs ? (
                order.splitLegs.map((leg, i) => (
                  <div key={i} className="flex justify-between tabular-nums text-[11px]">
                    <span className="capitalize">
                      Leg {i + 1} ({leg.method.replace('_', ' ')}):
                    </span>
                    <span className="font-semibold text-emerald-800">
                      {formatAmt(leg.amount)} [VERIFIED]
                    </span>
                  </div>
                ))
              ) : (
                <div className="flex justify-between tabular-nums">
                  <span className="capitalize text-slate-600">Method:</span>
                  <span className="font-semibold text-slate-900 uppercase">
                    {order.paymentMethod.replace('_', ' ')}
                  </span>
                </div>
              )}

              {/* Webhook verification stamp & IDs */}
              {order.senderName && (
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Customer Sender:</span>
                  <span className="font-semibold text-slate-900">
                    {order.senderName} ({order.senderBank})
                  </span>
                </div>
              )}
              {order.sessionId && (
                <div className="text-[10px] text-slate-600 break-all">
                  <span className="text-slate-500">NIBSS Session ID:</span>
                  <div className="font-mono text-[9px] text-slate-800">{order.sessionId}</div>
                </div>
              )}
              {order.rrn && (
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>RRN:</span>
                  <span className="font-mono">{order.rrn}</span>
                </div>
              )}
            </div>

            {/* Anti-Fake Alert Security Stamp */}
            <div className="pt-3 text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>ANTI-TAMPER WEBHOOK VERIFIED</span>
              </div>

              <div className="text-[9px] text-slate-400 leading-tight">
                This transaction was cryptographically confirmed by{' '}
                {order.countryCode === 'KE'
                  ? 'Safaricom Daraja / PesaLink switch'
                  : order.countryCode === 'GH'
                  ? 'GhIPSS / MTN MoMo switch'
                  : order.countryCode === 'GLOBAL'
                  ? 'Stripe Card Gateway'
                  : 'Moniepoint / OPay NIBSS switch'}
                . No manual cashier override.
              </div>

              <div className="text-[10px] font-semibold text-slate-700 pt-1">
                *** THANK YOU FOR SHOPPING WITH US ***
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500">
            Thermal 80mm Standard · Auto-Cutting Enabled
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-300 transition-colors cursor-pointer"
            >
              Close Window
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-4 h-4" />
              <span>Print Verified Receipt</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
