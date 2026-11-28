import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessVerticalType } from '../types/paysync';
import { BUSINESS_VERTICAL_CONFIGS } from '../utils/multiVerticalLogic';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Gift,
  HelpCircle,
  Landmark,
  Layers,
  Lock,
  Menu,
  Package,
  Phone,
  Pill,
  Plus,
  Radar,
  RefreshCw,
  Shirt,
  ShoppingCart,
  Smartphone,
  Store,
  UserCheck,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SEOHead } from './SEOHead';
import { MbiteOsLogo } from './MbiteOsLogo';
import { PAYSYNCOS_FAQ_ITEMS } from '../utils/seoAndFaqSchema';

type SimulatorTab = 'pos' | 'offline' | 'reconcile';

interface SimCartItem {
  sku: string;
  name: string;
  price: number;
  qty: number;
}

const SIM_PRODUCTS: Array<{ sku: string; name: string; price: number; stock: string }> = [
  { sku: 'PEAK_MILK_01', name: 'Peak Milk Tin 400g', price: 3200, stock: '24 LEFT' },
  { sku: 'GP_PASTA_02', name: 'Golden Penny Spaghetti', price: 1450, stock: '42 LEFT' },
  { sku: 'MALTINA_6PK', name: 'Maltina Can (6-Pack)', price: 4800, stock: '18 LEFT' },
];

