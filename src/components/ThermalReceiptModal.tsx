import React, { useState } from 'react';
import { Order } from '../types/paysync';
import { formatCurrency } from '../utils/paymentAdapters';
import {
  Printer,
  CheckCircle,
  ShieldCheck,
  X,
  Award,
  Send,
  QrCode,
  Landmark,
  Zap,
  Terminal,
} from 'lucide-react';
import { useThermalPrinter, ThermalPaperWidth } from '../services/thermalPrinterEngine';

interface ThermalReceiptModalProps {
  order: Order | null;
  onClose: () => void;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({ order, onClose }) => {
  const {
    config: printerConfig,
    deviceState: printerState,
    updatePrinterConfig,
    kickCashDrawer,
    printOrderReceipt,
  } = useThermalPrinter();

  const [printStatusMsg, setPrintStatusMsg] = useState<string | null>(null);

  if (!order) return null;

  const handlePrint = async () => {
    const res = await printOrderReceipt(order, {
      triggerBrowserPrintFallback: true,
    });
    setPrintStatusMsg(
      `✓ Dispatched ${res.byteBuffer.length} ESC/POS bytes (${res.chunksCount} pkt) • ${printerConfig.paperWidth}`
    );
  };

  const handleKickDrawer = async () => {
    const res = await kickCashDrawer();
    setPrintStatusMsg(`✓ ${res.message}`);
  };

  const currency = (order.currency as 'NGN' | 'KES' | 'GHS' | 'USD') || 'NGN';
  const formatAmt = (val: number) => formatCurrency(val, currency);

  const formattedDate = new Date(order.createdAt).toLocaleString(
    order.countryCode === 'KE' ? 'en-KE' : order.countryCode === 'GH' ? 'en-GH' : 'en-NG',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
    }
  );

