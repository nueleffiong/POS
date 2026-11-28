import {
  DailyExpiringSoonReport,
  ExpiryNotification,
  ExpiryNotificationSeverity,
  ExpiringSoonReportRow,
  Product,
} from '../types/paysync';

const MS_PER_DAY = 86_400_000;

export interface ProductExpiryEvaluation {
  expiryDate: string;
  daysRemaining: number;
  severity: ExpiryNotificationSeverity | 'safe';
  isFlagged: boolean;
  recommendedAction: string;
}

/**
 * Parses an ISO YYYY-MM-DD (or standard parseable) date string into UTC midnight timestamp
 * to guarantee deterministic day-diff math across timezones.
 */
export function parseExpiryDateToMidnightMs(expiryDate?: string): number | null {
  if (!expiryDate || typeof expiryDate !== 'string') return null;
  const trimmed = expiryDate.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const utc = Date.UTC(year, month, day);
    return Number.isFinite(utc) ? utc : null;
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Computes deterministic days remaining until a product's expiry date
 * relative to the UTC calendar day of `nowMs`.
 */
export function computeDaysUntilExpiryDeterministic(
  expiryDate?: string,
  nowMs: number = Date.now()
): number | null {
  const expiryMs = parseExpiryDateToMidnightMs(expiryDate);
  if (expiryMs === null) return null;

  const nowDate = new Date(nowMs);
  const todayMidnightMs = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate()
  );

  return Math.round((expiryMs - todayMidnightMs) / MS_PER_DAY);
}

/**
 * Evaluates a single product's expiry status against the configured threshold window.
 */
export function evaluateProductExpiryStatus(
  expiryDate?: string,
  thresholdDays: number = 60,
  nowMs: number = Date.now()
): ProductExpiryEvaluation | null {
  const daysRemaining = computeDaysUntilExpiryDeterministic(expiryDate, nowMs);
  if (daysRemaining === null || !expiryDate) return null;

  const safeThreshold = Math.max(1, Math.round(thresholdDays || 60));

  if (daysRemaining < 0) {
    return {
      expiryDate,
      daysRemaining,
      severity: 'expired',
      isFlagged: true,
      recommendedAction: 'Quarantine & Write-Off',
    };
  }

  if (daysRemaining <= Math.min(14, safeThreshold)) {
    return {
      expiryDate,
      daysRemaining,
      severity: 'critical',
      isFlagged: true,
      recommendedAction: '25% Flash Clearance Now',
    };
  }

  if (daysRemaining <= Math.min(30, safeThreshold)) {
    return {
      expiryDate,
      daysRemaining,
      severity: 'warning',
      isFlagged: true,
      recommendedAction: '15% Clearance Promo / Bundle',
    };
  }

  if (daysRemaining <= safeThreshold) {
    return {
      expiryDate,
      daysRemaining,
      severity: 'upcoming',
      isFlagged: true,
      recommendedAction: 'FEFO Front-of-Shelf Priority',
    };
  }

  return {
    expiryDate,
    daysRemaining,
    severity: 'safe',
    isFlagged: false,
    recommendedAction: 'Normal Stock Rotation',
  };
}

/**
 * Resolves effective stock count for a product for a specific branch (or total across branches).
 */
export function resolveProductStockForBranch(product: Product, branchId?: string): number {
  if (branchId && branchId !== 'all' && product.branchStock) {
    const branchVal = (product.branchStock as Record<string, number | undefined>)[branchId];
    if (typeof branchVal === 'number' && Number.isFinite(branchVal)) {
      return Math.max(0, branchVal);
    }
  }
  return Math.max(0, Number(product.stock) || 0);
}

/**
 * Generates deduplicated automated expiry notifications for all products approaching expiry
 * (or already expired) with active stock > 0, preserving acknowledged notification IDs.
 */
