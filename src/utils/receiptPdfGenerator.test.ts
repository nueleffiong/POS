import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTamperProofHash,
  generateReceiptPdf,
  generateQuotePdf,
  generateWaybillPdf,
  generateCreditNotePdf,
  generatePurchaseOrderPdf,
  buildSecurePdfWhatsAppDispatchUrl,
  dispatchSecurePdfEmailReceipt,
} from './receiptPdfGenerator';
import { Order, PurchaseOrder, QuoteDocument, ReturnRecord } from '../types/paysync';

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
    assert.ok(digest1.securityDisclaimer.includes('MbiteOS'));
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

  test('generateReceiptPdf renders US LETTER layout with EIN, MM/DD/YYYY date, and split State/City tax', () => {
    const usOrder: Order = {
      ...mockOrder,
      id: 'ord-us-001',
      receiptNumber: 'NYC-20261112-1042',
      currency: 'USD',
      currencyCode: 'USD',
      countryCode: 'US',
      subtotal: 100,
      vatAmount: 8.875,
      totalAmount: 108.88,
      taxLabel: 'Sales Tax',
      taxRatePercent: 8.875,
      taxMode: 'exclusive',
      taxComponents: [
        { name: 'NY State Tax', ratePercent: 4, amount: 4 },
        { name: 'NYC City Tax', ratePercent: 4.875, amount: 4.88 },
      ],
    };

    const doc = generateReceiptPdf({
      storeName: 'Hudson Fresh Market LLC',
      branchName: 'SoHo Flagship',
      branchAddress: '412 Mercer St, New York, NY 10012',
      branchPhone: '+1 (212) 555-0194',
      tinNumber: '84-2910482',
      taxIdLabel: 'EIN',
      taxLabel: 'Sales Tax',
      taxRatePercent: 8.875,
      taxMode: 'exclusive',
      dateFormat: 'MM/DD/YYYY',
      paperSize: 'LETTER',
      currency: 'USD',
      order: usOrder,
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    // US Letter is 215.9mm x 279.4mm
    assert.ok(Math.abs(pageWidth - 215.9) < 1.5, `Expected US Letter width ~215.9mm, got ${pageWidth}`);
    assert.ok(Math.abs(pageHeight - 279.4) < 1.5, `Expected US Letter height ~279.4mm, got ${pageHeight}`);

    const rawPdf = doc.output();
    assert.ok(rawPdf.includes('USD 108.88'));
    assert.ok(rawPdf.includes('EIN: 84-2910482'));
    assert.ok(rawPdf.includes('NY State Tax'));
    assert.ok(rawPdf.includes('NYC City Tax'));
  });

  test('generateReceiptPdf preserves 3-decimal precision for KWD (Kuwait) and 0-decimal precision for JPY (Japan)', () => {
    const kwdOrder: Order = {
      ...mockOrder,
      id: 'ord-kw-001',
      receiptNumber: 'KWT-20261112-3001',
      currency: 'KWD',
      currencyCode: 'KWD',
      countryCode: 'KW',
      subtotal: 45.25,
      vatAmount: 0,
      totalAmount: 45.25,
      isVatApplied: false,
    };
    const kwdDoc = generateReceiptPdf({
      storeName: 'Al-Salmiya Electronics WLL',
      paperSize: 'A4',
      currency: 'KWD',
      order: kwdOrder,
    });
    assert.ok(kwdDoc.output().includes('KWD 45.250'));

    const jpyOrder: Order = {
      ...mockOrder,
      id: 'ord-jp-001',
      receiptNumber: 'TYO-20261112-8801',
      currency: 'JPY',
      currencyCode: 'JPY',
      countryCode: 'JP',
      subtotal: 12500,
      vatAmount: 1250,
      totalAmount: 13750,
      taxLabel: 'Consumption Tax',
      taxRatePercent: 10,
      taxMode: 'inclusive',
    };
    const jpyDoc = generateReceiptPdf({
      storeName: 'Shibuya Mart Co. Ltd',
      paperSize: 'A4',
      dateFormat: 'YYYY-MM-DD',
      currency: 'JPY',
      order: jpyOrder,
    });
    const jpyPdf = jpyDoc.output();
    assert.ok(jpyPdf.includes('JPY 13,750'));
    assert.equal(jpyPdf.includes('JPY 13,750.00'), false);
  });

  test('generateReceiptPdf renders UK A4 layout with GBP, VAT No., and VAT 20% inclusive metadata', () => {
    const ukOrder: Order = {
      ...mockOrder,
      id: 'ord-gb-001',
      receiptNumber: 'LDN-20261112-5510',
      currency: 'GBP',
      currencyCode: 'GBP',
      countryCode: 'GB',
      subtotal: 100,
      vatAmount: 20,
      totalAmount: 120,
      taxLabel: 'VAT',
      taxRatePercent: 20,
      taxMode: 'inclusive',
    };
    const ukDoc = generateReceiptPdf({
      storeName: 'Kensington Provisions Ltd',
      tinNumber: 'GB991234567',
      taxIdLabel: 'VAT No.',
      taxLabel: 'VAT',
      taxRatePercent: 20,
      taxMode: 'inclusive',
      dateFormat: 'DD/MM/YYYY',
      paperSize: 'A4',
      currency: 'GBP',
      order: ukOrder,
    });
    const ukPdf = ukDoc.output();
    assert.ok(Math.abs(ukDoc.internal.pageSize.getWidth() - 210) < 1.5);
    assert.ok(ukPdf.includes('GBP 120.00'));
    assert.ok(ukPdf.includes('VAT No.: GB991234567'));
  });

  test('generateReceiptPdf supports French, Spanish, Portuguese, Arabic, and EN+AR Bilingual receipt headers cleanly', () => {
    const frDoc = generateReceiptPdf({
      storeName: 'Maison Soleil Paris SAS',
      currency: 'EUR',
      taxLabel: 'TVA',
      taxRatePercent: 20,
      receiptLanguage: 'fr',
      uiLanguage: 'fr',
      order: {
        ...mockOrder,
        currency: 'EUR',
        currencyCode: 'EUR',
        subtotal: 100,
        vatAmount: 20,
        totalAmount: 120,
      },
    });
    const frPdf = frDoc.output();
    assert.ok(frPdf.includes('Sous-total'));
    assert.ok(frPdf.includes('Total Pay'));

    const esDoc = generateReceiptPdf({
      storeName: 'Mercado Central Madrid SL',
      currency: 'EUR',
      taxLabel: 'IVA',
      taxRatePercent: 21,
      receiptLanguage: 'es',
      uiLanguage: 'es',
      order: {
        ...mockOrder,
        currency: 'EUR',
        currencyCode: 'EUR',
        subtotal: 100,
        vatAmount: 21,
        totalAmount: 121,
      },
    });
    assert.ok(esDoc.output().includes('Total Pagado'));

    const ptDoc = generateReceiptPdf({
      storeName: 'Comercio Lisboa Lda',
      currency: 'EUR',
      taxLabel: 'IVA',
      taxRatePercent: 23,
      receiptLanguage: 'pt',
      uiLanguage: 'pt',
      order: {
        ...mockOrder,
        currency: 'EUR',
        currencyCode: 'EUR',
        subtotal: 100,
        vatAmount: 23,
        totalAmount: 123,
      },
    });
    assert.ok(ptDoc.output().includes('Total Pago'));

    const bilingualDoc = generateReceiptPdf({
      storeName: 'SunGrid Solar Trading LLC',
      branchName: 'Dubai Al Quoz Showroom',
      tinNumber: '100492817200003',
      taxIdLabel: 'TRN',
      taxLabel: 'VAT',
      taxRatePercent: 5,
      currency: 'AED',
      receiptLanguage: 'en_ar_bilingual',
      uiLanguage: 'ar',
      order: {
        ...mockOrder,
        currency: 'AED',
        currencyCode: 'AED',
        countryCode: 'AE',
        subtotal: 1000,
        vatAmount: 50,
        totalAmount: 1050,
      },
    });
    const bilingualPdf = bilingualDoc.output();
    assert.ok(bilingualPdf.includes('AED 1,050.00'));
    assert.ok(bilingualPdf.includes('TRN: 100492817200003'));
  });

  test('generateQuotePdf and generateWaybillPdf accept bilingual and localized receipt languages', () => {
    const sampleQuote: QuoteDocument = {
      id: 'qt-i18n-01',
      quoteNo: 'QT-20261128-101',
      createdAt: '2026-11-28T10:00:00.000Z',
      createdBy: 'Amina Hassan',
      validUntil: '2026-12-12',
      status: 'open',
      customerDetails: {
        fullName: 'Al Noor Solar Engineering',
        phone: '+971 50 555 0199',
        email: 'procurement@alnoor-energy.ae',
      },
      items: [
        {
          productId: 'prod-solar-inv',
          productName: 'SunGrid 5kVA Hybrid Solar Inverter',
          sku: 'SG-INV-5K',
          unitMode: 'base',
          unitLabel: 'Unit',
          qty: 2,
          baseUnitsCount: 2,
          priceTier: 'wholesale',
          unitPrice: 5000,
          lineTotal: 10000,
          warrantyMonths: 24,
        },
      ],
      priceTier: 'wholesale',
      subtotal: 10000,
      taxTotal: 500,
      total: 10500,
      currencyCode: 'AED',
      taxLabel: 'VAT',
      taxRatePercent: 5,
      taxMode: 'exclusive',
    };

    const quoteDoc = generateQuotePdf({
      storeName: 'SunGrid Solar Trading LLC',
      currency: 'AED',
      receiptLanguage: 'en_ar_bilingual',
      uiLanguage: 'ar',
      quote: sampleQuote,
    });
    assert.ok(quoteDoc.output().includes('AED 10,500.00'));

    const waybillDoc = generateWaybillPdf({
      storeName: 'SunGrid Solar Trading LLC',
      receiptLanguage: 'en_ar_bilingual',
      uiLanguage: 'ar',
      order: mockOrder,
    });
    assert.ok(waybillDoc.internal.pages.length >= 1);
  });

  test('generateReceiptPdf stamps Stripe Terminal card details, Store Credit, and ID Verified audit', () => {
    const stampedOrder: Order = {
      ...mockOrder,
      id: 'ord-stripe-01',
      receiptNumber: 'IKJ-20261129-4242',
      paymentMethod: 'stripe_card',
      storeCreditApplied: 5000,
      cardPaymentMeta: {
        provider: 'stripe_terminal',
        cardBrand: 'Visa',
        last4: '4242',
        entryMethod: 'contactless_tap',
        authCode: '849201',
        paymentIntentId: 'pi_sim_998877',
        readerLabel: 'Tap to Pay on Phone (NFC)',
      },
      ageVerified: {
        minAge: 18,
        verifiedBy: 'Blessing Okon',
        verifiedAt: '2026-11-29T12:00:00.000Z',
      },
    };
    const doc = generateReceiptPdf({
      storeName: 'EkoMega Hypermarket',
      currency: 'NGN',
      order: stampedOrder,
    });
    const out = doc.output();
    assert.ok(out.includes('Visa'));
    assert.ok(out.includes('4242'));
    assert.ok(out.includes('849201'));
    assert.ok(out.includes('ID VERIFIED'));
    assert.ok(out.includes('Store Credit Applied'));
  });

  test('generateCreditNotePdf and generatePurchaseOrderPdf produce clean multi-currency A4 PDFs', () => {
    const sampleReturn: ReturnRecord = {
      id: 'ret-test-1',
      returnNo: 'RET-2026-099',
      businessId: 'biz-ekomega',
      branchId: 'ikeja',
      originalReceiptId: 'ord-test-001',
      originalReceiptNumber: 'IKJ-20261112-9901',
      customerName: 'Chief Mrs. Folake Adebayo',
      currencyCode: 'NGN',
      items: [
        {
          sku: 'IND-SP-40',
          productName: 'Indomie Super Pack Carton (40 pcs)',
          qtyReturned: 1,
          unitPrice: 14500,
          lineRefundTotal: 14500,
          condition: 'damaged_quarantine',
        },
      ],
      refundTotal: 14500,
      refundMethod: 'store_credit',
      reason: 'Damaged outer carton on delivery',
      processedBy: 'Blessing Okon',
      approvedByManager: 'Babatunde Adeleke',
      createdAt: new Date().toISOString(),
    };

    const cnDoc = generateCreditNotePdf({
      storeName: 'EkoMega Hypermarket',
      branchName: 'Ikeja Main',
      returnRecord: sampleReturn,
    });
    const cnOut = cnDoc.output();
    assert.ok(cnOut.includes('CREDIT NOTE / RETURN RECEIPT'));
    assert.ok(cnOut.includes('RET-2026-099'));
    assert.ok(cnOut.includes('NGN 14,500.00'));

    const samplePo: PurchaseOrder = {
      id: 'po-test-1',
      poNumber: 'PO-2026-055',
      businessId: 'biz-ekomega',
      supplierId: 'sup-1',
      supplierName: 'Global Import Wholesalers',
      branchId: 'ikeja',
      expectedDate: '2026-12-10',
      supplierCurrency: 'USD',
      exchangeRateToLocal: 1550,
      status: 'sent',
      items: [
        {
          productId: 'prod-indomie',
          sku: 'IND-SP-40',
          productName: 'Indomie Super Pack Carton (40 pcs)',
          unitMode: 'bulk',
          unitLabel: 'Carton',
          unitsPerBulk: 40,
          orderedQty: 10,
          receivedQty: 0,
          unitCostSupplier: 8,
        },
      ],
      createdAt: new Date().toISOString(),
    };

    const poDoc = generatePurchaseOrderPdf({
      storeName: 'EkoMega Hypermarket',
      branchName: 'Ikeja Main',
      localCurrencyCode: 'NGN',
      purchaseOrder: samplePo,
    });
    const poOut = poDoc.output();
    assert.ok(poOut.includes('PURCHASE ORDER'));
    assert.ok(poOut.includes('PO-2026-055'));
    assert.ok(poOut.includes('USD 80.00'));
    assert.ok(poOut.includes('NGN 124,000.00'));
  });

  test('generateReceiptPdf renders custom receiptFooterNote and gracefully handles broken or valid store logos', () => {
    // 1x1 transparent PNG data URL
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const withLogo = generateReceiptPdf({
      storeName: 'Branded Retail Co',
      order: mockOrder,
      currency: 'NGN',
      logoDataUrl: tinyPng,
      showLogoOnReceipt: true,
      receiptFooterNote: 'Exchange allowed within 7 days with original tag.',
    });
    assert.ok(withLogo.output().includes('Exchange allowed within 7 days'));

    const withBrokenLogo = generateReceiptPdf({
      storeName: 'Branded Retail Co',
      order: mockOrder,
      currency: 'NGN',
      logoDataUrl: 'data:image/png;base64,NOT_VALID_IMAGE_BYTES',
      showLogoOnReceipt: true,
      receiptFooterNote: 'Fallback note still appears.',
    });
    assert.ok(withBrokenLogo.output().includes('Fallback note still appears.'));
  });
});

