import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  FileCheck2,
  Gift,
  Landmark,
  Lock,
  Minus,
  Package,
  Plus,
  Send,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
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
  StorefrontLoyaltyTransaction,
  computeStorefrontExpiringLoyaltyPoints,
  convertMbiteAmount,
  getRecentStorefrontLoyaltyHistory,
} from '../../utils/standaloneMbiteLogic';
import { PlatformEscrowAccountsConfig } from '../../utils/escrow';
import { formatCurrency } from '../../utils/currency';
import {
  MBITE_CHECKOUT_CURRENCIES,
  formatCountdownMmSs,
  generateDynamicVirtualAccount,
  type MbiteDiasporaGiftPayload,
  type MbiteDynamicVirtualAccount,
  type MbitePinRoutingRule,
  type MbiteSettlementCurrency,
} from '../../utils/mbiteVirtualEscrowLogic';
import { useMbiteCore } from '../../context/MbiteCoreContext';

export interface MbiteCheckoutBreakdown {
  subtotal: number;
  discountAmount: number;
  netDeliveryFee: number;
  shippingDiscount: number;
  escrowProtected: boolean;
  escrowFee: number;
  finalTotal: number;
  appliedCoupon?: { code: string } | null;
  loyaltyPointsAvailable?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyDiscountAmount?: number;
  loyaltyPointsEarnedPreview?: number;
}

interface MbiteStorefrontBagDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: StandaloneMbiteVendor;
  brandTheme: MbiteBrandThemePalette;
  selectedCurrency: string;
  onSelectCurrency?: (currency: MbiteSettlementCurrency) => void;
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
  onSimulateInstantBankWebhook?: (params: {
    virtualAccount: MbiteDynamicVirtualAccount;
    settlementCurrency: MbiteSettlementCurrency;
    gift: MbiteDiasporaGiftPayload;
  }) => Promise<void> | void;
  webhookSimulating?: boolean;
  webhookSimError?: string | null;
  availableLoyaltyPoints?: number;
  redeemLoyaltyPoints?: boolean;
  onToggleRedeemLoyaltyPoints?: (checked: boolean) => void;
  expiringPointsWithin30Days?: number;
  loyaltyPointsDaysUntilExpiry?: number;
  loyaltyHistory?: StorefrontLoyaltyTransaction[];
}

