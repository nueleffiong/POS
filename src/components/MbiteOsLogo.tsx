import React from 'react';
import { MBITE_OS_NAME, MBITE_OS_VERSION_BADGE } from '../utils/mbiteOsBrand';

interface MbiteOsLogoProps {
  badge?: string | null;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  className?: string;
}

export const MbiteOsLogo: React.FC<MbiteOsLogoProps> = ({
  badge = MBITE_OS_VERSION_BADGE,
  compact = false,
  size = 'md',
  onClick,
  className = '',
}) => {
  const boxSize = size === 'lg' ? 'w-8 h-8 text-sm' : size === 'sm' ? 'w-6 h-6 text-[11px]' : 'w-7 h-7 text-xs';
  const textSize = size === 'lg' ? 'text-base' : size === 'sm' ? 'text-sm' : 'text-[15px]';

  const inner = (
    <>
      <span className={`${boxSize} rounded-lg bg-[#09090B] text-white font-mono font-bold flex items-center justify-center shrink-0 tactile-btn-shadow`}>
        M.
      </span>
      {!compact && (
        <span className={`font-extrabold ${textSize} tracking-[-0.03em] text-[#09090B] whitespace-nowrap`}>
          {MBITE_OS_NAME}
        </span>
      )}
      {!compact && badge && (
        <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] font-semibold uppercase text-zinc-500 whitespace-nowrap shrink-0">
          {badge}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`inline-flex items-center gap-2 cursor-pointer shrink-0 whitespace-nowrap hover:opacity-90 transition-opacity ${className}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2 shrink-0 whitespace-nowrap ${className}`}>
      {inner}
    </div>
  );
};
