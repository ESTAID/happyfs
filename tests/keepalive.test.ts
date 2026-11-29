import { GET } from '@/app/api/keepalive/route';

const limit = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/server', () => ({
  publicClient: () => ({ from: () => ({ select: () => ({ limit }) }) }),
}));

const call = (authorization?: string) =>
  GET(new Request('https://x.test/api/keepalive', { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  limit.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv('CRON_SECRET', 'secret');
});
afterEach(() => vi.unstubAllEnvs());

test.each([undefined, 'Bearer wrong', 'secret'])('인증값 %j는 거절하고 DB를 부르지 않는다', async (auth) => {
  expect((await call(auth)).status).toBe(401);
  expect(limit).not.toHaveBeenCalled();
});

test('비밀값이 설정되지 않았으면 빈 값으로 통과하지 않는다', async () => {
  vi.stubEnv('CRON_SECRET', '');
  expect((await call('Bearer ')).status).toBe(401);
  expect((await call('Bearer undefined')).status).toBe(401);
  expect(limit).not.toHaveBeenCalled();
});

test('올바른 인증값이면 한 행을 조회한다', async () => {
  expect((await call('Bearer secret')).status).toBe(200);
  expect(limit).toHaveBeenCalledWith(1);
});

test('DB 조회에 실패하면 503이다', async () => {
  limit.mockResolvedValue({ error: { message: 'paused' } });
  expect((await call('Bearer secret')).status).toBe(503);
});
