# happyfs 경기 기록 웹 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 참석 투표부터 매칭, 인원 조정, 쿼터 점수, 결과 공유까지 한 웹에서 처리한다.

**Architecture:** 규칙과 쓰기는 Postgres 함수에 두고 RLS로 권한을 막는다. Next.js 서버 컴포넌트는 회원용 테이블이나 공개 view를 읽고 server action은 RPC만 호출한다. 글과 OG 문구는 같은 순수 함수에서 만든다.

**Tech Stack:** Next.js App Router, TypeScript strict, Tailwind CSS, Supabase, Zod, Vitest, PGlite(DB 테스트), Playwright(E2E), pnpm, Node 22

**Spec:** `docs/superpowers/specs/2026-11-29-happyfs-match-web-design.md`

## Global Constraints

- happyfs는 모든 경기의 한쪽 팀으로 고정한다.
- 회원은 모두 관리자다. 가입 승인을 받은 활성 회원만 쓰고 투표한다.
- 투표 값은 `attend | absent | late`, 실제 참석 값은 `present | late | absent`다.
- 경기 상태는 `voting | confirmed | playing | finished | cancelled`다.
- 기본값: 일요일 18:00–20:00, 정원 12명, 4쿼터. 투표는 월요일 11:00 KST(`0 2 * * 1` UTC)에 연다.
- 시각은 UTC로 저장하고 Asia/Seoul로 표시한다.
- 카카오톡 봇 호출은 주석으로 둔다.
- 비밀값과 실제 회원 명단을 커밋하지 않는다. `service_role` 키는 서버에서만 읽는다.
- 비로그인 화면과 OG에 투표 명단, 대기 명단, 용병 이름을 내보내지 않는다.
- 작업 브랜치는 `feat/match-web`이고 push하지 않는다. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`을 쓴다.

## Review Focus

1. 확정이나 종료를 두 번 누름: 한 번만 전이하고 전송 기록은 하나다. (Task 3)
2. 22:00–00:30처럼 자정을 넘는 경기: 종료 시각은 다음 날이다. (Task 5)
3. 투표 중 정원을 줄임: 늦게 응답한 사람부터 대기가 된다. (Task 2)
4. 투표 중 회원이 비활성이 됨: 자리를 차지하지 않고 쓸 수 없으며 과거 기록은 남는다. (Task 2, 4)
5. 로그인 `next`에 외부 주소가 들어옴: `/`로 보낸다. (Task 6)

## 파일 구조

```text
supabase/migrations/  0001_schema.sql 0002_voting.sql 0003_match.sql 0004_access.sql 0005_cron.sql
tests/db/             harness.ts, *.test.ts
src/lib/              time.ts, match.ts, messages.ts, safe-next.ts, notify.ts
src/lib/supabase/     server.ts, browser.ts, admin.ts, proxy.ts
src/server/           queries.ts, actions.ts (RPC 호출과 입력 검증)
src/components/       match/*, share-button.tsx, confirm-button.tsx
src/app/              page, login, join, members, settings, matches/[id], auth/callback, api/keepalive
tests/e2e/            match-flow.spec.ts
scripts/backup.sh     운영자 컴퓨터용 백업
```

---

### Task 1: 프로젝트, 스키마, DB 테스트 환경

**Files:** Create `package.json`, Next.js 기본 설정, `.gitignore`, `.env.example`, `supabase/migrations/0001_schema.sql`, `tests/db/harness.ts`, `tests/db/schema.test.ts`

**Interfaces — Produces:**
- `createDb(): Promise<Db>`. PGlite에 `anon`, `authenticated`, `service_role` 역할, `auth.users`, `auth.uid()`를 만들고 `0005_cron.sql`을 제외한 migration을 순서대로 적용한다.
- `Db.as(userId: string | null, fn)`, `Db.admin(sql, params?)`, `Db.member(name): Promise<string>`(활성 회원), `Db.match(overrides?): Promise<string>`, `Db.close()`
- `as`는 한 트랜잭션에서 역할과 `request.jwt.claims`를 설정한다.

테이블(모든 id는 uuid, 시각은 timestamptz):

| 테이블 | 컬럼과 제약 |
|---|---|
| members | id(=auth.users.id), name(1–20자), status `pending/active/inactive`, created_at |
| settings | id=1 한 행, weekday 0–6(일=0) 기본 0, start_time 18:00, end_time 20:00, capacity 12(1 이상) |
| opponents | id, name unique |
| venues | id, name, address, unique(name,address) |
| matches | id, week_start date unique, status, cancelled_from, starts_at, ends_at(> starts_at), opponent_id?, venue_id?, memo, capacity, revision 기본 1 |
| votes | (match_id, member_id) PK, choice, seat_since?, updated_at |
| vote_history | id, match_id, member_id, old_choice?, new_choice, created_at |
| guests | id, match_id, name, added_at, assignment?, actual? |
| match_rosters | (match_id, member_id) PK, vote?, assignment `confirmed/waiting/none` |
| participations | (match_id, member_id) PK, actual |
| quarters | (match_id, number) PK, our_score, their_score(0 이상), version 기본 1 |
| change_log | id, match_id?, actor_id?, action, before jsonb, after jsonb, created_at |
| outbox | (match_id, kind) PK, kind `vote_open/match_confirmed/match_result`, status `pending/cancelled/sent`, created_at, sent_at? |

- [ ] **Step 1:** `git switch -c feat/match-web` 후 설계와 계획 문서를 커밋한다.
- [ ] **Step 2:** Next.js 기본 프로젝트와 의존성을 설치하고 lockfile을 고정한다. `dev`, `build`, `lint`, `typecheck`, `test`, `e2e` script를 둔다. `pnpm audit --prod`에서 high 이상이 나오면 고친 버전을 쓴다.
- [ ] **Step 3:** 실패하는 테스트를 쓴다.

```ts
test('같은 week_start 경기는 하나만 저장된다', async () => {
  await db.match({ week_start: '2026-11-30' });
  await expect(db.match({ week_start: '2026-11-30' })).rejects.toThrow(/unique/);
});
test('기본 설정은 일요일 18-20시 12명', async () => {
  expect((await db.admin('select weekday,start_time,end_time,capacity from settings')).rows[0])
    .toEqual({ weekday: 0, start_time: '18:00:00', end_time: '20:00:00', capacity: 12 });
});
```

- [ ] **Step 4:** `pnpm test tests/db/schema.test.ts` → migration이 없어 FAIL.
- [ ] **Step 5:** 표대로 migration을 쓰고 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 6:** `pnpm typecheck && pnpm lint && pnpm build`가 통과하면 `feat: add project and match schema`로 커밋한다.

### Task 2: 회원, 투표, 정원과 대기

**Files:** Create `supabase/migrations/0002_voting.sql`, `tests/db/members.test.ts`, `tests/db/voting.test.ts`

**Interfaces — Consumes:** Task 1 `Db`. **Produces** (모두 `security definer`, `set search_path = ''`):
- `is_member() boolean`, `assert_member() uuid`(활성이 아니면 SQLSTATE `42501`)
- `request_join(p_name text)`, `approve_member(p_id uuid)`, `rename_member(p_id uuid,p_name text)`, `set_member_active(p_id uuid,p_active boolean)`
- `bootstrap_member(p_id uuid)`: `service_role`만 실행. 활성 회원이 없을 때만 승인한다.
- `update_settings(p_weekday int,p_start time,p_end time,p_capacity int)`
- `create_week_match(p_week date) uuid`: 이미 있으면 그 id를 돌려준다. 새로 만들면 `vote_open` 전송 기록도 넣는다.
- `ensure_this_week_match() uuid`: Asia/Seoul 기준 이번 주. 회원만 실행한다.
- `cast_vote(p_match uuid,p_choice text)`, `add_guest(p_match uuid,p_name text) uuid`, `remove_guest(p_id uuid)`, `set_match_capacity(p_match uuid,p_capacity int)`(voting만)
- `seat_assignments(p_match uuid)` → `(kind text, id uuid, assignment text)`

상태가 맞지 않으면 SQLSTATE `P0001`과 한국어 메시지를 던진다. 상태를 바꾸거나 상태를 검사하는 쓰기는 `matches` 행을 `for update`로 잠근다. `approve_member`는 `pending`만 활성화한다. 마지막 활성 회원은 비활성으로 바꿀 수 없다. 용병은 voting부터 playing까지 넣고 뺀다. playing에서 넣은 용병의 actual은 `present`다.

`seat_assignments`: 활성 회원의 `attend/late`를 `seat_since`, 용병을 `added_at`으로 합쳐 시각, id 순으로 정렬한다. `capacity` 안이면 `confirmed`, 밖이면 `waiting`이다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다. 각 테스트는 시각을 명시적으로 `admin` SQL로 설정한다.

| 테스트 | 확인 |
|---|---|
| 정원 초과 | 정원 2, 세 명 attend → 세 번째 `waiting` |
| 취소 시 승격 | 첫 번째가 absent → 세 번째 `confirmed` |
| 순번 유지 | attend → late 후 `seat_since` 동일 |
| 순번 상실 | attend → absent → attend 후 `seat_since`가 늦어짐 |
| 용병 순서 | 회원 A, 용병, 회원 B, 정원 2 → B만 `waiting` |
| 정원 축소 | 3에서 1로 → 첫 번째만 `confirmed` |
| 비활성 회원 | 비활성 후 결과에서 빠지고 votes 행은 1개 |
| 투표 이력 | absent → late 후 `[null→absent, absent→late]` |
| 마감 후 투표 | status confirmed에서 `P0001` |
| 가입 대기 | cast_vote가 `42501` |
| 최초 승인 | 두 번째 `bootstrap_member` 호출이 `P0001` |
| 비활성 재가입 | 비활성 회원의 `request_join`과 `approve_member`가 `P0001` |
| 주간 생성 | 두 번 호출해 같은 id, outbox 1개 |
| 주간 시각 | week `2026-11-30` → starts_at `2026-12-06T09:00:00Z`, ends_at `11:00Z` |

- [ ] **Step 2:** `pnpm test tests/db` → 새 테스트 FAIL.
- [ ] **Step 3:** 함수를 구현하고 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 4:** `feat: add members and attendance voting`으로 커밋한다.

### Task 3: 매칭, 실제 참석, 점수, 전송 기록

**Files:** Create `supabase/migrations/0003_match.sql`, `tests/db/match.test.ts`, `tests/db/attendance.test.ts`, `tests/db/score.test.ts`

**Interfaces — Consumes:** Task 2 `assert_member`, `seat_assignments`. **Produces:**
- `save_match_info(p_match uuid,p_opponent text,p_starts timestamptz,p_ends timestamptz,p_venue text,p_address text,p_memo text)`: voting이면 확정하고 confirmed/playing/finished면 수정만 한다.
- `start_match(p_match uuid)`, `finish_match(p_match uuid)`, `cancel_match(p_match uuid)`(voting/confirmed/playing), `revert_match(p_match uuid,p_expected text)`
- `set_actual(p_match uuid,p_member uuid,p_actual text)`, `set_guest_actual(p_guest uuid,p_actual text)`(playing/finished)
- `set_quarter(p_match uuid,p_number int,p_our int,p_their int,p_version int) int`: 새 version. 불일치면 SQLSTATE `PT409`.
- `add_quarter(p_match uuid) int`, `remove_last_quarter(p_match uuid,p_version int)`(1개는 남긴다). 점수 함수는 playing/finished에서 쓴다.

규칙: 되돌리기는 `p_expected`가 현재 상태와 다르면 `P0001`이다. `start_match`는 없는 참석 행과 쿼터만 넣어 기존 조정과 점수를 남긴다. 모든 쓰기는 `change_log`를 남기고 `revision`을 1 올린다.

전송 기록: 확정은 `match_confirmed`, 종료는 `match_result`를 `pending`으로 넣거나 `cancelled`를 `pending`으로 바꾼다. 확정 취소와 종료 취소는 해당 pending을 `cancelled`로 바꾼다. 경기 취소는 모든 pending을 `cancelled`로 바꾸고 복구하면 `cancelled_from`에 해당하는 종류를 되살린다(voting은 vote_open, confirmed/playing은 match_confirmed). `sent`는 바꾸지 않는다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다.

```ts
test('불참 투표자가 실제 참석해도 투표 원본은 유지된다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend', b: 'absent' } });
  await s.rpc('set_actual', s.match, s.ids.b, 'present');
  expect(await s.row('match_rosters', s.ids.b)).toMatchObject({ vote: 'absent', assignment: 'none' });
  expect(await s.row('participations', s.ids.b)).toMatchObject({ actual: 'present' });
});
test('점수 버전이 다르면 저장하지 않는다', async () => {
  const s = await startedMatch(db, { votes: { a: 'attend' } });
  expect(await s.rpc('set_quarter', s.match, 1, 1, 0, 1)).toBe(2);
  await expect(s.rpc('set_quarter', s.match, 1, 0, 1, 1)).rejects.toMatchObject({ code: 'PT409' });
});
```

`startedMatch`는 이 Task에서 harness에 추가한다. 그 밖의 테스트:

| 테스트 | 확인 |
|---|---|
| 확정 | 투표 후 저장 → confirmed, 활성 회원 전원의 roster |
| 무응답 | vote `null`, assignment `none`, 초안 `absent` |
| 대기자 | assignment `waiting`, 초안 `absent` |
| 늦참 | 초안 `late` |
| 확정 대기 용병 | 초안 `present` |
| 확정 두 번 | status confirmed, `match_confirmed` 1개 |
| 종료 두 번 | 두 번째 `P0001`, `match_result` 1개 |
| 확정 취소 | roster 0개, votes 유지, 전송 기록 `cancelled` |
| 시작 취소 후 재시작 | 조정한 actual과 점수 유지 |
| 종료 취소 후 종료 | 전송 기록 1개, `pending` |
| 취소와 복구 | voting, confirmed, playing 각각 원래 상태 |
| 발송된 글 | `sent`가 되돌리기와 재확정 뒤에도 `sent` |
| 음수 점수 | 거절되고 version 유지 |
| 이력 | 점수 변경의 actor, before, after 일치 |

- [ ] **Step 2:** `pnpm test tests/db` → 새 테스트 FAIL.
- [ ] **Step 3:** 구현하고 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 4:** `feat: add match lifecycle and records`로 커밋한다.

### Task 4: RLS, 공개 view, 월요일 실행

**Files:** Create `supabase/migrations/0004_access.sql`, `supabase/migrations/0005_cron.sql`, `tests/db/access.test.ts`

**Interfaces — Produces:**
- `public_matches(id,week_start,status,starts_at,ends_at,opponent_name,venue_name,venue_address,memo,revision,our_score,their_score,headcount,guest_count)`
- `public_quarters(match_id,number,our_score,their_score)`, `public_lineup(match_id,name)`
- `headcount`는 confirmed에서 배정 인원, playing/finished에서 실제 인원이며 용병을 포함한다. 그 외 상태는 `null`. quarters와 lineup은 playing/finished만 나온다.

모든 테이블에 RLS를 켜고 직접 쓰기 정책을 두지 않는다. 활성 회원은 outbox를 뺀 테이블을 읽는다. 가입 대기 회원은 본인 `members` 행만 읽는다. 함수의 `public`, `anon` 실행 권한을 회수하고 필요한 RPC만 `authenticated`에 준다. `seat_assignments`는 회원인지 검사한다. `create_week_match`, `bootstrap_member`는 `authenticated`에 주지 않는다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다.

| 주체 | 확인 |
|---|---|
| 비로그인 | 세 view 조회 가능, 모든 테이블 조회와 RPC 거절 |
| 가입 대기, 비활성 | votes/change_log 0행 또는 거절, 쓰기 RPC `42501` |
| 회원 | votes/change_log 조회, 직접 update/insert 거절, 다른 회원의 점수 수정 가능 |
| 회원 | `bootstrap_member`, `create_week_match`, outbox 거절 |
| view | confirmed의 lineup 0행, playing에서 absent 제외, 용병 이름 없음 |
| 함수 목록 | `pg_proc`에서 anon이 실행할 수 있는 public 함수 0개 |

- [ ] **Step 2:** `pnpm test tests/db/access.test.ts` → FAIL 확인 후 구현, PASS 확인.
- [ ] **Step 3:** `0005_cron.sql`에 `cron.schedule('open-weekly-vote','0 2 * * 1', …)`을 쓴다. 명령은 Asia/Seoul의 이번 주 월요일로 `create_week_match`를 호출한다. 실제 실행은 Task 9의 로컬 Supabase에서 확인한다.
- [ ] **Step 4:** `feat: protect records and schedule weekly vote`로 커밋한다.

### Task 5: 시간, 승패, 글 문구

**Files:** Create `src/lib/time.ts`, `src/lib/match.ts`, `src/lib/messages.ts`, `src/lib/notify.ts`, 같은 이름의 `*.test.ts`

**Interfaces — Produces:**
- `type PublicMatch`: `public_matches` 컬럼을 camelCase로 바꾼 타입. `type Quarter = { number:number; ourScore:number; theirScore:number }`
- `kstRange(date:string,start:string,end:string): {startsAt:string; endsAt:string}`, `formatKst(startsAt:string,endsAt:string): string`
- `outcome(our:number,their:number): '승'|'무'|'패'`
- `type Kind = 'vote_open'|'match_confirmed'|'match_result'`, `kindFor(status): Kind|null`
- `messageFor(kind:Kind,match:PublicMatch,quarters:Quarter[],url:string): {title:string; body:string; url:string}`
- `ogText(match:PublicMatch): {title:string; description:string}`
- `shareUrl(origin:string,match:PublicMatch): string` → `/matches/{id}?v={revision}`
- `sendToKakaoBot(message): Promise<void>`: 본문 없이 `Not implemented`를 던진다.

- [ ] **Step 1:** 실패하는 테스트를 쓴다.

```ts
expect(kstRange('2026-12-06', '18:00', '20:00')).toEqual({ startsAt: '2026-12-06T09:00:00.000Z', endsAt: '2026-12-06T11:00:00.000Z' });
expect(kstRange('2026-12-06', '22:00', '00:30').endsAt).toBe('2026-12-06T15:30:00.000Z');
expect(formatKst('2026-12-06T09:00:00Z', '2026-12-06T11:00:00Z')).toBe('12/6(일) 18:00–20:00');
expect(ogText(confirmed)).toEqual({ title: 'happyfs vs 상대팀', description: '12/6(일) 18:00–20:00 · 풋살파크 2구장 · 서울시 주소' });
expect(ogText(finished).title).toBe('happyfs 9:7 상대팀');
expect(messageFor('match_result', finished, quarters, url).body).toContain('1Q 2:1 / 2Q 3:3 / 3Q 4:3');
expect(outcome(1, 1)).toBe('무');
```

- [ ] **Step 2:** `pnpm test src/lib` → FAIL 확인 후 구현, PASS 확인.
- [ ] **Step 3:** `feat: add match messages`로 커밋한다.

### Task 6: 카카오 로그인과 가입 승인

**Files:** Create `src/lib/safe-next.ts`, `src/lib/safe-next.test.ts`, `src/lib/supabase/*`, `src/proxy.ts`, `src/server/{queries,actions}.ts`, `src/app/{login,join,members}/page.tsx`, `src/app/auth/callback/route.ts`

**Interfaces — Consumes:** Task 2 회원 RPC. **Produces:**
- `safeNext(value:string|null): string`
- `getViewer(): Promise<{userId:string|null; member:{id:string;name:string;status:string}|null}>`. `getUser()`로 서버에서 검증한다.
- `type ActionResult = {ok:true} | {ok:false; message:string; conflict?:boolean}`, `callRpc(name:string,args:object): Promise<ActionResult>`
- 환경 변수: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_KAKAO_JS_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `BOOTSTRAP_CODE`, `CRON_SECRET`

- [ ] **Step 1:** 실패하는 테스트를 쓴다: `safeNext('/matches/1?v=2')`는 그대로, `'https://evil.test'`, `'//evil.test'`, `'/\\evil.test'`, `null`은 `/`.
- [ ] **Step 2:** `pnpm test src/lib/safe-next.test.ts` → FAIL 확인 후 구현, PASS 확인.
- [ ] **Step 3:** 로그인, callback, 이름 입력, 초기 코드 승인, 회원 승인·이름 수정·비활성을 구현한다. 초기 코드는 서버에서 `timingSafeEqual`로 비교한다. `PT409`는 `conflict:true`로 바꾼다.
- [ ] **Step 4:** 카카오 키가 있으면 실제 로그인으로 이메일 동의 없이 세션이 생기는지 확인한다. 키가 없으면 미확인으로 남기고 계속한다. 실패하면 설계의 순서대로 비즈 앱 전환을 사용자에게 요청한다.
- [ ] **Step 5:** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`가 통과하면 `feat: add Kakao sign-in and member approval`로 커밋한다.

### Task 7: 경기 화면과 설정

**Files:** Create `src/app/page.tsx`, `src/app/matches/[id]/page.tsx`, `src/app/settings/page.tsx`, `src/components/match/{vote-panel,match-form,attendance-panel,scoreboard,result-panel,history-panel}.tsx`, `src/components/confirm-button.tsx`, `tests/components/match.test.tsx`; Modify `src/server/{queries,actions}.ts`

**Interfaces — Consumes:** Task 3 RPC, Task 4 view, Task 5 시간·승패, Task 6 `getViewer`, `callRpc`.

구현 전에 `frontend-ui-engineering` skill을 읽는다. 390px 폭을 먼저 맞추고 누르는 영역은 44px 이상으로 한다. 비회원은 공개 view만 읽는 서버 query를 쓴다. 회원 화면은 상태별로 다음을 보여 준다.

- voting: 참석/불참/늦참, 확정·대기·불참·무응답 명단, 용병, 정원, 매칭 입력, 취소
- confirmed: 매칭 정보와 수정, 인원, 경기 시작, 확정 취소, 경기 취소
- playing: 회원 전원의 투표와 실제 참석, 용병, 쿼터 점수, 종료, 시작 취소, 경기 취소
- finished: 결과와 수정, 종료 취소
- cancelled: 복구
- 모든 상태: 변경 이력. 주소가 있으면 `https://map.kakao.com/link/search/{encodeURIComponent(주소)}` 링크

- [ ] **Step 1:** 실패하는 component 테스트를 쓴다: 투표 버튼 세 개와 현재 선택의 `aria-pressed`; 점수 0에서 − 버튼 disabled; conflict 응답 후 `다른 회원이 먼저 수정했어요` 표시와 최신 점수 조회; 되돌리기는 확인 전 RPC 미호출; 비회원 화면에 쓰기 버튼 0개.
- [ ] **Step 2:** `pnpm test tests/components` → FAIL 확인 후 구현, PASS 확인.
- [ ] **Step 3:** 홈에는 이번 주 경기, 상태별 할 일 하나, 지난 경기를 보여 준다. 이번 주 경기가 없으면 회원에게 `ensure_this_week_match` 버튼을 보여 준다. 설정 화면을 구현한다.
- [ ] **Step 4:** 전체 test/typecheck/lint/build가 통과하면 `feat: add match screens`로 커밋한다.

### Task 8: OG와 카카오톡 공유

**Files:** Create `src/app/matches/[id]/opengraph-image.tsx`, `src/assets/fonts/*`(배포 라이선스 포함), `src/components/share-button.tsx`, `tests/components/share.test.tsx`, `tests/og.test.ts`; Modify `src/app/matches/[id]/page.tsx`, `src/server/actions.ts`

**Interfaces — Consumes:** Task 5 `ogText`, `messageFor`, `shareUrl`, `sendToKakaoBot`.

- [ ] **Step 1:** 실패하는 테스트를 쓴다: metadata의 title/description이 `ogText`와 같음; 없는 경기는 404; 이미지 응답이 PNG 1200×630; SDK가 있으면 `Kakao.Share.sendDefault` 한 번; SDK가 없으면 글과 URL을 clipboard에 복사; 공유 URL은 `?v=revision`; cancelled에는 공유 버튼이 없음.
- [ ] **Step 2:** 해당 테스트 FAIL 확인 후 구현, PASS 확인. Kakao SDK는 버전과 SRI를 고정한다. 글꼴은 PNG에 한글이 나오는 ttf/otf/woff를 쓴다. OG 이미지 URL에도 revision을 넣는다.
- [ ] **Step 3:** 확정과 종료 action이 성공한 위치에 아래 주석을 넣는다.

```ts
// 카카오톡 봇 연동 위치. 사내용 봇을 연결할 때 outbox의 pending 기록을 확인하고 켠다.
// await sendToKakaoBot(message);
```

월요일 실행에는 Next.js action이 없으므로 `0005_cron.sql`의 `create_week_match` 호출 아래에 봇 연결 위치를 SQL 주석으로 남긴다.
- [ ] **Step 4:** 긴 상대 이름(30자)과 긴 주소로 만든 PNG를 열어 글자가 잘리거나 네모로 나오지 않는지 눈으로 확인한다.
- [ ] **Step 5:** 전체 test/typecheck/lint/build가 통과하면 `feat: add previews and Kakao sharing`으로 커밋한다.

### Task 9: 운영 기능과 전체 흐름 확인

**Files:** Create `src/app/api/keepalive/route.ts`, `tests/keepalive.test.ts`, `vercel.json`, `scripts/backup.sh`, `README.md`, `tests/e2e/match-flow.spec.ts`, `playwright.config.ts`, `supabase/config.toml`, `supabase/seed.sql`

- [ ] **Step 1:** 실패하는 keepalive 테스트를 쓴다: 잘못된 Bearer와 빈 `CRON_SECRET`은 401이고 DB를 호출하지 않음; 올바르면 `public_matches` 한 행을 조회하고 200.
- [ ] **Step 2:** 구현하고 PASS를 확인한다. `vercel.json`에서 하루 한 번(`0 0 * * *`) 실행한다.
- [ ] **Step 3:** `scripts/backup.sh`는 `SUPABASE_DB_URL`과 출력 폴더를 받아 `pg_dump -Fc`를 실행한다. 저장소 안의 출력 폴더는 거절한다. 주 1회 실행과 복원 방법을 README에 쓴다.
- [ ] **Step 4:** 로컬 Supabase에서 migration과 `cron.job` 등록을 확인한다. seed에는 가상 이름만 쓴다. E2E 로그인은 로컬에서만 켜진 email/password 사용자로 세션을 만들며 앱에 시험용 로그인 경로를 넣지 않는다.
- [ ] **Step 5:** E2E를 쓴다: 회원 A 참석, B 불참, C 늦참 → 매칭 저장 → 투표 닫힘 → 시작 → B를 참석으로 변경 → 1Q 2:1 → 종료 → 비로그인 화면에 승과 B 이름이 있고 투표 명단이 없음 → DB에 B의 투표 absent, 실제 present.
- [ ] **Step 6:** `pnpm e2e` PASS. 390px와 1280px 화면을 캡처해 눈으로 확인한다.
- [ ] **Step 7:** README에 카카오 앱, Supabase, Vercel 설정 순서와 키 위치, 첫 회원 승인, 봇 연결 위치, 저장소 공개 전 커밋 이력의 비밀값 검사를 쓴다.
- [ ] **Step 8:** 전체 test/typecheck/lint/build/e2e 결과를 확인하고 `feat: add operations and end-to-end coverage`로 커밋한다.

## 사용자가 직접 할 일

1. Supabase 프로젝트 생성, migration 적용에 쓸 접속 정보 준비
2. 카카오 앱 생성, 로그인 redirect URI와 배포 도메인 등록
3. Vercel 프로젝트 연결과 환경 변수 입력
4. 실제 카카오톡에서 로그인, 공유, 미리보기 확인
5. 저장소 공개

1~3번이 없어도 Task 1~9를 로컬에서 진행한다. 4번과 실제 배포는 그 뒤에 확인한다.
