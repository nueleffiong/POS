import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  TELEMETRY_RAILS,
  INDUSTRY_MODES,
  REGIONAL_PAYMENT_RAILS,
  LANDING_FAQS,
  SUPPORT_CATEGORIES,
  buildTerminalSimulation,
  TerminalSimulationResult,
  IndustryModeKey,
  HeroFeatureTab,
  CFO_SAMPLE_QUERIES,
  getCfoResponse,
  HERO_SAMPLE_KDS_ORDERS,
  HeroKdsOrder,
} from '../utils/landingLogic';
import { speakAlert } from '../utils/speech';
import {
  ShieldCheck,
  Zap,
  ArrowRight,
  CheckCircle,
  Terminal,
  Store,
  Utensils,
  ShieldAlert,
  DollarSign,
  Layers,
  Globe,
  Building2,
  Smartphone,
  Sparkles,
  Clock,
  Lock,
  Users,
  Bot,
  TrendingUp,
  Coins,
  MessageSquare,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Printer,
  Headphones,
  Phone,
  Mail,
  FileText,
  KeyRound,
  AlertCircle,
  Check,
  CreditCard,
  Radio,
  Share2,
  Send,
  CheckCheck,
  Package,
  Flame,
  Volume2,
  RefreshCw,
} from 'lucide-react';

