-- ============================================================================
-- MBITE SECURITY-FIRST PSP WEBHOOK RAILS & ZERO-READ ENCRYPTED SECRET VAULT
-- Migration: 20261123_mbite_psp_vault_and_audit.sql
--
-- Security Invariants:
--   1. Non-sensitive config lives in public.platform_psp_config (singleton row).
--   2. Sensitive PSP secrets & PIN pepper live strictly inside vault.secrets.
--   3. Vault read/write RPCs are REVOKEd from PUBLIC, anon, authenticated and
--      GRANTed exclusively to service_role (Edge Functions only).
--   4. admin_security_audit_logs is append-only (SELECT for super_admin,
--      INSERT for service_role; UPDATE/DELETE disallowed).
-- ============================================================================

-- 0. Enable Supabase Vault extension if not already active
CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Non-Sensitive Singleton PSP Configuration Table
CREATE TABLE IF NOT EXISTS public.platform_psp_config (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  active_provider TEXT NOT NULL DEFAULT 'sandbox'
    CHECK (active_provider IN ('sandbox', 'paystack', 'monnify')),
  paystack_public_key TEXT,
  monnify_contract_code TEXT,
  monnify_base_url TEXT NOT NULL DEFAULT 'https://sandbox.monnify.com'
    CHECK (monnify_base_url IN ('https://sandbox.monnify.com', 'https://api.monnify.com')),
  paystack_secret_last4 TEXT,
  paystack_secret_rotated_at TIMESTAMPTZ,
  monnify_secret_last4 TEXT,
  monnify_secret_rotated_at TIMESTAMPTZ,
  monnify_api_key_last4 TEXT,
  monnify_api_key_rotated_at TIMESTAMPTZ,
  pin_pepper_last4 TEXT,
  pin_pepper_rotated_at TIMESTAMPTZ,
  updated_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default singleton configuration row
INSERT INTO public.platform_psp_config (id, active_provider, monnify_base_url)
VALUES (1, 'sandbox', 'https://sandbox.monnify.com')
ON CONFLICT (id) DO NOTHING;

-- Enable strict Row-Level Security on platform_psp_config
ALTER TABLE public.platform_psp_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_select_psp_config" ON public.platform_psp_config;
CREATE POLICY "super_admin_select_psp_config"
  ON public.platform_psp_config
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
  );

DROP POLICY IF EXISTS "super_admin_update_psp_config" ON public.platform_psp_config;
CREATE POLICY "super_admin_update_psp_config"
  ON public.platform_psp_config
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
  )
  WITH CHECK (
    id = 1
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
  );

-- Block INSERT/DELETE by non-service roles on singleton table
REVOKE INSERT, DELETE ON public.platform_psp_config FROM PUBLIC, anon, authenticated;

-- 2. Immutable Security Audit Log Table
CREATE TABLE IF NOT EXISTS public.admin_security_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_security_audit_logs_created_at
  ON public.admin_security_audit_logs (created_at DESC);

ALTER TABLE public.admin_security_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "super_admin_select_security_audit_logs" ON public.admin_security_audit_logs;
CREATE POLICY "super_admin_select_security_audit_logs"
  ON public.admin_security_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
  );

DROP POLICY IF EXISTS "service_role_insert_security_audit_logs" ON public.admin_security_audit_logs;
CREATE POLICY "service_role_insert_security_audit_logs"
  ON public.admin_security_audit_logs
  FOR INSERT
  TO service_role
  WITH CHECK (TRUE);

-- Enforce strict immutability: no UPDATE or DELETE allowed for any client role
REVOKE INSERT, UPDATE, DELETE ON public.admin_security_audit_logs FROM PUBLIC, anon, authenticated;
GRANT INSERT ON public.admin_security_audit_logs TO service_role;

-- 3. Service-Role-Only Supabase Vault Helpers
-- Upserts a named secret in vault.secrets (allowlisted keys only)
CREATE OR REPLACE FUNCTION public.private_upsert_psp_secret(
  p_name TEXT,
  p_secret TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_existing_id UUID;
BEGIN
  IF p_name NOT IN (
    'PAYSTACK_SECRET_KEY',
    'MONNIFY_SECRET_KEY',
    'MONNIFY_API_KEY',
    'PIN_PEPPER'
  ) THEN
    RAISE EXCEPTION 'Disallowed secret key name: %', p_name
      USING ERRCODE = '22023';
  END IF;

  IF p_secret IS NULL OR LENGTH(TRIM(p_secret)) < 8 THEN
    RAISE EXCEPTION 'Secret value must be at least 8 characters'
      USING ERRCODE = '22023';
  END IF;

  SELECT id
    INTO v_existing_id
  FROM vault.secrets
  WHERE name = p_name
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    PERFORM vault.update_secret(
      v_existing_id,
      TRIM(p_secret),
      p_name,
      'Mbite Zero-Read Encrypted PSP Secret'
    );
  ELSE
    PERFORM vault.create_secret(
      TRIM(p_secret),
      p_name,
      'Mbite Zero-Read Encrypted PSP Secret'
    );
  END IF;
END;
$$;

-- Reads a decrypted secret exclusively for backend Edge Functions (service_role)
CREATE OR REPLACE FUNCTION public.private_get_psp_secret(
  p_name TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault
AS $$
DECLARE
  v_secret TEXT;
BEGIN
  IF p_name NOT IN (
    'PAYSTACK_SECRET_KEY',
    'MONNIFY_SECRET_KEY',
    'MONNIFY_API_KEY',
    'PIN_PEPPER'
  ) THEN
    RAISE EXCEPTION 'Disallowed secret key name: %', p_name
      USING ERRCODE = '22023';
  END IF;

  SELECT decrypted_secret
    INTO v_secret
  FROM vault.decrypted_secrets
  WHERE name = p_name
  LIMIT 1;

  RETURN v_secret;
END;
$$;

-- CRITICAL VAULT ISOLATION: Revoke from PUBLIC, anon, authenticated; grant ONLY to service_role
REVOKE ALL ON FUNCTION public.private_upsert_psp_secret(TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.private_upsert_psp_secret(TEXT, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION public.private_get_psp_secret(TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.private_get_psp_secret(TEXT)
  TO service_role;
