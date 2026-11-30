import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'server-only': fileURLToPath(new URL('./tests/server-only.ts', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.test.ts'],
    globals: true,
    // 셸에 봇 키가 있어도 실제 채팅방에 보내지 않는다.
    env: { KAKAO_BOT_TOKEN: '', KAKAO_BOT_GROUP_KEY: '' },
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
