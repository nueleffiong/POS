import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FINTECH_PROVIDERS,
  generateDynamicVirtualAccount,
  initiateTerminalPushPayment,
  simulateTerminalCardTap,
  computeFintechSignature,
  verifyFintechWebhookSignature,
  processUnifiedWebhookRequest,
  testFintechProviderHandshake,
} from './fintechGateway';

describe('Fintech Gateway & Terminal Push Architecture (Moniepoint, OPay, Squad)', () => {
  it('FINTECH_PROVIDERS registers metadata for Moniepoint, OPay, and Squad by GTCO', () => {
    assert.ok(FINTECH_PROVIDERS.moniepoint);
    assert.ok(FINTECH_PROVIDERS.opay);
    assert.ok(FINTECH_PROVIDERS.squad);

    assert.equal(FINTECH_PROVIDERS.moniepoint.bankCode, '50515');
    assert.equal(FINTECH_PROVIDERS.opay.bankCode, '999992');
    assert.equal(FINTECH_PROVIDERS.squad.bankCode, '058'); // GTBank 058
    assert.equal(FINTECH_PROVIDERS.squad.signatureHeader, 'x-squad-signature');
  });

  it('generateDynamicVirtualAccount creates dedicated 10-digit NUBAN with 15min expiry and EMV QR', () => {
    const vaSquad = generateDynamicVirtualAccount('squad', 'INV-2026-9901', 32500, 'Eko Supermarket');
    assert.equal(vaSquad.provider, 'squad');
    assert.equal(vaSquad.accountNumber.length, 10);
    assert.ok(vaSquad.accountNumber.startsWith('058')); // GTBank code prefix
    assert.equal(vaSquad.amountExpected, 32500);
    assert.ok(vaSquad.expiresAt > Date.now());
    assert.ok(vaSquad.qrPayload.includes('058'));

    const vaMoniepoint = generateDynamicVirtualAccount('moniepoint', 'INV-2026-9902', 15000);
    assert.equal(vaMoniepoint.accountNumber.length, 10);
    assert.ok(vaMoniepoint.accountNumber.startsWith('505'));
  });

  it('initiateTerminalPushPayment locks terminal display with exact invoice amount', () => {
    const push = initiateTerminalPushPayment({
      provider: 'squad',
      terminalSerialNumber: 'SQD-GT-9912',
      amount: 45000,
      invoiceId: 'INV-4412',
      currency: 'NGN',
      timeoutSeconds: 180,
    });

    assert.equal(push.success, true);
    assert.equal(push.amountLocked, 45000);
    assert.equal(push.terminalStatus, 'locked_awaiting_card');
    assert.ok(push.pushReference.startsWith('PUSH-SQU-'));
    assert.ok(push.displayMessage.includes('SQD-GT-9912'));
  });

  it('simulateTerminalCardTap simulates card scheme, PIN authorization, and switch latency', () => {
    const auth = simulateTerminalCardTap('SQD-GT-9912', 'squad', 45000, 'Mastercard');
    assert.equal(auth.approved, true);
    assert.equal(auth.cardScheme, 'Mastercard');
    assert.ok(auth.rrn.length >= 12);
    assert.ok(auth.stan.length >= 6);
    assert.ok(auth.cardMasked.startsWith('5399'));
    assert.ok(auth.switchLatencyMs < 200); // Sub-200ms
  });

  it('computeFintechSignature and verifyFintechWebhookSignature validate provider headers', () => {
    const session = 'SES-992019482910';
    const rrn = '884920194829';
    const amount = 32500;

    // Squad HMAC-SHA512
    const squadSig = computeFintechSignature('squad', session, rrn, amount);
    assert.ok(squadSig.startsWith('hmac_sha512_'));
    const squadCheck = verifyFintechWebhookSignature('squad', {
      'x-squad-signature': squadSig,
    });
    assert.equal(squadCheck.valid, true);

    // OPay RSA-SHA256
    const opaySig = computeFintechSignature('opay', session, rrn, amount);
    assert.ok(opaySig.startsWith('rsa_sha256_'));
    const opayCheck = verifyFintechWebhookSignature('opay', {
      'opay-rsa-signature': opaySig,
    });
    assert.equal(opayCheck.valid, true);

    // Missing header rejected
    const invalidCheck = verifyFintechWebhookSignature('moniepoint', {});
    assert.equal(invalidCheck.valid, false);
  });

  it('processUnifiedWebhookRequest handles 200 OK fast response, fee calculation, and rejects duplicate replay with 409', () => {
    const existing = new Set<string>(['SES-ALREADY-SETTLED']);
    const session = 'SES-SQUAD-NEW-101';
    const rrn = 'RRN-99201948';
    const amount = 32500;
    const sig = computeFintechSignature('squad', session, rrn, amount);

    const validReq = processUnifiedWebhookRequest(
      '/api/v1/webhooks/squad',
      { 'x-squad-signature': sig },
      {
        session_id: session,
        rrn,
        amount,
        sender_name: 'Babajide Adeleke',
        sender_bank: 'Guaranty Trust Bank',
        channel: 'squad_pos',
      },
      existing
    );

    assert.equal(validReq.accepted, true);
    assert.equal(validReq.httpStatus, 200);
    assert.equal(validReq.provider, 'squad');
    // 0.5% of 32,500 = 162.5 -> 163
    assert.equal(validReq.fee, 163);
    assert.equal(validReq.netSettlement, 32500 - 163);
    assert.ok(validReq.voiceAnnouncement.includes('Squad (by GTCO)'));
    assert.ok(validReq.latencyMs < 50);

    // Add session to settled set to simulate replay
    existing.add(session);
    const replayReq = processUnifiedWebhookRequest(
      '/api/v1/webhooks/squad',
      { 'x-squad-signature': sig },
      {
        session_id: session,
        rrn,
        amount,
        sender_name: 'Babajide Adeleke',
        sender_bank: 'Guaranty Trust Bank',
      },
      existing
    );

    assert.equal(replayReq.accepted, false);
    assert.equal(replayReq.httpStatus, 409);
    assert.ok(replayReq.reason.includes('Idempotency Conflict'));
  });

  it('testFintechProviderHandshake succeeds with valid merchant ID', async () => {
    const res = await testFintechProviderHandshake('squad', {
      contractCodeOrMerchantId: 'SQD-M-882910',
    });
    assert.equal(res.success, true);
    assert.ok(res.message.includes('Squad (by GTCO)'));
    assert.ok(res.latencyMs > 0);
  });
});
