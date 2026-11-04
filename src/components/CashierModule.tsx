import React, { useState, useRef, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { PaymentMethod, Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import { matchProductByBarcode, playScannerBeep } from '../utils/barcodeLogic';
import { CheckoutModal } from './CheckoutModal';
import { ThermalReceiptModal } from './ThermalReceiptModal';
import { TransferListenerDrawer } from './TransferListenerDrawer';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import {
  Search,
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  Building2,
  Banknote,
  Split,
  ShieldCheck,
  Radio,
  WifiOff,
  Package,
  Layers,
  ArrowRight,
  Camera,
  Zap,
  CheckCircle,
  Volume2,
} from 'lucide-react';

export const CashierModule: React.FC = () => {
  const {
    products,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    isVatApplied,
    toggleVat,
    cartSubtotal,
    cartVat,
    cartTotal,
    cartCogs,
    terminals,
    completeCheckout,
    receiptModalOrder,
    setReceiptModalOrder,
    unclaimedTransfersCount,
    transfers,
    linkTransferToCart,
    simulateIncomingWebhook,
    isOffline,
    offlineQueue,
    activeBranch,
    activeBranchId,
    requestSupervisorAuthorization,
    activeCheckoutMethod: activePaymentMethod,
    setActiveCheckoutMethod: setActivePaymentMethod,
    isListenerDrawerOpen: isListenerOpen,
    setIsListenerDrawerOpen: setIsListenerOpen,
    countryProfile,
    activeAdapters,
    formatAmount,
  } = usePaySync();

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);

  // Module 11: Barcode Scanner & Continuous Fast-Scan State
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [continuousScanMode, setContinuousScanMode] = useState(false);
  const [continuousScanCount, setContinuousScanCount] = useState(0);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Supervisor Security Override Handlers
  const handleClearCartRequest = () => {
    if (cart.length === 0) return;
    requestSupervisorAuthorization({
      title: 'Supervisor Approval Required: Void Active Cart',
      actionDescription: `Cashier requested basket void for ${cart.length} item(s) totaling ${formatNaira(cartTotal)}.`,
      actionType: 'cart_void',
      amount: cartTotal,
      onAuthorized: () => {
        clearCart();
      },
    });
  };

  const handleRemoveItemRequest = (itemProduct: Product, qty: number) => {
    requestSupervisorAuthorization({
      title: `Supervisor Approval Required: Delete ${itemProduct.name}`,
      actionDescription: `Cashier requested removal of ${qty} unit(s) of ${itemProduct.name}.`,
      actionType: 'item_deletion',
      amount: itemProduct.price * qty,
      onAuthorized: () => {
        removeFromCart(itemProduct.id);
      },
    });
  };

  const handleCustomDiscountRequest = () => {
    if (cart.length === 0) return;
    const discountAmount = Math.round(cartSubtotal * 0.05); // 5% discount
    requestSupervisorAuthorization({
      title: 'Supervisor Approval: 5% Wholesale Courtesy Discount',
      actionDescription: `Authorize 5% discount on bill totaling ${formatNaira(cartTotal)} (Discount: ${formatNaira(discountAmount)}).`,
      actionType: 'custom_discount',
      amount: discountAmount,
      onAuthorized: () => {
        // Logged and verified
      },
    });
  };

  // Checkout Modal and Transfer Listener Drawer state are synced with PaySyncContext

  const categories = [
    'All',
    'Food & Grains',
    'Dairy & Beverages',
    'Toiletries & Household',
    'Drinks & Alcohol',
    'Snacks & Confectionery',
    'Baby & Mothercare',
  ];

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  // Persistent auto-focus on barcode scanner input for hardware USB/Bluetooth laser guns
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Keyboard shortcut listener (F2 to focus barcode scanner or search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Process a Barcode Scan (from Hardware Scanner, Manual Entry, or Camera)
  const processBarcodeScan = (rawCode: string) => {
    const cleanCode = rawCode.trim();
    if (!cleanCode) return;

    const matched = matchProductByBarcode(products, cleanCode);

    if (matched) {
      addToCart(matched, 'single');
      playScannerBeep('success');
      setContinuousScanCount((prev) => prev + 1);
      setBarcodeFeedback(`✓ Scanned: ${matched.name} (${formatNaira(matched.price)})`);
      setBarcodeInput('');
      setTimeout(() => setBarcodeFeedback(null), 3000);

      // In non-continuous mode, if camera scanner is open, close it
      if (!continuousScanMode && isCameraScannerOpen) {
        setIsCameraScannerOpen(false);
      }
    } else {
      playScannerBeep('error');
      setBarcodeFeedback(`❌ Barcode not found in inventory: ${cleanCode}`);
      setTimeout(() => setBarcodeFeedback(null), 3500);
    }

    // Auto re-focus hardware scanner input
    setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 50);
  };

  // Handle Barcode Scan Simulation
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processBarcodeScan(barcodeInput);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Top Banner / Cashier Status */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold">
            01
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">Checkout Counter #01</h2>
              <span className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span>📍</span>
                <span>{activeBranchId === 'all' ? 'Consolidated All Branches' : activeBranch.name}</span>
              </span>
              <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Active Shift: Blessing Okon
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Terminal: {terminals[0]?.name || 'Moniepoint Smart POS'} (SN: {terminals[0]?.serialNumber || 'MP-8839201'})
            </p>
          </div>
        </div>

        {/* Quick Action buttons */}
        <div className="flex items-center gap-2">
          {/* Continuous Scan Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              const nextMode = !continuousScanMode;
              setContinuousScanMode(nextMode);
              if (nextMode) {
                setContinuousScanCount(0);
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer border ${
              continuousScanMode
                ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-sm animate-pulse'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border-slate-300'
            }`}
            title="Keep scanner active in a continuous loop to scan 20+ items back-to-back"
          >
            <Zap className={`w-3.5 h-3.5 ${continuousScanMode ? 'text-white' : 'text-amber-500'}`} />
            <span>Continuous Scan Mode ⚡</span>
            {continuousScanMode && continuousScanCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 bg-white text-amber-700 text-[10px] font-black rounded-full">
                {continuousScanCount}
              </span>
            )}
          </button>

          {/* Transfer Listener Drawer Toggle */}
          <button
            type="button"
            onClick={() => setIsListenerOpen(!isListenerOpen)}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              unclaimedTransfersCount > 0
                ? 'bg-amber-500 text-white hover:bg-amber-600 animate-pulse shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>Transfer Listener</span>
            {unclaimedTransfersCount > 0 && (
              <span className="px-1.5 py-0.2 bg-white text-amber-600 text-[10px] font-black rounded-full">
                {unclaimedTransfersCount} UNVERIFIED
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Product Catalog & Barcode Scanner (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Barcode & Search Controls */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            {/* Barcode Scanner Input */}
            <form onSubmit={handleBarcodeSubmit} className="relative">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan barcode with laser or type SKU (e.g. 6151234567890 or IND-70-SP)..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer transition shadow-xs"
                >
                  Scan
                </button>
                <button
                  type="button"
                  onClick={() => setIsCameraScannerOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer transition shadow-xs whitespace-nowrap"
                  title="Scan barcode using smartphone or tablet camera"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Scan Barcode via Camera</span>
                </button>
              </div>
              {barcodeFeedback && (
                <div
                  className={`mt-2 text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center justify-between ${
                    barcodeFeedback.startsWith('✓')
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  <span>{barcodeFeedback}</span>
                  <span className="text-[10px] text-slate-400 font-mono">Audio Beep 🔔</span>
                </div>
              )}
            </form>

            {/* Keyword Search & Category Filter Pills */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter items by product name, brand, or packing..."
                  className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                />
              </div>

              {/* Category Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 rounded-md whitespace-nowrap transition cursor-pointer text-xs font-medium ${
                      selectedCategory === cat
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredProducts.map((prod) => {
              const isLowStock = prod.stock <= prod.reorderLevel;
              const isOutOfStock = prod.stock === 0;

              return (
                <div
                  key={prod.id}
                  className={`bg-white rounded-xl p-3.5 border transition-all flex flex-col justify-between ${
                    isOutOfStock
                      ? 'border-slate-200 opacity-60'
                      : 'border-slate-200 hover:border-blue-400 hover:shadow-sm'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1 mb-1">
                      <span className="text-[10px] font-mono text-slate-400 uppercase">{prod.sku}</span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                          isOutOfStock
                            ? 'bg-rose-100 text-rose-700'
                            : isLowStock
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isOutOfStock ? 'OUT' : `${prod.stock} in stock`}
                      </span>
                    </div>

                    <h4 className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug">{prod.name}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">{prod.category}</p>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-black text-slate-900 tabular-nums">
                      {formatAmount(prod.price)}
                    </span>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={() => addToCart(prod, 'single')}
                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-200 text-white disabled:text-slate-400 text-xs font-bold rounded-md transition flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Active Cart & Checkout Shield (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Cart Header */}
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-xs uppercase tracking-wider">Active POS Cart</span>
                <span className="bg-blue-600 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full tabular-nums">
                  {cart.reduce((s, i) => s + i.quantity, 0)}
                </span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCartRequest}
                  className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1 transition px-2 py-0.5 rounded hover:bg-rose-50 cursor-pointer"
                  title="Requires Supervisor 4-digit PIN authorization"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Void Cart (PIN)</span>
                </button>
              )}
            </div>

            {/* Cart Items List */}
            <div className="p-4 max-h-[340px] overflow-y-auto space-y-3">
              {cart.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-12 h-12 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
                    <ShoppingCart className="w-6 h-6" />
                  </div>
                  <p className="text-xs font-bold text-slate-700">Cart is Empty</p>
                  <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                    Scan a product barcode or click on an item from the catalog on the left.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={`${item.product.id}-${item.unitType || 'single'}`}
                    className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatAmount(item.product.price)} x {item.quantity}
                      </div>
                    </div>

                    {/* Quantity Selector */}
                    <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (item.quantity === 1) {
                            handleRemoveItemRequest(item.product, 1);
                          } else {
                            updateCartQuantity(item.product.id, -1);
                          }
                        }}
                        className="w-6 h-6 flex items-center justify-center hover:bg-slate-100 text-slate-600 rounded cursor-pointer"
                        title={item.quantity === 1 ? 'Requires supervisor PIN to remove' : 'Reduce quantity'}
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-bold text-slate-900 tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.product.id, 1)}
                        className="w-6 h-6 flex items-center justify-center hover:bg-slate-100 text-slate-600 rounded cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Line Total */}
                    <div className="w-20 text-right font-black text-slate-900 tabular-nums">
                      {formatAmount(item.product.price * item.quantity)}
                    </div>

                    {/* Delete Item with Supervisor PIN */}
                    <button
                      type="button"
                      onClick={() => handleRemoveItemRequest(item.product, item.quantity)}
                      className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition cursor-pointer"
                      title="Requires Supervisor Authorization"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Cart Calculations Summary */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal ({cart.length} items):</span>
                <span className="font-bold text-slate-900 tabular-nums">{formatAmount(cartSubtotal)}</span>
              </div>

              {/* Dynamic Regional VAT Toggle */}
              <div className="flex justify-between items-center text-slate-600">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVatApplied}
                    onChange={toggleVat}
                    className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>
                    {countryProfile.tax.name} ({countryProfile.tax.ratePercent}%)
                  </span>
                </label>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {isVatApplied ? formatAmount(cartVat) : formatAmount(0)}
                </span>
              </div>

              {/* Supervisor Custom Discount Trigger */}
              <div className="flex justify-between items-center text-[11px] text-slate-600 pt-1">
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={handleCustomDiscountRequest}
                  className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Apply Supervisor 5% Discount (PIN)</span>
                </button>
                <span className="text-slate-400 italic">Dual-control</span>
              </div>

              {/* Total Amount Due */}
              <div className="pt-2 border-t border-slate-300 flex items-baseline justify-between">
                <div>
                  <span className="text-sm font-black text-slate-900 uppercase">Amount Due:</span>
                  <p className="text-[10px] text-slate-400">Est. Profit: {formatAmount(cartTotal - cartCogs)}</p>
                </div>
                <span className="text-2xl font-black text-blue-700 tabular-nums">
                  {formatAmount(cartTotal)}
                </span>
              </div>
            </div>

            {/* Dynamic Regional Payment Action Triggers */}
            <div className="p-4 bg-white border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span>Select Payment Channel</span>
                <span className="text-emerald-600 font-medium normal-case">
                  {countryProfile.flag} {countryProfile.name} ({countryProfile.currency})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {activeAdapters.map((adapter) => (
                  <button
                    key={adapter.id}
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => setActivePaymentMethod(adapter.id as any)}
                    className="p-3 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50/90 hover:bg-slate-100/90 text-slate-900 font-bold text-xs flex items-center gap-2.5 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-left"
                  >
                    <div
                      className="w-7 h-7 rounded-lg text-white flex items-center justify-center font-black text-xs shrink-0 shadow-xs"
                      style={{ backgroundColor: adapter.accentColor }}
                    >
                      {adapter.brandName.charAt(0)}
                    </div>
                    <div className="overflow-hidden min-w-0">
                      <div className="truncate text-slate-900 font-bold">{adapter.name}</div>
                      <div className="text-[10px] font-normal text-slate-500 truncate">{adapter.badge}</div>
                    </div>
                  </button>
                ))}
              </div>

              {/* 5. Split Payment Action */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setActivePaymentMethod('split')}
                className="w-full py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
              >
                <Split className="w-4 h-4 text-slate-600" />
                <span>Split Payment (Part Cash / Part POS / Transfer)</span>
              </button>

              <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center gap-2 text-emerald-800 text-[11px]">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  <strong>Anti-Fake Alert Guard:</strong> Thermal receipt is locked until NIBSS/Switch validates.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-out Transfer Listener Drawer */}
      {isListenerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
                <h3 className="font-bold text-xs uppercase tracking-wider">Live Transfer Listener Shield</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsListenerOpen(false)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 rounded bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <TransferListenerDrawer
                transfers={transfers as any}
                activeCartTotal={cartTotal}
                hasActiveCart={cart.length > 0}
                onLinkTransferToCart={(t) => {
                  linkTransferToCart(t as any);
                  setIsListenerOpen(false);
                }}
                onRefreshFeed={() => simulateIncomingWebhook()}
              />
            </div>
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {activePaymentMethod && (
        <CheckoutModal
          items={cart as any}
          subtotal={cartSubtotal}
          vatAmount={cartVat}
          totalAmount={cartTotal}
          isVatApplied={isVatApplied}
          activeMethod={activePaymentMethod as any}
          terminals={terminals as any}
          cashierName="Blessing Okon (Shift 1)"
          onClose={() => setActivePaymentMethod(null)}
          onPaymentSuccess={(order) => {
            completeCheckout(order as any);
            setActivePaymentMethod(null);
          }}
        />
      )}

      {/* Module 11: Mobile / Tablet Camera Barcode Scanner Modal */}
      <CameraBarcodeScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        onScan={(code) => processBarcodeScan(code)}
        continuousMode={continuousScanMode}
        onToggleContinuous={(enabled) => setContinuousScanMode(enabled)}
        sampleProducts={products}
        title="Cashier POS Camera Barcode Scanner"
      />
    </div>
  );
};
