'use client';

import type { MatchStatus } from '@/lib/match';
import { cancelMatch, finishMatch, revertMatch, startMatch } from '@/server/actions';
import { ConfirmButton } from '../confirm-button';

interface Props {
  matchId: string;
  status: MatchStatus;
}

/** 화면 아래에 고정하는, 다음 단계로 넘어가는 버튼. */
export function NextStep({ matchId, status }: Props) {
  if (status === 'confirmed') {
    return (
      <ConfirmButton key="start" label="경기 시작" question="경기를 시작할까요? 시작한 뒤 인원을 조정할 수 있어요." tone="primary" trigger="cta"
        action={() => startMatch(matchId)} />
    );
  }
  if (status === 'playing') {
    return <ConfirmButton key="finish" label="경기 종료" question="경기를 종료할까요?" tone="primary" trigger="cta" action={() => finishMatch(matchId)} />;
  }
  return null;
}

const REVERT: Partial<Record<MatchStatus, { label: string; question: string }>> = {
  confirmed: { label: '확정 취소', question: '매칭 확정을 취소하고 투표를 다시 열까요?' },
  playing: { label: '경기 시작 취소', question: '경기 시작 전으로 되돌릴까요? 점수와 인원은 남아요.' },
  finished: { label: '경기 종료 취소', question: '경기 중으로 되돌릴까요?' },
  cancelled: { label: '경기 복구', question: '취소하기 전 상태로 되돌릴까요?' },
};

/** 확정과 취소, 그리고 그 둘을 되돌리는 것은 관리자만 할 수 있다. */
const ADMIN_REVERT: MatchStatus[] = ['confirmed', 'cancelled'];

export function StatusRows({ matchId, status, isAdmin }: Props & { isAdmin: boolean }) {
  const revert = isAdmin || !ADMIN_REVERT.includes(status) ? REVERT[status] : undefined;
  return (
    <>
      {revert ? (
        <ConfirmButton key={`revert-${status}`} label={revert.label} question={revert.question} trigger="row" action={() => revertMatch(matchId, status)} />
      ) : null}
      {isAdmin && (status === 'voting' || status === 'confirmed' || status === 'playing') ? (
        <ConfirmButton key={`cancel-${status}`} label="경기 취소" question="이 경기를 취소할까요? 나중에 복구할 수 있어요." tone="danger" trigger="row"
          action={() => cancelMatch(matchId, status)} />
      ) : null}
    </>
  );
}
