import * as XLSX from 'xlsx';
import type {
  CartItem,
  CustomerDebt,
  DeviceSerialUnit,
  OperatingExpense,
  PharmacyPrescription,
  Product,
  VatCategory,
} from '../types/paysync';

// ============================================================================
// 1. BULK SKU EXCEL / CSV PARSER & TEMPLATE BUILDER (SheetJS / xlsx)
// ============================================================================

export const EXCEL_SKU_TEMPLATE_HEADERS = [
  'SKU',
  'Product Name',
  'Category',
  'POS Price',
  'Wholesale Price',
  'Storefront Price',
  'Cost Price',
  'Stock Qty',
  'Single Unit Name',
  'Allow Decimal Qty',
  'Pack Name',
  'Items per Pack',
  'Full Pack Price',
  'Warranty Months',
  'VAT Category',
  'IMEI / Serial Numbers',
  'Sync to Storefront',
] as const;

export interface ParsedExcelSkuRow {
  rowNumber: number;
  sku: string;
  name: string;
  category: string;
  posPrice: number;
  wholesalePrice?: number;
  storefrontPrice?: number;
  costPrice: number;
  stockQty: number;
  baseUnitLabel?: string;
  allowDecimalQty?: boolean;
  bulkUnitLabel?: string;
  unitsPerBulk?: number;
  bulkPrice?: number;
  warrantyMonths?: number;
  vatCategory: VatCategory;
  imeiSerials: string[];
  deviceUnits: DeviceSerialUnit[];
  requiresSerialTracking: boolean;
  syncToStorefront: boolean;
  isValid: boolean;
  errors: string[];
}

export interface ParsedExcelImportResult {
  rows: ParsedExcelSkuRow[];
  validRows: ParsedExcelSkuRow[];
  invalidRows: ParsedExcelSkuRow[];
}

export const GADGET_CATEGORIES = new Set([
  'phones',
  'gadgets',
  'electronics',
  'accessories',
  'phones & gadgets',
  'phones_and_gadgets',
  'smartphones',
  'laptops',
  'tablets',
  'solar',
  'solar & inverters',
  'power tools',
]);

export function shouldSuggestSerialTracking(category?: string): boolean {
  if (!category) return false;
  const normalized = category.trim().toLowerCase();
  if (GADGET_CATEGORIES.has(normalized)) return true;
  return (
    normalized.includes('phone') ||
    normalized.includes('gadget') ||
    normalized.includes('electronic') ||
    normalized.includes('accessor') ||
    normalized.includes('solar') ||
    normalized.includes('inverter')
  );
}

export function normalizeVatCategory(raw: unknown): VatCategory {
  const s = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (s === 'zero_rated' || s === 'zero' || s === '0' || s === '0%') return 'zero_rated';
  if (s === 'exempt' || s === 'vat_exempt' || s === 'tax_exempt') return 'exempt';
  return 'standard_7_5';
}

export function parseBooleanCell(raw: unknown, fallback = true): boolean {
  if (typeof raw === 'boolean') return raw;
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  if (['true', 'yes', '1', 'y', 'on'].includes(s)) return true;
  if (['false', 'no', '0', 'n', 'off'].includes(s)) return false;
  return fallback;
}

export function parseNumericCell(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[₦$£€,\s]/g, '');
  if (!cleaned) return NaN;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

/**
 * Parses comma-, semicolon-, or newline-separated IMEI/Serial strings.
 * Supports either single token (stored as IMEI if 14–16 digits, else Serial)
 * or explicit "IMEI|SN" / "IMEI / SN" pairs.
 */
