# PR Preview 페이지 제안
### 통합 리뷰 환경 (PR 본문 인라인 → Cloudflare Pages 단계적 확장)

---

## 1. 제안 배경

현재 파이프라인에서 PR 리뷰 시 기획자/디자이너/개발자가 변경사항을 확인하려면 세 곳을 따로 열어야 한다.

| 레이어 | 현재 리뷰 방법 | 문제 |
|--------|--------------|------|
| 시나리오 md | GitHub PR diff | 마크다운 렌더링 없이 raw diff만 보임 |
| BPMN | GitHub PR diff (XML) | 수백 줄 태그 변경 → 다이어그램 없이는 내용 파악 불가 |
| Figma | Figma Version History | GitHub PR과 완전히 분리됨 |

세 레이어를 **한 화면에서 동시에 비교할 수 없다**는 것이 핵심 문제다. 특히 BPMN은 XML 파일 특성상 시각화 없이는 비개발자가 변경 내용을 전혀 읽을 수 없다.

---

## 2. GitHub Pages 제약 사항

초기 설계에서는 GitHub Pages를 호스팅으로 사용하려 했으나, **private 레포지토리에서는 유료 플랜이 필요**하다.

| GitHub 플랜 | private 레포 Pages 사용 | Pages 접근 제어 |
|------------|----------------------|---------------|
| Free | ❌ 불가 | - |
| Pro / Team | ✅ 가능 | 인터넷 공개 (비공개 불가) |
| Enterprise Cloud | ✅ 가능 | 팀 내부 전용 설정 가능 |

이 프로젝트의 시나리오 Repo는 private이므로 GitHub Pages는 적합하지 않다.
Pro/Team 플랜이라도 Pages 사이트 자체는 인터넷에 공개되어, 시나리오/BPMN 내용이 외부에 노출된다.

---

## 3. 호스팅 대안 비교

| 방식 | 인프라 추가 | 접근 제어 | UX | 권장 시점 |
|------|----------|---------|-----|---------|
| **PR 본문 인라인** | 없음 | GitHub PR 권한 그대로 | GitHub 화면 안에서 해결 | **즉시 (1단계)** |
| **Cloudflare Pages** | Cloudflare (기존 사용) | Access로 팀 이메일 인증 | 별도 URL, 브라우저에서 확인 | 팀 확장 시 (2단계) |
| GitHub Actions artifact | 없음 | GitHub 권한 그대로 | 다운로드 후 열어야 함 | 비권장 |

---

## 4. 권장 방향: PR 본문 인라인 렌더링 (1단계)

별도 배포 없이 **GitHub PR 본문 안에 직접 시각화 결과를 삽입**한다.
GitHub PR 본문은 마크다운, HTML `<details>` 태그, SVG 이미지 embed를 지원한다.

```
[개발자/디자이너] PR 생성
        ↓
[자동] GitHub Actions: generate-preview.yml
  1. 변경된 시나리오 md diff 추출 → 렌더링된 HTML 스니펫 생성
  2. BPMN 이전/이후 diff 분석 → SVG로 변환 (추가/삭제/변경 색상 표시)
  3. Figma 관련 화면 버전 링크 추출
  4. Claude API → 변경 요약 + 레이어 분류 생성
  5. PR 본문 코멘트에 결과 일괄 삽입
        ↓
[리뷰어] PR 본문에서 바로 확인 (별도 링크 클릭 불필요)
```

### PR 본문 구성 예시

```markdown
## 변경사항 미리보기

**변경 레이어 분류**: 프로세스 변경 + UI 변경
**영향 화면**: 로그인, 회원가입

> 로그인 실패 시 재시도 제한 로직이 추가되었고,
> 관련 에러 화면이 Figma에 신규 추가되었습니다.

<details>
<summary>시나리오 변경 (클릭하여 펼치기)</summary>

<!-- marked.js로 렌더링된 before/after md -->

</details>

<details>
<summary>BPMN 변경 (클릭하여 펼치기)</summary>

<!-- bpmn → SVG 변환 이미지 (이전/이후 나란히) -->
![BPMN before](./before.svg) ![BPMN after](./after.svg)

</details>

**Figma**: [v1.2 확인하기](https://figma.com/...) · [이전 버전 비교](https://figma.com/...)
```

