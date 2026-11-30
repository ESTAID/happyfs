-- 투표는 그 주 월~목 요일마다 받는다. 경기 일시는 매칭할 때 관리자가 정한다.

-- 투표 중인 경기는 일시가 없다. 이전 방식으로 받은 응답은 정해진 요일이 없어 지운다.
delete from public.votes v using public.matches m where m.id = v.match_id and m.status = 'voting';
alter table public.matches alter column starts_at drop not null, alter column ends_at drop not null;
update public.matches set starts_at = null, ends_at = null where status = 'voting';
alter table public.matches
  add constraint matches_time_pair check ((starts_at is null) = (ends_at is null)),
  add constraint matches_time_required check (status in ('voting', 'cancelled') or starts_at is not null);

-- 끝난 경기의 응답은 그 경기 요일(1=월 … 7=일)로 옮긴다.
alter table public.votes add column day smallint;
update public.votes v set day = extract(isodow from m.starts_at at time zone 'Asia/Seoul')
from public.matches m where m.id = v.match_id;
delete from public.votes where day is null;
alter table public.votes
  alter column day set not null,
  add constraint votes_day check (day between 1 and 7),
  drop constraint votes_pkey,
  add primary key (match_id, member_id, day);
alter table public.vote_history add column day smallint check (day between 1 and 7);

drop function public.update_settings(int, time, int);
alter table public.settings drop column weekday;

