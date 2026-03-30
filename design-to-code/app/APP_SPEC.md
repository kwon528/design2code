# Design-to-Code App 기능 정의서

## 개요

Design-to-Code 파이프라인을 관리하는 데스크탑 앱 (Tauri + Next.js).
기획자/디자이너/개발자가 각자의 역할에 맞게 파이프라인을 진행하고, Claude Code를 통해 AI와 협업한다.

## 파이프라인 단계 정의

### 필수 단계 (자동 또는 강제)

| # | 단계 | 처리 방식 | 설명 |
|---|------|----------|------|
| 1 | 프로젝트 생성 | 사용자 입력 | 이름, 슬러그, 타입, GitHub 계정, 폴더 |
| 2 | 시나리오 템플릿 생성 | **자동** | 프로젝트 생성 시 로컬에 템플릿 복사 + 플레이스홀더 치환 |
| 3 | 시나리오 작성 | 사용자 (AI 보조) | AI 패널에서 시나리오 생성 요청 or 직접 작성 |
| 4 | BPMN 생성 | **자동** | 시나리오 확정 시 Claude Code로 자동 생성 |
| 5 | BPMN 검증 | **자동** | BPMN 2.0 표준 검증, Swim Lane 구조 확인 |
| 6 | Figma 파일 생성 | **자동** | 프로젝트 타입이 fullstack/frontend-only면 Figma MCP로 자동 생성 |
| 7 | 코드 생성 PR | 사용자 버튼 | Figma 승인 후 사용자가 "코드 생성" 클릭 → Claude Code |
| 8 | 역방향 PR | 사용자 버튼 | 코드/Figma 변경 시 시나리오에 반영하는 PR 생성 |

### 선택 단계

| # | 단계 | 처리 방식 | 조건 |
|---|------|----------|------|
| A | GitHub Push | 사용자 버튼 | 로컬 프로젝트를 GitHub에 push |
| B | Figma 디자인 작업 | 사용자 (AI 보조) | Claude Code + Figma MCP로 화면 설계 |
| C | Figma 승인 (/approved) | 사용자 확인 | 디자이너가 Figma에 댓글 → App에서 감지 |
| D | Slack 노티 | 선택 | SLACK_WEBHOOK_URL 설정 시 활성화 |

### 프로젝트 타입별 차이

| 단계 | fullstack | frontend-only | backend-only |
|------|-----------|---------------|--------------|
| Figma 파일 생성 | **자동** | **자동** | **스킵** |
| Figma 디자인 | 선택 | 선택 | 스킵 |
| Figma 승인 대기 | 필수 | 필수 | 스킵 |
| 코드 생성 트리거 | Figma 승인 후 | Figma 승인 후 | 시나리오 완료 후 |

## UX 레이아웃: 역할 기반 워크보드

### 전체 구조 (3-패널 IDE 스타일)

```
┌─────────────────────────────────────────────────────────┐
│ Design to Code          [프로젝트명 ▼]    GitHub ✓ Figma ✓ │
├──────────┬──────────────────────────────────────────────┤
│          │                                              │
│  📋 기획  │  ┌─────────────────┬──────────────────────┐  │
│          │  │  좌측 패널        │  우측 패널            │  │
│  🎨 디자인│  │  (역할별 변경)    │  (역할별 변경)       │  │
│          │  │                 │                      │  │
│  💻 개발  │  │                 │                      │  │
│          │  │                 │                      │  │
│  ─────── │  ├─────────────────┴──────────────────────┤  │
│  📊 대시보드│ │  AI 작업 패널 (하단 고정)                 │  │
│  ⚙️ 설정  │  │  [프리셋 버튼] [자유 입력]  [출력 스트리밍]│  │
│          │  └────────────────────────────────────────┘  │
├──────────┴──────────────────────────────────────────────┤
│  파이프라인: ● 생성 → ● 시나리오 → ● BPMN → ○ Figma → ○ 개발 │
└─────────────────────────────────────────────────────────┘
```

### 사이드바 메뉴

| 메뉴 | 설명 |
|------|------|
| 📋 기획 | 시나리오 편집 + BPMN 뷰어 |
| 🎨 디자인 | BPMN/시나리오 참조 + Figma 프리뷰 |
| 💻 개발 | 시나리오/BPMN/Figma 참조 + 코드 생성 |
| 📊 대시보드 | 프로젝트 목록, 생성, Push, 삭제 |
| ⚙️ 설정 | GitHub/Figma 연결 관리 |

