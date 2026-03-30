# 다음 작업 목록

이전 세션에서 이어서 진행할 작업들입니다.

## 긴급: Figma MCP 연결 문제 해결

### 문제
- `claude -p` (print 모드)에서 Figma 클라우드 MCP OAuth 인증이 안 됨
- 대화형 Claude Code 세션에서만 Figma MCP가 동작
- App에서 AI로 Figma 디자인 생성/수정이 불가능

### 근본 원인 분석 (2026-03-27)

#### 클라우드 MCP vs 로컬 MCP
- **Figma MCP** = Anthropic이 관리하는 **클라우드 MCP** (`https://mcp.figma.com/mcp`)
  - OAuth 인증 필요 → 브라우저 리다이렉트 기반
  - `claude mcp list`에서 `claude.ai Figma: ✓ Connected` 확인 (대화형에서만)
- **GitHub MCP** = **로컬 stdio MCP** (`gh mcp`)
  - `--mcp-config`로 전달 가능 → `-p` 모드에서도 정상 동작

#### `-p` 모드에서 클라우드 MCP가 안 되는 이유
- `-p` 모드 자체는 `--bare`가 아님 (`--bare`는 명시적으로 OAuth/keychain 건너뜀)
- 그러나 `-p` 모드에서는 **클라우드 MCP 서버 연결 로직이 실행되지 않음**
- 실제 테스트 결과: `-p` 모드에서 "현재 연결된 MCP 서버는 GitHub만 확인됩니다" (Figma 도구 0개)

#### OAuth 토큰 저장 위치
- macOS Keychain: `Claude Code-credentials`, `Claude Safe Storage` 항목 존재
- `~/.claude/mcp-needs-auth-cache.json`: 인증 필요한 클라우드 MCP 목록 (Figma 미포함 = 인증 완료)
- `~/.claude/session-env/`: 세션별 디렉토리 존재하나 비어 있음
- **Figma OAuth 토큰을 직접 추출할 방법 없음** — Claude Code 내부에서 관리

#### 앱의 현재 구현 (`claude.ts`)
- `useMcp=true` 시: `script -q /dev/null`로 pseudo-TTY → `claude -p` 실행 (실패)
- `useMcp=false` 시: `claude -p --mcp-config '{github: stdio}'` 실행 (GitHub만 동작)

### 시도한 방법 (모두 실패)
1. `--mcp-config` with `type: "sse"` → 스키마 에러
2. `--mcp-config` with `type: "http"` → MCP 연결은 되지만 도구 없음 (OAuth 없이 연결만 됨)
3. `--mcp-config` with `type: "streamable-http"` → 스키마 에러
4. `--plugin-dir` → 플러그인 로드되지만 MCP 도구 없음
5. `script -q /dev/null` (pseudo-TTY) → `-p` 모드이므로 클라우드 MCP 여전히 미연결
6. `--mcp-config` with `type: "url"` → 스키마 에러 (2026-03-27 추가 테스트)
7. `--mcp-config` with `type: "http"` + `https://mcp.figma.com/mcp` → 연결되나 도구 0개 (OAuth 없음)

### 해결 방향: 방안 B — 대화형 Claude Code 백그라운드 구동

#### 검토한 방안 비교

| | 방안 A: Agent SDK | 방안 B: 대화형 백그라운드 (채택) |
|---|---|---|
| 개념 | `@anthropic-ai/claude-agent-sdk`를 앱에 임베드 | 대화형 `claude`를 백그라운드 프로세스로 구동, stdin/stdout 제어 |
| OAuth | 앱이 직접 OAuth 처리 후 토큰 전달 | 대화형 세션이 자동 처리 (기존 인증 재사용) |
| API 키 | `ANTHROPIC_API_KEY` 필요 (별도 비용) | 불필요 (기존 Claude Code 구독) |
| 코드 변경 | `claude.ts` 전면 리팩토링 | `claude.ts`에 새 모드 추가 (기존 코드 유지) |
| 리스크 | Figma MCP OAuth 엔드포인트 비공개 가능성 | 대화형 모드 프로그래밍 제어 비공식 |

**방안 B 채택 이유**: API 키 불필요, 기존 인증 재사용, 코드 변경 최소화

#### 구현 완료 (2026-03-27)
- [x] `src/lib/figma-mcp-bridge.ts` 생성 — FigmaMcpBridge 클래스 (태스크 파일, 프롬프트 생성, Terminal.app 열기, 결과 폴링)
- [x] `src/app/components/DesignView.tsx` 수정 — 브릿지 호출로 전환, 상태 UI 추가
- [x] `src/lib/claude.ts` 정리 — 동작하지 않는 `useMcp` 코드 경로 제거
- [x] 타입 체크 통과 (`npx tsc --noEmit`)

#### 남은 검증
- [ ] 실제 앱에서 "Figma 파일 자동 생성" 클릭 → Terminal.app 열리는지 확인
- [ ] Terminal의 대화형 claude에서 Figma MCP `create_new_file` 호출되는지 확인
- [ ] result.json 생성 후 App에서 fileKey 자동 반영되는지 확인
- [ ] "AI 디자인 수정" → Terminal에서 `use_figma` 호출 → iframe 새로고침 확인

### 영향 범위
- Figma 파일 자동 생성 (create_new_file)
- Figma 디자인 작성/수정 (use_figma)
- Figma 스크린샷 (get_screenshot)
- 디자인 탭의 "AI 디자인 수정" 기능

