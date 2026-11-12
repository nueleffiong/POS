import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractReferralCodeFromUrl,
  formatAgentSignupLink,
  calculateAgentCommission,
  computeAgentPortalMetrics,
  approveAndMarkCommissionsPaid,
  INITIAL_AGENT_LEADS,
  INITIAL_AGENT_COMMISSIONS,
} from './salesAgentLogic';

describe('Sales Agent & Referral Partner Portal Logic', () => {
  it('extracts and normalizes ?ref=CODE query parameters accurately', () => {
    assert.equal(extractReferralCodeFromUrl('?ref=agent-lekki-04'), 'AGENT-LEKKI-04');
    assert.equal(extractReferralCodeFromUrl('utm_source=wa&ref=AGENT-IKEJA-01'), 'AGENT-IKEJA-01');
    assert.equal(extractReferralCodeFromUrl('?foo=bar'), null);
  });

  it('formats shareable WhatsApp signup link with referral parameter', () => {
    assert.equal(
      formatAgentSignupLink('AGENT-LEKKI-04'),
      'https://paysyncos.com/register?ref=AGENT-LEKKI-04'
    );
  });

  it('calculates 50% Month 1 SaaS and CSV Setup commissions with pending_7day_hold status', () => {
    // Pro Plan ₦15,000 -> 50% = ₦7,500
    const proComm = calculateAgentCommission({
      grossAmount: 15000,
      revenueType: 'month_1_saas',
      agentTier: 'closer',
    });
    assert.equal(proComm.commissionPercentage, 50);
    assert.equal(proComm.commissionEarned, 7500);
    assert.equal(proComm.payoutStatus, 'pending_7day_hold');

    // Lite Plan ₦6,500 -> 50% = ₦3,250
    const liteComm = calculateAgentCommission({
      grossAmount: 6500,
      revenueType: 'month_1_saas',
      agentTier: 'scout',
    });
    assert.equal(liteComm.commissionEarned, 3250);

    // White-Glove CSV Setup ₦20,000 -> 50% = ₦10,000
    const csvComm = calculateAgentCommission({
      grossAmount: 20000,
      revenueType: 'csv_setup_fee',
      agentTier: 'closer',
    });
    assert.equal(csvComm.commissionEarned, 10000);
  });

  it('computes agent portal KPI metrics for Total Earnings, Pending Commissions, and Converted Stores', () => {
    const lekkiAgentId = '77777777-7777-4777-8777-777777777701';
    const metrics = computeAgentPortalMetrics(
      lekkiAgentId,
      INITIAL_AGENT_LEADS,
      INITIAL_AGENT_COMMISSIONS
    );

    // 7500 (paid_out) + 10000 (approved_ready) + 3250 (pending_7day_hold) = 20750
    assert.equal(metrics.totalEarningsNaira, 20750);
    assert.equal(metrics.paidOutNaira, 7500);
    assert.equal(metrics.pendingCommissionsNaira, 13250);
    assert.equal(metrics.convertedStoresCount, 2);
    assert.ok(metrics.sevenDayRetentionRatePercent >= 90);
  });

  it('approves and marks pending/ready commissions as paid_out in batch', () => {
    const updated = approveAndMarkCommissionsPaid(
      INITIAL_AGENT_COMMISSIONS,
      ['99999999-9999-4999-8999-999999999902', '99999999-9999-4999-8999-999999999903'],
      '2026-11-11T12:00:00.000Z'
    );
    const c2 = updated.find((c) => c.id === '99999999-9999-4999-8999-999999999902');
    const c3 = updated.find((c) => c.id === '99999999-9999-4999-8999-999999999903');
    assert.equal(c2?.payoutStatus, 'paid_out');
    assert.equal(c3?.payoutStatus, 'paid_out');
    assert.equal(c2?.paidAt, '2026-11-11T12:00:00.000Z');
  });
});
