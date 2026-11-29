import { readFileSync } from 'node:fs';
import { createDb, type Db } from './harness';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

const status = async (id: string) => (await db.one('select status from members where id=$1', [id])).status;

test('로그인한 사람이 이름을 적으면 승인 없이 뷰어가 된다', async () => {
  const id = await db.user();
  await db.rpc(id, 'request_join', '  김가입 ');
  expect(await db.one('select name,status,is_admin from members where id=$1', [id])).toEqual({ name: '김가입', status: 'active', is_admin: false });
});

test('로그인하지 않으면 가입할 수 없다', async () => {
  await expect(db.rpc(null, 'request_join', '김가입')).rejects.toMatchObject({ code: '42501' });
});

test('가입한 뒤 다시 신청해도 이름이 바뀌지 않는다', async () => {
  const id = await db.user();
  await db.rpc(id, 'request_join', '김가입');
  await expect(db.rpc(id, 'request_join', '다른이름')).rejects.toMatchObject({ code: 'P0001' });
  expect((await db.one('select name from members where id=$1', [id])).name).toBe('김가입');
});

test('승인 전에 가입을 신청한 사람은 migration에서 뷰어가 된다', async () => {
  const pending = await db.member('대기', 'pending');
  const inactive = await db.member('비활성', 'inactive');
  await db.admin(readFileSync('supabase/migrations/0006_open_join.sql', 'utf8').match(/^update public\.members[^;]*;/m)![0]);
  expect(await db.one('select status,is_admin from members where id=$1', [pending])).toEqual({ status: 'active', is_admin: false });
  expect(await status(inactive)).toBe('inactive');
});

test('비활성 회원은 다시 신청해도 활성화되지 않는다', async () => {
  const b = await db.member('B', 'inactive');
  await expect(db.rpc(b, 'request_join', 'B')).rejects.toMatchObject({ code: 'P0001' });
});

test('관리자가 비활성 회원을 다시 활성으로 바꾼다', async () => {
  const a = await db.member('A', 'active', true);
  const b = await db.member('B', 'inactive');
  await db.rpc(a, 'set_member_active', b, true);
  expect(await status(b)).toBe('active');
});

test('마지막 활성 회원은 비활성으로 바꿀 수 없다', async () => {
  const a = await db.member('A', 'active', true);
  await expect(db.rpc(a, 'set_member_active', a, false)).rejects.toMatchObject({ code: 'P0001' });
});

test('회원 이름 변경은 이력에 남는다', async () => {
  const a = await db.member('A', 'active', true);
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
  const a = await db.member('A', 'active', true);
  await db.rpc(a, 'update_settings', 6, '19:00', 10);
  expect(await db.one('select weekday,start_time,capacity from settings')).toEqual({
    weekday: 6, start_time: '19:00:00', capacity: 10,
  });
});
