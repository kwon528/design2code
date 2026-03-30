#!/usr/bin/env node
/**
 * bpmn-to-svg.js
 * BPMN XML을 SVG로 변환하고 변경 요소에 색상 오버레이를 적용합니다.
 *
 * 의존성: bpmn-moddle (BPMN XML 파싱)
 *
 * 색상 규칙:
 *   - 추가됨: 초록 배경
 *   - 삭제됨: 빨간 배경
 *   - 변경됨: 주황 배경
 *   - 유지됨: 기본
 *
 * TODO: bpmn-js headless 렌더링 구현 (2단계에서 완성)
 */

const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.join(__dirname, '..', 'output')
const BEFORE_DIR = path.join(OUTPUT_DIR, 'before')
const AFTER_DIR = path.join(OUTPUT_DIR, 'after')
const SVG_DIR = path.join(OUTPUT_DIR, 'svg')

fs.mkdirSync(SVG_DIR, { recursive: true })

// BPMN 파일 목록
const bpmnFiles = fs.readdirSync(AFTER_DIR).filter(f => f.endsWith('.bpmn'))

for (const file of bpmnFiles) {
  const beforePath = path.join(BEFORE_DIR, file)
  const afterPath = path.join(AFTER_DIR, file)

  const beforeXml = fs.existsSync(beforePath) ? fs.readFileSync(beforePath, 'utf-8') : ''
  const afterXml = fs.readFileSync(afterPath, 'utf-8')

  // TODO: bpmn-js headless 렌더링으로 SVG 생성
  // 현재는 placeholder SVG 생성
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400">
  <rect width="100%" height="100%" fill="#f8f9fa" rx="8"/>
  <text x="400" y="200" text-anchor="middle" font-family="system-ui" font-size="16" fill="#6b7280">
    BPMN 시각화: ${path.basename(file, '.bpmn')}
  </text>
  <text x="400" y="230" text-anchor="middle" font-family="system-ui" font-size="12" fill="#9ca3af">
    (bpmn-js headless 렌더링 구현 예정)
  </text>
</svg>`

  const svgName = file.replace('.bpmn', '.svg')
  fs.writeFileSync(path.join(SVG_DIR, svgName), svgContent)
}

console.log(`SVG 변환 완료: ${bpmnFiles.length}개 파일`)
