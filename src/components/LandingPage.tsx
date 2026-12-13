import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  FileText,
  Gift,
  Landmark,
  Menu,
  Minus,
  Moon,
  Package,
  Play,
  Printer,
  Shield,
  ShoppingCart,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  buildPlatformPlanFeatureBullets,
  getAnnualMonthlyEquivalent,
} from '../utils/platformBillingConfigLogic';
import { SupportHubDrawer } from './SupportHubDrawer';
import {
  getSavedAnalyticsConsent,
  setAnalyticsConsent,
  trackEvent,
} from '../lib/analytics';
import { MbiteSocialLinks } from './MbiteSocialLinks';
import { LandingExplainerPlayer } from './LandingExplainerPlayer';
import { resolveMbiteStorefrontUrl } from '../utils/ecosystemLinksLogic';

// ============================================================================
// SINGLE EDITABLE GLOBAL PRICING MATRIX
// Update monthly base figures here; Annual (20% off) calculates automatically.
// ============================================================================
export type LandingCurrency = 'USD' | 'NGN' | 'GBP' | 'KES' | 'AED';
export type PricingPlanKey = 'starter' | 'growth' | 'enterprise';
type WorkspacePreviewMode = 'full_tradeos' | 'b2b_invoicing' | 'counter_pos';
type VerticalTabKey = 'solar' | 'wholesale' | 'liquor' | 'hardware' | 'pharmacy';
type LegalModalType = 'terms' | 'privacy' | null;

const LANDING_CURRENCIES: LandingCurrency[] = ['USD', 'NGN', 'GBP', 'KES', 'AED'];

const CURRENCY_META: Record<
  LandingCurrency,
  { symbol: string; spaceAfter: boolean; rateFromUsd: number; taxLabel: string; taxRate: number }
> = {
  USD: { symbol: '$', spaceAfter: false, rateFromUsd: 1, taxLabel: 'Sales Tax', taxRate: 8.25 },
  NGN: { symbol: '₦', spaceAfter: false, rateFromUsd: 1550, taxLabel: 'VAT', taxRate: 7.5 },
  GBP: { symbol: '£', spaceAfter: false, rateFromUsd: 0.79, taxLabel: 'VAT', taxRate: 20 },
  KES: { symbol: 'KSh', spaceAfter: true, rateFromUsd: 130, taxLabel: 'VAT', taxRate: 16 },
  AED: { symbol: 'AED', spaceAfter: true, rateFromUsd: 3.67, taxLabel: 'VAT', taxRate: 5 },
};

export const PRICING_MATRIX: Record<
  PricingPlanKey,
  {
    name: string;
    audience: string;
    popular?: boolean;
    monthly: Record<LandingCurrency, number>;
    features: string[];
  }
> = {
  starter: {
    name: 'Invoicing & Trade Starter',
    audience: 'For solo solar engineers, contractors & B2B sellers',
    monthly: {
      USD: 19,
      NGN: 15000,
      GBP: 15,
      KES: 2500,
      AED: 69,
    },
    features: [
      'Dedicated Invoices & Quotes workspace',
      '50/30/20 milestone billing & recurring schedules',
      'Withholding Tax (WHT), retention & credit notes',
      'Customer aging statements & hosted payment links',
      'WhatsApp & receipt photo Parsing Inbox',
      'Audit-ready bookkeeping & 1 branch included',
    ],
  },
  growth: {
    name: 'Growth TradeOS',
    audience: 'For active retail, liquor & wholesale shops',
    popular: true,
    monthly: {
      USD: 49,
      NGN: 38000,
      GBP: 39,
      KES: 6500,
      AED: 179,
    },
    features: [
      'Everything in Invoicing & Trade Starter',
      '100% offline Counter POS & blind shift reports',
      'Cashier-bound bank account & POS reconciliation',
      'FIFO landed-cost stock, kits & blind stocktakes',
      'Gift cards, loyalty tiers & auto-apply promos',
      'Up to 3 branches & unlimited cashier logins',
    ],
  },
  enterprise: {
    name: 'Multi-Branch Enterprise',
    audience: 'For distributors & regional chains',
    monthly: {
      USD: 129,
      NGN: 95000,
      GBP: 99,
      KES: 16500,
      AED: 469,
    },
    features: [
      'Everything in Growth TradeOS',
      'Unlimited branches, warehouses & terminals',
      'Custom per-business rules & 4-digit PIN policies',
      'Trade Credit KYB vetting & credit limit controls',
      'One-time Accountant Links + Xero & QuickBooks',
      'Dedicated onboarding & priority support',
    ],
  },
};

function formatCurrencyInteger(amount: number, currency: LandingCurrency): string {
  const meta = CURRENCY_META[currency];
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString('en-US');
  return `${meta.symbol}${meta.spaceAfter ? ' ' : ''}${formatted}`;
}

function convertDemoAmount(usdAmount: number, currency: LandingCurrency): string {
  const meta = CURRENCY_META[currency];
  const raw = usdAmount * meta.rateFromUsd;
  const rounded =
    currency === 'NGN'
      ? Math.round(raw / 500) * 500
      : currency === 'KES'
      ? Math.round(raw / 50) * 50
      : Math.round(raw);
  return formatCurrencyInteger(rounded, currency);
}

function convertDemoBalance(usdAmount: number, currency: LandingCurrency): string {
  const meta = CURRENCY_META[currency];
  const raw = usdAmount * meta.rateFromUsd;
  const amount =
    currency === 'NGN'
      ? Math.round(raw / 500) * 500
      : currency === 'KES'
      ? Math.round(raw / 50) * 50
      : Math.round(raw);
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: currency === 'NGN' || currency === 'KES' ? 0 : 2,
    maximumFractionDigits: currency === 'NGN' || currency === 'KES' ? 0 : 2,
  });
  return `${meta.symbol}${meta.spaceAfter ? ' ' : ''}${formatted}`;
}

// ============================================================================
// SHARED AEO FAQ ITEMS (SYNCED 1:1 WITH index.html FAQPage JSON-LD)
// ============================================================================
const FAQ_ITEMS: Array<{ id: string; question: string; answer: string }> = [
  {
    id: 'offline',
    question: 'Does MbiteOS work without internet?',
    answer:
      'Yes. MbiteOS works 100% offline as an installable app on laptops, tablets, and mobile devices. Cashiers can scan barcodes, hold carts, process cash and card sales, and print 80mm thermal receipts during internet outages. Once connectivity returns, queued sales sync automatically with duplicate-proof protection.',
  },
  {
    id: 'reconciliation',
    question: 'How does MbiteOS reconcile cashier bank transfers and physical POS machines?',
    answer:
      'Managers bind every cashier shift to a specific branch bank account and physical POS terminal—such as Moniepoint, OPay, bank POS machines, Stripe Terminal, or M-Pesa. At shift close, MbiteOS compares expected cash, card, and transfer totals against blind counts and bank statement inflows per cashier, highlighting shortages immediately.',
  },
  {
    id: 'verticals',
    question:
      'Can solar, liquor, and hardware businesses track serial numbers, kits, crates, and partial yard deliveries?',
    answer:
      'Yes. Solar teams sell bundled inverter and battery kits with automatic component deduction and serial number capture at checkout. Liquor stores enforce 18+ or 21+ ID checks and break crates into single bottles. Hardware yards sell decimal quantities like meters or kilograms and track paid stock across partial truck pickups.',
  },
  {
    id: 'b2b-invoicing',
    question:
      'How does MbiteOS handle B2B milestone invoicing, Withholding Tax (WHT), and e-invoicing readiness?',
    answer:
      'Inside the dedicated Invoices & Quotes workspace, teams convert quotes into single or milestone schedules such as 50% deposit, 30% on delivery, and 20% commissioning. MbiteOS calculates Withholding Tax deductions, contract retention, credit notes, and customer aging statements, producing IRN, QR, and UBL-ready PDF invoices with hosted payment links.',
  },
  {
    id: 'invoicing-only',
    question: 'Can I use MbiteOS only for B2B invoicing without a cash register?',
    answer:
      'Yes. During setup or inside Business & Branches settings, you can select B2B Invoicing & Trade Only mode. This hides the counter cash register and held carts so solar engineers, contractors, and wholesale billers work strictly from Invoices & Quotes, waybills, customer statements, and bookkeeping, with one-click switching to Full TradeOS anytime.',
  },
  {
    id: 'hardware',
    question:
      'Does MbiteOS work with 80mm thermal receipt printers, barcode scanners, and Tap-to-Pay?',
    answer:
      'Yes. MbiteOS connects directly to USB and Bluetooth 80mm thermal printers, generates clean A4 PDF receipts and waybills, and works with USB, Bluetooth, and built-in camera barcode scanners. For card payments, merchants can pair Stripe Terminal readers or accept contactless Tap-to-Pay alongside local bank POS machines.',
  },
  {
    id: 'accountant',
    question: 'How do external accountants access MbiteOS books without my admin password?',
    answer:
      'Store owners generate a time-limited, read-only Accountant Link directly from Bookkeeping & Expenses. External accountants can review Profit & Loss statements, Turnover versus True Net Margin, tax summaries, and the weekly Audit Tray without seeing your password or editing live sales, or you can export directly to Xero and QuickBooks.',
  },
  {
    id: 'escrow',
    question: 'How does standalone Mbite Storefront Escrow connect to MbiteOS?',
    answer:
      'Mbite Storefront lets sellers create 60-second escrow payment links for WhatsApp, Instagram, and cross-border buyers. Funds stay protected until the buyer shares their 4-digit delivery PIN, backed by the AI Mediation Dispute Shield. With one-click inventory sync, every completed storefront order updates your MbiteOS stock and books automatically.',
  },
  {
    id: 'retention',
    question:
      'Does MbiteOS include built-in loyalty points, gift cards, and promotional campaigns?',
    answer:
      'Yes. MbiteOS lets businesses run scheduled BOGO, percentage, or minimum-spend campaigns that auto-apply at checkout, sell and reload branded Gift Cards with balance tracking, and reward repeat shoppers with customizable Loyalty point tiers—all without third-party plugins.',
  },
];