export function buildAutomatedExpiryNotifications(params: {
  products: Product[];
  branchId?: string;
  thresholdDays?: number;
  acknowledgedIds?: string[];
  nowMs?: number;
}): ExpiryNotification[] {
  const {
    products,
    branchId = 'all',
    thresholdDays = 60,
    acknowledgedIds = [],
    nowMs = Date.now(),
  } = params;

  const ackSet = new Set(acknowledgedIds);
  const notifications: ExpiryNotification[] = [];

  for (const product of products) {
    const stockQty = resolveProductStockForBranch(product, branchId);
    if (stockQty <= 0) continue;

    const evalResult = evaluateProductExpiryStatus(product.expiryDate, thresholdDays, nowMs);
    if (!evalResult || !evalResult.isFlagged || evalResult.severity === 'safe') continue;

    const notifId = `exp-notif-${product.id}-${evalResult.expiryDate}`;
    const costAtRisk = Math.round(stockQty * (Number(product.costPrice) || 0) * 100) / 100;
    const retailAtRisk =
      Math.round(stockQty * (Number(product.sellingPrice || product.price) || 0) * 100) / 100;

    const title =
      evalResult.severity === 'expired'
        ? `Expired Batch Locked: ${product.name}`
        : evalResult.severity === 'critical'
        ? `Critical Expiry (${evalResult.daysRemaining}d left): ${product.name}`
        : `Approaching Expiry (${evalResult.daysRemaining}d left): ${product.name}`;

    const message =
      evalResult.severity === 'expired'
        ? `${stockQty} units (${product.batchNumber || 'Batch N/A'}) expired ${Math.abs(
            evalResult.daysRemaining
          )}d ago on ${evalResult.expiryDate}. Quarantine immediately.`
        : `${stockQty} units (${product.batchNumber || 'Batch N/A'}) expire on ${
            evalResult.expiryDate
          } (${evalResult.daysRemaining} days left). Recommended: ${evalResult.recommendedAction}.`;

    notifications.push({
      id: notifId,
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      category: product.category,
      batchNumber: product.batchNumber || 'BATCH-01',
      expiryDate: evalResult.expiryDate,
      daysRemaining: evalResult.daysRemaining,
      severity: evalResult.severity,
      stockQty,
      costAtRisk,
      retailAtRisk,
      recommendedAction: evalResult.recommendedAction,
      title,
      message,
      acknowledged: ackSet.has(notifId),
      detectedAt: nowMs,
    });
  }

  return notifications.sort((a, b) => {
    if (a.daysRemaining !== b.daysRemaining) return a.daysRemaining - b.daysRemaining;
    return b.costAtRisk - a.costAtRisk;
  });
}

/**
 * Generates the Daily 'Expiring Soon' Report for the Owner Dashboard.
 */
