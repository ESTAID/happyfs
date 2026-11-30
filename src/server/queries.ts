import 'server-only';
import { cache } from 'react';
import { publicClient, userClient } from '@/lib/supabase/server';
import { goalLabel, type Actual, type Choice, type GoalKind, type PublicMatch, type Quarter } from '@/lib/match';
import { voteDays } from '@/lib/time';

export interface Viewer {
  userId: string | null;
  member: MemberRow | null;
}

export interface MemberRow {
  id: string;
  name: string;
  status: 'pending' | 'active' | 'inactive';
  is_admin: boolean;
}

/** 조회에 실패했을 때 빈 화면을 정상처럼 보여 주지 않도록 오류를 던진다. */
function rows<T>(result: { data: unknown; error: { message: string } | null }): T[] {
  if (result.error) throw new Error(`조회 실패: ${result.error.message}`);
  return (result.data ?? []) as T[];
}

export const getViewer = cache(async (): Promise<Viewer> => {
  const supabase = await userClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { userId: null, member: null };
  const [member] = rows<MemberRow>(await supabase.from('members').select('id,name,status,is_admin').eq('id', data.user.id));
  return { userId: data.user.id, member: member ?? null };
});

interface PublicMatchRow {
  id: string;
  week_start: string;
  status: PublicMatch['status'];
  starts_at: string | null;
  ends_at: string | null;
  opponent_name: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_place_id: string | null;
  memo: string;
  revision: number;
  our_score: number | null;
  their_score: number | null;
  headcount: number | null;
  guest_count: number | null;
}

const toMatch = (r: PublicMatchRow): PublicMatch => ({
  id: r.id,
  weekStart: r.week_start,
  status: r.status,
  startsAt: r.starts_at,
  endsAt: r.ends_at,
  opponentName: r.opponent_name,
  venueName: r.venue_name,
  venueAddress: r.venue_address,
  venuePlaceId: r.venue_place_id,
  memo: r.memo,
  revision: r.revision,
  ourScore: r.our_score,
  theirScore: r.their_score,
  headcount: r.headcount,
  guestCount: r.guest_count,
});

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** 캐시하지 않고 읽는다. 저장한 뒤 바뀐 값을 다시 읽을 때 쓴다. */
export async function readMatch(id: string): Promise<PublicMatch | null> {
  if (!UUID.test(id)) return null;
  const [row] = rows<PublicMatchRow>(await publicClient().from('public_matches').select('*').eq('id', id));
  return row ? toMatch(row) : null;
}

export const getMatch = cache(readMatch);

/** 그 주에 투표 중인 경기. 없으면 null이다. */
export async function findVotingMatch(weekStart: string): Promise<PublicMatch | null> {
  const result = await publicClient()
    .from('public_matches')
    .select('*')
    .eq('week_start', weekStart)
    .eq('status', 'voting')
    .limit(1);
  const [row] = rows<PublicMatchRow>(result);
  return row ? toMatch(row) : null;
}

export async function listMatches(): Promise<PublicMatch[]> {
  const result = await publicClient()
    .from('public_matches')
    .select('*')
    .order('week_start', { ascending: false })
    .limit(60);
  return rows<PublicMatchRow>(result).map(toMatch);
}

export const getQuarters = cache(async (matchId: string): Promise<Quarter[]> => {
  const client = publicClient();
  const [result, goals] = await Promise.all([
    client.from('public_quarters').select('number,our_score,their_score').eq('match_id', matchId).order('number'),
    client.from('public_goals').select('quarter,kind,name').eq('match_id', matchId).order('seq'),
  ]);
  const goalRows = rows<{ quarter: number; kind: GoalKind; name: string | null }>(goals);
  return rows<{ number: number; our_score: number; their_score: number }>(result).map((q) => ({
    number: q.number,
    ourScore: q.our_score,
    theirScore: q.their_score,
    scorers: goalRows.filter((g) => g.quarter === q.number).map((g) => goalLabel(g.kind, g.name)),
  }));
});

export async function getLineup(matchId: string): Promise<string[]> {
  const result = await publicClient().from('public_lineup').select('name').eq('match_id', matchId).order('name');
  return rows<{ name: string }>(result).map((r) => r.name);
}

