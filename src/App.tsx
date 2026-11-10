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
import { PaymentRailsHardwareHub } from './components/PaymentRailsHardwareHub';
import { RegionalPaymentSetupScreen } from './components/RegionalPaymentSetupScreen';
import { TeamRolesManagementScreen } from './components/TeamRolesManagementScreen';
import { LiveLedgerStreamScreen } from './components/LiveLedgerStreamScreen';
import { VirtualAccountTerminalHub } from './components/VirtualAccountTerminalHub';
import { MerchantBankAccountsScreen } from './components/MerchantBankAccountsScreen';
import { ShiftAssignmentScreen } from './components/ShiftAssignmentScreen';
import { LoyaltyCampaignsScreen } from './components/LoyaltyCampaignsScreen';
import { AIAutopilotWatchtowerScreen } from './components/AIAutopilotWatchtowerScreen';
import { BranchManagementHubScreen } from './components/BranchManagementHubScreen';
import { PaySyncAICopilotModule } from './components/copilot/PaySyncAICopilotModule';
import { FloatingCopilotWidget } from './components/copilot/FloatingCopilotWidget';
import { MerchantOnboardingModal } from './components/MerchantOnboardingModal';
import { ThermalReceiptModal } from './components/ThermalReceiptModal';
import { SupervisorPinModal } from './components/auth/SupervisorPinModal';
import { LoginView } from './components/auth/LoginView';
import { SignupView } from './components/auth/SignupView';
import { ForgotPasswordView } from './components/auth/ForgotPasswordView';

function AppContent() {
  const {
    currentRoute,
    activeModule,
    syncToast,
    receiptModalOrder,
    setReceiptModalOrder,
  } = usePaySync();

  // 1. Dedicated Standalone Authentication Screens (Portal Separation: /app/*)
  if (currentRoute === '/app/login') {
    return <LoginView />;
  }
  if (currentRoute === '/app/signup') {
    return <SignupView />;
  }
  if (currentRoute === '/app/forgot-password') {
    return <ForgotPasswordView />;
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

  // 3. Protected SaaS Application Portal (/app/dashboard & core business modules)
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col antialiased relative">
      {/* Visual Toast Notification for Network Restore / Auto-Sync */}
      {syncToast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-xl border border-slate-700 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{syncToast}</span>
        </div>
      )}

      {/* Persistent Global Workspace, Branch & Role Switcher Bar */}
      <PaySyncTopBar />

      {/* Main Active Module View */}
      <main className="flex-1 pb-24 lg:pb-12 overflow-x-hidden">
        {activeModule === 'cashier' && <CashierModule />}
        {(activeModule === 'branches_hub' || activeModule === 'business_wizard') && <BranchManagementHubScreen />}
        {activeModule === 'shifts_hub' && <ShiftAssignmentScreen />}
        {activeModule === 'bank_accounts' && <MerchantBankAccountsScreen />}
        {activeModule === 'campaigns_hub' && <LoyaltyCampaignsScreen />}
        {activeModule === 'ai_sentinel' && <AIAutopilotWatchtowerScreen />}
        {activeModule === 'inventory' && <InventoryModule />}
        {activeModule === 'bookkeeping' && <BookkeepingModule />}
        {activeModule === 'owner' && <OwnerModule />}
        {activeModule === 'ledger_stream' && <LiveLedgerStreamScreen />}
        {activeModule === 'terminals_hub' && <VirtualAccountTerminalHub />}
        {activeModule === 'hardware_hub' && <PaymentRailsHardwareHub />}
        {activeModule === 'regional_setup' && <RegionalPaymentSetupScreen />}
        {activeModule === 'team_roles' && <TeamRolesManagementScreen />}
        {activeModule === 'billing' && <SaaSBillingModule />}
        {activeModule === 'copilot' && <PaySyncAICopilotModule />}
        {activeModule === 'superadmin' && <SuperAdminModule />}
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