### 역할별 탭 내용

#### 📋 기획 탭
- **좌측**: 시나리오 파일 목록 + 내용 미리보기 (md 렌더링)
- **우측**: BPMN 뷰어 (bpmn-js로 렌더링)
- **하단 AI**: 프리셋 — "시나리오 생성", "시나리오 수정", "BPMN 생성"
- **자동화**: 시나리오 확정 → BPMN 자동 생성

#### 🎨 디자인 탭
- **좌측**: BPMN 뷰어 + 시나리오 요약
- **우측**: Figma 프리뷰 (embed iframe 또는 스크린샷)
- **하단 AI**: 프리셋 — "Figma 디자인 생성", "화면 수정", "승인 확인"
- **자동화**: /approved 댓글 감지

#### 💻 개발 탭
- **좌측**: 시나리오 + BPMN 참조 (읽기 전용)
- **우측**: Figma 프리뷰 + 코드 생성 결과
- **하단 AI**: 프리셋 — "코드 생성 PR", "역방향 PR", "코드 리뷰"

### 공통 요소
- **상단 바**: 프로젝트 선택 드롭다운, GitHub/Figma 연결 상태 배지
- **하단 바**: 파이프라인 진행 상태 (미니 스텝퍼)
- **AI 패널**: 모든 탭에서 하단 고정, 역할별 프리셋 자동 변경, 스트리밍 출력

## 화면 상세

### 1. 연결 화면 (초기 설정)
- GitHub 연결하기 (gh CLI 인증 활용)
- Figma 연결하기 (Personal Access Token, 선택)
  - 필요 권한: User data (Read), File content (Read), File comments (Read/Write), File versions (Read)
- "다음" 버튼 (GitHub 연결 필수)
- localStorage에 상태 저장

### 2. 대시보드 (사이드바 📊)
- 프로젝트 카드 목록 (이름, 타입, 상태, Push 상태)
- "+ 새 프로젝트" 버튼
- GitHub Push / 삭제 (파일 포함 삭제 옵션 — Tauri 네이티브 다이얼로그)

### 3. 프로젝트 생성
- 입력: 프로젝트 이름, 슬러그, 타입, 설명, GitHub 계정, 폴더
- 폴더 선택: Tauri 네이티브 다이얼로그
- 생성 시: 로컬 템플릿 자동 복사 + 플레이스홀더 치환
- 생성될 구조 미리보기

### 4. BPMN 뷰어
- bpmn-js 라이브러리로 BPMN XML 렌더링
- Swim Lane, 게이트웨이, 에러 경로 시각화
- 시나리오 파일 선택 시 해당 BPMN 표시
- BPMN 파일이 없으면 "BPMN 생성" 버튼 표시

## 자동화 흐름 상세

### 프로젝트 생성 시 자동 실행
1. 로컬 폴더 생성 (`{path}/{slug}/`)
2. 템플릿 복사 (`{slug}-scenarios`, `{slug}-dev`, `{slug}-demo`)
3. 플레이스홀더 치환
4. .env, .gitignore 생성

