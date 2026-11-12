import React, { useState } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import {
  evaluateSkuCapacityGuard,
  getPublicStorefrontDomainUrl,
} from '../utils/liteTierAndStorefrontLogic';
import { ProductImageUpload } from './ProductImageUpload';
import { getProductDisplayImageUrl } from '../utils/imageStorage';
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
} from 'lucide-react';

export const StorefrontSettingsScreen: React.FC = () => {
  const {
    products,
    addProduct,
    activeBranch,
    currentTenant,
    subscription,
    navigateTo,
    formatAmount,
    registeredBankAccounts,
    updateBranch,
  } = usePaySync();

  const [whatsappNumber, setWhatsappNumber] = useState(
    activeBranch.managerPhone || activeBranch.phone || '+234 802 888 9900'
  );
  const [storeTagline, setStoreTagline] = useState(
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

  const skuGuard = evaluateSkuCapacityGuard(subscription.tier, products.length, 1);
  const publicDomainUrl = getPublicStorefrontDomainUrl(currentTenant.businessName);
  const branchStorePath = `/store/${activeBranch.id}` as const;

  const activeBank =
    registeredBankAccounts.find((b) => b.branchId === activeBranch.id && b.isActive) ||
    registeredBankAccounts[0];

  const handleCopyStoreLink = () => {
    navigator.clipboard?.writeText(`https://${publicDomainUrl}`);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateBranch(activeBranch.id, {
      managerPhone: whatsappNumber,
    });
    setSavedNotice(
      `✓ Public Mini-Storefront settings saved & synced to ${publicDomainUrl} (${products.length} SKUs active).`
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
      `✓ Added "${newSkuName.trim()}" (${code}) to Inventory & auto-synced to ${publicDomainUrl}`
    );
    setTimeout(() => setSavedNotice(null), 4000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono text-[10px] font-bold uppercase">
              INCLUDED IN LITE PLAN (₦6,500/MO) &amp; PRO
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              • Public Storefront Publisher
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Mini-Storefront &amp; One-Click WhatsApp Catalog Publisher
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Every product added to your {skuGuard.maxSkus}-SKU inventory automatically syncs to your public mini-storefront so customers can browse online and send formatted orders directly into your WhatsApp inbox.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyStoreLink}
            className="px-3.5 py-2 rounded-lg bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] text-slate-800 text-xs font-mono font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied: {publicDomainUrl}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>{publicDomainUrl}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigateTo(branchStorePath as any, 'public_storefront')}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Launch Public Mini-Storefront ({branchStorePath})</span>
          </button>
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

      {/* Top Grid: Storefront Configuration + 300-SKU Capacity & Quick Add */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 6 Columns: Storefront Settings & WhatsApp Routing */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                1. Public Storefront Link &amp; WhatsApp Inbox Routing
              </h2>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
              AUTO-SYNC ACTIVE
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
            <div className="text-[11px] font-bold text-slate-500 uppercase">
              Public Mini-Storefront Domain &amp; Branch Route
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-extrabold text-sm text-slate-900">
                https://{publicDomainUrl}
              </span>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-[#E2E8F0] text-emerald-700 font-bold">
                Route: {branchStorePath}
              </span>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Merchant WhatsApp Order Receiving Number *
            </label>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono font-bold text-slate-900"
              />
            </div>
            <span className="text-[11px] text-slate-500 mt-1 block">
              Customer orders placed on your mini-storefront open pre-formatted in this WhatsApp inbox.
            </span>
          </div>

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
            Save Storefront Configuration
          </button>
        </form>

        {/* Right 6 Columns: 300-SKU Capacity Meter & Instant Catalog-to-Store Add */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-extrabold text-slate-900">
                2. Catalog-to-Store Sync &amp; SKU Capacity ({products.length} / {skuGuard.maxSkus})
              </h2>
            </div>
            <span className="font-mono text-[11px] font-bold text-slate-700">
              {skuGuard.remainingSkus} SKUs remaining
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">
                Active Plan Capacity ({subscription.tier === 'Starter' ? 'Lite Plan — 300 SKUs Max' : 'Pro/Enterprise Plan'})
              </span>
              <span className="font-mono font-extrabold text-slate-900">
                {products.length} / {skuGuard.maxSkus} SKUs ({skuGuard.usagePercent}%)
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.max(4, skuGuard.usagePercent)}%` }}
                className={`h-full ${
                  skuGuard.usagePercent >= 90 ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
              />
            </div>
          </div>

          <form onSubmit={handleQuickAddStorefrontProduct} className="space-y-3">
            <div className="font-bold text-slate-800">
              Quick-Add Product to Inventory &amp; Public Storefront:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={newSkuName}
                  onChange={(e) => setNewSkuName(e.target.value)}
                  placeholder="e.g. Golden Penny Pasta 500g"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-slate-900 font-medium"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">SKU Code</label>
                <input
                  type="text"
                  value={newSkuCode}
                  onChange={(e) => setNewSkuCode(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white font-mono text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Category</label>
                <input
                  type="text"
                  value={newSkuCategory}
                  onChange={(e) => setNewSkuCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Selling Price</label>
                <input
                  type="number"
                  value={newSkuPrice}
                  onChange={(e) => setNewSkuPrice(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Opening Stock</label>
                <input
                  type="number"
                  value={newSkuStock}
                  onChange={(e) => setNewSkuStock(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <ProductImageUpload
              value={newSkuImageUrl}
              skuCode={newSkuCode}
              category={newSkuCategory}
              onChange={setNewSkuImageUrl}
            />

            <button
              type="submit"
              disabled={!skuGuard.allowed}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <Plus className="w-4 h-4" />
              <span>Add SKU &amp; Sync to {publicDomainUrl}</span>
            </button>
          </form>
        </div>
      </div>

      {/* Live Auto-Synced Storefront Catalog Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Live Synced Mini-Storefront Catalog ({products.length} Products)
            </h2>
            <p className="text-xs text-slate-500">
              All products below are live on <strong>{publicDomainUrl}</strong> ({branchStorePath}) for 1-click WhatsApp customer checkout.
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
              {products.slice(0, 20).map((prod) => {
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
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
