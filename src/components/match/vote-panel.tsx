'use client';

import { CHOICE_LABEL, type Choice } from '@/lib/match';
import { castVote } from '@/server/actions';
import type { Attendee, Guest } from '@/server/queries';
import { ChoiceGroup, NameList, Notice } from '../ui';
import { useAction } from '../use-action';

interface Props {
  matchId: string;
  meId: string;
  attendees: Attendee[];
  guests: Guest[];
  capacity: number;
}

const CHOICES = (['attend', 'late', 'absent'] as Choice[]).map((value) => ({ value, label: CHOICE_LABEL[value] }));

export function VotePanel({ matchId, meId, attendees, guests, capacity }: Props) {
  const { run, pending, error } = useAction();
  const mine = attendees.find((a) => a.id === meId);
  const label = (a: Attendee) => (a.choice === 'late' ? `${a.name} (늦참)` : a.name);
  const seats = (assignment: 'confirmed' | 'waiting') => [
    ...attendees.filter((a) => a.assignment === assignment).map(label),
    ...guests.filter((g) => g.assignment === assignment).map((g) => `${g.name} (용병)`),
  ];
  const confirmed = seats('confirmed');

  return (
    <>
      <ChoiceGroup label="내 참석 투표" options={CHOICES} value={mine?.choice ?? null} disabled={pending}
        onPick={(choice) => run(() => castVote(matchId, choice))} />
      {mine?.assignment === 'waiting' ? <p className="mt-2 text-sm">정원이 차서 대기 중이에요.</p> : null}
      <Notice>{error}</Notice>
      <p className="mt-5 text-lg font-bold">
        정원 {capacity}명 중 <strong className="rounded-md bg-yellow px-1.5">{confirmed.length}명</strong>
      </p>
      <NameList title="확정" names={confirmed} />
      <NameList title="대기" names={seats('waiting')} ordered />
      <NameList title="불참" names={attendees.filter((a) => a.choice === 'absent').map((a) => a.name)} />
      <NameList title="무응답" names={attendees.filter((a) => !a.choice).map((a) => a.name)} />
    </>
  );
}
