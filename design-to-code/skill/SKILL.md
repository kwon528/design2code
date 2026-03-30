---
name: design-to-code
description: "Design-to-Code 파이프라인 프로젝트 생성기. 시나리오 기획 → BPMN → Figma → 코드 개발까지의 자동화 파이프라인을 위한 프로젝트를 생성합니다. '새 프로젝트 만들어줘', 'Design-to-Code 프로젝트 시작', 'DTC 프로젝트 생성', '시나리오 기반 프로젝트 세팅' 등의 요청에 이 스킬을 사용하세요. fullstack, frontend-only, backend-only 타입을 지원하며 최소/전체 설정 모드를 선택할 수 있습니다."
---

# Design-to-Code 프로젝트 생성 스킬

이 스킬은 Design-to-Code 자동화 파이프라인을 위한 프로젝트 구조를 생성합니다.

## 파이프라인 개요

```
시나리오 md → BPMN → Figma → Code
(기획)      (흐름)  (디자인) (개발)
```

각 단계를 Claude Code로 연결하고, 수정 시 양방향 PR로 동기화합니다.

## 프로젝트 생성 워크플로우

### 1단계: 사용자에게 설정 모드 확인

AskUserQuestion 도구를 사용하여 아래 정보를 수집합니다:

**필수 (최소 설정)**:
- 프로젝트 이름
- 프로젝트 타입: fullstack / frontend-only / backend-only
- 프로젝트 설명 (한 줄)
- GitHub Organization 이름

**선택 (전체 설정)**:
- Figma File Key, Figma Personal Access Token
- GitHub PAT (PR 코멘트 권한)
- Slack 채널 ID, Slack Webhook URL
- 개발 Repo 이름 (기본값: {slug}-dev)
- Demo Repo 이름 (기본값: {slug}-demo)

### 2단계: 프로젝트 생성

CLI 도구를 사용하여 프로젝트를 생성합니다:

```bash
# CLI 도구 경로 (이 스킬의 상위 디렉토리 기준)
DTC_CLI="<skill-parent>/cli/dtc"

# 최소 설정
echo -e "{name}\n{slug}\n{type_number}\n{description}\n{github_org}" | "$DTC_CLI" init --minimal

# 전체 설정은 --full 플래그 사용
```

또는 템플릿을 직접 복사하여 수동으로 생성할 수도 있습니다:

```bash
TEMPLATE_DIR="<skill-parent>/templates"
TARGET_DIR="./{project-slug}"

mkdir -p "$TARGET_DIR"
cp -r "$TEMPLATE_DIR/scenario-repo" "$TARGET_DIR/{slug}-scenarios"
cp -r "$TEMPLATE_DIR/dev-repo" "$TARGET_DIR/{slug}-dev"
cp -r "$TEMPLATE_DIR/demo-repo" "$TARGET_DIR/{slug}-demo"
```

플레이스홀더 치환이 필요합니다:
- `{{PROJECT_NAME}}` → 프로젝트 이름
- `{{PROJECT_TYPE}}` → fullstack / frontend-only / backend-only
- `{{PROJECT_DESCRIPTION}}` → 프로젝트 설명
- `{{PROJECT_SLUG}}` → 폴더명 (소문자, 하이픈 구분)

### 3단계: Figma 파일 자동 생성

프로젝트 타입이 `fullstack` 또는 `frontend-only`인 경우, Figma MCP를 통해 디자인 파일을 자동 생성합니다:

1. Figma MCP의 `create_new_file` 도구 호출 (fileName: 프로젝트명, planKey: `team::1475764062852978134`, editorType: `design`)
2. 반환된 `file_key`를 `.env`의 `FIGMA_FILE_KEY`에 자동 저장
3. Figma URL을 프로젝트 메타데이터에 기록

`backend-only` 타입은 Figma 파일 생성을 건너뜁니다.

### 4단계: 생성 결과 안내

생성 후 사용자에게 다음 단계를 안내합니다:

1. `.env` 파일에 환경변수 설정 (최소 설정인 경우)
2. `scenarios/` 폴더에 시나리오 작성
3. Claude Code로 BPMN 생성
4. Figma 파일 URL 공유 (자동 생성된 경우)

## 프로젝트 타입별 차이

| 타입 | Figma | BPMN | 개발 노티 트리거 |
|------|-------|------|----------------|
| fullstack | O | O | Figma `/approved {VERSION}` 댓글 |
| frontend-only | O | O | Figma `/approved {VERSION}` 댓글 |
| backend-only | X | O | 시나리오 PR main merge |

## 생성되는 구조

```
{project-slug}/
├── {slug}-scenarios/    ← 시나리오 Repo (SSoT)
│   ├── CLAUDE.md        ← Claude Code 컨텍스트
│   ├── project.md       ← 프로젝트 설정
│   ├── scenarios/       ← 시나리오 md 파일
│   ├── bpmn/            ← 생성된 BPMN XML
│   ├── scripts/         ← 자동화 스크립트
│   ├── .github/workflows/  ← CI/CD
│   └── .env             ← 환경변수
├── {slug}-dev/          ← 개발 Repo
│   └── CLAUDE.md
└── {slug}-demo/         ← Demo Repo
    ├── CLAUDE.md
    └── README.md
```

## 역할별 Claude Code 사용법

생성된 프로젝트에서 각 역할이 사용하는 주요 명령어:

- **기획자**: 시나리오 작성 → `dtc bpmn {기능명}` 으로 BPMN 생성
- **디자이너**: BPMN + 시나리오 기반으로 Figma 업데이트
- **개발자**: Figma + BPMN + 시나리오 기반으로 코드 생성 PR

## 환경변수

모든 외부 설정은 환경변수로 관리합니다 (하드코딩 금지):

| 변수 | 설명 |
|------|------|
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `GITHUB_OWNER` | GitHub 계정 (Organization 또는 개인) |
| `DEV_REPO_NAME` | 개발 Repo 이름 |
| `DEMO_REPO_NAME` | Demo Repo 이름 |
| `SLACK_CHANNEL_ID` | Slack 채널 ID |
| `SLACK_WEBHOOK_URL` | Slack Webhook URL |
| `GH_PAT` | GitHub PAT |
