-- Supabase는 새 테이블과 함수의 권한을 anon, authenticated에 자동으로 준다. 모두 회수하고 필요한 것만 준다.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
-- PUBLIC의 기본 실행 권한은 schema를 지정하면 회수되지 않는다.
alter default privileges revoke execute on functions from public;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array[
    'settings', 'opponents', 'venues', 'matches', 'votes', 'vote_history', 'guests',
    'match_rosters', 'participations', 'quarters', 'change_log'
  ] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using (public.is_member())', t);
  end loop;
end $$;

grant select on public.members to authenticated;
create policy member_read on public.members for select to authenticated
  using (public.is_member() or id = auth.uid());

grant execute on function
  public.is_member(),
  public.request_join(text),
  public.approve_member(uuid),
  public.rename_member(uuid, text),
  public.set_member_active(uuid, boolean),
  public.set_member_admin(uuid, boolean),
  public.update_settings(int, time, int),
  public.ensure_this_week_match(),
  public.cast_vote(uuid, text),
  public.add_guest(uuid, text),
  public.remove_guest(uuid),
  public.set_match_capacity(uuid, int),
  public.seat_assignments(uuid),
  public.save_match_info(uuid, text, timestamptz, text, text, text, text),
  public.start_match(uuid),
  public.finish_match(uuid),
  public.cancel_match(uuid, text),
  public.revert_match(uuid, text),
  public.set_actual(uuid, uuid, text),
  public.set_guest_actual(uuid, text),
  public.set_quarter(uuid, int, int, int, int),
  public.add_quarter(uuid),
  public.remove_last_quarter(uuid, int)
to authenticated;

grant execute on function public.bootstrap_member(uuid) to service_role;

-- 비로그인 조회용 view. 소유자 권한으로 읽으므로 공개할 컬럼만 적는다.
create view public.public_matches as
select
  m.id, m.week_start, m.status, m.starts_at, m.ends_at,
  o.name as opponent_name, v.name as venue_name, v.address as venue_address, v.place_id as venue_place_id,
  m.memo, m.revision,
  case when m.status in ('playing', 'finished') then coalesce(q.ours, 0)::int end as our_score,
  case when m.status in ('playing', 'finished') then coalesce(q.theirs, 0)::int end as their_score,
  case m.status
    when 'confirmed' then (c.seats + c.guest_seats)::int
    when 'playing' then (c.came + c.guests_came)::int
    when 'finished' then (c.came + c.guests_came)::int
  end as headcount,
  case m.status
    when 'confirmed' then c.guest_seats::int
    when 'playing' then c.guests_came::int
    when 'finished' then c.guests_came::int
  end as guest_count
from public.matches m
left join public.opponents o on o.id = m.opponent_id
left join public.venues v on v.id = m.venue_id
left join lateral (
  select sum(our_score) as ours, sum(their_score) as theirs from public.quarters where match_id = m.id
) q on true
cross join lateral (
  select
    (select count(*) from public.match_rosters r where r.match_id = m.id and r.assignment = 'confirmed') as seats,
    (select count(*) from public.guests g where g.match_id = m.id and g.assignment = 'confirmed') as guest_seats,
    (select count(*) from public.participations p where p.match_id = m.id and p.actual <> 'absent') as came,
    (select count(*) from public.guests g where g.match_id = m.id and g.actual <> 'absent') as guests_came
) c;

create view public.public_quarters as
select q.match_id, q.number, q.our_score, q.their_score
from public.quarters q join public.matches m on m.id = q.match_id
where m.status in ('playing', 'finished');

create view public.public_lineup as
select p.match_id, mb.name
from public.participations p
join public.members mb on mb.id = p.member_id
join public.matches m on m.id = p.match_id
where m.status in ('playing', 'finished') and p.actual <> 'absent';

revoke all on public.public_matches, public.public_quarters, public.public_lineup from public, anon, authenticated;
grant select on public.public_matches, public.public_quarters, public.public_lineup to anon, authenticated;
