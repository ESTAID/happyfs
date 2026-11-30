import { createDb, migration, type Db } from './harness';

let db: Db;
let a: string, b: string;
beforeEach(async () => {
  db = await createDb();
  a = await db.member('A', 'active', true);
  b = await db.member('B');
});
afterEach(() => db.close());

const MON = 1, WED = 3;
const week = async () => (await db.one(`select create_week_match('2026-11-30') id`)).id as string;
const info = (starts: string) => ['상대팀', starts, '구장', '주소', '', null];
const choices = async (match: string, member: string) =>
  Object.fromEntries((await db.admin('select day,choice from votes where match_id=$1 and member_id=$2', [match, member])).rows
    .map((r) => [r.day, r.choice]));

test('요일마다 따로 투표한다', async () => {
  const m = await week();
  await db.rpc(b, 'cast_vote', m, MON, 'attend');
  await db.rpc(b, 'cast_vote', m, WED, 'absent');
  await db.rpc(b, 'cast_vote', m, MON, 'late');
  expect(await choices(m, b)).toEqual({ 1: 'late', 3: 'absent' });
  expect((await db.admin('select day,old_choice,new_choice from vote_history order by id')).rows).toEqual([
    { day: 1, old_choice: null, new_choice: 'attend' },
    { day: 3, old_choice: null, new_choice: 'absent' },
    { day: 1, old_choice: 'attend', new_choice: 'late' },
  ]);
});

test.each([0, 5, 7, null])('월~목이 아닌 요일 %s에는 투표할 수 없다', async (day) => {
  const m = await week();
  await expect(db.rpc(b, 'cast_vote', m, day, 'attend')).rejects.toMatchObject({ code: 'P0001' });
});

test('정원과 대기는 요일마다 따로 센다', async () => {
  const m = await db.match({ capacity: 1 });
  await db.rpc(a, 'cast_vote', m, MON, 'attend');
  await db.rpc(b, 'cast_vote', m, MON, 'attend');
  await db.rpc(b, 'cast_vote', m, WED, 'attend');
  await db.admin(`update votes set seat_since = case member_id when $1::uuid then '2026-11-30T03:00Z'::timestamptz else '2026-11-30T03:01Z' end`, [a]);
  const seats = async (day: number) => (await db.as(a, (q) => q('select id,assignment from seat_assignments($1,$2)', [m, day]))).rows;
  expect(await seats(MON)).toEqual([{ id: a, assignment: 'confirmed' }, { id: b, assignment: 'waiting' }]);
  expect(await seats(WED)).toEqual([{ id: b, assignment: 'confirmed' }]);
});

test('지난 요일도 투표가 닫히기 전까지 바꿀 수 있다', async () => {
  const m = await db.match({ week_start: '2026-11-23' });
  await db.rpc(b, 'cast_vote', m, MON, 'attend');
  expect(await choices(m, b)).toEqual({ 1: 'attend' });
});

test('매칭 요일의 응답으로 명단을 만들고 투표를 닫는다', async () => {
  const m = await week();
  await db.rpc(a, 'cast_vote', m, MON, 'absent');
  await db.rpc(a, 'cast_vote', m, WED, 'late');
  await db.rpc(b, 'cast_vote', m, MON, 'attend');
  await db.rpc(a, 'save_match_info', m, ...info('2026-12-02T11:00:00Z'));
  expect((await db.admin('select member_id,vote,assignment from match_rosters order by vote')).rows).toEqual([
    { member_id: a, vote: 'late', assignment: 'confirmed' },
    { member_id: b, vote: null, assignment: 'none' },
  ]);
  expect((await db.one('select status from matches')).status).toBe('confirmed');
  await expect(db.rpc(b, 'cast_vote', m, WED, 'attend')).rejects.toMatchObject({ code: 'P0001' });
});

test.each([
  ['일요일', '2026-12-06T11:00:00Z'],
  ['금요일', '2026-12-04T11:00:00Z'],
  ['다음 주 월요일', '2026-12-07T11:00:00Z'],
  ['지난주 목요일', '2026-11-26T11:00:00Z'],
])('그 주 월~목이 아닌 %s로는 매칭할 수 없다', async (_, starts) => {
  const m = await week();
  await expect(db.rpc(a, 'save_match_info', m, ...info(starts))).rejects.toMatchObject({ code: 'P0001' });
});

