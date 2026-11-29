import { createDb, type Db } from './harness';

let db: Db;
let a: string, b: string, c: string;
beforeEach(async () => {
  db = await createDb();
  a = await db.member('A', 'active', true);
  b = await db.member('B');
  c = await db.member('C', 'active', true);
});
afterEach(() => db.close());

// 투표한 순서가 시각에 드러나도록 seat_since를 분 단위로 고정한다.
async function vote(match: string, member: string, choice: string, minute: number) {
  await db.rpc(member, 'cast_vote', match, choice);
  await db.admin(
    `update votes set seat_since=$3 where match_id=$1 and member_id=$2 and seat_since is not null`,
    [match, member, `2026-11-01T02:${String(minute).padStart(2, '0')}:00Z`],
  );
}
const seats = async (match: string): Promise<Record<string, unknown>> => {
  const { rows } = await db.as(a, (q) => q('select * from seat_assignments($1)', [match]));
  return Object.fromEntries(rows.map((r) => [r.id, r.assignment]));
};

test('정원을 넘은 응답은 대기가 된다', async () => {
  const m = await db.match({ capacity: 2 });
  await vote(m, a, 'attend', 1);
  await vote(m, b, 'late', 2);
  await vote(m, c, 'attend', 3);
  expect(await seats(m)).toEqual({ [a]: 'confirmed', [b]: 'confirmed', [c]: 'waiting' });
});

test('앞사람이 불참하면 대기자가 확정된다', async () => {
  const m = await db.match({ capacity: 2 });
  await vote(m, a, 'attend', 1);
  await vote(m, b, 'attend', 2);
  await vote(m, c, 'attend', 3);
  await db.rpc(a, 'cast_vote', m, 'absent');
  expect(await seats(m)).toEqual({ [b]: 'confirmed', [c]: 'confirmed' });
});

test('참석에서 늦참으로 바꿔도 순번을 유지한다', async () => {
  const m = await db.match();
  await vote(m, a, 'attend', 1);
  await db.rpc(a, 'cast_vote', m, 'late');
  const row = await db.one('select choice,seat_since from votes where member_id=$1', [a]);
  expect(row.choice).toBe('late');
  expect((row.seat_since as Date).toISOString()).toBe('2026-11-01T02:01:00.000Z');
});

test('불참으로 바꿨다가 돌아오면 순번을 잃는다', async () => {
  const m = await db.match({ capacity: 1 });
  await vote(m, a, 'attend', 1);
  await vote(m, b, 'attend', 2);
  await db.rpc(a, 'cast_vote', m, 'absent');
  await db.rpc(a, 'cast_vote', m, 'attend');
  expect(await seats(m)).toEqual({ [b]: 'confirmed', [a]: 'waiting' });
});

test('용병은 추가된 시각에 같은 줄에 선다', async () => {
  const m = await db.match({ capacity: 2 });
  await vote(m, a, 'attend', 1);
  const guest = (await db.rpc(a, 'add_guest', m, '용병')) as string;
  await db.admin(`update guests set added_at='2026-11-01T02:02:00Z'`);
  await vote(m, b, 'attend', 3);
  expect(await seats(m)).toEqual({ [a]: 'confirmed', [guest]: 'confirmed', [b]: 'waiting' });
});

test('정원을 줄이면 늦게 응답한 사람부터 대기가 된다', async () => {
  const m = await db.match({ capacity: 3 });
  await vote(m, a, 'attend', 1);
  await vote(m, b, 'attend', 2);
  await vote(m, c, 'attend', 3);
  await db.rpc(a, 'set_match_capacity', m, 1);
  expect(await seats(m)).toEqual({ [a]: 'confirmed', [b]: 'waiting', [c]: 'waiting' });
});

test('비활성이 된 회원은 자리를 차지하지 않고 투표 기록은 남는다', async () => {
  const m = await db.match({ capacity: 1 });
  await vote(m, a, 'attend', 1);
  await vote(m, b, 'attend', 2);
  await db.rpc(c, 'set_member_active', a, false);
  const { rows } = await db.as(b, (q) => q('select * from seat_assignments($1)', [m]));
  expect(rows.map((r) => [r.id, r.assignment])).toEqual([[b, 'confirmed']]);
  expect((await db.one('select count(*)::int n from votes where member_id=$1', [a])).n).toBe(1);
});

