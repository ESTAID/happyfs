create table public.members (
  id uuid primary key references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'active', 'inactive')),
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  check (not is_admin or status = 'active')
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  weekday int not null default 0 check (weekday between 0 and 6),
  start_time time not null default '20:00',
  capacity int not null default 12 check (capacity >= 1)
);
insert into public.settings default values;

create table public.opponents (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 1 and 40)
);

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  address text not null check (char_length(address) <= 200),
  -- 카카오 장소 ID. 검색 결과 중 저장하는 값은 이것뿐이다.
  place_id text check (place_id ~ '^[0-9]{1,20}$'),
  unique (name, address)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  status text not null default 'voting'
    check (status in ('voting', 'confirmed', 'playing', 'finished', 'cancelled')),
  cancelled_from text check (cancelled_from in ('voting', 'confirmed', 'playing')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  opponent_id uuid references public.opponents(id),
  venue_id uuid references public.venues(id),
  memo text not null default '' check (char_length(memo) <= 500),
  capacity int not null check (capacity >= 1),
  revision int not null default 1,
  created_at timestamptz not null default now(),
  -- 경기는 항상 2시간이다.
  check (ends_at - starts_at = interval '2 hours')
);

create table public.votes (
  match_id uuid not null references public.matches(id),
  member_id uuid not null references public.members(id),
  choice text not null check (choice in ('attend', 'absent', 'late')),
  seat_since timestamptz,
  updated_at timestamptz not null default now(),
  primary key (match_id, member_id)
);

create table public.vote_history (
  id bigint generated always as identity primary key,
  match_id uuid not null references public.matches(id),
  member_id uuid not null references public.members(id),
  old_choice text,
  new_choice text not null,
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  added_at timestamptz not null default now(),
  assignment text check (assignment in ('confirmed', 'waiting')),
  actual text check (actual in ('present', 'late', 'absent'))
);

-- 투표가 닫힐 때의 결과. 실제 참석(participations)을 고쳐도 바뀌지 않는다.
create table public.match_rosters (
  match_id uuid not null references public.matches(id),
  member_id uuid not null references public.members(id),
  vote text check (vote in ('attend', 'absent', 'late')),
  assignment text not null check (assignment in ('confirmed', 'waiting', 'none')),
  primary key (match_id, member_id)
);

create table public.participations (
  match_id uuid not null references public.matches(id),
  member_id uuid not null references public.members(id),
  actual text not null check (actual in ('present', 'late', 'absent')),
  primary key (match_id, member_id)
);

create table public.quarters (
  match_id uuid not null references public.matches(id),
  number int not null check (number >= 1),
  our_score int not null default 0 check (our_score >= 0),
  their_score int not null default 0 check (their_score >= 0),
  version int not null default 1,
  primary key (match_id, number)
);

create table public.change_log (
  id bigint generated always as identity primary key,
  match_id uuid references public.matches(id),
  actor_id uuid references public.members(id),
  action text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create table public.outbox (
  match_id uuid not null references public.matches(id),
  kind text not null check (kind in ('vote_open', 'match_confirmed', 'match_result')),
  status text not null default 'pending' check (status in ('pending', 'cancelled', 'sent')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (match_id, kind)
);
