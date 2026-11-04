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
} from 'lucide-react';
import { PredictiveRestockBanner } from './copilot/PredictiveRestockBanner';
import { MarginSentinelBanner } from './copilot/MarginSentinelBanner';
import { VoiceStockIntakeModal } from './copilot/VoiceStockIntakeModal';
import { calculateMarginHealth } from '../utils/aiCopilotLogic';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { PrintBarcodeLabelModal } from './PrintBarcodeLabelModal';
import { BulkCSVImportModal } from './BulkCSVImportModal';
import { generateEAN13Barcode, playScannerBeep } from '../utils/barcodeLogic';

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
    branches,
    activeBranchId,
    setActiveBranchId,
    activeBranch,
    stockTransfers,
    transferStockBetweenBranches,
    marginThreshold,
    updateShelfPriceOneClick,
  } = usePaySync();

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'low' | 'out'>('all');
  const searchBarRef = useRef<HTMLInputElement | null>(null);

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const [grnModalOpen, setGrnModalOpen] = useState(false);
  const [adjustmentModalOpen, setAdjustmentModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'catalog' | 'transfers' | 'grn' | 'adjustments'>('catalog');

  // Module 11: Barcode & Rapid SKU Modals
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [printLabelModalProduct, setPrintLabelModalProduct] = useState<Product | null>(null);
  const [bulkImportModalOpen, setBulkImportModalOpen] = useState(false);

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
    stock: 10,
    reorderLevel: 5,
    unit: 'Pieces',
    expiryDate: '2027-12-31',
    supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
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
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesStatus =
      stockStatusFilter === 'all'
        ? true
        : stockStatusFilter === 'low'
        ? p.stock <= p.reorderLevel && p.stock > 0
        : p.stock === 0;

    return matchesSearch && matchesCat && matchesStatus;
  });

  // Metrics
  const totalInventoryValue = products.reduce((sum, p) => sum + p.costPrice * p.stock, 0);
  const totalRetailValue = products.reduce((sum, p) => sum + p.price * p.stock, 0);
  const totalUnitsInStock = products.reduce((sum, p) => sum + p.stock, 0);
  const lowStockCount = products.filter((p) => p.stock <= p.reorderLevel).length;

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

  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductForm({
      name: '',
      sku: `SKU-${Math.floor(100 + Math.random() * 900)}`,
      barcode: generateEAN13Barcode('615'),
      category: 'Food & Grains',
      costPrice: 2000,
      price: 2600,
      stock: 20,
      reorderLevel: 5,
      unit: 'Pieces',
      expiryDate: '2027-12-31',
      supplier: suppliers[0]?.name || 'Dufil Prima Foods Plc',
    });
    setProductModalOpen(true);
  };

  const handleBulkImport = (newItems: Omit<Product, 'id'>[]) => {
    newItems.forEach((item) => {
      addProduct({
        ...item,
        branchStock: {
          ikeja: Math.round(item.stock * 0.45),
          alaba: Math.round(item.stock * 0.38),
          uyo: Math.max(1, item.stock - Math.round(item.stock * 0.45) - Math.round(item.stock * 0.38)),
        },
      });
    });
    playScannerBeep('success');
  };

  const handleOpenEditProduct = (prod: Product) => {
    setEditingProduct(prod);
    setProductForm({
      name: prod.name,
      sku: prod.sku,
      barcode: prod.barcode || '',
      category: prod.category,
      costPrice: prod.costPrice,
      price: prod.price,
      stock: prod.stock,
      reorderLevel: prod.reorderLevel,
      unit: prod.unit,
      expiryDate: prod.expiryDate || '2027-12-31',
      supplier: prod.supplier || suppliers[0]?.name,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const productPayload = {
      ...productForm,
      category: productForm.category as any,
      sellingPrice: productForm.price,
      price: productForm.price,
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
    const prod = products.find((p) => p.id === transferForm.productId);
    if (!prod) return;

    if (transferForm.fromBranchId === transferForm.toBranchId) {
      alert('Source and destination branches must be different.');
      return;
    }

    const available = prod.branchStock?.[transferForm.fromBranchId as 'ikeja' | 'alaba' | 'uyo'] ?? prod.stock;
    if (transferForm.quantity > available) {
      alert(`Cannot transfer ${transferForm.quantity} units. Only ${available} units available at origin branch.`);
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
          <h1 className="text-xl font-bold text-slate-900">Inventory & Supplier Procurement</h1>
          <p className="text-xs text-slate-500">
            Real-time multi-counter stock deduction, distributor GRN restock & shrinkage audit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Inter-Branch Transfer Button */}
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
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Inter-Branch Transfer</span>
          </button>

          {/* Restock GRN Button */}
          <button
            type="button"
            onClick={() => setGrnModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <Truck className="w-4 h-4" />
            <span>Receive Stock (GRN)</span>
          </button>

          {/* Stock Adjustment Button */}
          <button
            type="button"
            onClick={() => setAdjustmentModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Audit / Shrinkage</span>
          </button>

          {/* Voice Stock Intake AI Button */}
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
            title="Add inventory using natural speech voice notes"
          >
            <Mic className="w-4 h-4" />
            <span>Voice Intake</span>
          </button>

          {/* Bulk CSV / Excel Import */}
          <button
            type="button"
            onClick={() => setBulkImportModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
            title="Import multiple products via CSV spreadsheet (Alt+I)"
          >
            <Upload className="w-4 h-4 text-blue-600" />
            <span>Bulk Import CSV</span>
          </button>

          {/* Add Product Button */}
          <button
            type="button"
            onClick={handleOpenAddProduct}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer"
            title="Create single product SKU (Alt+N)"
          >
            <Plus className="w-4 h-4" />
            <span>Add New SKU</span>
          </button>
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

      {/* Agent 2 (Module 8): Inflation & Margin Sentinel Banner */}
      <MarginSentinelBanner compact />

      {/* Agent 2 (Module 7): Smart Predictive Restock Banner */}
      <PredictiveRestockBanner limit={3} />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-semibold uppercase">Total Inventory (Cost)</div>
          <div className="text-xl font-black text-slate-900 tabular-nums mt-1">
            {formatNaira(totalInventoryValue)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Est. Retail: {formatNaira(totalRetailValue)}</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-semibold uppercase">Total Units in Stock</div>
          <div className="text-xl font-black text-slate-900 tabular-nums mt-1">
            {totalUnitsInStock.toLocaleString()} <span className="text-xs font-normal text-slate-500">items</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Across {products.length} registered SKUs</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-amber-700 font-semibold uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
            <span>Low Stock Warnings</span>
          </div>
          <div className="text-xl font-black text-amber-600 tabular-nums mt-1">
            {lowStockCount} <span className="text-xs font-normal text-slate-500">SKUs</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Below reorder threshold</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-blue-700 font-semibold uppercase flex items-center gap-1">
            <Truck className="w-3.5 h-3.5 text-blue-500" />
            <span>Active Suppliers</span>
          </div>
          <div className="text-xl font-black text-blue-700 tabular-nums mt-1">
            {suppliers.length} <span className="text-xs font-normal text-slate-500">Distributors</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Dufil, NBL, Flour Mills, Fidson</div>
        </div>
      </div>

      {/* Navigation Tabs (Master Catalog vs Inter-Branch Transfers vs GRN Ledger vs Shrinkage Logs) */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('catalog')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'catalog' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Master SKU Catalog ({products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('transfers')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'transfers' ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          <span>Inter-Branch Transfers ({stockTransfers.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('grn')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'grn' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          <span>Goods Received Notes / GRN ({purchaseOrders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('adjustments')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'adjustments' ? 'bg-blue-600 text-white shadow-xs' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Shrinkage & Audit Trail ({stockAdjustments.length})</span>
        </button>
      </div>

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
                  {totalUnitsInStock}
                </span>
              </button>
              {branches.map((b) => {
                const isSelected = activeBranchId === b.id;
                const branchTotal = products.reduce((acc, p) => acc + (p.branchStock?.[b.id as 'ikeja' | 'alaba' | 'uyo'] ?? 0), 0);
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
              Active Context: <strong className="text-slate-800">{activeBranchId === 'all' ? 'All Locations' : activeBranch.name}</strong>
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
                  placeholder="Search SKU, Product Name, or Barcode (F2)..."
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
                    stockStatusFilter === 'low' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-slate-900'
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

          {/* 3. Products Table with exact requested columns */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-200">
                  <th className="py-3 px-4">SKU / Barcode</th>
                  <th className="py-3 px-4">Product Name</th>
                  <th className="py-3 px-4">Category</th>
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
                      {/* 1. SKU */}
                      <td className="py-3 px-4 font-mono">
                        <div className="font-bold text-slate-900">{prod.sku}</div>
                        <div className="text-[10px] text-slate-400">{prod.barcode}</div>
                      </td>

                      {/* 2. Product Name */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{prod.name}</div>
                        <div className="text-[10px] text-slate-400">{prod.supplier}</div>
                      </td>

                      {/* 3. Category */}
                      <td className="py-3 px-4">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium border border-slate-200">
                          {prod.category}
                        </span>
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
                                ? 'bg-amber-100 text-amber-800 border-amber-300'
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
                              className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition shadow-xs cursor-pointer font-mono tabular-nums"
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
                                ? 'bg-amber-100 text-amber-700 border border-amber-200'
                                : 'bg-blue-100 text-blue-800 border border-blue-200'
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
                              ? 'bg-rose-100 text-rose-700'
                              : isLow
                              ? 'bg-amber-100 text-amber-700'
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
                              ? 'bg-amber-100 text-amber-800 animate-pulse'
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
                            ? 'bg-amber-100 text-amber-800'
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

      {/* MODAL 1: ADD / EDIT PRODUCT */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="font-bold text-sm">
                {editingProduct ? 'Edit Inventory SKU' : 'Create New Inventory SKU'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4 text-xs">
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">SKU Code</label>
                  <input
                    type="text"
                    required
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">Barcode (EAN-13)</label>
                    <button
                      type="button"
                      onClick={() => {
                        const newEan = generateEAN13Barcode('615');
                        setProductForm({ ...productForm, barcode: newEan });
                      }}
                      className="text-[10px] text-blue-600 hover:text-blue-800 font-bold hover:underline cursor-pointer flex items-center gap-0.5"
                      title="Generate official 13-digit Nigerian EAN-13 Barcode (615 prefix)"
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Auto-Generate SKU Barcode</span>
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={productForm.barcode}
                      onChange={(e) => setProductForm({ ...productForm, barcode: e.target.value })}
                      placeholder="6151234567890"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setCameraScannerOpen(true)}
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition shadow-2xs"
                      title="Scan manufacturer packaging barcode with device camera"
                    >
                      <Camera className="w-3.5 h-3.5 text-blue-600" />
                      <span>Scan Barcode</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={productForm.category}
                    onChange={(e) => setProductForm({ ...productForm, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    <option value="Food & Grains">Food & Grains</option>
                    <option value="Dairy & Beverages">Dairy & Beverages</option>
                    <option value="Toiletries & Household">Toiletries & Household</option>
                    <option value="Drinks & Alcohol">Drinks & Alcohol</option>
                    <option value="Snacks & Confectionery">Snacks & Confectionery</option>
                    <option value="Baby & Mothercare">Baby & Mothercare</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Supplier</label>
                  <select
                    value={productForm.supplier}
                    onChange={(e) => setProductForm({ ...productForm, supplier: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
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
                  <label className="block font-semibold text-slate-700 mb-1">Cost Price (₦)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm({ ...productForm, costPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Selling Retail Price (₦)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.price}
                    onChange={(e) => setProductForm({ ...productForm, price: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Stock Count</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={productForm.stock}
                    onChange={(e) => setProductForm({ ...productForm, stock: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Reorder Alert At</label>
                  <input
                    type="number"
                    min="1"
                    value={productForm.reorderLevel}
                    onChange={(e) => setProductForm({ ...productForm, reorderLevel: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={productForm.expiryDate}
                    onChange={(e) => setProductForm({ ...productForm, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs transition"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: GOODS RECEIVED NOTE (GRN) */}
      {grnModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-emerald-800 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5" />
                <h3 className="font-bold text-sm">Goods Received Note (GRN Restock)</h3>
              </div>
              <button
                type="button"
                onClick={() => setGrnModalOpen(false)}
                className="text-emerald-200 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGRN} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Distributor / Supplier *</label>
                <select
                  value={grnForm.supplierId}
                  onChange={(e) => setGrnForm({ ...grnForm, supplierId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Lead Time: {s.leadTimeDays}d)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Distributor Invoice / Waybill No.</label>
                <input
                  type="text"
                  required
                  value={grnForm.invoiceNumber}
                  onChange={(e) => setGrnForm({ ...grnForm, invoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono uppercase"
                />
              </div>

              {/* Restocked Item Selector */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="font-bold text-slate-800 text-[11px] uppercase">Delivery Items Received</div>
                <div>
                  <label className="block text-slate-600 mb-1">Product SKU</label>
                  <select
                    value={grnForm.items[0].productId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setGrnForm({
                        ...grnForm,
                        items: [
                          {
                            productId: e.target.value,
                            quantityReceived: grnForm.items[0].quantityReceived,
                            costPerUnit: prod?.costPrice || 1000,
                          },
                        ],
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Current Stock: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">Quantity Received</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={grnForm.items[0].quantityReceived}
                      onChange={(e) =>
                        setGrnForm({
                          ...grnForm,
                          items: [
                            {
                              ...grnForm.items[0],
                              quantityReceived: parseInt(e.target.value) || 1,
                            },
                          ],
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Agreed Unit Cost (₦)</label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={grnForm.items[0].costPerUnit}
                      onChange={(e) =>
                        setGrnForm({
                          ...grnForm,
                          items: [
                            {
                              ...grnForm.items[0],
                              costPerUnit: parseFloat(e.target.value) || 0,
                            },
                          ],
                        })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
                  <span className="font-semibold text-slate-700">Total Invoice Cost:</span>
                  <span className="font-black text-slate-900 tabular-nums">
                    {formatNaira(grnForm.items[0].quantityReceived * grnForm.items[0].costPerUnit)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Status</label>
                  <select
                    value={grnForm.paymentStatus}
                    onChange={(e) => setGrnForm({ ...grnForm, paymentStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                  >
                    <option value="paid">Fully Paid</option>
                    <option value="partial">Partial Payment (Creditor)</option>
                    <option value="unpaid">Credit (Pay Later)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount Paid Out (₦)</label>
                  <input
                    type="number"
                    min="0"
                    value={grnForm.amountPaid}
                    onChange={(e) => setGrnForm({ ...grnForm, amountPaid: parseFloat(e.target.value) || 0 })}
                    placeholder="Enter paid amount"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs tabular-nums"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setGrnModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs transition"
                >
                  Accept Delivery & Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: STOCK ADJUSTMENT & SHRINKAGE */}
      {adjustmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw className="w-5 h-5 text-amber-400" />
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

      {/* Module 11: Thermal Barcode Sticker Print Modal (58mm / 80mm) */}
      <PrintBarcodeLabelModal
        isOpen={!!printLabelModalProduct}
        onClose={() => setPrintLabelModalProduct(null)}
        product={printLabelModalProduct}
        storeName={activeBranchId === 'all' ? 'PaySync Retail Supermarket' : activeBranch.name}
      />

      {/* Module 11: Bulk CSV / Excel Spreadsheet SKU Importer */}
      <BulkCSVImportModal
        isOpen={bulkImportModalOpen}
        onClose={() => setBulkImportModalOpen(false)}
        onImport={handleBulkImport}
      />
    </div>
  );
};
