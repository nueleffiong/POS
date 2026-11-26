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
        className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30"
        title="MbiteOS is installed as a standalone POS application"
      >
        <Check className="w-3 h-3 text-[#10B981]" />
        <span>POS App Installed</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="inline-flex items-center gap-1 text-[11px] font-semibold px-3 py-1 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white transition cursor-pointer"
        title="Install MbiteOS as a standalone Offline-First POS App on Windows, Android, or iPad"
      >
        <Download className="w-3 h-3" />
        <span className="hidden md:inline">Install POS App</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/60 backdrop-blur-xs p-4">
          <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#E4E4E7] text-[#09090B]">
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-[#09090B] cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5 mb-3">
              <div className="w-9 h-9 rounded-xl bg-[#09090B] text-[#10B981] flex items-center justify-center">
                <MonitorSmartphone className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-[#10B981]/10 text-[#10B981]">
                  STANDALONE OFFLINE-FIRST PWA
                </span>
                <h3 className="text-sm font-bold text-[#09090B] mt-0.5">
                  Install MbiteOS on POS Touchscreen / Tablet
                </h3>
              </div>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-zinc-600">
                <p>
                  To install <strong>MbiteOS</strong> on your iPad or iPhone POS counter:
                </p>
                <div className="flex items-center gap-3 rounded-xl bg-[#F7F7F5] p-3 border border-[#E4E4E7]">
                  <Share className="w-5 h-5 shrink-0 text-[#2563EB]" />
                  <span>
                    1. Tap the <strong>Share</strong> button in Safari.
                  </span>
                </div>
                <div className="flex items-center gap-3 rounded-xl bg-[#F7F7F5] p-3 border border-[#E4E4E7]">
                  <PlusSquare className="w-5 h-5 shrink-0 text-[#2563EB]" />
                  <span>
                    2. Select <strong>Add to Home Screen</strong> to launch in standalone full-screen mode.
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-zinc-600">
                <p>
                  Install <strong>MbiteOS</strong> directly onto your Windows POS terminal, Android tablet, or desktop for zero-interruption offline checkout:
                </p>
                <div className="rounded-xl bg-[#F7F7F5] p-3.5 border border-[#E4E4E7] space-y-1.5 font-mono text-[11px] text-zinc-700">
                  <div>• Chrome / Edge Address Bar: Click the &quot;Install MbiteOS&quot; icon</div>
                  <div>• Local Vault Engine: IndexedDB Offline Persistence</div>
                  <div>• Service Worker: Stale-While-Revalidate (Offline Cache Active)</div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 w-full rounded-full bg-[#09090B] py-2.5 text-xs font-semibold text-white hover:bg-zinc-800 tactile-btn-shadow cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
