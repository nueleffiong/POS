/**
 * Shared isomorphic types and pure logic for:
 * - Dynamic Single-Use Virtual Account Escrow (Moniepoint / VFD / USDT)
 * - Diaspora Gifting & Multi-Currency Checkout (NGN, USD, GBP, USDT)
 * - 4-Digit Delivery PIN & Fulfillment Audit Trail
 * - No-App Local Bike Rider Dispatch Handoff (/dispatch/[token])
 */

export type MbiteSettlementCurrency = 'NGN' | 'USD' | 'GBP' | 'USDT';
export type MbitePinRoutingRule = 'recipient' | 'payer';

export interface MbiteAuditTrailEntry {
  id: string;
  timestamp: string;
  event: string;
  actor: string;
  detail: string;
  tone?: 'neutral' | 'cobalt' | 'mint' | 'crimson';
}

export interface MbiteRiderDispatchSummary {
  id: string;
  orderId: string;
  orderRef: string;
  dispatchToken: string;
  dispatchUrl: string;
  riderName: string;
  riderPhone: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  createdAt: string;
}

export interface MbiteDynamicVirtualAccount {
  accountNumber: string;
  bankName: string;
  accountName: string;
  provider: 'Moniepoint' | 'VFD';
  expiresAtIso: string;
  usdtAddress?: string;
  usdtNetwork?: 'TRC20' | 'ERC20';
}

export interface MbiteDiasporaGiftPayload {
  isGift: boolean;
  payerName: string;
  payerContact: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  giftNote: string;
  pinRouting: MbitePinRoutingRule;
}

export const MBITE_CHECKOUT_CURRENCIES: {
  code: MbiteSettlementCurrency;
  label: string;
  shortLabel: string;
  symbol: string;
  railHint: string;
}[] = [
  {
    code: 'NGN',
    label: 'NGN (₦)',
    shortLabel: 'NGN',
    symbol: '₦',
    railHint: 'Moniepoint / VFD Dynamic NUBAN · Instant NIBSS',
  },
  {
    code: 'USD',
    label: 'USD ($)',
    shortLabel: 'USD',
    symbol: '$',
    railHint: 'Diaspora Card / Virtual NGN Auto-FX Clearing',
  },
  {
    code: 'GBP',
    label: 'GBP (£)',
    shortLabel: 'GBP',
    symbol: '£',
    railHint: 'UK Faster Payments / Virtual NGN Auto-FX Clearing',
  },
  {
    code: 'USDT',
    label: 'USDT',
    shortLabel: 'USDT',
    symbol: 'USDT ',
    railHint: 'TRC20 / ERC20 Escrow Vault Auto-Watch',
  },
];

/**
 * Deterministically creates a realistic 10-digit Moniepoint/VFD order-specific NUBAN
 * for checkout display before webhook settlement.
 */
export function generateDynamicVirtualAccount(params: {
  seedKey: string;
  vendorName: string;
  provider?: 'Moniepoint' | 'VFD';
  ttlMinutes?: number;
  nowMs?: number;
  usdtAddress?: string;
  usdtNetwork?: 'TRC20' | 'ERC20';
}): MbiteDynamicVirtualAccount {
  const provider = params.provider || 'Moniepoint';
  const prefix = provider === 'VFD' ? '46' : '82';
  let hash = 2166136261;
  for (let i = 0; i < params.seedKey.length; i += 1) {
    hash ^= params.seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = String(Math.abs(hash) % 100000000).padStart(8, '0');
  const nowMs = params.nowMs ?? Date.now();
  const ttlMinutes = params.ttlMinutes ?? 30;
  const expiresAtIso = new Date(nowMs + ttlMinutes * 60 * 1000).toISOString();

  const shortBrand = (params.vendorName || 'MBITE')
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, 18);

  return {
    accountNumber: `${prefix}${suffix}`,
    bankName:
      provider === 'VFD' ? 'VFD Microfinance Bank' : 'Moniepoint Microfinance Bank',
    accountName: `MBITE ESCROW / ${shortBrand || 'MERCHANT'}`,
    provider,
    expiresAtIso,
    usdtAddress: params.usdtAddress || 'TX9qK7vP2mR8nL4xW6yZ1cB5hJ3dF8gA9wE',
    usdtNetwork: params.usdtNetwork || 'TRC20',
  };
}

/**
 * Formats remaining countdown seconds as MM:SS (e.g., 29:59).
 */
export function formatCountdownMmSs(remainingSeconds: number): string {
  const clamped = Math.max(0, Math.floor(remainingSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Converts a display amount in any supported currency to NGN kobo (integer minor units)
 * for backend ledger / NIBSS webhook comparison.
 */
export function toNgnKobo(amountInCurrency: number, currency: string = 'NGN'): number {
  const safe = Math.max(0, Number(amountInCurrency) || 0);
  const cur = (currency || 'NGN').toUpperCase();
  const ratesToNgn: Record<string, number> = {
    NGN: 1,
    USD: 1600,
    USDT: 1600,
    USDC: 1600,
    GBP: 2025,
    EUR: 1740,
    GHS: 103.2,
    KES: 12.4,
  };
  const multiplier = ratesToNgn[cur] || 1;
  return Math.round(safe * multiplier * 100);
}

/**
 * Sanitizes phone numbers into safe `tel:` href links (prevents protocol injection).
 */
export function buildSafeTelHref(phone?: string): string {
  const cleaned = (phone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return 'tel:+2348000000000';
  return `tel:${cleaned}`;
}

/**
 * Builds a safe WhatsApp handoff URL for sending a tokenized rider dispatch link.
 */
export function buildRiderWhatsAppDispatchUrl(params: {
  riderName: string;
  riderPhone: string;
  orderRef: string;
  storeName: string;
  recipientName: string;
  deliveryAddress: string;
  dispatchUrl: string;
  isGift?: boolean;
}): string {
  const digits = (params.riderPhone || '').replace(/\D/g, '');
  const normalizedPhone =
    digits.startsWith('0') && digits.length === 11 ? `234${digits.slice(1)}` : digits;

  const lines = [
    `Hi ${params.riderName.trim() || 'Rider'}, new Mbite Escrow Dispatch assigned!`,
    ``,
    `Order: #${params.orderRef}`,
    `Pickup: ${params.storeName}`,
    `Recipient: ${params.recipientName}${params.isGift ? ' (Gift Order)' : ''}`,
    `Drop-off: ${params.deliveryAddress}`,
    ``,
    `Open No-App Rider Portal (Pickup + 4-Digit PIN Release):`,
    params.dispatchUrl,
  ];

  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Formats an ISO timestamp into crisp monospace audit trail display (e.g., 2026-11-23 14:22:08).
 */
export function formatAuditTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Validates diaspora gift fields when gift mode is enabled.
 */
export function validateDiasporaGiftInput(input: MbiteDiasporaGiftPayload): {
  valid: boolean;
  error: string | null;
} {
  if (!input.isGift) return { valid: true, error: null };
  if (!input.payerName.trim()) {
    return { valid: false, error: 'Please enter the Payer / Sender full name.' };
  }
  if (!input.payerContact.trim()) {
    return { valid: false, error: 'Please enter the Payer WhatsApp or email contact.' };
  }
  if (!input.recipientName.trim()) {
    return { valid: false, error: 'Please enter the Local Recipient full name.' };
  }
  if (!input.recipientPhone.trim()) {
    return { valid: false, error: 'Please enter the Local Recipient phone number.' };
  }
  if (!input.recipientAddress.trim()) {
    return { valid: false, error: 'Please enter the Local Recipient delivery address.' };
  }
  return { valid: true, error: null };
}
