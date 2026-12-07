import React, { useMemo, useRef, useState } from 'react';
import { triggerIsolatedDomPrint } from '../utils/printIsolation';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FileText,
  Gift,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  QrCode,
  Receipt,
  History,
  Settings,
  ArrowUpRight,
  Snowflake,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import { PaymentQrBox } from './PaymentQrBox';
import {
  buildGiftCardWhatsAppShareUrl,
  computeTotalCustomerSpend,
  deduplicateCampaignsByName,
  evaluateCampaignBudgetHealth,
} from '../utils/autopilotAndRewardsLogic';
import { getNormalizedGiftCardStatus } from '../utils/posRewardsAndPromosLogic';
import {
  buildGiftCardPreviewCode,
  evaluateCustomerLoyaltyTier,
  validateGiftCardIssueAmount,
} from '../utils/businessRulesLogic';
import {
  BusinessLoyaltyConfig,
  CampaignPromoType,
  GiftCard,
  LoyaltyCampaign,
} from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';

type CrmTab = 'customers' | 'campaigns' | 'gift_cards';

export const LoyaltyCampaignsScreen: React.FC = () => {
  const giftCardPrintableRef = useRef<HTMLDivElement | null>(null);
  const {
    loyaltyCampaigns,
    createLoyaltyCampaign,
    updateLoyaltyCampaign,
    deleteLoyaltyCampaign,
    updateLoyaltyCampaignStatus,
    giftCards,
    createGiftCard,
    topUpGiftCard,
    freezeOrUnfreezeGiftCard,
    voidGiftCard,
    activeLoyaltyConfig,
    updateBusinessLoyaltyConfig,
    activeBusinessRules,
    openBusinessRulesScreen,
    openB2BInvoicesScreen,
    products,
    customers,
    registerOrLookupCustomer,
    updateCustomerTradeProfile,
    updateCustomerMarketingConsent,
    anonymizeCustomer,
    currentUser,
    orders,
    activeBusiness,
    currentTenant,
    formatAmount,
    activeCurrencyCode,
    navigateTo,
  } = usePaySync();

  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const canManageCards =
    !currentUser ||
    currentUser.role === 'owner' ||
    currentUser.role === 'manager' ||
    currentUser.role === 'paysyncos_internal_admin';

  const [activeTab, setActiveTab] = useState<CrmTab>('customers');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Drawers / Modals
  const [campaignDrawerOpen, setCampaignDrawerOpen] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [giftCardDrawerOpen, setGiftCardDrawerOpen] = useState(false);
  const [addCustomerDrawerOpen, setAddCustomerDrawerOpen] = useState(false);
  const [inspectedCustomerId, setInspectedCustomerId] = useState<string | null>(null);
  const [loyaltyRulesModalOpen, setLoyaltyRulesModalOpen] = useState(false);
  const [loyaltyRulesDraft, setLoyaltyRulesDraft] = useState<BusinessLoyaltyConfig>(activeLoyaltyConfig);

  // Gift Card History Slide-Over, Top-Up Modal & QR Preview Modal
  const [historyGiftCardId, setHistoryGiftCardId] = useState<string | null>(null);
  const [qrPreviewGiftCardId, setQrPreviewGiftCardId] = useState<string | null>(null);
  const [topUpGiftCardTarget, setTopUpGiftCardTarget] = useState<GiftCard | null>(null);
  const [topUpAmountInput, setTopUpAmountInput] = useState<string>('10000');
  const [topUpNoteInput, setTopUpNoteInput] = useState<string>('');
  const [confirmVoidCardId, setConfirmVoidCardId] = useState<string | null>(null);

  // Upgraded Campaign Form State (4 Promo Types + Auto/Code + Targeting + Limits)
  const [campaignName, setCampaignName] = useState<string>('');
  const [promoType, setPromoType] = useState<CampaignPromoType>('percentage');
  const [promoCodeInput, setPromoCodeInput] = useState<string>('');
  const [autoApplyFlag, setAutoApplyFlag] = useState<boolean>(true);
  const [discountValueInput, setDiscountValueInput] = useState<string>('10');
  const [buyQtyInput, setBuyQtyInput] = useState<string>('2');
  const [getFreeQtyInput, setGetFreeQtyInput] = useState<string>('1');
  const [minSpendInput, setMinSpendInput] = useState<string>('25000');
  const [targetScope, setTargetScope] = useState<'entire_cart' | 'category' | 'specific_skus'>('entire_cart');
  const [targetIdsSelected, setTargetIdsSelected] = useState<string[]>([]);
  const [eligibleTier, setEligibleTier] = useState<'all' | 'vip' | 'wholesale'>('all');
  const [budgetAllocated, setBudgetAllocated] = useState<string>('150000');
  const [maxRedemptionsInput, setMaxRedemptionsInput] = useState<string>('');
  const [allowStacking, setAllowStacking] = useState<boolean>(false);
  const [startsAtInput, setStartsAtInput] = useState<string>('');
  const [endsAtInput, setEndsAtInput] = useState<string>('');

  // Upgraded Gift Card Form State (Business-Scoped Prefix + Recipient + Expiry)
  const [giftCodeInput, setGiftCodeInput] = useState<string>(() =>
    buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix)
  );
  const [giftValueInput, setGiftValueInput] = useState<string>('25000');
  const [giftCardKind, setGiftCardKind] = useState<'gift_card' | 'promo_voucher'>('gift_card');
  const [giftRecipientName, setGiftRecipientName] = useState<string>('');
  const [giftRecipientPhone, setGiftRecipientPhone] = useState<string>('');
  const [giftExpiryDays, setGiftExpiryDays] = useState<number>(
    activeBusinessRules.giftCards.defaultExpiryDays ?? 0
  );
  const [giftIssueError, setGiftIssueError] = useState<string | null>(null);

  // Add Customer Form State
  const [custName, setCustName] = useState<string>('');
  const [custPhone, setCustPhone] = useState<string>('');
  const [custEmail, setCustEmail] = useState<string>('');
  const [custPriceTier, setCustPriceTier] = useState<'retail' | 'wholesale'>('retail');
  const [custCreditLimit, setCustCreditLimit] = useState<string>('');
  const [custCompanyOrTin, setCustCompanyOrTin] = useState<string>('');
  const [custMarketingConsent, setCustMarketingConsent] = useState<boolean>(false);
  const [confirmAnonymizeCustomerId, setConfirmAnonymizeCustomerId] = useState<string | null>(null);

  const availableBusinessCategories = useMemo(() => {
    const set = new Set<string>(activeBusiness?.categories || []);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeBusiness?.categories, products]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Deduplicated campaigns list (guarantees zero duplicate Near-Expiry Batch cards)
  const uniqueCampaigns = useMemo(
    () => deduplicateCampaignsByName(loyaltyCampaigns),
    [loyaltyCampaigns]
  );

  // Filtered customers
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  // Live KPI metrics
  const totalBudgetAllocated = uniqueCampaigns.reduce((s, c) => s + c.budgetAllocated, 0);
  const totalBudgetSpent = uniqueCampaigns.reduce((s, c) => s + c.budgetSpent, 0);
  const activeGiftCards = giftCards.filter((g) => getNormalizedGiftCardStatus(g) === 'active');
  const unusedGiftCardsBalance = activeGiftCards.reduce((s, g) => s + g.currentBalance, 0);
  const totalPointsPool = customers.reduce((s, c) => s + c.loyaltyPointsBalance, 0);
  const totalCustomerSpend = computeTotalCustomerSpend(customers);
  const avgCustomerSpend = customers.length > 0 ? Math.round(totalCustomerSpend / customers.length) : 0;

  const inspectedCustomer = customers.find((c) => c.id === inspectedCustomerId) || null;
  const historyGiftCard = giftCards.find((g) => g.id === historyGiftCardId) || null;
  const qrPreviewGiftCard = giftCards.find((g) => g.id === qrPreviewGiftCardId) || null;
  const storeName = activeBusiness?.name || currentTenant?.businessName || 'MbiteOS Store';
  const optedInCustomersCount = useMemo(
    () => customers.filter((c) => Boolean(c.marketingConsent) && !c.isAnonymized).length,
    [customers]
  );
  const isStoreOwner =
    currentUser?.role === 'owner' || currentUser?.role === 'paysyncos_internal_admin';

  const handleExportCustomerJson = (customer: typeof customers[number]) => {
    const customerOrders = orders.filter(
      (o) =>
        o.customerId === customer.id ||
        (customer.phoneNumber &&
          !customer.isAnonymized &&
          (o.customerPhone === customer.phoneNumber ||
            o.customerDetails?.phone === customer.phoneNumber))
    );
    const payload = {
      exportedAt: new Date().toISOString(),
      business: activeBusiness?.name || storeName,
      customerProfile: {
        id: customer.id,
        fullName: customer.fullName,
        phoneNumber: customer.phoneNumber,
        email: customer.email || null,
        address: customer.address || null,
        companyOrTin: customer.companyOrTin || null,
        priceTier: customer.priceTier || 'retail',
        loyaltyPointsBalance: customer.loyaltyPointsBalance,
        storeCreditBalance: customer.storeCreditBalance || 0,
        totalSpend: customer.totalSpend,
        marketingConsent: Boolean(customer.marketingConsent),
        consentUpdatedAt: customer.consentUpdatedAt || null,
        isAnonymized: Boolean(customer.isAnonymized),
      },
      receiptsHistory: customerOrders.map((o) => ({
        receiptNumber: o.receiptNumber,
        date: new Date(o.createdAt).toISOString(),
        totalAmount: o.totalAmount,
        paymentMethod: o.paymentMethod,
        status: o.status,
        items: o.items.map((it) => ({
          name: it.product.name,
          sku: it.product.sku,
          quantity: it.quantity,
          unitPrice: it.effectiveUnitPrice ?? it.product.price,
        })),
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `customer-data-${customer.id}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Exported personal data archive for ${customer.fullName}.`);
  };

  const handleConfirmAnonymize = (customerId: string) => {
    const res = anonymizeCustomer(customerId);
    setConfirmAnonymizeCustomerId(null);
    if (res.ok) {
      showToast('Personal details erased. Financial receipt totals remain intact for tax records.');
    } else if (res.error) {
      showToast(res.error);
    }
  };

  const openCreateCampaignDrawer = () => {
    setEditingCampaignId(null);
    setCampaignName('');
    setPromoType('percentage');
    setPromoCodeInput('');
    setAutoApplyFlag(true);
    setDiscountValueInput('10');
    setBuyQtyInput('2');
    setGetFreeQtyInput('1');
    setMinSpendInput('25000');
    setTargetScope('entire_cart');
    setTargetIdsSelected([]);
    setEligibleTier('all');
    setBudgetAllocated('150000');
    setMaxRedemptionsInput('');
    setAllowStacking(false);
    setStartsAtInput('');
    setEndsAtInput('');
    setCampaignDrawerOpen(true);
  };

  const openEditCampaignDrawer = (camp: LoyaltyCampaign) => {
    setEditingCampaignId(camp.id);
    setCampaignName(camp.campaignName);
    setPromoType(camp.type || 'percentage');
    setPromoCodeInput(camp.code || '');
    setAutoApplyFlag(Boolean(camp.autoApply ?? !camp.code));
    setDiscountValueInput(String(camp.discountValue ?? camp.rewardValue ?? 10));
    setBuyQtyInput(String(camp.buyQty ?? 2));
    setGetFreeQtyInput(String(camp.getFreeQty ?? 1));
    setMinSpendInput(String(camp.minSpendAmount ?? 25000));
    setTargetScope(camp.targetScope || 'entire_cart');
    setTargetIdsSelected(camp.targetIds || []);
    setEligibleTier(camp.eligibleTier || 'all');
    setBudgetAllocated(String(camp.budgetAllocated));
    setMaxRedemptionsInput(camp.maxRedemptions ? String(camp.maxRedemptions) : '');
    setAllowStacking(Boolean(camp.allowStacking));
    setStartsAtInput(camp.startsAt ? new Date(camp.startsAt).toISOString().slice(0, 10) : '');
    setEndsAtInput(camp.endsAt ? new Date(camp.endsAt).toISOString().slice(0, 10) : '');
    setCampaignDrawerOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) return;
    const numericDiscount = Math.max(0, Number(discountValueInput) || 0);
    const parsedMaxRedemptions =
      maxRedemptionsInput.trim() !== '' && Number(maxRedemptionsInput) > 0
        ? Math.floor(Number(maxRedemptionsInput))
        : undefined;
    const parsedStartsAt = startsAtInput ? new Date(`${startsAtInput}T00:00:00`).toISOString() : undefined;
    const parsedEndsAt = endsAtInput ? new Date(`${endsAtInput}T23:59:59`).toISOString() : undefined;

    const payload = {
      campaignName: campaignName.trim(),
      campaignType: 'discount_tier' as const,
      type: promoType,
      code: promoCodeInput.trim() ? promoCodeInput.trim().toUpperCase() : undefined,
      autoApply: autoApplyFlag && !promoCodeInput.trim(),
      discountValue: promoType === 'bogo_buy_x_get_y' ? 0 : Math.max(1, numericDiscount),
      buyQty: promoType === 'bogo_buy_x_get_y' ? Math.max(1, Math.floor(Number(buyQtyInput) || 2)) : undefined,
      getFreeQty:
        promoType === 'bogo_buy_x_get_y' ? Math.max(1, Math.floor(Number(getFreeQtyInput) || 1)) : undefined,
      minSpendAmount:
        promoType === 'min_spend_discount' || Number(minSpendInput) > 0
          ? Math.max(0, Number(minSpendInput) || 0) || undefined
          : undefined,
      targetScope,
      targetIds: targetScope === 'entire_cart' ? [] : targetIdsSelected,
      eligibleTier,
      budgetAllocated: Math.max(1000, Number(budgetAllocated) || 50000),
      maxRedemptions: parsedMaxRedemptions,
      allowStacking,
      startsAt: parsedStartsAt,
      endsAt: parsedEndsAt,
      rewardValue: promoType === 'bogo_buy_x_get_y' ? Math.max(1, Number(getFreeQtyInput) || 1) : Math.max(1, numericDiscount),
    };

    if (editingCampaignId) {
      await updateLoyaltyCampaign(editingCampaignId, payload);
      showToast(`Updated campaign: ${payload.campaignName}`);
    } else {
      await createLoyaltyCampaign(payload);
      showToast(`Launched campaign: ${payload.campaignName}`);
      setActiveTab('campaigns');
    }
    setCampaignDrawerOpen(false);
    setEditingCampaignId(null);
    setCampaignName('');
  };

  const handleDeleteCampaign = async (camp: LoyaltyCampaign) => {
    await deleteLoyaltyCampaign(camp.id);
    showToast(`Deleted campaign: ${camp.campaignName}`);
  };

  const handleIssueGiftCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const code =
      giftCodeInput.trim().toUpperCase() ||
      buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix);
    const val = Number(giftValueInput);
    const validation = validateGiftCardIssueAmount({
      amount: val,
      rules: activeBusinessRules,
      formatFn: formatAmount,
    });
    if (!validation.valid) {
      setGiftIssueError(validation.error || 'Enter a valid gift card amount.');
      return;
    }
    setGiftIssueError(null);
    await createGiftCard({
      code,
      initialValue: val,
      type: giftCardKind,
      recipientName: giftRecipientName.trim() || undefined,
      recipientPhone: giftRecipientPhone.trim() || undefined,
      expiresAt:
        giftExpiryDays > 0
          ? new Date(Date.now() + Math.max(7, giftExpiryDays) * 86400000)
              .toISOString()
              .slice(0, 10)
          : undefined,
    });
    showToast(`Issued ${giftCardKind === 'promo_voucher' ? 'voucher' : 'gift card'} ${code} (${formatAmount(val)})`);
    setGiftCodeInput(buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix));
    setGiftRecipientName('');
    setGiftRecipientPhone('');
    setGiftCardDrawerOpen(false);
    setActiveTab('gift_cards');
  };

  const handleConfirmTopUpGiftCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topUpGiftCardTarget) return;
    const amt = Math.max(0, Number(topUpAmountInput) || 0);
    if (amt <= 0) return;
    topUpGiftCard({
      cardIdOrCode: topUpGiftCardTarget.id,
      amount: amt,
      note: topUpNoteInput.trim() || undefined,
    });
    showToast(`Reloaded ${topUpGiftCardTarget.code} with +${formatAmount(amt)}`);
    setTopUpGiftCardTarget(null);
    setTopUpAmountInput('10000');
    setTopUpNoteInput('');
  };

  const handleSaveLoyaltyRules = (e: React.FormEvent) => {
    e.preventDefault();
    updateBusinessLoyaltyConfig({
      enabled: loyaltyRulesDraft.enabled,
      spendUnitForOnePoint: Math.max(1, Number(loyaltyRulesDraft.spendUnitForOnePoint) || 100),
      pointRedemptionValue: Math.max(0.01, Number(loyaltyRulesDraft.pointRedemptionValue) || 1),
      minPointsToRedeem: Math.max(0, Math.floor(Number(loyaltyRulesDraft.minPointsToRedeem) || 0)),
      maxCartRedemptionPercent: Math.max(
        5,
        Math.min(100, Math.floor(Number(loyaltyRulesDraft.maxCartRedemptionPercent) || 50))
      ),
    });
    setLoyaltyRulesModalOpen(false);
    showToast(`Saved Loyalty Rules for ${storeName}.`);
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custPhone.trim()) return;
    await registerOrLookupCustomer({
      fullName: custName.trim(),
      phoneNumber: custPhone.trim(),
      email: custEmail.trim(),
      companyOrTin: custCompanyOrTin.trim() || undefined,
      priceTier: custPriceTier,
      creditLimit: custCreditLimit.trim() ? Math.max(0, Number(custCreditLimit) || 0) : undefined,
      marketingConsent: custMarketingConsent,
    });
    showToast(`Added ${custName.trim()} to Customer Directory.`);
    setCustName('');
    setCustPhone('');
    setCustEmail('');
    setCustCompanyOrTin('');
    setCustPriceTier('retail');
    setCustCreditLimit('');
    setCustMarketingConsent(false);
    setAddCustomerDrawerOpen(false);
    setActiveTab('customers');
  };

  const handleCopyGiftCode = async (cardId: string, code: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // Fallback gracefully in restricted contexts
    }
    setCopiedCardId(cardId);
    showToast(`Copied voucher code ${code}`);
    setTimeout(() => setCopiedCardId((prev) => (prev === cardId ? null : prev)), 2000);
  };

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F7F7F5] text-[#09090B] pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Clean Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#09090B]">
              Customers &amp; Loyalty
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Manage your customers, reward points, discounts, and gift cards
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2">
            <button
              type="button"
              data-testid="crm-statement-btn"
              onClick={() =>
                openB2BInvoicesScreen({
                  subTab: 'credit_statements',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Statement</span>
            </button>
            <button
              type="button"
              data-testid="crm-new-invoice-btn"
              onClick={() =>
                openB2BInvoicesScreen({
                  subTab: 'all_invoices',
                  openNewInvoice: true,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Invoice</span>
            </button>
            <button
              type="button"
              data-testid="crm-configure-rules-btn"
              onClick={openBusinessRulesScreen}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-zinc-600" />
              <span>Configure Rules</span>
            </button>
            {activeBusinessRules.giftCards.enabled && (
              <button
                type="button"
                data-testid="crm-issue-giftcard-btn"
                onClick={() => {
                  setGiftCodeInput(buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix));
                  setGiftExpiryDays(activeBusinessRules.giftCards.defaultExpiryDays ?? 0);
                  setGiftIssueError(null);
                  setGiftCardDrawerOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Issue Gift Card</span>
              </button>
            )}
            <button
              type="button"
              data-testid="crm-new-campaign-btn"
              onClick={openCreateCampaignDrawer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#09090B] hover:bg-zinc-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
            >
              <Plus className="w-3.5 h-3.5 text-[#10B981]" />
              <span>New Campaign</span>
            </button>
          </div>
        </div>

        {toastMessage && (
          <div className="p-3 bg-[#10B981]/[0.08] border border-[#10B981]/25 rounded-xl flex items-center justify-between text-xs text-[#10B981] font-semibold">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-[#10B981] hover:opacity-75 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Top 4 KPI Cards */}
        <div data-testid="crm-kpi-strip" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white p-4 rounded-2xl border border-[#E4E4E7] spatial-card">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 block">
              Active Campaigns Budget
            </span>
            <div className="text-lg font-mono font-black text-[#09090B] mt-1 tabular-nums">
              {formatAmount(totalBudgetAllocated)}
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              Utilized: {formatAmount(totalBudgetSpent)}
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E4E4E7] spatial-card">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 block">
              Unused Gift Cards
            </span>
            <div className="text-lg font-mono font-black text-[#2563EB] mt-1 tabular-nums">
              {formatAmount(unusedGiftCardsBalance)}
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              {activeGiftCards.length} Active Voucher{activeGiftCards.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E4E4E7] spatial-card">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 block">
              Enrolled Customers
            </span>
            <div className="text-lg font-mono font-black text-[#10B981] mt-1 tabular-nums">
              {customers.length} Customers
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              Points Pool: {totalPointsPool.toLocaleString()} pts (
              {formatAmount(totalPointsPool * activeLoyaltyConfig.pointRedemptionValue)})
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-[#E4E4E7] spatial-card">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 block">
              Total Customer Spend
            </span>
            <div className="text-lg font-mono font-black text-[#09090B] mt-1 tabular-nums">
              {formatAmount(totalCustomerSpend)}
            </div>
            <span className="text-[11px] font-mono text-zinc-500">
              Avg: {formatAmount(avgCustomerSpend)} / customer
            </span>
          </div>
        </div>

        {/* Full-Width Single-Row 3-Tab Bar */}
        <div
          data-testid="crm-tab-bar"
          className="flex items-center justify-between border-b border-[#E4E4E7] pb-3 gap-3 overflow-x-auto"
        >
          <div className="flex items-center gap-2 flex-nowrap">
            <button
              type="button"
              data-testid="crm-tab-customers"
              onClick={() => setActiveTab('customers')}
              className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
                activeTab === 'customers'
                  ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                  : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Customers</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                  activeTab === 'customers' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] text-zinc-500'
                }`}
              >
                {customers.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="crm-tab-campaigns"
              onClick={() => setActiveTab('campaigns')}
              className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
                activeTab === 'campaigns'
                  ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                  : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Campaigns &amp; Discounts</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                  activeTab === 'campaigns' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] text-zinc-500'
                }`}
              >
                {uniqueCampaigns.length}
              </span>
            </button>

            <button
              type="button"
              data-testid="crm-tab-giftcards"
              onClick={() => setActiveTab('gift_cards')}
              className={`h-9 px-4 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-2 whitespace-nowrap border ${
                activeTab === 'gift_cards'
                  ? 'bg-[#09090B] text-white border-[#09090B] tactile-btn-shadow'
                  : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              <span>Gift Cards &amp; Vouchers</span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-md ${
                  activeTab === 'gift_cards' ? 'bg-white/15 text-white' : 'bg-[#F7F7F5] text-zinc-500'
                }`}
              >
                {giftCards.length}
              </span>
            </button>
          </div>
        </div>

        {/* TAB 1: FULL-WIDTH CUSTOMER DIRECTORY (DEFAULT) */}
        {activeTab === 'customers' && (
          <div
            data-testid="crm-customers-panel"
            className="bg-white rounded-2xl border border-[#E4E4E7] spatial-card overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#F7F7F5]/70 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">Customer Directory</h2>
                <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                  {activeLoyaltyConfig.enabled
                    ? `1 pt per ${formatAmount(activeLoyaltyConfig.spendUnitForOnePoint)} spent · 1 pt = ${formatAmount(activeLoyaltyConfig.pointRedemptionValue)} · Min ${activeLoyaltyConfig.minPointsToRedeem} pts · Cap ${activeLoyaltyConfig.maxCartRedemptionPercent}%`
                    : 'Loyalty points earning & redemption is paused for this business'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    data-testid="crm-customer-search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search name, phone, or email..."
                    className="w-56 pl-8 pr-3 py-1.5 bg-white border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  data-testid="crm-loyalty-rules-btn"
                  onClick={() => {
                    setLoyaltyRulesDraft(activeLoyaltyConfig);
                    setLoyaltyRulesModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold transition cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Loyalty Rules</span>
                </button>
                <button
                  type="button"
                  data-testid="crm-add-customer-btn"
                  onClick={() => setAddCustomerDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Add Customer</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#F7F7F5]/50 text-zinc-500 uppercase font-mono font-bold text-[10px] tracking-wider border-b border-[#E4E4E7]">
                    <th className="py-3 px-5">Customer</th>
                    <th className="py-3 px-4">Phone &amp; Email</th>
                    <th className="py-3 px-4">Tier &amp; Marketing</th>
                    <th className="py-3 px-4 text-right">Points &amp; Store Credit</th>
                    <th className="py-3 px-5 text-right">Lifetime Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-xs text-zinc-500">
                        No customers match &ldquo;{customerSearch}&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => {
                      const isWholesale = c.priceTier === 'wholesale';
                      const storeCredit = c.storeCreditBalance || 0;
                      const isOptedIn = Boolean(c.marketingConsent) && !c.isAnonymized;
                      const tierEval = evaluateCustomerLoyaltyTier(
                        c.totalSpend,
                        activeBusinessRules.loyalty.tiers
                      );
                      return (
                        <tr
                          key={c.id}
                          data-testid={`crm-customer-row-${c.id}`}
                          onClick={() => {
                            setConfirmAnonymizeCustomerId(null);
                            setInspectedCustomerId(c.id);
                          }}
                          className="hover:bg-[#F7F7F5]/70 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-5">
                            <div className="font-bold text-[#09090B] flex items-center gap-1.5 flex-wrap">
                              <span>{c.fullName}</span>
                              {tierEval.tier !== 'Regular' && (
                                <span
                                  data-testid={`crm-customer-tier-${c.id}`}
                                  className={`font-mono text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    tierEval.tier === 'VIP'
                                      ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30'
                                      : 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/30'
                                  }`}
                                >
                                  {tierEval.tier === 'VIP'
                                    ? `VIP ${tierEval.multiplier}x`
                                    : 'SILVER'}
                                </span>
                              )}
                              {c.isAnonymized && (
                                <span className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-500 border border-[#E4E4E7]">
                                  Anonymized
                                </span>
                              )}
                            </div>
                            {c.companyOrTin && (
                              <div className="text-[11px] text-zinc-500 mt-0.5">{c.companyOrTin}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-zinc-600">
                            <div>{c.phoneNumber || '—'}</div>
                            {c.email && <div className="text-zinc-400">{c.email}</div>}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                                  isWholesale
                                    ? 'bg-[#2563EB]/10 text-[#2563EB] border-[#2563EB]/25'
                                    : 'bg-[#F7F7F5] text-zinc-600 border-[#E4E4E7]'
                                }`}
                              >
                                {isWholesale ? 'WHOLESALE' : 'RETAIL'}
                              </span>
                              <span
                                data-testid={`crm-consent-badge-${c.id}`}
                                className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                                  isOptedIn
                                    ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25'
                                    : 'bg-[#F7F7F5] text-zinc-500 border-[#E4E4E7]'
                                }`}
                              >
                                {isOptedIn ? 'Opted In' : 'Receipts Only'}
                              </span>
                              {c.creditLimit && c.creditLimit > 0 ? (
                                <span className="font-mono text-[10px] text-zinc-500">
                                  Limit: {formatAmount(c.creditLimit)}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                            <div className="font-bold text-[#10B981]">
                              {c.loyaltyPointsBalance.toLocaleString()} pts
                            </div>
                            {storeCredit > 0 && (
                              <div className="text-[11px] font-bold text-[#2563EB] mt-0.5">
                                Credit: {formatAmount(storeCredit)}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono font-bold text-[#09090B] tabular-nums">
                            {formatAmount(c.totalSpend)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: FULL-WIDTH CAMPAIGNS & DISCOUNTS */}
        {activeTab === 'campaigns' && (
          <div
            data-testid="crm-campaigns-panel"
            className="bg-white rounded-2xl border border-[#E4E4E7] spatial-card overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#F7F7F5]/70 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">Campaigns &amp; Discounts</h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Active point multipliers, instant rebates, and promotional budgets applied automatically at checkout
                </p>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span
                  data-testid="crm-opted-in-audience-pill"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#10B981]/10 border border-[#10B981]/25 text-[#10B981] text-[11px] font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Messages target {optedInCustomersCount} opted-in customer
                    {optedInCustomersCount === 1 ? '' : 's'} only
                  </span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-zinc-500">
                  {uniqueCampaigns.length} campaign{uniqueCampaigns.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {uniqueCampaigns.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-xs text-zinc-500">No loyalty or discount campaigns yet.</p>
                <button
                  type="button"
                  onClick={openCreateCampaignDrawer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Create First Campaign</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E4E4E7]">
                {uniqueCampaigns.map((camp) => {
                  const health = evaluateCampaignBudgetHealth(camp);
                  const redemptionsUsed = camp.redemptionCount || 0;
                  const maxRedemptions = camp.maxRedemptions;
                  const redemptionPct =
                    maxRedemptions && maxRedemptions > 0
                      ? Math.min(100, Math.round((redemptionsUsed / maxRedemptions) * 100))
                      : 0;
                  const promoLabel =
                    camp.type === 'bogo_buy_x_get_y'
                      ? `Buy ${camp.buyQty || 2} Get ${camp.getFreeQty || 1} Free`
                      : camp.type === 'fixed_amount'
                      ? `${formatAmount(camp.discountValue ?? camp.rewardValue)} Fixed Off`
                      : camp.type === 'min_spend_discount'
                      ? `${formatAmount(camp.discountValue ?? camp.rewardValue)} Off (Min ${formatAmount(
                          camp.minSpendAmount || 0
                        )})`
                      : `${camp.discountValue ?? camp.rewardValue}% Off`;

                  return (
                    <div
                      key={camp.id}
                      data-testid={`crm-campaign-row-${camp.id}`}
                      className="p-5 hover:bg-[#F7F7F5]/40 transition-colors space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-[#09090B]">
                              {camp.campaignName}
                            </span>
                            {camp.autoApply ? (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#2563EB]/10 text-[#2563EB] border border-[#2563EB]/25 uppercase">
                                Auto-Apply
                              </span>
                            ) : camp.code ? (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#09090B] text-white uppercase">
                                Code: {camp.code}
                              </span>
                            ) : null}
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase border ${
                                camp.status === 'active'
                                  ? 'bg-[#10B981]/[0.1] text-[#10B981] border-[#10B981]/25'
                                  : camp.status === 'scheduled'
                                  ? 'bg-[#2563EB]/[0.08] text-[#2563EB] border-[#2563EB]/25'
                                  : camp.status === 'paused'
                                  ? 'bg-zinc-100 text-zinc-600 border-[#E4E4E7]'
                                  : 'bg-[#E11D48]/[0.08] text-[#E11D48] border-[#E11D48]/25'
                              }`}
                            >
                              {camp.status}
                            </span>
                            {camp.eligibleTier && camp.eligibleTier !== 'all' && (
                              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 uppercase">
                                {camp.eligibleTier} Only
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-zinc-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>
                              Rule: <strong className="text-[#09090B]">{promoLabel}</strong>
                            </span>
                            <span>
                              Scope:{' '}
                              <strong className="text-[#09090B]">
                                {camp.targetScope === 'category'
                                  ? camp.targetIds?.join(', ') || 'Selected Categories'
                                  : camp.targetScope === 'specific_skus'
                                  ? `${camp.targetIds?.length || 0} Specific SKU(s)`
                                  : 'Entire Cart'}
                              </strong>
                            </span>
                            <span>
                              Stacking:{' '}
                              <strong className="text-[#09090B]">
                                {camp.allowStacking ? 'Allowed' : 'Best Single Only'}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                          <button
                            type="button"
                            data-testid={`crm-test-campaign-pos-${camp.id}`}
                            onClick={() => navigateTo('/app/pos', 'cashier')}
                            className="px-3 py-1.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1 transition"
                          >
                            <span>Test in POS</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#10B981]" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditCampaignDrawer(camp)}
                            className="px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition"
                          >
                            <Pencil className="w-3 h-3 text-zinc-500" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updateLoyaltyCampaignStatus(
                                camp.id,
                                camp.status === 'active' ? 'paused' : 'active'
                              )
                            }
                            className="px-3 py-1.5 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition"
                          >
                            {camp.status === 'active' ? (
                              <>
                                <Pause className="w-3 h-3 text-zinc-500" />
                                <span>Pause</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 text-[#10B981]" />
                                <span>Resume</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteCampaign(camp)}
                            className="px-3 py-1.5 rounded-xl border border-[#E11D48]/25 bg-[#E11D48]/[0.05] hover:bg-[#E11D48]/[0.12] text-[#E11D48] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {/* Live Budget & Redemption Progress Bars */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="text-zinc-600">
                              Budget Utilized:{' '}
                              <strong className="text-[#09090B]">{formatAmount(camp.budgetSpent)}</strong> /{' '}
                              {formatAmount(camp.budgetAllocated)}
                            </span>
                            <span
                              className={`font-bold ${
                                health.severity === 'action_required'
                                  ? 'text-[#E11D48]'
                                  : health.severity === 'warning'
                                  ? 'text-[#2563EB]'
                                  : 'text-[#10B981]'
                              }`}
                            >
                              {health.utilizationPercent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                health.severity === 'action_required'
                                  ? 'bg-[#E11D48]'
                                  : health.severity === 'warning'
                                  ? 'bg-[#2563EB]'
                                  : 'bg-[#10B981]'
                              }`}
                              style={{ width: `${Math.min(100, health.utilizationPercent)}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="text-zinc-600">
                              POS Redemptions:{' '}
                              <strong className="text-[#09090B]">{redemptionsUsed}</strong>
                              {maxRedemptions ? ` / ${maxRedemptions} max` : ' (Unlimited)'}
                            </span>
                            {maxRedemptions ? (
                              <span className="font-bold text-[#2563EB]">{redemptionPct}%</span>
                            ) : (
                              <span className="text-zinc-400">Live Sync</span>
                            )}
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#E4E4E7] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB] transition-all"
                              style={{
                                width: `${maxRedemptions ? redemptionPct : Math.min(100, redemptionsUsed * 5)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FULL-WIDTH 3-COLUMN GIFT CARDS & VOUCHERS GRID */}
        {activeTab === 'gift_cards' && (
          <div data-testid="crm-giftcards-panel" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#09090B]">Gift Cards &amp; Vouchers</h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Scoped to {storeName} — sell or redeem directly in POS with live balance tracking and audit history
                </p>
              </div>
              <span className="font-mono text-[11px] text-zinc-500">
                {activeGiftCards.length} active · {giftCards.length - activeGiftCards.length} inactive/redeemed
              </span>
            </div>

            {giftCards.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E4E4E7] p-10 text-center space-y-3">
                <p className="text-xs text-zinc-500">
                  No gift cards or vouchers issued for {storeName} yet.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGiftCodeInput(
                      buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix)
                    );
                    setGiftExpiryDays(activeBusinessRules.giftCards.defaultExpiryDays ?? 0);
                    setGiftIssueError(null);
                    setGiftCardDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Issue First Gift Card</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {giftCards.map((gc) => {
                  const status = getNormalizedGiftCardStatus(gc);
                  const isActive = status === 'active';
                  const isRedeemed = status === 'redeemed';
                  const isFrozen = status === 'frozen';
                  const isExpired = status === 'expired';
                  const isCopied = copiedCardId === gc.id;
                  const waShareUrl = buildGiftCardWhatsAppShareUrl(gc, storeName, activeCurrencyCode);

                  return (
                    <div
                      key={gc.id}
                      data-testid={`crm-giftcard-${gc.code}`}
                      className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                        isActive
                          ? 'bg-[#09090B] border-[#09090B] text-white tactile-btn-shadow'
                          : 'bg-white border-[#E4E4E7] text-zinc-600'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                          <span
                            data-testid={`crm-giftcard-status-${gc.code}`}
                            className={`px-2 py-0.5 rounded-full font-bold uppercase border ${
                              isActive
                                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                                : isFrozen
                                ? 'bg-[#E11D48]/10 text-[#E11D48] border-[#E11D48]/30'
                                : 'bg-[#F7F7F5] text-zinc-500 border-[#E4E4E7]'
                            }`}
                          >
                            {isActive
                              ? 'Active'
                              : isFrozen
                              ? 'Frozen'
                              : isExpired
                              ? 'Expired'
                              : 'Redeemed'}
                          </span>
                          <span className="text-zinc-400">
                            Initial: {formatAmount(gc.initialValue)}
                          </span>
                        </div>

                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <div
                                className={`font-mono font-black text-base tracking-wider truncate select-all ${
                                  isActive ? 'text-white' : 'text-zinc-700'
                                } ${isRedeemed ? 'line-through' : ''}`}
                              >
                                {gc.code}
                              </div>
                            </div>

                            <div className="mt-1 text-[11px] text-zinc-400 flex items-center justify-between gap-2">
                              <span className="truncate">
                                {gc.recipientName || 'Bearer Gift Card'}
                                {gc.recipientPhone ? ` · ${gc.recipientPhone}` : ''}
                              </span>
                            </div>
                            {gc.expiresAt && (
                              <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                                Exp: {new Date(gc.expiresAt).toLocaleDateString()}
                              </div>
                            )}

                            <div className="mt-2.5">
                              <div className="text-[11px] text-zinc-400">Available Balance</div>
                              <div
                                data-testid={`crm-giftcard-balance-${gc.code}`}
                                className={`text-lg font-mono font-black tabular-nums ${
                                  isActive ? 'text-[#10B981]' : 'text-zinc-500'
                                }`}
                              >
                                {formatAmount(gc.currentBalance)}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={`View QR code for ${gc.code}`}
                            data-testid={`crm-giftcard-qr-${gc.code}`}
                            onClick={() => setQrPreviewGiftCardId(gc.id)}
                            title="Enlarge & Print QR Gift Card"
                            className="shrink-0 rounded-xl bg-white p-1 border border-[#E4E4E7] hover:border-[#2563EB] transition cursor-pointer"
                          >
                            <PaymentQrBox
                              value={gc.code}
                              size={68}
                              errorCorrectionLevel="Q"
                              quietZoneModules={3}
                              fallbackTitle="QR Unavailable"
                              className="!border-0 !p-0.5"
                            />
                          </button>
                        </div>
                      </div>

                      {/* Context-Sensitive Actions: Active vs Redeemed vs Frozen */}
                      <div
                        className={`pt-3 border-t space-y-2 ${
                          isActive ? 'border-white/15' : 'border-[#E4E4E7]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <div
                              className={`grid gap-2 ${
                                activeBusinessRules.giftCards.allowTopUpReload
                                  ? 'grid-cols-2'
                                  : 'grid-cols-1'
                              }`}
                            >
                              {activeBusinessRules.giftCards.allowTopUpReload && (
                                <button
                                  type="button"
                                  data-testid={`crm-giftcard-topup-${gc.code}`}
                                  onClick={() => {
                                    setTopUpGiftCardTarget(gc);
                                    setTopUpAmountInput('10000');
                                    setTopUpNoteInput('');
                                  }}
                                  className="py-1.5 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3 text-[#10B981]" />
                                  <span>Top Up</span>
                                </button>
                              )}
                              <button
                                type="button"
                                data-testid={`crm-giftcard-history-${gc.code}`}
                                onClick={() => setHistoryGiftCardId(gc.id)}
                                className="py-1.5 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <History className="w-3 h-3 text-[#2563EB]" />
                                <span>History ({gc.transactions?.length || 0})</span>
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopyGiftCode(gc.id, gc.code)}
                                className="flex-1 py-1.5 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                {isCopied ? (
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
                              <a
                                href={waShareUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 py-1.5 px-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>WhatsApp</span>
                              </a>
                              {canManageCards && (
                                <button
                                  type="button"
                                  data-testid={`crm-giftcard-freeze-${gc.code}`}
                                  onClick={() => freezeOrUnfreezeGiftCard(gc.id, true)}
                                  title="Freeze Gift Card"
                                  className="py-1.5 px-2.5 rounded-xl bg-[#E11D48]/15 hover:bg-[#E11D48]/25 text-[#E11D48] border border-[#E11D48]/30 text-[11px] font-semibold inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Snowflake className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </>
                        ) : isFrozen ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              data-testid={`crm-giftcard-history-${gc.code}`}
                              onClick={() => setHistoryGiftCardId(gc.id)}
                              className="flex-1 py-2 px-3 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5 text-[#2563EB]" />
                              <span>View History</span>
                            </button>
                            {canManageCards && (
                              <button
                                type="button"
                                onClick={() => freezeOrUnfreezeGiftCard(gc.id, false)}
                                className="flex-1 py-2 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <span>Unfreeze</span>
                              </button>
                            )}
                          </div>
                        ) : (
                          /* Redeemed (0.00) or Expired Card: Replace Copy & WhatsApp with View History & Reload Card */
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              data-testid={`crm-giftcard-history-${gc.code}`}
                              onClick={() => setHistoryGiftCardId(gc.id)}
                              className="flex-1 py-2 px-3 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5 text-[#2563EB]" />
                              <span>View History</span>
                            </button>
                            {activeBusinessRules.giftCards.allowTopUpReload && (
                              <button
                                type="button"
                                data-testid={`crm-giftcard-reload-${gc.code}`}
                                onClick={() => {
                                  setTopUpGiftCardTarget(gc);
                                  setTopUpAmountInput('10000');
                                  setTopUpNoteInput('Reloaded redeemed card');
                                }}
                                className="flex-1 py-2 px-3 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5 text-[#10B981]" />
                                <span>Reload Card</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* DRAWER 1: CREATE / EDIT CAMPAIGN */}
      {campaignDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCampaignId ? 'Edit Campaign' : 'New Campaign'}
          data-testid="crm-campaign-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCampaignDrawerOpen(false);
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  LOYALTY &amp; DISCOUNTS
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  {editingCampaignId ? 'Edit Campaign' : 'Create New Campaign'}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close campaign drawer"
                onClick={() => setCampaignDrawerOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCampaign} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">
                  Campaign Name *
                </label>
                <input
                  type="text"
                  required
                  data-testid="crm-campaign-name-input"
                  placeholder="e.g. Weekend 10% Off Cart or Buy 2 Get 1 Drinks"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-medium text-[#09090B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Promo Type
                  </label>
                  <select
                    data-testid="crm-campaign-type-select"
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as CampaignPromoType)}
                    className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-medium text-[#09090B]"
                  >
                    <option value="percentage">Percentage Off (%)</option>
                    <option value="fixed_amount">Fixed Amount Off ({currencySymbol})</option>
                    <option value="bogo_buy_x_get_y">Buy X Get Y Free</option>
                    <option value="min_spend_discount">Min Spend Discount</option>
                  </select>
                </div>

                {promoType !== 'bogo_buy_x_get_y' ? (
                  <div>
                    <label className="font-semibold text-[#09090B] block mb-1.5">
                      {promoType === 'percentage'
                        ? 'Discount (%)'
                        : `Discount Amount (${currencySymbol})`}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={discountValueInput}
                      onChange={(e) => setDiscountValueInput(e.target.value)}
                      className="w-full px-3 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-semibold text-[#09090B] block mb-1.5">Buy Qty</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={buyQtyInput}
                        onChange={(e) => setBuyQtyInput(e.target.value)}
                        className="w-full px-2.5 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#09090B] block mb-1.5">Get Free</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={getFreeQtyInput}
                        onChange={(e) => setGetFreeQtyInput(e.target.value)}
                        className="w-full px-2.5 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Trigger Mode: Auto-Apply vs Promo Code */}
              <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-2.5">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white border border-[#E4E4E7]">
                  <button
                    type="button"
                    onClick={() => {
                      setAutoApplyFlag(true);
                      setPromoCodeInput('');
                    }}
                    className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      autoApplyFlag && !promoCodeInput.trim()
                        ? 'bg-[#09090B] text-white'
                        : 'text-zinc-600'
                    }`}
                  >
                    Auto-Apply at POS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoApplyFlag(false);
                      if (!promoCodeInput.trim()) setPromoCodeInput('SAVE10');
                    }}
                    className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer ${
                      !autoApplyFlag || Boolean(promoCodeInput.trim())
                        ? 'bg-[#09090B] text-white'
                        : 'text-zinc-600'
                    }`}
                  >
                    Promo Code Required
                  </button>
                </div>

                {(!autoApplyFlag || promoCodeInput.trim() !== '') && (
                  <div>
                    <label className="font-semibold text-[#09090B] block mb-1">
                      Promo Code (Cashier enters at POS)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. SAVE10"
                      value={promoCodeInput}
                      onChange={(e) => {
                        const v = e.target.value.toUpperCase().replace(/\s+/g, '');
                        setPromoCodeInput(v);
                        if (v) setAutoApplyFlag(false);
                      }}
                      className="w-full px-3 py-2 font-mono font-bold uppercase border border-[#E4E4E7] rounded-xl bg-white text-[#09090B]"
                    />
                  </div>
                )}
              </div>

              {/* Targeting & Min Spend */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Applies To
                  </label>
                  <select
                    value={targetScope}
                    onChange={(e) => {
                      setTargetScope(e.target.value as 'entire_cart' | 'category' | 'specific_skus');
                      setTargetIdsSelected([]);
                    }}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] font-medium text-[#09090B]"
                  >
                    <option value="entire_cart">Entire Cart</option>
                    <option value="category">Specific Categories</option>
                    <option value="specific_skus">Specific Products (SKUs)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Min Spend ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Optional (e.g. 25000)"
                    value={minSpendInput}
                    onChange={(e) => setMinSpendInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              {targetScope === 'category' && availableBusinessCategories.length > 0 && (
                <div className="space-y-1.5">
                  <label className="font-semibold text-[#09090B] block">Select Target Categories</label>
                  <div className="flex flex-wrap gap-1.5">
                    {availableBusinessCategories.map((cat) => {
                      const active = targetIdsSelected.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            setTargetIdsSelected((prev) =>
                              active ? prev.filter((x) => x !== cat) : [...prev, cat]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                            active
                              ? 'bg-[#2563EB] text-white border-[#2563EB]'
                              : 'bg-[#F7F7F5] text-zinc-700 border-[#E4E4E7]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {targetScope === 'specific_skus' && products.length > 0 && (
                <div className="space-y-1.5">
                  <label className="font-semibold text-[#09090B] block">Select Target Products</label>
                  <div className="max-h-28 overflow-y-auto p-2 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] space-y-1">
                    {products.slice(0, 20).map((p) => {
                      const checked = targetIdsSelected.includes(p.id);
                      return (
                        <label key={p.id} className="flex items-center gap-2 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTargetIdsSelected((prev) =>
                                checked ? prev.filter((x) => x !== p.id) : [...prev, p.id]
                              )
                            }
                          />
                          <span className="truncate font-medium text-[#09090B]">{p.name}</span>
                          <span className="font-mono text-[10px] text-zinc-500 ml-auto">{p.sku}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Budget Cap ({currencySymbol}) *
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    required
                    value={budgetAllocated}
                    onChange={(e) => setBudgetAllocated(e.target.value)}
                    className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>

                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Max Redemptions (Optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Unlimited"
                    value={maxRedemptionsInput}
                    onChange={(e) => setMaxRedemptionsInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">Start Date</label>
                  <input
                    type="date"
                    value={startsAtInput}
                    onChange={(e) => setStartsAtInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">End Date</label>
                  <input
                    type="date"
                    value={endsAtInput}
                    onChange={(e) => setEndsAtInput(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">Eligible Customers</label>
                  <select
                    value={eligibleTier}
                    onChange={(e) => setEligibleTier(e.target.value as 'all' | 'vip' | 'wholesale')}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  >
                    <option value="all">All Customers</option>
                    <option value="vip">VIP / Enrolled Only</option>
                    <option value="wholesale">Wholesale Tier Only</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowStacking}
                    onChange={(e) => setAllowStacking(e.target.checked)}
                    className="rounded border-zinc-300 cursor-pointer"
                  />
                  <span className="font-semibold text-[#09090B]">Allow Stacking</span>
                </label>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCampaignDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="crm-save-campaign-btn"
                  className="px-5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
                >
                  {editingCampaignId ? 'Save Changes' : 'Launch Campaign'}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* DRAWER 2: ISSUE GIFT CARD */}
      {giftCardDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Issue Gift Card"
          data-testid="crm-giftcard-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGiftCardDrawerOpen(false);
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  GIFT CARDS &amp; VOUCHERS · {storeName}
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  Issue New Gift Card
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close gift card drawer"
                onClick={() => setGiftCardDrawerOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleIssueGiftCard} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setGiftCardKind('gift_card')}
                  className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                    giftCardKind === 'gift_card' ? 'bg-[#09090B] text-white' : 'text-zinc-600'
                  }`}
                >
                  Prepaid Gift Card
                </button>
                <button
                  type="button"
                  onClick={() => setGiftCardKind('promo_voucher')}
                  className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                    giftCardKind === 'promo_voucher' ? 'bg-[#09090B] text-white' : 'text-zinc-600'
                  }`}
                >
                  Promo Voucher
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-[#09090B]">Voucher Code *</label>
                  <button
                    type="button"
                    onClick={() =>
                      setGiftCodeInput(
                        buildGiftCardPreviewCode(activeBusinessRules.giftCards.codePrefix)
                      )
                    }
                    className="font-mono text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Generate New Code ({activeBusinessRules.giftCards.codePrefix})
                  </button>
                </div>
                <input
                  type="text"
                  required
                  data-testid="crm-issue-giftcard-code-input"
                  value={giftCodeInput}
                  onChange={(e) => setGiftCodeInput(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2.5 font-mono font-bold tracking-wider border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-[#09090B]">
                    Card Value ({currencySymbol}) *
                  </label>
                  <span className="font-mono text-[10px] text-zinc-500">
                    Range: {formatAmount(activeBusinessRules.giftCards.minIssueAmount)} –{' '}
                    {formatAmount(activeBusinessRules.giftCards.maxIssueAmount)}
                  </span>
                </div>
                <input
                  type="number"
                  min={activeBusinessRules.giftCards.minIssueAmount}
                  max={activeBusinessRules.giftCards.maxIssueAmount}
                  step={1}
                  required
                  data-testid="crm-issue-giftcard-value-input"
                  value={giftValueInput}
                  onChange={(e) => {
                    setGiftValueInput(e.target.value);
                    setGiftIssueError(null);
                  }}
                  className="w-full px-3 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
                {giftIssueError && (
                  <p className="text-[11px] font-semibold text-[#E11D48] mt-1">{giftIssueError}</p>
                )}
                <div className="flex items-center gap-1.5 pt-2 flex-wrap">
                  {[5000, 10000, 25000, 50000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setGiftValueInput(String(amt));
                        setGiftIssueError(null);
                      }}
                      className="px-2.5 py-1 text-[10px] font-mono font-bold rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] cursor-pointer"
                    >
                      {formatAmount(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Recipient Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Chidinma Okafor"
                    value={giftRecipientName}
                    onChange={(e) => setGiftRecipientName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Recipient Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. 0803..."
                    value={giftRecipientPhone}
                    onChange={(e) => setGiftRecipientPhone(e.target.value)}
                    className="w-full px-3 py-2 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">
                  Expiry Period
                </label>
                <select
                  value={giftExpiryDays}
                  onChange={(e) => setGiftExpiryDays(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                >
                  <option value={0}>Never Expires</option>
                  <option value={90}>90 Days</option>
                  <option value={180}>6 Months (180 Days)</option>
                  <option value={365}>1 Year (365 Days)</option>
                  <option value={730}>2 Years</option>
                </select>
              </div>

              <div className="pt-4 border-t border-[#E4E4E7] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setGiftCardDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
                >
                  <CreditCard className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Issue Voucher</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* DRAWER 3: ADD CUSTOMER */}
      {addCustomerDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Customer"
          data-testid="crm-add-customer-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddCustomerDrawerOpen(false);
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  CUSTOMER DIRECTORY
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  Add New Customer
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close add customer drawer"
                onClick={() => setAddCustomerDrawerOpen(false)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomer} className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chidi Okonkwo"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">Phone Number *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 08031234567"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                  className="w-full px-3 py-2.5 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">Email (Optional)</label>
                <input
                  type="email"
                  placeholder="customer@example.com"
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">
                  Company Name / TIN (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. SunPeak Energy Ltd (TIN: 20491822-0001)"
                  value={custCompanyOrTin}
                  onChange={(e) => setCustCompanyOrTin(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Price Tier
                  </label>
                  <select
                    value={custPriceTier}
                    onChange={(e) => setCustPriceTier(e.target.value as 'retail' | 'wholesale')}
                    className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B] font-semibold"
                  >
                    <option value="retail">Retail Customer</option>
                    <option value="wholesale">Wholesale / B2B Dealer</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Credit Limit ({currencySymbol} — Optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 500000"
                    value={custCreditLimit}
                    onChange={(e) => setCustCreditLimit(e.target.value)}
                    className="w-full px-3 py-2.5 font-mono border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="crm-add-marketing-consent-checkbox"
                  checked={custMarketingConsent}
                  onChange={(e) => setCustMarketingConsent(e.target.checked)}
                  className="mt-0.5 rounded border-zinc-300 cursor-pointer"
                />
                <div>
                  <div className="font-semibold text-[#09090B]">
                    Marketing Permission (SMS / WhatsApp / Email)
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    Customer agreed to receive promotions and loyalty offers. Unchecked customers receive receipts only.
                  </div>
                </div>
              </label>

              <div className="pt-4 border-t border-[#E4E4E7] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddCustomerDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-700 hover:bg-[#F7F7F5] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* DRAWER 4: CUSTOMER CRM PROFILE */}
      {inspectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Customer profile for ${inspectedCustomer.fullName}`}
          data-testid="crm-customer-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspectedCustomerId(null);
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  CUSTOMER PROFILE
                </span>
                <h3 className="text-base font-bold text-[#09090B] tracking-tight">
                  {inspectedCustomer.fullName}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close customer profile drawer"
                onClick={() => setInspectedCustomerId(null)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-5 text-xs">
              {/* Direct B2B Billing & Statements Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="crm-drawer-new-invoice-btn"
                  onClick={() => {
                    const targetId = inspectedCustomer.id;
                    setInspectedCustomerId(null);
                    openB2BInvoicesScreen({
                      subTab: 'all_invoices',
                      customerId: targetId,
                      openNewInvoice: true,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold transition cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>+ New Invoice</span>
                </button>
                <button
                  type="button"
                  data-testid="crm-drawer-statement-btn"
                  onClick={() => {
                    const targetId = inspectedCustomer.id;
                    setInspectedCustomerId(null);
                    openB2BInvoicesScreen({
                      subTab: 'credit_statements',
                      customerId: targetId,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] font-semibold transition cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Statement</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">LOYALTY POINTS</div>
                  <div className="font-mono text-lg font-extrabold text-[#10B981] mt-1 tabular-nums">
                    {inspectedCustomer.loyaltyPointsBalance.toLocaleString()} pts
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#2563EB]/[0.06] border border-[#2563EB]/25">
                  <div className="font-mono text-[10px] uppercase text-[#2563EB] font-bold">
                    STORE CREDIT
                  </div>
                  <div
                    data-testid="crm-drawer-store-credit"
                    className="font-mono text-lg font-extrabold text-[#2563EB] mt-1 tabular-nums"
                  >
                    {formatAmount(inspectedCustomer.storeCreditBalance || 0)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">LIFETIME SPEND</div>
                  <div className="font-mono text-base font-extrabold text-[#09090B] mt-1 tabular-nums">
                    {formatAmount(inspectedCustomer.totalSpend)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] uppercase text-zinc-500">POINTS VALUE</div>
                  <div className="font-mono text-base font-extrabold text-[#09090B] mt-1 tabular-nums">
                    {formatAmount(
                      inspectedCustomer.loyaltyPointsBalance * activeLoyaltyConfig.pointRedemptionValue
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#E4E4E7] space-y-2.5 font-mono">
                <div className="flex justify-between">
                  <span className="text-zinc-500">PHONE</span>
                  <span className="font-semibold text-[#09090B]">
                    {inspectedCustomer.phoneNumber || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">EMAIL</span>
                  <span className="font-semibold text-[#09090B]">
                    {inspectedCustomer.email || 'Not provided'}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-[#E4E4E7]">
                  <span className="text-zinc-500">MARKETING</span>
                  <span
                    className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${
                      inspectedCustomer.marketingConsent && !inspectedCustomer.isAnonymized
                        ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25'
                        : 'bg-[#F7F7F5] text-zinc-500 border-[#E4E4E7]'
                    }`}
                  >
                    {inspectedCustomer.marketingConsent && !inspectedCustomer.isAnonymized
                      ? 'Opted In'
                      : 'Receipts Only'}
                  </span>
                </div>
              </div>

              {/* Marketing Consent Toggle */}
              {!inspectedCustomer.isAnonymized && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-white border border-[#E4E4E7] cursor-pointer hover:bg-[#F7F7F5]/60 transition-colors">
                  <input
                    type="checkbox"
                    data-testid="crm-drawer-marketing-consent-toggle"
                    checked={Boolean(inspectedCustomer.marketingConsent)}
                    onChange={(e) => {
                      updateCustomerMarketingConsent(inspectedCustomer.id, e.target.checked);
                      showToast(
                        e.target.checked
                          ? `${inspectedCustomer.fullName} opted in to marketing offers.`
                          : `${inspectedCustomer.fullName} set to Receipts Only.`
                      );
                    }}
                    className="mt-0.5 rounded border-zinc-300 cursor-pointer"
                  />
                  <div>
                    <div className="font-semibold text-[#09090B]">
                      Marketing Permission (SMS / WhatsApp / Email)
                    </div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      {inspectedCustomer.consentUpdatedAt
                        ? `Updated ${new Date(inspectedCustomer.consentUpdatedAt).toLocaleDateString()}`
                        : 'Controls whether this customer receives promotional messages.'}
                    </div>
                  </div>
                </label>
              )}

              {/* Trade Profile: Price Tier & Credit Limit */}
              <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-3">
                <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  WHOLESALE &amp; CREDIT TRADE PROFILE
                </div>

                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">
                    Default POS Price Tier
                  </label>
                  <div className="flex p-0.5 rounded-xl bg-white border border-[#E4E4E7]">
                    <button
                      type="button"
                      onClick={() =>
                        updateCustomerTradeProfile(inspectedCustomer.id, { priceTier: 'retail' })
                      }
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        (inspectedCustomer.priceTier || 'retail') === 'retail'
                          ? 'bg-[#09090B] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      Retail Price
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCustomerTradeProfile(inspectedCustomer.id, { priceTier: 'wholesale' })
                      }
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                        inspectedCustomer.priceTier === 'wholesale'
                          ? 'bg-[#2563EB] text-white'
                          : 'text-zinc-600 hover:text-[#09090B]'
                      }`}
                    >
                      Wholesale Price
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#09090B] mb-1">
                    Credit Limit ({currencySymbol} — Max Open Debt Allowed)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={inspectedCustomer.creditLimit ?? ''}
                    onChange={(e) =>
                      updateCustomerTradeProfile(inspectedCustomer.id, {
                        creditLimit:
                          e.target.value.trim() === ''
                            ? undefined
                            : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    placeholder="No limit set (e.g. 500000)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] font-mono text-xs text-[#09090B]"
                  />
                </div>
              </div>

              {/* Store Owner-Only Privacy & Data Controls (GDPR) */}
              {isStoreOwner && (
                <div
                  data-testid="crm-privacy-data-section"
                  className="p-4 rounded-xl bg-white border border-[#E4E4E7] space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-[#09090B]" />
                    <span className="font-mono text-[10px] font-bold uppercase text-[#09090B]">
                      Privacy &amp; Data (Store Owner)
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 leading-relaxed">
                    Export this customer&apos;s stored profile and receipts or erase personal details while preserving tax &amp; revenue totals.
                  </p>

                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      data-testid="crm-export-customer-json-btn"
                      onClick={() => handleExportCustomerJson(inspectedCustomer)}
                      className="w-full py-2 px-3 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Export Customer Data (JSON)</span>
                    </button>

                    {!inspectedCustomer.isAnonymized && (
                      confirmAnonymizeCustomerId === inspectedCustomer.id ? (
                        <div className="p-3 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/30 space-y-2">
                          <div className="text-[11px] font-semibold text-[#E11D48]">
                            Replace name, phone, email, and address with &ldquo;Anonymous Customer&rdquo;? Receipt totals stay intact for tax records.
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmAnonymizeCustomerId(null)}
                              className="flex-1 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-zinc-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              data-testid="crm-confirm-anonymize-btn"
                              onClick={() => handleConfirmAnonymize(inspectedCustomer.id)}
                              className="flex-1 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Confirm Anonymize
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          data-testid="crm-erase-anonymize-btn"
                          onClick={() => setConfirmAnonymizeCustomerId(inspectedCustomer.id)}
                          className="w-full py-2 px-3 rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/[0.05] hover:bg-[#E11D48]/[0.1] text-[#E11D48] font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Erase / Anonymize Personal Data</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setInspectedCustomerId(null);
                  navigateTo('/app/pos', 'cashier');
                }}
                className="w-full py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer tactile-btn-shadow"
              >
                Ring Sale for Customer in POS →
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MODAL: LOYALTY RULES CONFIGURATION (PER BUSINESS) */}
      {loyaltyRulesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="crm-loyalty-rules-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E4E7]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                  LOYALTY ENGINE · {storeName}
                </span>
                <h3 className="text-base font-bold text-[#09090B] mt-0.5">
                  Configure Loyalty Points Rules
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLoyaltyRulesModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLoyaltyRules} className="space-y-3.5 text-xs">
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] cursor-pointer">
                <div>
                  <div className="font-bold text-[#09090B]">Enable Loyalty Points</div>
                  <div className="text-[11px] text-zinc-500">
                    Automatically award &amp; redeem points on POS sales for this business.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={loyaltyRulesDraft.enabled}
                  onChange={(e) =>
                    setLoyaltyRulesDraft((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="rounded cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1">
                    Spend for 1 Point ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={loyaltyRulesDraft.spendUnitForOnePoint}
                    onChange={(e) =>
                      setLoyaltyRulesDraft((prev) => ({
                        ...prev,
                        spendUnitForOnePoint: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1">
                    1 Point Value ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={loyaltyRulesDraft.pointRedemptionValue}
                    onChange={(e) =>
                      setLoyaltyRulesDraft((prev) => ({
                        ...prev,
                        pointRedemptionValue: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1">
                    Minimum Points to Redeem
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={loyaltyRulesDraft.minPointsToRedeem}
                    onChange={(e) =>
                      setLoyaltyRulesDraft((prev) => ({
                        ...prev,
                        minPointsToRedeem: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1">
                    Max % of Cart Payable
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={100}
                    required
                    value={loyaltyRulesDraft.maxCartRedemptionPercent}
                    onChange={(e) =>
                      setLoyaltyRulesDraft((prev) => ({
                        ...prev,
                        maxCartRedemptionPercent: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setLoyaltyRulesModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E4E7] text-zinc-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="crm-save-loyalty-rules-btn"
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-bold cursor-pointer"
                >
                  Save Rules
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER: GIFT CARD TRANSACTION HISTORY & VOID/FREEZE AUDIT */}
      {historyGiftCard && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="crm-giftcard-history-drawer"
          className="fixed inset-0 z-50 bg-[#09090B]/45 backdrop-blur-[2px] flex justify-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setHistoryGiftCardId(null);
              setConfirmVoidCardId(null);
            }
          }}
        >
          <aside className="w-full max-w-md h-full bg-white border-l border-[#E4E4E7] shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  GIFT CARD AUDIT TRAIL
                </span>
                <h3 className="text-base font-mono font-bold text-[#09090B]">
                  {historyGiftCard.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHistoryGiftCardId(null);
                  setConfirmVoidCardId(null);
                }}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                  <div className="font-mono text-[10px] text-zinc-500 uppercase">INITIAL VALUE</div>
                  <div className="font-mono text-base font-bold text-[#09090B] mt-0.5">
                    {formatAmount(historyGiftCard.initialValue)}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25">
                  <div className="font-mono text-[10px] text-[#10B981] uppercase font-bold">
                    AVAILABLE BALANCE
                  </div>
                  <div className="font-mono text-base font-extrabold text-[#10B981] mt-0.5">
                    {formatAmount(historyGiftCard.currentBalance)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                  IMMUTABLE TRANSACTIONS ({historyGiftCard.transactions?.length || 0})
                </div>
                {(historyGiftCard.transactions || []).length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-500">
                    No redemptions or top-ups logged yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E4E4E7] rounded-xl border border-[#E4E4E7] overflow-hidden">
                    {(historyGiftCard.transactions || []).map((tx) => {
                      const isPositive =
                        tx.type === 'issued' ||
                        tx.type === 'top_up' ||
                        tx.type === 'refund_restored';
                      const absAmt = Math.abs(Number(tx.amount) || 0);
                      return (
                        <div key={tx.id} className="p-3 bg-white flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-bold text-[#09090B] capitalize">
                              {tx.type.replace(/_/g, ' ')}
                              {tx.receiptId && (
                                <span className="ml-1.5 font-mono text-[10px] text-[#2563EB]">
                                  {tx.receiptId}
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-zinc-500 mt-0.5">
                              {tx.note || 'Balance updated'} ·{' '}
                              {new Date(tx.timestamp).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <div
                              className={`font-bold ${
                                isPositive ? 'text-[#10B981]' : 'text-[#E11D48]'
                              }`}
                            >
                              {isPositive ? '+' : '-'}
                              {formatAmount(absAmt)}
                            </div>
                            <div className="text-[10px] text-zinc-500">
                              Bal: {formatAmount(tx.balanceAfter)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {canManageCards && getNormalizedGiftCardStatus(historyGiftCard) !== 'frozen' && (
                <div className="pt-3 border-t border-[#E4E4E7] space-y-2">
                  {confirmVoidCardId === historyGiftCard.id ? (
                    <div className="p-3 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/30 space-y-2">
                      <p className="text-[11px] font-semibold text-[#E11D48]">
                        Voiding zeroes out the remaining balance and freezes this card permanently.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmVoidCardId(null)}
                          className="flex-1 py-1.5 rounded-lg border border-[#E4E4E7] bg-white text-zinc-700 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            voidGiftCard(historyGiftCard.id);
                            setConfirmVoidCardId(null);
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-[#E11D48] text-white font-bold cursor-pointer"
                        >
                          Confirm Void
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmVoidCardId(historyGiftCard.id)}
                      className="w-full py-2 rounded-xl border border-[#E11D48]/30 bg-[#E11D48]/[0.05] hover:bg-[#E11D48]/[0.1] text-[#E11D48] font-semibold cursor-pointer"
                    >
                      Void Card &amp; Zero Balance
                    </button>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* MODAL: TOP UP / RELOAD GIFT CARD */}
      {topUpGiftCardTarget && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="crm-giftcard-topup-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between pb-2.5 border-b border-[#E4E4E7]">
              <div>
                <span className="font-mono text-[10px] font-bold uppercase text-[#2563EB]">
                  RELOAD GIFT CARD
                </span>
                <h3 className="text-base font-mono font-bold text-[#09090B]">
                  {topUpGiftCardTarget.code}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTopUpGiftCardTarget(null)}
                className="p-1 text-zinc-400 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmTopUpGiftCard} className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] font-mono">
                <span className="text-zinc-500">Current Balance</span>
                <strong className="text-[#09090B]">
                  {formatAmount(topUpGiftCardTarget.currentBalance)}
                </strong>
              </div>
              <div>
                <label className="font-semibold text-[#09090B] block mb-1">
                  Top-Up Amount ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={topUpAmountInput}
                  onChange={(e) => setTopUpAmountInput(e.target.value)}
                  className="w-full px-3 py-2 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                />
              </div>
              <div>
                <label className="font-semibold text-[#09090B] block mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Cash reload at counter"
                  value={topUpNoteInput}
                  onChange={(e) => setTopUpNoteInput(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] text-[#09090B]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => setTopUpGiftCardTarget(null)}
                  className="px-3.5 py-2 rounded-xl border border-[#E4E4E7] text-zinc-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#09090B] text-white font-bold cursor-pointer"
                >
                  Confirm Reload
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SCANNABLE & PRINTABLE QR CODE PREVIEW FOR GIFT CARD */}
      {qrPreviewGiftCard && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="crm-giftcard-qr-modal"
          className="fixed inset-0 z-50 bg-[#09090B]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrPreviewGiftCardId(null);
          }}
        >
          <div
            ref={giftCardPrintableRef}
            className="bg-white rounded-2xl border border-[#E4E4E7] max-w-sm w-full p-6 shadow-2xl text-center space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] font-bold uppercase text-zinc-500">
                {storeName} GIFT CARD
              </span>
              <button
                type="button"
                onClick={() => setQrPreviewGiftCardId(null)}
                className="p-1 text-zinc-400 hover:text-[#09090B] cursor-pointer print:hidden"
                aria-label="Close gift card QR preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center">
              <PaymentQrBox
                value={qrPreviewGiftCard.code}
                size={180}
                errorCorrectionLevel="Q"
                fallbackTitle="Gift Card QR Unavailable"
                label={`Scan at POS counter · EC Level Q`}
              />
            </div>

            <div className="space-y-1">
              <div className="font-mono text-base font-black text-[#09090B] tracking-wider select-all">
                {qrPreviewGiftCard.code}
              </div>
              <div className="font-mono text-sm font-bold text-[#10B981]">
                Balance: {formatAmount(qrPreviewGiftCard.currentBalance)}
              </div>
              {qrPreviewGiftCard.recipientName && (
                <div className="text-xs text-zinc-500">
                  {qrPreviewGiftCard.recipientName}
                </div>
              )}
              <p className="text-[11px] text-zinc-500 pt-1">
                No camera? Cashiers can enter <span className="font-mono font-semibold text-[#09090B]">{qrPreviewGiftCard.code}</span> manually in POS Gift Cards.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 print:hidden">
              <button
                type="button"
                onClick={() => handleCopyGiftCode(qrPreviewGiftCard.id, qrPreviewGiftCard.code)}
                className="py-2 px-3 rounded-xl border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedCardId === qrPreviewGiftCard.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
              <button
                type="button"
                data-testid="crm-giftcard-print-btn"
                onClick={() => {
                  triggerIsolatedDomPrint({
                    sourceElement: giftCardPrintableRef.current,
                    pageCssRule: '@page { size: 80mm auto; margin: 4mm; }',
                    contentWidthCss: '76mm',
                  });
                }}
                className="py-2 px-3 rounded-xl border border-[#E4E4E7] bg-white hover:bg-[#F7F7F5] text-[#09090B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Print Card</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setQrPreviewGiftCardId(null)}
              className="w-full py-2 rounded-xl bg-[#09090B] text-white text-xs font-bold cursor-pointer print:hidden"
            >
              Close Preview
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
