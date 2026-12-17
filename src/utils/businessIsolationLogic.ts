import type {
  Branch,
  BusinessEntity,
  BusinessVerticalType,
  Product,
  PurchaseOrderGRN,
  Supplier,
} from '../types/paysync';

export const DEFAULT_BUSINESS_ID = 'biz-ekomega';

export function normalizeTenantEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

const SUPER_ADMIN_PLATFORM_ROLES = new Set([
  'paysyncos_internal_admin',
  'super_admin',
  'master_super_admin',
]);

const STAFF_LOCKED_ROLE_SET = new Set([
  'cashier',
  'supervisor',
  'branch_manager',
  'manager',
  'hr_payroll',
  'stock_manager',
  'sales_agent',
  'field_agent',
]);

export function isSuperAdminPlatformRole(role?: string | null): boolean {
  return SUPER_ADMIN_PLATFORM_ROLES.has(String(role || '').trim().toLowerCase());
}

export function isStaffLockedRole(role?: string | null): boolean {
  const cleanRole = String(role || '').trim().toLowerCase();
  if (!cleanRole) return false;
  if (cleanRole === 'owner' || isSuperAdminPlatformRole(cleanRole)) return false;
  return STAFF_LOCKED_ROLE_SET.has(cleanRole) || cleanRole !== 'owner';
}

export function getBusinessOwnerEmailCandidates(
  business: Partial<
    Pick<
      BusinessEntity,
      'owner_email' | 'ownerEmail' | 'created_by_email' | 'primaryEmail'
    >
  >
): string[] {
  const candidates = [
    business.owner_email,
    business.ownerEmail,
    business.created_by_email,
    business.primaryEmail,
  ]
    .map((v) => normalizeTenantEmail(v))
    .filter(Boolean);
  return Array.from(new Set(candidates));
}

export function doesOwnerOwnBusiness(
  business: Partial<
    Pick<
      BusinessEntity,
      'owner_email' | 'ownerEmail' | 'created_by_email' | 'primaryEmail'
    >
  > | null | undefined,
  ownerEmail?: string | null
): boolean {
  if (!business) return false;
  const cleanEmail = normalizeTenantEmail(ownerEmail);
  if (!cleanEmail) return false;
  const explicitOwnerEmails = [
    normalizeTenantEmail(business.owner_email),
    normalizeTenantEmail(business.ownerEmail),
    normalizeTenantEmail(business.created_by_email),
  ].filter(Boolean);

  if (explicitOwnerEmails.length > 0) {
    return explicitOwnerEmails.includes(cleanEmail);
  }
  const primary = normalizeTenantEmail(business.primaryEmail);
  return Boolean(primary && primary === cleanEmail);
}

export function stampBusinessOwnership<T extends BusinessEntity>(
  business: T,
  ownerEmail?: string | null
): T {
  const resolvedEmail =
    normalizeTenantEmail(ownerEmail) ||
    getBusinessOwnerEmailCandidates(business)[0] ||
    '';
  if (!resolvedEmail) return business;
  return {
    ...business,
    primaryEmail: normalizeTenantEmail(business.primaryEmail) || resolvedEmail,
    ownerEmail: normalizeTenantEmail(business.ownerEmail) || resolvedEmail,
    owner_email: normalizeTenantEmail(business.owner_email) || resolvedEmail,
    created_by_email: normalizeTenantEmail(business.created_by_email) || resolvedEmail,
  };
}

export function filterBusinessesForUser<
  T extends Partial<
    Pick<
      BusinessEntity,
      'id' | 'owner_email' | 'ownerEmail' | 'created_by_email' | 'primaryEmail'
    >
  >
>(params: {
  businesses: T[];
  role?: string | null;
  userEmail?: string | null;
  assignedBusinessId?: string | null;
  allowPlatformWide?: boolean;
}): T[] {
  const list = Array.isArray(params.businesses) ? params.businesses : [];
  if (list.length === 0) return [];

  if (params.allowPlatformWide && isSuperAdminPlatformRole(params.role)) {
    return list;
  }

  if (isStaffLockedRole(params.role)) {
    const cleanAssigned = String(params.assignedBusinessId || '').trim();
    if (!cleanAssigned) return [];
    return list.filter((b) => b.id === cleanAssigned);
  }

  const cleanEmail = normalizeTenantEmail(params.userEmail);
  if (!cleanEmail) return [];
  return list.filter((b) => doesOwnerOwnBusiness(b, cleanEmail));
}

