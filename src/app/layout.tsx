import type { Metadata, Viewport } from 'next';
import { BottomNav, TopBar } from '@/components/app-bars';
import { getViewer } from '@/server/queries';
import './globals.css';

export const metadata: Metadata = {
  title: 'happyfs',
  description: 'happyfs 풋살 동호회 경기 기록',
  appleWebApp: { capable: true, title: 'happyfs', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f2f4f6' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <html lang="ko">
      <body>
        <TopBar signedIn={Boolean(viewer.userId)} />
        <main className="mx-auto max-w-[30rem] px-4 pb-8">{children}</main>
        {viewer.member?.status === 'active' ? <BottomNav isAdmin={viewer.member.is_admin} /> : null}
      </body>
    </html>
  );
}
