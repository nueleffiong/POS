import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WALK_IN_CUSTOMER_NAME,
  buildReceiptCustomerDisplayRows,
  customerProfileToReceiptDetails,
  formatReceiptCustomerBlockLines,
  isCustomReceiptCustomer,
  matchCrmCustomersForPos,
  normalizeReceiptCustomerDetails,
  resolveOrderCustomerDetails,
} from './receiptCustomerLogic';
import {
  buildEscPosReceiptBuffer,
  orderToEscPosPayload,
} from '../services/thermalPrinterEngine';
import {
  formatDigitalReceiptWhatsAppText,
  generateDigitalReceiptHtmlEmail,
} from './liteTierAndStorefrontLogic';
import { buildSecurePdfWhatsAppDispatchUrl } from './receiptPdfGenerator';
import { CustomerProfile, Order } from '../types/paysync';

const SAMPLE_ORDER: Order = {
  id: 'ord-cust-test-1',
  receiptNumber: 'REC-8841',
  items: [
    {
      product: {
        id: 'prod-1',
        name: 'Samsung Galaxy A55 5G (256GB)',
        sku: 'SAM-A55-256',
        price: 520000,
        sellingPrice: 520000,
        costPrice: 440000,
        stock: 5,
        category: 'Phones',
        branchId: 'branch-1',
      } as any,
      quantity: 1,
    },
  ],
  subtotal: 520000,
  vatAmount: 39000,
  totalAmount: 559000,
  isVatApplied: true,
  paymentMethod: 'cash',
  status: 'paid',
  createdAt: 1764000000000,
  cashierName: 'Blessing Okon',
  terminalId: 'Moniepoint Terminal #1',
  posFee: 0,
  netSettlement: 559000,
  cogsAmount: 440000,
  grossProfit: 119000,
  assignedBankName: 'Moniepoint MFB',
  assignedBankAccountNumber: '8093829104',
  customerName: 'Adaeze Nwosu',
  customerPhone: '08094455667',
  customerDetails: {
    customerId: 'cust-apex-1',
    fullName: 'Adaeze Nwosu',
    phone: '08094455667',
    email: 'adaeze@apexmed.ng',
    companyOrTin: 'Apex Medics Ltd · TIN 1094821-0001',
    address: '12 Admiralty Way, Lekki',
    receiptNote: 'PO #402 · 6-Month Warranty',
  },
};

