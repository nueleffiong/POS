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
  createMbiteSupportTicket,
  appendMbiteSupportMessage,
  updateMbiteSupportTicketStatus,
  filterMbiteSupportTickets,
  computeMbiteSupportCounts,
  normalizeStandaloneMbiteVendor,
  convertMbiteAmount,
  evaluateMbiteCoupon,
  computeMbiteCheckoutBreakdown,
  buildWhatsAppCartRecoveryLink,
  releaseMbiteEscrowFunds,
  flagMbiteEscrowDispute,
  buildMbiteCustomerCrmProfiles,
  generateMbiteWhatsAppCampaignPayloads,
  findMbiteOrderByRefOrId,
  getMbiteOrderTrackingBadge,
  appendMbiteOrderChatMessage,
  markMbiteOrderChatReadByVendor,
  computeMbiteVendorUnreadOrderChatsCount,
  submitMbiteOrderDispute,
  createMbiteDisputeSupportTicket,
  DEFAULT_MBITE_DELIVERY_ZONES,
  DEFAULT_MBITE_MARKETING_CONFIG,
  INITIAL_STANDALONE_VENDORS,
  INITIAL_STANDALONE_PRODUCTS,
  INITIAL_STANDALONE_ORDERS,
  INITIAL_MBITE_PRICING_PLANS,
  INITIAL_MBITE_MODERATION_QUEUE,
  INITIAL_MBITE_SUPPORT_TICKETS,
  MBITE_BRAND_ACCENT_THEMES,
  getMbiteBrandThemePalette,
  updateVendorBrandingConfig,
  buildMbiteSocialCheckoutUrl,
  formatMbiteSocialDmSnippet,
  parseMbiteStorefrontQueryParams,
  resolveMbiteAutocartProduct,
  computeStorefrontExpiringLoyaltyPoints,
  INITIAL_STOREFRONT_LOYALTY_HISTORY,
  getRecentStorefrontLoyaltyHistory,
  appendStorefrontLoyaltyTransactions,
  filterStandaloneCatalogProducts,
} from './standaloneMbiteLogic';
import {
  DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
  calculateEscrowBreakdown,
  routeEscrowSplitPayment,
  computeSuperAdminEscrowTelemetry,
  logVendorDispatchTelemetry,
  resolveSuperAdminEscrowArbitration,
  getNormalizedEscrowStatus,
  getEscrowDisplayStatusLabel,
} from './escrow';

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

  it('computes standalone vendor analytics (Total Sales, Pending Transactions, Pending Payments, Escrow Vault, Click-Throughs)', () => {
    const zaraOrders = INITIAL_STANDALONE_ORDERS.filter((o) => o.vendorSlug === 'zara-luxe-lagos');
    const metrics = computeStandaloneVendorAnalytics(zaraOrders, 1428);
    assert.equal(metrics.totalSalesAmount, 236500);
    assert.equal(metrics.pendingSalesTransactions, 2);
    assert.equal(metrics.pendingCustomerPayments, 137500);
    assert.equal(metrics.escrowHeldCount, 1);
    assert.equal(metrics.escrowHeldAmount, 65650);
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
    assert.equal(kpis.totalProductsHosted, 13);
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

  it('creates support tickets, handles real-time merchant & super admin replies, transitions statuses, and computes inbox counts', () => {
    const vendor = INITIAL_STANDALONE_VENDORS[0];
    const newTicket = createMbiteSupportTicket({
      vendor,
      subject: 'Need help updating my Instagram bio link',
      category: 'General Help',
      initialMessage: 'How do I shorten my Mbite storefront link?',
    });

    assert.equal(newTicket.status, 'Open');
    assert.equal(newTicket.unreadByAdmin, true);
    assert.equal(newTicket.unreadByMerchant, false);
    assert.equal(newTicket.messages.length, 1);

    let list = [newTicket, ...INITIAL_MBITE_SUPPORT_TICKETS];
    const countsBeforeReply = computeMbiteSupportCounts(list);
    assert.equal(countsBeforeReply.open, 2);
    assert.equal(countsBeforeReply.inProgress, 1);
    assert.equal(countsBeforeReply.resolved, 1);
    assert.equal(countsBeforeReply.activeCount, 3);

    // Super Admin reply automatically moves Open -> In Progress and flags unreadByMerchant
    list = appendMbiteSupportMessage(list, {
      ticketId: newTicket.id,
      senderRole: 'super_admin',
      senderName: 'Mbite Support Desk',
      body: 'Use mbite.store/zara-luxe-lagos directly in your Instagram bio!',
    });

    const afterAdminReply = list.find((t) => t.id === newTicket.id)!;
    assert.equal(afterAdminReply.status, 'In Progress');
    assert.equal(afterAdminReply.unreadByAdmin, false);
    assert.equal(afterAdminReply.unreadByMerchant, true);
    assert.equal(afterAdminReply.messages.length, 2);

    // 1-click Resolve Ticket
    list = updateMbiteSupportTicketStatus(list, newTicket.id, 'Resolved');
    assert.equal(list.find((t) => t.id === newTicket.id)?.status, 'Resolved');

    // Merchant follow-up reopens Resolved -> In Progress
    list = appendMbiteSupportMessage(list, {
      ticketId: newTicket.id,
      senderRole: 'merchant',
      senderName: vendor.ownerFullName,
      body: 'Thanks, one more question about custom domains!',
    });
    assert.equal(list.find((t) => t.id === newTicket.id)?.status, 'In Progress');
    assert.equal(list.find((t) => t.id === newTicket.id)?.unreadByAdmin, true);

    // Filtering by store name & status
    const filtered = filterMbiteSupportTickets(
      list,
      INITIAL_STANDALONE_VENDORS,
      'Zara Luxe',
      'In Progress'
    );
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, newTicket.id);
  });

  it('generates WhatsApp cart recovery reminders for Pending WhatsApp Transfer orders', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const pendingOrder = INITIAL_STANDALONE_ORDERS.find(
      (o) => o.paymentStatus === 'Pending WhatsApp Transfer'
    );
    assert.ok(pendingOrder);

    const reminder = buildWhatsAppCartRecoveryLink({
      order: pendingOrder,
      vendor,
    });
    assert.ok(
      reminder.messageText.includes(
        `Hi ${pendingOrder.buyerName}, we noticed you started an order for ${vendor.storeName}. Would you like us to hold your items before stock runs out? Click here to complete your order:`
      )
    );
    assert.ok(reminder.messageText.includes(`https://mbite.store/${vendor.storeSlug}`));
    assert.ok(reminder.whatsappUrl.startsWith('https://wa.me/2347068823310?text='));
  });

  it('computes multi-currency checkout, delivery zone fees, discount coupons (SAVE10/FREESHIP), and USDT crypto payload', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const items = [
      { product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 1 }, // 38,500 NGN
      { product: INITIAL_STANDALONE_PRODUCTS[1], quantity: 1 }, // 65,000 NGN -> Subtotal = 103,500 NGN
    ];
    const zone2 = DEFAULT_MBITE_DELIVERY_ZONES[1]; // Zone 2: Outskirts = 4,500 NGN

    // Percentage coupon SAVE10 in NGN with Zone 2 delivery
    const ngnBreakdown = computeMbiteCheckoutBreakdown({
      items,
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      deliveryZone: zone2,
      couponCode: 'save10',
      coupons: DEFAULT_MBITE_MARKETING_CONFIG.coupons,
    });
    assert.equal(ngnBreakdown.subtotal, 103500);
    assert.equal(ngnBreakdown.discountAmount, 10350);
    assert.equal(ngnBreakdown.netDeliveryFee, 4500);
    assert.equal(ngnBreakdown.finalTotal, 97650);

    // Free shipping coupon FREESHIP waives Zone 2 delivery fee
    const freeshipBreakdown = computeMbiteCheckoutBreakdown({
      items,
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      deliveryZone: zone2,
      couponCode: 'FREESHIP',
      coupons: DEFAULT_MBITE_MARKETING_CONFIG.coupons,
    });
    assert.equal(freeshipBreakdown.shippingDiscount, 4500);
    assert.equal(freeshipBreakdown.netDeliveryFee, 0);
    assert.equal(freeshipBreakdown.finalTotal, 103500);

    // Invalid coupon check
    const badCoupon = evaluateMbiteCoupon({
      code: 'FAKE99',
      coupons: DEFAULT_MBITE_MARKETING_CONFIG.coupons,
      subtotalInDisplayCurrency: 103500,
      deliveryFeeInDisplayCurrency: 4500,
    });
    assert.equal(badCoupon.valid, false);
    assert.ok(badCoupon.error?.includes('invalid'));

    // Multi-currency conversion (103,500 NGN -> USD at 1600 = $64.69) + Crypto payment
    const usdConverted = convertMbiteAmount({
      amountInBase: 16000,
      fromCurrency: 'NGN',
      toCurrency: 'USD',
    });
    assert.equal(usdConverted, 10);

    const cryptoCheckout = formatStandaloneMbiteWhatsAppCheckout({
      vendor,
      buyerName: 'Amaka Johnson',
      buyerPhone: '08051112222',
      deliveryAddress: 'Lekki Phase 1, Lagos',
      items,
      displayCurrency: 'USD',
      paymentMethod: 'USDT/USDC Crypto Payment',
      cryptoNetwork: 'TRC20',
      deliveryZone: zone2,
      couponCode: 'SAVE10',
    });
    assert.equal(cryptoCheckout.currency, 'USD');
    assert.equal(cryptoCheckout.appliedCouponCode, 'SAVE10');
    assert.ok(cryptoCheckout.messageText.includes('USDT/USDC Crypto Payment'));
    assert.ok(cryptoCheckout.messageText.includes(vendor.cryptoSettings!.trc20Address));
    assert.ok(cryptoCheckout.messageText.includes('Zone 2: Outskirts'));
  });

  it('calculates +1% Mbite Escrow vault fee, formats escrow WhatsApp checkout, and releases/disputes escrow_held orders', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const items = [{ product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 1 }]; // 38,500 NGN
    const zone1 = DEFAULT_MBITE_DELIVERY_ZONES[0]; // 2,000 NGN -> pre-escrow 40,500 NGN

    const escrowCheckout = formatStandaloneMbiteWhatsAppCheckout({
      vendor,
      buyerName: 'Adaeze Obi',
      buyerPhone: '08039991111',
      deliveryAddress: 'Victoria Island, Lagos',
      items,
      displayCurrency: 'NGN',
      deliveryZone: zone1,
      escrowSelected: true,
    });

    assert.equal(escrowCheckout.escrowProtected, true);
    // 1% fee on item_subtotal (38,500 * 1% = 385); Total = 38,500 + 385 + 2,000 = 40,885
    assert.equal(escrowCheckout.escrowFee, 385);
    assert.equal(escrowCheckout.totalAmount, 40885);
    assert.ok(escrowCheckout.splitRouting);
    assert.equal(escrowCheckout.splitRouting?.status, 'escrow_held');
    assert.equal(escrowCheckout.splitRouting?.heldPrincipalAmount, 40500);
    assert.equal(escrowCheckout.splitRouting?.platformFeeCaptured, 385);
    assert.ok(escrowCheckout.messageText.includes('Mbite Escrow Vault Fee (1%)'));
    assert.ok(escrowCheckout.messageText.includes('status: escrow_held'));

    // Release existing escrow_held order (#MB-89402)
    const zaraOrders = INITIAL_STANDALONE_ORDERS.filter((o) => o.vendorSlug === 'zara-luxe-lagos');
    const escrowOrder = zaraOrders.find((o) => o.paymentStatus === 'escrow_held');
    assert.ok(escrowOrder);
    const released = releaseMbiteEscrowFunds(zaraOrders, escrowOrder.id);
    const updatedOrder = released.find((o) => o.id === escrowOrder.id)!;
    assert.equal(updatedOrder.paymentStatus, 'paid');
    assert.equal(updatedOrder.escrowStatus, 'released');
    assert.equal(updatedOrder.settlementStatusLabel, 'Settled / Completed');

    const postReleaseMetrics = computeStandaloneVendorAnalytics(released, 1428);
    assert.equal(postReleaseMetrics.escrowHeldCount, 0);
    assert.equal(postReleaseMetrics.escrowHeldAmount, 0);
    assert.equal(postReleaseMetrics.totalSalesAmount, 236500 + 65650);
    assert.equal(postReleaseMetrics.escrowReleasedAmount, 65000);

    // Flag dispute on held order -> sets escrowStatus to escrow_frozen
    const disputed = flagMbiteEscrowDispute(
      zaraOrders,
      escrowOrder.id,
      'Item size mismatch'
    );
    assert.equal(disputed.find((o) => o.id === escrowOrder.id)?.escrowStatus, 'escrow_frozen');
  });

  it('compiles CRM behavioral segments (Active vs Lapsed >30 days) and generates targeted WhatsApp broadcast payloads', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const crmProfiles = buildMbiteCustomerCrmProfiles(INITIAL_STANDALONE_ORDERS, 'NGN');

    assert.equal(crmProfiles.length, 2); // Chioma (active, 2d ago) & Tosin (lapsed, 38d ago)
    const activeBuyer = crmProfiles.find((c) => c.customerName === 'Chioma Nwosu')!;
    const lapsedBuyer = crmProfiles.find((c) => c.customerName === 'Tosin Adewale')!;

    assert.equal(activeBuyer.segment, 'active');
    assert.equal(activeBuyer.totalSpent, 106500);
    assert.equal(lapsedBuyer.segment, 'lapsed');
    assert.ok(lapsedBuyer.daysSinceLastPurchase > 30);

    // Target Lapsed segment with We Missed You 10% Off template
    const lapsedPayloads = generateMbiteWhatsAppCampaignPayloads({
      vendor,
      customers: crmProfiles,
      targetSegment: 'lapsed',
      targetCategory: 'All Categories',
      templateId: 'we_missed_you',
      promoCode: 'SAVE10',
    });
    assert.equal(lapsedPayloads.length, 1);
    assert.equal(lapsedPayloads[0].customer.customerName, 'Tosin Adewale');
    assert.ok(lapsedPayloads[0].messageText.includes('Hi Tosin, we missed you'));
    assert.ok(lapsedPayloads[0].messageText.includes('SAVE10'));
    assert.ok(lapsedPayloads[0].whatsappUrl.startsWith('https://wa.me/2348092217765?text='));

    // Filter by Product Category ("Perfumes & Oud" -> matches Chioma only)
    const categoryPayloads = generateMbiteWhatsAppCampaignPayloads({
      vendor,
      customers: crmProfiles,
      targetSegment: 'all',
      targetCategory: 'Perfumes & Oud',
      templateId: 'flash_sale',
      promoCode: 'SAVE10',
    });
    assert.equal(categoryPayloads.length, 1);
    assert.equal(categoryPayloads[0].customer.customerName, 'Chioma Nwosu');
    assert.ok(categoryPayloads[0].messageText.includes('Flash Sale Alert'));
  });

  it('resolves order tracking lookup, status badges, and order-locked buyer/vendor chat', () => {
    const matchedWithHash = findMbiteOrderByRefOrId(INITIAL_STANDALONE_ORDERS, '#mb-89402');
    assert.ok(matchedWithHash);
    assert.equal(matchedWithHash.orderRef, 'MB-89402');

    const badgeDispatched = getMbiteOrderTrackingBadge(matchedWithHash);
    assert.equal(badgeDispatched.statusKey, 'dispatched');
    assert.equal(badgeDispatched.label, 'Dispatched');

    const withBuyerMsg = appendMbiteOrderChatMessage(INITIAL_STANDALONE_ORDERS, {
      orderId: matchedWithHash.id,
      senderRole: 'buyer',
      senderName: matchedWithHash.buyerName,
      body: 'Rider just called, arriving in 15 mins!',
    });
    const updated = findMbiteOrderByRefOrId(withBuyerMsg, 'MB-89402')!;
    assert.equal(updated.orderMessages?.length, (matchedWithHash.orderMessages?.length || 0) + 1);
    assert.equal(updated.orderMessages?.[updated.orderMessages.length - 1].senderRole, 'buyer');

    // Empty chat message should be a no-op
    const unchanged = appendMbiteOrderChatMessage(withBuyerMsg, {
      orderId: matchedWithHash.id,
      senderRole: 'buyer',
      senderName: matchedWithHash.buyerName,
      body: '   ',
    });
    assert.equal(
      findMbiteOrderByRefOrId(unchanged, 'MB-89402')?.orderMessages?.length,
      updated.orderMessages?.length
    );

    assert.equal(findMbiteOrderByRefOrId(INITIAL_STANDALONE_ORDERS, 'MB-00000'), null);
  });

  it('submits buyer dispute with reason and evidence, freezes escrow (escrow_frozen), creates support ticket, and handles Super Admin arbitration', () => {
    const escrowOrder = findMbiteOrderByRefOrId(INITIAL_STANDALONE_ORDERS, 'MB-89402')!;
    const vendor = INITIAL_STANDALONE_VENDORS[0];

    // Submit dispute with reason and evidence
    const disputedOrders = submitMbiteOrderDispute(INITIAL_STANDALONE_ORDERS, {
      orderId: escrowOrder.id,
      reason: 'Wrong item, size, or variant delivered',
      evidence: 'Received size Medium instead of XL; attached unboxing photo.',
      attachmentName: 'unboxing-photo.jpg',
    });
    const disputedOrder = findMbiteOrderByRefOrId(disputedOrders, 'MB-89402')!;
    assert.equal(disputedOrder.escrowStatus, 'escrow_frozen');
    assert.equal(disputedOrder.paymentStatus, 'escrow_frozen');
    assert.equal(disputedOrder.escrowDisputeEvidence, 'Received size Medium instead of XL; attached unboxing photo.');
    assert.equal(disputedOrder.escrowDisputeAttachmentName, 'unboxing-photo.jpg');
    assert.equal(getNormalizedEscrowStatus(disputedOrder), 'escrow_frozen');
    assert.ok(getMbiteOrderTrackingBadge(disputedOrder).label.includes('escrow_frozen'));

    // Automatically open formal support ticket linked to disputed order
    const createdTicket = createMbiteDisputeSupportTicket({
      order: disputedOrder,
      vendor,
      reason: 'Wrong item, size, or variant delivered',
      evidence: 'Received size Medium instead of XL; attached unboxing photo.',
      attachmentName: 'unboxing-photo.jpg',
    });
    assert.equal(createdTicket.orderRef, 'MB-89402');
    assert.equal(createdTicket.category, 'Escrow Dispute');

    // Release funds transitions badge to Settled / Completed
    const releasedOrders = releaseMbiteEscrowFunds(INITIAL_STANDALONE_ORDERS, escrowOrder.id);
    const releasedOrder = findMbiteOrderByRefOrId(releasedOrders, 'MB-89402')!;
    assert.equal(releasedOrder.paymentStatus, 'paid');
    assert.equal(getMbiteOrderTrackingBadge(releasedOrder).label, 'Settled / Completed');

    // Super Admin Escrow Telemetry & Arbitration Rulings (Vendor Win vs Buyer Refund)
    const telemetry = computeSuperAdminEscrowTelemetry(
      disputedOrders,
      (amt) => amt,
      'NGN'
    );
    assert.equal(telemetry.totalEscrowTransactions, 2);
    assert.equal(telemetry.platformEscrowFeesCollected, 650 + 1450);

    // 1) Rule in favor of Vendor (Release Funds)
    const vendorRuling = resolveSuperAdminEscrowArbitration({
      orders: disputedOrders,
      supportTickets: [createdTicket, ...INITIAL_MBITE_SUPPORT_TICKETS],
      vendors: INITIAL_STANDALONE_VENDORS,
      orderId: 'MB-89402',
      decision: 'release_to_vendor',
      adminNotes: 'Signed waybill GIGL-LAG-89402 verified.',
      timestampLabel: '2026-11-14 14:00',
    });
    assert.equal(vendorRuling.resolvedOrder?.escrowStatus, 'released');
    assert.equal(vendorRuling.resolvedOrder?.paymentStatus, 'paid');
    assert.equal(vendorRuling.resolvedOrder?.settlementStatusLabel, 'Settled / Completed');
    assert.equal(
      vendorRuling.supportTickets.find((t) => t.id === createdTicket.id)?.status,
      'Resolved'
    );

    // 2) Issue Refund to Buyer (From Vault) on #MB-89510
    const buyerRefundRuling = resolveSuperAdminEscrowArbitration({
      orders: vendorRuling.orders,
      supportTickets: vendorRuling.supportTickets,
      vendors: INITIAL_STANDALONE_VENDORS,
      orderId: 'MB-89510',
      decision: 'refund_to_buyer',
      adminNotes: 'Unboxing photo confirmed EU 42 mismatch.',
      timestampLabel: '2026-11-14 14:05',
    });
    assert.equal(buyerRefundRuling.resolvedOrder?.escrowStatus, 'refunded');
    assert.equal(buyerRefundRuling.resolvedOrder?.paymentStatus, 'refunded');
    assert.equal(getNormalizedEscrowStatus(buyerRefundRuling.resolvedOrder!), 'refunded');
  });

  it('logs vendor courier dispatch telemetry and syncs two-way buyer/vendor order-locked chat', () => {
    const zaraOrders = INITIAL_STANDALONE_ORDERS.filter((o) => o.vendorSlug === 'zara-luxe-lagos');
    assert.equal(computeMbiteVendorUnreadOrderChatsCount(zaraOrders), 1);

    // Vendor logs dispatch receipt & waybill on #MB-89315
    const afterDispatch = logVendorDispatchTelemetry(zaraOrders, {
      orderId: 'mb-ord-104',
      courierName: 'Kwik Delivery Lagos',
      trackingWaybill: 'KWIK-LAG-7721',
      dispatchReceiptRef: 'DSP-KWIK-7721',
      vendorStoreName: 'Zara Luxe & Scents Lagos',
      timestampLabel: '2026-11-14 11:30',
    });
    const dispatchedOrd = findMbiteOrderByRefOrId(afterDispatch, 'MB-89315')!;
    assert.equal(dispatchedOrd.fulfillmentStatus, 'dispatched');
    assert.equal(dispatchedOrd.trackingWaybill, 'KWIK-LAG-7721');
    assert.equal(dispatchedOrd.dispatchReceiptRef, 'DSP-KWIK-7721');

    // Vendor opens order chat -> clears unreadByVendor
    const afterRead = markMbiteOrderChatReadByVendor(zaraOrders, 'mb-ord-105');
    assert.equal(computeMbiteVendorUnreadOrderChatsCount(afterRead), 0);
    assert.equal(findMbiteOrderByRefOrId(afterRead, 'MB-89402')?.unreadByVendor, false);

    // Vendor chats back to customer -> appends vendor message, keeps unreadByVendor false, flags unreadByBuyer
    const afterVendorReply = appendMbiteOrderChatMessage(afterRead, {
      orderId: 'mb-ord-105',
      senderRole: 'vendor',
      senderName: 'Zara Luxe & Scents Lagos',
      body: 'Noted Ngozi! Rider has your instruction to call 10 mins ahead.',
    });
    const orderAfterVendor = findMbiteOrderByRefOrId(afterVendorReply, 'MB-89402')!;
    const lastMsg = orderAfterVendor.orderMessages?.[orderAfterVendor.orderMessages.length - 1];
    assert.equal(lastMsg?.senderRole, 'vendor');
    assert.equal(lastMsg?.senderName, 'Zara Luxe & Scents Lagos');
    assert.equal(orderAfterVendor.unreadByVendor, false);
    assert.equal(orderAfterVendor.unreadByBuyer, true);

    // New buyer message on another order flags unreadByVendor again
    const afterAnotherBuyerMsg = appendMbiteOrderChatMessage(afterVendorReply, {
      orderId: 'mb-ord-103',
      senderRole: 'buyer',
      senderName: 'Halima Ibrahim',
      body: 'Hi, I just completed my bank transfer—please confirm receipt!',
    });
    assert.equal(computeMbiteVendorUnreadOrderChatsCount(afterAnotherBuyerMsg), 1);
    assert.equal(findMbiteOrderByRefOrId(afterAnotherBuyerMsg, 'MB-89120')?.unreadByVendor, true);
  });

  it('routes escrow checkout to Mbite Official Central Escrow Accounts, logs escrow_funded telemetry, and resolves payouts/refunds', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const items = [{ product: INITIAL_STANDALONE_PRODUCTS[0], quantity: 1 }]; // 38,500 NGN
    const zone1 = DEFAULT_MBITE_DELIVERY_ZONES[0]; // 2,000 NGN

    const customCentralAccounts = {
      ...DEFAULT_PLATFORM_ESCROW_ACCOUNTS,
      bankAccounts: [
        {
          id: 'custom-bank-1',
          bankName: 'Moniepoint MFB (Mbite Escrow Vault)',
          accountNumber: '0123456789',
          accountName: 'MBITE ESCROW VAULT SETTLEMENT LTD',
          isPrimary: true,
        },
      ],
    };

    const centralCheckout = formatStandaloneMbiteWhatsAppCheckout({
      vendor,
      buyerName: 'Kemi Adetiba',
      buyerPhone: '08071234567',
      deliveryAddress: 'Ikoyi, Lagos',
      items,
      displayCurrency: 'NGN',
      deliveryZone: zone1,
      escrowSelected: true,
      platformEscrowAccounts: customCentralAccounts,
      paymentReference: 'MON-TRF-554433',
      initialEscrowStatus: 'escrow_funded',
    });

    assert.equal(centralCheckout.escrowProtected, true);
    assert.equal(centralCheckout.escrowFee, 385);
    assert.equal(centralCheckout.totalAmount, 40885);
    assert.equal(centralCheckout.splitRouting?.status, 'escrow_funded');
    assert.ok(centralCheckout.messageText.includes('Moniepoint MFB (Mbite Escrow Vault)'));
    assert.ok(centralCheckout.messageText.includes('0123456789'));
    assert.ok(centralCheckout.messageText.includes('MON-TRF-554433'));
    assert.ok(!centralCheckout.messageText.includes(vendor.bankDetails.accountNumber));

    assert.equal(getEscrowDisplayStatusLabel('escrow_funded'), 'Funded');
    assert.equal(getEscrowDisplayStatusLabel('escrow_held'), 'Held');
    assert.equal(getEscrowDisplayStatusLabel('released'), 'Released');
    assert.equal(getEscrowDisplayStatusLabel('refunded'), 'Refunded');
    assert.equal(getEscrowDisplayStatusLabel('escrow_frozen'), 'Disputed');

    const fundedOrder = {
      id: 'mb-ord-funded-test',
      orderRef: centralCheckout.orderRef,
      vendorSlug: vendor.storeSlug,
      buyerName: 'Kemi Adetiba',
      buyerPhone: '08071234567',
      deliveryAddress: 'Ikoyi, Lagos',
      items,
      totalAmount: centralCheckout.totalAmount,
      paymentStatus: 'escrow_funded' as const,
      currency: 'NGN',
      escrowProtected: true,
      escrowFee: centralCheckout.escrowFee,
      escrowStatus: 'escrow_funded' as const,
      vaultId: centralCheckout.splitRouting?.vaultId,
      vaultHeldPrincipal: centralCheckout.splitRouting?.heldPrincipalAmount,
      platformFeeCaptured: centralCheckout.splitRouting?.platformFeeCaptured,
      transferReceiptRef: 'MON-TRF-554433',
      whatsappMessageText: centralCheckout.messageText,
      whatsappUrl: centralCheckout.whatsappUrl,
      createdAt: Date.now(),
    };

    const telemetry = computeSuperAdminEscrowTelemetry(
      [fundedOrder, ...INITIAL_STANDALONE_ORDERS],
      (amt) => amt,
      'NGN'
    );
    assert.equal(telemetry.fundedOrdersCount, 1);
    assert.equal(telemetry.fundedOrdersAmount, 40500);
    assert.equal(telemetry.totalEscrowTransactions, 3);
    assert.ok(telemetry.totalFundsInEscrowVault >= 40500);

    // Super Admin releases payout to merchant from escrow_funded order
    const payoutResult = resolveSuperAdminEscrowArbitration({
      orders: [fundedOrder],
      supportTickets: INITIAL_MBITE_SUPPORT_TICKETS,
      vendors: INITIAL_STANDALONE_VENDORS,
      orderId: fundedOrder.id,
      decision: 'release_to_vendor',
      timestampLabel: '2026-11-15 14:10',
    });
    assert.equal(payoutResult.resolvedOrder?.escrowStatus, 'released');
    assert.equal(payoutResult.resolvedOrder?.paymentStatus, 'paid');

    // Super Admin issues refund to buyer from escrow_funded order
    const refundResult = resolveSuperAdminEscrowArbitration({
      orders: [fundedOrder],
      supportTickets: INITIAL_MBITE_SUPPORT_TICKETS,
      vendors: INITIAL_STANDALONE_VENDORS,
      orderId: fundedOrder.id,
      decision: 'refund_to_buyer',
      adminNotes: 'Buyer cancelled before dispatch.',
      timestampLabel: '2026-11-15 14:15',
    });
    assert.equal(refundResult.resolvedOrder?.escrowStatus, 'refunded');
    assert.equal(refundResult.resolvedOrder?.paymentStatus, 'refunded');
  });

  it('persists vendor UI customization & branding settings (accent color, header banner, catalog layout, and announcement ticker)', () => {
    assert.equal(Object.keys(MBITE_BRAND_ACCENT_THEMES).length, 12);
    const roseTheme = getMbiteBrandThemePalette('rose');
    assert.equal(roseTheme.id, 'rose');
    assert.equal(roseTheme.label, 'Rose');
    assert.ok(roseTheme.primaryButtonClass.includes('bg-rose-600'));

    const cobaltTheme = getMbiteBrandThemePalette('cobalt');
    assert.equal(cobaltTheme.id, 'cobalt');
    assert.equal(cobaltTheme.hex, '#2563EB');

    const violetTheme = getMbiteBrandThemePalette('violet');
    assert.equal(violetTheme.id, 'violet');
    assert.ok(violetTheme.primaryButtonClass.includes('bg-violet-600'));

    const forestTheme = getMbiteBrandThemePalette('forest');
    assert.equal(forestTheme.id, 'forest');
    assert.ok(forestTheme.primaryButtonClass.includes('bg-green-800'));

    const fallbackTheme = getMbiteBrandThemePalette(undefined);
    assert.equal(fallbackTheme.id, 'emerald');

    const updatedVendors = updateVendorBrandingConfig(
      INITIAL_STANDALONE_VENDORS,
      'zara-luxe-lagos',
      {
        primaryAccentColor: 'cobalt',
        headerBannerUrl: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80',
        catalogLayout: 'list',
        announcementTicker: 'Lagos Same-Day Delivery active | WhatsApp Orders Open',
        announcementEnabled: true,
      }
    );

    const zara = updatedVendors.find((v) => v.storeSlug === 'zara-luxe-lagos')!;
    assert.equal(zara.brandingConfig?.primaryAccentColor, 'cobalt');
    assert.equal(zara.brandingConfig?.catalogLayout, 'list');
    assert.equal(
      zara.brandingConfig?.headerBannerUrl,
      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=80'
    );
    assert.equal(
      zara.brandingConfig?.announcementTicker,
      'Lagos Same-Day Delivery active | WhatsApp Orders Open'
    );
    assert.equal(zara.brandingConfig?.announcementEnabled, true);
    // Synchronized with marketingConfig banner
    assert.equal(
      zara.marketingConfig?.bannerText,
      'Lagos Same-Day Delivery active | WhatsApp Orders Open'
    );
    assert.equal(zara.marketingConfig?.bannerEnabled, true);
  });

  it('generates Instagram/TikTok DM auto-cart links, rich DM copy snippets, and parses ?sku=...&autocart=true URL parameters', () => {
    const vendor = normalizeStandaloneMbiteVendor(INITIAL_STANDALONE_VENDORS[0]);
    const kaftan = INITIAL_STANDALONE_PRODUCTS.find((p) => p.sku === 'ZARA-RTW-02')!;

    const directUrl = buildMbiteSocialCheckoutUrl({
      storeSlug: vendor.storeSlug,
      sku: kaftan.sku,
      autocart: true,
    });
    assert.equal(
      directUrl,
      'https://mbite.store/zara-luxe-lagos?sku=ZARA-RTW-02&autocart=true'
    );

    const snippet = formatMbiteSocialDmSnippet({
      product: kaftan,
      vendor,
      channel: 'instagram',
      includeEscrowNote: true,
    });
    assert.equal(snippet.formattedPrice, '₦65,000');
    assert.equal(snippet.localPreviewPath, '/store/zara-luxe-lagos?sku=ZARA-RTW-02&autocart=true');
    assert.ok(snippet.snippetText.includes('✨ Emerald Adire Silk Two-Piece Resort Kaftan - ₦65,000'));
    assert.ok(snippet.snippetText.includes('Mbite Escrow & WhatsApp'));
    assert.ok(snippet.snippetText.includes(directUrl));

    // Parse query parameters from full storefront path or search string
    const parsedFromPath = parseMbiteStorefrontQueryParams(
      '/store/zara-luxe-lagos?sku=ZARA-RTW-02&autocart=true'
    );
    assert.equal(parsedFromPath.sku, 'ZARA-RTW-02');
    assert.equal(parsedFromPath.autocart, true);

    const parsedFromSearch = parseMbiteStorefrontQueryParams('?sku=zara-oud-01&autocart=1');
    assert.equal(parsedFromSearch.sku, 'zara-oud-01');
    assert.equal(parsedFromSearch.autocart, true);

    const matched = resolveMbiteAutocartProduct(INITIAL_STANDALONE_PRODUCTS, parsedFromPath.sku);
    assert.equal(matched?.id, kaftan.id);
  });

  it('calculates loyalty points discount (1 pt = ₦1, capped at 50% of net item subtotal) and points earned preview (1 pt per ₦100)', () => {
    const product = INITIAL_STANDALONE_PRODUCTS[0]; // ₦38,500
    const withoutRedemption = computeMbiteCheckoutBreakdown({
      items: [{ product, quantity: 1 }],
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      availableLoyaltyPoints: 500,
      redeemLoyaltyPoints: false,
      escrowEnabled: true,
      escrowSelected: false,
    });
    assert.equal(withoutRedemption.subtotal, 38500);
    assert.equal(withoutRedemption.loyaltyPointsAvailable, 500);
    assert.equal(withoutRedemption.loyaltyPointsRedeemed, 0);
    assert.equal(withoutRedemption.loyaltyDiscountAmount, 0);
    assert.equal(withoutRedemption.loyaltyPointsEarnedPreview, 385);
    assert.equal(withoutRedemption.finalTotal, 38500);

    const withRedemption = computeMbiteCheckoutBreakdown({
      items: [{ product, quantity: 1 }],
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      availableLoyaltyPoints: 500,
      redeemLoyaltyPoints: true,
      escrowEnabled: true,
      escrowSelected: false,
    });
    assert.equal(withRedemption.loyaltyPointsRedeemed, 500);
    assert.equal(withRedemption.loyaltyDiscountAmount, 500);
    assert.equal(withRedemption.finalTotal, 38000);
    assert.equal(withRedemption.loyaltyPointsEarnedPreview, 380);

    // 50% cap enforcement when buyer has more points than 50% of subtotal
    const cappedRedemption = computeMbiteCheckoutBreakdown({
      items: [{ product, quantity: 1 }],
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      availableLoyaltyPoints: 30000,
      redeemLoyaltyPoints: true,
      escrowEnabled: true,
      escrowSelected: false,
    });
    assert.equal(cappedRedemption.loyaltyPointsRedeemed, 19250);
    assert.equal(cappedRedemption.loyaltyDiscountAmount, 19250);
    assert.equal(cappedRedemption.finalTotal, 19250);

    // Automatically detects redeemLoyaltyPoints=true even when availableLoyaltyPoints is omitted or explicit loyaltyDiscountAmount is provided
    const autoResolvedRedemption = computeMbiteCheckoutBreakdown({
      items: [{ product, quantity: 1 }],
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      redeemLoyaltyPoints: true,
      escrowEnabled: true,
      escrowSelected: false,
    });
    assert.equal(autoResolvedRedemption.loyaltyPointsAvailable, 500);
    assert.equal(autoResolvedRedemption.loyaltyDiscountAmount, 500);
    assert.equal(autoResolvedRedemption.finalTotal, 38000);

    const explicitDiscountRedemption = computeMbiteCheckoutBreakdown({
      items: [{ product, quantity: 1 }],
      baseCurrency: 'NGN',
      displayCurrency: 'NGN',
      redeemLoyaltyPoints: true,
      loyaltyDiscountAmount: 1500,
      escrowEnabled: true,
      escrowSelected: false,
    });
    assert.equal(explicitDiscountRedemption.loyaltyDiscountAmount, 1500);
    assert.equal(explicitDiscountRedemption.finalTotal, 37000);

    // WhatsApp checkout message includes loyalty points discount and earned points
    const vendor = INITIAL_STANDALONE_VENDORS[0];
    const checkout = formatStandaloneMbiteWhatsAppCheckout({
      vendor,
      buyerName: 'Tunde Bakare',
      buyerPhone: '08031112222',
      deliveryAddress: '15 Victoria Island, Lagos',
      items: [{ product, quantity: 1 }],
      availableLoyaltyPoints: 500,
      redeemLoyaltyPoints: true,
    });
    assert.equal(checkout.loyaltyPointsRedeemed, 500);
    assert.equal(checkout.loyaltyDiscountAmount, 500);
    assert.equal(checkout.loyaltyPointsEarned, 380);
    assert.equal(checkout.totalAmount, 38000);
    assert.ok(checkout.messageText.includes('Loyalty Points Discount (500 pts): -₦500'));
    assert.ok(checkout.messageText.includes('Loyalty Reward Earned: +380 pts'));

    // 30-day expiring loyalty points warning computation
    const expiringSoonDefault = computeStorefrontExpiringLoyaltyPoints({
      availablePoints: 500,
    });
    assert.equal(expiringSoonDefault.hasExpiringSoon, true);
    assert.equal(expiringSoonDefault.expiringPoints, 200);
    assert.equal(expiringSoonDefault.daysUntilExpiry, 14);
    assert.ok(expiringSoonDefault.expiryDateLabel.length > 0);

    const expiringCustomWithin30 = computeStorefrontExpiringLoyaltyPoints({
      availablePoints: 500,
      expiringPoints: 350,
      daysUntilExpiry: 7,
    });
    assert.equal(expiringCustomWithin30.hasExpiringSoon, true);
    assert.equal(expiringCustomWithin30.expiringPoints, 350);
    assert.equal(expiringCustomWithin30.daysUntilExpiry, 7);

    const notExpiringWithin30 = computeStorefrontExpiringLoyaltyPoints({
      availablePoints: 500,
      expiringPoints: 200,
      daysUntilExpiry: 45,
    });
    assert.equal(notExpiringWithin30.hasExpiringSoon, false);
    assert.equal(notExpiringWithin30.expiringPoints, 0);

    const zeroPointsExpiry = computeStorefrontExpiringLoyaltyPoints({
      availablePoints: 0,
    });
    assert.equal(zeroPointsExpiry.hasExpiringSoon, false);

    // Loyalty History (last 5 earned or redeemed transactions)
    const recent5 = getRecentStorefrontLoyaltyHistory();
    assert.equal(recent5.length, 5);
    assert.equal(recent5[0].orderRef, 'MB-89402');
    assert.equal(recent5[0].type, 'earned');
    assert.equal(recent5[0].points, 185);
    assert.equal(recent5[1].type, 'redeemed');
    assert.equal(recent5[1].points, 150);

    // Appending a new checkout order where points are both redeemed and earned prepends 2 entries and caps view at 5
    const updatedHistory = appendStorefrontLoyaltyTransactions(INITIAL_STOREFRONT_LOYALTY_HISTORY, {
      orderRef: 'MB-90100',
      pointsRedeemed: 200,
      pointsEarned: 380,
      startingBalance: 500,
      description: 'Order Completed · Lattafa Khamrah EDP',
    });
    const latest5 = getRecentStorefrontLoyaltyHistory(updatedHistory, 5);
    assert.equal(latest5.length, 5);
    assert.equal(latest5[0].orderRef, 'MB-90100');
    assert.equal(latest5[0].type, 'earned');
    assert.equal(latest5[0].points, 380);
    assert.equal(latest5[0].balanceAfter, 680);
    assert.equal(latest5[1].orderRef, 'MB-90100');
    assert.equal(latest5[1].type, 'redeemed');
    assert.equal(latest5[1].points, 200);
    assert.equal(latest5[1].balanceAfter, 300);
  });

  it('filters storefront catalog products in real time by name, SKU, category, and variants', () => {
    const primarySlug = INITIAL_STANDALONE_VENDORS[0].storeSlug;
    const zaraProducts = INITIAL_STANDALONE_PRODUCTS.filter(
      (p) => p.vendorSlug === primarySlug
    );
    assert.ok(zaraProducts.length >= 2);
    assert.equal(filterStandaloneCatalogProducts(zaraProducts, '').length, zaraProducts.length);
    assert.equal(filterStandaloneCatalogProducts(zaraProducts, '   ').length, zaraProducts.length);

    const first = zaraProducts[0];
    const byName = filterStandaloneCatalogProducts(zaraProducts, first.name.slice(0, 5).toLowerCase());
    assert.ok(byName.some((p) => p.id === first.id));

    const bySku = filterStandaloneCatalogProducts(zaraProducts, `  ${first.sku.toLowerCase()}  `);
    assert.ok(bySku.some((p) => p.id === first.id));

    const byCategory = filterStandaloneCatalogProducts(zaraProducts, first.category.toUpperCase());
    assert.ok(byCategory.some((p) => p.id === first.id));

    const customWithVariant = [
      ...zaraProducts,
      {
        ...first,
        id: 'variant-test-1',
        name: 'Amber Night Spray',
        sku: 'ZARA-VAR-999',
        category: 'Gift Sets',
        variants: ['50ml Travel', 'Luxury Box'],
      },
    ];
    const byVariant = filterStandaloneCatalogProducts(customWithVariant, 'luxury box');
    assert.equal(byVariant.length, 1);
    assert.equal(byVariant[0].id, 'variant-test-1');

    const noMatch = filterStandaloneCatalogProducts(zaraProducts, 'nonexistent-xyz-999');
    assert.equal(noMatch.length, 0);
  });
});






