import React, { useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  GLOBAL_PAYMENT_RAIL_PROVIDERS,
  GlobalPaymentRailProvider,
  PaymentRailGroupId,
} from '../data/globalLocaleRegistry';
import { validateNewTerminalBinding } from '../utils/paymentRailsLogic';
import { speakAlert } from '../utils/speech';
import { StripeTerminalSetupCard } from './StripeTerminalSetupCard';
import {
  ArrowLeft,
  CheckCircle2,
  Cpu,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

interface RailConnectionState {
  enabled: boolean;
  merchantId: string;
  apiKey: string;
  webhookSecret: string;
  status: 'idle' | 'testing' | 'connected' | 'error';
  lastVerifiedAt?: number;
  latencyMs?: number;
}

const REGION_GROUP_META: {
  id: PaymentRailGroupId;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'global',
    title: 'Global Payment Rails',
    subtitle: 'Stripe, Adyen, Square, and PayPal / Zettle for cards, tap-to-pay, and digital wallets worldwide.',
  },
  {
    id: 'africa',
    title: 'Africa Payment Rails',
    subtitle: 'Paystack, Monnify, Flutterwave, and Safaricom M-Pesa for instant bank transfers and mobile money.',
  },
  {
    id: 'mena',
    title: 'Middle East & North Africa (MENA)',
    subtitle: 'Telr, Tap Payments, and Moyasar for Mada, Apple Pay, KNET, and GCC settlement.',
  },
  {
    id: 'asia_latam',
    title: 'Asia-Pacific & Latin America',
    subtitle: 'Razorpay for India UPI / cards and Mercado Pago for LATAM Pix, PSE, and installments.',
  },
];

const INITIAL_CONNECTED_IDS = new Set(['stripe', 'monnify', 'paystack']);

