#!/usr/bin/env node
/**
 * extract-diff.js
 * 변경된 시나리오 md / BPMN 파일의 이전/이후 내용을 추출합니다.
 *
 * 출력: .ci/output/ 디렉토리에 before/after 파일 쌍 생성
 */

const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.join(__dirname, '..', 'output')

// 출력 디렉토리 생성
fs.mkdirSync(path.join(OUTPUT_DIR, 'before'), { recursive: true })
fs.mkdirSync(path.join(OUTPUT_DIR, 'after'), { recursive: true })

// 변경된 시나리오 md 파일
const mdFiles = execSync('git diff --name-only origin/main HEAD -- "scenarios/*.md"')
  .toString().trim().split('\n').filter(Boolean)

// 변경된 BPMN 파일
const bpmnFiles = execSync('git diff --name-only origin/main HEAD -- "bpmn/*.bpmn"')
  .toString().trim().split('\n').filter(Boolean)

const allFiles = [...mdFiles, ...bpmnFiles]

for (const file of allFiles) {
  const basename = path.basename(file)

  // 이전 버전 (main 브랜치)
  try {
    const before = execSync(`git show origin/main:${file}`).toString()
    fs.writeFileSync(path.join(OUTPUT_DIR, 'before', basename), before)
  } catch {
    // 신규 파일인 경우 이전 버전 없음
    fs.writeFileSync(path.join(OUTPUT_DIR, 'before', basename), '')
  }

  // 이후 버전 (현재 HEAD)
  const after = fs.readFileSync(file, 'utf-8')
  fs.writeFileSync(path.join(OUTPUT_DIR, 'after', basename), after)
}

console.log(`추출 완료: ${allFiles.length}개 파일 (md: ${mdFiles.length}, bpmn: ${bpmnFiles.length})`)
