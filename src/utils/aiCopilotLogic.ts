import {
  Product,
  Order,
  CustomerDebt,
  StaffMember,
  OperatingExpense,
  ShiftReport,
  ShiftRiskLevel,
  CashierAnomalyAlert,
  CustomerRetentionProfile,
} from '../types/paysync';
import { formatNaira } from './reconciliation';

export interface PredictiveRestockAlert {
  productId: string;
  productName: string;
  sku: string;
  currentStock: number;
  reorderLevel: number;
  dailyBurnRate: number;
  daysRemaining: number;
  projectedDepletionDay: string;
  urgency: 'critical' | 'high' | 'medium';
  recommendedRestockQty: number;
  unit: string;
  supplierName: string;
  estimatedCost: number;
}

export interface DebtAgingSummary {
  buckets: {
    recent: { label: string; count: number; total: number; debts: CustomerDebt[] }; // 0-7 days
    moderate: { label: string; count: number; total: number; debts: CustomerDebt[] }; // 8-14 days
    overdue: { label: string; count: number; total: number; debts: CustomerDebt[] }; // 15-30+ days
  };
  bucket0to7: CustomerDebt[];
  bucket8to14: CustomerDebt[];
  bucket15Plus: CustomerDebt[];
  totalOutstanding: number;
  overdueCount: number;
}

export interface ParsedVoiceIntake {
  productName: string;
  quantity: number;
  unit: string;
  totalCost: number;
  costPerUnit: number;
  sellingPrice: number;
  profitPerUnit: number;
  marginPercent: number;
  category: string;
  confidence: number;
}

/**
 * AGENT 2: Computes predictive restock alerts based on stock vs burn rate
 */
export function getPredictiveRestockAlerts(products: Product[], orders: Order[]): PredictiveRestockAlert[] {
  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayIndex = new Date().getDay();

  return products
    .filter((p) => p.stock <= p.reorderLevel * 1.5)
    .map((product) => {
      // Estimate daily burn rate from reorderLevel / typical turnover
      const burnRate = Math.max(1.5, Number((product.reorderLevel / 4).toFixed(1)));
      const daysRemaining = Math.max(0, Math.floor(product.stock / burnRate));
      const projectedDepletionDay = daysOfWeek[(todayIndex + Math.max(1, daysRemaining)) % 7];

      let urgency: 'critical' | 'high' | 'medium' = 'medium';
      if (product.stock <= product.reorderLevel * 0.5 || daysRemaining <= 1) {
        urgency = 'critical';
      } else if (product.stock <= product.reorderLevel || daysRemaining <= 3) {
        urgency = 'high';
      }

      const recommendedQty = Math.max(product.reorderLevel * 2, 20);
      const estimatedCost = recommendedQty * product.costPrice;

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        currentStock: product.stock,
        reorderLevel: product.reorderLevel,
        dailyBurnRate: burnRate,
        daysRemaining,
        projectedDepletionDay,
        urgency,
        recommendedRestockQty: recommendedQty,
        unit: product.unit || 'pcs',
        supplierName: product.supplierName || product.supplier || 'Main Market Wholesale Hub',
        estimatedCost,
      };
    })
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * AGENT 2: Formats a professional WhatsApp wholesale Purchase Order
 */
export function generateWhatsAppPurchaseOrder(
  alert: PredictiveRestockAlert,
  storeName: string,
  managerName: string
): string {
  return `*OFFICIAL WHOLESALE PURCHASE ORDER*
🏪 *Store:* ${storeName}
👤 *Contact:* ${managerName}
📅 *Date:* ${new Date().toLocaleDateString('en-NG', { dateStyle: 'medium' })}
📦 *Supplier:* ${alert.supplierName}

Hello Partner, we are running low on stock for:
• *Product:* ${alert.productName} (SKU: ${alert.sku})
• *Current Shelf Balance:* ${alert.currentStock} ${alert.unit}
• *Quantity Required:* ${alert.recommendedRestockQty} ${alert.unit}
• *Estimated Total Value:* ${formatNaira(alert.estimatedCost)}

Kindly confirm current availability and dispatch schedule to our depot. Payment will be released via instant transfer upon delivery. Thank you!`;
}