const COMPARISON_ROWS: Array<{
  capability: string;
  mbite: string;
  basicPos: string;
  accounting: string;
}> = [
  {
    capability: 'Offline Counter Checkout, Blind Shifts & Auto-Sync',
    mbite: 'Built-in (100% offline)',
    basicPos: 'Partial / cloud-only',
    accounting: 'Not included',
  },
  {
    capability: 'Cashier-Bound Bank Account & Physical POS Reconciliation',
    mbite: 'Built-in per shift & terminal',
    basicPos: 'Manual spreadsheet totals',
    accounting: 'No cashier shift binding',
  },
  {
    capability: 'FIFO Landed-Cost Lots, Kits & Serial/IMEI Tracking',
    mbite: 'Native FIFO + kit deduction',
    basicPos: 'Average cost only',
    accounting: 'Basic item lists only',
  },
  {
    capability: 'Milestone B2B Invoicing, Waybill Bundling & WHT',
    mbite: 'Dedicated Invoices & Quotes',
    basicPos: 'Counter receipts only',
    accounting: 'No waybills or stock sync',
  },
  {
    capability: 'WhatsApp / Photo Expense Parsing Inbox',
    mbite: 'Human-approved inbox',
    basicPos: 'Not included',
    accounting: 'Paid add-on required',
  },
  {
    capability: 'Blind Stocktake & Configurable 4-Digit Manager PIN',
    mbite: 'Per-business rules engine',
    basicPos: 'Fixed basic permissions',
    accounting: 'Not included',
  },
  {
    capability: 'Built-In Campaigns (BOGO), Gift Cards & Loyalty Tiers',
    mbite: 'Included natively',
    basicPos: 'Paid add-ons / None',
    accounting: 'Paid add-ons / None',
  },
  {
    capability: 'One-Time Accountant Portal + Xero/QuickBooks Export',
    mbite: 'Read-only link + CSV/IIF',
    basicPos: 'Raw sales CSV only',
    accounting: 'Requires paid user seat',
  },
];

const NAV_LINKS = [
  { href: '#product-walkthrough', label: 'Tour' },
  { href: '#industries', label: 'Industries' },
  { href: '#platform', label: 'Platform' },
  { href: '#retention', label: 'Loyalty' },
  { href: '#b2b-invoicing', label: 'Invoicing' },
  { href: '#compare', label: 'Compare' },
  { href: '#escrow', label: 'Escrow' },
  { href: '#pricing', label: 'Pricing' },
];

