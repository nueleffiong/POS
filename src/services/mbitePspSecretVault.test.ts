import test from 'node:test';
import assert from 'node:assert/strict';
import { MbitePspSecretVaultService } from './mbitePspSecretVault';
import { computeWebhookHmacSha512 } from './mbiteEscrowWebhookEngine';
import {
  MONNIFY_LIVE_BASE_URL,
  MONNIFY_SANDBOX_BASE_URL,
  formatMaskedFingerprint,
  validateProviderConfigInput,
} from '../utils/mbitePspVaultLogic';

test('Super Admin passphrase claim/verify issues Bearer token and rejects non-super-admin with 403', () => {
  const vault = new MbitePspSecretVaultService({ envLookup: () => undefined });
  assert.equal(vault.getAuthStatus().requiresFirstRunClaim, true);

  // Non-super-admin cannot unlock or claim
  const deniedRole = vault.unlockOrClaimSuperAdminSession({
    passcode: 'MbiteVault!2026',
    actorEmail: 'merchant@store.ng',
    role: 'merchant',
  });
  assert.equal(deniedRole.ok, false);
  assert.equal(deniedRole.statusCode, 403);

  // Super Admin claims first-run passphrase
  const claimed = vault.unlockOrClaimSuperAdminSession({
    passcode: 'MbiteVault!2026',
    actorEmail: 'ops-superadmin@mbite.store',
    role: 'super_admin',
  });
  assert.equal(claimed.ok, true);
  assert.equal(claimed.claimed, true);
  assert.ok(claimed.token);
  assert.equal(vault.getAuthStatus().requiresFirstRunClaim, false);

  // Wrong passphrase rejected after claim
  const wrongPass = vault.unlockOrClaimSuperAdminSession({
    passcode: 'WrongPassphrase99',
    actorEmail: 'ops-superadmin@mbite.store',
    role: 'super_admin',
  });
  assert.equal(wrongPass.ok, false);
  assert.equal(wrongPass.statusCode, 401);

  // Valid Bearer token passes verification
  const verified = vault.verifySuperAdminBearerHeader(`Bearer ${claimed.token}`);
  assert.equal(verified.ok, true);
  assert.equal(verified.session?.actorEmail, 'ops-superadmin@mbite.store');

  // Non-super-admin Bearer token gets 403 Forbidden
  const merchantToken = vault.issueNonAdminSessionForTest('vendor@zara.ng');
  const forbiddenCheck = vault.verifySuperAdminBearerHeader(`Bearer ${merchantToken}`);
  assert.equal(forbiddenCheck.ok, false);
  assert.equal(forbiddenCheck.statusCode, 403);
});

test('Write-only secret rotation encrypts secrets, never leaks plaintext in responses or audit logs, and blocks disallowed keys', () => {
  const vault = new MbitePspSecretVaultService({ envLookup: () => undefined });

  // Disallowed key name is rejected
  const disallowed = vault.rotateSecret({
    keyName: 'DATABASE_URL',
    secretValue: 'postgres://super-secret-value',
    actorId: 'usr-sa-1',
    actorLabel: 'admin@mbite.store',
  });
  assert.equal(disallowed.ok, false);
  assert.equal(disallowed.statusCode, 400);

  // Rotate PAYSTACK_SECRET_KEY
  const rawPaystackSecret = 'sk_test_mbite_9988776655443322114a9f';
  const rotated = vault.rotateSecret({
    keyName: 'PAYSTACK_SECRET_KEY',
    secretValue: rawPaystackSecret,
    actorId: 'usr-sa-1',
    actorLabel: 'admin@mbite.store',
  });

  assert.equal(rotated.ok, true);
  assert.ok(rotated.snapshot);

  // Verify Zero-Read guarantee: raw secret NEVER appears anywhere in serialized response
  const serialized = JSON.stringify(rotated.snapshot);
  assert.equal(serialized.includes(rawPaystackSecret), false);
  assert.equal(serialized.includes('9988776655443322'), false);

  const meta = rotated.snapshot!.secrets.PAYSTACK_SECRET_KEY;
  assert.equal(meta.configured, true);
  assert.equal(meta.source, 'vault');
  assert.equal(meta.last4, '4a9f');
  assert.equal(formatMaskedFingerprint(meta.last4), '••••••••4a9f');
  assert.ok(meta.rotatedAt);

  // Verify immutable audit log captured the rotation without raw key
  const latestAudit = rotated.snapshot!.auditLogs[0];
  assert.equal(latestAudit.action, 'ROTATE_PAYSTACK_SECRET');
  assert.equal(latestAudit.metadata.last4, '4a9f');
  assert.equal(JSON.stringify(latestAudit).includes(rawPaystackSecret), false);
});

