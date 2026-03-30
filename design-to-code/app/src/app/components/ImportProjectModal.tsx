"use client";

import { useState } from "react";
import type { Project } from "@/lib/projects";

const STEPS = ["GitHub Repo", "Figma 연결", "확인", "완료"];

interface ImportProjectModalProps {
  onClose: () => void;
  onImported: () => void;
}

export default function ImportProjectModal({ onClose, onImported }: ImportProjectModalProps) {
  const [step, setStep] = useState(1);

  // Step 1 state
  const [repoUrl, setRepoUrl] = useState("");
  const [localPath, setLocalPath] = useState("");
  const [cloning, setCloning] = useState(false);
  const [cloneError, setCloneError] = useState("");

  // Step 2 state
  const [figmaInput, setFigmaInput] = useState("");

  // Step 3 state
  const [projectName, setProjectName] = useState("");
  const [projectSlug, setProjectSlug] = useState("");
  const [analysisResult, setAnalysisResult] = useState<{
    scenarioCount: number;
    bpmnCount: number;
    hasClaudeMd: boolean;
    projectType: string;
    githubOwner: string;
    figmaFileKey: string;
  } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  // Step 4 state
  const [importedProject, setImportedProject] = useState<Project | null>(null);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);

  // Extract figma file key from URL or raw key
  const extractFigmaKey = (input: string): string => {
    if (!input) return "";
    // figma.com/design/{fileKey}/... or figma.com/file/{fileKey}/...
    const urlMatch = input.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9]+)/);
    if (urlMatch) return urlMatch[1];
    // Assume raw key
    return input.trim();
  };

  // Extract slug from repo URL
  const extractSlugFromUrl = (url: string): string => {
    const match = url.match(/github\.com\/[^/]+\/([^/\s.]+)/);
    if (match) {
      return match[1].replace(/\.git$/, "").replace(/-scenarios$/, "");
    }
    return "";
  };

  const selectFolder = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({ directory: true, multiple: false });
      if (selected) {
        setLocalPath(selected as string);
      }
    } catch {
      const path = prompt("Clone할 폴더 경로를 입력하세요:");
      if (path) setLocalPath(path);
    }
  };

  // Step 1 → Step 2: Clone the repo
  const handleClone = async () => {
    if (!repoUrl) return;
    setCloning(true);
    setCloneError("");

    try {
      const slug = extractSlugFromUrl(repoUrl);
      const urlMatch = repoUrl.match(/github\.com\/[^/]+\/([^/\s.]+)/);
      const repoName = urlMatch ? urlMatch[1].replace(/\.git$/, "") : slug;
      const clonePath = localPath ? `${localPath}/${repoName}` : repoName;

      // Check if path already exists
      const { Command } = await import("@tauri-apps/plugin-shell");
      const checkResult = await Command.create("bash", ["-c", `test -d '${clonePath.replace(/'/g, "'\\''")}'  && echo 'exists' || echo 'no'`]).execute();
      if (checkResult.stdout.trim() === "exists") {
        setCloneError(`폴더가 이미 존재합니다: ${clonePath}`);
        setCloning(false);
        return;
      }

      // Clone
      const cloneResult = await Command.create("gh", [
        "repo", "clone", repoUrl, clonePath,
      ]).execute();

      if ((cloneResult.code ?? -1) !== 0) {
        setCloneError(`Clone 실패: ${cloneResult.stderr || "알 수 없는 오류 (Private repo인 경우 gh auth login 필요)"}`);
        setCloning(false);
        return;
      }

      // Set local path for subsequent steps
      setLocalPath(clonePath);
      setProjectSlug(slug);
      setProjectName(
        slug
          .split("-")
          .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ")
      );

      setStep(2);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setCloneError(msg);
    } finally {
      setCloning(false);
    }
  };

  // Step 2 → Step 3: Analyze
  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const { analyzeClonedRepo } = await import("@/lib/projects");
      const result = await analyzeClonedRepo(localPath);
      setAnalysisResult(result);

      // If figma input was provided, extract key
      const figmaKey = extractFigmaKey(figmaInput);
      if (figmaKey) {
        result.figmaFileKey = figmaKey;
      }

      // Use detected values if not already set
      if (result.githubOwner && !repoUrl.includes(result.githubOwner)) {
        // keep URL-based owner
      }

      setStep(3);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setCloneError(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  // Step 3 → Step 4: Import
  const handleImport = async () => {
    setImporting(true);
    setImportError("");

    try {
      // We already cloned, so we save directly to localStorage instead of calling importProject
      const { saveProject } = await import("@/lib/projects");
      const { addActivity } = await import("@/lib/activity");

      const figmaKey = extractFigmaKey(figmaInput) || analysisResult?.figmaFileKey || "";
      const urlMatch = repoUrl.match(/github\.com\/([^/]+)\/([^/\s.]+)/);
      const githubOwner = analysisResult?.githubOwner || (urlMatch ? urlMatch[1] : "");
      const repoName = urlMatch ? urlMatch[2].replace(/\.git$/, "") : "";

      // Determine status
      let status: Project["status"] = "created";
      if (figmaKey) {
        status = "figma-linked";
      } else if ((analysisResult?.scenarioCount ?? 0) > 0 && (analysisResult?.bpmnCount ?? 0) > 0) {
        status = "bpmn-generated";
      } else if ((analysisResult?.scenarioCount ?? 0) > 0) {
        status = "scenarios-ready";
      }

      const projectType = (analysisResult?.projectType || "fullstack") as Project["type"];

      const project: Project = {
        id: crypto.randomUUID(),
        name: projectName,
        slug: projectSlug,
        type: projectType,
        description: `Imported from ${repoUrl}`,
        githubOwner,
        path: localPath,
        status,
        createdAt: new Date().toISOString(),
        pushed: true,
        repos: {
          scenarios: { name: repoName, url: repoUrl },
        },
        figmaFileKey: figmaKey || undefined,
      };

      saveProject(project);
      addActivity({
        projectId: project.id,
        projectName: project.name,
        action: "imported",
        description: `GitHub Repo Import (시나리오 ${analysisResult?.scenarioCount ?? 0}개, BPMN ${analysisResult?.bpmnCount ?? 0}개${analysisResult?.hasClaudeMd ? ", CLAUDE.md 있음" : ""})`,
      });

      setImportedProject(project);
      setStep(4);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      setImportError(msg);
    } finally {
      setImporting(false);
    }
  };

  const STATUS_LABELS: Record<string, string> = {
    created: "생성됨",
    "scenarios-ready": "시나리오 작성",
    "bpmn-generated": "BPMN 생성",
    "figma-linked": "Figma 연결",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto mx-4 p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">프로젝트 Import</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition text-xl leading-none"
          >
            &times;
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-2">
          {STEPS.map((label, idx) => {
            const stepNum = idx + 1;
            const isActive = step === stepNum;
            const isDone = step > stepNum;
            return (
              <div key={label} className="flex items-center gap-2 flex-1">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium shrink-0 ${
                    isActive
                      ? "bg-blue-600 text-white"
                      : isDone
                      ? "bg-blue-100 text-blue-700"
                      : "bg-gray-100 text-gray-400"
                  }`}
                >
                  {isDone ? "\u2713" : stepNum}
                </div>
                <span
                  className={`text-xs whitespace-nowrap ${
                    isActive ? "text-blue-700 font-medium" : isDone ? "text-blue-500" : "text-gray-400"
                  }`}
                >
                  {label}
                </span>
                {idx < STEPS.length - 1 && (
                  <div className={`flex-1 h-px ${isDone ? "bg-blue-300" : "bg-gray-200"}`} />
                )}
              </div>
            );
          })}
        </div>

        {/* Step 1: GitHub Repo */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                GitHub Repo URL <span className="text-red-400 ml-0.5">*</span>
              </label>
              <p className="text-xs text-gray-400 mb-1.5">https://github.com/owner/repo 형식</p>
              <input
                type="text"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/owner/repo-scenarios"
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Clone 폴더
              </label>
              <p className="text-xs text-gray-400 mb-1.5">비워두면 현재 디렉토리에 clone</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={localPath}
                  onChange={(e) => setLocalPath(e.target.value)}
                  placeholder="/Users/you/projects"
                  className="input flex-1"
                />
                <button
                  onClick={selectFolder}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm font-medium whitespace-nowrap"
                >
                  폴더 선택
                </button>
              </div>
            </div>

            {cloneError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                {cloneError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={onClose}
                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                취소
              </button>
              <button
                onClick={handleClone}
                disabled={!repoUrl || cloning}
                className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-40 flex items-center gap-2 font-medium"
              >
                {cloning && (
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                )}
                Clone
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Figma 연결 */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Figma File Key 또는 URL
              </label>
              <p className="text-xs text-gray-400 mb-1.5">
                figma.com/design/&#123;fileKey&#125;/... 형식의 URL 또는 File Key 직접 입력
              </p>
              <input
                type="text"
                value={figmaInput}
                onChange={(e) => setFigmaInput(e.target.value)}
                placeholder="https://www.figma.com/design/abc123/... 또는 abc123"
                className="input"
              />
              {figmaInput && (
                <p className="text-xs text-gray-500 mt-1">
                  추출된 Key: <code className="bg-gray-100 px-1 rounded">{extractFigmaKey(figmaInput)}</code>
                </p>
              )}
            </div>

            {cloneError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                {cloneError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={() => setStep(1)}
                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                이전
              </button>
              <button
                onClick={() => {
                  setFigmaInput("");
                  handleAnalyze();
                }}
                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                건너뛰기
              </button>
              <button
                onClick={handleAnalyze}
                disabled={analyzing}
                className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-40 flex items-center gap-2 font-medium"
              >
                {analyzing && (
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                )}
                다음
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 확인 */}
        {step === 3 && (
          <div className="space-y-4">
            {/* 분석 결과 */}
            {analysisResult && (
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Clone 분석 결과</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">시나리오:</span>
                    <span className="font-medium">{analysisResult.scenarioCount}개</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">BPMN:</span>
                    <span className="font-medium">{analysisResult.bpmnCount}개</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">CLAUDE.md:</span>
                    <span className="font-medium">{analysisResult.hasClaudeMd ? "있음" : "없음"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">프로젝트 타입:</span>
                    <span className="font-medium">{analysisResult.projectType}</span>
                  </div>
                  {(extractFigmaKey(figmaInput) || analysisResult.figmaFileKey) && (
                    <div className="flex items-center gap-2 col-span-2">
                      <span className="text-gray-500">Figma Key:</span>
                      <code className="bg-gray-100 px-1 rounded text-xs">
                        {extractFigmaKey(figmaInput) || analysisResult.figmaFileKey}
                      </code>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 프로젝트 이름 / 슬러그 수정 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                프로젝트 이름
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                프로젝트 슬러그
              </label>
              <input
                type="text"
                value={projectSlug}
                onChange={(e) => setProjectSlug(e.target.value)}
                className="input"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Clone 경로
              </label>
              <p className="text-xs text-gray-500 bg-gray-50 px-3 py-2 rounded-lg font-mono">
                {localPath}
              </p>
            </div>

            {importError && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
                {importError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={() => setStep(2)}
                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                이전
              </button>
              <button
                onClick={handleImport}
                disabled={!projectName || !projectSlug || importing}
                className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-40 flex items-center gap-2 font-medium"
              >
                {importing && (
                  <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                )}
                Import
              </button>
            </div>
          </div>
        )}

        {/* Step 4: 완료 */}
        {step === 4 && importedProject && (
          <div className="space-y-4">
            <div className="text-center py-4">
              <div className="text-4xl mb-3">&#10003;</div>
              <h3 className="text-lg font-semibold text-gray-900 mb-1">Import 완료!</h3>
              <p className="text-sm text-gray-500">프로젝트가 성공적으로 등록되었습니다.</p>
            </div>

            {/* 프로젝트 카드 미리보기 */}
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-start justify-between mb-3">
                <span className="font-semibold text-gray-900 text-lg">
                  {importedProject.name}
                </span>
                <span className="text-xs px-2 py-1 rounded-full font-medium bg-blue-100 text-blue-700">
                  {STATUS_LABELS[importedProject.status] || importedProject.status}
                </span>
              </div>
              <p className="text-sm text-gray-500 mb-3">{importedProject.description}</p>
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                  {importedProject.type}
                </span>
                <span>{importedProject.githubOwner}</span>
              </div>
              <div className="mt-3 text-xs text-gray-400 font-mono bg-gray-50 px-3 py-2 rounded">
                {importedProject.path}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
              <button
                onClick={() => {
                  onImported();
                  onClose();
                }}
                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                닫기
              </button>
              <button
                onClick={() => {
                  onImported();
                  onClose();
                }}
                className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition font-medium"
              >
                프로젝트 열기
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
