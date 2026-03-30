# Design-to-Code 해커톤 발표 보고서

---

## 1. 프로젝트 개요

**프로젝트명:** Design-to-Code

**한 줄 설명:** 시나리오 기획부터 BPMN 프로세스 흐름, Figma 디자인, 코드 생성까지 전 과정을 AI로 자동화하는 파이프라인 도구

### 해결하려는 문제

소프트웨어 개발 파이프라인에서 기획, 디자인, 개발 단계는 각각의 도구와 포맷으로 관리되며, 단계 간 전환 시 정보 손실과 불일치가 빈번하게 발생한다.

- **기획 문서가 디자인에 정확히 반영되지 않는 문제**: 시나리오 md 문서의 흐름과 Figma 화면이 불일치
- **디자인 변경이 코드에 반영되지 않는 문제**: Figma 수정 후 개발자에게 전달이 누락되거나 지연
- **역방향 동기화 부재**: 코드에서 발생한 변경이 원본 기획 문서에 반영되지 않음
- **반복적인 수작업**: 시나리오 작성, BPMN 다이어그램 생성, 코드 스캐폴딩 등이 모두 수동
- **인증/토큰 관리의 번거로움**: GitHub PAT, Figma 토큰 등 각 서비스마다 별도 토큰 발급 및 관리 필요

### 목표

1. **시나리오를 SSoT(Single Source of Truth)로** 확립하여 모든 변경의 시작점을 단일화
2. **Claude Code AI를 활용**하여 시나리오 작성, BPMN 생성, 코드 생성 등 반복 작업을 자동화
3. **MCP(Model Context Protocol) 기반 인증**으로 토큰 관리 부담을 최소화
4. **양방향 PR 동기화**로 어느 단계에서든 변경 사항이 전체 파이프라인에 전파되도록 보장
5. **역할 기반 UX**를 제공하여 기획자, 디자이너, 개발자가 각자의 워크플로우에 집중할 수 있는 데스크탑 앱 구현

---

## 2. 핵심 아이디어

### 시나리오 -> BPMN -> Figma -> Code 자동화 파이프라인

```
┌──────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│          │     │          │     │          │     │          │
│ 시나리오  │────>│  BPMN    │────>│  Figma   │────>│   Code   │
│  (md)    │     │  (xml)   │     │ (디자인)  │     │  (PR)    │
│          │     │          │     │          │     │          │
└──────────┘     └──────────┘     └──────────┘     └──────────┘
   기획자           자동 생성        디자이너           개발자
                (Claude Code)    (Claude Code      (Claude Code
                                  + Figma MCP)      + GitHub)
```

각 단계가 Claude Code로 연결되어, 이전 단계의 산출물을 입력으로 받아 다음 단계의 산출물을 자동 생성한다. 기획자가 시나리오 md를 작성하면 Claude Code가 BPMN을 생성하고, Figma MCP를 통해 디자인 파일을 자동 생성하며, 최종적으로 코드 생성 PR까지 자동화한다.

### SSoT (Single Source of Truth) 개념

```
                    ┌─────────────────────┐
                    │   시나리오 Repo      │
                    │   (SSoT)            │
                    │                     │
                    │  scenarios/*.md     │
                    │  bpmn/*.bpmn        │
                    │  CLAUDE.md          │
                    │  figma-role-guide   │
                    └──────────┬──────────┘
                               │
              ┌────────────────┼────────────────┐
              │                │                │
              ▼                ▼                ▼
        ┌──────────┐    ┌──────────┐    ┌──────────┐
        │ Figma    │    │ 개발 Repo │    │ Demo Repo│
        │ 디자인    │    │ (코드)    │    │ (데모)   │
        └──────────┘    └──────────┘    └──────────┘
```

모든 변경은 시나리오 Repo에서 시작된다. Figma 디자인, 개발 코드, 데모 앱은 모두 시나리오 Repo를 참조하여 생성되며, 역방향 변경이 발생하면 PR을 통해 시나리오 Repo에 반영된다.

### 양방향 PR 동기화

```
시나리오 ──── 정방향 PR ───→ Figma/코드
시나리오 ←── 역방향 PR ──── Figma/코드
```

- **정방향**: 시나리오 변경 시 Figma 업데이트 + 코드 생성 PR 자동 생성
- **역방향**: 코드 수정이나 Figma 디자인 변경이 발생하면 시나리오 Repo에 반영하는 PR 생성
- 모든 변경 이력이 PR로 추적 가능

### 역할 기반 워크플로우

| 역할 | 주요 작업 | 도구 | 트리거 |
|------|----------|------|--------|
| 기획자 | 시나리오 작성, BPMN 생성 | App 기획 탭 + AI 패널 | 수동 |
| 디자이너 | BPMN 기반 Figma 디자인, 승인 | App 디자인 탭 + Figma MCP | 시나리오 변경 알림 |
| 개발자 | 코드 생성 PR, 역방향 PR | App 개발 탭 + GitHub MCP | Figma `/approved` 댓글 |

각 역할은 App의 전용 탭에서 작업하며, AI 패널의 프리셋 버튼이 역할에 맞게 자동으로 변경된다.

---

## 3. 시스템 아키텍처

