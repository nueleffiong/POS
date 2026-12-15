import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HID_BURST_THRESHOLD_MS,
  canUseCameraScannerForViewport,
  isMobilePhoneDevice,
} from './deviceScannerLogic';
import {
  BRUTE_FORCE_LOCKOUT_DURATION_MS,
  FIRESTORE_SECURITY_RULES_TEMPLATE,
  MAX_FAILED_AUTH_ATTEMPTS,
  SUPABASE_RLS_SQL_TEMPLATE,
  buildLockoutKey,
  clearAuthLockout,
  getAuthLockoutStatus,
  hashSaltedPin,
  idleLockSettingToMs,
  isSaltedPinHash,
  recordFailedAuthAttempt,
  sanitizeStaffMemberForStorage,
  stripPlaintextPinsSync,
  verifySaltedSecret,
} from './securityHardeningLogic';
import {
  clearOfflineVaultAndQueue,
  detectCloudBackendProvider,
  hydrateWorkspaceCache,
  recordEntityMutation,
  sanitizeCloudId,
  stockAdjustmentToLedgerRecord,
  toPersistedProductDoc,
} from '../services/inventoryRepository';
import { getSupabaseEnvDiagnostics } from '../lib/supabase';
import type { Product, StaffMember, StockAdjustment } from '../types/paysync';

describe('Device-Locked Barcode Scanner Logic', () => {
  it('enforces 50ms HID burst threshold and allows camera strictly on mobile phones < 768px', () => {
    assert.equal(HID_BURST_THRESHOLD_MS, 50);

    // Desktop Windows/macOS always false regardless of viewport
    assert.equal(
      isMobilePhoneDevice(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0',
        1280
      ),
      false
    );
    assert.equal(
      isMobilePhoneDevice(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        500
      ),
      false
    );

    // iPad / Tablets always false
    assert.equal(
      isMobilePhoneDevice(
        'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
        768
      ),
      false
    );
    assert.equal(
      isMobilePhoneDevice(
        'Mozilla/5.0 (Linux; Android 13; SM-X710 Tablet) AppleWebKit/537.36',
        900
      ),
      false
    );

    // Mobile phones with < 768px viewport -> true
    assert.equal(
      canUseCameraScannerForViewport(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15',
        390
      ),
      true
    );
    assert.equal(
      canUseCameraScannerForViewport(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
        412
      ),
      true
    );

    // Mobile phone UA on wide desktop/tablet viewport >= 768px -> false
    assert.equal(
      canUseCameraScannerForViewport(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15',
        820
      ),
      false
    );
  });
});

describe('Security Hardening: Salted PINs, Brute-Force Lockout, Idle Lock & Rules', () => {
  it('hashes PINs with business-scoped salts and strips all plaintext PINs before storage', async () => {
    const hash1 = await hashSaltedPin('4821', 'biz-ikeja');
    const hash2 = await hashSaltedPin('4821', 'biz-ikeja');

    assert.equal(isSaltedPinHash(hash1), true);
    assert.notEqual(hash1, hash2);
    assert.equal(hash1.startsWith('sha256$biz-ikeja:'), true);

    assert.equal(await verifySaltedSecret('4821', hash1), true);
    assert.equal(await verifySaltedSecret('9999', hash1), false);

    const rawStaff: StaffMember = {
      id: 'stf-1',
      businessId: 'biz-ikeja',
      name: 'Adaeze Supervisor',
      role: 'supervisor',
      branchId: 'ikeja',
      phone: '08030001111',
      email: 'adaeze@store.ng',
      pin: '4821',
      overridePin: '7744',
      status: 'active',
      lastActive: 'Now',
    };

    const sanitized = await sanitizeStaffMemberForStorage(rawStaff, 'biz-ikeja');
    assert.equal(sanitized.pin, '');
    assert.equal(sanitized.overridePin, undefined);
    assert.equal(isSaltedPinHash(sanitized.pinHash), true);
    assert.equal(isSaltedPinHash(sanitized.overridePinHash), true);
    assert.equal(await verifySaltedSecret('4821', sanitized.pinHash), true);
    assert.equal(await verifySaltedSecret('7744', sanitized.overridePinHash), true);

    const stripped = stripPlaintextPinsSync({ ...rawStaff, pinHash: sanitized.pinHash });
    assert.equal(stripped.pin, '');
    assert.equal(stripped.overridePin, undefined);
    assert.equal(stripped.pinHash, sanitized.pinHash);
  });

  it('locks authentication after 5 consecutive failures for 5 minutes and auto-expires', () => {
    const scopeKey = buildLockoutKey('supervisor_pin', 'test-terminal-1');
    clearAuthLockout(scopeKey);
    const startMs = 1_700_000_000_000;

    for (let i = 1; i < MAX_FAILED_AUTH_ATTEMPTS; i++) {
      const res = recordFailedAuthAttempt(scopeKey, startMs + i * 1000);
      assert.equal(res.locked, false);
      assert.equal(res.failedAttempts, i);
      assert.equal(res.remainingAttempts, MAX_FAILED_AUTH_ATTEMPTS - i);
    }

    const fifth = recordFailedAuthAttempt(scopeKey, startMs + 5000);
    assert.equal(fifth.locked, true);
    assert.equal(fifth.remainingAttempts, 0);
    assert.equal(fifth.remainingMs, BRUTE_FORCE_LOCKOUT_DURATION_MS);

    const activeCheck = getAuthLockoutStatus(scopeKey, startMs + 60_000);
    assert.equal(activeCheck.locked, true);
    assert.ok(activeCheck.remainingMs > 0);

    const expiredCheck = getAuthLockoutStatus(
      scopeKey,
      startMs + 5000 + BRUTE_FORCE_LOCKOUT_DURATION_MS + 10
    );
    assert.equal(expiredCheck.locked, false);
    assert.equal(expiredCheck.failedAttempts, 0);
  });

  it('resolves idle lock timeouts and provides Firestore & Supabase security templates', () => {
    assert.equal(idleLockSettingToMs('off'), null);
    assert.equal(idleLockSettingToMs('5m'), 300_000);
    assert.equal(idleLockSettingToMs('15m'), 900_000);
    assert.equal(idleLockSettingToMs('30m'), 1_800_000);
    assert.ok(FIRESTORE_SECURITY_RULES_TEMPLATE.includes('allow update, delete: if false;'));
    assert.ok(SUPABASE_RLS_SQL_TEMPLATE.includes('ENABLE ROW LEVEL SECURITY'));
  });
});