describe('Universal Receipt Customer Details Logic', () => {
  it('defaults to Walk-In Customer when omitted or blank', () => {
    const empty = normalizeReceiptCustomerDetails(undefined);
    assert.equal(empty.fullName, DEFAULT_WALK_IN_CUSTOMER_NAME);
    assert.equal(isCustomReceiptCustomer(empty), false);

    const blank = normalizeReceiptCustomerDetails({
      fullName: '   ',
      phone: '   ',
      receiptNote: '',
    });
    assert.equal(blank.fullName, 'Walk-In Customer');
    assert.equal(blank.phone, undefined);
    assert.equal(isCustomReceiptCustomer(blank), false);
  });

  it('trims structured customer fields and identifies custom customers', () => {
    const normalized = normalizeReceiptCustomerDetails({
      fullName: '  Adaeze Nwosu ',
      phone: ' 08094455667 ',
      email: ' adaeze@apexmed.ng ',
      companyOrTin: ' Apex Medics Ltd · TIN 1094821-0001 ',
      address: ' 12 Admiralty Way, Lekki ',
      receiptNote: ' PO #402 ',
    });

    assert.equal(normalized.fullName, 'Adaeze Nwosu');
    assert.equal(normalized.phone, '08094455667');
    assert.equal(normalized.email, 'adaeze@apexmed.ng');
    assert.equal(normalized.companyOrTin, 'Apex Medics Ltd · TIN 1094821-0001');
    assert.equal(normalized.address, '12 Admiralty Way, Lekki');
    assert.equal(normalized.receiptNote, 'PO #402');
    assert.equal(isCustomReceiptCustomer(normalized), true);
  });

  it('resolves legacy orders without customerDetails cleanly', () => {
    const legacy = resolveOrderCustomerDetails({
      customerName: 'Chinedu Eze',
      customerPhone: '08031112233',
      customerId: 'cust-legacy',
    });
    assert.equal(legacy.fullName, 'Chinedu Eze');
    assert.equal(legacy.phone, '08031112233');
    assert.equal(legacy.customerId, 'cust-legacy');

    const walkIn = resolveOrderCustomerDetails({});
    assert.equal(walkIn.fullName, 'Walk-In Customer');
  });

  it('builds display rows and formatted text lines for populated fields only', () => {
    const rows = buildReceiptCustomerDisplayRows(SAMPLE_ORDER.customerDetails);
    assert.deepEqual(
      rows.map((r) => r.key),
      ['fullName', 'companyOrTin', 'phone', 'email', 'address', 'receiptNote']
    );

    const lines = formatReceiptCustomerBlockLines(SAMPLE_ORDER.customerDetails);
    assert.ok(lines.some((l) => l.includes('Adaeze Nwosu')));
    assert.ok(lines.some((l) => l.includes('Apex Medics Ltd')));
    assert.ok(lines.some((l) => l.includes('PO #402 · 6-Month Warranty')));
  });

  it('matches CRM customers across name, phone, email, and company/TIN', () => {
    const directory: CustomerProfile[] = [
      {
        id: 'c1',
        orgId: 'org-1',
        fullName: 'Adaeze Nwosu',
        phoneNumber: '08094455667',
        email: 'adaeze@apexmed.ng',
        companyOrTin: 'Apex Medics Ltd',
        loyaltyPointsBalance: 120,
        totalSpend: 550000,
        createdAt: Date.now(),
      },
      {
        id: 'c2',
        orgId: 'org-1',
        fullName: 'Tunde Bakare',
        phoneNumber: '08023334455',
        email: 'tunde@lagos.ng',
        loyaltyPointsBalance: 40,
        totalSpend: 90000,
        createdAt: Date.now(),
      },
    ];

    assert.equal(matchCrmCustomersForPos(directory, 'Apex Medics')[0]?.id, 'c1');
    assert.equal(matchCrmCustomersForPos(directory, '0802333')[0]?.id, 'c2');
    const converted = customerProfileToReceiptDetails(directory[0]);
    assert.equal(converted.companyOrTin, 'Apex Medics Ltd');
  });

  it('embeds CUSTOMER / BILL TO details in ESC/POS thermal print buffer, WhatsApp text, email HTML, and secure WhatsApp dispatch URL', () => {
    const escPayload = orderToEscPosPayload(SAMPLE_ORDER, {
      storeName: 'Mbite Flagship',
      branchAddress: '14 Allen Avenue, Ikeja',
    });
    const escResult = buildEscPosReceiptBuffer(escPayload, '80mm', false);
    const decoded = new TextDecoder().decode(escResult.byteBuffer);
    assert.ok(decoded.includes('CUSTOMER / BILL TO'));
    assert.ok(decoded.includes('Adaeze Nwosu'));
    assert.ok(decoded.includes('Apex Medics Ltd'));
    assert.ok(decoded.includes('PO #402'));

    const waText = formatDigitalReceiptWhatsAppText({
      storeName: 'Mbite Flagship',
      branchName: 'Ikeja HQ',
      order: SAMPLE_ORDER,
    });
    assert.ok(waText.includes('Customer: Adaeze Nwosu'));
    assert.ok(waText.includes('Apex Medics Ltd'));
    assert.ok(waText.includes('PO #402 · 6-Month Warranty'));

    const emailHtml = generateDigitalReceiptHtmlEmail(
      {
        storeName: 'Mbite Flagship',
        branchName: 'Ikeja HQ',
        order: SAMPLE_ORDER,
      },
      'adaeze@apexmed.ng'
    );
    assert.ok(emailHtml.htmlBody.includes('Adaeze Nwosu'));
    assert.ok(emailHtml.htmlBody.includes('Apex Medics Ltd'));
    assert.ok(emailHtml.htmlBody.includes('12 Admiralty Way, Lekki'));

    const secureWa = buildSecurePdfWhatsAppDispatchUrl('08094455667', {
      storeName: 'Mbite Flagship',
      branchName: 'Ikeja HQ',
      order: SAMPLE_ORDER,
    });
    const decodedUrl = decodeURIComponent(secureWa.whatsappUrl);
    assert.ok(decodedUrl.includes('Adaeze Nwosu'));
    assert.ok(decodedUrl.includes('Apex Medics Ltd'));
    assert.ok(decodedUrl.includes('PO #402 · 6-Month Warranty'));
  });
});
