-- 共有スペース。001_tasks.sql のあとに SQL Editor で実行する。
-- 既存の public.tasks と RLS は変更しない。
-- 合言葉は平文保存せず、SHA-256 ハッシュだけを置く。
-- クライアントは anon key と匿名サインインだけを使う。service_role は使わない。
-- Realtime には追加しない。

create extension if not exists pgcrypto with schema extensions;

create table public.shared_spaces (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint shared_spaces_code_hash_len check (char_length(code_hash) = 64)
);

create table public.space_members (
  space_id uuid not null references public.shared_spaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id),
  constraint space_members_one_space unique (user_id)
);

create index space_members_space_id_idx on public.space_members (space_id);

create table public.space_tasks (
  id uuid primary key,
  space_id uuid not null references public.shared_spaces (id) on delete cascade,
  name text not null,
  cycle_interval smallint not null,
  cycle_unit text not null,
  last_cleaned_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint space_tasks_name_len check (char_length(name) between 1 and 40),
  constraint space_tasks_name_bytes check (octet_length(name) <= 160),
  constraint space_tasks_name_chars check (name !~ '[[:cntrl:]]'),
  constraint space_tasks_interval check (cycle_interval between 1 and 99),
  constraint space_tasks_unit check (cycle_unit in ('day', 'week', 'month', 'year')),
  constraint space_tasks_cleaned_on check (
    last_cleaned_on is null
    or (
      last_cleaned_on >= date '1970-01-01'
      and last_cleaned_on <= (timezone('utc', now()))::date + 1
    )
  )
);

create index space_tasks_space_id_idx on public.space_tasks (space_id);

create table public.share_join_attempts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  failed_count integer not null default 0,
  window_started_at timestamptz not null default now()
);

create or replace function public.normalize_share_code(raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  normalized text;
begin
  if raw is null then
    return null;
  end if;
  normalized := lower(regexp_replace(raw, '[^a-zA-Z0-9]', '', 'g'));
  if normalized !~ '^[abcdefghjkmnpqrstuvwxyz23456789]{12}$' then
    return null;
  end if;
  return normalized;
end;
$$;

create or replace function public.hash_share_code(normalized text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(extensions.digest(convert_to(normalized, 'UTF8'), 'sha256'), 'hex');
$$;

create or replace function public.format_share_code(normalized text)
returns text
language sql
immutable
set search_path = public
as $$
  select substr(normalized, 1, 4) || '-' || substr(normalized, 5, 4) || '-' || substr(normalized, 9, 4);
$$;

create or replace function public.generate_share_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  alphabet_len constant integer := 31;
  bytes bytea;
  normalized text;
  idx integer;
  i integer;
begin
  loop
    normalized := '';
    while char_length(normalized) < 12 loop
      bytes := extensions.gen_random_bytes(16);
      for i in 0..15 loop
        exit when char_length(normalized) >= 12;
        idx := get_byte(bytes, i);
        if idx < 248 then
          normalized := normalized || substr(alphabet, (idx % alphabet_len) + 1, 1);
        end if;
      end loop;
    end loop;
    if not exists (
      select 1
      from public.shared_spaces
      where code_hash = public.hash_share_code(normalized)
    ) then
      return normalized;
    end if;
  end loop;
end;
$$;

create or replace function public.current_member_space_id()
returns uuid
language sql
stable
set search_path = public
as $$
  select space_id
  from public.space_members
  where user_id = (select auth.uid());
$$;

create or replace function public.is_space_member(target_space uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.space_members
    where space_id = target_space
      and user_id = (select auth.uid())
  );
$$;

create or replace function public.set_space_task()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  member_space uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  member_space := public.current_member_space_id();
  if member_space is null then
    raise exception 'NOT_IN_SPACE';
  end if;

  if tg_op = 'INSERT' then
    new.space_id := member_space;
    new.created_at := now();
    new.updated_at := now();
  else
    if old.space_id is distinct from member_space then
      raise exception 'NOT_IN_SPACE';
    end if;
    new.space_id := old.space_id;
    new.id := old.id;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;

  return new;
end;
$$;

create or replace function public.enforce_space_task_limit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  existing integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.space_id::text, 1));

  select count(*)
  into existing
  from public.space_tasks
  where space_id = new.space_id;

  if existing >= 50 then
    raise exception 'TASK_LIMIT';
  end if;

  return new;
