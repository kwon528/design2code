#!/bin/bash
# figma-update.sh — 디자이너용: 시나리오 + BPMN → Figma 업데이트
#
# 사용법:
#   source .env  # 환경변수 로드
#   ./scripts/figma-update.sh
#
# 필수 환경변수:
#   FIGMA_FILE_KEY — Figma 파일 키

set -euo pipefail

: "${FIGMA_FILE_KEY:?FIGMA_FILE_KEY 환경변수를 설정하세요 (source .env)}"

echo "Figma 업데이트 시작: Figma ${FIGMA_FILE_KEY}"

claude "시나리오 Repo의 scenarios/ 와 bpmn/ 를 읽고,
figma-role-guide.md 의 규칙에 맞춰
Figma ${FIGMA_FILE_KEY} 파일을 업데이트해줘.
- 신규 화면은 새로 생성
- 기존 화면은 변경사항만 수정
- 컴포넌트 이름은 시나리오 md의 명칭과 일치시킬 것"

echo "완료: Figma 업데이트"