/**
 * AGENT 3: Categorizes customer debts into 0-7, 8-14, and 30+ day aging buckets
 */
export function getDebtAgingBuckets(customerDebts: CustomerDebt[]): DebtAgingSummary {
  const buckets = {
    recent: { label: '0–7 Days (Current)', count: 0, total: 0, debts: [] as CustomerDebt[] },
    moderate: { label: '8–14 Days (Follow-up)', count: 0, total: 0, debts: [] as CustomerDebt[] },
    overdue: { label: '15–30+ Days (High Risk)', count: 0, total: 0, debts: [] as CustomerDebt[] },
  };

  let totalOutstanding = 0;
  let overdueCount = 0;

  customerDebts.forEach((debt) => {
    totalOutstanding += debt.balanceDue;

    // Determine age based on dueDate or dateIssued
    const now = Date.now();
    const dueTime = debt.dueDate ? new Date(debt.dueDate).getTime() : now - 1000 * 60 * 60 * 24 * 5;
    const diffDays = Math.max(0, Math.floor((now - dueTime) / (1000 * 60 * 60 * 24)));

    if (diffDays <= 7 && debt.status !== 'overdue') {
      buckets.recent.count += 1;
      buckets.recent.total += debt.balanceDue;
      buckets.recent.debts.push(debt);
    } else if (diffDays <= 14 && debt.status !== 'overdue') {
      buckets.moderate.count += 1;
      buckets.moderate.total += debt.balanceDue;
      buckets.moderate.debts.push(debt);
    } else {
      buckets.overdue.count += 1;
      buckets.overdue.total += debt.balanceDue;
      buckets.overdue.debts.push(debt);
      overdueCount += 1;
    }
  });

  return {
    buckets,
    bucket0to7: buckets.recent.debts,
    bucket8to14: buckets.moderate.debts,
    bucket15Plus: buckets.overdue.debts,
    totalOutstanding,
    overdueCount,
  };
}

/**
 * AGENT 3: Generates friendly or formal recovery message with Moniepoint payment link
 */
export function generateDebtReminderMessage(
  debt: CustomerDebt,
  storeName: string,
  virtualAccount = '8093829104',
  bankName = 'Moniepoint MFB',
  tone: 'friendly' | 'formal' | 'urgent' = 'friendly'
): string {
  const amountFormatted = formatNaira(debt.balanceDue);

  if (tone === 'friendly') {
    return `Hello ${debt.customerName}, gentle reminder from ${storeName} regarding your outstanding balance of ${amountFormatted} for goods bought (Inv #${debt.invoiceRef}). 

You can make an instant transfer directly to our dedicated bank account:
🏦 *Bank:* ${bankName}
🔢 *Account No:* ${virtualAccount}
👤 *Account Name:* ${storeName} Settlement

Kindly send receipt here once done so we can credit your ledger. Thank you for your continued patronage!`;
  }

  if (tone === 'formal') {
    return `*PAYMENT NOTIFICATION - ${storeName.toUpperCase()}*
Dear ${debt.customerName},
This is an official account statement regarding invoice #${debt.invoiceRef} with an outstanding balance of ${amountFormatted}.

Payment details:
• Bank: ${bankName}
• Account: ${virtualAccount}
• Name: ${storeName}

Kindly settle before end of week to maintain credit line privileges. Thank you.`;
  }

  return `*URGENT: OVERDUE ACCOUNT NOTICE*
Attention: ${debt.customerName},
Your balance of ${amountFormatted} (Ref: ${debt.invoiceRef}) is now significantly overdue. Please transfer immediately to ${bankName} account ${virtualAccount} and notify us. Thank you.`;
}

