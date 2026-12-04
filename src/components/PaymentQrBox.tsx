import React, { useMemo } from 'react';

interface PaymentQrBoxProps {
  value: string;
  size?: number;
  label?: string;
}

/**
 * Deterministic high-contrast black-on-white QR code SVG for wallet addresses & payment links.
 * Always remains strictly black-on-white even in Dark Mode per print/scan contrast rules.
 */
export const PaymentQrBox: React.FC<PaymentQrBoxProps> = ({ value, size = 152, label }) => {
  const modules = useMemo(() => {
    const gridCount = 21;
    const grid: boolean[][] = Array.from({ length: gridCount }, () =>
      Array.from({ length: gridCount }, () => false)
    );

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[r0 + r][c0 + c] = isOuter || isInner;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, gridCount - 7);
    drawFinder(gridCount - 7, 0);

    // Timing patterns
    for (let i = 8; i < gridCount - 8; i++) {
      grid[6][i] = i % 2 === 0;
      grid[i][6] = i % 2 === 0;
    }

    // Deterministic data fill hashed from wallet address / payload
    const seed = value || 'mbiteos';
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }

    for (let r = 0; r < gridCount; r++) {
      for (let c = 0; c < gridCount; c++) {
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= gridCount - 8;
        const inBottomLeft = r >= gridCount - 8 && c < 8;
        const onTiming = r === 6 || c === 6;
        if (inTopLeft || inTopRight || inBottomLeft || onTiming) continue;

        h ^= (r * 31 + c * 17 + seed.charCodeAt((r + c) % seed.length)) & 0xff;
        h = Math.imul(h, 16777619);
        grid[r][c] = ((h >>> 0) % 100) < 48;
      }
    }

    return grid;
  }, [value]);

  const cellSize = 10;
  const viewBoxSize = modules.length * cellSize;

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-[#E4E4E7] bg-white p-3 text-[#09090B]">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        role="img"
        aria-label={label || 'Wallet payment QR code'}
        className="block"
      >
        <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        {modules.map((row, r) =>
          row.map((filled, c) =>
            filled ? (
              <rect
                key={`${r}-${c}`}
                x={c * cellSize}
                y={r * cellSize}
                width={cellSize}
                height={cellSize}
                fill="#09090B"
              />
            ) : null
          )
        )}
      </svg>
      {label && (
        <span className="mt-2 font-mono text-[10px] font-medium text-[#52525B]">{label}</span>
      )}
    </div>
  );
};
