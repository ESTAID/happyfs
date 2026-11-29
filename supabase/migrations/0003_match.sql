create function public.conflict() returns void
language plpgsql set search_path = '' as $$
begin
  raise exception '다른 회원이 먼저 수정했어요' using errcode = 'PT409';
end $$;

create function public.queue_message(p_match uuid, p_kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.outbox(match_id, kind) values (p_match, p_kind)
  on conflict (match_id, kind) do update set status = 'pending', created_at = now()
  where public.outbox.status = 'cancelled';
$$;

create function public.unqueue_message(p_match uuid, p_kind text) returns void
language sql security definer set search_path = '' as $$
  update public.outbox set status = 'cancelled'
  where match_id = p_match and kind = p_kind and status = 'pending';
$$;

create function public.change_status(p_match uuid, p_action text, p_from text, p_to text) returns void
language sql security definer set search_path = '' as $$
  update public.matches set status = p_to, revision = revision + 1 where id = p_match;
  select public.log_change(p_match, p_action,
    jsonb_build_object('status', p_from), jsonb_build_object('status', p_to));
$$;

create function public.match_info(p_match uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('opponent', o.name, 'starts_at', m.starts_at, 'ends_at', m.ends_at,
    'venue', v.name, 'address', v.address, 'place_id', v.place_id, 'memo', m.memo)
  from public.matches m
  left join public.opponents o on o.id = m.opponent_id
  left join public.venues v on v.id = m.venue_id
  where m.id = p_match;
$$;

create function public.save_match_info(
  p_match uuid, p_opponent text, p_starts timestamptz,
  p_venue text, p_address text, p_memo text, p_place_id text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_opponent uuid;
  v_venue uuid;
  v_before jsonb;
begin
  perform public.assert_member();
  m := public.lock_match(p_match, array['voting', 'confirmed', 'playing', 'finished']);
  -- 투표 중에 저장하면 매칭 확정이다. 확정한 뒤의 수정은 모든 회원이 할 수 있다.
  if m.status = 'voting' then
    perform public.assert_admin();
  end if;
  if coalesce(btrim(p_opponent), '') = '' or coalesce(btrim(p_venue), '') = '' then
    perform public.fail('상대 팀과 구장 이름을 입력해 주세요');
  end if;
  if p_starts is null then
    perform public.fail('경기 시작 시각을 확인해 주세요');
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
      select * from public.seat_assignments(p_match)
    ), guest_seats as (
      update public.guests g set assignment = s.assignment
      from seats s where s.kind = 'guest' and s.id = g.id
    )
    insert into public.match_rosters(match_id, member_id, vote, assignment)
    select p_match, mb.id, v.choice, coalesce(s.assignment, 'none')
    from public.members mb
    left join public.votes v on v.match_id = p_match and v.member_id = mb.id
    left join seats s on s.kind = 'member' and s.id = mb.id
    where mb.status = 'active';
    perform public.change_status(p_match, 'confirm_match', 'voting', 'confirmed');
    perform public.queue_message(p_match, 'match_confirmed');
  end if;
end $$;

create function public.start_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['confirmed']);
  insert into public.participations(match_id, member_id, actual)
  select p_match, mb.id,
    case
      when r.assignment = 'confirmed' and r.vote = 'late' then 'late'
      when r.assignment = 'confirmed' then 'present'
      else 'absent'
    end
  from public.members mb
  left join public.match_rosters r on r.match_id = p_match and r.member_id = mb.id
  where mb.status = 'active' or r.member_id is not null
  on conflict (match_id, member_id) do nothing;
  update public.guests
  set actual = case when assignment = 'waiting' then 'absent' else 'present' end
  where match_id = p_match and actual is null;
  if not exists (select 1 from public.quarters where match_id = p_match) then
    insert into public.quarters(match_id, number) select p_match, generate_series(1, 4);
  end if;
  perform public.change_status(p_match, 'start_match', 'confirmed', 'playing');
end $$;

create function public.finish_match(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['playing']);
  perform public.change_status(p_match, 'finish_match', 'playing', 'finished');
  perform public.queue_message(p_match, 'match_result');
end $$;

create function public.cancel_match(p_match uuid, p_expected text) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.matches;
begin
  perform public.assert_member();
  perform public.assert_admin();
  m := public.lock_match(p_match, array['voting', 'confirmed', 'playing']);
  if m.status is distinct from p_expected then
    perform public.fail('다른 회원이 먼저 상태를 바꿨어요. 화면을 새로고침해 주세요');
  end if;
  update public.matches set cancelled_from = m.status where id = p_match;
  perform public.change_status(p_match, 'cancel_match', m.status, 'cancelled');
  update public.outbox set status = 'cancelled' where match_id = p_match and status = 'pending';
end $$;

create function public.revert_match(p_match uuid, p_expected text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  m public.matches;
  v_to text;
begin
  perform public.assert_member();
  m := public.lock_match(p_match, array['confirmed', 'playing', 'finished', 'cancelled']);
  if m.status is distinct from p_expected then
    perform public.fail('다른 회원이 먼저 상태를 바꿨어요. 화면을 새로고침해 주세요');
  end if;
  -- 확정과 취소를 되돌리는 것도 관리자만 한다.
  if m.status in ('confirmed', 'cancelled') then
    perform public.assert_admin();
  end if;
  v_to := case m.status
    when 'confirmed' then 'voting'
    when 'playing' then 'confirmed'
    when 'finished' then 'playing'
    else m.cancelled_from
  end;
  if m.status = 'confirmed' then
    -- 투표를 다시 받으므로 이전 투표로 만든 실제 참석과 점수도 다시 만들게 한다. 값은 change_log에 남아 있다.
    delete from public.match_rosters where match_id = p_match;
    delete from public.participations where match_id = p_match;
    delete from public.quarters where match_id = p_match;
    update public.guests set assignment = null, actual = null where match_id = p_match;
    perform public.unqueue_message(p_match, 'match_confirmed');
  elsif m.status = 'finished' then
    perform public.unqueue_message(p_match, 'match_result');
  elsif m.status = 'cancelled' then
    update public.matches set cancelled_from = null where id = p_match;
    perform public.queue_message(p_match, case v_to when 'voting' then 'vote_open' else 'match_confirmed' end);
  end if;
  perform public.change_status(p_match, 'revert_match', m.status, v_to);
end $$;

create function public.set_actual(p_match uuid, p_member uuid, p_actual text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old text;
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['playing', 'finished']);
  if not exists (select 1 from public.members where id = p_member and status <> 'pending') then
    perform public.fail('회원을 찾을 수 없어요');
  end if;
  select actual into v_old from public.participations where match_id = p_match and member_id = p_member;
  insert into public.participations(match_id, member_id, actual) values (p_match, p_member, p_actual)
  on conflict (match_id, member_id) do update set actual = excluded.actual;
  update public.matches set revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'set_actual',
    jsonb_build_object('member_id', p_member, 'actual', v_old),
    jsonb_build_object('member_id', p_member, 'actual', p_actual));
end $$;

create function public.set_guest_actual(p_guest uuid, p_actual text) returns void
language plpgsql security definer set search_path = '' as $$
declare g public.guests;
begin
  perform public.assert_member();
  select * into g from public.guests where id = p_guest;
  perform public.lock_match(g.match_id, array['playing', 'finished']);
  if p_actual is null then
    perform public.fail('실제 참석 여부를 골라 주세요');
  end if;
  update public.guests set actual = p_actual where id = p_guest;
  update public.matches set revision = revision + 1 where id = g.match_id;
  perform public.log_change(g.match_id, 'set_guest_actual',
    jsonb_build_object('guest_id', p_guest, 'actual', g.actual),
    jsonb_build_object('guest_id', p_guest, 'actual', p_actual));
end $$;

create function public.set_quarter(p_match uuid, p_number int, p_our int, p_their int, p_version int) returns int
language plpgsql security definer set search_path = '' as $$
declare q public.quarters;
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['playing', 'finished']);
  if p_our is null or p_their is null or p_our < 0 or p_their < 0 or p_our > 99 or p_their > 99 then
    perform public.fail('점수는 0에서 99 사이로 입력해 주세요');
  end if;
  select * into q from public.quarters where match_id = p_match and number = p_number;
  if q.version is distinct from p_version or q.version is null then
    perform public.conflict();
  end if;
  update public.quarters set our_score = p_our, their_score = p_their, version = q.version + 1
  where match_id = p_match and number = p_number;
  update public.matches set revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'set_quarter',
    jsonb_build_object('number', p_number, 'our_score', q.our_score, 'their_score', q.their_score),
    jsonb_build_object('number', p_number, 'our_score', p_our, 'their_score', p_their));
  return q.version + 1;
end $$;

create function public.add_quarter(p_match uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare v_number int;
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['playing', 'finished']);
  select coalesce(max(number), 0) + 1 into v_number from public.quarters where match_id = p_match;
  if v_number > 20 then
    perform public.fail('쿼터는 20개까지 만들 수 있어요');
  end if;
  insert into public.quarters(match_id, number) values (p_match, v_number);
  update public.matches set revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'add_quarter', null, jsonb_build_object('number', v_number));
  return v_number;
end $$;

create function public.remove_last_quarter(p_match uuid, p_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare q public.quarters;
begin
  perform public.assert_member();
  perform public.lock_match(p_match, array['playing', 'finished']);
  if (select count(*) from public.quarters where match_id = p_match) <= 1 then
    perform public.fail('쿼터는 하나 이상 있어야 해요');
  end if;
  select * into q from public.quarters where match_id = p_match order by number desc limit 1;
  if q.version is distinct from p_version then
    perform public.conflict();
  end if;
  delete from public.quarters where match_id = p_match and number = q.number;
  update public.matches set revision = revision + 1 where id = p_match;
  perform public.log_change(p_match, 'remove_quarter',
    jsonb_build_object('number', q.number, 'our_score', q.our_score, 'their_score', q.their_score), null);
end $$;