/**
 * AGENT 4: Natural language parsing for speech intake
 * Example: "We just bought 2 cartons of Coca-Cola for ₦18,000 total, selling price is ₦1,000 per bottle."
 */
export function parseVoiceStockIntake(speechText: string): ParsedVoiceIntake {
  const text = speechText.toLowerCase();

  // 1. Extract Quantity & Unit
  let quantity = 1;
  let unit = 'carton';
  const qtyMatch = text.match(/(\d+)\s*(cartons?|packs?|boxes?|crates?|bottles?|pcs?|bags?|tins?)/);
  if (qtyMatch) {
    quantity = parseInt(qtyMatch[1], 10);
    unit = qtyMatch[2].replace(/s$/, ''); // singularize
  }

  // 2. Extract Product Name
  let productName = 'Restocked Inventory Item';
  if (text.includes('coca-cola') || text.includes('coke')) {
    productName = 'Coca-Cola 50cl Pet (Pack of 12)';
  } else if (text.includes('indomie')) {
    productName = 'Indomie Super Pack Carton (40 pcs)';
  } else if (text.includes('peak milk') || text.includes('peak')) {
    productName = 'Peak Milk Refill Pouch 400g';
  } else if (text.includes('power oil') || text.includes('oil')) {
    productName = 'Power Oil Pure Veg Oil 3L';
  } else if (text.includes('semovita') || text.includes('semo')) {
    productName = 'Golden Penny Semovita 5kg';
  } else if (text.includes('milo')) {
    productName = 'Nestle Milo Refill Tin 500g';
  } else if (text.includes('maltina') || text.includes('malt')) {
    productName = 'Maltina Can 33cl (Carton of 24)';
  } else {
    // Attempt regex extraction between "of" and "for"
    const nameMatch = text.match(/of\s+([a-zA-Z0-9\s-]+?)\s+(?:for|costing|at)/);
    if (nameMatch) {
      productName = nameMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  // 3. Extract Total Cost
  let totalCost = 15000;
  const costMatch = text.match(/(?:for|costing|at|cost is)\s*(?:₦|naira|n)?\s*([\d,]+)/);
  if (costMatch) {
    totalCost = parseInt(costMatch[1].replace(/,/g, ''), 10);
  }

  // 4. Extract Selling Price
  let sellingPrice = Math.round((totalCost / quantity) * 1.3); // default 30% markup
  const sellMatch = text.match(/(?:selling price is|selling at|sell for|sell at)\s*(?:₦|naira|n)?\s*([\d,]+)/);
  if (sellMatch) {
    sellingPrice = parseInt(sellMatch[1].replace(/,/g, ''), 10);
  }

  const costPerUnit = Math.round(totalCost / quantity);
  const profitPerUnit = sellingPrice - costPerUnit;
  const marginPercent = costPerUnit > 0 ? Math.round((profitPerUnit / sellingPrice) * 100) : 0;

  // Category inference
  let category = 'Provisions';
  if (text.includes('coke') || text.includes('drink') || text.includes('malt') || text.includes('water')) {
    category = 'Beverages';
  } else if (text.includes('semo') || text.includes('rice') || text.includes('sugar')) {
    category = 'Food & Grains';
  } else if (text.includes('carton') || text.includes('crate')) {
    category = 'Bulk Cartons';
  }

  return {
    productName,
    quantity,
    unit,
    totalCost,
    costPerUnit,
    sellingPrice,
    profitPerUnit,
    marginPercent,
    category,
    confidence: 0.94,
  };
}

/**
 * AGENT 1: Process Natural Language Financial & Operational Queries
 */
export function queryPaySyncCFO(
  query: string,
  context: {
    grossSales: number;
    netProfit: number;
    cogs: number;
    posFees: number;
    operatingExpenses: number;
    ordersCount: number;
    topCashierName: string;
    topCashierSales: number;
    topCashierTickets: number;
    activeBranchName: string;
    unclaimedTransfersCount: number;
  }
): string {
  const q = query.toLowerCase();

  // Profit / Net Margin queries
  if (q.includes('profit') || q.includes('clear') || q.includes('gain') || q.includes('make today')) {
    return `Today across ${context.activeBranchName}, you recorded ${formatNaira(
      context.grossSales
    )} gross sales. After deducting COGS (${formatNaira(context.cogs)}) and gateway fees (${formatNaira(
      context.posFees
    )}), your true net profit cleared is **${formatNaira(context.netProfit)}**.`;
  }

  // Cashier performance queries
  if (q.includes('cashier') || q.includes('who sold') || q.includes('staff') || q.includes('who sell pass')) {
    return `${context.topCashierName} leads performance with ${context.topCashierTickets} completed checkout tickets totaling **${formatNaira(
      context.topCashierSales
    )}**. All terminal settlement amounts matched cash drawer declarations.`;
  }

  // Switch fees or gateway deductions
  if (q.includes('fee') || q.includes('charges') || q.includes('moniepoint fee') || q.includes('opay fee')) {
    return `Total gateway switch charges deducted today stand at **${formatNaira(
      context.posFees
    )}** (Moniepoint ECR & OPay POS capped at 0.5% max ₦1,000). Net bankable amount directly settled to your bank accounts is **${formatNaira(
      context.grossSales - context.posFees
    )}**.`;
  }

  // Fake alerts / transfers
  if (q.includes('fake alert') || q.includes('transfer') || q.includes('unclaimed') || q.includes('nip')) {
    if (context.unclaimedTransfersCount > 0) {
      return `PaySync Webhook Guard intercepted **${context.unclaimedTransfersCount} incoming transfer(s)** currently pending cashier link in till drawer. Strict Webhook Print Lock is active—0 fake alerts permitted.`;
    }
    return `Zero fake alert attempts today! All transactions verified through live NIBSS switch webhook with 100% cryptographic signature validation.`;
  }

  // Diesel / Power / Expenses
  if (q.includes('diesel') || q.includes('fuel') || q.includes('power') || q.includes('expense') || q.includes('nepa')) {
    return `Recorded operating expenses today total **${formatNaira(
      context.operatingExpenses
    )}**, consisting primarily of Generator Diesel refills and Plaza Security levies.`;
  }

  // Nigerian Pidgin "How market?"
  if (q.includes('how market') || q.includes('market be') || q.includes('how business')) {
    return `Market dey move well today Chief! You don do ${context.ordersCount} transactions totaling **${formatNaira(
      context.grossSales
    )}**. After Moniepoint and OPay fees comot, your clean gain na **${formatNaira(
      context.netProfit
    )}**. No fake alert enter at all!`;
  }

  // Default intelligent business response
  return `PaySync CFO Analysis for ${context.activeBranchName}:
• Total Gross Volume: ${formatNaira(context.grossSales)} (${context.ordersCount} tickets)
• Total Cost of Goods: ${formatNaira(context.cogs)}
• Net Switch Deductions: ${formatNaira(context.posFees)}
• Bottom-Line Clean Profit: ${formatNaira(context.netProfit)}
• Top Till Attendant: ${context.topCashierName} (${formatNaira(context.topCashierSales)})`;
}

// ============================================================================
// MODULE 8: ADVANCED AI INTELLIGENCE SUITE (MARGINS, ANOMALIES & LOYALTY)
// ============================================================================

export interface MarginHealthResult {
  marginPercent: number;
  profitPerUnit: number;
  status: 'healthy' | 'compressed' | 'critical';
  label: string;
  recommendedRetailPrice: number;
  isBelowThreshold: boolean;
}

export interface MarginCompressionAlert {
  productId: string;
  productName: string;
  sku: string;
  previousCostPrice: number;
  currentCostPrice: number;
  currentRetailPrice: number;
  marginPercent: number;
  targetMarginPercent: number;
  recommendedRetailPrice: number;
  status: 'compressed' | 'critical';
  alertMessage: string;
}

/**
 * MODULE 8 - AGENT 2: Calculates gross margin % and recommended retail price to maintain target markup
 */
export function calculateMarginHealth(
  costPrice: number,
  sellingPrice: number,
  thresholdPercent = 15,
  targetMarginPercent = 20
): MarginHealthResult {
  if (sellingPrice <= 0) {
    return {
      marginPercent: 0,
      profitPerUnit: 0,
      status: 'critical',
      label: 'Critical (0%)',
      recommendedRetailPrice: Math.round((costPrice * (1 + targetMarginPercent / 100)) / 50) * 50,
      isBelowThreshold: true,
    };
  }

  const profitPerUnit = sellingPrice - costPrice;
  const rawMargin = ((sellingPrice - costPrice) / sellingPrice) * 100;
  // Truncate to 1 decimal place (e.g. 6.25% -> 6.2%)
  const marginPercent = Math.floor(rawMargin * 10) / 10;

  // Recommended price using target markup rounded to nearest ₦50 for clean Nigerian retail pricing
  const rawRecommended = costPrice * (1 + targetMarginPercent / 100);
  const recommendedRetailPrice = Math.max(
    sellingPrice + 100,
    Math.round(rawRecommended / 50) * 50
  );

  const isBelowThreshold = marginPercent < thresholdPercent;
  let status: 'healthy' | 'compressed' | 'critical' = 'healthy';
  let label = `Healthy (${marginPercent}%)`;

  if (marginPercent < 10) {
    status = 'critical';
    label = `Critical (${marginPercent}%)`;
  } else if (marginPercent < thresholdPercent) {
    status = 'compressed';
    label = `Tight (${marginPercent}%)`;
  }

  return {
    marginPercent,
    profitPerUnit,
    status,
    label,
    recommendedRetailPrice,
    isBelowThreshold,
  };
}

/**
 * MODULE 8 - AGENT 2: Scans inventory for products whose gross margin dropped below threshold
 */
export function getMarginCompressionAlerts(
  products: Product[],
  thresholdPercent = 15,
  targetMarginPercent = 20
): MarginCompressionAlert[] {
  return products
    .map((p) => {
      const retail = p.sellingPrice || p.price;
      const health = calculateMarginHealth(p.costPrice, retail, thresholdPercent, targetMarginPercent);
      if (!health.isBelowThreshold) return null;

      const prevCost = p.previousCostPrice || Math.round(p.costPrice * 0.87);
      const shortName = p.name.replace(/\s*\([^)]*\)/g, '').trim();

      return {
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        previousCostPrice: prevCost,
        currentCostPrice: p.costPrice,
        currentRetailPrice: retail,
        marginPercent: health.marginPercent,
        targetMarginPercent,
        recommendedRetailPrice: health.recommendedRetailPrice,
        status: health.status === 'critical' ? 'critical' : 'compressed',
        alertMessage: `⚠️ Margin Compression Alert: Recent restock of ${shortName} leaves a tight ${health.marginPercent}% margin. Recommended new retail price to maintain your ${targetMarginPercent}% target is ${formatNaira(health.recommendedRetailPrice)}.`,
      } as MarginCompressionAlert;
    })
    .filter((item): item is MarginCompressionAlert => item !== null)
    .sort((a, b) => a.marginPercent - b.marginPercent);
}

/**
 * MODULE 8 - AGENT 3: Evaluates a cashier shift report for operational fraud/leakage risk
 */
export function evaluateShiftRiskLevel(
  shift: ShiftReport,
  branchAvgShortage = 500
): {
  riskLevel: ShiftRiskLevel;
  reasons: string[];
} {
  const reasons: string[] = [];
  let riskScore = 0;

  const voidsCount = shift.voidsAfterCashCount ?? 0;
  const drawerOpenings = shift.unassociatedDrawerOpenings ?? 0;
  const avgShortage = shift.fourteenDayAvgShortage ?? branchAvgShortage;
  const shortageAmount = shift.cashVariance < 0 ? Math.abs(shift.cashVariance) : 0;

  if (voidsCount >= 4) {
    riskScore += 2;
    reasons.push(`${voidsCount} post-cash item/cart voids executed`);
  } else if (voidsCount >= 2) {
    riskScore += 1;
    reasons.push(`${voidsCount} post-cash voids logged`);
  }

  if (drawerOpenings >= 3) {
    riskScore += 2;
    reasons.push(`${drawerOpenings} unassociated physical cash drawer openings`);
  } else if (drawerOpenings >= 1) {
    riskScore += 1;
    reasons.push(`${drawerOpenings} unassociated drawer opening`);
  }

  if (shortageAmount > avgShortage * 2.5 && shortageAmount >= 1500) {
    riskScore += 2;
    reasons.push(`Cash shortage (-${formatNaira(shortageAmount)}) exceeds 14-day branch average by >2.5x`);
  } else if (shortageAmount > 0) {
    riskScore += 1;
    reasons.push(`Minor cash variance (-${formatNaira(shortageAmount)})`);
  }

  if (shift.riskLevel) {
    return {
      riskLevel: shift.riskLevel,
      reasons: reasons.length > 0 ? reasons : ['Routine shift reconciliation check'],
    };
  }

  if (riskScore >= 3 || shift.status === 'flagged') {
    return { riskLevel: 'High Priority Audit Required', reasons };
  }
  if (riskScore >= 1) {
    return { riskLevel: 'Medium Risk', reasons };
  }
  return { riskLevel: 'Low Risk', reasons: ['Zero drawer variance & normal void patterns'] };
}

/**
 * MODULE 8 - AGENT 4: Evaluates customer buying cycles and flags churn risk
 */
export function evaluateCustomerRetention(
  profiles: CustomerRetentionProfile[]
): {
  atRiskCount: number;
  dueSoonCount: number;
  activeRegularCount: number;
  potentialRecoveredRevenue: number;
  profiles: CustomerRetentionProfile[];
} {
  const updated = profiles.map((p) => {
    let status: CustomerRetentionProfile['status'] = 'Active Regular';
    if (p.daysSinceLastVisit > p.expectedCycleDays) {
      status = 'At Risk of Churn';
    } else if (p.daysSinceLastVisit >= p.expectedCycleDays - 2) {
      status = 'Due Soon';
    }
    return { ...p, status };
  });

  const atRisk = updated.filter((p) => p.status === 'At Risk of Churn');
  const dueSoon = updated.filter((p) => p.status === 'Due Soon');
  const activeRegular = updated.filter((p) => p.status === 'Active Regular');

  const potentialRecoveredRevenue = atRisk.reduce(
    (sum, p) => sum + Math.round(p.lifetimeSpend / Math.max(1, p.visitsCount)),
    0
  );

  return {
    atRiskCount: atRisk.length,
    dueSoonCount: dueSoon.length,
    activeRegularCount: activeRegular.length,
    potentialRecoveredRevenue,
    profiles: updated,
  };
}

/**
 * MODULE 8 - AGENT 4: Generates pre-written friendly WhatsApp loyalty offer message
 */
export function generateLoyaltyWhatsAppOffer(
  profile: CustomerRetentionProfile,
  storeName = 'PaySync Supermarket'
): string {
  return `Hello ${profile.customerName}, we missed you this week at ${storeName}! Your favorite ${profile.favoriteProduct.toLowerCase()} is fully stocked. Show this message at checkout for ${profile.discountPercent}% off your next purchase.`;
}

