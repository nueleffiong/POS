import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEAN13CheckDigit,
  validateEAN13,
  generateEAN13Barcode,
  matchProductByBarcode,
  parseBulkProductCSV,
  generateBarcodeBarPattern,
} from './barcodeLogic';
import { Product } from '../types/paysync';

describe('Module 11: Barcode Scanning & Rapid SKU Management Tests', () => {
  test('calculateEAN13CheckDigit computes standard GS1 check digit correctly', () => {
    // Known standard EAN-13: 4006381333931 -> 12 digits: 400638133393 -> check digit: 1
    const check1 = calculateEAN13CheckDigit('400638133393');
    assert.equal(check1, 1);

    // Nigerian prefix test: 615123456789 -> check digit
    const check2 = calculateEAN13CheckDigit('615123456789');
    assert.ok(check2 >= 0 && check2 <= 9);
    assert.equal(typeof check2, 'number');
  });

  test('validateEAN13 correctly verifies valid vs invalid barcodes', () => {
    assert.equal(validateEAN13('4006381333931'), true);
    assert.equal(validateEAN13('4006381333932'), false); // Wrong check digit
    assert.equal(validateEAN13('12345'), false); // Too short
    assert.equal(validateEAN13('ABC6381333931'), false); // Non-digit
  });

  test('generateEAN13Barcode creates valid 13-digit Nigerian EAN-13 code with 615 prefix', () => {
    const code = generateEAN13Barcode('615');
    assert.equal(code.length, 13);
    assert.ok(code.startsWith('615'));
    assert.equal(validateEAN13(code), true);
  });

  test('matchProductByBarcode matches exact barcode, SKU, and unpadded numbers', () => {
    const mockProducts: Product[] = [
      {
        id: 'p1',
        name: 'Indomie Super Pack',
        sku: 'IND-SP-40',
        barcode: '8901234567890',
        category: 'Food & Grains',
        costPrice: 12000,
        price: 14500,
        sellingPrice: 14500,
        stock: 35,
        reorderLevel: 5,
        unit: 'Pieces',
        supplier: 'Dufil',
        expiryDate: '2027-12-31',
      },
      {
        id: 'p2',
        name: 'Peak Milk Refill',
        sku: 'PEAK-RF-400',
        barcode: '00615987654321',
        category: 'Dairy & Beverages',
        costPrice: 4200,
        price: 4800,
        sellingPrice: 4800,
        stock: 66,
        reorderLevel: 10,
        unit: 'Pieces',
        supplier: 'FrieslandCampina',
        expiryDate: '2027-12-31',
      },
    ];

    // Match by barcode
    const match1 = matchProductByBarcode(mockProducts, '8901234567890');
    assert.equal(match1?.id, 'p1');

    // Match by SKU (case-insensitive)
    const match2 = matchProductByBarcode(mockProducts, 'ind-sp-40');
    assert.equal(match2?.id, 'p1');

    // Match unpadded barcode
    const match3 = matchProductByBarcode(mockProducts, '615987654321');
    assert.equal(match3?.id, 'p2');

    // Not found
    const matchNotFound = matchProductByBarcode(mockProducts, '9999999999999');
    assert.equal(matchNotFound, null);
  });

  test('parseBulkProductCSV parses and validates CSV rows with error flagging', () => {
    const validCSV = `Product Name,Category,Cost Price,Selling Price,Initial Stock,Barcode
Golden Penny Semovita 5kg,Food & Grains,7500,8900,40,6151122334455
Dano Powder Milk 800g,Dairy & Beverages,5500,6900,25,6155566778899
Broken Item without Price,Snacks,2000,0,10,6150000000000`;

    const result = parseBulkProductCSV(validCSV);
    assert.equal(result.totalRows, 3);
    assert.equal(result.validCount, 2);
    assert.equal(result.invalidCount, 1);
    assert.equal(result.products[0].name, 'Golden Penny Semovita 5kg');
    assert.equal(result.products[0].sellingPrice, 8900);
    assert.equal(result.products[0].isValid, true);
    assert.equal(result.products[2].isValid, false);
    assert.ok(result.products[2].errors.some((e) => e.includes('Invalid selling price')));
  });

  test('generateBarcodeBarPattern generates printable bar widths', () => {
    const pattern = generateBarcodeBarPattern('6151234567890');
    assert.ok(Array.isArray(pattern));
    assert.ok(pattern.length >= 30);
    assert.ok(pattern.every((w) => w >= 1 && w <= 4));
  });
});