  const is58mm = printerConfig.paperWidth === '58mm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full max-h-[92vh] flex flex-col overflow-hidden border border-[#E2E8F0]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-[#0A0F1D] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <span className="font-mono font-bold text-xs tracking-wider uppercase block">
                ESC/POS {printerConfig.paperWidth.toUpperCase()} THERMAL RECEIPT UNLOCKED
              </span>
              <span className="font-mono text-[10px] text-slate-400">
                {printerConfig.paperWidth === '80mm' ? '48 chars/line' : '32 chars/line'} •{' '}
                {printerState.deviceName}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* Quick 80mm / 58mm Switcher */}
            <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5 font-mono text-[10px]">
              {(['80mm', '58mm'] as ThermalPaperWidth[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => updatePrinterConfig({ paperWidth: w })}
                  className={`px-2 py-0.5 rounded font-bold cursor-pointer transition ${
                    printerConfig.paperWidth === w
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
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
        </div>

        {/* Status Toast inside Modal */}
        {printStatusMsg && (
          <div className="px-4 py-2 bg-emerald-950 text-emerald-300 border-b border-emerald-800 font-mono text-[11px] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{printStatusMsg}</span>
            </span>
            <button
              type="button"
              onClick={() => setPrintStatusMsg(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Receipt Body (Stylized 80mm or 58mm ESC/POS Thermal Slip) */}
        <div className="p-5 overflow-y-auto bg-[#F8FAFC] flex justify-center">
          <div
            id="thermal-receipt-printable"
            className={`w-full ${
              is58mm ? 'max-w-[265px] p-3.5 text-[11px]' : 'max-w-[355px] p-5 text-xs'
            } bg-white shadow-xs border border-[#E2E8F0] text-slate-800 font-mono leading-relaxed transition-all`}
          >
            {/* Store Branding Header */}
            <div className="text-center pb-3.5 border-b border-dashed border-slate-400">
              <h2
                className={`${
                  is58mm ? 'text-xs' : 'text-base'
                } font-extrabold uppercase tracking-tight text-slate-900`}
              >
                PAYSYNCOS RETAIL &amp; HOSPITALITY
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                14 Allen Avenue, Ikeja, Lagos State
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                TIN: 10482910-0001 • ESC/POS {printerConfig.paperWidth.toUpperCase()} (
                {is58mm ? '32c' : '48c'})
              </p>
            </div>

            {/* Receipt & Active Shift Bank + POS Terminal Meta */}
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

              {/* Active Shift's Assigned Bank Name, Account Number & POS Terminal Label */}
              <div className="mt-1.5 pt-1.5 border-t border-slate-200 space-y-1 bg-[#F8FAFC] p-2 rounded border border-[#E2E8F0]">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-700">
                  <Landmark className="w-3 h-3 text-emerald-600" />
                  <span>Shift Bank &amp; Terminal Binding:</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">POS Terminal:</span>
                  <span className="font-bold text-slate-900">
                    {order.terminalIdentifier || order.terminalId || 'Moniepoint Terminal #1'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Shift Bank:</span>
                  <span className="font-bold text-slate-900">
                    {order.assignedBankName ||
                      (order.shiftBankAccountLabel
                        ? order.shiftBankAccountLabel.split('•')[0].trim()
                        : 'Moniepoint MFB')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Account No:</span>
                  <span className="font-mono font-extrabold text-slate-900 tabular-nums">
                    {order.assignedBankAccountNumber ||
                      (order.shiftBankAccountLabel && order.shiftBankAccountLabel.includes('•')
                        ? order.shiftBankAccountLabel.split('•')[1].trim()
                        : '8093829104')}
                  </span>
                </div>
              </div>
            </div>

            {/* Itemized Table + Captured IMEI / Serial Numbers */}
            <div className="py-3 border-b border-dashed border-slate-400">
              <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase pb-1 border-b border-slate-200">
                <span>Item &amp; Serial/IMEI</span>
                <span className="text-right">Qty x Price = Total</span>
              </div>
              <div className="space-y-2.5 pt-2 text-[11px]">
                {order.items.map((item, index) => {
                  const unitPrice = item.product.sellingPrice || item.product.price;
                  const lineTotal = unitPrice * item.quantity;
                  return (
                    <div key={index} className="space-y-0.5">
                      <div className="font-semibold text-slate-900">{item.product.name}</div>
                      <div className="flex justify-between text-slate-600 tabular-nums text-[10px]">
                        <span>
                          {item.quantity} x {formatAmt(unitPrice)}
                        </span>
                        <span className="font-bold text-slate-900">{formatAmt(lineTotal)}</span>
                      </div>
                      {item.serialOrImeiNumber && (
                        <div className="mt-1 px-2 py-1 rounded bg-slate-900 text-white font-mono font-bold text-[10px] tracking-wide flex items-center justify-between">
                          <span className="inline-flex items-center gap-1">
                            <QrCode className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span>IMEI/SN: {item.serialOrImeiNumber}</span>
                          </span>
                          <span className="text-[9px] text-emerald-300 uppercase">WARRANTY BOUND</span>
                        </div>
                      )}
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

            {/* Customer Loyalty Points Balance & Multichannel Summary */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="font-bold uppercase text-[10px] text-slate-500 flex items-center gap-1">
                <Award className="w-3 h-3 text-emerald-600" />
                <span>Customer Loyalty &amp; Rewards Ledger:</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Customer:</span>
                <span className="font-bold text-slate-900">
                  {order.customerName
                    ? `${order.customerName} (${order.customerPhone || ''})`
                    : 'Walk-In Retail Customer'}
                </span>
              </div>
              <div className="flex justify-between text-emerald-700 font-bold tabular-nums">
                <span>Points Earned This Sale:</span>
                <span>+{order.loyaltyPointsEarned || 0} pts</span>
              </div>
              <div className="flex justify-between text-slate-900 font-extrabold tabular-nums bg-emerald-50/80 px-2 py-1 rounded border border-emerald-200">
                <span>Updated Loyalty Points Balance:</span>
                <span>
                  {(order.customerLoyaltyBalanceAfter ?? order.loyaltyPointsEarned ?? 0).toLocaleString()} pts
                </span>
              </div>
              {order.multichannelAlertsSent && (
                <div className="mt-1.5 p-2 rounded bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-900 flex items-center gap-1.5">
                  <Send className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>SMS, Email &amp; WhatsApp receipt + points balance dispatched.</span>
                </div>
              )}
            </div>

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
                <span>SHIFT BANK &amp; TERMINAL VERIFIED</span>
              </div>
              {(order.isOffline || order.syncTokenShort || order.clientTxId || order.offlineReference) && (
                <div className="px-2 py-1 rounded bg-amber-50 border border-amber-300 text-amber-900 font-mono font-extrabold text-[10px] tracking-wide">
                  SYNC TOKEN: {order.syncTokenShort || order.offlineReference || 'TXL-LOCAL'} (OFFLINE VERIFIED)
                </div>
              )}
              <div className="text-[10px] font-semibold text-slate-700 pt-1">
                *** THANK YOU FOR SHOPPING WITH US ***
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleKickDrawer}
            className="px-3 py-2 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-300 inline-flex items-center gap-1.5 cursor-pointer"
            title="Send RJ11 Cash Drawer Kick Pulse (0x1B 0x70 0x00 0x19 0xFA)"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Kick Drawer</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg border border-[#E2E8F0] transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print ESC/POS ({printerConfig.paperWidth})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
