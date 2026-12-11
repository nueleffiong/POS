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
import {
  buildDealSpecificEscrowAccount,
  calculateEscrowFeeSplitBreakdown,
  getAvailableDirectGateways,
  getVendorDualCheckoutConfig,
  type MbiteCheckoutCollectionMode,
  type MbiteDirectGatewayId,
  type MbiteEscrowCollectionRail,
} from '../../utils/mbiteDualCheckoutLogic';
import { MbiteQrCodeBox } from './MbiteQrCodeBox';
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
  buyerEmail?: string;
  onBuyerEmailChange?: (val: string) => void;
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
  onCompleteDirectGatewayCheckout?: (params: {
    gatewayId: MbiteDirectGatewayId;
    directCryptoNetwork: 'USDT_TRC20' | 'USDC_BASE';
    buyerEmail: string;
  }) => void;
  effectiveCartCheckoutMode?: MbiteCheckoutCollectionMode;
  checkoutModeOverrideReason?: string;
  onSimulateInstantBankWebhook?: (params: {
    virtualAccount: MbiteDynamicVirtualAccount;
    settlementCurrency: MbiteSettlementCurrency;
    gift: MbiteDiasporaGiftPayload;
    escrowRail: MbiteEscrowCollectionRail;
    buyerEmail: string;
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
  buyerEmail = '',
  onBuyerEmailChange,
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
  onCompleteDirectGatewayCheckout,
  effectiveCartCheckoutMode,
  checkoutModeOverrideReason,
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

  // Dual Checkout State (Merchant Direct Gateways vs Central Mbite Escrow)
  const vendorDualConfig = useMemo(() => getVendorDualCheckoutConfig(vendor), [vendor]);
  const resolvedCollectionMode: MbiteCheckoutCollectionMode =
    effectiveCartCheckoutMode || vendorDualConfig.storeCheckoutMode;
  const availableDirectGateways = useMemo(
    () => getAvailableDirectGateways(vendorDualConfig),
    [vendorDualConfig]
  );
  const [selectedDirectGatewayId, setSelectedDirectGatewayId] =
    useState<MbiteDirectGatewayId>(availableDirectGateways[0]?.id || 'paystack');
  const [directCryptoNet, setDirectCryptoNet] = useState<'USDT_TRC20' | 'USDC_BASE'>('USDT_TRC20');
  const [escrowRail, setEscrowRail] = useState<MbiteEscrowCollectionRail>('monnify');

  useEffect(() => {
    if (
      availableDirectGateways.length > 0 &&
      !availableDirectGateways.some((g) => g.id === selectedDirectGatewayId)
    ) {
      setSelectedDirectGatewayId(availableDirectGateways[0].id);
    }
  }, [availableDirectGateways, selectedDirectGatewayId]);

  useEffect(() => {
    if (resolvedCollectionMode === 'direct_only' && escrowSelected) {
      onToggleEscrow(false);
    } else if (resolvedCollectionMode === 'escrow_only' && !escrowSelected) {
      onToggleEscrow(true);
    }
  }, [resolvedCollectionMode, escrowSelected, onToggleEscrow]);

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

  const isEscrowActive =
    resolvedCollectionMode === 'escrow_only' ||
    (resolvedCollectionMode === 'buyer_choice' && escrowSelected);

  const feeSplitBreakdown = useMemo(
    () =>
      calculateEscrowFeeSplitBreakdown({
        itemSubtotal: checkoutBreakdown.subtotal,
        deliveryFee: checkoutBreakdown.netDeliveryFee,
        discountAmount: checkoutBreakdown.discountAmount,
        loyaltyDiscountAmount: checkoutBreakdown.loyaltyDiscountAmount || 0,
        escrowFeeRatePercent: vendorDualConfig.escrowFeeRatePercent,
        splitMode: vendorDualConfig.escrowFeeSplitMode,
        currency: activeCurrency,
      }),
    [
      checkoutBreakdown.subtotal,
      checkoutBreakdown.netDeliveryFee,
      checkoutBreakdown.discountAmount,
      checkoutBreakdown.loyaltyDiscountAmount,
      vendorDualConfig.escrowFeeRatePercent,
      vendorDualConfig.escrowFeeSplitMode,
      activeCurrency,
    ]
  );

  const displayFinalTotal = isEscrowActive
    ? feeSplitBreakdown.totalPayableByBuyer
    : Math.max(
        0,
        checkoutBreakdown.subtotal -
          checkoutBreakdown.discountAmount -
          (checkoutBreakdown.loyaltyDiscountAmount || 0) +
          checkoutBreakdown.netDeliveryFee
      );

  const dealSpecificEscrowAccount = useMemo(
    () =>
      buildDealSpecificEscrowAccount({
        dealId: `ED-${sessionSeed}`,
        orderRef: `MB-${sessionSeed.slice(-5)}`,
        buyerName: (isGift ? payerName : buyerName) || vendor.storeName,
        buyerUserId: 'BYR-PREVIEW',
        vendorSlug: vendor.storeSlug,
        rail: escrowRail,
        exactAmount: displayFinalTotal,
        currency: activeCurrency,
      }),
    [
      sessionSeed,
      isGift,
      payerName,
      buyerName,
      vendor.storeName,
      vendor.storeSlug,
      escrowRail,
      displayFinalTotal,
      activeCurrency,
    ]
  );

  const dynamicVirtualAccount = useMemo(
    () => {
      const legacy = generateDynamicVirtualAccount({
        seedKey: `${vendor.storeSlug}-${sessionSeed}-${vaProvider}`,
        vendorName: vendor.storeName,
        provider: vaProvider,
        usdtAddress: activeWalletAddress || vendor.cryptoSettings?.trc20Address,
        usdtNetwork: selectedCryptoNetwork,
      });
      return {
        ...legacy,
        accountNumber: dealSpecificEscrowAccount.accountNumber,
        bankName: dealSpecificEscrowAccount.bankName,
        accountName: dealSpecificEscrowAccount.accountName,
      };
    },
    [
      vendor.storeSlug,
      vendor.storeName,
      vendor.cryptoSettings?.trc20Address,
      sessionSeed,
      vaProvider,
      activeWalletAddress,
      selectedCryptoNetwork,
      dealSpecificEscrowAccount,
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
      escrowRail,
      buyerEmail: buyerEmail.trim(),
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

  const allDigitalInstant =
    cart.length > 0 && cart.every((item) => item.product.productType === 'digital_instant');

  const handleDirectGatewayCheckoutClick = () => {
    if (cart.length === 0 || !onCompleteDirectGatewayCheckout) return;
    setLocalValidationError(null);
    if (
      !isGift &&
      (!buyerName.trim() || !buyerPhone.trim() || (!allDigitalInstant && !buyerAddress.trim()))
    ) {
      setLocalValidationError(
        allDigitalInstant
          ? 'Enter your Full Name and WhatsApp / Phone before paying directly.'
          : 'Enter your Full Name, WhatsApp / Phone, and Delivery Address before paying directly.'
      );
      return;
    }
    onCompleteDirectGatewayCheckout({
      gatewayId: selectedDirectGatewayId,
      directCryptoNetwork: directCryptoNet,
      buyerEmail: buyerEmail.trim(),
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Escrow Checkout Drawer"
      data-testid="storefront-bag-drawer"
      className="fixed inset-0 z-50 flex justify-end bg-[#0E1015]/40 backdrop-blur-[2px] transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="relative w-full max-w-md sm:max-w-[520px] h-full bg-white dark:bg-[#151823] border-l border-[#E5E7EB] dark:border-[#262938] shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] shrink-0 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                <h2 className="text-base font-bold tracking-tight text-[#0E1015] dark:text-white truncate">
                  {isEscrowActive ? 'Your Bag & Escrow Checkout' : 'Your Bag & Direct Checkout'}
                </h2>
                <span className="font-mono text-xs text-[#4B5563] dark:text-slate-400 tabular-nums">
                  ({cartCount} {cartCount === 1 ? 'item' : 'items'})
                </span>
              </div>
              <p className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 mt-0.5 truncate">
                {highlightedSku
                  ? `Express DM Item · ${highlightedSku}`
                  : `${vendor.storeName} · ${formatCurrency(cartTotal, activeCurrency)}`}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close bag drawer"
              onClick={onClose}
              className="w-9 h-9 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] text-[#0E1015] dark:text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Customer Total Loyalty Points Balance Strip */}
          <div
            data-testid="drawer-header-loyalty-balance"
            className="group p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] transition-all duration-150 space-y-3"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#10B981]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-slate-400">
                      LOYALTY POINTS BALANCE
                    </span>
                    <span aria-hidden="true" className="font-mono text-[10px] text-[#4B5563]">
                      ·
                    </span>
                    <button
                      type="button"
                      data-testid="view-loyalty-activity-btn"
                      aria-expanded={showLoyaltyHistory}
                      onClick={() => setShowLoyaltyHistory((prev) => !prev)}
                      className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8] hover:underline cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      {showLoyaltyHistory ? 'Hide Activity' : 'View Activity'}
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 tabular-nums truncate block">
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
                  className="font-mono text-sm font-extrabold text-[#0E1015] dark:text-white tabular-nums tracking-tight block"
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
              <div className="relative pt-2.5 border-t border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3">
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
                    className="px-2.5 py-0.5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white font-mono text-[10px] font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    REDEEM NOW
                  </button>
                )}
                {showExpiryTooltip && (
                  <div
                    role="tooltip"
                    data-testid="loyalty-expiry-tooltip"
                    className="absolute left-0 top-full mt-1.5 z-30 w-full p-2.5 rounded-xl bg-[#0E1015] text-white font-mono text-[10px] leading-relaxed shadow-lg border border-[#262938]"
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
                className="pt-2.5 border-t border-[#E5E7EB] dark:border-[#262938] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#0E1015] dark:text-white">
                    Loyalty History · Last {recentLoyaltyTransactions.length} Transactions
                  </span>
                  <button
                    type="button"
                    data-testid="close-loyalty-history-btn"
                    onClick={() => setShowLoyaltyHistory(false)}
                    className="font-mono text-[10px] font-semibold text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    Close
                  </button>
                </div>
                <ul
                  data-testid="loyalty-history-list"
                  className="rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] divide-y divide-[#E5E7EB] dark:divide-[#262938] overflow-hidden"
                >
                  {recentLoyaltyTransactions.map((tx) => {
                    const isEarned = tx.type === 'earned';
                    return (
                      <li
                        key={tx.id}
                        data-testid="loyalty-history-item"
                        data-tx-type={tx.type}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 font-mono text-[11px] tabular-nums hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60 transition-colors duration-150"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px]">
                            <span className="font-bold text-[#0E1015] dark:text-white">#{tx.orderRef}</span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span
                              className={`font-bold uppercase ${
                                isEarned ? 'text-[#10B981]' : 'text-[#E11D48]'
                              }`}
                            >
                              {isEarned ? 'EARNED' : 'REDEEMED'}
                            </span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className="text-[#4B5563] dark:text-slate-400">{tx.dateLabel}</span>
                          </div>
                          <div className="text-[10px] text-[#4B5563] dark:text-slate-400 truncate mt-0.5">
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
                          <div className="text-[10px] text-[#4B5563] dark:text-slate-400">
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
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-slate-400">
                //currency_and_rail
              </span>
              <span className="font-mono text-[10px] text-[#4635F5] dark:text-[#818CF8] font-semibold">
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
                    className={`py-2 px-2 rounded-full border font-mono text-[11px] font-bold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#4635F5] text-white border-[#4635F5]'
                        : 'bg-[#F8F9FC] dark:bg-[#0E1015] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938] hover:border-[#4635F5]'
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
              <div className="py-10 px-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-center space-y-2">
                <ShoppingBag className="w-6 h-6 text-[#4B5563] dark:text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-[#0E1015] dark:text-white">Your bag is empty</div>
                <p className="text-xs text-[#4B5563] dark:text-slate-400">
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
                    key={`${item.product.id}-${item.variantLabel || 'std'}`}
                    data-testid={isHighlighted ? 'highlighted-autocart-item' : undefined}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                      isHighlighted
                        ? 'border-[#10B981]/50 bg-[#ECFDF5]/60 dark:bg-[#10B981]/[0.08]'
                        : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-14 rounded-xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] overflow-hidden shrink-0 flex items-center justify-center">
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Package className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                          <span>{item.product.sku}</span>
                          {item.variantLabel && (
                            <span className="px-2 py-0.2 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white font-bold">
                              {item.variantLabel}
                            </span>
                          )}
                          {item.product.productType === 'digital_instant' && (
                            <span className="px-2 py-0.2 rounded-full bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#10B981] font-bold">
                              INSTANT KEY
                            </span>
                          )}
                          {item.product.productType === 'digital_milestone' && (
                            <span className="px-2 py-0.2 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/20 text-[#4635F5] dark:text-[#818CF8] font-bold">
                              MILESTONE VAULT
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-[#0E1015] dark:text-white truncate">
                          {item.product.name}
                        </div>
                        <div className="font-mono text-xs font-semibold text-[#4B5563] dark:text-slate-300 tabular-nums mt-0.5">
                          {formatCurrency(unitDisplay, activeCurrency)} × {item.quantity}
                        </div>
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.product.name}`}
                        onClick={() => onUpdateQty(item.product.id, -1)}
                        className="w-7 h-7 rounded-full hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#4B5563] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-xs font-bold text-[#0E1015] dark:text-white w-5 text-center tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.product.name}`}
                        onClick={() => onUpdateQty(item.product.id, 1)}
                        className="w-7 h-7 rounded-full hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] text-[#4B5563] dark:text-slate-300 flex items-center justify-center cursor-pointer"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#E5E7EB] dark:border-[#262938]">
            <div className="space-y-1.5">
              <label
                htmlFor="drawer-delivery-zone"
                className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
              >
                {allDigitalInstant ? 'Delivery Channel' : 'Delivery Zone'}
              </label>
              <select
                id="drawer-delivery-zone"
                aria-label="Select Delivery Zone"
                value={allDigitalInstant ? 'pickup' : selectedZone?.id || 'pickup'}
                onChange={(e) => onSelectZoneId(e.target.value)}
                disabled={allDigitalInstant}
                className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs font-medium text-[#0E1015] dark:text-white disabled:opacity-70"
              >
                {!allDigitalInstant &&
                  activeZones.map((zone) => {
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
                <option value="pickup">
                  {allDigitalInstant ? 'Instant Digital Vault — Free' : 'Store Pickup — Free'}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="drawer-promo-input"
                className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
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
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs font-semibold uppercase text-[#0E1015] dark:text-white"
                />
                <button
                  type="button"
                  onClick={onApplyPromoCode}
                  className="px-4 py-2 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {appliedPromoCode && (
            <div className="flex items-center justify-between px-3.5 py-2 rounded-xl border border-[#A7F3D0] dark:border-[#10B981]/30 bg-[#ECFDF5] dark:bg-[#10B981]/15 text-xs">
              <span className="font-mono font-semibold text-[#059669] dark:text-[#10B981]">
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
            className={`group p-4 rounded-2xl border transition-all duration-150 ${
              resolvedRedeemPoints && resolvedAvailablePoints > 0
                ? 'border-[#10B981] bg-[#ECFDF5]/60 dark:bg-[#10B981]/10 hover:bg-[#ECFDF5] dark:hover:bg-[#10B981]/15'
                : 'border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-white dark:hover:bg-[#151823] hover:border-[#4635F5]/40'
            }`}
          >
            <label className="flex items-start justify-between gap-3.5 cursor-pointer">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-150 group-hover:scale-[1.03] ${
                    resolvedRedeemPoints && resolvedAvailablePoints > 0
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#0E1015] dark:bg-white text-white dark:text-[#0E1015]'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold tracking-tight text-[#0E1015] dark:text-white">
                      Spend Loyalty Points as Discount
                    </span>
                    <span
                      data-testid="storefront-loyalty-balance"
                      className="font-mono text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-white tabular-nums transition-colors"
                    >
                      {resolvedAvailablePoints.toLocaleString()} pts available
                    </span>
                    {loyaltyExpiryStatus.hasExpiringSoon && (
                      <span
                        data-testid="storefront-loyalty-card-expiry-label"
                        title={`${loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts expire in ${loyaltyExpiryStatus.daysUntilExpiry} days (${loyaltyExpiryStatus.expiryDateLabel}) — redeem now for an instant discount.`}
                        className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[#E11D48] inline-flex items-center gap-1 tabular-nums"
                      >
                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        <span>
                          {loyaltyExpiryStatus.expiringPoints.toLocaleString()} pts expire in{' '}
                          {loyaltyExpiryStatus.daysUntilExpiry}d
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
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
                        className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8] tabular-nums"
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

          {/* 3. Diaspora Gifting Toggle */}
          <div
            data-testid="diaspora-gift-section"
            className="p-4 rounded-2xl border border-[#4635F5]/25 bg-lifi-routing-wash space-y-3.5"
          >
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#4635F5] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <Gift className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold tracking-tight text-[#0E1015] dark:text-white">
                    Sending as a Gift (Different Recipient)
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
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
                className="mt-1 w-4 h-4 accent-[#4635F5] cursor-pointer shrink-0"
              />
            </label>

            {isGift && (
              <div className="space-y-3.5 pt-3 border-t border-[#4635F5]/20">
                {/* Payer Details */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    1. PAYER DETAILS (DIASPORA / SENDER)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      data-testid="gift-payer-name"
                      placeholder="Payer Full Name *"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                    />
                    <input
                      type="text"
                      data-testid="gift-payer-contact"
                      placeholder="Payer WhatsApp / Email *"
                      value={payerContact}
                      onChange={(e) => setPayerContact(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                    />
                  </div>
                </div>

                {/* Local Recipient Details */}
                <div className="space-y-2">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    2. LOCAL RECIPIENT DETAILS
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      data-testid="gift-recipient-name"
                      placeholder="Recipient Full Name *"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                    />
                    <input
                      type="text"
                      data-testid="gift-recipient-phone"
                      placeholder="Recipient Phone (e.g. 0803...)*"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                    />
                  </div>
                  <input
                    type="text"
                    data-testid="gift-recipient-address"
                    placeholder="Recipient Local Delivery Address *"
                    value={recipientAddress}
                    onChange={(e) => setRecipientAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                {/* Printed Gift Card Note */}
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-gift-note"
                    className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8] block"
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
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                {/* 2-Option PIN Routing Rule */}
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] font-bold uppercase text-[#4635F5] dark:text-[#818CF8]">
                    4. 4-DIGIT DELIVERY PIN ROUTING RULE
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label
                      className={`p-2.5 rounded-xl border cursor-pointer text-[11px] flex items-start gap-2 transition-colors ${
                        pinRouting === 'recipient'
                          ? 'bg-white dark:bg-[#151823] border-[#4635F5] text-[#0E1015] dark:text-white'
                          : 'bg-white/70 dark:bg-[#0E1015]/70 border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="mbite-pin-routing"
                        checked={pinRouting === 'recipient'}
                        onChange={() => setPinRouting('recipient')}
                        className="mt-0.5 accent-[#4635F5]"
                      />
                      <div>
                        <div className="font-bold">Send PIN to Recipient</div>
                        <div className="font-mono text-[10px] text-[#10B981]">Recommended</div>
                      </div>
                    </label>
                    <label
                      className={`p-2.5 rounded-xl border cursor-pointer text-[11px] flex items-start gap-2 transition-colors ${
                        pinRouting === 'payer'
                          ? 'bg-white dark:bg-[#151823] border-[#4635F5] text-[#0E1015] dark:text-white'
                          : 'bg-white/70 dark:bg-[#0E1015]/70 border-[#E5E7EB] dark:border-[#262938] text-[#4B5563] dark:text-slate-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="mbite-pin-routing"
                        checked={pinRouting === 'payer'}
                        onChange={() => setPinRouting('payer')}
                        className="mt-0.5 accent-[#4635F5]"
                      />
                      <div>
                        <div className="font-bold">Keep PIN with Payer</div>
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">Surprise Drop-off</div>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Dual Checkout Mode Selector (Direct Instant Payment vs Mbite Escrow) */}
          <div
            data-testid="dual-checkout-mode-section"
            className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#4B5563] dark:text-slate-400">
                //escrow_checkout
              </span>
              {resolvedCollectionMode === 'direct_only' ? (
                <span className="font-mono text-[10px] font-bold text-[#10B981]">
                  DIRECT INSTANT ONLY
                </span>
              ) : resolvedCollectionMode === 'escrow_only' ? (
                <span className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8]">
                  ESCROW REQUIRED
                </span>
              ) : (
                <span className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8]">
                  BUYER CHOICE
                </span>
              )}
            </div>

            {checkoutModeOverrideReason && (
              <div className="text-[11px] font-medium text-[#4B5563] dark:text-slate-300 bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] rounded-xl px-3 py-2">
                {checkoutModeOverrideReason}
              </div>
            )}

            {resolvedCollectionMode === 'buyer_choice' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="choose-escrow-checkout-btn"
                  onClick={() => onToggleEscrow(true)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                    isEscrowActive
                      ? 'border-[#4635F5] bg-[#EEF0FF]/80 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0E1015] dark:text-white inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                      <span>Pay with Mbite Escrow (Protected)</span>
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8] shrink-0">
                      {vendorDualConfig.escrowFeeSplitMode === 'seller'
                        ? '0% TO YOU'
                        : vendorDualConfig.escrowFeeSplitMode === 'split_50_50'
                        ? '+0.5%'
                        : '+1%'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                    Funds ring-fenced until 4-digit delivery PIN confirmation.
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="choose-direct-checkout-btn"
                  onClick={() => onToggleEscrow(false)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer space-y-1 ${
                    !isEscrowActive
                      ? 'border-[#10B981] bg-[#ECFDF5]/80 dark:bg-[#10B981]/15 ring-1 ring-[#10B981]'
                      : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                      Pay Direct to Seller (Instant)
                    </span>
                    <span className="font-mono text-[10px] font-bold text-[#10B981] shrink-0">
                      0% FEE
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4B5563] dark:text-slate-400">
                    Instant payment via {vendor.storeName}&apos;s gateway. No escrow hold.
                  </p>
                </button>
              </div>
            )}

            {/* 4B. Direct Instant Gateways UI (When Direct Checkout is Active) */}
            {!isEscrowActive && (
              <div data-testid="direct-gateway-checkout-panel" className="pt-2 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                    Select Merchant Direct Gateway
                  </span>
                  <span className="font-mono text-[10px] text-[#10B981] font-bold">
                    NO ESCROW HOLD
                  </span>
                </div>

                {availableDirectGateways.length === 0 ? (
                  <div className="p-3 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] text-xs text-[#4B5563] dark:text-slate-400">
                    No direct PSP gateway configured yet — complete your order via direct bank
                    transfer &amp; WhatsApp confirmation below.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {availableDirectGateways.map((gw) => {
                      const active = selectedDirectGatewayId === gw.id;
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          data-testid={`direct-gw-${gw.id}`}
                          onClick={() => setSelectedDirectGatewayId(gw.id)}
                          className={`w-full p-3 rounded-2xl border text-left transition cursor-pointer flex items-center justify-between gap-3 ${
                            active
                              ? 'border-[#4635F5] bg-[#EEF0FF]/60 dark:bg-[#4635F5]/15 ring-1 ring-[#4635F5]'
                              : 'border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                              {gw.label}{' '}
                              <span className="font-mono text-[10px] font-normal text-[#4B5563] dark:text-slate-400">
                                · {gw.regionLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#4B5563] dark:text-slate-400 truncate">
                              {gw.railSummary}
                            </div>
                          </div>
                          {active && (
                            <span className="w-5 h-5 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {selectedDirectGatewayId === 'crypto_direct' &&
                  availableDirectGateways.some((g) => g.id === 'crypto_direct') && (
                    <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#0E1015] dark:text-white">
                          Direct Wallet Settlement
                        </span>
                        <div className="inline-flex rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] p-0.5">
                          {(['USDT_TRC20', 'USDC_BASE'] as const).map((net) => (
                            <button
                              key={net}
                              type="button"
                              onClick={() => setDirectCryptoNet(net)}
                              className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold cursor-pointer ${
                                directCryptoNet === net
                                  ? 'bg-[#4635F5] text-white'
                                  : 'text-[#4B5563] dark:text-slate-400'
                              }`}
                            >
                              {net === 'USDT_TRC20' ? 'USDT TRC-20' : 'USDC Base'}
                            </button>
                          ))}
                        </div>
                      </div>

                      {(() => {
                        const directCryptoGw = availableDirectGateways.find(
                          (g) => g.id === 'crypto_direct'
                        );
                        const walletAddr =
                          directCryptoNet === 'USDC_BASE'
                            ? directCryptoGw?.usdcBaseAddress ||
                              directCryptoGw?.usdtTrc20Address ||
                              ''
                            : directCryptoGw?.usdtTrc20Address ||
                              directCryptoGw?.usdcBaseAddress ||
                              '';
                        if (!walletAddr) return null;
                        return (
                          <div className="flex flex-col sm:flex-row items-center gap-3">
                            <MbiteQrCodeBox
                              payload={walletAddr}
                              size={96}
                              label="Direct merchant crypto wallet QR"
                            />
                            <div className="flex-1 min-w-0 space-y-2 w-full">
                              <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400 uppercase">
                                {directCryptoNet === 'USDC_BASE'
                                  ? 'USDC (BASE NETWORK) ADDRESS'
                                  : 'USDT (TRC-20) ADDRESS'}
                              </div>
                              <div className="p-2 rounded-xl bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] font-mono text-[11px] break-all text-[#0E1015] dark:text-slate-100">
                                {walletAddr}
                              </div>
                              <button
                                type="button"
                                onClick={() => copyAccountText('direct-crypto', walletAddr)}
                                className="px-3.5 py-1.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] text-[11px] font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                              >
                                {copiedAccountKey === 'direct-crypto' ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                                    <span>Copied Wallet</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy Direct Address</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                {localValidationError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]"
                  >
                    {localValidationError}
                  </div>
                )}

                {onCompleteDirectGatewayCheckout && availableDirectGateways.length > 0 && (
                  <button
                    type="button"
                    data-testid="complete-direct-gateway-btn"
                    disabled={cart.length === 0}
                    onClick={handleDirectGatewayCheckoutClick}
                    className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                  >
                    <Check className="w-4 h-4 text-[#10B981]" />
                    <span>
                      Pay {formatCurrency(displayFinalTotal, activeCurrency)} Directly via{' '}
                      {availableDirectGateways.find((g) => g.id === selectedDirectGatewayId)
                        ?.label || 'Gateway'}
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 5. Single-Use Deal-Specific Virtual Account / Crypto Box (Central Mbite Escrow) */}
          {isEscrowActive && (
            <section
              data-testid="dynamic-virtual-account-box"
              className="p-4 rounded-2xl border border-[#4635F5]/25 bg-lifi-routing-wash space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                  <span className="text-xs font-extrabold tracking-tight text-[#0E1015] dark:text-white">
                    {escrowRail === 'usdt_trc20' || escrowRail === 'usdc_base'
                      ? 'Deal-Specific Crypto Escrow Deposit'
                      : 'Deal-Specific Dynamic Virtual Account'}
                  </span>
                  <span
                    data-testid="escrow-deal-stage-pill"
                    className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#EEF0FF] dark:bg-[#4635F5]/20 border border-[#4635F5]/25 text-[#4635F5] dark:text-[#818CF8]"
                  >
                    AWAITING_FUNDING
                  </span>
                </div>
                <span
                  data-testid="virtual-account-countdown"
                  className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8] bg-white dark:bg-[#151823] px-2.5 py-0.5 rounded-full border border-[#E5E7EB] dark:border-[#262938] inline-flex items-center gap-1 tabular-nums"
                >
                  <Clock className="w-3 h-3" />
                  <span>{formatCountdownMmSs(countdownSeconds)}</span>
                </span>
              </div>

              {/* Central Escrow Collection Rail Picker */}
              <div className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase text-[#4B5563] dark:text-slate-400 block">
                  //escrow_collection_rail
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'monnify', label: 'Monnify NUBAN' },
                      { id: 'paystack', label: 'Paystack DVA' },
                      { id: 'flutterwave', label: 'Flutterwave' },
                      { id: 'usdt_trc20', label: 'USDT TRC-20' },
                      { id: 'usdc_base', label: 'USDC Base' },
                    ] as const
                  ).map((railOption) => (
                    <button
                      key={railOption.id}
                      type="button"
                      onClick={() => {
                        setEscrowRail(railOption.id);
                        if (railOption.id === 'paystack') setVaProvider('VFD');
                        else if (railOption.id === 'monnify') setVaProvider('Moniepoint');
                      }}
                      className={`px-3 py-1 rounded-full font-mono text-[10px] font-bold border cursor-pointer transition whitespace-nowrap ${
                        escrowRail === railOption.id
                          ? 'bg-[#4635F5] text-white border-[#4635F5]'
                          : 'bg-white dark:bg-[#151823] text-[#4B5563] dark:text-slate-300 border-[#E5E7EB] dark:border-[#262938]'
                      }`}
                    >
                      {railOption.label}
                    </button>
                  ))}
                </div>
              </div>

              {escrowRail !== 'usdt_trc20' && escrowRail !== 'usdc_base' ? (
                <div className="p-3.5 rounded-2xl bg-white dark:bg-[#151823] border border-[#E5E7EB] dark:border-[#262938] flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-mono text-[10px] uppercase text-[#4B5563] dark:text-slate-400">
                      {dealSpecificEscrowAccount.bankName}
                    </div>
                    <div
                      data-testid="dynamic-va-number"
                      className="font-mono text-lg font-extrabold text-[#0E1015] dark:text-white tracking-wider tabular-nums"
                    >
                      {dealSpecificEscrowAccount.accountNumber}
                    </div>
                    <div
                      data-testid="dynamic-va-account-name"
                      className="font-mono text-[10px] font-bold text-[#4635F5] dark:text-[#818CF8] truncate"
                    >
                      {dealSpecificEscrowAccount.accountName}
                    </div>
                    <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
                      Exact Amount: {formatCurrency(displayFinalTotal, activeCurrency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyAccountText('dynamic-va', dealSpecificEscrowAccount.accountNumber)
                    }
                    className="px-3.5 py-2 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:border-[#4635F5] font-mono text-[11px] font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition"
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
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#0E1015] border border-[#262938] text-white space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {dealSpecificEscrowAccount.bankName}
                    </span>
                    <span className="font-mono text-[10px] text-[#10B981] font-bold">
                      REF: {dealSpecificEscrowAccount.cryptoReference}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-3">
                    <MbiteQrCodeBox
                      payload={dealSpecificEscrowAccount.cryptoAddress || ''}
                      size={92}
                      label="Escrow crypto deposit QR code"
                    />
                    <div className="flex-1 min-w-0 space-y-2 w-full">
                      <div className="font-mono text-xs text-slate-300 tabular-nums">
                        Exact Escrow Deposit:{' '}
                        <strong className="text-[#10B981]">
                          {usdtTotalEquivalent.toFixed(2)}{' '}
                          {escrowRail === 'usdc_base' ? 'USDC' : 'USDT'}
                        </strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[#151823] border border-[#262938] font-mono text-[11px] break-all text-slate-200">
                        {dealSpecificEscrowAccount.cryptoAddress}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          copyAccountText(
                            'escrow-crypto',
                            dealSpecificEscrowAccount.cryptoAddress || ''
                          )
                        }
                        className="w-full py-1.5 px-3 rounded-full bg-white hover:bg-slate-100 text-[#0E1015] font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedAccountKey === 'escrow-crypto' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#10B981]" />
                            <span>Address Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Central Escrow Address</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 text-[11px] text-[#4B5563] dark:text-slate-400">
                <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                <span>
                  Verifying inflow transitions deal from{' '}
                  <strong className="font-mono text-[#0E1015] dark:text-slate-200">
                    AWAITING_FUNDING
                  </strong>{' '}
                  →{' '}
                  <strong className="font-mono text-[#10B981]">
                    FUNDS_LOCKED_AWAITING_DISPATCH
                  </strong>{' '}
                  and posts credit to <code className="font-mono">escrow_liability</code>.
                </span>
              </div>

              {(localValidationError || webhookSimError) && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]"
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
                  className="w-full py-3 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] disabled:opacity-40 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <span>
                    {webhookSimulating
                      ? 'Verifying Webhook Inflow & Locking Escrow Liability...'
                      : 'Simulate / Verify Webhook Inflow'}
                  </span>
                </button>
              )}
            </section>
          )}

          {/* 6. Totals Ledger */}
          <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-2 text-xs">
            <div className="flex items-center justify-between text-[#4B5563] dark:text-slate-300">
              <span>Items Subtotal</span>
              <span className="font-mono font-semibold text-[#0E1015] dark:text-white tabular-nums">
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
            <div className="flex items-center justify-between text-[#4B5563] dark:text-slate-300">
              <span>Delivery ({selectedZone?.name || 'Pickup'})</span>
              <span className="font-mono font-semibold text-[#0E1015] dark:text-white tabular-nums">
                {checkoutBreakdown.shippingDiscount > 0
                  ? 'FREE'
                  : formatCurrency(checkoutBreakdown.netDeliveryFee, activeCurrency)}
              </span>
            </div>
            {isEscrowActive ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[#4635F5] dark:text-[#818CF8] font-semibold">
                  <span>
                    Mbite Escrow Fee (1% ·{' '}
                    {feeSplitBreakdown.splitMode === 'seller'
                      ? 'Merchant Absorbed'
                      : feeSplitBreakdown.splitMode === 'split_50_50'
                      ? '50/50 Split'
                      : 'Buyer Paid'}
                    )
                  </span>
                  <span className="font-mono tabular-nums">
                    {feeSplitBreakdown.buyerFeeShare > 0
                      ? `+${formatCurrency(feeSplitBreakdown.buyerFeeShare, activeCurrency)}`
                      : formatCurrency(0, activeCurrency)}
                  </span>
                </div>
                {feeSplitBreakdown.sellerFeeShare > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-[#4B5563] dark:text-slate-400">
                    <span>Merchant Escrow Fee Contribution</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(feeSplitBreakdown.sellerFeeShare, activeCurrency)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between text-[#10B981] font-semibold">
                <span>Escrow Hold / Vault Fee</span>
                <span className="font-mono tabular-nums">None (Direct Instant Checkout)</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2.5 border-t border-[#E5E7EB] dark:border-[#262938] text-sm font-bold text-[#0E1015] dark:text-white">
              <span>{isEscrowActive ? 'Total Payable to Escrow' : 'Total Payable'}</span>
              <span data-testid="checkout-final-total" className="font-mono tabular-nums">
                {formatCurrency(displayFinalTotal, activeCurrency)}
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
            <div className="space-y-3 pt-2 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div className="text-xs font-bold text-[#0E1015] dark:text-white">
                Delivery &amp; Global Buyer Contact Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-buyer-name"
                    className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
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
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-buyer-phone"
                    className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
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
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
              </div>

              {onBuyerEmailChange && (
                <div className="space-y-1">
                  <label
                    htmlFor="drawer-buyer-email"
                    className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
                  >
                    Buyer Email (Links Orders &amp; Escrow Tracking Across Stores)
                  </label>
                  <input
                    id="drawer-buyer-email"
                    type="email"
                    placeholder="buyer@email.com"
                    value={buyerEmail}
                    onChange={(e) => onBuyerEmailChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="drawer-buyer-address"
                  className="block text-[11px] font-semibold text-[#4B5563] dark:text-slate-400"
                >
                  {allDigitalInstant
                    ? 'Delivery Email / Optional Note (Instant Digital Vault)'
                    : 'Delivery Address *'}
                </label>
                <input
                  id="drawer-buyer-address"
                  type="text"
                  required={!allDigitalInstant}
                  placeholder={
                    allDigitalInstant
                      ? 'Instant digital license key & download (no street address needed)'
                      : 'Street address, area & city'
                  }
                  value={buyerAddress}
                  onChange={(e) => onBuyerAddressChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                />
              </div>
            </div>
          )}

          {/* 8. Alternate Manual Reference & Rail Tabs (Fallback for Direct WhatsApp / Mobile Money) */}
          <details className="rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823]">
            <summary className="px-4 py-3 text-xs font-bold text-[#0E1015] dark:text-slate-200 cursor-pointer select-none flex items-center justify-between">
              <span>Alternate Payment Rails &amp; Manual Transfer Reference</span>
              <span className="font-mono text-[10px] text-[#4B5563] dark:text-slate-400">OPTIONAL</span>
            </summary>
            <div className="px-4 pb-4 pt-2 space-y-3 border-t border-[#E5E7EB] dark:border-[#262938]">
              <div
                role="tablist"
                aria-label="Payment Methods"
                className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938]"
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
                      className={`px-2 py-2 rounded-full text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                        active
                          ? 'bg-[#4635F5] text-white shadow-xs'
                          : 'text-[#4B5563] dark:text-slate-400 hover:text-[#0E1015] dark:hover:text-white'
                      }`}
                    >
                      {tab.icon}
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {selectedPaymentMethod === 'Mobile Money' && (
                <div className="p-3 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] space-y-1 text-xs">
                  <div className="font-bold text-[#0E1015] dark:text-white">
                    {checkoutBreakdown.escrowProtected
                      ? 'Mbite Central Escrow Mobile Money'
                      : 'Vendor Mobile Money Account'}
                  </div>
                  <div className="font-mono font-bold text-[#0E1015] dark:text-white">
                    {checkoutBreakdown.escrowProtected
                      ? `${platformEscrowAccounts.mobileMoney.provider} · ${platformEscrowAccounts.mobileMoney.number}`
                      : `${vendor.mobileMoneyDetails?.provider} · ${vendor.mobileMoneyDetails?.number}`}
                  </div>
                </div>
              )}

              {checkoutBreakdown.escrowProtected && (
                <div className="space-y-2.5 text-xs">
                  <div className="font-bold text-[#0E1015] dark:text-white inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8]" />
                    <span>Manual Reference Fallback</span>
                  </div>
                  <input
                    id="drawer-escrow-ref"
                    aria-label="Payment Reference Number or TX Hash"
                    type="text"
                    placeholder="e.g. NIP-998811 or 0xTXHASH..."
                    value={escrowPaymentReference}
                    onChange={(e) => onEscrowPaymentReferenceChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:border-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                  <label
                    htmlFor="drawer-escrow-proof-upload"
                    className="w-full px-3 py-2 rounded-xl border border-dashed border-[#C7D2FE] dark:border-[#4635F5]/40 bg-white dark:bg-[#0E1015] hover:bg-[#F8F9FC] dark:hover:bg-[#1B1F2E] flex items-center justify-between gap-2 cursor-pointer text-[11px] font-medium text-[#4B5563] dark:text-slate-300"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Upload className="w-3.5 h-3.5 text-[#4635F5] dark:text-[#818CF8] shrink-0" />
                      <span className="truncate">
                        {escrowProofFileName || 'Attach transfer receipt (optional)'}
                      </span>
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-[#4635F5] dark:text-[#818CF8] shrink-0">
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
                  className="text-[11px] font-semibold text-[#E11D48] bg-[#FFF1F2] dark:bg-[#E11D48]/15 border border-[#FECDD3] dark:border-[#E11D48]/30 rounded-xl px-2.5 py-1.5"
                >
                  {escrowProofError}
                </div>
              )}
            </div>
          </details>
        </form>

        {/* Sticky Drawer Footer CTA */}
        <div className="px-6 py-4 border-t border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] shadow-[0_-8px_24px_-12px_rgba(14,16,21,0.08)] shrink-0 space-y-2">
          {cart.length > 0 && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#4B5563] dark:text-slate-400 font-medium">
                {isEscrowActive
                  ? 'Total to Escrow Vault'
                  : 'Total Payable (Direct Settlement)'}
              </span>
              <span className="font-mono text-sm font-bold text-[#0E1015] dark:text-white tabular-nums">
                {formatCurrency(displayFinalTotal, activeCurrency)}
              </span>
            </div>
          )}
          <button
            type="submit"
            form="mbite-slideover-checkout-form"
            disabled={cart.length === 0}
            className={`w-full py-3 px-5 rounded-full disabled:opacity-40 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              isEscrowActive ? 'bg-[#4635F5] hover:bg-[#3B49DF]' : brandTheme.primaryButtonClass
            }`}
          >
            {isEscrowActive ? (
              <>
                <Lock className="w-4 h-4 text-[#10B981]" />
                <span>Submit Manual Escrow Reference</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>Complete Direct Order via WhatsApp</span>
              </>
            )}
          </button>
          <p className="text-center font-mono text-[10px] text-[#4B5563] dark:text-slate-400">
            {isEscrowActive
              ? 'Escrow principal ring-fenced until 4-digit delivery PIN or buyer confirmation'
              : 'Direct merchant settlement · Zero escrow fee'}
          </p>
        </div>
      </aside>
    </div>
  );
};
