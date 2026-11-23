import React, { useState } from 'react';
import {
  Check,
  Copy,
  FileCheck2,
  Landmark,
  Lock,
  Minus,
  Package,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  MbiteBrandThemePalette,
  StandaloneMbiteCartItem,
  StandaloneMbiteCryptoNetwork,
  StandaloneMbiteDeliveryZone,
  StandaloneMbitePaymentMethod,
  StandaloneMbiteVendor,
  convertMbiteAmount,
} from '../../utils/standaloneMbiteLogic';
import { PlatformEscrowAccountsConfig } from '../../utils/escrow';
import { formatCurrency } from '../../utils/currency';

export interface MbiteCheckoutBreakdown {
  subtotal: number;
  discountAmount: number;
  netDeliveryFee: number;
  shippingDiscount: number;
  escrowProtected: boolean;
  escrowFee: number;
  finalTotal: number;
  appliedCoupon?: { code: string } | null;
}

interface MbiteStorefrontBagDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: StandaloneMbiteVendor;
  brandTheme: MbiteBrandThemePalette;
  selectedCurrency: string;
  cart: StandaloneMbiteCartItem[];
  cartCount: number;
  cartTotal: number;
  highlightedSku: string | null;
  onUpdateQty: (productId: string, delta: number) => void;
  promoCodeInput: string;
  onPromoCodeInputChange: (val: string) => void;
  onApplyPromoCode: () => void;
  appliedPromoCode: string;
  onClearPromoCode: () => void;
  promoFeedback: { type: 'success' | 'error'; text: string } | null;
  activeZones: StandaloneMbiteDeliveryZone[];
  selectedZone: StandaloneMbiteDeliveryZone | null;
  onSelectZoneId: (id: string) => void;
  escrowSelected: boolean;
  onToggleEscrow: (checked: boolean) => void;
  checkoutBreakdown: MbiteCheckoutBreakdown;
  selectedPaymentMethod: StandaloneMbitePaymentMethod;
  onSelectPaymentMethod: (method: StandaloneMbitePaymentMethod) => void;
  cryptoEnabled: boolean;
  selectedCryptoNetwork: StandaloneMbiteCryptoNetwork;
  onSelectCryptoNetwork: (net: StandaloneMbiteCryptoNetwork) => void;
  activeWalletAddress: string;
  usdtTotalEquivalent: number;
  cryptoCopiedFeedback: boolean;
  onCopyCryptoAddress: () => void;
  platformEscrowAccounts: PlatformEscrowAccountsConfig;
  buyerName: string;
  onBuyerNameChange: (val: string) => void;
  buyerPhone: string;
  onBuyerPhoneChange: (val: string) => void;
  buyerAddress: string;
  onBuyerAddressChange: (val: string) => void;
  escrowPaymentReference: string;
  onEscrowPaymentReferenceChange: (val: string) => void;
  escrowProofFileName: string;
  onEscrowProofFileChange: (fileName: string) => void;
  escrowProofError: string | null;
  onSubmitOrder: (e: React.FormEvent) => void;
}

