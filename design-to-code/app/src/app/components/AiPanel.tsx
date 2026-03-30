"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { Project } from "@/lib/projects";
import { getSession, updateSession } from "@/lib/ai-sessions";
import type { TabId } from "./types";

interface AiPanelProps {
  project: Project | null;
  currentTab: TabId;
  projectId?: string;
}

// useInput: true → 사용자 입력을 받아서 내부 systemPrompt와 합쳐서 실행
// useInput: false(기본) → 바로 실행
interface Preset {
  label: string;
  color: string;
  useInput?: boolean;
  placeholder?: string;
  systemPrompt?: string;  // 내부 프롬프트 (사용자에게 안 보임)
  prompt?: string;        // useInput: false일 때 바로 실행할 프롬프트
}

const TAB_PRESETS: Record<string, Preset[]> = {
  planning: [
    {
      label: "시나리오 생성",
      useInput: true,
      placeholder: "어떤 서비스를 만들지 설명해주세요 (예: 달력 기반 스케줄 관리 + 가계부 앱)",
      systemPrompt: "다음 서비스에 대한 시나리오를 scenarios/ 폴더에 md 파일로 작성해줘. 각 기능별로 별도 파일로 분리하고, overview.md도 작성해줘. 시나리오에는 화면 요소, 사용자 흐름, 입력 검증, API 엔드포인트, 에러 처리를 포함해줘.\n\n서비스 설명: ",
      color: "bg-blue-50 text-blue-700 border-blue-200",
    },
    {
      label: "시나리오 수정",
      useInput: true,
      placeholder: "수정할 내용을 설명해주세요",
      systemPrompt: "scenarios/ 폴더의 시나리오를 다음과 같이 수정해줘: ",
      color: "bg-blue-50 text-blue-700 border-blue-200",
    },
    {
      label: "BPMN 생성",
      prompt: "scenarios/ 디렉토리의 모든 .md 파일을 읽고, 각각에 대해 bpmn/ 디렉토리에 BPMN 2.0 XML 파일을 생성해줘. Swim Lane은 사용자/Frontend/Backend/외부시스템으로 구분. bpmndi:BPMNDiagram에 모든 요소의 위치 정보를 반드시 포함해줘. 기존 파일이 있으면 덮어써줘.",
      color: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
  ],
  design: [],  // Figma 작업은 DesignView 전용 패널에서 브릿지로 처리
  dev: [
    {
      label: "코드 생성 PR",
      prompt: "시나리오와 BPMN을 기반으로 코드를 생성하고 PR을 만들어줘",
      color: "bg-green-50 text-green-700 border-green-200",
    },
    {
      label: "역방향 PR",
      prompt: "코드 변경 사항을 시나리오에 반영하는 PR을 만들어줘",
      color: "bg-yellow-50 text-yellow-700 border-yellow-200",
    },
    {
      label: "코드 리뷰",
      prompt: "현재 코드를 리뷰해줘",
      color: "bg-gray-50 text-gray-700 border-gray-200",
    },
  ],
};

const MIN_HEIGHT = 120;
const MAX_HEIGHT = 600;
const DEFAULT_HEIGHT = 250;

export default function AiPanel({ project, currentTab, projectId }: AiPanelProps) {
  const sessionKey = projectId || project?.id || "";

  // 세션에서 초기값 로드
  const initialSession = sessionKey ? getSession(sessionKey) : { output: "", running: false, prompt: "" };

  const [collapsed, setCollapsed] = useState(false);
  const [prompt, setPrompt] = useState(initialSession.prompt);
  const [activePreset, setActivePreset] = useState<Preset | null>(null);
  const [output, setOutput] = useState(initialSession.output);
  const [running, setRunning] = useState(initialSession.running);
  const [panelHeight, setPanelHeight] = useState(DEFAULT_HEIGHT);
  const outputRef = useRef<HTMLDivElement>(null);
  const resizing = useRef(false);
  const startY = useRef(0);
  const startHeight = useRef(0);

  // 프로젝트 전환 시 세션 복원
  useEffect(() => {
    if (!sessionKey) return;
    const session = getSession(sessionKey);
    setOutput(session.output);
    setRunning(session.running);
    setPrompt(session.prompt);
  }, [sessionKey]);

  // output/running/prompt 변경 시 세션 스토어에 동기화
  useEffect(() => {
    if (!sessionKey) return;
    updateSession(sessionKey, { output, running, prompt });
  }, [sessionKey, output, running, prompt]);

  const presets = TAB_PRESETS[currentTab] || [];

  // 출력 업데이트 시 자동 스크롤
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // 리사이즈 핸들러
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    resizing.current = true;
    startY.current = e.clientY;
    startHeight.current = panelHeight;
    e.preventDefault();
  }, [panelHeight]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!resizing.current) return;
      const delta = startY.current - e.clientY;
      const newHeight = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, startHeight.current + delta));
      setPanelHeight(newHeight);
    };

    const handleMouseUp = () => {
      resizing.current = false;
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  const runTask = async (taskPrompt: string) => {
    if (!project) return;
    setRunning(true);
    setOutput("실행 중...\n");
    if (collapsed) setCollapsed(false);
    try {
      const claude = await import("@/lib/claude");
      const result = await claude.runTask(project, taskPrompt, (text) => {
        setOutput(text);
      }, sessionKey || undefined, currentTab);
      setOutput(result);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setOutput((prev) => prev + `\n오류: ${msg}`);
    } finally {
      setRunning(false);
    }
  };

  const handleAbort = async () => {
    try {
      const claude = await import("@/lib/claude");
      await claude.abortClaude(sessionKey || undefined);
      setOutput((prev) => prev + "\n\n--- 중단됨 ---");
      setRunning(false);
    } catch {}
  };

  if (!project || (currentTab !== "planning" && currentTab !== "design" && currentTab !== "dev")) {
    return null;
  }

  return (
    <div className="border-t border-gray-200 bg-white flex flex-col" style={{ flexShrink: 0 }}>
      {/* 리사이즈 핸들 */}
      {!collapsed && (
        <div
          onMouseDown={handleMouseDown}
          className="h-1.5 cursor-row-resize hover:bg-blue-200 transition-colors bg-gray-100 flex items-center justify-center"
        >
          <div className="w-8 h-0.5 bg-gray-300 rounded-full" />
        </div>
      )}

      {/* Toggle bar */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-1.5 flex items-center justify-between text-xs text-gray-500 hover:bg-gray-50 transition"
      >
        <span className="font-medium flex items-center gap-2">
          AI 작업 패널
          {running && (
            <span className="animate-pulse text-blue-500">실행 중</span>
          )}
        </span>
        <svg
          className={`w-4 h-4 transition-transform ${collapsed ? "" : "rotate-180"}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
        </svg>
      </button>

      {!collapsed && (
        <div
          className="px-4 pb-3 flex flex-col gap-3 overflow-hidden"
          style={{ height: panelHeight }}
        >
          {/* Presets */}
          {presets.length > 0 ? (
            <div className="flex flex-wrap gap-2 flex-shrink-0">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  onClick={() => {
                    if (preset.useInput) {
                      // 입력 필요한 프리셋: 활성화하고 입력 포커스
                      setActivePreset(preset);
                      setPrompt("");
                    } else {
                      // 바로 실행
                      setActivePreset(null);
                      runTask(preset.prompt || "");
                    }
                  }}
                  disabled={running}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition disabled:opacity-50 ${preset.color} ${activePreset?.label === preset.label ? "ring-2 ring-blue-400" : ""}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          ) : currentTab === "design" ? (
            <div className="text-xs text-purple-600 bg-purple-50 border border-purple-200 rounded-lg px-3 py-2 flex-shrink-0">
              Figma 디자인 작업은 위 패널의 <span className="font-semibold">AI 디자인 수정</span> 에서 진행해주세요.
              터미널 대화형 세션을 통해 Figma MCP에 연결됩니다.
            </div>
          ) : null}

          {/* 활성 프리셋 안내 */}
          {activePreset && (
            <div className="text-xs text-blue-600 bg-blue-50 rounded px-2 py-1 flex-shrink-0">
              <span className="font-medium">{activePreset.label}</span>: 아래에 내용을 입력하고 실행을 누르세요
            </div>
          )}

          {/* Free input + 실행/중단 */}
          <div className="flex gap-2 flex-shrink-0">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={activePreset?.placeholder || "AI에게 작업을 지시하세요..."}
              onKeyDown={(e) => {
                if (e.key === "Enter" && prompt.trim() && !running) {
                  const fullPrompt = activePreset?.systemPrompt
                    ? activePreset.systemPrompt + prompt.trim()
                    : prompt.trim();
                  setActivePreset(null);
                  runTask(fullPrompt);
                }
              }}
              className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
              disabled={running}
            />
            {running ? (
              <button
                onClick={handleAbort}
                className="text-sm bg-red-500 text-white px-4 py-1.5 rounded-lg hover:bg-red-600 transition flex items-center gap-1.5"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
                중단
              </button>
            ) : (
              <button
                onClick={() => {
                  if (prompt.trim()) {
                    const fullPrompt = activePreset?.systemPrompt
                      ? activePreset.systemPrompt + prompt.trim()
                      : prompt.trim();
                    setActivePreset(null);
                    runTask(fullPrompt);
                  }
                }}
                disabled={!prompt.trim()}
                className="text-sm bg-blue-600 text-white px-4 py-1.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
              >
                실행
              </button>
            )}
          </div>

          {/* Output — 남은 공간 전부 사용 */}
          <div className="relative flex-1 min-h-0">
            <div
              ref={outputRef}
              className="bg-gray-900 text-green-400 rounded-lg p-3 font-mono text-xs overflow-y-auto whitespace-pre-wrap h-full"
            >
              {output || "실행 결과가 여기에 표시됩니다"}
            </div>
            {!running && output && (
              <button
                onClick={() => setOutput("")}
                className="absolute top-2 right-2 z-10 text-gray-500 hover:text-gray-300 text-xs bg-gray-800/70 px-2 py-0.5 rounded"
              >
                지우기
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
