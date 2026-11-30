import { after } from 'next/server';
import { parseBotCommand } from '@/lib/bot-command';
import { publicClient } from '@/lib/supabase/server';

interface BotEvent {
  op?: number;
  t?: string;
  d?: { content?: string; botGroupKey?: string; botUserKey?: string };
}

/**
 * 카카오톡 봇 웹훅. 동호회 방에서 봇을 멘션한 투표와 연결 명령을 받는다.
 * 카카오는 1초 안에 2xx를 기다리므로 바로 답하고 DB 호출은 응답 뒤에 한다. 봇은 답장하지 않는다.
 */
export async function POST(request: Request) {
  const secret = process.env.KAKAO_BOT_WEBHOOK_SECRET;
  if (!secret || request.headers.get('x-happyfs-secret') !== secret) {
    return new Response(null, { status: 401 });
  }

  let event: BotEvent;
  try {
    event = (await request.json()) as BotEvent;
  } catch {
    return new Response(null, { status: 400 });
  }

  const { content, botGroupKey, botUserKey: user } = event.d ?? {};
  if (
    event.op === 0 &&
    event.t === 'MESSAGE_CREATE' &&
    !!botGroupKey &&
    botGroupKey === process.env.KAKAO_BOT_GROUP_KEY &&
    user &&
    typeof content === 'string'
  ) {
    const command = parseBotCommand(content);
    if (command.kind === 'vote') {
      after(() => call('bot_vote', { p_bot_user: user, p_days: command.days }));
    } else if (command.kind === 'link') {
      after(() => call('bot_link', { p_bot_user: user, p_code: command.code }));
    }
  }
  return new Response(null, { status: 204 });
}

async function call(name: 'bot_vote' | 'bot_link', args: Record<string, unknown>) {
  const { error } = await publicClient().rpc(name, { p_secret: process.env.BOT_DB_SECRET, ...args });
  if (error) console.error(`kakao-bot ${name} failed`, error.message);
}
