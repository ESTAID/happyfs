import { expect, test, type Browser, type Page } from '@playwright/test';
import type { Server } from 'node:http';
import type { Db } from '../db/harness';
import { sessionCookie, startFakeSupabase } from './fake-supabase';

let db: Db;
let server: Server;
test.beforeAll(async () => {
  ({ db, server } = await startFakeSupabase());
});
test.afterAll(async () => {
  server.close();
  await db.close();
});

async function login(browser: Browser, id: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await context.addCookies([sessionCookie(id)]);
  return context.newPage();
}

async function confirm(page: Page, label: string) {
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.getByRole('button', { name: `네, ${label}`, exact: true }).click();
}

/** 주요 버튼이 첫 화면 안에 있고 누르는 요소가 모두 44px 이상이다. */
async function mobileReady(page: Page, primary?: string) {
  const size = page.viewportSize()!;
  if (primary) {
    const box = (await page.getByRole('button', { name: primary, exact: true }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(size.height);
    expect(box.height).toBeGreaterThanOrEqual(56);
  }
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a, button, input:not([type=hidden]), select, textarea')]
      .filter((el) => el.checkVisibility() && !el.closest('nextjs-portal'))
      .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent, w: el.offsetWidth, h: el.offsetHeight }))
      .filter((b) => b.h < 44 || b.w < 44));
  expect(small).toEqual([]);
}

