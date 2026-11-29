import { createDb, type Db } from './harness';

let db: Db;
beforeEach(async () => {
  db = await createDb();
});
afterEach(() => db.close());

test('같은 week_start 경기는 하나만 저장된다', async () => {
  await db.match({ week_start: '2026-11-30' });
  await expect(db.match({ week_start: '2026-11-30' })).rejects.toThrow(/unique/);
});

test('기본 설정은 일요일 20시 12명', async () => {
  expect((await db.admin('select weekday,start_time,capacity from settings')).rows[0]).toEqual({
    weekday: 0,
    start_time: '20:00:00',
    capacity: 12,
  });
});

test.each(['2026-12-06T09:00:00Z', '2026-12-06T10:59:59Z', '2026-12-06T12:00:00Z'])('경기는 2시간이어야 한다: 종료 %s', async (ends_at) => {
  await expect(db.match({ ends_at })).rejects.toThrow(/check/);
});

test('점수는 음수가 될 수 없다', async () => {
  const id = await db.match();
  await expect(
    db.admin('insert into quarters(match_id,number,our_score) values ($1,1,-1)', [id]),
  ).rejects.toThrow(/check/);
});
