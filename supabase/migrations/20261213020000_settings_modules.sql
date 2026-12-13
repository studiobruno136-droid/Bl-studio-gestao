create table if not exists public.settings_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  default_sales_mode text not null default 'standard' check (default_sales_mode in ('standard','wholesale','event')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.settings_preferences enable row level security;
drop policy if exists settings_preferences_owner_policy on public.settings_preferences;
create policy settings_preferences_owner_policy on public.settings_preferences
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select, insert, update on public.settings_preferences to authenticated;

create table if not exists public.settings_change_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  action text not null,
  entity text,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
create index if not exists settings_change_log_user_created_idx on public.settings_change_log(user_id, created_at desc);
alter table public.settings_change_log enable row level security;
drop policy if exists settings_change_log_select_owner on public.settings_change_log;
create policy settings_change_log_select_owner on public.settings_change_log
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists settings_change_log_insert_owner on public.settings_change_log;
create policy settings_change_log_insert_owner on public.settings_change_log
  for insert to authenticated with check ((select auth.uid()) = user_id);
grant select, insert on public.settings_change_log to authenticated;

create or replace function public.log_settings_change()
returns trigger language plpgsql security invoker set search_path = public
as $$
declare
  v_user_id uuid;
  v_old jsonb;
  v_new jsonb;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_user_id := old.user_id; v_old := to_jsonb(old); v_new := null; v_action := 'Registro removido';
  elsif tg_op = 'INSERT' then
    v_user_id := new.user_id; v_old := null; v_new := to_jsonb(new); v_action := 'Registro criado';
  else
    v_user_id := new.user_id; v_old := to_jsonb(old); v_new := to_jsonb(new); v_action := 'Registro atualizado';
  end if;
  if v_user_id is not null and v_user_id = (select auth.uid()) then
    insert into public.settings_change_log(user_id, category, action, entity, old_values, new_values)
    values (v_user_id,
      case tg_table_name when 'itp_settings' then 'Parâmetros de custos'
        when 'settings_preferences' then 'Preferências do sistema'
        when 'company_settings' then 'Dados da empresa' else 'Equipamentos' end,
      v_action, tg_table_name, v_old, v_new);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists trg_log_itp_settings_change on public.itp_settings;
create trigger trg_log_itp_settings_change after insert or update or delete on public.itp_settings for each row execute function public.log_settings_change();
drop trigger if exists trg_log_preferences_change on public.settings_preferences;
create trigger trg_log_preferences_change after insert or update or delete on public.settings_preferences for each row execute function public.log_settings_change();
drop trigger if exists trg_log_company_settings_change on public.company_settings;
create trigger trg_log_company_settings_change after insert or update or delete on public.company_settings for each row execute function public.log_settings_change();
drop trigger if exists trg_log_equipment_change on public.itp_equipment;
create trigger trg_log_equipment_change after insert or update or delete on public.itp_equipment for each row execute function public.log_settings_change();