describe('Offline-First Product Cache & Sync Queue Repository', () => {
  it('persists products, serials, and stock ledger entries and hydrates cleanly', async () => {
    await clearOfflineVaultAndQueue();

    const sampleProduct: Product = {
      id: 'prod-samsung-a55',
      businessId: 'biz-lagos-1',
      branchId: 'ikeja',
      sku: 'SAM-A55-256',
      barcode: '8806095551234',
      name: 'Samsung Galaxy A55 5G 256GB',
      category: 'Phones & Gadgets',
      costPrice: 410000,
      sellingPrice: 465000,
      price: 465000,
      wholesalePrice: 448000,
      stock: 4,
      reorderLevel: 2,
      unit: 'Unit',
      unitsPerBulk: 5,
      expiryDate: '',
      requiresSerialTracking: true,
      deviceUnits: [
        { id: 'u1', imei: '358801120001001', status: 'available' },
        { id: 'u2', imei: '358801120001002', status: 'sold' },
      ],
    };

    const doc = toPersistedProductDoc(sampleProduct, 'biz-lagos-1', 'ikeja');
    assert.deepEqual(doc.serials, ['358801120001001']);
    assert.equal(doc.cartonSize, 5);
    assert.equal(doc.stockQty, 4);

    const adj: StockAdjustment = {
      id: 'adj-901',
      productId: sampleProduct.id,
      productName: sampleProduct.name,
      quantityAdjusted: -1,
      reason: 'Inventory Count Correction',
      timestamp: Date.now(),
      loggedBy: 'Adaeze Supervisor',
      previousStock: 5,
      newStock: 4,
    };

    const ledgerDoc = stockAdjustmentToLedgerRecord(adj, {
      businessId: 'biz-lagos-1',
      branchId: 'ikeja',
      sku: sampleProduct.sku,
    });
    assert.equal(ledgerDoc.deltaQty, -1);
    assert.equal(ledgerDoc.beforeQty, 5);
    assert.equal(ledgerDoc.afterQty, 4);
    assert.equal(ledgerDoc.sku, 'SAM-A55-256');

    const mutRes = await recordEntityMutation({
      collection: 'products',
      docId: sampleProduct.id,
      businessId: 'biz-lagos-1',
      branchId: 'ikeja',
      payload: doc as unknown as Record<string, unknown>,
    });
    assert.equal(typeof mutRes.syncedImmediately, 'boolean');
    assert.ok(mutRes.syncedImmediately || mutRes.pendingCount >= 1);

    const hydrated = await hydrateWorkspaceCache('biz-lagos-1');
    assert.ok(hydrated.products.length >= 1);
    assert.equal(hydrated.products[0].id, 'prod-samsung-a55');
    assert.equal(hydrated.pendingQueueCount, mutRes.pendingCount);

    await clearOfflineVaultAndQueue();
  });

  it('detects cloud backend provider, sanitizes cloud IDs, and reports safe env diagnostics', () => {
    assert.equal(sanitizeCloudId('biz/my store#1'), 'biz_my_store_1');
    assert.equal(sanitizeCloudId('   '), 'doc');

    const envDiag = getSupabaseEnvDiagnostics();
    assert.equal(typeof envDiag.urlLoaded, 'boolean');
    assert.equal(typeof envDiag.anonKeyLoaded, 'boolean');
    assert.equal(typeof envDiag.configured, 'boolean');

    const detected = detectCloudBackendProvider();
    assert.ok(
      detected.provider === 'supabase_postgres' ||
        detected.provider === 'firebase_firestore' ||
        detected.provider === 'indexeddb_local'
    );
    assert.ok(detected.providerLabel.length > 0);
  });
});
