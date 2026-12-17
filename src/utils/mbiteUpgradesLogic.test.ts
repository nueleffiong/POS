import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  buildExcelTemplateWorkbook,
  buildGrnIdempotencyKey,
  buildManualCustomerDebt,
  computeRecoverableInputVat,
  formatDeviceSerialLines,
  formatPrescriptionReceiptLines,
  markProductDeviceUnitsSold,
  normalizeManualGrnLines,
  parseDeviceUnitsFromText,
  parseWorkbookBufferToSkus,
  resolveExpenseCategoryLabel,
  shouldSuggestSerialTracking,
  validateDeviceUnitForSale,
  validatePharmacyPrescription,
} from './mbiteUpgradesLogic';
import type { CartItem, Product } from '../types/paysync';

test('Excel template workbook round-trips cleanly via SheetJS parser and validates rows', () => {
  const wb = buildExcelTemplateWorkbook();
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseWorkbookBufferToSkus(new Uint8Array(buf));

  assert.equal(parsed.rows.length, 4);
  assert.equal(parsed.validRows.length, 4);
  assert.equal(parsed.invalidRows.length, 0);

  const drink = parsed.validRows[0];
  assert.equal(drink.sku, 'DRK-TROPHY-600ML');
  assert.equal(drink.posPrice, 900);
  assert.equal(drink.storefrontPrice, 950);
  assert.equal(drink.vatCategory, 'standard_7_5');
  assert.equal(drink.syncToStorefront, true);

  const cable = parsed.validRows[2];
  assert.equal(cable.sku, 'HRD-CABLE-6MM-DC');
  assert.equal(cable.allowDecimalQty, true);
  assert.equal(cable.warrantyMonths, 12);

  const phone = parsed.validRows[3];
  assert.equal(phone.sku, 'PHN-IP15P-256');
  assert.equal(phone.posPrice, 1650000);
  assert.equal(phone.storefrontPrice, 1680000);
  assert.equal(phone.vatCategory, 'standard_7_5');
  assert.equal(phone.syncToStorefront, true);
  assert.equal(phone.requiresSerialTracking, true);
  assert.equal(phone.deviceUnits.length, 2);
  assert.equal(phone.deviceUnits[0].imei, '354829104829101');
  assert.equal(phone.deviceUnits[0].serialNumber, 'F2LZN981Q6L');
});

