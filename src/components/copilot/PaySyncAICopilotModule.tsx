import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { WhatsAppCFOChat } from './WhatsAppCFOChat';
import { PredictiveRestockBanner } from './PredictiveRestockBanner';
import { MarginSentinelBanner } from './MarginSentinelBanner';
import { CashierAnomalyFeedTab } from './CashierAnomalyFeedTab';
import { CustomerRetentionTab } from './CustomerRetentionTab';
import { DebtRecoveryCopilotModal } from './DebtRecoveryCopilotModal';
import { VoiceStockIntakeModal } from './VoiceStockIntakeModal';
import {
  Bot,
  TrendingUp,
  CreditCard,
  Mic,
  CheckCircle,
  ArrowRight,
  ShieldAlert,
  HeartHandshake,
  AlertTriangle,
} from 'lucide-react';

export const PaySyncAICopilotModule: React.FC = () => {
  const { customerDebts, cashierAnomalies, customerRetentionProfiles } = usePaySync();

  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [activeSuiteTab, setActiveSuiteTab] = useState<'copilot_hub' | 'margin_sentinel' | 'anomaly_sentinel' | 'loyalty_retention'>('copilot_hub');

  const highRiskCount = cashierAnomalies.filter((a) => a.riskLevel === 'High Priority Audit Required' && a.status !== 'resolved').length;
  const churnRiskCount = customerRetentionProfiles.filter(
    (p) => p.status === 'At Risk of Churn'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Copilot Master Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center font-bold text-white shadow-lg shadow-blue-500/25">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                  PaySync AI Copilot & Intelligence Suite
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>All Autonomous Agents Online</span>
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl">
                Real-time autonomous intelligence for Nigerian supermarkets & retail stores: WhatsApp CFO, Inflation & Margin Sentinel, Cashier Fraud & Anomaly Detection, Predictive Customer Retention, Debt Recovery, and Voice Intake.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>Voice Stock Intake</span>
            </button>
            <button
              type="button"
              onClick={() => setDebtModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/20 transition cursor-pointer"
            >
              <CreditCard className="w-4 h-4 text-purple-400" />
              <span>Debt Recovery Copilot</span>
            </button>
          </div>
        </div>

        {/* Interactive Suite Sub-Navigation Bar */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-5 border-t border-slate-800">
          <button
            type="button"
            onClick={() => setActiveSuiteTab('copilot_hub')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSuiteTab === 'copilot_hub'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Bot className="w-4 h-4 text-emerald-400" />
            <span>CFO, Restock & Voice Hub</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSuiteTab('margin_sentinel')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSuiteTab === 'margin_sentinel'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span>Agent 2: Inflation & Margin Sentinel</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSuiteTab('anomaly_sentinel')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSuiteTab === 'anomaly_sentinel'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            <span>Agent 3: Cashier Fraud & Anomaly Feed</span>
            {highRiskCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-rose-500 text-white">
                {highRiskCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSuiteTab('loyalty_retention')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
              activeSuiteTab === 'loyalty_retention'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <HeartHandshake className="w-4 h-4 text-emerald-400" />
            <span>Agent 4: Customer Retention & Loyalty</span>
            {churnRiskCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                {churnRiskCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* VIEW 1: COPILOT HUB */}
      {activeSuiteTab === 'copilot_hub' && (
        <>
          {/* Inflation & Margin Sentinel Banner */}
          <MarginSentinelBanner />

          {/* Main Grid: Agent 1 (CFO) and Smart Widgets */}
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
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-200">
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                        Customer Debt Recovery Copilot
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {customerDebts.length} active customer credit accounts
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDebtModalOpen(true)}
                    className="text-xs text-blue-600 font-bold hover:underline cursor-pointer"
                  >
                    Open Full Copilot →
                  </button>
                </div>

                <p className="text-xs text-slate-600">
                  Auto-generate polite WhatsApp reminders with instant Moniepoint transfer accounts to recover store credit without awkward confrontations.
                </p>

                <button
                  type="button"
                  onClick={() => setDebtModalOpen(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 font-bold text-xs border border-purple-200 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Launch Debt Recovery Reminders</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Voice Stock Intake Quick Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200">
                      <Mic className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider">
                        Voice-Powered Stock Intake
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Add inventory by speaking natural voice notes
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600">
                  Speak delivery invoices (e.g. <em>"2 cartons of Coke for ₦18,000, selling at ₦1,000"</em>). The AI parses margins, cost per bottle, and adds items instantly.
                </p>

                <button
                  type="button"
                  onClick={() => setVoiceModalOpen(true)}
                  className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  <span>Open Voice Microphone Assistant</span>
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* VIEW 2: AGENT 2 - INFLATION & MARGIN SENTINEL */}
      {activeSuiteTab === 'margin_sentinel' && <MarginSentinelBanner />}

      {/* VIEW 3: AGENT 3 - CASHIER FRAUD & ANOMALY SENTINEL */}
      {activeSuiteTab === 'anomaly_sentinel' && <CashierAnomalyFeedTab />}

      {/* VIEW 4: AGENT 4 - CUSTOMER RETENTION & WHATSAPP LOYALTY */}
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
