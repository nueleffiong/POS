import type {
  B2BInvoice,
  Order,
  Product,
  PurchaseOrderGRN,
} from '../types/paysync';

export interface FirestoreSyncPillState {
  status: 'live' | 'syncing' | 'offline' | 'config_required';
  label: string;
  tone: 'emerald' | 'amber' | 'rose';
  pendingCount: number;
}

export function computeFirestoreSyncPillState(params: {
  hasConfig: boolean;
  isOnline: boolean;
  hasPendingWrites?: boolean;
  fromCache?: boolean;
}): FirestoreSyncPillState {
  if (!params.hasConfig) {
    return {
      status: 'config_required',
      label: 'FIREBASE CONFIG REQUIRED',
      tone: 'rose',
      pendingCount: 0,
    };
  }
  if (!params.isOnline) {
    return {
      status: 'offline',
      label: 'OFFLINE · RECONNECTING',
      tone: 'amber',
      pendingCount: 0,
    };
  }
  if (params.hasPendingWrites) {
    return {
      status: 'syncing',
      label: 'SYNCING TO CLOUD...',
      tone: 'emerald',
      pendingCount: 0,
    };
  }
  return {
    status: 'live',
    label: 'ONLINE · FIRESTORE LIVE',
    tone: 'emerald',
    pendingCount: 0,
  };
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

export function extractStockByBranchMap(
  raw: Record<string, unknown>
): Record<string, number> {
  const candidate =
    (raw.stockByBranch as Record<string, unknown> | undefined) ||
    (raw.branchStock as Record<string, unknown> | undefined);
  const out: Record<string, number> = {};
  if (candidate && typeof candidate === 'object') {
    for (const [branchKey, qty] of Object.entries(candidate)) {
      const cleanKey = String(branchKey || '').trim();
      if (!cleanKey) continue;
      const numeric = Number(qty);
      if (Number.isFinite(numeric)) {
        out[cleanKey] = Math.round(numeric * 1000) / 1000;
      }
    }
  }
  return out;
}

export function sumStockByBranchMap(stockMap: Record<string, number>): number {
  let total = 0;
  for (const val of Object.values(stockMap)) {
    const num = Number(val);
    if (Number.isFinite(num)) total += num;
  }
  return Math.round(total * 1000) / 1000;
}

export function resolveProductStockForBranch(
  product: Pick<Product, 'stock' | 'branchId' | 'branchStock'> & {
    stockByBranch?: Record<string, number>;
  },
  branchId: string
): number {
  const mergedMap: Record<string, number> = {
    ...(product.branchStock || {}),
    ...(product.stockByBranch || {}),
  };
  const keys = Object.keys(mergedMap);
  if (!branchId || branchId === 'all') {
    if (keys.length > 0) {
      return sumStockByBranchMap(mergedMap);
    }
    return Number(product.stock ?? 0) || 0;
  }
  if (Object.prototype.hasOwnProperty.call(mergedMap, branchId)) {
    return Number(mergedMap[branchId] ?? 0) || 0;
  }
  if (!product.branchId || product.branchId === branchId) {
    return Number(product.stock ?? 0) || 0;
  }
  return 0;
}

export function applyStockDeltaToBranchMap(params: {
  existingMap: Record<string, number>;
  branchId: string;
  delta: number;
  fallbackTotalStock?: number;
  allowNegative?: boolean;
}): {
  nextStockByBranch: Record<string, number>;
  nextTotalStock: number;
  previousBranchStock: number;
  nextBranchStock: number;
} {
  const branchId = String(params.branchId || 'main').trim() || 'main';
  const nextMap: Record<string, number> = { ...params.existingMap };
  const hasExistingBranch = Object.prototype.hasOwnProperty.call(nextMap, branchId);
  const previousBranchStock = hasExistingBranch
    ? Number(nextMap[branchId] ?? 0) || 0
    : Object.keys(nextMap).length === 0
    ? Number(params.fallbackTotalStock ?? 0) || 0
    : 0;

  const rawNext = Math.round((previousBranchStock + params.delta) * 1000) / 1000;
  const nextBranchStock = params.allowNegative ? rawNext : Math.max(0, rawNext);
  nextMap[branchId] = nextBranchStock;

  return {
    nextStockByBranch: nextMap,
    nextTotalStock: sumStockByBranchMap(nextMap),
    previousBranchStock,
    nextBranchStock,
  };
}

export function applyStockTransferMaps(params: {
  existingMap: Record<string, number>;
  fromBranchId: string;
  toBranchId: string;
  quantity: number;
  fallbackTotalStock?: number;
}): {
  nextStockByBranch: Record<string, number>;
  nextTotalStock: number;
} {
  const qty = Math.max(0, Number(params.quantity) || 0);
  const step1 = applyStockDeltaToBranchMap({
    existingMap: params.existingMap,
    branchId: params.fromBranchId,
    delta: -qty,
    fallbackTotalStock: params.fallbackTotalStock,
    allowNegative: false,
  });
  const step2 = applyStockDeltaToBranchMap({
    existingMap: step1.nextStockByBranch,
    branchId: params.toBranchId,
    delta: qty,
    fallbackTotalStock: 0,
    allowNegative: false,
  });
  return {
    nextStockByBranch: step2.nextStockByBranch,
    nextTotalStock: step2.nextTotalStock,
  };
}

export function resolveTimestampMs(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function sortByClientCreatedAtDesc<
  T extends { clientCreatedAt?: number; createdAt?: unknown; timestamp?: number; date?: number }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aMs =
      resolveTimestampMs(a.clientCreatedAt) ||
      resolveTimestampMs(a.createdAt) ||
      resolveTimestampMs(a.timestamp) ||
      resolveTimestampMs(a.date);
    const bMs =
      resolveTimestampMs(b.clientCreatedAt) ||
      resolveTimestampMs(b.createdAt) ||
      resolveTimestampMs(b.timestamp) ||
      resolveTimestampMs(b.date);
    return bMs - aMs;
  });
}

