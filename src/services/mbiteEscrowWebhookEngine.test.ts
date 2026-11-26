import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MbiteEscrowEngine,
  computeWebhookHmacSha512,
  hashDeliveryPin,
  verifyWebhookHmacSha512,
} from './mbiteEscrowWebhookEngine.ts';
import {
  buildRiderWhatsAppDispatchUrl,
  buildSafeTelHref,
  formatCountdownMmSs,
  generateDynamicVirtualAccount,
  toNgnKobo,
  validateDiasporaGiftInput,
} from '../utils/mbiteVirtualEscrowLogic.ts';

test('HMAC-SHA512 webhook signature verification passes on exact raw body and rejects tampering', () => {
  const secret = 'test-psp-secret-9988';
  const rawBody = JSON.stringify({
    provider: 'Moniepoint',
    nibss_session_id: 'NIBSS-001',
    virtual_account_number: '8211223344',
    amount_kobo: 5000000,
  });

  const validSig = computeWebhookHmacSha512(rawBody, secret);
  assert.equal(
    verifyWebhookHmacSha512({ rawBody, signatureHeader: validSig, secret }),
    true
  );
  assert.equal(
    verifyWebhookHmacSha512({
      rawBody: rawBody.replace('5000000', '5000001'),
      signatureHeader: validSig,
      secret,
    }),
    false
  );
  assert.equal(
    verifyWebhookHmacSha512({ rawBody, signatureHeader: 'invalid-sig', secret }),
    false
  );
});

test('Virtual account webhook validates signature, enforces NIBSS idempotency, hashes 4-digit PIN, and routes gift PIN correctly', () => {
  const secret = 'unit-test-webhook-secret';
  const pepper = 'unit-test-pin-pepper';
  const engine = new MbiteEscrowEngine({
    webhookSecret: secret,
    pinPepper: pepper,
    seedInitialDemoData: false,
  });

  const va = generateDynamicVirtualAccount({
    seedKey: 'MB-99101',
    vendorName: 'Zara Luxe Lagos',
    provider: 'Moniepoint',
  });

  const order = engine.registerOrder({
    orderRef: 'MB-99101',
    vendorSlug: 'zara-luxe-lagos',
    storeName: 'Zara Luxe Lagos',
    buyerName: 'Adaeze UK',
    buyerPhone: '+447700900123',
    deliveryAddress: '10 Admiralty Way, Lekki',
    settlementCurrency: 'GBP',
    displayAmount: 50,
    totalPayableKobo: 10125000,
    escrowPrincipalKobo: 10025000,
    escrowFeeKobo: 100000,
    virtualAccountNumber: va.accountNumber,
    virtualAccountBank: va.bankName,
    virtualAccountExpiresAt: va.expiresAtIso,
    isGift: true,
    payerName: 'Adaeze UK',
    payerContact: '+447700900123',
    recipientName: 'Chidi Lagos',
    recipientPhone: '08031234567',
    recipientAddress: '10 Admiralty Way, Lekki',
    giftNote: 'Happy Birthday Chidi!',
    pinRouting: 'payer',
  });

  // 1. Underpayment rejected
  const underpayBody = JSON.stringify({
    provider: 'Moniepoint',
    nibss_session_id: 'NIBSS-UNDER-1',
    virtual_account_number: va.accountNumber,
    amount_kobo: 5000000,
  });
  const underpayRes = engine.processVirtualAccountWebhook({
    rawBody: underpayBody,
    signatureHeader: computeWebhookHmacSha512(underpayBody, secret),
    payload: JSON.parse(underpayBody),
  });
  assert.equal(underpayRes.ok, false);
  assert.equal(underpayRes.code, 'UNDERPAYMENT_REJECTED');

  // 2. Exact valid payment settles -> escrow_funded & generates salted SHA-256 PIN
  const validPayload = {
    provider: 'Moniepoint',
    nibss_session_id: 'NIBSS-VALID-99101',
    virtual_account_number: va.accountNumber,
    amount_kobo: 10125000,
  };
  const validBody = JSON.stringify(validPayload);
  const sig = computeWebhookHmacSha512(validBody, secret);

  const firstRes = engine.processVirtualAccountWebhook({
    rawBody: validBody,
    signatureHeader: sig,
    payload: validPayload,
  });
  assert.equal(firstRes.ok, true);
  assert.equal(firstRes.idempotentReplay, false);
  assert.equal(firstRes.order?.status, 'escrow_funded');
  assert.match(firstRes.order?.buyerNotifiedPin || '', /^\d{4}$/);
  assert.equal(
    firstRes.order?.deliveryPinHash,
    hashDeliveryPin(order.id, firstRes.order!.buyerNotifiedPin!, pepper)
  );
  assert.match(firstRes.plainPinRoutedTo || '', /Adaeze UK.*Gift Payer/);
  assert.equal(firstRes.wallet?.lockedEscrowBalanceKobo, 10025000);

  // 3. Duplicate NIBSS session ID is idempotent and does NOT double-credit locked balance
  const replayRes = engine.processVirtualAccountWebhook({
    rawBody: validBody,
    signatureHeader: sig,
    payload: validPayload,
  });
  assert.equal(replayRes.ok, true);
  assert.equal(replayRes.idempotentReplay, true);
  assert.equal(replayRes.wallet?.lockedEscrowBalanceKobo, 10025000);
});

