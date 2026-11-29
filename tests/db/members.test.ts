import { createDb, type Db } from './harness';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

const status = async (id: string) => (await db.one('select status from members where id=$1', [id])).status;

test('로그인한 사람이 이름을 적으면 가입 대기가 된다', async () => {
  const id = await db.user();
  await db.rpc(id, 'request_join', '  김가입 ');
  expect(await db.one('select name,status from members where id=$1', [id])).toEqual({ name: '김가입', status: 'pending' });
});

test('기존 회원이 가입 대기를 승인한다', async () => {
  const a = await db.member('A');
  const b = await db.member('B', 'pending');
  await db.rpc(a, 'approve_member', b);
  expect(await status(b)).toBe('active');
});

test('가입 대기 회원은 자신을 승인할 수 없다', async () => {
  const b = await db.member('B', 'pending');
  await expect(db.rpc(b, 'approve_member', b)).rejects.toMatchObject({ code: '42501' });
});

test('최초 승인은 활성 회원이 없을 때 한 번만 된다', async () => {
  const a = await db.member('A', 'pending');
  const b = await db.member('B', 'pending');
  await db.admin('select bootstrap_member($1)', [a]);
  expect(await status(a)).toBe('active');
  await expect(db.admin('select bootstrap_member($1)', [b])).rejects.toMatchObject({ code: 'P0001' });
});

test('비활성 회원은 다시 신청해도 활성화되지 않는다', async () => {
  const a = await db.member('A');
  const b = await db.member('B', 'inactive');
  await expect(db.rpc(b, 'request_join', 'B')).rejects.toMatchObject({ code: 'P0001' });
  await expect(db.rpc(a, 'approve_member', b)).rejects.toMatchObject({ code: 'P0001' });
});

test('회원이 비활성 회원을 다시 활성으로 바꾼다', async () => {
  const a = await db.member('A');
  const b = await db.member('B', 'inactive');
  await db.rpc(a, 'set_member_active', b, true);
  expect(await status(b)).toBe('active');
});

test('마지막 활성 회원은 비활성으로 바꿀 수 없다', async () => {
  const a = await db.member('A');
  await db.admin('update members set is_admin=true');
  await expect(db.rpc(a, 'set_member_active', a, false)).rejects.toMatchObject({ code: 'P0001' });
});

test('회원 이름 변경은 이력에 남는다', async () => {
  const a = await db.member('A');
  const b = await db.member('B');
  await db.rpc(a, 'rename_member', b, '새이름');
  expect((await db.one('select name from members where id=$1', [b])).name).toBe('새이름');
  expect(await db.one(`select actor_id,before,after from change_log where action='rename_member'`)).toEqual({
    actor_id: a,
    before: { id: b, name: 'B' },
    after: { id: b, name: '새이름' },
  });
});

test('설정을 바꾼다', async () => {
  const a = await db.member('A');
  await db.rpc(a, 'update_settings', 6, '19:00', 10);
  expect(await db.one('select weekday,start_time,capacity from settings')).toEqual({
    weekday: 6, start_time: '19:00:00', capacity: 10,
  });
});
