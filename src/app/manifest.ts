import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '인천 해피 풋살',
    short_name: 'happyfs',
    start_url: '/',
    display: 'standalone',
    background_color: '#f2f4f6',
    theme_color: '#f2f4f6',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
