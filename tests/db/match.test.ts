import { createDb, type Db } from './harness';
import { startedMatch, votedMatch } from './scenario';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

const votes = { a: 'attend', b: 'absent' };

test('매칭 정보를 저장하면 투표가 닫힌다', async () => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  expect(await s.status()).toBe('confirmed');
  await expect(s.rpc('cast_vote', s.match, 3, 'late')).rejects.toMatchObject({ code: 'P0001' });
  expect(await db.one(
    `select o.name opponent,v.name venue,v.address from matches m
     join opponents o on o.id=m.opponent_id join venues v on v.id=m.venue_id`,
  )).toEqual({ opponent: '상대팀', venue: '풋살파크 2구장', address: '서울시 주소' });
});

test('매칭 정보를 두 번 저장해도 확정과 전송 기록은 하나다', async () => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  await s.confirm();
  expect(await s.status()).toBe('confirmed');
  expect(await s.outbox()).toEqual({ match_confirmed: 'pending' });
  expect((await db.one('select count(*)::int n from opponents')).n).toBe(1);
  expect((await db.one('select count(*)::int n from venues')).n).toBe(1);
});

test('상대나 구장 이름이 비어 있으면 확정하지 않는다', async () => {
  const s = await votedMatch(db, { votes });
  await expect(
    s.rpc('save_match_info', s.match, ' ', '2026-12-02T09:00:00Z', '구장', '주소', '', null),
  ).rejects.toMatchObject({ code: 'P0001' });
  expect(await s.status()).toBe('voting');
});

test('매칭 정보를 고치면 개정번호가 오른다', async () => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  const before = (await db.one('select revision from matches')).revision as number;
  await s.confirm();
  expect((await db.one('select revision from matches')).revision).toBe(before + 1);
});

test('취소한 경기의 매칭 정보는 고칠 수 없다', async () => {
  const s = await votedMatch(db, { votes });
  await s.rpc('cancel_match', s.match, await s.status());
  await expect(s.confirm()).rejects.toMatchObject({ code: 'P0001' });
});

test('시작하면 4쿼터를 만든다', async () => {
  const s = await startedMatch(db, { votes });
  expect(await s.status()).toBe('playing');
  expect((await db.admin('select number from quarters order by number')).rows.map((r) => r.number)).toEqual([1, 2, 3, 4]);
});

test('종료를 두 번 누르면 두 번째는 거절되고 결과 글은 하나다', async () => {
  const s = await startedMatch(db, { votes });
  await s.rpc('finish_match', s.match);
  await expect(s.rpc('finish_match', s.match)).rejects.toMatchObject({ code: 'P0001' });
  expect(await s.outbox()).toEqual({ match_confirmed: 'pending', match_result: 'pending' });
});

test('투표 중에는 시작하거나 종료할 수 없다', async () => {
  const s = await votedMatch(db, { votes });
  await expect(s.rpc('start_match', s.match)).rejects.toMatchObject({ code: 'P0001' });
  await expect(s.rpc('finish_match', s.match)).rejects.toMatchObject({ code: 'P0001' });
});

test('확정을 취소하면 명단과 글은 취소되고 투표는 남는다', async () => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  await s.rpc('revert_match', s.match, 'confirmed');
  expect(await s.status()).toBe('voting');
  expect((await db.one('select count(*)::int n from match_rosters')).n).toBe(0);
  expect((await db.one('select count(*)::int n from votes')).n).toBe(2);
  expect(await s.outbox()).toEqual({ match_confirmed: 'cancelled' });
  await s.confirm();
  expect(await s.outbox()).toEqual({ match_confirmed: 'pending' });
});

test('종료를 취소하고 다시 종료해도 결과 글은 하나다', async () => {
  const s = await startedMatch(db, { votes });
  await s.rpc('finish_match', s.match);
  await s.rpc('revert_match', s.match, 'finished');
  expect(await s.status()).toBe('playing');
  expect((await s.outbox()).match_result).toBe('cancelled');
  await s.rpc('finish_match', s.match);
  expect((await s.outbox()).match_result).toBe('pending');
});

test('화면에서 본 상태와 다르면 되돌리지 않는다', async () => {
  const s = await startedMatch(db, { votes });
  await expect(s.rpc('revert_match', s.match, 'confirmed')).rejects.toMatchObject({ code: 'P0001' });
  expect(await s.status()).toBe('playing');
});

test('투표 중인 경기는 되돌릴 수 없다', async () => {
  const s = await votedMatch(db, { votes });
  await expect(s.rpc('revert_match', s.match, 'voting')).rejects.toMatchObject({ code: 'P0001' });
});

test('투표 중 취소한 경기를 복구한다', async () => {
  const s = await votedMatch(db, { votes });
  await db.admin(`insert into outbox(match_id,kind) values ($1,'vote_open')`, [s.match]);
  await s.rpc('cancel_match', s.match, await s.status());
  expect(await s.status()).toBe('cancelled');
  expect(await s.outbox()).toEqual({ vote_open: 'cancelled' });
  await s.rpc('revert_match', s.match, 'cancelled');
  expect(await s.status()).toBe('voting');
  expect(await s.outbox()).toEqual({ vote_open: 'pending' });
});

