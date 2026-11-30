import { PGlite, type Results } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const DIR = path.resolve('supabase/migrations');

// Supabase가 제공하는 역할과 auth 스키마 중 migration이 쓰는 부분만 만든다.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

type Row = Record<string, unknown>;
export type Query = (sql: string, params?: unknown[]) => Promise<Results<Row>>;

export class Db {
  constructor(private readonly pg: PGlite) {}

  admin: Query = (sql, params = []) => this.pg.query<Row>(sql, params);

  /** 여러 문장을 한 번에 실행한다. */
  exec = (sql: string) => this.pg.exec(sql);

  async as<T>(
    userId: string | null,
    fn: (query: Query) => Promise<T>,
    role = userId ? 'authenticated' : 'anon',
  ): Promise<T> {
    return (await this.pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId ?? '' })]);
      await tx.exec(`set local role ${role}`);
      return fn((sql, params = []) => tx.query<Row>(sql, params));
    })) as T;
  }

  async rpc(userId: string | null, name: string, ...args: unknown[]): Promise<unknown> {
    const marks = args.map((_, i) => `$${i + 1}`).join(',');
    const result = await this.as(userId, (q) => q(`select public.${name}(${marks}) as value`, args));
    return result.rows[0]?.value;
  }

  async user(): Promise<string> {
    const id = randomUUID();
    await this.admin('insert into auth.users(id) values ($1)', [id]);
    return id;
  }

  async member(name: string, status = 'active', admin = false): Promise<string> {
    const id = await this.user();
    await this.admin('insert into members(id,name,status,is_admin) values ($1,$2,$3,$4)', [id, name, status, admin]);
    return id;
  }

  async match(overrides: Row = {}): Promise<string> {
    const row: Row = {
      week_start: '2026-11-30',
      status: 'voting',
      starts_at: '2026-12-02T09:00:00Z',
      ends_at: '2026-12-02T11:00:00Z',
      capacity: 12,
      ...overrides,
    };
    const keys = Object.keys(row);
    const marks = keys.map((_, i) => `$${i + 1}`).join(',');
    const result = await this.admin(
      `insert into matches(${keys.join(',')}) values (${marks}) returning id`,
      Object.values(row),
    );
    return result.rows[0]!.id as string;
  }

  async one(sql: string, params: unknown[] = []): Promise<Row> {
    const row = (await this.admin(sql, params)).rows[0];
    if (!row) throw new Error(`no row: ${sql}`);
    return row;
  }

  close = () => this.pg.close();
}

/** until을 주면 그 번호의 migration 앞에서 멈춘다. 기존 데이터 이전을 시험할 때 쓴다. */
export async function createDb({ until }: { until?: string } = {}): Promise<Db> {
  const pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  const files = existsSync(DIR) ? readdirSync(DIR) : [];
  for (const file of files.filter((f) => f.endsWith('.sql') && !f.startsWith('0005')).sort()) {
    if (until && file >= until) break;
    await pg.exec(readFileSync(path.join(DIR, file), 'utf8'));
  }
  return new Db(pg);
}

export const migration = (prefix: string) =>
  readFileSync(path.join(DIR, readdirSync(DIR).find((f) => f.startsWith(prefix))!), 'utf8');