create function public.update_settings(p_start time, p_capacity int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_before jsonb;
begin
  perform public.assert_admin();
  select to_jsonb(s) into v_before from public.settings s where id = 1 for update;
  update public.settings set start_time = p_start, capacity = p_capacity where id = 1;
  perform public.log_change(null, 'update_settings', v_before,
    (select to_jsonb(s) from public.settings s where id = 1));
end $$;

create or replace function public.assert_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() then
    raise exception '활동 중인 회원만 할 수 있어요' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create or replace function public.create_week_match(p_week date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_old uuid;
begin
  if extract(isodow from p_week) <> 1 then
    perform public.fail('주의 시작은 월요일이어야 해요');
  end if;
  -- 매칭 없이 다음 주 투표가 열리면 지난 투표를 닫는다. 응답은 남고 관리자가 복구할 수 있다.
  for v_old in
    select id from public.matches where status = 'voting' and week_start < p_week order by week_start for update
  loop
    update public.matches set cancelled_from = 'voting' where id = v_old;
    perform public.change_status(v_old, 'cancel_match', 'voting', 'cancelled');
    update public.outbox set status = 'cancelled' where match_id = v_old and status = 'pending';
  end loop;
  insert into public.matches(week_start, capacity)
  values (p_week, (select capacity from public.settings where id = 1))
  on conflict (week_start) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.matches where week_start = p_week;
    return v_id;
  end if;
  insert into public.outbox(match_id, kind) values (v_id, 'vote_open');
  return v_id;
end $$;

drop function public.cast_vote(uuid, text);
create function public.cast_vote(p_match uuid, p_day int, p_choice text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.assert_member();
  v_old public.votes;
  v_seat timestamptz;
begin
  if p_day is null or p_day not between 1 and 4 then
    perform public.fail('월요일부터 목요일 중에서 골라 주세요');
  end if;
  if p_choice is null or p_choice not in ('attend', 'absent', 'late') then
    perform public.fail('참석, 늦참, 불참 중에서 골라 주세요');
  end if;
  perform public.lock_match(p_match, array['voting']);
  select * into v_old from public.votes where match_id = p_match and member_id = v_me and day = p_day;
  if v_old.choice = p_choice then
    return;
  end if;
  v_seat := case
    when p_choice = 'absent' then null
    when v_old.choice in ('attend', 'late') then v_old.seat_since
    else clock_timestamp()
  end;
  insert into public.votes(match_id, member_id, day, choice, seat_since)
  values (p_match, v_me, p_day, p_choice, v_seat)
  on conflict (match_id, member_id, day)
  do update set choice = excluded.choice, seat_since = excluded.seat_since, updated_at = now();
  insert into public.vote_history(match_id, member_id, day, old_choice, new_choice)
  values (p_match, v_me, p_day, v_old.choice, p_choice);
end $$;

drop function public.seat_assignments(uuid);
-- 정원은 요일마다 따로 센다. 용병은 모든 요일의 줄에 추가된 시각으로 선다.
create function public.seat_assignments(p_match uuid, p_day int)
returns table (kind text, id uuid, assignment text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_member();
  return query
  with line as (
    select 'member'::text as k, v.member_id as i, v.seat_since as t
    from public.votes v join public.members mb on mb.id = v.member_id and mb.status = 'active'
    where v.match_id = p_match and v.day = p_day and v.choice in ('attend', 'late')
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

create or replace function public.save_match_info(
  p_match uuid, p_opponent text, p_starts timestamptz,
  p_venue text, p_address text, p_memo text, p_place_id text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_opponent uuid;
  v_venue uuid;
  v_before jsonb;
  v_date date := (p_starts at time zone 'Asia/Seoul')::date;
  v_day int := extract(isodow from p_starts at time zone 'Asia/Seoul');
begin
  perform public.assert_admin();
  m := public.lock_match(p_match, array['voting', 'confirmed', 'playing', 'finished']);
  if coalesce(btrim(p_opponent), '') = '' or coalesce(btrim(p_venue), '') = '' then
    perform public.fail('상대 팀과 구장 이름을 입력해 주세요');
  end if;
  if p_starts is null then
    perform public.fail('경기 시작 시각을 확인해 주세요');
  end if;
  -- 요일은 확정할 때만 고른다. 그 뒤에는 바꿀 수 없어 이전 방식으로 일요일에 잡힌 경기도 고칠 수 있다.
  if m.status = 'voting' and v_date not between m.week_start and m.week_start + 3 then
    perform public.fail('그 주 월요일부터 목요일 중에서 골라 주세요');
  end if;
  if m.status <> 'voting' and v_date <> (m.starts_at at time zone 'Asia/Seoul')::date then
    perform public.fail('요일을 바꾸려면 확정을 취소해 주세요');
  end if;
  v_before := public.match_info(p_match);

  insert into public.opponents(name) values (btrim(p_opponent)) on conflict (name) do nothing;
  select id into v_opponent from public.opponents where name = btrim(p_opponent);
  insert into public.venues(name, address, place_id)
  values (btrim(p_venue), btrim(coalesce(p_address, '')), p_place_id)
  on conflict (name, address) do update set place_id = excluded.place_id;
  select id into v_venue from public.venues
  where name = btrim(p_venue) and address = btrim(coalesce(p_address, ''));

  update public.matches
  set opponent_id = v_opponent, venue_id = v_venue, starts_at = p_starts, ends_at = p_starts + interval '2 hours',
    memo = btrim(coalesce(p_memo, '')), revision = revision + 1
  where id = p_match;
  perform public.log_change(p_match, 'save_match_info', v_before, public.match_info(p_match));

  if m.status = 'voting' then
    -- 배정을 한 번만 계산한다. 그사이 회원이 비활성이 돼도 회원과 용병의 배정이 어긋나지 않는다.
    with seats as materialized (
      select * from public.seat_assignments(p_match, v_day)
    ), guest_seats as (
      update public.guests g set assignment = s.assignment
      from seats s where s.kind = 'guest' and s.id = g.id
    )
    insert into public.match_rosters(match_id, member_id, vote, assignment)
    select p_match, mb.id, v.choice, coalesce(s.assignment, 'none')
    from public.members mb
    left join public.votes v on v.match_id = p_match and v.member_id = mb.id and v.day = v_day
    left join seats s on s.kind = 'member' and s.id = mb.id
    where mb.status = 'active';
    perform public.change_status(p_match, 'confirm_match', 'voting', 'confirmed');
    perform public.queue_message(p_match, 'match_confirmed');
  end if;
end $$;

grant execute on function
  public.update_settings(time, int),
  public.cast_vote(uuid, int, text),
  public.seat_assignments(uuid, int)
to authenticated;
