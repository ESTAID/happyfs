import { getMatch } from '@/server/queries';
import { renderOg } from '../og';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const match = await getMatch((await params).id);
  return match ? renderOg(match) : new Response('Not found', { status: 404 });
}