test('Rider dispatch flow: pickup -> in_transit, 3 wrong PINs lock keypad, correct PIN atomically releases escrow + GPS', () => {
  const secret = 'dispatch-test-secret';
  const pepper = 'dispatch-test-pepper';
  const engine = new MbiteEscrowEngine({
    webhookSecret: secret,
    pinPepper: pepper,
    seedInitialDemoData: false,
  });

  const order = engine.registerOrder({
    orderRef: 'MB-77200',
    vendorSlug: 'zara-luxe-lagos',
    storeName: 'Zara Luxe Lagos',
    buyerName: 'Ngozi',
    buyerPhone: '08056128840',
    deliveryAddress: '19 Bourdillon Rd, Ikoyi',
    settlementCurrency: 'NGN',
    displayAmount: 50500,
    totalPayableKobo: 5050000,
    escrowPrincipalKobo: 5000000,
    escrowFeeKobo: 50000,
    virtualAccountNumber: '8277200111',
    virtualAccountBank: 'Moniepoint Microfinance Bank',
    virtualAccountExpiresAt: new Date(Date.now() + 1800000).toISOString(),
  });

  const whPayload = {
    provider: 'Moniepoint',
    nibss_session_id: 'NIBSS-77200',
    virtual_account_number: '8277200111',
    amount_kobo: 5050000,
  };
  const whBody = JSON.stringify(whPayload);
  const whRes = engine.processVirtualAccountWebhook({
    rawBody: whBody,
    signatureHeader: computeWebhookHmacSha512(whBody, secret),
    payload: whPayload,
  });
  assert.equal(whRes.ok, true);
  const correctPin = whRes.order!.buyerNotifiedPin!;
  const wrongPin = correctPin === '0000' ? '9999' : '0000';

  const initialAvailable = engine.getWalletByVendor('zara-luxe-lagos').availableBalanceKobo;

  // Create tokenized dispatch link
  const created = engine.createRiderDispatch({
    orderRefOrId: 'MB-77200',
    riderName: 'Tunde Bike Express',
    riderPhone: '08091112233',
  });
  assert.equal(created.ok, true);
  const token = created.dispatch!.dispatchToken;

  // Public dispatch payload never exposes deliveryPinHash or buyerNotifiedPin
  const publicPayload = engine.getPublicRiderDispatch(token);
  assert.ok(publicPayload);
  assert.equal('deliveryPinHash' in (publicPayload as any), false);
  assert.equal('buyerNotifiedPin' in (publicPayload as any), false);

  // Step 1: Mark picked up -> in_transit
  const pickup = engine.markDispatchPickedUp(token);
  assert.equal(pickup.ok, true);
  assert.equal(pickup.order?.status, 'in_transit');

  // Step 2: 1 wrong attempt leaves 2/3 tries
  const bad1 = engine.verifyRiderPinAndRelease({
    dispatchToken: token,
    plainPin: wrongPin,
    lat: 6.45,
    lng: 3.43,
  });
  assert.equal(bad1.ok, false);
  assert.equal(bad1.code, 'INVALID_PIN');
  assert.equal(bad1.remainingAttempts, 2);

  // Correct PIN releases escrow atomically
  const released = engine.verifyRiderPinAndRelease({
    dispatchToken: token,
    plainPin: correctPin,
    lat: 6.4549,
    lng: 3.4342,
  });
  assert.equal(released.ok, true);
  assert.equal(released.code, 'RELEASED');
  assert.equal(released.order?.status, 'delivered_released');
  assert.equal(released.dispatch?.dropoffLat, 6.4549);
  assert.equal(released.dispatch?.dropoffLng, 3.4342);
  assert.equal(released.wallet?.lockedEscrowBalanceKobo, 0);
  assert.equal(released.wallet?.availableBalanceKobo, initialAvailable + order.escrowPrincipalKobo);
});

