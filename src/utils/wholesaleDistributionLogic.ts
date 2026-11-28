import {
  BusinessVerticalType,
  AnalyticsVerticalId,
  CartItem,
  CustomerDebt,
  CustomerProfile,
  Product,
} from '../types/paysync';

/**
 * Returns the effective single/base unit label for a product (e.g. 'Bottle', 'Piece', 'Bag', 'Meter', 'Unit').
 */
export function getEffectiveBaseUnitLabel(product: Pick<Product, 'baseUnitLabel' | 'unit'>): string {
  const raw = (product.baseUnitLabel || product.unit || 'Unit').trim();
  return raw.length > 0 ? raw : 'Unit';
}

export interface EffectiveBulkConfig {
  hasBulk: boolean;
  bulkUnitLabel: string;
  unitsPerBulk: number;
  bulkPrice: number;
  bulkRetailPrice: number;
  bulkWholesalePrice: number;
  unitWholesalePrice: number;
}

/**
 * Normalizes both new (`bulkUnitLabel`, `unitsPerBulk`, `bulkPrice`, `wholesalePrice`)
 * and legacy (`cartonRatio`, `wholesaleCartonPrice`) pack/crate fields on a Product.
 */
export function getEffectiveBulkConfig(product: Product): EffectiveBulkConfig {
  const unitsPerBulk = Number(product.unitsPerBulk ?? product.cartonRatio ?? 0);
  const hasBulk = Number.isFinite(unitsPerBulk) && unitsPerBulk > 1;
  const bulkUnitLabel = (product.bulkUnitLabel || 'Carton').trim() || 'Carton';

  const unitWholesalePrice =
    typeof product.wholesalePrice === 'number' && product.wholesalePrice > 0
      ? product.wholesalePrice
      : product.price;

  const defaultBulkFromWholesale = hasBulk ? Math.round(unitWholesalePrice * unitsPerBulk) : product.price;

  const explicitBulkPrice =
    typeof product.bulkPrice === 'number' && product.bulkPrice > 0
      ? product.bulkPrice
      : typeof product.wholesaleCartonPrice === 'number' && product.wholesaleCartonPrice > 0
      ? product.wholesaleCartonPrice
      : defaultBulkFromWholesale;

  return {
    hasBulk,
    bulkUnitLabel,
    unitsPerBulk: hasBulk ? unitsPerBulk : 1,
    bulkPrice: explicitBulkPrice,
    bulkRetailPrice: explicitBulkPrice,
    bulkWholesalePrice: explicitBulkPrice,
    unitWholesalePrice,
  };
}

export interface DualPackStockDisplay {
  hasBulk: boolean;
  hasBulkBreakdown: boolean;
  primaryLabel: string;
  totalBaseLabel: string;
  secondaryTotalLabel: string;
  packsCount: number;
  remainderUnits: number;
  baseUnitLabel: string;
  bulkUnitLabel: string;
}

export function pluralizeUnit(label: string, count: number): string {
  const clean = label.trim();
  if (!clean) return 'Units';
  const lower = clean.toLowerCase();
  // Short metric abbreviations don't pluralize with 's'
  if (['kg', 'g', 'm', 'cm', 'mm', 'l', 'ml', 'pcs'].includes(lower)) {
    return clean;
  }
  if (count === 1) return clean;
  if (lower.endsWith('s') || lower.endsWith('x') || lower.endsWith('ch') || lower.endsWith('sh')) {
    return clean.endsWith('s') ? clean : `${clean}es`;
  }
  return `${clean}s`;
}

/**
 * Formats base-unit stock into dual pack/unit breakdown when a pack/crate is configured.
 * Example: 173 base units with 12 Bottles/Crate ->
 *   primaryLabel: "14 Crates, 5 Bottles"
 *   totalBaseLabel: "173 total"
 */
