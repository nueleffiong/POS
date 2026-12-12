import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Video,
  X,
} from 'lucide-react';
import type { LandingCurrency } from './LandingPage';
import { trackEvent } from '../lib/analytics';

export interface ExplainerChapter {
  id: string;
  code: string;
  label: string;
  title: string;
  subline: string;
  startSec: number;
  endSec: number;
  metricLabel: string;
  tags: string[];
}

export const EXPLAINER_TOTAL_SECONDS = 30;

export const EXPLAINER_CHAPTERS: ExplainerChapter[] = [
  {
    id: 'offline-pos',
    code: '01',
    label: '01 Offline POS',
    title: 'Checkout offline & reconcile every shift',
    subline: 'Scan barcodes or IMEIs, split Cash/Transfer/Card, and close with $0 variance.',
    startSec: 0,
    endSec: 6,
    metricLabel: 'POS #03 · Variance Cleared',
    tags: ['Offline Queue', 'Split Tender', '80mm Thermal'],
  },
  {
    id: 'fifo-suppliers',
    code: '02',
    label: '02 FIFO & Suppliers',
    title: 'Landed-cost lots, kits & blind stocktakes',
    subline: 'Track FIFO unit costs, break cartons automatically, and catch missing shelves.',
    startSec: 6,
    endSec: 12,
    metricLabel: 'Lot #PO-92 · FIFO Active',
    tags: ['Landed Cost', 'Kit Deduction', 'Blind Count'],
  },
  {
    id: 'invoices-books',
    code: '03',
    label: '03 Invoices & Books',
    title: 'Milestone B2B invoices & audit-ready ledgers',
    subline: 'Merge waybills, compute WHT/retention, capture WhatsApp receipts, export to Xero.',
    startSec: 12,
    endSec: 18,
    metricLabel: 'INV-0194 · IRN / UBL Ready',
    tags: ['50/30/20 Milestones', 'WHT Credit', 'Xero / QuickBooks'],
  },
  {
    id: 'staff-payroll',
    code: '04',
    label: '04 Staff & Payroll',
    title: 'Branch permissions, attendance & payroll runs',
    subline: 'Bind staff to specific branches with 4-digit PINs, shift logs, and payouts.',
    startSec: 18,
    endSec: 24,
    metricLabel: '3 Branches · 14 Staff Paid',
    tags: ['4-Digit PIN', 'Shift Logs', 'Monthly Payroll'],
  },
  {
    id: 'storefront-sync',
    code: '05',
    label: '05 Storefront Sync',
    title: '1-click Mbite Storefront & Escrow links',
    subline: 'Sync branch stock to 60s escrow checkout links protected by 4-digit delivery PINs.',
    startSec: 24,
    endSec: 30,
    metricLabel: 'Escrow Active · PIN Release',
    tags: ['60s Pay Links', '4-Digit PIN', 'Auto Stock Sync'],
  },
];

interface LandingExplainerPlayerProps {
  currency: LandingCurrency;
  formatDemoAmount: (usdAmount: number, currency: LandingCurrency) => string;
  formatZeroCurrency: (currency: LandingCurrency) => string;
  trialDays: number;
  playTrigger: number;
  onStartTrial: (source: string) => void;
  defaultVideoUrl?: string;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.min(EXPLAINER_TOTAL_SECONDS, Math.floor(sec)));
  return `0:${clamped.toString().padStart(2, '0')}`;
}

