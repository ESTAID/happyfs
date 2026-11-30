// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as actions from '@/server/actions';
import { BotLinkCard } from '@/components/bot-link-card';

vi.mock('@/server/actions', () => ({ issueBotLinkCode: vi.fn(), checkBotLink: vi.fn(async () => false) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('연결하지 않았으면 코드를 받아 단체방에 보낼 글을 보여 준다', async () => {
  vi.mocked(actions.issueBotLinkCode).mockResolvedValue({ ok: true, code: '123456' });
  render(<BotLinkCard linked={false} botName="해피봇" />);
  expect(screen.getByText('아직 연결하지 않았어요.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '연결 코드 받기' }));
  expect(screen.getByText('@해피봇 연결 123456')).toBeInTheDocument();
});

test('코드를 받지 못하면 이유를 보여 준다', async () => {
  vi.mocked(actions.issueBotLinkCode).mockResolvedValue({ ok: false, message: '활동 중인 회원만 할 수 있어요' });
  render(<BotLinkCard linked={false} botName="해피봇" />);
  await userEvent.click(screen.getByRole('button', { name: '연결 코드 받기' }));
  expect(screen.getByRole('alert')).toHaveTextContent('활동 중인 회원만 할 수 있어요');
});

test('연결했으면 그렇다고 보여 주고 다시 연결할 수 있다', () => {
  render(<BotLinkCard linked botName="해피봇" />);
  expect(screen.getByText('연결했어요. 단체방에서 @해피봇 투표 화 목 처럼 투표할 수 있어요.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 연결하기' })).toBeInTheDocument();
});

test('코드를 받은 뒤 단체방에서 연결되면 새로고침 없이 연결됐다고 보여 준다', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(actions.issueBotLinkCode).mockResolvedValue({ ok: true, code: '123456' });
  vi.mocked(actions.checkBotLink).mockResolvedValueOnce(false).mockResolvedValue(true);
  render(<BotLinkCard linked={false} botName="해피봇" />);
  await userEvent.click(screen.getByRole('button', { name: '연결 코드 받기' }));
  await vi.advanceTimersByTimeAsync(6000);
  expect(await screen.findByText('연결했어요. 단체방에서 @해피봇 투표 화 목 처럼 투표할 수 있어요.')).toBeInTheDocument();
  expect(screen.queryByText('@해피봇 연결 123456')).not.toBeInTheDocument();
});