### 시나리오 → BPMN 자동 생성
1. 기획 탭에서 "시나리오 확정" 클릭
2. Claude Code 실행: scenarios/*.md → bpmn/*.bpmn
3. BPMN 뷰어에 실시간 표시
4. 파이프라인 상태 자동 업데이트

### Figma 승인 감지 (Figma 토큰 연결 시)
1. 디자인 탭에서 "승인 확인" 버튼 또는 자동 폴링
2. Figma API로 댓글 조회
3. `/approved v{VERSION}` 패턴 매칭
4. 매칭되면 개발 탭 활성화

### 코드 생성 (사용자 트리거)
1. 개발 탭에서 "코드 생성 PR" 클릭
2. Claude Code 실행: 시나리오 + BPMN + Figma → 코드 생성 → PR
3. PR URL 표시

## 기술 스택

| 구성 | 기술 |
|------|------|
| 프레임워크 | Tauri v2 + Next.js |
| UI | Tailwind CSS |
| AI 연동 | Claude Code CLI (`claude -p --output-format stream-json`) |
| BPMN 뷰어 | bpmn-js |
| GitHub | gh CLI (Tauri shell) + GitHub MCP |
| Figma | Figma REST API (토큰) + Figma MCP (Claude Code) |
| 다이얼로그 | tauri-plugin-dialog (네이티브) |
| HTTP | reqwest (Rust) |
| 저장 | localStorage (프로젝트 메타데이터) |

## 인증

| 서비스 | 방식 | 토큰 관리 |
|--------|------|----------|
| GitHub | gh CLI (`gh auth login`) | 자동 (keyring) |
| Figma | Personal Access Token | App에서 입력, localStorage 저장 |

## 우선순위

### Phase 1 (MVP) — 완료
- [x] 연결 화면 (GitHub gh CLI / Figma Personal Access Token)
- [x] 대시보드 (프로젝트 카드 목록, Push 상태, 삭제 + 파일 삭제)
- [x] 프로젝트 생성 (로컬 폴더 + 템플릿 자동 복사 + 플레이스홀더 치환)
- [x] GitHub Push (대시보드 버튼 → gh repo create)
- [x] 프로젝트 상세 페이지 (파이프라인 스텝퍼)
- [x] 단계별 액션 카드 (AI 시나리오 생성, 폴더 열기, BPMN 생성 등)
- [x] Figma 토큰 권한 검증
- [x] localStorage 상태 유지

### Phase 2 (Claude Code 연동 + UX 개선) — 진행 중
- [x] Claude Code CLI 연동 (bash -c, stream-json, 스트리밍 출력)
- [x] AI 작업 패널 UI (프리셋 버튼, 자유 입력, 터미널 출력)
- [x] AI 시나리오 생성 (프롬프트 입력 → scenarios/*.md 자동 작성)
- [x] 시나리오 요약 보기
- [x] **UX 전환: 역할 기반 사이드바 레이아웃** (기획/디자인/개발/대시보드/설정)
- [x] **BPMN 뷰어** (bpmn-js 렌더링 + 파일 목록 + 시나리오 자동 매칭)
- [x] **BPMN 생성 버그 수정** (시나리오 없을 때 에러 + 다이어그램 정보 프롬프트 개선)
- [x] 코드 생성 PR 버튼 (DevView — generateCode + 스트리밍 + 중단)
- [x] 역방향 PR 버튼 (DevView — runClaude 직접 호출)
- [x] AI 패널 크기 조절 (드래그 리사이즈)
- [x] AI 실행 중단 버튼 (abortClaude)
- [x] 도구 실행 상세 표시 (파일명, 명령어, 결과 미리보기)

### Phase 3 (디자인 연동)
- [x] Figma 프리뷰 (DesignView — embed iframe + File Key 입력)
- [x] Figma /approved 댓글 감지 (Rust 커맨드 + checkFigmaApproval + 승인 배지)
- [x] Figma 토큰 localStorage 저장 (SettingsView → types.ts token 필드)
- [x] 대시보드 프로젝트 생성 인라인 모달 (사이드바 레이아웃 유지)
- [x] Figma 디자인 AI 수정 요청 (DesignView — 프리셋 + 자유 입력 + 스트리밍 + iframe 자동 새로고침)
- [x] Figma 파일 연결 (DesignView — File Key 수동 입력 또는 URL에서 자동 추출. 자동 생성은 대화형 Claude Code 세션에서만 가능 — `claude -p`에서 Figma 클라우드 MCP OAuth 미지원)

### Phase 4 (고급 기능)
- [x] Monaco Editor 임베드 (PlanningView — 시나리오 파일 직접 편집, Ctrl+S 저장)
- [x] 활동 타임라인 (대시보드 — 프로젝트 생성/Push/삭제 자동 기록, 상대 시간 표시)
- [x] 프로젝트별 AI 세션 유지 (프로젝트 전환해도 출력/상태 보존, 동시 실행 가능)
- [x] 파일 탐색기 (PlanningView — 트리 뷰, 폴더 접기/펼치기, 파일 아이콘)
- [x] 터미널 출력 패널 (AiPanel — xterm.js + fallback div)
- [x] 멀티 프로젝트 동시 관리 (TopBar 탭 — 열기/닫기/전환 + localStorage 영속화)

### Phase 5 (기존 프로젝트 Import)

진행 중인 프로젝트에 새 팀원이 합류하거나, 기존 자산을 App으로 가져올 때 사용.

- [x] **GitHub Repo Import** — `gh repo clone` + 디렉토리 구조 분석 + 파이프라인 상태 자동 판별
- [x] **Figma Import** — File Key 또는 URL 입력 → 자동 추출/저장
- [x] **Import 마법사** — 4단계 모달 (GitHub Clone → Figma 연결 → 확인 → 완료)
- [x] **팀 합류 시나리오** — repo URL 공유 → Import → 바로 작업 시작

### Phase 6 (핵심 — 앱 내 대화형 터미널 임베드)

앱 안에서 대화형 Claude Code 세션을 직접 임베드하여, 모든 AI 작업(기획/디자인/개발)을 앱 내에서 수행.
현재는 `claude -p` (print 모드)로 AI를 호출하지만, 클라우드 MCP (Figma 등)는 대화형 세션에서만 동작하므로
외부 Terminal.app을 여는 브릿지 방식으로 우회 중. 이를 앱 내 임베드로 전환하면 모든 MCP를 앱 안에서 사용 가능.

#### 배경: 현재 구조의 한계
- `claude -p`: 앱 내 스트리밍 가능, 하지만 **클라우드 MCP 사용 불가** (Figma, Slack 등)
- 대화형 `claude`: 클라우드 MCP 사용 가능, 하지만 **TUI 전용 → 앱 내 제어 불가**
- 현재 우회: Figma 작업만 Terminal.app으로 분리 (FigmaMcpBridge) → UX 분산

#### 목표 구조
```
┌─ App ──────────────────────────────────────────────────┐
│                                                        │
│  기획/디자인/개발 탭                                     │
│    ↓ AI 작업 요청                                       │
│    ↓                                                   │
│  ┌─ 임베드 대화형 터미널 (PTY + xterm.js) ─────────────┐ │
│  │  claude (대화형 세션)                                │ │
│  │  ├── 클라우드 MCP: Figma ✓, Slack ✓, 등            │ │
│  │  ├── 로컬 MCP: GitHub ✓                            │ │
│  │  ├── 기본 도구: Read, Write, Edit, Bash ✓          │ │
│  │  └── 스트리밍 출력 → xterm.js 렌더링               │ │
│  └─────────────────────────────────────────────────────┘ │
│                                                        │
│  외부 Terminal.app 불필요, 모든 AI 작업 앱 안에서 완결    │
└────────────────────────────────────────────────────────┘
```

#### 구현 항목
- [ ] PTY 할당 (Rust `portable-pty` 크레이트 또는 Tauri PTY 플러그인)
- [ ] PTY ↔ xterm.js 연결 (stdin/stdout 양방향 스트리밍)
- [ ] 대화형 `claude` 세션 수명 관리 (시작, 유지, 재연결, 종료)
- [ ] 앱에서 프롬프트 전송 → PTY stdin 쓰기 → Claude 실행 → xterm.js 출력
- [ ] 세션 공유: 기획/디자인/개발 탭이 동일 세션 재사용 (또는 탭별 세션)
- [ ] 기존 `claude -p` 호출 (`claude.ts`) → PTY 기반으로 전환
- [ ] FigmaMcpBridge (Terminal.app 우회) → 임베드 터미널로 대체

#### 기대 효과
- **모든 클라우드 MCP** (Figma, Slack, Linear 등)를 앱 내에서 바로 사용
- **UX 통합**: 외부 터미널 전환 없이 앱 안에서 모든 AI 작업 완결
- **세션 유지**: 대화 맥락 유지, MCP 재연결 불필요
- **기존 AiPanel/TerminalOutput 재사용**: xterm.js 이미 통합됨

### Phase 7 (고도화 — 도구 플러그인 시스템)
- [ ] 프로젝트 생성 시 도구 선택 UI (드롭다운)
- [ ] 어댑터 패턴으로 도구 추상화 (동일 인터페이스, 다른 구현)
- [ ] 소스 관리: GitHub / GitLab / Bitbucket
- [ ] 디자인: Figma / Sketch / Adobe XD / Penpot
- [ ] 커뮤니케이션: Slack / Teams / Discord / Notion
- [ ] CI/CD: GitHub Actions / Jenkins / CircleCI
- [ ] 프로젝트 관리: Jira / Linear / Notion
- [ ] 커스텀 플러그인 등록 (사용자가 직접 어댑터 추가)
