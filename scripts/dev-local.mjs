// Supabase와 카카오 없이 화면을 써 보는 로컬 실행. 데이터는 메모리에만 있어 끄면 사라진다.
// 사용법: pnpm dev:local
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const PORT = Number(process.env.PORT ?? 3000);
process.env.FAKE_SUPABASE_PORT ??= '54330';

const require = createRequire(import.meta.url);
const { runnerImport } = await import(createRequire(require.resolve('vitest/package.json')).resolve('vite'));
const { module } = await runnerImport('./tests/e2e/fake-supabase.ts');
const { db } = await module.startFakeSupabase();

const names = ['김하나', '이두리', '박세찬', '최네모', '정다섯', '한여섯'];
const ids = [];
for (const name of names) ids.push(await db.member(name));
await db.admin('update members set is_admin=true where id=$1', [ids[0]]);

const info = (start) => ['한강FS', `${start}T11:00:00Z`, '풋살파크 2구장', '인천시 예시로 1', '', null];
const monday = new Date(Date.now() + 9 * 3600_000);
monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
const day = (offset) => new Date(monday.getTime() + offset * 86400_000).toISOString().slice(0, 10);

// 지난주: 불참으로 투표한 이두리가 실제로 온 경기
const past = (await db.one('select create_week_match($1) id', [day(-7)])).id;
for (const [i, choice] of ['attend', 'absent', 'late', 'attend', 'attend'].entries()) await db.rpc(ids[i], 'cast_vote', past, 3, choice);
await db.rpc(ids[0], 'save_match_info', past, ...info(day(-5)));
await db.rpc(ids[0], 'start_match', past);
await db.rpc(ids[0], 'set_actual', past, ids[1], 'present');
for (const [i, [our, their]] of [[2, 1], [3, 3], [4, 3], [0, 0]].entries()) await db.rpc(ids[0], 'set_quarter', past, i + 1, our, their, 1);
await db.rpc(ids[0], 'add_goal', past, 4, 'member', ids[1], 2);
await db.rpc(ids[0], 'finish_match', past);

// 이번 주: 요일별 투표 중
const current = (await db.one('select create_week_match($1) id', [day(0)])).id;
for (const [i, choice] of ['attend', 'late', 'absent'].entries()) {
  await db.rpc(ids[i + 1], 'cast_vote', current, 2, choice);
  await db.rpc(ids[i + 1], 'cast_vote', current, 3, 'attend');
}

const next = spawn('pnpm', ['exec', 'next', 'dev', '-H', 'localhost', '-p', String(PORT)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${process.env.FAKE_SUPABASE_PORT}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon',
    NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
    NEXT_PUBLIC_KAKAO_JS_KEY: '',
    // 카카오 대신 시험용 서버를 검색한다. 어떤 검색어에도 같은 장소가 나온다.
    KAKAO_REST_API_KEY: 'local',
    KAKAO_LOCAL_URL: `http://127.0.0.1:${process.env.FAKE_SUPABASE_PORT}`,
    CRON_SECRET: 'local',
    // .env.local의 봇 키로 실제 채팅방에 보내지 않게 비운다. Next는 이미 정해진 값을 덮어쓰지 않는다.
    KAKAO_BOT_TOKEN: '',
    KAKAO_BOT_GROUP_KEY: '',
  },
});
next.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => next.kill(signal));
