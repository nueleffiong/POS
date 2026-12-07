import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { BusinessVerticalType, Product } from '../types/paysync';

export type BarcodeStandardFormat = 'EAN-13' | 'CODE-128' | 'QR';

export type LabelPresetId =
  | 'thermal_40x30'
  | 'thermal_50x25'
  | 'thermal_38x25'
  | 'thermal_58mm'
  | 'thermal_80mm'
  | 'a4_3x8_24up'
  | 'a4_4x10_40up';

export interface LabelPaperPreset {
  id: LabelPresetId;
  title: string;
  shortTitle: string;
  category: 'thermal_roll' | 'a4_sheet';
  widthMm: number;
  heightMm: number;
  columns: number;
  rowsPerSheet: number;
  labelsPerSheet: number;
  pageCssRule: string;
  description: string;
}

export interface StickerMetadataConfig {
  showStoreHeader: boolean;
  showProductName: boolean;
  showSellingPrice: boolean;
  showBarcodeGraphic: boolean;
  showVerticalTagline: boolean;
}

export interface StickerBatchQueueItem {
  product: Product;
  quantity: number;
  barcodeFormat: BarcodeStandardFormat;
}

export interface SvgBarRect {
  x: number;
  width: number;
  isGuard?: boolean;
}

export interface EncodedSvgBarcode {
  bars: SvgBarRect[];
  totalWidth: number;
  normalizedCode: string;
  formatUsed: BarcodeStandardFormat;
}

export const LABEL_PAPER_PRESETS: Record<LabelPresetId, LabelPaperPreset> = {
  thermal_40x30: {
    id: 'thermal_40x30',
    title: 'Thermal Roll — 40mm × 30mm (1-Up Standard Retail/Boutique Tag)',
    shortTitle: '40mm × 30mm Thermal (1-Up)',
    category: 'thermal_roll',
    widthMm: 40,
    heightMm: 30,
    columns: 1,
    rowsPerSheet: 1,
    labelsPerSheet: 1,
    pageCssRule: '@page { size: 40mm 30mm; margin: 0; }',
    description: 'Standard direct-thermal adhesive price & garment hangtag sticker',
  },
  thermal_50x25: {
    id: 'thermal_50x25',
    title: 'Thermal Roll — 50mm × 25mm (1-Up or 2-Up Supermarket/Pharmacy Sticker)',
    shortTitle: '50mm × 25mm Thermal',
    category: 'thermal_roll',
    widthMm: 50,
    heightMm: 25,
    columns: 1,
    rowsPerSheet: 1,
    labelsPerSheet: 1,
    pageCssRule: '@page { size: 50mm 25mm; margin: 0; }',
    description: 'Wide shelf & medicine pack sticker for FMCG supermarkets and pharmacies',
  },
  thermal_38x25: {
    id: 'thermal_38x25',
    title: 'Thermal Roll — 38mm × 25mm (Compact Jewelry / Eyewear / Accessory Tag)',
    shortTitle: '38mm × 25mm Compact',
    category: 'thermal_roll',
    widthMm: 38,
    heightMm: 25,
    columns: 1,
    rowsPerSheet: 1,
    labelsPerSheet: 1,
    pageCssRule: '@page { size: 38mm 25mm; margin: 0; }',
    description: 'Compact high-density barcode tag for cosmetics, accessories, and small packs',
  },
  thermal_58mm: {
    id: 'thermal_58mm',
    title: '58mm Thermal Receipt/Label Roll (Compact POS Roll)',
    shortTitle: '58mm Thermal Roll',
    category: 'thermal_roll',
    widthMm: 54,
    heightMm: 35,
    columns: 1,
    rowsPerSheet: 1,
    labelsPerSheet: 1,
    pageCssRule: '@page { size: 58mm auto; margin: 0; }',
    description: 'Prints shelf & gift card labels on standard 58mm Bluetooth/USB thermal printers',
  },
  thermal_80mm: {
    id: 'thermal_80mm',
    title: '80mm Thermal Receipt/Label Roll (Standard POS Roll)',
    shortTitle: '80mm Thermal Roll',
    category: 'thermal_roll',
    widthMm: 76,
    heightMm: 45,
    columns: 1,
    rowsPerSheet: 1,
    labelsPerSheet: 1,
    pageCssRule: '@page { size: 80mm auto; margin: 0; }',
    description: 'Prints wide shelf tags & QR labels on standard 80mm POS thermal printers',
  },
  a4_3x8_24up: {
    id: 'a4_3x8_24up',
    title: 'A4 Sticker Sheet — 3 × 8 Grid (24 Labels per A4 sheet, 70mm × 37mm)',
    shortTitle: 'A4 Sheet 3 × 8 (24-Up)',
    category: 'a4_sheet',
    widthMm: 70,
    heightMm: 37,
    columns: 3,
    rowsPerSheet: 8,
    labelsPerSheet: 24,
    pageCssRule: '@page { size: A4 portrait; margin: 5mm; }',
    description: '24 die-cut adhesive stickers per standard A4 laser/inkjet sheet (70mm × 37mm)',
  },
  a4_4x10_40up: {
    id: 'a4_4x10_40up',
    title: 'A4 Sticker Sheet — 4 × 10 Grid (40 Labels per A4 sheet, 52.5mm × 29.7mm)',
    shortTitle: 'A4 Sheet 4 × 10 (40-Up)',
    category: 'a4_sheet',
    widthMm: 52.5,
    heightMm: 29.7,
    columns: 4,
    rowsPerSheet: 10,
    labelsPerSheet: 40,
    pageCssRule: '@page { size: A4 portrait; margin: 5mm; }',
    description: '40 high-density product labels per A4 laser/inkjet sheet (52.5mm × 29.7mm)',
  },
};

