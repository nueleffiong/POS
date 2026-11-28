import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessVerticalType, SubscriptionTier } from '../types/paysync';
import { BUSINESS_VERTICAL_CONFIGS } from '../utils/multiVerticalLogic';
import {
  ShoppingCart,
  Pill,
  Shirt,
  Smartphone,
  Package,
  UtensilsCrossed,
  Building2,
  MapPin,
  UserCheck,
  Phone,
  Mail,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  ShieldCheck,
  Clock,
  Printer,
  Radar,
  Landmark,
} from 'lucide-react';

type WizardStep = 1 | 2 | 3 | 4;
type PackageOption = 'trial_14d' | 'Starter' | 'Growth' | 'Enterprise';

export const OnboardingWizardScreen: React.FC = () => {
  const {
    currentTenant,
    businessVertical,
    setBusinessVertical,
    branches,
    updateBranch,
    addBranch,
    setActiveBranchId,
    updateSubscriptionState,
    navigateTo,
    capturedReferralCode,
    formatAmount,
  } = usePaySync();

  const [step, setStep] = useState<WizardStep>(1);
  const [selectedVertical, setSelectedVertical] = useState<BusinessVerticalType>(
    businessVertical || 'supermarket'
  );

  // Step 2: Branch & Manager Setup
  const primaryBranch = branches[0];
  const [branchName, setBranchName] = useState(
    primaryBranch?.name || `${currentTenant.businessName || 'Main'} Flagship Branch`
  );
  const [branchAddress, setBranchAddress] = useState(
    primaryBranch?.address || '14 Admiralty Way, Lekki Phase 1, Lagos'
  );
  const [managerName, setManagerName] = useState(
    primaryBranch?.managerName || currentTenant.ownerName || 'Babatunde Adeleke'
  );
  const [managerPhone, setManagerPhone] = useState(
    primaryBranch?.managerPhone || currentTenant.ownerPhone || '0803 481 9201'
  );
  const [managerEmail, setManagerEmail] = useState(
    primaryBranch?.managerEmail || 'manager@store.ng'
  );

  // Step 3: Subscription Package Selection
  const [selectedPackage, setSelectedPackage] = useState<PackageOption>('trial_14d');

  // Step 4: Interactive 3-Step Guided Tour
  const [tourSlide, setTourSlide] = useState<1 | 2 | 3>(1);

  const verticalOptions: Array<{
    id: BusinessVerticalType;
    title: string;
    subtitle: string;
    guardrailBadge: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'supermarket',
      title: 'Supermarket & Grocery',
      subtitle: 'High-speed barcode laser scanning, carton/unit pricing & multi-counter shifts',
      guardrailBadge: 'Carton / Single Split + Fast Till',
      icon: <ShoppingCart className="w-5 h-5 text-blue-600" />,
    },
    {
      id: 'pharmacy',
      title: 'Pharmacy & Health Store',
      subtitle: 'Strict NAFDAC batch tracking, FEFO expiry lockouts & dosage instructions',
      guardrailBadge: 'FEFO Expiry Lockout Active',
      icon: <Pill className="w-5 h-5 text-emerald-600" />,
    },
    {
      id: 'boutique',
      title: 'Boutique & Apparel',
      subtitle: 'Size/color variant matrices, custom adhesive price tag stickers & VIP loyalty',
      guardrailBadge: 'Size / Color Matrix + Sticker Studio',
      icon: <Shirt className="w-5 h-5 text-indigo-600" />,
    },
    {
      id: 'phones_and_gadgets',
      title: 'Phones & Gadgets',
      subtitle: 'Mandatory 15-digit IMEI / Serial number capture bound to every customer receipt',
      guardrailBadge: '15-Digit IMEI Anti-Swap Guardrail',
      icon: <Smartphone className="w-5 h-5 text-amber-600" />,
    },
    {
      id: 'homeware',
      title: 'Homeware & Electronics',
      subtitle: 'Appliance serial tracking, warehouse GRN restocks & multi-branch stock transfers',
      guardrailBadge: 'Serial Warranty + GRN Receiving',
      icon: <Package className="w-5 h-5 text-slate-700" />,
    },
    {
      id: 'qsr_eatery',
      title: 'QSR / Eatery & Lounge',
      subtitle: 'Recipe Bill-of-Materials (BOM) ingredient depletion & kitchen order tickets',
      guardrailBadge: 'Recipe BOM Auto-Depletion',
      icon: <UtensilsCrossed className="w-5 h-5 text-rose-600" />,
    },
  ];

  const handleSaveStep1 = () => {
    setBusinessVertical(selectedVertical);
    setStep(2);
  };

  const handleSaveStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchAddress.trim() || !managerName.trim()) return;

    if (primaryBranch) {
      updateBranch(primaryBranch.id, {
        name: branchName.trim(),
        address: branchAddress.trim(),
        managerName: managerName.trim(),
        managerPhone: managerPhone.trim(),
        managerEmail: managerEmail.trim(),
        isActive: true,
      });
      setActiveBranchId(primaryBranch.id);
    } else {
      addBranch({
        name: branchName.trim(),
        type: selectedVertical,
        address: branchAddress.trim(),
        managerName: managerName.trim(),
        managerPhone: managerPhone.trim(),
        managerEmail: managerEmail.trim(),
        terminalsCount: 2,
        dailyTarget: 500000,
      });
    }
    setStep(3);
  };

  const handleSaveStep3 = () => {
    const fourteenDaysFromNow = Date.now() + 14 * 24 * 60 * 60 * 1000;
    const thirtyDaysFromNow = Date.now() + 30 * 24 * 60 * 60 * 1000;

    if (selectedPackage === 'trial_14d') {
      updateSubscriptionState({
        tier: 'Growth',
        status: 'trial',
        expiresAt: fourteenDaysFromNow,
        monthlyPrice: 15000,
        terminalsIncluded: 6,
        branchesIncluded: 5,
      });
    } else if (selectedPackage === 'Starter') {
      updateSubscriptionState({
        tier: 'Starter',
        status: 'active',
        expiresAt: thirtyDaysFromNow,
        monthlyPrice: 6500,
        terminalsIncluded: 2,
        branchesIncluded: 1,
      });
    } else if (selectedPackage === 'Growth') {
      updateSubscriptionState({
        tier: 'Growth',
        status: 'active',
        expiresAt: thirtyDaysFromNow,
        monthlyPrice: 15000,
        terminalsIncluded: 6,
        branchesIncluded: 5,
      });
    } else {
      updateSubscriptionState({
        tier: 'Enterprise',
        status: 'active',
        expiresAt: thirtyDaysFromNow,
        monthlyPrice: 45000,
        terminalsIncluded: 25,
        branchesIncluded: 20,
      });
    }
    setStep(4);
  };

  const handleFinishOnboarding = (destination: 'pos' | 'shifts' | 'inventory') => {
    if (destination === 'pos') {
      navigateTo('/app/pos', 'cashier');
    } else if (destination === 'shifts') {
      navigateTo('/app/dashboard/shifts', 'shifts_hub');
    } else {
      navigateTo('/app/dashboard/inventory', 'inventory');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 py-8 px-4 sm:px-6 lg:px-8 flex flex-col justify-between">
      <div className="max-w-4xl w-full mx-auto space-y-6">
        {/* Top Brand & Step Progress Header */}
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#09090B] text-white flex items-center justify-center font-mono font-bold text-lg">
              M
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base text-slate-900">
                  MbiteOS Store Setup Wizard
                </span>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  14-Day Free Trial Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Configure your retail vertical, primary branch manager, and subscription tier.
              </p>
            </div>
          </div>

          {capturedReferralCode && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-[#E2E8F0] text-xs">
              <span className="text-slate-500">Partner Code: </span>
              <strong className="font-mono text-slate-900">{capturedReferralCode}</strong>
            </div>
          )}
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { num: 1, label: '1. Business Vertical' },
            { num: 2, label: '2. Branch & Manager' },
            { num: 3, label: '3. Subscription Plan' },
            { num: 4, label: '4. Interactive Tour' },
          ].map((item) => {
            const isActive = step === item.num;
            const isCompleted = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num as WizardStep)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900'
                    : isCompleted
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                    : 'bg-white text-slate-500 border-[#E2E8F0]'
                }`}
              >
                <div className="text-xs font-bold truncate">{item.label}</div>
              </button>
            );
          })}
        </div>

        {/* STEP 1: BUSINESS TYPE SELECTION */}
        {step === 1 && (
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-6">
            <div>
              <span className="text-[11px] font-mono font-bold uppercase text-blue-600">
                Step 1 of 4 • Multi-Vertical Engine
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                Select Your Store Business Type
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Tailors your default catalog templates, barcode sticker studio, and anti-fraud checkout guardrails.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {verticalOptions.map((v) => {
                const isSelected = selectedVertical === v.id;
                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVertical(v.id)}
                    className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                        : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-lg bg-slate-50 border border-[#E2E8F0] flex items-center justify-center shrink-0">
                          {v.icon}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900">{v.title}</div>
                          <span className="inline-block mt-0.5 px-2 py-0.2 rounded text-[10px] font-mono font-semibold bg-slate-100 text-slate-700">
                            {v.guardrailBadge}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{v.subtitle}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E2E8F0]">
              <div className="text-xs text-slate-500">
                Selected Template:{' '}
                <strong className="text-slate-900">
                  {BUSINESS_VERTICAL_CONFIGS[selectedVertical].label}
                </strong>
              </div>
              <button
                type="button"
                onClick={handleSaveStep1}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <span>Continue to Branch Setup</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: BRANCH & MANAGER SETUP */}
        {step === 2 && (
          <form
            onSubmit={handleSaveStep2}
            className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-5"
          >
            <div>
              <span className="text-[11px] font-mono font-bold uppercase text-blue-600">
                Step 2 of 4 • First Outlet & Person-in-Charge
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                Configure Your Primary Branch & Manager
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Each branch maintains isolated SKU stock counts, shift bank accounts, and assigned managers.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  First Branch / Store Name *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g. Lekki Phase 1 Flagship"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Physical Street Address *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={branchAddress}
                    onChange={(e) => setBranchAddress(e.target.value)}
                    placeholder="e.g. 14 Admiralty Way, Lekki, Lagos"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Branch Manager / Person-in-Charge *
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder="e.g. Babatunde Adeleke"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Manager Phone Number (WhatsApp) *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    required
                    value={managerPhone}
                    onChange={(e) => setManagerPhone(e.target.value)}
                    placeholder="0803 481 9201"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Manager Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    value={managerEmail}
                    onChange={(e) => setManagerEmail(e.target.value)}
                    placeholder="manager@store.ng"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-700 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <span>Save Branch & Choose Package</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: SUBSCRIPTION PACKAGE SELECTION */}
        {step === 3 && (
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-6">
            <div>
              <span className="text-[11px] font-mono font-bold uppercase text-blue-600">
                Step 3 of 4 • Tiered SaaS Licensing
              </span>
              <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                Choose Your Subscription Package
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Start with your 14-Day Full-Access Free Trial or lock in your store's monthly tier immediately.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                {
                  id: 'trial_14d' as PackageOption,
                  title: '14-Day Free Trial (Full Pro Access)',
                  priceLabel: `${formatAmount(0)} for 14 Days`,
                  badge: 'Recommended Start',
                  limits: 'Up to 5 Branches • All Multi-Vertical Guardrails Unlocked',
                  desc: 'Test FEFO expiry lockouts, 15-digit IMEI capture, CSV import, and thermal receipt printing free for 14 days.',
                },
                {
                  id: 'Starter' as PackageOption,
                  title: 'Lite Plan',
                  priceLabel: `${formatAmount(6500)} / month`,
                  badge: 'Single Store',
                  limits: '1 Branch • 2 Cashier Logins • Up to 300 SKUs',
                  desc: 'Essential POS till checkout, shift bank account binding, and barcode receipt printing for single-counter shops.',
                },
                {
                  id: 'Growth' as PackageOption,
                  title: 'Pro Plan',
                  priceLabel: `${formatAmount(15000)} / month`,
                  badge: 'Most Popular',
                  limits: 'Up to 5 Branches • Multi-Vertical Guardrails + AI Sentinel',
                  desc: 'Full multi-branch switching, expiry/IMEI/BOM guardrails, AI Autopilot Sentinel, and automated P&L.',
                },
                {
                  id: 'Enterprise' as PackageOption,
                  title: 'Enterprise Plan',
                  priceLabel: `${formatAmount(45000)} / month`,
                  badge: 'Multi-Branch Chain',
                  limits: 'Unlimited Branches, Cashiers & SKUs + Dedicated SLA',
                  desc: 'Built for regional supermarket chains, pharmacy networks, and multi-outlet hospitality groups.',
                },
              ].map((pkg) => {
                const isSelected = selectedPackage === pkg.id;
                return (
                  <div
                    key={pkg.id}
                    onClick={() => setSelectedPackage(pkg.id)}
                    className={`p-4 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                        : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-slate-900 text-white">
                          {pkg.badge}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 mt-1.5">{pkg.title}</h3>
                      </div>
                      <div className="text-right font-mono font-black text-blue-700 text-sm">
                        {pkg.priceLabel}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono font-semibold text-slate-700 bg-slate-50 px-2.5 py-1 rounded border border-[#E2E8F0]">
                      {pkg.limits}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{pkg.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E2E8F0] text-slate-700 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={handleSaveStep3}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                <span>Activate Package & Start Guided Tour</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: 3-STEP INTERACTIVE GUIDED TOUR */}
        {step === 4 && (
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
              <div>
                <span className="text-[11px] font-mono font-bold uppercase text-emerald-700">
                  Step 4 of 4 • Interactive Guided Walkthrough
                </span>
                <h1 className="text-xl font-bold text-slate-900 mt-0.5">
                  How Your Store Runs on MbiteOS
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Review this 3-step operational tour before launching your live POS counter.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setTourSlide(num as 1 | 2 | 3)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition ${
                      tourSlide === num
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Tour {num}/3
                  </button>
                ))}
              </div>
            </div>

            {tourSlide === 1 && (
              <div className="p-5 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase text-blue-600">
                      Guided Tour 1 of 3 • Shift & Terminal Binding
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Open a Drawer Shift & Bind Your Physical POS Terminal / Bank Account
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Before a cashier begins selling, the Branch Manager opens a shift in <strong>Shift & Terminal Binding</strong>, sets the starting cash float, and binds the approved corporate bank account and physical POS terminal for that counter. Cashiers only see the manager-assigned account details on their screen.
                </p>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => handleFinishOnboarding('shifts')}
                    className="text-xs font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                  >
                    Jump Directly to Shift & Terminal Binding →
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourSlide(2)}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Next: POS Counter & Thermal Receipts →
                  </button>
                </div>
              </div>
            )}

            {tourSlide === 2 && (
              <div className="p-5 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Printer className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase text-emerald-700">
                      Guided Tour 2 of 3 • Cashier POS & Thermal Receipt Printing
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Scan Barcodes, Enforce Expiry/IMEI Guardrails & Print 58mm/80mm Receipts
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  In <strong>Cashier POS</strong>, plug in any USB, Bluetooth, or Serial barcode scanner. Expired pharmacy drugs are automatically blocked at scan time, phone sales prompt for a 15-digit IMEI number, and completed checkouts fire ESC/POS thermal receipts with automatic cash drawer kick.
                </p>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setTourSlide(1)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    ← Previous Tip
                  </button>
                  <button
                    type="button"
                    onClick={() => setTourSlide(3)}
                    className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Next: Branch Inventory & AI Autopilot →
                  </button>
                </div>
              </div>
            )}

            {tourSlide === 3 && (
              <div className="p-5 rounded-xl bg-slate-50 border border-[#E2E8F0] space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                    <Radar className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono font-bold uppercase text-indigo-700">
                      Guided Tour 3 of 3 • Isolated Branch Inventory & AI Autopilot
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      Bulk-Import CSV Catalogs, Print Barcode Stickers & Monitor AI Alerts
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Use <strong>Branch Inventory & SKUs</strong> to bulk-import thousands of products from Excel/CSV, generate EAN-13 adhesive price tags, and review real-time low-stock and near-expiry alerts inside <strong>AI Autopilot Sentinel</strong>.
                </p>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setTourSlide(2)}
                    className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    ← Previous Tip
                  </button>
                  <span className="text-xs font-mono font-bold text-emerald-700">
                    ✓ Walkthrough Complete
                  </span>
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleFinishOnboarding('inventory')}
                className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Open Branch Inventory & CSV Import
              </button>

              <button
                type="button"
                onClick={() => handleFinishOnboarding('pos')}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition cursor-pointer"
              >
                <span>Launch Live Cashier POS Counter</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
