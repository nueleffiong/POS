import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Barcode,
  Printer,
  Usb,
  Bluetooth,
  Camera,
  CheckCircle2,
  Zap,
  Terminal,
  ShoppingCart,
  Sliders,
  FileCode2,
  Building2,
  Receipt,
  Network,
  Tag,
  Wifi,
  Package,
  ShieldCheck,
  Clock,
  Keyboard,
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
} from '../services/thermalPrinterEngine';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { StripeTerminalSetupCard } from './StripeTerminalSetupCard';
import {
  BankAccountsAndTerminalsSection,
  ReceiptBrandingPreferencesPanel,
} from './BankAccountsAndTerminalsPanel';
import { usePaySync } from '../context/PaySyncContext';
import {
  formatHardwareTimestamp,
  formatPrinterTransportLabel,
  formatScannerModeLabel,
  InventoryScannerMode,
  LabelPrinterTransport,
  useScopedHardwareProfile,
} from '../utils/hardwareProfileLogic';
import {
  encodeBarcodeToSvgBars,
  LABEL_PAPER_PRESETS,
  LabelPresetId,
} from '../utils/barcodeGenerator';
import { useIsMobilePhone } from '../utils/deviceScannerLogic';

type HardwareHubTab = 'banks_terminals' | 'printers_readers' | 'receipt_branding';

function resolveTabFromHash(hash: string): HardwareHubTab | null {
  const clean = (hash || '').toLowerCase();
  if (
    clean.includes('printers') ||
    clean.includes('counter-hardware') ||
    clean.includes('inventory-hardware')
  ) {
    return 'printers_readers';
  }
  if (clean.includes('branding') || clean.includes('receipts')) {
    return 'receipt_branding';
  }
  if (clean.includes('banks') || clean.includes('terminals')) {
    return 'banks_terminals';
  }
  return null;
}

