import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Gift,
  MessageCircle,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePaySync } from '../context/PaySyncContext';
import {
  LOYALTY_POINT_NAIRA_VALUE,
  buildGiftCardWhatsAppShareUrl,
  computeTotalCustomerSpend,
  deduplicateCampaignsByName,
  evaluateCampaignBudgetHealth,
  generateGiftCardCode,
} from '../utils/autopilotAndRewardsLogic';
import { LoyaltyCampaign } from '../types/paysync';
import { getCurrencySymbol } from '../utils/formatMoney';

type CrmTab = 'customers' | 'campaigns' | 'gift_cards';

export const LoyaltyCampaignsScreen: React.FC = () => {
  const {
    loyaltyCampaigns,
    createLoyaltyCampaign,
    updateLoyaltyCampaign,
    deleteLoyaltyCampaign,
    updateLoyaltyCampaignStatus,
    giftCards,
    createGiftCard,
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

  // Campaign Form State
  const [campaignName, setCampaignName] = useState<string>('');
  const [campaignType, setCampaignType] = useState<'points_multiplier' | 'discount_tier' | 'gift_card'>(
    'points_multiplier'
  );
  const [budgetAllocated, setBudgetAllocated] = useState<string>('150000');
  const [rewardValue, setRewardValue] = useState<string>('2');

  // Gift Card Form State
  const [giftCodeInput, setGiftCodeInput] = useState<string>(() => generateGiftCardCode('GIFT-EKO'));
  const [giftValueInput, setGiftValueInput] = useState<string>('25000');

  // Add Customer Form State
  const [custName, setCustName] = useState<string>('');
  const [custPhone, setCustPhone] = useState<string>('');
  const [custEmail, setCustEmail] = useState<string>('');
  const [custPriceTier, setCustPriceTier] = useState<'retail' | 'wholesale'>('retail');
  const [custCreditLimit, setCustCreditLimit] = useState<string>('');
  const [custCompanyOrTin, setCustCompanyOrTin] = useState<string>('');
  const [custMarketingConsent, setCustMarketingConsent] = useState<boolean>(false);
  const [confirmAnonymizeCustomerId, setConfirmAnonymizeCustomerId] = useState<string | null>(null);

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
  const activeGiftCards = giftCards.filter((g) => !g.isRedeemed && g.currentBalance > 0);
  const unusedGiftCardsBalance = activeGiftCards.reduce((s, g) => s + g.currentBalance, 0);
  const totalPointsPool = customers.reduce((s, c) => s + c.loyaltyPointsBalance, 0);
  const totalCustomerSpend = computeTotalCustomerSpend(customers);
  const avgCustomerSpend = customers.length > 0 ? Math.round(totalCustomerSpend / customers.length) : 0;

  const inspectedCustomer = customers.find((c) => c.id === inspectedCustomerId) || null;
  const storeName = currentTenant?.businessName || activeBusiness?.name || 'MbiteOS Store';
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
    setCampaignType('points_multiplier');
    setBudgetAllocated('150000');
    setRewardValue('2');
    setCampaignDrawerOpen(true);
  };

  const openEditCampaignDrawer = (camp: LoyaltyCampaign) => {
    setEditingCampaignId(camp.id);
    setCampaignName(camp.campaignName);
    setCampaignType(camp.campaignType);
    setBudgetAllocated(String(camp.budgetAllocated));
    setRewardValue(String(camp.rewardValue));
    setCampaignDrawerOpen(true);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignName.trim()) return;
    const payload = {
      campaignName: campaignName.trim(),
      campaignType,
      budgetAllocated: Math.max(5000, Number(budgetAllocated) || 50000),
      rewardValue: Math.max(1, Number(rewardValue) || 2),
    };

    if (editingCampaignId) {
      await updateLoyaltyCampaign(editingCampaignId, payload);
      showToast(`Updated campaign: ${payload.campaignName}`);
    } else {
      await createLoyaltyCampaign(payload);
      showToast(`Created campaign: ${payload.campaignName}`);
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
    const code = giftCodeInput.trim().toUpperCase() || generateGiftCardCode('GIFT-EKO');
    const val = Math.max(1000, Number(giftValueInput) || 10000);
    await createGiftCard({
      code,
      initialValue: val,
    });
    showToast(`Issued gift card ${code} (${formatAmount(val)})`);
    setGiftCodeInput(generateGiftCardCode('GIFT-EKO'));
    setGiftCardDrawerOpen(false);
    setActiveTab('gift_cards');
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="crm-issue-giftcard-btn"
              onClick={() => {
                setGiftCodeInput(generateGiftCardCode('GIFT-EKO'));
                setGiftCardDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F7F5] text-[#09090B] border border-[#E4E4E7] rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Issue Gift Card</span>
            </button>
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
              Points Pool: {totalPointsPool.toLocaleString()} pts ({formatAmount(totalPointsPool * LOYALTY_POINT_NAIRA_VALUE)})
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
                  1 pt per {formatAmount(100)} spent · 1 pt = {formatAmount(LOYALTY_POINT_NAIRA_VALUE)} discount (1% cashback)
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
                    className="w-60 pl-8 pr-3 py-1.5 bg-white border border-[#E4E4E7] rounded-xl text-xs text-[#09090B] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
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
                            <div className="font-bold text-[#09090B] flex items-center gap-1.5">
                              <span>{c.fullName}</span>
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
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#F7F7F5] border border-[#E4E4E7] text-zinc-700 uppercase">
                              {camp.campaignType === 'points_multiplier'
                                ? 'Points Multiplier'
                                : camp.campaignType === 'discount_tier'
                                  ? 'Instant Discount'
                                  : 'Gift Card Pool'}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase border ${
                                camp.status === 'active'
                                  ? 'bg-[#10B981]/[0.1] text-[#10B981] border-[#10B981]/25'
                                  : camp.status === 'paused'
                                    ? 'bg-zinc-100 text-zinc-600 border-[#E4E4E7]'
                                    : 'bg-[#E11D48]/[0.08] text-[#E11D48] border-[#E11D48]/25'
                              }`}
                            >
                              {camp.status}
                            </span>
                          </div>
                          <div className="text-xs font-mono text-zinc-500 mt-1">
                            Reward Rule:{' '}
                            <strong className="text-[#09090B]">
                              {camp.campaignType === 'points_multiplier'
                                ? `${camp.rewardValue}x points per ${formatAmount(100)} spent`
                                : camp.campaignType === 'discount_tier'
                                  ? `${camp.rewardValue}% instant discount`
                                  : `${formatAmount(camp.rewardValue)} gift voucher`}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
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

                      {/* Budget Utilization Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono">
                          <span className="text-zinc-600">
                            Spent: <strong className="text-[#09090B]">{formatAmount(camp.budgetSpent)}</strong> /{' '}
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
                            {health.utilizationPercent}% used ({formatAmount(health.remainingBudget)} left)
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
                  Copy a code or share via WhatsApp — customers can redeem balances directly at POS checkout
                </p>
              </div>
              <span className="font-mono text-[11px] text-zinc-500">
                {activeGiftCards.length} active · {giftCards.length - activeGiftCards.length} redeemed
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {giftCards.map((gc) => {
                const isRedeemed = gc.isRedeemed || gc.currentBalance <= 0;
                const isCopied = copiedCardId === gc.id;
                const waShareUrl = buildGiftCardWhatsAppShareUrl(gc, storeName);

                return (
                  <div
                    key={gc.id}
                    data-testid={`crm-giftcard-${gc.code}`}
                    className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 transition ${
                      isRedeemed
                        ? 'bg-white border-[#E4E4E7] text-zinc-500'
                        : 'bg-[#09090B] border-[#09090B] text-white tactile-btn-shadow'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold uppercase border ${
                            isRedeemed
                              ? 'bg-[#F7F7F5] text-zinc-500 border-[#E4E4E7]'
                              : 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                          }`}
                        >
                          {isRedeemed ? 'Redeemed' : 'Active'}
                        </span>
                        <span className={isRedeemed ? 'text-zinc-400' : 'text-zinc-400'}>
                          Initial: {formatAmount(gc.initialValue)}
                        </span>
                      </div>

                      <div>
                        <div
                          className={`font-mono font-black text-base tracking-wider ${
                            isRedeemed ? 'text-zinc-700 line-through' : 'text-white'
                          }`}
                        >
                          {gc.code}
                        </div>
                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-[11px] text-zinc-400">Available Balance</span>
                          <span
                            className={`text-lg font-mono font-black tabular-nums ${
                              isRedeemed ? 'text-zinc-500' : 'text-[#10B981]'
                            }`}
                          >
                            {formatAmount(gc.currentBalance)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div
                      className={`pt-3 border-t flex items-center gap-2 ${
                        isRedeemed ? 'border-[#E4E4E7]' : 'border-white/15'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleCopyGiftCode(gc.id, gc.code)}
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          isRedeemed
                            ? 'bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] border border-[#E4E4E7]'
                            : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                        }`}
                      >
                        {isCopied ? (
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

                      <a
                        href={waShareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                          isRedeemed
                            ? 'bg-white hover:bg-[#F7F7F5] text-zinc-600 border border-[#E4E4E7]'
                            : 'bg-[#10B981] hover:bg-emerald-600 text-white'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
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
                  placeholder="e.g. Month-End Payday 2x Points"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-medium text-[#09090B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    Campaign Type
                  </label>
                  <select
                    value={campaignType}
                    onChange={(e) => setCampaignType(e.target.value as any)}
                    className="w-full px-3 py-2.5 border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none font-medium text-[#09090B]"
                  >
                    <option value="points_multiplier">Points Multiplier (2x/3x)</option>
                    <option value="discount_tier">Instant Discount (%)</option>
                    <option value="gift_card">Gift Card Pool</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-[#09090B] block mb-1.5">
                    {campaignType === 'points_multiplier'
                      ? 'Points Multiplier (x)'
                      : campaignType === 'discount_tier'
                        ? 'Discount (%)'
                        : `Voucher Value (${currencySymbol})`}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={rewardValue}
                    onChange={(e) => setRewardValue(e.target.value)}
                    className="w-full px-3 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">
                  Campaign Budget Cap ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  min={5000}
                  step={5000}
                  required
                  value={budgetAllocated}
                  onChange={(e) => setBudgetAllocated(e.target.value)}
                  className="w-full px-3 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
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
                  GIFT CARDS &amp; VOUCHERS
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
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-semibold text-[#09090B]">Voucher Code *</label>
                  <button
                    type="button"
                    onClick={() => setGiftCodeInput(generateGiftCardCode('GIFT-EKO'))}
                    className="font-mono text-[10px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Generate New Code
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={giftCodeInput}
                  onChange={(e) => setGiftCodeInput(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2.5 font-mono font-bold tracking-wider border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
              </div>

              <div>
                <label className="font-semibold text-[#09090B] block mb-1.5">
                  Card Value ({currencySymbol}) *
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  required
                  value={giftValueInput}
                  onChange={(e) => setGiftValueInput(e.target.value)}
                  className="w-full px-3 py-2.5 font-mono font-bold border border-[#E4E4E7] rounded-xl bg-[#F7F7F5] focus:bg-white focus:border-[#2563EB] focus:outline-none text-[#09090B]"
                />
                <div className="flex items-center gap-1.5 pt-2 flex-wrap">
                  {[10000, 25000, 50000, 100000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setGiftValueInput(String(amt))}
                      className="px-2.5 py-1 text-[10px] font-mono font-bold rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-zinc-200/70 text-[#09090B] cursor-pointer"
                    >
                      {formatAmount(amt)}
                    </button>
                  ))}
                </div>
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
                    {formatAmount(inspectedCustomer.loyaltyPointsBalance * LOYALTY_POINT_NAIRA_VALUE)}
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
    </div>
  );
};
