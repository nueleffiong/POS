import type {
  BusinessEntity,
  CartItem,
  CustomerProfile,
  OperatingExpense,
  Order,
  Product,
  PurchaseOrderLineItem,
  ReturnLineItem,
  StaffMember,
} from '../types/paysync';
import { verifySaltedSecret } from './securityHardeningLogic';

function roundCurrency(amount: number, decimals = 2): number {
  const factor = Math.pow(10, Math.max(0, Math.min(4, decimals)));
  return Math.round((Number(amount) || 0) * factor) / factor;
}

export interface LandedCostInput {
  freight: number;
  customsDuty: number;
  clearingOther: number;
  allocationMethod: 'by_value' | 'by_qty';
}

export interface LandedCostLineInput {
  productId: string;
  sku: string;
  productName: string;
  baseUnitsReceived: number;
  unitCostSupplier: number; // cost per base unit in supplier currency
}

export interface LandedCostLineResult {
  productId: string;
  sku: string;
  productName: string;
  baseUnitsReceived: number;
  unitCostLocal: number;
  lineValueLocal: number;
  allocatedLandedCost: number;
  trueLandedUnitCost: number;
  trueLandedLineTotal: number;
}

export interface LandedCostSummary {
  exchangeRateToLocal: number;
  totalSupplierCostLocal: number;
  totalExtraLandedCosts: number;
  grandTotalLandedCost: number;
  lines: LandedCostLineResult[];
}

export function calculateLandedCostAllocation(params: {
  items: LandedCostLineInput[];
  exchangeRateToLocal?: number;
  landedCosts?: LandedCostInput;
  currencyDecimals?: number;
}): LandedCostSummary {
  const rate =
    params.exchangeRateToLocal && params.exchangeRateToLocal > 0
      ? params.exchangeRateToLocal
      : 1;
  const decimals = params.currencyDecimals ?? 2;
  const freight = Math.max(0, Number(params.landedCosts?.freight) || 0);
  const customsDuty = Math.max(0, Number(params.landedCosts?.customsDuty) || 0);
  const clearingOther = Math.max(0, Number(params.landedCosts?.clearingOther) || 0);
  const totalExtra = roundCurrency(freight + customsDuty + clearingOther, decimals);
  const method = params.landedCosts?.allocationMethod || 'by_value';

  const baseLines = params.items.map((item) => {
    const qty = Math.max(0, Number(item.baseUnitsReceived) || 0);
    const unitCostLocal = roundCurrency(Math.max(0, Number(item.unitCostSupplier) || 0) * rate, decimals);
    const lineValueLocal = roundCurrency(qty * unitCostLocal, decimals);
    return {
      ...item,
      baseUnitsReceived: qty,
      unitCostLocal,
      lineValueLocal,
    };
  });

  const totalSupplierCostLocal = roundCurrency(
    baseLines.reduce((sum, l) => sum + l.lineValueLocal, 0),
    decimals
  );
  const totalQty = baseLines.reduce((sum, l) => sum + l.baseUnitsReceived, 0);

  let allocatedSoFar = 0;
  const lines: LandedCostLineResult[] = baseLines.map((line, index) => {
    let allocated = 0;
    if (totalExtra > 0 && line.baseUnitsReceived > 0) {
      if (index === baseLines.length - 1) {
        allocated = roundCurrency(Math.max(0, totalExtra - allocatedSoFar), decimals);
      } else if (method === 'by_qty' && totalQty > 0) {
        allocated = roundCurrency((line.baseUnitsReceived / totalQty) * totalExtra, decimals);
      } else if (totalSupplierCostLocal > 0) {
        allocated = roundCurrency((line.lineValueLocal / totalSupplierCostLocal) * totalExtra, decimals);
      } else if (totalQty > 0) {
        allocated = roundCurrency((line.baseUnitsReceived / totalQty) * totalExtra, decimals);
      }
      allocatedSoFar = roundCurrency(allocatedSoFar + allocated, decimals);
    }

    const trueLandedLineTotal = roundCurrency(line.lineValueLocal + allocated, decimals);
    const trueLandedUnitCost =
      line.baseUnitsReceived > 0
        ? roundCurrency(trueLandedLineTotal / line.baseUnitsReceived, decimals)
        : line.unitCostLocal;

    return {
      productId: line.productId,
      sku: line.sku,
      productName: line.productName,
      baseUnitsReceived: line.baseUnitsReceived,
      unitCostLocal: line.unitCostLocal,
      lineValueLocal: line.lineValueLocal,
      allocatedLandedCost: allocated,
      trueLandedUnitCost,
      trueLandedLineTotal,
    };
  });

  return {
    exchangeRateToLocal: rate,
    totalSupplierCostLocal,
    totalExtraLandedCosts: totalExtra,
    grandTotalLandedCost: roundCurrency(totalSupplierCostLocal + totalExtra, decimals),
    lines,
  };
}

