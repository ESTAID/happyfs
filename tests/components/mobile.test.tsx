// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BottomNav, TopBar } from '@/components/app-bars';
import { Sheet, Tabs } from '@/components/ui';
import manifest from '@/app/manifest';

const path = vi.hoisted(() => ({ value: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => path.value, useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

describe('Sheet', () => {
  test('열리면 제목이 있는 dialog로 보인다', () => {
    render(<Sheet title="정원 변경" open onClose={vi.fn()}>내용</Sheet>);
    expect(screen.getByRole('dialog', { name: '정원 변경' })).toHaveTextContent('내용');
  });
  test('닫혀 있으면 그리지 않는다', () => {
    render(<Sheet title="정원 변경" open={false} onClose={vi.fn()}>내용</Sheet>);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  test('닫기를 누르면 알린다', async () => {
    const onClose = vi.fn();
    render(<Sheet title="정원 변경" open onClose={onClose}>내용</Sheet>);
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Tabs', () => {
  const tabs = [{ id: 'score', label: '점수', content: <input aria-label="점수 입력" /> }, { id: 'people', label: '인원', content: <p>명단</p> }];
  test('고른 탭만 보여 준다', async () => {
    render(<Tabs label="경기 기록" tabs={tabs} />);
    expect(screen.getByRole('tab', { name: '점수' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('명단')).not.toBeVisible();
    await userEvent.click(screen.getByRole('tab', { name: '인원' }));
    expect(screen.getByText('명단')).toBeVisible();
  });
  test('탭을 옮겨도 입력하던 값이 남는다', async () => {
    render(<Tabs label="경기 기록" tabs={tabs} />);
    await userEvent.type(screen.getByLabelText('점수 입력'), '7');
    await userEvent.click(screen.getByRole('tab', { name: '인원' }));
    await userEvent.click(screen.getByRole('tab', { name: '점수' }));
    expect(screen.getByLabelText('점수 입력')).toHaveValue('7');
  });
  test('화살표 키로 탭을 옮긴다', async () => {
    render(<Tabs label="경기 기록" tabs={tabs} />);
    screen.getByRole('tab', { name: '점수' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: '인원' })).toHaveFocus();
  });
});

describe('상단과 하단 바', () => {
  test('하단 탭은 지금 화면을 표시한다', () => {
    path.value = '/members';
    render(<BottomNav isAdmin />);
    expect(screen.getByRole('link', { name: '회원' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: '홈' })).not.toHaveAttribute('aria-current');
  });
  test('경기 상세에서는 하단 탭 대신 뒤로 가기를 둔다', () => {
    path.value = '/matches/1';
    render(<><TopBar signedIn /><BottomNav isAdmin /></>);
    expect(screen.getByRole('link', { name: '뒤로' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: '회원' })).not.toBeInTheDocument();
  });
  test('뷰어의 하단 탭에는 회원 관리가 없다', () => {
    path.value = '/';
    render(<BottomNav isAdmin={false} />);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['홈', '설정']);
  });
  test('로그인하지 않은 사람에게 로그인 링크를 보여 준다', () => {
    path.value = '/';
    render(<TopBar signedIn={false} />);
    expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument();
  });
});

test('홈 화면에 추가하면 앱처럼 열린다', () => {
  expect(manifest()).toMatchObject({
    name: '인천 해피 풋살', short_name: 'happyfs', display: 'standalone', start_url: '/',
    icons: [{ src: '/icon-192.png', sizes: '192x192' }, { src: '/icon-512.png', sizes: '512x512' }],
  });
});
