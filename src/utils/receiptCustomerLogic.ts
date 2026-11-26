import { CustomerProfile, Order, ReceiptCustomerDetails } from '../types/paysync';

export const DEFAULT_WALK_IN_CUSTOMER_NAME = 'Walk-In Customer';

function cleanOptional(value?: string | null): string | undefined {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Normalizes partial customer details into a clean ReceiptCustomerDetails object,
 * defaulting fullName to 'Walk-In Customer' when empty and stripping blank optional fields.
 */
export function normalizeReceiptCustomerDetails(
  input?: Partial<ReceiptCustomerDetails> | null,
  fallback?: {
    customerId?: string;
    customerName?: string;
    customerPhone?: string;
  }
): ReceiptCustomerDetails {
  const rawName = cleanOptional(input?.fullName) || cleanOptional(fallback?.customerName);
  const fullName = rawName || DEFAULT_WALK_IN_CUSTOMER_NAME;

  const normalized: ReceiptCustomerDetails = {
    fullName,
  };

  const customerId = cleanOptional(input?.customerId) || cleanOptional(fallback?.customerId);
  const phone = cleanOptional(input?.phone) || cleanOptional(fallback?.customerPhone);
  const email = cleanOptional(input?.email);
  const address = cleanOptional(input?.address);
  const companyOrTin = cleanOptional(input?.companyOrTin);
  const receiptNote = cleanOptional(input?.receiptNote);

  if (customerId) normalized.customerId = customerId;
  if (phone) normalized.phone = phone;
  if (email) normalized.email = email;
  if (address) normalized.address = address;
  if (companyOrTin) normalized.companyOrTin = companyOrTin;
  if (receiptNote) normalized.receiptNote = receiptNote;

  return normalized;
}

/**
 * Resolves structured ReceiptCustomerDetails from any Order (including legacy records).
 */
export function resolveOrderCustomerDetails(
  order?: Pick<Order, 'customerDetails' | 'customerId' | 'customerName' | 'customerPhone'> | null
): ReceiptCustomerDetails {
  if (!order) {
    return { fullName: DEFAULT_WALK_IN_CUSTOMER_NAME };
  }
  return normalizeReceiptCustomerDetails(order.customerDetails, {
    customerId: order.customerId,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
  });
}

/**
 * Returns true if the cashier attached a non-default customer name or any extra receipt detail.
 */
export function isCustomReceiptCustomer(details?: ReceiptCustomerDetails | null): boolean {
  if (!details) return false;
  const name = (details.fullName || '').trim().toLowerCase();
  const isDefaultName =
    name === '' ||
    name === DEFAULT_WALK_IN_CUSTOMER_NAME.toLowerCase() ||
    name === 'walk-in retail customer';

  return (
    !isDefaultName ||
    Boolean(cleanOptional(details.phone)) ||
    Boolean(cleanOptional(details.email)) ||
    Boolean(cleanOptional(details.address)) ||
    Boolean(cleanOptional(details.companyOrTin)) ||
    Boolean(cleanOptional(details.receiptNote))
  );
}

export type ReceiptCustomerDisplayKey =
  | 'fullName'
  | 'companyOrTin'
  | 'phone'
  | 'email'
  | 'address'
  | 'receiptNote';

/**
 * Builds structured label/value pairs for receipts (thermal UI, PDF, ESC/POS, WhatsApp).
 */
export function buildReceiptCustomerDisplayRows(
  details?: ReceiptCustomerDetails | null
): { key: ReceiptCustomerDisplayKey; label: string; value: string }[] {
  const norm = normalizeReceiptCustomerDetails(details);
  const rows: { key: ReceiptCustomerDisplayKey; label: string; value: string }[] = [
    { key: 'fullName', label: 'Customer', value: norm.fullName },
  ];
  if (norm.companyOrTin) {
    rows.push({ key: 'companyOrTin', label: 'Company / TIN', value: norm.companyOrTin });
  }
  if (norm.phone) rows.push({ key: 'phone', label: 'Phone', value: norm.phone });
  if (norm.email) rows.push({ key: 'email', label: 'Email', value: norm.email });
  if (norm.address) rows.push({ key: 'address', label: 'Address', value: norm.address });
  if (norm.receiptNote) rows.push({ key: 'receiptNote', label: 'Note', value: norm.receiptNote });
  return rows;
}

/**
 * Formats plain-text receipt customer lines for ESC/POS thermal paper and WhatsApp messages.
 */
export function formatReceiptCustomerBlockLines(
  details?: ReceiptCustomerDetails | null
): string[] {
  return buildReceiptCustomerDisplayRows(details).map((row) => `${row.label}: ${row.value}`);
}

/**
 * Converts a CRM CustomerProfile into ReceiptCustomerDetails, preserving an existing receiptNote if supplied.
 */
export function customerProfileToReceiptDetails(
  profile: CustomerProfile,
  existingNote?: string
): ReceiptCustomerDetails {
  return normalizeReceiptCustomerDetails({
    customerId: profile.id,
    fullName: profile.fullName,
    phone: profile.phoneNumber,
    email: profile.email,
    address: profile.address,
    companyOrTin: profile.companyOrTin,
    receiptNote: existingNote,
  });
}

/**
 * Fast CRM autocomplete matcher across name, phone, email, and company/TIN.
 */
export function matchCrmCustomersForPos(
  customers: CustomerProfile[],
  query: string,
  limit = 6
): CustomerProfile[] {
  const q = query.trim().toLowerCase();
  if (!q) return customers.slice(0, limit);
  const digitsOnly = q.replace(/\D/g, '');
  return customers
    .filter((c) => {
      const nameMatch = c.fullName.toLowerCase().includes(q);
      const phoneMatch =
        c.phoneNumber.toLowerCase().includes(q) ||
        (digitsOnly.length >= 3 && c.phoneNumber.replace(/\D/g, '').includes(digitsOnly));
      const emailMatch = (c.email || '').toLowerCase().includes(q);
      const companyMatch = (c.companyOrTin || '').toLowerCase().includes(q);
      return nameMatch || phoneMatch || emailMatch || companyMatch;
    })
    .slice(0, limit);
}
