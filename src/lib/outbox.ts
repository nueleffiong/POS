import Dexie, { type Table } from 'dexie';
import { supabase } from './supabaseClient';
import { shouldFlushOutboxOnAuthEvent, syncGateDecision } from './supabaseAuth';

/**
 * Durable POS outbox (Dexie / IndexedDB).
 *
 * Checkout must never depend on the network. The flow is:
 *
 *   1. Build the sale payload with client-generated UUIDs.
 *   2. enqueueSale(payload)  -- persisted before the receipt prints.
 *   3. syncOutbox()          -- sends pending entries, oldest first, to
 *      the process_pos_sale RPC; acked only on a server response.
 *
 * The server RPC is idempotent on (id, idempotency_key, payload hash),
 * so retrying after a lost response is safe: it returns
 * { status: 'duplicate' } instead of double-selling. That guarantee only
 * holds if the payload is never mutated after enqueue -- this module
 * stores it verbatim and refuses to enqueue a different payload under an
 * id that already exists.
 *
 * Money is integer kobo everywhere in the payload (100 kobo = ₦1).
 * This is a separate Dexie database from PaySyncOfflineDB
 * (src/db/offlineDb.ts) so adding the outbox needs no version bump or
 * migration of the existing product/order cache.
 */

// ---------------------------------------------------------------------------
// Payload contract -- mirrors process_pos_sale in
// supabase/migrations/20261221134029_pos_single_source.sql exactly.
// ---------------------------------------------------------------------------

export type PosPaymentMethod =
  | 'cash'
  | 'bank_transfer'
  | 'moniepoint_pos'
  | 'opay_pos'
  | 'squad_pos'
  | 'squad_transfer'
  | 'nibss_transfer'
  | 'mpesa_stk'
  | 'airtel_money'
  | 'pesalink'
  | 'mtn_momo'
  | 'telecel_cash'
  | 'ghipss_instant'
  | 'stripe_card'
  | 'wire_ach'
  | 'card'
  | 'other';

export interface PosSaleItemPayload {
  /** Null for custom/non-catalogue lines. */
  product_id: string | null;
  product_name: string;
  sku: string | null;
  /** May be fractional for weighed goods; max 3 decimal places. */
  quantity: number;
  unit_price_kobo: number;
  cost_price_kobo: number;
  discount_kobo: number;
  tax_kobo: number;
}

export interface PosSalePaymentPayload {
  method: PosPaymentMethod;
  provider: string | null;
  /** Amount tendered on this leg (cash overpay included). */
  amount_kobo: number;
  /** Only settled legs complete a sale; see the RPC. */
  status: 'paid' | 'verified';
  reference: string | null;
  sender_name: string | null;
  sender_bank: string | null;
  paid_at: string | null;
}

export interface PosSalePayload {
  /** Client-generated UUID; becomes sales.id. */
  id: string;
  /** Client-generated; unique per business. Use a UUID. */
  idempotency_key: string;
  business_id: string;
  branch_id: string;
  customer_id: string | null;
  shift_id: string | null;
  /** Omit/null to default to the signed-in user server-side. */
  cashier_id: string | null;
  receipt_number: string;
  currency: string;
  /** ISO timestamp of the sale on the device, not of the sync. */
  client_created_at: string;
  /** Server rejects the sale if its recomputed total disagrees. */
  expected_total_kobo: number;
  items: PosSaleItemPayload[];
  payments: PosSalePaymentPayload[];
}

export interface ProcessPosSaleResult {
  status: 'created' | 'duplicate';
  sale_id: string;
  receipt_number: string;
  total_kobo: number;
  change_kobo: number;
}

// ---------------------------------------------------------------------------
// Outbox storage
// ---------------------------------------------------------------------------

export type OutboxStatus = 'pending' | 'syncing' | 'acked' | 'dead';

export interface OutboxEntry {
  /** Same UUID as payload.id. */
  id: string;
  kind: 'process_pos_sale';
  payload: PosSalePayload;
  status: OutboxStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  /** Epoch ms; entry is due when status='pending' and this is <= now. */
  nextAttemptAt: number;
  lastError: string | null;
  ackedAt: number | null;
  serverResult: ProcessPosSaleResult | null;
}

