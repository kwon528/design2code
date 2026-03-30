# Design-to-Code — PARAIX Hackathon 제출서

## 1. 팀 정보
- 팀명 : [직접 입력]
- 팀원 : [직접 입력]
- 직군 구성 : [직접 입력]

## 2. 프로젝트 개요
- **해결하려는 문제**: 소프트웨어 개발 파이프라인에서 기획/디자인/개발 단계 간 문서 불일치, 역방향 동기화 부재, 반복적 수작업(시나리오 작성, BPMN 생성, 코드 스캐폴딩)이 빈번하게 발생한다.
- **솔루션 한 줄 요약**: 시나리오(md)를 SSoT로, Claude Code AI가 BPMN/Figma/Code를 자동 생성하는 데스크탑 파이프라인 앱 (Tauri v2 + Next.js)

## 3. 주제 트랙
- [ ] 트랙 A : 블록체인 관련 제품/서비스
- [x] 트랙 B : 업무 자동화/혁신 툴

## 4. AI 활용 방식 및 주요 프롬프트

### 사용한 AI 도구

- **Claude Desktop (프로젝트, Cowork)**: 기획 단계에서 아이디어 논의, 문서 구조화, 방향 설정에 활용
- **Claude Code (CLI + MCP + Agent)**: 프로젝트 전체 개발. 코드 작성, 디버깅, 아키텍처 설계, Figma 디자인, GitHub 배포까지 AI와 대화하며 진행

### 기존 방식 대비 달라진 점

- Claude Desktop의 프로젝트/Cowork를 통해 기획 문서를 작성하고 방향을 잡은 뒤, Claude Code로 바로 구현하는 흐름
- 기획 → 개발이 분리되지 않고, AI와의 대화 속에서 기획과 개발이 동시에 진행됨
- 문서(md)를 먼저 정리하고, 그 문서를 기반으로 코드를 생성하는 "문서 우선" 개발 방식

### 실제 사용한 주요 프롬프트

**1. 기획 단계 — 아이디어 및 방향 논의**
```
md 문서(개발/기획) 확인하고 추가 방안이나 해결 방안 아이디어 제공해줘,
아이디어는 최소 2가지로 내 아이디어와 다른 방향으로 제공해줘
```

**2. 기획 단계 — 보안 검토**
```
md 문서에서 보안적으로 문제 되는 점 확인해줘
```

**3. 기획 단계 — 문서 반영**
```
추천해준 아이디어중 a안으로 md문서 추가하고 정리해줘
```

**4. 개발 원칙 — 문서 우선**
```
기획/개발에 추가/수정 요청한 사항들에 대해서는 무조건 md문서 업데이트를 먼저 해줘
```

**5. 개발 단계 — 구현 지시**
```
app 으로 개발 방향 잡고 수정해야 한다는 문서부터 수정하고 개발 진행해줘
다음 개발할꺼 개발해줘 병렬로 개발해도 좋아
```

**6. 개발 단계 — 실시간 디버깅**
```
유효하지 않은 Figma 토큰입니다. 라고 뜨는데?
bpmn 렌더링 이미지가 이상하고 부족하게 나오는데 맞는거야?
```

**7. UX 방향 논의 + 즉시 구현**
```
지금 왼쪽 사이드바에 기획/디자인/개발 탭을 나누고 화면에 bpmn, claude cli로
각 롤을 가진 사람들이 작업할수 있는 보드를 만드는게 좋을꺼같은데
아이디어 있으면 UX방향 추천해줘
```

## 5. 주요 기능 설명

### 시스템 아키텍처