test('투표 변경은 이전 값과 함께 이력에 남는다', async () => {
  const m = await db.match();
  await db.rpc(a, 'cast_vote', m, 'absent');
  await db.rpc(a, 'cast_vote', m, 'late');
  expect((await db.admin('select old_choice,new_choice from vote_history order by id')).rows).toEqual([
    { old_choice: null, new_choice: 'absent' },
    { old_choice: 'absent', new_choice: 'late' },
  ]);
});

test('같은 값으로 다시 누르면 이력이 늘지 않는다', async () => {
  const m = await db.match();
  await db.rpc(a, 'cast_vote', m, 'attend');
  await db.rpc(a, 'cast_vote', m, 'attend');
  expect((await db.one('select count(*)::int n from vote_history')).n).toBe(1);
});

test.each(['confirmed', 'playing', 'finished', 'cancelled'])('%s에서는 투표할 수 없다', async (status) => {
  const m = await db.match({ status });
  await expect(db.rpc(a, 'cast_vote', m, 'attend')).rejects.toMatchObject({ code: 'P0001' });
});

test('가입 대기 회원은 투표할 수 없다', async () => {
  const m = await db.match();
  const p = await db.member('P', 'pending');
  await expect(db.rpc(p, 'cast_vote', m, 'attend')).rejects.toMatchObject({ code: '42501' });
});

test('정해진 값이 아니면 투표할 수 없다', async () => {
  const m = await db.match();
  await expect(db.rpc(a, 'cast_vote', m, 'maybe')).rejects.toMatchObject({ code: 'P0001' });
  await expect(db.rpc(a, 'cast_vote', m, null)).rejects.toMatchObject({ code: 'P0001' });
});

test('경기 중에 넣은 용병은 실제 참석이다', async () => {
  const m = await db.match({ status: 'playing' });
  await db.rpc(a, 'add_guest', m, '용병');
  expect((await db.one('select actual from guests')).actual).toBe('present');
});

test('종료된 경기에는 용병을 넣거나 뺄 수 없다', async () => {
  const m = await db.match();
  const guest = await db.rpc(a, 'add_guest', m, '용병');
  await db.admin(`update matches set status='finished'`);
  await expect(db.rpc(a, 'add_guest', m, '용병2')).rejects.toMatchObject({ code: 'P0001' });
  await expect(db.rpc(a, 'remove_guest', guest)).rejects.toMatchObject({ code: 'P0001' });
});

test('주간 경기를 두 번 만들어도 하나다', async () => {
  const first = await db.one(`select create_week_match('2026-11-30') id`);
  const second = await db.one(`select create_week_match('2026-11-30') id`);
  expect(second.id).toBe(first.id);
  expect((await db.admin('select kind,status from outbox')).rows).toEqual([{ kind: 'vote_open', status: 'pending' }]);
});

test('주간 경기는 설정한 요일과 시각을 KST로 해석한다', async () => {
  await db.admin(`select create_week_match('2026-11-30')`);
  const row = await db.one('select starts_at,ends_at,capacity from matches');
  expect((row.starts_at as Date).toISOString()).toBe('2026-12-06T11:00:00.000Z');
  expect((row.ends_at as Date).toISOString()).toBe('2026-12-06T13:00:00.000Z');
  expect(row.capacity).toBe(12);
});

test('22:30에 시작하면 다음 날 00:30에 끝난다', async () => {
  await db.rpc(a, 'update_settings', 1, '22:30', 12);
  await db.admin(`select create_week_match('2026-11-30')`);
  const row = await db.one('select starts_at,ends_at from matches');
  expect((row.starts_at as Date).toISOString()).toBe('2026-11-30T13:30:00.000Z');
  expect((row.ends_at as Date).toISOString()).toBe('2026-11-30T15:30:00.000Z');
});

test('관리자가 이번 주 경기를 직접 만든다', async () => {
  const id = await db.rpc(a, 'ensure_this_week_match');
  const row = await db.one(
    `select week_start=(date_trunc('week', now() at time zone 'Asia/Seoul'))::date ok from matches where id=$1`, [id]);
  expect(row.ok).toBe(true);
});
