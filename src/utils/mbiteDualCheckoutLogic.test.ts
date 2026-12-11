import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDealSpecificEscrowAccount,
  buildMerchantWebhookUrl,
  calculateEscrowFeeSplitBreakdown,
  calculateEscrowGatewayCost,
  computeCentralEscrowLedgerSummary,
  createDefaultVendorDualCheckoutConfig,
  createEscrowDealAndLedgerEntries,
  createInitialDualCheckoutLedgerState,
  appendEscrowSettlementLedgerEntries,
  getAvailableDirectGateways,
  getProviderConnectionStatus,
  mapDealStatusToEscrowStage,
  maskSecretForDisplay,
  normalizeBuyerEmail,
  normalizeBuyerPhone,
  resolveEffectiveCartCheckoutMode,
  resolveEffectiveProductCheckoutMode,
  resolveOrUpsertGlobalBuyerIdentity,
  validateCryptoAddress,
  verifyDealLedgerBalanced,
} from './mbiteDualCheckoutLogic.ts';
import { MbiteMerchantGatewayVaultService } from '../services/mbiteMerchantGatewayVault.ts';
import {
  INITIAL_STANDALONE_ORDERS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_VENDORS,
  buildMbiteSocialCheckoutUrl,
  formatMbiteSocialDmSnippet,
  parseMbiteStorefrontQueryParams,
  type StandaloneMbiteCartItem,
} from './standaloneMbiteLogic.ts';

test('resolves store-wide and per-product checkout modes accurately across carts', () => {
  assert.equal(resolveEffectiveProductCheckoutMode('buyer_choice', 'inherit'), 'buyer_choice');
  assert.equal(resolveEffectiveProductCheckoutMode('buyer_choice', 'direct_only'), 'direct_only');
  assert.equal(resolveEffectiveProductCheckoutMode('direct_only', 'escrow_only'), 'escrow_only');

  const p1 = { ...INITIAL_STANDALONE_PRODUCTS[0], checkoutModeOverride: 'direct_only' as const };
  const p2 = { ...INITIAL_STANDALONE_PRODUCTS[1], checkoutModeOverride: 'escrow_only' as const };
  const p3 = { ...INITIAL_STANDALONE_PRODUCTS[0], id: 'p-3', checkoutModeOverride: 'inherit' as const };

  const directCart: StandaloneMbiteCartItem[] = [{ product: p1, quantity: 1 }];
  assert.equal(resolveEffectiveCartCheckoutMode('buyer_choice', directCart).mode, 'direct_only');

  // Escrow-only precedence in mixed bag
  const mixedCart: StandaloneMbiteCartItem[] = [
    { product: p1, quantity: 1 },
    { product: p2, quantity: 1 },
  ];
  const mixedRes = resolveEffectiveCartCheckoutMode('buyer_choice', mixedCart);
  assert.equal(mixedRes.mode, 'escrow_only');
  assert.ok(mixedRes.overrideReason);

  // Inherit + Direct falls back to buyer_choice
  const flexibleCart: StandaloneMbiteCartItem[] = [
    { product: p1, quantity: 1 },
    { product: p3, quantity: 1 },
  ];
  assert.equal(resolveEffectiveCartCheckoutMode('buyer_choice', flexibleCart).mode, 'buyer_choice');
});

test('builds webhook URLs, validates crypto addresses, and filters enabled direct gateways', () => {
  const url = buildMerchantWebhookUrl('Zara Luxe Lagos!', 'paystack', 'https://mbite.store/');
  assert.equal(url, 'https://mbite.store/api/mbite/webhooks/direct/zara-luxe-lagos/paystack');

  assert.equal(
    validateCryptoAddress('USDT_TRC20', 'TX9kLm7pQ4vR2sW8yN5cB1jF6hZ3dK8mR4').valid,
    true
  );
  assert.equal(validateCryptoAddress('USDT_TRC20', '0xinvalid').valid, false);
  assert.equal(
    validateCryptoAddress('USDC_BASE', '0x71C7656EC7ab88b098defB751B7401B5f6d8976F').valid,
    true
  );
  assert.equal(validateCryptoAddress('USDC_BASE', 'TnotanEvmAddress').valid, false);

  const cfg = createDefaultVendorDualCheckoutConfig({ storeSlug: 'zara-luxe-lagos' });
  const gateways = getAvailableDirectGateways(cfg);
  const ids = gateways.map((g) => g.id);
  assert.deepEqual(ids, ['paystack', 'monnify', 'stripe', 'crypto_direct']);
});