export function formatDualPackStock(stockBaseUnits: number, product: Product): DualPackStockDisplay {
  const safeStock = Number.isFinite(stockBaseUnits) ? Math.max(0, stockBaseUnits) : 0;
  const baseUnitLabel = getEffectiveBaseUnitLabel(product);
  const bulk = getEffectiveBulkConfig(product);

  const formattedTotalNum = Number.isInteger(safeStock) ? String(safeStock) : safeStock.toFixed(2).replace(/\.?0+$/, '');

  if (!bulk.hasBulk || bulk.unitsPerBulk <= 1) {
    return {
      hasBulk: false,
      hasBulkBreakdown: false,
      primaryLabel: `${formattedTotalNum} ${pluralizeUnit(baseUnitLabel, safeStock)}`,
      totalBaseLabel: `${formattedTotalNum} total`,
      secondaryTotalLabel: `${formattedTotalNum} total`,
      packsCount: 0,
      remainderUnits: safeStock,
      baseUnitLabel,
      bulkUnitLabel: bulk.bulkUnitLabel,
    };
  }

  const packsCount = Math.floor(safeStock / bulk.unitsPerBulk);
  const rawRemainder = safeStock - packsCount * bulk.unitsPerBulk;
  const remainderUnits = Math.round(rawRemainder * 100) / 100;
  const remainderStr = Number.isInteger(remainderUnits)
    ? String(remainderUnits)
    : remainderUnits.toFixed(2).replace(/\.?0+$/, '');

  const packPart = `${packsCount} ${pluralizeUnit(bulk.bulkUnitLabel, packsCount)}`;
  const unitPart = `${remainderStr} ${pluralizeUnit(baseUnitLabel, remainderUnits)}`;

  return {
    hasBulk: true,
    hasBulkBreakdown: true,
    primaryLabel: `${packPart}, ${unitPart}`,
    totalBaseLabel: `${formattedTotalNum} total`,
    secondaryTotalLabel: `${formattedTotalNum} total`,
    packsCount,
    remainderUnits,
    baseUnitLabel,
    bulkUnitLabel: bulk.bulkUnitLabel,
  };
}

export interface ComputedCartItemPricing {
  unitMode: 'base' | 'bulk';
  unitLabel: string;
  unitDisplayLabel: string;
  unitDisplayBadge: string;
  baseUnitLabel: string;
  unitPrice: number;
  lineTotal: number;
  baseUnitsDeducted: number;
  isWholesaleApplied: boolean;
}

/**
 * Deterministic calculator for a single cart item factoring in:
 * - unitMode ('base' | 'bulk') or legacy unitType ('single' | 'carton')
 * - cartPriceTier ('retail' | 'wholesale')
 * - decimal quantities when allowDecimalQty is enabled
 */
export function computeCartItemPricing(
  item: CartItem,
  cartPriceTier: 'retail' | 'wholesale' = 'retail'
): ComputedCartItemPricing {
  const product = item.product;
  const baseUnitLabel = getEffectiveBaseUnitLabel(product);
  const bulk = getEffectiveBulkConfig(product);

  const isBulkMode =
    bulk.hasBulk && (item.unitMode === 'bulk' || item.unitType === 'carton');

  const rawQty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
  const qty = product.allowDecimalQty && !isBulkMode
    ? Math.round(rawQty * 1000) / 1000
    : Math.max(0, rawQty);

  const effectiveTier = item.priceTier || cartPriceTier;

  let unitPrice = product.price;
  let isWholesaleApplied = false;

  if (isBulkMode) {
    unitPrice = effectiveTier === 'wholesale' ? bulk.bulkWholesalePrice : bulk.bulkRetailPrice;
    isWholesaleApplied =
      effectiveTier === 'wholesale' ||
      unitPrice < product.price * bulk.unitsPerBulk;
  } else {
    if (
      effectiveTier === 'wholesale' &&
      typeof product.wholesalePrice === 'number' &&
      product.wholesalePrice > 0
    ) {
      unitPrice = product.wholesalePrice;
      isWholesaleApplied = product.wholesalePrice !== product.price;
    } else {
      unitPrice = product.price;
      isWholesaleApplied = false;
    }
  }

  const lineTotal = Math.round(unitPrice * qty * 100) / 100;
  const baseUnitsDeducted = isBulkMode
    ? Math.round(qty * bulk.unitsPerBulk * 1000) / 1000
    : qty;

  const unitLabel = isBulkMode
    ? `${bulk.bulkUnitLabel} (${bulk.unitsPerBulk})`
    : baseUnitLabel;

  return {
    unitMode: isBulkMode ? 'bulk' : 'base',
    unitLabel,
    unitDisplayLabel: unitLabel,
    unitDisplayBadge: isBulkMode
      ? `${bulk.bulkUnitLabel} of ${bulk.unitsPerBulk} ${pluralizeUnit(baseUnitLabel, bulk.unitsPerBulk)}`
      : baseUnitLabel,
    baseUnitLabel,
    unitPrice,
    lineTotal,
    baseUnitsDeducted,
    isWholesaleApplied,
  };
}

