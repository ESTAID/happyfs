import { GET } from '@/app/api/vote-open/route';

const { query, send } = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/notify', () => ({ sendToKakaoBot: send }));
vi.mock('@/lib/supabase/server', () => ({
  publicClient: () => {
    const chain = { select: () => chain, eq: () => chain, limit: query };
    return { from: () => chain };
  },
}));

const row = {
  id: 'a1c8ac5c-e997-4b71-9261-05b961929916', week_start: '2026-11-30', status: 'voting',
  starts_at: null, ends_at: null, opponent_name: null, venue_name: null, venue_address: null, venue_place_id: null,
  memo: '', revision: 2, our_score: null, their_score: null, headcount: null, guest_count: null,
};
/** 경기를 다시 찾을 때 기다리는 시간은 가짜 타이머로 넘긴다. */
async function call(authorization?: string) {
  const pending = GET(new Request('https://x.test/api/vote-open', { headers: authorization ? { authorization } : {} }));
  await vi.advanceTimersByTimeAsync(30_000);
  return pending;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout'], now: new Date('2026-11-30T02:00:05Z') });
  query.mockReset().mockResolvedValue({ data: [row], error: null });
  send.mockReset().mockResolvedValue(undefined);
  vi.stubEnv('CRON_SECRET', 'secret');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://happyfs.example');
  vi.stubEnv('KAKAO_BOT_NAME', '해피봇');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test.each([undefined, 'Bearer wrong', 'secret'])('인증값 %j는 거절하고 아무것도 보내지 않는다', async (auth) => {
  expect((await call(auth)).status).toBe(401);
  expect(query).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

test('비밀값이 설정되지 않았으면 빈 값으로 통과하지 않는다', async () => {
  vi.stubEnv('CRON_SECRET', '');
  expect((await call('Bearer ')).status).toBe(401);
  expect(send).not.toHaveBeenCalled();
});

test('이번 주 투표 경기를 찾아 투표 화면 주소와 함께 보낸다', async () => {
  const res = await call('Bearer secret');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, sent: true });
  expect(send).toHaveBeenCalledWith({
    title: '[happyfs] 이번 주 참석 투표',
    body: '11/30(월)~12/3(목)\n@해피봇 투표 화 목 처럼 참석할 요일을 보내 주세요. 못 오면 @해피봇 투표 불참.',
    url: 'https://happyfs.example/matches/a1c8ac5c-e997-4b71-9261-05b961929916?v=2',
  });
});

test('경기가 아직 없으면 잠시 기다렸다가 다시 찾는다', async () => {
  query.mockResolvedValueOnce({ data: [], error: null });
  const res = await call('Bearer secret');
  expect(res.status).toBe(200);
  expect(query).toHaveBeenCalledTimes(2);
  expect(send).toHaveBeenCalledOnce();
});

test('끝까지 없으면 보내지 않고 이유를 남긴다', async () => {
  query.mockResolvedValue({ data: [], error: null });
  const res = await call('Bearer secret');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true, sent: false, reason: 'no-voting-match' });
  expect(send).not.toHaveBeenCalled();
});

test('DB 조회에 실패하면 503이고 보내지 않는다', async () => {
  query.mockResolvedValue({ data: null, error: { message: 'paused' } });
  expect((await call('Bearer secret')).status).toBe(503);
  expect(send).not.toHaveBeenCalled();
});

test('발송에 실패하면 502다', async () => {
  send.mockRejectedValue(new Error('status 401'));
  expect((await call('Bearer secret')).status).toBe(502);
});