export interface BusinessTypeOption {
  id: BusinessVerticalType;
  label: string;
  shortDescription: string;
}

export interface BusinessTypeActiveRule {
  id: string;
  title: string;
  detail: string;
}

export const BUSINESS_TYPE_OPTIONS: BusinessTypeOption[] = [
  {
    id: 'supermarket',
    label: 'Supermarket',
    shortDescription: 'Fast barcode checkout, carton-to-unit conversion, and shelf expiry alerts.',
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy',
    shortDescription: 'Batch & expiry tracking, prescription notes, and strict shelf-life monitoring.',
  },
  {
    id: 'phones_and_gadgets',
    label: 'Phones & Gadgets',
    shortDescription: 'IMEI and serial number capture at restock and sale with warranty slips.',
  },
  {
    id: 'solar_energy',
    label: 'Solar & Energy',
    shortDescription: 'Inverter and battery serial tracking, warranty months, and trade quotes.',
  },
  {
    id: 'wholesale_fmcg',
    label: 'Wholesale / FMCG',
    shortDescription: 'Bulk carton pricing, retail vs wholesale tiers, and credit limit tracking.',
  },
  {
    id: 'liquor_drinks',
    label: 'Liquor & Drinks',
    shortDescription: 'Crate-to-bottle stock pooling, pack discounts, and fast bar/depot billing.',
  },
  {
    id: 'hardware_building',
    label: 'Hardware & Building',
    shortDescription: 'Decimal lengths and weights, pallet-to-bag units, and contractor quotes.',
  },
  {
    id: 'boutique',
    label: 'Fashion & Boutique',
    shortDescription: 'Size and color variant tracking with gift receipts and loyalty perks.',
  },
  {
    id: 'general_retail',
    label: 'General Retail',
    shortDescription: 'Clean barcode POS, stock alerts, and multi-branch inventory tracking.',
  },
];

