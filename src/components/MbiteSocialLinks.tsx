import React from 'react';

export interface MbiteSocialLinksProps {
  location?: string;
  onSocialClick?: (network: 'facebook' | 'linkedin', location?: string) => void;
  className?: string;
}

export const MBITE_SOCIAL_LINKS = [
  {
    id: 'facebook' as const,
    href: 'https://www.facebook.com/profile.php?id=61597244759450',
    ariaLabel: 'Mbite on Facebook',
    title: 'Mbite on Facebook',
  },
  {
    id: 'linkedin' as const,
    href: 'https://www.linkedin.com/company/mbiteos/',
    ariaLabel: 'MbiteOS on LinkedIn',
    title: 'MbiteOS on LinkedIn',
  },
] as const;

export const MbiteSocialLinks: React.FC<MbiteSocialLinksProps> = ({
  location = 'footer',
  onSocialClick,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <a
        href="https://www.facebook.com/profile.php?id=61597244759450"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Mbite on Facebook"
        title="Mbite on Facebook"
        data-testid={`social-link-facebook-${location}`}
        onClick={() => onSocialClick?.('facebook', location)}
        className="w-9 h-9 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA] hover:bg-[#EEF0FF] dark:hover:bg-[#4635F5]/20 hover:text-[#4635F5] dark:hover:text-[#818CF8] hover:border-[#4635F5] dark:hover:border-[#4635F5] transition-colors duration-150 inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4635F5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0E1015]"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="w-4 h-4 fill-current"
        >
          <path d="M13.5 21v-8.25h2.77l.415-3.22H13.5V7.475c0-.932.26-1.568 1.596-1.568h1.704V3.025A22.7 22.7 0 0 0 14.316 2.9c-2.458 0-4.141 1.5-4.141 4.256v2.374H7.4v3.22h2.775V21h3.325Z" />
        </svg>
      </a>

      <a
        href="https://www.linkedin.com/company/mbiteos/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="MbiteOS on LinkedIn"
        title="MbiteOS on LinkedIn"
        data-testid={`social-link-linkedin-${location}`}
        onClick={() => onSocialClick?.('linkedin', location)}
        className="w-9 h-9 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA] hover:bg-[#EEF0FF] dark:hover:bg-[#4635F5]/20 hover:text-[#4635F5] dark:hover:text-[#818CF8] hover:border-[#4635F5] dark:hover:border-[#4635F5] transition-colors duration-150 inline-flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4635F5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0E1015]"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="w-4 h-4 fill-current"
        >
          <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.6V19.5H20.44V13.02Z" />
        </svg>
      </a>
    </div>
  );
};