### 전체 구조 다이어그램

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Design-to-Code 데스크탑 App                      │
│                     (Tauri v2 + Next.js)                            │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                    Next.js Frontend (UI)                      │  │
│  │                                                               │  │
│  │  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌───────┐ ┌───────┐  │  │
│  │  │ 기획 탭  │ │ 디자인 탭 │ │ 개발 탭  │ │대시보드│ │ 설정  │  │  │
│  │  │ Planning │ │ Design   │ │  Dev     │ │       │ │       │  │  │
│  │  └────┬────┘ └────┬─────┘ └────┬─────┘ └───┬───┘ └───┬───┘  │  │
│  │       │           │            │            │         │       │  │
│  │  ┌────┴───────────┴────────────┴────────────┴─────────┴───┐  │  │
│  │  │                 AI 작업 패널 (하단 고정)                  │  │  │
│  │  │  [프리셋 버튼] [자유 입력] [스트리밍 출력]                │  │  │
│  │  └───────────────────────┬────────────────────────────────┘  │  │
│  └──────────────────────────┼────────────────────────────────────┘  │
│                             │                                       │
│  ┌──────────────────────────┼────────────────────────────────────┐  │
│  │              Tauri Rust Backend (네이티브 레이어)               │  │
│  │                          │                                    │  │
│  │  ┌──────────────┐ ┌─────┴──────┐ ┌──────────────────────┐   │  │
│  │  │ create_      │ │ figma_     │ │ Tauri Plugins        │   │  │
│  │  │ project_     │ │ get_me /   │ │ - shell (gh, claude) │   │  │
│  │  │ files        │ │ check_     │ │ - dialog (네이티브)   │   │  │
│  │  │ (템플릿 복사) │ │ scopes     │ │ - http (Figma API)   │   │  │
│  │  └──────────────┘ └────────────┘ └──────────────────────┘   │  │
│  └───────────────────────────────────────────────────────────────┘  │
└────────────┬──────────────────┬──────────────────┬─────────────────┘
             │                  │                  │
             ▼                  ▼                  ▼
    ┌────────────────┐ ┌───────────────┐ ┌─────────────────┐
    │  Claude Code   │ │   gh CLI      │ │   Figma API     │
    │  CLI           │ │   (GitHub)    │ │   (reqwest)     │
    │  (stream-json) │ │               │ │                 │
    └────────┬───────┘ └───────┬───────┘ └────────┬────────┘
             │                 │                   │
             ▼                 ▼                   ▼
    ┌────────────────┐ ┌───────────────┐ ┌─────────────────┐
    │  로컬 파일     │ │  GitHub       │ │  Figma          │
    │  시나리오/BPMN  │ │  Repos        │ │  디자인 파일     │
    └────────────────┘ └───────────────┘ └─────────────────┘
```

### MCP 서버 연동 구조

```
┌──────────────────────────────────────────────────┐
│               Claude Code (로컬)                  │
│                                                  │
│  ┌─────────────────┐  ┌───────────────────────┐  │
│  │ Figma MCP       │  │ GitHub MCP            │  │
│  │ Server          │  │ Server                │  │
│  │                 │  │                       │  │
│  │ - create_file   │  │ - create_repository   │  │
│  │ - get_design    │  │ - create_pull_request │  │
│  │ - get_screenshot│  │ - push_files          │  │
│  │ - get_metadata  │  │ - get_file_contents   │  │
│  └────────┬────────┘  └───────────┬───────────┘  │
│           │                       │              │
└───────────┼───────────────────────┼──────────────┘
            │                       │
            ▼                       ▼
   ┌─────────────────┐    ┌─────────────────┐
   │ Figma           │    │ GitHub          │
   │ (OAuth via MCP) │    │ (gh auth login) │
   └─────────────────┘    └─────────────────┘
```

### 인증 방식

| 환경 | GitHub | Figma | 토큰 관리 |
|------|--------|-------|----------|
| 로컬 Claude Code | GitHub MCP (`gh auth login`) | Figma MCP (OAuth) | **토큰 불필요** |
| 데스크탑 App | gh CLI 인증 연동 (`gh auth token`) | Personal Access Token | GitHub: 자동, Figma: 수동 입력 |
| CI (GitHub Actions) | `GITHUB_TOKEN` (기본 제공) | 불필요 | 자동 |

핵심 설계 원칙은 **토큰 관리 최소화**이다.

- **GitHub**: `gh auth login`으로 한 번 인증하면 gh CLI와 GitHub MCP 모두 추가 토큰 없이 동작한다. App에서는 `gh auth token` 명령으로 기존 인증 토큰을 자동으로 가져온다.
- **Figma**: 로컬 Claude Code에서는 Figma MCP가 OAuth를 처리하므로 별도 토큰이 불필요하다. App에서는 댓글/승인 상태 조회를 위해 Personal Access Token을 입력하며, 필요 권한은 최소한으로 제한한다.
- **CI**: GitHub Actions의 기본 제공 `GITHUB_TOKEN`을 활용하며, Figma 토큰은 불필요하다.

### 데이터 흐름

```
[사용자 입력]
     │
     ▼
[App: 프로젝트 생성]
     │  Rust 커맨드: 로컬 폴더 생성 + 템플릿 복사 + 플레이스홀더 치환
     ▼
