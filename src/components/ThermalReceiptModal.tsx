import React, { useState } from 'react';
import { Order } from '../types/paysync';
import { formatCurrency } from '../utils/paymentAdapters';
import {
  buildWhatsAppReceiptUrl,
  formatDigitalReceiptWhatsAppText,
  generateDigitalReceiptHtmlEmail,
} from '../utils/liteTierAndStorefrontLogic';
import {
  downloadReceiptPdf,
  buildSecurePdfWhatsAppDispatchUrl,
  dispatchSecurePdfEmailReceipt,
  computeTamperProofHash,
} from '../utils/receiptPdfGenerator';
import { formatDeviceSerialLines } from '../utils/mbiteUpgradesLogic';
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
  Mail,
  MessageSquare,
  ExternalLink,
  Copy,
  Check,
  Download,
  Lock,
  FileCheck,
} from 'lucide-react';
import { useThermalPrinter, ThermalPaperWidth } from '../services/thermalPrinterEngine';
import { usePaySync } from '../context/PaySyncContext';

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

  const { currentTenant, activeBranch, subscription } = usePaySync();

  const [printStatusMsg, setPrintStatusMsg] = useState<string | null>(null);
  const [activeDigitalPanel, setActiveDigitalPanel] = useState<'whatsapp' | 'email' | null>(
    subscription.tier === 'Starter' ? 'whatsapp' : null
  );
  const [whatsappPhone, setWhatsappPhone] = useState<string>(
    order?.customerPhone || '+2348031234567'
  );
  const [customerEmail, setCustomerEmail] = useState<string>('customer@gmail.com');
  const [whatsappDispatchedUrl, setWhatsappDispatchedUrl] = useState<string | null>(null);
  const [emailDispatchedHtml, setEmailDispatchedHtml] = useState<{
    subject: string;
    htmlBody: string;
    plainSummary: string;
  } | null>(null);
  const [copiedWaReceipt, setCopiedWaReceipt] = useState(false);

  if (!order) return null;

  const storeName = currentTenant?.businessName || 'MbiteOS Retail & Hospitality';
  const branchName = activeBranch?.name || 'Main Store Outlet';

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

  const currency = (order.currency as any) || currentTenant?.baseCurrency || 'NGN';
  const formatAmt = (val: number) => formatCurrency(val, currency);

  const secureDigest = computeTamperProofHash(order, 'SHIFT-IKJ-01');

  const handleDownloadPdfReceipt = () => {
    try {
      const filename = downloadReceiptPdf({
        storeName,
        branchName,
        branchAddress: activeBranch?.address || '14 Allen Avenue, Ikeja, Lagos State',
        branchPhone: activeBranch?.phone || '+234 803 481 9201',
        order,
        currency,
        shiftId: 'SHIFT-01',
        posTerminalLabel: printerState.deviceName || 'POS Terminal 01',
        bankName: order.assignedBankName || 'Moniepoint MFB',
        bankAccountNumber: order.assignedBankAccountNumber || '8093829104',
      });
      setPrintStatusMsg(`✓ Immutable PDF receipt generated & downloaded: ${filename} (${secureDigest.referenceId})`);
    } catch (err: any) {
      setPrintStatusMsg(`✕ PDF generation error: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleSendWhatsAppReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const secureWa = buildSecurePdfWhatsAppDispatchUrl(whatsappPhone, {
      storeName,
      branchName,
      branchAddress: activeBranch?.address,
      order,
      currency,
      shiftId: 'SHIFT-01',
    });
    setWhatsappDispatchedUrl(secureWa.whatsappUrl);
    setPrintStatusMsg(
      `✓ Secure PDF Receipt generated with Ref #${secureWa.digest.referenceId} for ${whatsappPhone}`
    );
  };

  const handleSendEmailReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerEmail.trim()) return;
    const emailResult = dispatchSecurePdfEmailReceipt(customerEmail.trim(), {
      storeName,
      branchName,
      order,
      currency,
      shiftId: 'SHIFT-01',
    });
    setEmailDispatchedHtml({
      subject: emailResult.subject,
      htmlBody: emailResult.summary,
      plainSummary: `${emailResult.summary} (Tracking ID: ${emailResult.trackingId})`,
    });
    setPrintStatusMsg(`✓ ${emailResult.summary}`);
  };

  const formattedWhatsAppPreview = formatDigitalReceiptWhatsAppText({
    storeName,
    branchName,
    order,
    currency: order.currency || currentTenant?.baseCurrency || 'NGN',
  });

  const handleCopyWhatsAppText = () => {
    navigator.clipboard?.writeText(formattedWhatsAppPreview);
    setCopiedWaReceipt(true);
    setTimeout(() => setCopiedWaReceipt(false), 2500);
  };

  const formattedDate = new Date(order.createdAt).toLocaleString(
    order.countryCode === 'KE' ? 'en-KE' : order.countryCode === 'GH' ? 'en-GH' : 'en-NG',
    {
      dateStyle: 'medium',
      timeStyle: 'short',
    }
  );

  const is58mm = printerConfig.paperWidth === '58mm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[94vh] flex flex-col overflow-hidden border border-[#E4E4E7]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-[#09090B] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#10B981]" />
            <div>
              <span className="font-mono font-bold text-xs tracking-wider uppercase block">
                MBITEOS {printerConfig.paperWidth.toUpperCase()} RECEIPT UNLOCKED
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {subscription.tier === 'Starter' ? 'Lite Plan Digital-First Engine' : printerState.deviceName} ·{' '}
                {order.receiptNumber}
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

        {/* DIGITAL-FIRST RECEIPT DELIVERY ENGINE (WHATSAPP & EMAIL) */}
        <div className="p-3.5 bg-white border-b border-[#E2E8F0] space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold uppercase text-slate-600">
              Tamper-Proof Digital Receipt Actions:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveDigitalPanel(activeDigitalPanel === 'whatsapp' ? null : 'whatsapp')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                  activeDigitalPanel === 'whatsapp'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-300'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Send Secure PDF via WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setActiveDigitalPanel(activeDigitalPanel === 'email' ? null : 'email')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                  activeDigitalPanel === 'email'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-blue-50 hover:bg-blue-100 text-blue-900 border-blue-300'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email Secure PDF Receipt</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdfReceipt}
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-300 inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Download client-side generated tamper-proof PDF"
              >
                <Download className="w-3.5 h-3.5 text-indigo-600" />
                <span>Download PDF</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 border border-[#E2E8F0] inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Print / ESC/POS</span>
              </button>
            </div>
          </div>

          {/* WhatsApp Input & Dispatch Prompt */}
          {activeDigitalPanel === 'whatsapp' && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5 text-xs">
              <form onSubmit={handleSendWhatsAppReceipt} className="flex flex-wrap items-center gap-2">
                <input
                  type="tel"
                  required
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  placeholder="Customer WhatsApp Number (e.g. 08031234567)"
                  aria-label="Customer WhatsApp Phone Number"
                  className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg border border-emerald-300 bg-white font-mono text-xs font-bold text-slate-900"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Generate WhatsApp Link</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyWhatsAppText}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedWaReceipt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWaReceipt ? 'Copied' : 'Copy Text'}</span>
                </button>
              </form>

              {whatsappDispatchedUrl && (
                <div className="p-2.5 rounded-lg bg-white border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-emerald-950 font-semibold truncate max-w-[260px]">
                    Prefilled Link: <code className="font-mono">{whatsappDispatchedUrl.slice(0, 48)}...</code>
                  </div>
                  <a
                    href={whatsappDispatchedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open wa.me Receipt</span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Email Input & Dispatch Prompt */}
          {activeDigitalPanel === 'email' && (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5 text-xs">
              <form onSubmit={handleSendEmailReceipt} className="flex flex-wrap items-center gap-2">
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Customer Email Address (e.g. customer@email.com)"
                  aria-label="Customer Email Address"
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-blue-300 bg-white font-mono text-xs font-bold text-slate-900"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send HTML Receipt</span>
                </button>
              </form>

              {emailDispatchedHtml && (
                <div className="p-2.5 rounded-lg bg-white border border-blue-200 text-[11px] text-blue-950 flex items-center justify-between">
                  <span className="font-semibold">
                    ✓ Dispatched: <strong>{emailDispatchedHtml.subject}</strong>
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                    DELIVERED
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Receipt Body (Stylized 80mm or 58mm ESC/POS Thermal Slip) */}
        <div className="p-5 overflow-y-auto bg-[#F8FAFC] flex justify-center">
          <div
            id="thermal-receipt-printable"
            className={`w-full ${
              is58mm ? 'max-w-[265px] p-3.5 text-[11px]' : 'max-w-[365px] p-5 text-xs'
            } bg-white shadow-xs border border-[#E2E8F0] text-slate-800 font-mono leading-relaxed transition-all`}
          >
            {/* Store Branding Header */}
            <div className="text-center pb-3.5 border-b border-dashed border-slate-400">
              <h2
                className={`${
                  is58mm ? 'text-xs' : 'text-base'
                } font-extrabold uppercase tracking-tight text-slate-900`}
              >
                {storeName.toUpperCase()}
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {activeBranch?.address || '14 Allen Avenue, Ikeja, Lagos State'}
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
                      {formatDeviceSerialLines(item).map((serialLine, sIdx) => (
                        <div
                          key={sIdx}
                          className="mt-1 px-2 py-1 rounded bg-[#09090B] text-white font-mono font-bold text-[10px] tracking-wide flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-1">
                            <QrCode className="w-3 h-3 text-[#10B981] shrink-0" />
                            <span>{serialLine}</span>
                          </span>
                          <span className="text-[9px] text-[#10B981] uppercase shrink-0">
                            WARRANTY BOUND
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pharmacy Prescription & Dosage (Rx) Structured Bordered Block */}
            {order.prescription && (
              <div
                data-testid="receipt-pharmacy-rx-block"
                className="my-2.5 p-2.5 rounded-lg border border-[#09090B] bg-[#F7F7F5] space-y-1 text-[10.5px]"
              >
                <div className="font-mono font-bold text-[10px] uppercase tracking-wider text-[#09090B] pb-1 border-b border-dashed border-zinc-400">
                  PHARMACY PRESCRIPTION &amp; DOSAGE (Rx)
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-600">Patient:</span>
                  <span className="font-bold text-[#09090B] text-right">
                    {order.prescription.patientName}
                  </span>
                </div>
                {order.prescription.rxReference && (
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">Rx Ref:</span>
                    <span className="font-mono font-bold text-[#09090B]">
                      {order.prescription.rxReference}
                    </span>
                  </div>
                )}
                {order.prescription.prescribingDoctor && (
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-600">Prescriber:</span>
                    <span className="font-semibold text-[#09090B] text-right">
                      {order.prescription.prescribingDoctor}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-600">Dispensed By:</span>
                  <span className="font-semibold text-[#09090B] text-right">
                    {order.prescription.dispensingPharmacist}
                  </span>
                </div>
                {order.prescription.attachedItemSkus &&
                  order.prescription.attachedItemSkus.length > 0 && (
                    <div className="text-[10px] text-zinc-700">
                      <span className="font-bold">Medications:</span>{' '}
                      {order.prescription.attachedItemSkus.join(', ')}
                    </div>
                  )}
                <div className="pt-1 border-t border-dashed border-zinc-300 font-mono text-[10px] text-[#09090B] leading-snug">
                  <span className="font-bold uppercase">Dosage: </span>
                  {order.prescription.dosageInstructions}
                </div>
              </div>
            )}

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

            {/* Anti-Tamper Security Audit Trail */}
            <div className="mt-3 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-left space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-800 uppercase">
                <Lock className="w-3 h-3 text-indigo-600 shrink-0" />
                <span>Anti-Tamper Digital Audit Trail</span>
              </div>
              <div className="text-[9.5px] font-mono text-slate-700 break-all leading-tight">
                REF: <span className="font-bold text-slate-900">{secureDigest.referenceId}</span>
              </div>
              <div className="text-[9px] font-mono text-slate-500 break-all leading-tight">
                HASH: <span className="text-slate-700">{secureDigest.transactionHash}</span>
              </div>
              <div className="text-[8.5px] text-slate-500 italic pt-0.5 leading-snug">
                {secureDigest.securityDisclaimer}
              </div>
            </div>

            {/* Footer Stamp */}
            <div className="pt-3 text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>SHIFT BANK &amp; TERMINAL VERIFIED</span>
              </div>
              {(order.isOffline || order.syncTokenShort || order.clientTxId || order.offlineReference) && (
                <div className="px-2 py-1 rounded bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] font-mono font-extrabold text-[10px] tracking-wide">
                  SYNC TOKEN: {order.syncTokenShort || order.offlineReference || 'TXL-LOCAL'} (OFFLINE VERIFIED)
                </div>
              )}
              <div className="text-[10px] font-semibold text-zinc-700 pt-1">
                *** THANK YOU FOR SHOPPING WITH US ***
              </div>
              <div className="text-[9px] font-mono uppercase text-zinc-400">
                POWERED BY MBITEOS RETAIL OS
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="p-4 bg-white border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleKickDrawer}
            className="px-3 py-2 text-xs font-bold text-[#09090B] bg-[#F7F7F5] hover:bg-zinc-200/70 rounded-xl border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer"
            title="Send RJ11 Cash Drawer Kick Pulse (0x1B 0x70 0x00 0x19 0xFA)"
          >
            <Zap className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Kick Drawer</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdfReceipt}
              className="px-3.5 py-2 text-xs font-bold text-[#2563EB] bg-[#2563EB]/[0.08] hover:bg-[#2563EB]/15 rounded-xl border border-[#2563EB]/25 transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-[#F7F7F5] rounded-xl border border-[#E4E4E7] transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#09090B] hover:bg-zinc-800 rounded-xl transition-all cursor-pointer tactile-btn-shadow"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF ({printerConfig.paperWidth})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
