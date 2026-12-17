import React, { useState, useRef, useEffect, useMemo } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { useI18n } from '../context/I18nContext';
import {
  AgeVerificationAudit,
  BusinessVerticalType,
  CardPaymentMeta,
  CashierShift,
  ManagerOverrideActionType,
  PaymentMethod,
  POSReceiptReconciliationMeta,
  Product,
  QuoteDocument,
} from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';
import {
  aggregateShiftItemsSold,
  exportShiftItemsCsv,
  exportShiftZReportPdf,
} from '../utils/salesShiftAnalyticsLogic';
import { matchProductByBarcode, playScannerBeep } from '../utils/barcodeLogic';
import {
  BUSINESS_VERTICAL_CONFIGS,
  isProductExpired,
  isProductNearExpiry,
  getDaysUntilExpiry,
  validateSerialOrImei,
} from '../utils/multiVerticalLogic';
import { CheckoutModal } from './CheckoutModal';
import { CameraBarcodeScannerModal } from './CameraBarcodeScannerModal';
import { getStockBadgeState } from '../utils/mbiteOsBrand';
import {
  formatDeviceSerialLines,
  validateDeviceUnitForSale,
  validatePharmacyPrescription,
} from '../utils/mbiteUpgradesLogic';
import {
  DEFAULT_WALK_IN_CUSTOMER_NAME,
  customerProfileToReceiptDetails,
  isCustomReceiptCustomer,
  matchCrmCustomersForPos,
  normalizeReceiptCustomerDetails,
} from '../utils/receiptCustomerLogic';
import {
  computeCartItemPricing,
  evaluateCustomerCreditLimit,
  formatDualPackStock,
  getEffectiveBaseUnitLabel,
  getEffectiveBulkConfig,
  isSerialNumberVertical,
  pluralizeUnit,
} from '../utils/wholesaleDistributionLogic';
import {
  buildQuoteWhatsAppUrl,
  downloadQuotePdf,
} from '../utils/receiptPdfGenerator';
import {
  Search,
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  ShieldCheck,
  Package,
  Camera,
  Zap,
  CheckCircle,
  Coins,
  LogOut,
  Lock,
  AlertCircle,
  QrCode,
  X,
  Printer,
  RefreshCw,
  Download,
  Wifi,
  PauseCircle,
  Clock,
  Globe,
  FileText,
  Smartphone,
  User,
  Pencil,
  ExternalLink,
  Building2,
  CreditCard,
  ChevronDown,
  Gift,
  Tag,
  Sparkles,
  Award,
  Delete,
} from 'lucide-react';
import { calculateShiftDiscrepancy } from '../utils/rbacLogic';
import {
  detectBarcodeSymbology,
  useUniversalScanner,
  playHardwareScannerBeep,
} from '../services/barcodeScannerEngine';
import { useThermalPrinter } from '../services/thermalPrinterEngine';
import {
  formatHardwareTimestamp,
  formatPrinterTransportLabel,
  formatScannerModeLabel,
  shouldAutoOpenCashDrawerForPayment,
  useScopedHardwareProfile,
} from '../utils/hardwareProfileLogic';
import { useOfflineSyncManager, offlineSyncEngine } from '../services/offlineSyncEngine';
import { OfflineOutboxDrawer } from './OfflineOutboxDrawer';
import { ParkOrderModal, ParkedOrdersDrawer } from './ParkedOrdersDrawer';
import {
  formatCurrency,
  ForeignTenderCurrencyCode,
  calculateForeignTenderConversion,
} from '../utils/currency';
import { getCartAgeRestriction } from '../utils/globalCommercialLogic';
import {
  shouldShowQsrOrderTypes,
  shouldShowPharmacyRx,
  deduplicatePosCategories,
  resolveCashierDefaultSettlement,
  buildReceiptReconciliationMeta,
  formatShiftSettlementPill,
} from '../utils/bankTerminalReconciliationLogic';
import { StripeTerminalCheckoutModal } from './StripeTerminalCheckoutModal';
import { AgeVerificationModal } from './AgeVerificationModal';
import { ManagerOverrideModal } from './ManagerOverrideModal';
import {
  calculateLoyaltyRedemptionWithConfig,
  computeGiftCardSplitTender,
  evaluateBestAutoCampaign,
  evaluateGiftCardLookup,
  evaluatePromoCodeForCart,
  getNormalizedGiftCardStatus,
  isGiftCardCartItem,
} from '../utils/posRewardsAndPromosLogic';
import {
  buildGiftCardPreviewCode,
  evaluateHighTicketCustomerRule,
  resolveCombinedCartDiscounts,
  validateGiftCardIssueAmount,
} from '../utils/businessRulesLogic';
import { useIsMobilePhone } from '../utils/deviceScannerLogic';
import {
  buildLockoutKey,
  clearAuthLockout,
  formatLockoutRemaining,
  getAuthLockoutStatus,
  idleLockSettingToMs,
  loadPosTerminalLockState,
  PersistedPosLockState,
  recordFailedAuthAttempt,
  savePosTerminalLockState,
} from '../utils/securityHardeningLogic';

