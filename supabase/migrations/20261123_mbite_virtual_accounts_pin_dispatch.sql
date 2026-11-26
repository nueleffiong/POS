-- ============================================================================
-- MBITE FULL-STACK MIGRATION:
-- Dynamic Virtual Account Escrow, 4-Digit Delivery PIN Settlement,
-- No-App Rider Dispatch Handoff & Diaspora Gifting
-- ============================================================================

-- 1. Extend public.orders with Virtual Account, Delivery PIN, and Diaspora Gifting columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS virtual_account_number TEXT,
  ADD COLUMN IF NOT EXISTS virtual_account_bank TEXT DEFAULT 'Moniepoint Microfinance Bank',
  ADD COLUMN IF NOT EXISTS virtual_account_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS nibss_session_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS delivery_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS pin_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pin_locked BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_gift BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS payer_name TEXT,
  ADD COLUMN IF NOT EXISTS payer_contact TEXT,
  ADD COLUMN IF NOT EXISTS recipient_name TEXT,
  ADD COLUMN IF NOT EXISTS recipient_phone TEXT,
  ADD COLUMN IF NOT EXISTS recipient_address TEXT,
  ADD COLUMN IF NOT EXISTS gift_note TEXT,
  ADD COLUMN IF NOT EXISTS pin_routing TEXT NOT NULL DEFAULT 'recipient'
    CHECK (pin_routing IN ('recipient', 'payer')),
  ADD COLUMN IF NOT EXISTS settlement_currency TEXT NOT NULL DEFAULT 'NGN'
    CHECK (settlement_currency IN ('NGN', 'USD', 'GBP', 'USDT')),
  ADD COLUMN IF NOT EXISTS total_payable_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS escrow_principal_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS escrow_fee_kobo BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_orders_virtual_account_number
  ON public.orders (virtual_account_number)
  WHERE virtual_account_number IS NOT NULL;

-- 2. Payment Webhook Ledger (Enforces Strict NIBSS Idempotency)
CREATE TABLE IF NOT EXISTS public.payment_webhook_ledger (
  nibss_session_id TEXT PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL,
  amount_kobo BIGINT NOT NULL CHECK (amount_kobo > 0),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payment_webhook_ledger_order_id
  ON public.payment_webhook_ledger (order_id);

-- 3. No-App Local Bike Rider Dispatches (/dispatch/[token])
CREATE TABLE IF NOT EXISTS public.rider_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  dispatch_token TEXT NOT NULL UNIQUE,
  rider_name TEXT NOT NULL,
  rider_phone TEXT NOT NULL,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  dropoff_lat DOUBLE PRECISION,
  dropoff_lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rider_dispatches_order_id
  ON public.rider_dispatches (order_id);

-- 4. Merchant Wallets Reference Table (if not already provisioned)
CREATE TABLE IF NOT EXISTS public.merchant_wallets (
  merchant_id UUID PRIMARY KEY,
  locked_escrow_balance BIGINT NOT NULL DEFAULT 0 CHECK (locked_escrow_balance >= 0),
  available_balance BIGINT NOT NULL DEFAULT 0 CHECK (available_balance >= 0),
  currency TEXT NOT NULL DEFAULT 'NGN',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Atomic 4-Digit Delivery PIN Verification & Escrow Release RPC
-- Uses row-level FOR UPDATE locks to prevent race conditions, double-releases, or brute-force retries.
CREATE OR REPLACE FUNCTION public.verify_rider_pin_and_release(
  p_dispatch_token TEXT,
  p_pin_hash TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_dispatch public.rider_dispatches%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_next_attempts INTEGER;
  v_release_amount BIGINT;
BEGIN
  -- Lock dispatch row first
  SELECT *
  INTO v_dispatch
  FROM public.rider_dispatches
  WHERE dispatch_token = p_dispatch_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'DISPATCH_NOT_FOUND',
      'error', 'Invalid or expired rider dispatch token.'
    );
  END IF;

  -- Lock parent order row atomically
  SELECT *
  INTO v_order
  FROM public.orders
  WHERE id = v_dispatch.order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'ORDER_NOT_FOUND',
      'error', 'Associated order record not found.'
    );
  END IF;

  -- Guard against already released or non-active statuses
  IF v_order.status = 'delivered_released' THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'ALREADY_RELEASED',
      'error', 'Escrow funds have already been released for this order.'
    );
  END IF;

  IF v_order.status NOT IN ('escrow_funded', 'in_transit') THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'INVALID_ORDER_STATUS',
      'error', 'Order is not eligible for PIN release in its current state.'
    );
  END IF;

  -- Guard against PIN lockout
  IF v_order.pin_locked OR v_order.pin_attempts >= 3 THEN
    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'PIN_LOCKED_CONTACT_SUPPORT',
      'pin_attempts', v_order.pin_attempts,
      'pin_locked', TRUE,
      'error', 'Keypad locked after 3 failed PIN attempts. Buyer must confirm manually or contact Mbite Support.'
    );
  END IF;

  -- Verify salted SHA-256 PIN hash
  IF v_order.delivery_pin_hash IS NULL OR v_order.delivery_pin_hash <> p_pin_hash THEN
    v_next_attempts := v_order.pin_attempts + 1;

    UPDATE public.orders
    SET
      pin_attempts = v_next_attempts,
      pin_locked = (v_next_attempts >= 3),
      updated_at = NOW()
    WHERE id = v_order.id;

    IF v_next_attempts >= 3 THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'PIN_LOCKED_CONTACT_SUPPORT',
        'pin_attempts', v_next_attempts,
        'remaining_attempts', 0,
        'pin_locked', TRUE,
        'error', 'PIN_LOCKED_CONTACT_SUPPORT'
      );
    END IF;

    RETURN jsonb_build_object(
      'ok', FALSE,
      'code', 'INVALID_PIN',
      'pin_attempts', v_next_attempts,
      'remaining_attempts', GREATEST(0, 3 - v_next_attempts),
      'pin_locked', FALSE,
      'error', 'Incorrect 4-digit delivery PIN.'
    );
  END IF;

  -- PIN verified: stamp rider dropoff GPS & timestamp
  UPDATE public.rider_dispatches
  SET
    picked_up_at = COALESCE(picked_up_at, NOW()),
    delivered_at = NOW(),
    dropoff_lat = p_lat,
    dropoff_lng = p_lng
  WHERE id = v_dispatch.id;

  -- Mark order as delivered_released
  UPDATE public.orders
  SET
    status = 'delivered_released',
    updated_at = NOW()
  WHERE id = v_order.id;

  -- Atomically move principal from locked_escrow_balance -> available_balance
  v_release_amount := COALESCE(NULLIF(v_order.escrow_principal_kobo, 0), v_order.total_payable_kobo);

  UPDATE public.merchant_wallets
  SET
    locked_escrow_balance = GREATEST(0, locked_escrow_balance - v_release_amount),
    available_balance = available_balance + v_release_amount,
    updated_at = NOW()
  WHERE merchant_id = v_order.merchant_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'code', 'RELEASED',
    'order_id', v_order.id,
    'released_amount_kobo', v_release_amount,
    'delivered_at', NOW(),
    'dropoff_lat', p_lat,
    'dropoff_lng', p_lng
  );
END;
$$;
