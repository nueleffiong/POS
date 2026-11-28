import { Product } from '../types/paysync';
import {
  evaluateProductExpiryStatus,
  resolveProductStockForBranch,
} from './expiryNotificationLogic';

export type InventoryStatusFilter = 'all' | 'low' | 'out' | 'near_expiry';

export interface InventorySummaryMetrics {
  totalSkus: number;
  totalUnitsInStock: number;
  totalCostValue: number;
  totalRetailValue: number;
  lowStockProducts: Product[];
  outOfStockProducts: Product[];
  nearExpiryProducts: Product[];
  expiredProducts: Product[];
  lowStockCount: number;
  outOfStockCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  totalAlertsCount: number;
  syncedStorefrontCount: number;
  alertSummarySegments: string[];
}

export function computeInventorySummaryMetrics(params: {
  products: Product[];
  activeBranchId: string;
  expiryThresholdDays?: number;
  nowMs?: number;
}): InventorySummaryMetrics {
  const { products, activeBranchId, expiryThresholdDays = 60, nowMs = Date.now() } = params;

  let totalUnitsInStock = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let syncedStorefrontCount = 0;

  const lowStockProducts: Product[] = [];
  const outOfStockProducts: Product[] = [];
  const nearExpiryProducts: Product[] = [];
  const expiredProducts: Product[] = [];

  for (const prod of products) {
    const qty = resolveProductStockForBranch(prod, activeBranchId);
    totalUnitsInStock += qty;
    totalCostValue += qty * (prod.costPrice || 0);
    totalRetailValue += qty * (prod.sellingPrice || prod.price || 0);

    if (prod.syncToStorefront !== false) {
      syncedStorefrontCount += 1;
    }

    if (qty === 0) {
      outOfStockProducts.push(prod);
    } else if (qty <= prod.reorderLevel) {
      lowStockProducts.push(prod);
    }

    if (qty > 0 && prod.expiryDate) {
      const expiryEval = evaluateProductExpiryStatus(
        prod.expiryDate,
        expiryThresholdDays,
        nowMs
      );
      if (expiryEval?.isFlagged) {
        if (expiryEval.severity === 'expired') {
          expiredProducts.push(prod);
        } else {
          nearExpiryProducts.push(prod);
        }
      }
    }
  }

  const lowStockCount = lowStockProducts.length;
  const outOfStockCount = outOfStockProducts.length;
  const nearExpiryCount = nearExpiryProducts.length;
  const expiredCount = expiredProducts.length;
  const totalAlertsCount = lowStockCount + outOfStockCount + nearExpiryCount + expiredCount;

  const alertSummarySegments: string[] = [];
  if (outOfStockCount > 0) alertSummarySegments.push(`${outOfStockCount} Out of Stock`);
  if (lowStockCount > 0) alertSummarySegments.push(`${lowStockCount} Low Stock`);
  if (nearExpiryCount > 0) alertSummarySegments.push(`${nearExpiryCount} Near-Expiry`);
  if (expiredCount > 0) alertSummarySegments.push(`${expiredCount} Expired`);

  return {
    totalSkus: products.length,
    totalUnitsInStock,
    totalCostValue,
    totalRetailValue,
    lowStockProducts,
    outOfStockProducts,
    nearExpiryProducts,
    expiredProducts,
    lowStockCount,
    outOfStockCount,
    nearExpiryCount,
    expiredCount,
    totalAlertsCount,
    syncedStorefrontCount,
    alertSummarySegments,
  };
}

export function filterInventoryProducts(params: {
  products: Product[];
  searchQuery: string;
  selectedCategory: string;
  stockStatusFilter: InventoryStatusFilter;
  activeBranchId: string;
  expiryThresholdDays?: number;
  nowMs?: number;
}): Product[] {
  const {
    products,
    searchQuery,
    selectedCategory,
    stockStatusFilter,
    activeBranchId,
    expiryThresholdDays = 60,
    nowMs = Date.now(),
  } = params;

  const q = searchQuery.trim().toLowerCase();

  return products.filter((prod) => {
    const qty = resolveProductStockForBranch(prod, activeBranchId);

    const matchesSearch =
      !q ||
      prod.name.toLowerCase().includes(q) ||
      prod.sku.toLowerCase().includes(q) ||
      (prod.barcode && prod.barcode.toLowerCase().includes(q)) ||
      (prod.brand && prod.brand.toLowerCase().includes(q)) ||
      (prod.variantMeta && prod.variantMeta.toLowerCase().includes(q)) ||
      (prod.batchNumber && prod.batchNumber.toLowerCase().includes(q)) ||
      Boolean(
        prod.deviceUnits?.some(
          (unit) =>
            (unit.imei && unit.imei.toLowerCase().includes(q)) ||
            (unit.serialNumber && unit.serialNumber.toLowerCase().includes(q))
        )
      );

    if (!matchesSearch) return false;

    if (selectedCategory !== 'All' && prod.category !== selectedCategory) {
      return false;
    }

    if (stockStatusFilter === 'low') {
      return qty > 0 && qty <= prod.reorderLevel;
    }
    if (stockStatusFilter === 'out') {
      return qty === 0;
    }
    if (stockStatusFilter === 'near_expiry') {
      if (qty <= 0 || !prod.expiryDate) return false;
      const expiryEval = evaluateProductExpiryStatus(
        prod.expiryDate,
        expiryThresholdDays,
        nowMs
      );
      return Boolean(expiryEval?.isFlagged);
    }

    return true;
  });
}
