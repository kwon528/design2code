# {{PROJECT_NAME}} — 시나리오 Repo

이 저장소는 **{{PROJECT_NAME}}** 프로젝트의 Design-to-Code 파이프라인 **Single Source of Truth (SSoT)** 입니다.

## 파이프라인

```
시나리오 md → BPMN → Figma → Code
(기획)      (흐름)  (디자인) (개발)
```

## 설정

```bash
cp .env.example .env
# .env 파일에 실제 값 입력
source .env
```

```bash
npm install -g @anthropic-ai/claude-code
claude  # Team 계정 로그인
```

## 역할별 실행

| 역할 | 스크립트 | 예시 |
|------|---------|------|
| 기획자 | `./scripts/generate-bpmn.sh` | `./scripts/generate-bpmn.sh {기능명}` |
| 디자이너 | `./scripts/figma-update.sh` | `./scripts/figma-update.sh` |
| 개발자 | `./scripts/generate-pr.sh` | `./scripts/generate-pr.sh v1.2` |
| 역방향 | `./scripts/scenario-pr.sh` | `./scripts/scenario-pr.sh figma v1.1 v1.2` |

## GitHub Secrets

| Key | 설명 |
|-----|------|
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `SLACK_WEBHOOK_URL` | 프로젝트 채널 Webhook |
| `GH_PAT` | GitHub PAT |