```
┌─────────────────────────────────────────────────────────────────────┐
│                     Design-to-Code 데스크탑 App                      │
│                     (Tauri v2 + Next.js)                            │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐  │
│  │                    Next.js Frontend (UI)                      │  │
│  │  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌───────┐ ┌───────┐  │  │
│  │  │ 기획 탭  │ │ 디자인 탭 │ │ 개발 탭  │ │대시보드│ │ 설정  │  │  │
│  │  └────┬────┘ └────┬─────┘ └────┬─────┘ └───┬───┘ └───┬───┘  │  │
│  │  ┌────┴───────────┴────────────┴────────────┴─────────┴───┐  │  │
│  │  │              AI 작업 패널 (하단 고정, 리사이즈)            │  │  │
│  │  └───────────────────────┬────────────────────────────────┘  │  │
│  └──────────────────────────┼────────────────────────────────────┘  │
│  ┌──────────────────────────┼────────────────────────────────────┐  │
│  │              Tauri Rust Backend (네이티브 레이어)               │  │
│  │  ┌──────────────┐ ┌─────┴──────┐ ┌──────────────────────┐   │  │
│  │  │ create_      │ │ figma_     │ │ Tauri Plugins        │   │  │
│  │  │ project_     │ │ get_me /   │ │ - shell (gh, claude) │   │  │
│  │  │ files        │ │ check_ /   │ │ - dialog (네이티브)   │   │  │
│  │  │ (템플릿 복사) │ │ comments   │ │ - http (Figma API)   │   │  │
│  │  └──────────────┘ └────────────┘ └──────────────────────┘   │  │
│  └───────────────────────────────────────────────────────────────┘  │
└────────────┬──────────────────┬──────────────────┬─────────────────┘
             │                  │                  │
             ▼                  ▼                  ▼
    ┌────────────────┐ ┌───────────────┐ ┌─────────────────┐
    │  Claude Code   │ │   gh CLI      │ │   Figma API     │
    │  (stream-json) │ │   (GitHub)    │ │   (reqwest)     │
    └────────┬───────┘ └───────┬───────┘ └────────┬────────┘
             ▼                 ▼                   ▼
    ┌────────────────┐ ┌───────────────┐ ┌─────────────────┐
    │  로컬 파일     │ │  GitHub       │ │  Figma          │
    │  시나리오/BPMN  │ │  Repos        │ │  디자인 파일     │
    └────────────────┘ └───────────────┘ └─────────────────┘
```

### MCP 서버 연동

```
┌──────────────────────────────────────────────────┐
│               Claude Code (로컬)                  │
│  ┌─────────────────┐  ┌───────────────────────┐  │
│  │ Figma MCP       │  │ GitHub MCP            │  │
│  │ - create_file   │  │ - create_repository   │  │
│  │ - get_design    │  │ - create_pull_request │  │
│  │ - get_screenshot│  │ - push_files          │  │
│  └────────┬────────┘  └───────────┬───────────┘  │
└───────────┼───────────────────────┼──────────────┘
            ▼                       ▼
   Figma (OAuth via MCP)   GitHub (gh auth login)
```

### 기술 스택

| 구성 요소 | 기술 | 역할 |
|-----------|------|------|
| 데스크탑 프레임워크 | Tauri v2 (Rust) | 네이티브 레이어, 파일 시스템, HTTP |
| 프론트엔드 | Next.js (TypeScript) | UI, 상태 관리 |
| 스타일링 | Tailwind CSS | 유틸리티 기반 CSS |
| AI 연동 | Claude Code CLI (stream-json) | 시나리오/BPMN/코드 생성 |
| BPMN 뷰어 | bpmn-js (NavigatedViewer) | BPMN 2.0 XML 시각화 |
| GitHub | gh CLI + GitHub MCP | Repo/PR 생성, 인증 |
| Figma | Figma MCP + REST API (reqwest) | 디자인 생성, 댓글 조회 |
| 다이얼로그 | tauri-plugin-dialog | 네이티브 확인/경고 |
| Shell | tauri-plugin-shell | gh, claude, bash, open 실행 |

### 데이터 흐름

```
[사용자 입력] → [프로젝트 생성: Rust 템플릿 복사]
    → [시나리오 작성: Claude Code → scenarios/*.md]
    → [BPMN 생성: Claude Code → bpmn/*.bpmn]
    → [Figma 생성: Figma MCP → 디자인 파일]
    → [GitHub Push: gh repo create → 3개 Repo]
    → [코드 생성: Claude Code → PR]
```

---

### 기능 1: md 규칙 문서 기반 일관된 산출물 생성

프로젝트에 미리 정의된 **규칙 문서(md)**가 모든 AI 생성 과정의 기준이 되어, 사람이 바뀌거나 반복 작업을 해도 일관된 품질의 산출물이 생성된다.

| 규칙 문서 | 역할 | 적용 대상 |
|----------|------|----------|
| `CLAUDE.md` | 프로젝트 전체 컨텍스트, 작업 규칙 | 모든 AI 작업 |
| `figma-role-guide.md` | Figma 네이밍, 레이아웃, 상태 표현, 핸드오프 규칙 | Figma 디자인 생성/수정 |
| `project.md` | 프로젝트 타입, 참여자, 연결 Repo | 파이프라인 분기 (backend-only면 Figma 스킵 등) |
| `scenarios/overview.md` | 서비스 개요, 주요 기능, 사용자 유형, 화면 목록 | 시나리오/BPMN/코드 생성 |

