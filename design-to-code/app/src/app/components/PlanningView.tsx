"use client";

import { useState, useEffect, useCallback } from "react";
import type { Project } from "@/lib/projects";
import { BpmnViewer, BpmnFileList } from "./BpmnViewer";
import MonacoEditor from "./MonacoEditor";
import GitPanel from "./GitPanel";
import FileExplorer from "./FileExplorer";

interface PlanningViewProps {
  project: Project;
}

export default function PlanningView({ project }: PlanningViewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedBpmnFile, setSelectedBpmnFile] = useState<string | null>(null);
  const [bpmnRefreshKey, setBpmnRefreshKey] = useState(0);
  const [leftTab, setLeftTab] = useState<"scenarios" | "explorer">("scenarios");

  // When a scenario file is selected, auto-select matching BPMN file
  const handleScenarioSelect = useCallback(
    (scenarioFileName: string) => {
      // e.g., auth.md -> auth.bpmn
      const baseName = scenarioFileName.replace(/\.md$/, "");
      const bpmnPath = `${project.path}/${project.slug}-scenarios/bpmn/${baseName}.bpmn`;
      // Set the BPMN file path; BpmnViewer will handle if it doesn't exist
      setSelectedBpmnFile(bpmnPath);
    },
    [project.path, project.slug]
  );

  const handleBpmnSelect = useCallback((filePath: string, _fileName: string) => {
    setSelectedBpmnFile(filePath);
  }, []);

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Left panel: Scenarios / File Explorer */}
      <div className="flex-1 border-r border-gray-200 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setLeftTab("scenarios")}
              className={`text-sm px-3 py-1 rounded-md transition ${
                leftTab === "scenarios"
                  ? "bg-blue-100 text-blue-700 font-semibold"
                  : "text-gray-500 hover:bg-gray-100"
              }`}
            >
              시나리오
            </button>
            <button
              onClick={() => setLeftTab("explorer")}
              className={`text-sm px-3 py-1 rounded-md transition ${
                leftTab === "explorer"
                  ? "bg-blue-100 text-blue-700 font-semibold"
                  : "text-gray-500 hover:bg-gray-100"
              }`}
            >
              파일 탐색기
            </button>
          </div>
          <div className="flex gap-2">
            {leftTab === "scenarios" && (
              <>
                <button
                  onClick={() => setRefreshKey((k) => k + 1)}
                  className="text-xs bg-blue-50 text-blue-600 px-2.5 py-1.5 rounded-md hover:bg-blue-100 transition"
                  title="새로고침"
                >
                  새로고침
                </button>
                <button
                  onClick={async () => {
                    try {
                      const { Command } = await import("@tauri-apps/plugin-shell");
                      await Command.create("open", [`${project.path}/${project.slug}-scenarios/scenarios`]).execute();
                    } catch {}
                  }}
                  className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1.5 rounded-md hover:bg-gray-200 transition"
                >
                  폴더 열기
                </button>
              </>
            )}
            <button
              onClick={async () => {
                try {
                  const { Command } = await import("@tauri-apps/plugin-shell");
                  await Command.create("open", [`${project.path}`]).execute();
                } catch {}
              }}
              className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1.5 rounded-md hover:bg-gray-200 transition"
            >
              프로젝트 폴더
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {leftTab === "scenarios" ? (
            <>
              <GitPanel
                repoPath={`${project.path}/${project.slug}-scenarios`}
                repoName="시나리오 Repo"
                repoKey="scenarios"
                project={project}
                defaultMessage="시나리오/BPMN 업데이트"
              />
              <ScenarioFileList key={refreshKey} project={project} onFileSelect={handleScenarioSelect} />
            </>
          ) : (
            <FileExplorer
              rootPath={`${project.path}/${project.slug}-scenarios`}
              rootLabel={`${project.slug}-scenarios`}
              onFileSelect={(filePath, fileName) => {
                // If it's an .md scenario file, also trigger BPMN selection
                if (fileName.endsWith(".md")) {
                  handleScenarioSelect(fileName);
                }
              }}
            />
          )}
        </div>
      </div>

      {/* Right panel: BPMN viewer */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">BPMN 뷰어</h3>
            <p className="text-xs text-gray-400 mt-0.5">bpmn/*.bpmn</p>
          </div>
          <button
            onClick={() => {
              setBpmnRefreshKey((k) => k + 1);
              setSelectedBpmnFile(null);
            }}
            className="text-xs bg-blue-50 text-blue-600 px-2.5 py-1.5 rounded-md hover:bg-blue-100 transition"
            title="새로고침"
          >
            새로고침
          </button>
        </div>
        {/* BPMN file tabs */}
        <div className="border-b border-gray-100 bg-white px-4 py-1.5 overflow-x-auto">
          <BpmnFileList
            key={bpmnRefreshKey}
            projectPath={project.path}
            slug={project.slug}
            onSelect={handleBpmnSelect}
            selectedFile={selectedBpmnFile ?? undefined}
          />
        </div>
        {/* BPMN viewer area */}
        <div className="flex-1 overflow-hidden">
          {selectedBpmnFile ? (
            <BpmnViewer key={selectedBpmnFile} filePath={selectedBpmnFile} />
          ) : (
            <div className="h-full flex flex-col items-center justify-center bg-gray-50">
              <p className="text-sm text-gray-500 mb-2">BPMN 파일이 없습니다.</p>
              <p className="text-xs text-gray-400">
                AI 패널에서 BPMN 생성을 실행하세요.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ScenarioFileList({ project, onFileSelect }: { project: Project; onFileSelect?: (fileName: string) => void }) {
  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState<string>("");
  const [viewMode, setViewMode] = useState<"preview" | "edit">("preview");
  const [contentKey, setContentKey] = useState(0);

  useEffect(() => {
    const loadFiles = async () => {
      try {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const scenariosPath = `${project.path}/${project.slug}-scenarios/scenarios`;
        const result = await Command.create("bash", [
          "-c",
          `ls '${scenariosPath}'/*.md 2>/dev/null | xargs -I{} basename {}`,
        ]).execute();
        const list = result.stdout.trim().split("\n").filter(Boolean);
        setFiles(list);
      } catch {
        setFiles([]);
      } finally {
        setLoading(false);
      }
    };
    loadFiles();
  }, [project.path, project.slug]);

  const loadContent = async (fileName: string) => {
    setSelectedFile(fileName);
    setViewMode("preview");
    onFileSelect?.(fileName);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const filePath = `${project.path}/${project.slug}-scenarios/scenarios/${fileName}`;
      const result = await Command.create("bash", ["-c", `cat '${filePath}'`]).execute();
      setContent(result.stdout);
    } catch {
      setContent("파일을 읽을 수 없습니다.");
    }
  };

  const handleEditorSave = useCallback(async () => {
    // Reload content after save to keep preview in sync
    if (!selectedFile) return;
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const filePath = `${project.path}/${project.slug}-scenarios/scenarios/${selectedFile}`;
      const result = await Command.create("bash", ["-c", `cat '${filePath}'`]).execute();
      setContent(result.stdout);
      setContentKey((k) => k + 1);
    } catch {
      // ignore
    }
  }, [selectedFile, project.path, project.slug]);

  const selectedFilePath = selectedFile
    ? `${project.path}/${project.slug}-scenarios/scenarios/${selectedFile}`
    : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-6 text-center">
        <div className="text-3xl mb-3">📝</div>
        <p className="text-sm text-gray-500 mb-2">시나리오 파일이 없습니다</p>
        <p className="text-xs text-gray-400">
          AI 패널에서 &quot;시나리오 생성&quot;을 실행하거나 직접 파일을 작성하세요
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full space-y-2">
      {/* File list */}
      <div className="space-y-1 shrink-0">
        {files.map((file) => (
          <button
            key={file}
            onClick={() => loadContent(file)}
            className={`w-full text-left px-3 py-2 rounded-md text-sm transition ${
              selectedFile === file
                ? "bg-blue-50 text-blue-700 font-medium"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {file}
          </button>
        ))}
      </div>

      {/* File content area */}
      {selectedFile && (
        <div className="mt-3 border-t border-gray-200 pt-3 flex flex-col flex-1 min-h-0">
          {/* Tab header */}
          <div className="flex items-center justify-between mb-2 shrink-0">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setViewMode("preview")}
                className={`text-xs px-2.5 py-1 rounded-md transition ${
                  viewMode === "preview"
                    ? "bg-blue-100 text-blue-700 font-medium"
                    : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                미리보기
              </button>
              <button
                onClick={() => setViewMode("edit")}
                className={`text-xs px-2.5 py-1 rounded-md transition ${
                  viewMode === "edit"
                    ? "bg-blue-100 text-blue-700 font-medium"
                    : "text-gray-500 hover:bg-gray-100"
                }`}
              >
                편집
              </button>
            </div>
            <button
              onClick={async () => {
                try {
                  const { Command } = await import("@tauri-apps/plugin-shell");
                  const filePath = `${project.path}/${project.slug}-scenarios/scenarios/${selectedFile}`;
                  await Command.create("open", [filePath]).execute();
                } catch {}
              }}
              className="text-xs text-blue-600 hover:underline"
            >
              외부 에디터
            </button>
          </div>

          {/* Content */}
          {viewMode === "preview" ? (
            <pre
              key={contentKey}
              className="bg-gray-50 rounded-lg border border-gray-200 p-3 text-xs text-gray-700 flex-1 overflow-y-auto whitespace-pre-wrap"
            >
              {content}
            </pre>
          ) : selectedFilePath ? (
            <div className="flex-1 min-h-0 rounded-lg border border-gray-200 overflow-hidden">
              <MonacoEditor
                key={selectedFilePath}
                filePath={selectedFilePath}
                language="markdown"
                onSave={handleEditorSave}
              />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
