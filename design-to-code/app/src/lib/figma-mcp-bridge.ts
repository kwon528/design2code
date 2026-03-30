/**
 * Figma MCP Bridge
 *
 * App(brain)이 자료를 준비하고, 대화형 Claude 세션(hands)이 Figma MCP 호출만 실행하는 브릿지.
 * 클라우드 MCP는 대화형 세션에서만 동작하므로, Terminal.app에서 claude를 실행한다.
 *
 * 흐름:
 * 1. App이 시나리오/BPMN/규칙을 수집하여 태스크 파일 작성
 * 2. osascript로 Terminal.app 열어서 대화형 claude 실행
 * 3. Claude가 태스크 파일 읽고 MCP 호출 → 결과 파일 작성
 * 4. App이 결과 파일 폴링하여 결과 반영
 */

import { Command } from "@tauri-apps/plugin-shell";

// --- Types ---

export interface BridgeTask {
  version: 1;
  id: string;
  operation: "create_file" | "modify_design" | "get_screenshot" | "save_version" | "design_reverse_pr";
  params: Record<string, unknown>;
}

export interface BridgeResult {
  version: 1;
  taskId: string;
  status: "success" | "error";
  data: Record<string, unknown> | null;
  error: string | null;
}

export type BridgeStatus =
  | "idle"
  | "preparing"
  | "terminal_open"
  | "waiting"
  | "success"
  | "error";

export interface CreateFileParams {
  projectName: string;
  planKey?: string;
  editorType?: string;
}

export interface ModifyDesignParams {
  figmaFileKey: string;
  request: string;
}

export interface GetScreenshotParams {
  figmaFileKey: string;
  nodeId?: string;
}

export interface SaveVersionParams {
  figmaFileKey: string;
  description: string;
}

export interface DesignReversePRParams {
  figmaFileKey: string;
  message?: string;
}

// --- Module-level state (탭 전환 시에도 유지) ---

interface BridgeState {
  status: BridgeStatus;
  message: string;
  taskId: string | null;
}

const stateStore = new Map<string, BridgeState>();

export function getBridgeState(scenariosDir: string): BridgeState {
  return stateStore.get(scenariosDir) || { status: "idle", message: "", taskId: null };
}

// --- Bridge Class ---

export class FigmaMcpBridge {
  private bridgeDir: string;
  private taskFile: string;
  private resultFile: string;
  private promptFile: string;

  onStatusChange?: (status: BridgeStatus, message?: string) => void;

  constructor(private scenariosDir: string) {
    this.bridgeDir = `${scenariosDir}/.figma-bridge`;
    this.taskFile = `${this.bridgeDir}/task.json`;
    this.resultFile = `${this.bridgeDir}/result.json`;
    this.promptFile = `${this.bridgeDir}/prompt.txt`;
  }

  // --- Public Methods ---

  async createFile(params: CreateFileParams): Promise<BridgeResult> {
    const taskId = crypto.randomUUID();
    const task: BridgeTask = {
      version: 1,
      id: taskId,
      operation: "create_file",
      params: {
        fileName: `${params.projectName} — Design`,
        planKey: params.planKey || "auto",
        editorType: params.editorType || "design",
      },
    };

    return this.execute(task);
  }

  async modifyDesign(params: ModifyDesignParams): Promise<BridgeResult> {
    const taskId = crypto.randomUUID();

    this.setStatus("preparing", "자료 수집 중...");
    const materials = await this.gatherMaterials();

    const task: BridgeTask = {
      version: 1,
      id: taskId,
      operation: "modify_design",
      params: {
        figmaFileKey: params.figmaFileKey,
        request: params.request,
        scenarios: materials.scenarios,
        bpmnSummary: materials.bpmnSummary,
        roleGuide: materials.roleGuide,
      },
    };

    return this.execute(task);
  }

  async getScreenshot(params: GetScreenshotParams): Promise<BridgeResult> {
    const taskId = crypto.randomUUID();
    const task: BridgeTask = {
      version: 1,
      id: taskId,
      operation: "get_screenshot",
      params: {
        figmaFileKey: params.figmaFileKey,
        nodeId: params.nodeId,
      },
    };

    return this.execute(task);
  }

  async saveVersion(params: SaveVersionParams): Promise<BridgeResult> {
    const taskId = crypto.randomUUID();
    const task: BridgeTask = {
      version: 1,
      id: taskId,
      operation: "save_version",
      params: {
        figmaFileKey: params.figmaFileKey,
        description: params.description,
      },
    };

    return this.execute(task);
  }

