# 프로젝트 컨텍스트

이 파일은 Claude Code가 자동으로 읽는 컨텍스트 파일입니다.
모든 Claude Code 명령 실행 시 이 파일의 내용을 기반으로 작업합니다.

## 환경변수

```bash
source .env  # 환경변수 로드
```

| 변수 | 설명 |
|------|------|
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `GITHUB_OWNER` | GitHub Organization |
| `SCENARIO_REPO_NAME` | 시나리오 Repo 이름 |
| `GH_PAT` | GitHub PAT |
| `SLACK_WEBHOOK_URL` | 프로젝트 Slack Webhook |

## 기술 스택

> 테스트 프로젝트 시나리오 확정 후 아래 항목을 채워주세요.

- Frontend: {미정}
- Backend: {미정}
- DB: {미정}
- 패키지 매니저: {미정}
- 테스트: {미정}

## 연결된 Repo & Figma

- 시나리오 Repo: `$GITHUB_OWNER/$SCENARIO_REPO_NAME`
- Figma File Key: `$FIGMA_FILE_KEY`
- BPMN 위치: 시나리오 Repo의 `bpmn/`

## 코드 작성 규칙

1. 기존 코드 구조와 컨벤션을 유지할 것
2. BPMN Task → API 엔드포인트 1:1 매핑 참고
3. PR 본문에 어떤 Figma 버전 기준으로 작성했는지 명시
4. 새 파일 추가 시 기존 디렉토리 구조에 맞출 것
5. route handler / schema model / docstring 포함
6. 모든 외부 설정은 환경변수로 관리 (하드코딩 금지)

## 브랜치 네이밍

- Figma 반영: `auto/figma-{VERSION}-{YYYYMMDD}`
- 기능 개발: `feature/{기능명}`
- 버그 수정: `fix/{버그명}`

## PR 작성 규칙

- 참조한 Figma 버전 명시
- 변경된 파일 목록 포함
- 시나리오 변경이 필요한 경우 역방향 PR 안내

## Slack

- 프로젝트 채널: `$SLACK_CHANNEL_ID`
- 채널 구조: 프로젝트별 단일 채널 (기획/디자인/개발 인원 동일 채널)
