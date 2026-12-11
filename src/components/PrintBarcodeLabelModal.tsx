import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  FlaskConical,
} from 'lucide-react';
import { BusinessVerticalType, Product } from '../types/paysync';
import { usePaySync } from '../context/PaySyncContext';
import {
  BarcodeStandardFormat,
  DEFAULT_STICKER_METADATA_CONFIG,
  encodeBarcodeToSvgBars,
  encodeQrMatrix,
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
import { triggerIsolatedDomPrint } from '../utils/printIsolation';

interface PrintBarcodeLabelModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  allProducts?: Product[];
  storeName?: string;
  activeBranchId?: string;
  activeVertical?: BusinessVerticalType;
  initialPresetId?: LabelPresetId;
  onAutoAssignBarcode?: (productId: string, newBarcode: string, newSku?: string) => void;
}

export const PrintBarcodeLabelModal: React.FC<PrintBarcodeLabelModalProps> = ({
  isOpen,
  onClose,
  product,
  allProducts = [],
  storeName = 'MBITEOS RETAIL OUTLET',
  activeBranchId = 'all',
  activeVertical = 'supermarket',
  initialPresetId,
  onAutoAssignBarcode,
}) => {
  const { formatAmount, activeCurrencyCode } = usePaySync();
  const [selectedPresetId, setSelectedPresetId] = useState<LabelPresetId>(
    initialPresetId || 'thermal_40x30'
  );
  const [metadataConfig, setMetadataConfig] = useState<StickerMetadataConfig>(
    DEFAULT_STICKER_METADATA_CONFIG
  );
  const [customStoreHeader, setCustomStoreHeader] = useState<string>(storeName.toUpperCase());
  const [batchQueue, setBatchQueue] = useState<StickerBatchQueueItem[]>([]);
  const [skuSearchQuery, setSkuSearchQuery] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [previewStickerIndex, setPreviewStickerIndex] = useState<number>(0);
  const [printFeedback, setPrintFeedback] = useState<string | null>(null);

  const printableBatchRef = useRef<HTMLDivElement | null>(null);
  const printableTestRef = useRef<HTMLDivElement | null>(null);

  const catalogList = useMemo(() => {
    if (allProducts && allProducts.length > 0) return allProducts;
    return product ? [product] : [];
  }, [allProducts, product]);

  useEffect(() => {
    setCustomStoreHeader(storeName.toUpperCase());
  }, [storeName]);

  useEffect(() => {
    if (isOpen && initialPresetId && LABEL_PAPER_PRESETS[initialPresetId]) {
      setSelectedPresetId(initialPresetId);
    }
  }, [isOpen, initialPresetId]);

  useEffect(() => {
    if (!isOpen) return;
    setPrintFeedback(null);
    if (product) {
      const defaultFormat: BarcodeStandardFormat =
        product.barcode && /^\d{12,13}$/.test(product.barcode.trim()) ? 'EAN-13' : 'CODE-128';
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
        barcodeFormat: (p.barcode && /^\d{12,13}$/.test(p.barcode.trim())
          ? 'EAN-13'
          : 'CODE-128') as BarcodeStandardFormat,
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
      const defaultFmt: BarcodeStandardFormat =
        targetProd.barcode && /^\d{12,13}$/.test(targetProd.barcode.trim()) ? 'EAN-13' : 'CODE-128';
      return [
        ...prev,
        {
          product: targetProd,
          quantity: 1,
          barcodeFormat: defaultFmt,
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
              barcodeFormat: (p.barcode && /^\d{12,13}$/.test(p.barcode.trim())
                ? 'EAN-13'
                : 'CODE-128') as BarcodeStandardFormat,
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
                barcodeFormat: mode,
                product: { ...item.product, sku: generatedC128, barcode: generatedC128 },
              }
            : item
        )
      );
      onAutoAssignBarcode?.(targetItem.product.id, generatedC128, generatedC128);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleDirectPrint = () => {
    const printed = triggerIsolatedDomPrint({
      sourceElement: printableBatchRef.current,
      pageCssRule: activePreset.pageCssRule,
      contentWidthCss: activePreset.category === 'a4_sheet' ? '100%' : `${activePreset.widthMm}mm`,
    });
    if (printed) {
      setPrintFeedback(`Sent ${totalStickerCount} label(s) to printer (${activePreset.shortTitle}).`);
    }
  };

  const handleTestPrint = () => {
    const printed = triggerIsolatedDomPrint({
      sourceElement: printableTestRef.current,
      pageCssRule: activePreset.pageCssRule,
      contentWidthCss: activePreset.category === 'a4_sheet' ? '100%' : `${activePreset.widthMm}mm`,
    });
    if (printed) {
      setPrintFeedback(`Test print sent for ${activePreset.shortTitle}. Check alignment and contrast.`);
    }
  };

  const handleDownloadSvgSheet = () => {
    const svgString = generatePrintReadySvgSheet({
      queue: batchQueue,
      presetId: selectedPresetId,
      storeHeader: customStoreHeader,
      metadataConfig,
      activeVertical,
      currencyCode: activeCurrencyCode || 'NGN',
    });

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `MbiteOS_Labels_${selectedPresetId}_${Date.now()}.svg`;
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
        ? item.product.sku || item.product.barcode || 'MBT-SKU-001'
        : item.product.barcode || item.product.sku || '2040112345674';

    const isQr = item.barcodeFormat === 'QR';
    const encoded1D = !isQr ? encodeBarcodeToSvgBars(rawCode, item.barcodeFormat) : null;
    const encodedQr = isQr ? encodeQrMatrix(rawCode) : null;
    const verticalTagline = formatVerticalStickerTagline(item.product, activeVertical);

    const scaleFactor =
      activePreset.category === 'thermal_roll' && isScalePreview ? 5.2 : 3.4;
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
        className="bg-white text-[#09090B] border border-[#E4E4E7] rounded-sm p-2 flex flex-col justify-between items-center text-center shadow-2xs select-none overflow-hidden"
      >
        {/* Store / Branch Name Header */}
        {metadataConfig.showStoreHeader && (
          <div className="w-full border-b border-[#E4E4E7] pb-0.5 truncate font-extrabold uppercase tracking-wider text-[8px] text-zinc-600">
            {customStoreHeader}
          </div>
        )}

        {/* Product Name */}
        {metadataConfig.showProductName && (
          <div
            className={`w-full font-extrabold text-[#09090B] leading-tight line-clamp-1 ${
              isCompact ? 'text-[10px]' : 'text-[11px]'
            } mt-0.5`}
          >
            {item.product.name}
          </div>
        )}

        {/* Selling Price */}
        {metadataConfig.showSellingPrice && (
          <div
            className={`font-mono font-black text-[#09090B] tabular-nums tracking-tight bg-[#F7F7F5] border border-[#E4E4E7] px-2 py-0.5 rounded-xs w-full ${
              isCompact ? 'text-xs' : 'text-sm'
            } my-0.5`}
          >
            {formatAmount(item.product.price)}
          </div>
        )}

        {/* Real 1D Barcode (JsBarcode) or 2D QR Code (qrcode) + Human Code */}
        {metadataConfig.showBarcodeGraphic && (
          <div className="w-full flex flex-col items-center my-0.5">
            {isQr && encodedQr ? (
              <svg
                className={isCompact ? 'w-11 h-11' : 'w-14 h-14'}
                viewBox={`0 0 ${encodedQr.size + 2} ${encodedQr.size + 2}`}
                shapeRendering="crispEdges"
              >
                <rect
                  x="0"
                  y="0"
                  width={encodedQr.size + 2}
                  height={encodedQr.size + 2}
                  fill="#FFFFFF"
                />
                {encodedQr.modules.map((filled, cellIdx) => {
                  if (!filled) return null;
                  const row = Math.floor(cellIdx / encodedQr.size);
                  const col = cellIdx % encodedQr.size;
                  return (
                    <rect
                      key={cellIdx}
                      x={col + 1}
                      y={row + 1}
                      width="1"
                      height="1"
                      fill="#09090B"
                    />
                  );
                })}
              </svg>
            ) : encoded1D ? (
              <svg
                className={`w-full ${isCompact ? 'h-7' : 'h-9'}`}
                viewBox={`0 0 ${encoded1D.totalWidth} 44`}
                preserveAspectRatio="none"
                shapeRendering="crispEdges"
              >
                <rect x="0" y="0" width={encoded1D.totalWidth} height="44" fill="#FFFFFF" />
                {encoded1D.bars.map((bar, barIdx) => (
                  <rect
                    key={barIdx}
                    x={bar.x}
                    y="0"
                    width={bar.width}
                    height={bar.isGuard ? 44 : 39}
                    fill="#09090B"
                  />
                ))}
              </svg>
            ) : null}
            <div className="font-mono text-[9px] font-bold tracking-widest text-[#09090B] leading-none mt-0.5 truncate max-w-full">
              {encoded1D ? encoded1D.normalizedCode : rawCode}
            </div>
          </div>
        )}

        {/* Vertical Tagline */}
        {metadataConfig.showVerticalTagline && (
          <div className="w-full pt-0.5 border-t border-dashed border-[#E4E4E7] font-mono text-[8px] font-semibold text-zinc-600 truncate">
            {verticalTagline}
          </div>
        )}
      </div>
    );
  };

  const activePreviewSticker =
    flatStickers[Math.min(previewStickerIndex, Math.max(0, flatStickers.length - 1))] ||
    batchQueue[0];

  const testBarcodeSample = encodeBarcodeToSvgBars('2040112345674', 'EAN-13');
  const testQrSample = encodeQrMatrix('MBITEOS-LABEL-TEST');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Print Barcode and Price Labels"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#09090B]/60 backdrop-blur-xs print:hidden"
    >
      <div className="bg-white dark:bg-[#111113] text-[#09090B] dark:text-[#FAFAFA] rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] overflow-hidden border border-[#E4E4E7] dark:border-[#27272A] flex flex-col">
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-[#09090B] text-white flex items-center justify-between border-b border-[#27272A] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-sm sm:text-base tracking-tight">
                  Barcode &amp; QR Label Printing
                </h2>
                <span className="px-2 py-0.5 rounded bg-[#10B981]/20 text-[#10B981] border border-[#10B981]/30 font-mono text-[10px] font-bold">
                  EAN-13 / CODE-128 / QR
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Print product tags and shelf labels on 58mm, 80mm, die-cut thermal rolls, or A4 sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close label printer"
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Banner */}
        {printFeedback && (
          <div className="px-5 py-2 bg-[#10B981]/10 border-b border-[#10B981]/30 text-xs font-medium text-[#09090B] dark:text-[#FAFAFA] flex items-center justify-between">
            <span>{printFeedback}</span>
            <button
              type="button"
              onClick={() => setPrintFeedback(null)}
              className="text-zinc-500 hover:text-[#09090B] dark:hover:text-white text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 2-Column Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E4E4E7] dark:divide-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B]">
          {/* LEFT COLUMN (7 Cols): Batch Queue, Paper Format & Display Options */}
          <div className="lg:col-span-7 p-4 sm:p-5 space-y-5 overflow-y-auto">
            {/* Section 1: Batch Queue */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E4E4E7] dark:border-[#27272A]">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>1. Label Queue &amp; Quantities</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {batchQueue.length} item(s) selected ·{' '}
                    <span className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      {totalStickerCount} total labels
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMatchCurrentStock}
                    disabled={batchQueue.length === 0}
                    className="px-3 py-1.5 rounded-lg bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                    title="Set each item's label count to match its current stock quantity"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Match Current Stock</span>
                  </button>
                  {catalogList.length > 1 && (
                    <button
                      type="button"
                      onClick={handleSelectAllFiltered}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 text-[#09090B] dark:text-[#FAFAFA] text-[11px] font-bold cursor-pointer"
                    >
                      {filteredCatalog.every((p) => isProductQueued(p.id))
                        ? 'Clear Queue'
                        : 'Select Branch Items'}
                    </button>
                  )}
                </div>
              </div>

              {catalogList.length > 1 && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={skuSearchQuery}
                    onChange={(e) => setSkuSearchQuery(e.target.value)}
                    placeholder="Search items by name, SKU, or barcode to add..."
                    className="w-full pl-8 pr-3 py-1.5 bg-[#F7F7F5] dark:bg-[#09090B] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}

              <div className="max-h-56 overflow-y-auto divide-y divide-[#E4E4E7] dark:divide-[#27272A] border border-[#E4E4E7] dark:border-[#27272A] rounded-lg bg-white dark:bg-[#111113]">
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
                      className="p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] text-xs"
                    >
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleProductInQueue(item.product)}
                          className="mt-0.5 text-[#2563EB] hover:opacity-80 cursor-pointer shrink-0"
                          title="Remove from print queue"
                        >
                          <CheckSquare className="w-4 h-4" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-[#09090B] dark:text-[#FAFAFA] truncate">
                            {item.product.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                            <span>{activeCode}</span>
                            <span>·</span>
                            <span className="text-[#10B981] font-bold">
                              Stock: {branchStock}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                              {formatAmount(item.product.price)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="inline-flex rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] p-0.5 text-[10px] font-mono font-bold">
                          {(['EAN-13', 'CODE-128', 'QR'] as BarcodeStandardFormat[]).map((fmt) => (
                            <button
                              key={fmt}
                              type="button"
                              onClick={() => updateItemFormat(item.product.id, fmt)}
                              className={`px-1.5 py-0.5 rounded cursor-pointer ${
                                item.barcodeFormat === fmt
                                  ? 'bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B]'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
                              }`}
                            >
                              {fmt === 'CODE-128' ? 'C-128' : fmt}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleRegenerateQueueItemCode(item, item.barcodeFormat)
                          }
                          className="p-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:border-[#2563EB] text-[#2563EB] cursor-pointer"
                          title={`Generate new ${item.barcodeFormat} code`}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyCode(activeCode)}
                          className="p-1.5 rounded-md border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                          title="Copy barcode"
                        >
                          {copiedCode === activeCode ? (
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <div className="flex items-center border border-[#E4E4E7] dark:border-[#27272A] rounded-lg bg-[#F7F7F5] dark:bg-[#09090B]">
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.product.id, item.quantity - 1)
                            }
                            className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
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
                            className="w-12 text-center bg-transparent font-mono font-bold text-xs text-[#09090B] dark:text-[#FAFAFA] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateItemQuantity(item.product.id, item.quantity + 1)
                            }
                            className="p-1.5 text-zinc-600 dark:text-zinc-300 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {filteredCatalog
                  .filter((p) => !isProductQueued(p.id))
                  .slice(0, 8)
                  .map((p) => (
                    <div
                      key={p.id}
                      onClick={() => toggleProductInQueue(p)}
                      className="p-2 flex items-center justify-between gap-2 bg-[#F7F7F5]/60 dark:bg-[#09090B]/50 hover:bg-[#2563EB]/[0.06] text-xs cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                        <span className="font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                          {p.name}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          ({p.sku})
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-[#2563EB] shrink-0">
                        + Add (Stock: {p.stock})
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Section 2: Label & Paper Size Presets */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <BarcodeIcon className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>2. Paper Size (58mm, 80mm, Thermal Roll, or A4)</span>
                </h3>
                <span className="font-mono text-[10px] text-zinc-500">
                  {activePreset.category === 'thermal_roll' ? 'Roll Feed' : 'A4 Sheet'}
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
                          ? 'border-[#09090B] dark:border-[#FAFAFA] bg-[#09090B] dark:bg-[#FAFAFA] text-white dark:text-[#09090B] shadow-xs'
                          : 'border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] hover:border-[#2563EB] text-[#09090B] dark:text-[#FAFAFA]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-xs">{preset.shortTitle}</span>
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            isSelected
                              ? 'bg-[#10B981] text-white'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {preset.widthMm}×{preset.heightMm}mm
                        </span>
                      </div>
                      <p
                        className={`text-[10px] mt-1 leading-snug ${
                          isSelected
                            ? 'text-zinc-300 dark:text-zinc-600'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Label Details */}
            <div className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>3. Label Details</span>
                </h3>
                <span className="text-[10px] font-mono text-zinc-500 uppercase">
                  {activeVertical.replace(/_/g, ' ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showStoreHeader}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showStoreHeader: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                  />
                  <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Store / Branch Name
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showProductName}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showProductName: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                  />
                  <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Product Name
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showSellingPrice}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showSellingPrice: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                  />
                  <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Selling Price
                  </span>
                </label>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={metadataConfig.showBarcodeGraphic}
                    onChange={(e) =>
                      setMetadataConfig((prev) => ({
                        ...prev,
                        showBarcodeGraphic: e.target.checked,
                      }))
                    }
                    className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                  />
                  <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                    Barcode / QR &amp; Number
                  </span>
                </label>

                <label className="sm:col-span-2 flex items-center justify-between gap-2.5 p-2.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] cursor-pointer">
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
                      className="rounded border-zinc-300 text-[#09090B] focus:ring-0"
                    />
                    <span className="font-bold text-[#09090B] dark:text-[#FAFAFA]">
                      Batch / Expiry, Size / Color, or Warranty Line
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30 px-2 py-0.5 rounded font-bold">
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
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                    Store Header Text
                  </label>
                  <input
                    type="text"
                    value={customStoreHeader}
                    onChange={(e) => setCustomStoreHeader(e.target.value)}
                    placeholder="e.g. MBITEOS FLAGSHIP STORE"
                    className="w-full px-3 py-1.5 rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#09090B] font-mono text-xs font-bold text-[#09090B] dark:text-[#FAFAFA]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (5 Cols): Live Print Preview */}
          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between bg-[#F7F7F5] dark:bg-[#09090B] space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#09090B] dark:text-[#FAFAFA] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Live Label Preview</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {activePreset.category === 'thermal_roll'
                      ? `${activePreset.shortTitle} (${activePreset.widthMm}mm × ${activePreset.heightMm}mm) · ${pages.length} label(s)`
                      : `A4 Sheet (${activePreset.columns} × ${activePreset.rowsPerSheet} = ${activePreset.labelsPerSheet}/sheet) · ${pages.length} sheet(s)`}
                  </p>
                </div>

                {flatStickers.length > 1 && activePreset.category === 'thermal_roll' && (
                  <div className="flex items-center gap-1 text-xs font-mono">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewStickerIndex((i) => Math.max(0, i - 1))
                      }
                      className="px-2 py-1 rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-zinc-50 cursor-pointer"
                    >
                      ‹
                    </button>
                    <span className="px-1.5 font-bold">
                      {previewStickerIndex + 1}/{flatStickers.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewStickerIndex((i) =>
                          Math.min(flatStickers.length - 1, i + 1)
                        )
                      }
                      className="px-2 py-1 rounded border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#111113] hover:bg-zinc-50 cursor-pointer"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>

              {/* Preview Stage */}
              <div className="min-h-[340px] max-h-[460px] overflow-auto rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-zinc-200/60 dark:bg-[#111113] p-4 flex flex-col items-center justify-center">
                {flatStickers.length === 0 ? (
                  <div className="text-center text-xs text-zinc-500 py-12">
                    Select at least one item on the left to preview its label.
                  </div>
                ) : activePreset.category === 'thermal_roll' ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                      {activePreset.shortTitle} ({activePreset.widthMm}mm ×{' '}
                      {activePreset.heightMm}mm)
                    </div>
                    {activePreviewSticker &&
                      renderSingleStickerCard(
                        activePreviewSticker,
                        previewStickerIndex,
                        true
                      )}
                  </div>
                ) : (
                  <div className="w-full space-y-2">
                    <div className="text-[10px] font-mono text-zinc-600 dark:text-zinc-400 text-center uppercase font-bold">
                      A4 Sheet Preview ({activePreset.columns} Columns ×{' '}
                      {activePreset.rowsPerSheet} Rows · Sheet 1 of {pages.length})
                    </div>
                    <div
                      className={`grid gap-1.5 bg-white p-3 rounded-lg border border-[#E4E4E7] shadow-xs mx-auto ${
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
                      <div className="text-center text-[10px] font-mono text-zinc-500">
                        + {(pages[0] || []).length - 12} more labels on this A4 sheet
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111113] rounded-xl border border-[#E4E4E7] dark:border-[#27272A] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-semibold">Paper Format:</span>
                <span className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {activePreset.shortTitle}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500 dark:text-zinc-400 font-semibold">Batch Output:</span>
                <span className="font-mono font-bold text-[#09090B] dark:text-[#FAFAFA]">
                  {totalStickerCount} label(s) · {pages.length}{' '}
                  {activePreset.category === 'thermal_roll' ? 'roll label(s)' : 'A4 sheet(s)'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Dispatch Bar */}
        <div className="px-5 py-3.5 bg-white dark:bg-[#111113] border-t border-[#E4E4E7] dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-[#E4E4E7] dark:border-[#27272A] rounded-xl text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition cursor-pointer"
          >
            Close
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="label-test-print-btn"
              onClick={handleTestPrint}
              className="px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 text-[#09090B] dark:text-[#FAFAFA] text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Print one calibration test label to verify printer alignment"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Test Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSvgSheet}
              disabled={batchQueue.length === 0}
              className="px-4 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#F7F7F5] dark:bg-[#18181B] hover:bg-zinc-200/70 dark:hover:bg-zinc-800 disabled:opacity-50 text-[#09090B] dark:text-[#FAFAFA] text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#2563EB]" />
              <span>Download SVG</span>
            </button>

            <button
              type="button"
              data-testid="label-direct-print-btn"
              onClick={handleDirectPrint}
              disabled={batchQueue.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#09090B] dark:bg-[#FAFAFA] hover:opacity-90 disabled:opacity-50 text-white dark:text-[#09090B] text-xs font-extrabold flex items-center gap-2 shadow-sm transition cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#10B981]" />
              <span>
                Print Labels ({totalStickerCount})
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Hidden Printable Batch Area */}
      <div
        id="paysync-printable-sticker-area"
        ref={printableBatchRef}
        className="hidden print:block"
      >
        {pages.map((pageStickers, pageIndex) => (
          <div
            key={pageIndex}
            className="paysync-print-page-break mbite-print-page-break"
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

      {/* Hidden Printable Single Test Calibration Label */}
      <div ref={printableTestRef} className="hidden">
        <div
          style={{
            width: `${activePreset.widthMm}mm`,
            minHeight: `${activePreset.heightMm}mm`,
          }}
          className="bg-white text-[#09090B] border border-[#09090B] p-2 flex flex-col justify-between items-center text-center"
        >
          <div className="w-full border-b border-[#E4E4E7] pb-0.5 font-mono font-bold text-[8px] uppercase">
            {customStoreHeader} · TEST PRINT
          </div>
          <div className="font-bold text-[10px] mt-0.5">
            Printer Calibration ({activePreset.shortTitle})
          </div>
          <div className="w-full flex items-center justify-center gap-2 my-1">
            <svg
              className="h-7 flex-1"
              viewBox={`0 0 ${testBarcodeSample.totalWidth} 40`}
              preserveAspectRatio="none"
              shapeRendering="crispEdges"
            >
              <rect x="0" y="0" width={testBarcodeSample.totalWidth} height="40" fill="#FFFFFF" />
              {testBarcodeSample.bars.map((bar, barIdx) => (
                <rect
                  key={barIdx}
                  x={bar.x}
                  y="0"
                  width={bar.width}
                  height={bar.isGuard ? 40 : 35}
                  fill="#09090B"
                />
              ))}
            </svg>
            <svg
              className="w-8 h-8 shrink-0"
              viewBox={`0 0 ${testQrSample.size + 2} ${testQrSample.size + 2}`}
              shapeRendering="crispEdges"
            >
              <rect
                x="0"
                y="0"
                width={testQrSample.size + 2}
                height={testQrSample.size + 2}
                fill="#FFFFFF"
              />
              {testQrSample.modules.map((filled, cellIdx) => {
                if (!filled) return null;
                const row = Math.floor(cellIdx / testQrSample.size);
                const col = cellIdx % testQrSample.size;
                return (
                  <rect
                    key={cellIdx}
                    x={col + 1}
                    y={row + 1}
                    width="1"
                    height="1"
                    fill="#09090B"
                  />
                );
              })}
            </svg>
          </div>
          <div className="font-mono text-[8px] font-bold">
            {testBarcodeSample.normalizedCode} · ALIGNMENT OK
          </div>
        </div>
      </div>
    </div>
  );
};
