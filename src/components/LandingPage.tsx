import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessVerticalType } from '../types/paysync';
import { BUSINESS_VERTICAL_CONFIGS } from '../utils/multiVerticalLogic';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Gift,
  Layers,
  Landmark,
  MapPin,
  Package,
  Pill,
  Phone,
  Radar,
  ShieldCheck,
  Shirt,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  UserCheck,
  UtensilsCrossed,
  Zap,
  Menu,
  X,
  ChevronDown,
  HelpCircle,
  Lock,
  LogIn,
  Briefcase,
} from 'lucide-react';
import { SEOHead } from './SEOHead';
import { PAYSYNCOS_FAQ_ITEMS } from '../utils/seoAndFaqSchema';
import { formatNaira } from '../utils/reconciliation';

export const LandingPage: React.FC = () => {
  const {
    navigateTo,
    setBusinessVertical,
    businessVertical,
    bookLiveDemo,
    login,
    loginAsSalesAgent,
    loginWithDemoAccount,
    publishedPlans,
  } = usePaySync();
  const [previewVertical, setPreviewVertical] = useState<BusinessVerticalType>(businessVertical || 'supermarket');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [openFaqIndices, setOpenFaqIndices] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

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
    { id: 'phones_and_gadgets', label: 'Phones & Gadgets', icon: <Smartphone className="w-3.5 h-3.5" /> },
    { id: 'homeware', label: 'Homeware', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'qsr_eatery', label: 'QSRs & Eateries', icon: <UtensilsCrossed className="w-3.5 h-3.5" /> },
  ];

  // Dynamic Tier Plans synchronized from Supabase / Super Admin Pricing Manager
  const litePlan = publishedPlans?.find((p) => p.id === 'lite') || {
    id: 'lite',
    tierKey: 'Starter' as const,
    planName: 'Lite Plan (Starter)',
    badgeText: 'LITE PLAN (STARTER)',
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased selection:bg-emerald-600 selection:text-white">
      <SEOHead />
      {/* Top Global Telemetry Bar */}
      <div className="h-9 bg-[#0A0F1D] text-slate-300 border-b border-slate-800 px-4 flex items-center justify-between text-[11px] font-mono overflow-x-auto whitespace-nowrap">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            PAYSYNCOS MULTI-VERTICAL CORE: ONLINE
          </span>
          <span className="text-slate-600">•</span>
          <span>SHIFT BANK VAULTS: WHITELISTED</span>
          <span className="text-slate-600 hidden sm:inline">•</span>
          <span className="hidden sm:inline">CSV BULK SKU PARSER: &lt;5 MINS</span>
          <span className="text-slate-600 hidden md:inline">•</span>
          <span className="hidden md:inline text-emerald-300">
            VERTICALS: SUPERMARKET | PHARMACY | BOUTIQUE | GADGETS | HOMEWARE
          </span>
        </div>
        <div className="flex items-center gap-3 pl-4">
          <button
            type="button"
            onClick={() => navigateTo('/mbite')}
            className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
          >
            Mbite Standalone Store →
          </button>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            onClick={() => navigateTo('/app/pos', 'cashier')}
            className="text-slate-300 hover:text-white underline cursor-pointer"
          >
            Launch Cashier POS
          </button>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/branches', 'branches_hub')}
            className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
          >
            Branch &amp; Store Hub →
          </button>
        </div>
      </div>

      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white flex items-center justify-center font-mono font-bold text-lg border border-slate-800">
              ₦
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-[#0F172A]">PaySyncOS</span>
                <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  MULTI-VERTICAL OS
                </span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Retail, Pharmacy, Boutique & Hospitality Infrastructure
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => scrollToSection('features')}
              className="hover:text-slate-900 transition cursor-pointer"
            >
              Architecture & Verticals
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('workflow')}
              className="hover:text-slate-900 transition cursor-pointer"
            >
              4-Step Workflow
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('testimonials')}
              className="hover:text-slate-900 transition cursor-pointer"
            >
              Customer Proof
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('pricing')}
              className="hover:text-slate-900 transition cursor-pointer"
            >
              Pricing (₦6.5k–₦45k)
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq')}
              className="hover:text-slate-900 transition cursor-pointer"
            >
              FAQs
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/branches', 'branches_hub')}
              className="hover:text-emerald-700 text-emerald-600 transition cursor-pointer"
            >
              Branch Manager Hub
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSignInError(null);
                setSignInModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={handleOpenDemoModal}
              className="px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-bold transition cursor-pointer hidden sm:inline-flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-blue-700" />
              <span>Book a Team Demo</span>
            </button>
            <button
              type="button"
              onClick={() => handleDeployClick()}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>Start 14-Day Free Trial</span>
              <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(!mobileNavOpen)}
              aria-label="Toggle mobile navigation"
              className="md:hidden p-2 rounded-lg border border-[#E2E8F0] bg-white text-slate-800 cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Sheet */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  scrollToSection('features');
                }}
                className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-left text-slate-800"
              >
                Architecture & Verticals
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  scrollToSection('workflow');
                }}
                className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-left text-slate-800"
              >
                4-Step Workflow
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  navigateTo('/app/dashboard/inventory', 'inventory');
                }}
                className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-left text-emerald-900"
              >
                Bulk CSV Inventory
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  navigateTo('/app/pos', 'cashier');
                }}
                className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-left text-blue-900"
              >
                Open Cashier POS
              </button>
            </div>
          </div>
        )}
      </header>

      {/* A. HERO SECTION */}
      <section className="relative border-b border-[#E2E8F0] py-12 lg:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left 7 Columns */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white border border-[#E2E8F0] shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-800">
                  Multi-Vertical Retail & Hospitality OS
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-[1.12]">
                Run Your Store, Boutique, or Pharmacy With Absolute Precision.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                PaySyncOS replaces messy spreadsheets and manual bookkeeping with shift-bound bank tracking, instant inventory recipe depletion, automated loyalty campaigns, and multi-branch management—all paired with your existing POS terminals.
              </p>

              {/* Primary & Secondary CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleDeployClick(previewVertical)}
                  className="px-6 py-3.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer inline-flex items-center gap-2 shadow-sm"
                >
                  <span>Start 14-Day Free Trial</span>
                  <ArrowRight className="w-4 h-4 text-emerald-400" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenDemoModal}
                  className="px-5 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold transition cursor-pointer inline-flex items-center gap-2 shadow-xs"
                >
                  <Phone className="w-4 h-4" />
                  <span>Book a Team Demo</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                  className="px-4 py-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                  <span>Try Bulk CSV Inventory Upload</span>
                </button>
              </div>

              {/* Metrics Bar */}
              <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
                  <div className="text-base font-mono font-extrabold text-[#0F172A] tabular-nums">100%</div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    Shift Fraud Eliminated
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
                  <div className="text-base font-mono font-extrabold text-emerald-700 tabular-nums">
                    3-Min
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    Reconciliation Speed
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
                  <div className="text-base font-mono font-extrabold text-blue-700 tabular-nums">
                    Zero Setup
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    Transfer Confusion
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-[#E2E8F0]">
                  <div className="text-base font-mono font-extrabold text-[#0F172A] tabular-nums">
                    &lt; 5 Mins
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                    CSV Inventory Import
                  </div>
                </div>
              </div>
            </div>

            {/* Right 5 Columns: Interactive Multi-Vertical OS Inspector */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="bg-[#0F172A] text-white p-4 border-b border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                    Interactive Store Vertical Preview
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                    Click to Switch Mode
                  </span>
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
                        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? 'bg-emerald-500 text-slate-950 shadow-2xs'
                            : 'bg-slate-800/90 text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                  <div>
                    <span
                      className={`inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded border ${activeVerticalConfig.badgeColor}`}
                    >
                      {activeVerticalConfig.shortTag}
                    </span>
                    <h3 className="text-base font-extrabold text-slate-900 mt-1">
                      {activeVerticalConfig.label}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">{activeVerticalConfig.description}</p>
                  </div>
                </div>

                {/* Live Shift & Branch Manager Telemetry */}
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                      Whitelisted Shift Vault
                    </div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      Moniepoint • 8093829104
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                      Bound: Moniepoint Terminal #1
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[10px] font-mono uppercase text-slate-500 font-bold">
                      Branch & Manager in Charge
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">Ikeja Flagship Branch</div>
                    <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                      Mgr: Babatunde (+234 803 482 9104)
                    </div>
                  </div>
                </div>

                {/* Tailored Catalog Rules Preview */}
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-700">
                      Tailored Attribute: <span className="text-emerald-700">{activeVerticalConfig.skuAttributeLabel}</span>
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">CSV Pre-Fill Ready</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeVerticalConfig.defaultCategories.map((cat) => (
                      <span
                        key={cat}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-700 font-semibold"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeployClick(previewVertical)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Configure Store as {activeVerticalConfig.label}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* B. FEATURES & MULTI-VERTICAL SECTION (#features) */}
      <section id="features" className="py-16 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-3xl space-y-3">
            <span className="inline-block text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-[#E2E8F0]">
              Engineered for African Retail
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight">
              Everything You Need to Scale From One Counter to Multi-Branch Operations.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Built specifically for supermarkets, pharmacies, boutiques, gadget stores, and QSRs operating across Nigeria and West Africa.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {/* Card 1 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-emerald-700">
                  <Layers className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Multi-Vertical Catalog Control
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Select business type (Supermarket, Pharmacy, Boutique, Phones & Gadgets, Homeware) with tailored catalog rules, dosage/expiry tracking, apparel size matrices, and IMEI serialization.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Multi-Vertical Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 2 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-blue-700">
                  <Landmark className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Shift-Bound Bank Vaults
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Eliminate reconciliation mix-ups by assigning whitelisted bank accounts and physical POS terminals per shift with mandatory opening cash drawer floats.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/shifts', 'shifts_hub')}
                className="text-xs font-bold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Configure Shift & Terminal Binding</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 3 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-indigo-700">
                  <Building2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Branch Manager Control
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Create, update, or deactivate store branches, manage physical addresses, and assign responsible managers in charge with direct phone contacts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/settings/branches', 'branches_hub')}
                className="text-xs font-bold text-indigo-700 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Manage Store Branches & Managers</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 4 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-emerald-700">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Bulk CSV/Excel Inventory Setup
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Effortlessly prefill SKUs, product categories, and brand types using standard spreadsheet templates in under 5 minutes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Launch CSV Bulk Uploader</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 5 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-amber-700">
                  <Gift className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Points-Based Rewards & Gift Cards
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Drive repeat visits with discount tiers, branded gift card budgets, and automated SMS, Email, and WhatsApp balance notifications.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/campaigns', 'campaigns_hub')}
                className="text-xs font-bold text-amber-700 hover:text-amber-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Manage Loyalty & Gift Cards</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Card 6 */}
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-rose-700">
                  <Radar className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  AI Autopilot Sentinel
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Background intelligence monitoring inventory turnover, unusual depletion rates, shift drawer variances, and campaign budget pacing with instant alerts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard/ai-sentinel', 'ai_sentinel')}
                className="text-xs font-bold text-rose-700 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open AI Autopilot Watchtower</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* C. WORKFLOW SECTION ("How PaySyncOS Powers Your Store") */}
      <section id="workflow" className="py-16 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-3xl space-y-2">
            <span className="inline-block text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-white text-slate-800 border border-[#E2E8F0]">
              Seamless Daily Operations
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight">
              How PaySyncOS Powers Your Store
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-5 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded bg-slate-900 text-white">
                  STEP 01
                </span>
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Choose Business Type & Upload CSV
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Configure your store vertical (Supermarket, Pharmacy, Boutique, Gadgets, or Homeware) and bulk-upload inventory items, categories, and brands.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded bg-slate-900 text-white">
                  STEP 02
                </span>
                <UserCheck className="w-4 h-4 text-blue-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Set Up Branch & Managers
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Add store locations, physical addresses, and assign the Branch Manager in charge with verified phone contacts and daily targets.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded bg-slate-900 text-white">
                  STEP 03
                </span>
                <Landmark className="w-4 h-4 text-indigo-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Open Shift & Whitelist Vaults
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Managers assign cashier starting floats, bind physical POS terminals, and link whitelisted shift bank accounts from The Vault.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-extrabold px-2.5 py-1 rounded bg-slate-900 text-white">
                  STEP 04
                </span>
                <Radar className="w-4 h-4 text-emerald-600" />
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Ring POS & AI Insights
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Cashiers process multi-vertical orders, trigger loyalty points & ESC/POS receipts, while AI Autopilot monitors store health 24/7.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* D. SOCIAL PROOF / TESTIMONIALS SECTION */}
      <section id="testimonials" className="py-16 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-3xl space-y-2">
            <span className="inline-block text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
              Trusted by Modern Retailers
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight">
              Built for Store Owners Who Demand Financial Clarity.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-5">
              <p className="text-sm sm:text-base text-slate-800 font-medium leading-relaxed">
                “PaySyncOS completely eliminated our inventory audit nightmare across three branches. The shift-bound bank tracking stopped cash mix-ups instantly.”
              </p>
              <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0]">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">Dr. Chioma Adebayo</div>
                  <div className="text-xs text-slate-500">Lead Pharmacist, MedPlus Nigeria</div>
                </div>
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200">
                  PHARMACY VERTICAL
                </span>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between space-y-5">
              <p className="text-sm sm:text-base text-slate-800 font-medium leading-relaxed">
                “Bulk uploading our clothing catalog via CSV took 3 minutes. Managing branch performance separately is a game changer for our expansion.”
              </p>
              <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0]">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">Afolabi Nnamdi</div>
                  <div className="text-xs text-slate-500">Managing Director, UrbanVibe Boutiques</div>
                </div>
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-1 rounded bg-purple-50 text-purple-800 border border-purple-200">
                  BOUTIQUE VERTICAL
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* E. TRANSPARENT NAIRA PRICING SECTION (#pricing) */}
      <section id="pricing" className="py-16 border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-3xl space-y-3">
            <span className="inline-block text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-white text-slate-800 border border-[#E2E8F0]">
              Transparent Naira SaaS Pricing • BYOT Compatible
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight">
              Unlimited Cashier Logins. Bring Your Own POS Terminal (BYOT).
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every plan includes unlimited cashier and supervisor accounts, existing Moniepoint/OPay/Paystack physical POS terminal pairing, and offline-first sync.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {/* Tier 1: Lite Plan */}
            <div className="p-6 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-[#E2E8F0]">
                    {litePlan.planName.toUpperCase()}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {litePlan.maxBranchesAllowed} Branch • {litePlan.maxSkus} SKUs
                  </span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-[#0F172A] tabular-nums">
                    {formatNaira(litePlan.monthlyPriceNgn)}
                    <span className="text-sm font-normal text-slate-500">/mo</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {litePlan.description}
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700 font-medium pt-2 border-t border-[#E2E8F0]">
                  {litePlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/register')}
                className="w-full py-3 px-4 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-slate-900 border border-[#E2E8F0] font-bold text-xs transition cursor-pointer"
              >
                Start 14-Day Free Trial (Lite {formatNaira(litePlan.monthlyPriceNgn)}/mo)
              </button>
            </div>

            {/* Tier 2: Pro Plan */}
            <div className="p-6 rounded-2xl bg-[#0F172A] text-white border border-slate-800 flex flex-col justify-between space-y-6 shadow-lg">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {proPlan.planName.toUpperCase()} • MOST POPULAR
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    Up to {proPlan.maxBranchesAllowed} Branches
                  </span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-white tabular-nums">
                    {formatNaira(proPlan.monthlyPriceNgn)}
                    <span className="text-sm font-normal text-slate-400">/mo</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    {proPlan.description}
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-200 font-medium pt-2 border-t border-slate-800">
                  {proPlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/register')}
                className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
              >
                Start 14-Day Free Trial (Pro {formatNaira(proPlan.monthlyPriceNgn)}/mo)
              </button>
            </div>

            {/* Tier 3: Enterprise */}
            <div className="p-6 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200">
                    {enterprisePlan.planName.toUpperCase()}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {enterprisePlan.maxBranchesAllowed > 50 ? 'Unlimited Branches' : `Up to ${enterprisePlan.maxBranchesAllowed} Branches`}
                  </span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-[#0F172A] tabular-nums">
                    {formatNaira(enterprisePlan.monthlyPriceNgn)}
                    <span className="text-sm font-normal text-slate-500">/mo</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {enterprisePlan.description}
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700 font-medium pt-2 border-t border-[#E2E8F0]">
                  {enterprisePlan.featuresList.map((feature, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleOpenDemoModal()}
                className="w-full py-3 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
              >
                Book Enterprise Demo ({formatNaira(enterprisePlan.monthlyPriceNgn)}/mo)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* F. FREQUENTLY ASKED QUESTIONS (AEO & SEO KNOWLEDGE BASE) */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="py-16 border-b border-[#E2E8F0] bg-white"
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-[#E2E8F0]">
                <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                <span>Frequently Asked Questions • Retail &amp; Hospitality OS</span>
              </div>
              <h2
                id="faq-heading"
                className="text-2xl sm:text-4xl font-extrabold text-[#0F172A] tracking-tight"
              >
                Everything Store Owners Ask Before Deploying PaySyncOS
              </h2>
              <p className="text-sm text-slate-600">
                Direct answers on BYOT POS hardware compatibility, offline PWA resilience, shift bank reconciliation, and multi-branch inventory protection.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setOpenFaqIndices(
                    openFaqIndices.length === PAYSYNCOS_FAQ_ITEMS.length
                      ? [0]
                      : PAYSYNCOS_FAQ_ITEMS.map((_, i) => i)
                  )
                }
                className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer"
              >
                {openFaqIndices.length === PAYSYNCOS_FAQ_ITEMS.length
                  ? 'Collapse FAQs'
                  : 'Expand All 7 FAQs'}
              </button>
            </div>
          </div>

          <dl className="space-y-3">
            {PAYSYNCOS_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndices.includes(idx);
              return (
                <div
                  key={item.question}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden transition"
                >
                  <dt>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleFaqIndex(idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-100/70 transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-slate-600 shrink-0">
                          Q{idx + 1}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#0F172A]">
                          {item.question}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="hidden sm:inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-emerald-700">
                          {item.category}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 transition-transform ${
                            isOpen ? 'rotate-180 text-slate-900' : ''
                          }`}
                        />
                      </div>
                    </button>
                  </dt>
                  {isOpen && (
                    <dd className="px-5 pb-4 pt-1 border-t border-[#E2E8F0] bg-white text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {item.answer}
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      {/* G. FINAL CONVERSION & FOOTER DEMO CTA SECTION */}
      <footer className="py-16 bg-[#0F172A] text-white border-t border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-slate-800 border border-slate-700 text-emerald-400 text-xs font-mono font-bold uppercase">
            <span>Multi-Branch • Multi-Vertical • Physical POS Ready</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            Ready to Transform Your Retail or Hospitality Business?
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto">
            Join forward-thinking business owners across Africa scaling their operations with absolute financial visibility.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => handleDeployClick()}
              className="px-7 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-lg"
            >
              <span>Start 14-Day Free Trial</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleOpenDemoModal}
              className="px-6 py-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition cursor-pointer inline-flex items-center gap-2 shadow-md"
            >
              <Phone className="w-4 h-4" />
              <span>Book a Team Demo</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-6 py-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-sm transition cursor-pointer inline-flex items-center gap-2"
            >
              <ShoppingCart className="w-4 h-4 text-emerald-400" />
              <span>Test Cashier POS Workspace</span>
            </button>
          </div>

          {/* Discreet Sub-Footer with Merchant Sign-In, Sales Agent Portal, and Team Portal (/admin/login) */}
          <div className="pt-8 mt-8 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div>
              © {new Date().getFullYear()} PaySyncOS Retail &amp; Hospitality Technologies. All rights reserved.
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigateTo('/login')}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                Merchant Sign In
              </button>
              <span className="text-slate-700">•</span>
              <button
                type="button"
                onClick={() => navigateTo('/app/agent/dashboard', 'agent_portal')}
                className="text-slate-400 hover:text-white transition cursor-pointer"
              >
                Sales Partner Portal
              </button>
              <span className="text-slate-700">•</span>
              <button
                type="button"
                onClick={() => navigateTo('/admin/login')}
                className="inline-flex items-center gap-1.5 text-slate-400 hover:text-amber-300 transition cursor-pointer font-mono text-[11px]"
                title="PaySyncOS Internal Team & Super Admin Portal"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-emerald-400">
                  PaySyncOS Authentication
                </span>
                <h3 className="text-base font-bold mt-0.5">Sign In to Your Store or Partner Account</h3>
              </div>
              <button
                type="button"
                onClick={() => setSignInModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {/* Merchant vs Field Sales Agent Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setSignInTab('merchant');
                    setSignInEmail('accounts@ekomegasupermarket.ng');
                    setSignInError(null);
                  }}
                  className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    signInTab === 'merchant'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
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
                  className={`py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    signInTab === 'agent'
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Field Sales Agent</span>
                </button>
              </div>

              {signInError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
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
                  <label className="block font-bold text-slate-700 mb-1">
                    {signInTab === 'agent' ? 'Agent Email or Referral Code *' : 'Email Address *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder={
                      signInTab === 'agent'
                        ? 'e.g. AGENT-LEKKI-04'
                        : 'e.g. accounts@ekomegasupermarket.ng'
                    }
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Password *</label>
                  <input
                    type="password"
                    required
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {signInTab === 'merchant' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Open After Sign-In
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSignInDestination('dashboard')}
                        className={`py-2 px-3 rounded-lg border font-bold transition cursor-pointer ${
                          signInDestination === 'dashboard'
                            ? 'bg-blue-50 border-blue-500 text-blue-900'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                        }`}
                      >
                        Branch Dashboard
                      </button>
                      <button
                        type="button"
                        onClick={() => setSignInDestination('pos')}
                        className={`py-2 px-3 rounded-lg border font-bold transition cursor-pointer ${
                          signInDestination === 'pos'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                        }`}
                      >
                        POS Counter
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>
                    {signInTab === 'agent'
                      ? 'Sign In to Personal Agent Portal'
                      : signInDestination === 'pos'
                      ? 'Sign In & Open POS Counter'
                      : 'Sign In to Branch Dashboard'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-slate-500">
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    navigateTo('/login');
                  }}
                  className="font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  Open Full Sign-In Page →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSignInModalOpen(false);
                    navigateTo('/register');
                  }}
                  className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Create Merchant Account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIVE TEAM DEMO BOOKING MODAL */}
      {demoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl max-w-md w-full overflow-hidden">
            <div className="p-5 bg-[#0F172A] text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-emerald-400">
                  Retail Success Engineering
                </span>
                <h3 className="text-base font-bold mt-0.5">Book a Live Team Demo</h3>
              </div>
              <button
                type="button"
                onClick={() => setDemoModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {demoBookedSuccess ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-slate-900">
                  Demo Booked! Our retail success team will call you on WhatsApp within 2 hours
                </h4>
                <p className="text-xs text-slate-600">
                  We have notified our field onboarding specialists for <strong>{demoStoreName}</strong> ({demoBranchesCount} branch{demoBranchesCount === '1' ? '' : 'es'}) scheduled for <strong>{demoDateTime}</strong>.
                </p>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Close Window
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoModalOpen(false);
                      navigateTo('/register');
                    }}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Start 14-Day Free Trial Now →
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitDemoBooking} className="p-6 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Your Full Name *</label>
                  <input
                    type="text"
                    required
                    value={demoFullName}
                    onChange={(e) => setDemoFullName(e.target.value)}
                    placeholder="e.g. Chief Emeka Okafor"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Business / Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={demoStoreName}
                    onChange={(e) => setDemoStoreName(e.target.value)}
                    placeholder="e.g. MedPlus & Care Pharmacy"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Phone Number (WhatsApp) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={demoPhone}
                      onChange={(e) => setDemoPhone(e.target.value)}
                      placeholder="0803 123 4567"
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Number of Branches *
                    </label>
                    <select
                      value={demoBranchesCount}
                      onChange={(e) => setDemoBranchesCount(e.target.value as '1' | '2–5' | '6+')}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-semibold"
                    >
                      <option value="1">1 Branch</option>
                      <option value="2–5">2–5 Branches</option>
                      <option value="6+">6+ Branches</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Preferred Demo Date &amp; Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={demoDateTime}
                    onChange={(e) => setDemoDateTime(e.target.value)}
                    placeholder="e.g. Tomorrow at 11:00 AM WAT"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDemoModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                  >
                    Confirm Live Demo Booking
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
