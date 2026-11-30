import type { Db } from './harness';

export interface Scenario {
  match: string;
  ids: Record<string, string>;
  rpc: (name: string, ...args: unknown[]) => Promise<unknown>;
  row: (table: 'match_rosters' | 'participations', member: string) => Promise<Record<string, unknown>>;
  status: () => Promise<unknown>;
  outbox: () => Promise<Record<string, unknown>>;
  confirm: () => Promise<unknown>;
}

const INFO = ['상대팀', '2026-12-02T09:00:00Z', '풋살파크 2구장', '서울시 주소', '', null];

/** 값이 null이면 투표하지 않은 회원이다. 첫 회원이 관리자이고 모든 작업을 한다. */
export async function votedMatch(
  db: Db,
  { votes, capacity = 12 }: { votes: Record<string, string | null>; capacity?: number },
): Promise<Scenario> {
  const match = await db.match({ capacity });
  const ids: Record<string, string> = {};
  for (const name of Object.keys(votes)) ids[name] = await db.member(name);
  // PGlite 시계는 ms 단위라 응답 순서가 겹칠 수 있어 시각을 고정한다.
  for (const [i, [name, choice]] of Object.entries(votes).entries()) {
    if (!choice) continue;
    await db.rpc(ids[name]!, 'cast_vote', match, 3, choice);
    await db.admin('update votes set seat_since=$3 where match_id=$1 and member_id=$2 and day=3 and seat_since is not null', [
      match, ids[name], new Date(Date.UTC(2026, 10, 1, 2, i)).toISOString(),
    ]);
  }
  const actor = Object.values(ids)[0]!;
  await db.admin('update members set is_admin=true where id=$1', [actor]);
  const rpc = (name: string, ...args: unknown[]) => db.rpc(actor, name, ...args);
  return {
    match,
    ids,
    rpc,
    row: (table, member) => db.one(`select * from ${table} where match_id=$1 and member_id=$2`, [match, member]),
    status: async () => (await db.one('select status from matches where id=$1', [match])).status,
    outbox: async () => {
      const { rows } = await db.admin('select kind,status from outbox where match_id=$1', [match]);
      return Object.fromEntries(rows.map((r) => [r.kind, r.status]));
    },
    confirm: () => rpc('save_match_info', match, ...INFO),
  };
}

export async function startedMatch(db: Db, options: Parameters<typeof votedMatch>[1]): Promise<Scenario> {
  const s = await votedMatch(db, options);
  await s.confirm();
  await s.rpc('start_match', s.match);
  return s;
}
