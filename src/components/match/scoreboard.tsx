'use client';

import { addQuarter, removeLastQuarter, setQuarter } from '@/server/actions';
import type { Quarter } from '@/lib/match';
import { ErrorText } from '../ui';
import { useAction } from '../use-action';

type Versioned = Quarter & { version: number };

export function Scoreboard({ matchId, opponent, quarters }: { matchId: string; opponent: string; quarters: Versioned[] }) {
  const { run, pending, error } = useAction();
  const last = quarters.at(-1);
  const set = (q: Versioned, our: number, their: number) =>
    run(() => setQuarter(matchId, q.number, our, their, q.version));

  return (
    <>
      <ErrorText>{error}</ErrorText>
      <ol>
        {quarters.map((q) => (
          <li key={q.number} className="border-b border-line py-3">
            <h3 className="mb-1 text-sm font-bold text-muted">{q.number}쿼터</h3>
            <div className="grid grid-cols-2 gap-4">
              <Side quarter={q.number} team="happyfs" score={q.ourScore} disabled={pending} onChange={(n) => set(q, n, q.theirScore)} />
              <Side quarter={q.number} team={opponent} score={q.theirScore} disabled={pending} onChange={(n) => set(q, q.ourScore, n)} />
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className="btn" disabled={pending || quarters.length <= 1}
          onClick={() => last && run(() => removeLastQuarter(matchId, last.version))}>
          마지막 쿼터 빼기
        </button>
        <button type="button" className="btn" disabled={pending} onClick={() => run(() => addQuarter(matchId))}>
          쿼터 더하기
        </button>
      </div>
    </>
  );
}

interface SideProps {
  quarter: number;
  team: string;
  score: number;
  disabled: boolean;
  onChange: (score: number) => void;
}

function Side({ quarter, team, score, disabled, onChange }: SideProps) {
  return (
    <div className="min-w-0">
      <p className="truncate text-sm">{team}</p>
      <div className="flex items-center justify-between">
        <button type="button" className="btn btn-step" aria-label={`${quarter}쿼터 ${team} 1점 빼기`}
          disabled={disabled || score === 0} onClick={() => onChange(score - 1)}>
          −
        </button>
        <output className="text-3xl font-bold tabular-nums">{score}</output>
        <button type="button" className="btn btn-step btn-primary" aria-label={`${quarter}쿼터 ${team} 1점 더하기`}
          disabled={disabled || score >= 99} onClick={() => onChange(score + 1)}>
          +
        </button>
      </div>
    </div>
  );
}
