import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MBITE_DNS_A_RECORD,
  MBITE_DNS_CNAME_RECORD,
  connectCustomDomain,
  verifyCustomDomainDnsAndProvisionSsl,
  validateCustomDomain,
  INITIAL_MBITE_TEAM_MEMBERS,
  inviteMbiteTeamMember,
  updateMbiteTeamMemberRole,
  revokeMbiteTeamMemberAccess,
  canRoleAccessMbiteTab,
  canRoleTriggerWalletWithdrawal,
  INITIAL_MBITE_PAYOUT_CONFIG,
  INITIAL_MBITE_PAYOUT_REQUESTS,
  buildDefaultPayoutDestination,
  computeVendorEscrowWalletSummary,
  createVendorWithdrawalRequest,
  approveMerchantPayoutRequest,
  rejectMerchantPayoutRequest,
} from './mbiteGrowthWalletLogic';
import {
  INITIAL_STANDALONE_VENDORS,
  INITIAL_STANDALONE_ORDERS,
} from './standaloneMbiteLogic';

test('Mbite Custom Domains, Team RBAC, Escrow Wallet & Super Admin Payout Approvals', async (t) => {
  await t.test('validates, connects custom domain, and verifies DNS + provisions SSL', () => {
    const bad = validateCustomDomain('https://mbite.store/zara-luxe-lagos');
    assert.equal(bad.valid, false);

    const invalidHost = validateCustomDomain('not a domain');
    assert.equal(invalidHost.valid, false);

    const connected = connectCustomDomain('https://Shop.ZaraLuxe.com/');
    assert.equal(connected.success, true);
    assert.equal(connected.config?.domain, 'shop.zaraluxe.com');
    assert.equal(connected.config?.status, 'pending_dns');
    assert.equal(connected.config?.dnsARecord, MBITE_DNS_A_RECORD);
    assert.equal(connected.config?.dnsCnameRecord, MBITE_DNS_CNAME_RECORD);

    const verified = verifyCustomDomainDnsAndProvisionSsl(connected.config!);
    assert.equal(verified.success, true);
    assert.equal(verified.config.status, 'ssl_live');
    assert.ok(verified.config.sslIssuedAt);
  });

  await t.test('invites team members, changes roles, revokes access, and enforces RBAC guards', () => {
    const inviteRes = inviteMbiteTeamMember(INITIAL_MBITE_TEAM_MEMBERS, {
      vendorSlug: 'zara-luxe-lagos',
      name: 'Tunde Balogun',
      contact: 'tunde@zaraluxelagos.ng',
      role: 'admin_manager',
    });
    assert.equal(inviteRes.success, true);
    assert.equal(inviteRes.member?.status, 'Invite Pending');
    assert.equal(inviteRes.member?.role, 'admin_manager');

    // Duplicate email/contact rejected
    const dupRes = inviteMbiteTeamMember(inviteRes.members, {
      vendorSlug: 'zara-luxe-lagos',
      name: 'Tunde Duplicate',
      contact: 'TUNDE@zaraluxelagos.ng',
      role: 'fulfillment_support',
    });
    assert.equal(dupRes.success, false);

    // Role change
    const updated = updateMbiteTeamMemberRole(
      inviteRes.members,
      inviteRes.member!.id,
      'fulfillment_support'
    );
    assert.equal(
      updated.find((m) => m.id === inviteRes.member!.id)?.role,
      'fulfillment_support'
    );

    // Revoke access (cannot revoke owner)
    const afterRevoke = revokeMbiteTeamMemberAccess(updated, inviteRes.member!.id);
    assert.equal(afterRevoke.some((m) => m.id === inviteRes.member!.id), false);
    const ownerSafe = revokeMbiteTeamMemberAccess(afterRevoke, 'tm-zara-owner');
    assert.equal(ownerSafe.some((m) => m.id === 'tm-zara-owner'), true);

    // RBAC checks
    assert.equal(canRoleTriggerWalletWithdrawal('owner'), true);
    assert.equal(canRoleTriggerWalletWithdrawal('admin_manager'), false);
    assert.equal(canRoleTriggerWalletWithdrawal('fulfillment_support'), false);

    assert.equal(canRoleAccessMbiteTab('fulfillment_support', 'orders').allowed, true);
    assert.equal(canRoleAccessMbiteTab('fulfillment_support', 'support').allowed, true);
    assert.equal(canRoleAccessMbiteTab('fulfillment_support', 'products').allowed, false);
    assert.equal(canRoleAccessMbiteTab('fulfillment_support', 'wallet').allowed, false);

    assert.equal(canRoleAccessMbiteTab('admin_manager', 'products').allowed, true);
    assert.equal(canRoleAccessMbiteTab('admin_manager', 'marketing').allowed, true);
    assert.equal(canRoleAccessMbiteTab('admin_manager', 'payments').allowed, false);
  });

  await t.test(
    'computes vendor escrow wallet balances, enforces owner withdrawal guards, and handles Super Admin approve & reject refunds',
    () => {
      const zara = INITIAL_STANDALONE_VENDORS[0];
      const dest = buildDefaultPayoutDestination(zara);

      const initialSummary = computeVendorEscrowWalletSummary({
        vendorSlug: zara.storeSlug,
        orders: INITIAL_STANDALONE_ORDERS,
        payoutRequests: INITIAL_MBITE_PAYOUT_REQUESTS,
      });

      // Historical releases: 115,000 + 82,500 = 197,500
      // Paid withdrawal: 45,000; Pending withdrawal: 32,500 -> Available = 120,000
      assert.equal(initialSummary.releasedEscrowTotal, 197500);
      assert.equal(initialSummary.availableForWithdrawal, 120000);
      // Locked in escrow: MB-89402 (65,000 principal)
      assert.equal(initialSummary.lockedInEscrow, 65000);
      assert.equal(initialSummary.lockedOrdersCount, 1);

      // Admin/Manager cannot withdraw
      const blockedRole = createVendorWithdrawalRequest({
        vendor: zara,
        actorRole: 'admin_manager',
        amount: 20000,
        rail: 'ngn_bank_transfer',
        destination: dest,
        availableBalance: initialSummary.availableForWithdrawal,
        platformConfig: INITIAL_MBITE_PAYOUT_CONFIG,
      });
      assert.equal(blockedRole.success, false);

      // Amount below min withdrawal rejected
      const belowMin = createVendorWithdrawalRequest({
        vendor: zara,
        actorRole: 'owner',
        amount: 2000,
        rail: 'ngn_bank_transfer',
        destination: dest,
        availableBalance: initialSummary.availableForWithdrawal,
        platformConfig: INITIAL_MBITE_PAYOUT_CONFIG,
      });
      assert.equal(belowMin.success, false);

      // Owner submits valid ₦50,000 withdrawal request
      const created = createVendorWithdrawalRequest({
        vendor: zara,
        actorRole: 'owner',
        amount: 50000,
        rail: 'ngn_bank_transfer',
        destination: dest,
        availableBalance: initialSummary.availableForWithdrawal,
        platformConfig: INITIAL_MBITE_PAYOUT_CONFIG,
      });
      assert.equal(created.success, true);
      assert.equal(created.request?.status, 'pending_approval');
      assert.equal(created.request?.processingFee, 100);
      assert.equal(created.request?.netPayoutAmount, 49900);

      const withNewReq = [created.request!, ...INITIAL_MBITE_PAYOUT_REQUESTS];
      const afterSubmitSummary = computeVendorEscrowWalletSummary({
        vendorSlug: zara.storeSlug,
        orders: INITIAL_STANDALONE_ORDERS,
        payoutRequests: withNewReq,
      });
      assert.equal(afterSubmitSummary.availableForWithdrawal, 70000);

      // Super Admin approves & marks paid with tx reference
      const afterApprove = approveMerchantPayoutRequest(
        withNewReq,
        created.request!.id,
        'NIP-20261121-TEST-001'
      );
      const approvedItem = afterApprove.find((r) => r.id === created.request!.id);
      assert.equal(approvedItem?.status, 'paid');
      assert.equal(approvedItem?.transactionRef, 'NIP-20261121-TEST-001');

      // Super Admin rejects pre-existing pending request (payreq-002: ₦32,500) -> auto-credits back to Available Balance
      const afterReject = rejectMerchantPayoutRequest(
        afterApprove,
        'payreq-002',
        'Bank name mismatch — please re-verify'
      );
      const rejectedItem = afterReject.find((r) => r.id === 'payreq-002');
      assert.equal(rejectedItem?.status, 'rejected');

      const afterRejectSummary = computeVendorEscrowWalletSummary({
        vendorSlug: zara.storeSlug,
        orders: INITIAL_STANDALONE_ORDERS,
        payoutRequests: afterReject,
      });
      // 70,000 + 32,500 credited back = 102,500
      assert.equal(afterRejectSummary.availableForWithdrawal, 102500);

      // Multi-currency GBP Diaspora order released -> credits merchant NGN wallet in NGN (not raw 20)
      const gbpReleasedOrder = {
        ...INITIAL_STANDALONE_ORDERS[0],
        id: 'ord-gbp-gift-1',
        orderRef: 'MB-GBP-99',
        vendorSlug: zara.storeSlug,
        currency: 'GBP',
        totalAmount: 20.19,
        escrowFee: 0.19,
        escrowProtected: true,
        paymentStatus: 'paid' as const,
        escrowStatus: 'released' as const,
      };
      const withGbpSummary = computeVendorEscrowWalletSummary({
        vendorSlug: zara.storeSlug,
        orders: [...INITIAL_STANDALONE_ORDERS, gbpReleasedOrder],
        payoutRequests: INITIAL_MBITE_PAYOUT_REQUESTS,
        vendorCurrency: 'NGN',
      });
      assert.ok(
        withGbpSummary.availableForWithdrawal > 160000,
        `Expected GBP order to credit ~₦40,506 into NGN wallet, got ${withGbpSummary.availableForWithdrawal}`
      );
    }
  );
});
