import { outcome, type PublicMatch, type Quarter } from '@/lib/match';

interface Props {
  match: PublicMatch;
  quarters: Quarter[];
  lineup: string[];
}

export function ResultPanel({ match, quarters, lineup }: Props) {
  const our = match.ourScore ?? 0;
  const their = match.theirScore ?? 0;
  return (
    <div className="bg-brand px-4 py-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">happyfs</p>
          <p className="text-5xl font-bold tabular-nums">{our}</p>
        </div>
        <p className="border border-white px-2 py-1 text-sm font-bold">
          {match.status === 'finished' ? outcome(our, their) : '경기 중'}
        </p>
        <div className="min-w-0 text-right">
          <p className="break-words font-bold">{match.opponentName}</p>
          <p className="text-5xl font-bold tabular-nums">{their}</p>
        </div>
      </div>
      {quarters.length ? (
        <ol className="mt-4 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          {quarters.map((q) => (
            <li key={q.number}>
              {q.number}Q {q.ourScore}:{q.theirScore}
            </li>
          ))}
        </ol>
      ) : null}
      <ul aria-label="출전 명단" className="mt-4 flex flex-wrap gap-x-3 gap-y-1">
        {lineup.map((name, i) => (
          <li key={`${name}-${i}`}>{name}</li>
        ))}
        {match.guestCount ? <li>용병 {match.guestCount}명</li> : null}
      </ul>
    </div>
  );
}
