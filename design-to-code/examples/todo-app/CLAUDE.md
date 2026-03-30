# 프로젝트 컨텍스트

이 파일은 Claude Code가 자동으로 읽는 컨텍스트 파일입니다.
모든 Claude Code 명령 실행 시 이 파일의 내용을 기반으로 작업합니다.

## 환경변수

이 프로젝트는 환경변수로 외부 설정을 관리합니다.
`.env.example` 파일을 참고하여 실행 전 환경변수를 export 하세요.

```bash
source .env  # 또는 개별 export
```

| 변수 | 설명 | 예시 |
|------|------|------|
| `FIGMA_FILE_KEY` | Figma 파일 키 (URL의 /design/{이값}/) | `abc123XYZ` |
| `FIGMA_TOKEN` | Figma Personal Access Token | `figd_...` |
| `GITHUB_OWNER` | GitHub Organization 이름 | `parametacorp` |
| `DEV_REPO_NAME` | 개발 Repo 이름 | `dev-repo` |
| `DEMO_REPO_NAME` | Demo Repo 이름 | `demo-repo` |
| `SLACK_CHANNEL_ID` | 프로젝트 Slack 채널 ID | `C0123456789` |
| `SLACK_WEBHOOK_URL` | 프로젝트 Slack Webhook URL | `https://hooks.slack.com/...` |
| `GH_PAT` | GitHub PAT (PR 코멘트 권한) | `ghp_...` |

## 프로젝트 개요

Design-to-Code 자동화 파이프라인의 **시나리오 Repo (SSoT)** 입니다.
시나리오 기획 → BPMN 프로세스 흐름 → Figma 디자인 → 코드 개발까지
각 단계를 Claude Code로 연결하고, 수정사항 발생 시 양방향 PR로 동기화합니다.

## 프로젝트 타입

`project.md` 파일에서 현재 프로젝트 타입을 확인하세요.

| 타입 | Figma | BPMN | 개발 노티 트리거 |
|------|-------|------|----------------|
| fullstack | O | O | Figma `/approved {VERSION}` 댓글 |
| frontend-only | O | O | Figma `/approved {VERSION}` 댓글 |
| backend-only | X | O | 시나리오 PR main merge |

## 정보 레이어 구조

```
시나리오 md   → 기능 기술 (텍스트)
     ↓
   BPMN       → 프로세스 흐름 (순서 / 분기 / 병렬 / 예외)
     ↓
   Figma      → UI 화면 디자인
     ↓
   Code       → Frontend / Backend
```

## Figma

- File Key: `$FIGMA_FILE_KEY` 환경변수 참조
- Role 가이드: ./figma-role-guide.md
- 버전 관리: Version History 방식
- 버전 이름 형식: `v{버전} - {화면명} {작업내용}`
- approved 처리: Figma 댓글에 `/approved v{버전}`
- embed 권한: 공개 (팀 외부에서도 접근 가능)

## BPMN

- 위치: ./bpmn/
- 생성 방식: Claude Code 실행으로 수동 생성
- 뷰어 도구: bpmn.io
- 직접 편집 금지: 시나리오 md 수정 → Claude Code로 재생성
- 참조 용도: Figma 업데이트 / 코드 생성 / PR Preview 시 컨텍스트로 활용
- Swim Lane 구조: 사용자 / Frontend / Backend / 외부시스템

### BPMN 생성 규칙

- BPMN 2.0 표준 준수
- XOR 게이트웨이: 조건 분기
- AND 게이트웨이: 병렬 처리
- Error Event: 예외 경로
- 파일명: `bpmn/{기능명}.bpmn` (시나리오 md 파일명과 동일)

## 연결된 Repo

- 개발 Repo: `$GITHUB_OWNER/$DEV_REPO_NAME`
- Demo Repo: `$GITHUB_OWNER/$DEMO_REPO_NAME`
  - Demo Repo 구성 방식은 테스트 프로젝트 시나리오 확정 후 결정

## 기술 스택

- 개발 Repo 기술 스택은 테스트 프로젝트 시나리오 확정 후 결정
- 확정 시 개발 Repo의 CLAUDE.md에 기술 스택 섹션 업데이트 필요

## Slack

- 프로젝트 채널: `$SLACK_CHANNEL_ID`
- 채널 구조: **프로젝트별 단일 채널** (기획/디자인/개발 인원이 같은 채널에 구성)
- Webhook: `$SLACK_WEBHOOK_URL`

