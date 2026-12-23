-- Isolated PostgreSQL fixture for the real ITP cost-view security migration.
-- This database is created only inside the GitHub Actions PostgreSQL service.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;

GRANT USAGE ON SCHEMA public TO anon, authenticated;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO authenticated;

CREATE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;

CREATE TABLE public.itp_cost_security_fixture (
  user_id uuid NOT NULL,
  variant text NOT NULL,
  unit_cost numeric(12,2) NOT NULL
);
ALTER TABLE public.itp_cost_security_fixture ENABLE ROW LEVEL SECURITY;
CREATE POLICY itp_cost_security_fixture_owner_select
  ON public.itp_cost_security_fixture
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
GRANT SELECT ON public.itp_cost_security_fixture TO authenticated;

INSERT INTO public.itp_cost_security_fixture (user_id, variant, unit_cost) VALUES
  ('11111111-1111-4111-8111-111111111111', 'A-TEST', 12.34),
  ('22222222-2222-4222-8222-222222222222', 'B-TEST', 98.76);

-- Deliberately create the view with PostgreSQL's default owner-context behavior.
CREATE VIEW public.itp_variant_cost_calculation AS
SELECT user_id, variant, unit_cost
FROM public.itp_cost_security_fixture;

-- Apply the exact migration included in PR 90.
\ir ../../supabase/migrations/20261223010000_itp_cost_view_security_invoker.sql

-- Verify the migration actually switched the view to caller permissions.
DO $$
BEGIN
  IF NOT (
    SELECT COALESCE(reloptions, ARRAY[]::text[]) @> ARRAY['security_invoker=true']
    FROM pg_class
    WHERE oid = 'public.itp_variant_cost_calculation'::regclass
  ) THEN
    RAISE EXCEPTION 'FAIL: view is not configured with security_invoker=true';
  END IF;

  IF has_table_privilege('anon', 'public.itp_variant_cost_calculation', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL: anon still has SELECT on the ITP cost view';
  END IF;

  IF NOT has_table_privilege('authenticated', 'public.itp_variant_cost_calculation', 'SELECT') THEN
    RAISE EXCEPTION 'FAIL: authenticated lost SELECT on the ITP cost view';
  END IF;
END
$$;

-- Anonymous access must fail with insufficient_privilege.
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM 1 FROM public.itp_variant_cost_calculation;
    RAISE EXCEPTION 'FAIL: anon unexpectedly queried the ITP cost view';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS: anon is denied access to the ITP cost view';
  END;
END
$$;
RESET ROLE;

-- User A must see only A's cost data.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
DO $$
DECLARE visible_count integer;
DECLARE visible_variant text;
BEGIN
  SELECT count(*), min(variant)
    INTO visible_count, visible_variant
    FROM public.itp_variant_cost_calculation;

  IF visible_count <> 1 OR visible_variant <> 'A-TEST' THEN
    RAISE EXCEPTION 'FAIL: user A saw unexpected rows (count %, variant %)', visible_count, visible_variant;
  END IF;
  RAISE NOTICE 'PASS: user A sees only their own ITP cost row';
END
$$;

-- Switch JWT subject to user B in the same isolated session and prove separation.
SELECT set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false);
DO $$
DECLARE visible_count integer;
DECLARE visible_variant text;
BEGIN
  SELECT count(*), min(variant)
    INTO visible_count, visible_variant
    FROM public.itp_variant_cost_calculation;

  IF visible_count <> 1 OR visible_variant <> 'B-TEST' THEN
    RAISE EXCEPTION 'FAIL: user B saw unexpected rows (count %, variant %)', visible_count, visible_variant;
  END IF;
  RAISE NOTICE 'PASS: user B sees only their own ITP cost row';
END
$$;
RESET ROLE;

-- The database owner can still inspect both rows for administrative maintenance.
DO $$
DECLARE visible_count integer;
BEGIN
  SELECT count(*) INTO visible_count
  FROM public.itp_variant_cost_calculation;

  IF visible_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: owner expected 2 fixture rows, received %', visible_count;
  END IF;
  RAISE NOTICE 'PASS: database owner retains administrative visibility';
END
$$;

SELECT 'PASS: all isolated ITP cost-view security checks completed' AS result;
