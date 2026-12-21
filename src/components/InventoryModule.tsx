import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import { Product, StockAdjustment } from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';
import { formatCloudSyncBadgeState } from '../services/inventoryRepository';
import {
  Package,
  Plus,
  Search,
  AlertTriangle,
  FileCheck,
  Truck,
  RotateCcw,
  X,
  Edit2,
  Trash2,
  Layers,
  ArrowLeftRight,
  MapPin,
  CheckCircle2,
  Mic,
  Upload,
  Printer,
  Camera,
  Sparkles,
  Download,
  FileSpreadsheet,
  Lock,
  Store,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  ArrowUpRight,
  Cloud,
  CloudOff,
  RefreshCw,
  ScanLine,
} from 'lucide-react';
import { applyBarcodeScanToSkuForm } from '../utils/scannerInputGuard';
import { resolveMbiteStorefrontUrl } from '../utils/ecosystemLinksLogic';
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
  exportCatalogToCSV,
  BulkImportOptions,
  DuplicateSkuMode,
} from '../utils/barcodeLogic';
import {
  isProductExpired,
  isProductNearExpiry,
  getDaysUntilExpiry,
} from '../utils/multiVerticalLogic';
import {
  detectBarcodeSymbology,
  useUniversalScanner,
} from '../services/barcodeScannerEngine';
import {
  generateStoreEan13Barcode,
  generateVerticalCode128,
  LABEL_PAPER_PRESETS,
} from '../utils/barcodeGenerator';
import {
  formatHardwareTimestamp,
  formatScannerModeLabel,
  useScopedHardwareProfile,
} from '../utils/hardwareProfileLogic';
import { evaluateSkuCapacityGuard } from '../utils/liteTierAndStorefrontLogic';
import {
  formatDualPackStock,
  getEffectiveBaseUnitLabel,
  getEffectiveBulkConfig,
  isSerialNumberVertical,
} from '../utils/wholesaleDistributionLogic';
import { AutomatedExpiryNotificationPanel } from './AutomatedExpiryNotificationPanel';
import {
  computeInventorySummaryMetrics,
  filterInventoryProducts,
  InventoryStatusFilter,
} from '../utils/inventorySummaryLogic';
import { getDefaultMinAgeForCountry } from '../utils/globalCommercialLogic';
import { normalizePharmacyProductCategory } from '../utils/posRewardsAndPromosLogic';
import { useIsMobilePhone } from '../utils/deviceScannerLogic';

