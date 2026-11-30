import { sendBotText, sendToKakaoBot } from '@/lib/notify';

const message = { title: '[happyfs] 이번 주 참석 투표', body: '11/30(월)~12/3(목)', url: 'https://happyfs.example/matches/m1?v=1' };
const reply = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));

beforeEach(() => {
  vi.stubEnv('KAKAO_BOT_TOKEN', 'bot-token');
  vi.stubEnv('KAKAO_BOT_GROUP_KEY', 'bg2_room');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('봇 토큰은 헤더로만 보내고 방 키와 문구를 본문에 담는다', async () => {
  const fetch = reply({ totalCount: 1, sendCount: 1, errorCount: 0 });
  vi.stubGlobal('fetch', fetch);
  await sendToKakaoBot(message);

  const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('https://kapi.kakao.com/v1/bot/send_message');
  expect(init.method).toBe('POST');
  expect(new Headers(init.headers).get('authorization')).toBe('KakaoAK bot-token');
  expect(JSON.parse(init.body as string)).toEqual({
    botGroupKey: 'bg2_room',
    skillResponse: {
      version: '2.0',
      template: { outputs: [{ simpleText: { text: `${message.title}\n${message.body}\n\n${message.url}` } }] },
    },
  });
  expect(init.body).not.toContain('bot-token');
});

test.each(['KAKAO_BOT_TOKEN', 'KAKAO_BOT_GROUP_KEY'])('%s가 없으면 보내지 않고 실패한다', async (name) => {
  vi.stubEnv(name, '');
  const fetch = reply({});
  vi.stubGlobal('fetch', fetch);
  await expect(sendToKakaoBot(message)).rejects.toThrow('카카오톡 봇이 설정되지 않았어요');
  expect(fetch).not.toHaveBeenCalled();
});

test('카카오가 오류 상태를 돌려주면 실패한다', async () => {
  vi.stubGlobal('fetch', reply({ msg: 'invalid' }, 401));
  await expect(sendToKakaoBot(message)).rejects.toThrow('status 401');
});

test('200이어도 한 건도 보내지 못했으면 실패한다', async () => {
  vi.stubGlobal('fetch', reply({ totalCount: 1, sendCount: 0, errorCount: 1 }));
  await expect(sendToKakaoBot(message)).rejects.toThrow('sendCount 0');
});

test('sendBotText는 멘션할 사용자를 extra.mentions에 싣는다', async () => {
  const fetch = reply({ totalCount: 1, sendCount: 1, errorCount: 0 });
  vi.stubGlobal('fetch', fetch);
  const mentions = { m0: { type: 'botUserKey' as const, id: 'buk_a' } };
  await sendBotText({ text: '{{#mentions.m0}} 투표해 주세요', mentions });

  const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
  expect(JSON.parse(init.body as string)).toEqual({
    botGroupKey: 'bg2_room',
    skillResponse: {
      version: '2.0',
      template: { outputs: [{ simpleText: { text: '{{#mentions.m0}} 투표해 주세요' } }] },
      extra: { mentions },
    },
  });
});

test('sendBotText도 한 건도 보내지 못했으면 실패한다', async () => {
  vi.stubGlobal('fetch', reply({ totalCount: 1, sendCount: 0, errorCount: 1 }));
  await expect(sendBotText({ text: 'x', mentions: {} })).rejects.toThrow('sendCount 0');
});