**작동 방식:**
- Claude Code가 작업 디렉토리에서 자동으로 `CLAUDE.md`를 읽어 컨텍스트를 파악
- Figma 디자인 시 `figma-role-guide.md`의 네이밍 규칙(`{기능명}/{상태}/{화면명}`), Auto Layout 규칙(8px 단위), 색상 스타일 규칙을 자동 준수
- BPMN 생성 시 `CLAUDE.md`의 BPMN 규칙(Swim Lane 구조, 게이트웨이, 에러 경로)을 자동 적용
- 시나리오 작성 시 `overview.md`의 서비스 구조를 참조하여 일관된 포맷으로 생성

**효과:** 규칙 문서를 한 번 정의하면, AI가 해당 규칙을 준수하여 산출물을 생성하므로 팀원 간 스타일 불일치가 방지되고, 신규 팀원 온보딩 시에도 동일한 품질이 보장된다.

### 기능 2: 시나리오 → BPMN → Figma → Code 자동화 파이프라인

```
시나리오(md) ──AI──> BPMN(xml) ──AI──> Figma(디자인) ──AI──> Code(PR)
  기획자              자동 생성          디자이너              개발자
```

시나리오 Repo를 SSoT(Single Source of Truth)로, Claude Code AI가 각 단계 산출물을 자동 생성한다.

- **시나리오 작성**: App 내 AI 패널에서 서비스 설명 입력 → `scenarios/*.md` 자동 생성 (화면 요소, 사용자 흐름, API 스펙, 에러 처리 포함)
- **BPMN 생성**: 시나리오 확정 시 Claude Code가 BPMN 2.0 XML 자동 생성 → bpmn-js로 앱 내 시각화 (Swim Lane: 사용자/Frontend/Backend/외부시스템, XOR/AND 게이트웨이, Error Event)
- **Figma 디자인**: Figma MCP로 디자인 파일 자동 생성 (Design System + 컴포넌트 + 화면), figma-role-guide.md 규칙 준수
- **코드 생성**: 시나리오 + BPMN + Figma 기반으로 코드 생성 PR 자동 생성
- **양방향 동기화**: 코드/Figma 변경 시 역방향 PR로 시나리오에 자동 반영
- **CI/CD 연동**: 시나리오 변경 시 Slack 알림(notify.yml), PR 생성 시 자동 Preview(generate-preview.yml)

**TODO App 데모 검증 결과:**

| 산출물 | 수량 | 상세 |
|--------|------|------|
| 시나리오 | 3개 | auth.md, todo-crud.md, todo-manage.md |
| BPMN | 3개 | BPMN 2.0 표준, bpmn.io 검증 통과, Swim Lane 3개 |
| Figma 화면 | 9개 | 로그인/회원가입(6개) + TODO 목록/빈상태/수정(3개) |
| Design System | 1세트 | 색상 19개, 스페이싱 13개, 텍스트 스타일 8개, 컴포넌트(Button, Input) |
| GitHub Repo | 3개 | scenarios(Push 완료), dev, demo |

### 기능 3: 역할 기반 데스크탑 워크보드 (Tauri v2)

```
┌──────────┬──────────────────────────────────────────┐
│ 사이드바  │  좌측 패널       │  우측 패널            │
│ 📋 기획   │  시나리오 목록    │  BPMN 뷰어 (bpmn-js)│
│ 🎨 디자인 │  BPMN/시나리오   │  Figma embed 프리뷰  │
│ 💻 개발   │  참조 영역       │  코드 생성 + PR      │
│ 📊 대시보드│ ────────────────┴──────────────────────│
│ ⚙️ 설정   │  AI 작업 패널 (하단, 크기 조절 가능)      │
├──────────┴──────────────────────────────────────────┤
│ 파이프라인: ● 생성 → ● 시나리오 → ● BPMN → ○ Figma  │
└─────────────────────────────────────────────────────┘
```

**기획 탭:**
- 좌측: 시나리오 파일 목록 + 내용 미리보기 + 새로고침/폴더 열기/에디터로 열기
- 우측: BPMN 파일 탭 + bpmn-js 렌더링 (NavigatedViewer — 줌/팬)
- 시나리오 파일 클릭 시 대응 BPMN 자동 선택 (auth.md → auth.bpmn)

**디자인 탭:**
- 좌측: 시나리오/BPMN 탭 전환 + 파일 미리보기
- 우측: Figma embed iframe 프리뷰 (또는 File Key 직접 입력)
- Figma `/approved v{VERSION}` 댓글 감지 (Rust `figma_get_comments` → 패턴 매칭 → 승인 배지 표시)

