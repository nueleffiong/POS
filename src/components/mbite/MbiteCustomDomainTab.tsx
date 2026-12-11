import React, { useEffect, useState } from 'react';
import {
  Globe,
  ShieldCheck,
  Clock,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  Lock,
} from 'lucide-react';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';
import {
  MBITE_DNS_A_RECORD,
  MBITE_DNS_CNAME_RECORD,
  type MbiteCustomDomainConfig,
  connectCustomDomain,
  verifyCustomDomainDnsAndProvisionSsl,
} from '../../utils/mbiteGrowthWalletLogic';

interface MbiteCustomDomainTabProps {
  vendor: StandaloneMbiteVendor;
  domainConfig: MbiteCustomDomainConfig;
  onUpdateDomainConfig: (next: MbiteCustomDomainConfig) => void;
  onOpenStorefront: () => void;
  onNotify?: (msg: string) => void;
}

export const MbiteCustomDomainTab: React.FC<MbiteCustomDomainTabProps> = ({
  vendor,
  domainConfig,
  onUpdateDomainConfig,
  onOpenStorefront,
  onNotify,
}) => {
  const [domainInput, setDomainInput] = useState(domainConfig.domain || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    setDomainInput(domainConfig.domain || '');
  }, [domainConfig.domain]);

  const handleCopyValue = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    onNotify?.(`Copied ${value} to clipboard`);
  };

  const handleSaveDomain = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = connectCustomDomain(domainInput);
    if (!result.success || !result.config) {
      setFormError(result.error || 'Enter a valid custom domain.');
      return;
    }
    onUpdateDomainConfig(result.config);
    onNotify?.(
      `Connected ${result.config.domain}. Add the DNS records below and click Verify DNS & Provision SSL.`
    );
  };

  const handleVerifyDnsAndSsl = () => {
    setFormError(null);
    let workingConfig = domainConfig;
    const trimmedInput = domainInput.trim();

    if (trimmedInput && trimmedInput.toLowerCase() !== (domainConfig.domain || '').toLowerCase()) {
      const connectResult = connectCustomDomain(trimmedInput);
      if (!connectResult.success || !connectResult.config) {
        setFormError(connectResult.error || 'Enter a valid custom domain before verifying DNS.');
        return;
      }
      workingConfig = connectResult.config;
    }

    if (!workingConfig.domain) {
      setFormError('Enter and connect a custom domain (e.g. shop.brandname.com) first.');
      return;
    }

    setIsVerifying(true);
    const verifyResult = verifyCustomDomainDnsAndProvisionSsl(workingConfig);
    setIsVerifying(false);

    if (!verifyResult.success) {
      setFormError(verifyResult.error || 'DNS verification failed.');
      return;
    }
    onUpdateDomainConfig(verifyResult.config);
    onNotify?.(
      `DNS verified for ${verifyResult.config.domain}. TLS/SSL certificate is now Live & SSL Secured.`
    );
  };

  const handleResetToPending = () => {
    if (!domainConfig.domain) return;
    onUpdateDomainConfig({
      ...domainConfig,
      status: 'pending_dns',
      sslIssuedAt: undefined,
      lastCheckedAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
    });
    onNotify?.(`Re-queued DNS verification for ${domainConfig.domain}.`);
  };

  const defaultStoreUrl = `mbite.store/${vendor.storeSlug}`;

  const isLiveSsl = domainConfig.status === 'ssl_live' && Boolean(domainConfig.domain);
  const isPendingDns = domainConfig.status === 'pending_dns' && Boolean(domainConfig.domain);

  return (
    <section aria-label="Custom Domain Connection and SSL Settings" className="space-y-6 pb-16">
      {/* Header Card */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8]">
            //custom_domains · Storefront Infrastructure
          </div>
          <h1 className="text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Custom Domain Connection &amp; SSL Provisioning
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl">
            Point your own branded domain (such as <span className="font-mono text-[#0E1015] dark:text-slate-200">shop.brandname.com</span>) to your Mbite storefront while keeping your default link active.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isLiveSsl ? (
            <div
              data-testid="domain-status-badge"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] text-xs font-bold whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Live &amp; SSL Secured</span>
            </div>
          ) : isPendingDns ? (
            <div
              data-testid="domain-status-badge"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#C7D2FE] dark:border-[#4635F5]/30 bg-[#EEF0FF] dark:bg-[#4635F5]/15 text-[#4635F5] dark:text-[#818CF8] text-xs font-bold whitespace-nowrap"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Pending DNS Verification</span>
            </div>
          ) : (
            <div
              data-testid="domain-status-badge"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-400 text-xs font-bold whitespace-nowrap"
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span>Pending DNS Verification</span>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenStorefront}
            className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#0E1015] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview Storefront</span>
          </button>
        </div>
      </div>

      {/* Main 12-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Domain Setup Card */}
        <div className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 space-y-6">
          <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">Domain Setup</h2>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                Connect a custom domain alongside your default Mbite storefront address.
              </p>
            </div>
            <Globe className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
          </div>

          {/* Default Storefront Address */}
          <div className="rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[11px] font-semibold text-[#4B5563] dark:text-slate-400">
                Default Mbite Storefront URL (Always Active)
              </div>
              <div className="font-mono text-sm font-bold text-[#0E1015] dark:text-white truncate">
                https://{defaultStoreUrl}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleCopyValue('default-url', `https://${defaultStoreUrl}`)}
              className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              {copiedKey === 'default-url' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#4B5563] dark:text-slate-400" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
          </div>

          {/* Custom Domain Input Form */}
          <form onSubmit={handleSaveDomain} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="mbite-custom-domain-input"
                className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
              >
                Custom Domain Hostname
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="mbite-custom-domain-input"
                  type="text"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="shop.brandname.com"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-sm text-[#0E1015] dark:text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  Save Domain
                </button>
              </div>
              <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                Supports apex domains (<span className="font-mono">brandname.com</span>) and subdomains (<span className="font-mono">shop.brandname.com</span>).
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] text-xs font-semibold flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>

          {/* Active Custom Domain Connection Status & Verification Action */}
          <div className="border-t border-[#E5E7EB] dark:border-[#262938] pt-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#0E1015] dark:text-white">
                  SSL Certificate &amp; Routing Verification
                </div>
                <div className="text-xs text-[#4B5563] dark:text-slate-400">
                  {domainConfig.domain ? (
                    <>
                      Connected host:{' '}
                      <span className="font-mono font-bold text-[#0E1015] dark:text-white">
                        {domainConfig.domain}
                      </span>
                      {domainConfig.sslIssuedAt && (
                        <>
                          {' '}· TLS 1.3 issued{' '}
                          <span className="font-mono text-[#0E1015] dark:text-slate-200">
                            {domainConfig.sslIssuedAt}
                          </span>
                        </>
                      )}
                    </>
                  ) : (
                    'Enter your domain above and configure your registrar DNS records to provision SSL.'
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isLiveSsl && (
                  <button
                    type="button"
                    onClick={handleResetToPending}
                    className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#4B5563] dark:text-slate-300 text-xs font-bold cursor-pointer transition whitespace-nowrap"
                  >
                    Re-check DNS
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleVerifyDnsAndSsl}
                  disabled={isVerifying}
                  className="px-4 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  {isVerifying ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>Verify DNS &amp; Provision SSL</span>
                </button>
              </div>
            </div>

            {isLiveSsl && (
              <div className="rounded-[16px] border border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5]/80 dark:bg-[#10B981]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-[#059669] dark:text-[#10B981] font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    HTTPS active on{' '}
                    <span className="font-mono font-bold">https://{domainConfig.domain}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyValue('live-domain', `https://${domainConfig.domain}`)}
                  className="text-[#059669] dark:text-[#10B981] hover:underline font-mono text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  {copiedKey === 'live-domain' ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Copied HTTPS Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy HTTPS Link</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Cols: DNS Instruction Box */}
        <div className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 space-y-5">
          <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-4">
            <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
              Required DNS Records
            </h2>
            <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
              Add these records at your domain registrar (Namecheap, Cloudflare, GoDaddy, or Whogohost).
            </p>
          </div>

          <div className="space-y-3">
            {/* A Record Row */}
            <div className="rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[11px] font-bold text-[#0E1015] dark:text-slate-200">
                  Type: A Record · Host: @
                </div>
                <button
                  type="button"
                  aria-label="Copy A Record IP 76.76.21.21"
                  onClick={() => handleCopyValue('dns-a', MBITE_DNS_A_RECORD)}
                  className="px-3 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                >
                  {copiedKey === 'dns-a' ? (
                    <>
                      <Check className="w-3 h-3 text-[#10B981]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-[#4B5563] dark:text-slate-400" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="font-mono text-sm font-black text-[#0E1015] dark:text-white tabular-nums tracking-tight bg-white dark:bg-[#151823] px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938]">
                {MBITE_DNS_A_RECORD}
              </div>
              <div className="text-[11px] text-[#4B5563] dark:text-slate-400">
                Routes apex domains (e.g. <span className="font-mono">brandname.com</span>) to Mbite edge servers.
              </div>
            </div>

            {/* CNAME Record Row */}
            <div className="rounded-[16px] border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[11px] font-bold text-[#0E1015] dark:text-slate-200">
                  Type: CNAME Record · Host: shop / www
                </div>
                <button
                  type="button"
                  aria-label="Copy CNAME Record cname.mbite.store"
                  onClick={() => handleCopyValue('dns-cname', MBITE_DNS_CNAME_RECORD)}
                  className="px-3 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] text-[#0E1015] dark:text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                >
                  {copiedKey === 'dns-cname' ? (
                    <>
                      <Check className="w-3 h-3 text-[#10B981]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-[#4B5563] dark:text-slate-400" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="font-mono text-sm font-black text-[#0E1015] dark:text-white tracking-tight bg-white dark:bg-[#151823] px-3 py-2 rounded-lg border border-[#E5E7EB] dark:border-[#262938]">
                {MBITE_DNS_CNAME_RECORD}
              </div>
              <div className="text-[11px] text-[#4B5563] dark:text-slate-400">
                Routes subdomains (e.g. <span className="font-mono">shop.brandname.com</span>) with automatic TLS certificate renewal.
              </div>
            </div>
          </div>

          <div className="border-t border-[#E5E7EB] dark:border-[#262938] pt-4 text-[11px] text-[#4B5563] dark:text-slate-400 space-y-1.5">
            <div className="font-semibold text-[#0E1015] dark:text-slate-200">Propagation Checklist</div>
            <div>1. Set TTL to Automatic or 300 seconds in your registrar DNS zone.</div>
            <div>2. Disable conflicting AAAA or parked redirect records on the same host.</div>
            <div>3. Click Verify DNS &amp; Provision SSL once records are saved.</div>
          </div>
        </div>
      </div>
    </section>
  );
};