test('월요일 01시(KST)는 월요일이다', async () => {
  const m = await week();
  await db.rpc(a, 'save_match_info', m, ...info('2026-11-29T16:00:00Z'));
  expect((await db.one('select status from matches')).status).toBe('confirmed');
});

test('확정한 뒤에는 시각은 바꿔도 요일은 바꿀 수 없다', async () => {
  const m = await week();
  await db.rpc(a, 'save_match_info', m, ...info('2026-12-02T11:00:00Z'));
  await db.rpc(a, 'save_match_info', m, ...info('2026-12-02T12:00:00Z'));
  await expect(db.rpc(a, 'save_match_info', m, ...info('2026-12-03T11:00:00Z'))).rejects.toMatchObject({ code: 'P0001' });
  await db.rpc(a, 'revert_match', m, 'confirmed');
  await db.rpc(a, 'save_match_info', m, ...info('2026-12-03T11:00:00Z'));
});

test('다음 주 투표가 열리면 매칭 없는 지난주 투표는 취소되고 응답은 남는다', async () => {
  const old = (await db.one(`select create_week_match('2026-11-23') id`)).id as string;
  await db.rpc(b, 'cast_vote', old, MON, 'attend');
  const done = await db.match({ week_start: '2026-11-16', status: 'confirmed' });
  await week();
  expect((await db.one('select status,cancelled_from from matches where id=$1', [old]))).toEqual({ status: 'cancelled', cancelled_from: 'voting' });
  expect((await db.one('select status from matches where id=$1', [done])).status).toBe('confirmed');
  expect(await choices(old, b)).toEqual({ 1: 'attend' });
  expect((await db.one(`select status from outbox where match_id=$1`, [old])).status).toBe('cancelled');
  expect((await db.one(`select action from change_log where match_id=$1 order by id desc limit 1`, [old])).action).toBe('cancel_match');
  await db.rpc(a, 'revert_match', old, 'cancelled');
  expect((await db.one('select status from matches where id=$1', [old])).status).toBe('voting');
});

test('같은 주를 다시 만들어도 지난주 투표만 닫고 이번 주는 그대로다', async () => {
  const m = await week();
  await db.rpc(b, 'cast_vote', m, MON, 'attend');
  await week();
  expect((await db.one('select status from matches where id=$1', [m])).status).toBe('voting');
});

test('설정에는 요일이 없다', async () => {
  expect((await db.admin(`select 1 from information_schema.columns where table_name='settings' and column_name='weekday'`)).rows).toEqual([]);
});

test('기존 데이터: 투표 중 응답과 일시는 지우고 끝난 경기 응답은 경기 요일로 옮긴다', async () => {
  const old = await createDb({ until: '0007' });
  const x = await old.member('X', 'active', true);
  const ins = (week: string, status: string, starts: string) => old.match({
    week_start: week, status, starts_at: starts, ends_at: new Date(Date.parse(starts) + 7200_000).toISOString(),
  });
  const done = await ins('2026-11-23', 'voting', '2026-11-29T11:00:00Z');
  const open = await ins('2026-11-30', 'voting', '2026-12-06T11:00:00Z');
  await old.rpc(x, 'cast_vote', done, 'attend');
  await old.rpc(x, 'cast_vote', done, 'late');
  await old.admin(`update matches set status='finished' where id=$1`, [done]);
  await old.rpc(x, 'cast_vote', open, 'attend');
  await old.exec(migration('0007'));
  expect((await old.admin('select match_id,day,choice from votes')).rows).toEqual([{ match_id: done, day: 7, choice: 'late' }]);
  expect(await old.one('select starts_at,ends_at from matches where id=$1', [open])).toEqual({ starts_at: null, ends_at: null });
  expect((await old.one('select count(*)::int n from vote_history')).n).toBe(3);
  await old.close();
});

test('일요일에 잡힌 예전 경기도 확정 뒤에는 매칭 정보를 고칠 수 있다', async () => {
  const m = await db.match({ week_start: '2026-11-23', status: 'finished', starts_at: '2026-11-29T11:00:00Z', ends_at: '2026-11-29T13:00:00Z' });
  await db.rpc(a, 'save_match_info', m, '상대팀', '2026-11-29T12:00:00Z', '새 구장', '주소', '', null);
  expect((await db.one('select memo,starts_at from matches')).starts_at).toEqual(new Date('2026-11-29T12:00:00Z'));
});
