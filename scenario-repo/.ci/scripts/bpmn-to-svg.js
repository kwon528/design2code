#!/usr/bin/env node
/**
 * bpmn-to-svg.js
 * BPMN XML을 파싱하여 diff 분석 후 SVG를 생성합니다.
 *
 * - 이전/이후 BPMN XML에서 요소를 비교
 * - 추가/삭제/변경된 요소를 색상으로 구분
 * - SVG 다이어그램 생성 (bpmn-js 없이 직접 렌더링)
 *
 * 색상 규칙:
 *   - 추가됨: #dcfce7 (초록)
 *   - 삭제됨: #fecaca (빨간)
 *   - 변경됨: #fed7aa (주황)
 *   - 유지됨: #e5e7eb (회색)
 */

const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.join(__dirname, '..', 'output')
const BEFORE_DIR = path.join(OUTPUT_DIR, 'before')
const AFTER_DIR = path.join(OUTPUT_DIR, 'after')
const SVG_DIR = path.join(OUTPUT_DIR, 'svg')
const DIFF_DIR = path.join(OUTPUT_DIR, 'diff')

fs.mkdirSync(SVG_DIR, { recursive: true })
fs.mkdirSync(DIFF_DIR, { recursive: true })

// --- BPMN XML 파싱 (간단한 태그 기반) ---

function extractElements(xml) {
  if (!xml) return []
  const elements = []
  // Task, Gateway, Event, Flow 등 주요 요소 추출
  const patterns = [
    { type: 'task', regex: /<bpmn:(?:task|userTask|serviceTask|scriptTask|sendTask|receiveTask|manualTask|businessRuleTask)\s[^>]*id="([^"]+)"[^>]*name="([^"]*)"[^/]*\/?>/gi },
    { type: 'gateway', regex: /<bpmn:(?:exclusiveGateway|parallelGateway|inclusiveGateway|eventBasedGateway|complexGateway)\s[^>]*id="([^"]+)"[^>]*(?:name="([^"]*)")?[^/]*\/?>/gi },
    { type: 'event', regex: /<bpmn:(?:startEvent|endEvent|intermediateThrowEvent|intermediateCatchEvent|boundaryEvent)\s[^>]*id="([^"]+)"[^>]*(?:name="([^"]*)")?[^/]*\/?>/gi },
    { type: 'flow', regex: /<bpmn:sequenceFlow\s[^>]*id="([^"]+)"[^>]*(?:name="([^"]*)")?[^>]*sourceRef="([^"]*)"[^>]*targetRef="([^"]*)"[^/]*\/?>/gi },
    { type: 'participant', regex: /<bpmn:participant\s[^>]*id="([^"]+)"[^>]*name="([^"]*)"[^/]*\/?>/gi },
    { type: 'lane', regex: /<bpmn:lane\s[^>]*id="([^"]+)"[^>]*(?:name="([^"]*)")?[^/]*>/gi },
  ]

  for (const { type, regex } of patterns) {
    let match
    while ((match = regex.exec(xml)) !== null) {
      elements.push({
        type,
        id: match[1],
        name: match[2] || '',
        sourceRef: match[3] || '',
        targetRef: match[4] || '',
        raw: match[0],
      })
    }
  }
  return elements
}

// --- Diff 분석 ---

function analyzeDiff(beforeElements, afterElements) {
  const beforeMap = new Map(beforeElements.map(e => [e.id, e]))
  const afterMap = new Map(afterElements.map(e => [e.id, e]))

  const added = afterElements.filter(e => !beforeMap.has(e.id))
  const removed = beforeElements.filter(e => !afterMap.has(e.id))
  const changed = afterElements.filter(e => {
    const prev = beforeMap.get(e.id)
    return prev && (prev.name !== e.name || prev.raw !== e.raw)
  })
  const unchanged = afterElements.filter(e => {
    const prev = beforeMap.get(e.id)
    return prev && prev.name === e.name && prev.raw === e.raw
  })

  return { added, removed, changed, unchanged }
}

// --- SVG 생성 ---

const COLORS = {
  added: { bg: '#dcfce7', border: '#16a34a', text: '#15803d' },
  removed: { bg: '#fecaca', border: '#dc2626', text: '#b91c1c' },
  changed: { bg: '#fed7aa', border: '#ea580c', text: '#c2410c' },
  unchanged: { bg: '#f3f4f6', border: '#9ca3af', text: '#4b5563' },
}

