'use client';

import { ACTUAL_LABEL, CHOICE_LABEL, STATUS_LABEL, goalLabel, type GoalKind } from '@/lib/match';
import { formatKst, formatStamp } from '@/lib/time';
import { SheetTrigger } from '../ui';
import type { LogEntry } from '@/server/queries';

const LABELS: Record<string, string> = { ...STATUS_LABEL };
const DAY: Record<number, string> = { 1: '월요일 ', 2: '화요일 ', 3: '수요일 ', 4: '목요일 ' };
const choice = (v: unknown) => CHOICE_LABEL[v as keyof typeof CHOICE_LABEL] ?? '무응답';
const actual = (v: unknown) => ACTUAL_LABEL[v as keyof typeof ACTUAL_LABEL] ?? '기록 없음';

function info(v: LogEntry['before']): string {
  if (!v?.opponent) return '미정';
  const when = v.starts_at && v.ends_at ? formatKst(String(v.starts_at), String(v.ends_at)) : null;
  return [v.opponent, when, v.venue, v.address, v.memo].filter(Boolean).join(' · ');
}

const scorer = (v: LogEntry['before']) => goalLabel(v?.kind as GoalKind, v?.name ? String(v.name) : null);

function describe({ action, before, after }: LogEntry): string {
  switch (action) {
    case 'cast_vote':
      return `${DAY[Number(after?.day)] ?? ''}투표 ${choice(before?.choice)} → ${choice(after?.choice)}`;
    case 'set_quarter':
      return `${after?.number}쿼터 ${before?.our_score}:${before?.their_score} → ${after?.our_score}:${after?.their_score}`;
    case 'add_goal':
      return `${after?.number}쿼터 골 추가 (${scorer(after)})`;
    case 'remove_goal':
      return `${before?.number}쿼터 골 빼기 (${scorer(before)})`;
    case 'add_quarter':
      return `${after?.number}쿼터 추가`;
    case 'remove_quarter':
      return `${before?.number}쿼터 삭제 (${before?.our_score}:${before?.their_score})`;
    case 'set_actual':
      return `${after?.member ?? ''} 실제 참석 ${actual(before?.actual)} → ${actual(after?.actual)}`;
    case 'set_guest_actual':
      return `용병 실제 참석 ${actual(before?.actual)} → ${actual(after?.actual)}`;
    case 'add_guest':
      return `용병 ${after?.name} 추가`;
    case 'remove_guest':
      return `용병 ${before?.name} 빼기`;
    case 'set_capacity':
      return `정원 ${before?.capacity}명 → ${after?.capacity}명`;
    case 'save_match_info':
      return `매칭 정보 ${info(before)} → ${info(after)}`;
    default:
      return `${LABELS[String(before?.status)] ?? ''} → ${LABELS[String(after?.status)] ?? action}`;
  }
}

export function HistoryPanel({ log }: { log: LogEntry[] }) {
  return (
    <SheetTrigger label="변경 이력" value={`${log.length}건`}>
      {() => (
        <ol className="space-y-4">
          {log.map((entry) => (
            <li key={entry.id}>
              <time dateTime={entry.at} className="block text-sm text-muted">
                {formatStamp(entry.at)}
              </time>
              <span>{`${entry.actor} · ${describe(entry)}`}</span>
            </li>
          ))}
        </ol>
      )}
    </SheetTrigger>
  );
}
