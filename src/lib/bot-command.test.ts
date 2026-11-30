import { parseBotCommand } from './bot-command';

test.each([
  ['투표 화 목', [2, 4]],
  ['투표 목 화 화', [2, 4]],
  ['투표 화요일, 수·목', [2, 3, 4]],
  ['  투표 불참 ', []],
  ['@봇 투표 화', [2]],
])('%j는 화수목 참석 요일 %j로 읽는다', (content, days) => {
  expect(parseBotCommand(content)).toEqual({ kind: 'vote', days });
});

test('연결 명령은 6자리 코드를 읽는다', () => {
  expect(parseBotCommand('연결 123456')).toEqual({ kind: 'link', code: '123456' });
});

test.each(['투표', '투표 화요일, 금', '투표 월', '투표 화 불참', '연결 12345', '연결 1234567', '안녕', ''])(
  '%j는 무시한다',
  (content) => {
    expect(parseBotCommand(content)).toEqual({ kind: 'ignore' });
  },
);
