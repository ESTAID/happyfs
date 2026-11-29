create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid() and status = 'active');
$$;

create function public.assert_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() then
    raise exception '승인된 회원만 할 수 있어요' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create function public.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members where id = auth.uid() and status = 'active' and is_admin) then
    raise exception '관리자만 할 수 있어요' using errcode = '42501';
  end if;
end $$;

create function public.fail(p_message text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '%', p_message using errcode = 'P0001';
end $$;

create function public.log_change(p_match uuid, p_action text, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.change_log(match_id, actor_id, action, before, after)
  values (p_match, auth.uid(), p_action, p_before, p_after);
$$;

-- 경기 행을 잠그고 허용된 상태인지 확인한다.
create function public.lock_match(p_match uuid, p_statuses text[]) returns public.matches
language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  select * into m from public.matches where id = p_match for update;
  if not found then
    perform public.fail('경기를 찾을 수 없어요');
  end if;
  if not (m.status = any (p_statuses)) then
    perform public.fail('지금 경기 상태에서는 할 수 없어요. 화면을 새로고침해 주세요');
  end if;
  return m;
end $$;

create function public.request_join(p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;
  select status into v_status from public.members where id = auth.uid() for update;
  if v_status in ('active', 'inactive') then
    perform public.fail('이미 가입했거나 비활성화된 계정이에요');
  end if;
  insert into public.members(id, name) values (auth.uid(), btrim(p_name))
  on conflict (id) do update set name = excluded.name where public.members.status = 'pending';
end $$;

create function public.approve_member(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_member();
  update public.members set status = 'active' where id = p_id and status = 'pending';
  if not found then
    perform public.fail('가입 대기 중인 사람이 아니에요');
  end if;
  perform public.log_change(null, 'approve_member', null, jsonb_build_object('id', p_id));
end $$;

create function public.bootstrap_member(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lock table public.members in share row exclusive mode;
  if exists (select 1 from public.members where status = 'active') then
    perform public.fail('이미 회원이 있어요. 기존 회원에게 승인을 요청해 주세요');
  end if;
  update public.members set status = 'active', is_admin = true where id = p_id and status = 'pending';
  if not found then
    perform public.fail('가입 대기 중인 사람이 아니에요');
  end if;
end $$;

create function public.rename_member(p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform public.assert_member();
  select name into v_old from public.members where id = p_id for update;
  if not found then
    perform public.fail('회원을 찾을 수 없어요');
  end if;
  update public.members set name = btrim(p_name) where id = p_id;
  perform public.log_change(null, 'rename_member',
    jsonb_build_object('id', p_id, 'name', v_old), jsonb_build_object('id', p_id, 'name', btrim(p_name)));
end $$;

create function public.set_member_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_admin boolean;
begin
  lock table public.members in share row exclusive mode;
  perform public.assert_member();
  select status, is_admin into v_status, v_admin from public.members where id = p_id;
  if v_status is null or v_status = 'pending' then
    perform public.fail('승인된 적이 있는 회원이 아니에요');
  end if;
  if p_active is null then
    perform public.fail('활성 여부를 골라 주세요');
  end if;
  if not p_active and (select count(*) from public.members where status = 'active' and id <> p_id) = 0 then
    perform public.fail('마지막 회원은 비활성화할 수 없어요');
  end if;
  if v_admin and not p_active then
    perform public.assert_admin();
    if not exists (select 1 from public.members where is_admin and id <> p_id) then
      perform public.fail('마지막 관리자는 비활성화할 수 없어요');
    end if;
  end if;
  -- 비활성화하면 관리자 권한도 없앤다. 일반 회원이 다시 활성화해도 권한은 돌아오지 않는다.
  update public.members
  set status = case when p_active then 'active' else 'inactive' end, is_admin = is_admin and p_active
  where id = p_id;
  perform public.log_change(null, 'set_member_active',
    jsonb_build_object('id', p_id, 'status', v_status), jsonb_build_object('id', p_id, 'active', p_active));
end $$;

create function public.set_member_admin(p_id uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  lock table public.members in share row exclusive mode;
  perform public.assert_admin();
  if p_admin is null or not exists (select 1 from public.members where id = p_id and status = 'active') then
    perform public.fail('활동 중인 회원만 관리자로 지정하거나 해제할 수 있어요');
  end if;
  if not p_admin and not exists (select 1 from public.members where is_admin and id <> p_id) then
    perform public.fail('관리자는 한 명 이상 있어야 해요');
  end if;
  update public.members set is_admin = p_admin where id = p_id;
  perform public.log_change(null, 'set_member_admin', null, jsonb_build_object('id', p_id, 'admin', p_admin));
end $$;

create function public.update_settings(p_weekday int, p_start time, p_capacity int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  perform public.assert_member();
  select to_jsonb(s) into v_before from public.settings s where id = 1 for update;
  update public.settings
  set weekday = p_weekday, start_time = p_start, capacity = p_capacity where id = 1;
  perform public.log_change(null, 'update_settings', v_before,
    (select to_jsonb(s) from public.settings s where id = 1));
end $$;

create function public.create_week_match(p_week date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.settings;
  v_id uuid;
  v_start timestamptz;
begin
  if extract(isodow from p_week) <> 1 then
    perform public.fail('주의 시작은 월요일이어야 해요');
  end if;
  select * into s from public.settings where id = 1;
  -- weekday는 일요일이 0이다. 월요일부터 세면 일요일이 6번째 뒤다.
  v_start := (p_week + ((s.weekday + 6) % 7) + s.start_time) at time zone 'Asia/Seoul';
  insert into public.matches(week_start, starts_at, ends_at, capacity)
  values (p_week, v_start, v_start + interval '2 hours', s.capacity)
  on conflict (week_start) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.matches where week_start = p_week;
    return v_id;
  end if;
  insert into public.outbox(match_id, kind) values (v_id, 'vote_open');
  return v_id;
end $$;

create function public.ensure_this_week_match() returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_member();
  return public.create_week_match((date_trunc('week', now() at time zone 'Asia/Seoul'))::date);
end $$;

create function public.cast_vote(p_match uuid, p_choice text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.assert_member();
  v_old public.votes;
  v_seat timestamptz;
begin
  if p_choice is null or p_choice not in ('attend', 'absent', 'late') then
    perform public.fail('참석, 늦참, 불참 중에서 골라 주세요');
  end if;
  perform public.lock_match(p_match, array['voting']);
  select * into v_old from public.votes where match_id = p_match and member_id = v_me;
  if v_old.choice = p_choice then
    return;
  end if;
  v_seat := case
    when p_choice = 'absent' then null
    when v_old.choice in ('attend', 'late') then v_old.seat_since
    else clock_timestamp()
  end;
  insert into public.votes(match_id, member_id, choice, seat_since)
  values (p_match, v_me, p_choice, v_seat)
  on conflict (match_id, member_id)
  do update set choice = excluded.choice, seat_since = excluded.seat_since, updated_at = now();
  insert into public.vote_history(match_id, member_id, old_choice, new_choice)
  values (p_match, v_me, v_old.choice, p_choice);
end $$;

create function public.add_guest(p_match uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_id uuid;
begin
  perform public.assert_member();
  m := public.lock_match(p_match, array['voting', 'confirmed', 'playing']);
  insert into public.guests(match_id, name, added_at, assignment, actual)
  values (p_match, btrim(p_name), clock_timestamp(),
    case when m.status = 'voting' then null else 'confirmed' end,
    case when m.status = 'playing' then 'present' end)
  returning id into v_id;
  update public.matches set revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'add_guest', null, jsonb_build_object('id', v_id, 'name', btrim(p_name)));
  return v_id;
end $$;

create function public.remove_guest(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.guests;
begin
  perform public.assert_member();
  select * into g from public.guests where id = p_id;
  if not found then
    perform public.fail('용병을 찾을 수 없어요');
  end if;
  perform public.lock_match(g.match_id, array['voting', 'confirmed', 'playing']);
  delete from public.guests where id = p_id;
  update public.matches set revision = revision + 1 where id = g.match_id;
  perform public.log_change(g.match_id, 'remove_guest', to_jsonb(g), null);
end $$;

create function public.set_match_capacity(p_match uuid, p_capacity int) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  perform public.assert_member();
  m := public.lock_match(p_match, array['voting']);
  update public.matches set capacity = p_capacity, revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'set_capacity',
    jsonb_build_object('capacity', m.capacity), jsonb_build_object('capacity', p_capacity));
end $$;

create function public.seat_assignments(p_match uuid)
returns table (kind text, id uuid, assignment text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_member();
  return query
  with line as (
    select 'member'::text as k, v.member_id as i, v.seat_since as t
    from public.votes v join public.members mb on mb.id = v.member_id and mb.status = 'active'
    where v.match_id = p_match and v.choice in ('attend', 'late')
    union all
    select 'guest', g.id, g.added_at from public.guests g where g.match_id = p_match
  ), numbered as (
    select k, i, row_number() over (order by t, i) as n from line
  )
  select numbered.k, numbered.i,
    case when numbered.n <= mt.capacity then 'confirmed' else 'waiting' end
  from numbered cross join public.matches mt
  where mt.id = p_match
  order by numbered.n;
end $$;
