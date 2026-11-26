import React, { useState, useEffect, useRef } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { Product, Supplier, PurchaseOrderGRN, StockAdjustment, StockTransfer } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import {
  Package,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  FileCheck,
  TrendingUp,
  Truck,
  RotateCcw,
  CheckCircle,
  X,
  Edit2,
  Trash2,
  Calendar,
  Layers,
  ArrowLeftRight,
  MapPin,
  CheckCircle2,
  Mic,
  Bot,
  Upload,
  Barcode,
  Printer,
  Camera,
  Sparkles,
  Keyboard,
  Download,
  FileSpreadsheet,
  RefreshCw,
} from 'lucide-react';
import { PredictiveRestockBanner } from './copilot/PredictiveRestockBanner';
import { VoiceStockIntakeModal } from './copilot/VoiceStockIntakeModal';
import { calculateMarginHealth } from '../utils/aiCopilotLogic';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { PrintBarcodeLabelModal } from './PrintBarcodeLabelModal';
import { BulkCSVImportModal } from './BulkCSVImportModal';
import { ManualGrnModal } from './ManualGrnModal';
import { ProductImageUpload } from './ProductImageUpload';
import { getProductDisplayImageUrl } from '../utils/imageStorage';
import {
  parseDeviceUnitsFromText,
  shouldSuggestSerialTracking,
  triggerExcelTemplateDownload,
} from '../utils/mbiteUpgradesLogic';
import {
  generateEAN13Barcode,
  playScannerBeep,
  parseBulkProductCSV,
  ACCOUNTING_CSV_PRESETS,
  exportCatalogToCSV,
  BulkImportOptions,
  DuplicateSkuMode,
} from '../utils/barcodeLogic';
import {
  BUSINESS_VERTICAL_CONFIGS,
  computeBranchInventoryPerformance,
  isProductExpired,
  isProductNearExpiry,
  getDaysUntilExpiry,
} from '../utils/multiVerticalLogic';
import { BusinessVerticalType } from '../types/paysync';
import { useUniversalScanner } from '../services/barcodeScannerEngine';
import {
  generateStoreEan13Barcode,
  generateVerticalCode128,
} from '../utils/barcodeGenerator';

import {
  evaluateSkuCapacityGuard,
  getPublicStorefrontDomainUrl,
  LITE_BRANCH_RESTRICTION_MESSAGE,
} from '../utils/liteTierAndStorefrontLogic';
import { Lock, Store, ExternalLink } from 'lucide-react';
import { MbiteOsBentoKpiStrip } from './MbiteOsBentoKpiStrip';