[App: 시나리오 작성]
     │  AI 패널 → Claude Code CLI (stream-json) → scenarios/*.md 생성
     ▼
[App: BPMN 생성]
     │  Claude Code → scenarios/*.md 읽기 → bpmn/*.bpmn 자동 생성
     ▼
[App: Figma 생성]
     │  Figma MCP → create_new_file → FIGMA_FILE_KEY 자동 세팅
     ▼
[App: GitHub Push]
     │  gh repo create → 3개 Repo 생성 (scenarios, dev, demo)
     ▼
[App: 코드 생성]
     │  Claude Code → 시나리오 + BPMN + Figma → 코드 생성 → PR
     ▼
[배포]
```

---

## 4. 기술 스택

| 구성 요소 | 기술 | 역할 |
|-----------|------|------|
| **데스크탑 프레임워크** | Tauri v2 (Rust) | 네이티브 레이어, 파일 시스템, HTTP, 다이얼로그 |
| **프론트엔드** | Next.js (TypeScript) | UI, 라우팅, 상태 관리 |
| **스타일링** | Tailwind CSS | 유틸리티 기반 CSS |
| **AI 연동** | Claude Code CLI (`--print`, `--output-format stream-json`) | 시나리오 생성, BPMN 생성, 코드 생성 |
| **BPMN 뷰어** | bpmn-js (NavigatedViewer) | BPMN 2.0 XML 시각화 |
| **GitHub 연동** | gh CLI + GitHub MCP | Repo 생성, PR 생성, 인증 |
| **Figma 연동** | Figma MCP (Claude Code) + Figma REST API (App) | 디자인 파일 생성, 댓글 조회 |
| **Rust HTTP** | reqwest | Figma API 직접 호출 (CORS 우회) |
| **다이얼로그** | tauri-plugin-dialog | 네이티브 확인/경고 다이얼로그 |
| **Shell 실행** | tauri-plugin-shell | gh, claude, bash, open 명령 실행 |
| **저장소** | localStorage | 프로젝트 메타데이터, 인증 상태 |

### Tauri 권한 설정 (capabilities/default.json)

App에서 실행 가능한 외부 명령과 HTTP 접근 범위를 명시적으로 제한한다:

```json
{
  "shell:allow-execute": [
    { "name": "gh", "cmd": "gh", "args": true },
    { "name": "open", "cmd": "open", "args": true },
    { "name": "claude", "cmd": "claude", "args": true },
    { "name": "bash", "cmd": "bash", "args": true }
  ],
  "http:allow-fetch": [
    { "url": "https://api.figma.com/**" }
  ]
}
```

---

## 5. 구현 내용 상세

### 5-1. 파이프라인 도구 모음 (design-to-code/)

#### CLI 도구 (dtc)

Bash로 작성된 CLI 도구로, 터미널에서 프로젝트를 생성하고 관리한다.

```bash
dtc init                    # 인터랙티브 프로젝트 생성
dtc init --minimal          # 최소 설정 (프로젝트명, 타입, GitHub Org만)
dtc init --full             # 전체 설정 (Figma, Slack, 기술 스택까지)
dtc bpmn <기능명>            # 시나리오 -> BPMN 생성
dtc status                  # 프로젝트 상태 확인
```

생성 시 인터랙티브 프롬프트로 프로젝트 이름, 슬러그, 타입(fullstack/frontend-only/backend-only), 설명, GitHub 계정을 입력받으며, 템플릿 복사 + 플레이스홀더 치환까지 자동 처리한다.

#### 템플릿 시스템

`templates/` 디렉토리에 순수 템플릿이 저장되어 있으며, 플레이스홀더를 통해 프로젝트별 커스터마이징이 이루어진다.

```
templates/
├── scenario-repo/    → {slug}-scenarios/ 로 복사
├── dev-repo/         → {slug}-dev/ 로 복사
└── demo-repo/        → {slug}-demo/ 로 복사
```

플레이스홀더:
- `{{PROJECT_NAME}}` -- 프로젝트 이름
- `{{PROJECT_SLUG}}` -- 폴더명 (소문자, 하이픈 구분)
- `{{PROJECT_TYPE}}` -- fullstack / frontend-only / backend-only
- `{{PROJECT_DESCRIPTION}}` -- 프로젝트 설명

Rust 백엔드의 `create_project_files` 커맨드가 md, yml, yaml, sh, example 확장자 파일에 대해 플레이스홀더 치환을 수행하고, 그 외 바이너리 파일은 그대로 복사한다.

#### Cowork 스킬

`skill/SKILL.md`를 Cowork 스킬로 등록하면, 자연어 요청("새 프로젝트 만들어줘")으로 프로젝트 생성이 가능하다.

### 5-2. 시나리오 Repo (scenario-repo/)

#### 시나리오 작성 구조

```
scenario-repo/
├── CLAUDE.md                  ← Claude Code 컨텍스트 (자동 읽기)
├── project.md                 ← 프로젝트 타입 명시
├── figma-role-guide.md        ← Figma 작성 규칙
├── scenarios/
│   ├── overview.md            ← 서비스 개요
│   ├── auth.md                ← 인증 시나리오
│   ├── todo-crud.md           ← TODO CRUD 시나리오
│   └── todo-manage.md         ← TODO 관리 시나리오
├── bpmn/
│   ├── auth.bpmn              ← 인증 BPMN (자동 생성)
│   ├── todo-crud.bpmn         ← TODO CRUD BPMN (자동 생성)
│   └── todo-manage.bpmn       ← TODO 관리 BPMN (자동 생성)
├── scripts/
│   ├── figma-update.sh        ← 디자이너용
│   ├── generate-bpmn.sh       ← 기획자용
│   ├── generate-pr.sh         ← 개발자용
│   └── scenario-pr.sh         ← 역방향 PR용
└── .github/workflows/
    ├── notify.yml             ← 시나리오 변경 -> Slack 노티
    └── generate-preview.yml   ← PR Preview 자동 생성
```

각 시나리오 md 파일은 다음 구조를 따른다:
- 기능 설명
- 화면 및 흐름 (화면 요소, 사용자 흐름, 입력 검증)
- 에러 핸들링
- API 스펙 (엔드포인트, 요청/응답)

#### BPMN 생성 규칙

- BPMN 2.0 표준 준수, bpmn.io 호환 형식
- Swim Lane: 사용자 / Frontend / Backend / 외부시스템
- XOR 게이트웨이: 조건 분기
- AND 게이트웨이: 병렬 처리
- Error Event: 예외 경로 매핑
- 파일명: `bpmn/{기능명}.bpmn` (시나리오 md 파일명과 동일)
- **직접 편집 금지**: 반드시 시나리오 md 수정 후 Claude Code로 재생성

#### CI/CD

- **notify.yml**: 시나리오 변경 시 Slack 프로젝트 채널에 알림 발송
- **generate-preview.yml**: PR 생성 시 자동으로 Preview 생성 (BPMN diff, 변경 요약)

#### 역할별 Claude Code 명령어

**기획자:**
```
"scenarios/{기능명}.md 읽고 bpmn/{기능명}.bpmn BPMN 2.0 XML 생성해줘.
 Swim Lane은 사용자/Frontend/Backend/외부시스템으로 구분"
```

**디자이너:**
```
"시나리오 Repo 변경사항과 bpmn/ 읽고 Figma $FIGMA_FILE_KEY에
 figma-role-guide.md 맞춰 업데이트해줘"
```

**개발자:**
```
"Figma $FIGMA_FILE_KEY v{버전} 변경사항과 bpmn/ 읽고
 기존 코드 구조에 맞게 수정해서 PR 만들어줘"
```

### 5-3. Figma 디자인 자동화

#### Figma MCP로 파일 자동 생성

프로젝트 생성 시 Figma MCP의 `create_new_file` 도구를 호출하여 디자인 파일을 자동 생성한다. 반환된 `file_key`는 `.env`의 `FIGMA_FILE_KEY`에 자동 저장된다.

- Figma MCP 서버 연결: `figma4@parametacorp.com` (Parameta 팀)
- planKey: `team::1475764062852978134` (Parameta Pro 플랜)
- `backend-only` 타입 프로젝트는 Figma 파일 생성을 건너뜀

#### figma-role-guide.md 기반 디자인 규칙

Claude Code가 Figma를 업데이트할 때 반드시 따라야 하는 상세 규칙이 정의되어 있다:

**페이지 구조:**
```
Cover                          → 프로젝트 표지
Design System                  → 색상, 타이포, 공통 컴포넌트
{기능명} - Flows               → 화면 흐름 (Prototype 연결)
{기능명} - Components          → 기능별 로컬 컴포넌트
```

**네이밍 규칙:**
- Frame: `{기능명}/{상태}/{화면명}` (예: `login/default/메인`, `login/error/비밀번호오류`)
- 컴포넌트: `{카테고리}/{변형}/{상태}` (예: `Button/Primary/Default`)
- Layer: `{역할}-{설명}` kebab-case (예: `header-navigation`, `btn-submit`)

**Layout 규칙:**
- 모든 Frame에 Auto Layout 필수
- Padding: 8px 단위, Gap: 4px 단위
- 반응형: Mobile(375px), Tablet(768px), Desktop(1440px)

#### Design System

```
색상:  Primary/500, Neutral/900, Error/500, Success/500, Warning/500
타이포: Heading/H1(32px Bold), H2(24px Bold), H3(20px SemiBold)
       Body/Large(16px), Default(14px), Small(12px)
       Caption/Default(11px)
```

모든 색상과 타이포는 Design System 페이지에 Style로 등록 후 사용하며, 하드코딩된 HEX/RGB 값 직접 사용은 금지된다.

#### 생성된 화면 목록 (9개)

| 기능 | 화면 | 상태 |
|------|------|------|
| auth | 로그인 | default, error, loading |
| auth | 회원가입 | default, error, success |
| todo-crud | TODO 목록 (메인) | default, empty, loading |
| todo-crud | TODO 상세/수정 | default |
| todo-manage | 필터링/검색 | default (TODO 목록에 통합) |

### 5-4. 데스크탑 App (Tauri)

#### 역할 기반 사이드바 레이아웃

App은 IDE 스타일의 3-패널 레이아웃으로 구성된다.

```
┌─────────────────────────────────────────────────────────┐
│ [프로젝트 선택 ▼]                      GitHub ✓ Figma ✓ │  ← TopBar
├──────────┬──────────────────────────────────────────────┤
│          │                                              │
│  📋 기획  │  ┌─────────────────┬──────────────────────┐  │
│          │  │  좌측 패널        │  우측 패널            │  │
│  🎨 디자인│  │  (역할별 변경)    │  (역할별 변경)       │  │
│          │  │                 │                      │  │
│  💻 개발  │  │                 │                      │  │
│          │  │                 │                      │  │
│  ─────── │  ├─────────────────┴──────────────────────┤  │
│  📊 대시보드│ │  AI 작업 패널 (하단 고정)                │  │
│  ⚙️ 설정  │  │  [프리셋] [자유 입력]  [출력 스트리밍]   │  │
│          │  └────────────────────────────────────────┘  │
├──────────┴──────────────────────────────────────────────┤
│  파이프라인: ● 생성 → ● 시나리오 → ● BPMN → ○ Figma → ○ 개발│  ← BottomBar
└─────────────────────────────────────────────────────────┘
```

**사이드바 메뉴:**

| 메뉴 | 역할 | 좌측 패널 | 우측 패널 |
|------|------|----------|----------|
| 기획 | 기획자 | 시나리오 파일 목록 + 미리보기 | BPMN 뷰어 |
| 디자인 | 디자이너 | BPMN 뷰어 + 시나리오 요약 | Figma 프리뷰 |
| 개발 | 개발자 | 시나리오/BPMN/Figma 참조 | 코드 생성 결과 |
| 대시보드 | 공통 | 프로젝트 카드 목록 | - |
| 설정 | 공통 | GitHub/Figma 연결 관리 | - |

프로젝트가 선택되지 않은 상태에서 역할 탭(기획/디자인/개발)을 클릭하면 "프로젝트를 선택하세요" 안내가 표시되며, GitHub 미연결 시 설정 탭으로 강제 이동한다.

#### 프로젝트 생성 (로컬 템플릿 자동 생성)

프로젝트 생성 시 Rust 커맨드(`create_project_files`)가 실행되어 로컬에 전체 프로젝트 구조를 자동 생성한다.

**Rust 핵심 로직:**
```rust
#[tauri::command]
async fn create_project_files(
    path: String, slug: String, name: String,
    project_type: String, description: String, github_owner: String,
) -> Result<String, String> {
    // 1. 프로젝트 루트 디렉토리 생성
    // 2. 템플릿 복사 (scenario-repo, dev-repo, demo-repo)
    // 3. 플레이스홀더 치환 (md, yml, yaml, sh, example 파일)
    // 4. .env, .gitignore 자동 생성
}
```

생성되는 구조:
```
{path}/{slug}/
├── {slug}-scenarios/     ← 시나리오 Repo
│   ├── CLAUDE.md
│   ├── scenarios/
│   ├── bpmn/
│   ├── .env
│   └── .gitignore
├── {slug}-dev/           ← 개발 Repo
└── {slug}-demo/          ← Demo Repo
```

입력 필드: 프로젝트 이름, 슬러그(자동 생성), 타입(fullstack/frontend-only/backend-only), 설명, GitHub 계정, 저장 폴더(Tauri 네이티브 다이얼로그)

#### GitHub 연결 (gh CLI, 토큰 불필요)

```typescript
export async function connectGitHub(): Promise<{ token: string; user: GitHubUser }> {
  // 1. gh auth token → 기존 인증 토큰 자동 가져오기
  const tokenResult = await Command.create("gh", ["auth", "token"]).execute();
  // 2. gh api user → 사용자 정보 (login, avatar, name)
  const userResult = await Command.create("gh", ["api", "user"]).execute();
  return { token, user };
}
```

사용자가 별도 토큰을 입력할 필요 없이, `gh auth login`으로 한 번 인증하면 App에서 자동으로 인증 정보를 가져온다.

#### Figma 연결 (Personal Access Token, 권한 검증)

Figma 연결은 선택 사항이며, Personal Access Token을 입력하면 Rust 백엔드(`reqwest`)로 Figma API를 직접 호출하여 권한을 검증한다.

**필요 권한:**
- User data: Read (연결 확인)
- File content: Read (파일 구조, 컴포넌트 조회)
- File comments: Read/Write (/approved 댓글 조회)
- File versions: Read (버전 히스토리 조회)

**권한 검증 로직 (Rust):**
```rust
#[tauri::command]
async fn figma_check_scopes(token: String, file_key: String) -> Result<String, String> {
    // 1. /v1/me → current_user:read 확인
    // 2. /v1/files/:key → file_content:read 확인
    // 3. /v1/files/:key/comments → file_comments:read 확인
    // 4. /v1/files/:key/versions → file_versions:read 확인
    // 부족한 권한이 있으면 상세 에러 메시지 반환
}
```

#### GitHub Push (gh repo create)

대시보드에서 "GitHub Push" 버튼 클릭 시 3개 Repo를 자동 생성한다:

```typescript
export async function pushToGitHub(projectId: string): Promise<Project> {
  const repos = [
    { key: "scenarios", repoName: `${slug}-scenarios`, desc: `${name} — 시나리오 Repo (SSoT)` },
    { key: "dev",       repoName: `${slug}-dev`,       desc: `${name} — 개발 Repo` },
    { key: "demo",      repoName: `${slug}-demo`,      desc: `${name} — Demo Repo` },
  ];
  for (const repo of repos) {
    await Command.create("gh", [
      "repo", "create", `${githubOwner}/${repo.repoName}`,
      "--private", "--description", repo.desc, "--confirm",
    ]).execute();
  }
}
```

#### 프로젝트 삭제 (파일 포함 삭제)

Tauri 네이티브 다이얼로그로 2단계 확인:
1. "이 프로젝트를 삭제하시겠습니까?" (프로젝트 메타데이터 삭제)
2. "로컬 파일도 함께 삭제하시겠습니까?" (경로 표시, `rm -rf` 실행)

#### AI 작업 패널 (Claude Code CLI 스트리밍 실행)

모든 역할 탭(기획/디자인/개발)의 하단에 고정되는 AI 작업 패널이다.

**구성:**
- 역할별 프리셋 버튼 (자동 변경)
- 자유 입력 필드 (Enter로 실행)
- 스트리밍 출력 영역 (터미널 스타일, 녹색 텍스트 on 검정 배경)

**역할별 프리셋:**

| 기획 탭 | 디자인 탭 | 개발 탭 |
|---------|----------|---------|
| 시나리오 생성 | Figma 디자인 생성 | 코드 생성 PR |
| 시나리오 수정 | 화면 수정 | 역방향 PR |
| BPMN 생성 | 승인 확인 | 코드 리뷰 |

**Claude Code CLI 연동 핵심 코드:**

```typescript
export async function runClaude(prompt: string, options: ClaudeOptions): Promise<ClaudeResult> {
  // bash -c로 감싸서 stdin을 /dev/null로 리다이렉트
  const bashCmd = `claude -p '${escapedPrompt}' --output-format stream-json --allowedTools '${toolsArg}' < /dev/null`;
  const cmd = Command.create("bash", ["-c", bashCmd], { cwd });

  // stream-json 파싱: 한 줄씩 JSON 이벤트 처리
  cmd.stdout.on("data", (line: string) => {
    const event = JSON.parse(line);
    if (event.type === "assistant") {
      // 텍스트 블록 → 결과 표시
      // tool_use 블록 → "[도구 실행: Read]" 등 표시
    } else if (event.type === "result") {
      // 최종 결과
    }
  });
}
```

- `--output-format stream-json`: 한 줄씩 JSON 이벤트를 출력하여 실시간 스트리밍
- `--allowedTools`: Read, Write, Edit, Bash, Glob, Grep으로 제한
- `< /dev/null`: stdin 경고 방지

#### 시나리오 AI 생성 / 요약 보기

기획 탭에서 AI 패널의 "시나리오 생성" 프리셋을 클릭하면 Claude Code가 `scenarios/` 폴더에 시나리오 md 파일을 자동 생성한다. 시나리오 파일 목록이 좌측 패널에 표시되며, 파일을 클릭하면 내용 미리보기가 표시된다. "에디터로 열기" 버튼으로 외부 에디터에서 직접 편집도 가능하다.

#### BPMN 자동 생성 (시나리오 확정 시)

```typescript
export async function generateBpmn(projectPath: string, slug: string, onOutput?: (text: string) => void) {
  // 1. 시나리오 파일 존재 여부 확인 (overview.md만 있고 플레이스홀더면 에러)
  // 2. Claude Code 실행: scenarios/*.md → bpmn/*.bpmn
  const prompt = [
    "scenarios/ 디렉토리의 모든 .md 파일을 읽고,",
    "각각에 대해 bpmn/ 디렉토리에 BPMN 2.0 XML 파일을 생성해줘.",
    "Swim Lane 은 사용자/Frontend/Backend/외부시스템으로 구분.",
    "BPMN 2.0 표준, bpmn.io 호환 형식으로 작성.",
  ].join(" ");
  return runClaude(prompt, { cwd: scenariosDir, onOutput });
}
```

시나리오가 없는 상태에서 BPMN 생성을 시도하면 "시나리오가 작성되지 않았습니다. 먼저 시나리오를 작성해주세요." 에러를 반환한다.

#### BPMN 뷰어 (bpmn-js)

`BpmnViewer` 컴포넌트가 bpmn-js의 NavigatedViewer를 동적 import하여 BPMN XML을 시각화한다.

```typescript
export function BpmnViewer({ xml, filePath, onError }: BpmnViewerProps) {
  // 1. filePath가 주어지면 Tauri shell로 파일 읽기
  // 2. bpmn-js NavigatedViewer 동적 import (SSR 회피)
  // 3. importXML → canvas.zoom("fit-viewport")
  // 4. 에러/로딩 상태 처리
}
```

`BpmnFileList` 컴포넌트는 bpmn 디렉토리의 파일 목록을 표시하며, 파일 선택 시 BpmnViewer에 해당 BPMN을 렌더링한다.

#### 시나리오 파일 목록 / 미리보기

기획 탭 좌측 패널의 `ScenarioFileList` 컴포넌트:
- `scenarios/*.md` 파일 목록을 Tauri shell(`ls`, `basename`)로 조회
- 파일 클릭 시 `cat` 명령으로 내용을 읽어 미리보기 표시
- "폴더 열기", "프로젝트 폴더", "에디터로 열기" 버튼 제공

#### 파이프라인 상태 관리 (BottomBar 미니 스텝퍼)

```
파이프라인: ● 생성 → ● 시나리오 → ● BPMN → ○ Figma → ○ 개발 → ○ 완료
```

6단계 파이프라인 상태를 하단 바에 미니 스텝퍼로 표시:
- `created` → `scenarios-ready` → `bpmn-generated` → `figma-linked` → `dev-started` → `completed`
- 완료된 단계: 녹색, 현재 단계: 파란색(굵게), 미완료: 회색

### 5-5. GitHub 실제 배포

다음 GitHub Repository가 실제 생성/Push 완료되었다:

| Repo | 설명 | 상태 |
|------|------|------|
| `kwon528/todo-app-scenarios` | TODO App 시나리오 Repo (SSoT) | Push 완료 |
| `kwon528/hackathon-app-test` | 개발 Repo | 생성 완료 |
| `kwon528/hackathon-app-test-demo` | Demo Repo | 생성 완료 |

---

## 6. TODO App 데모 (E2E 테스트 케이스)

파이프라인의 실제 동작을 검증하기 위한 E2E 테스트 프로젝트로 TODO App을 선정했다.

### 서비스 개요

사용자가 할 일을 등록, 수정, 삭제, 완료 처리할 수 있는 웹 애플리케이션. 개인 계정으로 로그인하여 자신의 TODO 목록을 관리한다.

### 시나리오 3개

| 파일 | 기능 | 주요 내용 |
|------|------|----------|
| `auth.md` | 인증 | 로그인, 회원가입, 로그아웃 (이메일+비밀번호, JWT) |
| `todo-crud.md` | TODO CRUD | 생성, 조회, 수정, 삭제, 완료/미완료 토글 |
| `todo-manage.md` | TODO 관리 | 필터링(전체/진행중/완료), 검색(제목 기반) |

각 시나리오는 화면 요소, 사용자 흐름, 입력 검증, 에러 핸들링, API 스펙을 상세히 정의한다.

### BPMN 3개 생성 완료

| 파일 | 대응 시나리오 | Swim Lane |
|------|-------------|-----------|
| `auth.bpmn` | auth.md | 사용자, Frontend, Backend |
| `todo-crud.bpmn` | todo-crud.md | 사용자, Frontend, Backend |
| `todo-manage.bpmn` | todo-manage.md | 사용자, Frontend, Backend |

BPMN 2.0 표준으로 생성되었으며, bpmn.io에서 검증 통과하였다.

### Figma 디자인 9개 화면 완료

**Figma 파일:** https://www.figma.com/design/whPGlof9heEeai8nELeFp2

| # | 기능 | 화면명 | 상태 |
|---|------|-------|------|
| 1 | auth | 로그인/default/메인 | 이메일, 비밀번호 입력 + 로그인 버튼 |
| 2 | auth | 로그인/error/비밀번호오류 | 에러 메시지 표시 |
| 3 | auth | 로그인/loading/인증중 | 로딩 스피너 |
| 4 | auth | 회원가입/default/메인 | 이메일, 비밀번호, 확인 입력 |
| 5 | auth | 회원가입/error/입력오류 | 검증 에러 표시 |
| 6 | auth | 회원가입/success/가입완료 | 성공 메시지 |
| 7 | todo-crud | TODO목록/default/메인 | 할 일 리스트, 필터, 검색 |
| 8 | todo-crud | TODO목록/empty/빈상태 | "할 일이 없습니다" 메시지 |
| 9 | todo-crud | TODO상세/default/수정 | 할 일 수정 화면 |

Design System, Prototype 연결, 반응형 레이아웃까지 figma-role-guide.md 규칙에 따라 구성되었다.

---

## 7. 인증/보안 설계

### 토큰 관리 최소화 원칙

```
┌─────────────────────────────────────────────────────┐
│                  인증 아키텍처                        │
│                                                     │
│  ┌───────────┐                                      │
│  │ 개발자 PC  │                                      │
│  │           │  gh auth login (1회)                   │
│  │  ┌───────┐│─────────────────────→ GitHub          │
│  │  │gh CLI ││  (keyring에 토큰 저장, 이후 자동)       │
│  │  └───┬───┘│                                      │
│  │      │    │                                      │
│  │  ┌───┴───┐│                                      │
│  │  │ App   ││  gh auth token → 자동 가져오기         │
│  │  │(Tauri)││  (사용자가 토큰을 직접 입력할 필요 없음) │
│  │  └───────┘│                                      │
│  └───────────┘                                      │
│                                                     │
│  ┌───────────┐                                      │
│  │ Claude    │  Figma MCP (OAuth 자동)               │
│  │ Code      │─────────────────────→ Figma           │
│  │ (로컬)    │  GitHub MCP (gh 인증 재사용)            │
│  └───────────┘─────────────────────→ GitHub          │
│                                                     │
│  ┌───────────┐                                      │
│  │ CI        │  GITHUB_TOKEN (기본 제공)              │
│  │ (Actions) │─────────────────────→ GitHub          │
│  └───────────┘  Figma 토큰 불필요                    │
└─────────────────────────────────────────────────────┘
```

### MCP 기반 인증

로컬 개발 환경에서 Claude Code는 MCP 서버를 통해 외부 서비스에 접근한다. MCP 서버가 OAuth 인증을 처리하므로, 개발자가 별도 토큰을 발급하거나 환경변수에 설정할 필요가 없다.

### App의 인증 흐름

1. **GitHub**: 설정 탭에서 "GitHub 연결하기" 클릭 -> `gh auth token` 실행 -> 성공 시 사용자 정보(`gh api user`) 표시 -> 실패 시 "터미널에서 `gh auth login`을 실행하세요" 안내
2. **Figma**: "Figma 연결하기" 클릭 -> Personal Access Token 입력 필드 표시 -> 토큰 입력 -> Rust 백엔드에서 Figma API로 검증 -> 필요 권한 부족 시 상세 에러 메시지

### Figma 토큰 권한 최소화

App에서 Figma 토큰은 **읽기 중심의 최소 권한**만 요구한다:

| 권한 | 수준 | 용도 |
|------|------|------|
| User data | Read | 연결 확인 |
| File content | Read | 파일 구조, 컴포넌트 조회 |
| File comments | Read/Write | /approved 댓글 조회 |
| File versions | Read | 버전 히스토리 조회 |

### CI에서의 인증

CI 환경(GitHub Actions)에서는 GitHub Actions가 기본 제공하는 `GITHUB_TOKEN`을 사용한다. Figma 토큰은 CI에서 불필요하며, `extract-figma-links.js` 스크립트는 `FIGMA_TOKEN` 미설정 시 정상적으로 건너뛴다.

---

## 8. 개발 과정 (타임라인)

### MVP 단계

**목표:** 프로젝트 생성, 대시보드, GitHub Push의 기본 흐름 완성

**완료 항목:**
- 연결 화면 (GitHub gh CLI / Figma Personal Access Token)
- 대시보드 (프로젝트 카드 목록, Push 상태 표시, 삭제 + 파일 삭제)
- 프로젝트 생성 (Rust 커맨드로 로컬 폴더 생성 + 템플릿 복사 + 플레이스홀더 치환)
- GitHub Push (대시보드 버튼 -> `gh repo create`로 3개 Repo 생성)
- 프로젝트 상세 페이지 (파이프라인 스텝퍼)
- Figma 토큰 권한 검증 (Rust `reqwest`로 4개 API 엔드포인트 호출)
- localStorage 상태 유지 (프로젝트 목록, 인증 정보)

**기술적 도전:**
- Tauri v2의 shell 권한 시스템 이해 및 설정
- Rust `snake_case` -> JS `camelCase` 자동 변환 규칙 적용
- Next.js static export 제약으로 다이나믹 라우트 대신 쿼리 파라미터 사용
- Hydration 에러 방지를 위한 `useEffect` 내 localStorage 접근 패턴

### Claude Code 연동 단계

**목표:** AI 패널 통합, 스트리밍 출력, 시나리오/BPMN 자동 생성

**완료 항목:**
- Claude Code CLI 연동 (`bash -c` 래퍼, `--output-format stream-json`, 스트리밍 출력)
- AI 작업 패널 UI (프리셋 버튼, 자유 입력, 터미널 스타일 출력)
- AI 시나리오 생성 (프롬프트 입력 -> `scenarios/*.md` 자동 작성)
- 시나리오 요약 보기 (파일 목록 + 내용 미리보기)
- BPMN 자동 생성 (시나리오 없을 때 에러 처리 포함)
- BPMN 뷰어 (bpmn-js NavigatedViewer, 동적 import)
- 코드 생성 함수 (`generateCode`)

**기술적 도전:**
- Claude Code CLI의 stream-json 출력 형식 파싱 (assistant 이벤트, tool_use 이벤트, result 이벤트)
- stdin 리다이렉트 (`< /dev/null`) 없이 Tauri shell에서 Claude Code 실행 시 발생하는 경고 해결
- bpmn-js의 SSR 호환성 문제 (동적 import로 해결)
- Tauri shell의 spawn 모드(stdout/stderr 이벤트 구독)와 execute 모드(동기 결과) 사용 구분

### UX 전환: 역할 기반 사이드바 레이아웃

초기에는 단일 페이지에서 모든 기능을 제공하는 형태였으나, 역할별로 필요한 정보와 작업이 다르다는 점을 반영하여 사이드바 기반의 탭 레이아웃으로 전환했다.

**전환 내용:**
- 단일 메인 페이지에서 5개 탭 구조로 변경 (기획/디자인/개발/대시보드/설정)
- 각 탭마다 좌/우 2-패널 레이아웃으로 역할에 맞는 정보 배치
- AI 패널의 프리셋 버튼이 현재 탭에 따라 자동 변경
- 하단 파이프라인 스텝퍼를 통해 전체 진행 상태를 한눈에 파악

**컴포넌트 구조:**
```
page.tsx
├── TopBar (프로젝트 선택 드롭다운, 연결 상태 배지)
├── Sidebar (5개 메뉴, 역할별 활성/비활성)
├── [역할별 View]
│   ├── PlanningView (시나리오 + BPMN)
│   ├── DesignView (BPMN/시나리오 + Figma)
│   ├── DevView (참조 + 코드 생성)
│   ├── DashboardView (프로젝트 목록)
│   └── SettingsView (연결 관리)
├── AiPanel (프리셋 + 자유 입력 + 스트리밍)
└── BottomBar (파이프라인 미니 스텝퍼)
```

---

## 9. 고도화 계획

### 디자인 연동 (고도화)

| 기능 | 설명 | 구현 방식 |
|------|------|----------|
| Figma 파일 자동 생성 | 프로젝트 생성 시 Figma MCP로 디자인 파일 자동 생성 | `create_new_file` MCP 도구 |
| Figma /approved 댓글 감지 | 디자이너의 승인 댓글을 자동 감지 | Figma REST API 폴링 또는 Webhook |
| Figma 프리뷰 | 디자인 탭에서 Figma 화면 미리보기 | embed iframe 또는 `get_screenshot` MCP |
| Figma 디자인 AI 수정 | AI 패널에서 Figma 화면 수정 요청 | Claude Code + Figma MCP 연동 |

### 고급 기능 (고도화)

| 기능 | 설명 | 기술 |
|------|------|------|
| Monaco Editor 임베드 | App 내에서 코드 직접 편집 | monaco-editor |
| 터미널 출력 패널 | AI 작업의 실시간 터미널 출력 | xterm.js |
| 파일 탐색기 | 프로젝트 파일 트리 탐색 | Tauri shell + TreeView |
| 활동 타임라인 | 파이프라인 변경 이력 시각화 | localStorage 또는 SQLite |
| 멀티 프로젝트 동시 관리 | 여러 프로젝트 탭 전환 | 탭 기반 UI |
| 프로젝트별 AI 세션 유지 | 프로젝트 전환해도 AI 출력/상태 보존, 동시 실행 | 프로젝트별 세션 Map |

### 기존 프로젝트 Import

진행 중인 프로젝트에 새 팀원이 합류하거나, 기존 자산을 App으로 가져올 때 사용하는 기능.

| 기능 | 설명 |
|------|------|
| GitHub Repo Import | `gh repo clone`으로 기존 repo를 clone하여 프로젝트로 등록. scenarios/bpmn 자동 인식 |
| Figma Import | 기존 Figma 파일을 File Key/URL로 연결. 화면 구조 자동 스캔 |
| Import 마법사 | GitHub + Figma를 한 번에 설정하는 단계별 마법사 |
| 팀 합류 시나리오 | repo URL 공유 → Import → 바로 작업 시작. 토큰/환경변수 설정 최소화 |

### 도구 플러그인 시스템 (고도화)

현재 GitHub + Figma로 고정된 도구를 어댑터 패턴으로 추상화하여, 다양한 도구를 플러그인 형태로 교체할 수 있도록 한다.

```
┌───────────────────────────────────────────────────────┐
│                  플러그인 시스템                        │
│                                                       │
│  ┌─────────────────┐                                  │
│  │ 공통 인터페이스   │                                  │
│  │ (어댑터 패턴)     │                                  │
│  └────────┬────────┘                                  │
│           │                                           │
│  ┌────────┼────────────────────────────────────────┐  │
│  │        │                                        │  │
│  │  소스 관리         디자인         커뮤니케이션      │  │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────────┐  │  │
│  │  │ GitHub   │  │ Figma    │  │ Slack        │  │  │
│  │  │ GitLab   │  │ Sketch   │  │ Teams        │  │  │
│  │  │ Bitbucket│  │ Adobe XD │  │ Discord      │  │  │
│  │  └──────────┘  │ Penpot   │  │ Notion       │  │  │
│  │                └──────────┘  └──────────────┘  │  │
│  │                                                │  │
│  │  CI/CD              프로젝트 관리                │  │
│  │  ┌──────────────┐  ┌──────────────┐            │  │
│  │  │ GitHub Actions│  │ Jira         │            │  │
│  │  │ Jenkins      │  │ Linear       │            │  │
│  │  │ CircleCI     │  │ Notion       │            │  │
│  │  └──────────────┘  └──────────────┘            │  │
│  └────────────────────────────────────────────────┘  │
│                                                       │
│  + 커스텀 플러그인 등록 (사용자가 직접 어댑터 추가)      │
└───────────────────────────────────────────────────────┘
```

프로젝트 생성 시 도구 선택 UI(드롭다운)로 원하는 조합을 선택할 수 있으며, 동일 인터페이스로 추상화되어 파이프라인 로직의 변경 없이 도구만 교체 가능하다.

---

## 10. 차별점 / 핵심 가치

### AI 네이티브 워크플로우

단순히 AI를 보조 도구로 사용하는 것이 아니라, **파이프라인의 모든 단계에 AI가 내장**되어 있다. 시나리오 작성, BPMN 생성, Figma 디자인, 코드 생성까지 Claude Code가 각 단계의 핵심 실행자 역할을 한다. AI 작업 패널에서 프리셋 버튼 하나로 복잡한 작업을 실행하고, 스트리밍 출력으로 진행 상황을 실시간 확인할 수 있다.

### 토큰 없는 개발 환경 (MCP)

기존 도구들은 각 서비스마다 토큰을 발급하고 환경변수에 설정해야 하는 번거로움이 있다. Design-to-Code는 **MCP(Model Context Protocol) 기반 인증**으로 이 문제를 해결한다. `gh auth login` 한 번이면 GitHub 관련 모든 작업이 가능하고, Figma MCP가 OAuth를 자동 처리한다.

### 역할 기반 UX

기획자, 디자이너, 개발자가 같은 App을 사용하지만 **각자의 탭에서 필요한 정보와 도구만** 제공받는다. AI 패널의 프리셋도 역할에 따라 자동으로 변경되어, 불필요한 인지 부하 없이 작업에 집중할 수 있다.

### SSoT 기반 양방향 동기화

시나리오 Repo를 Single Source of Truth로 두고, 어느 단계에서 변경이 발생하든 **PR을 통해 양방향으로 동기화**된다. 이를 통해 기획 문서와 실제 코드의 불일치 문제를 구조적으로 방지한다.

### 데스크탑 앱 (Tauri)

Electron 대비 **메모리 사용량이 적고 바이너리 크기가 작은** Tauri v2를 선택했다. Rust 백엔드가 파일 시스템 작업(템플릿 복사, 플레이스홀더 치환)과 HTTP 호출(Figma API)을 네이티브 성능으로 처리하며, Tauri 플러그인 시스템(shell, dialog, http)을 통해 OS 네이티브 기능에 안전하게 접근한다.

---

## 11. 결론

### 성과 요약

| 항목 | 상세 |
|------|------|
| **파이프라인 도구** | CLI(dtc) + Cowork 스킬 + 데스크탑 App(Tauri) 3종 구현 |
| **데스크탑 App** | MVP + Claude Code 연동 완료 |
| **컴포넌트** | 10개 React 컴포넌트 (Sidebar, TopBar, BottomBar, AiPanel, 5개 View, BpmnViewer) |
| **Rust 커맨드** | 3개 (create_project_files, figma_get_me, figma_check_scopes) |
| **핵심 라이브러리** | 4개 (claude.ts, auth.ts, projects.ts, types.ts) |
| **시나리오** | 3개 작성 완료 (auth, todo-crud, todo-manage) |
| **BPMN** | 3개 자동 생성 + 검증 통과 |
| **Figma 디자인** | 9개 화면 완료 (Design System + Prototype 포함) |
| **GitHub 배포** | 3개 Repo 생성/Push 완료 |
| **인증** | 토큰 없는 MCP 기반 인증 + gh CLI 연동 구현 |

### 향후 방향: 도구 플러그인 시스템

현재는 GitHub과 Figma에 종속되어 있지만, **어댑터 패턴**으로 도구를 추상화하여 다양한 환경에서 사용할 수 있도록 확장할 계획이다.

```
프로젝트 생성 시:
  소스 관리: [GitHub ▼]     ← 드롭다운 선택
  디자인:   [Figma ▼]
  알림:     [Slack ▼]
  CI/CD:   [GitHub Actions ▼]
  관리:     [Linear ▼]
```

| 카테고리 | 현재 | 확장 예정 |
|---------|------|----------|
| 소스 관리 | GitHub | GitLab, Bitbucket |
| 디자인 | Figma | Sketch, Adobe XD, Penpot |
| 커뮤니케이션 | Slack (선택) | Teams, Discord, Notion |
| CI/CD | GitHub Actions | Jenkins, CircleCI |
| 프로젝트 관리 | 없음 | Jira, Linear, Notion |

각 도구는 동일한 인터페이스(repo 생성, 디자인 조회, 알림 전송 등)를 구현하되, 내부적으로 다른 API/MCP를 호출한다. 사용자가 직접 커스텀 어댑터를 등록하여 사내 도구와도 연동 가능하도록 설계할 예정이다.

Design-to-Code는 **기획부터 코드까지의 전체 파이프라인을 AI로 자동화**하면서도, **시나리오 SSoT와 양방향 PR 동기화**로 변경 추적성을 보장하고, **역할 기반 UX**로 각 직군의 생산성을 극대화하는 것을 목표로 한다. 해커톤 기간 동안 핵심 파이프라인(시나리오 -> BPMN -> Figma -> 코드)의 E2E 흐름을 TODO App으로 검증하였으며, 이를 확장하여 다양한 프로젝트에 적용 가능한 범용 도구로 발전시킬 계획이다.

---

> **Design-to-Code** -- 시나리오 하나로 디자인과 코드를 자동 생성하는 AI 파이프라인