class PosOutboxDB extends Dexie {
  outbox!: Table<OutboxEntry, string>;

  constructor() {
    super('PosOutboxDB');
    this.version(1).stores({
      outbox: 'id, status, createdAt, nextAttemptAt, [status+nextAttemptAt]',
    });
  }
}

export const outboxDb = new PosOutboxDB();

/** UUID for sale ids / idempotency keys. */
export function newPosUuid(): string {
  return crypto.randomUUID();
}

function assertKobo(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`outbox: ${field} must be a non-negative integer (kobo), got ${value}`);
  }
}

function validatePayload(payload: PosSalePayload): void {
  if (!payload.id || !payload.idempotency_key) {
    throw new Error('outbox: payload.id and payload.idempotency_key are required');
  }
  if (!payload.business_id || !payload.branch_id || !payload.receipt_number) {
    throw new Error('outbox: business_id, branch_id and receipt_number are required');
  }
  if (!payload.items?.length) throw new Error('outbox: sale needs at least one item');
  if (!payload.payments?.length) throw new Error('outbox: sale needs at least one payment');
  assertKobo(payload.expected_total_kobo, 'expected_total_kobo');
  for (const item of payload.items) {
    if (!(item.quantity > 0)) throw new Error('outbox: item quantity must be > 0');
    assertKobo(item.unit_price_kobo, 'unit_price_kobo');
    assertKobo(item.cost_price_kobo, 'cost_price_kobo');
    assertKobo(item.discount_kobo, 'discount_kobo');
    assertKobo(item.tax_kobo, 'tax_kobo');
  }
  for (const payment of payload.payments) {
    assertKobo(payment.amount_kobo, 'amount_kobo');
    if (payment.amount_kobo === 0) throw new Error('outbox: payment amount_kobo must be > 0');
  }
}

/**
 * Persist a sale for sync. Idempotent locally too: re-enqueueing the
 * identical payload returns the existing entry; a *different* payload
 * under the same id throws, because sending it would trip the server's
 * idempotency-conflict guard.
 */
export async function enqueueSale(payload: PosSalePayload): Promise<OutboxEntry> {
  validatePayload(payload);
  const now = Date.now();
  return outboxDb.transaction('rw', outboxDb.outbox, async () => {
    const existing = await outboxDb.outbox.get(payload.id);
    if (existing) {
      if (JSON.stringify(existing.payload) !== JSON.stringify(payload)) {
        throw new Error(
          `outbox: sale ${payload.id} already enqueued with a different payload; ` +
            'payloads are immutable once enqueued',
        );
      }
      return existing;
    }
    const entry: OutboxEntry = {
      id: payload.id,
      kind: 'process_pos_sale',
      payload,
      status: 'pending',
      attempts: 0,
      createdAt: now,
      updatedAt: now,
      nextAttemptAt: now,
      lastError: null,
      ackedAt: null,
      serverResult: null,
    };
    await outboxDb.outbox.add(entry);
    return entry;
  });
}

/** Entries due for a sync attempt now, oldest first (FIFO: stock order). */
export async function pending(limit = 50, now = Date.now()): Promise<OutboxEntry[]> {
  await reclaimStaleSyncing(now);
  const due = await outboxDb.outbox
    .where('[status+nextAttemptAt]')
    .between(['pending', 0], ['pending', now], true, true)
    .toArray();
  return due.sort((a, b) => a.createdAt - b.createdAt).slice(0, limit);
}

/** All un-acked entries (pending + syncing + dead), oldest first. */
export async function listUnacked(): Promise<OutboxEntry[]> {
  const rows = await outboxDb.outbox.where('status').notEqual('acked').toArray();
  return rows.sort((a, b) => a.createdAt - b.createdAt);
}

export async function ack(id: string, result: ProcessPosSaleResult): Promise<void> {
  const now = Date.now();
  await outboxDb.outbox.update(id, {
    status: 'acked',
    ackedAt: now,
    updatedAt: now,
    lastError: null,
    serverResult: result,
  });
}

