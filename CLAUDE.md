# Design-to-Code 파이프라인 프로젝트

이 워크스페이스는 **시나리오 → BPMN → Figma → Code** 자동화 파이프라인의 개발 공간입니다.

## 핵심 원칙

- **시나리오 Repo가 SSoT (Single Source of Truth)** — 모든 변경은 시나리오에서 시작
- **양방향 PR 동기화** — 시나리오 ↔ Figma ↔ 코드 간 변경 시 PR로 전파
- **모든 외부 설정은 환경변수** — 하드코딩 금지, `.env` + `source .env` 패턴 사용
- **MCP 기반 인증** — 로컬 Claude Code에서는 GitHub/Figma MCP로 토큰 불필요, App에서는 OAuth

## 디렉토리 구조

```
hackathon/
│
├── CLAUDE.md                     ← 이 파일 (전체 컨텍스트)
│
├── design-to-code/               ← ★ 메인: 재사용 가능한 도구 모음
│   ├── README.md                 ← 도구 상세 문서
│   ├── cli/dtc                   ← CLI 도구 (bash, 실행 가능)
│   ├── skill/SKILL.md            ← Cowork 스킬
│   ├── app/                      ← 데스크탑 관리 앱 (Tauri + Next.js)
│   │   ├── src/app/              ← 페이지 (대시보드, 생성폼, 상세)
│   │   ├── src/lib/              ← 핵심 로직 (templates, github, figma, store)
│   │   └── src-tauri/            ← Tauri 네이티브 레이어
│   ├── templates/                ← 순수 템플릿 ({{플레이스홀더}})
│   │   ├── scenario-repo/        ← 시나리오 Repo 템플릿
│   │   ├── dev-repo/             ← 개발 Repo 템플릿
│   │   └── demo-repo/            ← Demo Repo 템플릿
│   └── examples/todo-app/        ← TODO App 예시 (채워진 템플릿)
│
├── scenario-repo/                ← TODO App 실제 작업 프로젝트 (SSoT)
│   ├── CLAUDE.md                 ← 이 repo 전용 Claude 컨텍스트
│   ├── scenarios/                ← auth.md, todo-crud.md, todo-manage.md
│   ├── bpmn/                     ← auth.bpmn, todo-crud.bpmn, todo-manage.bpmn
│   ├── scripts/                  ← 자동화 스크립트
│   └── .github/workflows/        ← CI/CD
│
├── dev-repo-template/            ← 개발 Repo 템플릿 (초기 버전)
└── demo-repo-template/           ← Demo Repo 템플릿 (초기 버전)
```

## 파이프라인 흐름

```
1. 기획자: scenarios/*.md 작성
2. Claude Code: 시나리오 → bpmn/*.bpmn 자동 생성 (dtc bpmn {기능명})
3. Figma MCP: 프로젝트 생성 시 Figma 파일 자동 생성 → FIGMA_FILE_KEY 자동 세팅
4. 디자이너: BPMN + 시나리오 기반 → Figma 업데이트
5. Figma에서 /approved {VERSION} 댓글 → App 알림 (또는 Slack)
6. 개발자: Figma + BPMN + 시나리오 → 코드 생성 PR
7. 수정 발생 시 → 역방향 PR로 시나리오에 반영
```

## 프로젝트 타입

| 타입 | Figma 사용 | 개발 트리거 |
|------|-----------|------------|
| fullstack | O | Figma `/approved` 댓글 |
| frontend-only | O | Figma `/approved` 댓글 |
| backend-only | X | 시나리오 PR merge |

## 도구 사용법

### CLI

```bash
export PATH="$PATH:$(pwd)/design-to-code/cli"
dtc init                    # 새 프로젝트 (인터랙티브)
dtc init --minimal          # 최소 설정
dtc init --full             # 전체 설정
dtc bpmn {기능명}           # 시나리오 → BPMN
dtc status                  # 프로젝트 상태
```

### App (데스크탑)

```bash
cd design-to-code/app
npm install && npm run tauri dev  # → 데스크탑 앱 실행
```

기능: 대시보드, 프로젝트 생성/상세, 파이프라인 상태 관리, GitHub/Figma 연동 (OAuth)
인증: GitHub OAuth로 시작 → Figma OAuth 연결 (선택)

### BPMN 규칙

- BPMN 2.0 표준, bpmn.io 호환
- Swim Lanes: 사용자, Frontend, Backend, (외부시스템)
- XOR 게이트웨이: 조건 분기, AND 게이트웨이: 병렬 처리
- 시나리오의 에러 핸들링 → BPMN 에러 경로로 매핑

### 템플릿 플레이스홀더

- `{{PROJECT_NAME}}` → 프로젝트 이름
- `{{PROJECT_TYPE}}` → fullstack / frontend-only / backend-only
- `{{PROJECT_DESCRIPTION}}` → 프로젝트 설명
- `{{PROJECT_SLUG}}` → 폴더명 (소문자, 하이픈 구분)