export function generateDailyExpiringSoonReport(params: {
  products: Product[];
  branchId?: string;
  branchLabel?: string;
  thresholdDays?: number;
  nowMs?: number;
}): DailyExpiringSoonReport {
  const {
    products,
    branchId = 'all',
    branchLabel = 'All Branches',
    thresholdDays = 60,
    nowMs = Date.now(),
  } = params;

  const reportDate = new Date(nowMs).toISOString().slice(0, 10);
  const notifications = buildAutomatedExpiryNotifications({
    products,
    branchId,
    thresholdDays,
    nowMs,
  });

  const items: ExpiringSoonReportRow[] = notifications.map((n) => ({
    productId: n.productId,
    sku: n.sku,
    productName: n.productName,
    category: n.category,
    batchNumber: n.batchNumber,
    expiryDate: n.expiryDate,
    daysRemaining: n.daysRemaining,
    severity: n.severity,
    stockQty: n.stockQty,
    costAtRisk: n.costAtRisk,
    retailAtRisk: n.retailAtRisk,
    recommendedAction: n.recommendedAction,
  }));

  let expiredCount = 0;
  let criticalCount = 0;
  let warningCount = 0;
  let upcomingCount = 0;
  let totalAtRiskUnits = 0;
  let totalCostAtRisk = 0;
  let totalRetailAtRisk = 0;

  for (const row of items) {
    if (row.severity === 'expired') expiredCount++;
    else if (row.severity === 'critical') criticalCount++;
    else if (row.severity === 'warning') warningCount++;
    else upcomingCount++;

    totalAtRiskUnits += row.stockQty;
    totalCostAtRisk += row.costAtRisk;
    totalRetailAtRisk += row.retailAtRisk;
  }

  return {
    id: `exp-report-${reportDate}-${branchId}`,
    reportDate,
    generatedAt: nowMs,
    thresholdDays: Math.max(1, Math.round(thresholdDays || 60)),
    branchId,
    branchLabel,
    summary: {
      totalFlaggedSkus: items.length,
      expiredCount,
      criticalCount,
      warningCount,
      upcomingCount,
      totalAtRiskUnits: Math.round(totalAtRiskUnits * 100) / 100,
      totalCostAtRisk: Math.round(totalCostAtRisk * 100) / 100,
      totalRetailAtRisk: Math.round(totalRetailAtRisk * 100) / 100,
    },
    items,
  };
}

/**
 * Formats the Daily 'Expiring Soon' Report into a clean CSV string for owner export.
 */
export function formatDailyExpiringSoonReportCsv(report: DailyExpiringSoonReport): string {
  const escapeCsv = (val: string | number) => {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const headers = [
    'Report Date',
    'Branch',
    'SKU',
    'Product Name',
    'Category',
    'Batch Number',
    'Expiry Date',
    'Days Remaining',
    'Status',
    'Units in Stock',
    'Cost Value at Risk',
    'Retail Value at Risk',
    'Recommended Action',
  ];

  const rows = report.items.map((item) => [
    report.reportDate,
    report.branchLabel,
    item.sku,
    item.productName,
    item.category,
    item.batchNumber,
    item.expiryDate,
    item.daysRemaining,
    item.severity.toUpperCase(),
    item.stockQty,
    item.costAtRisk,
    item.retailAtRisk,
    item.recommendedAction,
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
}

/**
 * Builds a concise plain-text WhatsApp daily expiry digest for the Store Owner.
 */
export function formatDailyExpiringSoonWhatsAppSummary(
  report: DailyExpiringSoonReport,
  storeName: string,
  currencySymbol: string = '₦'
): string {
  const fmt = (n: number) => `${currencySymbol}${Math.round(n).toLocaleString('en-US')}`;
  const lines = [
    `*${storeName.toUpperCase()} — DAILY EXPIRING SOON REPORT (${report.reportDate})*`,
    `Branch: ${report.branchLabel} | Window: Next ${report.thresholdDays} Days`,
    `Flagged SKUs: *${report.summary.totalFlaggedSkus}* (Expired: ${report.summary.expiredCount}, Critical <=14d: ${report.summary.criticalCount}, Warning <=30d: ${report.summary.warningCount})`,
    `Total Cost Value at Risk: *${fmt(report.summary.totalCostAtRisk)}* (Retail: ${fmt(report.summary.totalRetailAtRisk)})`,
    `--------------------------------`,
  ];

  if (report.items.length === 0) {
    lines.push('All active batches are healthy — zero items expiring within the alert window.');
  } else {
    report.items.slice(0, 10).forEach((item, idx) => {
      const statusLabel =
        item.daysRemaining < 0
          ? `EXPIRED ${Math.abs(item.daysRemaining)}d ago`
          : `${item.daysRemaining}d left`;
      lines.push(
        `${idx + 1}. ${item.productName} (${item.sku}) — ${item.stockQty} units • Exp: ${item.expiryDate} (${statusLabel}) • Risk: ${fmt(item.costAtRisk)}`
      );
    });
  }

  return lines.join('\n');
}