/** Drop acked entries older than the cutoff (default 30 days). */
export async function pruneAcked(olderThanMs = 30 * 24 * 60 * 60 * 1000): Promise<number> {
  const cutoff = Date.now() - olderThanMs;
  return outboxDb.outbox
    .where('status')
    .equals('acked')
    .and((entry) => (entry.ackedAt ?? 0) < cutoff)
    .delete();
}

/**
 * A tab that died mid-sync leaves entries in 'syncing'. After 5 minutes
 * they are safe to retry: if the original request did land, the RPC
 * acks the retry as 'duplicate'.
 */
async function reclaimStaleSyncing(now: number): Promise<void> {
  const staleBefore = now - 5 * 60 * 1000;
  await outboxDb.outbox
    .where('status')
    .equals('syncing')
    .and((entry) => entry.updatedAt < staleBefore)
    .modify({ status: 'pending', nextAttemptAt: now, updatedAt: now });
}

// ---------------------------------------------------------------------------
// Retry policy
// ---------------------------------------------------------------------------

export const OUTBOX_BACKOFF = {
  baseMs: 2_000,
  maxMs: 5 * 60 * 1000,
  /** After this many retryable failures an entry goes 'dead' for review. */
  maxAttempts: 20,
} as const;

/** Exponential backoff with full jitter. Pure, so it is unit-testable. */
export function computeBackoffMs(
  attempt: number,
  random: () => number = Math.random,
): number {
  const ceiling = Math.min(
    OUTBOX_BACKOFF.maxMs,
    OUTBOX_BACKOFF.baseMs * 2 ** Math.max(0, attempt - 1),
  );
  return Math.floor(random() * ceiling);
}

type ErrorClass = 'retry' | 'dead' | 'pause';

interface RpcErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

/**
 * Decide what a failed RPC means:
 *  - 'pause': auth problem; stop the whole run without burning attempts,
 *    the cashier needs to sign in again. Entries stay pending.
 *  - 'dead':  the server understood and rejected this exact payload
 *    (validation, total mismatch, idempotency conflict). Retrying the
 *    identical bytes can never succeed; keep it for human review.
 *  - 'retry': network/5xx/unknown; back off and try again.
 */
export function classifySyncError(error: RpcErrorLike): ErrorClass {
  const message = `${error.code ?? ''} ${error.message ?? ''}`.toLowerCase();
  if (
    message.includes('pos_unauthorized') ||
    message.includes('42501') ||
    message.includes('jwt') ||
    message.includes('not authenticated') ||
    message.includes('invalid api key')
  ) {
    return 'pause';
  }
  if (
    message.includes('pos_validation') ||
    message.includes('pos_total_mismatch') ||
    message.includes('pos_idempotency_conflict') ||
    message.includes('22023') ||
    message.includes('23505') ||
    message.includes('23503') ||
    message.includes('23514')
  ) {
    return 'dead';
  }
  return 'retry';
}

// ---------------------------------------------------------------------------
// Sync worker
// ---------------------------------------------------------------------------

export interface SyncOutboxResult {
  /** Why nothing was attempted, when applicable. */
  skipped: 'not_configured' | 'no_session' | 'already_running' | null;
  attempted: number;
  acked: number;
  retried: number;
  dead: number;
  paused: boolean;
}

export interface SyncOutboxOptions {
  batchSize?: number;
  onEntry?: (entry: OutboxEntry, outcome: 'acked' | 'retry' | 'dead') => void;
}

let syncInFlight: Promise<SyncOutboxResult> | null = null;

/**
 * Send due entries to process_pos_sale, oldest first, one at a time.
 * Uses supabase.rpc (PostgREST) rather than raw fetch so auth headers
 * and token refresh are handled by the client. Safe to call often:
 * concurrent calls collapse into the run already in flight, and the
 * RPC itself is idempotent across tabs/devices.
 */
