import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTamperProofHash,
  generateReceiptPdf,
  buildSecurePdfWhatsAppDispatchUrl,
  dispatchSecurePdfEmailReceipt,
} from './receiptPdfGenerator';
import { Order } from '../types/paysync';

const mockOrder: Order = {
  id: 'ord-test-001',
  receiptNumber: 'IKJ-20261112-9901',
  cashierName: 'Blessing Okon',
  items: [
    {
      product: {
        id: 'prod-indomie',
        sku: 'IND-SP-40',
        barcode: '615110001001',
        name: 'Indomie Super Pack Carton (40 pcs)',
        category: 'Bulk Cartons',
        costPrice: 12200,
        sellingPrice: 14500,
        price: 14500,
        stock: 36,
        reorderLevel: 10,
        unit: 'carton',
        expiryDate: '2027-06-15',
      },
      quantity: 2,
    },
    {
      product: {
        id: 'prod-peak-milk',
        sku: 'PEAK-RF-400',
        barcode: '615110001002',
        name: 'Peak Milk Refill Pouch 400g',
        category: 'Provisions',
        costPrice: 4500,
        sellingPrice: 4800,
        price: 4800,
        stock: 68,
        reorderLevel: 15,
        unit: 'pouch',
        expiryDate: '2027-11-20',
      },
      quantity: 1,
    },
  ],
  subtotal: 33800,
  vatAmount: 2535,
  totalAmount: 36335,
  paymentMethod: 'moniepoint_pos',
  orderType: 'retail',
  status: 'paid',
  terminalId: 'term-ikeja-01',
  posFee: 0,
  netSettlement: 36335,
  currency: 'NGN',
  countryCode: 'NG',
  shiftBankAccountLabel: 'Moniepoint MFB • 8093829104',
  assignedBankName: 'Moniepoint MFB',
  assignedBankAccountNumber: '8093829104',
  createdAt: 1794500000000,
  isVatApplied: true,
  cogsAmount: 28900,
  grossProfit: 4900,
};

describe('Secure PDF Receipt Generator', () => {
  test('computeTamperProofHash generates a deterministic reference ID and transaction hash', () => {
    const digest1 = computeTamperProofHash(mockOrder, 'SHIFT-IKJ-01');
    const digest2 = computeTamperProofHash(mockOrder, 'SHIFT-IKJ-01');

    assert.equal(digest1.referenceId, digest2.referenceId);
    assert.equal(digest1.transactionHash, digest2.transactionHash);
    assert.ok(digest1.referenceId.startsWith('TX-SEC-IKJ-20261112-9901-'));
    assert.ok(digest1.transactionHash.startsWith('SHA256:'));
    assert.ok(digest1.securityDisclaimer.includes('PaySyncOS'));
  });

  test('generateReceiptPdf creates a valid jsPDF document without errors', () => {
    const doc = generateReceiptPdf({
      storeName: 'Eko Mega Supermarket Ltd',
      branchName: 'Ikeja Supermarket',
      branchAddress: '14 Allen Avenue, Ikeja, Lagos State',
      branchPhone: '+234 803 481 9201',
      order: mockOrder,
      currency: 'NGN',
      shiftId: 'SHIFT-IKJ-01',
      posTerminalLabel: 'POS Terminal 01 (Moniepoint MP35P)',
    });

    assert.ok(doc);
    assert.equal(doc.internal.pages.length >= 1, true);
  });

  test('buildSecurePdfWhatsAppDispatchUrl formats WhatsApp chat link and immutable security disclaimer', () => {
    const result = buildSecurePdfWhatsAppDispatchUrl('08031234567', {
      storeName: 'Eko Mega Supermarket Ltd',
      order: mockOrder,
      currency: 'NGN',
    });

    assert.ok(result.whatsappUrl.startsWith('https://wa.me/08031234567?text='));
    assert.ok(result.messageText.includes('OFFICIAL SECURE RECEIPT'));
    assert.ok(result.messageText.includes(result.digest.referenceId));
    assert.ok(result.messageText.includes(result.digest.transactionHash));
  });

  test('dispatchSecurePdfEmailReceipt creates valid email dispatch payload with PDF attachment metadata', () => {
    const emailResult = dispatchSecurePdfEmailReceipt('customer@example.com', {
      storeName: 'Eko Mega Supermarket Ltd',
      order: mockOrder,
      currency: 'NGN',
    });

    assert.equal(emailResult.success, true);
    assert.ok(emailResult.subject.includes(mockOrder.receiptNumber));
    assert.ok(emailResult.filename.endsWith('.pdf'));
    assert.ok(emailResult.summary.includes('customer@example.com'));
  });
});
