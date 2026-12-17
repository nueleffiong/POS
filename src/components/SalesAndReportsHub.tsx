import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Search,
  Download,
  Printer,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  Send,
  X,
  FileText,
  Smartphone,
  Pill,
  MessageSquare,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { useMbiteCore } from '../context/MbiteCoreContext';
import { useI18n } from '../context/I18nContext';
import { CashierShift, Order } from '../types/paysync';
import {
  AnalyticsTimeframePreset,
  aggregateShiftItemsSold,
  computeCashierLeaderboard,
  computeMultiPeriodAnalytics,
  exportAnalyticsBundleCsv,
  exportShiftItemsCsv,
  exportShiftZReportPdf,
  formatAnalyticsYAxisTick,
  formatPeriodComparison,
  getOrderChannel,
  getOrderDisplayStatus,
  getPreviousPeriodRange,
  resolvePeriodRange,
} from '../utils/salesShiftAnalyticsLogic';
import { formatDeviceSerialLines } from '../utils/mbiteUpgradesLogic';
import {
  buildQuoteWhatsAppUrl,
  buildSecurePdfWhatsAppDispatchUrl,
  downloadQuotePdf,
  downloadReceiptPdf,
  downloadWaybillPdf,
} from '../utils/receiptPdfGenerator';
import {
  buildReceiptCustomerDisplayRows,
  resolveOrderCustomerDetails,
} from '../utils/receiptCustomerLogic';
import { DailyExpiringSoonReportView } from './DailyExpiringSoonReportView';
import { ReturnItemsModal } from './ReturnItemsModal';
import { ManagerOverrideModal } from './ManagerOverrideModal';
import { formatCardPaymentStamp } from '../services/stripeTerminalAdapter';
import { getCurrencySymbol } from '../utils/formatMoney';

type HubTab =
  | 'overview'
  | 'staff_shifts'
  | 'receipts'
  | 'quotes'
  | 'expiring_soon';
type SimpleTimeFilter = 'today' | 'yesterday' | 'week_7d' | 'month_30d' | 'year_12m' | 'custom';
type SimplePaymentFilter = 'all' | 'cash' | 'transfer' | 'card' | 'online';

interface SalesAndReportsHubProps {
  defaultTab?: HubTab;
  showTerminalSetupAction?: () => void;
}

