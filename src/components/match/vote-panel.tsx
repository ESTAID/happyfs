'use client';

import { CHOICE_LABEL, type Choice } from '@/lib/match';
import { castVote } from '@/server/actions';
import type { Attendee, Guest } from '@/server/queries';
import { ErrorText } from '../ui';
import { useAction } from '../use-action';

interface Props {
  matchId: string;
  meId: string;
  attendees: Attendee[];
  guests: Guest[];
  capacity: number;
}

const CHOICES: Choice[] = ['attend', 'late', 'absent'];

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
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="내 참석 투표">
        {CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            className="btn btn-toggle"
            aria-pressed={mine?.choice === choice}
            disabled={pending}
            onClick={() => run(() => castVote(matchId, choice))}
          >
            {CHOICE_LABEL[choice]}
          </button>
        ))}
      </div>
      {mine?.assignment === 'waiting' ? <p className="mt-2 text-sm">정원이 차서 대기 중이에요.</p> : null}
      <ErrorText>{error}</ErrorText>
      <p className="mt-5 font-semibold">
        정원 {capacity}명 중 <strong className="text-brand">{confirmed.length}명</strong>
      </p>
      <Names title="확정" names={confirmed} />
      <Names title="대기" names={seats('waiting')} ordered />
      <Names title="불참" names={attendees.filter((a) => a.choice === 'absent').map((a) => a.name)} />
      <Names title="무응답" names={attendees.filter((a) => !a.choice).map((a) => a.name)} />
    </>
  );
}

function Names({ title, names, ordered }: { title: string; names: string[]; ordered?: boolean }) {
  return (
    <div className="mt-3 grid grid-cols-[4rem_1fr] gap-2">
      <span className="text-sm text-muted">
        {title} {names.length}
      </span>
      <ul aria-label={title} className="flex flex-wrap gap-x-3 gap-y-1">
        {names.length ? (
          names.map((name, i) => <li key={`${name}-${i}`}>{ordered ? `${i + 1}. ${name}` : name}</li>)
        ) : (
          <li className="text-muted">없음</li>
        )}
      </ul>
    </div>
  );
}
