import React, { useState } from 'react';
import { X, Upload, FileText, Download, CheckCircle, AlertTriangle, ArrowRight, Table } from 'lucide-react';
import { Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import {
  parseBulkProductCSV,
  generateSampleCSVTemplate,
  CSVImportResult,
  ParsedCSVProduct,
} from '../utils/barcodeLogic';

interface BulkCSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (newProducts: Omit<Product, 'id'>[]) => void;
}

export const BulkCSVImportModal: React.FC<BulkCSVImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [csvText, setCsvText] = useState<string>('');
  const [parsedResult, setParsedResult] = useState<CSVImportResult | null>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [fileName, setFileName] = useState<string | null>(null);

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

  const handleDownloadTemplate = () => {
    const template = generateSampleCSVTemplate();
    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'PaySync_SKU_Inventory_Template.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleData = () => {
    const sample = generateSampleCSVTemplate();
    setCsvText(sample);
    setFileName('PaySync_Sample_Retail_SKUs.csv');
    const result = parseBulkProductCSV(sample);
    setParsedResult(result);
  };

  const handleExecuteImport = () => {
    if (!parsedResult || parsedResult.validCount === 0) return;

    const validItems: Omit<Product, 'id'>[] = parsedResult.products
      .filter((p) => p.isValid)
      .map((p) => ({
        name: p.name,
        category: (p.category as any) || 'Food & Grains',
        costPrice: p.costPrice,
        price: p.sellingPrice,
        sellingPrice: p.sellingPrice,
        stock: p.stock,
        barcode: p.barcode,
        sku: p.sku,
        reorderLevel: 5,
        unit: p.unit || 'Pieces',
        supplier: 'Bulk Import Delivery',
        expiryDate: '2027-12-31',
      }));

    onImport(validItems);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-600 text-white">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Bulk CSV / Excel SKU Onboarding</h3>
              <p className="text-[11px] text-slate-400">Import hundreds of product barcodes and inventory records in seconds</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Top Actions: Template Download & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">Input Mode:</span>
              <div className="flex bg-slate-200/80 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveTab('upload')}
                  className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                    activeTab === 'upload' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Upload File (.csv)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('paste')}
                  className={`px-3 py-1 rounded-md font-semibold transition cursor-pointer ${
                    activeTab === 'paste' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Paste Spreadsheet Text
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLoadSampleData}
                className="px-3 py-1 bg-white border border-slate-300 hover:border-slate-400 rounded-lg text-slate-700 font-medium transition cursor-pointer flex items-center gap-1.5"
              >
                <span>Load Sample SKUs</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="px-3 py-1 bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 rounded-lg font-bold transition cursor-pointer flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV Template</span>
              </button>
            </div>
          </div>

          {/* Tab 1: File Dropzone */}
          {activeTab === 'upload' && (
            <label className="border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/50 hover:bg-blue-50/20 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer transition">
              <FileText className="w-10 h-10 text-slate-400 mb-2" />
              <div className="font-bold text-xs text-slate-800">
                {fileName ? fileName : 'Click to browse or drag & drop CSV file here'}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Accepted format: UTF-8 CSV with Product Name, Category, Cost Price, Selling Price, Stock, Barcode
              </p>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          )}

          {/* Tab 2: Text Area Paste */}
          {activeTab === 'paste' && (
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-slate-700">Paste CSV data from Excel / Sheets:</label>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Product Name,Category,Cost Price,Selling Price,Initial Stock,Barcode&#10;Golden Penny Semovita 5kg,Food & Grains,7500,8900,40,6151122334455"
                className="w-full p-3 font-mono text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          )}

          {/* Parse Results Preview Table */}
          {parsedResult && (
            <div className="space-y-3">
              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-slate-100 rounded-xl text-center">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Total Rows Detected</div>
                  <div className="text-xl font-black text-slate-900 tabular-nums">{parsedResult.totalRows}</div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Ready to Import</div>
                  <div className="text-xl font-black text-emerald-700 tabular-nums">{parsedResult.validCount}</div>
                </div>
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-center">
                  <div className="text-[10px] font-bold uppercase text-rose-700">Errors / Skipped</div>
                  <div className="text-xl font-black text-rose-700 tabular-nums">{parsedResult.invalidCount}</div>
                </div>
              </div>

              {/* Parsed Rows Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Table className="w-3.5 h-3.5 text-blue-600" />
                    Preview Data ({parsedResult.products.length} SKUs)
                  </span>
                  <span className="text-[10px] text-slate-500 font-normal">Auto-assigned valid Nigerian EAN-13 barcodes</span>
                </div>

                <div className="max-h-56 overflow-y-auto text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-1.5">Status</th>
                        <th className="px-3 py-1.5">Product Name</th>
                        <th className="px-3 py-1.5">Category</th>
                        <th className="px-3 py-1.5">Cost</th>
                        <th className="px-3 py-1.5">Selling</th>
                        <th className="px-3 py-1.5">Stock</th>
                        <th className="px-3 py-1.5">Barcode / EAN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {parsedResult.products.map((item, idx) => (
                        <tr key={idx} className={item.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/50'}>
                          <td className="px-3 py-1.5">
                            {item.isValid ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                <CheckCircle className="w-3 h-3" />
                                Valid
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded"
                                title={item.errors.join(', ')}
                              >
                                <AlertTriangle className="w-3 h-3" />
                                Error
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 font-bold text-slate-900 truncate max-w-[160px]">{item.name}</td>
                          <td className="px-3 py-1.5 text-slate-500">{item.category}</td>
                          <td className="px-3 py-1.5 tabular-nums">{formatNaira(item.costPrice)}</td>
                          <td className="px-3 py-1.5 font-bold text-blue-700 tabular-nums">
                            {formatNaira(item.sellingPrice)}
                          </td>
                          <td className="px-3 py-1.5 tabular-nums">{item.stock}</td>
                          <td className="px-3 py-1.5 font-mono text-[10px] text-slate-600">{item.barcode}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={!parsedResult || parsedResult.validCount === 0}
            onClick={handleExecuteImport}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Import {parsedResult?.validCount || 0} Products into Catalog</span>
          </button>
        </div>
      </div>
    </div>
  );
};
