import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { TenantProvider } from './context/TenantContext';
import { PaySyncProvider, usePaySync } from './context/PaySyncContext';
import { I18nProvider } from './context/I18nContext';
import { MbiteOsAppShell } from './components/MbiteOsAppShell';
import { LandingPage } from './components/LandingPage';
import { SupabaseRecoveryGate } from './components/SupabaseRecoveryGate';
import { CashierModule } from './components/CashierModule';
import { InventoryModule } from './components/InventoryModule';
import { BookkeepingModule } from './components/BookkeepingModule';
import { OwnerModule } from './components/OwnerModule';
import { SaaSBillingModule } from './components/SaaSBillingModule';
import { SuperAdminModule } from './components/SuperAdminModule';
import { RegionalPaymentSetupScreen } from './components/RegionalPaymentSetupScreen';
import { TeamRolesManagementScreen } from './components/TeamRolesManagementScreen';
import { HrPayrollModule } from './components/HrPayrollModule';
import { MerchantBankAccountsScreen } from './components/MerchantBankAccountsScreen';
import { SalesAndShiftHistoryModule } from './components/SalesAndShiftHistoryModule';
import { LoyaltyCampaignsScreen } from './components/LoyaltyCampaignsScreen';
import { AIAutopilotWatchtowerScreen } from './components/AIAutopilotWatchtowerScreen';
import { BranchManagementHubScreen } from './components/BranchManagementHubScreen';
import { SuppliersAndRestockScreen } from './components/SuppliersAndRestockScreen';
import { HardwarePeripheralsHubScreen } from './components/HardwarePeripheralsHubScreen';
import { SecurityAuditTrailScreen } from './components/SecurityAuditTrailScreen';
import { PaySyncAICopilotModule } from './components/copilot/PaySyncAICopilotModule';
import { MerchantOnboardingModal } from './components/MerchantOnboardingModal';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { PrintableReceiptSheet } from './components/PrintableReceiptSheet';
import { SupervisorPinModal } from './components/auth/SupervisorPinModal';
import { LoginView } from './components/auth/LoginView';
import { SignupView } from './components/auth/SignupView';
import { ForgotPasswordView } from './components/auth/ForgotPasswordView';
import { SalesAgentPortalScreen } from './components/SalesAgentPortalScreen';
import { OnboardingWizardScreen } from './components/OnboardingWizardScreen';
import { GlobalCornerToast } from './components/GlobalCornerToast';
import { StorefrontSettingsScreen } from './components/StorefrontSettingsScreen';
import { PublicMiniStorefrontScreen } from './components/PublicMiniStorefrontScreen';
import { StandaloneMbiteApp } from './components/mbite/StandaloneMbiteApp';
import { ClientHostedInvoicePreview } from './components/ClientHostedInvoicePreview';
import {
  B2BInvoicesStatementsWorkspace,
  type InvoicesSubTab,
} from './components/B2BInvoicesStatementsWorkspace';
import {
  evaluateProtectedRouteGuard,
  getTierFeatureEntitlements,
  getTrialCountdownState,
  isSuperAdminRole,
} from './utils/routeAndTierGuardLogic';
import { isHrPayrollEnabledForTier } from './utils/platformBillingConfigLogic';
import { Lock, ShieldAlert, ArrowLeft, Sparkles, LogOut, CreditCard } from 'lucide-react';
import { initAnalytics, trackPageView } from './lib/analytics';
import { isStandaloneStorefrontBootEnabled } from './utils/ecosystemLinksLogic';

function InvoicesAndQuotesPage() {
  const { activeBusiness, activeBranch } = usePaySync();
  const [intent] = React.useState<{
    subTab?: InvoicesSubTab;
    customerId?: string;
    openNewInvoice?: boolean;
  }>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.sessionStorage.getItem('mbite_pending_invoices_intent');
      if (raw) {
        window.sessionStorage.removeItem('mbite_pending_invoices_intent');
        return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return {};
  });

  return (
    <div
      data-testid="invoices-quotes-page"
      className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
            Invoices &amp; Quotes
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {activeBusiness?.name}
            {activeBranch ? ` · ${activeBranch.name}` : ''} — B2B invoicing, milestone schedules, recurring billing, credit notes, and client statements.
          </p>
        </div>
      </div>
      <B2BInvoicesStatementsWorkspace
        initialSubTab={intent.subTab}
        initialCustomerId={intent.customerId}
        initialOpenNewInvoice={intent.openNewInvoice}
      />
    </div>
  );
}

