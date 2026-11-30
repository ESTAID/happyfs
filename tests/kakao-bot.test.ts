import { POST } from '@/app/api/kakao-bot/route';

const { rpc, pending } = vi.hoisted(() => ({ rpc: vi.fn(), pending: [] as Promise<unknown>[] }));
vi.mock('next/server', async (original) => ({
  ...(await original<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    pending.push(Promise.resolve().then(task));
  },
}));
vi.mock('@/lib/supabase/server', () => ({ publicClient: () => ({ rpc }) }));

const event = (content: string, room = 'bg2_room', t = 'MESSAGE_CREATE') => ({
  op: 0,
  t,
  d: { id: 1, content, botGroupKey: room, botUserKey: 'buk_a', isChannelChatroom: false, callbackToken: 'cb' },
});
async function call(body: unknown, secret: string | null = 'hook') {
  const res = await POST(
    new Request('https://x.test/api/kakao-bot', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(secret !== null && { 'x-happyfs-secret': secret }) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
  await Promise.all(pending.splice(0));
  return res;
}

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  vi.stubEnv('KAKAO_BOT_WEBHOOK_SECRET', 'hook');
  vi.stubEnv('KAKAO_BOT_GROUP_KEY', 'bg2_room');
  vi.stubEnv('BOT_DB_SECRET', 'db');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([null, 'wrong'])('헤더 비밀값 %j는 401이고 아무것도 하지 않는다', async (secret) => {
  expect((await call(event('투표 화'), secret)).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
});

test('비밀값이 설정되지 않았으면 빈 헤더로 통과하지 않는다', async () => {
  vi.stubEnv('KAKAO_BOT_WEBHOOK_SECRET', '');
  expect((await call(event('투표 화'), '')).status).toBe(401);
  expect(rpc).not.toHaveBeenCalled();
});

test('투표 명령은 204로 답하고 bot_vote를 부른다', async () => {
  const res = await call(event('투표 화 목'));
  expect(res.status).toBe(204);
  expect(await res.text()).toBe('');
  expect(rpc).toHaveBeenCalledWith('bot_vote', { p_secret: 'db', p_bot_user: 'buk_a', p_days: [2, 4] });
});

test('연결 명령은 bot_link를 부른다', async () => {
  expect((await call(event('연결 123456'))).status).toBe(204);
  expect(rpc).toHaveBeenCalledWith('bot_link', { p_secret: 'db', p_bot_user: 'buk_a', p_code: '123456' });
});

test.each([
  ['다른 방', event('투표 화', 'bg2_other')],
  ['다른 이벤트', event('투표 화', 'bg2_room', 'CHAT_JOIN')],
  ['읽을 수 없는 명령', event('투표 금')],
])('%s은 204로 답하고 아무것도 부르지 않는다', async (_, body) => {
  expect((await call(body)).status).toBe(204);
  expect(rpc).not.toHaveBeenCalled();
});

test('JSON이 아니면 400', async () => {
  expect((await call('{')).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});

test('DB 오류는 로그만 남긴다', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
  expect((await call(event('투표 화'))).status).toBe(204);
  expect(log).toHaveBeenCalledWith('kakao-bot bot_vote failed', 'boom');
});

test('방 키가 설정되지 않았으면 방 키 없는 이벤트도 처리하지 않는다', async () => {
  vi.stubEnv('KAKAO_BOT_GROUP_KEY', undefined);
  const body = event('투표 화');
  delete (body.d as Partial<typeof body.d>).botGroupKey;
  expect((await call(body)).status).toBe(204);
  expect(rpc).not.toHaveBeenCalled();
});
