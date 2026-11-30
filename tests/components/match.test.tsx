// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
    castVote: ok(), setQuarter: ok(), addGoal: ok(), removeLastGoal: ok(), addQuarter: ok(), removeLastQuarter: ok(), setActual: ok(),
    setGuestActual: ok(), addGuest: ok(), removeGuest: ok(), saveMatchInfo: ok(), searchPlaces: vi.fn(),
  };
});

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const match: PublicMatch = {
  id: 'm1', weekStart: '2026-11-30', status: 'finished', startsAt: '2026-12-06T09:00:00Z', endsAt: '2026-12-06T11:00:00Z',
  opponentName: '상대팀', venueName: '풋살파크', venueAddress: '서울시 주소', venuePlaceId: null, memo: '', revision: 3,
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
  const nobody = people.map((p) => ({ ...p, choice: null, assignment: 'none' as const }));
  const days = [
    { day: 1, date: '2026-11-30', label: '월 11/30', attendees: nobody, guests: [] },
    { day: 3, date: '2026-12-02', label: '수 12/2', attendees: people, guests: [] },
  ];
  const panel = (meId: string) => render(<VotePanel matchId="m1" meId={meId} days={days} capacity={1} />);
  test('요일마다 내 선택을 표시한다', () => {
    panel('b');
    const pressed = (day: string) => ['참석', '늦참', '불참'].map((name) =>
      within(screen.getByRole('group', { name: `${day} 내 참석 투표` })).getByRole('button', { name }).getAttribute('aria-pressed'));
    expect(pressed('수 12/2')).toEqual(['false', 'true', 'false']);
    expect(pressed('월 11/30')).toEqual(['false', 'false', 'false']);
  });
  test('누른 요일과 값으로 투표한다', async () => {
    panel('d');
    await userEvent.click(within(screen.getByRole('group', { name: '수 12/2 내 참석 투표' })).getByRole('button', { name: '늦참' }));
    expect(actions.castVote).toHaveBeenCalledWith('m1', 3, 'late');
  });
  test('요일마다 확정 인원과 확정, 대기, 불참, 무응답을 보여 준다', () => {
    panel('a');
    const day = screen.getByRole('region', { name: '수 12/2' });
    expect(day).toHaveTextContent('확정 1명 / 정원 1명');
    for (const [group, name] of [['확정', '가'], ['대기', '나'], ['불참', '다'], ['무응답', '라']]) {
      expect(within(day).getByRole('list', { name: group, hidden: true })).toHaveTextContent(name!);
    }
    expect(screen.getByRole('region', { name: '월 11/30' })).toHaveTextContent('확정 0명 / 정원 1명');
  });
});