## Figma 자동 생성 (MCP 연동)

프로젝트 생성 시 Figma 파일을 자동으로 생성하고 `FIGMA_FILE_KEY`를 `.env`에 세팅합니다.
Figma MCP 서버가 연결되어 있으면 수동으로 Figma 파일을 만들 필요 없이 자동 처리됩니다.

동작 방식:
1. `create_new_file` MCP 도구로 Figma 디자인 파일 자동 생성
2. 반환된 `file_key` (예: `txp1bQOBbgk0iJ1gejokDO`)를 `.env`의 `FIGMA_FILE_KEY`에 자동 저장
3. Figma URL도 프로젝트 메타데이터에 기록

필요 조건:
- Figma MCP 서버 연결 (`figma4@parametacorp.com` / Parameta 팀)
- planKey: `team::1475764062852978134` (Parameta Pro 플랜)

프로젝트 타입이 `backend-only`인 경우 Figma 파일 생성을 건너뜁니다.

## Figma 인증 방침

- **Figma MCP 서버가 인증을 처리** — `FIGMA_TOKEN` 별도 불필요
- Figma 파일 생성, 스크린샷, 디자인 컨텍스트 조회 등 모든 Figma 작업은 MCP를 통해 수행
- CI(GitHub Actions)에서도 `FIGMA_TOKEN` 불필요 — PR Preview의 Figma 버전 링크는 개발자가 PR 본문에 직접 명시하거나, Claude Code가 PR 생성 시 자동으로 포함
- `extract-figma-links.js` CI 스크립트는 `FIGMA_TOKEN` 미설정 시 건너뜀 (정상 동작)

## 환경변수

| 변수 | 설명 |
|------|------|
| `FIGMA_FILE_KEY` | Figma 파일 키 — 프로젝트 생성 시 MCP로 자동 생성됨 |
| `FIGMA_PLAN_KEY` | Figma 팀/조직 키 (MCP 자동 생성 시 필요) |
| `GITHUB_OWNER` | GitHub 계정 (Organization 또는 개인) |
| `DEV_REPO_NAME` | 개발 Repo 이름 |
| `DEMO_REPO_NAME` | Demo Repo 이름 |
| `SLACK_CHANNEL_ID` | (선택) Slack 채널 ID — App 알림 사용 시 불필요 |
| `SLACK_WEBHOOK_URL` | (선택) Slack Webhook URL — App 알림 사용 시 불필요 |

## 인증 방식

| 환경 | GitHub | Figma |
|------|--------|-------|
| 로컬 Claude Code | GitHub MCP (`gh auth login`) | Figma MCP |
| App (데스크탑) | gh CLI 인증 연동 | Figma Personal Access Token |
| CI (GitHub Actions) | `GITHUB_TOKEN` (기본 제공) | 불필요 |

- **GitHub 토큰(GH_PAT) 불필요** — `gh auth login` + GitHub MCP로 모든 작업 가능
- **Figma 토큰** — 댓글/승인 상태 조회 시에만 필요 (App에서 입력)
  - 발급: Figma → Settings → Security → Personal access tokens → Generate new token
  - 필요 권한: User data (Read), File content (Read), File comments (Read/Write), File versions (Read)
- CI에서 PR 코멘트는 GitHub Actions 기본 제공 `GITHUB_TOKEN`을 사용

## 현재 진행 상태

- [x] 시나리오 작성 (auth, todo-crud, todo-manage)
- [x] BPMN 생성 (3개 완료, 검증 통과)
- [x] 재사용 도구 (CLI + Cowork Skill + GitHub Template)
- [x] Web 앱 프로토타입 (Next.js — 대시보드, 생성폼, 상세) → App으로 전환
- [x] GitHub 실제 배포 (kwon528/todo-app-scenarios push 완료)
- [x] Figma MCP 연동 확인 (create_new_file 테스트 성공)
- [x] GitHub MCP 연동 확인 (gh mcp 설치, 토큰 없이 repo 조회 성공)
- [x] Figma 디자인 작업 (TODO App 9개 화면 완료)
- [ ] App 개발 (Tauri — 대시보드, GitHub/Figma OAuth, 파이프라인 상태)
- [ ] TODO App E2E 테스트 (Figma → 코드 생성)
- [ ] CI 정리 (GH_PAT → GITHUB_TOKEN 전환)

## 작업 시 주의사항

- 새 파일 작성 시 기존 디렉토리 구조와 네이밍 컨벤션을 따를 것
- design-to-code/templates/ 는 순수 템플릿 — 실제 값 대신 `{{플레이스홀더}}` 사용
- design-to-code/examples/ 는 채워진 예시 — 실제 값이 들어가 있음
- scenario-repo/ 는 TODO App 실제 작업 프로젝트
- App 수정 시 `npx tsc --noEmit`으로 타입 체크
