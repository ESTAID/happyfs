import { outcome, type PublicMatch, type Quarter } from '@/lib/match';
import { ScoreDisplay } from '../ui';

interface Props {
  match: PublicMatch;
  quarters: Quarter[];
  lineup: string[];
}

export function ResultPanel({ match, quarters, lineup }: Props) {
  const our = match.ourScore ?? 0;
  const their = match.theirScore ?? 0;
  return (
    <div className="mb-3 rounded-card bg-black p-5 text-yellow">
      <ScoreDisplay opponent={match.opponentName ?? '상대'} our={our} their={their}
        result={match.status === 'finished' ? outcome(our, their) : '경기 중'} />
      {quarters.length ? (
        <ol className="mt-5 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          {quarters.map((q) => (
            <li key={q.number}>
              {[`${q.number}Q ${q.ourScore}:${q.theirScore}`, q.scorers.join(', ')].filter(Boolean).join(' · ')}
            </li>
          ))}
        </ol>
      ) : null}
      <ul aria-label="출전 명단" className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-white">
        {lineup.map((name, i) => (
          <li key={`${name}-${i}`}>{name}</li>
        ))}
        {match.guestCount ? <li>용병 {match.guestCount}명</li> : null}
      </ul>
    </div>
  );
}
