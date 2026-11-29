import type { Metadata } from 'next';
import type { PublicMatch } from '@/lib/match';
import { ogText, shareUrl } from '@/lib/messages';

export function matchMetadata(match: PublicMatch | null, origin: string): Metadata {
  if (!match) return { title: '경기를 찾을 수 없어요 | happyfs' };
  const { title, description } = ogText(match);
  const image = `${origin.replace(/\/$/, '')}/matches/${match.id}/og?v=${match.revision}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: 'happyfs',
      locale: 'ko_KR',
      type: 'website',
      url: shareUrl(origin, match),
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
  };
}
