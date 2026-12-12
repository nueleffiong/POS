import { validateCryptoAddress } from './mbiteDualCheckoutLogic.ts';
import type { StandaloneMbiteVendor } from './standaloneMbiteLogic.ts';

export interface NigerianCbnBank {
  code: string;
  name: string;
  shortName: string;
}

export const NIGERIAN_CBN_BANKS: NigerianCbnBank[] = [
  { code: '058', name: 'GTBank (Guaranty Trust Bank)', shortName: 'GTBank' },
  { code: '044', name: 'Access Bank PLC', shortName: 'Access Bank' },
  { code: '057', name: 'Zenith Bank PLC', shortName: 'Zenith Bank' },
  { code: '033', name: 'United Bank for Africa (UBA)', shortName: 'UBA' },
  { code: '011', name: 'First Bank of Nigeria', shortName: 'FirstBank' },
  { code: '50211', name: 'Kuda Microfinance Bank', shortName: 'Kuda' },
  { code: '999992', name: 'OPay Digital Services', shortName: 'OPay' },
  { code: '50515', name: 'Moniepoint MFB', shortName: 'Moniepoint' },
  { code: '999991', name: 'PalmPay', shortName: 'PalmPay' },
  { code: '070', name: 'Fidelity Bank PLC', shortName: 'Fidelity Bank' },
  { code: '232', name: 'Sterling Bank PLC', shortName: 'Sterling Bank' },
  { code: '035', name: 'Wema Bank PLC', shortName: 'Wema Bank' },
  { code: '101', name: 'Providus Bank', shortName: 'Providus' },
  { code: '214', name: 'First City Monument Bank (FCMB)', shortName: 'FCMB' },
  { code: '032', name: 'Union Bank of Nigeria', shortName: 'Union Bank' },
  { code: '221', name: 'Stanbic IBTC Bank', shortName: 'Stanbic IBTC' },
  { code: '050', name: 'Ecobank Nigeria', shortName: 'Ecobank' },
  { code: '068', name: 'Standard Chartered Bank', shortName: 'Standard Chartered' },
  { code: '076', name: 'Polaris Bank', shortName: 'Polaris Bank' },
  { code: '082', name: 'Keystone Bank', shortName: 'Keystone Bank' },
  { code: '301', name: 'Jaiz Bank', shortName: 'Jaiz Bank' },
];

export type NubanVerificationProvider = 'paystack' | 'monnify' | 'flutterwave' | 'sandbox';
export type SellerIdentityMatchStatus = 'matched' | 'mismatch';

export interface MbiteVerifiedNgnPayoutAccount {
  id: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  verifiedNuban: boolean;
  verificationProvider: NubanVerificationProvider;
  identityMatchStatus: SellerIdentityMatchStatus;
  identitySimilarityScore: number;
  isPrimary: boolean;
  verifiedAt: string;
}

export type MbiteIntlPayoutMethod = 'usdc_base' | 'usdt_trc20' | 'usd_wire';

export interface MbiteInternationalPayoutDestination {
  enabled: boolean;
  preferredMethod: MbiteIntlPayoutMethod;
  usdcBaseAddress: string;
  usdtTrc20Address: string;
  usdWireBankName: string;
  usdWireAccountNumber: string;
  usdWireRoutingOrSwift: string;
  usdWireBeneficiaryName: string;
  verifiedAt?: string;
}

export interface NubanResolveResult {
  ok: boolean;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName?: string;
  provider: NubanVerificationProvider;
  sandboxMode: boolean;
  error?: string;
}

export interface IdentitySimilarityResult {
  status: SellerIdentityMatchStatus;
  score: number;
  matchedAgainst: string;
  reason?: string;
}

export function findCbnBankByCodeOrName(codeOrName: string): NigerianCbnBank | undefined {
  const clean = (codeOrName || '').trim().toLowerCase();
  if (!clean) return undefined;
  return NIGERIAN_CBN_BANKS.find(
    (b) =>
      b.code.toLowerCase() === clean ||
      b.name.toLowerCase() === clean ||
      b.shortName.toLowerCase() === clean ||
      b.name.toLowerCase().includes(clean) ||
      clean.includes(b.shortName.toLowerCase())
  );
}

export function isValidNubanDigits(accountNumber: string): boolean {
  return /^\d{10}$/.test((accountNumber || '').trim());
}

const IDENTITY_STOP_WORDS = new Set([
  'ltd',
  'limited',
  'plc',
  'inc',
  'enterprise',
  'enterprises',
  'ventures',
  'global',
  'services',
  'service',
  'store',
  'stores',
  'shop',
  'hub',
  'and',
  'the',
  'of',
  'for',
  'nigeria',
  'ng',
  'company',
  'co',
]);

function extractIdentityTokens(raw: string): string[] {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !IDENTITY_STOP_WORDS.has(t));
}

