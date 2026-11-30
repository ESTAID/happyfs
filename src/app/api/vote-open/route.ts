import { sendToKakaoBot } from '@/lib/notify';
import { messageFor, shareUrl } from '@/lib/messages';
import { thisMonday } from '@/lib/time';
import { findVotingMatch } from '@/server/queries';

/** 같은 시각에 도는 DB 예약이 이번 주 경기를 만들 때까지 기다리는 횟수와 간격. */
const ATTEMPTS = 3;
const WAIT_MS = 3000;

/**
 * 월요일 11시(KST)에 Vercel cron이 부른다. 이번 주 투표가 열렸다고 카카오톡 봇으로 알린다.
 * 보낸 기록은 남기지 않는다. 서버에는 outbox에 쓸 권한이 없다.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const week = thisMonday();
  let match = null;
  try {
    for (let i = 0; i < ATTEMPTS && !match; i++) {
      if (i > 0) await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
      match = await findVotingMatch(week);
    }
  } catch (error) {
    console.error('vote-open lookup failed', error instanceof Error ? error.message : error);
    return Response.json({ ok: false }, { status: 503 });
  }
  if (!match) {
    console.warn('vote-open: no voting match for week', week);
    return Response.json({ ok: true, sent: false, reason: 'no-voting-match' });
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  try {
    await sendToKakaoBot(messageFor('vote_open', match, [], shareUrl(origin, match), process.env.KAKAO_BOT_NAME || '봇'));
  } catch (error) {
    console.error('vote-open send failed', error instanceof Error ? error.message : error);
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, sent: true });
}
