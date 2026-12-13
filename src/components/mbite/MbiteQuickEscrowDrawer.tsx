import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Coins,
  Copy,
  ExternalLink,
  FileCode2,
  Package,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  calculateEscrowFeeSplitBreakdown,
  type MbiteEscrowFeeSplitMode,
} from '../../utils/mbiteDualCheckoutLogic';
import {
  buildQuickEscrowShareUrl,
  buildQuickEscrowWhatsAppUrl,
  generateQuickEscrowCode,
  type MbiteQuickEscrowLink,
  type QuickEscrowCategory,
  type QuickEscrowInspectionWindow,
} from '../../utils/mbiteStorefrontPlatformLogic';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';

interface MbiteQuickEscrowDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: StandaloneMbiteVendor;
  recentLinks: MbiteQuickEscrowLink[];
  onCreateQuickEscrowLink: (link: MbiteQuickEscrowLink) => void;
  onOpenDealRoom: (dealCode: string) => void;
}

export const MbiteQuickEscrowDrawer: React.FC<MbiteQuickEscrowDrawerProps> = ({
  isOpen,
  onClose,
  vendor,
  recentLinks,
  onCreateQuickEscrowLink,
  onOpenDealRoom,
}) => {
  const [category, setCategory] = useState<QuickEscrowCategory>('physical');
  const [title, setTitle] = useState('');
  const [specs, setSpecs] = useState('');
  const [currency, setCurrency] = useState<'NGN' | 'USD'>(
    vendor.currency === 'USD' ? 'USD' : 'NGN'
  );
  const [amountInput, setAmountInput] = useState(vendor.currency === 'USD' ? '250' : '150000');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState(
    vendor.currency === 'USD' ? '15' : '5000'
  );
  const [inspectionWindow, setInspectionWindow] = useState<QuickEscrowInspectionWindow>(48);
  const [feeSplitMode, setFeeSplitMode] = useState<MbiteEscrowFeeSplitMode>('buyer');
  const [allowDirectPayment, setAllowDirectPayment] = useState(false);
  const [generatedLink, setGeneratedLink] = useState<MbiteQuickEscrowLink | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedAmount = Math.max(0, Number(amountInput) || 0);
  const parsedDelivery = category === 'physical' ? Math.max(0, Number(deliveryFeeInput) || 0) : 0;

  const breakdown = useMemo(
    () =>
      calculateEscrowFeeSplitBreakdown({
        itemSubtotal: parsedAmount,
        deliveryFee: parsedDelivery,
        escrowFeeRatePercent: 1,
        splitMode: feeSplitMode,
        currency,
      }),
    [parsedAmount, parsedDelivery, feeSplitMode, currency]
  );

  if (!isOpen) return null;

  const sym = currency === 'USD' ? '$' : '₦';

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Enter a Deal Title & Specs so the buyer knows what is covered.');
      return;
    }
    if (parsedAmount <= 0) {
      setFormError('Enter a valid deal amount greater than 0.');
      return;
    }

    const dealCode = generateQuickEscrowCode(
      Date.now() + title.trim().length * 37 + parsedAmount
    );
    const nextLink: MbiteQuickEscrowLink = {
      dealCode,
      vendorSlug: vendor.storeSlug,
      vendorName: vendor.storeName,
      category,
      title: title.trim(),
      specs: specs.trim(),
      currency,
      amount: parsedAmount,
      deliveryFee: parsedDelivery,
      inspectionWindowHours: inspectionWindow,
      feeSplitMode,
      allowDirectPayment,
      status: 'AWAITING_FUNDING',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      shareUrl: buildQuickEscrowShareUrl(dealCode),
    };

    onCreateQuickEscrowLink(nextLink);
    setGeneratedLink(nextLink);
    setTitle('');
    setSpecs('');
  };

  const handleCopy = (code: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="30-Second Quick Escrow Link Generator"
      data-testid="quick-escrow-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-[#0E1015]/40 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="relative w-full max-w-lg h-full bg-white dark:bg-[#151823] border-l border-[#E5E7EB] dark:border-[#262938] shadow-2xl flex flex-col">
        <div className="px-6 py-4 bg-lifi-routing-wash border-b border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#4635F5] text-white flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8]">
                //quick_escrow_routing
              </div>
              <h2 className="text-sm font-bold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                30-Second Quick Escrow Link
              </h2>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Quick Escrow Drawer"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-300 flex items-center justify-center cursor-pointer hover:border-[#4635F5]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {generatedLink && (
            <div
              data-testid="generated-quick-escrow-card"
              className="p-4 rounded-2xl border border-[#10B981]/35 bg-[#ECFDF5]/60 dark:bg-[#10B981]/10 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-bold uppercase text-[#10B981]">
                  Deal Ready · {generatedLink.dealCode}
                </span>
                <span className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400">
                  {generatedLink.inspectionWindowHours}h Inspection
                </span>
              </div>
              <div className="font-bold text-sm text-[#0E1015] dark:text-[#FAFAFA]">
                {generatedLink.title}
              </div>
              <div className="px-3 py-2 rounded-xl bg-white dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] text-[#4635F5] dark:text-[#818CF8] truncate">
                {generatedLink.shareUrl}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(generatedLink.dealCode, generatedLink.shareUrl)}
                  className="px-3 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#0E1015] text-[#0E1015] dark:text-[#FAFAFA] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedCode === generatedLink.dealCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy URL</span>
                    </>
                  )}
                </button>
                <a
                  href={buildQuickEscrowWhatsAppUrl({ link: generatedLink })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-full bg-[#10B981] hover:bg-[#059669] text-white font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    onOpenDealRoom(generatedLink.dealCode);
                    onClose();
                  }}
                  className="px-3 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Open Deal</span>
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                Partner Escrow Category
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCategory('physical')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    category === 'physical'
                      ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 text-[#0E1015] dark:text-[#FAFAFA]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <Package className="w-3.5 h-3.5 text-[#4635F5]" />
                    <span>Physical Goods</span>
                  </div>
                  <div className="text-[11px] text-[#4B5563] dark:text-zinc-400 mt-0.5">
                    Courier dispatch, proof &amp; PIN
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('digital')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    category === 'digital'
                      ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 text-[#0E1015] dark:text-[#FAFAFA]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <FileCode2 className="w-3.5 h-3.5 text-[#4635F5]" />
                    <span>Digital Products</span>
                  </div>
                  <div className="text-[11px] text-[#4B5563] dark:text-zinc-400 mt-0.5">
                    Encrypted Pre-Delivery Vault
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('crypto')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    category === 'crypto'
                      ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 text-[#0E1015] dark:text-[#FAFAFA]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <Coins className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Crypto Buy / Sell</span>
                  </div>
                  <div className="text-[11px] text-[#4B5563] dark:text-zinc-400 mt-0.5">
                    P2P USDT/USDC &amp; NGN OTC lock
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('services')}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    category === 'services'
                      ? 'border-[#4635F5] bg-[#EEF0FF]/70 dark:bg-[#4635F5]/15 text-[#0E1015] dark:text-[#FAFAFA]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold">
                    <Briefcase className="w-3.5 h-3.5 text-[#4635F5]" />
                    <span>Services</span>
                  </div>
                  <div className="text-[11px] text-[#4B5563] dark:text-zinc-400 mt-0.5">
                    Milestone deliverables &amp; sign-off
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1">
                Deal Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  category === 'physical'
                    ? 'e.g. iPhone 16 Pro Max 256GB Desert Titanium'
                    : category === 'crypto'
                    ? 'e.g. 2,500 USDT TRC-20 P2P OTC Trade'
                    : category === 'services'
                    ? 'e.g. Full Brand Design & Web Delivery Milestone'
                    : 'e.g. Custom Brand Storefront Build + Figma Kit'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-[#FAFAFA] font-medium focus:outline-none focus:border-[#4635F5]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1">
                Specs &amp; Inspection Terms
              </label>
              <textarea
                rows={2}
                value={specs}
                onChange={(e) => setSpecs(e.target.value)}
                placeholder="Condition, serial/IMEI requirement, milestone deliverables, or delivery timeline..."
                className="w-full px-3.5 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[#0E1015] dark:text-[#FAFAFA] focus:outline-none focus:border-[#4635F5]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'NGN' | 'USD')}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-[#FAFAFA]"
                >
                  <option value="NGN">NGN (₦)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1">
                  Amount *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] font-mono font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA] mb-1">
                  {category === 'physical' ? 'Delivery' : 'Vault Fee'}
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={category !== 'physical'}
                  value={category !== 'physical' ? '0' : deliveryFeeInput}
                  onChange={(e) => setDeliveryFeeInput(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] disabled:opacity-50 font-mono font-bold text-[#0E1015] dark:text-[#FAFAFA] tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                Inspection Window &amp; Escrow Fee Split
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                {([24, 48, 72] as const).map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setInspectionWindow(hrs)}
                    className={`py-1.5 rounded-full font-mono text-[11px] font-bold cursor-pointer transition ${
                      inspectionWindow === hrs
                        ? 'bg-[#4635F5] text-white'
                        : 'text-[#4B5563] dark:text-zinc-400'
                    }`}
                  >
                    {hrs}h Inspect
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]">
                {(
                  [
                    { id: 'buyer', label: 'Buyer Pays' },
                    { id: 'seller', label: 'Seller Absorbs' },
                    { id: 'split_50_50', label: '50/50 Split' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setFeeSplitMode(mode.id)}
                    className={`py-1.5 rounded-full text-[11px] font-semibold cursor-pointer transition ${
                      feeSplitMode === mode.id
                        ? 'bg-[#4635F5] text-white'
                        : 'text-[#4B5563] dark:text-zinc-400'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] cursor-pointer">
              <div>
                <div className="font-semibold text-[#0E1015] dark:text-[#FAFAFA]">
                  Allow Pay Direct to Seller (No Escrow)
                </div>
                <div className="text-[11px] text-[#4B5563] dark:text-zinc-400">
                  Let buyers choose direct settlement to your connected gateway.
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowDirectPayment}
                onChange={(e) => setAllowDirectPayment(e.target.checked)}
                className="w-4 h-4 accent-[#4635F5]"
              />
            </label>

            {/* Live Escrow Breakdown Summary */}
            <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1.5 font-mono text-[11px]">
              <div className="flex justify-between text-[#4B5563] dark:text-zinc-400">
                <span>Deal Principal + Delivery</span>
                <span className="tabular-nums">
                  {sym}
                  {(parsedAmount + parsedDelivery).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-[#4635F5] dark:text-[#818CF8]">
                <span>Buyer Escrow Fee</span>
                <span className="tabular-nums">
                  +{sym}
                  {breakdown.buyerFeeShare.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between text-[#4B5563] dark:text-zinc-400">
                <span>Seller Net Release</span>
                <span className="font-bold text-[#10B981] tabular-nums">
                  {sym}
                  {breakdown.netMerchantSettlement.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-[#E5E7EB] dark:border-[#262938] font-bold text-[#0E1015] dark:text-[#FAFAFA]">
                <span>Buyer Total Payable</span>
                <span className="tabular-nums">
                  {sym}
                  {breakdown.totalPayableByBuyer.toLocaleString()}
                </span>
              </div>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] font-medium">
                {formError}
              </div>
            )}

            <button
              type="submit"
              data-testid="generate-quick-escrow-btn"
              className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition"
            >
              <Zap className="w-4 h-4" />
              <span>Generate Escrow Link (ESC-2026)</span>
            </button>
          </form>

          {/* Recent Quick Escrow Links */}
          {recentLinks.length > 0 && (
            <div className="space-y-2.5 pt-3 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-zinc-400">
                //active_deal_links ({recentLinks.length})
              </div>
              <div className="space-y-2">
                {recentLinks.slice(0, 5).map((item) => (
                  <div
                    key={item.dealCode}
                    className="p-3 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8]">
                        {item.dealCode} · {item.status}
                      </div>
                      <div className="font-semibold text-[#0E1015] dark:text-[#FAFAFA] truncate">
                        {item.title}
                      </div>
                      <div className="font-mono text-[10px] text-[#4B5563] dark:text-zinc-400 tabular-nums">
                        {item.currency === 'USD' ? '$' : '₦'}
                        {item.amount.toLocaleString()} · {item.inspectionWindowHours}h inspection
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(item.dealCode, item.shareUrl)}
                        className="p-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-[#4B5563] dark:text-zinc-300 cursor-pointer"
                        title="Copy Deal URL"
                      >
                        {copiedCode === item.dealCode ? (
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDealRoom(item.dealCode);
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-mono text-[10px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        Open
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
