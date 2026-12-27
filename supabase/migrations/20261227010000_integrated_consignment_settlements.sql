-- Atomic consignment settlements: new remittances, returns and payments.
-- This migration is intentionally additive. It does not rewrite historical records.

create table if not exists public.consignment_settlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  settlement_number bigint generated always as identity unique,
  shipment_id uuid references public.consignment_shipments(id) on delete restrict,
  payment_id uuid references public.consignment_payments(id) on delete restrict,
  return_ids uuid[] not null default '{}'::uuid[],
  previous_balance numeric(14,2) not null,
  sent_total numeric(14,2) not null default 0,
  returned_total numeric(14,2) not null default 0,
  payment_total numeric(14,2) not null default 0,
  final_balance numeric(14,2) not null,
  items_snapshot jsonb not null default '[]'::jsonb,
  returns_snapshot jsonb not null default '[]'::jsonb,
  payment_method text,
  payment_date date,
  payment_notes text,
  notes text,
  created_at timestamptz not null default now(),
  constraint consignment_settlements_nonnegative_amounts
    check (sent_total >= 0 and returned_total >= 0 and payment_total >= 0),
  constraint consignment_settlements_payment_method_check
    check (payment_method is null or payment_method = any(array['cash','pix','debit_card','credit_card','transfer','other']))
);

create index if not exists idx_consignment_settlements_user_customer_created
  on public.consignment_settlements(user_id, customer_id, created_at desc);

alter table public.consignment_settlements enable row level security;
drop policy if exists user_consignment_settlements on public.consignment_settlements;
create policy user_consignment_settlements
  on public.consignment_settlements
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
grant select, insert on public.consignment_settlements to authenticated;

-- Prevent every stock-out movement from reducing inventory below zero.
create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  v_delta numeric;
  v_rows integer;
  v_current numeric;
begin
  case
    when new.movement_type in ('entry','return','production','consignment_return') then
      if new.quantity <= 0 then raise exception 'A quantidade deve ser maior que zero'; end if;
      v_delta := new.quantity;
    when new.movement_type in ('sale','consignment_out','withdrawal','loss') then
      if new.quantity <= 0 then raise exception 'A quantidade deve ser maior que zero'; end if;
      v_delta := -new.quantity;
    when new.movement_type = 'adjustment' then
      if new.quantity = 0 then raise exception 'O ajuste não pode ser zero'; end if;
      v_delta := new.quantity;
    else
      raise exception 'Tipo de movimentação inválido';
  end case;

  update public.product_variants
  set stock_quantity = stock_quantity + v_delta,
      updated_at = now()
  where id = new.variant_id
    and user_id = new.user_id
    and stock_quantity + v_delta >= 0;
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    select stock_quantity into v_current
    from public.product_variants
    where id = new.variant_id and user_id = new.user_id
    for update;

    if not found then raise exception 'Variante não encontrada'; end if;
    if v_current + v_delta < 0 then
      raise exception 'Estoque insuficiente para esta movimentação. Disponível: %, solicitado: %',
        v_current, abs(v_delta);
    end if;
  end if;

  return new;
end;
$function$;

-- Keep the existing confirmation path safe too (not only the integrated flow).
create or replace function public.confirm_consignment_shipment(p_shipment_id uuid)
returns void
language plpgsql
set search_path = public
as $function$
declare
  v_user uuid := auth.uid();
  v_shipment public.consignment_shipments%rowtype;
  v_item record;
  v_count integer := 0;
