import type { Metadata } from 'next';
import { Gallery } from './gallery';

export const metadata: Metadata = { title: '디자인 시스템 | happyfs', robots: { index: false } };

export default function DesignPage() {
  return <Gallery />;
}