export function normalizeProductFromFirestoreDoc(
  docId: string,
  raw: Record<string, unknown>,
  activeBusinessId: string,
  activeBranchId: string
): Product & { stockByBranch?: Record<string, number>; clientCreatedAt?: number } {
  const stockByBranch = extractStockByBranchMap(raw);
  const resolvedBranchId = String(raw.branchId || raw.branch_id || 'main');
  const rawBaseStock = Number(raw.stock ?? raw.stockQty ?? raw.stock_qty ?? 0) || 0;
  const sellingPrice =
    Number(
      raw.sellingPrice ?? raw.retailPrice ?? raw.retail_price ?? raw.price ?? raw.basePrice ?? 0
    ) || 0;

  const productBase: Product & { stockByBranch?: Record<string, number>; clientCreatedAt?: number } = {
    ...(raw as unknown as Product),
    id: String(raw.id || docId),
    businessId: String(raw.businessId || raw.business_id || activeBusinessId),
    branchId: resolvedBranchId,
    sku: String(raw.sku || docId),
    barcode: String(raw.barcode ?? raw.sku ?? ''),
    name: String(raw.name || 'Unnamed Product'),
    category: (String(raw.category || 'General') as Product['category']),
    costPrice: Number(raw.costPrice ?? raw.cost_price ?? raw.landedCost ?? 0) || 0,
    sellingPrice,
    price: sellingPrice,
    wholesalePrice:
      Number(raw.wholesalePrice ?? raw.wholesale_price ?? sellingPrice) || sellingPrice,
    stock: rawBaseStock,
    reorderLevel: Number(raw.reorderLevel ?? raw.lowStockThreshold ?? 5) || 5,
    unit: String(raw.unit || raw.baseUnitLabel || 'Unit'),
    expiryDate: String(raw.expiryDate || ''),
    branchStock: {
      ikeja: Number(stockByBranch.ikeja ?? 0) || 0,
      alaba: Number(stockByBranch.alaba ?? 0) || 0,
      uyo: Number(stockByBranch.uyo ?? 0) || 0,
      ...stockByBranch,
    },
    stockByBranch,
    clientCreatedAt: resolveTimestampMs(raw.clientCreatedAt || raw.createdAt, 0),
  };

  const scopedStock = resolveProductStockForBranch(productBase, activeBranchId);
  return {
    ...productBase,
    stock: Object.keys(stockByBranch).length > 0 ? scopedStock : rawBaseStock,
  };
}

