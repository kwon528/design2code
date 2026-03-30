import { Command, type Child } from "@tauri-apps/plugin-shell";

export interface ClaudeResult {
  success: boolean;
  result?: string;
  error?: string;
}

export interface ClaudeOptions {
  cwd: string;
  allowedTools?: string[];
  onOutput?: (text: string) => void;
}

// 현재 실행 중인 프로세스 (중단용) — 기존 호환
let currentChild: Child | null = null;

// 프로젝트별 실행 중인 프로세스 맵
const childMap = new Map<string, Child>();

/**
 * 실행 중인 Claude Code 프로세스를 중단합니다.
 * projectId가 주어지면 해당 프로젝트의 child만 kill, 없으면 기존 동작.
 */
export async function abortClaude(projectId?: string): Promise<void> {
  if (projectId) {
    const child = childMap.get(projectId);
    if (child) {
      try {
        await child.kill();
      } catch {}
      childMap.delete(projectId);
    }
  } else {
    if (currentChild) {
      try {
        await currentChild.kill();
      } catch {}
      currentChild = null;
    }
  }
}

/**
 * stream-json 이벤트를 읽기 좋은 텍스트로 변환
 */
let eventCounter = 0;
let processedBlockCount = 0;  // 이미 처리한 content 블록 수 추적

function resetStreamState() {
  eventCounter = 0;
  processedBlockCount = 0;
}

function formatStreamEvent(event: Record<string, unknown>): string | null {
  const timestamp = new Date().toLocaleTimeString("ko-KR", { hour12: false });

  if (event.type === "assistant" && event.message) {
    const msg = event.message as Record<string, unknown>;
    const content = msg.content as Array<Record<string, unknown>>;
    if (!content) return null;

    // 이미 처리한 블록은 스킵 (stream-json은 누적 방식)
    const newBlocks = content.slice(processedBlockCount);
    processedBlockCount = content.length;

    if (newBlocks.length === 0) return null;

    const lines: string[] = [];
    for (const block of newBlocks) {
      if (block.type === "text" && block.text) {
        const text = String(block.text);
        // 긴 텍스트는 첫 200자 + 줄 수 표시
        if (text.length > 200) {
          const lineCount = text.split("\n").length;
          lines.push(`${text.slice(0, 200)}... (${lineCount}줄)`);
        } else {
          lines.push(text);
        }
      } else if (block.type === "tool_use") {
        eventCounter++;
        const name = String(block.name || "unknown");
        const input = block.input as Record<string, unknown> | undefined;
        let detail = "";
        let extra = "";

        if (input) {
          if (name === "Write") {
            const filePath = String(input.file_path || input.path || "");
            const fileName = filePath.split("/").pop() || "";
            const content = String(input.content || "");
            const lineCount = content.split("\n").length;
            detail = fileName;
            extra = `(${lineCount}줄 작성)`;
          } else if (name === "Read") {
            const filePath = String(input.file_path || input.path || "");
            detail = filePath.split("/").pop() || "";
            extra = "(읽기)";
          } else if (name === "Edit") {
            const filePath = String(input.file_path || input.path || "");
            detail = filePath.split("/").pop() || "";
            extra = "(수정)";
          } else if (name === "Bash") {
            const cmd = String(input.command || "");
            detail = cmd.length > 80 ? cmd.slice(0, 80) + "..." : cmd;
          } else if (name === "Glob") {
            detail = String(input.pattern || "");
          } else if (name === "Grep") {
            detail = `"${String(input.pattern || "")}"`;
          } else {
            const firstVal = Object.values(input)[0];
            if (firstVal) {
              detail = String(firstVal);
              if (detail.length > 60) detail = detail.slice(0, 60) + "...";
            }
          }
        }

        const prefix = `[${timestamp}] #${eventCounter}`;
        lines.push(extra ? `${prefix} [${name}] ${detail} ${extra}` : `${prefix} [${name}] ${detail}`);
      } else if (block.type === "tool_result") {
        const resultContent = block.content;
        let preview = "";
        if (typeof resultContent === "string") {
          preview = resultContent.length > 150 ? resultContent.slice(0, 150) + "..." : resultContent;
        } else if (Array.isArray(resultContent)) {
          // tool_result content가 배열일 수 있음
          for (const item of resultContent) {
            if (typeof item === "object" && item && "text" in item) {
              const text = String((item as Record<string, unknown>).text || "");
              preview = text.length > 150 ? text.slice(0, 150) + "..." : text;
              break;
            }
          }
        }
        if (preview) {
          lines.push(`  ✓ ${preview}`);
        } else {
          lines.push("  ✓ 완료");
        }
      }
    }
    return lines.length > 0 ? lines.join("\n") : null;
  }

  if (event.type === "result") {
    return null; // 최종 결과는 별도 처리
  }

  return null;
}

/**
 * Claude Code CLI를 --print 모드로 실행.
 * stream-json + verbose로 실시간 스트리밍 출력.
 */
