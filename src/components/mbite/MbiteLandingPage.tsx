import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CreditCard,
  FileCode2,
  Landmark,
  Lock,
  Moon,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Users,
  Zap,
} from 'lucide-react';
import {
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_STANDALONE_PRODUCTS,
  sanitizeMbiteStoreSlug,
  type StandaloneMbitePricingPlan,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import { MbiteSocialLinks } from '../MbiteSocialLinks';

const MBITE_LANDING_FAQS: { q: string; a: string }[] = [
  {
    q: 'How does the 1% Mbite Escrow Vault protect both buyers and merchants?',
    a: 'When a buyer chooses Escrow at checkout, payment settles into a deal-specific Dynamic NUBAN Virtual Account or verified stablecoin vault instead of a personal account. Funds remain protected through the inspection window until the buyer shares their 4-digit Release PIN, then credit your Escrow Wallet immediately.',
  },
  {
    q: 'Can merchants also accept direct payments without escrow?',
    a: 'Yes. Connect your own Paystack, Monnify, Flutterwave, Stripe, or USDT/USDC wallet in Payment & Collection Rails and choose Mbite Escrow Only, Direct Collection Only, or Let Buyer Choose Both store-wide or per product.',
  },
  {
    q: 'How do Digital Instant Keys and Milestone Vaults work?',
    a: 'Software licenses and keys dispense automatically from your uploaded pool on payment, while creative assets, Figma kits, and freelance deliverables lock inside an encrypted Pre-Delivery Vault with hash verification until buyer sign-off.',
  },
  {
    q: 'How fast are verified NUBAN and stablecoin payouts?',
    a: 'Once your 10-digit NUBAN account is resolved against your verified identity or your USDC Base / USDT TRC-20 destination is confirmed, released escrow balances withdraw seamlessly with full ledger transparency.',
  },
];

interface MbiteLandingPageProps {
  pricingPlans: StandaloneMbitePricingPlan[];
  onNavigate: (route: string) => void;
}

type RoutingPreviewTab = 'routing' | 'storefront' | 'escrow';

export const MbiteLandingPage: React.FC<MbiteLandingPageProps> = ({
  pricingPlans,
  onNavigate,
}) => {
  const [slugInput, setSlugInput] = useState('zara-luxe-lagos');
  const [activeTab, setActiveTab] = useState<RoutingPreviewTab>('routing');
  const [selectedRail, setSelectedRail] = useState<'nuban' | 'digital' | 'direct'>('nuban');
  const [sandboxBagIds, setSandboxBagIds] = useState<Record<string, number>>({});
  const [copiedDmLink, setCopiedDmLink] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  const handleToggleTheme = () => {
    if (typeof document === 'undefined') return;
    const nextDark = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', nextDark);
    setIsDarkTheme(nextDark);
    try {
      window.localStorage.setItem('mbite_theme', nextDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  };

  const proPlan =
    pricingPlans.find((p) => p.id === 'Pro') || INITIAL_MBITE_PRICING_PLANS[2];

  const featuredItems = INITIAL_STANDALONE_PRODUCTS.slice(0, 2);
  const sandboxBagCount = Object.values(sandboxBagIds).reduce((s, q) => s + q, 0);
  const sandboxBagSubtotal = featuredItems.reduce(
    (sum, item) => sum + item.price * (sandboxBagIds[item.id] || 0),
    0
  );
  const escrowSamplePrincipal = sandboxBagSubtotal > 0 ? sandboxBagSubtotal : 150000;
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
    <div className="min-h-screen w-full overflow-x-hidden bg-white dark:bg-[#0E1015] text-[#0E1015] dark:text-[#FAFAFA] flex flex-col">
      {/* 1. Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0E1015]/95 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#262938]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/mbite')}
            className="flex items-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-full bg-[#4635F5] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0">
              M.
            </span>
            <span className="font-extrabold text-[17px] tracking-[-0.03em] text-[#0E1015] dark:text-[#FAFAFA]">
              Mbite Storefront
            </span>
          </button>

          {/* Zone 2: Concise Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-[14px] font-medium text-[#4B5563] dark:text-zinc-400"
          >
            <a
              href="#routing-architecture"
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0"
            >
              Escrow Routing
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/deal/ESC-2026-9041')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Deal Room
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/seller/zara-luxe-lagos')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Scorecard
            </button>
            <a
              href="#pricing"
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          {/* Zone 3: Theme + Primary Pill CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={isDarkTheme ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#151823] text-[#4B5563] dark:text-zinc-300 cursor-pointer transition-colors"
            >
              {isDarkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/login')}
              className="hidden sm:inline-flex text-[13px] font-semibold text-[#4B5563] dark:text-zinc-300 hover:text-[#0E1015] dark:hover:text-[#FAFAFA] transition-colors cursor-pointer whitespace-nowrap px-2 py-1"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/deal/ESC-2026-9041')}
              className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <span>Create Escrow Link</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* 2. Hero Section with Soft Periwinkle Ambient Spatial Wash */}
        <section className="bg-lifi-wash border-b border-[#E5E7EB] dark:border-[#262938]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left 6 Columns: Direct Value Proposition & Storefront Bar */}
            <div className="lg:col-span-6 space-y-6">
              <div className="font-mono text-xs font-semibold text-[#4635F5] dark:text-[#818CF8] tracking-tight">
                //escrow_routing · social_commerce
              </div>

              <h1 className="text-4xl sm:text-[48px] xl:text-[54px] font-extrabold text-[#0E1015] dark:text-[#FAFAFA] tracking-[-0.03em] leading-[1.06]">
                One storefront for direct gateways and{' '}
                <span className="text-[#4635F5] dark:text-[#818CF8]">protected escrow.</span>
              </h1>

              <p className="text-base text-[#4B5563] dark:text-zinc-400 leading-relaxed max-w-xl">
                Launch an instant mobile catalog, generate 30-second escrow links for WhatsApp and Instagram deals, deliver digital files safely, and settle directly to verified NUBAN banks or USDT/USDC.
              </p>

              {/* Pill URL Preview Input */}
              <form
                onSubmit={handlePreviewStoreSubmit}
                className="max-w-lg rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] p-1.5 pl-5 flex items-center justify-between gap-2 shadow-[0_4px_18px_rgba(70,53,245,0.06)] focus-within:border-[#4635F5] transition-colors"
              >
                <div className="flex items-center min-w-0 flex-1 font-mono text-xs sm:text-[13px]">
                  <span className="text-[#4B5563] dark:text-zinc-400 select-none shrink-0">
                    mbite.store/
                  </span>
                  <input
                    type="text"
                    aria-label="Preview store slug"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="zara-luxe-lagos"
                    className="w-full min-w-0 bg-transparent text-[#0E1015] dark:text-[#FAFAFA] font-semibold focus:outline-none py-2 pr-2"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open Storefront</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Clean Secondary Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('/mbite/register')}
                  className="px-5 py-2.5 rounded-full bg-[#0E1015] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#0E1015] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                >
                  <span>Launch Merchant Account</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/seller/zara-luxe-lagos')}
                  className="px-5 py-2.5 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA] hover:border-[#4635F5] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Verified Seller Scorecard</span>
                </button>
              </div>

              {/* Clean Text Metadata Row */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[11px] text-[#4B5563] dark:text-zinc-400 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>1% Escrow Protection</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Dynamic NUBAN &amp; USDC/USDT</span>
                <span aria-hidden="true">·</span>
                <span>Zero Sale Commission</span>
              </div>
            </div>

            {/* Right 6 Columns: Unified Spatial Routing Diagram Card */}
            <div className="lg:col-span-6">
              <div className="rounded-[24px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] p-5 sm:p-6 shadow-[0_12px_36px_rgba(70,53,245,0.08)] space-y-5">
                {/* Mode Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    role="tablist"
                    aria-label="Mbite Platform Preview Tabs"
                    className="inline-flex items-center gap-1 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]"
                  >
                    {(
                      [
                        { id: 'routing', label: 'Unified Rails' },
                        { id: 'storefront', label: 'Storefront' },
                        { id: 'escrow', label: 'Fee Split' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                          activeTab === tab.id
                            ? 'bg-[#4635F5] text-white'
                            : 'text-[#4B5563] dark:text-zinc-400 hover:text-[#0E1015] dark:hover:text-[#FAFAFA]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <span className="font-mono text-[11px] font-semibold text-[#10B981]">
                    Live Settlement Engine
                  </span>
                </div>

                {/* Tab 1: Spatial Routing Architecture Diagram */}
                {activeTab === 'routing' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-lifi-routing-wash border border-[#E5E7EB] dark:border-[#262938] space-y-4">
                      {/* Source Node */}
                      <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                        <div>
                          <div className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                            //buyer_intent
                          </div>
                          <div className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA] mt-0.5">
                            Storefront Cart or 30s Quick Link (ESC-2026-9041)
                          </div>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums">
                          {formatCurrency(escrowSamplePrincipal, 'NGN')}
                        </span>
                      </div>

                      {/* 3 Unified Checkout Rails */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSelectedRail('nuban')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            selectedRail === 'nuban'
                              ? 'bg-[#4635F5] border-[#4635F5] text-white'
                              : 'bg-white dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA]'
                          }`}
                        >
                          <Landmark
                            className={`w-4 h-4 mb-2 ${
                              selectedRail === 'nuban' ? 'text-white' : 'text-[#4635F5]'
                            }`}
                          />
                          <div className="text-xs font-bold">Dynamic NUBAN Escrow</div>
                          <div
                            className={`font-mono text-[10px] mt-1 ${
                              selectedRail === 'nuban'
                                ? 'text-white/80'
                                : 'text-[#4B5563] dark:text-zinc-400'
                            }`}
                          >
                            PIN-Locked Vault
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedRail('digital')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            selectedRail === 'digital'
                              ? 'bg-[#4635F5] border-[#4635F5] text-white'
                              : 'bg-white dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA]'
                          }`}
                        >
                          <FileCode2
                            className={`w-4 h-4 mb-2 ${
                              selectedRail === 'digital' ? 'text-white' : 'text-[#4635F5]'
                            }`}
                          />
                          <div className="text-xs font-bold">Digital Delivery</div>
                          <div
                            className={`font-mono text-[10px] mt-1 ${
                              selectedRail === 'digital'
                                ? 'text-white/80'
                                : 'text-[#4B5563] dark:text-zinc-400'
                            }`}
                          >
                            Keys &amp; Hash Vault
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedRail('direct')}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                            selectedRail === 'direct'
                              ? 'bg-[#4635F5] border-[#4635F5] text-white'
                              : 'bg-white dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-[#FAFAFA]'
                          }`}
                        >
                          <CreditCard
                            className={`w-4 h-4 mb-2 ${
                              selectedRail === 'direct' ? 'text-white' : 'text-[#4635F5]'
                            }`}
                          />
                          <div className="text-xs font-bold">Direct Merchant Gateways</div>
                          <div
                            className={`font-mono text-[10px] mt-1 ${
                              selectedRail === 'direct'
                                ? 'text-white/80'
                                : 'text-[#4B5563] dark:text-zinc-400'
                            }`}
                          >
                            Paystack · Stripe · USDT
                          </div>
                        </button>
                      </div>

                      {/* Destination Summary */}
                      <div className="p-3.5 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono text-[10px] text-[#10B981] font-semibold block">
                            //verified_settlement
                          </span>
                          <span className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                            {selectedRail === 'nuban'
                              ? 'Dynamic Moniepoint/Providus NUBAN → 4-Digit PIN Release → Verified NUBAN Payout'
                              : selectedRail === 'digital'
                              ? 'Encrypted SHA-256 Pre-Delivery Vault → Auto-Watermark Unlock on Sign-Off'
                              : 'Zero-Escrow Instant Collection directly to Merchant Keys or Wallet'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onNavigate('/deal/ESC-2026-9041')}
                        className="flex-1 py-2.5 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Inspect Live 5-State Deal Room</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/mbite/dashboard/analytics')}
                        className="py-2.5 px-5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-[#FAFAFA] hover:border-[#4635F5] text-xs font-semibold cursor-pointer transition"
                      >
                        Merchant Workspace
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 2: Storefront Sandbox */}
                {activeTab === 'storefront' && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-2xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                          Zara Luxe &amp; Scents Lagos
                        </div>
                        <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400 truncate">
                          mbite.store/zara-luxe-lagos
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-[#10B981] whitespace-nowrap shrink-0">
                        Escrow Verified
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {featuredItems.map((item) => {
                        const qty = sandboxBagIds[item.id] || 0;
                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-3 space-y-3"
                          >
                            <div className="relative h-28 rounded-xl overflow-hidden bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938]">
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
                              <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                                {item.sku}
                              </div>
                              <div className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                                {item.name}
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums">
                                  {formatCurrency(item.price, 'NGN')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddSandboxItem(item.id)}
                                  className="px-3.5 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-[11px] font-semibold cursor-pointer transition whitespace-nowrap"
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
                      <span className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400 tabular-nums">
                        {sandboxBagCount > 0
                          ? `Bag: ${sandboxBagCount} item${sandboxBagCount > 1 ? 's' : ''} · ${formatCurrency(sandboxBagSubtotal, 'NGN')}`
                          : 'Add an item to preview checkout totals'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('/store/zara-luxe-lagos')}
                        className="text-xs font-semibold text-[#4635F5] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <span>Open Storefront</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 3: Fee Split & IG Link */}
                {activeTab === 'escrow' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-[#EEF0FF]/60 dark:bg-[#4635F5]/10 border border-[#4635F5]/25 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0E1015] dark:text-[#FAFAFA] inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#4635F5]" />
                          <span>Configurable 1% Escrow Fee Split</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#10B981]">
                          Vault Ready
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                          <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                            Deal Principal
                          </div>
                          <div className="font-mono text-lg font-bold text-[#4635F5] dark:text-[#818CF8] tabular-nums mt-0.5">
                            {formatCurrency(escrowSamplePrincipal, 'NGN')}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                          <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                            1% Escrow Fee
                          </div>
                          <div className="font-mono text-lg font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums mt-0.5">
                            {formatCurrency(escrowSampleFee, 'NGN')}
                          </div>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-300 truncate">
                          mbite.store/zara-luxe-lagos?sku=ZARA-OUD-01&amp;autocart=true
                        </span>
                        <button
                          type="button"
                          onClick={handleCopySandboxDmLink}
                          className="px-3 py-1 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#818CF8] font-mono text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedDmLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedDmLink ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate('/order/MB-89402')}
                      className="w-full py-2.5 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Inspect Live Buyer Escrow Order</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Architectural Capability Grid */}
        <section
          id="routing-architecture"
          aria-label="Core Infrastructure Pillars"
          className="max-w-6xl mx-auto px-4 sm:px-6 py-16 space-y-8"
        >
          <div className="max-w-2xl space-y-2">
            <div className="font-mono text-xs font-semibold text-[#4635F5] dark:text-[#818CF8]">
              //dynamic_nuban · //digital_vault
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0E1015] dark:text-[#FAFAFA]">
              Engineered for verified social commerce and instant payouts.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-[24px] bg-[#F8F9FC] dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                  01. Dynamic Virtual Account Escrow
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
                  Deal-specific NUBANs &amp; 4-digit PIN release
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-zinc-400 leading-relaxed max-w-xl">
                  Each protected order generates a unique virtual bank account or stablecoin vault. Sellers upload pre-shipment photos and IMEI/serial proof; funds credit verified payout banks only on buyer delivery PIN sign-off.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
                <span>Moniepoint · Providus · USDC Base · USDT TRC-20</span>
                <span className="text-[#10B981] font-semibold">Double-Entry Balanced</span>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-[24px] bg-[#F8F9FC] dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="font-mono text-[11px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                  02. Verified NUBAN &amp; RBAC
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
                  Delegate fulfillment safely
                </h3>
                <p className="text-sm text-[#4B5563] dark:text-zinc-400 leading-relaxed">
                  Resolve 10-digit Nigerian payout accounts against your verified identity, connect custom SSL domains, and give dispatch staff order access while keeping withdrawals locked to Owners.
                </p>
              </div>

              <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between font-mono text-[11px] text-[#4B5563] dark:text-zinc-400">
                <span>Owner · Manager · Fulfillment</span>
                <Users className="w-4 h-4 text-[#4635F5]" />
              </div>
            </div>
          </div>
        </section>

        {/* 4. Transparent Monthly Plans */}
        <section
          id="pricing"
          aria-label="Transparent Pricing Plans"
          className="bg-[#F8F9FC] dark:bg-[#11131B] border-y border-[#E5E7EB] dark:border-[#262938] py-16"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1.5">
                <div className="font-mono text-xs font-semibold text-[#4635F5] dark:text-[#818CF8]">
                  //transparent_pricing
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#0E1015] dark:text-[#FAFAFA]">
                  Simple plans with zero sale commissions
                </h2>
              </div>
              <div className="font-mono text-xs text-[#4B5563] dark:text-zinc-400 tabular-nums">
                Featured Pro: {formatCurrency(proPlan.monthlyPriceNgn, 'NGN')}/mo (${proPlan.monthlyPriceUsd}/mo)
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {pricingPlans.map((plan) => {
                const isPro = plan.id === 'Pro';
                return (
                  <div
                    key={plan.id}
                    className={`rounded-[22px] bg-white dark:bg-[#151823] border p-6 flex flex-col justify-between gap-6 transition-all ${
                      isPro
                        ? 'border-[#4635F5] shadow-[0_8px_28px_rgba(70,53,245,0.08)]'
                        : 'border-[#E5E7EB] dark:border-[#262938]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="font-semibold text-[#4B5563] dark:text-zinc-400">
                          {plan.id} Tier
                        </span>
                        {isPro && (
                          <span className="font-semibold text-[#4635F5] dark:text-[#818CF8]">
                            Recommended
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="text-lg font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
                          {plan.name}
                        </h3>
                        <div className="mt-2 font-mono">
                          <span className="text-2xl font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums">
                            {formatCurrency(plan.monthlyPriceNgn, 'NGN')}
                          </span>
                          <span className="text-xs text-[#4B5563] dark:text-zinc-400">
                            /mo · ${plan.monthlyPriceUsd}/mo
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-[#4B5563] dark:text-zinc-400 mt-0.5 tabular-nums">
                          Annual: {formatCurrency(plan.annualPriceNgn, 'NGN')}/yr (${plan.annualPriceUsd}/yr)
                        </div>
                      </div>

                      <ul className="space-y-2.5 text-xs text-[#4B5563] dark:text-zinc-400 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span>
                            Up to{' '}
                            <strong className="font-mono text-[#0E1015] dark:text-[#FAFAFA]">
                              {plan.maxProductsLimit.toLocaleString()}
                            </strong>{' '}
                            Products &amp; Digital SKUs
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span>
                            {plan.featureFlags.customDomainSupport
                              ? 'Custom Domain (.com / .ng) + SSL'
                              : 'Standard mbite.store/[slug] Storefront'}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span>
                            {plan.featureFlags.analyticsAccess
                              ? 'Escrow Wallet, Team RBAC & DM Auto-Cart'
                              : 'Dual-Rail Checkout & Quick Escrow Links'}
                          </span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate('/mbite/register')}
                      className={`w-full py-2.5 px-5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                        isPro
                          ? 'bg-[#4635F5] hover:bg-[#3B49DF] text-white'
                          : 'bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] text-[#0E1015] dark:text-[#FAFAFA] border border-[#E5E7EB] dark:border-[#262938]'
                      }`}
                    >
                      Start with {plan.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 5. Concise Editorial FAQ */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16">
          <div className="rounded-[24px] bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-[#4635F5] dark:text-[#818CF8]">
                //frequently_asked
              </div>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-[#0E1015] dark:text-[#FAFAFA]">
                Everything merchants ask before launching
              </h2>
            </div>

            <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938]">
              {MBITE_LANDING_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-semibold text-[#0E1015] dark:text-[#FAFAFA] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#4B5563] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#4635F5]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="mt-2.5 text-xs sm:text-sm text-[#4B5563] dark:text-zinc-400 leading-relaxed max-w-3xl">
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

      {/* Quiet Footer */}
      <footer className="border-t border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#4B5563] dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#4635F5] text-white font-mono text-[10px] font-bold flex items-center justify-center">
              M.
            </span>
            <span className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">Mbite Storefront</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px]">Dual-Rail Checkout &amp; Escrow</span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-medium">
            <button
              type="button"
              onClick={() => onNavigate('/store/zara-luxe-lagos')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] cursor-pointer transition-colors"
            >
              Demo Store
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/deal/ESC-2026-9041')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] cursor-pointer transition-colors"
            >
              Quick Escrow Deal
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/seller/zara-luxe-lagos')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] cursor-pointer transition-colors"
            >
              Seller Scorecard
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/mbite/dashboard/analytics')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] cursor-pointer transition-colors"
            >
              Merchant Workspace
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/app/admin/escrow')}
              className="hover:text-[#0E1015] dark:hover:text-[#FAFAFA] cursor-pointer transition-colors"
            >
              Control Tower
            </button>
          </div>
        </div>

        <div className="border-t border-[#E5E7EB] dark:border-[#262938]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left text-xs text-[#4B5563] dark:text-zinc-400">
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5">
              <span className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                Part of the Mbite Ecosystem
              </span>
              <span className="hidden sm:inline text-[#D1D5DB] dark:text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px]">© 2026 Mbite</span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#4B5563] dark:text-zinc-400">
                Community
              </span>
              <MbiteSocialLinks location="storefront_footer" />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
