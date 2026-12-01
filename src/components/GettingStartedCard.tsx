import React from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Printer,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import { getOnboardingBusinessTypeConfig } from '../utils/onboardingLogic';

export const SampleDataBanner: React.FC = () => {
  const {
    activeBusiness,
    clearBusinessSampleData,
    dismissSampleDataBanner,
  } = useMbiteCore();

  if (!activeBusiness?.hasSampleData || activeBusiness.sampleDataBannerDismissed) {
    return null;
  }

  const verticalCfg = getOnboardingBusinessTypeConfig(activeBusiness.businessType);

  return (
    <div
      data-testid="sample-data-banner"
      className="rounded-xl border border-[#2563EB]/25 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-[#2563EB]/10 text-[#2563EB] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-[13px] font-semibold text-[#09090B]">
            You&apos;re viewing sample products for {verticalCfg.label}
          </p>
          <p className="text-[11px] text-zinc-500">
            Test checkout, receipts, and stock reports freely — remove sample items in one click whenever you&apos;re ready.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          data-testid="clear-sample-data-btn"
          onClick={() => clearBusinessSampleData(activeBusiness.id)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Clear Sample Data &amp; Start Fresh</span>
        </button>
        <button
          type="button"
          aria-label="Dismiss sample data notice"
          data-testid="dismiss-sample-banner-btn"
          onClick={() => dismissSampleDataBanner(activeBusiness.id)}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090B] hover:bg-[#F7F7F5] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const GettingStartedChecklistCard: React.FC = () => {
  const {
    activeBusiness,
    orders,
    staffMembers,
    activeBranchTerminalConfig,
    navigateTo,
    dismissOnboardingChecklist,
  } = useMbiteCore();

  if (
    !activeBusiness?.onboardingCompletedAt ||
    activeBusiness.onboardingChecklistDismissed
  ) {
    return null;
  }

  const hasCompletedFirstSale = orders.some(
    (o) => o.businessId === activeBusiness.id
  );
  const hasHardwareReady = Boolean(activeBranchTerminalConfig?.pairedReader);
  const hasInvitedTeam = staffMembers.some(
    (s) => s.branchId === activeBusiness.defaultBranchId && s.role !== 'owner'
  );

  const steps = [
    {
      id: 'biz-created',
      label: 'Business & first branch created',
      done: true,
      actionLabel: 'Done',
      icon: CheckCircle2,
      onClick: undefined as (() => void) | undefined,
    },
    {
      id: 'first-sale',
      label: 'Complete your first test sale',
      done: hasCompletedFirstSale,
      actionLabel: 'Open POS Register',
      icon: ShoppingBag,
      onClick: () => navigateTo('/app/pos', 'cashier'),
    },
    {
      id: 'hardware',
      label: 'Set up receipt printer or Tap-to-Pay',
      done: hasHardwareReady,
      actionLabel: 'Hardware & Receipts',
      icon: Printer,
      onClick: () => navigateTo('/app/dashboard/settings/hardware', 'hardware_hub'),
    },
    {
      id: 'invite-team',
      label: 'Invite a cashier or branch manager',
      done: hasInvitedTeam,
      actionLabel: 'Staff & Roles',
      icon: Users,
      onClick: () => navigateTo('/app/dashboard/settings/team-roles', 'team_roles'),
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  if (completedCount === steps.length) {
    return null;
  }

  return (
    <section
      data-testid="getting-started-checklist"
      className="mb-1 rounded-2xl border border-[#E4E4E7] bg-white p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3 mb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#09090B]">
              Getting Started with {activeBusiness.name}
            </h2>
            <span className="font-mono text-[11px] font-semibold text-[#10B981]">
              {completedCount}/{steps.length} done
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            Complete these quick steps to get your counter ready for customers.
          </p>
        </div>

        <button
          type="button"
          data-testid="dismiss-checklist-btn"
          onClick={() => dismissOnboardingChecklist(activeBusiness.id)}
          className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-[#09090B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Dismiss</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {steps.map((item) => {
          const Icon = item.icon;
          if (item.done) {
            return (
              <div
                key={item.id}
                data-testid={`checklist-step-${item.id}`}
                className="rounded-xl border border-[#10B981]/25 bg-[#10B981]/[0.05] px-3.5 py-3 flex items-center gap-2.5"
              >
                <span className="w-5 h-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
                <span className="text-xs font-medium text-[#09090B] leading-snug">
                  {item.label}
                </span>
              </div>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`checklist-step-${item.id}`}
              onClick={item.onClick}
              className="group rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60 hover:bg-white hover:border-[#2563EB]/40 px-3.5 py-3 text-start transition-all cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full border border-[#E4E4E7] bg-white text-zinc-500 group-hover:text-[#2563EB] group-hover:border-[#2563EB]/40 flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-3 h-3" />
                </span>
                <span className="text-xs font-semibold text-[#09090B] leading-snug">
                  {item.label}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 ps-7 text-[11px] font-semibold text-[#2563EB]">
                <span>{item.actionLabel}</span>
                <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