export const DEFAULT_STICKER_METADATA_CONFIG: StickerMetadataConfig = {
  showStoreHeader: true,
  showProductName: true,
  showSellingPrice: true,
  showBarcodeGraphic: true,
  showVerticalTagline: true,
};

/**
 * Computes the exact GS1 Modulo-10 Checksum Digit for a 12-digit numeric string.
 * Odd indices (0, 2, 4, 6, 8, 10) have weight 1; even indices (1, 3, 5, 7, 9, 11) have weight 3.
 */
export function computeEan13ChecksumDigit(twelveDigits: string): number {
  const cleaned = twelveDigits.replace(/\D/g, '');
  if (cleaned.length !== 12) {
    throw new Error(`EAN-13 prefix must be exactly 12 digits (received "${twelveDigits}")`);
  }

  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = parseInt(cleaned[i], 10);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Validates whether a 13-digit numeric string has a valid Modulo-10 EAN-13 checksum digit.
 */
export function validateEan13Checksum(ean13: string): boolean {
  const cleaned = ean13.trim();
  if (!/^\d{13}$/.test(cleaned)) return false;
  const expectedChecksum = computeEan13ChecksumDigit(cleaned.slice(0, 12));
  return expectedChecksum === parseInt(cleaned[12], 10);
}

/**
 * Generates a valid 13-digit EAN-13 retail barcode using internal store prefix 200–299
 * plus branch/item digits and the exact Modulo-10 13th checksum digit.
 */
export function generateStoreEan13Barcode(options?: {
  storePrefix?: number | string;
  branchId?: string;
  itemSeed?: number | string;
}): string {
  let numericPrefix = 204;
  if (options?.storePrefix !== undefined) {
    const parsed = parseInt(String(options.storePrefix).replace(/\D/g, ''), 10);
    if (!isNaN(parsed) && parsed >= 200 && parsed <= 299) {
      numericPrefix = parsed;
    } else if (!isNaN(parsed)) {
      numericPrefix = 200 + (Math.abs(parsed) % 100);
    }
  } else {
    numericPrefix = 200 + Math.floor(Math.random() * 100);
  }

  const prefixStr = String(numericPrefix).padStart(3, '2').slice(0, 3);

  // Derive 2 branch digits from branchId (or 01 default)
  let branchDigits = '01';
  if (options?.branchId) {
    let hash = 0;
    for (let i = 0; i < options.branchId.length; i++) {
      hash = (hash * 31 + options.branchId.charCodeAt(i)) % 99;
    }
    branchDigits = String(Math.max(1, hash)).padStart(2, '0');
  }

  // Derive 7 item digits
  let itemDigits = '';
  if (options?.itemSeed !== undefined) {
    const cleanedSeed = String(options.itemSeed).replace(/\D/g, '');
    if (cleanedSeed.length >= 7) {
      itemDigits = cleanedSeed.slice(-7);
    } else if (cleanedSeed.length > 0) {
      itemDigits = cleanedSeed.padStart(7, '0');
    }
  }

  if (!itemDigits) {
    for (let i = 0; i < 7; i++) {
      itemDigits += Math.floor(Math.random() * 10).toString();
    }
  }

  const twelveDigits = `${prefixStr}${branchDigits}${itemDigits}`.slice(0, 12);
  const checksum = computeEan13ChecksumDigit(twelveDigits);
  return `${twelveDigits}${checksum}`;
}

const VERTICAL_PREFIX_MAP: Record<BusinessVerticalType, string> = {
  boutique: 'BTQ',
  pharmacy: 'PHM',
  supermarket: 'SUP',
  phones_and_gadgets: 'GAD',
  homeware: 'HMW',
  qsr_eatery: 'QSR',
  general_retail: 'RTL',
  solar_energy: 'SOL',
  wholesale_fmcg: 'WHL',
  liquor_drinks: 'DRK',
  hardware_building: 'HRD',
};

/**
 * Generates a high-density alphanumeric Code-128 SKU/barcode tailored to the merchant's vertical
 * (e.g., `BTQ-NVY-XL-084` for Boutiques or `PHM-AMX-500` for Pharmacies).
 */
export function generateVerticalCode128(options: {
  vertical?: BusinessVerticalType;
  productName?: string;
  variantMeta?: string;
  category?: string;
  seedNumber?: number;
}): string {
  const vertical = options.vertical || 'supermarket';
  const vPrefix = VERTICAL_PREFIX_MAP[vertical] || 'RTL';

  // Extract 3-letter product token from primary alphabetic word in productName or category
  const alphaWords = (options.productName || options.category || '')
    .toUpperCase()
    .replace(/[^A-Z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  let middleToken = 'ITM';
  if (alphaWords.length >= 1) {
    const word = alphaWords[0];
    const firstChar = word[0];
    const restConsonants = word.slice(1).replace(/[AEIOU]/g, '');
    const combined = `${firstChar}${restConsonants}`;
    middleToken = (combined.length >= 3 ? combined : word).slice(0, 3).padEnd(3, 'X');
  } else {
    const defaults: Record<BusinessVerticalType, string> = {
      boutique: 'NVY',
      pharmacy: 'AMX',
      supermarket: 'FMC',
      phones_and_gadgets: 'PRO',
      homeware: 'DEC',
      qsr_eatery: 'CBO',
      general_retail: 'GEN',
      solar_energy: 'INV',
      wholesale_fmcg: 'CTN',
      liquor_drinks: 'CRT',
      hardware_building: 'BLD',
    };
    middleToken = defaults[vertical] || 'GEN';
  }

  // Extract variant/size/dosage token if available
  const metaUpper = `${options.variantMeta || ''} ${options.productName || ''}`.toUpperCase();
  const numSuffix =
    options.seedNumber !== undefined
      ? String(Math.abs(options.seedNumber) % 1000).padStart(3, '0')
      : String(Math.floor(100 + Math.random() * 900));

  if (vertical === 'boutique') {
    const sizeMatch = metaUpper.match(/\b(XXL|XL|XS|SM|MD|LG|S|M|L)\b/);
    const sizeToken = sizeMatch ? sizeMatch[1] : 'XL';
    return `${vPrefix}-${middleToken}-${sizeToken}-${numSuffix}`;
  }

  if (vertical === 'pharmacy') {
    const mgMatch = metaUpper.match(/\b(\d{2,4})\s*(MG|ML|MCG|G|IU)?\b/);
    const doseToken = mgMatch ? mgMatch[1].slice(0, 4) : numSuffix;
    return `${vPrefix}-${middleToken}-${doseToken}`;
  }

  return `${vPrefix}-${middleToken}-${numSuffix}`;
}

interface JsBarcodeEncodingChunk {
  data: string;
  text?: string;
  options?: {
    height?: number;
  };
}

function bitStringToRects(bits: string, guardMask?: boolean[]): { bars: SvgBarRect[]; totalWidth: number } {
  const bars: SvgBarRect[] = [];
  let i = 0;
  while (i < bits.length) {
    if (bits[i] === '1') {
      const start = i;
      const isGuard = guardMask ? Boolean(guardMask[i]) : false;
      while (i < bits.length && bits[i] === '1' && (guardMask ? Boolean(guardMask[i]) === isGuard : true)) {
        i++;
      }
      bars.push({
        x: start,
        width: i - start,
        isGuard,
      });
    } else {
      i++;
    }
  }
  return { bars, totalWidth: bits.length };
}

/**
 * Encodes an EAN-13 or Code-128 barcode string using `jsbarcode` into crisp SVG vector
 * bar coordinates with quiet zones and checksum protection.
 */
export function encodeBarcodeToSvgBars(
  rawCode: string,
  preferredFormat?: BarcodeStandardFormat
): EncodedSvgBarcode {
  const trimmed = (rawCode || '').trim();
  const isDigitsOnly = /^\d+$/.test(trimmed);

  const shouldUseEan13 =
    (preferredFormat === 'EAN-13' && isDigitsOnly && (trimmed.length === 12 || trimmed.length === 13)) ||
    (!preferredFormat && isDigitsOnly && trimmed.length === 13 && validateEan13Checksum(trimmed));

  if (shouldUseEan13) {
    const twelve = trimmed.slice(0, 12).padEnd(12, '0');
    const check = computeEan13ChecksumDigit(twelve);
    const ean13 = `${twelve}${check}`;

    const target: { encodings?: JsBarcodeEncodingChunk[] } = {};
    JsBarcode(target, ean13, {
      format: 'EAN13',
      displayValue: false,
      margin: 0,
      width: 2,
      height: 100,
    });

    const quietZone = '000000000';
    let bits = quietZone;
    const guardMask: boolean[] = new Array(quietZone.length).fill(false);

    for (const chunk of target.encodings || []) {
      const chunkBits = String(chunk.data || '');
      const isGuardChunk = Number(chunk.options?.height || 100) > 100;
      bits += chunkBits;
      for (let i = 0; i < chunkBits.length; i++) {
        guardMask.push(isGuardChunk);
      }
    }

    bits += quietZone;
    for (let i = 0; i < quietZone.length; i++) {
      guardMask.push(false);
    }

    const { bars, totalWidth } = bitStringToRects(bits, guardMask);
    return {
      bars,
      totalWidth,
      normalizedCode: ean13,
      formatUsed: 'EAN-13',
    };
  }

  // Alphanumeric / Default: Code-128 via JsBarcode
  const cleanCode128 =
    trimmed.replace(/[^\x20-\x7E]/g, '').slice(0, 32) || 'MBITE-001';

  const target: { encodings?: JsBarcodeEncodingChunk[] } = {};
  JsBarcode(target, cleanCode128, {
    format: 'CODE128',
    displayValue: false,
    margin: 0,
    width: 2,
    height: 100,
  });

  const quietZone = '0000000000';
  const encodedBits = (target.encodings || []).map((chunk) => String(chunk.data || '')).join('');
  const bits = `${quietZone}${encodedBits}${quietZone}`;

  const { bars, totalWidth } = bitStringToRects(bits);
  return {
    bars,
    totalWidth,
    normalizedCode: cleanCode128,
    formatUsed: 'CODE-128',
  };
}

/**
 * Generates an authentic QR matrix grid from `qrcode` for synchronous SVG / vector rendering.
 */
export function encodeQrMatrix(rawValue: string): { size: number; modules: boolean[] } {
  const payload = (rawValue || '').trim() || 'MBITE-001';
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const modules: boolean[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      modules.push(Boolean(qr.modules.get(r, c)));
    }
  }
  return { size, modules };
}

/**
 * Formats the Vertical-Specific Sticker Tagline required on adhesive price tags:
 * - Pharmacy / Supermarket: `BATCH: [X] | EXP: MM/YYYY`
 * - Boutique: `SIZE: [XL] | COLOR: [NAVY]`
 * - Phones & Gadgets / Homeware: `WARRANTY VERIFIED`
 */
export function formatVerticalStickerTagline(
  product: Pick<
    Product,
    'batchNumber' | 'expiryDate' | 'variantMeta' | 'variantMetadata' | 'businessType' | 'category'
  >,
  activeVertical?: BusinessVerticalType
): string {
  const vertical = product.businessType || activeVertical || 'supermarket';

  if (vertical === 'boutique') {
    const metaStr = product.variantMeta || '';
    const sizeFromMeta =
      product.variantMetadata?.size ||
      metaStr.match(/size\s*[:=-]?\s*([A-Za-z0-9/]+)/i)?.[1] ||
      'XL';
    const colorFromMeta =
      product.variantMetadata?.color ||
      metaStr.match(/color\s*[:=-]?\s*([A-Za-z0-9\s]+?)(?:\||,|$)/i)?.[1]?.trim() ||
      'NAVY';
    return `SIZE: ${sizeFromMeta.toUpperCase()} | COLOR: ${colorFromMeta.toUpperCase()}`;
  }

  if (vertical === 'phones_and_gadgets' || vertical === 'homeware') {
    return 'WARRANTY VERIFIED';
  }

  // Pharmacy, Supermarket, QSR, General Retail: BATCH: [X] | EXP: MM/YYYY
  const metaStr = product.variantMeta || '';
  const batchCode =
    product.batchNumber ||
    product.variantMetadata?.batch ||
    metaStr.match(/batch\s*[:=-]?\s*([A-Za-z0-9-]+)/i)?.[1] ||
    'B-204';

  let expFormatted = '12/2027';
  if (product.expiryDate && product.expiryDate.trim()) {
    const rawExp = product.expiryDate.trim();
    const isoMatch = rawExp.match(/^(\d{4})-(\d{2})/);
    if (isoMatch) {
      expFormatted = `${isoMatch[2]}/${isoMatch[1]}`;
    } else {
      expFormatted = rawExp;
    }
  }

  return `BATCH: ${batchCode.toUpperCase()} | EXP: ${expFormatted}`;
}

/**
 * 1-Click "Match Current Stock Quantity" helper: sets each selected SKU's sticker count
 * to match its current stock count in the active branch (minimum 1 sticker).
 */
export function matchStockQuantitiesForQueue(
  queue: StickerBatchQueueItem[],
  activeBranchId = 'all'
): StickerBatchQueueItem[] {
  return queue.map((item) => {
    const branchStockVal =
      activeBranchId !== 'all' && item.product.branchStock
        ? item.product.branchStock[activeBranchId]
        : undefined;
    const resolvedStock = branchStockVal !== undefined ? branchStockVal : item.product.stock;
    return {
      ...item,
      quantity: Math.max(1, Math.round(resolvedStock || 1)),
    };
  });
}

/**
 * Expands the batch queue into individual sticker instances and chunks them into pages
 * according to the selected paper preset (1 per page for Thermal Rolls, 24 or 40 per page for A4 Grids).
 */
export function expandBatchStickerPages(
  queue: StickerBatchQueueItem[],
  presetId: LabelPresetId,
  maxStickersCap = 500
): StickerBatchQueueItem[][] {
  const preset = LABEL_PAPER_PRESETS[presetId] || LABEL_PAPER_PRESETS.thermal_40x30;
  const flatStickers: StickerBatchQueueItem[] = [];

  for (const entry of queue) {
    const count = Math.max(0, Math.min(maxStickersCap - flatStickers.length, entry.quantity));
    for (let i = 0; i < count; i++) {
      flatStickers.push({ ...entry, quantity: 1 });
    }
    if (flatStickers.length >= maxStickersCap) break;
  }

  if (flatStickers.length === 0) return [];

  const pages: StickerBatchQueueItem[][] = [];
  const perPage = Math.max(1, preset.labelsPerSheet);
  for (let i = 0; i < flatStickers.length; i += perPage) {
    pages.push(flatStickers.slice(i, i + perPage));
  }

  return pages;
}

/**
 * Generates a standalone, print-ready SVG document containing the batch of barcode stickers
 * so merchants can save/download vector sheets for external printing.
 */
export function generatePrintReadySvgSheet(options: {
  queue: StickerBatchQueueItem[];
  presetId: LabelPresetId;
  storeHeader: string;
  metadataConfig: StickerMetadataConfig;
  activeVertical?: BusinessVerticalType;
  currencyCode?: string;
}): string {
  const preset = LABEL_PAPER_PRESETS[options.presetId] || LABEL_PAPER_PRESETS.thermal_40x30;
  const pages = expandBatchStickerPages(options.queue, options.presetId, 120);
  const firstPage = pages[0] || [];

  const pxPerMm = 3.78;
  const cardW = Math.round(preset.widthMm * pxPerMm);
  const cardH = Math.round(preset.heightMm * pxPerMm);
  const cols = preset.columns;
  const gap = preset.category === 'a4_sheet' ? 8 : 0;
  const rows = Math.max(1, Math.ceil(firstPage.length / cols));

  const sheetW = cols * cardW + (cols - 1) * gap + 16;
  const sheetH = rows * cardH + (rows - 1) * gap + 16;
  const currencyLabel = options.currencyCode || 'NGN';

  const escapeXml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const labelGroups = firstPage
    .map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 8 + col * (cardW + gap);
      const y = 8 + row * (cardH + gap);

      const codeToEncode =
        item.barcodeFormat === 'CODE-128'
          ? item.product.sku || item.product.barcode
          : item.product.barcode || item.product.sku;
      const tagline = formatVerticalStickerTagline(item.product, options.activeVertical);
      const priceText = `${currencyLabel} ${Number(item.product.price || 0).toLocaleString('en-NG')}`;

      const barAreaW = cardW - 20;
      const barAreaH = Math.max(22, Math.round(cardH * 0.28));

      let graphicXml = '';
      let displayCodeText = codeToEncode;

      if (item.barcodeFormat === 'QR') {
        const qr = encodeQrMatrix(codeToEncode);
        const qrDim = Math.min(barAreaH + 6, Math.round(cardW * 0.34));
        const modSize = qrDim / qr.size;
        const qrX = (cardW - qrDim) / 2;
        const qrY = Math.round(cardH * 0.43);
        const qrRects: string[] = [];
        for (let r = 0; r < qr.size; r++) {
          for (let c = 0; c < qr.size; c++) {
            if (qr.modules[r * qr.size + c]) {
              qrRects.push(
                `<rect x="${(qrX + c * modSize).toFixed(2)}" y="${(qrY + r * modSize).toFixed(2)}" width="${modSize.toFixed(2)}" height="${modSize.toFixed(2)}" fill="#000000" />`
              );
            }
          }
        }
        graphicXml = qrRects.join('');
      } else {
        const encoded = encodeBarcodeToSvgBars(codeToEncode, item.barcodeFormat);
        displayCodeText = encoded.normalizedCode;
        const scaleX = barAreaW / Math.max(1, encoded.totalWidth);
        graphicXml = encoded.bars
          .map(
            (b) =>
              `<rect x="${(10 + b.x * scaleX).toFixed(2)}" y="${Math.round(cardH * 0.46)}" width="${Math.max(0.8, b.width * scaleX).toFixed(2)}" height="${barAreaH}" fill="#000000" />`
          )
          .join('');
      }

      return `<g transform="translate(${x}, ${y})">
        <rect x="0" y="0" width="${cardW}" height="${cardH}" rx="4" fill="#FFFFFF" stroke="#E4E4E7" stroke-width="1" />
        ${
          options.metadataConfig.showStoreHeader
            ? `<text x="${cardW / 2}" y="13" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="7" font-weight="700" fill="#52525B">${escapeXml(options.storeHeader.toUpperCase().slice(0, 32))}</text>`
            : ''
        }
        ${
          options.metadataConfig.showProductName
            ? `<text x="${cardW / 2}" y="25" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="8.5" font-weight="800" fill="#09090B">${escapeXml(item.product.name.slice(0, 28))}</text>`
            : ''
        }
        ${
          options.metadataConfig.showSellingPrice
            ? `<text x="${cardW / 2}" y="39" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="800" fill="#09090B">${escapeXml(priceText)}</text>`
            : ''
        }
        ${options.metadataConfig.showBarcodeGraphic ? graphicXml : ''}
        ${
          options.metadataConfig.showBarcodeGraphic
            ? `<text x="${cardW / 2}" y="${Math.round(cardH * 0.46) + barAreaH + 10}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="7.5" font-weight="700" fill="#09090B">${escapeXml(displayCodeText)}</text>`
            : ''
        }
        ${
          options.metadataConfig.showVerticalTagline
            ? `<text x="${cardW / 2}" y="${cardH - 5}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="6.5" font-weight="600" fill="#52525B">${escapeXml(tagline.slice(0, 36))}</text>`
            : ''
        }
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${sheetW} ${sheetH}" width="${sheetW}" height="${sheetH}">
  <rect width="100%" height="100%" fill="#F7F7F5" />
  ${labelGroups}
</svg>`;
}