/**
 * Formats the warranty expiration badge for Solar, Inverter, Battery, and Hardware items.
 * Example: "Warranty: 24 Months (Valid until Nov 28, 2028)"
 */
export function computeWarrantyExpiryDateLabel(
  warrantyMonths?: number,
  saleTimestamp: number = Date.now()
): string | null {
  if (typeof warrantyMonths !== 'number' || !Number.isFinite(warrantyMonths) || warrantyMonths <= 0) {
    return null;
  }
  const months = Math.round(warrantyMonths);
  const expiryDate = new Date(saleTimestamp);
  expiryDate.setMonth(expiryDate.getMonth() + months);

  const formattedDate = expiryDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return `Warranty: ${months} ${months === 1 ? 'Month' : 'Months'} (Valid until ${formattedDate})`;
}

/**
 * Returns true when the active business vertical uses "Serial Number" instead of "IMEI".
 */
export function isSerialNumberVertical(
  vertical?: BusinessVerticalType | AnalyticsVerticalId | string | null
): boolean {
  return vertical === 'solar_energy' || vertical === 'hardware_building';
}

export interface CreditLimitEvaluation {
  balanceDue: number;
  newBalanceFromSale: number;
  currentOwed: number;
  projectedTotalOwed: number;
  creditLimit?: number;
  isExceeded: boolean;
  requiresManagerApproval: boolean;
  canProceed: boolean;
  canProceedWithoutOverride: boolean;
  warningMessage?: string;
}

/**
 * Evaluates a Part-Payment / Credit checkout against the customer's existing open debts and creditLimit.
 * Cashiers are blocked when `currentOwed + balanceDue > customer.creditLimit`; Owners/Managers can approve.
 */
