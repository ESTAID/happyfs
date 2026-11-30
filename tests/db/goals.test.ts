import { createDb, migration, type Db } from './harness';
import { startedMatch } from './scenario';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

const start = () => startedMatch(db, { votes: { a: 'attend', b: 'late', c: 'absent' } });
const score = async (number = 1) =>
  (await db.one('select our_score,version from quarters where number=$1', [number])) as { our_score: number; version: number };
const goals = async () =>
  (await db.admin('select quarter,kind,member_id,guest_id from goals order by id')).rows;

test('득점자를 골라 골을 더하면 점수와 버전이 오른다', async () => {
  const s = await start();
  expect(await s.rpc('add_goal', s.match, 1, 'member', s.ids.b, 1)).toBe(2);
  expect(await score()).toEqual({ our_score: 1, version: 2 });
  expect(await goals()).toEqual([{ quarter: 1, kind: 'member', member_id: s.ids.b, guest_id: null }]);
});

test('불참한 회원은 득점자로 고를 수 없다', async () => {
  const s = await start();
  await expect(s.rpc('add_goal', s.match, 1, 'member', s.ids.c, 1)).rejects.toMatchObject({ code: 'P0001' });
  expect(await score()).toEqual({ our_score: 0, version: 1 });
});

test('참석한 용병과 자책골, 모름도 골로 남긴다', async () => {
  const s = await start();
  const guest = (await s.rpc('add_guest', s.match, '용병1')) as string;
  await s.rpc('add_goal', s.match, 2, 'guest', guest, 1);
  await s.rpc('add_goal', s.match, 2, 'own_goal', null, 2);
  await s.rpc('add_goal', s.match, 2, 'unknown', null, 3);
  expect(await score(2)).toEqual({ our_score: 3, version: 4 });
  expect((await goals()).map((g) => g.kind)).toEqual(['guest', 'own_goal', 'unknown']);
});

test('다른 경기의 용병이나 빠진 득점자는 거절한다', async () => {
  const s = await start();
  const other = await db.match({ week_start: '2026-12-07' });
  const stranger = (await db.admin(`insert into guests(match_id,name,actual) values ($1,'남', 'present') returning id`, [other])).rows[0]!.id;
  await expect(s.rpc('add_goal', s.match, 1, 'guest', stranger, 1)).rejects.toMatchObject({ code: 'P0001' });
  await expect(s.rpc('add_goal', s.match, 1, 'member', null, 1)).rejects.toMatchObject({ code: 'P0001' });
  await expect(s.rpc('add_goal', s.match, 1, 'own_goal', s.ids.a, 1)).rejects.toMatchObject({ code: 'P0001' });
});

test('버전이 다르면 골을 더하거나 빼지 않는다', async () => {
  const s = await start();
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1);
  await expect(s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1)).rejects.toMatchObject({ code: 'PT409' });
  await expect(s.rpc('remove_last_goal', s.match, 1, 1)).rejects.toMatchObject({ code: 'PT409' });
  expect(await score()).toEqual({ our_score: 1, version: 2 });
});

test('마지막 골을 빼면 그 쿼터의 가장 늦은 골이 지워진다', async () => {
  const s = await start();
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1);
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.b, 2);
  await s.rpc('add_goal', s.match, 2, 'unknown', null, 1);
  expect(await s.rpc('remove_last_goal', s.match, 1, 3)).toBe(4);
  expect(await score()).toEqual({ our_score: 1, version: 4 });
  expect((await goals()).map((g) => g.member_id ?? g.kind)).toEqual([s.ids.a, 'unknown']);
  await s.rpc('remove_last_goal', s.match, 1, 4);
  await expect(s.rpc('remove_last_goal', s.match, 1, 5)).rejects.toMatchObject({ code: 'P0001' });
});

test('골 기록은 이력에 득점자 이름과 함께 남는다', async () => {
  const s = await start();
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1);
  await s.rpc('remove_last_goal', s.match, 1, 2);
  const { rows } = await db.admin(`select action,before,after from change_log where action in ('add_goal','remove_goal') order by id`);
  expect(rows).toEqual([
    { action: 'add_goal', before: null, after: { number: 1, kind: 'member', name: 'a' } },
    { action: 'remove_goal', before: { number: 1, kind: 'member', name: 'a' }, after: null },
  ]);
});