begin
  if v_user is null then raise exception 'Usuário não autenticado'; end if;

  select * into v_shipment
  from public.consignment_shipments
  where id = p_shipment_id and user_id = v_user
  for update;

  if not found then raise exception 'Remessa não encontrada ou sem autorização'; end if;
  if v_shipment.status <> 'draft' or v_shipment.stock_posted_at is not null then
    raise exception 'Esta remessa já foi confirmada ou não está em rascunho';
  end if;

  -- Serialize shipment confirmations with settlements for the same partner.
  perform 1 from public.customers
  where id = v_shipment.customer_id and user_id = v_user
  for update;
  if not found then raise exception 'Loja parceira não encontrada'; end if;

  -- Lock variants in a deterministic order before checking the aggregate quantity.
  perform pv.id
  from public.product_variants pv
  join public.consignment_items ci
    on ci.variant_id = pv.id and ci.user_id = v_user
  where ci.shipment_id = p_shipment_id
  order by pv.id
  for update of pv;

  if exists (
    select 1
    from public.consignment_items ci
    join public.product_variants pv on pv.id = ci.variant_id and pv.user_id = v_user
    where ci.shipment_id = p_shipment_id and ci.user_id = v_user
    group by pv.id, pv.stock_quantity
    having pv.stock_quantity < sum(ci.quantity_sent)
  ) then
    raise exception 'Estoque insuficiente para confirmar esta remessa.';
  end if;

  for v_item in
    select id, variant_id, quantity_sent
    from public.consignment_items
    where shipment_id = p_shipment_id and user_id = v_user
    order by variant_id, id
  loop
    if v_item.quantity_sent <= 0 then
      raise exception 'Quantidade inválida no item %', v_item.id;
    end if;
    insert into public.stock_movements(
      user_id, variant_id, movement_type, quantity, description, reference_id
    ) values (
      v_user, v_item.variant_id, 'consignment_out', v_item.quantity_sent,
      'Envio para loja parceira - remessa ' || p_shipment_id, v_item.id
    );
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then raise exception 'Não é possível confirmar uma remessa sem itens'; end if;

  perform set_config('app.confirming_consignment', 'on', true);
  update public.consignment_shipments
  set status = 'open', stock_posted_at = now()
  where id = p_shipment_id and user_id = v_user;
end;
$function$;