export const InventoryModule: React.FC = () => {
  const {
    products,
    addProduct,
    updateProduct,
    deleteProduct,
    suppliers,
    purchaseOrders,
    restockViaGRN,
    stockAdjustments,
    recordStockAdjustment,
    logInventoryMovement,
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    stockTransfers,
    transferStockBetweenBranches,
    marginThreshold,
    updateShelfPriceOneClick,
    businessVertical,
    setBusinessVertical,
    navigateTo,
    customCategories,
    customBrands,
    addCustomCategory,
    addCustomBrand,
    launchExpiryClearanceCampaign,
    subscription,
    updateSubscriptionState,
    currentTenant,
  } = usePaySync();

  const isLiteTier = subscription.tier === 'Starter';
  const skuCapacity = evaluateSkuCapacityGuard(subscription.tier, products.length, 1);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [verticalFilter, setVerticalFilter] = useState<BusinessVerticalType | 'all'>('all');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'low' | 'out'>('all');
  const [transferError, setTransferError] = useState<string | null>(null);
  const searchBarRef = useRef<HTMLInputElement | null>(null);

  // Modals & Drawers
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [brandCategoryDrawerOpen, setBrandCategoryDrawerOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newBrandName, setNewBrandName] = useState('');

  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'catalog' | 'sku_performance' | 'csv_import' | 'transfers' | 'grn' | 'adjustments'
  >('catalog');

  // Module 11: Barcode & Rapid SKU Modals + Inline CSV Accounting Sync State
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [printLabelModalProduct, setPrintLabelModalProduct] = useState<Product | null>(null);
  const [barcodeStudioOpen, setBarcodeStudioOpen] = useState(false);
  const [bulkImportModalOpen, setBulkImportModalOpen] = useState(false);
  const [csvImportFeedback, setCsvImportFeedback] = useState<string | null>(null);
  const [inlineCsvText, setInlineCsvText] = useState<string>(() => ACCOUNTING_CSV_PRESETS.accounting_erp.content);
  const [inlinePresetKey, setInlinePresetKey] = useState<string>('accounting_erp');
  const [inlineTargetBranch, setInlineTargetBranch] = useState<string>('all');
  const [inlineDuplicateMode, setInlineDuplicateMode] = useState<DuplicateSkuMode>('update_stock');

  // Stock Transfer Form State
  const [transferForm, setTransferForm] = useState({
    productId: products[0]?.id || '',
    fromBranchId: 'alaba',
    toBranchId: 'ikeja',
    quantity: 5,
    requestedBy: 'Blessing Okon (Store Manager)',
    notes: 'Inter-branch stock transfer from depot to retail shelf',
  });

  // Product Form State
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: 'Food & Grains',
    costPrice: 0,
    price: 0,
    storefrontPrice: '' as string | number,
    vatCategory: 'standard_7_5' as 'standard_7_5' | 'zero_rated' | 'exempt',
    syncToStorefront: true,
    stock: 10,
    reorderLevel: 5,
    unit: 'Pieces',
    expiryDate: '2027-12-31',
    supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
    imageUrl: '',
    requiresSerialTracking: false,
    deviceUnitsText: '',
  });

  // GRN Form State
  const [grnForm, setGrnForm] = useState({
    supplierId: suppliers[0]?.id || '',
    invoiceNumber: `INV-NG-${Math.floor(1000 + Math.random() * 9000)}`,
    items: [{ productId: products[0]?.id || '', quantityReceived: 20, costPerUnit: products[0]?.costPrice || 1000 }],
    amountPaid: 0,
    paymentStatus: 'paid' as 'paid' | 'partial' | 'unpaid',
    notes: 'Regular scheduled distributor delivery',
  });

  // Adjustment Form State
  const [adjForm, setAdjForm] = useState({
    productId: products[0]?.id || '',
    quantityAdjusted: -1,
    reason: 'Damaged Goods' as StockAdjustment['reason'],
    notes: 'Carton damaged during offloading',
  });

  // Filtered Products
  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.variantMeta && p.variantMeta.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesVertical =
      verticalFilter === 'all' || !p.businessType || p.businessType === verticalFilter;
    const matchesStatus =
      stockStatusFilter === 'all'
        ? true
        : stockStatusFilter === 'low'
        ? p.stock <= p.reorderLevel && p.stock > 0
        : p.stock === 0;

    return matchesSearch && matchesCat && matchesVertical && matchesStatus;
  });

  // Branch-Specific Inventory & SKU Performance Metrics
  const branchPerf = computeBranchInventoryPerformance(products, activeBranchId);
  const totalInventoryValue = branchPerf.totalCostValuation;
  const totalRetailValue = branchPerf.totalRetailValuation;
  const totalUnitsInStock = branchPerf.totalUnitsInStock;
  const lowStockCount = branchPerf.lowStockCount;
  const fastMovingRows = branchPerf.branchRows.filter((r) => r.velocityTag === 'Fast-Moving');

  // Global keyboard shortcuts (Alt+N: New SKU, F2: Search, Alt+I: Bulk CSV, Esc: Close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is actively typing in a form input or textarea
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if ((e.altKey || e.ctrlKey) && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        handleOpenAddProduct();
      } else if (e.key === 'F2') {
        e.preventDefault();
        searchBarRef.current?.focus();
      } else if ((e.altKey || e.ctrlKey) && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        setBulkImportModalOpen(true);
      } else if (e.key === 'Escape') {
        setProductModalOpen(false);
        setBulkImportModalOpen(false);
        setCameraScannerOpen(false);
        setPrintLabelModalProduct(null);
        setGrnModalOpen(false);
        setAdjustmentModalOpen(false);
        setTransferModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Universal Barcode Scanner Listener for Inventory (/app/dashboard/inventory)
  useUniversalScanner({
    scope: 'inventory',
    enabled: true,
    onScan: (scannedCode, event) => {
      if (productModalOpen) {
        setProductForm((prev) => ({
          ...prev,
          barcode: scannedCode,
          sku: prev.sku || scannedCode,
        }));
        setCsvImportFeedback(
          `✓ Hardware Scanner populated Barcode/SKU "${scannedCode}" (${event.symbology}) in Product Form.`
        );
        setTimeout(() => setCsvImportFeedback(null), 4000);
      } else {
        setSearchQuery(scannedCode);
        setActiveTab('catalog');
        setCsvImportFeedback(
          `✓ Hardware Scanner filtered inventory by "${scannedCode}" (${event.symbology}).`
        );
        setTimeout(() => setCsvImportFeedback(null), 4000);
      }
    },
  });

  const handleOpenAddProduct = () => {
    if (!skuCapacity.allowed) {
      setCsvImportFeedback(skuCapacity.upgradeMessage);
      return;
    }
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: `SKU-${Math.floor(100 + Math.random() * 900)}`,
      barcode: generateEAN13Barcode('615'),
      category: 'Food & Grains',
      costPrice: 2000,
      price: 2600,
      storefrontPrice: '',
      vatCategory: 'standard_7_5',
      syncToStorefront: true,
      stock: 20,
      reorderLevel: 5,
      unit: 'Pieces',
      expiryDate: '2027-12-31',
      supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
      imageUrl: '',
      requiresSerialTracking: false,
      deviceUnitsText: '',
    });
    setProductModalOpen(true);
  };

  const handleBulkImport = (newItems: Omit<Product, 'id'>[], options?: BulkImportOptions) => {
    const mode: DuplicateSkuMode = options?.duplicateMode || 'update_stock';
    const targetBranch = options?.targetBranchId || activeBranchId || 'all';
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    newItems.forEach((item) => {
      const existing = products.find(
        (p) =>
          p.sku.trim().toLowerCase() === item.sku.trim().toLowerCase() ||
          (item.barcode && p.barcode && p.barcode.trim().toLowerCase() === item.barcode.trim().toLowerCase())
      );

      const computeBranchAllocation = (qty: number, currentBranchStock?: Product['branchStock'], isIncrement = false) => {
        const base = currentBranchStock || {
          ikeja: Math.round((existing?.stock || 0) * 0.45),
          alaba: Math.round((existing?.stock || 0) * 0.38),
          uyo: Math.max(0, (existing?.stock || 0) - Math.round((existing?.stock || 0) * 0.45) - Math.round((existing?.stock || 0) * 0.38)),
        };

        if (targetBranch === 'all') {
          const addIkeja = Math.round(qty * 0.45);
          const addAlaba = Math.round(qty * 0.38);
          const addUyo = Math.max(0, qty - addIkeja - addAlaba);
          return isIncrement
            ? {
                ikeja: (base.ikeja || 0) + addIkeja,
                alaba: (base.alaba || 0) + addAlaba,
                uyo: (base.uyo || 0) + addUyo,
              }
            : {
                ikeja: addIkeja,
                alaba: addAlaba,
                uyo: addUyo,
              };
        }

        const updatedBranchStock = { ...base };
        const key = targetBranch as 'ikeja' | 'alaba' | 'uyo';
        updatedBranchStock[key] = isIncrement ? (base[key] || 0) + qty : qty;
        return updatedBranchStock;
      };

      if (existing) {
        if (mode === 'skip') {
          skippedCount += 1;
          return;
        }
        const isIncrement = mode === 'update_stock';
        const nextBranchStock = computeBranchAllocation(item.stock, existing.branchStock, isIncrement);
        const nextTotalStock =
          targetBranch === 'all'
            ? isIncrement
              ? existing.stock + item.stock
              : item.stock
            : (nextBranchStock.ikeja || 0) + (nextBranchStock.alaba || 0) + (nextBranchStock.uyo || 0);

        updateProduct(existing.id, {
          ...existing,
          name: item.name || existing.name,
          category: (item.category as any) || existing.category,
          brand: item.brand || existing.brand,
          costPrice: item.costPrice > 0 ? item.costPrice : existing.costPrice,
          previousCostPrice: item.costPrice !== existing.costPrice ? existing.costPrice : existing.previousCostPrice,
          price: item.price > 0 ? item.price : existing.price,
          sellingPrice: item.price > 0 ? item.price : existing.sellingPrice,
          storefrontPrice: item.storefrontPrice ?? existing.storefrontPrice,
          vatCategory: item.vatCategory || existing.vatCategory,
          syncToStorefront: item.syncToStorefront ?? existing.syncToStorefront,
          requiresSerialTracking: item.requiresSerialTracking || existing.requiresSerialTracking,
          deviceUnits:
            item.deviceUnits && item.deviceUnits.length > 0
              ? [...(existing.deviceUnits || []), ...item.deviceUnits]
              : existing.deviceUnits,
          stock: nextTotalStock,
          branchStock: nextBranchStock,
          reorderLevel: item.reorderLevel || existing.reorderLevel,
          unit: item.unit || existing.unit,
          variantMeta: item.variantMeta || existing.variantMeta,
          expiryDate: item.expiryDate || existing.expiryDate,
        });
        logInventoryMovement({
          idempotencyKey: `excel:${Date.now()}:${existing.sku}:update`,
          type: 'restock',
          sku: existing.sku,
          productId: existing.id,
          productName: item.name || existing.name,
          quantityDelta: item.stock,
          referenceId: 'EXCEL-BULK-IMPORT',
          notes: 'Upserted via Excel / CSV Bulk Import',
        });
        updatedCount += 1;
      } else {
        const initialBranchStock =
          targetBranch === 'all'
            ? {
                ikeja: Math.round(item.stock * 0.45),
                alaba: Math.round(item.stock * 0.38),
                uyo: Math.max(0, item.stock - Math.round(item.stock * 0.45) - Math.round(item.stock * 0.38)),
              }
            : {
                ikeja: targetBranch === 'ikeja' ? item.stock : 0,
                alaba: targetBranch === 'alaba' ? item.stock : 0,
                uyo: targetBranch === 'uyo' ? item.stock : 0,
              };

        addProduct({
          ...item,
          businessType: businessVertical,
          branchStock: initialBranchStock,
        });
        logInventoryMovement({
          idempotencyKey: `excel:${Date.now()}:${item.sku}:create`,
          type: 'restock',
          sku: item.sku,
          productName: item.name,
          quantityDelta: item.stock,
          referenceId: 'EXCEL-BULK-IMPORT',
          notes: 'Created via Excel / CSV Bulk Import',
        });
        createdCount += 1;
      }
    });

    playScannerBeep('success');
    setCsvImportFeedback(
      `Excel / CSV Import Complete: ${createdCount} new SKU(s) created, ${updatedCount} existing SKU(s) updated${
        skippedCount > 0 ? `, ${skippedCount} skipped` : ''
      } — logged to restock ledger & synced to Mbite Storefront.`
    );
    setTimeout(() => setCsvImportFeedback(null), 7000);
  };

  const handleExportCatalogCSV = () => {
    const csvString = exportCatalogToCSV(filteredProducts, activeBranchId);
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `MbiteOS_Catalog_${activeBranchId === 'all' ? 'All_Branches' : activeBranchId}_${new Date()
        .toISOString()
        .slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    const existingSerialsText = (prod.deviceUnits || [])
      .filter((u) => u.status === 'available')
      .map((u) => [u.imei, u.serialNumber].filter(Boolean).join('|'))
      .join(', ');
    setProductForm({
      name: prod.name,
      sku: prod.sku,
      barcode: prod.barcode || '',
      category: prod.category,
      costPrice: prod.costPrice,
      price: prod.price,
      storefrontPrice: prod.storefrontPrice ?? '',
      vatCategory: prod.vatCategory || 'standard_7_5',
      syncToStorefront: prod.syncToStorefront ?? true,
      stock: prod.stock,
      reorderLevel: prod.reorderLevel,
      unit: prod.unit,
      expiryDate: prod.expiryDate || '2027-12-31',
      supplier: prod.supplier || suppliers[0]?.name,
      imageUrl: prod.imageUrl || prod.image_url || '',
      requiresSerialTracking: Boolean(prod.requiresSerialTracking),
      deviceUnitsText: existingSerialsText,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct && !skuCapacity.allowed) {
      setCsvImportFeedback(skuCapacity.upgradeMessage);
      setProductModalOpen(false);
      return;
    }
    const parsedAvailableUnits = productForm.requiresSerialTracking
      ? parseDeviceUnitsFromText(productForm.deviceUnitsText, productForm.sku || 'SKU')
      : [];
    const preservedSoldUnits = (editingProduct?.deviceUnits || []).filter(
      (u) => u.status === 'sold'
    );
    const mergedDeviceUnits = productForm.requiresSerialTracking
      ? [...parsedAvailableUnits, ...preservedSoldUnits]
      : undefined;

    const numericStorefrontPrice =
      String(productForm.storefrontPrice).trim() !== '' && Number(productForm.storefrontPrice) > 0
        ? Number(productForm.storefrontPrice)
        : undefined;

    const { deviceUnitsText: _discard, ...restForm } = productForm;
    const productPayload = {
      ...restForm,
      category: productForm.category as any,
      sellingPrice: productForm.price,
      price: productForm.price,
      storefrontPrice: numericStorefrontPrice,
      vatCategory: productForm.vatCategory,
      syncToStorefront: productForm.syncToStorefront,
      requiresSerialTracking: productForm.requiresSerialTracking,
      deviceUnits: mergedDeviceUnits,
      imageUrl: productForm.imageUrl,
      image_url: productForm.imageUrl,
    };
    if (editingProduct) {
      updateProduct(editingProduct.id, productPayload);
    } else {
      addProduct(productPayload);
    }
    setProductModalOpen(false);
  };

  const handleSaveGRN = (e: React.FormEvent) => {
    e.preventDefault();
    const sup = suppliers.find((s) => s.id === grnForm.supplierId) || suppliers[0];
    const totalCost = grnForm.items.reduce((s, i) => s + i.costPerUnit * i.quantityReceived, 0);

    restockViaGRN({
      supplierId: sup.id,
      supplierName: sup.name,
      invoiceNumber: grnForm.invoiceNumber,
      items: grnForm.items.map((i) => {
        const p = products.find((pr) => pr.id === i.productId);
        return {
          productId: i.productId,
          productName: p?.name || 'Restocked Item',
          quantityReceived: i.quantityReceived,
          costPerUnit: i.costPerUnit,
          totalCost: i.costPerUnit * i.quantityReceived,
        };
      }),
      totalCost,
      amountPaid: grnForm.amountPaid || totalCost,
      paymentStatus: grnForm.paymentStatus,
      dateReceived: Date.now(),
      receivedBy: 'Blessing Okon (Store Manager)',
      notes: grnForm.notes,
    });

    setGrnModalOpen(false);
  };

  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === adjForm.productId);
    if (!prod) return;

    recordStockAdjustment({
      productId: prod.id,
      productName: prod.name,
      quantityAdjusted: adjForm.quantityAdjusted,
      previousStock: prod.stock,
      newStock: Math.max(0, prod.stock + adjForm.quantityAdjusted),
      reason: adjForm.reason,
      adjustedBy: 'Blessing Okon (Shift 1)',
      notes: adjForm.notes,
    });

    setAdjustmentModalOpen(false);
  };

  const handleSaveTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    setTransferError(null);
    const prod = products.find((p) => p.id === transferForm.productId);
    if (!prod) return;

    if (transferForm.fromBranchId === transferForm.toBranchId) {
      setTransferError('Source and destination branches must be different.');
      return;
    }

    const available = prod.branchStock?.[transferForm.fromBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
    if (transferForm.quantity > available) {
      setTransferError(`Cannot transfer ${transferForm.quantity} units. Only ${available} units available at origin branch.`);
      return;
    }

    transferStockBetweenBranches({
      productId: prod.id,
      productName: prod.name,
      sku: prod.sku,
      fromBranchId: transferForm.fromBranchId,
      toBranchId: transferForm.toBranchId,
      quantity: transferForm.quantity,
      requestedBy: transferForm.requestedBy,
      notes: transferForm.notes,
    });

    setTransferModalOpen(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top Header & Fast Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded text-[10px] font-bold uppercase tracking-wider">
              {BUSINESS_VERTICAL_CONFIGS[businessVertical].label} Vertical
            </span>
            <span className="text-[11px] font-semibold text-slate-600 bg-white border border-[#E2E8F0] px-2.5 py-0.5 rounded">
              Branch Manager in Charge:{' '}
              <strong className="text-slate-900">
                {activeBranchId === 'all'
                  ? 'All Branch Managers Consolidated'
                  : `${activeBranch.managerName || 'Assigned Manager'} (${activeBranch.managerPhone || 'Verified'})`}
              </strong>
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
            Inventory, SKU Performance &amp; Stock Control
          </h1>
          <p className="text-xs text-zinc-500">
            Granular branch stock valuation, fast-moving SKU telemetry, bulk CSV import &amp; distributor GRN restock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Prominent Top Branch Filter Switcher Dropdown */}
          <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5">
            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
            <span className="text-[11px] font-bold text-slate-600">Outlet:</span>
            {isLiteTier ? (
              <span className="text-xs font-extrabold text-slate-900">
                📍 {branches[0]?.name || activeBranch.name} (Single Outlet — Lite Plan)
              </span>
            ) : (
              <select
                aria-label="Filter Inventory by Specific Branch"
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="text-xs font-extrabold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="all">🌐 All Branches (Consolidated)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    📍 {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Public Mbite Storefront Publisher Button */}
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/mbite', 'storefront_settings')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <Store className="w-4 h-4 text-[#10B981]" />
            <span>Mbite Storefront ({products.length}/{skuCapacity.maxSkus})</span>
          </button>

          {/* Brand & Category Manager Drawer Trigger */}
          <button
            type="button"
            onClick={() => setBrandCategoryDrawerOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#2563EB]" />
            <span>Brands & Categories</span>
          </button>

          {/* Open Branch & CSV Hub Button */}
          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/branches', 'branches_hub')}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#2563EB]" />
            <span>Branches & Managers</span>
          </button>

          {/* Inter-Branch Transfer Button (Locked on Lite Tier) */}
          {!isLiteTier && (
            <button
              type="button"
              onClick={() => {
                setTransferError(null);
                setTransferForm((prev) => ({
                  ...prev,
                  productId: products[0]?.id || '',
                  quantity: 5,
                }));
                setTransferModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#2563EB]" />
              <span>Inter-Branch Transfer</span>
            </button>
          )}

          {/* Restock GRN Button */}
          <button
            type="button"
            onClick={() => setGrnModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <Truck className="w-4 h-4 text-[#10B981]" />
            <span>Receive Stock (GRN)</span>
          </button>

          {/* Stock Adjustment Button */}
          <button
            type="button"
            onClick={() => setAdjustmentModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-zinc-600" />
            <span>Audit / Shrinkage</span>
          </button>

          {/* Voice Stock Intake AI Button */}
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
            title="Add inventory using natural speech voice notes"
          >
            <Mic className="w-4 h-4 text-[#2563EB]" />
            <span>Voice Intake</span>
          </button>

          {/* Download Excel Template Button */}
          <button
            type="button"
            onClick={() => triggerExcelTemplateDownload()}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
            title="Download pre-formatted MbiteOS Excel (.xlsx) SKU import template"
          >
            <Download className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Download Excel Template ↓</span>
          </button>

          {/* Obsidian Import Excel / CSV Button */}
          <button
            type="button"
            onClick={() => setBulkImportModalOpen(true)}
            data-testid="inventory-import-excel-btn"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold transition tactile-btn-shadow cursor-pointer"
            title="Upload .xlsx, .xls, or .csv spreadsheet to bulk import SKUs (Alt+I)"
          >
            <Upload className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Import Excel / CSV ↑</span>
          </button>

          {/* Print Barcode Labels Studio Button */}
          <button
            type="button"
            onClick={() => {
              setPrintLabelModalProduct(null);
              setBarcodeStudioOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer"
            title="Open Barcode Label Studio & Price Tag Sticker Generator"
          >
            <Printer className="w-4 h-4 text-zinc-700" />
            <span>Print Barcode Labels</span>
          </button>

          {/* Add Product Button */}
          <button
            type="button"
            onClick={handleOpenAddProduct}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-full text-xs font-semibold transition tactile-btn-shadow cursor-pointer"
            title="Create single product SKU (Alt+N)"
          >
            <Plus className="w-4 h-4" />
            <span>Add New SKU</span>
          </button>
        </div>
      </div>

      {/* Tactile Spatial OS 4-Card KPI Telemetry Strip */}
      <MbiteOsBentoKpiStrip />

      {/* CSV Import Confirmation Banner */}
      {csvImportFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{csvImportFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setCsvImportFeedback(null)}
            className="text-emerald-700 hover:text-emerald-950 font-mono text-xs px-2 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Multi-Vertical Filter Pill Bar */}
      <div className="bg-white p-3 rounded-xl border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
            Vertical Catalog Filter:
          </span>
          <button
            type="button"
            onClick={() => setVerticalFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              verticalFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-[#E2E8F0]'
            }`}
          >
            All Store Verticals ({products.length})
          </button>
          {(Object.keys(BUSINESS_VERTICAL_CONFIGS) as BusinessVerticalType[]).map((vKey) => {
            const cfg = BUSINESS_VERTICAL_CONFIGS[vKey];
            const isSelected = verticalFilter === vKey;
            return (
              <button
                key={vKey}
                type="button"
                onClick={() => {
                  setVerticalFilter(vKey);
                  setBusinessVertical(vKey);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-[#E2E8F0]'
                }`}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>
        <div className="text-[11px] text-slate-500 font-mono">
          Active Attribute Mode:{' '}
          <strong className="text-slate-900">
            {BUSINESS_VERTICAL_CONFIGS[businessVertical].skuAttributeLabel}
          </strong>
        </div>
      </div>

      {/* Keyboard Shortcuts Helper Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700">
          <Keyboard className="w-3.5 h-3.5 text-blue-600" />
          <span>Quick Keyboard Shortcuts:</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-800 shadow-2xs">Alt+N</kbd>
            <span>New SKU</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-800 shadow-2xs">F2</kbd>
            <span>Focus Search</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-800 shadow-2xs">Alt+I</kbd>
            <span>Bulk CSV Import</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-800 shadow-2xs">Esc</kbd>
            <span>Close Modal</span>
          </span>
        </div>
      </div>

      {/* Agent 2 (Module 7): Smart Predictive Restock Banner */}
      <PredictiveRestockBanner limit={3} />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-semibold uppercase">
            {activeBranchId === 'all' ? 'Total Inventory (Cost)' : `${activeBranch.name.split(' (')[0]} Cost Value`}
          </div>
          <div className="text-xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {formatNaira(totalInventoryValue)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
            Est. Retail: {formatNaira(totalRetailValue)} • Margin: +{formatNaira(branchPerf.projectedGrossMargin)}
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-semibold uppercase">Branch Units in Stock</div>
          <div className="text-xl font-black text-slate-900 font-mono tabular-nums mt-1">
            {totalUnitsInStock.toLocaleString()} <span className="text-xs font-normal text-slate-500">items</span>
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            Fast-Moving Top SKU:{' '}
            <strong className="text-slate-700">{fastMovingRows[0]?.product.name || 'N/A'}</strong>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-[#E4E4E7] spatial-card">
          <div className="text-xs text-[#E11D48] font-semibold uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48]" />
            <span>Near-Expiry (&lt;60d) &amp; Low Stock</span>
          </div>
          <div className="text-xl font-black text-[#E11D48] font-mono tabular-nums mt-1">
            {branchPerf.nearExpiryCount} <span className="text-xs font-normal text-slate-500">Near-Expiry</span> •{' '}
            <span className="text-rose-600">{branchPerf.expiredCount} Expired</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {lowStockCount} SKUs below reorder threshold
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-blue-700 font-semibold uppercase flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-blue-500" />
            <span>Top Revenue SKUs</span>
          </div>
          <div className="text-xs font-bold text-slate-900 mt-1.5 space-y-1">
            {branchPerf.topPerformingByRevenue.slice(0, 2).map((top) => (
              <div key={top.product.id} className="flex items-center justify-between text-[11px]">
                <span className="truncate max-w-[130px]">{top.product.name}</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatNaira(top.revenueGenerated)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Navigation Tabs (Master Catalog vs SKU Performance vs CSV Bulk Import vs Inter-Branch Transfers vs GRN Ledger vs Shrinkage Logs) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'catalog' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Master SKU Catalog ({filteredProducts.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('sku_performance')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'sku_performance'
              ? 'bg-[#0F172A] text-white shadow-xs'
              : 'bg-white text-slate-800 hover:bg-slate-100 border border-[#E2E8F0]'
          }`}
        >
          <TrendingUp className="w-4 h-4 text-emerald-500" />
          <span>SKU Performance &amp; Expiry Sub-Tab</span>
          {branchPerf.nearExpiryCount > 0 && (
            <span className="px-1.5 py-0.2 rounded bg-[#E11D48] text-white font-mono text-[10px] font-bold">
              {branchPerf.nearExpiryCount} EXP
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('csv_import')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'csv_import'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white text-emerald-800 hover:bg-emerald-50 border border-emerald-200'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>CSV Bulk Import &amp; Accounting Sync</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('transfers')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'transfers' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>Inter-Branch Transfers ({stockTransfers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('grn')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'grn' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          <span>Goods Received Notes / GRN ({purchaseOrders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('adjustments')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'adjustments' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Shrinkage &amp; Audit Trail ({stockAdjustments.length})</span>
        </button>
      </div>

      {/* SUB-TAB: BRANCH SKU PERFORMANCE & NEAR-EXPIRY KPIs */}
      {activeTab === 'sku_performance' && (
        <div className="space-y-5">
          {/* Branch Switcher Header inside SKU Performance */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Isolated Branch SKU Performance &amp; Near-Expiry Telemetry ({activeBranchId === 'all' ? 'All Branches' : activeBranch.name})
              </h2>
              <p className="text-xs text-slate-500">
                Real-time ranking of Top Performing SKUs by Revenue, Fastest Moving Units, Dead/Slow Stock, and Near-Expiry Batches (&lt;60 days)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setActiveBranchId(b.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    activeBranchId === b.id
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
                  }`}
                >
                  {b.name.split(' (')[0]}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setActiveBranchId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  activeBranchId === 'all'
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-slate-100'
                }`}
              >
                All Branches
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. Top Performing SKUs by Revenue */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  1. Top Performing SKUs by Revenue
                </h3>
                <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  TOTAL REVENUE GENERATED
                </span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {branchPerf.topPerformingByRevenue.map((row, idx) => (
                  <div key={row.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        #{idx + 1} {row.product.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {row.product.sku} • {row.unitsSold} units sold • Margin: {row.marginPercent}%
                      </div>
                    </div>
                    <div className="font-mono font-black text-slate-900 tabular-nums">
                      {formatNaira(row.revenueGenerated)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 2. Fastest Moving Units */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  2. Fastest Moving Units (Velocity)
                </h3>
                <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  UNITS SOLD
                </span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {branchPerf.fastestMovingByUnits.map((row, idx) => (
                  <div key={row.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        #{idx + 1} {row.product.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Branch Stock Remaining: {row.branchQty} {row.product.unit}
                      </div>
                    </div>
                    <div className="font-mono font-black text-blue-700 tabular-nums">
                      {row.unitsSold.toLocaleString()} {row.product.unit} sold
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Dead / Slow Stock */}
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  3. Dead / Slow Moving Stock
                </h3>
                <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                  CAPITAL TIED UP
                </span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {branchPerf.deadSlowStockSkus.map((row) => (
                  <div key={row.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{row.product.name}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Only {row.unitsSold} sold • {row.branchQty} in shelf stock
                      </div>
                    </div>
                    <div className="font-mono font-bold text-[#2563EB] tabular-nums">
                      {formatNaira(row.capitalTiedUp)} tied
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Near-Expiry Alert Count (< 60 Days) & Expired Batches */}
            <div className="bg-white rounded-xl border border-[#E11D48]/30 p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-[#E4E4E7]">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E11D48]">
                  4. Near-Expiry Alert Count (&lt;60 Days): {branchPerf.nearExpiryCount} Batches
                </h3>
                <button
                  type="button"
                  onClick={() => launchExpiryClearanceCampaign()}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer"
                >
                  Launch 15% Clearance Campaign
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {branchPerf.nearExpirySkus.map((row) => (
                  <div key={row.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{row.product.name}</div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Batch: {row.product.batchNumber || 'BATCH-01'} • Exp: {row.product.expiryDate}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                        row.isExpired
                          ? 'bg-rose-600 text-white'
                          : 'bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/25'
                      }`}
                    >
                      {row.isExpired ? 'EXPIRED - LOCKED' : `Expires in ${row.daysLeft}d`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: MASTER CATALOG TABLE */}
      {activeTab === 'catalog' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-0">
          {/* 1. Branch Filter Bar: [All Branches | Ikeja | Alaba | Uyo] */}
          <div className="p-3 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1.5 flex items-center gap-1 shrink-0">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                Branch Filter:
              </span>
              <button
                type="button"
                onClick={() => setActiveBranchId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                  activeBranchId === 'all'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                }`}
              >
                <span>🌐 All Branches</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${activeBranchId === 'all' ? 'bg-slate-700 text-slate-200' : 'bg-slate-100 text-slate-600'}`}>
                  {products.reduce((s, p) => s + p.stock, 0)}
                </span>
              </button>
              {branches.map((b) => {
                const isSelected = activeBranchId === b.id;
                const branchTotal = products.reduce((acc, p) => acc + (p.branchStock?.[b.id as 'ikeja' | 'alaba' | 'uyo'] ?? Math.round(p.stock * 0.25)), 0);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setActiveBranchId(b.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shrink-0 ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                    }`}
                  >
                    <span>📍 {b.name.split(' (')[0]}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono ${isSelected ? 'bg-blue-700 text-blue-100' : 'bg-slate-100 text-slate-600'}`}>
                      {branchTotal}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="text-xs text-slate-500">
              Active Context:{' '}
              <strong className="text-slate-800">
                {activeBranchId === 'all'
                  ? 'All Locations'
                  : `${activeBranch.name} • Manager: ${activeBranch.managerName || 'Assigned'}`}
              </strong>
            </div>
          </div>

          {/* 2. Filters & Search Bar */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="relative min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchBarRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, Product Name, Brand, Variant or Barcode (F2)..."
                  className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('all')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                    stockStatusFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('low')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                    stockStatusFilter === 'low' ? 'bg-[#E11D48] text-white' : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  Low Stock ({lowStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('out')}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition ${
                    stockStatusFilter === 'out' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Out of Stock ({products.filter((p) => p.stock === 0).length})
                </button>
              </div>
            </div>

            <div className="text-xs text-slate-500">
              Showing <strong className="text-slate-800">{filteredProducts.length}</strong> items
            </div>
          </div>

          {/* 3A. Mobile & Tablet Responsive SKU Cards (visible on < md screens) */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredProducts.map((prod) => {
              const bStock = prod.branchStock || {
                ikeja: Math.round(prod.stock * 0.45),
                alaba: Math.round(prod.stock * 0.38),
                uyo: Math.max(1, prod.stock - Math.round(prod.stock * 0.45) - Math.round(prod.stock * 0.38)),
              };
              const activeCount =
                activeBranchId === 'all'
                  ? prod.stock
                  : bStock[activeBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
              const isOut = activeCount === 0;
              const isLow = activeCount <= prod.reorderLevel && activeCount > 0;
              const marginHealth = calculateMarginHealth(prod.costPrice, prod.price, marginThreshold, 20);

              return (
                <div key={prod.id} className="p-4 space-y-3 bg-white">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          {prod.sku}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 truncate">{prod.barcode}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1 leading-snug">{prod.name}</h4>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                          {prod.category}
                        </span>
                        {prod.brand && (
                          <span className="text-[10px] font-bold text-slate-500">• {prod.brand}</span>
                        )}
                        {prod.variantMeta && (
                          <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                            {prod.variantMeta}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold font-mono tabular-nums ${
                        isOut
                          ? 'bg-rose-100 text-rose-700 border border-rose-200'
                          : isLow
                          ? 'bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/25'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {activeCount} {prod.unit}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Cost Price</div>
                      <div className="font-mono font-bold text-slate-700 tabular-nums">
                        {formatNaira(prod.costPrice)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Selling Price</div>
                      <div className="font-mono font-extrabold text-slate-900 tabular-nums">
                        {formatNaira(prod.price)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500 uppercase">Margin</div>
                      <div
                        className={`font-mono font-bold tabular-nums ${
                          marginHealth.status === 'critical'
                            ? 'text-rose-700'
                            : marginHealth.status === 'compressed'
                            ? 'text-[#2563EB]'
                            : 'text-emerald-700'
                        }`}
                      >
                        {marginHealth.marginPercent}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono text-slate-500">
                      IKJ:{bStock.ikeja} | ALB:{bStock.alaba} | UYO:{bStock.uyo}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPrintLabelModalProduct(prod)}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Label</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEditProduct(prod)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProduct(prod.id)}
                        className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 cursor-pointer"
                        title="Delete SKU"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3B. Desktop Products Table (visible on md+ screens) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">SKU / Barcode</th>
                  <th className="py-3 px-4">Product Name & Variant</th>
                  <th className="py-3 px-4">Category & Brand</th>
                  <th className="py-3 px-4 text-right">Cost Price (₦)</th>
                  <th className="py-3 px-4 text-right">Selling Price (₦)</th>
                  <th className="py-3 px-4 text-center">Margin Health</th>
                  <th className="py-3 px-4 text-center">Stock at Active Branch</th>
                  <th className="py-3 px-4 text-center">Total Across All Branches</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((prod) => {
                  const bStock = prod.branchStock || {
                    ikeja: Math.round(prod.stock * 0.45),
                    alaba: Math.round(prod.stock * 0.38),
                    uyo: Math.max(1, prod.stock - Math.round(prod.stock * 0.45) - Math.round(prod.stock * 0.38)),
                  };
                  const activeCount =
                    activeBranchId === 'all'
                      ? prod.stock
                      : bStock[activeBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
                  const totalCount =
                    (bStock.ikeja ?? 0) + (bStock.alaba ?? 0) + (bStock.uyo ?? 0) || prod.stock;
                  const isOut = activeCount === 0;
                  const isLow = activeCount <= prod.reorderLevel && activeCount > 0;
                  const marginHealth = calculateMarginHealth(prod.costPrice, prod.price, marginThreshold, 20);

                  return (
                    <tr key={prod.id} className="hover:bg-slate-50 transition">
                      {/* 1. SKU & 1-Click Auto-Generate Barcode */}
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-slate-900">{prod.sku}</div>
                        <div className="text-[10px] text-slate-500">{prod.barcode || 'No Barcode'}</div>
                        <button
                          type="button"
                          onClick={() => {
                            const newEan = generateStoreEan13Barcode({
                              storePrefix: 204,
                              branchId: activeBranchId,
                            });
                            updateProduct(prod.id, { barcode: newEan });
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-sans font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                          title="Auto-Generate valid 13-digit EAN-13 Store Barcode (200-299 prefix + Modulo-10 Checksum)"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          <span>Auto-Generate Barcode</span>
                        </button>
                      </td>

                      {/* 2. Product Name, Batch/Expiry & Serial Badges */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {(() => {
                            const img = getProductDisplayImageUrl(prod);
                            return img ? (
                              <img
                                src={img}
                                alt={prod.name}
                                className="w-9 h-9 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-lg bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-slate-400 shrink-0">
                                <Package className="w-4 h-4" />
                              </div>
                            );
                          })()}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 truncate">{prod.name}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          {prod.variantMeta && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                              {prod.variantMeta}
                            </span>
                          )}
                          {prod.batchNumber && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {prod.batchNumber}
                            </span>
                          )}
                          {prod.requiresSerialTracking && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-[#09090B] text-[#10B981] border border-[#09090B]">
                              [ {(prod.deviceUnits || []).filter((u) => u.status === 'available').length} SERIALS TRACKED ]
                            </span>
                          )}
                          {isProductExpired(prod.expiryDate) ? (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-rose-600 text-white">
                              EXPIRED - LOCKED ({prod.expiryDate})
                            </span>
                          ) : isProductNearExpiry(prod.expiryDate, 60) ? (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/25">
                              NEAR EXPIRY: {prod.expiryDate} ({getDaysUntilExpiry(prod.expiryDate)}d)
                            </span>
                          ) : prod.expiryDate ? (
                            <span className="text-[10px] font-mono text-slate-400">
                              Exp: {prod.expiryDate}
                            </span>
                          ) : null}
                          </div>
                        </div>
                      </div>
                    </td>

                      {/* 3. Category & Brand */}
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium border border-slate-200">
                            {prod.category}
                          </span>
                          {prod.brand && (
                            <span className="text-[10px] font-bold text-slate-500">Brand: {prod.brand}</span>
                          )}
                        </div>
                      </td>

                      {/* 4. Cost Price (₦) */}
                      <td className="py-3 px-4 text-right font-medium text-slate-600 font-mono tabular-nums">
                        <div>{formatNaira(prod.costPrice)}</div>
                        {prod.previousCostPrice && prod.previousCostPrice < prod.costPrice && (
                          <div className="text-[10px] text-rose-600 font-semibold">
                            ↑ from {formatNaira(prod.previousCostPrice)}
                          </div>
                        )}
                      </td>

                      {/* 5. Selling Price (₦) */}
                      <td className="py-3 px-4 text-right font-bold text-slate-900 font-mono tabular-nums">
                        {formatNaira(prod.price)}
                      </td>

                      {/* 5B. Margin Health Badge (Module 8 Agent 2) */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black font-mono tabular-nums border ${
                              marginHealth.status === 'critical'
                                ? 'bg-rose-100 text-rose-700 border-rose-300'
                                : marginHealth.status === 'compressed'
                                ? 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/30'
                                : 'bg-emerald-100 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {marginHealth.status === 'critical'
                              ? `⚠️ Critical (${marginHealth.marginPercent}%)`
                              : marginHealth.status === 'compressed'
                              ? `⚠️ Tight (${marginHealth.marginPercent}%)`
                              : `Healthy (${marginHealth.marginPercent}%)`}
                          </span>
                          {marginHealth.isBelowThreshold && (
                            <button
                              type="button"
                              onClick={() => updateShelfPriceOneClick(prod.id, marginHealth.recommendedRetailPrice)}
                              className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-zinc-800 text-white text-[10px] font-bold transition shadow-xs cursor-pointer font-mono tabular-nums"
                              title="One-Click Update Shelf Price across all POS counters"
                            >
                              Update → {formatNaira(marginHealth.recommendedRetailPrice)}
                            </button>
                          )}
                        </div>
                      </td>

                      {/* 6. Stock at Active Branch */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-col items-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
                              isOut
                                ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                : isLow
                                ? 'bg-[#E11D48]/10 text-[#E11D48] border border-[#E11D48]/25'
                                : 'bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25'
                            }`}
                          >
                            {activeCount} {prod.unit}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5">
                            {activeBranchId === 'all' ? 'Active Store' : activeBranch.name.split(' (')[0]}
                          </span>
                        </div>
                      </td>

                      {/* 7. Total Across All Branches */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex flex-col items-center">
                          <span className="text-xs font-black text-slate-900 font-mono tabular-nums">
                            {totalCount} {prod.unit}
                          </span>
                          <span className="text-[10px] text-slate-400 mt-0.5 font-mono">
                            IKJ:{bStock.ikeja} | ALB:{bStock.alaba} | UYO:{bStock.uyo}
                          </span>
                        </div>
                      </td>

                      {/* 8. Status */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            isOut
                              ? 'bg-[#E11D48]/10 text-[#E11D48]'
                              : isLow
                              ? 'bg-[#E11D48]/10 text-[#E11D48]'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isOut ? 'Depleted' : isLow ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPrintLabelModalProduct(prod)}
                            className="p-1.5 hover:bg-emerald-50 text-emerald-600 hover:text-emerald-800 rounded transition border border-emerald-200 cursor-pointer"
                            title="Print Barcode Label (58mm / 80mm Shelf Sticker)"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferForm({
                                productId: prod.id,
                                fromBranchId: 'alaba',
                                toBranchId:
                                  activeBranchId !== 'all' && activeBranchId !== 'alaba'
                                    ? activeBranchId
                                    : 'ikeja',
                                quantity: Math.min(5, bStock.alaba || 1),
                                requestedBy: 'Blessing Okon (Store Manager)',
                                notes: `Stock replenishment of ${prod.name} to active branch`,
                              });
                              setTransferModalOpen(true);
                            }}
                            className="p-1.5 hover:bg-indigo-50 text-indigo-600 hover:text-indigo-800 rounded transition border border-indigo-200 cursor-pointer"
                            title="Initiate Inter-Branch Transfer"
                          >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditProduct(prod)}
                            className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded transition border border-slate-200 cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteProduct(prod.id)}
                            className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition border border-slate-200 cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: CSV BULK IMPORT & ACCOUNTING SYNC WORKSPACE */}
      {activeTab === 'csv_import' && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-600 text-white">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold">
                  CSV Bulk-Import & Accounting Stock Synchronization
                </h3>
                <p className="text-xs text-slate-300">
                  Import product catalogs and sync branch stock quantities from QuickBooks, Sage, Zoho, Excel, or Google Sheets
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCatalogCSV}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export Current Catalog (.CSV)</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkImportModalOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Open Fullscreen CSV Wizard</span>
              </button>
            </div>
          </div>

          {(() => {
            const inlineParsed = parseBulkProductCSV(inlineCsvText);
            return (
              <div className="p-4 sm:p-6 space-y-5">
                {/* 1-Click Accounting & Industry Presets */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      1. Load Accounting or Industry Spreadsheet Template:
                    </span>
                    <span className="text-[11px] font-mono text-slate-500">
                      Supports Comma (,), Tab (\t), and Semicolon (;) delimiters
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {Object.values(ACCOUNTING_CSV_PRESETS).map((preset) => {
                      const active = inlinePresetKey === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setInlinePresetKey(preset.id);
                            setInlineCsvText(preset.content);
                          }}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                            active
                              ? 'bg-[#0F172A] text-white border-[#0F172A] shadow-xs'
                              : 'bg-[#F8FAFC] text-slate-800 border-[#E2E8F0] hover:bg-slate-100'
                          }`}
                        >
                          <div className="text-xs font-bold">{preset.label}</div>
                          <div
                            className={`text-[10px] mt-1 line-clamp-2 ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {preset.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Target Branch & Duplicate SKU Conflict Rules */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      2. Target Branch Stock Allocation
                    </label>
                    <select
                      value={inlineTargetBranch}
                      onChange={(e) => setInlineTargetBranch(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg font-semibold text-slate-900"
                    >
                      <option value="all">🌐 All Branches (Proportional Split)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          📍 {b.name} (Mgr: {b.managerName || 'Assigned'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      3. Duplicate SKU Conflict Handling
                    </label>
                    <select
                      value={inlineDuplicateMode}
                      onChange={(e) => setInlineDuplicateMode(e.target.value as DuplicateSkuMode)}
                      className="w-full px-3 py-2 bg-white border border-[#E2E8F0] rounded-lg font-semibold text-slate-900"
                    >
                      <option value="update_stock">Add Imported Stock to Existing SKU + Update Prices</option>
                      <option value="overwrite">Overwrite Existing SKU Stock & Prices</option>
                      <option value="skip">Skip Existing SKUs (Create New Only)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      4. Upload Local .CSV / .TSV File
                    </label>
                    <label className="w-full px-3 py-2 bg-white hover:bg-blue-50 border border-dashed border-blue-400 rounded-lg font-bold text-blue-700 flex items-center justify-center gap-2 cursor-pointer transition">
                      <Upload className="w-4 h-4" />
                      <span>Choose Spreadsheet File (.csv / .tsv)</span>
                      <input
                        type="file"
                        accept=".csv,.tsv,.txt,text/csv"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            const content = ev.target?.result as string;
                            if (content) setInlineCsvText(content);
                          };
                          reader.readAsText(file);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Editable Spreadsheet Textarea & Live Telemetry */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700">
                        Spreadsheet / Accounting CSV Content (Editable):
                      </label>
                      <button
                        type="button"
                        onClick={() => setInlineCsvText('')}
                        className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                    <textarea
                      rows={9}
                      value={inlineCsvText}
                      onChange={(e) => setInlineCsvText(e.target.value)}
                      placeholder="Paste CSV or Excel rows here..."
                      className="w-full p-3 font-mono text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="lg:col-span-7 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Valid SKUs</div>
                        <div className="text-lg font-black text-emerald-700 font-mono tabular-nums">
                          {inlineParsed.validCount} / {inlineParsed.totalRows}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Total Units</div>
                        <div className="text-lg font-black text-slate-900 font-mono tabular-nums">
                          {inlineParsed.products.reduce((s, p) => s + (p.isValid ? p.stock : 0), 0)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Import Cost</div>
                        <div className="text-sm font-black text-slate-900 font-mono tabular-nums">
                          {formatNaira(inlineParsed.totalCostValuation)}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Est. Retail</div>
                        <div className="text-sm font-black text-blue-700 font-mono tabular-nums">
                          {formatNaira(inlineParsed.totalRetailValuation)}
                        </div>
                      </div>
                    </div>

                    <div className="border border-[#E2E8F0] rounded-xl overflow-hidden">
                      <div className="max-h-52 overflow-x-auto overflow-y-auto text-xs">
                        <table className="w-full text-left">
                          <thead className="bg-slate-100 text-[10px] uppercase text-slate-600 sticky top-0 border-b border-[#E2E8F0]">
                            <tr>
                              <th className="px-3 py-2">SKU</th>
                              <th className="px-3 py-2">Product Name</th>
                              <th className="px-3 py-2">Category</th>
                              <th className="px-3 py-2 text-right">Cost</th>
                              <th className="px-3 py-2 text-right">Selling</th>
                              <th className="px-3 py-2 text-center">Qty</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {inlineParsed.products.map((item, idx) => (
                              <tr key={idx} className={item.isValid ? 'hover:bg-slate-50' : 'bg-rose-50'}>
                                <td className="px-3 py-1.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                                  {item.sku}
                                </td>
                                <td className="px-3 py-1.5 font-semibold text-slate-900 truncate max-w-[180px]">
                                  {item.name}
                                </td>
                                <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap">{item.category}</td>
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums whitespace-nowrap">
                                  {formatNaira(item.costPrice)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-mono font-bold text-blue-700 tabular-nums whitespace-nowrap">
                                  {formatNaira(item.sellingPrice)}
                                </td>
                                <td className="px-3 py-1.5 text-center font-mono font-bold tabular-nums whitespace-nowrap">
                                  {item.stock}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3">
                      <button
                        type="button"
                        disabled={inlineParsed.validCount === 0}
                        onClick={() => {
                          const validItems: Omit<Product, 'id'>[] = inlineParsed.products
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

                          handleBulkImport(validItems, {
                            duplicateMode: inlineDuplicateMode,
                            targetBranchId: inlineTargetBranch,
                          });
                          setActiveTab('catalog');
                        }}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer transition"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          Import & Sync {inlineParsed.validCount} SKUs into Catalog
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB: INTER-BRANCH STOCK TRANSFERS */}
      {activeTab === 'transfers' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-0">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                <span>Inter-Branch Stock Transfers & Waybill Log</span>
              </h3>
              <p className="text-xs text-slate-500">
                Audit movements between wholesale depot (Alaba) and retail store counters (Ikeja & Uyo)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTransferForm((prev) => ({
                  ...prev,
                  productId: products[0]?.id || '',
                  quantity: 5,
                }));
                setTransferModalOpen(true);
              }}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Initiate Stock Transfer</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Transfer Number</th>
                  <th className="py-3 px-4">Product & SKU</th>
                  <th className="py-3 px-4">Origin Branch</th>
                  <th className="py-3 px-4">Destination Branch</th>
                  <th className="py-3 px-4 text-center">Quantity</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Authorized By</th>
                  <th className="py-3 px-4">Timestamp & Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockTransfers.map((trf) => {
                  const fromBranch = branches.find((b) => b.id === trf.fromBranchId);
                  const toBranch = branches.find((b) => b.id === trf.toBranchId);

                  return (
                    <tr key={trf.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{trf.transferNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{trf.productName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{trf.sku}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-medium border border-slate-200">
                          <span>📍</span>
                          <span>{fromBranch?.name.split(' (')[0] || trf.fromBranchId}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-semibold border border-indigo-200">
                          <span>📍</span>
                          <span>{toBranch?.name.split(' (')[0] || trf.toBranchId}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-black text-slate-900 tabular-nums">
                        {trf.quantity} units
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 ${
                            trf.status === 'completed'
                              ? 'bg-emerald-100 text-emerald-800'
                              : trf.status === 'in_transit'
                              ? 'bg-[#2563EB]/10 text-[#2563EB] animate-pulse'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{trf.status === 'completed' ? 'Received & Restocked' : 'In Transit'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{trf.requestedBy}</div>
                        {trf.approvedBy && (
                          <div className="text-[10px] text-slate-400">Approved: {trf.approvedBy}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[11px] text-slate-500 font-mono">
                          {new Date(trf.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} •{' '}
                          {new Date(trf.timestamp).toLocaleDateString()}
                        </div>
                        {trf.notes && <div className="text-[10px] text-slate-500 mt-0.5 italic">{trf.notes}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: GOODS RECEIVED NOTES (GRN) */}
      {activeTab === 'grn' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
              Procurement & Distributor Restock Orders (GRN)
            </h3>
            <button
              type="button"
              onClick={() => setGrnModalOpen(true)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5"
            >
              <Truck className="w-4 h-4" />
              <span>Record New Delivery</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">GRN Number</th>
                  <th className="py-3 px-4">Supplier Distributor</th>
                  <th className="py-3 px-4">Items Received</th>
                  <th className="py-3 px-4 text-right">Total Invoice (₦)</th>
                  <th className="py-3 px-4 text-right">Amount Paid (₦)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4">Received By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{po.grnNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{po.supplierName}</div>
                      <div className="text-[10px] text-slate-400">Ref: {po.invoiceNumber}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-0.5">
                        {po.items.map((it, idx) => (
                          <div key={idx} className="text-[11px] text-slate-700">
                            • {it.quantityReceived}x {it.productName}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums">
                      {formatNaira(po.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-700 tabular-nums">
                      {formatNaira(po.amountPaid)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          po.paymentStatus === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : po.paymentStatus === 'partial'
                            ? 'bg-[#2563EB]/10 text-[#2563EB]'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {po.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-[11px]">{po.receivedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SHRINKAGE & AUDIT ADJUSTMENT LOGS */}
      {activeTab === 'adjustments' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">
              Audit Adjustments & Shrinkage Records
            </h3>
            <button
              type="button"
              onClick={() => setAdjustmentModalOpen(true)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Log Stock Correction</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4 text-center">Adjustment Qty</th>
                  <th className="py-3 px-4 text-center">Stock Change</th>
                  <th className="py-3 px-4">Reason Code</th>
                  <th className="py-3 px-4">Auditor Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockAdjustments.map((adj) => (
                  <tr key={adj.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {new Date(adj.timestamp).toLocaleString('en-NG')}
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{adj.productName}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`font-mono font-bold tabular-nums px-2 py-0.5 rounded text-xs ${
                          adj.quantityAdjusted < 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {adj.quantityAdjusted > 0 ? `+${adj.quantityAdjusted}` : adj.quantityAdjusted}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[11px] text-slate-600">
                      {adj.previousStock} → {adj.newStock}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px]">
                        {adj.reason}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-[11px]">{adj.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RIGHT-HAND SLIDE-OVER DRAWER: ADD / EDIT PRODUCT SKU */}
      {productModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Inventory SKU' : 'Create New Inventory SKU'}
          data-testid="inventory-sku-drawer"
          className="fixed inset-0 z-50 flex justify-end bg-[#09090B]/45 backdrop-blur-[2px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProductModalOpen(false);
          }}
        >
          <aside className="bg-white w-full max-w-md h-full border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-white border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  INVENTORY CATALOG
                </span>
                <h3 className="font-bold text-base tracking-tight text-[#09090B]">
                  {editingProduct ? 'Edit Inventory SKU' : 'Create New Inventory SKU'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close SKU drawer"
                onClick={() => setProductModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              {/* Product Image Upload with Client-Side Compression & Storage */}
              <ProductImageUpload
                value={productForm.imageUrl}
                skuCode={productForm.sku}
                category={productForm.category}
                onChange={(url) => setProductForm({ ...productForm, imageUrl: url })}
              />

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Product Description / Title *</label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  placeholder="e.g. Milo Chocolate Refill 500g"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-semibold text-slate-700">SKU Code (Code-128)</label>
                    <button
                      type="button"
                      onClick={() => {
                        const code128 = generateVerticalCode128({
                          vertical: businessVertical,
                          productName: productForm.name,
                          category: productForm.category,
                        });
                        setProductForm({ ...productForm, sku: code128 });
                      }}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer flex items-center gap-0.5"
                      title="Generate high-density Code-128 alphanumeric SKU based on vertical"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Auto Code-128</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="e.g. BTQ-NVY-XL-084 or PHM-AMX-500"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Barcode (EAN-13 / Code-128)</label>
                    <button
                      type="button"
                      onClick={() => {
                        const newEan = generateStoreEan13Barcode({
                          storePrefix: 204,
                          branchId: activeBranchId,
                        });
                        setProductForm({ ...productForm, barcode: newEan });
                      }}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-bold hover:underline cursor-pointer flex items-center gap-0.5"
                      title="Generate 13-digit store EAN-13 barcode (200–299 internal prefix + Modulo-10 Checksum)"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Auto-Generate Barcode</span>
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={productForm.barcode}
                      onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                      placeholder="2040112345674"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setCameraScannerOpen(true)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition shadow-2xs"
                      title="Scan manufacturer packaging barcode with device camera"
                    >
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      <span>Scan</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sku-category-select"
                    className="block font-semibold text-[#09090B] mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="sku-category-select"
                    value={productForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const autoTrack = shouldSuggestSerialTracking(nextCat);
                      setProductForm({
                        ...productForm,
                        category: nextCat,
                        requiresSerialTracking: autoTrack ? true : productForm.requiresSerialTracking,
                      });
                    }}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white text-[#09090B]"
                  >
                    <option value="Food & Grains">Food &amp; Grains</option>
                    <option value="Dairy & Beverages">Dairy &amp; Beverages</option>
                    <option value="Toiletries & Household">Toiletries &amp; Household</option>
                    <option value="Drinks & Alcohol">Drinks &amp; Alcohol</option>
                    <option value="Snacks & Confectionery">Snacks &amp; Confectionery</option>
                    <option value="Baby & Mothercare">Baby &amp; Mothercare</option>
                    <option value="Phones">Phones</option>
                    <option value="Gadgets">Gadgets</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Accessories">Accessories</option>
                    <option value="Pharmacy">Pharmacy</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Assigned Supplier</label>
                  <select
                    value={productForm.supplier}
                    onChange={(e) => setProductForm({ ...productForm, supplier: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white text-[#09090B]"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Cost Price (₦)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">POS Retail Price (₦)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Stock Count</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.stock}
                    onChange={(e) => setProductForm({ ...productForm, stock: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Reorder Alert At</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.reorderLevel}
                    onChange={(e) => setProductForm({ ...productForm, reorderLevel: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={productForm.expiryDate}
                    onChange={(e) => setProductForm({ ...productForm, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {/* VAT Category + Storefront Sync */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">VAT Category</label>
                  <select
                    value={productForm.vatCategory}
                    onChange={(e) => setProductForm({ ...productForm, vatCategory: e.target.value as any })}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white font-mono"
                  >
                    <option value="standard_7_5">standard_7_5 (7.5%)</option>
                    <option value="zero_rated">zero_rated (0%)</option>
                    <option value="exempt">exempt (VAT Exempt)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">Storefront Price (Optional)</label>
                  <input
                    type="number"
                    min="0"
                    value={productForm.storefrontPrice}
                    onChange={(e) => setProductForm({ ...productForm, storefrontPrice: e.target.value })}
                    placeholder="Defaults to POS Price"
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Phones, Gadgets & Accessories: IMEI & Serial Number Tracking */}
              <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.requiresSerialTracking}
                    onChange={(e) =>
                      setProductForm({ ...productForm, requiresSerialTracking: e.target.checked })
                    }
                    className="mt-0.5 rounded border-zinc-300 text-[#2563EB] cursor-pointer"
                  />
                  <div>
                    <span className="font-bold text-[#09090B] block">
                      Track IMEI / Serial Numbers (Phones, Gadgets &amp; Accessories)
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Requires per-unit IMEI or Serial selection at POS checkout &amp; prints on Thermal, PDF &amp; WhatsApp receipts.
                    </span>
                  </div>
                </label>

                {productForm.requiresSerialTracking && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="sku-imei-units-input"
                        className="font-mono text-[10px] font-bold uppercase text-zinc-600"
                      >
                        AVAILABLE IMEI / SERIAL UNITS (COMMA OR LINE SEPARATED)
                      </label>
                      <span className="font-mono text-[10px] font-bold text-[#10B981]">
                        {parseDeviceUnitsFromText(productForm.deviceUnitsText, productForm.sku || 'SKU').length} UNIT(S) PARSED
                      </span>
                    </div>
                    <textarea
                      id="sku-imei-units-input"
                      rows={3}
                      value={productForm.deviceUnitsText}
                      onChange={(e) =>
                        setProductForm({ ...productForm, deviceUnitsText: e.target.value })
                      }
                      placeholder="354829104829101|F2LZN981Q6L, 354829104829102|F2LZN982Q6L"
                      className="w-full px-3 py-2 bg-white border border-[#E4E4E7] rounded-xl font-mono text-[11px] text-[#09090B] focus:border-[#2563EB] focus:outline-none"
                    />
                    <p className="text-[10px] text-zinc-500">
                      Tip: Scan or paste IMEI, Serial Number, or <span className="font-mono text-[#09090B]">IMEI|SerialNumber</span> pairs.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 border border-[#E4E4E7] rounded-xl text-zinc-700 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl font-bold transition cursor-pointer tactile-btn-shadow"
                >
                  Save Product SKU
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* MODAL 2: GOODS RECEIVED NOTE (GRN RESTOCK — FULL MANUAL INPUT) */}
      <ManualGrnModal
        isOpen={grnModalOpen}
        onClose={() => setGrnModalOpen(false)}
        suppliers={suppliers}
        products={products}
        onSubmitGrn={(grnPayload) => {
          restockViaGRN(grnPayload);
          setCsvImportFeedback(
            `GRN Restock logged from ${grnPayload.supplierName} (${grnPayload.items.length} line item(s)) & synced to Mbite Storefront.`
          );
          setTimeout(() => setCsvImportFeedback(null), 6000);
        }}
      />

      {/* MODAL 3: STOCK ADJUSTMENT & SHRINKAGE */}
      {adjustmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-[#10B981]" />
                <h3 className="font-bold text-sm">Stock Adjustment & Shrinkage Audit</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdjustmentModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustment} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Item to Adjust *</label>
                <select
                  value={adjForm.productId}
                  onChange={(e) => setAdjForm({ ...adjForm, productId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Current: {p.stock})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Quantity Delta (+/-)</label>
                  <input
                    type="number"
                    required
                    value={adjForm.quantityAdjusted}
                    onChange={(e) => setAdjForm({ ...adjForm, quantityAdjusted: parseInt(e.target.value) || 0 })}
                    placeholder="-1 for loss, +5 for count find"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono font-bold tabular-nums"
                  />
                  <span className="text-[10px] text-slate-400">Use negative for loss/damage</span>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Audit Reason Code</label>
                  <select
                    value={adjForm.reason}
                    onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="Damaged Goods">Damaged Goods</option>
                    <option value="Expired Stock">Expired Stock</option>
                    <option value="Staff Shortage">Staff Shortage / Theft</option>
                    <option value="Inventory Count Correction">Count Correction</option>
                    <option value="Supplier Return">Supplier Return</option>
                    <option value="Customer Return">Customer Return</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Auditor Notes</label>
                <textarea
                  rows={2}
                  value={adjForm.notes}
                  onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })}
                  placeholder="Detail circumstances or inspection report..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAdjustmentModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold shadow-xs transition"
                >
                  Post Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INTER-BRANCH STOCK TRANSFER MODAL */}
      {transferModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Inter-Branch Stock Transfer</h3>
                  <p className="text-xs text-slate-500">Move goods between depot and retail branches with instant audit</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransfer} className="space-y-4 text-xs">
              {/* Product Selection */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Select Product to Move *</label>
                <select
                  value={transferForm.productId}
                  onChange={(e) => setTransferForm({ ...transferForm, productId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  required
                >
                  {products.map((p) => {
                    const b = p.branchStock || { ikeja: 0, alaba: 0, uyo: 0 };
                    return (
                      <option key={p.id} value={p.id}>
                        {p.name} (Alaba: {b.alaba} | Ikeja: {b.ikeja} | Uyo: {b.uyo})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Origin and Destination Branches */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">From Origin Branch *</label>
                  <select
                    value={transferForm.fromBranchId}
                    onChange={(e) => setTransferForm({ ...transferForm, fromBranchId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                    required
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">To Destination Branch *</label>
                  <select
                    value={transferForm.toBranchId}
                    onChange={(e) => setTransferForm({ ...transferForm, toBranchId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                    required
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quantity to Move & Source Stock Warning */}
              {(() => {
                const selectedProd = products.find((p) => p.id === transferForm.productId);
                const sourceStock =
                  selectedProd?.branchStock?.[transferForm.fromBranchId as 'ikeja' | 'alaba' | 'uyo'] ??
                  selectedProd?.stock ??
                  0;
                const isOverStock = transferForm.quantity > sourceStock;

                return (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-semibold text-slate-700">Quantity to Transfer *</label>
                      <span className={`text-[11px] font-mono font-bold ${sourceStock > 0 ? 'text-slate-600' : 'text-rose-600'}`}>
                        Available at origin: {sourceStock} {selectedProd?.unit || 'units'}
                      </span>
                    </div>
                    <input
                      type="number"
                      min="1"
                      max={sourceStock || 1}
                      required
                      value={transferForm.quantity}
                      onChange={(e) => setTransferForm({ ...transferForm, quantity: parseInt(e.target.value) || 1 })}
                      className={`w-full px-3 py-2 border rounded-lg text-xs font-mono font-bold tabular-nums ${
                        isOverStock ? 'border-rose-500 bg-rose-50' : 'border-slate-300'
                      }`}
                    />
                    {isOverStock && (
                      <p className="text-[10px] text-rose-600 font-medium mt-1">
                        Cannot exceed available stock at origin branch ({sourceStock} units).
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Requested By & Transfer Notes */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Authorized Logistics Manager / Staff</label>
                <input
                  type="text"
                  required
                  value={transferForm.requestedBy}
                  onChange={(e) => setTransferForm({ ...transferForm, requestedBy: e.target.value })}
                  placeholder="Staff name authorizing release..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Transfer Notes / Waybill #</label>
                <textarea
                  rows={2}
                  value={transferForm.notes}
                  onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
                  placeholder="e.g. Dispatched via van for weekend retail surge, Waybill #..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Confirm & Dispatch Transfer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agent 4: Voice-Powered Stock Intake Modal */}
      <VoiceStockIntakeModal
        isOpen={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
      />

      {/* Module 11: Barcode Camera Scanner Modal (for onboarding SKU) */}
      <CameraBarcodeScannerModal
        isOpen={cameraScannerOpen}
        onClose={() => setCameraScannerOpen(false)}
        onScan={(scannedCode) => {
          setProductForm((prev) => ({ ...prev, barcode: scannedCode }));
          playScannerBeep('success');
          setCameraScannerOpen(false);
        }}
        sampleProducts={products}
        title="Scan Manufacturer Packaging Barcode"
      />

      {/* Module 11: Barcode Label Studio & Price Tag Sticker Generator Modal */}
      <PrintBarcodeLabelModal
        isOpen={barcodeStudioOpen || !!printLabelModalProduct}
        onClose={() => {
          setBarcodeStudioOpen(false);
          setPrintLabelModalProduct(null);
        }}
        product={printLabelModalProduct}
        allProducts={filteredProducts}
        storeName={
          activeBranchId === 'all'
            ? 'PAYSYNC RETAIL & HOSPITALITY - HQ'
            : activeBranch.name.toUpperCase()
        }
        activeBranchId={activeBranchId}
        activeVertical={businessVertical}
        onAutoAssignBarcode={(productId, newBarcode, newSku) => {
          const target = products.find((p) => p.id === productId);
          if (target) {
            updateProduct(target.id, {
              barcode: newBarcode,
              sku: newSku || target.sku,
            });
          }
        }}
      />

      {/* Module 11: Bulk CSV / Excel Spreadsheet SKU Importer */}
      <BulkCSVImportModal
        isOpen={bulkImportModalOpen}
        onClose={() => setBulkImportModalOpen(false)}
        onImport={handleBulkImport}
        branches={branches}
        activeBranchId={activeBranchId}
        existingProducts={products}
      />

      {/* Brand & Category Manager Drawer */}
      {brandCategoryDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="bg-white w-full max-w-md h-full border-l border-[#E2E8F0] p-6 flex flex-col justify-between overflow-y-auto shadow-2xl">
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Brand &amp; Category Manager Drawer
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tables: <code className="font-mono">product_categories</code> &amp;{' '}
                    <code className="font-mono">brand_types</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBrandCategoryDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Create Custom Product Category */}
              <div className="space-y-2.5">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Product Categories ({customCategories.length})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="e.g. Clinical Diagnostics or Bridal Silk"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newCategoryName.trim()) {
                        addCustomCategory(newCategoryName.trim());
                        setNewCategoryName('');
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Category
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {customCategories.map((cat) => (
                    <span
                      key={cat}
                      className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-slate-800 font-semibold"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>

              {/* Create Custom Brand Type */}
              <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0]">
                <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Brand Types ({customBrands.length})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="e.g. Samsung Nigeria or Emzor Pharma"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (newBrandName.trim()) {
                        addCustomBrand(newBrandName.trim());
                        setNewBrandName('');
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Brand
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {customBrands.map((br) => (
                    <span
                      key={br}
                      className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-slate-800 font-semibold"
                    >
                      {br}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] flex justify-end">
              <button
                type="button"
                onClick={() => setBrandCategoryDrawerOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
