'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from './ui/logo';

const TABS = [
  { href: '/', label: '홈', path: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z' },
  { href: '/members', label: '회원', path: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8a8 8 0 0 1 16 0z' },
  { href: '/settings', label: '설정', path: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5' },
];

const isTab = (path: string) => TABS.some((tab) => tab.href === path);

export function TopBar({ signedIn }: { signedIn: boolean }) {
  const path = usePathname();
  return (
    <header className="mx-auto flex min-h-14 max-w-[30rem] items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
      {isTab(path) ? (
        <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-bold">
          <Logo height={36} />
          happyfs
        </Link>
      ) : (
        <Link href="/" aria-label="뒤로" className="-ml-2 flex size-11 items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </Link>
      )}
      {!signedIn && path !== '/login' ? (
        <Link href="/login" className="flex min-h-11 items-center px-2 font-semibold">
          로그인
        </Link>
      ) : null}
    </header>
  );
}

export function BottomNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const tabs = isAdmin ? TABS : TABS.filter((tab) => tab.href !== '/members');
  if (!isTab(path)) return null;
  return (
    <nav aria-label="메뉴" className="ui-bottom ui-nav">
        <ul className="grid auto-cols-fr grid-flow-col">
          {tabs.map((tab) => {
            const current = tab.href === path;
            return (
              <li key={tab.href}>
                <Link href={tab.href} aria-current={current ? 'page' : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${current ? 'font-bold text-ink' : 'font-medium text-muted'}`}>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill={current && tab.href !== '/settings' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={tab.path} />
                  </svg>
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
    </nav>
  );
}