export async function listMembers(): Promise<MemberRow[]> {
  const supabase = await userClient();
  return rows<MemberRow>(await supabase.from('members').select('id,name,status,is_admin').order('name'));
}

export interface Settings {
  start: string;
  capacity: number;
}

export async function getSettings(): Promise<Settings | null> {
  const supabase = await userClient();
  const [s] = rows<{ start_time: string; capacity: number }>(await supabase.from('settings').select('start_time,capacity'));
  return s ? { start: s.start_time.slice(0, 5), capacity: s.capacity } : null;
}

/** 로그인한 회원이 카카오톡 봇과 연결했는지. */
export async function getBotLinked(): Promise<boolean> {
  const supabase = await userClient();
  const { data, error } = await supabase.rpc('my_bot_link');
  if (error) throw new Error(`봇 연결 상태를 읽지 못했어요: ${error.code}`);
  return data === true;
}

export type Assignment = 'confirmed' | 'waiting' | 'none';

export interface Attendee {
  id: string;
  name: string;
  choice: Choice | null;
  assignment: Assignment;
  actual: Actual | null;
}

export interface Guest {
  id: string;
  name: string;
  assignment: 'confirmed' | 'waiting';
  actual: Actual | null;
}

export interface LogEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface Venue {
  name: string;
  address: string;
  placeId: string | null;
}

export interface VoteDay {
  day: number;
  date: string;
  label: string;
  attendees: Attendee[];
  guests: Guest[];
}

export interface MemberMatch {
  capacity: number;
  defaultStart: string;
  /** 투표 중일 때 월~목 요일별 응답. */
  days: VoteDay[];
  /** 투표가 닫힌 뒤 확정 요일의 명단. */
  attendees: Attendee[];
  guests: Guest[];
  quarters: (Quarter & { version: number })[];
  opponents: string[];
  venues: Venue[];
  log: LogEntry[];
}

