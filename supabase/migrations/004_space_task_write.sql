-- 共有タスクの保存トリガーが、参加中スペースを確認できるようにする。
-- 002_shared_spaces.sql と 003_join_rate_limit.sql のあとに SQL Editor で実行する。
-- クライアントは anon key と匿名サインインだけを使う。service_role は使わない。
-- current_member_space_id の実行権限は、クライアントへ戻さない。

create or replace function public.set_space_task()
returns trigger
language plpgsql
security definer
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
security definer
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

revoke all on function public.set_space_task() from public, anon, authenticated;
revoke all on function public.enforce_space_task_limit() from public, anon, authenticated;