export function parseDeviceUnitsFromText(
  rawText: string,
  skuSeed = 'UNIT'
): DeviceSerialUnit[] {
  if (!rawText || !rawText.trim()) return [];
  const tokens = rawText
    .split(/[\n,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const units: DeviceSerialUnit[] = [];

  tokens.forEach((token, idx) => {
    const pairMatch = token.split(/\s*[|/]\s*/).filter(Boolean);
    let imei: string | undefined;
    let serialNumber: string | undefined;

    if (pairMatch.length >= 2) {
      imei = pairMatch[0].replace(/^imei[:\s]*/i, '').trim() || undefined;
      serialNumber = pairMatch[1].replace(/^(s\/n|sn|serial)[:\s]*/i, '').trim() || undefined;
    } else {
      const cleaned = token.replace(/^(imei|s\/n|sn|serial)[:\s]*/i, '').trim();
      if (/^\d{14,17}$/.test(cleaned)) {
        imei = cleaned;
      } else if (/^imei/i.test(token)) {
        imei = cleaned;
      } else {
        serialNumber = cleaned;
      }
    }

    const dedupeKey = `${(imei || '').toUpperCase()}::${(serialNumber || '').toUpperCase()}`;
    if (!dedupeKey || dedupeKey === '::' || seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    units.push({
      id: `du-${skuSeed.replace(/[^A-Z0-9]/gi, '').slice(0, 8)}-${idx + 1}-${Math.abs(
        dedupeKey.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 7)
      )
        .toString(36)
        .slice(0, 5)}`,
      ...(imei ? { imei } : {}),
      ...(serialNumber ? { serialNumber } : {}),
      status: 'available',
      addedAt: Date.now(),
    });
  });

  return units;
}

function getHeaderField(record: Record<string, unknown>, candidates: string[]): unknown {
  const keys = Object.keys(record);
  for (const cand of candidates) {
    const target = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
    const foundKey = keys.find(
      (k) => k.toLowerCase().replace(/[^a-z0-9]/g, '') === target
    );
    if (foundKey !== undefined && record[foundKey] !== '' && record[foundKey] !== undefined) {
      return record[foundKey];
    }
  }
  return undefined;
}

export function parseSpreadsheetRowsToSkus(
  rawRecords: Record<string, unknown>[]
): ParsedExcelImportResult {
  const rows: ParsedExcelSkuRow[] = rawRecords.map((rec, index) => {
    const rowNumber = index + 2; // 1-indexed header + row
    const sku = String(
      getHeaderField(rec, ['SKU', 'SKU Code', 'Item Code', 'Product Code']) ?? ''
    )
      .trim()
      .toUpperCase();
    const name = String(
      getHeaderField(rec, ['Product Name', 'Name', 'Item Name', 'Description', 'Title']) ?? ''
    ).trim();
    const category =
      String(getHeaderField(rec, ['Category', 'Department', 'Group']) ?? '').trim() ||
      'General Retail';

    const rawPosPrice = getHeaderField(rec, ['POS Price', 'Selling Price', 'Price', 'Retail Price']);
    const rawWholesalePrice = getHeaderField(rec, ['Wholesale Price', 'Trade Price', 'Dealer Price']);
    const rawStorefrontPrice = getHeaderField(rec, ['Storefront Price', 'Online Price', 'Mbite Price']);
    const rawCostPrice = getHeaderField(rec, ['Cost Price', 'Unit Cost', 'Cost', 'Purchase Price']);
    const rawStockQty = getHeaderField(rec, ['Stock Qty', 'Stock', 'Qty', 'Quantity', 'Opening Stock']);
    const rawBaseUnit = String(
      getHeaderField(rec, ['Single Unit Name', 'Base Unit', 'Unit Name', 'Base Unit Label']) ?? ''
    ).trim();
    const rawAllowDecimal = getHeaderField(rec, ['Allow Decimal Qty', 'Decimal Qty', 'Fractional Qty']);
    const rawBulkUnit = String(
      getHeaderField(rec, ['Pack Name', 'Bulk Unit', 'Crate/Carton Name', 'Bulk Unit Label']) ?? ''
    ).trim();
    const rawUnitsPerBulk = getHeaderField(rec, ['Items per Pack', 'Units per Pack', 'Units per Crate']);
    const rawBulkPrice = getHeaderField(rec, ['Full Pack Price', 'Pack Price', 'Crate Price', 'Carton Price']);
    const rawWarrantyMonths = getHeaderField(rec, ['Warranty Months', 'Warranty Period', 'Warranty']);
    const rawVat = getHeaderField(rec, ['VAT Category', 'VAT', 'Tax Category']);
    const rawImeis = String(
      getHeaderField(rec, ['IMEI / Serial Numbers', 'IMEI', 'Serial Numbers', 'IMEI/Serial', 'Serials']) ?? ''
    ).trim();
    const rawSync = getHeaderField(rec, ['Sync to Storefront', 'Storefront Sync', 'Sync Online', 'Online']);

    const posPrice = parseNumericCell(rawPosPrice);
    const wholesalePriceParsed = parseNumericCell(rawWholesalePrice);
    const storefrontPriceParsed = parseNumericCell(rawStorefrontPrice);
    const costPriceParsed = parseNumericCell(rawCostPrice);
    const stockQtyParsed = parseNumericCell(rawStockQty);
    const unitsPerBulkParsed = parseNumericCell(rawUnitsPerBulk);
    const bulkPriceParsed = parseNumericCell(rawBulkPrice);
    const warrantyMonthsParsed = parseNumericCell(rawWarrantyMonths);

    const errors: string[] = [];
    if (!sku) errors.push('Missing SKU');
    if (!name) errors.push('Missing Product Name');
    if (!Number.isFinite(posPrice) || posPrice <= 0) errors.push('Invalid POS Price');
    if (Number.isFinite(stockQtyParsed) && stockQtyParsed < 0) errors.push('Negative Stock Qty');

    const deviceUnits = parseDeviceUnitsFromText(rawImeis, sku || `ROW${rowNumber}`);
    const vatCategory = normalizeVatCategory(rawVat);
    const syncToStorefront = parseBooleanCell(rawSync, true);
    const allowDecimalQty = parseBooleanCell(rawAllowDecimal, false);
    const costPrice =
      Number.isFinite(costPriceParsed) && costPriceParsed >= 0
        ? costPriceParsed
        : Number.isFinite(posPrice) && posPrice > 0
        ? Math.round(posPrice * 0.75)
        : 0;
    const stockQty =
      Number.isFinite(stockQtyParsed) && stockQtyParsed >= 0
        ? Math.floor(stockQtyParsed)
        : deviceUnits.length > 0
        ? deviceUnits.length
        : 0;
    const storefrontPrice =
      Number.isFinite(storefrontPriceParsed) && storefrontPriceParsed > 0
        ? storefrontPriceParsed
        : undefined;
    const wholesalePrice =
      Number.isFinite(wholesalePriceParsed) && wholesalePriceParsed > 0
        ? wholesalePriceParsed
        : undefined;
    const unitsPerBulk =
      Number.isFinite(unitsPerBulkParsed) && unitsPerBulkParsed > 1
        ? Math.floor(unitsPerBulkParsed)
        : undefined;
    const bulkPrice =
      Number.isFinite(bulkPriceParsed) && bulkPriceParsed > 0
        ? bulkPriceParsed
        : undefined;
    const warrantyMonths =
      Number.isFinite(warrantyMonthsParsed) && warrantyMonthsParsed > 0
        ? Math.floor(warrantyMonthsParsed)
        : undefined;

    return {
      rowNumber,
      sku,
      name,
      category,
      posPrice: Number.isFinite(posPrice) ? posPrice : 0,
      wholesalePrice,
      storefrontPrice,
      costPrice,
      stockQty,
      baseUnitLabel: rawBaseUnit || 'Unit',
      allowDecimalQty,
      bulkUnitLabel: rawBulkUnit || undefined,
      unitsPerBulk,
      bulkPrice,
      warrantyMonths,
      vatCategory,
      imeiSerials: deviceUnits.map((u) => [u.imei, u.serialNumber].filter(Boolean).join(' | ')),
      deviceUnits,
      requiresSerialTracking: deviceUnits.length > 0 || shouldSuggestSerialTracking(category),
      syncToStorefront,
      isValid: errors.length === 0,
      errors,
    };
  });

  return {
    rows,
    validRows: rows.filter((r) => r.isValid),
    invalidRows: rows.filter((r) => !r.isValid),
  };
}

export function parseWorkbookBufferToSkus(data: ArrayBuffer | Uint8Array): ParsedExcelImportResult {
  const workbook = XLSX.read(data, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { rows: [], validRows: [], invalidRows: [] };
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRecords = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return parseSpreadsheetRowsToSkus(rawRecords);
}

export function buildExcelTemplateWorkbook(): XLSX.WorkBook {
  const sampleRows = [
    {
      SKU: 'DRK-TROPHY-600ML',
      'Product Name': 'Trophy Lager Beer 60cl (Crate / Bottle)',
      Category: 'Liquor & Drinks',
      'POS Price': 900,
      'Wholesale Price': 800,
      'Storefront Price': 950,
      'Cost Price': 680,
      'Stock Qty': 173,
      'Single Unit Name': 'Bottle',
      'Allow Decimal Qty': 'FALSE',
      'Pack Name': 'Crate',
      'Items per Pack': 12,
      'Full Pack Price': 9200,
      'Warranty Months': '',
      'VAT Category': 'standard_7_5',
      'IMEI / Serial Numbers': '',
      'Sync to Storefront': 'TRUE',
    },
    {
      SKU: 'SOL-INV-5KVA-48V',
      'Product Name': 'Felicity 5kVA 48V Hybrid Solar Inverter',
      Category: 'Solar & Inverters',
      'POS Price': 685000,
      'Wholesale Price': 640000,
      'Storefront Price': 695000,
      'Cost Price': 570000,
      'Stock Qty': 6,
      'Single Unit Name': 'Unit',
      'Allow Decimal Qty': 'FALSE',
      'Pack Name': '',
      'Items per Pack': '',
      'Full Pack Price': '',
      'Warranty Months': 24,
      'VAT Category': 'standard_7_5',
      'IMEI / Serial Numbers': 'FLC-5K-2026-88101, FLC-5K-2026-88102',
      'Sync to Storefront': 'TRUE',
    },
    {
      SKU: 'HRD-CABLE-6MM-DC',
      'Product Name': '6mm Armored Solar DC Copper Cable',
      Category: 'Hardware & Building',
      'POS Price': 2400,
      'Wholesale Price': 2100,
      'Storefront Price': 2500,
      'Cost Price': 1750,
      'Stock Qty': 340,
      'Single Unit Name': 'Meter',
      'Allow Decimal Qty': 'TRUE',
      'Pack Name': 'Roll',
      'Items per Pack': 100,
      'Full Pack Price': 198000,
      'Warranty Months': 12,
      'VAT Category': 'standard_7_5',
      'IMEI / Serial Numbers': '',
      'Sync to Storefront': 'TRUE',
    },
    {
      SKU: 'PHN-IP15P-256',
      'Product Name': 'iPhone 15 Pro Max 256GB (Natural Titanium)',
      Category: 'Phones',
      'POS Price': 1650000,
      'Wholesale Price': 1610000,
      'Storefront Price': 1680000,
      'Cost Price': 1490000,
      'Stock Qty': 2,
      'Single Unit Name': 'Unit',
      'Allow Decimal Qty': 'FALSE',
      'Pack Name': '',
      'Items per Pack': '',
      'Full Pack Price': '',
      'Warranty Months': 12,
      'VAT Category': 'standard_7_5',
      'IMEI / Serial Numbers': '354829104829101|F2LZN981Q6L, 354829104829102|F2LZN982Q6L',
      'Sync to Storefront': 'TRUE',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...EXCEL_SKU_TEMPLATE_HEADERS],
  });
  worksheet['!cols'] = [
    { wch: 18 },
    { wch: 38 },
    { wch: 18 },
    { wch: 12 },
    { wch: 15 },
    { wch: 16 },
    { wch: 12 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
    { wch: 15 },
    { wch: 15 },
    { wch: 15 },
    { wch: 44 },
    { wch: 18 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'MbiteOS_SKUs');
  return workbook;
}

export function triggerExcelTemplateDownload(filename = 'MbiteOS_SKU_Import_Template.xlsx'): void {
  const wb = buildExcelTemplateWorkbook();
  XLSX.writeFile(wb, filename);
}

// ============================================================================
// 2. IMEI & SERIAL NUMBER TRACKING + RECEIPT FORMATTING
// ============================================================================

export function validateDeviceUnitForSale(params: {
  product: Product;
  imei?: string;
  serialNumber?: string;
  alreadyInCart?: { imei?: string; serialNumber?: string }[];
}): { valid: boolean; reason?: string; matchedUnitId?: string } {
  const cleanImei = (params.imei || '').trim().toUpperCase();
  const cleanSn = (params.serialNumber || '').trim().toUpperCase();

  if (!cleanImei && !cleanSn) {
    return { valid: false, reason: 'Enter or select an IMEI or Serial Number.' };
  }

  const units = params.product.deviceUnits || [];
  const soldMatch = units.find(
    (u) =>
      u.status === 'sold' &&
      ((cleanImei && u.imei?.toUpperCase() === cleanImei) ||
        (cleanSn && u.serialNumber?.toUpperCase() === cleanSn))
  );
  if (soldMatch) {
    return {
      valid: false,
      reason: `Device ${cleanImei || cleanSn} was already sold${
        soldMatch.soldReceiptId ? ` on receipt ${soldMatch.soldReceiptId}` : ''
      }.`,
    };
  }

  const duplicateInCart = (params.alreadyInCart || []).some(
    (u) =>
      (cleanImei && u.imei?.toUpperCase() === cleanImei) ||
      (cleanSn && u.serialNumber?.toUpperCase() === cleanSn)
  );
  if (duplicateInCart) {
    return {
      valid: false,
      reason: `Device ${cleanImei || cleanSn} is already attached to this cart.`,
    };
  }

  const availableMatch = units.find(
    (u) =>
      u.status === 'available' &&
      ((cleanImei && u.imei?.toUpperCase() === cleanImei) ||
        (cleanSn && u.serialNumber?.toUpperCase() === cleanSn))
  );

  return { valid: true, matchedUnitId: availableMatch?.id };
}

export function markProductDeviceUnitsSold(
  existingUnits: DeviceSerialUnit[] | undefined,
  soldSelections: { unitId?: string; imei?: string; serialNumber?: string }[],
  receiptNumber: string
): DeviceSerialUnit[] {
  const nextUnits = (existingUnits || []).map((u) => ({ ...u }));

  soldSelections.forEach((sel, idx) => {
    const cleanImei = sel.imei?.trim().toUpperCase();
    const cleanSn = sel.serialNumber?.trim().toUpperCase();
    const matchIndex = nextUnits.findIndex(
      (u) =>
        (sel.unitId && u.id === sel.unitId) ||
        (cleanImei && u.imei?.toUpperCase() === cleanImei) ||
        (cleanSn && u.serialNumber?.toUpperCase() === cleanSn)
    );

    if (matchIndex >= 0) {
      nextUnits[matchIndex] = {
        ...nextUnits[matchIndex],
        status: 'sold',
        soldReceiptId: receiptNumber,
      };
    } else if (cleanImei || cleanSn) {
      nextUnits.push({
        id: `du-sold-${receiptNumber}-${idx + 1}`,
        ...(sel.imei?.trim() ? { imei: sel.imei.trim() } : {}),
        ...(sel.serialNumber?.trim() ? { serialNumber: sel.serialNumber.trim() } : {}),
        status: 'sold',
        soldReceiptId: receiptNumber,
        addedAt: Date.now(),
      });
    }
  });

  return nextUnits;
}

export function formatDeviceSerialLines(item: CartItem, preferSerialNumberLabel = false): string[] {
  const lines: string[] = [];
  const isSolarOrHardwareItem =
    preferSerialNumberLabel ||
    /solar|inverter|battery|hardware|power tool/i.test(item.product.category || '');
  const snPrefix = isSolarOrHardwareItem ? 'Serial Number' : 'S/N';

  if (item.selectedDeviceUnits && item.selectedDeviceUnits.length > 0) {
    item.selectedDeviceUnits.forEach((u) => {
      const parts: string[] = [];
      if (u.imei) {
        parts.push(isSolarOrHardwareItem ? `Serial Number: ${u.imei}` : `IMEI: ${u.imei}`);
      }
      if (u.serialNumber) {
        parts.push(`${snPrefix}: ${u.serialNumber}`);
      }
      if (parts.length > 0) lines.push(parts.join(' | '));
    });
  } else if (item.serialOrImeiNumber && item.serialOrImeiNumber.trim()) {
    const raw = item.serialOrImeiNumber.trim();
    if (/imei|s\/n|serial/i.test(raw)) {
      lines.push(
        isSolarOrHardwareItem ? raw.replace(/^(imei|s\/n)[:\s]*/i, 'Serial Number: ') : raw
      );
    } else if (/^\d{14,17}$/.test(raw) && !isSolarOrHardwareItem) {
      lines.push(`IMEI: ${raw}`);
    } else {
      lines.push(`${snPrefix}: ${raw}`);
    }
  }
  return lines;
}

// ============================================================================
// 3. PHARMACY PRESCRIPTION (Rx) VALIDATION & RECEIPT FORMATTING
// ============================================================================

export function validatePharmacyPrescription(rx: Partial<PharmacyPrescription>): {
  valid: boolean;
  error?: string;
  normalized?: PharmacyPrescription;
} {
  const patientName = (rx.patientName || '').trim();
  const dosageInstructions = (rx.dosageInstructions || '').trim();
  const dispensingPharmacist = (rx.dispensingPharmacist || '').trim() || 'Dispensing Attendant';

  if (!patientName) {
    return { valid: false, error: 'Patient Name is required for a pharmacy prescription.' };
  }
  if (!dosageInstructions) {
    return { valid: false, error: 'Dosage & Usage Instructions are required.' };
  }

  return {
    valid: true,
    normalized: {
      patientName,
      rxReference: rx.rxReference?.trim() || undefined,
      prescribingDoctor: rx.prescribingDoctor?.trim() || undefined,
      dispensingPharmacist,
      dosageInstructions,
      attachedItemSkus: rx.attachedItemSkus && rx.attachedItemSkus.length > 0 ? rx.attachedItemSkus : undefined,
      createdAt: rx.createdAt || Date.now(),
    },
  };
}

export function formatPrescriptionReceiptLines(rx: PharmacyPrescription): string[] {
  const lines: string[] = [
    'PHARMACY PRESCRIPTION & DOSAGE (Rx)',
    `Patient: ${rx.patientName}${rx.rxReference ? ` | Rx Ref: ${rx.rxReference}` : ''}`,
  ];
  if (rx.prescribingDoctor) {
    lines.push(`Prescriber: ${rx.prescribingDoctor}`);
  }
  lines.push(`Dispensed By: ${rx.dispensingPharmacist}`);
  if (rx.attachedItemSkus && rx.attachedItemSkus.length > 0) {
    lines.push(`Medications: ${rx.attachedItemSkus.join(', ')}`);
  }
  lines.push(`Dosage: ${rx.dosageInstructions}`);
  return lines;
}

// ============================================================================
// 4. MANUAL GRN RESTOCK IDEMPOTENCY & LINE NORMALIZATION
// ============================================================================

export interface ManualGrnLineInput {
  productId?: string;
  sku: string;
  productName: string;
  category?: string;
  quantityReceived: number;
  costPerUnit: number;
  sellingPrice?: number;
  imeiSerialsText?: string;
}

export function buildGrnIdempotencyKey(grnId: string, sku: string): string {
  const cleanGrn = grnId.trim().toUpperCase();
  const cleanSku = sku.trim().toUpperCase();
  return `grn:${cleanGrn}:${cleanSku}`;
}

export function normalizeManualGrnLines(lines: ManualGrnLineInput[]) {
  return lines
    .map((line) => {
      const sku = line.sku.trim().toUpperCase();
      const productName = line.productName.trim();
      const quantityReceived = Math.max(0, Math.floor(Number(line.quantityReceived) || 0));
      const costPerUnit = Math.max(0, Number(line.costPerUnit) || 0);
      const imeiUnits = parseDeviceUnitsFromText(line.imeiSerialsText || '', sku || 'GRN');
      const sellingPrice =
        line.sellingPrice && line.sellingPrice > 0
          ? Number(line.sellingPrice)
          : Math.round(costPerUnit * 1.25);

      return {
        productId: line.productId || '',
        sku,
        productName,
        category: line.category || (imeiUnits.length > 0 ? 'Phones' : 'General Retail'),
        quantityReceived,
        costPerUnit,
        sellingPrice,
        totalCost: quantityReceived * costPerUnit,
        imeiSerials: imeiUnits.map((u) => [u.imei, u.serialNumber].filter(Boolean).join('|')),
        deviceUnits: imeiUnits,
        isNewSku: !line.productId,
      };
    })
    .filter((l) => l.sku && l.productName && l.quantityReceived > 0);
}

// ============================================================================
// 5. MANUAL DEBTOR INPUT (AGENT 3 & BOOKKEEPING)
// ============================================================================

export interface ManualDebtorInput {
  customerName: string;
  phone: string;
  amountOwed: number;
  amountPaid?: number;
  dueDate: string;
  invoiceRef?: string;
  notes?: string;
}

export function buildManualCustomerDebt(
  input: ManualDebtorInput,
  nowMs = Date.now()
): { valid: boolean; error?: string; debt?: CustomerDebt } {
  const customerName = input.customerName.trim();
  const phone = input.phone.trim();
  const totalCredit = Math.max(0, Number(input.amountOwed) || 0);
  const amountPaid = Math.min(totalCredit, Math.max(0, Number(input.amountPaid) || 0));

  if (!customerName) return { valid: false, error: 'Debtor Full Name is required.' };
  if (!phone) return { valid: false, error: 'Phone / WhatsApp Number is required.' };
  if (totalCredit <= 0) return { valid: false, error: 'Amount Owed must be greater than 0.' };

  const balanceDue = Math.max(0, totalCredit - amountPaid);
  const dueDateStr = input.dueDate || new Date(nowMs + 7 * 86400000).toISOString().slice(0, 10);
  const dueMs = new Date(`${dueDateStr}T23:59:59`).getTime();
  const daysOverdue =
    balanceDue > 0 && Number.isFinite(dueMs) && nowMs > dueMs
      ? Math.max(1, Math.floor((nowMs - dueMs) / 86400000))
      : 0;

  const status: CustomerDebt['status'] =
    balanceDue <= 0 ? 'cleared' : daysOverdue > 0 ? 'overdue' : 'active';

  const idSuffix = Math.floor(1000 + (nowMs % 9000));
  return {
    valid: true,
    debt: {
      id: `debt-man-${nowMs}-${idSuffix}`,
      customerName,
      phone,
      phoneNumber: phone,
      totalCredit,
      amountPaid,
      balanceDue,
      invoiceRef: input.invoiceRef?.trim() || `INV-CR-${idSuffix}`,
      dueDate: dueDateStr,
      dateIssued: new Date(nowMs).toISOString().slice(0, 10),
      daysOverdue,
      notes: input.notes?.trim() || undefined,
      status,
    },
  };
}

// ============================================================================
// 6. RECORD EXPENSES: "OTHERS" CUSTOM CATEGORY + RECOVERABLE INPUT VAT
// ============================================================================

export function resolveExpenseCategoryLabel(
  category: OperatingExpense['category'],
  customCategory?: string
): string {
  if (category === 'Others') {
    const clean = (customCategory || '').trim();
    return clean ? `Others — ${clean}` : 'Others';
  }
  return category;
}

export function computeRecoverableInputVat(
  grossAmount: number,
  hasVatInvoice: boolean,
  vatRatePercent = 7.5
): number {
  if (!hasVatInvoice || grossAmount <= 0 || vatRatePercent <= 0) return 0;
  // Recoverable VAT portion embedded in a VAT-inclusive supplier invoice: gross * rate / (100 + rate)
  return Math.round((grossAmount * vatRatePercent) / (100 + vatRatePercent));
}