## Repo 구조

```
scenario-repo/
├── .env.example                 # 환경변수 목록 및 설명
├── project.md                   # 프로젝트 타입 명시
├── figma-role-guide.md          # Figma 작성 규칙 (Claude 최적화)
├── CLAUDE.md                    # 이 파일 (Claude Code 컨텍스트)
├── README.md
├── scenarios/
│   ├── overview.md              # 전체 서비스 개요
│   └── {기능명}.md              # 기능별 시나리오
├── bpmn/                        # Claude Code가 자동 생성 (직접 편집 금지)
│   ├── {기능명}.bpmn
│   └── README.md
├── requirements/
│   └── link-to-google-sheets
├── scripts/
│   ├── figma-update.sh          # 디자이너용
│   ├── generate-bpmn.sh         # 기획자/디자이너용
│   ├── generate-pr.sh           # 개발자용
│   └── scenario-pr.sh           # 역방향 PR용
└── .github/
    └── workflows/
        ├── notify.yml           # 시나리오 변경 → Slack 노티
        └── generate-preview.yml # PR Preview 자동 생성
```

## 작업 규칙

1. 시나리오 수정 후 반드시 BPMN 재생성 → Figma 업데이트 순서 준수
2. 역방향 PR 생성 시 변경 이유를 PR 본문에 명시
3. BPMN은 직접 편집하지 않고 항상 Claude Code로 재생성
4. 시나리오 md의 기능 명칭과 Figma 컴포넌트 이름을 일치시킬 것
5. PR 본문에 참조한 Figma 버전을 반드시 명시
6. 모든 외부 설정은 환경변수로 관리 (하드코딩 금지)

## Cloudflare Pages 전환 기준

PR Preview를 GitHub Pages → Cloudflare Pages로 전환하는 기준:
- **리뷰 빈도 기반**: PR 리뷰 빈도가 높아져 인터랙티브 뷰어가 필요해질 때 전환
- 전환 시 PR 인라인 방식과 병행 운영 가능

## 역할별 Claude Code 명령어

### 기획자

| 작업 | 명령어 |
|------|--------|
| BPMN 생성 | `"scenarios/{기능명}.md 읽고 bpmn/{기능명}.bpmn BPMN 2.0 XML 생성해줘. Swim Lane은 사용자/Frontend/Backend/외부시스템으로 구분"` |
| 프로젝트 노티 | `"시나리오 변경됐다고 Slack 프로젝트 채널에 노티 보내줘"` |

### 디자이너

| 작업 | 명령어 |
|------|--------|
| Figma 업데이트 | `"시나리오 Repo 변경사항과 bpmn/ 읽고 Figma $FIGMA_FILE_KEY에 figma-role-guide.md 맞춰 업데이트해줘"` |
| Figma → 시나리오 PR | `"Figma $FIGMA_FILE_KEY v{버전}에서 달라진 부분을 시나리오 Repo에 반영하는 PR 만들어줘"` |
| 개발 노티 | `"Figma $FIGMA_FILE_KEY v{버전} 리뷰 완료됐다고 Slack 프로젝트 채널에 노티 보내줘"` |

### 개발자

| 작업 | 명령어 |
|------|--------|
| 최초 설계 생성 | `"시나리오 Repo와 Figma, bpmn/ 읽고 프로젝트 초기 설계 코드 작성해서 PR 만들어줘"` |
| 코드 생성 | `"Figma $FIGMA_FILE_KEY v{버전} 변경사항과 bpmn/ 읽고 기존 코드 구조에 맞게 수정해서 PR 만들어줘"` |
| 코드 → 시나리오 PR | `"이 코드 변경사항을 시나리오 Repo에 반영하는 PR 만들어줘"` |
| backend-only | `"시나리오 Repo와 bpmn/ 읽고 backend 코드 작성해서 PR 만들어줘"` |
| AI 변경 요약 | `"이 PR의 변경된 시나리오 md, BPMN diff 읽고 변경 요약 생성해서 PR 본문에 추가해줘"` |

## GitHub Secrets (설정 필요)

| Key | 설명 |
|-----|------|
| `FIGMA_TOKEN` | Figma Personal Access Token |
| `FIGMA_FILE_KEY` | Figma 파일 키 |
| `SLACK_WEBHOOK_URL` | 프로젝트 채널 Slack Webhook URL |
| `GH_PAT` | GitHub Personal Access Token (PR 코멘트 권한) |
