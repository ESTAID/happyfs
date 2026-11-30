import { defineConfig } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  timeout: 60_000,
  // 시험용 Chromium을 받을 수 없으면 E2E_CHANNEL=chrome으로 설치된 Chrome을 쓴다.
  use: { channel: process.env.E2E_CHANNEL, baseURL: `http://localhost:${PORT}`, locale: 'ko-KR', timezoneId: 'Asia/Seoul' },
  webServer: {
    command: `pnpm build && pnpm start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54329',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      NEXT_PUBLIC_KAKAO_JS_KEY: '',
      KAKAO_REST_API_KEY: 'e2e',
      KAKAO_LOCAL_URL: 'http://127.0.0.1:54329',
      CRON_SECRET: 'e2e',
      // .env.local의 봇 키로 실제 채팅방에 보내지 않게 비운다. Next는 이미 정해진 값을 덮어쓰지 않는다.
      KAKAO_BOT_TOKEN: '',
      KAKAO_BOT_GROUP_KEY: '',
    },
  },
});
