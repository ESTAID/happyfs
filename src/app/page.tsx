import Link from 'next/link';
import { ConfirmButton } from '@/components/confirm-button';
import { STATUS_LABEL, outcome, type MatchStatus, type PublicMatch } from '@/lib/match';
import { formatKst } from '@/lib/time';
import { ensureThisWeekMatch } from '@/server/actions';
import { getViewer, listMatches } from '@/server/queries';

export const dynamic = 'force-dynamic';

const TODO: Record<MatchStatus, string> = {
  voting: '참석 투표하기',
  confirmed: '매칭 정보 보기',
  playing: '점수 입력하기',
  finished: '결과 보기',
  cancelled: '자세히 보기',
};

/** Asia/Seoul 기준 이번 주 월요일. */
function thisMonday(): string {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  kst.setUTCDate(kst.getUTCDate() - ((kst.getUTCDay() + 6) % 7));
  return kst.toISOString().slice(0, 10);
}

function title(m: PublicMatch): string {
  return m.opponentName ? `happyfs vs ${m.opponentName}` : '상대 미정';
}

export default async function Home() {
  const [matches, viewer] = await Promise.all([listMatches(), getViewer()]);
  const isMember = viewer.member?.status === 'active';
  const open = matches.filter((m) => m.status !== 'finished' && m.status !== 'cancelled');
  const past = matches.filter((m) => m.status === 'finished' || m.status === 'cancelled');
  const hasThisWeek = matches.some((m) => m.weekStart === thisMonday());

  return (
    <>
      <h1 className="pt-8 pb-4 text-2xl font-bold">{open.length ? '다가오는 경기' : 'happyfs 경기 기록'}</h1>
      {open.map((m) => (
        <article key={m.id} className="mb-4 border-l-4 border-brand bg-surface p-4">
          <p className="text-sm font-semibold text-brand">{STATUS_LABEL[m.status]}</p>
          <h2 className="mt-1 text-xl font-bold">{title(m)}</h2>
          <p className="mt-1">{formatKst(m.startsAt, m.endsAt)}</p>
          {m.venueName ? <p>{m.venueName}</p> : null}
          <Link href={`/matches/${m.id}`} className="btn btn-primary mt-4 w-full">
            {isMember ? TODO[m.status] : '경기 보기'}
          </Link>
        </article>
      ))}
      {!open.length ? <p className="mb-4">예정된 경기가 없어요. 투표는 월요일 오전 11시에 열려요.</p> : null}
      {isMember && !hasThisWeek ? (
        <ConfirmButton label="이번 주 투표 열기" question="이번 주 경기를 만들고 투표를 열까요?" action={ensureThisWeekMatch} />
      ) : null}
      <h2 className="mt-10 mb-2 text-lg font-bold">지난 경기</h2>
      {past.length ? (
        <ul>
          {past.map((m) => (
            <li key={m.id} className="border-b border-line">
              <Link href={`/matches/${m.id}`} className="flex min-h-16 items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{title(m)}</span>
                  <span className="block text-sm text-muted">{formatKst(m.startsAt, m.endsAt)}</span>
                </span>
                <Score match={m} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted">아직 기록한 경기가 없어요.</p>
      )}
    </>
  );
}

function Score({ match: m }: { match: PublicMatch }) {
  if (m.status === 'cancelled') return <span className="shrink-0 text-muted">취소</span>;
  const our = m.ourScore ?? 0;
  const their = m.theirScore ?? 0;
  return (
    <span className="shrink-0 text-right">
      <span className="block text-xl font-bold tabular-nums">
        {our} : {their}
      </span>
      <span className="block text-sm">{outcome(our, their)}</span>
    </span>
  );
}
