# happyfs 디자인 시스템

로고의 노랑 `#f3e828`과 검정 `#070303`에서 시작한다. 로고처럼 노란 면을 검은 선으로 두른다. `/design`에서 모든 컴포넌트를 볼 수 있다.

## 파일

- `src/design/tokens.css`: 색, 글꼴, 모서리
- `src/design/components.css`: 상태가 있는 컴포넌트(버튼, 선택, 입력)의 모양
- `src/components/ui`: React 컴포넌트. `@/components/ui`에서 가져온다
- `src/assets/brand/logo.png`, `public/logo.webp`, `src/app/icon.png`, `src/app/apple-icon.png`: 원본에서 흰 배경을 지우고 줄인 로고

## 규칙

- 노랑은 배경에만 쓴다. 노란 글자는 검정 위에서만 쓴다.
- `primary` 버튼은 한 화면에서 지금 해야 할 행동에만 쓴다.
- 선택, 비활성, 경기 상태는 색과 함께 글자나 선으로도 구분한다.
- 누르는 영역은 44px 이상으로 한다.
- 카카오 로그인 버튼만 카카오가 정한 색(`#fee500`)을 쓴다.
- 밝은 화면 하나만 제공한다.

## 컴포넌트

| 이름 | 쓰는 곳 |
|---|---|
| `Button`, `ButtonLink` | `primary`, `plain`, `solid`(공유), `danger`, `quiet`(목록 안), `kakao`(로그인) |
| `ChoiceGroup` | 참석 투표, 실제 참석 |
| `Stepper` | 쿼터별 점수 |
| `ScoreDisplay` | 경기 점수판 |
| `Badge` | 경기 상태 |
| `Field` | 이름과 도움말이 연결된 입력 |
| `Notice` | 저장하지 못한 이유 |
| `NameList` | 확정, 대기, 불참, 무응답 명단 |
| `PageTitle`, `Section`, `Logo` | 화면 구성 |

글자와 배경의 대비, 로고 파일 크기, 글꼴 전송량은 테스트로 확인한다.
