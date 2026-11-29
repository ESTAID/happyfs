import { createDb, type Db } from './harness';
import { votedMatch, type Scenario } from './scenario';

let db: Db;
let s: Scenario;
let admin: string;
let member: string;
beforeEach(async () => {
  db = await createDb();
  s = await votedMatch(db, { votes: { admin: 'attend', member: 'late' } });
  admin = s.ids.admin!;
  member = s.ids.member!;
});
afterEach(() => db.close());

const denied = { code: '42501', message: '관리자만 할 수 있어요' };
const info = ['상대팀', '2026-12-06T11:00:00Z', '구장', '주소', '', null];
const isAdmin = async (id: string) => (await db.one('select is_admin from members where id=$1', [id])).is_admin;

test('일반 회원은 매칭을 확정할 수 없고 아무것도 저장되지 않는다', async () => {
  await expect(db.rpc(member, 'save_match_info', s.match, ...info)).rejects.toMatchObject(denied);
  expect(await s.status()).toBe('voting');
  expect((await db.one('select count(*)::int n from opponents')).n).toBe(0);
});

test.each(['voting', 'confirmed', 'playing'])('일반 회원은 %s 경기를 취소할 수 없다', async (status) => {
  if (status !== 'voting') await s.confirm();
  if (status === 'playing') await s.rpc('start_match', s.match);
  await expect(db.rpc(member, 'cancel_match', s.match, status)).rejects.toMatchObject(denied);
  expect(await s.status()).toBe(status);
});

test('일반 회원은 확정을 취소할 수 없다', async () => {
  await s.confirm();
  await expect(db.rpc(member, 'revert_match', s.match, 'confirmed')).rejects.toMatchObject(denied);
});

test('일반 회원은 취소한 경기를 복구할 수 없다', async () => {
  await s.rpc('cancel_match', s.match, 'voting');
  await expect(db.rpc(member, 'revert_match', s.match, 'cancelled')).rejects.toMatchObject(denied);
});

test('일반 회원도 투표, 확정된 정보 수정, 시작, 인원, 점수, 종료와 되돌리기는 할 수 있다', async () => {
  await s.confirm();
  await db.rpc(member, 'save_match_info', s.match, ...info);
  await db.rpc(member, 'start_match', s.match);
  await db.rpc(member, 'revert_match', s.match, 'playing');
  await db.rpc(member, 'start_match', s.match);
  await db.rpc(member, 'set_actual', s.match, admin, 'late');
  await db.rpc(member, 'set_quarter', s.match, 1, 1, 0, 1);
  await db.rpc(member, 'finish_match', s.match);
  await db.rpc(member, 'revert_match', s.match, 'finished');
  expect(await s.status()).toBe('playing');
});

test('관리자가 다른 회원을 관리자로 지정하고 해제한다', async () => {
  await db.rpc(admin, 'set_member_admin', member, true);
  expect(await isAdmin(member)).toBe(true);
  await db.rpc(member, 'cancel_match', s.match, 'voting');
  await db.rpc(admin, 'set_member_admin', member, false);
  expect(await isAdmin(member)).toBe(false);
  expect((await db.admin(`select actor_id,after from change_log where action='set_member_admin' order by id`)).rows).toEqual([
    { actor_id: admin, after: { id: member, admin: true } },
    { actor_id: admin, after: { id: member, admin: false } },
  ]);
});

test('일반 회원은 자신을 관리자로 지정할 수 없다', async () => {
  await expect(db.rpc(member, 'set_member_admin', member, true)).rejects.toMatchObject(denied);
});

test.each(['pending', 'inactive'])('%s 회원은 관리자로 지정할 수 없다', async (status) => {
  const p = await db.member('P', status);
  await expect(db.rpc(admin, 'set_member_admin', p, true)).rejects.toMatchObject({ code: 'P0001' });
});

test('마지막 관리자는 해제하거나 비활성화할 수 없다', async () => {
  await expect(db.rpc(admin, 'set_member_admin', admin, false)).rejects.toMatchObject({ code: 'P0001' });
  await expect(db.rpc(admin, 'set_member_active', admin, false)).rejects.toMatchObject({ code: 'P0001' });
});

test('일반 회원은 관리자를 비활성화할 수 없다', async () => {
  await db.rpc(admin, 'set_member_admin', s.ids.member, true);
  const other = await db.member('other');
  await expect(db.rpc(other, 'set_member_active', member, false)).rejects.toMatchObject(denied);
});

test('비활성화하면 관리자 권한이 사라지고 다시 활성화해도 돌아오지 않는다', async () => {
  await db.rpc(admin, 'set_member_admin', member, true);
  await db.rpc(admin, 'set_member_active', member, false);
  expect(await isAdmin(member)).toBe(false);
  await db.rpc(admin, 'set_member_active', member, true);
  expect(await isAdmin(member)).toBe(false);
});

test('첫 회원은 관리자가 되고 이후 승인된 회원은 일반 회원이다', async () => {
  const other = await createDb();
  const first = await other.member('첫회원', 'pending');
  await other.admin('select bootstrap_member($1)', [first]);
  const next = await other.member('다음', 'pending');
  await other.rpc(first, 'approve_member', next);
  expect((await other.admin('select name,is_admin from members order by name desc')).rows).toEqual([
    { name: '첫회원', is_admin: true },
    { name: '다음', is_admin: false },
  ]);
  await other.close();
});

test.each(['pending', 'inactive'])('%s 상태의 관리자는 저장할 수 없다', async (status) => {
  await expect(db.admin('update members set status=$1 where id=$2', [status, admin])).rejects.toThrow(/check/);
});
