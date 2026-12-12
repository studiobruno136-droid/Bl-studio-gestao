-- Fix financial account upsert and make sales history mutations atomic.
-- Existing production data was checked for duplicate (user_id, account_type) pairs.

create unique index if not exists financial_accounts_user_id_account_type_key
  on public.financial_accounts (user_id, account_type);

create or replace function public.cancel_draft_sale_with_activity(p_sale_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sale_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.';
  end if;

  update public.sales
     set status = 'cancelled'
   where id = p_sale_id
     and user_id = auth.uid()
     and status = 'draft'
  returning id into v_sale_id;

  if v_sale_id is null then
    raise exception 'Rascunho não encontrado ou não pode ser cancelado.';
  end if;

  insert into public.sales_activity_log
    (user_id, sale_id, action, previous_value, new_value)
  values
    (auth.uid(), v_sale_id, 'draft_sale_cancelled',
     jsonb_build_object('status', 'draft'),
     jsonb_build_object('status', 'cancelled'));
end;
$$;

create or replace function public.update_sale_fulfillment_with_activity(
  p_sale_id uuid,
  p_next_status text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous_status text;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.';
  end if;

  if p_next_status not in ('separating', 'ready', 'delivered') then
    raise exception 'Situação de pedido inválida.';
  end if;

  select coalesce(fulfillment_status, 'pending')
    into v_previous_status
    from public.sales
   where id = p_sale_id
     and user_id = auth.uid()
     and status = 'completed'
   for update;

  if not found then
    raise exception 'Venda não encontrada ou não permite alteração do andamento.';
  end if;

  update public.sales
     set fulfillment_status = p_next_status
   where id = p_sale_id
     and user_id = auth.uid()
     and status = 'completed';

  insert into public.sales_activity_log
    (user_id, sale_id, action, previous_value, new_value)
  values
    (auth.uid(), p_sale_id, 'fulfillment_status_changed',
     jsonb_build_object('fulfillment_status', v_previous_status),
     jsonb_build_object('fulfillment_status', p_next_status));
end;
$$;

create or replace function public.update_sale_payment_method_with_activity(
  p_sale_id uuid,
  p_payment_id uuid,
  p_payment_method text,
  p_payment_channel text,
  p_card_brand text,
  p_fee_rate numeric,
  p_fee_amount numeric,
  p_net_amount numeric,
  p_notes text
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_previous public.sale_payments%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sessão não autenticada.';
  end if;

  select *
    into v_previous
    from public.sale_payments
   where id = p_payment_id
     and sale_id = p_sale_id
     and user_id = auth.uid()
   for update;

  if not found then
    raise exception 'Pagamento não encontrado.';
  end if;

  update public.sale_payments
     set payment_method = p_payment_method,
         payment_channel = p_payment_channel,
         card_brand = p_card_brand,
         fee_rate = p_fee_rate,
         fee_amount = p_fee_amount,
         net_amount = p_net_amount,
         notes = p_notes
   where id = p_payment_id
     and sale_id = p_sale_id
     and user_id = auth.uid();

  insert into public.sales_activity_log
    (user_id, sale_id, action, previous_value, new_value)
  values
    (auth.uid(), p_sale_id, 'payment_method_changed',
     jsonb_build_object(
       'payment_method', v_previous.payment_method,
       'fee_rate', coalesce(v_previous.fee_rate, 0),
       'notes', v_previous.notes
     ),
     jsonb_build_object(
       'payment_method', p_payment_method,
       'fee_rate', p_fee_rate
     ));
end;
$$;

revoke all on function public.cancel_draft_sale_with_activity(uuid) from public, anon;
revoke all on function public.update_sale_fulfillment_with_activity(uuid, text) from public, anon;
revoke all on function public.update_sale_payment_method_with_activity(uuid, uuid, text, text, text, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.cancel_draft_sale_with_activity(uuid) to authenticated;
grant execute on function public.update_sale_fulfillment_with_activity(uuid, text) to authenticated;
grant execute on function public.update_sale_payment_method_with_activity(uuid, uuid, text, text, text, numeric, numeric, numeric, text) to authenticated;