create or replace function public.register_consignment_settlement(
  p_customer_id uuid,
  p_items jsonb default '[]'::jsonb,
  p_returns jsonb default '[]'::jsonb,
  p_payment_amount numeric default 0,
  p_payment_method text default null,
  p_payment_date date default current_date,
  p_payment_notes text default null,
  p_shipment_date date default current_date,
  p_notes text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $function$
declare
  v_user uuid := auth.uid();
  v_return record;
  v_item record;
  v_variant public.product_variants%rowtype;
  v_shipment_id uuid;
  v_payment_id uuid;
  v_settlement_id uuid;
  v_settlement_number bigint;
  v_return_ids uuid[] := '{}'::uuid[];
  v_items_snapshot jsonb := '[]'::jsonb;
  v_returns_snapshot jsonb := '[]'::jsonb;
  v_previous_balance numeric(14,2) := 0;
  v_previous_sent numeric(14,2) := 0;
  v_previous_returned numeric(14,2) := 0;
  v_sent_total numeric(14,2) := 0;
  v_returned_total numeric(14,2) := 0;
  v_payment_total numeric(14,2) := coalesce(p_payment_amount, 0);
  v_final_balance numeric(14,2);
  v_qty numeric;
  v_price numeric;
  v_item_id uuid;
begin
  if v_user is null then raise exception 'Usuário não autenticado'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or p_returns is null or jsonb_typeof(p_returns) <> 'array' then
    raise exception 'Itens enviados e devoluções precisam ser listas válidas';
  end if;
  if v_payment_total < 0 then raise exception 'O pagamento não pode ser negativo'; end if;
  if v_payment_total > 0 and (
    p_payment_method is null or
    p_payment_method not in ('cash','pix','debit_card','credit_card','transfer','other')
  ) then raise exception 'Selecione uma forma de pagamento válida';
  end if;
  if jsonb_array_length(p_items) = 0
     and jsonb_array_length(p_returns) = 0
     and v_payment_total = 0 then
    raise exception 'Informe ao menos um envio, uma devolução ou um pagamento';
  end if;

  -- Serialize all settlements for this partner to prevent concurrent balance races.
  perform 1 from public.customers
  where id = p_customer_id and user_id = v_user and customer_type = 'business'
  for update;
  if not found then raise exception 'Loja parceira não encontrada ou sem autorização'; end if;

  select coalesce(sum(ci.quantity_sent * ci.agreed_unit_price), 0)
  into v_previous_sent
  from public.consignment_shipments cs
  join public.consignment_items ci on ci.shipment_id = cs.id and ci.user_id = v_user
  where cs.customer_id = p_customer_id and cs.user_id = v_user
    and cs.stock_posted_at is not null and cs.status <> 'cancelled';

  select coalesce(sum(cr.quantity_returned * ci.agreed_unit_price), 0)
  into v_previous_returned
  from public.consignment_returns cr
  join public.consignment_items ci on ci.id = cr.consignment_item_id and ci.user_id = v_user
  join public.consignment_shipments cs on cs.id = ci.shipment_id and cs.user_id = v_user
  where cs.customer_id = p_customer_id and cs.stock_posted_at is not null
    and cs.status <> 'cancelled';

  select v_previous_sent - v_previous_returned - coalesce(sum(cp.amount), 0)
  into v_previous_balance
  from public.consignment_payments cp
  where cp.customer_id = p_customer_id and cp.user_id = v_user;

  -- Process returns first: received units may be used in the same new remittance.
  for v_return in
    select (value->>'consignment_item_id')::uuid as item_id,
           (value->>'quantity')::numeric as quantity
    from jsonb_array_elements(p_returns)
  loop
    if v_return.item_id is null or v_return.quantity is null
       or v_return.quantity <= 0 or v_return.quantity <> trunc(v_return.quantity) then
      raise exception 'Quantidade de devolução inválida';
    end if;

    select ci.id, ci.variant_id, ci.quantity_sent, ci.agreed_unit_price,
           cs.shipment_number, cs.customer_id, cs.status, cs.stock_posted_at,
           p.name as product_name, pv.sku, pv.finish, pv.size
    into v_item
    from public.consignment_items ci
    join public.consignment_shipments cs on cs.id = ci.shipment_id and cs.user_id = v_user
    join public.product_variants pv on pv.id = ci.variant_id and pv.user_id = v_user
    join public.products p on p.id = pv.product_id and p.user_id = v_user
    where ci.id = v_return.item_id and ci.user_id = v_user
    for update of ci;

    if not found or v_item.customer_id <> p_customer_id
       or v_item.status <> 'open' or v_item.stock_posted_at is null then
      raise exception 'A devolução deve pertencer a uma remessa aberta desta loja';
    end if;

    if (select coalesce(sum(quantity_sold),0) from public.consignment_sales
        where consignment_item_id = v_return.item_id and user_id = v_user)
       + (select coalesce(sum(quantity_returned),0) from public.consignment_returns
          where consignment_item_id = v_return.item_id and user_id = v_user)
       + v_return.quantity > v_item.quantity_sent then
      raise exception 'A devolução ultrapassa a quantidade ainda disponível na loja';
    end if;

    insert into public.consignment_returns(
      user_id, consignment_item_id, quantity_returned, return_date, notes
    ) values (
      v_user, v_return.item_id, v_return.quantity, coalesce(p_shipment_date, current_date),
      'Devolução registrada no acerto integrado'
    ) returning id into v_item_id;
    v_return_ids := array_append(v_return_ids, v_item_id);
    v_returned_total := v_returned_total + (v_return.quantity * v_item.agreed_unit_price);
    v_returns_snapshot := v_returns_snapshot || jsonb_build_array(jsonb_build_object(
      'consignment_item_id', v_return.item_id,
      'shipment_number', v_item.shipment_number,
      'product_name', v_item.product_name,
      'sku', v_item.sku,
      'finish', v_item.finish,
      'size', v_item.size,
      'quantity', v_return.quantity,
      'unit_price', v_item.agreed_unit_price,
      'line_total', v_return.quantity * v_item.agreed_unit_price
    ));
  end loop;

  if jsonb_array_length(p_items) > 0 then
    -- Reject repeated variants; the interface groups them before submission.
    if (select count(*) from jsonb_array_elements(p_items)) <>
       (select count(distinct (value->>'variant_id')) from jsonb_array_elements(p_items)) then
      raise exception 'Cada variação deve aparecer uma única vez na nova remessa';
    end if;

    -- Validate and lock all selected variants before the shipment is created.
    for v_item in
      select (value->>'variant_id')::uuid as variant_id,
             (value->>'quantity')::numeric as quantity,
             (value->>'agreed_unit_price')::numeric as unit_price
      from jsonb_array_elements(p_items)
      order by (value->>'variant_id')
    loop
      if v_item.variant_id is null or v_item.quantity is null
         or v_item.quantity <= 0 or v_item.quantity <> trunc(v_item.quantity)
         or v_item.unit_price is null or v_item.unit_price < 0 then
        raise exception 'Dados inválidos para um dos quadros enviados';
      end if;

      select pv.* into v_variant
      from public.product_variants pv
      join public.products p on p.id = pv.product_id and p.user_id = v_user
      where pv.id = v_item.variant_id and pv.user_id = v_user
        and p.stock_control_enabled = true
      for update of pv;
      if not found then raise exception 'Variação inválida ou sem controle de estoque'; end if;
      if v_variant.stock_quantity < v_item.quantity then
        raise exception 'Estoque insuficiente para a variação %. Disponível: %, solicitado: %',
          v_variant.sku, v_variant.stock_quantity, v_item.quantity;
      end if;
    end loop;

    insert into public.consignment_shipments(
      user_id, customer_id, status, shipment_date, notes
    ) values (
      v_user, p_customer_id, 'draft', coalesce(p_shipment_date, current_date),
      nullif(trim(coalesce(p_notes,'')), '')
    ) returning id into v_shipment_id;

    for v_item in
      select (value->>'variant_id')::uuid as variant_id,
             (value->>'quantity')::numeric as quantity,
             (value->>'agreed_unit_price')::numeric as unit_price
      from jsonb_array_elements(p_items)
      order by (value->>'variant_id')
    loop
      insert into public.consignment_items(
        user_id, shipment_id, variant_id, quantity_sent, agreed_unit_price, unit_cost_snapshot
      )
      select v_user, v_shipment_id, pv.id, v_item.quantity, v_item.unit_price,
             coalesce(pv.itp_unit_cost, pv.unit_cost, 0)
      from public.product_variants pv
      where pv.id = v_item.variant_id and pv.user_id = v_user;
      v_sent_total := v_sent_total + (v_item.quantity * v_item.unit_price);
    end loop;

    perform public.confirm_consignment_shipment(v_shipment_id);

    select coalesce(jsonb_agg(jsonb_build_object(
      'product_name', p.name, 'sku', pv.sku, 'finish', pv.finish, 'size', pv.size,
      'quantity', ci.quantity_sent, 'unit_price', ci.agreed_unit_price,
      'line_total', ci.quantity_sent * ci.agreed_unit_price
    ) order by p.name, pv.sku), '[]'::jsonb)
    into v_items_snapshot
    from public.consignment_items ci
    join public.product_variants pv on pv.id = ci.variant_id
    join public.products p on p.id = pv.product_id
    where ci.shipment_id = v_shipment_id and ci.user_id = v_user;
  end if;

  if v_payment_total > 0 then
    insert into public.consignment_payments(
      user_id, customer_id, amount, payment_method, payment_date, notes
    ) values (
      v_user, p_customer_id, v_payment_total, p_payment_method,
      coalesce(p_payment_date, current_date), nullif(trim(coalesce(p_payment_notes,'')), '')
    ) returning id into v_payment_id;
  end if;

  v_final_balance := v_previous_balance + v_sent_total - v_returned_total - v_payment_total;

  insert into public.consignment_settlements(
    user_id, customer_id, shipment_id, payment_id, return_ids,
    previous_balance, sent_total, returned_total, payment_total, final_balance,
    items_snapshot, returns_snapshot, payment_method, payment_date, payment_notes, notes
  ) values (
    v_user, p_customer_id, v_shipment_id, v_payment_id, v_return_ids,
    v_previous_balance, v_sent_total, v_returned_total, v_payment_total, v_final_balance,
    v_items_snapshot, v_returns_snapshot,
    case when v_payment_total > 0 then p_payment_method else null end,
    case when v_payment_total > 0 then coalesce(p_payment_date,current_date) else null end,
    case when v_payment_total > 0 then nullif(trim(coalesce(p_payment_notes,'')), '') else null end,
    nullif(trim(coalesce(p_notes,'')), '')
  ) returning id, settlement_number into v_settlement_id, v_settlement_number;

  return jsonb_build_object(
    'id', v_settlement_id,
    'settlement_number', v_settlement_number,
    'shipment_id', v_shipment_id,
    'payment_id', v_payment_id,
    'return_ids', to_jsonb(v_return_ids),
    'previous_balance', v_previous_balance,
    'sent_total', v_sent_total,
    'returned_total', v_returned_total,
    'payment_total', v_payment_total,
    'final_balance', v_final_balance,
    'items_snapshot', v_items_snapshot,
    'returns_snapshot', v_returns_snapshot,
    'payment_method', case when v_payment_total > 0 then p_payment_method else null end,
    'payment_date', case when v_payment_total > 0 then coalesce(p_payment_date,current_date) else null end,
    'payment_notes', case when v_payment_total > 0 then nullif(trim(coalesce(p_payment_notes,'')), '') else null end,
    'notes', nullif(trim(coalesce(p_notes,'')), ''),
    'created_at', now()
  );
end;
$function$;

revoke all on function public.register_consignment_settlement(uuid,jsonb,jsonb,numeric,text,date,text,date,text) from public, anon;
grant execute on function public.register_consignment_settlement(uuid,jsonb,jsonb,numeric,text,date,text,date,text) to authenticated;
