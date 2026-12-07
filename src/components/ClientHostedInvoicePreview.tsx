import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  MessageSquare,
  ShieldCheck,
  X,
  Clock,
  FileCode2,
} from 'lucide-react';
import { B2BInvoice, BankAccount, Branch, BusinessEntity } from '../types/paysync';
import { formatMoney } from '../utils/formatMoney';
import { buildQrMatrixGrid } from '../utils/posRewardsAndPromosLogic';
import { calculateInvoiceFinancials, generateFiscalIrn } from '../utils/b2bInvoicingLogic';
import {
  downloadB2BInvoicePdf,
  downloadUbl21JsonFile,
} from '../utils/b2bInvoicePdfGenerator';

interface ClientHostedInvoicePreviewProps {
  invoice: B2BInvoice;
  business?: BusinessEntity | null;
  branch?: Branch | null;
  bankAccount?: BankAccount | null;
  standalone?: boolean;
  onClose?: () => void;
  onViewed?: (invoiceId: string) => void;
  onPayOnline: (params: {
    invoiceId: string;
    amount: number;
    paymentChannel: string;
    reference: string;
    milestoneId?: string;
  }) => { ok: boolean; error?: string };
}

const QrCodeSvg: React.FC<{ payload: string; size?: number }> = ({ payload, size = 96 }) => {
  const matrix = useMemo(() => buildQrMatrixGrid(payload, 'M'), [payload]);
  if (!matrix.length) {
    return (
      <div className="px-2.5 py-2 rounded-lg border border-[#E4E4E7] bg-white text-[#09090B] font-mono text-[9px] shrink-0 max-w-[110px] break-all">
        {payload || 'QR unavailable'}
      </div>
    );
  }
  const q = 3;
  const viewBoxSize = matrix.length + q * 2;
  const pathData = matrix
    .map((row, r) =>
      row.map((cell, c) => (cell ? `M${c + q} ${r + q}h1v1h-1z` : '')).join('')
    )
    .join('');

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      shapeRendering="crispEdges"
      className="bg-white p-1 border border-[#E4E4E7] rounded-lg shrink-0"
      role="img"
      aria-label="Invoice fiscal verification QR code"
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
      <path d={pathData} fill="#09090B" />
    </svg>
  );
};

