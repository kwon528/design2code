#!/usr/bin/env node

/**
 * Claude Code SDK Runner
 *
 * @anthropic-ai/claude-code 는 라이브러리가 아닌 CLI 도구이므로,
 * child_process.spawn 으로 `claude` CLI 를 --print 모드로 실행합니다.
 *
 * Usage:
 *   node run-claude.mjs <prompt> [cwd] [allowedTools]
 *
 * - prompt: Claude에게 보낼 프롬프트 (필수)
 * - cwd: 작업 디렉토리 (기본: process.cwd())
 * - allowedTools: 쉼표 구분 도구 목록 (기본: Read,Write,Edit,Bash,Glob,Grep)
 *
 * 결과는 stdout 으로 JSON 출력:
 *   { success: true, result: <string> }
 *   { success: false, error: <string> }
 */

import { spawn } from "node:child_process";
import { resolve } from "node:path";

const prompt = process.argv[2];
const cwd = process.argv[3] || process.cwd();
const allowedToolsArg = process.argv[4] || "Read,Write,Edit,Bash,Glob,Grep";

if (!prompt) {
  console.log(
    JSON.stringify({ success: false, error: "prompt argument is required" })
  );
  process.exit(1);
}

const allowedTools = allowedToolsArg.split(",").map((t) => t.trim());

// claude CLI 경로: 같은 node_modules 에 설치되어 있으므로
// npx 없이 직접 bin 경로를 resolve
const claudeBin = resolve(
  import.meta.dirname,
  "../../node_modules/.bin/claude"
);

const args = [
  "--print", // non-interactive, 결과만 stdout 출력
  "--output-format",
  "json", // JSON 형식 출력
  "--verbose", // 상세 로그 (stderr)
];

// --allowed-tools 플래그 추가
for (const tool of allowedTools) {
  args.push("--allowedTools", tool);
}

// 프롬프트는 stdin 으로 전달 (긴 프롬프트도 안전하게 처리)
args.push("--prompt", prompt);

try {
  const result = await runClaude(args, cwd);
  console.log(JSON.stringify({ success: true, result }));
} catch (err) {
  console.log(
    JSON.stringify({
      success: false,
      error: err instanceof Error ? err.message : String(err),
    })
  );
  process.exit(1);
}

/**
 * claude CLI 를 spawn 하고 결과를 수집
 */
function runClaude(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(claudeBin, args, {
      cwd,
      stdio: ["pipe", "pipe", "pipe"],
      env: {
        ...process.env,
        // non-interactive 모드 보장
        CI: "true",
      },
    });

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      // stderr 는 진행 상황 로그이므로 실시간 출력 (디버그용)
      process.stderr.write(chunk);
    });

    child.on("error", (err) => {
      reject(new Error(`Failed to spawn claude: ${err.message}`));
    });

    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `claude exited with code ${code}: ${stderr || "(no stderr)"}`
          )
        );
        return;
      }

      // --output-format json 일 때 stdout 은 JSON 문자열
      try {
        const parsed = JSON.parse(stdout);
        resolve(parsed);
      } catch {
        // JSON 파싱 실패 시 raw text 반환
        resolve(stdout.trim());
      }
    });
  });
}