end;
$$;

create trigger space_tasks_01_set
before insert or update on public.space_tasks
for each row
execute function public.set_space_task();

create trigger space_tasks_02_limit
before insert on public.space_tasks
for each row
execute function public.enforce_space_task_limit();

create or replace function public.leave_space_internal(target_user uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  old_space uuid;
  remaining integer;
begin
  select space_id
  into old_space
  from public.space_members
  where user_id = target_user;

  if old_space is null then
    return;
  end if;

  delete from public.space_members
  where user_id = target_user;

  select count(*)
  into remaining
  from public.space_members
  where space_id = old_space;

  if remaining = 0 then
    delete from public.shared_spaces
    where id = old_space;
  end if;
end;
$$;

create or replace function public.assert_join_rate(target_user uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  attempt public.share_join_attempts%rowtype;
begin
  select *
  into attempt
  from public.share_join_attempts
  where user_id = target_user
  for update;

  if not found then
    return;
  end if;

  if attempt.window_started_at <= now() - interval '15 minutes' then
    update public.share_join_attempts
    set failed_count = 0,
        window_started_at = now()
    where user_id = target_user;
    return;
  end if;

  if attempt.failed_count >= 8 then
    raise exception 'JOIN_RATE_LIMIT';
  end if;
end;
$$;

create or replace function public.record_join_failure(target_user uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  insert into public.share_join_attempts (user_id, failed_count, window_started_at)
  values (target_user, 1, now())
  on conflict (user_id) do update
  set failed_count = case
        when public.share_join_attempts.window_started_at <= now() - interval '15 minutes'
          then 1
        else public.share_join_attempts.failed_count + 1
      end,
      window_started_at = case
        when public.share_join_attempts.window_started_at <= now() - interval '15 minutes'
          then now()
        else public.share_join_attempts.window_started_at
      end;
end;
$$;

create or replace function public.create_shared_space(copy_personal boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  created_count integer;
  normalized text;
  new_space uuid;
  personal_count integer;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if public.current_member_space_id() is not null then
    raise exception 'ALREADY_IN_SPACE';
  end if;

  select count(*)
  into created_count
  from public.shared_spaces
  where created_by = uid;

  if created_count >= 5 then
    raise exception 'SPACE_CREATE_LIMIT';
  end if;

  if copy_personal then
    select count(*)
    into personal_count
    from public.tasks
    where user_id = uid;

    if personal_count > 50 then
      raise exception 'TASK_LIMIT';
    end if;
  end if;

  normalized := public.generate_share_code();

  insert into public.shared_spaces (code_hash, created_by)
  values (public.hash_share_code(normalized), uid)
  returning id into new_space;

  insert into public.space_members (space_id, user_id)
  values (new_space, uid);

  if copy_personal then
    insert into public.space_tasks (
      id,
      space_id,
      name,
      cycle_interval,
      cycle_unit,
      last_cleaned_on,
      created_at,
      updated_at
    )
    select
      gen_random_uuid(),
      new_space,
      name,
      cycle_interval,
      cycle_unit,
      last_cleaned_on,
      created_at,
      updated_at
    from public.tasks
    where user_id = uid
    order by created_at
    limit 50;
  end if;

  return jsonb_build_object(
    'space_id', new_space,
    'code', public.format_share_code(normalized)
  );
end;
$$;

create or replace function public.join_shared_space(code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  normalized text;
  target_space uuid;
  current_space uuid;
  member_count integer;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  perform public.assert_join_rate(uid);

  normalized := public.normalize_share_code(code);
  if normalized is null then
    perform public.record_join_failure(uid);
    raise exception 'INVALID_CODE';
  end if;

  select id
  into target_space
  from public.shared_spaces
  where code_hash = public.hash_share_code(normalized);

  if target_space is null then
    perform public.record_join_failure(uid);
    raise exception 'INVALID_CODE';
  end if;

  current_space := public.current_member_space_id();
  if current_space is not distinct from target_space then
    delete from public.share_join_attempts where user_id = uid;
    return jsonb_build_object('space_id', target_space);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(target_space::text, 2));

  select count(*)
  into member_count
  from public.space_members
  where space_id = target_space;

  if member_count >= 20 then
    raise exception 'SPACE_FULL';
  end if;

  if current_space is not null then
    perform public.leave_space_internal(uid);
  end if;

  insert into public.space_members (space_id, user_id)
  values (target_space, uid);

  delete from public.share_join_attempts where user_id = uid;

  return jsonb_build_object('space_id', target_space);
end;
$$;

create or replace function public.rotate_shared_space_code()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  current_space uuid;
  normalized text;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  current_space := public.current_member_space_id();
  if current_space is null then
    raise exception 'NOT_IN_SPACE';
  end if;

  normalized := public.generate_share_code();

  update public.shared_spaces
  set code_hash = public.hash_share_code(normalized)
  where id = current_space;

  return jsonb_build_object(
    'code', public.format_share_code(normalized)
  );
end;
$$;

create or replace function public.leave_shared_space()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  perform public.leave_space_internal(uid);
end;
$$;

create or replace function public.current_shared_space()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  return public.current_member_space_id();
end;
$$;

alter table public.shared_spaces enable row level security;
alter table public.shared_spaces force row level security;
alter table public.space_members enable row level security;
alter table public.space_members force row level security;
alter table public.space_tasks enable row level security;
alter table public.space_tasks force row level security;
alter table public.share_join_attempts enable row level security;
alter table public.share_join_attempts force row level security;

revoke all on public.shared_spaces from public;
revoke all on public.shared_spaces from anon;
revoke all on public.shared_spaces from authenticated;

revoke all on public.space_members from public;
revoke all on public.space_members from anon;
revoke all on public.space_members from authenticated;
grant select on public.space_members to authenticated;

revoke all on public.space_tasks from public;
revoke all on public.space_tasks from anon;
revoke all on public.space_tasks from authenticated;
grant select, insert, update, delete on public.space_tasks to authenticated;

revoke all on public.share_join_attempts from public;
revoke all on public.share_join_attempts from anon;
revoke all on public.share_join_attempts from authenticated;

create policy space_members_select on public.space_members
for select
to authenticated
using (user_id = (select auth.uid()));

create policy space_tasks_select on public.space_tasks
for select
to authenticated
using (public.is_space_member(space_id));

create policy space_tasks_insert on public.space_tasks
for insert
to authenticated
with check (public.is_space_member(space_id));

create policy space_tasks_update on public.space_tasks
for update
to authenticated
using (public.is_space_member(space_id))
with check (public.is_space_member(space_id));

create policy space_tasks_delete on public.space_tasks
for delete
to authenticated
using (public.is_space_member(space_id));

revoke all on function public.normalize_share_code(text) from public, anon, authenticated;
revoke all on function public.hash_share_code(text) from public, anon, authenticated;
revoke all on function public.format_share_code(text) from public, anon, authenticated;
revoke all on function public.generate_share_code() from public, anon, authenticated;
revoke all on function public.current_member_space_id() from public, anon, authenticated;
revoke all on function public.is_space_member(uuid) from public, anon;
revoke all on function public.set_space_task() from public, anon, authenticated;
revoke all on function public.enforce_space_task_limit() from public, anon, authenticated;
revoke all on function public.leave_space_internal(uuid) from public, anon, authenticated;
revoke all on function public.assert_join_rate(uuid) from public, anon, authenticated;
revoke all on function public.record_join_failure(uuid) from public, anon, authenticated;

revoke all on function public.create_shared_space(boolean) from public, anon;
revoke all on function public.join_shared_space(text) from public, anon;
revoke all on function public.rotate_shared_space_code() from public, anon;
revoke all on function public.leave_shared_space() from public, anon;
revoke all on function public.current_shared_space() from public, anon;

grant execute on function public.is_space_member(uuid) to authenticated;
grant execute on function public.create_shared_space(boolean) to authenticated;
grant execute on function public.join_shared_space(text) to authenticated;
grant execute on function public.rotate_shared_space_code() to authenticated;
grant execute on function public.leave_shared_space() to authenticated;
grant execute on function public.current_shared_space() to authenticated;