const ACTIVE_RULES_BY_TYPE: Record<BusinessVerticalType, BusinessTypeActiveRule[]> = {
  supermarket: [
    {
      id: 'sup-expiry',
      title: 'Expiry Date Monitoring',
      detail: 'Automatically flags items nearing shelf expiry so stock can be rotated or discounted early.',
    },
    {
      id: 'sup-carton',
      title: 'Carton & Single-Unit Stock Pool',
      detail: 'Sell full cartons or individual packs from one shared stock balance with automatic conversion.',
    },
    {
      id: 'sup-barcode',
      title: 'High-Speed Barcode Checkout',
      detail: 'Instant barcode scanning and quick-add buttons built for busy checkout lanes.',
    },
    {
      id: 'sup-reorder',
      title: 'Low-Stock Reorder Alerts',
      detail: 'Highlights fast-moving groceries and drinks when branch stock drops below your reorder level.',
    },
  ],
  pharmacy: [
    {
      id: 'ph-batch',
      title: 'Batch Number & Expiry Tracking',
      detail: 'Records batch numbers and expiry dates on every restock and highlights expiring stock daily.',
    },
    {
      id: 'ph-rx',
      title: 'Dosage & Prescription Notes',
      detail: 'Allows pharmacists to attach dosage instructions and prescription notes on printed receipts.',
    },
    {
      id: 'ph-block-expired',
      title: 'Expired Stock Warning',
      detail: 'Flags expired medicine batches immediately in inventory reports before checkout.',
    },
  ],
  phones_and_gadgets: [
    {
      id: 'phg-imei',
      title: 'IMEI & Serial Number Capture',
      detail: 'Requires scanning or entering each device IMEI/serial at restock and selects it during checkout.',
    },
    {
      id: 'phg-warranty',
      title: 'Warranty Slip Printing',
      detail: 'Prints serial numbers and warranty coverage periods directly on customer receipts and invoices.',
    },
    {
      id: 'phg-high-value',
      title: 'High-Value Stock Audit Trail',
      detail: 'Tracks every device unit from supplier delivery to branch transfer and final customer sale.',
    },
  ],
  solar_energy: [
    {
      id: 'sol-serial',
      title: 'Inverter & Battery Serial Tracking',
      detail: 'Logs serial numbers for inverters, lithium batteries, and charge controllers during restock and sale.',
    },
    {
      id: 'sol-warranty',
      title: 'Multi-Year Warranty Tracking',
      detail: 'Displays warranty duration (12 to 60 months) on receipts and proforma quotes for every system component.',
    },
    {
      id: 'sol-decimal',
      title: 'Cable & Conduit Decimal Quantities',
      detail: 'Supports fractional sales like 12.5 meters of solar cable alongside full rolls and bundles.',
    },
    {
      id: 'sol-quotes',
      title: 'Proforma Quotes & Trade Pricing',
      detail: 'Create installation quotes with installer wholesale pricing and convert approved quotes to sales in one click.',
    },
  ],
  wholesale_fmcg: [
    {
      id: 'wh-tiers',
      title: 'Retail & Wholesale Price Tiers',
      detail: 'Switch between walk-in retail prices and trade wholesale rates per customer or checkout.',
    },
    {
      id: 'wh-pack',
      title: 'Carton, Bundle & Single-Unit Conversion',
      detail: 'Receive full cartons or pallets and sell in bulk or single pieces from one inventory pool.',
    },
    {
      id: 'wh-credit',
      title: 'Trade Credit Limit Guard',
      detail: 'Monitors customer credit balances and alerts cashiers before exceeding approved credit limits.',
    },
  ],
  liquor_drinks: [
    {
      id: 'liq-crate',
      title: 'Crate & Single-Bottle Stock Pool',
      detail: 'Deducts exact bottles when selling crates, packs, or individual bottles from one stock count.',
    },
    {
      id: 'liq-wholesale',
      title: 'Event & Lounge Wholesale Pricing',
      detail: 'Applies trade crate pricing automatically for registered lounges, bars, and event planners.',
    },
    {
      id: 'liq-restock',
      title: 'Distributor Delivery & Credit Tracking',
      detail: 'Tracks beverage distributor deliveries, part-payments, and balances due per depot.',
    },
  ],
  hardware_building: [
    {
      id: 'hw-decimal',
      title: 'Fractional Lengths & Weights',
      detail: 'Allows decimal quantities like 2.5 meters of pipe, 0.5 kg of nails, or partial rolls.',
    },
    {
      id: 'hw-pallet',
      title: 'Pallet, Roll & Bag Conversions',
      detail: 'Receive pallets or bundles from suppliers and sell by the bag, piece, or meter seamlessly.',
    },
    {
      id: 'hw-quote',
      title: 'Contractor Proforma Invoices',
      detail: 'Generate itemized material estimates and convert them directly into branch orders.',
    },
  ],
  boutique: [
    {
      id: 'btq-variants',
      title: 'Size & Color Variant Labels',
      detail: 'Organizes apparel, footwear, and accessories cleanly by size, color, and seasonal collection.',
    },
    {
      id: 'btq-loyalty',
      title: 'Customer Loyalty & VIP Tiers',
      detail: 'Rewards returning shoppers with points balances and automatic loyalty redemptions.',
    },
    {
      id: 'btq-receipt',
      title: 'Clean Branded Gift Receipts',
      detail: 'Prints neat receipts with return policy notes and store branding.',
    },
  ],
  homeware: [
    {
      id: 'hmw-warranty',
      title: 'Appliance Warranty Tracking',
      detail: 'Prints warranty duration and model details on every appliance receipt.',
    },
    {
      id: 'hmw-transfer',
      title: 'Multi-Branch Stock Transfers',
      detail: 'Move showroom stock cleanly between branches without losing inventory accuracy.',
    },
  ],
  qsr_eatery: [
    {
      id: 'qsr-fast',
      title: 'Fast Counter Ordering',
      detail: 'Streamlined touch-first checkout built for high-volume counter service.',
    },
    {
      id: 'qsr-expiry',
      title: 'Daily Stock & Freshness Alerts',
      detail: 'Tracks perishable ingredients and low-stock kitchen supplies each day.',
    },
  ],
  general_retail: [
    {
      id: 'gen-pos',
      title: 'Barcode & Quick-Search Checkout',
      detail: 'Fast counter billing with cash, transfer, card, and split-payment support.',
    },
    {
      id: 'gen-reorder',
      title: 'Automated Low-Stock Alerts',
      detail: 'Flags items below your reorder level so you can restock before running out.',
    },
    {
      id: 'gen-multi',
      title: 'Multi-Branch Stock Visibility',
      detail: 'Track inventory quantities and daily targets independently across every shop location.',
    },
  ],
};

