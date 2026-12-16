import React, { useState } from 'react';
import { BankRailHealth } from '../types/pos';
import { Radio, Zap, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { getAudioEnabled, setAudioEnabled } from '../utils/speech';

interface NetworkWeatherBarProps {
  rails: BankRailHealth[];
  onSimulateWebhook: () => void;
  unclaimedCount: number;
  isOffline: boolean;
  onToggleOffline: () => void;
  offlineQueueCount: number;
}

export const NetworkWeatherBar: React.FC<NetworkWeatherBarProps> = ({
  rails,
  onSimulateWebhook,
  unclaimedCount,
  isOffline,
  onToggleOffline,
  offlineQueueCount,
}) => {
  const [audioActive, setAudioActiveState] = useState(getAudioEnabled());

  const toggleAudio = () => {
    const nextState = !audioActive;
    setAudioActiveState(nextState);
    setAudioEnabled(nextState);
  };

  const getStatusColor = (status: BankRailHealth['status']) => {
    switch (status) {
      case 'instant':
        return 'text-emerald-700 bg-emerald-50 border-emerald-200';
      case 'fast':
        return 'text-blue-700 bg-blue-50 border-blue-200';
      case 'delay':
        return 'text-amber-700 bg-amber-50 border-amber-200';
      case 'failure':
        return 'text-rose-700 bg-rose-50 border-rose-200';
    }
  };

  const getDotColor = (status: BankRailHealth['status']) => {
    switch (status) {
      case 'instant':
        return 'bg-emerald-500';
      case 'fast':
        return 'bg-blue-600';
      case 'delay':
        return 'bg-amber-500';
      case 'failure':
        return 'bg-rose-500';
    }
  };

  return (
    <div className="bg-slate-900 text-slate-200 border-b border-slate-800 text-xs py-1.5 px-4">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2">
        {/* Rail health ticker */}
        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto py-0.5 no-scrollbar">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold uppercase tracking-wider shrink-0 mr-1 text-[11px]">
            <Radio className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
            <span>Payment Rail Status:</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {rails.map((rail) => (
              <div
                key={rail.id}
                title={rail.note}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] whitespace-nowrap ${getStatusColor(
                  rail.status
                )}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotColor(rail.status)}`} />
                <span className="font-medium">{rail.rail}:</span>
                <span className="tabular-nums font-semibold">{rail.uptime}%</span>
                <span className="text-[10px] opacity-75">
                  ({rail.status === 'instant' ? 'Instant' : rail.status === 'fast' ? 'Fast' : rail.status === 'delay' ? '30s Lag' : 'High Failures'})
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Global Demo Action Buttons */}
        <div className="flex items-center gap-2.5 shrink-0 ml-auto flex-wrap sm:flex-nowrap">
          {/* Offline Mode Toggle (Pro-Tip #2) */}
          <button
            type="button"
            onClick={onToggleOffline}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold transition-all border cursor-pointer ${
              isOffline
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-xs'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
            title="Simulate store internet outage and local offline POS queue"
          >
            <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                  isOffline ? 'bg-slate-950' : 'bg-emerald-400'
                }`}
              />
              <span
                className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                  isOffline ? 'bg-slate-950' : 'bg-emerald-400'
                }`}
              />
            </span>
            <span>{isOffline ? 'Offline Mode (Active)' : 'Internet: Online'}</span>
            {offlineQueueCount > 0 && (
              <span className="bg-slate-900 text-amber-300 px-1.5 py-0.2 rounded-full text-[10px] font-mono">
                {offlineQueueCount} queued
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleAudio}
            className={`flex items-center gap-1.5 px-2 py-1 rounded text-[11px] transition-colors border ${
              audioActive
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                : 'bg-slate-800/50 text-slate-400 border-slate-800 hover:text-slate-300'
            }`}
            title="Toggle Voice Alerts for incoming transfers"
          >
            {audioActive ? (
              <>
                <Volume2 className="w-3 h-3 text-emerald-400" />
                <span>Voice: ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3 h-3 text-slate-400" />
                <span>Voice: Muted</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSimulateWebhook}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-[11px] transition-all shadow-sm active:scale-95 cursor-pointer"
            title="Simulate customer paying via Moniepoint/OPay bank transfer"
          >
            <Sparkles className="w-3 h-3 text-indigo-200" />
            <span>Simulate Incoming Webhook</span>
            {unclaimedCount > 0 && (
              <span className="bg-amber-400 text-slate-950 font-bold px-1 rounded-full text-[10px] tabular-nums">
                {unclaimedCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
