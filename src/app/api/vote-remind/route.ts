import { sendBotText } from '@/lib/notify';
import { reminderMessages, type Unvoted } from '@/lib/reminder';
import { publicClient } from '@/lib/supabase/server';
import { thisMonday } from '@/lib/time';
import { findVotingMatch } from '@/server/queries';

/**
 * 월요일 13·14·15시(KST)에 Supabase 예약 작업(pg_cron + pg_net)이 부른다. 설정은 README의 봇 투표 절. 이번 주 투표를 하지 않은 회원만 멘션한다.
 * 모두 투표했으면 보내지 않는다.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }

  let unvoted: Unvoted[];
  try {
    if (!(await findVotingMatch(thisMonday()))) return Response.json({ ok: true, sent: 0 });
    const { data, error } = await publicClient().rpc('bot_unvoted', { p_secret: process.env.BOT_DB_SECRET });
    if (error) throw new Error(error.message);
    unvoted = (data as { name: string; bot_user_key: string | null }[]).map((row) => ({
      name: row.name,
      botUserKey: row.bot_user_key,
    }));
  } catch (error) {
    console.error('vote-remind lookup failed', error instanceof Error ? error.message : error);
    return Response.json({ ok: false }, { status: 503 });
  }

  const messages = reminderMessages(unvoted, process.env.KAKAO_BOT_NAME || '봇');
  try {
    for (const message of messages) await sendBotText(message);
  } catch (error) {
    console.error('vote-remind send failed', error instanceof Error ? error.message : error);
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, sent: messages.length });
}
