/**
 * Module 14: Dedicated Regional Payment & Hardware Setup Logic
 * Pure validation, state defaults, and connection handshake simulation
 * for Nigeria (NG), Kenya (KE), and Ghana (GH).
 */

export type SetupCountryCode = 'NG' | 'KE' | 'GH';

export type NigeriaGatewayOption = 'monnify_moniepoint' | 'opay_business' | 'squad_gtco';
export type KenyaProviderOption = 'safaricom_mpesa_daraja' | 'regional_aggregator';
export type GhanaProviderOption = 'mtn_momo' | 'telecel_cash' | 'hubtel_paystack_gh';

export interface NigeriaSetupFormState {
  primaryGateway: NigeriaGatewayOption;
  businessLegalName: string;
  rcNumber: string;
  contractCodeOrMerchantId: string;
  secretKey: string;
}

export interface KenyaSetupFormState {
  provider: KenyaProviderOption;
  businessStoreName: string;
  shortcodeType: 'till_number' | 'paybill';
  tillOrPaybillNumber: string;
  consumerKey: string;
  consumerSecret: string;
  storeNumber?: string;
}

export interface GhanaSetupFormState {
  provider: GhanaProviderOption;
  businessName: string;
  registrationNumber: string;
  merchantCode: string;
  merchantPhoneNumber: string;
  apiSecretKey: string;
}

export interface RegionalSetupCardMeta {
  code: SetupCountryCode;
  flag: string;
  name: string;
  currency: 'NGN' | 'KES' | 'GHS';
  symbol: string;
  headlineRails: string;
  description: string;
  accentColor: string;
}

export const REGIONAL_SETUP_COUNTRIES: RegionalSetupCardMeta[] = [
  {
    code: 'NG',
    flag: '🇳🇬',
    name: 'Nigeria',
    currency: 'NGN',
    symbol: '₦',
    headlineRails: 'Monnify / Moniepoint, OPay, Squad',
    description: 'Bank Transfers & POS Terminal Push',
    accentColor: '#008751',
  },
  {
    code: 'KE',
    flag: '🇰🇪',
    name: 'Kenya',
    currency: 'KES',
    symbol: 'KSh',
    headlineRails: 'Safaricom M-Pesa',
    description: 'Till Number / Paybill & STK Push',
    accentColor: '#00A859',
  },
  {
    code: 'GH',
    flag: '🇬🇭',
    name: 'Ghana',
    currency: 'GHS',
    symbol: 'GH₵',
    headlineRails: 'MTN MoMo & Telecel Cash',
    description: 'Merchant Code & Mobile Money Aggregators',
    accentColor: '#F59E0B',
  },
];

export const DEFAULT_NIGERIA_SETUP: NigeriaSetupFormState = {
  primaryGateway: 'monnify_moniepoint',
  businessLegalName: 'Eko Mega Supermarket Ltd',
  rcNumber: 'RC-1849201',
  contractCodeOrMerchantId: '492018394812',
  secretKey: 'MK_PROD_992018472910_SECRET_NG',
};

export const DEFAULT_KENYA_SETUP: KenyaSetupFormState = {
  provider: 'safaricom_mpesa_daraja',
  businessStoreName: 'Nairobi Westlands Superstore',
  shortcodeType: 'till_number',
  tillOrPaybillNumber: '600992',
  consumerKey: 'DARAJA_CK_8839201948291048',
  consumerSecret: 'DARAJA_CS_9910293847561029',
  storeNumber: 'STORE-KE-01',
};

export const DEFAULT_GHANA_SETUP: GhanaSetupFormState = {
  provider: 'mtn_momo',
  businessName: 'Accra Osu Retail Mart Ltd',
  registrationNumber: 'CS-44920182',
  merchantCode: 'MOMO-GH-778291',
  merchantPhoneNumber: '0241234567',
  apiSecretKey: 'MOMO_LIVE_SEC_88291049281',
};

export function validateNigeriaSetup(form: NigeriaSetupFormState): {
  valid: boolean;
  error?: string;
} {
  if (!form.businessLegalName || form.businessLegalName.trim().length < 3) {
    return { valid: false, error: 'Business Legal Name is required (minimum 3 characters).' };
  }
  if (!form.rcNumber || form.rcNumber.trim().length < 4) {
    return { valid: false, error: 'Valid RC Number is required.' };
  }
  if (!form.contractCodeOrMerchantId || form.contractCodeOrMerchantId.trim().length < 5) {
    return { valid: false, error: 'Contract Code / Merchant ID is required.' };
  }
  if (!form.secretKey || form.secretKey.trim().length < 6) {
    return { valid: false, error: 'API Secret Key is required.' };
  }
  return { valid: true };
}

