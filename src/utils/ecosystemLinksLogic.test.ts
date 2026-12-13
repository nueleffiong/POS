import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MBITEOS_URL,
  DEFAULT_MBITE_STOREFRONT_URL,
  encodeSsoMerchantPayload,
  isPlaceholderEcosystemUrl,
  isStandaloneStorefrontBootEnabled,
  parseSsoMerchantParam,
  resolveMbiteOsUrl,
  resolveMbiteStorefrontUrl,
  sanitizeExternalAppUrl,
  sanitizeSsoMerchantPayload,
} from './ecosystemLinksLogic.ts';

test('sanitizeExternalAppUrl allows http/https and blocks dangerous or relative URLs', () => {
  assert.equal(
    sanitizeExternalAppUrl('https://store.mbite.ng/app'),
    'https://store.mbite.ng/app'
  );
  assert.equal(
    sanitizeExternalAppUrl('http://localhost:3001'),
    'http://localhost:3001'
  );
  assert.equal(sanitizeExternalAppUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalAppUrl('data:text/html,<script>1</script>'), null);
  assert.equal(sanitizeExternalAppUrl('/storefront'), null);
  assert.equal(sanitizeExternalAppUrl('https://user:pass@evil.com'), null);
});

test('resolveMbiteStorefrontUrl respects env > saved override > default placeholder', () => {
  // 1. Live env takes highest precedence
  assert.equal(
    resolveMbiteStorefrontUrl({
      env: { VITE_MBITE_STOREFRONT_URL: 'https://live-store.mbite.app' },
      overrideUrl: 'https://saved-store.mbite.app',
    }),
    'https://live-store.mbite.app'
  );

  // 2. NEXT_PUBLIC env works when VITE env is absent
  assert.equal(
    resolveMbiteStorefrontUrl({
      env: { NEXT_PUBLIC_MBITE_STOREFRONT_URL: 'https://next-store.mbite.app' },
      overrideUrl: 'https://saved-store.mbite.app',
    }),
    'https://next-store.mbite.app'
  );

  // 3. Saved override beats empty or placeholder env
  assert.equal(
    resolveMbiteStorefrontUrl({
      env: { VITE_MBITE_STOREFRONT_URL: DEFAULT_MBITE_STOREFRONT_URL },
      overrideUrl: 'https://custom-store.mbite.app',
    }),
    'https://custom-store.mbite.app'
  );

  // 4. Fallback default when nothing configured
  assert.equal(
    resolveMbiteStorefrontUrl({
      env: {},
      overrideUrl: '',
    }),
    DEFAULT_MBITE_STOREFRONT_URL
  );
});

test('resolveMbiteOsUrl respects env > saved override > default placeholder', () => {
  assert.equal(
    resolveMbiteOsUrl({
      env: { VITE_MBITEOS_URL: 'https://pos.mbiteos.com' },
      overrideUrl: 'https://override.mbiteos.com',
    }),
    'https://pos.mbiteos.com'
  );
  assert.equal(
    resolveMbiteOsUrl({
      env: {},
      overrideUrl: 'https://override.mbiteos.com',
    }),
    'https://override.mbiteos.com'
  );
  assert.equal(
    resolveMbiteOsUrl({
      env: {},
      overrideUrl: '',
    }),
    DEFAULT_MBITEOS_URL
  );
});

test('SSO merchant payload encodes, parses, sanitizes, and drops unsafe or secret keys', () => {
  const dirtyInput = {
    businessName: 'Zara <script>Luxe</script> Lagos',
    bankName: 'Providus Bank',
    accountNumber: '01234-56789abc',
    accountName: 'ZARA LUXE LTD',
    email: ' OWNER@ZARALUXE.NG ',
    phone: '+2348012345678',
    countryCode: 'ng',
    currencyCode: 'ngn',
    password: 'do-not-leak-password',
    secretToken: 'secret-123',
  } as Record<string, string>;

  const sanitized = sanitizeSsoMerchantPayload(dirtyInput);
  assert.ok(sanitized);
  assert.equal(sanitized.businessName, 'Zara scriptLuxe/script Lagos');
  assert.equal(sanitized.accountNumber, '0123456789');
  assert.equal(sanitized.email, 'owner@zaraluxe.ng');
  assert.equal('password' in sanitized, false);
  assert.equal('secretToken' in sanitized, false);

  const launchUrl = resolveMbiteStorefrontUrl({
    env: { VITE_MBITE_STOREFRONT_URL: 'https://store.mbite.ng' },
    includeSso: true,
    ssoMerchant: dirtyInput,
  });
  assert.ok(launchUrl.startsWith('https://store.mbite.ng/?sso_merchant='));

  const parsed = parseSsoMerchantParam(launchUrl);
  assert.ok(parsed);
  assert.equal(parsed.businessName, 'Zara scriptLuxe/script Lagos');
  assert.equal(parsed.bankName, 'Providus Bank');
  assert.equal(parsed.accountNumber, '0123456789');
  assert.equal(parsed.countryCode, 'NG');
  assert.equal(parsed.currencyCode, 'NGN');

  // Corrupt or tampered query fails safely
  assert.equal(parseSsoMerchantParam('?sso_merchant=%%%not-base64%%%'), null);
  assert.equal(encodeSsoMerchantPayload({}), null);
});

test('isPlaceholderEcosystemUrl & isStandaloneStorefrontBootEnabled detect flags cleanly', () => {
  assert.equal(isPlaceholderEcosystemUrl(DEFAULT_MBITE_STOREFRONT_URL), true);
  assert.equal(isPlaceholderEcosystemUrl(DEFAULT_MBITEOS_URL), true);
  assert.equal(isPlaceholderEcosystemUrl('https://store.mbite.ng'), false);
  assert.equal(
    isStandaloneStorefrontBootEnabled({ VITE_STANDALONE_STOREFRONT: 'true' }),
    true
  );
  assert.equal(
    isStandaloneStorefrontBootEnabled({ VITE_STANDALONE_STOREFRONT: 'false' }),
    false
  );
});
