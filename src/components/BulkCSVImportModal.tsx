import React, { useState } from 'react';
import {
  X,
  Upload,
  FileText,
  Download,
  CheckCircle,
  AlertTriangle,
  Table,
  FileSpreadsheet,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { Branch, Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import {
  parseBulkProductCSV,
  generateSampleCSVTemplate,
  ACCOUNTING_CSV_PRESETS,
  CSVImportResult,
  BulkImportOptions,
  DuplicateSkuMode,
} from '../utils/barcodeLogic';

interface BulkCSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (newProducts: Omit<Product, 'id'>[], options?: BulkImportOptions) => void;
  branches?: Branch[];
  activeBranchId?: string;
  existingProducts?: Product[];
}

export const BulkCSVImportModal: React.FC<BulkCSVImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  branches = [],
  activeBranchId = 'all',
  existingProducts = [],
}) => {
  const [csvText, setCsvText] = useState<string>('');
  const [parsedResult, setParsedResult] = useState<CSVImportResult | null>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [fileName, setFileName] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string>('accounting_erp');
  const [targetBranchId, setTargetBranchId] = useState<string>(activeBranchId || 'all');
  const [duplicateMode, setDuplicateMode] = useState<DuplicateSkuMode>('update_stock');

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setCsvText(content);
        const result = parseBulkProductCSV(content);
        setParsedResult(result);
      }
    };
    reader.readAsText(file);
  };

  const handleTextChange = (text: string) => {
    setCsvText(text);
    if (text.trim().length > 0) {
      const result = parseBulkProductCSV(text);
      setParsedResult(result);
    } else {
      setParsedResult(null);
    }
  };

  const handleDownloadTemplate = (presetKey = selectedPreset) => {
    const preset = ACCOUNTING_CSV_PRESETS[presetKey] || ACCOUNTING_CSV_PRESETS.accounting_erp;
    const template = generateSampleCSVTemplate(presetKey);
    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', preset.filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLoadPresetData = (presetKey: string) => {
    setSelectedPreset(presetKey);
    const preset = ACCOUNTING_CSV_PRESETS[presetKey] || ACCOUNTING_CSV_PRESETS.accounting_erp;
    setCsvText(preset.content);
    setFileName(preset.filename);
    const result = parseBulkProductCSV(preset.content);
    setParsedResult(result);
  };

  const isExistingSku = (sku: string, barcode: string) => {
    const s = sku.trim().toLowerCase();
    const b = barcode.trim().toLowerCase();
    return existingProducts.some(
      (p) =>
        p.sku.trim().toLowerCase() === s ||
        (b && p.barcode && p.barcode.trim().toLowerCase() === b)
    );
  };

  const handleExecuteImport = () => {
    if (!parsedResult || parsedResult.validCount === 0) return;

    const validItems: Omit<Product, 'id'>[] = parsedResult.products
      .filter((p) => p.isValid)
      .map((p) => ({
        name: p.name,
        category: (p.category as any) || 'Food & Grains',
        brand: p.brand,
        costPrice: p.costPrice,
        price: p.sellingPrice,
        sellingPrice: p.sellingPrice,
        stock: p.stock,
        barcode: p.barcode,
        sku: p.sku,
        reorderLevel: p.reorderLevel || 5,
        unit: p.unit || 'Pieces',
        variantMeta: p.variantMeta,
        supplier: p.supplier || p.brand || 'CSV Accounting Sync',
        expiryDate: p.expiryDate || '2027-12-31',
      }));

    onImport(validItems, {
      duplicateMode,
      targetBranchId,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full overflow-hidden border border-[#E2E8F0] flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-600 text-white">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">
                CSV / Excel Bulk Inventory & Accounting Stock Importer
              </h3>
              <p className="text-[11px] text-slate-400">
                Populate product catalogs & stock levels from QuickBooks, Sage, Zoho, Excel, or Google Sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {/* Accounting & Vertical Presets Bar */}
          <div className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
                1-Click Accounting & Vertical Sample Sheets:
              </span>
              <button
                type="button"
                onClick={() => handleDownloadTemplate(selectedPreset)}
                className="px-2.5 py-1 bg-white text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>Download .CSV Template</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.values(ACCOUNTING_CSV_PRESETS).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPresetData(preset.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    selectedPreset === preset.id && csvText
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Import Target Branch & Duplicate SKU Conflict Rules */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                <span>Target Branch Stock Allocation</span>
              </label>
              <select
                value={targetBranchId}
                onChange={(e) => setTargetBranchId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-xs font-semibold text-slate-900"
              >
                <option value="all">🌐 All Branches (Proportional Split: Ikeja / Alaba / Uyo)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    📍 {b.name} (Mgr: {b.managerName || 'Assigned'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                <span>Existing SKU Conflict Handling</span>
              </label>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value as DuplicateSkuMode)}
                className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg text-xs font-semibold text-slate-900"
              >
                <option value="update_stock">Add Imported Stock to Existing SKU Stock + Update Prices</option>
                <option value="overwrite">Overwrite Existing SKU Stock & Prices with CSV Values</option>
                <option value="skip">Skip Existing SKUs (Import Brand-New SKUs Only)</option>
              </select>
            </div>
          </div>

          {/* Input Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex bg-slate-200/80 p-0.5 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('upload')}
                className={`px-3 py-1.5 rounded-md font-bold transition cursor-pointer ${
                  activeTab === 'upload' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Upload File (.csv / .tsv)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('paste')}
                className={`px-3 py-1.5 rounded-md font-bold transition cursor-pointer ${
                  activeTab === 'paste' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Paste from Excel / Sheets
              </button>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">
              Auto-detects Comma (,), Tab (\t), or Semicolon (;)
            </span>
          </div>

          {/* Tab 1: File Dropzone */}
          {activeTab === 'upload' && (
            <label className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/20 rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer transition">
              <FileText className="w-9 h-9 text-slate-400 mb-2" />
              <div className="font-bold text-xs text-slate-800">
                {fileName ? `Loaded: ${fileName}` : 'Click to browse or drag & drop CSV / TSV file here'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1 max-w-lg">
                Supports QuickBooks, Sage, Zoho Inventory, or custom spreadsheets (SKU, Product Name, Category, Brand, Cost Price, Selling Price, Stock Quantity, Barcode)
              </p>
              <input
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          )}

          {/* Tab 2: Text Area Paste */}
          {activeTab === 'paste' && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">
                Paste rows directly from Microsoft Excel, Google Sheets, or Accounting CSV:
              </label>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="SKU,Product Name,Category,Brand,Cost Price,Selling Price,Initial Stock,Barcode&#10;SUP-SEM-10K,Golden Penny Semovita 10kg,Food & Grains,Flour Mills,11200,13500,65,6151100220011"
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          )}

          {/* Parse Results Preview Table */}
          {parsedResult && (
            <div className="space-y-3">
              {/* Summary Telemetry Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-slate-100 rounded-xl border border-[#E2E8F0]">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Rows Detected</div>
                  <div className="text-lg font-black text-slate-900 font-mono tabular-nums">
                    {parsedResult.totalRows}
                  </div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Valid SKUs Ready</div>
                  <div className="text-lg font-black text-emerald-700 font-mono tabular-nums">
                    {parsedResult.validCount}
                  </div>
                </div>
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-blue-700">Import Cost Value</div>
                  <div className="text-sm sm:text-base font-black text-blue-900 font-mono tabular-nums">
                    {formatNaira(parsedResult.totalCostValuation)}
                  </div>
                </div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Est. Retail Value</div>
                  <div className="text-sm sm:text-base font-black text-indigo-900 font-mono tabular-nums">
                    {formatNaira(parsedResult.totalRetailValuation)}
                  </div>
                </div>
              </div>

              {/* Parsed Rows Table */}
              <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-slate-100 border-b border-[#E2E8F0] text-xs font-bold text-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Table className="w-3.5 h-3.5 text-blue-600" />
                    <span>Preview Parsed Spreadsheet ({parsedResult.products.length} rows)</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">
                    Categories: {parsedResult.categories.length} • Brands: {parsedResult.brands.length}
                  </span>
                </div>

                <div className="max-h-56 overflow-x-auto overflow-y-auto text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2">Product Name</th>
                        <th className="px-3 py-2">Category & Brand</th>
                        <th className="px-3 py-2 text-right">Cost</th>
                        <th className="px-3 py-2 text-right">Selling</th>
                        <th className="px-3 py-2 text-center">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {parsedResult.products.map((item, idx) => {
                        const exists = isExistingSku(item.sku, item.barcode);
                        return (
                          <tr key={idx} className={item.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/50'}>
                            <td className="px-3 py-1.5 whitespace-nowrap">
                              {!item.isValid ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded"
                                  title={item.errors.join(', ')}
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  {item.errors[0] || 'Error'}
                                </span>
                              ) : exists ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">
                                  <RefreshCw className="w-3 h-3" />
                                  Sync Stock
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  <CheckCircle className="w-3 h-3" />
                                  New SKU
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-[11px] font-bold text-slate-800 whitespace-nowrap">
                              {item.sku}
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="font-bold text-slate-900 truncate max-w-[180px]">{item.name}</div>
                              {item.variantMeta && (
                                <div className="text-[10px] font-mono text-slate-500 truncate max-w-[180px]">
                                  {item.variantMeta}
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">
                              <div>{item.category}</div>
                              {item.brand && <div className="text-[10px] text-slate-400">{item.brand}</div>}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {formatNaira(item.costPrice)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-bold text-blue-700 font-mono tabular-nums whitespace-nowrap">
                              {formatNaira(item.sellingPrice)}
                            </td>
                            <td className="px-3 py-1.5 text-center font-mono font-bold tabular-nums whitespace-nowrap">
                              {item.stock} {item.unit}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!parsedResult || parsedResult.validCount === 0}
            onClick={handleExecuteImport}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>
              Commit {parsedResult?.validCount || 0} SKUs to{' '}
              {targetBranchId === 'all' ? 'All Branches' : targetBranchId.toUpperCase()} Catalog
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
