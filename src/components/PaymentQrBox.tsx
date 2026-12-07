import React, { useMemo, useState } from 'react';
import { Copy, Check, AlertCircle } from 'lucide-react';
import { QrErrorCorrectionLevel, tryBuildQrMatrix } from '../utils/posRewardsAndPromosLogic';

interface PaymentQrBoxProps {
  value: string;
  size?: number;
  label?: string;
  errorCorrectionLevel?: QrErrorCorrectionLevel;
  quietZoneModules?: number;
  fallbackTitle?: string;
  className?: string;
}

/**
 * Genuine, phone-scannable ISO/IEC 18004 QR code renderer for wallet addresses,
 * gift cards, and payment links.
 * Strictly renders #09090B modules on a #FFFFFF canvas with an explicit quiet zone
 * in both Light Mode and Dark Mode, plus a copyable fallback notice if generation fails.
 */
export const PaymentQrBox: React.FC<PaymentQrBoxProps> = ({
  value,
  size = 152,
  label,
  errorCorrectionLevel = 'M',
  quietZoneModules = 4,
  fallbackTitle = 'QR Code Unavailable',
  className = '',
}) => {
  const [copiedFallback, setCopiedFallback] = useState(false);

  const qrData = useMemo(() => {
    const res = tryBuildQrMatrix(value, errorCorrectionLevel);
    if (!res.ok) {
      return { ok: false as const, error: res.error };
    }
    const q = Math.max(2, quietZoneModules);
    const viewBoxSize = res.size + q * 2;
    const segments: string[] = [];
    for (let r = 0; r < res.size; r++) {
      for (let c = 0; c < res.size; c++) {
        if (res.matrix[r][c]) {
          segments.push(`M${c + q} ${r + q}h1v1h-1z`);
        }
      }
    }
    return {
      ok: true as const,
      viewBoxSize,
      pathData: segments.join(''),
      moduleCount: res.size,
    };
  }, [value, errorCorrectionLevel, quietZoneModules]);

  const cleanValue = (value || '').trim();

  const handleCopyFallback = () => {
    if (!cleanValue) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(cleanValue).catch(() => undefined);
    }
    setCopiedFallback(true);
    setTimeout(() => setCopiedFallback(false), 1800);
  };

  if (!qrData.ok) {
    return (
      <div
        data-testid="qr-fallback-notice"
        className={`inline-flex flex-col items-center rounded-xl border border-[#E4E4E7] bg-white p-4 text-center text-[#09090B] max-w-[260px] ${className}`}
      >
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E11D48]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{fallbackTitle}</span>
        </div>
        <p className="mt-1 text-[10px] text-[#52525B]">
          Enter or copy the code below manually:
        </p>
        {cleanValue && (
          <div className="mt-2 w-full rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] px-2.5 py-1.5 font-mono text-[11px] font-bold break-all text-[#09090B] select-all">
            {cleanValue}
          </div>
        )}
        {cleanValue && (
          <button
            type="button"
            onClick={handleCopyFallback}
            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#09090B] hover:bg-[#F7F7F5] cursor-pointer"
          >
            {copiedFallback ? (
              <>
                <Check className="w-3 h-3 text-[#10B981]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy Code / Address</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="scannable-qr-box"
      className={`inline-flex flex-col items-center rounded-xl border border-[#E4E4E7] bg-white p-3 text-[#09090B] ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label || `QR code for ${cleanValue}`}
        className="block bg-white"
      >
        <rect width={qrData.viewBoxSize} height={qrData.viewBoxSize} fill="#FFFFFF" />
        <path d={qrData.pathData} fill="#09090B" />
      </svg>
      {label && (
        <span className="mt-2 font-mono text-[10px] font-medium text-[#52525B] text-center">
          {label}
        </span>
      )}
    </div>
  );
};
