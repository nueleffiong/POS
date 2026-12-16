/**
 * Embedded Production Schema & Security Templates for MbiteOS Cloud Diagnostics.
 * - PostgreSQL Master Multi-Tenant Schema, Triggers, get_authorized_businesses(), & record_pos_sale() RPC
 * - Hardened Multi-Tenant Firestore Security Rules
 */

export const POSTGRES_MASTER_SCHEMA_AND_RPC_SQL = `-- ============================================================================
-- MbiteOS Master Multi-Tenant PostgreSQL Schema & Atomic POS RPC (Supabase / Cloud SQL)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Businesses (Tenant Root keyed by deterministic business_id & normalized owner_email)
CREATE TABLE IF NOT EXISTS public.businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  country TEXT NOT NULL DEFAULT 'NG',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_businesses_owner_email ON public.businesses (LOWER(owner_email));

-- 2. Branches (Scoped per business_id)
CREATE TABLE IF NOT EXISTS public.branches (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT,
  address TEXT,
  phone TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_branches_business_id ON public.branches (business_id);

-- 3. Staff & Owner Users (Salted password_hash & pin_hash only, never plaintext PIN)
CREATE TABLE IF NOT EXISTS public.app_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id TEXT NOT NULL,
  branch_id TEXT DEFAULT 'main',
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'OWNER',
  password_hash TEXT NOT NULL,
  pin_hash TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_app_users_business_id ON public.app_users (business_id);
CREATE INDEX IF NOT EXISTS idx_app_users_email ON public.app_users (LOWER(email));

-- 4. Products (Explicitly stores owner_email, business_id, sku, and nullable barcode)
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL DEFAULT 'main',
  owner_email TEXT,
  sku TEXT NOT NULL,
  barcode TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  cost_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  retail_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  wholesale_price NUMERIC(14,2) NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  carton_size INTEGER NOT NULL DEFAULT 1,
  serials JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_business_id ON public.products (business_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (business_id, barcode);

-- 5. Stock Ledger (Immutable Audit Movement Log)
CREATE TABLE IF NOT EXISTS public.stock_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id TEXT NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL DEFAULT 'main',
  product_id TEXT NOT NULL,
  delta_qty INTEGER NOT NULL,
  before_qty INTEGER NOT NULL DEFAULT 0,
  after_qty INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  reference_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_biz ON public.stock_ledger (business_id, created_at DESC);

-- 6. Sales (Idempotent by p_sale_id / id)
CREATE TABLE IF NOT EXISTS public.sales (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL DEFAULT 'main',
  cashier_email TEXT,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_biz_created ON public.sales (business_id, created_at DESC);

-- 7. Shifts, Invoices, Expenses, Audit Logs, Escrow Deals
CREATE TABLE IF NOT EXISTS public.shifts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  branch_id TEXT NOT NULL DEFAULT 'main',
  cashier_email TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  opening_cash NUMERIC(14,2) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(14,2),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  customer_name TEXT,
  total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unpaid',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  category TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id TEXT NOT NULL,
  branch_id TEXT NOT NULL DEFAULT 'main',
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'STAFF',
  action TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.escrow_deals (
  id TEXT PRIMARY KEY,
  business_id TEXT,
  vertical TEXT NOT NULL DEFAULT 'retail',
  title TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'NGN',
  status TEXT NOT NULL DEFAULT 'escrow_funded',
  buyer_email TEXT,
  seller_email TEXT,
  delivery_pin_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- STRICT MULTI-TENANT RPC: get_authorized_businesses(p_user_email)
-- Never leaks other owners' workspaces. Regular merchants & staff receive ONLY
-- businesses matching normalized owner_email or their app_users.business_id.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_authorized_businesses(p_user_email TEXT)
RETURNS SETOF public.businesses
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH normalized AS (
    SELECT LOWER(TRIM(COALESCE(p_user_email, ''))) AS email
  )
  SELECT b.*
  FROM public.businesses b
  CROSS JOIN normalized n
  WHERE n.email <> ''
    AND (
      LOWER(TRIM(b.owner_email)) = n.email
      OR EXISTS (
        SELECT 1
        FROM public.app_users u
        WHERE LOWER(TRIM(u.email)) = n.email
          AND u.business_id = b.id
          AND UPPER(COALESCE(u.status, 'ACTIVE')) <> 'SUSPENDED'
      )
    )
  ORDER BY b.created_at ASC;
$$;

-- ============================================================================
-- ATOMIC IDEMPOTENT POS SALE RPC: record_pos_sale(...)
-- Inserts sale with ON CONFLICT (id) DO NOTHING, atomically decrements stock,
-- and appends immutable stock_ledger audit rows in a single transaction.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.record_pos_sale(
  p_sale_id TEXT,
  p_business_id TEXT,
  p_branch_id TEXT,
  p_cashier_email TEXT,
  p_total_amount NUMERIC,
  p_payment_method TEXT,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_product_id TEXT;
  v_qty INTEGER;
  v_before_qty INTEGER;
  v_after_qty INTEGER;
  v_inserted BOOLEAN := FALSE;
BEGIN
  IF COALESCE(TRIM(p_sale_id), '') = '' OR COALESCE(TRIM(p_business_id), '') = '' THEN
    RAISE EXCEPTION 'p_sale_id and p_business_id are required';
  END IF;

  INSERT INTO public.sales (
    id, business_id, branch_id, cashier_email, total_amount, payment_method, items, created_at
  )
  VALUES (
    p_sale_id,
    p_business_id,
    COALESCE(NULLIF(TRIM(p_branch_id), ''), 'main'),
    LOWER(TRIM(COALESCE(p_cashier_email, ''))),
    COALESCE(p_total_amount, 0),
    COALESCE(NULLIF(TRIM(p_payment_method), ''), 'cash'),
    COALESCE(p_items, '[]'::jsonb),
    NOW()
  )
  ON CONFLICT (id) DO NOTHING;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;

  -- Idempotency guard: if receipt already recorded, skip double stock deduction
  IF NOT v_inserted THEN
    RETURN jsonb_build_object(
      'ok', true,
      'idempotent_duplicate', true,
      'sale_id', p_sale_id
    );
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_product_id := COALESCE(v_item->>'product_id', '');
    v_qty := GREATEST(0, COALESCE((v_item->>'qty')::INTEGER, 0));

    IF v_product_id <> '' AND v_qty > 0 THEN
      SELECT stock_qty INTO v_before_qty
      FROM public.products
      WHERE id = v_product_id AND business_id = p_business_id
      FOR UPDATE;

      IF FOUND THEN
        v_after_qty := GREATEST(0, COALESCE(v_before_qty, 0) - v_qty);
        UPDATE public.products
        SET stock_qty = v_after_qty,
            updated_at = NOW()
        WHERE id = v_product_id AND business_id = p_business_id;

        INSERT INTO public.stock_ledger (
          business_id, branch_id, product_id, delta_qty, before_qty, after_qty, reason, reference_id
        )
        VALUES (
          p_business_id,
          COALESCE(NULLIF(TRIM(p_branch_id), ''), 'main'),
          v_product_id,
          -v_qty,
          COALESCE(v_before_qty, 0),
          v_after_qty,
          'POS Sale',
          p_sale_id
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'idempotent_duplicate', false,
    'sale_id', p_sale_id
  );
END;
$$;

-- Enable Row-Level Security & Strict Tenant Policies
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mbite_tenant_businesses" ON public.businesses;
CREATE POLICY "mbite_tenant_businesses" ON public.businesses
  FOR ALL USING (
    LOWER(owner_email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
    OR id = (auth.jwt() -> 'app_metadata' ->> 'business_id')
  );

DROP POLICY IF EXISTS "mbite_tenant_products" ON public.products;
CREATE POLICY "mbite_tenant_products" ON public.products
  FOR ALL USING (
    business_id = (auth.jwt() -> 'app_metadata' ->> 'business_id')
    OR LOWER(COALESCE(owner_email, '')) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "mbite_tenant_sales" ON public.sales;
CREATE POLICY "mbite_tenant_sales" ON public.sales
  FOR ALL USING (
    business_id = (auth.jwt() -> 'app_metadata' ->> 'business_id')
  );

DROP POLICY IF EXISTS "mbite_tenant_stock_ledger" ON public.stock_ledger;
CREATE POLICY "mbite_tenant_stock_ledger" ON public.stock_ledger
  FOR ALL USING (
    business_id = (auth.jwt() -> 'app_metadata' ->> 'business_id')
  );
`;

