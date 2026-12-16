import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  REGISTERED_USERS_STORAGE_KEY,
  CURRENT_SESSION_STORAGE_KEY,
  normalizeAuthEmail,
  hashPasswordSalted,
  verifyPasswordSalted,
  loadRegisteredUsers,
  upsertRegisteredUser,
  saveCurrentAuthSession,
  loadCurrentAuthSession,
  clearCurrentAuthSession,
  generateSixDigitResetCode,
  storePendingResetCode,
  verifyPendingResetCode,
  consumePendingResetCode,
  authenticateCrossRoleCredentials,
  authenticateStaffPinCredentials,
  generateStaffPassword,
  updateRegisteredUserPassword,
  hashDeterministicAuthSecret,
  computeDeterministicSha256Hex,
  AUTH_FIXED_SALT,
  normalizeStoreCode,
  deriveBusinessStoreCode,
  type RegisteredAccountRecord,
} from './authPersistenceLogic';
import type { StaffMember } from '../types/paysync';

function createMockStorage(): Storage & { clearCalls: number } {
  const map = new Map<string, string>();
  return {
    clearCalls: 0,
    get length() {
      return map.size;
    },
    clear() {
      this.clearCalls += 1;
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('Auth persistence, cross-role matching, logout isolation & password reset', () => {
  it('normalizes email casing/whitespace and hashes passwords with random salts', async () => {
    assert.equal(normalizeAuthEmail('  Owner@MbiteStore.COM  '), 'owner@mbitestore.com');

    const h1 = await hashPasswordSalted('MySecret!234');
    const h2 = await hashPasswordSalted('MySecret!234');
    assert.ok(h1.startsWith('sha256$'));
    assert.notEqual(h1, h2);
    assert.equal(await verifyPasswordSalted('MySecret!234', h1), true);
    assert.equal(await verifyPasswordSalted('WrongPass!234', h1), false);
  });

  it('preserves mbite_registered_users on logout and never calls storage.clear()', async () => {
    const local = createMockStorage();
    const passwordHash = await hashPasswordSalted('CashierPass99');
    const now = new Date().toISOString();

    upsertRegisteredUser(
      {
        id: 'usr-1',
        fullName: 'Adaeze Obi',
        email: '  Adaeze@Shop.NG ',
        phone: '+2348011112222',
        role: 'owner',
        portalKind: 'merchant',
        passwordHash,
        emailVerified: true,
        authProvider: 'local',
        storeName: 'Adaeze Retail',
        createdAt: now,
        updatedAt: now,
      },
      local
    );

    saveCurrentAuthSession(
      {
        userId: 'usr-1',
        email: 'Adaeze@Shop.NG',
        fullName: 'Adaeze Obi',
        phone: '+2348011112222',
        role: 'owner',
        portalKind: 'merchant',
        loggedInAt: now,
      },
      local
    );

    assert.ok(loadCurrentAuthSession(local));

    clearCurrentAuthSession(local);

    assert.equal(local.clearCalls, 0);
    assert.equal(loadCurrentAuthSession(local), null);
    assert.equal(local.getItem(CURRENT_SESSION_STORAGE_KEY), null);
    assert.equal(local.getItem('mbite_standalone_auth_v2'), 'false');

    const preserved = loadRegisteredUsers(local);
    assert.equal(preserved.length, 1);
    assert.equal(preserved[0].email, 'adaeze@shop.ng');
    assert.ok(local.getItem(REGISTERED_USERS_STORAGE_KEY));

    // Re-login after logout using mixed-case email with spaces succeeds
    const relogin = await authenticateCrossRoleCredentials({
      identifier: '  ADAEZE@shop.ng ',
      password: 'CashierPass99',
      registeredUsers: preserved,
    });
    assert.equal(relogin.ok, true);
    if (relogin.ok) {
      assert.equal(relogin.account.email, 'adaeze@shop.ng');
      assert.equal(relogin.account.role, 'owner');
    }
  });

  it('matches cross-role accounts and returns distinct errors for unknown email, bad password, or pending verification', async () => {
    const local = createMockStorage();
    const now = new Date().toISOString();

    const agentHash = await hashPasswordSalted('AgentPass88');
    const vendorHash = await hashPasswordSalted('VendorPass77');
    const unverifiedHash = await hashPasswordSalted('PendingPass66');

    const records: RegisteredAccountRecord[] = [
      {
        id: 'agent-1',
        fullName: 'Tunde Field',
        email: 'tunde.agent@mbiteos.com',
        phone: '+2348090001111',
        role: 'sales_agent',
        portalKind: 'agent',
        referralCode: 'AGENT-LAG-01',
        agentId: 'ag-1',
        passwordHash: agentHash,
        emailVerified: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'vendor-1',
        fullName: 'Kemi Store',
        email: 'kemi@boutique.ng',
        phone: '+2348090002222',
        role: 'storefront_vendor',
        portalKind: 'storefront',
        storeSlug: 'kemi-boutique',
        storeName: 'Kemi Boutique',
        passwordHash: vendorHash,
        emailVerified: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'pending-1',
        fullName: 'Unverified User',
        email: 'pending@shop.com',
        phone: '+2348090003333',
        role: 'owner',
        portalKind: 'merchant',
        passwordHash: unverifiedHash,
        emailVerified: false,
        authProvider: 'supabase',
        createdAt: now,
        updatedAt: now,
      },
    ];

    records.forEach((r) => upsertRegisteredUser(r, local));
    const stored = loadRegisteredUsers(local);

    const agentLogin = await authenticateCrossRoleCredentials({
      identifier: 'TUNDE.AGENT@MBITEOS.COM',
      password: 'AgentPass88',
      registeredUsers: stored,
    });
    assert.equal(agentLogin.ok, true);
    if (agentLogin.ok) assert.equal(agentLogin.account.portalKind, 'agent');

    const vendorLogin = await authenticateCrossRoleCredentials({
      identifier: '  kemi@Boutique.ng ',
      password: 'VendorPass77',
      registeredUsers: stored,
    });
    assert.equal(vendorLogin.ok, true);
    if (vendorLogin.ok) assert.equal(vendorLogin.account.portalKind, 'storefront');

    const unknownRes = await authenticateCrossRoleCredentials({
      identifier: 'nobody@example.com',
      password: 'Password123',
      registeredUsers: stored,
    });
    assert.equal(unknownRes.ok, false);
    if (!unknownRes.ok) assert.equal(unknownRes.errorCode, 'USER_NOT_FOUND');

    const wrongPwRes = await authenticateCrossRoleCredentials({
      identifier: 'kemi@boutique.ng',
      password: 'WrongPassword',
      registeredUsers: stored,
    });
    assert.equal(wrongPwRes.ok, false);
    if (!wrongPwRes.ok) assert.equal(wrongPwRes.errorCode, 'INCORRECT_PASSWORD');

    const pendingRes = await authenticateCrossRoleCredentials({
      identifier: 'pending@shop.com',
      password: 'PendingPass66',
      registeredUsers: stored,
    });
    assert.equal(pendingRes.ok, false);
    if (!pendingRes.ok) assert.equal(pendingRes.errorCode, 'EMAIL_VERIFICATION_PENDING');
  });

  it('verifies 6-digit standalone reset codes, updates password hash, and allows immediate login', async () => {
    const local = createMockStorage();
    const session = createMockStorage();
    const now = new Date().toISOString();
    const oldHash = await hashPasswordSalted('OldPassword123');

    upsertRegisteredUser(
      {
        id: 'usr-reset-1',
        fullName: 'Chidi Nnadi',
        email: 'chidi@hardware.ng',
        phone: '+2348055556666',
        role: 'owner',
        portalKind: 'merchant',
        passwordHash: oldHash,
        emailVerified: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      },
      local
    );

    const code = generateSixDigitResetCode();
    assert.match(code, /^\d{6}$/);
    storePendingResetCode('  CHIDI@Hardware.NG ', code, 60_000, session);

    const badCodeCheck = verifyPendingResetCode('chidi@hardware.ng', '000000', session);
    if (code !== '000000') {
      assert.equal(badCodeCheck.valid, false);
    }

    const validCodeCheck = verifyPendingResetCode('CHIDI@HARDWARE.NG', code, session);
    assert.equal(validCodeCheck.valid, true);

    const updated = await updateRegisteredUserPassword({
      emailOrIdentifier: '  CHIDI@hardware.ng ',
      newPassword: 'BrandNewPassword!9',
      storageOverride: local,
    });
    assert.equal(updated.ok, true);
    assert.equal(updated.updatedCount, 1);

    consumePendingResetCode('chidi@hardware.ng', session);
    assert.equal(verifyPendingResetCode('chidi@hardware.ng', code, session).valid, false);

    const storedAfterReset = loadRegisteredUsers(local);
    const oldPassLogin = await authenticateCrossRoleCredentials({
      identifier: 'chidi@hardware.ng',
      password: 'OldPassword123',
      registeredUsers: storedAfterReset,
    });
    assert.equal(oldPassLogin.ok, false);
    if (!oldPassLogin.ok) assert.equal(oldPassLogin.errorCode, 'INCORRECT_PASSWORD');

    const newPassLogin = await authenticateCrossRoleCredentials({
      identifier: '  CHIDI@hardware.ng ',
      password: 'BrandNewPassword!9',
      registeredUsers: storedAfterReset,
    });
    assert.equal(newPassLogin.ok, true);
  });

  it('generates strong staff passwords, validates Quick Counter PIN login with branch scope, and blocks suspended staff', async () => {
    const generated = generateStaffPassword();
    assert.ok(generated.startsWith('Mbite#'));
    assert.ok(generated.length >= 12);

    const hashedPin = await hashPasswordSalted('4821');
    const staffList: StaffMember[] = [
      {
        id: 'stf-cashier-1',
        name: 'Grace Okafor',
        role: 'cashier',
        branchId: 'ikeja',
        phone: '08031112222',
        email: 'grace@store.ng',
        pin: '',
        pinHash: hashedPin,
        status: 'active',
        lastActive: 'Now',
      },
      {
        id: 'stf-susp-2',
        name: 'Suspended Cashier',
        role: 'cashier',
        branchId: 'ikeja',
        phone: '08039998888',
        email: 'suspended@store.ng',
        pin: '',
        pinHash: await hashPasswordSalted('9999'),
        status: 'suspended',
        lastActive: 'Yesterday',
      },
    ];

    const pinOk = await authenticateStaffPinCredentials({
      identifier: '  GRACE@STORE.NG ',
      pin: '4821',
      branchId: 'ikeja',
      staffMembers: staffList,
    });
    assert.equal(pinOk.ok, true);
    if (pinOk.ok) {
      assert.equal(pinOk.staff.id, 'stf-cashier-1');
    }

    const wrongBranch = await authenticateStaffPinCredentials({
      identifier: 'grace@store.ng',
      pin: '4821',
      branchId: 'alaba',
      staffMembers: staffList,
    });
    assert.equal(wrongBranch.ok, false);
    if (!wrongBranch.ok) assert.equal(wrongBranch.errorCode, 'WRONG_BRANCH');

    const wrongPin = await authenticateStaffPinCredentials({
      identifier: 'grace@store.ng',
      pin: '0000',
      branchId: 'all',
      staffMembers: staffList,
    });
    assert.equal(wrongPin.ok, false);
    if (!wrongPin.ok) assert.equal(wrongPin.errorCode, 'INCORRECT_PASSWORD');

    const suspendedPin = await authenticateStaffPinCredentials({
      identifier: 'suspended@store.ng',
      pin: '9999',
      branchId: 'ikeja',
      staffMembers: staffList,
    });
    assert.equal(suspendedPin.ok, false);
    if (!suspendedPin.ok) assert.equal(suspendedPin.errorCode, 'ACCOUNT_SUSPENDED');

    // Also block suspended staff on email/password login
    const local = createMockStorage();
    const cashierHash = await hashPasswordSalted(generated);
    const now = new Date().toISOString();
    upsertRegisteredUser(
      {
        id: 'stf-susp-2',
        fullName: 'Suspended Cashier',
        email: 'suspended@store.ng',
        phone: '08039998888',
        role: 'cashier',
        portalKind: 'merchant',
        passwordHash: cashierHash,
        emailVerified: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      },
      local
    );
    const suspendedPassLogin = await authenticateCrossRoleCredentials({
      identifier: 'suspended@store.ng',
      password: generated,
      registeredUsers: loadRegisteredUsers(local),
      staffMembers: staffList,
    });
    assert.equal(suspendedPassLogin.ok, false);
    if (!suspendedPassLogin.ok) {
      assert.equal(suspendedPassLogin.errorCode, 'ACCOUNT_SUSPENDED');
    }
  });

  it('produces identical deterministic SHA-256 hashes across devices and normalizes business store codes', async () => {
    const hashA = await hashDeterministicAuthSecret('CashierPass#1');
    const hashB = await hashDeterministicAuthSecret('CashierPass#1');
    assert.equal(hashA, hashB);
    assert.ok(hashA.startsWith('sha256$mbite_auth_v1$'));
    assert.equal(await verifyPasswordSalted('CashierPass#1', hashA), true);
    assert.equal(await verifyPasswordSalted('WrongPass#1', hashA), false);

    assert.equal(normalizeStoreCode('  lagos-hub 01 '), 'LAGOS-HUB01');
    const code1 = deriveBusinessStoreCode({ id: 'biz-17345', name: 'Eko Mega Supermarket' });
    const code2 = deriveBusinessStoreCode({ id: 'biz-17345', name: 'Eko Mega Supermarket' });
    assert.equal(code1, code2);
    assert.ok(code1.length >= 6);
  });

  it('derives deterministic cloud auth keys and authenticates owners, cashiers, and agents across tabs', async () => {
    const emailRaw = '  NewOwner@MultiDeviceStore.NG ';
    const normalized = normalizeAuthEmail(emailRaw);
    const key1 = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:owner:${normalized}`);
    const key2 = await computeDeterministicSha256Hex(`${AUTH_FIXED_SALT}:owner:newowner@multidevicestore.ng`);
    assert.equal(key1, key2);
    assert.equal(key1.length, 64);

    const ownerHash = await hashDeterministicAuthSecret('OwnerPass#2026');
    const cashierHash = await hashDeterministicAuthSecret('CashierPass#2026');
    const agentHash = await hashDeterministicAuthSecret('AgentPass#2026');
    const now = new Date().toISOString();

    const accounts: RegisteredAccountRecord[] = [
      {
        id: 'stf-owner-100',
        fullName: 'Emeka Founder',
        email: normalized,
        phone: '+2348012345678',
        role: 'owner',
        portalKind: 'merchant',
        passwordHash: ownerHash,
        emailVerified: true,
        authProvider: 'local',
        businessId: 'biz-eko-100',
        branchId: 'br-main-100',
        storeName: 'Eko Superstore',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'stf-cashier-200',
        fullName: 'Bola Cashier',
        email: 'bola.cashier@multidevicestore.ng',
        phone: '+2348087654321',
        role: 'cashier',
        portalKind: 'merchant',
        passwordHash: cashierHash,
        emailVerified: true,
        authProvider: 'local',
        businessId: 'biz-eko-100',
        branchId: 'br-main-100',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'agent-usr-300',
        fullName: 'Musa Field',
        email: 'musa.agent@mbiteos.com',
        phone: '+2348099990000',
        role: 'sales_agent',
        portalKind: 'agent',
        agentId: 'agent-300',
        referralCode: 'MUSA2026',
        passwordHash: agentHash,
        emailVerified: true,
        authProvider: 'local',
        createdAt: now,
        updatedAt: now,
      },
    ];

    const ownerSignIn = await authenticateCrossRoleCredentials({
      identifier: '  NEWOWNER@MULTIDEVICESTORE.NG ',
      password: 'OwnerPass#2026',
      registeredUsers: accounts,
    });
    assert.equal(ownerSignIn.ok, true);
    if (ownerSignIn.ok) {
      assert.equal(ownerSignIn.account.role, 'owner');
      assert.equal(ownerSignIn.account.businessId, 'biz-eko-100');
      assert.equal(ownerSignIn.account.branchId, 'br-main-100');
    }

    const cashierSignIn = await authenticateCrossRoleCredentials({
      identifier: 'BOLA.CASHIER@multidevicestore.ng',
      password: 'CashierPass#2026',
      registeredUsers: accounts,
    });
    assert.equal(cashierSignIn.ok, true);
    if (cashierSignIn.ok) {
      assert.equal(cashierSignIn.account.role, 'cashier');
      assert.equal(cashierSignIn.account.portalKind, 'merchant');
    }

    const agentByCode = await authenticateCrossRoleCredentials({
      identifier: 'musa2026',
      password: 'AgentPass#2026',
      registeredUsers: accounts,
    });
    assert.equal(agentByCode.ok, true);
    if (agentByCode.ok) {
      assert.equal(agentByCode.account.role, 'sales_agent');
      assert.equal(agentByCode.account.portalKind, 'agent');
    }
  });

  it('derives deterministic Postgres UUIDs and validates Supabase URL vs stale app origin', async () => {
    const { deriveDeterministicUuid, isUuidString } = await import('./authPersistenceLogic');
    const { isValidSupabaseApiUrl } = await import('../lib/supabase');
    const { sanitizeRowForSupabaseTable } = await import('../services/serverCloudProxy');

    const u1 = await deriveDeterministicUuid('app_user:test@mbiteos.com');
    const u2 = await deriveDeterministicUuid('app_user:test@mbiteos.com');
    assert.equal(u1, u2);
    assert.equal(isUuidString(u1), true);
    assert.equal(isUuidString('adm_superadmin_123'), false);

    assert.equal(isValidSupabaseApiUrl('https://vbttpebfcpsetwoxrahx.supabase.co'), true);
    assert.equal(isValidSupabaseApiUrl('https://pos-nnamdi-bravo.vercel.app'), false);
    assert.equal(isValidSupabaseApiUrl(''), false);

    const sanitizedProduct = await sanitizeRowForSupabaseTable('products', {
      id: 'prod-101',
      businessId: 'biz_test',
      name: 'Golden Morn 500g',
      sku: 'GM-500',
      retailPrice: 1200,
      stock: 15,
      raw_product: { shouldNotLeak: true },
    });
    assert.equal(sanitizedProduct.barcode, 'GM-500');
    assert.equal('raw_product' in sanitizedProduct, false);
    assert.equal(sanitizedProduct.stock_qty, 15);

    const sanitizedLedger = await sanitizeRowForSupabaseTable('stock_ledger', {
      id: 'ledger_non_uuid_999',
      business_id: 'biz_test',
      product_id: 'prod-101',
      delta_qty: 5,
      before_qty: 10,
      after_qty: 15,
      reason: 'Restock',
      sku: 'GM-500',
      actor_name: 'Owner',
    });
    assert.equal(isUuidString(String(sanitizedLedger.id)), true);
    assert.equal('sku' in sanitizedLedger, false);
    assert.equal('actor_name' in sanitizedLedger, false);
  });
});
