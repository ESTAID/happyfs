import { createDb, type Db } from './harness';
import { votedMatch, type Scenario } from './scenario';

let db: Db;
let s: Scenario;
let admin: string;
let viewer: string;
beforeEach(async () => {
  db = await createDb();
  s = await votedMatch(db, { votes: { admin: 'attend', viewer: 'late' } });
  admin = s.ids.admin!;
  viewer = s.ids.viewer!;
});
afterEach(() => db.close());

const denied = { code: '42501', message: '관리자만 할 수 있어요' };
const info = ['상대팀', '2026-12-02T11:00:00Z', '구장', '주소', '', null];
const isAdmin = async (id: string) => (await db.one('select is_admin from members where id=$1', [id])).is_admin;

describe('뷰어', () => {
  test('본인 투표를 할 수 있다', async () => {
    await db.rpc(viewer, 'cast_vote', s.match, 3, 'absent');
    expect((await db.one('select choice from votes where member_id=$1', [viewer])).choice).toBe('absent');
  });

  test.each(['votes', 'match_rosters', 'change_log'])('%s를 볼 수 있다', async (table) => {
    await s.confirm();
    expect((await db.as(viewer, (q) => q(`select * from ${table}`))).rows.length).toBeGreaterThan(0);
  });

  test('참석 순번을 볼 수 있다', async () => {
    expect((await db.as(viewer, (q) => q('select * from seat_assignments($1, 3)', [s.match]))).rows).toHaveLength(2);
  });

  test.each([
    ['save_match_info', () => [s.match, ...info]],
    ['start_match', () => [s.match]],
    ['finish_match', () => [s.match]],
    ['cancel_match', () => [s.match, 'voting']],
    ['revert_match', () => [s.match, 'playing']],
    ['set_actual', () => [s.match, admin, 'late']],
    ['set_guest_actual', () => [admin, 'late']],
    ['set_quarter', () => [s.match, 1, 1, 0, 1]],
    ['add_goal', () => [s.match, 1, 'unknown', null, 1]],
    ['remove_last_goal', () => [s.match, 1, 1]],
    ['add_quarter', () => [s.match]],
    ['remove_last_quarter', () => [s.match, 1]],
    ['add_guest', () => [s.match, '용병']],
    ['remove_guest', () => [admin]],
    ['set_match_capacity', () => [s.match, 5]],
    ['ensure_this_week_match', () => []],
    ['update_settings', () => ['20:00', 10]],
    ['rename_member', () => [viewer, '새이름']],
    ['set_member_active', () => [admin, false]],
    ['set_member_admin', () => [viewer, true]],
  ] as [string, () => unknown[]][])('%s는 관리자만 할 수 있다', async (name, args) => {
    await expect(db.rpc(viewer, name, ...args())).rejects.toMatchObject(denied);
  });

  test('쓰기 RPC는 투표, 가입 신청, 봇 연결 코드를 빼고 모두 관리자를 검사한다', async () => {
    const { rows } = await db.admin(
      `select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute')
         and p.provolatile='v' and p.prosrc not like '%assert_admin()%' order by 1`);
    expect(rows.map((r) => r.proname)).toEqual(['cast_vote', 'issue_bot_link_code', 'request_join']);
  });
});

test('관리자가 확정한 뒤 시작, 3, 인원, 점수, 종료, 되돌리기를 모두 한다', async () => {
  await s.confirm();
  await s.rpc('start_match', s.match);
  await s.rpc('set_actual', s.match, viewer, 'present');
  await s.rpc('set_quarter', s.match, 1, 1, 0, 1);
  await s.rpc('finish_match', s.match);
  await s.rpc('revert_match', s.match, 'finished');
  await s.rpc('cancel_match', s.match, 'playing');
  await s.rpc('revert_match', s.match, 'cancelled');
  expect(await s.status()).toBe('playing');
});

test('승인 함수는 없다', async () => {
  expect((await db.admin(`select 1 from pg_proc where proname='approve_member'`)).rows).toEqual([]);
});

test('관리자가 뷰어를 관리자로 지정하고 해제한다', async () => {
  await db.rpc(admin, 'set_member_admin', viewer, true);
  await db.rpc(viewer, 'cancel_match', s.match, 'voting');
  await db.rpc(admin, 'set_member_admin', viewer, false);
  expect(await isAdmin(viewer)).toBe(false);
  expect((await db.admin(`select actor_id,after from change_log where action='set_member_admin' order by id`)).rows).toEqual([
    { actor_id: admin, after: { id: viewer, admin: true } },
    { actor_id: admin, after: { id: viewer, admin: false } },
  ]);
});

test.each(['pending', 'inactive'])('%s 회원은 관리자로 지정할 수 없다', async (status) => {
  const p = await db.member('P', status);
  await expect(db.rpc(admin, 'set_member_admin', p, true)).rejects.toMatchObject({ code: 'P0001' });
});

test('마지막 관리자는 해제하거나 비활성화할 수 없다', async () => {
  await expect(db.rpc(admin, 'set_member_admin', admin, false)).rejects.toMatchObject({ code: 'P0001' });
  await expect(db.rpc(admin, 'set_member_active', admin, false)).rejects.toMatchObject({ code: 'P0001' });
});

test('비활성화하면 관리자 권한이 사라지고 다시 활성화해도 돌아오지 않는다', async () => {
  await db.rpc(admin, 'set_member_admin', viewer, true);
  await db.rpc(admin, 'set_member_active', viewer, false);
  expect(await isAdmin(viewer)).toBe(false);
  await db.rpc(admin, 'set_member_active', viewer, true);
  expect(await isAdmin(viewer)).toBe(false);
});

test.each(['pending', 'inactive'])('%s 상태의 관리자는 저장할 수 없다', async (status) => {
  await expect(db.admin('update members set status=$1 where id=$2', [status, admin])).rejects.toThrow(/check/);
});

test('스스로 승인하거나 관리자가 되는 함수는 없다', async () => {
  expect((await db.admin(`select 1 from pg_proc where proname='bootstrap_member'`)).rows).toEqual([]);
});
