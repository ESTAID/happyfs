import { STATUS_LABEL, type MatchStatus } from '@/lib/match';

const TONE: Record<MatchStatus, string> = {
  voting: 'bg-yellow text-black',
  confirmed: 'bg-black text-yellow',
  playing: 'bg-yellow text-black',
  finished: 'bg-surface text-ink',
  cancelled: 'bg-soft text-muted line-through',
};

export function Badge({ status }: { status: MatchStatus }) {
  return (
    <span className={`inline-block border-2 border-black px-2 py-0.5 text-sm font-bold ${TONE[status]}`}>{STATUS_LABEL[status]}</span>
  );
}

interface ScoreProps {
  opponent: string;
  our: number;
  their: number;
  result: string;
}

export function ScoreDisplay({ opponent, our, their, result }: ScoreProps) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3">
      <div className="min-w-0">
        <p className="font-bold">happyfs</p>
        <p className="text-6xl leading-none font-bold tabular-nums">{our}</p>
      </div>
      <p className="bg-yellow px-3 py-1 text-lg font-bold text-black">{result}</p>
      <div className="min-w-0 text-right">
        <p className="font-bold">{opponent}</p>
        <p className="text-6xl leading-none font-bold tabular-nums">{their}</p>
      </div>
    </div>
  );
}
