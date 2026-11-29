'use client';

import { ACTUAL_LABEL, CHOICE_LABEL, type Actual } from '@/lib/match';
import { setActual, setGuestActual } from '@/server/actions';
import type { Attendee, Guest } from '@/server/queries';
import { ErrorText } from '../ui';
import { useAction } from '../use-action';
import { GuestPanel } from './guest-panel';

interface Props {
  matchId: string;
  attendees: Attendee[];
  guests: Guest[];
  canEditGuests: boolean;
}

const ACTUALS: Actual[] = ['present', 'late', 'absent'];

function voteText(a: Attendee): string {
  const choice = a.choice ? CHOICE_LABEL[a.choice] : '무응답';
  return `투표: ${choice}${a.assignment === 'waiting' ? ' (대기)' : ''}`;
}

export function AttendancePanel({ matchId, attendees, guests, canEditGuests }: Props) {
  const { run, pending, error } = useAction();
  const came = [...attendees, ...guests].filter((p) => p.actual && p.actual !== 'absent').length;
  return (
    <>
      <p className="mb-2 text-sm text-muted">실제로 온 사람 {came}명. 여기서 바꿔도 투표 기록은 그대로 남아요.</p>
      <ErrorText>{error}</ErrorText>
      <ul>
        {attendees.map((a) => (
          <Person key={a.id} name={a.name} note={voteText(a)} actual={a.actual} disabled={pending}
            onPick={(actual) => run(() => setActual(matchId, a.id, actual))} />
        ))}
        {guests.map((g) => (
          <Person key={g.id} name={g.name} note="용병" actual={g.actual} disabled={pending}
            onPick={(actual) => run(() => setGuestActual(g.id, actual))} />
        ))}
      </ul>
      {canEditGuests ? (
        <div className="mt-5">
          <h3 className="mb-2 font-bold">용병</h3>
          <GuestPanel matchId={matchId} guests={guests} />
        </div>
      ) : null}
    </>
  );
}

interface PersonProps {
  name: string;
  note: string;
  actual: Actual | null;
  disabled: boolean;
  onPick: (actual: Actual) => void;
}

function Person({ name, note, actual, disabled, onPick }: PersonProps) {
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-2">
      <div className="min-w-0">
        <p className="break-words font-semibold">{name}</p>
        <p className="text-sm text-muted">{note}</p>
      </div>
      <div className="flex shrink-0 gap-1" role="group" aria-label={`${name} 실제 참석`}>
        {ACTUALS.map((value) => (
          <button key={value} type="button" className="btn btn-toggle btn-small" aria-pressed={actual === value}
            aria-label={`${name} ${ACTUAL_LABEL[value]}`} disabled={disabled} onClick={() => onPick(value)}>
            {ACTUAL_LABEL[value]}
          </button>
        ))}
      </div>
    </li>
  );
}
