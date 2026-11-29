import { outcome, type Kind, type PublicMatch, type Quarter } from './match';
import { formatKst } from './time';

export interface Message {
  title: string;
  body: string;
  url: string;
}

const join = (...values: (string | null)[]) => values.filter(Boolean).join(' · ');
const opponent = (match: PublicMatch) => match.opponentName ?? '상대 미정';

export function ogText(match: PublicMatch): { title: string; description: string } {
  const when = formatKst(match.startsAt, match.endsAt);
  const our = match.ourScore ?? 0;
  const their = match.theirScore ?? 0;
  switch (match.status) {
    case 'voting':
      return { title: '이번 주 참석 투표', description: join(when, 'happyfs') };
    case 'confirmed':
    case 'playing':
      return { title: `happyfs vs ${opponent(match)}`, description: join(when, match.venueName, match.venueAddress) };
    case 'finished':
      return {
        title: `happyfs ${our}:${their} ${opponent(match)}`,
        description: join(outcome(our, their), when, match.venueName),
      };
    case 'cancelled':
      return { title: '경기 취소', description: when };
  }
}

export function messageFor(kind: Kind, match: PublicMatch, quarters: Quarter[], url: string): Message {
  const when = formatKst(match.startsAt, match.endsAt);
  if (kind === 'vote_open') {
    return { title: '[happyfs] 이번 주 참석 투표', body: `${when}\n참석, 늦참, 불참을 눌러 주세요.`, url };
  }
  if (kind === 'match_confirmed') {
    const place = match.venueAddress ? `${match.venueName} (${match.venueAddress})` : match.venueName;
    const guests = match.guestCount ? ` (용병 ${match.guestCount}명 포함)` : '';
    return {
      title: '[happyfs] 매칭 완료',
      body: [`happyfs vs ${opponent(match)}`, when, place, `참석 ${match.headcount ?? 0}명${guests}`]
        .filter(Boolean)
        .join('\n'),
      url,
    };
  }
  const our = match.ourScore ?? 0;
  const their = match.theirScore ?? 0;
  return {
    title: `[happyfs] 경기 종료 · ${outcome(our, their)}`,
    body: [
      `happyfs ${our} : ${their} ${opponent(match)}`,
      quarters.map((q) => `${q.number}Q ${q.ourScore}:${q.theirScore}`).join(' / '),
    ].join('\n'),
    url,
  };
}

/** 카카오톡은 URL별로 미리보기를 캐시하므로 내용이 바뀌면 주소도 바뀌어야 한다. */
export function shareUrl(origin: string, match: Pick<PublicMatch, 'id' | 'revision'>): string {
  return `${origin.replace(/\/$/, '')}/matches/${match.id}?v=${match.revision}`;
}
