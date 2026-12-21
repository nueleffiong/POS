export type InventoryPoolMode = 'shared_pool' | 'branch_strict';

export interface CatalogItemRecord {
  id: string;
  businessId: string;
  branchId: string;
  inventoryScopeId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  costPrice: number;
  retailPrice: number;
  sellingPrice: number;
  price: number;
  basePrice: number;
  wholesalePrice: number;
  stockQty: number;
  lowStockThreshold: number;
  isActive: boolean;
  cartonSize: number;
  taxRate: number;
  imageUrl?: string;
  updatedAt: number;
}

export interface InventoryDocRecord {
  id: string;
  businessId: string;
  branchId?: string;
  productId: string;
  inventoryScopeId?: string;
  sku?: string;
  barcode?: string;
  name?: string;
  category?: string;
  stockQty: number;
  updatedAt: number;
}

export interface SalesReceiptLineItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  lineTotal: number;
}

export interface RealtimeSaleRecord {
  id: string;
  receiptId: string;
  receiptNumber: string;
  businessId: string;
  branchId: string;
  branchName: string;
  inventoryScopeId: string;
  cashierId: string;
  cashierEmail: string;
  cashierName: string;
  customerId?: string;
  customerName?: string;
  currencyCode: string;
  items: SalesReceiptLineItem[];
  subtotal: number;
  taxTotal: number;
  discountTotal: number;
  grandTotal: number;
  totalAmount: number;
  paymentMethod: string;
  amountTendered: number;
  changeDue: number;
  status: 'completed' | 'voided' | 'refunded' | 'partial_refund';
  clientCreatedAt: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export function resolveInventoryScopeId(
  businessId: string,
  branchId: string,
  mode: InventoryPoolMode
): string {
  return mode === 'branch_strict' ? `${businessId}_${branchId}` : businessId;
}

export function resolveInventoryDocId(
  businessId: string,
  branchId: string,
  productId: string,
  mode: InventoryPoolMode
): string {
  return mode === 'branch_strict'
    ? `${businessId}_${branchId}_${productId}`
    : `${businessId}_${productId}`;
}

export function extractTimestampMs(val: unknown, fallbackMs = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (val && typeof val === 'object') {
    const maybe = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  return fallbackMs;
}

export function normalizeCatalogDoc(
  docId: string,
  raw: Record<string, unknown>,
  fallbackBusinessId: string,
  fallbackBranchId: string,
  fallbackScopeId: string
): CatalogItemRecord {
  const retail =
    Number(
      raw.sellingPrice ??
        raw.retailPrice ??
        raw.retail_price ??
        raw.price ??
        raw.basePrice ??
        0
    ) || 0;
  const wholesale = Number(raw.wholesalePrice ?? raw.wholesale_price ?? retail) || retail;
  const cost = Number(raw.costPrice ?? raw.cost_price ?? 0) || 0;
  const sku = String(raw.sku || docId).trim();
  const barcode = String(raw.barcode || sku).trim();

  return {
    id: String(raw.id || docId),
    businessId: String(raw.businessId || raw.business_id || fallbackBusinessId),
    branchId: String(raw.branchId || raw.branch_id || fallbackBranchId),
    inventoryScopeId: String(raw.inventoryScopeId || raw.inventory_scope_id || fallbackScopeId),
    sku,
    barcode,
    name: String(raw.name || 'Unnamed Product').trim(),
    category: String(raw.category || 'General').trim(),
    costPrice: cost,
    retailPrice: retail,
    sellingPrice: retail,
    price: retail,
    basePrice: Number(raw.basePrice ?? retail) || retail,
    wholesalePrice: wholesale,
    stockQty: Number(raw.stockQty ?? raw.stock_qty ?? 0) || 0,
    lowStockThreshold: Math.max(0, Number(raw.lowStockThreshold ?? 5) || 5),
    isActive: raw.isActive !== false,
    cartonSize: Math.max(1, Number(raw.cartonSize ?? raw.carton_size ?? 1) || 1),
    taxRate: Number(raw.taxRate ?? raw.tax_rate ?? 0) || 0,
    imageUrl: typeof (raw.imageUrl ?? raw.image_url) === 'string' ? String(raw.imageUrl ?? raw.image_url) : undefined,
    updatedAt: extractTimestampMs(raw.updatedAt ?? raw.updated_at, Date.now()),
  };
}

export function normalizeInventoryDoc(
  docId: string,
  raw: Record<string, unknown>,
  fallbackBusinessId: string
): InventoryDocRecord {
  return {
    id: String(raw.id || docId),
    businessId: String(raw.businessId || fallbackBusinessId),
    branchId: typeof raw.branchId === 'string' ? raw.branchId : undefined,
    productId: String(raw.productId || docId),
    inventoryScopeId: typeof raw.inventoryScopeId === 'string' ? raw.inventoryScopeId : undefined,
    sku: typeof raw.sku === 'string' ? raw.sku : undefined,
    barcode: typeof raw.barcode === 'string' ? raw.barcode : undefined,
    name: typeof raw.name === 'string' ? raw.name : undefined,
    category: typeof raw.category === 'string' ? raw.category : undefined,
    stockQty: Number(raw.stockQty ?? 0) || 0,
    updatedAt: extractTimestampMs(raw.updatedAt, Date.now()),
  };
}

/**
 * Pure client-side Left-Join:
 * Every active catalog item appears immediately with live branch/pool stockQty
 * (defaulting cleanly to 0 if no inventory document exists yet), sorted alphabetically by name.
 */
export function mergeCatalogAndInventoryLeftJoin(
  catalogItems: CatalogItemRecord[],
  inventoryItems: InventoryDocRecord[],
  options: {
    businessId: string;
    branchId: string;
    inventoryMode: InventoryPoolMode;
    searchCategory?: string;
  }
): CatalogItemRecord[] {
  const targetScopeId = resolveInventoryScopeId(
    options.businessId,
    options.branchId,
    options.inventoryMode
  );

  const inventoryByProduct = new Map<string, InventoryDocRecord>();
  for (const inv of inventoryItems) {
    const matchesScope =
      options.inventoryMode === 'branch_strict'
        ? inv.inventoryScopeId === targetScopeId || inv.branchId === options.branchId
        : !inv.inventoryScopeId ||
          inv.inventoryScopeId === options.businessId ||
          inv.inventoryScopeId === targetScopeId;

    if (!matchesScope) continue;

    const existing = inventoryByProduct.get(inv.productId);
    if (!existing || inv.updatedAt >= existing.updatedAt) {
      inventoryByProduct.set(inv.productId, inv);
    }
  }

  const categoryFilter = options.searchCategory?.trim().toLowerCase();

  return catalogItems
    .filter((item) => item.isActive !== false)
    .filter((item) => {
      if (!categoryFilter || categoryFilter === 'all') return true;
      return item.category.toLowerCase() === categoryFilter;
    })
    .map((item) => {
      const inv = inventoryByProduct.get(item.id);
      const stockQty = inv ? Number(inv.stockQty ?? 0) : Number(item.stockQty ?? 0);
      return {
        ...item,
        inventoryScopeId: targetScopeId,
        stockQty: Number.isFinite(stockQty) ? stockQty : 0,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function normalizeSalesReceiptRecord(
  docId: string,
  raw: Record<string, unknown>
): RealtimeSaleRecord {
  const clientCreatedAt = extractTimestampMs(raw.clientCreatedAt, 0);
  const createdAtMs = extractTimestampMs(raw.createdAt ?? raw.created_at, clientCreatedAt || Date.now());
  const updatedAtMs = extractTimestampMs(raw.updatedAt ?? raw.updated_at, createdAtMs);

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: SalesReceiptLineItem[] = rawItems.map((entry) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const qty = Number(row.quantity ?? row.qty ?? 0) || 0;
    const unitPrice = Number(row.unitPrice ?? row.unit_price ?? 0) || 0;
    const lineTotal = Number(row.lineTotal ?? qty * unitPrice) || 0;
    return {
      productId: String(row.productId ?? row.product_id ?? ''),
      sku: String(row.sku ?? ''),
      name: String(row.name ?? 'Item'),
      quantity: qty,
      unitPrice,
      taxRate: Number(row.taxRate ?? 0) || 0,
      lineTotal,
    };
  });

  const grandTotal = Number(raw.grandTotal ?? raw.totalAmount ?? raw.total_amount ?? raw.total ?? 0) || 0;
  const statusVal = String(raw.status || 'completed');
  const status: RealtimeSaleRecord['status'] =
    statusVal === 'voided' || statusVal === 'refunded' || statusVal === 'partial_refund'
      ? statusVal
      : 'completed';

  return {
    id: String(raw.id || raw.receiptId || docId),
    receiptId: String(raw.receiptId || raw.id || docId),
    receiptNumber: String(raw.receiptNumber || docId),
    businessId: String(raw.businessId || raw.business_id || ''),
    branchId: String(raw.branchId || raw.branch_id || 'main'),
    branchName: String(raw.branchName || 'Main Branch'),
    inventoryScopeId: String(raw.inventoryScopeId || raw.businessId || ''),
    cashierId: String(raw.cashierId || ''),
    cashierEmail: String(raw.cashierEmail || raw.cashier_email || ''),
    cashierName: String(raw.cashierName || 'Cashier'),
    customerId: typeof raw.customerId === 'string' ? raw.customerId : undefined,
    customerName: typeof raw.customerName === 'string' ? raw.customerName : undefined,
    currencyCode: String(raw.currencyCode || 'USD'),
    items,
    subtotal: Number(raw.subtotal ?? grandTotal) || 0,
    taxTotal: Number(raw.taxTotal ?? raw.tax ?? raw.vatAmount ?? 0) || 0,
    discountTotal: Number(raw.discountTotal ?? 0) || 0,
    grandTotal,
    totalAmount: Number(raw.totalAmount ?? grandTotal) || grandTotal,
    paymentMethod: String(raw.paymentMethod || raw.payment_method || 'cash'),
    amountTendered: Number(raw.amountTendered ?? raw.paidAmount ?? grandTotal) || 0,
    changeDue: Number(raw.changeDue ?? 0) || 0,
    status,
    clientCreatedAt: clientCreatedAt || createdAtMs,
    createdAtMs,
    updatedAtMs,
  };
}
