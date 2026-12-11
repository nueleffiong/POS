import React, { useMemo, useRef, useState, useEffect } from 'react';
import { triggerIsolatedDomPrint } from '../utils/printIsolation';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  AlertCircle,
  Globe,
  ShieldCheck,
  Wallet,
  X,
  Building2,
  Printer,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  PlatformPlanConfig,
  buildPlatformPlanFeatureBullets,
  getAnnualMonthlyEquivalent,
  getBlockExplorerTxUrl,
  resolveMerchantBillingRegion,
} from '../utils/platformBillingConfigLogic';
import { getTrialCountdownState } from '../utils/routeAndTierGuardLogic';
import { PaymentQrBox } from './PaymentQrBox';
import type { SaaSInvoice } from '../types/paysync';

export const SaaSBillingModule: React.FC = () => {
  const {
    subscription,
    subscriptionGuardBanner,
    setSubscriptionGuardBanner,
    saasInvoices,
    renewWithMonnifyTransfer,
    renewWithCard,
    currentTenant,
    activeBusiness,
    activeBusinessId,
    currentUser,
    platformBillingConfig,
    subscriptionPaymentQueue,
    submitSubscriptionPayment,
    navigateTo,
  } = usePaySync();

  const receiptPrintRef = useRef<HTMLDivElement | null>(null);
  const businessCountry = activeBusiness?.countryCode || 'NG';
  const billingRegion = resolveMerchantBillingRegion(businessCountry);
  const isNigeria = billingRegion === 'nigeria';

  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');

  // Upgrade / Renewal Modal State
  const [checkoutPlan, setCheckoutPlan] = useState<PlatformPlanConfig | null>(null);
  const [ngPaymentTab, setNgPaymentTab] = useState<'instant_gateway' | 'bank_transfer'>(
    platformBillingConfig.receivingPaymentConfig.nigeriaLocal.activeRail === 'bank_transfer'
      ? 'bank_transfer'
      : 'instant_gateway'
  );
  const [intlPaymentTab, setIntlPaymentTab] = useState<'usd_card' | 'stablecoin'>(
    platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled
      ? 'usd_card'
      : 'stablecoin'
  );

  const activeStablecoinWallets = useMemo(
    () =>
      platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets.filter(
        (w) => w.active
      ),
    [platformBillingConfig.receivingPaymentConfig.international.stablecoinWallets]
  );

  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    activeStablecoinWallets[0]?.id || ''
  );

  useEffect(() => {
    if (
      activeStablecoinWallets.length > 0 &&
      !activeStablecoinWallets.some((w) => w.id === selectedWalletId)
    ) {
      setSelectedWalletId(activeStablecoinWallets[0].id);
    }
  }, [activeStablecoinWallets, selectedWalletId]);

  const selectedWallet =
    activeStablecoinWallets.find((w) => w.id === selectedWalletId) || activeStablecoinWallets[0];

  // Form states
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [txHashInput, setTxHashInput] = useState('');
  const [bankRefInput, setBankRefInput] = useState('');
  const [senderContact, setSenderContact] = useState(currentUser?.email || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [isProcessingCard, setIsProcessingCard] = useState(false);

  // Receipt Print Modal
  const [activeReceiptInvoice, setActiveReceiptInvoice] = useState<SaaSInvoice | null>(null);

  const copyValue = (key: string, val: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const currentPlanConfig = useMemo(() => {
    return (
      platformBillingConfig.plans.find((p) => p.tierKey === subscription.tier) ||
      platformBillingConfig.plans[1]
    );
  }, [platformBillingConfig.plans, subscription.tier]);

  const mySubmissions = useMemo(() => {
    const bizName = (activeBusiness?.name || currentTenant.businessName || '').toLowerCase();
    return subscriptionPaymentQueue.filter(
      (s) =>
        s.businessId === activeBusinessId ||
        s.businessId === currentTenant.id ||
        s.businessName.toLowerCase() === bizName
    );
  }, [subscriptionPaymentQueue, activeBusinessId, activeBusiness?.name, currentTenant]);

  const openCheckoutForPlan = (plan: PlatformPlanConfig) => {
    setCheckoutPlan(plan);
    setTxHashInput('');
    setBankRefInput('');
    setFormError(null);
    if (isNigeria) {
      setNgPaymentTab(
        platformBillingConfig.receivingPaymentConfig.nigeriaLocal.activeRail === 'bank_transfer'
          ? 'bank_transfer'
          : 'instant_gateway'
      );
    } else {
      setIntlPaymentTab(
        platformBillingConfig.receivingPaymentConfig.international.usdCardEnabled
          ? 'usd_card'
          : 'stablecoin'
      );
    }
  };

  const checkoutAmount = useMemo(() => {
    if (!checkoutPlan) return 0;
    if (isNigeria) {
      return billingCycle === 'annual' ? checkoutPlan.annualPriceNgn : checkoutPlan.monthlyPriceNgn;
    }
    return billingCycle === 'annual' ? checkoutPlan.annualPriceUsd : checkoutPlan.monthlyPriceUsd;
  }, [checkoutPlan, isNigeria, billingCycle]);

  const trialState = useMemo(
    () =>
      getTrialCountdownState({
        status: subscription.status,
        expiresAt: subscription.expiresAt,
      }),
    [subscription.status, subscription.expiresAt]
  );

  const handleInstantGatewayCheckout = async () => {
    if (!checkoutPlan) return;
    setIsProcessingCard(true);
    const wasLocked = trialState.isExpired;
    try {
      const cardPayload = {
        cardNumber: '4242 4242 4242 4242',
        expiry: '12/29',
        cvv: '424',
        cardholderName: currentUser?.name || activeBusiness?.name || currentTenant.ownerName,
      };
      if (isNigeria) {
        const rail = platformBillingConfig.receivingPaymentConfig.nigeriaLocal.activeRail;
        if (rail === 'monnify') {
          renewWithMonnifyTransfer(checkoutPlan.tierKey, undefined, {
            billingCycle,
            customAmount: checkoutAmount,
          });
        } else {
          renewWithCard(checkoutPlan.tierKey, cardPayload, undefined, {
            billingCycle,
            customAmount: checkoutAmount,
          });
        }
      } else {
        renewWithCard(checkoutPlan.tierKey, cardPayload, undefined, {
          billingCycle,
          customAmount: checkoutAmount,
        });
      }
      setCheckoutPlan(null);
      if (wasLocked) {
        setTimeout(() => {
          navigateTo('/app/dashboard', 'owner');
        }, 120);
      }
    } finally {
      setIsProcessingCard(false);
    }
  };

  const handleSubmitProof = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutPlan) return;

    if (isNigeria) {
      const ref = bankRefInput.trim();
      if (ref.length < 6) {
        setFormError('Enter your bank transfer reference or session ID (at least 6 characters).');
        return;
      }
      submitSubscriptionPayment({
        planId: checkoutPlan.id,
        billingCycle,
        currency: 'NGN',
        amount: checkoutAmount,
        paymentRail: 'ngn_bank_transfer',
        txHashOrRef: ref,
        senderNameOrEmail: senderContact || currentUser?.email || 'owner@business.com',
      });
      setCheckoutPlan(null);
      return;
    }

    if (!selectedWallet) {
      setFormError('No active stablecoin receiving wallet is currently available.');
      return;
    }
    const cleanHash = txHashInput.trim();
    if (cleanHash.length < 12) {
      setFormError('Paste the full blockchain Transaction Hash (TxHash) to verify your payment.');
      return;
    }
    submitSubscriptionPayment({
      planId: checkoutPlan.id,
      billingCycle,
      currency: 'USD',
      amount: checkoutAmount,
      paymentRail: selectedWallet.asset === 'USDT' ? 'usdt_crypto' : 'usdc_crypto',
      stablecoinAsset: selectedWallet.asset,
      network: selectedWallet.network,
      walletAddressUsed: selectedWallet.walletAddress,
      txHashOrRef: cleanHash,
      senderNameOrEmail: senderContact || currentUser?.email || 'owner@business.com',
    });
    setCheckoutPlan(null);
  };

  const ngConfig = platformBillingConfig.receivingPaymentConfig.nigeriaLocal;
  const intlConfig = platformBillingConfig.receivingPaymentConfig.international;

  return (
    <div className="min-h-full bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Non-Dismissible Trial Expired Lockout Prompt Card OR Active 30-Day Trial Prompt */}
        {trialState.isExpired ? (
          <div
            role="alert"
            data-testid="billing-trial-expired-prompt"
            className="rounded-xl border border-[#E11D48]/35 bg-white dark:bg-[#111113] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#E11D48]">
                  30-DAY FREE TRIAL ENDED · WORKSPACE ACCESS BLOCKED
                </div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Complete subscription payment to unlock your store
                </h2>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] max-w-2xl">
                  Your 30-day free trial has expired. POS Register Terminal, Inventory, B2B Invoicing, and Bookkeeping remain locked until you complete payment for a plan below.
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="billing-unlock-pay-now-btn"
              onClick={() => openCheckoutForPlan(currentPlanConfig)}
              className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span>Make Payment &amp; Unlock</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : trialState.shouldShowTrialPromptBanner ? (
          <div
            data-testid="billing-active-trial-prompt"
            className="rounded-xl border border-[#2563EB]/25 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 text-xs">
              <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
              <div>
                <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  30-Day Free Trial Active · {trialState.daysRemaining} day{trialState.daysRemaining === 1 ? '' : 's'} remaining
                </span>
                <span className="text-[#52525B] dark:text-[#A1A1AA] block sm:inline sm:ml-2">
                  Complete payment before{' '}
                  <span className="font-mono font-semibold">
                    {new Date(subscription.expiresAt).toISOString().slice(0, 10)}
                  </span>{' '}
                  to keep uninterrupted POS &amp; workspace access.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openCheckoutForPlan(currentPlanConfig)}
              className="px-3.5 py-2 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer hover:opacity-90"
            >
              <span>Activate Plan &amp; Pay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          subscriptionGuardBanner && (
            <div className="rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/10 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[#E11D48]">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{subscriptionGuardBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setSubscriptionGuardBanner(null)}
                className="p-1 hover:opacity-75"
                aria-label="Dismiss notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )
        )}

        {/* Header & Region Badge */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#52525B] dark:text-[#A1A1AA]">
                <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
                {isNigeria
                  ? `Nigeria Billing (${businessCountry} · NGN ₦)`
                  : `International Billing (${businessCountry} · USD $ + USDT / USDC)`}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                  trialState.isExpired
                    ? 'border-[#E11D48]/30 bg-[#E11D48]/10 text-[#E11D48]'
                    : trialState.isTrial
                    ? 'border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB]'
                    : 'border-[#10B981]/30 bg-[#10B981]/10 text-[#047857] dark:text-[#34D399]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    trialState.isExpired
                      ? 'bg-[#E11D48]'
                      : trialState.isTrial
                      ? 'bg-[#2563EB]'
                      : 'bg-[#10B981]'
                  }`}
                />
                {trialState.isExpired
                  ? 'Expired · Payment Required'
                  : trialState.isTrial
                  ? `30-Day Trial · ${trialState.daysRemaining}d left`
                  : 'Active'}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
              Plan & Billing
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#52525B] dark:text-[#A1A1AA]">
              Manage your MbiteOS subscription, active workspace limits, and payment receipts for{' '}
              <strong>{activeBusiness?.name || currentTenant.businessName}</strong>.
            </p>
          </div>

          {/* Monthly / Annual Billing Toggle */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                billingCycle === 'monthly'
                  ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('annual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                billingCycle === 'annual'
                  ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                  : 'text-[#52525B] dark:text-[#A1A1AA]'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>

        {/* Active Subscription Overview Card */}
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Current Plan
            </div>
            <div className="mt-1 text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
              {currentPlanConfig.name}
            </div>
            <div className="mt-0.5 font-mono text-xs text-[#52525B] dark:text-[#A1A1AA]">
              {isNigeria
                ? `₦${currentPlanConfig.monthlyPriceNgn.toLocaleString('en-US')}/mo`
                : `$${currentPlanConfig.monthlyPriceUsd.toLocaleString('en-US')}/mo`}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Included Branches
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
              {currentPlanConfig.unlimitedBranches ? 'Unlimited' : currentPlanConfig.maxBranches}
            </div>
            <div className="mt-0.5 text-xs text-[#71717A]">Per workspace organization</div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
              Staff & Cashiers
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-[#09090B] dark:text-[#FAFAFA]">
              {currentPlanConfig.unlimitedCashiers ? 'Unlimited' : currentPlanConfig.maxCashiers}
            </div>
            <div className="mt-0.5 text-xs text-[#71717A]">
              {currentPlanConfig.unlimitedSkus
                ? 'Unlimited catalog SKUs'
                : `Up to ${currentPlanConfig.maxSkus.toLocaleString('en-US')} SKUs`}
            </div>
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                Next Renewal / Trial End
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                {subscription.expiresAt
                  ? new Date(subscription.expiresAt).toISOString().slice(0, 10)
                  : 'Active'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openCheckoutForPlan(currentPlanConfig)}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] px-3.5 py-2 text-xs font-semibold text-white dark:text-[#09090B] hover:opacity-90"
            >
              Renew Current Plan
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Pending / Recent Payment Proofs Banner */}
        {mySubmissions.length > 0 && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
              Submitted Payment Proofs
            </div>
            <div className="space-y-2">
              {mySubmissions.slice(0, 3).map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                      {sub.planName} ({sub.billingCycle})
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono font-bold">
                      {sub.currency === 'NGN'
                        ? `₦${sub.amount.toLocaleString('en-US')}`
                        : `$${sub.amount.toLocaleString('en-US')}`}
                    </span>{' '}
                    {sub.stablecoinAsset && sub.network && (
                      <span className="text-[#71717A]">
                        ({sub.stablecoinAsset} · {sub.network})
                      </span>
                    )}
                    <div className="font-mono text-[11px] text-[#71717A] mt-0.5 flex items-center gap-2 flex-wrap">
                      <span>Ref: {sub.txHashOrRef}</span>
                      {(sub.paymentRail === 'usdt_crypto' || sub.paymentRail === 'usdc_crypto') && (
                        <a
                          href={getBlockExplorerTxUrl(sub.network, sub.txHashOrRef)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[#2563EB] hover:underline"
                        >
                          Explorer
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {sub.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#2563EB]/30 bg-[#2563EB]/10 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB]">
                        <Clock className="w-3 h-3" />
                        Pending Verification
                      </span>
                    )}
                    {sub.status === 'verified' && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1 text-[11px] font-semibold text-[#047857] dark:text-[#34D399]">
                        <CheckCircle2 className="w-3 h-3" />
                        Verified & Active
                      </span>
                    )}
                    {sub.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#E11D48]/30 bg-[#E11D48]/10 px-2.5 py-1 text-[11px] font-semibold text-[#E11D48]">
                        <AlertCircle className="w-3 h-3" />
                        Rejected{sub.rejectionReason ? `: ${sub.rejectionReason}` : ''}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3 Commercial Plans Grid (Synced Live from Super Admin) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {platformBillingConfig.plans.map((plan) => {
            const isCurrent = plan.tierKey === subscription.tier;
            const monthlyEq = isNigeria
              ? billingCycle === 'annual'
                ? getAnnualMonthlyEquivalent(plan.annualPriceNgn)
                : plan.monthlyPriceNgn
              : billingCycle === 'annual'
              ? getAnnualMonthlyEquivalent(plan.annualPriceUsd)
              : plan.monthlyPriceUsd;
            const annualTotal = isNigeria ? plan.annualPriceNgn : plan.annualPriceUsd;
            const bullets = buildPlatformPlanFeatureBullets(plan);

            return (
              <div
                key={plan.id}
                className={`rounded-xl border bg-white dark:bg-[#111113] p-5 flex flex-col justify-between space-y-5 ${
                  plan.isRecommended
                    ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                    : 'border-[#E4E4E7] dark:border-[#27272A]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      {plan.name}
                    </h2>
                    {plan.isRecommended && (
                      <span className="font-mono text-[11px] font-bold text-[#2563EB]">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">{plan.description}</p>

                  <div className="pt-2 pb-3 border-b border-[#E4E4E7] dark:border-[#27272A]">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-extrabold text-[#09090B] dark:text-[#FAFAFA]">
                        {isNigeria
                          ? `₦${monthlyEq.toLocaleString('en-US')}`
                          : `$${monthlyEq.toLocaleString('en-US')}`}
                      </span>
                      <span className="text-xs text-[#71717A]">/ month</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#71717A]">
                      {billingCycle === 'annual'
                        ? `Billed ${
                            isNigeria
                              ? `₦${annualTotal.toLocaleString('en-US')}`
                              : `$${annualTotal.toLocaleString('en-US')}`
                          } annually`
                        : 'Billed monthly'}
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-[#27272A] dark:text-[#D4D4D8]">
                    {bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => openCheckoutForPlan(plan)}
                    className={`w-full rounded-xl py-2.5 px-4 text-xs font-bold transition-colors ${
                      plan.isRecommended
                        ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] hover:opacity-90'
                        : 'border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA] hover:border-[#2563EB]'
                    }`}
                  >
                    {isCurrent ? 'Renew Current Plan' : `Upgrade to ${plan.name}`}
                  </button>
                  {!isNigeria && platformBillingConfig.acceptStablecoinsInternationally && (
                    <div className="text-center text-[11px] font-medium text-[#2563EB]">
                      Pay seamlessly with USD Card, USDT, or USDC
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Billing History & Receipts */}
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#09090B] dark:text-[#FAFAFA]">
                Subscription Receipts & Billing History
              </h2>
              <p className="text-xs text-[#71717A]">
                Download or print audit-ready subscription invoices for your accountant.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[11px] font-semibold uppercase tracking-wider text-[#52525B] dark:text-[#A1A1AA]">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Period & Plan</th>
                  <th className="py-3 px-4">Payment Method</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
                {saasInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-3 px-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                    <td className="py-3 px-4">{inv.billingPeriod}</td>
                    <td className="py-3 px-4 text-[#52525B] dark:text-[#A1A1AA]">
                      {inv.paymentChannel}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold">
                      {isNigeria
                        ? `₦${inv.amount.toLocaleString('en-US')}`
                        : `$${inv.amount.toLocaleString('en-US')}`}
                    </td>
                    <td className="py-3 px-4">
                      <span className="inline-flex items-center gap-1 rounded bg-[#10B981]/10 px-2 py-0.5 text-[11px] font-semibold text-[#047857] dark:text-[#34D399]">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setActiveReceiptInvoice(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] dark:border-[#27272A] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#F7F7F5] dark:hover:bg-[#18181B]"
                      >
                        <Printer className="w-3 h-3" />
                        Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* UPGRADE / RENEW CHECKOUT MODAL (GEO-AWARE NGN vs USD / CRYPTO)    */}
      {/* ================================================================= */}
      {checkoutPlan && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] shadow-2xl overflow-hidden">
            {/* Fixed Modal Header */}
            <div className="px-5 py-4 border-b border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Complete Subscription — {checkoutPlan.name}
                </h3>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA]">
                  {billingCycle === 'annual' ? 'Annual billing (Save 20%)' : 'Monthly billing'} ·{' '}
                  <span className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    {isNigeria
                      ? `₦${checkoutAmount.toLocaleString('en-US')}`
                      : `$${checkoutAmount.toLocaleString('en-US')} USD`}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPlan(null)}
                className="p-1 text-[#71717A] hover:text-[#09090B] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {isNigeria ? (
                /* NIGERIA CHECKOUT (NGN) */
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNgPaymentTab('instant_gateway')}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 ${
                        ngPaymentTab === 'instant_gateway'
                          ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {ngConfig.activeRail === 'monnify'
                        ? 'Monnify Instant'
                        : 'Paystack Card / Bank'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setNgPaymentTab('bank_transfer')}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 ${
                        ngPaymentTab === 'bank_transfer'
                          ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      Direct Bank Transfer
                    </button>
                  </div>

                  {ngPaymentTab === 'instant_gateway' ? (
                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 space-y-4">
                      <div className="flex items-start gap-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>
                          Instant renewal via{' '}
                          <strong className="uppercase text-[#09090B] dark:text-[#FAFAFA]">
                            {ngConfig.activeRail === 'monnify' ? 'Monnify' : 'Paystack'}
                          </strong>
                          . Your plan activates immediately upon confirmation.
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isProcessingCard}
                        onClick={handleInstantGatewayCheckout}
                        className="w-full rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] py-3 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 disabled:opacity-50"
                      >
                        {isProcessingCard
                          ? 'Processing…'
                          : `Pay ₦${checkoutAmount.toLocaleString('en-US')} Now`}
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitProof} className="space-y-4">
                      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 space-y-2 text-xs">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                          Official MbiteOS NGN Bank Account
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#71717A]">Bank Name</span>
                          <span className="font-semibold">{ngConfig.bankName}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[#71717A]">Account Number</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold">{ngConfig.accountNumber}</span>
                            <button
                              type="button"
                              onClick={() => copyValue('ng-acct', ngConfig.accountNumber)}
                              className="text-[#2563EB] hover:underline text-[11px] font-semibold"
                            >
                              {copiedKey === 'ng-acct' ? 'Copied' : 'Copy'}
                            </button>
                          </div>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#71717A]">Account Name</span>
                          <span className="font-semibold">{ngConfig.accountName}</span>
                        </div>
                      </div>

                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Bank Transfer Reference / NIP Session ID
                        </span>
                        <input
                          type="text"
                          required
                          value={bankRefInput}
                          onChange={(e) => {
                            setBankRefInput(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="e.g. NIP-20261203-004912"
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Billing Email
                        </span>
                        <input
                          type="email"
                          required
                          value={senderContact}
                          onChange={(e) => setSenderContact(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>

                      {formError && (
                        <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">
                          {formError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] py-3 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90"
                      >
                        Submit Bank Transfer for Verification
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                /* INTERNATIONAL CHECKOUT (USD CARD + USDT / USDC) */
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={!intlConfig.usdCardEnabled}
                      onClick={() => setIntlPaymentTab('usd_card')}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 ${
                        intlPaymentTab === 'usd_card'
                          ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      USD Card
                    </button>
                    <button
                      type="button"
                      disabled={!platformBillingConfig.acceptStablecoinsInternationally}
                      onClick={() => setIntlPaymentTab('stablecoin')}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-40 ${
                        intlPaymentTab === 'stablecoin'
                          ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                          : 'border-[#E4E4E7] dark:border-[#27272A] text-[#52525B] dark:text-[#A1A1AA]'
                      }`}
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      Pay with USDT / USDC
                    </button>
                  </div>

                  {intlPaymentTab === 'usd_card' ? (
                    <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 space-y-4">
                      <div className="flex items-start gap-2.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                        <span>
                          Pay securely in USD via Stripe (Visa, Mastercard, American Express). Your
                          subscription activates immediately.
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isProcessingCard}
                        onClick={handleInstantGatewayCheckout}
                        className="w-full rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] py-3 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90 disabled:opacity-50"
                      >
                        {isProcessingCard
                          ? 'Processing…'
                          : `Pay $${checkoutAmount.toLocaleString('en-US')} USD by Card`}
                      </button>
                    </div>
                  ) : selectedWallet ? (
                    <form onSubmit={handleSubmitProof} className="space-y-4">
                      {/* Active Network Selector (Strictly Active Super Admin Wallets Only) */}
                      <div>
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA] mb-2">
                          Select Stablecoin & Network
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {activeStablecoinWallets.map((w) => (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => setSelectedWalletId(w.id)}
                              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                                selectedWallet.id === w.id
                                  ? 'border-[#2563EB] bg-[#2563EB]/10 text-[#2563EB]'
                                  : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] text-[#52525B] dark:text-[#A1A1AA]'
                              }`}
                            >
                              {w.asset} · {w.network}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Black-on-White QR + Copyable Address */}
                      <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] p-4 flex flex-col sm:flex-row items-center gap-4">
                        <PaymentQrBox
                          value={selectedWallet.walletAddress}
                          size={140}
                          errorCorrectionLevel="M"
                          fallbackTitle="Wallet QR Unavailable"
                          label={`${selectedWallet.asset} · ${selectedWallet.network}`}
                        />
                        <div className="flex-1 min-w-0 space-y-2 text-xs">
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                              Exact Amount to Send (1:1 USD)
                            </div>
                            <div className="font-mono text-lg font-extrabold text-[#09090B] dark:text-[#FAFAFA]">
                              {checkoutAmount.toLocaleString('en-US')} {selectedWallet.asset}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#71717A]">
                              Official Receiving Address ({selectedWallet.network})
                            </div>
                            <div className="mt-1 font-mono text-[11px] break-all rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] p-2">
                              {selectedWallet.walletAddress}
                            </div>
                            <button
                              type="button"
                              onClick={() => copyValue('crypto-addr', selectedWallet.walletAddress)}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedKey === 'crypto-addr' ? 'Address Copied' : 'Copy Address'}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Network Mismatch Warning */}
                      <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-[11px] text-[#E11D48]">
                        Send only <strong>{selectedWallet.asset}</strong> over the{' '}
                        <strong>{selectedWallet.network}</strong> network. Sending tokens over an
                        unsupported network may result in permanent loss.
                      </div>

                      {/* TxHash Submission Field */}
                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Transaction Hash (TxHash)
                        </span>
                        <input
                          type="text"
                          required
                          value={txHashInput}
                          onChange={(e) => {
                            setTxHashInput(e.target.value);
                            setFormError(null);
                          }}
                          placeholder="Paste blockchain TxHash after sending..."
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 font-mono text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-semibold text-[#09090B] dark:text-[#FAFAFA]">
                          Billing Email
                        </span>
                        <input
                          type="email"
                          required
                          value={senderContact}
                          onChange={(e) => setSenderContact(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] px-3 py-2 text-xs text-[#09090B] dark:text-[#FAFAFA] focus:border-[#2563EB] focus:outline-none"
                        />
                      </label>

                      {formError && (
                        <div className="rounded-lg border border-[#E11D48]/30 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#E11D48]">
                          {formError}
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] py-3 text-xs font-bold text-white dark:text-[#09090B] hover:opacity-90"
                      >
                        Submit Transaction Hash for Activation
                      </button>
                    </form>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-[#27272A] p-6 text-center text-xs text-[#71717A]">
                      Stablecoin settlement wallets are temporarily paused. Please pay via USD Card
                      or contact support.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PRINTABLE SUBSCRIPTION RECEIPT MODAL (STRICT BLACK-ON-WHITE)      */}
      {/* ================================================================= */}
      {activeReceiptInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
          <div
            ref={receiptPrintRef}
            className="w-full max-w-md rounded-xl border border-[#E4E4E7] bg-white text-[#09090B] p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between border-b border-[#E4E4E7] pb-3">
              <div>
                <div className="font-bold text-base">MbiteOS Subscription Receipt</div>
                <div className="font-mono text-xs text-[#52525B]">
                  {activeReceiptInvoice.invoiceNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceiptInvoice(null)}
                className="p-1 text-[#52525B] hover:text-[#09090B] print:hidden"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#52525B]">Workspace</span>
                <span className="font-semibold">
                  {activeBusiness?.name || currentTenant.businessName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Plan &amp; Period</span>
                <span className="font-semibold">
                  {activeReceiptInvoice.planName} · {activeReceiptInvoice.billingPeriod}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52525B]">Method</span>
                <span className="font-semibold">{activeReceiptInvoice.paymentChannel}</span>
              </div>
              {activeReceiptInvoice.reference && (
                <div className="flex justify-between gap-3">
                  <span className="text-[#52525B]">Reference</span>
                  <span className="font-mono text-[11px] truncate">
                    {activeReceiptInvoice.reference}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E4E4E7] text-sm font-bold">
                <span>Total Paid</span>
                <span className="font-mono">
                  {isNigeria
                    ? `₦${activeReceiptInvoice.amount.toLocaleString('en-US')}`
                    : `$${activeReceiptInvoice.amount.toLocaleString('en-US')}`}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => {
                  triggerIsolatedDomPrint({
                    sourceElement: receiptPrintRef.current,
                    pageCssRule: '@page { size: A4 portrait; margin: 16mm; }',
                    contentWidthCss: '420px',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#09090B] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
