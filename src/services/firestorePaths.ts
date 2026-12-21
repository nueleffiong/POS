import {
  collection,
  doc,
  type CollectionReference,
  type DocumentData,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';

export type BusinessModuleSubcollection =
  | 'branches'
  | 'products'
  | 'sales'
  | 'heldCarts'
  | 'suppliers'
  | 'restocks'
  | 'purchaseOrders'
  | 'transfers'
  | 'stockAdjustments'
  | 'invoices'
  | 'quotes'
  | 'expenses'
  | 'ledger'
  | 'customers'
  | 'staff'
  | 'payroll'
  | 'shifts'
  | 'bankAccounts'
  | 'posTerminals'
  | 'customerDebts'
  | 'campaigns'
  | 'giftCards'
  | 'creditDebitNotes'
  | 'recurringSchedules'
  | 'signedWaybills'
  | 'catalog'
  | 'inventory';

export function sanitizePathId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || fallback;
}

export function isActiveRealBusinessId(businessId: string | null | undefined): boolean {
  const clean = String(businessId || '').trim();
  return Boolean(clean && clean !== 'biz_default' && clean !== 'biz-default');
}

export function userProfileDocPath(uid: string): string {
  return `users/${sanitizePathId(uid, 'user')}`;
}

export function businessDocPath(businessId: string): string {
  return `businesses/${sanitizePathId(businessId, 'biz')}`;
}

export function businessSubcollectionPath(
  businessId: string,
  subcollection: BusinessModuleSubcollection
): string {
  return `${businessDocPath(businessId)}/${subcollection}`;
}

export function businessSubdocPath(
  businessId: string,
  subcollection: BusinessModuleSubcollection,
  docId: string
): string {
  return `${businessSubcollectionPath(businessId, subcollection)}/${sanitizePathId(docId)}`;
}

