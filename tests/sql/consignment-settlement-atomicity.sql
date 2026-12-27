\set ON_ERROR_STOP on

-- Disposable PostgreSQL 17 fixture. No production database or customer data is used.
create schema auth;
create table auth.users (id uuid primary key);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon; end if;
end $$;

create table public.customers (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  name text not null,
  customer_type text not null default 'business'
);
create table public.products (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  name text not null,
  stock_control_enabled boolean not null default true
);
create table public.product_variants (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  product_id uuid not null references public.products(id),
  sku text not null,
  finish text,
  size text,
  stock_quantity numeric not null default 0,
  updated_at timestamptz not null default now(),
  unit_cost numeric not null default 0,
  itp_unit_cost numeric
);
create table public.consignment_shipments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  customer_id uuid not null references public.customers(id),
  shipment_number bigint generated always as identity,
  status text not null default 'draft',
  shipment_date date not null default current_date,
  notes text,
  stock_posted_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.consignment_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  shipment_id uuid not null references public.consignment_shipments(id),
  variant_id uuid not null references public.product_variants(id),
  quantity_sent numeric not null check (quantity_sent > 0),
  agreed_unit_price numeric not null check (agreed_unit_price >= 0),
  unit_cost_snapshot numeric not null default 0
);
create table public.consignment_sales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  consignment_item_id uuid not null references public.consignment_items(id),
  quantity_sold numeric not null check (quantity_sold > 0),
  unit_price_snapshot numeric not null default 0,
  sale_date date not null default current_date
);
create table public.consignment_returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  consignment_item_id uuid not null references public.consignment_items(id),
  quantity_returned numeric not null check (quantity_returned > 0),
  return_date date not null default current_date,
  notes text
);
create table public.consignment_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  customer_id uuid not null references public.customers(id),
  amount numeric not null check (amount > 0),
  payment_method text not null,
  payment_date date not null default current_date,
  notes text
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  variant_id uuid not null references public.product_variants(id),
  movement_type text not null,
  quantity numeric not null,
  description text,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create or replace function public.apply_stock_movement()
returns trigger language plpgsql as $mock$ begin return new; end $mock$;
create trigger trg_apply_stock_movement after insert on public.stock_movements
for each row execute function public.apply_stock_movement();

create or replace function public.guard_consignment_item_draft()
returns trigger language plpgsql as $$
declare v_status text;
begin
  if new.user_id <> auth.uid() then raise exception 'Usuário inválido'; end if;
  select status into v_status from public.consignment_shipments
  where id=new.shipment_id and user_id=new.user_id for update;
  if not found or v_status <> 'draft' then raise exception 'Somente rascunhos aceitam itens'; end if;
  return new;
end $$;
create trigger trg_guard_consignment_item_draft
before insert on public.consignment_items
for each row execute function public.guard_consignment_item_draft();

create or replace function public.guard_consignment_shipment_confirmation()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status or new.stock_posted_at is distinct from old.stock_posted_at then
    if current_setting('app.confirming_consignment', true) is distinct from 'on' then
      raise exception 'Use a função de confirmação';
    end if;
    if old.status <> 'draft' or new.status <> 'open' or old.stock_posted_at is not null or new.stock_posted_at is null then
      raise exception 'Transição inválida';
    end if;
  end if;
  return new;
end $$;
create trigger trg_guard_consignment_shipment_confirmation
before update of status, stock_posted_at on public.consignment_shipments
for each row execute function public.guard_consignment_shipment_confirmation();

create or replace function public.validate_consignment_return()
returns trigger language plpgsql as $$
declare v_sent numeric; v_sold numeric; v_returned numeric; v_status text; v_owner uuid;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then raise exception 'Usuário inválido'; end if;
  select ci.quantity_sent,ci.user_id,cs.status into v_sent,v_owner,v_status
  from public.consignment_items ci join public.consignment_shipments cs on cs.id=ci.shipment_id
  where ci.id=new.consignment_item_id for update of ci;
  if not found or v_owner <> auth.uid() or v_status <> 'open' then raise exception 'Remessa não está aberta'; end if;
  select coalesce(sum(quantity_sold),0) into v_sold from public.consignment_sales where consignment_item_id=new.consignment_item_id;
  select coalesce(sum(quantity_returned),0) into v_returned from public.consignment_returns where consignment_item_id=new.consignment_item_id;
  if v_sold+v_returned+new.quantity_returned>v_sent then raise exception 'Devolução ultrapassa o saldo disponível'; end if;
  return new;
