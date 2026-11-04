import { Product } from '../types/paysync';

export interface ParsedCSVProduct {
  name: string;
  category: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  barcode: string;
  sku: string;
  unit?: string;
  isValid: boolean;
  errors: string[];
}

export interface CSVImportResult {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  products: ParsedCSVProduct[];
}

/**
 * Calculates the official GS1 EAN-13 check digit for a 12-digit number.
 */
export function calculateEAN13CheckDigit(twelveDigits: string): number {
  if (twelveDigits.length !== 12 || !/^\d{12}$/.test(twelveDigits)) {
    throw new Error('Input must be exactly 12 digits');
  }

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(twelveDigits[i], 10);
    // 1-indexed: odd positions (i=0,2,4,6,8,10) weight 1, even positions (i=1,3,5,7,9,11) weight 3
    sum += i % 2 === 0 ? digit * 1 : digit * 3;
  }

  const remainder = sum % 10;
  return remainder === 0 ? 0 : 10 - remainder;
}

/**
 * Validates a 13-digit EAN-13 barcode including check digit verification.
 */
export function validateEAN13(barcode: string): boolean {
  const clean = barcode.trim();
  if (!/^\d{13}$/.test(clean)) return false;

  const body = clean.slice(0, 12);
  const expectedCheck = calculateEAN13CheckDigit(body);
  const actualCheck = parseInt(clean[12], 10);

  return expectedCheck === actualCheck;
}

/**
 * Generates an authentic EAN-13 barcode with country prefix (Default: 615 for Nigeria).
 */
export function generateEAN13Barcode(prefix = '615'): string {
  const sanitizedPrefix = prefix.replace(/\D/g, '').slice(0, 3).padEnd(3, '6');
  // Generate 9 random digits to make 12 total digits
  let randomNine = '';
  for (let i = 0; i < 9; i++) {
    randomNine += Math.floor(Math.random() * 10).toString();
  }
  const twelveDigits = `${sanitizedPrefix}${randomNine}`;
  const checkDigit = calculateEAN13CheckDigit(twelveDigits);

  return `${twelveDigits}${checkDigit}`;
}

/**
 * Matches a scanned barcode against the active inventory list.
 * Supports exact barcode, clean SKU, or partial fallback.
 */
export function matchProductByBarcode(products: Product[], scannedCode: string): Product | null {
  if (!scannedCode || !scannedCode.trim()) return null;

  const target = scannedCode.trim().toLowerCase();

  // 1. Exact barcode match
  const byBarcode = products.find((p) => p.barcode && p.barcode.trim().toLowerCase() === target);
  if (byBarcode) return byBarcode;

  // 2. Exact SKU match
  const bySku = products.find((p) => p.sku && p.sku.trim().toLowerCase() === target);
  if (bySku) return bySku;

  // 3. Fallback: match without leading zeroes
  const unpadded = target.replace(/^0+/, '');
  if (unpadded.length > 0) {
    const byUnpadded = products.find((p) => {
      const pBarcode = (p.barcode || '').trim().toLowerCase().replace(/^0+/, '');
      const pSku = (p.sku || '').trim().toLowerCase().replace(/^0+/, '');
      return pBarcode === unpadded || pSku === unpadded;
    });
    if (byUnpadded) return byUnpadded;
  }

  return null;
}

/**
 * Parses and validates CSV spreadsheet text for bulk SKU onboarding.
 * Expected columns: Product Name, Category, Cost Price, Selling Price, Initial Stock, Barcode
 */
