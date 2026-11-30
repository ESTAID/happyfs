import Link from 'next/link';
import { ConfirmButton } from '@/components/confirm-button';
import { Badge, ButtonLink, PageTitle } from '@/components/ui';
import { outcome, type MatchStatus, type PublicMatch } from '@/lib/match';
import { matchWhen } from '@/lib/time';
import { ensureThisWeekMatch } from '@/server/actions';
import { getViewer, listMatches } from '@/server/queries';

export const dynamic = 'force-dynamic';

const TODO: Record<MatchStatus, string> = {
  voting: '참석 투표하기',
  confirmed: '매칭 정보 보기',
  playing: '경기 보기',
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
  if (m.opponentName) return `happyfs vs ${m.opponentName}`;
  return m.status === 'voting' ? '이번 주 참석 투표' : '상대 미정';
}

export default async function Home() {
  const [matches, viewer] = await Promise.all([listMatches(), getViewer()]);
  const isMember = viewer.member?.status === 'active';
  const open = matches.filter((m) => m.status !== 'finished' && m.status !== 'cancelled');
  const past = matches.filter((m) => m.status === 'finished' || m.status === 'cancelled');
  const hasThisWeek = matches.some((m) => m.weekStart === thisMonday());

  return (
    <>
      <PageTitle>{open.length ? '다가오는 경기' : 'happyfs 경기 기록'}</PageTitle>
      {open.map((m) => (
        <article key={m.id} className="mb-3 rounded-card bg-surface p-5">
          <Badge status={m.status} />
          <h2 className="mt-3 text-[1.375rem] leading-snug font-bold">{title(m)}</h2>
          <p className="mt-1 text-muted">{matchWhen(m)}</p>
          {m.venueName ? <p className="text-muted">{m.venueName}</p> : null}
          <ButtonLink href={`/matches/${m.id}`} variant="primary" size="large" block className="mt-5">
            {viewer.member?.is_admin && m.status === 'playing' ? '점수 입력하기' : isMember ? TODO[m.status] : '경기 보기'}
          </ButtonLink>
        </article>
      ))}
      {!open.length ? <p className="mb-4 rounded-card bg-surface p-5">예정된 경기가 없어요. 투표는 월요일 오전 11시에 열려요.</p> : null}
      {viewer.member?.is_admin && !hasThisWeek ? (
        <ConfirmButton label="이번 주 투표 열기" question="이번 주 경기를 만들고 투표를 열까요?" action={ensureThisWeekMatch} />
      ) : null}
      <h2 className="mt-8 mb-3 px-1 text-xl font-bold">지난 경기</h2>
      {past.length ? (
        <ul className="rounded-card bg-surface px-5 py-2">
          {past.map((m) => (
            <li key={m.id} className="border-b border-line last:border-0">
              <Link href={`/matches/${m.id}`} className="flex min-h-18 items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{title(m)}</span>
                  <span className="block text-muted">{matchWhen(m)}</span>
                </span>
                <Score match={m} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-surface p-5 text-muted">아직 기록한 경기가 없어요.</p>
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
