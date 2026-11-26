import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateInternalSuperAdminLogin,
  authenticateFieldAgentCredentials,
  mapMerchantSubscriptionRow,
  computeSuperAdminPlatformOverview,
} from './superAdminCommandLogic';
import {
  INITIAL_SALES_AGENTS,
  INITIAL_AGENT_LEADS,
  INITIAL_AGENT_COMMISSIONS,
} from './salesAgentLogic';
import { TenantMerchant } from '../types/paysync';

describe('Super Admin Login, Agent Auth & Consolidated Command Tower Logic', () => {
  it('strictly restricts /admin/login to @mbiteos.com (and legacy @paysyncos.com) emails or whitelisted admin IDs', () => {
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
});
