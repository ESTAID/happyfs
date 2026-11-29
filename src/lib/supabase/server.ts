import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** 로그인한 사람의 권한으로 읽고 쓴다. */
export async function userClient() {
  const store = await cookies();
  return createServerClient(url(), anonKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts가 한다.
        }
      },
    },
  });
}

/** 쿠키 없이 공개 view만 읽는다. */
export function publicClient() {
  return createClient(url(), anonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

/** 최초 회원 승인에만 쓴다. RLS를 적용받지 않으므로 다른 곳에서 쓰지 않는다. */
export function adminClient() {
  return createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