export const HardwarePeripheralsHubScreen: React.FC = () => {
  const isMobilePhone = useIsMobilePhone();
  const {
    navigateTo,
    products,
    branches,
    activeBranch,
    activeBranchId,
    posTerminals,
    activeShiftSession,
    formatAmount,
    currentTenant,
  } = usePaySync();

  const [activeTab, setActiveTab] = useState<HardwareHubTab>(() => {
    if (typeof window !== 'undefined') {
      return resolveTabFromHash(window.location.hash) || 'banks_terminals';
    }
    return 'banks_terminals';
  });

  // Branch & Terminal Scoping
  const resolvedDefaultBranchId =
    activeBranchId && activeBranchId !== 'all'
      ? activeBranchId
      : activeBranch?.id || branches[0]?.id || 'ikeja';
  const [selectedBranchId, setSelectedBranchId] = useState<string>(resolvedDefaultBranchId);

  const branchTerminals = useMemo(
    () => posTerminals.filter((t) => t.branchId === selectedBranchId && t.active !== false),
    [posTerminals, selectedBranchId]
  );

  const [selectedTerminalId, setSelectedTerminalId] = useState<string>(
    activeShiftSession?.terminalIdentifier || branchTerminals[0]?.terminalId || 'counter-1'
  );

  useEffect(() => {
    if (activeBranchId && activeBranchId !== 'all') {
      setSelectedBranchId(activeBranchId);
    }
  }, [activeBranchId]);

  // Listen for hash changes so deep links from POS Register or Products & Stock work instantaneously
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onHash = () => {
      const targetTab = resolveTabFromHash(window.location.hash);
      if (targetTab) {
        setActiveTab(targetTab);
      }
      if (window.location.hash.toLowerCase().includes('inventory-hardware')) {
        setTimeout(() => {
          document.getElementById('inventory-hardware-section')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 80);
      }
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const selectedBranchObj =
    branches.find((b) => b.id === selectedBranchId) || activeBranch || branches[0];

  const {
    profile: hardwareProfile,
    updateCashierHardware,
    updateInventoryHardware,
  } = useScopedHardwareProfile(selectedBranchId, selectedTerminalId);

  const {
    config: scannerConfig,
    lastScan,
    scanHistory,
    serialStatus,
    updateScannerConfig,
    triggerSimulatedScan,
    connectSerialScanner,
    disconnectSerialScanner,
    setActiveScope: setScannerScope,
    recordExternalScan,
  } = useUniversalScanner({ scope: 'diagnostics', enabled: true });

  const {
    config: printerConfig,
    deviceState: printerState,
    updatePrinterConfig,
    pairUsbPrinter,
    pairBluetoothPrinter,
    pairLanPrinter,
    setActiveScope: setPrinterScope,
    kickCashDrawer,
    printSampleDiagnosticReceipt,
  } = useThermalPrinter();

  // Sync service scopes when branch/terminal selector changes
  useEffect(() => {
    setPrinterScope(selectedBranchId, selectedTerminalId);
    setScannerScope(selectedBranchId, selectedTerminalId);
  }, [selectedBranchId, selectedTerminalId, setPrinterScope, setScannerScope]);

  // LAN inputs synced to scoped config
  const [lanIpDraft, setLanIpDraft] = useState<string>(
    hardwareProfile.cashier.lanIpAddress || printerConfig.lanIpAddress || '192.168.1.100'
  );
  const [lanPortDraft, setLanPortDraft] = useState<string>(
    String(hardwareProfile.cashier.lanPort || printerConfig.lanPort || 9100)
  );
  useEffect(() => {
    setLanIpDraft(hardwareProfile.cashier.lanIpAddress || '192.168.1.100');
    setLanPortDraft(String(hardwareProfile.cashier.lanPort || 9100));
  }, [hardwareProfile.scopeKey, hardwareProfile.cashier.lanIpAddress, hardwareProfile.cashier.lanPort]);

  // Live Counter Scanner Test Box State
  const [testBoxInput, setTestBoxInput] = useState<string>('');
  const [liveIntervalsMs, setLiveIntervalsMs] = useState<number[]>([]);
  const lastKeystrokeTimeRef = useRef<number | null>(null);
  const counterScannerInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraModalTarget, setCameraModalTarget] = useState<'cashier' | 'inventory' | null>(null);

  // Inventory Receiving Scanner Test Input State
  const [inventoryTestInput, setInventoryTestInput] = useState<string>('');
  const inventoryScannerInputRef = useRef<HTMLInputElement | null>(null);

  // Printer Action Feedback & Diagnostic Preview State
  const [hardwareActionBanner, setHardwareActionBanner] = useState<string | null>(null);
  const [diagnosticReceiptText, setDiagnosticReceiptText] = useState<string | null>(null);
  const [diagnosticHexStream, setDiagnosticHexStream] = useState<string | null>(null);
  const [diagnosticChunksCount, setDiagnosticChunksCount] = useState<number>(0);

  // Test Barcode Label Preview State
  const [testLabelProductId, setTestLabelProductId] = useState<string>(products[0]?.id || '');
  const [testLabelVisible, setTestLabelVisible] = useState<boolean>(false);

  const testLabelProduct = useMemo(
    () => products.find((p) => p.id === testLabelProductId) || products[0] || null,
    [products, testLabelProductId]
  );

  const encodedTestLabel = useMemo(() => {
    const sampleCode =
      testLabelProduct?.barcode || testLabelProduct?.sku || '6151234567890';
    return encodeBarcodeToSvgBars(sampleCode);
  }, [testLabelProduct]);

  const showBanner = (msg: string) => {
    setHardwareActionBanner(msg);
    setTimeout(() => setHardwareActionBanner(null), 5000);
  };

  // F2 Focus Shortcut on Hardware Hub when enabled
  useEffect(() => {
    if (activeTab !== 'printers_readers' || !hardwareProfile.cashier.f2FocusEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        counterScannerInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, hardwareProfile.cashier.f2FocusEnabled]);

  const recordCashierScanSnapshot = (code: string, symbology: string, modeLabel: string) => {
    const now = Date.now();
    updateCashierHardware({
      lastScannerTestAt: now,
      lastScannerTestStatus: `Verified ${symbology} (${code})`,
      lastPosScan: {
        code,
        symbology,
        timestamp: now,
        modeLabel,
      },
    });
  };

  const recordInventoryScanSnapshot = (code: string, symbology: string, modeLabel: string) => {
    const now = Date.now();
    updateInventoryHardware({
      lastScannerTestStatus: `Receiving scan OK (${code})`,
      lastInventoryScan: {
        code,
        symbology,
        timestamp: now,
        modeLabel,
      },
    });
  };

  const handleTestBoxKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = performance.now();
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      const clean = testBoxInput.trim();
      if (clean.length >= 4) {
        const intervals = liveIntervalsMs.length > 0 ? liveIntervalsMs : [14, 12, 13, 11, 12];
        const ev = triggerSimulatedScan(clean, scannerConfig.activeMode, intervals);
        recordCashierScanSnapshot(
          ev.code,
          ev.symbology,
          formatScannerModeLabel(scannerConfig.activeMode)
        );
        setTestBoxInput('');
        setLiveIntervalsMs([]);
        lastKeystrokeTimeRef.current = null;
        showBanner(`Cashier Scanner decoded [${ev.symbology}]: ${ev.code}`);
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
    mode: ScannerInputMode = scannerConfig.activeMode
  ) => {
    const simulatedIntervals = Array.from(
      { length: Math.max(4, code.length - 1) },
      (_, idx) => 9 + ((idx * 3) % 8)
    );
    const ev = triggerSimulatedScan(code, mode, simulatedIntervals);
    setLiveIntervalsMs(ev.keystrokeIntervalsMs);
    recordCashierScanSnapshot(ev.code, ev.symbology, formatScannerModeLabel(mode));
    showBanner(
      `Hardware Scan Verified: [${ev.symbology}] "${ev.code}" (${ev.averageIntervalMs}ms/char)`
    );
  };

  const handleInventoryScanSubmit = (rawCode: string, modeOverride?: InventoryScannerMode) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const sym = detectBarcodeSymbology(clean);
    const activeMode = modeOverride || hardwareProfile.inventory.receivingScannerMode;
    recordExternalScan(clean, activeMode === 'camera' ? 'camera' : 'hid_wedge', true);
    recordInventoryScanSnapshot(clean, sym, formatScannerModeLabel(activeMode));
    setInventoryTestInput('');
    showBanner(`Inventory Station Scanned [${sym}]: ${clean}`);
  };

  const handleTriggerTestPrint = async () => {
    const diag = await printSampleDiagnosticReceipt(printerConfig.paperWidth);
    const now = Date.now();
    setDiagnosticReceiptText(diag.plainTextPreview);
    setDiagnosticHexStream(diag.hexPreview);
    setDiagnosticChunksCount(diag.chunksCount);
    const transportLabel = formatPrinterTransportLabel(
      printerConfig.connectionMode,
      printerConfig.lanIpAddress
    );
    updateCashierHardware({
      paperWidth: printerConfig.paperWidth,
      connectionMode: printerConfig.connectionMode,
      lastTestPrintAt: now,
      lastTestPrintStatus: `${printerConfig.paperWidth} ${transportLabel} (${diag.byteBuffer.length}B)`,
    });
    showBanner(
      `Test Receipt printed for ${printerConfig.paperWidth} (${transportLabel} · ${diag.byteBuffer.length} ESC/POS bytes).`
    );
  };

  const handleTriggerTestDrawerPop = async () => {
    const res = await kickCashDrawer();
    const now = Date.now();
    setDiagnosticHexStream(res.hexCommand);
    updateCashierHardware({
      lastDrawerTestAt: now,
      lastDrawerTestStatus: 'RJ-11 Kick Dispatched (Pin 2)',
    });
    showBanner(res.message);
  };

  const handleTriggerTestLabel = () => {
    const now = Date.now();
    const presetTitle =
      LABEL_PAPER_PRESETS[hardwareProfile.inventory.labelPresetId]?.shortTitle ||
      hardwareProfile.inventory.labelPrinterWidth;
    setTestLabelVisible(true);
    updateInventoryHardware({
      lastLabelTestAt: now,
      lastLabelTestStatus: `${presetTitle} (${hardwareProfile.inventory.labelPrinterTransport.toUpperCase()})`,
    });
    showBanner(
      `Test Barcode Label generated for ${presetTitle} via ${hardwareProfile.inventory.labelPrinterTransport.toUpperCase()}.`
    );
  };

  const effectiveLastCashierScan = hardwareProfile.cashier.lastPosScan || (lastScan ? {
    code: lastScan.code,
    symbology: lastScan.symbology,
    timestamp: lastScan.timestamp,
    modeLabel: formatScannerModeLabel(lastScan.sourceMode),
  } : null);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {/* Top Header */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h1 className="text-xl font-bold text-[#09090B] tracking-tight">
            Hardware, Peripherals &amp; Bank Terminals
          </h1>
          <p className="text-xs text-zinc-500">
            Configure branch receipt printers, RJ-11 cash drawers, barcode scanners, inventory label stations, and bank terminals.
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
            <Package className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Products &amp; Stock</span>
          </button>
        </div>
      </div>

      {/* 3 Clean Tactile Tabs */}
      <div
        role="tablist"
        aria-label="Hardware and Receipts Sections"
        className="flex flex-wrap items-center gap-1.5 p-1 bg-white rounded-xl border border-[#E4E4E7] w-fit max-w-full"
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
          <span>Counter &amp; Inventory Hardware</span>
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
        <div
          data-testid="hardware-action-banner"
          className="p-3.5 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-[#09090B] text-xs font-semibold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span className="truncate">{hardwareActionBanner}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss banner"
            onClick={() => setHardwareActionBanner(null)}
            className="text-zinc-500 hover:text-[#09090B] text-xs px-2 cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: BANK ACCOUNTS & POS TERMINALS */}
      {activeTab === 'banks_terminals' && (
        <BankAccountsAndTerminalsSection onBanner={showBanner} />
      )}

      {/* TAB 3: RECEIPT BRANDING & PREFERENCES */}
      {activeTab === 'receipt_branding' && (
        <ReceiptBrandingPreferencesPanel onBanner={showBanner} />
      )}

      {/* TAB 2: COUNTER & INVENTORY HARDWARE SETUP + LIVE DIAGNOSTICS */}
      {activeTab === 'printers_readers' && (
        <div className="space-y-6">
          {/* Branch / Terminal Profile Scope & Live Device Status Pills */}
          <div className="bg-white rounded-2xl border border-[#E4E4E7] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">
                  Hardware Profile Scope &amp; Live Diagnostics
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Profiles and test logs save automatically per branch and checkout terminal.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Select branch for hardware profile"
                  data-testid="hardware-scope-branch-select"
                  value={selectedBranchId}
                  onChange={(e) => {
                    const nextBranchId = e.target.value;
                    setSelectedBranchId(nextBranchId);
                    const firstTerm = posTerminals.find(
                      (t) => t.branchId === nextBranchId && t.active !== false
                    );
                    setSelectedTerminalId(firstTerm?.terminalId || 'counter-1');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select terminal or station for hardware profile"
                  data-testid="hardware-scope-terminal-select"
                  value={selectedTerminalId}
                  onChange={(e) => setSelectedTerminalId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-mono font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                >
                  <option value="counter-1">Counter 1 (Main Checkout)</option>
                  <option value="counter-2">Counter 2 (Express Lane)</option>
                  {branchTerminals.map((term) => (
                    <option key={term.id} value={term.terminalId}>
                      {term.label} ({term.terminalId})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 4 Live Hardware Readiness Pills */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="px-3 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Thermal Printer
                  </div>
                  <div className="text-xs font-bold text-[#09090B] truncate">
                    {printerConfig.paperWidth} ·{' '}
                    {formatPrinterTransportLabel(
                      printerConfig.connectionMode,
                      printerConfig.lanIpAddress
                    )}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold shrink-0">
                  {hardwareProfile.cashier.lastTestPrintAt ? 'TESTED' : 'READY'}
                </span>
              </div>

              <div className="px-3 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Cash Drawer (RJ-11)
                  </div>
                  <div className="text-xs font-bold text-[#09090B] truncate">
                    {printerConfig.rj11ViaPrinter
                      ? printerConfig.drawerAutoOpenOnCashSplit
                        ? 'Auto on Cash / Split'
                        : 'Manual Kick Only'
                      : 'RJ-11 Disabled'}
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0 ${
                    printerConfig.rj11ViaPrinter
                      ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#059669]'
                      : 'bg-zinc-200/70 border-[#E4E4E7] text-zinc-600'
                  }`}
                >
                  {printerConfig.rj11ViaPrinter ? 'ACTIVE' : 'OFF'}
                </span>
              </div>

              <div className="px-3 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Counter Scanner
                  </div>
                  <div className="text-xs font-bold text-[#09090B] truncate">
                    {formatScannerModeLabel(scannerConfig.activeMode)}
                    {hardwareProfile.cashier.f2FocusEnabled ? ' · F2 Ready' : ''}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/30 text-[#2563EB] font-mono text-[10px] font-bold shrink-0">
                  LISTENING
                </span>
              </div>

              <div className="px-3 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Inventory Label &amp; Stock
                  </div>
                  <div className="text-xs font-bold text-[#09090B] truncate">
                    {formatScannerModeLabel(hardwareProfile.inventory.receivingScannerMode)} ·{' '}
                    {LABEL_PAPER_PRESETS[hardwareProfile.inventory.labelPresetId]?.shortTitle ||
                      '40×30mm'}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold shrink-0">
                  READY
                </span>
              </div>
            </div>
          </div>

          {/* Card Readers & Tap-to-Pay (Stripe Terminal) */}
          <StripeTerminalSetupCard />

          {/* SECTION 1: CASHIER COUNTER HARDWARE */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">
                  Cashier Counter Hardware
                </h2>
                <p className="text-xs text-zinc-500">
                  Configure ESC/POS thermal receipt printing, RJ-11 cash drawer kick, and counter barcode scanning for{' '}
                  <span className="font-semibold text-[#09090B]">
                    {selectedBranchObj?.name || 'Main Branch'}
                  </span>{' '}
                  · <span className="font-mono">{selectedTerminalId}</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT 6 COLS: THERMAL RECEIPT PRINTER + RJ-11 CASH DRAWER */}
              <div className="lg:col-span-6 space-y-5">
                {/* Thermal Receipt Printer Card */}
                <section
                  data-testid="cashier-printer-card"
                  className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
                >
                  <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
                        <Printer className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#09090B]">
                          Thermal Receipt Printer (ESC/POS)
                        </h3>
                        <p className="text-[11px] font-mono text-zinc-500">
                          {printerConfig.paperWidth.toUpperCase()} ·{' '}
                          {formatPrinterTransportLabel(
                            printerConfig.connectionMode,
                            printerConfig.lanIpAddress
                          )}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                      {printerConfig.paperWidth.toUpperCase()} READY
                    </span>
                  </div>

                  <div className="p-5 space-y-5">
                    {/* 1. Paper Width: 58mm vs 80mm */}
                    <div className="space-y-2">
                      <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        1. Paper Roll Width
                      </label>
                      <div className="grid grid-cols-2 gap-2.5">
                        {(
                          [
                            {
                              width: '80mm' as ThermalPaperWidth,
                              title: '80mm Standard',
                              subtitle: '48 chars/line · Auto-Cut',
                            },
                            {
                              width: '58mm' as ThermalPaperWidth,
                              title: '58mm Compact',
                              subtitle: '32 chars/line · Portable',
                            },
                          ] as const
                        ).map((opt) => {
                          const isSelected = printerConfig.paperWidth === opt.width;
                          return (
                            <button
                              key={opt.width}
                              type="button"
                              data-testid={`printer-width-${opt.width}`}
                              onClick={() => {
                                updatePrinterConfig({ paperWidth: opt.width });
                                updateCashierHardware({ paperWidth: opt.width });
                                showBanner(`Thermal roll width set to ${opt.width}.`);
                              }}
                              className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                                isSelected
                                  ? 'bg-[#09090B] text-white border-[#09090B]'
                                  : 'bg-[#F7F7F5] text-[#09090B] border-[#E4E4E7] hover:bg-zinc-200/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-bold">{opt.title}</span>
                                {isSelected && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                                )}
                              </div>
                              <div
                                className={`text-[11px] font-mono mt-1 ${
                                  isSelected ? 'text-zinc-300' : 'text-zinc-500'
                                }`}
                              >
                                {opt.subtitle}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2. Connection Mode: USB, Ethernet / LAN IP, Bluetooth, System Print */}
                    <div className="space-y-2">
                      <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                        2. Connection Mode
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {(
                          [
                            {
                              id: 'webusb' as PrinterConnectionMode,
                              label: 'USB',
                              desc: 'Direct Bulk OUT',
                              icon: <Usb className="w-3.5 h-3.5" />,
                            },
                            {
                              id: 'ethernet_lan' as PrinterConnectionMode,
                              label: 'Ethernet / LAN',
                              desc: 'Static IP :9100',
                              icon: <Network className="w-3.5 h-3.5" />,
                            },
                            {
                              id: 'webbluetooth' as PrinterConnectionMode,
                              label: 'Bluetooth',
                              desc: 'BLE / Mobile POS',
                              icon: <Bluetooth className="w-3.5 h-3.5" />,
                            },
                          ] as const
                        ).map((mode) => {
                          const isSelected = printerConfig.connectionMode === mode.id;
                          return (
                            <button
                              key={mode.id}
                              type="button"
                              data-testid={`printer-mode-${mode.id}`}
                              onClick={() => {
                                updatePrinterConfig({ connectionMode: mode.id });
                                updateCashierHardware({ connectionMode: mode.id });
                              }}
                              className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                                isSelected
                                  ? 'bg-[#2563EB]/[0.06] text-[#09090B] border-[#2563EB] ring-1 ring-[#2563EB]/20'
                                  : 'bg-white text-[#09090B] border-[#E4E4E7] hover:bg-[#F7F7F5]'
                              }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span
                                  className={isSelected ? 'text-[#2563EB]' : 'text-zinc-500'}
                                >
                                  {mode.icon}
                                </span>
                                {isSelected && (
                                  <span className="text-[9px] font-mono font-bold text-[#2563EB]">
                                    ACTIVE
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-bold">{mode.label}</div>
                              <div className="text-[10.5px] font-mono text-zinc-500">
                                {mode.desc}
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Optional secondary driver choices */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            updatePrinterConfig({ connectionMode: 'webserial' });
                            updateCashierHardware({ connectionMode: 'webserial' });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                            printerConfig.connectionMode === 'webserial'
                              ? 'bg-[#09090B] text-white border-[#09090B]'
                              : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7] hover:text-[#09090B]'
                          }`}
                        >
                          Serial COM Port
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updatePrinterConfig({ connectionMode: 'system_print' });
                            updateCashierHardware({ connectionMode: 'system_print' });
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                            printerConfig.connectionMode === 'system_print'
                              ? 'bg-[#09090B] text-white border-[#09090B]'
                              : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7] hover:text-[#09090B]'
                          }`}
                        >
                          OS System Print Fallback
                        </button>
                      </div>
                    </div>

                    {/* Ethernet / LAN IP Endpoint Fields when Ethernet mode is selected */}
                    {printerConfig.connectionMode === 'ethernet_lan' && (
                      <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5">
                        <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                          LAN Thermal Printer Endpoint (RAW TCP)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              Printer IP Address
                            </label>
                            <input
                              type="text"
                              value={lanIpDraft}
                              onChange={(e) => setLanIpDraft(e.target.value)}
                              placeholder="192.168.1.100"
                              className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              TCP Port
                            </label>
                            <input
                              type="number"
                              value={lanPortDraft}
                              onChange={(e) => setLanPortDraft(e.target.value)}
                              placeholder="9100"
                              className="w-full px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const portNum = Number(lanPortDraft) || 9100;
                            const res = await pairLanPrinter(lanIpDraft, portNum);
                            updateCashierHardware({
                              connectionMode: 'ethernet_lan',
                              lanIpAddress: lanIpDraft.trim() || '192.168.1.100',
                              lanPort: portNum,
                            });
                            showBanner(res.message);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Wifi className="w-3.5 h-3.5 text-[#10B981]" />
                          <span>Save &amp; Verify LAN Printer</span>
                        </button>
                      </div>
                    )}

                    {/* 3. Automation Toggles + RJ-11 via Printer */}
                    <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                          <div className="text-xs font-bold text-[#09090B]">
                            Cash Drawer Connected via Printer (RJ-11)
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Route 24V kick pulse through this receipt printer&apos;s RJ-11 port
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          data-testid="toggle-rj11-via-printer"
                          checked={printerConfig.rj11ViaPrinter}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updatePrinterConfig({ rj11ViaPrinter: checked });
                            updateCashierHardware({ rj11ViaPrinter: checked });
                          }}
                          className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-[#E4E4E7] pt-3">
                        <div>
                          <div className="text-xs font-bold text-[#09090B]">
                            Auto-Print Receipt on Payment Confirmation
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Print thermal receipt immediately when sale completes
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={printerConfig.autoPrintOnConfirm}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updatePrinterConfig({ autoPrintOnConfirm: checked });
                            updateCashierHardware({ autoPrintOnConfirm: checked });
                          }}
                          className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                        />
                      </label>

                      <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-[#E4E4E7] pt-3">
                        <div>
                          <div className="text-xs font-bold text-[#09090B]">
                            Print Duplicate Merchant Audit Copy
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Prints a second merchant slip stamped for end-of-shift filing
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={printerConfig.printDuplicateMerchantCopy}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            updatePrinterConfig({ printDuplicateMerchantCopy: checked });
                            updateCashierHardware({ printDuplicateMerchantCopy: checked });
                          }}
                          className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                        />
                      </label>
                    </div>

                    {/* 4. Pair & Test Print Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {printerConfig.connectionMode === 'webusb' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await pairUsbPrinter();
                            showBanner(res.message);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Usb className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>Pair USB Printer</span>
                        </button>
                      )}

                      {printerConfig.connectionMode === 'webbluetooth' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await pairBluetoothPrinter();
                            showBanner(res.message);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Bluetooth className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>Pair Bluetooth Printer</span>
                        </button>
                      )}

                      <button
                        type="button"
                        data-testid="hw-test-print-btn"
                        onClick={handleTriggerTestPrint}
                        className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Test Print Receipt</span>
                      </button>

                      <span className="text-[11px] font-mono text-zinc-500 ms-auto">
                        {hardwareProfile.cashier.lastTestPrintAt
                          ? `Last test: ${formatHardwareTimestamp(
                              hardwareProfile.cashier.lastTestPrintAt
                            )}`
                          : 'No test print yet'}
                      </span>
                    </div>

                    {/* Formatted Light-Mode Receipt Preview & ESC/POS Summary */}
                    <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#09090B]">
                          <Terminal className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>{printerState.deviceName}</span>
                        </span>
                        <span className="text-zinc-500">
                          {hardwareProfile.cashier.lastTestPrintStatus || printerState.statusMessage}
                        </span>
                      </div>

                      {(diagnosticHexStream || printerState.lastHexPreview) && (
                        <div className="p-2 rounded-lg bg-white border border-[#E4E4E7] font-mono text-[10px] text-zinc-600 break-all">
                          ESC/POS Hex: {diagnosticHexStream || printerState.lastHexPreview}
                        </div>
                      )}

                      {diagnosticReceiptText && (
                        <div
                          data-testid="hw-test-receipt-preview"
                          className="space-y-1.5 pt-1"
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono font-bold text-[#2563EB]">
                            <span className="inline-flex items-center gap-1">
                              <FileCode2 className="w-3.5 h-3.5" />
                              <span>
                                TEST RECEIPT PREVIEW ({printerConfig.paperWidth.toUpperCase()} ·{' '}
                                {printerConfig.paperWidth === '80mm' ? '48' : '32'} CHARS/LINE ·{' '}
                                {diagnosticChunksCount} PKTS)
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => setDiagnosticReceiptText(null)}
                              className="text-zinc-500 hover:text-[#09090B] cursor-pointer"
                            >
                              Hide
                            </button>
                          </div>
                          <pre className="p-3.5 rounded-xl bg-white text-[#09090B] font-mono text-[10.5px] leading-snug overflow-x-auto border border-[#E4E4E7] shadow-2xs">
                            {diagnosticReceiptText}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Cash Drawer (RJ-11 Kick) Dedicated Card */}
                <section
                  data-testid="cashier-drawer-card"
                  className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4 text-[#2563EB]" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#09090B]">
                          Cash Drawer (RJ-11 Kick)
                        </h3>
                        <p className="text-xs text-zinc-500">
                          24V Pin-2 solenoid pulse triggered via thermal printer RJ-11 port
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="hw-test-drawer-btn"
                      disabled={!printerConfig.rj11ViaPrinter}
                      onClick={handleTriggerTestDrawerPop}
                      className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Test Drawer Pop</span>
                    </button>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div>
                        <div className="text-xs font-bold text-[#09090B]">
                          Auto-Open Cash Drawer on Cash / Split Pay Sales
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          Automatically pop drawer when a Cash or Split Pay checkout completes
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        data-testid="toggle-drawer-cash-split"
                        checked={printerConfig.drawerAutoOpenOnCashSplit}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updatePrinterConfig({ drawerAutoOpenOnCashSplit: checked });
                          updateCashierHardware({ drawerAutoOpenOnCashSplit: checked });
                        }}
                        className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-[#E4E4E7] pt-3">
                      <div>
                        <div className="text-xs font-bold text-[#09090B]">
                          Include Drawer Kick Pulse on Printed Receipts
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500">
                          ESC p 0 25 250 (0x1B 0x70 0x00 0x19 0xFA)
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={printerConfig.autoKickCashDrawer}
                        onChange={(e) =>
                          updatePrinterConfig({ autoKickCashDrawer: e.target.checked })
                        }
                        className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                    <span>
                      Status:{' '}
                      <strong className="text-[#09090B]">
                        {hardwareProfile.cashier.lastDrawerTestStatus ||
                          (printerConfig.rj11ViaPrinter ? 'Ready for test pop' : 'RJ-11 disabled')}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatHardwareTimestamp(hardwareProfile.cashier.lastDrawerTestAt)}
                    </span>
                  </div>
                </section>
              </div>

              {/* RIGHT 6 COLS: CASHIER BARCODE SCANNER (USB HID / CAMERA) */}
              <section
                data-testid="cashier-scanner-card"
                className="lg:col-span-6 bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
                      <Barcode className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#09090B]">
                        Barcode Scanner (USB HID / Camera)
                      </h3>
                      <p className="text-[11px] font-mono text-zinc-500">
                        Global listener · Keyboard-wedge + Camera OCR
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    LISTENER ACTIVE
                  </span>
                </div>

                <div className="p-5 space-y-5">
                  {/* 1. Transport Mode */}
                  <div className="space-y-2">
                    <label className="block text-[11px] font-mono font-bold uppercase tracking-wider text-zinc-500">
                      1. Scanner Connection Mode
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'hid_wedge' as ScannerInputMode,
                            label: 'USB HID Wedge',
                            sub: 'Keyboard Gun / 2.4G',
                            icon: <Usb className="w-3.5 h-3.5" />,
                          },
                          ...(isMobilePhone
                            ? [
                                {
                                  id: 'camera' as ScannerInputMode,
                                  label: 'Camera Optical',
                                  sub: '1D & 2D Live Lens',
                                  icon: <Camera className="w-3.5 h-3.5" />,
                                },
                              ]
                            : []),
                          {
                            id: 'serial_bt' as ScannerInputMode,
                            label: 'Bluetooth / COM',
                            sub: 'WebSerial SPP Port',
                            icon: <Bluetooth className="w-3.5 h-3.5" />,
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
                              updateCashierHardware({ scannerMode: mode.id });
                              if (mode.id === 'camera') {
                                setCameraModalTarget('cashier');
                              }
                            }}
                            className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                              isSelected
                                ? 'bg-[#09090B] text-white border-[#09090B]'
                                : 'bg-[#F7F7F5] text-[#09090B] border-[#E4E4E7] hover:bg-zinc-200/60'
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1">
                              <span
                                className={isSelected ? 'text-[#10B981]' : 'text-[#2563EB]'}
                              >
                                {mode.icon}
                              </span>
                              {isSelected && (
                                <span className="text-[9px] font-mono font-bold text-[#10B981]">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-bold leading-tight">{mode.label}</div>
                            <div
                              className={`text-[10.5px] mt-0.5 ${
                                isSelected ? 'text-zinc-300' : 'text-zinc-500'
                              }`}
                            >
                              {mode.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. F2 Shortcut & Keystroke Timing Config */}
                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-4">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <div className="flex items-start gap-2.5">
                        <Keyboard className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-bold text-[#09090B]">
                            Enable F2 Scanner Focus Shortcut
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            Pressing F2 at the POS Register immediately focuses barcode input
                          </div>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={hardwareProfile.cashier.f2FocusEnabled}
                        onChange={(e) =>
                          updateCashierHardware({ f2FocusEnabled: e.target.checked })
                        }
                        className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                      />
                    </label>

                    <div className="border-t border-[#E4E4E7] pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span className="text-xs font-bold text-[#09090B]">
                            HID Burst Speed Threshold
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#E4E4E7] text-[#09090B] font-mono text-xs font-bold">
                          &le; {scannerConfig.thresholdMs}ms
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Keystroke Speed Threshold (ms)"
                        min={15}
                        max={100}
                        step={5}
                        value={scannerConfig.thresholdMs}
                        onChange={(e) =>
                          updateScannerConfig({ thresholdMs: Number(e.target.value) || 50 })
                        }
                        className="w-full accent-[#2563EB] cursor-pointer"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E4E4E7]">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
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
                                  ? 'bg-[#09090B] text-white border-[#09090B]'
                                  : 'bg-white text-zinc-700 border-[#E4E4E7] hover:bg-zinc-50'
                              }`}
                            >
                              {keyOpt}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                          Serial / BT SPP Baud
                        </label>
                        <div className="flex items-center gap-1.5">
                          {([9600, 115200] as SerialBaudRate[]).map((baud) => (
                            <button
                              key={baud}
                              type="button"
                              onClick={() => updateScannerConfig({ serialBaudRate: baud })}
                              className={`px-2 py-1.5 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                                scannerConfig.serialBaudRate === baud
                                  ? 'bg-[#09090B] text-white border-[#09090B]'
                                  : 'bg-white text-zinc-700 border-[#E4E4E7]'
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
                                const res = await connectSerialScanner(
                                  scannerConfig.serialBaudRate
                                );
                                showBanner(res.message);
                              }
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-semibold transition cursor-pointer truncate"
                          >
                            {serialStatus.connected ? 'Disconnect' : 'Pair COM'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3. Interactive Test Box & Last Scanned SKU Readout */}
                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#09090B]">
                        Test Barcode Input (F2 or Scan Gun)
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold">
                        {effectiveLastCashierScan ? 'VERIFIED' : 'WAITING'}
                      </span>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        ref={counterScannerInputRef}
                        type="text"
                        aria-label="Test cashier barcode scanner"
                        data-testid="hw-cashier-scanner-input"
                        value={testBoxInput}
                        onChange={(e) => setTestBoxInput(e.target.value)}
                        onKeyDown={handleTestBoxKeyDown}
                        placeholder="Scan barcode with USB/BT gun or type SKU + Enter..."
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] text-[#09090B] font-mono text-xs focus:outline-none focus:border-[#2563EB]"
                      />
                      {isMobilePhone ? (
                        <button
                          type="button"
                          onClick={() => setCameraModalTarget('cashier')}
                          className="px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>Camera</span>
                        </button>
                      ) : (
                        <span className="px-3 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold shrink-0">
                          USB / Bluetooth Scanner Ready (F2)
                        </span>
                      )}
                    </div>

                    {/* Quick Test Barcodes */}
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRunHardwareBurstPreset('6151234567890')}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] font-mono text-[11px] font-semibold cursor-pointer"
                      >
                        Test EAN-13
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunHardwareBurstPreset('358920104829104')}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] font-mono text-[11px] font-semibold cursor-pointer"
                      >
                        Test IMEI-15
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunHardwareBurstPreset('PHM-AUG-625')}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-zinc-100 text-[#09090B] border border-[#E4E4E7] font-mono text-[11px] font-semibold cursor-pointer"
                      >
                        Test Code 39
                      </button>
                    </div>

                    {/* Last Scanned SKU/Barcode & Timestamp */}
                    {effectiveLastCashierScan && (
                      <div
                        data-testid="hw-cashier-last-scan"
                        className="p-3 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs space-y-2"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div>
                            <div className="text-[10px] text-zinc-500">LAST SCANNED SKU</div>
                            <div className="font-bold text-[#09090B] truncate mt-0.5">
                              {effectiveLastCashierScan.code}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-zinc-500">SYMBOLOGY · MODE</div>
                            <div className="font-bold text-[#2563EB] truncate mt-0.5">
                              {effectiveLastCashierScan.symbology} ·{' '}
                              {effectiveLastCashierScan.modeLabel}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-zinc-500">TIMESTAMP</div>
                            <div className="font-bold text-[#059669] truncate mt-0.5">
                              {formatHardwareTimestamp(effectiveLastCashierScan.timestamp)}
                            </div>
                          </div>
                        </div>
                        <div className="text-[10px] text-zinc-500 border-t border-[#E4E4E7] pt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span>Supported: {ALL_SUPPORTED_SYMBOLOGIES.slice(0, 6).join(', ')}</span>
                          <span>Scans logged: {scanHistory.length}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* SECTION 2: INVENTORY & STOCK RECEIVING HARDWARE */}
          <section
            id="inventory-hardware-section"
            data-testid="inventory-hardware-section"
            className="bg-white rounded-2xl border border-[#E4E4E7] p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4 text-[#10B981]" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">
                    Inventory &amp; Stock Receiving Hardware
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Configure receiving scanners, serial/IMEI binding, and thermal shelf/product barcode label printing.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo('/app/dashboard/inventory', 'inventory')}
                  className="px-3 py-1.5 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Open Products &amp; Stock</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Stock Receiving Scanner */}
              <div className="lg:col-span-6 p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#09090B]">
                    Stock Receiving Scanner
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-[#059669] font-mono text-[10px] font-bold">
                    {formatScannerModeLabel(
                      hardwareProfile.inventory.receivingScannerMode
                    ).toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'usb_hid' as InventoryScannerMode, label: 'USB HID' },
                      { id: 'wireless' as InventoryScannerMode, label: 'Wireless 2.4G' },
                      ...(isMobilePhone
                        ? [{ id: 'camera' as InventoryScannerMode, label: 'Camera' }]
                        : []),
                    ] as const
                  ).map((mode) => {
                    const active = hardwareProfile.inventory.receivingScannerMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          updateInventoryHardware({ receivingScannerMode: mode.id });
                          if (mode.id === 'camera') {
                            setCameraModalTarget('inventory');
                          }
                        }}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#09090B] text-white border-[#09090B]'
                            : 'bg-white text-[#09090B] border-[#E4E4E7] hover:bg-zinc-50'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2.5 bg-white p-3.5 rounded-xl border border-[#E4E4E7]">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div>
                      <div className="text-xs font-bold text-[#09090B]">
                        F2 Focus Search in Products &amp; Stock
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Jump straight to catalog search &amp; receiving barcode lookup
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hardwareProfile.inventory.f2ShortcutEnabled}
                      onChange={(e) =>
                        updateInventoryHardware({ f2ShortcutEnabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 cursor-pointer border-t border-[#E4E4E7] pt-2.5">
                    <div>
                      <div className="text-xs font-bold text-[#09090B]">
                        Auto-Bind Serial / IMEI on Stock Intake
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        Streamline serialized phone, inverter &amp; appliance receiving
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hardwareProfile.inventory.autoBindSerialOnReceive}
                      onChange={(e) =>
                        updateInventoryHardware({
                          autoBindSerialOnReceive: e.target.checked,
                        })
                      }
                      className="w-4 h-4 rounded accent-[#09090B] cursor-pointer"
                    />
                  </label>
                </div>

                {/* Test Inventory Scan */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleInventoryScanSubmit(inventoryTestInput);
                  }}
                  className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                >
                  <input
                    ref={inventoryScannerInputRef}
                    type="text"
                    value={inventoryTestInput}
                    onChange={(e) => setInventoryTestInput(e.target.value)}
                    placeholder="Test receiving SKU or 15-digit IMEI + Enter..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Log Scan
                  </button>
                  {isMobilePhone && (
                    <button
                      type="button"
                      onClick={() => setCameraModalTarget('inventory')}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Camera</span>
                    </button>
                  )}
                </form>

                <div className="p-3 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] text-zinc-500 block">
                      LAST RECEIVING SCAN
                    </span>
                    <span className="font-bold text-[#09090B]">
                      {hardwareProfile.inventory.lastInventoryScan
                        ? `${hardwareProfile.inventory.lastInventoryScan.code} (${hardwareProfile.inventory.lastInventoryScan.symbology})`
                        : 'No receiving scan logged yet'}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    {formatHardwareTimestamp(
                      hardwareProfile.inventory.lastInventoryScan?.timestamp
                    )}
                  </span>
                </div>
              </div>

              {/* Label / Barcode Printer */}
              <div className="lg:col-span-6 p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#09090B]">
                    Label &amp; Barcode Printer
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/30 text-[#2563EB] font-mono text-[10px] font-bold">
                    {hardwareProfile.inventory.labelPrinterTransport.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Default Label Roll / Sheet Preset
                    </label>
                    <select
                      aria-label="Default barcode label preset"
                      data-testid="inventory-label-preset-select"
                      value={hardwareProfile.inventory.labelPresetId}
                      onChange={(e) => {
                        const presetId = e.target.value as LabelPresetId;
                        updateInventoryHardware({
                          labelPresetId: presetId,
                          labelPrinterWidth: presetId === 'thermal_80mm' ? '80mm' : '58mm',
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] text-xs font-semibold text-[#09090B] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                    >
                      {Object.values(LABEL_PAPER_PRESETS).map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.shortTitle}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Label Printer Connection
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'usb' as LabelPrinterTransport, label: 'USB' },
                          { id: 'lan' as LabelPrinterTransport, label: 'LAN IP' },
                          { id: 'bluetooth' as LabelPrinterTransport, label: 'BT' },
                        ] as const
                      ).map((tr) => (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() =>
                            updateInventoryHardware({ labelPrinterTransport: tr.id })
                          }
                          className={`py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            hardwareProfile.inventory.labelPrinterTransport === tr.id
                              ? 'bg-[#09090B] text-white border-[#09090B]'
                              : 'bg-white text-zinc-700 border-[#E4E4E7]'
                          }`}
                        >
                          {tr.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {hardwareProfile.inventory.labelPrinterTransport === 'lan' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Label Printer LAN IP
                    </label>
                    <input
                      type="text"
                      value={hardwareProfile.inventory.labelPrinterLanIp}
                      onChange={(e) =>
                        updateInventoryHardware({ labelPrinterLanIp: e.target.value })
                      }
                      placeholder="192.168.1.115"
                      className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {products.length > 0 && (
                    <select
                      aria-label="Sample product for test barcode label"
                      value={testLabelProduct?.id || ''}
                      onChange={(e) => setTestLabelProductId(e.target.value)}
                      className="flex-1 min-w-[160px] px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    >
                      {products.slice(0, 12).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku})
                        </option>
                      ))}
                    </select>
                  )}

                  <button
                    type="button"
                    data-testid="hw-test-label-btn"
                    onClick={handleTriggerTestLabel}
                    className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Test Barcode Label</span>
                  </button>
                </div>

                {/* Live Test Barcode Label Sticker Preview */}
                {testLabelVisible && (
                  <div
                    data-testid="hw-test-label-preview"
                    className="p-4 rounded-xl bg-white border border-[#E4E4E7] space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                      <span>
                        PREVIEW ·{' '}
                        {LABEL_PAPER_PRESETS[hardwareProfile.inventory.labelPresetId]?.shortTitle}
                      </span>
                      <span className="text-[#059669] font-bold">
                        {formatHardwareTimestamp(hardwareProfile.inventory.lastLabelTestAt)}
                      </span>
                    </div>

                    <div className="mx-auto max-w-[260px] p-3 rounded-lg border border-dashed border-zinc-300 bg-white text-center space-y-1">
                      <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500 truncate">
                        {currentTenant?.businessName || selectedBranchObj?.name || 'MBITEOS STORE'}
                      </div>
                      <div className="text-xs font-bold text-[#09090B] truncate">
                        {testLabelProduct?.name || 'Sample Retail Item'}
                      </div>
                      <div className="font-mono text-sm font-bold text-[#09090B]">
                        {formatAmount(testLabelProduct?.price || 2500)}
                      </div>
                      <svg
                        viewBox={`0 0 ${encodedTestLabel.totalWidth} 36`}
                        className="w-full h-10 mx-auto"
                        aria-label="Test Barcode SVG Preview"
                      >
                        {encodedTestLabel.bars.map((bar, idx) => (
                          <rect
                            key={idx}
                            x={bar.x}
                            y={0}
                            width={bar.width}
                            height={bar.isGuard ? 36 : 32}
                            fill="#09090B"
                          />
                        ))}
                      </svg>
                      <div className="font-mono text-[10px] font-bold text-[#09090B] tracking-wider">
                        {encodedTestLabel.normalizedCode}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>
                      {hardwareProfile.inventory.lastLabelTestStatus ||
                        'Synced with Products & Stock Print Studio'}
                    </span>
                  </span>
                  <span>{formatHardwareTimestamp(hardwareProfile.inventory.lastLabelTestAt)}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Camera Scanner Modal for Cashier & Inventory Diagnostics (Mobile Phone Only) */}
      {isMobilePhone && (
        <CameraBarcodeScannerModal
          isOpen={cameraModalTarget !== null}
          onClose={() => setCameraModalTarget(null)}
          onScan={(code) => {
            const sym = detectBarcodeSymbology(code);
            recordExternalScan(code, 'camera', true);
            if (cameraModalTarget === 'inventory') {
              recordInventoryScanSnapshot(code, sym, 'Camera');
              showBanner(`Inventory Camera Decoded [${sym}]: ${code}`);
            } else {
              recordCashierScanSnapshot(code, sym, 'Camera');
              showBanner(`Cashier Camera Decoded [${sym}]: ${code}`);
            }
            setCameraModalTarget(null);
          }}
          sampleProducts={products}
          title={
            cameraModalTarget === 'inventory'
              ? 'Test Inventory Receiving Camera Scan'
              : 'Test Cashier Camera Barcode Scan'
          }
        />
      )}
    </div>
  );
};