end $$;
create trigger trg_validate_consignment_return before insert on public.consignment_returns
for each row execute function public.validate_consignment_return();

create or replace function public.apply_consignment_return()
returns trigger language plpgsql as $$
declare v_variant uuid;
begin
  select variant_id into v_variant from public.consignment_items
  where id=new.consignment_item_id and user_id=new.user_id;
  insert into public.stock_movements(user_id,variant_id,movement_type,quantity,description,reference_id)
  values(new.user_id,v_variant,'consignment_return',new.quantity_returned,'Devolução da loja',new.id);
  return new;
end $$;
create trigger trg_apply_consignment_return after insert on public.consignment_returns
for each row execute function public.apply_consignment_return();

grant usage on schema public,auth to authenticated;
grant execute on function auth.uid() to authenticated;
grant all on all tables in schema public to authenticated;
grant select on auth.users to authenticated;

insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111');
insert into public.customers(id,user_id,name,customer_type)
values ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Loja Teste','business');
insert into public.products(id,user_id,name,stock_control_enabled)
values ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','Quadro Teste',true);
insert into public.product_variants(id,user_id,product_id,sku,finish,size,stock_quantity,unit_cost,itp_unit_cost)
values ('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','33333333-3333-4333-8333-333333333333','QD-TEST-01','Normal','A4',10,5,5);

insert into public.consignment_shipments(id,user_id,customer_id,status,shipment_date,stock_posted_at)
values ('55555555-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','draft',current_date,null);
insert into public.consignment_items(id,user_id,shipment_id,variant_id,quantity_sent,agreed_unit_price,unit_cost_snapshot)
values ('66666666-6666-4666-8666-666666666666','11111111-1111-4111-8111-111111111111','55555555-5555-4555-8555-555555555555','44444444-4444-4444-8444-444444444444',10,12,5);
select set_config('app.confirming_consignment','on',false);
update public.consignment_shipments set status='open',stock_posted_at=now()
where id='55555555-5555-4555-8555-555555555555';
insert into public.consignment_sales(user_id,consignment_item_id,quantity_sold,unit_price_snapshot)
values ('11111111-1111-4111-8111-111111111111','66666666-6666-4666-8666-666666666666',2,12);
insert into public.consignment_payments(user_id,customer_id,amount,payment_method)
values ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',12,'pix');

\ir ../../supabase/migrations/20261227010000_integrated_consignment_settlements.sql

set request.jwt.claim.sub = '11111111-1111-4111-8111-111111111111';
set role authenticated;

do $$
declare v_result jsonb;
begin
  v_result := public.register_consignment_settlement(
    '22222222-2222-4222-8222-222222222222',
    '[{"variant_id":"44444444-4444-4444-8444-444444444444","quantity":2,"agreed_unit_price":12}]'::jsonb,
    '[{"consignment_item_id":"66666666-6666-4666-8666-666666666666","quantity":1}]'::jsonb,
    10, 'pix', current_date, 'Teste de pagamento', current_date, 'Acerto de teste'
  );
  if (v_result->>'previous_balance')::numeric <> 108 then raise exception 'Saldo anterior incorreto: %',v_result->>'previous_balance'; end if;
  if (v_result->>'sent_total')::numeric <> 24 then raise exception 'Total enviado incorreto'; end if;
  if (v_result->>'returned_total')::numeric <> 12 then raise exception 'Total devolvido incorreto'; end if;
  if (v_result->>'payment_total')::numeric <> 10 then raise exception 'Pagamento incorreto'; end if;
  if (v_result->>'final_balance')::numeric <> 110 then raise exception 'Saldo final incorreto: %',v_result->>'final_balance'; end if;
  if jsonb_array_length(v_result->'items_snapshot') <> 1 then raise exception 'Snapshot dos envios ausente'; end if;
  if jsonb_array_length(v_result->'returns_snapshot') <> 1 then raise exception 'Snapshot das devoluções ausente'; end if;
end $$;

