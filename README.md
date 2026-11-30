# happyfs

풋살 동호회 happyfs의 참석 투표와 경기 기록 웹.

월요일 11:00 그 주 월~목 투표 열림 → 요일마다 참석·늦참·불참 투표 → 매칭 요일과 정보 입력(투표 마감) → 경기 시작과 인원 조정 → 쿼터별 점수 → 경기 종료

매칭 없이 다음 주 투표가 열리면 지난 투표는 취소된다. 관리자가 경기 복구로 되돌릴 수 있다.

설계는 [docs/superpowers/specs](docs/superpowers/specs), 구현 계획은 [docs/superpowers/plans](docs/superpowers/plans)에 있다.

## 개발

Node 22.21.1, pnpm 10.33.2를 쓴다.

```bash
pnpm install
```

`.env.example`을 `.env.local`로 복사해 값을 채운다.

| 명령 | 확인하는 것 |
|---|---|
| `pnpm test` | DB 함수와 RLS(PGlite), 문구, 화면 부품, OG 이미지 |
| `pnpm e2e` | 투표부터 결과까지 전체 흐름. Chromium이 없으면 `E2E_CHANNEL=chrome pnpm e2e` |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | 타입, 코드 규칙, 빌드 |

E2E는 실제 migration을 올린 PGlite 앞에 Supabase API를 흉내 낸 서버를 두고 실행한다. 실제 Supabase Auth, PostgREST, pg_cron은 시험하지 않는다.

## 배포

### 1. Supabase

1. 프로젝트를 만들고 `pnpm exec supabase login`, `pnpm exec supabase link`, `pnpm exec supabase db push --remote`로 migration을 적용한다.
2. SQL Editor에서 `select jobname, schedule from cron.job;`을 실행해 `open-weekly-vote`와 `0 2 * * 1`을 확인한다.
3. Project Settings의 API 화면에서 URL과 anon key를 확인한다. service_role key는 쓰지 않는다.

### 2. 카카오 앱

