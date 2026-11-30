import 'server-only';
import type { Message } from './messages';
import type { BotText } from './reminder';

const SEND_URL = 'https://kapi.kakao.com/v1/bot/send_message';

/**
 * 카카오톡 봇으로 정해 둔 채팅방에 메시지를 보낸다.
 * 봇은 초대된 방에만 보낼 수 있고, 방 키(botGroupKey)는 그 방에서 봇을 멘션했을 때 오는 이벤트로 얻는다.
 */
export async function sendToKakaoBot(message: Message): Promise<void> {
  await send({ text: `${message.title}\n${message.body}\n\n${message.url}`, mentions: {} });
}

/** 글 안의 `{{#mentions.키}}` 자리에 extra.mentions의 사용자를 멘션해 보낸다. */
export async function sendBotText(message: BotText): Promise<void> {
  await send(message);
}

async function send({ text, mentions }: BotText): Promise<void> {
  const token = process.env.KAKAO_BOT_TOKEN;
  const groupKey = process.env.KAKAO_BOT_GROUP_KEY;
  if (!token || !groupKey) throw new Error('카카오톡 봇이 설정되지 않았어요');

  const reply = await fetch(SEND_URL, {
    method: 'POST',
    headers: { Authorization: `KakaoAK ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      botGroupKey: groupKey,
      skillResponse: {
        version: '2.0',
        template: { outputs: [{ simpleText: { text } }] },
        ...(Object.keys(mentions).length > 0 && { extra: { mentions } }),
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!reply.ok) throw new Error(`카카오톡 봇 발송 실패: status ${reply.status}`);
  // 200이어도 방 키가 틀리면 한 건도 보내지 못한다.
  const { sendCount } = (await reply.json()) as { sendCount?: number };
  if (!sendCount) throw new Error(`카카오톡 봇 발송 실패: sendCount ${sendCount ?? 0}`);
}
