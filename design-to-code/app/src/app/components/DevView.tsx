"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { Project } from "@/lib/projects";
import { generateCode, runClaude, abortClaude, runTask } from "@/lib/claude";
import GitPanel from "./GitPanel";
import { PRListCompact } from "./PRPanel";
import { Command } from "@tauri-apps/plugin-shell";

interface DevViewProps {
  project: Project;
}

export default function DevView({ project }: DevViewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [output, setOutput] = useState("");
  const [running, setRunning] = useState(false);
  const outputRef = useRef<HTMLPreElement>(null);

  // 기술 스택 추천
  const [techStack, setTechStack] = useState<string[]>([]);
  const [selectedStack, setSelectedStack] = useState<string | null>(null);
  const [stackLoading, setStackLoading] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");
  const [scenarioFiles, setScenarioFiles] = useState<string[]>([]);
  const [selectedScenarios, setSelectedScenarios] = useState<string[]>([]);

  // 대상 폴더 선택
  const [targetFolder, setTargetFolder] = useState<"dev" | "demo">("dev");

  // DEV_STATUS.md에서 복원된 정보
  const [devStatus, setDevStatus] = useState<{ stack: string; summary: string } | null>(null);
  const [demoStatus, setDemoStatus] = useState<{ stack: string; summary: string } | null>(null);

  // Auto-scroll output
  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output]);

  // DEV_STATUS.md에서 기술 스택 + 진행 사항 복원
  useEffect(() => {
    const loadStatus = async (target: "dev" | "demo") => {
      try {
        const dir = `${project.path}/${project.slug}-${target}`;
        const result = await Command.create("bash", [
          "-c", `cat '${dir}/DEV_STATUS.md' 2>/dev/null`,
        ]).execute();
        const content = result.stdout.trim();
        if (!content) return null;

        // 기술 스택 추출 (## 실행 방법 또는 내용에서 기술 키워드)
        const stackMatch = content.match(/기술\s*스택[:\s]*(.+)/i)
          || content.match(/(?:Next\.js|React|Express|Compose|Flutter|Astro|Vite|Spring|Django|FastAPI|PostgreSQL|MongoDB|SQLite|Room)[^\n]*/i);
        const stack = stackMatch ? stackMatch[0].replace(/^#+\s*기술\s*스택[:\s]*/i, "").trim() : "";

        // 진행사항 요약 추출
        const summaryMatch = content.match(/## 진행사항\s*\n([\s\S]*?)(?=\n##|$)/);
        const summary = summaryMatch ? summaryMatch[1].trim().split("\n").slice(0, 3).join(", ").replace(/^[-*]\s*/gm, "") : "";

        return { stack, summary };
      } catch {
        return null;
      }
    };

    (async () => {
      const [dev, demo] = await Promise.all([loadStatus("dev"), loadStatus("demo")]);
      setDevStatus(dev);
      setDemoStatus(demo);

      // 기존 기술 스택이 있으면 자동 선택
      const current = targetFolder === "dev" ? dev : demo;
      if (current?.stack && !selectedStack) {
        setSelectedStack(current.stack);
        setTechStack([current.stack]);
      }
    })();
  }, [project.path, project.slug, targetFolder, selectedStack]);

  // 시나리오 파일 목록 로드
  useEffect(() => {
    (async () => {
      try {
        const dir = `${project.path}/${project.slug}-scenarios/scenarios`;
        const result = await Command.create("bash", [
          "-c", `ls '${dir}'/*.md 2>/dev/null | xargs -I{} basename {} | grep -v overview.md`,
        ]).execute();
        const files = result.stdout.trim().split("\n").filter(Boolean);
        setScenarioFiles(files);
      } catch { setScenarioFiles([]); }
    })();
  }, [project.path, project.slug]);

  // overview 기반 기술 스택 추천 (대상 폴더별 다른 프롬프트)
  const handleRecommendStack = useCallback(async () => {
    setStackLoading(true);
    setTechStack([]);
    setSelectedStack(null);
    try {
      const promptByTarget = targetFolder === "dev"
        ? [
            "scenarios/overview.md를 읽고 이 프로젝트의 **개발용(dev)** 기술 스택 조합을 3~4개 추천해줘.",
            "프로덕션 수준의 풀스택 구성으로 추천해줘.",
            "각 추천은 한 줄로, 프론트엔드+백엔드+DB 조합으로.",
            "형식: 번호. 스택이름: 프론트 + 백엔드 + DB (한줄 설명)",
            "예: 1. Next+Express: Next.js + Express.js + PostgreSQL (빠른 풀스택 개발)",
            "추천만 출력하고 다른 설명은 하지 마.",
          ]
        : [
            "scenarios/overview.md를 읽고 이 프로젝트의 **데모용(demo)** 기술 스택을 3~4개 추천해줘.",
            "데모/프로토타입에 적합한 가벼운 구성으로 추천해줘. 백엔드 없이 mock 데이터 사용도 가능.",
            "각 추천은 한 줄로.",
            "형식: 번호. 스택이름: 기술 (한줄 설명)",
            "예: 1. Vite+Mock: Vite + React + Mock API (빠른 데모, 배포 간편)",
            "추천만 출력하고 다른 설명은 하지 마.",
          ];

      const result = await runTask(
        { path: project.path, slug: project.slug },
        promptByTarget.join("\n"),
        undefined,
        `stack-recommend-${project.id}-${targetFolder}`
      );
      const lines = result.split("\n").filter((l) => /^\d+\./.test(l.trim()));
      const stacks = lines.map((l) => l.replace(/^\d+\.\s*/, "").trim());
      setTechStack(stacks);
      if (stacks.length > 0) {
        setSelectedStack(stacks[0]);
      }
    } catch {
      setTechStack(["추천 실패 — 직접 입력해주세요"]);
    } finally {
      setStackLoading(false);
    }
  }, [project, targetFolder]);

  const handleGenerateCode = async (prompt?: string) => {
    setRunning(true);
    setOutput("코드 생성을 시작합니다...\n");
    try {
      // 프롬프트 구성
      const parts: string[] = [];

      // 선택된 시나리오
      const scenarios = selectedScenarios.length > 0
        ? selectedScenarios.map((f) => `scenarios/${f}`).join(", ")
        : "scenarios/ 디렉토리의 모든 시나리오";
      parts.push(`${scenarios}와 해당 bpmn/ 파일을 읽고`);

      // Figma 참조
      if (project.figmaFileKey) {
        parts.push(`Figma 디자인(${project.figmaFileKey})을 참고하여`);
      }

      // 기술 스택
      if (selectedStack) {
        parts.push(`기술 스택: ${selectedStack} 으로`);
      }

      // 커스텀 지시
      if (prompt) {
        parts.push(prompt);
      } else if (customPrompt.trim()) {
        parts.push(customPrompt.trim());
      } else {
        parts.push("코드를 생성해줘. 기존 프로젝트 구조와 컨벤션을 따를 것.");
      }

      const fullPrompt = parts.join(" ");

      const result = await generateCode(project.path, project.slug, fullPrompt, (text) => {
        setOutput(text);
      }, targetFolder);
      if (result.success) {
        setOutput((prev) => prev + "\n\n코드 생성 완료!");
      } else {
        setOutput((prev) => prev + "\n\n오류: " + (result.error || "알 수 없는 오류"));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setOutput((prev) => prev + "\n\n오류: " + msg);
    } finally {
      setRunning(false);
    }
  };

  const handleReversePR = async () => {
    if (!project.pushed) {
      setOutput("먼저 GitHub Push를 해주세요.");
      return;
    }
    setRunning(true);
    setOutput("역방향 PR을 시작합니다...\n");
    try {
      const targetDir = `${project.path}/${project.slug}-${targetFolder}`;
      const scenariosDir = `${project.path}/${project.slug}-scenarios`;
      const figmaRef = project.figmaFileKey
        ? `\n- Figma: https://www.figma.com/design/${project.figmaFileKey}`
        : "";
      const reversePrPrompt = [
        `현재 코드(${targetDir})의 변경사항을 분석하고,`,
        `시나리오(${scenariosDir}/scenarios/*.md)에 반영하는 PR을 만들어줘.`,
        ``,
        `순서:`,
        `1. 코드 변경사항 분석`,
        `2. 해당 시나리오 md 파일 수정`,
        `3. 변경된 시나리오로 BPMN 재생성 (${scenariosDir}/bpmn/)`,
        `4. git diff로 시나리오 md와 BPMN 변경 내용 추출`,
        `5. PR 생성 시 본문에 아래 형식으로 포함:`,
        ``,
        `## PR 본문 형식 (반드시 이 구조로):`,
        ``,
        '```',
        `## 변경사항 미리보기`,
        ``,
        `**변경 레이어**: (프로세스 변경 / UI 변경 / 비즈니스 로직 변경 등 분류)`,
        `**영향 화면**: (영향받는 화면 목록)`,
        ``,
        `> (변경 요약 1~2줄)`,
        ``,
        `<details>`,
        `<summary>시나리오 변경 (클릭하여 펼치기)</summary>`,
        ``,
        `(변경된 시나리오 md의 before/after diff를 마크다운으로)`,
        ``,
        `</details>`,
        ``,
        `<details>`,
        `<summary>BPMN 변경 (클릭하여 펼치기)</summary>`,
        ``,
        `BPMN diff 분석 + SVG 생성:`,
        `- 변경 전 BPMN: git show origin/main:bpmn/{파일}.bpmn (없으면 빈 파일)`,
        `- 변경 후 BPMN: 현재 ${scenariosDir}/bpmn/{파일}.bpmn`,
        `- 두 XML에서 Task/Gateway/Event/Flow 요소의 id/name 비교`,
        `- ${scenariosDir}/bpmn/diff-{기능명}.svg 파일을 직접 생성 (추가=초록, 삭제=빨간, 변경=주황, 유지=회색)`,
        `- 생성한 SVG 파일을 git add로 커밋에 포함`,
        ``,
        `SVG 이미지: git remote -v로 repo URL 확인 후 ![BPMN Diff](https://raw.githubusercontent.com/{owner}/{repo}/{브랜치명}/bpmn/diff-{기능명}.svg) 형식으로 포함.`,
        ``,
        `</details>`,
        ``,
        `**변경 이유**: (왜 이 변경이 필요했는지)${figmaRef}`,
        '```',
      ].join("\n");
      const result = await runClaude(
        reversePrPrompt,
        {
          cwd: targetDir,
          onOutput: (text) => {
            setOutput(text);
          },
        }
      );
      if (result.success) {
        setOutput((prev) => prev + "\n\n역방향 PR 생성 완료!");
      } else {
        setOutput((prev) => prev + "\n\n오류: " + (result.error || "알 수 없는 오류"));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setOutput((prev) => prev + "\n\n오류: " + msg);
    } finally {
      setRunning(false);
    }
  };

  const handleAbort = async () => {
    try {
      await abortClaude();
      setOutput((prev) => prev + "\n\n[중단됨]");
    } catch {}
    setRunning(false);
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Left panel: Reference */}
      <div className="flex-1 border-r border-gray-200 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">참조 영역</h3>
            <p className="text-xs text-gray-400 mt-0.5">시나리오 + BPMN + Figma</p>
          </div>
          <div className="flex gap-2">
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
                  await Command.create("open", [`${project.path}/${project.slug}-dev`]).execute();
                } catch {}
              }}
              className="text-xs bg-gray-100 text-gray-600 px-2.5 py-1.5 rounded-md hover:bg-gray-200 transition"
            >
              Dev 폴더
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-4">
            {/* Dev folder files */}
            <DevFileTree
              key={`dev-${refreshKey}`}
              dirPath={`${project.path}/${project.slug}/${project.slug}-dev`}
              fallbackDirPath={`${project.path}/${project.slug}-dev`}
              title="개발 폴더"
              icon="💻"
            />

            {/* Demo folder files */}
            <DevFileTree
              key={`demo-${refreshKey}`}
              dirPath={`${project.path}/${project.slug}/${project.slug}-demo`}
              fallbackDirPath={`${project.path}/${project.slug}-demo`}
              title="데모 폴더"
              icon="🎬"
            />

            {/* Scenario files */}
            <ReferenceFileList
              key={`scenarios-${refreshKey}`}
              project={project}
              title="시나리오"
              icon="📝"
              subDir="scenarios"
              ext="md"
            />

            {/* BPMN files */}
            <ReferenceFileList
              key={`bpmn-${refreshKey}`}
              project={project}
              title="BPMN"
              icon="🔀"
              subDir="bpmn"
              ext="bpmn"
            />

            {/* Figma reference */}
            {project.type !== "backend-only" && (
              <div className="bg-gray-50 rounded-lg border border-gray-200 p-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">Figma</h4>
                {project.figmaFileKey ? (
                  <a
                    href={`https://www.figma.com/design/${project.figmaFileKey}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-purple-600 hover:underline"
                  >
                    Figma 파일 열기
                  </a>
                ) : (
                  <p className="text-xs text-gray-400">Figma 미연결</p>
                )}
              </div>
            )}

            {/* GitHub repos */}
            {project.pushed && (
              <div className="bg-gray-50 rounded-lg border border-gray-200 p-4">
                <h4 className="text-sm font-medium text-gray-700 mb-2">GitHub Repos</h4>
                <div className="space-y-1">
                  {project.repos.scenarios?.url && (
                    <a href={project.repos.scenarios.url} target="_blank" rel="noreferrer" className="block text-xs text-blue-600 hover:underline">
                      {project.repos.scenarios.name}
                    </a>
                  )}
                  {project.repos.dev?.url && (
                    <a href={project.repos.dev.url} target="_blank" rel="noreferrer" className="block text-xs text-blue-600 hover:underline">
                      {project.repos.dev.name}
                    </a>
                  )}
                  {project.repos.demo?.url && (
                    <a href={project.repos.demo.url} target="_blank" rel="noreferrer" className="block text-xs text-blue-600 hover:underline">
                      {project.repos.demo.name}
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Recent PRs (dev repo) */}
            <PRListCompact key={`prs-${refreshKey}`} project={project} />
          </div>
        </div>
      </div>

      {/* Right panel: Code generation */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">코드 생성 영역</h3>
            <p className="text-xs text-gray-400 mt-0.5">AI가 생성한 코드와 PR 결과</p>
          </div>
          <div className="flex gap-2">
            {!running && (
              <button
                onClick={handleReversePR}
                className="text-xs bg-orange-50 text-orange-700 px-2.5 py-1.5 rounded-md hover:bg-orange-100 transition"
              >
                역방향 PR
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 대상 폴더 선택 (최상단) */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setTargetFolder("dev"); setTechStack(devStatus?.stack ? [devStatus.stack] : []); setSelectedStack(devStatus?.stack || null); }}
                className={`text-xs px-3 py-1.5 rounded-md border transition ${
                  targetFolder === "dev"
                    ? "bg-green-50 text-green-700 border-green-300 font-medium"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
              >
                💻 Dev {devStatus ? "●" : ""}
              </button>
              <button
                onClick={() => { setTargetFolder("demo"); setTechStack(demoStatus?.stack ? [demoStatus.stack] : []); setSelectedStack(demoStatus?.stack || null); }}
                className={`text-xs px-3 py-1.5 rounded-md border transition ${
                  targetFolder === "demo"
                    ? "bg-purple-50 text-purple-700 border-purple-300 font-medium"
                    : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                }`}
              >
                🎬 Demo {demoStatus ? "●" : ""}
              </button>
            </div>
            {/* 현재 폴더 상태 표시 */}
            {(() => {
              const status = targetFolder === "dev" ? devStatus : demoStatus;
              if (!status) return (
                <p className="text-[11px] text-gray-400">아직 코드가 생성되지 않았습니다</p>
              );
              return (
                <div className="bg-gray-50 rounded-md border border-gray-200 px-3 py-2 text-[11px]">
                  {status.stack && (
                    <p className="text-gray-700"><span className="font-medium text-gray-500">기술 스택:</span> {status.stack}</p>
                  )}
                  {status.summary && (
                    <p className="text-gray-600 mt-0.5"><span className="font-medium text-gray-500">진행사항:</span> {status.summary}</p>
                  )}
                </div>
              );
            })()}
          </div>

          <GitPanel
            key={`git-${targetFolder}`}
            repoPath={`${project.path}/${project.slug}-${targetFolder}`}
            repoName={targetFolder === "dev" ? "개발 Repo" : "데모 Repo"}
            repoKey={targetFolder}
            project={project}
            defaultMessage="코드 업데이트"
          />
          {/* 코드 생성 설정 */}
          <div className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
            {/* 기술 스택 추천 */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h5 className="text-xs font-semibold text-gray-600">기술 스택</h5>
                <button
                  onClick={handleRecommendStack}
                  disabled={stackLoading || running}
                  className="text-[11px] text-blue-600 hover:text-blue-800 transition disabled:opacity-50 flex items-center gap-1"
                >
                  {stackLoading && <span className="animate-spin w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full" />}
                  AI 추천
                </button>
              </div>
              {techStack.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {techStack.map((stack) => (
                    <button
                      key={stack}
                      onClick={() => setSelectedStack(selectedStack === stack ? null : stack)}
                      className={`text-[11px] px-2.5 py-1 rounded-md border transition ${
                        selectedStack === stack
                          ? "bg-green-50 text-green-700 border-green-300"
                          : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {stack}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-gray-400">AI 추천을 클릭하면 overview 기반으로 기술 스택을 추천합니다</p>
              )}
            </div>

            {/* 시나리오 선택 */}
            {scenarioFiles.length > 0 && (
              <div>
                <h5 className="text-xs font-semibold text-gray-600 mb-1.5">시나리오 선택</h5>
                <div className="flex flex-wrap gap-1.5">
                  {scenarioFiles.map((file) => (
                    <button
                      key={file}
                      onClick={() => {
                        setSelectedScenarios((prev) =>
                          prev.includes(file) ? prev.filter((f) => f !== file) : [...prev, file]
                        );
                      }}
                      className={`text-[11px] px-2.5 py-1 rounded-md border transition ${
                        selectedScenarios.includes(file)
                          ? "bg-blue-50 text-blue-700 border-blue-300"
                          : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                      }`}
                    >
                      {file.replace(".md", "")}
                    </button>
                  ))}
                  <button
                    onClick={() => setSelectedScenarios(selectedScenarios.length === scenarioFiles.length ? [] : [...scenarioFiles])}
                    className="text-[11px] text-gray-400 hover:text-gray-600 transition"
                  >
                    {selectedScenarios.length === scenarioFiles.length ? "전체 해제" : "전체 선택"}
                  </button>
                </div>
              </div>
            )}

            {/* 추가 지시 입력 */}
            <div className="flex gap-2">
              <input
                type="text"
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="추가 지시 (예: Compose로 구현, REST API만, UI만)"
                className="flex-1 text-xs px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !running) handleGenerateCode();
                }}
                disabled={running}
              />
              {running ? (
                <button onClick={handleAbort} className="text-xs bg-red-600 text-white px-4 py-2 rounded-md hover:bg-red-700 transition whitespace-nowrap">
                  중단
                </button>
              ) : (
                <button
                  onClick={() => handleGenerateCode()}
                  className="text-xs bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 transition whitespace-nowrap"
                >
                  코드 생성
                </button>
              )}
            </div>
          </div>

          {/* 출력 */}
          {output ? (
            <pre
              ref={outputRef}
              className="bg-gray-900 text-green-400 rounded-lg border border-gray-700 p-4 text-xs font-mono min-h-[300px] overflow-y-auto whitespace-pre-wrap"
            >
              {output}
            </pre>
          ) : (
            <div className="bg-gray-50 rounded-lg border border-gray-200 p-6 text-center flex flex-col items-center justify-center">
              <div className="text-3xl mb-3">💻</div>
              <p className="text-sm text-gray-500 mb-2">코드 생성 영역</p>
              <p className="text-xs text-gray-400">
                시나리오 선택 + 기술 스택 선택 후 &quot;코드 생성&quot;을 클릭하세요
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Reusable file list component for scenarios and BPMN references
 */
function ReferenceFileList({
  project,
  title,
  icon,
  subDir,
  ext,
}: {
  project: Project;
  title: string;
  icon: string;
  subDir: string;
  ext: string;
}) {
  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    const loadFiles = async () => {
      try {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const dirPath = `${project.path}/${project.slug}-scenarios/${subDir}`;
        const result = await Command.create("bash", [
          "-c",
          `ls '${dirPath}'/*.${ext} 2>/dev/null | xargs -I{} basename {}`,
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
  }, [project.path, project.slug, subDir, ext]);

  const loadContent = async (fileName: string) => {
    // 같은 파일 클릭 시 닫기
    if (selectedFile === fileName) {
      setSelectedFile(null);
      setContent("");
      return;
    }
    setSelectedFile(fileName);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const filePath = `${project.path}/${project.slug}-scenarios/${subDir}/${fileName}`;
      const result = await Command.create("bash", ["-c", `cat '${filePath}'`]).execute();
      setContent(result.stdout);
    } catch {
      setContent("파일을 읽을 수 없습니다.");
    }
  };

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-gray-700 hover:bg-gray-100 transition rounded-lg"
      >
        <span>{icon} {title} {files.length > 0 && <span className="text-gray-400 font-normal">({files.length})</span>}</span>
        <svg className={`w-4 h-4 text-gray-400 transition-transform ${collapsed ? "" : "rotate-180"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {collapsed ? null : loading ? (
        <div className="flex items-center justify-center py-3">
          <div className="animate-spin w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full" />
        </div>
      ) : files.length === 0 ? (
        <p className="text-xs text-gray-400 px-4 pb-3">파일이 없습니다</p>
      ) : (
        <div className="px-4 pb-3">
          <div className="space-y-1">
            {files.map((file) => (
              <button
                key={file}
                onClick={() => loadContent(file)}
                className={`w-full text-left px-2 py-1.5 rounded text-xs transition ${
                  selectedFile === file
                    ? "bg-blue-50 text-blue-700 font-medium"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {file}
              </button>
            ))}
          </div>

          {selectedFile && (
            <div className="mt-3 border-t border-gray-200 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-gray-500">{selectedFile}</span>
                <button
                  onClick={async () => {
                    try {
                      const { Command } = await import("@tauri-apps/plugin-shell");
                      const filePath = `${project.path}/${project.slug}-scenarios/${subDir}/${selectedFile}`;
                      await Command.create("open", [filePath]).execute();
                    } catch {}
                  }}
                  className="text-xs text-blue-600 hover:underline"
                >
                  에디터로 열기
                </button>
              </div>
              <pre className="bg-white rounded border border-gray-200 p-2 text-xs text-gray-700 max-h-48 overflow-y-auto whitespace-pre-wrap">
                {content}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * 개발 폴더 파일 트리
 */
function DevFileTree({ dirPath, fallbackDirPath, title, icon }: { dirPath: string; fallbackDirPath: string; title: string; icon: string }) {
  const [tree, setTree] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [resolvedDir, setResolvedDir] = useState(dirPath);

  useEffect(() => {
    (async () => {
      try {
        // 먼저 dirPath 시도, 없으면 fallbackDirPath
        let dir = dirPath;
        const check = await Command.create("bash", ["-c", `test -d '${dirPath}' && echo "ok" || echo "no"`]).execute();
        if (check.stdout.trim() !== "ok") {
          dir = fallbackDirPath;
        }
        setResolvedDir(dir);
        const result = await Command.create("bash", [
          "-c",
          `cd '${dir}' 2>/dev/null && find . -type f -not -path '*/node_modules/*' -not -path '*/.git/*' -not -path '*/dist/*' -not -path '*/.next/*' -not -name '.DS_Store' | sort | head -100`,
        ]).execute();
        setTree(result.stdout.trim());
      } catch {
        setTree("");
      } finally {
        setLoading(false);
      }
    })();
  }, [dirPath, fallbackDirPath]);

  const files = tree.split("\n").filter(Boolean).map((f) => f.replace(/^\.\//, ""));

  const loadFile = async (filePath: string) => {
    if (selectedFile === filePath) {
      setSelectedFile(null);
      setContent("");
      return;
    }
    setSelectedFile(filePath);
    try {
      const result = await Command.create("bash", [
        "-c", `cat '${resolvedDir}/${filePath}' 2>/dev/null | head -200`,
      ]).execute();
      setContent(result.stdout);
    } catch {
      setContent("파일을 읽을 수 없습니다.");
    }
  };

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-3 flex items-center justify-between text-sm font-medium text-gray-700 hover:bg-gray-100 transition rounded-lg"
      >
        <span>{icon} {title} {files.length > 0 && <span className="text-gray-400 font-normal">({files.length})</span>}</span>
        <svg className={`w-4 h-4 text-gray-400 transition-transform ${collapsed ? "" : "rotate-180"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {collapsed ? null : loading ? (
        <div className="flex items-center justify-center py-3">
          <div className="animate-spin w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full" />
        </div>
      ) : files.length === 0 ? (
        <p className="text-xs text-gray-400 px-4 pb-3">개발 폴더가 비어있습니다</p>
      ) : (
        <div className="px-4 pb-3">
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {files.map((file) => {
              const depth = file.split("/").length - 1;
              const fileName = file.split("/").pop() || file;
              return (
                <button
                  key={file}
                  onClick={() => loadFile(file)}
                  className={`w-full text-left py-1 rounded text-[11px] font-mono transition ${
                    selectedFile === file
                      ? "bg-blue-50 text-blue-700 font-medium px-2"
                      : "text-gray-600 hover:bg-gray-100 px-2"
                  }`}
                  style={{ paddingLeft: `${8 + depth * 12}px` }}
                >
                  {fileName}
                </button>
              );
            })}
          </div>

          {selectedFile && (
            <div className="mt-3 border-t border-gray-200 pt-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-mono text-gray-500">{selectedFile}</span>
                <button
                  onClick={async () => {
                    try {
                      await Command.create("open", [`${resolvedDir}/${selectedFile}`]).execute();
                    } catch {}
                  }}
                  className="text-xs text-blue-600 hover:underline"
                >
                  에디터로 열기
                </button>
              </div>
              <pre className="bg-white rounded border border-gray-200 p-2 text-[11px] text-gray-700 max-h-48 overflow-y-auto whitespace-pre-wrap font-mono">
                {content}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