/** 회원에게만 보여 주는 정보. RLS가 회원이 아닌 요청을 막는다. */
export async function getMemberMatch(match: PublicMatch): Promise<MemberMatch> {
  const supabase = await userClient();
  const voting = match.status === 'voting';
  const id = match.id;
  const [own, members, votes, rosters, parts, guests, quarters, goals, opponents, venues, log, votelog, settings, ...daySeats] = await Promise.all([
    supabase.from('matches').select('capacity').eq('id', id),
    supabase.from('members').select('id,name,status,is_admin').order('name'),
    supabase.from('votes').select('member_id,day,choice').eq('match_id', id),
    supabase.from('match_rosters').select('member_id,vote,assignment').eq('match_id', id),
    supabase.from('participations').select('member_id,actual').eq('match_id', id),
    supabase.from('guests').select('id,name,assignment,actual').eq('match_id', id).order('added_at'),
    supabase.from('quarters').select('number,our_score,their_score,version').eq('match_id', id).order('number'),
    supabase.from('goals').select('quarter,kind,member_id,guest_id').eq('match_id', id).order('id'),
    supabase.from('opponents').select('name').order('name'),
    supabase.from('venues').select('name,address,place_id').order('name'),
    supabase.from('change_log').select('id,created_at,actor_id,action,before,after').eq('match_id', id)
      .order('id', { ascending: false }).limit(50),
    supabase.from('vote_history').select('id,created_at,member_id,day,old_choice,new_choice').eq('match_id', id)
      .order('id', { ascending: false }).limit(50),
    supabase.from('settings').select('start_time'),
    ...(voting ? voteDays(match.weekStart).map((d) => supabase.rpc('seat_assignments', { p_match: id, p_day: d.day })) : []),
  ]);

  const memberRows = rows<MemberRow>(members);
  const names = new Map(memberRows.map((m) => [m.id, m.name]));
  const voteRows = rows<{ member_id: string; day: number; choice: Choice }>(votes);
  const rosterOf = new Map(
    rows<{ member_id: string; vote: Choice | null; assignment: Assignment }>(rosters).map((r) => [r.member_id, r]),
  );
  const actualOf = new Map(rows<{ member_id: string; actual: Actual }>(parts).map((p) => [p.member_id, p.actual]));
  const guestRows = rows<{ id: string; name: string; assignment: 'confirmed' | 'waiting' | null; actual: Actual | null }>(guests);

  const guestNames = new Map(guestRows.map((g) => [g.id, g.name]));
  const goalRows = rows<{ quarter: number; kind: GoalKind; member_id: string | null; guest_id: string | null }>(goals);
  const scorersOf = (quarter: number) => goalRows.filter((g) => g.quarter === quarter)
    .map((g) => goalLabel(g.kind, names.get(g.member_id ?? '') ?? guestNames.get(g.guest_id ?? '') ?? null));

  const attendees = memberRows
    .filter((m) => m.status === 'active' || rosterOf.has(m.id) || actualOf.has(m.id))
    .map((m): Attendee => {
      const roster = rosterOf.get(m.id);
      return { id: m.id, name: m.name, choice: roster?.vote ?? null, assignment: roster?.assignment ?? 'none', actual: actualOf.get(m.id) ?? null };
    });

  const days = !voting ? [] : voteDays(match.weekStart).map((d, i): VoteDay => {
    const seatRows = rows<{ kind: string; id: string; assignment: 'confirmed' | 'waiting' }>(daySeats[i]!);
    const seatOf = new Map(seatRows.map((s) => [s.id, s.assignment]));
    const order = new Map(seatRows.map((s, n) => [s.id, n]));
    const choiceOf = new Map(voteRows.filter((v) => v.day === d.day).map((v) => [v.member_id, v.choice]));
    return {
      ...d,
      // 대기 순번이 보이도록 응답한 순서로 놓는다.
      attendees: memberRows.filter((m) => m.status === 'active')
        .map((m): Attendee => ({ id: m.id, name: m.name, choice: choiceOf.get(m.id) ?? null, assignment: seatOf.get(m.id) ?? 'none', actual: null }))
        .sort((x, y) => (order.get(x.id) ?? 1e6) - (order.get(y.id) ?? 1e6)),
      guests: guestRows.map((g) => ({ id: g.id, name: g.name, actual: g.actual, assignment: seatOf.get(g.id) ?? 'confirmed' })),
    };
  });

  const changes = rows<{
    id: number; created_at: string; actor_id: string | null; action: string;
    before: LogEntry['before']; after: LogEntry['after'];
  }>(log).map((l): LogEntry => ({
    id: l.id, at: l.created_at, actor: names.get(l.actor_id ?? '') ?? '알 수 없음', action: l.action, before: l.before, after: l.after,
  }));
  const voteChanges = rows<{ id: number; created_at: string; member_id: string; day: number | null; old_choice: string | null; new_choice: string }>(votelog)
    .map((v): LogEntry => ({
      id: -v.id, at: v.created_at, actor: names.get(v.member_id) ?? '알 수 없음', action: 'cast_vote',
      before: { choice: v.old_choice }, after: { choice: v.new_choice, day: v.day },
    }));

  return {
    capacity: rows<{ capacity: number }>(own)[0]?.capacity ?? 0,
    defaultStart: rows<{ start_time: string }>(settings)[0]?.start_time.slice(0, 5) ?? '20:00',
    days,
    attendees,
    guests: guestRows.map((g) => ({ id: g.id, name: g.name, actual: g.actual, assignment: g.assignment ?? 'confirmed' })),
    quarters: rows<{ number: number; our_score: number; their_score: number; version: number }>(quarters).map((q) => ({
      number: q.number, ourScore: q.our_score, theirScore: q.their_score, version: q.version, scorers: scorersOf(q.number),
    })),
    opponents: rows<{ name: string }>(opponents).map((o) => o.name),
    venues: rows<{ name: string; address: string; place_id: string | null }>(venues).map((v) => ({
      name: v.name, address: v.address, placeId: v.place_id,
    })),
    log: [...changes, ...voteChanges].sort((x, y) => Date.parse(y.at) - Date.parse(x.at)).slice(0, 50)
      .map((l) => withNames(l, names)),
  };
}

function withNames(entry: LogEntry, names: Map<string, string>): LogEntry {
  const id = entry.after?.member_id;
  return typeof id === 'string' ? { ...entry, after: { ...entry.after, member: names.get(id) ?? '알 수 없음' } } : entry;
}
