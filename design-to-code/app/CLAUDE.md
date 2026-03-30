@AGENTS.md

# Design-to-Code App

Tauri v2 + Next.js 데스크탑 앱. 기획자/디자이너/개발자가 Design-to-Code 파이프라인을 관리하는 도구.

## 기능 정의서

**반드시 `APP_SPEC.md`를 참조할 것** — 전체 기능 정의, 파이프라인 단계, 화면 구성, Phase별 우선순위가 명시되어 있음.

## 기술 스택

- Tauri v2 (Rust) + Next.js (TypeScript) + Tailwind CSS
- static export (`output: "export"` in next.config.ts)
- 다이나믹 라우트 사용 불가 — 쿼리 파라미터 방식 사용 (`/projects/detail?id=xxx`)

## 디렉토리 구조

```
app/
├── src/
│   ├── app/
│   │   ├── page.tsx                    ← 메인 (연결 화면 + 대시보드)
│   │   ├── layout.tsx                  ← 레이아웃
│   │   ├── globals.css                 ← 스타일 (.input 클래스 포함)
│   │   └── projects/
│   │       ├── new/page.tsx            ← 프로젝트 생성
│   │       └── detail/page.tsx         ← 프로젝트 상세 (파이프라인 뷰)
│   └── lib/
│       ├── auth.ts                     ← GitHub (gh CLI) / Figma (토큰) 인증
│       └── projects.ts                 ← 프로젝트 CRUD, GitHub Push
├── src-tauri/
│   ├── src/lib.rs                      ← Rust 커맨드 (create_project_files, figma_get_me, figma_check_scopes)
│   ├── capabilities/default.json       ← 권한 (shell: gh/open, http: figma API, dialog)
│   ├── Cargo.toml                      ← Rust 의존성
│   └── tauri.conf.json                 ← 앱 설정
├── APP_SPEC.md                         ← ★ 전체 기능 정의서 (필독)
├── run.sh                              ← 실행 스크립트
├── next.config.ts                      ← static export
└── package.json
```

## 인증 방식

| 서비스 | 방식 | 구현 위치 |
|--------|------|----------|
| GitHub | `gh` CLI (`gh auth token`, `gh api user`) | `auth.ts` → Tauri shell |
| Figma | Personal Access Token → Rust `reqwest`로 검증 | `auth.ts` → Tauri invoke |

## 주요 규칙

1. **APP_SPEC.md의 Phase 순서를 따를 것** — Phase 1 → 2 → 3 → 4 → 5
2. **static export 제약** — 다이나믹 라우트 (`[slug]`) 사용 불가, 쿼리 파라미터 사용
3. **Hydration 에러 방지** — `localStorage`는 `useEffect` 안에서만 읽기, 초기 상태는 기본값
4. **Tauri shell 권한** — 새 명령 추가 시 `capabilities/default.json`에 등록 필수
5. **Rust 커맨드 파라미터** — Rust `snake_case` → JS `camelCase` 자동 변환 (예: `project_type` → `projectType`)
6. **프로젝트 데이터** — `localStorage`에 저장 (`dtc-projects`, `dtc-auth` 키)
7. **Node.js 20 필수** — `nvm use 20.18.3` (run.sh에서 자동 처리)
8. **앱 수정 후 타입 체크** — `npx tsc --noEmit`
9. **Rust 수정 후** — 앱 재시작 필요 (Tauri dev가 자동 재컴파일하지만, 권한 변경 시 재시작)
10. **Agent 병렬 실행 제한** — 토큰 사용량 관리를 위해 Agent 병렬 실행은 최대 2개로 제한. 3개 이상 필요하면 순차 실행으로 분리할 것
11. **긴 세션 주의** — 대화가 길어지면 컨텍스트 크기가 커져 토큰 소비가 급증함. 큰 작업 단위가 끝나면 새 세션 시작 권장 (`claude --continue` 대신 `claude`)

## 현재 상태

Phase 5 (기존 프로젝트 Import) 완료. Phase 6 (도구 플러그인 시스템)만 남음.