test('AES-256-GCM merchant gateway vault never leaks plaintext secret keys', () => {
  const vault = new MbiteMerchantGatewayVaultService();
  const secretValue = 'sk_live_999111222333_SECRET_TOKEN_7482';
  const res = vault.upsertMerchantGatewayConfig('kicks-abuja', {
    storeCheckoutMode: 'buyer_choice',
    escrowFeeSplitMode: 'split_50_50',
    paystack: {
      enabled: true,
      publicKey: 'pk_live_kicks_abuja_01',
      secretKey: secretValue,
    },
    flutterwave: {
      enabled: true,
      publicKey: 'FLWPUBK_TEST-123456',
      secretKey: 'FLWSECK_TEST-ABCDEFGH9012',
    },
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.snapshot.storeCheckoutMode, 'buyer_choice');
  assert.equal(res.snapshot.escrowFeeSplitMode, 'split_50_50');
  assert.equal(res.snapshot.paystack.hasSecretKey, true);
  assert.equal(res.snapshot.paystack.secretLast4, '7482');
  assert.equal(res.snapshot.flutterwave.hasSecretKey, true);
  assert.equal(res.snapshot.flutterwave.secretLast4, '9012');

  const serializedSnapshot = JSON.stringify(vault.getPublicSnapshot('kicks-abuja'));
  assert.equal(serializedSnapshot.includes(secretValue), false);
  assert.equal(serializedSnapshot.includes('FLWSECK_TEST-ABCDEFGH9012'), false);
  assert.equal(maskSecretForDisplay(secretValue), '••••••••7482');

  // Invalid crypto address is rejected
  const badCrypto = vault.upsertMerchantGatewayConfig('kicks-abuja', {
    crypto_direct: {
      enabled: true,
      usdtTrc20Address: 'bad_trc20_addr',
      usdcBaseAddress: '',
    },
  });
  assert.equal(badCrypto.ok, false);
});

test('calculates 1% escrow fee split accurately for buyer, seller, and 50/50 split', () => {
  const buyerPays = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: 100000,
    deliveryFee: 3000,
    splitMode: 'buyer',
    currency: 'NGN',
  });
  assert.equal(buyerPays.escrowFeeTotal, 1000);
  assert.equal(buyerPays.buyerFeeShare, 1000);
  assert.equal(buyerPays.sellerFeeShare, 0);
  assert.equal(buyerPays.totalPayableByBuyer, 104000);
  assert.equal(buyerPays.netMerchantSettlement, 103000);

  const sellerPays = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: 100000,
    deliveryFee: 3000,
    splitMode: 'seller',
    currency: 'NGN',
  });
  assert.equal(sellerPays.buyerFeeShare, 0);
  assert.equal(sellerPays.sellerFeeShare, 1000);
  assert.equal(sellerPays.totalPayableByBuyer, 103000);
  assert.equal(sellerPays.netMerchantSettlement, 102000);

  // Odd amount rounding invariant: buyerFeeShare + sellerFeeShare === escrowFeeTotal
  const splitUsd = calculateEscrowFeeSplitBreakdown({
    itemSubtotal: 99.99,
    deliveryFee: 10,
    splitMode: 'split_50_50',
    currency: 'USD',
  });
  assert.equal(
    Number((splitUsd.buyerFeeShare + splitUsd.sellerFeeShare).toFixed(2)),
    splitUsd.escrowFeeTotal
  );
  assert.equal(
    Number((splitUsd.totalPayableByBuyer - splitUsd.netMerchantSettlement).toFixed(2)),
    splitUsd.escrowFeeTotal
  );
});

test('deduplicates multi-merchant global buyer identity across normalized phone & email', () => {
  assert.equal(normalizeBuyerEmail('  Chioma.Okafor@GMAIL.COM '), 'chioma.okafor@gmail.com');
  assert.equal(normalizeBuyerPhone('0803-555-8899'), '2348035558899');
  assert.equal(normalizeBuyerPhone('+234 803 555 8899'), '2348035558899');

  const first = resolveOrUpsertGlobalBuyerIdentity([], {
    buyerName: 'Chioma Okafor',
    buyerEmail: 'Chioma.Okafor@gmail.com',
    buyerPhone: '0803 555 8899',
    merchantSlug: 'zara-luxe-lagos',
    orderRef: 'MB-10001',
    checkoutModeUsed: 'escrow',
  });
  assert.equal(first.matchedExisting, false);
  const assignedId = first.buyer.buyer_user_id;
  assert.ok(assignedId.startsWith('BYR-'));

  // Same buyer buys from a second merchant using international phone formatting and no email
  const second = resolveOrUpsertGlobalBuyerIdentity(first.identities, {
    buyerName: 'Chioma Okafor',
    buyerPhone: '+2348035558899',
    merchantSlug: 'kicks-abuja',
    orderRef: 'MB-10002',
    checkoutModeUsed: 'direct',
  });
  assert.equal(second.matchedExisting, true);
  assert.equal(second.identities.length, 1);
  assert.equal(second.buyer.buyer_user_id, assignedId);
  assert.deepEqual(second.buyer.merchantSlugsVisited, ['zara-luxe-lagos', 'kicks-abuja']);
  assert.equal(second.buyer.totalOrdersCount, 2);
  assert.equal(second.buyer.totalEscrowOrdersCount, 1);
  assert.equal(second.buyer.totalDirectOrdersCount, 1);
});

