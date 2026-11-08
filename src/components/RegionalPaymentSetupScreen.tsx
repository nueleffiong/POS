import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  SetupCountryCode,
  REGIONAL_SETUP_COUNTRIES,
  DEFAULT_NIGERIA_SETUP,
  DEFAULT_KENYA_SETUP,
  DEFAULT_GHANA_SETUP,
  NigeriaSetupFormState,
  KenyaSetupFormState,
  GhanaSetupFormState,
  NigeriaGatewayOption,
  KenyaProviderOption,
  GhanaProviderOption,
  buildRegionalHandshakeResult,
  HandshakeSimulationResult,
} from '../utils/regionalSetupLogic';
import { validateNewTerminalBinding } from '../utils/paymentRailsLogic';
import { speakAlert } from '../utils/speech';
import {
  Globe,
  ShieldCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Cpu,
  Plus,
  Trash2,
  Radio,
  RefreshCw,
  Lock,
  Save,
  ArrowLeft,
  Building2,
  Smartphone,
  KeyRound,
  AlertTriangle,
  X,
  Check,
  Sparkles,
} from 'lucide-react';

export const RegionalPaymentSetupScreen: React.FC = () => {
  const {
    selectedCountry,
    setCountryProfile,
    gatewaySettings,
    updateGatewaySettings,
    verifyWebhookConnection,
    terminals,
    bindTerminal,
    removeTerminal,
    updatePaymentAdapterSettings,
    togglePaymentAdapter,
    navigateTo,
    activeBranch,
  } = usePaySync();

  // Active wizard country (defaults to current selectedCountry if NG/KE/GH, else NG)
  const [wizardCountry, setWizardCountry] = useState<SetupCountryCode>(() =>
    selectedCountry === 'KE' || selectedCountry === 'GH' ? selectedCountry : 'NG'
  );

  // Country-specific Form States
  const [ngForm, setNgForm] = useState<NigeriaSetupFormState>(() => ({
    ...DEFAULT_NIGERIA_SETUP,
    businessLegalName: gatewaySettings.businessLegalName || DEFAULT_NIGERIA_SETUP.businessLegalName,
    rcNumber: gatewaySettings.rcNumber || DEFAULT_NIGERIA_SETUP.rcNumber,
    contractCodeOrMerchantId:
      gatewaySettings.monnifyContractCode || DEFAULT_NIGERIA_SETUP.contractCodeOrMerchantId,
  }));

  const [keForm, setKeForm] = useState<KenyaSetupFormState>(DEFAULT_KENYA_SETUP);
  const [ghForm, setGhForm] = useState<GhanaSetupFormState>(DEFAULT_GHANA_SETUP);

  // Visibility toggles for sensitive API keys
  const [showSecrets, setShowSecrets] = useState<boolean>(false);

  // Handshake verification & save states
  const [isTestingConnection, setIsTestingConnection] = useState<boolean>(false);
  const [handshakeResult, setHandshakeResult] = useState<HandshakeSimulationResult | null>(null);
  const [configLockedSaved, setConfigLockedSaved] = useState<boolean>(false);

  // Nigeria Physical POS Terminal Modal State
  const [terminalModalOpen, setTerminalModalOpen] = useState<boolean>(false);
  const [newTerminalProvider, setNewTerminalProvider] = useState<'Moniepoint' | 'OPay' | 'Squad GTCO'>(
    'Moniepoint'
  );
  const [newTerminalSn, setNewTerminalSn] = useState<string>('MP-8839201');
  const [newTerminalCounter, setNewTerminalCounter] = useState<string>(
    'Checkout Counter 1 (Front Till)'
  );
  const [terminalModalError, setTerminalModalError] = useState<string | null>(null);
  const [testingTermId, setTestingTermId] = useState<string | null>(null);

  const handleSelectCountryCard = (code: SetupCountryCode) => {
    setWizardCountry(code);
    setHandshakeResult(null);
    setConfigLockedSaved(false);
  };

  // Run automated simulation handshake for the active region
  const handleTestAndVerifyConnection = () => {
    setIsTestingConnection(true);
    setHandshakeResult(null);
    setConfigLockedSaved(false);

    setTimeout(() => {
      const result = buildRegionalHandshakeResult(wizardCountry, ngForm, keForm, ghForm);
      setIsTestingConnection(false);
      setHandshakeResult(result);

      if (result.success) {
        speakAlert(
          wizardCountry === 'NG'
            ? 'Monnify and Nigerian POS gateway connection verified.'
            : wizardCountry === 'KE'
            ? 'Safaricom M-Pesa Daraja sandbox connection verified.'
            : 'Ghana Mobile Money gateway connection verified.'
        );
      }
    }, 550);
  };

  // Lock settings & update active payment adapters in PaySyncProvider
  const handleSaveConfiguration = (e: React.FormEvent) => {
    e.preventDefault();
    const check = buildRegionalHandshakeResult(wizardCountry, ngForm, keForm, ghForm);
    if (!check.success) {
      setHandshakeResult(check);
      return;
    }

    // 1. Update global Country Profile in PaySyncProvider
    setCountryProfile(wizardCountry);

    // 2. Sync region-specific credentials & active adapters
    if (wizardCountry === 'NG') {
      updateGatewaySettings({
        primaryPartner:
          ngForm.primaryGateway === 'monnify_moniepoint'
            ? 'moniepoint_monnify'
            : ngForm.primaryGateway,
        businessLegalName: ngForm.businessLegalName,
        rcNumber: ngForm.rcNumber,
        monnifyContractCode:
          ngForm.primaryGateway === 'monnify_moniepoint'
            ? ngForm.contractCodeOrMerchantId
            : gatewaySettings.monnifyContractCode,
        opayMerchantId:
          ngForm.primaryGateway === 'opay_business'
            ? ngForm.contractCodeOrMerchantId
            : gatewaySettings.opayMerchantId,
        squadMerchantId:
          ngForm.primaryGateway === 'squad_gtco'
            ? ngForm.contractCodeOrMerchantId
            : gatewaySettings.squadMerchantId,
        webhookSecretKey: ngForm.secretKey,
        isWebhookVerified: true,
        lastVerifiedAt: Date.now(),
      });
      verifyWebhookConnection();
      togglePaymentAdapter('moniepoint_pos', true);
      togglePaymentAdapter('opay_pos', true);
      togglePaymentAdapter('squad_pos', true);
      togglePaymentAdapter('nibss_transfer', true);
    } else if (wizardCountry === 'KE') {
      updatePaymentAdapterSettings('mpesa_stk', {
        isEnabled: true,
        merchantIdOrAccount: keForm.tillOrPaybillNumber,
        apiKeyOrSecret: keForm.consumerKey,
        passkeyOrPin: keForm.consumerSecret,
        testStatus: 'connected',
        lastTestedAt: Date.now(),
      });
      togglePaymentAdapter('mpesa_stk', true);
      togglePaymentAdapter('airtel_money', true);
      togglePaymentAdapter('pesalink', true);
    } else if (wizardCountry === 'GH') {
      const targetAdapter = ghForm.provider === 'telecel_cash' ? 'telecel_cash' : 'mtn_momo';
      updatePaymentAdapterSettings(targetAdapter, {
        isEnabled: true,
        merchantIdOrAccount: ghForm.merchantCode,
        apiKeyOrSecret: ghForm.apiSecretKey,
        testStatus: 'connected',
        lastTestedAt: Date.now(),
      });
      togglePaymentAdapter('mtn_momo', true);
      togglePaymentAdapter('telecel_cash', true);
      togglePaymentAdapter('ghipss_instant', true);
    }

    if (!handshakeResult || !handshakeResult.success) {
      setHandshakeResult(check);
    }
    setConfigLockedSaved(true);
    speakAlert(`Configuration saved and locked for ${wizardCountry}.`);
  };

  // Nigeria Terminal Modal Submit
  const handleAddTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTerminalModalError(null);
    const check = validateNewTerminalBinding(
      newTerminalProvider,
      newTerminalSn,
      newTerminalCounter,
      terminals
    );
    if (!check.valid) {
      setTerminalModalError(check.error || 'Invalid terminal details.');
      return;
    }

    bindTerminal(
      `${newTerminalProvider} POS (${newTerminalCounter.split(' ')[0]})`,
      newTerminalSn.trim().toUpperCase(),
      newTerminalProvider,
      ngForm.contractCodeOrMerchantId,
      newTerminalCounter.trim()
    );
    setTerminalModalOpen(false);
  };

  const handlePingTerminal = (termId: string, sn: string) => {
    setTestingTermId(termId);
    speakAlert(`Testing push connection to terminal ${sn}`);
    setTimeout(() => {
      setTestingTermId(null);
    }, 1000);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Breadcrumb & Back to Owner Dashboard */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('/app/dashboard', 'owner')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-2xs transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Merchant Owner Dashboard</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-slate-900 text-emerald-400 border border-slate-700">
            /app/dashboard/settings/regional-setup
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            📍 {activeBranch.name}
          </span>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 1. SCREEN HEADER                                                    */}
      {/* =================================================================== */}
      <div className="bg-linear-to-r from-slate-900 via-slate-900 to-blue-950 rounded-2xl p-6 sm:p-8 text-white shadow-lg border border-slate-800">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              <Globe className="w-3.5 h-3.5" />
              <span>MODULE 14 • STANDALONE REGIONAL SETUP WIZARD</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Payment Rails & Regional Hardware Setup
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Configure your local bank transfers, mobile money, and POS terminals based on your operating country.
            </p>
          </div>

          <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3.5 text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Active Store Currency & Profile
            </div>
            <div className="text-base font-black text-emerald-400 mt-0.5 flex items-center justify-end gap-1.5">
              <span>
                {REGIONAL_SETUP_COUNTRIES.find((c) => c.code === wizardCountry)?.flag}
              </span>
              <span>
                {REGIONAL_SETUP_COUNTRIES.find((c) => c.code === wizardCountry)?.name} (
                {REGIONAL_SETUP_COUNTRIES.find((c) => c.code === wizardCountry)?.currency})
              </span>
            </div>
            {configLockedSaved && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 mt-1">
                <Lock className="w-3 h-3" /> Configuration Locked & Synced
              </span>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* STEP 1: COUNTRY PROFILE SELECTOR (CARD GRID WITH FLAGS)             */}
      {/* =================================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-blue-600">
              STEP 1 OF 3
            </span>
            <h2 className="text-base font-black text-slate-900">
              Select Operating Country Profile
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Selecting a country dynamically switches the payment rail schema below
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {REGIONAL_SETUP_COUNTRIES.map((country) => {
            const isSelected = wizardCountry === country.code;
            return (
              <button
                key={country.code}
                type="button"
                onClick={() => handleSelectCountryCard(country.code)}
                className={`text-left p-5 rounded-2xl border-2 transition-all duration-200 cursor-pointer relative overflow-hidden ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40 shadow-md scale-[1.01]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl leading-none">{country.flag}</span>
                    <div>
                      <div className="font-black text-slate-900 text-base flex items-center gap-1.5">
                        <span>{country.name}</span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {country.symbol} {country.currency}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-blue-700 mt-0.5">
                        {country.headlineRails}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </div>

                <p className="text-xs text-slate-600 mt-3 pt-3 border-t border-slate-200/80">
                  {country.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* =================================================================== */}
      {/* STEP 2: DYNAMIC FORM FIELDS BASED ON SELECTED COUNTRY               */}
      {/* =================================================================== */}
      <form
        onSubmit={handleSaveConfiguration}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden transition-all duration-200"
      >
        <div className="p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center text-lg shadow-xs">
              {wizardCountry === 'NG' ? '🇳🇬' : wizardCountry === 'KE' ? '🇰🇪' : '🇬🇭'}
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-600">
                STEP 2 OF 3 • REGIONAL CREDENTIALS & HARDWARE
              </span>
              <h2 className="text-base font-black text-slate-900">
                {wizardCountry === 'NG' &&
                  'Nigeria Payment Gateway & Physical POS Terminal Setup'}
                {wizardCountry === 'KE' &&
                  'Kenya Safaricom M-Pesa (Daraja API, Till & Paybill) Setup'}
                {wizardCountry === 'GH' &&
                  'Ghana Mobile Money (MTN MoMo, Telecel Cash & Hubtel) Setup'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowSecrets(!showSecrets)}
            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
          >
            {showSecrets ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Mask API Credentials</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Reveal API Credentials</span>
              </>
            )}
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* --------------------------------------------------------------- */}
          {/* CASE A: 🇳🇬 NIGERIA FORM FIELDS & POS TERMINAL BINDING          */}
          {/* --------------------------------------------------------------- */}
          {wizardCountry === 'NG' && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Primary Gateway Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Primary Gateway *
                  </label>
                  <select
                    aria-label="Primary Gateway"
                    value={ngForm.primaryGateway}
                    onChange={(e) =>
                      setNgForm({
                        ...ngForm,
                        primaryGateway: e.target.value as NigeriaGatewayOption,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  >
                    <option value="monnify_moniepoint">Monnify (Moniepoint)</option>
                    <option value="opay_business">OPay Business</option>
                    <option value="squad_gtco">Squad by GTCO</option>
                  </select>
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    Powers dynamic virtual NUBAN transfers and instant webhook notifications.
                  </span>
                </div>

                {/* Business Legal Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Business Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ngForm.businessLegalName}
                    onChange={(e) =>
                      setNgForm({ ...ngForm, businessLegalName: e.target.value })
                    }
                    placeholder="e.g. Eko Mega Supermarket Ltd"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* RC Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    RC Number (CAC Registration) *
                  </label>
                  <input
                    type="text"
                    required
                    value={ngForm.rcNumber}
                    onChange={(e) => setNgForm({ ...ngForm, rcNumber: e.target.value })}
                    placeholder="e.g. RC-1849201"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* API Credentials: Contract Code / Merchant ID */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Contract Code / Merchant ID *
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    required
                    value={ngForm.contractCodeOrMerchantId}
                    onChange={(e) =>
                      setNgForm({ ...ngForm, contractCodeOrMerchantId: e.target.value })
                    }
                    placeholder="Enter Monnify Contract Code or Merchant ID"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                {/* API Credentials: Secret Key */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Secret Key (Webhook HMAC-SHA512 / API Secret) *
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    required
                    value={ngForm.secretKey}
                    onChange={(e) => setNgForm({ ...ngForm, secretKey: e.target.value })}
                    placeholder="MK_PROD_..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Physical POS Terminal Binding Table & Modal Trigger */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
                      <Cpu className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">
                        Physical POS Terminal Binding (Moniepoint, OPay & Squad Hardware)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Bind Terminal Serial Numbers (SN) to push exact checkout totals directly to cashier hardware.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setTerminalModalError(null);
                      setTerminalModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Bind POS Terminal SN</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200">
                        <th className="py-3 px-4">Hardware Provider</th>
                        <th className="py-3 px-4">Terminal Serial Number (SN)</th>
                        <th className="py-3 px-4">Assigned Checkout Counter</th>
                        <th className="py-3 px-4 text-center">Status</th>
                        <th className="py-3 px-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {terminals.map((term) => (
                        <tr key={term.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-6 h-6 rounded text-white text-[10px] font-black flex items-center justify-center ${
                                  term.provider === 'Squad GTCO'
                                    ? 'bg-orange-600'
                                    : term.provider === 'OPay'
                                    ? 'bg-emerald-600'
                                    : 'bg-blue-600'
                                }`}
                              >
                                {term.provider === 'Squad GTCO'
                                  ? 'SQ'
                                  : term.provider === 'OPay'
                                  ? 'OP'
                                  : 'MP'}
                              </span>
                              <span>{term.provider}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded">
                              {term.serialNumber}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">
                            {term.assignedCounter || 'Checkout Counter 1'}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Bound
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePingTerminal(term.id, term.serialNumber)
                                }
                                className="px-2.5 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] border border-blue-200 cursor-pointer"
                              >
                                {testingTermId === term.id ? 'Pinging...' : 'Test Push'}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeTerminal(term.id)}
                                className="p-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                                title="Remove Terminal"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* CASE B: 🇰🇪 KENYA FORM FIELDS (M-PESA DARAJA, TILL & PAYBILL)    */}
          {/* --------------------------------------------------------------- */}
          {wizardCountry === 'KE' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Provider Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Provider *
                  </label>
                  <select
                    aria-label="Kenya Provider"
                    value={keForm.provider}
                    onChange={(e) =>
                      setKeForm({
                        ...keForm,
                        provider: e.target.value as KenyaProviderOption,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  >
                    <option value="safaricom_mpesa_daraja">
                      Safaricom M-Pesa (Daraja API)
                    </option>
                    <option value="regional_aggregator">
                      Regional Aggregator (Cellulant / Pesapal / Kopokopo)
                    </option>
                  </select>
                </div>

                {/* Business / Store Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Business / Store Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={keForm.businessStoreName}
                    onChange={(e) =>
                      setKeForm({ ...keForm, businessStoreName: e.target.value })
                    }
                    placeholder="e.g. Nairobi Westlands Superstore"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Till Number (Buy Goods) or Paybill Number */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      {keForm.shortcodeType === 'till_number'
                        ? 'Till Number (Buy Goods) *'
                        : 'Paybill Number *'}
                    </label>
                    <div className="flex items-center gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() =>
                          setKeForm({ ...keForm, shortcodeType: 'till_number' })
                        }
                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                          keForm.shortcodeType === 'till_number'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Till Number
                      </button>
                      <button
                        type="button"
                        onClick={() => setKeForm({ ...keForm, shortcodeType: 'paybill' })}
                        className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                          keForm.shortcodeType === 'paybill'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Paybill
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={keForm.tillOrPaybillNumber}
                    onChange={(e) =>
                      setKeForm({ ...keForm, tillOrPaybillNumber: e.target.value })
                    }
                    placeholder="e.g. 600992"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Store Number (optional for Paybill) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Store Number (Optional for Paybill)
                  </label>
                  <input
                    type="text"
                    value={keForm.storeNumber || ''}
                    onChange={(e) => setKeForm({ ...keForm, storeNumber: e.target.value })}
                    placeholder="e.g. STORE-KE-01 (Head Office Shortcode)"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Consumer Key */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Daraja Consumer Key *
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    required
                    value={keForm.consumerKey}
                    onChange={(e) => setKeForm({ ...keForm, consumerKey: e.target.value })}
                    placeholder="Enter M-Pesa Daraja Consumer Key"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Consumer Secret */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Daraja Consumer Secret *
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    required
                    value={keForm.consumerSecret}
                    onChange={(e) =>
                      setKeForm({ ...keForm, consumerSecret: e.target.value })
                    }
                    placeholder="Enter M-Pesa Daraja Consumer Secret"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* --------------------------------------------------------------- */}
          {/* CASE C: 🇬🇭 GHANA FORM FIELDS (MTN MOMO, TELECEL, HUBTEL)        */}
          {/* --------------------------------------------------------------- */}
          {wizardCountry === 'GH' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Provider Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Provider *
                  </label>
                  <select
                    aria-label="Ghana Provider"
                    value={ghForm.provider}
                    onChange={(e) =>
                      setGhForm({
                        ...ghForm,
                        provider: e.target.value as GhanaProviderOption,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="mtn_momo">MTN MoMo (Direct/Aggregator)</option>
                    <option value="telecel_cash">Telecel Cash</option>
                    <option value="hubtel_paystack_gh">Hubtel / Paystack Ghana</option>
                  </select>
                </div>

                {/* Business Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={ghForm.businessName}
                    onChange={(e) =>
                      setGhForm({ ...ghForm, businessName: e.target.value })
                    }
                    placeholder="e.g. Accra Osu Retail Mart Ltd"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* Registration Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Registration Number (RGD Ghana) *
                  </label>
                  <input
                    type="text"
                    required
                    value={ghForm.registrationNumber}
                    onChange={(e) =>
                      setGhForm({ ...ghForm, registrationNumber: e.target.value })
                    }
                    placeholder="e.g. CS-44920182"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* MoMo Credentials: Merchant Code */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Merchant Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={ghForm.merchantCode}
                    onChange={(e) =>
                      setGhForm({ ...ghForm, merchantCode: e.target.value })
                    }
                    placeholder="e.g. MOMO-GH-778291"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* Merchant Phone Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Merchant Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={ghForm.merchantPhoneNumber}
                    onChange={(e) =>
                      setGhForm({ ...ghForm, merchantPhoneNumber: e.target.value })
                    }
                    placeholder="e.g. 0241234567"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* API Secret Key */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    API Secret Key *
                  </label>
                  <input
                    type={showSecrets ? 'text' : 'password'}
                    required
                    value={ghForm.apiSecretKey}
                    onChange={(e) =>
                      setGhForm({ ...ghForm, apiSecretKey: e.target.value })
                    }
                    placeholder="MOMO_LIVE_SEC_..."
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEP 3: INTERACTIVE TESTING & CONNECTION VERIFICATION           */}
          {/* =============================================================== */}
          <div className="pt-6 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  STEP 3 OF 3 • SANDBOX & LIVE HANDSHAKE VERIFICATION
                </span>
                <h3 className="text-sm font-black text-slate-900">
                  Interactive Testing & Connection Verification
                </h3>
              </div>
              <span className="text-xs text-slate-500">
                Simulates region-specific STK push / Webhook handshake before locking
              </span>
            </div>

            {/* Handshake Result Banner */}
            {handshakeResult && (
              <div
                className={`p-4 rounded-xl border-2 flex items-start justify-between gap-3 animate-in fade-in duration-150 ${
                  handshakeResult.success
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-rose-50 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {handshakeResult.success ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs sm:text-sm font-black">
                      {handshakeResult.bannerText}
                    </div>
                    <div className="text-[11px] font-mono opacity-85 mt-1">
                      {handshakeResult.technicalDetail} • Latency: {handshakeResult.latencyMs}ms
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setHandshakeResult(null)}
                  className="text-slate-500 hover:text-slate-800 p-1 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Saved Confirmation Banner */}
            {configLockedSaved && (
              <div className="p-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span>
                    Regional configuration locked & active payment adapters updated in PaySyncProvider for{' '}
                    {REGIONAL_SETUP_COUNTRIES.find((c) => c.code === wizardCountry)?.name}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard', 'cashier')}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                >
                  Open Cashier POS →
                </button>
              </div>
            )}

            {/* Bottom Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={handleTestAndVerifyConnection}
                disabled={isTestingConnection}
                className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white font-bold text-xs shadow-sm transition flex items-center gap-2 cursor-pointer"
              >
                {isTestingConnection ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Running Regional Handshake...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Test & Verify Connection</span>
                  </>
                )}
              </button>

              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-md transition flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Configuration</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* =================================================================== */}
      {/* MODAL: BIND PHYSICAL POS TERMINAL SERIAL NUMBER (NIGERIA)           */}
      {/* =================================================================== */}
      {terminalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-sm">Bind Physical POS Terminal (SN)</h3>
              </div>
              <button
                type="button"
                onClick={() => setTerminalModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTerminalSubmit} className="p-6 space-y-4 text-xs">
              {terminalModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{terminalModalError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Hardware Provider *
                </label>
                <select
                  aria-label="Terminal Hardware Provider"
                  value={newTerminalProvider}
                  onChange={(e) => {
                    const next = e.target.value as 'Moniepoint' | 'OPay' | 'Squad GTCO';
                    setNewTerminalProvider(next);
                    setNewTerminalSn(
                      next === 'Squad GTCO'
                        ? 'SQD-GT-9941'
                        : next === 'OPay'
                        ? 'OP-994821'
                        : 'MP-8839401'
                    );
                  }}
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900"
                >
                  <option value="Moniepoint">Moniepoint Smart POS</option>
                  <option value="OPay">OPay Android POS</option>
                  <option value="Squad GTCO">Squad by GTCO POS</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Terminal Serial Number (SN) *
                </label>
                <input
                  type="text"
                  required
                  value={newTerminalSn}
                  onChange={(e) => setNewTerminalSn(e.target.value)}
                  placeholder="e.g. MP-8839201"
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Assigned Checkout Counter *
                </label>
                <input
                  type="text"
                  required
                  value={newTerminalCounter}
                  onChange={(e) => setNewTerminalCounter(e.target.value)}
                  placeholder="e.g. Checkout Counter 1 (Front Till)"
                  className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl font-semibold text-slate-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTerminalModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Bind Terminal SN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
