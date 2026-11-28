import React, { useState, useMemo } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { Product } from '../types/paysync';
import {
  StorefrontCartItem,
  buildStorefrontWhatsAppOrderUrl,
  getPublicStorefrontDomainUrl,
  formatStorefrontSlug,
} from '../utils/liteTierAndStorefrontLogic';
import { getProductDisplayImageUrl } from '../utils/imageStorage';
import { GLOBAL_CURRENCIES_LIST } from '../data/globalLocaleRegistry';
import { convertCurrencyAmount, formatMoney } from '../utils/formatMoney';
import {
  ShoppingBag,
  Search,
  Plus,
  Minus,
  Trash2,
  Send,
  Store,
  MapPin,
  Phone,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  Copy,
  ExternalLink,
  Landmark,
  Truck,
  Package,
  X,
} from 'lucide-react';

interface PublicMiniStorefrontScreenProps {
  branchIdOverride?: string;
}

export const PublicMiniStorefrontScreen: React.FC<PublicMiniStorefrontScreenProps> = ({
  branchIdOverride,
}) => {
  const {
    products,
    branches,
    activeBranch,
    currentTenant,
    currentRoute,
    navigateTo,
    formatAmount,
    activeCurrencyCode,
    registeredBankAccounts,
    subscription,
  } = usePaySync();

  const [buyerCurrencyCode, setBuyerCurrencyCode] = useState<string>(activeCurrencyCode || 'USD');
  const formatBuyerAmount = (baseAmount: number) => {
    const baseCode = activeCurrencyCode || 'USD';
    if (!buyerCurrencyCode || buyerCurrencyCode === baseCode) {
      return formatAmount(baseAmount);
    }
    const converted = convertCurrencyAmount(baseAmount, baseCode, buyerCurrencyCode);
    return formatMoney(converted, buyerCurrencyCode);
  };

  // Resolve branch from URL (/store/[branch_id]) or active branch
  const resolvedBranch = useMemo(() => {
    const pathSegment = currentRoute.startsWith('/store/')
      ? currentRoute.replace('/store/', '').split('/')[0]
      : branchIdOverride;
    if (pathSegment) {
      const found = branches.find(
        (b) =>
          b.id.toLowerCase() === pathSegment.toLowerCase() ||
          b.code.toLowerCase() === pathSegment.toLowerCase()
      );
      if (found) return found;
    }
    return activeBranch || branches[0];
  }, [currentRoute, branchIdOverride, branches, activeBranch]);

  const activeBankVault = useMemo(() => {
    return (
      registeredBankAccounts.find((acc) => acc.branchId === resolvedBranch?.id && acc.isActive) ||
      registeredBankAccounts[0]
    );
  }, [registeredBankAccounts, resolvedBranch]);

  // Catalog limited to 300 SKUs for Lite Tier
  const syncedProducts = useMemo(() => {
    const maxCap = subscription.tier === 'Starter' ? 300 : 10000;
    return products.slice(0, maxCap).filter((p) => p.stock > 0);
  }, [products, subscription.tier]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [cart, setCart] = useState<StorefrontCartItem[]>(() => {
    const first = products.find((p) => p.stock > 0);
    return first ? [{ product: first, quantity: 1 }] : [];
  });

  // Customer Checkout Fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [dispatchedOrderModal, setDispatchedOrderModal] = useState<{
    whatsappUrl: string;
    messageText: string;
    subtotal: number;
    itemCount: number;
  } | null>(null);
  const [copiedOrderText, setCopiedOrderText] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    syncedProducts.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [syncedProducts]);

  const filteredCatalog = useMemo(() => {
    return syncedProducts.filter((p) => {
      const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchesSearch =
        !searchQuery.trim() ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesCat && matchesSearch;
    });
  }, [syncedProducts, selectedCategory, searchQuery]);

  const addToStorefrontCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: Math.min(product.stock, i.quantity + 1) }
            : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId
            ? { ...i, quantity: Math.min(i.product.stock, Math.max(0, i.quantity + delta)) }
            : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartSubtotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const unitPrice = item.product.sellingPrice || item.product.price;
      return sum + unitPrice * item.quantity;
    }, 0);
  }, [cart]);

  const totalItemsInCart = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  const merchantWhatsAppPhone =
    currentTenant.mbiteWhatsappPhone ||
    resolvedBranch?.managerPhone ||
    resolvedBranch?.phone ||
    '08028889900';
  const customSlug = currentTenant.mbiteCustomSlug || formatStorefrontSlug(currentTenant.businessName);
  const publicStorefrontUrl = `mbite.store/${customSlug}`;
  const isStorePaused = currentTenant.mbiteStorefrontStatus === 'paused';

  const handleCompleteWhatsAppOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || isStorePaused) return;

    const orderPayload = buildStorefrontWhatsAppOrderUrl({
      storeName: currentTenant.businessName,
      branchName: resolvedBranch?.name || 'Main Store Outlet',
      branchId: resolvedBranch?.id || 'ikeja',
      merchantWhatsAppPhone,
      customerName: customerName.trim() || 'Online Storefront Customer',
      customerPhone: customerPhone.trim() || 'Not provided',
      deliveryMode,
      deliveryAddress: deliveryAddress.trim(),
      customerNote: customerNote.trim(),
      items: cart,
      currency: buyerCurrencyCode || activeCurrencyCode || 'USD',
      shiftBankName: activeBankVault?.bankName || 'Primary Bank Account',
      shiftBankAccountNumber: activeBankVault?.accountNumber || '',
      domainPrefix: 'mbite',
    });

    setDispatchedOrderModal(orderPayload);
  };

  const handleCopyWhatsAppOrder = () => {
    if (!dispatchedOrderModal) return;
    navigator.clipboard?.writeText(dispatchedOrderModal.messageText);
    setCopiedOrderText(true);
    setTimeout(() => setCopiedOrderText(false), 2500);
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Storefront Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-white border-b border-slate-800 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center font-extrabold text-white shrink-0 shadow-xs">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                  {currentTenant.businessName}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-mono text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" /> MBITE VERIFIED
                </span>
                {isStorePaused && (
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-[10px] font-bold">
                    PAUSED
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 font-mono">
                <span className="text-emerald-400 font-bold">{publicStorefrontUrl}</span>
                <span className="text-slate-600">•</span>
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <MapPin className="w-3 h-3 text-rose-400" />
                  <span>{resolvedBranch?.name}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Buyer Display Currency"
              data-testid="storefront-currency-selector"
              value={buyerCurrencyCode}
              onChange={(e) => setBuyerCurrencyCode(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-mono font-bold cursor-pointer focus:outline-none"
            >
              {GLOBAL_CURRENCIES_LIST.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => navigateTo('/app/dashboard/mbite', 'storefront_settings')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
              <span>Storefront Control Center</span>
            </button>
            <div className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-mono font-extrabold inline-flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>
                {totalItemsInCart} items • {formatBuyerAmount(cartSubtotal)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Grid: Left 8 Cols Catalog, Right 4 Cols WhatsApp Cart */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Live Synced Product Catalog */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {/* Storefront Info Banner */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold uppercase">
                  LIVE AUTO-SYNCED INVENTORY ({syncedProducts.length} SKUs)
                </span>
                <span className="text-xs text-slate-500 font-mono">
                  WhatsApp Desk: {merchantWhatsAppPhone}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Add items to your basket below and click <strong>Complete Order via WhatsApp</strong> for instant pickup or doorstep delivery.
              </p>
            </div>
            {activeBankVault && (
              <div className="px-3 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] shrink-0">
                <div className="font-bold text-slate-700 flex items-center gap-1">
                  <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Direct Bank Transfer Vault:</span>
                </div>
                <div className="font-mono font-extrabold text-slate-900">
                  {activeBankVault.bankName} • {activeBankVault.accountNumber}
                </div>
              </div>
            )}
          </div>

          {/* Search & Category Filter Bar */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search store catalog by product name, brand, or SKU..."
                className="w-full pl-9 pr-4 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-xs font-medium text-slate-900 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                    selectedCategory === cat
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-[#F8FAFC] text-slate-600 border-[#E2E8F0] hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCatalog.map((product) => {
              const unitPrice = product.sellingPrice || product.price;
              const inCartItem = cart.find((i) => i.product.id === product.id);
              const imgSrc = getProductDisplayImageUrl(product);
              return (
                <div
                  key={product.id}
                  className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden flex flex-col justify-between hover:border-slate-300 transition shadow-2xs group"
                >
                  {/* Visual Product Thumbnail (h-48 w-full object-cover rounded-t-xl) */}
                  <div className="relative h-48 w-full bg-[#F1F5F9] overflow-hidden border-b border-[#E2E8F0]">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={product.name}
                        className="h-48 w-full object-cover rounded-t-xl group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      /* Clean, branded category placeholder icon with neutral slate background */
                      <div className="h-48 w-full flex flex-col items-center justify-center gap-2 text-slate-400 bg-slate-100 rounded-t-xl">
                        <div className="w-12 h-12 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-slate-400 shadow-2xs">
                          <Package className="w-6 h-6 text-slate-400" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          {product.category || 'Retail Item'}
                        </span>
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5">
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/95 backdrop-blur-xs text-slate-800 border border-slate-200 shadow-2xs">
                        {product.sku}
                      </span>
                    </div>
                    <div className="absolute top-2.5 right-2.5">
                      <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-50/95 backdrop-blur-xs px-2 py-0.5 rounded-md border border-emerald-200 shadow-2xs">
                        {product.stock} in stock
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 break-words leading-snug">
                        {product.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                        <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
                          {product.category}
                        </span>
                        {product.brand && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-semibold">
                            {product.brand}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="font-mono font-black text-sm sm:text-base text-slate-900 tabular-nums">
                        {formatBuyerAmount(unitPrice)}
                      </div>
                      {inCartItem ? (
                        <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(product.id, -1)}
                            className="w-5 h-5 rounded bg-white border border-emerald-200 flex items-center justify-center text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            aria-label={`Decrease quantity of ${product.name}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-extrabold text-xs text-emerald-950 px-1 tabular-nums">
                            {inCartItem.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(product.id, 1)}
                            className="w-5 h-5 rounded bg-white border border-emerald-200 flex items-center justify-center text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            aria-label={`Increase quantity of ${product.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToStorefrontCart(product)}
                          className="px-3 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition"
                        >
                          <Plus className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Add to Cart</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 4 Columns: Customer Cart & One-Click WhatsApp Ordering */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 sticky top-20 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">Your Shopping Basket</h2>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-xs font-extrabold">
              {totalItemsInCart} items
            </span>
          </div>

          {cart.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs font-bold text-slate-700">Your storefront basket is empty</p>
              <p className="text-[11px] text-slate-500">
                Select products from the catalog to build your WhatsApp order.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => {
                const unitPrice = item.product.sellingPrice || item.product.price;
                const cartImg = getProductDisplayImageUrl(item.product);
                return (
                  <div
                    key={item.product.id}
                    className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      {cartImg ? (
                        <img
                          src={cartImg}
                          alt={item.product.name}
                          className="w-10 h-10 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-slate-100 border border-[#E2E8F0] flex items-center justify-center shrink-0">
                          <Package className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 truncate">{item.product.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {formatBuyerAmount(unitPrice)} × {item.quantity}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.product.id, -1)}
                        className="w-6 h-6 rounded bg-white border border-[#E2E8F0] flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono font-bold text-xs w-5 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.product.id, 1)}
                        className="w-6 h-6 rounded bg-white border border-[#E2E8F0] flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Order Total Summary */}
          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Items Subtotal ({totalItemsInCart}):</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatBuyerAmount(cartSubtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm font-extrabold text-slate-900 pt-1.5 border-t border-[#E2E8F0]">
              <span>Order Total:</span>
              <span className="font-mono text-base text-emerald-700 tabular-nums">
                {formatBuyerAmount(cartSubtotal)}
              </span>
            </div>
          </div>

          {/* Customer Details & One-Click WhatsApp Submit */}
          <form onSubmit={handleCompleteWhatsAppOrder} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeliveryMode('delivery')}
                className={`py-2 px-3 rounded-lg border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  deliveryMode === 'delivery'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Delivery</span>
              </button>
              <button
                type="button"
                onClick={() => setDeliveryMode('pickup')}
                className={`py-2 px-3 rounded-lg border font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  deliveryMode === 'pickup'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-slate-600'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>In-Store Pickup</span>
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Your Full Name *</label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Mrs. Funke Akindele"
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">WhatsApp / Phone Number *</label>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 0803 123 4567"
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900 font-semibold"
              />
            </div>

            {deliveryMode === 'delivery' && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Delivery Address *</label>
                <input
                  type="text"
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street address, landmark & area"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
                />
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">Order Note (Optional)</label>
              <input
                type="text"
                value={customerNote}
                onChange={(e) => setCustomerNote(e.target.value)}
                placeholder="e.g. Call on arrival at gate"
                className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
              />
            </div>

            {isStorePaused && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 text-xs font-bold">
                ⚠️ Storefront Checkout is currently paused by the merchant. Please check back shortly.
              </div>
            )}

            <button
              type="submit"
              disabled={cart.length === 0 || isStorePaused}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition shadow-sm"
            >
              <Send className="w-4 h-4 shrink-0" />
              <span>{isStorePaused ? 'Store Checkout Paused' : 'Complete Order via WhatsApp'}</span>
            </button>
          </form>
        </div>
      </main>

      {/* WhatsApp Order Dispatch Preview & Direct Redirect Modal */}
      {dispatchedOrderModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="whatsapp-order-dispatch-title"
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold block">
                    ONE-CLICK WHATSAPP ORDER READY
                  </span>
                  <h3 id="whatsapp-order-dispatch-title" className="text-sm font-extrabold">
                    Redirecting Order to {currentTenant.businessName} WhatsApp Inbox
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDispatchedOrderModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 flex items-center justify-between">
                <div>
                  <div className="font-bold">Merchant WhatsApp Hotline:</div>
                  <div className="font-mono text-[11px]">{merchantWhatsAppPhone}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase text-emerald-700 font-bold">Order Value</div>
                  <div className="font-mono text-sm font-black">
                    {formatBuyerAmount(dispatchedOrderModal.subtotal)}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-slate-700">Formatted WhatsApp Order Payload:</span>
                  <button
                    type="button"
                    onClick={handleCopyWhatsAppOrder}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-800 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedOrderText ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                </div>
                <pre className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11px] text-slate-800 whitespace-pre-wrap max-h-56 overflow-y-auto leading-relaxed">
                  {dispatchedOrderModal.messageText}
                </pre>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setDispatchedOrderModal(null)}
                  className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                >
                  Back to Store
                </button>
                <a
                  href={dispatchedOrderModal.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in WhatsApp Inbox (wa.me)</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
