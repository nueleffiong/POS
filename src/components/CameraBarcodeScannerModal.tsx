import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  CheckCircle,
  Barcode,
  AlertCircle,
  Search,
  Upload,
  Volume2,
  VolumeX,
  Usb,
  Clock,
  Flashlight,
} from 'lucide-react';
import { Product } from '../types/paysync';
import {
  detectBarcodeSymbology,
  playHardwareScannerBeep,
  SCAN_DEDUPE_WINDOW_MS,
  shouldDedupeScan,
  universalScannerStore,
} from '../services/barcodeScannerEngine';
import {
  decodeBarcodeFromImageFile,
  LiveDecoderSession,
  startLiveBarcodeDecoding,
} from '../utils/cameraBarcodeDecoder';
import { useIsMobilePhone } from '../utils/deviceScannerLogic';

interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  continuousMode?: boolean;
  onToggleContinuous?: (enabled: boolean) => void;
  sampleProducts?: Product[];
  title?: string;
  mode?: 'product' | 'imei';
}

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScan,
  continuousMode = false,
  onToggleContinuous,
  sampleProducts = [],
  title = 'Scan Barcode or QR Code',
  mode = 'product',
}) => {
  const isMobilePhone = useIsMobilePhone();
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraStarting, setCameraStarting] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState<string>('');
  const [imageDecodeError, setImageDecodeError] = useState<string | null>(null);
  const [decodingImage, setDecodingImage] = useState<boolean>(false);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [lastSymbology, setLastSymbology] = useState<string | null>(null);
  const [scanPulse, setScanPulse] = useState<boolean>(false);
  const [scanCount, setScanCount] = useState<number>(0);
  const [recentCodes, setRecentCodes] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    universalScannerStore.getConfig().soundEnabled
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const decoderSessionRef = useRef<LiveDecoderSession | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const isOpenRef = useRef<boolean>(isOpen);
  const lastDecodedRef = useRef<{ code: string | null; at: number | null }>({
    code: null,
    at: null,
  });
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const continuousModeRef = useRef(continuousMode);
  continuousModeRef.current = continuousMode;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const stopCamera = useCallback(() => {
    if (decoderSessionRef.current) {
      decoderSessionRef.current.stop();
      decoderSessionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore pause error
      }
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const commitDecodedValue = useCallback(
    (rawBarcode: string, options?: { label?: string; skipDedupe?: boolean }) => {
      const clean = rawBarcode.trim();
      if (!clean) return;

      const now = Date.now();
      if (
        !options?.skipDedupe &&
        shouldDedupeScan(
          lastDecodedRef.current.code,
          lastDecodedRef.current.at,
          clean,
          now,
          SCAN_DEDUPE_WINDOW_MS
        )
      ) {
        return;
      }

      lastDecodedRef.current = { code: clean, at: now };

      const sym = detectBarcodeSymbology(clean);
      if (soundEnabledRef.current) {
        playHardwareScannerBeep('confirm', true);
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(60);
        } catch {
          // Ignore vibration errors
        }
      }
      universalScannerStore.recordExternalScan(clean, 'camera', false);

      setImageDecodeError(null);
      setLastScanned(`${options?.label ? `${options.label}: ` : ''}${clean}`);
      setLastSymbology(sym);
      setScanCount((prev) => prev + 1);
      setRecentCodes((prev) => [clean, ...prev.filter((c) => c !== clean)].slice(0, 6));
      setScanPulse(true);
      window.setTimeout(() => {
        if (isMountedRef.current) setScanPulse(false);
      }, 450);

      onScanRef.current(clean);

      if (!continuousModeRef.current) {
        stopCamera();
        window.setTimeout(() => {
          if (isMountedRef.current) {
            onCloseRef.current();
          }
        }, 220);
      }
    },
    [stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    setCameraStarting(true);

    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera access is not supported in this browser. Use manual entry, upload an image, or scan with a USB/Bluetooth scanner.'
        );
        setCameraStarting(false);
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      }

      // Immediately release hardware tracks if the modal closed while waiting for permission
      if (!isMountedRef.current || !isOpenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      try {
        const videoTrack = stream.getVideoTracks()[0];
        const caps =
          videoTrack && typeof videoTrack.getCapabilities === 'function'
            ? (videoTrack.getCapabilities() as { torch?: boolean })
            : null;
        setTorchSupported(Boolean(caps && 'torch' in caps && caps.torch));
      } catch {
        setTorchSupported(false);
      }
      setCameraActive(true);
      setCameraStarting(false);

      // Wait a micro-tick if video element is mounting
      await new Promise((resolve) => window.setTimeout(resolve, 30));

      const videoEl = videoRef.current;
      if (!videoEl || !isOpenRef.current) {
        stopCamera();
        return;
      }

      videoEl.srcObject = stream;
      await videoEl.play().catch(() => {});

      const session = await startLiveBarcodeDecoding({
        videoElement: videoEl,
        stream,
        onDecoded: (decoded) => {
          commitDecodedValue(decoded.code);
        },
      });

      if (!isMountedRef.current || !isOpenRef.current) {
        session.stop();
        stopCamera();
        return;
      }

      decoderSessionRef.current = session;
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      const errName = err instanceof DOMException ? err.name : '';
      const friendlyMessage =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Camera permission was denied. Allow camera access in your browser site settings and click Retry Camera, or use one of the alternatives below.'
          : errName === 'NotFoundError' || errName === 'DevicesNotFoundError'
          ? 'No camera device was detected on this terminal. Enter the barcode manually, upload an image, or connect a USB/Bluetooth scanner.'
          : 'Unable to start the camera right now. Check browser camera permissions or use manual entry, image upload, or a handheld scanner.';

      setCameraError(friendlyMessage);
      setCameraActive(false);
      setCameraStarting(false);
    }
  }, [commitDecodedValue, stopCamera]);

  useEffect(() => {
    if (!isOpen || !isMobilePhone) {
      stopCamera();
      setManualCode('');
      setImageDecodeError(null);
      lastDecodedRef.current = { code: null, at: null };
      return;
    }

    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen, isMobilePhone, startCamera, stopCamera]);

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    commitDecodedValue(clean, { skipDedupe: true });
    setManualCode('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingImage(true);
    setImageDecodeError(null);
    try {
      const result = await decodeBarcodeFromImageFile(file);
      if (result?.code) {
        commitDecodedValue(result.code, { skipDedupe: true });
      } else {
        setImageDecodeError(
          'No readable barcode or QR code was found in that image. Try a clearer, well-lit photo or enter the code manually.'
        );
      }
    } catch {
      setImageDecodeError('Could not read the selected image. Please try another file or enter the code manually.');
    } finally {
      if (isMountedRef.current) {
        setDecodingImage(false);
      }
    }
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    universalScannerStore.updateConfig({ soundEnabled: next });
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const matchingCatalogItems = useMemo(() => {
    const inventory = sampleProducts || [];
    if (inventory.length === 0) return [];

    const query = manualCode.trim().toLowerCase();
    if (query) {
      return inventory
        .filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            (p.barcode || '').toLowerCase().includes(query) ||
            (p.sku || '').toLowerCase().includes(query)
        )
        .slice(0, 8);
    }

    if (recentCodes.length > 0) {
      const matchedRecent = recentCodes
        .map((code) =>
          inventory.find(
            (p) =>
              (p.barcode || '').toLowerCase() === code.toLowerCase() ||
              (p.sku || '').toLowerCase() === code.toLowerCase()
          )
        )
        .filter((item): item is Product => Boolean(item));
      if (matchedRecent.length > 0) {
        return matchedRecent.slice(0, 6);
      }
    }

    return inventory.slice(0, 6);
  }, [sampleProducts, manualCode, recentCodes]);

  if (!isOpen || !isMobilePhone) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-xs"
    >
      <div className="bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#E4E4E7] dark:border-[#27272A] flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#09090B] text-white flex items-center justify-between border-b border-[#27272A] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-[#2563EB] text-white shrink-0">
              <Camera className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm tracking-tight truncate">{title}</h3>
              <p className="text-[11px] text-zinc-400 truncate">
                Point rear camera at a product barcode or gift card QR code.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-2">
            {torchSupported && cameraActive && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
                title={torchOn ? 'Flashlight on' : 'Toggle flashlight'}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  torchOn ? 'bg-[#10B981] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute confirmation tone' : 'Enable confirmation tone'}
              title={soundEnabled ? 'Confirmation tone on' : 'Confirmation tone muted'}
              className="text-zinc-400 hover:text-white p-1.5 rounded-lg transition cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close scanner"
              className="text-zinc-400 hover:text-white p-1.5 rounded-lg transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4 overflow-y-auto bg-[#F7F7F5] dark:bg-[#09090B]">
          {/* Clean, Calm Camera Viewport */}
          <div className="relative aspect-video bg-[#09090B] rounded-xl overflow-hidden border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />

            {cameraActive ? (
              <>
                {/* Subtle calm alignment corners */}
                <div className="absolute inset-6 pointer-events-none z-10 flex flex-col justify-between">
                  <div className="flex justify-between">
                    <div
                      className={`w-5 h-5 border-t-2 border-l-2 rounded-tl-sm transition-colors ${
                        scanPulse ? 'border-[#10B981]' : 'border-white/70'
                      }`}
                    />
                    <div
                      className={`w-5 h-5 border-t-2 border-r-2 rounded-tr-sm transition-colors ${
                        scanPulse ? 'border-[#10B981]' : 'border-white/70'
                      }`}
                    />
                  </div>
                  <div className="flex justify-between">
                    <div
                      className={`w-5 h-5 border-b-2 border-l-2 rounded-bl-sm transition-colors ${
                        scanPulse ? 'border-[#10B981]' : 'border-white/70'
                      }`}
                    />
                    <div
                      className={`w-5 h-5 border-b-2 border-r-2 rounded-br-sm transition-colors ${
                        scanPulse ? 'border-[#10B981]' : 'border-white/70'
                      }`}
                    />
                  </div>
                </div>

                {continuousMode && (
                  <div className="absolute top-3 left-3 bg-[#10B981] text-white text-[10px] font-bold px-2.5 py-1 rounded-md flex items-center gap-1.5 z-20 font-mono shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>MULTI-SCAN ({scanCount})</span>
                  </div>
                )}
              </>
            ) : (
              <div className="p-5 w-full h-full flex flex-col items-center justify-center text-center bg-white dark:bg-[#111113]">
                {cameraStarting ? (
                  <div className="space-y-2">
                    <Camera className="w-8 h-8 text-[#2563EB] mx-auto animate-pulse" />
                    <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                      Starting camera...
                    </p>
                  </div>
                ) : (
                  <div className="max-w-sm space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-center mx-auto">
                      <Camera className="w-5 h-5 text-zinc-600 dark:text-zinc-300" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                        Camera unavailable or permission needed
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {cameraError ||
                          'Allow camera access in your browser settings, or use Enter Barcode Manually, Upload Barcode Image, or a USB/Bluetooth Scanner below.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={startCamera}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] rounded-lg text-xs font-bold hover:opacity-90 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[#18181B] text-[#09090B] dark:text-[#FAFAFA] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Upload Barcode Image</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Decoded Feedback Banner */}
          {lastScanned && (
            <div className="p-2.5 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl text-xs flex items-center justify-between gap-2 text-[#09090B] dark:text-[#FAFAFA]">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="font-mono font-bold truncate">{lastScanned}</span>
              </div>
              <span className="text-[10px] bg-[#10B981] text-white px-2 py-0.5 rounded font-mono font-bold shrink-0">
                {lastSymbology || 'Detected'}
              </span>
            </div>
          )}

          {/* Image Upload Decode Error */}
          {imageDecodeError && (
            <div className="p-2.5 bg-[#E11D48]/10 border border-[#E11D48]/30 rounded-xl text-xs flex items-start gap-2 text-[#E11D48]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{imageDecodeError}</span>
            </div>
          )}

          {/* Manual Barcode / SKU Input + Upload Barcode Image */}
          <div className="bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="manual-barcode-lookup-input"
                className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]"
              >
                {mode === 'imei' ? 'Enter IMEI / Serial Manually' : 'Enter Barcode Manually'}
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={decodingImage}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2563EB] hover:underline disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{decodingImage ? 'Reading image...' : 'Upload Barcode Image'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                aria-label="Upload barcode or QR code image"
              />
            </div>

            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="manual-barcode-lookup-input"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder={
                    mode === 'imei'
                      ? 'Type or paste 15-digit IMEI / serial number...'
                      : 'Type barcode, SKU, gift card code, or search product...'
                  }
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] text-xs font-mono text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="px-3.5 py-2 rounded-lg bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] disabled:opacity-40 text-xs font-bold hover:opacity-90 transition cursor-pointer shrink-0"
              >
                Lookup
              </button>
            </form>
          </div>

          {/* Continuous Scan Toggle */}
          {onToggleContinuous && mode === 'product' && (
            <div className="flex items-center justify-between p-3 bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl">
              <div>
                <span className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  Keep camera open for multiple items
                </span>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Scan items back-to-back without closing this window
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={continuousMode}
                  onChange={(e) => onToggleContinuous(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-zinc-300 dark:bg-zinc-700 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#2563EB]" />
              </label>
            </div>
          )}

          {/* Recently Scanned / Matching Catalog Items (Real Inventory Only) */}
          <div className="bg-white dark:bg-[#111113] border border-[#E4E4E7] dark:border-[#27272A] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                {recentCodes.length > 0 && !manualCode.trim() ? (
                  <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                ) : (
                  <Barcode className="w-3.5 h-3.5 text-[#2563EB]" />
                )}
                <span>
                  {manualCode.trim()
                    ? 'Matching Catalog Items'
                    : recentCodes.length > 0
                    ? 'Recently Scanned & Matching Catalog Items'
                    : 'Catalog Items'}
                </span>
              </span>
              {matchingCatalogItems.length > 0 && (
                <span className="text-[10px] font-mono text-zinc-500">
                  {matchingCatalogItems.length} shown
                </span>
              )}
            </div>

            {matchingCatalogItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                {matchingCatalogItems.map((item) => {
                  const itemCode = item.barcode || item.sku;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        commitDecodedValue(itemCode, { label: item.name, skipDedupe: true })
                      }
                      className="p-2 text-left bg-[#F7F7F5] dark:bg-[#09090B] hover:border-[#2563EB] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg transition cursor-pointer flex flex-col justify-between"
                    >
                      <span className="font-semibold text-xs text-[#09090B] dark:text-[#FAFAFA] truncate">
                        {item.name}
                      </span>
                      <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                        <span className="truncate">{itemCode}</span>
                        <span className="text-[#2563EB] font-bold shrink-0 ml-1">Select →</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 py-1">
                {manualCode.trim()
                  ? `No catalog items match "${manualCode.trim()}". Click Lookup to apply this code directly.`
                  : 'Enter a barcode above, upload an image, or scan with your camera or handheld scanner.'}
              </p>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-white dark:bg-[#111113] border-t border-[#E4E4E7] dark:border-[#27272A] flex items-center justify-between gap-2 text-xs shrink-0">
          <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 text-[11px]">
            <Usb className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            <span>USB / Bluetooth handheld scanner ready</span>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-1.5 bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] hover:opacity-90 rounded-lg font-bold transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
