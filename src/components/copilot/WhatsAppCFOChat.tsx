import React, { useState, useRef, useEffect } from 'react';
import { usePaySync } from '../../context/PaySyncContext';
import { queryPaySyncCFO } from '../../utils/aiCopilotLogic';
import {
  Send,
  Sparkles,
  Bot,
  User,
  Copy,
  Check,
  Smartphone,
  ExternalLink,
  MessageSquare,
  TrendingUp,
  ShieldCheck,
  CheckCheck,
} from 'lucide-react';
import { formatNaira } from '../../utils/reconciliation';

interface ChatMessage {
  id: string;
  sender: 'user' | 'copilot';
  text: string;
  timestamp: string;
  highlightMetrics?: { label: string; value: string }[];
}

export const WhatsAppCFOChat: React.FC<{ isEmbeddedDrawer?: boolean }> = ({ isEmbeddedDrawer = false }) => {
  const {
    orders,
    pnlMetrics,
    staffMembers,
    activeBranch,
    activeBranchId,
    unclaimedTransfersCount,
    currentTenant,
    currentUser,
  } = usePaySync();

  const [inputQuery, setInputQuery] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [viewMode, setViewMode] = useState<'copilot' | 'whatsapp'>('copilot');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Compute live contextual metrics
  const totalGross = orders.reduce((s, o) => s + o.totalAmount, 0);
  const topCashier = staffMembers.find((s) => s.role === 'cashier') || {
    name: 'Blessing Okon',
    salesCountToday: 42,
  };

  const cfoContext = {
    grossSales: totalGross || 1450000,
    netProfit: pnlMetrics.netProfit || 421550,
    cogs: pnlMetrics.cogs || 1020000,
    posFees: pnlMetrics.posFees || 8450,
    operatingExpenses: pnlMetrics.operatingExpenses || 45000,
    ordersCount: orders.length || 84,
    topCashierName: topCashier.name,
    topCashierSales: 940000,
    topCashierTickets: 42,
    activeBranchName: activeBranchId === 'all' ? 'Consolidated All Branches' : activeBranch.name,
    unclaimedTransfersCount,
  };

  const initialMessages: ChatMessage[] = [
    {
      id: 'msg-1',
      sender: 'copilot',
      text: `Hello Chief ${currentUser?.name ? currentUser.name.split(' ')[0] : 'Emeka'}! I am your MbiteOS CFO Copilot. I analyze all checkout transactions, POS switch fees, and bank transfers in real-time. Ask me any question in plain English or Nigerian Pidgin.`,
      timestamp: '10:00 AM',
    },
    {
      id: 'msg-2',
      sender: 'user',
      text: 'How much cash profit did we clear today across Ikeja and Alaba after Moniepoint fees?',
      timestamp: '10:01 AM',
    },
    {
      id: 'msg-3',
      sender: 'copilot',
      text: `Today across ${cfoContext.activeBranchName}, you recorded ${formatNaira(
        cfoContext.grossSales
      )} gross sales. After deducting COGS (${formatNaira(cfoContext.cogs)}) and Moniepoint/OPay gateway fees (${formatNaira(
        cfoContext.posFees
      )}), your true net profit today is **${formatNaira(cfoContext.netProfit)}**.`,
      timestamp: '10:01 AM',
      highlightMetrics: [
        { label: 'Gross Sales', value: formatNaira(cfoContext.grossSales) },
        { label: 'POS Fees', value: `-${formatNaira(cfoContext.posFees)}` },
        { label: 'Clean Profit', value: formatNaira(cfoContext.netProfit) },
      ],
    },
  ];

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSendMessage = (textToSend = inputQuery) => {
    if (!textToSend.trim()) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery('');
    setIsTyping(true);

    setTimeout(() => {
      const responseText = queryPaySyncCFO(textToSend, cfoContext);
      const copilotMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'copilot',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, copilotMsg]);
      setIsTyping(false);
    }, 700);
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const promptSuggestions = [
    'How much cash profit did we clear today after Moniepoint fees?',
    'Which cashier sold the most items this week?',
    'Which payment rail had the highest failure rate today?',
    'How much did we spend on diesel and power this month?',
    'How market be today Chief?',
  ];

  return (
    <div className={`bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col ${isEmbeddedDrawer ? 'h-full' : 'h-[640px]'}`}>
      {/* Header Bar */}
      <div className={`p-4 flex items-center justify-between border-b ${viewMode === 'whatsapp' ? 'bg-[#075E54] text-white border-[#128C7E]' : 'bg-slate-900 text-white border-slate-800'}`}>
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-white shadow-md ${viewMode === 'whatsapp' ? 'bg-[#25D366]' : 'bg-blue-600'}`}>
            {viewMode === 'whatsapp' ? <MessageSquare className="w-5 h-5 fill-white" /> : <Bot className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="font-bold text-sm tracking-tight">
                {viewMode === 'whatsapp' ? 'MbiteOS WhatsApp CFO' : 'MbiteOS CFO Intelligence Agent'}
              </h3>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <p className="text-[11px] opacity-80">
              {viewMode === 'whatsapp' ? 'Connected • Live Financial Assistant' : `Live Analysis for ${cfoContext.activeBranchName}`}
            </p>
          </div>
        </div>

        {/* View Switcher: Copilot UI vs Simulated WhatsApp Window */}
        <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setViewMode('copilot')}
            className={`px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${viewMode === 'copilot' ? 'bg-white text-slate-900 shadow-xs' : 'text-white/80 hover:text-white'}`}
          >
            Fintech View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('whatsapp')}
            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 transition cursor-pointer ${viewMode === 'whatsapp' ? 'bg-[#25D366] text-white font-bold shadow-xs' : 'text-white/80 hover:text-white'}`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>WhatsApp Preview</span>
          </button>
        </div>
      </div>

      {/* Suggested Quick Prompts */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 overflow-x-auto scrollbar-none flex items-center gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-blue-600" />
          <span>Quick Prompts:</span>
        </span>
        {promptSuggestions.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleSendMessage(prompt)}
            className="text-[11px] whitespace-nowrap px-2.5 py-1 bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 rounded-lg border border-slate-200 text-slate-700 transition cursor-pointer shrink-0"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Messages Body */}
      <div className={`flex-1 p-4 overflow-y-auto space-y-3.5 ${viewMode === 'whatsapp' ? 'bg-[#EFEAE2] bg-opacity-95' : 'bg-slate-50/50'}`}>
        {messages.map((msg) => {
          const isMe = msg.sender === 'user';
          return (
            <div key={msg.id} className={`flex items-start gap-2.5 ${isMe ? 'justify-end' : 'justify-start'}`}>
              {!isMe && viewMode !== 'whatsapp' && (
                <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 text-xs shadow-xs relative group ${
                  isMe
                    ? viewMode === 'whatsapp'
                      ? 'bg-[#E7FFDB] text-slate-900 rounded-tr-xs border border-emerald-200'
                      : 'bg-blue-600 text-white rounded-tr-xs'
                    : viewMode === 'whatsapp'
                    ? 'bg-white text-slate-900 rounded-tl-xs border border-slate-200'
                    : 'bg-white text-slate-800 rounded-tl-xs border border-slate-200'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">
                  {msg.text.split('**').map((chunk, i) =>
                    i % 2 === 1 ? <strong key={i} className="font-black underline decoration-emerald-500/50">{chunk}</strong> : chunk
                  )}
                </div>

                {/* Highlight metric pills if available */}
                {msg.highlightMetrics && (
                  <div className="mt-2.5 pt-2 border-t border-slate-100 grid grid-cols-3 gap-1.5 text-[10px]">
                    {msg.highlightMetrics.map((hm, i) => (
                      <div key={i} className="bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                        <div className="text-slate-400 font-semibold">{hm.label}</div>
                        <div className="font-mono font-bold text-slate-900 tabular-nums">{hm.value}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-1 mt-1 text-[10px] opacity-60">
                  <span>{msg.timestamp}</span>
                  {isMe && viewMode === 'whatsapp' && <CheckCheck className="w-3.5 h-3.5 text-blue-500" />}
                </div>

                {/* 1-click copy message */}
                <button
                  type="button"
                  onClick={() => handleCopyText(msg.id, msg.text)}
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 rounded bg-black/10 hover:bg-black/20 text-slate-600 transition cursor-pointer"
                  title="Copy text"
                >
                  {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>

              {isMe && viewMode !== 'whatsapp' && (
                <div className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          );
        })}

        {isTyping && (
          <div className="flex items-center gap-2 text-slate-500 text-xs pl-2">
            <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <Bot className="w-3.5 h-3.5 animate-spin" />
            </div>
            <span className="italic text-[11px]">MbiteOS CFO is crunching ledger numbers...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Form Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
      >
        <input
          type="text"
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          placeholder="Ask CFO: 'How much cash profit did we clear today?' or in Pidgin..."
          className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-slate-50/50"
        />
        <button
          type="submit"
          disabled={!inputQuery.trim() || isTyping}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
        >
          <span>Send</span>
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
