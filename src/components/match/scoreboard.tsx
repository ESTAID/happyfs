'use client';

import type { Quarter } from '@/lib/match';
import { addQuarter, removeLastQuarter, setQuarter } from '@/server/actions';
import { Button, Notice, Stepper } from '../ui';
import { useAction } from '../use-action';

type Versioned = Quarter & { version: number };

export function Scoreboard({ matchId, opponent, quarters }: { matchId: string; opponent: string; quarters: Versioned[] }) {
  const { run, pending, error } = useAction();
  const last = quarters.at(-1);
  const set = (q: Versioned, our: number, their: number) =>
    run(() => setQuarter(matchId, q.number, our, their, q.version));
  const side = (q: Versioned, team: string, value: number, onChange: (n: number) => void) => (
    <div className="min-w-0">
      <p className="truncate text-sm">{team}</p>
      <Stepper label={`${q.number}쿼터 ${team}`} value={value} min={0} max={99} disabled={pending} onChange={onChange} />
    </div>
  );

  return (
    <>
      <Notice>{error}</Notice>
      <ol>
        {quarters.map((q) => (
          <li key={q.number} className="border-b border-line py-4 first:pt-0">
            <h3 className="mb-2 font-bold">{q.number}쿼터</h3>
            <div className="grid grid-cols-2 gap-6">
              {side(q, 'happyfs', q.ourScore, (n) => set(q, n, q.theirScore))}
              {side(q, opponent, q.theirScore, (n) => set(q, q.ourScore, n))}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button disabled={pending || quarters.length <= 1} onClick={() => last && run(() => removeLastQuarter(matchId, last.version))}>
          마지막 쿼터 빼기
        </Button>
        <Button disabled={pending} onClick={() => run(() => addQuarter(matchId))}>
          쿼터 더하기
        </Button>
      </div>
    </>
  );
}
