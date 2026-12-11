import React, { useState, useEffect } from 'react';
import {
  StandaloneMbiteVendor,
  StandaloneMbiteProduct,
  StandaloneMbiteBrandingConfig,
  StandaloneMbiteAccentColor,
  StandaloneMbiteCatalogLayout,
  MBITE_BRAND_ACCENT_THEMES,
  MBITE_PRESET_HEADER_BANNERS,
  DEFAULT_MBITE_BRANDING_CONFIG,
  getMbiteBrandThemePalette,
} from '../../utils/standaloneMbiteLogic';
import { formatCurrency } from '../../utils/currency';
import {
  Palette,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Megaphone,
  Upload,
  Check,
  ExternalLink,
  Trash2,
  Store,
  ShieldCheck,
  ShoppingBag,
  Zap,
  RotateCcw,
} from 'lucide-react';

interface MbiteBrandingSettingsTabProps {
  vendor: StandaloneMbiteVendor;
  products: StandaloneMbiteProduct[];
  onSaveBranding: (updates: Partial<StandaloneMbiteBrandingConfig>) => void;
  onOpenStorefront: () => void;
  onNotify?: (msg: string) => void;
}

export const MbiteBrandingSettingsTab: React.FC<MbiteBrandingSettingsTabProps> = ({
  vendor,
  products,
  onSaveBranding,
  onOpenStorefront,
  onNotify,
}) => {
  const currentBranding = vendor.brandingConfig || DEFAULT_MBITE_BRANDING_CONFIG;

  const [selectedAccent, setSelectedAccent] = useState<StandaloneMbiteAccentColor>(
    currentBranding.primaryAccentColor || 'emerald'
  );
  const [headerBannerUrl, setHeaderBannerUrl] = useState<string>(
    currentBranding.headerBannerUrl || ''
  );
  const [catalogLayout, setCatalogLayout] = useState<StandaloneMbiteCatalogLayout>(
    currentBranding.catalogLayout || 'grid'
  );
  const [announcementTicker, setAnnouncementTicker] = useState<string>(
    currentBranding.announcementTicker || ''
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState<boolean>(
    currentBranding.announcementEnabled ?? true
  );
  const [bannerUploadStatus, setBannerUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    const next = vendor.brandingConfig || DEFAULT_MBITE_BRANDING_CONFIG;
    setSelectedAccent(next.primaryAccentColor || 'emerald');
    setHeaderBannerUrl(next.headerBannerUrl || '');
    setCatalogLayout(next.catalogLayout || 'grid');
    setAnnouncementTicker(next.announcementTicker || '');
    setAnnouncementEnabled(next.announcementEnabled ?? true);
  }, [vendor.storeSlug, vendor.brandingConfig]);

  const activeTheme = getMbiteBrandThemePalette(selectedAccent);
  const sampleProducts = products.slice(0, 3);

  const handleBannerFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (!dataUrl) return;

      // Compress cover banner client-side to 1200px max width for fast 3G/4G loading
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 1200;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.round(img.width * scale);
          const targetH = Math.round(img.height * scale);
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const compressed = canvas.toDataURL('image/jpeg', 0.82);
            setHeaderBannerUrl(compressed);
            setBannerUploadStatus(`Uploaded & optimized "${file.name}" (${targetW}×${targetH}px)`);
            return;
          }
        } catch {
          // fallback to raw dataUrl
        }
        setHeaderBannerUrl(dataUrl);
        setBannerUploadStatus(`Uploaded "${file.name}"`);
      };
      img.onerror = () => {
        setHeaderBannerUrl(dataUrl);
        setBannerUploadStatus(`Uploaded "${file.name}"`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveBranding({
      primaryAccentColor: selectedAccent,
      headerBannerUrl: headerBannerUrl.trim(),
      catalogLayout,
      announcementTicker: announcementTicker.trim(),
      announcementEnabled,
    });
    onNotify?.(
      `✓ Storefront branding published to mbite.store/${vendor.storeSlug} (${activeTheme.label} · ${
        catalogLayout === 'grid' ? 'Modern Grid' : 'Compact List'
      })`
    );
  };

  const handleResetDefaults = () => {
    setSelectedAccent('emerald');
    setHeaderBannerUrl('');
    setCatalogLayout('grid');
    setAnnouncementTicker('⚡ Lagos Same-Day Delivery active | WhatsApp Orders Open');
    setAnnouncementEnabled(true);
    setBannerUploadStatus(null);
    onSaveBranding({
      primaryAccentColor: 'emerald',
      headerBannerUrl: '',
      catalogLayout: 'grid',
      announcementTicker: '⚡ Lagos Same-Day Delivery active | WhatsApp Orders Open',
      announcementEnabled: true,
    });
    onNotify?.('Reset storefront branding to default Emerald Grid theme.');
  };

  return (
    <section aria-label="Vendor Branding and Storefront Customization Hub" className="space-y-6">
      {/* Top Header Strip */}
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8]">
            //storefront_branding · UI Customization Hub
          </div>
          <h1 className="text-base sm:text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Personalize Your Public Storefront ({vendor.storeName})
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400">
            Customize your brand accent color, high-resolution header cover banner, default catalog layout (Grid vs. List), and top announcement ticker on{' '}
            <span className="font-mono font-semibold text-[#0E1015] dark:text-slate-200">
              mbite.store/{vendor.storeSlug}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-4 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#4B5563] dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onOpenStorefront}
            className={`px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${activeTheme.primaryButtonClass}`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Preview Live Storefront</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Brand Control Center Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 space-y-6 text-xs"
        >
          {/* 1. Primary Accent Color Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  1. Primary Accent Color Picker
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[10px] font-semibold text-[#4B5563] dark:text-slate-400">
                  {Object.keys(MBITE_BRAND_ACCENT_THEMES).length} palettes
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#0E1015] dark:text-slate-200">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeTheme.swatchClass}`}
                  aria-hidden="true"
                />
                <span>
                  {activeTheme.label} · {activeTheme.hex}
                </span>
              </span>
            </div>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Dynamically updates primary storefront action buttons (<span className="font-mono">+ Add to Bag</span>,{' '}
              <span className="font-mono">Complete Order via WhatsApp</span>), active category tabs, and checkout accents.
            </p>

            <div
              data-testid="brand-accent-picker-grid"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2.5"
            >
              {(Object.keys(MBITE_BRAND_ACCENT_THEMES) as StandaloneMbiteAccentColor[]).map(
                (colorKey) => {
                  const theme = MBITE_BRAND_ACCENT_THEMES[colorKey];
                  const isSelected = selectedAccent === colorKey;
                  return (
                    <button
                      key={colorKey}
                      type="button"
                      aria-label={`Select ${theme.label} accent color`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedAccent(colorKey)}
                      className={`p-3 rounded-[18px] border text-left transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                        isSelected
                          ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5] shadow-2xs'
                          : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-6 h-6 rounded-full border border-black/10 flex items-center justify-center text-white shrink-0 ${theme.swatchClass}`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 tabular-nums">
                          {theme.hex}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-[#0E1015] dark:text-white text-xs truncate">
                          {theme.label}
                        </div>
                        <div className="text-[10px] text-[#4B5563] dark:text-slate-400 line-clamp-1 mt-0.5">
                          {theme.description}
                        </div>
                      </div>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* 2. Store Header Banner Upload */}
          <div className="space-y-3 pt-5 border-t border-[#E5E7EB] dark:border-[#262938]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#4B5563] dark:text-slate-400" />
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  2. Store Header Banner Upload
                </h2>
              </div>
              {headerBannerUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setHeaderBannerUrl('');
                    setBannerUploadStatus(null);
                  }}
                  className="text-xs font-bold text-[#E11D48] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove Banner</span>
                </button>
              )}
            </div>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Upload a high-resolution cover image or choose a curated banner displayed directly below the navigation bar on your public store page.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                htmlFor="mbite-branding-banner-file"
                className="px-4 py-3 rounded-2xl border border-dashed border-[#C7D2FE] dark:border-[#4635F5]/40 bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF]/60 dark:hover:bg-[#1B1F2E] flex items-center justify-between gap-2 cursor-pointer transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Upload className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold text-[#0E1015] dark:text-white truncate">
                      Upload Cover Banner Image
                    </div>
                    <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 truncate">
                      JPG, PNG or WebP · Auto-optimized
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white shrink-0">
                  Browse
                </span>
                <input
                  id="mbite-branding-banner-file"
                  aria-label="Upload Store Header Banner"
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleBannerFileUpload}
                />
              </label>

              <div>
                <label
                  htmlFor="mbite-branding-banner-url"
                  className="block font-bold text-[#0E1015] dark:text-slate-200 mb-1"
                >
                  Or Paste Banner Image URL
                </label>
                <input
                  id="mbite-branding-banner-url"
                  aria-label="Header Banner Image URL"
                  type="text"
                  value={headerBannerUrl}
                  onChange={(e) => setHeaderBannerUrl(e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-[11px] text-[#0E1015] dark:text-white"
                />
              </div>
            </div>

            {bannerUploadStatus && (
              <div className="font-mono text-[11px] text-[#059669] dark:text-[#10B981] font-semibold">
                ✓ {bannerUploadStatus}
              </div>
            )}

            {/* Quick Curated Cover Presets */}
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#4B5563] dark:text-slate-400 font-bold">
                Quick High-Resolution Cover Presets:
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {MBITE_PRESET_HEADER_BANNERS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setHeaderBannerUrl(preset.url);
                      setBannerUploadStatus(`Selected preset: ${preset.label}`);
                    }}
                    className={`px-3.5 py-1.5 rounded-full border text-[11px] font-bold cursor-pointer transition ${
                      headerBannerUrl === preset.url
                        ? 'bg-[#4635F5] text-white border-[#4635F5]'
                        : 'bg-[#F8F9FC] dark:bg-[#0E1015] border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-300 hover:border-[#4635F5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Catalog Layout Toggle (Grid vs. List) */}
          <div className="space-y-3 pt-5 border-t border-[#E5E7EB] dark:border-[#262938]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-[#4B5563] dark:text-slate-400" />
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  3. Catalog Layout Toggle
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
                Default Mode: {catalogLayout === 'grid' ? 'Modern Grid' : 'Compact List'}
              </span>
            </div>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Choose the default product display mode shoppers see when opening your storefront link.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                aria-label="Modern Image-Forward Grid"
                aria-pressed={catalogLayout === 'grid'}
                onClick={() => setCatalogLayout('grid')}
                className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                  catalogLayout === 'grid'
                    ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                    : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    catalogLayout === 'grid'
                      ? activeTheme.iconBgClass
                      : 'bg-[#F8F9FC] dark:bg-[#151823] text-[#4B5563] dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="font-extrabold text-[#0E1015] dark:text-white text-xs flex items-center gap-1.5">
                    <span>Modern Image-Forward Grid</span>
                    {catalogLayout === 'grid' && <Check className="w-3.5 h-3.5 text-[#10B981]" />}
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Best for fashion, cosmetics, sneakers &amp; visual lifestyle catalogs with large product photography.
                  </p>
                </div>
              </button>

              <button
                type="button"
                aria-label="Compact List View"
                aria-pressed={catalogLayout === 'list'}
                onClick={() => setCatalogLayout('list')}
                className={`p-4 rounded-2xl border text-left transition cursor-pointer flex items-start gap-3 ${
                  catalogLayout === 'list'
                    ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                    : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    catalogLayout === 'list'
                      ? activeTheme.iconBgClass
                      : 'bg-[#F8F9FC] dark:bg-[#151823] text-[#4B5563] dark:text-slate-400'
                  }`}
                >
                  <List className="w-4 h-4" />
                </div>
                <div className="space-y-0.5">
                  <div className="font-extrabold text-[#0E1015] dark:text-white text-xs flex items-center gap-1.5">
                    <span>Compact List View</span>
                    {catalogLayout === 'list' && <Check className="w-3.5 h-3.5 text-[#10B981]" />}
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                    Best for supermarkets, pharmacies, food vendors &amp; high-SKU stores where buyers add multiple items rapidly.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* 4. Announcement Ticker Input */}
          <div className="space-y-3 pt-5 border-t border-[#E5E7EB] dark:border-[#262938]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#4B5563] dark:text-slate-400" />
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">
                  4. Announcement Ticker Input
                </h2>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-white cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={announcementEnabled}
                  onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                  className="accent-[#4635F5]"
                />
                <span>{announcementEnabled ? 'Ticker Active' : 'Ticker Hidden'}</span>
              </label>
            </div>
            <p className="text-xs text-[#4B5563] dark:text-slate-400">
              Displayed cleanly at the very top of your public storefront to highlight delivery SLAs, flash sales, or WhatsApp ordering hours.
            </p>

            <div>
              <label htmlFor="mbite-branding-ticker-input" className="sr-only">
                Announcement Ticker Text
              </label>
              <input
                id="mbite-branding-ticker-input"
                aria-label="Announcement Ticker Input"
                type="text"
                value={announcementTicker}
                onChange={(e) => setAnnouncementTicker(e.target.value)}
                placeholder="Lagos Same-Day Delivery active | WhatsApp Orders Open"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-[#0E1015] dark:text-white font-semibold"
              />
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-4 border-t border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400">
              Changes sync immediately to <strong className="text-[#0E1015] dark:text-white">mbite.store/{vendor.storeSlug}</strong>
            </div>
            <button
              type="submit"
              className={`px-6 py-2.5 rounded-full font-extrabold text-xs sm:text-sm cursor-pointer transition shadow-2xs ${activeTheme.primaryButtonClass}`}
            >
              Save Storefront Branding
            </button>
          </div>
        </form>

        {/* Right 5 Columns: Live Storefront Mini-Preview */}
        <div className="lg:col-span-5 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] overflow-hidden sticky top-24">
          <div className="px-4 py-3 bg-[#F8F9FC] dark:bg-[#0E1015] border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between">
            <div className="font-mono text-[11px] font-bold text-[#0E1015] dark:text-white">
              //live_preview · mbite.store/{vendor.storeSlug}
            </div>
            <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
              {activeTheme.label} · {catalogLayout}
            </span>
          </div>

          <div className="border-b border-[#E5E7EB] dark:border-[#262938] bg-lifi-routing-wash p-3 space-y-3">
            {/* Preview Top Ticker */}
            {announcementEnabled && announcementTicker.trim() && (
              <div
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 text-center ${activeTheme.tickerBarClass}`}
              >
                <Zap className="w-3 h-3 shrink-0" />
                <span className="truncate">{announcementTicker}</span>
              </div>
            )}

            {/* Preview Floating Glass Store Capsule */}
            <div className="bg-white/95 dark:bg-[#151823]/95 text-[#0E1015] dark:text-white rounded-full border border-[#E5E7EB] dark:border-[#262938] px-3 py-2 flex items-center justify-between gap-2 shadow-[0_1px_2px_rgba(14,16,21,0.03)]">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${activeTheme.iconBgClass}`}
                >
                  <Store className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-[-0.02em] truncate">{vendor.storeName}</div>
                  <div className="font-mono text-[9px] text-[#059669] dark:text-[#10B981] truncate">
                    ✓ ESCROW VERIFIED
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${activeTheme.primaryButtonClass}`}
              >
                <ShoppingBag className="w-3 h-3" />
                <span>Bag (1)</span>
              </span>
            </div>

            {/* Preview Custom Header Banner Image */}
            {headerBannerUrl.trim() && (
              <div className="relative h-28 w-full rounded-2xl overflow-hidden border border-[#E5E7EB] dark:border-[#262938] bg-[#0E1015]">
                <img
                  src={headerBannerUrl}
                  alt="Storefront header banner preview"
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0E1015]/80 via-[#0E1015]/30 to-transparent flex flex-col justify-end p-3 text-white">
                  <div className="text-xs font-extrabold">{vendor.storeName}</div>
                  <div className="text-[10px] text-slate-200 line-clamp-1">{vendor.tagline}</div>
                </div>
              </div>
            )}

            {/* Preview Category Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${activeTheme.activeTabClass}`}
              >
                All Items
              </span>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 border border-[#E5E7EB] dark:border-[#262938]">
                Best Sellers
              </span>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 border border-[#E5E7EB] dark:border-[#262938]">
                New Arrivals
              </span>
            </div>

            {/* Preview Catalog Items (Grid vs List) */}
            {catalogLayout === 'grid' ? (
              <div className="grid grid-cols-2 gap-2.5">
                {sampleProducts.slice(0, 2).map((prod) => (
                  <div
                    key={prod.id}
                    className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="h-20 w-full object-cover"
                        />
                      ) : (
                        <div className="h-20 w-full bg-[#F8F9FC] dark:bg-[#0E1015]" />
                      )}
                      <div className="p-2">
                        <div className="text-[11px] font-bold text-[#0E1015] dark:text-white truncate">
                          {prod.name}
                        </div>
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                          {formatCurrency(prod.price, vendor.currency)}
                        </div>
                      </div>
                    </div>
                    <div className="px-2 pb-2">
                      <span
                        className={`w-full py-1 rounded-full text-[10px] font-extrabold flex items-center justify-center ${activeTheme.primaryButtonClass}`}
                      >
                        Add to Bag
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {sampleProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="bg-white dark:bg-[#151823] rounded-xl border border-[#E5E7EB] dark:border-[#262938] p-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {prod.imageUrl && (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          className="w-10 h-10 rounded-lg object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#0E1015] dark:text-white truncate">
                          {prod.name}
                        </div>
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                          {prod.category} · {formatCurrency(prod.price, vendor.currency)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${activeTheme.primaryButtonClass}`}
                    >
                      + Add
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Preview Checkout CTA */}
            <div className="pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div
                className={`w-full py-2 px-3 rounded-full text-[11px] font-extrabold text-center flex items-center justify-center gap-1.5 ${activeTheme.primaryButtonClass}`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Complete Order via WhatsApp</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