export function parseBulkProductCSV(csvContent: string): CSVImportResult {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length <= 1) {
    return { totalRows: 0, validCount: 0, invalidCount: 0, products: [] };
  }

  // Parse header
  const header = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));
  const nameIdx = header.findIndex((h) => h.includes('name') || h.includes('product') || h.includes('item'));
  const catIdx = header.findIndex((h) => h.includes('cat'));
  const costIdx = header.findIndex((h) => h.includes('cost') || h.includes('cogs') || h.includes('buying'));
  const priceIdx = header.findIndex(
    (h) => (h.includes('sell') || h.includes('retail') || h.includes('price')) && !h.includes('cost')
  );
  const stockIdx = header.findIndex((h) => h.includes('stock') || h.includes('qty') || h.includes('quantity'));
  const barcodeIdx = header.findIndex((h) => h.includes('bar') || h.includes('code') || h.includes('ean'));

  const results: ParsedCSVProduct[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    // Simple CSV row parser handling quotes
    const cells: string[] = [];
    let insideQuote = false;
    let currentCell = '';

    for (let charIdx = 0; charIdx < rawLine.length; charIdx++) {
      const char = rawLine[charIdx];
      if (char === '"' || char === "'") {
        insideQuote = !insideQuote;
      } else if (char === ',' && !insideQuote) {
        cells.push(currentCell.trim().replace(/^["']|["']$/g, ''));
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    cells.push(currentCell.trim().replace(/^["']|["']$/g, ''));

    const name = nameIdx !== -1 && cells[nameIdx] ? cells[nameIdx].trim() : `Imported Product ${i}`;
    const category = catIdx !== -1 && cells[catIdx] ? cells[catIdx].trim() : 'Food & Grains';
    const rawCost = costIdx !== -1 && cells[costIdx] ? parseFloat(cells[costIdx].replace(/[^0-9.]/g, '')) : NaN;
    const rawPrice = priceIdx !== -1 && cells[priceIdx] ? parseFloat(cells[priceIdx].replace(/[^0-9.]/g, '')) : NaN;
    const rawStock = stockIdx !== -1 && cells[stockIdx] ? parseInt(cells[stockIdx].replace(/[^0-9]/g, ''), 10) : 10;
    const rawBarcode = barcodeIdx !== -1 && cells[barcodeIdx] ? cells[barcodeIdx].replace(/[^0-9A-Za-z_-]/g, '') : '';

    const errors: string[] = [];
    if (!name || name.length < 2) errors.push('Product name is required');
    if (isNaN(rawPrice) || rawPrice <= 0) errors.push('Invalid selling price');
    if (isNaN(rawCost) || rawCost < 0) errors.push('Invalid cost price');
    if (rawPrice < rawCost) errors.push('Selling price is lower than cost price');

    const finalBarcode = rawBarcode || generateEAN13Barcode();
    const sku = `SKU-IMP-${Math.floor(1000 + Math.random() * 9000)}`;

    results.push({
      name,
      category,
      costPrice: isNaN(rawCost) ? 0 : rawCost,
      sellingPrice: isNaN(rawPrice) ? 0 : rawPrice,
      stock: isNaN(rawStock) ? 0 : rawStock,
      barcode: finalBarcode,
      sku,
      unit: 'Pieces',
      isValid: errors.length === 0,
      errors,
    });
  }

  const validCount = results.filter((p) => p.isValid).length;
  return {
    totalRows: results.length,
    validCount,
    invalidCount: results.length - validCount,
    products: results,
  };
}

/**
 * Returns a ready-to-download sample CSV template string for Nigerian stores.
 */
export function generateSampleCSVTemplate(): string {
  return `Product Name,Category,Cost Price,Selling Price,Initial Stock,Barcode
Indomie Onion Chicken 70g (Carton),Food & Grains,9500,11200,45,6151234567890
Golden Penny Spaghetti 500g,Food & Grains,650,850,120,6159876543210
Peak Evaporated Milk 160g (Tin),Dairy & Beverages,550,700,90,6152345678901
Dettol Antiseptic Liquid 250ml,Toiletries & Household,1400,1850,30,6153456789012
Chi Exotic Mango Nectar 1L,Drinks & Alcohol,1100,1450,40,6154567890123
Pringles Sour Cream & Onion 107g,Snacks & Confectionery,1800,2400,25,6155678901234
Molfix Diaper Size 4 (Maxi Pack),Baby & Mothercare,5200,6500,18,6156789012345`;
}

/**
 * Generates an SVG barcode visual representation (Code 128 / EAN style bars).
 */
export function generateBarcodeBarPattern(code: string): number[] {
  // Deterministic pseudo-bar widths (1, 2, 3, or 4 units) based on characters
  const widths: number[] = [2, 1, 1, 2]; // Start guard
  const clean = code.replace(/\D/g, '') || '6150000000000';

  for (let i = 0; i < clean.length; i++) {
    const digit = parseInt(clean[i], 10);
    // Patterns of 4 bars/spaces per digit
    widths.push(1 + (digit % 2));
    widths.push(1 + ((digit >> 1) % 2));
    widths.push(1 + ((digit >> 2) % 2));
    widths.push(1 + ((digit * 3) % 2));
    if (i === 5) {
      // Middle guard
      widths.push(1, 1, 1, 1, 1);
    }
  }

  widths.push(2, 1, 2); // Stop guard
  return widths;
}

/**
 * Plays a pleasant synthetic checkout scanner beep via Web Audio API.
 * Frequency: 1250Hz for success, 320Hz for unrecognized warning.
 */
export function playScannerBeep(type: 'success' | 'error' = 'success'): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1250, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.12);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.22);
    }
  } catch (e) {
    // AudioContext blocked or not supported
  }
}