const SHAPES = {
  task: { width: 160, height: 60, rx: 8 },
  gateway: { width: 50, height: 50, rx: 0 },  // diamond
  event: { width: 36, height: 36, rx: 18 },   // circle
  participant: { width: 0, height: 40, rx: 4 },
  lane: { width: 0, height: 30, rx: 2 },
  flow: { width: 0, height: 0, rx: 0 },
}

function generateSvg(diff, fileName) {
  const allElements = [
    ...diff.added.map(e => ({ ...e, status: 'added' })),
    ...diff.removed.map(e => ({ ...e, status: 'removed' })),
    ...diff.changed.map(e => ({ ...e, status: 'changed' })),
    ...diff.unchanged.map(e => ({ ...e, status: 'unchanged' })),
  ].filter(e => e.type !== 'flow')  // flow는 별도 처리

  // 레이아웃: 타입별 그룹, 좌→우 배치
  const groups = {}
  for (const el of allElements) {
    if (!groups[el.type]) groups[el.type] = []
    groups[el.type].push(el)
  }

  const padding = 20
  const colGap = 30
  const rowGap = 20
  let y = padding + 40  // 제목 공간
  const positions = []

  // 범례
  const legendY = padding

  // 타입별 행
  const typeLabels = { participant: '참여자', lane: '레인', event: '이벤트', gateway: '게이트웨이', task: '태스크' }
  for (const type of ['participant', 'lane', 'event', 'gateway', 'task']) {
    const elements = groups[type]
    if (!elements || elements.length === 0) continue

    y += 25  // 타입 레이블
    let x = padding + 80  // 레이블 공간

    for (const el of elements) {
      const shape = SHAPES[el.type]
      const w = shape.width || 160
      const h = shape.height || 40
      positions.push({ ...el, x, y, w, h })
      x += w + colGap
    }

    y += (SHAPES[type]?.height || 40) + rowGap
  }

  // 전체 크기 계산
  const maxX = Math.max(400, ...positions.map(p => p.x + p.w + padding))
  const maxY = y + 60  // 범례 공간

  // SVG 생성
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}">\n`
  svg += `  <rect width="100%" height="100%" fill="white" rx="8"/>\n`

  // 제목
  svg += `  <text x="${padding}" y="${legendY + 16}" font-family="system-ui, sans-serif" font-size="14" font-weight="bold" fill="#1f2937">${fileName} — BPMN Diff</text>\n`

  // 범례
  const legendItems = [
    { label: '추가', color: COLORS.added },
    { label: '삭제', color: COLORS.removed },
    { label: '변경', color: COLORS.changed },
    { label: '유지', color: COLORS.unchanged },
  ]
  let lx = maxX - padding - legendItems.length * 80
  for (const item of legendItems) {
    svg += `  <rect x="${lx}" y="${legendY + 4}" width="12" height="12" rx="2" fill="${item.color.bg}" stroke="${item.color.border}" stroke-width="1.5"/>\n`
    svg += `  <text x="${lx + 16}" y="${legendY + 14}" font-family="system-ui, sans-serif" font-size="11" fill="${item.color.text}">${item.label}</text>\n`
    lx += 80
  }

  // 타입 레이블 + 요소 렌더링
  let currentType = null
  for (const pos of positions) {
    const color = COLORS[pos.status]

    if (pos.type !== currentType) {
      currentType = pos.type
      svg += `  <text x="${padding}" y="${pos.y + (pos.h / 2) + 4}" font-family="system-ui, sans-serif" font-size="11" fill="#6b7280" font-weight="600">${typeLabels[pos.type] || pos.type}</text>\n`
    }

    if (pos.type === 'gateway') {
      // 다이아몬드
      const cx = pos.x + pos.w / 2
      const cy = pos.y + pos.h / 2
      const hw = pos.w / 2
      const hh = pos.h / 2
      svg += `  <polygon points="${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}" fill="${color.bg}" stroke="${color.border}" stroke-width="2"/>\n`
      if (pos.name) {
        svg += `  <text x="${cx}" y="${cy + hh + 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="${color.text}">${truncate(pos.name, 20)}</text>\n`
      }
    } else if (pos.type === 'event') {
      // 원
      const cx = pos.x + pos.w / 2
      const cy = pos.y + pos.h / 2
      svg += `  <circle cx="${cx}" cy="${cy}" r="${pos.w / 2}" fill="${color.bg}" stroke="${color.border}" stroke-width="2"/>\n`
      if (pos.name) {
        svg += `  <text x="${cx}" y="${cy + pos.w / 2 + 14}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="${color.text}">${truncate(pos.name, 20)}</text>\n`
      }
    } else {
      // 사각형 (task, participant, lane)
      svg += `  <rect x="${pos.x}" y="${pos.y}" width="${pos.w}" height="${pos.h}" rx="${SHAPES[pos.type]?.rx || 4}" fill="${color.bg}" stroke="${color.border}" stroke-width="2"/>\n`
      const displayName = pos.name || pos.id
      svg += `  <text x="${pos.x + pos.w / 2}" y="${pos.y + pos.h / 2 + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="${color.text}">${truncate(displayName, 22)}</text>\n`
    }

    // 상태 뱃지
    if (pos.status !== 'unchanged') {
      const badgeLabels = { added: '+', removed: '−', changed: '~' }
      svg += `  <circle cx="${pos.x + pos.w - 4}" cy="${pos.y + 4}" r="8" fill="${color.border}"/>\n`
      svg += `  <text x="${pos.x + pos.w - 4}" y="${pos.y + 8}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="white" font-weight="bold">${badgeLabels[pos.status]}</text>\n`
    }
  }

  // 변경 요약
  svg += `  <text x="${padding}" y="${maxY - 20}" font-family="system-ui, sans-serif" font-size="11" fill="#6b7280">`
  svg += `추가: ${diff.added.filter(e => e.type !== 'flow').length} · `
  svg += `삭제: ${diff.removed.filter(e => e.type !== 'flow').length} · `
  svg += `변경: ${diff.changed.filter(e => e.type !== 'flow').length} · `
  svg += `유지: ${diff.unchanged.filter(e => e.type !== 'flow').length}`
  svg += `</text>\n`

  svg += `</svg>\n`
  return svg
}