export function getActiveBusinessTypeRules(
  businessType: BusinessVerticalType
): BusinessTypeActiveRule[] {
  return ACTIVE_RULES_BY_TYPE[businessType] || ACTIVE_RULES_BY_TYPE.general_retail;
}

export function getBusinessTypeLabel(businessType: BusinessVerticalType): string {
  const found = BUSINESS_TYPE_OPTIONS.find((opt) => opt.id === businessType);
  if (found) return found.label;
  if (businessType === 'homeware') return 'Homeware & Appliances';
  if (businessType === 'qsr_eatery') return 'Eatery & Cafe';
  return 'General Retail';
}

export function scopeByBusinessId<T extends { businessId?: string }>(
  items: T[],
  activeBusinessId: string,
  fallbackBusinessId: string = DEFAULT_BUSINESS_ID
): T[] {
  return items.filter((item) => {
    const ownerBusinessId = item.businessId || fallbackBusinessId;
    return ownerBusinessId === activeBusinessId;
  });
}

export function getBranchStockForProduct(product: Product, branchId: string): number {
  if (branchId && branchId !== 'all' && product.branchStock) {
    if (typeof product.branchStock[branchId] === 'number') {
      return Math.max(0, product.branchStock[branchId]);
    }
  }
  return Math.max(0, Number(product.stock) || 0);
}

export interface LowStockReorderItem {
  product: Product;
  branchStock: number;
  reorderLevel: number;
  suggestedReorderQty: number;
  usualSupplierName: string;
  usualSupplierId?: string;
}

export interface SuppliersRestockSummary {
  activeSuppliersCount: number;
  restocksThisMonthValue: number;
  restocksThisMonthCount: number;
  totalOwedToSuppliers: number;
  overduePayablesTotal: number;
  hasOverduePayables: boolean;
  lowStockItems: LowStockReorderItem[];
  supplierTotalSuppliedMap: Record<string, number>;
}

