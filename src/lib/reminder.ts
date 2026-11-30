export interface Unvoted {
  name: string;
  botUserKey: string | null;
}

export interface BotText {
  text: string;
  mentions: Record<string, { type: 'botUserKey'; id: string }>;
}

/** 카카오톡 봇은 말풍선 하나에 15명까지 멘션한다. */
const MENTIONS_PER_MESSAGE = 15;

/**
 * 투표하지 않은 회원에게 보낼 글. 봇과 연결한 회원은 멘션하고, 연결하지 않은 회원은 이름만 적는다.
 * 이름은 첫 글에만 적고, 멘션이 15명을 넘으면 글을 나눈다.
 */
export function reminderMessages(unvoted: Unvoted[], botName: string): BotText[] {
  if (unvoted.length === 0) return [];
  const keys = unvoted.flatMap((u) => (u.botUserKey ? [u.botUserKey] : []));
  const names = unvoted.filter((u) => !u.botUserKey).map((u) => u.name);
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += MENTIONS_PER_MESSAGE) chunks.push(keys.slice(i, i + MENTIONS_PER_MESSAGE));
  if (chunks.length === 0) chunks.push([]);

  return chunks.map((chunk, index) => {
    const mentions = Object.fromEntries(chunk.map((id, i) => [`m${i}`, { type: 'botUserKey' as const, id }]));
    const who = [...Object.keys(mentions).map((key) => `{{#mentions.${key}}}`), ...(index === 0 ? names : [])];
    return {
      text: `아직 이번 주 투표를 하지 않았어요.\n${who.join(' ')}\n@${botName} 투표 화 목 처럼 보내 주세요.`,
      mentions,
    };
  });
}
