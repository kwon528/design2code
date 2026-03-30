# Template 사용 후 초기 설정

이 저장소는 **Design-to-Code 파이프라인** 의 GitHub Template에서 생성되었습니다.

## 초기 설정 체크리스트

### 1. 프로젝트 정보 치환

아래 플레이스홀더를 실제 값으로 변경하세요:

```bash
# macOS
find . -type f \( -name "*.md" -o -name "*.yml" -o -name "*.sh" -o -name ".env.example" \) \
  -exec sed -i '' \
    -e 's/{{PROJECT_NAME}}/실제 프로젝트명/g' \
    -e 's/{{PROJECT_TYPE}}/fullstack/g' \
    -e 's/{{PROJECT_DESCRIPTION}}/프로젝트 설명/g' \
    -e 's/{{PROJECT_SLUG}}/project-slug/g' \
    {} +

# Linux
find . -type f \( -name "*.md" -o -name "*.yml" -o -name "*.sh" -o -name ".env.example" \) \
  -exec sed -i \
    -e 's/{{PROJECT_NAME}}/실제 프로젝트명/g' \
    -e 's/{{PROJECT_TYPE}}/fullstack/g' \
    -e 's/{{PROJECT_DESCRIPTION}}/프로젝트 설명/g' \
    -e 's/{{PROJECT_SLUG}}/project-slug/g' \
    {} +
```

### 2. 환경변수 설정

```bash
cp .env.example .env
# .env 파일을 열고 실제 값을 입력하세요
```

### 3. GitHub Secrets 설정

Repository Settings → Secrets and variables → Actions 에서 추가:

| Secret | 설명 |
|--------|------|
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `SLACK_WEBHOOK_URL` | Slack Webhook URL |
| `GH_PAT` | GitHub PAT (PR 코멘트 권한) |

### 4. CI 의존성 설치

```bash
cd .ci && npm install
```

### 5. 이 파일 삭제

설정 완료 후 이 파일을 삭제하세요:

```bash
rm .github/TEMPLATE_SETUP.md
```
