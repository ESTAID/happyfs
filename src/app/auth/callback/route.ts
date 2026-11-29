import { NextResponse, type NextRequest } from 'next/server';
import { safeNext } from '@/lib/safe-next';
import { userClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL!;
  const code = request.nextUrl.searchParams.get('code');
  const supabase = await userClient();
  const { data, error } = code ? await supabase.auth.exchangeCodeForSession(code) : { data: null, error: true };
  if (error || !data?.user) return NextResponse.redirect(new URL('/login?error=1', origin));

  const next = safeNext(request.cookies.get('happyfs-next')?.value);
  const { data: member } = await supabase.from('members').select('status').eq('id', data.user.id).maybeSingle();
  const response = NextResponse.redirect(new URL(member?.status === 'active' ? next : '/join', origin));
  response.cookies.delete('happyfs-next');
  return response;
}
