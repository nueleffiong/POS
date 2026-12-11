import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHardwareScopeKey,
  createDefaultScopedHardwareProfile,
  loadScopedHardwareProfile,
  saveScopedHardwareProfile,
  shouldAutoOpenCashDrawerForPayment,
  formatPrinterTransportLabel,
  formatScannerModeLabel,
  formatHardwareTimestamp,
} from './hardwareProfileLogic';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

test('buildHardwareScopeKey normalizes branch and terminal into isolated keys', () => {
  assert.equal(
    buildHardwareScopeKey('Ikeja Branch', 'POS-Term #1'),
    'mbiteos_hw_profile_v2:ikeja_branch:pos-term__1'
  );
  assert.equal(buildHardwareScopeKey(), 'mbiteos_hw_profile_v2:default:counter-1');
});

test('saveScopedHardwareProfile and loadScopedHardwareProfile isolate branches and terminals', () => {
  const memoryStorage = createMemoryStorage();
  const dispatched: string[] = [];
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    localStorage: memoryStorage,
    dispatchEvent: (evt: { detail?: { scopeKey?: string } }) => {
      dispatched.push(evt?.detail?.scopeKey || '');
      return true;
    },
  };
  (globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class {
    type: string;
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      this.type = type;
      this.detail = init?.detail;
    }
  };

  try {
    const ikejaCounter1 = createDefaultScopedHardwareProfile('ikeja', 'counter-1');
    ikejaCounter1.cashier.paperWidth = '58mm';
    ikejaCounter1.cashier.connectionMode = 'ethernet_lan';
    ikejaCounter1.cashier.lanIpAddress = '192.168.10.45';
    ikejaCounter1.inventory.labelPresetId = 'thermal_58mm';
    saveScopedHardwareProfile(ikejaCounter1);

    const uyoCounter2 = createDefaultScopedHardwareProfile('uyo', 'counter-2');
    uyoCounter2.cashier.paperWidth = '80mm';
    uyoCounter2.cashier.connectionMode = 'webusb';
    saveScopedHardwareProfile(uyoCounter2);

    const loadedIkeja = loadScopedHardwareProfile('ikeja', 'counter-1');
    const loadedUyo = loadScopedHardwareProfile('uyo', 'counter-2');

    assert.equal(loadedIkeja.cashier.paperWidth, '58mm');
    assert.equal(loadedIkeja.cashier.connectionMode, 'ethernet_lan');
    assert.equal(loadedIkeja.cashier.lanIpAddress, '192.168.10.45');
    assert.equal(loadedIkeja.inventory.labelPresetId, 'thermal_58mm');

    assert.equal(loadedUyo.cashier.paperWidth, '80mm');
    assert.equal(loadedUyo.cashier.connectionMode, 'webusb');
    assert.equal(dispatched.length, 2);
  } finally {
    delete (globalThis as unknown as { window?: unknown }).window;
  }
});

test('shouldAutoOpenCashDrawerForPayment enforces RJ-11 and Cash/Split rules', () => {
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: true,
      drawerAutoOpenOnCashSplit: true,
      paymentMethod: 'cash',
    }),
    true
  );
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: true,
      drawerAutoOpenOnCashSplit: true,
      paymentMethod: 'split',
    }),
    true
  );
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: true,
      drawerAutoOpenOnCashSplit: true,
      paymentMethod: 'part_payment_credit',
      depositPaymentMethod: 'cash',
    }),
    true
  );
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: true,
      drawerAutoOpenOnCashSplit: true,
      paymentMethod: 'transfer',
    }),
    false
  );
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: false,
      drawerAutoOpenOnCashSplit: true,
      paymentMethod: 'cash',
    }),
    false
  );
  assert.equal(
    shouldAutoOpenCashDrawerForPayment({
      rj11ViaPrinter: true,
      drawerAutoOpenOnCashSplit: false,
      paymentMethod: 'split',
    }),
    false
  );
});

test('transport, scanner mode, and timestamp formatters return clean labels', () => {
  assert.equal(formatPrinterTransportLabel('webusb'), 'USB');
  assert.equal(formatPrinterTransportLabel('ethernet_lan', '192.168.1.99'), 'LAN (192.168.1.99)');
  assert.equal(formatPrinterTransportLabel('webbluetooth'), 'Bluetooth');
  assert.equal(formatScannerModeLabel('hid_wedge'), 'USB HID');
  assert.equal(formatScannerModeLabel('wireless'), 'Wireless');
  assert.equal(formatScannerModeLabel('camera'), 'Camera');
  assert.equal(formatHardwareTimestamp(null), 'Not tested yet');
  assert.notEqual(formatHardwareTimestamp(Date.now()), 'Not tested yet');
});