describe('매칭 입력', () => {
  test('그 주 월~목 중에서 요일을 고른다', () => {
    render(<MatchForm match={{ ...match, status: 'voting', startsAt: null, endsAt: null }} opponents={[]} venues={[]} defaultStart="19:30" />);
    const day = screen.getByLabelText('요일');
    expect([...day.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['요일을 골라 주세요', '월 11/30', '화 12/1', '수 12/2', '목 12/3']);
    expect(day).toHaveValue('');
    expect(screen.getByLabelText('시작 시각')).toHaveValue('19:30');
  });
  test('확정한 뒤에는 정한 요일을 보여 준다', () => {
    render(<MatchForm match={{ ...match, status: 'confirmed', startsAt: '2026-12-02T11:00:00Z', endsAt: '2026-12-02T13:00:00Z' }} opponents={[]} venues={[]} defaultStart="19:30" />);
    expect(screen.getByLabelText('요일')).toHaveValue('2026-12-02');
    expect(screen.getByLabelText('시작 시각')).toHaveValue('20:00');
  });
});

describe('점수판', () => {
  const quarters = [{ number: 1, ourScore: 0, theirScore: 2, version: 5, scorers: [] as string[] }];
  const scorers = [{ kind: 'member' as const, id: 'a', name: '김하나' }, { kind: 'guest' as const, id: 'g', name: '용병1' }];
  const board = (qs = quarters) => render(<Scoreboard matchId="m1" opponent="상대팀" quarters={qs} scorers={scorers} />);
  const plus = (team: string) => userEvent.click(screen.getByRole('button', { name: `1쿼터 ${team} 1점 더하기` }));

  test('0점에서는 뺄 수 없다', () => {
    board();
    expect(screen.getByRole('button', { name: '1쿼터 happyfs 1점 빼기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '1쿼터 상대팀 1점 빼기' })).toBeEnabled();
  });
  test('상대 점수는 지금 버전과 새 점수를 바로 보낸다', async () => {
    board();
    await plus('상대팀');
    expect(actions.setQuarter).toHaveBeenCalledWith('m1', 1, 0, 3, 5);
  });
  test.each([
    ['김하나', 'member', 'a'], ['용병1 (용병)', 'guest', 'g'], ['상대 자책골', 'own_goal', null], ['모름', 'unknown', null],
  ])('우리 점수를 더하면 득점자를 고른다: %s', async (name, kind, id) => {
    board();
    await plus('happyfs');
    expect(actions.addGoal).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name }));
    expect(actions.addGoal).toHaveBeenCalledWith('m1', 1, kind, id, 5);
    expect(screen.queryByText('1쿼터 득점자')).not.toBeInTheDocument();
  });
  test('닫으면 골을 더하지 않는다', async () => {
    board();
    await plus('happyfs');
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(actions.addGoal).not.toHaveBeenCalled();
  });
  test('득점자를 순서대로 보여 주고 빼면 마지막 골을 지운다', async () => {
    board([{ ...quarters[0]!, ourScore: 2, scorers: ['김하나', '모름'] }]);
    expect(screen.getByRole('list', { name: '1쿼터 득점자 목록' })).toHaveTextContent('김하나모름');
    await userEvent.click(screen.getByRole('button', { name: '1쿼터 happyfs 1점 빼기' }));
    expect(actions.removeLastGoal).toHaveBeenCalledWith('m1', 1, 5);
  });
  test('다른 회원이 먼저 고쳤으면 알리고 최신 점수를 다시 읽는다', async () => {
    vi.mocked(actions.addGoal).mockResolvedValueOnce({ ok: false, conflict: true, message: '다른 회원이 먼저 수정했어요' });
    board();
    await plus('happyfs');
    await userEvent.click(screen.getByRole('button', { name: '김하나' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 회원이 먼저 수정했어요');
    expect(refresh).toHaveBeenCalled();
  });
  test('마지막 남은 쿼터는 뺄 수 없다', () => {
    board();
    expect(screen.getByRole('button', { name: '마지막 쿼터 빼기' })).toBeDisabled();
  });
  test('연결이 끊기면 저장하지 못했다고 알린다', async () => {
    vi.mocked(actions.setQuarter).mockRejectedValueOnce(new Error('network'));
    board();
    await plus('상대팀');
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
    render(<ResultPanel match={match} quarters={[{ number: 1, ourScore: 2, theirScore: 1, scorers: ['가', '용병'] }]} lineup={['가', '나']} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('승')).toBeInTheDocument();
    expect(screen.getByText('용병 2명')).toBeInTheDocument();
    expect(screen.getByText('1Q 2:1 · 가, 용병')).toBeInTheDocument();
  });
});

describe('매칭 입력', () => {
  test('저장하지 못하면 입력한 값을 남기고 이유를 알린다', async () => {
    vi.mocked(actions.saveMatchInfo).mockResolvedValueOnce({ ok: false, message: '구장 이름을 입력해 주세요' });
    render(<MatchForm match={{ ...match, status: 'voting', opponentName: null }} opponents={[]} venues={[]} defaultStart="20:00" />);
    await userEvent.type(screen.getByLabelText('상대 팀'), '새상대');
    await userEvent.click(screen.getByRole('button', { name: '매칭 확정하고 투표 닫기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('구장 이름을 입력해 주세요');
    expect(screen.getByLabelText('상대 팀')).toHaveValue('새상대');
  });
});

describe('변경 이력', () => {
  test('골을 더하고 뺀 득점자를 적는다', () => {
    const goal = { number: 1, kind: 'member', name: '김하나' };
    const entry = { at: '2026-12-06T09:10:00Z', actor: '김회원' };
    render(<HistoryPanel log={[
      { ...entry, id: 2, action: 'remove_goal', before: { number: 2, kind: 'unknown', name: null }, after: null },
      { ...entry, id: 1, action: 'add_goal', before: null, after: goal },
    ]} />);
    fireEvent.click(screen.getByRole('button', { name: /변경 이력/ }));
    expect(screen.getByText('김회원 · 1쿼터 골 추가 (김하나)')).toBeInTheDocument();
    expect(screen.getByText('김회원 · 2쿼터 골 빼기 (모름)')).toBeInTheDocument();
  });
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
  render(<MatchForm match={match} opponents={[]} venues={[]} defaultStart="20:00" />);
  const form = screen.getByLabelText('상대 팀').closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(actions.saveMatchInfo).toHaveBeenCalledTimes(1);
  await act(async () => done({ ok: true }));
});

test('시작 시각만 받고 2시간 뒤 종료를 알려 준다', () => {
  render(<MatchForm match={{ ...match, startsAt: '2026-12-02T11:00:00Z', endsAt: '2026-12-02T13:00:00Z' }} opponents={[]} venues={[]} defaultStart="20:00" />);
  expect(screen.queryByLabelText('종료')).not.toBeInTheDocument();
  const start = screen.getByLabelText('시작 시각');
  expect(start).toHaveValue('20:00');
  expect(start).toHaveAccessibleDescription('22:00에 끝나요 (2시간)');
  fireEvent.change(start, { target: { value: '22:30' } });
  expect(start).toHaveAccessibleDescription('다음 날 00:30에 끝나요 (2시간)');
});

describe('카카오맵에서 구장 찾기', () => {
  const place = { id: '27531028', name: '풋살파크 2구장', address: '인천 연수구 예시로 1' };
  const open = async () => {
    const { container } = render(<MatchForm match={{ ...match, venueName: '우리구장', venueAddress: '내가 적은 주소' }} opponents={[]} venues={[]} defaultStart="20:00" />);
    await userEvent.click(screen.getByRole('button', { name: '카카오맵에서 찾기' }));
    const id = () => container.querySelector<HTMLInputElement>('input[name="placeId"]')!.value;
    return { id };
  };

  test('고르면 장소 ID만 채우고 직접 적은 이름과 주소는 바꾸지 않는다', async () => {
    vi.mocked(actions.searchPlaces).mockResolvedValueOnce({ ok: true, places: [place] });
    const { id } = await open();
    await userEvent.click(screen.getByRole('button', { name: '검색' }));
    await userEvent.click(await screen.findByRole('button', { name: /풋살파크 2구장/ }));
    expect(id()).toBe('27531028');
    expect(screen.getByLabelText('구장')).toHaveValue('우리구장');
    expect(screen.getByLabelText('주소')).toHaveValue('내가 적은 주소');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '연결 해제' }));
    expect(id()).toBe('');
  });

  test('적어 둔 구장 이름으로 검색을 시작한다', async () => {
    vi.mocked(actions.searchPlaces).mockResolvedValueOnce({ ok: true, places: [] });
    await open();
    await userEvent.click(screen.getByRole('button', { name: '검색' }));
    expect(actions.searchPlaces).toHaveBeenCalledWith('우리구장');
    expect(await screen.findByText('찾은 장소가 없어요. 이름을 바꿔 다시 검색해 주세요.')).toBeInTheDocument();
  });

  test('Enter로 검색해도 매칭을 저장하지 않는다', async () => {
    vi.mocked(actions.searchPlaces).mockResolvedValueOnce({ ok: true, places: [place] });
    await open();
    await userEvent.type(screen.getByLabelText('구장 이름이나 주소'), '{Enter}');
    expect(actions.searchPlaces).toHaveBeenCalledTimes(1);
    expect(actions.saveMatchInfo).not.toHaveBeenCalled();
  });

  test.each([
    ['검색 실패', () => vi.mocked(actions.searchPlaces).mockResolvedValueOnce({ ok: false, message: '카카오맵을 검색하지 못했어요' })],
    ['연결 실패', () => vi.mocked(actions.searchPlaces).mockRejectedValueOnce(new Error('network'))],
  ])('%s를 알린다', async (_, mock) => {
    mock();
    await open();
    await userEvent.click(screen.getByRole('button', { name: '검색' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('카카오맵을 검색하지 못했어요');
  });
});
