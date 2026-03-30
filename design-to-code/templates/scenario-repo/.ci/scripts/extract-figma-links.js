#!/usr/bin/env node
/**
 * extract-figma-links.js
 * Figma API를 통해 관련 화면의 버전 링크를 추출합니다.
 *
 * 환경변수:
 *   FIGMA_TOKEN    - Figma Personal Access Token
 *   FIGMA_FILE_KEY - Figma 파일 키
 *
 * 출력: .ci/output/figma-links.json
 */

const fs = require('fs')
const path = require('path')

const OUTPUT_DIR = path.join(__dirname, '..', 'output')
const FIGMA_TOKEN = process.env.FIGMA_TOKEN
const FIGMA_FILE_KEY = process.env.FIGMA_FILE_KEY

if (!FIGMA_TOKEN || !FIGMA_FILE_KEY) {
  console.log('Figma 환경변수 미설정 — Figma 링크 추출 건너뜀')
  fs.writeFileSync(
    path.join(OUTPUT_DIR, 'figma-links.json'),
    JSON.stringify({ links: [], message: 'Figma 환경변수 미설정' }, null, 2)
  )
  process.exit(0)
}

async function fetchFigmaVersions() {
  const response = await fetch(
    `https://api.figma.com/v1/files/${FIGMA_FILE_KEY}/versions`,
    { headers: { 'X-Figma-Token': FIGMA_TOKEN } }
  )

  if (!response.ok) {
    throw new Error(`Figma API 오류: ${response.status} ${response.statusText}`)
  }

  const data = await response.json()
  return data.versions || []
}

async function main() {
  try {
    const versions = await fetchFigmaVersions()

    // 최근 5개 버전만 추출
    const recentVersions = versions.slice(0, 5).map(v => ({
      id: v.id,
      label: v.label || '(이름 없음)',
      created_at: v.created_at,
      user: v.user?.handle || 'unknown',
      link: `https://www.figma.com/design/${FIGMA_FILE_KEY}?version-id=${v.id}`
    }))

    const output = {
      file_key: FIGMA_FILE_KEY,
      file_url: `https://www.figma.com/design/${FIGMA_FILE_KEY}`,
      versions: recentVersions
    }

    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'figma-links.json'),
      JSON.stringify(output, null, 2)
    )

    console.log(`Figma 버전 ${recentVersions.length}개 추출 완료`)
  } catch (error) {
    console.error(`Figma 링크 추출 실패: ${error.message}`)
    fs.writeFileSync(
      path.join(OUTPUT_DIR, 'figma-links.json'),
      JSON.stringify({ links: [], error: error.message }, null, 2)
    )
  }
}

main()
