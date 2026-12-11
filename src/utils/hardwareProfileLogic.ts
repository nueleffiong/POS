import { useCallback, useEffect, useState } from 'react';
import { LabelPresetId } from './barcodeGenerator';
import { PrinterConnectionMode, ThermalPaperWidth } from '../services/thermalPrinterEngine';
import { ScannerInputMode } from '../services/barcodeScannerEngine';

export type InventoryScannerMode = 'usb_hid' | 'wireless' | 'camera';
export type LabelPrinterTransport = 'usb' | 'lan' | 'bluetooth';

export interface HardwareScanSnapshot {
  code: string;
  symbology: string;
  timestamp: number;
  modeLabel: string;
}

export interface CashierCounterHardwareProfile {
  paperWidth: ThermalPaperWidth;
  connectionMode: PrinterConnectionMode;
  lanIpAddress: string;
  lanPort: number;
  rj11ViaPrinter: boolean;
  autoPrintOnConfirm: boolean;
  drawerAutoOpenOnCashSplit: boolean;
  printDuplicateMerchantCopy: boolean;
  scannerMode: ScannerInputMode;
  f2FocusEnabled: boolean;
  lastTestPrintAt: number | null;
  lastTestPrintStatus: string | null;
  lastDrawerTestAt: number | null;
  lastDrawerTestStatus: string | null;
  lastScannerTestAt: number | null;
  lastScannerTestStatus: string | null;
  lastPosScan: HardwareScanSnapshot | null;
}

export interface InventoryStationHardwareProfile {
  receivingScannerMode: InventoryScannerMode;
  f2ShortcutEnabled: boolean;
  autoBindSerialOnReceive: boolean;
  labelPrinterWidth: ThermalPaperWidth;
  labelPresetId: LabelPresetId;
  labelPrinterTransport: LabelPrinterTransport;
  labelPrinterLanIp: string;
  lastInventoryScan: HardwareScanSnapshot | null;
  lastScannerTestStatus: string | null;
  lastLabelTestAt: number | null;
  lastLabelTestStatus: string | null;
}

export interface ScopedHardwareProfile {
  scopeKey: string;
  branchId: string;
  terminalId: string;
  updatedAt: number;
  cashier: CashierCounterHardwareProfile;
  inventory: InventoryStationHardwareProfile;
}

const HARDWARE_PROFILE_STORAGE_PREFIX = 'mbiteos_hw_profile_v2';
const HARDWARE_PROFILE_EVENT = 'mbiteos:hardware-profile-updated';