export const CashierModule: React.FC = () => {
  const {
    products,
    cart,
    addToCart,
    updateCartQuantity,
    setCartItemQuantity,
    setCartItemUnitMode,
    cartPriceTier,
    setCartPriceTier,
    removeFromCart,
    clearCart,
    activePrescription,
    setActivePrescription,
    isVatApplied,
    toggleVat,
    cartSubtotal,
    cartVat,
    cartTotal,
    cartCogs,
    terminals,
    completeCheckout,
    receiptModalOrder,
    setReceiptModalOrder,
    unclaimedTransfersCount,
    transfers,
    linkTransferToCart,
    claimIncomingTransfer,
    simulateIncomingWebhook,
    isOffline,
    offlineQueue,
    activeBranch,
    activeBranchId,
    requestSupervisorAuthorization,
    activeCheckoutMethod: activePaymentMethod,
    setActiveCheckoutMethod: setActivePaymentMethod,
    isListenerDrawerOpen: isListenerOpen,
    setIsListenerDrawerOpen: setIsListenerOpen,
    countryProfile,
    activeAdapters,
    formatAmount,
    currentUser,
    activeShiftSession,
    startCashierShift,
    endCashierShift,
    logout,
    activeOrderType,
    setActiveOrderType,
    registeredBankAccounts,
    customers,
    selectedPosCustomer,
    setSelectedPosCustomer,
    activeReceiptCustomer,
    setActiveReceiptCustomer,
    resetActiveReceiptCustomer,
    registerOrLookupCustomer,
    giftCards,
    loyaltyCampaigns,
    activeLoyaltyConfig,
    activeBusinessRules,
    addGiftCardSaleToCart,
    lastMultichannelNotification,
    confirmInstantPosPayment,
    businessVertical,
    customCategories,
    navigateTo,
    toggleOffline,
    syncOfflineQueueWithNibss,
    parkedOrders,
    setIsQueueDrawerOpen,
    activeCurrency,
    exchangeRates,
    orders,
    currentTenant,
    activeCashierShift,
    openCashierShift,
    closeCashierShiftBlind,
    saveCartAsQuote,
    customerDebts,
    activeBusiness,
    activeGlobalCountry,
    activeCurrencyCode,
    activeBranchTerminalConfig,
    bankAccounts,
    posTerminals,
    staffMembers,
    updateActiveShiftSettlement,
    verifyStaffPinForTerminalAsync,
    recordPosAuditEvent,
    cloudSyncState,
  } = usePaySync();

  const { t, isRtl, uiLanguage, receiptLanguage } = useI18n();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const preferSerialLabel = isSerialNumberVertical(businessVertical);

  // Offline-First IndexedDB Vault & Outbox Queue Hook
  const { outboxRecords, vaultHealth, exportOfflineBackup } = useOfflineSyncManager();
  const [isOutboxDrawerOpen, setIsOutboxDrawerOpen] = useState(false);
  const [isParkOrderModalOpen, setIsParkOrderModalOpen] = useState(false);
  const [selectedForeignTender, setSelectedForeignTender] = useState<ForeignTenderCurrencyCode | 'LOCAL'>('LOCAL');
  const [customFxRateInput, setCustomFxRateInput] = useState<string>('');

  // Active Shift Settlement Switcher & Compact Hardware Popover State
  const [isSettlementPopoverOpen, setIsSettlementPopoverOpen] = useState(false);
  const [isHardwarePopoverOpen, setIsHardwarePopoverOpen] = useState(false);

  // Branch Bank Accounts & Physical POS Machines
  const branchActiveBankAccounts = useMemo(
    () => bankAccounts.filter((b) => b.active && (b.branchId === activeBranchId || bankAccounts.length <= 1)),
    [bankAccounts, activeBranchId]
  );
  const branchActivePosTerminals = useMemo(
    () => posTerminals.filter((t) => t.active && (t.branchId === activeBranchId || posTerminals.length <= 1)),
    [posTerminals, activeBranchId]
  );

  const currentCashierStaffRecord = useMemo(
    () => staffMembers.find((s) => s.id === currentUser?.id) || staffMembers.find((s) => s.email === currentUser?.email),
    [staffMembers, currentUser?.id, currentUser?.email]
  );

  const resolvedDefaultSettlement = useMemo(
    () =>
      resolveCashierDefaultSettlement({
        staffMember: currentCashierStaffRecord,
        branchId: activeBranchId,
        bankAccounts,
        posTerminals,
      }),
    [currentCashierStaffRecord, activeBranchId, bankAccounts, posTerminals]
  );

  const eligiblePosCashiers = useMemo(
    () =>
      staffMembers.filter(
        (s) =>
          (s.status === 'active' || s.status === 'on_leave') &&
          s.role !== 'sales_agent' &&
          s.role !== 'paysyncos_internal_admin' &&
          (!s.businessId || s.businessId === activeBusiness.id)
      ),
    [staffMembers, activeBusiness.id]
  );

  // Start Shift Modal Pre-filled Cashier, Bank Account & POS Machine State
  const [startShiftCashierId, setStartShiftCashierId] = useState<string>('');
  const [startShiftBankAccountId, setStartShiftBankAccountId] = useState<string>('');
  const [startShiftPosTerminalId, setStartShiftPosTerminalId] = useState<string>('');

  // Per-Sale Transfer Bank Override & Optional Sender/Ref Note
  const [overrideTransferBankAccountId, setOverrideTransferBankAccountId] = useState<string>('');
  const [showTransferBankPicker, setShowTransferBankPicker] = useState<boolean>(false);
  const [transferRefNote, setTransferRefNote] = useState<string>('');

  const activeShiftBankAccount = useMemo(
    () =>
      (activeCashierShift?.assignedBankAccountId
        ? bankAccounts.find((b) => b.id === activeCashierShift.assignedBankAccountId)
        : undefined) || resolvedDefaultSettlement.bankAccount,
    [activeCashierShift?.assignedBankAccountId, bankAccounts, resolvedDefaultSettlement.bankAccount]
  );

  const activeShiftPosTerminal = useMemo(() => {
    if (activeCashierShift && activeCashierShift.assignedPosTerminalId !== undefined) {
      return activeCashierShift.assignedPosTerminalId
        ? posTerminals.find((t) => t.id === activeCashierShift.assignedPosTerminalId)
        : undefined;
    }
    return resolvedDefaultSettlement.posTerminal || posTerminals.find((t) => t.branchId === activeBranchId && t.active);
  }, [activeCashierShift, posTerminals, resolvedDefaultSettlement.posTerminal, activeBranchId]);

  const effectiveTransferBankAccount = useMemo(
    () =>
      (overrideTransferBankAccountId
        ? bankAccounts.find((b) => b.id === overrideTransferBankAccountId)
        : undefined) || activeShiftBankAccount,
    [overrideTransferBankAccountId, bankAccounts, activeShiftBankAccount]
  );

  const settlementPillLabel = useMemo(
    () =>
      formatShiftSettlementPill({
        shift: activeCashierShift,
        fallbackAccount: activeShiftBankAccount,
        fallbackTerminal: activeShiftPosTerminal,
      }),
    [activeCashierShift, activeShiftBankAccount, activeShiftPosTerminal]
  );

  const openStartShiftModalWithDefaults = () => {
    const defaultCashier =
      currentCashierStaffRecord ||
      eligiblePosCashiers.find(
        (s) => s.branchId === activeBranchId || s.secondaryBranchId === activeBranchId
      ) ||
      eligiblePosCashiers[0];
    const resolvedForDefault = resolveCashierDefaultSettlement({
      staffMember: defaultCashier,
      branchId: activeBranchId,
      bankAccounts,
      posTerminals,
    });
    setStartShiftCashierId(defaultCashier?.id || currentUser?.id || '');
    setStartShiftBankAccountId(resolvedForDefault.bankAccount?.id || '');
    setStartShiftPosTerminalId(resolvedForDefault.posTerminal?.id || '');
    setIsShiftInitModalOpen(true);
  };

  // Snapshot active branch catalog & shift state into IndexedDB upon shift start and every 5 minutes
  useEffect(() => {
    offlineSyncEngine.snapshotBranchVaultState({
      branchId: activeBranchId,
      products,
      shiftSession: activeShiftSession,
      registeredBankAccounts,
      customers,
    });
    const interval = window.setInterval(() => {
      if (!isOffline) {
        offlineSyncEngine.snapshotBranchVaultState({
          branchId: activeBranchId,
          products,
          shiftSession: activeShiftSession,
          registeredBankAccounts,
          customers,
        });
      }
    }, 5 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [activeBranchId, products, activeShiftSession, registeredBankAccounts, customers, isOffline]);

  // POS Customer Details, Campaigns/Promos, Gift Card Split-Tender & Loyalty Points State
  const [customerPhoneSearch, setCustomerPhoneSearch] = useState<string>('');
  const [redeemLoyaltyPoints, setRedeemLoyaltyPoints] = useState<boolean>(false);
  const [loyaltyPointsToRedeemInput, setLoyaltyPointsToRedeemInput] = useState<number>(0);
  const [giftCardCodeInput, setGiftCardCodeInput] = useState<string>('');
  const [giftCardLookupDraft, setGiftCardLookupDraft] = useState<string>('');
  const [giftCardCustomAmountInput, setGiftCardCustomAmountInput] = useState<string>('');
  const [giftCardLookupError, setGiftCardLookupError] = useState<string | null>(null);

  // Campaign Auto-Promo & Promo Code State
  const [dismissedAutoCampaignIds, setDismissedAutoCampaignIds] = useState<string[]>([]);
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [promoCodeDraft, setPromoCodeDraft] = useState<string>('');
  const [promoFeedback, setPromoFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Compact + Promo / Gift Card 3-Tab Drawer Modal State
  const [isRewardsDrawerOpen, setIsRewardsDrawerOpen] = useState<boolean>(false);
  const [rewardsDrawerTab, setRewardsDrawerTab] = useState<'promo' | 'giftcard' | 'points' | 'fx'>('promo');

  // + Sell / Top-Up Gift Card Modal State
  const [isSellGiftCardModalOpen, setIsSellGiftCardModalOpen] = useState<boolean>(false);
  const [sellGcMode, setSellGcMode] = useState<'new' | 'reload'>('new');
  const [sellGcAmountInput, setSellGcAmountInput] = useState<string>('10000');
  const [sellGcReloadCode, setSellGcReloadCode] = useState<string>('');
  const [sellGcRecipientName, setSellGcRecipientName] = useState<string>('');
  const [sellGcRecipientPhone, setSellGcRecipientPhone] = useState<string>('');
  const [sellGcExpiryDays, setSellGcExpiryDays] = useState<number>(180);
  const [sellGcError, setSellGcError] = useState<string | null>(null);

  const [segmentedPayment, setSegmentedPayment] = useState<
    'cash' | 'bank_transfer' | 'moniepoint_pos' | 'split' | 'part_payment_credit'
  >('cash');

  // Part-Payment / Credit State
  const [amountPaidTodayInput, setAmountPaidTodayInput] = useState<string>('0');
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<
    'cash' | 'bank_transfer' | 'moniepoint_pos'
  >('cash');
  const [balanceDueDateInput, setBalanceDueDateInput] = useState<string>(
    () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [creditManagerApproved, setCreditManagerApproved] = useState<boolean>(false);
  const [partPaymentError, setPartPaymentError] = useState<string | null>(null);

  // Save as Quote (Proforma) Mini-Modal State
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState<boolean>(false);
  const [quoteValidDays, setQuoteValidDays] = useState<7 | 14 | 30>(14);
  const [quoteNotes, setQuoteNotes] = useState<string>('');
  const [quoteCustomerNameInput, setQuoteCustomerNameInput] = useState<string>('');
  const [quoteCustomerPhoneInput, setQuoteCustomerPhoneInput] = useState<string>('');
  const [quoteCustomerTinInput, setQuoteCustomerTinInput] = useState<string>('');
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [savedQuoteResult, setSavedQuoteResult] = useState<QuoteDocument | null>(null);

  const [isCustomerPanelOpen, setIsCustomerPanelOpen] = useState<boolean>(false);
  const [customerCrmQuery, setCustomerCrmQuery] = useState<string>('');
  const [saveCustomerToCrm, setSaveCustomerToCrm] = useState<boolean>(true);
  const [customerMarketingConsent, setCustomerMarketingConsent] = useState<boolean>(false);
  const [customerDraft, setCustomerDraft] = useState<{
    customerId?: string;
    fullName: string;
    phone: string;
    email: string;
    companyOrTin: string;
    address: string;
    receiptNote: string;
  }>({
    fullName: '',
    phone: '',
    email: '',
    companyOrTin: '',
    address: '',
    receiptNote: '',
  });

  // Global Commercial Pack States: Store Credit, Manual Discount %, Age Check, Manager PIN & Stripe Terminal
  const [applyStoreCredit, setApplyStoreCredit] = useState<boolean>(false);
  const [manualDiscountPercent, setManualDiscountPercent] = useState<number>(0);
  const [ageVerifiedAudit, setAgeVerifiedAudit] = useState<AgeVerificationAudit | null>(null);
  const [isAgeModalOpen, setIsAgeModalOpen] = useState<boolean>(false);
  const [isStripeModalOpen, setIsStripeModalOpen] = useState<boolean>(false);
  const [managerPinPrompt, setManagerPinPrompt] = useState<{
    open: boolean;
    actionType: ManagerOverrideActionType;
    actionTitle: string;
    actionDetails: string;
    onApproved: () => void;
  } | null>(null);
  const [highTicketCustomerError, setHighTicketCustomerError] = useState<string | null>(null);

  useEffect(() => {
    setApplyStoreCredit(false);
    setRedeemLoyaltyPoints(false);
    setLoyaltyPointsToRedeemInput(0);
  }, [selectedPosCustomer?.id]);

  useEffect(() => {
    if (cart.length === 0) {
      setAgeVerifiedAudit(null);
      setManualDiscountPercent(0);
      setAppliedPromoCode('');
      setPromoCodeDraft('');
      setPromoFeedback(null);
      setDismissedAutoCampaignIds([]);
      setGiftCardCodeInput('');
      setGiftCardLookupDraft('');
      setGiftCardCustomAmountInput('');
      setGiftCardLookupError(null);
      setRedeemLoyaltyPoints(false);
      setLoyaltyPointsToRedeemInput(0);
    }
  }, [cart.length]);

  const isTerminalReaderConnected =
    activeBranchTerminalConfig?.pairedReader?.status === 'connected';
  const cartAgeRestriction = useMemo(
    () => getCartAgeRestriction(cart, activeGlobalCountry?.iso2),
    [cart, activeGlobalCountry?.iso2]
  );
  const rawManualDiscountAmount = useMemo(
    () => Math.round(((cartSubtotal * manualDiscountPercent) / 100) * 100) / 100,
    [cartSubtotal, manualDiscountPercent]
  );

  // Live Auto-Promo & Promo Code Evaluation (respects rules.discountsAndCampaigns.autoApplyBestCampaign)
  const eligibleAutoCampaigns = useMemo(
    () => loyaltyCampaigns.filter((c) => !dismissedAutoCampaignIds.includes(c.id)),
    [loyaltyCampaigns, dismissedAutoCampaignIds]
  );

  const bestAutoPromo = useMemo(() => {
    if (!activeBusinessRules.discountsAndCampaigns.autoApplyBestCampaign) return null;
    return evaluateBestAutoCampaign({
      campaigns: eligibleAutoCampaigns,
      cart,
      customer: selectedPosCustomer,
      currencyCode: activeCurrencyCode,
    });
  }, [
    activeBusinessRules.discountsAndCampaigns.autoApplyBestCampaign,
    eligibleAutoCampaigns,
    cart,
    selectedPosCustomer,
    activeCurrencyCode,
  ]);

  const appliedCodePromo = useMemo(() => {
    if (!appliedPromoCode.trim()) return null;
    return evaluatePromoCodeForCart({
      code: appliedPromoCode,
      campaigns: loyaltyCampaigns,
      cart,
      customer: selectedPosCustomer,
      activeAutoPromo: bestAutoPromo,
      currencyCode: activeCurrencyCode,
    });
  }, [appliedPromoCode, loyaltyCampaigns, cart, selectedPosCustomer, bestAutoPromo, activeCurrencyCode]);

  const activePromoResolution = useMemo(() => {
    const autoAmt = bestAutoPromo?.eligible ? bestAutoPromo.discountAmount : 0;
    const codeEval = appliedCodePromo?.ok ? appliedCodePromo.evaluation : undefined;
    const codeAmt = codeEval?.eligible ? codeEval.discountAmount : 0;
    const stackingBlocked = Boolean(appliedCodePromo?.stackingWarning);

    if (codeEval?.eligible && bestAutoPromo?.eligible) {
      if (!stackingBlocked && codeEval.campaign.id !== bestAutoPromo.campaign.id) {
        return {
          discountAmount: Math.round((autoAmt + codeAmt) * 100) / 100,
          campaignId: codeEval.campaign.id,
          campaignName: `${bestAutoPromo.campaign.campaignName} + ${codeEval.campaign.campaignName}`,
          promoCodeUsed: codeEval.campaign.code,
          eligibleTier: codeEval.campaign.eligibleTier,
          isAuto: false,
          stackingNotice: null as string | null,
          autoCampaignId: bestAutoPromo.campaign.id,
        };
      }
      // Cannot stack: evaluatePromoCodeForCart already selected the winning evaluation
      const isWinnerAuto = codeEval.campaign.id === bestAutoPromo.campaign.id && !codeEval.campaign.code;
      return {
        discountAmount: codeEval.discountAmount,
        campaignId: codeEval.campaign.id,
        campaignName: codeEval.campaign.campaignName,
        promoCodeUsed: isWinnerAuto ? undefined : codeEval.campaign.code,
        eligibleTier: codeEval.campaign.eligibleTier,
        isAuto: isWinnerAuto,
        stackingNotice: appliedCodePromo?.stackingWarning || 'Best discount applied — cannot stack',
        autoCampaignId: bestAutoPromo.campaign.id,
      };
    }

    if (codeEval?.eligible) {
      return {
        discountAmount: codeAmt,
        campaignId: codeEval.campaign.id,
        campaignName: codeEval.campaign.campaignName,
        promoCodeUsed: codeEval.campaign.code,
        eligibleTier: codeEval.campaign.eligibleTier,
        isAuto: false,
        stackingNotice: appliedCodePromo?.stackingWarning || null,
        autoCampaignId: undefined,
      };
    }

    if (bestAutoPromo?.eligible) {
      return {
        discountAmount: autoAmt,
        campaignId: bestAutoPromo.campaign.id,
        campaignName: bestAutoPromo.campaign.campaignName,
        promoCodeUsed: undefined,
        eligibleTier: bestAutoPromo.campaign.eligibleTier,
        isAuto: true,
        stackingNotice: null as string | null,
        autoCampaignId: bestAutoPromo.campaign.id,
      };
    }

    return {
      discountAmount: 0,
      campaignId: undefined,
      campaignName: undefined,
      promoCodeUsed: undefined,
      eligibleTier: undefined as 'all' | 'vip' | 'wholesale' | undefined,
      isAuto: false,
      stackingNotice: null as string | null,
      autoCampaignId: undefined,
    };
  }, [bestAutoPromo, appliedCodePromo]);

  const combinedDiscountResolution = useMemo(
    () =>
      resolveCombinedCartDiscounts({
        cartSubtotal: cartTotal,
        rawManualDiscount: rawManualDiscountAmount,
        rawPromoDiscount: activePromoResolution.discountAmount,
        promoEligibleTier: activePromoResolution.eligibleTier,
        priceTier: cartPriceTier,
        rules: activeBusinessRules,
      }),
    [
      cartTotal,
      rawManualDiscountAmount,
      activePromoResolution.discountAmount,
      activePromoResolution.eligibleTier,
      cartPriceTier,
      activeBusinessRules,
    ]
  );

  const manualDiscountAmount = combinedDiscountResolution.effectiveManualDiscount;
  const promoDiscountAmount = combinedDiscountResolution.effectivePromoDiscount;
  const availableStoreCredit = selectedPosCustomer?.storeCreditBalance || 0;
  const storeCreditDeductionPreview = useMemo(() => {
    if (!applyStoreCredit || availableStoreCredit <= 0) return 0;
    const afterDiscount = Math.max(0, cartTotal - manualDiscountAmount - promoDiscountAmount);
    return Math.min(availableStoreCredit, afterDiscount);
  }, [applyStoreCredit, availableStoreCredit, cartTotal, manualDiscountAmount, promoDiscountAmount]);

  const totalAfterDiscountsAndCredit = Math.max(
    0,
    Math.round((cartTotal - manualDiscountAmount - promoDiscountAmount - storeCreditDeductionPreview) * 100) / 100
  );

  // Live Loyalty Points Redemption Preview (gated by rules.loyalty.enabled)
  const loyaltyRedemptionEval = useMemo(
    () =>
      calculateLoyaltyRedemptionWithConfig({
        pointsAvailable: activeBusinessRules.loyalty.enabled
          ? selectedPosCustomer?.loyaltyPointsBalance || 0
          : 0,
        pointsToRedeem:
          activeBusinessRules.loyalty.enabled && redeemLoyaltyPoints ? loyaltyPointsToRedeemInput : 0,
        cartNetSubtotal: totalAfterDiscountsAndCredit,
        config: activeLoyaltyConfig,
      }),
    [
      activeBusinessRules.loyalty.enabled,
      selectedPosCustomer?.loyaltyPointsBalance,
      redeemLoyaltyPoints,
      loyaltyPointsToRedeemInput,
      totalAfterDiscountsAndCredit,
      activeLoyaltyConfig,
    ]
  );

  const loyaltyDiscountPreview =
    activeBusinessRules.loyalty.enabled && redeemLoyaltyPoints
      ? loyaltyRedemptionEval.discountAmount
      : 0;
  const totalBeforeGiftCard = Math.max(
    0,
    Math.round((totalAfterDiscountsAndCredit - loyaltyDiscountPreview) * 100) / 100
  );

  // Live Gift Card Lookup & Split-Tender Preview (gated by rules.giftCards.enabled)
  const appliedGiftCardEval = useMemo(() => {
    if (!activeBusinessRules.giftCards.enabled || !giftCardCodeInput.trim()) return null;
    return evaluateGiftCardLookup({
      code: giftCardCodeInput,
      giftCards,
      businessId: activeBusiness?.id,
    });
  }, [activeBusinessRules.giftCards.enabled, giftCardCodeInput, giftCards, activeBusiness?.id]);

  const draftGiftCardEval = useMemo(() => {
    if (!activeBusinessRules.giftCards.enabled || !giftCardLookupDraft.trim()) return null;
    return evaluateGiftCardLookup({
      code: giftCardLookupDraft,
      giftCards,
      businessId: activeBusiness?.id,
    });
  }, [activeBusinessRules.giftCards.enabled, giftCardLookupDraft, giftCards, activeBusiness?.id]);

  const giftCardSplitTender = useMemo(() => {
    if (!activeBusinessRules.giftCards.enabled || !appliedGiftCardEval?.valid || !appliedGiftCardEval.card) {
      return {
        appliedAmount: 0,
        remainingToPay: totalBeforeGiftCard,
        cardBalanceAfter: 0,
        isFullyCoveredByGiftCard: false,
      };
    }
    const parsedCustom =
      activeBusinessRules.giftCards.allowPartialRedemption &&
      giftCardCustomAmountInput.trim() !== '' &&
      Number(giftCardCustomAmountInput) > 0
        ? Number(giftCardCustomAmountInput)
        : undefined;
    return computeGiftCardSplitTender({
      availableBalance: appliedGiftCardEval.availableBalance,
      requestedAmount: parsedCustom,
      remainingTotalDue: totalBeforeGiftCard,
    });
  }, [appliedGiftCardEval, totalBeforeGiftCard, giftCardCustomAmountInput]);

  const effectiveTotalDue = giftCardSplitTender.remainingToPay;
  const isFullyCoveredByGiftCard =
    cart.length > 0 && giftCardSplitTender.appliedAmount > 0 && effectiveTotalDue <= 0;

  const activeRewardsBadgeCount =
    (promoDiscountAmount > 0 ? 1 : 0) +
    (giftCardSplitTender.appliedAmount > 0 ? 1 : 0) +
    (loyaltyDiscountPreview > 0 ? 1 : 0) +
    (selectedForeignTender !== 'LOCAL' ? 1 : 0);

  const openCustomerDetailsPanel = () => {
    const current = normalizeReceiptCustomerDetails(activeReceiptCustomer);
    setCustomerDraft({
      customerId: current.customerId,
      fullName: current.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME ? '' : current.fullName,
      phone: current.phone || '',
      email: current.email || '',
      companyOrTin: current.companyOrTin || '',
      address: current.address || '',
      receiptNote: current.receiptNote || '',
    });
    setCustomerCrmQuery('');
    setIsCustomerPanelOpen(true);
  };

  const crmMatchesForReceipt = useMemo(
    () => matchCrmCustomersForPos(customers, customerCrmQuery, 5),
    [customers, customerCrmQuery]
  );

  const handleApplyCustomerDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeReceiptCustomerDetails({
      customerId: customerDraft.customerId,
      fullName: customerDraft.fullName,
      phone: customerDraft.phone,
      email: customerDraft.email,
      companyOrTin: customerDraft.companyOrTin,
      address: customerDraft.address,
      receiptNote: customerDraft.receiptNote,
    });

    let linkedCustomerId = normalized.customerId;
    if (
      saveCustomerToCrm &&
      normalized.fullName !== DEFAULT_WALK_IN_CUSTOMER_NAME &&
      normalized.phone
    ) {
      const saved = await registerOrLookupCustomer({
        fullName: normalized.fullName,
        phoneNumber: normalized.phone,
        email: normalized.email,
        address: normalized.address,
        companyOrTin: normalized.companyOrTin,
        marketingConsent: customerMarketingConsent,
      });
      linkedCustomerId = saved.id;
    }

    setActiveReceiptCustomer({
      ...normalized,
      customerId: linkedCustomerId,
    });
    setCustomerMarketingConsent(false);
    setIsCustomerPanelOpen(false);
  };

  const handleResetWalkInCustomer = () => {
    setSelectedPosCustomer(null);
    resetActiveReceiptCustomer();
    setCustomerDraft({
      fullName: '',
      phone: '',
      email: '',
      companyOrTin: '',
      address: '',
      receiptNote: '',
    });
    setIsCustomerPanelOpen(false);
  };

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);
  const [mobilePosPane, setMobilePosPane] = useState<'catalog' | 'cart'>('catalog');

  // Device-aware Barcode Scanner & Continuous Fast-Scan State
  const isMobilePhone = useIsMobilePhone();
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isImeiCameraScannerOpen, setIsImeiCameraScannerOpen] = useState(false);
  const [continuousScanMode, setContinuousScanMode] = useState(false);
  const [continuousScanCount, setContinuousScanCount] = useState(0);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Persistent POS Terminal Auto-Lock & Manual Lock State (cart preserved while locked)
  const lockBusinessId = activeBusiness?.id || 'default';
  const lockBranchId = activeBranch?.id || activeBranchId || 'main';
  const [terminalLockState, setTerminalLockState] = useState<PersistedPosLockState | null>(() =>
    loadPosTerminalLockState(lockBusinessId, lockBranchId)
  );
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [unlockNowMs, setUnlockNowMs] = useState<number>(() => Date.now());

  const posUnlockLockoutKey = buildLockoutKey(
    'pos_idle_unlock',
    `${lockBusinessId}:${lockBranchId}`
  );
  const posUnlockLockout = getAuthLockoutStatus(posUnlockLockoutKey, unlockNowMs);

  useEffect(() => {
    setTerminalLockState(loadPosTerminalLockState(lockBusinessId, lockBranchId));
  }, [lockBusinessId, lockBranchId]);

  useEffect(() => {
    if (!posUnlockLockout.locked) return;
    const id = window.setInterval(() => setUnlockNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [posUnlockLockout.locked]);

  const lockPosTerminal = (reason: 'idle_timeout' | 'manual_lock') => {
    const nextState: PersistedPosLockState = {
      locked: true,
      lockedAt: Date.now(),
      reason,
      cashierId: currentUser?.id,
      cashierName: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
    };
    savePosTerminalLockState(lockBusinessId, lockBranchId, nextState);
    setTerminalLockState(nextState);
    setUnlockPin('');
    setUnlockError(null);
    recordPosAuditEvent({
      category: 'terminal_locked',
      actorName: nextState.cashierName || 'Cashier',
      actorRole: currentUser?.role || 'cashier',
      branchId: lockBranchId,
      branchName: activeBranch?.name || lockBranchId,
      details:
        reason === 'manual_lock'
          ? 'Cashier manually locked POS register.'
          : 'POS register auto-locked after configured inactivity timeout.',
    });
  };

  const handleSubmitTerminalUnlock = async (candidatePin: string) => {
    const activeLock = getAuthLockoutStatus(posUnlockLockoutKey, Date.now());
    if (activeLock.locked) {
      setUnlockNowMs(Date.now());
      setUnlockError(
        `Too many failed attempts. Locked for ${formatLockoutRemaining(activeLock.remainingMs)}.`
      );
      setUnlockPin('');
      return;
    }
    setIsUnlocking(true);
    try {
      const check = await verifyStaffPinForTerminalAsync(
        candidatePin,
        terminalLockState?.cashierId || currentUser?.id
      );
      if (!check.ok || !check.staff) {
        const failState = recordFailedAuthAttempt(posUnlockLockoutKey, Date.now());
        setUnlockNowMs(Date.now());
        recordPosAuditEvent({
          category: 'failed_pin_attempt',
          actorName: terminalLockState?.cashierName || currentUser?.name || 'Cashier',
          actorRole: currentUser?.role || 'cashier',
          branchId: lockBranchId,
          branchName: activeBranch?.name || lockBranchId,
          details: 'Failed 4-digit PIN entry on locked POS register.',
        });
        setUnlockError(
          failState.locked
            ? `Too many failed attempts. Locked for ${formatLockoutRemaining(
                failState.remainingMs
              )}.`
            : `${check.error || 'Invalid 4-digit PIN.'} (${failState.remainingAttempts} left)`
        );
        setUnlockPin('');
        return;
      }

      clearAuthLockout(posUnlockLockoutKey);
      savePosTerminalLockState(lockBusinessId, lockBranchId, null);
      setTerminalLockState(null);
      setUnlockPin('');
      setUnlockError(null);
      recordPosAuditEvent({
        category: 'terminal_unlocked',
        actorName: check.staff.name,
        actorRole: check.staff.role,
        authorizedBy: `${check.staff.name} (${check.staff.role})`,
        branchId: lockBranchId,
        branchName: activeBranch?.name || lockBranchId,
        details: `Unlocked POS register with verified 4-digit staff PIN (${
          cart.length > 0 ? `${cart.length} cart line(s) preserved` : 'empty cart'
        }).`,
      });
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleUnlockDigit = (digit: string) => {
    if (unlockPin.length >= 4 || isUnlocking || posUnlockLockout.locked) return;
    setUnlockError(null);
    const next = `${unlockPin}${digit}`;
    setUnlockPin(next);
    if (next.length === 4) {
      void handleSubmitTerminalUnlock(next);
    }
  };

  const handleUnlockBackspace = () => {
    if (isUnlocking || posUnlockLockout.locked) return;
    setUnlockError(null);
    setUnlockPin((prev) => prev.slice(0, -1));
  };

  // Mandatory 15-Digit IMEI / Appliance Serial Capture Modal State
  const [serialModalProduct, setSerialModalProduct] = useState<Product | null>(null);
  const [serialInput, setSerialInput] = useState<string>('');
  const [serialError, setSerialError] = useState<string | null>(null);

  // Scoped Hardware Profile & Universal Thermal Printer Hook
  const activeHardwareTerminalId =
    activeShiftPosTerminal?.terminalId ||
    activeShiftSession?.terminalIdentifier ||
    activeShiftSession?.counterName ||
    'counter-1';
  const {
    profile: scopedHardwareProfile,
    updateCashierHardware,
  } = useScopedHardwareProfile(activeBranch?.id, activeHardwareTerminalId);

  const {
    config: printerConfig,
    deviceState: printerState,
    setActiveScope: setPrinterScope,
    kickCashDrawer,
    printOrderReceipt,
    printSampleDiagnosticReceipt,
  } = useThermalPrinter();

  const [isShiftInitModalOpen, setIsShiftInitModalOpen] = useState(
    () => !activeCashierShift && (!activeShiftSession || activeShiftSession.status !== 'active')
  );
  const [shiftFloatInput, setShiftFloatInput] = useState('15000');
  const [isXReportModalOpen, setIsXReportModalOpen] = useState(false);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [closeCountedCash, setCloseCountedCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closeShiftError, setCloseShiftError] = useState<string | null>(null);
  const [closedZReportResult, setClosedZReportResult] = useState<CashierShift | null>(null);
  const [isLogoutPromptOpen, setIsLogoutPromptOpen] = useState(false);

  const liveShiftItemsSold = useMemo(() => {
    const targetShift = closedZReportResult || activeCashierShift;
    if (!targetShift) return [];
    return aggregateShiftItemsSold(targetShift.id, [...orders, ...offlineQueue]);
  }, [activeCashierShift, closedZReportResult, orders, offlineQueue]);

  useEffect(() => {
    if (!activeCashierShift && (!activeShiftSession || activeShiftSession.status !== 'active')) {
      setIsShiftInitModalOpen(true);
    }
  }, [activeCashierShift, activeShiftSession]);

  // Pharmacy Prescription (Rx) collapsible panel state
  const [rxPanelOpen, setRxPanelOpen] = useState(false);
  const [rxForm, setRxForm] = useState({
    patientName: '',
    rxReference: '',
    prescribingDoctor: '',
    dispensingPharmacist: activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon',
    dosageInstructions: '',
    attachedItemSkus: [] as string[],
  });
  const [rxError, setRxError] = useState<string | null>(null);
  const [serialNumberExtraInput, setSerialNumberExtraInput] = useState('');

  const handleSavePrescription = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validatePharmacyPrescription({
      ...rxForm,
      dispensingPharmacist:
        rxForm.dispensingPharmacist.trim() ||
        activeShiftSession?.cashierName ||
        currentUser?.name ||
        'Dispensing Pharmacist',
    });
    if (!res.valid || !res.normalized) {
      setRxError(res.error || 'Enter patient name and dosage instructions.');
      return;
    }
    setActivePrescription(res.normalized);
    setRxError(null);
    setRxPanelOpen(false);
  };

  const handleProductAddRequest = (prod: Product) => {
    if (isProductExpired(prod.expiryDate)) {
      playScannerBeep('error');
      setBarcodeFeedback(
        `❌ EXPIRED - LOCKED: "${prod.name}" (Exp: ${prod.expiryDate}) cannot be added to cart.`
      );
      setTimeout(() => setBarcodeFeedback(null), 4000);
      return;
    }
    if (prod.requiresSerialTracking) {
      setSerialModalProduct(prod);
      setSerialInput('');
      setSerialNumberExtraInput('');
      setSerialError(null);
      return;
    }
    addToCart(prod, 'single');
  };

  const handleConfirmSerialCapture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialModalProduct) return;

    const alreadyInCartUnits = cart
      .filter((i) => i.product.id === serialModalProduct.id)
      .flatMap((i) =>
        i.selectedDeviceUnits && i.selectedDeviceUnits.length > 0
          ? i.selectedDeviceUnits
          : i.serialOrImeiNumber
          ? [{ imei: i.serialOrImeiNumber, serialNumber: i.serialOrImeiNumber }]
          : []
      );

    const rawImei = serialInput.trim();
    const rawSn = serialNumberExtraInput.trim();

    const soldCheck = validateDeviceUnitForSale({
      product: serialModalProduct,
      imei: rawImei || undefined,
      serialNumber: rawSn || (!/^\d{14,17}$/.test(rawImei) ? rawImei : undefined),
      alreadyInCart: alreadyInCartUnits,
    });
    if (!soldCheck.valid) {
      setSerialError(soldCheck.reason || 'Valid available IMEI or Serial Number required.');
      return;
    }

    const combinedDisplay = [
      rawImei && /^\d{14,17}$/.test(rawImei) ? rawImei : rawImei && rawSn ? rawImei : undefined,
      rawSn || (rawImei && !/^\d{14,17}$/.test(rawImei) ? rawImei : undefined),
    ]
      .filter(Boolean)
      .join(' | ');

    const unitObj = {
      unitId: soldCheck.matchedUnitId,
      imei: /^\d{14,17}$/.test(rawImei) || (rawImei && rawSn) ? rawImei : undefined,
      serialNumber: rawSn || (!/^\d{14,17}$/.test(rawImei) ? rawImei : undefined),
    };

    addToCart(serialModalProduct, 'single', combinedDisplay || rawImei, unitObj);
    playScannerBeep('success');
    setBarcodeFeedback(
      `✓ Serial Bound: ${serialModalProduct.name} [${combinedDisplay || rawImei}]`
    );
    setTimeout(() => setBarcodeFeedback(null), 3500);
    setSerialModalProduct(null);
    setSerialInput('');
    setSerialNumberExtraInput('');
    setSerialError(null);
  };

  // Manager 4-Digit PIN Override Handlers (driven by activeBusinessRules.posGuardrails.pinRequiredFor)
  const handleClearCartRequest = () => {
    if (cart.length === 0) return;
    if (currentUser?.role === 'cashier' && activeBusinessRules.posGuardrails.pinRequiredFor.voidSale) {
      setManagerPinPrompt({
        open: true,
        actionType: 'void_sale',
        actionTitle: 'Manager Approval: Void Active Cart',
        actionDetails: `Void ${cart.length} item(s) totaling ${formatAmount(effectiveTotalDue)}.`,
        onApproved: () => {
          clearCart();
          setManualDiscountPercent(0);
          setApplyStoreCredit(false);
          setAgeVerifiedAudit(null);
        },
      });
      return;
    }
    clearCart();
    setManualDiscountPercent(0);
    setApplyStoreCredit(false);
    setAgeVerifiedAudit(null);
  };

  const handleRemoveItemRequest = (itemProduct: Product, qty: number) => {
    if (currentUser?.role === 'cashier' && activeBusinessRules.posGuardrails.pinRequiredFor.voidSale) {
      setManagerPinPrompt({
        open: true,
        actionType: 'void_sale',
        actionTitle: `Manager Approval: Remove ${itemProduct.name}`,
        actionDetails: `Remove ${qty} unit(s) of ${itemProduct.name} (${formatAmount(itemProduct.price * qty)}).`,
        onApproved: () => {
          removeFromCart(itemProduct.id);
        },
      });
      return;
    }
    removeFromCart(itemProduct.id);
  };

  const handleApplyManualDiscountPercent = (pct: number) => {
    if (cart.length === 0) return;
    if (!activeBusinessRules.discountsAndCampaigns.allowManualDiscounts) return;
    if (cartPriceTier === 'wholesale' && !activeBusinessRules.discountsAndCampaigns.allowDiscountsOnWholesale) {
      return;
    }
    if (pct === manualDiscountPercent) {
      setManualDiscountPercent(0);
      return;
    }
    const maxCashierPct = activeBusinessRules.discountsAndCampaigns.cashierMaxDiscountPercent;
    const requiresPin =
      pct > maxCashierPct &&
      activeBusinessRules.posGuardrails.pinRequiredFor.discountOverCap &&
      currentUser?.role === 'cashier';
    if (requiresPin) {
      const estAmt = Math.round(((cartSubtotal * pct) / 100) * 100) / 100;
      setManagerPinPrompt({
        open: true,
        actionType: 'discount_override',
        actionTitle: `Manager Approval: ${pct}% Cart Discount`,
        actionDetails: `Discounts above ${maxCashierPct}% require a 4-digit Manager PIN (${formatAmount(estAmt)} off ${formatAmount(cartSubtotal)}).`,
        onApproved: () => {
          setManualDiscountPercent(pct);
        },
      });
      return;
    }
    setManualDiscountPercent(pct);
  };

  const handleCustomDiscountRequest = () => {
    if (cart.length === 0) return;
    const presets = activeBusinessRules.discountsAndCampaigns.quickDiscountPresets;
    const highestPreset = presets.length > 0 ? presets[presets.length - 1] : 10;
    handleApplyManualDiscountPercent(manualDiscountPercent >= highestPreset ? 0 : highestPreset);
  };

  // Dynamic Deduplicated Categories strictly scoped to active business vertical & catalog
  const categories = deduplicatePosCategories(
    [
      ...(activeBusiness?.categories && activeBusiness.categories.length > 0
        ? activeBusiness.categories
        : BUSINESS_VERTICAL_CONFIGS[businessVertical].defaultCategories),
      ...customCategories,
    ],
    products.map((p) => p.category)
  );

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.variantMeta && p.variantMeta.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  // Persistent auto-focus on barcode scanner input for hardware USB/Bluetooth laser guns
  useEffect(() => {
    if (!terminalLockState?.locked) {
      barcodeInputRef.current?.focus();
    }
  }, [terminalLockState?.locked]);

  // Keyboard shortcut listener (F2 focuses & clears barcode scanner input; digits unlock when locked)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (terminalLockState?.locked) {
        if (e.key >= '0' && e.key <= '9') {
          e.preventDefault();
          handleUnlockDigit(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleUnlockBackspace();
        }
        return;
      }
      if (e.key === 'F2' && scopedHardwareProfile.cashier.f2FocusEnabled) {
        e.preventDefault();
        setBarcodeInput('');
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Configurable POS Inactivity Auto-Lock timer
  useEffect(() => {
    const timeoutMs = idleLockSettingToMs(activeBusinessRules?.posGuardrails?.posIdleLockTimeout);
    if (!timeoutMs || terminalLockState?.locked || isShiftInitModalOpen) return;

    let timerId: number | undefined;
    const resetTimer = () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        lockPosTerminal('idle_timeout');
      }, timeoutMs);
    };

    resetTimer();
    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'click',
    ];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [
    activeBusinessRules?.posGuardrails?.posIdleLockTimeout,
    terminalLockState?.locked,
    isShiftInitModalOpen,
    lockBusinessId,
    lockBranchId,
  ]);

  // Process a Barcode Scan (from Hardware Scanner, Manual Entry, or Camera)
  const processBarcodeScan = (rawCode: string, sourceLabel?: string) => {
    const cleanCode = rawCode.trim();
    if (!cleanCode) return;

    const now = Date.now();
    const sym = detectBarcodeSymbology(cleanCode);
    updateCashierHardware({
      lastScannerTestAt: now,
      lastScannerTestStatus: `Scanned ${sym} (${cleanCode})`,
      lastPosScan: {
        code: cleanCode,
        symbology: sym,
        timestamp: now,
        modeLabel: sourceLabel || formatScannerModeLabel(scannerConfig.activeMode),
      },
    });

    const matched = matchProductByBarcode(products, cleanCode);

    if (matched) {
      if (isProductExpired(matched.expiryDate)) {
        playScannerBeep('error');
        setBarcodeFeedback(
          `❌ EXPIRED - LOCKED: ${matched.name} (Exp: ${matched.expiryDate}) is blocked from POS sale.`
        );
        setBarcodeInput('');
        setTimeout(() => setBarcodeFeedback(null), 4000);
        return;
      }
      if (matched.requiresSerialTracking) {
        setSerialModalProduct(matched);
        setSerialInput('');
        setSerialError(null);
        setBarcodeInput('');
        return;
      }
      addToCart(matched, 'single');
      playScannerBeep('success');
      setContinuousScanCount((prev) => prev + 1);
      setBarcodeFeedback(`✓ Scanned: ${matched.name} (${formatAmount(matched.price)})`);
      setBarcodeInput('');
      setTimeout(() => setBarcodeFeedback(null), 3000);

      // In non-continuous mode, if camera scanner is open, close it
      if (!continuousScanMode && isCameraScannerOpen) {
        setIsCameraScannerOpen(false);
      }
    } else {
      const matchedGiftCard = activeBusinessRules.giftCards.enabled
        ? giftCards.find((gc) => gc.code.toUpperCase() === cleanCode.toUpperCase())
        : undefined;
      if (matchedGiftCard) {
        playScannerBeep('success');
        setRewardsDrawerTab('giftcard');
        setIsRewardsDrawerOpen(true);
        handleApplyGiftCardLookup(matchedGiftCard.code);
        setBarcodeFeedback(
          `✓ Gift Card Scanned: ${matchedGiftCard.code} (Balance: ${formatAmount(matchedGiftCard.currentBalance)})`
        );
        setBarcodeInput('');
        setTimeout(() => setBarcodeFeedback(null), 4000);
        return;
      }

      playScannerBeep('error');
      setBarcodeFeedback(`❌ Barcode not found in inventory: ${cleanCode}`);
      setTimeout(() => setBarcodeFeedback(null), 3500);
    }

    // Auto re-focus hardware scanner input
    setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 50);
  };

  // Handle Barcode Scan Simulation
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = barcodeInput.trim();
    if (clean) {
      recordExternalScan(clean, scannerConfig.activeMode, false);
    }
    processBarcodeScan(barcodeInput);
  };

  // Universal Barcode Scanner Hook (HID Wedge, Serial/BT, Camera)
  const {
    config: scannerConfig,
    lastScan: universalLastScan,
    triggerSimulatedScan,
    setActiveScope: setScannerScope,
    recordExternalScan,
  } = useUniversalScanner({
    scope: serialModalProduct ? 'imei_modal' : 'pos',
    enabled: !terminalLockState?.locked,
    onScan: (scannedCode, event) => {
      // 1. If the IMEI / Serial Capture Modal is open -> populate the 15-digit IMEI/Serial field and auto-confirm
      if (serialModalProduct) {
        setSerialInput(scannedCode);
        const now = Date.now();
        updateCashierHardware({
          lastPosScan: {
            code: scannedCode,
            symbology: event.symbology,
            timestamp: now,
            modeLabel: formatScannerModeLabel(event.sourceMode),
          },
        });
        const check = validateSerialOrImei(scannedCode);
        if (check.valid) {
          addToCart(serialModalProduct, 'single', check.normalized);
          playHardwareScannerBeep('confirm', true);
          setBarcodeFeedback(
            `✓ Hardware IMEI Scan Bound: ${serialModalProduct.name} [IMEI/SN: ${check.normalized}]`
          );
          setTimeout(() => setBarcodeFeedback(null), 3500);
          setSerialModalProduct(null);
          setSerialInput('');
          setSerialError(null);
          setIsImeiCameraScannerOpen(false);
        } else {
          setSerialError(check.error || 'Scanned code is not a valid 8-20 char IMEI/Serial.');
        }
        return;
      }

      // 2. Otherwise on /app/pos -> look up sku_code or barcode, check expiry guardrails, and add to cart
      processBarcodeScan(scannedCode, formatScannerModeLabel(event.sourceMode));
    },
  });

  // Keep Printer & Scanner services scoped to active branch + POS terminal
  useEffect(() => {
    setPrinterScope(activeBranch?.id, activeHardwareTerminalId);
    setScannerScope(activeBranch?.id, activeHardwareTerminalId);
  }, [activeBranch?.id, activeHardwareTerminalId, setPrinterScope, setScannerScope]);

  const creditLimitEval = useMemo(() => {
    const custName =
      activeReceiptCustomer.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME
        ? ''
        : activeReceiptCustomer.fullName;
    const custPhone = activeReceiptCustomer.phone || selectedPosCustomer?.phoneNumber || '';
    const evalResult = evaluateCustomerCreditLimit({
      customer: selectedPosCustomer,
      existingDebts: customerDebts,
      customerName: custName,
      customerPhone: custPhone,
      totalBill: cartTotal,
      amountPaidToday: Number(amountPaidTodayInput) || 0,
      userRole: currentUser?.role,
    });
    if (!activeBusinessRules.posGuardrails.pinRequiredFor.creditLimitOverride) {
      return { ...evalResult, canProceedWithoutOverride: true };
    }
    return evalResult;
  }, [
    selectedPosCustomer,
    customerDebts,
    activeReceiptCustomer.fullName,
    activeReceiptCustomer.phone,
    cartTotal,
    amountPaidTodayInput,
    currentUser?.role,
    activeBusinessRules.posGuardrails.pinRequiredFor.creditLimitOverride,
  ]);

  const handleOpenSaveQuoteModal = () => {
    if (cart.length === 0) return;
    const isWalkIn = activeReceiptCustomer.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME;
    setQuoteCustomerNameInput(isWalkIn ? '' : activeReceiptCustomer.fullName);
    setQuoteCustomerPhoneInput(activeReceiptCustomer.phone || '');
    setQuoteCustomerTinInput(activeReceiptCustomer.companyOrTin || '');
    setQuoteValidDays(14);
    setQuoteNotes(activeReceiptCustomer.receiptNote || '');
    setQuoteError(null);
    setSavedQuoteResult(null);
    setIsQuoteModalOpen(true);
  };

  const handleSaveQuoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = quoteCustomerNameInput.trim();
    if (!cleanName) {
      setQuoteError('Customer Name is required to save a formal Proforma Quote.');
      return;
    }
    const custDetails = normalizeReceiptCustomerDetails({
      customerId: activeReceiptCustomer.customerId,
      fullName: cleanName,
      phone: quoteCustomerPhoneInput.trim(),
      email: activeReceiptCustomer.email,
      companyOrTin: quoteCustomerTinInput.trim(),
      address: activeReceiptCustomer.address,
      receiptNote: quoteNotes.trim() || activeReceiptCustomer.receiptNote,
    });
    setActiveReceiptCustomer(custDetails);
    const createdQuote = saveCartAsQuote({
      validDays: quoteValidDays,
      notes: quoteNotes.trim() || undefined,
      customerDetails: custDetails,
    });
    if (!createdQuote) {
      setQuoteError('Unable to create quote — verify cart and customer name.');
      return;
    }
    setQuoteError(null);
    setSavedQuoteResult(createdQuote);
  };

  const resetRewardsAndCheckoutState = () => {
    setRedeemLoyaltyPoints(false);
    setLoyaltyPointsToRedeemInput(0);
    setApplyStoreCredit(false);
    setManualDiscountPercent(0);
    setAgeVerifiedAudit(null);
    setGiftCardCodeInput('');
    setGiftCardLookupDraft('');
    setGiftCardCustomAmountInput('');
    setGiftCardLookupError(null);
    setAppliedPromoCode('');
    setPromoCodeDraft('');
    setPromoFeedback(null);
    setDismissedAutoCampaignIds([]);
    setAmountPaidTodayInput('0');
    setCreditManagerApproved(false);
    setTransferRefNote('');
    setOverrideTransferBankAccountId('');
    setShowTransferBankPicker(false);
  };

  const finalizePosCheckoutNow = async (opts?: {
    cardPaymentMeta?: CardPaymentMeta;
    ageVerifiedOverride?: AgeVerificationAudit | null;
    overrideMethod?: PaymentMethod;
    reconciliationMetaOverride?: POSReceiptReconciliationMeta;
  }) => {
    const resolvedAgeAudit = opts?.ageVerifiedOverride ?? ageVerifiedAudit ?? undefined;
    const chosenMethod: PaymentMethod = isFullyCoveredByGiftCard
      ? 'gift_card'
      : opts?.overrideMethod || (segmentedPayment === 'split' ? 'cash' : segmentedPayment);

    const promoPayload = {
      promoCampaignId: activePromoResolution.campaignId,
      promoCampaignName: activePromoResolution.campaignName,
      promoCodeUsed: activePromoResolution.promoCodeUsed,
      promoDiscountAmount,
      giftCardCode: giftCardSplitTender.appliedAmount > 0 ? giftCardCodeInput : undefined,
      giftCardRedeemAmount: giftCardSplitTender.appliedAmount > 0 ? giftCardSplitTender.appliedAmount : undefined,
      loyaltyPointsToRedeem: redeemLoyaltyPoints ? loyaltyRedemptionEval.validPoints : 0,
      paidFullyByGiftCard: isFullyCoveredByGiftCard,
    };

    if (chosenMethod === 'part_payment_credit') {
      const custName =
        activeReceiptCustomer.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME
          ? ''
          : activeReceiptCustomer.fullName.trim();
      const custPhone = (activeReceiptCustomer.phone || selectedPosCustomer?.phoneNumber || '').trim();
      if (!custName || !custPhone) {
        setPartPaymentError(
          'Part-Payment / Credit requires a named Customer with a Phone Number. Click "+ Add Details" above or enter Customer Name & Phone below.'
        );
        return;
      }
      const paidToday = Math.max(0, Math.min(effectiveTotalDue, Number(amountPaidTodayInput) || 0));
      if (
        creditLimitEval.isExceeded &&
        !creditLimitEval.canProceedWithoutOverride &&
        !creditManagerApproved
      ) {
        setPartPaymentError(
          creditLimitEval.warningMessage ||
            'Credit limit exceeded — Owner/Manager approval required.'
        );
        return;
      }
      setPartPaymentError(null);
      const creditReconMeta = buildReceiptReconciliationMeta({
        paymentMethod: depositPaymentMethod,
        bankAccount: effectiveTransferBankAccount,
        posTerminal: activeShiftPosTerminal,
        transferRef: transferRefNote,
      });
      const completedOrder = await confirmInstantPosPayment({
        paymentMethod: 'part_payment_credit',
        redeemLoyaltyPoints: activeBusinessRules.loyalty.enabled && redeemLoyaltyPoints,
        applyStoreCredit,
        manualDiscountAmount,
        ...promoPayload,
        isCreditOrPartPayment: true,
        amountPaidToday: paidToday,
        depositPaymentMethod,
        balanceDueDate: balanceDueDateInput,
        ageVerified: resolvedAgeAudit,
        reconciliationMeta: creditReconMeta,
        priceTier: cartPriceTier,
      });
      if (completedOrder) {
        if (printerConfig.autoPrintOnConfirm) {
          await printOrderReceipt(completedOrder, {
            storeName: currentTenant?.businessName || activeBusiness?.name || 'MBITEOS STORE',
            branchName: activeBranch.name,
            branchAddress: activeBranch.address,
            triggerBrowserPrintFallback: false,
          });
        }
        const shouldKickStandalone =
          shouldAutoOpenCashDrawerForPayment({
            rj11ViaPrinter: printerConfig.rj11ViaPrinter,
            drawerAutoOpenOnCashSplit: printerConfig.drawerAutoOpenOnCashSplit,
            paymentMethod: 'part_payment_credit',
            depositPaymentMethod,
          }) && !(printerConfig.autoPrintOnConfirm && printerConfig.autoKickCashDrawer);
        if (shouldKickStandalone) {
          await kickCashDrawer();
        }
      }
      resetRewardsAndCheckoutState();
      setHighTicketCustomerError(null);
      return;
    }

    const saleReconMeta =
      opts?.reconciliationMetaOverride ||
      buildReceiptReconciliationMeta({
        paymentMethod: chosenMethod,
        bankAccount: effectiveTransferBankAccount,
        posTerminal: activeShiftPosTerminal,
        transferRef: transferRefNote,
      });
    const completedOrder = await confirmInstantPosPayment({
      paymentMethod: chosenMethod,
      redeemLoyaltyPoints: activeBusinessRules.loyalty.enabled && redeemLoyaltyPoints,
      applyStoreCredit,
      manualDiscountAmount,
      ...promoPayload,
      cardPaymentMeta: opts?.cardPaymentMeta,
      ageVerified: resolvedAgeAudit,
      reconciliationMeta: saleReconMeta,
      priceTier: cartPriceTier,
    });
    if (completedOrder) {
      if (printerConfig.autoPrintOnConfirm) {
        await printOrderReceipt(completedOrder, {
          storeName: currentTenant?.businessName || activeBusiness?.name || 'MBITEOS STORE',
          branchName: activeBranch.name,
          branchAddress: activeBranch.address,
          triggerBrowserPrintFallback: false,
        });
      }
      const shouldKickStandalone =
        shouldAutoOpenCashDrawerForPayment({
          rj11ViaPrinter: printerConfig.rj11ViaPrinter,
          drawerAutoOpenOnCashSplit: printerConfig.drawerAutoOpenOnCashSplit,
          paymentMethod: chosenMethod,
        }) && !(printerConfig.autoPrintOnConfirm && printerConfig.autoKickCashDrawer);
      if (shouldKickStandalone) {
        await kickCashDrawer();
      }
    }
    resetRewardsAndCheckoutState();
    setHighTicketCustomerError(null);
  };

  const handleCompletePosSale = async (ageVerifiedOverride?: AgeVerificationAudit) => {
    if (cart.length === 0) return;
    if (!activeCashierShift) {
      openStartShiftModalWithDefaults();
      return;
    }

    // 0. High-Ticket Customer Name + Phone Guardrail (activeBusinessRules.posGuardrails.requireCustomerAboveAmount)
    const highTicketCheck = evaluateHighTicketCustomerRule({
      cartTotal: effectiveTotalDue,
      rules: activeBusinessRules,
      customerName: activeReceiptCustomer.fullName,
      customerPhone: activeReceiptCustomer.phone || selectedPosCustomer?.phoneNumber || '',
      walkInDefaultName: DEFAULT_WALK_IN_CUSTOMER_NAME,
      formatFn: formatAmount,
    });
    if (highTicketCheck.blocked) {
      setHighTicketCustomerError(highTicketCheck.message || 'Customer Name & Phone required for this sale.');
      setIsCustomerPanelOpen(true);
      return;
    }
    setHighTicketCustomerError(null);

    // 1. Age-Restricted Item Gate (Liquor / Tobacco / etc.)
    if (cartAgeRestriction.requiresCheck && !ageVerifiedAudit && !ageVerifiedOverride) {
      setIsAgeModalOpen(true);
      return;
    }

    // 2. 100% Gift Card Coverage -> 1-Click Direct Completion
    if (isFullyCoveredByGiftCard) {
      await finalizePosCheckoutNow({
        overrideMethod: 'gift_card',
        ageVerifiedOverride: ageVerifiedOverride ?? ageVerifiedAudit,
      });
      return;
    }

    // 3. Stripe Terminal / Tap-to-Pay Modal when Card / POS selected & reader connected
    if (
      segmentedPayment === 'moniepoint_pos' &&
      isTerminalReaderConnected &&
      effectiveTotalDue > 0
    ) {
      setIsStripeModalOpen(true);
      return;
    }

    // 4. Part-Payment / Credit completes directly from the inline credit panel (with guardrails)
    if (segmentedPayment === 'part_payment_credit') {
      await finalizePosCheckoutNow({
        ageVerifiedOverride: ageVerifiedOverride ?? ageVerifiedAudit,
      });
      return;
    }

    // 5. Open compact Complete Payment confirmation modal tied to the active cart payment method
    setActivePaymentMethod(segmentedPayment as any);
  };

  const handleApplyPromoCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoCodeDraft.trim().toUpperCase();
    if (!cleaned) {
      setPromoFeedback({ kind: 'error', message: 'Enter a promo code to apply.' });
      return;
    }
    const check = evaluatePromoCodeForCart({
      code: cleaned,
      campaigns: loyaltyCampaigns,
      cart,
      customer: selectedPosCustomer,
      activeAutoPromo: bestAutoPromo,
      currencyCode: activeCurrencyCode,
    });
    if (!check.ok || !check.evaluation) {
      setPromoFeedback({ kind: 'error', message: check.error || 'Promo code is not valid for this cart.' });
      return;
    }
    setAppliedPromoCode(cleaned);
    setPromoFeedback({
      kind: check.stackingWarning ? 'info' : 'success',
      message: check.stackingWarning
        ? `Best discount applied — cannot stack (${check.evaluation.campaign.campaignName}).`
        : `Promo "${cleaned}" applied (-${formatAmount(check.evaluation.discountAmount)}).`,
    });
  };

  const handleApplyGiftCardLookup = (codeToApply?: string) => {
    const cleaned = (codeToApply ?? giftCardLookupDraft).trim().toUpperCase();
    if (!cleaned) {
      setGiftCardLookupError('Enter or scan a gift card code.');
      return;
    }
    const res = evaluateGiftCardLookup({
      code: cleaned,
      giftCards,
      businessId: activeBusiness?.id,
    });
    if (!res.valid || !res.card) {
      setGiftCardLookupError(res.error || 'Gift card could not be applied.');
      return;
    }
    setGiftCardCodeInput(res.card.code);
    setGiftCardLookupDraft(res.card.code);
    setGiftCardLookupError(null);
  };

  const handleSubmitSellGiftCardToCart = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmt = Number(sellGcAmountInput);
    const amountValidation = validateGiftCardIssueAmount({
      amount: numericAmt,
      rules: activeBusinessRules,
      formatFn: formatAmount,
    });
    if (!amountValidation.valid) {
      setSellGcError(amountValidation.error || 'Enter a valid gift card amount.');
      return;
    }
    if (sellGcMode === 'reload') {
      if (!activeBusinessRules.giftCards.allowTopUpReload) {
        setSellGcError('Gift card reloads are disabled by store policy.');
        return;
      }
      const code = sellGcReloadCode.trim().toUpperCase();
      if (!code) {
        setSellGcError('Select or enter an existing gift card code to reload.');
        return;
      }
      const existing = giftCards.find((g) => g.code.toUpperCase() === code);
      if (!existing) {
        setSellGcError(`Card "${code}" was not found in this business.`);
        return;
      }
      if (getNormalizedGiftCardStatus(existing) === 'frozen') {
        setSellGcError('Frozen cards cannot be reloaded. Unfreeze first.');
        return;
      }
    }
    const cardCode =
      sellGcMode === 'reload'
        ? sellGcReloadCode.trim().toUpperCase()
        : buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix);
    const expiryIso =
      activeBusinessRules.giftCards.defaultExpiryDays === null && sellGcExpiryDays === 0
        ? undefined
        : new Date(Date.now() + Math.max(7, sellGcExpiryDays) * 86400000)
            .toISOString()
            .slice(0, 10);
    addGiftCardSaleToCart({
      mode: sellGcMode === 'reload' ? 'top_up' : 'new',
      code: cardCode,
      amount: numericAmt,
      recipientName: sellGcRecipientName.trim() || undefined,
      recipientPhone: sellGcRecipientPhone.trim() || undefined,
      expiresAt: expiryIso,
    });
    setSellGcError(null);
    setIsSellGiftCardModalOpen(false);
    setSellGcRecipientName('');
    setSellGcRecipientPhone('');
  };

  return (
    <div className="w-full max-w-full flex-1 min-h-[calc(100vh-56px)] lg:min-h-0 lg:h-full flex flex-col bg-[#F7F7F5] text-[#09090B] overflow-x-clip">
      {/* Responsive POS Register Toolbar (wraps cleanly on mobile/tablet, single row on desktop) */}
      <div
        data-testid="pos-single-row-toolbar"
        className="sticky top-[56px] lg:static z-20 lg:z-auto bg-white border-b border-[#E4E4E7] px-3 sm:px-6 py-2.5 min-h-12 flex flex-wrap items-center justify-between gap-2 shrink-0"
      >
        {/* Left: Shift Status + Clickable Active Settlement Pill (Bank Account & POS Terminal) */}
        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {activeCashierShift ? (
            <div
              data-testid="active-shift-pill"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#10B981]/[0.08] border border-[#10B981]/30 min-w-0 max-w-full"
            >
              <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
              <span className="text-xs font-semibold text-[#09090B] tabular-nums truncate">
                {t('pos.onShift')}: {activeCashierShift.cashierName} ·{' '}
                <strong dir="ltr" className="font-mono inline-block [unicode-bidi:isolate]">
                  {formatAmount(activeCashierShift.grossSales)}
                </strong>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={openStartShiftModalWithDefaults}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold cursor-pointer shrink-0 max-w-full"
            >
              <span className="w-2 h-2 rounded-full bg-[#E11D48] shrink-0" />
              <span className="truncate">{t('pos.notOnShiftStart')}</span>
            </button>
          )}

          {/* Clickable Active Shift Settlement Pill (Inspect or Switch Bank Account / POS Machine) */}
          <div className="relative min-w-0 max-w-full">
            <button
              type="button"
              data-testid="pos-settlement-pill-btn"
              onClick={() => {
                setIsSettlementPopoverOpen((v) => !v);
                setIsHardwarePopoverOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-medium text-[#09090B] transition cursor-pointer max-w-full sm:max-w-[300px] min-w-0"
              title="Inspect or switch shift Bank Account and POS Machine"
            >
              <Building2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span dir="ltr" className="font-mono text-[11px] font-semibold truncate">
                {settlementPillLabel}
              </span>
              <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>

            {isSettlementPopoverOpen && (
              <div
                data-testid="pos-settlement-popover"
                className="absolute start-0 top-full mt-2 w-80 max-w-[calc(100vw-24px)] bg-white rounded-2xl border border-[#E4E4E7] shadow-xl p-4 space-y-3 z-50"
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#09090B]">Active Shift Payment Setup</div>
                  <button
                    type="button"
                    aria-label="Close settlement popover"
                    onClick={() => setIsSettlementPopoverOpen(false)}
                    className="p-1 text-zinc-400 hover:text-[#09090B] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Transfer Bank Account
                    </label>
                    <select
                      aria-label="Switch shift transfer bank account"
                      value={activeShiftBankAccount?.id || ''}
                      onChange={(e) => {
                        updateActiveShiftSettlement({ bankAccountId: e.target.value });
                        setOverrideTransferBankAccountId('');
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    >
                      {branchActiveBankAccounts.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label} — {b.bankName} ({b.accountNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                      Physical POS Machine
                    </label>
                    <select
                      aria-label="Switch shift physical POS machine"
                      value={activeShiftPosTerminal?.id || ''}
                      onChange={(e) => updateActiveShiftSettlement({ posTerminalId: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="">None / Cash &amp; Transfer Only</option>
                      {branchActivePosTerminals.map((term) => (
                        <option key={term.id} value={term.id}>
                          {term.label} (ID: {term.terminalId})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E4E4E7] flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSettlementPopoverOpen(false);
                      navigateTo('/app/dashboard/settings/hardware', 'hardware_hub');
                    }}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Manage Bank Accounts &amp; POS Machines →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Cloud Pill + Compact Hardware ▾ Popover + Check Shift + End Shift */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
          {/* POS Terminal Live Firestore / Offline Checkout Pill */}
          <div
            data-testid="pos-cloud-status-pill"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
              isOffline || cloudSyncState?.isOnline === false
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : cloudSyncState?.provider === 'indexeddb_local' ||
                  cloudSyncState?.connectionStatus === 'local_cache_only'
                ? 'bg-rose-50 border-rose-300 text-rose-700'
                : 'bg-[#10B981]/10 border-[#10B981]/30 text-emerald-800'
            }`}
          >
            <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
              <span
                className={`absolute inline-flex h-full w-full rounded-full opacity-55 motion-safe:animate-ping [animation-duration:2.8s] ${
                  isOffline || cloudSyncState?.isOnline === false
                    ? 'bg-amber-500'
                    : cloudSyncState?.provider === 'indexeddb_local' ||
                      cloudSyncState?.connectionStatus === 'local_cache_only'
                    ? 'bg-rose-500'
                    : 'bg-[#10B981]'
                }`}
              />
              <span
                className={`relative inline-flex h-1.5 w-1.5 rounded-full motion-safe:animate-pulse [animation-duration:2.8s] ${
                  isOffline || cloudSyncState?.isOnline === false
                    ? 'bg-amber-500'
                    : cloudSyncState?.provider === 'indexeddb_local' ||
                      cloudSyncState?.connectionStatus === 'local_cache_only'
                    ? 'bg-rose-500'
                    : 'bg-[#10B981]'
                }`}
              />
            </span>
            <span>
              {isOffline || cloudSyncState?.isOnline === false
                ? 'OFFLINE CHECKOUT MODE · Catalog Cached'
                : cloudSyncState?.provider === 'indexeddb_local' ||
                  cloudSyncState?.connectionStatus === 'local_cache_only'
                ? 'FIREBASE CONFIG REQUIRED'
                : 'ONLINE · FIRESTORE LIVE'}
            </span>
          </div>

          {/* Compact Hardware Popover with Live Diagnostics */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="pos-hardware-popover-btn"
              onClick={() => {
                setIsHardwarePopoverOpen((v) => !v);
                setIsSettlementPopoverOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
              <Printer className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
              <span>Hardware</span>
              <span className="hidden xl:inline font-mono text-[10px] font-medium text-zinc-500">
                · {printerConfig.paperWidth}{' '}
                {formatPrinterTransportLabel(printerConfig.connectionMode)}
              </span>
              <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
            </button>

            {isHardwarePopoverOpen && (
              <div
                data-testid="pos-hardware-popover"
                className="absolute start-0 sm:start-auto sm:end-0 top-full mt-2 w-72 max-w-[calc(100vw-24px)] bg-white rounded-2xl border border-[#E4E4E7] shadow-xl p-2.5 space-y-1.5 z-50"
              >
                <div className="px-2.5 py-2 rounded-xl bg-[#F7F7F5] space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#09090B]">
                      <Barcode className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>
                        Scanner ({formatScannerModeLabel(scannerConfig.activeMode)})
                      </span>
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#059669]">
                      {scopedHardwareProfile.cashier.f2FocusEnabled ? 'F2 READY' : 'ACTIVE'}
                    </span>
                  </div>
                  {(scopedHardwareProfile.cashier.lastPosScan || universalLastScan) && (
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      Last:{' '}
                      {(scopedHardwareProfile.cashier.lastPosScan || universalLastScan)?.code} ·{' '}
                      {formatHardwareTimestamp(
                        (scopedHardwareProfile.cashier.lastPosScan || universalLastScan)
                          ?.timestamp
                      )}
                    </div>
                  )}
                </div>

                <div className="px-2.5 py-2 rounded-xl bg-[#F7F7F5] space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold text-[#09090B]">
                      <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span dir="ltr">
                        {printerConfig.paperWidth} ·{' '}
                        {formatPrinterTransportLabel(
                          printerConfig.connectionMode,
                          printerConfig.lanIpAddress
                        )}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#059669]">
                      {scopedHardwareProfile.cashier.lastTestPrintAt ? 'TESTED' : 'READY'}
                    </span>
                  </div>
                  {scopedHardwareProfile.cashier.lastTestPrintAt && (
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      Tested: {formatHardwareTimestamp(scopedHardwareProfile.cashier.lastTestPrintAt)}
                    </div>
                  )}
                </div>

                <div className="px-2.5 py-2 rounded-xl bg-[#F7F7F5] flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#09090B]">
                    <Zap className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Cash Drawer (RJ-11)</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-zinc-600">
                    {printerConfig.rj11ViaPrinter
                      ? printerConfig.drawerAutoOpenOnCashSplit
                        ? 'AUTO CASH/SPLIT'
                        : 'MANUAL'
                      : 'OFF'}
                  </span>
                </div>

                {isTerminalReaderConnected && (
                  <div
                    data-testid="pos-tap-to-pay-ready-pill"
                    className="px-2.5 py-2 rounded-xl bg-[#10B981]/10 flex items-center justify-between text-xs"
                  >
                    <span className="inline-flex items-center gap-2 font-semibold text-[#059669]">
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Tap-to-Pay Reader</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold text-[#059669]">READY</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    data-testid="pos-popover-test-print-btn"
                    onClick={async () => {
                      const diag = await printSampleDiagnosticReceipt(printerConfig.paperWidth);
                      updateCashierHardware({
                        lastTestPrintAt: Date.now(),
                        lastTestPrintStatus: `${printerConfig.paperWidth} (${diag.byteBuffer.length}B)`,
                      });
                      setIsHardwarePopoverOpen(false);
                      setBarcodeFeedback(
                        `✓ Test Print Sent (${printerConfig.paperWidth} · ${diag.byteBuffer.length} ESC/POS bytes)`
                      );
                      setTimeout(() => setBarcodeFeedback(null), 3500);
                    }}
                    className="px-2.5 py-2 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-xs font-semibold text-[#09090B] flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>Test Print</span>
                  </button>

                  <button
                    type="button"
                    data-testid="pos-popover-test-drawer-btn"
                    onClick={async () => {
                      setIsHardwarePopoverOpen(false);
                      const res = await kickCashDrawer();
                      updateCashierHardware({
                        lastDrawerTestAt: Date.now(),
                        lastDrawerTestStatus: 'RJ-11 Kick Dispatched',
                      });
                      setBarcodeFeedback(`✓ ${res.message}`);
                      setTimeout(() => setBarcodeFeedback(null), 3500);
                    }}
                    className="px-2.5 py-2 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-xs font-semibold text-[#09090B] flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Pop Drawer</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsHardwarePopoverOpen(false);
                    barcodeInputRef.current?.focus();
                  }}
                  className="w-full px-3 py-1.5 rounded-xl hover:bg-[#F7F7F5] text-left text-xs font-semibold text-[#09090B] flex items-center justify-between transition cursor-pointer"
                >
                  <span>Focus Barcode Scanner</span>
                  <span className="font-mono text-[10px] text-zinc-400">F2</span>
                </button>

                <button
                  type="button"
                  data-testid="pos-popover-open-hardware-setup"
                  onClick={() => {
                    setIsHardwarePopoverOpen(false);
                    if (typeof window !== 'undefined') {
                      window.location.hash = '#printers';
                    }
                    navigateTo('/app/dashboard/settings/hardware', 'hardware_hub');
                  }}
                  className="w-full px-3 py-2 rounded-xl border-t border-[#E4E4E7] hover:bg-[#F7F7F5] text-left text-xs font-semibold text-[#2563EB] flex items-center justify-between transition cursor-pointer"
                >
                  <span>Configure Hardware &amp; Peripherals</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Manual Register Lock Button */}
          <button
            type="button"
            data-testid="pos-lock-register-btn"
            onClick={() => lockPosTerminal('manual_lock')}
            title="Lock POS register with PIN (preserves active cart)"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5 text-[#E11D48] shrink-0" />
            <span>Lock</span>
          </button>

          {/* Shift Controls: Check Shift & End Shift */}
          {activeCashierShift ? (
            <>
              <button
                type="button"
                data-testid="pos-check-shift-btn"
                onClick={() => setIsXReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                <span>{t('pos.checkShift')}</span>
              </button>
              <button
                type="button"
                data-testid="pos-end-shift-btn"
                onClick={() => {
                  setCloseCountedCash('');
                  setCloseNotes('');
                  setCloseShiftError(null);
                  setClosedZReportResult(null);
                  setIsCloseShiftModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow whitespace-nowrap shrink-0"
              >
                <Coins className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>{t('pos.endShift')}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              data-testid="pos-start-shift-btn"
              onClick={openStartShiftModalWithDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>{t('pos.startShift')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Pane Toggle (< lg) */}
      <div className="lg:hidden px-3 sm:px-6 pt-3">
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-full border border-[#E4E4E7]">
          <button
            type="button"
            onClick={() => setMobilePosPane('catalog')}
            className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer min-w-0 ${
              mobilePosPane === 'catalog'
                ? 'bg-[#09090B] text-white'
                : 'text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            <Package className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {t('pos.catalog')} (<span dir="ltr">{filteredProducts.length}</span>)
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePosPane('cart')}
            className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer min-w-0 ${
              mobilePosPane === 'cart'
                ? 'bg-[#2563EB] text-white'
                : 'text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {t('pos.cart')} (<span dir="ltr">{cart.reduce((s, i) => s + i.quantity, 0)}</span>) ·{' '}
              <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                {formatAmount(effectiveTotalDue)}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* TACTILE SPATIAL RESPONSIVE SPLIT WORKSPACE */}
      <div
        data-testid="pos-split-canvas"
        className="flex-1 flex flex-col lg:flex-row min-h-0 w-full max-w-full"
      >
        {/* LEFT PANE: Warm Stone Catalog Grid */}
        <section
          aria-label="POS Product Catalog"
          className={`flex-1 min-w-0 lg:min-h-0 lg:overflow-y-auto p-3 sm:p-6 space-y-4 ${
            cart.length > 0 ? 'pb-24 lg:pb-6' : ''
          } ${
            mobilePosPane === 'cart' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Sticky (desktop) Barcode Scanner & Instant Search Pill + Category Pills */}
          <div className="lg:sticky lg:top-0 z-20 bg-[#F7F7F5]/95 backdrop-blur-md pt-1 pb-2 space-y-2.5">
            <div className="flex flex-col xl:flex-row xl:items-center gap-2 w-full">
              {/* Combined Instant Search Input */}
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-zinc-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search catalog by name, SKU, brand, or variant..."
                  className="w-full min-w-0 ps-10 pe-4 py-2.5 rounded-full bg-white border border-[#E4E4E7] text-xs font-medium text-[#09090B] placeholder:text-zinc-400 focus:border-[#09090B] focus:outline-none shadow-2xs"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full xl:w-auto shrink-0">
                {/* Barcode Laser / Camera Pill */}
                <form
                  onSubmit={handleBarcodeSubmit}
                  className="flex-1 xl:flex-initial min-w-0 flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-full p-1 ps-3 shadow-2xs"
                >
                  <Barcode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <input
                    ref={barcodeInputRef}
                    type="text"
                    dir="ltr"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Scan barcode (F2)..."
                    className="flex-1 min-w-0 w-24 sm:w-36 bg-transparent text-xs font-mono text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Scan
                  </button>
                  {isMobilePhone ? (
                    <button
                      type="button"
                      data-testid="pos-mobile-camera-scan-btn"
                      onClick={() => setIsCameraScannerOpen(true)}
                      aria-label="Scan with Phone Camera"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2563EB]/10 hover:bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                      title="Scan with Phone Camera"
                    >
                      <Camera className="w-3.5 h-3.5 shrink-0" />
                      <span>Scan with Phone Camera</span>
                    </button>
                  ) : (
                    <span
                      data-testid="pos-hid-scanner-ready"
                      className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#10B981]/10 border border-[#10B981]/25 text-[10px] font-mono font-bold text-[#059669] whitespace-nowrap shrink-0"
                      title="Desktop / Tablet mode uses USB or Bluetooth HID barcode scanners"
                    >
                      USB / Bluetooth Scanner Ready (F2)
                    </span>
                  )}
                </form>

                {/* + Sell Gift Card Pill (hidden when rules.giftCards.enabled === false) */}
                {activeBusinessRules.giftCards.enabled && (
                  <button
                    type="button"
                    data-testid="pos-sell-giftcard-btn"
                    onClick={() => {
                      setSellGcError(null);
                      if (!activeBusinessRules.giftCards.allowTopUpReload) {
                        setSellGcMode('new');
                      }
                      setSellGcExpiryDays(activeBusinessRules.giftCards.defaultExpiryDays ?? 0);
                      setIsSellGiftCardModalOpen(true);
                    }}
                    className="px-3.5 py-2.5 rounded-full bg-white hover:bg-[#09090B] hover:text-white border border-[#E4E4E7] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
                  >
                    <Gift className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>+ Sell Gift Card</span>
                  </button>
                )}
              </div>
            </div>

            {barcodeFeedback && (
              <div
                className={`text-xs font-mono font-semibold px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                  barcodeFeedback.startsWith('✓')
                    ? 'bg-[#10B981]/[0.08] text-[#10B981] border-[#10B981]/30'
                    : 'bg-[#E11D48]/[0.08] text-[#E11D48] border-[#E11D48]/30'
                }`}
              >
                <span className="truncate">{barcodeFeedback}</span>
                <span className="text-[10px] opacity-75 shrink-0">SCANNER</span>
              </div>
            )}

            {/* Clean Full-Width Scrollable Deduplicated Category Strip */}
            <div className="relative min-w-0">
              <div
                data-testid="pos-category-strip"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 pe-8"
              >
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer ${
                        isActive
                          ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                          : 'bg-white text-zinc-600 border-[#E4E4E7] hover:text-[#09090B] hover:border-zinc-300'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
              <div className="pointer-events-none absolute inset-y-0 end-0 w-8 bg-gradient-to-l from-[#F7F7F5] to-transparent" />
            </div>
          </div>

          {/* Pure-White Tactile Product Tiles Grid */}
          <div
            data-testid="pos-product-grid"
            className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 min-[1440px]:grid-cols-4 gap-3 sm:gap-4 w-full"
          >
            {filteredProducts.map((prod) => {
              const stockState = getStockBadgeState(prod.stock, prod.reorderLevel);
              const isOutOfStock =
                !activeBusinessRules.posGuardrails.allowNegativeStockSales && prod.stock <= 0;
              const isExpired = isProductExpired(prod.expiryDate);
              const isNearExp = isProductNearExpiry(prod.expiryDate, 60);
              const dualStock = formatDualPackStock(prod.stock, prod);
              const bulkCfg = getEffectiveBulkConfig(prod);
              const activeTilePrice =
                cartPriceTier === 'wholesale' && prod.wholesalePrice && prod.wholesalePrice > 0
                  ? prod.wholesalePrice
                  : prod.price;
              const isSolarOrHardwareItem =
                preferSerialLabel ||
                /solar|inverter|battery|hardware|power tool/i.test(prod.category || '');
              const serialBtnLabel = isSolarOrHardwareItem ? 'Serial Number' : 'IMEI';

              return (
                <div
                  key={prod.id}
                  className={`bg-white rounded-2xl w-full min-w-0 overflow-hidden p-3.5 sm:p-4 border transition-all flex flex-col justify-between gap-3 spatial-card ${
                    isExpired
                      ? 'border-[#E11D48]/40 bg-[#E11D48]/[0.02]'
                      : isOutOfStock
                      ? 'border-[#E4E4E7] opacity-60'
                      : 'border-[#E4E4E7] hover:border-[#09090B]/40'
                  }`}
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span
                        dir="ltr"
                        className="font-mono text-[10px] font-semibold text-zinc-400 uppercase truncate min-w-0 [unicode-bidi:isolate]"
                      >
                        {prod.sku}
                      </span>
                      {isExpired ? (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48] text-white uppercase shrink-0">
                          EXPIRED
                        </span>
                      ) : (
                        <span
                          dir="ltr"
                          title={dualStock.hasBulk ? dualStock.primaryLabel : stockState.label}
                          className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase max-w-[65%] truncate shrink-0 [unicode-bidi:isolate] ${
                            stockState.tone === 'crimson'
                              ? 'bg-[#E11D48]/[0.08] text-[#E11D48] border border-[#E11D48]/25'
                              : 'bg-[#F7F7F5] text-zinc-600 border border-[#E4E4E7]'
                          }`}
                        >
                          {dualStock.hasBulk ? dualStock.primaryLabel : stockState.label}
                        </span>
                      )}
                    </div>

                    <h3
                      title={prod.name}
                      className="text-[13px] font-bold text-[#09090B] tracking-tight line-clamp-1 leading-snug"
                    >
                      {prod.name}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      <span className="text-[10px] text-zinc-500 truncate max-w-full">{prod.category}</span>
                      {prod.requiresSerialTracking && (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/20">
                          {serialBtnLabel.toUpperCase()}
                        </span>
                      )}
                      {bulkCfg.hasBulk && (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#10B981]/[0.08] text-[#09090B] border border-[#10B981]/25">
                          {bulkCfg.bulkUnitLabel} ({bulkCfg.unitsPerBulk})
                        </span>
                      )}
                      {(prod.warrantyMonths || prod.warrantyPeriodMonths) && (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F7F7F5] text-zinc-700 border border-[#E4E4E7]">
                          {prod.warrantyMonths || prod.warrantyPeriodMonths}M WARR
                        </span>
                      )}
                      {isNearExp && !isExpired && (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48]/[0.08] text-[#E11D48] border border-[#E11D48]/20">
                          EXP {getDaysUntilExpiry(prod.expiryDate)}D
                        </span>
                      )}
                    </div>

                    {prod.variantMeta && (
                      <div className="font-mono text-[10px] text-zinc-500 bg-[#F7F7F5] border border-[#E4E4E7] px-2 py-0.5 rounded-md truncate">
                        {prod.variantMeta}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <span
                        dir="ltr"
                        className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums whitespace-nowrap block [unicode-bidi:isolate]"
                      >
                        {formatAmount(activeTilePrice)}
                      </span>
                      {cartPriceTier === 'wholesale' && prod.wholesalePrice && (
                        <span className="font-mono text-[9.5px] font-bold text-[#2563EB] truncate block">
                          Wholesale / {getEffectiveBaseUnitLabel(prod)}
                        </span>
                      )}
                    </div>
                    {isExpired ? (
                      <span className="font-mono text-[10px] font-bold text-[#E11D48] uppercase shrink-0">
                        LOCKED
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleProductAddRequest(prod)}
                        aria-label={`Add ${prod.name} to cart`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3 shrink-0" />
                        <span>{prod.requiresSerialTracking ? serialBtnLabel : 'Add'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Sticky Mobile Bottom Checkout Summary Bar (< lg) */}
        {cart.length > 0 && mobilePosPane === 'catalog' && (
          <div
            data-testid="pos-mobile-sticky-cart-bar"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E4E4E7] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 shadow-lg"
          >
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                {cart.reduce((s, i) => s + i.quantity, 0)} {t('pos.items')}
              </div>
              <div
                dir="ltr"
                className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums truncate [unicode-bidi:isolate]"
              >
                {formatAmount(effectiveTotalDue)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobilePosPane('cart')}
              className="px-4 py-2 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 tactile-btn-shadow"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>View Cart / Checkout →</span>
            </button>
          </div>
        )}

        {/* RIGHT PANE: Fixed-Width Pure-White Checkout Sheet */}
        <aside
          aria-label="POS Checkout Pane"
          data-testid="pos-checkout-pane"
          className={`w-full lg:w-[360px] xl:w-[400px] shrink-0 bg-white lg:border-s border-[#E4E4E7] flex flex-col lg:h-full lg:overflow-hidden min-h-0 min-w-0 ${
            mobilePosPane === 'catalog' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Checkout Pane Header + 1-Click Retail vs. Wholesale Price Switcher */}
          <div className="px-4 py-2 border-b border-[#E4E4E7] space-y-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-bold tracking-tight text-[#09090B]">
                  {t('pos.currentSale')}
                </h2>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] tabular-nums">
                  <span dir="ltr">{cart.reduce((s, i) => s + i.quantity, 0)}</span> {t('pos.items')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={() => setIsParkOrderModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 disabled:opacity-40 border border-[#E4E4E7] text-[#09090B] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  title="Hold / Park Cart"
                >
                  <PauseCircle className="w-3 h-3 text-[#2563EB]" />
                  <span>{t('pos.hold')}</span>
                </button>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCartRequest}
                    className="px-2.5 py-1 rounded-lg bg-[#E11D48]/[0.06] hover:bg-[#E11D48]/15 border border-[#E11D48]/25 text-[#E11D48] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    title="Void active cart (Supervisor PIN)"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{t('pos.void')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* 1-Click Retail vs. Wholesale Price Switcher */}
            <div className="flex items-center justify-between gap-2">
              <div
                data-testid="pos-price-tier-switcher"
                className="inline-flex p-0.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] w-full"
              >
                <button
                  type="button"
                  data-testid="pos-price-tier-retail-btn"
                  onClick={() => setCartPriceTier('retail')}
                  className={`flex-1 py-1 px-2.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    cartPriceTier === 'retail'
                      ? 'bg-[#09090B] text-white shadow-2xs'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {t('pos.retailPrice')}
                </button>
                <button
                  type="button"
                  data-testid="pos-price-tier-wholesale-btn"
                  onClick={() => setCartPriceTier('wholesale')}
                  className={`flex-1 py-1 px-2.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    cartPriceTier === 'wholesale'
                      ? 'bg-[#2563EB] text-white shadow-2xs'
                      : 'text-zinc-600 hover:text-[#09090B]'
                  }`}
                >
                  {t('pos.wholesalePrice')}
                </button>
              </div>
            </div>

            {selectedPosCustomer?.priceTier === 'wholesale' && cartPriceTier === 'wholesale' && (
              <div
                data-testid="pos-wholesale-customer-badge"
                className="px-2.5 py-1 rounded-lg bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] font-mono text-[10px] font-bold flex items-center justify-between"
              >
                <span>● Wholesale Customer Pricing Applied</span>
                <span>{selectedPosCustomer.fullName}</span>
              </div>
            )}
          </div>

          {/* Order Mode (QSR only) + Universal Customer Details for Receipt + Points / Voucher */}
          <div className="px-4 py-2 border-b border-[#E4E4E7] bg-[#F7F7F5]/60 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              {shouldShowQsrOrderTypes(businessVertical) ? (
                <div
                  data-testid="pos-qsr-order-type-switcher"
                  className="inline-flex p-0.5 rounded-lg bg-white border border-[#E4E4E7]"
                >
                  {(
                    [
                      { id: 'retail', label: 'Retail' },
                      { id: 'dine_in', label: 'Dine-In' },
                      { id: 'takeaway', label: 'Takeaway' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setActiveOrderType(mode.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                        activeOrderType === mode.id
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] font-semibold text-zinc-500">Customer &amp; Extras</span>
              )}

              <button
                type="button"
                data-testid="pos-promo-giftcard-btn"
                onClick={() => {
                  setRewardsDrawerTab(
                    activeBusinessRules.giftCards.enabled && giftCardSplitTender.appliedAmount > 0
                      ? 'giftcard'
                      : 'promo'
                  );
                  setIsRewardsDrawerOpen(true);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  activeRewardsBadgeCount > 0
                    ? 'bg-[#10B981]/[0.1] border-[#10B981]/35 text-[#09090B]'
                    : 'bg-white border-[#E4E4E7] text-zinc-700 hover:border-[#09090B] hover:text-[#09090B]'
                }`}
              >
                <Tag className="w-3 h-3 text-[#2563EB]" />
                <span>
                  {activeBusinessRules.giftCards.enabled ? '+ Promo / Gift Card' : '+ Promo'}
                </span>
                {activeRewardsBadgeCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#10B981] text-white font-mono text-[9.5px] font-bold">
                    {activeRewardsBadgeCount}
                  </span>
                )}
              </button>
            </div>

            {/* Active Auto-Promo / Applied Promo / Gift Card / Points Inline Status Chips */}
            {(promoDiscountAmount > 0 ||
              giftCardSplitTender.appliedAmount > 0 ||
              loyaltyDiscountPreview > 0 ||
              activePromoResolution.stackingNotice) && (
              <div
                data-testid="pos-active-rewards-strip"
                className="flex flex-wrap items-center gap-1.5"
              >
                {promoDiscountAmount > 0 && (
                  <span
                    data-testid="pos-auto-promo-chip"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#10B981]/[0.1] border border-[#10B981]/35 text-[#09090B] text-[10.5px] font-semibold"
                  >
                    <Sparkles className="w-3 h-3 text-[#10B981]" />
                    <span className="truncate max-w-[200px]">
                      {activePromoResolution.isAuto ? 'Auto-Promo' : `Promo ${activePromoResolution.promoCodeUsed || ''}`}:{' '}
                      {activePromoResolution.campaignName}
                    </span>
                    <span dir="ltr" className="font-mono font-bold text-[#10B981]">
                      (-{formatAmount(promoDiscountAmount)})
                    </span>
                    <button
                      type="button"
                      aria-label="Remove applied promotion"
                      data-testid="pos-remove-promo-chip-btn"
                      onClick={() => {
                        if (activePromoResolution.promoCodeUsed) {
                          setAppliedPromoCode('');
                          setPromoCodeDraft('');
                          setPromoFeedback(null);
                        } else if (activePromoResolution.autoCampaignId) {
                          setDismissedAutoCampaignIds((prev) => [
                            ...prev,
                            activePromoResolution.autoCampaignId!,
                          ]);
                        }
                      }}
                      className="ml-0.5 text-zinc-500 hover:text-[#E11D48] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {giftCardSplitTender.appliedAmount > 0 && (
                  <span
                    data-testid="pos-applied-giftcard-chip"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#2563EB]/[0.08] border border-[#2563EB]/30 text-[#09090B] text-[10.5px] font-semibold"
                  >
                    <Gift className="w-3 h-3 text-[#2563EB]" />
                    <span className="font-mono">{giftCardCodeInput}</span>
                    <span dir="ltr" className="font-mono font-bold text-[#2563EB]">
                      (-{formatAmount(giftCardSplitTender.appliedAmount)})
                    </span>
                    <button
                      type="button"
                      aria-label="Remove applied gift card"
                      onClick={() => {
                        setGiftCardCodeInput('');
                        setGiftCardLookupDraft('');
                        setGiftCardCustomAmountInput('');
                      }}
                      className="ml-0.5 text-zinc-500 hover:text-[#E11D48] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {loyaltyDiscountPreview > 0 && (
                  <span
                    data-testid="pos-applied-points-chip"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#10B981]/[0.1] border border-[#10B981]/30 text-[#09090B] text-[10.5px] font-semibold"
                  >
                    <Award className="w-3 h-3 text-[#10B981]" />
                    <span>{loyaltyRedemptionEval.validPoints} pts</span>
                    <span dir="ltr" className="font-mono font-bold text-[#10B981]">
                      (-{formatAmount(loyaltyDiscountPreview)})
                    </span>
                    <button
                      type="button"
                      aria-label="Remove loyalty points redemption"
                      onClick={() => {
                        setRedeemLoyaltyPoints(false);
                        setLoyaltyPointsToRedeemInput(0);
                      }}
                      className="ml-0.5 text-zinc-500 hover:text-[#E11D48] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {activePromoResolution.stackingNotice && (
                  <span
                    data-testid="pos-stacking-notice"
                    className="inline-flex items-center px-2 py-0.5 rounded-lg bg-zinc-100 border border-[#E4E4E7] text-zinc-600 text-[10px] font-medium"
                  >
                    {activePromoResolution.stackingNotice}
                  </span>
                )}
              </div>
            )}

            {/* Universal Customer Details for Receipt Bar */}
            {(() => {
              const hasCustomCustomer = isCustomReceiptCustomer(activeReceiptCustomer);
              return (
                <div
                  data-testid="pos-customer-details-bar"
                  className={`rounded-xl border px-3 py-2 transition ${
                    hasCustomCustomer
                      ? 'bg-white border-[#2563EB]/35'
                      : 'bg-white border-[#E4E4E7]'
                  }`}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            hasCustomCustomer
                              ? 'bg-[#2563EB]/[0.1] text-[#2563EB]'
                              : 'bg-[#F7F7F5] text-zinc-500 border border-[#E4E4E7]'
                          }`}
                        >
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 truncate">
                          Receipt Customer:
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid="pos-customer-details-trigger"
                          onClick={() =>
                            isCustomerPanelOpen
                              ? setIsCustomerPanelOpen(false)
                              : openCustomerDetailsPanel()
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{hasCustomCustomer ? 'Edit' : '+ Add Details'}</span>
                        </button>
                        {hasCustomCustomer && (
                          <button
                            type="button"
                            data-testid="pos-customer-reset-btn"
                            onClick={handleResetWalkInCustomer}
                            className="px-2 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-zinc-600 hover:text-[#09090B] text-[11px] font-semibold cursor-pointer transition whitespace-nowrap"
                            title="Reset to Walk-In Customer"
                          >
                            Walk-In
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div
                        data-testid="pos-customer-summary-name"
                        className="text-xs font-bold text-[#09090B] truncate"
                      >
                        {activeReceiptCustomer.fullName}
                      </div>
                      {hasCustomCustomer ? (
                        <div className="text-[10.5px] text-zinc-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {activeReceiptCustomer.phone && (
                            <span className="font-mono text-[#09090B]">
                              {activeReceiptCustomer.phone}
                            </span>
                          )}
                          {activeReceiptCustomer.companyOrTin && (
                            <span className="text-[#2563EB] font-medium truncate max-w-full">
                              {activeReceiptCustomer.companyOrTin}
                            </span>
                          )}
                          {activeReceiptCustomer.receiptNote && (
                            <span className="text-zinc-500 truncate max-w-full">
                              Note: {activeReceiptCustomer.receiptNote}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="text-[10.5px] text-zinc-500 mt-0.5 leading-snug">
                          1-tap walk-in checkout ready, or attach name, TIN, phone &amp; note.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Collapsible Universal Customer Details Form */}
                  {isCustomerPanelOpen && (
                    <form
                      data-testid="pos-customer-details-panel"
                      onSubmit={handleApplyCustomerDetails}
                      className="mt-2.5 pt-2.5 border-t border-[#E4E4E7] space-y-2.5 text-xs"
                    >
                      {/* Fast CRM Directory Search */}
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            data-testid="pos-customer-crm-search"
                            placeholder="Search saved customers by name, phone, or company..."
                            value={customerCrmQuery}
                            onChange={(e) => setCustomerCrmQuery(e.target.value)}
                            className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                          />
                        </div>
                        {customerCrmQuery.trim() && crmMatchesForReceipt.length > 0 && (
                          <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] divide-y divide-[#E4E4E7] max-h-28 overflow-y-auto">
                            {crmMatchesForReceipt.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => {
                                  const details = customerProfileToReceiptDetails(c);
                                  setSelectedPosCustomer(c);
                                  setCustomerDraft({
                                    customerId: c.id,
                                    fullName: details.fullName,
                                    phone: details.phone || '',
                                    email: details.email || '',
                                    companyOrTin: details.companyOrTin || '',
                                    address: details.address || '',
                                    receiptNote: customerDraft.receiptNote,
                                  });
                                  setCustomerCrmQuery('');
                                }}
                                className="w-full px-2.5 py-1.5 text-left hover:bg-white flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="font-semibold text-[#09090B] truncate">
                                  {c.fullName}
                                  {c.priceTier === 'wholesale' ? ' (Wholesale)' : ''}
                                </span>
                                <span className="font-mono text-[10.5px] text-zinc-500 shrink-0">
                                  {c.phoneNumber}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Customer Name
                          </label>
                          <input
                            type="text"
                            data-testid="pos-customer-name-input"
                            placeholder="e.g. Adaeze Nwosu"
                            value={customerDraft.fullName}
                            onChange={(e) =>
                              setCustomerDraft((d) => ({ ...d, fullName: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Phone / WhatsApp
                          </label>
                          <input
                            type="tel"
                            data-testid="pos-customer-phone-input"
                            placeholder="e.g. 08094455667"
                            value={customerDraft.phone}
                            onChange={(e) =>
                              setCustomerDraft((d) => ({ ...d, phone: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Email (Optional)
                          </label>
                          <input
                            type="email"
                            data-testid="pos-customer-email-input"
                            placeholder="name@company.com"
                            value={customerDraft.email}
                            onChange={(e) =>
                              setCustomerDraft((d) => ({ ...d, email: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                            Company Name / TIN (Optional)
                          </label>
                          <input
                            type="text"
                            data-testid="pos-customer-company-input"
                            placeholder="e.g. Apex Ltd · TIN 1094821"
                            value={customerDraft.companyOrTin}
                            onChange={(e) =>
                              setCustomerDraft((d) => ({ ...d, companyOrTin: e.target.value }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                          Billing / Delivery Address (Optional)
                        </label>
                        <input
                          type="text"
                          data-testid="pos-customer-address-input"
                          placeholder="e.g. 12 Admiralty Way, Lekki Phase 1"
                          value={customerDraft.address}
                          onChange={(e) =>
                            setCustomerDraft((d) => ({ ...d, address: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-zinc-500 mb-0.5">
                          Receipt Note (Optional)
                        </label>
                        <input
                          type="text"
                          data-testid="pos-customer-note-input"
                          placeholder="e.g. PO #402, 6-Month Warranty, Picked up by driver"
                          value={customerDraft.receiptNote}
                          onChange={(e) =>
                            setCustomerDraft((d) => ({ ...d, receiptNote: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-[#E4E4E7] rounded-lg bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none"
                        />
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={saveCustomerToCrm}
                              onChange={(e) => setSaveCustomerToCrm(e.target.checked)}
                              className="rounded border-zinc-300 cursor-pointer"
                            />
                            <span>Save to CRM</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 cursor-pointer">
                            <input
                              type="checkbox"
                              data-testid="pos-customer-marketing-consent"
                              checked={customerMarketingConsent}
                              onChange={(e) => setCustomerMarketingConsent(e.target.checked)}
                              className="rounded border-zinc-300 cursor-pointer"
                            />
                            <span>Marketing Permission (SMS / WhatsApp / Email)</span>
                          </label>
                        </div>

                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setIsCustomerPanelOpen(false)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-zinc-600 text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            data-testid="pos-customer-apply-btn"
                            className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Apply to Receipt
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Itemized Cart List */}
          <div
            data-testid="pos-cart-items"
            className="flex-1 min-h-[140px] overflow-y-auto px-4 py-2 divide-y divide-[#E4E4E7]"
          >
            {cart.length === 0 ? (
              <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center space-y-1 py-4">
                <div className="w-9 h-9 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-400 flex items-center justify-center">
                  <ShoppingCart className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-[#09090B]">Register cart is empty</p>
                <p className="text-[11px] text-zinc-500 max-w-[220px]">
                  Scan a barcode or tap any SKU tile on the left to begin a sale.
                </p>
              </div>
            ) : (
              cart.map((item, idx) => {
                const pricing = computeCartItemPricing(item, cartPriceTier);
                const bulkCfg = getEffectiveBulkConfig(item.product);
                const baseUnitLabel = getEffectiveBaseUnitLabel(item.product);
                const isBulkActive = item.unitMode === 'bulk' && bulkCfg.hasBulk;
                const allowDecimal = Boolean(item.product.allowDecimalQty) && !isBulkActive;

                return (
                  <div
                    key={`${item.product.id}-${item.unitMode || 'base'}-${item.serialOrImeiNumber || idx}`}
                    className="py-3 flex flex-col gap-2 text-xs"
                  >
                    {/* Line 1: Product Name + Line Total */}
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#09090B] truncate flex items-center gap-1.5">
                          {isGiftCardCartItem(item) && (
                            <span className="px-1.5 py-0.5 rounded bg-[#2563EB]/10 text-[#2563EB] font-mono text-[9px] font-bold uppercase shrink-0">
                              GIFT CARD
                            </span>
                          )}
                          <span className="truncate" title={item.product.name}>
                            {item.product.name}
                          </span>
                        </div>
                        {item.giftCardSaleMeta?.recipientName && (
                          <div className="font-mono text-[10px] text-zinc-500 truncate mt-0.5">
                            For: {item.giftCardSaleMeta.recipientName}
                          </div>
                        )}
                        {formatDeviceSerialLines(item, preferSerialLabel).map((serialLine, sIdx) => (
                          <span
                            key={sIdx}
                            className="mt-1 mr-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#09090B] text-[#10B981] font-mono text-[9px] font-bold max-w-full truncate"
                          >
                            <Smartphone className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{serialLine}</span>
                          </span>
                        ))}
                      </div>

                      <div
                        dir="ltr"
                        className="font-mono font-bold text-[#09090B] tabular-nums shrink-0 whitespace-nowrap [unicode-bidi:isolate]"
                      >
                        {formatAmount(pricing.lineTotal)}
                      </div>
                    </div>

                    {/* Line 2: Unit Price + Quantity Stepper + Remove */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="font-mono text-[10px] text-zinc-500 tabular-nums flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="whitespace-nowrap">
                          {formatAmount(pricing.unitPrice)} / {pricing.unitDisplayLabel} × {item.quantity}
                        </span>
                        {cartPriceTier === 'wholesale' && item.product.wholesalePrice && (
                          <span className="px-1.5 py-0.2 rounded bg-[#2563EB]/10 text-[#2563EB] font-bold text-[9px]">
                            WHOLESALE
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Tactile - / + Stepper or Decimal Qty Field */}
                        <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.product.name}`}
                            onClick={() => {
                              const step = allowDecimal ? 0.5 : 1;
                              if (item.quantity <= step) {
                                handleRemoveItemRequest(item.product, item.quantity);
                              } else {
                                updateCartQuantity(item.product.id, -step);
                              }
                            }}
                            className="w-6 h-6 rounded-md bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          {allowDecimal ? (
                            <input
                              type="number"
                              step="0.1"
                              min="0.1"
                              data-testid={`pos-cart-decimal-qty-${item.product.sku}`}
                              aria-label={`Decimal quantity for ${item.product.name}`}
                              value={item.quantity}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isFinite(parsed) && parsed > 0) {
                                  setCartItemQuantity(item.product.id, parsed);
                                }
                              }}
                              className="w-12 text-center font-mono font-bold text-[#09090B] bg-white border border-[#E4E4E7] rounded mx-0.5 py-0.5 text-[11px] tabular-nums focus:outline-none focus:border-[#2563EB]"
                            />
                          ) : (
                            <span className="w-7 text-center font-mono font-bold text-[#09090B] tabular-nums">
                              {item.quantity}
                            </span>
                          )}
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.product.name}`}
                            onClick={() => updateCartQuantity(item.product.id, allowDecimal ? 0.5 : 1)}
                            className="w-6 h-6 rounded-md bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <button
                          type="button"
                          aria-label={`Remove ${item.product.name} from cart`}
                          onClick={() => handleRemoveItemRequest(item.product, item.quantity)}
                          title="Remove item"
                          className="w-7 h-7 rounded-lg border border-[#E4E4E7] bg-white hover:bg-[#E11D48]/[0.08] hover:border-[#E11D48]/30 text-zinc-400 hover:text-[#E11D48] flex items-center justify-center cursor-pointer transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Fast 2-Way Pack / Unit Switching Pill inside Cart Row */}
                    {bulkCfg.hasBulk && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div
                          data-testid={`pos-cart-unit-pill-${item.product.sku}`}
                          className="inline-flex p-0.5 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px]"
                        >
                          <button
                            type="button"
                            data-testid={`pos-cart-unit-base-${item.product.sku}`}
                            onClick={() => setCartItemUnitMode(item.product.id, 'base')}
                            className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                              !isBulkActive
                                ? 'bg-[#09090B] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {baseUnitLabel}
                          </button>
                          <button
                            type="button"
                            data-testid={`pos-cart-unit-bulk-${item.product.sku}`}
                            onClick={() => setCartItemUnitMode(item.product.id, 'bulk')}
                            className={`px-2 py-0.5 rounded font-bold transition cursor-pointer ${
                              isBulkActive
                                ? 'bg-[#2563EB] text-white'
                                : 'text-zinc-600 hover:text-[#09090B]'
                            }`}
                          >
                            {bulkCfg.bulkUnitLabel} ({bulkCfg.unitsPerBulk})
                          </button>
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">
                          Deducts {pricing.baseUnitsDeducted}{' '}
                          {pluralizeUnit(baseUnitLabel, pricing.baseUnitsDeducted)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom Totals, Store Credit Banner, Segmented Payment Switcher & Obsidian Complete Sale CTA */}
          <div className="px-4 py-3 border-t border-[#E4E4E7] bg-white space-y-2 shrink-0">
            {/* Instant Store Credit Banner (Cobalt) */}
            {selectedPosCustomer && availableStoreCredit > 0 && (
              <div
                data-testid="pos-store-credit-banner"
                className="px-3 py-2 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/30 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#2563EB]">
                    Store Credit:{' '}
                    <span dir="ltr" className="font-mono">
                      {formatAmount(availableStoreCredit)}
                    </span>
                  </div>
                  {applyStoreCredit && storeCreditDeductionPreview > 0 && (
                    <div className="text-[10px] font-mono text-[#2563EB]">
                      Deducting -{formatAmount(storeCreditDeductionPreview)} at checkout
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  data-testid="pos-apply-store-credit-btn"
                  disabled={cart.length === 0}
                  onClick={() => setApplyStoreCredit((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer shrink-0 ${
                    applyStoreCredit
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-white border border-[#2563EB]/40 text-[#2563EB] hover:bg-[#2563EB]/10'
                  }`}
                >
                  {applyStoreCredit ? 'Applied ✓' : 'Apply Store Credit'}
                </button>
              </div>
            )}

            {/* Crisp JetBrains Mono Totals */}
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-zinc-500">
                <span>{t('pos.subtotal')}</span>
                <span
                  dir="ltr"
                  className="font-semibold text-[#09090B] tabular-nums inline-block [unicode-bidi:isolate]"
                >
                  {formatAmount(cartSubtotal)}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-500">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isVatApplied}
                    onChange={toggleVat}
                    className="rounded cursor-pointer"
                  />
                  <span>
                    {countryProfile.tax.name.toUpperCase()} (<span dir="ltr">{countryProfile.tax.ratePercent}%</span>)
                  </span>
                </label>
                <span
                  dir="ltr"
                  className="font-semibold text-[#09090B] tabular-nums inline-block [unicode-bidi:isolate]"
                >
                  {isVatApplied ? formatAmount(cartVat) : formatAmount(0)}
                </span>
              </div>

              {/* Dynamic Manual Cart Discount Selector (driven by activeBusinessRules.discountsAndCampaigns) */}
              {activeBusinessRules.discountsAndCampaigns.allowManualDiscounts && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-zinc-500">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-600">
                      <ShieldCheck className="w-3 h-3 text-[#2563EB]" />
                      <span>Discount:</span>
                    </span>
                    {cartPriceTier === 'wholesale' &&
                    !activeBusinessRules.discountsAndCampaigns.allowDiscountsOnWholesale ? (
                      <span
                        data-testid="pos-wholesale-discounts-disabled"
                        className="text-[10px] font-sans font-medium text-zinc-400 italic"
                      >
                        Discounts disabled on wholesale pricing
                      </span>
                    ) : (
                      <div className="flex items-center gap-1 flex-wrap justify-end" data-testid="pos-quick-discount-buttons">
                        {activeBusinessRules.discountsAndCampaigns.quickDiscountPresets.map((pct) => {
                          const requiresPinBadge =
                            pct > activeBusinessRules.discountsAndCampaigns.cashierMaxDiscountPercent &&
                            activeBusinessRules.posGuardrails.pinRequiredFor.discountOverCap;
                          return (
                            <button
                              key={pct}
                              type="button"
                              disabled={cart.length === 0}
                              data-testid={`pos-discount-${pct}-btn`}
                              onClick={() => handleApplyManualDiscountPercent(pct)}
                              className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border transition cursor-pointer disabled:opacity-40 ${
                                manualDiscountPercent === pct
                                  ? 'bg-[#09090B] text-white border-[#09090B]'
                                  : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7] hover:text-[#09090B]'
                              }`}
                            >
                              {pct}%{requiresPinBadge ? ' PIN' : ''}
                            </button>
                          );
                        })}
                        {manualDiscountAmount > 0 && (
                          <span className="font-mono text-[11px] font-bold text-[#10B981] ml-1">
                            -{formatAmount(manualDiscountAmount)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  {(combinedDiscountResolution.stackingNotice || combinedDiscountResolution.capApplied) && (
                    <div
                      data-testid="pos-discount-policy-notice"
                      className="text-[10px] font-sans text-[#2563EB] text-right"
                    >
                      {combinedDiscountResolution.capApplied
                        ? `Hard ${activeBusinessRules.discountsAndCampaigns.maxTotalCartDiscountPercent}% cart discount cap applied`
                        : combinedDiscountResolution.stackingNotice}
                    </div>
                  )}
                </div>
              )}

              {promoDiscountAmount > 0 && (
                <div
                  data-testid="pos-total-promo-line"
                  className="flex items-center justify-between text-[#10B981] font-semibold"
                >
                  <span className="truncate max-w-[200px]">
                    PROMO ({activePromoResolution.promoCodeUsed || activePromoResolution.campaignName})
                  </span>
                  <span dir="ltr" className="tabular-nums shrink-0">
                    -{formatAmount(promoDiscountAmount)}
                  </span>
                </div>
              )}

              {loyaltyDiscountPreview > 0 && (
                <div
                  data-testid="pos-total-points-line"
                  className="flex items-center justify-between text-[#10B981] font-semibold"
                >
                  <span>LOYALTY POINTS ({loyaltyRedemptionEval.validPoints} PTS)</span>
                  <span dir="ltr" className="tabular-nums">
                    -{formatAmount(loyaltyDiscountPreview)}
                  </span>
                </div>
              )}

              {storeCreditDeductionPreview > 0 && (
                <div className="flex items-center justify-between text-[#2563EB] font-semibold">
                  <span>STORE CREDIT</span>
                  <span dir="ltr" className="tabular-nums">
                    -{formatAmount(storeCreditDeductionPreview)}
                  </span>
                </div>
              )}

              {giftCardSplitTender.appliedAmount > 0 && (
                <div
                  data-testid="pos-total-giftcard-line"
                  className="flex items-center justify-between text-[#2563EB] font-semibold"
                >
                  <span>GIFT CARD ({giftCardCodeInput})</span>
                  <span dir="ltr" className="tabular-nums">
                    -{formatAmount(giftCardSplitTender.appliedAmount)}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-[#E4E4E7] flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase text-[#09090B]">
                  {giftCardSplitTender.appliedAmount > 0 ? 'Remaining to Pay' : t('pos.totalDue')}
                </span>
                <span
                  dir="ltr"
                  data-testid="pos-cart-total"
                  className="text-2xl font-extrabold text-[#09090B] tabular-nums tracking-tight inline-block [unicode-bidi:isolate]"
                >
                  {formatAmount(effectiveTotalDue)}
                </span>
              </div>
            </div>

            {/* Pharmacy Mode ONLY: Collapsible Attendant Prescription (Rx) Entry */}
            {shouldShowPharmacyRx(businessVertical) && (
            <div className="rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/70 overflow-hidden">
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                {activePrescription ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      data-testid="rx-attached-badge"
                      className="px-2 py-0.5 rounded-md bg-[#2563EB]/[0.1] border border-[#2563EB]/30 text-[#2563EB] font-mono text-[10px] font-bold uppercase truncate"
                    >
                      [ RX ATTACHED: {activePrescription.patientName.toUpperCase()} ]
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="toggle-pharmacy-rx-btn"
                    onClick={() => {
                      setRxForm((prev) => ({
                        ...prev,
                        dispensingPharmacist:
                          prev.dispensingPharmacist ||
                          activeShiftSession?.cashierName ||
                          currentUser?.name ||
                          'Blessing Okon',
                      }));
                      setRxPanelOpen((v) => !v);
                    }}
                    className="w-full text-left flex items-center justify-between gap-2 text-xs font-semibold text-[#09090B] hover:text-[#2563EB] transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>+ Add Pharmacy Prescription (Rx)</span>
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {rxPanelOpen ? 'HIDE' : 'OPTIONAL'}
                    </span>
                  </button>
                )}

                {activePrescription && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setRxForm({
                          patientName: activePrescription.patientName,
                          rxReference: activePrescription.rxReference || '',
                          prescribingDoctor: activePrescription.prescribingDoctor || '',
                          dispensingPharmacist: activePrescription.dispensingPharmacist,
                          dosageInstructions: activePrescription.dosageInstructions,
                          attachedItemSkus: activePrescription.attachedItemSkus || [],
                        });
                        setRxPanelOpen((v) => !v);
                      }}
                      className="font-mono text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      EDIT
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePrescription(null);
                        setRxPanelOpen(false);
                      }}
                      className="font-mono text-[10px] font-bold text-[#E11D48] hover:underline cursor-pointer"
                    >
                      CLEAR
                    </button>
                  </div>
                )}
              </div>

              {rxPanelOpen && (
                <form
                  onSubmit={handleSavePrescription}
                  className="p-3 border-t border-[#E4E4E7] bg-white space-y-2.5 text-xs"
                >
                  {rxError && (
                    <div className="p-2 rounded-lg bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]">
                      {rxError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="rx-patient-name"
                        className="block text-[10px] font-semibold text-zinc-600 mb-0.5"
                      >
                        Patient Name *
                      </label>
                      <input
                        id="rx-patient-name"
                        type="text"
                        required
                        value={rxForm.patientName}
                        onChange={(e) => setRxForm({ ...rxForm, patientName: e.target.value })}
                        placeholder="e.g. Adaeze Nwosu"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-xs text-[#09090B]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rx-reference"
                        className="block text-[10px] font-semibold text-zinc-600 mb-0.5"
                      >
                        Rx Reference (Optional)
                      </label>
                      <input
                        id="rx-reference"
                        type="text"
                        value={rxForm.rxReference}
                        onChange={(e) => setRxForm({ ...rxForm, rxReference: e.target.value })}
                        placeholder="RX-2026-104"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-mono text-xs uppercase text-[#09090B]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="rx-doctor"
                        className="block text-[10px] font-semibold text-zinc-600 mb-0.5"
                      >
                        Prescribing Doctor / Clinic
                      </label>
                      <input
                        id="rx-doctor"
                        type="text"
                        value={rxForm.prescribingDoctor}
                        onChange={(e) =>
                          setRxForm({ ...rxForm, prescribingDoctor: e.target.value })
                        }
                        placeholder="Dr. Tunde Bakare"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-xs text-[#09090B]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rx-pharmacist"
                        className="block text-[10px] font-semibold text-zinc-600 mb-0.5"
                      >
                        Dispensing Pharmacist *
                      </label>
                      <input
                        id="rx-pharmacist"
                        type="text"
                        required
                        value={rxForm.dispensingPharmacist}
                        onChange={(e) =>
                          setRxForm({ ...rxForm, dispensingPharmacist: e.target.value })
                        }
                        placeholder="Pharm. Blessing Okon"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-xs text-[#09090B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="rx-dosage"
                      className="block text-[10px] font-semibold text-zinc-600 mb-0.5"
                    >
                      Dosage &amp; Usage Instructions *
                    </label>
                    <textarea
                      id="rx-dosage"
                      rows={2}
                      required
                      value={rxForm.dosageInstructions}
                      onChange={(e) =>
                        setRxForm({ ...rxForm, dosageInstructions: e.target.value })
                      }
                      placeholder="Take 2 tablets twice daily after meals for 5 days."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-xs text-[#09090B]"
                    />
                  </div>

                  {cart.length > 0 && (
                    <div className="space-y-1">
                      <span className="block text-[10px] font-mono uppercase text-zinc-500">
                        QUICK-ATTACH TO MEDICATIONS IN CART (OPTIONAL):
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {cart.map((cItem) => {
                          const selected = rxForm.attachedItemSkus.includes(cItem.product.name);
                          return (
                            <button
                              key={cItem.product.id}
                              type="button"
                              onClick={() => {
                                setRxForm((prev) => ({
                                  ...prev,
                                  attachedItemSkus: selected
                                    ? prev.attachedItemSkus.filter((n) => n !== cItem.product.name)
                                    : [...prev.attachedItemSkus, cItem.product.name],
                                }));
                              }}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] border cursor-pointer ${
                                selected
                                  ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                  : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7]'
                              }`}
                            >
                              {selected ? '✓ ' : '+ '}
                              {cItem.product.name.slice(0, 22)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setRxPanelOpen(false)}
                      className="px-2.5 py-1 rounded-lg border border-[#E4E4E7] text-zinc-600 text-[11px] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      data-testid="save-pharmacy-rx-btn"
                      className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Attach Rx to Receipt
                    </button>
                  </div>
                </form>
              )}
            </div>
            )}

            {/* Segmented Payment Switcher: Cash | Transfer | Card / POS | Split Pay | Part-Payment / Credit */}
            <div
              role="radiogroup"
              aria-label="Payment method"
              className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]"
            >
              {(
                [
                  { id: 'cash', label: 'Cash', span: 'col-span-2' },
                  { id: 'bank_transfer', label: 'Transfer', span: 'col-span-2' },
                  {
                    id: 'moniepoint_pos',
                    label: isTerminalReaderConnected ? 'Tap / Card' : 'Card / POS',
                    span: 'col-span-2',
                  },
                  { id: 'split', label: 'Split Pay', span: 'col-span-3' },
                  { id: 'part_payment_credit', label: 'Part-Pay / Credit', span: 'col-span-3' },
                ] as const
              ).map((method) => {
                const active = segmentedPayment === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    role="radio"
                    data-testid={`pos-payment-method-${method.id}`}
                    aria-checked={active}
                    onClick={() => {
                      setSegmentedPayment(method.id);
                      setPartPaymentError(null);
                    }}
                    className={`${method.span} py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-2xs'
                        : 'text-zinc-600 hover:text-[#09090B]'
                    }`}
                  >
                    {method.label}
                  </button>
                );
              })}
            </div>

            {/* Part-Payment / Credit Inline Panel */}
            {segmentedPayment === 'part_payment_credit' && (
              <div
                data-testid="pos-part-payment-panel"
                className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase text-[#09090B]">
                    PART-PAYMENT / CREDIT CHECKOUT
                  </span>
                  <span className="font-mono text-[10px] font-bold text-[#2563EB]">
                    Total Bill: {formatAmount(cartTotal)}
                  </span>
                </div>

                {/* Inline Customer Name & Phone if Walk-In */}
                {(activeReceiptCustomer.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME ||
                  !activeReceiptCustomer.phone) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      data-testid="pos-part-payment-customer-name"
                      placeholder="Customer Name *"
                      value={
                        activeReceiptCustomer.fullName === DEFAULT_WALK_IN_CUSTOMER_NAME
                          ? ''
                          : activeReceiptCustomer.fullName
                      }
                      onChange={(e) =>
                        setActiveReceiptCustomer({
                          ...activeReceiptCustomer,
                          fullName: e.target.value || DEFAULT_WALK_IN_CUSTOMER_NAME,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs text-[#09090B]"
                    />
                    <input
                      type="tel"
                      data-testid="pos-part-payment-customer-phone"
                      placeholder="Phone / WhatsApp *"
                      value={activeReceiptCustomer.phone || ''}
                      onChange={(e) =>
                        setActiveReceiptCustomer({
                          ...activeReceiptCustomer,
                          phone: e.target.value,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs text-[#09090B]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-zinc-600 mb-0.5">
                      Amount Paid Today
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={cartTotal}
                      data-testid="pos-part-payment-amount-input"
                      value={amountPaidTodayInput}
                      onChange={(e) => {
                        setAmountPaidTodayInput(e.target.value);
                        setPartPaymentError(null);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-zinc-600 mb-0.5">
                      Deposit Method
                    </label>
                    <select
                      data-testid="pos-part-payment-deposit-method"
                      value={depositPaymentMethod}
                      onChange={(e) =>
                        setDepositPaymentMethod(
                          e.target.value as 'cash' | 'bank_transfer' | 'moniepoint_pos'
                        )
                      }
                      className="w-full px-2 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-xs font-semibold text-[#09090B]"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Transfer</option>
                      <option value="moniepoint_pos">Card / POS</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-zinc-600 mb-0.5">
                      Balance Due Date
                    </label>
                    <input
                      type="date"
                      data-testid="pos-part-payment-due-date"
                      value={balanceDueDateInput}
                      onChange={(e) => setBalanceDueDateInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-[11px] text-[#09090B]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-[#E4E4E7] font-mono text-[11px]">
                  <span className="text-zinc-600">
                    Existing Owed: <strong>{formatAmount(creditLimitEval.currentOwed)}</strong>
                    {(creditLimitEval.creditLimit ?? 0) > 0
                      ? ` / Limit: ${formatAmount(creditLimitEval.creditLimit ?? 0)}`
                      : ''}
                  </span>
                  <span className="font-bold text-[#E11D48]">
                    New Balance: {formatAmount(creditLimitEval.newBalanceFromSale)}
                  </span>
                </div>

                {/* Credit Limit Guardrail Warning Banner */}
                {creditLimitEval.isExceeded && (
                  <div
                    data-testid="pos-credit-limit-exceeded-banner"
                    className="p-2.5 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[11px]">
                      <span>{creditLimitEval.warningMessage}</span>
                    </div>
                    {!creditLimitEval.canProceedWithoutOverride && !creditManagerApproved && (
                      <button
                        type="button"
                        data-testid="pos-credit-limit-override-btn"
                        onClick={() =>
                          setManagerPinPrompt({
                            open: true,
                            actionType: 'credit_limit_override',
                            actionTitle: 'Manager Approval: Credit Limit Override',
                            actionDetails: `${creditLimitEval.warningMessage} Total exposure: ${formatAmount(
                              creditLimitEval.projectedTotalOwed
                            )}.`,
                            onApproved: () => {
                              setCreditManagerApproved(true);
                              setPartPaymentError(null);
                            },
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#E11D48] text-white text-[10.5px] font-bold cursor-pointer"
                      >
                        Enter 4-Digit Manager PIN
                      </button>
                    )}
                    {(creditLimitEval.canProceedWithoutOverride || creditManagerApproved) && (
                      <div className="text-[10px] font-mono font-bold text-[#10B981]">
                        ✓ Owner / Manager Credit Override Active
                      </div>
                    )}
                  </div>
                )}

                {partPaymentError && (
                  <div className="p-2 rounded-lg bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]">
                    {partPaymentError}
                  </div>
                )}
              </div>
            )}

            {/* Checkout Payment Confirmation Strip (Transfer Bank Account or Physical POS Terminal) */}
            {segmentedPayment === 'bank_transfer' && (
              <div
                data-testid="pos-transfer-confirmation-strip"
                className="px-3 py-2 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="min-w-0 truncate text-[#09090B]">
                    <span className="font-semibold text-zinc-500">Pay To: </span>
                    {effectiveTransferBankAccount ? (
                      <span dir="ltr" className="font-mono font-semibold text-[#09090B]">
                        {effectiveTransferBankAccount.bankName} · {effectiveTransferBankAccount.accountNumber}{' '}
                        <span className="font-sans font-normal text-zinc-600">
                          ({effectiveTransferBankAccount.accountName})
                        </span>
                      </span>
                    ) : (
                      <span className="text-zinc-500">No bank account configured</span>
                    )}
                  </div>
                  {branchActiveBankAccounts.length > 1 && (
                    <button
                      type="button"
                      data-testid="pos-change-transfer-bank-btn"
                      onClick={() => setShowTransferBankPicker((v) => !v)}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                    >
                      {showTransferBankPicker ? 'Done' : 'Change'}
                    </button>
                  )}
                </div>

                {showTransferBankPicker && branchActiveBankAccounts.length > 1 && (
                  <select
                    aria-label="Choose transfer bank account for this sale"
                    value={effectiveTransferBankAccount?.id || ''}
                    onChange={(e) => {
                      setOverrideTransferBankAccountId(e.target.value);
                      setShowTransferBankPicker(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-[11px] font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                  >
                    {branchActiveBankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label} — {b.bankName} ({b.accountNumber})
                      </option>
                    ))}
                  </select>
                )}

                <input
                  type="text"
                  data-testid="pos-transfer-ref-input"
                  value={transferRefNote}
                  onChange={(e) => setTransferRefNote(e.target.value)}
                  placeholder="Optional Sender / Ref Note (e.g. Chidi GTBank)"
                  className="w-full px-2.5 py-1 rounded-lg border border-[#E4E4E7] bg-white text-[11px] text-[#09090B] placeholder:text-zinc-400 focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            {segmentedPayment === 'moniepoint_pos' && (
              <div
                data-testid="pos-card-terminal-confirmation-strip"
                className="px-3 py-2 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 truncate text-[#09090B]">
                  <span className="font-semibold text-zinc-500">Terminal: </span>
                  {activeShiftPosTerminal ? (
                    <span dir="ltr" className="font-mono font-semibold text-[#09090B]">
                      {activeShiftPosTerminal.label} (ID: {activeShiftPosTerminal.terminalId})
                    </span>
                  ) : (
                    <span className="text-zinc-500">No physical POS machine assigned</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsSettlementPopoverOpen(true)}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>
            )}

            {/* High-Ticket Customer Requirement Alert */}
            {highTicketCustomerError && (
              <div
                data-testid="pos-high-ticket-customer-error"
                className="px-3 py-2 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[11px] font-semibold text-[#E11D48]"
              >
                {highTicketCustomerError}
              </div>
            )}

            {/* Primary Obsidian Complete Sale CTA + Secondary Save as Quote (Proforma) CTA */}
            <div className="space-y-1.5">
              <button
                type="button"
                data-testid="pos-complete-sale-btn"
                disabled={
                  cart.length === 0 ||
                  (!isFullyCoveredByGiftCard &&
                    segmentedPayment === 'part_payment_credit' &&
                    creditLimitEval.isExceeded &&
                    !creditLimitEval.canProceedWithoutOverride &&
                    !creditManagerApproved)
                }
                onClick={() => handleCompletePosSale()}
                className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer tactile-btn-shadow ${
                  isFullyCoveredByGiftCard
                    ? 'bg-[#10B981] hover:bg-emerald-600 text-white'
                    : 'bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white'
                }`}
              >
                <CheckCircle className={`w-4 h-4 ${isFullyCoveredByGiftCard ? 'text-white' : 'text-[#10B981]'}`} />
                <span>
                  {isFullyCoveredByGiftCard
                    ? `Complete Sale (Paid by Gift Card) ${isRtl ? '←' : '→'}`
                    : segmentedPayment === 'part_payment_credit'
                    ? `${t('pos.completeCreditSale')} ${isRtl ? '←' : '→'}`
                    : segmentedPayment === 'moniepoint_pos' && isTerminalReaderConnected && effectiveTotalDue > 0
                    ? `Charge Card / Tap-to-Pay ${isRtl ? '←' : '→'}`
                    : `${t('pos.completeSale')} ${isRtl ? '←' : '→'}`}
                </span>
              </button>

              <button
                type="button"
                data-testid="pos-save-as-quote-btn"
                disabled={cart.length === 0}
                onClick={handleOpenSaveQuoteModal}
                className="w-full py-1.5 px-4 rounded-xl bg-white hover:bg-[#F7F7F5] disabled:opacity-40 border border-[#E4E4E7] text-[#09090B] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{t('pos.saveAsQuote')}</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setActivePaymentMethod('cash')}
                className="hover:text-[#09090B] disabled:opacity-40 cursor-pointer"
              >
                {t('pos.cashChangeCalc')}
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setActivePaymentMethod('bank_transfer')}
                className="hover:text-[#2563EB] disabled:opacity-40 cursor-pointer"
              >
                Transfer Details {isRtl ? '←' : '→'}
              </button>
            </div>

            {lastMultichannelNotification && (
              <div className="p-2.5 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-[11px] font-mono font-semibold text-[#10B981]">
                ✓ {lastMultichannelNotification.summaryText}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Save Cart as Quote (Proforma Invoice) Mini-Modal */}
      {isQuoteModalOpen && (
        <div
          data-testid="pos-save-quote-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
                  PROFORMA INVOICE / QUOTE
                </span>
                <h3 className="text-base font-bold text-[#09090B] mt-1">
                  Save Cart as Formal Quote
                </h3>
                <p className="text-xs text-zinc-500">
                  Locks pricing without deducting stock until converted to a sale.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuoteModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!savedQuoteResult ? (
              <form onSubmit={handleSaveQuoteSubmit} className="space-y-3.5 text-xs">
                {quoteError && (
                  <div className="p-2.5 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] font-semibold">
                    {quoteError}
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Customer / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    data-testid="quote-customer-name-input"
                    value={quoteCustomerNameInput}
                    onChange={(e) => {
                      setQuoteCustomerNameInput(e.target.value);
                      setQuoteError(null);
                    }}
                    placeholder="e.g. Lekki Gardens Estate Phase 4"
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none text-xs font-semibold text-[#09090B]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">
                      Phone / WhatsApp (Optional)
                    </label>
                    <input
                      type="tel"
                      data-testid="quote-customer-phone-input"
                      value={quoteCustomerPhoneInput}
                      onChange={(e) => setQuoteCustomerPhoneInput(e.target.value)}
                      placeholder="e.g. 08031234567"
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs text-[#09090B]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">
                      Company / TIN (Optional)
                    </label>
                    <input
                      type="text"
                      data-testid="quote-customer-tin-input"
                      value={quoteCustomerTinInput}
                      onChange={(e) => setQuoteCustomerTinInput(e.target.value)}
                      placeholder="TIN-20948102"
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] text-xs text-[#09090B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Valid For
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {([7, 14, 30] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        data-testid={`quote-valid-days-${days}`}
                        onClick={() => setQuoteValidDays(days)}
                        className={`py-2 px-3 rounded-xl font-mono text-xs font-bold border cursor-pointer transition ${
                          quoteValidDays === days
                            ? 'bg-[#09090B] text-white border-[#09090B]'
                            : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7] hover:bg-white'
                        }`}
                      >
                        {days} Days
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Delivery / Installation Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    data-testid="quote-notes-input"
                    value={quoteNotes}
                    onChange={(e) => setQuoteNotes(e.target.value)}
                    placeholder="e.g. Includes roof mounting rails, commissioning & 24-month inverter warranty."
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#09090B] focus:outline-none text-xs text-[#09090B]"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between font-mono text-xs">
                  <span className="text-zinc-600">
                    {cart.length} item(s) • {cartPriceTier.toUpperCase()} TIER
                  </span>
                  <strong className="text-sm text-[#09090B]">{formatAmount(cartTotal)}</strong>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => setIsQuoteModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-600 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    data-testid="confirm-save-quote-btn"
                    className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold cursor-pointer"
                  >
                    Save Quote (No Stock Deducted)
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4 text-xs" data-testid="saved-quote-actions-panel">
                <div className="p-3.5 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/30 space-y-1">
                  <div className="font-mono text-xs font-bold text-[#10B981]">
                    ✓ QUOTE SAVED: {savedQuoteResult.quoteNo}
                  </div>
                  <div className="text-zinc-700">
                    Customer: <strong>{savedQuoteResult.customerDetails.fullName}</strong> • Valid
                    until <strong>{savedQuoteResult.validUntil}</strong>
                  </div>
                  <div className="font-mono font-bold text-sm text-[#09090B]">
                    Total: {formatAmount(savedQuoteResult.total)}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="download-quote-pdf-btn"
                    onClick={() => {
                      downloadQuotePdf({
                        storeName: currentTenant?.businessName || 'MbiteOS Retail & Distribution',
                        branchName: activeBranch.name,
                        branchAddress: activeBranch.address,
                        branchPhone: activeBranch.phone,
                        tinNumber: activeBusiness.taxRegistrationNumber,
                        taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
                        taxLabel: savedQuoteResult.taxLabel || activeBusiness.taxLabel || activeGlobalCountry.taxLabel,
                        taxMode: savedQuoteResult.taxMode || activeBusiness.taxMode,
                        paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
                        dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
                        currency: savedQuoteResult.currencyCode || activeCurrencyCode,
                        receiptLanguage,
                        uiLanguage,
                        quote: savedQuoteResult,
                        bankName:
                          activeShiftSession?.assignedBankName ||
                          registeredBankAccounts[0]?.bankName ||
                          'Primary Bank Account',
                        bankAccountNumber:
                          activeShiftSession?.assignedBankAccountNumber ||
                          registeredBankAccounts[0]?.accountNumber ||
                          '',
                        bankAccountName: currentTenant?.businessName || activeBusiness.name,
                      });
                    }}
                    className="py-2.5 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Download Quote PDF ↓</span>
                  </button>

                  <a
                    data-testid="send-quote-whatsapp-link"
                    href={buildQuoteWhatsAppUrl(
                      savedQuoteResult,
                      currentTenant?.businessName || 'MbiteOS Retail & Distribution',
                      {
                        bankName:
                          activeShiftSession?.assignedBankName ||
                          registeredBankAccounts[0]?.bankName ||
                          'Primary Bank Account',
                        accountNumber:
                          activeShiftSession?.assignedBankAccountNumber ||
                          registeredBankAccounts[0]?.accountNumber ||
                          '',
                        accountName: currentTenant?.businessName || activeBusiness.name,
                      }
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Send Quote on WhatsApp</span>
                  </a>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuoteModalOpen(false);
                      navigateTo('/pos/sales-shifts', 'shifts_hub');
                    }}
                    className="text-[#2563EB] font-bold hover:underline cursor-pointer"
                  >
                    View in Sales &amp; Reports ➔ Quotes
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsQuoteModalOpen(false)}
                    className="px-4 py-1.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mandatory 15-Digit IMEI / Serial Number Capture Modal */}
      {serialModalProduct && (
        <div className="fixed inset-0 z-50 bg-[#09090B]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] flex items-center justify-center shrink-0">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                    ANTI-SWAP SERIAL GUARDRAIL
                  </span>
                  <h3 className="text-sm font-bold text-[#09090B] mt-1">
                    {preferSerialLabel
                      ? 'Mandatory Serial Number Capture'
                      : 'Mandatory IMEI / Serial Capture'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSerialModalProduct(null)}
                className="p-1 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-xs space-y-1">
              <div className="font-bold text-[#09090B]">{serialModalProduct.name}</div>
              <div className="font-mono text-[11px] text-zinc-500">
                SKU: {serialModalProduct.sku} · {formatAmount(serialModalProduct.price)}
                {serialModalProduct.warrantyMonths
                  ? ` · Warranty: ${serialModalProduct.warrantyMonths} Months`
                  : ''}
              </div>
            </div>

            {serialError && (
              <div className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48]">
                {serialError}
              </div>
            )}

            <form onSubmit={handleConfirmSerialCapture} className="space-y-3 text-xs">
              {/* Pick from Available Tracked Units in Stock */}
              {serialModalProduct.deviceUnits &&
                serialModalProduct.deviceUnits.filter((u) => u.status === 'available').length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block font-mono text-[10px] font-bold uppercase text-zinc-500">
                      SELECT AVAILABLE UNIT IN STOCK (
                      {serialModalProduct.deviceUnits.filter((u) => u.status === 'available').length})
                    </span>
                    <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                      {serialModalProduct.deviceUnits
                        .filter((u) => u.status === 'available')
                        .map((unit) => {
                          const label = [
                            unit.imei
                              ? `${preferSerialLabel ? 'Serial Number' : 'IMEI'}: ${unit.imei}`
                              : null,
                            unit.serialNumber
                              ? `${preferSerialLabel ? 'Serial Number' : 'S/N'}: ${unit.serialNumber}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' | ');
                          const isSelected =
                            (unit.imei && serialInput === unit.imei) ||
                            (!unit.imei && unit.serialNumber && serialInput === unit.serialNumber);
                          return (
                            <button
                              key={unit.id}
                              type="button"
                              onClick={() => {
                                setSerialInput(unit.imei || unit.serialNumber || '');
                                setSerialNumberExtraInput(
                                  unit.imei && unit.serialNumber ? unit.serialNumber : ''
                                );
                                setSerialError(null);
                              }}
                              className={`w-full px-3 py-2 rounded-xl border text-left font-mono text-[11px] flex items-center justify-between cursor-pointer transition ${
                                isSelected
                                  ? 'border-[#2563EB] bg-[#2563EB]/[0.08] text-[#09090B] font-bold'
                                  : 'border-[#E4E4E7] bg-[#F7F7F5] hover:bg-white text-zinc-800'
                              }`}
                            >
                              <span>{label}</span>
                              <span className="text-[9px] uppercase text-[#10B981] font-bold">
                                AVAILABLE
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                  <label className="font-semibold text-zinc-700">
                    {preferSerialLabel
                      ? 'Serial Number (Scan or Type) *'
                      : 'IMEI / Serial Number (Scan or Type) *'}
                  </label>
                  <div className="flex items-center gap-2">
                    {isMobilePhone ? (
                      <button
                        type="button"
                        onClick={() => setIsImeiCameraScannerOpen(true)}
                        className="px-2 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Camera className="w-3 h-3" />
                        <span>Camera</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-mono font-semibold text-[#059669]">
                        USB / Bluetooth Scanner Ready (F2)
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const randomImei = `35892010${Math.floor(1000000 + Math.random() * 9000000)}`;
                        triggerSimulatedScan(randomImei, 'hid_wedge');
                      }}
                      className="text-[11px] font-mono font-semibold text-[#2563EB] underline cursor-pointer"
                    >
                      Simulate Scan
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  autoFocus
                  required
                  value={serialInput}
                  onChange={(e) => {
                    setSerialInput(e.target.value);
                    setSerialError(null);
                  }}
                  placeholder={preferSerialLabel ? 'e.g. FLC-5K-2026-88101' : 'e.g. 358920104829104'}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-sm font-bold text-[#09090B] tracking-wider"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  {preferSerialLabel
                    ? 'Secondary Serial / Batch Tag (Optional)'
                    : 'Device Serial Number / S/N (Optional)'}
                </label>
                <input
                  type="text"
                  value={serialNumberExtraInput}
                  onChange={(e) => setSerialNumberExtraInput(e.target.value)}
                  placeholder="e.g. F2LZN981Q6L"
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs uppercase text-[#09090B]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setSerialModalProduct(null)}
                  className="px-4 py-2 rounded-xl bg-[#F7F7F5] text-zinc-700 border border-[#E4E4E7] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-imei-bind-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>{preferSerialLabel ? 'Bind Serial Number & Add' : 'Bind IMEI & Add'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Compact Tactile OS Complete Payment Modal (Cash / Transfer / Card POS / Split) */}
      {activePaymentMethod && (
        <CheckoutModal
          items={cart as any}
          subtotal={cartSubtotal}
          vatAmount={cartVat}
          totalAmount={effectiveTotalDue}
          isVatApplied={isVatApplied}
          activeMethod={activePaymentMethod as any}
          cashierName={activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon'}
          activeBankAccount={effectiveTransferBankAccount || undefined}
          branchBankAccounts={branchActiveBankAccounts}
          activePosTerminal={activeShiftPosTerminal || undefined}
          branchPosTerminals={branchActivePosTerminals}
          isTerminalReaderConnected={isTerminalReaderConnected}
          initialTransferRef={transferRefNote}
          onLaunchTapToPay={() => setIsStripeModalOpen(true)}
          onOpenBankSettings={() => navigateTo('/app/dashboard/settings/bank-accounts', 'bank_accounts')}
          onClose={() => setActivePaymentMethod(null)}
          onConfirmPayment={async (payload) => {
            if (payload.method === 'split' && payload.orderFallback) {
              completeCheckout(payload.orderFallback as any);
              resetRewardsAndCheckoutState();
              setHighTicketCustomerError(null);
            } else if (payload.method !== 'split') {
              await finalizePosCheckoutNow({
                overrideMethod: payload.method,
                reconciliationMetaOverride: payload.reconciliationMeta,
                ageVerifiedOverride: ageVerifiedAudit,
              });
            }
            setActivePaymentMethod(null);
          }}
        />
      )}

      {/* Camera Barcode Scanners (Mobile Phones Only) */}
      {isMobilePhone && (
        <>
          <CameraBarcodeScannerModal
            isOpen={isCameraScannerOpen}
            onClose={() => setIsCameraScannerOpen(false)}
            onScan={(code) => {
              recordExternalScan(code, 'camera', true);
              processBarcodeScan(code, 'Camera');
            }}
            continuousMode={continuousScanMode}
            onToggleContinuous={(enabled) => setContinuousScanMode(enabled)}
            sampleProducts={products}
            title="Scan Barcode or QR Code"
            mode="product"
          />

          <CameraBarcodeScannerModal
            isOpen={isImeiCameraScannerOpen}
            onClose={() => setIsImeiCameraScannerOpen(false)}
            onScan={(code) => {
              setSerialInput(code);
              recordExternalScan(code, 'camera', true);
              const now = Date.now();
              updateCashierHardware({
                lastPosScan: {
                  code,
                  symbology: detectBarcodeSymbology(code),
                  timestamp: now,
                  modeLabel: 'Camera',
                },
              });
              if (serialModalProduct) {
                const check = validateSerialOrImei(code);
                if (check.valid) {
                  addToCart(serialModalProduct, 'single', check.normalized);
                  setBarcodeFeedback(
                    `✓ Camera IMEI Bound: ${serialModalProduct.name} [IMEI/SN: ${check.normalized}]`
                  );
                  setTimeout(() => setBarcodeFeedback(null), 3500);
                  setSerialModalProduct(null);
                  setSerialInput('');
                  setSerialError(null);
                }
              }
              setIsImeiCameraScannerOpen(false);
            }}
            continuousMode={false}
            title="Scan Barcode or QR Code"
            mode="imei"
          />
        </>
      )}

      {/* Start Shift Modal (One Simple Question) */}
      {isShiftInitModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start Shift"
          className="fixed inset-0 z-50 bg-[#09090B]/45 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E4E4E7] space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#09090B]">{t('pos.startShift')}</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  {currentUser?.name || 'Blessing Okon'} · {activeBranch.name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Start Shift modal"
                onClick={() => setIsShiftInitModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label
                htmlFor="opening-float-input"
                className="block text-sm font-semibold text-[#09090B]"
              >
                How much starting cash is in your drawer?
              </label>
              <input
                id="opening-float-input"
                type="number"
                min={0}
                max={2000000}
                value={shiftFloatInput}
                onChange={(e) => setShiftFloatInput(e.target.value)}
                className="w-full font-mono text-2xl font-bold px-4 py-3 border border-[#E4E4E7] bg-[#F7F7F5] rounded-xl focus:bg-white focus:outline-none focus:border-[#09090B] tabular-nums"
              />
              <div className="grid grid-cols-4 gap-2 text-xs">
                {['5000', '10000', '15000', '25000'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setShiftFloatInput(preset)}
                    className={`py-2 px-2 rounded-lg border font-mono font-semibold transition cursor-pointer ${
                      shiftFloatInput === preset
                        ? 'border-[#09090B] bg-[#09090B] text-white'
                        : 'border-[#E4E4E7] bg-[#F7F7F5] text-zinc-700 hover:bg-zinc-200/70'
                    }`}
                  >
                    {formatAmount(Number(preset))}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-[#E4E4E7]">
              <div>
                <label
                  htmlFor="start-shift-cashier-select"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Cashier / Operator on Shift
                </label>
                <select
                  id="start-shift-cashier-select"
                  data-testid="start-shift-cashier-select"
                  value={startShiftCashierId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setStartShiftCashierId(nextId);
                    const nextStaff = staffMembers.find((s) => s.id === nextId);
                    if (nextStaff) {
                      const nextDefaults = resolveCashierDefaultSettlement({
                        staffMember: nextStaff,
                        branchId: activeBranchId,
                        bankAccounts,
                        posTerminals,
                      });
                      setStartShiftBankAccountId(nextDefaults.bankAccount?.id || '');
                      setStartShiftPosTerminalId(nextDefaults.posTerminal?.id || '');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                >
                  {eligiblePosCashiers.length === 0 ? (
                    <option value={currentUser?.id || 'stf-1'}>
                      {currentUser?.name || 'Blessing Okon'}
                    </option>
                  ) : (
                    eligiblePosCashiers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {s.jobTitle || s.role}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="start-shift-bank-select"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Transfer Bank Account for This Shift
                </label>
                <select
                  id="start-shift-bank-select"
                  data-testid="start-shift-bank-select"
                  value={startShiftBankAccountId || resolvedDefaultSettlement.bankAccount?.id || ''}
                  onChange={(e) => setStartShiftBankAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                >
                  {branchActiveBankAccounts.length === 0 ? (
                    <option value="">Default Store Bank Account</option>
                  ) : (
                    branchActiveBankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label} — {b.bankName} ({b.accountNumber})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="start-shift-pos-select"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  Physical POS Machine for This Shift
                </label>
                <select
                  id="start-shift-pos-select"
                  data-testid="start-shift-pos-select"
                  value={startShiftPosTerminalId}
                  onChange={(e) => setStartShiftPosTerminalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-white text-xs font-medium text-[#09090B] focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">None / Cash &amp; Transfer Only</option>
                  {branchActivePosTerminals.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.label} ({term.provider} · ID: {term.terminalId})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setIsShiftInitModalOpen(false)}
                className="px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:bg-[#F7F7F5] rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-start-shift-btn"
                onClick={() => {
                  const floatAmount = Math.max(0, Number(shiftFloatInput) || 0);
                  const chosenBankId =
                    startShiftBankAccountId || resolvedDefaultSettlement.bankAccount?.id;
                  const chosenPosId = startShiftPosTerminalId || undefined;
                  const selectedStaff = staffMembers.find((s) => s.id === startShiftCashierId);
                  const resolvedCashierId =
                    selectedStaff?.id || currentUser?.id || 'stf-1';
                  const resolvedCashierName =
                    selectedStaff?.name || currentUser?.name || 'Blessing Okon';
                  openCashierShift(floatAmount, 'Checkout Counter #01', {
                    bankAccountId: chosenBankId,
                    posTerminalId: chosenPosId,
                    cashierId: resolvedCashierId,
                    cashierName: resolvedCashierName,
                  });
                  startCashierShift({
                    startingFloat: floatAmount,
                    counterName: 'Checkout Counter #01',
                    cashierId: resolvedCashierId,
                    cashierName: resolvedCashierName,
                    assignedBankAccountId: chosenBankId,
                  });
                  setIsShiftInitModalOpen(false);
                }}
                className="px-5 py-2.5 text-xs font-bold bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl transition cursor-pointer tactile-btn-shadow"
              >
                Start My Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Check Shift Total Modal (Plain-English Live Summary) */}
      {isXReportModalOpen && activeCashierShift && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Check Shift Total"
          className="fixed inset-0 z-50 bg-[#09090B]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsXReportModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="p-6 border-b border-[#E4E4E7] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#09090B]">Check Shift Total</h3>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                    <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                    On Shift Now
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {activeCashierShift.cashierName} · {activeCashierShift.registerName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Check Shift modal"
                onClick={() => setIsXReportModalOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="text-zinc-500 font-medium">Total Sold So Far</div>
                  <div className="font-mono text-xl font-extrabold text-[#09090B] tabular-nums mt-1">
                    {formatAmount(activeCashierShift.grossSales)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {activeCashierShift.transactionCount} sales •{' '}
                    {activeCashierShift.unitsSoldCount} items
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="text-zinc-500 font-medium">Expected Cash in Drawer</div>
                  <div className="font-mono text-xl font-extrabold text-[#09090B] tabular-nums mt-1">
                    {formatAmount(activeCashierShift.expectedCashTotal)}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Starting Cash {formatAmount(activeCashierShift.openingFloat)} + Cash{' '}
                    {formatAmount(activeCashierShift.totalsByPayment.cash)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E4E4E7] divide-y divide-[#E4E4E7]">
                <div className="px-4 py-2.5 bg-[#F7F7F5] font-semibold text-zinc-600">
                  How Customers Paid This Shift
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-zinc-600">Cash</span>
                  <strong className="font-mono text-[#09090B] tabular-nums">
                    {formatAmount(activeCashierShift.totalsByPayment.cash)}
                  </strong>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-zinc-600">Bank Transfer</span>
                  <strong className="font-mono text-[#2563EB] tabular-nums">
                    {formatAmount(activeCashierShift.totalsByPayment.bankTransfer)}
                  </strong>
                </div>
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-zinc-600">Card / POS</span>
                  <strong className="font-mono text-[#09090B] tabular-nums">
                    {formatAmount(activeCashierShift.totalsByPayment.cardPos)}
                  </strong>
                </div>
                {activeCashierShift.refundsVoidsTotal > 0 && (
                  <div className="px-4 py-2.5 flex justify-between">
                    <span className="text-zinc-600">Refunds &amp; Cancelled Sales</span>
                    <strong className="font-mono text-[#E11D48] tabular-nums">
                      -{formatAmount(activeCashierShift.refundsVoidsTotal)}
                    </strong>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-[#09090B]">
                  Items Sold So Far ({liveShiftItemsSold.length})
                </div>
                {liveShiftItemsSold.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-center text-zinc-500">
                    No items sold yet in this shift.
                  </div>
                ) : (
                  <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                        <tr>
                          <th className="py-2 px-3">Item Name</th>
                          <th className="py-2 px-2 text-right">Qty</th>
                          <th className="py-2 px-3 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E4E7]">
                        {liveShiftItemsSold.map((item) => (
                          <tr key={item.sku}>
                            <td className="py-2 px-3 font-medium text-[#09090B]">
                              {item.productName}
                            </td>
                            <td className="py-2 px-2 text-right font-mono tabular-nums">
                              {item.qtySold}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                              {formatAmount(item.totalRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-[#E4E4E7] bg-[#F7F7F5] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  exportShiftZReportPdf({
                    storeName: currentTenant.businessName,
                    shift: activeCashierShift,
                    items: liveShiftItemsSold,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E4E4E7] hover:bg-zinc-50 text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Shift Summary</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsXReportModalOpen(false);
                  setCloseCountedCash('');
                  setCloseNotes('');
                  setCloseShiftError(null);
                  setClosedZReportResult(null);
                  setIsCloseShiftModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer tactile-btn-shadow"
              >
                <span>{t('pos.endShiftCountCash')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* End Shift & Count Cash Modal (3 Simple Steps on One Small Card) */}
      {isCloseShiftModalOpen && (activeCashierShift || closedZReportResult) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="End Shift and Count Cash"
          className="fixed inset-0 z-50 bg-[#09090B]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsCloseShiftModalOpen(false);
              setClosedZReportResult(null);
            }
          }}
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E4E4E7] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-[#E4E4E7] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#09090B]">
                  {closedZReportResult ? t('pos.shiftEnded') : t('pos.endShiftCountCash')}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {closedZReportResult
                    ? `${closedZReportResult.cashierName} · ${closedZReportResult.transactionCount} sales`
                    : `${activeCashierShift?.cashierName} · Count Cash in Drawer`}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close End Shift modal"
                onClick={() => {
                  setIsCloseShiftModalOpen(false);
                  setClosedZReportResult(null);
                }}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!closedZReportResult && activeCashierShift ? (
              /* STEP 1 & 2: COUNT PHYSICAL CASH -> CHECK & END SHIFT */
              <div className="p-6 space-y-5 text-xs">
                <p className="text-sm text-zinc-700 leading-relaxed">
                  Count the physical cash in your drawer and type the total below.
                </p>

                <div>
                  <label
                    htmlFor="blind-cash-count-input"
                    className="block text-xs font-semibold text-zinc-600 mb-1.5"
                  >
                    Cash Counted in Drawer ({currencySymbol})
                  </label>
                  <input
                    id="blind-cash-count-input"
                    type="number"
                    min={0}
                    autoFocus
                    placeholder="0"
                    value={closeCountedCash}
                    onChange={(e) => {
                      setCloseCountedCash(e.target.value);
                      if (closeShiftError) setCloseShiftError(null);
                    }}
                    className="w-full font-mono text-2xl font-bold px-4 py-3 border border-[#E4E4E7] bg-[#F7F7F5] rounded-xl focus:bg-white focus:border-[#09090B] focus:outline-none tabular-nums"
                  />
                  {closeShiftError && (
                    <p className="mt-1.5 text-xs font-semibold text-[#E11D48]">
                      {closeShiftError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="shift-closing-notes-input"
                    className="block text-xs font-semibold text-zinc-600 mb-1.5"
                  >
                    Note (Optional)
                  </label>
                  <input
                    id="shift-closing-notes-input"
                    type="text"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    placeholder="e.g. All POS slips saved in drawer"
                    className="w-full px-3.5 py-2.5 border border-[#E4E4E7] bg-[#F7F7F5] rounded-xl focus:bg-white focus:outline-none text-xs"
                  />
                </div>

                {(vaultHealth.pendingOutboxCount > 0 || offlineQueue.length > 0) && (
                  <div className="p-3.5 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/25 space-y-2">
                    <div className="font-semibold text-[#E11D48]">
                      {Math.max(vaultHealth.pendingOutboxCount, offlineQueue.length)} offline sale(s)
                      waiting to sync
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await syncOfflineQueueWithNibss();
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#10B981] text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync Offline Sales Now</span>
                    </button>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCloseShiftModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl text-zinc-600 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (closeCountedCash.trim() === '' || Number(closeCountedCash) < 0) {
                        setCloseShiftError('Please type the cash amount you counted in the drawer.');
                        return;
                      }
                      const counted = Number(closeCountedCash);
                      const locked = closeCashierShiftBlind(
                        counted,
                        closeNotes.trim() || undefined
                      );
                      endCashierShift(counted, closeNotes);
                      if (locked?.closedShift) {
                        setClosedZReportResult(locked.closedShift);
                      } else {
                        setIsCloseShiftModalOpen(false);
                      }
                    }}
                    className="px-5 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold cursor-pointer tactile-btn-shadow"
                  >
                    {t('pos.checkAndEndShift')}
                  </button>
                </div>
              </div>
            ) : closedZReportResult ? (
              /* STEP 3: PLAIN-ENGLISH RESULT CARD */
              <div className="p-6 space-y-5 text-sm">
                {(() => {
                  const variance = closedZReportResult.cashVariance ?? 0;
                  const isBalanced = variance === 0;
                  const isOver = variance > 0;
                  return (
                    <div
                      data-testid="z-report-variance-badge"
                      className={`p-5 rounded-2xl border space-y-3 ${
                        isBalanced
                          ? 'bg-[#10B981]/[0.08] border-[#10B981]/30'
                          : isOver
                          ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/30'
                          : 'bg-[#E11D48]/[0.08] border-[#E11D48]/30'
                      }`}
                    >
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between text-zinc-600">
                          <span>Expected Cash</span>
                          <strong className="font-mono text-[#09090B] tabular-nums">
                            {formatAmount(closedZReportResult.expectedCashTotal)}
                          </strong>
                        </div>
                        <div className="flex justify-between text-zinc-600">
                          <span>You Counted</span>
                          <strong className="font-mono text-[#09090B] tabular-nums">
                            {formatAmount(closedZReportResult.declaredCashCount ?? 0)}
                          </strong>
                        </div>
                      </div>

                      <div
                        className={`pt-3 border-t border-current/15 font-bold text-base ${
                          isBalanced
                            ? 'text-[#10B981]'
                            : isOver
                            ? 'text-[#2563EB]'
                            : 'text-[#E11D48]'
                        }`}
                      >
                        Result:{' '}
                        {isBalanced
                          ? '✓ Cash Matched Perfectly'
                          : isOver
                          ? `Extra ${formatAmount(variance)}`
                          : `Short by ${formatAmount(Math.abs(variance))}`}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex flex-col gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      exportShiftZReportPdf({
                        storeName: currentTenant.businessName,
                        shift: closedZReportResult,
                        items: liveShiftItemsSold,
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold flex items-center justify-center gap-2 cursor-pointer tactile-btn-shadow"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Shift Summary</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCloseShiftModalOpen(false);
                        setClosedZReportResult(null);
                      }}
                      className="py-2.5 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-[#09090B] font-semibold cursor-pointer"
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCloseShiftModalOpen(false);
                        setClosedZReportResult(null);
                        setIsShiftInitModalOpen(true);
                      }}
                      className="py-2.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#2563EB] font-semibold cursor-pointer"
                    >
                      Start New Shift
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Slide-Over Offline Outbox Inspector Drawer */}
      <OfflineOutboxDrawer
        isOpen={isOutboxDrawerOpen}
        onClose={() => setIsOutboxDrawerOpen(false)}
        isOffline={isOffline}
        outboxRecords={outboxRecords}
        vaultHealth={vaultHealth}
        activeShiftSession={activeShiftSession}
        onSyncNow={async () => {
          await syncOfflineQueueWithNibss();
        }}
        onRefreshSnapshot={async () => {
          await offlineSyncEngine.snapshotBranchVaultState({
            branchId: activeBranchId,
            products,
            shiftSession: activeShiftSession,
            registeredBankAccounts,
            customers,
          });
        }}
        onExportBackup={(fmt) => exportOfflineBackup(activeShiftSession, fmt)}
        onReprintReceipt={(ord) => {
          setReceiptModalOrder(ord);
          printOrderReceipt(ord);
        }}
      />

      {/* Active Shift Logout Warning Prompt */}
      {isLogoutPromptOpen && (
        <div className="fixed inset-0 z-50 bg-[#09090B]/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E4E4E7] space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-[#2563EB] flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#09090B]">Your Shift Is Still Open</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Count your cash (Starting Cash:{' '}
                  <strong>{formatAmount(activeShiftSession?.startingFloat || 0)}</strong>) before
                  signing out.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => {
                  setIsLogoutPromptOpen(false);
                  setCloseCountedCash('');
                  setCloseNotes('');
                  setCloseShiftError(null);
                  setClosedZReportResult(null);
                  setIsCloseShiftModalOpen(true);
                }}
                className="flex-1 px-4 py-2.5 text-xs font-bold bg-[#09090B] text-white rounded-xl cursor-pointer"
              >
                End Shift First
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLogoutPromptOpen(false);
                  logout();
                }}
                className="px-4 py-2.5 text-xs font-bold text-[#E11D48] bg-[#E11D48]/[0.08] border border-[#E11D48]/25 rounded-xl cursor-pointer"
              >
                Sign Out Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Park Order Modal & Parked Orders Slide-Over Drawer */}
      <ParkOrderModal
        isOpen={isParkOrderModalOpen}
        onClose={() => setIsParkOrderModalOpen(false)}
        redeemLoyaltyPoints={redeemLoyaltyPoints}
        giftCardCode={giftCardCodeInput}
      />
      <ParkedOrdersDrawer />

      {/* Age-Restricted Item Verification Pop-Up */}
      <AgeVerificationModal
        open={isAgeModalOpen}
        minAgeRequired={cartAgeRestriction.minAgeRequired}
        restrictedProducts={cartAgeRestriction.restrictedProducts}
        onConfirmAge={() => {
          const audit: AgeVerificationAudit = {
            minAge: cartAgeRestriction.minAgeRequired,
            verifiedBy: activeShiftSession?.cashierName || currentUser?.name || 'Cashier',
            verifiedAt: new Date().toISOString(),
          };
          setAgeVerifiedAudit(audit);
          setIsAgeModalOpen(false);
          handleCompletePosSale(audit);
        }}
        onRemoveRestrictedItems={() => {
          cartAgeRestriction.restrictedProducts.forEach((p) => removeFromCart(p.id));
          setIsAgeModalOpen(false);
        }}
        onCancel={() => setIsAgeModalOpen(false)}
      />

      {/* Stripe Terminal / Tap-to-Pay Checkout Modal */}
      <StripeTerminalCheckoutModal
        open={isStripeModalOpen}
        amount={effectiveTotalDue}
        currencyCode={activeCurrencyCode}
        config={activeBranchTerminalConfig}
        description={`${activeBusiness?.name || 'MbiteOS'} POS Sale (${cart.length} item${cart.length === 1 ? '' : 's'})`}
        onApproved={(cardMeta) => {
          setIsStripeModalOpen(false);
          finalizePosCheckoutNow({
            cardPaymentMeta: cardMeta,
            overrideMethod: 'stripe_card',
            ageVerifiedOverride: ageVerifiedAudit,
          });
        }}
        onCancel={() => setIsStripeModalOpen(false)}
      />

      {/* 4-Digit Manager Override PIN Modal */}
      {managerPinPrompt && (
        <ManagerOverrideModal
          open={managerPinPrompt.open}
          actionType={managerPinPrompt.actionType}
          actionTitle={managerPinPrompt.actionTitle}
          actionDetails={managerPinPrompt.actionDetails}
          onApproved={() => {
            const cb = managerPinPrompt.onApproved;
            setManagerPinPrompt(null);
            cb();
          }}
          onCancel={() => setManagerPinPrompt(null)}
        />
      )}

      {/* Compact + Promo / Gift Card / Loyalty Points 3-Tab Drawer Modal */}
      {isRewardsDrawerOpen && (
        <div
          data-testid="pos-rewards-drawer-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between bg-[#F7F7F5]">
              <div>
                <h3 className="text-sm font-bold text-[#09090B]">
                  Promos, Gift Cards &amp; Loyalty Points
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Apply active campaigns, split-tender gift cards, or customer rewards to this sale.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close promotions and gift card drawer"
                onClick={() => setIsRewardsDrawerOpen(false)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-[#09090B] hover:bg-zinc-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Dynamic Tabs (hides Gift Card / Points cleanly when disabled by Business Rules) */}
            <div className="px-5 pt-3 pb-2 border-b border-[#E4E4E7] bg-white">
              {(() => {
                const visibleTabs = [
                  { id: 'promo' as const, label: 'Promo Code' },
                  ...(activeBusinessRules.giftCards.enabled
                    ? [{ id: 'giftcard' as const, label: 'Gift Card' }]
                    : []),
                  ...(activeBusinessRules.loyalty.enabled
                    ? [{ id: 'points' as const, label: 'Points' }]
                    : []),
                  { id: 'fx' as const, label: 'FX Quote' },
                ];
                return (
                  <div
                    className={`grid gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] ${
                      visibleTabs.length === 4
                        ? 'grid-cols-4'
                        : visibleTabs.length === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-2'
                    }`}
                  >
                    {visibleTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`pos-rewards-tab-${tab.id}`}
                        onClick={() => setRewardsDrawerTab(tab.id)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                          rewardsDrawerTab === tab.id
                            ? 'bg-[#09090B] text-white'
                            : 'text-zinc-600 hover:text-[#09090B]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* TAB 1: PROMO CODE & ACTIVE CAMPAIGNS */}
              {rewardsDrawerTab === 'promo' && (
                <div className="space-y-4">
                  <form onSubmit={handleApplyPromoCodeSubmit} className="space-y-2">
                    <label className="block text-[11px] font-semibold text-zinc-700">
                      Enter Promo / Coupon Code
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        data-testid="pos-promo-code-input"
                        placeholder="e.g. SAVE10 or DRINK3"
                        value={promoCodeDraft}
                        onChange={(e) => {
                          setPromoCodeDraft(e.target.value.toUpperCase());
                          setPromoFeedback(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-mono text-xs uppercase text-[#09090B]"
                      />
                      <button
                        type="submit"
                        data-testid="pos-apply-promo-btn"
                        className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                  </form>

                  {promoFeedback && (
                    <div
                      data-testid="pos-promo-feedback"
                      className={`px-3 py-2 rounded-xl border text-[11.5px] font-semibold ${
                        promoFeedback.kind === 'error'
                          ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/30 text-[#E11D48]'
                          : promoFeedback.kind === 'info'
                          ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/30 text-[#2563EB]'
                          : 'bg-[#10B981]/[0.1] border-[#10B981]/30 text-[#09090B]'
                      }`}
                    >
                      {promoFeedback.message}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider font-mono">
                      Active Campaigns ({loyaltyCampaigns.filter((c) => c.status === 'active').length})
                    </div>
                    {loyaltyCampaigns.filter((c) => c.status === 'active').length === 0 ? (
                      <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-500">
                        No active campaigns for {activeBusiness?.name || 'this business'}. Create one in Customers &amp; Loyalty.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {loyaltyCampaigns
                          .filter((c) => c.status === 'active')
                          .map((camp) => {
                            const isSelectedCode =
                              camp.code && appliedPromoCode.toUpperCase() === camp.code.toUpperCase();
                            const isAutoActive =
                              activePromoResolution.isAuto && activePromoResolution.campaignId === camp.id;
                            return (
                              <div
                                key={camp.id}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                                  isSelectedCode || isAutoActive
                                    ? 'bg-[#10B981]/[0.06] border-[#10B981]/40'
                                    : 'bg-[#F7F7F5] border-[#E4E4E7]'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#09090B] flex items-center gap-1.5 flex-wrap">
                                    <span>{camp.campaignName}</span>
                                    {camp.autoApply && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] font-mono text-[9.5px] font-bold">
                                        AUTO
                                      </span>
                                    )}
                                    {camp.code && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#09090B] text-white font-mono text-[9.5px] font-bold">
                                        {camp.code}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 mt-0.5">
                                    {camp.type === 'bogo_buy_x_get_y'
                                      ? `Buy ${camp.buyQty || 2} Get ${camp.getFreeQty || 1} Free`
                                      : camp.type === 'fixed_amount' || camp.type === 'min_spend_discount'
                                      ? `${formatAmount(camp.discountValue || camp.rewardValue)} off${
                                          camp.minSpendAmount ? ` on min spend ${formatAmount(camp.minSpendAmount)}` : ''
                                        }`
                                      : `${camp.discountValue || camp.rewardValue}% off`}
                                    {camp.targetScope === 'category' && camp.targetIds?.length
                                      ? ` · ${camp.targetIds.join(', ')}`
                                      : ''}
                                  </div>
                                </div>
                                {camp.code ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPromoCodeDraft(camp.code || '');
                                      const check = evaluatePromoCodeForCart({
                                        code: camp.code || '',
                                        campaigns: loyaltyCampaigns,
                                        cart,
                                        customer: selectedPosCustomer,
                                        activeAutoPromo: bestAutoPromo,
                                        currencyCode: activeCurrencyCode,
                                      });
                                      if (!check.ok || !check.evaluation) {
                                        setPromoFeedback({
                                          kind: 'error',
                                          message: check.error || 'Cart does not qualify for this promo yet.',
                                        });
                                        return;
                                      }
                                      setAppliedPromoCode(camp.code || '');
                                      setPromoFeedback({
                                        kind: check.stackingWarning ? 'info' : 'success',
                                        message: check.stackingWarning
                                          ? 'Best discount applied — cannot stack.'
                                          : `Applied ${camp.code} (-${formatAmount(check.evaluation.discountAmount)}).`,
                                      });
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#09090B] text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                                  >
                                    {isSelectedCode ? 'Applied ✓' : 'Use Code'}
                                  </button>
                                ) : (
                                  <span className="text-[10.5px] font-mono font-bold text-[#10B981] shrink-0">
                                    {isAutoActive ? 'Active ✓' : 'Auto'}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: REDEEM GIFT CARD / VOUCHER (SPLIT TENDER) */}
              {rewardsDrawerTab === 'giftcard' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-zinc-700">
                      Enter or Scan Gift Card / Voucher Code
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        data-testid="pos-giftcard-code-input"
                        placeholder="e.g. GIFT-EKO-25K"
                        value={giftCardLookupDraft}
                        onChange={(e) => {
                          setGiftCardLookupDraft(e.target.value.toUpperCase());
                          setGiftCardLookupError(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-mono text-xs uppercase text-[#09090B]"
                      />
                      <button
                        type="button"
                        data-testid="pos-apply-giftcard-btn"
                        onClick={() => handleApplyGiftCardLookup()}
                        className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
                      >
                        Apply to Sale
                      </button>
                    </div>
                  </div>

                  {giftCardLookupError && (
                    <div className="px-3 py-2 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] font-semibold">
                      {giftCardLookupError}
                    </div>
                  )}

                  {/* Live Balance Preview & Split-Tender Editable Amount */}
                  {(draftGiftCardEval?.valid && draftGiftCardEval.card) ||
                  (appliedGiftCardEval?.valid && appliedGiftCardEval.card) ? (() => {
                    const previewCard = (appliedGiftCardEval?.valid ? appliedGiftCardEval.card : draftGiftCardEval?.card)!;
                    const maxUsable = Math.min(previewCard.currentBalance, totalBeforeGiftCard);
                    return (
                      <div
                        data-testid="pos-giftcard-balance-card"
                        className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#2563EB]/30 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-bold text-[#09090B] text-xs">
                              {previewCard.code}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {previewCard.recipientName || 'Store Gift Card'} · Active Balance
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono text-sm font-extrabold text-[#10B981]">
                              {formatAmount(previewCard.currentBalance)}
                            </div>
                            <div className="text-[10px] text-zinc-500">Available</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E4E4E7]">
                          <div>
                            <label className="block text-[10px] font-semibold text-zinc-600 mb-0.5">
                              Amount to Redeem (Max {formatAmount(maxUsable)})
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={maxUsable}
                              disabled={!activeBusinessRules.giftCards.allowPartialRedemption}
                              data-testid="pos-giftcard-redeem-amount-input"
                              placeholder={String(maxUsable)}
                              value={
                                activeBusinessRules.giftCards.allowPartialRedemption
                                  ? giftCardCustomAmountInput
                                  : String(maxUsable)
                              }
                              onChange={(e) => setGiftCardCustomAmountInput(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#09090B] disabled:opacity-60"
                            />
                            {!activeBusinessRules.giftCards.allowPartialRedemption && (
                              <div className="text-[9.5px] text-zinc-500 mt-0.5">
                                Full applicable balance required by policy
                              </div>
                            )}
                          </div>
                          <div className="flex flex-col justify-end text-right font-mono">
                            <span className="text-[10px] text-zinc-500">Remaining Bill After Card</span>
                            <span className="text-sm font-extrabold text-[#09090B]">
                              {formatAmount(giftCardSplitTender.remainingToPay)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })() : null}

                  {/* Quick-Pick Active Gift Cards for Current Business */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider font-mono">
                      Active Cards in {activeBusiness?.name || 'This Business'}
                    </div>
                    {giftCards.filter((g) => getNormalizedGiftCardStatus(g) === 'active').length === 0 ? (
                      <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-500">
                        No active gift cards found for this business. Use "+ Sell Gift Card" to issue one.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {giftCards
                          .filter((g) => getNormalizedGiftCardStatus(g) === 'active')
                          .slice(0, 6)
                          .map((gc) => (
                            <button
                              key={gc.id}
                              type="button"
                              data-testid={`pos-quick-giftcard-${gc.code}`}
                              onClick={() => handleApplyGiftCardLookup(gc.code)}
                              className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                                giftCardCodeInput === gc.code
                                  ? 'bg-[#2563EB]/[0.08] border-[#2563EB]'
                                  : 'bg-white border-[#E4E4E7] hover:border-[#09090B]'
                              }`}
                            >
                              <div className="font-mono text-[11px] font-bold text-[#09090B] truncate">
                                {gc.code}
                              </div>
                              <div className="flex items-center justify-between text-[10.5px] mt-0.5">
                                <span className="text-zinc-500 truncate">
                                  {gc.recipientName || 'Store Voucher'}
                                </span>
                                <span className="font-mono font-bold text-[#10B981]">
                                  {formatAmount(gc.currentBalance)}
                                </span>
                              </div>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: REDEEM CUSTOMER LOYALTY POINTS */}
              {rewardsDrawerTab === 'points' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block text-[11px] font-semibold text-zinc-700">
                      Attach Customer for Loyalty Points
                    </label>
                    <select
                      aria-label="Select loyalty customer"
                      data-testid="pos-loyalty-customer-select"
                      value={selectedPosCustomer?.id || ''}
                      onChange={(e) => {
                        const found = customers.find((c) => c.id === e.target.value) || null;
                        setSelectedPosCustomer(found);
                        if (found) {
                          setActiveReceiptCustomer({
                            ...customerProfileToReceiptDetails(found),
                            receiptNote: activeReceiptCustomer.receiptNote,
                          });
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B]"
                    >
                      <option value="">Walk-In Customer (No Loyalty Profile)</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName} · {c.phoneNumber} ({c.loyaltyPointsBalance} pts)
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Quick tag by phone number..."
                        value={customerPhoneSearch}
                        onChange={(e) => setCustomerPhoneSearch(e.target.value)}
                        className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-[#E4E4E7] rounded-lg bg-[#F7F7F5]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!customerPhoneSearch.trim()) return;
                          const tagged = await registerOrLookupCustomer({
                            fullName: `VIP (${customerPhoneSearch.slice(-4)})`,
                            phoneNumber: customerPhoneSearch.trim(),
                          });
                          setActiveReceiptCustomer(customerProfileToReceiptDetails(tagged));
                          setCustomerPhoneSearch('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#09090B] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Tag
                      </button>
                    </div>
                  </div>

                  {!activeLoyaltyConfig.enabled ? (
                    <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                      Loyalty points are currently disabled for {activeBusiness?.name}. Enable them in Customers &amp; Loyalty → Loyalty Rules.
                    </div>
                  ) : !selectedPosCustomer ? (
                    <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600">
                      Select a customer above to check available points and redeem up to{' '}
                      <strong>{activeLoyaltyConfig.maxCartRedemptionPercent}%</strong> of this cart.
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-[#09090B]">{selectedPosCustomer.fullName}</div>
                          <div className="text-[11px] text-zinc-500">
                            1 pt = {formatAmount(activeLoyaltyConfig.pointRedemptionValue)} · Min{' '}
                            {activeLoyaltyConfig.minPointsToRedeem} pts · Max{' '}
                            {activeLoyaltyConfig.maxCartRedemptionPercent}% of bill
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-base font-extrabold text-[#10B981]">
                            {selectedPosCustomer.loyaltyPointsBalance.toLocaleString()} pts
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            ≈ {formatAmount(selectedPosCustomer.loyaltyPointsBalance * activeLoyaltyConfig.pointRedemptionValue)}
                          </div>
                        </div>
                      </div>

                      {selectedPosCustomer.loyaltyPointsBalance < activeLoyaltyConfig.minPointsToRedeem ? (
                        <div className="text-[11px] font-semibold text-[#E11D48]">
                          Needs at least {activeLoyaltyConfig.minPointsToRedeem} points to redeem.
                        </div>
                      ) : (
                        <div className="space-y-2 pt-2 border-t border-[#E4E4E7]">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#09090B]">Points to Redeem</span>
                            <span className="font-mono font-bold text-[#10B981]">
                              -{formatAmount(loyaltyRedemptionEval.discountAmount)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              max={selectedPosCustomer.loyaltyPointsBalance}
                              data-testid="pos-loyalty-points-input"
                              value={loyaltyPointsToRedeemInput}
                              onChange={(e) => {
                                const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                                setLoyaltyPointsToRedeemInput(val);
                                setRedeemLoyaltyPoints(val > 0);
                              }}
                              className="w-28 px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white font-mono text-xs font-bold text-[#09090B]"
                            />
                            <button
                              type="button"
                              data-testid="pos-redeem-max-points-btn"
                              onClick={() => {
                                const maxAllowedByCap = Math.floor(
                                  (totalAfterDiscountsAndCredit *
                                    (activeLoyaltyConfig.maxCartRedemptionPercent / 100)) /
                                    Math.max(0.01, activeLoyaltyConfig.pointRedemptionValue)
                                );
                                const maxPts = Math.min(
                                  selectedPosCustomer.loyaltyPointsBalance,
                                  maxAllowedByCap
                                );
                                setLoyaltyPointsToRedeemInput(maxPts);
                                setRedeemLoyaltyPoints(maxPts > 0);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#09090B] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Redeem Max
                            </button>
                            {redeemLoyaltyPoints && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRedeemLoyaltyPoints(false);
                                  setLoyaltyPointsToRedeemInput(0);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-zinc-600 text-[11px] font-semibold cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: FOREIGN CURRENCY QUOTE */}
              {rewardsDrawerTab === 'fx' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase text-zinc-500 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-[#2563EB]" /> Foreign Currency Quote
                    </span>
                    <div className="flex items-center gap-1 flex-wrap">
                      {(['LOCAL', 'USD', 'GBP', 'EUR', 'USDT'] as const).map((curr) => {
                        if (curr === activeCurrency) return null;
                        const active = selectedForeignTender === curr;
                        return (
                          <button
                            key={curr}
                            type="button"
                            onClick={() => {
                              setSelectedForeignTender(curr);
                              setCustomFxRateInput('');
                            }}
                            className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border cursor-pointer ${
                              active
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7]'
                            }`}
                          >
                            {curr === 'LOCAL' ? activeCurrency : curr}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {selectedForeignTender !== 'LOCAL' && (() => {
                    const customRateNum = Number(customFxRateInput);
                    const fxQuote = calculateForeignTenderConversion({
                      billTotalInBase: effectiveTotalDue,
                      baseCurrency: activeCurrency,
                      tenderCurrency: selectedForeignTender,
                      tenderAmountReceived: 0,
                      customRateBasePerUnitTender: customRateNum > 0 ? customRateNum : undefined,
                      ratesPerUsd: exchangeRates,
                    });
                    return (
                      <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex items-center justify-between gap-2 font-mono text-xs text-zinc-700">
                        <span>
                          1 {selectedForeignTender} ={' '}
                          {formatCurrency(fxQuote.effectiveExchangeRate, activeCurrency)}
                        </span>
                        <span className="font-bold text-[#10B981]">
                          {formatCurrency(fxQuote.requiredTenderAmount, selectedForeignTender)}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-[#E4E4E7] bg-[#F7F7F5] flex items-center justify-between">
              <div className="text-[11px] font-mono text-zinc-600">
                Remaining Due:{' '}
                <strong className="text-[#09090B]">{formatAmount(effectiveTotalDue)}</strong>
              </div>
              <button
                type="button"
                data-testid="pos-rewards-done-btn"
                onClick={() => setIsRewardsDrawerOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* + Sell / Top-Up Gift Card Modal */}
      {isSellGiftCardModalOpen && (
        <div
          data-testid="pos-sell-giftcard-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/25">
                  PREPAID GIFT CARD / VOUCHER
                </span>
                <h3 className="text-base font-bold text-[#09090B] mt-1">
                  Sell or Reload Gift Card
                </h3>
                <p className="text-xs text-zinc-500">
                  Adds to cart and activates automatically once payment is collected. Tracked under Gift Card Liability.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSellGiftCardModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSellGiftCardToCart} className="space-y-3 text-xs">
              {activeBusinessRules.giftCards.allowTopUpReload && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => {
                      setSellGcMode('new');
                      setSellGcError(null);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      sellGcMode === 'new' ? 'bg-[#09090B] text-white' : 'text-zinc-600'
                    }`}
                  >
                    Issue New Card
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSellGcMode('reload');
                      setSellGcError(null);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      sellGcMode === 'reload' ? 'bg-[#09090B] text-white' : 'text-zinc-600'
                    }`}
                  >
                    Reload Existing Code
                  </button>
                </div>
              )}

              {sellGcError && (
                <div className="p-2.5 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] font-semibold">
                  {sellGcError}
                </div>
              )}

              {sellGcMode === 'reload' && (
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                    Existing Gift Card Code *
                  </label>
                  <select
                    value={sellGcReloadCode}
                    onChange={(e) => setSellGcReloadCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs text-[#09090B]"
                  >
                    <option value="">Choose a card to reload...</option>
                    {giftCards
                      .filter((g) => getNormalizedGiftCardStatus(g) !== 'frozen')
                      .map((g) => (
                        <option key={g.id} value={g.code}>
                          {g.code} ({formatAmount(g.currentBalance)} · {g.recipientName || 'Customer'})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                  Card Value ({activeCurrencyCode}) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  data-testid="pos-sell-giftcard-amount"
                  value={sellGcAmountInput}
                  onChange={(e) => setSellGcAmountInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-mono text-sm font-bold text-[#09090B]"
                />
                <div className="flex items-center gap-1.5 mt-1.5">
                  {[5000, 10000, 25000, 50000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSellGcAmountInput(String(preset))}
                      className="px-2 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] font-mono text-[10.5px] font-semibold text-zinc-700 cursor-pointer"
                    >
                      {formatAmount(preset)}
                    </button>
                  ))}
                </div>
              </div>

              {sellGcMode === 'new' && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                        Recipient Name (Optional)
                      </label>
                      <input
                        type="text"
                        data-testid="pos-sell-giftcard-recipient"
                        placeholder="e.g. Chidinma Okafor"
                        value={sellGcRecipientName}
                        onChange={(e) => setSellGcRecipientName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] text-xs text-[#09090B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                        Recipient Phone (Optional)
                      </label>
                      <input
                        type="tel"
                        placeholder="e.g. 0803..."
                        value={sellGcRecipientPhone}
                        onChange={(e) => setSellGcRecipientPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-xs text-[#09090B]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-700 mb-1">
                      Validity Window
                    </label>
                    <select
                      value={sellGcExpiryDays}
                      onChange={(e) => setSellGcExpiryDays(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] text-xs font-medium text-[#09090B]"
                    >
                      <option value={90}>90 Days</option>
                      <option value={180}>6 Months (180 Days)</option>
                      <option value={365}>1 Year (365 Days)</option>
                      <option value={730}>2 Years</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setIsSellGiftCardModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] text-zinc-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="pos-add-giftcard-to-cart-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold cursor-pointer"
                >
                  Add to Cart →
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Blocking POS Terminal Lock Screen Modal (preserves cart items) */}
      {terminalLockState?.locked && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="POS Terminal Locked"
          data-testid="pos-idle-lock-modal"
          className="fixed inset-0 z-[95] bg-[#09090B]/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm bg-white border border-[#E4E4E7] rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E4E4E7] bg-[#F7F7F5] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#E11D48]/10 text-[#E11D48] flex items-center justify-center">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#09090B]">POS Terminal Locked</div>
                  <div className="text-[11px] text-zinc-500">
                    {terminalLockState.reason === 'manual_lock'
                      ? 'Manual register lock'
                      : 'Auto-locked due to inactivity'}
                  </div>
                </div>
              </div>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#10B981]/10 text-[#059669] border border-[#10B981]/25">
                {cart.reduce((s, i) => s + i.quantity, 0)} ITEM(S) HELD
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-center space-y-0.5">
                <div className="text-xs font-semibold text-[#09090B]">
                  {terminalLockState.cashierName || currentUser?.name || 'Active Cashier'} ·{' '}
                  {activeBranch.name}
                </div>
                <div className="text-[11px] text-zinc-500">
                  Enter 4-digit staff or supervisor PIN to resume checkout
                </div>
              </div>

              {/* 4-Dot Masked PIN Indicator */}
              <div className="flex items-center justify-center gap-3 py-1" aria-label="4-digit unlock PIN">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all ${
                      unlockPin.length > idx
                        ? 'border-[#09090B] bg-[#09090B]'
                        : 'border-[#E4E4E7] bg-[#F7F7F5]'
                    }`}
                  >
                    {unlockPin.length > idx && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
                  </div>
                ))}
              </div>

              {(unlockError || posUnlockLockout.locked) && (
                <div
                  data-testid="pos-idle-lock-error"
                  className="px-3 py-2 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 text-xs font-semibold text-[#E11D48] flex items-center gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {posUnlockLockout.locked
                      ? `Too many failed attempts. Try again in ${formatLockoutRemaining(
                          posUnlockLockout.remainingMs
                        )}.`
                      : unlockError}
                  </span>
                </div>
              )}

              {/* Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={posUnlockLockout.locked || isUnlocking}
                    onClick={() => handleUnlockDigit(d)}
                    data-testid={`pos-unlock-key-${d}`}
                    className="h-11 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] disabled:opacity-50 active:scale-[0.98] font-mono text-base font-bold text-[#09090B] transition-all cursor-pointer"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setUnlockPin('');
                    setUnlockError(null);
                  }}
                  className="h-11 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-xs font-bold text-zinc-600 cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={posUnlockLockout.locked || isUnlocking}
                  onClick={() => handleUnlockDigit('0')}
                  data-testid="pos-unlock-key-0"
                  className="h-11 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] disabled:opacity-50 active:scale-[0.98] font-mono text-base font-bold text-[#09090B] transition-all cursor-pointer"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={posUnlockLockout.locked || isUnlocking}
                  onClick={handleUnlockBackspace}
                  aria-label="Backspace"
                  className="h-11 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 disabled:opacity-50 flex items-center justify-center text-zinc-700 cursor-pointer"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
