import crypto from 'crypto';
import {
  formatAuditTimestamp,
  type MbiteAuditTrailEntry,
  type MbitePinRoutingRule,
  type MbiteSettlementCurrency,
} from '../utils/mbiteVirtualEscrowLogic.ts';

/**
 * Server-side Mbite Dynamic Virtual Account Escrow, 4-Digit Delivery PIN Settlement,
 * & No-App Bike Rider Dispatch Engine.
 *
 * Security invariants:
 * - Webhook bodies are verified via constant-time HMAC-SHA512 (crypto.timingSafeEqual).
 * - Delivery PINs are generated via crypto.randomInt(1000, 10000) and stored as salted SHA-256
 *   (`orderId:plainPin:PIN_PEPPER`) in the order record; public rider endpoints never return the PIN or hash.
 * - NIBSS session IDs are deduplicated via payment_webhook_ledger before mutating order or wallet state.
 * - PIN verification enforces a strict 3-attempt lockout (`PIN_LOCKED_CONTACT_SUPPORT`).
 */

export type ServerEscrowOrderStatus =
  | 'pending_payment'
  | 'escrow_funded'
  | 'in_transit'
  | 'delivered_released'
  | 'disputed'
  | 'refunded';

export interface ServerEscrowOrderRecord {
  id: string;
  orderRef: string;
  vendorSlug: string;
  storeName: string;
  buyerName: string;
  buyerPhone: string;
  deliveryAddress: string;
  settlementCurrency: MbiteSettlementCurrency;
  displayAmount: number;
  totalPayableKobo: number;
  escrowPrincipalKobo: number;
  escrowFeeKobo: number;
  status: ServerEscrowOrderStatus;
  virtualAccountNumber: string;
  virtualAccountBank: string;
  virtualAccountExpiresAt: string;
  nibssSessionId?: string;
  deliveryPinHash?: string;
  /**
   * Routed notification artifact delivered to the authorized buyer/recipient channel
   * (never exposed on public rider dispatch endpoints).
   */
  buyerNotifiedPin?: string;
  pinDeliveredTo?: string;
  pinAttempts: number;
  pinLocked: boolean;
  isGift: boolean;
  payerName?: string;
  payerContact?: string;
  recipientName?: string;
  recipientPhone?: string;
  recipientAddress?: string;
  giftNote?: string;
  pinRouting: MbitePinRoutingRule;
  auditTrail: MbiteAuditTrailEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ServerWebhookLedgerEntry {
  nibssSessionId: string;
  orderId: string;
  provider: string;
  amountKobo: number;
  processedAt: string;
}

export interface ServerRiderDispatchRecord {
  id: string;
  orderId: string;
  orderRef: string;
  dispatchToken: string;
  riderName: string;
  riderPhone: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  createdAt: string;
}

export interface ServerMerchantWalletRecord {
  vendorSlug: string;
  lockedEscrowBalanceKobo: number;
  availableBalanceKobo: number;
  currency: 'NGN';
  updatedAt: string;
}

export interface VirtualAccountWebhookPayload {
  event?: string;
  provider: string;
  nibss_session_id: string;
  virtual_account_number: string;
  amount_kobo: number;
  order_ref?: string;
  settled_at?: string;
}

export interface ProcessWebhookResult {
  ok: boolean;
  statusCode: number;
  idempotentReplay?: boolean;
  code: string;
  error?: string;
  order?: ServerEscrowOrderRecord;
  wallet?: ServerMerchantWalletRecord;
  plainPinRoutedTo?: string;
}

export interface VerifyPinResult {
  ok: boolean;
  statusCode: number;
  code:
    | 'RELEASED'
    | 'INVALID_PIN'
    | 'PIN_LOCKED_CONTACT_SUPPORT'
    | 'DISPATCH_NOT_FOUND'
    | 'ORDER_NOT_FOUND'
    | 'INVALID_ORDER_STATUS'
    | 'ALREADY_RELEASED';
  error?: string;
  pinAttempts?: number;
  remainingAttempts?: number;
  pinLocked?: boolean;
  releasedAmountKobo?: number;
  order?: ServerEscrowOrderRecord;
  dispatch?: ServerRiderDispatchRecord;
  wallet?: ServerMerchantWalletRecord;
}

export interface PublicRiderDispatchPayload {
  dispatchToken: string;
  orderId: string;
  orderRef: string;
  storeName: string;
  vendorSlug: string;
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  isGift: boolean;
  giftNotePreview?: string;
  riderName: string;
  riderPhone: string;
  status: ServerEscrowOrderStatus;
  pickedUpAt?: string;
  deliveredAt?: string;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  pinAttempts: number;
  remainingAttempts: number;
  pinLocked: boolean;
  settlementCurrency: MbiteSettlementCurrency;
  displayAmount: number;
  escrowPrincipalNgn: number;
}

// Ephemeral per-boot fallback strictly for local preview when env vars are omitted.
const EPHEMERAL_DEV_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_DEV_PIN_PEPPER = crypto.randomBytes(32).toString('hex');

export function resolveWebhookSecret(override?: string): string {
  if (override && override.trim()) return override.trim();
  const envVal = process.env.PSP_WEBHOOK_SECRET;
  if (envVal && envVal.trim()) return envVal.trim();
  return EPHEMERAL_DEV_WEBHOOK_SECRET;
}

export function resolvePinPepper(override?: string): string {
  if (override && override.trim()) return override.trim();
  const envVal = process.env.PIN_PEPPER;
  if (envVal && envVal.trim()) return envVal.trim();
  return EPHEMERAL_DEV_PIN_PEPPER;
}

/**
 * Computes HMAC-SHA512 hex digest over raw payload bytes.
 */
export function computeWebhookHmacSha512(rawBody: Buffer | string, secret: string): string {
  const buf = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
  return crypto.createHmac('sha512', secret).update(buf).digest('hex');
}

/**
 * Constant-time verification of HMAC-SHA512 webhook signature header.
 */
export function verifyWebhookHmacSha512(params: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  secret: string;
}): boolean {
  const rawSig = (params.signatureHeader || '').trim().replace(/^sha512=/i, '').toLowerCase();
  if (!rawSig || !/^[a-f0-9]{128}$/.test(rawSig)) {
    return false;
  }
  const expected = computeWebhookHmacSha512(params.rawBody, params.secret);
  const actualBuf = Buffer.from(rawSig, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Generates a cryptographically secure random 4-digit PIN (1000–9999).
 */
export function generateCryptoDeliveryPin(): string {
  return String(crypto.randomInt(1000, 10000));
}

/**
 * Computes salted SHA-256 hash of a 4-digit delivery PIN bound to orderId + server pepper.
 */
export function hashDeliveryPin(orderId: string, plainPin: string, pepper: string): string {
  const normalizedPin = String(plainPin || '').trim();
  return crypto
    .createHash('sha256')
    .update(`${orderId}:${normalizedPin}:${pepper}`, 'utf8')
    .digest('hex');
}

/**
 * Constant-time equality check for two hex SHA-256 hashes.
 */
export function timingSafeHashEquals(expectedHex: string, candidateHex: string): boolean {
  if (!expectedHex || !candidateHex || expectedHex.length !== candidateHex.length) {
    return false;
  }
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(candidateHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export class MbiteEscrowEngine {
  private ordersById = new Map<string, ServerEscrowOrderRecord>();
  private orderIdByRef = new Map<string, string>();
  private orderIdByVirtualAccount = new Map<string, string>();
  private webhookLedger = new Map<string, ServerWebhookLedgerEntry>();
  private dispatchesByToken = new Map<string, ServerRiderDispatchRecord>();
  private dispatchesByOrderId = new Map<string, ServerRiderDispatchRecord>();
  private walletsByVendor = new Map<string, ServerMerchantWalletRecord>();
  private readonly webhookSecretOverride?: string;
  private readonly pinPepperOverride?: string;
  private pinPepperResolver?: () => string | null;

  constructor(options?: {
    webhookSecret?: string;
    pinPepper?: string;
    seedInitialDemoData?: boolean;
  }) {
    this.webhookSecretOverride = options?.webhookSecret;
    this.pinPepperOverride = options?.pinPepper;
    if (options?.seedInitialDemoData === true) {
      this.seedDemoRecords();
    }
  }

  public setPinPepperResolver(resolver: () => string | null): void {
    this.pinPepperResolver = resolver;
  }

  public getWebhookSecret(): string {
    return resolveWebhookSecret(this.webhookSecretOverride);
  }

  public getPinPepper(): string {
    const dynamicVaultPepper = this.pinPepperResolver?.();
    if (dynamicVaultPepper && dynamicVaultPepper.trim()) {
      return dynamicVaultPepper.trim();
    }
    return resolvePinPepper(this.pinPepperOverride);
  }

  private getOrCreateWallet(vendorSlug: string): ServerMerchantWalletRecord {
    const key = vendorSlug.toLowerCase();
    const existing = this.walletsByVendor.get(key);
    if (existing) return existing;
    const created: ServerMerchantWalletRecord = {
      vendorSlug: key,
      lockedEscrowBalanceKobo: 0,
      availableBalanceKobo: 0,
      currency: 'NGN',
      updatedAt: new Date().toISOString(),
    };
    this.walletsByVendor.set(key, created);
    return created;
  }

  public purgeAllSandboxData(): void {
    this.ordersById.clear();
    this.orderIdByRef.clear();
    this.orderIdByVirtualAccount.clear();
    this.webhookLedger.clear();
    this.dispatchesByToken.clear();
    this.dispatchesByOrderId.clear();
    this.walletsByVendor.clear();
  }

  public seedSandboxDemoData(): void {
    this.purgeAllSandboxData();
    this.seedDemoRecords();
  }

  private seedDemoRecords(): void {
    const pepper = this.getPinPepper();
    const nowIso = new Date().toISOString();

    // Seed MB-89402 (existing escrow_held order) with deterministic demo PIN 4829
    const order89402Id = 'mb-ord-105';
    const order89402: ServerEscrowOrderRecord = {
      id: order89402Id,
      orderRef: 'MB-89402',
      vendorSlug: 'zara-luxe-lagos',
      storeName: 'Zara Luxe & Scents Lagos',
      buyerName: 'Ngozi Eze',
      buyerPhone: '0805 612 8840',
      deliveryAddress: '19 Bourdillon Rd, Ikoyi, Lagos',
      settlementCurrency: 'NGN',
      displayAmount: 65650,
      totalPayableKobo: 6565000,
      escrowPrincipalKobo: 6500000,
      escrowFeeKobo: 65000,
      status: 'in_transit',
      virtualAccountNumber: '8294021184',
      virtualAccountBank: 'Moniepoint Microfinance Bank',
      virtualAccountExpiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      nibssSessionId: '00001326112312104489402001',
      deliveryPinHash: hashDeliveryPin(order89402Id, '4829', pepper),
      buyerNotifiedPin: '4829',
      pinDeliveredTo: 'Ngozi Eze (0805 612 8840)',
      pinAttempts: 0,
      pinLocked: false,
      isGift: false,
      recipientName: 'Ngozi Eze',
      recipientPhone: '0805 612 8840',
      recipientAddress: '19 Bourdillon Rd, Ikoyi, Lagos',
      pinRouting: 'recipient',
      auditTrail: [
        {
          id: 'aud-89402-1',
          timestamp: '2026-11-13 12:10:04',
          event: 'VIRTUAL_ACCOUNT_FUNDED',
          actor: 'Moniepoint NIBSS Rail',
          detail: 'Auto-verified ₦65,650 via Session 00001326112312104489402001.',
          tone: 'mint',
        },
        {
          id: 'aud-89402-2',
          timestamp: '2026-11-13 12:10:05',
          event: 'DELIVERY_PIN_ISSUED',
          actor: 'Mbite Escrow Vault',
          detail: '4-digit salted SHA-256 delivery PIN issued to Ngozi Eze.',
          tone: 'cobalt',
        },
        {
          id: 'aud-89402-3',
          timestamp: '2026-11-13 13:15:22',
          event: 'RIDER_PICKUP_CONFIRMED',
          actor: 'Seyi Dispatch Rider',
          detail: 'Package picked up from Zara Luxe & Scents Lagos (in_transit).',
          tone: 'cobalt',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Seed MB-89601 (Diaspora Gift Order in escrow_funded ready for rider assignment)
    const order89601Id = 'mb-ord-107';
    const order89601: ServerEscrowOrderRecord = {
      id: order89601Id,
      orderRef: 'MB-89601',
      vendorSlug: 'zara-luxe-lagos',
      storeName: 'Zara Luxe & Scents Lagos',
      buyerName: 'Tunde Balogun (London, UK)',
      buyerPhone: '+44 7700 900412',
      deliveryAddress: 'Plot 14 Admiralty Way, Lekki Phase 1, Lagos',
      settlementCurrency: 'GBP',
      displayAmount: 52.45,
      totalPayableKobo: 10621000,
      escrowPrincipalKobo: 10516000,
      escrowFeeKobo: 105000,
      status: 'escrow_funded',
      virtualAccountNumber: '8296014420',
      virtualAccountBank: 'Moniepoint Microfinance Bank',
      virtualAccountExpiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      nibssSessionId: '00001326112314051189601009',
      deliveryPinHash: hashDeliveryPin(order89601Id, '7319', pepper),
      buyerNotifiedPin: '7319',
      pinDeliveredTo: 'Mummy Funke Balogun (0803 771 2904)',
      pinAttempts: 0,
      pinLocked: false,
      isGift: true,
      payerName: 'Tunde Balogun (London, UK)',
      payerContact: '+44 7700 900412',
      recipientName: 'Mummy Funke Balogun',
      recipientPhone: '0803 771 2904',
      recipientAddress: 'Plot 14 Admiralty Way, Lekki Phase 1, Lagos',
      giftNote: 'Happy 60th Birthday Mummy! Enjoy the Oud & Silk gift set — love from Tunde & Ada in London.',
      pinRouting: 'recipient',
      auditTrail: [
        {
          id: 'aud-89601-1',
          timestamp: '2026-11-23 14:05:11',
          event: 'VIRTUAL_ACCOUNT_FUNDED',
          actor: 'Moniepoint NIBSS Rail',
          detail: 'Auto-verified £52.45 (₦106,210 eq.) via Session 00001326112314051189601009.',
          tone: 'mint',
        },
        {
          id: 'aud-89601-2',
          timestamp: '2026-11-23 14:05:12',
          event: 'GIFT_PIN_ROUTED',
          actor: 'Mbite Escrow Vault',
          detail: '4-digit delivery PIN routed to local recipient Mummy Funke Balogun.',
          tone: 'cobalt',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    for (const ord of [order89402, order89601]) {
      this.ordersById.set(ord.id, ord);
      this.orderIdByRef.set(ord.orderRef.toUpperCase(), ord.id);
      this.orderIdByVirtualAccount.set(ord.virtualAccountNumber, ord.id);
      if (ord.nibssSessionId) {
        this.webhookLedger.set(ord.nibssSessionId, {
          nibssSessionId: ord.nibssSessionId,
          orderId: ord.id,
          provider: 'Moniepoint',
          amountKobo: ord.totalPayableKobo,
          processedAt: nowIso,
        });
      }
    }

    // Seed initial wallet state for zara-luxe-lagos
    const wallet = this.getOrCreateWallet('zara-luxe-lagos');
    wallet.lockedEscrowBalanceKobo =
      order89402.escrowPrincipalKobo + order89601.escrowPrincipalKobo;
    wallet.updatedAt = nowIso;

    // Seed rider dispatch token for MB-89402 so /dispatch/dsp-mb89402-live works immediately
    const demoDispatch: ServerRiderDispatchRecord = {
      id: 'dsp-rec-89402',
      orderId: order89402Id,
      orderRef: 'MB-89402',
      dispatchToken: 'dsp-mb89402-live',
      riderName: 'Seyi Dispatch Rider',
      riderPhone: '0809 551 0921',
      pickedUpAt: '2026-11-13 13:15:22',
      createdAt: nowIso,
    };
    this.dispatchesByToken.set(demoDispatch.dispatchToken, demoDispatch);
    this.dispatchesByOrderId.set(order89402Id, demoDispatch);
  }

  public registerOrder(input: {
    id?: string;
    orderRef: string;
    vendorSlug: string;
    storeName: string;
    buyerName: string;
    buyerPhone: string;
    deliveryAddress: string;
    settlementCurrency: MbiteSettlementCurrency;
    displayAmount: number;
    totalPayableKobo: number;
    escrowPrincipalKobo: number;
    escrowFeeKobo: number;
    virtualAccountNumber: string;
    virtualAccountBank: string;
    virtualAccountExpiresAt: string;
    isGift?: boolean;
    payerName?: string;
    payerContact?: string;
    recipientName?: string;
    recipientPhone?: string;
    recipientAddress?: string;
    giftNote?: string;
    pinRouting?: MbitePinRoutingRule;
  }): ServerEscrowOrderRecord {
    const existingId = this.orderIdByRef.get(input.orderRef.toUpperCase());
    if (existingId && this.ordersById.has(existingId)) {
      return this.ordersById.get(existingId)!;
    }

    const nowIso = new Date().toISOString();
    const id = input.id || `mb-ord-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const isGift = Boolean(input.isGift);
    const pinRouting: MbitePinRoutingRule =
      input.pinRouting === 'payer' ? 'payer' : 'recipient';

    const record: ServerEscrowOrderRecord = {
      id,
      orderRef: input.orderRef.toUpperCase(),
      vendorSlug: input.vendorSlug.toLowerCase(),
      storeName: input.storeName,
      buyerName: input.buyerName,
      buyerPhone: input.buyerPhone,
      deliveryAddress: input.deliveryAddress,
      settlementCurrency: input.settlementCurrency || 'NGN',
      displayAmount: Number(input.displayAmount) || 0,
      totalPayableKobo: Math.max(100, Math.round(Number(input.totalPayableKobo) || 0)),
      escrowPrincipalKobo: Math.max(100, Math.round(Number(input.escrowPrincipalKobo) || 0)),
      escrowFeeKobo: Math.max(0, Math.round(Number(input.escrowFeeKobo) || 0)),
      status: 'pending_payment',
      virtualAccountNumber: input.virtualAccountNumber,
      virtualAccountBank: input.virtualAccountBank || 'Moniepoint Microfinance Bank',
      virtualAccountExpiresAt: input.virtualAccountExpiresAt,
      pinAttempts: 0,
      pinLocked: false,
      isGift,
      payerName: isGift ? input.payerName || input.buyerName : input.buyerName,
      payerContact: isGift ? input.payerContact || input.buyerPhone : input.buyerPhone,
      recipientName: isGift ? input.recipientName : input.buyerName,
      recipientPhone: isGift ? input.recipientPhone : input.buyerPhone,
      recipientAddress: isGift ? input.recipientAddress || input.deliveryAddress : input.deliveryAddress,
      giftNote: isGift ? (input.giftNote || '').trim() : undefined,
      pinRouting,
      auditTrail: [
        {
          id: `aud-init-${Date.now()}`,
          timestamp: formatAuditTimestamp(),
          event: 'VIRTUAL_ACCOUNT_PROVISIONED',
          actor: 'Mbite Treasury Rail',
          detail: `Single-use account ${input.virtualAccountNumber} (${input.virtualAccountBank}) allocated for ${input.orderRef}.`,
          tone: 'neutral',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.ordersById.set(record.id, record);
    this.orderIdByRef.set(record.orderRef, record.id);
    this.orderIdByVirtualAccount.set(record.virtualAccountNumber, record.id);
    this.getOrCreateWallet(record.vendorSlug);
    return record;
  }

  /**
   * Processes POST /api/webhooks/virtual-account with:
   * 1) Constant-time HMAC-SHA512 verification against raw request bytes
   * 2) Strict nibss_session_id idempotency via payment_webhook_ledger
   * 3) amount_kobo >= order.total_payable_kobo validation
   * 4) Cryptographic 4-digit PIN generation + salted SHA-256 hashing
   * 5) Order transition to escrow_funded + merchant locked_escrow_balance increment
   */
  public processVirtualAccountWebhook(params: {
    rawBody: Buffer | string;
    signatureHeader: string | undefined;
    payload: VirtualAccountWebhookPayload;
    secretOverride?: string;
    preVerifiedSignature?: boolean;
  }): ProcessWebhookResult {
    const validSig = params.preVerifiedSignature
      ? true
      : verifyWebhookHmacSha512({
          rawBody: params.rawBody,
          signatureHeader: params.signatureHeader,
          secret: params.secretOverride || this.getWebhookSecret(),
        });

    if (!validSig) {
      return {
        ok: false,
        statusCode: 401,
        code: 'INVALID_WEBHOOK_SIGNATURE',
        error: 'Webhook HMAC-SHA512 signature verification failed.',
      };
    }

    const { payload } = params;
    const sessionId = String(payload?.nibss_session_id || '').trim();
    const virtualAccountNumber = String(payload?.virtual_account_number || '').trim();
    const amountKobo = Number(payload?.amount_kobo || 0);
    const provider = String(payload?.provider || 'Moniepoint').trim();

    if (!sessionId || !virtualAccountNumber || !Number.isFinite(amountKobo) || amountKobo <= 0) {
      return {
        ok: false,
        statusCode: 400,
        code: 'INVALID_PAYLOAD',
        error: 'nibss_session_id, virtual_account_number, and positive amount_kobo are required.',
      };
    }

    // 2. Strict Idempotency Check on payment_webhook_ledger
    const existingLedger = this.webhookLedger.get(sessionId);
    if (existingLedger) {
      const existingOrder = this.ordersById.get(existingLedger.orderId);
      const wallet = existingOrder ? this.getOrCreateWallet(existingOrder.vendorSlug) : undefined;
      return {
        ok: true,
        statusCode: 200,
        idempotentReplay: true,
        code: 'IDEMPOTENT_REPLAY',
        order: existingOrder,
        wallet,
      };
    }

    // Locate target order by dynamic virtual account or order_ref fallback
    let orderId = this.orderIdByVirtualAccount.get(virtualAccountNumber);
    if (!orderId && payload.order_ref) {
      orderId = this.orderIdByRef.get(String(payload.order_ref).toUpperCase());
    }
    const order = orderId ? this.ordersById.get(orderId) : undefined;
    if (!order) {
      return {
        ok: false,
        statusCode: 404,
        code: 'ORDER_NOT_FOUND',
        error: `No active order found for virtual account ${virtualAccountNumber}.`,
      };
    }

    // 3. Validate exact / sufficient settlement amount
    if (amountKobo < order.totalPayableKobo) {
      return {
        ok: false,
        statusCode: 422,
        code: 'UNDERPAYMENT_REJECTED',
        error: `Received ${amountKobo} kobo which is below total_payable_kobo (${order.totalPayableKobo}).`,
      };
    }

    // 4. Generate cryptographic 4-digit delivery PIN & store salted SHA-256 hash
    const plainPin = generateCryptoDeliveryPin();
    const pinHash = hashDeliveryPin(order.id, plainPin, this.getPinPepper());
    const nowIso = new Date().toISOString();
    const auditTs = formatAuditTimestamp();

    const pinRecipientLabel =
      order.isGift && order.pinRouting === 'payer'
        ? `${order.payerName || order.buyerName} (${order.payerContact || order.buyerPhone}) · Gift Payer`
        : `${order.recipientName || order.buyerName} (${order.recipientPhone || order.buyerPhone})${
            order.isGift ? ' · Gift Recipient' : ''
          }`;

    // Insert into payment_webhook_ledger atomically
    this.webhookLedger.set(sessionId, {
      nibssSessionId: sessionId,
      orderId: order.id,
      provider,
      amountKobo,
      processedAt: nowIso,
    });

    // Update order -> escrow_funded
    order.status = 'escrow_funded';
    order.nibssSessionId = sessionId;
    order.deliveryPinHash = pinHash;
    order.buyerNotifiedPin = plainPin;
    order.pinDeliveredTo = pinRecipientLabel;
    order.pinAttempts = 0;
    order.pinLocked = false;
    order.updatedAt = nowIso;
    order.auditTrail = [
      ...order.auditTrail,
      {
        id: `aud-wh-${Date.now()}-1`,
        timestamp: auditTs,
        event: 'NIBSS_WEBHOOK_VERIFIED',
        actor: `${provider} NIBSS Rail`,
        detail: `HMAC-SHA512 verified transfer (Session: ${sessionId}). Order marked escrow_funded.`,
        tone: 'mint',
      },
      {
        id: `aud-wh-${Date.now()}-2`,
        timestamp: auditTs,
        event: order.isGift ? 'GIFT_PIN_ROUTED' : 'DELIVERY_PIN_ISSUED',
        actor: 'Mbite Escrow Vault',
        detail: `Salted SHA-256 4-digit PIN generated and routed to ${pinRecipientLabel}.`,
        tone: 'cobalt',
      },
    ];

    // Increment merchant locked_escrow_balance
    const wallet = this.getOrCreateWallet(order.vendorSlug);
    wallet.lockedEscrowBalanceKobo += order.escrowPrincipalKobo;
    wallet.updatedAt = nowIso;

    return {
      ok: true,
      statusCode: 200,
      idempotentReplay: false,
      code: 'ESCROW_FUNDED',
      order,
      wallet,
      plainPinRoutedTo: pinRecipientLabel,
    };
  }

  /**
   * Generates a unique tokenized No-App Local Bike Rider Web-Link (/dispatch/[token]).
   */
  public createRiderDispatch(params: {
    orderRefOrId: string;
    riderName: string;
    riderPhone: string;
  }): {
    ok: boolean;
    error?: string;
    dispatch?: ServerRiderDispatchRecord;
    order?: ServerEscrowOrderRecord;
  } {
    const cleanKey = params.orderRefOrId.trim();
    const order =
      this.ordersById.get(cleanKey) ||
      this.ordersById.get(this.orderIdByRef.get(cleanKey.toUpperCase()) || '');

    if (!order) {
      return { ok: false, error: `Order ${cleanKey} not found in Mbite escrow ledger.` };
    }
    if (!params.riderName.trim() || !params.riderPhone.trim()) {
      return { ok: false, error: 'Rider Name and Rider WhatsApp / SMS Phone are required.' };
    }
    if (order.status === 'delivered_released') {
      return { ok: false, error: 'Order is already delivered and escrow has been released.' };
    }

    const token = `dsp-${order.orderRef.toLowerCase().replace(/[^a-z0-9]/g, '')}-${crypto
      .randomBytes(6)
      .toString('hex')}`;
    const nowIso = new Date().toISOString();

    const dispatch: ServerRiderDispatchRecord = {
      id: `dsp-${Date.now()}-${crypto.randomInt(100, 999)}`,
      orderId: order.id,
      orderRef: order.orderRef,
      dispatchToken: token,
      riderName: params.riderName.trim(),
      riderPhone: params.riderPhone.trim(),
      createdAt: nowIso,
    };

    this.dispatchesByToken.set(token, dispatch);
    this.dispatchesByOrderId.set(order.id, dispatch);

    order.auditTrail = [
      ...order.auditTrail,
      {
        id: `aud-dsp-${Date.now()}`,
        timestamp: formatAuditTimestamp(),
        event: 'RIDER_DISPATCH_ASSIGNED',
        actor: order.storeName,
        detail: `Assigned ${dispatch.riderName} (${dispatch.riderPhone}) with tokenized link /dispatch/${token}.`,
        tone: 'cobalt',
      },
    ];
    order.updatedAt = nowIso;

    return { ok: true, dispatch, order };
  }

  /**
   * Returns sanitized public mobile payload for /dispatch/[token].
   * Strictly omits deliveryPinHash and buyerNotifiedPin.
   */
  public getPublicRiderDispatch(token: string): PublicRiderDispatchPayload | null {
    const dispatch = this.dispatchesByToken.get(token.trim());
    if (!dispatch) return null;
    const order = this.ordersById.get(dispatch.orderId);
    if (!order) return null;

    return {
      dispatchToken: dispatch.dispatchToken,
      orderId: order.id,
      orderRef: order.orderRef,
      storeName: order.storeName,
      vendorSlug: order.vendorSlug,
      recipientName: order.isGift && order.recipientName ? order.recipientName : order.buyerName,
      recipientPhone: order.isGift && order.recipientPhone ? order.recipientPhone : order.buyerPhone,
      deliveryAddress:
        order.isGift && order.recipientAddress ? order.recipientAddress : order.deliveryAddress,
      isGift: order.isGift,
      giftNotePreview: order.isGift && order.giftNote ? order.giftNote : undefined,
      riderName: dispatch.riderName,
      riderPhone: dispatch.riderPhone,
      status: order.status,
      pickedUpAt: dispatch.pickedUpAt,
      deliveredAt: dispatch.deliveredAt,
      dropoffLat: dispatch.dropoffLat ?? null,
      dropoffLng: dispatch.dropoffLng ?? null,
      pinAttempts: order.pinAttempts,
      remainingAttempts: Math.max(0, 3 - order.pinAttempts),
      pinLocked: order.pinLocked,
      settlementCurrency: order.settlementCurrency,
      displayAmount: order.displayAmount,
      escrowPrincipalNgn: Math.round(order.escrowPrincipalKobo / 100),
    };
  }

  /**
   * Step 1 on /dispatch/[token]: Rider confirms package pickup -> transitions order to in_transit.
   */
  public markDispatchPickedUp(token: string): {
    ok: boolean;
    statusCode: number;
    error?: string;
    dispatch?: ServerRiderDispatchRecord;
    order?: ServerEscrowOrderRecord;
  } {
    const dispatch = this.dispatchesByToken.get(token.trim());
    if (!dispatch) {
      return { ok: false, statusCode: 404, error: 'Dispatch link not found or expired.' };
    }
    const order = this.ordersById.get(dispatch.orderId);
    if (!order) {
      return { ok: false, statusCode: 404, error: 'Parent order not found.' };
    }
    if (order.status === 'delivered_released') {
      return { ok: false, statusCode: 409, error: 'Order already delivered and released.' };
    }

    const stamp = formatAuditTimestamp();
    if (!dispatch.pickedUpAt) {
      dispatch.pickedUpAt = stamp;
      order.status = 'in_transit';
      order.updatedAt = new Date().toISOString();
      order.auditTrail = [
        ...order.auditTrail,
        {
          id: `aud-pu-${Date.now()}`,
          timestamp: stamp,
          event: 'RIDER_PICKUP_CONFIRMED',
          actor: dispatch.riderName,
          detail: `Package picked up from ${order.storeName}. Order status moved to in_transit.`,
          tone: 'cobalt',
        },
      ];
    }

    return { ok: true, statusCode: 200, dispatch, order };
  }

  /**
   * Step 2 on /dispatch/[token]: Atomic 4-digit PIN verification & escrow release.
   * Mirrors PostgreSQL RPC public.verify_rider_pin_and_release.
   */
  public verifyRiderPinAndRelease(params: {
    dispatchToken: string;
    plainPin: string;
    lat?: number | null;
    lng?: number | null;
  }): VerifyPinResult {
    const dispatch = this.dispatchesByToken.get(params.dispatchToken.trim());
    if (!dispatch) {
      return {
        ok: false,
        statusCode: 404,
        code: 'DISPATCH_NOT_FOUND',
        error: 'Invalid or expired rider dispatch token.',
      };
    }

    const order = this.ordersById.get(dispatch.orderId);
    if (!order) {
      return {
        ok: false,
        statusCode: 404,
        code: 'ORDER_NOT_FOUND',
        error: 'Associated order record not found.',
      };
    }

    if (order.status === 'delivered_released') {
      return {
        ok: false,
        statusCode: 409,
        code: 'ALREADY_RELEASED',
        error: 'Escrow funds have already been released for this order.',
        order,
        dispatch,
      };
    }

    if (order.status !== 'escrow_funded' && order.status !== 'in_transit') {
      return {
        ok: false,
        statusCode: 409,
        code: 'INVALID_ORDER_STATUS',
        error: 'Order is not eligible for delivery PIN release in its current state.',
        order,
        dispatch,
      };
    }

    if (order.pinLocked || order.pinAttempts >= 3) {
      return {
        ok: false,
        statusCode: 423,
        code: 'PIN_LOCKED_CONTACT_SUPPORT',
        pinAttempts: order.pinAttempts,
        remainingAttempts: 0,
        pinLocked: true,
        error: 'PIN_LOCKED_CONTACT_SUPPORT',
        order,
        dispatch,
      };
    }

    const candidateHash = hashDeliveryPin(order.id, params.plainPin, this.getPinPepper());
    const matches =
      Boolean(order.deliveryPinHash) &&
      timingSafeHashEquals(order.deliveryPinHash!, candidateHash);

    if (!matches) {
      order.pinAttempts += 1;
      order.pinLocked = order.pinAttempts >= 3;
      order.updatedAt = new Date().toISOString();

      if (order.pinLocked) {
        order.auditTrail = [
          ...order.auditTrail,
          {
            id: `aud-lock-${Date.now()}`,
            timestamp: formatAuditTimestamp(),
            event: 'PIN_KEYPAD_LOCKED',
            actor: dispatch.riderName,
            detail: '3 incorrect PIN attempts reached. Keypad locked; manual buyer release or support required.',
            tone: 'crimson',
          },
        ];
        return {
          ok: false,
          statusCode: 423,
          code: 'PIN_LOCKED_CONTACT_SUPPORT',
          pinAttempts: order.pinAttempts,
          remainingAttempts: 0,
          pinLocked: true,
          error: 'PIN_LOCKED_CONTACT_SUPPORT',
          order,
          dispatch,
        };
      }

      return {
        ok: false,
        statusCode: 400,
        code: 'INVALID_PIN',
        pinAttempts: order.pinAttempts,
        remainingAttempts: Math.max(0, 3 - order.pinAttempts),
        pinLocked: false,
        error: `Incorrect 4-digit PIN. ${Math.max(0, 3 - order.pinAttempts)}/3 attempts remaining.`,
        order,
        dispatch,
      };
    }

    // Verified: stamp GPS + timestamps, transition order, atomically release merchant wallet
    const stamp = formatAuditTimestamp();
    const nowIso = new Date().toISOString();
    const safeLat =
      typeof params.lat === 'number' && Number.isFinite(params.lat) ? params.lat : 6.4541;
    const safeLng =
      typeof params.lng === 'number' && Number.isFinite(params.lng) ? params.lng : 3.4346;

    dispatch.pickedUpAt = dispatch.pickedUpAt || stamp;
    dispatch.deliveredAt = stamp;
    dispatch.dropoffLat = safeLat;
    dispatch.dropoffLng = safeLng;

    order.status = 'delivered_released';
    order.updatedAt = nowIso;
    order.auditTrail = [
      ...order.auditTrail,
      {
        id: `aud-rel-${Date.now()}`,
        timestamp: stamp,
        event: 'PIN_VERIFIED_ESCROW_RELEASED',
        actor: dispatch.riderName,
        detail: `4-digit delivery PIN matched · GPS (${safeLat.toFixed(4)}, ${safeLng.toFixed(4)}) logged · ₦${Math.round(
          order.escrowPrincipalKobo / 100
        ).toLocaleString()} credited to merchant Available Balance.`,
        tone: 'mint',
      },
    ];

    const wallet = this.getOrCreateWallet(order.vendorSlug);
    wallet.lockedEscrowBalanceKobo = Math.max(
      0,
      wallet.lockedEscrowBalanceKobo - order.escrowPrincipalKobo
    );
    wallet.availableBalanceKobo += order.escrowPrincipalKobo;
    wallet.updatedAt = nowIso;

    return {
      ok: true,
      statusCode: 200,
      code: 'RELEASED',
      releasedAmountKobo: order.escrowPrincipalKobo,
      order,
      dispatch,
      wallet,
    };
  }

  public getOrderByRefOrId(refOrId: string): {
    order: ServerEscrowOrderRecord | null;
    dispatch: ServerRiderDispatchRecord | null;
  } {
    const key = refOrId.trim();
    const order =
      this.ordersById.get(key) ||
      this.ordersById.get(this.orderIdByRef.get(key.toUpperCase()) || '') ||
      null;
    const dispatch = order ? this.dispatchesByOrderId.get(order.id) || null : null;
    return { order, dispatch };
  }

  public getWalletByVendor(vendorSlug: string): ServerMerchantWalletRecord {
    return this.getOrCreateWallet(vendorSlug);
  }
}

export const mbiteEscrowEngine = new MbiteEscrowEngine({ seedInitialDemoData: false });
