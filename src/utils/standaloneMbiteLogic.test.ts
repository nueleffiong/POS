import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeMbiteStoreSlug,
  validateVendorStep1Credentials,
  validateVendorStep2Kyc,
  computeStandaloneVendorAnalytics,
  formatStandaloneMbiteWhatsAppCheckout,
  canAccessMbiteSuperAdmin,
  computeMbiteSuperAdminKpis,
  filterMbiteAdminStores,
  applyMbiteStorePlanChange,
  toggleMbiteStoreSuspension,
  deleteMbiteStoreById,
  unpublishFlaggedModerationItem,
  INITIAL_STANDALONE_VENDORS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_ORDERS,
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_MBITE_MODERATION_QUEUE,
} from './standaloneMbiteLogic';

describe('Standalone Mbite Storefront SaaS & Anti-Fraud KYC Logic', () => {
  it('sanitizes store URL slugs and validates Step 1 account credentials', () => {
    assert.equal(sanitizeMbiteStoreSlug('Zara Luxe & Scents Lagos!'), 'zara-luxe-scents-lagos');

    const step1Valid = validateVendorStep1Credentials({
      storeName: 'Bella Hair Studio',
      ownerFullName: 'Bella Okafor',
      email: 'bella@hairstudio.ng',
      whatsappPhone: '08031234567',
      password: 'securePassword1',
      storeSlug: 'bella-hair-studio',
    });
    assert.equal(step1Valid.valid, true);
    assert.equal(step1Valid.normalizedSlug, 'bella-hair-studio');

    const reservedSlugCheck = validateVendorStep1Credentials({
      storeName: 'Dashboard Store',
      ownerFullName: 'Bella Okafor',
      email: 'bella@hairstudio.ng',
      whatsappPhone: '08031234567',
      password: 'securePassword1',
      storeSlug: 'dashboard',
    });
    assert.equal(reservedSlugCheck.valid, false);
    assert.ok(reservedSlugCheck.error?.includes('reserved'));
  });

  it('validates Step 2 Anti-Fraud KYC (BVN/NIN/CAC toggle) and 10-digit bank account details', () => {
    const missingBvnWhenMandatory = validateVendorStep2Kyc({
      kycMandatory: true,
      kycVerificationType: 'BVN',
      kycIdNumber: '',
      bankName: 'GTBank',
      accountNumber: '0123456789',
      accountName: 'BELLA HAIR STUDIO',
    });
    assert.equal(missingBvnWhenMandatory.valid, false);

    const optionalKycAllowed = validateVendorStep2Kyc({
      kycMandatory: false,
      kycVerificationType: 'NIN',
      kycIdNumber: '',
      bankName: 'Moniepoint MFB',
      accountNumber: '8091234567',
      accountName: 'BELLA HAIR STUDIO',
    });
    assert.equal(optionalKycAllowed.valid, true);

    const invalidBankAccount = validateVendorStep2Kyc({
      kycMandatory: true,
      kycVerificationType: 'BVN',
      kycIdNumber: '22345678901',
      bankName: 'Access Bank',
      accountNumber: '12345',
      accountName: 'BELLA HAIR STUDIO',
    });
    assert.equal(invalidBankAccount.valid, false);
    assert.ok(invalidBankAccount.error?.includes('10-digit'));
  });

  it('computes standalone vendor analytics (Total Sales, Pending Transactions, Pending Payments, Click-Throughs)', () => {
    const metrics = computeStandaloneVendorAnalytics(INITIAL_STANDALONE_ORDERS, 1428);
    assert.equal(metrics.totalSalesAmount, 236500);
    assert.equal(metrics.pendingSalesTransactions, 2);
    assert.equal(metrics.pendingCustomerPayments, 137500);
    assert.equal(metrics.storefrontClickThroughs, 1428);
  });

  it('generates 1-click WhatsApp checkout payload with itemized breakdown and verified vendor bank details', () => {
    const vendor = INITIAL_STANDALONE_VENDORS[0];
    const checkout = formatStandaloneMbiteWhatsAppCheckout({
      vendor,
      buyerName: 'Funke Akindele',
      buyerPhone: '08051122334',
      deliveryAddress: '10 Admiralty Way, Lekki Phase 1, Lagos',
      buyerNote: 'Call before delivery',
      items: [
        { product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 2 },
        { product: INITIAL_STANDALONE_PRODUCTS[3], quantity: 1 },
      ],
    });

    assert.equal(checkout.totalAmount, 106500);
    assert.equal(checkout.itemCount, 3);
    assert.ok(checkout.whatsappUrl.startsWith('https://wa.me/2348094421180?text='));
    assert.ok(checkout.messageText.includes('Zara Luxe & Scents Lagos'));
    assert.ok(checkout.messageText.includes('GTBank (Guaranty Trust Bank)'));
    assert.ok(checkout.messageText.includes('0458921044'));
    assert.ok(checkout.messageText.includes('ZARA LUXE AND SCENTS ENTERPRISE'));
    assert.ok(checkout.messageText.includes('10 Admiralty Way, Lekki Phase 1, Lagos'));
  });

  it('enforces paysyncos_internal_admin role guard and computes Mbite Super Admin KPIs accurately', () => {
    assert.equal(canAccessMbiteSuperAdmin('paysyncos_internal_admin'), true);
    assert.equal(canAccessMbiteSuperAdmin('owner'), false);
    assert.equal(canAccessMbiteSuperAdmin('cashier'), false);
    assert.equal(canAccessMbiteSuperAdmin(null), false);

    const kpis = computeMbiteSuperAdminKpis(
      INITIAL_STANDALONE_VENDORS,
      INITIAL_STANDALONE_PRODUCTS,
      INITIAL_MBITE_PRICING_PLANS
    );
    // 3 Active stores: 2 Pro (3500 * 2 = 7000) + 1 Starter (2000) = 9000 NGN MRR
    assert.equal(kpis.totalActiveStores, 3);
    assert.equal(kpis.monthlyRecurringRevenueNgn, 9000);
    assert.equal(kpis.totalProductsHosted, 11);
    assert.equal(kpis.pendingCustomDomainRequests, 3);
  });

  it('filters stores directory, switches plan tiers, toggles store suspension, deletes stores, and unpublishes flagged moderation items', () => {
    const activeOnly = filterMbiteAdminStores(INITIAL_STANDALONE_VENDORS, '', 'Active');
    assert.equal(activeOnly.length, 3);

    const searchBySlug = filterMbiteAdminStores(INITIAL_STANDALONE_VENDORS, 'kicks-abuja', 'All');
    assert.equal(searchBySlug.length, 1);
    assert.equal(searchBySlug[0].storeName, 'Kicks & Streetwear Abuja');

    const tierChanged = applyMbiteStorePlanChange(
      INITIAL_STANDALONE_VENDORS,
      'vendor-amaka-03',
      'Pro'
    );
    assert.equal(tierChanged.find((v) => v.id === 'vendor-amaka-03')?.planTier, 'Pro');

    const { updatedVendors: suspendedVendors, newStatus } = toggleMbiteStoreSuspension(
      INITIAL_STANDALONE_VENDORS,
      'vendor-zara-01'
    );
    assert.equal(newStatus, 'Suspended');
    assert.equal(suspendedVendors.find((v) => v.id === 'vendor-zara-01')?.status, 'Suspended');

    const { updatedVendors: afterDelete, updatedProducts: prodsAfterDelete } = deleteMbiteStoreById(
      INITIAL_STANDALONE_VENDORS,
      INITIAL_STANDALONE_PRODUCTS,
      'vendor-gadget-04'
    );
    assert.equal(afterDelete.length, INITIAL_STANDALONE_VENDORS.length - 1);
    assert.equal(prodsAfterDelete.some((p) => p.vendorSlug === 'naija-gadget-plug'), false);

    const modResult = unpublishFlaggedModerationItem(
      INITIAL_MBITE_MODERATION_QUEUE,
      INITIAL_STANDALONE_PRODUCTS,
      INITIAL_STANDALONE_VENDORS,
      'mod-flag-01'
    );
    assert.equal(
      modResult.updatedModeration.find((m) => m.id === 'mod-flag-01')?.status,
      'unpublished'
    );
    assert.equal(
      modResult.updatedProducts.find((p) => p.id === 'mb-prod-11')?.isUnpublishedByAdmin,
      true
    );
  });
});
