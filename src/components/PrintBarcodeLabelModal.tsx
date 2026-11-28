import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Printer,
  Copy,
  Check,
  Tag,
  Sparkles,
  Download,
  Layers,
  CheckSquare,
  Square,
  Plus,
  Minus,
  Search,
  Barcode as BarcodeIcon,
  Sliders,
  Eye,
} from 'lucide-react';
import { BusinessVerticalType, Product } from '../types/paysync';
import { usePaySync } from '../context/PaySyncContext';
import {
  BarcodeStandardFormat,
  DEFAULT_STICKER_METADATA_CONFIG,
  encodeBarcodeToSvgBars,
  expandBatchStickerPages,
  formatVerticalStickerTagline,
  generatePrintReadySvgSheet,
  generateStoreEan13Barcode,
  generateVerticalCode128,
  LABEL_PAPER_PRESETS,
  LabelPresetId,
  matchStockQuantitiesForQueue,
  StickerBatchQueueItem,
  StickerMetadataConfig,
} from '../utils/barcodeGenerator';

interface PrintBarcodeLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  allProducts?: Product[];
  storeName?: string;
  activeBranchId?: string;
  activeVertical?: BusinessVerticalType;
  onAutoAssignBarcode?: (productId: string, newBarcode: string, newSku?: string) => void;
}

