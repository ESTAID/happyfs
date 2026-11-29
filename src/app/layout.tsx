import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/ui';
import { signOut } from '@/server/actions';
import { getViewer } from '@/server/queries';
import './globals.css';

export const metadata: Metadata = { title: 'happyfs', description: 'happyfs 풋살 동호회 경기 기록' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const link = 'flex min-h-11 items-center px-2';
  return (
    <html lang="ko">
      <body>
        <header className="border-b-2 border-black bg-yellow text-black">
          <nav aria-label="메뉴" className="mx-auto flex max-w-2xl flex-wrap items-center justify-between px-4 py-1">
            <Link href="/" className="flex min-h-14 items-center gap-2 text-lg font-bold">
              <Logo />
              happyfs
            </Link>
            <div className="flex text-sm">
              {viewer.member?.status === 'active' ? (
                <>
                  <Link href="/members" className={link}>회원</Link>
                  <Link href="/settings" className={link}>설정</Link>
                </>
              ) : null}
              {viewer.userId ? (
                <form action={signOut}>
                  <button className={`${link} cursor-pointer`}>로그아웃</button>
                </form>
              ) : (
                <Link href="/login" className={link}>로그인</Link>
              )}
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-2xl px-4 pb-16">{children}</main>
      </body>
    </html>
  );
}
