import React, { useMemo, useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  evaluateSkuCapacityGuard,
  getPublicStorefrontDomainUrl,
  formatStorefrontSlug,
} from '../utils/liteTierAndStorefrontLogic';
import { ProductImageUpload } from './ProductImageUpload';
import { getProductDisplayImageUrl } from '../utils/imageStorage';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  Store,
  Globe,
  ExternalLink,
  Copy,
  Check,
  Package,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Phone,
  Landmark,
  CheckCircle2,
  Eye,
  ToggleLeft,
  ToggleRight,
  Share2,
  Smartphone,
  Radio,
  Flame,
  ArrowRight,
  TrendingUp,
  Search,
  X,
} from 'lucide-react';
import { resolveMbiteStorefrontUrl } from '../utils/ecosystemLinksLogic';

export const StorefrontSettingsScreen: React.FC = () => {
  const {
    products,
    addProduct,
    activeBranch,
    currentTenant,
    setCurrentTenant,
    subscription,
    navigateTo,
    formatAmount,
    activeCurrencyCode,
    registeredBankAccounts,
    updateBranch,
  } = usePaySync();

  const currencySymbol = getCurrencySymbol(activeCurrencyCode);

  // Store status: Live / Online vs Paused
  const [storeStatus, setStoreStatus] = useState<'live' | 'paused'>(
    currentTenant.mbiteStorefrontStatus || 'live'
  );

  // WhatsApp routing number
  const [whatsappNumber, setWhatsappNumber] = useState(
    currentTenant.mbiteWhatsappPhone || activeBranch.managerPhone || activeBranch.phone || '+234 802 888 9900'
  );

  // Store custom slug or branding
  const defaultSlug = formatStorefrontSlug(currentTenant.businessName);
  const [customSlug, setCustomSlug] = useState(currentTenant.mbiteCustomSlug || defaultSlug);

  // Preferred public domain format: mbite.store vs paysyncos.store
  const [domainPrefix, setDomainPrefix] = useState<'mbite' | 'paysync'>('mbite');

  const [storeTagline, setStoreTagline] = useState(
    currentTenant.mbiteWelcomeMessage ||
      'Order genuine groceries, pharmacy essentials & household items with instant WhatsApp checkout.'
  );
  const [allowPickup, setAllowPickup] = useState(true);
  const [allowDelivery, setAllowDelivery] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Quick Add SKU to Storefront Form
  const [newSkuName, setNewSkuName] = useState('');
  const [newSkuCode, setNewSkuCode] = useState('');
  const [newSkuCategory, setNewSkuCategory] = useState('Provisions');
  const [newSkuPrice, setNewSkuPrice] = useState('4500');
  const [newSkuStock, setNewSkuStock] = useState('25');
  const [newSkuImageUrl, setNewSkuImageUrl] = useState('');
  const [catalogSearchQuery, setCatalogSearchQuery] = useState('');

  const filteredCatalogProducts = useMemo(() => {
    const q = catalogSearchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (prod) =>
        prod.name.toLowerCase().includes(q) ||
        prod.sku.toLowerCase().includes(q) ||
        prod.category.toLowerCase().includes(q) ||
        (prod.barcode && prod.barcode.toLowerCase().includes(q)) ||
        (prod.brand && prod.brand.toLowerCase().includes(q)) ||
        (prod.variantMeta && prod.variantMeta.toLowerCase().includes(q))
    );
  }, [products, catalogSearchQuery]);

  const skuGuard = evaluateSkuCapacityGuard(subscription.tier, products.length, 1);
  const activeSlug = formatStorefrontSlug(customSlug || currentTenant.businessName);
  const publicMbiteUrl = `mbite.store/${activeSlug}`;
  const publicPaySyncUrl = `paysyncos.store/${activeSlug}`;
  const currentPublicUrl = domainPrefix === 'mbite' ? publicMbiteUrl : publicPaySyncUrl;
  const branchStorePath = `/store/${activeBranch.id}` as const;

  const activeBank =
    registeredBankAccounts.find((b) => b.branchId === activeBranch.id && b.isActive) ||
    registeredBankAccounts[0];

  const handleCopyStoreLink = (urlToCopy?: string) => {
    const target = urlToCopy || `https://${currentPublicUrl}`;
    navigator.clipboard?.writeText(target);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleToggleStoreStatus = () => {
    const nextStatus = storeStatus === 'live' ? 'paused' : 'live';
    setStoreStatus(nextStatus);
    setCurrentTenant({
      ...currentTenant,
      mbiteStorefrontStatus: nextStatus,
    });
    setSavedNotice(
      nextStatus === 'live'
        ? `✓ Mbite Storefront is now LIVE! Customers can browse and submit WhatsApp orders.`
        : `⚠️ Mbite Storefront is now PAUSED. Customer checkout is temporarily suspended.`
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateBranch(activeBranch.id, {
      managerPhone: whatsappNumber,
    });
    setCurrentTenant({
      ...currentTenant,
      mbiteStorefrontStatus: storeStatus,
      mbiteWhatsappPhone: whatsappNumber,
      mbiteCustomSlug: activeSlug,
      mbiteWelcomeMessage: storeTagline,
    });
    setSavedNotice(
      `✓ Mbite Storefront configuration saved & synced to https://${currentPublicUrl} (${products.length} SKUs auto-synced).`
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  const handleQuickAddStorefrontProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuGuard.allowed) {
      setSavedNotice(skuGuard.upgradeMessage);
      return;
    }
    if (!newSkuName.trim()) return;

    const priceNum = Number(newSkuPrice) || 1000;
    const stockNum = Number(newSkuStock) || 10;
    const code = newSkuCode.trim() || `SKU-${Math.floor(1000 + Math.random() * 9000)}`;

    addProduct({
      name: newSkuName.trim(),
      sku: code,
      barcode: `615${Math.floor(1000000000 + Math.random() * 9000000000)}`,
      category: newSkuCategory as any,
      price: priceNum,
      sellingPrice: priceNum,
      costPrice: Math.round(priceNum * 0.8),
      stock: stockNum,
      reorderLevel: 5,
      unit: 'Unit',
      expiryDate: '2027-12-31',
      imageUrl: newSkuImageUrl,
      image_url: newSkuImageUrl,
    });

    setNewSkuName('');
    setNewSkuCode('');
    setNewSkuImageUrl('');
    setSavedNotice(
      `✓ Added "${newSkuName.trim()}" (${code}) to Inventory & instantly published to ${currentPublicUrl}`
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Ecosystem Header & Switcher Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold uppercase flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              NATIVE ECOSYSTEM MODULE • INCLUDED IN LITE &amp; PRO PLANS
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              • Direct WhatsApp Selling Engine
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white shadow-xs shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                <span>Mbite Storefront</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono font-bold">
                  v2.0
                </span>
              </h1>
              <p className="text-xs sm:text-sm font-medium text-emerald-700">
                Your instant mobile catalog &amp; WhatsApp selling engine.
              </p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl pt-1">
            Zero-duplicate inventory sync: update prices or quantities once in MbiteOS and they immediately update on your mobile storefront. Customers order via WhatsApp with pre-calculated totals and delivery notes.
          </p>
        </div>

        {/* Live Status Pill & Quick Launch Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Store Status Toggle */}
          <button
            type="button"
            onClick={handleToggleStoreStatus}
            className={`px-3 py-2 rounded-lg border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
              storeStatus === 'live'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            }`}
            title="Toggle store between Live and Paused"
          >
            {storeStatus === 'live' ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>Store: Live / Online</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Store: Paused</span>
              </>
            )}
          </button>

          {/* Copy Link Button */}
          <button
            type="button"
            onClick={() => handleCopyStoreLink()}
            className="px-3.5 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-800 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied Link!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Copy Link ({currentPublicUrl})</span>
              </>
            )}
          </button>

          {/* Launch Independent Standalone Mbite Storefront */}
          <a
            href={resolveMbiteStorefrontUrl({
              includeSso: true,
              ssoMerchant: {
                businessName: currentTenant.businessName,
                bankName: registeredBankAccounts[0]?.bankName,
                accountNumber: registeredBankAccounts[0]?.accountNumber,
                accountName: registeredBankAccounts[0]?.accountName,
                email: activeBranch.managerEmail,
                phone: currentTenant.mbiteWhatsappPhone || activeBranch.phone,
                currencyCode: activeCurrencyCode,
              },
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
            <span>Open Mbite Storefront Standalone ↗</span>
          </a>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{savedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            className="text-emerald-800 hover:text-emerald-950 font-mono"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Grid: Storefront Control Center + 300-SKU Capacity & Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 6 Columns: Mbite Storefront Control Center */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                1. Storefront Control Center &amp; Link Hub
              </h2>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
              AUTO-SYNC ACTIVE
            </span>
          </div>

          {/* Store Status Card */}
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                  Public Store Visibility Status
                </span>
                <span className="text-slate-500 text-[11px]">
                  {storeStatus === 'live'
                    ? 'Catalog is published and accepting WhatsApp checkout.'
                    : 'Checkout is temporarily disabled. Visitors see maintenance message.'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleStoreStatus}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                  storeStatus === 'live'
                    ? 'bg-emerald-600 text-white border-emerald-700'
                    : 'bg-slate-200 text-slate-700 border-slate-300'
                }`}
              >
                {storeStatus === 'live' ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                <span>{storeStatus === 'live' ? 'Live / Online' : 'Paused'}</span>
              </button>
            </div>
          </div>

          {/* Custom Link Hub & Social Sharing Box */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-slate-950 text-white border border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Custom Link Hub &amp; Social Routing
                </span>
              </div>
              <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-md border border-slate-700">
                <button
                  type="button"
                  onClick={() => setDomainPrefix('mbite')}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                    domainPrefix === 'mbite'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  mbite.store
                </button>
                <button
                  type="button"
                  onClick={() => setDomainPrefix('paysync')}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition cursor-pointer ${
                    domainPrefix === 'paysync'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  paysyncos.store
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 bg-slate-800/90 rounded-lg p-2.5 border border-slate-700 font-mono">
              <span className="text-sm font-bold text-emerald-300 truncate">
                https://{currentPublicUrl}
              </span>
              <button
                type="button"
                onClick={() => handleCopyStoreLink()}
                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0 inline-flex items-center gap-1 cursor-pointer transition"
              >
                {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedLink ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-400">
              Share this short link on your Instagram bio, TikTok profile, and WhatsApp status updates.
            </p>
          </div>

          {/* Custom Slug Setting */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Store URL Slug:
            </label>
            <div className="flex items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden focus-within:border-emerald-500 focus-within:bg-white">
              <span className="px-3 py-2 text-slate-400 font-mono text-xs bg-slate-100 border-r border-[#E2E8F0]">
                {domainPrefix === 'mbite' ? 'mbite.store/' : 'paysyncos.store/'}
              </span>
              <input
                type="text"
                value={customSlug}
                onChange={(e) => setCustomSlug(formatStorefrontSlug(e.target.value))}
                placeholder="store-name"
                className="w-full px-3 py-2 font-mono font-bold text-slate-900 outline-none"
              />
            </div>
          </div>

          {/* WhatsApp Routing Number */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              WhatsApp Order Receiving Phone Number *
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+234 802 888 9900"
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900"
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Orders placed on Mbite Storefront will open formatted directly in this WhatsApp inbox.
            </span>
          </div>

          {/* Welcome Tagline */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Storefront Welcome Banner Message
            </label>
            <input
              type="text"
              value={storeTagline}
              onChange={(e) => setStoreTagline(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                checked={allowDelivery}
                onChange={(e) => setAllowDelivery(e.target.checked)}
              />
              <span className="font-bold text-slate-800">Enable Doorstep Delivery</span>
            </label>
            <label className="flex items-center gap-2 p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer">
              <input
                type="checkbox"
                checked={allowPickup}
                onChange={(e) => setAllowPickup(e.target.checked)}
              />
              <span className="font-bold text-slate-800">Enable In-Store Pickup</span>
            </label>
          </div>

          {activeBank && (
            <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-emerald-700" />
                <div>
                  <div className="font-bold text-emerald-950">
                    Shift Bank Account Displayed on Storefront Orders:
                  </div>
                  <div className="font-mono text-[11px] text-emerald-800">
                    {activeBank.bankName} • {activeBank.accountNumber} ({activeBank.accountName})
                  </div>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 px-4 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white font-bold transition cursor-pointer"
          >
            Save Mbite Storefront Settings
          </button>
        </form>

        {/* Right 6 Columns: 300-SKU Capacity Meter & Instant Catalog-to-Store Add */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                2. Zero-Duplicate Catalog Sync ({products.length} / {skuGuard.maxSkus} SKUs)
              </h2>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-600">
              {skuGuard.usagePercent}% Used
            </span>
          </div>

          {/* Capacity Progress Bar */}
          <div className="space-y-1">
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  skuGuard.usagePercent > 90 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, skuGuard.usagePercent)}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>{products.length} SKUs in Catalog</span>
              <span>{skuGuard.remainingSkus} Remaining on Lite Plan</span>
            </div>
          </div>

          {/* Quick Add Product Form with Compressed Image Upload */}
          <form onSubmit={handleQuickAddStorefrontProduct} className="space-y-3">
            <div className="font-bold text-slate-800 text-xs">
              Quick-Add Product to Inventory &amp; Mbite Storefront:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 text-[11px] font-medium mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Milo Refill Pack 500g"
                  value={newSkuName}
                  onChange={(e) => setNewSkuName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-600 text-[11px] font-medium mb-1">
                  SKU Code (Optional)
                </label>
                <input
                  type="text"
                  placeholder="MILO-500G"
                  value={newSkuCode}
                  onChange={(e) => setNewSkuCode(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 text-[11px] font-medium mb-1">Category</label>
                <select
                  value={newSkuCategory}
                  onChange={(e) => setNewSkuCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900"
                >
                  <option value="Provisions">Provisions</option>
                  <option value="Groceries">Groceries</option>
                  <option value="Beverages">Beverages</option>
                  <option value="Pharmacy">Pharmacy</option>
                  <option value="Household">Household</option>
                  <option value="Bulk Cartons">Bulk Cartons</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-600 text-[11px] font-medium mb-1">
                  Selling Price ({currencySymbol})
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={newSkuPrice}
                  onChange={(e) => setNewSkuPrice(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900 text-right"
                />
              </div>
              <div>
                <label className="block text-slate-600 text-[11px] font-medium mb-1">
                  Initial Stock
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={newSkuStock}
                  onChange={(e) => setNewSkuStock(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900 text-center"
                />
              </div>
            </div>

            {/* Compressed Image Upload Component */}
            <div className="pt-1">
              <label className="block text-slate-700 text-xs font-bold mb-1">
                Product Image (Auto-Compressed for 3G/4G Mobile Speeds)
              </label>
              <ProductImageUpload
                value={newSkuImageUrl}
                onChange={(url: string) => setNewSkuImageUrl(url)}
                category={newSkuCategory}
                skuCode={newSkuCode || 'NEW-SKU'}
              />
            </div>

            <button
              type="submit"
              disabled={!skuGuard.allowed}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product &amp; Publish to Mbite Storefront</span>
            </button>
          </form>
        </div>
      </div>

      {/* Live Auto-Synced Storefront Catalog Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <span>Live Synced Storefront Catalog</span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[11px] font-bold tabular-nums">
                  {filteredCatalogProducts.length}
                  {catalogSearchQuery.trim() ? ` of ${products.length}` : ''} Products
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Changes to inventory automatically update on <strong>https://{currentPublicUrl}</strong> for one-click WhatsApp customer checkout.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateTo(branchStorePath as any, 'public_storefront')}
              className="px-3.5 py-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-emerald-400" />
              <span>Preview Customer Storefront</span>
            </button>
          </div>

          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search synced catalog products"
              data-testid="storefront-sync-catalog-search"
              value={catalogSearchQuery}
              onChange={(e) => setCatalogSearchQuery(e.target.value)}
              placeholder="Search catalog by name, SKU, barcode, or category..."
              className="w-full pl-9 pr-8 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#0F172A] text-xs text-slate-900 placeholder:text-slate-400"
            />
            {catalogSearchQuery && (
              <button
                type="button"
                onClick={() => setCatalogSearchQuery('')}
                aria-label="Clear catalog search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] text-slate-500 uppercase font-mono text-[10px] border-b border-[#E2E8F0]">
                <th className="py-2.5 px-4">SKU Code</th>
                <th className="py-2.5 px-4">Product Name</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4 text-right">Storefront Price</th>
                <th className="py-2.5 px-4 text-center">Available Stock</th>
                <th className="py-2.5 px-4 text-center">Storefront Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredCatalogProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-xs text-slate-500">
                    <div className="font-semibold text-slate-900">
                      No products match &ldquo;{catalogSearchQuery.trim()}&rdquo;.
                    </div>
                    {catalogSearchQuery.trim() && (
                      <button
                        type="button"
                        onClick={() => setCatalogSearchQuery('')}
                        className="mt-2 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        Clear Search
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredCatalogProducts.slice(0, 20).map((prod) => {
                const img = getProductDisplayImageUrl(prod);
                return (
                  <tr key={prod.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-700">{prod.sku}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {img ? (
                          <img
                            src={img}
                            alt={prod.name}
                            className="w-8 h-8 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-slate-400 shrink-0">
                            <span className="font-mono text-[9px] font-bold">SKU</span>
                          </div>
                        )}
                        <span className="font-bold text-slate-900 truncate">{prod.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{prod.category}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-extrabold text-slate-900 tabular-nums">
                      {formatAmount(prod.sellingPrice || prod.price)}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono font-bold">
                      {prod.stock} {prod.unit}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                          prod.stock > 0
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {prod.stock > 0 ? 'LIVE ON STOREFRONT' : 'OUT OF STOCK'}
                      </span>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
