import { toResult } from '@/server/result';
import { isBootstrapCode } from '@/server/bootstrap';
import { readMatchForm } from '@/server/forms';

test('점수 충돌은 conflict로 알린다', () => {
  expect(toResult({ code: 'PT409', message: '다른 회원이 먼저 수정했어요' })).toEqual({
    ok: false, message: '다른 회원이 먼저 수정했어요', conflict: true,
  });
});

test('DB가 만든 안내 문구는 그대로 보여 준다', () => {
  expect(toResult({ code: 'P0001', message: '상대 팀과 구장 이름을 입력해 주세요' })).toEqual({
    ok: false, message: '상대 팀과 구장 이름을 입력해 주세요',
  });
});

test('알 수 없는 DB 오류의 내용은 화면에 내보내지 않는다', () => {
  expect(toResult({ code: '23514', message: 'violates check constraint "x"' })).toEqual({
    ok: false, message: '저장하지 못했어요. 입력한 값을 확인하고 다시 시도해 주세요',
  });
});

test('오류가 없으면 성공이다', () => {
  expect(toResult(null)).toEqual({ ok: true });
});

test.each([
  ['secret-code', 'secret-code', true],
  ['wrong', 'secret-code', false],
  ['', '', false],
  ['', undefined, false],
])('초기 코드 %j와 설정값 %j의 비교는 %s', (input, expected, result) => {
  expect(isBootstrapCode(input, expected)).toBe(result);
});

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries({ opponent: '상대', date: '2026-12-06', start: '22:00', venue: '구장', address: '주소', memo: '', ...values })) data.set(k, v);
  return readMatchForm(data);
};

test('매칭 입력을 RPC 인자로 바꾼다', () => {
  expect(form({})).toEqual({
    ok: true,
    value: {
      p_opponent: '상대', p_starts: '2026-12-06T13:00:00.000Z',
      p_venue: '구장', p_address: '주소', p_memo: '', p_place_id: null,
    },
  });
});

test.each<Record<string, string>>([{ opponent: ' ' }, { venue: '' }, { date: '2026-13-40' }, { start: '25:00' }, { opponent: 'x'.repeat(41) }])(
  '잘못된 입력 %j는 안내 문구를 돌려준다',
  (values) => {
    expect(form(values)).toMatchObject({ ok: false, message: expect.any(String) });
  },
);

test('고른 장소 ID를 RPC 인자로 바꾼다', () => {
  expect(form({ placeId: '27531028' })).toMatchObject({ ok: true, value: { p_place_id: '27531028' } });
});

test('숫자가 아닌 장소 ID는 거절한다', () => {
  expect(form({ placeId: 'http://evil.test' })).toMatchObject({ ok: false });
});