function formatShiftTimeRange(openedAt: number, closedAt?: number): string {
  const start = new Date(openedAt);
  const now = new Date();
  const isToday =
    start.getFullYear() === now.getFullYear() &&
    start.getMonth() === now.getMonth() &&
    start.getDate() === now.getDate();

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    start.getFullYear() === yesterday.getFullYear() &&
    start.getMonth() === yesterday.getMonth() &&
    start.getDate() === yesterday.getDate();

  const dayPrefix = isToday
    ? 'Today'
    : isYesterday
    ? 'Yesterday'
    : start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const startTime = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const endTime = closedAt
    ? new Date(closedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : 'Now';

  return `${dayPrefix}, ${startTime} – ${endTime}`;
}

function formatPlainPaymentMethod(order: Order): string {
  if (getOrderChannel(order) === 'mbite_storefront') return 'Online Store';
  switch (order.paymentMethod) {
    case 'cash':
      return 'Cash';
    case 'bank_transfer':
    case 'squad_transfer':
    case 'nibss_transfer':
    case 'wire_ach':
    case 'pesalink':
    case 'ghipss_instant':
      return 'Transfer';
    case 'split':
      return 'Split Pay';
    default:
      return 'Card';
  }
}

function formatPlainDateTime(ts: number): string {
  const d = new Date(ts);
  const datePart = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timePart = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${datePart}, ${timePart}`;
}

function renderMoneyWithMutedDecimals(
  formatted: string,
  decimalClassName = 'text-zinc-400 dark:text-zinc-500 text-[0.75em] font-semibold'
): React.ReactNode {
  const match = formatted.match(/^(.*?)(\.\d{2})$/);
  if (!match) return formatted;
  return (
    <>
      <span>{match[1]}</span>
      <span className={decimalClassName}>{match[2]}</span>
    </>
  );
}

export const SalesAndReportsHub: React.FC<SalesAndReportsHubProps> = ({
  defaultTab = 'overview',
  showTerminalSetupAction,
}) => {
  const {
    currentUser,
    currentTenant,
    activeBranch,
    orders,
    offlineQueue,
    products,
    cashierShifts,
    storeProfileVertical,
    formatAmount,
    setReceiptModalOrder,
    voidOrRefundOrder,
    quotes,
    convertQuoteToSaleCart,
    navigateTo,
    settlementAccounts,
    dailyExpiringSoonReport,
    unacknowledgedExpiryCount,
    openOwnerExpiryReportRequested,
    clearOwnerExpiryReportRequest,
    activeBusiness,
    activeBusinessRules,
    activeGlobalCountry,
    activeCurrencyCode,
  } = useMbiteCore();

  const { t, uiLanguage, receiptLanguage } = useI18n();
  const currencySymbol = getCurrencySymbol(activeCurrencyCode);
  const [voidPinPromptOpen, setVoidPinPromptOpen] = useState(false);

  const role = currentUser?.role || 'owner';
  const isCashierOnly = role === 'cashier';
  const isStoreOwner = role === 'owner' || role === 'paysyncos_internal_admin';
  const canRefundSales =
    role === 'owner' ||
    role === 'manager' ||
    role === 'supervisor' ||
    role === 'paysyncos_internal_admin' ||
    !activeBusinessRules.posGuardrails.pinRequiredFor.voidSale;

  // Primary navigation & time filter
  const [activeTab, setActiveTab] = useState<HubTab>(() => {
    if (openOwnerExpiryReportRequested) return 'expiring_soon';
    return defaultTab;
  });

  useEffect(() => {
    if (openOwnerExpiryReportRequested) {
      setActiveTab('expiring_soon');
      clearOwnerExpiryReportRequest();
    }
  }, [openOwnerExpiryReportRequested, clearOwnerExpiryReportRequest]);
  const [timeFilter, setTimeFilter] = useState<SimpleTimeFilter>('month_30d');
  const [customStart, setCustomStart] = useState<string>(
    new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(new Date().toISOString().slice(0, 10));

  // Overview state
  const [showAllTopItems, setShowAllTopItems] = useState<boolean>(false);
  const [imeiLookupQuery, setImeiLookupQuery] = useState<string>('');
  const [selectedChartPoint, setSelectedChartPoint] = useState<{
    label: string;
    revenue: number;
    transactions: number;
  } | null>(null);

  // Staff & Shifts state
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [expandedShiftId, setExpandedShiftId] = useState<string | null>(null);

  // All Receipts state
  const [receiptSearch, setReceiptSearch] = useState<string>('');
  const [paymentFilter, setPaymentFilter] = useState<SimplePaymentFilter>('all');
  const [rxOnlyFilter, setRxOnlyFilter] = useState<boolean>(false);
  const [viewingReceiptId, setViewingReceiptId] = useState<string | null>(null);
  const [returningReceipt, setReturningReceipt] = useState<Order | null>(null);
  const [whatsAppCopiedMsg, setWhatsAppCopiedMsg] = useState<string | null>(null);
  const [showRefundBox, setShowRefundBox] = useState<boolean>(false);
  const [refundReason, setRefundReason] = useState<string>('');
  const [refundError, setRefundError] = useState<string | null>(null);

  // Header action state (WhatsApp Summary & Export Report)
  const [whatsAppSummaryOpen, setWhatsAppSummaryOpen] = useState<boolean>(false);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [exportConfirmed, setExportConfirmed] = useState<boolean>(false);
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<'all' | 'open' | 'converted'>('all');
  const [quoteToastMsg, setQuoteToastMsg] = useState<string | null>(null);

  // Combined live + offline orders (newest first)
  const allCombinedOrders = useMemo(() => {
    const map = new Map<string, Order>();
    for (const o of offlineQueue) map.set(o.id, { ...o, isOffline: true });
    for (const o of orders) map.set(o.id, o);
    return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
  }, [orders, offlineQueue]);

  // RBAC-scoped shifts & orders
  const scopedShifts = useMemo(() => {
    if (!isCashierOnly) return cashierShifts;
    const myId = currentUser?.id || '';
    const myName = (currentUser?.name || '').toLowerCase();
    return cashierShifts.filter(
      (s) => s.cashierId === myId || s.cashierName.toLowerCase() === myName
    );
  }, [cashierShifts, isCashierOnly, currentUser]);

  const scopedOrders = useMemo(() => {
    if (!isCashierOnly) return allCombinedOrders;
    const myId = currentUser?.id || '';
    const myName = (currentUser?.name || '').toLowerCase();
    return allCombinedOrders.filter(
      (o) =>
        o.cashierId === myId ||
        o.cashierName.replace(/\s*\(Shift.*?\)\s*/gi, '').trim().toLowerCase() === myName
    );
  }, [allCombinedOrders, isCashierOnly, currentUser]);

  // Analytics snapshot for selected time filter
  const snapshot = useMemo(() => {
    return computeMultiPeriodAnalytics({
      orders: scopedOrders,
      products,
      preset: timeFilter as AnalyticsTimeframePreset,
      customStart,
      customEnd,
      channelFilter: 'all',
      cashierFilter: 'all',
    });
  }, [scopedOrders, products, timeFilter, customStart, customEnd]);

  // Payment totals for Money Split & How Customers Paid
  const paymentBreakdown = useMemo(() => {
    const byId = new Map(snapshot.paymentRails.map((r) => [r.id, r]));
    const cash = byId.get('cash')?.amount || 0;
    const transfer = byId.get('bankTransfer')?.amount || 0;
    const card = byId.get('cardPos')?.amount || 0;
    const online = byId.get('storefrontEscrow')?.amount || 0;
    const vouchers = byId.get('voucher')?.amount || 0;
    const total = cash + transfer + card + online + vouchers;
    const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

    const splitRows = [
      { id: 'transfer', label: 'Transfer', amount: transfer, color: '#2563EB' },
      { id: 'card_online', label: 'Card/Online', amount: card + online, color: '#10B981' },
      { id: 'cash', label: 'Cash', amount: cash, color: '#09090B' },
    ].sort((a, b) => b.amount - a.amount);

    return {
      cash,
      transfer,
      card,
      online,
      vouchers,
      cardAndOnline: card + online,
      splitRows,
      rows: [
        { id: 'cash', label: 'Cash', amount: cash, pct: pct(cash), color: '#09090B' },
        { id: 'transfer', label: 'Bank Transfer', amount: transfer, pct: pct(transfer), color: '#2563EB' },
        { id: 'card', label: 'Card / POS', amount: card, pct: pct(card), color: '#10B981' },
        { id: 'online', label: 'Online Store', amount: online, pct: pct(online), color: '#3F3F46' },
        { id: 'vouchers', label: 'Gift Vouchers', amount: vouchers, pct: pct(vouchers), color: '#71717A' },
      ],
    };
  }, [snapshot.paymentRails]);

  // All-time IMEI lookup across all completed sales (so shop owners can verify any phone ever sold)
  const allImeiRecords = useMemo(() => {
    const records: {
      imeiOrSerial: string;
      productName: string;
      receiptNumber: string;
      customerName: string;
      soldAt: number;
      cashierName: string;
      orderId: string;
    }[] = [];

    for (const order of scopedOrders) {
      if (getOrderDisplayStatus(order) !== 'completed') continue;
      for (const item of order.items) {
        const lines = formatDeviceSerialLines(item);
        for (const line of lines) {
          records.push({
            imeiOrSerial: line,
            productName: item.product.name,
            receiptNumber: order.receiptNumber,
            customerName: order.customerName || 'Walk-in Customer',
            soldAt: order.createdAt,
            cashierName: order.cashierName,
            orderId: order.id,
          });
        }
      }
    }
    return records;
  }, [scopedOrders]);

  const imeiMatches = useMemo(() => {
    const q = imeiLookupQuery.trim().toLowerCase();
    if (!q) return [];
    return allImeiRecords.filter(
      (r) =>
        r.imeiOrSerial.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.receiptNumber.toLowerCase().includes(q)
    );
  }, [allImeiRecords, imeiLookupQuery]);

  // Pharmacy prescriptions given today + in period
  const prescriptionsTodayCount = useMemo(() => {
    const todayRange = resolvePeriodRange('today');
    return scopedOrders.filter(
      (o) =>
        o.prescription &&
        getOrderDisplayStatus(o) === 'completed' &&
        o.createdAt >= todayRange.startMs &&
        o.createdAt <= todayRange.endMs
    ).length;
  }, [scopedOrders]);

  const prescriptionsTotalCount = useMemo(() => {
    return scopedOrders.filter(
      (o) => o.prescription && getOrderDisplayStatus(o) === 'completed'
    ).length;
  }, [scopedOrders]);

  // Staff dropdown options & filtered shifts
  const staffOptions = useMemo(() => {
    const set = new Set<string>();
    scopedShifts.forEach((s) => set.add(s.cashierName));
    return Array.from(set).sort();
  }, [scopedShifts]);

  const visibleShifts = useMemo(() => {
    return scopedShifts.filter((s) => {
      if (!isCashierOnly && staffFilter !== 'all' && s.cashierName !== staffFilter) {
        return false;
      }
      return true;
    });
  }, [scopedShifts, isCashierOnly, staffFilter]);

  // Sales by Staff summary for Managers & Owners
  const salesByStaff = useMemo(() => {
    if (isCashierOnly) return [];
    const win = resolvePeriodRange(timeFilter as AnalyticsTimeframePreset, customStart, customEnd);
    return computeCashierLeaderboard({
      orders: allCombinedOrders,
      shifts: cashierShifts,
      startMs: win.startMs,
      endMs: win.endMs,
    });
  }, [isCashierOnly, allCombinedOrders, cashierShifts, timeFilter, customStart, customEnd]);

  // All Receipts filtered list
  const filteredReceipts = useMemo(() => {
    const win = resolvePeriodRange(timeFilter as AnalyticsTimeframePreset, customStart, customEnd);
    const q = receiptSearch.trim().toLowerCase();

    return scopedOrders.filter((order) => {
      // If user actively searched or filtered Rx, search across all history so they always find past receipts
      if (!q && !rxOnlyFilter) {
        if (order.createdAt < win.startMs || order.createdAt > win.endMs) return false;
      }

      if (rxOnlyFilter && !order.prescription) return false;

      if (paymentFilter !== 'all') {
        const plainMethod = formatPlainPaymentMethod(order);
        if (paymentFilter === 'cash' && plainMethod !== 'Cash') return false;
        if (paymentFilter === 'transfer' && plainMethod !== 'Transfer') return false;
        if (paymentFilter === 'card' && plainMethod !== 'Card') return false;
        if (paymentFilter === 'online' && plainMethod !== 'Online Store') return false;
      }

      if (q) {
        const customer = resolveOrderCustomerDetails(order);
        const inReceipt = order.receiptNumber.toLowerCase().includes(q);
        const inCustomer =
          customer.fullName.toLowerCase().includes(q) ||
          (customer.phone || '').toLowerCase().includes(q) ||
          (customer.email || '').toLowerCase().includes(q) ||
          (customer.companyOrTin || '').toLowerCase().includes(q) ||
          (customer.address || '').toLowerCase().includes(q) ||
          (customer.receiptNote || '').toLowerCase().includes(q);
        const inCashier = order.cashierName.toLowerCase().includes(q);
        const inRx =
          (order.prescription?.patientName || '').toLowerCase().includes(q) ||
          (order.prescription?.rxReference || '').toLowerCase().includes(q);
        const inItems = order.items.some(
          (i) =>
            i.product.name.toLowerCase().includes(q) ||
            i.product.sku.toLowerCase().includes(q) ||
            (i.serialOrImeiNumber || '').toLowerCase().includes(q) ||
            formatDeviceSerialLines(i).some((s) => s.toLowerCase().includes(q))
        );
        if (!inReceipt && !inCustomer && !inCashier && !inRx && !inItems) return false;
      }

      return true;
    });
  }, [scopedOrders, timeFilter, customStart, customEnd, receiptSearch, paymentFilter, rxOnlyFilter]);

  const viewingReceipt: Order | null = useMemo(
    () => scopedOrders.find((o) => o.id === viewingReceiptId) || null,
    [scopedOrders, viewingReceiptId]
  );

  const visibleTopItems = showAllTopItems
    ? snapshot.topSellers
    : snapshot.topSellers.slice(0, 5);

  const periodDelta = useMemo(() => {
    const prevRange = getPreviousPeriodRange(snapshot.window);
    const prevSales = scopedOrders
      .filter(
        (o) =>
          o.createdAt >= prevRange.startMs &&
          o.createdAt <= prevRange.endMs &&
          getOrderDisplayStatus(o) === 'completed'
      )
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

    const vsMap: Record<SimpleTimeFilter, string> = {
      today: 'vs yesterday',
      yesterday: 'vs day before',
      week_7d: 'vs last week',
      month_30d: 'vs last month',
      year_12m: 'vs last year',
      custom: 'vs previous dates',
    };

    return formatPeriodComparison({
      currentSales: snapshot.kpis.netSales,
      previousSales: prevSales,
      vsLabel: vsMap[timeFilter],
    });
  }, [snapshot.window, snapshot.kpis.netSales, scopedOrders, timeFilter]);

  const whatsAppSummaryText = useMemo(() => {
    const lines = [
      `*MBITEOS SALES SUMMARY (${snapshot.window.label})*`,
      `Shop: ${currentTenant.businessName}`,
      `Branch: ${activeBranch.name}`,
      '',
      `Total Sales: ${formatAmount(snapshot.kpis.netSales)}`,
      `Items Sold: ${snapshot.kpis.unitsSold.toLocaleString()} (Across ${snapshot.kpis.transactions} ${snapshot.kpis.transactions === 1 ? 'sale' : 'sales'} · Avg: ${formatAmount(snapshot.kpis.aov)})`,
    ];
    if (isStoreOwner) {
      lines.push(
        `Profit: ${formatAmount(snapshot.kpis.grossProfit)} (${snapshot.kpis.grossMarginPct}% margin)`
      );
    }
    lines.push('');
    lines.push('*Money Split:*');
    for (const rail of paymentBreakdown.splitRows) {
      lines.push(`• ${rail.label}: ${formatAmount(rail.amount)}`);
    }
    return lines.join('\n');
  }, [
    snapshot,
    currentTenant.businessName,
    activeBranch.name,
    formatAmount,
    isStoreOwner,
    paymentBreakdown.splitRows,
  ]);

  const handleExportReport = () => {
    exportAnalyticsBundleCsv({
      snapshot,
      shifts: visibleShifts,
      includeMargins: isStoreOwner,
    });
    setExportConfirmed(true);
    setTimeout(() => setExportConfirmed(false), 2500);
  };

  const handleCopySummary = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(whatsAppSummaryText).catch(() => {});
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const executeRefundOrder = (managerOverrideApproved = false) => {
    if (!viewingReceipt) return;
    const res = voidOrRefundOrder(
      viewingReceipt.id,
      refundReason.trim(),
      'refunded',
      managerOverrideApproved
    );
    if (!res.ok) {
      setRefundError(res.error || 'Could not refund this sale.');
      return;
    }
    setRefundReason('');
    setRefundError(null);
    setShowRefundBox(false);
  };

  const handleConfirmRefund = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingReceipt) return;
    if (refundReason.trim().length < 3) {
      setRefundError('Please enter a short reason for cancelling or refunding this sale.');
      return;
    }
    if (isCashierOnly && activeBusinessRules.posGuardrails.pinRequiredFor.voidSale) {
      setVoidPinPromptOpen(true);
      return;
    }
    executeRefundOrder(false);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5 text-[#09090B] dark:text-zinc-100">
      {/* Clean Header + Single-Line Sub-Tabs & Date Filter Bar */}
      <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
              {t('sales.title')}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {t('sales.subtitlePrefix')} {currentTenant.businessName} · {activeBranch.name}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {showTerminalSetupAction && !isCashierOnly && (
              <button
                type="button"
                onClick={showTerminalSetupAction}
                className="px-3.5 py-2 rounded-full bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-[#09090B] dark:text-zinc-100 transition cursor-pointer whitespace-nowrap"
              >
                {t('sales.bankTerminalSetup')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setWhatsAppSummaryOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-zinc-900 hover:bg-[#F7F7F5] dark:hover:bg-zinc-800 border border-[#E4E4E7] dark:border-[#27272A] text-xs font-semibold text-[#09090B] dark:text-zinc-100 transition cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>{t('sales.whatsappSummary')}</span>
            </button>

            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#09090B] dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-[#09090B] text-xs font-semibold transition cursor-pointer whitespace-nowrap tactile-btn-shadow"
            >
              {exportConfirmed ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>{t('sales.reportExported')}</span>
                </>
              ) : (
                <span>{t('sales.exportReport')} ↓</span>
              )}
            </button>
          </div>
        </div>

        {/* Toolbar Row: Single-line Sub-Tabs & Single-line Date Filter Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 pt-4 border-t border-[#E4E4E7] dark:border-zinc-800">
          {/* Primary Tabs */}
          <div
            role="tablist"
            aria-label="Sales and Reports tabs"
            className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-zinc-800 overflow-x-auto no-scrollbar max-w-full shrink-0"
          >
            {(
              [
                { id: 'overview' as const, label: t('sales.tab.overview') },
                { id: 'staff_shifts' as const, label: t('sales.tab.staffShifts') },
                { id: 'receipts' as const, label: t('sales.tab.receipts') },
                {
                  id: 'quotes' as const,
                  label: `${t('sales.tab.quotes')} (${quotes.filter((q) => q.status === 'open').length})`,
                },
                {
                  id: 'expiring_soon' as const,
                  label: `${t('sales.tab.expiringSoon')} (${dailyExpiringSoonReport.summary.totalFlaggedSkus})`,
                },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-testid={`sales-tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? 'bg-[#09090B] dark:bg-white text-white dark:text-[#09090B] shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#09090B] dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === 'expiring_soon' && unacknowledgedExpiryCount > 0 && activeTab !== 'expiring_soon' && (
                  <span className="w-2 h-2 rounded-full bg-[#E11D48] shrink-0" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>

          {/* Date Filter Bar */}
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full shrink-0">
            {(
              [
                { id: 'today', label: t('sales.filter.today') },
                { id: 'yesterday', label: t('sales.filter.yesterday') },
                { id: 'week_7d', label: t('sales.filter.week') },
                { id: 'month_30d', label: t('sales.filter.month') },
                { id: 'year_12m', label: t('sales.filter.year') },
                { id: 'custom', label: t('sales.filter.custom') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTimeFilter(opt.id);
                  setSelectedChartPoint(null);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 border ${
                  timeFilter === opt.id
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-[#E4E4E7] dark:border-[#27272A] hover:text-[#09090B] dark:hover:text-white hover:bg-[#F7F7F5] dark:hover:bg-zinc-800'
                }`}
              >
                {opt.id === 'custom' && <Calendar className="w-3.5 h-3.5 shrink-0" />}
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Sub-Bar (keeps Pick Dates button on single toolbar line above) */}
        {timeFilter === 'custom' && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-dashed border-[#E4E4E7] dark:border-zinc-800">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Custom Range:
            </span>
            <input
              type="date"
              aria-label="Start date"
              value={customStart}
              onChange={(e) => {
                setCustomStart(e.target.value);
                setSelectedChartPoint(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-zinc-100"
            />
            <span className="text-zinc-400 text-xs">to</span>
            <input
              type="date"
              aria-label="End date"
              value={customEnd}
              onChange={(e) => {
                setCustomEnd(e.target.value);
                setSelectedChartPoint(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] font-mono text-xs text-[#09090B] dark:text-zinc-100"
            />
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW ("How is the business doing?")                        */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* 4-Column Responsive KPI Cards (Zero Overflow) */}
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              isStoreOwner ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
            } gap-4`}
          >
            {/* Card 1: Total Sales */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-2 min-w-0">
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {t('sales.kpi.totalSales')}
              </div>
              <div
                dir="ltr"
                className="font-mono text-[clamp(1.25rem,1.8vw,1.65rem)] leading-tight font-extrabold text-[#09090B] dark:text-white tabular-nums tracking-tight whitespace-nowrap [unicode-bidi:isolate]"
              >
                {renderMoneyWithMutedDecimals(formatAmount(snapshot.kpis.netSales))}
              </div>
              {periodDelta && (
                <div
                  className={`text-xs font-semibold ${
                    periodDelta.tone === 'positive'
                      ? 'text-[#10B981]'
                      : periodDelta.tone === 'negative'
                      ? 'text-[#E11D48]'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {periodDelta.label}
                </div>
              )}
            </div>

            {/* Card 2: Items Sold */}
            <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-2 min-w-0">
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Items Sold
              </div>
              <div className="font-mono text-[clamp(1.25rem,1.8vw,1.65rem)] leading-tight font-extrabold text-[#09090B] dark:text-white tabular-nums tracking-tight whitespace-nowrap">
                {snapshot.kpis.unitsSold.toLocaleString()}
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Across {snapshot.kpis.transactions}{' '}
                {snapshot.kpis.transactions === 1 ? 'sale' : 'sales'} · Avg:{' '}
                <span className="font-mono font-semibold text-[#09090B] dark:text-zinc-100 tabular-nums whitespace-nowrap">
                  {formatAmount(snapshot.kpis.aov)}
                </span>
              </div>
            </div>

            {/* Card 3: Money Split */}
            <div
              data-testid="sales-money-split-card"
              className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-3 min-w-0 flex flex-col justify-between"
            >
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Money Split
              </div>
              <div className="space-y-2">
                {paymentBreakdown.splitRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 text-xs leading-tight"
                  >
                    <span className="inline-flex items-center gap-2 text-zinc-600 dark:text-zinc-300 font-medium min-w-0 flex-1">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="truncate">{row.label}</span>
                    </span>
                    <span
                      dir="ltr"
                      className={`shrink-0 text-right font-mono tabular-nums text-[12.5px] whitespace-nowrap tracking-tight [unicode-bidi:isolate] ${
                        idx === 0 && row.amount > 0
                          ? 'font-bold text-[#09090B] dark:text-white'
                          : 'font-semibold text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {renderMoneyWithMutedDecimals(formatAmount(row.amount))}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 4: Profit (Store Owner Only) */}
            {isStoreOwner && (
              <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-2 min-w-0">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Profit
                </div>
                <div
                  dir="ltr"
                  className="font-mono text-[clamp(1.25rem,1.8vw,1.65rem)] leading-tight font-extrabold text-[#10B981] tabular-nums tracking-tight whitespace-nowrap [unicode-bidi:isolate]"
                >
                  {renderMoneyWithMutedDecimals(formatAmount(snapshot.kpis.grossProfit))}
                </div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">
                  Sales minus item cost ({snapshot.kpis.grossMarginPct}% margin)
                </div>
              </div>
            )}
          </div>

          {/* Upgraded Sales Over Time Bar Chart */}
          <div className="bg-white dark:bg-[#111113] rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#09090B] dark:text-white">
                  Sales Over Time
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Hover or tap any bar to inspect revenue, sales count, and average ticket size
                </p>
              </div>
              <div className="flex items-center gap-3">
                {selectedChartPoint && (
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F4F4F5] dark:bg-zinc-900 border border-[#E4E4E7] dark:border-[#27272A] text-xs">
                    <span className="font-semibold text-[#09090B] dark:text-white">
                      {selectedChartPoint.label}:
                    </span>
                    <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                      {formatAmount(selectedChartPoint.revenue)}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      ({selectedChartPoint.transactions}{' '}
                      {selectedChartPoint.transactions === 1 ? 'sale' : 'sales'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedChartPoint(null)}
                      aria-label="Clear selected day"
                      className="text-zinc-400 hover:text-[#09090B] dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                  {snapshot.kpis.transactions} completed{' '}
                  {snapshot.kpis.transactions === 1 ? 'sale' : 'sales'}
                </div>
              </div>
            </div>

            <div className="h-[268px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={snapshot.trendSeries}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="4 4" stroke="#E4E4E7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#71717A', fontFamily: 'JetBrains Mono' }}
                    axisLine={{ stroke: '#E4E4E7' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={58}
                    tick={{ fontSize: 11, fill: '#71717A', fontFamily: 'JetBrains Mono' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val) => formatAnalyticsYAxisTick(Number(val), currencySymbol)}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(244, 244, 245, 0.85)' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as {
                        revenue: number;
                        transactions: number;
                      };
                      const avgTicket = pt.transactions > 0 ? pt.revenue / pt.transactions : 0;
                      return (
                        <div className="bg-[#09090B] text-white px-3.5 py-2.5 rounded-xl border border-zinc-800 shadow-lg text-xs space-y-1 min-w-[180px]">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold text-zinc-300">{label}</span>
                            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                              {pt.transactions} {pt.transactions === 1 ? 'sale' : 'sales'}
                            </span>
                          </div>
                          <div className="font-mono text-sm font-bold text-white tabular-nums">
                            {formatAmount(pt.revenue)}
                          </div>
                          <div className="flex items-center justify-between gap-3 pt-1 border-t border-zinc-800 text-[11px] text-zinc-400">
                            <span>Avg Ticket</span>
                            <span className="font-mono font-semibold text-zinc-200 tabular-nums">
                              {formatAmount(avgTicket)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="#2563EB"
                    activeBar={{ fill: '#1D4ED8' }}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                    minPointSize={(value) => (value && value > 0 ? 4 : 0)}
                    className="cursor-pointer"
                    onClick={(barData) => {
                      const pt = barData?.payload as
                        | { label?: string; revenue?: number; transactions?: number }
                        | undefined;
                      if (pt?.label) {
                        setSelectedChartPoint((prev) =>
                          prev?.label === pt.label
                            ? null
                            : {
                                label: pt.label!,
                                revenue: Number(pt.revenue || 0),
                                transactions: Number(pt.transactions || 0),
                              }
                        );
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Two Simple Side-by-Side Cards Below the Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Card: How Customers Paid */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">How Customers Paid</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Exact amounts received by each payment method
                </p>
              </div>

              <div className="space-y-4">
                {paymentBreakdown.rows.map((row) => (
                  <div key={row.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#09090B]">{row.label}</span>
                      <span className="font-mono font-bold text-[#09090B] tabular-nums">
                        {formatAmount(row.amount)}{' '}
                        <span className="text-zinc-400 font-normal">({row.pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F7F7F5] overflow-hidden border border-[#E4E4E7]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, row.pct)}%`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Card: Top Selling Items */}
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#09090B]">Top Selling Items</h2>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Best-selling products in this period
                  </p>
                </div>
                {snapshot.topSellers.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTopItems((v) => !v)}
                    className="px-3 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] cursor-pointer"
                  >
                    {showAllTopItems ? 'Show Top 5' : 'View All Items'}
                  </button>
                )}
              </div>

              {visibleTopItems.length === 0 ? (
                <div className="py-10 text-center text-sm text-zinc-500">
                  No items sold in this time period yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                        <th className="py-2.5 pr-3">Item Name</th>
                        <th className="py-2.5 px-3 text-right">Qty Sold</th>
                        <th className="py-2.5 pl-3 text-right">Total Made</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7]">
                      {visibleTopItems.map((item) => (
                        <tr key={item.sku}>
                          <td className="py-3 pr-3 font-semibold text-[#09090B]">
                            {item.productName}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-zinc-700 tabular-nums">
                            {item.unitsSold}
                          </td>
                          <td className="py-3 pl-3 text-right font-mono font-bold text-[#09090B] tabular-nums">
                            {formatAmount(item.grossRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* One Simple Vertical Helper Bar (Only Show What Matches the Shop) */}
          {storeProfileVertical === 'phones_gadgets' && (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#2563EB]/[0.08] border border-[#2563EB]/20 text-[#2563EB] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#09090B]">
                      Check Phone IMEI / Serial
                    </h2>
                    <p className="text-xs text-zinc-500">
                      Type or paste an IMEI or serial number to see who bought it and when
                    </p>
                  </div>
                </div>

                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={imeiLookupQuery}
                    onChange={(e) => setImeiLookupQuery(e.target.value)}
                    placeholder="Enter phone IMEI or serial number..."
                    className="w-full pl-10 pr-3 py-2 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-xs text-[#09090B] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {imeiLookupQuery.trim() ? (
                imeiMatches.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-xs text-zinc-600">
                    No sold phone found matching{' '}
                    <span className="font-mono font-bold text-[#09090B]">{imeiLookupQuery}</span>.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E4E4E7] rounded-xl border border-[#E4E4E7] bg-[#F7F7F5]/60">
                    {imeiMatches.map((m, idx) => (
                      <div
                        key={`${m.receiptNumber}-${idx}`}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="font-bold text-[#09090B]">{m.productName}</div>
                          <div className="font-mono text-[11px] text-[#2563EB] font-semibold">
                            {m.imeiOrSerial}
                          </div>
                        </div>
                        <div className="text-right space-y-0.5">
                          <div className="font-semibold text-[#09090B]">
                            Bought by {m.customerName}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {formatPlainDateTime(m.soldAt)} · Receipt #{m.receiptNumber}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                allImeiRecords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span>Recent IMEIs:</span>
                    {allImeiRecords.slice(0, 2).map((r, i) => {
                      const cleanToken = r.imeiOrSerial.replace(/^IMEI:\s*/i, '').split('|')[0].trim();
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setImeiLookupQuery(cleanToken)}
                          className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-[#09090B] cursor-pointer"
                        >
                          {cleanToken}
                        </button>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}

          {storeProfileVertical === 'pharmacy' && (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] flex items-center justify-center shrink-0">
                  <Pill className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#09090B]">
                    Prescriptions Given Today:{' '}
                    <span className="font-mono text-[#10B981]">{prescriptionsTodayCount}</span>
                  </div>
                  <div className="text-xs text-zinc-500">
                    {prescriptionsTotalCount} total prescription{' '}
                    {prescriptionsTotalCount === 1 ? 'receipt' : 'receipts'} on record
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setRxOnlyFilter(true);
                  setActiveTab('receipts');
                }}
                className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                View
              </button>
            </div>
          )}

          {/* Daily 'Expiring Soon' Report Summary Card (Owner Dashboard Overview) */}
          {!isCashierOnly && (
            <div
              data-testid="owner-overview-expiry-report-card"
              className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-[#E11D48] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#09090B]">
                        Daily &ldquo;Expiring Soon&rdquo; Report
                      </h2>
                      <span className="px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10px] font-bold text-[#09090B]">
                        {dailyExpiringSoonReport.reportDate}
                      </span>
                      {unacknowledgedExpiryCount > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-[#E11D48] text-white font-mono text-[10px] font-bold">
                          {unacknowledgedExpiryCount} NEW ALERTS
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {dailyExpiringSoonReport.summary.totalFlaggedSkus} active batch
                      {dailyExpiringSoonReport.summary.totalFlaggedSkus === 1 ? '' : 'es'} flagged
                      within {dailyExpiringSoonReport.thresholdDays} days · Cost at risk:{' '}
                      <strong className="font-mono text-[#E11D48]">
                        {formatAmount(dailyExpiringSoonReport.summary.totalCostAtRisk)}
                      </strong>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="owner-overview-open-expiry-report-btn"
                  onClick={() => setActiveTab('expiring_soon')}
                  className="px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold transition cursor-pointer tactile-btn-shadow self-start sm:self-center"
                >
                  Open Daily Report →
                </button>
              </div>

              {dailyExpiringSoonReport.items.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  {dailyExpiringSoonReport.items.slice(0, 3).map((item) => (
                    <div
                      key={`${item.productId}-${item.expiryDate}`}
                      className="p-3.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#09090B] truncate">
                            {item.productName}
                          </div>
                          <div className="font-mono text-[10px] text-zinc-500">
                            {item.sku} · {item.stockQty} units
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold shrink-0 ${
                            item.severity === 'expired'
                              ? 'bg-[#E11D48] text-white'
                              : item.severity === 'critical'
                              ? 'bg-[#E11D48]/[0.1] text-[#E11D48] border border-[#E11D48]/30'
                              : 'bg-[#2563EB]/[0.1] text-[#2563EB] border border-[#2563EB]/25'
                          }`}
                        >
                          {item.daysRemaining < 0
                            ? `EXPIRED`
                            : `${item.daysRemaining}D LEFT`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[10.5px] pt-1 border-t border-[#E4E4E7]">
                        <span className="text-zinc-500">Exp: {item.expiryDate}</span>
                        <span className="font-bold text-[#E11D48]">
                          {formatAmount(item.costAtRisk)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: STAFF & SHIFTS ("Who sold what today?")                        */}
      {/* ===================================================================== */}
      {activeTab === 'staff_shifts' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#09090B]">Who Sold What</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {isCashierOnly
                  ? `Showing your shifts (${currentUser?.name})`
                  : 'Click "See Items Sold" on any shift to check every item sold and download a summary'}
              </p>
            </div>

            {!isCashierOnly && (
              <select
                aria-label="Filter by staff member"
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#E4E4E7] text-xs font-semibold text-[#09090B] cursor-pointer"
              >
                <option value="all">All Staff</option>
                {staffOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Clean, Expandable Staff Shift Cards */}
          <div className="space-y-4">
            {visibleShifts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E4E4E7] p-10 text-center text-sm text-zinc-500">
                No shifts recorded yet for this selection.
              </div>
            ) : (
              visibleShifts.map((shift: CashierShift) => {
                const isOpen = shift.status === 'open';
                const isExpanded = expandedShiftId === shift.id;
                const variance = shift.cashVariance ?? 0;
                const shiftItems = isExpanded
                  ? aggregateShiftItemsSold(shift.id, allCombinedOrders)
                  : [];

                return (
                  <div
                    key={shift.id}
                    className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden"
                  >
                    <div className="p-6 space-y-4">
                      {/* Top Row: Name + Status + Cash Check */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h3 className="text-base font-bold text-[#09090B]">
                              {shift.cashierName}
                            </h3>
                            {isOpen ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981]">
                                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                                On Shift Now
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-zinc-500">
                                Shift Ended
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {formatShiftTimeRange(shift.openedAt, shift.closedAt)} ·{' '}
                            {shift.registerName}
                          </div>
                          {(shift.assignedBankLabel || shift.assignedPosTerminalLabel) && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {shift.assignedBankLabel && (
                                <span
                                  dir="ltr"
                                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F7F7F5] border border-[#E4E4E7] font-mono text-[10.5px] font-medium text-zinc-700"
                                >
                                  Bank: {shift.assignedBankLabel}
                                  {shift.assignedBankAccountNumber
                                    ? ` ···${shift.assignedBankAccountNumber.slice(-4)}`
                                    : ''}
                                </span>
                              )}
                              {shift.assignedPosTerminalLabel && (
                                <span
                                  dir="ltr"
                                  className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#2563EB]/10 border border-[#2563EB]/20 font-mono text-[10.5px] font-medium text-[#2563EB]"
                                >
                                  POS: {shift.assignedPosTerminalLabel}
                                  {shift.assignedPosTerminalCode ? ` (${shift.assignedPosTerminalCode})` : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Cash Check Status */}
                        <div className="text-right">
                          {isOpen ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-zinc-600">
                              Drawer Open · Starting Cash {formatAmount(shift.openingFloat)}
                            </span>
                          ) : variance === 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#10B981]/[0.1] border border-[#10B981]/25 text-xs font-bold text-[#10B981]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Cash Matched
                            </span>
                          ) : variance < 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#E11D48]/[0.08] border border-[#E11D48]/25 text-xs font-bold text-[#E11D48]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Short by {formatAmount(Math.abs(variance))}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#2563EB]/[0.08] border border-[#2563EB]/25 text-xs font-bold text-[#2563EB]">
                              Extra {formatAmount(variance)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Middle Row: Total Sold & Payment Breakdown */}
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pt-4 border-t border-[#E4E4E7]">
                        <div className="space-y-1">
                          <div className="text-xs text-zinc-500">Total Sold</div>
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <span className="font-mono text-2xl font-extrabold text-[#09090B] tabular-nums">
                              {formatAmount(shift.grossSales)}
                            </span>
                            <span className="text-xs text-zinc-500">
                              ({shift.transactionCount}{' '}
                              {shift.transactionCount === 1 ? 'sale' : 'sales'} •{' '}
                              {shift.unitsSoldCount} items)
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-zinc-700">
                          <div>
                            <span className="text-zinc-400 font-sans">Cash: </span>
                            <strong className="text-[#09090B]">
                              {formatAmount(shift.totalsByPayment.cash)}
                            </strong>
                          </div>
                          <span className="text-zinc-300">|</span>
                          <div>
                            <span className="text-zinc-400 font-sans">Transfer: </span>
                            <strong className="text-[#2563EB]">
                              {formatAmount(shift.totalsByPayment.bankTransfer)}
                            </strong>
                          </div>
                          <span className="text-zinc-300">|</span>
                          <div>
                            <span className="text-zinc-400 font-sans">Card: </span>
                            <strong className="text-[#09090B]">
                              {formatAmount(shift.totalsByPayment.cardPos)}
                            </strong>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedShiftId(isExpanded ? null : shift.id)
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#F7F7F5] hover:bg-zinc-200/70 border border-[#E4E4E7] text-xs font-semibold text-[#09090B] transition cursor-pointer shrink-0"
                        >
                          <span>{isExpanded ? 'Hide Items' : 'See Items Sold'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Clean 3-Column Items Sold List */}
                    {isExpanded && (
                      <div className="border-t border-[#E4E4E7] bg-[#F7F7F5]/60 p-6 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs font-bold text-[#09090B]">
                            Items Sold During This Shift ({shiftItems.length})
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                exportShiftZReportPdf({
                                  storeName: currentTenant.businessName,
                                  shift,
                                  items: shiftItems,
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Download Shift Summary (PDF)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => exportShiftItemsCsv(shift, shiftItems)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Export Excel/CSV</span>
                            </button>
                          </div>
                        </div>

                        {shiftItems.length === 0 ? (
                          <div className="bg-white rounded-xl border border-[#E4E4E7] p-6 text-center text-xs text-zinc-500">
                            No items sold in this shift yet.
                          </div>
                        ) : (
                          <div className="bg-white rounded-xl border border-[#E4E4E7] overflow-hidden">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                                  <th className="py-3 px-4">Item Name</th>
                                  <th className="py-3 px-4 text-right">Qty Sold</th>
                                  <th className="py-3 px-4 text-right">Total Amount</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E4E4E7]">
                                {shiftItems.map((item) => (
                                  <tr key={item.sku}>
                                    <td className="py-3 px-4">
                                      <div className="font-semibold text-[#09090B]">
                                        {item.productName}
                                      </div>
                                      {item.imeiSerials.length > 0 && (
                                        <div className="font-mono text-[11px] text-[#2563EB] mt-0.5">
                                          {item.imeiSerials.join(' · ')}
                                        </div>
                                      )}
                                      {item.rxRefs.length > 0 && (
                                        <div className="text-[11px] text-[#10B981] font-medium mt-0.5">
                                          Prescription: {item.rxRefs.join(', ')}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-700 tabular-nums">
                                      {item.qtySold}
                                    </td>
                                    <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums">
                                      {formatAmount(item.totalRevenue)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Simple Sales by Staff Summary (Managers & Owners Only) */}
          {!isCashierOnly && salesByStaff.length > 0 && (
            <div className="bg-white rounded-2xl border border-[#E4E4E7] p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#09090B]">Sales by Staff</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Total sales and cash accuracy for each staff member in the selected period
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                      <th className="py-2.5 pr-4">Staff Member</th>
                      <th className="py-2.5 px-4 text-right">Total Sales</th>
                      <th className="py-2.5 px-4 text-right">Sales Count</th>
                      <th className="py-2.5 px-4 text-right">Items Sold</th>
                      <th className="py-2.5 px-4 text-right">Average Sale</th>
                      <th className="py-2.5 pl-4 text-right">Cash Check</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {salesByStaff.map((row) => (
                      <tr key={row.cashierName}>
                        <td className="py-3 pr-4 font-semibold text-[#09090B]">
                          {row.cashierName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[#09090B] tabular-nums">
                          {formatAmount(row.totalSales)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700">
                          {row.receiptCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700">
                          {row.unitsSold}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-700">
                          {formatAmount(row.aov)}
                        </td>
                        <td className="py-3 pl-4 text-right font-semibold whitespace-nowrap">
                          {row.cumulativeCashVariance === 0 ? (
                            <span className="text-[#10B981]">Cash Matched</span>
                          ) : row.cumulativeCashVariance < 0 ? (
                            <span className="text-[#E11D48]">
                              Short by {formatAmount(Math.abs(row.cumulativeCashVariance))}
                            </span>
                          ) : (
                            <span className="text-[#2563EB]">
                              Extra {formatAmount(row.cumulativeCashVariance)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ALL RECEIPTS ("Find any past sale")                            */}
      {/* ===================================================================== */}
      {activeTab === 'receipts' && (
        <div className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden">
          {/* Clean Search & Simple Payment Filter Bar */}
          <div className="p-5 border-b border-[#E4E4E7] space-y-3">
            <div className="flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={receiptSearch}
                  onChange={(e) => setReceiptSearch(e.target.value)}
                  placeholder="Search by receipt #, customer, phone, company/TIN, note, item, or IMEI..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-xs text-[#09090B] focus:bg-white focus:border-[#09090B] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'cash', label: 'Cash' },
                    { id: 'transfer', label: 'Transfer' },
                    { id: 'card', label: 'Card' },
                    { id: 'online', label: 'Online' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentFilter(opt.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                      paymentFilter === opt.id
                        ? 'bg-[#09090B] text-white border-[#09090B]'
                        : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {rxOnlyFilter && (
              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#10B981]/[0.08] border border-[#10B981]/25 text-xs">
                <span className="font-semibold text-[#09090B]">
                  Showing Pharmacy Prescriptions only ({filteredReceipts.length})
                </span>
                <button
                  type="button"
                  onClick={() => setRxOnlyFilter(false)}
                  className="text-xs font-bold text-[#09090B] underline cursor-pointer"
                >
                  Show All Receipts
                </button>
              </div>
            )}
          </div>

          {/* Plain 6-Column Receipts Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                  <th className="py-3.5 px-5">Receipt #</th>
                  <th className="py-3.5 px-4">Date &amp; Time</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Cashier</th>
                  <th className="py-3.5 px-4">Paid Via</th>
                  <th className="py-3.5 px-4 text-right">Amount</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {filteredReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-zinc-500">
                      No receipts found for your search.
                    </td>
                  </tr>
                ) : (
                  filteredReceipts.map((order) => {
                    const status = getOrderDisplayStatus(order);
                    const isCancelled = status !== 'completed';
                    return (
                      <tr
                        key={order.id}
                        className={`hover:bg-[#F7F7F5]/70 transition ${
                          isCancelled ? 'bg-[#E11D48]/[0.02]' : ''
                        }`}
                      >
                        <td className="py-3.5 px-5 font-mono font-bold text-[#09090B] whitespace-nowrap">
                          #{order.receiptNumber}
                          {isCancelled && (
                            <span className="ml-2 text-[10px] font-sans font-bold text-[#E11D48]">
                              {status === 'refunded' ? 'Refunded' : 'Cancelled'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-600 whitespace-nowrap">
                          {formatPlainDateTime(order.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          {(() => {
                            const customer = resolveOrderCustomerDetails(order);
                            return (
                              <>
                                <div className="font-semibold text-[#09090B]">
                                  {customer.fullName}
                                </div>
                                {customer.companyOrTin && (
                                  <div className="text-[11px] text-[#2563EB] font-medium truncate max-w-[220px]">
                                    {customer.companyOrTin}
                                  </div>
                                )}
                                {customer.receiptNote && (
                                  <div className="text-[11px] text-zinc-500 truncate max-w-[220px]">
                                    Note: {customer.receiptNote}
                                  </div>
                                )}
                                {order.prescription && (
                                  <div className="text-[11px] text-[#10B981] font-medium">
                                    Rx: {order.prescription.patientName}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="py-3.5 px-4 text-zinc-700">{order.cashierName}</td>
                        <td className="py-3.5 px-4 font-medium text-zinc-700 whitespace-nowrap">
                          {formatPlainPaymentMethod(order)}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                            isCancelled ? 'line-through text-[#E11D48]' : 'text-[#09090B]'
                          }`}
                        >
                          {formatAmount(order.totalAmount)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setViewingReceiptId(order.id);
                              setShowRefundBox(false);
                              setRefundReason('');
                              setRefundError(null);
                              setWhatsAppCopiedMsg(null);
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-[#09090B] hover:text-white border border-[#E4E4E7] text-xs font-semibold text-[#09090B] transition cursor-pointer"
                          >
                            View
                          </button>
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

      {/* ===================================================================== */}
      {/* TAB 4: QUOTES ("Proforma Invoices & B2B Quotes")                      */}
      {/* ===================================================================== */}
      {activeTab === 'quotes' && (
        <div className="bg-white rounded-2xl border border-[#E4E4E7] overflow-hidden space-y-0">
          <div className="p-5 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#09090B]">
                Proforma Invoices &amp; Formal Quotes
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Download A4 proforma PDFs, send quotes on WhatsApp, or convert any quote into a live POS sale in 1 click
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All Quotes (${quotes.length})` },
                  {
                    id: 'open',
                    label: `Open (${quotes.filter((q) => q.status === 'open').length})`,
                  },
                  {
                    id: 'converted',
                    label: `Converted (${quotes.filter((q) => q.status === 'converted').length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuoteStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    quoteStatusFilter === f.id
                      ? 'bg-[#09090B] text-white border-[#09090B]'
                      : 'bg-white text-zinc-600 border-[#E4E4E7] hover:bg-[#F7F7F5] hover:text-[#09090B]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {quoteToastMsg && (
            <div className="mx-5 mt-4 p-3 rounded-xl bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{quoteToastMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setQuoteToastMsg(null)}
                className="font-mono text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                  <th className="py-3.5 px-5">Quote #</th>
                  <th className="py-3.5 px-4">Customer / Company</th>
                  <th className="py-3.5 px-4">Items &amp; Pack Mode</th>
                  <th className="py-3.5 px-4">Valid Until</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Total Amount</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {quotes
                  .filter((q) =>
                    quoteStatusFilter === 'all' ? true : q.status === quoteStatusFilter
                  )
                  .map((quote) => {
                    const defaultBank = settlementAccounts?.[0];
                    return (
                      <tr key={quote.id} className="hover:bg-[#F7F7F5]/70 transition">
                        <td className="py-3.5 px-5 font-mono font-bold text-[#09090B] whitespace-nowrap">
                          {quote.quoteNo}
                          <div className="text-[10px] font-normal text-zinc-500 mt-0.5">
                            {quote.priceTier === 'wholesale' ? 'Wholesale Tier' : 'Retail Tier'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-[#09090B]">
                            {quote.customerDetails.fullName}
                          </div>
                          {quote.customerDetails.companyOrTin && (
                            <div className="text-[11px] text-[#2563EB] font-medium">
                              {quote.customerDetails.companyOrTin}
                            </div>
                          )}
                          {quote.customerDetails.phone && (
                            <div className="font-mono text-[10px] text-zinc-500">
                              {quote.customerDetails.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="space-y-0.5">
                            {quote.items.map((it, idx) => (
                              <div key={idx} className="text-[11px] text-zinc-700">
                                <span className="font-mono font-bold text-[#09090B]">
                                  {it.qty}×
                                </span>{' '}
                                {it.productName}{' '}
                                <span className="font-mono text-[10px] text-zinc-500">
                                  ({it.unitLabel || 'Unit'})
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-zinc-700 whitespace-nowrap">
                          {quote.validUntil}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {quote.status === 'converted' ? (
                            <span className="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-[#10B981]/[0.1] text-[#10B981] border border-[#10B981]/25">
                              CONVERTED
                            </span>
                          ) : quote.status === 'expired' ? (
                            <span className="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-[#E11D48]/[0.1] text-[#E11D48] border border-[#E11D48]/25">
                              EXPIRED
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-md font-mono text-[10px] font-bold bg-[#2563EB]/[0.1] text-[#2563EB] border border-[#2563EB]/25">
                              OPEN
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-end font-mono font-bold text-[#09090B] tabular-nums whitespace-nowrap">
                          <span dir="ltr" className="inline-block [unicode-bidi:isolate]">
                            {formatAmount(quote.total, quote.currencyCode)}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-end whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              data-testid={`quote-download-pdf-btn-${quote.quoteNo}`}
                              onClick={() => {
                                downloadQuotePdf({
                                  storeName: currentTenant.businessName,
                                  branchName: activeBranch.name,
                                  branchAddress: activeBranch.address,
                                  tinNumber: activeBusiness.taxRegistrationNumber,
                                  taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
                                  taxLabel: quote.taxLabel || activeBusiness.taxLabel || activeGlobalCountry.taxLabel,
                                  taxMode: quote.taxMode || activeBusiness.taxMode,
                                  paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
                                  dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
                                  currency: quote.currencyCode || activeCurrencyCode,
                                  receiptLanguage,
                                  uiLanguage,
                                  quote,
                                  bankName: defaultBank?.bankName || 'Primary Bank Account',
                                  bankAccountNumber: defaultBank?.accountNumber || '',
                                  bankAccountName: defaultBank?.accountName || currentTenant.businessName,
                                });
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-semibold text-[#09090B] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-[#2563EB]" />
                              <span>View / Download PDF</span>
                            </button>

                            <button
                              type="button"
                              data-testid={`quote-whatsapp-btn-${quote.quoteNo}`}
                              onClick={() => {
                                const waUrl = buildQuoteWhatsAppUrl(
                                  quote,
                                  currentTenant.businessName,
                                  {
                                    bankName: defaultBank?.bankName || 'Primary Bank Account',
                                    accountNumber: defaultBank?.accountNumber || '',
                                    accountName: defaultBank?.accountName || currentTenant.businessName,
                                  }
                                );
                                if (navigator.clipboard?.writeText) {
                                  navigator.clipboard.writeText(waUrl).catch(() => {});
                                }
                                setQuoteToastMsg(
                                  `Quote ${quote.quoteNo} summary ready for WhatsApp dispatch to ${quote.customerDetails.fullName}.`
                                );
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#10B981]/[0.1] hover:bg-[#10B981]/15 border border-[#10B981]/30 text-xs font-semibold text-[#09090B] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                              <span>Send on WhatsApp</span>
                            </button>

                            <button
                              type="button"
                              data-testid={`quote-convert-to-sale-btn-${quote.quoteNo}`}
                              onClick={() => {
                                const converted = convertQuoteToSaleCart(quote.id);
                                if (converted) {
                                  navigateTo('/app/pos', 'cashier');
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer tactile-btn-shadow"
                            >
                              <span>Convert to Sale →</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: DAILY 'EXPIRING SOON' REPORT (OWNER DASHBOARD)                 */}
      {/* ===================================================================== */}
      {activeTab === 'expiring_soon' && <DailyExpiringSoonReportView />}

      {/* ===================================================================== */}
      {/* TIDY RECEIPT MODAL (FROM "VIEW" BUTTON)                               */}
      {/* ===================================================================== */}
      {viewingReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Receipt #${viewingReceipt.receiptNumber}`}
          className="fixed inset-0 z-50 bg-[#09090B]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingReceiptId(null);
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6 border-b border-[#E4E4E7] flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-[#09090B] font-mono">
                    Receipt #{viewingReceipt.receiptNumber}
                  </h3>
                  {getOrderDisplayStatus(viewingReceipt) === 'completed' ? (
                    <span className="px-2 py-0.5 rounded-md bg-[#10B981]/[0.1] text-[#10B981] text-[11px] font-bold">
                      Paid
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-[#E11D48]/[0.1] text-[#E11D48] text-[11px] font-bold">
                      {getOrderDisplayStatus(viewingReceipt) === 'refunded'
                        ? 'Refunded'
                        : 'Cancelled'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  {formatPlainDateTime(viewingReceipt.createdAt)} · Paid via{' '}
                  {formatPlainPaymentMethod(viewingReceipt)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close receipt modal"
                onClick={() => setViewingReceiptId(null)}
                className="p-1.5 rounded-lg border border-[#E4E4E7] text-zinc-500 hover:text-[#09090B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              {/* Customer / Bill To & Cashier */}
              {(() => {
                const resolvedCustomer = resolveOrderCustomerDetails(viewingReceipt);
                const detailRows = buildReceiptCustomerDisplayRows(resolvedCustomer).filter(
                  (row) => row.key !== 'fullName'
                );
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7]">
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase tracking-wider font-mono text-zinc-500">
                        Customer / Bill To
                      </div>
                      <div className="font-bold text-[#09090B]">
                        {resolvedCustomer.fullName}
                      </div>
                      {detailRows.map((row) => (
                        <div key={row.key} className="text-[11px] text-zinc-600 leading-snug">
                          <span className="text-zinc-500">{row.label}: </span>
                          <span
                            className={
                              row.key === 'phone' || row.key === 'companyOrTin'
                                ? 'font-mono font-semibold text-[#09090B]'
                                : 'text-[#09090B]'
                            }
                          >
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[11px] uppercase tracking-wider font-mono text-zinc-500">
                        Served By
                      </div>
                      <div className="font-bold text-[#09090B] mt-0.5">
                        {viewingReceipt.cashierName}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Prescription Note if Present */}
              {viewingReceipt.prescription && (
                <div className="p-4 rounded-xl bg-[#10B981]/[0.06] border border-[#10B981]/25 space-y-1">
                  <div className="font-bold text-[#09090B]">
                    Pharmacy Prescription ({viewingReceipt.prescription.rxReference || 'Rx'})
                  </div>
                  <div className="text-zinc-700">
                    Patient: <strong>{viewingReceipt.prescription.patientName}</strong>
                    {viewingReceipt.prescription.prescribingDoctor
                      ? ` · Doctor: ${viewingReceipt.prescription.prescribingDoctor}`
                      : ''}
                  </div>
                  <div className="text-zinc-600">
                    Dosage: {viewingReceipt.prescription.dosageInstructions}
                  </div>
                </div>
              )}

              {/* Exact Items Bought */}
              <div className="border border-[#E4E4E7] rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F7F7F5] border-b border-[#E4E4E7] text-zinc-500 font-semibold">
                      <th className="py-2.5 px-3.5">Item</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]">
                    {viewingReceipt.items.map((item, idx) => {
                      const unitPrice = item.product.sellingPrice || item.product.price;
                      const serials = formatDeviceSerialLines(item);
                      return (
                        <tr key={`${item.product.id}-${idx}`}>
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-[#09090B]">
                              {item.product.name}
                            </div>
                            {serials.length > 0 && (
                              <div className="font-mono text-[11px] text-[#2563EB] mt-0.5">
                                {serials.join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-mono font-bold tabular-nums text-[#09090B]">
                            {formatAmount(unitPrice * item.quantity)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="p-4 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] space-y-1.5 font-mono">
                <div className="flex justify-between text-zinc-600">
                  <span className="font-sans">Subtotal</span>
                  <span>{formatAmount(viewingReceipt.subtotal)}</span>
                </div>
                {Number(viewingReceipt.vatAmount || 0) > 0 && (
                  <div className="flex justify-between text-zinc-600">
                    <span className="font-sans">VAT</span>
                    <span>{formatAmount(viewingReceipt.vatAmount)}</span>
                  </div>
                )}
                {viewingReceipt.storeCreditApplied && viewingReceipt.storeCreditApplied > 0 && (
                  <div className="flex justify-between text-[#2563EB] font-semibold">
                    <span className="font-sans">Store Credit Applied</span>
                    <span>-{formatAmount(viewingReceipt.storeCreditApplied)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-[#E4E4E7] text-sm font-bold text-[#09090B]">
                  <span className="font-sans">Total Paid</span>
                  <span>{formatAmount(viewingReceipt.totalAmount)}</span>
                </div>
              </div>

              {/* Card Reader & Age Verification Stamps */}
              {(viewingReceipt.cardPaymentMeta || viewingReceipt.ageVerified) && (
                <div className="space-y-2">
                  {viewingReceipt.cardPaymentMeta && (
                    <div className="px-3.5 py-2 rounded-xl bg-[#F7F7F5] border border-[#E4E4E7] text-xs font-mono font-bold text-[#09090B]">
                      {formatCardPaymentStamp(viewingReceipt.cardPaymentMeta)}
                    </div>
                  )}
                  {viewingReceipt.ageVerified && (
                    <div className="px-3.5 py-2 rounded-xl bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-semibold text-[#059669] flex items-center justify-between">
                      <span>ID Verified ({viewingReceipt.ageVerified.minAge}+)</span>
                      <span className="font-mono text-[11px]">
                        Checked by {viewingReceipt.ageVerified.verifiedBy}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Void/Refund Reason if Already Cancelled */}
              {viewingReceipt.voidReason && (
                <div className="p-3.5 rounded-xl bg-[#E11D48]/[0.06] border border-[#E11D48]/25 text-[#E11D48]">
                  <div className="font-bold">Sale Refunded / Cancelled</div>
                  <div className="mt-0.5 text-zinc-700">
                    Reason: {viewingReceipt.voidReason}
                    {viewingReceipt.voidedBy ? ` (By ${viewingReceipt.voidedBy})` : ''}
                  </div>
                </div>
              )}

              {/* Inline WhatsApp Copy Feedback */}
              {whatsAppCopiedMsg && (
                <div className="p-3 rounded-xl bg-[#10B981]/[0.1] border border-[#10B981]/25 text-[#10B981] font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{whatsAppCopiedMsg}</span>
                </div>
              )}

              {/* Inline Refund / Cancel Form */}
              {showRefundBox && canRefundSales && getOrderDisplayStatus(viewingReceipt) === 'completed' && (
                <form
                  onSubmit={handleConfirmRefund}
                  className="p-4 rounded-xl bg-[#E11D48]/[0.05] border border-[#E11D48]/25 space-y-3"
                >
                  <label
                    htmlFor="refund-reason-input"
                    className="block font-bold text-[#09090B]"
                  >
                    Why is this sale being refunded or cancelled?
                  </label>
                  <input
                    id="refund-reason-input"
                    type="text"
                    value={refundReason}
                    onChange={(e) => {
                      setRefundReason(e.target.value);
                      if (refundError) setRefundError(null);
                    }}
                    placeholder="e.g. Customer returned item or wrong item rung"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4E4E7] text-xs text-[#09090B]"
                  />
                  {refundError && (
                    <div className="text-[11px] font-semibold text-[#E11D48]">{refundError}</div>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRefundBox(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-[#E4E4E7] text-zinc-700 font-semibold cursor-pointer"
                    >
                      Keep Sale
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-[#E11D48] text-white font-bold cursor-pointer"
                    >
                      Confirm Refund / Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Clear Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#E4E4E7]">
                <button
                  type="button"
                  onClick={() => {
                    downloadReceiptPdf({
                      storeName: currentTenant.businessName,
                      branchName: activeBranch.name,
                      branchAddress: activeBranch.address,
                      tinNumber: activeBusiness.taxRegistrationNumber,
                      taxIdLabel: activeBusiness.taxIdLabel || activeGlobalCountry.taxIdLabel,
                      taxLabel: viewingReceipt.taxLabel || activeBusiness.taxLabel || activeGlobalCountry.taxLabel,
                      taxMode: viewingReceipt.taxMode || activeBusiness.taxMode,
                      paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
                      dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
                      currency: viewingReceipt.currencyCode || viewingReceipt.currency || activeCurrencyCode,
                      receiptLanguage,
                      uiLanguage,
                      order: viewingReceipt,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('receipt.downloadPdf')}</span>
                </button>

                <button
                  type="button"
                  data-testid="all-receipts-download-waybill-btn"
                  onClick={() => {
                    downloadWaybillPdf({
                      storeName: currentTenant.businessName,
                      branchName: activeBranch.name,
                      branchAddress: activeBranch.address,
                      paperSize: activeBusiness.paperSize || activeGlobalCountry.paperSize,
                      dateFormat: activeBusiness.dateFormat || activeGlobalCountry.dateFormat,
                      receiptLanguage,
                      uiLanguage,
                      order: viewingReceipt,
                    });
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-semibold cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{t('receipt.downloadWaybill')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setViewingReceiptId(null);
                    setReceiptModalOrder(viewingReceipt);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const { messageText } = buildSecurePdfWhatsAppDispatchUrl(
                      viewingReceipt.customerPhone || '',
                      {
                        storeName: currentTenant.businessName,
                        branchName: activeBranch.name,
                        branchAddress: activeBranch.address,
                        order: viewingReceipt,
                      }
                    );
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(messageText).catch(() => {});
                    }
                    setWhatsAppCopiedMsg(
                      'WhatsApp receipt copied — paste it into your chat with the customer.'
                    );
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#10B981]/[0.1] hover:bg-[#10B981]/15 border border-[#10B981]/30 text-[#09090B] font-semibold cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Send on WhatsApp</span>
                </button>

                {getOrderDisplayStatus(viewingReceipt) === 'completed' && (
                  <button
                    type="button"
                    data-testid="receipt-return-items-btn"
                    onClick={() => setReturningReceipt(viewingReceipt)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB]/[0.08] hover:bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#2563EB] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Return / Refund Items</span>
                  </button>
                )}

                {canRefundSales && getOrderDisplayStatus(viewingReceipt) === 'completed' && (
                  <button
                    type="button"
                    onClick={() => setShowRefundBox((v) => !v)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E11D48]/[0.08] hover:bg-[#E11D48]/15 border border-[#E11D48]/25 text-[#E11D48] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Void Full Sale</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Partial Return / Damaged Quarantine / Store Credit Modal */}
      {returningReceipt && (
        <ReturnItemsModal
          order={returningReceipt}
          onClose={() => setReturningReceipt(null)}
        />
      )}
      {/* Clean WhatsApp Summary Modal */}
      {whatsAppSummaryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="WhatsApp Sales Summary"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/45"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWhatsAppSummaryOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl border border-[#E4E4E7] max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-[#E4E4E7] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#10B981]" />
                <h3 className="text-sm font-bold text-[#09090B]">WhatsApp Sales Summary</h3>
              </div>
              <button
                type="button"
                aria-label="Close WhatsApp summary"
                onClick={() => setWhatsAppSummaryOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[#F7F7F5] text-zinc-500 hover:text-[#09090B] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-zinc-600">
                Ready-to-send plain-text summary for <strong>{snapshot.window.label}</strong>. Copy
                or open directly in WhatsApp.
              </p>

              <pre className="bg-[#09090B] text-[#10B981] font-mono text-[11px] p-4 rounded-xl max-h-64 overflow-y-auto whitespace-pre-wrap leading-relaxed border border-zinc-800">
                {whatsAppSummaryText}
              </pre>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#F7F7F5] border border-[#E4E4E7] text-[#09090B] font-semibold transition cursor-pointer"
                >
                  {copiedSummary ? (
                    <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedSummary ? 'Copied to Clipboard' : 'Copy Summary'}</span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(whatsAppSummaryText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#09090B] hover:bg-zinc-800 text-white font-semibold transition"
                >
                  <Send className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Send via WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
      <ManagerOverrideModal
        open={voidPinPromptOpen}
        actionType="void_sale"
        actionTitle="Manager Approval: Void / Refund Sale"
        actionDetails={
          viewingReceipt
            ? `Void receipt #${viewingReceipt.receiptNumber} (${formatAmount(viewingReceipt.totalAmount)}) — Reason: ${refundReason.trim()}`
            : 'Authorize sale void/refund.'
        }
        onCancel={() => setVoidPinPromptOpen(false)}
        onApproved={() => {
          setVoidPinPromptOpen(false);
          executeRefundOrder(true);
        }}
      />
    </div>
  );
};
