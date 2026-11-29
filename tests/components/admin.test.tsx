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

const rows = (status: MatchStatus, isAdmin: boolean) => {
  render(<StatusRows matchId="m" status={status} isAdmin={isAdmin} />);
  return screen.queryAllByRole('button').map((b) => b.textContent);
};

test.each([
  ['voting', ['경기 취소'], []],
  ['confirmed', ['확정 취소', '경기 취소'], []],
  ['playing', ['경기 시작 취소', '경기 취소'], ['경기 시작 취소']],
  ['finished', ['경기 종료 취소'], ['경기 종료 취소']],
  ['cancelled', ['경기 복구'], []],
] as [MatchStatus, string[], string[]][])('%s에서 관리자는 %j, 일반 회원은 %j를 본다', (status, admin, member) => {
  expect(rows(status, true)).toEqual(admin);
  cleanup();
  expect(rows(status, false)).toEqual(member);
});

const open = async (target: boolean, viewer: boolean) => {
  render(<MemberRowSheet id="x" name="이두리" isAdmin={target} viewerIsAdmin={viewer} />);
  await userEvent.click(screen.getByRole('button', { name: /이두리/ }));
};

test('관리자는 회원을 관리자로 지정한다', async () => {
  await open(false, true);
  await userEvent.click(screen.getByRole('button', { name: '관리자로 지정' }));
  await userEvent.click(screen.getByRole('button', { name: '네, 관리자로 지정' }));
  expect(actions.setMemberAdmin).toHaveBeenCalledWith('x', true);
});

test('관리자는 관리자 표시가 있는 회원의 권한을 해제한다', async () => {
  await open(true, true);
  await userEvent.click(screen.getByRole('button', { name: '관리자 해제' }));
  await userEvent.click(screen.getByRole('button', { name: '네, 관리자 해제' }));
  expect(actions.setMemberAdmin).toHaveBeenCalledWith('x', false);
});

test('일반 회원에게는 권한 버튼도 관리자 비활성화 버튼도 없다', async () => {
  await open(true, false);
  expect(screen.queryByRole('button', { name: /관리자/ , hidden: false })?.textContent ?? '').not.toMatch(/지정|해제/);
  expect(screen.queryByRole('button', { name: '비활성화' })).not.toBeInTheDocument();
});

test('일반 회원도 다른 일반 회원은 비활성화할 수 있다', async () => {
  await open(false, false);
  expect(screen.getByRole('button', { name: '비활성화' })).toBeInTheDocument();
});