export const LandingPage: React.FC = () => {
  const {
    navigateTo,
    setBusinessVertical,
    businessVertical,
    bookLiveDemo,
    login,
    loginAsSalesAgent,
    publishedPlans,
    formatAmount,
  } = usePaySync();

  const [previewVertical, setPreviewVertical] = useState<BusinessVerticalType>(
    businessVertical || 'supermarket'
  );
  const [simTab, setSimTab] = useState<SimulatorTab>('pos');
  const [simCart, setSimCart] = useState<SimCartItem[]>([
    { sku: 'PEAK_MILK_01', name: 'Peak Milk Tin 400g', price: 3200, qty: 2 },
    { sku: 'GP_PASTA_02', name: 'Golden Penny Spaghetti', price: 1450, qty: 1 },
  ]);
  const [simCheckoutToast, setSimCheckoutToast] = useState<string | null>(null);
  const [simOfflineQueue, setSimOfflineQueue] = useState<
    Array<{ id: string; amount: number; method: string; status: 'QUEUED' | 'SYNCED' }>
  >([
    { id: 'OFF-9041', amount: 14500, method: 'CASH', status: 'QUEUED' },
    { id: 'OFF-9042', amount: 28900, method: 'TRANSFER', status: 'QUEUED' },
  ]);
  const [simSyncedNow, setSimSyncedNow] = useState(false);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaqIndices, setOpenFaqIndices] = useState<number[]>([0, 1]);

  // Sign-In Modal State
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInTab, setSignInTab] = useState<'merchant' | 'agent'>('merchant');
  const [signInEmail, setSignInEmail] = useState('accounts@ekomegasupermarket.ng');
  const [signInPassword, setSignInPassword] = useState('password123');
  const [signInDestination, setSignInDestination] = useState<'dashboard' | 'pos'>('dashboard');
  const [signInError, setSignInError] = useState<string | null>(null);

  // Demo Booking Modal & Form State
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoFullName, setDemoFullName] = useState('');
  const [demoStoreName, setDemoStoreName] = useState('');
  const [demoPhone, setDemoPhone] = useState('');
  const [demoBranchesCount, setDemoBranchesCount] = useState<'1' | '2–5' | '6+'>('2–5');
  const [demoDateTime, setDemoDateTime] = useState('Tomorrow at 11:00 AM WAT');
  const [demoBookedSuccess, setDemoBookedSuccess] = useState(false);

  const activeVerticalConfig = BUSINESS_VERTICAL_CONFIGS[previewVertical];

  const simTotal = simCart.reduce((acc, item) => acc + item.price * item.qty, 0);

  const handleSimAddProduct = (prod: (typeof SIM_PRODUCTS)[number]) => {
    setSimCheckoutToast(null);
    setSimCart((prev) => {
      const existing = prev.find((i) => i.sku === prod.sku);
      if (existing) {
        return prev.map((i) => (i.sku === prod.sku ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { sku: prod.sku, name: prod.name, price: prod.price, qty: 1 }];
    });
  };

  const handleSimCompleteSale = () => {
    if (simCart.length === 0) return;
    setSimCheckoutToast(`Receipt #MBT-${Math.floor(1000 + Math.random() * 9000)} settled (${formatAmount(simTotal)})`);
    setSimCart([]);
  };

  const handleSimFlushQueue = () => {
    setSimOfflineQueue((prev) => prev.map((q) => ({ ...q, status: 'SYNCED' })));
    setSimSyncedNow(true);
  };

  const handleSimAddOfflineSale = () => {
    setSimSyncedNow(false);
    const nextNum = 9043 + simOfflineQueue.length;
    setSimOfflineQueue((prev) => [
      { id: `OFF-${nextNum}`, amount: 9600, method: 'CASH', status: 'QUEUED' },
      ...prev,
    ]);
  };

  const toggleFaqIndex = (idx: number) => {
    setOpenFaqIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleDeployClick = (selectedVertical?: BusinessVerticalType) => {
    if (selectedVertical) {
      setBusinessVertical(selectedVertical);
    }
    navigateTo('/register');
  };

  const handleOpenDemoModal = () => {
    setDemoBookedSuccess(false);
    setDemoModalOpen(true);
  };

  const handleSubmitDemoBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoFullName.trim() || !demoStoreName.trim() || !demoPhone.trim()) return;
    bookLiveDemo({
      fullName: demoFullName.trim(),
      businessName: demoStoreName.trim(),
      phoneNumber: demoPhone.trim(),
      branchesCount: demoBranchesCount,
      preferredDateTime: demoDateTime.trim() || 'Tomorrow at 11:00 AM WAT',
    });
    setDemoBookedSuccess(true);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const verticalTabs: Array<{ id: BusinessVerticalType; label: string; icon: React.ReactNode }> = [
    { id: 'supermarket', label: 'Supermarkets', icon: <ShoppingCart className="w-3.5 h-3.5" /> },
    { id: 'pharmacy', label: 'Pharmacies', icon: <Pill className="w-3.5 h-3.5" /> },
    { id: 'boutique', label: 'Boutiques', icon: <Shirt className="w-3.5 h-3.5" /> },
    { id: 'phones_and_gadgets', label: 'Gadgets', icon: <Smartphone className="w-3.5 h-3.5" /> },
    { id: 'homeware', label: 'Homeware', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'qsr_eatery', label: 'QSRs', icon: <UtensilsCrossed className="w-3.5 h-3.5" /> },
  ];

  // Dynamic Tier Plans synchronized from Super Admin Pricing Manager
  const litePlan = publishedPlans?.find((p) => p.id === 'lite') || {
    id: 'lite',
    tierKey: 'Starter' as const,
    planName: 'Lite Plan (Starter)',
    badgeText: 'LITE PLAN',
    monthlyPriceNgn: 6500,
    annualPriceNgn: 65000,
    description: 'Ideal for single-branch neighborhood stores with up to 2 cashier logins and 300 SKUs.',
    maxBranchesAllowed: 1,
    maxCashierLogins: 2,
    maxSkus: 300,
    featureFlags: {
      has_expiry_guardrails: false,
      has_imei_tracking: false,
      has_ai_sentinel: false,
      has_multi_branch: false,
    },
    featuresList: [
      '1 Branch & 2 Cashier Logins',
      'Up to 300 SKUs & Bulk CSV Import',
      'Bring Your Own POS Terminal (BYOT)',
      '58mm/80mm Thermal Receipt Printing',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  };

  const proPlan = publishedPlans?.find((p) => p.id === 'pro') || {
    id: 'pro',
    tierKey: 'Growth' as const,
    planName: 'Pro Plan',
    badgeText: 'PRO PLAN • MOST POPULAR',
    monthlyPriceNgn: 15000,
    annualPriceNgn: 150000,
    description: 'Unlocks multi-vertical inventory guardrails, AI Sentinel, and multi-branch switching.',
    maxBranchesAllowed: 3,
    maxCashierLogins: 10,
    maxSkus: 5000,
    featureFlags: {
      has_expiry_guardrails: true,
      has_imei_tracking: true,
      has_ai_sentinel: true,
      has_multi_branch: true,
    },
    featuresList: [
      'Expiry Lockouts, IMEI Capture & Recipe BOM',
      'AI Autopilot Sentinel & Anomaly Watchtower',
      'Multi-Branch Switching & Isolated Branch SKUs',
      'Points-Based Loyalty & Branded Gift Cards',
    ],
    popular: true,
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  };

  const enterprisePlan = publishedPlans?.find((p) => p.id === 'enterprise') || {
    id: 'enterprise',
    tierKey: 'Enterprise' as const,
    planName: 'Enterprise Plan',
    badgeText: 'ENTERPRISE TIER',
    monthlyPriceNgn: 45000,
    annualPriceNgn: 450000,
    description: 'For retail chains requiring unlimited branches, white-glove CSV onboarding, and dedicated SLA.',
    maxBranchesAllowed: 999,
    maxCashierLogins: 999,
    maxSkus: 99999,
    featureFlags: {
      has_expiry_guardrails: true,
      has_imei_tracking: true,
      has_ai_sentinel: true,
      has_multi_branch: true,
    },
    featuresList: [
      'Unlimited Branches & Cashiers',
      'Full Multi-Vertical Guardrails (IMEI, Expiry, BOM)',
      '24/7 AI Autopilot Sentinel & Variance Audits',
      'Dedicated Retail Success & CSV Migration Engineer',
    ],
    updatedAtIso: '2026-11-11T00:00:00.000Z',
  };

  const queuedCount = simOfflineQueue.filter((q) => q.status === 'QUEUED').length;

  return (
    <div className="min-h-screen bg-[#F7F7F5] bg-spatial-dots-16 text-[#09090B] font-sans antialiased selection:bg-[#09090B] selection:text-white">
      <SEOHead />

      {/* FLOATING GLASS CAPSULE NAVBAR */}
      <div className="sticky top-0 z-40 px-4 pt-4 sm:pt-6 pointer-events-none">
        <header
          data-testid="landing-capsule-navbar"
          className="pointer-events-auto max-w-5xl mx-auto rounded-full bg-white/85 backdrop-blur-md border border-[#E4E4E7] px-4 sm:px-5 py-2.5 shadow-sm flex items-center justify-between gap-3"
        >
          <MbiteOsLogo badge="OS 2.6" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-600">
            <button
              type="button"
              onClick={() => scrollToSection('bento-pillars')}
              className="hover:text-[#09090B] transition cursor-pointer"
            >
              Offline POS
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-[#09090B] transition cursor-pointer"
            >
              Verticals
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-[#09090B] transition cursor-pointer"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/mbite')}
              className="hover:text-[#2563EB] transition cursor-pointer"
            >
              Mbite Storefront
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                setSignInModalOpen(true);
              }}
              className="hidden sm:inline-flex text-xs font-medium text-zinc-600 hover:text-[#09090B] px-2 py-1.5 transition cursor-pointer"
            >
              Merchant Login
            </button>
            <button
              type="button"
              data-testid="landing-launch-cta"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-4 py-2 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer tactile-btn-shadow whitespace-nowrap"
            >
              <span>Launch MbiteOS</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle mobile navigation"
              className="md:hidden p-1.5 rounded-full border border-[#E4E4E7] bg-white text-[#09090B] cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Capsule Menu */}
        {mobileNavOpen && (
          <div className="pointer-events-auto md:hidden max-w-5xl mx-auto mt-2 rounded-2xl bg-white/95 backdrop-blur-md border border-[#E4E4E7] shadow-lg p-3 grid grid-cols-2 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                scrollToSection('bento-pillars');
              }}
              className="p-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-left"
            >
              Offline POS
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                scrollToSection('pricing');
              }}
              className="p-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-left"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setSignInModalOpen(true);
              }}
              className="p-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-left"
            >
              Merchant Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                navigateTo('/mbite');
              }}
              className="p-2.5 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] text-left"
            >
              Mbite Storefront →
            </button>
          </div>
        )}
      </div>

      {/* A. EDITORIAL SPLIT HERO + INTERACTIVE 3-TAB SIMULATOR DOCK */}
      <section className="pt-10 pb-14 lg:pt-14 lg:pb-16 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left 6 Columns: Editorial Copy & CTAs */}
          <div className="lg:col-span-6 space-y-6 pt-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E4E4E7] shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                [ OFFLINE-FIRST RETAIL &amp; POS INFRASTRUCTURE ]
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-extrabold tracking-[-0.035em] text-[#09090B] leading-[1.06]">
              Run your store with{' '}
              <span className="text-[#2563EB]">zero-leakage</span> POS &amp; live books.
            </h1>

            <p className="text-[15px] sm:text-base text-zinc-600 leading-relaxed max-w-xl">
              MbiteOS replaces paper notebooks and spreadsheet stock takes with an offline-resilient POS register, shift-bound bank transfer reconciliation, multi-branch inventory control, and direct Mbite Storefront sync.
            </p>

            {/* Primary CTA Capsule + Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleDeployClick(previewVertical)}
                className="px-6 py-3 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer tactile-btn-shadow"
              >
                <span>Start 14-Day Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigateTo('/app/pos', 'cashier')}
                className="px-5 py-3 rounded-full bg-white hover:bg-zinc-50 border border-[#E4E4E7] text-[#09090B] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer spatial-card"
              >
                <ShoppingCart className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Open POS Register</span>
              </button>
              <button
                type="button"
                onClick={handleOpenDemoModal}
                className="px-4 py-3 rounded-full text-zinc-600 hover:text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Book Team Demo</span>
              </button>
            </div>

            {/* Mono Micro-Proof Strip */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3 h-3 text-[#10B981]" /> OFFLINE INDEXEDDB VAULT
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3 h-3 text-[#10B981]" /> BYOT POS TERMINAL READY
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3 h-3 text-[#10B981]" /> 58MM / 80MM THERMAL RECEIPTS
              </span>
            </div>
          </div>

          {/* Right 6 Columns: Interactive 3-Tab Tactile Spatial Simulator Dock */}
          <div className="lg:col-span-6">
            <div
              data-testid="landing-simulator-dock"
              className="bg-white rounded-3xl border border-[#E4E4E7] p-5 spatial-card space-y-4"
            >
              {/* Dock Top Bar: 3-Tab Pill Switcher + Live Sandbox Badge */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="MbiteOS Interactive Preview"
                  className="inline-flex items-center p-1 rounded-full bg-[#F7F7F5] border border-[#E4E4E7]"
                >
                  {(
                    [
                      { id: 'pos', label: 'POS Register' },
                      { id: 'offline', label: 'Offline Sync Queue' },
                      { id: 'reconcile', label: 'Daily Reconciliation' },
                    ] as const
                  ).map((tab) => {
                    const active = simTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSimTab(tab.id)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-white text-[#09090B] shadow-xs border border-[#E4E4E7]'
                            : 'text-zinc-500 hover:text-[#09090B]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#10B981]/[0.08] border border-[#10B981]/30 text-[#10B981]">
                  LIVE_SANDBOX
                </span>
              </div>

              {/* TAB 1: POS REGISTER */}
              {simTab === 'pos' && (
                <div className="space-y-3.5">
                  <div className="rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] px-4 py-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#09090B] tracking-tight">
                        Ikeja Flagship · Till #01
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        MBITEOS REGISTER · BARCODE READY
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#10B981]/[0.1] border border-[#10B981]/30 text-[#10B981]">
                      ● SHIFT ACTIVE
                    </span>
                  </div>

                  {/* Tactile Product Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SIM_PRODUCTS.map((prod) => (
                      <div
                        key={prod.sku}
                        className="rounded-2xl bg-white border border-[#E4E4E7] p-3 flex flex-col justify-between gap-2.5 hover:border-[#09090B]/40 transition"
                      >
                        <div className="h-14 rounded-xl bg-[#09090B] text-white font-mono text-[10px] flex items-center justify-center tracking-wider">
                          {prod.sku}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-[#09090B] truncate">{prod.name}</div>
                          <div className="font-mono text-[10px] text-zinc-500 mt-0.5">
                            {prod.stock}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 pt-1">
                          <span className="font-mono text-xs font-bold text-[#09090B] tabular-nums">
                            {formatAmount(prod.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSimAddProduct(prod)}
                            className="px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white font-mono text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Plus className="w-2.5 h-2.5" /> Add
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Mini Checkout Strip */}
                  <div className="rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono text-[10px] uppercase text-zinc-500">
                        ACTIVE CART ({simCart.reduce((s, i) => s + i.qty, 0)} ITEMS)
                      </div>
                      <div className="font-mono text-base font-extrabold text-[#09090B] tabular-nums">
                        {formatAmount(simTotal)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={simCart.length === 0}
                      onClick={handleSimCompleteSale}
                      className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer tactile-btn-shadow"
                    >
                      Complete Sale →
                    </button>
                  </div>

                  {simCheckoutToast && (
                    <div className="rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/30 px-3.5 py-2 font-mono text-[11px] font-semibold text-[#10B981] flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{simCheckoutToast}</span>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: OFFLINE SYNC QUEUE */}
              {simTab === 'offline' && (
                <div className="space-y-3.5">
                  <div className="rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {queuedCount > 0 ? (
                        <WifiOff className="w-4 h-4 text-[#E11D48]" />
                      ) : (
                        <Wifi className="w-4 h-4 text-[#10B981]" />
                      )}
                      <div>
                        <div className="text-xs font-bold text-[#09090B]">
                          IndexedDB Offline Resilience Queue
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          ZERO DROPPED RECEIPTS DURING ISP OUTAGES
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                        queuedCount > 0
                          ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/30 text-[#E11D48]'
                          : 'bg-[#10B981]/[0.08] border-[#10B981]/30 text-[#10B981]'
                      }`}
                    >
                      {queuedCount > 0 ? `[ QUEUED: ${queuedCount} ]` : '[ ALL SYNCED ]'}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[#E4E4E7] divide-y divide-[#E4E4E7] overflow-hidden">
                    {simOfflineQueue.slice(0, 4).map((tx) => (
                      <div
                        key={tx.id}
                        className="px-4 py-2.5 bg-white flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono font-bold text-[#09090B]">{tx.id}</span>
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                            {tx.method}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-[#09090B] tabular-nums">
                            {formatAmount(tx.amount)}
                          </span>
                          <span
                            className={`font-mono text-[10px] font-bold uppercase ${
                              tx.status === 'SYNCED' ? 'text-[#10B981]' : 'text-[#E11D48]'
                            }`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleSimAddOfflineSale}
                      className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-semibold cursor-pointer"
                    >
                      + Queue Offline Receipt
                    </button>
                    <button
                      type="button"
                      onClick={handleSimFlushQueue}
                      className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Flush Queue to Cloud</span>
                    </button>
                  </div>

                  {simSyncedNow && (
                    <div className="rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/30 px-3.5 py-2 font-mono text-[11px] font-semibold text-[#10B981]">
                      ✓ All local IndexedDB receipts synced with cloud ledger.
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: DAILY RECONCILIATION */}
              {simTab === 'reconcile' && (
                <div className="space-y-3.5">
                  <div className="rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] px-4 py-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-[#09090B]">
                        Shift #04 · End-of-Day Audit
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        WHITELISTED BANK VAULT: MONIEPOINT • 8093829104
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#10B981]/[0.08] border border-[#10B981]/30 text-[#10B981]">
                      0.00 VARIANCE
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-2xl border border-[#E4E4E7] p-3 bg-white">
                      <div className="font-mono text-[10px] uppercase text-zinc-500">CASH DRAWER</div>
                      <div className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums mt-1">
                        {formatAmount(214500)}
                      </div>
                      <div className="font-mono text-[10px] text-[#10B981] mt-0.5">MATCHED</div>
                    </div>
                    <div className="rounded-2xl border border-[#E4E4E7] p-3 bg-white">
                      <div className="font-mono text-[10px] uppercase text-zinc-500">TRANSFERS</div>
                      <div className="font-mono text-sm font-extrabold text-[#2563EB] tabular-nums mt-1">
                        {formatAmount(486200)}
                      </div>
                      <div className="font-mono text-[10px] text-[#10B981] mt-0.5">14 ALERTS OK</div>
                    </div>
                    <div className="rounded-2xl border border-[#E4E4E7] p-3 bg-white">
                      <div className="font-mono text-[10px] uppercase text-zinc-500">POS CARD</div>
                      <div className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums mt-1">
                        {formatAmount(168000)}
                      </div>
                      <div className="font-mono text-[10px] text-[#10B981] mt-0.5">BYOT SETTLED</div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] px-4 py-3 flex items-center justify-between text-xs">
                    <span className="font-mono text-[11px] font-semibold text-zinc-600">
                      TOTAL SHIFT GROSS: <strong className="text-[#09090B]">{formatAmount(868700)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => navigateTo('/app/dashboard/ledger-stream', 'bookkeeping')}
                      className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Inspect Full Ledger →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* B. 4-COLUMN HAIRLINE-BORDERED BENTO STRIP */}
      <section id="bento-pillars" className="pb-16 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              code: '01 // OFFLINE POS',
              accent: 'bg-[#2563EB]/[0.08] text-[#2563EB] border-[#2563EB]/20',
              title: 'Zero-Downtime Register',
              copy: 'Keep scanning barcodes and printing thermal receipts even when internet drops. IndexedDB queues auto-sync on reconnect.',
              footer: 'INDEXEDDB · 58MM/80MM',
              status: '● ARMED',
            },
            {
              code: '02 // LIVE INVENTORY',
              accent: 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7]',
              title: 'Multi-Vertical Stock Control',
              copy: 'Expiry lockouts for pharmacies, IMEI capture for gadgets, size matrices for boutiques, and bulk CSV import in minutes.',
              footer: 'SKU · BATCH · IMEI',
              status: '● SYNCED',
            },
            {
              code: '03 // TRANSFER RECONCILIATION',
              accent: 'bg-[#10B981]/[0.08] text-[#10B981] border-[#10B981]/25',
              title: 'Eliminate Fake Alerts',
              copy: 'Bind every cashier shift to whitelisted bank vaults and physical BYOT POS terminals for 3-minute end-of-day sign-offs.',
              footer: 'CASH · BANK · BYOT POS',
              status: '● VERIFIED',
            },
            {
              code: '04 // MBITE STOREFRONT SYNC',
              accent: 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7]',
              title: 'Unified Online & Counter',
              copy: 'Publish live branch stock directly to your Mbite online storefront with protected Escrow Vault checkout links.',
              footer: 'POS ⇄ WEB CATALOG',
              status: '● LIVE',
            },
          ].map((pillar) => (
            <div
              key={pillar.code}
              className="rounded-3xl bg-white border border-[#E4E4E7] p-6 spatial-card flex flex-col justify-between gap-6"
            >
              <div className="space-y-3">
                <span
                  className={`inline-block font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md border ${pillar.accent}`}
                >
                  {pillar.code}
                </span>
                <h2 className="text-base font-bold tracking-tight text-[#09090B]">
                  {pillar.title}
                </h2>
                <p className="text-xs text-zinc-600 leading-relaxed">{pillar.copy}</p>
              </div>
              <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-between font-mono text-[10px] uppercase">
                <span className="text-zinc-500">{pillar.footer}</span>
                <span className="text-[#10B981] font-bold">{pillar.status}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* C. MULTI-VERTICAL RETAIL ARCHITECTURE (#features) */}
      <section id="features" className="py-16 px-4 sm:px-6 bg-white border-y border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                ENGINEERED FOR MODERN RETAIL
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#09090B]">
                Built for every counter—from one pharmacy to multi-branch chains.
              </h2>
            </div>

            {/* Vertical Selector Pills */}
            <div className="flex flex-wrap gap-1.5">
              {verticalTabs.map((tab) => {
                const active = previewVertical === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewVertical(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                        : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7] hover:text-[#09090B]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Vertical Telemetry Card */}
          <div className="rounded-3xl bg-[#F7F7F5] border border-[#E4E4E7] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <span className="inline-block font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB]">
                {activeVerticalConfig.shortTag}
              </span>
              <h3 className="text-xl font-bold tracking-tight text-[#09090B]">
                {activeVerticalConfig.label} Mode
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
                {activeVerticalConfig.description}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {activeVerticalConfig.defaultCategories.map((cat) => (
                  <span
                    key={cat}
                    className="font-mono text-[10px] font-semibold uppercase px-2.5 py-1 rounded-full bg-white border border-[#E4E4E7] text-zinc-700"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            </div>
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] p-5 spatial-card space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[10px] uppercase text-zinc-500">TAILORED ATTRIBUTE</span>
                <span className="font-mono text-[10px] font-bold text-[#10B981]">CSV READY</span>
              </div>
              <div className="text-sm font-bold text-[#09090B]">
                {activeVerticalConfig.skuAttributeLabel}
              </div>
              <button
                type="button"
                onClick={() => handleDeployClick(previewVertical)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer tactile-btn-shadow"
              >
                <span>Configure Store as {activeVerticalConfig.label}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 6 Feature Modules Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: <Layers className="w-4 h-4 text-[#09090B]" />,
                title: 'Multi-Vertical Catalog Control',
                copy: 'Expiry tracking, apparel size matrices, recipe BOM depletion, and IMEI serialization built right into your catalog.',
                cta: 'Open Inventory Hub',
                action: () => navigateTo('/app/dashboard/inventory', 'inventory'),
              },
              {
                icon: <Landmark className="w-4 h-4 text-[#2563EB]" />,
                title: 'Shift-Bound Bank Vaults',
                copy: 'Assign whitelisted bank accounts and physical POS terminals per shift with mandatory opening cash floats.',
                cta: 'Configure Shift Binding',
                action: () => navigateTo('/app/dashboard/shifts', 'shifts_hub'),
              },
              {
                icon: <Building2 className="w-4 h-4 text-[#09090B]" />,
                title: 'Multi-Branch Oversight',
                copy: 'Create, update, or consolidate branches with isolated inventory stock, manager contacts, and daily revenue targets.',
                cta: 'Manage Store Branches',
                action: () => navigateTo('/app/dashboard/branches', 'branches_hub'),
              },
              {
                icon: <FileSpreadsheet className="w-4 h-4 text-[#10B981]" />,
                title: 'Bulk CSV / Excel Setup',
                copy: 'Upload hundreds of SKUs, wholesale prices, barcodes, and categories in under 5 minutes.',
                cta: 'Launch CSV Uploader',
                action: () => navigateTo('/app/dashboard/inventory', 'inventory'),
              },
              {
                icon: <Gift className="w-4 h-4 text-[#2563EB]" />,
                title: 'CRM, Loyalty & Gift Cards',
                copy: 'Track customer purchase histories, points balances, and branded store gift cards directly at checkout.',
                cta: 'Open Customers & Loyalty',
                action: () => navigateTo('/app/dashboard/campaigns', 'campaigns_hub'),
              },
              {
                icon: <Radar className="w-4 h-4 text-[#E11D48]" />,
                title: 'AI Autopilot Watchtower',
                copy: 'Continuous background intelligence monitoring abnormal voids, stock shrinkage, and shift cash drawer variances.',
                cta: 'Inspect Watchtower',
                action: () => navigateTo('/app/dashboard/ai-sentinel', 'ai_sentinel'),
              },
            ].map((item) => (
              <div
                key={item.title}
                className="p-6 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="w-9 h-9 rounded-xl bg-white border border-[#E4E4E7] flex items-center justify-center">
                    {item.icon}
                  </div>
                  <h3 className="text-sm font-bold text-[#09090B] tracking-tight">{item.title}</h3>
                  <p className="text-xs text-zinc-600 leading-relaxed">{item.copy}</p>
                </div>
                <button
                  type="button"
                  onClick={item.action}
                  className="text-xs font-semibold text-[#09090B] hover:text-[#2563EB] inline-flex items-center gap-1 cursor-pointer transition"
                >
                  <span>{item.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* D. 4-STEP DAILY OPERATIONS WORKFLOW */}
      <section id="workflow" className="py-16 px-4 sm:px-6 border-b border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-white border border-[#E4E4E7] text-zinc-600">
              DAILY OPERATING SYSTEM
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#09090B]">
              How MbiteOS powers every shift.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: 'STEP 01',
                icon: <FileSpreadsheet className="w-4 h-4 text-[#10B981]" />,
                title: 'Select Vertical & Import CSV',
                copy: 'Pick your retail vertical and import existing SKUs, barcodes, and categories in minutes.',
              },
              {
                step: 'STEP 02',
                icon: <UserCheck className="w-4 h-4 text-[#2563EB]" />,
                title: 'Assign Branches & RBAC Staff',
                copy: 'Add cashiers, supervisors, and branch managers with PIN-protected void and discount guardrails.',
              },
              {
                step: 'STEP 03',
                icon: <Landmark className="w-4 h-4 text-[#09090B]" />,
                title: 'Bind Shift Vaults & Terminals',
                copy: 'Pair opening floats, whitelisted transfer accounts, and BYOT POS terminals before ringing sales.',
              },
              {
                step: 'STEP 04',
                icon: <Radar className="w-4 h-4 text-[#10B981]" />,
                title: 'Ring Sales & Auto-Reconcile',
                copy: 'Accept Cash, Transfer, Card, or Split Pay online or offline with instant Z-report reconciliation.',
              },
            ].map((s) => (
              <div
                key={s.step}
                className="p-5 rounded-2xl bg-white border border-[#E4E4E7] spatial-card space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#09090B] text-white">
                    {s.step}
                  </span>
                  {s.icon}
                </div>
                <h3 className="text-sm font-bold text-[#09090B] tracking-tight">{s.title}</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">{s.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* E. CUSTOMER PROOF */}
      <section id="testimonials" className="py-16 px-4 sm:px-6 bg-white border-b border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-block font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#10B981]/[0.08] border border-[#10B981]/25 text-[#10B981]">
              VERIFIED RETAILERS
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#09090B]">
              Built for owners who demand financial clarity.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-6 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] flex flex-col justify-between gap-5">
              <p className="text-sm sm:text-base text-[#09090B] font-medium leading-relaxed">
                “MbiteOS completely eliminated our inventory audit nightmare across three branches. Shift-bound bank transfer tracking stopped cashier mix-ups on day one.”
              </p>
              <div className="flex items-center justify-between pt-3 border-t border-[#E4E4E7]">
                <div>
                  <div className="text-sm font-bold text-[#09090B]">Dr. Chioma Adebayo</div>
                  <div className="text-xs text-zinc-500">Lead Pharmacist, MedPlus Nigeria</div>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-white border border-[#E4E4E7] text-[#2563EB]">
                  PHARMACY
                </span>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] flex flex-col justify-between gap-5">
              <p className="text-sm sm:text-base text-[#09090B] font-medium leading-relaxed">
                “Bulk uploading our clothing catalog via CSV took 3 minutes. Seeing branch sales and syncing stock to our online storefront is a game changer.”
              </p>
              <div className="flex items-center justify-between pt-3 border-t border-[#E4E4E7]">
                <div>
                  <div className="text-sm font-bold text-[#09090B]">Afolabi Nnamdi</div>
                  <div className="text-xs text-zinc-500">Managing Director, UrbanVibe Boutiques</div>
                </div>
                <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-white border border-[#E4E4E7] text-[#09090B]">
                  BOUTIQUE
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* F. TRANSPARENT NAIRA PRICING (#pricing) */}
      <section id="pricing" className="py-16 px-4 sm:px-6 border-b border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-block font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-white border border-[#E4E4E7] text-zinc-600">
              TRANSPARENT GLOBAL PRICING • BYOT COMPATIBLE
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#09090B]">
              Bring your own POS terminal. Scale without hardware lock-in.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {/* Lite */}
            <div className="p-6 rounded-3xl bg-white border border-[#E4E4E7] spatial-card flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B]">
                    {litePlan.planName.toUpperCase()}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {litePlan.maxBranchesAllowed} Branch · {litePlan.maxSkus} SKUs
                  </span>
                </div>
                <div>
                  <div className="font-mono text-3xl font-extrabold text-[#09090B] tabular-nums">
                    {formatAmount(litePlan.monthlyPriceNgn)}
                    <span className="text-xs font-normal text-zinc-500">/mo</span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-1.5">{litePlan.description}</p>
                </div>
                <ul className="space-y-2.5 text-xs text-zinc-700 pt-3 border-t border-[#E4E4E7]">
                  {litePlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/register')}
                className="w-full py-2.5 px-4 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] font-semibold text-xs transition cursor-pointer"
              >
                Start 14-Day Free Trial
              </button>
            </div>

            {/* Pro (Featured Obsidian Card) */}
            <div className="p-6 rounded-3xl bg-[#09090B] text-white border border-zinc-800 shadow-xl flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                    {proPlan.planName.toUpperCase()} · POPULAR
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    Up to {proPlan.maxBranchesAllowed} Branches
                  </span>
                </div>
                <div>
                  <div className="font-mono text-3xl font-extrabold text-white tabular-nums">
                    {formatAmount(proPlan.monthlyPriceNgn)}
                    <span className="text-xs font-normal text-zinc-400">/mo</span>
                  </div>
                  <p className="text-xs text-zinc-300 mt-1.5">{proPlan.description}</p>
                </div>
                <ul className="space-y-2.5 text-xs text-zinc-200 pt-3 border-t border-zinc-800">
                  {proPlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/register')}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-100 text-[#09090B] font-bold text-xs transition cursor-pointer"
              >
                Start 14-Day Free Trial (Pro)
              </button>
            </div>

            {/* Enterprise */}
            <div className="p-6 rounded-3xl bg-white border border-[#E4E4E7] spatial-card flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB]">
                    {enterprisePlan.planName.toUpperCase()}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {enterprisePlan.maxBranchesAllowed > 50
                      ? 'Unlimited Branches'
                      : `Up to ${enterprisePlan.maxBranchesAllowed} Branches`}
                  </span>
                </div>
                <div>
                  <div className="font-mono text-3xl font-extrabold text-[#09090B] tabular-nums">
                    {formatAmount(enterprisePlan.monthlyPriceNgn)}
                    <span className="text-xs font-normal text-zinc-500">/mo</span>
                  </div>
                  <p className="text-xs text-zinc-600 mt-1.5">{enterprisePlan.description}</p>
                </div>
                <ul className="space-y-2.5 text-xs text-zinc-700 pt-3 border-t border-[#E4E4E7]">
                  {enterprisePlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={handleOpenDemoModal}
                className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs transition cursor-pointer tactile-btn-shadow"
              >
                Book Enterprise Demo
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* G. FAQ SECTION (#faq) */}
      <section id="faq" aria-labelledby="faq-heading" className="py-16 px-4 sm:px-6 bg-white border-b border-[#E4E4E7]">
        <div className="max-w-4xl mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                <HelpCircle className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>FREQUENTLY ASKED QUESTIONS</span>
              </div>
              <h2
                id="faq-heading"
                className="text-2xl sm:text-3xl font-extrabold tracking-[-0.03em] text-[#09090B]"
              >
                Everything store owners ask before deploying MbiteOS.
              </h2>
            </div>

            <button
              type="button"
              onClick={() =>
                setOpenFaqIndices(
                  openFaqIndices.length === PAYSYNCOS_FAQ_ITEMS.length
                    ? [0]
                    : PAYSYNCOS_FAQ_ITEMS.map((_, i) => i)
                )
              }
              className="px-3.5 py-2 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-semibold transition cursor-pointer shrink-0"
            >
              {openFaqIndices.length === PAYSYNCOS_FAQ_ITEMS.length
                ? 'Collapse FAQs'
                : 'Expand All FAQs'}
            </button>
          </div>

          <dl className="space-y-2.5">
            {PAYSYNCOS_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndices.includes(idx);
              const questionText = item.question.replace(/PaySyncOS|PaySync OS|PaySync/gi, 'MbiteOS');
              const answerText = item.answer.replace(/PaySyncOS|PaySync OS|PaySync/gi, 'MbiteOS');
              return (
                <div
                  key={item.question}
                  className="rounded-2xl border border-[#E4E4E7] bg-[#F7F7F5] overflow-hidden"
                >
                  <dt>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleFaqIndex(idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-zinc-200/40 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-[#E4E4E7] text-zinc-500 shrink-0">
                          Q{idx + 1}
                        </span>
                        <span className="text-sm font-bold text-[#09090B]">{questionText}</span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-[#09090B]' : ''
                        }`}
                      />
                    </button>
                  </dt>
                  {isOpen && (
                    <dd className="px-5 pb-4 pt-3 border-t border-[#E4E4E7] bg-white text-xs sm:text-sm text-zinc-600 leading-relaxed">
                      {answerText}
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      {/* H. OBSIDIAN FOOTER */}
      <footer className="py-14 px-4 sm:px-6 bg-[#09090B] text-white">
        <div className="max-w-5xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[#10B981] font-mono text-[10px] font-bold uppercase">
            <span>OFFLINE POS · LIVE INVENTORY · MBITE STOREFRONT</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em]">
            Ready to upgrade your counter to MbiteOS?
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleDeployClick()}
              className="px-6 py-3 rounded-full bg-white hover:bg-zinc-100 text-[#09090B] font-bold text-xs sm:text-sm transition cursor-pointer inline-flex items-center gap-2"
            >
              <span>Start 14-Day Free Trial</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-6 py-3 rounded-full bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 font-semibold text-xs sm:text-sm transition cursor-pointer inline-flex items-center gap-2"
            >
              <ShoppingCart className="w-4 h-4 text-[#10B981]" />
              <span>Open POS Register</span>
            </button>
          </div>

          <div className="pt-8 mt-8 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
            <div>© {new Date().getFullYear()} MbiteOS Retail Technologies. All rights reserved.</div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="text-zinc-400 hover:text-white transition cursor-pointer"
              >
                Merchant Sign In
              </button>
              <span className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => navigateTo('/app/agent/dashboard', 'agent_portal')}
                className="text-zinc-400 hover:text-white transition cursor-pointer"
              >
                Sales Partner Portal
              </button>
              <span className="text-zinc-700">·</span>
              <button
                type="button"
                onClick={() => navigateTo('/admin/login')}
                className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition cursor-pointer font-mono text-[11px]"
              >
                <Lock className="w-3 h-3" />
                <span>Team Portal</span>
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* MERCHANT & PARTNER SIGN-IN MODAL */}
      {signInModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="MbiteOS Sign In"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-[#09090B] text-white flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
                  MBITEOS AUTHENTICATION
                </span>
                <h3 className="text-base font-bold mt-0.5 tracking-tight">
                  Sign In to Your Store Account
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close sign in dialog"
                onClick={() => setSignInModalOpen(false)}
                className="text-zinc-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => {
                    setSignInTab('merchant');
                    setSignInEmail('accounts@ekomegasupermarket.ng');
                    setSignInError(null);
                  }}
                  className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    signInTab === 'merchant'
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Merchant / Cashier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSignInTab('agent');
                    setSignInEmail('AGENT-LEKKI-04');
                    setSignInError(null);
                  }}
                  className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    signInTab === 'agent'
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Field Sales Agent</span>
                </button>
              </div>

              {signInError && (
                <div className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] font-semibold">
                  {signInError}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSignInError(null);
                  if (signInTab === 'agent') {
                    const matched = loginAsSalesAgent(signInEmail, signInPassword);
                    if (!matched) {
                      setSignInError(
                        'Agent not found. Try AGENT-LEKKI-04, AGENT-ABUJA-09, or AGENT-PHC-12.'
                      );
                      return;
                    }
                    setSignInModalOpen(false);
                  } else {
                    login({
                      emailOrPhone: signInEmail,
                      password: signInPassword,
                      destination: signInDestination,
                    });
                    setSignInModalOpen(false);
                  }
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    {signInTab === 'agent' ? 'Agent Email or Referral Code *' : 'Email Address *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none font-medium"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Password *</label>
                  <input
                    type="password"
                    required
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
                  />
                </div>

                {signInTab === 'merchant' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSignInDestination('dashboard')}
                      className={`py-2 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                        signInDestination === 'dashboard'
                          ? 'bg-[#2563EB]/[0.08] border-[#2563EB] text-[#2563EB]'
                          : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      Branch Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignInDestination('pos')}
                      className={`py-2 px-3 rounded-xl border font-semibold transition cursor-pointer ${
                        signInDestination === 'pos'
                          ? 'bg-[#10B981]/[0.08] border-[#10B981] text-[#10B981]'
                          : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      POS Register
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 tactile-btn-shadow"
                >
                  <span>
                    {signInTab === 'agent'
                      ? 'Sign In to Agent Portal'
                      : signInDestination === 'pos'
                      ? 'Sign In & Open POS Register'
                      : 'Sign In to Branch Dashboard'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-between text-[11px] text-zinc-500">
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    navigateTo('/login');
                  }}
                  className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
                >
                  Open Full Sign-In Page →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    navigateTo('/register');
                  }}
                  className="font-semibold text-zinc-600 hover:text-[#09090B] cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE TEAM DEMO BOOKING MODAL */}
      {demoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Book a Live MbiteOS Demo"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-[#09090B] text-white flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
                  MBITEOS RETAIL SUCCESS
                </span>
                <h3 className="text-base font-bold mt-0.5 tracking-tight">Book a Live Team Demo</h3>
              </div>
              <button
                type="button"
                aria-label="Close demo booking modal"
                onClick={() => setDemoModalOpen(false)}
                className="text-zinc-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {demoBookedSuccess ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-[#10B981]/[0.1] border border-[#10B981]/30 text-[#10B981] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-[#09090B]">
                  Demo Booked! Our team will reach out on WhatsApp within 2 hours.
                </h4>
                <p className="text-xs text-zinc-600">
                  Scheduled for <strong>{demoStoreName}</strong> ({demoBranchesCount} branch
                  {demoBranchesCount === '1' ? '' : 'es'}) — <strong>{demoDateTime}</strong>.
                </p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoModalOpen(false);
                      navigateTo('/register');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Start Free Trial →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitDemoBooking} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={demoFullName}
                    onChange={(e) => setDemoFullName(e.target.value)}
                    placeholder="e.g. Chief Emeka Okafor"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Business / Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={demoStoreName}
                    onChange={(e) => setDemoStoreName(e.target.value)}
                    placeholder="e.g. MedPlus & Care Pharmacy"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">
                      Phone (WhatsApp) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={demoPhone}
                      onChange={(e) => setDemoPhone(e.target.value)}
                      placeholder="0803 123 4567"
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Branches *</label>
                    <select
                      value={demoBranchesCount}
                      onChange={(e) => setDemoBranchesCount(e.target.value as '1' | '2–5' | '6+')}
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none font-semibold"
                    >
                      <option value="1">1 Branch</option>
                      <option value="2–5">2–5 Branches</option>
                      <option value="6+">6+ Branches</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Preferred Date &amp; Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={demoDateTime}
                    onChange={(e) => setDemoDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:ring-2 focus:ring-[#2563EB] focus:outline-none"
                  />
                </div>
                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
                  >
                    Confirm Demo Booking
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
