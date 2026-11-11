import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_VERTICAL_CONFIGS,
  getVerticalFeatureFlags,
  isProductExpired,
  isProductNearExpiry,
  validateSerialOrImei,
  parseInventoryCsvContent,
  validateBranchFormInput,
  computeBranchInventoryPerformance,
} from './multiVerticalLogic';
import {
  parseBulkProductCSV,
  exportCatalogToCSV,
  ACCOUNTING_CSV_PRESETS,
} from './barcodeLogic';
import { Product } from '../types/paysync';

describe('PaySyncOS Multi-Vertical Catalog, CSV Bulk Parser, Anti-Fraud Guardrails & Branch Logic', () => {
  it('provides vertical profiles and feature flags for supermarket, pharmacy, boutique, phones_and_gadgets, homeware, and qsr_eatery', () => {
    assert.ok(BUSINESS_VERTICAL_CONFIGS.supermarket);
    assert.ok(BUSINESS_VERTICAL_CONFIGS.pharmacy);
    assert.ok(BUSINESS_VERTICAL_CONFIGS.boutique);
    assert.ok(BUSINESS_VERTICAL_CONFIGS.phones_and_gadgets);
    assert.ok(BUSINESS_VERTICAL_CONFIGS.homeware);
    assert.ok(BUSINESS_VERTICAL_CONFIGS.qsr_eatery);

    assert.equal(getVerticalFeatureFlags('pharmacy').enablePosExpiryLockout, true);
    assert.equal(getVerticalFeatureFlags('phones_and_gadgets').enableSerialImeiCapture, true);
    assert.equal(getVerticalFeatureFlags('boutique').enableSizeColorVariants, true);
    assert.equal(getVerticalFeatureFlags('qsr_eatery').enableRecipeBomDepletion, true);
  });

  it('detects expired products and near-expiry products (< 60 days) for POS lockout and AI Sentinel', () => {
    const refDate = new Date('2026-11-10T12:00:00Z');
    assert.equal(isProductExpired('2025-08-15', refDate), true);
    assert.equal(isProductExpired('2027-05-01', refDate), false);

    // Expiring in ~35 days -> near expiry (< 60 days)
    assert.equal(isProductNearExpiry('2026-12-15', 60, refDate), true);
    // Already expired -> not classified as near-expiry (it is expired)
    assert.equal(isProductNearExpiry('2025-08-15', 60, refDate), false);
    // Expiring in 2028 -> not near expiry
    assert.equal(isProductNearExpiry('2028-01-01', 60, refDate), false);
  });

  it('validates 15-digit IMEI and appliance serial numbers for POS anti-swap protection', () => {
    const emptyRes = validateSerialOrImei('   ');
    assert.equal(emptyRes.valid, false);

    const shortRes = validateSerialOrImei('12345');
    assert.equal(shortRes.valid, false);

    const validImei = validateSerialOrImei('358920104829104');
    assert.equal(validImei.valid, true);
    assert.equal(validImei.normalized, '358920104829104');

    const validSerial = validateSerialOrImei('SN-LUM-2026-9941');
    assert.equal(validSerial.valid, true);
    assert.equal(validSerial.normalized, 'SN-LUM-2026-9941');
  });

  it('parses CSV inventory rows and extracts unique categories and brands', () => {
    const sampleCsv = [
      'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
      'PHM-AUG-625,Augmentin 625mg Tablets,Antibiotics,GSK Healthcare,14200,18500,44,Dosage: 625mg BD',
      'PHM-EMZ-500,Emzor Paracetamol Pack,Analgesics,Emzor Pharma,1800,2600,120,Dosage: 500mg TDS',
    ].join('\n');

    const parsed = parseInventoryCsvContent(sampleCsv, 'pharmacy');
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].skuCode, 'PHM-AUG-625');
    assert.equal(parsed.items[0].sellingPrice, 18500);
    assert.deepEqual(parsed.categories, ['Antibiotics', 'Analgesics']);
    assert.deepEqual(parsed.brands, ['GSK Healthcare', 'Emzor Pharma']);
  });

  it('parses QuickBooks/Sage accounting CSV exports and tab-separated Excel rows in InventoryModule parser', () => {
    const qbPreset = ACCOUNTING_CSV_PRESETS.accounting_erp.content;
    const result = parseBulkProductCSV(qbPreset);
    assert.equal(result.validCount, 5);
    assert.equal(result.invalidCount, 0);
    assert.equal(result.products[0].sku, 'QBK-FMCG-101');
    assert.equal(result.products[0].brand, 'Flour Mills NG');
    assert.equal(result.products[0].stock, 65);
    assert.ok(result.totalCostValuation > 0);
    assert.ok(result.totalRetailValuation > result.totalCostValuation);

    const tsvContent = [
      'Item Code\tProduct Description\tDepartment\tUnit Cost\tSales Price\tQty On Hand',
      'XLS-901\tNivea Cocoa Body Lotion 400ml\tToiletries\t2400\t3300\t50',
    ].join('\n');
    const tsvResult = parseBulkProductCSV(tsvContent);
    assert.equal(tsvResult.validCount, 1);
    assert.equal(tsvResult.products[0].sku, 'XLS-901');
    assert.equal(tsvResult.products[0].stock, 50);
  });

  it('exports product catalog and branch stock levels to valid CSV format', () => {
    const sampleProducts: Product[] = [
      {
        id: 'p1',
        sku: 'BTQ-01',
        barcode: '6151112223334',
        name: 'Adire Silk Resort Set',
        category: 'Groceries',
        brand: 'LagosLuxe',
        costPrice: 38000,
        sellingPrice: 65000,
        price: 65000,
        stock: 20,
        branchStock: { ikeja: 12, alaba: 5, uyo: 3 },
        reorderLevel: 5,
        unit: 'Set',
        expiryDate: '2028-01-01',
      },
    ];
    const exported = exportCatalogToCSV(sampleProducts, 'all');
    assert.ok(exported.includes('SKU,Product Name,Category,Brand'));
    assert.ok(exported.includes('BTQ-01,Adire Silk Resort Set,Groceries,LagosLuxe,38000,65000,20,12,5,3'));
  });

  it('validates branch creation and manager-in-charge inputs including manager email', () => {
    const invalid = validateBranchFormInput({
      branchName: 'AB',
      locationAddress: '14 Allen Ave',
      managerName: 'Dr. Chioma',
      managerPhone: '08031234567',
    });
    assert.equal(invalid.valid, false);

    const invalidEmail = validateBranchFormInput({
      branchName: 'Victoria Island Flagship Boutique',
      locationAddress: '24 Ademola Adetokunbo Street, Victoria Island, Lagos',
      managerName: 'Afolabi Nnamdi',
      managerPhone: '+234 803 918 2201',
      managerEmail: 'invalid-email-address',
    });
    assert.equal(invalidEmail.valid, false);

    const valid = validateBranchFormInput({
      branchName: 'Victoria Island Flagship Boutique',
      locationAddress: '24 Ademola Adetokunbo Street, Victoria Island, Lagos',
      managerName: 'Afolabi Nnamdi',
      managerPhone: '+234 803 918 2201',
      managerEmail: 'afolabi.nnamdi@paysyncos.africa',
    });
    assert.equal(valid.valid, true);
  });

  it('calculates branch-specific SKU stock valuation, gross margin, top revenue SKUs, and near-expiry counts', () => {
    const refDate = new Date('2026-11-10T12:00:00Z');
    const sampleProducts: Product[] = [
      {
        id: 'p1',
        sku: 'BTQ-01',
        barcode: '111',
        name: 'Adire Silk Resort Set',
        category: 'Groceries',
        costPrice: 38000,
        sellingPrice: 65000,
        price: 65000,
        stock: 20,
        branchStock: { ikeja: 12, alaba: 5, uyo: 3 },
        reorderLevel: 5,
        unit: 'pc',
        expiryDate: '2026-12-15',
      },
    ];

    const perfIkeja = computeBranchInventoryPerformance(sampleProducts, 'ikeja', refDate);
    assert.equal(perfIkeja.totalUnitsInStock, 12);
    assert.equal(perfIkeja.totalCostValuation, 12 * 38000);
    assert.equal(perfIkeja.totalRetailValuation, 12 * 65000);
    assert.equal(perfIkeja.projectedGrossMargin, 12 * (65000 - 38000));
    assert.equal(perfIkeja.nearExpiryCount, 1);
    assert.equal(perfIkeja.topPerformingByRevenue.length, 1);
  });
});