test('Provider switcher enforces allowlisted active_provider & Monnify URLs and logs SWITCH_ACTIVE_PSP', () => {
  const vault = new MbitePspSecretVaultService({ envLookup: () => undefined });

  // SSRF / arbitrary URL rejection
  const badUrl = validateProviderConfigInput({
    activeProvider: 'monnify',
    monnifyBaseUrl: 'http://169.254.169.254/latest/meta-data',
  });
  assert.equal(badUrl.valid, false);

  const updated = vault.updateProviderConfig({
    activeProvider: 'monnify',
    paystackPublicKey: 'pk_live_mbite_public_1234',
    monnifyContractCode: '7741002931',
    monnifyBaseUrl: MONNIFY_LIVE_BASE_URL,
    actorId: 'usr-sa-1',
    actorLabel: 'admin@mbite.store',
  });

  assert.equal(updated.ok, true);
  assert.equal(updated.snapshot?.config.activeProvider, 'monnify');
  assert.equal(updated.snapshot?.config.monnifyBaseUrl, MONNIFY_LIVE_BASE_URL);
  assert.equal(updated.snapshot?.auditLogs[0].action, 'SWITCH_ACTIVE_PSP');
  assert.equal(updated.snapshot?.auditLogs[0].targetRail, 'Monnify Reserved');
  assert.equal(MONNIFY_SANDBOX_BASE_URL, 'https://sandbox.monnify.com');
});

test('Dual-provider webhook verifier validates Paystack & Monnify raw-body HMAC-SHA512 against Vault secrets and rejects tampering with 401', () => {
  const vault = new MbitePspSecretVaultService({ envLookup: () => undefined });
  const paystackSecret = 'sk_live_paystack_vault_secret_8811';
  const monnifySecret = 'MK_PROD_SECRET_monnify_vault_2299';

  vault.rotateSecret({
    keyName: 'PAYSTACK_SECRET_KEY',
    secretValue: paystackSecret,
    actorId: 'usr-sa-1',
    actorLabel: 'admin@mbite.store',
  });
  vault.rotateSecret({
    keyName: 'MONNIFY_SECRET_KEY',
    secretValue: monnifySecret,
    actorId: 'usr-sa-1',
    actorLabel: 'admin@mbite.store',
  });

  const paystackBody = JSON.stringify({
    event: 'charge.success',
    data: { reference: 'PSK-990011', amount: 4088500 },
  });
  const validPaystackSig = computeWebhookHmacSha512(paystackBody, paystackSecret);

  const paystackOk = vault.verifyIncomingWebhookSignature({
    rawBody: paystackBody,
    headers: { 'x-paystack-signature': validPaystackSig },
    sandboxSecretFallback: 'sandbox-fallback',
  });
  assert.equal(paystackOk.ok, true);
  assert.equal(paystackOk.provider, 'paystack');

  // Tampered Paystack body rejected with 401
  const paystackTampered = vault.verifyIncomingWebhookSignature({
    rawBody: paystackBody.replace('4088500', '9999999'),
    headers: { 'x-paystack-signature': validPaystackSig },
    sandboxSecretFallback: 'sandbox-fallback',
  });
  assert.equal(paystackTampered.ok, false);
  assert.equal(paystackTampered.statusCode, 401);

  // Valid Monnify webhook signature
  const monnifyBody = JSON.stringify({
    eventType: 'SUCCESSFUL_TRANSACTION',
    eventData: { transactionReference: 'MNFY-88210', amountPaid: 40885 },
  });
  const validMonnifySig = computeWebhookHmacSha512(monnifyBody, monnifySecret);
  const monnifyOk = vault.verifyIncomingWebhookSignature({
    rawBody: monnifyBody,
    headers: { 'monnify-signature': validMonnifySig },
    sandboxSecretFallback: 'sandbox-fallback',
  });
  assert.equal(monnifyOk.ok, true);
  assert.equal(monnifyOk.provider, 'monnify');

  // Missing signature header rejected with 401
  const missingSig = vault.verifyIncomingWebhookSignature({
    rawBody: monnifyBody,
    headers: {},
    sandboxSecretFallback: 'sandbox-fallback',
  });
  assert.equal(missingSig.ok, false);
  assert.equal(missingSig.statusCode, 401);
});