**개발 탭:**
- 좌측: 시나리오 + BPMN 파일 참조 목록 + 미리보기
- 우측: 코드 생성 PR / 역방향 PR 버튼 + 스트리밍 출력 + 중단 버튼
- GitHub Repo 링크 (Push 완료 시)

**AI 작업 패널 (모든 역할 탭 공통):**
- 역할별 프리셋 자동 변경 (기획: 시나리오 생성/수정/BPMN 생성, 디자인: Figma 생성/수정/승인, 개발: 코드 PR/역방향 PR/리뷰)
- 자유 입력 텍스트필드 (Enter로 실행)
- 드래그 리사이즈 (120px~600px)
- stream-json 실시간 스트리밍 (도구 실행 상세: `[Write] auth.md`, `[Bash] npm install...`)
- 실행 중단 버튼 (abortClaude)
- 출력 자동 스크롤 + 지우기 버튼

**프로젝트 관리 (대시보드):**
- 프로젝트 카드 목록 (이름, 타입, 상태, Push 상태, 생성일)
- 인라인 모달로 프로젝트 생성 (사이드바 레이아웃 유지)
- Rust 커맨드로 로컬 템플릿 자동 생성 (3개 Repo 구조 + .env + .gitignore)
- GitHub Push (`gh repo create` — 3개 Repo 자동 생성)
- 프로젝트 삭제 (Tauri 네이티브 다이얼로그 — 파일 포함 삭제 옵션)
- 프로젝트 선택 → 상단 드롭다운 + localStorage 영속화

**파이프라인 스텝퍼 (하단 바):**
- 6단계: 생성 → 시나리오 → BPMN → Figma → 개발 → 완료
- 완료(녹색), 현재(파란색 굵게), 미완료(회색)

### 기능 4: MCP 기반 토큰 없는 인증 아키텍처

| 환경 | GitHub | Figma |
|------|--------|-------|
| 로컬 Claude Code | GitHub MCP (토큰 불필요) | Figma MCP (토큰 불필요) |
| 데스크탑 App | `gh auth login` 1회 (자동 연동) | Personal Access Token (최소 권한) |
| CI (GitHub Actions) | `GITHUB_TOKEN` (기본 제공) | 불필요 |

- **GitHub**: `gh auth login` 1회 인증 → App에서 `gh auth token` 자동 획득 + `gh api user`로 사용자 정보 조회, 별도 PAT 불필요
- **Figma**: MCP가 디자인 작업 인증 처리, App에서는 댓글 조회용 최소 권한 토큰만 선택 입력
- **Figma 권한 검증**: Rust 커맨드(`figma_check_scopes`)가 4개 엔드포인트(/v1/me, /v1/files, /v1/files/comments, /v1/files/versions)를 호출하여 부족한 권한을 구체적으로 안내
- **Figma 토큰 저장**: localStorage에 암호화 없이 저장 (앱 내 연결 상태 유지)
- **CORS 우회**: Rust 백엔드(reqwest)가 Figma API를 네이티브 호출하여 브라우저 CORS 제약 회피
- **Tauri 권한 관리**: `capabilities/default.json`에서 실행 가능한 명령(gh, claude, bash, open)과 HTTP 접근 범위(api.figma.com)를 명시적으로 제한

### 기능 5: CLI 도구 + 템플릿 시스템

파이프라인 도구는 데스크탑 App 외에도 CLI와 Cowork 스킬로 접근 가능하다.

**CLI (dtc):**
```bash
dtc init                    # 인터랙티브 프로젝트 생성
dtc init --minimal          # 최소 설정 (이름, 타입, GitHub 계정만)
dtc init --full             # 전체 설정 (Figma, Slack까지)
dtc bpmn <기능명>            # 시나리오 → BPMN 생성
dtc status                  # 프로젝트 상태 (환경변수, 시나리오/BPMN 개수)
```

**템플릿 시스템:**
```
templates/
├── scenario-repo/    → {slug}-scenarios/ 로 복사
├── dev-repo/         → {slug}-dev/ 로 복사
└── demo-repo/        → {slug}-demo/ 로 복사
```
- 플레이스홀더: `{{PROJECT_NAME}}`, `{{PROJECT_SLUG}}`, `{{PROJECT_TYPE}}`, `{{PROJECT_DESCRIPTION}}`
- Rust 커맨드(`create_project_files`)가 md/yml/sh/example 파일에 치환 수행, 바이너리는 그대로 복사

**프로젝트 타입별 분기:**

| 타입 | Figma | BPMN | 개발 트리거 |
|------|-------|------|-----------|
| fullstack | O | O | Figma `/approved` 댓글 |
| frontend-only | O | O | Figma `/approved` 댓글 |
| backend-only | X | O | 시나리오 PR merge |

