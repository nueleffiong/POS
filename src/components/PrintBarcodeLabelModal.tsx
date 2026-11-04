import React, { useState } from 'react';
import { X, Printer, Copy, Check, Barcode as BarcodeIcon, Tag } from 'lucide-react';
import { Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import { generateBarcodeBarPattern } from '../utils/barcodeLogic';

interface PrintBarcodeLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  storeName?: string;
}

export const PrintBarcodeLabelModal: React.FC<PrintBarcodeLabelModalProps> = ({
  isOpen,
  onClose,
  product,
  storeName = 'Eko Mega Supermarket Ltd',
}) => {
  const [labelWidth, setLabelWidth] = useState<'58mm' | '80mm'>('58mm');
  const [copied, setCopied] = useState<boolean>(false);

  if (!isOpen || !product) return null;

  const barcodeString = product.barcode || product.sku || '6150000000000';
  const barPattern = generateBarcodeBarPattern(barcodeString);

  const handleCopyBarcode = () => {
    navigator.clipboard.writeText(barcodeString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-emerald-600 text-white">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Print Thermal Barcode Label</h3>
              <p className="text-[11px] text-slate-400">Shelf sticker for 58mm & 80mm thermal printers</p>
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

        {/* Content */}
        <div className="p-6 space-y-5">
          {/* Label Width Selector */}
          <div className="flex items-center justify-between p-2 bg-slate-100 rounded-xl text-xs font-semibold">
            <span className="text-slate-600 pl-2">Sticker Size:</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setLabelWidth('58mm')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  labelWidth === '58mm' ? 'bg-white text-blue-700 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                58mm (Compact Shelf)
              </button>
              <button
                type="button"
                onClick={() => setLabelWidth('80mm')}
                className={`px-3 py-1 rounded-lg transition cursor-pointer ${
                  labelWidth === '80mm' ? 'bg-white text-blue-700 shadow-xs font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                80mm (Standard Carton)
              </button>
            </div>
          </div>

          {/* Thermal Label Preview Card */}
          <div className="flex justify-center p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div
              className={`bg-white text-slate-900 p-4 border border-dashed border-slate-400 shadow-md rounded-md flex flex-col items-center text-center transition-all ${
                labelWidth === '58mm' ? 'w-64 min-h-[220px]' : 'w-80 min-h-[260px]'
              }`}
            >
              {/* Store Header */}
              <div className="text-[10px] uppercase font-bold tracking-wider text-slate-600 border-b border-slate-300 w-full pb-1">
                {storeName}
              </div>

              {/* Product Title */}
              <div className="font-extrabold text-sm text-slate-900 mt-2 line-clamp-2 leading-tight">
                {product.name}
              </div>
              <div className="text-[10px] text-slate-500 font-medium">{product.category} · {product.unit || 'Pieces'}</div>

              {/* Large Price Highlight */}
              <div className="text-2xl font-black text-slate-950 tabular-nums my-2 bg-slate-100 px-3 py-0.5 rounded border border-slate-300 w-full">
                {formatNaira(product.price)}
              </div>

              {/* High-Contrast Vector Barcode Bars */}
              <div className="w-full flex items-center justify-center my-1 px-2">
                <svg
                  className="w-full h-12"
                  viewBox={`0 0 ${barPattern.reduce((a, b) => a + b, 0) * 2} 48`}
                  preserveAspectRatio="none"
                >
                  {(() => {
                    let currentX = 0;
                    return barPattern.map((width, idx) => {
                      const isBar = idx % 2 === 0;
                      const rectWidth = width * 2;
                      const rect = isBar ? (
                        <rect
                          key={idx}
                          x={currentX}
                          y="0"
                          width={rectWidth}
                          height="48"
                          fill="#000000"
                        />
                      ) : null;
                      currentX += rectWidth;
                      return rect;
                    });
                  })()}
                </svg>
              </div>

              {/* Human-Readable Barcode & SKU */}
              <div className="font-mono text-xs font-bold tracking-widest text-slate-900 mt-0.5">
                {barcodeString}
              </div>
              <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                SKU: {product.sku}
              </div>
            </div>
          </div>

          {/* Quick Copy Info */}
          <div className="flex items-center justify-between text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="font-mono text-slate-700">
              <span className="text-slate-400 block text-[10px] font-sans">EAN / Barcode:</span>
              <span className="font-bold">{barcodeString}</span>
            </div>
            <button
              type="button"
              onClick={handleCopyBarcode}
              className="px-3 py-1.5 bg-white border border-slate-300 hover:border-slate-400 rounded-lg font-semibold flex items-center gap-1.5 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Barcode Label ({labelWidth})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
