# Design-to-Code 시나리오 Repo

이 저장소는 Design-to-Code 자동화 파이프라인의 **Single Source of Truth (SSoT)** 입니다.

## 파이프라인 개요

```
시나리오 md → BPMN → Figma → Code
(기획)      (흐름)  (디자인) (개발)
```

모든 변경은 이 시나리오 Repo에서 시작하고, Figma/개발 Repo에서 변경이 발생하면 역방향 PR로 동기화합니다.

## 구조

| 디렉토리 | 설명 |
|---------|------|
| `scenarios/` | 기능별 시나리오 문서 |
| `bpmn/` | BPMN 프로세스 다이어그램 (Claude Code 자동 생성, bpmn.io로 확인) |
| `scripts/` | 역할별 Claude Code 실행 스크립트 |
| `.github/workflows/` | GitHub Actions 워크플로우 |
| `.ci/scripts/` | PR Preview 생성 CI 스크립트 |

## 설정

### 1. 환경변수

```bash
cp .env.example .env
# .env 파일에 실제 값 입력
source .env
```

### 2. Claude Code 설치

```bash
npm install -g @anthropic-ai/claude-code
claude  # Team 계정 로그인
```

### 3. 역할별 실행

| 역할 | 스크립트 | 예시 |
|------|---------|------|
| 기획자 | `./scripts/generate-bpmn.sh` | `./scripts/generate-bpmn.sh login` |
| 디자이너 | `./scripts/figma-update.sh` | `./scripts/figma-update.sh` |
| 개발자 | `./scripts/generate-pr.sh` | `./scripts/generate-pr.sh v1.2` |
| 역방향 | `./scripts/scenario-pr.sh` | `./scripts/scenario-pr.sh figma v1.1 v1.2` |

## 프로젝트 타입

`project.md`에서 확인. `fullstack` / `frontend-only` / `backend-only`

## Slack 채널

프로젝트별 단일 채널 운영. 기획/디자인/개발 인원이 같은 채널에서 소통합니다.

## GitHub Secrets 등록

| Key | 설명 |
|-----|------|
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `SLACK_WEBHOOK_URL` | 프로젝트 채널 Webhook |
| `GH_PAT` | GitHub PAT (PR 코멘트 권한) |