function truncate(str, max) {
  return str.length > max ? str.substring(0, max - 1) + '…' : str
}

// --- Diff 요약 (마크다운) ---

function generateDiffSummary(diff, fileName) {
  const lines = [`### ${fileName}\n`]

  if (diff.added.length > 0) {
    lines.push(`**추가됨:**`)
    for (const e of diff.added) {
      lines.push(`- 🟢 [${e.type}] ${e.name || e.id}`)
    }
    lines.push('')
  }
  if (diff.removed.length > 0) {
    lines.push(`**삭제됨:**`)
    for (const e of diff.removed) {
      lines.push(`- 🔴 [${e.type}] ${e.name || e.id}`)
    }
    lines.push('')
  }
  if (diff.changed.length > 0) {
    lines.push(`**변경됨:**`)
    for (const e of diff.changed) {
      lines.push(`- 🟠 [${e.type}] ${e.name || e.id}`)
    }
    lines.push('')
  }
  if (diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0) {
    lines.push('변경사항 없음\n')
  }

  return lines.join('\n')
}

// --- 메인 실행 ---

const bpmnFiles = fs.existsSync(AFTER_DIR)
  ? fs.readdirSync(AFTER_DIR).filter(f => f.endsWith('.bpmn'))
  : []

if (bpmnFiles.length === 0) {
  console.log('변경된 BPMN 파일이 없습니다.')
  process.exit(0)
}

let totalSummary = '## BPMN 변경사항\n\n'

for (const file of bpmnFiles) {
  const beforePath = path.join(BEFORE_DIR, file)
  const afterPath = path.join(AFTER_DIR, file)

  const beforeXml = fs.existsSync(beforePath) ? fs.readFileSync(beforePath, 'utf-8') : ''
  const afterXml = fs.readFileSync(afterPath, 'utf-8')

  const beforeElements = extractElements(beforeXml)
  const afterElements = extractElements(afterXml)
  const diff = analyzeDiff(beforeElements, afterElements)

  const baseName = path.basename(file, '.bpmn')

  // SVG 생성
  const svg = generateSvg(diff, baseName)
  fs.writeFileSync(path.join(SVG_DIR, `${baseName}.svg`), svg)

  // Diff 요약 마크다운
  const summary = generateDiffSummary(diff, baseName)
  fs.writeFileSync(path.join(DIFF_DIR, `${baseName}.md`), summary)
  totalSummary += summary + '\n'

  console.log(`${baseName}: 추가 ${diff.added.length}, 삭제 ${diff.removed.length}, 변경 ${diff.changed.length}`)
}

// 전체 요약 저장
fs.writeFileSync(path.join(OUTPUT_DIR, 'bpmn-diff-summary.md'), totalSummary)
console.log(`\nSVG 변환 완료: ${bpmnFiles.length}개 파일 → ${SVG_DIR}`)
console.log(`Diff 요약 → ${path.join(OUTPUT_DIR, 'bpmn-diff-summary.md')}`)
