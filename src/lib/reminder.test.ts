import { reminderMessages } from './reminder';

const linked = (i: number) => ({ name: `회원${i}`, botUserKey: `k${i}` });

test('미투표자가 없으면 보내지 않는다', () => {
  expect(reminderMessages([], '봇')).toEqual([]);
});

test('연결된 회원은 멘션하고 연결 안 된 회원은 이름만 적는다', () => {
  expect(
    reminderMessages(
      [
        { name: 'B', botUserKey: 'k1' },
        { name: 'C', botUserKey: null },
      ],
      '봇',
    ),
  ).toEqual([
    {
      text: '아직 이번 주 투표를 하지 않았어요.\n{{#mentions.m0}} C\n@봇 투표 화 목 처럼 보내 주세요.',
      mentions: { m0: { type: 'botUserKey', id: 'k1' } },
    },
  ]);
});

test('멘션이 15명을 넘으면 메시지를 나눈다', () => {
  const unvoted = [...Array.from({ length: 16 }, (_, i) => linked(i)), { name: 'Z', botUserKey: null }];
  const [first, second, ...rest] = reminderMessages(unvoted, '봇');
  expect(rest).toEqual([]);
  expect(Object.keys(first!.mentions)).toHaveLength(15);
  expect(first!.text).toContain(' Z\n');
  expect(second!.mentions).toEqual({ m0: { type: 'botUserKey', id: 'k15' } });
  expect(second!.text).toBe('아직 이번 주 투표를 하지 않았어요.\n{{#mentions.m0}}\n@봇 투표 화 목 처럼 보내 주세요.');
});

test('연결된 회원이 없어도 이름만 적어 보낸다', () => {
  expect(reminderMessages([{ name: 'C', botUserKey: null }], '봇')).toEqual([
    { text: '아직 이번 주 투표를 하지 않았어요.\nC\n@봇 투표 화 목 처럼 보내 주세요.', mentions: {} },
  ]);
});
