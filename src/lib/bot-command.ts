/** 단체방에서 봇을 멘션해 보낸 글. 봇은 답장하지 않으므로 읽을 수 없는 글은 무시한다. */
export type BotCommand =
  | { kind: 'vote'; days: number[] } // 참석할 화(2)·수(3)·목(4). 빈 배열은 이번 주 불참
  | { kind: 'link'; code: string }
  | { kind: 'ignore' };

const DAYS: Record<string, number> = { 화: 2, 수: 3, 목: 4 };
const IGNORE: BotCommand = { kind: 'ignore' };

export function parseBotCommand(content: string): BotCommand {
  // 멘션은 빠지고 뒤 글자만 오지만, 앞에 남아 와도 읽는다.
  const [command, ...words] = content.trim().replace(/^@\S+\s+/, '').split(/[\s,·]+/).filter(Boolean);
  if (command === '연결') {
    return words.length === 1 && /^\d{6}$/.test(words[0]!) ? { kind: 'link', code: words[0]! } : IGNORE;
  }
  if (command !== '투표' || words.length === 0) return IGNORE;
  if (words.length === 1 && words[0] === '불참') return { kind: 'vote', days: [] };
  const days = words.map((word) => DAYS[word.replace(/요일$/, '')]);
  if (days.some((day) => day === undefined)) return IGNORE;
  return { kind: 'vote', days: [...new Set(days as number[])].sort() };
}
