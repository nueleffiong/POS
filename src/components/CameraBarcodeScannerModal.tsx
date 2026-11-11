import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, Zap, RefreshCw, CheckCircle, Barcode, AlertCircle, QrCode } from 'lucide-react';
import { Product } from '../types/paysync';
import {
  ALL_SUPPORTED_SYMBOLOGIES,
  detectBarcodeSymbology,
  playHardwareScannerBeep,
  universalScannerStore,
} from '../services/barcodeScannerEngine';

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
  title = 'Universal Camera Barcode & 2D Matrix Scanner',
  mode = 'product',
}) => {
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [lastSymbology, setLastSymbology] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);

        // If browser supports native BarcodeDetector API, poll video frames for 1D/2D barcodes
        if ('BarcodeDetector' in window) {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const BarcodeDetectorClass = (window as any).BarcodeDetector;
            const detector = new BarcodeDetectorClass({
              formats: [
                'ean_13',
                'ean_8',
                'upc_a',
                'upc_e',
                'code_128',
                'code_39',
                'itf',
                'qr_code',
                'data_matrix',
              ],
            });
            detectorIntervalRef.current = window.setInterval(async () => {
              if (!videoRef.current || videoRef.current.readyState < 2) return;
              try {
                const barcodes = await detector.detect(videoRef.current);
                if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                  handleDetectedCode(barcodes[0].rawValue);
                }
              } catch {
                // Ignore frame detection error
              }
            }, 350);
          } catch {
            // Native detector format unsupported, fallback to interactive controls
          }
        }
      } else {
        setCameraError('Camera access not supported by browser.');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Camera permission denied or camera unavailable in this browser session.';
      setCameraError(message);
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (detectorIntervalRef.current) {
      window.clearInterval(detectorIntervalRef.current);
      detectorIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleDetectedCode = (barcode: string, label?: string) => {
    const clean = barcode.trim();
    if (!clean) return;
    const sym = detectBarcodeSymbology(clean);
    playHardwareScannerBeep('confirm', true);
    universalScannerStore.triggerSimulatedHardwareScan(clean, 'camera');
    setLastScanned(`${label ? `${label}: ` : ''}${clean}`);
    setLastSymbology(sym);
    setScanCount((prev) => prev + 1);
    onScan(clean);

    if (!continuousMode) {
      setTimeout(() => {
        onClose();
      }, 320);
    }
  };

  if (!isOpen) return null;

  const sampleImeiPresets = [
    { id: 'imei-1', name: 'Samsung Galaxy A55 5G IMEI', code: '358920104829104', sym: 'IMEI-15 / Code 128' },
    { id: 'imei-2', name: 'iPhone 15 Pro Max IMEI', code: '354910293847561', sym: 'IMEI-15 / Code 128' },
    { id: 'imei-3', name: 'Oraimo PowerJet Serial', code: 'SN-ORA-2026-88412', sym: 'Code 39' },
    { id: 'imei-4', name: 'Omron M3 Medical Serial', code: 'SN-OMR-9920184', sym: 'DataMatrix' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#E2E8F0] flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#0A0F1D] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-600 text-white">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">{title}</h3>
              <p className="text-[11px] text-slate-400 font-mono">
                1D/2D Symbologies: {ALL_SUPPORTED_SYMBOLOGIES.join(' • ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Camera Scanner"
            className="text-slate-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder Area */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Supported Symbology Pills */}
          <div className="flex flex-wrap items-center gap-1">
            {ALL_SUPPORTED_SYMBOLOGIES.map((sym) => (
              <span
                key={sym}
                className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-[#E2E8F0]"
              >
                {sym}
              </span>
            ))}
          </div>

          {/* Camera Viewfinder Screen */}
          <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
            {cameraActive ? (
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
            ) : (
              <div className="text-center p-4 space-y-2">
                <Barcode className="w-10 h-10 text-slate-500 mx-auto animate-pulse" />
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  {cameraError || 'Initializing multi-symbology optical viewfinder...'}
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Optical Stream</span>
                </button>
              </div>
            )}

            {/* Laser Alignment Guide */}
            <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 border-t-2 border-rose-500 pointer-events-none z-10">
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-rose-600 text-white font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 rounded font-bold">
                1D / 2D Optical Target
              </span>
            </div>

            {/* Corner Targeting Brackets */}
            <div className="absolute inset-5 border border-white/25 rounded-lg pointer-events-none z-10 flex flex-col justify-between p-2">
              <div className="flex justify-between">
                <div className="w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
                <div className="w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
              </div>
              <div className="flex justify-between">
                <div className="w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
                <div className="w-4 h-4 border-b-2 border-r-2 border-emerald-400" />
              </div>
            </div>

            {continuousMode && (
              <div className="absolute top-3 left-3 bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1 z-20 font-mono">
                <Zap className="w-3 h-3 text-amber-300" />
                <span>CONTINUOUS LOOP ({scanCount})</span>
              </div>
            )}
          </div>

          {/* Feedback Banner */}
          {lastScanned && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs flex items-center justify-between text-emerald-900">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-mono font-bold truncate">{lastScanned}</span>
              </div>
              <span className="text-[10px] bg-emerald-700 text-white px-2 py-0.5 rounded font-mono font-bold shrink-0">
                {lastSymbology || 'EAN-13'} • 1800Hz Beep
              </span>
            </div>
          )}

          {/* Continuous Scan Toggle */}
          {onToggleContinuous && mode === 'product' && (
            <div className="flex items-center justify-between p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl">
              <div>
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Continuous Fast-Scan Mode
                </span>
                <p className="text-[11px] text-slate-500">
                  Keep camera open to scan multiple items back-to-back
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={continuousMode}
                  onChange={(e) => onToggleContinuous(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600" />
              </label>
            </div>
          )}

          {/* Quick-Pick Camera Test Targets */}
          <div className="space-y-2 pt-1 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                {mode === 'imei' ? (
                  <>
                    <QrCode className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Quick-Capture 15-Digit IMEI / Serial Barcodes:</span>
                  </>
                ) : (
                  <>
                    <Barcode className="w-3.5 h-3.5 text-blue-600" />
                    <span>Quick-Capture 1D/2D Store Barcodes (Instant Optical Decode):</span>
                  </>
                )}
              </span>
              <span className="text-[10px] font-mono text-slate-400">1800Hz Audio Beep</span>
            </div>

            {mode === 'imei' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sampleImeiPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleDetectedCode(preset.code, preset.name)}
                    className="p-2.5 text-left bg-[#F8FAFC] hover:bg-indigo-50 hover:border-indigo-300 border border-[#E2E8F0] rounded-lg transition cursor-pointer flex flex-col justify-between"
                  >
                    <span className="font-bold text-xs text-slate-900 truncate">{preset.name}</span>
                    <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-indigo-700">
                      <span>{preset.code}</span>
                      <span className="font-bold">{preset.sym} →</span>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                {(sampleProducts.length > 0
                  ? sampleProducts.filter((p) => p.expiryDate > '2026-11-12').slice(0, 8)
                  : [
                      { id: '1', name: 'Indomie Super Pack 40s', barcode: '6151234567890', sku: 'IND-SP-40' },
                      { id: '2', name: 'Peak Milk Refill 400g', barcode: '6152345678901', sku: 'PEAK-RF-400' },
                    ]
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleDetectedCode(item.barcode || item.sku, item.name)}
                    className="p-2 text-left bg-[#F8FAFC] hover:bg-blue-50 hover:border-blue-300 border border-[#E2E8F0] rounded-lg transition cursor-pointer flex flex-col justify-between group"
                  >
                    <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-900 truncate">
                      {item.name}
                    </span>
                    <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-500">
                      <span>{item.barcode || item.sku}</span>
                      <span className="text-blue-600 font-bold">
                        {detectBarcodeSymbology(item.barcode || item.sku)} →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between text-xs">
          <div className="text-slate-500 flex items-center gap-1.5 font-mono text-[11px]">
            <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>USB/HID &amp; Serial scanners stay active in background</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-[#0F172A] hover:bg-slate-800 text-white rounded-lg font-bold transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