  async designReversePR(params: DesignReversePRParams): Promise<BridgeResult> {
    const taskId = crypto.randomUUID();

    this.setStatus("preparing", "자료 수집 중...");
    const materials = await this.gatherMaterials();

    const task: BridgeTask = {
      version: 1,
      id: taskId,
      operation: "design_reverse_pr",
      params: {
        figmaFileKey: params.figmaFileKey,
        message: params.message || "",
        scenarios: materials.scenarios,
        bpmnSummary: materials.bpmnSummary,
        roleGuide: materials.roleGuide,
      },
    };

    return this.execute(task);
  }

  /** Terminal.app을 최전면으로 가져오기 */
  async focusTerminal(): Promise<void> {
    await Command.create("bash", [
      "-c",
      `osascript -e 'tell application "Terminal" to activate'`,
    ]).execute();
  }

  // --- Private Methods ---

  private setStatus(status: BridgeStatus, message?: string) {
    stateStore.set(this.scenariosDir, { status, message: message || "", taskId: null });
    this.onStatusChange?.(status, message);
  }

  private async execute(task: BridgeTask): Promise<BridgeResult> {
    try {
      this.setStatus("preparing", "태스크 준비 중...");

      await this.ensureBridgeDir();
      await this.clearResult();
      await this.writeTask(task);
      await this.writePrompt(task);

      this.setStatus("terminal_open", "터미널에서 Claude가 Figma 작업을 실행하고 있습니다");
      await this.openTerminal();

      this.setStatus("waiting", "결과 대기 중...");
      const result = await this.watchResult(task.id);

      if (result.status === "success") {
        this.setStatus("success");
      } else {
        this.setStatus("error", result.error || "알 수 없는 오류");
      }

      await this.cleanup();
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "브릿지 실행 실패";
      this.setStatus("error", msg);
      return {
        version: 1,
        taskId: task.id,
        status: "error",
        data: null,
        error: msg,
      };
    }
  }

  private async ensureBridgeDir(): Promise<void> {
    await Command.create("bash", [
      "-c",
      `mkdir -p '${this.bridgeDir}'`,
    ]).execute();
  }

  private async clearResult(): Promise<void> {
    await Command.create("bash", [
      "-c",
      `rm -f '${this.resultFile}'`,
    ]).execute();
  }

  private async writeTask(task: BridgeTask): Promise<void> {
    const json = JSON.stringify(task, null, 2);
    // heredoc로 파일 작성 (JSON 내 특수문자 안전)
    await Command.create("bash", [
      "-c",
      `cat > '${this.taskFile}' << 'BRIDGETASKEOF'\n${json}\nBRIDGETASKEOF`,
    ]).execute();
  }