export const PrintBarcodeLabelModal: React.FC<PrintBarcodeLabelModalProps> = ({
  isOpen,
  onClose,
  product,
  allProducts = [],
  storeName = 'URBANVIBE BOUTIQUE - LEKKI',
  activeBranchId = 'all',
  activeVertical = 'supermarket',
  onAutoAssignBarcode,
}) => {
  const { formatAmount } = usePaySync();
  const [selectedPresetId, setSelectedPresetId] = useState<LabelPresetId>('thermal_40x30');
  const [metadataConfig, setMetadataConfig] = useState<StickerMetadataConfig>(
    DEFAULT_STICKER_METADATA_CONFIG
  );
  const [customStoreHeader, setCustomStoreHeader] = useState<string>(storeName.toUpperCase());
  const [batchQueue, setBatchQueue] = useState<StickerBatchQueueItem[]>([]);
  const [skuSearchQuery, setSkuSearchQuery] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [previewStickerIndex, setPreviewStickerIndex] = useState<number>(0);

  const catalogList = useMemo(() => {
    if (allProducts && allProducts.length > 0) return allProducts;
    return product ? [product] : [];
  }, [allProducts, product]);

  useEffect(() => {
    setCustomStoreHeader(storeName.toUpperCase());
  }, [storeName]);

  useEffect(() => {
    if (!isOpen) return;
    if (product) {
      const defaultFormat: BarcodeStandardFormat =
        product.barcode && /^\d{12,13}$/.test(product.barcode.trim()) ? 'EAN-13' : 'EAN-13';
      setBatchQueue([
        {
          product,
          quantity: 1,
          barcodeFormat: defaultFormat,
        },
      ]);
      setPreviewStickerIndex(0);
    } else if (catalogList.length > 0 && batchQueue.length === 0) {
      const initialSlice = catalogList.slice(0, 3).map((p) => ({
        product: p,
        quantity: 2,
        barcodeFormat: 'EAN-13' as BarcodeStandardFormat,
      }));
      setBatchQueue(initialSlice);
      setPreviewStickerIndex(0);
    }
  }, [isOpen, product]);

  const activePreset = LABEL_PAPER_PRESETS[selectedPresetId];

  const filteredCatalog = useMemo(() => {
    const q = skuSearchQuery.trim().toLowerCase();
    if (!q) return catalogList;
    return catalogList.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
    );
  }, [catalogList, skuSearchQuery]);

  const pages = useMemo(
    () => expandBatchStickerPages(batchQueue, selectedPresetId, 400),
    [batchQueue, selectedPresetId]
  );

  const flatStickers = useMemo(() => pages.flat(), [pages]);

  const totalStickerCount = useMemo(
    () => batchQueue.reduce((sum, item) => sum + item.quantity, 0),
    [batchQueue]
  );

  if (!isOpen) return null;

  const isProductQueued = (productId: string) =>
    batchQueue.some((item) => item.product.id === productId);

  const toggleProductInQueue = (targetProd: Product) => {
    setBatchQueue((prev) => {
      const exists = prev.some((i) => i.product.id === targetProd.id);
      if (exists) {
        return prev.filter((i) => i.product.id !== targetProd.id);
      }
      return [
        ...prev,
        {
          product: targetProd,
          quantity: 1,
          barcodeFormat: 'EAN-13',
        },
      ];
    });
  };

  const updateItemQuantity = (productId: string, nextQty: number) => {
    const clamped = Math.max(1, Math.min(500, nextQty || 1));
    setBatchQueue((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity: clamped } : item
      )
    );
  };

  const updateItemFormat = (productId: string, format: BarcodeStandardFormat) => {
    setBatchQueue((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, barcodeFormat: format } : item
      )
    );
  };

  const handleMatchCurrentStock = () => {
    setBatchQueue((prev) => matchStockQuantitiesForQueue(prev, activeBranchId));
  };

  const handleSelectAllFiltered = () => {
    const allSelected =
      filteredCatalog.length > 0 &&
      filteredCatalog.every((p) => batchQueue.some((q) => q.product.id === p.id));

    if (allSelected) {
      setBatchQueue([]);
    } else {
      setBatchQueue(
        filteredCatalog.slice(0, 25).map((p) => {
          const existing = batchQueue.find((q) => q.product.id === p.id);
          return (
            existing || {
              product: p,
              quantity: 1,
              barcodeFormat: 'EAN-13' as BarcodeStandardFormat,
            }
          );
        })
      );
    }
  };

  const handleRegenerateQueueItemCode = (
    targetItem: StickerBatchQueueItem,
    mode: BarcodeStandardFormat
  ) => {
    if (mode === 'EAN-13') {
      const generatedEan = generateStoreEan13Barcode({
        storePrefix: 204,
        branchId: activeBranchId,
      });
      setBatchQueue((prev) =>
        prev.map((item) =>
          item.product.id === targetItem.product.id
            ? {
                ...item,
                barcodeFormat: 'EAN-13',
                product: { ...item.product, barcode: generatedEan },
              }
            : item
        )
      );
      onAutoAssignBarcode?.(targetItem.product.id, generatedEan, targetItem.product.sku);
    } else {
      const generatedC128 = generateVerticalCode128({
        vertical: targetItem.product.businessType || activeVertical,
        productName: targetItem.product.name,
        variantMeta: targetItem.product.variantMeta,
        category: String(targetItem.product.category || ''),
      });
      setBatchQueue((prev) =>
        prev.map((item) =>
          item.product.id === targetItem.product.id
            ? {
                ...item,
                barcodeFormat: 'CODE-128',
                product: { ...item.product, sku: generatedC128, barcode: generatedC128 },
              }
            : item
        )
      );
      onAutoAssignBarcode?.(targetItem.product.id, generatedC128, generatedC128);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleDirectPrint = () => {
    // Inject dynamic @page rule for exact millimeter thermal roll or A4 sheet feed
    const styleId = 'paysync-barcode-studio-print-style';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = `
      @media print {
        ${activePreset.pageCssRule}
        body * {
          visibility: hidden !important;
        }
        #paysync-printable-sticker-area,
        #paysync-printable-sticker-area * {
          visibility: visible !important;
        }
        #paysync-printable-sticker-area {
          position: fixed !important;
          left: 0 !important;
          top: 0 !important;
          width: 100% !important;
          background: #FFFFFF !important;
          margin: 0 !important;
          padding: 0 !important;
          z-index: 999999 !important;
        }
        .paysync-print-page-break {
          page-break-after: always !important;
          break-after: page !important;
        }
      }
    `;

    window.print();
  };

  const handleDownloadSvgSheet = () => {
    const svgString = generatePrintReadySvgSheet({
      queue: batchQueue,
      presetId: selectedPresetId,
      storeHeader: customStoreHeader,
      metadataConfig,
      activeVertical,
    });

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MbiteOS_Stickers_${selectedPresetId}_${Date.now()}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderSingleStickerCard = (
    item: StickerBatchQueueItem,
    idx: number,
    isScalePreview = true
  ) => {
    const rawCode =
      item.barcodeFormat === 'CODE-128'
        ? item.product.sku || item.product.barcode || 'BTQ-NVY-XL-084'
        : item.product.barcode || item.product.sku || '2040112345674';

    const encoded = encodeBarcodeToSvgBars(rawCode, item.barcodeFormat);
    const verticalTagline = formatVerticalStickerTagline(item.product, activeVertical);

    // Millimeter-accurate aspect scaling for screen preview
    const scaleFactor =
      activePreset.category === 'thermal_roll' && isScalePreview ? 5.6 : 3.4;
    const widthPx = Math.round(activePreset.widthMm * scaleFactor);
    const heightPx = Math.round(activePreset.heightMm * scaleFactor);
    const isCompact = activePreset.heightMm <= 26 || activePreset.widthMm <= 40;

    return (
      <div
        key={`${item.product.id}-${idx}`}
        style={
          isScalePreview
            ? { width: `${widthPx}px`, minHeight: `${heightPx}px` }
            : {
                width: `${activePreset.widthMm}mm`,
                height: `${activePreset.heightMm}mm`,
              }
        }
        className="bg-white text-[#0F172A] border border-[#E2E8F0] rounded-sm p-2 flex flex-col justify-between items-center text-center shadow-2xs select-none overflow-hidden"
      >
        {/* 1. Store / Branch Name Header */}
        {metadataConfig.showStoreHeader && (
          <div className="w-full border-b border-[#E2E8F0] pb-0.5 truncate font-extrabold uppercase tracking-wider text-[8px] text-slate-600">
            {customStoreHeader}
          </div>
        )}

        {/* 2. Product Name */}
        {metadataConfig.showProductName && (
          <div
            className={`w-full font-extrabold text-[#0F172A] leading-tight line-clamp-1 ${
              isCompact ? 'text-[10px]' : 'text-[11px]'
            } mt-0.5`}
          >
            {item.product.name}
          </div>
        )}

        {/* 3. Bold Selling Price in NGN (JetBrains Mono) */}
        {metadataConfig.showSellingPrice && (
          <div
            className={`font-mono font-black text-[#0F172A] tabular-nums tracking-tight bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-xs w-full ${
              isCompact ? 'text-xs' : 'text-sm'
            } my-0.5`}
          >
            {formatAmount(item.product.price)}
          </div>
        )}

        {/* 4. High-Contrast Vector Barcode Graphic + Human-Readable Code */}
        {metadataConfig.showBarcodeGraphic && (
          <div className="w-full flex flex-col items-center my-0.5">
            <svg
              className={`w-full ${isCompact ? 'h-7' : 'h-9'}`}
              viewBox={`0 0 ${encoded.totalWidth} 44`}
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
            >
              <rect x="0" y="0" width={encoded.totalWidth} height="44" fill="#FFFFFF" />
              {encoded.bars.map((bar, barIdx) => (
                <rect
                  key={barIdx}
                  x={bar.x}
                  y="0"
                  width={bar.width}
                  height={bar.isGuard ? 44 : 39}
                  fill="#000000"
                />
              ))}
            </svg>
            <div className="font-mono text-[9px] font-bold tracking-widest text-[#0F172A] leading-none mt-0.5">
              {encoded.normalizedCode}
            </div>
          </div>
        )}

        {/* 5. Vertical-Specific Tagline */}
        {metadataConfig.showVerticalTagline && (
          <div className="w-full pt-0.5 border-t border-dashed border-slate-200 font-mono text-[8px] font-semibold text-slate-600 truncate">
            {verticalTagline}
          </div>
        )}
      </div>
    );
  };

  const activePreviewSticker =
    flatStickers[Math.min(previewStickerIndex, Math.max(0, flatStickers.length - 1))] ||
    batchQueue[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] overflow-hidden border border-[#E2E8F0] flex flex-col">
        {/* Top Studio Bar */}
        <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-sm sm:text-base tracking-tight">
                  Barcode Label Studio &amp; Price Tag Sticker Generator
                </h2>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                  EAN-13 / CODE-128 VECTOR
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Print adhesive thermal roll tags (40×30mm, 50×25mm, 38×25mm) or A4 die-cut sticker sheets (24-Up / 40-Up)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-Column Studio Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] bg-[#F8FAFC]">
          {/* LEFT COLUMN (7 Cols): Batch SKU Queue, Preset Picker & Metadata Toggles */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-5 overflow-y-auto">
            {/* Section 1: Batch Selection & Quantity Controls */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    <span>1. Batch SKU Queue &amp; Quantity Controls</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {batchQueue.length} SKU(s) queued ·{' '}
                    <span className="font-mono font-bold text-[#0F172A]">
                      {totalStickerCount} total stickers
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMatchCurrentStock}
                    disabled={batchQueue.length === 0}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
                    title="Automatically set each queued SKU's sticker count to match its current stock quantity"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Match Current Stock Quantity</span>
                  </button>
                  {catalogList.length > 1 && (
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 text-slate-700 text-[11px] font-bold cursor-pointer"
                    >
                      {filteredCatalog.every((p) => isProductQueued(p.id))
                        ? 'Clear Queue'
                        : 'Select Branch SKUs'}
                    </button>
                  )}
                </div>
              </div>

              {/* Search Bar to add/toggle more SKUs from branch inventory */}
              {catalogList.length > 1 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={skuSearchQuery}
                    onChange={(e) => setSkuSearchQuery(e.target.value)}
                    placeholder="Search branch SKUs by name, SKU code, or barcode to add to sticker batch..."
                    className="w-full pl-8 pr-3 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs focus:outline-none focus:border-slate-400"
                  />
                </div>
              )}

              {/* Active Queue Table */}
              <div className="max-h-56 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg bg-white">
                {batchQueue.map((item) => {
                  const branchStock =
                    activeBranchId !== 'all' && item.product.branchStock
                      ? item.product.branchStock[activeBranchId] ?? item.product.stock
                      : item.product.stock;
                  const activeCode =
                    item.barcodeFormat === 'CODE-128'
                      ? item.product.sku || item.product.barcode
                      : item.product.barcode || item.product.sku;

                  return (
                    <div
                      key={item.product.id}
                      className="p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 hover:bg-[#F8FAFC] text-xs"
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleProductInQueue(item.product)}
                          className="mt-0.5 text-blue-600 hover:text-blue-800 cursor-pointer shrink-0"
                          title="Remove from batch queue"
                        >
                          <CheckSquare className="w-4 h-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[#0F172A] truncate">
                            {item.product.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5">
                            <span>Code: {activeCode}</span>
                            <span>·</span>
                            <span className="text-emerald-700 font-bold">
                              Stock: {branchStock}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-[#0F172A]">
                              {formatAmount(item.product.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Format Toggle + Auto-Gen + Sticker Count Stepper */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5 text-[10px] font-mono font-bold">
                          <button
                            type="button"
                            onClick={() => updateItemFormat(item.product.id, 'EAN-13')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              item.barcodeFormat === 'EAN-13'
                                ? 'bg-[#0F172A] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            EAN-13
                          </button>
                          <button
                            type="button"
                            onClick={() => updateItemFormat(item.product.id, 'CODE-128')}
                            className={`px-1.5 py-0.5 rounded cursor-pointer ${
                              item.barcodeFormat === 'CODE-128'
                                ? 'bg-[#0F172A] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            C-128
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleRegenerateQueueItemCode(item, item.barcodeFormat)
                          }
                          className="p-1.5 rounded-md border border-[#E2E8F0] bg-white hover:bg-blue-50 text-blue-600 cursor-pointer"
                          title={`Auto-generate new ${item.barcodeFormat} code for ${item.product.name}`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyCode(activeCode)}
                          className="p-1.5 rounded-md border border-[#E2E8F0] bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Copy barcode string"
                        >
                          {copiedCode === activeCode ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <div className="flex items-center border border-[#E2E8F0] rounded-lg bg-[#F8FAFC]">
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.product.id, item.quantity - 1)
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={item.quantity}
                            onChange={(e) =>
                              updateItemQuantity(
                                item.product.id,
                                parseInt(e.target.value, 10) || 1
                              )
                            }
                            className="w-12 text-center bg-transparent font-mono font-bold text-xs text-[#0F172A] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.product.id, item.quantity + 1)
                            }
                            className="p-1.5 text-slate-600 hover:text-[#0F172A] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Unselected branch catalog items for quick addition */}
                {filteredCatalog
                  .filter((p) => !isProductQueued(p.id))
                  .slice(0, 8)
                  .map((p) => (
                    <div
                      key={p.id}
                      onClick={() => toggleProductInQueue(p)}
                      className="p-2 flex items-center justify-between gap-2 bg-slate-50/60 hover:bg-blue-50/40 text-xs cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-700 truncate">
                          {p.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({p.sku})
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-blue-600 shrink-0">
                        + Add to Batch (Stock: {p.stock})
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Section 2: Supported Label & Paper Presets */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                  <BarcodeIcon className="w-3.5 h-3.5 text-blue-600" />
                  <span>2. Label &amp; Paper Size Presets</span>
                </h3>
                <span className="font-mono text-[10px] text-slate-500">
                  {activePreset.pageCssRule}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(LABEL_PAPER_PRESETS) as LabelPresetId[]).map((presetKey) => {
                  const preset = LABEL_PAPER_PRESETS[presetKey];
                  const isSelected = selectedPresetId === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => setSelectedPresetId(presetKey)}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-[#0F172A] bg-[#0F172A] text-white shadow-xs'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white text-[#0F172A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">{preset.shortTitle}</span>
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            isSelected
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {preset.widthMm}×{preset.heightMm}mm
                        </span>
                      </div>
                      <p
                        className={`text-[10px] mt-1 leading-snug ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {preset.title}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Customizable Sticker Metadata Toggles */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                  <span>3. Customizable Sticker Metadata Toggles</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-500 uppercase">
                  Vertical: {activeVertical.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showStoreHeader}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showStoreHeader: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-[#0F172A] focus:ring-0"
                  />
                  <span className="font-bold text-slate-800">
                    Store / Branch Name Header
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showProductName}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showProductName: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-[#0F172A] focus:ring-0"
                  />
                  <span className="font-bold text-slate-800">
                    Product Name (1–2 Line Truncation)
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showSellingPrice}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showSellingPrice: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-[#0F172A] focus:ring-0"
                  />
                  <span className="font-bold text-slate-800">
                    Bold Selling Price in NGN (JetBrains Mono)
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showBarcodeGraphic}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showBarcodeGraphic: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-[#0F172A] focus:ring-0"
                  />
                  <span className="font-bold text-slate-800">
                    High-Contrast Barcode + Human Code
                  </span>
                </label>

                <label className="sm:col-span-2 flex items-center justify-between gap-2.5 p-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={metadataConfig.showVerticalTagline}
                      onChange={(e) =>
                        setMetadataConfig((prev) => ({
                          ...prev,
                          showVerticalTagline: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300 text-[#0F172A] focus:ring-0"
                    />
                    <span className="font-bold text-slate-800">
                      Vertical-Specific Tagline (Batch/Exp, Size/Color, or Warranty)
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                    {activePreviewSticker
                      ? formatVerticalStickerTagline(
                          activePreviewSticker.product,
                          activeVertical
                        )
                      : 'READY'}
                  </span>
                </label>
              </div>

              {metadataConfig.showStoreHeader && (
                <div className="pt-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Custom Store / Branch Sticker Header Text
                  </label>
                  <input
                    type="text"
                    value={customStoreHeader}
                    onChange={(e) => setCustomStoreHeader(e.target.value)}
                    placeholder="e.g. URBANVIBE BOUTIQUE - LEKKI"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-xs font-bold text-[#0F172A]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (5 Cols): Live Millimeter-Scaled WYSIWYG Preview Canvas */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between bg-slate-100/70 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Live WYSIWYG Scale Preview Canvas</span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {activePreset.category === 'thermal_roll'
                      ? `Single Thermal Sticker (${activePreset.widthMm}mm × ${activePreset.heightMm}mm) · ${pages.length} Roll Feed(s)`
                      : `A4 Sheet Grid (${activePreset.columns} × ${activePreset.rowsPerSheet} = ${activePreset.labelsPerSheet}/sheet) · ${pages.length} Sheet(s)`}
                  </p>
                </div>

                {flatStickers.length > 1 && activePreset.category === 'thermal_roll' && (
                  <div className="flex items-center gap-1 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewStickerIndex((i) => Math.max(0, i - 1))
                      }
                      className="px-2 py-1 rounded border border-[#E2E8F0] bg-white hover:bg-slate-50 cursor-pointer"
                    >
                      ‹
                    </button>
                    <span className="px-1.5 font-bold text-[#0F172A]">
                      {previewStickerIndex + 1}/{flatStickers.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewStickerIndex((i) =>
                          Math.min(flatStickers.length - 1, i + 1)
                        )
                      }
                      className="px-2 py-1 rounded border border-[#E2E8F0] bg-white hover:bg-slate-50 cursor-pointer"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>

              {/* Preview Stage */}
              <div className="min-h-[340px] max-h-[460px] overflow-auto rounded-xl border border-[#E2E8F0] bg-[#0F172A]/5 p-4 flex flex-col items-center justify-center">
                {flatStickers.length === 0 ? (
                  <div className="text-center text-xs text-slate-500 py-12">
                    Select at least one SKU on the left to preview its barcode sticker.
                  </div>
                ) : activePreset.category === 'thermal_roll' ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">
                      ─── Thermal Roll Feed ({activePreset.widthMm}mm ×{' '}
                      {activePreset.heightMm}mm) ───
                    </div>
                    {activePreviewSticker &&
                      renderSingleStickerCard(
                        activePreviewSticker,
                        previewStickerIndex,
                        true
                      )}
                    <div className="text-[10px] font-mono text-slate-400">
                      Page-Break After Each Sticker · Zero Wasted Tape
                    </div>
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    <div className="text-[10px] font-mono text-slate-600 text-center uppercase font-bold">
                      A4 Die-Cut Sheet Preview ({activePreset.columns} Columns ×{' '}
                      {activePreset.rowsPerSheet} Rows · Showing Sheet 1 of{' '}
                      {pages.length})
                    </div>
                    <div
                      className={`grid gap-1.5 bg-white p-3 rounded-lg border border-[#E2E8F0] shadow-xs mx-auto ${
                        activePreset.columns === 4 ? 'grid-cols-4' : 'grid-cols-3'
                      }`}
                    >
                      {(pages[0] || []).slice(0, 12).map((item, idx) => (
                        <div key={idx} className="overflow-hidden">
                          {renderSingleStickerCard(item, idx, false)}
                        </div>
                      ))}
                    </div>
                    {(pages[0] || []).length > 12 && (
                      <div className="text-center text-[10px] font-mono text-slate-500">
                        + {(pages[0] || []).length - 12} more stickers on this A4 sheet
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Print Dispatch Spec Summary Box */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-semibold">Active Print Driver Rule:</span>
                <code className="font-mono text-[10px] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded font-bold text-[#0F172A]">
                  {activePreset.pageCssRule}
                </code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-semibold">Total Batch Output:</span>
                <span className="font-mono font-bold text-[#0F172A]">
                  {totalStickerCount} Sticker(s) across {pages.length}{' '}
                  {activePreset.category === 'thermal_roll' ? 'Thermal Label(s)' : 'A4 Sheet(s)'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Dispatch Bar */}
        <div className="px-5 py-3.5 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[#E2E8F0] rounded-xl text-xs font-bold text-slate-700 hover:bg-[#F8FAFC] transition cursor-pointer"
          >
            Close Studio
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSvgSheet}
              disabled={batchQueue.length === 0}
              className="px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-slate-100 disabled:opacity-50 text-[#0F172A] text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>Download Print-Ready SVG Sheet</span>
            </button>

            <button
              type="button"
              onClick={handleDirectPrint}
              disabled={batchQueue.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4 text-emerald-400" />
              <span>
                Direct Thermal / System Print ({totalStickerCount}{' '}
                {totalStickerCount === 1 ? 'Sticker' : 'Stickers'})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Area for Dynamic @page Thermal Roll & A4 Sheet Output */}
      <div id="paysync-printable-sticker-area" className="hidden print:block">
        {pages.map((pageStickers, pageIndex) => (
          <div
            key={pageIndex}
            className="paysync-print-page-break"
            style={
              activePreset.category === 'a4_sheet'
                ? {
                    display: 'grid',
                    gridTemplateColumns: `repeat(${activePreset.columns}, ${activePreset.widthMm}mm)`,
                    gap: '2mm',
                    justifyContent: 'center',
                  }
                : {
                    width: `${activePreset.widthMm}mm`,
                    height: `${activePreset.heightMm}mm`,
                  }
            }
          >
            {pageStickers.map((item, idx) => renderSingleStickerCard(item, idx, false))}
          </div>
        ))}
      </div>
    </div>
  );
};
