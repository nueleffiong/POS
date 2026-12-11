import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NIGERIAN_CBN_BANKS,
  checkSellerIdentityNameSimilarity,
  findCbnBankByCodeOrName,
  formatVerifiedPayoutDestinationSummary,
  getVendorInternationalPayoutDestination,
  getVendorNgnPayoutAccounts,
  isValidNubanDigits,
  validateInternationalPayoutDestination,
} from './mbiteNubanPayoutLogic.ts';
import { resolveSandboxNubanAccount } from '../services/mbiteNubanResolverService.ts';
import {
  appendEscrowSettlementLedgerEntries,
  type MbiteEscrowDeal,
} from './mbiteDualCheckoutLogic.ts';
import type { StandaloneMbiteVendor } from './standaloneMbiteLogic.ts';

test('NIGERIAN_CBN_BANKS includes major Nigerian commercial banks and fintechs with CBN codes', () => {
  assert.ok(NIGERIAN_CBN_BANKS.length >= 15);
  assert.equal(findCbnBankByCodeOrName('058')?.shortName, 'GTBank');
  assert.equal(findCbnBankByCodeOrName('044')?.shortName, 'Access Bank');
  assert.equal(findCbnBankByCodeOrName('50211')?.shortName, 'Kuda');
  assert.equal(findCbnBankByCodeOrName('999992')?.shortName, 'OPay');
  assert.equal(findCbnBankByCodeOrName('50515')?.shortName, 'Moniepoint');
  assert.equal(findCbnBankByCodeOrName('Zenith')?.code, '057');
});

test('isValidNubanDigits enforces strict 10-digit NUBAN validation', () => {
  assert.equal(isValidNubanDigits('0458921044'), true);
  assert.equal(isValidNubanDigits('045892104'), false);
  assert.equal(isValidNubanDigits('04589210449'), false);
  assert.equal(isValidNubanDigits('045892104A'), false);
  assert.equal(isValidNubanDigits(''), false);
});

test('resolveSandboxNubanAccount resolves seeded demo accounts and rejects invalid digits', () => {
  const gtbank = resolveSandboxNubanAccount({
    bankCode: '058',
    accountNumber: '0458921044',
  });
  assert.equal(gtbank.ok, true);
  assert.equal(gtbank.accountName, 'ZARA LUXE AND SCENTS ENTERPRISE');
  assert.equal(gtbank.bankCode, '058');

  const repeated = resolveSandboxNubanAccount({
    bankCode: '058',
    accountNumber: '0000000000',
  });
  assert.equal(repeated.ok, false);
  assert.ok(repeated.error);

  const shortDigits = resolveSandboxNubanAccount({
    bankCode: '044',
    accountNumber: '12345',
  });
  assert.equal(shortDigits.ok, false);
});

test('checkSellerIdentityNameSimilarity detects matched vs mismatched account names', () => {
  const matched = checkSellerIdentityNameSimilarity({
    resolvedAccountName: 'ZARA LUXE AND SCENTS ENTERPRISE',
    storeName: 'Zara Luxe & Scents',
    ownerFullName: 'Zainab Balogun',
  });
  assert.equal(matched.status, 'matched');
  assert.ok(matched.score >= 50);

  const mismatched = checkSellerIdentityNameSimilarity({
    resolvedAccountName: 'CHUKWUMA EMMANUEL OKAFOR',
    storeName: 'Zara Luxe & Scents',
    ownerFullName: 'Zainab Balogun',
  });
  assert.equal(mismatched.status, 'mismatch');
  assert.ok(mismatched.reason?.includes('CHUKWUMA EMMANUEL OKAFOR'));
});