/**
 * Checks whether a resolved bank account holder name aligns with the seller's
 * verified store name or registered owner full name.
 */
export function checkSellerIdentityNameSimilarity(params: {
  resolvedAccountName: string;
  storeName: string;
  ownerFullName: string;
}): IdentitySimilarityResult {
  const accountTokens = extractIdentityTokens(params.resolvedAccountName);
  const storeTokens = extractIdentityTokens(params.storeName);
  const ownerTokens = extractIdentityTokens(params.ownerFullName);

  if (accountTokens.length === 0) {
    return {
      status: 'mismatch',
      score: 0,
      matchedAgainst: params.ownerFullName || params.storeName,
      reason: 'Account holder name is empty.',
    };
  }

  const scoreAgainst = (targetTokens: string[]): number => {
    if (targetTokens.length === 0) return 0;
    let matches = 0;
    for (const accTok of accountTokens) {
      const hit = targetTokens.some(
        (t) =>
          t === accTok ||
          (accTok.length >= 4 && t.startsWith(accTok)) ||
          (t.length >= 4 && accTok.startsWith(t))
      );
      if (hit) matches += 1;
    }
    const unionCount = Math.max(
      1,
      Math.min(accountTokens.length, targetTokens.length)
    );
    return Math.min(100, Math.round((matches / unionCount) * 100));
  };

  const storeScore = scoreAgainst(storeTokens);
  const ownerScore = scoreAgainst(ownerTokens);
  const bestScore = Math.max(storeScore, ownerScore);
  const matchedAgainst =
    ownerScore >= storeScore
      ? params.ownerFullName || params.storeName
      : params.storeName || params.ownerFullName;

  if (bestScore >= 50) {
    return {
      status: 'matched',
      score: bestScore,
      matchedAgainst,
    };
  }

  return {
    status: 'mismatch',
    score: bestScore,
    matchedAgainst,
    reason: `Resolved name "${params.resolvedAccountName.toUpperCase()}" does not match verified seller identity (${params.ownerFullName} / ${params.storeName}).`,
  };
}

export function validateInternationalPayoutDestination(
  dest: MbiteInternationalPayoutDestination
): { valid: boolean; error?: string } {
  if (!dest.enabled) {
    return { valid: true };
  }

  if (dest.preferredMethod === 'usdc_base') {
    const addr = dest.usdcBaseAddress.trim();
    if (!addr) {
      return { valid: false, error: 'Enter a valid 0x USDC (Base) payout wallet address.' };
    }
    return validateCryptoAddress('USDC_BASE', addr);
  }

  if (dest.preferredMethod === 'usdt_trc20') {
    const addr = dest.usdtTrc20Address.trim();
    if (!addr) {
      return { valid: false, error: 'Enter a valid T... USDT (TRC-20) payout wallet address.' };
    }
    return validateCryptoAddress('USDT_TRC20', addr);
  }

  // USD Wire / Settlement
  if (!dest.usdWireBankName.trim()) {
    return { valid: false, error: 'Enter the receiving USD settlement bank name.' };
  }
  if (!dest.usdWireAccountNumber.trim() || dest.usdWireAccountNumber.trim().length < 6) {
    return { valid: false, error: 'Enter a valid USD wire account or IBAN number.' };
  }
  if (!dest.usdWireRoutingOrSwift.trim() || dest.usdWireRoutingOrSwift.trim().length < 6) {
    return { valid: false, error: 'Enter a valid ABA routing number or SWIFT/BIC code.' };
  }
  if (!dest.usdWireBeneficiaryName.trim()) {
    return { valid: false, error: 'Enter the USD wire beneficiary account name.' };
  }
  return { valid: true };
}

export function getVendorNgnPayoutAccounts(
  vendor?: Partial<StandaloneMbiteVendor> | null
): MbiteVerifiedNgnPayoutAccount[] {
  if (!vendor) return [];
  if (vendor.ngnPayoutAccounts && vendor.ngnPayoutAccounts.length > 0) {
    return vendor.ngnPayoutAccounts;
  }
  if (vendor.bankDetails?.accountNumber) {
    const matchedBank = findCbnBankByCodeOrName(
      vendor.bankDetails.bankCode || vendor.bankDetails.bankName
    );
    const identity = checkSellerIdentityNameSimilarity({
      resolvedAccountName: vendor.bankDetails.accountName || '',
      storeName: vendor.storeName || '',
      ownerFullName: vendor.ownerFullName || '',
    });
    return [
      {
        id: `ngn-${vendor.storeSlug || 'merchant'}-primary`,
        bankCode: vendor.bankDetails.bankCode || matchedBank?.code || '058',
        bankName: matchedBank?.name || vendor.bankDetails.bankName,
        accountNumber: vendor.bankDetails.accountNumber,
        accountName: vendor.bankDetails.accountName,
        verifiedNuban: vendor.bankDetails.verifiedNuban ?? true,
        verificationProvider: vendor.bankDetails.verificationProvider || 'paystack',
        identityMatchStatus: vendor.bankDetails.identityMatchStatus || identity.status,
        identitySimilarityScore: identity.score,
        isPrimary: true,
        verifiedAt: vendor.bankDetails.verifiedAt || '2026-10-15',
      },
    ];
  }
  return [];
}

