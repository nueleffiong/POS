import React, { useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import {
  formatPrintableMoney,
  type PrintableReceiptPayload,
} from '../utils/printableReceiptLogic';
import {
  getReceiptPrintPageCssRule,
  type ReceiptPrintPaperFormat,
} from '../utils/printIsolation';
import { PaymentQrBox } from './PaymentQrBox';

const RECEIPT_PAGE_STYLE_ID = 'mbite-receipt-page-style';
const PRINTING_BODY_CLASS = 'mbite-printing-receipt';

let activeSetter: React.Dispatch<React.SetStateAction<PrintableReceiptPayload | null>> | null =
  null;
let registeredDefaultPayload: PrintableReceiptPayload | null = null;

function applyReceiptPageStyle(format: ReceiptPrintPaperFormat): void {
  if (typeof document === 'undefined') return;
  let styleEl = document.getElementById(RECEIPT_PAGE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = RECEIPT_PAGE_STYLE_ID;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    @media print {
      ${getReceiptPrintPageCssRule(format)}
    }
  `;
}

export function setRegisteredPrintableReceipt(payload: PrintableReceiptPayload | null): void {
  registeredDefaultPayload = payload;
  if (activeSetter) {
    activeSetter(payload);
  }
}

export function printReceiptWithSheet(
  payload: PrintableReceiptPayload,
  formatOverride?: ReceiptPrintPaperFormat
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const nextFormat = formatOverride || payload.format || '80mm';
  const nextPayload: PrintableReceiptPayload = {
    ...payload,
    format: nextFormat,
  };

  registeredDefaultPayload = nextPayload;
  applyReceiptPageStyle(nextFormat);

  if (activeSetter) {
    flushSync(() => {
      activeSetter?.(nextPayload);
    });
  }

  document.body.classList.add(PRINTING_BODY_CLASS);

  const cleanup = () => {
    document.body.classList.remove(PRINTING_BODY_CLASS);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.setTimeout(cleanup, 60000);

  if (typeof window.print === 'function') {
    window.print();
  }

  return true;
}

export const PrintableReceiptSheet: React.FC = () => {
  const [payload, setPayload] = useState<PrintableReceiptPayload | null>(
    () => registeredDefaultPayload
  );

  useEffect(() => {
    activeSetter = setPayload;
    if (registeredDefaultPayload) {
      setPayload(registeredDefaultPayload);
    }

    const handleBeforePrint = () => {
      if (registeredDefaultPayload && !document.body.classList.contains('mbite-print-isolated')) {
        applyReceiptPageStyle(registeredDefaultPayload.format);
        flushSync(() => {
          setPayload(registeredDefaultPayload);
        });
        document.body.classList.add(PRINTING_BODY_CLASS);
      }
    };

    const handleAfterPrint = () => {
      document.body.classList.remove(PRINTING_BODY_CLASS);
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      if (activeSetter === setPayload) {
        activeSetter = null;
      }
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, []);

  if (typeof document === 'undefined') return null;

  const format = payload?.format || '80mm';
  const is58mm = format === '58mm';
  const isA4 = format === 'A4';
  const widthStyle = is58mm ? '54mm' : isA4 ? '186mm' : '74mm';
  const money = (amount: number) =>
    formatPrintableMoney(amount, payload?.currencyCode || 'NGN');

  const node = (
    <div
      id="mbite-print-receipt"
      data-testid="mbite-print-receipt"
      data-format={format}
      data-has-payload={payload ? 'true' : 'false'}
      aria-hidden="true"
      className="hidden print:block bg-white text-[#09090B]"
    >
      {payload ? (
        <div
          style={{
            width: widthStyle,
            maxWidth: '100%',
            margin: isA4 ? '0 auto' : '0',
            padding: isA4 ? '8mm' : '3mm',
            fontFamily: isA4
              ? "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
              : "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            color: '#09090B',
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* Store Header */}
          <div
            style={{
              textAlign: 'center',
              borderBottom: '1px dashed #71717A',
              paddingBottom: '8px',
              marginBottom: '8px',
            }}
          >
            {payload.showLogo !== false && payload.logoDataUrl && (
              <img
                src={payload.logoDataUrl}
                alt={`${payload.storeName} logo`}
                className="mbite-receipt-logo"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            )}
            <div
              style={{
                fontWeight: 800,
                fontSize: isA4 ? '18px' : is58mm ? '13px' : '15px',
                textTransform: 'uppercase',
                letterSpacing: '0.02em',
              }}
            >
              {payload.storeName}
            </div>
            <div style={{ fontSize: isA4 ? '12px' : '10.5px', color: '#3F3F46', marginTop: '2px' }}>
              {payload.branchName}
            </div>
            {payload.branchAddress && (
              <div style={{ fontSize: '10px', color: '#52525B', marginTop: '2px' }}>
                {payload.branchAddress}
              </div>
            )}
            {payload.branchPhone && (
              <div style={{ fontSize: '10px', color: '#52525B' }}>
                Tel: {payload.branchPhone}
              </div>
            )}
            {payload.tinNumber && (
              <div style={{ fontSize: '10px', color: '#3F3F46', marginTop: '2px' }}>
                {payload.tinLabel || 'TIN'}: {payload.tinNumber}
              </div>
            )}
            {payload.mode === 'test' && (
              <div
                style={{
                  marginTop: '6px',
                  display: 'inline-block',
                  padding: '2px 8px',
                  background: '#09090B',
                  color: '#FFFFFF',
                  fontSize: '10px',
                  fontWeight: 700,
                }}
              >
                PRINTER TEST SLIP ({format})
              </div>
            )}
          </div>

          {/* Receipt Metadata */}
          <div
            style={{
              fontSize: isA4 ? '12px' : '10.5px',
              borderBottom: '1px dashed #71717A',
              paddingBottom: '8px',
              marginBottom: '8px',
              display: 'grid',
              gap: '3px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Receipt #:</span>
              <strong>{payload.receiptNumber}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Date:</span>
              <span>{new Date(payload.createdAtIso).toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Cashier:</span>
              <span>{payload.cashierName}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <span>Customer:</span>
              <strong>{payload.customerName}</strong>
            </div>
            {payload.customerPhone && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>Phone:</span>
                <span>{payload.customerPhone}</span>
              </div>
            )}
            {payload.customerCompanyOrTin && (
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span>Company / TIN:</span>
                <span>{payload.customerCompanyOrTin}</span>
              </div>
            )}
            {payload.customerAddress && (
              <div style={{ fontSize: '10px', color: '#3F3F46' }}>
                Addr: {payload.customerAddress}
              </div>
            )}
            {payload.receiptNote && (
              <div style={{ fontSize: '10px', color: '#3F3F46' }}>
                Note: {payload.receiptNote}
              </div>
            )}
          </div>

          {/* Itemized Lines */}
          <div
            style={{
              borderBottom: '1px dashed #71717A',
              paddingBottom: '8px',
              marginBottom: '8px',
            }}
          >
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: isA4 ? '12px' : '11px',
              }}
            >
              <thead>
                <tr style={{ borderBottom: '1px solid #D4D4D8', textAlign: 'left', fontSize: '10px' }}>
                  <th style={{ padding: '4px 0' }}>ITEM</th>
                  <th style={{ padding: '4px 0', textAlign: 'right' }}>QTY</th>
                  <th style={{ padding: '4px 0', textAlign: 'right' }}>AMOUNT</th>
                </tr>
              </thead>
              <tbody>
                {payload.items.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px dotted #E4E4E7', verticalAlign: 'top' }}>
                    <td style={{ padding: '5px 4px 5px 0' }}>
                      <div style={{ fontWeight: 700 }}>{item.name}</div>
                      <div style={{ fontSize: '9.5px', color: '#52525B' }}>
                        {money(item.unitPrice)} each
                        {item.unitLabel ? ` · ${item.unitLabel}` : ''}
                      </div>
                      {item.serialNumbers && item.serialNumbers.length > 0 && (
                        <div style={{ fontSize: '9px', color: '#3F3F46' }}>
                          S/N: {item.serialNumbers.join(', ')}
                        </div>
                      )}
                      {item.warrantyNote && (
                        <div style={{ fontSize: '9px', color: '#059669' }}>
                          Warranty: {item.warrantyNote}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '5px 4px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {item.qty}
                    </td>
                    <td
                      style={{
                        padding: '5px 0 5px 4px',
                        textAlign: 'right',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {money(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div
            style={{
              fontSize: isA4 ? '12.5px' : '11px',
              borderBottom: '1px dashed #71717A',
              paddingBottom: '8px',
              marginBottom: '8px',
              display: 'grid',
              gap: '4px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal</span>
              <span>{money(payload.subtotal)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>
                {payload.taxLabel} ({payload.taxRatePercent}%
                {payload.taxMode === 'inclusive' ? ' incl.' : ''})
              </span>
              <span>{money(payload.taxAmount)}</span>
            </div>
            {payload.discountAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>Discounts</span>
                <span>-{money(payload.discountAmount)}</span>
              </div>
            )}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: isA4 ? '16px' : '14px',
                fontWeight: 800,
                paddingTop: '6px',
                marginTop: '2px',
                borderTop: '1px solid #09090B',
              }}
            >
              <span>TOTAL</span>
              <span>{money(payload.grandTotal)}</span>
            </div>
            {typeof payload.amountPaid === 'number' && payload.amountPaid > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Amount Paid</span>
                <span>{money(payload.amountPaid)}</span>
              </div>
            )}
            {typeof payload.balanceDue === 'number' && payload.balanceDue > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>Balance Due</span>
                <span>{money(payload.balanceDue)}</span>
              </div>
            )}
          </div>

          {/* Payment & Verification Footer */}
          <div style={{ fontSize: '10px', textAlign: 'center', display: 'grid', gap: '4px' }}>
            <div>
              Payment Method: <strong>{payload.paymentMethodLabel}</strong>
            </div>
            {payload.rrn && <div>Terminal Ref / RRN: {payload.rrn}</div>}
            <div style={{ fontSize: '9px', color: '#52525B', wordBreak: 'break-all' }}>
              REF: {payload.referenceId}
            </div>
            <div style={{ fontSize: '8.5px', color: '#71717A', wordBreak: 'break-all' }}>
              HASH: {payload.transactionHash}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0' }}>
              <PaymentQrBox
                value={payload.qrValue}
                size={is58mm ? 68 : 84}
                errorCorrectionLevel="M"
                label="Verify Receipt"
              />
            </div>
            {payload.footerNote && (
              <div style={{ fontSize: '10px', color: '#3F3F46' }}>{payload.footerNote}</div>
            )}
            <div style={{ fontWeight: 700, paddingTop: '2px' }}>
              *** THANK YOU FOR SHOPPING WITH US ***
            </div>
            <div style={{ fontSize: '8.5px', color: '#71717A' }}>
              POWERED BY MBITEOS RETAIL OS
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );

  return createPortal(node, document.body);
};
