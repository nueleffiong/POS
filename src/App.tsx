import React from 'react';
import { PaySyncProvider, usePaySync } from './context/PaySyncContext';
import { PaySyncTopBar } from './components/PaySyncTopBar';
import { LandingPage } from './components/LandingPage';
import { CashierModule } from './components/CashierModule';
import { InventoryModule } from './components/InventoryModule';
import { BookkeepingModule } from './components/BookkeepingModule';
import { OwnerModule } from './components/OwnerModule';
import { SaaSBillingModule } from './components/SaaSBillingModule';
import { SuperAdminModule } from './components/SuperAdminModule';
import { RegionalPaymentSetupScreen } from './components/RegionalPaymentSetupScreen';
import { TeamRolesManagementScreen } from './components/TeamRolesManagementScreen';
import { MerchantBankAccountsScreen } from './components/MerchantBankAccountsScreen';
import { ShiftAssignmentScreen } from './components/ShiftAssignmentScreen';
import { LoyaltyCampaignsScreen } from './components/LoyaltyCampaignsScreen';
import { AIAutopilotWatchtowerScreen } from './components/AIAutopilotWatchtowerScreen';
import { BranchManagementHubScreen } from './components/BranchManagementHubScreen';
import { HardwarePeripheralsHubScreen } from './components/HardwarePeripheralsHubScreen';
import { PaySyncAICopilotModule } from './components/copilot/PaySyncAICopilotModule';
import { FloatingCopilotWidget } from './components/copilot/FloatingCopilotWidget';
import { MerchantOnboardingModal } from './components/MerchantOnboardingModal';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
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
import {
  evaluateProtectedRouteGuard,
  getTierFeatureEntitlements,
} from './utils/routeAndTierGuardLogic';
import { Lock, ShieldAlert, ArrowLeft, Sparkles } from 'lucide-react';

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
    loginWithDemoAccount,
  } = usePaySync();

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
  if (currentRoute === '/app/forgot-password') {
    return <ForgotPasswordView />;
  }
  if (currentRoute === '/onboarding' || activeModule === 'onboarding') {
    return <OnboardingWizardScreen />;
  }

  // Standalone Mbite Storefront SaaS & Mbite Super Admin Control Tower (/mbite/*, /app/admin/mbite/*, /admin/mbite/*, /app/admin/escrow, /app/admin/disputes, /app/dashboard/support, /app/admin/support, /app/dashboard/{orders,settings,delivery,marketing})
  if (
    currentRoute === '/mbite' ||
    currentRoute.startsWith('/mbite/') ||
    currentRoute.startsWith('/order/') ||
    currentRoute.startsWith('/app/admin/mbite') ||
    currentRoute.startsWith('/admin/mbite') ||
    currentRoute === '/app/admin/escrow' ||
    currentRoute === '/app/admin/disputes' ||
    currentRoute === '/app/admin/payouts' ||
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
        currentPath={currentRoute}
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
    const standaloneVendorSlugs = [
      'zara-luxe-lagos',
      'kicks-abuja',
      'amaka-bridals',
      'naija-gadget-plug',
      'glow-botanics-ph',
    ];
    if (standaloneVendorSlugs.includes(storeSlug)) {
      return (
        <StandaloneMbiteApp
          currentPath={`/mbite/${storeSlug}${querySuffix}`}
          onNavigate={(path) => navigateTo(path as any)}
        />
      );
    }
    return <PublicMiniStorefrontScreen />;
  }

  // 2. Public Marketing Portal (when route is '/' or user selected landing module while not on /app/*)
  if (currentRoute === '/' || (activeModule === 'landing' && !currentRoute.startsWith('/app'))) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col antialiased relative">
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

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col antialiased relative">
      {/* Anchor floating corner notification banner (clears interactive header dropdowns) */}
      <GlobalCornerToast />

      {/* Persistent Global Workspace, Branch & Role Switcher Bar */}
      <PaySyncTopBar />

      {/* Main Active Module View with Route & Subscription Enforcement */}
      <main className="flex-1 w-full min-w-0 pb-28 overflow-x-hidden">
        {guardResult.isRestrictedAgentPortal403 ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center space-y-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-mono text-[11px] font-bold uppercase">
                403 Forbidden • Access Restricted
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                Sales Agent Portal Restricted
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                The Sales Agent Portal, field lead logging, and partner commission tracking are strictly isolated to authenticated Sales Agents and PaySyncOS Internal Super Admins. Standard store owners and cashier accounts cannot access partner earnings or referral management.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard', 'owner')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Branch Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/login')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <span>Switch Account / Sign In</span>
                </button>
              </div>
            </div>
          </div>
        ) : guardResult.isRestrictedSuperAdmin404 ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center space-y-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px] font-bold uppercase">
                404 Not Found • Restricted Internal Route
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                Super Admin Authorization Required
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Global platform billing overviews and sales agent payout approvals are restricted strictly to internal PaySyncOS administrators. Standard merchant and branch accounts are isolated to their own organization.
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard', 'owner')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Return to Branch Dashboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/login')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition cursor-pointer"
                >
                  <span>Sign In via Team Portal</span>
                </button>
              </div>
            </div>
          </div>
        ) : !guardResult.allowed && guardResult.redirectTo === '/app/billing' ? (
          <SaaSBillingModule />
        ) : activeModule === 'ai_sentinel' && !tierEntitlements.allowAiSentinel ? (
          <div className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center space-y-4 shadow-xs">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[11px] font-bold uppercase">
                Lite Plan Restriction • Pro Feature Locked
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                Upgrade to Pro Plan to Unlock AI Autopilot Sentinel
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Instant Upgrade to Pro Plan (₦15,000/mo)</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/billing', 'billing')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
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
            {activeModule === 'shifts_hub' && <ShiftAssignmentScreen />}
            {activeModule === 'bank_accounts' && <MerchantBankAccountsScreen />}
            {activeModule === 'campaigns_hub' && <LoyaltyCampaignsScreen />}
            {activeModule === 'ai_sentinel' && <AIAutopilotWatchtowerScreen />}
            {activeModule === 'hardware_hub' && <HardwarePeripheralsHubScreen />}
            {activeModule === 'storefront_settings' && <StorefrontSettingsScreen />}
            {activeModule === 'inventory' && <InventoryModule />}
            {activeModule === 'bookkeeping' && <BookkeepingModule />}
            {activeModule === 'owner' && <OwnerModule />}
            {activeModule === 'regional_setup' && <RegionalPaymentSetupScreen />}
            {activeModule === 'team_roles' && <TeamRolesManagementScreen />}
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
      </main>

      {/* Floating Copilot AI Widget across all screens */}
      <FloatingCopilotWidget />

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
    <PaySyncProvider>
      <AppContent />
    </PaySyncProvider>
  );
}
