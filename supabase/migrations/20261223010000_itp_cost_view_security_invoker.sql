-- Protect internal ITP cost calculations with the caller's RLS context.
-- The view contains material costs, labor rates, equipment costs and margins.
-- security_invoker makes PostgreSQL check permissions and RLS policies as the
-- authenticated caller instead of the view owner.
--
-- All underlying tables used by this view have RLS enabled and owner-scoped
-- policies (user_id = auth.uid()). Keep direct access limited to signed-in users.

ALTER VIEW public.itp_variant_cost_calculation
  SET (security_invoker = true);

REVOKE ALL PRIVILEGES
  ON TABLE public.itp_variant_cost_calculation
  FROM PUBLIC, anon;

GRANT SELECT
  ON TABLE public.itp_variant_cost_calculation
  TO authenticated;
