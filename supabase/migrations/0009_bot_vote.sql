-- 회원이 카카오톡 단체방에서 봇을 멘션해 투표한다. 서버는 anon 키만 쓰므로
-- 봇용 함수는 anon에 열고 BOT_DB_SECRET이 맞을 때만 동작하게 한다.

create table public.bot_config (
  id int primary key default 1 check (id = 1),
  secret_sha256 text not null
);

-- 봇 사용자 키는 봇마다 다르다. 한 키는 한 회원에, 한 회원은 한 키에만 연결한다.
create table public.bot_links (
  bot_user_key text primary key,
  member_id uuid not null unique references public.members(id),
  linked_at timestamptz not null default now()
);

create table public.bot_link_codes (
  code text primary key,
  member_id uuid not null unique references public.members(id),
  expires_at timestamptz not null
);

alter table public.bot_config enable row level security;
alter table public.bot_links enable row level security;
alter table public.bot_link_codes enable row level security;
revoke all on public.bot_config, public.bot_links, public.bot_link_codes from public, anon, authenticated;

create function public.assert_bot(p_secret text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_secret is null or not exists (
    select 1 from public.bot_config
    where secret_sha256 = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
  ) then
    raise exception '봇 비밀값이 맞지 않아요' using errcode = '42501';
  end if;
end $$;

-- cast_vote의 본문. 웹과 봇이 같은 규칙(대기 순번, 이력)으로 투표를 바꾼다.
create function public.apply_vote(p_match uuid, p_member uuid, p_day int, p_choice text) returns void
language plpgsql security definer set search_path = '' as $$
declare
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
  select * into v_old from public.votes where match_id = p_match and member_id = p_member and day = p_day;
  if v_old.choice = p_choice then
    return;
  end if;
  v_seat := case
    when p_choice = 'absent' then null
    when v_old.choice in ('attend', 'late') then v_old.seat_since
    else clock_timestamp()
  end;
  insert into public.votes(match_id, member_id, day, choice, seat_since)
  values (p_match, p_member, p_day, p_choice, v_seat)
  on conflict (match_id, member_id, day)
  do update set choice = excluded.choice, seat_since = excluded.seat_since, updated_at = now();
  insert into public.vote_history(match_id, member_id, day, old_choice, new_choice)
  values (p_match, p_member, p_day, v_old.choice, p_choice);
end $$;

create or replace function public.cast_vote(p_match uuid, p_day int, p_choice text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.apply_vote(p_match, public.assert_member(), p_day, p_choice);
end $$;

create function public.issue_bot_link_code() returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := public.assert_member();
  v_code text;
begin
  delete from public.bot_link_codes where member_id = v_me or expires_at < now();
  loop
    v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
    insert into public.bot_link_codes(code, member_id, expires_at)
    values (v_code, v_me, now() + interval '10 minutes')
    on conflict (code) do nothing;
    exit when found;
  end loop;
  return v_code;
end $$;

create function public.my_bot_link() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.bot_links where member_id = auth.uid())
$$;

create function public.bot_link(p_secret text, p_bot_user text, p_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  perform public.assert_bot(p_secret);
  delete from public.bot_link_codes c
  where c.code = p_code and c.expires_at >= now()
    and exists (select 1 from public.members m where m.id = c.member_id and m.status = 'active')
  returning c.member_id into v_member;
  if v_member is null or coalesce(p_bot_user, '') = '' then
    return false;
  end if;
  delete from public.bot_links where bot_user_key = p_bot_user or member_id = v_member;
  insert into public.bot_links(bot_user_key, member_id) values (p_bot_user, v_member);
  return true;
end $$;

-- 고른 요일은 참석, 나머지 화·수·목은 불참으로 덮어쓴다. 빈 배열은 이번 주 불참이다. 월요일은 건드리지 않는다.
create function public.bot_vote(p_secret text, p_bot_user text, p_days int[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_match uuid;
  v_day int;
begin
  perform public.assert_bot(p_secret);
  if p_days is null or exists (select 1 from unnest(p_days) d where d not between 2 and 4) then
    return false;
  end if;
  select l.member_id into v_member from public.bot_links l
  join public.members m on m.id = l.member_id and m.status = 'active'
  where l.bot_user_key = p_bot_user;
  select id into v_match from public.matches where status = 'voting' order by week_start desc limit 1;
  if v_member is null or v_match is null then
    return false;
  end if;
  foreach v_day in array array[2, 3, 4] loop
    perform public.apply_vote(v_match, v_member, v_day,
      case when v_day = any(p_days) then 'attend' else 'absent' end);
  end loop;
  return true;
end $$;

create function public.bot_unvoted(p_secret text) returns table (name text, bot_user_key text)
language plpgsql stable security definer set search_path = '' as $$
declare v_match uuid;
begin
  perform public.assert_bot(p_secret);
  select id into v_match from public.matches where status = 'voting' order by week_start desc limit 1;
  return query
  select m.name, l.bot_user_key
  from public.members m
  left join public.bot_links l on l.member_id = m.id
  where v_match is not null and m.status = 'active'
    and not exists (select 1 from public.votes v where v.match_id = v_match and v.member_id = m.id)
  order by m.name;
end $$;

revoke execute on function
  public.assert_bot(text),
  public.apply_vote(uuid, uuid, int, text),
  public.issue_bot_link_code(),
  public.my_bot_link(),
  public.bot_link(text, text, text),
  public.bot_vote(text, text, int[]),
  public.bot_unvoted(text)
from public, anon, authenticated;
grant execute on function public.issue_bot_link_code(), public.my_bot_link() to authenticated;
grant execute on function
  public.bot_link(text, text, text),
  public.bot_vote(text, text, int[]),
  public.bot_unvoted(text)
to anon;

-- 비밀값은 배포한 사람이 SQL Editor에서 한 번 넣는다(서버의 BOT_DB_SECRET과 같은 값).
-- insert into public.bot_config(secret_sha256)
-- values (encode(sha256(convert_to('<BOT_DB_SECRET>', 'UTF8')), 'hex'))
-- on conflict (id) do update set secret_sha256 = excluded.secret_sha256;
