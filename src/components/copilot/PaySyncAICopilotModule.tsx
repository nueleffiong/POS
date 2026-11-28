import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { WhatsAppCFOChat } from './WhatsAppCFOChat';
import { PredictiveRestockBanner } from './PredictiveRestockBanner';
import { CashierAnomalyFeedTab } from './CashierAnomalyFeedTab';
import { CustomerRetentionTab } from './CustomerRetentionTab';
import { DebtRecoveryCopilotModal } from './DebtRecoveryCopilotModal';
import { VoiceStockIntakeModal } from './VoiceStockIntakeModal';
import {
  Bot,
  CreditCard,
  Mic,
  ArrowRight,
  ShieldAlert,
  HeartHandshake,
} from 'lucide-react';

export const PaySyncAICopilotModule: React.FC = () => {
  const { customerDebts, cashierAnomalies, customerRetentionProfiles, formatAmount } = usePaySync();

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [activeSuiteTab, setActiveSuiteTab] = useState<
    'copilot_hub' | 'anomaly_sentinel' | 'loyalty_retention'
  >('copilot_hub');

  const highRiskCount = cashierAnomalies.filter(
    (a) => a.riskLevel === 'High Priority Audit Required' && a.status !== 'resolved'
  ).length;
  const churnRiskCount = customerRetentionProfiles.filter(
    (p) => p.status === 'At Risk of Churn'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Copilot Master Banner (Tactile Spatial OS) */}
      <div className="bg-white rounded-2xl p-6 border border-[#E4E4E7] shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#09090B] flex items-center justify-center font-bold text-white shrink-0">
              <Bot className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
                  MbiteOS AI Copilot &amp; Intelligence Suite
                </h1>
                <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase bg-[#10B981]/[0.1] text-[#10B981] border border-[#10B981]/25 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  <span>AUTONOMOUS AGENTS ONLINE</span>
                </span>
              </div>
              <p className="text-xs text-zinc-500 mt-1 max-w-2xl">
                Real-time autonomous intelligence for retail operations: WhatsApp CFO, Cashier Fraud &amp; Anomaly Detection, Predictive Customer Retention, Credit &amp; Debt Recovery, and Voice Stock Intake.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs transition cursor-pointer tactile-btn-shadow"
            >
              <Mic className="w-4 h-4 text-[#10B981]" />
              <span>Voice Stock Intake</span>
            </button>
            <button
              type="button"
              onClick={() => setDebtModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] font-semibold text-xs border border-[#E4E4E7] transition cursor-pointer"
            >
              <CreditCard className="w-4 h-4 text-[#2563EB]" />
              <span>Debt Recovery Copilot</span>
            </button>
          </div>
        </div>

        {/* Interactive Suite Sub-Navigation Bar (3 balanced tabs) */}
        <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[#E4E4E7]">
          <button
            type="button"
            onClick={() => setActiveSuiteTab('copilot_hub')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer border ${
              activeSuiteTab === 'copilot_hub'
                ? 'bg-[#09090B] text-white border-[#09090B]'
                : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7] hover:bg-zinc-200/60'
            }`}
          >
            <Bot className="w-4 h-4 text-[#10B981]" />
            <span>CFO, Restock &amp; Voice Hub</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSuiteTab('anomaly_sentinel')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer border ${
              activeSuiteTab === 'anomaly_sentinel'
                ? 'bg-[#09090B] text-white border-[#09090B]'
                : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7] hover:bg-zinc-200/60'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-[#E11D48]" />
            <span>Cashier Fraud &amp; Anomaly Feed</span>
            {highRiskCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold bg-[#E11D48] text-white">
                {highRiskCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSuiteTab('loyalty_retention')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer border ${
              activeSuiteTab === 'loyalty_retention'
                ? 'bg-[#09090B] text-white border-[#09090B]'
                : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7] hover:bg-zinc-200/60'
            }`}
          >
            <HeartHandshake className="w-4 h-4 text-[#2563EB]" />
            <span>Customer Retention &amp; Loyalty</span>
            {churnRiskCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold bg-[#2563EB] text-white">
                {churnRiskCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* VIEW 1: COPILOT HUB */}
      {activeSuiteTab === 'copilot_hub' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column (7 cols): Agent 1 WhatsApp CFO */}
          <div className="lg:col-span-7 space-y-4">
            <WhatsAppCFOChat />
          </div>

          {/* Right Column (5 cols): Smart Widgets */}
          <div className="lg:col-span-5 space-y-6">
            {/* Predictive Restock */}
            <PredictiveRestockBanner limit={2} />

            {/* Customer Debt Recovery Quick Card */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#2563EB]/[0.08] text-[#2563EB] flex items-center justify-center border border-[#2563EB]/20">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-xs text-[#09090B] tracking-tight">
                      Agent 3: Credit &amp; Debt Recovery Copilot
                    </h3>
                    <p className="font-mono text-[10px] uppercase text-zinc-500">
                      {customerDebts.length} ACTIVE CREDIT ACCOUNTS
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDebtModalOpen(true)}
                  className="text-xs text-[#2563EB] font-semibold hover:underline cursor-pointer"
                >
                  Open Copilot →
                </button>
              </div>

              <p className="text-xs text-zinc-600">
                Add manual debtors, generate polite WhatsApp settlement reminders with instant payment links, and track partial or full repayments.
              </p>

              <button
                type="button"
                onClick={() => setDebtModalOpen(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold text-xs transition flex items-center justify-center gap-2 cursor-pointer tactile-btn-shadow"
              >
                <span>Launch Debt Recovery Copilot</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#10B981]" />
              </button>
            </div>

            {/* Voice Stock Intake Quick Card */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#F7F7F5] text-[#09090B] flex items-center justify-center border border-[#E4E4E7]">
                    <Mic className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <div>
                    <h3 className="font-bold text-xs text-[#09090B] tracking-tight">
                      Voice-Powered Stock Intake
                    </h3>
                    <p className="font-mono text-[10px] uppercase text-zinc-500">
                      NATURAL VOICE RESTOCK PARSER
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-zinc-600">
                Speak delivery invoices (e.g. <em>&quot;2 cartons of Coke for {formatAmount(18000)}, selling at {formatAmount(1000)}&quot;</em>). MbiteOS parses unit costs and adds stock instantly.
              </p>

              <button
                type="button"
                onClick={() => setVoiceModalOpen(true)}
                className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] font-semibold text-xs border border-[#E4E4E7] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4 text-[#2563EB]" />
                <span>Open Voice Microphone Assistant</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: CASHIER FRAUD & ANOMALY SENTINEL */}
      {activeSuiteTab === 'anomaly_sentinel' && <CashierAnomalyFeedTab />}

      {/* VIEW 3: CUSTOMER RETENTION & WHATSAPP LOYALTY */}
      {activeSuiteTab === 'loyalty_retention' && <CustomerRetentionTab />}

      {/* Global Modals */}
      <DebtRecoveryCopilotModal
        isOpen={debtModalOpen}
        onClose={() => setDebtModalOpen(false)}
      />

      <VoiceStockIntakeModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
      />
    </div>
  );
};