test.each(['confirmed', 'playing'])('%s에서 취소한 경기를 복구한다', async (status) => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  if (status === 'playing') await s.rpc('start_match', s.match);
  await s.rpc('cancel_match', s.match, await s.status());
  expect(await s.outbox()).toEqual({ match_confirmed: 'cancelled' });
  await s.rpc('revert_match', s.match, 'cancelled');
  expect(await s.status()).toBe(status);
  expect(await s.outbox()).toEqual({ match_confirmed: 'pending' });
});

test('종료된 경기는 취소할 수 없다', async () => {
  const s = await startedMatch(db, { votes });
  await s.rpc('finish_match', s.match);
  await expect(s.rpc('cancel_match', s.match, await s.status())).rejects.toMatchObject({ code: 'P0001' });
});

test('이미 보낸 글은 되돌리거나 다시 확정해도 다시 보내지 않는다', async () => {
  const s = await votedMatch(db, { votes });
  await s.confirm();
  await db.admin(`update outbox set status='sent', sent_at=now()`);
  await s.rpc('revert_match', s.match, 'confirmed');
  expect(await s.outbox()).toEqual({ match_confirmed: 'sent' });
  await s.confirm();
  expect(await s.outbox()).toEqual({ match_confirmed: 'sent' });
});

test('상태 변경은 누가 했는지 이력에 남는다', async () => {
  const s = await startedMatch(db, { votes });
  expect(await db.one(`select actor_id,before,after from change_log where action='start_match'`)).toEqual({
    actor_id: s.ids.a, before: { status: 'confirmed' }, after: { status: 'playing' },
  });
});

test('투표로 되돌린 뒤 다시 시작하면 새 투표로 참석 초안을 만든다', async () => {
  const s = await startedMatch(db, { votes });
  await s.rpc('revert_match', s.match, 'playing');
  await s.rpc('revert_match', s.match, 'confirmed');
  await db.rpc(s.ids.b!, 'cast_vote', s.match, 3, 'late');
  await s.confirm();
  await s.rpc('start_match', s.match);
  expect(await s.row('participations', s.ids.b!)).toMatchObject({ actual: 'late' });
});

test('화면에서 본 상태와 다르면 경기를 취소하지 않는다', async () => {
  const s = await startedMatch(db, { votes });
  await expect(s.rpc('cancel_match', s.match, 'confirmed')).rejects.toMatchObject({ code: 'P0001' });
  expect(await s.status()).toBe('playing');
});

test('투표로 되돌리면 이전 점수도 지운다', async () => {
  const s = await startedMatch(db, { votes });
  await s.rpc('set_quarter', s.match, 1, 5, 2, 1);
  await s.rpc('revert_match', s.match, 'playing');
  await s.rpc('revert_match', s.match, 'confirmed');
  await s.confirm();
  await s.rpc('start_match', s.match);
  expect(await db.one('select our_score,their_score from quarters where number=1')).toEqual({ our_score: 0, their_score: 0 });
});

test('시작 시각을 바꾸면 종료 시각은 2시간 뒤가 된다', async () => {
  const s = await votedMatch(db, { votes });
  await s.rpc('save_match_info', s.match, '상대팀', '2026-12-02T13:30:00Z', '구장', '주소', '', null);
  const row = await db.one('select starts_at,ends_at from matches');
  expect((row.starts_at as Date).toISOString()).toBe('2026-12-02T13:30:00.000Z');
  expect((row.ends_at as Date).toISOString()).toBe('2026-12-02T15:30:00.000Z');
});

test('시작 시각이 없으면 확정하지 않는다', async () => {
  const s = await votedMatch(db, { votes });
  await expect(s.rpc('save_match_info', s.match, '상대팀', null, '구장', '주소', '', null)).rejects.toMatchObject({ code: 'P0001' });
});

const save = (s: Awaited<ReturnType<typeof votedMatch>>, placeId: string | null) =>
  s.rpc('save_match_info', s.match, '상대팀', '2026-12-02T11:00:00Z', '구장', '주소', '', placeId);

test('고른 카카오맵 장소는 ID만 저장한다', async () => {
  const s = await votedMatch(db, { votes });
  await save(s, '27531028');
  expect(await db.one('select name,address,place_id from venues')).toEqual({ name: '구장', address: '주소', place_id: '27531028' });
  expect((await db.one('select venue_place_id from public_matches')).venue_place_id).toBe('27531028');
});

test('연결을 해제하고 저장하면 장소 ID를 지운다', async () => {
  const s = await votedMatch(db, { votes });
  await save(s, '27531028');
  await save(s, null);
  expect((await db.one('select place_id from venues')).place_id).toBeNull();
});

test.each(['http://evil.test', '1/../2', 'abc', '1'.repeat(21)])('숫자가 아닌 장소 ID %s는 저장하지 않는다', async (placeId) => {
  const s = await votedMatch(db, { votes });
  await expect(save(s, placeId)).rejects.toThrow(/check/);
});
