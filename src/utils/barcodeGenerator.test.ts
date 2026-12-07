import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEan13ChecksumDigit,
  validateEan13Checksum,
  generateStoreEan13Barcode,
  generateVerticalCode128,
  encodeBarcodeToSvgBars,
  encodeQrMatrix,
  formatVerticalStickerTagline,
  matchStockQuantitiesForQueue,
  expandBatchStickerPages,
  generatePrintReadySvgSheet,
  LABEL_PAPER_PRESETS,
  DEFAULT_STICKER_METADATA_CONFIG,
} from './barcodeGenerator';
import { Product } from '../types/paysync';

const sampleProduct: Product = {
  id: 'prod-btq-1',
  sku: 'BTQ-NVY-XL-084',
  barcode: '2040112345674',
  name: 'Adire Silk Two-Piece Set',
  category: 'Ready-to-Wear',
  costPrice: 12000,
  sellingPrice: 18500,
  price: 18500,
  stock: 18,
  branchStock: { ikeja: 18, alaba: 9, uyo: 4 },
  reorderLevel: 4,
  unit: 'Set',
  batchNumber: 'B-908',
  expiryDate: '2027-09-30',
  variantMeta: 'Size: XL | Color: Navy',
  businessType: 'boutique',
};

describe('Auto-Barcode Generator & Label Studio Engine', () => {
  it('computes exact Modulo-10 checksum digit and validates 13-digit EAN-13 codes', () => {
    // 400638133393 -> checksum 1
    assert.equal(computeEan13ChecksumDigit('400638133393'), 1);
    assert.equal(validateEan13Checksum('4006381333931'), true);
    assert.equal(validateEan13Checksum('4006381333932'), false);
  });

  it('generates valid 13-digit store EAN-13 barcodes with 200-299 internal prefix and valid Modulo-10 checksum', () => {
    for (let prefix = 200; prefix <= 299; prefix += 19) {
      const code = generateStoreEan13Barcode({
        storePrefix: prefix,
        branchId: 'ikeja',
        itemSeed: 1234567,
      });
      assert.equal(code.length, 13);
      assert.equal(code.slice(0, 3), String(prefix));
      assert.equal(validateEan13Checksum(code), true);
    }
  });

  it('generates vertical-specific Code-128 alphanumeric SKUs for Boutique and Pharmacy', () => {
    const btqCode = generateVerticalCode128({
      vertical: 'boutique',
      productName: 'Navy Linen Blazer',
      variantMeta: 'Size: XL | Color: Navy',
      seedNumber: 84,
    });
    assert.match(btqCode, /^BTQ-[A-Z0-9]{3}-XL-084$/);

    const phmCode = generateVerticalCode128({
      vertical: 'pharmacy',
      productName: 'Amoxicillin 500mg Capsules',
      seedNumber: 500,
    });
    assert.equal(phmCode, 'PHM-AMX-500');
  });

  it('encodes both EAN-13 and Code-128 strings into crisp SVG vector bar arrays', () => {
    const ean = generateStoreEan13Barcode({ storePrefix: 205 });
    const eanEncoded = encodeBarcodeToSvgBars(ean, 'EAN-13');
    assert.equal(eanEncoded.formatUsed, 'EAN-13');
    assert.equal(eanEncoded.normalizedCode, ean);
    assert.ok(eanEncoded.bars.length > 20);
    assert.ok(eanEncoded.bars.some((b) => b.isGuard));

    const c128Encoded = encodeBarcodeToSvgBars('BTQ-NVY-XL-084', 'CODE-128');
    assert.equal(c128Encoded.formatUsed, 'CODE-128');
    assert.equal(c128Encoded.normalizedCode, 'BTQ-NVY-XL-084');
    assert.ok(c128Encoded.bars.length > 25);
  });

  it('formats vertical-specific sticker taglines accurately across Boutique, Pharmacy/Supermarket, and Gadgets', () => {
    const btqTag = formatVerticalStickerTagline(sampleProduct, 'boutique');
    assert.equal(btqTag, 'SIZE: XL | COLOR: NAVY');

    const phmTag = formatVerticalStickerTagline(
      { ...sampleProduct, businessType: 'pharmacy', batchNumber: 'B902', expiryDate: '2027-09-30' },
      'pharmacy'
    );
    assert.equal(phmTag, 'BATCH: B902 | EXP: 09/2027');

    const gadTag = formatVerticalStickerTagline(
      { ...sampleProduct, businessType: 'phones_and_gadgets' },
      'phones_and_gadgets'
    );
    assert.equal(gadTag, 'WARRANTY VERIFIED');
  });

  it('matches current branch stock quantities in 1 click and chunks A4 / Thermal pages accurately', () => {
    const initialQueue = [
      { product: sampleProduct, quantity: 1, barcodeFormat: 'EAN-13' as const },
    ];
    const matchedIkeja = matchStockQuantitiesForQueue(initialQueue, 'ikeja');
    assert.equal(matchedIkeja[0].quantity, 18);

    // Thermal 40x30 (1-Up) -> 18 individual pages
    const thermalPages = expandBatchStickerPages(matchedIkeja, 'thermal_40x30');
    assert.equal(thermalPages.length, 18);
    assert.equal(thermalPages[0].length, 1);

    // A4 3x8 (24-Up) with 30 total stickers -> 2 A4 sheets (24 + 6)
    const a4Pages = expandBatchStickerPages(
      [{ product: sampleProduct, quantity: 30, barcodeFormat: 'EAN-13' }],
      'a4_3x8_24up'
    );
    assert.equal(a4Pages.length, 2);
    assert.equal(a4Pages[0].length, 24);
    assert.equal(a4Pages[1].length, 6);
    assert.equal(LABEL_PAPER_PRESETS.a4_4x10_40up.labelsPerSheet, 40);
  });

  it('generates a valid vector SVG sticker sheet for download', () => {
    const svg = generatePrintReadySvgSheet({
      queue: [{ product: sampleProduct, quantity: 4, barcodeFormat: 'EAN-13' }],
      presetId: 'a4_3x8_24up',
      storeHeader: 'URBANVIBE BOUTIQUE - LEKKI',
      metadataConfig: DEFAULT_STICKER_METADATA_CONFIG,
      activeVertical: 'boutique',
    });
    assert.ok(svg.includes('<svg'));
    assert.ok(svg.includes('URBANVIBE BOUTIQUE - LEKKI'));
    assert.ok(svg.includes('NGN 18,500'));
    assert.ok(svg.includes('SIZE: XL | COLOR: NAVY'));
  });

  it('generates real QR matrix labels and supports 58mm and 80mm thermal presets', () => {
    const qr = encodeQrMatrix('MBT-GC-8841');
    assert.ok(qr.size >= 21);
    assert.equal(qr.modules.length, qr.size * qr.size);
    assert.ok(qr.modules.some(Boolean));

    assert.equal(LABEL_PAPER_PRESETS.thermal_58mm.pageCssRule.includes('58mm'), true);
    assert.equal(LABEL_PAPER_PRESETS.thermal_80mm.pageCssRule.includes('80mm'), true);

    const qrSvg = generatePrintReadySvgSheet({
      queue: [{ product: sampleProduct, quantity: 1, barcodeFormat: 'QR' }],
      presetId: 'thermal_58mm',
      storeHeader: 'MBITEOS STORE',
      metadataConfig: DEFAULT_STICKER_METADATA_CONFIG,
      activeVertical: 'boutique',
    });
    assert.ok(qrSvg.includes('<svg'));
    assert.ok(qrSvg.includes('2040112345674'));
  });
});