export const ClientHostedInvoicePreview: React.FC<ClientHostedInvoicePreviewProps> = ({
  invoice,
  business,
  branch,
  bankAccount,
  standalone = false,
  onClose,
  onViewed,
  onPayOnline,
}) => {
  const viewedFiredRef = useRef<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedGateway, setSelectedGateway] = useState<
    'Paystack' | 'Monnify' | 'Stripe Card' | 'M-Pesa'
  >(invoice.currencyCode === 'KES' ? 'M-Pesa' : invoice.currencyCode === 'NGN' ? 'Paystack' : 'Stripe Card');
  const [processingPay, setProcessingPay] = useState(false);
  const [paymentReceiptMsg, setPaymentReceiptMsg] = useState<string | null>(null);

  useEffect(() => {
    if (viewedFiredRef.current !== invoice.id) {
      viewedFiredRef.current = invoice.id;
      onViewed?.(invoice.id);
    }
  }, [invoice.id, onViewed]);

  const currency = invoice.currencyCode || business?.currencyCode || 'NGN';
  const taxIdLabel = business?.taxIdLabel || 'TIN';
  const taxLabel = business?.taxLabel || 'VAT';
  const irn =
    invoice.eInvoiceMeta.irn ||
    generateFiscalIrn(invoice.invoiceNumber, invoice.eInvoiceMeta.serviceId, invoice.issueDate);

  const fin = useMemo(
    () =>
      calculateInvoiceFinancials({
        lineItems: invoice.lineItems,
        whtEnabled: Boolean(invoice.whtApplied?.enabled),
        whtRatePercent: invoice.whtApplied?.ratePercent || 0,
        retentionPercent: invoice.retentionPercent || 0,
        stampDutyAmount: invoice.stampDutyAmount || 0,
        amountPaid: invoice.amountPaid,
        taxMode: business?.taxMode || 'exclusive',
      }),
    [invoice, business?.taxMode]
  );

  const nextDueMilestone = useMemo(
    () => invoice.milestones?.find((m) => m.status !== 'paid'),
    [invoice.milestones]
  );

  const amountToPayNow =
    nextDueMilestone && invoice.balanceDue > 0
      ? Math.min(invoice.balanceDue, nextDueMilestone.amount)
      : invoice.balanceDue;

  const whatsAppQuestionHref = useMemo(() => {
    const phone = (branch?.phone || '').replace(/[^\d]/g, '');
    const text = `Hello ${business?.name || 'Team'}, I have a question regarding Invoice ${invoice.invoiceNumber} (${formatMoney(invoice.balanceDue, currency)} due).`;
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [branch?.phone, business?.name, invoice.invoiceNumber, invoice.balanceDue, currency]);

  const handleConfirmOnlinePayment = () => {
    if (amountToPayNow <= 0) return;
    setProcessingPay(true);
    setTimeout(() => {
      const ref = `${selectedGateway.replace(/\s+/g, '').toUpperCase().slice(0, 6)}-${Date.now()
        .toString()
        .slice(-6)}`;
      const res = onPayOnline({
        invoiceId: invoice.id,
        amount: amountToPayNow,
        paymentChannel: `${selectedGateway} Online Checkout`,
        reference: ref,
        milestoneId: nextDueMilestone?.id,
      });
      setProcessingPay(false);
      if (res.ok) {
        setCheckoutOpen(false);
        setPaymentReceiptMsg(
          `Payment of ${formatMoney(amountToPayNow, currency)} confirmed via ${selectedGateway} (${ref}).`
        );
      }
    }, 350);
  };

  const paperCard = (
    <div
      data-testid="client-hosted-invoice-paper"
      className="bg-white text-[#09090B] w-full max-w-4xl mx-auto rounded-2xl border border-[#E4E4E7] shadow-sm overflow-hidden"
    >
      {/* Top Client Action Bar */}
      <div className="bg-[#F7F7F5] border-b border-[#E4E4E7] px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-zinc-600">
          <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
          <span className="font-semibold text-[#09090B]">Hosted Client Invoice</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-zinc-500">{invoice.invoiceNumber}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-[#2563EB]">{invoice.invoiceKind}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.balanceDue > 0.01 && invoice.status !== 'void' && (
            <button
              type="button"
              data-testid="client-pay-now-btn"
              onClick={() => setCheckoutOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>
                {nextDueMilestone
                  ? `Pay ${nextDueMilestone.label} (${formatMoney(amountToPayNow, currency)})`
                  : `Pay Full (${formatMoney(amountToPayNow, currency)})`}
              </span>
            </button>
          )}
          <button
            type="button"
            data-testid="client-download-pdf-btn"
            onClick={() =>
              downloadB2BInvoicePdf({ invoice, business, branch, bankAccount })
            }
            className="px-3 py-2 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Formal PDF</span>
          </button>
          <a
            href={whatsAppQuestionHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="client-whatsapp-question-link"
            className="px-3 py-2 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Ask a Question on WhatsApp</span>
          </a>
          {!standalone && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close hosted invoice preview"
              data-testid="client-preview-close-btn"
              className="p-2 rounded-lg text-zinc-500 hover:text-[#09090B] hover:bg-zinc-200/70 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {paymentReceiptMsg && (
        <div
          data-testid="client-payment-confirmed-banner"
          className="mx-6 mt-5 px-4 py-3 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 flex items-center gap-2.5 text-xs font-semibold text-[#065F46]"
        >
          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
          <span>{paymentReceiptMsg}</span>
        </div>
      )}

      {/* Printable White-Paper Invoice Body */}
      <div className="p-6 sm:p-8 space-y-7 bg-white text-[#09090B]">
        {/* Header: Seller Info + Fiscal E-Invoice QR Block */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-[#E4E4E7]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              {business?.showLogoOnReceipt !== false && business?.logoDataUrl ? (
                <img
                  src={business.logoDataUrl}
                  alt={business.name}
                  className="mbite-receipt-logo h-11 w-auto max-w-[140px] rounded-lg object-contain border border-[#E4E4E7] p-0.5 bg-white"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-[#09090B] text-white font-bold text-sm flex items-center justify-center">
                  {(business?.name || 'M').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold tracking-tight text-[#09090B]">
                  {business?.name || 'MbiteOS Merchant'}
                </h2>
                <p className="text-xs text-zinc-500">
                  {branch?.name}
                  {branch?.address ? ` · ${branch.address}` : ''}
                </p>
              </div>
            </div>
            <div className="pt-1 text-xs text-zinc-600 space-y-0.5">
              {business?.taxRegistrationNumber && (
                <div>
                  Seller {taxIdLabel}:{' '}
                  <span className="font-mono font-semibold text-[#09090B]">
                    {business.taxRegistrationNumber}
                  </span>
                </div>
              )}
              {(branch?.phone || business?.domain) && (
                <div className="text-zinc-500">
                  {[branch?.phone, business?.domain].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-4 sm:text-right">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                Commercial Invoice · {invoice.invoiceKind}
              </div>
              <div className="text-xl font-bold font-mono text-[#09090B] tabular-nums">
                {invoice.invoiceNumber}
              </div>
              <div className="text-xs text-zinc-600 font-mono">
                Issued {invoice.issueDate} · Due {invoice.dueDate}
              </div>
              {invoice.purchaseOrderRef && (
                <div className="text-xs text-zinc-600 font-mono">
                  PO Ref: {invoice.purchaseOrderRef}
                </div>
              )}
              <div className="text-[11px] font-mono text-[#2563EB] pt-1">IRN: {irn}</div>
              <div className="text-[11px] text-zinc-500">
                Structured E-Invoice Ready (Sandbox)
              </div>
            </div>
            <QrCodeSvg payload={invoice.eInvoiceMeta.qrPayload || irn} size={92} />
          </div>
        </div>

        {/* Buyer & Amount Due Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Billed To
            </div>
            <div className="text-sm font-bold text-[#09090B]">{invoice.customerName}</div>
            {invoice.customerTaxId && (
              <div className="text-xs text-zinc-600">
                Buyer {taxIdLabel}:{' '}
                <span className="font-mono font-semibold text-[#09090B]">
                  {invoice.customerTaxId}
                </span>
              </div>
            )}
            {invoice.customerAddress && (
              <div className="text-xs text-zinc-600">{invoice.customerAddress}</div>
            )}
            {(invoice.customerPhone || invoice.customerEmail) && (
              <div className="text-xs text-zinc-500">
                {[invoice.customerPhone, invoice.customerEmail].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>

          <div className="md:text-right space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              {invoice.balanceDue <= 0.01 ? 'Invoice Settled' : 'Net Balance Due Now'}
            </div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                invoice.balanceDue <= 0.01
                  ? 'text-[#10B981]'
                  : invoice.status === 'overdue'
                  ? 'text-[#E11D48]'
                  : 'text-[#09090B]'
              }`}
            >
              {formatMoney(invoice.balanceDue, currency)}
            </div>
            <div className="text-xs text-zinc-500">
              Status:{' '}
              <span className="font-semibold text-[#09090B] capitalize">
                {invoice.status.replace(/_/g, ' ')}
              </span>
              {invoice.retentionHeldAmount && invoice.retentionHeldAmount > 0 ? (
                <>
                  {' '}
                  · Contract Retention Held:{' '}
                  <span className="font-mono">
                    {formatMoney(invoice.retentionHeldAmount, currency)}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Milestone Progress Tracker (if applicable) */}
        {invoice.milestones && invoice.milestones.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Milestone Payment Schedule
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {invoice.milestones.map((m) => (
                <div
                  key={m.id}
                  className={`p-3.5 rounded-xl border ${
                    m.status === 'paid'
                      ? 'border-[#10B981]/40 bg-[#10B981]/5'
                      : m.status === 'due'
                      ? 'border-[#2563EB]/40 bg-[#2563EB]/5'
                      : 'border-[#E4E4E7] bg-[#F7F7F5]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#09090B]">{m.label}</span>
                    <span
                      className={`text-[11px] font-mono font-semibold uppercase ${
                        m.status === 'paid'
                          ? 'text-[#10B981]'
                          : m.status === 'due'
                          ? 'text-[#2563EB]'
                          : 'text-zinc-500'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-bold text-[#09090B] mt-1.5 tabular-nums">
                    {formatMoney(m.amount, currency)}
                  </div>
                  <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                    {m.status === 'paid' && m.paidAt ? `Paid ${m.paidAt}` : `Due ${m.dueDate}`}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Itemized Lines Table */}
        <div className="overflow-x-auto border border-[#E4E4E7] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Item / Description</th>
                <th className="py-2.5 px-3">HSN/ISIC</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Unit Price</th>
                <th className="py-2.5 px-3 text-right">Tax</th>
                <th className="py-2.5 px-4 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] text-xs">
              {invoice.lineItems.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#09090B]">{item.description}</div>
                    {(item.sku || (item.serialNumbers && item.serialNumbers.length > 0)) && (
                      <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                        {item.sku ? `SKU: ${item.sku}` : ''}
                        {item.serialNumbers && item.serialNumbers.length > 0
                          ? `${item.sku ? ' · ' : ''}S/N: ${item.serialNumbers.join(', ')}`
                          : ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono text-zinc-500">
                    {item.hsnOrIsicCode || '—'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700">
                    {item.qty} {item.unitCode}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-700">
                    {formatMoney(item.unitPrice, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-500">
                    {item.taxCategory === 'STANDARD'
                      ? `${item.taxRate}%`
                      : item.taxCategory === 'ZERO_RATED'
                      ? '0% Zero'
                      : 'Exempt'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#09090B]">
                    {formatMoney(item.lineTotal, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bottom Split: Bank Details & Totals / WHT Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#09090B]">
                <Landmark className="w-4 h-4 text-[#2563EB]" />
                <span>Bank Transfer Instructions</span>
              </div>
              {bankAccount ? (
                <div className="text-xs space-y-1 text-zinc-700">
                  <div>
                    Bank: <span className="font-semibold text-[#09090B]">{bankAccount.bankName}</span>
                  </div>
                  <div>
                    Account Name:{' '}
                    <span className="font-semibold text-[#09090B]">{bankAccount.accountName}</span>
                  </div>
                  <div>
                    Account Number:{' '}
                    <span className="font-mono font-bold text-[#09090B]">
                      {bankAccount.accountNumber}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 pt-1">
                    Use <span className="font-mono font-semibold">{invoice.invoiceNumber}</span> as
                    transfer narration.
                  </div>
                </div>
              ) : (
                <div className="text-xs text-zinc-600">
                  Reference <span className="font-mono font-semibold">{invoice.invoiceNumber}</span>{' '}
                  when sending bank payment or use the online payment button above.
                </div>
              )}
            </div>

            {invoice.notes && (
              <div className="text-xs text-zinc-600">
                <span className="font-semibold text-[#09090B]">Notes: </span>
                {invoice.notes}
              </div>
            )}

            <button
              type="button"
              onClick={() => downloadUbl21JsonFile({ invoice, business, branch })}
              className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Download Structured UBL 2.1 JSON</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal (Excl. Tax)</span>
              <span className="font-mono tabular-nums">{formatMoney(fin.subtotal, currency)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>{taxLabel} Total</span>
              <span className="font-mono tabular-nums">{formatMoney(fin.taxTotal, currency)}</span>
            </div>
            {fin.stampDutyAmount > 0 && (
              <div className="flex justify-between text-zinc-600">
                <span>Stamp Duty</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(fin.stampDutyAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#09090B] pt-2 border-t border-[#E4E4E7]">
              <span>Invoice Gross Total</span>
              <span className="font-mono tabular-nums">{formatMoney(fin.grandTotal, currency)}</span>
            </div>
            {invoice.whtApplied?.enabled && fin.whtAmount > 0 && (
              <div className="flex justify-between text-[#2563EB] font-medium">
                <span>
                  Less WHT ({invoice.whtApplied.ratePercent}% Tax Credit
                  {invoice.whtApplied.whtCreditNoteRef
                    ? ` · ${invoice.whtApplied.whtCreditNoteRef}`
                    : ''}
                  )
                </span>
                <span className="font-mono tabular-nums">-{formatMoney(fin.whtAmount, currency)}</span>
              </div>
            )}
            {fin.retentionHeldAmount > 0 && (
              <div className="flex justify-between text-zinc-600">
                <span>
                  Less Contract Retention ({invoice.retentionPercent}%)
                  {invoice.retentionReleaseDate ? ` · Rel. ${invoice.retentionReleaseDate}` : ''}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(fin.retentionHeldAmount, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[#09090B] pt-2 border-t border-[#E4E4E7]">
              <span>Net Cash Payable</span>
              <span className="font-mono tabular-nums">
                {formatMoney(fin.netCashCollectible, currency)}
              </span>
            </div>
            {invoice.amountPaid > 0 && (
              <div className="flex justify-between text-[#10B981] font-semibold">
                <span>Paid to Date</span>
                <span className="font-mono tabular-nums">
                  -{formatMoney(invoice.amountPaid, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-[#09090B] pt-2 border-t border-[#09090B]">
              <span>Balance Due Now</span>
              <span className="font-mono tabular-nums">
                {formatMoney(invoice.balanceDue, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Activity Timeline */}
        {invoice.activityLog.length > 0 && (
          <div className="pt-5 border-t border-[#E4E4E7] space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              <Clock className="w-3.5 h-3.5" />
              <span>Invoice Activity Timeline</span>
            </div>
            <div className="space-y-1.5">
              {invoice.activityLog.slice(-6).map((ev, i) => (
                <div
                  key={`${ev.timestamp}-${i}`}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-600"
                >
                  <span>{ev.note}</span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {ev.timestamp.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Simulated Online Payment Checkout Sub-Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div
            data-testid="client-simulated-checkout-modal"
            className="bg-white text-[#09090B] w-full max-w-md rounded-2xl border border-[#E4E4E7] shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#09090B]">Pay Invoice Securely</h3>
                <p className="text-xs text-zinc-500">
                  {invoice.invoiceNumber} · {business?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close payment checkout"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between">
                <span className="text-xs text-zinc-600">
                  {nextDueMilestone ? `Paying ${nextDueMilestone.label}` : 'Amount Payable Now'}
                </span>
                <span className="font-mono text-base font-bold text-[#09090B] tabular-nums">
                  {formatMoney(amountToPayNow, currency)}
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-zinc-700">
                  Choose Payment Gateway
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Paystack', 'Monnify', 'Stripe Card', 'M-Pesa'] as const).map((gw) => (
                    <button
                      key={gw}
                      type="button"
                      data-testid={`client-gateway-${gw.toLowerCase().replace(/\s+/g, '-')}`}
                      onClick={() => setSelectedGateway(gw)}
                      className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        selectedGateway === gw
                          ? 'bg-[#2563EB]/10 border-[#2563EB] text-[#2563EB]'
                          : 'bg-white border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5]'
                      }`}
                    >
                      {gw}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                data-testid="client-confirm-pay-btn"
                disabled={processingPay}
                onClick={handleConfirmOnlinePayment}
                className="w-full py-2.5 px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-white text-xs font-bold transition cursor-pointer"
              >
                {processingPay
                  ? 'Confirming Payment...'
                  : `Confirm ${formatMoney(amountToPayNow, currency)} via ${selectedGateway}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] py-8 px-4 sm:px-6">{paperCard}</div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Hosted Client Invoice ${invoice.invoiceNumber}`}
    >
      <div className="w-full max-w-4xl my-4">{paperCard}</div>
    </div>
  );
};
