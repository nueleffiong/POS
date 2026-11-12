import React, { useEffect, useState, useRef } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { CheckCircle2, ShieldAlert, AlertTriangle, Info, X } from 'lucide-react';

export const GlobalCornerToast: React.FC = () => {
  const { syncToast, dismissSyncToast } = usePaySync();
  const [currentMessage, setCurrentMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(100);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const DURATION_MS = 4000;

  useEffect(() => {
    if (syncToast) {
      setCurrentMessage(syncToast);
      setVisible(true);
      setProgress(100);
      setIsPaused(false);

      if (timerRef.current) clearTimeout(timerRef.current);
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);

      const startTime = Date.now();
      const endTime = startTime + DURATION_MS;

      progressIntervalRef.current = setInterval(() => {
        if (!isPaused) {
          const remaining = Math.max(0, endTime - Date.now());
          const percentage = (remaining / DURATION_MS) * 100;
          setProgress(percentage);
          if (remaining <= 0) {
            if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
          }
        }
      }, 50);

      timerRef.current = setTimeout(() => {
        setVisible(false);
        setTimeout(() => {
          dismissSyncToast();
          setCurrentMessage(null);
        }, 200);
      }, DURATION_MS);
    } else {
      setVisible(false);
      if (timerRef.current) clearTimeout(timerRef.current);
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, [syncToast, dismissSyncToast]);

  const handleManualDismiss = () => {
    setVisible(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    setTimeout(() => {
      dismissSyncToast();
      setCurrentMessage(null);
    }, 150);
  };

  if (!visible || !currentMessage) return null;

  const lower = currentMessage.toLowerCase();
  const isErrorOrDenied =
    lower.includes('denied') ||
    lower.includes('expired') ||
    lower.includes('cannot') ||
    lower.includes('shortage') ||
    lower.includes('deficit') ||
    lower.includes('failed') ||
    lower.includes('rejected') ||
    lower.includes('double claim');

  const isWarning =
    lower.includes('warning') ||
    lower.includes('flagged') ||
    lower.includes('lock') ||
    lower.includes('alert') ||
    lower.includes('discrepancy');

  const isSuccess =
    lower.includes('✓') ||
    lower.includes('success') ||
    lower.includes('approved') ||
    lower.includes('cleared') ||
    lower.includes('created') ||
    lower.includes('received') ||
    lower.includes('bound') ||
    lower.includes('saved') ||
    lower.includes('switched') ||
    lower.includes('enrolled');

  return (
    <aside
      aria-label="System notification"
      role="status"
      aria-live="polite"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="fixed top-16 right-4 z-50 max-w-sm sm:max-w-md w-full sm:w-auto pointer-events-auto transition-all transform ease-out duration-200"
    >
      <div className="bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 shadow-2xl rounded-xl p-3 sm:p-3.5 flex items-start gap-3 relative overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
        {/* Status Indicator Icon */}
        <div className="mt-0.5 shrink-0">
          {isErrorOrDenied ? (
            <div className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30 flex items-center justify-center">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          ) : isWarning ? (
            <div className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          ) : isSuccess ? (
            <div className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
          ) : (
            <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center">
              <Info className="w-3.5 h-3.5" />
            </div>
          )}
        </div>

        {/* Message Content */}
        <div className="flex-1 min-w-0 pr-1">
          <p className="text-xs font-semibold text-slate-100 leading-snug break-words">
            {currentMessage}
          </p>
          <span className="text-[10px] font-mono text-slate-400 block mt-0.5">
            Auto-dismissing • Click ✕ to clear
          </span>
        </div>

        {/* Manual Dismiss Button */}
        <button
          type="button"
          onClick={handleManualDismiss}
          aria-label="Dismiss notification"
          className="text-slate-400 hover:text-white transition cursor-pointer p-1 -mr-1 -mt-0.5 rounded hover:bg-slate-800"
        >
          <X className="w-3.5 h-3.5" />
        </button>

        {/* Auto-Dismiss Progress Bar Line */}
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-slate-800">
          <div
            className={`h-full transition-all duration-75 ${
              isErrorOrDenied
                ? 'bg-rose-500'
                : isWarning
                ? 'bg-amber-400'
                : isSuccess
                ? 'bg-emerald-400'
                : 'bg-blue-400'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </aside>
  );
};
