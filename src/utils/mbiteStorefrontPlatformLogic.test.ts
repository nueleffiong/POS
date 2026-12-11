import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_QUICK_ESCROW_LINKS,
  buildQuickEscrowShareUrl,
  buildQuickEscrowWhatsAppUrl,
  buildWatermarkedDownloadToken,
  calculatePartialSplitSettlement,
  computeDeterministicFileHash,
  computeSellerEscrowScorecard,
  dispenseLicenseKeyFromPool,
  generateQuickEscrowCode,
  validateImeiOrSerial,
} from './mbiteStorefrontPlatformLogic.ts';
import {
  INITIAL_STANDALONE_ORDERS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_VENDORS,
} from './standaloneMbiteLogic.ts';
import { createInitialDualCheckoutLedgerState } from './mbiteDualCheckoutLogic.ts';

test('generates Quick Escrow deal codes, normalized share URLs, and WhatsApp share links', () => {
  const code = generateQuickEscrowCode(9041);
  assert.match(code, /^ESC-2026-\d{4}$/);
  assert.equal(code, 'ESC-2026-1041');

  const url = buildQuickEscrowShareUrl(' esc-2026-9041 ', 'https://mbite.store///');
  assert.equal(url, 'https://mbite.store/deal/ESC-2026-9041');

  const waUrl = buildQuickEscrowWhatsAppUrl({
    link: INITIAL_QUICK_ESCROW_LINKS[0],
    origin: 'https://mbite.store',
  });
  assert.ok(waUrl.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(waUrl.replace('https://wa.me/?text=', ''));
  assert.match(decoded, /ESC-2026-9041/);
  assert.match(decoded, /48h Inspection Window/);
  assert.match(decoded, /https:\/\/mbite\.store\/deal\/ESC-2026-9041/);
});

test('dispenses digital license keys sequentially, hashes deliverables deterministically, and issues watermarked download tokens', () => {
  const digitalProd = {
    ...INITIAL_STANDALONE_PRODUCTS[0],
    id: 'dig-test-1',
    productType: 'digital_instant' as const,
    stock: 2,
    digitalConfig: {
      deliveryMode: 'license_key' as const,
      licenseKeyPool: ['KEY-1111-AAA', 'KEY-2222-BBB'],
      dispensedKeys: [],
    },
  };

  const first = dispenseLicenseKeyFromPool(digitalProd);
  assert.equal(first.dispensedKey, 'KEY-1111-AAA');
  assert.equal(first.updatedProduct.stock, 1);
  assert.deepEqual(first.updatedProduct.digitalConfig?.dispensedKeys, ['KEY-1111-AAA']);

  const second = dispenseLicenseKeyFromPool(first.updatedProduct);
  assert.equal(second.dispensedKey, 'KEY-2222-BBB');
  assert.equal(second.updatedProduct.stock, 0);

  const exhausted = dispenseLicenseKeyFromPool(second.updatedProduct);
  assert.equal(exhausted.dispensedKey, null);
  assert.equal(exhausted.updatedProduct.stock, 0);

  const hashA = computeDeterministicFileHash('brand-kit-v2.fig|14.2MB');
  const hashB = computeDeterministicFileHash('brand-kit-v2.fig|14.2MB');
  const hashC = computeDeterministicFileHash('brand-kit-v3.fig|14.2MB');
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
  assert.ok(hashA.startsWith('sha256:'));

  const token = buildWatermarkedDownloadToken({
    orderRef: 'ESC-2026-9048',
    fileName: 'Figma System.zip',
    buyerName: 'Damilola Fashola',
    expiryHours: 72,
  });
  assert.match(token.downloadUrl, /^https:\/\/mbite\.store\/vault\/download\//);
  assert.match(token.downloadUrl, /ref=ESC-2026-9048/);
  assert.match(token.downloadUrl, /ttl=72h/);
  assert.equal(token.expiresLabel, 'Expires in 72h');
  assert.match(token.watermarkLabel, /Damilola Fashola/);
});

test('validates optional IMEI (15 digits) and alphanumeric serial numbers cleanly', () => {
  assert.deepEqual(validateImeiOrSerial(''), { valid: true, cleaned: '' });
  assert.deepEqual(validateImeiOrSerial('356789012345678'), {
    valid: true,
    cleaned: '356789012345678',
  });
  const badImei = validateImeiOrSerial('1234567890');
  assert.equal(badImei.valid, false);
  assert.match(badImei.error || '', /15 digits/i);

  const validSerial = validateImeiOrSerial('sn-c02zk123md6r');
  assert.equal(validSerial.valid, true);
  assert.equal(validSerial.cleaned, 'SN-C02ZK123MD6R');

  const badSerial = validateImeiOrSerial('AB@1');
  assert.equal(badSerial.valid, false);
  assert.match(badSerial.error || '', /6–24 alphanumeric/i);
});

test('calculates partial split settlements proportionally with currency rounding and percentage clamping', () => {
  const splitNgn = calculatePartialSplitSettlement({
    heldPrincipal: 420000,
    buyerRefundPercent: 35,
    currency: 'NGN',
  });
  assert.equal(splitNgn.buyerRefundPercent, 35);
  assert.equal(splitNgn.sellerReleasePercent, 65);
  assert.equal(splitNgn.buyerRefundAmount, 147000);
  assert.equal(splitNgn.sellerReleaseAmount, 273000);
  assert.equal(splitNgn.buyerRefundAmount + splitNgn.sellerReleaseAmount, 420000);

  const splitUsd = calculatePartialSplitSettlement({
    heldPrincipal: 99.99,
    buyerRefundPercent: 50,
    currency: 'USD',
  });
  assert.equal(
    Number((splitUsd.buyerRefundAmount + splitUsd.sellerReleaseAmount).toFixed(2)),
    99.99
  );

  const clampedOver = calculatePartialSplitSettlement({
    heldPrincipal: 50000,
    buyerRefundPercent: 140,
    currency: 'NGN',
  });
  assert.equal(clampedOver.buyerRefundPercent, 100);
  assert.equal(clampedOver.sellerReleasePercent, 0);
  assert.equal(clampedOver.buyerRefundAmount, 50000);
  assert.equal(clampedOver.sellerReleaseAmount, 0);

  const clampedUnder = calculatePartialSplitSettlement({
    heldPrincipal: 50000,
    buyerRefundPercent: -12,
    currency: 'NGN',
  });
  assert.equal(clampedUnder.buyerRefundPercent, 0);
  assert.equal(clampedUnder.sellerReleasePercent, 100);
  assert.equal(clampedUnder.buyerRefundAmount, 0);
  assert.equal(clampedUnder.sellerReleaseAmount, 50000);
});

test('computes public seller escrow scorecard metrics accurately for verified and unverified vendors', () => {
  const seeded = createInitialDualCheckoutLedgerState(INITIAL_STANDALONE_ORDERS);
  const verifiedVendor = {
    ...INITIAL_STANDALONE_VENDORS[0],
    kycStatus: 'verified' as const,
    kycVerificationType: 'BVN' as const,
  };
  const verifiedScorecard = computeSellerEscrowScorecard({
    vendor: verifiedVendor,
    orders: INITIAL_STANDALONE_ORDERS,
    escrowDeals: seeded.escrowDeals,
  });

  assert.equal(verifiedScorecard.vendorSlug, verifiedVendor.storeSlug);
  assert.equal(verifiedScorecard.kycVerified, true);
  assert.equal(verifiedScorecard.kycTypeLabel, 'BVN');
  assert.ok(verifiedScorecard.completedEscrowDeals >= 42);
  assert.equal(verifiedScorecard.onTimeDispatchRatePercent, 98.4);
  assert.equal(verifiedScorecard.averageReleaseHours, 6.4);
  assert.ok(verifiedScorecard.disputeFreeRatePercent >= 85 && verifiedScorecard.disputeFreeRatePercent <= 100);
  assert.equal(verifiedScorecard.shareableUrl, `https://mbite.store/seller/${verifiedVendor.storeSlug}`);

  const unverifiedVendor = {
    ...INITIAL_STANDALONE_VENDORS[0],
    storeSlug: 'new-unverified-shop',
    kycStatus: 'pending' as const,
  };
  const unverifiedScorecard = computeSellerEscrowScorecard({
    vendor: unverifiedVendor,
    orders: [],
    escrowDeals: [],
  });
  assert.equal(unverifiedScorecard.kycVerified, false);
  assert.equal(unverifiedScorecard.completedEscrowDeals, 4);
  assert.equal(unverifiedScorecard.onTimeDispatchRatePercent, 91.0);
  assert.equal(unverifiedScorecard.averageReleaseHours, 18.0);
});