## 6. 시연 링크 / 실행 방법
- URL : [직접 입력]
- 실행 방법:

```bash
# 빠른 실행
cd design-to-code/app
./restart.sh

# 상세 단계
nvm use 20.18.3
cd design-to-code/app
npm install
cargo tauri dev
```

- 사전 요구사항: Node.js 20, Rust toolchain, `gh auth login` 완료, Claude Code CLI 설치

### App 사용법

1. **앱 시작** → 설정 화면에서 "GitHub 연결하기" 클릭 (gh CLI 인증 자동 활용)
2. **Figma 연결** (선택) → Personal Access Token 입력, 필요 권한 안내 표시
3. **"다음"** 클릭 → 대시보드로 이동
4. **프로젝트 생성** → "새 프로젝트" 클릭 → 이름, 타입, GitHub 계정, 폴더 입력 → 로컬에 템플릿 자동 생성
5. **기획 탭** → AI 패널에 서비스 설명 입력 → "AI로 시나리오 생성" → scenarios/*.md 자동 작성
6. **시나리오 확인** → 좌측에서 파일 클릭하면 내용 미리보기, "새로고침"으로 목록 갱신
7. **BPMN 생성** → "시나리오 확정 + BPMN 자동 생성" 클릭 → 우측 BPMN 뷰어에 렌더링
8. **디자인 탭** → Figma embed 프리뷰 확인, "승인 확인"으로 `/approved` 댓글 감지
9. **개발 탭** → "코드 생성 PR" 클릭 → Claude Code가 코드 생성 + PR 자동 생성
10. **GitHub Push** → 대시보드에서 "GitHub Push" 버튼 → `gh repo create`로 repo 생성

## 7. 아쉬운 점 / 개선 여지

- **BPMN 레이아웃 품질**: AI가 BPMN 다이어그램 위치 정보를 완벽하게 생성하지 못하는 경우가 있어 프롬프트 튜닝이 필요했다. 복잡한 프로세스에서 요소가 겹치는 현상이 간헐적으로 발생한다.
- **AI 생성 결과 품질 편차**: Claude Code의 출력이 프롬프트에 따라 품질이 달라지는 경우가 있어, 프리셋 프롬프트의 지속적인 개선이 필요하다.

## 8. 기대 효과

### 현재 구현 기반 기대 효과

- **기획/디자인/개발 간 문서 불일치 해소**: 시나리오 SSoT로 모든 산출물이 자동 파생되므로 단계 간 정보 손실이 구조적으로 방지된다.
- **변경 추적성 보장**: 양방향 PR 동기화로 어느 단계에서 변경이 발생하든 시나리오에 역방향 PR이 생성되어 Git으로 전체 이력 추적이 가능하다.
- **반복 작업 대폭 감소**: 시나리오 → BPMN → Figma → 코드까지 AI가 자동화. TODO App 데모 기준 시나리오 3개 → BPMN 3개 → Figma 9화면이 AI 지시 몇 회로 생성되었다.
- **토큰 관리 부담 최소화**: MCP 기반 인증으로 별도 토큰 발급/관리 불필요. 온보딩과 환경 설정 비용 절감.
- **역할별 최적화된 UX**: 기획자/디자이너/개발자가 각자의 탭에서 필요한 정보만 보면서 작업하여 도구 학습 비용 최소화.

### 고도화 시 추가 기대 효과 — 기존 프로젝트 Import + 도구 플러그인 시스템

**기존 프로젝트 Import:**
- GitHub Repo Import: 기존 repo를 clone하여 App에 즉시 등록 (scenarios/bpmn 자동 인식)
- Figma Import: File Key/URL로 기존 디자인 파일 연결
- 팀 합류 시나리오: repo URL만 공유하면 새 팀원이 Import → 바로 작업 시작 (토큰/환경변수 설정 최소화)

**도구 플러그인 시스템:**

현재는 GitHub + Figma에 종속되어 있지만, **어댑터 패턴 기반 플러그인 시스템**을 통해 범용 도구로 확장할 계획이다.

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

- **조직별 도구 조합 지원**: 각 팀이 사용하는 도구 조합에 맞게 파이프라인을 구성할 수 있어, 특정 벤더에 종속되지 않는 범용 솔루션으로 발전 가능
- **커스텀 플러그인**: 사내 전용 도구와의 연동도 사용자가 직접 어댑터를 등록하여 지원 가능
- **기존 파이프라인 자동화**: 기획서 작성 → 디자인 → 개발 → 배포까지의 전체 SDLC를 하나의 앱에서 관리하는 통합 플랫폼으로 확장
