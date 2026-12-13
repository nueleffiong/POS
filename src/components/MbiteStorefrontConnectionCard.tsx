import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  RotateCcw,
  ShieldAlert,
  Store,
} from 'lucide-react';
import {
  DEFAULT_MBITEOS_URL,
  DEFAULT_MBITE_STOREFRONT_URL,
  getEnvMbiteOsUrl,
  getEnvMbiteStorefrontUrl,
  isPlaceholderEcosystemUrl,
  loadSavedMbiteOsUrl,
  loadSavedStorefrontUrl,
  resolveMbiteOsUrl,
  resolveMbiteStorefrontUrl,
  saveMbiteOsUrlOverride,
  saveStorefrontUrlOverride,
  type SsoMerchantPayload,
} from '../utils/ecosystemLinksLogic';

interface MbiteStorefrontConnectionCardProps {
  mode: 'workspace' | 'superadmin';
  ssoMerchant?: Partial<SsoMerchantPayload> | null;
}

export const MbiteStorefrontConnectionCard: React.FC<MbiteStorefrontConnectionCardProps> = ({
  mode,
  ssoMerchant,
}) => {
  const envStorefrontUrl = getEnvMbiteStorefrontUrl();
  const envMbiteOsUrl = getEnvMbiteOsUrl();

  const [storefrontInput, setStorefrontInput] = useState<string>(() => loadSavedStorefrontUrl());
  const [mbiteOsInput, setMbiteOsInput] = useState<string>(() => loadSavedMbiteOsUrl());
  const [includeSsoInLaunch, setIncludeSsoInLaunch] = useState<boolean>(Boolean(ssoMerchant));
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveStorefrontUrl = useMemo(
    () =>
      resolveMbiteStorefrontUrl({
        overrideUrl: storefrontInput,
        includeSso: includeSsoInLaunch && Boolean(ssoMerchant),
        ssoMerchant,
      }),
    [storefrontInput, includeSsoInLaunch, ssoMerchant]
  );

  const baseStorefrontUrl = useMemo(
    () => resolveMbiteStorefrontUrl({ overrideUrl: storefrontInput }),
    [storefrontInput]
  );

  const effectiveMbiteOsUrl = useMemo(
    () => resolveMbiteOsUrl({ overrideUrl: mbiteOsInput }),
    [mbiteOsInput]
  );

  const isStorefrontPlaceholder = isPlaceholderEcosystemUrl(baseStorefrontUrl);
  const envHasLiveStorefront = Boolean(
    envStorefrontUrl && !isPlaceholderEcosystemUrl(envStorefrontUrl)
  );
  const envHasLiveMbiteOs = Boolean(
    envMbiteOsUrl && !isPlaceholderEcosystemUrl(envMbiteOsUrl)
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const storefrontRes = saveStorefrontUrlOverride(storefrontInput);
    if (!storefrontRes.ok) {
      setErrorMessage(storefrontRes.error || 'Invalid Mbite Storefront URL.');
      return;
    }

    if (mode === 'superadmin') {
      const mbiteOsRes = saveMbiteOsUrlOverride(mbiteOsInput);
      if (!mbiteOsRes.ok) {
        setErrorMessage(mbiteOsRes.error || 'Invalid MbiteOS URL.');
        return;
      }
      setMbiteOsInput(mbiteOsRes.savedUrl);
    }

    setStorefrontInput(storefrontRes.savedUrl);
    setStatusMessage(
      storefrontRes.savedUrl
        ? 'Ecosystem URL configuration saved to browser storage.'
        : 'Cleared saved override. Using environment/default ecosystem URL.'
    );
  };

  const handleReset = () => {
    setErrorMessage(null);
    saveStorefrontUrlOverride('');
    setStorefrontInput('');
    if (mode === 'superadmin') {
      saveMbiteOsUrlOverride('');
      setMbiteOsInput('');
    }
    setStatusMessage('Reset URL overrides back to environment/default configuration.');
  };

  return (
    <section
      data-testid={
        mode === 'superadmin'
          ? 'superadmin-ecosystem-config-card'
          : 'mbite-storefront-connection-card'
      }
      className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#4635F5]/10 border border-[#4635F5]/20 text-[#4635F5] flex items-center justify-center shrink-0">
            {mode === 'superadmin' ? <Link2 className="w-4 h-4" /> : <Store className="w-4 h-4" />}
          </div>
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4635F5]">
              {mode === 'superadmin' ? 'Ecosystem Config' : 'Ecosystem Connections'}
            </div>
            <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
              Mbite Storefront Standalone Connection
            </h2>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] mt-0.5">
              Connect the independent Mbite Storefront &amp; Escrow deployment so sidebar links,
              landing CTAs, and merchant SSO handoff launch in a new tab.
            </p>
          </div>
        </div>

        <a
          href={effectiveStorefrontUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="ecosystem-test-launch-storefront-link"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-semibold transition-opacity shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Test Launch Storefront</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </a>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-3.5 py-2.5 text-xs font-semibold text-[#047857] dark:text-[#34D399] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs font-semibold text-[#E11D48] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4 text-xs">
        <div className={`grid grid-cols-1 ${mode === 'superadmin' ? 'lg:grid-cols-2' : ''} gap-4`}>
          <div className="space-y-1.5">
            <label
              htmlFor={`storefront-url-input-${mode}`}
              className="block font-semibold text-[#09090B] dark:text-[#FAFAFA]"
            >
              Published Mbite Storefront URL
            </label>
            <input
              id={`storefront-url-input-${mode}`}
              type="url"
              value={storefrontInput}
              onChange={(e) => setStorefrontInput(e.target.value)}
              placeholder={envStorefrontUrl || DEFAULT_MBITE_STOREFRONT_URL}
              className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#4635F5]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
              <span>
                Active target:{' '}
                <code className="font-mono text-[#4635F5] dark:text-[#818CF8]">
                  {baseStorefrontUrl}
                </code>
              </span>
              {envHasLiveStorefront ? (
                <span className="font-mono text-[#10B981]">
                  ENV override active (VITE_MBITE_STOREFRONT_URL)
                </span>
              ) : isStorefrontPlaceholder ? (
                <span className="font-mono text-[#4635F5]">
                  Paste live URL to replace placeholder
                </span>
              ) : (
                <span className="font-mono text-[#10B981]">Custom override saved</span>
              )}
            </div>
          </div>

          {mode === 'superadmin' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="mbiteos-url-input-superadmin"
                  className="block font-semibold text-[#09090B] dark:text-[#FAFAFA]"
                >
                  Published MbiteOS Retail URL
                </label>
                <a
                  href={effectiveMbiteOsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <span>Open</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <input
                id="mbiteos-url-input-superadmin"
                type="url"
                value={mbiteOsInput}
                onChange={(e) => setMbiteOsInput(e.target.value)}
                placeholder={envMbiteOsUrl || DEFAULT_MBITEOS_URL}
                className="w-full h-10 px-3 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#4635F5]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                <span>
                  Active target:{' '}
                  <code className="font-mono text-[#2563EB]">{effectiveMbiteOsUrl}</code>
                </span>
                {envHasLiveMbiteOs && (
                  <span className="font-mono text-[#10B981]">ENV override active</span>
                )}
              </div>
            </div>
          )}
        </div>

        {ssoMerchant && (
          <div className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-3.5 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSsoInLaunch}
                onChange={(e) => setIncludeSsoInLaunch(e.target.checked)}
                className="mt-0.5 rounded border-[#E4E4E7] text-[#4635F5] focus:ring-[#4635F5]"
              />
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  Include signed-in merchant profile &amp; primary NUBAN handoff (?sso_merchant=...)
                </div>
                <div className="text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
                  Pre-fills storefront onboarding with verified non-secret workspace details:{' '}
                  <span className="font-mono text-[#09090B] dark:text-zinc-200">
                    {ssoMerchant.businessName || 'Current Business'}
                    {ssoMerchant.accountNumber
                      ? ` · ${ssoMerchant.bankName || 'NUBAN'} (${ssoMerchant.accountNumber})`
                      : ''}
                  </span>
                </div>
              </div>
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E4E4E7] dark:border-[#27272A]">
          <div className="flex items-center gap-2">
            <button
              type="submit"
              data-testid={`save-ecosystem-url-btn-${mode}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold cursor-pointer transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Connection URL</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[#52525B] dark:text-zinc-300 font-semibold cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#52525B] dark:text-[#A1A1AA]">
            <Globe className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Opens independently in a new tab</span>
          </div>
        </div>
      </form>
    </section>
  );
};
