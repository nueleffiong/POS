-- ============================================================================
-- PAYSYNC POS: ENTERPRISE MULTI-TENANT ARCHITECTURE & SUPABASE RLS SCHEMA
-- Supports 10,000+ Concurrent Stores, High-Throughput Webhooks & Branch Partitioning
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. TENANT MERCHANTS (Multi-Tenant Root)
CREATE TABLE IF NOT EXISTS merchants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  rc_number TEXT,
  owner_name TEXT NOT NULL,
  owner_phone TEXT NOT NULL,
  owner_email TEXT UNIQUE NOT NULL,
  subscription_tier TEXT CHECK (subscription_tier IN ('Starter', 'Growth', 'Enterprise')) DEFAULT 'Growth',
  subscription_status TEXT CHECK (subscription_status IN ('Active', 'Trial', 'Expiring', 'Past_Due')) DEFAULT 'Trial',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. BRANCHES (Multi-Location Partitioning)
CREATE TABLE IF NOT EXISTS branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  address TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Lagos',
  monnify_contract_code TEXT,
  opay_merchant_id TEXT,
  whatsapp_alert_number TEXT,
  require_webhook_before_print BOOLEAN DEFAULT true,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. INVENTORY & STOCK
CREATE TABLE IF NOT EXISTS inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT,
  category TEXT NOT NULL,
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  selling_price NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  stock_quantity INT NOT NULL DEFAULT 0,
  min_stock_alert INT NOT NULL DEFAULT 5,
  unit TEXT DEFAULT 'pcs',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT uq_inventory_branch_sku UNIQUE(branch_id, sku)
);

-- 4. INVOICES & SALES (Parent Sales Invoices)
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  invoice_number TEXT UNIQUE NOT NULL,
  cashier_id UUID REFERENCES auth.users(id),
  subtotal_amount NUMERIC(12,2) NOT NULL,
  vat_amount NUMERIC(12,2) DEFAULT 0.00,
  total_amount NUMERIC(12,2) NOT NULL,
  amount_paid NUMERIC(12,2) DEFAULT 0.00,
  payment_method TEXT CHECK (payment_method IN ('cash', 'bank_transfer', 'moniepoint_pos', 'opay_pos', 'split')),
  status TEXT CHECK (status IN ('draft', 'pending_payment', 'partially_paid', 'paid', 'voided', 'refunded')) DEFAULT 'draft',
  session_id_or_rrn TEXT,
  pos_fee NUMERIC(12,2) DEFAULT 0.00,
  net_settlement NUMERIC(12,2) DEFAULT 0.00,
  cogs_amount NUMERIC(12,2) DEFAULT 0.00,
  gross_profit NUMERIC(12,2) DEFAULT 0.00,
  is_offline_sale BOOLEAN DEFAULT false,
  offline_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 5. ASYNCHRONOUS WEBHOOK QUEUE & IDEMPOTENCY ENGINE
CREATE TABLE IF NOT EXISTS webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES branches(id),
  provider TEXT CHECK (provider IN ('monnify', 'opay', 'interswitch', 'nibss')) NOT NULL,
  session_id_or_rrn TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  fee NUMERIC(12,2) DEFAULT 0.00,
  channel TEXT NOT NULL DEFAULT 'nip_transfer',
  raw_payload JSONB NOT NULL,
  signature_verified BOOLEAN NOT NULL DEFAULT false,
  status TEXT CHECK (status IN ('queued', 'processing', 'processed', 'failed', 'replay_ignored')) DEFAULT 'queued',
  latency_ms INT DEFAULT 25,
  error_message TEXT,
  received_at TIMESTAMPTZ DEFAULT now(),
  processed_at TIMESTAMPTZ,
  -- Replay Prevention: Strict Unique Constraint on session_id_or_rrn per merchant
  CONSTRAINT uq_merchant_session_rrn UNIQUE(merchant_id, session_id_or_rrn)
);

-- 6. PAYMENT LEGS (For Split Payments or Multi-Rail Settlement)
CREATE TABLE IF NOT EXISTS payment_legs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  payment_method TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  fee NUMERIC(12,2) DEFAULT 0.00,
  net_settlement NUMERIC(12,2) NOT NULL,
  session_id_or_rrn TEXT,
  terminal_serial_no TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 7. OPERATING EXPENSES
CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  account_paid_from TEXT NOT NULL,
  logged_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 8. SECURITY & SUPERVISOR AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES merchants(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  authorized_by TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  details TEXT NOT NULL,
  amount NUMERIC(12,2),
  timestamp TIMESTAMPTZ DEFAULT now()
);

-- ============================================================================
-- HIGH-PERFORMANCE COMPOSITE INDEXES (Scaling to 10M+ Rows)
-- ============================================================================

-- Fast lookup for cashier checkout polling & status
CREATE INDEX IF NOT EXISTS idx_invoices_branch_status ON invoices(merchant_id, branch_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_created ON invoices(branch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_session_rrn ON invoices(session_id_or_rrn);

-- Instant idempotency verification (<5ms)
CREATE INDEX IF NOT EXISTS idx_webhook_events_session ON webhook_events(merchant_id, session_id_or_rrn);
CREATE INDEX IF NOT EXISTS idx_webhook_events_queue_status ON webhook_events(status, received_at ASC);

-- Inventory barcode & SKU scanning in <10ms
CREATE INDEX IF NOT EXISTS idx_inventory_branch_sku ON inventory(merchant_id, branch_id, sku);
CREATE INDEX IF NOT EXISTS idx_inventory_branch_barcode ON inventory(branch_id, barcode);

-- Audit query performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_branch_timestamp ON audit_logs(merchant_id, branch_id, timestamp DESC);

-- ============================================================================
-- SUPABASE ROW-LEVEL SECURITY (RLS) POLICIES
-- Multi-Tenant Branch Isolation + Super Admin Global Scan Privileges
-- ============================================================================

ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Policy 1: Cashiers and Store Managers can only SELECT/INSERT within their assigned branch
CREATE POLICY branch_isolation_invoices ON invoices
  FOR ALL
  USING (
    auth.jwt() ->> 'role' = 'super_admin'
    OR (
      merchant_id::text = (auth.jwt() ->> 'merchant_id')
      AND branch_id::text = (auth.jwt() ->> 'branch_id')
    )
  );

CREATE POLICY branch_isolation_inventory ON inventory
  FOR ALL
  USING (
    auth.jwt() ->> 'role' = 'super_admin'
    OR (
      merchant_id::text = (auth.jwt() ->> 'merchant_id')
      AND branch_id::text = (auth.jwt() ->> 'branch_id')
    )
  );

CREATE POLICY branch_isolation_webhooks ON webhook_events
  FOR ALL
  USING (
    auth.jwt() ->> 'role' = 'super_admin'
    OR merchant_id::text = (auth.jwt() ->> 'merchant_id')
  );

CREATE POLICY branch_isolation_audit_logs ON audit_logs
  FOR ALL
  USING (
    auth.jwt() ->> 'role' = 'super_admin'
    OR (
      merchant_id::text = (auth.jwt() ->> 'merchant_id')
      AND branch_id::text = (auth.jwt() ->> 'branch_id')
    )
  );
