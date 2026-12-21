-- ============================================================================
-- POS SINGLE SOURCE OF TRUTH (Supabase / PostgreSQL)
-- Migration: 20261221134029_pos_single_source.sql
--
-- Status: foundation only. Not applied by this change; see
-- SUPABASE_MIGRATION.md for apply order, bootstrap and verification.
--
-- Supersedes, for new deployments:
--   * schema.sql              (TEXT ids, NUMERIC naira, JSONB items,
--                              no RLS, stock silently clamped at zero)
--   * src/db/enterprise_schema.sql and the Drizzle tables in
--     src/db/schema.ts        (organizations/invoices/payment_legs naming,
--                              NUMERIC money)
-- Do NOT apply this on top of a database where those legacy tables
-- (branches / products / customers / sales with different columns) already
-- exist without reconciling first: CREATE TABLE IF NOT EXISTS would skip
-- the table and the indexes/policies below would then fail loudly on the
-- missing columns. That failure is intentional -- stop and reconcile,
-- do not hand-edit around it.
--
-- Invariants:
--   1. Every id is a UUID. Sale ids are client-generated, which is what
--      makes offline checkout + retry safe (see process_pos_sale).
--   2. Money is integer kobo (BIGINT, *_kobo). No float/numeric naira
--      anywhere in this schema. 100 kobo = 1 naira.
--   3. Quantities are NUMERIC(14,3) so weighed/measured goods work.
--   4. RLS is on for every table. anon gets nothing. Authenticated users
--      only see businesses/branches they are members of.
--   5. sales / sale_items / payments / stock_movements are append-only
--      for authenticated users: SELECT via RLS, writes only through the
--      SECURITY DEFINER process_pos_sale RPC (or service_role). There is
--      deliberately no direct INSERT/UPDATE/DELETE policy on them.
--   6. Stock may go negative. An offline sale that already happened is a
--      fact; clamping at zero (legacy schema.sql) destroys the evidence
--      needed to investigate shrinkage/oversell. Negative branch_stock
--      is a reportable condition, not an error.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. businesses (tenant root)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.businesses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (btrim(name) <> ''),
  slug        TEXT UNIQUE CHECK (slug IS NULL OR slug ~ '^[a-z0-9][a-z0-9-]*$'),
  currency    CHAR(3) NOT NULL DEFAULT 'NGN',
  country_code CHAR(3) NOT NULL DEFAULT 'NGA',
  timezone    TEXT NOT NULL DEFAULT 'Africa/Lagos',
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_by  UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. branches
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id           UUID NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  name                  TEXT NOT NULL CHECK (btrim(name) <> ''),
  code                  TEXT NOT NULL CHECK (btrim(code) <> ''),
  address               TEXT,
  phone                 TEXT,
  whatsapp_alert_number TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, code),
  -- Target for composite FKs: a child row can never point at a branch
  -- belonging to a different business.
  UNIQUE (id, business_id)
);

-- ----------------------------------------------------------------------------
-- 3. memberships (who may act for a business, optionally scoped to a branch)
--    branch_id NULL = all branches of the business.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.memberships (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  branch_id   UUID,
  user_id     UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN
                ('owner', 'admin', 'manager', 'cashier', 'stock_keeper', 'viewer')),
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id, business_id)
    REFERENCES public.branches (id, business_id) ON DELETE CASCADE
);

