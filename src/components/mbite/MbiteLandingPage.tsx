import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Lock,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Users,
} from 'lucide-react';
import {
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_STANDALONE_PRODUCTS,
  sanitizeMbiteStoreSlug,
  type StandaloneMbitePricingPlan,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';

const MBITE_LANDING_FAQS: { q: string; a: string }[] = [
  {
    q: 'How does the 1% Buyer-Paid Mbite Escrow Vault protect both parties?',
    a: 'When a shopper chooses Escrow at checkout, their payment routes to Mbite’s Central Escrow Account instead of a personal account. Funds remain locked until the buyer confirms delivery sign-off, then immediately credit your In-App Escrow Wallet for bank, Mobile Money, or USDT/USDC withdrawal.',
  },
  {
    q: 'How do Instagram & TikTok 1-Click DM Checkout Links work?',
    a: 'Every product in your catalog generates a preloaded link (e.g. mbite.store/zara-luxe-lagos?sku=ZARA-OUD-01&autocart=true). When a buyer taps it in your DMs, the storefront opens with that exact SKU already in their slide-over checkout bag—eliminating catalog drop-off.',
  },
  {
    q: 'Can I connect my own custom domain like shop.brandname.com?',
    a: 'Yes. Connect any apex domain or subdomain from your Branding & Domain settings, point your A Record or CNAME to Mbite edge servers, and provision automatic TLS 1.3 SSL in one click while keeping your default mbite.store link active.',
  },
  {
    q: 'Can my dispatch rider or store manager access orders without withdrawing my money?',
    a: 'Yes. Team RBAC lets you invite Admin/Managers and Fulfillment/Support staff with strict route guards—they can manage orders, courier telemetry, and buyer chats while Escrow Wallet withdrawals stay locked exclusively to the Store Owner.',
  },
];

interface MbiteLandingPageProps {
  pricingPlans: StandaloneMbitePricingPlan[];
  onNavigate: (route: string) => void;
}

type SandboxTab = 'storefront' | 'escrow' | 'social';

export const MbiteLandingPage: React.FC<MbiteLandingPageProps> = ({
  pricingPlans,
  onNavigate,
}) => {
  const [slugInput, setSlugInput] = useState('zara-luxe-lagos');
  const [sandboxTab, setSandboxTab] = useState<SandboxTab>('storefront');
  const [sandboxBagIds, setSandboxBagIds] = useState<Record<string, number>>({});
  const [copiedDmLink, setCopiedDmLink] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const proPlan =
    pricingPlans.find((p) => p.id === 'Pro') || INITIAL_MBITE_PRICING_PLANS[2];

  const featuredItems = INITIAL_STANDALONE_PRODUCTS.slice(0, 2);
  const sandboxBagCount = Object.values(sandboxBagIds).reduce((s, q) => s + q, 0);
  const sandboxBagSubtotal = featuredItems.reduce(
    (sum, item) => sum + item.price * (sandboxBagIds[item.id] || 0),
    0
  );
  const escrowSamplePrincipal = sandboxBagSubtotal > 0 ? sandboxBagSubtotal : 103500;
  const escrowSampleFee = Math.round(escrowSamplePrincipal * 0.01);

  const handleAddSandboxItem = (id: string) => {
    setSandboxBagIds((prev) => ({
      ...prev,
      [id]: (prev[id] || 0) + 1,
    }));
  };

  const handlePreviewStoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeMbiteStoreSlug(slugInput);
    if (!cleaned || cleaned === 'zara-luxe' || cleaned === 'zara-luxe-lagos') {
      onNavigate('/store/zara-luxe-lagos');
    } else {
      onNavigate('/store/zara-luxe-lagos');
    }
  };

  const handleCopySandboxDmLink = () => {
    const link = 'https://mbite.store/zara-luxe-lagos?sku=ZARA-OUD-01&autocart=true';
    navigator.clipboard?.writeText(link).catch(() => undefined);
    setCopiedDmLink(true);
    setTimeout(() => setCopiedDmLink(false), 1800);
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-spatial-dots text-[#09090B] flex flex-col">
      {/* 1. Floating Glass Pill Navigation Bar */}
      <div className="sticky top-0 z-40 px-4 sm:px-6 pt-4 pb-2 pointer-events-none">
        <header className="pointer-events-auto max-w-5xl mx-auto rounded-full bg-white/90 backdrop-blur-md border border-[#E4E4E7] px-3.5 sm:px-5 py-2 shadow-[0_2px_10px_rgba(9,9,11,0.04)] flex items-center justify-between gap-4">
          {/* Brand Lockup */}
          <button
            type="button"
            onClick={() => onNavigate('/mbite')}
            className="flex items-center gap-2.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span className="w-8 h-8 rounded-xl bg-[#09090B] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
              M.
            </span>
            <span className="font-extrabold text-[15px] tracking-[-0.02em] text-[#09090B]">
              Mbite
            </span>
            <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] font-medium text-zinc-500">
              OS 2.6
            </span>
          </button>

          {/* Center Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-zinc-600"
          >
            <a
              href="#infrastructure"
              className="hover:text-[#09090B] transition-colors whitespace-nowrap shrink-0"
            >
              Escrow Vault
            </a>
            <a
              href="#infrastructure"
              onClick={() => setSandboxTab('social')}
              className="hover:text-[#09090B] transition-colors whitespace-nowrap shrink-0"
            >
              Social Sync
            </a>
            <a
              href="#infrastructure"
              className="hover:text-[#09090B] transition-colors whitespace-nowrap shrink-0"
            >
              Teams &amp; Domains
            </a>
            <a
              href="#pricing"
              className="hover:text-[#09090B] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          {/* Right Auth & Launch CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/mbite/login')}
              className="hidden sm:inline-flex text-[13px] font-medium text-zinc-600 hover:text-[#09090B] transition-colors cursor-pointer whitespace-nowrap px-2 py-1"
            >
              Merchant Login
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/register')}
              className="px-4 py-2 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <span>Launch Store</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>
      </div>

      {/* 2. Asymmetric 2-Column Editorial Hero + Interactive Live Sandbox */}
      <main className="flex-1">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left 6 Columns: Editorial Value Proposition + URL Preview Bar */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E4E4E7] font-mono text-[11px] font-medium text-zinc-600 tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
              <span>[ SOCIAL COMMERCE &amp; ESCROW INFRASTRUCTURE ]</span>
            </div>

            <h1 className="text-4xl sm:text-[46px] xl:text-[50px] font-extrabold text-[#09090B] tracking-[-0.035em] leading-[1.08]">
              Turn DMs into a{' '}
              <span className="text-[#2563EB]">high-trust</span> storefront in 60 seconds.
            </h1>

            <p className="text-[15px] sm:text-base text-zinc-600 leading-relaxed max-w-xl">
              Stop pasting bank details in chats. Give buyers an instant mobile catalog, pre-loaded Instagram &amp; WhatsApp checkout links, and protected Escrow Vault settlement.
            </p>

            {/* Interactive URL Claim / Preview Bar */}
            <form
              onSubmit={handlePreviewStoreSubmit}
              className="max-w-lg rounded-2xl bg-white border border-[#E4E4E7] p-1.5 pl-4 flex items-center justify-between gap-2 shadow-[0_2px_8px_rgba(9,9,11,0.04)] focus-within:border-[#09090B] transition-colors"
            >
              <div className="flex items-center min-w-0 flex-1 font-mono text-xs sm:text-[13px]">
                <span className="text-zinc-400 select-none shrink-0">mbite.store/</span>
                <input
                  type="text"
                  aria-label="Preview store slug"
                  value={slugInput}
                  onChange={(e) => setSlugInput(e.target.value)}
                  placeholder="zara-luxe-lagos"
                  className="w-full min-w-0 bg-transparent text-[#09090B] font-semibold focus:outline-none py-2 pr-2"
                />
              </div>
              <button
                type="submit"
                className="px-4 sm:px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <span>Preview Store</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {/* Trust Micro-Row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-zinc-500 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span>1% BUYER-PAID ESCROW</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span>INSTANT DM CART LINKS</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#10B981]" />
                <span>CUSTOM DOMAINS</span>
              </span>
            </div>
          </div>

          {/* Right 6 Columns: Interactive Live Sandbox Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-white border border-[#E4E4E7] p-5 shadow-[0_8px_30px_rgba(9,9,11,0.04)] space-y-4">
              {/* Top Segmented Switcher + Live Sandbox Label */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="tablist"
                  aria-label="Mbite Platform Preview Tabs"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]"
                >
                  {(
                    [
                      { id: 'storefront', label: 'Storefront' },
                      { id: 'escrow', label: 'Escrow Vault' },
                      { id: 'social', label: 'IG DM Sync' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={sandboxTab === tab.id}
                      onClick={() => setSandboxTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                        sandboxTab === tab.id
                          ? 'bg-white text-[#09090B] shadow-2xs border border-[#E4E4E7]/80'
                          : 'text-zinc-500 hover:text-[#09090B]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[10px] font-semibold text-[#059669] uppercase tracking-wider">
                  LIVE SANDBOX
                </span>
              </div>

              {/* Sandbox Tab 1: Storefront Preview */}
              {sandboxTab === 'storefront' && (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#09090B] truncate">
                        Zara Luxe &amp; Scents Lagos
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 truncate">
                        mbite.store/zara-luxe-lagos
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[10px] font-semibold text-[#059669] whitespace-nowrap shrink-0">
                      ESCROW VERIFIED
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {featuredItems.map((item) => {
                      const qty = sandboxBagIds[item.id] || 0;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-[#E4E4E7] bg-white p-3 space-y-3"
                        >
                          <div className="relative h-32 rounded-xl overflow-hidden bg-[#F4F4F5] border border-[#E4E4E7]/70">
                            {item.imageUrl && (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="font-mono text-[10px] text-zinc-400 tracking-wide">
                              {item.sku}
                            </div>
                            <div className="text-xs font-bold text-[#09090B] truncate">
                              {item.name}
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-[#09090B] tabular-nums">
                                {formatCurrency(item.price, 'NGN')}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddSandboxItem(item.id)}
                                className="px-3 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                              >
                                {qty > 0 ? `In Bag (${qty})` : '+ Bag'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {sandboxBagCount > 0
                        ? `Sandbox Bag: ${sandboxBagCount} item${sandboxBagCount > 1 ? 's' : ''} · ${formatCurrency(sandboxBagSubtotal, 'NGN')}`
                        : 'Click + Bag to test live cart state'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/store/zara-luxe-lagos')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>Open Full Storefront</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Sandbox Tab 2: Escrow Vault Flow Preview */}
              {sandboxTab === 'escrow' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#2563EB]/[0.04] border border-[#2563EB]/25 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#09090B] inline-flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Central Escrow Vault Split</span>
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-[#059669]">
                        [ VAULT ARMED ]
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-white border border-[#E4E4E7]">
                        <div className="font-mono text-[10px] text-zinc-500 uppercase">
                          Locked Principal
                        </div>
                        <div className="font-mono text-lg font-bold text-[#2563EB] tabular-nums mt-0.5">
                          {formatCurrency(escrowSamplePrincipal, 'NGN')}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-white border border-[#E4E4E7]">
                        <div className="font-mono text-[10px] text-zinc-500 uppercase">
                          1% Vault Fee
                        </div>
                        <div className="font-mono text-lg font-bold text-[#09090B] tabular-nums mt-0.5">
                          {formatCurrency(escrowSampleFee, 'NGN')}
                        </div>
                      </div>
                    </div>

                    <div className="font-mono text-[11px] text-zinc-600 flex items-center justify-between pt-2 border-t border-[#2563EB]/15">
                      <span>Moniepoint / Providus / USDT</span>
                      <span className="text-[#059669] font-semibold">Auto-Settle on Sign-Off</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('/order/MB-89402')}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#10B981]" />
                      <span>Inspect Live Buyer Escrow Order Portal</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Sandbox Tab 3: IG / TikTok DM Sync Preview */}
              {sandboxTab === 'social' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#09090B] inline-flex items-center gap-1.5">
                        <Share2 className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>1-Click IG &amp; TikTok Auto-Cart Link</span>
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">ZARA-OUD-01</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-zinc-700 truncate">
                        mbite.store/zara-luxe-lagos?sku=ZARA-OUD-01&amp;autocart=true
                      </span>
                      <button
                        type="button"
                        onClick={handleCopySandboxDmLink}
                        className="px-2.5 py-1 rounded-lg bg-[#2563EB]/10 hover:bg-[#2563EB]/15 text-[#2563EB] font-mono text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedDmLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedDmLink ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      Paste directly into Instagram DMs or TikTok replies — buyers land directly inside a pre-loaded checkout drawer ready for Bank, MoMo, or USDT Escrow.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/store/zara-luxe-lagos?sku=ZARA-OUD-01&autocart=true')}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#10B981]" />
                    <span>Test Auto-Cart Link in Live Storefront</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3. Asymmetric Bento Infrastructure Grid (Matches Reference Screenshot 1) */}
        <section
          id="infrastructure"
          aria-label="Core Infrastructure Pillars"
          className="max-w-6xl mx-auto px-4 sm:px-6 pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 7-Col Card: Central Escrow Vault */}
            <div className="lg:col-span-7 rounded-3xl bg-white border border-[#E4E4E7] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_1px_3px_rgba(9,9,11,0.03)]">
              <div className="space-y-3">
                <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] font-mono text-[10px] font-semibold text-[#2563EB] uppercase tracking-wider">
                  01 · CENTRAL ESCROW VAULT
                </span>
                <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#09090B]">
                  Eliminate &ldquo;Pay Before Delivery&rdquo; Fear
                </h2>
                <p className="text-sm text-zinc-600 leading-relaxed max-w-xl">
                  Buyers opt into 1% Mbite Escrow at checkout. Funds settle into your in-app merchant wallet the second delivery is confirmed — with zero commission on your sales.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-zinc-500">
                <span>SETTLEMENT RAIL: NGN BANK · MOBILE MONEY · USDT</span>
                <span className="inline-flex items-center gap-1.5 text-[#059669] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                  <span>VAULT ACTIVE</span>
                </span>
              </div>
            </div>

            {/* Right 5-Col Card: RBAC Teams & Custom Domains */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-[#E4E4E7] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_1px_3px_rgba(9,9,11,0.03)]">
              <div className="space-y-3">
                <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] font-mono text-[10px] font-semibold text-zinc-600 uppercase tracking-wider">
                  02 · RBAC TEAMS &amp; DOMAINS
                </span>
                <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#09090B]">
                  Delegate Safely
                </h2>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  Give dispatch riders &amp; managers order access while locking wallet withdrawals strictly to the Store Owner — all running on your custom SSL domain.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex items-center justify-between font-mono text-[11px] text-zinc-500">
                <span>OWNER · MANAGER · DISPATCH</span>
                <Users className="w-4 h-4 text-zinc-400" />
              </div>
            </div>
          </div>
        </section>

        {/* 4. Transparent Monthly Plans (Tactile Spatial Cards) */}
        <section
          id="pricing"
          aria-label="Transparent Pricing Plans"
          className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] font-semibold text-[#2563EB] uppercase tracking-wider">
                Transparent Infrastructure Pricing
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#09090B]">
                Simple monthly plans for every social brand
              </h2>
            </div>
            <div className="font-mono text-xs text-zinc-500">
              Featured Pro Plan: {formatCurrency(proPlan.monthlyPriceNgn, 'NGN')}/mo (${proPlan.monthlyPriceUsd}/mo)
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {pricingPlans.map((plan) => {
              const isPro = plan.id === 'Pro';
              return (
                <div
                  key={plan.id}
                  className={`rounded-3xl bg-white border p-6 flex flex-col justify-between gap-6 transition-all ${
                    isPro
                      ? 'border-[#09090B] shadow-[0_8px_28px_rgba(9,9,11,0.06)]'
                      : 'border-[#E4E4E7]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase text-zinc-500">
                        {plan.id} Tier
                      </span>
                      {isPro && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] font-mono text-[10px] font-semibold text-[#2563EB]">
                          MOST POPULAR
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="text-lg font-bold tracking-[-0.02em] text-[#09090B]">
                        {plan.name}
                      </h3>
                      <div className="mt-2 font-mono">
                        <span className="text-2xl font-bold text-[#09090B] tabular-nums">
                          {formatCurrency(plan.monthlyPriceNgn, 'NGN')}
                        </span>
                        <span className="text-xs text-zinc-500">
                          /mo · ${plan.monthlyPriceUsd}/mo
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 mt-0.5 tabular-nums">
                        Annual: {formatCurrency(plan.annualPriceNgn, 'NGN')}/yr (${plan.annualPriceUsd}/yr)
                      </div>
                    </div>

                    <ul className="space-y-2.5 text-xs text-zinc-600 pt-4 border-t border-[#E4E4E7]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                        <span>
                          Up to <strong className="font-mono text-[#09090B]">{plan.maxProductsLimit.toLocaleString()}</strong> Products
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                        <span>
                          {plan.featureFlags.customDomainSupport
                            ? 'Custom Domain Support (.com / .ng) + SSL'
                            : 'Standard mbite.store/[slug] Storefront'}
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                        <span>
                          {plan.featureFlags.analyticsAccess
                            ? 'Escrow Wallet, Team RBAC & DM Auto-Cart'
                            : 'WhatsApp & Escrow Vault Checkout'}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/mbite/register')}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      isPro
                        ? 'bg-[#09090B] hover:bg-zinc-800 text-white'
                        : 'bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7]'
                    }`}
                  >
                    Start with {plan.name}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Concise Editorial FAQ */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="rounded-3xl bg-white border border-[#E4E4E7] p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <div className="font-mono text-[11px] font-semibold text-zinc-500 uppercase">
                Frequently Asked Questions
              </div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#09090B]">
                Everything merchants ask before launching on Mbite
              </h2>
            </div>

            <div className="divide-y divide-[#E4E4E7]">
              {MBITE_LANDING_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[#09090B] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#09090B]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-xs sm:text-sm text-zinc-600 leading-relaxed max-w-3xl">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Spatial Footer with Direct Workspace Links */}
      <footer className="border-t border-[#E4E4E7] bg-white/80 backdrop-blur-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-[#09090B] text-white font-mono text-[10px] font-bold flex items-center justify-center">
              M.
            </span>
            <span className="font-semibold text-[#09090B]">Mbite</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">Social Commerce &amp; Escrow OS</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-medium">
            <button
              type="button"
              onClick={() => onNavigate('/store/zara-luxe-lagos')}
              className="hover:text-[#09090B] cursor-pointer transition-colors"
            >
              Live Demo Store
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="hover:text-[#09090B] cursor-pointer transition-colors"
            >
              Merchant Dashboard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/admin/escrow')}
              className="hover:text-[#09090B] cursor-pointer transition-colors"
            >
              Super Admin Tower
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