export function getDefaultMinAgeForCountry(countryIso2?: string): number {
  return (countryIso2 || '').toUpperCase() === 'US' ? 21 : 18;
}

export function calculateAgeCutoffDate(
  minAge: number,
  now: Date = new Date()
): { isoDate: string; displayDate: string; minAge: number } {
  const safeAge = Math.max(1, Math.min(99, Math.round(minAge || 18)));
  const cutoff = new Date(now.getFullYear() - safeAge, now.getMonth(), now.getDate());
  const yyyy = cutoff.getFullYear();
  const mm = String(cutoff.getMonth() + 1).padStart(2, '0');
  const dd = String(cutoff.getDate()).padStart(2, '0');
  const displayDate = cutoff.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
  return {
    isoDate: `${yyyy}-${mm}-${dd}`,
    displayDate,
    minAge: safeAge,
  };
}

export function getCartAgeRestriction(
  cart: CartItem[],
  countryIso2?: string
): { requiresCheck: boolean; minAgeRequired: number; restrictedProducts: Product[] } {
  const defaultMinAge = getDefaultMinAgeForCountry(countryIso2);
  const restrictedProducts = cart
    .filter((item) => Boolean(item.product.ageRestricted))
    .map((item) => item.product);

  if (restrictedProducts.length === 0) {
    return { requiresCheck: false, minAgeRequired: defaultMinAge, restrictedProducts: [] };
  }

  const maxRequired = restrictedProducts.reduce((max, prod) => {
    const req = prod.minAgeRequired && prod.minAgeRequired > 0 ? prod.minAgeRequired : defaultMinAge;
    return Math.max(max, req);
  }, defaultMinAge);

  return {
    requiresCheck: true,
    minAgeRequired: maxRequired,
    restrictedProducts,
  };
}

export function validateManagerOverridePin(params: {
  pin: string;
  staffMembers: StaffMember[];
  activeBusinessId?: string;
}): { isValid: boolean; approver?: StaffMember; error?: string } {
  const clean = params.pin.trim();
  if (!/^\d{4}$/.test(clean)) {
    return { isValid: false, error: 'Enter a valid 4-digit Manager PIN.' };
  }

  const authorizedRoles = new Set(['owner', 'manager', 'supervisor', 'paysyncos_internal_admin']);
  const candidates = params.staffMembers.filter((member) => {
    if (member.status !== 'active') return false;
    if (!authorizedRoles.has(member.role)) return false;
    if (params.activeBusinessId && member.businessId && member.businessId !== params.activeBusinessId) {
      return false;
    }
    return true;
  });

  const matched = candidates.find(
    (member) => member.overridePin === clean || member.pin === clean
  );

  if (!matched) {
    return {
      isValid: false,
      error: 'Invalid Manager PIN. Only a Store Owner or Manager PIN can approve this action.',
    };
  }

  return { isValid: true, approver: matched };
}

