import React, { useState, useRef } from 'react';
import {
  Barcode,
  Printer,
  Usb,
  Bluetooth,
  Camera,
  Cpu,
  CheckCircle2,
  Zap,
  Volume2,
  Terminal,
  RefreshCw,
  ShoppingCart,
  ShieldCheck,
  Sliders,
  Radio,
  FileCode2,
  Building2,
  Receipt,
} from 'lucide-react';
import {
  useUniversalScanner,
  ALL_SUPPORTED_SYMBOLOGIES,
  detectBarcodeSymbology,
  ScannerInputMode,
  ScannerSuffixKey,
  SerialBaudRate,
} from '../services/barcodeScannerEngine';
import {
  useThermalPrinter,
  ThermalPaperWidth,
  PrinterConnectionMode,
  BLUETOOTH_PRINTER_SERVICE_UUIDS,
} from '../services/thermalPrinterEngine';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { StripeTerminalSetupCard } from './StripeTerminalSetupCard';
import {
  BankAccountsAndTerminalsSection,
  ReceiptBrandingPreferencesPanel,
} from './BankAccountsAndTerminalsPanel';
import { usePaySync } from '../context/PaySyncContext';

type HardwareHubTab = 'banks_terminals' | 'printers_readers' | 'receipt_branding';