export function buildHardwareScopeKey(branchId?: string, terminalId?: string): string {
  const cleanBranch = (branchId || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'default';
  const cleanTerminal =
    (terminalId || 'counter-1').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'counter-1';
  return `${HARDWARE_PROFILE_STORAGE_PREFIX}:${cleanBranch}:${cleanTerminal}`;
}

export function createDefaultScopedHardwareProfile(
  branchId = 'default',
  terminalId = 'counter-1'
): ScopedHardwareProfile {
  const scopeKey = buildHardwareScopeKey(branchId, terminalId);
  return {
    scopeKey,
    branchId,
    terminalId,
    updatedAt: Date.now(),
    cashier: {
      paperWidth: '80mm',
      connectionMode: 'webusb',
      lanIpAddress: '192.168.1.100',
      lanPort: 9100,
      rj11ViaPrinter: true,
      autoPrintOnConfirm: true,
      drawerAutoOpenOnCashSplit: true,
      printDuplicateMerchantCopy: false,
      scannerMode: 'hid_wedge',
      f2FocusEnabled: true,
      lastTestPrintAt: null,
      lastTestPrintStatus: null,
      lastDrawerTestAt: null,
      lastDrawerTestStatus: null,
      lastScannerTestAt: null,
      lastScannerTestStatus: null,
      lastPosScan: null,
    },
    inventory: {
      receivingScannerMode: 'usb_hid',
      f2ShortcutEnabled: true,
      autoBindSerialOnReceive: true,
      labelPrinterWidth: '58mm',
      labelPresetId: 'thermal_40x30',
      labelPrinterTransport: 'usb',
      labelPrinterLanIp: '192.168.1.115',
      lastInventoryScan: null,
      lastScannerTestStatus: null,
      lastLabelTestAt: null,
      lastLabelTestStatus: null,
    },
  };
}

export function loadScopedHardwareProfile(
  branchId = 'default',
  terminalId = 'counter-1'
): ScopedHardwareProfile {
  const fallback = createDefaultScopedHardwareProfile(branchId, terminalId);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(fallback.scopeKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ScopedHardwareProfile>;
    return {
      ...fallback,
      ...parsed,
      scopeKey: fallback.scopeKey,
      branchId,
      terminalId,
      cashier: {
        ...fallback.cashier,
        ...(parsed.cashier || {}),
      },
      inventory: {
        ...fallback.inventory,
        ...(parsed.inventory || {}),
      },
    };
  } catch {
    return fallback;
  }
}

export function saveScopedHardwareProfile(profile: ScopedHardwareProfile): ScopedHardwareProfile {
  const next: ScopedHardwareProfile = {
    ...profile,
    scopeKey: buildHardwareScopeKey(profile.branchId, profile.terminalId),
    updatedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(next.scopeKey, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(HARDWARE_PROFILE_EVENT, { detail: { scopeKey: next.scopeKey } }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function shouldAutoOpenCashDrawerForPayment(params: {
  rj11ViaPrinter: boolean;
  drawerAutoOpenOnCashSplit: boolean;
  paymentMethod: string;
  depositPaymentMethod?: string;
}): boolean {
  if (!params.rj11ViaPrinter || !params.drawerAutoOpenOnCashSplit) {
    return false;
  }
  if (params.paymentMethod === 'cash' || params.paymentMethod === 'split') {
    return true;
  }
  if (params.paymentMethod === 'part_payment_credit' && params.depositPaymentMethod === 'cash') {
    return true;
  }
  return false;
}

export function formatPrinterTransportLabel(mode: PrinterConnectionMode, lanIp?: string): string {
  switch (mode) {
    case 'webusb':
      return 'USB';
    case 'ethernet_lan':
      return lanIp ? `LAN (${lanIp})` : 'Ethernet / LAN';
    case 'webbluetooth':
      return 'Bluetooth';
    case 'webserial':
      return 'Serial COM';
    case 'system_print':
      return 'System Print';
    default:
      return 'USB';
  }
}

export function formatScannerModeLabel(mode: ScannerInputMode | InventoryScannerMode): string {
  switch (mode) {
    case 'hid_wedge':
    case 'usb_hid':
      return 'USB HID';
    case 'wireless':
      return 'Wireless';
    case 'serial_bt':
      return 'Bluetooth SPP';
    case 'camera':
      return 'Camera';
    default:
      return 'USB HID';
  }
}

export function formatHardwareTimestamp(ts?: number | null): string {
  if (!ts || !Number.isFinite(ts)) return 'Not tested yet';
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return 'Tested';
  }
}

export function useScopedHardwareProfile(branchId?: string, terminalId?: string) {
  const effectiveBranch = branchId || 'default';
  const effectiveTerminal = terminalId || 'counter-1';
  const [profile, setProfile] = useState<ScopedHardwareProfile>(() =>
    loadScopedHardwareProfile(effectiveBranch, effectiveTerminal)
  );

  useEffect(() => {
    setProfile(loadScopedHardwareProfile(effectiveBranch, effectiveTerminal));
  }, [effectiveBranch, effectiveTerminal]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const expectedKey = buildHardwareScopeKey(effectiveBranch, effectiveTerminal);
    const handleSync = (evt: Event) => {
      const detail = (evt as CustomEvent<{ scopeKey?: string }>).detail;
      if (!detail?.scopeKey || detail.scopeKey === expectedKey) {
        setProfile(loadScopedHardwareProfile(effectiveBranch, effectiveTerminal));
      }
    };
    window.addEventListener(HARDWARE_PROFILE_EVENT, handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener(HARDWARE_PROFILE_EVENT, handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [effectiveBranch, effectiveTerminal]);

  const updateCashierHardware = useCallback(
    (partial: Partial<CashierCounterHardwareProfile>) => {
      const current = loadScopedHardwareProfile(effectiveBranch, effectiveTerminal);
      const saved = saveScopedHardwareProfile({
        ...current,
        cashier: {
          ...current.cashier,
          ...partial,
        },
      });
      setProfile(saved);
      return saved;
    },
    [effectiveBranch, effectiveTerminal]
  );

  const updateInventoryHardware = useCallback(
    (partial: Partial<InventoryStationHardwareProfile>) => {
      const current = loadScopedHardwareProfile(effectiveBranch, effectiveTerminal);
      const saved = saveScopedHardwareProfile({
        ...current,
        inventory: {
          ...current.inventory,
          ...partial,
        },
      });
      setProfile(saved);
      return saved;
    },
    [effectiveBranch, effectiveTerminal]
  );

  return {
    profile,
    updateCashierHardware,
    updateInventoryHardware,
  };
}
