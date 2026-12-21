import React, { useEffect, useState } from 'react';
import { Order } from '../types/paysync';
import { formatCurrency } from '../utils/paymentAdapters';
import {
  formatDigitalReceiptWhatsAppText,
} from '../utils/liteTierAndStorefrontLogic';
import {
  downloadReceiptPdf,
  downloadWaybillPdf,
  buildSecurePdfWhatsAppDispatchUrl,
  dispatchSecurePdfEmailReceipt,
  computeTamperProofHash,
} from '../utils/receiptPdfGenerator';
import { formatDeviceSerialLines } from '../utils/mbiteUpgradesLogic';
import { formatCardPaymentStamp } from '../services/stripeTerminalAdapter';
import {
  computeCartItemPricing,
  computeWarrantyExpiryDateLabel,
  isSerialNumberVertical,
} from '../utils/wholesaleDistributionLogic';
import {
  DEFAULT_WALK_IN_CUSTOMER_NAME,
  buildReceiptCustomerDisplayRows,
  normalizeReceiptCustomerDetails,
  resolveOrderCustomerDetails,
} from '../utils/receiptCustomerLogic';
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
  User,
  Pencil,
  Truck,
  Gift,
  FlaskConical,
} from 'lucide-react';
import { useThermalPrinter, ThermalPaperWidth } from '../services/thermalPrinterEngine';
import { usePaySync } from '../context/PaySyncContext';
import { useI18n } from '../context/I18nContext';
import { PaymentQrBox } from './PaymentQrBox';
import { buildGiftCardWhatsAppShareUrl } from '../utils/autopilotAndRewardsLogic';
import {
  getReceiptPrintPageCssRule,
  ReceiptPrintPaperFormat,
  triggerIsolatedDomPrint,
} from '../utils/printIsolation';
import {
  printReceiptWithSheet,
  setRegisteredPrintableReceipt,
} from './PrintableReceiptSheet';
import {
  buildPrintableReceiptPayload,
  buildStandaloneReceiptHtml,
  buildTestSlipPayload,
} from '../utils/printableReceiptLogic';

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

  const {
    currentTenant,
    activeBusiness,
    activeGlobalCountry,
    activeCurrencyCode,
    activeBranch,
    subscription,
    updateReceiptCustomerDetails,
    businessVertical,
    formatAmount,
    giftCards,
    activeBusinessRules,
  } = usePaySync();
  const { uiLanguage, receiptLanguage, receiptLabels, t } = useI18n();

  const resolvedCustomer = order ? resolveOrderCustomerDetails(order) : null;
  const preferSerialLabel = isSerialNumberVertical(businessVertical);

  const [printStatusMsg, setPrintStatusMsg] = useState<string | null>(null);
  const [activeDigitalPanel, setActiveDigitalPanel] = useState<
    'whatsapp' | 'email' | 'customer' | null
  >(subscription.tier === 'Starter' ? 'whatsapp' : null);
  const [whatsappPhone, setWhatsappPhone] = useState<string>(resolvedCustomer?.phone || '');
  const [customerEmail, setCustomerEmail] = useState<string>(resolvedCustomer?.email || '');
  const [whatsappDispatchedUrl, setWhatsappDispatchedUrl] = useState<string | null>(null);
  const [emailDispatchedHtml, setEmailDispatchedHtml] = useState<{
    subject: string;
    htmlBody: string;
    plainSummary: string;
  } | null>(null);
  const [copiedWaReceipt, setCopiedWaReceipt] = useState(false);
  const [copiedGiftCardCode, setCopiedGiftCardCode] = useState<string | null>(null);
  const [expandedQrGiftCardCode, setExpandedQrGiftCardCode] = useState<string | null>(
    () => order?.soldGiftCardCodes?.[0]?.code ?? null
  );
  const [printFormat, setPrintFormat] = useState<ReceiptPrintPaperFormat>(
    () => printerConfig.paperWidth || '80mm'
  );
  const printableReceiptRef = React.useRef<HTMLDivElement | null>(null);
  const printableTestReceiptRef = React.useRef<HTMLDivElement | null>(null);

  // Post-checkout inline customer editor draft
  const [editDraft, setEditDraft] = useState({
    fullName: '',
    phone: '',
    email: '',
    companyOrTin: '',
    address: '',
    receiptNote: '',
  });
  const [saveEditedToCrm, setSaveEditedToCrm] = useState<boolean>(true);

  useEffect(() => {
    if (!order) return;
    setExpandedQrGiftCardCode(order.soldGiftCardCodes?.[0]?.code ?? null);
    const current = resolveOrderCustomerDetails(order);
    setWhatsappPhone(current.phone || '');
    setCustomerEmail(current.email || '');
    setEditDraft({
      fullName: current.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME ? '' : current.fullName,
      phone: current.phone || '',
      email: current.email || '',
      companyOrTin: current.companyOrTin || '',
      address: current.address || '',
      receiptNote: current.receiptNote || '',
    });
  }, [
    order?.id,
    order?.customerName,
    order?.customerPhone,
    order?.customerDetails?.fullName,
    order?.customerDetails?.phone,
    order?.customerDetails?.email,
    order?.customerDetails?.companyOrTin,
    order?.customerDetails?.address,
    order?.customerDetails?.receiptNote,
  ]);

  const resolvedPrintPayload = React.useMemo(() => {
    if (!order || !resolvedCustomer) return null;
    const digest = computeTamperProofHash(order, 'SHIFT-01');
    const orderCurrency =
      order.currencyCode || order.currency || activeCurrencyCode || 'USD';
    const orderTaxLabel =
      order.taxLabel ||
      activeBusiness.taxLabel ||
      activeGlobalCountry.taxLabel ||
      'VAT';
    const orderTaxRate =
      order.taxRatePercent ??
      activeBusiness.taxRatePercent ??
      activeGlobalCountry.defaultTaxRate;
    const orderTaxMode =
      order.taxMode ||
      activeBusiness.taxMode ||
      activeGlobalCountry.defaultTaxMode;

    return buildPrintableReceiptPayload({
      order,
      format: printFormat,
      storeName: currentTenant?.businessName || 'MbiteOS Retail & Hospitality',
      branchName: activeBranch?.name || 'Main Store Outlet',
      branchAddress: activeBranch?.address || '',
      branchPhone: activeBranch?.phone || '',
      tinLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
      tinNumber: activeBusiness.taxRegistrationNumber,
      logoDataUrl: activeBusiness.logoDataUrl,
      showLogo: activeBusiness.showLogoOnReceipt !== false,
      terminalLabel: printerState.deviceName || 'POS Terminal #1',
      customerName: resolvedCustomer.fullName,
      customerPhone: resolvedCustomer.phone,
      customerAddress: resolvedCustomer.address,
      customerCompanyOrTin: resolvedCustomer.companyOrTin,
      receiptNote: resolvedCustomer.receiptNote,
      currencyCode: orderCurrency,
      taxLabel: orderTaxLabel,
      taxRatePercent: orderTaxRate,
      taxMode: orderTaxMode,
      referenceId: digest.referenceId,
      transactionHash: digest.transactionHash,
      footerNote: activeBusiness.receiptFooterNote,
    });
  }, [
    order,
    resolvedCustomer,
    printFormat,
    activeCurrencyCode,
    activeBusiness,
    activeGlobalCountry,
    currentTenant?.businessName,
    activeBranch?.name,
    activeBranch?.address,
    activeBranch?.phone,
    printerState.deviceName,
  ]);

  useEffect(() => {
    setRegisteredPrintableReceipt(resolvedPrintPayload);
    return () => {
      setRegisteredPrintableReceipt(null);
    };
  }, [resolvedPrintPayload]);

  if (!order || !resolvedCustomer) return null;

  const customerRows = buildReceiptCustomerDisplayRows(resolvedCustomer);

  const handleSaveCustomerEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = normalizeReceiptCustomerDetails({
      customerId: resolvedCustomer.customerId,
      fullName: editDraft.fullName,
      phone: editDraft.phone,
      email: editDraft.email,
      companyOrTin: editDraft.companyOrTin,
      address: editDraft.address,
      receiptNote: editDraft.receiptNote,
    });
    updateReceiptCustomerDetails(order.id, updated, { saveToCrm: saveEditedToCrm });
    setWhatsappPhone(updated.phone || '');
    setCustomerEmail(updated.email || '');
    setActiveDigitalPanel(null);
    setPrintStatusMsg(`✓ Receipt customer updated: ${updated.fullName}`);
  };

  const storeName = currentTenant?.businessName || 'MbiteOS Retail & Hospitality';
  const branchName = activeBranch?.name || 'Main Store Outlet';

  const handleSelectPrintFormat = (fmt: ReceiptPrintPaperFormat) => {
    setPrintFormat(fmt);
    if (fmt === '58mm' || fmt === '80mm') {
      updatePrinterConfig({ paperWidth: fmt as ThermalPaperWidth });
    }
  };

  const handlePrint = async (formatOverride?: ReceiptPrintPaperFormat) => {
    const targetFormat = formatOverride || printFormat;
    if (formatOverride) {
      handleSelectPrintFormat(formatOverride);
    }

    if (targetFormat !== 'A4') {
      const res = await printOrderReceipt(order, {
        triggerBrowserPrintFallback: false,
      });
      setPrintStatusMsg(
        `✓ Sent receipt to ${targetFormat} printer (${res.byteBuffer.length} ESC/POS bytes)`
      );
    } else {
      setPrintStatusMsg('✓ Sent A4 receipt to system print dialog');
    }

    if (resolvedPrintPayload) {
      printReceiptWithSheet(resolvedPrintPayload, targetFormat);
      return;
    }

    triggerIsolatedDomPrint({
      sourceElement: printableReceiptRef.current,
      pageCssRule: getReceiptPrintPageCssRule(targetFormat),
      contentWidthCss:
        targetFormat === '58mm' ? '58mm' : targetFormat === 'A4' ? '100%' : '80mm',
      contentPaddingCss:
        targetFormat === '58mm' ? '4mm' : targetFormat === 'A4' ? '0' : '6mm',
    });
  };

  const handleTestPrint = () => {
    const testSlip = buildTestSlipPayload({
      format: printFormat,
      storeName,
      branchName,
      currencyCode: currency,
      logoDataUrl: activeBusiness.logoDataUrl,
      showLogo: activeBusiness.showLogoOnReceipt !== false,
    });
    printReceiptWithSheet(testSlip, printFormat);
    setPrintStatusMsg(`✓ Test print dispatched for ${printFormat} paper format`);
  };

  const handleDownloadHtmlReceipt = () => {
    if (!resolvedPrintPayload) return;
    const html = buildStandaloneReceiptHtml(resolvedPrintPayload);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `receipt-${order.receiptNumber || order.id}.html`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setPrintStatusMsg(`✓ Standalone HTML receipt downloaded (${order.receiptNumber})`);
  };

  const handleKickDrawer = async () => {
    const res = await kickCashDrawer();
    setPrintStatusMsg(`✓ ${res.message}`);
  };

  const currency = order.currencyCode || order.currency || activeCurrencyCode || 'USD';
  const formatAmt = (val: number) => formatAmount(val, currency);

  const secureDigest = computeTamperProofHash(order, 'SHIFT-01');

  const isPartOrCredit =
    Boolean(order.isCreditOrPartPayment) ||
    order.paymentMethod === 'part_payment_credit' ||
    (order.balanceDue !== undefined && order.balanceDue > 0);

  const taxLabel = order.taxLabel || activeBusiness.taxLabel || activeGlobalCountry.taxLabel || 'VAT';
  const taxRatePercent = order.taxRatePercent ?? activeBusiness.taxRatePercent ?? activeGlobalCountry.defaultTaxRate;
  const taxMode = order.taxMode || activeBusiness.taxMode || activeGlobalCountry.defaultTaxMode;

  const handleDownloadPdfReceipt = () => {
    try {
      const filename = downloadReceiptPdf({
        storeName,
        branchName,
        branchAddress: activeBranch?.address || '',
        branchPhone: activeBranch?.phone || '',
        tinNumber: activeBusiness.taxRegistrationNumber,
        taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
        taxLabel,
        taxRatePercent,
        taxMode,
        paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
        dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
        order,
        currency,
        shiftId: 'SHIFT-01',
        posTerminalLabel: printerState.deviceName || 'POS Terminal #1',
        bankName: order.assignedBankName || 'Primary Bank Account',
        bankAccountNumber: order.assignedBankAccountNumber || '',
        businessVertical,
        receiptLanguage,
        uiLanguage,
        loyaltyEnabled: activeBusinessRules.loyalty.enabled,
        logoDataUrl: activeBusiness.logoDataUrl,
        showLogoOnReceipt: activeBusiness.showLogoOnReceipt !== false,
        receiptFooterNote: activeBusiness.receiptFooterNote,
      });
      setPrintStatusMsg(`✓ Immutable PDF receipt generated & downloaded: ${filename} (${secureDigest.referenceId})`);
    } catch (err: any) {
      setPrintStatusMsg(`✕ PDF generation error: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleDownloadWaybill = () => {
    try {
      const filename = downloadWaybillPdf({
        storeName,
        branchName,
        branchAddress: activeBranch?.address || '',
        branchPhone: activeBranch?.phone || '',
        paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
        dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
        order,
        businessVertical,
        receiptLanguage,
        uiLanguage,
      });
      setPrintStatusMsg(`✓ Price-free Waybill / Delivery Note PDF downloaded: ${filename}`);
    } catch (err: any) {
      setPrintStatusMsg(`✕ Waybill PDF generation error: ${err?.message || 'Unknown error'}`);
    }
  };

  const handleSendWhatsAppReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    const secureWa = buildSecurePdfWhatsAppDispatchUrl(whatsappPhone, {
      storeName,
      branchName,
      branchAddress: activeBranch?.address,
      tinNumber: activeBusiness.taxRegistrationNumber,
      taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
      taxLabel,
      taxRatePercent,
      taxMode,
      paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
      dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
      order,
      currency,
      shiftId: 'SHIFT-01',
      businessVertical,
      loyaltyEnabled: activeBusinessRules.loyalty.enabled,
      logoDataUrl: activeBusiness.logoDataUrl,
      showLogoOnReceipt: activeBusiness.showLogoOnReceipt !== false,
      receiptFooterNote: activeBusiness.receiptFooterNote,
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
      tinNumber: activeBusiness.taxRegistrationNumber,
      taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
      taxLabel,
      taxRatePercent,
      taxMode,
      paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
      dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
      order,
      currency,
      shiftId: 'SHIFT-01',
      businessVertical,
      loyaltyEnabled: activeBusinessRules.loyalty.enabled,
      logoDataUrl: activeBusiness.logoDataUrl,
      showLogoOnReceipt: activeBusiness.showLogoOnReceipt !== false,
      receiptFooterNote: activeBusiness.receiptFooterNote,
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
    loyaltyEnabled: activeBusinessRules.loyalty.enabled,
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

  const is58mm = printFormat === '58mm';
  const isA4 = printFormat === 'A4';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/55 backdrop-blur-xs print:hidden">
      <div className="bg-white dark:bg-[#111113] rounded-2xl shadow-2xl max-w-lg w-full max-h-[94vh] flex flex-col overflow-hidden border border-[#E4E4E7] dark:border-[#27272A]">
        {/* Modal Header */}
        <div className="px-5 py-3.5 bg-[#09090B] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#10B981]" />
            <div>
              <span className="font-mono font-bold text-xs tracking-wider uppercase block">
                {printFormat.toUpperCase()} RECEIPT READY
              </span>
              <span className="font-mono text-[10px] text-zinc-400">
                {subscription.tier === 'Starter' ? 'Digital & System Print' : printerState.deviceName} ·{' '}
                {order.receiptNumber}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {/* 58mm / 80mm / A4 Paper Format Switcher */}
            <div className="flex items-center bg-zinc-900 border border-zinc-700 rounded-lg p-0.5 font-mono text-[10px]">
              {(['58mm', '80mm', 'A4'] as ReceiptPrintPaperFormat[]).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => handleSelectPrintFormat(w)}
                  className={`px-2 py-0.5 rounded font-bold cursor-pointer transition ${
                    printFormat === w
                      ? 'bg-[#10B981] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-zinc-400 hover:text-white transition-colors p-1 rounded-md cursor-pointer"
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
                data-testid="receipt-edit-customer-btn"
                onClick={() =>
                  setActiveDigitalPanel(activeDigitalPanel === 'customer' ? null : 'customer')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                  activeDigitalPanel === 'customer'
                    ? 'bg-[#09090B] text-white border-[#09090B]'
                    : 'bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border-[#E4E4E7]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t('receipt.editCustomer')}</span>
              </button>

              <button
                type="button"
                data-testid="receipt-whatsapp-panel-btn"
                onClick={() =>
                  setActiveDigitalPanel(activeDigitalPanel === 'whatsapp' ? null : 'whatsapp')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                  activeDigitalPanel === 'whatsapp'
                    ? 'bg-[#10B981] text-white border-[#10B981]'
                    : 'bg-[#10B981]/[0.08] hover:bg-[#10B981]/15 text-[#09090B] border-[#10B981]/30'
                }`}
              >
                <MessageSquare
                  className={`w-3.5 h-3.5 ${
                    activeDigitalPanel === 'whatsapp' ? 'text-white' : 'text-[#10B981]'
                  }`}
                />
                <span>WhatsApp PDF</span>
              </button>

              <button
                type="button"
                data-testid="receipt-email-panel-btn"
                onClick={() =>
                  setActiveDigitalPanel(activeDigitalPanel === 'email' ? null : 'email')
                }
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer border ${
                  activeDigitalPanel === 'email'
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-[#2563EB]/[0.08] hover:bg-[#2563EB]/15 text-[#09090B] border-[#2563EB]/30'
                }`}
              >
                <Mail
                  className={`w-3.5 h-3.5 ${
                    activeDigitalPanel === 'email' ? 'text-white' : 'text-[#2563EB]'
                  }`}
                />
                <span>Email PDF</span>
              </button>

              <button
                type="button"
                data-testid="receipt-download-pdf-btn"
                onClick={handleDownloadPdfReceipt}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Download client-side generated tamper-proof PDF"
              >
                <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{t('receipt.downloadPdf')}</span>
              </button>

              <button
                type="button"
                data-testid="receipt-download-html-btn"
                onClick={handleDownloadHtmlReceipt}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Download standalone printable HTML receipt"
              >
                <Download className="w-3.5 h-3.5 text-zinc-600" />
                <span>Download HTML</span>
              </button>

              <button
                type="button"
                data-testid="receipt-download-waybill-btn"
                onClick={handleDownloadWaybill}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Download price-free A4 Waybill / Delivery Note PDF for warehouse & drivers"
              >
                <Truck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>{t('receipt.downloadWaybill')}</span>
              </button>

              <button
                type="button"
                data-testid="receipt-print-80mm-btn"
                onClick={() => void handlePrint('80mm')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-zinc-700" />
                <span>Print Thermal 80mm</span>
              </button>

              <button
                type="button"
                data-testid="receipt-print-a4-btn"
                onClick={() => void handlePrint('A4')}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Print A4</span>
              </button>

              <button
                type="button"
                data-testid="receipt-test-print-btn"
                onClick={handleTestPrint}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] inline-flex items-center gap-1.5 cursor-pointer transition"
                title="Print a quick test slip to verify printer alignment"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Test Print</span>
              </button>
            </div>
          </div>

          {/* Inline Post-Checkout Customer Details Editor */}
          {activeDigitalPanel === 'customer' && (
            <form
              data-testid="receipt-edit-customer-panel"
              onSubmit={handleSaveCustomerEdit}
              className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
                  <User className="w-3 h-3 text-[#2563EB]" />
                  <span>Edit Customer Details on Receipt</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveDigitalPanel(null)}
                  className="text-zinc-400 hover:text-[#09090B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  data-testid="receipt-edit-name-input"
                  placeholder="Customer Name (leave blank for Walk-In)"
                  value={editDraft.fullName}
                  onChange={(e) => setEditDraft((d) => ({ ...d, fullName: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
                />
                <input
                  type="tel"
                  data-testid="receipt-edit-phone-input"
                  placeholder="Phone / WhatsApp"
                  value={editDraft.phone}
                  onChange={(e) => setEditDraft((d) => ({ ...d, phone: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
                />
                <input
                  type="email"
                  data-testid="receipt-edit-email-input"
                  placeholder="Email (optional)"
                  value={editDraft.email}
                  onChange={(e) => setEditDraft((d) => ({ ...d, email: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
                />
                <input
                  type="text"
                  data-testid="receipt-edit-company-input"
                  placeholder="Company Name / TIN (optional)"
                  value={editDraft.companyOrTin}
                  onChange={(e) => setEditDraft((d) => ({ ...d, companyOrTin: e.target.value }))}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
                />
              </div>

              <input
                type="text"
                data-testid="receipt-edit-address-input"
                placeholder="Billing / Delivery Address (optional)"
                value={editDraft.address}
                onChange={(e) => setEditDraft((d) => ({ ...d, address: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
              />

              <input
                type="text"
                data-testid="receipt-edit-note-input"
                placeholder="Receipt Note (e.g. PO #402, Picked up by driver)"
                value={editDraft.receiptNote}
                onChange={(e) => setEditDraft((d) => ({ ...d, receiptNote: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B] focus:border-[#09090B] focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveEditedToCrm}
                    onChange={(e) => setSaveEditedToCrm(e.target.checked)}
                    className="rounded cursor-pointer"
                  />
                  <span>Save to CRM</span>
                </label>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveDigitalPanel(null)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-zinc-600 text-[11px] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="receipt-save-customer-btn"
                    className="px-3.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </form>
          )}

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

        {/* Receipt Body (Stylized 58mm / 80mm / A4 Receipt) */}
        <div className="p-5 overflow-y-auto bg-[#F7F7F5] dark:bg-[#09090B] flex justify-center">
          <div
            id="thermal-receipt-printable"
            ref={printableReceiptRef}
            dir={receiptLabels.isRtlReceipt ? 'rtl' : 'ltr'}
            className={`w-full ${
              is58mm
                ? 'max-w-[265px] p-3.5 text-[11px]'
                : isA4
                ? 'max-w-[440px] p-6 text-xs'
                : 'max-w-[365px] p-5 text-xs'
            } bg-white shadow-xs border border-[#E4E4E7] text-[#09090B] ${
              receiptLabels.isBilingualEnAr || receiptLabels.isRtlReceipt ? 'font-arabic' : 'font-mono'
            } leading-relaxed transition-all`}
          >
            {/* Store Branding & Localized / Bilingual Header */}
            <div className="text-center pb-3.5 border-b border-dashed border-slate-400">
              {activeBusiness.showLogoOnReceipt !== false && activeBusiness.logoDataUrl && (
                <img
                  src={activeBusiness.logoDataUrl}
                  alt={`${storeName} logo`}
                  data-testid="thermal-receipt-store-logo"
                  className="mbite-receipt-logo"
                  style={{
                    maxHeight: '44px',
                    width: 'auto',
                    maxWidth: '160px',
                    objectFit: 'contain',
                    display: 'block',
                    margin: '0 auto 6px',
                  }}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
              <div
                data-testid="thermal-receipt-doc-header"
                className="inline-block px-2.5 py-0.5 mb-1.5 rounded bg-[#09090B] text-white text-[10px] font-bold tracking-wide"
              >
                {receiptLabels.officialReceipt}
              </div>
              <h2
                className={`${
                  is58mm ? 'text-xs' : 'text-base'
                } font-extrabold uppercase tracking-tight text-slate-900`}
              >
                {storeName.toUpperCase()}
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {activeBranch?.address || 'Main Store Outlet'}
              </p>
              <p dir="ltr" className="text-[10px] text-slate-500 mt-0.5 font-mono">
                {activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel}:{' '}
                {activeBusiness.taxRegistrationNumber || 'On File'} •{' '}
                {printFormat.toUpperCase()} ({is58mm ? '32c' : isA4 ? 'A4' : '48c'})
              </p>
              {activeBusiness.receiptHeaderNote?.trim() && (
                <p className="text-[10px] text-slate-600 mt-1 px-2 leading-snug">
                  {activeBusiness.receiptHeaderNote.trim()}
                </p>
              )}
              {isPartOrCredit && (
                <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#2563EB] text-white font-bold text-[10px] uppercase tracking-wider">
                  <span>
                    {(order.amountPaidToday || 0) > 0
                      ? receiptLabels.partPaid
                      : receiptLabels.creditSale}
                  </span>
                </div>
              )}
              {order.priceTier === 'wholesale' && (
                <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25 font-mono font-bold text-[9.5px] uppercase">
                  <span>WHOLESALE TRADE PRICING</span>
                </div>
              )}
            </div>

            {/* Receipt & Active Shift Bank + POS Terminal Meta */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{receiptLabels.receiptNo}:</span>
                <span dir="ltr" className="font-mono font-bold text-slate-900">{order.receiptNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{receiptLabels.dateTime}:</span>
                <span dir="ltr" className="font-mono tabular-nums">{formattedDate}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{receiptLabels.cashier}:</span>
                <span className="font-semibold text-slate-900">{order.cashierName}</span>
              </div>

              {/* Active Shift's Assigned Bank Name, Account Number & POS Terminal Label */}
              <div className="mt-1.5 pt-1.5 border-t border-slate-200 space-y-1 bg-[#F8FAFC] p-2 rounded border border-[#E2E8F0]">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-700">
                  <Landmark className="w-3 h-3 text-emerald-600" />
                  <span>Shift Bank &amp; Terminal Binding:</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">POS Terminal:</span>
                  <span dir="ltr" className="font-mono font-bold text-slate-900">
                    {order.terminalIdentifier || order.terminalId || 'POS Terminal #1'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Settlement Bank:</span>
                  <span className="font-bold text-slate-900">
                    {order.assignedBankName ||
                      (order.shiftBankAccountLabel
                        ? order.shiftBankAccountLabel.split('•')[0].trim()
                        : 'Primary Bank Account')}
                  </span>
                </div>
                {(order.assignedBankAccountNumber || order.shiftBankAccountLabel) && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Account No:</span>
                    <span dir="ltr" className="font-mono font-extrabold text-slate-900 tabular-nums">
                      {order.assignedBankAccountNumber ||
                        (order.shiftBankAccountLabel && order.shiftBankAccountLabel.includes('•')
                          ? order.shiftBankAccountLabel.split('•')[1].trim()
                          : '')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Structured Customer / Bill To Block */}
            <div
              data-testid="receipt-customer-details-block"
              className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]"
            >
              <div className="font-bold uppercase text-[10px] text-slate-500 flex items-center gap-1">
                <User className="w-3 h-3 text-[#2563EB]" />
                <span>{receiptLabels.customerBillTo}:</span>
              </div>
              {customerRows.map((row) => (
                <div key={row.key} className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">{row.label}:</span>
                  <span
                    dir={row.key === 'phone' || row.key === 'companyOrTin' ? 'ltr' : undefined}
                    className={`text-end break-words ${
                      row.key === 'fullName'
                        ? 'font-bold text-slate-900'
                        : row.key === 'companyOrTin' || row.key === 'phone'
                          ? 'font-mono font-semibold text-slate-900'
                          : 'text-slate-800'
                    }`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Itemized Table + Captured IMEI / Serial Numbers + Warranty */}
            <div className="py-3 border-b border-dashed border-slate-400">
              <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase pb-1 border-b border-slate-200">
                <span>Item &amp; {preferSerialLabel ? 'Serial Number' : 'Serial/IMEI'}</span>
                <span className="text-right">Qty x Price = Total</span>
              </div>
              <div className="space-y-2.5 pt-2 text-[11px]">
                {order.items.map((item, index) => {
                  const pricing = computeCartItemPricing(
                    item,
                    item.priceTier || order.priceTier || 'retail'
                  );
                  const unitPrice = item.effectiveUnitPrice ?? pricing.unitPrice;
                  const lineTotal = unitPrice * item.quantity;
                  const warrantyMonths =
                    item.product.warrantyMonths ?? item.product.warrantyPeriodMonths ?? 0;
                  const warrantyLabel =
                    warrantyMonths > 0
                      ? computeWarrantyExpiryDateLabel(warrantyMonths, order.createdAt)
                      : null;

                  return (
                    <div key={index} className="space-y-0.5">
                      <div className="font-semibold text-slate-900">{item.product.name}</div>
                      <div className="flex justify-between text-slate-600 font-mono tabular-nums text-[10px]">
                        <span dir="ltr">
                          {item.quantity} {pricing.unitDisplayLabel} x {formatAmt(unitPrice)}
                          {item.priceTier === 'wholesale' ? ' (Wholesale)' : ''}
                        </span>
                        <span dir="ltr" className="font-bold text-slate-900">{formatAmt(lineTotal)}</span>
                      </div>
                      {formatDeviceSerialLines(item, preferSerialLabel).map((serialLine, sIdx) => (
                        <div
                          key={sIdx}
                          className="mt-1 px-2 py-1 rounded bg-[#09090B] text-white font-mono font-bold text-[10px] tracking-wide flex items-center justify-between gap-2"
                        >
                          <span className="inline-flex items-center gap-1">
                            <QrCode className="w-3 h-3 text-[#10B981] shrink-0" />
                            <span dir="ltr">{serialLine}</span>
                          </span>
                          <span className="text-[9px] text-[#10B981] uppercase shrink-0">
                            WARRANTY BOUND
                          </span>
                        </div>
                      ))}
                      {warrantyLabel && (
                        <div
                          data-testid="receipt-item-warranty-line"
                          className="mt-1 px-2 py-0.5 rounded bg-[#10B981]/10 border border-[#10B981]/30 text-[#09090B] font-mono font-bold text-[10px]"
                        >
                          {warrantyLabel}
                        </div>
                      )}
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
            <div
              data-testid="thermal-receipt-totals-block"
              className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px] tabular-nums"
            >
              <div className="flex justify-between gap-2 text-slate-600">
                <span>{receiptLabels.subtotal}:</span>
                <span dir="ltr" className="font-mono">{formatAmt(order.subtotal)}</span>
              </div>
              <div className="flex justify-between gap-2 text-slate-600">
                <span>
                  {receiptLabels.tax} ({taxRatePercent}%{taxMode === 'inclusive' ? ' incl.' : ''}):
                </span>
                <span dir="ltr" className="font-mono">{formatAmt(order.vatAmount)}</span>
              </div>

              {(order.promoDiscountAmount || 0) > 0 && (
                <div
                  data-testid="receipt-promo-discount-line"
                  className="flex justify-between items-start gap-2 text-[#059669] font-bold"
                >
                  <span className="min-w-0">
                    Promo Discount
                    {order.promoCampaignName
                      ? ` (${order.promoCampaignName}${order.promoCodeUsed ? ` · ${order.promoCodeUsed}` : ''})`
                      : order.promoCodeUsed
                      ? ` (${order.promoCodeUsed})`
                      : ''}
                    :
                  </span>
                  <span dir="ltr" className="font-mono whitespace-nowrap shrink-0">-{formatAmt(order.promoDiscountAmount || 0)}</span>
                </div>
              )}

              {(order.manualDiscountAmount || 0) > 0 && (
                <div className="flex justify-between items-start gap-2 text-zinc-700 font-semibold">
                  <span>Manual Discount:</span>
                  <span dir="ltr" className="font-mono whitespace-nowrap shrink-0">-{formatAmt(order.manualDiscountAmount || 0)}</span>
                </div>
              )}

              {(order.loyaltyDiscountAmount || 0) > 0 && (
                <div
                  data-testid="receipt-loyalty-discount-line"
                  className="flex justify-between items-start gap-2 text-[#059669] font-bold"
                >
                  <span>Loyalty Points Redeemed ({order.loyaltyPointsRedeemed} pts):</span>
                  <span dir="ltr" className="font-mono whitespace-nowrap shrink-0">-{formatAmt(order.loyaltyDiscountAmount || 0)}</span>
                </div>
              )}

              {(order.giftCardAmountDeducted || 0) > 0 && (
                <div data-testid="receipt-giftcard-used-line" className="space-y-0.5">
                  <div className="flex justify-between items-start gap-2 text-[#2563EB] font-bold">
                    <span>Gift Card Used ({order.giftCardCodeRedeemed}):</span>
                    <span dir="ltr" className="font-mono whitespace-nowrap shrink-0">-{formatAmt(order.giftCardAmountDeducted || 0)}</span>
                  </div>
                  {order.giftCardRemainingBalanceAfter !== undefined && (
                    <div
                      data-testid="receipt-giftcard-remaining-line"
                      className="flex justify-between items-start gap-2 text-[10px] text-zinc-600 font-semibold"
                    >
                      <span>Gift Card Remaining Balance:</span>
                      <span dir="ltr" className="font-mono text-[#09090B] whitespace-nowrap shrink-0">
                        {formatAmt(order.giftCardRemainingBalanceAfter)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {order.storeCreditApplied && order.storeCreditApplied > 0 && (
                <div className="flex justify-between items-start gap-2 text-[#2563EB] font-bold">
                  <span>Store Credit Applied:</span>
                  <span dir="ltr" className="font-mono whitespace-nowrap shrink-0">-{formatAmt(order.storeCreditApplied)}</span>
                </div>
              )}

              <div className="flex justify-between gap-2 text-sm font-black text-slate-900 pt-1 border-t border-slate-200">
                <span>{isPartOrCredit ? `${receiptLabels.totalBill}:` : `${receiptLabels.totalPaid}:`}</span>
                <span dir="ltr" className="font-mono">{formatAmt(order.totalAmount)}</span>
              </div>

              {isPartOrCredit && (
                <div
                  data-testid="receipt-part-payment-summary"
                  className="mt-2 p-2.5 rounded-lg bg-[#2563EB]/[0.06] border border-[#2563EB]/25 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 font-bold text-[#2563EB]">
                    <span>{receiptLabels.paidToday} ({order.depositPaymentMethod || 'Cash'}):</span>
                    <span dir="ltr" className="font-mono">{formatAmt(order.amountPaidToday || 0)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 font-extrabold text-[#E11D48]">
                    <span>{receiptLabels.balanceDue}:</span>
                    <span dir="ltr" className="font-mono">
                      {formatAmt(
                        order.balanceDue ?? Math.max(0, order.totalAmount - (order.amountPaidToday || 0))
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-600 pt-0.5 border-t border-[#2563EB]/15">
                    <span>{receiptLabels.balanceDueDate}:</span>
                    <span dir="ltr" className="font-mono font-bold text-[#09090B]">
                      {order.balanceDueDate || 'On Demand'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Customer Loyalty Points Balance & Multichannel Summary (hidden when rules.loyalty.enabled === false) */}
            {activeBusinessRules.loyalty.enabled && (
              <div
                data-testid="receipt-loyalty-section"
                className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]"
              >
                <div className="font-bold uppercase text-[10px] text-slate-500 flex items-center gap-1">
                  <Award className="w-3 h-3 text-emerald-600" />
                  <span>Customer Loyalty &amp; Rewards Ledger:</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Customer:</span>
                  <span className="font-bold text-slate-900 text-right">
                    {resolvedCustomer.phone
                      ? `${resolvedCustomer.fullName} (${resolvedCustomer.phone})`
                      : resolvedCustomer.fullName}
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
            )}

            {/* Sold / Reloaded Gift Cards Issued on This Receipt */}
            {order.soldGiftCardCodes && order.soldGiftCardCodes.length > 0 && (
              <div
                data-testid="receipt-sold-giftcards-section"
                className="py-2.5 border-b border-dashed border-slate-400 space-y-2 text-[11px]"
              >
                <div className="font-bold uppercase text-[10px] text-[#2563EB] flex items-center gap-1.5">
                  <Gift className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Gift Cards Issued / Reloaded ({order.soldGiftCardCodes.length})</span>
                </div>
                {order.soldGiftCardCodes.map((soldGc) => {
                  const gcCode = soldGc.code;
                  const matchedCard = giftCards.find(
                    (gc) => gc.code.toUpperCase() === gcCode.toUpperCase()
                  );
                  const cardBalance = matchedCard
                    ? matchedCard.availableBalance ?? matchedCard.currentBalance
                    : soldGc.amount || order.giftCardLiabilitySold || 0;
                  const recipientName = matchedCard?.recipientName || soldGc.recipientName;
                  const recipientPhone = matchedCard?.recipientPhone || soldGc.recipientPhone;
                  const waUrl = matchedCard
                    ? buildGiftCardWhatsAppShareUrl(
                        matchedCard,
                        activeBusiness.name || currentTenant.businessName,
                        order.currency || activeCurrencyCode
                      )
                    : null;
                  const isQrExpanded = expandedQrGiftCardCode === gcCode;

                  return (
                    <div
                      key={gcCode}
                      className="p-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-extrabold text-xs text-[#09090B]">
                            {gcCode}
                          </div>
                          {recipientName && (
                            <div className="text-[10px] text-zinc-500">
                              For {recipientName}
                              {recipientPhone ? ` · ${recipientPhone}` : ''}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-[9px] uppercase font-mono text-zinc-400">
                            {soldGc.mode === 'top_up' ? 'Reloaded Bal' : 'Balance'}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono font-black text-xs text-[#10B981] tabular-nums"
                          >
                            {formatAmt(cardBalance)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-1.5 px-2 rounded-lg bg-[#10B981] hover:bg-[#059669] text-white text-[10px] font-bold inline-flex items-center justify-center gap-1 transition"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>Send Card on WhatsApp</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedQrGiftCardCode(isQrExpanded ? null : gcCode)
                          }
                          className="py-1.5 px-2.5 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] text-[10px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <QrCode className="w-3 h-3 text-[#2563EB]" />
                          <span>{isQrExpanded ? 'Hide QR' : 'View QR Gift Card'}</span>
                        </button>
                      </div>

                      {isQrExpanded && (
                        <div className="pt-2.5 border-t border-[#E4E4E7] flex flex-col items-center gap-2">
                          <PaymentQrBox
                            value={gcCode}
                            size={132}
                            errorCorrectionLevel="Q"
                            fallbackTitle="Gift Card QR Unavailable"
                            label="Scan at counter to redeem"
                          />
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-extrabold text-[#09090B] select-all">
                              {gcCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                  navigator.clipboard.writeText(gcCode).catch(() => undefined);
                                }
                                setCopiedGiftCardCode(gcCode);
                                setTimeout(() => setCopiedGiftCardCode(null), 1600);
                              }}
                              className="px-1.5 py-0.5 rounded border border-[#E4E4E7] bg-white text-[9.5px] font-semibold text-[#09090B] hover:bg-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                            >
                              {copiedGiftCardCode === gcCode ? (
                                <>
                                  <Check className="w-2.5 h-2.5 text-[#10B981]" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-2.5 h-2.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Payment Method & Settlement Details */}
            <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
              <div className="font-bold uppercase text-[10px] text-slate-500">Payment Log:</div>
              <div className="flex justify-between tabular-nums">
                <span className="capitalize text-slate-600">Method:</span>
                <span className="font-bold text-slate-900 uppercase">
                  {order.paymentMethod.replace(/_/g, ' ')}
                </span>
              </div>
              {order.cardPaymentMeta && (
                <div
                  data-testid="thermal-card-stamp"
                  className="mt-1 px-2 py-1 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-[10px] font-mono font-bold text-[#09090B]"
                >
                  {formatCardPaymentStamp(order.cardPaymentMeta)}
                </div>
              )}
              {order.ageVerified && (
                <div
                  data-testid="thermal-age-verified"
                  className="mt-1 px-2 py-1 rounded bg-[#10B981]/10 border border-[#10B981]/30 text-[10px] font-bold text-[#059669] flex items-center justify-between"
                >
                  <span>ID Verified ({order.ageVerified.minAge}+)</span>
                  <span className="font-mono">{order.ageVerified.verifiedBy}</span>
                </div>
              )}
              {order.rrn && (
                <div className="flex justify-between text-[10px] text-slate-600">
                  <span>Terminal Ref / RRN:</span>
                  <span className="font-mono font-bold">{order.rrn}</span>
                </div>
              )}
            </div>

            {/* Anti-Tamper Security Audit Trail */}
            <div className="mt-3 p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] text-left space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#09090B] uppercase">
                <Lock className="w-3 h-3 text-[#2563EB] shrink-0" />
                <span>Verified Receipt Reference</span>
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
              {activeBusiness.receiptFooterNote?.trim() && (
                <div className="text-[10px] text-zinc-600 pt-1 leading-snug px-2">
                  {activeBusiness.receiptFooterNote.trim()}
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
        <div className="px-5 py-3.5 bg-white dark:bg-[#111113] border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleKickDrawer}
            className="px-3 py-2 text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] bg-[#F7F7F5] dark:bg-[#18181B] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            title="Open cash drawer"
          >
            <Zap className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Kick Drawer</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestPrint}
              className="px-3 py-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Test Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              data-testid="receipt-primary-print-btn"
              onClick={() => void handlePrint()}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-white dark:text-[#09090B] bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 rounded-xl transition-colors cursor-pointer tactile-btn-shadow"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt ({printFormat})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Test Calibration Slip */}
      <div
        ref={printableTestReceiptRef}
        className="hidden bg-white text-[#09090B] font-mono text-xs p-3"
      >
        <div className="text-center border-b border-dashed border-zinc-400 pb-2">
          {activeBusiness.showLogoOnReceipt !== false && activeBusiness.logoDataUrl && (
            <img
              src={activeBusiness.logoDataUrl}
              alt={`${storeName} logo`}
              className="mbite-receipt-logo"
              style={{
                maxHeight: '44px',
                width: 'auto',
                maxWidth: '160px',
                objectFit: 'contain',
                display: 'block',
                margin: '0 auto 6px',
              }}
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}
          <div className="font-extrabold text-sm uppercase">{storeName}</div>
          <div className="text-[10px] text-zinc-600">{branchName}</div>
          <div className="mt-1 inline-block px-2 py-0.5 bg-[#09090B] text-white text-[10px] font-bold">
            PRINTER TEST SLIP ({printFormat.toUpperCase()})
          </div>
        </div>
        <div className="py-2 space-y-1 border-b border-dashed border-zinc-400 text-[11px]">
          <div className="flex justify-between">
            <span>Paper Width:</span>
            <span className="font-bold">{printFormat.toUpperCase()}</span>
          </div>
          <div className="flex justify-between">
            <span>Alignment Check:</span>
            <span className="font-bold">OK</span>
          </div>
          <div className="flex justify-between">
            <span>Sample Line Total:</span>
            <span className="font-bold">{formatAmt(12500)}</span>
          </div>
        </div>
        <div className="py-2.5 flex flex-col items-center gap-1.5">
          <PaymentQrBox
            value={`MBITE-TEST-${printFormat.toUpperCase()}`}
            size={84}
            errorCorrectionLevel="M"
            label="QR Scan Check"
          />
          <div className="text-[10px] text-center text-zinc-600">
            Verify text crispness, borders, and QR scan above.
          </div>
        </div>
      </div>
    </div>
  );
};
