# {{PROJECT_NAME}} — 개발 Repo

Design-to-Code 파이프라인의 개발 저장소입니다.

## 파이프라인

```
시나리오 Repo (SSoT) → BPMN → Figma → 이 Repo (코드)
```

## 설정

```bash
cp .env.example .env
# 실제 값 입력
source .env
```

## 연결

- 시나리오 Repo: `$GITHUB_OWNER/$SCENARIO_REPO_NAME`
- Figma File Key: `$FIGMA_FILE_KEY`
