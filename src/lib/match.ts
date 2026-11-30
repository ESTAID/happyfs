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