1. [카카오 개발자 사이트](https://developers.kakao.com)에서 앱을 만든다.
2. 카카오 로그인과 **OpenID Connect**를 켜고 앱 → 플랫폼 키 → REST API 키의 Redirect URI에 `https://<프로젝트 ref>.supabase.co/auth/v1/callback`을 등록한다.
3. 동의항목은 켜지 않는다. 앱은 닉네임, 이메일, 프로필 사진을 쓰지 않는다.
4. 카카오맵 → 사용 설정을 켠다. 구장 검색(로컬 API)에 필요하다.
5. JavaScript 키의 SDK 도메인과 카카오톡 공유에 쓸 웹 도메인에 배포 주소를 등록한다.
6. Supabase의 Authentication → Sign In / Providers → **Custom Providers** → New Provider에 아래 값을 넣는다. 목록에 있는 기본 Kakao는 꺼 둔다.

   | 항목 | 값 |
   |---|---|
   | Provider Identifier | `kakao` (`custom:`은 이미 적혀 있다) |
   | Display Name | `Kakao` |
   | Configuration Method | Auto-discovery |
   | Issuer URL | `https://kauth.kakao.com` |
   | Discovery URL | 비워 둔다 |
   | Client ID, Client Secret | 카카오 REST API 키와 Client Secret |
   | Scopes | `openid` |
   | Allow users without email | 켬 |

7. Supabase의 Sign In / Providers에서 **Email**을 끈다. 켜 두면 카카오 없이 만든 계정도 승인 없이 뷰어가 된다.
8. Supabase의 URL Configuration에 Site URL과 `<배포 주소>/auth/callback`을 등록한다.

기본 Kakao Provider는 `account_email`과 `profile_image`를 항상 요청해서 쓰지 않는다. 로그인에서 KOE205 오류가 나면 카카오 로그인 화면 주소의 `scope` 값을 보고 Custom Provider의 Scopes를 확인한다.

구장 검색 결과 중 **장소 ID만** 저장한다. 이름과 주소는 회원이 직접 적은 값이다. 로컬 API 결과의 저장 범위가 바뀌었는지 카카오 정책을 확인하고 쓴다.

### 3. Vercel

저장소를 연결하고 환경 변수를 넣는다.

| 이름 | 값 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 값 |
| `NEXT_PUBLIC_SITE_URL` | 배포 주소 |
| `NEXT_PUBLIC_KAKAO_JS_KEY` | 카카오 JavaScript 키 |
| `KAKAO_REST_API_KEY` | 카카오 REST API 키 (서버 전용, 구장 검색) |
| `CRON_SECRET` | cron 요청에 쓸 긴 임의 문자열 |
| `KAKAO_BOT_TOKEN` | 카카오톡 봇 인증 토큰 (서버 전용, Secret) |
| `KAKAO_BOT_GROUP_KEY` | 알림을 받을 채팅방의 `botGroupKey` |

`vercel.json`의 cron이 하루 한 번 `/api/keepalive`를, 월요일 11시(KST)에 `/api/vote-open`을 부른다. Hobby 요금제의 cron은 정한 시각부터 1시간 안 어느 때에 실행된다.

### 배포 전 확인

로컬에서는 실제 Supabase를 시험하지 못했다. 공개하기 전에 확인한다.

- 카카오 로그인과 로그아웃
- 로그인하지 않은 브라우저에서 경기와 점수가 보이고 투표 명단이 보이지 않는 것
- anon key로 `members`, `votes` 테이블을 조회하면 거절되는 것
- 두 기기에서 매칭 확정과 종료를 동시에 눌러도 한 번만 처리되는 것
- `select * from cron.job;`에 월요일 예약이 있는 것
- 카카오톡 공유와 채팅방 미리보기

### 4. 첫 관리자

앱에는 첫 관리자를 만드는 화면이 없다. 본인이 카카오로 로그인해 이름을 적은 뒤 Supabase의 SQL Editor에서 한 번 실행한다.

```sql
update public.members set is_admin = true where id = (
  select id from public.members where name = '<내 이름>' and status = 'active'
);
```

같은 이름의 회원이 둘 이상이면 오류가 나고 아무도 바뀌지 않는다. 가입은 승인 없이 바로 되고 모두 뷰어로 시작한다. 이후에는 관리자가 회원 화면에서 다른 관리자를 지정하고 회원이 아닌 사람을 비활성으로 바꾼다.

설정 화면에서 기본 시작 시각과 정원을 실제 값으로 바꾼다.

## 카카오톡 봇 연결

봇으로 두 가지를 보낸다. 둘 다 `src/lib/notify.ts`의 `sendToKakaoBot`을 쓴다.

- **투표 시작**: 월요일 cron이 `/api/vote-open`을 부르면 이번 주 투표 중인 경기를 찾아 보낸다. 경기가 아직 없으면 3초 간격으로 세 번까지 다시 찾는다.
- **매칭 완료**: 관리자가 투표 중인 경기를 매칭 확정하면 응답을 돌려준 뒤 보낸다. 확정 뒤에 정보를 고칠 때는 보내지 않고, 확정을 취소했다가 다시 확정하면 다시 보낸다. 발송에 실패해도 확정은 그대로 두고 로그만 남긴다.

1. [카카오 개발자 사이트](https://developers.kakao.com)의 앱 → 카카오톡 봇에서 봇을 만들고 인증 토큰을 `KAKAO_BOT_TOKEN`에 넣는다.
2. 알림을 받을 채팅방에 봇을 초대한다.
3. 방 키를 얻는다. 봇은 자기를 멘션한 메시지만 받으므로 그 방에서 `@봇이름`으로 한 줄 보내고, 게이트웨이(`wss://bot-gateway.kakao.com/gateway`)나 웹훅으로 받은 `MESSAGE_CREATE`의 `botGroupKey`(`bg2_`로 시작)를 `KAKAO_BOT_GROUP_KEY`에 넣는다. 카카오톡 앱의 채팅방 번호와는 다른 값이고 봇마다 다르다.

보낸 기록은 남기지 않는다. 서버는 anon 키만 써서 `outbox`에 쓸 수 없으므로 `outbox`의 기록은 `pending`으로 남는다. cron이 두 번 실행되면 두 번 보낸다.

경기 결과는 아직 봇으로 보내지 않는다. 붙일 위치는 `src/server/actions.ts`의 `finishMatch`에 주석으로 남겨 두었다.

### 봇 투표

회원은 단체방에서 `@봇이름 투표 화 목`(참석할 요일), `@봇이름 투표 불참`으로 투표한다. 화·수·목만 받고 다시 보내면 앞의 투표를 덮어쓴다. 봇은 답장하지 않고 형식이 틀린 글은 무시한다. 월요일 13·14·15시(KST)에 Supabase 예약 작업이 `/api/vote-remind`를 불러 투표하지 않은 회원만 멘션한다.

1. 카카오 개발자 사이트의 봇 설정에서 웹훅 주소를 `https://<배포 주소>/api/kakao-bot`로 등록하고 커스텀 헤더 `x-happyfs-secret`에 임의의 긴 값을 넣는다. 같은 값을 `KAKAO_BOT_WEBHOOK_SECRET`에 넣는다. 웹훅을 등록하면 게이트웨이로는 이벤트를 받을 수 없다.
2. 임의의 긴 값을 `BOT_DB_SECRET`에 넣고 SQL Editor에서 같은 값을 등록한다. 봇이 부르는 DB 함수는 이 값이 맞을 때만 동작한다.

   ```sql
   insert into public.bot_config(secret_sha256)
   values (encode(sha256(convert_to('<BOT_DB_SECRET>', 'UTF8')), 'hex'))
   on conflict (id) do update set secret_sha256 = excluded.secret_sha256;
   ```

3. 단체방에 보이는 봇 이름을 `KAKAO_BOT_NAME`에 넣는다. 안내 문구의 `@봇이름`에 쓴다.
4. 회원은 웹의 설정 화면에서 연결 코드를 받아 단체방에 `@봇이름 연결 123456`을 보낸다. 연결하지 않은 회원의 투표는 저장되지 않고, 알림에서는 멘션 대신 이름만 적힌다.

5. Vercel 무료 플랜은 하루에 한 번보다 자주 도는 cron이 있으면 배포를 거절하므로 미투표자 알림은 Supabase에서 예약한다. Database → Extensions에서 `pg_cron`과 `pg_net`을 켜고 SQL Editor에서 한 번 실행한다. 비밀값이 들어가므로 migration에 넣지 않는다.

   ```sql
   select cron.schedule('vote-remind', '0 4-6 * * 1', $$
     select net.http_get(
       url := 'https://<배포 주소>/api/vote-remind',
       headers := jsonb_build_object('authorization', 'Bearer <CRON_SECRET>')
     )
   $$);
   ```

## 백업

무료 프로젝트는 자동 백업을 기대하지 않고 주 1회 직접 받는다. `pg_dump`(서버와 같은 주 버전 이상)가 필요하다.

```bash
SUPABASE_DB_URL='<접속 문자열>' scripts/backup.sh ~/Backups
```

**복원은 아직 시험하지 않았다.** 새 Supabase 프로젝트에는 `auth` schema가 이미 있고 월요일 예약(`cron` schema)은 백업에 들어 있지 않으므로 `pg_restore`만으로는 끝나지 않는다. 기록을 쌓기 전에 빈 프로젝트에서 다음 순서를 시험하고 맞는 명령을 여기에 적는다.

1. `pnpm exec supabase db push --remote`로 schema와 월요일 예약을 만든다.
2. 새 프로젝트의 `settings` 기본 행을 지운 뒤 `auth.users`, `auth.identities`, `public` 순서로 데이터만 복원한다.
3. 로그인, 지난 경기, `select * from cron.job;`을 확인한다.

백업에는 회원 이름과 로그인 정보가 들어 있으므로 저장소에 올리지 않는다.

## 저장소를 공개하기 전

커밋 이력도 모두 공개된다. 키와 실제 회원 명단이 커밋된 적이 없는지 먼저 확인한다.

```bash
git log --all -p | grep -nE 'eyJ[A-Za-z0-9_-]{20,}|sb_secret_|service_role.{0,5}=.{10,}|postgresql://[^ ]+:[^ ]+@'
```

커밋 작성자의 이메일도 공개된다.