export function syncOutbox(options: SyncOutboxOptions = {}): Promise<SyncOutboxResult> {
  if (syncInFlight) {
    return syncInFlight.then((result) => ({ ...result, skipped: 'already_running' as const }));
  }
  syncInFlight = runSync(options).finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function runSync(options: SyncOutboxOptions): Promise<SyncOutboxResult> {
  const result: SyncOutboxResult = {
    skipped: null,
    attempted: 0,
    acked: 0,
    retried: 0,
    dead: 0,
    paused: false,
  };

  if (!supabase) return { ...result, skipped: 'not_configured' };

  const { data: sessionData } = await supabase.auth.getSession();
  // Signed out / expired session: pause quietly. Entries stay pending
  // with attempts untouched and flush after the next sign-in.
  if (syncGateDecision({ configured: true, hasSession: Boolean(sessionData.session) }) !== 'sync') {
    return { ...result, skipped: 'no_session' };
  }

  const entries = await pending(options.batchSize ?? 50);

  for (const entry of entries) {
    // Claim the entry. The transaction keeps two tabs from sending the
    // same entry at once (the RPC would dedupe anyway).
    const claimed = await outboxDb.transaction('rw', outboxDb.outbox, async () => {
      const current = await outboxDb.outbox.get(entry.id);
      if (!current || current.status !== 'pending') return false;
      await outboxDb.outbox.update(entry.id, {
        status: 'syncing',
        updatedAt: Date.now(),
      });
      return true;
    });
    if (!claimed) continue;

    result.attempted += 1;
    const { data, error } = await supabase.rpc('process_pos_sale', {
      // Untyped client: the payload contract is PosSalePayload above.
      p_payload: entry.payload as unknown as Record<string, unknown>,
    });

    if (!error && data) {
      await ack(entry.id, data as ProcessPosSaleResult);
      result.acked += 1;
      options.onEntry?.(entry, 'acked');
      continue;
    }

    const rpcError: RpcErrorLike = error ?? { message: 'empty RPC response' };
    const errorText = [rpcError.code, rpcError.message, rpcError.details]
      .filter(Boolean)
      .join(' ');
    const errorClass = classifySyncError(rpcError);
    const now = Date.now();

    if (errorClass === 'pause') {
      // Do not burn an attempt; wait for sign-in, then a later run
      // picks this and everything behind it up again.
      await outboxDb.outbox.update(entry.id, {
        status: 'pending',
        nextAttemptAt: now + OUTBOX_BACKOFF.baseMs,
        updatedAt: now,
        lastError: errorText,
      });
      result.paused = true;
      break;
    }

    const attempts = entry.attempts + 1;
    if (errorClass === 'dead' || attempts >= OUTBOX_BACKOFF.maxAttempts) {
      await outboxDb.outbox.update(entry.id, {
        status: 'dead',
        attempts,
        updatedAt: now,
        lastError: errorText,
      });
      result.dead += 1;
      options.onEntry?.(entry, 'dead');
    } else {
      await outboxDb.outbox.update(entry.id, {
        status: 'pending',
        attempts,
        nextAttemptAt: now + computeBackoffMs(attempts),
        updatedAt: now,
        lastError: errorText,
      });
      result.retried += 1;
      options.onEntry?.(entry, 'retry');
    }
  }

  return result;
}

/**
 * Background worker: sync on start, on reconnect, on an interval, and
 * immediately after Supabase sign-in / token refresh / session restore
 * (so sales queued while signed out flush as soon as the cashier signs
 * in). Returns a stop function. syncOutbox itself no-ops when
 * unconfigured or signed out, so this is safe to start at app boot,
 * before any sign-in.
 */
export function startOutboxSyncWorker(
  options: SyncOutboxOptions & { intervalMs?: number } = {},
): () => void {
  const kick = () => {
    void syncOutbox(options);
  };
  kick();
  const timer = setInterval(kick, options.intervalMs ?? 30_000);
  if (typeof window !== 'undefined') {
    window.addEventListener('online', kick);
  }
  const authSubscription = supabase?.auth.onAuthStateChange((event, session) => {
    if (shouldFlushOutboxOnAuthEvent(event, Boolean(session))) kick();
  }).data.subscription;
  return () => {
    clearInterval(timer);
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', kick);
    }
    authSubscription?.unsubscribe();
  };
}