export const LandingExplainerPlayer: React.FC<LandingExplainerPlayerProps> = ({
  currency,
  formatDemoAmount,
  formatZeroCurrency,
  trialDays,
  playTrigger,
  onStartTrial,
  defaultVideoUrl,
}) => {
  const configuredVideoUrl = useMemo(() => {
    if (defaultVideoUrl && defaultVideoUrl.trim()) return defaultVideoUrl.trim();
    const envUrl =
      typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_MBITE_EXPLAINER_VIDEO_URL;
    return envUrl ? envUrl.trim() : '';
  }, [defaultVideoUrl]);

  const [videoUrl, setVideoUrl] = useState<string>(configuredVideoUrl);
  const [urlEditorOpen, setUrlEditorOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState<string>(configuredVideoUrl);
  const [videoError, setVideoError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(EXPLAINER_TOTAL_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [modalFullscreen, setModalFullscreen] = useState<boolean>(false);

  const playerShellRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isExternalVideo = Boolean(videoUrl.trim()) && !videoError;

  const activeChapter = useMemo(() => {
    const ratio = duration > 0 ? currentTime / duration : 0;
    const normalizedSec = ratio * EXPLAINER_TOTAL_SECONDS;
    return (
      EXPLAINER_CHAPTERS.find(
        (ch, idx) =>
          normalizedSec >= ch.startSec &&
          (normalizedSec < ch.endSec || idx === EXPLAINER_CHAPTERS.length - 1)
      ) || EXPLAINER_CHAPTERS[0]
    );
  }, [currentTime, duration]);

  // Respond to Hero "Watch 30s Product Tour" CTA trigger
  useEffect(() => {
    if (playTrigger === 0) return;
    setCurrentTime((prev) => (prev >= duration - 0.3 ? 0 : prev));
    setIsPlaying(true);
    if (videoRef.current && isExternalVideo) {
      videoRef.current.play().catch(() => {
        // Autoplay policy fallback — state stays ready
      });
    }
  }, [playTrigger, duration, isExternalVideo]);

  // Animated 30-second tour playback loop when using interactive tour mode
  useEffect(() => {
    if (!isPlaying || isExternalVideo) return;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - lastTick) / 1000;
      lastTick = now;
      setCurrentTime((prev) => {
        const next = prev + deltaSec;
        if (next >= EXPLAINER_TOTAL_SECONDS) {
          setIsPlaying(false);
          return EXPLAINER_TOTAL_SECONDS;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [isPlaying, isExternalVideo]);

  // Sync native HTML5 video play/pause
  useEffect(() => {
    if (!isExternalVideo || !videoRef.current) return;
    if (isPlaying) {
      videoRef.current.play().catch(() => setIsPlaying(false));
    } else {
      videoRef.current.pause();
    }
  }, [isPlaying, isExternalVideo]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (!modalFullscreen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalFullscreen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [modalFullscreen]);

  const handleTogglePlay = () => {
    if (currentTime >= duration - 0.2) {
      setCurrentTime(0);
      if (videoRef.current && isExternalVideo) {
        videoRef.current.currentTime = 0;
      }
    }
    const next = !isPlaying;
    setIsPlaying(next);
    trackEvent('explainer_play_toggle', { playing: next, chapter: activeChapter.id });
  };

  const handleSeek = (nextSec: number) => {
    const clamped = Math.max(0, Math.min(duration, nextSec));
    setCurrentTime(clamped);
    if (videoRef.current && isExternalVideo) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleChapterJump = (chapter: ExplainerChapter) => {
    const target = isExternalVideo
      ? (chapter.startSec / EXPLAINER_TOTAL_SECONDS) * duration
      : chapter.startSec;
    handleSeek(target);
    setIsPlaying(true);
    trackEvent('explainer_chapter_jump', { chapter: chapter.id });
  };

  const handleFullscreenToggle = async () => {
    if (modalFullscreen) {
      setModalFullscreen(false);
      return;
    }
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (playerShellRef.current && typeof playerShellRef.current.requestFullscreen === 'function') {
      try {
        await playerShellRef.current.requestFullscreen();
        return;
      } catch {
        // Fallback inside sandboxed iframe
      }
    }
    setModalFullscreen(true);
  };

  const handleApplyVideoUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlDraft.trim();
    setVideoError(null);
    setVideoUrl(cleaned);
    setCurrentTime(0);
    setDuration(EXPLAINER_TOTAL_SECONDS);
    setIsPlaying(Boolean(cleaned));
    setUrlEditorOpen(false);
  };

  const handleClearVideoUrl = () => {
    setVideoError(null);
    setVideoUrl('');
    setUrlDraft('');
    setCurrentTime(0);
    setDuration(EXPLAINER_TOTAL_SECONDS);
    setIsPlaying(false);
    setUrlEditorOpen(false);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const renderPlayerBody = () => (
    <div
      ref={modalFullscreen ? undefined : playerShellRef}
      data-testid="landing-explainer-player"
      className={`rounded-2xl bg-[#09090B] text-[#FAFAFA] border border-[#27272A] overflow-hidden shadow-xl ${
        isFullscreen ? 'flex flex-col justify-between h-full rounded-none border-0' : ''
      }`}
    >
      {/* Top Player Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#27272A] bg-[#111113] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-[#10B981] font-bold">
            <span
              className={`w-2 h-2 rounded-full bg-[#10B981] ${
                isPlaying ? 'animate-pulse' : ''
              }`}
            />
            <span>{isExternalVideo ? 'MP4 EMBED' : '30S PRODUCT TOUR'}</span>
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-300 font-semibold truncate">{activeChapter.label}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="explainer-mp4-toggle"
            onClick={() => setUrlEditorOpen((v) => !v)}
            className="px-2.5 py-1 rounded-lg bg-[#18181B] border border-[#27272A] text-[11px] font-mono text-zinc-300 hover:text-white hover:border-[#2563EB] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3 h-3" />
            <span>{isExternalVideo ? 'MP4 Linked' : 'Embed MP4'}</span>
          </button>

          <button
            type="button"
            data-testid="explainer-fullscreen-btn"
            onClick={handleFullscreenToggle}
            aria-label={isFullscreen || modalFullscreen ? 'Exit fullscreen' : 'Fullscreen view'}
            className="w-8 h-8 rounded-lg bg-[#18181B] border border-[#27272A] text-zinc-300 hover:text-white hover:border-[#2563EB] flex items-center justify-center cursor-pointer"
          >
            {isFullscreen || modalFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Optional Direct MP4 URL Input Bar */}
      {urlEditorOpen && (
        <form
          onSubmit={handleApplyVideoUrl}
          className="px-4 sm:px-5 py-3 bg-[#111113] border-b border-[#27272A] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
        >
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://cdn.example.com/mbiteos-explainer.mp4"
            aria-label="Direct MP4 explainer video URL"
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#09090B] border border-[#27272A] text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#2563EB]"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              Load Video
            </button>
            {videoUrl && (
              <button
                type="button"
                onClick={handleClearVideoUrl}
                className="px-3 py-1.5 rounded-lg border border-[#27272A] text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
              >
                Use Interactive Tour
              </button>
            )}
          </div>
        </form>
      )}

      {/* Video / Interactive Walkthrough Stage */}
      <div className="relative bg-[#09090B] min-h-[320px] sm:min-h-[380px] flex flex-col justify-between p-5 sm:p-8">
        {isExternalVideo ? (
          <div className="relative w-full aspect-video max-h-[420px] rounded-xl overflow-hidden bg-black border border-[#27272A]">
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              onLoadedMetadata={() => {
                if (videoRef.current?.duration && Number.isFinite(videoRef.current.duration)) {
                  setDuration(videoRef.current.duration);
                }
              }}
              onTimeUpdate={() => {
                if (videoRef.current) {
                  setCurrentTime(videoRef.current.currentTime);
                }
              }}
              onEnded={() => setIsPlaying(false)}
              onError={() => {
                setVideoError('Could not load MP4 video stream. Switched back to interactive tour.');
                setIsPlaying(false);
              }}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center my-auto">
            {/* Left Stage Narrative */}
            <div className="lg:col-span-6 space-y-4">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] font-bold text-[#2563EB]">
                <span>CHAPTER {activeChapter.code} / 05</span>
                <span className="text-zinc-600">·</span>
                <span className="text-[#10B981]">{activeChapter.metricLabel}</span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                {activeChapter.title}
              </h3>

              <p className="text-sm text-zinc-300 leading-relaxed max-w-md">
                {activeChapter.subline}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                {activeChapter.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg bg-[#111113] border border-[#27272A] font-mono text-[11px] font-semibold text-zinc-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>
                    {isPlaying
                      ? 'Pause Walkthrough'
                      : currentTime >= duration - 0.2
                      ? 'Replay Tour'
                      : 'Play 30s Tour'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartTrial('explainer_stage')}
                  className="px-4 py-2 rounded-xl bg-white text-[#09090B] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-zinc-100 cursor-pointer"
                >
                  <span>Start {trialDays}-Day Free Trial</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Right Animated Workspace Mockup Frame */}
            <div className="lg:col-span-6">
              <div className="rounded-xl bg-[#111113] border border-[#27272A] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#27272A] font-mono text-[11px]">
                  <span className="text-zinc-400">MBITEOS // {activeChapter.label.toUpperCase()}</span>
                  <span className="text-[#10B981] font-bold">LIVE SYNCED</span>
                </div>

                {activeChapter.id === 'offline-pos' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <div>
                        <div className="font-sans font-bold text-white">5kVA Hybrid Inverter Kit</div>
                        <div className="text-[11px] text-zinc-400">SN: INV-26-99410 · Split Pay</div>
                      </div>
                      <span className="font-bold text-white tabular-nums">
                        {formatDemoAmount(1450, currency)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div className="p-2.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                        <div className="text-zinc-500">CASH</div>
                        <div className="font-bold text-white mt-0.5 tabular-nums">
                          {formatDemoAmount(450, currency)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#09090B] border border-[#27272A]">
                        <div className="text-zinc-500">TRANSFER</div>
                        <div className="font-bold text-[#2563EB] mt-0.5 tabular-nums">
                          {formatDemoAmount(1000, currency)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#09090B] border border-[#10B981]/40">
                        <div className="text-zinc-500">VARIANCE</div>
                        <div className="font-bold text-[#10B981] mt-0.5 tabular-nums">
                          {formatZeroCurrency(currency)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeChapter.id === 'fifo-suppliers' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <div>
                        <div className="font-sans font-bold text-white">PO #418 · Landed Cost Lot</div>
                        <div className="text-[11px] text-zinc-400">Freight + Customs Allocated</div>
                      </div>
                      <span className="text-[#10B981] font-bold">48 → 44 (-4)</span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <span className="text-zinc-400">Blind Stocktake Shelf #B2</span>
                      <span className="text-[#10B981] font-bold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>100% Verified</span>
                      </span>
                    </div>
                  </div>
                )}

                {activeChapter.id === 'invoices-books' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] space-y-1.5">
                      <div className="flex justify-between">
                        <span className="font-sans font-bold text-white">INV-2026-0194 (3 Waybills)</span>
                        <span className="text-[#10B981] font-bold">PAID LINK</span>
                      </div>
                      <div className="flex justify-between text-zinc-400">
                        <span>50% Deposit + 5% WHT Credit</span>
                        <span className="font-bold text-white tabular-nums">
                          {formatDemoAmount(6660, currency)}
                        </span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <span className="text-zinc-400">WhatsApp Expense Inbox</span>
                      <span className="text-[#2563EB] font-bold">Xero / QuickBooks Ready</span>
                    </div>
                  </div>
                )}

                {activeChapter.id === 'staff-payroll' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <div>
                        <div className="font-sans font-bold text-white">Ikeja Main · Terminal #IKJ-01</div>
                        <div className="text-[11px] text-zinc-400">Role Permissions + 4-Digit PIN Guard</div>
                      </div>
                      <span className="text-[#2563EB] font-bold">ISOLATED</span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <span className="text-zinc-400">Monthly Staff Payroll Run</span>
                      <span className="text-[#10B981] font-bold">14 / 14 Cleared</span>
                    </div>
                  </div>
                )}

                {activeChapter.id === 'storefront-sync' && (
                  <div className="space-y-3 font-mono text-xs">
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <div>
                        <div className="font-sans font-bold text-white">Mbite Storefront Escrow Link</div>
                        <div className="text-[11px] text-zinc-400">4-Digit Buyer Delivery PIN Active</div>
                      </div>
                      <span className="text-[#10B981] font-bold">
                        {formatDemoAmount(890, currency)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-[#09090B] border border-[#27272A] flex items-center justify-between">
                      <span className="text-zinc-400">Branch Stock &amp; Ledger Sync</span>
                      <span className="text-[#2563EB] font-bold">1-Click Instant</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {videoError && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#E11D48]/15 border border-[#E11D48]/40 text-xs text-white flex items-center justify-between gap-2">
            <span>{videoError}</span>
            <button
              type="button"
              onClick={handleClearVideoUrl}
              className="font-mono text-[11px] underline shrink-0 cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Bottom Controls: Play/Pause, Timeline Scrubber & 5 Chapter Pills */}
      <div className="px-4 sm:px-5 py-4 border-t border-[#27272A] bg-[#111113] space-y-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="explainer-play-toggle"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause tour' : 'Play tour'}
            className="w-9 h-9 rounded-lg bg-white text-[#09090B] flex items-center justify-center shrink-0 hover:bg-zinc-200 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              handleSeek(0);
              setIsPlaying(true);
            }}
            aria-label="Restart tour"
            className="w-8 h-8 rounded-lg bg-[#18181B] border border-[#27272A] text-zinc-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Scrub Bar */}
          <div className="flex-1 flex items-center gap-3 min-w-0">
            <div className="relative flex-1 flex items-center">
              <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                data-testid="explainer-scrubber"
                aria-label="Explainer timeline"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">
              {formatClock(currentTime)} / {formatClock(duration)}
            </span>
          </div>
        </div>

        {/* 5 Chapter Jump Pills */}
        <div
          role="tablist"
          aria-label="Explainer video chapters"
          className="flex flex-wrap items-center gap-2"
        >
          {EXPLAINER_CHAPTERS.map((chapter) => {
            const active = activeChapter.id === chapter.id;
            return (
              <button
                key={chapter.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`explainer-chapter-${chapter.id}`}
                onClick={() => handleChapterJump(chapter)}
                className={`px-3 py-1.5 rounded-lg font-mono text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#09090B] border-[#27272A] text-zinc-400 hover:text-white hover:border-zinc-500'
                }`}
              >
                {chapter.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <section
      id="product-walkthrough"
      aria-labelledby="walkthrough-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 sm:pb-24"
    >
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5" />
              <span>//product_walkthrough</span>
            </div>
            <h2
              id="walkthrough-heading"
              className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#09090B] dark:text-[#FAFAFA]"
            >
              See MbiteOS in 30 Seconds
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md">
            Jump across POS checkout, FIFO stock, B2B invoicing, payroll, and Storefront sync.
          </p>
        </div>

        {renderPlayerBody()}
      </div>

      {/* Iframe-Safe Fullscreen Modal Fallback */}
      {modalFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="MbiteOS 30-Second Product Tour Fullscreen"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalFullscreen(false);
          }}
        >
          <div className="w-full max-w-6xl space-y-3">
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Close fullscreen view"
                onClick={() => setModalFullscreen(false)}
                className="px-3 py-1.5 rounded-lg bg-[#111113] border border-[#27272A] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
            {renderPlayerBody()}
          </div>
        </div>
      )}
    </section>
  );
};