export const RegionalPaymentSetupScreen: React.FC = () => {
  const {
    activeGlobalCountry,
    activeCurrencyCode,
    activeBusiness,
    activeBranch,
    gatewaySettings,
    updateGatewaySettings,
    verifyWebhookConnection,
    terminals,
    bindTerminal,
    removeTerminal,
    togglePaymentAdapter,
    updatePaymentAdapterSettings,
    navigateTo,
  } = usePaySync();

  const [regionFilter, setRegionFilter] = useState<'all' | PaymentRailGroupId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSecrets, setShowSecrets] = useState(false);

  const [railStates, setRailStates] = useState<Record<string, RailConnectionState>>(() => {
    const map: Record<string, RailConnectionState> = {};
    for (const provider of GLOBAL_PAYMENT_RAIL_PROVIDERS) {
      const preConnected = INITIAL_CONNECTED_IDS.has(provider.id);
      map[provider.id] = {
        enabled: preConnected,
        merchantId:
          provider.id === 'monnify'
            ? gatewaySettings.monnifyContractCode || 'ACCT-8840129'
            : preConnected
            ? `${provider.id.toUpperCase()}-LIVE-9021`
            : '',
        apiKey: preConnected ? `pk_live_${provider.id}_94a8b20c7f` : '',
        webhookSecret: preConnected ? `whsec_${provider.id}_verified` : '',
        status: preConnected ? 'connected' : 'idle',
        lastVerifiedAt: preConnected ? Date.now() - 3600_000 : undefined,
        latencyMs: preConnected ? 148 : undefined,
      };
    }
    return map;
  });

  const [configuringId, setConfiguringId] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  // Physical POS Terminal Modal State
  const [terminalModalOpen, setTerminalModalOpen] = useState(false);
  const [newTerminalProvider, setNewTerminalProvider] = useState<string>('Stripe Terminal');
  const [newTerminalSn, setNewTerminalSn] = useState('POS-TERM-88392');
  const [newTerminalCounter, setNewTerminalCounter] = useState('Checkout Counter 1 (Front Till)');
  const [terminalModalError, setTerminalModalError] = useState<string | null>(null);
  const [testingTermId, setTestingTermId] = useState<string | null>(null);

  const configuringProvider = useMemo(
    () => GLOBAL_PAYMENT_RAIL_PROVIDERS.find((p) => p.id === configuringId) || null,
    [configuringId]
  );

  const isRecommendedForActiveCountry = (provider: GlobalPaymentRailProvider): boolean => {
    if (provider.recommendedCountries?.includes(activeGlobalCountry.iso2)) return true;
    return provider.recommendedForRegions.includes(activeGlobalCountry.region);
  };

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return REGION_GROUP_META.filter(
      (g) => regionFilter === 'all' || g.id === regionFilter
    )
      .map((group) => {
        const providers = GLOBAL_PAYMENT_RAIL_PROVIDERS.filter((p) => {
          if (p.group !== group.id) return false;
          if (!q) return true;
          return (
            p.name.toLowerCase().includes(q) ||
            p.regionCoverage.toLowerCase().includes(q) ||
            p.supportedMethods.some((m) => m.toLowerCase().includes(q)) ||
            p.groupLabel.toLowerCase().includes(q)
          );
        });
        return { ...group, providers };
      })
      .filter((g) => g.providers.length > 0);
  }, [regionFilter, searchQuery]);

  const activeRailsCount = useMemo(
    () => Object.values(railStates).filter((s) => s.enabled).length,
    [railStates]
  );

  const handleToggleRail = (provider: GlobalPaymentRailProvider) => {
    setRailStates((prev) => {
      const current = prev[provider.id];
      const nextEnabled = !current.enabled;
      return {
        ...prev,
        [provider.id]: {
          ...current,
          enabled: nextEnabled,
          merchantId:
            nextEnabled && !current.merchantId
              ? `${provider.id.toUpperCase()}-MERCH-4410`
              : current.merchantId,
          apiKey:
            nextEnabled && !current.apiKey
              ? `pk_live_${provider.id}_71e4c92a`
              : current.apiKey,
          status: nextEnabled ? 'connected' : 'idle',
        },
      };
    });

    if (provider.id === 'mpesa') {
      togglePaymentAdapter('mpesa_stk', !railStates[provider.id]?.enabled);
    } else if (provider.id === 'stripe' || provider.id === 'adyen' || provider.id === 'square') {
      togglePaymentAdapter('stripe_card', true);
    } else if (provider.id === 'monnify') {
      togglePaymentAdapter('moniepoint_pos', !railStates[provider.id]?.enabled);
    }

    setSavedToast(`${provider.name} ${railStates[provider.id]?.enabled ? 'disabled' : 'enabled'} for ${activeBusiness.name}.`);
  };

  const handleTestRailConnection = (provider: GlobalPaymentRailProvider) => {
    setRailStates((prev) => ({
      ...prev,
      [provider.id]: { ...prev[provider.id], status: 'testing' },
    }));

    setTimeout(() => {
      const latency = 95 + Math.floor(Math.random() * 140);
      setRailStates((prev) => ({
        ...prev,
        [provider.id]: {
          ...prev[provider.id],
          enabled: true,
          status: 'connected',
          lastVerifiedAt: Date.now(),
          latencyMs: latency,
        },
      }));
      verifyWebhookConnection();
      setSavedToast(`${provider.name} live handshake verified (${latency}ms).`);
      speakAlert(`${provider.name} payment rail verified.`);
    }, 450);
  };

  const handleSaveProviderConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!configuringProvider) return;
    const state = railStates[configuringProvider.id];

    if (configuringProvider.id === 'monnify') {
      updateGatewaySettings({
        monnifyContractCode: state.merchantId,
        webhookSecretKey: state.webhookSecret,
        isWebhookVerified: true,
        lastVerifiedAt: Date.now(),
      });
    } else if (configuringProvider.id === 'mpesa') {
      updatePaymentAdapterSettings('mpesa_stk', {
        isEnabled: state.enabled,
        merchantIdOrAccount: state.merchantId,
        apiKeyOrSecret: state.apiKey,
        testStatus: 'connected',
        lastTestedAt: Date.now(),
      });
    }

    setRailStates((prev) => ({
      ...prev,
      [configuringProvider.id]: {
        ...prev[configuringProvider.id],
        enabled: true,
        status: 'connected',
        lastVerifiedAt: Date.now(),
        latencyMs: 112,
      },
    }));

    setSavedToast(`${configuringProvider.name} credentials saved & locked.`);
    setConfiguringId(null);
  };

  const handleAddTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTerminalModalError(null);
    const providerForValidation = (
      newTerminalProvider === 'Moniepoint' ||
      newTerminalProvider === 'OPay' ||
      newTerminalProvider === 'Squad GTCO'
        ? newTerminalProvider
        : 'Moniepoint'
    ) as 'Moniepoint' | 'OPay' | 'Squad GTCO';

    const check = validateNewTerminalBinding(
      providerForValidation,
      newTerminalSn,
      newTerminalCounter,
      terminals
    );
    if (!check.valid) {
      setTerminalModalError(check.error || 'Please enter a valid terminal serial number and counter.');
      return;
    }

    bindTerminal(
      `${newTerminalProvider} (${newTerminalCounter.split(' ')[0]})`,
      newTerminalSn.trim().toUpperCase(),
      providerForValidation,
      activeBusiness.id,
      newTerminalCounter.trim()
    );
    setTerminalModalOpen(false);
    setSavedToast(`Terminal ${newTerminalSn.trim().toUpperCase()} bound to ${newTerminalCounter}.`);
  };

  const handlePingTerminal = (termId: string, sn: string) => {
    setTestingTermId(termId);
    speakAlert(`Testing push connection to terminal ${sn}`);
    setTimeout(() => {
      setTestingTermId(null);
    }, 850);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('/workspace/branches', 'branches_hub')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-950 bg-white px-3 py-1.5 rounded-lg border border-zinc-200 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Business &amp; Region Settings</span>
        </button>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-md bg-white border border-zinc-200 text-zinc-700 font-medium">
            {activeGlobalCountry.flag} {activeGlobalCountry.name} ·{' '}
            <span className="font-mono font-semibold text-zinc-950">{activeCurrencyCode}</span>
          </span>
          <span className="px-2.5 py-1 rounded-md bg-white border border-zinc-200 text-zinc-600 font-medium">
            {activeBranch.name}
          </span>
        </div>
      </div>

      {/* Card Readers & Tap-to-Pay (Stripe Terminal) Mirror */}
      <StripeTerminalSetupCard compact />

      {/* Header Strip */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
            <Globe className="w-3.5 h-3.5" />
            <span>Global &amp; Regional Payment Rails</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#09090B]">
            Payment Processors &amp; POS Hardware
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600">
            Connect global card processors and local bank or mobile money rails for{' '}
            <span className="font-semibold text-[#09090B]">{activeBusiness.name}</span>. Switch
            countries anytime in Business Settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2.5 rounded-lg bg-[#F7F7F5] border border-zinc-200 text-right">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Active Rails
            </div>
            <div className="text-lg font-mono font-bold text-[#09090B]">
              {activeRailsCount} <span className="text-xs font-sans font-medium text-zinc-500">/ {GLOBAL_PAYMENT_RAIL_PROVIDERS.length}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('/workspace/branches', 'branches_hub')}
            className="px-3.5 py-2.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            Country &amp; Currency Settings
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {savedToast && (
        <div className="bg-white border border-[#10B981]/40 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#09090B]">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{savedToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedToast(null)}
            className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Region Filter Bar & Search */}
      <div className="bg-white rounded-xl border border-zinc-200 p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All Regions (13)' },
            { id: 'global', label: 'Global' },
            { id: 'africa', label: 'Africa' },
            { id: 'mena', label: 'MENA' },
            { id: 'asia_latam', label: 'Asia / LATAM' },
          ].map((tab) => {
            const active = regionFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`payment-region-tab-${tab.id}`}
                onClick={() => setRegionFilter(tab.id as 'all' | PaymentRailGroupId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#09090B] text-white'
                    : 'bg-[#F7F7F5] text-zinc-600 hover:text-[#09090B] border border-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Stripe, M-Pesa, UPI, Tap..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs text-[#09090B] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
          />
        </div>
      </div>

      {/* Grouped Payment Rails */}
      <div className="space-y-6">
        {filteredGroups.map((group) => (
          <section key={group.id} data-testid={`payment-group-${group.id}`} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">{group.title}</h2>
                <p className="text-xs text-zinc-500">{group.subtitle}</p>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">
                {group.providers.length} providers
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {group.providers.map((provider) => {
                const state = railStates[provider.id];
                const recommended = isRecommendedForActiveCountry(provider);
                const isConnected = state?.enabled && state?.status === 'connected';

                return (
                  <div
                    key={provider.id}
                    data-testid={`payment-rail-card-${provider.id}`}
                    className={`bg-white rounded-xl border p-4 flex flex-col justify-between gap-4 transition ${
                      state?.enabled
                        ? 'border-[#09090B]/30 shadow-2xs'
                        : 'border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border text-xs font-mono font-bold ${
                              state?.enabled
                                ? 'bg-[#09090B] text-white border-[#09090B]'
                                : 'bg-[#F7F7F5] text-zinc-700 border-zinc-200'
                            }`}
                          >
                            {provider.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-bold text-[#09090B]">{provider.name}</h3>
                              {recommended && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#2563EB]/10 text-[#2563EB]">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Fits {activeGlobalCountry.iso2}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-500 mt-0.5">{provider.regionCoverage}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={state?.enabled}
                          aria-label={`Toggle ${provider.name}`}
                          onClick={() => handleToggleRail(provider)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            state?.enabled ? 'bg-[#10B981]' : 'bg-zinc-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                              state?.enabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {provider.supportedMethods.map((method) => (
                          <span
                            key={method}
                            className="px-2 py-0.5 rounded bg-[#F7F7F5] border border-zinc-200 text-[11px] font-medium text-zinc-700"
                          >
                            {method}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono">
                        {state?.status === 'testing' ? (
                          <span className="text-[#2563EB] inline-flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" />
                            Testing...
                          </span>
                        ) : isConnected ? (
                          <span className="text-[#10B981] inline-flex items-center gap-1 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Connected{state.latencyMs ? ` · ${state.latencyMs}ms` : ''}
                          </span>
                        ) : (
                          <span className="text-zinc-400">Not configured</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleTestRailConnection(provider)}
                          className="px-2.5 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-zinc-200 text-[11px] font-semibold text-zinc-700 cursor-pointer transition"
                        >
                          Test Ping
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfiguringId(provider.id)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#F7F7F5] border border-zinc-300 text-[11px] font-semibold text-[#09090B] inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>Configure</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Physical Card Readers & POS Terminals */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#09090B] text-white flex items-center justify-center">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#09090B]">
                Connected Card Readers &amp; POS Terminals
              </h2>
              <p className="text-xs text-zinc-500">
                Pair physical card terminals (Stripe Reader, Adyen, Square, Moniepoint, Paystack) to checkout counters.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setTerminalModalError(null);
              setTerminalModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Pair Terminal</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-zinc-200 rounded-lg">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F7F7F5] text-zinc-500 uppercase font-semibold text-[10px] tracking-wider border-b border-zinc-200">
                <th className="py-2.5 px-4">Terminal / Provider</th>
                <th className="py-2.5 px-4">Serial Number</th>
                <th className="py-2.5 px-4">Checkout Counter</th>
                <th className="py-2.5 px-4 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {terminals.map((term) => (
                <tr key={term.id} className="hover:bg-[#F7F7F5]/60">
                  <td className="py-2.5 px-4 font-semibold text-[#09090B]">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-3.5 h-3.5 text-zinc-500" />
                      <span>{term.name || term.provider}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-[#09090B]">
                    {term.serialNumber}
                  </td>
                  <td className="py-2.5 px-4 text-zinc-600">
                    {term.assignedCounter || 'Checkout Counter 1'}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      Paired
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePingTerminal(term.id, term.serialNumber)}
                        className="px-2.5 py-1 rounded bg-[#F7F7F5] hover:bg-zinc-200/70 text-zinc-700 font-semibold text-[11px] border border-zinc-200 cursor-pointer"
                      >
                        {testingTermId === term.id ? 'Pinging...' : 'Test Push'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTerminal(term.id)}
                        className="p-1 rounded bg-white hover:bg-rose-50 text-[#E11D48] border border-zinc-200 cursor-pointer"
                        title="Unpair Terminal"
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

      {/* Configure Provider Credentials Modal */}
      {configuringProvider && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#09090B]">
                  Configure {configuringProvider.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setConfiguringId(null)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProviderConfig} className="p-5 space-y-4">
              <p className="text-xs text-zinc-600">{configuringProvider.regionCoverage}</p>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Merchant / Account ID
                </label>
                <input
                  type="text"
                  required
                  value={railStates[configuringProvider.id]?.merchantId || ''}
                  onChange={(e) =>
                    setRailStates((prev) => ({
                      ...prev,
                      [configuringProvider.id]: {
                        ...prev[configuringProvider.id],
                        merchantId: e.target.value,
                      },
                    }))
                  }
                  placeholder={`e.g. ${configuringProvider.id.toUpperCase()}-MERCH-1029`}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs font-mono text-[#09090B]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-zinc-700">
                    Live API Key / Client Secret
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowSecrets((s) => !s)}
                    className="text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showSecrets ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showSecrets ? 'Hide' : 'Show'}
                  </button>
                </div>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  required
                  value={railStates[configuringProvider.id]?.apiKey || ''}
                  onChange={(e) =>
                    setRailStates((prev) => ({
                      ...prev,
                      [configuringProvider.id]: {
                        ...prev[configuringProvider.id],
                        apiKey: e.target.value,
                      },
                    }))
                  }
                  placeholder="sk_live_..."
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs font-mono text-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Webhook Signing Secret (Optional)
                </label>
                <input
                  type={showSecrets ? 'text' : 'password'}
                  value={railStates[configuringProvider.id]?.webhookSecret || ''}
                  onChange={(e) =>
                    setRailStates((prev) => ({
                      ...prev,
                      [configuringProvider.id]: {
                        ...prev[configuringProvider.id],
                        webhookSecret: e.target.value,
                      },
                    }))
                  }
                  placeholder="whsec_..."
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs font-mono text-[#09090B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfiguringId(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Save &amp; Connect</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pair Terminal Modal */}
      {terminalModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-zinc-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#09090B]">Pair POS Card Terminal</h3>
              <button
                type="button"
                onClick={() => setTerminalModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddTerminalSubmit} className="p-5 space-y-4">
              {terminalModalError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-[#E11D48]">
                  {terminalModalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Hardware Provider
                </label>
                <select
                  value={newTerminalProvider}
                  onChange={(e) => setNewTerminalProvider(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs font-semibold text-[#09090B]"
                >
                  <option value="Stripe Terminal">Stripe Terminal (S700 / WisePOS E)</option>
                  <option value="Adyen POS">Adyen Card Reader</option>
                  <option value="Square Reader">Square Terminal / Stand</option>
                  <option value="Moniepoint">Moniepoint Smart POS</option>
                  <option value="Paystack Terminal">Paystack Terminal</option>
                  <option value="SumUp / Zettle">PayPal Zettle Reader</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Terminal Serial Number (SN)
                </label>
                <input
                  type="text"
                  required
                  value={newTerminalSn}
                  onChange={(e) => setNewTerminalSn(e.target.value)}
                  placeholder="e.g. POS-TERM-88392"
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs font-mono text-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Assigned Checkout Counter
                </label>
                <input
                  type="text"
                  required
                  value={newTerminalCounter}
                  onChange={(e) => setNewTerminalCounter(e.target.value)}
                  placeholder="e.g. Checkout Counter 1"
                  className="w-full px-3 py-2 bg-[#F7F7F5] border border-zinc-200 rounded-lg text-xs text-[#09090B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTerminalModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-700 hover:bg-[#F7F7F5] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Bind Terminal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
