'use client';

import { CHOICE_LABEL, type Choice } from '@/lib/match';
import { castVote } from '@/server/actions';
import type { VoteDay } from '@/server/queries';
import { ChoiceGroup, NameList, Notice } from '../ui';
import { useAction } from '../use-action';

interface Props {
  matchId: string;
  meId: string;
  days: VoteDay[];
  capacity: number;
}

const CHOICES = (['attend', 'late', 'absent'] as Choice[]).map((value) => ({ value, label: CHOICE_LABEL[value] }));

/** 그 주 월~목 요일마다 따로 투표한다. 정원과 대기도 요일마다 센다. */
export function VotePanel({ matchId, meId, days, capacity }: Props) {
  const { run, pending, error } = useAction();
  return (
    <>
      <div className="space-y-6">
        {days.map((d) => <Day key={d.day} matchId={matchId} meId={meId} day={d} capacity={capacity} pending={pending}
          onPick={(choice) => run(() => castVote(matchId, d.day, choice))} />)}
      </div>
      <Notice>{error}</Notice>
    </>
  );
}

function Day({ meId, day, capacity, pending, onPick }: {
  matchId: string; meId: string; day: VoteDay; capacity: number; pending: boolean; onPick: (choice: Choice) => void;
}) {
  const { attendees, guests } = day;
  const mine = attendees.find((a) => a.id === meId);
  const label = (a: VoteDay['attendees'][number]) => (a.choice === 'late' ? `${a.name} (늦참)` : a.name);
  const seats = (assignment: 'confirmed' | 'waiting') => [
    ...attendees.filter((a) => a.assignment === assignment).map(label),
    ...guests.filter((g) => g.assignment === assignment).map((g) => `${g.name} (용병)`),
  ];
  const confirmed = seats('confirmed');
  const id = `vote-day-${day.day}`;

  return (
    <section aria-labelledby={id}>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 id={id} className="text-lg font-bold">{day.label}</h3>
        <span className="text-muted">확정 <strong className="text-ink">{confirmed.length}명</strong> / 정원 {capacity}명</span>
      </div>
      <ChoiceGroup label={`${day.label} 내 참석 투표`} options={CHOICES} value={mine?.choice ?? null} disabled={pending} onPick={onPick} />
      {mine?.assignment === 'waiting' ? <p className="mt-2 text-sm">정원이 차서 대기 중이에요.</p> : null}
      <details className="mt-2">
        <summary className="flex min-h-11 cursor-pointer items-center text-muted">명단 보기</summary>
        <NameList title="확정" names={confirmed} />
        <NameList title="대기" names={seats('waiting')} ordered />
        <NameList title="불참" names={attendees.filter((a) => a.choice === 'absent').map((a) => a.name)} />
        <NameList title="무응답" names={attendees.filter((a) => !a.choice).map((a) => a.name)} />
      </details>
    </section>
  );
}
