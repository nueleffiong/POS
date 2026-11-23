import React, { useMemo, useState } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  MbiteSocialChannel,
  buildMbiteSocialCheckoutUrl,
  formatMbiteSocialDmSnippet,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  Search,
  Package,
  MessageCircle,
  ShieldCheck,
  Link2,
  Sparkles,
} from 'lucide-react';

interface MbiteSocialSyncTabProps {
  vendor: StandaloneMbiteVendor;
  products: StandaloneMbiteProduct[];
  onTestAutocartUrl: (localPreviewPath: string) => void;
  onNotify?: (msg: string) => void;
}

export const MbiteSocialSyncTab: React.FC<MbiteSocialSyncTabProps> = ({
  vendor,
  products,
  onTestAutocartUrl,
  onNotify,
}) => {
  const activeInventory = useMemo(
    () => products.filter((p) => !p.isUnpublishedByAdmin),
    [products]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => activeInventory[0]?.id || ''
  );
  const [selectedChannel, setSelectedChannel] = useState<MbiteSocialChannel>('instagram');
  const [includeEscrowNote, setIncludeEscrowNote] = useState<boolean>(
    vendor.escrowEnabled !== false
  );
  const [customIntro, setCustomIntro] = useState<string>('');
  const [copiedLinkProductId, setCopiedLinkProductId] = useState<string | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState<boolean>(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeInventory;
    return activeInventory.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [activeInventory, searchQuery]);

  const selectedProduct = useMemo(() => {
    return (
      activeInventory.find((p) => p.id === selectedProductId) ||
      filteredProducts[0] ||
      activeInventory[0] ||
      null
    );
  }, [activeInventory, filteredProducts, selectedProductId]);

  const snippetPayload = useMemo(() => {
    if (!selectedProduct) return null;
    return formatMbiteSocialDmSnippet({
      product: selectedProduct,
      vendor,
      channel: selectedChannel,
      includeEscrowNote,
      customIntro,
    });
  }, [selectedProduct, vendor, selectedChannel, includeEscrowNote, customIntro]);

  const handleCopyProductLink = (product: StandaloneMbiteProduct) => {
    const url = buildMbiteSocialCheckoutUrl({
      storeSlug: vendor.storeSlug,
      sku: product.sku,
      autocart: true,
    });
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLinkProductId(product.id);
    setSelectedProductId(product.id);
    setTimeout(() => {
      setCopiedLinkProductId((curr) => (curr === product.id ? null : curr));
    }, 2500);
    onNotify?.(`Copied DM checkout link for ${product.sku} (${url})`);
  };

  const handleCopySnippet = () => {
    if (!snippetPayload) return;
    navigator.clipboard?.writeText(snippetPayload.snippetText).catch(() => {});
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2500);
    onNotify?.(`Copied formatted ${selectedChannel} DM snippet to clipboard!`);
  };

  return (
    <section aria-label="Mbite Social Commerce Sync and DM Link Generator" className="space-y-6 pb-20">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            Social Commerce Sync
          </div>
          <h1 className="text-base sm:text-lg font-extrabold text-[#09090B]">
            Instagram, TikTok &amp; Facebook DM Checkout Links
          </h1>
          <p className="text-xs text-zinc-500 max-w-2xl">
            Generate 1-tap auto-cart checkout links and formatted DM cards so social buyers skip catalog friction and pay directly via Mbite Escrow or WhatsApp.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right font-mono">
            <div className="text-[10px] uppercase text-zinc-500 font-bold">Active DM SKUs</div>
            <div className="text-base font-black text-[#09090B] tabular-nums">
              {activeInventory.length} items
            </div>
          </div>
          {snippetPayload && (
            <button
              type="button"
              onClick={() => onTestAutocartUrl(snippetPayload.localPreviewPath)}
              className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              <span>Test Buyer Auto-Cart</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 12-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Product Social Link Hub */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
          <div className="p-5 border-b border-[#E4E4E7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#09090B]">Product Social Link Hub</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Copy any SKU&apos;s preloaded checkout link to paste straight into DMs or bio links.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search social catalog items"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, category, or SKU..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
              />
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Package className="w-7 h-7 text-zinc-300 mx-auto" />
              <div className="text-xs font-bold text-zinc-700">
                No active products match &ldquo;{searchQuery}&rdquo;
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-3 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-bold text-zinc-700 cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7]">
              {filteredProducts.map((prod) => {
                const directUrl = buildMbiteSocialCheckoutUrl({
                  storeSlug: vendor.storeSlug,
                  sku: prod.sku,
                  autocart: true,
                });
                const localPreviewPath = `/store/${vendor.storeSlug}?sku=${encodeURIComponent(
                  prod.sku
                )}&autocart=true`;
                const isSelected = selectedProduct?.id === prod.id;
                const isCopied = copiedLinkProductId === prod.id;
                const available = prod.inStock && prod.stock > 0;

                return (
                  <div
                    key={prod.id}
                    className={`p-4 sm:p-5 transition ${
                      isSelected ? 'bg-[#F7F7F5]' : 'bg-white hover:bg-[#F7F7F5]/70'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-14 h-14 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] overflow-hidden shrink-0 flex items-center justify-center">
                          {prod.imageUrl ? (
                            <img
                              src={prod.imageUrl}
                              alt={prod.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-zinc-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-zinc-500">
                              <span className="font-bold text-zinc-800 whitespace-nowrap">
                                {prod.sku}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">{prod.category}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`whitespace-nowrap font-bold ${
                                  available ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {available ? `${prod.stock} in stock` : 'Out of stock'}
                              </span>
                            </div>

                            <span className="font-mono text-sm font-black text-[#09090B] tabular-nums shrink-0">
                              {formatCurrency(prod.price, vendor.currency || 'NGN')}
                            </span>
                          </div>

                          <h3 className="text-sm font-extrabold text-[#09090B] leading-snug">
                            {prod.name}
                          </h3>

                          <div className="font-mono text-[11px] text-zinc-500 truncate">
                            {directUrl}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopyProductLink(prod)}
                          aria-label={`Copy Instagram / TikTok DM Link for ${prod.name}`}
                          className={`px-3.5 py-2 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                            isCopied
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#09090B] hover:bg-zinc-800 text-white'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied DM Link</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copy Instagram / TikTok DM Link</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedProductId(prod.id)}
                          aria-pressed={isSelected}
                          className={`px-3 py-2 rounded-lg border text-xs font-bold cursor-pointer transition whitespace-nowrap shrink-0 ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                              : 'border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700'
                          }`}
                        >
                          {isSelected ? 'Selected Card' : 'Build Snippet'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onTestAutocartUrl(localPreviewPath)}
                          aria-label={`Open quick checkout link for ${prod.name}`}
                          className="p-2 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-700 cursor-pointer transition"
                          title={`Open ${localPreviewPath}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 Columns: Rich Social Preview Card Generator */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 sm:p-6 space-y-5 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3.5">
            <div>
              <h2 className="text-sm font-extrabold text-[#09090B] flex items-center gap-1.5">
                <Share2 className="w-4 h-4 text-emerald-600" />
                <span>Rich Social Preview Card Generator</span>
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Ready-to-paste DM caption &amp; checkout preview for social inquiries.
              </p>
            </div>
          </div>

          {/* Channel Segmented Selector */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-zinc-700">Target DM Platform</div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F7F7F5] border border-[#E4E4E7] rounded-lg">
              {(
                [
                  { id: 'instagram', label: 'Instagram DM' },
                  { id: 'tiktok', label: 'TikTok DM' },
                  { id: 'facebook', label: 'Facebook DM' },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannel(ch.id)}
                  aria-pressed={selectedChannel === ch.id}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                    selectedChannel === ch.id
                      ? 'bg-[#09090B] text-white'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          {selectedProduct && snippetPayload ? (
            <>
              {/* Visual Social Rich Link Card Preview */}
              <div
                data-testid="social-rich-preview-card"
                className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] overflow-hidden"
              >
                <div className="flex items-center gap-3 p-3.5">
                  <div className="w-16 h-16 rounded-lg bg-zinc-200 border border-[#E4E4E7] overflow-hidden shrink-0 flex items-center justify-center">
                    {selectedProduct.imageUrl ? (
                      <img
                        src={selectedProduct.imageUrl}
                        alt={selectedProduct.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Package className="w-6 h-6 text-zinc-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-500">
                      <span className="font-bold text-emerald-700">
                        mbite.store/{vendor.storeSlug}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedProduct.sku}</span>
                    </div>
                    <div className="text-xs font-extrabold text-[#09090B] truncate">
                      {selectedProduct.name}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-black text-[#09090B] tabular-nums">
                        {snippetPayload.formattedPrice}
                      </span>
                      {vendor.escrowEnabled !== false && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold text-indigo-700">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Escrow Ready</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="px-3.5 py-2 bg-white border-t border-[#E4E4E7] flex items-center justify-between gap-2 font-mono text-[11px] text-zinc-600">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Link2 className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">{snippetPayload.directUrl}</span>
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 shrink-0">
                    AUTOCART=TRUE
                  </span>
                </div>
              </div>

              {/* Optional Custom DM Greeting & Escrow Copy Toggle */}
              <div className="space-y-3 text-xs">
                <div>
                  <label
                    htmlFor="social-custom-intro"
                    className="block font-bold text-zinc-700 mb-1"
                  >
                    Optional DM Greeting (before snippet)
                  </label>
                  <input
                    id="social-custom-intro"
                    type="text"
                    value={customIntro}
                    onChange={(e) => setCustomIntro(e.target.value)}
                    placeholder="e.g. Hi! Yes, this piece is available for same-day dispatch:"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
                  />
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-zinc-700">
                  <input
                    type="checkbox"
                    checked={includeEscrowNote}
                    onChange={(e) => setIncludeEscrowNote(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <span>Highlight Mbite Escrow &amp; WhatsApp security in snippet</span>
                </label>
              </div>

              {/* Formatted Copy-Ready Snippet Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-zinc-800 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Formatted DM Snippet</span>
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500 uppercase">
                    {selectedChannel} ready
                  </span>
                </div>

                <pre
                  data-testid="social-dm-snippet-preview"
                  className="p-3.5 rounded-xl bg-[#09090B] text-zinc-100 font-mono text-xs whitespace-pre-wrap leading-relaxed border border-zinc-800"
                >
                  {snippetPayload.snippetText}
                </pre>
              </div>

              {/* Primary & Secondary Actions */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                    copiedSnippet
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {copiedSnippet ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copied to Clipboard!</span>
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-4 h-4" />
                      <span>Copy to Clipboard</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onTestAutocartUrl(snippetPayload.localPreviewPath)}
                  className="py-2.5 px-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-[#F4F4F5] text-zinc-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Streamlined Link</span>
                </button>
              </div>
            </>
          ) : (
            <div className="p-6 text-center text-xs text-zinc-500">
              Add at least one active product to your catalog to generate DM checkout links.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
