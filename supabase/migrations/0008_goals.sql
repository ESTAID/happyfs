-- happyfs 골마다 득점자를 남긴다. quarters.our_score는 그 쿼터의 goals 행 수와 늘 같다.
create table public.goals (
  id bigint generated always as identity primary key,
  match_id uuid not null,
  quarter int not null,
  kind text not null check (kind in ('member', 'guest', 'own_goal', 'unknown')),
  member_id uuid references public.members(id),
  guest_id uuid references public.guests(id),
  created_at timestamptz not null default now(),
  foreign key (match_id, quarter) references public.quarters(match_id, number) on delete cascade,
  constraint goals_scorer check (
    (kind = 'member') = (member_id is not null) and (kind = 'guest') = (guest_id is not null)
  )
);
create index goals_quarter on public.goals(match_id, quarter, id);
create index goals_guest on public.goals(guest_id);

-- 이미 입력한 점수는 득점자를 알 수 없다.
insert into public.goals(match_id, quarter, kind)
select q.match_id, q.number, 'unknown'
from public.quarters q cross join lateral generate_series(1, q.our_score)
order by q.match_id, q.number;

alter table public.goals enable row level security;
revoke all on public.goals from public, anon, authenticated;
grant select on public.goals to authenticated;
create policy member_read on public.goals for select to authenticated using (public.is_member());

create function public.goal_info(g public.goals) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', g.quarter, 'kind', g.kind, 'name', case g.kind
    when 'member' then (select name from public.members where id = g.member_id)
    when 'guest' then (select name from public.guests where id = g.guest_id)
  end);
$$;

-- 경기와 쿼터 버전을 확인한다. 권한은 부르는 함수가 확인한다.
create function public.lock_quarter(p_match uuid, p_number int, p_version int) returns public.quarters
language plpgsql security definer set search_path = '' as $$
declare q public.quarters;
begin
  perform public.lock_match(p_match, array['playing', 'finished']);
  select * into q from public.quarters where match_id = p_match and number = p_number;
  if q.version is null or q.version is distinct from p_version then
    perform public.conflict();
  end if;
  return q;
end $$;

-- 우리 점수를 골 수에 맞추고 버전을 올린다.
create function public.touch_quarter(p_match uuid, p_number int) returns int
language plpgsql security definer set search_path = '' as $$
declare v_version int;
begin
  update public.quarters
  set our_score = (select count(*) from public.goals where match_id = p_match and quarter = p_number),
    version = version + 1
  where match_id = p_match and number = p_number
  returning version into v_version;
  update public.matches set revision = revision + 1 where id = p_match;
  return v_version;
end $$;

create function public.add_goal(p_match uuid, p_number int, p_kind text, p_scorer uuid, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare
  q public.quarters;
  g public.goals;
  v_ok boolean;
begin
  perform public.assert_admin();
  q := public.lock_quarter(p_match, p_number, p_version);
  v_ok := case p_kind
    when 'member' then exists (
      select 1 from public.participations
      where match_id = p_match and member_id = p_scorer and actual in ('present', 'late'))
    when 'guest' then exists (
      select 1 from public.guests where match_id = p_match and id = p_scorer and actual in ('present', 'late'))
    when 'own_goal' then p_scorer is null
    when 'unknown' then p_scorer is null
  end;
  if v_ok is not true then
    perform public.fail('참석한 사람 중에서 득점자를 골라 주세요');
  end if;
  if q.our_score >= 99 then
    perform public.fail('점수는 0에서 99 사이로 입력해 주세요');
  end if;
  insert into public.goals(match_id, quarter, kind, member_id, guest_id)
  values (p_match, p_number, p_kind,
    case when p_kind = 'member' then p_scorer end, case when p_kind = 'guest' then p_scorer end)
  returning * into g;
  perform public.log_change(p_match, 'add_goal', null, public.goal_info(g));
  return public.touch_quarter(p_match, p_number);
end $$;

create function public.remove_last_goal(p_match uuid, p_number int, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare g public.goals;
begin
  perform public.assert_admin();
  perform public.lock_quarter(p_match, p_number, p_version);
  select * into g from public.goals where match_id = p_match and quarter = p_number order by id desc limit 1;
  if not found then
    perform public.fail('지울 골이 없어요');
  end if;
  perform public.log_change(p_match, 'remove_goal', public.goal_info(g), null);
  delete from public.goals where id = g.id;
  return public.touch_quarter(p_match, p_number);
end $$;

-- 우리 점수가 골 수와 다르면 모름 골을 더하거나 늦은 골부터 지운다. 화면에서는 상대 점수만 바꾼다.
create or replace function public.set_quarter(p_match uuid, p_number int, p_our int, p_their int, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare q public.quarters;
begin
  perform public.assert_admin();
  q := public.lock_quarter(p_match, p_number, p_version);
  if p_our is null or p_their is null or p_our < 0 or p_their < 0 or p_our > 99 or p_their > 99 then
    perform public.fail('점수는 0에서 99 사이로 입력해 주세요');
  end if;
  insert into public.goals(match_id, quarter, kind)
  select p_match, p_number, 'unknown' from generate_series(q.our_score + 1, p_our);
  delete from public.goals where id in (
    select id from public.goals where match_id = p_match and quarter = p_number
    order by id desc limit greatest(q.our_score - p_our, 0)
  );
  update public.quarters set their_score = p_their where match_id = p_match and number = p_number;
  perform public.log_change(p_match, 'set_quarter',
    jsonb_build_object('number', p_number, 'our_score', q.our_score, 'their_score', q.their_score),
    jsonb_build_object('number', p_number, 'our_score', p_our, 'their_score', p_their));
  return public.touch_quarter(p_match, p_number);
end $$;

-- 득점한 용병을 지워도 점수는 남긴다.
create or replace function public.remove_guest(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.guests;
begin
  perform public.assert_admin();
  select * into g from public.guests where id = p_id;
  if not found then
    perform public.fail('용병을 찾을 수 없어요');
  end if;
  perform public.lock_match(g.match_id, array['voting', 'confirmed', 'playing']);
  update public.goals set kind = 'unknown', guest_id = null where guest_id = p_id;
  delete from public.guests where id = p_id;
  update public.matches set revision = revision + 1 where id = g.match_id;
  perform public.log_change(g.match_id, 'remove_guest', to_jsonb(g), null);
end $$;

-- 비로그인 조회용. 용병과 회원의 id, 용병 이름은 내보내지 않는다.
create view public.public_goals as
select g.match_id, g.quarter, g.id as seq, g.kind, mb.name
from public.goals g
join public.matches m on m.id = g.match_id
left join public.members mb on mb.id = g.member_id
where m.status in ('playing', 'finished');
revoke all on public.public_goals from public, anon, authenticated;
grant select on public.public_goals to anon, authenticated;

grant execute on function
  public.add_goal(uuid, int, text, uuid, int),
  public.remove_last_goal(uuid, int, int)
to authenticated;
