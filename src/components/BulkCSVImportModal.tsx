import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Smartphone,
  Globe,
} from 'lucide-react';
import { Branch, Product } from '../types/paysync';
import { DuplicateSkuMode } from '../utils/barcodeLogic';
import {
  ParsedExcelImportResult,
  ParsedExcelSkuRow,
  parseSpreadsheetRowsToSkus,
  parseWorkbookBufferToSkus,
  triggerExcelTemplateDownload,
} from '../utils/mbiteUpgradesLogic';
import { usePaySync } from '../context/PaySyncContext';

interface BulkCSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (
    products: Omit<Product, 'id'>[],
    options: { duplicateMode: DuplicateSkuMode; targetBranchId: string }
  ) => void;
  branches: Branch[];
  activeBranchId: string;
  existingProducts: Product[];
}

const DEMO_SAMPLE_RECORDS: Record<string, unknown>[] = [
  {
    SKU: 'PHN-IP15P-256',
    'Product Name': 'iPhone 15 Pro Max 256GB Titanium',
    Category: 'Phones',
    'POS Price': 1650000,
    'Storefront Price': 1680000,
    'Cost Price': 1490000,
    'Stock Qty': 2,
    'VAT Category': 'standard_7_5',
    'IMEI / Serial Numbers': '354829104829101|F2LZN981Q6L, 354829104829102|F2LZN982Q6L',
    'Sync to Storefront': 'TRUE',
  },
  {
    SKU: 'GAD-AIRPODS-PRO2',
    'Product Name': 'AirPods Pro (2nd Gen USB-C)',
    Category: 'Accessories',
    'POS Price': 345000,
    'Storefront Price': 355000,
    'Cost Price': 295000,
    'Stock Qty': 2,
    'VAT Category': 'standard_7_5',
    'IMEI / Serial Numbers': 'GX8K9102L1A, GX8K9103L1A',
    'Sync to Storefront': 'TRUE',
  },
  {
    SKU: 'PHM-COARTEM-80',
    'Product Name': 'Coartem 80/480mg Tablets (6s)',
    Category: 'Pharmacy',
    'POS Price': 4800,
    'Storefront Price': '',
    'Cost Price': 3600,
    'Stock Qty': 40,
    'VAT Category': 'exempt',
    'IMEI / Serial Numbers': '',
    'Sync to Storefront': 'FALSE',
  },
  {
    SKU: '',
    'Product Name': 'Sample Invalid Row (Missing SKU)',
    Category: 'Snacks & Confectionery',
    'POS Price': 0,
    'Storefront Price': '',
    'Cost Price': 400,
    'Stock Qty': 10,
    'VAT Category': 'zero_rated',
    'IMEI / Serial Numbers': '',
    'Sync to Storefront': 'TRUE',
  },
];