async function noSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test('투표부터 결과까지 진행하고 투표와 실제 참석을 따로 남긴다', async ({ browser }, info) => {
  const a = await db.member('김하나', 'active', true);
  const b = await db.member('이두리');
  const c = await db.member('박세찬', 'active', true);
  const pageA = await login(browser, a);
  const pageB = await login(browser, b);
  const pageC = await login(browser, c);

  await pageA.goto('/');
  await confirm(pageA, '이번 주 투표 열기');
  await pageA.getByRole('link', { name: '참석 투표하기' }).click();
  await expect(pageA.getByRole('heading', { name: '이번 주 언제 오시나요?' })).toBeVisible();
  const url = pageA.url();

  const day = (page: Page, name: string) => page.getByRole('group', { name: new RegExp(`^${name} .* 내 참석 투표$`) });
  for (const [page, wed, mon] of [[pageA, '참석', '불참'], [pageB, '불참', '참석'], [pageC, '늦참', '참석']] as const) {
    await page.goto(url);
    for (const [name, choice] of [['수', wed], ['월', mon]]) {
      await day(page, name!).getByRole('button', { name: choice, exact: true }).click();
      await expect(day(page, name!).getByRole('button', { name: choice, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
  }
  await pageA.reload();
  await expect(pageA.getByRole('region', { name: /^월 / })).toContainText('확정 2명');

  // 뷰어에게는 투표만 있고 관리 버튼이 없다.
  for (const name of ['매칭 확정하기', '경기 취소', '용병 추가', /^정원/]) await expect(pageB.getByRole('button', { name })).toHaveCount(0);
  await expect(pageB.getByRole('link', { name: '회원' })).toHaveCount(0);

  await pageA.reload();
  await pageA.getByRole('button', { name: '용병 추가' }).click();
  await pageA.getByLabel('용병 이름').fill('비밀용병');
  await pageA.getByRole('button', { name: '추가하기' }).click();
  await pageA.getByRole('region', { name: /^수 / }).getByText('명단 보기').click();
  await expect(pageA.getByRole('region', { name: /^수 / }).getByRole('list', { name: '확정' })).toContainText('비밀용병');
  await pageA.screenshot({ path: info.outputPath('voting.png') });
  await noSideScroll(pageA);

  await mobileReady(pageA, '매칭 확정하기');
  await pageA.getByRole('button', { name: '매칭 확정하기' }).click();
  await expect(pageA.getByRole('button', { name: '매칭 확정하고 투표 닫기' })).toBeInViewport({ ratio: 1 });
  await pageA.screenshot({ path: info.outputPath('sheet.png'), animations: 'disabled' });
  await expect(pageA.getByLabel('시작 시각')).toHaveValue('20:00');
  await pageA.getByLabel('요일').selectOption({ index: 3 });
  await pageA.getByLabel('상대 팀').fill('한강FS');
  await pageA.getByLabel('구장').fill('풋살파크 2구장');
  await pageA.getByRole('button', { name: '카카오맵에서 찾기' }).click();
  await pageA.getByRole('button', { name: '검색', exact: true }).click();
  await expect(pageA.getByRole('button', { name: /시험용 풋살장/ })).toBeVisible();
  await mobileReady(pageA);
  await pageA.screenshot({ path: info.outputPath('place.png'), animations: 'disabled' });
  await pageA.getByRole('button', { name: /시험용 풋살장/ }).click();
  await expect(pageA.getByLabel('구장')).toHaveValue('풋살파크 2구장');
  await pageA.getByLabel('주소').fill('서울시 주소 1');
  await pageA.getByRole('button', { name: '매칭 확정하고 투표 닫기' }).click();
  await expect(pageA.getByRole('heading', { name: 'happyfs vs 한강FS' })).toBeVisible();
  await expect(pageA.getByText('참석 예정 3명 (용병 1명 포함)')).toBeVisible();
  await expect(pageA.getByRole('link', { name: '지도 보기' })).toHaveAttribute('href', 'https://place.map.kakao.com/27531028');
  expect(JSON.stringify((await db.admin('select * from venues')).rows)).not.toContain('시험용');

  // 투표 화면을 열어 둔 회원이 뒤늦게 눌러도 바뀌지 않는다.
  await day(pageB, '수').getByRole('button', { name: '참석', exact: true }).click();
  await expect(pageB.getByRole('alert').first()).toContainText('지금 경기 상태에서는 할 수 없어요');
  expect((await db.one('select choice from votes where member_id=$1 and day=3', [b])).choice).toBe('absent');

  await confirm(pageA, '경기 시작');
  await pageA.getByRole('tab', { name: '인원' }).click();
  await pageA.screenshot({ path: info.outputPath('people.png') });
  await mobileReady(pageA, '경기 종료');
  await pageA.getByRole('button', { name: '이두리 참석' }).click();
  await expect(pageA.getByRole('button', { name: '이두리 참석' })).toHaveAttribute('aria-pressed', 'true');

  await pageA.getByRole('tab', { name: '점수' }).click();
  await pageC.goto(url);
  await pageA.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }).click();
  await expect(pageA.getByRole('button', { name: '모름' })).toBeInViewport({ ratio: 1 });
  await mobileReady(pageA);
  await pageA.screenshot({ path: info.outputPath('scorer.png'), animations: 'disabled' });
  await pageA.getByRole('button', { name: '이두리', exact: true }).click();
  await expect(pageA.locator('output').first()).toHaveText('1');
  // 오래된 점수를 보고 누른 회원에게 알리고 최신 점수를 보여 준다.
  await pageC.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }).click();
  await pageC.getByRole('button', { name: '박세찬', exact: true }).click();
  await expect(pageC.getByRole('alert').first()).toHaveText('다른 회원이 먼저 수정했어요');
  await expect(pageC.locator('output').first()).toHaveText('1');
  await pageC.getByRole('button', { name: '1쿼터 happyfs 1점 더하기' }).click();
  await pageC.getByRole('button', { name: '비밀용병 (용병)' }).click();
  await expect(pageC.locator('output').first()).toHaveText('2');
  await pageC.getByRole('button', { name: '1쿼터 한강FS 1점 더하기' }).click();
  await expect(pageC.locator('output').nth(1)).toHaveText('1');
  await expect(pageC.getByRole('list', { name: '1쿼터 득점자 목록' })).toHaveText('이두리비밀용병 (용병)');
  await pageC.screenshot({ path: info.outputPath('playing.png'), });
  await noSideScroll(pageC);
  await mobileReady(pageC, '경기 종료');

  await pageB.goto(url);
  for (const name of ['경기 종료', '매칭 정보 수정', '경기 시작 취소', /점 더하기/]) await expect(pageB.getByRole('button', { name })).toHaveCount(0);
  await expect(pageB.getByRole('tab')).toHaveCount(0);
  await pageB.screenshot({ path: info.outputPath('viewer.png') });

  await confirm(pageC, '경기 종료');
  await expect(pageC.getByText('경기 종료', { exact: true }).first()).toBeVisible();

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guest = await context.newPage();
  await guest.goto(url);
  await expect(guest.getByText('승', { exact: true })).toBeVisible();
  await expect(guest.getByRole('list', { name: '출전 명단' })).toContainText('이두리');
  await expect(guest.getByRole('list', { name: '출전 명단' })).toContainText('용병 1명');
  await expect(guest.getByText('1Q 2:1 · 이두리, 용병')).toBeVisible();
  const html = await guest.content();
  for (const secret of ['시험용', '비밀용병', '투표: ', '변경 이력', '인원 조정']) expect(html).not.toContain(secret);
  expect(await guest.getAttribute('meta[property="og:title"]', 'content')).toBe('happyfs 2:1 한강FS');
  const image = await guest.getAttribute('meta[property="og:image"]', 'content');
  const response = await guest.request.get(image!);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toBe('image/png');
  await guest.screenshot({ path: info.outputPath('public.png'), fullPage: true });
  await guest.goto('/');
  await expect(guest.getByText('2 : 1')).toBeVisible();
  await guest.screenshot({ path: info.outputPath('home.png'), fullPage: true });

  expect(await db.one(
    `select r.vote, p.actual from match_rosters r join participations p using (match_id, member_id) where member_id=$1`, [b],
  )).toEqual({ vote: 'absent', actual: 'present' });
  expect((await db.admin('select kind,status from outbox order by kind')).rows).toEqual([
    { kind: 'match_confirmed', status: 'pending' },
    { kind: 'match_result', status: 'pending' },
    { kind: 'vote_open', status: 'pending' },
  ]);
});