export function normalizeOrderFromFirestoreDoc(
  docId: string,
  raw: Record<string, unknown>,
  activeBusinessId: string
): Order & { clientCreatedAt?: number } {
  const clientCreatedAt =
    resolveTimestampMs(raw.clientCreatedAt) ||
    resolveTimestampMs(raw.createdAt, Date.now());
  const totalAmount = Number(raw.totalAmount ?? raw.grandTotal ?? raw.total ?? 0) || 0;
  const vatAmount = Number(raw.vatAmount ?? raw.taxTotal ?? raw.tax ?? 0) || 0;
  const subtotal = Number(raw.subtotal ?? Math.max(0, totalAmount - vatAmount)) || 0;
  const rawItems = Array.isArray(raw.items) ? raw.items : [];

  const normalizedItems = rawItems.map((entry) => {
    const row = (entry || {}) as Record<string, unknown>;
    if (row.product && typeof row.product === 'object') {
      return {
        ...(row as Record<string, unknown>),
        product: row.product as Product,
        quantity: Number(row.quantity ?? row.qty ?? 1) || 1,
      };
    }
    const unitPrice = Number(row.unitPrice ?? row.sellingPrice ?? row.price ?? 0) || 0;
    const prodId = String(row.productId || row.sku || 'item');
    const fallbackProd: Product = {
      id: prodId,
      businessId: String(raw.businessId || activeBusinessId),
      sku: String(row.sku || prodId),
      barcode: String(row.barcode || row.sku || ''),
      name: String(row.name || 'Item'),
      category: String(row.category || 'General') as Product['category'],
      price: unitPrice,
      sellingPrice: unitPrice,
      costPrice: Number(row.costPrice ?? 0) || 0,
      stock: 0,
      reorderLevel: 5,
      unit: 'Unit',
      expiryDate: '',
      branchId: String(raw.branchId || 'main'),
    };
    return {
      product: fallbackProd,
      quantity: Number(row.quantity ?? row.qty ?? 1) || 1,
    };
  });

  return {
    ...(raw as unknown as Order),
    id: String(raw.id || raw.receiptId || docId),
    receiptNumber: String(raw.receiptNumber || raw.receiptId || docId),
    businessId: String(raw.businessId || activeBusinessId),
    branchId: String(raw.branchId || 'main'),
    cashierId: String(raw.cashierId || ''),
    cashierName: String(raw.cashierName || 'Cashier'),
    items: normalizedItems as Order['items'],
    subtotal,
    vatAmount,
    totalAmount,
    cogsAmount: Number(raw.cogsAmount ?? raw.cogsTotal ?? 0) || 0,
    posFee: Number(raw.posFee ?? 0) || 0,
    netSettlement: Number(raw.netSettlement ?? totalAmount) || totalAmount,
    paymentMethod: String(raw.paymentMethod || 'cash') as Order['paymentMethod'],
    status: (String(raw.status || 'completed') as Order['status']),
    refundStatus: (String(raw.refundStatus || raw.status || 'completed') as Order['refundStatus']),
    createdAt: clientCreatedAt,
    clientCreatedAt,
    isOffline: false,
  };
}

export function normalizeGrnFromFirestoreDoc(
  docId: string,
  raw: Record<string, unknown>,
  activeBusinessId: string
): PurchaseOrderGRN & { clientCreatedAt?: number } {
  const createdMs =
    resolveTimestampMs(raw.clientCreatedAt) ||
    resolveTimestampMs(raw.dateReceived) ||
    resolveTimestampMs(raw.date) ||
    resolveTimestampMs(raw.createdAt, Date.now());
  return {
    ...(raw as unknown as PurchaseOrderGRN),
    id: String(raw.id || docId),
    businessId: String(raw.businessId || activeBusinessId),
    branchId: String(raw.branchId || 'main'),
    grnNumber: String(raw.grnNumber || docId),
    supplierId: String(raw.supplierId || ''),
    supplierName: String(raw.supplierName || 'Supplier'),
    date: createdMs,
    dateReceived: Number(raw.dateReceived ?? createdMs) || createdMs,
    items: Array.isArray(raw.items) ? (raw.items as PurchaseOrderGRN['items']) : [],
    totalCost: Number(raw.totalCost ?? 0) || 0,
    amountPaid: Number(raw.amountPaid ?? 0) || 0,
    paymentStatus: (String(raw.paymentStatus || 'paid') as PurchaseOrderGRN['paymentStatus']),
    paymentMethod: (String(raw.paymentMethod || 'bank_transfer') as PurchaseOrderGRN['paymentMethod']),
    clientCreatedAt: createdMs,
  };
}

export function normalizeInvoiceFromFirestoreDoc(
  docId: string,
  raw: Record<string, unknown>,
  activeBusinessId: string
): B2BInvoice & { clientCreatedAt?: number } {
  const clientCreatedAt =
    resolveTimestampMs(raw.clientCreatedAt) ||
    resolveTimestampMs(raw.createdAt) ||
    resolveTimestampMs(raw.issueDate, Date.now());
  return {
    ...(raw as unknown as B2BInvoice),
    id: String(raw.id || docId),
    businessId: String(raw.businessId || activeBusinessId),
    branchId: String(raw.branchId || 'main'),
    invoiceNumber: String(raw.invoiceNumber || docId),
    customerId: String(raw.customerId || ''),
    customerName: String(raw.customerName || 'Customer'),
    currencyCode: String(raw.currencyCode || 'NGN'),
    grandTotal: Number(raw.grandTotal ?? 0) || 0,
    amountPaid: Number(raw.amountPaid ?? 0) || 0,
    balanceDue: Number(raw.balanceDue ?? 0) || 0,
    lineItems: Array.isArray(raw.lineItems) ? (raw.lineItems as B2BInvoice['lineItems']) : [],
    payments: Array.isArray(raw.payments) ? (raw.payments as B2BInvoice['payments']) : [],
    activityLog: Array.isArray(raw.activityLog) ? (raw.activityLog as B2BInvoice['activityLog']) : [],
    clientCreatedAt,
  };
}
