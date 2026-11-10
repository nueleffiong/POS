import React, { useState, useRef, useEffect } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessVerticalType, PaymentMethod, Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
import { matchProductByBarcode, playScannerBeep } from '../utils/barcodeLogic';
import { BUSINESS_VERTICAL_CONFIGS } from '../utils/multiVerticalLogic';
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
  Coins,
  LogOut,
  Clock,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { calculateShiftDiscrepancy } from '../utils/rbacLogic';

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
    claimIncomingTransfer,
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
    currentUser,
    activeShiftSession,
    startCashierShift,
    endCashierShift,
    logout,
    activeOrderType,
    setActiveOrderType,
    registeredBankAccounts,
    customers,
    selectedPosCustomer,
    setSelectedPosCustomer,
    registerOrLookupCustomer,
    giftCards,
    lastMultichannelNotification,
    confirmInstantPosPayment,
    businessVertical,
    setBusinessVertical,
    customCategories,
  } = usePaySync();

  // POS Customer Lookup, Loyalty Points Redemption & Gift Card State
  const [customerPhoneSearch, setCustomerPhoneSearch] = useState<string>('');
  const [redeemLoyaltyPoints, setRedeemLoyaltyPoints] = useState<boolean>(false);
  const [giftCardCodeInput, setGiftCardCodeInput] = useState<string>('');
  const [instantPaymentChannel, setInstantPaymentChannel] = useState<PaymentMethod>('moniepoint_pos');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [posVerticalFilter, setPosVerticalFilter] = useState<BusinessVerticalType | 'all'>('all');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);
  const [mobilePosPane, setMobilePosPane] = useState<'catalog' | 'cart'>('catalog');

  // Module 11: Barcode Scanner & Continuous Fast-Scan State
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [continuousScanMode, setContinuousScanMode] = useState(false);
  const [continuousScanCount, setContinuousScanCount] = useState(0);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [isShiftInitModalOpen, setIsShiftInitModalOpen] = useState(
    () => !activeShiftSession || activeShiftSession.status !== 'active'
  );
  const [shiftFloatInput, setShiftFloatInput] = useState('10000');
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [closeCountedCash, setCloseCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [isLogoutPromptOpen, setIsLogoutPromptOpen] = useState(false);

  useEffect(() => {
    if (!activeShiftSession || activeShiftSession.status !== 'active') {
      setIsShiftInitModalOpen(true);
    }
  }, [activeShiftSession]);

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

  // Dynamic Categories based on selected Vertical Filter
  const activeVerticalCats =
    posVerticalFilter === 'all'
      ? Array.from(
          new Set([
            ...BUSINESS_VERTICAL_CONFIGS[businessVertical].defaultCategories,
            ...customCategories,
            ...products.map((p) => p.category),
          ])
        )
      : BUSINESS_VERTICAL_CONFIGS[posVerticalFilter].defaultCategories;

  const categories = ['All', ...activeVerticalCats];

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.variantMeta && p.variantMeta.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesVertical =
      posVerticalFilter === 'all' || !p.businessType || p.businessType === posVerticalFilter;
    return matchesSearch && matchesCat && matchesVertical;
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
              <h2 className="text-sm font-bold text-slate-900">
                {activeShiftSession?.terminalIdentifier || 'Moniepoint Terminal #1'}
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                {BUSINESS_VERTICAL_CONFIGS[businessVertical].label} Mode
              </span>
              <span className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span>📍</span>
                <span>
                  {activeBranchId === 'all'
                    ? 'Consolidated All Branches'
                    : `${activeBranch.name} (Mgr: ${activeBranch.managerName || 'Assigned'})`}
                </span>
              </span>

              {activeShiftSession && activeShiftSession.status === 'active' ? (
                <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full flex items-center gap-1.5 border border-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>
                    Active Shift: {activeShiftSession.cashierName} (Float: ₦
                    {activeShiftSession.startingFloat.toLocaleString()})
                  </span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsShiftInitModalOpen(true)}
                  className="text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer hover:bg-amber-200 transition animate-pulse"
                >
                  <Lock className="w-3 h-3 text-amber-700" />
                  <span>Till Locked: Initialize Starting Float</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 font-mono">
              Shift Bank Vault:{' '}
              <strong className="text-slate-900">
                {activeShiftSession?.assignedBankName || registeredBankAccounts[0]?.bankName || 'Moniepoint MFB'} •{' '}
                {activeShiftSession?.assignedBankAccountNumber ||
                  registeredBankAccounts[0]?.accountNumber ||
                  '8093829104'}
              </strong>{' '}
              ({activeShiftSession?.assignedBankAccountName || 'EKO MEGA SUPERMARKET LTD'})
              {activeShiftSession && (
                <span className="ml-2 font-medium text-slate-700 font-sans">
                  • Shift Cash:{' '}
                  <strong className="text-emerald-600 font-mono">
                    +₦{activeShiftSession.totalCashSales.toLocaleString()}
                  </strong>{' '}
                  | Expected in Drawer:{' '}
                  <strong className="text-slate-900 font-mono">
                    ₦{(activeShiftSession.startingFloat + activeShiftSession.totalCashSales).toLocaleString()}
                  </strong>
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Quick Action buttons */}
        <div className="flex items-center gap-2">
          {/* Shift Float & Drawer Reconciliation Actions */}
          {activeShiftSession && activeShiftSession.status === 'active' ? (
            <button
              type="button"
              onClick={() => {
                const expected = activeShiftSession.startingFloat + activeShiftSession.totalCashSales;
                setCloseCountedCash(expected.toString());
                setCloseNotes('');
                setIsCloseShiftModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer bg-slate-900 hover:bg-slate-800 text-white shadow-xs"
              title="Close drawer and reconcile counted cash"
            >
              <Coins className="w-3.5 h-3.5 text-emerald-400" />
              <span>End Shift & Close Drawer</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsShiftInitModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Initialize Shift Float</span>
            </button>
          )}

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

          {/* Cashier Log Out Button */}
          <button
            type="button"
            onClick={() => {
              if (activeShiftSession && activeShiftSession.status === 'active') {
                setIsLogoutPromptOpen(true);
              } else {
                logout();
              }
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition cursor-pointer bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 hover:border-rose-300 shadow-2xs"
            title="Log out of cashier session"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-600" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Fast Toggle Bar: Catalog vs Active Cart (< lg) */}
      <div className="lg:hidden mb-4 grid grid-cols-2 gap-2 bg-white p-1.5 rounded-xl border border-[#E2E8F0] shadow-xs">
        <button
          type="button"
          onClick={() => setMobilePosPane('catalog')}
          className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            mobilePosPane === 'catalog'
              ? 'bg-[#0F172A] text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Package className="w-4 h-4 text-emerald-400" />
          <span>Product Catalog ({filteredProducts.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePosPane('cart')}
          className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
            mobilePosPane === 'cart'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>
            Cart ({cart.reduce((s, i) => s + i.quantity, 0)}) • {formatAmount(cartTotal)}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Product Catalog & Barcode Scanner (7 cols) */}
        <div className={`lg:col-span-7 space-y-4 ${mobilePosPane === 'cart' ? 'hidden lg:block' : 'block'}`}>
          {/* Barcode & Search Controls */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            {/* Multi-Vertical Store Mode Switcher Bar */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 overflow-x-auto">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
                  Store Vertical:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPosVerticalFilter('all');
                    setSelectedCategory('All');
                  }}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer shrink-0 ${
                    posVerticalFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Store SKUs
                </button>
                {(Object.keys(BUSINESS_VERTICAL_CONFIGS) as BusinessVerticalType[]).map((vKey) => {
                  const cfg = BUSINESS_VERTICAL_CONFIGS[vKey];
                  const isSelected = posVerticalFilter === vKey;
                  return (
                    <button
                      key={vKey}
                      type="button"
                      onClick={() => {
                        setPosVerticalFilter(vKey);
                        setBusinessVertical(vKey);
                        setSelectedCategory('All');
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold transition cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {cfg.label}
                    </button>
                  );
                })}
              </div>
            </div>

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
                    placeholder="Scan barcode with laser or type SKU (e.g. 6151234567890 or PHM-AUG-625)..."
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
                  placeholder="Filter items by product name, brand, dosage, size, or packing..."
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
                    <div className="flex flex-wrap items-center gap-1 mt-1">
                      <span className="text-[10px] text-slate-500">{prod.category}</span>
                      {prod.brand && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                          {prod.brand}
                        </span>
                      )}
                    </div>
                    {prod.variantMeta && (
                      <div className="mt-1 text-[10px] font-mono text-blue-700 bg-blue-50/80 border border-blue-100 px-1.5 py-0.5 rounded truncate">
                        {prod.variantMeta}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-black text-slate-900 font-mono tabular-nums">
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
        <div className={`lg:col-span-5 space-y-4 ${mobilePosPane === 'catalog' ? 'hidden lg:block' : 'block'}`}>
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

            {/* Multi-Industry Order Type Mode Switcher (Retail | Dine-In | Takeaway) */}
            <div className="px-4 py-2 bg-slate-100 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Order Mode:
              </span>
              <div className="grid grid-cols-3 gap-1.5 flex-1 max-w-xs">
                {(
                  [
                    { id: 'retail', label: 'Retail' },
                    { id: 'dine_in', label: 'Dine-In' },
                    { id: 'takeaway', label: 'Takeaway' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setActiveOrderType(mode.id)}
                    className={`py-1 px-2 rounded text-[11px] font-bold transition cursor-pointer border ${
                      activeOrderType === mode.id
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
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

              {/* Customer Lookup & Loyalty Points / Gift Card Redemption Panel */}
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Customer Loyalty & Gift Card Lookup
                  </span>
                  {selectedPosCustomer && (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                      {selectedPosCustomer.loyaltyPointsBalance.toLocaleString()} pts (₦
                      {(selectedPosCustomer.loyaltyPointsBalance * 10).toLocaleString()})
                    </span>
                  )}
                </div>

                {/* Quick Customer Selector + Phone Search */}
                <div className="flex items-center gap-1.5">
                  <select
                    value={selectedPosCustomer?.id || ''}
                    onChange={(e) => {
                      const found = customers.find((c) => c.id === e.target.value) || null;
                      setSelectedPosCustomer(found);
                    }}
                    className="flex-1 text-xs font-semibold border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="">Walk-in Customer (No Loyalty Tag)</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} • {c.phoneNumber} ({c.loyaltyPointsBalance} pts)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Lookup phone (e.g. 08031234567)"
                    value={customerPhoneSearch}
                    onChange={(e) => setCustomerPhoneSearch(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-[#E2E8F0] rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customerPhoneSearch.trim()) return;
                      registerOrLookupCustomer({
                        fullName: `VIP Customer (${customerPhoneSearch.slice(-4)})`,
                        phoneNumber: customerPhoneSearch.trim(),
                      });
                      setCustomerPhoneSearch('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Tag Phone
                  </button>
                </div>

                {/* Redeem Loyalty Points Checkbox */}
                {selectedPosCustomer && selectedPosCustomer.loyaltyPointsBalance > 0 && (
                  <label className="flex items-center justify-between p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-semibold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={redeemLoyaltyPoints}
                        onChange={(e) => setRedeemLoyaltyPoints(e.target.checked)}
                        className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      />
                      <span>Redeem Loyalty Points (Max 50% of bill)</span>
                    </span>
                    <span className="font-mono font-bold text-emerald-700">
                      -
                      {formatAmount(
                        Math.min(
                          selectedPosCustomer.loyaltyPointsBalance * 10,
                          Math.floor(cartTotal * 0.5)
                        )
                      )}
                    </span>
                  </label>
                )}

                {/* Gift Card Redemption Input */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Gift Card Code (e.g. GIFT-EKO-25K)"
                    value={giftCardCodeInput}
                    onChange={(e) => setGiftCardCodeInput(e.target.value.toUpperCase())}
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono font-bold uppercase border border-[#E2E8F0] rounded-lg bg-white"
                  />
                  {giftCards
                    .filter((g) => !g.isRedeemed)
                    .slice(0, 2)
                    .map((gc) => (
                      <button
                        key={gc.id}
                        type="button"
                        onClick={() => setGiftCardCodeInput(gc.code)}
                        className="px-2 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-[10px] font-mono font-bold cursor-pointer"
                      >
                        {gc.code}
                      </button>
                    ))}
                </div>
              </div>

              {/* Total Amount Due */}
              <div className="pt-2 border-t border-slate-300 flex items-baseline justify-between">
                <div>
                  <span className="text-sm font-black text-slate-900 uppercase">Amount Due:</span>
                  {currentUser?.role !== 'cashier' ? (
                    <p className="text-[10px] text-slate-400">Est. Profit: {formatAmount(cartTotal - cartCogs)}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400">
                      {activeShiftSession?.terminalIdentifier || 'Moniepoint Terminal #1'} • Cashier Shift
                    </p>
                  )}
                </div>
                <span className="text-2xl font-black text-blue-700 tabular-nums font-mono">
                  {formatAmount(cartTotal)}
                </span>
              </div>
            </div>

            {/* Active Shift Account Display & Instant Payment Logging */}
            <div className="p-4 bg-white border-t border-slate-200 space-y-3">
              {/* Shift Account & Terminal Banner */}
              <div className="p-3 rounded-xl bg-[#0A0F1D] text-white border border-slate-800 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase text-emerald-400 font-bold">
                  <span>Active Shift Terminal: {activeShiftSession?.terminalIdentifier || 'Moniepoint Terminal #1'}</span>
                  <span>SHIFT VAULT</span>
                </div>
                <div className="text-xs font-mono font-bold text-white flex items-center justify-between">
                  <span>
                    {activeShiftSession?.assignedBankName || registeredBankAccounts[0]?.bankName || 'Moniepoint MFB'}
                  </span>
                  <span className="text-emerald-400 tracking-wider">
                    {activeShiftSession?.assignedBankAccountNumber ||
                      registeredBankAccounts[0]?.accountNumber ||
                      '8093829104'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  {activeShiftSession?.assignedBankAccountName || 'EKO MEGA SUPERMARKET LTD - IKEJA SHIFT 1'}
                </div>
              </div>

              {/* Shift Warning Guard */}
              {(!activeShiftSession || activeShiftSession.status !== 'active') && (
                <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between text-xs text-amber-950 font-medium mb-1">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Drawer Float not initialized. Declare starting cash to unlock.</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShiftInitModalOpen(true)}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold rounded-lg transition cursor-pointer"
                  >
                    Open Drawer
                  </button>
                </div>
              )}

              {/* Primary Instant Payment Confirmation ("Confirm Payment") */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {(
                    [
                      { id: 'moniepoint_pos', label: 'POS Terminal' },
                      { id: 'bank_transfer', label: 'Shift Transfer' },
                      { id: 'cash', label: 'Cash Drawer' },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setInstantPaymentChannel(ch.id)}
                      className={`py-1.5 px-2 rounded-lg font-bold border transition cursor-pointer ${
                        instantPaymentChannel === ch.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0 || !activeShiftSession || activeShiftSession.status !== 'active'}
                  onClick={async () => {
                    await confirmInstantPosPayment({
                      paymentMethod: instantPaymentChannel,
                      redeemLoyaltyPoints,
                      giftCardCode: giftCardCodeInput,
                    });
                    setRedeemLoyaltyPoints(false);
                    setGiftCardCodeInput('');
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer shadow-xs"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Confirm Payment & Unlock ESC/POS Receipt</span>
                </button>
              </div>

              {lastMultichannelNotification && (
                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900 font-medium">
                  ✓ {lastMultichannelNotification.summaryText}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  disabled={cart.length === 0 || !activeShiftSession || activeShiftSession.status !== 'active'}
                  onClick={() => setActivePaymentMethod('cash')}
                  className="p-2.5 rounded-xl border border-[#E2E8F0] hover:border-emerald-400 bg-emerald-50/60 hover:bg-emerald-50 text-slate-900 font-bold text-xs flex flex-col gap-0.5 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-left"
                >
                  <div className="text-slate-900 font-bold">Cash Calculator</div>
                  <div className="text-[10px] font-normal text-slate-500">Physical Till Change</div>
                </button>

                <button
                  type="button"
                  disabled={cart.length === 0 || !activeShiftSession || activeShiftSession.status !== 'active'}
                  onClick={() => setActivePaymentMethod('nibss_transfer')}
                  className="p-2.5 rounded-xl border border-[#E2E8F0] hover:border-blue-400 bg-blue-50/60 hover:bg-blue-50 text-slate-900 font-bold text-xs flex flex-col gap-0.5 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-left"
                >
                  <div className="text-slate-900 font-bold">Bank Transfer</div>
                  <div className="text-[10px] font-normal text-slate-500">Shift Bank Display</div>
                </button>

                <button
                  type="button"
                  disabled={cart.length === 0 || !activeShiftSession || activeShiftSession.status !== 'active'}
                  onClick={() => setActivePaymentMethod('split')}
                  className="p-2.5 rounded-xl border border-[#E2E8F0] hover:border-slate-400 bg-slate-50 text-slate-900 font-bold text-xs flex flex-col gap-0.5 transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-left"
                >
                  <div className="text-slate-900 font-bold">Split Tender</div>
                  <div className="text-[10px] font-normal text-slate-500">Part Cash / POS</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Sticky Cart Bar above Bottom Nav (< lg) */}
      <div className="lg:hidden fixed bottom-14 inset-x-0 z-30 px-3 pointer-events-none">
        <div className="max-w-lg mx-auto bg-[#0F172A] text-white rounded-xl p-3 border border-slate-700 shadow-xl flex items-center justify-between gap-3 pointer-events-auto">
          <div>
            <div className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
              Active Basket ({cart.reduce((s, i) => s + i.quantity, 0)} items)
            </div>
            <div className="text-base font-mono font-extrabold text-white tabular-nums">
              {formatAmount(cartTotal)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobilePosPane(mobilePosPane === 'catalog' ? 'cart' : 'catalog')}
            className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>{mobilePosPane === 'catalog' ? 'View Cart & Checkout →' : '← Back to Products'}</span>
          </button>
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
                onClaimTransferAtomic={async (t) => {
                  const res = await claimIncomingTransfer(t.id);
                  if (res.success) {
                    setIsListenerOpen(false);
                  }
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
          cashierName={activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon (Shift 1)'}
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

      {/* Module 15: Mandatory Shift Initialization Modal */}
      {isShiftInitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <Coins className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Initialize Cash Drawer Float</h3>
                  <p className="text-[11px] text-slate-500">Till Opening Declaration</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShiftInitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier:</span>
                <strong className="text-slate-900">{currentUser?.name || 'Blessing Okon'}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Branch:</span>
                <strong className="text-slate-900">{activeBranch.name}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Assigned Counter:</span>
                <strong className="text-slate-900">Checkout Counter #01</strong>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Declared Starting Cash Drawer Float (₦) *
              </label>
              <input
                type="number"
                min={0}
                max={500000}
                value={shiftFloatInput}
                onChange={(e) => setShiftFloatInput(e.target.value)}
                placeholder="10000"
                className="w-full text-xl font-bold px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Count the physical float bills placed in your drawer tray before starting transactions.
              </p>
            </div>

            {/* Quick Presets */}
            <div>
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">
                Quick Float Presets
              </span>
              <div className="grid grid-cols-4 gap-2 text-xs">
                {['5000', '10000', '20000', '50000'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setShiftFloatInput(preset)}
                    className={`py-1.5 px-2 rounded-lg border font-semibold transition cursor-pointer text-center ${
                      shiftFloatInput === preset
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 hover:border-slate-300 text-slate-700'
                    }`}
                  >
                    ₦{Number(preset).toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsShiftInitModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const floatAmount = Number(shiftFloatInput) || 0;
                  startCashierShift({
                    startingFloat: floatAmount,
                    counterName: 'Checkout Counter #01',
                    cashierName: currentUser?.name || 'Blessing Okon',
                  });
                  setIsShiftInitModalOpen(false);
                }}
                className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-sm transition cursor-pointer"
              >
                🔓 Open Till & Start Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Module 15: Shift Closing & Physical Cash Reconciliation Modal */}
      {isCloseShiftModalOpen && activeShiftSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center font-bold">
                  <Coins className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">End Shift & Close Drawer</h3>
                  <p className="text-[11px] text-slate-500">Physical Cash Count & Reconciliation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCloseShiftModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>

            {(() => {
              const expectedCash = activeShiftSession.startingFloat + activeShiftSession.totalCashSales;
              const counted = Number(closeCountedCash) || 0;
              const { discrepancy, discrepancyType, formattedVariance, isFlaggedAuditRequired } =
                calculateShiftDiscrepancy(expectedCash, counted);

              return (
                <div className="space-y-4">
                  {/* Financial Audit Summary */}
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cashier:</span>
                      <strong className="text-slate-900">{activeShiftSession.cashierName}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Starting Drawer Float:</span>
                      <strong className="text-slate-900">₦{activeShiftSession.startingFloat.toLocaleString()}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Shift Cash Sales:</span>
                      <strong className="text-emerald-600">+₦{activeShiftSession.totalCashSales.toLocaleString()}</strong>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 text-slate-500 text-[11px]">
                      <span>Bank Transfers & POS Card Sales:</span>
                      <span>₦{(activeShiftSession.totalTransferSales + activeShiftSession.totalPosSales).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                      <span className="text-slate-900">Expected Physical Cash in Till:</span>
                      <span className="text-slate-900 font-black">₦{expectedCash.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Physical Cash Counted Input */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Counted Physical Cash in Drawer (₦) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={closeCountedCash}
                      onChange={(e) => setCloseCountedCash(e.target.value)}
                      placeholder="0"
                      className="w-full text-xl font-bold px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  {/* Discrepancy Indicator Banner */}
                  <div
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs font-semibold ${
                      discrepancyType === 'balanced'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : discrepancyType === 'shortage'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <span>Reconciliation Result:</span>
                    <span className="font-bold">{formattedVariance}</span>
                  </div>

                  {isFlaggedAuditRequired && (
                    <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>
                        <strong>Audit Flag:</strong> Cash discrepancy exceeds ₦2,000 threshold. Supervisor explanation is required.
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Closing Shift Notes & Handover Remarks
                    </label>
                    <input
                      type="text"
                      value={closeNotes}
                      onChange={(e) => setCloseNotes(e.target.value)}
                      placeholder="e.g. All terminal receipts balanced against batch slips."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsCloseShiftModalOpen(false)}
                      className="w-full sm:w-auto px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                    >
                      Cancel
                    </button>
                    <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          endCashierShift(counted, closeNotes);
                          setIsCloseShiftModalOpen(false);
                        }}
                        className="w-full sm:w-auto px-4 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-xs transition cursor-pointer"
                        title="Reconcile drawer and remain ready on counter"
                      >
                        Finalize & Clock Out
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          endCashierShift(counted, closeNotes);
                          setIsCloseShiftModalOpen(false);
                          logout();
                        }}
                        className="w-full sm:w-auto px-4 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                        title="Reconcile drawer and immediately log out"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Finalize & Log Out</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Active Shift Logout Warning Prompt Modal */}
      {isLogoutPromptOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Active Cash Drawer Session Open</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  You currently have an active till shift with a declared float of <strong>₦{activeShiftSession?.startingFloat.toLocaleString()}</strong>.
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="font-semibold">Recommended Retail Procedure:</div>
              <p className="text-[11px] text-amber-800">
                Reconcile physical cash in your drawer before signing out so your shift handover report matches your batch receipts.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsLogoutPromptOpen(false);
                  if (activeShiftSession) {
                    const expected = activeShiftSession.startingFloat + activeShiftSession.totalCashSales;
                    setCloseCountedCash(expected.toString());
                    setCloseNotes('');
                    setIsCloseShiftModalOpen(true);
                  }
                }}
                className="flex-1 px-4 py-2.5 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-emerald-400" />
                <span>Reconcile Drawer First</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLogoutPromptOpen(false);
                  logout();
                }}
                className="px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Force Sign Out</span>
              </button>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={() => setIsLogoutPromptOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Cancel and stay on till
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