export function validateKenyaSetup(form: KenyaSetupFormState): {
  valid: boolean;
  error?: string;
} {
  if (!form.businessStoreName || form.businessStoreName.trim().length < 3) {
    return { valid: false, error: 'Business / Store Name is required.' };
  }
  if (!form.tillOrPaybillNumber || form.tillOrPaybillNumber.trim().length < 5) {
    return { valid: false, error: 'Valid M-Pesa Till Number or Paybill Number is required.' };
  }
  if (!form.consumerKey || form.consumerKey.trim().length < 6) {
    return { valid: false, error: 'Daraja Consumer Key is required.' };
  }
  if (!form.consumerSecret || form.consumerSecret.trim().length < 6) {
    return { valid: false, error: 'Daraja Consumer Secret is required.' };
  }
  return { valid: true };
}

export function validateGhanaSetup(form: GhanaSetupFormState): {
  valid: boolean;
  error?: string;
} {
  if (!form.businessName || form.businessName.trim().length < 3) {
    return { valid: false, error: 'Business Name is required.' };
  }
  if (!form.registrationNumber || form.registrationNumber.trim().length < 4) {
    return { valid: false, error: 'Registration Number is required.' };
  }
  if (!form.merchantCode || form.merchantCode.trim().length < 4) {
    return { valid: false, error: 'MoMo Merchant Code is required.' };
  }
  if (!form.merchantPhoneNumber || form.merchantPhoneNumber.trim().length < 9) {
    return { valid: false, error: 'Valid Ghana Merchant Phone Number is required.' };
  }
  if (!form.apiSecretKey || form.apiSecretKey.trim().length < 6) {
    return { valid: false, error: 'API Secret Key is required.' };
  }
  return { valid: true };
}

export interface HandshakeSimulationResult {
  success: boolean;
  country: SetupCountryCode;
  bannerText: string;
  technicalDetail: string;
  latencyMs: number;
  verifiedAt: number;
}

/**
 * Generates deterministic regional handshake result for Nigeria, Kenya, or Ghana
 */
export function buildRegionalHandshakeResult(
  country: SetupCountryCode,
  ngForm: NigeriaSetupFormState,
  keForm: KenyaSetupFormState,
  ghForm: GhanaSetupFormState
): HandshakeSimulationResult {
  if (country === 'NG') {
    const check = validateNigeriaSetup(ngForm);
    if (!check.valid) {
      return {
        success: false,
        country,
        bannerText: check.error || 'Validation failed',
        technicalDetail: 'HTTP 400 Bad Request',
        latencyMs: 12,
        verifiedAt: Date.now(),
      };
    }
    const gwName =
      ngForm.primaryGateway === 'squad_gtco'
        ? 'Squad by GTCO Gateway'
        : ngForm.primaryGateway === 'opay_business'
        ? 'OPay Business Gateway'
        : 'Monnify Gateway';

    return {
      success: true,
      country: 'NG',
      bannerText: `✅ Successfully connected to Safaricom M-Pesa Sandbox / Monnify Gateway. (${gwName} Verified)`,
      technicalDetail: `Webhook Handshake 200 OK • Contract/MID: ${ngForm.contractCodeOrMerchantId} • HMAC-SHA512 Active`,
      latencyMs: 114,
      verifiedAt: Date.now(),
    };
  }

  if (country === 'KE') {
    const check = validateKenyaSetup(keForm);
    if (!check.valid) {
      return {
        success: false,
        country,
        bannerText: check.error || 'Validation failed',
        technicalDetail: 'HTTP 400 Bad Request',
        latencyMs: 15,
        verifiedAt: Date.now(),
      };
    }
    const provLabel =
      keForm.provider === 'safaricom_mpesa_daraja'
        ? 'Safaricom M-Pesa Daraja 2.0 Sandbox'
        : 'Kenya Regional Mobile Aggregator';

    return {
      success: true,
      country: 'KE',
      bannerText: `✅ Successfully connected to Safaricom M-Pesa Sandbox / Monnify Gateway. (${provLabel})`,
      technicalDetail: `STK Push Test Dispatched • Shortcode: ${keForm.tillOrPaybillNumber} (${
        keForm.shortcodeType === 'till_number' ? 'Buy Goods Till' : 'Paybill'
      }) • OAuth Bearer Token Issued`,
      latencyMs: 128,
      verifiedAt: Date.now(),
    };
  }

  // Ghana ('GH')
  const check = validateGhanaSetup(ghForm);
  if (!check.valid) {
    return {
      success: false,
      country,
      bannerText: check.error || 'Validation failed',
      technicalDetail: 'HTTP 400 Bad Request',
      latencyMs: 14,
      verifiedAt: Date.now(),
    };
  }
  const ghProvLabel =
    ghForm.provider === 'mtn_momo'
      ? 'MTN MoMo Direct API'
      : ghForm.provider === 'telecel_cash'
      ? 'Telecel Cash Merchant Switch'
      : 'Hubtel / Paystack Ghana';

  return {
    success: true,
    country: 'GH',
    bannerText: `✅ Successfully connected to Safaricom M-Pesa Sandbox / Monnify Gateway. (${ghProvLabel} Connected)`,
    technicalDetail: `MoMo USSD Prompt Test 200 OK • Merchant Code: ${ghForm.merchantCode} • Phone: ${ghForm.merchantPhoneNumber}`,
    latencyMs: 136,
    verifiedAt: Date.now(),
  };
}
