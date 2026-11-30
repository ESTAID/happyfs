import { kindFor, outcome, type PublicMatch, type Quarter } from './match';
import { messageFor, ogText, shareUrl } from './messages';
import { endTime, formatKst, kstInstant, matchWhen, thisMonday, toKstFields, voteDays } from './time';

const confirmed: PublicMatch = {
  id: 'm1', weekStart: '2026-11-30', status: 'confirmed',
  startsAt: '2026-12-06T09:00:00Z', endsAt: '2026-12-06T11:00:00Z',
  opponentName: '상대팀', venueName: '풋살파크 2구장', venueAddress: '서울시 주소', venuePlaceId: null, memo: '',
  revision: 3, ourScore: null, theirScore: null, headcount: 12, guestCount: 2,
};
const finished: PublicMatch = { ...confirmed, status: 'finished', ourScore: 9, theirScore: 7 };
const voting: PublicMatch = { ...confirmed, status: 'voting', startsAt: null, endsAt: null, opponentName: null, venueName: null, venueAddress: null, headcount: null, guestCount: null };
const quarters: Quarter[] = [
  { number: 1, ourScore: 2, theirScore: 1, scorers: [] },
  { number: 2, ourScore: 3, theirScore: 3, scorers: [] },
  { number: 3, ourScore: 4, theirScore: 3, scorers: [] },
];
const url = 'https://happyfs.example/matches/m1?v=3';

describe('시간', () => {
  test.each([
    ['2026-11-30T02:00:05Z', '2026-11-30'], // 월요일 11시 KST
    ['2026-11-29T15:00:00Z', '2026-11-30'], // 월요일 0시 KST, UTC로는 아직 일요일
    ['2026-11-29T14:59:59Z', '2026-11-23'], // 일요일 23:59 KST
    ['2026-12-03T10:00:00Z', '2026-11-30'], // 목요일
  ])('%s의 KST 이번 주 월요일은 %s다', (now, monday) => {
    expect(thisMonday(Date.parse(now))).toBe(monday);
  });

  test('입력한 시각을 KST로 해석한다', () => {
    expect(kstInstant('2026-12-06', '20:00')).toBe('2026-12-06T11:00:00.000Z');
  });
  test.each([['20:00', '22:00'], ['22:30', '00:30'], ['23:59', '01:59']])('%s에 시작하면 %s에 끝난다', (start, end) => {
    expect(endTime(start)).toBe(end);
  });
  test.each(['', '9:00', '25:00'])('시각이 아닌 값 %j의 종료 시각은 없다', (start) => {
    expect(endTime(start)).toBeNull();
  });
  test('날짜와 요일, 시각을 표시한다', () => {
    expect(formatKst('2026-12-06T09:00:00Z', '2026-12-06T11:00:00Z')).toBe('12/6(일) 18:00–20:00');
  });
  test('자정을 0시로 표시한다', () => {
    expect(formatKst('2026-12-06T13:00:00Z', '2026-12-06T15:00:00Z')).toBe('12/6(일) 22:00–00:00');
  });
  test('DB가 주는 +00:00 형식도 입력값으로 바꾼다', () => {
    expect(toKstFields('2026-12-06T16:30:00+00:00')).toEqual({ date: '2026-12-07', time: '01:30' });
  });
});

describe('승패', () => {
  test.each([[2, 1, '승'], [1, 1, '무'], [0, 1, '패']] as const)('%i:%i는 %s', (a, b, result) => {
    expect(outcome(a, b)).toBe(result);
  });
  test('상태에 맞는 글을 고른다', () => {
    expect(['voting', 'confirmed', 'playing', 'finished', 'cancelled'].map((s) => kindFor(s as PublicMatch['status'])))
      .toEqual(['vote_open', 'match_confirmed', 'match_confirmed', 'match_result', null]);
  });
});