export const LandingPage: React.FC = () => {
  const { navigateTo, simulateIncomingWebhook } = usePaySync();

  // 1. Dynamic Hero Multi-Feature Tab State
  const [activeHeroTab, setActiveHeroTab] = useState<HeroFeatureTab>('pos');

  // Interactive Terminal Simulator State
  const [simulationState, setSimulationState] = useState<'idle' | 'pushing' | 'verified'>('idle');
  const [simulationData, setSimulationData] = useState<TerminalSimulationResult | null>(null);
  const [simulatedAmount, setSimulatedAmount] = useState<number>(28500);

  // WhatsApp AI CFO Simulator State
  const [cfoQueryInput, setCfoQueryInput] = useState('');
  const [isCfoTyping, setIsCfoTyping] = useState(false);
  const [cfoMessages, setCfoMessages] = useState<
    Array<{
      sender: 'user' | 'cfo';
      text: string;
      time: string;
      metrics?: Array<{ label: string; value: string; color?: string }>;
      audioAlertText?: string;
    }>
  >([
    {
      sender: 'user',
      text: CFO_SAMPLE_QUERIES[0].query,
      time: '10:42 AM',
    },
    {
      sender: 'cfo',
      text: CFO_SAMPLE_QUERIES[0].response,
      time: '10:42 AM',
      metrics: CFO_SAMPLE_QUERIES[0].metrics,
      audioAlertText: CFO_SAMPLE_QUERIES[0].audioAlertText,
    },
  ]);

  // QSR Live KDS Simulator State
  const [heroKdsOrders, setHeroKdsOrders] = useState<HeroKdsOrder[]>(HERO_SAMPLE_KDS_ORDERS);
  const [commissarySyncText, setCommissarySyncText] = useState(
    'Ikeja Central Commissary ➔ Alaba Depot: 20 Bags Rice Transferred [Yield: 98.4%]'
  );

  // 2. Industry Mode Switcher State
  const [activeIndustry, setActiveIndustry] = useState<IndustryModeKey>('retail');

  // 3. Expandable FAQ Accordion State (open single or multiple)
  const [openFaqIds, setOpenFaqIds] = useState<Record<string, boolean>>({
    'fake-alerts': true, // Open by default for instant reading
  });

  // 4. Live Chat / Contact Modal State
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatSubmitted, setChatSubmitted] = useState(false);

  // Trigger Live Developer & POS Terminal Push Simulator
  const handleRunSimulator = (amount: number = 28500) => {
    setSimulationState('pushing');
    setSimulatedAmount(amount);

    setTimeout(() => {
      const result = buildTerminalSimulation(amount, 'MP-8839201');
      setSimulationData(result);
      setSimulationState('verified');

      // Native speech announcement: "Payment confirmed. 28,500 Naira received"
      speakAlert(result.spokenText);

      // Trigger context webhook listener simulation
      simulateIncomingWebhook(amount);
    }, 1200);
  };

  // WhatsApp CFO Query Handler
  const handleAskCfo = (queryText: string) => {
    if (!queryText.trim() || isCfoTyping) return;
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setCfoMessages((prev) => [...prev, { sender: 'user', text: queryText, time: now }]);
    setCfoQueryInput('');
    setIsCfoTyping(true);

    setTimeout(() => {
      const resp = getCfoResponse(queryText);
      const respTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCfoMessages((prev) => [
        ...prev,
        {
          sender: 'cfo',
          text: resp.response,
          time: respTime,
          metrics: resp.metrics,
          audioAlertText: resp.audioAlertText,
        },
      ]);
      setIsCfoTyping(false);
      speakAlert(resp.audioAlertText);
    }, 650);
  };

  // QSR KDS Order State Toggle Handler
  const handleToggleKdsOrderStatus = (orderId: string) => {
    setHeroKdsOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          const nextStatus = ord.status === 'PREPARING' ? 'READY' : ord.status === 'READY' ? 'DISPATCHED' : 'PREPARING';
          if (nextStatus === 'READY') {
            speakAlert(`Order ${ord.token} is ready for ${ord.destination}`);
          }
          return { ...ord, status: nextStatus };
        }
        return ord;
      })
    );
  };

  // Central Commissary Stock Transfer Trigger
  const handleTriggerCommissarySync = () => {
    const batches = [
      'Victoria Island Central ➔ Lekki Phase 1: 15 Crates Chicken [Yield: 99.1%]',
      'Port Harcourt Central ➔ GRA Phase 2: 30 Bags Parboiled Rice [Yield: 98.7%]',
      'Ikeja Central Commissary ➔ Alaba Depot: 20 Bags Rice Transferred [Yield: 98.4%]',
    ];
    const nextBatch = batches[Math.floor(Math.random() * batches.length)];
    setCommissarySyncText(nextBatch);
    speakAlert('Commissary inventory transfer verified and yields reconciled.');
  };

  const toggleFaq = (id: string) => {
    setOpenFaqIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 font-sans selection:bg-blue-600 selection:text-white">
      {/* ========================================================================= */}
      {/* SECTION A: TOP GLOBAL TELEMETRY TICKER BAR                                */}
      {/* ========================================================================= */}
      <div className="bg-[#0A0F1D] text-slate-300 border-b border-slate-800 text-[11px] h-9 flex items-center overflow-x-auto whitespace-nowrap px-4 font-mono select-none sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-6">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-bold text-white text-[10px] tracking-widest uppercase">
              SWITCH LIVE TELEMETRY
            </span>
          </div>

          <div className="flex items-center gap-6 overflow-hidden">
            {TELEMETRY_RAILS.map((rail) => (
              <div key={rail.id} className="flex items-center gap-2 shrink-0">
                <span className="text-slate-400 font-semibold">{rail.name}:</span>
                <span className="text-emerald-400 font-bold">{rail.uptime}</span>
                <span className="text-slate-500">({rail.latencyMs}ms)</span>
                <span className="text-slate-700">•</span>
              </div>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-3 shrink-0 text-slate-400 text-[10px]">
            <span className="bg-slate-800/80 px-2 py-0.5 rounded border border-slate-700 text-slate-300">
              HMAC-SHA512 VERIFIED
            </span>
            <span>API v2.4 (LAGOS-CORE)</span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAIN TOP NAVIGATION BAR                                                   */}
      {/* ========================================================================= */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-9 z-30 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1E40AF] text-white flex items-center justify-center font-bold text-base shadow-sm">
              ₦
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-tight text-slate-900">
                  Pay<span className="text-[#1E40AF]">Sync</span>OS
                </span>
                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.2 rounded uppercase">
                  Enterprise
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-medium hidden sm:block">
                Pan-African Retail & Hospitality Operating System
              </p>
            </div>
          </div>

          {/* Center Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <a href="#solutions" className="hover:text-[#1E40AF] transition">
              Solutions
            </a>
            <a href="#regional-rails" className="hover:text-[#1E40AF] transition">
              Regional Rails
            </a>
            <a href="#embedded-finance" className="hover:text-[#1E40AF] transition">
              Retail Capital & Shield
            </a>
            <a href="#rbac-security" className="hover:text-[#1E40AF] transition">
              RBAC & Shift Control
            </a>
            <a href="#ai-agents" className="hover:text-[#1E40AF] transition">
              Autonomous AI
            </a>
            <a href="#faq" className="hover:text-[#1E40AF] transition">
              FAQ & AEO
            </a>
            <a href="#knowledge-base" className="hover:text-[#1E40AF] transition">
              Support
            </a>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigateTo('/app/login')}
              className="text-xs font-bold text-slate-700 hover:text-slate-900 px-3 py-2 rounded-lg transition cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/app/signup')}
              className="text-xs font-bold text-white bg-[#1E40AF] hover:bg-blue-800 px-4 py-2 rounded-xl shadow-xs transition-all hover:scale-[1.02] cursor-pointer flex items-center gap-1.5"
            >
              <span>Start Free Branch Trial</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* SECTION B: DYNAMIC INTERACTIVE HERO SECTION (7/5 SPLIT GRID)              */}
      {/* ========================================================================= */}
      <section className="relative overflow-hidden pt-12 pb-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-gradient-to-b from-white via-slate-50/50 to-[#F8FAFC]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Column (7 Columns - Compelling Value Proposition) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50/80 border border-blue-200/80 text-blue-800 text-xs font-mono font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>PAN-AFRICAN ENTERPRISE POS &amp; FINANCIAL OS • NGA | KEN | GHA</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-950 leading-[1.12]">
              Stop sharing your corporate bank credentials with cashiers just to verify a transfer.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Eliminate the 5-minute queue bottleneck caused by manual phone calls and WhatsApp screenshot verification. PaySyncOS bridges your checkout counters, barcode scanners, and kitchen displays directly to{' '}
              <strong className="text-slate-900 font-bold">Moniepoint</strong>,{' '}
              <strong className="text-slate-900 font-bold">OPay</strong>,{' '}
              <strong className="text-slate-900 font-bold">Squad</strong>,{' '}
              <strong className="text-slate-900 font-bold">M-Pesa</strong>, and{' '}
              <strong className="text-slate-900 font-bold">MTN MoMo</strong>—locking cash drawers until webhooks cryptographically confirm every kobo while insulating your reserves from floor staff.
            </p>

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <button
                type="button"
                onClick={() => navigateTo('/app/signup')}
                className="flex items-center gap-2 px-6 py-3.5 bg-[#1E40AF] hover:bg-blue-800 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-900/10 hover:shadow-lg transition cursor-pointer"
              >
                <span>Deploy Free Store Branch Trial</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <a
                href="#solutions"
                className="flex items-center gap-2 px-5 py-3.5 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-bold border border-[#E2E8F0] shadow-2xs transition cursor-pointer"
              >
                <Terminal className="w-4 h-4 text-blue-600" />
                <span>Explore Live Platform Features</span>
              </a>

              <button
                type="button"
                onClick={() => navigateTo('/app/pos', 'cashier')}
                className="flex items-center gap-2 px-4 py-3.5 text-slate-600 hover:text-blue-700 text-sm font-semibold transition cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>Launch Live POS Till</span>
              </button>
            </div>

            {/* Architecture Proof Metrics */}
            <div className="pt-6 grid grid-cols-3 gap-4 border-t border-[#E2E8F0] text-xs">
              <div>
                <div className="font-mono text-xl font-extrabold text-slate-900 tracking-tight">0.0%</div>
                <div className="text-slate-500 font-medium mt-0.5">Fake Alert Losses</div>
                <div className="text-[10px] text-emerald-600 font-semibold">Hardware locked till verified</div>
              </div>
              <div>
                <div className="font-mono text-xl font-extrabold text-slate-900 tracking-tight">&lt; 180ms</div>
                <div className="text-slate-500 font-medium mt-0.5">Webhook Latency</div>
                <div className="text-[10px] text-blue-600 font-semibold">HMAC-SHA512 verified</div>
              </div>
              <div>
                <div className="font-mono text-xl font-extrabold text-slate-900 tracking-tight">T+0</div>
                <div className="text-slate-500 font-medium mt-0.5">Direct Settlement</div>
                <div className="text-[10px] text-slate-600 font-semibold">Straight into store account</div>
              </div>
            </div>
          </div>

          {/* Right Column (5 Columns) — Dynamic Multi-Feature Hero Switcher */}
          <div className="lg:col-span-5">
            <div className="bg-[#0A0F1D] rounded-2xl p-5 text-white shadow-2xl border border-slate-800 relative space-y-4">
              {/* Feature Tab Switcher Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-800 gap-2">
                <div className="flex items-center gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveHeroTab('pos')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeHeroTab === 'pos'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>⚡ POS &amp; Webhook</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveHeroTab('cfo')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeHeroTab === 'cfo'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Bot className="w-3.5 h-3.5 text-emerald-300" />
                    <span>🤖 WhatsApp AI CFO</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveHeroTab('qsr')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeHeroTab === 'qsr'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Utensils className="w-3.5 h-3.5 text-amber-300" />
                    <span>🍗 QSR &amp; Inventory</span>
                  </button>
                </div>
                <span className="hidden sm:inline-block text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold shrink-0">
                  LIVE DEMO
                </span>
              </div>

              {/* ============================================================= */}
              {/* TAB 1: POS & WEBHOOK TERMINAL SIMULATOR                       */}
              {/* ============================================================= */}
              {activeHeroTab === 'pos' && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-emerald-400" />
                      <span className="font-mono font-bold text-slate-200">TERMINAL CLOUD PUSH</span>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                      Cloud ECR v2.4
                    </span>
                  </div>

                  {/* Counter Hardware State */}
                  <div className="bg-slate-900/90 rounded-xl p-3.5 border border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between items-center text-slate-400">
                      <span>Checkout Counter #01</span>
                      <span className="text-emerald-400 font-mono">● Bound (SN: MP-8839201)</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-slate-300 text-xs">Target POS Device:</span>
                      <span className="font-semibold text-white">Moniepoint Android Smart POS</span>
                    </div>
                    <div className="flex justify-between items-baseline border-t border-slate-800 pt-2">
                      <span className="text-slate-400 text-xs">Simulated Cart Total:</span>
                      <span className="font-mono text-2xl font-black text-white">
                        ₦{simulatedAmount.toLocaleString()}.00
                      </span>
                    </div>
                  </div>

                  {/* Action Button: Push to Terminal */}
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={simulationState === 'pushing'}
                      onClick={() => handleRunSimulator(simulatedAmount)}
                      aria-label="Push simulated amount to Moniepoint Terminal #1"
                      className={`w-full py-3.5 px-4 rounded-xl font-mono text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
                        simulationState === 'pushing'
                          ? 'bg-amber-600 text-white animate-pulse'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      }`}
                    >
                      <Zap className="w-4 h-4" />
                      <span>
                        {simulationState === 'pushing'
                          ? 'Beaming to Terminal & Awaiting Webhook...'
                          : `Push ₦${simulatedAmount.toLocaleString()} to Moniepoint Terminal #1`}
                      </span>
                    </button>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 font-mono">
                      <span>Or test preset:</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleRunSimulator(14500)}
                          className="hover:text-emerald-300 underline cursor-pointer"
                        >
                          ₦14,500
                        </button>
                        <span>|</span>
                        <button
                          type="button"
                          onClick={() => handleRunSimulator(28500)}
                          className="hover:text-emerald-300 underline cursor-pointer"
                        >
                          ₦28,500
                        </button>
                        <span>|</span>
                        <button
                          type="button"
                          onClick={() => handleRunSimulator(45000)}
                          className="hover:text-emerald-300 underline cursor-pointer"
                        >
                          ₦45,000
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Verified Green Thermal Receipt Output */}
                  {simulationState === 'verified' && simulationData && (
                    <div className="bg-slate-950 rounded-xl p-4 border border-emerald-500/40 space-y-3 font-mono text-xs animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-emerald-400 font-bold">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle className="w-4 h-4 text-emerald-400" />
                          <span>WEBHOOK CONFIRMED ({simulationData.latencyMs}ms)</span>
                        </div>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded">
                          PRINT PERMITTED
                        </span>
                      </div>

                      <div className="space-y-1 text-slate-300 text-[11px]">
                        <div className="flex justify-between">
                          <span className="text-slate-500">Merchant:</span>
                          <span className="text-white font-semibold">{simulationData.merchantName}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">RRN / Session ID:</span>
                          <span className="text-white">{simulationData.rrn}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Auth Code:</span>
                          <span className="text-emerald-400 font-bold">{simulationData.authCode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Card PAN:</span>
                          <span className="text-slate-200">{simulationData.cardPanMasked}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Net Amount Paid:</span>
                          <span className="text-white font-bold">₦{simulationData.amount.toLocaleString()}.00</span>
                        </div>
                      </div>

                      {/* Cryptographic SHA-512 Hash Preview */}
                      <div className="bg-slate-900 p-2 rounded border border-slate-800 text-[10px] text-slate-400 space-y-0.5">
                        <div className="text-slate-500 uppercase font-semibold">HMAC-SHA512 Signature Verified:</div>
                        <div className="truncate text-emerald-300">{simulationData.hmacSignature}</div>
                      </div>

                      <div className="text-[10px] text-slate-400 italic flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-amber-400" />
                        <span>Voice audio alerted: &quot;{simulationData.spokenText}&quot;</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ============================================================= */}
              {/* TAB 2: WHATSAPP AI CFO SIMULATOR                             */}
              {/* ============================================================= */}
              {activeHeroTab === 'cfo' && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  {/* WhatsApp Profile Header */}
                  <div className="bg-[#0B1E19] border border-emerald-900/60 p-3 rounded-xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="relative">
                        <div className="w-8 h-8 rounded-full bg-emerald-600 flex items-center justify-center text-white">
                          <Bot className="w-4 h-4" />
                        </div>
                        <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0B1E19]" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>PaySync AI CFO</span>
                          <span className="text-[9px] bg-emerald-500/20 text-emerald-300 font-mono px-1 py-0.2 rounded">
                            Autonomous
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-400/80 font-mono">
                          Online • Direct General Ledger &amp; Bank Feeds
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      title="Speak latest financial summary"
                      onClick={() => {
                        const last = cfoMessages[cfoMessages.length - 1];
                        if (last?.audioAlertText) speakAlert(last.audioAlertText);
                      }}
                      className="p-1.5 rounded-lg bg-emerald-900/50 hover:bg-emerald-800 text-emerald-300 transition cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* WhatsApp Encryption Security Banner */}
                  <div className="bg-slate-900/70 border border-slate-800 py-1 px-2.5 rounded-lg text-center text-[10px] text-slate-400 font-mono flex items-center justify-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    <span>End-to-end encrypted financial intelligence. Bank feeds synced in real-time.</span>
                  </div>

                  {/* Sample Query Fast-Click Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[10px] font-mono no-scrollbar">
                    <span className="text-slate-500 shrink-0">Ask CFO:</span>
                    <button
                      type="button"
                      onClick={() => handleAskCfo(CFO_SAMPLE_QUERIES[0].query)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 transition cursor-pointer"
                    >
                      💰 Net Profit Today
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAskCfo(CFO_SAMPLE_QUERIES[1].query)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 transition cursor-pointer"
                    >
                      📍 Ikeja Friday Growth
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAskCfo(CFO_SAMPLE_QUERIES[2].query)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 transition cursor-pointer"
                    >
                      ⚠️ Till Shortages
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAskCfo(CFO_SAMPLE_QUERIES[3].query)}
                      className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0 transition cursor-pointer"
                    >
                      📈 Margin Leakage
                    </button>
                  </div>

                  {/* Message Stream */}
                  <div className="max-h-[220px] overflow-y-auto space-y-2.5 pr-1 text-xs">
                    {cfoMessages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[90%] p-3 rounded-2xl ${
                            msg.sender === 'user'
                              ? 'bg-[#005C4B] text-white rounded-tr-xs'
                              : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-xs'
                          }`}
                        >
                          <p className="text-xs leading-relaxed">{msg.text}</p>

                          {/* Render Financial Metric Chips if present */}
                          {msg.metrics && msg.metrics.length > 0 && (
                            <div className="grid grid-cols-2 gap-1.5 mt-2.5 pt-2 border-t border-slate-800/80">
                              {msg.metrics.map((m, mIdx) => (
                                <div key={mIdx} className="bg-slate-950/70 p-1.5 rounded-lg border border-slate-800">
                                  <div className="text-[10px] text-slate-400">{m.label}</div>
                                  <div className={`font-mono text-xs font-black ${m.color}`}>{m.value}</div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div
                            className={`flex items-center gap-1 text-[9px] mt-1 font-mono ${
                              msg.sender === 'user' ? 'justify-end text-emerald-200/80' : 'justify-start text-slate-500'
                            }`}
                          >
                            <span>{msg.time}</span>
                            {msg.sender === 'user' && <CheckCheck className="w-3 h-3 text-cyan-300" />}
                          </div>
                        </div>
                      </div>
                    ))}

                    {/* Typing state */}
                    {isCfoTyping && (
                      <div className="flex items-center gap-2 p-2.5 bg-slate-900 border border-slate-800 rounded-2xl rounded-tl-xs max-w-[70%] text-slate-400 text-xs font-mono animate-pulse">
                        <Bot className="w-3.5 h-3.5 text-emerald-400 animate-spin" />
                        <span>AI CFO crunching branch ledgers...</span>
                      </div>
                    )}
                  </div>

                  {/* Input Row */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAskCfo(cfoQueryInput);
                    }}
                    className="flex items-center gap-2 pt-1 border-t border-slate-800"
                  >
                    <input
                      type="text"
                      value={cfoQueryInput}
                      onChange={(e) => setCfoQueryInput(e.target.value)}
                      placeholder="Ask CFO (e.g. diesel expenses, margin leakage)..."
                      className="flex-1 bg-slate-900 text-white placeholder-slate-500 text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-hidden focus:border-emerald-500 font-sans"
                    />
                    <button
                      type="submit"
                      disabled={!cfoQueryInput.trim() || isCfoTyping}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              )}

              {/* ============================================================= */}
              {/* TAB 3: QSR & COMMISSARY KITCHEN DISPLAY SYSTEM (KDS)          */}
              {/* ============================================================= */}
              {activeHeroTab === 'qsr' && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  {/* KDS Header & Station Routing */}
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-xs">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-500 animate-pulse" />
                      <span className="font-mono font-bold text-slate-200">KDS ROUTER • STATION 01</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-mono">
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">
                        ● TAKEAWAY
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold">
                        ● DINE-IN
                      </span>
                    </div>
                  </div>

                  {/* Dual-Queue Orders List */}
                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {heroKdsOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className={`p-3 rounded-xl border transition ${
                          ord.status === 'READY'
                            ? 'bg-emerald-950/40 border-emerald-500/50'
                            : ord.status === 'DISPATCHED'
                            ? 'bg-slate-900/40 border-slate-800 opacity-60'
                            : 'bg-slate-900 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-black text-white">{ord.token}</span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-bold uppercase ${
                                ord.type === 'TAKEAWAY'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-blue-500/20 text-blue-300'
                              }`}
                            >
                              {ord.type}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-400" />
                              {Math.floor(ord.timerSeconds / 60)}m {ord.timerSeconds % 60}s
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleKdsOrderStatus(ord.id)}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                                ord.status === 'PREPARING'
                                  ? 'bg-amber-600 hover:bg-amber-500 text-white'
                                  : ord.status === 'READY'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {ord.status === 'PREPARING'
                                ? 'Mark Ready'
                                : ord.status === 'READY'
                                ? 'Dispatched ✓'
                                : 'Reopen'}
                            </button>
                          </div>
                        </div>

                        <div className="mt-1 text-[11px] text-slate-300 truncate">
                          {ord.items.join(' • ')}
                        </div>

                        <div className="flex justify-between items-center text-[10px] text-slate-400 font-mono mt-1 pt-1 border-t border-slate-800/60">
                          <span>Route: {ord.destination}</span>
                          <span className="font-bold text-white">₦{ord.total.toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Central Commissary Transfer Sync Ticker */}
                  <div className="bg-slate-950 p-2.5 rounded-xl border border-slate-800 space-y-1.5 font-mono text-[10px]">
                    <div className="flex items-center justify-between text-slate-400">
                      <div className="flex items-center gap-1.5 text-amber-400 font-bold">
                        <Package className="w-3.5 h-3.5 text-amber-400" />
                        <span>COMMISSARY YIELD RECONCILIATION</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleTriggerCommissarySync}
                        className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                        title="Simulate central kitchen stock transfer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Sync</span>
                      </button>
                    </div>
                    <div className="text-emerald-400 truncate">
                      {commissarySyncText}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION C: THE MULTI-INDUSTRY MODE SWITCHER (RETAIL, QSR & PHARMACY)      */}
      {/* ========================================================================= */}
      <section id="solutions" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider">
              <span>Multi-Vertical Operating Architecture</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              One Unified OS. Built for High-Velocity African Commerce.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Supermarket checkout counters, high-throughput fast-food kitchens, and regulated pharmacies operate completely differently. PaySyncOS adapts its workspace instantly.
            </p>
          </div>

          {/* Interactive Mode Tabs */}
          <div className="flex justify-center">
            <div className="inline-flex p-1.5 bg-slate-100 rounded-2xl border border-slate-200 gap-1.5 max-w-full overflow-x-auto">
              {(['retail', 'qsr', 'pharmacy'] as IndustryModeKey[]).map((modeKey) => {
                const mode = INDUSTRY_MODES[modeKey];
                const isActive = activeIndustry === modeKey;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setActiveIndustry(modeKey)}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-sm border border-slate-200/80 ring-1 ring-slate-900/5'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    {modeKey === 'retail' && <Store className="w-4 h-4 text-blue-600" />}
                    {modeKey === 'qsr' && <Utensils className="w-4 h-4 text-amber-600" />}
                    {modeKey === 'pharmacy' && <ShieldAlert className="w-4 h-4 text-emerald-600" />}
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Mode Interactive Workspace Showcase */}
          {(() => {
            const currentMode = INDUSTRY_MODES[activeIndustry];
            return (
              <div className="bg-[#F8FAFC] rounded-2xl p-6 sm:p-8 border border-[#E2E8F0] shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                {/* Left Overview */}
                <div className="lg:col-span-6 space-y-5">
                  <div className="inline-block px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 text-[11px] font-mono font-bold">
                    {currentMode.badge}
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                    {currentMode.previewHeadline}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {currentMode.previewSubtext}
                  </p>

                  <div className="space-y-2.5 pt-2">
                    {currentMode.features.map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                        <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>

                  {/* Performance Indicators */}
                  <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200">
                    {currentMode.metrics.map((m, idx) => (
                      <div key={idx} className="bg-white p-3 rounded-xl border border-slate-200">
                        <div className="font-mono text-base font-extrabold text-slate-900">{m.value}</div>
                        <div className="text-[11px] font-bold text-slate-700 mt-0.5">{m.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{m.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right Interactive Mock Display */}
                <div className="lg:col-span-6">
                  <div className="bg-white rounded-xl border border-slate-200 shadow-md p-5 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 text-xs font-semibold text-slate-700">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                        <span>Active Counter View: {currentMode.label}</span>
                      </div>
                      <span className="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-600">
                        Real-time Data
                      </span>
                    </div>

                    <div className="space-y-2">
                      {currentMode.sampleItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:bg-slate-100/60 transition"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{item.name}</div>
                            <div className="text-[10px] font-mono text-slate-500">
                              SKU: {item.sku} • {item.stockOrBatch}
                            </div>
                          </div>
                          <div className="font-mono text-xs font-extrabold text-slate-900">
                            ₦{item.price.toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="bg-blue-50/70 p-3.5 rounded-xl border border-blue-200 text-xs text-blue-900 flex items-center justify-between">
                      <div>
                        <span className="font-bold">Ready to see it in action?</span>
                        <p className="text-[11px] text-blue-700">Experience this workflow inside our live simulator.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTo('/app/pos', 'cashier')}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        Launch POS
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION D: REGIONAL PAYMENT RAILS & HARDWARE HUB MATRIX                   */}
      {/* ========================================================================= */}
      <section id="regional-rails" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-slate-50">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase font-mono">
              <span>LOCAL SOVEREIGN PAYMENT RAILS</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Native Fintech Integrations. Zero Intermediary Lag.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              We connect straight to regional clearing switches without brittle third-party scraping. Configure multiple country profiles across your enterprise subsidiaries.
            </p>
          </div>

          {/* Regional Table */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3.5 px-5">Country & Currency</th>
                    <th className="py-3.5 px-5">Integrated Payment Channels</th>
                    <th className="py-3.5 px-4">Settlement Window</th>
                    <th className="py-3.5 px-4">Cloud ECR Push</th>
                    <th className="py-3.5 px-5">Cryptographic Security</th>
                    <th className="py-3.5 px-5">Fee Structure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {REGIONAL_PAYMENT_RAILS.map((rail, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition">
                      <td className="py-4 px-5 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{rail.flag}</span>
                          <div>
                            <div>{rail.country}</div>
                            <span className="text-[10px] font-mono text-slate-500 font-normal">
                              {rail.currency}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="space-y-1">
                          {rail.gateways.map((g, gIdx) => (
                            <div key={gIdx} className="flex items-center gap-1.5 text-slate-900">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                              <span>{g}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono font-bold text-emerald-600">
                        {rail.settlementTime}
                      </td>
                      <td className="py-4 px-4 font-mono">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          <Check className="w-3 h-3 text-blue-600" />
                          <span>Active</span>
                        </span>
                      </td>
                      <td className="py-4 px-5 font-mono text-[11px] text-slate-600">
                        {rail.securityStandard}
                      </td>
                      <td className="py-4 px-5 font-mono font-semibold text-slate-900">
                        {rail.feeStructure}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION E: EMBEDDED FINANCIAL SERVICES & INSURANCE GRID                   */}
      {/* ========================================================================= */}
      <section id="embedded-finance" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase font-mono">
              <span>EMBEDDED RETAIL BANKING & PROTECTION</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Turn Daily Counter Turnover into Working Capital.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Traditional African commercial banks demand landed deeds and months of paperwork. PaySyncOS underwrites working capital directly off verified transaction webhooks.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Feature 1: Working Capital Loans (MCAs) */}
            <div className="bg-[#F8FAFC] p-6 rounded-2xl border border-[#E2E8F0] space-y-4 hover:shadow-md transition">
              <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Coins className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Automated Working Capital (MCAs)
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Stores with 45+ days of verified POS webhook volume qualify for instant credit lines up to <strong className="text-slate-900 font-mono">₦15,000,000</strong>. Automatic micro-repayments calculated as a small percentage of daily cash-ins.
              </p>
              <div className="pt-2 text-[11px] font-mono text-blue-700 font-bold flex items-center gap-1">
                <span>Algorithmic Underwriting • No Paper Statements</span>
              </div>
            </div>

            {/* Feature 2: PaySync Retail Shield */}
            <div className="bg-[#F8FAFC] p-6 rounded-2xl border border-[#E2E8F0] space-y-4 hover:shadow-md transition">
              <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                PaySync Retail Shield Micro-Insurance
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Embedded protection for physical retail premises. Micro-premiums calculated per invoice (approx. ₦15/carton) cover market stall fires, seasonal flood damage, and documented cashier drawer shrinkage.
              </p>
              <div className="pt-2 text-[11px] font-mono text-emerald-700 font-bold flex items-center gap-1">
                <span>Instant Claim Adjudication via CCTV + POS Audit</span>
              </div>
            </div>

            {/* Feature 3: Inflation-Hedging Vaults */}
            <div className="bg-[#F8FAFC] p-6 rounded-2xl border border-[#E2E8F0] space-y-4 hover:shadow-md transition">
              <div className="w-11 h-11 rounded-xl bg-amber-600 text-white flex items-center justify-center">
                <TrendingUp className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Inflation-Hedging Merchant Vaults
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Protect store margins from Naira or Cedi currency devaluation. Automatically sweep end-of-day profits into USD stablecoin reserves or wholesale bulk supplier forward contracts.
              </p>
              <div className="pt-2 text-[11px] font-mono text-amber-700 font-bold flex items-center gap-1">
                <span>Automated FX Hedge • Forward Inventory Lock</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION F: ROLE-BASED ACCESS CONTROL (RBAC) & SHIFT SECURITY              */}
      {/* ========================================================================= */}
      <section id="rbac-security" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-slate-50">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200 text-slate-800 text-xs font-bold uppercase font-mono">
              <span>ZERO-TRUST INTERNAL SECURITY</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Strict Floor Cashier Isolation. Full Owner Visibility.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Floor cashiers see only their active checkout till and mandatory starting float. Store profits, supplier cost prices, and bank account balances remain completely invisible.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
            {/* Cashier Boundary Card */}
            <div className="bg-white p-7 rounded-2xl border border-[#E2E8F0] shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                    TILL
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Role A: Floor Cashier</h4>
                    <span className="text-[11px] text-slate-500 font-mono">Restricted to /app/pos</span>
                  </div>
                </div>
                <span className="text-[10px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                  Active Till Locked
                </span>
              </div>

              <ul className="space-y-3 text-xs text-slate-700">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Mandatory Starting Float declaration (₦10,000 preset) before processing sales</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Barcode rapid scanner & dynamic NUBAN bank transfer listeners</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span><strong>Zero Access</strong> to store cost prices (COGS), profit margins, or bank balances</span>
                </li>
                <li className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>Line-item voids and basket cancellations require a 4-digit supervisor PIN</span>
                </li>
              </ul>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-[11px] text-slate-600">
                <strong>Shift Handover:</strong> Cashiers close their shift by counting physical cash drawer notes. Variances &ge; ₦2,000 trigger automated supervisor audit alerts.
              </div>
            </div>

            {/* Business Owner Boundary Card */}
            <div className="bg-slate-900 text-white p-7 rounded-2xl border border-slate-800 shadow-md space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                    ROOT
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Role C: Business Owner / Admin</h4>
                    <span className="text-[11px] text-slate-400 font-mono">Unrestricted Root Scope</span>
                  </div>
                </div>
                <span className="text-[10px] font-mono bg-blue-500/20 text-blue-300 border border-blue-400/30 px-2 py-0.5 rounded font-bold">
                  Root Admin
                </span>
              </div>

              <ul className="space-y-3 text-xs text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Consolidated Multi-Branch P&L statements with net margins and FIRS tax reports</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Payment rail credentials configuration (Moniepoint, OPay, Squad, M-Pesa API keys)</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Staff role assignment, 4-digit supervisor PIN resets, and drawer discrepancy audits</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Autonomous AI CFO Copilot on WhatsApp for conversational night-time insights</span>
                </li>
              </ul>

              <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[11px] text-slate-400">
                <strong>Multi-Branch Federation:</strong> Toggle between Ikeja, Alaba Wholesale, and Uyo branches without separate logins.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION G: AI AUTONOMOUS AGENTS SHOWCASE                                  */}
      {/* ========================================================================= */}
      <section id="ai-agents" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase font-mono">
              <Bot className="w-3.5 h-3.5 text-blue-600" />
              <span>FOUR AUTONOMOUS COPILOTS</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              AI Built for the Realities of African Commerce.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Not a generic chatbot. PaySyncOS agents monitor supplier cost changes, audit till discrepancies, and report directly to your personal WhatsApp.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Agent 1: Natural Language CFO */}
            <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] space-y-3 hover:border-blue-400 transition">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Natural Language CFO</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                WhatsApp-native assistant. Send a voice note or text at 10 PM: <em>&quot;How much did Ikeja make today versus last Friday?&quot;</em> and receive instant audio summaries.
              </p>
              <div className="text-[10px] font-mono text-blue-700 font-bold">WhatsApp Voice & Text Native</div>
            </div>

            {/* Agent 2: Margin & Inflation Sentinel */}
            <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] space-y-3 hover:border-amber-400 transition">
              <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center font-bold">
                <TrendingUp className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Margin & Inflation Sentinel</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                When raw food or Indomie carton wholesale costs rise, it recalculates shelf prices across branches to protect your 18% net margin threshold automatically.
              </p>
              <div className="text-[10px] font-mono text-amber-700 font-bold">Automatic Price Safeguard</div>
            </div>

            {/* Agent 3: Internal Leakage Auditor */}
            <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] space-y-3 hover:border-rose-400 transition">
              <div className="w-10 h-10 rounded-xl bg-rose-600 text-white flex items-center justify-center font-bold">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Internal Leakage Auditor</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Detects cashier cart void spikes, cash drawer reconciliation shortages over ₦2,000, and off-hour inventory transfers before theft impacts the bottom line.
              </p>
              <div className="text-[10px] font-mono text-rose-700 font-bold">Automated Fraud Alerting</div>
            </div>

            {/* Agent 4: Predictive WhatsApp Loyalty */}
            <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] space-y-3 hover:border-emerald-400 transition">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Predictive WhatsApp Loyalty</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analyzes customer purchase frequencies and auto-dispatches WhatsApp restock reminders to wholesale buyers right before their usual order cycle.
              </p>
              <div className="text-[10px] font-mono text-emerald-700 font-bold">+24% Repeat Wholesale Retention</div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 3: COMPREHENSIVE FAQ & AEO (ANSWER ENGINE OPTIMIZATION) SECTION   */}
      {/* ========================================================================= */}
      <section id="faq" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-slate-50">
        <div className="max-w-4xl mx-auto space-y-10">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold uppercase font-mono">
              <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
              <span>KNOWLEDGE HUB & FREQUENTLY ASKED QUESTIONS</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Direct Answers to Critical Architectural Questions.
            </h2>
            <p className="text-sm text-slate-600">
              Clear, authoritative explanations indexed for search engines, AI answer engines, and business decision makers.
            </p>
          </div>

          {/* Clean Expandable Accordion */}
          <div className="space-y-4">
            {LANDING_FAQS.map((faq) => {
              const isOpen = !!openFaqIds[faq.id];
              return (
                <div
                  key={faq.id}
                  className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(faq.id)}
                    aria-expanded={isOpen}
                    className="w-full text-left p-5 sm:p-6 flex items-start justify-between gap-4 cursor-pointer hover:bg-slate-50/60 transition"
                  >
                    <div className="space-y-1">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                        {faq.tag}
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 pt-1">
                        {faq.question}
                      </h3>
                      {!isOpen && (
                        <p className="text-xs text-slate-500 line-clamp-1">
                          {faq.shortAnswer}
                        </p>
                      )}
                    </div>
                    <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-1">
                      {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-6 pt-1 text-xs sm:text-sm text-slate-700 leading-relaxed border-t border-slate-100 space-y-3 bg-slate-50/50">
                      <div className="p-3 bg-blue-50/70 border border-blue-200/60 rounded-xl font-semibold text-blue-900 text-xs">
                        {faq.shortAnswer}
                      </div>
                      <p>{faq.detailedAnswer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 4: SUPPORT CENTER & KNOWLEDGE BASE HUB                            */}
      {/* ========================================================================= */}
      <section id="knowledge-base" className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-white">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-3xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-bold uppercase font-mono">
              <Headphones className="w-3.5 h-3.5 text-blue-600" />
              <span>SUPPORT & TECHNICAL KNOWLEDGE BASE</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              We Stand Behind Every Counter Rush Hour.
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Browse technical deployment guides or connect immediately with our engineering operations team.
            </p>
          </div>

          {/* Categorized Knowledge Topics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {SUPPORT_CATEGORIES.map((cat, idx) => (
              <div
                key={idx}
                className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] space-y-3 hover:shadow-md transition"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs">
                  {cat.iconName === 'Printer' && <Printer className="w-4 h-4" />}
                  {cat.iconName === 'Terminal' && <Terminal className="w-4 h-4" />}
                  {cat.iconName === 'Users' && <Users className="w-4 h-4" />}
                  {cat.iconName === 'Globe' && <Globe className="w-4 h-4" />}
                </div>
                <h4 className="text-sm font-bold text-slate-900">{cat.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{cat.description}</p>
                <div className="border-t border-slate-200 pt-3 text-[11px] text-blue-700 font-semibold space-y-1">
                  <div className="text-[10px] text-slate-500 uppercase font-mono">Featured Tutorial:</div>
                  <div className="truncate font-bold">&quot;{cat.featuredArticle}&quot;</div>
                  <div className="text-[10px] text-slate-400">{cat.articlesCount} documentation guides</div>
                </div>
              </div>
            ))}
          </div>

          {/* Direct Action Help Channels */}
          <div className="bg-[#0A0F1D] text-white p-7 rounded-2xl border border-slate-800 shadow-xl grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold tracking-wider">
                Direct Merchant Assistance
              </span>
              <h3 className="text-lg font-bold text-white">Need Live Deployment Help?</h3>
              <p className="text-xs text-slate-400">
                Connect directly with our Pan-African support desk based in Lagos, Nairobi, and Accra.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row md:col-span-2 gap-3 justify-end">
              <button
                type="button"
                onClick={() => setIsContactModalOpen(true)}
                className="px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Live In-App Chat Desk</span>
              </button>

              <a
                href="https://wa.me/2348000000000?text=Hello%20PaySyncOS%20Support"
                target="_blank"
                rel="noreferrer"
                className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition"
              >
                <Smartphone className="w-4 h-4" />
                <span>WhatsApp Merchant Helpdesk</span>
              </a>

              <div className="bg-slate-900 px-4 py-2.5 rounded-xl border border-slate-800 text-xs text-slate-300 flex flex-col justify-center">
                <span className="text-[10px] text-slate-500 font-mono">Technical Hotline:</span>
                <span className="font-mono font-bold text-white">+234 (1) 888-7297</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* SECTION 5: OFFICIAL SOCIAL MEDIA & COMMUNITY HUBS                         */}
      {/* ========================================================================= */}
      <section className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#E2E8F0] bg-slate-50">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xl font-bold text-slate-900">Official Social Media & Community Hubs</h3>
              <p className="text-xs text-slate-600">
                Real-time network status, video tutorials, and merchant engineering roundtables.
              </p>
            </div>
            <div className="text-xs font-mono text-slate-500">
              Community Status: <strong className="text-emerald-600">14,200+ Active Merchants</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* X / Twitter */}
            <a
              href="https://x.com"
              target="_blank"
              rel="noreferrer"
              className="bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-slate-400 transition flex items-center justify-between group"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 group-hover:text-blue-600">X (Twitter)</div>
                <div className="text-[11px] font-mono text-slate-500">@PaySyncOS</div>
                <div className="text-[10px] text-slate-400 mt-1">Status & release notes</div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </a>

            {/* LinkedIn */}
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noreferrer"
              className="bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-slate-400 transition flex items-center justify-between group"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 group-hover:text-blue-600">LinkedIn</div>
                <div className="text-[11px] font-mono text-slate-500">PaySync POS & OS</div>
                <div className="text-[10px] text-slate-400 mt-1">Enterprise case studies</div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </a>

            {/* YouTube */}
            <a
              href="https://youtube.com"
              target="_blank"
              rel="noreferrer"
              className="bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-slate-400 transition flex items-center justify-between group"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 group-hover:text-blue-600">YouTube</div>
                <div className="text-[11px] font-mono text-slate-500">PaySyncOS Academy</div>
                <div className="text-[10px] text-slate-400 mt-1">Hardware guides & setup</div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </a>

            {/* Community Telegram / WhatsApp */}
            <a
              href="https://telegram.org"
              target="_blank"
              rel="noreferrer"
              className="bg-white p-4 rounded-xl border border-[#E2E8F0] hover:border-slate-400 transition flex items-center justify-between group"
            >
              <div>
                <div className="font-bold text-xs text-slate-900 group-hover:text-blue-600">Community Channel</div>
                <div className="text-[11px] font-mono text-slate-500">PaySyncOS Africa</div>
                <div className="text-[10px] text-slate-400 mt-1">Developer & merchant forum</div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
            </a>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* FINAL HIGH-CONVERSION CTA FOOTER                                          */}
      {/* ========================================================================= */}
      <footer className="bg-white border-t border-[#E2E8F0] pt-14 pb-12 px-4 sm:px-6 lg:px-8 text-xs text-slate-600">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
            <div className="md:col-span-2 space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#1E40AF] text-white flex items-center justify-center font-bold text-sm">
                  ₦
                </div>
                <span className="font-extrabold text-base tracking-tight text-slate-900">
                  Pay<span className="text-[#1E40AF]">Sync</span>OS
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
                The high-performance retail and hospitality operating system for African commerce. Instant NIBSS bank transfers, Moniepoint POS, OPay, and M-Pesa push confirmations.
              </p>
              <div className="font-mono text-[10px] text-slate-400">
                Operating in Lagos, Abuja, Nairobi & Accra.
              </div>
            </div>

            <div>
              <div className="font-bold text-slate-900 uppercase text-[10px] tracking-wider mb-3">
                Industry Workspaces
              </div>
              <ul className="space-y-2 text-xs">
                <li><button type="button" onClick={() => { setActiveIndustry('retail'); window.scrollTo({ top: 800, behavior: 'smooth' }); }} className="hover:text-blue-600 cursor-pointer">Supermarket & Wholesale</button></li>
                <li><button type="button" onClick={() => { setActiveIndustry('qsr'); window.scrollTo({ top: 800, behavior: 'smooth' }); }} className="hover:text-blue-600 cursor-pointer">QSR Fast Food (Kilimanjaro)</button></li>
                <li><button type="button" onClick={() => { setActiveIndustry('pharmacy'); window.scrollTo({ top: 800, behavior: 'smooth' }); }} className="hover:text-blue-600 cursor-pointer">Pharmacy & Clinics (FEFO)</button></li>
                <li><a href="#embedded-finance" className="hover:text-blue-600">Retail Shield & Vaults</a></li>
              </ul>
            </div>

            <div>
              <div className="font-bold text-slate-900 uppercase text-[10px] tracking-wider mb-3">
                Regional Payment Rails
              </div>
              <ul className="space-y-2 text-xs">
                <li><span className="text-slate-700 font-semibold">🇳🇬 Nigeria:</span> Moniepoint, OPay, Squad</li>
                <li><span className="text-slate-700 font-semibold">🇰🇪 Kenya:</span> Safaricom M-Pesa Daraja</li>
                <li><span className="text-slate-700 font-semibold">🇬🇭 Ghana:</span> MTN MoMo & Telecel</li>
                <li><a href="#regional-rails" className="text-blue-600 hover:underline">Cloud ECR Protocol Docs</a></li>
              </ul>
            </div>

            <div>
              <div className="font-bold text-slate-900 uppercase text-[10px] tracking-wider mb-3">
                Enterprise & RBAC
              </div>
              <ul className="space-y-2 text-xs">
                <li><a href="#rbac-security" className="hover:text-blue-600">Cashier Isolation Guard</a></li>
                <li><a href="#rbac-security" className="hover:text-blue-600">Supervisor 4-Digit Overrides</a></li>
                <li><a href="#ai-agents" className="hover:text-blue-600">WhatsApp CFO Copilot</a></li>
                <li><a href="#faq" className="hover:text-blue-600">AEO Documentation</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
            <div>
              &copy; {new Date().getFullYear()} PaySyncOS Technologies Ltd. All rights reserved. Built for African high-volume merchants.
            </div>
            <div className="flex items-center gap-4">
              <span className="font-mono text-emerald-600">ISO 27001 & PCI-DSS L1 Compliant Architecture</span>
              <span>•</span>
              <a href="#knowledge-base" className="hover:text-slate-700">Support Desk</a>
            </div>
          </div>
        </div>
      </footer>

      {/* ========================================================================= */}
      {/* INTERACTIVE LIVE CHAT / CONTACT MODAL                                     */}
      {/* ========================================================================= */}
      {isContactModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">PaySyncOS Merchant Helpdesk</h3>
                  <span className="text-[10px] text-emerald-600 font-mono font-semibold">
                    ● Support Engineers Online
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsContactModalOpen(false);
                  setChatSubmitted(false);
                }}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {chatSubmitted ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center space-y-2">
                <CheckCircle className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-xs font-bold text-emerald-900">Message Dispatched</div>
                <p className="text-[11px] text-emerald-700">
                  Our on-duty systems engineer has received your inquiry. A confirmation alert was dispatched to your provided contact.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsContactModalOpen(false);
                    setChatSubmitted(false);
                  }}
                  className="px-4 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatMessage.trim()) return;
                  setChatSubmitted(true);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Store Name or Branch Location
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Eko Supermarket (Ikeja Branch)"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Phone or Email
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="0802 000 1111 or store@domain.com"
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Inquiry or Technical Question
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={chatMessage}
                    onChange={(e) => setChatMessage(e.target.value)}
                    placeholder="Tell us about your counter setup, POS models, or regional rails requirement..."
                    className="w-full text-xs px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsContactModalOpen(false)}
                    className="px-3 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#1E40AF] hover:bg-blue-800 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Send to Support Desk
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
