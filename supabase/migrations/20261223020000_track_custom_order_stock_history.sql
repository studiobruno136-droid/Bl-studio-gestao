-- Personalized made-to-order products still need real stock tracking.
-- They start with zero stock and zero minimum; production adds available units,
-- and completed sales remove them through the existing stock triggers.
-- This migration also reconstructs missing ledger entries for historical
-- production and completed sales while preserving the actual net balance.

begin;

update public.products
set stock_control_enabled = true,
    updated_at = now()
where code = 'ENC-001'
  and name = 'Quadros Personalizados por Encomenda'
  and production_type = 'proprio'
  and stock_control_enabled is distinct from true;

update public.product_variants pv
set minimum_stock = 0,
    updated_at = now()
from public.products p
where p.id = pv.product_id
  and p.user_id = pv.user_id
  and p.code = 'ENC-001'
  and p.name = 'Quadros Personalizados por Encomenda'
  and p.production_type = 'proprio'
  and pv.minimum_stock is distinct from 0;

-- Backfill production entries that were skipped while stock control was off.
insert into public.stock_movements (
  user_id,
  variant_id,
  movement_type,
  quantity,
  description,
  reference_id
)
select
  pi.user_id,
  pi.variant_id,
  'production',
  pi.quantity_produced,
  'Produção da ordem #' || po.order_number::text || ' (regularização do histórico)',
  pi.id
from public.production_items pi
join public.production_orders po
  on po.id = pi.production_order_id
 and po.user_id = pi.user_id
join public.product_variants pv
  on pv.id = pi.variant_id
 and pv.user_id = pi.user_id
join public.products p
  on p.id = pv.product_id
 and p.user_id = pv.user_id
where p.code = 'ENC-001'
  and p.name = 'Quadros Personalizados por Encomenda'
  and p.production_type = 'proprio'
  and coalesce(pi.quantity_produced, 0) > 0
  and not exists (
    select 1
    from public.stock_movements sm
    where sm.user_id = pi.user_id
      and sm.variant_id = pi.variant_id
      and sm.reference_id = pi.id
      and sm.movement_type = 'production'
  );

-- Backfill completed sales that were also omitted while stock control was off.
-- Aggregate by sale + variant so each pair gets one auditable outgoing movement.
insert into public.stock_movements (
  user_id,
  variant_id,
  movement_type,
  quantity,
  description,
  reference_id
)
select
  s.user_id,
  si.variant_id,
  'sale',
  sum(si.quantity),
  'Venda ' || s.sale_number::text || ' (regularização do histórico)',
  s.id
from public.sales s
join public.sale_items si
  on si.sale_id = s.id
 and si.user_id = s.user_id
join public.product_variants pv
  on pv.id = si.variant_id
 and pv.user_id = si.user_id
join public.products p
  on p.id = pv.product_id
 and p.user_id = pv.user_id
where s.status = 'completed'
  and p.code = 'ENC-001'
  and p.name = 'Quadros Personalizados por Encomenda'
  and p.production_type = 'proprio'
group by s.id, s.user_id, s.sale_number, si.variant_id
having sum(si.quantity) > 0
   and not exists (
     select 1
     from public.stock_movements sm
     where sm.user_id = s.user_id
       and sm.variant_id = si.variant_id
       and sm.reference_id = s.id
       and sm.movement_type = 'sale'
   );

commit;
