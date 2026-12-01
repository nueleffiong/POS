import React from 'react';
import { SalesAndReportsHub } from './SalesAndReportsHub';
import { GettingStartedChecklistCard } from './GettingStartedCard';
import { useMbiteCore } from '../context/MbiteCoreContext';

export const OwnerModule: React.FC = () => {
  const { activeBusiness } = useMbiteCore();
  const showChecklist =
    Boolean(activeBusiness?.onboardingCompletedAt) &&
    !activeBusiness?.onboardingChecklistDismissed;

  return (
    <div>
      {showChecklist && (
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <GettingStartedChecklistCard />
        </div>
      )}
      <SalesAndReportsHub defaultTab="overview" />
    </div>
  );
};