export const firestorePaths = {
  userProfile: (uid: string) => userProfileDocPath(uid),
  business: (businessId: string) => businessDocPath(businessId),
  branches: (businessId: string) => businessSubcollectionPath(businessId, 'branches'),
  branchDoc: (businessId: string, branchId: string) =>
    businessSubdocPath(businessId, 'branches', branchId),
  products: (businessId: string) => businessSubcollectionPath(businessId, 'products'),
  productDoc: (businessId: string, productId: string) =>
    businessSubdocPath(businessId, 'products', productId),
  sales: (businessId: string) => businessSubcollectionPath(businessId, 'sales'),
  saleDoc: (businessId: string, saleId: string) =>
    businessSubdocPath(businessId, 'sales', saleId),
  heldCarts: (businessId: string) => businessSubcollectionPath(businessId, 'heldCarts'),
  heldCartDoc: (businessId: string, cartId: string) =>
    businessSubdocPath(businessId, 'heldCarts', cartId),
  suppliers: (businessId: string) => businessSubcollectionPath(businessId, 'suppliers'),
  supplierDoc: (businessId: string, supplierId: string) =>
    businessSubdocPath(businessId, 'suppliers', supplierId),
  restocks: (businessId: string) => businessSubcollectionPath(businessId, 'restocks'),
  restockDoc: (businessId: string, grnId: string) =>
    businessSubdocPath(businessId, 'restocks', grnId),
  purchaseOrders: (businessId: string) => businessSubcollectionPath(businessId, 'purchaseOrders'),
  purchaseOrderDoc: (businessId: string, poId: string) =>
    businessSubdocPath(businessId, 'purchaseOrders', poId),
  transfers: (businessId: string) => businessSubcollectionPath(businessId, 'transfers'),
  transferDoc: (businessId: string, transferId: string) =>
    businessSubdocPath(businessId, 'transfers', transferId),
  stockAdjustments: (businessId: string) =>
    businessSubcollectionPath(businessId, 'stockAdjustments'),
  stockAdjustmentDoc: (businessId: string, adjId: string) =>
    businessSubdocPath(businessId, 'stockAdjustments', adjId),
  invoices: (businessId: string) => businessSubcollectionPath(businessId, 'invoices'),
  invoiceDoc: (businessId: string, invoiceId: string) =>
    businessSubdocPath(businessId, 'invoices', invoiceId),
  quotes: (businessId: string) => businessSubcollectionPath(businessId, 'quotes'),
  quoteDoc: (businessId: string, quoteId: string) =>
    businessSubdocPath(businessId, 'quotes', quoteId),
  expenses: (businessId: string) => businessSubcollectionPath(businessId, 'expenses'),
  expenseDoc: (businessId: string, expenseId: string) =>
    businessSubdocPath(businessId, 'expenses', expenseId),
  ledger: (businessId: string) => businessSubcollectionPath(businessId, 'ledger'),
  ledgerDoc: (businessId: string, entryId: string) =>
    businessSubdocPath(businessId, 'ledger', entryId),
  customers: (businessId: string) => businessSubcollectionPath(businessId, 'customers'),
  customerDoc: (businessId: string, customerId: string) =>
    businessSubdocPath(businessId, 'customers', customerId),
  staff: (businessId: string) => businessSubcollectionPath(businessId, 'staff'),
  staffDoc: (businessId: string, staffId: string) =>
    businessSubdocPath(businessId, 'staff', staffId),
  payroll: (businessId: string) => businessSubcollectionPath(businessId, 'payroll'),
  payrollDoc: (businessId: string, payrollId: string) =>
    businessSubdocPath(businessId, 'payroll', payrollId),
  shifts: (businessId: string) => businessSubcollectionPath(businessId, 'shifts'),
  shiftDoc: (businessId: string, shiftId: string) =>
    businessSubdocPath(businessId, 'shifts', shiftId),
  bankAccounts: (businessId: string) => businessSubcollectionPath(businessId, 'bankAccounts'),
  bankAccountDoc: (businessId: string, accountId: string) =>
    businessSubdocPath(businessId, 'bankAccounts', accountId),
  posTerminals: (businessId: string) => businessSubcollectionPath(businessId, 'posTerminals'),
  posTerminalDoc: (businessId: string, terminalId: string) =>
    businessSubdocPath(businessId, 'posTerminals', terminalId),
  customerDebts: (businessId: string) => businessSubcollectionPath(businessId, 'customerDebts'),
  customerDebtDoc: (businessId: string, debtId: string) =>
    businessSubdocPath(businessId, 'customerDebts', debtId),
  campaigns: (businessId: string) => businessSubcollectionPath(businessId, 'campaigns'),
  campaignDoc: (businessId: string, campaignId: string) =>
    businessSubdocPath(businessId, 'campaigns', campaignId),
  giftCards: (businessId: string) => businessSubcollectionPath(businessId, 'giftCards'),
  giftCardDoc: (businessId: string, cardId: string) =>
    businessSubdocPath(businessId, 'giftCards', cardId),
  creditDebitNotes: (businessId: string) =>
    businessSubcollectionPath(businessId, 'creditDebitNotes'),
  creditDebitNoteDoc: (businessId: string, noteId: string) =>
    businessSubdocPath(businessId, 'creditDebitNotes', noteId),
  recurringSchedules: (businessId: string) =>
    businessSubcollectionPath(businessId, 'recurringSchedules'),
  recurringScheduleDoc: (businessId: string, scheduleId: string) =>
    businessSubdocPath(businessId, 'recurringSchedules', scheduleId),
  signedWaybills: (businessId: string) => businessSubcollectionPath(businessId, 'signedWaybills'),
  signedWaybillDoc: (businessId: string, waybillId: string) =>
    businessSubdocPath(businessId, 'signedWaybills', waybillId),
};

export function getBusinessSubcollectionRef<T = DocumentData>(
  db: Firestore,
  businessId: string,
  subcollection: BusinessModuleSubcollection
): CollectionReference<T> {
  return collection(
    db,
    'businesses',
    sanitizePathId(businessId, 'biz'),
    subcollection
  ) as CollectionReference<T>;
}

export function getBusinessSubdocRef<T = DocumentData>(
  db: Firestore,
  businessId: string,
  subcollection: BusinessModuleSubcollection,
  docId: string
): DocumentReference<T> {
  return doc(
    db,
    'businesses',
    sanitizePathId(businessId, 'biz'),
    subcollection,
    sanitizePathId(docId)
  ) as DocumentReference<T>;
}
