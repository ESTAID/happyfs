import { createDb, type Db } from './harness';

const SECRET = 's3cret';

let db: Db;
let a: string, b: string, c: string;
beforeEach(async () => {
  db = await createDb();
  await db.admin(`insert into bot_config(secret_sha256) values (encode(sha256(convert_to($1,'UTF8')),'hex'))`, [SECRET]);
  a = await db.member('A');
  b = await db.member('B');
  c = await db.member('C');
});
afterEach(() => db.close());

async function link(member: string, key: string) {
  const code = (await db.rpc(member, 'issue_bot_link_code')) as string;
  return db.rpc(null, 'bot_link', SECRET, key, code);
}
const botVote = (key: string, days: number[], secret = SECRET) => db.rpc(null, 'bot_vote', secret, key, days);
async function votes(match: string, member: string) {
  const { rows } = await db.admin('select day, choice, seat_since from votes where match_id=$1 and member_id=$2 order by day', [
    match,
    member,
  ]);
  return rows;
}

test('연결 코드로 봇 키를 회원에 연결한다', async () => {
  const code = (await db.rpc(a, 'issue_bot_link_code')) as string;
  expect(code).toMatch(/^\d{6}$/);
  expect(await db.rpc(a, 'my_bot_link')).toBe(false);
  expect(await db.rpc(null, 'bot_link', SECRET, 'buk_a', code)).toBe(true);
  expect(await db.rpc(a, 'my_bot_link')).toBe(true);
});

test('코드는 한 번만 쓰고 10분 뒤 만료된다', async () => {
  const code = (await db.rpc(a, 'issue_bot_link_code')) as string;
  expect(await db.rpc(null, 'bot_link', SECRET, 'buk_a', code)).toBe(true);
  expect(await db.rpc(null, 'bot_link', SECRET, 'buk_x', code)).toBe(false);

  const old = (await db.rpc(b, 'issue_bot_link_code')) as string;
  await db.admin(`update bot_link_codes set expires_at = now() - interval '1 second' where code=$1`, [old]);
  expect(await db.rpc(null, 'bot_link', SECRET, 'buk_b', old)).toBe(false);
  expect(await db.rpc(b, 'my_bot_link')).toBe(false);
});

test('한 봇 키는 한 회원에만 연결된다', async () => {
  await link(a, 'buk_shared');
  await link(b, 'buk_shared');
  expect(await db.rpc(a, 'my_bot_link')).toBe(false);
  expect(await db.rpc(b, 'my_bot_link')).toBe(true);
});

test('봇 투표는 화수목을 덮어쓰고 월요일은 그대로 둔다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  await link(a, 'buk_a');
  await db.rpc(a, 'cast_vote', m, 1, 'attend');
  expect(await botVote('buk_a', [2, 4])).toBe(true);
  expect((await votes(m, a)).map((r) => [r.day, r.choice])).toEqual([
    [1, 'attend'],
    [2, 'attend'],
    [3, 'absent'],
    [4, 'attend'],
  ]);
  expect(await botVote('buk_a', [])).toBe(true);
  expect((await votes(m, a)).map((r) => [r.day, r.choice])).toEqual([
    [1, 'attend'],
    [2, 'absent'],
    [3, 'absent'],
    [4, 'absent'],
  ]);
});

test('다시 투표해도 대기 순번을 유지한다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  await link(a, 'buk_a');
  await botVote('buk_a', [2]);
  const [before] = (await votes(m, a)).filter((r) => r.day === 2);
  await botVote('buk_a', [2, 3]);
  const [after] = (await votes(m, a)).filter((r) => r.day === 2);
  expect(after!.seat_since).toEqual(before!.seat_since);
});

test('연결되지 않은 키의 투표는 저장하지 않는다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  expect(await botVote('buk_nobody', [2])).toBe(false);
  expect((await db.admin('select * from votes where match_id=$1', [m])).rows).toEqual([]);
});

test('비활성 회원은 투표할 수 없다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  await link(a, 'buk_a');
  await db.admin(`update members set status='inactive' where id=$1`, [a]);
  expect(await botVote('buk_a', [2])).toBe(false);
  expect(await votes(m, a)).toEqual([]);
});

test('투표 중인 경기가 없으면 아무것도 하지 않는다', async () => {
  await db.match({ status: 'confirmed' });
  await link(a, 'buk_a');
  expect(await botVote('buk_a', [2])).toBe(false);
  expect((await db.admin('select * from votes')).rows).toEqual([]);
});

test('비밀값이 틀리면 거절한다', async () => {
  await db.match({ starts_at: null, ends_at: null });
  const code = (await db.rpc(a, 'issue_bot_link_code')) as string;
  await expect(db.rpc(null, 'bot_link', 'wrong', 'buk_a', code)).rejects.toMatchObject({ code: '42501' });
  await expect(botVote('buk_a', [2], 'wrong')).rejects.toMatchObject({ code: '42501' });
  await expect(db.rpc(null, 'bot_unvoted', 'wrong')).rejects.toMatchObject({ code: '42501' });
  await expect(db.rpc(null, 'bot_unvoted', null)).rejects.toMatchObject({ code: '42501' });
});

test('내부 함수는 anon과 회원이 직접 부를 수 없다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  await expect(db.rpc(null, 'apply_vote', m, a, 2, 'attend')).rejects.toThrow(/permission denied/);
  await expect(db.rpc(a, 'apply_vote', m, a, 2, 'attend')).rejects.toThrow(/permission denied/);
  await expect(db.rpc(null, 'assert_bot', SECRET)).rejects.toThrow(/permission denied/);
  await expect(db.as(null, (q) => q('select * from bot_links'))).rejects.toThrow(/permission denied/);
  await expect(db.as(a, (q) => q('select * from bot_link_codes'))).rejects.toThrow(/permission denied/);
  await expect(db.as(a, (q) => q('select * from bot_config'))).rejects.toThrow(/permission denied/);
});

test('미투표자는 응답이 없는 활성 회원이다', async () => {
  const m = await db.match({ starts_at: null, ends_at: null });
  const d = await db.member('D', 'inactive');
  await link(a, 'buk_a');
  await link(b, 'buk_b');
  await botVote('buk_a', [2]);
  const { rows } = await db.as(null, (q) => q('select * from bot_unvoted($1)', [SECRET]));
  expect(rows).toEqual([
    { name: 'B', bot_user_key: 'buk_b' },
    { name: 'C', bot_user_key: null },
  ]);
  expect(m && d).toBeTruthy();
});
