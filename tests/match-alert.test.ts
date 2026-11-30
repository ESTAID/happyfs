import { saveMatchInfo } from '@/server/actions';
import type { PublicMatch } from '@/lib/match';

const { rpc, readMatch, send } = vi.hoisted(() => ({ rpc: vi.fn(), readMatch: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ userClient: async () => ({ rpc }) }));
vi.mock('@/server/queries', () => ({ readMatch, getViewer: vi.fn() }));
vi.mock('@/lib/notify', () => ({ sendToKakaoBot: send }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ set: vi.fn() }) }));
// 응답 뒤에 할 일을 테스트에서는 바로 실행하고 끝날 때까지 기다린다.
const pending: Promise<unknown>[] = [];
vi.mock('next/server', () => ({ after: (task: () => Promise<unknown>) => { pending.push(task()); } }));

const id = 'a1c8ac5c-e997-4b71-9261-05b961929916';
const voting: PublicMatch = {
  id, weekStart: '2026-11-30', status: 'voting', startsAt: null, endsAt: null,
  opponentName: null, venueName: null, venueAddress: null, venuePlaceId: null, memo: '',
  revision: 2, ourScore: null, theirScore: null, headcount: null, guestCount: null,
};
const confirmed: PublicMatch = {
  ...voting, status: 'confirmed', startsAt: '2026-12-03T11:00:00Z', endsAt: '2026-12-03T13:00:00Z',
  opponentName: 'FC상대', venueName: '풋살파크 2구장', venueAddress: '인천 연수구 예시로 1',
  revision: 3, headcount: 8, guestCount: 1,
};
const form = () => {
  const data = new FormData();
  for (const [k, v] of Object.entries({ opponent: 'FC상대', date: '2026-12-03', start: '20:00', venue: '풋살파크 2구장', address: '인천 연수구 예시로 1', memo: '' })) data.set(k, v);
  return data;
};
async function save() {
  const result = await saveMatchInfo(id, form());
  await Promise.all(pending.splice(0));
  return result;
}

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null });
  readMatch.mockReset().mockResolvedValueOnce(voting).mockResolvedValueOnce(confirmed);
  send.mockReset().mockResolvedValue(undefined);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://happyfs.example');
});
afterEach(() => vi.unstubAllEnvs());

test('투표 중인 경기를 매칭 확정하면 확정된 내용으로 카카오톡 알림을 보낸다', async () => {
  expect(await save()).toEqual({ ok: true });
  expect(send).toHaveBeenCalledOnce();
  expect(send).toHaveBeenCalledWith({
    title: '[happyfs] 매칭 완료',
    body: 'happyfs vs FC상대\n12/3(목) 20:00–22:00\n풋살파크 2구장 (인천 연수구 예시로 1)\n참석 8명 (용병 1명 포함)',
    url: `https://happyfs.example/matches/${id}?v=3`,
  });
});

test('이미 확정된 경기의 정보를 고칠 때는 보내지 않는다', async () => {
  readMatch.mockReset().mockResolvedValue(confirmed);
  expect(await save()).toEqual({ ok: true });
  expect(send).not.toHaveBeenCalled();
});

test('저장에 실패하면 보내지 않는다', async () => {
  rpc.mockResolvedValue({ error: { code: 'PT409', message: '다른 회원이 먼저 수정했어요' } });
  expect(await save()).toMatchObject({ ok: false, conflict: true });
  expect(send).not.toHaveBeenCalled();
});

test('입력이 잘못되면 DB도 부르지 않고 보내지 않는다', async () => {
  const data = form();
  data.set('opponent', ' ');
  expect(await saveMatchInfo(id, data)).toMatchObject({ ok: false });
  expect(rpc).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});

test('알림이 실패해도 매칭 확정은 성공으로 돌려준다', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  send.mockRejectedValue(new Error('카카오톡 봇 발송 실패: status 401'));
  expect(await save()).toEqual({ ok: true });
  expect(error).toHaveBeenCalledWith('match_confirmed alert failed', '카카오톡 봇 발송 실패: status 401');
  error.mockRestore();
});
