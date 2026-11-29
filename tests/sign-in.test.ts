import { createClient } from '@supabase/supabase-js';
import { signIn } from '@/server/actions';

const { redirect } = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => { throw new Error(`redirect:${url}`); }),
}));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('next/headers', () => ({ cookies: async () => ({ set: vi.fn() }) }));
vi.mock('@/lib/supabase/server', () => ({
  userClient: async () => createClient('https://example.supabase.co', 'test-key', { auth: { persistSession: false } }),
}));

test('이메일을 받지 않는 카카오 연결로 로그인을 시작한다', async () => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://happyfs.example');
  await expect(signIn(new FormData())).rejects.toThrow('redirect:');
  const url = new URL(redirect.mock.calls[0]![0]);
  expect(url.origin + url.pathname).toBe('https://example.supabase.co/auth/v1/authorize');
  expect(url.searchParams.get('provider')).toBe('custom:kakao');
  expect(url.searchParams.get('redirect_to')).toBe('https://happyfs.example/auth/callback');
  // 동의항목은 Supabase의 Custom Provider 설정에서만 정한다.
  expect(url.searchParams.has('scopes')).toBe(false);
  vi.unstubAllEnvs();
});