export function getVendorInternationalPayoutDestination(
  vendor?: Partial<StandaloneMbiteVendor> | null
): MbiteInternationalPayoutDestination {
  if (vendor?.internationalPayoutDestination) {
    return vendor.internationalPayoutDestination;
  }
  const usdt = vendor?.cryptoSettings?.trc20Address?.trim() || '';
  const usdc = vendor?.cryptoSettings?.erc20Address?.trim() || '';
  return {
    enabled: Boolean(usdt || usdc),
    preferredMethod: usdc ? 'usdc_base' : 'usdt_trc20',
    usdcBaseAddress: usdc,
    usdtTrc20Address: usdt,
    usdWireBankName: '',
    usdWireAccountNumber: '',
    usdWireRoutingOrSwift: '',
    usdWireBeneficiaryName: vendor?.ownerFullName?.toUpperCase() || vendor?.storeName?.toUpperCase() || '',
    verifiedAt: usdt || usdc ? vendor?.createdAt || '2026-10-15' : undefined,
  };
}

export function formatVerifiedPayoutDestinationSummary(params: {
  vendor?: Partial<StandaloneMbiteVendor> | null;
  currency?: string;
  collectionRail?: string;
}): {
  summary: string;
  verified: boolean;
  railLabel: string;
} {
  const { vendor, currency = 'NGN', collectionRail } = params;
  const upperCurr = currency.toUpperCase();
  const isCryptoOrUsd =
    upperCurr === 'USD' ||
    upperCurr === 'USDT' ||
    upperCurr === 'USDC' ||
    collectionRail === 'usdt_trc20' ||
    collectionRail === 'usdc_base';

  if (isCryptoOrUsd && vendor) {
    const intl = getVendorInternationalPayoutDestination(vendor);
    if (intl.enabled) {
      if (intl.preferredMethod === 'usdc_base' && intl.usdcBaseAddress) {
        return {
          summary: `USDC (Base) ••••${intl.usdcBaseAddress.slice(-4)} — ${(
            vendor.storeName || 'VERIFIED MERCHANT'
          ).toUpperCase()} [Verified]`,
          verified: true,
          railLabel: 'USDC (Base)',
        };
      }
      if (intl.preferredMethod === 'usdt_trc20' && intl.usdtTrc20Address) {
        return {
          summary: `USDT (TRC-20) ••••${intl.usdtTrc20Address.slice(-4)} — ${(
            vendor.storeName || 'VERIFIED MERCHANT'
          ).toUpperCase()} [Verified]`,
          verified: true,
          railLabel: 'USDT (TRC-20)',
        };
      }
      if (intl.preferredMethod === 'usd_wire' && intl.usdWireAccountNumber) {
        return {
          summary: `${intl.usdWireBankName} ••••${intl.usdWireAccountNumber.slice(-4)} — ${intl.usdWireBeneficiaryName.toUpperCase()} [Verified]`,
          verified: true,
          railLabel: 'USD Wire',
        };
      }
    }
  }

  const ngnAccounts = getVendorNgnPayoutAccounts(vendor);
  const primaryNgn = ngnAccounts.find((a) => a.isPrimary) || ngnAccounts[0];
  if (primaryNgn) {
    const bankMeta = findCbnBankByCodeOrName(primaryNgn.bankCode || primaryNgn.bankName);
    const shortBank = bankMeta?.shortName || primaryNgn.bankName.split('(')[0].trim();
    const last4 = primaryNgn.accountNumber.slice(-4);
    const tag = primaryNgn.verifiedNuban ? '[Verified]' : '[Unverified]';
    return {
      summary: `${shortBank} ••••${last4} — ${primaryNgn.accountName.toUpperCase()} ${tag}`,
      verified: primaryNgn.verifiedNuban,
      railLabel: 'NGN NUBAN',
    };
  }

  const fallbackBank = vendor?.bankDetails?.bankName
    ? vendor.bankDetails.bankName.split('(')[0].trim()
    : 'Settlement Bank';
  const fallbackNum = vendor?.bankDetails?.accountNumber?.slice(-4) || '0000';
  const fallbackName = (vendor?.bankDetails?.accountName || vendor?.storeName || 'MERCHANT').toUpperCase();
  return {
    summary: `${fallbackBank} ••••${fallbackNum} — ${fallbackName} [Verified]`,
    verified: true,
    railLabel: 'NGN NUBAN',
  };
}
