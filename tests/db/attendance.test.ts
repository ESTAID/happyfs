import { createDb, type Db } from './harness';
import { startedMatch, votedMatch } from './scenario';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

test('불참 투표자가 실제 참석해도 투표 원본은 유지된다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend', b: 'absent' } });
  await s.rpc('set_actual', s.match, s.ids.b, 'present');
  expect(await s.row('match_rosters', s.ids.b!)).toMatchObject({ vote: 'absent', assignment: 'none' });
  expect(await s.row('participations', s.ids.b!)).toMatchObject({ actual: 'present' });
  expect((await db.one('select choice from votes where member_id=$1', [s.ids.b])).choice).toBe('absent');
});

test('확정하면 활성 회원 전원의 투표와 배정을 저장한다', async () => {
  const s = await votedMatch(db, { votes: { a: 'attend', b: 'late', c: 'attend', d: 'absent', e: null }, capacity: 2 });
  await db.member('P', 'pending');
  await s.confirm();
  const { rows } = await db.admin(
    'select m.name,r.vote,r.assignment from match_rosters r join members m on m.id=r.member_id order by m.name');
  expect(rows).toEqual([
    { name: 'a', vote: 'attend', assignment: 'confirmed' },
    { name: 'b', vote: 'late', assignment: 'confirmed' },
    { name: 'c', vote: 'attend', assignment: 'waiting' },
    { name: 'd', vote: 'absent', assignment: 'none' },
    { name: 'e', vote: null, assignment: 'none' },
  ]);
});

test('경기를 시작하면 배정에 따라 실제 참석 초안을 만든다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend', b: 'late', c: 'attend', d: 'absent', e: null }, capacity: 2 });
  const { rows } = await db.admin(
    'select m.name,p.actual from participations p join members m on m.id=p.member_id order by m.name');
  expect(rows).toEqual([
    { name: 'a', actual: 'present' },
    { name: 'b', actual: 'late' },
    { name: 'c', actual: 'absent' },
    { name: 'd', actual: 'absent' },
    { name: 'e', actual: 'absent' },
  ]);
  expect(s.match).toBeTruthy();
});

test('대기였던 용병은 불참, 확정 용병은 참석으로 시작한다', async () => {
  const s = await votedMatch(db, { votes: { a: 'attend' }, capacity: 2 });
  await s.rpc('add_guest', s.match, '용병1');
  await db.admin(`update guests set added_at='2026-11-01T03:00:00Z'`);
  await s.rpc('add_guest', s.match, '용병2');
  await s.confirm();
  await s.rpc('start_match', s.match);
  expect((await db.admin('select name,assignment,actual from guests order by name')).rows).toEqual([
    { name: '용병1', assignment: 'confirmed', actual: 'present' },
    { name: '용병2', assignment: 'waiting', actual: 'absent' },
  ]);
});

test('확정 뒤에 추가한 용병은 경기 시작 때 참석이다', async () => {
  const s = await votedMatch(db, { votes: { a: 'attend' } });
  await s.confirm();
  await s.rpc('add_guest', s.match, '용병');
  await s.rpc('start_match', s.match);
  expect((await db.one('select actual from guests')).actual).toBe('present');
});

test('경기 시작 뒤 가입한 회원도 실제 참석으로 넣을 수 있다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend' } });
  const late = await db.member('새회원');
  await s.rpc('set_actual', s.match, late, 'present');
  expect(await s.row('participations', late)).toMatchObject({ actual: 'present' });
});

test('종료한 뒤에도 실제 참석을 고치고 이력을 남긴다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend', b: 'attend' } });
  await s.rpc('finish_match', s.match);
  await s.rpc('set_actual', s.match, s.ids.b, 'absent');
  expect(await db.one(`select actor_id,before,after from change_log where action='set_actual'`)).toEqual({
    actor_id: s.ids.a,
    before: { member_id: s.ids.b, actual: 'present' },
    after: { member_id: s.ids.b, actual: 'absent' },
  });
});

test('용병의 실제 참석을 고친다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend' } });
  const guest = await s.rpc('add_guest', s.match, '용병');
  await s.rpc('set_guest_actual', guest, 'absent');
  expect((await db.one('select actual from guests')).actual).toBe('absent');
});

test('시작 전에는 실제 참석을 고칠 수 없다', async () => {
  const s = await votedMatch(db, { votes: { a: 'attend' } });
  await s.confirm();
  await expect(s.rpc('set_actual', s.match, s.ids.a, 'absent')).rejects.toMatchObject({ code: 'P0001' });
});

test('시작을 취소하고 다시 시작해도 조정한 참석과 점수가 남는다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend', b: 'absent' } });
  await s.rpc('set_actual', s.match, s.ids.b, 'present');
  await s.rpc('set_quarter', s.match, 1, 2, 1, 1);
  await s.rpc('revert_match', s.match, 'playing');
  await s.rpc('start_match', s.match);
  expect(await s.row('participations', s.ids.b!)).toMatchObject({ actual: 'present' });
  expect(await db.one('select our_score,their_score from quarters where number=1')).toEqual({ our_score: 2, their_score: 1 });
});
