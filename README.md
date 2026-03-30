# Design-to-Code

시나리오(md) 기획부터 BPMN 프로세스 흐름, Figma 디자인, 코드 생성까지 전 과정을 AI로 자동화하는 파이프라인 도구입니다.

## 파이프라인 구조

```
시나리오(md) ──AI──> BPMN(xml) ──AI──> Figma(디자인) ──AI──> Code(PR)
  기획자              자동 생성          디자이너              개발자
```

- **시나리오 Repo가 SSoT** — 모든 변경은 시나리오에서 시작
- **양방향 PR 동기화** — 시나리오 ↔ Figma ↔ 코드 간 변경 시 PR로 전파
- **MCP 기반 인증** — GitHub/Figma MCP로 토큰 관리 불필요

## 디렉토리 구조

```
hackathon/
├── CLAUDE.md                      ← 프로젝트 전체 컨텍스트
├── HACKATHON_REPORT.md            ← 해커톤 발표 보고서
├── SUBMISSION.md                  ← 해커톤 제출서
├── PR_Preview_페이지_제안.md       ← PR Preview 설계 문서
│
├── design-to-code/                ← 재사용 가능한 도구 모음
│   ├── cli/dtc                    ← CLI 도구
│   ├── skill/SKILL.md             ← Cowork 스킬
│   ├── app/                       ← 데스크탑 앱 (Tauri v2 + Next.js)
│   ├── templates/                 ← 프로젝트 템플릿 (플레이스홀더)
│   └── examples/todo-app/         ← TODO App 예시
│
├── scenario-repo/                 ← TODO App 시나리오 (SSoT)
│   ├── scenarios/                 ← auth.md, todo-crud.md, todo-manage.md
│   ├── bpmn/                      ← BPMN 2.0 XML
│   └── figma-role-guide.md        ← Figma 디자인 규칙
│
├── dev-repo-template/             ← 개발 Repo 템플릿
└── demo-repo-template/            ← Demo Repo 템플릿
```

## 사전 요구사항