---

## 5. BPMN → SVG 변환 방식

PR 본문에는 인터랙티브 뷰어를 올릴 수 없으므로, BPMN XML을 정적 SVG로 변환한다.
headless bpmn-js를 Node.js에서 실행하여 SVG를 추출하고, 변경 요소에 색상 오버레이를 입힌다.

```javascript
// .ci/scripts/bpmn-to-svg.js 핵심 로직
import BpmnModdle from 'bpmn-moddle'
import { convertToSvg } from './bpmn-svg-renderer'

// 1. 이전/이후 BPMN XML 파싱
const prev = await parseBpmn(prevXml)
const next = await parseBpmn(nextXml)

// 2. 변경 요소 분류
const added   = next.filter(e => !prev.find(p => p.id === e.id))
const removed = prev.filter(e => !next.find(n => n.id === e.id))
const changed = next.filter(e => {
  const p = prev.find(p => p.id === e.id)
  return p && JSON.stringify(p) !== JSON.stringify(e)
})

// 3. SVG 생성 (색상 오버레이 포함)
const svg = await convertToSvg(next, { added, removed, changed })
```

### 색상 규칙

| 상태 | 색상 | 의미 |
|------|------|------|
| 추가됨 | 초록 배경 | 새로 생긴 Task/Gateway/Flow |
| 삭제됨 | 빨간 배경 | 제거된 Task/Gateway/Flow |
| 변경됨 | 주황 배경 | 이름/조건/속성이 바뀐 요소 |
| 유지됨 | 기본 | 변경 없음 |

---

## 6. GitHub Actions 워크플로우

```yaml
name: Generate PR Preview

on:
  pull_request:
    types: [opened, synchronize]

jobs:
  preview:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install dependencies
        run: npm ci
        working-directory: .ci

      # 변경된 md, bpmn 파일 목록 추출
      - name: Detect changed files
        id: changed
        run: |
          MD_FILES=$(git diff --name-only origin/main HEAD -- 'scenarios/*.md')
          BPMN_FILES=$(git diff --name-only origin/main HEAD -- 'bpmn/*.bpmn')
          echo "md_files=$MD_FILES" >> $GITHUB_OUTPUT
          echo "bpmn_files=$BPMN_FILES" >> $GITHUB_OUTPUT

      # 이전/이후 파일 내용 추출
      - name: Extract diff content
        run: node .ci/scripts/extract-diff.js

      # BPMN → SVG 변환 (이전/이후 각각)
      - name: Convert BPMN to SVG
        run: node .ci/scripts/bpmn-to-svg.js

      # Claude API: 변경 요약 + 레이어 분류 생성
      - name: Generate change summary
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
        run: node .ci/scripts/summarize-changes.js

      # Figma 관련 버전 링크 추출
      - name: Extract Figma links
        env:
          FIGMA_TOKEN: ${{ secrets.FIGMA_TOKEN }}
          FIGMA_FILE_KEY: ${{ secrets.FIGMA_FILE_KEY }}
        run: node .ci/scripts/extract-figma-links.js

      # PR 본문 코멘트 삽입
      - name: Post PR comment
        env:
          GH_TOKEN: ${{ secrets.GH_PAT }}
          PR_NUMBER: ${{ github.event.pull_request.number }}
        run: node .ci/scripts/post-pr-comment.js
```

---

## 7. 파일 구조

```
scenario-repo/
└── .github/
    ├── workflows/
    │   └── generate-preview.yml      ← 신규 추가
    └── .ci/
        └── scripts/
            ├── extract-diff.js       ← md/bpmn 이전/이후 추출
            ├── bpmn-to-svg.js        ← BPMN XML → SVG 변환
            ├── summarize-changes.js  ← Claude API 변경 요약
            ├── extract-figma-links.js← Figma 버전 링크 추출
            └── post-pr-comment.js    ← PR 코멘트 조립 및 삽입
```

