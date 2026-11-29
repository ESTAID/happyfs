import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'happyfs', description: 'happyfs 풋살 동호회 경기 기록' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