| 항목 | 버전/설명 | 설치 방법 |
|------|----------|----------|
| **Node.js** | 20.18.3 | `nvm install 20.18.3` |
| **Rust** | 1.77.2+ | [rustup.rs](https://rustup.rs) |
| **GitHub CLI** | 최신 | `brew install gh` |
| **Claude Code CLI** | 최신 | `npm install -g @anthropic-ai/claude-code` |
| **Figma Token** | (선택) | Figma > Settings > Security > Personal access tokens |

### GitHub CLI 인증

```bash
gh auth login
# → GitHub.com 선택 → HTTPS → 브라우저 인증
```

### Figma 토큰 (선택)

Figma 댓글/승인 조회가 필요한 경우에만 발급합니다.

필요 권한:
- User data (Read)
- File content (Read)
- File comments (Read/Write)
- File versions (Read)

---

## App 실행 (데스크탑)

### 빠른 실행

```bash
cd design-to-code/app
./restart.sh
```

`restart.sh`는 기존 프로세스(Tauri, Next, port 3000)를 정리하고 새로 시작합니다.

### 수동 실행 (단계별)

```bash
# 1. Node.js 버전 설정
nvm use 20.18.3

# 2. 앱 디렉토리 이동
cd design-to-code/app

# 3. 의존성 설치 (최초 1회)
npm install

# 4. Tauri 개발 모드 실행
npx tauri dev
```

이 명령은 내부적으로:
1. Next.js 개발 서버를 `localhost:3000`에서 시작
2. Rust 백엔드를 컴파일
3. 데스크탑 앱 윈도우(1200x800)를 실행

### 빌드 (배포용)

```bash
cd design-to-code/app
npm install
npx tauri build
```

빌드 결과물은 `src-tauri/target/release/bundle/`에 생성됩니다.

### 트러블슈팅

| 문제 | 해결 |
|------|------|
| `port 3000 already in use` | `./restart.sh` 또는 `lsof -ti:3000 \| xargs kill` |
| `nvm: command not found` | [nvm 설치](https://github.com/nvm-sh/nvm) 후 셸 재시작 |
| Rust 컴파일 에러 | `rustup update` 후 재시도 |
| Tauri 권한 에러 | `src-tauri/capabilities/default.json` 확인 |

---

## App 사용법

### 1. 초기 설정

앱을 처음 실행하면 설정 화면이 표시됩니다.

1. **GitHub 연결** — "GitHub 연결하기" 클릭 (gh CLI 인증을 자동으로 활용)
2. **Figma 연결** (선택) — Personal Access Token 입력, 필요 권한이 안내됨
3. **"다음"** 클릭 → 대시보드로 이동

### 2. 프로젝트 생성

1. 대시보드에서 **"새 프로젝트"** 클릭
2. 프로젝트 이름, 타입, GitHub 계정, 로컬 폴더 입력
3. 생성 → 로컬에 3개 Repo 구조(scenarios, dev, demo) 자동 생성

**프로젝트 타입:**

| 타입 | Figma | BPMN | 개발 트리거 |
|------|-------|------|-----------|
| fullstack | O | O | Figma `/approved` 댓글 |
| frontend-only | O | O | Figma `/approved` 댓글 |
| backend-only | X | O | 시나리오 PR merge |

### 3. 기획 탭

- 좌측: 시나리오 파일 목록 + 내용 미리보기
- 우측: BPMN 뷰어 (bpmn-js — 줌/팬 지원)
- AI 패널: "AI로 시나리오 생성" → `scenarios/*.md` 자동 작성
- "시나리오 확정 + BPMN 자동 생성" → BPMN 2.0 XML 생성 + 시각화

### 4. 디자인 탭

- 좌측: 시나리오/BPMN 참조
- 우측: Figma embed iframe 프리뷰
- "승인 확인" → Figma `/approved v{VERSION}` 댓글 감지

### 5. 개발 탭

- 좌측: 시나리오 + BPMN 참조
- 우측: "코드 생성 PR" → Claude Code가 코드 생성 + PR 자동 생성
- 역방향 PR: 코드 변경 → 시나리오에 반영하는 PR 생성

### 6. GitHub Push

대시보드에서 **"GitHub Push"** 버튼 → `gh repo create`로 3개 repo 자동 생성 및 push

---

## CLI 도구 (dtc)

App 없이 터미널에서 직접 사용할 수 있습니다.

```bash
# PATH 등록
export PATH="$PATH:$(pwd)/design-to-code/cli"

# 새 프로젝트 생성
dtc init                    # 인터랙티브
dtc init --minimal          # 최소 설정
dtc init --full             # 전체 설정

# 시나리오 → BPMN 생성
dtc bpmn login

# 프로젝트 상태 확인
dtc status
```

---

## 기술 스택

| 구성 요소 | 기술 | 역할 |
|-----------|------|------|
| 데스크탑 | Tauri v2 (Rust) | 네이티브 레이어, 파일 시스템, HTTP |
| 프론트엔드 | Next.js 16 + React 19 | UI, 상태 관리 (static export) |
| 스타일링 | Tailwind CSS 4 | 유틸리티 CSS |
| AI | Claude Code CLI (stream-json) | 시나리오/BPMN/코드 생성 |
| BPMN 뷰어 | bpmn-js 18 | BPMN 2.0 XML 시각화 |
| 코드 에디터 | Monaco Editor | 시나리오 편집 |
| 터미널 | xterm.js | AI 작업 출력 |
| GitHub | gh CLI + GitHub MCP | Repo/PR 생성, 인증 |
| Figma | Figma MCP + REST API (reqwest) | 디자인 생성, 댓글 조회 |

## 시스템 아키텍처

```
┌─────────────────────────────────────────────────────┐
│              Design-to-Code 데스크탑 App              │
│              (Tauri v2 + Next.js)                    │
│                                                     │
│  Next.js Frontend ──┬── 기획 탭 (시나리오 + BPMN)     │
│                     ├── 디자인 탭 (Figma embed)       │
│                     ├── 개발 탭 (코드 생성 + PR)      │
│                     ├── 대시보드 (프로젝트 관리)       │
│                     └── AI 작업 패널 (하단, 리사이즈)  │
│                                                     │
│  Tauri Rust Backend ─┬── 프로젝트 생성 (템플릿 복사)   │
│                      ├── Figma API (reqwest, CORS 우회)│
│                      └── Shell (gh, claude, open)    │
└──────────┬──────────────┬──────────────┬────────────┘
           ▼              ▼              ▼
   Claude Code CLI    gh CLI         Figma API
   (AI 생성)          (GitHub)       (디자인)
```

## 인증 방식

| 환경 | GitHub | Figma |
|------|--------|-------|
| 로컬 Claude Code | GitHub MCP (토큰 불필요) | Figma MCP (토큰 불필요) |
| 데스크탑 App | `gh auth login` 자동 연동 | Personal Access Token (선택) |
| CI (GitHub Actions) | `GITHUB_TOKEN` (기본 제공) | 불필요 |

---

## PARAIX Hackathon

**트랙 B: 업무 자동화/혁신 툴**

TODO App 데모 검증 결과:

| 산출물 | 수량 |
|--------|------|
| 시나리오 | 3개 (auth, todo-crud, todo-manage) |
| BPMN | 3개 (BPMN 2.0 표준, bpmn.io 검증 통과) |
| Figma 화면 | 9개 |
| Design System | 1세트 (색상 19, 스페이싱 13, 텍스트 8, 컴포넌트) |
| GitHub Repo | 3개 |

## License

Private — PARAIX Hackathon 2025
