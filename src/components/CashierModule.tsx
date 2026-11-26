import React, { useState, useRef, useEffect, useMemo } from 'react';
import { usePaySync } from '../context/PaySyncContext';
import { BusinessVerticalType, CashierShift, PaymentMethod, Product } from '../types/paysync';
import { formatNaira } from '../utils/reconciliation';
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
} from 'lucide-react';
import { calculateShiftDiscrepancy } from '../utils/rbacLogic';
import { useUniversalScanner, playHardwareScannerBeep } from '../services/barcodeScannerEngine';
import { useThermalPrinter } from '../services/thermalPrinterEngine';
import { useOfflineSyncManager, offlineSyncEngine } from '../services/offlineSyncEngine';
import { OfflineOutboxDrawer } from './OfflineOutboxDrawer';
import { ParkOrderModal, ParkedOrdersDrawer } from './ParkedOrdersDrawer';
import {
  formatCurrency,
  ForeignTenderCurrencyCode,
  calculateForeignTenderConversion,
} from '../utils/currency';

export const CashierModule: React.FC = () => {
  const {
    products,
    cart,
    addToCart,
    updateCartQuantity,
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
    lastMultichannelNotification,
    confirmInstantPosPayment,
    businessVertical,
    setBusinessVertical,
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
  } = usePaySync();

  // Offline-First IndexedDB Vault & Outbox Queue Hook
  const { outboxRecords, vaultHealth, exportOfflineBackup } = useOfflineSyncManager();
  const [isOutboxDrawerOpen, setIsOutboxDrawerOpen] = useState(false);
  const [isParkOrderModalOpen, setIsParkOrderModalOpen] = useState(false);
  const [selectedForeignTender, setSelectedForeignTender] = useState<ForeignTenderCurrencyCode | 'LOCAL'>('LOCAL');
  const [customFxRateInput, setCustomFxRateInput] = useState<string>('');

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

  // POS Customer Details for Receipt, Loyalty Points Redemption & Gift Card State
  const [customerPhoneSearch, setCustomerPhoneSearch] = useState<string>('');
  const [redeemLoyaltyPoints, setRedeemLoyaltyPoints] = useState<boolean>(false);
  const [giftCardCodeInput, setGiftCardCodeInput] = useState<string>('');
  const [segmentedPayment, setSegmentedPayment] = useState<
    'cash' | 'bank_transfer' | 'moniepoint_pos' | 'split'
  >('cash');
  const [showCrmAndFxExtras, setShowCrmAndFxExtras] = useState<boolean>(false);
  const [isCustomerPanelOpen, setIsCustomerPanelOpen] = useState<boolean>(false);
  const [customerCrmQuery, setCustomerCrmQuery] = useState<string>('');
  const [saveCustomerToCrm, setSaveCustomerToCrm] = useState<boolean>(true);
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
      });
      linkedCustomerId = saved.id;
    }

    setActiveReceiptCustomer({
      ...normalized,
      customerId: linkedCustomerId,
    });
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
  const [posVerticalFilter, setPosVerticalFilter] = useState<BusinessVerticalType | 'all'>('all');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeFeedback, setBarcodeFeedback] = useState<string | null>(null);
  const [mobilePosPane, setMobilePosPane] = useState<'catalog' | 'cart'>('catalog');

  // Module 11: Barcode Scanner & Continuous Fast-Scan State
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false);
  const [isImeiCameraScannerOpen, setIsImeiCameraScannerOpen] = useState(false);
  const [continuousScanMode, setContinuousScanMode] = useState(false);
  const [continuousScanCount, setContinuousScanCount] = useState(0);
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Mandatory 15-Digit IMEI / Appliance Serial Capture Modal State
  const [serialModalProduct, setSerialModalProduct] = useState<Product | null>(null);
  const [serialInput, setSerialInput] = useState<string>('');
  const [serialError, setSerialError] = useState<string | null>(null);

  // Universal Thermal Printer Hook
  const {
    config: printerConfig,
    deviceState: printerState,
    kickCashDrawer,
    printOrderReceipt,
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

  // Supervisor Security Override Handlers
  const handleClearCartRequest = () => {
    if (cart.length === 0) return;
    requestSupervisorAuthorization({
      title: 'Supervisor Approval Required: Void Active Cart',
      actionDescription: `Cashier requested basket void for ${cart.length} item(s) totaling ${formatNaira(cartTotal)}.`,
      actionType: 'cart_void',
      amount: cartTotal,
      onAuthorized: () => {
        clearCart();
      },
    });
  };

  const handleRemoveItemRequest = (itemProduct: Product, qty: number) => {
    requestSupervisorAuthorization({
      title: `Supervisor Approval Required: Delete ${itemProduct.name}`,
      actionDescription: `Cashier requested removal of ${qty} unit(s) of ${itemProduct.name}.`,
      actionType: 'item_deletion',
      amount: itemProduct.price * qty,
      onAuthorized: () => {
        removeFromCart(itemProduct.id);
      },
    });
  };

  const handleCustomDiscountRequest = () => {
    if (cart.length === 0) return;
    const discountAmount = Math.round(cartSubtotal * 0.05); // 5% discount
    requestSupervisorAuthorization({
      title: 'Supervisor Approval: 5% Wholesale Courtesy Discount',
      actionDescription: `Authorize 5% discount on bill totaling ${formatNaira(cartTotal)} (Discount: ${formatNaira(discountAmount)}).`,
      actionType: 'custom_discount',
      amount: discountAmount,
      onAuthorized: () => {
        // Logged and verified
      },
    });
  };

  // Dynamic Categories based on selected Vertical Filter
  const activeVerticalCats =
    posVerticalFilter === 'all'
      ? Array.from(
          new Set([
            ...BUSINESS_VERTICAL_CONFIGS[businessVertical].defaultCategories,
            ...customCategories,
            ...products.map((p) => p.category),
          ])
        )
      : BUSINESS_VERTICAL_CONFIGS[posVerticalFilter].defaultCategories;

  const categories = ['All', ...activeVerticalCats];

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.variantMeta && p.variantMeta.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (p.barcode && p.barcode.includes(searchQuery));
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesVertical =
      posVerticalFilter === 'all' || !p.businessType || p.businessType === posVerticalFilter;
    return matchesSearch && matchesCat && matchesVertical;
  });

  // Persistent auto-focus on barcode scanner input for hardware USB/Bluetooth laser guns
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Keyboard shortcut listener (F2 to focus barcode scanner or search)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Process a Barcode Scan (from Hardware Scanner, Manual Entry, or Camera)
  const processBarcodeScan = (rawCode: string) => {
    const cleanCode = rawCode.trim();
    if (!cleanCode) return;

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
      setBarcodeFeedback(`✓ Scanned: ${matched.name} (${formatNaira(matched.price)})`);
      setBarcodeInput('');
      setTimeout(() => setBarcodeFeedback(null), 3000);

      // In non-continuous mode, if camera scanner is open, close it
      if (!continuousScanMode && isCameraScannerOpen) {
        setIsCameraScannerOpen(false);
      }
    } else {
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
    processBarcodeScan(barcodeInput);
  };

  // Universal Barcode Scanner Hook (HID Wedge, Serial/BT, Camera)
  const { lastScan: universalLastScan, triggerSimulatedScan } = useUniversalScanner({
    scope: serialModalProduct ? 'imei_modal' : 'pos',
    enabled: true,
    onScan: (scannedCode) => {
      // 1. If the IMEI / Serial Capture Modal is open -> populate the 15-digit IMEI/Serial field and auto-confirm
      if (serialModalProduct) {
        setSerialInput(scannedCode);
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
      processBarcodeScan(scannedCode);
    },
  });

  const handleCompletePosSale = async () => {
    if (cart.length === 0) return;
    if (!activeCashierShift) {
      setIsShiftInitModalOpen(true);
      return;
    }
    if (segmentedPayment === 'split') {
      setActivePaymentMethod('split');
      return;
    }
    const completedOrder = await confirmInstantPosPayment({
      paymentMethod: segmentedPayment,
      redeemLoyaltyPoints,
      giftCardCode: giftCardCodeInput,
    });
    if (completedOrder && printerConfig.autoPrintOnConfirm) {
      await printOrderReceipt(completedOrder, {
        storeName: 'MBITEOS RETAIL & HOSPITALITY',
        branchName: activeBranch.name,
        branchAddress: activeBranch.address,
        triggerBrowserPrintFallback: false,
      });
    }
    setRedeemLoyaltyPoints(false);
    setGiftCardCodeInput('');
  };

  return (
    <div className="w-full min-h-[calc(100vh-56px)] flex flex-col bg-[#F7F7F5] text-[#09090B]">
      {/* Compact Tactile Hardware & Active Shift Telemetry Ribbon */}
      <div className="bg-white border-b border-[#E4E4E7] px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {activeCashierShift ? (
            <div
              data-testid="active-shift-pill"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#10B981]/[0.08] border border-[#10B981]/30"
            >
              <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
              <span className="text-xs font-semibold text-[#09090B] tabular-nums">
                On Shift: {activeCashierShift.cashierName} •{' '}
                <strong className="font-mono">{formatAmount(activeCashierShift.grossSales)} Sold</strong>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsShiftInitModalOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#E11D48]/[0.08] border border-[#E11D48]/30 text-[#E11D48] text-xs font-semibold cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-[#E11D48]" />
              <span>Not on shift — Start Shift</span>
            </button>
          )}

          <span className="hidden xl:inline-flex items-center gap-1.5 font-mono text-[10px] text-zinc-500 px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7]">
            <span>VAULT:</span>
            <strong className="text-[#09090B]">
              {activeShiftSession?.assignedBankName || registeredBankAccounts[0]?.bankName || 'Moniepoint MFB'} ·{' '}
              {activeShiftSession?.assignedBankAccountNumber ||
                registeredBankAccounts[0]?.accountNumber ||
                '8093829104'}
            </strong>
          </span>

          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/hardware', 'hardware_hub')}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 font-mono text-[10px] font-bold uppercase hover:text-[#09090B] transition cursor-pointer"
          >
            <Barcode className="w-3 h-3 text-[#10B981]" />
            <span>SCANNER READY</span>
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/app/dashboard/settings/hardware', 'hardware_hub')}
            className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-600 hover:text-[#09090B] font-mono text-[10px] font-bold uppercase transition cursor-pointer"
          >
            <Printer className="w-3 h-3 text-[#2563EB]" />
            <span>{printerConfig.paperWidth} THERMAL</span>
          </button>

          {universalLastScan && (
            <span className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] text-zinc-600">
              LAST: <strong className="text-[#09090B]">{universalLastScan.code}</strong>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Held Carts Queue Button */}
          <button
            type="button"
            onClick={() => setIsQueueDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2563EB]/[0.08] hover:bg-[#2563EB]/15 border border-[#2563EB]/25 text-[#2563EB] font-mono text-[10px] font-bold uppercase transition cursor-pointer"
          >
            <Clock className="w-3 h-3" />
            <span>HELD ({parkedOrders.length})</span>
          </button>

          {/* Local Offline Vault Button */}
          <button
            type="button"
            onClick={() => setIsOutboxDrawerOpen(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono text-[10px] font-bold uppercase transition cursor-pointer ${
              isOffline || vaultHealth.pendingOutboxCount > 0
                ? 'bg-[#E11D48]/[0.08] border-[#E11D48]/30 text-[#E11D48]'
                : 'bg-[#F7F7F5] border-[#E4E4E7] text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            <Wifi className="w-3 h-3" />
            <span>
              {vaultHealth.pendingOutboxCount > 0
                ? `OUTBOX (${vaultHealth.pendingOutboxCount})`
                : isOffline
                ? 'LOCAL VAULT'
                : 'SYNCED'}
            </span>
          </button>

          {/* Kick Cash Drawer */}
          <button
            type="button"
            onClick={async () => {
              const res = await kickCashDrawer();
              setBarcodeFeedback(`✓ ${res.message}`);
              setTimeout(() => setBarcodeFeedback(null), 3500);
            }}
            className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 font-mono text-[10px] font-bold uppercase transition cursor-pointer"
            title="Send RJ11 Cash Drawer Kick Pulse"
          >
            <Zap className="w-3 h-3 text-[#2563EB]" />
            <span>KICK DRAWER</span>
          </button>

          {/* Simple Shift Controls: Check Shift & End Shift */}
          {activeCashierShift ? (
            <>
              <button
                type="button"
                onClick={() => setIsXReportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold transition cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Check Shift</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCloseCountedCash('');
                  setCloseNotes('');
                  setCloseShiftError(null);
                  setClosedZReportResult(null);
                  setIsCloseShiftModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
              >
                <Coins className="w-3.5 h-3.5 text-[#10B981]" />
                <span>End Shift</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsShiftInitModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
            >
              <Lock className="w-3.5 h-3.5 text-[#10B981]" />
              <span>Start Shift</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Pane Toggle (< lg) */}
      <div className="lg:hidden px-4 pt-3">
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-full border border-[#E4E4E7]">
          <button
            type="button"
            onClick={() => setMobilePosPane('catalog')}
            className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobilePosPane === 'catalog'
                ? 'bg-[#09090B] text-white'
                : 'text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Catalog ({filteredProducts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePosPane('cart')}
            className={`py-2 px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              mobilePosPane === 'cart'
                ? 'bg-[#2563EB] text-white'
                : 'text-zinc-600 hover:text-[#09090B]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>
              Cart ({cart.reduce((s, i) => s + i.quantity, 0)}) · {formatAmount(cartTotal)}
            </span>
          </button>
        </div>
      </div>

      {/* TACTILE SPATIAL 65% / 35% SPLIT CANVAS */}
      <div
        data-testid="pos-split-canvas"
        className="flex-1 grid grid-cols-1 lg:grid-cols-[13fr_7fr] min-h-0"
      >
        {/* LEFT PANE (65% -> 13fr): Warm Stone Catalog Grid */}
        <section
          aria-label="POS Product Catalog"
          className={`p-4 sm:p-6 space-y-4 min-w-0 ${
            mobilePosPane === 'cart' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Sticky Barcode Scanner & Instant Search Pill + Category Pills */}
          <div className="sticky top-[68px] z-20 bg-[#F7F7F5]/95 backdrop-blur-md pb-2 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              {/* Combined Instant Search Input */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search catalog by name, SKU, brand, or variant..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white border border-[#E4E4E7] text-xs font-medium text-[#09090B] placeholder:text-zinc-400 focus:border-[#09090B] focus:outline-none shadow-2xs"
                />
              </div>

              {/* Barcode Laser / Camera Pill */}
              <form
                onSubmit={handleBarcodeSubmit}
                className="flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-full p-1 pl-3 shadow-2xs"
              >
                <Barcode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan barcode (F2)..."
                  className="w-32 sm:w-40 bg-transparent text-xs font-mono text-[#09090B] placeholder:text-zinc-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-full bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Scan
                </button>
                <button
                  type="button"
                  onClick={() => setIsCameraScannerOpen(true)}
                  aria-label="Scan barcode using camera"
                  className="w-7 h-7 rounded-full bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-[#09090B] flex items-center justify-center cursor-pointer"
                  title="Camera Barcode Scanner"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>

            {barcodeFeedback && (
              <div
                className={`text-xs font-mono font-semibold px-3.5 py-2 rounded-xl border flex items-center justify-between ${
                  barcodeFeedback.startsWith('✓')
                    ? 'bg-[#10B981]/[0.08] text-[#10B981] border-[#10B981]/30'
                    : 'bg-[#E11D48]/[0.08] text-[#E11D48] border-[#E11D48]/30'
                }`}
              >
                <span>{barcodeFeedback}</span>
                <span className="text-[10px] opacity-75">SCANNER</span>
              </div>
            )}

            {/* Horizontal Category Pills + Compact Vertical Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                      isActive
                        ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                        : 'bg-white text-zinc-600 border-[#E4E4E7] hover:text-[#09090B] hover:border-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}

              <span className="h-4 w-px bg-[#E4E4E7] mx-1 shrink-0" />

              <select
                aria-label="Filter by retail vertical"
                value={posVerticalFilter}
                onChange={(e) => {
                  const val = e.target.value as BusinessVerticalType | 'all';
                  setPosVerticalFilter(val);
                  if (val !== 'all') setBusinessVertical(val);
                  setSelectedCategory('All');
                }}
                className="px-3 py-1.5 rounded-full bg-white border border-[#E4E4E7] text-[11px] font-mono font-semibold text-zinc-700 focus:outline-none cursor-pointer shrink-0"
              >
                <option value="all">ALL VERTICALS</option>
                {(Object.keys(BUSINESS_VERTICAL_CONFIGS) as BusinessVerticalType[]).map((vKey) => (
                  <option key={vKey} value={vKey}>
                    {BUSINESS_VERTICAL_CONFIGS[vKey].label.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Pure-White Tactile Product Tiles Grid */}
          <div
            data-testid="pos-product-grid"
            className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3"
          >
            {filteredProducts.map((prod) => {
              const stockState = getStockBadgeState(prod.stock, prod.reorderLevel);
              const isOutOfStock = prod.stock === 0;
              const isExpired = isProductExpired(prod.expiryDate);
              const isNearExp = isProductNearExpiry(prod.expiryDate, 60);

              return (
                <div
                  key={prod.id}
                  className={`bg-white rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-3 spatial-card ${
                    isExpired
                      ? 'border-[#E11D48]/40 bg-[#E11D48]/[0.02]'
                      : isOutOfStock
                      ? 'border-[#E4E4E7] opacity-60'
                      : 'border-[#E4E4E7] hover:border-[#09090B]/40'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-semibold text-zinc-400 uppercase truncate">
                        {prod.sku}
                      </span>
                      {isExpired ? (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#E11D48] text-white uppercase shrink-0">
                          EXPIRED
                        </span>
                      ) : (
                        <span
                          className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase shrink-0 ${
                            stockState.tone === 'crimson'
                              ? 'bg-[#E11D48]/[0.08] text-[#E11D48] border border-[#E11D48]/25'
                              : 'bg-[#F7F7F5] text-zinc-600 border border-[#E4E4E7]'
                          }`}
                        >
                          {stockState.label}
                        </span>
                      )}
                    </div>

                    <h3 className="text-[13px] font-bold text-[#09090B] tracking-tight line-clamp-2 leading-snug">
                      {prod.name}
                    </h3>

                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-zinc-500">{prod.category}</span>
                      {prod.requiresSerialTracking && (
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#2563EB]/[0.08] text-[#2563EB] border border-[#2563EB]/20">
                          IMEI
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

                  <div className="pt-2.5 border-t border-[#E4E4E7] flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-extrabold text-[#09090B] tabular-nums">
                      {formatAmount(prod.price)}
                    </span>
                    {isExpired ? (
                      <span className="font-mono text-[10px] font-bold text-[#E11D48] uppercase">
                        LOCKED
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={() => handleProductAddRequest(prod)}
                        aria-label={`Add ${prod.name} to cart`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{prod.requiresSerialTracking ? 'IMEI' : 'Add'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT PANE (35% -> 7fr): Fixed Pure-White Checkout Sheet */}
        <aside
          aria-label="POS Checkout Pane"
          data-testid="pos-checkout-pane"
          className={`bg-white lg:border-l border-[#E4E4E7] flex flex-col lg:sticky lg:top-[56px] lg:h-[calc(100vh-56px)] min-w-0 ${
            mobilePosPane === 'catalog' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Checkout Pane Header */}
          <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-bold tracking-tight text-[#09090B]">Current Sale</h2>
              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] tabular-nums">
                {cart.reduce((s, i) => s + i.quantity, 0)} ITEMS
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
                <span>Hold</span>
              </button>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCartRequest}
                  className="px-2.5 py-1 rounded-lg bg-[#E11D48]/[0.06] hover:bg-[#E11D48]/15 border border-[#E11D48]/25 text-[#E11D48] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  title="Void active cart (Supervisor PIN)"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Void</span>
                </button>
              )}
            </div>
          </div>

          {/* Order Mode + Universal Customer Details for Receipt + Loyalty/FX */}
          <div className="px-5 py-2.5 border-b border-[#E4E4E7] bg-[#F7F7F5]/60 space-y-2 shrink-0">
            <div className="flex items-center justify-between gap-2">
              {/* Order Type Segmented Control */}
              <div className="inline-flex p-0.5 rounded-lg bg-white border border-[#E4E4E7]">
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

              <button
                type="button"
                onClick={() => setShowCrmAndFxExtras((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                  redeemLoyaltyPoints || giftCardCodeInput || selectedForeignTender !== 'LOCAL' || showCrmAndFxExtras
                    ? 'bg-[#2563EB]/[0.08] border-[#2563EB]/30 text-[#2563EB]'
                    : 'bg-white border-[#E4E4E7] text-zinc-600 hover:text-[#09090B]'
                }`}
              >
                Loyalty / FX
              </button>
            </div>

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
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-start gap-2">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          hasCustomCustomer
                            ? 'bg-[#2563EB]/[0.1] text-[#2563EB]'
                            : 'bg-[#F7F7F5] text-zinc-500 border border-[#E4E4E7]'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                            Receipt Customer:
                          </span>
                          <span
                            data-testid="pos-customer-summary-name"
                            className="text-xs font-bold text-[#09090B] truncate"
                          >
                            {activeReceiptCustomer.fullName}
                          </span>
                        </div>
                        {hasCustomCustomer ? (
                          <div className="text-[10.5px] text-zinc-600 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {activeReceiptCustomer.phone && (
                              <span className="font-mono text-[#09090B]">
                                {activeReceiptCustomer.phone}
                              </span>
                            )}
                            {activeReceiptCustomer.companyOrTin && (
                              <span className="text-[#2563EB] font-medium truncate max-w-[200px]">
                                {activeReceiptCustomer.companyOrTin}
                              </span>
                            )}
                            {activeReceiptCustomer.receiptNote && (
                              <span className="text-zinc-500 truncate max-w-[210px]">
                                Note: {activeReceiptCustomer.receiptNote}
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-[10.5px] text-zinc-500 mt-0.5">
                            1-tap walk-in checkout ready, or attach name, TIN, phone &amp; note.
                          </p>
                        )}
                      </div>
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
                        className="px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{hasCustomCustomer ? 'Edit' : '+ Add Details'}</span>
                      </button>
                      {hasCustomCustomer && (
                        <button
                          type="button"
                          data-testid="pos-customer-reset-btn"
                          onClick={handleResetWalkInCustomer}
                          className="px-2 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-zinc-600 hover:text-[#09090B] text-[11px] font-semibold cursor-pointer transition"
                          title="Reset to Walk-In Customer"
                        >
                          Walk-In
                        </button>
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

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={saveCustomerToCrm}
                            onChange={(e) => setSaveCustomerToCrm(e.target.checked)}
                            className="rounded border-zinc-300 cursor-pointer"
                          />
                          <span>Save to CRM</span>
                        </label>

                        <div className="flex items-center gap-1.5">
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

            {showCrmAndFxExtras && (
              <div className="p-3 rounded-xl bg-white border border-[#E4E4E7] space-y-2.5 text-xs">
                <select
                  aria-label="Attach CRM loyalty customer"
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
                  className="w-full text-xs font-medium border border-[#E4E4E7] rounded-lg px-2.5 py-1.5 bg-[#F7F7F5]"
                >
                  <option value="">Walk-In Customer (No Loyalty Tag)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} · {c.phoneNumber} ({c.loyaltyPointsBalance} pts)
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Quick tag phone (0803...)"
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
                    className="px-2.5 py-1.5 rounded-lg bg-[#09090B] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Tag
                  </button>
                </div>

                {selectedPosCustomer && selectedPosCustomer.loyaltyPointsBalance > 0 && (
                  <label className="flex items-center justify-between p-2 rounded-lg bg-[#10B981]/[0.08] border border-[#10B981]/25 cursor-pointer">
                    <span className="flex items-center gap-2 text-[11px] font-semibold text-[#09090B]">
                      <input
                        type="checkbox"
                        checked={redeemLoyaltyPoints}
                        onChange={(e) => setRedeemLoyaltyPoints(e.target.checked)}
                        className="rounded cursor-pointer"
                      />
                      <span>Redeem Points</span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#10B981]">
                      -
                      {formatAmount(
                        Math.min(
                          selectedPosCustomer.loyaltyPointsBalance * 10,
                          Math.floor(cartTotal * 0.5)
                        )
                      )}
                    </span>
                  </label>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="Gift Card Code"
                    value={giftCardCodeInput}
                    onChange={(e) => setGiftCardCodeInput(e.target.value.toUpperCase())}
                    className="flex-1 px-2.5 py-1.5 text-[11px] font-mono uppercase border border-[#E4E4E7] rounded-lg bg-[#F7F7F5]"
                  />
                  {giftCards
                    .filter((g) => !g.isRedeemed)
                    .slice(0, 1)
                    .map((gc) => (
                      <button
                        key={gc.id}
                        type="button"
                        onClick={() => setGiftCardCodeInput(gc.code)}
                        className="px-2 py-1.5 rounded-lg border border-[#2563EB]/25 bg-[#2563EB]/[0.06] text-[#2563EB] font-mono text-[10px] font-bold cursor-pointer"
                      >
                        {gc.code}
                      </button>
                    ))}
                </div>

                {/* Compact Foreign Currency Tender Quote */}
                <div className="pt-2 border-t border-[#E4E4E7] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-zinc-500 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-[#2563EB]" /> FX Quote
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
                            className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border cursor-pointer ${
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
                      billTotalInBase: cartTotal,
                      baseCurrency: activeCurrency,
                      tenderCurrency: selectedForeignTender,
                      tenderAmountReceived: 0,
                      customRateBasePerUnitTender: customRateNum > 0 ? customRateNum : undefined,
                      ratesPerUsd: exchangeRates,
                    });
                    return (
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-zinc-600">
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
              </div>
            )}
          </div>

          {/* Itemized Cart List */}
          <div
            data-testid="pos-cart-items"
            className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-[#E4E4E7]"
          >
            {cart.length === 0 ? (
              <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-400 flex items-center justify-center">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <p className="text-xs font-bold text-[#09090B]">Register cart is empty</p>
                <p className="text-[11px] text-zinc-500 max-w-[220px]">
                  Scan a barcode or tap any SKU tile on the left to begin a sale.
                </p>
              </div>
            ) : (
              cart.map((item, idx) => (
                <div
                  key={`${item.product.id}-${item.unitType || 'single'}-${item.serialOrImeiNumber || idx}`}
                  className="py-3 flex items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-[#09090B] truncate">{item.product.name}</div>
                    <div className="font-mono text-[10px] text-zinc-500 tabular-nums mt-0.5">
                      {formatAmount(item.product.price)} × {item.quantity}
                    </div>
                    {formatDeviceSerialLines(item).map((serialLine, sIdx) => (
                      <span
                        key={sIdx}
                        className="mt-1 mr-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#09090B] text-[#10B981] font-mono text-[9px] font-bold"
                      >
                        <Smartphone className="w-2.5 h-2.5" />
                        <span>{serialLine}</span>
                      </span>
                    ))}
                  </div>

                  {/* Tactile - / + Stepper */}
                  <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-0.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.product.name}`}
                      onClick={() => {
                        if (item.quantity === 1) {
                          handleRemoveItemRequest(item.product, 1);
                        } else {
                          updateCartQuantity(item.product.id, -1);
                        }
                      }}
                      className="w-6 h-6 rounded-md bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-7 text-center font-mono font-bold text-[#09090B] tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.product.name}`}
                      onClick={() => updateCartQuantity(item.product.id, 1)}
                      className="w-6 h-6 rounded-md bg-white hover:bg-zinc-100 border border-[#E4E4E7] text-[#09090B] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="w-20 text-right font-mono font-bold text-[#09090B] tabular-nums shrink-0">
                    {formatAmount(item.product.price * item.quantity)}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Bottom Totals, Segmented Payment Switcher & Obsidian Complete Sale CTA */}
          <div className="p-5 border-t border-[#E4E4E7] bg-white space-y-3.5 shrink-0">
            {/* Crisp JetBrains Mono Totals */}
            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between text-zinc-500">
                <span>SUBTOTAL</span>
                <span className="font-semibold text-[#09090B] tabular-nums">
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
                    {countryProfile.tax.name.toUpperCase()} ({countryProfile.tax.ratePercent}%)
                  </span>
                </label>
                <span className="font-semibold text-[#09090B] tabular-nums">
                  {isVatApplied ? formatAmount(cartVat) : formatAmount(0)}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-500">
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={handleCustomDiscountRequest}
                  className="text-[#2563EB] hover:underline disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>5% DISCOUNT (PIN)</span>
                </button>
                <span className="text-[10px] text-zinc-400">SUPERVISOR</span>
              </div>

              <div className="pt-2.5 border-t border-[#E4E4E7] flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase text-[#09090B]">TOTAL DUE</span>
                <span
                  data-testid="pos-cart-total"
                  className="text-2xl font-extrabold text-[#09090B] tabular-nums tracking-tight"
                >
                  {formatAmount(cartTotal)}
                </span>
              </div>
            </div>

            {/* Pharmacy Mode: Collapsible Attendant Prescription (Rx) Entry */}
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

                  <div className="grid grid-cols-2 gap-2">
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

                  <div className="grid grid-cols-2 gap-2">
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

            {/* Segmented Payment Switcher: Cash | Bank Transfer | Card / POS | Split Pay */}
            <div
              role="radiogroup"
              aria-label="Payment method"
              className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[#F7F7F5] border border-[#E4E4E7]"
            >
              {(
                [
                  { id: 'cash', label: 'Cash' },
                  { id: 'bank_transfer', label: 'Transfer' },
                  { id: 'moniepoint_pos', label: 'Card / POS' },
                  { id: 'split', label: 'Split Pay' },
                ] as const
              ).map((method) => {
                const active = segmentedPayment === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSegmentedPayment(method.id)}
                    className={`py-1.5 px-2 rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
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

            {/* Primary Obsidian CTA */}
            <button
              type="button"
              data-testid="pos-complete-sale-btn"
              disabled={cart.length === 0}
              onClick={handleCompletePosSale}
              className="w-full py-3.5 px-4 rounded-xl bg-[#09090B] hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer tactile-btn-shadow"
            >
              <CheckCircle className="w-4 h-4 text-[#10B981]" />
              <span>Complete Sale &amp; Print Receipt →</span>
            </button>

            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setActivePaymentMethod('cash')}
                className="hover:text-[#09090B] disabled:opacity-40 cursor-pointer"
              >
                Cash Change Calculator
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setActivePaymentMethod('nibss_transfer')}
                className="hover:text-[#2563EB] disabled:opacity-40 cursor-pointer"
              >
                Verify Bank Alert →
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
                    Mandatory IMEI / Serial Capture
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
                            unit.imei ? `IMEI: ${unit.imei}` : null,
                            unit.serialNumber ? `S/N: ${unit.serialNumber}` : null,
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
                    IMEI / Serial Number (Scan or Type) *
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsImeiCameraScannerOpen(true)}
                      className="px-2 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Camera</span>
                    </button>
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
                  placeholder="e.g. 358920104829104"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] font-mono text-sm font-bold text-[#09090B] tracking-wider"
                />
              </div>

              <div>
                <label className="block font-semibold text-zinc-700 mb-1">
                  Device Serial Number / S/N (Optional)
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
                  <span>Bind IMEI &amp; Add</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Checkout Modal (Cash Change / Bank Transfer / Split Pay) */}
      {activePaymentMethod && (
        <CheckoutModal
          items={cart as any}
          subtotal={cartSubtotal}
          vatAmount={cartVat}
          totalAmount={cartTotal}
          isVatApplied={isVatApplied}
          activeMethod={activePaymentMethod as any}
          terminals={terminals as any}
          cashierName={activeShiftSession?.cashierName || currentUser?.name || 'Blessing Okon'}
          onClose={() => setActivePaymentMethod(null)}
          onPaymentSuccess={(order) => {
            completeCheckout(order as any);
            setActivePaymentMethod(null);
          }}
        />
      )}

      {/* Camera Barcode Scanners */}
      <CameraBarcodeScannerModal
        isOpen={isCameraScannerOpen}
        onClose={() => setIsCameraScannerOpen(false)}
        onScan={(code) => processBarcodeScan(code)}
        continuousMode={continuousScanMode}
        onToggleContinuous={(enabled) => setContinuousScanMode(enabled)}
        sampleProducts={products}
        title="MbiteOS Camera Barcode Scanner"
        mode="product"
      />

      <CameraBarcodeScannerModal
        isOpen={isImeiCameraScannerOpen}
        onClose={() => setIsImeiCameraScannerOpen(false)}
        onScan={(code) => {
          setSerialInput(code);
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
        title="Scan 15-Digit IMEI / Serial Barcode"
        mode="imei"
      />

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
                <h3 className="text-lg font-bold text-[#09090B]">Start Shift</h3>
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
                    ₦{Number(preset).toLocaleString()}
                  </button>
                ))}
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
                onClick={() => {
                  const floatAmount = Math.max(0, Number(shiftFloatInput) || 0);
                  openCashierShift(floatAmount, 'Checkout Counter #01');
                  startCashierShift({
                    startingFloat: floatAmount,
                    counterName: 'Checkout Counter #01',
                    cashierName: currentUser?.name || 'Blessing Okon',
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
                <span>End Shift &amp; Count Cash</span>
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
                  {closedZReportResult ? 'Shift Ended' : 'End Shift & Count Cash'}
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
                    Cash Counted in Drawer (₦)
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
                        if (isOffline) toggleOffline();
                        else await syncOfflineQueueWithNibss();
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
                    Check &amp; End Shift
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
                  <strong>₦{activeShiftSession?.startingFloat.toLocaleString()}</strong>) before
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
    </div>
  );
};
