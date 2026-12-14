import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateInternalSuperAdminLogin,
  authenticateFieldAgentCredentials,
  mapMerchantSubscriptionRow,
  computeSuperAdminPlatformOverview,
  PRIMARY_MASTER_OWNER_EMAIL,
  loadInternalTeamMembers,
  saveInternalTeamMembers,
  authenticateInternalTeamLogin,
  updateInternalTeamPassword,
  generateMasterRecoveryCode,
  saveMasterRecoveryCodeHash,
  verifyMasterRecoveryCode,
  canInternalRoleAccessTab,
  isAuthorizedTeamHqEmail,
  MASTER_SUPER_ADMIN_EMAIL,
  buildMasterSuperAdminRecord,
} from './superAdminCommandLogic';
import {
  INITIAL_SALES_AGENTS,
  INITIAL_AGENT_LEADS,
  INITIAL_AGENT_COMMISSIONS,
} from './salesAgentLogic';
import { TenantMerchant } from '../types/paysync';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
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

describe('Super Admin Login, Agent Auth & Consolidated Command Tower Logic', () => {
  it('strictly restricts /admin/login to primary owner, @mbiteos.com (and legacy @paysyncos.com) emails or whitelisted admin IDs', () => {
    const validPrimaryOwner = validateInternalSuperAdminLogin(PRIMARY_MASTER_OWNER_EMAIL);
    assert.equal(validPrimaryOwner.allowed, true);
    assert.equal(validPrimaryOwner.errorMessage, null);

    const validMbiteStaff = validateInternalSuperAdminLogin('admin@mbiteos.com');
    assert.equal(validMbiteStaff.allowed, true);
    assert.equal(validMbiteStaff.errorMessage, null);

    const validLegacyStaff = validateInternalSuperAdminLogin('admin@paysyncos.com');
    assert.equal(validLegacyStaff.allowed, true);

    const validWhitelistedId = validateInternalSuperAdminLogin(
      'custom@domain.com',
      'stf-internal-admin'
    );
    assert.equal(validWhitelistedId.allowed, true);

    const rejectedMerchant = validateInternalSuperAdminLogin(
      'accounts@ekomegasupermarket.ng'
    );
    assert.equal(rejectedMerchant.allowed, false);
    assert.ok(
      rejectedMerchant.errorMessage?.includes('@mbiteos.com')
    );
  });

  it('supports Team HQ bootstrap sign-in, first-login password update, recovery key hashing, and suspension blocking', async () => {
    const storage = createMemoryStorage();
    assert.equal(isAuthorizedTeamHqEmail('  D.InvestmentHub@gmail.com ', storage), true);
    assert.equal(isAuthorizedTeamHqEmail('merchant@outside.com', storage), false);

    // 1. Initial bootstrap login triggers requiresPasswordUpdate
    const initialAuth = await authenticateInternalTeamLogin({
      email: 'admin@mbiteos.com',
      password: 'MbiteMaster#2026',
      storageOverride: storage,
    });
    assert.equal(initialAuth.ok, true);
    if (initialAuth.ok) {
      assert.equal(initialAuth.requiresPasswordUpdate, true);
      assert.equal(initialAuth.member.role, 'super_admin');
    }

    // 2. First-login update retires bootstrap credential & sets custom private password
    const updated = await updateInternalTeamPassword({
      email: PRIMARY_MASTER_OWNER_EMAIL,
      newPassword: 'OwnerPrivateKey!99',
      clearMustChange: true,
      storageOverride: storage,
    });
    assert.equal(updated.ok, true);

    const oldBootAttempt = await authenticateInternalTeamLogin({
      email: PRIMARY_MASTER_OWNER_EMAIL,
      password: 'MbiteMaster#2026',
      storageOverride: storage,
    });
    assert.equal(oldBootAttempt.ok, false);

    const newOwnerLogin = await authenticateInternalTeamLogin({
      email: '  D.InvestmentHub@GMAIL.com ',
      password: 'OwnerPrivateKey!99',
      storageOverride: storage,
    });
    assert.equal(newOwnerLogin.ok, true);
    if (newOwnerLogin.ok) {
      assert.equal(newOwnerLogin.requiresPasswordUpdate, false);
    }

    // 3. Master Recovery Code is stored only as a salted hash and verifies case-insensitively
    const recoveryCode = generateMasterRecoveryCode();
    assert.match(recoveryCode, /^MBITE-HQ-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const storedHash = await saveMasterRecoveryCodeHash(recoveryCode, storage);
    assert.ok(storedHash.startsWith('sha256$'));
    assert.equal(await verifyMasterRecoveryCode(recoveryCode.toLowerCase(), storage), true);
    assert.equal(await verifyMasterRecoveryCode('MBITE-HQ-0000-0000', storage), false);

    // 4. Suspended internal team member is blocked from Team HQ login
    const roster = loadInternalTeamMembers(storage);
    saveInternalTeamMembers(
      roster.map((m) =>
        m.email === 'admin@mbiteos.com' ? { ...m, status: 'suspended' } : m
      ),
      storage
    );
    const suspendedAuth = await authenticateInternalTeamLogin({
      email: 'admin@mbiteos.com',
      password: 'MbiteMaster#2026',
      storageOverride: storage,
    });
    assert.equal(suspendedAuth.ok, false);
    if (!suspendedAuth.ok) {
      assert.ok(suspendedAuth.error.toLowerCase().includes('suspended'));
    }
  });

  it('enforces RBAC tab permissions across Super Admin, Operations, Onboarding, and Finance roles', () => {
    assert.equal(canInternalRoleAccessTab('super_admin', 'team_admin_access'), true);
    assert.equal(canInternalRoleAccessTab('super_admin', 'settings_diagnostics'), true);

    assert.equal(canInternalRoleAccessTab('operations_disputes', 'merchants'), true);
    assert.equal(canInternalRoleAccessTab('operations_disputes', 'support_tickets'), true);
    assert.equal(canInternalRoleAccessTab('operations_disputes', 'pricing_publisher'), false);
    assert.equal(canInternalRoleAccessTab('operations_disputes', 'team_admin_access'), false);

    assert.equal(canInternalRoleAccessTab('merchant_onboarding', 'commissions_payouts'), true);
    assert.equal(canInternalRoleAccessTab('merchant_onboarding', 'wallets_rails'), false);

    assert.equal(canInternalRoleAccessTab('finance_treasury', 'payment_queue'), true);
    assert.equal(canInternalRoleAccessTab('finance_treasury', 'wallets_rails'), true);
    assert.equal(canInternalRoleAccessTab('finance_treasury', 'team_admin_access'), false);
  });

  it('authenticates field sales agents by email, phone number, or referral code', () => {
    const byCode = authenticateFieldAgentCredentials(
      'agent-lekki-04',
      INITIAL_SALES_AGENTS
    );
    assert.ok(byCode);
    assert.equal(byCode?.referralCode, 'AGENT-LEKKI-04');

    const byEmail = authenticateFieldAgentCredentials(
      'amaka.nwosu@paysyncos.africa',
      INITIAL_SALES_AGENTS
    );
    assert.ok(byEmail);
    assert.equal(byEmail?.referralCode, 'AGENT-IKEJA-01');

    const unknown = authenticateFieldAgentCredentials(
      'nobody@unknown.com',
      INITIAL_SALES_AGENTS
    );
    assert.equal(unknown, null);
  });

  it('maps merchant stores to Lite, Pro, and Enterprise subscription rows and computes platform overview', () => {
    const sampleTenants: TenantMerchant[] = [
      {
        id: 't1',
        businessName: 'Lekki Fresh Mart',
        location: 'Lekki, Lagos',
        state: 'Lagos',
        ownerName: 'Chidi Obi',
        ownerPhone: '08030001111',
        subscriptionTier: 'Starter',
        terminalsCount: 2,
        monthlyGmv: 4500000,
        status: 'Active',
        joinedDate: 'Jan 2026',
        moniepointBound: true,
        opayBound: false,
      },
      {
        id: 't2',
        businessName: 'MedPlus Pharmacy Victoria Island',
        location: 'VI, Lagos',
        state: 'Lagos',
        ownerName: 'Dr. Chioma',
        ownerPhone: '08030002222',
        subscriptionTier: 'Growth',
        terminalsCount: 4,
        monthlyGmv: 12000000,
        status: 'Active',
        joinedDate: 'Feb 2026',
        moniepointBound: true,
        opayBound: true,
      },
    ];

    const row1 = mapMerchantSubscriptionRow(sampleTenants[0], 0);
    assert.equal(row1.tierDisplayName, 'Lite');
    assert.equal(row1.monthlyPriceNaira, 6500);
    assert.equal(row1.branchesCount, 1);

    const row2 = mapMerchantSubscriptionRow(sampleTenants[1], 1);
    assert.equal(row2.tierDisplayName, 'Pro');
    assert.equal(row2.monthlyPriceNaira, 15000);

    const overview = computeSuperAdminPlatformOverview({
      tenants: sampleTenants,
      agents: INITIAL_SALES_AGENTS,
      leads: INITIAL_AGENT_LEADS,
      commissions: INITIAL_AGENT_COMMISSIONS,
    });
    assert.ok(overview.totalMrrNaira > 6840000);
    assert.equal(overview.activeAgentsCount, INITIAL_SALES_AGENTS.length);
    assert.ok(overview.payableCommissionsNaira > 0);
  });

  it('authenticates Master Super Admin (superadmin@mbiteos.com), verifies recovery code 849205, and permits custom-domain Team HQ members', async () => {
    const storage = createMemoryStorage();
    const masterAuth = await authenticateInternalTeamLogin({
      email: '  SUPERADMIN@mbiteos.com ',
      password: 'MbiteHQ#2026Master!',
      storageOverride: storage,
    });
    assert.equal(masterAuth.ok, true);
    if (masterAuth.ok) {
      assert.equal(masterAuth.member.email, MASTER_SUPER_ADMIN_EMAIL);
      assert.equal(masterAuth.member.isMaster, true);
      assert.equal(masterAuth.requiresPasswordUpdate, false);
    }

    assert.equal(await verifyMasterRecoveryCode('849205', storage), true);

    const customTeamMember = {
      ...buildMasterSuperAdminRecord(),
      id: 'stf-team-custom',
      name: 'Partner Director',
      email: 'director@partnerfirm.io',
      role: 'operations_disputes' as const,
      isMaster: false,
    };

    const allowedCustom = validateInternalSuperAdminLogin(
      'director@partnerfirm.io',
      undefined,
      [customTeamMember]
    );
    assert.equal(allowedCustom.allowed, true);
    assert.equal(isAuthorizedTeamHqEmail('director@partnerfirm.io', storage, [customTeamMember]), true);
  });
});