test('generates MBITE ESCROW / [BUYER NAME] virtual accounts and balanced double-entry ledgers', () => {
  const va = buildDealSpecificEscrowAccount({
    dealId: 'ED-MB-99100',
    orderRef: 'MB-99100',
    buyerName: 'Adaeze Nwosu',
    buyerUserId: 'BYR-12345678',
    vendorSlug: 'zara-luxe-lagos',
    rail: 'monnify',
    exactAmount: 85000,
    currency: 'NGN',
  });
  assert.equal(va.accountName, 'MBITE ESCROW / ADAEZE NWOSU');
  assert.match(va.accountNumber, /^90\d{8}$/);

  const cryptoVa = buildDealSpecificEscrowAccount({
    dealId: 'ED-MB-99101',
    orderRef: 'MB-99101',
    buyerName: 'Adaeze Nwosu',
    buyerUserId: 'BYR-12345678',
    vendorSlug: 'zara-luxe-lagos',
    rail: 'usdt_trc20',
    exactAmount: 150,
    currency: 'USD',
  });
  assert.ok(cryptoVa.cryptoAddress?.startsWith('T'));
  assert.ok(cryptoVa.cryptoReference?.includes('MB-99101'));

  const funded = createEscrowDealAndLedgerEntries({
    dealId: 'ED-MB-99100',
    orderId: 'ord-99100',
    orderRef: 'MB-99100',
    vendorSlug: 'zara-luxe-lagos',
    vendorName: 'Zara Luxe Lagos',
    buyer_user_id: 'BYR-12345678',
    buyerName: 'Adaeze Nwosu',
    buyerEmail: 'adaeze@example.com',
    buyerPhone: '08031112233',
    currency: 'NGN',
    rail: 'paystack',
    itemSubtotal: 100000,
    deliveryFee: 5000,
    splitMode: 'split_50_50',
    markFundedNow: true,
  });

  const initialBal = verifyDealLedgerBalanced('ED-MB-99100', funded.ledgerEntries);
  assert.equal(initialBal.balanced, true);
  assert.equal(initialBal.totalDebits, funded.deal.buyerTotalPayable);
  assert.equal(initialBal.totalCredits, funded.deal.buyerTotalPayable);

  // Release to merchant preserves double-entry balance
  const released = appendEscrowSettlementLedgerEntries({
    deal: funded.deal,
    action: 'release_to_merchant',
    existingEntries: funded.ledgerEntries,
  });
  assert.equal(released.deal.status, 'released_to_merchant');
  const postReleaseBal = verifyDealLedgerBalanced('ED-MB-99100', released.ledgerEntries);
  assert.equal(postReleaseBal.balanced, true);
  assert.equal(postReleaseBal.variance, 0);

  // Seeded initial state reconciles cleanly with zero unbalanced deals
  const seeded = createInitialDualCheckoutLedgerState(INITIAL_STANDALONE_ORDERS);
  const summary = computeCentralEscrowLedgerSummary({
    deals: seeded.escrowDeals,
    entries: seeded.ledgerEntries,
    globalBuyers: seeded.globalBuyers,
    virtualAccounts: seeded.virtualAccounts,
  });
  assert.equal(summary.unbalancedDealsCount, 0);
  assert.ok(summary.multiMerchantBuyersCount >= 1);
  assert.ok(summary.totalPlatformFeeRevenueNgn > 0);
  assert.ok(summary.totalGatewayCostNgn > 0);
  assert.ok(summary.totalNetPlatformFeeNgn > 0);
  assert.equal(
    summary.totalNetPlatformFeeNgn + summary.totalGatewayCostNgn,
    summary.totalPlatformFeeRevenueNgn
  );
  assert.ok(summary.releasedDealsCount >= 1);
  assert.equal(
    summary.activeDynamicAccountsCount,
    seeded.virtualAccounts.filter((va) => va.status !== 'expired').length
  );
});