test('set_quarter로 우리 점수를 바꾸면 모름 골을 더하거나 늦은 골부터 지운다', async () => {
  const s = await start();
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1);
  await s.rpc('set_quarter', s.match, 1, 3, 2, 2);
  expect((await goals()).map((g) => g.kind)).toEqual(['member', 'unknown', 'unknown']);
  await s.rpc('set_quarter', s.match, 1, 1, 2, 3);
  expect((await goals()).map((g) => g.kind)).toEqual(['member']);
  expect(await db.one('select our_score,their_score from quarters where number=1')).toEqual({ our_score: 1, their_score: 2 });
});

test('득점한 용병을 지우면 그 골은 모름이 되고 점수는 그대로다', async () => {
  const s = await start();
  const guest = (await s.rpc('add_guest', s.match, '용병1')) as string;
  await s.rpc('add_goal', s.match, 1, 'guest', guest, 1);
  await s.rpc('remove_guest', guest);
  expect(await goals()).toEqual([{ quarter: 1, kind: 'unknown', member_id: null, guest_id: null }]);
  expect((await score()).our_score).toBe(1);
});

test('마지막 쿼터를 빼거나 확정을 취소하면 그 골도 지워진다', async () => {
  const s = await start();
  await s.rpc('add_goal', s.match, 4, 'unknown', null, 1);
  await s.rpc('add_goal', s.match, 1, 'unknown', null, 1);
  await expect(s.rpc('remove_last_quarter', s.match, 1)).rejects.toMatchObject({ code: 'PT409' });
  await s.rpc('remove_last_quarter', s.match, 2);
  expect((await goals()).map((g) => g.quarter)).toEqual([1]);
  await s.rpc('revert_match', s.match, 'playing');
  await s.rpc('revert_match', s.match, 'confirmed');
  expect(await goals()).toEqual([]);
});

test('뷰어는 골을 기록할 수 없다', async () => {
  const s = await start();
  await expect(db.rpc(s.ids.b!, 'add_goal', s.match, 1, 'unknown', null, 1)).rejects.toMatchObject({ code: '42501' });
  await expect(db.rpc(s.ids.b!, 'remove_last_goal', s.match, 1, 1)).rejects.toMatchObject({ code: '42501' });
});

test('공개 득점자 목록은 경기 시작 뒤에만 보이고 용병 이름은 숨긴다', async () => {
  const s = await start();
  const guest = (await s.rpc('add_guest', s.match, '용병1')) as string;
  await s.rpc('add_goal', s.match, 1, 'member', s.ids.a, 1);
  await s.rpc('add_goal', s.match, 1, 'guest', guest, 2);
  await s.rpc('add_goal', s.match, 1, 'own_goal', null, 3);
  await s.rpc('add_goal', s.match, 1, 'unknown', null, 4);
  const read = () => db.as(null, (q) => q('select quarter,kind,name from public_goals order by quarter,seq'));
  expect((await read()).rows).toEqual([
    { quarter: 1, kind: 'member', name: 'a' },
    { quarter: 1, kind: 'guest', name: null },
    { quarter: 1, kind: 'own_goal', name: null },
    { quarter: 1, kind: 'unknown', name: null },
  ]);
  await s.rpc('revert_match', s.match, 'playing');
  expect((await read()).rows).toEqual([]);
});

test('득점자 기록이 없던 점수는 같은 수의 모름 골로 옮긴다', async () => {
  await db.close();
  db = await createDb({ until: '0008' });
  const s = await start();
  await s.rpc('set_quarter', s.match, 1, 2, 1, 1);
  await db.exec(migration('0008'));
  expect(await goals()).toEqual([
    { quarter: 1, kind: 'unknown', member_id: null, guest_id: null },
    { quarter: 1, kind: 'unknown', member_id: null, guest_id: null },
  ]);
});
