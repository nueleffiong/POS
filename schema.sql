-- Supabase PostgreSQL RPC function: process_pos_sale
-- Ensures atomic POS checkout and idempotent receipt insertion with stock decrement.

CREATE TABLE IF NOT EXISTS public.sales (
  receipt_id UUID PRIMARY KEY,
  business_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  inventory_scope_id TEXT NOT NULL,
  cashier_id TEXT NOT NULL,
  items JSONB NOT NULL,
  subtotal NUMERIC(12,2) NOT NULL,
  tax NUMERIC(12,2) NOT NULL,
  total NUMERIC(12,2) NOT NULL,
  payment_method TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  synced_at BIGINT DEFAULT (extract(epoch from now()) * 1000)
);

CREATE TABLE IF NOT EXISTS public.catalog (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  inventory_scope_id TEXT NOT NULL,
  sku TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  category TEXT,
  price NUMERIC(12,2) NOT NULL,
  tax_rate NUMERIC(5,2) DEFAULT 0.00,
  stock_qty NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  updated_at BIGINT NOT NULL
);

CREATE OR REPLACE FUNCTION public.process_pos_sale(
  p_receipt_id UUID,
  p_business_id TEXT,
  p_branch_id TEXT,
  p_inventory_scope_id TEXT,
  p_cashier_id TEXT,
  p_items JSONB,
  p_subtotal NUMERIC,
  p_tax NUMERIC,
  p_total NUMERIC,
  p_payment_method TEXT,
  p_created_at BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
DECLARE
  item JSONB;
  v_product_id TEXT;
  v_qty NUMERIC;
BEGIN
  -- Idempotent check: Do nothing if receipt_id already exists
  IF EXISTS (SELECT 1 FROM public.sales WHERE receipt_id = p_receipt_id) THEN
    RETURN;
  END IF;

  -- Insert receipt record
  INSERT INTO public.sales (
    receipt_id,
    business_id,
    branch_id,
    inventory_scope_id,
    cashier_id,
    items,
    subtotal,
    tax,
    total,
    payment_method,
    created_at,
    synced_at
  ) VALUES (
    p_receipt_id,
    p_business_id,
    p_branch_id,
    p_inventory_scope_id,
    p_cashier_id,
    p_items,
    p_subtotal,
    p_tax,
    p_total,
    p_payment_method,
    p_created_at,
    (extract(epoch from now()) * 1000)
  );

  -- Decrement stock for each item in the sale
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := item->>'productId';
    v_qty := COALESCE((item->>'qty')::NUMERIC, 0);

    UPDATE public.catalog
    SET stock_qty = GREATEST(0.00, stock_qty - v_qty),
        updated_at = (extract(epoch from now()) * 1000)
    WHERE id = v_product_id
      AND inventory_scope_id = p_inventory_scope_id;
  END LOOP;
END;
$$;
