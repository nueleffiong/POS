import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  SettlementPartner,
  VirtualAccountMode,
  TerminalDevice,
} from '../types/paysync';
import {
  COUNTRY_PROFILES,
  CountryCode,
  ALL_PAYMENT_ADAPTERS,
  PaymentAdapter,
} from '../utils/paymentAdapters';
import {
  computeSimulatedSignature,
  validateGatewaySettings,
  validateNewTerminalBinding,
} from '../utils/paymentRailsLogic';
import { generateSessionId, generateRRN } from '../utils/reconciliation';
import {
  Building2,
  Cpu,
  ShieldCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Plus,
  Trash2,
  Radio,
  RefreshCw,
  AlertTriangle,
  Lock,
  Webhook,
  Zap,
  Check,
  X,
  Server,
  KeyRound,
  Copy,
  Globe,
  Smartphone,
  CreditCard,
  Sliders,
  ExternalLink,
} from 'lucide-react';

export const PaymentRailsHardwareHub: React.FC = () => {
  const {
    gatewaySettings,
    updateGatewaySettings,
    verifyWebhookConnection,
    terminals,
    bindTerminal,
    removeTerminal,
    webhookEvents,
    triggerWebhookEndpointRequest,
    simulateIncomingWebhook,
    activeBranch,
    selectedCountry,
    countryProfile,
    setCountryProfile,
    activeAdapters,
    togglePaymentAdapter,
    paymentAdapterSettings,
    updatePaymentAdapterSettings,
    testAdapterConnection,
    formatAmount,
    activeCurrency,
  } = usePaySync();

  // Form state for Section A: Gateway Settings
  const [primaryPartner, setPrimaryPartner] = useState<SettlementPartner>(
    gatewaySettings.primaryPartner
  );
  const [businessLegalName, setBusinessLegalName] = useState(
    gatewaySettings.businessLegalName
  );
  const [rcNumber, setRcNumber] = useState(gatewaySettings.rcNumber);
  const [monnifyContractCode, setMonnifyContractCode] = useState(
    gatewaySettings.monnifyContractCode
  );
  const [opayMerchantId, setOpayMerchantId] = useState(
    gatewaySettings.opayMerchantId
  );
  const [squadMerchantId, setSquadMerchantId] = useState(
    gatewaySettings.squadMerchantId || 'SQD-M-882910'
  );
  const [virtualAccountMode, setVirtualAccountMode] = useState<VirtualAccountMode>(
    gatewaySettings.virtualAccountMode
  );
  const [showMaskedCredential, setShowMaskedCredential] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  // Handshake verification state
  const [isVerifyingHandshake, setIsVerifyingHandshake] = useState(false);
  const [handshakeBannerMessage, setHandshakeBannerMessage] = useState<string | null>(
    null
  );
  const [gatewayFormError, setGatewayFormError] = useState<string | null>(null);

  // Section B: Terminal Binding & 3-Step Test Push state
  const [addTerminalModalOpen, setAddTerminalModalOpen] = useState(false);
  const [newTermProvider, setNewTermProvider] = useState<'Moniepoint' | 'OPay' | 'Squad GTCO'>(
    'Moniepoint'
  );
  const [newTermSn, setNewTermSn] = useState('MP-8839455');
  const [newTermCounter, setNewTermCounter] = useState(
    'Checkout Counter 1 - Front Desk'
  );
  const [modalError, setModalError] = useState<string | null>(null);

  // 3-Step Test Push State (both for modal and table rows)
  const [modalPushStep, setModalPushStep] = useState<0 | 1 | 2 | 3>(0);
  const [rowPushState, setRowPushState] = useState<{
    terminalId: string | null;
    step: 0 | 1 | 2 | 3;
  }>({ terminalId: null, step: 0 });

  // Section C: Webhook Endpoint Simulator Feedback
  const [lastWebhookFeedback, setLastWebhookFeedback] = useState<{
    accepted: boolean;
    httpStatus: number;
    message: string;
  } | null>(null);

  const [testingAdapterId, setTestingAdapterId] = useState<string | null>(null);
  const [adapterFilterRegion, setAdapterFilterRegion] = useState<CountryCode | 'ALL'>('ALL');

  // Active sub-tab filter ('all' shows all sections stacked cleanly)
  const [activeSubView, setActiveSubView] = useState<
    'all' | 'regional_adapters' | 'gateway' | 'terminals' | 'webhooks'
  >('all');

  // --- Handlers for Section A ---
  const handleVerifyAndSaveGateway = (e: React.FormEvent) => {
    e.preventDefault();
    setGatewayFormError(null);
    const updatedConfig = {
      ...gatewaySettings,
      primaryPartner,
      businessLegalName,
      rcNumber,
      monnifyContractCode,
      opayMerchantId,
      squadMerchantId,
      virtualAccountMode,
    };

    const validation = validateGatewaySettings(updatedConfig);
    if (!validation.valid) {
      setGatewayFormError(validation.error || 'Invalid configuration.');
      return;
    }

    setIsVerifyingHandshake(true);
    setHandshakeBannerMessage(null);

    setTimeout(() => {
      updateGatewaySettings({
        primaryPartner,
        businessLegalName,
        rcNumber,
        monnifyContractCode,
        opayMerchantId,
        squadMerchantId,
        virtualAccountMode,
        isWebhookVerified: true,
        lastVerifiedAt: Date.now(),
      });
      verifyWebhookConnection();
      setIsVerifyingHandshake(false);
      const partnerLabel =
        primaryPartner === 'squad_gtco'
          ? 'Squad (by GTCO) API sandbox (GTBank Direct Settlement Switch).'
          : primaryPartner === 'opay_business'
          ? 'OPay Business API sandbox.'
          : 'Monnify API sandbox.';
      setHandshakeBannerMessage(`Webhook connection active with ${partnerLabel}`);
    }, 650);
  };

  // --- Handlers for Section B: 3-Step Test Push ---
  const triggerModalTenNairaTestPush = () => {
    if (!newTermSn.trim()) {
      setModalError('Please enter a Terminal Serial Number (SN) first.');
      return;
    }
    setModalError(null);
    setModalPushStep(1);
    setTimeout(() => {
      setModalPushStep(2);
    }, 600);
    setTimeout(() => {
      setModalPushStep(3);
    }, 1250);
  };

  const triggerRowTenNairaTestPush = (term: TerminalDevice) => {
    setRowPushState({ terminalId: term.id, step: 1 });
    setTimeout(() => {
      setRowPushState({ terminalId: term.id, step: 2 });
    }, 550);
    setTimeout(() => {
      setRowPushState({ terminalId: term.id, step: 3 });
    }, 1150);
  };

  const handleAddTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    const check = validateNewTerminalBinding(
      newTermProvider,
      newTermSn,
      newTermCounter,
      terminals
    );
    if (!check.valid) {
      setModalError(check.error || 'Invalid terminal details.');
      return;
    }

    const displayName =
      newTermProvider === 'Moniepoint'
        ? 'Moniepoint Smart POS'
        : 'OPay Smart POS';
    bindTerminal(
      displayName,
      newTermSn.trim().toUpperCase(),
      newTermProvider,
      newTermProvider === 'Moniepoint' ? monnifyContractCode : opayMerchantId,
      newTermCounter.trim()
    );
    setAddTerminalModalOpen(false);
    setModalPushStep(0);
    setNewTermSn(
      newTermProvider === 'Moniepoint'
        ? `MP-${Math.floor(1000000 + Math.random() * 9000000)}`
        : `OPAY-SPOS-${Math.floor(1000 + Math.random() * 9000)}`
    );
  };

  // --- Handlers for Section C: Webhook Endpoint Simulation ---
  const handleSimulateMonnifyWebhook = () => {
    const session = generateSessionId();
    const rrn = generateRRN();
    const amt = 18500;
    const sig = computeSimulatedSignature('moniepoint', session, rrn, amt);

    const res = triggerWebhookEndpointRequest({
      endpoint: '/api/v1/webhooks/monnify',
      headers: { 'monnify-signature': sig },
      payload: {
        session_id: session,
        rrn,
        amount: amt,
        sender_name: 'Chinedu Eze',
        sender_bank: 'Moniepoint',
        invoice_id: `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
        channel: 'nip_transfer',
      },
    });

    setLastWebhookFeedback({
      accepted: res.accepted,
      httpStatus: res.httpStatus,
      message: `${res.httpStatus} OK — ${res.reason}`,
    });
  };

  const handleSimulateOpayWebhook = () => {
    const session = generateSessionId();
    const rrn = generateRRN();
    const amt = 24600;
    const sig = computeSimulatedSignature('opay', session, rrn, amt);

    const res = triggerWebhookEndpointRequest({
      endpoint: '/api/v1/webhooks/opay',
      headers: { 'opay-rsa-signature': sig },
      payload: {
        session_id: session,
        rrn,
        amount: amt,
        sender_name: 'Mrs. Folake Adeyemi',
        sender_bank: 'OPay Digital Services',
        invoice_id: `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
        channel: 'opay_pos',
      },
    });

    setLastWebhookFeedback({
      accepted: res.accepted,
      httpStatus: res.httpStatus,
      message: `${res.httpStatus} OK — ${res.reason}`,
    });
  };

  const handleSimulateSquadWebhook = () => {
    const session = generateSessionId();
    const rrn = generateRRN();
    const amt = 32500;
    const sig = computeSimulatedSignature('squad', session, rrn, amt);

    const res = triggerWebhookEndpointRequest({
      endpoint: '/api/v1/webhooks/squad',
      headers: { 'x-squad-signature': sig },
      payload: {
        session_id: session,
        rrn,
        amount: amt,
        sender_name: 'Babajide Adeleke',
        sender_bank: 'Guaranty Trust Bank (GTBank)',
        invoice_id: `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
        channel: 'squad_pos',
      },
    });

    setLastWebhookFeedback({
      accepted: res.accepted,
      httpStatus: res.httpStatus,
      message: `${res.httpStatus} OK — ${res.reason}`,
    });
  };

  const handleSimulateDuplicateReplayAttack = () => {
    const latestProcessed =
      webhookEvents.find((e) => e.status === 'processed') || webhookEvents[0];
    const dupSession =
      latestProcessed?.session_id || '999001261102129038472910482731';
    const dupRrn = latestProcessed?.rrn || '592018471928';
    const amt = latestProcessed?.amount || 23400;
    const sig = computeSimulatedSignature('moniepoint', dupSession, dupRrn, amt);

    const res = triggerWebhookEndpointRequest({
      endpoint: '/api/v1/webhooks/monnify',
      headers: { 'monnify-signature': sig },
      payload: {
        session_id: dupSession,
        rrn: dupRrn,
        amount: amt,
        sender_name: latestProcessed?.sender_name || 'Adebayo Musa',
        sender_bank: latestProcessed?.sender_bank || 'Access Bank',
        invoice_id: latestProcessed?.invoice_id || 'REC-1042',
        channel: 'nip_transfer',
      },
    });

    setLastWebhookFeedback({
      accepted: res.accepted,
      httpStatus: res.httpStatus,
      message: `${res.httpStatus} Conflict — ${res.reason}`,
    });
  };

  const handleSimulateInvalidSignatureAttack = () => {
    const session = generateSessionId();
    const rrn = generateRRN();
    const res = triggerWebhookEndpointRequest({
      endpoint: '/api/v1/webhooks/monnify',
      headers: { 'monnify-signature': 'tampered_forged_sha512_0000' },
      payload: {
        session_id: session,
        rrn,
        amount: 95000,
        sender_name: 'Forged Alert Sender',
        sender_bank: 'Unknown Switch',
        channel: 'nip_transfer',
      },
    });

    setLastWebhookFeedback({
      accepted: res.accepted,
      httpStatus: res.httpStatus,
      message: `${res.httpStatus} Unauthorized — ${res.reason}`,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Architecture Header */}
      <div className="bg-linear-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg border border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-400/30">
                MODULE 9 • PAYMENT RAILS & HARDWARE HUB
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-emerald-400 border border-slate-700">
                Hardware & Payment Settings
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>{activeBranch.name}</span>
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white">
              Payment Rails & POS Hardware Integration Hub
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Configure zero-code Moniepoint (Monnify) & OPay Business bank settlement accounts, bind physical Android POS terminals to store checkout counters, and inspect cryptographic HMAC-SHA512 / RSA webhook idempotency.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => simulateIncomingWebhook(18500)}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-4 h-4 fill-emerald-200 text-emerald-100" />
              <span>Simulate {formatAmount(18500)} Settlement Webhook</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModalPushStep(0);
                setAddTerminalModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Terminal</span>
            </button>
          </div>
        </div>

        {/* Section Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-800/90 text-xs">
          <button
            type="button"
            onClick={() => setActiveSubView('all')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition cursor-pointer ${
              activeSubView === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            All Hub Sections
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('gateway')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeSubView === 'gateway'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Section A: Instant Bank Transfer & Gateway Settings</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('terminals')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeSubView === 'terminals'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Section B: Physical POS Terminal Binding ({terminals.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('webhooks')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeSubView === 'webhooks'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Webhook className="w-3.5 h-3.5" />
            <span>Webhook & Idempotency Engine ({webhookEvents.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('regional_adapters')}
            className={`px-3.5 py-1.5 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeSubView === 'regional_adapters'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-emerald-400" />
            <span>Regional Rails & Country Adapters</span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SECTION R: MULTI-COUNTRY PROFILES & REGIONAL PAYMENT RAILS ENGINE    */}
      {/* ===================================================================== */}
      {(activeSubView === 'all' || activeSubView === 'regional_adapters') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden space-y-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    Multi-Region Architecture
                  </span>
                  <span className="text-xs text-slate-500 font-mono">COUNTRY_PROFILES & PAYMENT_ADAPTERS</span>
                </div>
                <h2 className="text-base font-black text-slate-900 mt-0.5">
                  Country Profile & Modular Payment Channels
                </h2>
                <p className="text-xs text-slate-500">
                  Switch merchant regional context to automatically configure statutory VAT rates, local currency symbols, and toggle regional payment rails (Moniepoint, OPay, M-Pesa STK, MoMo, Stripe).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">Active Country:</span>
              <span className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5">
                <span>{countryProfile.flag}</span>
                <span>{countryProfile.name}</span>
                <span className="font-mono text-[11px] text-emerald-600">({countryProfile.currency})</span>
              </span>
            </div>
          </div>

          {/* 4 Regional Country Cards */}
          <div>
            <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
              1. Select Store Country Profile:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(Object.keys(COUNTRY_PROFILES) as CountryCode[]).map((code) => {
                const profile = COUNTRY_PROFILES[code];
                const isActive = selectedCountry === code;
                return (
                  <div
                    key={code}
                    className={`p-4 rounded-xl border transition-all ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-50/50 shadow-xs ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-2xl">{profile.flag}</span>
                        <div>
                          <div className="font-bold text-slate-900 text-xs">{profile.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {profile.currency} • {profile.symbol}
                          </div>
                        </div>
                      </div>
                      {isActive ? (
                        <span className="px-2 py-0.5 bg-emerald-600 text-white text-[9px] font-black uppercase rounded-full tracking-wider">
                          ACTIVE
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setCountryProfile(code)}
                          className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[10px] font-bold rounded cursor-pointer transition"
                        >
                          Switch
                        </button>
                      )}
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-1.5 text-[11px]">
                      <div className="flex justify-between text-slate-600">
                        <span>Statutory Tax:</span>
                        <strong className="text-slate-900">
                          {profile.tax.name} ({profile.tax.ratePercent}%)
                        </strong>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Phone Prefix:</span>
                        <span className="font-mono text-slate-800">{profile.phonePrefix}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 pt-1">
                        <span className="font-semibold text-slate-700">Supported Rails: </span>
                        {profile.defaultAdapters.map((a) => a.replace('_', ' ')).join(', ')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Modular Payment Adapters Registry Table */}
          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div>
                <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  2. PaymentAdapter Registry & Dynamic Rail Switches:
                </div>
                <p className="text-[11px] text-slate-500">
                  Toggle adapters to instantly add or remove payment methods from the cashier checkout screen.
                </p>
              </div>

              {/* Filter pills */}
              <div className="flex items-center gap-1 text-xs">
                {(['ALL', 'NG', 'KE', 'GH', 'GLOBAL'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setAdapterFilterRegion(r)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      adapterFilterRegion === r
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {r === 'ALL' ? 'All Rails' : COUNTRY_PROFILES[r]?.flag + ' ' + r}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ALL_PAYMENT_ADAPTERS.filter((adapter) => {
                if (adapterFilterRegion === 'ALL') return true;
                return adapter.countryCode === adapterFilterRegion || adapter.countryCode === 'ALL';
              }).map((adapter) => {
                const setting = paymentAdapterSettings[adapter.id] || {
                  adapterId: adapter.id,
                  isEnabled: true,
                  merchantIdOrAccount: '',
                  apiKeyOrSecret: '',
                  isSandBox: false,
                };
                const isEnabled = setting.isEnabled;
                const isTesting = testingAdapterId === adapter.id;
                const flag =
                  adapter.countryCode === 'ALL'
                    ? '🌍'
                    : COUNTRY_PROFILES[adapter.countryCode as CountryCode]?.flag || '🌍';

                return (
                  <div
                    key={adapter.id}
                    className={`p-4 rounded-xl border transition-all ${
                      isEnabled
                        ? 'bg-white border-slate-200 shadow-xs'
                        : 'bg-slate-50 border-slate-200 opacity-60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-9 h-9 rounded-lg text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs"
                          style={{ backgroundColor: adapter.accentColor }}
                        >
                          {adapter.brandName.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm">{flag}</span>
                            <span className="font-bold text-slate-900 text-xs">{adapter.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            ID: <span className="text-slate-700">{adapter.id}</span> • {adapter.currency}
                          </div>
                        </div>
                      </div>

                      {/* Enable / Disable Toggle */}
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isEnabled
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {isEnabled ? 'ACTIVE' : 'DISABLED'}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePaymentAdapter(adapter.id, !isEnabled)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                            isEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                              isEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Adapter Capabilities Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-slate-100 text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold border border-blue-100">
                        {adapter.badge}
                      </span>
                      {adapter.capabilities.supportsStkPush && (
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium border border-emerald-100">
                          ✓ STK Mobile Push
                        </span>
                      )}
                      {adapter.capabilities.supportsPushToTerminal && (
                        <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-medium border border-purple-100">
                          ✓ Android POS Push
                        </span>
                      )}
                      {adapter.capabilities.supportsDynamicAccount && (
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-medium border border-indigo-100">
                          ✓ Dynamic NUBAN
                        </span>
                      )}
                      {adapter.capabilities.supportsQrCode && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          ✓ QR Supported
                        </span>
                      )}
                    </div>

                    {/* Credential & Connection Verification Bar */}
                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-500 font-mono text-[10px]">
                        <span>Account/Paybill:</span>
                        <strong className="text-slate-800">{setting.merchantIdOrAccount || 'Auto-Provisioned'}</strong>
                      </div>

                      <button
                        type="button"
                        disabled={isTesting}
                        onClick={async () => {
                          setTestingAdapterId(adapter.id);
                          await testAdapterConnection(adapter.id);
                          setTestingAdapterId(null);
                        }}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-bold rounded-md transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isTesting ? (
                          <>
                            <RefreshCw className="w-3 h-3 animate-spin text-emerald-600" />
                            <span>Pinging API...</span>
                          </>
                        ) : (
                          <>
                            <Zap className="w-3 h-3 text-emerald-600" />
                            <span>Test Handshake</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION A: INSTANT BANK TRANSFER & GATEWAY SETTINGS                   */}
      {/* ===================================================================== */}
      {(activeSubView === 'all' || activeSubView === 'gateway') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0357EE] text-white flex items-center justify-center shadow-xs">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                    SECTION A
                  </span>
                  <h2 className="text-base font-black text-slate-900">
                    Instant Bank Transfer & Gateway Settings
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Link your corporate settlement accounts to enable instant virtual accounts and automated bank transfer verification.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {gatewaySettings.isWebhookVerified && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Monnify / OPay Sandbox Connected</span>
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleVerifyAndSaveGateway} className="p-6 space-y-6">
            {/* Green Handshake Toast Banner */}
            {handshakeBannerMessage && (
              <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-300 text-emerald-950 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="text-xs font-black text-emerald-900">
                      {handshakeBannerMessage}
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-0.5 font-mono">
                      Gateway Switch Verified • HMAC-SHA512 Handshake Latency: 112ms • Status: 200 OK
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHandshakeBannerMessage(null)}
                  className="text-emerald-700 hover:text-emerald-950 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {gatewayFormError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{gatewayFormError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. Primary Settlement Partner Dropdown */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Primary Settlement Partner *
                </label>
                <select
                  aria-label="Primary Settlement Partner"
                  value={primaryPartner}
                  onChange={(e) =>
                    setPrimaryPartner(e.target.value as SettlementPartner)
                  }
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="moniepoint_monnify">
                    Moniepoint / Monnify (Instant Virtual Accounts & ECR)
                  </option>
                  <option value="opay_business">
                    OPay Business (OPay Merchant Aggregator & Smart POS)
                  </option>
                  <option value="squad_gtco">
                    Squad by GTCO (Guaranty Trust Bank Direct Clearing & Smart POS)
                  </option>
                </select>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Determines default bank switch for dynamic invoice virtual accounts.
                </span>
              </div>

              {/* 2. Business Legal Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Business Legal Name (CAC Registered) *
                </label>
                <input
                  type="text"
                  required
                  value={businessLegalName}
                  onChange={(e) => setBusinessLegalName(e.target.value)}
                  placeholder="e.g. Eko Mega Supermarket Ltd"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Displayed on customer transfer screens when verifying NUBAN name enquiry.
                </span>
              </div>

              {/* 3. RC / Business Registration Number */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  RC / Business Registration Number *
                </label>
                <input
                  type="text"
                  required
                  value={rcNumber}
                  onChange={(e) => setRcNumber(e.target.value)}
                  placeholder="e.g. RC-1849201 or BN-992018"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  CAC registration number linked to your corporate bank settlement account.
                </span>
              </div>

              {/* 4. Monnify Contract Code, Squad Merchant ID or OPay Merchant ID (masked text input + info tooltip) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <span>
                      {primaryPartner === 'moniepoint_monnify'
                        ? 'Monnify Contract Code *'
                        : primaryPartner === 'squad_gtco'
                        ? 'Squad Merchant ID *'
                        : 'OPay Merchant ID *'}
                    </span>
                    <div className="relative inline-block">
                      <button
                        type="button"
                        onClick={() => setShowTooltip(!showTooltip)}
                        onMouseEnter={() => setShowTooltip(true)}
                        onMouseLeave={() => setShowTooltip(false)}
                        className="text-blue-600 hover:text-blue-800 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                        title="Copy this from your Moniepoint, Squad, or OPay Business dashboard"
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      {showTooltip && (
                        <div className="absolute left-0 bottom-full mb-1.5 w-64 p-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-medium shadow-xl z-20">
                          Copy this from your Moniepoint, Squad, or OPay Business dashboard
                        </div>
                      )}
                    </div>
                  </label>
                  <span className="text-[10px] text-slate-500 italic">
                    Copy from provider business dashboard
                  </span>
                </div>

                <div className="relative">
                  <input
                    type={showMaskedCredential ? 'text' : 'password'}
                    required
                    value={
                      primaryPartner === 'moniepoint_monnify'
                        ? monnifyContractCode
                        : primaryPartner === 'squad_gtco'
                        ? squadMerchantId
                        : opayMerchantId
                    }
                    onChange={(e) => {
                      if (primaryPartner === 'moniepoint_monnify') {
                        setMonnifyContractCode(e.target.value);
                      } else if (primaryPartner === 'squad_gtco') {
                        setSquadMerchantId(e.target.value);
                      } else {
                        setOpayMerchantId(e.target.value);
                      }
                    }}
                    placeholder={
                      primaryPartner === 'moniepoint_monnify'
                        ? 'Enter 12-digit Monnify Contract Code'
                        : primaryPartner === 'squad_gtco'
                        ? 'Enter Squad Merchant ID (SQD-M-...)'
                        : 'Enter OPay Merchant ID (OPM-...)'
                    }
                    className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none tracking-wider"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowMaskedCredential(!showMaskedCredential)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title={
                      showMaskedCredential
                        ? 'Mask Contract Code / Merchant ID'
                        : 'Reveal Contract Code / Merchant ID'
                    }
                  >
                    {showMaskedCredential ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* 5. Virtual Account Mode Selector */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-800">
                Virtual Account Mode Selector *
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setVirtualAccountMode('dynamic_checkout')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer flex items-start gap-3 ${
                    virtualAccountMode === 'dynamic_checkout'
                      ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0 ${
                      virtualAccountMode === 'dynamic_checkout'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {virtualAccountMode === 'dynamic_checkout' && (
                      <Check className="w-3 h-3" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-slate-900">
                        Dynamic Checkout
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        Recommended
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Generates a temporary NUBAN per invoice that locks the exact cart amount and expires after 10 minutes. Zero amount mismatch.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setVirtualAccountMode('static_counter')}
                  className={`text-left p-4 rounded-xl border-2 transition cursor-pointer flex items-start gap-3 ${
                    virtualAccountMode === 'static_counter'
                      ? 'border-blue-600 bg-blue-50/40 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0 ${
                      virtualAccountMode === 'static_counter'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {virtualAccountMode === 'static_counter' && (
                      <Check className="w-3 h-3" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">
                        Static Counter Account
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-100 text-slate-700">
                        {gatewaySettings.staticAccountNumber}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Listens to permanent store account printed on acrylic counter stands and routes incoming transfers to the Cashier Transfer Listener.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Action Bar: Verify & Test Webhook Connection */}
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <KeyRound className="w-4 h-4 text-slate-400" />
                <span>
                  Webhook Signature Verification:{' '}
                  <strong className="text-slate-800 font-mono">
                    {primaryPartner === 'moniepoint_monnify'
                      ? 'HMAC-SHA512 (monnify-signature)'
                      : primaryPartner === 'squad_gtco'
                      ? 'HMAC-SHA512 (x-squad-signature)'
                      : 'RSA-SHA256 (opay-rsa-signature)'}
                  </strong>
                </span>
              </div>

              <button
                type="submit"
                disabled={isVerifyingHandshake}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-bold text-xs shadow-sm transition flex items-center gap-2 cursor-pointer"
              >
                {isVerifyingHandshake ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Running API Handshake...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify & Test Webhook Connection</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION B: PHYSICAL POS TERMINAL BINDING (MONIEPOINT & OPAY HARDWARE) */}
      {/* ===================================================================== */}
      {(activeSubView === 'all' || activeSubView === 'terminals') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00B875] text-white flex items-center justify-center shadow-xs">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                    SECTION B
                  </span>
                  <h2 className="text-base font-black text-slate-900">
                    Physical POS Terminal Binding (Moniepoint & OPay Hardware)
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bind physical Moniepoint & OPay Smart POS serial numbers to checkout counters for direct amount push—zero manual keypad typing errors.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setModalError(null);
                setModalPushStep(0);
                setAddTerminalModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Terminal</span>
            </button>
          </div>

          {/* Live 3-Step Test Push Banner when triggered from Table Row */}
          {rowPushState.terminalId && rowPushState.step > 0 && (
            <div className="mx-5 mt-4 p-4 rounded-xl bg-slate-900 text-white border border-slate-700 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {rowPushState.step < 3 ? (
                  <RefreshCw className="w-5 h-5 text-blue-400 animate-spin shrink-0" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                )}
                <div className="text-xs">
                  <div className="font-bold text-white">
                    {rowPushState.step === 1 &&
                      `1. Locking ${formatAmount(10)} on terminal SN (${
                        terminals.find((t) => t.id === rowPushState.terminalId)
                          ?.serialNumber
                      })...`}
                    {rowPushState.step === 2 &&
                      '2. Awaiting simulated card tap...'}
                    {rowPushState.step === 3 &&
                      `3. Push verified successfully — ${formatAmount(10)} test push confirmed on physical terminal!`}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] font-mono">
                    <span
                      className={
                        rowPushState.step >= 1
                          ? 'text-emerald-400 font-bold'
                          : 'text-slate-500'
                      }
                    >
                      1. Locking {formatAmount(10)} on terminal SN...
                    </span>
                    <span className="text-slate-600">→</span>
                    <span
                      className={
                        rowPushState.step >= 2
                          ? 'text-emerald-400 font-bold'
                          : 'text-slate-500'
                      }
                    >
                      2. Awaiting simulated card tap
                    </span>
                    <span className="text-slate-600">→</span>
                    <span
                      className={
                        rowPushState.step === 3
                          ? 'text-emerald-400 font-bold'
                          : 'text-slate-500'
                      }
                    >
                      3. Push verified successfully
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRowPushState({ terminalId: null, step: 0 })}
                className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Bound Terminals Table */}
          <div className="overflow-x-auto p-5">
            <table className="w-full text-left text-xs border-collapse border border-slate-200 rounded-xl overflow-hidden">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Provider Logo / Badge</th>
                  <th className="py-3 px-4">Terminal Serial Number (SN)</th>
                  <th className="py-3 px-4">Assigned Counter Name</th>
                  <th className="py-3 px-4 text-center">Status (Online / Bound)</th>
                  <th className="py-3 px-4 text-center">Actions (Test Push / Remove)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {terminals.map((term) => {
                  const isTestingThis =
                    rowPushState.terminalId === term.id &&
                    rowPushState.step > 0 &&
                    rowPushState.step < 3;
                  const isVerifiedThis =
                    rowPushState.terminalId === term.id &&
                    rowPushState.step === 3;

                  return (
                    <tr key={term.id} className="hover:bg-slate-50 transition">
                      {/* 1. Provider Logo / Badge */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-white text-xs shadow-xs ${
                              term.provider === 'Squad GTCO'
                                ? 'bg-[#EA580C]'
                                : term.provider === 'Moniepoint'
                                ? 'bg-[#0357EE]'
                                : 'bg-[#00B875]'
                            }`}
                          >
                            {term.provider === 'Squad GTCO'
                              ? 'SQ'
                              : term.provider === 'Moniepoint'
                              ? 'MP'
                              : 'OP'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">
                              {term.provider === 'Squad GTCO'
                                ? 'Squad by GTCO POS'
                                : term.provider === 'Moniepoint'
                                ? 'Moniepoint POS'
                                : 'OPay Smart POS'}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {term.model}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. Terminal Serial Number (SN) */}
                      <td className="py-3.5 px-4 font-mono">
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 font-bold text-slate-900">
                          {term.serialNumber}
                        </span>
                      </td>

                      {/* 3. Assigned Counter Name */}
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        {term.assignedCounter}
                      </td>

                      {/* 4. Status (Online / Bound) */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span>Online / Bound</span>
                        </span>
                      </td>

                      {/* 5. Actions (Test Push / Remove) */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => triggerRowTenNairaTestPush(term)}
                            disabled={isTestingThis}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                              isVerifiedThis
                                ? 'bg-emerald-600 text-white'
                                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200'
                            }`}
                          >
                            <Radio className="w-3.5 h-3.5" />
                            <span>
                              {isTestingThis
                                ? `Pushing ${formatAmount(10)}...`
                                : isVerifiedThis
                                ? `✓ ${formatAmount(10)} Push Verified`
                                : `Send ${formatAmount(10)} Test Push`}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => removeTerminal(term.id)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer"
                            title="Remove Bound Terminal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SECTION C: BACKEND & WEBHOOK SIMULATION ENGINE                        */}
      {/* ===================================================================== */}
      {(activeSubView === 'all' || activeSubView === 'webhooks') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-500/30 text-indigo-300 border border-indigo-400/30">
                    BACKEND WEBHOOK & IDEMPOTENCY ENGINE
                  </span>
                  <span className="text-[11px] font-mono text-emerald-400">
                    Monnify, OPay & Squad Settlement Verification
                  </span>
                </div>
                <h2 className="text-base font-black text-white mt-0.5">
                  Cryptographic Signature Verification & Replay Attack Protection (`webhook_events`)
                </h2>
              </div>
            </div>

            {/* Interactive Simulation Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSimulateMonnifyWebhook}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Test Monnify 200 OK ({formatAmount(18500)})</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateOpayWebhook}
                className="px-3 py-1.5 rounded-lg bg-[#00B875] hover:bg-emerald-600 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Test OPay RSA 200 OK</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateSquadWebhook}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Test Squad GTCO 200 OK ({formatAmount(32500)})</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateDuplicateReplayAttack}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Sends a duplicate session_id/rrn to verify 409 Conflict replay rejection"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Simulate Duplicate Replay (409)</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateInvalidSignatureAttack}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                title="Sends a forged HMAC-SHA512 header to verify 401 rejection"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Simulate Forged Signature (401)</span>
              </button>
            </div>
          </div>

          {/* Live Feedback Banner */}
          {lastWebhookFeedback && (
            <div
              className={`mx-5 mt-4 p-3.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
                lastWebhookFeedback.accepted
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {lastWebhookFeedback.accepted ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{lastWebhookFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setLastWebhookFeedback(null)}
                className="text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Webhook Events Table */}
          <div className="p-5 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse border border-slate-200 rounded-xl overflow-hidden">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-3">Endpoint & Provider</th>
                  <th className="py-3 px-3">Session ID / RRN (Idempotency Key)</th>
                  <th className="py-3 px-3">Sender & Bank</th>
                  <th className="py-3 px-3 text-right">Amount / Fee</th>
                  <th className="py-3 px-3">Signature Header</th>
                  <th className="py-3 px-3 text-center">Invoice Sync</th>
                  <th className="py-3 px-3 text-center">HTTP Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {webhookEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-50 transition">
                    <td className="py-3 px-3 font-mono text-[11px]">
                      <div className="font-bold text-slate-900">{evt.endpoint}</div>
                      <div className="text-[10px] text-slate-500 uppercase">
                        Provider: {evt.provider}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">
                      <div className="font-bold text-slate-800">
                        SID: {evt.session_id.slice(0, 16)}...
                      </div>
                      <div className="text-[10px] text-slate-500">RRN: {evt.rrn}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{evt.sender_name}</div>
                      <div className="text-[10px] text-slate-500">{evt.sender_bank}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <div className="font-black text-slate-900">
                        {formatAmount(evt.amount)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Fee: {formatAmount(evt.fee)} • Net: {formatAmount(evt.net_amount)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded border ${
                          evt.signature_verified
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border-rose-200'
                        }`}
                      >
                        {evt.signature_header.slice(0, 22)}...
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          evt.invoice_status_after === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {evt.invoice_id || 'UNLINKED'} → {evt.invoice_status_after}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                          evt.http_status === 200
                            ? 'bg-emerald-100 text-emerald-800'
                            : evt.http_status === 409
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {evt.http_status}{' '}
                        {evt.status === 'processed'
                          ? 'PROCESSED'
                          : evt.status === 'rejected_duplicate'
                          ? 'DUPLICATE BLOCKED'
                          : 'INVALID SIG'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADD NEW TERMINAL MODAL WITH 3-STEP TEST PUSH                      */}
      {/* ===================================================================== */}
      {addTerminalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Cpu className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="font-black text-sm text-white">
                    Add New Physical POS Terminal
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Bind Moniepoint or OPay Smart POS hardware to a store checkout counter
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAddTerminalModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddTerminalSubmit} className="p-6 space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              {/* Field 1: Select Provider */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  1. Select Provider *
                </label>
                <select
                  aria-label="Select Provider"
                  value={newTermProvider}
                  onChange={(e) => {
                    const next = e.target.value as 'Moniepoint' | 'OPay' | 'Squad GTCO';
                    setNewTermProvider(next);
                    setNewTermSn(
                      next === 'Squad GTCO'
                        ? 'SQD-GTCO-8821'
                        : next === 'Moniepoint'
                        ? 'MP-8839455'
                        : 'OPAY-SPOS-9928'
                    );
                    setModalPushStep(0);
                  }}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                >
                  <option value="Moniepoint">Moniepoint POS</option>
                  <option value="OPay">OPay Smart POS</option>
                  <option value="Squad GTCO">Squad by GTCO (Squad S1 Android Smart POS)</option>
                </select>
              </div>

              {/* Field 2: Terminal Serial Number (SN) */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  2. Terminal Serial Number (SN) *
                </label>
                <input
                  type="text"
                  required
                  value={newTermSn}
                  onChange={(e) => {
                    setNewTermSn(e.target.value);
                    setModalPushStep(0);
                  }}
                  placeholder="e.g. MP-8839201 or OPAY-SPOS-9928"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Field 3: Assigned Counter Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  3. Assigned Counter Name *
                </label>
                <input
                  type="text"
                  required
                  value={newTermCounter}
                  onChange={(e) => setNewTermCounter(e.target.value)}
                  placeholder="e.g. Checkout Counter 1 - Front Desk"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Interactive Test Button: Send Test Push to Terminal */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    Hardware Handshake Verification
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">
                    ECR Push Protocol v2.4
                  </span>
                </div>

                <button
                  type="button"
                  onClick={triggerModalTenNairaTestPush}
                  className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Radio className="w-4 h-4" />
                  <span>Send {formatAmount(10)} Test Push to Terminal</span>
                </button>

                {/* Live 3-Step Progress Loader */}
                {modalPushStep > 0 && (
                  <div className="p-3 rounded-lg bg-slate-900 text-white font-mono text-[11px] space-y-1.5">
                    <div
                      className={`flex items-center gap-2 ${
                        modalPushStep >= 1 ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {modalPushStep === 1 ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
                      ) : (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>1. Locking {formatAmount(10)} on terminal SN ({newTermSn})...</span>
                    </div>

                    {modalPushStep >= 2 && (
                      <div
                        className={`flex items-center gap-2 ${
                          modalPushStep >= 2
                            ? 'text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {modalPushStep === 2 ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        <span>2. Awaiting simulated card tap</span>
                      </div>
                    )}

                    {modalPushStep === 3 && (
                      <div className="flex items-center gap-2 text-emerald-300 font-bold pt-1 border-t border-slate-800">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>3. Push verified successfully</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAddTerminalModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
                >
                  Bind Terminal to Counter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
