# 프로젝트 컨텍스트

이 파일은 Claude Code가 자동으로 읽는 컨텍스트 파일입니다.

## 환경변수

```bash
source .env  # 환경변수 로드
```

| 변수 | 설명 |
|------|------|
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `GITHUB_OWNER` | GitHub Organization |
| `SCENARIO_REPO_NAME` | 시나리오 Repo 이름 |
| `DEV_REPO_NAME` | 개발 Repo 이름 |

## 개요

이 Repo는 Design-to-Code 파이프라인의 **Demo Repo** 입니다.
시나리오 Repo의 기획 내용을 기반으로 데모/프로토타입을 관리합니다.

## 연결된 Repo

- 시나리오 Repo (SSoT): `$GITHUB_OWNER/$SCENARIO_REPO_NAME`
- 개발 Repo: `$GITHUB_OWNER/$DEV_REPO_NAME`
- Figma File Key: `$FIGMA_FILE_KEY`

## 구성 방식

> 테스트 프로젝트 시나리오 확정 후 결정 예정

추후 결정 사항:
- [ ] Demo 형태 (정적 HTML / Storybook / 인터랙티브 프로토타입 등)
- [ ] 빌드 방식
- [ ] 배포 방식 (GitHub Pages / Vercel / Cloudflare Pages 등)
- [ ] 개발 Repo와의 연동 방식 (공유 컴포넌트 여부)

## 작업 규칙

1. 시나리오 Repo의 내용과 일치하는 데모를 유지할 것
2. Figma 디자인과 시각적으로 일치할 것
3. 데모 업데이트 시 참조한 Figma 버전을 명시
