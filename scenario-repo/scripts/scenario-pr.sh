#!/bin/bash
# scenario-pr.sh — 역방향 PR용: Figma/코드 변경 → 시나리오 Repo PR
#
# 사용법:
#   source .env  # 환경변수 로드
#   디자이너: ./scripts/scenario-pr.sh figma [이전버전] [새버전]
#   개발자:   ./scripts/scenario-pr.sh code
#
# 예시:
#   ./scripts/scenario-pr.sh figma v1.1 v1.2
#   ./scripts/scenario-pr.sh code
#
# 필수 환경변수 (figma 모드):
#   FIGMA_FILE_KEY — Figma 파일 키

set -euo pipefail

SOURCE="${1:?사용법: ./scripts/scenario-pr.sh [figma|code] [옵션...]}"

case "$SOURCE" in
  figma)
    : "${FIGMA_FILE_KEY:?FIGMA_FILE_KEY 환경변수를 설정하세요 (source .env)}"
    VERSION_PREV="${2:?이전 버전을 입력하세요 (예: v1.1)}"
    VERSION_NEW="${3:?새 버전을 입력하세요 (예: v1.2)}"

    echo "Figma → 시나리오 역방향 PR 시작"

    claude "Figma ${FIGMA_FILE_KEY} 의 ${VERSION_PREV} 버전과 ${VERSION_NEW} 버전을 비교하고,
UI 구조 변경 / 플로우 변경 / 컴포넌트 추가·삭제 를 분류해서
시나리오 Repo의 관련 scenarios/*.md 를 수정하는 PR을 만들어줘.
PR 본문에 변경 이유와 영향받는 화면 목록을 포함할 것."
    ;;

  code)
    echo "코드 → 시나리오 역방향 PR 시작"

    claude "현재 브랜치의 코드 변경사항을 분석하고,
스펙 변경 / 신규 엔드포인트 / 비즈니스 로직 변경 을 분류해서
시나리오 Repo의 관련 scenarios/*.md 를 수정하는 PR을 만들어줘.
PR 본문에 변경 이유와 영향받는 시나리오 파일 목록을 포함할 것."
    ;;

  *)
    echo "오류: 첫 번째 인자는 'figma' 또는 'code'여야 합니다."
    exit 1
    ;;
esac

echo "완료: 역방향 PR 생성"