function AppContent() {
  const {
    currentRoute,
    activeModule,
    syncToast,
    receiptModalOrder,
    setReceiptModalOrder,
    isAuthenticated,
    currentUser,
    subscription,
    updateSubscriptionState,
    navigateTo,
    getB2BInvoiceById,
    businesses,
    branches,
    bankAccounts,
    markInvoiceViewedByClient,
    recordB2BInvoicePayment,
    platformBillingConfig,
    logout,
  } = usePaySync();

  React.useEffect(() => {
    initAnalytics();
    try {
      const savedTheme = window.localStorage.getItem('mbite_theme');
      if (savedTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else if (savedTheme === 'light') {
        document.documentElement.classList.remove('dark');
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  React.useEffect(() => {
    trackPageView(currentRoute);
  }, [currentRoute]);

  const standaloneBoot = isStandaloneStorefrontBootEnabled();
  const routeString = String(currentRoute);
  const browserSearchSuffix =
    typeof window !== 'undefined' && window.location.search && !routeString.includes('?')
      ? window.location.search
      : '';

  // 0. When deployed as 100% Standalone Mbite Storefront (VITE_STANDALONE_STOREFRONT=true), boot directly into StandaloneMbiteApp
  if (
    standaloneBoot &&
    (routeString === '/' ||
      routeString === '/login' ||
      routeString === '/register' ||
      routeString === '/dashboard' ||
      routeString.startsWith('/dashboard/') ||
      routeString === '/admin' ||
      routeString === '/admin/login')
  ) {
    const mappedStandalonePath =
      routeString === '/'
        ? `/mbite${browserSearchSuffix}`
        : routeString === '/login'
        ? `/mbite/login${browserSearchSuffix}`
        : routeString === '/register'
        ? `/mbite/register${browserSearchSuffix}`
        : routeString === '/dashboard'
        ? `/mbite/dashboard/analytics${browserSearchSuffix}`
        : routeString.startsWith('/dashboard/')
        ? `/mbite${routeString}${browserSearchSuffix}`
        : '/app/admin/escrow';
    return (
      <StandaloneMbiteApp
        currentPath={mappedStandalonePath}
        onNavigate={(path) => navigateTo(path as any)}
      />
    );
  }

  // 1. Dedicated Standalone Authentication & Onboarding Screens
  if (currentRoute === '/app/login' || currentRoute === '/login') {
    return <LoginView mode="merchant" />;
  }
  if (currentRoute === '/admin/login') {
    return <LoginView mode="admin" />;
  }
  if (currentRoute === '/app/signup' || currentRoute === '/register') {
    return <SignupView />;
  }
  if (
    routeString === '/app/forgot-password' ||
    routeString.startsWith('/app/forgot-password?') ||
    routeString === '/reset-password' ||
    routeString.startsWith('/reset-password?') ||
    routeString === '/mbite/forgot-password' ||
    routeString.startsWith('/mbite/forgot-password?') ||
    (standaloneBoot &&
      (routeString === '/forgot-password' || routeString.startsWith('/forgot-password?')))
  ) {
    return <ForgotPasswordView />;
  }
  if (currentRoute === '/onboarding' || activeModule === 'onboarding') {
    return <OnboardingWizardScreen />;
  }

  // Standalone Mbite Storefront SaaS & Mbite Super Admin Control Tower (/mbite/*, /app/admin/mbite/*, /admin/mbite/*, /app/admin/escrow, /app/admin/disputes, /app/dashboard/support, /app/admin/support, /app/dashboard/{orders,settings,delivery,marketing})
  if (
    currentRoute === '/mbite' ||
    currentRoute === '/storefront' ||
    currentRoute.startsWith('/mbite/') ||
    currentRoute.startsWith('/deal/') ||
    currentRoute.startsWith('/seller/') ||
    currentRoute.startsWith('/order/') ||
    currentRoute.startsWith('/dispatch/') ||
    currentRoute.startsWith('/app/admin/mbite') ||
    currentRoute.startsWith('/admin/mbite') ||
    currentRoute === '/app/admin/escrow' ||
    currentRoute === '/app/admin/disputes' ||
    currentRoute === '/app/admin/payouts' ||
    currentRoute === '/app/admin/vault' ||
    currentRoute === '/app/dashboard/support' ||
    currentRoute === '/app/admin/support' ||
    currentRoute === '/app/dashboard/orders' ||
    currentRoute === '/app/dashboard/settings' ||
    currentRoute === '/app/dashboard/settings/escrow' ||
    currentRoute === '/app/dashboard/settings/branding' ||
    currentRoute === '/app/dashboard/settings/domain' ||
    currentRoute === '/app/dashboard/settings/team' ||
    currentRoute === '/app/dashboard/wallet' ||
    currentRoute === '/app/dashboard/delivery' ||
    currentRoute === '/app/dashboard/marketing' ||
    currentRoute === '/app/dashboard/social' ||
    currentRoute === '/app/dashboard/customers'
  ) {
    return (
      <StandaloneMbiteApp
        currentPath={`${currentRoute}${browserSearchSuffix}`}
        onNavigate={(path) => navigateTo(path as any)}
      />
    );
  }

  // Public Storefront (/store/[slug]) — route standalone Mbite vendors to StandaloneMbiteApp, and PaySyncOS branches to PublicMiniStorefrontScreen
  if (currentRoute.startsWith('/store/') || activeModule === 'public_storefront') {
    const [routePathOnly, routeQuery] = currentRoute.split('?');
    const storeSlug = routePathOnly.replace(/^\/store\//, '').split('/')[0]?.toLowerCase() || '';
    const querySuffix =
      routeQuery
        ? `?${routeQuery}`
        : typeof window !== 'undefined' && window.location.search
        ? window.location.search
        : '';
    let registeredStandaloneSlugs: string[] = [];
    if (typeof window !== 'undefined') {
      try {
        const rawVendors = window.localStorage.getItem('mbite_standalone_vendors_v2');
        if (rawVendors) {
          const parsedVendors = JSON.parse(rawVendors);
          if (Array.isArray(parsedVendors)) {
            registeredStandaloneSlugs = parsedVendors
              .map((v: any) => String(v?.slug || '').trim().toLowerCase())
              .filter(Boolean);
          }
        }
      } catch {
        // ignore storage parse errors
      }
    }
    if (registeredStandaloneSlugs.includes(storeSlug)) {
      return (
        <StandaloneMbiteApp
          currentPath={`/mbite/${storeSlug}${querySuffix}`}
          onNavigate={(path) => navigateTo(path as any)}
        />
      );
    }
    return <PublicMiniStorefrontScreen />;
  }

  // Standalone Hosted Client B2B Invoice Preview (/invoice/:id)
  if (
    currentRoute.startsWith('/invoice/') ||
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/invoice/'))
  ) {
    const rawPath = currentRoute.startsWith('/invoice/')
      ? currentRoute
      : window.location.pathname;
    const invoiceKey = decodeURIComponent(
      rawPath.replace(/^\/invoice\//, '').split(/[?#]/)[0] || ''
    );
    const hostedInvoice = getB2BInvoiceById(invoiceKey);
    if (!hostedInvoice) {
      return (
        <div className="min-h-screen bg-[#F7F7F5] text-[#09090B] flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 max-w-md w-full text-center space-y-4">
            <h1 className="text-lg font-bold text-[#09090B]">Invoice Link Not Found</h1>
            <p className="text-xs text-zinc-600">
              This hosted invoice link ({invoiceKey || 'unknown'}) could not be found or has been archived.
            </p>
            <button
              type="button"
              onClick={() => navigateTo('/finance/invoices', 'invoices_hub')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Invoices &amp; Quotes</span>
            </button>
          </div>
        </div>
      );
    }
    const invoiceBusiness =
      businesses.find((b) => b.id === hostedInvoice.businessId) || null;
    const invoiceBranch =
      branches.find((b) => b.id === hostedInvoice.branchId) || null;
    const invoiceBank =
      bankAccounts.find(
        (acc) => acc.id === hostedInvoice.bankAccountId
      ) ||
      bankAccounts.find(
        (acc) => acc.businessId === hostedInvoice.businessId && acc.active
      ) ||
      bankAccounts[0] ||
      null;
    return (
      <ClientHostedInvoicePreview
        standalone
        invoice={hostedInvoice}
        business={invoiceBusiness}
        branch={invoiceBranch}
        bankAccount={invoiceBank}
        onViewed={markInvoiceViewedByClient}
        onPayOnline={({ invoiceId, amount, paymentChannel, reference, milestoneId }) =>
          recordB2BInvoicePayment({
            invoiceId,
            amount,
            paymentChannel,
            reference,
            milestoneId,
          })
        }
        onClose={() => navigateTo('/finance/invoices', 'invoices_hub')}
      />
    );
  }

  // 2. Public Marketing Portal (when route is '/' or user selected landing module while not on /app/*)
  if (
    currentRoute === '/' ||
    (activeModule === 'landing' &&
      !currentRoute.startsWith('/app') &&
      !currentRoute.startsWith('/pos') &&
      !currentRoute.startsWith('/workspace') &&
      !currentRoute.startsWith('/inventory') &&
      !currentRoute.startsWith('/finance') &&
      currentRoute !== '/dashboard')
  ) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] flex flex-col antialiased relative">
        <LandingPage />
        <MerchantOnboardingModal />
      </div>
    );
  }

  // 3. Evaluate Strict ProtectedRoute, Subscription & Super Admin Guardrails
  const guardResult = evaluateProtectedRouteGuard({
    route: currentRoute,
    activeModule,
    userRole: isAuthenticated ? currentUser?.role || null : null,
    subscriptionStatus: subscription.status,
    subscriptionExpiresAt: subscription.expiresAt,
  });

  const tierEntitlements = getTierFeatureEntitlements(subscription.tier);
  const trialCountdown = getTrialCountdownState({
    status: subscription.status,
    expiresAt: subscription.expiresAt,
  });
  const isCashierTrialLocked =
    isAuthenticated &&
    trialCountdown.isExpired &&
    currentUser?.role === 'cashier' &&
    !isSuperAdminRole(currentUser?.role);

  if (
    !isAuthenticated &&
    !guardResult.isRestrictedAgentPortal403 &&
    !guardResult.isRestrictedSuperAdmin404
  ) {
    return <LoginView mode="merchant" />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] text-[#09090B] flex flex-col antialiased relative">
      {/* Anchor floating corner notification banner */}
      <GlobalCornerToast />

      {/* Tactile Spatial OS Workspace Shell (240px Sidebar Rail + 56px Floating Top Command Bar) */}
      <MbiteOsAppShell>
        {guardResult.isRestrictedAgentPortal403 ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center space-y-4 spatial-card">
              <div className="w-12 h-12 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] font-mono text-[10px] font-bold uppercase">
                403 FORBIDDEN • ACCESS RESTRICTED
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                Sales Agent Portal Restricted
              </h1>
              <p className="text-xs text-zinc-600 leading-relaxed">
                The Sales Agent Portal, field lead logging, and partner commission tracking are strictly isolated to authenticated Sales Agents and MbiteOS Internal Super Admins. Standard store owners and cashier accounts cannot access partner earnings or referral management.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard', 'owner')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Branch Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-bold transition cursor-pointer"
                >
                  <span>Switch Account / Sign In</span>
                </button>
              </div>
            </div>
          </div>
        ) : guardResult.isRestrictedSuperAdmin404 ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center space-y-4 spatial-card">
              <div className="w-12 h-12 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 font-mono text-[10px] font-bold uppercase">
                404 NOT FOUND • RESTRICTED INTERNAL ROUTE
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                Super Admin Authorization Required
              </h1>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Global platform billing overviews and sales agent payout approvals are restricted strictly to internal MbiteOS administrators. Standard merchant and branch accounts are isolated to their own organization.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard', 'owner')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Branch Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/login')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-bold transition cursor-pointer"
                >
                  <span>Sign In via Team Portal</span>
                </button>
              </div>
            </div>
          </div>
        ) : isCashierTrialLocked ? (
          <div
            data-testid="trial-expired-lock-screen"
            className="max-w-xl mx-auto px-4 py-16"
          >
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E11D48]/30 p-8 text-center space-y-4 spatial-card">
              <div className="w-12 h-12 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] font-mono text-[10px] font-bold uppercase">
                30-DAY TRIAL ENDED · ACCESS LOCKED
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                POS &amp; Workspace Access Paused Pending Payment
              </h1>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                This store&apos;s 30-day free trial has ended. Checkout registers and branch dashboards remain locked until the Store Owner or Billing Manager completes a subscription payment.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/billing', 'billing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-bold transition cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Open Payment &amp; Billing</span>
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-zinc-900 hover:bg-zinc-200/70 text-[#09090B] dark:text-[#FAFAFA] text-xs font-bold transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out / Switch Account</span>
                </button>
              </div>
            </div>
          </div>
        ) : (!guardResult.allowed && guardResult.redirectTo === '/app/billing') ||
          (trialCountdown.isExpired && !isSuperAdminRole(currentUser?.role)) ? (
          <SaaSBillingModule />
        ) : activeModule === 'ai_sentinel' && !tierEntitlements.allowAiSentinel ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-8 text-center space-y-4 spatial-card">
              <div className="w-12 h-12 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] font-mono text-[10px] font-bold uppercase">
                LITE PLAN RESTRICTION • PRO FEATURE LOCKED
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                Upgrade to Pro Plan to Unlock AI Autopilot Sentinel
              </h1>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Your store is currently on the <strong>Lite Plan (₦6,500/mo)</strong>, which includes 1 branch, 2 cashier logins, and up to 300 SKUs. Upgrade to the <strong>Pro Plan (₦15,000/mo)</strong> to unlock real-time cashier anomaly detection, multi-branch switching, and multi-vertical inventory guardrails.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSubscriptionState({
                      tier: 'Growth',
                      status: 'active',
                      monthlyPrice: 15000,
                      branchesIncluded: 3,
                      terminalsIncluded: 5,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Instant Upgrade to Pro Plan (₦15,000/mo)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/billing', 'billing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-bold transition cursor-pointer"
                >
                  <span>View Billing &amp; Plans</span>
                </button>
              </div>
            </div>
          </div>
        ) : activeModule === 'hr_payroll' &&
          !isHrPayrollEnabledForTier(platformBillingConfig, subscription.tier) ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-8 text-center space-y-4 spatial-card">
              <div className="w-12 h-12 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2563EB]">
                PLAN RESTRICTION · HR &amp; PAYROLL DISABLED
              </div>
              <h1 className="text-xl font-bold tracking-tight text-[#09090B] dark:text-[#FAFAFA]">
                Upgrade Plan to Unlock HR &amp; Payroll
              </h1>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                HR &amp; Payroll is not enabled on your current plan (<strong>{subscription.tier}</strong>). Upgrade to a plan with HR &amp; Payroll enabled to manage employee salaries, allowances, salary advances, printable payslips, and automatic Bookkeeping expense sync.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSubscriptionState({
                      tier: 'Growth',
                      status: 'active',
                      monthlyPrice: 15000,
                      branchesIncluded: 3,
                      terminalsIncluded: 5,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 text-white dark:text-[#09090B] text-xs font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Instant Upgrade to Pro Plan</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/billing', 'billing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-[#F7F7F5] dark:hover:bg-zinc-900 text-[#09090B] dark:text-[#FAFAFA] text-xs font-bold transition cursor-pointer"
                >
                  <span>View Billing &amp; Plans</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {activeModule === 'cashier' && <CashierModule />}
            {(activeModule === 'branches_hub' ||
              activeModule === 'business_profile' ||
              activeModule === 'business_wizard') && <BranchManagementHubScreen />}
            {activeModule === 'shifts_hub' && <SalesAndShiftHistoryModule />}
            {activeModule === 'bank_accounts' && <MerchantBankAccountsScreen />}
            {activeModule === 'campaigns_hub' && <LoyaltyCampaignsScreen />}
            {activeModule === 'ai_sentinel' && <AIAutopilotWatchtowerScreen />}
            {activeModule === 'hardware_hub' && <HardwarePeripheralsHubScreen />}
            {activeModule === 'storefront_settings' && <StorefrontSettingsScreen />}
            {activeModule === 'inventory' && <InventoryModule />}
            {activeModule === 'suppliers_restock' && <SuppliersAndRestockScreen />}
            {activeModule === 'invoices_hub' && <InvoicesAndQuotesPage />}
            {activeModule === 'bookkeeping' && <BookkeepingModule />}
            {activeModule === 'owner' && <OwnerModule />}
            {activeModule === 'regional_setup' && <RegionalPaymentSetupScreen />}
            {activeModule === 'team_roles' && <TeamRolesManagementScreen />}
            {(activeModule === 'security_audit' || currentRoute === '/workspace/security') && (
              <SecurityAuditTrailScreen />
            )}
            {activeModule === 'hr_payroll' && <HrPayrollModule />}
            {activeModule === 'billing' && <SaaSBillingModule />}
            {activeModule === 'agent_portal' && <SalesAgentPortalScreen />}
            {activeModule === 'admin_agents' && (
              <SuperAdminModule initialTab="commissions_payouts" />
            )}
            {activeModule === 'copilot' && <PaySyncAICopilotModule />}
            {activeModule === 'superadmin' && (
              <SuperAdminModule
                initialTab={
                  currentRoute === '/app/admin/pricing-manager'
                    ? 'pricing_publisher'
                    : currentRoute === '/app/admin/merchants'
                    ? 'merchants'
                    : 'overview'
                }
              />
            )}
          </>
        )}
      </MbiteOsAppShell>

      {/* Global Interactive Modals */}
      <MerchantOnboardingModal />

      <SupervisorPinModal />

      {receiptModalOrder && (
        <ThermalReceiptModal
          order={receiptModalOrder as any}
          onClose={() => setReceiptModalOrder(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <TenantProvider>
        <PaySyncProvider>
          <I18nProvider>
            <AppContent />
            <SupabaseRecoveryGate />
            <PrintableReceiptSheet />
          </I18nProvider>
        </PaySyncProvider>
      </TenantProvider>
    </AuthProvider>
  );
}
