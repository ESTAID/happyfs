import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // 개발 표시가 하단 탭을 가린다.
  devIndicators: false,
  outputFileTracingIncludes: { '/matches/*/og': ['./src/assets/fonts/*', './src/assets/brand/*'] },
};
export default nextConfig;