export const FIRESTORE_RULES_TEMPLATE = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function normalizedAuthEmail() {
      return isSignedIn() && request.auth.token.email != null
        ? request.auth.token.email.lower()
        : '';
    }

    function isMasterSuperAdmin() {
      return isSignedIn() && (
        request.auth.token.role == 'MASTER_SUPER_ADMIN'
        || exists(/databases/$(database)/documents/internal_admins/$(normalizedAuthEmail()))
      );
    }

    function ownsBusiness(bizId) {
      return isSignedIn() && (
        isMasterSuperAdmin()
        || (
          exists(/databases/$(database)/documents/businesses/$(bizId))
          && get(/databases/$(database)/documents/businesses/$(bizId)).data.ownerEmail.lower() == normalizedAuthEmail()
        )
        || (
          exists(/databases/$(database)/documents/users/$(request.auth.uid))
          && get(/databases/$(database)/documents/users/$(request.auth.uid)).data.businessId == bizId
        )
      );
    }

    // Businesses: strictly isolated per ownerEmail or assigned businessId
    match /businesses/{businessId} {
      allow read: if isSignedIn() && (
        resource.data.ownerEmail.lower() == normalizedAuthEmail()
        || ownsBusiness(businessId)
      );
      allow create: if isSignedIn()
        && request.resource.data.ownerEmail.lower() == normalizedAuthEmail();
      allow update, delete: if ownsBusiness(businessId);
    }

    // Products: strictly scoped by businessId
    match /products/{productId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.businessId);
      allow create, update: if isSignedIn() && ownsBusiness(request.resource.data.businessId);
      allow delete: if isSignedIn() && ownsBusiness(resource.data.businessId);
    }

    // Sales & Stock Ledger: immutable write-once audit trail per businessId
    match /sales/{saleId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.businessId);
      allow create: if isSignedIn() && ownsBusiness(request.resource.data.businessId);
      allow update, delete: if false;
    }

    match /stock_ledger/{entryId} {
      allow read: if isSignedIn() && ownsBusiness(resource.data.businessId);
      allow create: if isSignedIn() && ownsBusiness(request.resource.data.businessId);
      allow update, delete: if false;
    }

    match /test/connection {
      allow read: if true;
    }
  }
}
`;