test('resolves provider connection statuses, gateway costs, and escrow deal stages accurately', () => {
  const cfg = createDefaultVendorDualCheckoutConfig({ storeSlug: 'zara-luxe-lagos' });
  // Default seeded zara-luxe-lagos uses test keys for Paystack/Monnify/Stripe, disabled Flutterwave, valid crypto
  assert.equal(getProviderConnectionStatus('paystack', cfg), 'Test Mode');
  assert.equal(getProviderConnectionStatus('monnify', cfg), 'Test Mode');
  assert.equal(getProviderConnectionStatus('flutterwave', cfg), 'Not Configured');
  assert.equal(getProviderConnectionStatus('stripe', cfg), 'Test Mode');
  assert.equal(getProviderConnectionStatus('crypto_direct', cfg), 'Active');

  // Switch keys to live values
  cfg.directGateways.paystack.publicKey = 'pk_live_zara_luxe_01';
  cfg.directGateways.monnify.apiKey = 'MK_PROD_ZARA_01';
  cfg.directGateways.flutterwave = {
    enabled: true,
    publicKey: 'FLWPUBK-LIVE-999',
    hasSecretKey: true,
  };
  cfg.directGateways.stripe.publishableKey = 'pk_live_stripe_01';
  assert.equal(getProviderConnectionStatus('paystack', cfg), 'Active');
  assert.equal(getProviderConnectionStatus('monnify', cfg), 'Active');
  assert.equal(getProviderConnectionStatus('flutterwave', cfg), 'Active');
  assert.equal(getProviderConnectionStatus('stripe', cfg), 'Active');

  cfg.directGateways.crypto_direct.enabled = false;
  assert.equal(getProviderConnectionStatus('crypto_direct', cfg), 'Not Configured');

  // Stage mapping
  assert.equal(mapDealStatusToEscrowStage('awaiting_funding'), 'AWAITING_FUNDING');
  assert.equal(mapDealStatusToEscrowStage('funded_held'), 'FUNDS_LOCKED_AWAITING_DISPATCH');
  assert.equal(mapDealStatusToEscrowStage('released_to_merchant'), 'RELEASED_TO_MERCHANT');
  assert.equal(mapDealStatusToEscrowStage('disputed_frozen'), 'DISPUTED_FROZEN');
  assert.equal(mapDealStatusToEscrowStage('refunded_to_buyer'), 'REFUNDED_TO_BUYER');

  // Gateway cost vs Net Platform Fee invariants (18% fiat rail cost, 10% crypto rail cost)
  const fiatFee = calculateEscrowGatewayCost({
    grossAmount: 100000,
    escrowFeeTotal: 1000,
    rail: 'monnify',
    currency: 'NGN',
  });
  assert.equal(fiatFee.gatewayCost, 180);
  assert.equal(fiatFee.netPlatformFee, 820);

  const cryptoFee = calculateEscrowGatewayCost({
    grossAmount: 200,
    escrowFeeTotal: 2,
    rail: 'usdt_trc20',
    currency: 'USD',
  });
  assert.equal(cryptoFee.gatewayCost, 0.2);
  assert.equal(cryptoFee.netPlatformFee, 1.8);
});

test('preserves quick link checkoutMode override across social URL builders, DM snippets, and query parser', () => {
  const vendor = INITIAL_STANDALONE_VENDORS[0];
  const product = INITIAL_STANDALONE_PRODUCTS[0];

  const directUrl = buildMbiteSocialCheckoutUrl({
    storeSlug: vendor.storeSlug,
    sku: product.sku,
    checkoutMode: 'direct_only',
  });
  assert.match(directUrl, /checkoutMode=direct_only/);

  const parsedDirect = parseMbiteStorefrontQueryParams(directUrl);
  assert.equal(parsedDirect.sku, product.sku);
  assert.equal(parsedDirect.autocart, true);
  assert.equal(parsedDirect.checkoutMode, 'direct_only');

  const inheritUrl = buildMbiteSocialCheckoutUrl({
    storeSlug: vendor.storeSlug,
    sku: product.sku,
    checkoutMode: 'inherit',
  });
  assert.equal(inheritUrl.includes('checkoutMode='), false);
  assert.equal(parseMbiteStorefrontQueryParams(inheritUrl).checkoutMode, null);

  const dmDirect = formatMbiteSocialDmSnippet({
    product,
    vendor,
    checkoutModeOverride: 'direct_only',
  });
  assert.match(dmDirect.directUrl, /checkoutMode=direct_only/);
  assert.match(dmDirect.localPreviewPath, /checkoutMode=direct_only/);
  assert.match(dmDirect.snippetText, /pay directly/i);

  const dmEscrow = formatMbiteSocialDmSnippet({
    product,
    vendor,
    checkoutModeOverride: 'escrow_only',
  });
  assert.match(dmEscrow.directUrl, /checkoutMode=escrow_only/);
  assert.match(dmEscrow.snippetText, /Mbite Escrow/i);
});

