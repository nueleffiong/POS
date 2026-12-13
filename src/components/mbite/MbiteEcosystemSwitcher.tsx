import React from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { resolveMbiteOsUrl } from '../../utils/ecosystemLinksLogic';

interface MbiteEcosystemSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const MbiteEcosystemSwitcher: React.FC<MbiteEcosystemSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const mbiteOsUrl = resolveMbiteOsUrl();

  return (
    <div
      data-testid="mbite-ecosystem-switcher"
      aria-label="Mbite Ecosystem Switcher"
      className={`inline-flex items-center p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[11px] font-semibold whitespace-nowrap ${className}`}
    >
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#4635F5] text-white shadow-2xs">
        <ShieldCheck className="w-3 h-3 shrink-0" />
        <span>{compact ? 'Storefront' : 'Mbite Storefront & Escrow'}</span>
      </span>

      <a
        href={mbiteOsUrl}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="ecosystem-switcher-mbiteos-link"
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[#4B5563] dark:text-zinc-300 hover:text-[#4635F5] dark:hover:text-[#818CF8] transition-colors"
      >
        <span>{compact ? 'MbiteOS' : 'MbiteOS Retail & POS'}</span>
        <ArrowUpRight className="w-3 h-3 shrink-0" />
      </a>
    </div>
  );
};