test('3 consecutive failed PIN attempts lock keypad with PIN_LOCKED_CONTACT_SUPPORT', () => {
  const secret = 'lock-secret';
  const engine = new MbiteEscrowEngine({
    webhookSecret: secret,
    pinPepper: 'lock-pepper',
    seedInitialDemoData: false,
  });

  engine.registerOrder({
    orderRef: 'MB-77300',
    vendorSlug: 'zara-luxe-lagos',
    storeName: 'Zara Luxe Lagos',
    buyerName: 'Bola',
    buyerPhone: '08022223333',
    deliveryAddress: 'Yaba, Lagos',
    settlementCurrency: 'NGN',
    displayAmount: 20200,
    totalPayableKobo: 2020000,
    escrowPrincipalKobo: 2000000,
    escrowFeeKobo: 20000,
    virtualAccountNumber: '8277300222',
    virtualAccountBank: 'VFD Microfinance Bank',
    virtualAccountExpiresAt: new Date(Date.now() + 1800000).toISOString(),
  });

  const whPayload = {
    provider: 'VFD',
    nibss_session_id: 'NIBSS-77300',
    virtual_account_number: '8277300222',
    amount_kobo: 2020000,
  };
  const whBody = JSON.stringify(whPayload);
  const whRes = engine.processVirtualAccountWebhook({
    rawBody: whBody,
    signatureHeader: computeWebhookHmacSha512(whBody, secret),
    payload: whPayload,
  });
  const correctPin = whRes.order!.buyerNotifiedPin!;
  const wrongPin = correctPin === '1111' ? '2222' : '1111';

  const { dispatch } = engine.createRiderDispatch({
    orderRefOrId: 'MB-77300',
    riderName: 'Kola Rider',
    riderPhone: '08080001111',
  });
  engine.markDispatchPickedUp(dispatch!.dispatchToken);

  const attempt1 = engine.verifyRiderPinAndRelease({
    dispatchToken: dispatch!.dispatchToken,
    plainPin: wrongPin,
  });
  assert.equal(attempt1.code, 'INVALID_PIN');

  const attempt2 = engine.verifyRiderPinAndRelease({
    dispatchToken: dispatch!.dispatchToken,
    plainPin: wrongPin,
  });
  assert.equal(attempt2.code, 'INVALID_PIN');
  assert.equal(attempt2.remainingAttempts, 1);

  const attempt3 = engine.verifyRiderPinAndRelease({
    dispatchToken: dispatch!.dispatchToken,
    plainPin: wrongPin,
  });
  assert.equal(attempt3.ok, false);
  assert.equal(attempt3.code, 'PIN_LOCKED_CONTACT_SUPPORT');
  assert.equal(attempt3.pinLocked, true);

  // Even the correct PIN is rejected once locked
  const attempt4 = engine.verifyRiderPinAndRelease({
    dispatchToken: dispatch!.dispatchToken,
    plainPin: correctPin,
  });
  assert.equal(attempt4.ok, false);
  assert.equal(attempt4.code, 'PIN_LOCKED_CONTACT_SUPPORT');
});

test('Shared helpers format countdown, kobo conversion, safe tel href, WhatsApp dispatch URL, and gift validation', () => {
  assert.equal(formatCountdownMmSs(1799), '29:59');
  assert.equal(formatCountdownMmSs(0), '00:00');
  assert.equal(toNgnKobo(1000, 'NGN'), 100000);
  assert.equal(toNgnKobo(10, 'USD'), 1600000);
  assert.equal(buildSafeTelHref('0803-123-4567;alert(1)'), 'tel:080312345671');

  const wa = buildRiderWhatsAppDispatchUrl({
    riderName: 'Seyi',
    riderPhone: '0809 551 0921',
    orderRef: 'MB-89601',
    storeName: 'Zara Luxe',
    recipientName: 'Mummy Funke',
    deliveryAddress: 'Lekki Phase 1',
    dispatchUrl: 'https://mbite.store/dispatch/dsp-123',
    isGift: true,
  });
  assert.ok(wa.startsWith('https://wa.me/2348095510921?text='));
  assert.ok(decodeURIComponent(wa).includes('https://mbite.store/dispatch/dsp-123'));

  const invalidGift = validateDiasporaGiftInput({
    isGift: true,
    payerName: 'Tunde',
    payerContact: '+447700900412',
    recipientName: '',
    recipientPhone: '08037712904',
    recipientAddress: 'Lekki',
    giftNote: 'Happy Birthday',
    pinRouting: 'recipient',
  });
  assert.equal(invalidGift.valid, false);
});