export const MbiteStorefrontBagDrawer: React.FC<MbiteStorefrontBagDrawerProps> = ({
  isOpen,
  onClose,
  vendor,
  brandTheme,
  selectedCurrency,
  onSelectCurrency,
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
  onSimulateInstantBankWebhook,
  webhookSimulating = false,
  webhookSimError = null,
  availableLoyaltyPoints,
  redeemLoyaltyPoints,
  onToggleRedeemLoyaltyPoints,
  expiringPointsWithin30Days,
  loyaltyPointsDaysUntilExpiry,
  loyaltyHistory,
}) => {
  const mbiteCore = useMbiteCore();
  const resolvedAvailablePoints =
    typeof availableLoyaltyPoints === 'number'
      ? availableLoyaltyPoints
      : mbiteCore.getBuyerLoyaltyPoints(buyerPhone);
  const resolvedRedeemPoints =
    typeof redeemLoyaltyPoints === 'boolean'
      ? redeemLoyaltyPoints
      : mbiteCore.redeemStorefrontPoints;
  const handleToggleRedeemPoints = (checked: boolean) => {
    if (onToggleRedeemLoyaltyPoints) {
      onToggleRedeemLoyaltyPoints(checked);
    } else {
      mbiteCore.setRedeemStorefrontPoints(checked);
    }
  };

  const recentLoyaltyTransactions = useMemo(
    () =>
      getRecentStorefrontLoyaltyHistory(
        loyaltyHistory && loyaltyHistory.length > 0
          ? loyaltyHistory
          : mbiteCore.storefrontLoyaltyHistory,
        5
      ),
    [loyaltyHistory, mbiteCore.storefrontLoyaltyHistory]
  );
  const [showLoyaltyHistory, setShowLoyaltyHistory] = useState(false);

  const loyaltyExpiryStatus = useMemo(
    () =>
      computeStorefrontExpiringLoyaltyPoints({
        availablePoints: resolvedAvailablePoints,
        expiringPoints: expiringPointsWithin30Days,
        daysUntilExpiry: loyaltyPointsDaysUntilExpiry,
      }),
    [resolvedAvailablePoints, expiringPointsWithin30Days, loyaltyPointsDaysUntilExpiry]
  );
  const [isExpiryTooltipPinned, setIsExpiryTooltipPinned] = useState(false);
  const [isExpiryTooltipHovered, setIsExpiryTooltipHovered] = useState(false);
  const showExpiryTooltip = isExpiryTooltipPinned || isExpiryTooltipHovered;

  const [copiedAccountKey, setCopiedAccountKey] = useState<string | null>(null);
  const [vaProvider, setVaProvider] = useState<'Moniepoint' | 'VFD'>('Moniepoint');
  const [countdownSeconds, setCountdownSeconds] = useState<number>(29 * 60 + 59);
  const [sessionSeed] = useState<string>(() => `VA-${Date.now().toString().slice(-6)}`);

  // Diaspora Gifting State
  const [isGift, setIsGift] = useState(false);
  const [payerName, setPayerName] = useState('');
  const [payerContact, setPayerContact] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientAddress, setRecipientAddress] = useState('');
  const [giftNote, setGiftNote] = useState('');
  const [pinRouting, setPinRouting] = useState<MbitePinRoutingRule>('recipient');
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);

  const activeCurrency: MbiteSettlementCurrency = useMemo(() => {
    const up = (selectedCurrency || 'NGN').toUpperCase();
    if (up === 'USD' || up === 'GBP' || up === 'USDT') return up;
    return 'NGN';
  }, [selectedCurrency]);

  const dynamicVirtualAccount = useMemo(
    () =>
      generateDynamicVirtualAccount({
        seedKey: `${vendor.storeSlug}-${sessionSeed}-${vaProvider}`,
        vendorName: vendor.storeName,
        provider: vaProvider,
        usdtAddress: activeWalletAddress || vendor.cryptoSettings?.trc20Address,
        usdtNetwork: selectedCryptoNetwork,
      }),
    [
      vendor.storeSlug,
      vendor.storeName,
      vendor.cryptoSettings?.trc20Address,
      sessionSeed,
      vaProvider,
      activeWalletAddress,
      selectedCryptoNetwork,
    ]
  );

  // Live 29:59 countdown timer while drawer is open
  useEffect(() => {
    if (!isOpen) return;
    setCountdownSeconds(29 * 60 + 59);
    const timer = window.setInterval(() => {
      setCountdownSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, vaProvider]);

  if (!isOpen) return null;

  const copyAccountText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedAccountKey(key);
    setTimeout(() => setCopiedAccountKey((prev) => (prev === key ? null : prev)), 2200);
  };

  const handleCurrencyPillClick = (currencyCode: MbiteSettlementCurrency) => {
    onSelectCurrency?.(currencyCode);
    if (currencyCode === 'USDT' && cryptoEnabled) {
      onSelectPaymentMethod('USDT/USDC Crypto Payment');
    } else if (selectedPaymentMethod === 'USDT/USDC Crypto Payment') {
      onSelectPaymentMethod('Direct Bank Transfer');
    }
  };

  const handleSimulateWebhookClick = () => {
    if (cart.length === 0 || !onSimulateInstantBankWebhook) return;
    setLocalValidationError(null);

    if (isGift) {
      if (!payerName.trim() || !payerContact.trim()) {
        setLocalValidationError('Enter Payer Full Name and Payer WhatsApp / Email.');
        return;
      }
      if (!recipientName.trim() || !recipientPhone.trim() || !recipientAddress.trim()) {
        setLocalValidationError(
          'Enter Local Recipient Name, Phone, and Delivery Address.'
        );
        return;
      }
    }

    onSimulateInstantBankWebhook({
      virtualAccount: dynamicVirtualAccount,
      settlementCurrency: activeCurrency,
      gift: {
        isGift,
        payerName: isGift ? payerName.trim() : buyerName.trim(),
        payerContact: isGift ? payerContact.trim() : buyerPhone.trim(),
        recipientName: isGift ? recipientName.trim() : buyerName.trim(),
        recipientPhone: isGift ? recipientPhone.trim() : buyerPhone.trim(),
        recipientAddress: isGift ? recipientAddress.trim() : buyerAddress.trim(),
        giftNote: isGift ? giftNote.trim() : '',
        pinRouting,
      },
    });
  };

  const paymentTabs: { id: StandaloneMbitePaymentMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'Direct Bank Transfer', label: 'Dynamic Bank', icon: <Landmark className="w-3.5 h-3.5" /> },
    { id: 'Mobile Money', label: 'Mobile Money', icon: <Smartphone className="w-3.5 h-3.5" /> },
    ...(cryptoEnabled
      ? [
          {
            id: 'USDT/USDC Crypto Payment' as const,
            label: 'USDT Vault',
            icon: <Wallet className="w-3.5 h-3.5" />,
          },
        ]
      : []),
  ];

  const isUsdtMode =
    activeCurrency === 'USDT' || selectedPaymentMethod === 'USDT/USDC Crypto Payment';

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
      <aside className="relative w-full max-w-md sm:max-w-[520px] h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E4E4E7] bg-white shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#09090B] shrink-0" />
                <h2 className="text-base font-bold tracking-tight text-[#09090B] truncate">
                  Your Bag &amp; Escrow Checkout
                </h2>
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  ({cartCount} {cartCount === 1 ? 'item' : 'items'})
                </span>
              </div>
              <p className="font-mono text-[11px] text-zinc-500 mt-0.5 truncate">
                {highlightedSku
                  ? `Express DM Item · ${highlightedSku}`
                  : `${vendor.storeName} · ${formatCurrency(cartTotal, activeCurrency)}`}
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

          {/* Customer Total Loyalty Points Balance Strip (Tactile Spatial OS Monospace) */}
          <div
            data-testid="drawer-header-loyalty-balance"
            className="group p-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-white hover:border-zinc-300 hover:shadow-[0_2px_8px_rgba(9,9,11,0.04)] transition-all duration-150 space-y-3"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[#09090B] text-white flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]">
                  <Sparkles className="w-4 h-4 text-[#10B981]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      LOYALTY POINTS BALANCE
                    </span>
                    <span aria-hidden="true" className="font-mono text-[10px] text-zinc-400">
                      ·
                    </span>
                    <button
                      type="button"
                      data-testid="view-loyalty-activity-btn"
                      aria-expanded={showLoyaltyHistory}
                      onClick={() => setShowLoyaltyHistory((prev) => !prev)}
                      className="font-mono text-[10px] font-bold text-[#2563EB] hover:text-blue-700 hover:underline cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      {showLoyaltyHistory ? 'Hide Activity' : 'View Activity'}
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-zinc-600 tabular-nums truncate block">
                    Worth{' '}
                    {formatCurrency(
                      convertMbiteAmount({
                        amountInBase: resolvedAvailablePoints,
                        fromCurrency: 'NGN',
                        toCurrency: activeCurrency,
                      }),
                      activeCurrency
                    )}{' '}
                    instant discount
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0 space-y-0.5">
                <span
                  data-testid="drawer-top-loyalty-points-value"
                  className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums tracking-tight block"
                >
                  {resolvedAvailablePoints.toLocaleString()} PTS
                </span>
                <span className="font-mono text-[10px] font-semibold text-[#10B981] tabular-nums block">
                  {resolvedRedeemPoints && (checkoutBreakdown.loyaltyPointsRedeemed ?? 0) > 0
                    ? `−${(checkoutBreakdown.loyaltyPointsRedeemed ?? 0).toLocaleString()} PTS APPLIED`
                    : `1 PT = ${formatCurrency(
                        convertMbiteAmount({
                          amountInBase: 1,
                          fromCurrency: 'NGN',
                          toCurrency: activeCurrency,
                        }),
                        activeCurrency
                      )}`}
                </span>
              </div>
            </div>

            {loyaltyExpiryStatus.hasExpiringSoon && (
              <div className="relative pt-2.5 border-t border-[#E4E4E7] flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="loyalty-expiry-warning-badge"
                  title={`${loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts expire in ${loyaltyExpiryStatus.daysUntilExpiry} days (${loyaltyExpiryStatus.expiryDateLabel}) — toggle points discount below to redeem immediately.`}
                  onClick={() => setIsExpiryTooltipPinned((prev) => !prev)}
                  onMouseEnter={() => setIsExpiryTooltipHovered(true)}
                  onMouseLeave={() => setIsExpiryTooltipHovered(false)}
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#E11D48] cursor-pointer text-left"
                >
                  <AlertTriangle className="w-3 h-3 text-[#E11D48] shrink-0" />
                  <span>
                    {loyaltyExpiryStatus.expiringPoints.toLocaleString()} PTS EXPIRING IN{' '}
                    {loyaltyExpiryStatus.daysUntilExpiry} DAYS ({loyaltyExpiryStatus.expiryDateLabel.toUpperCase()})
                  </span>
                </button>
                {!resolvedRedeemPoints && (
                  <button
                    type="button"
                    data-testid="loyalty-expiry-redeem-now-btn"
                    onClick={() => handleToggleRedeemPoints(true)}
                    className="px-2 py-0.5 rounded bg-[#09090B] hover:bg-zinc-800 text-white font-mono text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    REDEEM NOW
                  </button>
                )}
                {showExpiryTooltip && (
                  <div
                    role="tooltip"
                    data-testid="loyalty-expiry-tooltip"
                    className="absolute left-0 top-full mt-1.5 z-30 w-full p-2.5 rounded-lg bg-[#09090B] text-white font-mono text-[10px] leading-relaxed shadow-lg border border-zinc-800"
                  >
                    {loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts (worth{' '}
                    {formatCurrency(
                      convertMbiteAmount({
                        amountInBase: loyaltyExpiryStatus.expiringPoints,
                        fromCurrency: 'NGN',
                        toCurrency: activeCurrency,
                      }),
                      activeCurrency
                    )}
                    ) expire within 30 days on {loyaltyExpiryStatus.expiryDateLabel}. Apply your points
                    on this order so they don&apos;t expire unused.
                  </div>
                )}
              </div>
            )}

            {/* Loyalty History View (Last 5 Earned / Redeemed Transactions in Monospace List Layout) */}
            {showLoyaltyHistory && (
              <div
                data-testid="loyalty-history-view"
                aria-label="Loyalty History"
                className="pt-2.5 border-t border-[#E4E4E7] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#09090B]">
                    Loyalty History · Last {recentLoyaltyTransactions.length} Transactions
                  </span>
                  <button
                    type="button"
                    data-testid="close-loyalty-history-btn"
                    onClick={() => setShowLoyaltyHistory(false)}
                    className="font-mono text-[10px] font-semibold text-zinc-500 hover:text-[#09090B] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    Close
                  </button>
                </div>
                <ul
                  data-testid="loyalty-history-list"
                  className="rounded-lg border border-[#E4E4E7] bg-white divide-y divide-[#E4E4E7] overflow-hidden"
                >
                  {recentLoyaltyTransactions.map((tx) => {
                    const isEarned = tx.type === 'earned';
                    return (
                      <li
                        key={tx.id}
                        data-testid="loyalty-history-item"
                        data-tx-type={tx.type}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 font-mono text-[11px] tabular-nums hover:bg-[#F7F7F5]/80 transition-colors duration-150"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="font-bold text-[#09090B]">#{tx.orderRef}</span>
                            <span aria-hidden="true" className="text-zinc-400">
                              ·
                            </span>
                            <span
                              className={`font-bold uppercase ${
                                isEarned ? 'text-[#10B981]' : 'text-[#E11D48]'
                              }`}
                            >
                              {isEarned ? 'EARNED' : 'REDEEMED'}
                            </span>
                            <span aria-hidden="true" className="text-zinc-400">
                              ·
                            </span>
                            <span className="text-zinc-500">{tx.dateLabel}</span>
                          </div>
                          <div className="text-[10px] text-zinc-600 truncate mt-0.5">
                            {tx.description}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`text-xs font-extrabold ${
                              isEarned ? 'text-[#10B981]' : 'text-[#E11D48]'
                            }`}
                          >
                            {isEarned ? '+' : '−'}
                            {tx.points.toLocaleString()} PTS
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            BAL: {tx.balanceAfter.toLocaleString()} PTS
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <form
          id="mbite-slideover-checkout-form"
          onSubmit={onSubmitOrder}
          className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
        >
          {/* 0. Multi-Currency & Rail Selector Pills */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                CURRENCY &amp; SETTLEMENT RAIL
              </span>
              <span className="font-mono text-[10px] text-[#2563EB] font-semibold">
                AUTO-FX ENABLED
              </span>
            </div>
            <div
              role="group"
              aria-label="Checkout Currency Selector"
              className="grid grid-cols-4 gap-1.5"
            >
              {MBITE_CHECKOUT_CURRENCIES.map((cur) => {
                const isSelected = activeCurrency === cur.code;
                return (
                  <button
                    key={cur.code}
                    type="button"
                    data-testid={`checkout-currency-${cur.code}`}
                    onClick={() => handleCurrencyPillClick(cur.code)}
                    className={`py-2 px-2 rounded-xl border font-mono text-[11px] font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                        : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7] hover:bg-white hover:text-[#09090B]'
                    }`}
                  >
                    {cur.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1. Cart Items */}
          <div className="space-y-2.5">
            {cart.length === 0 ? (
              <div className="py-10 px-4 rounded-2xl border border-[#E4E4E7] bg-[#F7F7F5] text-center space-y-2">
                <ShoppingBag className="w-6 h-6 text-zinc-400 mx-auto" />
                <div className="text-sm font-semibold text-[#09090B]">Your bag is empty</div>
                <p className="text-xs text-zinc-500">
                  Add any item from {vendor.storeName} to unlock Dynamic Virtual Account Escrow.
                </p>
              </div>
            ) : (
              cart.map((item) => {
                const unitDisplay = convertMbiteAmount({
                  amountInBase: item.product.price,
                  fromCurrency: vendor.currency || 'NGN',
                  toCurrency: activeCurrency,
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
                          {formatCurrency(unitDisplay, activeCurrency)} × {item.quantity}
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
                    toCurrency: activeCurrency,
                  });
                  return (
                    <option key={zone.id} value={zone.id}>
                      {zone.name} — {formatCurrency(convertedRate, activeCurrency)}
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
                  className="px-3 py-2 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 tactile-btn-shadow"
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
                className="text-[#E11D48] hover:underline font-semibold cursor-pointer"
              >
                Remove
              </button>
            </div>
          )}
          {promoFeedback && !appliedPromoCode && (
            <div
              className={`text-xs font-semibold ${
                promoFeedback.type === 'error' ? 'text-[#E11D48]' : 'text-[#10B981]'
              }`}
            >
              {promoFeedback.text}
            </div>
          )}

          {/* 2b. Buyer Loyalty Points Discount Toggle */}
          <div
            data-testid="storefront-loyalty-card"
            className={`group p-4 rounded-xl border transition-all duration-150 ${
              resolvedRedeemPoints && resolvedAvailablePoints > 0
                ? 'border-[#10B981] bg-[#10B981]/[0.06] hover:bg-[#10B981]/[0.09] hover:shadow-[0_2px_8px_rgba(16,185,129,0.08)]'
                : 'border-[#E4E4E7] bg-[#F7F7F5] hover:bg-white hover:border-zinc-300 hover:shadow-[0_2px_8px_rgba(9,9,11,0.04)]'
            }`}
          >
            <label className="flex items-start justify-between gap-3.5 cursor-pointer">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-150 group-hover:scale-[1.03] ${
                    resolvedRedeemPoints && resolvedAvailablePoints > 0
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#09090B] text-white'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tracking-tight text-[#09090B]">
                      Spend Loyalty Points as Discount
                    </span>
                    <span
                      data-testid="storefront-loyalty-balance"
                      className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#E4E4E7] group-hover:border-zinc-300 text-[#09090B] tabular-nums transition-colors"
                    >
                      {resolvedAvailablePoints.toLocaleString()} pts available
                    </span>
                    {loyaltyExpiryStatus.hasExpiringSoon && (
                      <span
                        data-testid="storefront-loyalty-card-expiry-label"
                        title={`${loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts expire in ${loyaltyExpiryStatus.daysUntilExpiry} days (${loyaltyExpiryStatus.expiryDateLabel}) — redeem now for an instant discount.`}
                        className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48]/10 border border-[#E11D48]/30 text-[#E11D48] inline-flex items-center gap-1 tabular-nums"
                      >
                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts expire in{' '}
                          {loyaltyExpiryStatus.daysUntilExpiry}d
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    {resolvedAvailablePoints > 0 ? (
                      <>
                        Worth{' '}
                        <span className="font-mono font-bold text-[#10B981] tabular-nums">
                          {formatCurrency(
                            convertMbiteAmount({
                              amountInBase: resolvedAvailablePoints,
                              fromCurrency: 'NGN',
                              toCurrency: activeCurrency,
                            }),
                            activeCurrency
                          )}
                        </span>{' '}
                        off your bag (up to 50% of subtotal).
                      </>
                    ) : (
                      `Complete this order to earn 1 point per ${formatCurrency(
                        convertMbiteAmount({
                          amountInBase: 100,
                          fromCurrency: 'NGN',
                          toCurrency: activeCurrency,
                        }),
                        activeCurrency
                      )} spent.`
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {resolvedRedeemPoints &&
                      (checkoutBreakdown.loyaltyDiscountAmount ?? 0) > 0 && (
                        <span
                          data-testid="storefront-loyalty-active-saving"
                          className="font-mono text-[10px] font-bold text-[#10B981] tabular-nums"
                        >
                          ✓ Applying −
                          {formatCurrency(
                            checkoutBreakdown.loyaltyDiscountAmount ?? 0,
                            activeCurrency
                          )}{' '}
                          ({(checkoutBreakdown.loyaltyPointsRedeemed ?? 0).toLocaleString()} pts)
                        </span>
                      )}
                    {(checkoutBreakdown.loyaltyPointsEarnedPreview ?? 0) > 0 && (
                      <span
                        data-testid="storefront-loyalty-earn-preview"
                        className="font-mono text-[10px] font-semibold text-[#2563EB] tabular-nums"
                      >
                        +{(checkoutBreakdown.loyaltyPointsEarnedPreview ?? 0).toLocaleString()} pts
                        earned on completion
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                data-testid="storefront-loyalty-toggle"
                disabled={resolvedAvailablePoints <= 0 || cart.length === 0}
                checked={Boolean(resolvedRedeemPoints && resolvedAvailablePoints > 0)}
                onChange={(e) => handleToggleRedeemPoints(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[#10B981] cursor-pointer shrink-0 disabled:opacity-40"
              />
            </label>
          </div>

          {/* 3. Diaspora Gifting Toggle (Cobalt-accented) */}
          <div
            data-testid="diaspora-gift-section"
            className="p-4 rounded-xl border border-[#2563EB]/30 bg-[#2563EB]/[0.03] space-y-3.5"
          >
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Gift className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold tracking-tight text-[#09090B]">
                    Sending as a Gift (Different Recipient)
                  </div>
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    Pay from abroad in NGN, USD, GBP, or USDT while we deliver locally with a
                    printed gift card &amp; 4-digit PIN protection.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                data-testid="diaspora-gift-toggle"
                checked={isGift}
                onChange={(e) => {
                  setIsGift(e.target.checked);
                  setLocalValidationError(null);
                }}
                className="mt-1 w-4 h-4 accent-[#2563EB] cursor-pointer shrink-0"
              />
            </label>

            {isGift && (
              <div className="space-y-3.5 pt-3 border-t border-[#2563EB]/20">
                {/* Payer Details */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    1. PAYER DETAILS (DIASPORA / SENDER)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      data-testid="gift-payer-name"
                      placeholder="Payer Full Name *"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] text-xs text-[#09090B]"
                    />
                    <input
                      type="text"
                      data-testid="gift-payer-contact"
                      placeholder="Payer WhatsApp / Email *"
                      value={payerContact}
                      onChange={(e) => setPayerContact(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] font-mono text-xs text-[#09090B]"
                    />
                  </div>
                </div>

                {/* Local Recipient Details */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    2. LOCAL RECIPIENT DETAILS
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      data-testid="gift-recipient-name"
                      placeholder="Recipient Full Name *"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] text-xs text-[#09090B]"
                    />
                    <input
                      type="text"
                      data-testid="gift-recipient-phone"
                      placeholder="Recipient Phone (e.g. 0803...)*"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] font-mono text-xs text-[#09090B]"
                    />
                  </div>
                  <input
                    type="text"
                    data-testid="gift-recipient-address"
                    placeholder="Recipient Local Delivery Address *"
                    value={recipientAddress}
                    onChange={(e) => setRecipientAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] text-xs text-[#09090B]"
                  />
                </div>

                {/* Printed Gift Card Note */}
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-gift-note"
                    className="font-mono text-[10px] font-bold uppercase text-[#2563EB] block"
                  >
                    3. PRINTED GIFT CARD NOTE (INCLUDED IN PACKAGE)
                  </label>
                  <textarea
                    id="drawer-gift-note"
                    data-testid="gift-note-input"
                    rows={2}
                    placeholder="Happy Birthday! Hope you love this surprise..."
                    value={giftNote}
                    onChange={(e) => setGiftNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-white focus:outline-none focus:border-[#2563EB] text-xs text-[#09090B]"
                  />
                </div>

                {/* 2-Option PIN Routing Rule */}
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                    4. 4-DIGIT DELIVERY PIN ROUTING RULE
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      className={`p-2.5 rounded-lg border cursor-pointer text-[11px] flex items-start gap-2 transition-colors ${
                        pinRouting === 'recipient'
                          ? 'bg-white border-[#2563EB] text-[#09090B]'
                          : 'bg-white/60 border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="mbite-pin-routing"
                        checked={pinRouting === 'recipient'}
                        onChange={() => setPinRouting('recipient')}
                        className="mt-0.5 accent-[#2563EB]"
                      />
                      <div>
                        <div className="font-bold">Send PIN to Recipient</div>
                        <div className="font-mono text-[10px] text-[#10B981]">Recommended</div>
                      </div>
                    </label>
                    <label
                      className={`p-2.5 rounded-lg border cursor-pointer text-[11px] flex items-start gap-2 transition-colors ${
                        pinRouting === 'payer'
                          ? 'bg-white border-[#2563EB] text-[#09090B]'
                          : 'bg-white/60 border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="mbite-pin-routing"
                        checked={pinRouting === 'payer'}
                        onChange={() => setPinRouting('payer')}
                        className="mt-0.5 accent-[#2563EB]"
                      />
                      <div>
                        <div className="font-bold">Keep PIN with Payer</div>
                        <div className="font-mono text-[10px] text-zinc-500">Surprise Drop-off</div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Mbite Escrow Protection (+1% vault fee) */}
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
                      <span>Mbite Escrow Vault (+1% Buyer Protection)</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold tracking-tight ${
                        escrowSelected ? 'text-[#10B981]' : 'text-[#2563EB]'
                      }`}
                    >
                      {escrowSelected ? '[ 4-DIGIT PIN ARMED ]' : '[ RECOMMENDED ]'}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-600 leading-relaxed">
                    Funds stay locked in Mbite&apos;s Central Escrow Vault until the 4-digit
                    delivery PIN is confirmed at drop-off.
                  </p>
                </div>
              </div>
            </label>
          )}

          {/* 5. Single-Use Dynamic Virtual Account Box (Moniepoint / VFD / USDT) */}
          {checkoutBreakdown.escrowProtected && (
            <section
              data-testid="dynamic-virtual-account-box"
              className="p-4 rounded-2xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#2563EB]" />
                  <span className="text-xs font-extrabold tracking-tight text-[#09090B]">
                    {isUsdtMode
                      ? 'Single-Use USDT Escrow Address'
                      : 'Single-Use Dynamic Virtual Account'}
                  </span>
                </div>
                <span
                  data-testid="virtual-account-countdown"
                  className="font-mono text-[11px] font-bold text-[#2563EB] bg-white px-2 py-0.5 rounded-md border border-[#E4E4E7] inline-flex items-center gap-1 tabular-nums"
                >
                  <Clock className="w-3 h-3" />
                  <span>{formatCountdownMmSs(countdownSeconds)}</span>
                </span>
              </div>

              {!isUsdtMode ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-zinc-500">
                      INSTANT AUTO-RECONCILE RAIL
                    </span>
                    <div className="inline-flex rounded-lg bg-white border border-[#E4E4E7] p-0.5">
                      {(['Moniepoint', 'VFD'] as const).map((prov) => (
                        <button
                          key={prov}
                          type="button"
                          onClick={() => setVaProvider(prov)}
                          className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold cursor-pointer ${
                            vaProvider === prov
                              ? 'bg-[#09090B] text-white'
                              : 'text-zinc-600 hover:text-[#09090B]'
                          }`}
                        >
                          {prov}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white border border-[#E4E4E7] flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-mono text-[10px] uppercase text-zinc-500">
                        {dynamicVirtualAccount.bankName}
                      </div>
                      <div
                        data-testid="dynamic-va-number"
                        className="font-mono text-lg font-extrabold text-[#09090B] tracking-wider tabular-nums"
                      >
                        {dynamicVirtualAccount.accountNumber}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500 truncate">
                        {dynamicVirtualAccount.accountName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyAccountText('dynamic-va', dynamicVirtualAccount.accountNumber)
                      }
                      className="px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 font-mono text-[11px] font-bold text-[#09090B] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {copiedAccountKey === 'dynamic-va' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#10B981]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#09090B] text-white space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">Mbite USDT Escrow Vault</span>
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
                    Exact Deposit:{' '}
                    <strong className="text-[#10B981]">
                      {usdtTotalEquivalent.toFixed(2)} USDT
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 font-mono text-[11px] break-all text-zinc-200">
                    {activeWalletAddress || dynamicVirtualAccount.usdtAddress}
                  </div>
                  <button
                    type="button"
                    onClick={onCopyCryptoAddress}
                    className="w-full py-2 px-3 rounded-lg bg-white hover:bg-zinc-200 text-[#09090B] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {cryptoCopiedFeedback ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#10B981]" />
                        <span>Address Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy USDT Escrow Address</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 text-[11px] text-zinc-600">
                <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                <span>
                  No receipt screenshot needed — payment auto-verifies via instant bank webhook &amp;
                  instantly issues your 4-digit delivery PIN.
                </span>
              </div>

              {(localValidationError || webhookSimError) && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-[#E11D48]/10 border border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]"
                >
                  {localValidationError || webhookSimError}
                </div>
              )}

              {onSimulateInstantBankWebhook && (
                <button
                  type="button"
                  data-testid="simulate-bank-webhook-btn"
                  disabled={cart.length === 0 || webhookSimulating}
                  onClick={handleSimulateWebhookClick}
                  className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 tactile-btn-shadow cursor-pointer transition-colors"
                >
                  <span>
                    {webhookSimulating
                      ? 'Verifying HMAC-SHA512 Payment Webhook...'
                      : '⚡ Simulate Instant Bank Webhook (Auto-Verify)'}
                  </span>
                </button>
              )}
            </section>
          )}

          {/* 6. Totals Ledger */}
          <div className="p-4 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-2 text-xs">
            <div className="flex items-center justify-between text-zinc-600">
              <span>Items Subtotal</span>
              <span className="font-mono font-semibold text-[#09090B] tabular-nums">
                {formatCurrency(checkoutBreakdown.subtotal, activeCurrency)}
              </span>
            </div>
            {checkoutBreakdown.discountAmount > 0 && (
              <div className="flex items-center justify-between text-[#10B981] font-semibold">
                <span>Discount ({checkoutBreakdown.appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums">
                  −{formatCurrency(checkoutBreakdown.discountAmount, activeCurrency)}
                </span>
              </div>
            )}
            {(checkoutBreakdown.loyaltyDiscountAmount ?? 0) > 0 && (
              <div
                data-testid="checkout-loyalty-discount"
                className="flex items-center justify-between text-[#10B981] font-semibold"
              >
                <span>
                  Loyalty Points Discount (
                  {(checkoutBreakdown.loyaltyPointsRedeemed ?? 0).toLocaleString()} pts)
                </span>
                <span className="font-mono tabular-nums">
                  −{formatCurrency(checkoutBreakdown.loyaltyDiscountAmount ?? 0, activeCurrency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-zinc-600">
              <span>Delivery ({selectedZone?.name || 'Pickup'})</span>
              <span className="font-mono font-semibold text-[#09090B] tabular-nums">
                {checkoutBreakdown.shippingDiscount > 0
                  ? 'FREE'
                  : formatCurrency(checkoutBreakdown.netDeliveryFee, activeCurrency)}
              </span>
            </div>
            {checkoutBreakdown.escrowProtected && (
              <div className="flex items-center justify-between text-[#2563EB] font-semibold">
                <span>1% Mbite Escrow Vault Fee</span>
                <span className="font-mono tabular-nums">
                  +{formatCurrency(checkoutBreakdown.escrowFee, activeCurrency)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2.5 border-t border-[#E4E4E7] text-sm font-bold text-[#09090B]">
              <span>
                {checkoutBreakdown.escrowProtected ? 'Total Payable to Escrow' : 'Total Payable'}
              </span>
              <span data-testid="checkout-final-total" className="font-mono tabular-nums">
                {formatCurrency(checkoutBreakdown.finalTotal, activeCurrency)}
              </span>
            </div>
            {(checkoutBreakdown.loyaltyPointsEarnedPreview ?? 0) > 0 && (
              <div
                data-testid="checkout-loyalty-earned-row"
                className="flex items-center justify-between pt-1.5 text-[11px] font-semibold text-[#10B981]"
              >
                <span>Loyalty Reward on Completion</span>
                <span className="font-mono tabular-nums">
                  +{(checkoutBreakdown.loyaltyPointsEarnedPreview ?? 0).toLocaleString()} pts
                </span>
              </div>
            )}
          </div>

          {/* 7. Standard Buyer Shipping Details (shown when not in Gift mode) */}
          {!isGift && (
            <div className="space-y-3 pt-2 border-t border-[#E4E4E7]">
              <div className="text-xs font-bold text-[#09090B]">
                Delivery &amp; Contact Details
              </div>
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
            </div>
          )}

          {/* 8. Alternate Manual Reference & Rail Tabs (Fallback for Direct WhatsApp / Mobile Money) */}
          <details className="rounded-xl border border-[#E4E4E7] bg-white">
            <summary className="px-4 py-3 text-xs font-bold text-zinc-700 cursor-pointer select-none flex items-center justify-between">
              <span>Alternate Payment Rails &amp; Manual Transfer Reference</span>
              <span className="font-mono text-[10px] text-zinc-500">OPTIONAL</span>
            </summary>
            <div className="px-4 pb-4 pt-2 space-y-3 border-t border-[#E4E4E7]">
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

              {selectedPaymentMethod === 'Mobile Money' && (
                <div className="p-3 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-1 text-xs">
                  <div className="font-bold text-[#09090B]">
                    {checkoutBreakdown.escrowProtected
                      ? 'Mbite Central Escrow Mobile Money'
                      : 'Vendor Mobile Money Account'}
                  </div>
                  <div className="font-mono font-bold text-[#09090B]">
                    {checkoutBreakdown.escrowProtected
                      ? `${platformEscrowAccounts.mobileMoney.provider} · ${platformEscrowAccounts.mobileMoney.number}`
                      : `${vendor.mobileMoneyDetails?.provider} · ${vendor.mobileMoneyDetails?.number}`}
                  </div>
                </div>
              )}

              {checkoutBreakdown.escrowProtected && (
                <div className="space-y-2.5 text-xs">
                  <div className="font-bold text-[#09090B] inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Manual Reference Fallback</span>
                  </div>
                  <input
                    id="drawer-escrow-ref"
                    aria-label="Payment Reference Number or TX Hash"
                    type="text"
                    placeholder="e.g. NIP-998811 or 0xTXHASH..."
                    value={escrowPaymentReference}
                    onChange={(e) => onEscrowPaymentReferenceChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:outline-none focus:border-[#2563EB] font-mono text-xs text-[#09090B]"
                  />
                  <label
                    htmlFor="drawer-escrow-proof-upload"
                    className="w-full px-3 py-2 rounded-lg border border-dashed border-[#2563EB]/40 bg-white hover:bg-[#F7F7F5] flex items-center justify-between gap-2 cursor-pointer text-[11px] font-medium text-zinc-700"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Upload className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span className="truncate">
                        {escrowProofFileName || 'Attach transfer receipt (optional)'}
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
              )}
              {escrowProofError && (
                <div
                  role="alert"
                  className="text-[11px] font-semibold text-[#E11D48] bg-[#E11D48]/10 border border-[#E11D48]/25 rounded-lg px-2.5 py-1.5"
                >
                  {escrowProofError}
                </div>
              )}
            </div>
          </details>
        </form>

        {/* Sticky Drawer Footer CTA */}
        <div className="px-6 py-4 border-t border-[#E4E4E7] bg-white shadow-[0_-8px_24px_-12px_rgba(9,9,11,0.08)] shrink-0 space-y-2">
          {cart.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-500 font-medium">
                {checkoutBreakdown.escrowProtected
                  ? 'Total to Escrow Vault (incl. 1% fee)'
                  : 'Total Payable'}
              </span>
              <span className="font-mono text-sm font-bold text-[#09090B] tabular-nums">
                {formatCurrency(checkoutBreakdown.finalTotal, activeCurrency)}
              </span>
            </div>
          )}
          <button
            type="submit"
            form="mbite-slideover-checkout-form"
            disabled={cart.length === 0}
            className={`w-full py-3 px-4 rounded-xl disabled:opacity-40 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all tactile-btn-shadow ${
              checkoutBreakdown.escrowProtected
                ? 'bg-[#09090B] hover:bg-zinc-800'
                : brandTheme.primaryButtonClass
            }`}
          >
            {checkoutBreakdown.escrowProtected ? (
              <>
                <Lock className="w-4 h-4 text-[#10B981]" />
                <span>Submit Manual Escrow Reference</span>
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
              ? 'Escrow principal locked until 4-digit delivery PIN or buyer confirmation'
              : 'Generates prefilled WhatsApp order receipt + live tracking link'}
          </p>
        </div>
      </aside>
    </div>
  );
};
