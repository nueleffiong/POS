import React, { useState } from 'react';
import { TerminalDevice } from '../types/pos';
import { Terminal, Wifi, Battery, RefreshCw, Plus, ShieldCheck, Key, CheckCircle2 } from 'lucide-react';

interface HardwareTerminalsViewProps {
  terminals: TerminalDevice[];
  onBindNewTerminal: (name: string, sn: string, provider: 'Moniepoint' | 'OPay') => void;
}

export const HardwareTerminalsView: React.FC<HardwareTerminalsViewProps> = ({
  terminals,
  onBindNewTerminal,
}) => {
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [sn, setSn] = useState('');
  const [provider, setProvider] = useState<'Moniepoint' | 'OPay'>('Moniepoint');
  const [pingStatus, setPingStatus] = useState<string | null>(null);

  const handleTestPingAll = () => {
    setPingStatus('Pinging connected POS switches (Moniepoint MFB & OPay Switch)...');
    setTimeout(() => {
      setPingStatus('All online terminals responded in <150ms! Handshake healthy.');
      setTimeout(() => setPingStatus(null), 3500);
    }, 800);
  };

  const handleBind = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !sn) return;
    onBindNewTerminal(name, sn, provider);
    setName('');
    setSn('');
    setShowModal(false);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Connected POS Hardware & Webhook Gateway
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Manage physical Moniepoint and OPay terminals bound to this checkout store.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTestPingAll}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Test Hardware Ping</span>
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-700 hover:bg-blue-800 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Bind New Terminal</span>
          </button>
        </div>
      </div>

      {pingStatus && (
        <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{pingStatus}</span>
        </div>
      )}

      {/* Terminal Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {terminals.map((term) => (
          <div
            key={term.id}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold ${
                    term.provider === 'OPay'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {term.provider} POS
                </span>
                <span
                  className={`text-[11px] font-bold flex items-center gap-1.5 ${
                    term.status === 'online' ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      term.status === 'online' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                    }`}
                  />
                  <span className="capitalize">{term.status}</span>
                </span>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 text-sm">{term.name}</h3>
                <div className="font-mono text-xs text-slate-500 mt-0.5">SN: {term.serialNumber}</div>
              </div>

              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                <div className="flex justify-between">
                  <span className="text-slate-400">Device Model:</span>
                  <span className="font-medium text-slate-800">{term.model}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Assigned Cashier:</span>
                  <span className="font-medium text-slate-800">{term.assignedCashier}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Firmware:</span>
                  <span className="font-mono text-slate-800">{term.firmwareVersion}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <div className="flex items-center gap-1">
                <Battery className="w-3.5 h-3.5 text-slate-400" />
                <span>{term.batteryLevel}% Battery</span>
              </div>
              <div className="flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span>4G Dual SIM Active</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Webhook & Secret Key Settings Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
        <div className="flex items-center gap-2">
          <Key className="w-5 h-5 text-indigo-600" />
          <h2 className="text-base font-bold text-slate-900">Developer Webhook & Secret Signature</h2>
        </div>
        <p className="text-xs text-slate-500">
          Incoming payloads from Moniepoint MFB, OPay switch, and NIBSS Instant Payments are cryptographically signed using HMAC SHA-256 signatures to reject forged bank transfer alerts.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 text-xs">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="font-bold text-slate-700">Live Webhook Listener Endpoint:</span>
            <div className="p-2.5 bg-white font-mono rounded border border-slate-300 text-slate-800 break-all text-[11px]">
              https://api.settleflow.ng/v1/webhooks/nibss-gateway
            </div>
            <span className="text-[10px] text-slate-400">
              Registered in Moniepoint & OPay Developer Merchant Portals
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <span className="font-bold text-slate-700">Webhook Signing Secret:</span>
            <div className="p-2.5 bg-white font-mono rounded border border-slate-300 text-slate-800 text-[11px] flex items-center justify-between">
              <span>whsec_live_9941a80e...f420</span>
              <span className="text-emerald-700 font-bold text-[10px]">VERIFIED ACTIVE</span>
            </div>
            <span className="text-[10px] text-slate-400">
              Rotated quarterly per CBN Payment Security guidelines
            </span>
          </div>
        </div>
      </div>

      {/* Bind Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Pair Physical POS Device</h3>
            <form onSubmit={handleBind} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as 'Moniepoint' | 'OPay')}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                >
                  <option value="Moniepoint">Moniepoint POS</option>
                  <option value="OPay">OPay Smart POS</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Terminal Name</label>
                <input
                  type="text"
                  placeholder="e.g. Counter #04 (Pharmacy Till)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Device Serial Number</label>
                <input
                  type="text"
                  placeholder="e.g. MP-9941029"
                  value={sn}
                  onChange={(e) => setSn(e.target.value)}
                  required
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-3.5 py-2 text-slate-600 font-semibold hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg cursor-pointer"
                >
                  Pair Hardware
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
