import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/** 만료된 로그인 세션을 갱신해 쿠키에 다시 쓴다. 권한 검사는 서버 action과 DB가 한다. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list, headers) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
        },
      },
    },
  );
  await supabase.auth.getUser();
  return response;
}

// 정적 파일, OG 이미지, 상태 확인 요청에는 세션이 필요하지 않다.
export const config = { matcher: ['/((?!_next/|api/|icon|apple-icon|logo|favicon|manifest|.*/og$).*)'] };
