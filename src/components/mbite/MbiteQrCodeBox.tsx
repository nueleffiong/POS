import React, { useMemo } from 'react';
import { encodeQrMatrix } from '../../utils/barcodeGenerator';

interface MbiteQrCodeBoxProps {
  payload: string;
  size?: number;
  label?: string;
}

/**
 * Genuine scannable QR matrix rendered on a high-contrast #FFFFFF quiet zone
 * with #09090B Obsidian modules for both Light Mode and Dark Mode.
 */
export const MbiteQrCodeBox: React.FC<MbiteQrCodeBoxProps> = ({
  payload,
  size = 112,
  label = 'Scannable payment QR code',
}) => {
  const qr = useMemo(() => encodeQrMatrix(payload), [payload]);

  return (
    <div
      className="inline-flex items-center justify-center rounded-2xl bg-white p-3 border border-[#E5E7EB] shrink-0"
      aria-label={label}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <rect x={0} y={0} width={qr.size} height={qr.size} fill="#FFFFFF" />
        {qr.modules.map((active, index) => {
          if (!active) return null;
          const row = Math.floor(index / qr.size);
          const col = index % qr.size;
          return (
            <rect
              key={`${row}-${col}`}
              x={col}
              y={row}
              width={1}
              height={1}
              fill="#0E1015"
            />
          );
        })}
      </svg>
    </div>
  );
};
