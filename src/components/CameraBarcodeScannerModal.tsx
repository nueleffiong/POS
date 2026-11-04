import React, { useEffect, useRef, useState } from 'react';
import { Camera, X, Zap, RefreshCw, CheckCircle, Barcode, AlertCircle } from 'lucide-react';
import { playScannerBeep } from '../utils/barcodeLogic';
import { Product } from '../types/paysync';

interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  continuousMode?: boolean;
  onToggleContinuous?: (enabled: boolean) => void;
  sampleProducts?: Product[];
  title?: string;
}

export const CameraBarcodeScannerModal: React.FC<CameraBarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onScan,
  continuousMode = false,
  onToggleContinuous,
  sampleProducts = [],
  title = 'Mobile / Tablet Camera Barcode Scanner',
}) => {
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Start real camera stream if available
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
      } else {
        setCameraError('Camera access not supported by browser.');
      }
    } catch (err: any) {
      // Common in headless/preview iframe environments
      setCameraError(err.message || 'Camera permission denied or camera unavailable in this browser session.');
      setCameraActive(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleSimulatedScan = (barcode: string, productName?: string) => {
    playScannerBeep('success');
    setLastScanned(`${productName ? `${productName}: ` : ''}${barcode}`);
    setScanCount((prev) => prev + 1);
    onScan(barcode);

    if (!continuousMode) {
      setTimeout(() => {
        onClose();
      }, 500);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-600 text-white">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">{title}</h3>
              <p className="text-[11px] text-slate-400">Scan physical product barcode via device camera</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewfinder Area */}
        <div className="p-4 space-y-4 overflow-y-auto">
          {/* Camera Viewfinder Screen */}
          <div className="relative aspect-video bg-black rounded-xl overflow-hidden border-2 border-slate-800 shadow-inner flex items-center justify-center">
            {cameraActive ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center p-4 space-y-2">
                <Barcode className="w-12 h-12 text-slate-600 mx-auto animate-pulse" />
                <p className="text-xs text-slate-400">
                  {cameraError || 'Initializing camera viewfinder...'}
                </p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera Stream</span>
                </button>
              </div>
            )}

            {/* Red Laser Alignment Line with Animated Sweep */}
            <div className="absolute inset-x-8 top-1/2 -translate-y-1/2 border-t-2 border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.9)] pointer-events-none z-10">
              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-rose-600 text-white font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-full font-bold shadow-md">
                Align Barcode Here
              </span>
            </div>

            {/* Corner Targeting Brackets */}
            <div className="absolute inset-6 border border-white/30 rounded-lg pointer-events-none z-10 flex flex-col justify-between p-2">
              <div className="flex justify-between">
                <div className="w-5 h-5 border-t-2 border-l-2 border-white rounded-tl" />
                <div className="w-5 h-5 border-t-2 border-r-2 border-white rounded-tr" />
              </div>
              <div className="flex justify-between">
                <div className="w-5 h-5 border-b-2 border-l-2 border-white rounded-bl" />
                <div className="w-5 h-5 border-b-2 border-r-2 border-white rounded-br" />
              </div>
            </div>

            {/* Continuous Mode Live Overlay Badge */}
            {continuousMode && (
              <div className="absolute top-3 left-3 bg-emerald-600/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md z-20">
                <Zap className="w-3 h-3 text-amber-300 fill-amber-300 animate-pulse" />
                <span>Continuous Scan Active ({scanCount} items)</span>
              </div>
            )}
          </div>

          {/* Feedback Banner */}
          {lastScanned && (
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs flex items-center justify-between text-emerald-800 animate-fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold">Detected Barcode: <code>{lastScanned}</code></span>
              </div>
              <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">
                Item Added
              </span>
            </div>
          )}

          {/* Continuous Scan Toggle */}
          {onToggleContinuous && (
            <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div>
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  Continuous Fast-Scan Mode ⚡
                </span>
                <p className="text-[11px] text-slate-500">
                  Keep camera open in loop to rapid-fire scan multiple items without closing
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={continuousMode}
                  onChange={(e) => onToggleContinuous(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          )}

          {/* Rapid Test Barcodes (Built-in Simulator for Desktop/Iframe) */}
          <div className="space-y-2 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Barcode className="w-3.5 h-3.5 text-blue-600" />
                Quick-Pick Store Barcodes (Click to Scan):
              </span>
              <span className="text-[10px] text-slate-400">Zero-latency simulator</span>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              {(sampleProducts.length > 0
                ? sampleProducts.slice(0, 8)
                : [
                    { id: '1', name: 'Indomie Super Pack 40s', barcode: '8901234567890', sku: 'IND-SP-40' },
                    { id: '2', name: 'Peak Milk Refill 400g', barcode: '8901234567891', sku: 'PEAK-RF-400' },
                    { id: '3', name: 'Power Oil 3L Veg Oil', barcode: '8901234567892', sku: 'POW-OIL-3L' },
                    { id: '4', name: 'Golden Penny Semo 5kg', barcode: '8901234567893', sku: 'GP-SEMO-5KG' },
                    { id: '5', name: 'Maltina Can 33cl x24', barcode: '8901234567894', sku: 'MALT-CAN-24' },
                    { id: '6', name: 'Coca-Cola 50cl x12', barcode: '8901234567895', sku: 'COKE-50CL-12' },
                  ]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSimulatedScan(item.barcode || item.sku, item.name)}
                  className="p-2 text-left bg-slate-50 hover:bg-blue-50 hover:border-blue-300 border border-slate-200 rounded-lg transition cursor-pointer flex flex-col justify-between group"
                >
                  <span className="font-semibold text-xs text-slate-800 group-hover:text-blue-900 truncate">
                    {item.name}
                  </span>
                  <div className="flex items-center justify-between mt-1 text-[10px] font-mono text-slate-500">
                    <span>{item.barcode || item.sku}</span>
                    <span className="text-blue-600 font-sans font-bold group-hover:translate-x-0.5 transition-transform">
                      Scan →
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
          <div className="text-slate-500 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-slate-400" />
            <span>Hardware USB/Bluetooth laser scanners work anytime in background</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold transition cursor-pointer"
          >
            Done Scanning
          </button>
        </div>
      </div>
    </div>
  );
};
