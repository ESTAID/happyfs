// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as actions from '@/server/actions';
import { AttendancePanel } from '@/components/match/attendance-panel';
import { ConfirmButton } from '@/components/confirm-button';
import { HistoryPanel } from '@/components/match/history-panel';
import { MatchForm } from '@/components/match/match-form';
import { ResultPanel } from '@/components/match/result-panel';
import { Scoreboard } from '@/components/match/scoreboard';
import { VotePanel } from '@/components/match/vote-panel';
import type { PublicMatch } from '@/lib/match';
import type { Attendee } from '@/server/queries';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/server/actions', () => {
  const ok = () => vi.fn(async () => ({ ok: true }));
  return {
    castVote: ok(), setQuarter: ok(), addQuarter: ok(), removeLastQuarter: ok(), setActual: ok(),
    setGuestActual: ok(), addGuest: ok(), removeGuest: ok(), saveMatchInfo: ok(),
  };
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const match: PublicMatch = {
  id: 'm1', weekStart: '2026-11-30', status: 'finished', startsAt: '2026-12-06T09:00:00Z', endsAt: '2026-12-06T11:00:00Z',
  opponentName: '상대팀', venueName: '풋살파크', venueAddress: '서울시 주소', memo: '', revision: 3,
  ourScore: 9, theirScore: 7, headcount: 4, guestCount: 2,
};
const person = (over: Partial<Attendee>): Attendee => ({
  id: 'a', name: '김회원', choice: null, assignment: 'none', actual: null, ...over,
});

describe('투표', () => {
  const people = [
    person({ id: 'a', name: '가', choice: 'attend', assignment: 'confirmed' }),
    person({ id: 'b', name: '나', choice: 'late', assignment: 'waiting' }),
    person({ id: 'c', name: '다', choice: 'absent' }),
    person({ id: 'd', name: '라' }),
  ];
  test('세 가지 선택 중 내 선택을 표시한다', () => {
    render(<VotePanel matchId="m1" meId="b" attendees={people} guests={[]} capacity={1} />);
    const pressed = ['참석', '늦참', '불참'].map((name) => screen.getByRole('button', { name }).getAttribute('aria-pressed'));
    expect(pressed).toEqual(['false', 'true', 'false']);
  });
  test('누르면 그 값으로 투표한다', async () => {
    render(<VotePanel matchId="m1" meId="d" attendees={people} guests={[]} capacity={1} />);
    await userEvent.click(screen.getByRole('button', { name: '늦참' }));
    expect(actions.castVote).toHaveBeenCalledWith('m1', 'late');
  });
  test('확정, 대기, 불참, 무응답을 나눠 보여 준다', () => {
    render(<VotePanel matchId="m1" meId="a" attendees={people} guests={[]} capacity={1} />);
    for (const [group, name] of [['확정', '가'], ['대기', '나'], ['불참', '다'], ['무응답', '라']]) {
      expect(screen.getByRole('list', { name: group })).toHaveTextContent(name!);
    }
  });
});

