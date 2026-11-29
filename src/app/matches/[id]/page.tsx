import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AttendancePanel } from '@/components/match/attendance-panel';
import { CapacityRow, GuestPanel } from '@/components/match/guest-panel';
import { HistoryPanel } from '@/components/match/history-panel';
import { MatchConfirm, MatchEdit } from '@/components/match/match-form';
import { ResultPanel } from '@/components/match/result-panel';
import { Scoreboard } from '@/components/match/scoreboard';
import { NextStep, StatusRows } from '@/components/match/status-actions';
import { VotePanel } from '@/components/match/vote-panel';
import { ShareButton } from '@/components/share-button';
import { Badge, BottomAction, ButtonLink, Section, Tabs } from '@/components/ui';
import { kindFor, type PublicMatch } from '@/lib/match';
import { messageFor, shareUrl } from '@/lib/messages';
import { mapUrl } from '@/lib/place';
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
      <header className="px-1 pt-2 pb-4">
        <Badge status={match.status} />
        <h1 className="mt-2 text-[1.625rem] leading-snug font-bold">{match.opponentName ? `happyfs vs ${match.opponentName}` : '이번 주 경기'}</h1>
        <p className="mt-1 text-lg">{formatKst(match.startsAt, match.endsAt)}</p>
        {match.status === 'confirmed' ? (
          <p className="text-muted">
            참석 예정 {match.headcount}명{match.guestCount ? ` (용병 ${match.guestCount}명 포함)` : ''}
          </p>
        ) : null}
      </header>
      {started ? <ResultPanel match={match} quarters={quarters} lineup={lineup} /> : null}
      <Place match={match} />
      {viewer.member?.status === 'active' ? <MemberArea match={match} meId={viewer.member.id} isAdmin={viewer.member.is_admin} /> : null}
      {kind ? (
        <ShareButton message={messageFor(kind, match, quarters, shareUrl(origin(), match))} jsKey={process.env.NEXT_PUBLIC_KAKAO_JS_KEY ?? ''} />
      ) : null}
      {viewer.member?.status === 'active' ? null : (
        <BottomAction>
          <ButtonLink href={viewer.userId ? '/join' : `/login?next=/matches/${match.id}`} variant="primary" size="large" block>
            {viewer.userId ? '가입 상태 확인하기' : match.status === 'voting' ? '로그인하고 투표하기' : '회원 로그인'}
          </ButtonLink>
        </BottomAction>
      )}
    </>
  );
}

function Place({ match }: { match: PublicMatch }) {
  if (!match.venueName && !match.memo) return null;
  return (
    <Section>
      {match.venueName ? (
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 font-semibold">
            {match.venueName}
            {match.venueAddress ? <span className="block font-normal text-muted">{match.venueAddress}</span> : null}
          </p>
          <a href={mapUrl(match)} target="_blank" rel="noreferrer" className="ui-button shrink-0" data-size="small">
            지도 보기
          </a>
        </div>
      ) : null}
      {match.memo ? <p className={`whitespace-pre-line ${match.venueName ? 'mt-3' : ''}`}>{match.memo}</p> : null}
    </Section>
  );
}

async function MemberArea({ match, meId, isAdmin }: { match: PublicMatch; meId: string; isAdmin: boolean }) {
  const data = await getMemberMatch(match);
  const started = match.status === 'playing' || match.status === 'finished';
  return (
    <>
      {match.status === 'voting' ? (
        <>
          <Section title="이번 주에 오시나요?">
            <VotePanel matchId={match.id} meId={meId} attendees={data.attendees} guests={data.guests} capacity={data.capacity} />
          </Section>
          <Section>
            <CapacityRow matchId={match.id} capacity={data.capacity} />
            <GuestPanel matchId={match.id} guests={data.guests} />
          </Section>
        </>
      ) : null}
      {match.status === 'confirmed' ? (
        <Section title="참석 예정">
          <p>{data.attendees.filter((a) => a.assignment === 'confirmed').map((a) => a.name).join(', ') || '없음'}</p>
          <div className="mt-2"><GuestPanel matchId={match.id} guests={data.guests} /></div>
        </Section>
      ) : null}
      {started ? (
        <Tabs
          label="경기 기록"
          tabs={[
            {
              id: 'score',
              label: '점수',
              content: <Section><Scoreboard matchId={match.id} opponent={match.opponentName ?? '상대'} quarters={data.quarters} /></Section>,
            },
            {
              id: 'people',
              label: '인원',
              content: (
                <Section>
                  <AttendancePanel matchId={match.id} attendees={data.attendees} guests={data.guests} canEditGuests={match.status === 'playing'} />
                </Section>
              ),
            },
          ]}
        />
      ) : null}
      <Section>
        {match.status !== 'voting' && match.status !== 'cancelled' ? <MatchEdit match={match} opponents={data.opponents} venues={data.venues} /> : null}
        <StatusRows matchId={match.id} status={match.status} isAdmin={isAdmin} />
        <HistoryPanel log={data.log} />
      </Section>
      {match.status === 'voting' && !isAdmin ? <p className="mb-3 text-center text-muted">매칭은 관리자가 확정해요</p> : null}
      {match.status === 'voting' && isAdmin ? (
        <BottomAction><MatchConfirm match={match} opponents={data.opponents} venues={data.venues} /></BottomAction>
      ) : null}
      {match.status === 'confirmed' || match.status === 'playing' ? (
        <BottomAction><NextStep matchId={match.id} status={match.status} /></BottomAction>
      ) : null}
    </>
  );
}