test('로그인해 이름을 적으면 바로 뷰어가 되고 관리 화면은 볼 수 없다', async ({ browser }) => {
  const admin = await db.member('관리자', 'active', true);
  const id = await db.user();
  const page = await login(browser, id);
  await page.goto('/join');
  await page.getByLabel('이름').fill('최가입');
  await page.getByRole('button', { name: '가입하기' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/members');
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/settings');
  await expect(page.getByText('최가입 님 · 뷰어')).toBeVisible();
  await expect(page.getByLabel('시작 시각')).toHaveCount(0);

  const adminPage = await login(browser, admin);
  await adminPage.goto('/members');
  await expect(adminPage.getByRole('button', { name: /최가입/ })).toBeVisible();
  await expect(adminPage.getByText('가입 대기')).toHaveCount(0);
});

test('설정을 바꾸고 320px에서도 가로로 밀리지 않는다', async ({ browser }) => {
  const id = await db.member('설정자', 'active', true);
  const page = await login(browser, id);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/settings');
  await page.getByLabel('정원 (용병 포함)').fill('10');
  await expect(page.getByLabel('시작 시각')).toHaveValue('20:00');
  await page.getByRole('button', { name: '저장' }).click();
  await expect.poll(async () => (await db.one('select capacity from settings')).capacity).toBe(10);
  for (const path of ['/', '/settings', '/members', '/login', '/design']) {
    await page.goto(path);
    await noSideScroll(page);
    await mobileReady(page);
  }
});

test('글꼴은 쓰는 글자만 받아 1MB를 넘지 않는다', async ({ page }, info) => {
  let bytes = 0;
  page.on('response', async (r) => {
    if (r.url().endsWith('.woff2')) bytes += Number(r.headers()['content-length'] ?? (await r.body()).length);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/design', { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  info.annotations.push({ type: 'font-bytes', description: String(bytes) });
  console.log('font bytes', bytes);
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(1_000_000);
  await page.screenshot({ path: info.outputPath('design.png'), fullPage: true });
});

test('작은 휴대폰에서도 점수와 인원을 누를 수 있다', async ({ browser }, info) => {
  const id = await db.member('작은화면', 'active', true);
  const match = await db.match({ week_start: '2030-01-07', starts_at: null, ends_at: null });
  await db.rpc(id, 'save_match_info', match, '아주긴이름의상대풋살팀', '2030-01-09T09:00:00Z', '구장', '주소', '', null);
  await db.rpc(id, 'start_match', match);
  const page = await login(browser, id);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(`/matches/${match}`);
  for (const tab of ['점수', '인원']) {
    await page.getByRole('tab', { name: tab }).click();
    await noSideScroll(page);
    await mobileReady(page, '경기 종료');
    await page.screenshot({ path: info.outputPath(`small-${tab === '점수' ? 'score' : 'people'}.png`), fullPage: true });
  }
  // 하단 버튼이 마지막 줄을 가리지 않는다.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const last = (await page.getByRole('button', { name: '카카오톡 공유' }).boundingBox())!;
  const cta = (await page.getByRole('button', { name: '경기 종료', exact: true }).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(cta.y);
});

test('없는 경기는 404다', async ({ page }) => {
  for (const id of ['none', '00000000-0000-0000-0000-000000000000']) {
    expect((await page.goto(`/matches/${id}`))?.status()).toBe(404);
  }
});
