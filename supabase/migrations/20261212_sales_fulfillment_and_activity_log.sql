-- Migração do fluxo operacional e histórico de alterações das vendas.
-- Executar no SQL Editor do Supabase antes de habilitar as ações de status.

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'sales_fulfillment_status_check'
      AND conrelid = 'public.sales'::regclass
  ) THEN
    ALTER TABLE public.sales
      ADD CONSTRAINT sales_fulfillment_status_check
      CHECK (fulfillment_status IN ('pending', 'separating', 'ready', 'delivered'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.sales_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  action text NOT NULL,
  previous_value jsonb,
  new_value jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sales_activity_log_sale_created_idx
  ON public.sales_activity_log (sale_id, created_at DESC);

ALTER TABLE public.sales_activity_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sales_activity_log_select_own ON public.sales_activity_log;
CREATE POLICY sales_activity_log_select_own
  ON public.sales_activity_log
  FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS sales_activity_log_insert_own ON public.sales_activity_log;
CREATE POLICY sales_activity_log_insert_own
  ON public.sales_activity_log
  FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.sales s
      WHERE s.id = sale_id
        AND s.user_id = auth.uid()
    )
  );
