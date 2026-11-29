import { createDb, type Db } from './harness';
import { startedMatch, votedMatch } from './scenario';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

const start = () => startedMatch(db, { votes: { a: 'attend' } });

test('점수 버전이 다르면 저장하지 않는다', async () => {
  const s = await start();
  expect(await s.rpc('set_quarter', s.match, 1, 1, 0, 1)).toBe(2);
  await expect(s.rpc('set_quarter', s.match, 1, 0, 1, 1)).rejects.toMatchObject({ code: 'PT409' });
  expect(await db.one('select our_score,their_score,version from quarters where number=1')).toEqual({
    our_score: 1, their_score: 0, version: 2,
  });
});

test('음수 점수는 거절하고 버전을 올리지 않는다', async () => {
  const s = await start();
  await expect(s.rpc('set_quarter', s.match, 1, -1, 0, 1)).rejects.toMatchObject({ code: 'P0001' });
  expect((await db.one('select version from quarters where number=1')).version).toBe(1);
});

test('점수 변경은 이전 값과 함께 이력에 남는다', async () => {
  const s = await start();
  await s.rpc('set_quarter', s.match, 2, 3, 3, 1);
  expect(await db.one(`select actor_id,before,after from change_log where action='set_quarter'`)).toEqual({
    actor_id: s.ids.a,
    before: { number: 2, our_score: 0, their_score: 0 },
    after: { number: 2, our_score: 3, their_score: 3 },
  });
});

test('쿼터를 더하고 마지막 쿼터를 뺀다', async () => {
  const s = await start();
  expect(await s.rpc('add_quarter', s.match)).toBe(5);
  await s.rpc('remove_last_quarter', s.match, 1);
  expect((await db.one('select max(number) n from quarters')).n).toBe(4);
});

test('그사이 점수가 바뀐 쿼터는 빼지 않는다', async () => {
  const s = await start();
  await s.rpc('set_quarter', s.match, 4, 1, 0, 1);
  await expect(s.rpc('remove_last_quarter', s.match, 1)).rejects.toMatchObject({ code: 'PT409' });
});

test('쿼터는 하나 이상 남는다', async () => {
  const s = await start();
  for (let i = 0; i < 3; i++) await s.rpc('remove_last_quarter', s.match, 1);
  await expect(s.rpc('remove_last_quarter', s.match, 1)).rejects.toMatchObject({ code: 'P0001' });
});

test('종료한 뒤에도 점수를 고칠 수 있고 결과 글은 그대로다', async () => {
  const s = await start();
  await s.rpc('finish_match', s.match);
  await s.rpc('set_quarter', s.match, 1, 1, 0, 1);
  expect(await s.outbox()).toEqual({ match_confirmed: 'pending', match_result: 'pending' });
});

test('시작 전에는 점수를 입력할 수 없다', async () => {
  const s = await votedMatch(db, { votes: { a: 'attend' } });
  await s.confirm();
  await expect(s.rpc('set_quarter', s.match, 1, 1, 0, 1)).rejects.toMatchObject({ code: 'P0001' });
});

test('점수를 고치면 공유 링크의 개정번호가 오른다', async () => {
  const s = await start();
  const before = (await db.one('select revision from matches')).revision as number;
  await s.rpc('set_quarter', s.match, 1, 1, 0, 1);
  expect((await db.one('select revision from matches')).revision).toBe(before + 1);
});
