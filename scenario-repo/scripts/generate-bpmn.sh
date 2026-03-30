#!/bin/bash
# generate-bpmn.sh — 기획자/디자이너용: 시나리오 md → BPMN XML 생성
#
# 사용법:
#   source .env  # 환경변수 로드 (선택)
#   ./scripts/generate-bpmn.sh [기능명]
#   예시: ./scripts/generate-bpmn.sh login

set -euo pipefail

FEATURE="${1:?사용법: ./scripts/generate-bpmn.sh [기능명]}"

if [ ! -f "scenarios/${FEATURE}.md" ]; then
  echo "오류: scenarios/${FEATURE}.md 파일이 없습니다."
  exit 1
fi

echo "BPMN 생성 시작: scenarios/${FEATURE}.md → bpmn/${FEATURE}.bpmn"

claude "scenarios/${FEATURE}.md 를 읽고,
BPMN 2.0 표준에 맞춰 bpmn/${FEATURE}.bpmn 파일을 생성해줘.
Swim Lane은 사용자 / Frontend / Backend / 외부시스템으로 구분하고,
XOR 게이트웨이로 조건 분기, AND 게이트웨이로 병렬 처리를 표현해줘.
기존 파일이 있으면 덮어써줘."

echo "완료: bpmn/${FEATURE}.bpmn"
