-- ============================================================================
-- POS bootstrap — business + branch + owner membership for paysync-pos
-- ============================================================================
-- Run this ONCE in the Supabase SQL Editor (it runs as `postgres`, so it
-- bypasses RLS; the client-side bootstrap policy in the migration is the
-- alternative path and is not needed here). Safe to re-run: existing
-- business (matched by slug), branch (matched by code) and owner
-- membership are reused/reactivated, never duplicated.
--
-- BEFORE RUNNING:
--   1. Dashboard → Authentication → Users → Add user: create the owner
--      with email + password and tick "Auto Confirm User".
--   2. Edit the four variables below (owner email, business name,
--      business slug, branch name/code).
--   3. Run the whole file. The final SELECT prints the two UUIDs to put
--      in .env.local / host env:
--        VITE_SUPABASE_BUSINESS_ID=<business_id>
--        VITE_SUPABASE_BRANCH_ID=<branch_id>
--   4. Also set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
--      (Project Settings → API Keys → publishable/anon key), rebuild,
--      then sign in inside the app (Offline Sync → Supabase Sales Sync).
-- ============================================================================

DO $$
DECLARE
  -- ▼▼▼ EDIT THESE ▼▼▼
  v_owner_email   TEXT := 'CHANGE-ME@example.com';  -- Auth user created in step 1
  v_business_name TEXT := 'CHANGE ME Business Name';
  v_business_slug TEXT := 'change-me-business';     -- lowercase, hyphens only
  v_branch_name   TEXT := 'Main Branch';
  v_branch_code   TEXT := 'MAIN';
  -- ▲▲▲ EDIT THESE ▲▲▲

  v_owner_id    UUID;
  v_business_id UUID;
  v_branch_id   UUID;
BEGIN
  IF v_owner_email LIKE 'CHANGE-ME%' OR v_business_name LIKE 'CHANGE ME%' THEN
    RAISE EXCEPTION 'Edit the variables at the top of bootstrap.sql first (owner email, business name/slug).';
  END IF;

  SELECT id INTO v_owner_id
  FROM auth.users
  WHERE lower(email) = lower(btrim(v_owner_email));
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'No Supabase Auth user with email %. Create it first: Dashboard → Authentication → Users → Add user (tick Auto Confirm User).', v_owner_email;
  END IF;

  -- Business: reuse by slug on re-run.
  SELECT id INTO v_business_id FROM public.businesses WHERE slug = v_business_slug;
  IF v_business_id IS NULL THEN
    INSERT INTO public.businesses (name, slug, created_by)
    VALUES (v_business_name, v_business_slug, v_owner_id)
    RETURNING id INTO v_business_id;
  END IF;

  -- Branch: reuse by (business_id, code) on re-run.
  SELECT id INTO v_branch_id
  FROM public.branches
  WHERE business_id = v_business_id AND code = v_branch_code;
  IF v_branch_id IS NULL THEN
    INSERT INTO public.branches (business_id, name, code)
    VALUES (v_business_id, v_branch_name, v_branch_code)
    RETURNING id INTO v_branch_id;
  END IF;

  -- Owner membership, branch_id NULL = all branches. Reactivate if a
  -- previous run (or a manual edit) left it inactive/wrong-roled.
  IF EXISTS (
    SELECT 1 FROM public.memberships
    WHERE business_id = v_business_id AND user_id = v_owner_id AND branch_id IS NULL
  ) THEN
    UPDATE public.memberships
    SET role = 'owner', is_active = TRUE, updated_at = now()
    WHERE business_id = v_business_id AND user_id = v_owner_id AND branch_id IS NULL;
  ELSE
    INSERT INTO public.memberships (business_id, branch_id, user_id, role)
    VALUES (v_business_id, NULL, v_owner_id, 'owner');
  END IF;

  RAISE NOTICE 'Bootstrap done. business_id=% branch_id=% owner=%',
    v_business_id, v_branch_id, v_owner_email;
END $$;

-- The two UUIDs for .env.local / host env (re-runnable on its own once
-- the slug below matches the one used above).
SELECT
  b.id AS business_id,
  br.id AS branch_id,
  'VITE_SUPABASE_BUSINESS_ID=' || b.id AS env_business,
  'VITE_SUPABASE_BRANCH_ID=' || br.id AS env_branch
FROM public.businesses b
JOIN public.branches br ON br.business_id = b.id
WHERE b.slug = 'change-me-business'  -- ← same slug as v_business_slug above
ORDER BY br.created_at
LIMIT 1;
