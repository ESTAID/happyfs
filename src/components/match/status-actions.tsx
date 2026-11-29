'use client';

import type { MatchStatus } from '@/lib/match';
import { cancelMatch, finishMatch, revertMatch, startMatch } from '@/server/actions';
import { ConfirmButton } from '../confirm-button';

const REVERT: Partial<Record<MatchStatus, { label: string; question: string }>> = {
  confirmed: { label: '확정 취소', question: '매칭 확정을 취소하고 투표를 다시 열까요?' },
  playing: { label: '경기 시작 취소', question: '경기 시작 전으로 되돌릴까요? 점수와 인원은 남아요.' },
  finished: { label: '경기 종료 취소', question: '경기 중으로 되돌릴까요?' },
  cancelled: { label: '경기 복구', question: '취소하기 전 상태로 되돌릴까요?' },
};

export function StatusActions({ matchId, status }: { matchId: string; status: MatchStatus }) {
  const revert = REVERT[status];
  return (
    <div className="space-y-2">
      {status === 'confirmed' ? (
        <ConfirmButton key="start" label="경기 시작" question="경기를 시작할까요? 시작한 뒤 인원을 조정할 수 있어요." tone="primary" action={() => startMatch(matchId)} />
      ) : null}
      {status === 'playing' ? (
        <ConfirmButton key="finish" label="경기 종료" question="경기를 종료할까요?" tone="primary" action={() => finishMatch(matchId)} />
      ) : null}
      {revert ? (
        <ConfirmButton key={`revert-${status}`} label={revert.label} question={revert.question} action={() => revertMatch(matchId, status)} />
      ) : null}
      {status === 'voting' || status === 'confirmed' || status === 'playing' ? (
        <ConfirmButton key={`cancel-${status}`} label="경기 취소" question="이 경기를 취소할까요? 나중에 복구할 수 있어요." tone="danger" action={() => cancelMatch(matchId, status)} />
      ) : null}
    </div>
  );
}
