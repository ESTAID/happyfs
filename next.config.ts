import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { '/matches/*/og': ['./src/assets/fonts/*'] },
};
export default nextConfig;
