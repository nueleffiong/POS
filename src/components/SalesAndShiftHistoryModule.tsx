import React, { useState } from 'react';
import { SalesAndReportsHub } from './SalesAndReportsHub';
import { ShiftAssignmentScreen } from './ShiftAssignmentScreen';

export const SalesAndShiftHistoryModule: React.FC = () => {
  const [showTerminalSetup, setShowTerminalSetup] = useState(false);

  if (showTerminalSetup) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] pb-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
          <button
            type="button"
            onClick={() => setShowTerminalSetup(false)}
            className="px-4 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] cursor-pointer"
          >
            ← Back to Sales &amp; Reports
          </button>
        </div>
        <ShiftAssignmentScreen />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-12">
      <SalesAndReportsHub
        defaultTab="staff_shifts"
        showTerminalSetupAction={() => setShowTerminalSetup(true)}
      />
    </div>
  );
};
