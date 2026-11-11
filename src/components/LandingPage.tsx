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
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { navigateTo, setBusinessVertical, businessVertical } = usePaySync();
  const [previewVertical, setPreviewVertical] = useState<BusinessVerticalType>(businessVertical || 'supermarket');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeVerticalConfig = BUSINESS_VERTICAL_CONFIGS[previewVertical];

  const handleDeployClick = (selectedVertical?: BusinessVerticalType) => {
    if (selectedVertical) {
      setBusinessVertical(selectedVertical);
    }
    navigateTo('/app/dashboard/branches', 'branches_hub');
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased selection:bg-emerald-600 selection:text-white">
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
            onClick={() => navigateTo('/app/pos', 'cashier')}
            className="text-slate-300 hover:text-white underline cursor-pointer"
          >
            Cashier POS (/app/pos)
          </button>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/branches', 'branches_hub')}
            className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer"
          >
            Branch & Store Hub →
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
              Pricing (₦15k–₦25k)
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
              onClick={() => navigateTo('/app/pos', 'cashier')}
              className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer hidden sm:inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-slate-600" />
              <span>Open Cashier POS</span>
            </button>
            <button
              type="button"
              onClick={() => handleDeployClick()}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>Deploy PaySyncOS Free</span>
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
                  <span>Deploy PaySyncOS Free</span>
                  <ArrowRight className="w-4 h-4 text-emerald-400" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('features')}
                  className="px-5 py-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-[#E2E8F0] text-sm font-bold transition cursor-pointer inline-flex items-center gap-2"
                >
                  <span>Explore Architecture</span>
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
            {/* Tier 1: Starter */}
            <div className="p-6 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-[#E2E8F0]">
                    STARTER TIER
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">Single Counter / Store</span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-[#0F172A] tabular-nums">
                    ₦15,000<span className="text-sm font-normal text-slate-500">/mo</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Ideal for single-location pharmacies, boutiques, or neighborhood supermarkets.
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700 font-medium pt-2 border-t border-[#E2E8F0]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span><strong>Unlimited Cashier Logins</strong> &amp; Shift Sessions</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span><strong>Bring Your Own POS Terminal (BYOT)</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Multi-Vertical Catalog &amp; Bulk CSV Import</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>POS Expired Item Lockout &amp; IMEI Capture</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleDeployClick(previewVertical)}
                className="w-full py-3 px-4 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 text-slate-900 border border-[#E2E8F0] font-bold text-xs transition cursor-pointer"
              >
                Start with Starter (₦15,000/mo)
              </button>
            </div>

            {/* Tier 2: Growth */}
            <div className="p-6 rounded-2xl bg-[#0F172A] text-white border border-slate-800 flex flex-col justify-between space-y-6 shadow-lg">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    GROWTH TIER • MOST POPULAR
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">1–2 Branches</span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-white tabular-nums">
                    ₦20,000<span className="text-sm font-normal text-slate-400">/mo per branch</span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Full loyalty &amp; gift card engine, shift bank vault binding, and branch manager controls.
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-200 font-medium pt-2 border-t border-slate-800">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span><strong>Unlimited Cashier Logins</strong> &amp; Supervisor PINs</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span><strong>Bring Your Own POS Terminal (BYOT)</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Points-Based Loyalty &amp; Branded Gift Cards</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>60-Day Expiry Clearance WhatsApp Campaigns</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleDeployClick(previewVertical)}
                className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
              >
                Deploy Growth (₦20,000/mo per branch)
              </button>
            </div>

            {/* Tier 3: Enterprise */}
            <div className="p-6 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-extrabold uppercase px-2.5 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200">
                    ENTERPRISE TIER
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">3+ Branches</span>
                </div>
                <div>
                  <div className="text-3xl font-mono font-extrabold text-[#0F172A] tabular-nums">
                    ₦25,000<span className="text-sm font-normal text-slate-500">/mo per branch</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    For 3+ branches requiring isolated branch inventory, AI Autopilot Sentinel &amp; inter-branch transfers.
                  </p>
                </div>
                <ul className="space-y-2.5 text-xs text-slate-700 font-medium pt-2 border-t border-[#E2E8F0]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span><strong>Unlimited Cashier Logins</strong> Across 3+ Branches</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span><strong>Bring Your Own POS Terminal (BYOT)</strong></span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Isolated Branch Inventory &amp; SKU Performance</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>24/7 AI Autopilot Sentinel &amp; Variance Audits</span>
                  </li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => handleDeployClick(previewVertical)}
                className="w-full py-3 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
              >
                Deploy Enterprise (₦25,000/mo per branch)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* F. FINAL CONVERSION SECTION */}
      <section className="py-16 bg-[#0F172A] text-white">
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
              <span>Launch Your Store OS</span>
              <ArrowRight className="w-4 h-4" />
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
        </div>
      </section>
    </div>
  );
};