-- One membership per user per business per branch scope. COALESCE because
-- NULL branch_id (all branches) must still collide with itself.
CREATE UNIQUE INDEX IF NOT EXISTS memberships_unique_scope
  ON public.memberships
     (business_id, user_id,
      COALESCE(branch_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE INDEX IF NOT EXISTS memberships_user_idx
  ON public.memberships (user_id) WHERE is_active;

-- ----------------------------------------------------------------------------
-- 4. products (business-level catalogue; stock lives in branch_stock)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id         UUID NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  sku                 TEXT,
  barcode             TEXT,
  name                TEXT NOT NULL CHECK (btrim(name) <> ''),
  category            TEXT,
  brand               TEXT,
  unit                TEXT NOT NULL DEFAULT 'pcs',
  cost_price_kobo     BIGINT NOT NULL DEFAULT 0 CHECK (cost_price_kobo >= 0),
  selling_price_kobo  BIGINT NOT NULL DEFAULT 0 CHECK (selling_price_kobo >= 0),
  -- Basis points: 750 = 7.50% VAT. Integer, like money.
  tax_rate_bps        INTEGER NOT NULL DEFAULT 0
                        CHECK (tax_rate_bps BETWEEN 0 AND 10000),
  track_stock         BOOLEAN NOT NULL DEFAULT TRUE,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, business_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS products_business_sku_uidx
  ON public.products (business_id, sku) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS products_business_barcode_uidx
  ON public.products (business_id, barcode) WHERE barcode IS NOT NULL;
CREATE INDEX IF NOT EXISTS products_business_name_idx
  ON public.products (business_id, name);

-- ----------------------------------------------------------------------------
-- 5. branch_stock (one row per product per branch)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branch_stock (
  business_id   UUID NOT NULL,
  branch_id     UUID NOT NULL,
  product_id    UUID NOT NULL,
  quantity      NUMERIC(14, 3) NOT NULL DEFAULT 0,  -- may go negative, see header
  reorder_level NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (branch_id, product_id),
  FOREIGN KEY (branch_id, business_id)
    REFERENCES public.branches (id, business_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id, business_id)
    REFERENCES public.products (id, business_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS branch_stock_business_idx
  ON public.branch_stock (business_id, branch_id);

-- ----------------------------------------------------------------------------
-- 6. customers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id         UUID NOT NULL REFERENCES public.businesses (id) ON DELETE CASCADE,
  full_name           TEXT NOT NULL CHECK (btrim(full_name) <> ''),
  phone               TEXT,
  email               TEXT,
  address             TEXT,
  loyalty_points      INTEGER NOT NULL DEFAULT 0,
  total_spend_kobo    BIGINT NOT NULL DEFAULT 0 CHECK (total_spend_kobo >= 0),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, business_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS customers_business_phone_uidx
  ON public.customers (business_id, phone) WHERE phone IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 7. shifts
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shifts (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id                 UUID NOT NULL,
  branch_id                   UUID NOT NULL,
  cashier_id                  UUID NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  terminal_id                 TEXT,
  status                      TEXT NOT NULL DEFAULT 'open'
                                CHECK (status IN ('open', 'closed')),
  opened_at                   TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at                   TIMESTAMPTZ,
  opening_float_kobo          BIGINT NOT NULL DEFAULT 0 CHECK (opening_float_kobo >= 0),
  closing_cash_counted_kobo   BIGINT CHECK (closing_cash_counted_kobo >= 0),
  expected_cash_kobo          BIGINT CHECK (expected_cash_kobo >= 0),
  notes                       TEXT,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (closed_at IS NULL OR closed_at >= opened_at),
  CHECK (status = 'open' OR closed_at IS NOT NULL),
  UNIQUE (id, business_id, branch_id),
  FOREIGN KEY (branch_id, business_id)
    REFERENCES public.branches (id, business_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS shifts_branch_opened_idx
  ON public.shifts (branch_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS shifts_cashier_open_idx
  ON public.shifts (cashier_id) WHERE status = 'open';

-- ----------------------------------------------------------------------------
-- 8. sales (id + idempotency_key are client-generated; see process_pos_sale)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sales (
  id                UUID PRIMARY KEY,
  business_id       UUID NOT NULL,
  branch_id         UUID NOT NULL,
  customer_id       UUID,
  shift_id          UUID,
  cashier_id        UUID NOT NULL REFERENCES auth.users (id) ON DELETE RESTRICT,
  receipt_number    TEXT NOT NULL CHECK (btrim(receipt_number) <> ''),
  idempotency_key   TEXT NOT NULL CHECK (btrim(idempotency_key) <> ''),
  -- sha256 of the canonical jsonb payload. Same key + same hash = safe
  -- retry; same key + different hash = conflict, never silently merged.
  payload_hash      TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'completed'
                      CHECK (status IN ('completed', 'voided', 'refunded')),
  currency          CHAR(3) NOT NULL DEFAULT 'NGN',
  subtotal_kobo     BIGINT NOT NULL CHECK (subtotal_kobo >= 0),
  discount_kobo     BIGINT NOT NULL DEFAULT 0 CHECK (discount_kobo >= 0),
  tax_kobo          BIGINT NOT NULL DEFAULT 0 CHECK (tax_kobo >= 0),
  total_kobo        BIGINT NOT NULL CHECK (total_kobo >= 0),
  amount_tendered_kobo BIGINT NOT NULL DEFAULT 0 CHECK (amount_tendered_kobo >= 0),
  change_kobo       BIGINT NOT NULL DEFAULT 0 CHECK (change_kobo >= 0),
  client_created_at TIMESTAMPTZ NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  voided_at         TIMESTAMPTZ,
  voided_by         UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  void_reason       TEXT,
  CHECK (discount_kobo <= subtotal_kobo),
  CHECK (total_kobo = subtotal_kobo - discount_kobo + tax_kobo),
  CHECK (amount_tendered_kobo >= total_kobo),
  CHECK (change_kobo = amount_tendered_kobo - total_kobo),
  UNIQUE (id, business_id),
  UNIQUE (business_id, idempotency_key),
  UNIQUE (business_id, receipt_number),
  FOREIGN KEY (branch_id, business_id)
    REFERENCES public.branches (id, business_id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id, business_id)
    REFERENCES public.customers (id, business_id) ON DELETE SET NULL,
  FOREIGN KEY (shift_id, business_id, branch_id)
    REFERENCES public.shifts (id, business_id, branch_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS sales_branch_created_idx
  ON public.sales (branch_id, client_created_at DESC);
CREATE INDEX IF NOT EXISTS sales_business_created_idx
  ON public.sales (business_id, client_created_at DESC);
CREATE INDEX IF NOT EXISTS sales_cashier_created_idx
  ON public.sales (cashier_id, client_created_at DESC);
CREATE INDEX IF NOT EXISTS sales_customer_idx
  ON public.sales (customer_id) WHERE customer_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 9. sale_items (name/sku/price snapshots: history must survive catalogue
--    edits and product deletion, hence product_id is nullable)
--    line_total_kobo = round(quantity * unit_price_kobo)
--                      - discount_kobo + tax_kobo
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sale_items (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id          UUID NOT NULL,
  business_id      UUID NOT NULL,
  product_id       UUID,
  product_name     TEXT NOT NULL CHECK (btrim(product_name) <> ''),
  sku              TEXT,
  quantity         NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit_price_kobo  BIGINT NOT NULL CHECK (unit_price_kobo >= 0),
  cost_price_kobo  BIGINT NOT NULL DEFAULT 0 CHECK (cost_price_kobo >= 0),
  discount_kobo    BIGINT NOT NULL DEFAULT 0 CHECK (discount_kobo >= 0),
  tax_kobo         BIGINT NOT NULL DEFAULT 0 CHECK (tax_kobo >= 0),
  line_total_kobo  BIGINT NOT NULL CHECK (line_total_kobo >= 0),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (line_total_kobo =
         round(quantity * unit_price_kobo)::bigint - discount_kobo + tax_kobo),
  FOREIGN KEY (sale_id, business_id)
    REFERENCES public.sales (id, business_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id, business_id)
    REFERENCES public.products (id, business_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS sale_items_sale_idx ON public.sale_items (sale_id);
CREATE INDEX IF NOT EXISTS sale_items_product_idx
  ON public.sale_items (product_id) WHERE product_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 10. payments (one row per tender leg; split payment = several rows)
--     amount_kobo is amount tendered on that leg, so cash overpay shows
--     up here and sales.change_kobo is the difference.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id      UUID NOT NULL,
  business_id  UUID NOT NULL,
  method       TEXT NOT NULL CHECK (method IN (
                 'cash', 'bank_transfer', 'moniepoint_pos', 'opay_pos',
                 'squad_pos', 'squad_transfer', 'nibss_transfer',
                 'mpesa_stk', 'airtel_money', 'pesalink', 'mtn_momo',
                 'telecel_cash', 'ghipss_instant', 'stripe_card',
                 'wire_ach', 'card', 'other')),
  provider     TEXT,
  amount_kobo  BIGINT NOT NULL CHECK (amount_kobo > 0),
  status       TEXT NOT NULL DEFAULT 'paid'
                 CHECK (status IN ('pending', 'verified', 'paid', 'failed', 'refunded')),
  reference    TEXT,
  sender_name  TEXT,
  sender_bank  TEXT,
  paid_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (sale_id, business_id)
    REFERENCES public.sales (id, business_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS payments_sale_idx ON public.payments (sale_id);
CREATE UNIQUE INDEX IF NOT EXISTS payments_business_reference_uidx
  ON public.payments (business_id, provider, reference)
  WHERE reference IS NOT NULL AND provider IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 11. stock_movements (append-only ledger behind branch_stock.quantity)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id       UUID NOT NULL,
  branch_id         UUID NOT NULL,
  product_id        UUID NOT NULL,
  sale_id           UUID,
  movement_type     TEXT NOT NULL CHECK (movement_type IN (
                      'opening', 'sale', 'return', 'restock', 'adjustment',
                      'transfer_in', 'transfer_out', 'damage', 'void_reversal')),
  quantity_delta    NUMERIC(14, 3) NOT NULL CHECK (quantity_delta <> 0),
  quantity_after    NUMERIC(14, 3) NOT NULL,
  reason            TEXT,
  reference         TEXT,
  created_by        UUID REFERENCES auth.users (id) ON DELETE SET NULL,
  client_created_at TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id, business_id)
    REFERENCES public.branches (id, business_id) ON DELETE RESTRICT,
  FOREIGN KEY (product_id, business_id)
    REFERENCES public.products (id, business_id) ON DELETE RESTRICT,
  FOREIGN KEY (sale_id, business_id)
    REFERENCES public.sales (id, business_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS stock_movements_branch_product_idx
  ON public.stock_movements (branch_id, product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_sale_idx
  ON public.stock_movements (sale_id) WHERE sale_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- updated_at maintenance
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pos_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['businesses', 'branches', 'memberships',
                           'products', 'branch_stock', 'customers', 'shifts']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I',
                   t || '_set_updated_at', t);
    EXECUTE format(
      'CREATE TRIGGER %I BEFORE UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.pos_set_updated_at()',
      t || '_set_updated_at', t);
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- RLS helpers. SECURITY DEFINER so policies on memberships itself do not
-- recurse; they only ever answer about auth.uid(), never about a
-- caller-supplied user, so they leak nothing.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pos_is_member(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.business_id = p_business_id
      AND m.user_id = auth.uid()
      AND m.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.pos_can_access_branch(
  p_business_id UUID, p_branch_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.business_id = p_business_id
      AND m.user_id = auth.uid()
      AND m.is_active
      AND (m.branch_id IS NULL OR m.branch_id = p_branch_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.pos_has_role(
  p_business_id UUID, p_branch_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.memberships m
    WHERE m.business_id = p_business_id
      AND m.user_id = auth.uid()
      AND m.is_active
      AND m.role = ANY (p_roles)
      AND (p_branch_id IS NULL OR m.branch_id IS NULL OR m.branch_id = p_branch_id)
  );
$$;

-- Bootstrap: the creator of a business with no members yet may insert
-- their own owner membership. After that, membership writes need
-- owner/admin (policy below).
CREATE OR REPLACE FUNCTION public.pos_is_unclaimed_business_creator(
  p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses b
    WHERE b.id = p_business_id AND b.created_by = auth.uid()
  ) AND NOT EXISTS (
    SELECT 1 FROM public.memberships m WHERE m.business_id = p_business_id
  );
$$;

REVOKE ALL ON FUNCTION public.pos_is_member(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pos_can_access_branch(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pos_has_role(UUID, UUID, TEXT[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.pos_is_unclaimed_business_creator(UUID)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pos_is_member(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pos_can_access_branch(UUID, UUID)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pos_has_role(UUID, UUID, TEXT[])
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pos_is_unclaimed_business_creator(UUID)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
ALTER TABLE public.businesses      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branch_stock    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- businesses: members read; any authenticated user may create one they own;
-- owner/admin update; owner deletes.
DROP POLICY IF EXISTS pos_businesses_select ON public.businesses;
CREATE POLICY pos_businesses_select ON public.businesses
  FOR SELECT TO authenticated
  USING (public.pos_is_member(id) OR created_by = auth.uid());

DROP POLICY IF EXISTS pos_businesses_insert ON public.businesses;
CREATE POLICY pos_businesses_insert ON public.businesses
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS pos_businesses_update ON public.businesses;
CREATE POLICY pos_businesses_update ON public.businesses
  FOR UPDATE TO authenticated
  USING (public.pos_has_role(id, NULL, ARRAY['owner', 'admin']))
  WITH CHECK (public.pos_has_role(id, NULL, ARRAY['owner', 'admin']));

DROP POLICY IF EXISTS pos_businesses_delete ON public.businesses;
CREATE POLICY pos_businesses_delete ON public.businesses
  FOR DELETE TO authenticated
  USING (public.pos_has_role(id, NULL, ARRAY['owner']));

-- branches: branch-scoped members read; owner/admin write.
DROP POLICY IF EXISTS pos_branches_select ON public.branches;
CREATE POLICY pos_branches_select ON public.branches
  FOR SELECT TO authenticated
  USING (public.pos_can_access_branch(business_id, id));

DROP POLICY IF EXISTS pos_branches_write ON public.branches;
CREATE POLICY pos_branches_write ON public.branches
  FOR ALL TO authenticated
  USING (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']))
  WITH CHECK (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']));

-- memberships: members read the roster; owner/admin manage it; creator
-- bootstrap for the very first owner row. Nobody can grant themselves a
-- role through the manage policy unless they already hold owner/admin.
DROP POLICY IF EXISTS pos_memberships_select ON public.memberships;
CREATE POLICY pos_memberships_select ON public.memberships
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.pos_is_member(business_id));

DROP POLICY IF EXISTS pos_memberships_insert ON public.memberships;
CREATE POLICY pos_memberships_insert ON public.memberships
  FOR INSERT TO authenticated
  WITH CHECK (
    public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin'])
    OR (user_id = auth.uid() AND role = 'owner'
        AND public.pos_is_unclaimed_business_creator(business_id))
  );

DROP POLICY IF EXISTS pos_memberships_update ON public.memberships;
CREATE POLICY pos_memberships_update ON public.memberships
  FOR UPDATE TO authenticated
  USING (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']))
  WITH CHECK (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']));

DROP POLICY IF EXISTS pos_memberships_delete ON public.memberships;
CREATE POLICY pos_memberships_delete ON public.memberships
  FOR DELETE TO authenticated
  USING (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']));

-- products: members read the catalogue; owner/admin/manager/stock_keeper write.
DROP POLICY IF EXISTS pos_products_select ON public.products;
CREATE POLICY pos_products_select ON public.products
  FOR SELECT TO authenticated
  USING (public.pos_is_member(business_id));

DROP POLICY IF EXISTS pos_products_write ON public.products;
CREATE POLICY pos_products_write ON public.products
  FOR ALL TO authenticated
  USING (public.pos_has_role(business_id, NULL,
           ARRAY['owner', 'admin', 'manager', 'stock_keeper']))
  WITH CHECK (public.pos_has_role(business_id, NULL,
           ARRAY['owner', 'admin', 'manager', 'stock_keeper']));

-- branch_stock: branch members read; stock roles write directly (counts,
-- restock). Sale decrements go through process_pos_sale, not this policy.
DROP POLICY IF EXISTS pos_branch_stock_select ON public.branch_stock;
CREATE POLICY pos_branch_stock_select ON public.branch_stock
  FOR SELECT TO authenticated
  USING (public.pos_can_access_branch(business_id, branch_id));

DROP POLICY IF EXISTS pos_branch_stock_write ON public.branch_stock;
CREATE POLICY pos_branch_stock_write ON public.branch_stock
  FOR ALL TO authenticated
  USING (public.pos_has_role(business_id, branch_id,
           ARRAY['owner', 'admin', 'manager', 'stock_keeper']))
  WITH CHECK (public.pos_has_role(business_id, branch_id,
           ARRAY['owner', 'admin', 'manager', 'stock_keeper']));

-- customers: members read; cashier-and-up create/update; owner/admin delete.
DROP POLICY IF EXISTS pos_customers_select ON public.customers;
CREATE POLICY pos_customers_select ON public.customers
  FOR SELECT TO authenticated
  USING (public.pos_is_member(business_id));

DROP POLICY IF EXISTS pos_customers_insert ON public.customers;
CREATE POLICY pos_customers_insert ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (public.pos_has_role(business_id, NULL,
    ARRAY['owner', 'admin', 'manager', 'cashier']));

DROP POLICY IF EXISTS pos_customers_update ON public.customers;
CREATE POLICY pos_customers_update ON public.customers
  FOR UPDATE TO authenticated
  USING (public.pos_has_role(business_id, NULL,
    ARRAY['owner', 'admin', 'manager', 'cashier']))
  WITH CHECK (public.pos_has_role(business_id, NULL,
    ARRAY['owner', 'admin', 'manager', 'cashier']));

DROP POLICY IF EXISTS pos_customers_delete ON public.customers;
CREATE POLICY pos_customers_delete ON public.customers
  FOR DELETE TO authenticated
  USING (public.pos_has_role(business_id, NULL, ARRAY['owner', 'admin']));

-- shifts: branch members read; a cashier opens/closes their own shift,
-- manager-and-up may act on any shift in the branch. No deletes.
DROP POLICY IF EXISTS pos_shifts_select ON public.shifts;
CREATE POLICY pos_shifts_select ON public.shifts
  FOR SELECT TO authenticated
  USING (public.pos_can_access_branch(business_id, branch_id));

DROP POLICY IF EXISTS pos_shifts_insert ON public.shifts;
CREATE POLICY pos_shifts_insert ON public.shifts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.pos_can_access_branch(business_id, branch_id)
    AND (cashier_id = auth.uid()
         OR public.pos_has_role(business_id, branch_id,
              ARRAY['owner', 'admin', 'manager']))
  );

DROP POLICY IF EXISTS pos_shifts_update ON public.shifts;
CREATE POLICY pos_shifts_update ON public.shifts
  FOR UPDATE TO authenticated
  USING (
    (cashier_id = auth.uid()
     AND public.pos_can_access_branch(business_id, branch_id))
    OR public.pos_has_role(business_id, branch_id,
         ARRAY['owner', 'admin', 'manager'])
  )
  WITH CHECK (
    (cashier_id = auth.uid()
     AND public.pos_can_access_branch(business_id, branch_id))
    OR public.pos_has_role(business_id, branch_id,
         ARRAY['owner', 'admin', 'manager'])
  );

-- sales / sale_items / payments / stock_movements: read-only for
-- authenticated users, scoped to branches they can access. All writes go
-- through process_pos_sale (SECURITY DEFINER) or service_role.
DROP POLICY IF EXISTS pos_sales_select ON public.sales;
CREATE POLICY pos_sales_select ON public.sales
  FOR SELECT TO authenticated
  USING (public.pos_can_access_branch(business_id, branch_id));

DROP POLICY IF EXISTS pos_sale_items_select ON public.sale_items;
CREATE POLICY pos_sale_items_select ON public.sale_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sales s
    WHERE s.id = sale_id
      AND public.pos_can_access_branch(s.business_id, s.branch_id)
  ));

DROP POLICY IF EXISTS pos_payments_select ON public.payments;
CREATE POLICY pos_payments_select ON public.payments
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.sales s
    WHERE s.id = sale_id
      AND public.pos_can_access_branch(s.business_id, s.branch_id)
  ));

DROP POLICY IF EXISTS pos_stock_movements_select ON public.stock_movements;
CREATE POLICY pos_stock_movements_select ON public.stock_movements
  FOR SELECT TO authenticated
  USING (public.pos_can_access_branch(business_id, branch_id));

-- Grants: RLS decides rows, grants decide verbs. anon gets nothing.
REVOKE ALL ON public.businesses, public.branches, public.memberships,
  public.products, public.branch_stock, public.customers, public.shifts,
  public.sales, public.sale_items, public.payments, public.stock_movements
  FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.businesses, public.branches,
  public.memberships, public.products, public.branch_stock,
  public.customers TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.shifts TO authenticated;
GRANT SELECT ON public.sales, public.sale_items, public.payments,
  public.stock_movements TO authenticated;
GRANT ALL ON public.businesses, public.branches, public.memberships,
  public.products, public.branch_stock, public.customers, public.shifts,
  public.sales, public.sale_items, public.payments, public.stock_movements
  TO service_role;

-- ============================================================================
-- process_pos_sale(p_payload jsonb) -> jsonb
--
-- One call = one completed sale, applied atomically: sale + items +
-- payments + stock decrement + stock_movements (+ customer spend).
-- Either everything lands or nothing does.
--
-- Idempotent: the client generates sales.id (UUID) and idempotency_key
-- once, stores the exact payload in its durable outbox, and retries that
-- same payload until acked. A retry after a lost response returns
-- {"status":"duplicate", ...} instead of double-selling or
-- double-decrementing. Same id/key with a *different* payload raises
-- pos_idempotency_conflict.
--
-- Totals are recomputed server-side from items; client totals are never
-- trusted. If expected_total_kobo is supplied and disagrees, the sale is
-- rejected (pos_total_mismatch) rather than silently repriced.
-- Discount/tax per line are client snapshots (rates at time of sale);
-- their arithmetic is checked, the rate itself is not re-derived.
--
-- Payload (all money integer kobo):
-- {
--   "id": "uuid", "idempotency_key": "uuid-or-string",
--   "business_id": "uuid", "branch_id": "uuid",
--   "customer_id": "uuid|null", "shift_id": "uuid|null",
--   "cashier_id": "uuid (optional; defaults to auth.uid())",
--   "receipt_number": "string",
--   "currency": "NGN",
--   "client_created_at": "2026-12-21T13:40:00Z",
--   "expected_total_kobo": 123450,
--   "items": [{
--     "product_id": "uuid|null", "product_name": "string", "sku": "string|null",
--     "quantity": 2, "unit_price_kobo": 50000, "cost_price_kobo": 30000,
--     "discount_kobo": 0, "tax_kobo": 7500
--   }],
--   "payments": [{
--     "method": "cash", "provider": null, "amount_kobo": 107500,
--     "status": "paid", "reference": null,
--     "sender_name": null, "sender_bank": null, "paid_at": null
--   }]
-- }
-- Returns: {"status":"created"|"duplicate","sale_id":uuid,
--           "receipt_number":text,"total_kobo":bigint,"change_kobo":bigint}
-- ============================================================================
CREATE OR REPLACE FUNCTION public.process_pos_sale(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid          UUID := auth.uid();
  v_is_service   BOOLEAN := COALESCE(auth.role(), '') = 'service_role';
  v_sale_id      UUID;
  v_business_id  UUID;
  v_branch_id    UUID;
  v_customer_id  UUID;
  v_shift_id     UUID;
  v_cashier_id   UUID;
  v_receipt      TEXT;
  v_idem_key     TEXT;
  v_currency     CHAR(3);
  v_client_ts    TIMESTAMPTZ;
  v_hash         TEXT;
  v_existing     public.sales%ROWTYPE;
  v_item         JSONB;
  v_payment      JSONB;
  v_subtotal     BIGINT := 0;
  v_discount     BIGINT := 0;
  v_tax          BIGINT := 0;
  v_total        BIGINT;
  v_tendered     BIGINT := 0;
  v_line_gross   BIGINT;
  v_qty          NUMERIC(14, 3);
  v_stock        RECORD;
  v_quantity_after NUMERIC(14, 3);
BEGIN
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
    RAISE EXCEPTION 'pos_validation: payload must be a JSON object'
      USING ERRCODE = '22023';
  END IF;
  IF v_uid IS NULL AND NOT v_is_service THEN
    RAISE EXCEPTION 'pos_unauthorized: sign-in required'
      USING ERRCODE = '42501';
  END IF;

  -- Parse + validate scalar fields. Regex guards turn bad casts into a
  -- clean pos_validation error instead of a raw cast failure.
  BEGIN
    v_sale_id     := (p_payload ->> 'id')::uuid;
    v_business_id := (p_payload ->> 'business_id')::uuid;
    v_branch_id   := (p_payload ->> 'branch_id')::uuid;
    v_customer_id := NULLIF(p_payload ->> 'customer_id', '')::uuid;
    v_shift_id    := NULLIF(p_payload ->> 'shift_id', '')::uuid;
    v_cashier_id  := COALESCE(NULLIF(p_payload ->> 'cashier_id', '')::uuid, v_uid);
    v_client_ts   := (p_payload ->> 'client_created_at')::timestamptz;
  EXCEPTION WHEN invalid_text_representation OR datetime_field_overflow THEN
    RAISE EXCEPTION 'pos_validation: malformed id or client_created_at'
      USING ERRCODE = '22023';
  END;

  v_receipt  := btrim(COALESCE(p_payload ->> 'receipt_number', ''));
  v_idem_key := btrim(COALESCE(p_payload ->> 'idempotency_key', ''));
  v_currency := COALESCE(NULLIF(btrim(p_payload ->> 'currency'), ''), 'NGN');

  IF v_sale_id IS NULL OR v_business_id IS NULL OR v_branch_id IS NULL
     OR v_cashier_id IS NULL OR v_client_ts IS NULL
     OR v_receipt = '' OR v_idem_key = '' THEN
    RAISE EXCEPTION 'pos_validation: missing required sale field'
      USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_payload -> 'items') IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_payload -> 'items') = 0 THEN
    RAISE EXCEPTION 'pos_validation: items must be a non-empty array'
      USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(p_payload -> 'payments') IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_payload -> 'payments') = 0 THEN
    RAISE EXCEPTION 'pos_validation: payments must be a non-empty array'
      USING ERRCODE = '22023';
  END IF;

  -- jsonb normalises key order/number formatting, so this hash is stable
  -- across retries of the same stored payload.
  v_hash := encode(sha256(convert_to(p_payload::text, 'UTF8')), 'hex');

  -- Idempotent replay, checked before authorization re-validation of the
  -- basket so a retry still acks even if e.g. the product was deactivated
  -- after the original sale. Membership is still required below for any
  -- *new* sale; a duplicate only returns the caller's own prior result
  -- when they can access that branch (or are service_role).
  SELECT * INTO v_existing
  FROM public.sales
  WHERE id = v_sale_id
     OR (business_id = v_business_id AND idempotency_key = v_idem_key)
  LIMIT 1;

  IF FOUND THEN
    IF v_existing.payload_hash <> v_hash THEN
      RAISE EXCEPTION 'pos_idempotency_conflict: id/key reused with a different payload'
        USING ERRCODE = '23505';
    END IF;
    IF NOT v_is_service
       AND NOT public.pos_can_access_branch(v_existing.business_id,
                                            v_existing.branch_id) THEN
      RAISE EXCEPTION 'pos_unauthorized: no access to this branch'
        USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'sale_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'total_kobo', v_existing.total_kobo,
      'change_kobo', v_existing.change_kobo);
  END IF;

  -- Authorization for a new sale.
  IF NOT v_is_service THEN
    IF NOT public.pos_has_role(v_business_id, v_branch_id,
         ARRAY['owner', 'admin', 'manager', 'cashier']) THEN
      RAISE EXCEPTION 'pos_unauthorized: not a selling member of this branch'
        USING ERRCODE = '42501';
    END IF;
    IF v_cashier_id <> v_uid
       AND NOT public.pos_has_role(v_business_id, v_branch_id,
             ARRAY['owner', 'admin', 'manager']) THEN
      RAISE EXCEPTION 'pos_unauthorized: cashier_id must be the signed-in user'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.branches
                 WHERE id = v_branch_id AND business_id = v_business_id
                   AND is_active) THEN
    RAISE EXCEPTION 'pos_validation: branch not found, inactive, or wrong business'
      USING ERRCODE = '22023';
  END IF;
  IF v_customer_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.customers
       WHERE id = v_customer_id AND business_id = v_business_id) THEN
    RAISE EXCEPTION 'pos_validation: customer not in this business'
      USING ERRCODE = '22023';
  END IF;
  -- Shift need not still be open: an offline sale may sync after close.
  IF v_shift_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.shifts
       WHERE id = v_shift_id AND business_id = v_business_id
         AND branch_id = v_branch_id) THEN
    RAISE EXCEPTION 'pos_validation: shift not in this branch'
      USING ERRCODE = '22023';
  END IF;

  -- Recompute totals from items; validate every line.
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    IF COALESCE(btrim(v_item ->> 'product_name'), '') = ''
       OR COALESCE(v_item ->> 'quantity', '') !~ '^[0-9]+(\.[0-9]{1,3})?$'
       OR COALESCE(v_item ->> 'unit_price_kobo', '') !~ '^[0-9]+$'
       OR COALESCE(v_item ->> 'discount_kobo', '0') !~ '^[0-9]+$'
       OR COALESCE(v_item ->> 'tax_kobo', '0') !~ '^[0-9]+$'
       OR COALESCE(v_item ->> 'cost_price_kobo', '0') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'pos_validation: malformed sale item %', v_item
        USING ERRCODE = '22023';
    END IF;
    v_qty := (v_item ->> 'quantity')::numeric;
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'pos_validation: quantity must be > 0'
        USING ERRCODE = '22023';
    END IF;
    IF NULLIF(v_item ->> 'product_id', '') IS NOT NULL THEN
      BEGIN
        PERFORM 1 FROM public.products
        WHERE id = (v_item ->> 'product_id')::uuid
          AND business_id = v_business_id;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'pos_validation: product % not in this business',
            v_item ->> 'product_id' USING ERRCODE = '22023';
        END IF;
      EXCEPTION WHEN invalid_text_representation THEN
        RAISE EXCEPTION 'pos_validation: malformed product_id'
          USING ERRCODE = '22023';
      END;
    END IF;

    v_line_gross := round(v_qty * (v_item ->> 'unit_price_kobo')::bigint)::bigint;
    IF (COALESCE(v_item ->> 'discount_kobo', '0'))::bigint > v_line_gross THEN
      RAISE EXCEPTION 'pos_validation: line discount exceeds line gross'
        USING ERRCODE = '22023';
    END IF;
    v_subtotal := v_subtotal + v_line_gross;
    v_discount := v_discount + COALESCE((v_item ->> 'discount_kobo')::bigint, 0);
    v_tax      := v_tax + COALESCE((v_item ->> 'tax_kobo')::bigint, 0);
  END LOOP;

  v_total := v_subtotal - v_discount + v_tax;

  IF p_payload ? 'expected_total_kobo'
     AND NULLIF(p_payload ->> 'expected_total_kobo', '') IS NOT NULL THEN
    IF (p_payload ->> 'expected_total_kobo') !~ '^[0-9]+$'
       OR (p_payload ->> 'expected_total_kobo')::bigint <> v_total THEN
      RAISE EXCEPTION 'pos_total_mismatch: expected %, computed %',
        p_payload ->> 'expected_total_kobo', v_total
        USING ERRCODE = '22023';
    END IF;
  END IF;

  -- Payments: a completed sale must be fully covered by paid/verified
  -- legs. Pending transfers do not complete a sale here; they complete
  -- when verified, then the same payload (status updated *before* first
  -- submission) is sent. Never mutate a payload after first submission.
  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payload -> 'payments')
  LOOP
    IF COALESCE(v_payment ->> 'amount_kobo', '') !~ '^[0-9]+$'
       OR (v_payment ->> 'amount_kobo')::bigint <= 0
       OR COALESCE(v_payment ->> 'method', '') NOT IN (
            'cash', 'bank_transfer', 'moniepoint_pos', 'opay_pos',
            'squad_pos', 'squad_transfer', 'nibss_transfer', 'mpesa_stk',
            'airtel_money', 'pesalink', 'mtn_momo', 'telecel_cash',
            'ghipss_instant', 'stripe_card', 'wire_ach', 'card', 'other')
       OR COALESCE(NULLIF(v_payment ->> 'status', ''), 'paid')
            NOT IN ('paid', 'verified') THEN
      RAISE EXCEPTION 'pos_validation: malformed or unsettled payment leg %',
        v_payment USING ERRCODE = '22023';
    END IF;
    v_tendered := v_tendered + (v_payment ->> 'amount_kobo')::bigint;
  END LOOP;

  IF v_tendered < v_total THEN
    RAISE EXCEPTION 'pos_validation: tendered % kobo is below total % kobo',
      v_tendered, v_total USING ERRCODE = '22023';
  END IF;

  -- Insert the sale. The narrow exception block handles the race where
  -- two retries arrive concurrently: the loser re-reads the winner and
  -- acks as duplicate instead of erroring.
  BEGIN
    INSERT INTO public.sales (
      id, business_id, branch_id, customer_id, shift_id, cashier_id,
      receipt_number, idempotency_key, payload_hash, status, currency,
      subtotal_kobo, discount_kobo, tax_kobo, total_kobo,
      amount_tendered_kobo, change_kobo, client_created_at)
    VALUES (
      v_sale_id, v_business_id, v_branch_id, v_customer_id, v_shift_id,
      v_cashier_id, v_receipt, v_idem_key, v_hash, 'completed', v_currency,
      v_subtotal, v_discount, v_tax, v_total,
      v_tendered, v_tendered - v_total, v_client_ts);
  EXCEPTION WHEN unique_violation THEN
    SELECT * INTO v_existing
    FROM public.sales
    WHERE id = v_sale_id
       OR (business_id = v_business_id AND idempotency_key = v_idem_key)
    LIMIT 1;
    IF NOT FOUND THEN
      RAISE;  -- e.g. receipt_number already used by a different sale
    END IF;
    IF v_existing.payload_hash <> v_hash THEN
      RAISE EXCEPTION 'pos_idempotency_conflict: id/key reused with a different payload'
        USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'sale_id', v_existing.id,
      'receipt_number', v_existing.receipt_number,
      'total_kobo', v_existing.total_kobo,
      'change_kobo', v_existing.change_kobo);
  END;

  INSERT INTO public.sale_items (
    sale_id, business_id, product_id, product_name, sku, quantity,
    unit_price_kobo, cost_price_kobo, discount_kobo, tax_kobo,
    line_total_kobo)
  SELECT
    v_sale_id, v_business_id,
    NULLIF(item ->> 'product_id', '')::uuid,
    btrim(item ->> 'product_name'),
    NULLIF(item ->> 'sku', ''),
    (item ->> 'quantity')::numeric,
    (item ->> 'unit_price_kobo')::bigint,
    COALESCE((item ->> 'cost_price_kobo')::bigint, 0),
    COALESCE((item ->> 'discount_kobo')::bigint, 0),
    COALESCE((item ->> 'tax_kobo')::bigint, 0),
    round((item ->> 'quantity')::numeric
          * (item ->> 'unit_price_kobo')::bigint)::bigint
      - COALESCE((item ->> 'discount_kobo')::bigint, 0)
      + COALESCE((item ->> 'tax_kobo')::bigint, 0)
  FROM jsonb_array_elements(p_payload -> 'items') AS item;

  INSERT INTO public.payments (
    sale_id, business_id, method, provider, amount_kobo, status,
    reference, sender_name, sender_bank, paid_at)
  SELECT
    v_sale_id, v_business_id,
    payment ->> 'method',
    NULLIF(payment ->> 'provider', ''),
    (payment ->> 'amount_kobo')::bigint,
    COALESCE(NULLIF(payment ->> 'status', ''), 'paid'),
    NULLIF(payment ->> 'reference', ''),
    NULLIF(payment ->> 'sender_name', ''),
    NULLIF(payment ->> 'sender_bank', ''),
    NULLIF(payment ->> 'paid_at', '')::timestamptz
  FROM jsonb_array_elements(p_payload -> 'payments') AS payment;

  -- Stock: aggregate duplicate lines per product, process in product_id
  -- order (deadlock avoidance), upsert+decrement in one statement so the
  -- row lock is held to commit. Untracked / custom (null product) lines
  -- do not move stock.
  FOR v_stock IN
    SELECT p.id AS product_id, SUM((item ->> 'quantity')::numeric) AS qty
    FROM jsonb_array_elements(p_payload -> 'items') AS item
    JOIN public.products p
      ON p.id = NULLIF(item ->> 'product_id', '')::uuid
     AND p.business_id = v_business_id
     AND p.track_stock
    GROUP BY p.id
    ORDER BY p.id
  LOOP
    INSERT INTO public.branch_stock (business_id, branch_id, product_id, quantity)
    VALUES (v_business_id, v_branch_id, v_stock.product_id, -v_stock.qty)
    ON CONFLICT (branch_id, product_id) DO UPDATE
      SET quantity = public.branch_stock.quantity - v_stock.qty
    RETURNING quantity INTO v_quantity_after;

    INSERT INTO public.stock_movements (
      business_id, branch_id, product_id, sale_id, movement_type,
      quantity_delta, quantity_after, reference, created_by,
      client_created_at)
    VALUES (
      v_business_id, v_branch_id, v_stock.product_id, v_sale_id, 'sale',
      -v_stock.qty, v_quantity_after, v_receipt, v_cashier_id, v_client_ts);
  END LOOP;

  IF v_customer_id IS NOT NULL THEN
    UPDATE public.customers
    SET total_spend_kobo = total_spend_kobo + v_total
    WHERE id = v_customer_id AND business_id = v_business_id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'created',
    'sale_id', v_sale_id,
    'receipt_number', v_receipt,
    'total_kobo', v_total,
    'change_kobo', v_tendered - v_total);
END;
$$;

REVOKE ALL ON FUNCTION public.process_pos_sale(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_pos_sale(JSONB)
  TO authenticated, service_role;

COMMENT ON FUNCTION public.process_pos_sale(JSONB) IS
  'Atomic, idempotent POS checkout. Client-generated sale id + '
  'idempotency_key; money in integer kobo; totals recomputed server-side. '
  'See SUPABASE_MIGRATION.md for the payload contract.';
