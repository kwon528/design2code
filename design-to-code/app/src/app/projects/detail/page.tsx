"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  getProject,
  saveProject,
  deleteProject,
  pushToGitHub,
  Project,
} from "@/lib/projects";

type ProjectStatus = Project["status"];

const PIPELINE_STEPS: {
  key: ProjectStatus;
  label: string;
  icon: string;
}[] = [
  { key: "created", label: "생성됨", icon: "📁" },
  { key: "scenarios-ready", label: "시나리오 작성", icon: "📝" },
  { key: "bpmn-generated", label: "BPMN 생성", icon: "🔀" },
  { key: "figma-linked", label: "Figma 연결", icon: "🎨" },
  { key: "dev-started", label: "개발 시작", icon: "💻" },
  { key: "completed", label: "완료", icon: "✅" },
];

export default function ProjectDetailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams.get("id");

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiOutput, setAiOutput] = useState("");
  const [aiRunning, setAiRunning] = useState(false);
  const [scenarioPrompt, setScenarioPrompt] = useState("");

  useEffect(() => {
    if (id) {
      const p = getProject(id);
      setProject(p || null);
    }
    setLoading(false);
  }, [id]);

  const updateStatus = (status: ProjectStatus) => {
    if (!project) return;
    const updated = { ...project, status };
    saveProject(updated);
    setProject(updated);
  };

  const handlePush = async () => {
    if (!project) return;
    setPushing(true);
    setError("");
    try {
      const updated = await pushToGitHub(project.id);
      setProject(updated);
    } catch (e: unknown) {
      const msg =
        e instanceof Error
          ? e.message
          : typeof e === "string"
          ? e
          : JSON.stringify(e);
      setError(msg);
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async () => {
    if (!project) return;
    try {
      const { ask } = await import("@tauri-apps/plugin-dialog");
      const confirmed = await ask("이 프로젝트를 삭제하시겠습니까?", { title: "프로젝트 삭제", kind: "warning" });
      if (!confirmed) return;

      if (project.path) {
        const deleteFiles = await ask("로컬 파일도 함께 삭제하시겠습니까?\n\n경로: " + project.path, { title: "파일 삭제", kind: "warning" });
        if (deleteFiles) {
          try {
            const { deleteProjectFiles } = await import("@/lib/projects");
            await deleteProjectFiles(project.path);
          } catch {}
        }
      }
      deleteProject(project.id);
      router.push("/");
    } catch {
      // fallback
      if (!window.confirm("이 프로젝트를 삭제하시겠습니까?")) return;
      deleteProject(project.id);
      router.push("/");
    }
  };

  const runAiTask = async (prompt: string) => {
    if (!project) return;
    setAiRunning(true);
    setAiOutput("실행 중...\n");
    try {
      const claude = await import("@/lib/claude");
      const result = await claude.runTask(project, prompt, (text) => {
        setAiOutput(text);
      });
      setAiOutput(result);
      return result;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setAiOutput(`오류: ${msg}`);
      throw e;
    } finally {
      setAiRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col min-h-screen">
        <header className="bg-white border-b border-gray-200 px-6 py-4">
          <div className="max-w-4xl mx-auto">
            <Link
              href="/"
              className="text-gray-400 hover:text-gray-600 text-sm"
            >
              ← 대시보드
            </Link>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <h2 className="text-xl font-semibold text-gray-900 mb-2">
              프로젝트를 찾을 수 없습니다
            </h2>
            <Link href="/" className="text-blue-600 hover:underline">
              대시보드로 돌아가기
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const currentStepIdx = PIPELINE_STEPS.findIndex(
    (s) => s.key === project.status
  );

  return (
    <div className="flex flex-col min-h-screen">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div>
            <Link
              href="/"
              className="text-gray-400 hover:text-gray-600 text-sm"
            >
              ← 대시보드
            </Link>
            <h1 className="text-xl font-bold text-gray-900 mt-1">
              {project.name}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-lg text-sm">
              {project.type}
            </span>
            <span className="text-sm text-gray-400">
              {project.githubOwner}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-8 space-y-6">
        {/* 에러 */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* 파이프라인 상태 */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-6">파이프라인 상태</h2>
          <div className="flex items-center">
            {PIPELINE_STEPS.map((step, i) => {
              const isCompleted = i < currentStepIdx;
              const isCurrent = i === currentStepIdx;
              return (
                <div key={step.key} className="flex items-center flex-1 last:flex-none">
                  <div className="flex flex-col items-center gap-2">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                        isCompleted
                          ? "bg-green-100 text-green-600"
                          : isCurrent
                          ? "bg-blue-100 text-blue-600 ring-2 ring-blue-400"
                          : "bg-gray-100 text-gray-400"
                      }`}
                    >
                      {isCompleted ? "✓" : step.icon}
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        isCompleted
                          ? "text-green-600"
                          : isCurrent
                          ? "text-blue-600"
                          : "text-gray-400"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {i < PIPELINE_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 mx-2 ${
                        i < currentStepIdx ? "bg-green-300" : "bg-gray-200"
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 프로젝트 정보 */}
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">프로젝트 정보</h2>
            <div className="space-y-3 text-sm">
              <InfoRow label="슬러그" value={project.slug} />
              <InfoRow label="타입" value={project.type} />
              <InfoRow label="GitHub" value={project.githubOwner} />
              <InfoRow label="폴더" value={project.path} />
              <InfoRow
                label="생성일"
                value={new Date(project.createdAt).toLocaleDateString("ko-KR")}
              />
              {project.description && (
                <InfoRow label="설명" value={project.description} />
              )}
            </div>
          </div>

          {/* 연동 상태 */}
          <div className="space-y-6">
            {/* GitHub */}
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold text-gray-900">GitHub</h2>
                {project.pushed ? (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                    Pushed
                  </span>
                ) : (
                  <span className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded-full">
                    로컬만
                  </span>
                )}
              </div>

              {project.pushed ? (
                <div className="space-y-2 text-sm">
                  {project.repos.scenarios?.url && (
                    <a
                      href={project.repos.scenarios.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-blue-600 hover:underline"
                    >
                      {project.repos.scenarios.name} →
                    </a>
                  )}
                  {project.repos.dev?.url && (
                    <a
                      href={project.repos.dev.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-blue-600 hover:underline"
                    >
                      {project.repos.dev.name} →
                    </a>
                  )}
                  {project.repos.demo?.url && (
                    <a
                      href={project.repos.demo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-blue-600 hover:underline"
                    >
                      {project.repos.demo.name} →
                    </a>
                  )}
                </div>
              ) : (
                <button
                  onClick={handlePush}
                  disabled={pushing}
                  className="text-sm bg-gray-900 text-white px-4 py-2 rounded-lg hover:bg-gray-800 transition disabled:opacity-50 flex items-center gap-2"
                >
                  {pushing && (
                    <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                  )}
                  GitHub Push
                </button>
              )}
            </div>

            {/* Figma */}
            {project.type !== "backend-only" && (
              <div className="bg-white rounded-xl border border-gray-200 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-gray-900">Figma</h2>
                  {project.figmaFileKey ? (
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full">
                      연결됨
                    </span>
                  ) : (
                    <span className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded-full">
                      미연결
                    </span>
                  )}
                </div>
                {project.figmaFileKey ? (
                  <a
                    href={`https://www.figma.com/design/${project.figmaFileKey}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-purple-600 hover:underline"
                  >
                    Figma 파일 열기 →
                  </a>
                ) : (
                  <p className="text-sm text-gray-400">
                    Claude Code에서 Figma MCP로 파일을 생성하세요
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 현재 단계 액션 카드 */}
        <div className="bg-blue-50 rounded-xl border border-blue-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-4">
            현재 단계: {PIPELINE_STEPS[currentStepIdx]?.label ?? project.status}
          </h2>

          {/* 생성됨 */}
          {project.status === "created" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                프로젝트가 생성되었습니다. 어떤 서비스의 시나리오를 작성할지 설명해주세요.
              </p>
              <div className="space-y-3">
                <textarea
                  value={scenarioPrompt}
                  onChange={(e) => setScenarioPrompt(e.target.value)}
                  placeholder={"예: TODO 앱 — 회원가입/로그인, TODO CRUD, 필터/검색 기능이 있는 웹 애플리케이션"}
                  className="input min-h-[80px] resize-y"
                  rows={3}
                />
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={async () => {
                      if (!scenarioPrompt.trim()) return;
                      setAiRunning(true);
                      setAiOutput("시나리오 생성 중...\n");
                      try {
                        const claude = await import("@/lib/claude");
                        const result = await claude.runTask(project,
                          `다음 서비스에 대한 시나리오를 scenarios/ 폴더에 md 파일로 작성해줘. 각 기능별로 별도 파일로 분리하고, overview.md도 작성해줘. 시나리오에는 화면 요소, 사용자 흐름, 입력 검증, API 엔드포인트, 에러 처리를 포함해줘.\n\n서비스 설명: ${scenarioPrompt}`,
                          (text) => setAiOutput(text)
                        );
                        setAiOutput(result);
                        updateStatus("scenarios-ready");
                      } catch (e: unknown) {
                        const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
                        setAiOutput(`오류: ${msg}`);
                      } finally {
                        setAiRunning(false);
                      }
                    }}
                    disabled={aiRunning || !scenarioPrompt.trim()}
                    className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2"
                  >
                    {aiRunning && (
                      <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                    )}
                    AI로 시나리오 생성
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        const { Command } = await import("@tauri-apps/plugin-shell");
                        const folderPath = `${project.path}/${project.slug}-scenarios/scenarios`;
                        await Command.create("open", [folderPath]).execute();
                      } catch {}
                    }}
                    className="text-sm bg-white text-gray-700 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition"
                  >
                    시나리오 폴더 열기
                  </button>
                  <button
                    onClick={() => updateStatus("scenarios-ready")}
                    className="text-sm text-gray-400 hover:text-gray-600 px-2 transition"
                  >
                    직접 작성함 →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 시나리오 작성 */}
          {project.status === "scenarios-ready" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                시나리오가 작성되었습니다. 내용을 확인하고 다음 단계로 진행하세요.
              </p>

              {/* 시나리오 액션 */}
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={async () => {
                    setAiRunning(true);
                    setAiOutput("시나리오 분석 중...\n");
                    try {
                      const claude = await import("@/lib/claude");
                      const result = await claude.runTask(project,
                        "scenarios/ 폴더의 모든 md 파일을 읽고, 각 시나리오의 요약을 한글로 정리해줘. 파일명, 기능 설명, 주요 화면, API 엔드포인트 수를 포함해줘. 마크다운 테이블 형식으로.",
                        (text) => setAiOutput(text)
                      );
                      setAiOutput(result);
                    } catch (e: unknown) {
                      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
                      setAiOutput(`오류: ${msg}`);
                    } finally {
                      setAiRunning(false);
                    }
                  }}
                  disabled={aiRunning}
                  className="text-sm bg-white text-gray-700 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition disabled:opacity-50 flex items-center gap-2"
                >
                  {aiRunning && (
                    <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                  )}
                  시나리오 요약 보기
                </button>
                <button
                  onClick={async () => {
                    try {
                      const { Command } = await import("@tauri-apps/plugin-shell");
                      const folderPath = `${project.path}/${project.slug}-scenarios/scenarios`;
                      await Command.create("open", [folderPath]).execute();
                    } catch {}
                  }}
                  className="text-sm bg-white text-gray-700 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition"
                >
                  시나리오 폴더 열기
                </button>
                <button
                  onClick={() => updateStatus("created")}
                  className="text-sm text-blue-600 hover:text-blue-800 px-2 transition"
                >
                  ← AI로 다시 생성
                </button>
              </div>

              {/* 다음 단계 */}
              <div className="pt-3 border-t border-blue-100">
                <button
                  onClick={async () => {
                    try {
                      await runAiTask("BPMN 자동 생성");
                      updateStatus("bpmn-generated");
                    } catch {
                      // BPMN 생성 실패 시 상태 유지, 에러는 aiOutput에 표시됨
                    }
                  }}
                  disabled={aiRunning}
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2"
                >
                  {aiRunning && (
                    <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                  )}
                  시나리오 확정 + BPMN 자동 생성
                </button>
              </div>
            </div>
          )}

          {/* BPMN 생성 */}
          {project.status === "bpmn-generated" && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                BPMN이 자동 생성되었습니다. (Phase 2에서 자동화 예정)
              </p>
              {project.type === "backend-only" ? (
                <button
                  onClick={() => updateStatus("dev-started")}
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                >
                  코드 생성 가능
                </button>
              ) : (
                <button
                  onClick={() => updateStatus("figma-linked")}
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                >
                  Figma 디자인 진행
                </button>
              )}
            </div>
          )}

          {/* Figma 연결 */}
          {project.status === "figma-linked" && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                Figma 디자인 작업이 진행 중입니다. 승인 후 다음 단계로 진행하세요.
              </p>
              {project.figmaFileKey && (
                <a
                  href={`https://www.figma.com/design/${project.figmaFileKey}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-sm text-purple-600 hover:underline mb-1"
                >
                  Figma 파일 열기 →
                </a>
              )}
              <div>
                <button
                  onClick={() => updateStatus("dev-started")}
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                >
                  Figma 승인 확인
                </button>
                <span className="ml-2 text-xs text-gray-400">
                  Phase 3에서 자동 감지 예정
                </span>
              </div>
            </div>
          )}

          {/* 개발 시작 */}
          {project.status === "dev-started" && (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                개발이 진행 중입니다.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  disabled
                  className="text-sm bg-gray-100 text-gray-400 px-4 py-2 rounded-lg border border-gray-200 cursor-not-allowed"
                >
                  코드 생성 PR (Phase 2)
                </button>
                <button
                  onClick={() => updateStatus("completed")}
                  className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
                >
                  개발 완료
                </button>
              </div>
            </div>
          )}

          {/* 완료 */}
          {project.status === "completed" && (
            <div className="space-y-3">
              <p className="text-sm text-green-700 font-medium">
                프로젝트가 완료되었습니다.
              </p>
              <button
                onClick={() => updateStatus("created")}
                className="text-sm bg-white text-gray-700 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 transition"
              >
                상태 초기화
              </button>
            </div>
          )}
        </div>

        {/* AI 작업 패널 */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-900 mb-4">AI 작업</h2>

          {/* 프리셋 버튼 */}
          <div className="flex flex-wrap gap-2 mb-4">
            {project.status === "scenarios-ready" && (
              <button
                onClick={() => runAiTask("BPMN 자동 생성")}
                disabled={aiRunning}
                className="text-sm bg-indigo-50 text-indigo-700 px-4 py-2 rounded-lg border border-indigo-200 hover:bg-indigo-100 transition disabled:opacity-50 flex items-center gap-2"
              >
                {aiRunning && (
                  <span className="animate-spin w-3 h-3 border-2 border-indigo-500 border-t-transparent rounded-full" />
                )}
                BPMN 자동 생성
              </button>
            )}
            {(project.status === "bpmn-generated" || project.status === "figma-linked") && (
              <button
                onClick={() => runAiTask("Figma 디자인 생성")}
                disabled={aiRunning}
                className="text-sm bg-purple-50 text-purple-700 px-4 py-2 rounded-lg border border-purple-200 hover:bg-purple-100 transition disabled:opacity-50 flex items-center gap-2"
              >
                {aiRunning && (
                  <span className="animate-spin w-3 h-3 border-2 border-purple-500 border-t-transparent rounded-full" />
                )}
                Figma 디자인 생성
              </button>
            )}
            {project.status === "dev-started" && (
              <button
                onClick={() => runAiTask("코드 생성 PR")}
                disabled={aiRunning}
                className="text-sm bg-green-50 text-green-700 px-4 py-2 rounded-lg border border-green-200 hover:bg-green-100 transition disabled:opacity-50 flex items-center gap-2"
              >
                {aiRunning && (
                  <span className="animate-spin w-3 h-3 border-2 border-green-500 border-t-transparent rounded-full" />
                )}
                코드 생성 PR
              </button>
            )}
          </div>

          {/* 자유 입력 */}
          <div className="flex gap-2 mb-4">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && aiPrompt.trim() && !aiRunning) {
                  runAiTask(aiPrompt.trim());
                }
              }}
              placeholder="AI에게 작업을 지시하세요..."
              className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
              disabled={aiRunning}
            />
            <button
              onClick={() => {
                if (aiPrompt.trim()) runAiTask(aiPrompt.trim());
              }}
              disabled={aiRunning || !aiPrompt.trim()}
              className="text-sm bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition disabled:opacity-50 flex items-center gap-2"
            >
              {aiRunning && (
                <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
              )}
              실행
            </button>
          </div>

          {/* 출력 영역 */}
          <div className="bg-gray-900 text-green-400 rounded-lg p-4 font-mono text-sm max-h-80 overflow-y-auto whitespace-pre-wrap">
            {aiOutput || "실행 결과가 여기에 표시됩니다"}
          </div>
        </div>

        {/* 위험 구역 */}
        <div className="bg-white rounded-xl border border-red-200 p-6">
          <h2 className="font-semibold text-red-600 mb-2">위험 구역</h2>
          <p className="text-sm text-gray-500 mb-4">
            프로젝트 메타데이터를 삭제합니다. 로컬 파일과 GitHub repo는 유지됩니다.
          </p>
          <button
            onClick={handleDelete}
            className="text-sm bg-red-50 text-red-600 px-4 py-2 rounded-lg hover:bg-red-100 transition border border-red-200"
          >
            프로젝트 삭제
          </button>
        </div>
      </main>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-gray-50">
      <span className="text-gray-500">{label}</span>
      <span className="text-gray-900 font-medium text-right max-w-[60%] truncate">
        {value}
      </span>
    </div>
  );
}