export async function runClaude(
  prompt: string,
  options: ClaudeOptions & { projectId?: string }
): Promise<ClaudeResult> {
  const { cwd, allowedTools, onOutput, projectId } = options;
  const defaultTools = "Read,Write,Edit,Bash,Glob,Grep,mcp__github__*";
  const toolsArg = allowedTools
    ? [...allowedTools, "mcp__github__*"].join(",")
    : defaultTools;

  // 프롬프트를 임시 파일로 저장, run.sh 스크립트로 실행 → 이스케이핑 문제 완전 회피
  const tmpDir = `/tmp/dtc-run-${Date.now()}`;
  const mcpConfig = JSON.stringify({
    mcpServers: {
      github: { type: "stdio", command: "gh", args: ["mcp"] },
    },
  });

  // 프롬프트 파일 + 실행 스크립트 작성
  await Command.create("bash", [
    "-c",
    `mkdir -p '${tmpDir}' && cat > '${tmpDir}/prompt.txt' << 'DTCPROMPTEOF'\n${prompt}\nDTCPROMPTEOF`,
  ]).execute();

  const mcpEscaped = mcpConfig.replace(/'/g, "'\\''");
  await Command.create("bash", [
    "-c",
    `cat > '${tmpDir}/run.sh' << 'DTCRUNEOF'
#!/bin/bash
PROMPT=$(cat '${tmpDir}/prompt.txt')
claude -p "$PROMPT" --output-format stream-json --verbose --allowedTools '${toolsArg}' --mcp-config '${mcpEscaped}'
rm -rf '${tmpDir}'
DTCRUNEOF
chmod +x '${tmpDir}/run.sh'`,
  ]).execute();

  const cmd = Command.create(
    "bash",
    ["-c", `bash '${tmpDir}/run.sh'`],
    { cwd }
  );

  // 스트림 상태 리셋
  resetStreamState();

  let finalResult = "";
  let stderr = "";
  let displayLines: string[] = [];
  let stdoutBuffer = "";  // 줄 버퍼링

  const processJsonLine = (jsonStr: string) => {
    try {
      const event = JSON.parse(jsonStr);
      const formatted = formatStreamEvent(event as Record<string, unknown>);
      if (formatted) {
        const msg = event as Record<string, unknown>;
        if (msg.type === "assistant" && msg.message) {
          const content = (msg.message as Record<string, unknown>).content as Array<Record<string, unknown>>;
          if (content) {
            for (const block of content) {
              if (block.type === "text" && block.text) {
                finalResult = String(block.text);
              }
            }
          }
        }

        displayLines.push(formatted);
        if (onOutput) onOutput(displayLines.join("\n"));
      }

      if ((event as Record<string, unknown>).type === "result") {
        const result = (event as Record<string, unknown>).result;
        if (result) finalResult = String(result);
      }
    } catch {
      // JSON 파싱 실패 — 버퍼에 남겨둠 (잘린 줄일 수 있음)
    }
  };

  cmd.stdout.on("data", (chunk: string) => {
    stdoutBuffer += chunk;
    // 줄바꿈으로 분리하여 각 줄을 처리
    const lines = stdoutBuffer.split("\n");
    // 마지막 줄은 불완전할 수 있으므로 버퍼에 보관
    stdoutBuffer = lines.pop() || "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      processJsonLine(trimmed);
    }
  });

  cmd.stderr.on("data", (line: string) => {
    stderr += line + "\n";
  });

  const child = await cmd.spawn();
  currentChild = child;
  if (projectId) {
    childMap.set(projectId, child);
  }

  return new Promise<ClaudeResult>((resolve, reject) => {
    cmd.on("close", (data: { code: number | null }) => {
      // 남은 버퍼 처리
      if (stdoutBuffer.trim()) {
        processJsonLine(stdoutBuffer.trim());
        stdoutBuffer = "";
      }

      currentChild = null;
      if (projectId) {
        childMap.delete(projectId);
      }
      if (data.code !== 0 && data.code !== null) {
        reject(new Error(stderr || `Claude Code 실행 실패 (exit code: ${data.code})`));
      } else {
        resolve({ success: true, result: finalResult || displayLines.join("\n") });
      }
    });

    cmd.on("error", (error: string) => {
      currentChild = null;
      if (projectId) {
        childMap.delete(projectId);
      }
      reject(new Error(error));
    });
  });
}

/**
 * BPMN 자동 생성
 */
