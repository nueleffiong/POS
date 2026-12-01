import React, { useState } from 'react';
import {
  Wifi,
  Smartphone,
  CreditCard,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Unplug,
  AlertCircle,
  BatteryCharging,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import type { StripeTerminalDeviceType } from '../types/paysync';
import {
  STRIPE_TERMINAL_READER_CATALOG,
  validateStripeBackendEndpointUrl,
} from '../services/stripeTerminalAdapter';

interface StripeTerminalSetupCardProps {
  compact?: boolean;
}

export const StripeTerminalSetupCard: React.FC<StripeTerminalSetupCardProps> = ({
  compact = false,
}) => {
  const {
    branches,
    activeBranchId,
    activeBranch,
    terminalConfigsByBranch,
    updateBranchTerminalConfig,
    pairBranchTerminalReader,
    disconnectBranchTerminalReader,
  } = useMbiteCore();

  const resolvedBranchId =
    activeBranchId !== 'all' ? activeBranchId : activeBranch?.id || branches[0]?.id || 'ikeja';
  const branchLabel =
    branches.find((b) => b.id === resolvedBranchId)?.name || activeBranch?.name || 'Main Branch';

  const config = terminalConfigsByBranch[resolvedBranchId] || {
    enabled: true,
    mode: 'sandbox_simulator' as const,
  };

  const [selectedDevice, setSelectedDevice] = useState<StripeTerminalDeviceType>(
    config.pairedReader?.deviceType || 'tap_to_pay_phone'
  );
  const [pairing, setPairing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleModeChange = (mode: 'sandbox_simulator' | 'live_backend') => {
    setErrorMsg(null);
    updateBranchTerminalConfig(resolvedBranchId, { mode, enabled: true });
  };

  const handlePairReader = async () => {
    setErrorMsg(null);
    if (config.mode === 'live_backend') {
      const check = validateStripeBackendEndpointUrl(config.backendEndpointUrl);
      if (!check.valid) {
        setErrorMsg(check.error || 'Enter a valid https:// Backend Token Endpoint URL.');
        return;
      }
    }
    setPairing(true);
    const res = await pairBranchTerminalReader(resolvedBranchId, selectedDevice);
    setPairing(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Could not pair card reader.');
    }
  };

  const isConnected = config.pairedReader?.status === 'connected';

  return (
    <section
      data-testid="stripe-terminal-setup-card"
      className={`bg-white border border-[#E4E4E7] rounded-2xl ${
        compact ? 'p-5' : 'p-6'
      } shadow-[0_1px_2px_rgba(9,9,11,0.04)] space-y-5`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
            <Wifi className="w-5 h-5 rotate-90" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#09090B]">
                Card Readers &amp; Tap-to-Pay (Stripe Terminal)
              </h3>
              <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                {branchLabel}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              Accept contactless cards, Apple Pay, Google Pay, and EMV chip payments on any POS counter.
            </p>
          </div>
        </div>

        {/* Live Status Badge */}
        {isConnected && config.pairedReader ? (
          <div className="flex items-center gap-2">
            <span
              data-testid="stripe-terminal-connected-badge"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] text-xs font-bold"
            >
              <span className="w-2 h-2 rounded-full bg-[#10B981]" />
              <span>Connected · {config.pairedReader.label}</span>
              {typeof config.pairedReader.batteryLevel === 'number' && (
                <span className="inline-flex items-center gap-0.5 ms-1 font-mono text-[11px] text-[#059669]/90">
                  <BatteryCharging className="w-3.5 h-3.5" />
                  {config.pairedReader.batteryLevel}%
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => disconnectBranchTerminalReader(resolvedBranchId)}
              data-testid="stripe-terminal-disconnect-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-zinc-700 transition-colors cursor-pointer"
            >
              <Unplug className="w-3.5 h-3.5 text-[#E11D48]" />
              <span>Disconnect</span>
            </button>
          </div>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-500 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-zinc-400" />
            <span>No Reader Paired</span>
          </span>
        )}
      </div>

      {/* Mode Switch */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-1 bg-[#F7F7F5] border border-[#E4E4E7] rounded-xl">
        <button
          type="button"
          onClick={() => handleModeChange('sandbox_simulator')}
          data-testid="stripe-mode-simulator"
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            config.mode === 'sandbox_simulator'
              ? 'bg-white text-[#09090B] border border-[#E4E4E7] shadow-xs'
              : 'text-zinc-500 hover:text-[#09090B]'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#2563EB]" />
          <span>Demo Simulator (Test Tap-to-Pay)</span>
        </button>
        <button
          type="button"
          onClick={() => handleModeChange('live_backend')}
          data-testid="stripe-mode-live"
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
            config.mode === 'live_backend'
              ? 'bg-white text-[#09090B] border border-[#E4E4E7] shadow-xs'
              : 'text-zinc-500 hover:text-[#09090B]'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-[#10B981]" />
          <span>Live Stripe Terminal (Connect Backend)</span>
        </button>
      </div>

      {/* Live Mode Non-Secret Configuration */}
      {config.mode === 'live_backend' && (
        <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                Backend Token Endpoint URL
              </label>
              <input
                type="url"
                value={config.backendEndpointUrl || ''}
                onChange={(e) =>
                  updateBranchTerminalConfig(resolvedBranchId, {
                    backendEndpointUrl: e.target.value,
                  })
                }
                placeholder="https://api.yourstore.com/stripe/connection-token"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E4E4E7] rounded-xl text-[#09090B] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                Stripe Location ID (tml_...)
              </label>
              <input
                type="text"
                value={config.stripeLocationId || ''}
                onChange={(e) =>
                  updateBranchTerminalConfig(resolvedBranchId, {
                    stripeLocationId: e.target.value,
                  })
                }
                placeholder="tml_F8x9K2pLq0MainStore"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#E4E4E7] rounded-xl text-[#09090B] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>
          <p className="text-[11px] text-zinc-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            <span>
              Your Stripe secret key stays securely on your backend server — MbiteOS only requests short-lived Terminal connection tokens.
            </span>
          </p>
        </div>
      )}

      {/* Device Selector Grid */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
          Select Card Reader or NFC Device
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {STRIPE_TERMINAL_READER_CATALOG.map((reader) => {
            const active = selectedDevice === reader.deviceType;
            const currentlyPaired =
              isConnected && config.pairedReader?.deviceType === reader.deviceType;
            return (
              <button
                key={reader.deviceType}
                type="button"
                onClick={() => setSelectedDevice(reader.deviceType)}
                data-testid={`reader-option-${reader.deviceType}`}
                className={`text-start p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'border-[#2563EB] bg-[#2563EB]/[0.04] ring-1 ring-[#2563EB]/20'
                    : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center shrink-0">
                    {reader.deviceType === 'tap_to_pay_phone' ? (
                      <Smartphone className="w-4 h-4 text-[#09090B]" />
                    ) : (
                      <CreditCard className="w-4 h-4 text-[#09090B]" />
                    )}
                  </div>
                  {currentlyPaired && (
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-bold text-[#09090B] leading-snug">
                    {reader.label}
                  </div>
                  <div className="text-[10.5px] text-zinc-500 mt-0.5 line-clamp-2">
                    {reader.subtitle}
                  </div>
                </div>
                <div className="text-[10px] font-mono font-semibold text-zinc-500">
                  {reader.connectionType}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/25 text-xs font-semibold text-[#E11D48]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E4E4E7]">
        <div className="text-xs text-zinc-500">
          {config.mode === 'sandbox_simulator'
            ? 'Demo Simulator lets you test Visa Tap, Apple Pay, and declined card flows right at the POS Register.'
            : 'Connects to your live Stripe Terminal backend for real in-person card capture.'}
        </div>
        <button
          type="button"
          onClick={handlePairReader}
          disabled={pairing}
          data-testid="stripe-pair-reader-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${pairing ? 'animate-spin' : ''}`} />
          <span>
            {pairing
              ? 'Discovering Reader...'
              : isConnected
              ? 'Switch / Re-Pair Reader'
              : 'Discover & Pair Reader'}
          </span>
        </button>
      </div>
    </section>
  );
};