export function evaluateCustomerCreditLimit(params: {
  customer?: CustomerProfile | null;
  existingDebts: CustomerDebt[];
  customerName?: string;
  customerPhone?: string;
  totalBill: number;
  amountPaidToday: number;
  userRole?: string;
  currencySymbol?: string;
}): CreditLimitEvaluation {
  const {
    customer,
    existingDebts,
    customerName,
    customerPhone,
    totalBill,
    amountPaidToday,
    userRole = 'cashier',
    currencySymbol = '₦',
  } = params;

  const safeTotal = Math.max(0, Number(totalBill) || 0);
  const safePaid = Math.min(safeTotal, Math.max(0, Number(amountPaidToday) || 0));
  const balanceDue = Math.round((safeTotal - safePaid) * 100) / 100;

  const cleanPhone = (customer?.phone || customerPhone || '').replace(/\D/g, '');
  const cleanName = (customer?.name || customerName || '').trim().toLowerCase();

  const currentOwed = existingDebts
    .filter((d) => {
      const rem = typeof (d as any).balanceDue === 'number'
        ? (d as any).balanceDue
        : typeof (d as any).balanceRemaining === 'number'
        ? (d as any).balanceRemaining
        : 0;
      if (d.status === 'cleared' || (d as any).status === 'paid' || rem <= 0) return false;
      const debtPhone = (d.phone || d.phoneNumber || '').replace(/\D/g, '');
      const debtName = (d.customerName || '').trim().toLowerCase();
      if (cleanPhone && debtPhone && cleanPhone === debtPhone) return true;
      if (cleanName && debtName && cleanName === debtName) return true;
      return false;
    })
    .reduce((sum, d) => {
      const rem = typeof (d as any).balanceDue === 'number'
        ? (d as any).balanceDue
        : typeof (d as any).balanceRemaining === 'number'
        ? (d as any).balanceRemaining
        : 0;
      return sum + Math.max(0, rem);
    }, 0);

  const projectedTotalOwed = Math.round((currentOwed + balanceDue) * 100) / 100;
  const creditLimit =
    customer && typeof customer.creditLimit === 'number' && customer.creditLimit > 0
      ? customer.creditLimit
      : undefined;

  const isExceeded =
    balanceDue > 0 && typeof creditLimit === 'number' && projectedTotalOwed > creditLimit;

  const isSupervisor = userRole === 'owner' || userRole === 'manager' || userRole === 'super_admin';
  const requiresManagerApproval = isExceeded && !isSupervisor;
  const canProceed = !requiresManagerApproval;

  const warningMessage = isExceeded
    ? `Credit limit of ${currencySymbol}${creditLimit!.toLocaleString()} exceeded — Owner/Manager approval required`
    : undefined;

  return {
    balanceDue,
    newBalanceFromSale: balanceDue,
    currentOwed,
    projectedTotalOwed,
    creditLimit,
    isExceeded,
    requiresManagerApproval,
    canProceed,
    canProceedWithoutOverride: canProceed,
    warningMessage,
  };
}

/**
 * Converts received stock in Suppliers & Restock (Manual GRN) from either Packs/Crates or Single Units
 * into base units and computes the per-base-unit landing cost.
 */
export function convertGrnReceivedToBaseUnits(
  qtyReceived: number,
  receiveMode: 'base' | 'bulk',
  unitsPerBulk?: number
): number;
export function convertGrnReceivedToBaseUnits(
  qtyReceived: number,
  unitOrPackCost: number,
  receiveMode: 'base' | 'bulk',
  unitsPerBulk?: number
): { baseUnitsAdded: number; effectiveBaseUnitCost: number };
export function convertGrnReceivedToBaseUnits(
  qtyReceived: number,
  arg2: number | 'base' | 'bulk',
  arg3?: 'base' | 'bulk' | number,
  arg4: number = 1
): number | { baseUnitsAdded: number; effectiveBaseUnitCost: number } {
  const safeQty = Math.max(0, Number(qtyReceived) || 0);
  if (typeof arg2 === 'string') {
    const receiveMode = arg2;
    const unitsPerBulk = typeof arg3 === 'number' ? arg3 : 1;
    const safeMultiplier = receiveMode === 'bulk' && unitsPerBulk > 1 ? unitsPerBulk : 1;
    return Math.round(safeQty * safeMultiplier * 1000) / 1000;
  }

  const safeCost = Math.max(0, Number(arg2) || 0);
  const receiveMode = (arg3 as 'base' | 'bulk') || 'base';
  const unitsPerBulk = arg4;
  const safeMultiplier = receiveMode === 'bulk' && unitsPerBulk > 1 ? unitsPerBulk : 1;

  const baseUnitsAdded = Math.round(safeQty * safeMultiplier * 1000) / 1000;
  const effectiveBaseUnitCost =
    safeMultiplier > 1 ? Math.round((safeCost / safeMultiplier) * 100) / 100 : safeCost;

  return {
    baseUnitsAdded,
    effectiveBaseUnitCost,
  };
}
