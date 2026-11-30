'use client';

import { useState } from 'react';
import { goalLabel, type GoalKind, type Quarter, type Scorer } from '@/lib/match';
import { addGoal, addQuarter, removeLastGoal, removeLastQuarter, setQuarter } from '@/server/actions';
import { Button, Notice, Sheet, Stepper } from '../ui';
import { useAction } from '../use-action';

type Versioned = Quarter & { version: number };
interface Props {
  matchId: string;
  opponent: string;
  quarters: Versioned[];
  /** 실제로 온 회원과 용병 */
  scorers: Scorer[];
}

/** happyfs 점수는 골 기록 수다. 더할 때 득점자를 고르고 빼면 그 쿼터의 마지막 골을 지운다. */
export function Scoreboard({ matchId, opponent, quarters, scorers }: Props) {
  const { run, pending, error } = useAction();
  const [picking, setPicking] = useState<number | null>(null);
  const target = quarters.find((q) => q.number === picking);
  const last = quarters.at(-1);
  const options: { kind: GoalKind; id: string | null; name: string | null }[] = [
    ...scorers,
    { kind: 'own_goal', id: null, name: null },
    { kind: 'unknown', id: null, name: null },
  ];
  const changeOurs = (q: Versioned, n: number) => {
    if (n > q.ourScore) setPicking(q.number);
    else run(() => removeLastGoal(matchId, q.number, q.version));
  };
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
              {side(q, 'happyfs', q.ourScore, (n) => changeOurs(q, n))}
              {side(q, opponent, q.theirScore, (n) => run(() => setQuarter(matchId, q.number, q.ourScore, n, q.version)))}
            </div>
            {q.scorers.length ? (
              <ol aria-label={`${q.number}쿼터 득점자 목록`} className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                {q.scorers.map((name, i) => <li key={i}>{name}</li>)}
              </ol>
            ) : null}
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
      <Sheet title={`${picking}쿼터 득점자`} open={Boolean(target)} onClose={() => setPicking(null)}>
        <div className="grid grid-cols-2 gap-2">
          {options.map((o) => (
            <Button key={o.id ?? o.kind} onClick={() => {
              setPicking(null);
              if (target) run(() => addGoal(matchId, target.number, o.kind, o.id, target.version));
            }}>
              {goalLabel(o.kind, o.name)}
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
