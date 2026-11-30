# 요일별 투표 구현 계획

**목표:** 월요일 11:00에 그 주 월~목 요일별 투표를 열고, 관리자가 매칭 요일과 정보를 저장할 때 투표를 닫는다.

**설계:** [happyfs 경기 기록 웹 설계](../specs/2026-11-29-happyfs-match-web-design.md)의 전체 흐름, 투표와 실제 참석, 일정 자동 생성.

## 1. DB (`supabase/migrations/0007_weekday_vote.sql`)

- `votes.day`(1=월 … 4=목), 기본키 `(match_id, member_id, day)`. `vote_history.day`.
- `matches.starts_at`, `ends_at`은 투표 중에 비어 있을 수 있다. voting, cancelled가 아니면 반드시 있다.
- `cast_vote(match, day, choice)`, `seat_assignments(match, day)`로 바꾼다. 용병은 모든 요일의 줄에 선다.
- `save_match_info`: 날짜가 그 주 월~목이어야 한다. 확정할 때 그 요일의 응답으로 명단을 만든다. 확정 뒤 요일은 바꿀 수 없다.
- `create_week_match`: 일시 없이 만든다. 매칭 없이 투표 중인 이전 주 경기는 취소한다.
- `settings.weekday`와 `update_settings(weekday, …)`를 없앤다.
- 기존 데이터: 투표 중인 경기의 일시와 응답을 지운다. 끝난 경기의 응답은 그 경기 요일로 옮긴다.

## 2. 서버와 화면

- `PublicMatch.startsAt`은 비어 있을 수 있다. 일시가 없으면 `11/30(월)~12/3(목)`으로 보여 준다.
- 투표 패널은 요일 4줄. 요일마다 내 응답, 확정 인원, 명단.
- 매칭 입력은 날짜 대신 월~목 중 하나를 고른다.
- 설정에서 요일을 뺀다.

## 3. 검증

- DB 테스트: 요일별 응답과 정원, 확정 요일의 명단, 다른 요일 거절, 이전 주 자동 취소, 기존 데이터 이전.
- E2E: 요일별 투표 → 요일 고르고 확정 → 경기 진행.
- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `E2E_CHANNEL=chrome pnpm e2e`.
