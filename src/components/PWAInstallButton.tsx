import React, { useState, useEffect } from 'react';
import { Download, Check, Share, PlusSquare, X, MonitorSmartphone } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export const PWAInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    if (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    ) {
      setIsInstalled(true);
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuideModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setShowGuideModal(true);
    }
  };

  if (isInstalled) {
    return (
      <div
        className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-1 rounded bg-emerald-950/80 text-emerald-300 border border-emerald-500/40"
        title="PaySyncOS is installed as a standalone POS application"
      >
        <Check className="w-3 h-3 text-emerald-400" />
        <span>POS App Installed</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/30 transition cursor-pointer"
        title="Install PaySyncOS as a standalone Offline-First POS App on Windows, Android, or iPad"
      >
        <Download className="w-3 h-3" />
        <span className="hidden md:inline">Install POS App</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#E2E8F0] text-slate-900">
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#0F172A] text-emerald-400 flex items-center justify-center">
                <MonitorSmartphone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                  STANDALONE OFFLINE-FIRST PWA
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                  Install PaySyncOS on POS Touchscreen / Tablet
                </h3>
              </div>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  To install <strong>PaySyncOS</strong> on your iPad or iPhone POS counter:
                </p>
                <div className="flex items-center gap-3 rounded-xl bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                  <Share className="w-5 h-5 shrink-0 text-blue-600" />
                  <span>
                    1. Tap the <strong>Share</strong> button in Safari.
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-[#F8FAFC] p-3 border border-[#E2E8F0]">
                  <PlusSquare className="w-5 h-5 shrink-0 text-blue-600" />
                  <span>
                    2. Select <strong>Add to Home Screen</strong> to launch in standalone full-screen mode.
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-slate-600">
                <p>
                  Install <strong>PaySyncOS</strong> directly onto your Windows POS terminal, Android tablet, or desktop for zero-interruption offline checkout:
                </p>
                <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-[#E2E8F0] space-y-1.5 font-mono text-[11px] text-slate-700">
                  <div>• Chrome / Edge Address Bar: Click the &quot;Install PaySyncOS&quot; icon</div>
                  <div>• Local Vault DB: PaySyncOS_LocalVault_v1 (IndexedDB)</div>
                  <div>• Service Worker: Stale-While-Revalidate (Offline Cache Active)</div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-xl bg-[#0F172A] py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
