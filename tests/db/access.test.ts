import { createDb, type Db } from './harness';
import { startedMatch, votedMatch, type Scenario } from './scenario';

let db: Db;
let s: Scenario;
beforeEach(async () => {
  db = await createDb();
  s = await startedMatch(db, { votes: { a: 'attend', b: 'absent', c: 'late' } });
  await s.rpc('add_guest', s.match, '비밀용병');
});
afterEach(() => db.close());

const TABLES = [
  'members', 'settings', 'opponents', 'venues', 'matches', 'votes', 'vote_history', 'guests',
  'match_rosters', 'participations', 'quarters', 'change_log', 'outbox',
];

const read = (user: string | null, sql: string) => db.as(user, (q) => q(sql)).then((r) => r.rows);
// 권한이 없어 거절되거나 RLS로 0행이면 읽지 못한 것이다.
const hidden = async (user: string | null, table: string) => {
  try {
    return (await read(user, `select * from ${table}`)).length === 0;
  } catch (error) {
    return (error as { code?: string }).code === '42501';
  }
};

test.each(TABLES)('비로그인은 %s 테이블을 읽지 못한다', async (table) => {
  expect(await hidden(null, table)).toBe(true);
});

test('비로그인은 공개 view로 경기와 점수를 본다', async () => {
  await s.rpc('set_quarter', s.match, 1, 2, 1, 1);
  const [m] = await read(null, 'select * from public_matches');
  expect(m).toMatchObject({
    id: s.match, status: 'playing', opponent_name: '상대팀', venue_name: '풋살파크 2구장',
    venue_address: '서울시 주소', our_score: 2, their_score: 1, headcount: 3, guest_count: 1,
  });
  expect(await read(null, 'select number,our_score,their_score from public_quarters order by number limit 1'))
    .toEqual([{ number: 1, our_score: 2, their_score: 1 }]);
});

test('공개 명단에는 실제로 온 회원만 있고 용병 이름은 없다', async () => {
  const names = (await read(null, 'select name from public_lineup order by name')).map((r) => r.name);
  expect(names).toEqual(['a', 'c']);
});

test('공개 view에는 회원 id와 투표 값 컬럼이 없다', async () => {
  const { rows } = await db.admin(
    `select table_name,column_name from information_schema.columns where table_name like 'public\\_%' order by 1,ordinal_position`);
  expect(rows.filter((r) => r.table_name === 'public_lineup').map((r) => r.column_name)).toEqual(['match_id', 'name']);
  expect(rows.map((r) => r.column_name)).not.toEqual(expect.arrayContaining(['vote']));
});

test('확정 상태에서는 인원수만 공개하고 명단은 감춘다', async () => {
  const other = await createDb();
  const c = await votedMatch(other, { votes: { a: 'attend', b: 'absent', c: 'late' } });
  await c.rpc('add_guest', c.match, '용병');
  await c.confirm();
  const rows = await other.as(null, (q) => q('select headcount,guest_count from public_matches'));
  expect(rows.rows).toEqual([{ headcount: 3, guest_count: 1 }]);
  expect((await other.as(null, (q) => q('select * from public_lineup'))).rows).toEqual([]);
  await other.close();
});

test('투표 중에는 인원수도 공개하지 않는다', async () => {
  const other = await createDb();
  await votedMatch(other, { votes: { a: 'attend' } });
  const rows = await other.as(null, (q) => q('select headcount,guest_count from public_matches'));
  expect(rows.rows).toEqual([{ headcount: null, guest_count: null }]);
  await other.close();
});

test('경기 중에 취소하면 명단과 점수를 감춘다', async () => {
  await s.rpc('cancel_match', s.match, 'playing');
  expect(await read(null, 'select * from public_lineup')).toEqual([]);
  expect(await read(null, 'select * from public_quarters')).toEqual([]);
});

test.each(['pending', 'inactive'])('%s 회원은 기록을 읽거나 쓰지 못한다', async (status) => {
  const p = await db.member('P', status);
  for (const table of TABLES.filter((t) => t !== 'members')) expect([table, await hidden(p, table)]).toEqual([table, true]);
  expect((await read(p, 'select id from members')).map((r) => r.id)).toEqual([p]);
  await expect(db.rpc(p, 'finish_match', s.match)).rejects.toMatchObject({ code: '42501' });
  await expect(db.rpc(p, 'seat_assignments', s.match)).rejects.toMatchObject({ code: '42501' });
});

test.each(['votes', 'vote_history', 'change_log', 'match_rosters', 'participations', 'guests', 'settings'])(
  '회원은 %s를 읽는다',
  async (table) => {
    expect((await read(s.ids.b!, `select * from ${table}`)).length).toBeGreaterThan(0);
  },
);

test('회원도 전송 기록은 읽지 못한다', async () => {
  expect(await hidden(s.ids.b!, 'outbox')).toBe(true);
});

test.each([
  [`update quarters set our_score=99`],
  [`update votes set choice='attend'`],
  [`update members set status='active'`],
  [`insert into opponents(name) values ('x')`],
  [`delete from change_log`],
])('회원도 테이블을 직접 쓰지 못한다: %s', async (sql) => {
  await expect(read(s.ids.b!, sql)).rejects.toMatchObject({ code: '42501' });
});

test('점수를 입력한 사람이 아니어도 회원이면 고친다', async () => {
  await s.rpc('set_quarter', s.match, 1, 1, 0, 1);
  expect(await db.rpc(s.ids.b!, 'set_quarter', s.match, 1, 1, 1, 2)).toBe(3);
});

test.each([
  ['bootstrap_member', () => [s.ids.a]],
  ['create_week_match', () => ['2026-12-07']],
  ['log_change', () => [null, 'x', null, null]],
  ['queue_message', () => [s.match, 'match_result']],
  ['unqueue_message', () => [s.match, 'match_confirmed']],
  ['change_status', () => [s.match, 'x', 'playing', 'voting']],
  ['lock_match', () => [s.match, '{playing}']],
  ['match_info', () => [s.match]],
] as [string, () => unknown[]][])('회원은 내부 함수 %s를 부를 수 없다', async (name, args) => {
  await expect(db.rpc(s.ids.a!, name, ...args())).rejects.toMatchObject({ code: '42501' });
});

test('anon이 실행할 수 있는 함수가 없다', async () => {
  const { rows } = await db.admin(
    `select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and has_function_privilege('anon', p.oid, 'execute')`);
  expect(rows).toEqual([]);
});

test('모든 테이블에 RLS가 켜져 있다', async () => {
  const { rows } = await db.admin(
    `select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`);
  expect(rows).toEqual([]);
});

test('service_role은 최초 승인을 할 수 있다', async () => {
  const other = await createDb();
  const p = await other.member('P', 'pending');
  await other.as(null, (q) => q('select bootstrap_member($1)', [p]), 'service_role');
  expect((await other.one('select status from members')).status).toBe('active');
  await other.close();
});

test('나중에 만든 함수도 anon이 바로 실행할 수 없다', async () => {
  await db.admin('create function public.later_fn() returns int language sql as $$ select 1 $$');
  const row = await db.one(`select has_function_privilege('anon','public.later_fn()','execute') ok`);
  expect(row.ok).toBe(false);
});
