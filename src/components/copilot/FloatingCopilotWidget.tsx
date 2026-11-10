import React, { useState } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { WhatsAppCFOChat } from './WhatsAppCFOChat';
import { PredictiveRestockBanner } from './PredictiveRestockBanner';
import { VoiceStockIntakeModal } from './VoiceStockIntakeModal';
import { DebtRecoveryCopilotModal } from './DebtRecoveryCopilotModal';
import {
  Bot,
  Sparkles,
  X,
  Maximize2,
  Mic,
  CreditCard,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';

export const FloatingCopilotWidget: React.FC = () => {
  const { setActiveModule, activeModule, currentUser } = usePaySync();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'restock'>('chat');
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);

  // Strict RBAC & Workspace Clarity: Hide floating drawer on Cashier POS, Copilot, and Landing
  if (
    activeModule === 'copilot' ||
    activeModule === 'landing' ||
    activeModule === 'cashier' ||
    currentUser?.role === 'cashier'
  ) {
    return null;
  }

  return (
    <>
      {/* Floating Trigger Button */}
      <div className="fixed bottom-16 lg:bottom-4 left-3 lg:left-4 z-30">
        {!isOpen && (
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-lg border border-slate-700 transition-all cursor-pointer group"
          >
            <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-white relative">
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            </div>
            <span className="text-xs font-bold tracking-tight">WhatsApp AI CFO Drawer</span>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-full font-semibold border border-emerald-500/30">
              Live
            </span>
          </button>
        )}
      </div>

      {/* Floating Copilot Slide-Over Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-2xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col border-l border-slate-200 animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-bold">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-bold text-sm tracking-tight">PaySync AI Copilot</h3>
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  </div>
                  <p className="text-[10px] text-slate-400">Autonomous Nigerian Retail Partner</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setActiveModule('copilot');
                  }}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
                  title="Expand to Full Copilot Module"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Agent Actions Bar */}
            <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                    activeTab === 'chat'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  💬 CFO Query Agent
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('restock')}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs transition cursor-pointer ${
                    activeTab === 'restock'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  ⚠️ Restock Alerts
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setVoiceModalOpen(true)}
                  className="p-1.5 bg-white hover:bg-blue-50 text-blue-600 rounded-lg border border-slate-200 shadow-2xs transition cursor-pointer"
                  title="Voice Stock Intake"
                >
                  <Mic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDebtModalOpen(true)}
                  className="p-1.5 bg-white hover:bg-purple-50 text-purple-600 rounded-lg border border-slate-200 shadow-2xs transition cursor-pointer"
                  title="Debt Recovery Copilot"
                >
                  <CreditCard className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Main Drawer Body */}
            <div className="flex-1 overflow-hidden p-3">
              {activeTab === 'chat' ? (
                <WhatsAppCFOChat isEmbeddedDrawer={true} />
              ) : (
                <div className="overflow-y-auto h-full space-y-4">
                  <PredictiveRestockBanner limit={6} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Global Modals triggered from drawer */}
      <VoiceStockIntakeModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
      />

      <DebtRecoveryCopilotModal
        isOpen={debtModalOpen}
        onClose={() => setDebtModalOpen(false)}
      />
    </>
  );
};
