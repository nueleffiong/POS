import { BusinessVerticalType, Product } from '../types/paysync';

export interface ParsedCSVProduct {
  name: string;
  category: string;
  brand?: string;
  costPrice: number;
  sellingPrice: number;
  stock: number;
  reorderLevel: number;
  barcode: string;
  sku: string;
  unit: string;
  variantMeta?: string;
  expiryDate?: string;
  supplier?: string;
  businessType?: BusinessVerticalType;
  isValid: boolean;
  errors: string[];
}

export interface CSVImportResult {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  detectedColumns: string[];
  totalCostValuation: number;
  totalRetailValuation: number;
  categories: string[];
  brands: string[];
  products: ParsedCSVProduct[];
}

export type DuplicateSkuMode = 'update_stock' | 'overwrite' | 'skip';

export interface BulkImportOptions {
  duplicateMode: DuplicateSkuMode;
  targetBranchId: string;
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
 * Splits a single CSV/TSV line respecting quoted fields and the detected delimiter.
 */
function splitSpreadsheetLine(rawLine: string, delimiter: string): string[] {
  const cells: string[] = [];
  let insideQuote = false;
  let currentCell = '';

  for (let charIdx = 0; charIdx < rawLine.length; charIdx++) {
    const char = rawLine[charIdx];
    if (char === '"') {
      insideQuote = !insideQuote;
    } else if (char === delimiter && !insideQuote) {
      cells.push(currentCell.trim().replace(/^["']|["']$/g, ''));
      currentCell = '';
    } else {
      currentCell += char;
    }
  }
  cells.push(currentCell.trim().replace(/^["']|["']$/g, ''));
  return cells;
}

/**
 * Parses and validates CSV / TSV / Accounting spreadsheet text for bulk SKU onboarding & stock sync.
 * Supports QuickBooks, Sage, Zoho Inventory, Tally, Excel, and Google Sheets headers.
 */
export function parseBulkProductCSV(csvContent: string): CSVImportResult {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  if (lines.length <= 1) {
    return {
      totalRows: 0,
      validCount: 0,
      invalidCount: 0,
      detectedColumns: [],
      totalCostValuation: 0,
      totalRetailValuation: 0,
      categories: [],
      brands: [],
      products: [],
    };
  }

  // Auto-detect delimiter (Tab \t from Excel paste, Semicolon ;, or Comma ,)
  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = tabCount > commaCount && tabCount >= semiCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const rawHeaders = splitSpreadsheetLine(firstLine, delimiter);
  const header = rawHeaders.map((h) => h.trim().toLowerCase().replace(/['"]/g, ''));

  const findHeaderIndex = (patterns: string[], excludePatterns: string[] = []) =>
    header.findIndex(
      (h) =>
        patterns.some((p) => h === p || h.includes(p)) &&
        !excludePatterns.some((ex) => h.includes(ex))
    );

  const skuIdx = findHeaderIndex(['sku', 'item code', 'item_code', 'sku_code', 'product code', 'part number', 'item no'], ['bar', 'ean']);
  const nameIdx = findHeaderIndex(['product name', 'item name', 'item_name', 'description', 'name', 'product', 'title', 'item'], ['code', 'sku', 'cat', 'brand']);
  const catIdx = findHeaderIndex(['category', 'cat', 'department', 'group', 'type', 'section']);
  const brandIdx = findHeaderIndex(['brand', 'manufacturer', 'make']);
  const supplierIdx = findHeaderIndex(['supplier', 'vendor', 'distributor']);
  const costIdx = findHeaderIndex(['cost', 'cogs', 'buying', 'purchase', 'unit cost', 'cost_price', 'avg cost']);
  const priceIdx = findHeaderIndex(
    ['selling', 'retail', 'price', 'rate', 'sales price', 'selling_price', 'unit price', 'mrp'],
    ['cost', 'buying', 'purchase']
  );
  const stockIdx = findHeaderIndex(['stock', 'qty', 'quantity', 'on hand', 'qty on hand', 'balance', 'initial stock', 'opening stock']);
  const reorderIdx = findHeaderIndex(['reorder', 'min stock', 'minimum', 'alert level', 'reorder_level']);
  const unitIdx = findHeaderIndex(['unit', 'uom', 'measure', 'pack']);
  const barcodeIdx = findHeaderIndex(['barcode', 'ean', 'upc', 'gtin', 'bar']);
  const variantIdx = findHeaderIndex(['variant', 'dosage', 'size', 'spec', 'meta', 'attribute', 'imei', 'batch', 'nafdac']);
  const expiryIdx = findHeaderIndex(['expiry', 'exp date', 'expiration', 'best before']);

  const results: ParsedCSVProduct[] = [];
  const categorySet = new Set<string>();
  const brandSet = new Set<string>();
  let totalCostValuation = 0;
  let totalRetailValuation = 0;

  for (let i = 1; i < lines.length; i++) {
    const cells = splitSpreadsheetLine(lines[i], delimiter);
    if (cells.every((c) => !c)) continue;

    const name = nameIdx !== -1 && cells[nameIdx] ? cells[nameIdx].trim() : '';
    const category = catIdx !== -1 && cells[catIdx] ? cells[catIdx].trim() : 'Food & Grains';
    const brand = brandIdx !== -1 && cells[brandIdx] ? cells[brandIdx].trim() : undefined;
    const supplier = supplierIdx !== -1 && cells[supplierIdx] ? cells[supplierIdx].trim() : undefined;

    const cleanNumeric = (val?: string) => {
      if (!val) return NaN;
      const stripped = val.replace(/[^0-9.-]/g, '');
      return stripped ? parseFloat(stripped) : NaN;
    };

    const rawCost = costIdx !== -1 ? cleanNumeric(cells[costIdx]) : NaN;
    const rawPrice = priceIdx !== -1 ? cleanNumeric(cells[priceIdx]) : NaN;
    const rawStock = stockIdx !== -1 && cells[stockIdx] ? parseInt(cells[stockIdx].replace(/[^0-9-]/g, ''), 10) : 0;
    const rawReorder = reorderIdx !== -1 && cells[reorderIdx] ? parseInt(cells[reorderIdx].replace(/[^0-9]/g, ''), 10) : 5;
    const unit = unitIdx !== -1 && cells[unitIdx] ? cells[unitIdx].trim() : 'Pieces';
    const rawBarcode = barcodeIdx !== -1 && cells[barcodeIdx] ? cells[barcodeIdx].replace(/[^0-9A-Za-z_-]/g, '') : '';
    const rawSku = skuIdx !== -1 && cells[skuIdx] ? cells[skuIdx].trim().toUpperCase() : '';
    const variantMeta = variantIdx !== -1 && cells[variantIdx] ? cells[variantIdx].trim() : undefined;
    const expiryDate = expiryIdx !== -1 && cells[expiryIdx] ? cells[expiryIdx].trim() : undefined;

    const errors: string[] = [];
    if (!name || name.length < 2) errors.push('Product name is required');
    if (isNaN(rawPrice) || rawPrice <= 0) errors.push('Invalid selling price: valid price (> 0) required');
    if (isNaN(rawCost) || rawCost < 0) errors.push('Valid cost price (>= 0) required');
    if (!isNaN(rawPrice) && !isNaN(rawCost) && rawPrice < rawCost) {
      errors.push('Selling price is below cost price');
    }
    if (isNaN(rawStock) || rawStock < 0) errors.push('Stock quantity cannot be negative');

    const finalBarcode = rawBarcode || generateEAN13Barcode();
    const prefix = category.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'SKU';
    const finalSku = rawSku || `${prefix}-${String(100 + i).padStart(3, '0')}`;
    const validCost = isNaN(rawCost) ? 0 : rawCost;
    const validPrice = isNaN(rawPrice) ? 0 : rawPrice;
    const validStock = isNaN(rawStock) || rawStock < 0 ? 0 : rawStock;
    const validReorder = isNaN(rawReorder) || rawReorder < 1 ? 5 : rawReorder;
    const isValid = errors.length === 0;

    if (isValid) {
      if (category) categorySet.add(category);
      if (brand) brandSet.add(brand);
      totalCostValuation += validCost * validStock;
      totalRetailValuation += validPrice * validStock;
    }

    results.push({
      name: name || `Row ${i} (Missing Name)`,
      category,
      brand,
      supplier,
      costPrice: validCost,
      sellingPrice: validPrice,
      stock: validStock,
      reorderLevel: validReorder,
      barcode: finalBarcode,
      sku: finalSku,
      unit,
      variantMeta,
      expiryDate,
      isValid,
      errors,
    });
  }

  const validCount = results.filter((p) => p.isValid).length;
  return {
    totalRows: results.length,
    validCount,
    invalidCount: results.length - validCount,
    detectedColumns: rawHeaders,
    totalCostValuation,
    totalRetailValuation,
    categories: Array.from(categorySet),
    brands: Array.from(brandSet),
    products: results,
  };
}

export const ACCOUNTING_CSV_PRESETS: Record<
  string,
  { id: string; label: string; subtitle: string; filename: string; content: string }
> = {
  accounting_erp: {
    id: 'accounting_erp',
    label: 'QuickBooks / Sage Accounting Export',
    subtitle: 'Standard accounting item list with Item Code, Description, On Hand, Cost & Sales Price',
    filename: 'PaySync_QuickBooks_Sage_Stock_Export.csv',
    content: [
      'Item Code,Product Description,Department,Brand,Unit Cost,Sales Price,Qty On Hand,Reorder Point,UOM,Barcode,Variant Meta',
      'QBK-FMCG-101,Golden Penny Semovita 10kg Bag,Food & Grains,Flour Mills NG,11200,13500,65,12,Bag,6151100220011,Pack: 10kg Sealed Sack',
      'QBK-FMCG-102,Devon Kings Cooking Oil 5L Keg,Food & Grains,PZ Wilmar,9800,11900,48,10,Keg,6151100220028,Volume: 5 Litres Cholesterol-Free',
      'QBK-DRK-204,Malta Guinness Can 330ml (24 Pack),Drinks & Beverages,Guinness NG,8400,10200,90,15,Case,6151100220035,Pack: 24x330ml Cans',
      'QBK-HPC-309,Sensodyne Rapid Relief Toothpaste 75ml,Toiletries & Household,Haleon,2100,2950,55,10,Tube,6151100220042,Variant: 75ml Fluoride',
      'QBK-DAI-412,Dano Full Cream Milk Powder 800g Tin,Dairy & Beverages,Arla Foods,5400,6800,36,8,Tin,6151100220059,Weight: 800g Foil Tin',
    ].join('\n'),
  },
  supermarket: {
    id: 'supermarket',
    label: 'Supermarket & FMCG Sheet',
    subtitle: 'High-velocity grocery, dairy, beverages & household SKUs',
    filename: 'PaySync_Supermarket_Catalog_Template.csv',
    content: [
      'SKU,Product Name,Category,Brand,Cost Price,Selling Price,Initial Stock,Reorder Level,Unit,Barcode,Variant Meta',
      'SUP-IND-70G,Indomie Onion Chicken 70g (Carton),Food & Grains,Dufil Prima,9500,11200,75,15,Carton,6151234567890,40 Packs x 70g Carton',
      'SUP-GPS-500,Golden Penny Spaghetti 500g,Food & Grains,Flour Mills NG,680,900,160,25,Pack,6159876543210,500g Slim Pasta Pack',
      'SUP-PEK-160,Peak Evaporated Milk 160g Tin,Dairy & Beverages,FrieslandCampina,580,750,120,20,Tin,6152345678901,160g Unsweetened Tin',
      'SUP-DET-250,Dettol Antiseptic Liquid 250ml,Toiletries & Household,Reckitt,1450,1950,45,10,Bottle,6153456789012,250ml First-Aid Bottle',
      'SUP-CHI-1L,Chi Exotic Mango & Coconut 1L,Drinks & Alcohol,Chivita,1150,1500,80,15,Pack,6154567890123,1L Tetra Pak',
    ].join('\n'),
  },
  pharmacy: {
    id: 'pharmacy',
    label: 'Pharmacy & MedStore FEFO Sheet',
    subtitle: 'Dosage strength, NAFDAC Reg No, batch & expiry tracking',
    filename: 'PaySync_Pharmacy_FEFO_Template.csv',
    content: [
      'SKU,Product Name,Category,Brand,Cost Price,Selling Price,Initial Stock,Reorder Level,Unit,Barcode,Variant Meta,Expiry Date',
      'PHM-AUG-625,Augmentin 625mg Duo Tablets (14s),Antibiotics,GSK Healthcare,14200,18500,42,10,Pack,6157001100211,NAFDAC A4-0912 | Batch B902,2027-09-30',
      'PHM-COA-80,Coartem 80/480mg Antimalarial (6s),Antimalarials,Novartis,4200,5600,95,20,Blister,6157001100228,NAFDAC A4-2281 | Adult Dose,2027-11-15',
      'PHM-VIT-1000,Redoxon Effervescent Vitamin C 1000mg,Vitamins & Supplements,Bayer,3800,5200,60,12,Tube,6157001100235,Orange 15 Effervescent Tabs,2028-03-01',
      'PHM-OMR-M3,Omron M3 Comfort Upper Arm BP Monitor,Medical Devices,Omron Healthcare,42000,56000,14,4,Unit,6157001100242,Intelli Wrap Cuff 22-42cm,2029-12-31',
    ].join('\n'),
  },
  boutique: {
    id: 'boutique',
    label: 'Boutique & Apparel Matrix Sheet',
    subtitle: 'Size, color, fabric composition & designer collection SKUs',
    filename: 'PaySync_Boutique_Apparel_Template.csv',
    content: [
      'SKU,Product Name,Category,Brand,Cost Price,Selling Price,Initial Stock,Reorder Level,Unit,Barcode,Variant Meta',
      'BTQ-ADR-L01,Adire Silk Two-Piece Resort Set,Ready-to-Wear,LagosLuxe Atelier,38000,65000,18,4,Set,6158002200119,Size: L | Color: Indigo Gold | 100% Silk',
      'BTQ-KFT-XL2,Senator Cashmere Tailored Kaftan,Menswear,UrbanVibe Couture,45000,78000,15,3,Piece,6158002200126,Size: XL | Color: Charcoal Navy | Italian Wool',
      'BTQ-BAG-09,Quilted calfskin Crossbody Clutch,Handbags & Leather,Zashadu Studio,85000,135000,8,2,Piece,6158002200133,Color: Emerald Green | Brass Hardware',
      'BTQ-oud-100,Royal Oud Intense Eau de Parfum 100ml,Fragrances,Arabian Niche,32000,54000,22,5,Bottle,6158002200140,100ml EDP Natural Spray',
    ].join('\n'),
  },
  phones_and_gadgets: {
    id: 'phones_and_gadgets',
    label: 'Phones, Gadgets & IMEI Sheet',
    subtitle: 'Smartphones, power banks, audio gear & warranty specs',
    filename: 'PaySync_Gadgets_IMEI_Template.csv',
    content: [
      'SKU,Product Name,Category,Brand,Cost Price,Selling Price,Initial Stock,Reorder Level,Unit,Barcode,Variant Meta',
      'GDG-SAM-A55,Samsung Galaxy A55 5G (256GB / 8GB),Smartphones,Samsung,495000,565000,12,3,Unit,6159003300115,256GB Awesome Navy | 1Yr Samsung NG Warranty',
      'GDG-ORA-27K,Oraimo FreePods Pro+ & 27000mAh PowerJet,Power & Charging,Oraimo,34000,46500,35,8,Unit,6159003300122,130W Type-C Laptop PD Fast Charge',
      'GDG-JBL-FL6,JBL Flip 6 Waterproof Bluetooth Speaker,Audio & Headsets,JBL Harman,118000,148000,16,4,Unit,6159003300139,IP67 Waterproof | 12Hr Playtime',
    ].join('\n'),
  },
};

/**
 * Returns a ready-to-download sample CSV template string for Nigerian stores.
 */
export function generateSampleCSVTemplate(presetKey = 'accounting_erp'): string {
  return (
    ACCOUNTING_CSV_PRESETS[presetKey]?.content ||
    ACCOUNTING_CSV_PRESETS.accounting_erp.content
  );
}

/**
 * Exports the current product catalog & branch stock levels to a CSV spreadsheet string
 * compatible with Excel, Google Sheets, QuickBooks, and Sage.
 */
export function exportCatalogToCSV(products: Product[], activeBranchId = 'all'): string {
  const headers = [
    'SKU',
    'Product Name',
    'Category',
    'Brand',
    'Cost Price',
    'Selling Price',
    'Stock Quantity',
    'Ikeja Branch Stock',
    'Alaba Branch Stock',
    'Uyo Branch Stock',
    'Reorder Level',
    'Unit',
    'Barcode',
    'Variant Meta',
    'Expiry Date',
  ];

  const escapeCsvCell = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = products.map((p) => {
    const bStock = p.branchStock || {
      ikeja: Math.round(p.stock * 0.45),
      alaba: Math.round(p.stock * 0.38),
      uyo: Math.max(0, p.stock - Math.round(p.stock * 0.45) - Math.round(p.stock * 0.38)),
    };
    const activeStock =
      activeBranchId === 'all'
        ? p.stock
        : bStock[activeBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? p.stock;

    return [
      p.sku,
      p.name,
      p.category,
      p.brand || 'Standard',
      p.costPrice,
      p.price,
      activeStock,
      bStock.ikeja ?? 0,
      bStock.alaba ?? 0,
      bStock.uyo ?? 0,
      p.reorderLevel,
      p.unit || 'Pieces',
      p.barcode || '',
      p.variantMeta || '',
      p.expiryDate || '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Generates an SVG barcode visual representation (Code 128 / EAN style bars).
 */
export function generateBarcodeBarPattern(code: string): number[] {
  const widths: number[] = [2, 1, 1, 2]; // Start guard
  const clean = code.replace(/\D/g, '') || '6150000000000';

  for (let i = 0; i < clean.length; i++) {
    const digit = parseInt(clean[i], 10);
    widths.push(1 + (digit % 2));
    widths.push(1 + ((digit >> 1) % 2));
    widths.push(1 + ((digit >> 2) % 2));
    widths.push(1 + ((digit * 3) % 2));
    if (i === 5) {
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
