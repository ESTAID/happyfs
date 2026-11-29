import 'server-only';
import type { Message } from './messages';

/** 사내용 카카오톡 봇을 연결할 자리. 봇이 준비되면 이 함수를 구현한다. */
export async function sendToKakaoBot(message: Message): Promise<void> {
  throw new Error(`Not implemented: ${message.title}`);
}