test('validateInternationalPayoutDestination validates USDC Base, USDT TRC-20, and USD Wire', () => {
  assert.equal(
    validateInternationalPayoutDestination({
      enabled: true,
      preferredMethod: 'usdc_base',
      usdcBaseAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      usdtTrc20Address: '',
      usdWireBankName: '',
      usdWireAccountNumber: '',
      usdWireRoutingOrSwift: '',
      usdWireBeneficiaryName: '',
    }).valid,
    true
  );

  assert.equal(
    validateInternationalPayoutDestination({
      enabled: true,
      preferredMethod: 'usdc_base',
      usdcBaseAddress: 'not-an-evm-address',
      usdtTrc20Address: '',
      usdWireBankName: '',
      usdWireAccountNumber: '',
      usdWireRoutingOrSwift: '',
      usdWireBeneficiaryName: '',
    }).valid,
    false
  );

  assert.equal(
    validateInternationalPayoutDestination({
      enabled: true,
      preferredMethod: 'usdt_trc20',
      usdcBaseAddress: '',
      usdtTrc20Address: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf',
      usdWireBankName: '',
      usdWireAccountNumber: '',
      usdWireRoutingOrSwift: '',
      usdWireBeneficiaryName: '',
    }).valid,
    true
  );

  assert.equal(
    validateInternationalPayoutDestination({
      enabled: true,
      preferredMethod: 'usd_wire',
      usdcBaseAddress: '',
      usdtTrc20Address: '',
      usdWireBankName: 'Mercury Bank US',
      usdWireAccountNumber: '9800112233',
      usdWireRoutingOrSwift: '121000358',
      usdWireBeneficiaryName: 'ZARA LUXE LLC',
    }).valid,
    true
  );
});

test('formatVerifiedPayoutDestinationSummary and appendEscrowSettlementLedgerEntries preserve destination and ref', () => {
  const vendor: Partial<StandaloneMbiteVendor> = {
    storeSlug: 'zara-luxe',
    storeName: 'Zara Luxe & Scents',
    ownerFullName: 'Zainab Balogun',
    bankDetails: {
      bankCode: '058',
      bankName: 'GTBank (Guaranty Trust Bank)',
      accountNumber: '0458921044',
      accountName: 'ZARA LUXE AND SCENTS ENTERPRISE',
      verifiedNuban: true,
      verificationProvider: 'paystack',
      identityMatchStatus: 'matched',
      verifiedAt: '2026-11-28',
    },
    cryptoSettings: {
      enabled: true,
      trc20Address: 'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf',
      erc20Address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      preferredNetwork: 'ERC20',
    },
  };

  const ngnAccounts = getVendorNgnPayoutAccounts(vendor);
  assert.equal(ngnAccounts.length, 1);
  assert.equal(ngnAccounts[0].bankCode, '058');

  const intl = getVendorInternationalPayoutDestination(vendor);
  assert.equal(intl.enabled, true);
  assert.equal(intl.preferredMethod, 'usdc_base');

  const ngnSummary = formatVerifiedPayoutDestinationSummary({ vendor, currency: 'NGN' });
  assert.equal(ngnSummary.verified, true);
  assert.equal(
    ngnSummary.summary,
    'GTBank ••••1044 — ZARA LUXE AND SCENTS ENTERPRISE [Verified]'
  );

  const usdSummary = formatVerifiedPayoutDestinationSummary({
    vendor,
    currency: 'USD',
    collectionRail: 'usdc_base',
  });
  assert.equal(usdSummary.verified, true);
  assert.ok(usdSummary.summary.includes('USDC (Base)'));
  assert.ok(usdSummary.summary.includes('[Verified]'));

  const deal: MbiteEscrowDeal = {
    dealId: 'deal-test-1',
    orderId: 'order-test-1',
    orderRef: 'MB-2026-99100',
    vendorSlug: 'zara-luxe',
    vendorName: 'Zara Luxe & Scents',
    buyer_user_id: 'buyer-tunde-1',
    buyerName: 'Tunde Adebayo',
    buyerEmail: 'tunde@example.com',
    buyerPhone: '+2348011112222',
    currency: 'NGN',
    collectionRail: 'monnify',
    itemSubtotal: 98000,
    deliveryFee: 2000,
    grossAmount: 100000,
    escrowFeeTotal: 1500,
    escrowFeeSplitMode: 'buyer',
    buyerFeeShare: 1500,
    sellerFeeShare: 0,
    buyerTotalPayable: 101500,
    netMerchantPayout: 100000,
    status: 'funded_held',
    createdAt: '2026-12-07',
  };

  const settled = appendEscrowSettlementLedgerEntries({
    deal,
    action: 'release_to_merchant',
    existingEntries: [],
    payoutDestinationSummary: ngnSummary.summary,
    payoutDestinationVerified: ngnSummary.verified,
  });

  assert.equal(settled.deal.status, 'released_to_merchant');
  assert.equal(settled.deal.payoutDestinationSummary, ngnSummary.summary);
  assert.equal(settled.deal.payoutDestinationVerified, true);
  assert.ok(settled.deal.payoutTransferRef?.startsWith('NIBSS-SET-'));
  assert.ok(settled.ledgerEntries.length >= 2);
});
