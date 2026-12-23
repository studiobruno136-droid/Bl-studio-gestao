-- Isolated regression test for personalized made-to-order stock history.
-- Runs only in the disposable PostgreSQL service created by GitHub Actions.

CREATE TABLE public.products (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  code text NOT NULL,
  name text NOT NULL,
  production_type text NOT NULL,
  stock_control_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES public.products(id),
  sku text NOT NULL,
  stock_quantity numeric(12,2) NOT NULL DEFAULT 0,
  minimum_stock numeric(12,2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.production_orders (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  order_number integer NOT NULL,
  status text NOT NULL
);

CREATE TABLE public.production_items (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  production_order_id uuid NOT NULL REFERENCES public.production_orders(id),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  quantity_produced numeric(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE public.sales (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  sale_number integer NOT NULL,
  status text NOT NULL
);

CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  sale_id uuid NOT NULL REFERENCES public.sales(id),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  quantity numeric(12,2) NOT NULL
);

CREATE TABLE public.stock_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  movement_type text NOT NULL,
  quantity numeric(12,2) NOT NULL,
  description text,
  reference_id uuid
);

CREATE FUNCTION public.apply_stock_movement()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_delta numeric;
BEGIN
  IF NEW.movement_type IN ('entry', 'return', 'production', 'consignment_return') THEN
    v_delta := NEW.quantity;
  ELSIF NEW.movement_type IN ('sale', 'consignment_out', 'withdrawal', 'loss') THEN
    v_delta := -NEW.quantity;
  ELSIF NEW.movement_type = 'adjustment' THEN
    v_delta := NEW.quantity;
  ELSE
    RAISE EXCEPTION 'unsupported movement type: %', NEW.movement_type;
  END IF;

  UPDATE public.product_variants
     SET stock_quantity = stock_quantity + v_delta,
         updated_at = now()
   WHERE id = NEW.variant_id
     AND user_id = NEW.user_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_apply_stock_movement
AFTER INSERT ON public.stock_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

INSERT INTO public.products (id, user_id, code, name, production_type, stock_control_enabled)
VALUES (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '11111111-1111-4111-8111-111111111111',
  'ENC-001',
  'Quadros Personalizados por Encomenda',
  'proprio',
  false
);

INSERT INTO public.product_variants (id, user_id, product_id, sku, stock_quantity, minimum_stock)
VALUES (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  '11111111-1111-4111-8111-111111111111',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'ENC-001-01',
  0,
  100
);

INSERT INTO public.production_orders (id, user_id, order_number, status)
VALUES (
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  '11111111-1111-4111-8111-111111111111',
  4,
  'delivered'
);

INSERT INTO public.production_items (id, user_id, production_order_id, variant_id, quantity_produced)
VALUES (
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  '11111111-1111-4111-8111-111111111111',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  5
);

INSERT INTO public.sales (id, user_id, sale_number, status)
VALUES (
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  '11111111-1111-4111-8111-111111111111',
  1,
  'completed'
);

INSERT INTO public.sale_items (id, user_id, sale_id, variant_id, quantity)
VALUES (
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  '11111111-1111-4111-8111-111111111111',
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  5
);

-- Apply the exact migration under test.
\ir ../../supabase/migrations/20261223020000_track_custom_order_stock_history.sql

DO $$
DECLARE
  v_enabled boolean;
  v_stock numeric;
  v_minimum numeric;
  v_production_count integer;
  v_sale_count integer;
  v_production_quantity numeric;
  v_sale_quantity numeric;
BEGIN
  SELECT p.stock_control_enabled, pv.stock_quantity, pv.minimum_stock
    INTO v_enabled, v_stock, v_minimum
  FROM public.products p
  JOIN public.product_variants pv ON pv.product_id = p.id
  WHERE p.code = 'ENC-001';

  IF v_enabled IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'FAIL: personalized product was not enabled for stock tracking';
  END IF;
  IF v_minimum <> 0 THEN
    RAISE EXCEPTION 'FAIL: migration changed the zero minimum stock';
  END IF;
  IF v_stock <> 0 THEN
    RAISE EXCEPTION 'FAIL: expected net stock 0 after producing and selling 5, got %', v_stock;
  END IF;

  SELECT count(*), coalesce(sum(quantity), 0)
    INTO v_production_count, v_production_quantity
  FROM public.stock_movements
  WHERE movement_type = 'production'
    AND reference_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

  SELECT count(*), coalesce(sum(quantity), 0)
    INTO v_sale_count, v_sale_quantity
  FROM public.stock_movements
  WHERE movement_type = 'sale'
    AND reference_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

  IF v_production_count <> 1 OR v_production_quantity <> 5 THEN
    RAISE EXCEPTION 'FAIL: expected one production entry of 5; got count %, quantity %', v_production_count, v_production_quantity;
  END IF;
  IF v_sale_count <> 1 OR v_sale_quantity <> 5 THEN
    RAISE EXCEPTION 'FAIL: expected one sale exit of 5; got count %, quantity %', v_sale_count, v_sale_quantity;
  END IF;
END
$$;

-- Re-running the migration must not duplicate ledger entries or change the balance.
\ir ../../supabase/migrations/20261223020000_track_custom_order_stock_history.sql

DO $$
DECLARE
  v_count integer;
  v_stock numeric;
BEGIN
  SELECT count(*) INTO v_count FROM public.stock_movements;
  SELECT stock_quantity INTO v_stock
  FROM public.product_variants
  WHERE sku = 'ENC-001-01';

  IF v_count <> 2 THEN
    RAISE EXCEPTION 'FAIL: migration is not idempotent; expected 2 movements, got %', v_count;
  END IF;
  IF v_stock <> 0 THEN
    RAISE EXCEPTION 'FAIL: idempotent rerun changed stock; expected 0, got %', v_stock;
  END IF;
END
$$;

SELECT 'PASS: personalized production and sale history is complete and idempotent' AS result;