  private async writePrompt(task: BridgeTask): Promise<void> {
    let prompt = "";

    if (task.operation === "create_file") {
      prompt = [
        `.figma-bridge/task.json 파일을 읽고 Figma MCP로 디자인 파일을 생성해줘.`,
        ``,
        `먼저 whoami 도구로 현재 Figma 계정의 planKey를 확인해줘.`,
        `그 다음 create_new_file 도구를 사용해서:`,
        `- fileName: task.json의 params.fileName`,
        `- planKey: whoami에서 확인한 planKey (Full/Editor 시트인 팀 우선)`,
        `- editorType: task.json의 params.editorType`,
        ``,
        `생성 후 결과를 .figma-bridge/result.json 에 저장해줘:`,
        `{"version":1,"taskId":"${task.id}","status":"success","data":{"fileKey":"<생성된 file_key>","fileUrl":"<생성된 URL>"},"error":null}`,
        ``,
        `실패 시:`,
        `{"version":1,"taskId":"${task.id}","status":"error","data":null,"error":"<에러 메시지>"}`,
        ``,
        `result.json 저장 완료 후 대화를 끝내줘.`,
      ].join("\n");
    } else if (task.operation === "modify_design") {
      prompt = [
        `.figma-bridge/task.json 파일을 읽고 Figma MCP로 디자인을 수정해줘.`,
        ``,
        `task.json에 포함된 정보:`,
        `- params.figmaFileKey: Figma 파일 키`,
        `- params.request: 수정 요청 내용`,
        `- params.scenarios: 시나리오 문서`,
        `- params.bpmnSummary: BPMN 요약`,
        `- params.roleGuide: Figma 디자인 규칙 (반드시 준수)`,
        ``,
        `get_design_context로 현재 구조를 확인한 후, use_figma로 수정을 실행해줘.`,
        `roleGuide의 네이밍 규칙, Auto Layout, 상태 규칙을 반드시 따라줘.`,
        ``,
        `완료 후 .figma-bridge/result.json 에 저장:`,
        `{"version":1,"taskId":"${task.id}","status":"success","data":{"modified":true},"error":null}`,
        ``,
        `실패 시:`,
        `{"version":1,"taskId":"${task.id}","status":"error","data":null,"error":"<에러 메시지>"}`,
        ``,
        `result.json 저장 완료 후 대화를 끝내줘.`,
      ].join("\n");
    } else if (task.operation === "get_screenshot") {
      prompt = [
        `.figma-bridge/task.json 파일을 읽고 Figma MCP로 스크린샷을 가져와줘.`,
        ``,
        `get_screenshot 도구를 사용해서:`,
        `- fileKey: task.json의 params.figmaFileKey`,
        `- nodeId: task.json의 params.nodeId (있으면)`,
        ``,
        `완료 후 .figma-bridge/result.json 에 저장:`,
        `{"version":1,"taskId":"${task.id}","status":"success","data":{"screenshot":true},"error":null}`,
        ``,
        `실패 시:`,
        `{"version":1,"taskId":"${task.id}","status":"error","data":null,"error":"<에러 메시지>"}`,
        ``,
        `result.json 저장 완료 후 대화를 끝내줘.`,
      ].join("\n");
    } else if (task.operation === "save_version") {
      prompt = [
        `.figma-bridge/task.json 파일을 읽고 Figma MCP로 파일 버전을 저장해줘.`,
        ``,
        `use_figma 도구를 사용해서 Figma Plugin API로 버전을 저장해줘:`,
        `- fileKey: task.json의 params.figmaFileKey`,
        `- 버전 설명: task.json의 params.description`,
        `- Plugin API: figma.saveVersionHistoryAsync({ title: description })`,
        ``,
        `완료 후 .figma-bridge/result.json 에 저장:`,
        `{"version":1,"taskId":"${task.id}","status":"success","data":{"saved":true},"error":null}`,
        ``,
        `실패 시:`,
        `{"version":1,"taskId":"${task.id}","status":"error","data":null,"error":"<에러 메시지>"}`,
        ``,
        `result.json 저장 완료 후 대화를 끝내줘.`,
      ].join("\n");
    } else if (task.operation === "design_reverse_pr") {
      prompt = [
        `.figma-bridge/task.json 파일을 읽고 Figma 디자인 변경사항을 시나리오에 반영하는 역방향 PR을 만들어줘.`,
        (task.params as Record<string, string>).message ? `변경 내용: ${(task.params as Record<string, string>).message}` : ``,
        ``,
        `순서:`,
        `1. Figma MCP의 get_design_context로 현재 디자인 구조 확인 (fileKey: task.json의 params.figmaFileKey)`,
        `2. task.json의 params.scenarios (현재 시나리오 내용)와 비교`,
        `3. Figma에서 변경/추가된 화면이 시나리오에 반영되지 않은 부분 찾기`,
        `4. 해당 시나리오 md 파일을 수정 (scenarios/ 디렉토리)`,
        `5. 변경된 시나리오로 BPMN 재생성 (bpmn/ 디렉토리)`,
        `6. BPMN diff 분석 + SVG 생성:`,
        `   - 변경 전 BPMN: git show origin/main:bpmn/{파일}.bpmn (없으면 빈 파일)`,
        `   - 변경 후 BPMN: 현재 bpmn/{파일}.bpmn`,
        `   - 두 BPMN XML에서 Task, Gateway, Event, Flow 요소의 id/name을 비교`,
        `   - 추가/삭제/변경된 요소 분류`,
        `   - 반드시 bpmn/diff-{기능명}.svg 파일을 직접 생성해줘. SVG 형식:`,
        `     추가: 초록배경, 삭제: 빨간배경, 변경: 주황배경, 유지: 회색배경`,
        `     Task=둥근사각형, Gateway=다이아몬드, Event=원, 좌→우 흐름, 범례 포함`,
        `   - 생성한 SVG 파일을 git add로 커밋에 포함시켜줘`,
        `7. PR 생성 시 본문에 아래 형식 포함 (SVG는 이미지 링크로):`,
        ``,
        `## PR 본문 형식:`,
        `## 변경사항 미리보기`,
        `**변경 레이어**: Figma 디자인 변경 → 시나리오 역반영`,
        `**영향 화면**: (변경된 화면 목록)`,
        `> (변경 요약)`,
        `<details><summary>시나리오 변경</summary>(before/after diff를 마크다운으로)</details>`,
        `<details><summary>BPMN 변경</summary>`,
        `변경 요약: 추가(🟢)/삭제(🔴)/변경(🟠) 요소 나열`,
        ``,
        `SVG 이미지 링크: git remote -v로 repo URL을 확인한 후,`,
        `![BPMN Diff](https://raw.githubusercontent.com/{owner}/{repo}/{브랜치명}/bpmn/diff-{기능명}.svg)`,
        `형식으로 PR 본문에 포함. push 후에 이미지가 표시됨.`,
        `</details>`,
        `**변경 이유**: Figma 디자인 업데이트에 따른 시나리오 동기화`,
        `**Figma**: https://www.figma.com/design/${(task.params as Record<string, string>).figmaFileKey}`,
        ``,
        `완료 후 .figma-bridge/result.json 에 저장:`,
        `{"version":1,"taskId":"${task.id}","status":"success","data":{"prCreated":true},"error":null}`,
        ``,
        `실패 시:`,
        `{"version":1,"taskId":"${task.id}","status":"error","data":null,"error":"<에러 메시지>"}`,
        ``,
        `result.json 저장 완료 후 대화를 끝내줘.`,
      ].join("\n");
    }

    await Command.create("bash", [
      "-c",
      `cat > '${this.promptFile}' << 'BRIDGEPROMPTEOF'\n${prompt}\nBRIDGEPROMPTEOF`,
    ]).execute();
  }