export async function validateManagerOverridePinAsync(params: {
  pin: string;
  staffMembers: StaffMember[];
  activeBusinessId?: string;
}): Promise<{ isValid: boolean; approver?: StaffMember; error?: string }> {
  const clean = params.pin.trim();
  if (!/^\d{4}$/.test(clean)) {
    return { isValid: false, error: 'Enter a valid 4-digit Manager PIN.' };
  }

  const authorizedRoles = new Set(['owner', 'manager', 'supervisor', 'paysyncos_internal_admin']);
  const candidates = params.staffMembers.filter((member) => {
    if (member.status !== 'active') return false;
    if (!authorizedRoles.has(member.role)) return false;
    if (params.activeBusinessId && member.businessId && member.businessId !== params.activeBusinessId) {
      return false;
    }
    return true;
  });

  for (const member of candidates) {
    const matchedOverride = await verifySaltedSecret(
      clean,
      member.overridePinHash,
      member.overridePin
    );
    if (matchedOverride) {
      return { isValid: true, approver: member };
    }
    const matchedPin = await verifySaltedSecret(clean, member.pinHash, member.pin);
    if (matchedPin) {
      return { isValid: true, approver: member };
    }
  }

  return {
    isValid: false,
    error: 'Invalid Manager PIN. Only a Store Owner, Manager, or Supervisor PIN can approve this action.',
  };
}

export function computePurchaseOrderStatus(
  items: PurchaseOrderLineItem[]
): 'sent' | 'partial' | 'received' {
  if (items.length === 0) return 'sent';
  const totalOrdered = items.reduce((sum, i) => sum + Math.max(0, i.orderedQty), 0);
  const totalReceived = items.reduce((sum, i) => sum + Math.max(0, i.receivedQty), 0);
  if (totalReceived <= 0) return 'sent';
  if (totalReceived >= totalOrdered && totalOrdered > 0) return 'received';
  return 'partial';
}

