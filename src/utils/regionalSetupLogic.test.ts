import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  REGIONAL_SETUP_COUNTRIES,
  DEFAULT_NIGERIA_SETUP,
  DEFAULT_KENYA_SETUP,
  DEFAULT_GHANA_SETUP,
  validateNigeriaSetup,
  validateKenyaSetup,
  validateGhanaSetup,
  buildRegionalHandshakeResult,
} from './regionalSetupLogic';

describe('Module 14: Dedicated Regional Payment & Hardware Setup Logic Tests', () => {
  it('REGIONAL_SETUP_COUNTRIES defines Nigeria, Kenya, and Ghana country cards with flags', () => {
    assert.equal(REGIONAL_SETUP_COUNTRIES.length, 3);
    assert.deepEqual(
      REGIONAL_SETUP_COUNTRIES.map((c) => c.code),
      ['NG', 'KE', 'GH']
    );
    assert.equal(REGIONAL_SETUP_COUNTRIES[0].flag, '🇳🇬');
    assert.equal(REGIONAL_SETUP_COUNTRIES[1].flag, '🇰🇪');
    assert.equal(REGIONAL_SETUP_COUNTRIES[2].flag, '🇬🇭');
  });

  it('validateNigeriaSetup validates Business Legal Name, RC Number, Contract Code, and Secret Key', () => {
    const valid = validateNigeriaSetup(DEFAULT_NIGERIA_SETUP);
    assert.equal(valid.valid, true);

    const invalid = validateNigeriaSetup({
      ...DEFAULT_NIGERIA_SETUP,
      contractCodeOrMerchantId: '12',
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.error?.includes('Contract Code'));
  });

  it('validateKenyaSetup validates Store Name, Till/Paybill Number, Consumer Key & Secret', () => {
    const valid = validateKenyaSetup(DEFAULT_KENYA_SETUP);
    assert.equal(valid.valid, true);

    const invalid = validateKenyaSetup({
      ...DEFAULT_KENYA_SETUP,
      tillOrPaybillNumber: '12',
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.error?.includes('Till Number or Paybill'));
  });

  it('validateGhanaSetup validates Business Name, Registration Number, Merchant Code, Phone & Secret', () => {
    const valid = validateGhanaSetup(DEFAULT_GHANA_SETUP);
    assert.equal(valid.valid, true);

    const invalid = validateGhanaSetup({
      ...DEFAULT_GHANA_SETUP,
      merchantPhoneNumber: '024',
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.error?.includes('Phone Number'));
  });

  it('buildRegionalHandshakeResult returns expected green success banner for NG, KE, and GH', () => {
    const ngRes = buildRegionalHandshakeResult(
      'NG',
      DEFAULT_NIGERIA_SETUP,
      DEFAULT_KENYA_SETUP,
      DEFAULT_GHANA_SETUP
    );
    assert.equal(ngRes.success, true);
    assert.ok(
      ngRes.bannerText.includes(
        '✅ Successfully connected to Safaricom M-Pesa Sandbox / Monnify Gateway.'
      )
    );

    const keRes = buildRegionalHandshakeResult(
      'KE',
      DEFAULT_NIGERIA_SETUP,
      DEFAULT_KENYA_SETUP,
      DEFAULT_GHANA_SETUP
    );
    assert.equal(keRes.success, true);
    assert.ok(keRes.technicalDetail.includes('STK Push Test Dispatched'));

    const ghRes = buildRegionalHandshakeResult(
      'GH',
      DEFAULT_NIGERIA_SETUP,
      DEFAULT_KENYA_SETUP,
      DEFAULT_GHANA_SETUP
    );
    assert.equal(ghRes.success, true);
    assert.ok(ghRes.technicalDetail.includes('MoMo USSD Prompt Test 200 OK'));
  });
});
