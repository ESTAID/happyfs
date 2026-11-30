export type MatchStatus = 'voting' | 'confirmed' | 'playing' | 'finished' | 'cancelled';
export type Choice = 'attend' | 'late' | 'absent';
export type Actual = 'present' | 'late' | 'absent';
export type Kind = 'vote_open' | 'match_confirmed' | 'match_result';

export interface PublicMatch {
  id: string;
  weekStart: string;
  status: MatchStatus;
  startsAt: string | null;
  endsAt: string | null;
  opponentName: string | null;
  venueName: string | null;
  venueAddress: string | null;
  venuePlaceId: string | null;
  memo: string;
  revision: number;
  ourScore: number | null;
  theirScore: number | null;
  headcount: number | null;
  guestCount: number | null;
}

export interface Quarter {
  number: number;
  ourScore: number;
  theirScore: number;
  /** 넣은 순서대로 적은 happyfs 득점자 */
  scorers: string[];
}

export type GoalKind = 'member' | 'guest' | 'own_goal' | 'unknown';

export interface Scorer {
  kind: 'member' | 'guest';
  id: string;
  name: string;
}

/** 비로그인 화면에는 용병 이름을 주지 않아 용병으로만 적힌다. */
export function goalLabel(kind: GoalKind, name: string | null): string {
  switch (kind) {
    case 'member':
      return name ?? '알 수 없음';
    case 'guest':
      return name ? `${name} (용병)` : '용병';
    case 'own_goal':
      return '상대 자책골';
    case 'unknown':
      return '모름';
  }
}

export const STATUS_LABEL: Record<MatchStatus, string> = {
  voting: '참석 투표 중',
  confirmed: '매칭 완료',
  playing: '경기 중',
  finished: '경기 종료',
  cancelled: '취소',
};
export const CHOICE_LABEL: Record<Choice, string> = { attend: '참석', late: '늦참', absent: '불참' };
export const ACTUAL_LABEL: Record<Actual, string> = { present: '참석', late: '늦참', absent: '불참' };

export function outcome(our: number, their: number): '승' | '무' | '패' {
  if (our === their) return '무';
  return our > their ? '승' : '패';
}

export function kindFor(status: MatchStatus): Kind | null {
  switch (status) {
    case 'voting':
      return 'vote_open';
    case 'confirmed':
    case 'playing':
      return 'match_confirmed';
    case 'finished':
      return 'match_result';
    case 'cancelled':
      return null;
  }
}