export const LandingPage: React.FC = () => {
  const { navigateTo, platformBillingConfig } = usePaySync();

  const [currency, setCurrency] = useState<LandingCurrency>('USD');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [workspacePreview, setWorkspacePreview] =
    useState<WorkspacePreviewMode>('full_tradeos');
  const [activeVertical, setActiveVertical] = useState<VerticalTabKey>('solar');
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalModalType>(null);
  const [supportDrawerOpen, setSupportDrawerOpen] = useState(false);
  const [supportDrawerTab, setSupportDrawerTab] = useState<'open' | 'track'>('open');
  const [explainerPlayTrigger, setExplainerPlayTrigger] = useState(0);

  const openLandingSupport = (tab: 'open' | 'track' = 'open') => {
    setSupportDrawerTab(tab);
    setSupportDrawerOpen(true);
    setMobileMenuOpen(false);
    trackEvent('support_hub_open', { tab, currency });
  };

  const handleWatchProductTour = () => {
    setMobileMenuOpen(false);
    setExplainerPlayTrigger((c) => c + 1);
    trackEvent('cta_click', { cta: 'watch_30s_product_tour', source: 'hero' });
    const el = document.getElementById('product-walkthrough');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Dual Theme (Light / Dark) synced to <html> class
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('mbite_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return document.documentElement.classList.contains('dark');
  });

  // GA4 Consent Mode v2 pill visibility
  const [consentChoice, setConsentChoice] = useState<'granted' | 'denied' | null>(() =>
    getSavedAnalyticsConsent()
  );
  const [consentPillOpen, setConsentPillOpen] = useState<boolean>(
    () => getSavedAnalyticsConsent() === null
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('mbite_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLegalModal(null);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCurrencyChange = (next: LandingCurrency, source: string) => {
    setCurrency(next);
    trackEvent('pricing_currency_change', { currency: next, source });
  };

  const handleStartTrial = (source: string, plan?: PricingPlanKey) => {
    trackEvent('cta_click', { cta: 'start_free_trial', source, plan: plan || 'default' });
    if (plan) {
      trackEvent('pricing_plan_click', {
        plan,
        billing_cycle: billingCycle,
        currency,
      });
      try {
        window.sessionStorage.setItem(
          'mbite_selected_plan',
          JSON.stringify({
            plan,
            planName: PRICING_MATRIX[plan].name,
            billingCycle,
            currency,
          })
        );
      } catch {
        // ignore
      }
    }
    setMobileMenuOpen(false);
    navigateTo('/app/signup');
  };

  const handleExploreLiveWorkspace = (source: string) => {
    trackEvent('cta_click', { cta: 'explore_live_workspace', source });
    setMobileMenuOpen(false);
    navigateTo('/app/login');
  };

  const handleSignIn = (source: string) => {
    trackEvent('cta_click', { cta: 'sign_in', source });
    setMobileMenuOpen(false);
    navigateTo('/app/login');
  };

  const externalStorefrontUrl = resolveMbiteStorefrontUrl();

  const handleOpenStorefrontClick = () => {
    trackEvent('cta_click', { cta: 'explore_mbite_storefront', source: 'escrow_banner' });
  };

  const handleConsentSelection = (choice: 'granted' | 'denied') => {
    setAnalyticsConsent(choice);
    setConsentChoice(choice);
    setConsentPillOpen(false);
  };

  const taxMeta = CURRENCY_META[currency];

  return (
    <div
      id="top"
      data-testid="mbiteos-landing-page"
      className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] transition-colors duration-200 motion-reduce:transition-none"
    >
      {/* =================================================================== */}
      {/* 1. STICKY TOP NAVIGATION BAR (DESKTOP + MOBILE DRAWER)              */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 w-full bg-[#F7F7F5]/90 dark:bg-[#09090B]/90 backdrop-blur-md border-b border-[#E4E4E7] dark:border-[#27272A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Mark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
            aria-label="MbiteOS Home"
          >
            <span className="w-8 h-8 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-mono text-xs font-extrabold flex items-center justify-center tracking-tight">
              M.
            </span>
            <span className="text-base font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              MbiteOS
            </span>
          </a>

          {/* Center: Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-4 xl:gap-5 text-xs xl:text-sm font-medium text-zinc-600 dark:text-zinc-400"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="whitespace-nowrap shrink-0 hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              data-testid="landing-nav-support-btn"
              onClick={() => openLandingSupport('open')}
              className="whitespace-nowrap shrink-0 hover:text-[#09090B] dark:hover:text-[#FAFAFA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded cursor-pointer"
            >
              Support
            </button>
          </nav>

          {/* Right: Desktop Controls */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <label htmlFor="header-currency-select" className="sr-only">
              Preview currency
            </label>
            <select
              id="header-currency-select"
              data-testid="landing-header-currency"
              value={currency}
              onChange={(e) =>
                handleCurrencyChange(e.target.value as LandingCurrency, 'header')
              }
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
            >
              {LANDING_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="landing-theme-toggle"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="w-9 h-9 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:border-[#2563EB] transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              data-testid="landing-signin-btn"
              onClick={() => handleSignIn('header')}
              className="px-3 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#09090B] dark:hover:text-[#FAFAFA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>

            <button
              type="button"
              data-testid="landing-header-cta"
              onClick={() => handleStartTrial('header')}
              className="px-4 py-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Start {platformBillingConfig.trialPolicy.trialDays}-Day Free Trial</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Controls (< lg) */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="landing-mobile-theme-toggle"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="w-10 h-10 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              data-testid="landing-mobile-menu-toggle"
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="w-10 h-10 rounded-lg bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            data-testid="landing-mobile-drawer"
            className="lg:hidden border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-4 py-5 space-y-4"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2.5 rounded-lg text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                data-testid="landing-mobile-support-btn"
                onClick={() => openLandingSupport('open')}
                className="text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 cursor-pointer"
              >
                Support
              </button>
            </nav>

            <div className="pt-3 border-t border-[#E4E4E7] dark:border-[#27272A] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Preview Currency
                </span>
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                  {LANDING_CURRENCIES.map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => handleCurrencyChange(code, 'mobile_drawer')}
                      className={`px-2 py-1 rounded text-[11px] font-mono font-semibold cursor-pointer ${
                        currency === code
                          ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => handleStartTrial('mobile_drawer')}
                  className="w-full py-3 px-4 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Start {platformBillingConfig.trialPolicy.trialDays}-Day Free Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSignIn('mobile_drawer')}
                  className="w-full py-2.5 px-4 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* ================================================================= */}
        {/* 2. HERO SECTION (HIGH-AUTHORITY, ZERO STOCK PHOTOS)               */}
        {/* ================================================================= */}
        <section
          aria-labelledby="hero-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-20 sm:pb-24"
        >
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span
                className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"
                aria-hidden="true"
              />
              <span>Built for Global Retail, Wholesale &amp; High-Ticket Trade</span>
            </div>

            <h1
              id="hero-heading"
              className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]"
            >
              Every counter, warehouse, invoice, and bank account—in one TradeOS.
            </h1>

            <p className="max-w-2xl mx-auto text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Offline-first POS, FIFO inventory, B2B invoicing, HR &amp; payroll, and audit-ready
              books—configured in 3 minutes.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                data-testid="landing-hero-trial-btn"
                onClick={() => handleStartTrial('hero')}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-sm font-bold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Start {platformBillingConfig.trialPolicy.trialDays}-Day Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="landing-hero-tour-btn"
                onClick={handleWatchProductTour}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] text-sm font-semibold hover:border-[#2563EB] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#2563EB] fill-[#2563EB]" />
                <span>Watch 30s Product Tour</span>
              </button>
            </div>

            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
              No credit card required · Works 100% offline · Multi-branch ready ·{' '}
              <button
                type="button"
                data-testid="landing-hero-demo-btn"
                onClick={() => handleExploreLiveWorkspace('hero')}
                className="font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Open live workspace
              </button>
            </p>
          </div>

          {/* Interactive 3-Mode Workspace Preview Strip */}
          <div className="mt-12 max-w-5xl mx-auto space-y-4">
            <div className="flex justify-center">
              <div
                role="tablist"
                aria-label="Workspace mode preview"
                className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A]"
              >
                {(
                  [
                    { id: 'full_tradeos', label: 'Full TradeOS' },
                    { id: 'b2b_invoicing', label: 'B2B Invoicing & Trade' },
                    { id: 'counter_pos', label: 'Counter POS' },
                  ] as const
                ).map((mode) => {
                  const active = workspacePreview === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      data-testid={`hero-mode-${mode.id}`}
                      aria-selected={active}
                      onClick={() => {
                        setWorkspacePreview(mode.id);
                        trackEvent('workspace_mode_preview', { mode: mode.id, currency });
                      }}
                      className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Interactive Workspace Preview Card */}
            <div
              role="tabpanel"
              data-testid="hero-workspace-preview-card"
              className="rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden"
            >
              {/* Mock Window Header */}
              <div className="px-5 py-3 border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5]/70 dark:bg-zinc-900/60 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                  <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                    {workspacePreview === 'full_tradeos'
                      ? 'WORKSPACE / FULL TRADEOS'
                      : workspacePreview === 'b2b_invoicing'
                      ? 'FINANCE & LEDGER / INVOICES & QUOTES'
                      : 'POINT OF SALE / COUNTER REGISTER'}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 text-[#10B981] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    <span>Offline Ready</span>
                  </span>
                  <span>·</span>
                  <span>{currency} Ledger</span>
                  <span>·</span>
                  <span>Bank-Grade Data Isolation</span>
                </div>
              </div>

              {/* Dynamic Preview Body */}
              {workspacePreview === 'full_tradeos' && (
                <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left: Counter & Bound Bank/POS Shift */}
                  <div className="lg:col-span-7 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                          Active Branch Register · Shift #SH-204
                        </div>
                        <div className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          Bound Bank: Operations Settlement · POS Terminal #02
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-[#10B981] tabular-nums">
                        Reconciled 100%
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Counter Sales Today
                        </div>
                        <div className="font-mono text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1 tabular-nums">
                          {convertDemoAmount(4280, currency)}
                        </div>
                        <div className="text-[11px] text-[#10B981] font-medium mt-0.5">
                          Cash + Card + Transfer
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Open B2B Receivables
                        </div>
                        <div className="font-mono text-base font-bold text-[#2563EB] mt-1 tabular-nums">
                          {convertDemoAmount(12650, currency)}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          3 milestone invoices
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          True Net Margin (FIFO)
                        </div>
                        <div className="font-mono text-base font-bold text-[#09090B] dark:text-[#FAFAFA] mt-1 tabular-nums">
                          28.4%
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          After landed costs
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden">
                      <div className="px-3.5 py-2 bg-[#F7F7F5] dark:bg-zinc-900/70 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
                        <span>FIFO Lot &amp; Serial Ledger</span>
                        <span className="font-mono">Before → After</span>
                      </div>
                      <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                              5kVA Hybrid Inverter Kit (4 components deducted)
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              SN: INV-26-99410 · Lot #PO-418
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] shrink-0 tabular-nums">
                            14 → 13
                          </span>
                        </div>
                        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA] truncate">
                              48V 200Ah Lithium Battery Bank
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              SN: BAT-26-30812 · Low Stock Trigger
                            </div>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#E11D48] shrink-0 tabular-nums">
                            3 → 2 LEFT
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Strictly Black-on-White Printable Document Preview */}
                  <div className="lg:col-span-5 rounded-xl bg-white text-[#09090B] border border-[#E4E4E7] p-4 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E4E4E7]">
                        <div>
                          <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                            TAX INVOICE · B2B MILESTONE
                          </div>
                          <div className="font-mono text-sm font-bold text-[#09090B] mt-0.5">
                            INV-2026-0148
                          </div>
                        </div>
                        <span className="font-mono text-[10px] font-bold text-[#2563EB]">
                          IRN / UBL READY
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-zinc-600">50% Deposit (Paid)</span>
                          <span className="font-mono font-semibold text-[#10B981] tabular-nums">
                            {convertDemoAmount(3200, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-600">30% On Delivery (Due)</span>
                          <span className="font-mono font-semibold text-[#09090B] tabular-nums">
                            {convertDemoAmount(1920, currency)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-600">Less WHT (5% Credit)</span>
                          <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                            -{convertDemoAmount(320, currency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E4E4E7] flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-600">Net Cash Payable</span>
                      <span className="font-mono text-base font-extrabold text-[#09090B] tabular-nums">
                        {convertDemoAmount(6080, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {workspacePreview === 'b2b_invoicing' && (
                <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-4">
                    <div>
                      <div className="text-xs font-semibold text-[#2563EB]">
                        B2B Invoicing &amp; Trade Only Mode
                      </div>
                      <div className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA] mt-0.5">
                        Zero cash register clutter — built for contractors, engineers &amp; wholesale billing
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                      <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                            INV-2026-0149 · Northbridge Engineering Ltd
                          </div>
                          <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Consolidated from 3 signed yard waybills · 5% WHT + 5% Retention
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                            {convertDemoAmount(8450, currency)}
                          </div>
                          <div className="text-[11px] font-semibold text-[#2563EB]">
                            Client Viewed · Pay Link Sent
                          </div>
                        </div>
                      </div>
                      <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                            INV-2026-0142 · Meridian Cold Logistics
                          </div>
                          <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Recurring Monthly Maintenance · Auto-reminder scheduled
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                            {convertDemoAmount(2100, currency)}
                          </div>
                          <div className="text-[11px] font-semibold text-[#10B981]">
                            Paid via Hosted Link
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Strictly Black-on-White Invoice & Aging Summary */}
                  <div className="lg:col-span-5 rounded-xl bg-white text-[#09090B] border border-[#E4E4E7] p-4 space-y-3">
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#E4E4E7]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-500">
                        CLIENT STATEMENT · 90 DAYS
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#09090B]">
                        PDF / WHATSAPP
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
                      <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]">
                        <div className="text-[10px] text-zinc-500">0–30 DAYS</div>
                        <div className="font-bold mt-0.5 tabular-nums">
                          {convertDemoAmount(5200, currency)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7]">
                        <div className="text-[10px] text-zinc-500">31–60 DAYS</div>
                        <div className="font-bold text-[#E11D48] mt-0.5 tabular-nums">
                          {convertDemoAmount(1450, currency)}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-zinc-600 pt-1">
                      Includes WHT credit certificate tracking, formal Credit/Debit Notes, and
                      automated overdue reminders.
                    </div>
                  </div>
                </div>
              )}

              {workspacePreview === 'counter_pos' && (
                <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        Fast Barcode Counter Checkout
                      </span>
                      <span className="font-mono text-[11px] text-[#10B981] font-semibold">
                        USB / Bluetooth / Camera Ready
                      </span>
                    </div>
                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A] text-xs">
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                            Single Malt Reserve 750ml (18+ ID Verified)
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            SKU: LIQ-750 · Qty 2 · Retail Price
                          </div>
                        </div>
                        <span className="font-mono font-bold tabular-nums">
                          {convertDemoAmount(110, currency)}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                            Sparkling Water Crate (24 Bottles Broken Auto)
                          </div>
                          <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            SKU: BEV-024 · Qty 1 · Auto-Promo -5%
                          </div>
                        </div>
                        <span className="font-mono font-bold tabular-nums">
                          {convertDemoAmount(24, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                      <span>Bound Terminal: Branch POS #01 · Cash Drawer Float Logged</span>
                      <span className="font-mono font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        80mm Thermal Print Ready
                      </span>
                    </div>
                  </div>

                  {/* Strictly Black-on-White 80mm Receipt Preview */}
                  <div className="lg:col-span-5 rounded-xl bg-white text-[#09090B] border border-[#E4E4E7] p-4 font-mono text-xs space-y-2.5">
                    <div className="text-center pb-2 border-b border-dashed border-zinc-300">
                      <div className="font-bold">MAIN BRANCH COUNTER</div>
                      <div className="text-[10px] text-zinc-500">
                        RCPT #POS-90412 · 80MM THERMAL
                      </div>
                    </div>
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{convertDemoAmount(134, currency)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-600">
                      <span>
                        {taxMeta.taxLabel} ({taxMeta.taxRate}%)
                      </span>
                      <span className="tabular-nums">
                        {convertDemoAmount(134 * (taxMeta.taxRate / 100), currency)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-sm pt-2 border-t border-dashed border-zinc-300">
                      <span>TOTAL PAID</span>
                      <span className="tabular-nums">
                        {convertDemoAmount(134 * (1 + taxMeta.taxRate / 100), currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 2B. EMBEDDED 30-SECOND EXPLAINER VIDEO SHOWCASE                   */}
        {/* ================================================================= */}
        <LandingExplainerPlayer
          currency={currency}
          formatDemoAmount={convertDemoAmount}
          formatZeroCurrency={(c) => formatCurrencyInteger(0, c)}
          trialDays={platformBillingConfig.trialPolicy.trialDays}
          playTrigger={explainerPlayTrigger}
          onStartTrial={(src) => handleStartTrial(src)}
        />

        {/* ================================================================= */}
        {/* 3. INTERACTIVE INDUSTRY VERTICAL TABS (5 WORKFLOWS)               */}
        {/* ================================================================= */}
        <section
          id="industries"
          aria-labelledby="industries-heading"
          className="border-t border-[#E4E4E7] dark:border-[#27272A] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <div className="font-mono text-xs font-semibold text-[#2563EB]">
                BUILT FOR HIGH-FRICTION TRADE
              </div>
              <h2
                id="industries-heading"
                className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]"
              >
                Tailored workflows where generic POS apps break.
              </h2>
            </div>

            {/* 5-Tab Interactive Switcher */}
            <div
              role="tablist"
              aria-label="Industry verticals"
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { id: 'solar', label: 'Solar & Energy' },
                  { id: 'wholesale', label: 'Wholesale & FMCG' },
                  { id: 'liquor', label: 'Liquor & Drinks' },
                  { id: 'hardware', label: 'Hardware & Building' },
                  { id: 'pharmacy', label: 'Pharmacy & Gadgets' },
                ] as const
              ).map((tab) => {
                const active = activeVertical === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    data-testid={`vertical-tab-${tab.id}`}
                    aria-selected={active}
                    onClick={() => {
                      setActiveVertical(tab.id);
                      trackEvent('vertical_tab_select', { vertical: tab.id });
                    }}
                    className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] border-[#09090B] dark:border-[#FAFAFA]'
                        : 'bg-white dark:bg-[#111113] text-zinc-700 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A] hover:border-[#2563EB]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 2-Column Showcase Panel */}
            <div
              role="tabpanel"
              data-testid={`vertical-panel-${activeVertical}`}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
            >
              {activeVertical === 'solar' && (
                <>
                  <article className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col justify-center space-y-5">
                    <h3 className="text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Solar &amp; Energy Engineering
                    </h3>
                    <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Sell complete inverter kits with automatic component stock deduction.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Capture inverter and battery serial numbers directly at checkout.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Issue 50/30/20 milestone invoices tied to installation stages.</span>
                      </li>
                    </ul>
                  </article>
                  <div className="lg:col-span-5 rounded-2xl bg-white text-[#09090B] border border-[#E4E4E7] p-6 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-500">
                        KIT DISPATCH &amp; WARRANTY CARD
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#10B981]">
                        4 SERIALS BOUND
                      </span>
                    </div>
                    <div className="space-y-2.5 font-mono text-xs">
                      <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                        <div className="font-bold">5kVA Hybrid Solar Complete Kit</div>
                        <div className="text-[11px] text-zinc-600 mt-1">
                          1× Inverter (SN-88412) · 2× LiFePO4 (SN-3101/02) · 6× 550W Panels
                        </div>
                      </div>
                      <div className="flex justify-between text-zinc-600 pt-1">
                        <span>Milestone 1 (50% Deposit)</span>
                        <span className="font-bold text-[#10B981]">PAID</span>
                      </div>
                      <div className="flex justify-between text-zinc-600">
                        <span>Milestone 2 (30% Delivery)</span>
                        <span className="font-bold text-[#2563EB]">DUE NOW</span>
                      </div>
                      <div className="flex justify-between text-zinc-600">
                        <span>Milestone 3 (20% Commissioning)</span>
                        <span className="font-bold">PENDING</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeVertical === 'wholesale' && (
                <>
                  <article className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col justify-center space-y-5">
                    <h3 className="text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Wholesale &amp; FMCG Distribution
                    </h3>
                    <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Break master cartons into single units without duplicate SKUs.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Separate retail and wholesale tiers with strict credit limits.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Track true FIFO margins across landed-cost restock orders.</span>
                      </li>
                    </ul>
                  </article>
                  <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-500">
                        WHOLESALE TIER &amp; CREDIT GUARD
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#2563EB]">
                        KYB VERIFIED
                      </span>
                    </div>
                    <div className="space-y-2.5 font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Master Carton (24 pcs)</span>
                        <span className="font-bold tabular-nums">
                          {convertDemoAmount(36, currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Single Unit Break</span>
                        <span className="font-bold tabular-nums">
                          {convertDemoAmount(2, currency)}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-zinc-500">Credit Used</span>
                          <span className="font-bold tabular-nums">
                            {convertDemoAmount(2400, currency)} / {convertDemoAmount(5000, currency)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full w-1/2 bg-[#2563EB] rounded-full" />
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeVertical === 'liquor' && (
                <>
                  <article className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col justify-center space-y-5">
                    <h3 className="text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Liquor, Wine &amp; Drinks Retail
                    </h3>
                    <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Enforce 18+ or 21+ age prompts on restricted bottles.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Catch missing stock fast with blind mobile shelf counts.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Run crate-to-bottle pricing and happy-hour promos on one scan.</span>
                      </li>
                    </ul>
                  </article>
                  <div className="lg:col-span-5 rounded-2xl bg-[#09090B] text-[#FAFAFA] border border-[#27272A] p-6 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#27272A]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-400">
                        NIGHT SHIFT · BLIND STOCKTAKE
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#E11D48]">
                        -2 BOTTLES FLAGGED
                      </span>
                    </div>
                    <div className="space-y-2.5 font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Age Verification Guard</span>
                        <span className="text-[#10B981] font-bold">18+ / 21+ ACTIVE</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Crate Break Ratio</span>
                        <span className="font-bold">1 Crate = 12 Bottles</span>
                      </div>
                      <div className="p-3 rounded-xl bg-[#111113] border border-[#27272A] flex justify-between items-center">
                        <span className="text-zinc-300">Variance Alert Logged</span>
                        <span className="text-[#E11D48] font-bold">PIN Audit Required</span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeVertical === 'hardware' && (
                <>
                  <article className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col justify-center space-y-5">
                    <h3 className="text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Hardware, Timber &amp; Building Supply
                    </h3>
                    <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Sell exact decimal quantities in meters, kilograms, or sheets.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Track paid yard stock across partial contractor truck pickups.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Merge signed waybills into one invoice with WHT retention.</span>
                      </li>
                    </ul>
                  </article>
                  <div className="lg:col-span-5 rounded-2xl bg-white text-[#09090B] border border-[#E4E4E7] p-6 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-500">
                        YARD PICKUP &amp; WAYBILL BUNDLE
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#2563EB]">
                        3 WAYBILLS MERGED
                      </span>
                    </div>
                    <div className="space-y-2.5 font-mono text-xs">
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Armored Cable 16mm</span>
                        <span className="font-bold">42.5 meters</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-600">Paid Cement Held at Yard</span>
                        <span className="font-bold text-[#2563EB]">180 / 300 bags picked</span>
                      </div>
                      <div className="pt-2 border-t border-[#E4E4E7] flex justify-between">
                        <span className="text-zinc-600">Retention Holdback (5%)</span>
                        <span className="font-bold tabular-nums">
                          -{convertDemoAmount(410, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activeVertical === 'pharmacy' && (
                <>
                  <article className="lg:col-span-7 bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 sm:p-8 flex flex-col justify-center space-y-5">
                    <h3 className="text-xl font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Pharmacy &amp; Electronics / Gadgets
                    </h3>
                    <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Track medicine batch expiry dates and FIFO shelf rotation.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Capture phone IMEI numbers and warranty terms at checkout.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>Block expired stock and print verified warranty claim receipts.</span>
                      </li>
                    </ul>
                  </article>
                  <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-col justify-between space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
                      <span className="font-mono text-[11px] font-bold uppercase text-zinc-500">
                        FEFO BATCH &amp; IMEI REGISTRY
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#10B981]">
                        TRACEABLE UNIT
                      </span>
                    </div>
                    <div className="space-y-2.5 font-mono text-xs">
                      <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="flex justify-between font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          <span>Amoxicillin 500mg Pack</span>
                          <span className="text-[#10B981]">FEFO #B-19</span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          Exp: Nov 2027 · Earliest batch sold first
                        </div>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Smartphone IMEI Locked</span>
                        <span className="font-bold text-[#2563EB]">35890112049921</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-500">Manufacturer Warranty</span>
                        <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          12 Months Printed
                        </span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Additional Industries Strip */}
            <div className="px-5 py-4 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
              <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                Also configured out-of-the-box for:
              </span>
              <span>Supermarkets &amp; Grocery</span>
              <span aria-hidden="true">·</span>
              <span>Auto Parts &amp; Spares</span>
              <span aria-hidden="true">·</span>
              <span>Fashion &amp; Boutiques</span>
              <span aria-hidden="true">·</span>
              <span>General Retail &amp; Trade</span>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 4. UNIFIED PLATFORM ARCHITECTURE (8-MODULE SCANNABLE BENTO GRID)  */}
        {/* ================================================================= */}
        <section
          id="platform"
          aria-labelledby="platform-heading"
          className="border-t border-[#E4E4E7] dark:border-[#27272A] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <div className="font-mono text-xs font-semibold text-[#2563EB]">
                  UNIFIED PLATFORM ARCHITECTURE
                </div>
                <h2
                  id="platform-heading"
                  className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]"
                >
                  Eight integrated modules running on one ledger.
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-sm">
                Every sale, stock move, payroll payout, and expense posts live without manual sync.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Module 01 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">01</span>
                    <ShoppingCart className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Offline-First POS Register
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Checkout offline, split tenders, and reconcile bound cashier terminals automatically.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Barcode / IMEI
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Split Pay
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Shift Audits
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">Shift #108 · POS #03</span>
                  <span className="text-[#10B981] font-bold shrink-0">
                    Variance: {formatCurrencyInteger(0, currency)}
                  </span>
                </div>
              </article>

              {/* Module 02 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">02</span>
                    <Package className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    FIFO Inventory &amp; Suppliers
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Allocate landed costs, deduct kits, and catch shrinkage via blind counts.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Landed Cost
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Product Kits
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Blind Count
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">Lot #PO-92</span>
                  <span className="text-[#09090B] dark:text-[#FAFAFA] font-bold shrink-0">
                    Stock: 48 → 44
                  </span>
                </div>
              </article>

              {/* Module 03 */}
              <article
                id="b2b-invoicing"
                className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#2563EB]">03</span>
                    <FileText className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    B2B Invoices &amp; Quotes
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Convert quotes to milestone schedules, consolidated waybills, and hosted pay links.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      50/30/20 Billing
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      WHT &amp; Retention
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      IRN / UBL
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">INV-0194 · Pay Link</span>
                  <span className="text-[#2563EB] font-bold shrink-0 tabular-nums">
                    {convertDemoAmount(6660, currency)}
                  </span>
                </div>
              </article>

              {/* Module 04 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">04</span>
                    <BarChart3 className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Real-Time Sales &amp; Profit Analytics
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Monitor live branch revenue, FIFO margins, and tender splits anywhere.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Branch P&amp;L
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Tender Splits
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      1-Tap Digest
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">True Net Margin</span>
                  <span className="text-[#10B981] font-bold shrink-0 tabular-nums">
                    28.4% · {convertDemoAmount(4280, currency)}
                  </span>
                </div>
              </article>

              {/* Module 05 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">05</span>
                    <Landmark className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Audit-Ready Bookkeeping &amp; Expenses
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Parse receipt expenses, reconcile POS fees, and export books instantly.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Expense Inbox
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      POS Fee Audit
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Audit Tray
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">Accountant Link</span>
                  <span className="text-[#2563EB] font-bold shrink-0">Xero / QuickBooks</span>
                </div>
              </article>

              {/* Module 06 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">06</span>
                    <Users className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Multi-Branch, Staff &amp; HR/Payroll
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Isolate branch stock and cash with PIN roles, attendance, and payroll.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Branch Sync
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      PIN Permissions
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      HR &amp; Payroll
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">3 Branches Active</span>
                  <span className="text-[#10B981] font-bold shrink-0">14 Staff Paid</span>
                </div>
              </article>

              {/* Module 07 */}
              <article className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">07</span>
                    <Printer className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Counter Hardware &amp; Receipts
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Pair thermal printers, RJ-11 cash drawers, and scanners in seconds.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      58/80mm ESC/POS
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      RJ-11 Drawer
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      USB / BT Scan
                    </span>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2">
                  <span className="text-zinc-500 truncate">USB / LAN Printer</span>
                  <span className="text-[#10B981] font-bold shrink-0">Online · Ready</span>
                </div>
              </article>

              {/* Module 08 */}
              <article
                data-testid="platform-pillar-retention"
                className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-zinc-500">08</span>
                    <Gift className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Campaigns, Gift Cards &amp; VIP Loyalty
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Auto-apply BOGO promos, reload gift cards, and reward VIP tiers.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      BOGO Promos
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Gift Cards
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      VIP Pricing
                    </span>
                  </div>
                </div>
                <div
                  data-testid="pillar-5-retention-preview"
                  className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] font-mono text-[11px] flex items-center justify-between gap-2"
                >
                  <span className="text-zinc-500 truncate">VIP · MBT-GC-4092</span>
                  <span className="text-[#2563EB] font-bold shrink-0 tabular-nums">
                    {convertDemoBalance(45, currency)}
                  </span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 4B. BUILT-IN CUSTOMER RETENTION & PROMOTIONS (#retention)         */}
        {/* ================================================================= */}
        <section
          id="retention"
          data-testid="landing-retention-section"
          aria-labelledby="retention-heading"
          className="border-t border-[#E4E4E7] dark:border-[#27272A] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-3xl space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <span
                  className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"
                  aria-hidden="true"
                />
                <span>Built-In Growth &amp; Repeat-Buyer Engine</span>
              </div>
              <h2
                id="retention-heading"
                className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]"
              >
                Turn walk-ins into repeat regulars—without extra plugins.
              </h2>
              <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                Auto-apply counter promos, sell gift cards, and reward VIP tiers natively.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {/* Card 1 — Automated Promotional Campaigns */}
              <article
                data-testid="retention-card-campaigns"
                className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-zinc-500">01 · CAMPAIGNS</span>
                    <span className="text-[#10B981] font-bold">Auto-Apply</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Smart Campaigns (BOGO &amp; Bundles)
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Schedule happy hours, BOGO deals, and spend rewards directly at checkout.
                  </p>
                </div>

                <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A] font-mono text-[11px]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#10B981]/10 border border-[#10B981]/25 text-[10px] font-bold text-[#10B981] shrink-0">
                      ACTIVE CAMPAIGN
                    </span>
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA] truncate">
                      Weekend Crate Deal
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 space-y-1">
                    <div className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      Buy 2 Crates → Get 1 Bottle Free
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                      Auto-Applied at Counter
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
                    <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      48 Redemptions
                    </span>
                    <span className="text-[#10B981] font-bold">Margin Protected</span>
                  </div>
                </div>
              </article>

              {/* Card 2 — Sellable & Reloadable Gift Cards */}
              <article
                data-testid="retention-card-gift-cards"
                className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-zinc-500">02 · GIFT CARDS</span>
                    <span className="text-[#2563EB] font-bold">Custom Prefix</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Digital &amp; Printed Gift Cards
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Issue, reload, and redeem store gift cards across every branch counter.
                  </p>
                </div>

                {/* Black-on-White crisp card preview */}
                <div
                  data-testid="retention-gift-card-preview"
                  className="rounded-xl bg-white text-[#09090B] border border-[#E4E4E7] divide-y divide-[#E4E4E7] font-mono text-[11px]"
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#10B981]">GIFT CARD · ACTIVE</span>
                    <span className="font-bold text-[#09090B]">MBT-GC-8841</span>
                  </div>
                  <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                    <span className="text-zinc-500">Available Balance:</span>
                    <span className="text-sm font-extrabold text-[#09090B] tabular-nums">
                      {convertDemoBalance(50, currency)}
                    </span>
                  </div>
                  <div className="px-3.5 py-2 text-[10px] font-semibold text-zinc-600">
                    Reloadable · Multi-Branch Valid
                  </div>
                </div>
              </article>

              {/* Card 3 — Customizable Loyalty & VIP Tiers */}
              <article
                data-testid="retention-card-loyalty"
                className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-6 flex flex-col justify-between space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="font-bold text-zinc-500">03 · LOYALTY</span>
                    <span className="text-[#2563EB] font-bold">VIP Tiers</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Loyalty Points &amp; VIP Tiers
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Award points per receipt and unlock automatic VIP pricing at checkout.
                  </p>
                </div>

                <div className="rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A] font-mono text-[11px]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#2563EB] text-[10px] font-bold text-white shrink-0">
                      VIP TIER
                    </span>
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA] truncate">
                      Chinedu A.
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                      1,450 pts
                    </span>
                    <span className="text-[#2563EB] font-semibold text-right">
                      5% Automatic Member Discount
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 text-[10px] font-semibold text-[#10B981]">
                    1-Tap Redeem at POS Checkout
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 5. ECOSYSTEM BANNER: MBITE STOREFRONT & AI ESCROW                 */}
        {/* ================================================================= */}
        <section
          id="escrow"
          aria-labelledby="escrow-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 pb-16"
        >
          <div className="rounded-2xl bg-[#09090B] dark:bg-[#111113] text-[#FAFAFA] border border-[#27272A] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                <span className="text-[#10B981] font-bold">MBITE STOREFRONT &amp; AI ESCROW</span>
                <span className="text-zinc-600">·</span>
                <span className="text-zinc-300">1-Click MbiteOS Stock Sync</span>
              </div>
              <h2
                id="escrow-heading"
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]"
              >
                Selling on WhatsApp, Instagram, or across borders?
              </h2>
              <p className="text-sm sm:text-base text-zinc-300 max-w-2xl">
                Turn social buyers into protected escrow orders that sync live with MbiteOS.
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                <span className="px-3 py-1 rounded-lg bg-[#111113] border border-[#27272A] text-white">
                  60-Second Escrow Payment Links
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#111113] border border-[#27272A] text-white">
                  4-Digit Delivery PIN
                </span>
                <span className="px-3 py-1 rounded-lg bg-[#111113] border border-[#27272A] text-[#10B981]">
                  1-Click MbiteOS Stock Sync
                </span>
              </div>
            </div>

            <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col items-stretch lg:items-end justify-center gap-3">
              <a
                href={externalStorefrontUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="landing-escrow-cta"
                onClick={handleOpenStorefrontClick}
                className="px-5 py-3.5 rounded-xl bg-white text-[#09090B] text-sm font-bold hover:bg-zinc-100 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span>Explore Mbite Storefront</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <span className="text-xs text-zinc-400 font-mono text-center lg:text-right">
                Opens Mbite Storefront Standalone
              </span>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 6. GLOBAL-READY INFRASTRUCTURE STRIP                              */}
        {/* ================================================================= */}
        <section
          aria-labelledby="infrastructure-heading"
          className="border-y border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] py-12"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <h2 id="infrastructure-heading" className="sr-only">
              Global-ready infrastructure capabilities
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="space-y-1.5">
                <div className="font-mono text-xl font-extrabold text-[#09090B] dark:text-[#FAFAFA] tabular-nums">
                  195+ Countries &amp; 160+ Currencies
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Auto-configured VAT, GST, Sales Tax, paper sizes, and dial codes.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-mono text-xl font-extrabold text-[#09090B] dark:text-[#FAFAFA]">
                  5 Languages + Full RTL
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  English, Français, العربية, Español, and Português across receipts.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-mono text-xl font-extrabold text-[#10B981]">
                  100% Offline Counter Mode
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Scan and print through outages with duplicate-proof auto-sync.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="font-mono text-xl font-extrabold text-[#2563EB]">
                  Global &amp; Local Payment Rails
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Bank transfers, Paystack, Monnify, M-Pesa, and Stripe Terminal.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 7. AEO DIRECT-ANSWER COMPARISON TABLE (#compare)                  */}
        {/* ================================================================= */}
        <section
          id="compare"
          aria-labelledby="compare-heading"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-8"
        >
          <div className="max-w-3xl space-y-2.5">
            <h2
              id="compare-heading"
              className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]"
            >
              How does MbiteOS compare to standard POS and accounting apps?
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              One unified ledger replacing disconnected POS registers, spreadsheets, and billing software.
            </p>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900/70">
                    <th className="py-3.5 px-4 sm:px-6 font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Operational Capability
                    </th>
                    <th className="py-3.5 px-4 sm:px-6 font-bold text-[#2563EB]">
                      MbiteOS (Unified TradeOS)
                    </th>
                    <th className="py-3.5 px-4 sm:px-6 font-semibold text-zinc-600 dark:text-zinc-400">
                      Basic Retail POS Apps
                    </th>
                    <th className="py-3.5 px-4 sm:px-6 font-semibold text-zinc-600 dark:text-zinc-400">
                      Standalone Invoicing / Accounting
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr
                      key={row.capability}
                      className="hover:bg-[#F7F7F5]/60 dark:hover:bg-zinc-900/40"
                    >
                      <td className="py-3.5 px-4 sm:px-6 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        {row.capability}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                        <span className="inline-flex items-center gap-1.5">
                          <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span>{row.mbite}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-zinc-600 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Minus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span>{row.basicPos}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-zinc-600 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Minus className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                          <span>{row.accounting}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 8. GLOBAL PRICING LADDER (#pricing — DYNAMIC CURRENCY SWITCHER)   */}
        {/* ================================================================= */}
        <section
          id="pricing"
          aria-labelledby="pricing-heading"
          className="border-t border-[#E4E4E7] dark:border-[#27272A] py-16 sm:py-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-xl space-y-2">
                <div className="font-mono text-xs font-semibold text-[#2563EB]">
                  TRANSPARENT GLOBAL PRICING
                </div>
                <h2
                  id="pricing-heading"
                  className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA]"
                >
                  Start free for {platformBillingConfig.trialPolicy.trialDays} days. Scale as your
                  branches grow.
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Region / Currency Toggle: Nigeria (NGN ₦) vs International (USD $ · USDT / USDC) */}
                <div
                  role="group"
                  aria-label="Billing region and currency"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A]"
                >
                  <button
                    type="button"
                    data-testid="pricing-currency-NGN"
                    onClick={() => handleCurrencyChange('NGN', 'pricing_section')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      currency === 'NGN'
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    Nigeria (NGN ₦)
                  </button>
                  <button
                    type="button"
                    data-testid="pricing-currency-USD"
                    onClick={() => handleCurrencyChange('USD', 'pricing_section')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      currency !== 'NGN'
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-[#FAFAFA]'
                    }`}
                  >
                    International (USD $ · USDT / USDC)
                  </button>
                </div>

                {/* Monthly / Annual Toggle */}
                <div
                  role="group"
                  aria-label="Billing interval"
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A]"
                >
                  <button
                    type="button"
                    data-testid="pricing-billing-monthly"
                    onClick={() => {
                      setBillingCycle('monthly');
                      trackEvent('pricing_billing_toggle', { cycle: 'monthly', currency });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      billingCycle === 'monthly'
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    data-testid="pricing-billing-annual"
                    onClick={() => {
                      setBillingCycle('annual');
                      trackEvent('pricing_billing_toggle', { cycle: 'annual', currency });
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      billingCycle === 'annual'
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                        : 'text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    Annual (Save 20%)
                  </button>
                </div>
              </div>
            </div>

            {/* 3 Commercial Pricing Cards (Synced Live from Super Admin) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {platformBillingConfig.plans.map((plan) => {
                const isNigeria = currency === 'NGN';
                const displayCurrency: LandingCurrency = isNigeria ? 'NGN' : 'USD';
                const effectivePrice = isNigeria
                  ? billingCycle === 'annual'
                    ? getAnnualMonthlyEquivalent(plan.annualPriceNgn)
                    : plan.monthlyPriceNgn
                  : billingCycle === 'annual'
                  ? getAnnualMonthlyEquivalent(plan.annualPriceUsd)
                  : plan.monthlyPriceUsd;
                const annualTotal = isNigeria ? plan.annualPriceNgn : plan.annualPriceUsd;
                const liveFeatures = buildPlatformPlanFeatureBullets(plan);

                return (
                  <article
                    key={plan.id}
                    data-testid={`pricing-card-${plan.id}`}
                    className={`rounded-2xl bg-white dark:bg-[#111113] p-6 sm:p-8 flex flex-col justify-between space-y-6 border ${
                      plan.isRecommended
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                        : 'border-[#E4E4E7] dark:border-[#27272A]'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
                          {plan.name}
                        </h3>
                        {plan.isRecommended && (
                          <span className="font-mono text-[11px] font-bold text-[#2563EB] whitespace-nowrap">
                            Recommended
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {plan.description}
                      </p>

                      <div className="pt-2 pb-4 border-b border-[#E4E4E7] dark:border-[#27272A]">
                        <div className="flex items-baseline gap-1.5">
                          <span
                            data-testid={`pricing-amount-${plan.id}`}
                            className="font-mono text-3xl sm:text-4xl font-extrabold text-[#09090B] dark:text-[#FAFAFA] tabular-nums"
                          >
                            {formatCurrencyInteger(effectivePrice, displayCurrency)}
                          </span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            / month
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                          {billingCycle === 'annual'
                            ? `Billed ${formatCurrencyInteger(annualTotal, displayCurrency)} annually · Save 20%`
                            : 'Billed monthly · Switch or cancel anytime'}
                        </div>
                      </div>

                      <ul className="space-y-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
                        {liveFeatures.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2 pt-2">
                      <button
                        type="button"
                        data-testid={`pricing-cta-${plan.id}`}
                        onClick={() => handleStartTrial(`pricing_${plan.id}`, plan.id)}
                        className={`w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          plan.isRecommended
                            ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] hover:opacity-90'
                            : 'bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#2563EB]'
                        }`}
                      >
                        <span>
                          Start {platformBillingConfig.trialPolicy.trialDays}-Day Free Trial
                        </span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400">
                        {platformBillingConfig.trialPolicy.requireCardUpfront
                          ? `${platformBillingConfig.trialPolicy.trialDays}-day free trial · Cancel anytime`
                          : `${platformBillingConfig.trialPolicy.trialDays}-day free trial, no credit card required`}
                      </p>
                      {!isNigeria && platformBillingConfig.acceptStablecoinsInternationally && (
                        <p className="text-[11px] text-center font-medium text-[#2563EB] dark:text-[#60A5FA]">
                          Pay seamlessly with USD Card, USDT, or USDC
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="text-center pt-2">
              <button
                type="button"
                data-testid="pricing-support-link"
                onClick={() => openLandingSupport('open')}
                className="text-xs sm:text-sm font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Need help choosing a plan? Talk to Support →
              </button>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 9. AEO QUESTION-FORMATTED FAQ BLOCK (9 QUESTIONS) & FINAL CTA     */}
        {/* ================================================================= */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="border-t border-[#E4E4E7] dark:border-[#27272A] py-16 sm:py-24"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-2">
              <div className="font-mono text-xs font-semibold text-[#2563EB]">
                FREQUENTLY ASKED QUESTIONS
              </div>
              <h2
                id="faq-heading"
                className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA]"
              >
                Direct answers about MbiteOS
              </h2>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
              {FAQ_ITEMS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id}>
                    <button
                      type="button"
                      data-testid={`faq-toggle-${item.id}`}
                      aria-expanded={isOpen}
                      aria-controls={`faq-panel-${item.id}`}
                      onClick={() => {
                        const nextOpen = isOpen ? null : item.id;
                        setOpenFaqId(nextOpen);
                        if (nextOpen) {
                          trackEvent('faq_expand', { faq_id: item.id, question: item.question });
                        }
                      }}
                      className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB]"
                    >
                      <span className="text-sm sm:text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                          isOpen ? 'rotate-180 text-[#2563EB]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        id={`faq-panel-${item.id}`}
                        className="px-5 sm:px-6 pb-5 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed"
                      >
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Final Conversion Card */}
            <div className="rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] p-8 sm:p-10 text-center space-y-5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA] [text-wrap:balance]">
                Set up your country, industry, and workspace in under 3 minutes.
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto">
                Start with Full TradeOS, B2B Invoicing &amp; Trade Only, or Counter POS—and switch
                modes anytime with zero data loss.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  data-testid="landing-final-trial-btn"
                  onClick={() => handleStartTrial('final_cta')}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-sm font-bold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Start Your {platformBillingConfig.trialPolicy.trialDays}-Day Free Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSignIn('final_cta')}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] text-sm font-semibold text-[#09090B] dark:text-[#FAFAFA] hover:border-[#2563EB] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* =================================================================== */}
      {/* 10. CLEAN 4-COLUMN PRODUCTION FOOTER                                */}
      {/* =================================================================== */}
      <footer className="border-t border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          {/* Brand Column */}
          <div className="space-y-3">
            <a href="#top" className="inline-flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] font-mono text-xs font-extrabold flex items-center justify-center">
                M.
              </span>
              <span className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">MbiteOS</span>
            </a>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              The offline-first TradeOS unifying counter POS, FIFO inventory, bank reconciliation,
              and B2B invoicing for modern commerce.
            </p>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#10B981]">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Works Offline (PWA)</span>
            </div>
            <p className="text-zinc-500 dark:text-zinc-500 pt-1">
              © 2026 MbiteOS. All rights reserved.
            </p>
          </div>

          {/* Product Column */}
          <div className="space-y-3">
            <h3 className="font-bold text-[#09090B] dark:text-[#FAFAFA] text-xs">Product</h3>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <a href="#product-walkthrough" className="hover:text-[#09090B] dark:hover:text-white">
                  30s Product Tour
                </a>
              </li>
              <li>
                <a href="#industries" className="hover:text-[#09090B] dark:hover:text-white">
                  Industries
                </a>
              </li>
              <li>
                <a href="#platform" className="hover:text-[#09090B] dark:hover:text-white">
                  Core Platform
                </a>
              </li>
              <li>
                <a href="#retention" className="hover:text-[#09090B] dark:hover:text-white">
                  Retention &amp; Loyalty
                </a>
              </li>
              <li>
                <a href="#b2b-invoicing" className="hover:text-[#09090B] dark:hover:text-white">
                  B2B Invoicing
                </a>
              </li>
              <li>
                <a href="#compare" className="hover:text-[#09090B] dark:hover:text-white">
                  Compare
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-[#09090B] dark:hover:text-white">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#escrow" className="hover:text-[#09090B] dark:hover:text-white">
                  Mbite Storefront Escrow
                </a>
              </li>
            </ul>
          </div>

          {/* Workspace Column */}
          <div className="space-y-3">
            <h3 className="font-bold text-[#09090B] dark:text-[#FAFAFA] text-xs">Workspace</h3>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <button
                  type="button"
                  onClick={() => handleStartTrial('footer')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Start Free Trial
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleSignIn('footer')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Sign In
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => handleExploreLiveWorkspace('footer')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Explore Live Workspace
                </button>
              </li>
              <li>
                <a
                  href={externalStorefrontUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="footer-external-storefront-link"
                  className="hover:text-[#09090B] dark:hover:text-white inline-flex items-center gap-1"
                >
                  <span>Mbite Storefront ↗</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Legal, Support & Privacy Column */}
          <div className="space-y-3">
            <h3 className="font-bold text-[#09090B] dark:text-[#FAFAFA] text-xs">
              Support &amp; Legal
            </h3>
            <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
              <li>
                <button
                  type="button"
                  data-testid="footer-support-center-btn"
                  onClick={() => openLandingSupport('open')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Support Center
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="footer-submit-ticket-btn"
                  onClick={() => openLandingSupport('open')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Submit a Ticket
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="footer-track-ticket-btn"
                  onClick={() => openLandingSupport('track')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Track Ticket Status
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="footer-terms-btn"
                  onClick={() => setLegalModal('terms')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="footer-privacy-btn"
                  onClick={() => setLegalModal('privacy')}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  data-testid="footer-analytics-prefs-btn"
                  onClick={() => setConsentPillOpen(true)}
                  className="hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                >
                  Analytics Preferences
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Ecosystem & Community Footer Strip */}
        <div className="border-t border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 text-xs text-[#4B5563] dark:text-zinc-400">
              <span className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                Part of the Mbite Ecosystem
              </span>
              <span className="hidden sm:inline text-[#D1D5DB] dark:text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-[11px]">
                MbiteOS TradeOS &amp; Mbite Storefront Escrow
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#4B5563] dark:text-zinc-400">
                Community
              </span>
              <MbiteSocialLinks
                location="landing_footer"
                onSocialClick={(network) =>
                  trackEvent('social_link_click', {
                    network,
                    location: 'landing_footer',
                  })
                }
              />
            </div>
          </div>
        </div>
      </footer>

      {/* =================================================================== */}
      {/* LEGAL MODALS (TERMS OF SERVICE & PRIVACY POLICY)                    */}
      {/* =================================================================== */}
      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegalModal(null);
          }}
        >
          <div
            data-testid={`landing-legal-modal-${legalModal}`}
            className="max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] shadow-2xl"
          >
            <div className="shrink-0 px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {legalModal === 'terms' ? (
                  <FileText className="w-4 h-4 text-[#2563EB]" />
                ) : (
                  <Shield className="w-4 h-4 text-[#10B981]" />
                )}
                <h2 className="text-sm font-bold">
                  {legalModal === 'terms' ? 'MbiteOS Terms of Service' : 'MbiteOS Privacy Policy'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close legal modal"
                onClick={() => setLegalModal(null)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {legalModal === 'terms' ? (
                <>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    1. Workspace Ownership &amp; {platformBillingConfig.trialPolicy.trialDays}-Day Trial
                  </p>
                  <p>
                    Every new MbiteOS account includes a {platformBillingConfig.trialPolicy.trialDays}-day free trial with full access to
                    counter checkout, FIFO inventory, B2B invoicing, and bookkeeping tools. You
                    retain full ownership of all customer records, receipts, invoices, and ledgers
                    entered into your business workspace.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    2. Roles, Approvals &amp; Local Tax Compliance
                  </p>
                  <p>
                    Business owners control staff role permissions, 4-digit manager approval PINs,
                    and regional tax or withholding configurations. Always review local tax rates
                    and statutory invoicing requirements with your qualified accountant.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    3. Subscriptions &amp; Cancellation
                  </p>
                  <p>
                    Plans may be upgraded, switched between monthly and annual billing, or canceled
                    at any time from Plan &amp; Billing without hidden fees or lock-in.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    1. Bank-Grade Data Isolation
                  </p>
                  <p>
                    Every business workspace on MbiteOS is strictly isolated across inventory,
                    customer records, shift cash reports, invoices, and bank reconciliation data.
                    Other businesses on MbiteOS can never view or access your records.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    2. Privacy-Safe Analytics (No Ad Tracking)
                  </p>
                  <p>
                    Marketing analytics stay off by default until you explicitly opt in. Even when
                    accepted, MbiteOS never enables advertising cookies, cross-site ad tracking, or
                    ad personalization. You can update your preference anytime from the footer.
                  </p>
                  <p className="font-semibold text-[#09090B] dark:text-white">
                    3. Customer Privacy &amp; Export Rights
                  </p>
                  <p>
                    You can export your complete product catalog, customer statements, invoices, and
                    accounting reports at any time, and anonymize individual customer records inside
                    Customers CRM to meet privacy regulations.
                  </p>
                </>
              )}
            </div>

            <div className="shrink-0 px-5 py-3 border-t border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-4 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MINIMALIST GA4 CONSENT MODE V2 PILL (BOTTOM-RIGHT)                  */}
      {/* =================================================================== */}
      {consentPillOpen && (
        <div
          role="region"
          aria-label="Analytics consent preferences"
          data-testid="ga4-consent-pill"
          className="fixed bottom-4 right-4 z-40 max-w-sm w-[calc(100%-2rem)] rounded-2xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] shadow-xl p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
              We use privacy-safe analytics to improve MbiteOS. No ad tracking.
              {consentChoice && (
                <span className="block font-mono text-[10px] text-zinc-500 mt-1">
                  Current preference: {consentChoice === 'granted' ? 'Accepted' : 'Declined'}
                </span>
              )}
            </p>
            <button
              type="button"
              aria-label="Dismiss analytics prompt"
              onClick={() => setConsentPillOpen(false)}
              className="p-1 text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              data-testid="ga4-consent-decline"
              onClick={() => handleConsentSelection('denied')}
              className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 cursor-pointer"
            >
              Decline
            </button>
            <button
              type="button"
              data-testid="ga4-consent-accept"
              onClick={() => handleConsentSelection('granted')}
              className="px-3 py-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Accept
            </button>
          </div>
        </div>
      )}
      {/* Homepage Support Hub Slide-Over Drawer */}
      <SupportHubDrawer
        isOpen={supportDrawerOpen}
        onClose={() => setSupportDrawerOpen(false)}
        mode="homepage"
        initialTab={supportDrawerTab}
      />
    </div>
  );
};
