// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as actions from '@/server/actions';
import { StatusRows } from '@/components/match/status-actions';
import { MemberRowSheet } from '@/components/member-row';
import type { MatchStatus } from '@/lib/match';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/server/actions', () => ({
  cancelMatch: vi.fn(), revertMatch: vi.fn(), renameMember: vi.fn(),
  setMemberActive: vi.fn(async () => ({ ok: true })), setMemberAdmin: vi.fn(async () => ({ ok: true })),
}));
afterEach(cleanup);

test.each([
  ['voting', ['경기 취소']],
  ['confirmed', ['확정 취소', '경기 취소']],
  ['playing', ['경기 시작 취소', '경기 취소']],
  ['finished', ['경기 종료 취소']],
  ['cancelled', ['경기 복구']],
] as [MatchStatus, string[]][])('%s에서 관리자는 %j를 본다', (status, labels) => {
  render(<StatusRows matchId="m" status={status} />);
  expect(screen.queryAllByRole('button').map((b) => b.textContent)).toEqual(labels);
});

const open = async (isAdmin: boolean) => {
  render(<MemberRowSheet id="x" name="이두리" isAdmin={isAdmin} />);
  await userEvent.click(screen.getByRole('button', { name: isAdmin ? '이두리관리자' : '이두리뷰어' }));
};

test('뷰어를 관리자로 지정한다', async () => {
  await open(false);
  await userEvent.click(screen.getByRole('button', { name: '관리자로 지정' }));
  await userEvent.click(screen.getByRole('button', { name: '네, 관리자로 지정' }));
  expect(actions.setMemberAdmin).toHaveBeenCalledWith('x', true);
});

test('관리자를 뷰어로 바꾼다', async () => {
  await open(true);
  await userEvent.click(screen.getByRole('button', { name: '뷰어로 변경' }));
  await userEvent.click(screen.getByRole('button', { name: '네, 뷰어로 변경' }));
  expect(actions.setMemberAdmin).toHaveBeenCalledWith('x', false);
});