export function computeSuppliersRestockSummary(params: {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrderGRN[];
  products: Product[];
  activeBranchId: string;
  now?: number;
}): SuppliersRestockSummary {
  const { suppliers, purchaseOrders, products, activeBranchId, now = Date.now() } = params;

  const nowDate = new Date(now);
  const currentYear = nowDate.getFullYear();
  const currentMonth = nowDate.getMonth();

  const branchFilteredGrns =
    activeBranchId && activeBranchId !== 'all'
      ? purchaseOrders.filter((grn) => !grn.branchId || grn.branchId === activeBranchId)
      : purchaseOrders;

  let restocksThisMonthValue = 0;
  let restocksThisMonthCount = 0;

  const supplierTotalSuppliedMap: Record<string, number> = {};
  for (const sup of suppliers) {
    supplierTotalSuppliedMap[sup.id] = Number(sup.totalSupplied) || 0;
  }

  for (const grn of purchaseOrders) {
    const grnTs = grn.dateReceived || grn.date || 0;
    const grnCost = Number(grn.totalCost) || 0;
    if (grn.supplierId) {
      supplierTotalSuppliedMap[grn.supplierId] =
        (supplierTotalSuppliedMap[grn.supplierId] || 0) + grnCost;
    }
    if (grnTs > 0) {
      const d = new Date(grnTs);
      const isSameMonth = d.getFullYear() === currentYear && d.getMonth() === currentMonth;
      const matchesBranch =
        !activeBranchId ||
        activeBranchId === 'all' ||
        !grn.branchId ||
        grn.branchId === activeBranchId;
      if (isSameMonth && matchesBranch) {
        restocksThisMonthValue += grnCost;
        restocksThisMonthCount += 1;
      }
    }
  }

  // Fallback if all seeded GRNs were older than this month: still keep accurate month filter
  void branchFilteredGrns;

  let totalOwedToSuppliers = 0;
  let overduePayablesTotal = 0;

  for (const sup of suppliers) {
    const owed = Math.max(0, Number(sup.outstandingBalance) || 0);
    totalOwedToSuppliers += owed;
    if (typeof sup.overdueBalance === 'number') {
      if (sup.overdueBalance > 0 && owed > 0) {
        overduePayablesTotal += Math.min(owed, sup.overdueBalance);
      }
    } else if (owed > 0) {
      const hasPastDueGrn = purchaseOrders.some((grn) => {
        if (grn.supplierId !== sup.id || grn.paymentStatus === 'paid' || !grn.dueDate) {
          return false;
        }
        const dueTs = Date.parse(grn.dueDate);
        return !Number.isNaN(dueTs) && dueTs < now;
      });
      if (hasPastDueGrn) {
        overduePayablesTotal += owed;
      }
    }
  }

  const lowStockItems: LowStockReorderItem[] = [];
  for (const product of products) {
    const currentStock = getBranchStockForProduct(product, activeBranchId);
    const reorderLevel = Math.max(1, Number(product.reorderLevel ?? product.reorderPoint ?? 5));
    if (currentStock <= reorderLevel) {
      const matchedSupplier = suppliers.find(
        (s) =>
          s.name.toLowerCase() === (product.supplierName || product.supplier || '').toLowerCase()
      );
      const suggestedReorderQty = Math.max(
        product.unitsPerBulk ? product.unitsPerBulk : reorderLevel * 2,
        reorderLevel * 2 - currentStock
      );
      lowStockItems.push({
        product,
        branchStock: currentStock,
        reorderLevel,
        suggestedReorderQty,
        usualSupplierName:
          matchedSupplier?.name || product.supplierName || product.supplier || suppliers[0]?.name || 'Unassigned Supplier',
        usualSupplierId: matchedSupplier?.id || suppliers[0]?.id,
      });
    }
  }

  lowStockItems.sort((a, b) => a.branchStock - b.branchStock);

  return {
    activeSuppliersCount: suppliers.length,
    restocksThisMonthValue,
    restocksThisMonthCount,
    totalOwedToSuppliers,
    overduePayablesTotal,
    hasOverduePayables: overduePayablesTotal > 0,
    lowStockItems,
    supplierTotalSuppliedMap,
  };
}

export function computeSupplierPaymentSettlement(
  supplier: Supplier,
  requestedAmount: number
): {
  settledAmount: number;
  nextOutstandingBalance: number;
  nextOverdueBalance: number;
} {
  const currentBalance = Math.max(0, Number(supplier.outstandingBalance) || 0);
  const currentOverdue = Math.max(0, Number(supplier.overdueBalance) || 0);
  const cleanRequested = Math.max(0, Number(requestedAmount) || 0);
  const settledAmount = Math.min(currentBalance, cleanRequested);
  const nextOutstandingBalance = Math.max(0, currentBalance - settledAmount);
  const nextOverdueBalance = Math.max(0, currentOverdue - settledAmount);
  return {
    settledAmount,
    nextOutstandingBalance,
    nextOverdueBalance,
  };
}

export function buildBusinessDomainEmail(personName: string, domain: string): string {
  const cleanDomain = (domain || 'store.ng').replace(/^@+/, '').trim().toLowerCase();
  const slug = personName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '') || 'manager';
  return `${slug}@${cleanDomain}`;
}

export function resolveFallbackBranchForBusiness(
  branches: Branch[],
  activeBusinessId: string,
  preferredBranchId?: string
): Branch | undefined {
  const scoped = scopeByBusinessId(branches, activeBusinessId);
  if (preferredBranchId) {
    const exact = scoped.find((b) => b.id === preferredBranchId);
    if (exact) return exact;
  }
  return scoped.find((b) => b.isActive !== false) || scoped[0];
}