---

## 8. 2단계 확장: Cloudflare Pages

팀이 커지거나 더 풍부한 인터랙티브 리뷰 환경이 필요해지면 Cloudflare Pages로 확장한다.
이미 Webhook 브릿지용으로 Cloudflare를 사용하고 있어 계정 추가 없이 적용 가능하다.

| 항목 | 내용 |
|------|------|
| 호스팅 | Cloudflare Pages (무료 티어) |
| 접근 제어 | Cloudflare Access → 팀 이메일 도메인 인증 (무료, 최대 50명) |
| 인터랙티브 BPMN | bpmn-js 기반 뷰어 (클릭/줌/패닝 가능) |
| PR 본문 연동 | Preview URL을 PR 코멘트에 자동 삽입 |

1단계(PR 인라인)와 2단계(Cloudflare Pages)는 병행 운영 가능하다.
PR 본문에서 간략히 확인하고, 상세 리뷰가 필요할 때 Preview URL로 이동하는 구조.

---

## 9. 구현 로드맵

### 1단계 — PR 본문 인라인 (즉시 시작)
- [ ] `extract-diff.js` 작성 (md/bpmn 이전/이후 추출)
- [ ] `bpmn-to-svg.js` 작성 (headless 변환 + 색상 오버레이)
- [ ] `summarize-changes.js` 작성 (Claude API 요약)
- [ ] `post-pr-comment.js` 작성 (PR 코멘트 조립)
- [ ] `generate-preview.yml` 워크플로우 연결

### 2단계 — Cloudflare Pages 확장 (팀 확장 시)
- [ ] Cloudflare Pages 프로젝트 생성
- [ ] Cloudflare Access 팀 인증 설정
- [ ] bpmn-js 인터랙티브 뷰어 구현
- [ ] md Side-by-side 렌더링 (marked.js + diff2html)
- [ ] PR 코멘트에 Preview URL 자동 삽입

### 3단계 — AI 요약 고도화
- [ ] 변경 레이어 자동 분류 정확도 향상 (UI/프로세스/비즈니스)
- [ ] 역할별 리뷰 포인트 자동 생성 (기획자/디자이너/개발자 각각)
- [ ] 변경 영향 범위 분석 (BPMN 변경이 어떤 Figma 화면에 영향을 주는지)

---

## 10. 기대 효과

| 항목 | 현재 | 1단계 개선 후 |
|------|------|-------------|
| BPMN 변경 파악 | XML raw diff 읽기 | PR 본문에서 SVG 시각 비교 |
| 리뷰 컨텍스트 | md/BPMN/Figma 각각 따로 | PR 본문 하나에서 순차 확인 |
| 비개발자 리뷰 | 어려움 (XML, raw diff) | 렌더링된 다이어그램으로 직관적 확인 |
| 변경 요약 | PR 본문 수동 작성 | Claude API 자동 생성 |
| Figma 링크 접근 | Figma 직접 열어야 함 | PR 코멘트에 버전 링크 자동 포함 |

---

## 11. 추가 비용

| 항목 | 1단계 | 2단계 |
|------|-------|-------|
| GitHub Actions | 무료 | 무료 |
| bpmn-js | 무료 (오픈소스) | 무료 |
| Cloudflare Pages | - | 무료 (Free 티어) |
| Cloudflare Access | - | 무료 (최대 50명) |
| Claude API (요약 생성) | PR당 ~$0.01 | PR당 ~$0.01 |
| **합계** | **~$0** | **~$0** |

---

## 12. 미결 사항

- [ ] BPMN → SVG headless 변환 라이브러리 선정 및 테스트
- [ ] PR 코멘트 크기 제한 확인 (GitHub 최대 65,536자)
- [ ] Figma embed 공개 여부 설정 (팀 내부 전용 vs 링크 공유)
- [ ] 2단계 전환 기준 정의 (팀 인원 수 또는 리뷰 빈도 기준)
- [ ] merge 후 Preview 자동 삭제 여부 (Cloudflare Pages 2단계 기준)