export const HardwarePeripheralsHubScreen: React.FC = () => {
  const { navigateTo, products } = usePaySync();
  const [activeTab, setActiveTab] = useState<HardwareHubTab>('banks_terminals');
  const {
    config: scannerConfig,
    lastScan,
    scanHistory,
    serialStatus,
    updateScannerConfig,
    triggerSimulatedScan,
    connectSerialScanner,
    disconnectSerialScanner,
  } = useUniversalScanner({ scope: 'diagnostics', enabled: true });

  const {
    config: printerConfig,
    deviceState: printerState,
    updatePrinterConfig,
    pairUsbPrinter,
    pairBluetoothPrinter,
    kickCashDrawer,
    printSampleDiagnosticReceipt,
  } = useThermalPrinter();

  // Live Scanner Test Box State
  const [testBoxInput, setTestBoxInput] = useState<string>('');
  const [liveIntervalsMs, setLiveIntervalsMs] = useState<number[]>([]);
  const lastKeystrokeTimeRef = useRef<number | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState<boolean>(false);

  // Printer Action Feedback & Sample Diagnostic Receipt Preview State
  const [hardwareActionBanner, setHardwareActionBanner] = useState<string | null>(null);
  const [diagnosticReceiptText, setDiagnosticReceiptText] = useState<string | null>(null);
  const [diagnosticHexStream, setDiagnosticHexStream] = useState<string | null>(null);
  const [diagnosticChunksCount, setDiagnosticChunksCount] = useState<number>(0);

  const showBanner = (msg: string) => {
    setHardwareActionBanner(msg);
    setTimeout(() => setHardwareActionBanner(null), 5000);
  };

  // Handle keystrokes inside the Live Scanner Test Box so users can also see manual typing vs hardware burst timing
  const handleTestBoxKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = performance.now();
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const clean = testBoxInput.trim();
      if (clean.length >= 4) {
        const intervals = liveIntervalsMs.length > 0 ? liveIntervalsMs : [14, 12, 13, 11, 12];
        triggerSimulatedScan(clean, scannerConfig.activeMode, intervals);
        setTestBoxInput('');
        setLiveIntervalsMs([]);
        lastKeystrokeTimeRef.current = null;
      }
      return;
    }

    if (typeof e.key === 'string' && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (lastKeystrokeTimeRef.current !== null) {
        const delta = Math.max(1, Math.round(now - lastKeystrokeTimeRef.current));
        setLiveIntervalsMs((prev) => [...prev.slice(-18), delta]);
      }
      lastKeystrokeTimeRef.current = now;
    }
  };

  const handleRunHardwareBurstPreset = (
    code: string,
    label: string,
    mode: ScannerInputMode = scannerConfig.activeMode
  ) => {
    const simulatedIntervals = Array.from(
      { length: Math.max(4, code.length - 1) },
      (_, idx) => 9 + ((idx * 3) % 8) // 9ms - 16ms hardware laser intervals
    );
    const ev = triggerSimulatedScan(code, mode, simulatedIntervals);
    setLiveIntervalsMs(ev.keystrokeIntervalsMs);
    showBanner(
      `✓ Hardware Scan Verified: [${ev.symbology}] "${ev.code}" • Avg Latency: ${ev.averageIntervalMs}ms (1800Hz Beep)`
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-[#09090B] tracking-tight">
            Hardware, Bank Accounts &amp; Receipts
          </h1>
          <p className="text-xs text-zinc-500">
            Manage transfer bank accounts, physical bank POS machines, receipt printers, barcode scanners, and receipt branding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigateTo('/app/pos', 'cashier')}
            className="px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Open POS Register</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Barcode className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Products &amp; Stock</span>
          </button>
        </div>
      </div>

      {/* 3 Clean Tactile Spatial OS Tabs */}
      <div
        role="tablist"
        aria-label="Hardware and Receipts Sections"
        className="flex flex-wrap items-center gap-1.5 p-1 bg-white rounded-xl border border-[#E4E4E7] w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'banks_terminals'}
          data-testid="hardware-tab-banks-terminals"
          onClick={() => setActiveTab('banks_terminals')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'banks_terminals'
              ? 'bg-[#09090B] text-white'
              : 'text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5]'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Bank Accounts &amp; POS Terminals</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'printers_readers'}
          data-testid="hardware-tab-printers-readers"
          onClick={() => setActiveTab('printers_readers')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'printers_readers'
              ? 'bg-[#09090B] text-white'
              : 'text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5]'
          }`}
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Receipt Printers &amp; Tap-to-Pay</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'receipt_branding'}
          data-testid="hardware-tab-receipt-branding"
          onClick={() => setActiveTab('receipt_branding')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'receipt_branding'
              ? 'bg-[#09090B] text-white'
              : 'text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5]'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Receipt Branding &amp; Preferences</span>
        </button>
      </div>

      {/* Action Confirmation Banner */}
      {hardwareActionBanner && (
        <div className="p-3.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-[#09090B] text-xs font-semibold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{hardwareActionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setHardwareActionBanner(null)}
            className="text-zinc-500 hover:text-[#09090B] text-xs px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: BANK ACCOUNTS & POS TERMINALS (DEFAULT) */}
      {activeTab === 'banks_terminals' && (
        <BankAccountsAndTerminalsSection onBanner={showBanner} />
      )}

      {/* TAB 3: RECEIPT BRANDING & PREFERENCES */}
      {activeTab === 'receipt_branding' && (
        <ReceiptBrandingPreferencesPanel onBanner={showBanner} />
      )}

      {/* TAB 2: RECEIPT PRINTERS, BARCODE SCANNERS & TAP-TO-PAY */}
      {activeTab === 'printers_readers' && (
        <div className="space-y-6">
          {/* Card Readers & Tap-to-Pay (Stripe Terminal) */}
          <StripeTerminalSetupCard />

          {/* Main Two-Column Hardware Grid: Barcode Scanner Diagnostics Card & Thermal Printer Setup Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (6 cols): BARCODE SCANNER DIAGNOSTICS CARD */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 bg-[#0A0F1D] text-white flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
                <Barcode className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold">Barcode Scanner Diagnostics Card</h2>
                <p className="text-[11px] text-slate-400 font-mono">
                  Global useUniversalScanner • 1800Hz WebAudio Beep
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
              LISTENER ACTIVE
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* 1. Scanner Mode Selector (USB/Wireless HID Wedge | Bluetooth/Serial | Camera) */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                1. Active Barcode Input Transport Mode
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'hid_wedge',
                      label: 'USB/Wireless HID Wedge',
                      sub: '2.4GHz Dongle & USB Guns',
                      icon: <Usb className="w-4 h-4" />,
                    },
                    {
                      id: 'serial_bt',
                      label: 'Bluetooth / Serial',
                      sub: 'WebSerial COM / BT SPP',
                      icon: <Bluetooth className="w-4 h-4" />,
                    },
                    {
                      id: 'camera',
                      label: 'Camera Optical',
                      sub: '1D & 2D Symbologies',
                      icon: <Camera className="w-4 h-4" />,
                    },
                  ] as const
                ).map((mode) => {
                  const isSelected = scannerConfig.activeMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        updateScannerConfig({ activeMode: mode.id });
                        if (mode.id === 'camera') {
                          setCameraModalOpen(true);
                        }
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-[#F8FAFC] text-slate-800 border-[#E2E8F0] hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={isSelected ? 'text-emerald-400' : 'text-blue-600'}>
                          {mode.icon}
                        </span>
                        {isSelected && (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-extrabold leading-tight">{mode.label}</div>
                        <div
                          className={`text-[10px] mt-0.5 ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {mode.sub}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Adjustable Keystroke Speed Threshold Slider & Suffix Key Selector */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                  <span className="text-xs font-bold text-slate-800">
                    HID Keystroke Speed Threshold Slider
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-emerald-400 font-mono text-xs font-extrabold">
                  &le; {scannerConfig.thresholdMs}ms / char
                </span>
              </div>

              <div className="space-y-1">
                <input
                  type="range"
                  aria-label="Keystroke Speed Threshold (ms)"
                  min={15}
                  max={100}
                  step={5}
                  value={scannerConfig.thresholdMs}
                  onChange={(e) =>
                    updateScannerConfig({ thresholdMs: Number(e.target.value) || 40 })
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-500">
                  <span>15ms (Ultra-Fast Laser)</span>
                  <span className="font-bold text-blue-700">Default: 40ms</span>
                  <span>100ms (Relaxed Wireless)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E8F0]">
                {/* Suffix Key Selector */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Terminating Suffix Key
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Enter', 'Tab', 'Both'] as ScannerSuffixKey[]).map((keyOpt) => (
                      <button
                        key={keyOpt}
                        type="button"
                        onClick={() => updateScannerConfig({ suffixKey: keyOpt })}
                        className={`py-1.5 px-2 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                          scannerConfig.suffixKey === keyOpt
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-[#E2E8F0] hover:bg-slate-50'
                        }`}
                      >
                        {keyOpt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* WebSerial Baud Rate Selector & Pair Action */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Serial / Bluetooth SPP Baud Rate
                  </label>
                  <div className="flex items-center gap-1.5">
                    {([9600, 115200] as SerialBaudRate[]).map((baud) => (
                      <button
                        key={baud}
                        type="button"
                        onClick={() => updateScannerConfig({ serialBaudRate: baud })}
                        className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                          scannerConfig.serialBaudRate === baud
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-[#E2E8F0]'
                        }`}
                      >
                        {baud}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={async () => {
                        if (serialStatus.connected) {
                          await disconnectSerialScanner();
                          showBanner('Disconnected Serial / SPP Scanner.');
                        } else {
                          const res = await connectSerialScanner(scannerConfig.serialBaudRate);
                          showBanner(res.message);
                        }
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition cursor-pointer truncate"
                    >
                      {serialStatus.connected ? 'Disconnect COM' : 'Pair COM/SPP'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. LIVE SCANNER TEST BOX (Interactive Diagnostic Pad) */}
            <div className="p-4 rounded-xl bg-slate-950 text-white border border-slate-800 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                    Live Scanner Test Box (Diagnostic Pad)
                  </h3>
                </div>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                    lastScan?.isHardwareSpeedConfirmed
                      ? 'bg-[#10B981]/20 text-emerald-300 border border-[#10B981]/40'
                      : 'bg-[#2563EB]/20 text-blue-300 border border-[#2563EB]/40'
                  }`}
                >
                  {lastScan?.isHardwareSpeedConfirmed
                    ? '✓ SCANNER PROPERLY CONFIGURED'
                    : 'WAITING FOR HARDWARE BURST'}
                </span>
              </div>

              <p className="text-[11px] text-slate-400">
                Scan any physical barcode now, type below to measure keystroke intervals in milliseconds, or trigger a simulated hardware burst below:
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Live Scanner Test Box Input"
                  value={testBoxInput}
                  onChange={(e) => setTestBoxInput(e.target.value)}
                  onKeyDown={handleTestBoxKeyDown}
                  placeholder="Focus here and scan with USB/BT laser gun or press Enter..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-emerald-300 font-mono text-xs focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setCameraModalOpen(true)}
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Camera Scan</span>
                </button>
              </div>

              {/* 1-Click Hardware Burst Diagnostic Presets */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase text-slate-400 font-bold">
                  Simulate Hardware Laser Burst (&lt;15ms/char + 1800Hz Beep):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleRunHardwareBurstPreset('6151234567890', 'EAN-13 Grocery SKU')
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-mono text-[11px] font-bold cursor-pointer"
                  >
                    EAN-13 (6151234567890)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRunHardwareBurstPreset('358920104829104', '15-Digit IMEI')
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 font-mono text-[11px] font-bold cursor-pointer"
                  >
                    IMEI-15 (358920104829104)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRunHardwareBurstPreset('PHM-AUG-625', 'Code 39 Pharmacy SKU')
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 border border-slate-700 font-mono text-[11px] font-bold cursor-pointer"
                  >
                    Code 39 (PHM-AUG-625)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleRunHardwareBurstPreset(
                        '(01)06157001100211(17)270930(10)B902',
                        'GS1 DataMatrix'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-zinc-200 border border-slate-700 font-mono text-[11px] font-bold cursor-pointer"
                  >
                    2D DataMatrix
                  </button>
                </div>
              </div>

              {/* Telemetry Readout Grid (JetBrains Mono) */}
              {lastScan && (
                <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 font-mono text-xs space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="text-[10px] text-slate-400">DECODED STRING</div>
                      <div className="text-emerald-400 font-bold truncate mt-0.5">
                        {lastScan.code}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="text-[10px] text-slate-400">SYMBOLOGY</div>
                      <div className="text-blue-300 font-bold mt-0.5">{lastScan.symbology}</div>
                    </div>
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="text-[10px] text-slate-400">AVG INTERVAL</div>
                      <div className="text-white font-bold mt-0.5">
                        {lastScan.averageIntervalMs}ms / char
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-950 border border-slate-800">
                      <div className="text-[10px] text-slate-400">SUFFIX &amp; BEEP</div>
                      <div className="text-emerald-300 font-bold mt-0.5">
                        {lastScan.suffixDetected} • 1800Hz
                      </div>
                    </div>
                  </div>

                  {/* Keystroke Interval Timing Array in ms */}
                  <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-slate-400">Keystroke Intervals (ms):</span>
                    {(liveIntervalsMs.length > 0
                      ? liveIntervalsMs
                      : lastScan.keystrokeIntervalsMs
                    ).map((ms, idx) => (
                      <span
                        key={idx}
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          ms <= scannerConfig.thresholdMs
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-700'
                            : 'bg-blue-950 text-blue-300 border border-blue-700'
                        }`}
                      >
                        {ms}ms
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Supported Symbologies Footer */}
              <div className="pt-1 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                <span>Supported: {ALL_SUPPORTED_SYMBOLOGIES.join(', ')}</span>
                <span>Total Scans Logged: {scanHistory.length}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (6 cols): THERMAL PRINTER SETUP CARD */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
          <div className="px-5 py-4 bg-[#0A0F1D] text-white flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                <Printer className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold">Thermal Printer Setup Card</h2>
                <p className="text-[11px] text-slate-400 font-mono">
                  ESC/POS Encoder • 80mm (48c) / 58mm (32c) • RJ11 Kick
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
              {printerConfig.paperWidth.toUpperCase()} READY
            </span>
          </div>

          <div className="p-5 space-y-5">
            {/* 1. Select Paper Width: 80mm vs 58mm */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                1. Thermal Roll Paper Width
              </label>
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    {
                      width: '80mm' as ThermalPaperWidth,
                      title: '80mm (Standard Retail/QSR)',
                      subtitle: '48 chars/line • Auto-Guillotine Cut',
                    },
                    {
                      width: '58mm' as ThermalPaperWidth,
                      title: '58mm (Compact/Handheld)',
                      subtitle: '32 chars/line • Mobile BT & POS',
                    },
                  ] as const
                ).map((opt) => {
                  const isSelected = printerConfig.paperWidth === opt.width;
                  return (
                    <button
                      key={opt.width}
                      type="button"
                      onClick={() => {
                        updatePrinterConfig({ paperWidth: opt.width });
                        showBanner(`Switched ESC/POS Thermal Roll Width to ${opt.width}.`);
                      }}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-[#F8FAFC] text-slate-800 border-[#E2E8F0] hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-black">{opt.title}</span>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <p
                        className={`text-[11px] font-mono mt-1 ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {opt.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Select Connection Mode: WebUSB Direct, WebBluetooth Direct, WebSerial (COM Port), OS System Print Driver */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                2. Printer Transport &amp; Driver Mode
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      id: 'webusb' as PrinterConnectionMode,
                      label: 'WebUSB Direct',
                      desc: 'Xprinter, Epson, Rongta, Bixolon, Star Bulk OUT',
                    },
                    {
                      id: 'webbluetooth' as PrinterConnectionMode,
                      label: 'WebBluetooth Direct',
                      desc: 'BLE GATT Chunked (140B / 20ms delay)',
                    },
                    {
                      id: 'webserial' as PrinterConnectionMode,
                      label: 'WebSerial (COM Port)',
                      desc: 'RS232 / Virtual USB-Serial COM Port',
                    },
                    {
                      id: 'system_print' as PrinterConnectionMode,
                      label: 'OS System Print Driver',
                      desc: 'Zero-Margin @media print (Wi-Fi / LAN / AirPrint)',
                    },
                  ] as const
                ).map((mode) => {
                  const isSelected = printerConfig.connectionMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updatePrinterConfig({ connectionMode: mode.id })}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-[#F8FAFC] text-slate-800 border-[#E2E8F0] hover:bg-slate-100'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{mode.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 font-mono ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {mode.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Hardware Automation Switches */}
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                3. Checkout &amp; Cash Drawer Automation Rules
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Auto-Print Receipt on Payment Confirmation
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Immediately transmit ESC/POS buffer when cashier confirms checkout
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={printerConfig.autoPrintOnConfirm}
                  onChange={(e) =>
                    updatePrinterConfig({ autoPrintOnConfirm: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer py-1 border-t border-[#E2E8F0] pt-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Auto-Open Cash Drawer (RJ11 Pulse)
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Fires 24V solenoid pulse (0x1B 0x70 0x00 0x19 0xFA) on receipt print
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={printerConfig.autoKickCashDrawer}
                  onChange={(e) =>
                    updatePrinterConfig({ autoKickCashDrawer: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </label>

              <label className="flex items-center justify-between gap-3 cursor-pointer py-1 border-t border-[#E2E8F0] pt-2.5">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Print Duplicate Merchant Copy
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Prints second audit slip stamped &ldquo;DUPLICATE MERCHANT COPY&rdquo;
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={printerConfig.printDuplicateMerchantCopy}
                  onChange={(e) =>
                    updatePrinterConfig({ printDuplicateMerchantCopy: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
              </label>
            </div>

            {/* 4. Action Buttons: Pair USB, Pair Bluetooth, Test Cash Drawer Kick, Print Sample 80mm/58mm Diagnostic Receipt */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await pairUsbPrinter();
                    showBanner(res.message);
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Usb className="w-4 h-4 text-emerald-400" />
                  <span>Pair USB Printer</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await pairBluetoothPrinter();
                    showBanner(res.message);
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>Pair Bluetooth Printer</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await kickCashDrawer();
                    setDiagnosticHexStream(res.hexCommand);
                    showBanner(res.message);
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-[#2563EB]" />
                  <span>Test Cash Drawer Kick</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const diag = await printSampleDiagnosticReceipt(printerConfig.paperWidth);
                    setDiagnosticReceiptText(diag.plainTextPreview);
                    setDiagnosticHexStream(diag.hexPreview);
                    setDiagnosticChunksCount(diag.chunksCount);
                    showBanner(
                      `✓ Printed Sample ${printerConfig.paperWidth} Diagnostic Receipt (${diag.byteBuffer.length} ESC/POS bytes in ${diag.chunksCount} BLE chunks).`
                    );
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Sample {printerConfig.paperWidth} Diagnostic Receipt</span>
                </button>
              </div>
            </div>

            {/* Active Hardware Telemetry & Raw ESC/POS Byte Inspector */}
            <div className="p-3.5 rounded-xl bg-slate-950 text-white border border-slate-800 font-mono text-xs space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <Terminal className="w-3.5 h-3.5" />
                  <span>ACTIVE PRINTER: {printerState.deviceName}</span>
                </span>
                <span>{printerState.lastByteCount || 0} bytes</span>
              </div>
              <div className="text-[10px] text-slate-400">
                BLE GATT Service UUIDs: {BLUETOOTH_PRINTER_SERVICE_UUIDS[0].slice(0, 8)}... •{' '}
                {printerConfig.bleChunkSizeBytes}B/pkt @ {printerConfig.bleChunkDelayMs}ms
              </div>
              <div className="p-2 rounded bg-slate-900 border border-slate-800 text-[10px] text-emerald-300 break-all">
                ESC/POS Hex: {diagnosticHexStream || printerState.lastHexPreview}
              </div>

              {diagnosticReceiptText && (
                <div className="mt-2 pt-2 border-t border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-blue-300 font-bold">
                    <span className="inline-flex items-center gap-1">
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>
                        GENERATED {printerConfig.paperWidth.toUpperCase()} DIAGNOSTIC SLIP (
                        {printerConfig.paperWidth === '80mm' ? '48' : '32'} CHARS/LINE •{' '}
                        {diagnosticChunksCount} BLE PACKETS)
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDiagnosticReceiptText(null)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      Hide
                    </button>
                  </div>
                  <pre className="p-3 rounded bg-white text-slate-900 text-[10px] leading-snug overflow-x-auto border border-slate-300">
                    {diagnosticReceiptText}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
      </div>
      )}

      {/* Camera Scanner Modal for Diagnostics */}
      <CameraBarcodeScannerModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onScan={(code) => {
          const sym = detectBarcodeSymbology(code);
          showBanner(`Camera Decoded [${sym}]: ${code}`);
        }}
        sampleProducts={products}
        title="Scan Barcode or QR Code"
      />
    </div>
  );
};
