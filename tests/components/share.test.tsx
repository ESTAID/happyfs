// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShareButton } from '@/components/share-button';

vi.mock('next/script', () => ({ default: () => null }));
const message = { title: '[happyfs] 매칭 완료', body: 'happyfs vs 상대팀', url: 'https://happyfs.example/matches/m1?v=3' };
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sdk = (over = {}) => ({ isInitialized: () => true, init: vi.fn(), Share: { sendDefault: vi.fn(async () => undefined) }, ...over });

test('SDK가 있으면 카카오톡 공유를 한 번 연다', async () => {
  const kakao = sdk();
  vi.stubGlobal('Kakao', kakao);
  render(<ShareButton message={message} jsKey="key" />);
  await userEvent.click(screen.getByRole('button', { name: '카카오톡 공유' }));
  expect(kakao.Share.sendDefault).toHaveBeenCalledTimes(1);
  expect(kakao.Share.sendDefault).toHaveBeenCalledWith(expect.objectContaining({
    objectType: 'text',
    text: '[happyfs] 매칭 완료\nhappyfs vs 상대팀',
    link: { mobileWebUrl: message.url, webUrl: message.url },
  }));
});

test('초기화 전이면 먼저 초기화한다', async () => {
  const kakao = sdk({ isInitialized: () => false });
  vi.stubGlobal('Kakao', kakao);
  render(<ShareButton message={message} jsKey="key" />);
  await userEvent.click(screen.getByRole('button', { name: '카카오톡 공유' }));
  expect(kakao.init).toHaveBeenCalledWith('key');
});

test.each([['SDK가 없으면', undefined], ['공유가 실패하면', sdk({ Share: { sendDefault: () => { throw new Error('x'); } } })]])(
  '%s 글과 링크를 복사한다',
  async (_, kakao) => {
    const user = userEvent.setup();
    vi.stubGlobal('Kakao', kakao);
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<ShareButton message={message} jsKey="key" />);
    await user.click(screen.getByRole('button', { name: '카카오톡 공유' }));
    expect(writeText).toHaveBeenCalledWith('[happyfs] 매칭 완료\nhappyfs vs 상대팀\nhttps://happyfs.example/matches/m1?v=3');
    expect(await screen.findByRole('status')).toHaveTextContent('글과 링크를 복사했어요');
  },
);

test('긴 글은 카카오 텍스트 한도인 200자로 줄인다', async () => {
  const kakao = sdk();
  vi.stubGlobal('Kakao', kakao);
  render(<ShareButton message={{ ...message, body: '가'.repeat(300) }} jsKey="key" />);
  await userEvent.click(screen.getByRole('button', { name: '카카오톡 공유' }));
  const [arg] = kakao.Share.sendDefault.mock.calls[0] as unknown as [{ text: string }];
  expect(arg.text).toHaveLength(200);
});