export const BulkCSVImportModal: React.FC<BulkCSVImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  branches,
  activeBranchId,
  existingProducts,
}) => {
  const { formatAmount } = usePaySync();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>(
    'MbiteOS_Sample_Preview.xlsx'
  );
  const [parsedResult, setParsedResult] = useState<ParsedExcelImportResult>(() =>
    parseSpreadsheetRowsToSkus(DEMO_SAMPLE_RECORDS)
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [updateExisting, setUpdateExisting] = useState<boolean>(true);
  const [targetBranchId, setTargetBranchId] = useState<string>(activeBranchId || 'all');

  const existingSkuSet = useMemo(
    () => new Set(existingProducts.map((p) => p.sku.trim().toUpperCase())),
    [existingProducts]
  );

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setUploadedFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const result = parseWorkbookBufferToSkus(new Uint8Array(buffer));
      if (result.rows.length === 0) {
        setParseError('No data rows found in the uploaded sheet. Check your column headers.');
      }
      setParsedResult(result);
    } catch (err) {
      setParseError(
        err instanceof Error
          ? `Could not parse spreadsheet: ${err.message}`
          : 'Could not parse spreadsheet file. Please upload a valid .xlsx, .xls, or .csv file.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadSample = () => {
    setParseError(null);
    setUploadedFileName('MbiteOS_Sample_Preview.xlsx');
    setParsedResult(parseSpreadsheetRowsToSkus(DEMO_SAMPLE_RECORDS));
  };

  const toProductPayload = (row: ParsedExcelSkuRow): Omit<Product, 'id'> => ({
    sku: row.sku,
    barcode: `204${Math.floor(1000000000 + Math.random() * 8999999999)}`,
    name: row.name,
    category: row.category,
    costPrice: row.costPrice,
    sellingPrice: row.posPrice,
    price: row.posPrice,
    wholesalePrice: row.wholesalePrice,
    storefrontPrice: row.storefrontPrice,
    vatCategory: row.vatCategory,
    syncToStorefront: row.syncToStorefront,
    stock: row.stockQty,
    reorderLevel: Math.max(2, Math.floor(row.stockQty * 0.2)),
    unit: row.baseUnitLabel || 'Unit',
    baseUnitLabel: row.baseUnitLabel || 'Unit',
    allowDecimalQty: row.allowDecimalQty,
    bulkUnitLabel: row.bulkUnitLabel,
    unitsPerBulk: row.unitsPerBulk,
    bulkPrice: row.bulkPrice,
    warrantyMonths: row.warrantyMonths,
    expiryDate: '2028-12-31',
    requiresSerialTracking: row.requiresSerialTracking,
    deviceUnits: row.deviceUnits.length > 0 ? row.deviceUnits : undefined,
    supplier: 'Excel Bulk Import',
    supplierName: 'Excel Bulk Import',
  });

  const handleConfirmImport = () => {
    if (parsedResult.validRows.length === 0) return;
    const payloads = parsedResult.validRows.map(toProductPayload);
    onImport(payloads, {
      duplicateMode: updateExisting ? 'overwrite' : 'skip',
      targetBranchId,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Bulk SKU Import via Excel or CSV"
      data-testid="excel-sku-import-modal"
    >
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4 text-[#10B981]" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight text-[#09090B]">
                Bulk SKU Import via Excel / CSV (SheetJS)
              </h3>
              <p className="font-mono text-[10px] uppercase text-zinc-500">
                CLIENT-SIDE PARSER · .XLSX / .XLS / .CSV · LIVE MBITE STOREFRONT SYNC
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerExcelTemplateDownload()}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Download Excel Template ↓</span>
            </button>
            <button
              type="button"
              aria-label="Close Excel import modal"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Controls & Dropzone */}
        <div className="p-5 bg-[#F7F7F5] border-b border-[#E4E4E7] space-y-4 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Upload Excel or CSV file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
              >
                <Upload className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Select .XLSX / .XLS / .CSV File ↑</span>
              </button>

              <button
                type="button"
                onClick={handleLoadSample}
                className="px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Load Sample Sheet</span>
              </button>

              <span className="font-mono text-[11px] text-zinc-600 px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7]">
                FILE: <strong className="text-[#09090B]">{uploadedFileName}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Target branch for Excel import"
                value={targetBranchId}
                onChange={(e) => setTargetBranchId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-white border border-[#E4E4E7] text-xs font-medium text-[#09090B]"
              >
                <option value="all">Allocate Across All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    Target Branch: {b.name}
                  </option>
                ))}
              </select>

              {/* Duplicate SKU Toggle */}
              <div
                role="radiogroup"
                aria-label="Duplicate SKU handling"
                className="inline-flex p-0.5 rounded-xl bg-white border border-[#E4E4E7]"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={updateExisting}
                  onClick={() => setUpdateExisting(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    updateExisting
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  Update Existing SKUs by SKU Code
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!updateExisting}
                  onClick={() => setUpdateExisting(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    !updateExisting
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  Skip Duplicates
                </button>
              </div>
            </div>
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-[#E11D48] text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Summary Telemetry Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E4E4E7] text-[#09090B] font-bold">
                TOTAL ROWS: {parsedResult.rows.length}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] font-bold inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                VALID: {parsedResult.validRows.length}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#E11D48]/[0.1] border border-[#E11D48]/25 text-[#E11D48] font-bold inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                INVALID: {parsedResult.invalidRows.length}
              </span>
            </div>

            <span className="font-mono text-[10px] text-zinc-500">
              Columns: SKU · Product Name · Category · POS Price · Storefront Price · Cost Price · Stock Qty · VAT Category · IMEI / Serial Numbers · Sync to Storefront
            </span>
          </div>
        </div>

        {/* Pre-Import Preview Table (1px Hairline Borders) */}
        <div className="flex-1 overflow-auto bg-white">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-[#F7F7F5] z-10 border-b border-[#E4E4E7]">
              <tr className="font-mono text-[10px] uppercase text-zinc-500">
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">SKU</th>
                <th className="py-2.5 px-3">Product Name</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">POS / Online</th>
                <th className="py-2.5 px-3 text-right">Cost</th>
                <th className="py-2.5 px-3 text-center">Qty</th>
                <th className="py-2.5 px-3">VAT</th>
                <th className="py-2.5 px-3">IMEI / Serials</th>
                <th className="py-2.5 px-3 text-center">Storefront</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {parsedResult.rows.map((row) => {
                const isDup = row.sku && existingSkuSet.has(row.sku);
                return (
                  <tr
                    key={`preview-row-${row.rowNumber}-${row.sku}`}
                    className={row.isValid ? 'hover:bg-[#F7F7F5]/60' : 'bg-[#E11D48]/[0.04]'}
                  >
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-[#10B981]/[0.1] text-[#10B981] border border-[#10B981]/25">
                          <CheckCircle2 className="w-3 h-3" />
                          {isDup ? (updateExisting ? 'UPDATE' : 'SKIP DUP') : 'VALID'}
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-[#E11D48]/[0.1] text-[#E11D48] border border-[#E11D48]/25"
                          title={row.errors.join(', ')}
                        >
                          <AlertTriangle className="w-3 h-3" />
                          {row.errors[0]}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#09090B]">
                      {row.sku || <span className="text-[#E11D48]">MISSING</span>}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[#09090B] max-w-[200px] truncate">
                      {row.name || <span className="text-[#E11D48]">MISSING</span>}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-600">{row.category}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      <div className="font-bold text-[#09090B]">
                        {row.posPrice > 0 ? formatAmount(row.posPrice) : '—'}
                      </div>
                      {row.storefrontPrice && (
                        <div className="text-[10px] text-[#2563EB]">
                          Web: {formatAmount(row.storefrontPrice)}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-600 tabular-nums">
                      {formatAmount(row.costPrice)}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-[#09090B] tabular-nums">
                      {row.stockQty}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] uppercase text-zinc-600">
                      {row.vatCategory}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.deviceUnits.length > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#09090B] text-[#10B981] font-mono text-[10px] font-bold">
                          <Smartphone className="w-3 h-3" />
                          {row.deviceUnits.length} SERIALS
                        </span>
                      ) : (
                        <span className="text-zinc-400 font-mono text-[10px]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {row.syncToStorefront ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
                          <Globe className="w-3 h-3" />
                          SYNC
                        </span>
                      ) : (
                        <span className="font-mono text-[10px] text-zinc-400">POS ONLY</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-zinc-500">
            Valid rows upsert into MbiteOS Inventory, log <span className="font-mono text-[#09090B]">restock</span> movements, and sync enabled SKUs to Mbite Storefront.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={parsedResult.validRows.length === 0}
              onClick={handleConfirmImport}
              data-testid="confirm-excel-sku-import-btn"
              className="px-5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer tactile-btn-shadow"
            >
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              <span>Import {parsedResult.validRows.length} Valid SKU(s) &amp; Sync</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
