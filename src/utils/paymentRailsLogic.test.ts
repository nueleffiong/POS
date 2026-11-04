import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSimulatedSignature,
  verifyWebhookSignature,
  processWebhookEndpointRequest,
  validateGatewaySettings,
  validateNewTerminalBinding,
} from './paymentRailsLogic';
import { WebhookEventRecord } from '../types/paysync';

test('MODULE 9: verifyWebhookSignature validates HMAC-SHA512 Monnify and OPay RSA headers', () => {
  const validMonnifySig = computeSimulatedSignature(
    'moniepoint',
    '99900126110318500001',
    '582910384912',
    18500
  );
  const check1 = verifyWebhookSignature('/api/v1/webhooks/monnify', {
    'monnify-signature': validMonnifySig,
  });
  assert.equal(check1.valid, true);

  const invalidCheck = verifyWebhookSignature('/api/v1/webhooks/monnify', {
    'monnify-signature': 'tampered_sig',
  });
  assert.equal(invalidCheck.valid, false);

  const validOpaySig = computeSimulatedSignature(
    'opay',
    '99900226110318500002',
    '772819201928',
    18500
  );
  const check2 = verifyWebhookSignature('/api/v1/webhooks/opay', {
    'opay-rsa-signature': validOpaySig,
  });
  assert.equal(check2.valid, true);
});

test('MODULE 9: processWebhookEndpointRequest processes valid webhook and blocks duplicate replay by session_id or rrn', () => {
  const existingEvents: WebhookEventRecord[] = [];
  const sig = computeSimulatedSignature(
    'moniepoint',
    '99900126110318500999',
    '883920192837',
    18500
  );

  // 1. First delivery succeeds (200 OK)
  const firstResult = processWebhookEndpointRequest(
    {
      endpoint: '/api/v1/webhooks/monnify',
      headers: { 'monnify-signature': sig },
      payload: {
        session_id: '99900126110318500999',
        rrn: '883920192837',
        amount: 18500,
        sender_name: 'Chinedu Eze',
        sender_bank: 'Moniepoint',
        invoice_id: 'INV-NG-4021',
        channel: 'nip_transfer',
      },
    },
    existingEvents
  );

  assert.equal(firstResult.accepted, true);
  assert.equal(firstResult.httpStatus, 200);
  assert.equal(firstResult.record.status, 'processed');
  assert.equal(firstResult.record.invoice_status_after, 'paid');
  assert.equal(firstResult.record.is_claimed, false);
  assert.equal(
    firstResult.voicePhrase,
    'Payment confirmed. 18,500 Naira received via Moniepoint.'
  );

  // Add first record to existingEvents
  existingEvents.push(firstResult.record);

  // 2. Replay attack with same session_id is blocked (409 Conflict)
  const replayResult = processWebhookEndpointRequest(
    {
      endpoint: '/api/v1/webhooks/monnify',
      headers: { 'monnify-signature': sig },
      payload: {
        session_id: '99900126110318500999',
        rrn: '999999999999',
        amount: 18500,
        sender_name: 'Chinedu Eze',
        sender_bank: 'Moniepoint',
      },
    },
    existingEvents
  );

  assert.equal(replayResult.accepted, false);
  assert.equal(replayResult.httpStatus, 409);
  assert.equal(replayResult.record.status, 'rejected_duplicate');
});

test('MODULE 9: validateGatewaySettings and validateNewTerminalBinding enforce merchant rules', () => {
  const validConfig = validateGatewaySettings({
    primaryPartner: 'moniepoint_monnify',
    businessLegalName: 'Eko Mega Supermarket Ltd',
    rcNumber: 'RC-1849201',
    monnifyContractCode: '728194029182',
    opayMerchantId: 'OPM-2561890211',
    virtualAccountMode: 'dynamic_checkout',
    staticAccountNumber: '8093829104',
    staticBankName: 'Moniepoint MFB',
    webhookSecretKey: 'MK_PROD_99281726154',
    isWebhookVerified: true,
  });
  assert.equal(validConfig.valid, true);

  const dupTerminal = validateNewTerminalBinding(
    'Moniepoint',
    'MP-8839201',
    'Checkout Counter 1',
    [
      {
        id: 't1',
        name: 'Moniepoint P2',
        serialNumber: 'MP-8839201',
        provider: 'Moniepoint',
        model: 'PAX A920',
        status: 'online',
        assignedCashier: 'Blessing',
        assignedCounter: 'Checkout Counter 1',
        batteryLevel: 95,
        firmwareVersion: 'v4.2',
        lastPing: Date.now(),
      },
    ]
  );
  assert.equal(dupTerminal.valid, false);
});