describe('OG', () => {
  test('투표 중', () => {
    expect(ogText(voting)).toEqual({ title: '이번 주 참석 투표', description: '11/30(월)~12/3(목) · happyfs' });
  });
  test('매칭 확정', () => {
    expect(ogText(confirmed)).toEqual({
      title: 'happyfs vs 상대팀', description: '12/6(일) 18:00–20:00 · 풋살파크 2구장 · 서울시 주소',
    });
  });
  test('주소가 없으면 구분점을 남기지 않는다', () => {
    expect(ogText({ ...confirmed, venueAddress: '' }).description).toBe('12/6(일) 18:00–20:00 · 풋살파크 2구장');
  });
  test('종료', () => {
    expect(ogText(finished)).toEqual({ title: 'happyfs 9:7 상대팀', description: '승 · 12/6(일) 18:00–20:00 · 풋살파크 2구장' });
  });
  test('취소', () => {
    expect(ogText({ ...confirmed, status: 'cancelled' })).toEqual({ title: '경기 취소', description: '12/6(일) 18:00–20:00' });
  });
});

describe('카카오톡 글', () => {
  test('투표 알림', () => {
    expect(messageFor('vote_open', voting, [], url)).toEqual({
      title: '[happyfs] 이번 주 참석 투표', body: '11/30(월)~12/3(목)\n@봇 투표 화 목 처럼 참석할 요일을 보내 주세요. 못 오면 @봇 투표 불참.', url,
    });
  });
  test('매칭 완료에는 인원수만 있고 이름은 없다', () => {
    expect(messageFor('match_confirmed', confirmed, [], url)).toEqual({
      title: '[happyfs] 매칭 완료',
      body: 'happyfs vs 상대팀\n12/6(일) 18:00–20:00\n풋살파크 2구장 (서울시 주소)\n참석 12명 (용병 2명 포함)', url,
    });
  });
  test('용병이 없으면 용병을 적지 않는다', () => {
    expect(messageFor('match_confirmed', { ...confirmed, guestCount: 0 }, [], url).body).toMatch(/참석 12명$/);
  });
  test('경기 결과', () => {
    expect(messageFor('match_result', finished, quarters, url)).toEqual({
      title: '[happyfs] 경기 종료 · 승', body: 'happyfs 9 : 7 상대팀\n1Q 2:1 / 2Q 3:3 / 3Q 4:3', url,
    });
  });
  test('공유 주소에 개정번호를 붙인다', () => {
    expect(shareUrl('https://happyfs.example/', confirmed)).toBe(url);
  });
});

describe('요일별 투표', () => {
  test('그 주 월~목 날짜를 만든다', () => {
    expect(voteDays('2026-11-30')).toEqual([
      { day: 1, date: '2026-11-30', label: '월 11/30' },
      { day: 2, date: '2026-12-01', label: '화 12/1' },
      { day: 3, date: '2026-12-02', label: '수 12/2' },
      { day: 4, date: '2026-12-03', label: '목 12/3' },
    ]);
  });
  test('투표 중에는 일시 대신 월~목을 보여 준다', () => {
    expect(matchWhen(voting)).toBe('11/30(월)~12/3(목)');
    expect(matchWhen({ ...voting, startsAt: '2026-12-02T11:00:00Z', endsAt: '2026-12-02T13:00:00Z' })).toBe('11/30(월)~12/3(목)');
    expect(matchWhen(confirmed)).toBe('12/6(일) 18:00–20:00');
  });
  test('투표 글과 OG에 월~목을 적는다', () => {
    expect(messageFor('vote_open', voting, [], url).body).toBe('11/30(월)~12/3(목)\n@봇 투표 화 목 처럼 참석할 요일을 보내 주세요. 못 오면 @봇 투표 불참.');
    expect(ogText(voting)).toEqual({ title: '이번 주 참석 투표', description: '11/30(월)~12/3(목) · happyfs' });
    expect(ogText({ ...voting, status: 'cancelled' })).toEqual({ title: '경기 취소', description: '11/30(월)~12/3(목)' });
  });
});