### 영향 없는 기능 (정상 동작)
- Figma embed 프리뷰 (File Key로 iframe)
- Figma 댓글/승인 조회 (REST API + Figma 토큰)
- GitHub MCP (--mcp-config로 정상 동작)
- 시나리오 생성, BPMN 생성, 코드 생성 등 Figma 외 모든 AI 기능

### 추가 조사 결과 (2026-03-27, claude-code-guide 리서치)

#### 대화형 모드 프로그래밍 제어
- **대화형 `claude`는 TUI 전용** — stdin 파이프로 프롬프트 전달 불가
- **`--input-format stream-json`은 `--print` 전용** — 대화형 모드에서 사용 불가
- **`-p`는 원샷(one-shot)** — 한 프롬프트 처리 후 종료, 장시간 프로세스 유지 불가

#### `-p --resume`의 가능성 (핵심 발견)
- **OAuth 토큰은 keychain에 캐시됨** — 한번 대화형에서 인증하면 재사용 가능
- `-p --resume <session-id>`로 기존 세션 이력은 복원됨
- **그러나 MCP 연결은 프로세스별로 새로 생성** — 세션과 무관
- 즉, `-p`에서 클라우드 MCP 연결이 안 되는 건 세션 문제가 아니라 **모드 자체의 제약**

#### 결론
대화형 TUI를 직접 제어하는 것은 현실적으로 불가능.
**실행 가능한 접근법 재정립 필요:**

### 구현 계획: 방안 B 수정 — `-p --resume` 체인 방식

기존 "대화형 백그라운드 구동" 아이디어를 수정하여,
**대화형 세션에서 Figma MCP를 사용한 후 캐시된 인증을 `-p` 모드에서 재사용**하는 방식으로 전환.

#### Step 1: PoC 테스트 (우선)
```bash
# 1. 대화형에서 Figma MCP 인증 세션 생성 (이미 완료)
# 2. -p 모드에서 클라우드 MCP 도구가 보이는지 재확인
#    (OAuth 토큰이 keychain에 캐시되어 있으므로 -p에서도 동작할 수 있음)
claude -p 'whoami' --output-format json --allowedTools 'mcp__claude_ai_Figma__*'
# 3. 안 되면 → 대화형 세션 내에서 요청을 큐잉하는 프록시 방식 검토
```

#### Step 2: 실패 시 대안 — Figma REST API 직접 호출
현재 앱에는 이미 Figma Personal Access Token이 있음 (설정 탭).
클라우드 MCP 대신 **Figma REST API + Figma Plugin API**를 직접 호출하는 방식:
- `create_new_file` → Figma REST API (`POST /v1/files`)
- `get_screenshot` → Figma REST API (`GET /v1/images/:file_key`)
- `use_figma` → 복제 불가 (Figma Plugin API 실행 환경 필요)
- `get_design_context` → Figma REST API (`GET /v1/files/:file_key/nodes`)

제약: `use_figma` (Plugin API 실행)는 REST API로 대체 불가 → 이 기능만 대화형 세션 필요.

#### Step 3: 하이브리드 접근 (최종)
- **가능한 작업** → Figma REST API 직접 호출 (PAT 사용, 앱에서 바로)
- **`use_figma` 필요한 작업** → 안내 메시지 ("터미널에서 Claude Code 대화형 세션을 열어주세요")
- **장기적** → Agent SDK 도입 검토

### 참고: CLI 플래그 정보

```
--input-format stream-json    # stdin으로 JSON 메시지 전송 (--print 전용)
--output-format stream-json   # stdout으로 JSON 이벤트 수신 (--print 전용)
--resume <session-id>         # 기존 세션 이어서 진행 (대화 이력 복원, MCP는 새로 연결)
--session-id <uuid>           # 특정 세션 ID 지정
--continue                    # 최근 대화 이어서 진행
--allowedTools <tools>        # 허용 도구 지정
--permission-mode <mode>      # 권한 모드 (bypassPermissions 등)
```

---

## 버그 수정

### Git commit/push 관련
- scenarios repo 최초 push 시 workflow 파일 때문에 실패 → 자동 제외 로직 추가됨, 테스트 필요
- gh auth의 workflow scope가 없으면 .github/workflows/ 자동 제외
- 설정 탭에서 `+ workflow` scope 추가 가능

### BPMN 렌더링
- 복잡한 BPMN에서 레이아웃 겹침 현상 (프롬프트 개선 필요)
- 일부 BPMN 파일에서 Shape/Edge 누락 → 프롬프트에 위치 정보 강제 포함 지시 추가됨

---

## 남은 개발 (Phase 6 제외)

### APP_SPEC.md 기준 미완료 항목
- Phase 6 (도구 플러그인 시스템) — 고도화 계획, 현재 구현 대상 아님

### 개선 사항
- DesignView에서 프로젝트 변경 시 부모 갱신 → 완료 (onProjectUpdate 콜백)
- Figma File Key 변경 UI → 완료
- Figma 토큰 변경 UI → 완료 (설정 탭)
- GitHub PR 알림 → 완료 (TopBar 배지 + PRPanel + DevView)

---

## 문서 업데이트 필요

### Figma MCP 제약 반영
- APP_SPEC.md에 Figma MCP 제약 상세 기술
- CLAUDE.md에 App에서 Figma MCP 사용 불가 명시
- SUBMISSION.md에 아쉬운 점으로 추가

### HACKATHON_REPORT.md 최종 업데이트
- 최신 구현 내용 반영 (PR 알림, Import 마법사, Monaco Editor 등)
- Figma MCP 제약 기술
