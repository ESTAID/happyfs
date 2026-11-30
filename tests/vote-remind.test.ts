import { GET } from '@/app/api/vote-remind/route';

const { find, rpc, send } = vi.hoisted(() => ({ find: vi.fn(), rpc: vi.fn(), send: vi.fn() }));
vi.mock('@/server/queries', () => ({ findVotingMatch: find }));
vi.mock('@/lib/supabase/server', () => ({ publicClient: () => ({ rpc }) }));
vi.mock('@/lib/notify', () => ({ sendBotText: send }));

const unvoted = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `회원${i}`, bot_user_key: `k${i}` }));
const call = (authorization?: string) =>
  GET(new Request('https://x.test/api/vote-remind', { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-30T04:00:05Z') });
  find.mockReset().mockResolvedValue({ id: 'm1', weekStart: '2026-11-30', status: 'voting' });
  rpc.mockReset().mockResolvedValue({ data: unvoted(1), error: null });
  send.mockReset().mockResolvedValue(undefined);
  vi.stubEnv('CRON_SECRET', 'secret');
  vi.stubEnv('BOT_DB_SECRET', 'db');
  vi.stubEnv('KAKAO_BOT_NAME', '해피봇');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([undefined, 'Bearer wrong'])('인증값 %j는 401이고 아무것도 하지 않는다', async (auth) => {
  expect((await call(auth)).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

test('이번 주 투표 경기가 없으면 보내지 않는다', async () => {
  find.mockResolvedValue(null);
  const res = await call('Bearer secret');
  expect(await res.json()).toEqual({ ok: true, sent: 0 });
  expect(find).toHaveBeenCalledWith('2026-11-30');
  expect(rpc).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

test('미투표자가 없으면 보내지 않는다', async () => {
  rpc.mockResolvedValue({ data: [], error: null });
  expect(await (await call('Bearer secret')).json()).toEqual({ ok: true, sent: 0 });
  expect(send).not.toHaveBeenCalled();
});

test('미투표자를 멘션해 보낸다', async () => {
  rpc.mockResolvedValue({ data: [{ name: 'B', bot_user_key: 'k1' }, { name: 'C', bot_user_key: null }], error: null });
  expect(await (await call('Bearer secret')).json()).toEqual({ ok: true, sent: 1 });
  expect(rpc).toHaveBeenCalledWith('bot_unvoted', { p_secret: 'db' });
  expect(send).toHaveBeenCalledWith({
    text: '아직 이번 주 투표를 하지 않았어요.\n{{#mentions.m0}} C\n@해피봇 투표 화 목 처럼 보내 주세요.',
    mentions: { m0: { type: 'botUserKey', id: 'k1' } },
  });
});

test('멘션이 15명을 넘으면 두 번 보낸다', async () => {
  rpc.mockResolvedValue({ data: unvoted(16), error: null });
  expect(await (await call('Bearer secret')).json()).toEqual({ ok: true, sent: 2 });
  expect(send).toHaveBeenCalledTimes(2);
});

test('DB 조회가 실패하면 503', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  expect((await call('Bearer secret')).status).toBe(503);
  expect(send).not.toHaveBeenCalled();
});

test('발송이 실패하면 502', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockRejectedValue(new Error('sendCount 0'));
  expect((await call('Bearer secret')).status).toBe(502);
});