export function buildReturnCalculation(params: {
  order: Order;
  selectedItems: Array<{
    sku: string;
    productId?: string;
    productName: string;
    qtyReturned: number;
    maxQty: number;
    unitPrice: number;
    baseUnitsPerItem?: number;
    condition: 'sellable' | 'damaged_quarantine';
    serialNumbers?: string[];
  }>;
  decimals?: number;
}): {
  valid: boolean;
  error?: string;
  items: ReturnLineItem[];
  refundTotal: number;
  sellableRestockBySku: Record<string, number>;
  damagedQuarantineBySku: Record<string, number>;
} {
  const decimals = params.decimals ?? 2;
  const activeLines = params.selectedItems.filter((l) => l.qtyReturned > 0);
  if (activeLines.length === 0) {
    return {
      valid: false,
      error: 'Select at least one item quantity to return.',
      items: [],
      refundTotal: 0,
      sellableRestockBySku: {},
      damagedQuarantineBySku: {},
    };
  }

  const sellableRestockBySku: Record<string, number> = {};
  const damagedQuarantineBySku: Record<string, number> = {};
  const items: ReturnLineItem[] = [];

  for (const line of activeLines) {
    if (line.qtyReturned > line.maxQty) {
      return {
        valid: false,
        error: `Cannot return more than ${line.maxQty} of ${line.productName}.`,
        items: [],
        refundTotal: 0,
        sellableRestockBySku: {},
        damagedQuarantineBySku: {},
      };
    }

    const lineRefundTotal = roundCurrency(line.qtyReturned * line.unitPrice, decimals);
    const baseUnitsDelta =
      line.qtyReturned * (line.baseUnitsPerItem && line.baseUnitsPerItem > 0 ? line.baseUnitsPerItem : 1);

    if (line.condition === 'sellable') {
      sellableRestockBySku[line.sku] = (sellableRestockBySku[line.sku] || 0) + baseUnitsDelta;
    } else {
      damagedQuarantineBySku[line.sku] = (damagedQuarantineBySku[line.sku] || 0) + baseUnitsDelta;
    }

    items.push({
      productId: line.productId,
      sku: line.sku,
      productName: line.productName,
      qtyReturned: line.qtyReturned,
      unitPrice: line.unitPrice,
      lineRefundTotal,
      condition: line.condition,
      serialNumbers: line.serialNumbers && line.serialNumbers.length > 0 ? line.serialNumbers : undefined,
    });
  }

  const refundTotal = roundCurrency(
    items.reduce((sum, item) => sum + item.lineRefundTotal, 0),
    decimals
  );

  return {
    valid: true,
    items,
    refundTotal,
    sellableRestockBySku,
    damagedQuarantineBySku,
  };
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatIsoDate(ts: number | string | undefined): string {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function generateXeroCsv(params: {
  orders: Order[];
  expenses: OperatingExpense[];
  business?: Pick<BusinessEntity, 'name' | 'taxLabel' | 'taxRatePercent'>;
}): string {
  const headers = [
    'ContactName',
    'InvoiceNumber',
    'InvoiceDate',
    'DueDate',
    'Description',
    'Quantity',
    'UnitAmount',
    'AccountCode',
    'TaxType',
  ];
  const rows: string[][] = [headers];
  const defaultTaxLabel = params.business?.taxLabel || 'VAT';
  const defaultTaxRate = params.business?.taxRatePercent ?? 0;

  for (const order of params.orders) {
    if (order.status === 'voided' || order.refundStatus === 'voided') continue;
    const contactName =
      order.customerDetails?.fullName || order.customerName || 'Walk-in Customer';
    const invDate = formatIsoDate(order.createdAt);
    const dueDate = order.balanceDueDate || invDate;
    const taxType =
      order.isVatApplied && (order.vatAmount || 0) > 0
        ? `Output ${order.taxLabel || defaultTaxLabel} (${order.taxRatePercent ?? defaultTaxRate}%)`
        : 'Tax Exempt (0%)';

    if (order.items && order.items.length > 0) {
      for (const item of order.items) {
        const unitAmt =
          item.effectiveUnitPrice ?? item.product.sellingPrice ?? item.product.price ?? 0;
        rows.push([
          contactName,
          order.receiptNumber,
          invDate,
          dueDate,
          `${item.product.name} (${item.product.sku})`,
          String(item.quantity),
          unitAmt.toFixed(2),
          '200',
          taxType,
        ]);
      }
    } else {
      rows.push([
        contactName,
        order.receiptNumber,
        invDate,
        dueDate,
        'POS Sale',
        '1',
        order.totalAmount.toFixed(2),
        '200',
        taxType,
      ]);
    }
  }

  for (const exp of params.expenses) {
    const expDate = formatIsoDate(exp.date);
    rows.push([
      exp.beneficiary || 'Store Operating Vendor',
      exp.receiptNumber || exp.id,
      expDate,
      expDate,
      `${exp.category}${exp.description ? ` - ${exp.description}` : ''}`,
      '1',
      (-Math.abs(exp.amount)).toFixed(2),
      '400',
      exp.hasVatInvoice ? `Input ${defaultTaxLabel}` : 'No Tax',
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function generateQuickBooksCsv(params: {
  orders: Order[];
  expenses: OperatingExpense[];
}): string {
  const headers = [
    'Date',
    'Transaction Type',
    'No.',
    'Name',
    'Memo/Description',
    'Account',
    'Amount',
  ];
  const rows: string[][] = [headers];

  for (const order of params.orders) {
    if (order.status === 'voided' || order.refundStatus === 'voided') continue;
    const txDate = formatIsoDate(order.createdAt);
    const name = order.customerDetails?.fullName || order.customerName || 'Walk-in Customer';
    const itemsSummary = order.items
      .map((i) => `${i.quantity}x ${i.product.name}`)
      .join('; ')
      .slice(0, 140);
    rows.push([
      txDate,
      order.isCreditOrPartPayment ? 'Invoice' : 'Sales Receipt',
      order.receiptNumber,
      name,
      itemsSummary || 'POS Counter Sale',
      'Sales of Product Income',
      order.totalAmount.toFixed(2),
    ]);
  }

  for (const exp of params.expenses) {
    const expDate = formatIsoDate(exp.date);
    rows.push([
      expDate,
      'Expense',
      exp.receiptNumber || exp.id,
      exp.beneficiary || 'Direct Store Vendor',
      `${exp.category}${exp.description ? ` - ${exp.description}` : ''}`,
      exp.accountPaidFrom || 'Operating Expenses',
      (-Math.abs(exp.amount)).toFixed(2),
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export function anonymizeCustomerProfile(customer: CustomerProfile): CustomerProfile {
  return {
    ...customer,
    fullName: 'Anonymized Customer',
    name: 'Anonymized Customer',
    phoneNumber: 'REDACTED',
    phone: 'REDACTED',
    email: undefined,
    address: undefined,
    companyOrTin: undefined,
    marketingConsent: false,
    consentUpdatedAt: new Date().toISOString(),
    isAnonymized: true,
    anonymizedAt: new Date().toISOString(),
  };
}