export async function generateBpmn(
  projectPath: string,
  slug: string,
  onOutput?: (text: string) => void
): Promise<ClaudeResult> {
  const scenariosDir = `${projectPath}/${slug}-scenarios`;

  // 시나리오 파일 존재 여부 확인
  try {
    const countResult = await Command.create("bash", [
      "-c",
      `ls '${scenariosDir}/scenarios/'*.md 2>/dev/null | grep -v overview.md | wc -l`,
    ]).execute();

    const scenarioCount = parseInt((countResult.stdout || "0").trim(), 10);

    if (scenarioCount === 0) {
      const overviewResult = await Command.create("bash", [
        "-c",
        `cat '${scenariosDir}/scenarios/overview.md' 2>/dev/null || echo ""`,
      ]).execute();
      const content = (overviewResult.stdout || "").trim();

      if (!content || content.includes("{서비스에 대한")) {
        return {
          success: false,
          error: "시나리오가 작성되지 않았습니다. 먼저 시나리오를 작성해주세요.",
        };
      }
    }
  } catch {
    // Tauri shell을 사용할 수 없는 환경에서는 검증을 건너뜀
  }

  const prompt = [
    "scenarios/ 디렉토리의 모든 .md 파일을 읽고,",
    "각각에 대해 bpmn/ 디렉토리에 BPMN 2.0 XML 파일을 생성해줘.",
    "Swim Lane 은 사용자/Frontend/Backend/외부시스템으로 구분.",
    "BPMN 2.0 표준, bpmn.io 호환 형식으로 작성.",
    "XOR 게이트웨이: 조건 분기, AND 게이트웨이: 병렬 처리.",
    "시나리오의 에러 핸들링은 BPMN 에러 경로로 매핑.",
    "기존 파일이 있으면 덮어써줘.",
    "",
    "중요: bpmndi:BPMNDiagram 섹션에 모든 요소의 위치 정보를 반드시 포함해야 한다.",
    "모든 Task, Gateway, StartEvent, EndEvent에 대해 bpmndi:BPMNShape를 생성하고,",
    "모든 SequenceFlow, MessageFlow에 대해 bpmndi:BPMNEdge를 생성해야 한다.",
    "Shape가 누락되면 bpmn.io에서 렌더링되지 않으므로 절대 빠뜨리지 마라.",
    "Participant는 가로 방향(isHorizontal=true)으로 배치하고,",
    "각 Participant 내부의 요소들은 좌→우 순서로 적절히 배치해줘.",
    "요소 간 간격은 최소 80px, Task 크기는 width=160 height=80으로 통일.",
  ].join(" ");

  return runClaude(prompt, {
    cwd: scenariosDir,
    allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
    onOutput,
  });
}

/**
 * AI 작업 패널용 범용 함수 (스트리밍 지원)
 */
export async function runTask(
  project: { path: string; slug: string },
  prompt: string,
  onOutput?: (text: string) => void,
  projectId?: string,
  tab?: string
): Promise<string> {
  // 탭에 따라 작업 디렉토리 변경
  let cwd: string;
  if (tab === "dev") {
    cwd = `${project.path}/${project.slug}-dev`;
  } else if (tab === "demo") {
    cwd = `${project.path}/${project.slug}-demo`;
  } else {
    cwd = `${project.path}/${project.slug}-scenarios`;
  }
  const result = await runClaude(prompt, { cwd, onOutput, projectId });
  if (!result.success) {
    throw new Error(result.error || "Claude Code 실행 실패");
  }
  return result.result || "";
}

/**
 * 코드 생성
 */
export async function generateCode(
  projectPath: string,
  slug: string,
  prompt?: string,
  onOutput?: (text: string) => void,
  target: "dev" | "demo" = "dev"
): Promise<ClaudeResult> {
  const targetDir = `${projectPath}/${slug}-${target}`;
  const scenariosDir = `${projectPath}/${slug}-scenarios`;

  // 시나리오/BPMN은 scenarios 폴더에 있으므로 절대 경로로 참조
  const contextPrefix = `시나리오는 ${scenariosDir}/scenarios/ 에, BPMN은 ${scenariosDir}/bpmn/ 에 있어. 코드는 현재 디렉토리(${targetDir})에 생성해줘.`;
  const docSuffix = [
    "",
    "중요: 기존 DEV_STATUS.md가 있으면 반드시 먼저 읽고, 기존 기술 스택과 구현 내용을 이어서 작업해줘.",
    "다른 기술 스택으로 새로 만들지 말고, 기존 스택을 유지할 것.",
    "",
    "코드 생성 완료 후 반드시 현재 디렉토리에 DEV_STATUS.md 파일을 작성/업데이트해줘. 내용:",
    "1. ## 기술 스택 — 사용 중인 기술 스택 (예: Next.js + Express.js + PostgreSQL)",
    "2. ## 구현된 시나리오 — 구현 완료된 시나리오 파일명 목록 (예: auth.md, todo-crud.md)",
    "3. ## 진행사항 — 이번에 생성/수정한 내용 요약",
    "4. ## 기능 설명 — 구현된 기능 목록과 설명",
    "5. ## 실행 방법 — 설치, 환경변수 설정, 실행 명령어",
    "6. ## 프로젝트 구조 — 생성된 파일/폴더 트리",
    "7. ## 참고사항 — 주의점, 미구현 사항, 다음 단계",
  ].join("\n");
  const fullPrompt = prompt
    ? `${contextPrefix} ${prompt}\n\n${docSuffix}`
    : `${contextPrefix} 시나리오와 BPMN을 참고하여 코드를 생성해줘. 기존 프로젝트 구조와 컨벤션을 따를 것.\n\n${docSuffix}`;

  return runClaude(fullPrompt, {
    cwd: targetDir,
    allowedTools: ["Read", "Write", "Edit", "Bash", "Glob", "Grep"],
    onOutput,
  });
}
