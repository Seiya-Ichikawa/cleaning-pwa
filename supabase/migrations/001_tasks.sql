-- 掃除タスク。SQL Editor に貼って実行する。
-- クライアントは anon key と匿名サインインだけを使う。service_role は使わない。
-- Realtime には追加しない。

create table public.tasks (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  cycle_interval smallint not null,
  cycle_unit text not null,
  last_cleaned_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_name_len check (char_length(name) between 1 and 40),
  constraint tasks_name_bytes check (octet_length(name) <= 160),
  constraint tasks_name_chars check (name !~ '[[:cntrl:]]'),
  constraint tasks_interval check (cycle_interval between 1 and 99),
  constraint tasks_unit check (cycle_unit in ('day', 'week', 'month', 'year')),
  constraint tasks_cleaned_on check (
    last_cleaned_on is null
    or (
      last_cleaned_on >= date '1970-01-01'
      and last_cleaned_on <= (timezone('utc', now()))::date + 1
    )
  )
);

create index tasks_user_id_idx on public.tasks (user_id);

create or replace function public.set_task_owner()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
    new.updated_at := now();
  else
    if old.user_id is distinct from auth.uid() then
      raise exception 'NOT_OWNER';
    end if;
    new.user_id := old.user_id;
    new.id := old.id;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;

  return new;
end;
$$;

create or replace function public.enforce_task_limit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  existing integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));

  select count(*)
  into existing
  from public.tasks
  where user_id = new.user_id;

  if existing >= 50 then
    raise exception 'TASK_LIMIT';
  end if;

  return new;
end;
$$;

create trigger tasks_01_set_owner
before insert or update on public.tasks
for each row
execute function public.set_task_owner();

create trigger tasks_02_limit
before insert on public.tasks
for each row
execute function public.enforce_task_limit();

alter table public.tasks enable row level security;
alter table public.tasks force row level security;

revoke all on public.tasks from public;
revoke all on public.tasks from anon;
grant select, insert, update, delete on public.tasks to authenticated;

revoke all on function public.set_task_owner() from public;
revoke all on function public.set_task_owner() from anon;
revoke all on function public.set_task_owner() from authenticated;
revoke all on function public.enforce_task_limit() from public;
revoke all on function public.enforce_task_limit() from anon;
revoke all on function public.enforce_task_limit() from authenticated;

create policy tasks_select on public.tasks
for select
to authenticated
using (user_id = (select auth.uid()));

create policy tasks_insert on public.tasks
for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy tasks_update on public.tasks
for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy tasks_delete on public.tasks
for delete
to authenticated
using (user_id = (select auth.uid()));
