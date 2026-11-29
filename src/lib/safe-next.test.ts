import { safeNext } from './safe-next';

test('사이트 안 주소는 그대로 쓴다', () => {
  expect(safeNext('/matches/1?v=2')).toBe('/matches/1?v=2');
});

test.each(['https://evil.test', '//evil.test', '/\\evil.test', '/\t/evil.test', '/\n/evil.test', 'javascript:alert(1)', '', null])(
  '외부로 나갈 수 있는 값 %j는 첫 화면으로 보낸다',
  (value) => {
    expect(safeNext(value)).toBe('/');
  },
);
