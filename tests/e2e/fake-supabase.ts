import { createServer, type IncomingMessage, type Server } from 'node:http';
import { createDb, type Db } from '../db/harness';

// 로컬 Supabase 없이 화면을 시험하기 위한 서버다. 앱이 쓰는 PostgREST, Auth 요청만 처리하고
// SQL은 실제 migration을 올린 PGlite에서 요청한 사람의 역할로 실행한다.
export const PORT = 54329;

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const token = (id: string) =>
  [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' }), 'sig'].join('.');
const user = (id: string) => ({
  id, aud: 'authenticated', role: 'authenticated', email: '', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(),
});

export function sessionCookie(id: string) {
  const session = {
    access_token: token(id), refresh_token: 'fake', token_type: 'bearer', expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user: user(id),
  };
  return { name: 'sb-127-auth-token', value: `base64-${encode(session)}`, domain: 'localhost', path: '/' };
}

function caller(req: IncomingMessage): string | null {
  const [, payload] = (req.headers.authorization ?? '').replace('Bearer ', '').split('.');
  if (!payload) return null;
  return (JSON.parse(Buffer.from(payload, 'base64url').toString()) as { sub?: string }).sub ?? null;
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  let text = '';
  for await (const chunk of req) text += chunk;
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

const ident = (name: string) => {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`bad identifier ${name}`);
  return name;
};

async function table(db: Db, who: string | null, name: string, query: URLSearchParams) {
  const params: unknown[] = [];
  const where: string[] = [];
  for (const [key, value] of query) {
    if (['select', 'order', 'limit'].includes(key)) continue;
    if (!value.startsWith('eq.')) throw new Error(`unsupported filter ${key}=${value}`);
    params.push(value.slice(3));
    where.push(`${ident(key)}=$${params.length}`);
  }
  const select = query.get('select') ?? '*';
  const columns = select === '*' ? '*' : select.split(',').map(ident).join(',');
  const order = (query.get('order') ?? '').split(',').filter(Boolean).map((o) => {
    const [column, direction] = o.split('.');
    return `${ident(column!)} ${direction === 'desc' ? 'desc' : 'asc'}`;
  });
  const sql = `select ${columns} from public.${ident(name)}${where.length ? ` where ${where.join(' and ')}` : ''}${
    order.length ? ` order by ${order.join(',')}` : ''}${query.get('limit') ? ` limit ${Number(query.get('limit'))}` : ''}`;
  const result = await db.as(who, (q) => q(`select coalesce(json_agg(row_to_json(t)), '[]') as data from (${sql}) t`, params));
  return result.rows[0]!.data as unknown[];
}

async function rpc(db: Db, who: string | null, name: string, args: Record<string, unknown>) {
  const marks = Object.keys(args).map((key, i) => `${ident(key)} => $${i + 1}`).join(',');
  const result = await db.as(who, (q) => q(`select * from public.${ident(name)}(${marks})`, Object.values(args)));
  return name === 'seat_assignments' ? result.rows : (result.rows[0]?.[name] ?? null);
}

export async function startFakeSupabase(): Promise<{ db: Db; server: Server }> {
  const db = await createDb();
  const server = createServer(async (req, res) => {
    const url = new URL(req.url!, 'http://x');
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    };
    try {
      const who = caller(req);
      if (url.pathname === '/auth/v1/user') return send(who ? 200 : 401, who ? user(who) : { message: 'no user' });
      const path = url.pathname.replace('/rest/v1/', '');
      if (path.startsWith('rpc/')) return send(200, await rpc(db, who, path.slice(4), await body(req)));
      const data = await table(db, who, path, url.searchParams);
      return send(200, req.headers.accept?.includes('pgrst.object') ? data[0] : data);
    } catch (error) {
      const e = error as { code?: string; message: string };
      send(e.code === 'PT409' ? 409 : e.code === '42501' ? 403 : 400, { code: e.code ?? 'XX000', message: e.message });
    }
  });
  await new Promise<void>((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  return { db, server };
}
