# Figma Role 가이드

이 문서는 Claude Code가 Figma MCP를 통해 화면을 생성/수정할 때 반드시 따라야 하는 규칙입니다.
디자이너가 리뷰/수정할 때에도 이 규칙을 기준으로 합니다.

---

## 1. 페이지 구조

Figma 파일은 다음 페이지 구조를 따릅니다. Claude는 페이지가 없으면 새로 생성합니다.

```
📄 Cover                          → 프로젝트 표지
📄 Design System                  → 색상, 타이포, 공통 컴포넌트 정의
📄 {기능명} - Flows               → 화면 흐름 (Prototype 연결)
📄 {기능명} - Components          → 기능별 로컬 컴포넌트
```

페이지 이름의 `{기능명}`은 `scenarios/{기능명}.md` 파일명과 정확히 일치해야 합니다.

---

## 2. 네이밍 규칙

### 2-1. Frame (화면)

형식: `{기능명}/{상태}/{화면명}`

```
login/default/메인
login/error/비밀번호오류
login/loading/인증중
signup/default/약관동의
signup/success/가입완료
```

규칙:
- 첫 번째 세그먼트: scenarios/ md 파일명과 일치
- 두 번째 세그먼트: 상태 (default, loading, empty, error, success)
- 세 번째 세그먼트: 화면 이름 (한글 허용)
- 자동 생성 이름 (Frame 1, Group 2) 사용 금지

### 2-2. 컴포넌트

형식: `{카테고리}/{변형}/{상태}`

```
Button/Primary/Default
Button/Primary/Hover
Button/Primary/Disabled
Input/Text/Default
Input/Text/Error
Modal/Confirm/Default
```

규칙:
- PascalCase 사용
- Design System 페이지에 마스터 컴포넌트 배치
- 각 컴포넌트에 Description 필수 작성 (용도, 사용 조건 1줄)

### 2-3. Layer

형식: `{역할}-{설명}` (kebab-case)

```
header-navigation
content-card-list
footer-actions
sidebar-menu
input-email
btn-submit
icon-close
```

규칙:
- 의미 있는 이름만 사용
- 자동 생성 이름 (Rectangle 1, Vector 3) 사용 금지
- 중첩 Frame도 역할을 명확히 표현

---

## 3. Layout 규칙

### Auto Layout (필수)

모든 Frame에 Auto Layout을 적용합니다.

| 속성 | 규칙 |
|------|------|
| Padding | 8px 단위 (8, 16, 24, 32, 40, 48) |
| Gap | 4px 단위 (4, 8, 12, 16, 20, 24) |
| 기본 Sizing | Fill container (반응형) |
| 고정 너비 허용 | 아이콘 (24px, 32px), 아바타 (40px, 48px) 등만 |

### 반응형 Breakpoint

| 이름 | Width | Frame 접미사 |
|------|-------|-------------|
| Mobile | 375px | `@mobile` |
| Tablet | 768px | `@tablet` |
| Desktop | 1440px | `@desktop` (기본, 접미사 생략 가능) |

Frame 이름 예시: `login/default/메인`, `login/default/메인@mobile`

---

## 4. 스타일 규칙

### 색상

- 모든 색상은 Design System 페이지의 **Color Style** 사용
- 하드코딩된 HEX/RGB 값 직접 사용 금지
- Claude가 새 색상이 필요하면 Design System에 먼저 Style로 등록 후 사용

### 색상 네이밍

```
Primary/500
Primary/100
Neutral/900
Neutral/50
Error/500
Success/500
Warning/500
```

### 타이포그래피

- Design System 페이지의 **Text Style** 사용
- 하드코딩된 font-size/weight 직접 사용 금지

```
Heading/H1        → 32px Bold
Heading/H2        → 24px Bold
Heading/H3        → 20px SemiBold
Body/Large        → 16px Regular
Body/Default      → 14px Regular
Body/Small        → 12px Regular
Caption/Default   → 11px Regular
```

---

## 5. 화면 상태 표현

각 화면은 해당하는 상태를 모두 포함해야 합니다.

| 상태 | Frame 이름 세그먼트 | 필수 여부 |
|------|-------------------|----------|
| Default | `default` | 항상 필수 |
| Loading | `loading` | 데이터 로딩이 있는 화면 |
| Empty | `empty` | 리스트/데이터 표시 화면 |
| Error | `error` | 사용자 입력 또는 API 호출이 있는 화면 |
| Success | `success` | 폼 제출, 결제 등 완료 상태가 있는 화면 |

Claude는 시나리오 md의 내용을 분석하여 필요한 상태를 판단하고 자동 생성합니다.

---

## 6. Prototype (화면 전환)

- 시나리오 md에 정의된 화면 전환 흐름을 Prototype으로 연결
- BPMN의 Sequence Flow와 화면 전환이 1:1 대응
- 기본 Interaction: On Click → Navigate To
- 애니메이션이 필요한 경우 Frame에 Comment로 명시

### Prototype 연결 규칙

```
[버튼/링크 Layer] → On Click → Navigate To → [대상 Frame]
[입력 필드]       → On Enter → Navigate To → [결과 Frame]
[시스템 이벤트]   → After Delay → Navigate To → [다음 Frame]
```

---

## 7. Claude Code 작업 시 체크리스트

Claude가 Figma를 업데이트할 때 아래 순서로 작업합니다:

1. `scenarios/{기능명}.md` 와 `bpmn/{기능명}.bpmn` 읽기
2. 기존 Figma 파일 구조 확인 (페이지, Frame 목록)
3. 신규 화면 → 새 Frame 생성 (네이밍 규칙 준수)
4. 기존 화면 수정 → 변경사항만 업데이트 (삭제하지 않음)
5. 모든 상태(default, loading, error 등) 생성
6. Auto Layout 적용 확인
7. Prototype 연결
8. 컴포넌트 Description 작성

---

## 8. 버전 관리

- Version History 방식 사용
- 버전 이름: `v{버전} - {화면명} {작업내용}`
- 예시: `v1.0 - 로그인 화면 초기 설계`, `v1.1 - 회원가입 에러 상태 추가`
- 리뷰 완료 후 Figma 댓글에 `/approved v{버전}` 작성

---

## 9. 핸드오프 규칙

- 모든 컴포넌트에 Description 작성 (용도, 사용 조건)
- Spacing, 색상값이 Inspect 패널에서 정확히 보이도록 정리
- 애니메이션/트랜지션은 Comment로 스펙 명시
- 개발자가 참고할 특이사항은 해당 Frame에 Comment 추가

---

> 이 가이드는 프로젝트 진행에 따라 업데이트됩니다.
> 수정 시 기획자 + 디자이너 합의 필요.
