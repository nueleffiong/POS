# Supabase migration — POS single source of truth

Status: **Phase 0 applied and merged; Phase 1 checkout wiring + Phase 2
Supabase sign-in built (PR #2). Bootstrap is the remaining gate.**
Fresh project **paysync-pos** (ref `ucdgaydcehssmzvrbszx`, eu-west-1)
created 21 Dec 2026 and this migration run successfully there (11 tables
+ `process_pos_sale` verified). PR #1 merged to main (`973d182`).
`@supabase/supabase-js` is installed (lockfile updated in Phase 0).
Checkout now enqueues to the outbox and the sync worker starts at app
boot — but both stay dormant until the bootstrap below is done and the
env vars are set, so live behaviour is unchanged until then.

## What was added

| File | Purpose |
|---|---|
| `supabase/migrations/20261221134029_pos_single_source.sql` | Tables, RLS, `process_pos_sale` RPC |
| `src/lib/supabaseClient.ts` | Browser client from `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`; exports `null` when unconfigured |
| `src/lib/outbox.ts` | Dexie durable outbox: `enqueueSale`, `pending`, `ack`, backoff, `syncOutbox`, `startOutboxSyncWorker` |
| `package.json` | `@supabase/supabase-js: ^2.0.0` declared (**not installed** — no lockfile change) |

Phase 1 wiring (branch `feat/checkout-outbox-wiring`):

| File | Purpose |
|---|---|
| `src/lib/posSalePayload.ts` | Pure Order → `PosSalePayload` mapper + bootstrap mapping config; unit-tested (`posSalePayload.test.ts`) |
| `src/context/PaySyncContext.tsx` | `completeCheckout` enqueues before the receipt opens; legacy offline order queue bypassed only for sales the outbox accepted |
| `src/main.tsx` | `startOutboxSyncWorker()` at boot (no-ops unconfigured / no session) |
| `.env.example` | Supabase URL + anon-key placeholder + bootstrap UUID vars |

Phase 2 sign-in + bootstrap readiness (same branch):

| File | Purpose |
|---|---|
| `src/components/SupabaseSyncCard.tsx` | Email+password Supabase sign-in/out + queued count + Sync now, mounted in the Offline Sync modal. Separate from Firebase app sign-in, which is unchanged |
| `src/lib/supabaseAuth.ts` | Pure sync-gating + plain-language auth errors; unit-tested (`supabaseAuth.test.ts`) |
| `src/lib/outbox.ts` | Worker also flushes on `SIGNED_IN` / `TOKEN_REFRESHED` / `INITIAL_SESSION`; signed-out runs pause quietly, queue kept |
| `supabase/bootstrap.sql` | Idempotent business + branch + owner-membership seed; prints the env UUIDs |

**Dormant until bootstrap.** The app's business/branch/product/customer/
shift/cashier ids are Firestore-era strings, not Supabase UUIDs, and
paysync-pos has no business/branch/membership/product rows yet.
Enqueueing is therefore gated on `VITE_SUPABASE_BUSINESS_ID` /
`VITE_SUPABASE_BRANCH_ID` holding the UUIDs created at bootstrap; until
then checkout behaves exactly as before (Firestore + legacy offline
queue). Optional ids pass through only when already UUIDs, else null —
item snapshots land, but Supabase stock/customer-spend linkage waits for
catalogue/customer sync. Cashier defaults to the signed-in Supabase user
server-side, so a Supabase Auth session + membership are also required
before anything syncs (the worker pauses on auth errors, sales stay
queued).

Sales the RPC cannot represent exactly are **not enqueued** (existing
paths still record them): part-payment/credit with balance due (RPC
requires full cover; no credit model yet), gift-card liability sales,
unsettled split legs, and any order whose recomputed total disagrees
with the amount charged. Gift-card redemption and store credit map to
`other` payment legs (`provider: gift_card` / `store_credit`). The Order
model stores no cash-tendered/change, so the main payment leg is the
exact amount charged. Bulk/carton lines send carton quantity × bulk
price (stock linkage is null-product until catalogue sync; revisit then).

## What existed before (inspected, now superseded)

- `schema.sql` — a `sales`/`catalog` pair with TEXT ids, `NUMERIC` naira,
  items as JSONB, no RLS, and stock silently clamped at zero
  (`GREATEST(0, stock_qty - qty)`), which destroys oversell evidence.
- `src/db/enterprise_schema.sql` + Drizzle tables in `src/db/schema.ts` —
  `organizations` / `invoices` / `invoice_line_items` / `payment_legs`
  naming, `NUMERIC` money, no membership/RLS model.
- `supabase/migrations/20261123_mbite_*.sql` — PSP vault / virtual-account
  migrations. They reference a `public.profiles` table that no migration
  in this repo creates; that dependency is pre-existing and untouched.
- `src/db/offlineDb.ts` — Dexie cache (`PaySyncOfflineDB`) with an offline
  order queue. The new outbox is a **separate** Dexie database
  (`PosOutboxDB`) so it needs no version bump there; the old queue should
  be retired once checkout writes to the outbox instead.

⚠️ **Collision warning:** if the legacy `schema.sql` / enterprise tables
were ever applied to the target database, tables named `branches`,
`products`, `customers`, `sales` already exist with different columns.
This migration uses `CREATE TABLE IF NOT EXISTS`, so it would skip those
tables and then fail on indexes/policies referencing new columns. That
loud failure is intentional. Stop, decide fresh-project vs data
migration, and reconcile — do not hand-edit around it.

## Design decisions

- **UUIDs everywhere.** Sale `id` and `idempotency_key` are generated on
  the device at checkout; that is what makes offline retry safe.
- **Money is integer kobo** (`BIGINT`, `*_kobo`; 100 kobo = ₦1). No
  float/`NUMERIC` naira anywhere. Tax rate is integer basis points
  (`tax_rate_bps`, 750 = 7.5%). Quantities are `NUMERIC(14,3)` for
  weighed goods.
- **Tables:** `businesses`, `branches`, `memberships`, `products`,
  `branch_stock`, `customers`, `shifts`, `sales`, `sale_items`,
  `payments`, `stock_movements`. Composite foreign keys
  (`branch_id, business_id` → `branches(id, business_id)`, etc.) make it
  structurally impossible for a child row to point across businesses.
- **Stock may go negative.** An offline sale already happened; negative
  `branch_stock` is a reportable condition, not something to clamp away.
  `stock_movements` is the append-only ledger behind the quantity.
- **Snapshots on `sale_items`** (name, sku, prices) so history survives
  catalogue edits/deletes; `product_id` is nullable for custom lines.

## RLS model

RLS is enabled on every table; `anon` gets nothing.

- Membership roles: `owner`, `admin`, `manager`, `cashier`,
  `stock_keeper`, `viewer`. A membership with `branch_id = NULL` covers
  all branches; otherwise it is branch-scoped.
- Members read their business; branch-scoped members only their branch.
- Catalogue/stock writes: owner/admin/manager/stock_keeper.
  Customers: cashier-and-up create/update. Shifts: own shift, or
  manager-and-up. Memberships: owner/admin only (plus one bootstrap
  rule — the creator of a member-less business may insert their own
  `owner` row, so first setup needs no service-role key in the client).
- `sales`, `sale_items`, `payments`, `stock_movements` are
  **read-only for authenticated users**. The only write path is the
  `process_pos_sale` RPC (`SECURITY DEFINER`) or `service_role`. No
  client can insert a sale that skips stock/payment, or edit history.
- Helper functions `pos_is_member` / `pos_can_access_branch` /
  `pos_has_role` are `SECURITY DEFINER` (avoids policy recursion on
  `memberships`) and only ever answer about `auth.uid()`.

## `process_pos_sale(p_payload jsonb) → jsonb`

One call applies one completed sale atomically: sale + items + payments
+ stock decrement + stock movements + customer spend. All or nothing.

- **Idempotent:** same `id`/`idempotency_key` + identical payload →
  `{"status":"duplicate", …}` with no double stock decrement (including
  the concurrent-retry race). Same id/key + *different* payload →
  `pos_idempotency_conflict`. **Never mutate a payload after enqueue.**
- **Totals recomputed server-side** from items
  (`line_total = round(qty × unit_price_kobo) − discount + tax`).
  `expected_total_kobo` mismatch → `pos_total_mismatch`, sale rejected
  rather than silently repriced.
- Payments must fully cover the total with `paid`/`verified` legs only;
  a pending transfer does not complete a sale. `amount_kobo` is amount
  tendered, so cash overpay lands in `sales.change_kobo`.
- Caller must be a selling member (owner/admin/manager/cashier) of the
  branch; `cashier_id` must be the signed-in user unless manager-and-up.
  `service_role` may call it (server-side reconciliation).
- Error prefixes are stable for the client: `pos_validation`,
  `pos_total_mismatch`, `pos_idempotency_conflict`, `pos_unauthorized`.

Payload contract (all money integer kobo) — the TypeScript mirror is
`PosSalePayload` in `src/lib/outbox.ts`:

```json
{
  "id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "idempotency_key": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  "business_id": "<business uuid>",
  "branch_id": "<branch uuid>",
  "customer_id": null,
  "shift_id": null,
  "cashier_id": null,
  "receipt_number": "RCPT-0001",
  "currency": "NGN",
  "client_created_at": "2026-12-21T13:40:00Z",
  "expected_total_kobo": 107500,
  "items": [{
    "product_id": "<product uuid or null>",
    "product_name": "Coke 50cl",
    "sku": "BEV-001",
    "quantity": 2,
    "unit_price_kobo": 50000,
    "cost_price_kobo": 30000,
    "discount_kobo": 0,
    "tax_kobo": 7500
  }],
  "payments": [{
    "method": "cash",
    "provider": null,
    "amount_kobo": 110000,
    "status": "paid",
    "reference": null,
    "sender_name": null,
    "sender_bank": null,
    "paid_at": null
  }]
}
```

Returns `{"status":"created"|"duplicate","sale_id":…,"receipt_number":…,
"total_kobo":…,"change_kobo":…}`.

## Outbox flow (`src/lib/outbox.ts`)

1. Checkout builds the payload (UUIDs via `newPosUuid()`), then
   `await enqueueSale(payload)` **before** printing the receipt.
   Re-enqueueing the identical payload is a no-op; a different payload
   under the same id throws.
2. `syncOutbox()` sends due entries oldest-first (FIFO keeps stock
   movements in sale order) via `supabase.rpc('process_pos_sale', …)` —
   PostgREST through the client, so auth headers/token refresh are
   handled, instead of raw `fetch`. Entries are claimed in a Dexie
   transaction so two tabs don't send the same entry concurrently
   (the RPC would dedupe anyway).
3. Outcomes: ack on `created`/`duplicate`; exponential backoff with full
   jitter (2s base, 5min cap, 20 attempts) on network/unknown errors;
   `dead` (kept for human review, never auto-deleted) on validation /
   total-mismatch / idempotency-conflict; whole run pauses without
   burning attempts on auth errors (`pos_unauthorized`, JWT) — cashier
   signs in again and the queue drains.
4. `startOutboxSyncWorker()` syncs on start, on `online`, and every
   30s; returns a stop function. Entries stuck in `syncing` >5min
   (tab died mid-sync) are reclaimed automatically.
5. Unconfigured Supabase or no session → sync is a no-op
   (`skipped: 'not_configured' | 'no_session'`); sales stay queued with
   attempts untouched. Sign-in, token refresh, or a restored session
   flushes the queue immediately; sign-out/expiry just pauses it.

## Configuration

`.env.local` (git-ignored, never commit real values):

```bash
VITE_SUPABASE_URL=https://ucdgaydcehssmzvrbszx.supabase.co
VITE_SUPABASE_ANON_KEY=<anon/publishable key>
VITE_SUPABASE_BUSINESS_ID=<businesses.id uuid from bootstrap>
VITE_SUPABASE_BRANCH_ID=<branches.id uuid from bootstrap>
```

Only the anon/publishable key goes in the browser — RLS is what protects
the data. **Never** put the service-role key in a `VITE_*` variable:
Vite inlines it into the shipped bundle and it bypasses RLS.

## Apply steps

Done 21 Dec 2026: dependency installed, fresh project paysync-pos
created, migration applied and verified, checkout wired (Phase 1),
Supabase sign-in built (Phase 2, PR #2). Remaining — the bootstrap
sequence, in order:

1. **Create the owner Auth user.** Supabase dashboard → paysync-pos →
   Authentication → Users → Add user: owner email + password, tick
   **Auto Confirm User**. (No sign-up in the app by design.)
2. **Run `supabase/bootstrap.sql`** in the SQL Editor (runs as
   `postgres`, bypasses RLS). Edit the variables at the top first —
   owner email, business name/slug, branch name/code — and the slug in
   the final SELECT. It creates/reuses the business, branch and owner
   membership (`branch_id NULL` = all branches) and prints
   `business_id` / `branch_id`. Safe to re-run.
3. **Set env** in `.env.local` / host env and rebuild/redeploy:
   `VITE_SUPABASE_URL=https://ucdgaydcehssmzvrbszx.supabase.co`,
   `VITE_SUPABASE_ANON_KEY` (Project Settings → API Keys →
   publishable/anon key), `VITE_SUPABASE_BUSINESS_ID` and
   `VITE_SUPABASE_BRANCH_ID` from step 2. Checkout now enqueues.
4. **Sign in in the app**: Offline Sync modal → Supabase Sales Sync →
   owner email + password. Queued sales flush on sign-in.
5. **Prove it**: make one real test sale, then in the SQL Editor check
   it landed — `select receipt_number, total_kobo, status, created_at
   from public.sales order by created_at desc limit 5;` — and the
   card's queue count returns to clear.
6. Later: staff memberships, catalogue/customer sync so product/
   customer ids become Supabase UUIDs and stock/customer-spend linkage
   switches on; opening `branch_stock` + `stock_movements`
   (`movement_type='opening'`); then retire the legacy offline order
   queue and `schema.sql` / `enterprise_schema.sql`.

## Verification (after applying, before trusting it)

```sql
-- RLS on everywhere, no anon grants:
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r'
order by relname;

-- Call process_pos_sale twice with the identical payload (as the
-- cashier): first {"status":"created"}, second {"status":"duplicate"},
-- and branch_stock decremented exactly once:
select quantity from public.branch_stock
where branch_id = '<branch uuid>' and product_id = '<product uuid>';
select count(*) from public.stock_movements where sale_id = '<sale uuid>';

-- Cross-tenant check: as a member of business A, this returns 0 rows
-- for business B's sales.
select count(*) from public.sales where business_id = '<other business uuid>';
```

Also verify in the app: sale made offline → queued in outbox → reconnect
→ acked once; kill the tab mid-sync → entry reclaimed and acked as
`duplicate`, stock still decremented once.

## Rollback / limits

- Before any real sales: dropping the eleven tables + four helper
  functions + RPC fully reverses this migration. After real sales, do
  not drop — export first; `sales`/`stock_movements` are financial
  history.
- Not in scope yet: void/refund RPC (status columns exist), stock
  adjustment/transfer RPCs (direct writes are policy-gated to stock
  roles for now), catalogue/customer sync down to the device, Firebase
  Auth → Supabase Auth migration, retiring `schema.sql` /
  `enterprise_schema.sql` / the old offline queue.
