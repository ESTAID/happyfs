import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { '/matches/*/og': ['./src/assets/fonts/*', './src/assets/brand/*'] },
};
export default nextConfig;