test('Excel parser flags missing SKU or invalid POS price as invalid rows', () => {
  const sheet = XLSX.utils.json_to_sheet([
    { SKU: '', 'Product Name': 'Broken Item', 'POS Price': 5000, 'Stock Qty': 3 },
    { SKU: 'OK-1', 'Product Name': 'Valid Item', 'POS Price': 0, 'Stock Qty': 5 },
    { SKU: 'OK-2', 'Product Name': 'Good Phone', Category: 'Phones', 'POS Price': 250000, 'Stock Qty': 1 },
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, 'Import');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const parsed = parseWorkbookBufferToSkus(new Uint8Array(buf));
  assert.equal(parsed.validRows.length, 1);
  assert.equal(parsed.invalidRows.length, 2);
  assert.ok(parsed.invalidRows[0].errors.includes('Missing SKU'));
  assert.ok(parsed.invalidRows[1].errors.includes('Invalid POS Price'));
});

test('IMEI/Serial tracking auto-suggests on gadget categories, blocks already-sold units, and marks sold', () => {
  assert.equal(shouldSuggestSerialTracking('Phones'), true);
  assert.equal(shouldSuggestSerialTracking('Accessories'), true);
  assert.equal(shouldSuggestSerialTracking('Food & Grains'), false);

  const units = parseDeviceUnitsFromText('354829104829101|SN-A1, 354829104829102|SN-A2', 'PHN1');
  assert.equal(units.length, 2);

  const soldUnits = markProductDeviceUnitsSold(
    units,
    [{ unitId: units[0].id, imei: '354829104829101', serialNumber: 'SN-A1' }],
    'REC-9901'
  );
  assert.equal(soldUnits[0].status, 'sold');
  assert.equal(soldUnits[0].soldReceiptId, 'REC-9901');
  assert.equal(soldUnits[1].status, 'available');

  const product: Product = {
    id: 'p-1',
    sku: 'PHN1',
    barcode: '123',
    name: 'Galaxy S24',
    category: 'Phones',
    costPrice: 900000,
    sellingPrice: 1050000,
    price: 1050000,
    stock: 2,
    reorderLevel: 1,
    unit: 'Unit',
    expiryDate: '2029-12-31',
    requiresSerialTracking: true,
    deviceUnits: soldUnits,
  };

  const blocked = validateDeviceUnitForSale({ product, imei: '354829104829101' });
  assert.equal(blocked.valid, false);
  assert.match(blocked.reason || '', /already sold/i);

  const allowed = validateDeviceUnitForSale({ product, imei: '354829104829102' });
  assert.equal(allowed.valid, true);
  assert.equal(allowed.matchedUnitId, units[1].id);

  const cartItem: CartItem = {
    product,
    quantity: 1,
    selectedDeviceUnits: [{ imei: '354829104829102', serialNumber: 'SN-A2' }],
  };
  assert.deepEqual(formatDeviceSerialLines(cartItem), ['IMEI: 354829104829102 | S/N: SN-A2']);
});

test('Pharmacy Prescription validation and receipt formatting', () => {
  const missing = validatePharmacyPrescription({ patientName: '', dosageInstructions: '1 tab daily' });
  assert.equal(missing.valid, false);

  const ok = validatePharmacyPrescription({
    patientName: 'Adaeze Nwosu',
    rxReference: 'RX-2026-884',
    prescribingDoctor: 'Dr. Tunde Bakare (St. Nicholas)',
    dispensingPharmacist: 'Pharm. Blessing Okon',
    dosageInstructions: 'Take 2 tablets twice daily after meals for 5 days',
    attachedItemSkus: ['Coartem 80/480mg'],
  });
  assert.equal(ok.valid, true);
  assert.ok(ok.normalized);

  const lines = formatPrescriptionReceiptLines(ok.normalized!);
  assert.equal(lines[0], 'PHARMACY PRESCRIPTION & DOSAGE (Rx)');
  assert.ok(lines.some((l) => l.includes('Adaeze Nwosu') && l.includes('RX-2026-884')));
  assert.ok(lines.some((l) => l.includes('Dr. Tunde Bakare')));
  assert.ok(lines.some((l) => l.includes('Take 2 tablets twice daily')));
});

test('Manual GRN idempotency key and multi-line normalization', () => {
  assert.equal(buildGrnIdempotencyKey('GRN-2026-041', 'phn-ip15'), 'grn:GRN-2026-041:PHN-IP15');

  const normalized = normalizeManualGrnLines([
    {
      sku: 'NEW-ANKER-20K',
      productName: 'Anker 20,000mAh PowerCore',
      category: 'Accessories',
      quantityReceived: 3,
      costPerUnit: 42000,
      imeiSerialsText: 'SN-ANK-01, SN-ANK-02, SN-ANK-03',
    },
  ]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].isNewSku, true);
  assert.equal(normalized[0].totalCost, 126000);
  assert.equal(normalized[0].deviceUnits.length, 3);
});

test('Manual Debtor builder computes balanceDue, daysOverdue, and status', () => {
  const now = new Date('2026-11-26T12:00:00Z').getTime();
  const overdue = buildManualCustomerDebt(
    {
      customerName: 'Chidi Obi Enterprises',
      phone: '08035551234',
      amountOwed: 150000,
      amountPaid: 50000,
      dueDate: '2026-11-20',
      invoiceRef: 'INV-882',
      notes: 'Bulk crates',
    },
    now
  );
  assert.equal(overdue.valid, true);
  assert.equal(overdue.debt?.balanceDue, 100000);
  assert.equal(overdue.debt?.status, 'overdue');
  assert.ok((overdue.debt?.daysOverdue || 0) >= 5);

  const cleared = buildManualCustomerDebt(
    {
      customerName: 'Tolu Mart',
      phone: '08090001111',
      amountOwed: 40000,
      amountPaid: 40000,
      dueDate: '2026-12-01',
    },
    now
  );
  assert.equal(cleared.debt?.status, 'cleared');
  assert.equal(cleared.debt?.balanceDue, 0);
});

test('Custom Others expense category label and recoverable input VAT calculation', () => {
  assert.equal(resolveExpenseCategoryLabel('Others', 'Generator Servicing'), 'Others — Generator Servicing');
  assert.equal(resolveExpenseCategoryLabel('Store Rent', 'Ignored'), 'Store Rent');
  assert.equal(computeRecoverableInputVat(107500, true, 7.5), 7500);
  assert.equal(computeRecoverableInputVat(107500, false, 7.5), 0);
});
