# Design-to-Code 파이프라인 도구

시나리오 기획 → BPMN 프로세스 흐름 → Figma 디자인 → 코드 개발까지의 자동화 파이프라인을 프로젝트 단위로 관리하는 도구 모음입니다.

## 파이프라인 구조

```
시나리오 md → BPMN → Figma → Code
(기획)      (흐름)  (디자인) (개발)
```

각 단계를 Claude Code로 연결하고, 수정 발생 시 양방향 PR로 동기화합니다. 시나리오 Repo가 Single Source of Truth (SSoT)입니다.

## 사용 방법 (3가지)

### 1. CLI 도구 (`dtc`)

터미널에서 직접 프로젝트를 생성하고 관리합니다.

```bash
# PATH에 추가
export PATH="$PATH:/path/to/design-to-code/cli"

# 새 프로젝트 생성 (인터랙티브)
dtc init

# 최소 설정으로 빠르게 생성
dtc init --minimal

# 전체 설정 (Figma, GitHub 한번에)
dtc init --full

# 시나리오 → BPMN 생성 (프로젝트 내에서)
dtc bpmn login

# 프로젝트 상태 확인
dtc status
```

### 2. Cowork Skill

Cowork에서 자연어로 프로젝트를 생성합니다. `skill/SKILL.md` 를 Cowork 스킬로 등록하면 "새 프로젝트 만들어줘" 같은 요청으로 자동 생성됩니다.

### 3. App (데스크탑)

로컬에 설치하여 프로젝트를 관리합니다. GitHub OAuth로 시작, Figma OAuth 연결(선택).

```bash
cd design-to-code/app
npm install && npm run tauri dev
```

기능:
- 파이프라인 상태 대시보드
- GitHub/Figma 연동 (OAuth — 토큰 수동 관리 불필요)
- 프로젝트 생성/관리
- 변경 알림

### 4. GitHub Template

`templates/scenario-repo/` 를 GitHub에서 Template Repository로 설정하면 "Use this template" 버튼으로 시나리오 Repo를 바로 복사할 수 있습니다. 복사 후 `.github/TEMPLATE_SETUP.md` 의 체크리스트를 따라 초기 설정합니다.

## 프로젝트 타입

| 타입 | Figma | BPMN | 개발 노티 트리거 |
|------|-------|------|----------------|
| fullstack | O | O | Figma `/approved {VERSION}` 댓글 |
| frontend-only | O | O | Figma `/approved {VERSION}` 댓글 |
| backend-only | X | O | 시나리오 PR main merge |

## 생성되는 프로젝트 구조

```
{project}/
├── {slug}-scenarios/     ← 시나리오 Repo (SSoT)
│   ├── CLAUDE.md         ← Claude Code 컨텍스트
│   ├── project.md        ← 프로젝트 설정
│   ├── scenarios/        ← 시나리오 md
│   ├── bpmn/             ← BPMN XML (자동 생성)
│   ├── figma-role-guide.md
│   ├── scripts/          ← 자동화 스크립트
│   ├── .github/workflows/← CI (PR Preview)
│   ├── .ci/              ← CI 스크립트
│   └── .env
├── {slug}-dev/           ← 개발 Repo
└── {slug}-demo/          ← Demo Repo
```

## 디렉토리 구조

```
design-to-code/
├── README.md             ← 이 파일
├── cli/
│   └── dtc               ← CLI 도구
├── skill/
│   └── SKILL.md          ← Cowork 스킬
├── app/                  ← 데스크탑 관리 앱 (Tauri + Next.js)
├── templates/
│   ├── scenario-repo/    ← 시나리오 Repo 템플릿 (플레이스홀더 포함)
│   ├── dev-repo/         ← 개발 Repo 템플릿
│   └── demo-repo/        ← Demo Repo 템플릿
└── examples/
    └── todo-app/         ← TODO App 예시 프로젝트
```

## 의존성

- Claude Code (Team 계정) — `npm install -g @anthropic-ai/claude-code`
- Node.js — CI 스크립트용
- bpmn.io — BPMN 뷰어 (브라우저)

## 설정 모드

프로젝트 생성 시 두 가지 모드를 선택할 수 있습니다:

**최소 설정**: 프로젝트명, 타입, GitHub Org만 입력하고 나중에 .env를 채움
**전체 설정**: Figma, Slack, GitHub까지 한번에 설정

## 역할별 워크플로우

| 역할 | 주요 작업 | 트리거 |
|------|----------|--------|
| 기획자 | 시나리오 작성 → BPMN 생성 | 수동 |
| 디자이너 | BPMN + 시나리오 → Figma 업데이트 | 시나리오 변경 알림 (Slack / App / GitHub Notification) |
| 개발자 | Figma + BPMN → 코드 생성 PR | Figma `/approved` 댓글 |
