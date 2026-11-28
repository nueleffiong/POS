import React, { useState, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  CreditCard,
  Building2,
  CheckCircle,
  Clock,
  Download,
  ShieldCheck,
  Zap,
  ArrowRight,
  Copy,
  ExternalLink,
  Sparkles,
  Printer,
  X,
  FileText,
  AlertCircle,
  Store,
  Lock,
} from 'lucide-react';
import { getCurrencySymbol } from '../utils/formatMoney';
import { SUBSCRIPTION_PLANS } from '../utils/billingAndSecurity';
import { SaaSInvoice, SubscriptionTier } from '../types/paysync';
import { isSubscriptionActiveOrTrial } from '../utils/routeAndTierGuardLogic';

export const SaaSBillingModule: React.FC = () => {
  const {
    subscription,
    updateSubscriptionState,
    subscriptionGuardBanner,
    setSubscriptionGuardBanner,
    saasInvoices,
    renewWithMonnifyTransfer,
    renewWithCard,
    currentTenant,
    currentUser,
    salesAgents,
    capturedReferralCode,
    setCapturedReferralCode,
    triggerReferralCommission,
    navigateTo,
    publishedPlans,
    formatAmount,
    activeCurrencyCode,
  } = usePaySync();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  const litePublished = publishedPlans?.find((p) => p.id === 'lite');
  const proPublished = publishedPlans?.find((p) => p.id === 'pro');
  const enterprisePublished = publishedPlans?.find((p) => p.id === 'enterprise');

  const litePrice = litePublished?.monthlyPriceNgn ?? 6500;
  const proPrice = proPublished?.monthlyPriceNgn ?? 15000;
  const enterprisePrice = enterprisePublished?.monthlyPriceNgn ?? 45000;

  const getTierMonthlyPrice = (tier: SubscriptionTier): number => {
    if (tier === 'Starter') return litePrice;
    if (tier === 'Growth') return proPrice;
    if (tier === 'Enterprise') return enterprisePrice;
    return 6500;
  };

  const [billingReferralCode, setBillingReferralCode] = useState(
    capturedReferralCode || 'AGENT-LEKKI-04'
  );
  const [lastTriggeredCommissionBanner, setLastTriggeredCommissionBanner] = useState<string | null>(
    null
  );

  // Renew / Upgrade Modal State
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  const [selectedTier, setSelectedTier] = useState<SubscriptionTier>(subscription.tier);
  const [paymentTab, setPaymentTab] = useState<'monnify_transfer' | 'opay_card'>('monnify_transfer');

  // Virtual Account Simulation
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(900); // 15 minutes
  const [transferSimulating, setTransferSimulating] = useState(false);

  // Card Checkout State
  const [cardNumber, setCardNumber] = useState('5399 8320 1928 4710');
  const [expiry, setExpiry] = useState('08/28');
  const [cvv, setCvv] = useState('883');
  const [cardholderName, setCardholderName] = useState(currentUser?.name || 'Chief Emeka Okafor');
  const [isCardProcessing, setIsCardProcessing] = useState(false);
  const [cardOtpModalOpen, setCardOtpModalOpen] = useState(false);
  const [cardOtp, setCardOtp] = useState('');
  const [cardOtpError, setCardOtpError] = useState<string | null>(null);

  // Invoice Receipt Modal
  const [viewingInvoice, setViewingInvoice] = useState<SaaSInvoice | null>(null);

  useEffect(() => {
    if (capturedReferralCode) {
      setBillingReferralCode(capturedReferralCode);
    }
  }, [capturedReferralCode]);

  const handleInstantPartnerCheckout = async (params: {
    planLabel: string;
    revenueType: 'month_1_saas' | 'csv_setup_fee';
    grossAmount: number;
  }) => {
    const code = (billingReferralCode || 'AGENT-LEKKI-04').trim().toUpperCase();
    setCapturedReferralCode(code);
    const comm = await triggerReferralCommission({
      referralCode: code,
      storeName: currentTenant.businessName,
      subscriptionTierLabel: params.planLabel,
      revenueType: params.revenueType,
      grossAmount: params.grossAmount,
    });
    if (comm) {
      setLastTriggeredCommissionBanner(
        `Commission Recorded: ${formatAmount(comm.commissionEarned)} (50% of ${formatAmount(params.grossAmount)}) credited to ${code} with status Pending 7-Day Hold.`
      );
    }
  };

  // Timer countdown
  useEffect(() => {
    if (!isRenewModalOpen) return;
    const interval = setInterval(() => {
      setTimerSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isRenewModalOpen]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleCopyAccount = () => {
    navigator.clipboard?.writeText('9021847192');
    setCopiedAccount(true);
    setTimeout(() => setCopiedAccount(false), 2500);
  };

  const handleSimulateTransferWebhook = () => {
    setTransferSimulating(true);
    setTimeout(() => {
      renewWithMonnifyTransfer(selectedTier);
      setTransferSimulating(false);
      setIsRenewModalOpen(false);
    }, 1200);
  };

  const handleInitiateCardPay = (e: React.FormEvent) => {
    e.preventDefault();
    setCardOtpModalOpen(true);
  };

  const handleConfirmCardOtp = () => {
    if (cardOtp !== '123456') {
      setCardOtpError('Invalid OTP code. Enter 123456 for this simulation.');
      return;
    }
    setCardOtpError(null);
    setIsCardProcessing(true);
    setTimeout(() => {
      renewWithCard(selectedTier, { cardNumber, expiry, cvv, cardholderName });
      setIsCardProcessing(false);
      setCardOtpModalOpen(false);
      setIsRenewModalOpen(false);
    }, 1200);
  };

  const daysRemaining = Math.max(
    0,
    Math.ceil((subscription.expiresAt - Date.now()) / (1000 * 60 * 60 * 24))
  );

  const isSubActive = isSubscriptionActiveOrTrial({
    status: subscription.status,
    expiresAt: subscription.expiresAt,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* ProtectedRoute Subscription Guard Banner */}
      {(subscriptionGuardBanner || !isSubActive) && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-wider text-amber-800">
                Subscription Route Guard Active
              </div>
              <p className="text-sm font-bold text-slate-900 mt-0.5">
                {subscriptionGuardBanner ||
                  'An active subscription or trial is required to unlock your branch dashboard and POS counter.'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Activate your 14-Day Free Trial or choose a plan below to restore full POS & branch access immediately.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                updateSubscriptionState({
                  tier: 'Growth',
                  status: 'trial',
                  monthlyPrice: 15000,
                  expiresAt: Date.now() + 14 * 24 * 60 * 60 * 1000,
                });
                setSubscriptionGuardBanner(null);
                navigateTo('/app/pos', 'cashier');
              }}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
            >
              Start 14-Day Free Trial
            </button>
            <button
              type="button"
              onClick={() => setIsRenewModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
            >
              Select Plan
            </button>
          </div>
        </div>
      )}

      {/* Top Banner */}
      <div className="bg-white p-5 rounded-2xl border border-[#E2E8F0] shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">SaaS Subscription & Billing</h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold border flex items-center gap-1 ${
                isSubActive
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSubActive ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                }`}
              />
              <span>
                {subscription.status === 'trial'
                  ? '14-Day Free Trial Active'
                  : isSubActive
                  ? 'Account Active'
                  : 'Subscription Expired — Locked'}
              </span>
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Manage your store's POS terminal licenses, Lite/Pro tier entitlements, and Monnify/OPay billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('/onboarding', 'onboarding')}
            className="px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            Launch Onboarding Wizard
          </button>
          <button
            type="button"
            onClick={() => setIsRenewModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md shadow-blue-500/20 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Renew or Upgrade Subscription</span>
          </button>
        </div>
      </div>

      {/* Tier & Route Guard Quick Switcher Bar */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs">
          <span className="font-bold text-slate-900">Tier & Guardrail Mode:</span>{' '}
          <span className="text-slate-500">
            Test Lite Plan restrictions (1 branch, 2 cashiers, 300 SKUs), Pro Multi-Vertical unlock, or Expired Route Guard redirect.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              updateSubscriptionState({
                tier: 'Starter',
                status: 'active',
                monthlyPrice: litePrice,
                branchesIncluded: litePublished?.maxBranchesAllowed ?? 1,
                terminalsIncluded: litePublished?.maxCashierLogins ?? 2,
                expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
              });
              setSubscriptionGuardBanner(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              subscription.tier === 'Starter' && isSubActive
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
            }`}
          >
            Lite Plan ({formatAmount(litePrice)}/mo)
          </button>
          <button
            type="button"
            onClick={() => {
              updateSubscriptionState({
                tier: 'Growth',
                status: 'active',
                monthlyPrice: proPrice,
                branchesIncluded: proPublished?.maxBranchesAllowed ?? 3,
                terminalsIncluded: proPublished?.maxCashierLogins ?? 10,
                expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
              });
              setSubscriptionGuardBanner(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              subscription.tier === 'Growth' && subscription.status === 'active' && isSubActive
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
            }`}
          >
            Pro Plan ({formatAmount(proPrice)}/mo)
          </button>
          <button
            type="button"
            onClick={() => {
              updateSubscriptionState({
                tier: 'Enterprise',
                status: 'active',
                monthlyPrice: enterprisePrice,
                branchesIncluded: enterprisePublished?.maxBranchesAllowed ?? 99,
                terminalsIncluded: enterprisePublished?.maxCashierLogins ?? 50,
                expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
              });
              setSubscriptionGuardBanner(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              subscription.tier === 'Enterprise' && isSubActive
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
            }`}
          >
            Enterprise ({formatAmount(enterprisePrice)}/mo)
          </button>
          <button
            type="button"
            onClick={() => {
              updateSubscriptionState({
                status: 'expired',
                expiresAt: Date.now() - 24 * 60 * 60 * 1000,
              });
              setSubscriptionGuardBanner(
                'An active subscription or trial is required to unlock your branch dashboard and POS counter.'
              );
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
              !isSubActive
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
            }`}
          >
            Simulate Unsubscribed / Expired
          </button>
        </div>
      </div>

      {/* Subscription Plan Status Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="md:col-span-2 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <div className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">
                Current Plan Tier
              </div>
              <h2 className="text-2xl font-black text-white mt-0.5">
                {SUBSCRIPTION_PLANS[subscription.tier].name}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-2xl font-mono tabular-nums font-black text-emerald-400">
                {formatAmount(subscription.monthlyPrice)}
              </div>
              <div className="text-[11px] text-slate-400">per month (Auto-reconciled)</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 my-6">
            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Renewal Status</div>
              <div className="text-base font-bold text-white mt-1 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>{daysRemaining} Days Left</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Expires on {new Date(subscription.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">POS Terminals Bound</div>
              <div className="text-base font-bold text-white mt-1">
                {subscription.terminalsIncluded} Terminals Allowed
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Connected Smart POS Hardware</div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-xl p-3">
              <div className="text-[11px] text-slate-400">Multi-Branch Outlets</div>
              <div className="text-base font-bold text-white mt-1">
                {subscription.branchesIncluded} Outlets Active
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Inter-Branch stock sync</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Includes 24/7 Payment Rail Redundancy & Verified Settlement Webhook Lock</span>
            </div>
            <button
              type="button"
              onClick={() => setIsRenewModalOpen(true)}
              className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer text-xs"
            >
              Extend for 30 Days →
            </button>
          </div>
        </div>

        {/* Quick Payment Channel Status Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Connected Billing Methods
          </h3>

          <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 text-xs space-y-1">
            <div className="font-bold text-blue-900 flex items-center justify-between">
              <span>Monnify Virtual Transfer</span>
              <span className="text-[10px] text-blue-700 font-normal">Primary Rail</span>
            </div>
            <p className="text-[11px] text-blue-800">
              Assigned Virtual Account: Moniepoint MFB • <strong>9021847192</strong>
            </p>
            <div className="text-[10px] text-blue-600 font-semibold pt-0.5">
              Automated 3-second webhook settlement
            </div>
          </div>

          <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs space-y-1">
            <div className="font-bold text-emerald-900 flex items-center justify-between">
              <span>OPay / Paystack Card Switch</span>
              <span className="text-[10px] text-emerald-700 font-normal">Backup Rail</span>
            </div>
            <p className="text-[11px] text-emerald-800">
              Mastercard ending in <strong>•••• 4710</strong> (Chief Emeka)
            </p>
            <div className="text-[10px] text-emerald-600 font-semibold pt-0.5">
              3D-Secure 2.0 OTP authentication active
            </div>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600">
            <strong>Need Enterprise custom invoice?</strong> Pay directly via corporate wire to MbiteOS Technologies CBN account.
          </div>
        </div>
      </div>

      {/* Partner Referral Code Attribution & Instant Commission Checkout */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div>
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600">
              Partner Referral Attribution • Subscription Billing
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Referred By Sales Agent / Partner Code & White-Glove Add-Ons
            </h3>
            <p className="text-xs text-slate-500">
              Entering an authorized field agent code automatically applies partner onboarding benefits and links your store to the assigned partner rep.
            </p>
          </div>
        </div>

        {lastTriggeredCommissionBanner && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 font-bold flex items-center justify-between gap-2">
            <span>{lastTriggeredCommissionBanner}</span>
            <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
              Pending 7-Day Hold
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Referral / Agent Code
            </label>
            <input
              type="text"
              aria-label="Billing Referral Agent Code"
              value={billingReferralCode}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setBillingReferralCode(v);
                setCapturedReferralCode(v);
              }}
              placeholder="AGENT-LEKKI-04"
              className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-slate-50 font-mono text-xs font-bold uppercase"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              handleInstantPartnerCheckout({
                planLabel: `Lite Plan (${formatAmount(litePrice)})`,
                revenueType: 'month_1_saas',
                grossAmount: litePrice,
              })
            }
            className="p-2.5 rounded-lg border border-[#E2E8F0] hover:border-blue-400 bg-slate-50 hover:bg-blue-50/40 text-left transition cursor-pointer"
          >
            <div className="text-xs font-bold text-slate-900">Pay Lite Plan ({formatAmount(litePrice)})</div>
            <div className="text-[11px] font-mono text-emerald-700 font-semibold">
              Triggers 50% ({formatAmount(litePrice * 0.5)}) Rep Commission
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              handleInstantPartnerCheckout({
                planLabel: `Pro Plan (${formatAmount(proPrice)})`,
                revenueType: 'month_1_saas',
                grossAmount: proPrice,
              })
            }
            className="p-2.5 rounded-lg border border-blue-300 bg-blue-50/60 hover:bg-blue-100/70 text-left transition cursor-pointer"
          >
            <div className="text-xs font-bold text-blue-950">Pay Pro Plan ({formatAmount(proPrice)})</div>
            <div className="text-[11px] font-mono text-blue-700 font-bold">
              Triggers 50% ({formatAmount(proPrice * 0.5)}) Rep Commission
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              handleInstantPartnerCheckout({
                planLabel: 'White-Glove CSV Setup Fee',
                revenueType: 'csv_setup_fee',
                grossAmount: 20000,
              })
            }
            className="p-2.5 rounded-lg border border-emerald-300 bg-emerald-50/60 hover:bg-emerald-100/70 text-left transition cursor-pointer"
          >
            <div className="text-xs font-bold text-emerald-950">
              Pay White-Glove CSV Setup ({formatAmount(20000)})
            </div>
            <div className="text-[11px] font-mono text-emerald-700 font-bold">
              Triggers 50% ({formatAmount(10000)}) Rep Commission
            </div>
          </button>
        </div>
      </div>

      {/* SaaS Billing History Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Subscription Invoices & Receipts</h3>
            <p className="text-xs text-slate-500">Official tax invoices and verified payment settlement records.</p>
          </div>
          <span className="text-xs font-bold text-slate-500">
            {saasInvoices.length} Invoices Recorded
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">Invoice ID</th>
                <th className="py-3 px-4">Billing Period</th>
                <th className="py-3 px-4">Plan Tier</th>
                <th className="py-3 px-4 text-right">Amount ({currencySymbol})</th>
                <th className="py-3 px-4">Payment Channel</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {saasInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {inv.billingPeriod}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {inv.planName}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-black text-slate-900 text-right tabular-nums">
                    {formatAmount(inv.amount)}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    <div className="font-semibold text-slate-800">{inv.paymentChannel}</div>
                    <div className="text-[10px] font-mono text-slate-400">{inv.reference}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle className="w-3 h-3 text-emerald-600" />
                      <span>Paid</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => setViewingInvoice(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-[11px] font-semibold transition cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>View Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* RENEW / UPGRADE SUBSCRIPTION MODAL */}
      {isRenewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold tracking-tight">
                  Renew or Upgrade MbiteOS Subscription
                </h3>
                <p className="text-xs text-slate-400">
                  Instant activation via Monnify Transfer or OPay/Paystack Card Switch
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRenewModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
              {/* Step 1: Tier Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  1. Select Subscription Tier
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['Starter', 'Growth', 'Enterprise'] as SubscriptionTier[]).map((tierKey) => {
                    const plan = SUBSCRIPTION_PLANS[tierKey];
                    const isSelected = selectedTier === tierKey;
                    return (
                      <div
                        key={tierKey}
                        onClick={() => setSelectedTier(tierKey)}
                        className={`p-3.5 rounded-xl border-2 transition-all cursor-pointer relative ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/60 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        {plan.popular && (
                          <span className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-600 text-white uppercase tracking-wider">
                            Most Popular
                          </span>
                        )}
                        <div className="font-bold text-slate-900 text-xs">{plan.name}</div>
                        <div className="text-sm font-mono font-black text-blue-600 tabular-nums mt-1">
                          {formatAmount(getTierMonthlyPrice(tierKey))}
                          <span className="text-[10px] text-slate-400 font-normal"> /mo</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-2 space-y-0.5">
                          <div>• {plan.terminalsIncluded} POS Terminal(s)</div>
                          <div>• {plan.branchesIncluded} Outlets / Branches</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Payment Rails Toggle */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  2. Choose Payment Method
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentTab('monnify_transfer')}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 transition cursor-pointer text-left ${
                      paymentTab === 'monnify_transfer'
                        ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs">Monnify Bank Transfer</div>
                      <div className="text-[10px] text-slate-500">Virtual Account (Instant)</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentTab('opay_card')}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 transition cursor-pointer text-left ${
                      paymentTab === 'opay_card'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-bold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs">OPay / Card Switch</div>
                      <div className="text-[10px] text-slate-500">Debit Card + OTP</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Step 3: Interactive Payment Body */}
              {paymentTab === 'monnify_transfer' ? (
                /* MONNIFY DYNAMIC VIRTUAL ACCOUNT */
                <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                    <div className="text-xs text-slate-600">
                      Transfer exact amount:{' '}
                      <strong className="text-slate-900 font-mono text-sm tabular-nums">
                        {formatAmount(SUBSCRIPTION_PLANS[selectedTier].monthlyPrice)}
                      </strong>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Expires in {formatTimer(timerSeconds)}</span>
                    </div>
                  </div>

                  {/* Virtual Account Card */}
                  <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-[10px] text-slate-400">Destination Bank</div>
                        <div className="font-bold text-slate-900 mt-0.5">Moniepoint Microfinance Bank</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Beneficiary Account Name</div>
                        <div className="font-bold text-slate-900 mt-0.5 truncate">
                          MbiteOS / {currentTenant.businessName}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-slate-400">Virtual Account Number</div>
                        <div className="font-mono text-xl font-black text-blue-700 tracking-wider">
                          9021847192
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition cursor-pointer border border-blue-200"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{copiedAccount ? 'Copied!' : 'Copy Account'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Simulator Button */}
                  <div className="pt-2">
                    <button
                      type="button"
                      disabled={transferSimulating}
                      onClick={handleSimulateTransferWebhook}
                      className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {transferSimulating
                          ? 'Listening to Settlement Webhook...'
                          : `[Demo] Simulate Subscription Transfer Webhook (${formatAmount(SUBSCRIPTION_PLANS[selectedTier].monthlyPrice)})`}
                      </span>
                    </button>
                    <p className="text-[10px] text-slate-500 text-center mt-1.5">
                      Simulates instant bank payment notification. Extends plan by 30 days automatically.
                    </p>
                  </div>
                </div>
              ) : (
                /* CARD PAYMENT GATEWAY */
                <form onSubmit={handleInitiateCardPay} className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200 text-xs">
                    <span className="text-slate-600">Total Card Charge:</span>
                    <span className="font-mono font-black text-emerald-700 text-sm tabular-nums">
                      {formatAmount(SUBSCRIPTION_PLANS[selectedTier].monthlyPrice)}
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Card Number
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value)}
                          placeholder="5399 •••• •••• ••••"
                          className="block w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                        <div className="absolute right-3 top-2.5 text-slate-400">
                          <CreditCard className="w-4 h-4" />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Expiry Date
                        </label>
                        <input
                          type="text"
                          value={expiry}
                          onChange={(e) => setExpiry(e.target.value)}
                          placeholder="MM/YY"
                          className="block w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          CVV / Security Code
                        </label>
                        <input
                          type="text"
                          maxLength={3}
                          value={cvv}
                          onChange={(e) => setCvv(e.target.value)}
                          placeholder="•••"
                          className="block w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Cardholder Name
                      </label>
                      <input
                        type="text"
                        value={cardholderName}
                        onChange={(e) => setCardholderName(e.target.value)}
                        placeholder="Name on card"
                        className="block w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:ring-2 focus:ring-emerald-500"
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Pay {formatAmount(SUBSCRIPTION_PLANS[selectedTier].monthlyPrice)} via Card Gateway</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CARD 3D-SECURE OTP MODAL */}
      {cardOtpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                  3D
                </div>
                <div className="text-xs font-bold text-slate-900">Card 3D-Secure 2.0</div>
              </div>
              <button
                type="button"
                onClick={() => setCardOtpModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-center">
              <p className="text-xs text-slate-600">
                A verification code has been sent to the cardholder's mobile device for <strong>{formatAmount(SUBSCRIPTION_PLANS[selectedTier].monthlyPrice)}</strong>.
              </p>
              <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-[11px] text-slate-700 font-mono">
                Simulation OTP Code: <strong>123456</strong>
              </div>
            </div>

            {cardOtpError && (
              <p className="text-xs text-rose-600 font-semibold text-center">{cardOtpError}</p>
            )}

            <div>
              <input
                type="text"
                maxLength={6}
                value={cardOtp}
                onChange={(e) => setCardOtp(e.target.value)}
                placeholder="123456"
                className="w-full text-center text-lg font-mono tracking-widest font-bold py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCardOtp('123456')}
                className="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Auto-Fill 123456
              </button>
              <button
                type="button"
                disabled={isCardProcessing}
                onClick={handleConfirmCardOtp}
                className="py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {isCardProcessing ? 'Authorizing...' : 'Confirm Charge'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW OFFICIAL TAX INVOICE / RECEIPT MODAL */}
      {viewingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400" />
                <h3 className="text-xs font-bold tracking-tight">Official Payment Receipt</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingInvoice(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Receipt Paper */}
            <div className="p-6 bg-[#FCFDFE] text-slate-800 space-y-4 font-mono text-xs border-b border-dashed border-slate-300">
              <div className="text-center space-y-1">
                <div className="font-black text-sm text-slate-900">MBITEOS TECHNOLOGIES LTD</div>
                <div className="text-[10px] text-slate-500">REG: 1982741 • SETTLEMENT GATEWAY ID: MB-GW-99</div>
                <div className="text-[10px] text-slate-500">Global Commerce Billing Desk</div>
                <div className="text-xs font-bold text-slate-900 pt-2 border-t border-slate-200">
                  SUBSCRIPTION SETTLEMENT VOUCHER
                </div>
              </div>

              <div className="space-y-1 text-[11px] pt-2 border-t border-dashed border-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice Number:</span>
                  <span className="font-bold">{viewingInvoice.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Date & Time:</span>
                  <span>{new Date(viewingInvoice.paidAt).toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Merchant Store:</span>
                  <span className="font-bold truncate max-w-[180px]">{viewingInvoice.merchantName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Billing Period:</span>
                  <span>{viewingInvoice.billingPeriod}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Rail:</span>
                  <span className="font-bold">{viewingInvoice.paymentChannel}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Switch Ref / RRN:</span>
                  <span className="text-[10px]">{viewingInvoice.reference}</span>
                </div>
              </div>

              <div className="py-2 border-t border-b border-dashed border-slate-200 flex justify-between items-center text-xs">
                <span className="font-bold">Total Paid (Tax Incl.):</span>
                <span className="font-black text-sm text-slate-900">{formatAmount(viewingInvoice.amount)}</span>
              </div>

              <div className="text-center pt-2 text-[10px] text-emerald-700 font-bold bg-emerald-50 p-2 rounded-lg border border-emerald-200 flex items-center justify-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                <span>SETTLED VIA VERIFIED PAYMENT GATEWAY</span>
              </div>
            </div>

            {/* Actions */}
            <div className="p-3 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingInvoice(null)}
                className="text-xs text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
