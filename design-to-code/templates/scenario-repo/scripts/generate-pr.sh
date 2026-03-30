#!/bin/bash
# generate-pr.sh — 개발자용: Figma 변경사항 → 코드 생성 + PR
#
# 사용법:
#   source .env  # 환경변수 로드
#   ./scripts/generate-pr.sh [Figma 버전]
#   예시: ./scripts/generate-pr.sh v1.2
#
# 필수 환경변수:
#   FIGMA_FILE_KEY — Figma 파일 키

set -euo pipefail

VERSION="${1:?사용법: ./scripts/generate-pr.sh [Figma 버전] (예: v1.2)}"
: "${FIGMA_FILE_KEY:?FIGMA_FILE_KEY 환경변수를 설정하세요 (source .env)}"
DATE=$(date +%Y%m%d)

echo "코드 생성 + PR 시작: Figma ${FIGMA_FILE_KEY} ${VERSION}"

claude "Figma ${FIGMA_FILE_KEY} ${VERSION} 변경사항과 bpmn/ 를 읽고,
CLAUDE.md 의 기술 스택과 코드 컨벤션을 유지하면서
기존 코드 구조에 맞게 수정해서 PR을 만들어줘.
- BPMN Task 기준으로 API 엔드포인트 매핑
- PR 본문에 참조한 Figma 버전, 변경된 파일 목록 포함
- 브랜치명: auto/figma-${VERSION}-${DATE}"

echo "완료: PR 생성"
