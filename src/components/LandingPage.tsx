import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  ShieldCheck,
  Zap,
  ArrowRight,
  CheckCircle,
  Smartphone,
  CreditCard,
  Building2,
  FileSpreadsheet,
  AlertOctagon,
  Clock,
  TrendingUp,
  Store,
  DollarSign,
  ChevronRight,
  Terminal,
} from 'lucide-react';
import { formatNaira } from '../utils/reconciliation';

export const LandingPage: React.FC = () => {
  const { setActiveModule, setOnboardingModalOpen, simulateIncomingWebhook, navigateTo } = usePaySync();
  const [isAnnual, setIsAnnual] = useState(false);
  const [terminalPushStatus, setTerminalPushStatus] = useState<'idle' | 'pushing' | 'verified'>('idle');

  const handleDemoPush = () => {
    setTerminalPushStatus('pushing');
    setTimeout(() => {
      setTerminalPushStatus('verified');
      simulateIncomingWebhook(24500);
      setTimeout(() => setTerminalPushStatus('idle'), 4000);
    }, 1800);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Top Marketing Header Nav */}
      <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
            ₦
          </div>
          <span className="font-extrabold text-base tracking-tight text-slate-900">
            Pay<span className="text-blue-600">Sync</span> <span className="text-[10px] font-bold text-slate-400 uppercase">POS</span>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo('/app/login')}
            className="text-xs font-bold text-slate-700 hover:text-blue-600 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/app/signup')}
            className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl shadow-xs transition cursor-pointer"
          >
            Get Started Free
          </button>
        </div>
      </div>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 px-4 sm:px-6 lg:px-8 border-b border-slate-200 bg-gradient-to-b from-white via-slate-50 to-[#F8FAFC]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-ping" />
              <span>Built for Nigerian Supermarkets, Pharmacies & Retail Depots</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 leading-[1.15]">
              Eliminate Fake Alerts & Manual POS Errors <span className="text-blue-600">Forever</span>.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              PaySync connects your POS checkout screen directly to physical{' '}
              <strong className="text-slate-900 font-semibold">Moniepoint POS</strong>,{' '}
              <strong className="text-slate-900 font-semibold">OPay POS</strong>, and{' '}
              <strong className="text-slate-900 font-semibold">Instant NIBSS Bank Transfers</strong>. Never call the store owner to confirm an alert again.
            </p>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="flex items-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-lg shadow-blue-500/25 hover:shadow-xl transition-all cursor-pointer"
              >
                <span>Start 14-Day Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo('/app/dashboard', 'cashier')}
                className="flex items-center gap-2 px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-800 rounded-xl font-bold border border-slate-300 shadow-xs transition-all cursor-pointer"
              >
                <Store className="w-4 h-4 text-blue-600" />
                <span>Launch Cashier Terminal #1</span>
              </button>
            </div>

            {/* Trust Badges */}
            <div className="pt-4 grid grid-cols-3 gap-4 border-t border-slate-200/80 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Zero Fake Alert Losses</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>&lt; 3s Webhook Auto-Print</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Nightly WhatsApp Closing</span>
              </div>
            </div>
          </div>

          {/* Right Hero Interactive Hardware Simulation */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900 rounded-2xl p-6 text-white shadow-2xl border border-slate-800 relative">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-emerald-400" />
                  <span className="text-xs font-mono font-bold tracking-wider text-slate-300">
                    LIVE HARDWARE SYNC DEMO
                  </span>
                </div>
                <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-medium">
                  Active Moniepoint ECR
                </span>
              </div>

              {/* Simulated Checkout Box */}
              <div className="py-5 space-y-4">
                <div className="bg-slate-800/80 rounded-xl p-4 border border-slate-700">
                  <div className="flex justify-between items-center text-xs text-slate-400">
                    <span>Active Cart: 2 items</span>
                    <span>Checkout Counter #01</span>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between">
                    <span className="text-xs text-slate-300">Push to Terminal:</span>
                    <span className="text-2xl font-black text-white tabular-nums tracking-tight">
                      ₦24,500.00
                    </span>
                  </div>
                </div>

                {/* Simulated Hardware Status Box */}
                <div className="bg-slate-950 rounded-xl p-4 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Target Terminal:</span>
                    <span className="font-semibold text-blue-400">Moniepoint Smart POS (MP-8839201)</span>
                  </div>

                  <div className="h-10 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center px-3">
                    {terminalPushStatus === 'idle' && (
                      <span className="text-xs text-slate-400">Ready for cashier direct push</span>
                    )}
                    {terminalPushStatus === 'pushing' && (
                      <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold animate-pulse">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        <span>Pushing ₦24,500 to Moniepoint screen...</span>
                      </div>
                    )}
                    {terminalPushStatus === 'verified' && (
                      <div className="flex items-center gap-2 text-xs text-emerald-400 font-bold">
                        <CheckCircle className="w-4 h-4 text-emerald-400" />
                        <span>Webhook Confirmed! Thermal receipt unlocked.</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Interactive Demo Push Button */}
                <button
                  type="button"
                  onClick={handleDemoPush}
                  disabled={terminalPushStatus !== 'idle'}
                  className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white font-bold text-xs rounded-xl shadow transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>
                    {terminalPushStatus === 'idle'
                      ? 'Simulate Direct Push (₦24,500)'
                      : terminalPushStatus === 'pushing'
                      ? 'Transmitting via NIBSS...'
                      : 'Payment Settled & Verified!'}
                  </span>
                </button>
              </div>

              <div className="pt-2 text-[10px] text-slate-400 text-center">
                * Zero manual re-typing on terminal keypads prevents 100% of cashier billing errors.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Retail Headaches We Solve */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-xs font-bold text-blue-600 uppercase tracking-widest">Why Nigerian Retailers Switch</h2>
          <p className="mt-2 text-2xl sm:text-3xl font-black text-slate-900">
            3 Costly Headaches We Eliminate on Day One
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Fake Alerts */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600 mb-1">
              Loss: ₦30k – ₦150k/mo
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Fake SMS Alerts & Reversals</h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Fraudsters flash edited SMS or screenshot apps. Cashiers let goods go before money lands.
            </p>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              <strong className="block font-semibold">PaySync Solution:</strong>
              Strict Webhook Print Lock. Receipt printer will not print until cryptographic NIBSS webhook validates.
            </div>
          </div>

          {/* Card 2: Calling the Boss */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
              <Clock className="w-6 h-6" />
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 mb-1">
              Delay: 2 to 5 Mins / Customer
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Calling the Boss to Confirm</h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Lines build up while the cashier phones the business owner to check their mobile bank app for credit.
            </p>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              <strong className="block font-semibold">PaySync Solution:</strong>
              Transfer Listener Shield. Instant browser chime & voice alert announces the sender name & exact Naira amount.
            </div>
          </div>

          {/* Card 3: Broken Nightly Bookkeeping */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-1">
              Waste: 60 Mins Every Night
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Nightly Cash & POS Reconciliations</h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Sorting through piles of POS thermal slips and calculating bank switch fees manually in a notebook.
            </p>
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
              <strong className="block font-semibold">PaySync Solution:</strong>
              Automated Net-Fee Ledger & WhatsApp Shift Closing report sent straight to your phone at closing.
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Table Section */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-y border-slate-200">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <h2 className="text-xs font-bold text-blue-600 uppercase tracking-widest">Transparent Pricing</h2>
            <p className="mt-2 text-2xl sm:text-3xl font-black text-slate-900">
              Predictable Pricing Built for Nigerian Stores
            </p>
            <p className="text-xs text-slate-500 mt-2">
              No hidden gateway charges. No card required for 14-day trial.
            </p>

            {/* Monthly / Annual Toggle */}
            <div className="mt-6 inline-flex items-center gap-3 p-1 bg-slate-100 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setIsAnnual(false)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  !isAnnual ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => setIsAnnual(true)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
                  isAnnual ? 'bg-blue-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Annual Billing</span>
                <span className="text-[10px] bg-emerald-400 text-slate-900 font-bold px-1.5 py-0.2 rounded-full">
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Starter Plan */}
            <div className="bg-[#F8FAFC] rounded-2xl p-6 border border-slate-200 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900">Starter</h3>
                <p className="text-xs text-slate-500 mt-1">For single-counter neighborhood shops & mini marts</p>
                <div className="mt-4 mb-6">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {formatNaira(isAnnual ? 6000 : 7500)}
                  </span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>1 Bound Moniepoint or OPay POS</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Transfer Listener Voice Alerts</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Anti-Fake Alert Webhook Lock</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Up to ₦2.5M Monthly GMV</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="mt-8 w-full py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 transition cursor-pointer"
              >
                Get Started
              </button>
            </div>

            {/* Growth Plan (Popular) */}
            <div className="bg-white rounded-2xl p-6 border-2 border-blue-600 shadow-xl flex flex-col justify-between relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full shadow-sm">
                Most Popular for Supermarkets
              </div>

              <div>
                <h3 className="font-bold text-base text-slate-900">Growth</h3>
                <p className="text-xs text-slate-500 mt-1">For busy retail stores, supermarkets & pharmacies</p>
                <div className="mt-4 mb-6">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {formatNaira(isAnnual ? 16000 : 20000)}
                  </span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Up to 4 POS Hardware Terminals</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Nightly WhatsApp Shift Closing Report</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Inventory & Supplier GRN Restock</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Automated P&L & Cash Discrepancy</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Up to ₦15M Monthly GMV</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="mt-8 w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer"
              >
                Start 14-Day Free Trial
              </button>
            </div>

            {/* Enterprise Plan */}
            <div className="bg-[#F8FAFC] rounded-2xl p-6 border border-slate-200 flex flex-col justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900">Enterprise</h3>
                <p className="text-xs text-slate-500 mt-1">For multi-branch supermarket chains & wholesale depots</p>
                <div className="mt-4 mb-6">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">
                    {formatNaira(isAnnual ? 36000 : 45000)}
                  </span>
                  <span className="text-xs text-slate-500">/ month</span>
                </div>

                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Unlimited Terminals & Branches</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Multi-Store Central Inventory Sync</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>FIRS 7.5% Tax / VAT Export Schedule</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Dedicated Technical Account Manager</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="mt-8 w-full py-2.5 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs rounded-xl border border-slate-300 transition cursor-pointer"
              >
                Contact Sales / Sign Up
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer Banner */}
      <footer className="py-8 px-4 text-center border-t border-slate-200 text-xs text-slate-500">
        <p>© {new Date().getFullYear()} PaySync Technologies Ltd. Powering trusted retail payments across Nigeria.</p>
        <p className="mt-1 text-[11px] text-slate-400">
          Licensed Switch Integrations with Moniepoint MFB, OPay Digital Services, and NIBSS Instant Payments.
        </p>
      </footer>
    </div>
  );
};
