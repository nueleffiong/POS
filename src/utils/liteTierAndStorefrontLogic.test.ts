import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateBranchCreationGuard,
  evaluateSkuCapacityGuard,
  LITE_BRANCH_RESTRICTION_MESSAGE,
  formatDigitalReceiptWhatsAppText,
  buildWhatsAppReceiptUrl,
  generateDigitalReceiptHtmlEmail,
  formatStorefrontSlug,
  getPublicStorefrontDomainUrl,
  buildStorefrontWhatsAppOrderUrl,
} from './liteTierAndStorefrontLogic';
import { Order, Product } from '../types/paysync';

const sampleProduct: Product = {
  id: 'prod-1',
  name: 'Indomie Super Pack Carton (40 pcs)',
  sku: 'IND-SP-40',
  barcode: '6151234567890',
  category: 'Bulk Cartons',
  price: 14500,
  sellingPrice: 14500,
  costPrice: 12800,
  stock: 36,
  reorderLevel: 10,
  unit: 'Carton',
  expiryDate: '2027-06-15',
};

const sampleOrder: Order = {
  id: 'ord-101',
  receiptNumber: 'PS-2026-8841',
  items: [{ product: sampleProduct, quantity: 2 }],
  subtotal: 29000,
  vatAmount: 2175,
  isVatApplied: true,
  cogsAmount: 25600,
  grossProfit: 3400,
  loyaltyDiscountAmount: 0,
  totalAmount: 31175,
  paymentMethod: 'bank_transfer',
  status: 'paid',
  cashierName: 'Blessing Okon',
  terminalId: 'Moniepoint Terminal #1',
  assignedBankName: 'Moniepoint MFB',
  assignedBankAccountNumber: '8093829104',
  createdAt: 1762910000000,
  posFee: 50,
  netSettlement: 31125,
  currency: 'NGN',
};

describe('Lite Tier Boundaries, Digital Receipts & Mini-Storefront Logic', () => {
  it('restricts Lite Tier (Starter) organizations to 1 branch with exact upgrade prompt', () => {
    const whenZero = evaluateBranchCreationGuard('Starter', 0);
    assert.equal(whenZero.allowed, true);
    assert.equal(whenZero.maxBranches, 1);

    const whenOne = evaluateBranchCreationGuard('Starter', 1);
    assert.equal(whenOne.allowed, false);
    assert.equal(whenOne.upgradeMessage, LITE_BRANCH_RESTRICTION_MESSAGE);

    const proWhenOne = evaluateBranchCreationGuard('Growth', 1);
    assert.equal(proWhenOne.allowed, true);
    assert.equal(proWhenOne.maxBranches, 5);
  });

  it('enforces 300 SKU max capacity on Lite Tier (Starter)', () => {
    const withinCap = evaluateSkuCapacityGuard('Starter', 299, 1);
    assert.equal(withinCap.allowed, true);
    assert.equal(withinCap.maxSkus, 300);
    assert.equal(withinCap.remainingSkus, 1);

    const atCap = evaluateSkuCapacityGuard('Starter', 300, 1);
    assert.equal(atCap.allowed, false);
    assert.ok(atCap.upgradeMessage?.includes('300 SKUs'));
  });

  it('formats digital receipt for WhatsApp and Email with store name, itemized list, total, and shift bank details', () => {
    const waText = formatDigitalReceiptWhatsAppText({
      storeName: 'Eko Mega Supermarket',
      branchName: 'Ikeja Supermarket (Main)',
      order: sampleOrder,
      currency: 'NGN',
    });

    assert.ok(waText.includes('EKO MEGA SUPERMARKET'));
    assert.ok(waText.includes('PS-2026-8841'));
    assert.ok(waText.includes('2x Indomie Super Pack Carton (40 pcs)'));
    assert.ok(waText.includes('₦31,175'));
    assert.ok(waText.includes('Moniepoint MFB'));
    assert.ok(waText.includes('8093829104'));

    const waUrl = buildWhatsAppReceiptUrl('08031234567', {
      storeName: 'Eko Mega Supermarket',
      branchName: 'Ikeja Supermarket (Main)',
      order: sampleOrder,
    });
    assert.ok(waUrl.startsWith('https://wa.me/2348031234567?text='));

    const emailData = generateDigitalReceiptHtmlEmail(
      {
        storeName: 'Eko Mega Supermarket',
        branchName: 'Ikeja Supermarket (Main)',
        order: sampleOrder,
      },
      'customer@example.com'
    );
    assert.ok(emailData.subject.includes('PS-2026-8841'));
    assert.ok(emailData.htmlBody.includes('Moniepoint MFB'));
    assert.ok(emailData.htmlBody.includes('8093829104'));
  });

  it('formats public mini-storefront domain URL and 1-click WhatsApp order link for Mbite Storefront', () => {
    assert.equal(formatStorefrontSlug('Eko Mega Supermarket Ltd'), 'eko-mega-supermarket-ltd');
    assert.equal(
      getPublicStorefrontDomainUrl('Eko Mega Supermarket Ltd', 'mbite'),
      'mbite.store/eko-mega-supermarket-ltd'
    );
    assert.equal(
      getPublicStorefrontDomainUrl('Eko Mega Supermarket Ltd', 'paysync'),
      'paysyncos.store/eko-mega-supermarket-ltd'
    );

    const orderResult = buildStorefrontWhatsAppOrderUrl({
      storeName: 'Eko Mega Supermarket Ltd',
      branchName: 'Ikeja Supermarket (Main)',
      branchId: 'ikeja',
      merchantWhatsAppPhone: '08028889900',
      customerName: 'Amaka Nwosu',
      customerPhone: '07061122334',
      deliveryMode: 'delivery',
      deliveryAddress: '14 Allen Avenue, Ikeja',
      items: [{ product: sampleProduct, quantity: 3 }],
      currency: 'NGN',
      shiftBankName: 'Moniepoint MFB',
      shiftBankAccountNumber: '8093829104',
      domainPrefix: 'mbite',
    });

    assert.equal(orderResult.subtotal, 43500);
    assert.equal(orderResult.itemCount, 3);
    assert.ok(orderResult.whatsappUrl.startsWith('https://wa.me/2348028889900?text='));
    assert.ok(orderResult.messageText.includes('Hello! New order from Mbite Storefront for Eko Mega Supermarket Ltd:'));
    assert.ok(orderResult.messageText.includes('1. Indomie Super Pack Carton (40 pcs) (x3) - ₦43,500'));
    assert.ok(orderResult.messageText.includes('Total: ₦43,500'));
    assert.ok(orderResult.messageText.includes('Delivery Address: 14 Allen Avenue, Ikeja'));
  });
});