  private async openTerminal(): Promise<void> {
    // 실행 스크립트를 파일로 작성 → 이스케이핑/인자 파싱 문제 회피
    const runScript = `${this.bridgeDir}/run.sh`;
    const cdDir = this.scenariosDir.replace(/'/g, "'\\''");

    const script = [
      `#!/bin/bash`,
      `cd '${cdDir}'`,
      `PROMPT=$(cat .figma-bridge/prompt.txt)`,
      `claude "$PROMPT" --allowedTools 'mcp__claude_ai_Figma__*,Read,Write,Edit,Bash,Glob,Grep'`,
      `echo ""`,
      `echo "작업 완료. 3초 후 이 창이 닫힙니다."`,
      `sleep 3`,
      `kill -9 $PPID &>/dev/null`,
    ].join("\n");

    await Command.create("bash", [
      "-c",
      `cat > '${runScript}' << 'RUNSCRIPTEOF'\n${script}\nRUNSCRIPTEOF\nchmod +x '${runScript}'`,
    ]).execute();

    // AppleScript로 Terminal.app에서 스크립트 실행
    const escapedScript = runScript.replace(/'/g, "'\\''");
    const result = await Command.create("bash", [
      "-c",
      `osascript -e 'tell application "Terminal"' -e 'activate' -e 'do script "bash ${escapedScript}"' -e 'end tell'`,
    ]).execute();

    if (result.code !== 0) {
      throw new Error(
        `Terminal.app 열기 실패: ${result.stderr || "알 수 없는 오류"}\n수동으로 터미널을 열어 claude를 실행해주세요.`
      );
    }
  }

  private async watchResult(
    taskId: string,
    intervalMs = 3000
  ): Promise<BridgeResult> {
    // 타임아웃 없음 — Terminal에서 작업이 완료될 때까지 무한 폴링
    return new Promise<BridgeResult>((resolve) => {
      const poll = setInterval(async () => {
        try {
          const result = await Command.create("bash", [
            "-c",
            `cat '${this.resultFile}' 2>/dev/null`,
          ]).execute();

          if (result.code === 0 && result.stdout.trim()) {
            const parsed = JSON.parse(result.stdout) as BridgeResult;
            if (parsed.taskId === taskId) {
              clearInterval(poll);
              resolve(parsed);
            }
          }
        } catch {
          // result.json이 아직 없거나 파싱 실패 — 계속 폴링
        }
      }, intervalMs);
    });
  }

  private async gatherMaterials(): Promise<{
    scenarios: string;
    bpmnSummary: string;
    roleGuide: string;
  }> {
    const [scenariosResult, bpmnResult, roleGuideResult] = await Promise.all([
      Command.create("bash", [
        "-c",
        `cat '${this.scenariosDir}/scenarios/'*.md 2>/dev/null || echo "(시나리오 파일 없음)"`,
      ]).execute(),
      Command.create("bash", [
        "-c",
        `cat '${this.scenariosDir}/bpmn/'*.bpmn 2>/dev/null || echo "(BPMN 파일 없음)"`,
      ]).execute(),
      Command.create("bash", [
        "-c",
        `cat '${this.scenariosDir}/figma-role-guide.md' 2>/dev/null || echo "(figma-role-guide.md 없음)"`,
      ]).execute(),
    ]);

    return {
      scenarios: scenariosResult.stdout || "",
      bpmnSummary: bpmnResult.stdout || "",
      roleGuide: roleGuideResult.stdout || "",
    };
  }

  private async cleanup(): Promise<void> {
    await Command.create("bash", [
      "-c",
      `rm -rf '${this.bridgeDir}'`,
    ]).execute();
  }
}
