import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AttendancePanel } from '@/components/match/attendance-panel';
import { CapacityForm, GuestPanel } from '@/components/match/guest-panel';
import { HistoryPanel } from '@/components/match/history-panel';
import { MatchEdit, MatchForm } from '@/components/match/match-form';
import { ResultPanel } from '@/components/match/result-panel';
import { Scoreboard } from '@/components/match/scoreboard';
import { StatusActions } from '@/components/match/status-actions';
import { VotePanel } from '@/components/match/vote-panel';
import { ShareButton } from '@/components/share-button';
import { Section } from '@/components/ui';
import { STATUS_LABEL, kindFor, type PublicMatch } from '@/lib/match';
import { messageFor, shareUrl } from '@/lib/messages';
import { formatKst } from '@/lib/time';
import { getLineup, getMatch, getMemberMatch, getQuarters, getViewer } from '@/server/queries';
import { matchMetadata } from './metadata';

export const dynamic = 'force-dynamic';

const origin = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return matchMetadata(await getMatch((await params).id), origin());
}

export default async function MatchPage({ params }: Props) {
  const match = await getMatch((await params).id);
  if (!match) notFound();
  const [viewer, quarters, lineup] = await Promise.all([getViewer(), getQuarters(match.id), getLineup(match.id)]);
  const started = match.status === 'playing' || match.status === 'finished';
  const kind = kindFor(match.status);

  return (
    <>
      <header className="pt-8 pb-5">
        <p className="font-semibold text-brand">{STATUS_LABEL[match.status]}</p>
        <h1 className="mt-1 text-2xl font-bold">{match.opponentName ? `happyfs vs ${match.opponentName}` : '이번 주 경기'}</h1>
        <p className="mt-2">{formatKst(match.startsAt, match.endsAt)}</p>
        <Place match={match} />
        {match.memo ? <p className="mt-2 whitespace-pre-line">{match.memo}</p> : null}
        {match.status === 'confirmed' ? (
          <p className="mt-2">
            참석 예정 {match.headcount}명{match.guestCount ? ` (용병 ${match.guestCount}명 포함)` : ''}
          </p>
        ) : null}
      </header>
      {started ? <ResultPanel match={match} quarters={quarters} lineup={lineup} /> : null}
      {kind ? (
        <div className="py-5">
          <ShareButton message={messageFor(kind, match, quarters, shareUrl(origin(), match))} jsKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? ''} />
        </div>
      ) : null}
      {viewer.member?.status === 'active' ? (
        <MemberArea match={match} meId={viewer.member.id} />
      ) : (
        <p className="border-t border-line py-6">
          {viewer.userId ? (
            <Link href="/join" className="underline">가입 상태 확인하기</Link>
          ) : (
            <Link href={`/login?next=/matches/${match.id}`} className="btn btn-primary w-full">
              {match.status === 'voting' ? '로그인하고 투표하기' : '회원 로그인'}
            </Link>
          )}
        </p>
      )}
    </>
  );
}

function Place({ match }: { match: PublicMatch }) {
  if (!match.venueName) return null;
  const query = match.venueAddress || match.venueName;
  return (
    <p>
      {match.venueName}
      {match.venueAddress ? <span className="block text-sm text-muted">{match.venueAddress}</span> : null}
      <a href={`https://map.kakao.com/link/search/${encodeURIComponent(query)}`} target="_blank" rel="noreferrer"
        className="inline-flex min-h-11 items-center underline">
        카카오맵에서 보기
      </a>
    </p>
  );
}

async function MemberArea({ match, meId }: { match: PublicMatch; meId: string }) {
  const data = await getMemberMatch(match);
  const started = match.status === 'playing' || match.status === 'finished';
  return (
    <>
      {match.status === 'voting' ? (
        <>
          <Section title="참석 투표">
            <VotePanel matchId={match.id} meId={meId} attendees={data.attendees} guests={data.guests} capacity={data.capacity} />
          </Section>
          <Section title="용병과 정원">
            <GuestPanel matchId={match.id} guests={data.guests} />
            <CapacityForm key={data.capacity} matchId={match.id} capacity={data.capacity} />
          </Section>
          <Section title="매칭 정보 입력">
            <MatchForm match={match} opponents={data.opponents} venues={data.venues} />
          </Section>
        </>
      ) : null}
      {match.status === 'confirmed' ? (
        <Section title="참석 예정">
          <p className="mb-4">{data.attendees.filter((a) => a.assignment === 'confirmed').map((a) => a.name).join(', ') || '없음'}</p>
          <h3 className="mb-2 font-bold">용병</h3>
          <GuestPanel matchId={match.id} guests={data.guests} />
        </Section>
      ) : null}
      {started ? (
        <>
          <Section title="쿼터별 점수">
            <Scoreboard matchId={match.id} opponent={match.opponentName ?? '상대'} quarters={data.quarters} />
          </Section>
          <Section title="인원 조정">
            <AttendancePanel matchId={match.id} attendees={data.attendees} guests={data.guests} canEditGuests={match.status === 'playing'} />
          </Section>
        </>
      ) : null}
      {match.status !== 'voting' && match.status !== 'cancelled' ? (
        <Section title="매칭 정보">
          <MatchEdit key={match.revision} match={match} opponents={data.opponents} venues={data.venues} />
        </Section>
      ) : null}
      <Section title="경기 진행">
        <StatusActions matchId={match.id} status={match.status} />
      </Section>
      <Section title="기록">
        <HistoryPanel log={data.log} />
      </Section>
    </>
  );
}