do $$
declare v_stock numeric; v_count integer;
begin
  select stock_quantity into v_stock from public.product_variants where id='44444444-4444-4444-8444-444444444444';
  if v_stock <> 9 then raise exception 'Estoque incorreto após devolução e novo envio: %',v_stock; end if;
  select count(*) into v_count from public.stock_movements;
  if v_count <> 2 then raise exception 'Esperadas duas movimentações de estoque, recebidas %',v_count; end if;
  select count(*) into v_count from public.consignment_settlements;
  if v_count <> 1 then raise exception 'Esperado um acerto registrado, recebido %',v_count; end if;
end $$;

-- A falha por estoque insuficiente precisa reverter qualquer gravação da operação.
update public.product_variants set stock_quantity=0 where id='44444444-4444-4444-8444-444444444444';
do $$
declare v_count integer;
begin
  begin
    perform public.register_consignment_settlement(
      '22222222-2222-4222-8222-222222222222',
      '[{"variant_id":"44444444-4444-4444-8444-444444444444","quantity":1,"agreed_unit_price":12}]'::jsonb,
      '[]'::jsonb, 0, null, current_date, null, current_date, 'Deve falhar'
    );
    raise exception 'A operação deveria ter falhado por falta de estoque';
  exception when others then
    if sqlerrm = 'A operação deveria ter falhado por falta de estoque' then raise; end if;
    if sqlerrm not like 'Estoque insuficiente%' then raise; end if;
  end;
  select count(*) into v_count from public.consignment_settlements;
  if v_count <> 1 then raise exception 'Falha parcial: o acerto foi gravado apesar do erro'; end if;
end $$;

-- A proteção de estoque também deve bloquear uma saída direta de qualquer módulo.
do $block$
declare v_stock numeric; v_count integer;
begin
  begin
    insert into public.stock_movements(user_id,variant_id,movement_type,quantity,description)
    values ('11111111-1111-4111-8111-111111111111','44444444-4444-4444-8444-444444444444','sale',1,'Saída que não pode ocorrer');
    raise exception 'A saída deveria ter falhado por falta de estoque';
  exception when others then
    if sqlerrm = 'A saída deveria ter falhado por falta de estoque' then raise; end if;
    if sqlerrm not like 'Estoque insuficiente%' then raise; end if;
  end;
  select stock_quantity into v_stock from public.product_variants where id='44444444-4444-4444-8444-444444444444';
  select count(*) into v_count from public.stock_movements;
  if v_stock <> 0 or v_count <> 2 then raise exception 'A saída inválida alterou o estoque ou o histórico'; end if;
end $block$;

-- Devolução acima do saldo físico também precisa falhar sem gravar parcialmente.
do $block$
declare v_count integer;
begin
  begin
    perform public.register_consignment_settlement(
      '22222222-2222-4222-8222-222222222222',
      '[]'::jsonb,
      '[{"consignment_item_id":"66666666-6666-4666-8666-666666666666","quantity":99}]'::jsonb,
      0, null, current_date, null, current_date, 'Deve falhar'
    );
    raise exception 'A operação deveria ter falhado por devolução excessiva';
  exception when others then
    if sqlerrm = 'A operação deveria ter falhado por devolução excessiva' then raise; end if;
    if sqlerrm not like 'A devolução ultrapassa%' then raise; end if;
  end;
  select count(*) into v_count from public.consignment_returns;
  if v_count <> 1 then raise exception 'Devolução inválida foi gravada'; end if;
  select count(*) into v_count from public.consignment_settlements;
  if v_count <> 1 then raise exception 'Acerto inválido foi gravado'; end if;
end $block$;

-- A sobra de pagamento vira crédito para o próximo acerto.
do $$
declare v_result jsonb;
begin
  v_result := public.register_consignment_settlement(
    '22222222-2222-4222-8222-222222222222',
    '[]'::jsonb, '[]'::jsonb, 999, 'pix', current_date, null, current_date, 'Pagamento excedente'
  );
  if (v_result->>'final_balance')::numeric >= 0 then raise exception 'Pagamento excedente deveria gerar crédito'; end if;
end $$;

reset role;
insert into auth.users(id) values ('99999999-9999-4999-8999-999999999999');
set request.jwt.claim.sub = '99999999-9999-4999-8999-999999999999';
set role authenticated;
do $block$
declare v_count integer;
begin
  select count(*) into v_count from public.consignment_settlements;
  if v_count <> 0 then raise exception 'RLS permitiu visualizar acertos de outro usuário'; end if;
end $block$;
reset role;
select 'Consignment settlement SQL tests passed' as result;