export const MbiteStorefrontBagDrawer: React.FC<MbiteStorefrontBagDrawerProps> = ({
  isOpen,
  onClose,
  vendor,
  brandTheme,
  selectedCurrency,
  cart,
  cartCount,
  cartTotal,
  highlightedSku,
  onUpdateQty,
  promoCodeInput,
  onPromoCodeInputChange,
  onApplyPromoCode,
  appliedPromoCode,
  onClearPromoCode,
  promoFeedback,
  activeZones,
  selectedZone,
  onSelectZoneId,
  escrowSelected,
  onToggleEscrow,
  checkoutBreakdown,
  selectedPaymentMethod,
  onSelectPaymentMethod,
  cryptoEnabled,
  selectedCryptoNetwork,
  onSelectCryptoNetwork,
  activeWalletAddress,
  usdtTotalEquivalent,
  cryptoCopiedFeedback,
  onCopyCryptoAddress,
  platformEscrowAccounts,
  buyerName,
  onBuyerNameChange,
  buyerPhone,
  onBuyerPhoneChange,
  buyerAddress,
  onBuyerAddressChange,
  escrowPaymentReference,
  onEscrowPaymentReferenceChange,
  escrowProofFileName,
  onEscrowProofFileChange,
  escrowProofError,
  onSubmitOrder,
}) => {
  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const copyAccountText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedAccountKey(key);
    setTimeout(() => setCopiedAccountKey((prev) => (prev === key ? null : prev)), 2200);
  };

  const paymentTabs: { id: StandaloneMbitePaymentMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'Direct Bank Transfer', label: 'Bank Transfer', icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'Mobile Money', label: 'Mobile Money', icon: <Smartphone className="w-3.5 h-3.5" /> },
    ...(cryptoEnabled
      ? [
          {
            id: 'USDT/USDC Crypto Payment' as const,
            label: 'USDT / USDC',
            icon: <Wallet className="w-3.5 h-3.5" />,
          },
        ]
      : []),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Escrow Checkout Drawer"
      data-testid="storefront-bag-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-[#09090B]/40 backdrop-blur-[2px] transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="relative w-full max-w-md sm:max-w-[500px] h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#09090B] shrink-0" />
              <h2 className="text-base font-bold tracking-[-0.02em] text-[#09090B] truncate">
                Your Bag
              </h2>
              <span className="font-mono text-xs text-zinc-500 tabular-nums">
                ({cartCount} {cartCount === 1 ? 'item' : 'items'})
              </span>
            </div>
            <p className="font-mono text-[11px] text-zinc-500 mt-0.5 truncate">
              {highlightedSku
                ? `Express DM Item · ${highlightedSku}`
                : `${vendor.storeName} · ${formatCurrency(cartTotal, selectedCurrency)}`}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close bag drawer"
            onClick={onClose}
            className="w-9 h-9 rounded-full border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Drawer Body */}
        <form
          id="mbite-slideover-checkout-form"
          onSubmit={onSubmitOrder}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-6"
        >
          {/* 1. Cart Items */}
          <div className="space-y-2.5">
            {cart.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl border border-[#E4E4E7] bg-[#F7F7F5] text-center space-y-2">
                <ShoppingBag className="w-6 h-6 text-zinc-400 mx-auto" />
                <div className="text-sm font-semibold text-[#09090B]">Your bag is empty</div>
                <p className="text-xs text-zinc-500">
                  Add any item from {vendor.storeName} to begin secure WhatsApp or Mbite Escrow checkout.
                </p>
              </div>
            ) : (
              cart.map((item) => {
                const unitDisplay = convertMbiteAmount({
                  amountInBase: item.product.price,
                  fromCurrency: vendor.currency || 'NGN',
                  toCurrency: selectedCurrency,
                });
                const isHighlighted =
                  Boolean(highlightedSku) &&
                  item.product.sku.trim().toLowerCase() === highlightedSku?.trim().toLowerCase();
                return (
                  <div
                    key={item.product.id}
                    data-testid={isHighlighted ? 'highlighted-autocart-item' : undefined}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                      isHighlighted
                        ? 'border-[#10B981]/50 bg-[#10B981]/[0.04]'
                        : 'border-[#E4E4E7] bg-[#F7F7F5]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-14 rounded-lg bg-[#F3F3F0] border border-[#E4E4E7] overflow-hidden shrink-0 flex items-center justify-center">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-zinc-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-[10px] text-zinc-500 uppercase">
                          {item.product.sku}
                        </div>
                        <div className="text-xs font-bold text-[#09090B] truncate">
                          {item.product.name}
                        </div>
                        <div className="font-mono text-xs font-semibold text-zinc-700 tabular-nums mt-0.5">
                          {formatCurrency(unitDisplay, selectedCurrency)} × {item.quantity}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white p-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.product.name}`}
                        onClick={() => onUpdateQty(item.product.id, -1)}
                        className="w-7 h-7 rounded-md hover:bg-[#F7F7F5] text-zinc-700 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-xs font-bold text-[#09090B] w-5 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.product.name}`}
                        onClick={() => onUpdateQty(item.product.id, 1)}
                        className="w-7 h-7 rounded-md hover:bg-[#F7F7F5] text-zinc-700 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* 2. Delivery Zone & Promo Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E4E4E7]">
            <div className="space-y-1.5">
              <label
                htmlFor="drawer-delivery-zone"
                className="block text-[11px] font-semibold text-zinc-600"
              >
                Delivery Zone
              </label>
              <select
                id="drawer-delivery-zone"
                aria-label="Select Delivery Zone"
                value={selectedZone?.id || 'pickup'}
                onChange={(e) => onSelectZoneId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-xs font-medium text-[#09090B]"
              >
                {activeZones.map((zone) => {
                  const convertedRate = convertMbiteAmount({
                    amountInBase: zone.flatRate,
                    fromCurrency: vendor.currency || 'NGN',
                    toCurrency: selectedCurrency,
                  });
                  return (
                    <option key={zone.id} value={zone.id}>
                      {zone.name} — {formatCurrency(convertedRate, selectedCurrency)}
                    </option>
                  );
                })}
                <option value="pickup">Store Pickup — Free</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="drawer-promo-input"
                className="block text-[11px] font-semibold text-zinc-600"
              >
                Promo Code
              </label>
              <div className="flex gap-1.5">
                <input
                  id="drawer-promo-input"
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => onPromoCodeInputChange(e.target.value.toUpperCase())}
                  placeholder="SAVE10"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] font-mono text-xs font-semibold uppercase text-[#09090B]"
                />
                <button
                  type="button"
                  onClick={onApplyPromoCode}
                  className="px-3 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {appliedPromoCode && (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg border border-[#10B981]/30 bg-[#10B981]/[0.06] text-xs">
              <span className="font-mono font-semibold text-emerald-900">
                Promo Active: {appliedPromoCode}
              </span>
              <button
                type="button"
                onClick={onClearPromoCode}
                className="text-rose-600 hover:underline font-semibold cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
          {promoFeedback && !appliedPromoCode && (
            <div
              className={`text-xs font-semibold ${
                promoFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {promoFeedback.text}
            </div>
          )}

          {/* 3. Mbite Escrow Protection (+1% vault fee) Cobalt/Mint Trust Card */}
          {vendor.escrowEnabled && (
            <label
              data-testid="drawer-escrow-trust-card"
              className="block p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.03] cursor-pointer transition-colors hover:bg-[#2563EB]/[0.05]"
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={escrowSelected}
                  onChange={(e) => onToggleEscrow(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#2563EB] cursor-pointer shrink-0"
                />
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#09090B] inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
                      <span>Mbite Escrow Protection (+1% vault fee)</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold tracking-tight ${
                        escrowSelected ? 'text-[#10B981]' : 'text-[#2563EB]'
                      }`}
                    >
                      {escrowSelected ? '[ VAULT ACTIVE ]' : '[ RECOMMENDED ]'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    Funds route directly to <strong>Mbite&apos;s Central Escrow Vault</strong> and remain locked until you inspect and sign off on delivery.
                  </p>
                </div>
              </div>
            </label>
          )}

          {/* 4. Segmented Payment Rail Tabs (Bank Transfer / Mobile Money / USDT/USDC) */}
          <div className="space-y-3 pt-4 border-t border-[#E4E4E7]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#09090B]">Payment Rail</span>
              <span
                className={`font-mono text-[10px] font-semibold ${
                  checkoutBreakdown.escrowProtected ? 'text-[#2563EB]' : 'text-zinc-500'
                }`}
              >
                {checkoutBreakdown.escrowProtected
                  ? 'ROUTING TO MBITE CENTRAL VAULT'
                  : 'DIRECT TO VERIFIED VENDOR'}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="Payment Methods"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]"
            >
              {paymentTabs.map((tab) => {
                const active = selectedPaymentMethod === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSelectPaymentMethod(tab.id)}
                    className={`px-2 py-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#09090B] shadow-xs border border-[#E4E4E7]'
                        : 'text-zinc-600 hover:text-[#09090B]'
                    }`}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Payment Destination Card */}
            {selectedPaymentMethod === 'Direct Bank Transfer' &&
              (checkoutBreakdown.escrowProtected ? (
                <div
                  aria-label="Mbite Official Central Escrow Bank Account"
                  className="p-3.5 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.03] space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#09090B] inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Mbite Central Escrow Bank Accounts</span>
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                      [ PROTECTED VAULT ]
                    </span>
                  </div>
                  <div className="space-y-2">
                    {platformEscrowAccounts.bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-2.5 rounded-lg bg-white border border-[#E4E4E7] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold text-[#09090B] truncate">
                            {acc.bankName}
                          </div>
                          <div className="font-mono text-xs font-bold text-[#2563EB] tabular-nums tracking-tight">
                            {acc.accountNumber}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500 truncate">
                            {acc.accountName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyAccountText(acc.id, acc.accountNumber)}
                          className="px-2 py-1 rounded-md border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 font-mono text-[10px] font-semibold text-[#09090B] inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          {copiedAccountKey === acc.id ? (
                            <>
                              <Check className="w-3 h-3 text-[#10B981]" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    Transfer exact{' '}
                    <strong className="font-mono text-[#09090B]">
                      {formatCurrency(checkoutBreakdown.finalTotal, selectedCurrency)}
                    </strong>{' '}
                    into Mbite&apos;s Central Escrow Vault above—never directly to the merchant.
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#09090B]">Verified Vendor Bank Account</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyAccountText('vendor-bank', vendor.bankDetails.accountNumber)
                      }
                      className="font-mono text-[10px] font-semibold text-zinc-600 hover:text-[#09090B] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedAccountKey === 'vendor-bank' ? (
                        <>
                          <Check className="w-3 h-3 text-[#10B981]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy No.</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="font-mono font-bold text-[#09090B] tabular-nums">
                    {vendor.bankDetails.bankName} · {vendor.bankDetails.accountNumber}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    {vendor.bankDetails.accountName}
                  </div>
                </div>
              ))}

            {selectedPaymentMethod === 'Mobile Money' &&
              (checkoutBreakdown.escrowProtected ? (
                <div
                  aria-label="Mbite Official Central Escrow Mobile Money"
                  className="p-3.5 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.03] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#09090B] inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Mbite Central Escrow Mobile Money</span>
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#10B981]">
                      [ ESCROW MOMO ]
                    </span>
                  </div>
                  <div className="font-mono font-bold text-[#09090B]">
                    {platformEscrowAccounts.mobileMoney.provider} ·{' '}
                    {platformEscrowAccounts.mobileMoney.number}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    {platformEscrowAccounts.mobileMoney.accountName}
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-1.5 text-xs">
                  <div className="font-bold text-[#09090B]">Vendor Mobile Money Account</div>
                  <div className="font-mono font-bold text-[#09090B]">
                    {vendor.mobileMoneyDetails?.provider} · {vendor.mobileMoneyDetails?.number}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-500">
                    {vendor.mobileMoneyDetails?.accountName}
                  </div>
                </div>
              ))}

            {selectedPaymentMethod === 'USDT/USDC Crypto Payment' && cryptoEnabled && (
              <div className="p-3.5 rounded-xl bg-[#09090B] text-white space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {checkoutBreakdown.escrowProtected
                      ? 'Mbite Central Escrow Wallet'
                      : 'USDT / USDC Settlement Wallet'}
                  </span>
                  <div className="inline-flex rounded-lg bg-zinc-900 border border-zinc-800 p-0.5">
                    {(['TRC20', 'ERC20'] as const).map((net) => (
                      <button
                        key={net}
                        type="button"
                        onClick={() => onSelectCryptoNetwork(net)}
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold cursor-pointer ${
                          selectedCryptoNetwork === net
                            ? 'bg-white text-[#09090B]'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {net}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="font-mono text-xs text-zinc-300 tabular-nums">
                  Exact Amount:{' '}
                  <strong className="text-[#10B981]">
                    {usdtTotalEquivalent.toFixed(2)} USDT / USDC
                  </strong>
                </div>

                <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 font-mono text-[11px] break-all text-zinc-200">
                  {activeWalletAddress || 'No wallet address configured'}
                </div>

                <button
                  type="button"
                  onClick={onCopyCryptoAddress}
                  className="w-full py-2 px-3 rounded-lg bg-white hover:bg-zinc-200 text-[#09090B] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {cryptoCopiedFeedback ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Address Copied — Paste TX Hash Below</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Wallet Address</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* 5. Totals Ledger */}
          <div className="p-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-2 text-xs">
            <div className="flex items-center justify-between text-zinc-600">
              <span>Items Subtotal</span>
              <span className="font-mono font-semibold text-[#09090B] tabular-nums">
                {formatCurrency(checkoutBreakdown.subtotal, selectedCurrency)}
              </span>
            </div>
            {checkoutBreakdown.discountAmount > 0 && (
              <div className="flex items-center justify-between text-[#10B981] font-semibold">
                <span>Discount ({checkoutBreakdown.appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrency(checkoutBreakdown.discountAmount, selectedCurrency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-zinc-600">
              <span>Delivery ({selectedZone?.name || 'Pickup'})</span>
              <span className="font-mono font-semibold text-[#09090B] tabular-nums">
                {checkoutBreakdown.shippingDiscount > 0
                  ? 'FREE'
                  : formatCurrency(checkoutBreakdown.netDeliveryFee, selectedCurrency)}
              </span>
            </div>
            {checkoutBreakdown.escrowProtected && (
              <div className="flex items-center justify-between text-[#2563EB] font-semibold">
                <span>Mbite Escrow Vault Fee (1%)</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrency(checkoutBreakdown.escrowFee, selectedCurrency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2.5 border-t border-[#E4E4E7] text-sm font-bold text-[#09090B]">
              <span>
                {checkoutBreakdown.escrowProtected
                  ? 'Total Payable to Escrow'
                  : 'Total Payable'}
              </span>
              <span className="font-mono tabular-nums">
                {formatCurrency(checkoutBreakdown.finalTotal, selectedCurrency)}
              </span>
            </div>
          </div>

          {/* 6. Buyer Shipping Details & Escrow Proof */}
          <div className="space-y-3 pt-2 border-t border-[#E4E4E7]">
            <div className="text-xs font-bold text-[#09090B]">Delivery &amp; Contact Details</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="drawer-buyer-name"
                  className="block text-[11px] font-semibold text-zinc-600"
                >
                  Full Name *
                </label>
                <input
                  id="drawer-buyer-name"
                  type="text"
                  required
                  placeholder="e.g. Chioma Nwosu"
                  value={buyerName}
                  onChange={(e) => onBuyerNameChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-xs text-[#09090B]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="drawer-buyer-phone"
                  className="block text-[11px] font-semibold text-zinc-600"
                >
                  WhatsApp / Phone *
                </label>
                <input
                  id="drawer-buyer-phone"
                  type="text"
                  required
                  placeholder="0803 123 4567"
                  value={buyerPhone}
                  onChange={(e) => onBuyerPhoneChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] font-mono text-xs text-[#09090B]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="drawer-buyer-address"
                className="block text-[11px] font-semibold text-zinc-600"
              >
                Delivery Address *
              </label>
              <input
                id="drawer-buyer-address"
                type="text"
                required
                placeholder="Street address, area & city"
                value={buyerAddress}
                onChange={(e) => onBuyerAddressChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#09090B] text-xs text-[#09090B]"
              />
            </div>

            {checkoutBreakdown.escrowProtected && (
              <div className="p-3.5 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.03] space-y-2.5 text-xs">
                <div className="font-bold text-[#09090B] inline-flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Escrow Payment Proof</span>
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-escrow-ref"
                    className="block text-[11px] font-semibold text-zinc-700"
                  >
                    Payment Reference Number or TX Hash *
                  </label>
                  <input
                    id="drawer-escrow-ref"
                    aria-label="Payment Reference Number or TX Hash"
                    type="text"
                    placeholder="e.g. NIP-998811 or 0xTXHASH..."
                    value={escrowPaymentReference}
                    onChange={(e) => onEscrowPaymentReferenceChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] font-mono text-xs text-[#09090B]"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-escrow-proof-upload"
                    className="w-full px-3 py-2 rounded-lg border border-dashed border-[#2563EB]/40 bg-white hover:bg-[#F7F7F5] flex items-center justify-between gap-2 cursor-pointer text-[11px] font-medium text-zinc-700"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Upload className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span className="truncate">
                        {escrowProofFileName || 'Attach transfer screenshot / receipt (optional)'}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#2563EB] shrink-0">
                      Browse
                    </span>
                  </label>
                  <input
                    id="drawer-escrow-proof-upload"
                    aria-label="Upload Transfer Screenshot or Proof"
                    type="file"
                    accept="image/*,.pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onEscrowProofFileChange(file.name);
                    }}
                  />
                </div>
                {escrowProofError && (
                  <div
                    role="alert"
                    className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5"
                  >
                    {escrowProofError}
                  </div>
                )}
              </div>
            )}
          </div>
        </form>

        {/* Sticky Drawer Footer CTA */}
        <div className="px-6 py-4 border-t border-[#E4E4E7] bg-white shadow-[0_-8px_24px_-12px_rgba(9,9,11,0.08)] shrink-0 space-y-2.5">
          {cart.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500 font-medium">
                {checkoutBreakdown.escrowProtected
                  ? 'Total to Escrow Vault (incl. 1% fee)'
                  : 'Total Payable'}
              </span>
              <span className="font-mono text-sm font-bold text-[#09090B] tabular-nums">
                {formatCurrency(checkoutBreakdown.finalTotal, selectedCurrency)}
              </span>
            </div>
          )}
          <button
            type="submit"
            form="mbite-slideover-checkout-form"
            disabled={cart.length === 0}
            className={`w-full py-3 px-4 rounded-xl disabled:opacity-40 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-xs ${
              checkoutBreakdown.escrowProtected
                ? 'bg-[#09090B] hover:bg-zinc-800'
                : brandTheme.primaryButtonClass
            }`}
          >
            {checkoutBreakdown.escrowProtected ? (
              <>
                <Lock className="w-4 h-4 text-[#10B981]" />
                <span>Submit Escrow Payment Proof</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Complete Order via WhatsApp</span>
              </>
            )}
          </button>
          <p className="text-center font-mono text-[10px] text-zinc-500">
            {checkoutBreakdown.escrowProtected
              ? 'Escrow principal locked until buyer delivery confirmation'
              : 'Generates prefilled WhatsApp order receipt + live tracking link'}
          </p>
        </div>
      </aside>
    </div>
  );
};
