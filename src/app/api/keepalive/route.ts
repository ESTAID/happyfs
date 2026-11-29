import { publicClient } from '@/lib/supabase/server';

/** 무료 Supabase 프로젝트가 멈추지 않도록 하루 한 번 DB를 조회한다. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const { error } = await publicClient().from('public_matches').select('id').limit(1);
  return Response.json({ ok: !error }, { status: error ? 503 : 200 });
}
