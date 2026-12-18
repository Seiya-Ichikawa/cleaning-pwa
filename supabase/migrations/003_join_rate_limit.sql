-- 共有参加の失敗回数を残す。002_shared_spaces.sql のあとに SQL Editor で実行する。
-- 無効な合言葉では例外を投げず JSON を返す。例外だと失敗回数の更新が巻き戻る。
-- クライアントは anon key と匿名サインインだけを使う。service_role は使わない。

drop function if exists public.assert_join_rate(uuid);

create function public.assert_join_rate(target_user uuid)
returns boolean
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
    return true;
  end if;

  if attempt.window_started_at <= now() - interval '15 minutes' then
    update public.share_join_attempts
    set failed_count = 0,
        window_started_at = now()
    where user_id = target_user;
    return true;
  end if;

  if attempt.failed_count >= 8 then
    return false;
  end if;

  return true;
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

  if not public.assert_join_rate(uid) then
    return jsonb_build_object('ok', false, 'error', 'JOIN_RATE_LIMIT');
  end if;

  normalized := public.normalize_share_code(code);
  if normalized is null then
    perform public.record_join_failure(uid);
    return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
  end if;

  select id
  into target_space
  from public.shared_spaces
  where code_hash = public.hash_share_code(normalized);

  if target_space is null then
    perform public.record_join_failure(uid);
    return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
  end if;

  current_space := public.current_member_space_id();
  if current_space is not distinct from target_space then
    delete from public.share_join_attempts where user_id = uid;
    return jsonb_build_object('ok', true, 'space_id', target_space);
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

  return jsonb_build_object('ok', true, 'space_id', target_space);
end;
$$;

revoke all on function public.assert_join_rate(uuid) from public, anon, authenticated;
revoke all on function public.join_shared_space(text) from public, anon;
grant execute on function public.join_shared_space(text) to authenticated;
