import React, { useState } from 'react';
import { Product, CartItem, ProductCategory, PaymentMethod } from '../types/pos';
import { formatNaira } from '../utils/reconciliation';
import {
  Search,
  Barcode,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Building2,
  Banknote,
  Split,
  ShoppingBag,
  Sparkles,
  ShieldCheck,
  Percent,
} from 'lucide-react';

interface CashierViewProps {
  products: Product[];
  cart: CartItem[];
  onAddToCart: (product: Product) => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onClearCart: () => void;
  subtotal: number;
  vatAmount: number;
  totalAmount: number;
  isVatApplied: boolean;
  onToggleVat: () => void;
  onInitiatePayment: (method: PaymentMethod | 'split') => void;
  onOpenListener: () => void;
  unclaimedTransfersCount: number;
  isOffline?: boolean;
  offlineQueueCount?: number;
}

const CATEGORIES: ProductCategory[] = [
  'All',
  'Groceries',
  'Beverages',
  'Household',
  'Pharmacy',
  'Snacks & Bakery',
];

export const CashierView: React.FC<CashierViewProps> = ({
  products,
  cart,
  onAddToCart,
  onUpdateQuantity,
  onRemoveFromCart,
  onClearCart,
  subtotal,
  vatAmount,
  totalAmount,
  isVatApplied,
  onToggleVat,
  onInitiatePayment,
  onOpenListener,
  unclaimedTransfersCount,
  isOffline = false,
  offlineQueueCount = 0,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  // Filter products by category and search
  const filteredProducts = products.filter((product) => {
    const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
    const matchesSearch =
      product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.barcode.includes(searchQuery) ||
      (product.brand && product.brand.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  // Handle simulated barcode scanner enter or click
  const handleBarcodeSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!barcodeInput.trim()) return;

    const matched = products.find(
      (p) => p.barcode === barcodeInput.trim() || p.id.includes(barcodeInput.trim().toLowerCase())
    );

    if (matched) {
      onAddToCart(matched);
      setScanMessage(`Scanned: ${matched.name}`);
      setBarcodeInput('');
      setTimeout(() => setScanMessage(null), 2500);
    } else {
      setScanMessage(`Barcode not found: ${barcodeInput}`);
      setTimeout(() => setScanMessage(null), 2500);
    }
  };

  const handleSimulateQuickScan = (barcode: string) => {
    const matched = products.find((p) => p.barcode === barcode);
    if (matched) {
      onAddToCart(matched);
      setScanMessage(`Beep! Scanned: ${matched.name}`);
      setTimeout(() => setScanMessage(null), 2500);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6">
      {/* Offline Mode Banner (Pro-Tip #2) */}
      {isOffline && (
        <div className="mb-4 p-3 bg-amber-500 text-slate-950 font-bold rounded-xl flex items-center justify-between gap-3 text-xs shadow-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-950 animate-ping" />
            <span>
              ⚡ OFFLINE MODE ACTIVE: Internet connection disconnected.
            </span>
            <span className="font-normal opacity-90">
              You can keep scanning and completing sales. Receipts generate offline reference codes and auto-sync when online.
            </span>
          </div>
          <span className="bg-slate-950 text-amber-300 px-2.5 py-1 rounded-md text-[11px] font-mono shrink-0">
            {offlineQueueCount} Sales in Local Queue
          </span>
        </div>
      )}
      {/* Transfer Alert banner if customer transferred before checkout */}
      {unclaimedTransfersCount > 0 && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900 font-semibold">
            <ShieldCheck className="w-4 h-4 text-amber-600" />
            <span>
              {unclaimedTransfersCount} Unclaimed Bank Transfer{unclaimedTransfersCount > 1 ? 's' : ''} detected in the Transfer Listener.
            </span>
            <span className="text-amber-700 font-normal">
              Customer already sent money? Link directly to this cart.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenListener}
            className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            Open Listener Shield
          </button>
        </div>
      )}

      {/* Main Split-Screen Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL (60% width -> 7 cols on lg): Catalog & Scanner */}
        <div className="lg:col-span-7 space-y-4">
          {/* Search bar & Barcode Scanner simulation row */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Product search */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search products by name, brand, or code..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50 focus:bg-white transition-all"
                />
              </div>

              {/* Barcode scanner simulator */}
              <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
                <div className="relative">
                  <Barcode className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Barcode input..."
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    className="w-36 pl-8 pr-2 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50 focus:bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                >
                  Scan
                </button>
              </form>
            </div>

            {/* Quick scan simulator pills */}
            <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-1 border-t border-slate-100 flex-wrap">
              <span className="font-semibold text-slate-700 flex items-center gap-1">
                <Barcode className="w-3.5 h-3.5 text-blue-600" />
                <span>Simulate Laser Scan:</span>
              </span>
              <button
                type="button"
                onClick={() => handleSimulateQuickScan('615110001001')}
                className="px-2 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded border border-slate-200 transition-colors cursor-pointer"
              >
                Indomie Carton
              </button>
              <button
                type="button"
                onClick={() => handleSimulateQuickScan('615110001002')}
                className="px-2 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded border border-slate-200 transition-colors cursor-pointer"
              >
                Peak Milk
              </button>
              <button
                type="button"
                onClick={() => handleSimulateQuickScan('615110001003')}
                className="px-2 py-0.5 bg-slate-100 hover:bg-blue-50 hover:text-blue-700 rounded border border-slate-200 transition-colors cursor-pointer"
              >
                Power Oil 3L
              </button>
            </div>

            {scanMessage && (
              <div className="text-xs font-semibold px-2 py-1 bg-blue-50 text-blue-800 rounded border border-blue-200 animate-fade-in">
                {scanMessage}
              </div>
            )}
          </div>

          {/* Category Tabs (Segmented control) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredProducts.map((product) => {
              const inCartItem = cart.find((i) => i.product.id === product.id);

              return (
                <div
                  key={product.id}
                  onClick={() => onAddToCart(product)}
                  className={`bg-white p-3.5 rounded-xl border transition-all cursor-pointer select-none flex flex-col justify-between hover:shadow-md hover:-translate-y-0.5 relative ${
                    inCartItem ? 'border-blue-500 ring-1 ring-blue-500/20' : 'border-slate-200'
                  }`}
                >
                  {inCartItem && (
                    <span className="absolute top-2 right-2 bg-blue-600 text-white font-bold text-[10px] w-5 h-5 rounded-full flex items-center justify-center tabular-nums shadow-xs">
                      {inCartItem.quantity}
                    </span>
                  )}

                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      {product.brand || product.category}
                    </div>
                    <h3 className="font-bold text-slate-900 text-xs sm:text-sm mt-0.5 leading-snug line-clamp-2">
                      {product.name}
                    </h3>
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                        {formatNaira(product.price)}
                      </div>
                      <div className="text-[10px] text-slate-400">Per {product.unit}</div>
                    </div>

                    <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-colors">
                      <Plus className="w-4 h-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT PANEL (40% width -> 5 cols on lg): Active Cart & Smart Checkout */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 flex flex-col h-full sticky top-20">
          {/* Cart Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-blue-700" />
              <h2 className="font-bold text-slate-900 text-base">Active Cart</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                ({cart.reduce((c, i) => c + i.quantity, 0)} items)
              </span>
            </div>

            {cart.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Itemized Cart List */}
          <div className="py-3 flex-1 overflow-y-auto max-h-[380px] space-y-2.5">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-slate-400 space-y-2">
                <ShoppingBag className="w-10 h-10 mx-auto opacity-30" />
                <p className="text-xs font-medium">Cart is empty. Tap items or scan barcodes.</p>
              </div>
            ) : (
              cart.map((item) => {
                const lineTotal = item.product.price * item.quantity;
                return (
                  <div
                    key={item.product.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {formatNaira(item.product.price)} each
                      </div>
                    </div>

                    {/* Quantity controls */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.product.id, -1)}
                        className="w-6 h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-200 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center font-bold font-mono tabular-nums text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.product.id, 1)}
                        className="w-6 h-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-200 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-extrabold text-slate-900 tabular-nums">
                        {formatNaira(lineTotal)}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveFromCart(item.product.id)}
                        className="text-[10px] text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pricing Calculation Summary */}
          <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span className="font-semibold tabular-nums text-slate-900">{formatNaira(subtotal)}</span>
            </div>

            <div className="flex items-center justify-between text-slate-600">
              <div className="flex items-center gap-1.5">
                <span>VAT (7.5%):</span>
                <button
                  type="button"
                  onClick={onToggleVat}
                  className={`text-[10px] px-1.5 py-0.5 rounded font-semibold cursor-pointer ${
                    isVatApplied
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {isVatApplied ? 'Enabled' : 'Tax Exempt'}
                </button>
              </div>
              <span className="font-semibold tabular-nums text-slate-900">{formatNaira(vatAmount)}</span>
            </div>

            <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
              <span className="text-sm font-bold text-slate-900">Total Payable:</span>
              <span className="text-2xl font-black text-slate-900 tabular-nums tracking-tight">
                {formatNaira(totalAmount)}
              </span>
            </div>
          </div>

          {/* 5 Payment Action Buttons */}
          <div className="pt-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {/* Button 1: Moniepoint POS */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => onInitiatePayment('moniepoint_pos')}
                className={`py-3 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                  cart.length > 0
                    ? 'bg-[#0357EE] hover:bg-blue-700 text-white cursor-pointer active:scale-98'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Push Moniepoint POS</span>
              </button>

              {/* Button 2: OPay POS */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => onInitiatePayment('opay_pos')}
                className={`py-3 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                  cart.length > 0
                    ? 'bg-[#00B875] hover:bg-emerald-600 text-white cursor-pointer active:scale-98'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>Push OPay POS</span>
              </button>
            </div>

            {/* Button 3: Dynamic Bank Transfer */}
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => onInitiatePayment('bank_transfer')}
              className={`w-full py-3 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                cart.length > 0
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer active:scale-98'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Dynamic Bank Transfer (Instant NIP)</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              {/* Button 4: Cash */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => onInitiatePayment('cash')}
                className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all border ${
                  cart.length > 0
                    ? 'bg-slate-800 hover:bg-slate-900 text-white border-slate-800 cursor-pointer active:scale-98'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span>Cash Payment</span>
              </button>

              {/* Button 5: Split Payment Engine */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => onInitiatePayment('split')}
                className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all border ${
                  cart.length > 0
                    ? 'bg-white hover:bg-slate-50 text-slate-800 border-slate-300 cursor-pointer active:scale-98'
                    : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                }`}
              >
                <Split className="w-4 h-4" />
                <span>Split Payment</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