export const InventoryModule: React.FC = () => {
  const isMobilePhone = useIsMobilePhone();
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
    navigateTo,
    customCategories,
    customBrands,
    addCustomCategory,
    addCustomBrand,
    subscription,
    currentUser,
    expiryThresholdDays,
    formatAmount,
    activeCurrencyCode,
    activeGlobalCountry,
    writeOffDamagedStock,
    activeBusiness,
    bankAccounts,
    cloudSyncState,
    triggerCloudSyncNow,
    activeBusinessId,
    isOffline,
  } = useMbiteCore();

  const [cloudRefreshing, setCloudRefreshing] = useState(false);

  const externalStorefrontUrl = useMemo(() => {
    const primaryBank =
      bankAccounts.find((b) => b.branchId === activeBranchId && b.isDefaultForTransfers && b.active) ||
      bankAccounts.find((b) => b.isDefaultForTransfers && b.active) ||
      bankAccounts.find((b) => b.active);
    return resolveMbiteStorefrontUrl({
      includeSso: Boolean(activeBusiness),
      ssoMerchant: activeBusiness
        ? {
            businessName: activeBusiness.tradingName || activeBusiness.name,
            bankName: primaryBank?.bankName,
            accountNumber: primaryBank?.accountNumber,
            accountName: primaryBank?.accountName,
            email: activeBusiness.primaryEmail || currentUser?.email,
            phone: activeBusiness.primaryPhone || currentUser?.phone,
            countryCode: activeGlobalCountry?.iso2,
            currencyCode: activeCurrencyCode,
          }
        : null,
    });
  }, [activeBusiness, activeBranchId, bankAccounts, currentUser, activeGlobalCountry, activeCurrencyCode]);

  const defaultCategoryForBusiness = useMemo(() => {
    if (activeBusiness?.categories && activeBusiness.categories.length > 0) {
      return activeBusiness.categories[0];
    }
    if (businessVertical === 'pharmacy') return 'Antibiotics & Analgesics';
    return 'Food & Grains';
  }, [activeBusiness, businessVertical]);

  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const defaultMinAge = getDefaultMinAgeForCountry(activeGlobalCountry.iso2);
  const isLiteTier = subscription.tier === 'Starter';
  const isStoreOwner = !currentUser || currentUser.role === 'owner';
  const skuCapacity = evaluateSkuCapacityGuard(subscription.tier, products.length, 1);

  const effectiveHwBranchId =
    activeBranchId === 'all' ? branches[0]?.id || 'ikeja' : activeBranchId;
  const {
    profile: hardwareProfile,
    updateInventoryHardware,
  } = useScopedHardwareProfile(effectiveHwBranchId, 'counter-1');

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [stockStatusFilter, setStockStatusFilter] = useState<InventoryStatusFilter>('all');
  const [damagedOnlyFilter, setDamagedOnlyFilter] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const searchBarRef = useRef<HTMLInputElement | null>(null);
  const f2ShortcutEnabledRef = useRef<boolean>(hardwareProfile.inventory.f2ShortcutEnabled);
  f2ShortcutEnabledRef.current = hardwareProfile.inventory.f2ShortcutEnabled;

  // Header Action Dropdowns
  const [importExportMenuOpen, setImportExportMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const importExportMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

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
  const [activeTab, setActiveTab] = useState<'catalog' | 'grn' | 'transfers' | 'alerts'>('catalog');

  // Barcode & Bulk Import Modals
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [printLabelModalProduct, setPrintLabelModalProduct] = useState<Product | null>(null);
  const [barcodeStudioOpen, setBarcodeStudioOpen] = useState(false);
  const [bulkImportModalOpen, setBulkImportModalOpen] = useState(false);
  const [csvImportFeedback, setCsvImportFeedback] = useState<string | null>(null);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const productModalOpenRef = useRef(productModalOpen);
  productModalOpenRef.current = productModalOpen;
  const cameraScannerOpenRef = useRef(cameraScannerOpen);
  cameraScannerOpenRef.current = cameraScannerOpen;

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
  const [packSectionExpanded, setPackSectionExpanded] = useState(true);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    barcode: '',
    category: defaultCategoryForBusiness,
    costPrice: 0,
    price: 0,
    wholesalePrice: '' as string | number,
    storefrontPrice: '' as string | number,
    vatCategory: 'standard_7_5' as 'standard_7_5' | 'zero_rated' | 'exempt',
    syncToStorefront: true,
    stock: 10,
    reorderLevel: 5,
    unit: 'Unit',
    baseUnitLabel: 'Unit',
    allowDecimalQty: false,
    alsoSellInPacks: false,
    bulkUnitLabel: 'Crate',
    unitsPerBulk: '' as string | number,
    bulkPrice: '' as string | number,
    warrantyMonths: '' as string | number,
    expiryDate: '2027-12-31',
    supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
    imageUrl: '',
    requiresSerialTracking: false,
    deviceUnitsText: '',
    ageRestricted: false,
    minAgeRequired: defaultMinAge as number | string,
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

  // Available categories for filter dropdown
  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    customCategories.forEach((c) => {
      if (c) set.add(c);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products, customCategories]);

  // Single source of truth for Inventory KPI metrics
  const inventoryMetrics = useMemo(
    () =>
      computeInventorySummaryMetrics({
        products,
        activeBranchId,
        expiryThresholdDays,
      }),
    [products, activeBranchId, expiryThresholdDays]
  );

  const damagedItemsCount = useMemo(
    () => products.filter((p) => (p.damagedStockQty || 0) > 0).length,
    [products]
  );

  // Filtered Products (supports name, SKU, barcode, brand, variant, batch, IMEI/Serial, and Damaged/Hold)
  const filteredProducts = useMemo(() => {
    const base = filterInventoryProducts({
      products,
      searchQuery,
      selectedCategory,
      stockStatusFilter,
      activeBranchId,
      expiryThresholdDays,
    });
    if (damagedOnlyFilter) {
      return base.filter((p) => (p.damagedStockQty || 0) > 0);
    }
    return base;
  }, [
    products,
    searchQuery,
    selectedCategory,
    stockStatusFilter,
    damagedOnlyFilter,
    activeBranchId,
    expiryThresholdDays,
  ]);

  // Close header dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (importExportMenuRef.current && !importExportMenuRef.current.contains(target)) {
        setImportExportMenuOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Silent background keyboard shortcuts (Alt+N: New Product, F2: Focus Search, Alt+I: Import Excel/CSV, Esc: Close)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.altKey || e.ctrlKey) && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        handleOpenAddProduct();
      } else if (e.key === 'F2' && f2ShortcutEnabledRef.current) {
        e.preventDefault();
        searchBarRef.current?.focus();
      } else if ((e.altKey || e.ctrlKey) && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        setBulkImportModalOpen(true);
      } else if (e.key === 'Escape') {
        setImportExportMenuOpen(false);
        setMoreMenuOpen(false);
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
  const { setActiveScope: setScannerScope, recordExternalScan } = useUniversalScanner({
    scope: 'inventory',
    enabled: true,
    onScan: (scannedCode, event) => {
      const now = Date.now();
      updateInventoryHardware({
        lastScannerTestStatus: `Scanned ${event.symbology} (${scannedCode})`,
        lastInventoryScan: {
          code: scannedCode,
          symbology: event.symbology,
          timestamp: now,
          modeLabel: formatScannerModeLabel(hardwareProfile.inventory.receivingScannerMode),
        },
      });
      if (productModalOpenRef.current || cameraScannerOpenRef.current) {
        setProductForm((prev) => applyBarcodeScanToSkuForm(prev, scannedCode));
        if (cameraScannerOpenRef.current) {
          setCameraScannerOpen(false);
        }
        setCsvImportFeedback(
          `✓ Hardware Scanner populated Barcode "${scannedCode}" (${event.symbology}) in Product Form.`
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

  useEffect(() => {
    setScannerScope(effectiveHwBranchId, 'counter-1');
  }, [effectiveHwBranchId, setScannerScope]);

  const handleOpenAddProduct = () => {
    if (!skuCapacity.allowed) {
      setCsvImportFeedback(skuCapacity.upgradeMessage);
      return;
    }
    setEditingProduct(null);
    setPackSectionExpanded(true);
    setProductForm({
      name: '',
      sku: `SKU-${Math.floor(100 + Math.random() * 900)}`,
      barcode: generateEAN13Barcode('615'),
      category: defaultCategoryForBusiness,
      costPrice: 2000,
      price: 2600,
      wholesalePrice: '',
      storefrontPrice: '',
      vatCategory: 'standard_7_5',
      syncToStorefront: true,
      stock: 20,
      reorderLevel: 5,
      unit: 'Unit',
      baseUnitLabel: 'Unit',
      allowDecimalQty: false,
      alsoSellInPacks: false,
      bulkUnitLabel: 'Crate',
      unitsPerBulk: '',
      bulkPrice: '',
      warrantyMonths: '',
      expiryDate: '2027-12-31',
      supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
      imageUrl: '',
      requiresSerialTracking: false,
      deviceUnitsText: '',
      ageRestricted: false,
      minAgeRequired: defaultMinAge,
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
          wholesalePrice: item.wholesalePrice ?? existing.wholesalePrice,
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
          unit: item.baseUnitLabel || item.unit || existing.unit,
          baseUnitLabel: item.baseUnitLabel || existing.baseUnitLabel,
          allowDecimalQty: item.allowDecimalQty ?? existing.allowDecimalQty,
          bulkUnitLabel: item.bulkUnitLabel ?? existing.bulkUnitLabel,
          unitsPerBulk: item.unitsPerBulk ?? existing.unitsPerBulk,
          bulkPrice: item.bulkPrice ?? existing.bulkPrice,
          warrantyMonths: item.warrantyMonths ?? existing.warrantyMonths,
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
    setPackSectionExpanded(true);
    const existingSerialsText = (prod.deviceUnits || [])
      .filter((u) => u.status === 'available')
      .map((u) => [u.imei, u.serialNumber].filter(Boolean).join('|'))
      .join(', ');
    const bulkCfg = getEffectiveBulkConfig(prod);
    setProductForm({
      name: prod.name,
      sku: prod.sku,
      barcode: prod.barcode || '',
      category: prod.category,
      costPrice: prod.costPrice,
      price: prod.price,
      wholesalePrice: prod.wholesalePrice ?? '',
      storefrontPrice: prod.storefrontPrice ?? '',
      vatCategory: prod.vatCategory || 'standard_7_5',
      syncToStorefront: prod.syncToStorefront ?? true,
      stock: prod.stock,
      reorderLevel: prod.reorderLevel,
      unit: prod.baseUnitLabel || prod.unit || 'Unit',
      baseUnitLabel: getEffectiveBaseUnitLabel(prod),
      allowDecimalQty: Boolean(prod.allowDecimalQty),
      alsoSellInPacks: Boolean(bulkCfg),
      bulkUnitLabel: bulkCfg?.bulkUnitLabel || prod.bulkUnitLabel || 'Crate',
      unitsPerBulk: bulkCfg?.unitsPerBulk ?? prod.unitsPerBulk ?? '',
      bulkPrice: bulkCfg?.bulkPrice ?? prod.bulkPrice ?? '',
      warrantyMonths: prod.warrantyMonths ?? '',
      expiryDate: prod.expiryDate || '2027-12-31',
      supplier: prod.supplier || suppliers[0]?.name,
      imageUrl: prod.imageUrl || prod.image_url || '',
      requiresSerialTracking: Boolean(prod.requiresSerialTracking),
      deviceUnitsText: existingSerialsText,
      ageRestricted: Boolean(prod.ageRestricted),
      minAgeRequired: prod.minAgeRequired ?? defaultMinAge,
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
    const numericWholesalePrice =
      String(productForm.wholesalePrice).trim() !== '' && Number(productForm.wholesalePrice) > 0
        ? Number(productForm.wholesalePrice)
        : undefined;
    const numericUnitsPerBulk =
      productForm.alsoSellInPacks && Number(productForm.unitsPerBulk) > 1
        ? Math.floor(Number(productForm.unitsPerBulk))
        : undefined;
    const numericBulkPrice =
      productForm.alsoSellInPacks &&
      numericUnitsPerBulk &&
      String(productForm.bulkPrice).trim() !== '' &&
      Number(productForm.bulkPrice) > 0
        ? Number(productForm.bulkPrice)
        : productForm.alsoSellInPacks && numericUnitsPerBulk
        ? (numericWholesalePrice || productForm.price) * numericUnitsPerBulk
        : undefined;
    const numericWarrantyMonths =
      String(productForm.warrantyMonths).trim() !== '' && Number(productForm.warrantyMonths) > 0
        ? Math.floor(Number(productForm.warrantyMonths))
        : undefined;

    const cleanBaseUnit = (productForm.baseUnitLabel || productForm.unit || 'Unit').trim() || 'Unit';

    const {
      deviceUnitsText: _discard,
      alsoSellInPacks: _discardPacks,
      ...restForm
    } = productForm;
    const productPayload = {
      ...restForm,
      unit: cleanBaseUnit,
      baseUnitLabel: cleanBaseUnit,
      allowDecimalQty: Boolean(productForm.allowDecimalQty),
      bulkUnitLabel:
        productForm.alsoSellInPacks && numericUnitsPerBulk
          ? (productForm.bulkUnitLabel || 'Pack').trim()
          : undefined,
      unitsPerBulk: numericUnitsPerBulk,
      bulkPrice: numericBulkPrice,
      wholesalePrice: numericWholesalePrice,
      warrantyMonths: numericWarrantyMonths,
      category: normalizePharmacyProductCategory(
        productForm.name,
        productForm.category,
        businessVertical
      ) as any,
      sellingPrice: productForm.price,
      price: productForm.price,
      storefrontPrice: numericStorefrontPrice,
      vatCategory: productForm.vatCategory,
      syncToStorefront: productForm.syncToStorefront,
      requiresSerialTracking: productForm.requiresSerialTracking,
      deviceUnits: mergedDeviceUnits,
      imageUrl: productForm.imageUrl,
      image_url: productForm.imageUrl,
      ageRestricted: Boolean(productForm.ageRestricted),
      minAgeRequired: productForm.ageRestricted
        ? Math.max(1, Number(productForm.minAgeRequired) || defaultMinAge)
        : undefined,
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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
      {/* 1. Clean Single-Row Header & Action Strip (4 Controls Total) */}
      <div className="space-y-3" data-testid="inventory-header">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
              Products &amp; Stock
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Manage your items, stock levels, restocks, and branch transfers
            </p>
          </div>

          {(() => {
            const badge = formatCloudSyncBadgeState(cloudSyncState);
            const isCloudConfigured =
              cloudSyncState.provider !== 'indexeddb_local' &&
              cloudSyncState.connectionStatus !== 'local_cache_only';
            const isNetworkOffline =
              isOffline || !cloudSyncState.isOnline || cloudSyncState.connectionStatus === 'offline';
            const statusText = !isCloudConfigured
              ? 'Local Mode — Cloud DB Not Configured'
              : badge.label;

            return (
              <div
                data-testid="inventory-cloud-sync-indicator"
                className="flex flex-wrap items-center gap-2"
              >
                <div
                  className={`relative inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                    !isCloudConfigured
                      ? 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-700'
                      : isNetworkOffline
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : 'bg-[#10B981]/10 border-[#10B981]/30 text-emerald-900'
                  }`}
                >
                  {isCloudConfigured && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-lg ring-1 motion-safe:animate-pulse [animation-duration:3s] ${
                        isNetworkOffline ? 'ring-amber-400/35' : 'ring-[#10B981]/30'
                      }`}
                    />
                  )}
                  <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                    {isCloudConfigured && (
                      <span
                        className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                          isNetworkOffline ? 'bg-amber-500' : 'bg-[#10B981]'
                        }`}
                      />
                    )}
                    <span
                      className={`relative inline-flex h-1.5 w-1.5 rounded-full ${
                        !isCloudConfigured
                          ? 'bg-zinc-400'
                          : isNetworkOffline
                          ? 'bg-amber-500 motion-safe:animate-pulse [animation-duration:2.8s]'
                          : 'bg-[#10B981] motion-safe:animate-pulse [animation-duration:2.8s]'
                      }`}
                    />
                  </span>
                  {isCloudConfigured && !isNetworkOffline ? (
                    <Cloud className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  ) : (
                    <CloudOff className={`w-3.5 h-3.5 shrink-0 ${isNetworkOffline ? 'text-amber-600' : 'text-zinc-500'}`} />
                  )}
                  <span className="font-semibold">{statusText}</span>
                  <span className="text-zinc-400">·</span>
                  <span className="font-mono text-[11px]" title="Active canonical businessId">
                    {activeBusinessId}
                  </span>
                  <span className="text-zinc-400">·</span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                    {products.length} synced
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="inventory-refresh-cloud-btn"
                  disabled={cloudRefreshing}
                  onClick={async () => {
                    setCloudRefreshing(true);
                    try {
                      await triggerCloudSyncNow();
                    } finally {
                      setCloudRefreshing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-xs font-semibold text-[#09090B] transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] ${cloudRefreshing ? 'animate-spin' : ''}`} />
                  <span>{cloudRefreshing ? 'Syncing…' : 'Refresh / Sync Cloud'}</span>
                </button>
              </div>
            );
          })()}
        </div>

        {/* Single Horizontal Action Strip: Left = Branch Selector + Station Hardware Status | Right = Import/Export, More, + Add Product */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Compact Branch Selector & Live Station Hardware Pill */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="inline-flex items-center gap-2 bg-white border border-[#E4E4E7] rounded-lg px-3 py-2">
              <MapPin className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              {isLiteTier ? (
                <span className="text-xs font-semibold text-[#09090B] whitespace-nowrap">
                  {branches[0]?.name || activeBranch.name}
                </span>
              ) : (
                <select
                  aria-label="Select branch"
                  data-testid="inventory-branch-selector"
                  value={activeBranchId}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  className="text-xs font-semibold text-[#09090B] bg-transparent focus:outline-none cursor-pointer pr-1"
                >
                  <option value="all">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              data-testid="inventory-hardware-status-pill"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.hash = '#inventory-hardware';
                }
                navigateTo('/app/dashboard/settings/hardware', 'hardware_hub');
              }}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-medium text-[#09090B] transition cursor-pointer min-w-0"
              title={
                hardwareProfile.inventory.lastInventoryScan
                  ? `Last scan: ${hardwareProfile.inventory.lastInventoryScan.code} @ ${formatHardwareTimestamp(
                      hardwareProfile.inventory.lastInventoryScan.timestamp
                    )}`
                  : 'Configure Inventory Receiving Scanner & Label Printer'
              }
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
              <span className="truncate">
                Scanner: {formatScannerModeLabel(hardwareProfile.inventory.receivingScannerMode)} ·{' '}
                Label:{' '}
                {LABEL_PAPER_PRESETS[hardwareProfile.inventory.labelPresetId]?.shortTitle ||
                  hardwareProfile.inventory.labelPrinterWidth}
              </span>
            </button>
          </div>

          {/* Right: Import/Export Dropdown, More Dropdown, + Add Product (only solid Obsidian primary button) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Import / Export Dropdown */}
            <div ref={importExportMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={importExportMenuOpen}
                data-testid="inventory-import-export-menu-btn"
                onClick={() => {
                  setImportExportMenuOpen((prev) => !prev);
                  setMoreMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Import / Export</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              </button>

              {importExportMenuOpen && (
                <div
                  role="menu"
                  data-testid="inventory-import-export-menu"
                  className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E4E4E7] rounded-xl shadow-lg py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isOffline}
                    title={isOffline ? 'Requires internet connection' : 'Bulk import Excel or CSV catalog'}
                    data-testid="inventory-import-excel-btn"
                    onClick={() => {
                      if (isOffline) return;
                      setImportExportMenuOpen(false);
                      setBulkImportModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Import Excel / CSV</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setImportExportMenuOpen(false);
                      triggerExcelTemplateDownload();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-500" />
                    <span>Download Excel Template</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setImportExportMenuOpen(false);
                      handleExportCatalogCSV();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Export Catalog (.CSV)</span>
                  </button>
                  <div className="my-1 border-t border-[#E4E4E7]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setImportExportMenuOpen(false);
                      setPrintLabelModalProduct(null);
                      setBarcodeStudioOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-zinc-600" />
                    <span>Print Barcode Labels</span>
                  </button>
                </div>
              )}
            </div>

            {/* More Dropdown */}
            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={moreMenuOpen}
                data-testid="inventory-more-menu-btn"
                onClick={() => {
                  setMoreMenuOpen((prev) => !prev);
                  setImportExportMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <MoreHorizontal className="w-3.5 h-3.5 text-zinc-500" />
                <span>More</span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
              </button>

              {moreMenuOpen && (
                <div
                  role="menu"
                  data-testid="inventory-more-menu"
                  className="absolute right-0 mt-1.5 w-56 bg-white border border-[#E4E4E7] rounded-xl shadow-lg py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setAdjustmentModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-zinc-600" />
                    <span>Stock Audit / Shrinkage</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setBrandCategoryDrawerOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Brands &amp; Categories</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setVoiceModalOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Voice Intake</span>
                  </button>
                  <div className="my-1 border-t border-[#E4E4E7]" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      navigateTo('/app/dashboard/branches', 'branches_hub');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#09090B] hover:bg-[#F7F7F5] flex items-center gap-2.5 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-zinc-600" />
                    <span>Branches &amp; Managers</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sole Solid Obsidian Primary Button */}
            <button
              type="button"
              disabled={isOffline}
              data-testid="inventory-add-product-btn"
              onClick={handleOpenAddProduct}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#09090B] hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold transition tactile-btn-shadow cursor-pointer whitespace-nowrap shrink-0"
              title={isOffline ? 'Requires internet connection' : 'Add a new product (Alt+N)'}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Product</span>
            </button>
          </div>
        </div>
      </div>

      {/* Feedback Banner (only visible after import/scan actions) */}
      {csvImportFeedback && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/30 text-[#09090B] text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{csvImportFeedback}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setCsvImportFeedback(null)}
            className="text-zinc-500 hover:text-[#09090B] font-mono text-xs px-1.5 py-0.5 rounded cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 2. Single 4-Card Inventory KPI Row (Consistent MbiteCoreContext Data) */}
      <div
        data-testid="inventory-kpi-row"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        {/* Card 1: Stock Value (Cost) for Store Owner | Total SKUs for Staff */}
        <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E4E4E7]">
          {isStoreOwner ? (
            <>
              <div className="text-xs font-medium text-zinc-500">Stock Value (Cost)</div>
              <div className="text-lg font-bold text-[#09090B] font-mono tabular-nums mt-1 tracking-tight">
                {formatAmount(inventoryMetrics.totalCostValue)}
              </div>
              <div className="text-[11px] text-zinc-500 font-mono tabular-nums mt-0.5 truncate">
                Est. Retail: {formatAmount(inventoryMetrics.totalRetailValue)}
              </div>
            </>
          ) : (
            <>
              <div className="text-xs font-medium text-zinc-500">Total SKUs</div>
              <div className="text-lg font-bold text-[#09090B] font-mono tabular-nums mt-1 tracking-tight">
                {inventoryMetrics.totalSkus.toLocaleString()}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                {categoryOptions.length} active categories
              </div>
            </>
          )}
        </div>

        {/* Card 2: Units in Stock */}
        <div className="bg-white px-4 py-3.5 rounded-xl border border-[#E4E4E7]">
          <div className="text-xs font-medium text-zinc-500">Units in Stock</div>
          <div className="text-lg font-bold text-[#09090B] font-mono tabular-nums mt-1 tracking-tight">
            {inventoryMetrics.totalUnitsInStock.toLocaleString()}{' '}
            <span className="text-xs font-medium text-zinc-500 font-sans">items</span>
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            across {inventoryMetrics.totalSkus} products
          </div>
        </div>

        {/* Card 3: Stock & Expiry Alerts (Single Source of Truth) */}
        <button
          type="button"
          data-testid="inventory-kpi-alerts-card"
          onClick={() => setActiveTab('alerts')}
          className="text-left bg-white hover:bg-[#F7F7F5]/60 px-4 py-3.5 rounded-xl border border-[#E4E4E7] transition cursor-pointer"
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center justify-between gap-2">
            <span>Stock &amp; Expiry Alerts</span>
            {inventoryMetrics.totalAlertsCount > 0 && (
              <AlertTriangle className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
            )}
          </div>
          {inventoryMetrics.totalAlertsCount === 0 ? (
            <>
              <div className="text-lg font-bold text-[#10B981] mt-1 tracking-tight">
                All Healthy
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                No low stock or expiry issues
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-bold text-[#E11D48] font-mono tabular-nums mt-1 tracking-tight">
                {inventoryMetrics.totalAlertsCount}{' '}
                <span className="text-xs font-semibold font-sans">Active Alerts</span>
              </div>
              <div
                className="text-[11px] font-medium text-[#E11D48] mt-0.5 truncate"
                title={inventoryMetrics.alertSummarySegments.join(' · ')}
              >
                {inventoryMetrics.alertSummarySegments.join(' · ')}
              </div>
            </>
          )}
        </button>

        {/* Card 4: Mbite Storefront Sync */}
        <a
          href={externalStorefrontUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="inventory-kpi-storefront-card"
          className="block text-left bg-white hover:bg-[#F7F7F5]/60 px-4 py-3.5 rounded-xl border border-[#E4E4E7] transition cursor-pointer"
        >
          <div className="text-xs font-medium text-zinc-500 flex items-center justify-between gap-2">
            <span>Mbite Storefront Sync</span>
            <Store className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          </div>
          <div className="text-lg font-bold text-[#09090B] font-mono tabular-nums mt-1 tracking-tight">
            {inventoryMetrics.syncedStorefrontCount}{' '}
            <span className="text-xs font-medium text-zinc-500 font-sans">Synced</span>
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1.5">
            <span className="text-[#10B981] font-semibold">● Standalone App</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5">
              Launch <ArrowUpRight className="w-3 h-3" />
            </span>
          </div>
        </a>
      </div>

      {/* 3. Four Clean, Single-Row Plain-English Tabs */}
      <div
        role="tablist"
        aria-label="Inventory sections"
        data-testid="inventory-tab-bar"
        className="flex items-center gap-1.5 border-b border-[#E4E4E7] pb-2.5 overflow-x-auto scrollbar-none"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'catalog'}
          data-testid="inventory-tab-catalog"
          onClick={() => setActiveTab('catalog')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'catalog'
              ? 'bg-[#09090B] text-white'
              : 'bg-white text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5] border border-[#E4E4E7]'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>All Products ({products.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'grn'}
          data-testid="inventory-tab-grn"
          onClick={() => setActiveTab('grn')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'grn'
              ? 'bg-[#09090B] text-white'
              : 'bg-white text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5] border border-[#E4E4E7]'
          }`}
        >
          <FileCheck className="w-3.5 h-3.5" />
          <span>Restock (GRN)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'transfers'}
          data-testid="inventory-tab-transfers"
          onClick={() => setActiveTab('transfers')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'transfers'
              ? 'bg-[#09090B] text-white'
              : 'bg-white text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5] border border-[#E4E4E7]'
          }`}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Transfers ({stockTransfers.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'alerts'}
          data-testid="inventory-tab-alerts"
          onClick={() => setActiveTab('alerts')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
            activeTab === 'alerts'
              ? 'bg-[#09090B] text-white'
              : 'bg-white text-zinc-600 hover:text-[#09090B] hover:bg-[#F7F7F5] border border-[#E4E4E7]'
          }`}
        >
          <AlertTriangle
            className={`w-3.5 h-3.5 ${
              activeTab === 'alerts' ? 'text-white' : 'text-[#E11D48]'
            }`}
          />
          <span>Expiry &amp; Alerts</span>
          {inventoryMetrics.totalAlertsCount > 0 && (
            <span
              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums ${
                activeTab === 'alerts'
                  ? 'bg-[#E11D48] text-white'
                  : 'bg-[#E11D48]/[0.1] text-[#E11D48]'
              }`}
            >
              {inventoryMetrics.totalAlertsCount}
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: ALL PRODUCTS (IMMEDIATELY ABOVE THE FOLD) */}
      {activeTab === 'catalog' && (
        <div
          data-testid="inventory-catalog-card"
          className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden"
        >
          {/* Compact Single-Line Filter Toolbar */}
          <div
            data-testid="inventory-filter-toolbar"
            className="px-4 py-3 bg-[#F7F7F5]/60 border-b border-[#E4E4E7] flex flex-wrap items-center gap-2.5 text-xs"
          >
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchBarRef}
                type="text"
                aria-label="Search products"
                data-testid="inventory-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, SKU, barcode, or IMEI/Serial..."
                className="w-full pl-9 pr-8 py-2 bg-white border border-[#E4E4E7] rounded-lg text-xs text-[#09090B] placeholder:text-zinc-400 focus:border-[#09090B] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear product search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-zinc-400 hover:text-[#09090B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by category"
              data-testid="inventory-category-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 bg-white border border-[#E4E4E7] rounded-lg text-xs font-medium text-[#09090B] focus:border-[#09090B] focus:outline-none cursor-pointer"
            >
              <option value="All">All Categories</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by stock status"
              data-testid="inventory-status-filter"
              value={stockStatusFilter}
              onChange={(e) => setStockStatusFilter(e.target.value as InventoryStatusFilter)}
              className="px-3 py-2 bg-white border border-[#E4E4E7] rounded-lg text-xs font-medium text-[#09090B] focus:border-[#09090B] focus:outline-none cursor-pointer"
            >
              <option value="all">Stock Status: All</option>
              <option value="low">Low Stock ({inventoryMetrics.lowStockCount})</option>
              <option value="out">Out of Stock ({inventoryMetrics.outOfStockCount})</option>
              <option value="near_expiry">
                Near-Expiry ({inventoryMetrics.nearExpiryCount + inventoryMetrics.expiredCount})
              </option>
            </select>

            <button
              type="button"
              data-testid="inventory-damaged-filter-pill"
              onClick={() => setDamagedOnlyFilter((prev) => !prev)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                damagedOnlyFilter
                  ? 'bg-[#E11D48] text-white border-[#E11D48]'
                  : 'bg-white text-[#E11D48] border-[#E11D48]/30 hover:bg-[#E11D48]/[0.05]'
              }`}
            >
              Damaged / Hold ({damagedItemsCount})
            </button>

            {(searchQuery || selectedCategory !== 'All' || stockStatusFilter !== 'all' || damagedOnlyFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setStockStatusFilter('all');
                  setDamagedOnlyFilter(false);
                }}
                className="px-2.5 py-2 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}

            <div className="ml-auto text-xs text-zinc-500 font-mono tabular-nums whitespace-nowrap">
              {filteredProducts.length} of {products.length}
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

                  {isStoreOwner ? (
                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs">
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Cost Price</div>
                        <div className="font-mono font-bold text-slate-700 tabular-nums">
                          {formatAmount(prod.costPrice)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-500 uppercase">Selling Price</div>
                        <div className="font-mono font-extrabold text-slate-900 tabular-nums">
                          {formatAmount(prod.price)}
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
                  ) : (
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs flex items-center justify-between">
                      <span className="text-[10px] text-slate-500 uppercase font-semibold">Selling Price</span>
                      <span className="font-mono font-extrabold text-slate-900 tabular-nums text-sm">
                        {formatAmount(prod.price)}
                      </span>
                    </div>
                  )}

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
                        disabled={isOffline}
                        title={isOffline ? 'Requires internet connection' : 'Edit SKU'}
                        onClick={() => handleOpenEditProduct(prod)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => deleteProduct(prod.id)}
                        className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        title={isOffline ? 'Requires internet connection' : 'Delete SKU'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3B. Desktop Products Table (zero-overflow 7-column layout above the fold) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-start text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5] text-zinc-500 font-semibold text-[11px] border-b border-[#E4E4E7]">
                  <th className="py-2.5 px-4">Product &amp; SKU</th>
                  <th className="py-2.5 px-3">Category</th>
                  {isStoreOwner && <th className="py-2.5 px-3 text-end">Cost</th>}
                  <th className="py-2.5 px-3 text-end">Selling</th>
                  <th className="py-2.5 px-3 text-end">Margin</th>
                  <th className="py-2.5 px-3">Stock</th>
                  <th className="py-2.5 px-4 text-end">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isStoreOwner ? 7 : 6}
                      className="py-10 px-4 text-center text-xs text-zinc-500"
                    >
                      <div className="font-medium text-[#09090B]">
                        No products match your current filter.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('All');
                          setStockStatusFilter('all');
                        }}
                        className="mt-2 px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-xs font-semibold text-[#09090B] hover:bg-[#F7F7F5] cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((prod) => {
                    const bStock = prod.branchStock || {
                      ikeja: Math.round(prod.stock * 0.45),
                      alaba: Math.round(prod.stock * 0.38),
                      uyo: Math.max(
                        1,
                        prod.stock -
                          Math.round(prod.stock * 0.45) -
                          Math.round(prod.stock * 0.38)
                      ),
                    };
                    const activeCount =
                      activeBranchId === 'all'
                        ? prod.stock
                        : bStock[activeBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
                    const totalCount =
                      (bStock.ikeja ?? 0) + (bStock.alaba ?? 0) + (bStock.uyo ?? 0) || prod.stock;
                    const isOut = activeCount === 0;
                    const isLow = activeCount <= prod.reorderLevel && activeCount > 0;
                    const marginHealth = calculateMarginHealth(
                      prod.costPrice,
                      prod.price,
                      marginThreshold,
                      20
                    );
                    const dualActive = formatDualPackStock(activeCount, prod);
                    const availableSerialsCount = (prod.deviceUnits || []).filter(
                      (u) => u.status === 'available'
                    ).length;

                    return (
                      <tr key={prod.id} className="hover:bg-[#F7F7F5]/60 transition">
                        {/* 1. Product, Thumbnail, SKU, Barcode & Key Metadata */}
                        <td className="py-2.5 px-4 max-w-[340px]">
                          <div className="flex items-center gap-3 min-w-0">
                            {(() => {
                              const img = getProductDisplayImageUrl(prod);
                              return img ? (
                                <img
                                  src={img}
                                  alt={prod.name}
                                  className="w-8 h-8 rounded-lg object-cover border border-[#E4E4E7] shrink-0"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-center text-zinc-400 shrink-0">
                                  <Package className="w-3.5 h-3.5" />
                                </div>
                              );
                            })()}
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-[#09090B] truncate" title={prod.name}>
                                {prod.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-500 font-mono mt-0.5">
                                <span dir="ltr" className="text-zinc-700 font-medium inline-block [unicode-bidi:isolate]">
                                  {prod.sku}
                                </span>
                                {prod.barcode ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                                      {prod.barcode}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const newEan = generateStoreEan13Barcode({
                                          storePrefix: 204,
                                          branchId: activeBranchId,
                                        });
                                        updateProduct(prod.id, { barcode: newEan });
                                      }}
                                      className="inline-flex items-center gap-0.5 font-sans font-semibold text-[#2563EB] hover:underline cursor-pointer"
                                      title="Auto-generate EAN-13 barcode"
                                    >
                                      <Sparkles className="w-2.5 h-2.5" />
                                      <span>Add Barcode</span>
                                    </button>
                                  </>
                                )}
                                {prod.requiresSerialTracking && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#09090B] font-semibold">
                                      {availableSerialsCount} serials
                                    </span>
                                  </>
                                )}
                                {prod.warrantyMonths && prod.warrantyMonths > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#10B981]">
                                      {prod.warrantyMonths}m warranty
                                    </span>
                                  </>
                                )}
                                {prod.allowDecimalQty && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#2563EB]">Decimal</span>
                                  </>
                                )}
                                {isProductExpired(prod.expiryDate) ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#E11D48] font-bold">
                                      Expired ({prod.expiryDate})
                                    </span>
                                  </>
                                ) : isProductNearExpiry(prod.expiryDate, expiryThresholdDays) ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#E11D48] font-semibold">
                                      Exp in {getDaysUntilExpiry(prod.expiryDate)}d
                                    </span>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. Category & Brand (unboxed quiet text) */}
                        <td className="py-2.5 px-3 max-w-[150px]">
                          <div className="text-xs font-medium text-[#09090B] truncate">
                            {prod.category}
                          </div>
                          {prod.brand && (
                            <div className="text-[11px] text-zinc-500 truncate">{prod.brand}</div>
                          )}
                        </td>

                        {/* 3. Cost Price (Owner only) */}
                        {isStoreOwner && (
                          <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                            <div dir="ltr" className="text-zinc-700 font-medium inline-block [unicode-bidi:isolate]">
                              {formatAmount(prod.costPrice)}
                            </div>
                            {prod.previousCostPrice && prod.previousCostPrice < prod.costPrice && (
                              <div dir="ltr" className="text-[10px] text-[#E11D48]">
                                ↑ {formatAmount(prod.previousCostPrice)}
                              </div>
                            )}
                          </td>
                        )}

                        {/* 4. Selling & Wholesale Price */}
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <div dir="ltr" className="font-bold text-[#09090B] inline-block [unicode-bidi:isolate]">
                            {formatAmount(prod.price)}
                          </div>
                          {prod.wholesalePrice && prod.wholesalePrice > 0 && (
                            <div dir="ltr" className="text-[10px] text-[#2563EB]">
                              Whsl: {formatAmount(prod.wholesalePrice)}
                            </div>
                          )}
                        </td>

                        {/* 5. Margin Health (clean text, zero amber emoji) */}
                        <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={`text-xs font-semibold ${
                              marginHealth.status === 'critical'
                                ? 'text-[#E11D48]'
                                : marginHealth.status === 'compressed'
                                ? 'text-[#2563EB]'
                                : 'text-[#10B981]'
                            }`}
                          >
                            {marginHealth.marginPercent}%
                          </div>
                          {marginHealth.isBelowThreshold ? (
                            <button
                              type="button"
                              onClick={() =>
                                updateShelfPriceOneClick(
                                  prod.id,
                                  marginHealth.recommendedRetailPrice
                                )
                              }
                              className="text-[10px] font-sans font-semibold text-[#2563EB] hover:underline cursor-pointer"
                              title="Update shelf price to restore target margin"
                            >
                              Set {formatAmount(marginHealth.recommendedRetailPrice)}
                            </button>
                          ) : (
                            <div className="text-[10px] font-sans text-zinc-400">Healthy</div>
                          )}
                        </td>

                        {/* 6. Stock at Active Branch + Status + All-Branch Total */}
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div data-testid={`inventory-stock-cell-${prod.sku}`}>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono font-bold tabular-nums text-xs ${
                                  isOut || isLow ? 'text-[#E11D48]' : 'text-[#09090B]'
                                }`}
                              >
                                {dualActive.primaryLabel}
                              </span>
                              <span
                                className={`text-[10px] font-semibold ${
                                  isOut
                                    ? 'text-[#E11D48]'
                                    : isLow
                                    ? 'text-[#E11D48]'
                                    : 'text-[#10B981]'
                                }`}
                              >
                                {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-zinc-500 mt-0.5 tabular-nums">
                              {dualActive.hasBulkBreakdown ? `${dualActive.secondaryTotalLabel} · ` : ''}
                              All branches: {totalCount}
                            </div>
                            {(prod.damagedStockQty || 0) > 0 && (
                              <div className="mt-1 flex items-center gap-1.5">
                                <span
                                  data-testid={`damaged-badge-${prod.sku}`}
                                  className="px-1.5 py-0.5 rounded bg-[#E11D48]/10 text-[#E11D48] font-mono text-[10px] font-bold"
                                >
                                  Damaged / Hold: {prod.damagedStockQty}
                                </span>
                                <button
                                  type="button"
                                  data-testid={`write-off-btn-${prod.sku}`}
                                  onClick={() =>
                                    writeOffDamagedStock(
                                      prod.id,
                                      prod.damagedStockQty || 1,
                                      `Quarantined damaged stock written off from Inventory`
                                    )
                                  }
                                  className="px-1.5 py-0.5 rounded border border-[#E11D48]/30 bg-white hover:bg-[#E11D48] hover:text-white text-[#E11D48] text-[10px] font-bold transition cursor-pointer"
                                >
                                  Write-Off
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        {/* 7. Actions (always visible inside viewport) */}
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              aria-label={`Print label for ${prod.name}`}
                              onClick={() => setPrintLabelModalProduct(prod)}
                              className="p-1.5 text-zinc-500 hover:text-[#09090B] hover:bg-[#F7F7F5] rounded-lg border border-transparent hover:border-[#E4E4E7] transition cursor-pointer"
                              title="Print Barcode Label"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Transfer ${prod.name}`}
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
                              className="p-1.5 text-zinc-500 hover:text-[#2563EB] hover:bg-[#F7F7F5] rounded-lg border border-transparent hover:border-[#E4E4E7] transition cursor-pointer"
                              title="Inter-Branch Transfer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isOffline}
                              aria-label={`Edit ${prod.name}`}
                              onClick={() => handleOpenEditProduct(prod)}
                              className="p-1.5 text-zinc-500 hover:text-[#09090B] hover:bg-[#F7F7F5] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg border border-transparent hover:border-[#E4E4E7] transition cursor-pointer"
                              title={isOffline ? 'Requires internet connection' : 'Edit Product'}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isOffline}
                              aria-label={`Delete ${prod.name}`}
                              onClick={() => deleteProduct(prod.id)}
                              className="p-1.5 text-zinc-400 hover:text-[#E11D48] hover:bg-[#E11D48]/[0.06] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg border border-transparent hover:border-[#E11D48]/20 transition cursor-pointer"
                              title={isOffline ? 'Requires internet connection' : 'Delete Product'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: RESTOCK (GRN) */}
      {activeTab === 'grn' && (
        <div
          data-testid="inventory-grn-panel"
          className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden"
        >
          <div className="px-4 py-3.5 bg-[#F7F7F5]/60 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm text-[#09090B]">
                Restock Orders &amp; Goods Received Notes (GRN)
              </h2>
              <p className="text-xs text-zinc-500">
                Receive distributor deliveries by single units or full packs/crates into your active branch
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGrnModalOpen(true)}
              className="px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Receive Stock (GRN)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5] text-zinc-500 font-semibold text-[11px] border-b border-[#E4E4E7]">
                  <th className="py-2.5 px-4">GRN Number</th>
                  <th className="py-2.5 px-4">Supplier</th>
                  <th className="py-2.5 px-4">Items Received</th>
                  <th className="py-2.5 px-4 text-right">Total Invoice</th>
                  <th className="py-2.5 px-4 text-right">Amount Paid</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  <th className="py-2.5 px-4">Received By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {purchaseOrders.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F7F7F5]/60">
                    <td className="py-3 px-4 font-mono font-bold text-[#09090B]">{po.grnNumber}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#09090B]">{po.supplierName}</div>
                      <div className="text-[11px] text-zinc-400 font-mono">Ref: {po.invoiceNumber}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="space-y-0.5">
                        {po.items.map((it, idx) => (
                          <div key={idx} className="text-xs text-zinc-700">
                            {it.quantityReceived}× {it.productName}
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums">
                      {formatAmount(po.totalCost)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-zinc-700 tabular-nums">
                      {formatAmount(po.amountPaid)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`text-[11px] font-semibold capitalize ${
                          po.paymentStatus === 'paid'
                            ? 'text-[#10B981]'
                            : po.paymentStatus === 'partial'
                            ? 'text-[#2563EB]'
                            : 'text-[#E11D48]'
                        }`}
                      >
                        {po.paymentStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-zinc-600 text-xs">{po.receivedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: INTER-BRANCH TRANSFERS */}
      {activeTab === 'transfers' && (
        <div
          data-testid="inventory-transfers-panel"
          className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden"
        >
          <div className="px-4 py-3.5 bg-[#F7F7F5]/60 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm text-[#09090B]">
                Inter-Branch Stock Transfers
              </h2>
              <p className="text-xs text-zinc-500">
                Move stock between depots and retail branches with live waybill tracking
              </p>
            </div>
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
                className="px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>New Transfer</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F7F7F5] text-zinc-500 font-semibold text-[11px] border-b border-[#E4E4E7]">
                  <th className="py-2.5 px-4">Transfer #</th>
                  <th className="py-2.5 px-4">Product &amp; SKU</th>
                  <th className="py-2.5 px-4">Route</th>
                  <th className="py-2.5 px-4 text-right">Quantity</th>
                  <th className="py-2.5 px-4 text-center">Status</th>
                  <th className="py-2.5 px-4">Authorized By</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {stockTransfers.map((trf) => {
                  const fromBranch = branches.find((b) => b.id === trf.fromBranchId);
                  const toBranch = branches.find((b) => b.id === trf.toBranchId);

                  return (
                    <tr key={trf.id} className="hover:bg-[#F7F7F5]/60 transition">
                      <td className="py-3 px-4 font-mono font-bold text-[#09090B]">{trf.transferNumber}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#09090B]">{trf.productName}</div>
                        <div className="text-[11px] text-zinc-400 font-mono">{trf.sku}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-700">
                        <span className="font-medium">{fromBranch?.name.split(' (')[0] || trf.fromBranchId}</span>
                        <span className="mx-1.5 text-zinc-400">→</span>
                        <span className="font-semibold text-[#2563EB]">{toBranch?.name.split(' (')[0] || trf.toBranchId}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums">
                        {trf.quantity} units
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                            trf.status === 'completed'
                              ? 'text-[#10B981]'
                              : trf.status === 'in_transit'
                              ? 'text-[#2563EB]'
                              : 'text-zinc-600'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{trf.status === 'completed' ? 'Received' : 'In Transit'}</span>
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#09090B]">{trf.requestedBy}</div>
                        {trf.approvedBy && (
                          <div className="text-[11px] text-zinc-400">Approved: {trf.approvedBy}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                          {new Date(trf.timestamp).toLocaleDateString()} ·{' '}
                          {new Date(trf.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        {trf.notes && <div className="text-[11px] text-zinc-500 mt-0.5">{trf.notes}</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: EXPIRY & ALERTS (Automated Expiry Monitor + Low Stock + Predictive Restock + Recent Audits) */}
      {activeTab === 'alerts' && (
        <div data-testid="inventory-alerts-panel" className="space-y-4">
          {/* Automated Expiry Notification System (MbiteCoreContext-powered) */}
          <AutomatedExpiryNotificationPanel />

          {/* Low Stock & Out of Stock Replenishment List */}
          <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
            <div className="px-4 py-3.5 bg-[#F7F7F5]/60 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-sm text-[#09090B]">
                  Low Stock &amp; Out-of-Stock Items (
                  {inventoryMetrics.lowStockCount + inventoryMetrics.outOfStockCount})
                </h2>
                <p className="text-xs text-zinc-500">
                  Products at or below their reorder level in{' '}
                  {activeBranchId === 'all' ? 'all branches' : activeBranch.name}
                </p>
              </div>
              <button
                type="button"
                disabled={isOffline}
                title={isOffline ? 'Requires internet connection' : 'Receive Restock (GRN)'}
                onClick={() => setGrnModalOpen(true)}
                className="px-3 py-1.5 bg-white hover:bg-[#F7F7F5] disabled:opacity-50 disabled:cursor-not-allowed text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Receive Restock (GRN)</span>
              </button>
            </div>

            {inventoryMetrics.lowStockCount + inventoryMetrics.outOfStockCount === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                All products are currently above their reorder threshold.
              </div>
            ) : (
              <div className="divide-y divide-[#E4E4E7]">
                {[...inventoryMetrics.outOfStockProducts, ...inventoryMetrics.lowStockProducts].map((prod) => {
                  const bStock = prod.branchStock || {
                    ikeja: Math.round(prod.stock * 0.45),
                    alaba: Math.round(prod.stock * 0.38),
                    uyo: Math.max(
                      0,
                      prod.stock - Math.round(prod.stock * 0.45) - Math.round(prod.stock * 0.38)
                    ),
                  };
                  const qty =
                    activeBranchId === 'all'
                      ? prod.stock
                      : bStock[activeBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
                  return (
                    <div
                      key={prod.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#09090B]">{prod.name}</div>
                        <div className="text-[11px] font-mono text-zinc-500">
                          {prod.sku} · Reorder level: {prod.reorderLevel} {getEffectiveBaseUnitLabel(prod)}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-[#E11D48] tabular-nums">
                          {qty === 0 ? 'Out of Stock' : `${qty} left`}
                        </span>
                        <button
                          type="button"
                          disabled={isOffline}
                          title={isOffline ? 'Requires internet connection' : 'Restock product'}
                          onClick={() => setGrnModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#F7F7F5] disabled:opacity-50 disabled:cursor-not-allowed border border-[#E4E4E7] text-xs font-semibold text-[#09090B] cursor-pointer"
                        >
                          Restock
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Predictive Restock Copilot Banner */}
          <PredictiveRestockBanner limit={3} />

          {/* Recent Stock Audit & Shrinkage Trail */}
          {stockAdjustments.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
              <div className="px-4 py-3 bg-[#F7F7F5]/60 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
                <h2 className="font-bold text-xs text-[#09090B]">
                  Recent Stock Audits &amp; Shrinkage ({stockAdjustments.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setAdjustmentModalOpen(true)}
                  className="px-2.5 py-1 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-zinc-600" />
                  <span>Log Audit</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F7F7F5] text-zinc-500 font-semibold text-[11px] border-b border-[#E4E4E7]">
                      <th className="py-2.5 px-4">Date &amp; Time</th>
                      <th className="py-2.5 px-4">Product</th>
                      <th className="py-2.5 px-4 text-right">Change</th>
                      <th className="py-2.5 px-4">Reason</th>
                      <th className="py-2.5 px-4">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {stockAdjustments.map((adj) => (
                      <tr key={adj.id} className="hover:bg-[#F7F7F5]/60">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-zinc-500 tabular-nums">
                          {new Date(adj.timestamp).toLocaleString('en-NG')}
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-[#09090B]">{adj.productName}</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold tabular-nums">
                          <span className={adj.quantityAdjusted < 0 ? 'text-[#E11D48]' : 'text-[#10B981]'}>
                            {adj.quantityAdjusted > 0 ? `+${adj.quantityAdjusted}` : adj.quantityAdjusted}
                          </span>{' '}
                          <span className="text-[11px] font-normal text-zinc-400">
                            ({adj.previousStock}→{adj.newStock})
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-zinc-700 font-medium">{adj.reason}</td>
                        <td className="py-2.5 px-4 text-zinc-500">{adj.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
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
          <aside className="bg-white w-full max-w-2xl h-full border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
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

            <form onSubmit={handleSaveProduct} className="p-6 flex-1 overflow-y-auto space-y-5 text-xs">
              {/* Product Image Upload with Client-Side Compression & Storage */}
              <ProductImageUpload
                value={productForm.imageUrl}
                skuCode={productForm.sku}
                category={productForm.category}
                onChange={(url) => setProductForm({ ...productForm, imageUrl: url })}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1.5">Product Description / Title *</label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                    placeholder="e.g. Milo Chocolate Refill 500g"
                    className="w-full h-10 px-3 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="font-semibold text-slate-700 whitespace-nowrap">SKU Code (Code-128)</label>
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
                      className="text-[11px] text-indigo-600 hover:text-indigo-800 font-bold hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                      title="Generate high-density Code-128 alphanumeric SKU based on vertical"
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>Auto Code-128</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="e.g. BTQ-NVY-XL-084 or PHM-AMX-500"
                    className="w-full h-10 px-3 border border-slate-300 rounded-xl text-xs font-mono uppercase focus:ring-2 focus:ring-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sku-category-select"
                    className="block font-semibold text-[#09090B] mb-1.5"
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
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs bg-white text-[#09090B]"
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

                {/* Full-Width Barcode Row */}
                <div className="md:col-span-2 p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="sku-barcode-input"
                      className="font-semibold text-slate-700 whitespace-nowrap"
                    >
                      Barcode (EAN-13 / Code-128)
                    </label>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        data-testid="sku-focus-scanner-btn"
                        onClick={() => {
                          barcodeInputRef.current?.focus();
                          barcodeInputRef.current?.select();
                        }}
                        className="text-[11px] text-[#059669] hover:text-[#047857] font-bold hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <ScanLine className="w-3 h-3 shrink-0" />
                        <span>Focus Scanner</span>
                      </button>
                      <button
                        type="button"
                        data-testid="sku-auto-barcode-btn"
                        onClick={() => {
                          const newEan = generateStoreEan13Barcode({
                            storePrefix: 204,
                            branchId: activeBranchId,
                          });
                          setProductForm({ ...productForm, barcode: newEan });
                        }}
                        className="text-[11px] text-blue-600 hover:text-blue-800 font-bold hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                        title="Generate 13-digit store EAN-13 barcode (200–299 internal prefix + Modulo-10 Checksum)"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>Auto-Generate Barcode</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      id="sku-barcode-input"
                      ref={barcodeInputRef}
                      data-testid="sku-barcode-input"
                      data-scanner-field="barcode"
                      type="text"
                      value={productForm.barcode}
                      onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                        }
                      }}
                      placeholder="Scan or type barcode (e.g. 2040112345674)"
                      className="flex-1 h-10 px-3 bg-white border border-slate-300 rounded-xl text-xs font-mono text-[#09090B] focus:ring-2 focus:ring-blue-500 focus:outline-none"
                    />
                    {isMobilePhone && (
                      <button
                        type="button"
                        onClick={() => setCameraScannerOpen(true)}
                        className="h-10 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition whitespace-nowrap"
                        title="Scan manufacturer packaging barcode with phone rear camera"
                      >
                        <Camera className="w-3.5 h-3.5 text-blue-600" />
                        <span>Scan Camera</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-zinc-500">
                      Type manually, paste, or scan with a USB/Bluetooth barcode gun.
                    </span>
                    <span className="px-2.5 py-0.5 bg-[#10B981]/10 text-[#059669] border border-[#10B981]/30 rounded-md text-[10px] font-mono font-bold inline-flex items-center gap-1 whitespace-nowrap">
                      USB / Bluetooth Scanner Ready
                    </span>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-[#09090B] mb-1.5">Assigned Supplier</label>
                  <select
                    value={productForm.supplier}
                    onChange={(e) => setProductForm({ ...productForm, supplier: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs bg-white text-[#09090B]"
                  >
                    {suppliers.length === 0 && (
                      <option value="">No suppliers registered yet (Optional)</option>
                    )}
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">Cost Price ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">POS Retail Price ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">Stock Count</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.stock}
                    onChange={(e) => setProductForm({ ...productForm, stock: parseInt(e.target.value) || 0 })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">Reorder Alert At</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.reorderLevel}
                    onChange={(e) => setProductForm({ ...productForm, reorderLevel: parseInt(e.target.value) || 1 })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">Expiry Date</label>
                  <input
                    type="date"
                    value={productForm.expiryDate}
                    onChange={(e) => setProductForm({ ...productForm, expiryDate: e.target.value })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {/* VAT Category + Storefront Sync */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">VAT Category</label>
                  <select
                    value={productForm.vatCategory}
                    onChange={(e) => setProductForm({ ...productForm, vatCategory: e.target.value as any })}
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs bg-white font-mono"
                  >
                    <option value="standard_7_5">standard_7_5 (7.5%)</option>
                    <option value="zero_rated">zero_rated (0%)</option>
                    <option value="exempt">exempt (VAT Exempt)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#09090B] mb-1.5">
                    Storefront Price ({currencySymbol} — Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={productForm.storefrontPrice}
                    onChange={(e) => setProductForm({ ...productForm, storefrontPrice: e.target.value })}
                    placeholder="Defaults to POS Price"
                    className="w-full h-10 px-3 border border-[#E4E4E7] rounded-xl text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Collapsible Pack / Crate & Wholesale Pricing Section */}
              <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPackSectionExpanded((prev) => !prev)}
                  data-testid="toggle-pack-wholesale-section-btn"
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-left bg-white border-b border-[#E4E4E7] cursor-pointer"
                >
                  <div>
                    <span className="font-bold text-xs text-[#09090B] block">
                      Pack / Crate &amp; Wholesale Pricing
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      Configure single units, crates/cartons, fractional decimal quantities, wholesale price &amp; warranty
                    </span>
                  </div>
                  {packSectionExpanded ? (
                    <ChevronUp className="w-4 h-4 text-zinc-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-500" />
                  )}
                </button>

                {packSectionExpanded && (
                  <div className="p-3.5 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="sku-base-unit-input"
                          className="block font-semibold text-[#09090B] mb-1"
                        >
                          Single Unit Name
                        </label>
                        <input
                          id="sku-base-unit-input"
                          list="sku-base-unit-options"
                          type="text"
                          value={productForm.baseUnitLabel}
                          onChange={(e) =>
                            setProductForm({
                              ...productForm,
                              baseUnitLabel: e.target.value,
                              unit: e.target.value || 'Unit',
                            })
                          }
                          placeholder="Bottle, Piece, Meter, Bag..."
                          className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white font-mono text-[#09090B]"
                        />
                        <datalist id="sku-base-unit-options">
                          <option value="Unit" />
                          <option value="Bottle" />
                          <option value="Piece" />
                          <option value="Bag" />
                          <option value="Meter" />
                          <option value="Kg" />
                          <option value="Panel" />
                        </datalist>
                      </div>

                      <div>
                        <label
                          htmlFor="sku-wholesale-price-input"
                          className="block font-semibold text-[#09090B] mb-1"
                        >
                          Wholesale Price ({currencySymbol} / Single Unit)
                        </label>
                        <input
                          id="sku-wholesale-price-input"
                          type="number"
                          min="0"
                          value={productForm.wholesalePrice}
                          onChange={(e) =>
                            setProductForm({ ...productForm, wholesalePrice: e.target.value })
                          }
                          placeholder="Optional trade unit price"
                          className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white font-mono tabular-nums text-[#09090B]"
                        />
                      </div>
                    </div>

                    {/* Toggle: Allow Decimal Qty */}
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white border border-[#E4E4E7] cursor-pointer">
                      <div>
                        <span className="font-bold text-[#09090B] block">
                          Allow Decimal Qty (e.g. 2.5 meters / 0.5 kg)
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          Enables fractional quantities at POS checkout for cables, pipes, paint &amp; bulk grain
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={productForm.allowDecimalQty}
                        onChange={(e) =>
                          setProductForm({ ...productForm, allowDecimalQty: e.target.checked })
                        }
                        className="rounded border-zinc-300 text-[#2563EB] cursor-pointer"
                      />
                    </label>

                    {/* Toggle: Age-Restricted Item (Require ID Check) */}
                    <div className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] space-y-2">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <div>
                          <span className="font-bold text-[#09090B] block">
                            Age-Restricted Item (Require ID Check)
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Prompts cashier to verify customer birth date at POS checkout (alcohol, tobacco, restricted items)
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          data-testid="product-age-restricted-toggle"
                          checked={productForm.ageRestricted}
                          onChange={(e) =>
                            setProductForm({ ...productForm, ageRestricted: e.target.checked })
                          }
                          className="rounded border-zinc-300 text-[#E11D48] cursor-pointer"
                        />
                      </label>
                      {productForm.ageRestricted && (
                        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E4E4E7]">
                          <label className="text-[11px] font-semibold text-zinc-600">
                            Minimum Age Required ({activeGlobalCountry.iso2 === 'US' ? 'US default: 21' : 'Default: 18'})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            data-testid="product-min-age-input"
                            value={productForm.minAgeRequired}
                            onChange={(e) =>
                              setProductForm({
                                ...productForm,
                                minAgeRequired: Number(e.target.value) || defaultMinAge,
                              })
                            }
                            className="w-20 px-2.5 py-1 border border-[#E4E4E7] rounded-lg text-xs font-mono font-bold text-center bg-[#F7F7F5] text-[#09090B]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Toggle: Also Sell in Packs / Crates / Cartons */}
                    <div className="p-2.5 rounded-xl bg-white border border-[#E4E4E7] space-y-2.5">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <div>
                          <span className="font-bold text-[#09090B] block">
                            Also Sell in Packs / Crates / Cartons
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            Deducts pack sales directly from the same single-unit inventory pool
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          checked={productForm.alsoSellInPacks}
                          onChange={(e) =>
                            setProductForm({ ...productForm, alsoSellInPacks: e.target.checked })
                          }
                          className="rounded border-zinc-300 text-[#2563EB] cursor-pointer"
                        />
                      </label>

                      {productForm.alsoSellInPacks && (
                        <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#E4E4E7]">
                          <div>
                            <label className="block font-semibold text-[#09090B] mb-1">
                              Pack Name
                            </label>
                            <input
                              list="sku-pack-unit-options"
                              type="text"
                              value={productForm.bulkUnitLabel}
                              onChange={(e) =>
                                setProductForm({ ...productForm, bulkUnitLabel: e.target.value })
                              }
                              placeholder="Crate / Carton / Roll"
                              className="w-full px-2.5 py-1.5 border border-[#E4E4E7] rounded-lg text-xs font-mono bg-[#F7F7F5] text-[#09090B]"
                            />
                            <datalist id="sku-pack-unit-options">
                              <option value="Crate" />
                              <option value="Carton" />
                              <option value="Roll" />
                              <option value="Bundle" />
                              <option value="Pallet" />
                            </datalist>
                          </div>

                          <div>
                            <label className="block font-semibold text-[#09090B] mb-1">
                              Items per Pack
                            </label>
                            <input
                              type="number"
                              min="2"
                              value={productForm.unitsPerBulk}
                              onChange={(e) =>
                                setProductForm({ ...productForm, unitsPerBulk: e.target.value })
                              }
                              placeholder="e.g. 12"
                              className="w-full px-2.5 py-1.5 border border-[#E4E4E7] rounded-lg text-xs font-mono tabular-nums bg-[#F7F7F5] text-[#09090B]"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-[#09090B] mb-1">
                              Full Pack Price ({currencySymbol})
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={productForm.bulkPrice}
                              onChange={(e) =>
                                setProductForm({ ...productForm, bulkPrice: e.target.value })
                              }
                              placeholder="Auto if blank"
                              className="w-full px-2.5 py-1.5 border border-[#E4E4E7] rounded-lg text-xs font-mono tabular-nums bg-[#F7F7F5] text-[#09090B]"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Optional Warranty Period (Months) */}
                    <div>
                      <label
                        htmlFor="sku-warranty-months-input"
                        className="block font-semibold text-[#09090B] mb-1"
                      >
                        Warranty Period (Months — Optional for Solar, Inverters &amp; Hardware)
                      </label>
                      <input
                        id="sku-warranty-months-input"
                        type="number"
                        min="0"
                        value={productForm.warrantyMonths}
                        onChange={(e) =>
                          setProductForm({ ...productForm, warrantyMonths: e.target.value })
                        }
                        placeholder="e.g. 12, 24, or 60 months"
                        className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl text-xs bg-white font-mono tabular-nums text-[#09090B]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Phones, Gadgets, Solar & Hardware: IMEI / Serial Number Tracking */}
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
                      {isSerialNumberVertical(businessVertical)
                        ? 'Track Serial Numbers (Inverters, Batteries, Panels & Power Tools)'
                        : 'Track IMEI / Serial Numbers (Phones, Gadgets & Accessories)'}
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Requires per-unit {isSerialNumberVertical(businessVertical) ? 'Serial Number' : 'IMEI or Serial'} selection at POS checkout &amp; prints on Thermal, PDF &amp; WhatsApp receipts.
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
                        {isSerialNumberVertical(businessVertical)
                          ? 'AVAILABLE SERIAL NUMBERS (COMMA OR LINE SEPARATED)'
                          : 'AVAILABLE IMEI / SERIAL UNITS (COMMA OR LINE SEPARATED)'}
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
                      placeholder={
                        isSerialNumberVertical(businessVertical)
                          ? 'SN-FLC-5K-99201, SN-FLC-5K-99202'
                          : '354829104829101|F2LZN981Q6L, 354829104829102|F2LZN982Q6L'
                      }
                      className="w-full px-3 py-2 bg-white border border-[#E4E4E7] rounded-xl font-mono text-[11px] text-[#09090B] focus:border-[#2563EB] focus:outline-none"
                    />
                    <p className="text-[10px] text-zinc-500">
                      Tip: Scan or paste Serial Number or <span className="font-mono text-[#09090B]">IMEI|SerialNumber</span> pairs.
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

      {/* Module 11: Barcode Camera Scanner Modal (Mobile Phone Only) */}
      {isMobilePhone && (
        <CameraBarcodeScannerModal
          isOpen={cameraScannerOpen}
          onClose={() => setCameraScannerOpen(false)}
          onScan={(scannedCode) => {
            const sym = detectBarcodeSymbology(scannedCode);
            recordExternalScan(scannedCode, 'camera', true);
            updateInventoryHardware({
              lastScannerTestStatus: `Camera ${sym} (${scannedCode})`,
              lastInventoryScan: {
                code: scannedCode,
                symbology: sym,
                timestamp: Date.now(),
                modeLabel: 'Camera',
              },
            });
            setProductForm((prev) => ({ ...prev, barcode: scannedCode }));
            setCameraScannerOpen(false);
          }}
          sampleProducts={products}
          title="Scan Barcode or QR Code"
        />
      )}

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
        initialPresetId={hardwareProfile.inventory.labelPresetId}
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