describe('점수판', () => {
  const quarters = [{ number: 1, ourScore: 0, theirScore: 2, version: 5 }];
  test('0점에서는 뺄 수 없다', () => {
    render(<Scoreboard matchId="m1" opponent="상대팀" quarters={quarters} />);
    expect(screen.getByRole('button', { name: '1쿼터 happyfs 1점 빼기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '1쿼터 상대팀 1점 빼기' })).toBeEnabled();
  });
  test('누르면 지금 버전과 새 점수를 보낸다', async () => {
    render(<Scoreboard matchId="m1" opponent="상대팀" quarters={quarters} />);
    await userEvent.click(screen.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }));
    expect(actions.setQuarter).toHaveBeenCalledWith('m1', 1, 1, 2, 5);
  });
  test('다른 회원이 먼저 고쳤으면 알리고 최신 점수를 다시 읽는다', async () => {
    vi.mocked(actions.setQuarter).mockResolvedValueOnce({ ok: false, conflict: true, message: '다른 회원이 먼저 수정했어요' });
    render(<Scoreboard matchId="m1" opponent="상대팀" quarters={quarters} />);
    await userEvent.click(screen.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 회원이 먼저 수정했어요');
    expect(refresh).toHaveBeenCalled();
  });
  test('마지막 남은 쿼터는 뺄 수 없다', () => {
    render(<Scoreboard matchId="m1" opponent="상대팀" quarters={quarters} />);
    expect(screen.getByRole('button', { name: '마지막 쿼터 빼기' })).toBeDisabled();
  });
  test('연결이 끊기면 저장하지 못했다고 알린다', async () => {
    vi.mocked(actions.setQuarter).mockRejectedValueOnce(new Error('network'));
    render(<Scoreboard matchId="m1" opponent="상대팀" quarters={quarters} />);
    await userEvent.click(screen.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('저장하지 못했어요');
  });
});

describe('인원 조정', () => {
  test('불참 투표자를 참석으로 바꾸고 투표 값은 그대로 보여 준다', async () => {
    render(<AttendancePanel matchId="m1" attendees={[person({ choice: 'absent', actual: 'absent' })]} guests={[]} canEditGuests />);
    expect(screen.getByText('투표: 불참')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '김회원 참석' }));
    expect(actions.setActual).toHaveBeenCalledWith('m1', 'a', 'present');
  });
  test('대기와 무응답을 투표 값으로 구분한다', () => {
    render(
      <AttendancePanel matchId="m1" guests={[]} canEditGuests={false}
        attendees={[person({ id: 'a', choice: 'attend', assignment: 'waiting', actual: 'absent' }), person({ id: 'b', name: '나', actual: 'absent' })]} />,
    );
    expect(screen.getByText('투표: 참석 (대기)')).toBeInTheDocument();
    expect(screen.getByText('투표: 무응답')).toBeInTheDocument();
  });
});

describe('확인 버튼', () => {
  test('확인하기 전에는 실행하지 않는다', async () => {
    const action = vi.fn(async () => ({ ok: true as const }));
    render(<ConfirmButton label="경기 종료" question="경기를 종료할까요?" action={action} />);
    await userEvent.click(screen.getByRole('button', { name: '경기 종료' }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByText('경기를 종료할까요?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '네, 경기 종료' }));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
  });
  test('아니요를 누르면 실행하지 않고 닫는다', async () => {
    const action = vi.fn(async () => ({ ok: true as const }));
    render(<ConfirmButton label="경기 취소" question="취소할까요?" action={action} />);
    await userEvent.click(screen.getByRole('button', { name: '경기 취소' }));
    await userEvent.click(screen.getByRole('button', { name: '아니요' }));
    expect(action).not.toHaveBeenCalled();
    expect(screen.queryByText('취소할까요?')).not.toBeInTheDocument();
  });
});

describe('결과', () => {
  test('비회원이 보는 결과에는 버튼이 없고 용병은 인원수만 있다', () => {
    render(<ResultPanel match={match} quarters={[{ number: 1, ourScore: 2, theirScore: 1 }]} lineup={['가', '나']} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('승')).toBeInTheDocument();
    expect(screen.getByText('용병 2명')).toBeInTheDocument();
  });
});

describe('매칭 입력', () => {
  test('저장하지 못하면 입력한 값을 남기고 이유를 알린다', async () => {
    vi.mocked(actions.saveMatchInfo).mockResolvedValueOnce({ ok: false, message: '구장 이름을 입력해 주세요' });
    render(<MatchForm match={{ ...match, status: 'voting', opponentName: null }} opponents={[]} venues={[]} />);
    await userEvent.type(screen.getByLabelText('상대 팀'), '새상대');
    await userEvent.click(screen.getByRole('button', { name: '매칭 확정하고 투표 닫기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('구장 이름을 입력해 주세요');
    expect(screen.getByLabelText('상대 팀')).toHaveValue('새상대');
  });
});

describe('변경 이력', () => {
  test('누가 어떤 점수를 어떻게 바꿨는지 적는다', () => {
    render(<HistoryPanel log={[{
      id: 1, at: '2026-12-06T09:10:00Z', actor: '김회원', action: 'set_quarter',
      before: { number: 1, our_score: 0, their_score: 0 }, after: { number: 1, our_score: 1, their_score: 0 },
    }]} />);
    fireEvent.click(screen.getByRole('button', { name: /변경 이력/ }));
    expect(screen.getByText('김회원 · 1쿼터 0:0 → 1:0')).toBeInTheDocument();
  });
});

test('저장하는 동안 Enter를 다시 눌러도 한 번만 보낸다', async () => {
  let done: (value: { ok: true }) => void = () => undefined;
  vi.mocked(actions.saveMatchInfo).mockImplementationOnce(() => new Promise((resolve) => { done = resolve; }));
  render(<MatchForm match={match} opponents={[]} venues={[]} />);
  const form = screen.getByLabelText('상대 팀').closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(actions.saveMatchInfo).toHaveBeenCalledTimes(1);
  await act(async () => done({ ok: true }));
});
