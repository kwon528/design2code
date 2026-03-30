#!/usr/bin/env node
/**
 * post-pr-comment.js
 * md diff, BPMN SVG, Figma 링크를 조합하여 PR 본문에 코멘트를 삽입합니다.
 *
 * 환경변수:
 *   GH_TOKEN   - GitHub Personal Access Token
 *   PR_NUMBER  - PR 번호
 *
 * 입력: .ci/output/ 디렉토리의 파일들
 */

const { execSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.join(__dirname, '..', 'output')
const PR_NUMBER = process.env.PR_NUMBER

if (!PR_NUMBER) {
  console.error('PR_NUMBER 환경변수가 필요합니다.')
  process.exit(1)
}

// md diff 섹션 생성
function buildMdDiffSection() {
  const beforeDir = path.join(OUTPUT_DIR, 'before')
  const afterDir = path.join(OUTPUT_DIR, 'after')

  const mdFiles = fs.readdirSync(afterDir).filter(f => f.endsWith('.md'))
  if (mdFiles.length === 0) return ''

  let section = `<details>\n<summary>시나리오 변경 (${mdFiles.length}개 파일)</summary>\n\n`

  for (const file of mdFiles) {
    const before = fs.existsSync(path.join(beforeDir, file))
      ? fs.readFileSync(path.join(beforeDir, file), 'utf-8')
      : ''
    const after = fs.readFileSync(path.join(afterDir, file), 'utf-8')

    if (before === after) continue

    section += `### ${file}\n\n`
    if (!before) {
      section += '> 신규 파일\n\n'
    }
  }

  section += `</details>\n\n`
  return section
}

// BPMN SVG + diff 요약 섹션 생성
function buildBpmnSection() {
  const svgDir = path.join(OUTPUT_DIR, 'svg')
  const diffDir = path.join(OUTPUT_DIR, 'diff')
  if (!fs.existsSync(svgDir)) return ''

  const svgFiles = fs.readdirSync(svgDir).filter(f => f.endsWith('.svg'))
  if (svgFiles.length === 0) return ''

  let section = `<details>\n<summary>BPMN 변경 (${svgFiles.length}개 다이어그램)</summary>\n\n`

  for (const file of svgFiles) {
    const baseName = path.basename(file, '.svg')
    section += `#### ${baseName}\n\n`

    // diff 요약 (마크다운)
    const diffPath = path.join(diffDir, `${baseName}.md`)
    if (fs.existsSync(diffPath)) {
      const diffContent = fs.readFileSync(diffPath, 'utf-8')
      // ### 제목 제거 (이미 #### 로 표시)
      section += diffContent.replace(/^### .+\n/, '') + '\n'
    }

    // SVG 인라인 삽입 (GitHub에서 렌더링됨)
    const svgContent = fs.readFileSync(path.join(svgDir, file), 'utf-8')
    section += svgContent + '\n\n'
  }

  section += `</details>\n\n`
  return section
}

// Figma 링크 섹션 생성
function buildFigmaSection() {
  const figmaPath = path.join(OUTPUT_DIR, 'figma-links.json')
  if (!fs.existsSync(figmaPath)) return ''

  const figma = JSON.parse(fs.readFileSync(figmaPath, 'utf-8'))
  if (!figma.versions || figma.versions.length === 0) return ''

  let section = `**Figma**: [파일 열기](${figma.file_url})`

  const latest = figma.versions[0]
  if (latest) {
    section += ` · [${latest.label} 확인하기](${latest.link})`
  }

  section += '\n\n'
  return section
}

// 전체 코멘트 조립
const mdSection = buildMdDiffSection()
const bpmnSection = buildBpmnSection()
const figmaSection = buildFigmaSection()

const comment = `## 변경사항 미리보기

${mdSection}${bpmnSection}${figmaSection}
> AI 변경 요약이 필요하면 Claude Code를 실행하세요:
> \`이 PR의 변경된 시나리오 md, BPMN diff 읽고 변경 요약 생성해서 PR 본문에 추가해줘\`
`

// PR 코멘트 삽입
const escapedComment = comment.replace(/'/g, "'\\''")
try {
  execSync(`gh pr comment ${PR_NUMBER} --body '${escapedComment}'`, {
    env: { ...process.env, GH_TOKEN: process.env.GH_TOKEN }
  })
  console.log(`PR #${PR_NUMBER}에 Preview 코멘트 삽입 완료`)
} catch (error) {
  console.error(`PR 코멘트 삽입 실패: ${error.message}`)
  process.exit(1)
}
