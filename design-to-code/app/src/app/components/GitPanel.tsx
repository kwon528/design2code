"use client";

import { useState, useRef } from "react";
import type { Project } from "@/lib/projects";
import { getGitStatus, initGit, commitAndPush, type GitStatus } from "@/lib/git";

interface GitPanelProps {
  repoPath: string;
  repoName: string;
  repoKey: "scenarios" | "dev" | "demo";
  project: Project;
  defaultMessage?: string;
}

export default function GitPanel({
  repoPath,
  repoName,
  repoKey,
  project,
  defaultMessage = "업데이트",
}: GitPanelProps) {
  const repoUrl = project.repos[repoKey]?.url || "";
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState(defaultMessage);
  const [pushing, setPushing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const handleCheckStatus = async () => {
    setChecking(true);
    setError("");
    try {
      const s = await getGitStatus(repoPath);
      setStatus(s);
      // 변경 있으면 자동으로 Conventional Commit 메시지 추천
      if (s.initialized && s.hasChanges && s.files.length > 0) {
        const candidates = generateConventionalMessages(s.files);
        suggestIndex.current = 1;
        setMessage(candidates[0]);
      }
    } catch {
      setError("상태 확인 실패");
    } finally {
      setChecking(false);
    }
  };

  const suggestIndex = useRef(0);

  const generateConventionalMessages = (files: string[]): string[] => {
    const hasScenarios = files.some((f) => f.includes("scenarios/") && f.endsWith(".md"));
    const hasBpmn = files.some((f) => f.includes("bpmn/") || f.endsWith(".bpmn"));
    const hasCode = files.some((f) => f.endsWith(".ts") || f.endsWith(".tsx") || f.endsWith(".js") || f.endsWith(".rs"));
    const hasConfig = files.some((f) => f.includes(".env") || f.endsWith(".json") || f.endsWith(".yml"));
    const hasDocs = files.some((f) => f.includes("CLAUDE.md") || f.includes("README") || f.includes("project.md"));
    const hasStyle = files.some((f) => f.endsWith(".css"));

    const scenarioNames = files.filter(f => f.includes("scenarios/") && f.endsWith(".md")).map(f => f.split("/").pop()?.replace(".md","")).filter(Boolean);
    const bpmnNames = files.filter(f => f.endsWith(".bpmn")).map(f => f.split("/").pop()?.replace(".bpmn","")).filter(Boolean);
    const codeCount = files.filter(f => f.endsWith(".ts") || f.endsWith(".tsx") || f.endsWith(".js")).length;

    const candidates: string[] = [];

    // 조합별 다양한 메시지
    if (hasScenarios && hasBpmn) {
      candidates.push(`feat(pipeline): ${scenarioNames.join(", ")} 시나리오 + BPMN 생성`);
      candidates.push(`feat: ${scenarioNames.length}개 시나리오 작성 및 BPMN 자동 생성`);
      candidates.push(`docs(scenarios): 시나리오 ${scenarioNames.length}건 추가, BPMN 동기화`);
    } else if (hasScenarios) {
      candidates.push(`docs(scenarios): ${scenarioNames.join(", ")} 시나리오 업데이트`);
      candidates.push(`feat(scenarios): ${scenarioNames.length}개 시나리오 추가/수정`);
      candidates.push(`docs: 시나리오 문서 갱신 (${scenarioNames.join(", ")})`);
    } else if (hasBpmn) {
      candidates.push(`feat(bpmn): ${bpmnNames.join(", ")} BPMN 생성`);
      candidates.push(`feat: BPMN 프로세스 다이어그램 ${bpmnNames.length}건 갱신`);
      candidates.push(`chore(bpmn): ${bpmnNames.join(", ")} BPMN 재생성`);
    }

    if (hasCode) {
      // src 내부 주요 디렉토리 분석
      const hasFrontend = files.some((f) => f.includes("src/app/") || f.includes("src/pages/") || f.includes("src/components/") || f.includes("frontend/"));
      const hasBackend = files.some((f) => f.includes("routes/") || f.includes("middleware/") || f.includes("backend/") || f.includes("src/index."));
      const hasAuth = files.some((f) => f.includes("auth") || f.includes("login") || f.includes("signup"));
      const srcDirs = [...new Set(files.filter(f => f.includes("/")).map(f => f.split("/").slice(0, 2).join("/")))];

      if (hasFrontend && hasBackend) {
        candidates.push(`feat: 풀스택 코드 생성 (${codeCount}개 파일)`);
      } else if (hasFrontend) {
        candidates.push(`feat(frontend): UI 코드 생성 (${codeCount}개 파일)`);
      } else if (hasBackend) {
        candidates.push(`feat(backend): API/서버 코드 생성 (${codeCount}개 파일)`);
      }
      if (hasAuth) {
        candidates.push(`feat(auth): 인증 기능 구현 (로그인/회원가입)`);
      }
      candidates.push(`feat: ${codeCount}개 소스 파일 ${srcDirs.length > 0 ? `(${srcDirs.slice(0, 3).join(", ")})` : ""} 업데이트`);
      if (hasStyle) {
        candidates.push(`feat(ui): UI 코드 및 스타일 수정`);
      }
    }

    if (hasDocs && !hasScenarios) {
      candidates.push(`docs: 문서 업데이트`);
      candidates.push(`docs: README/프로젝트 문서 갱신`);
    }

    if (hasConfig) {
      candidates.push(`chore(config): 설정 파일 변경`);
      candidates.push(`chore: 환경설정 및 구성 파일 수정`);
    }

    // fallback
    if (candidates.length === 0) {
      candidates.push(`chore: ${files.length}개 파일 수정`);
      candidates.push(`fix: 파일 변경사항 반영`);
      candidates.push(`update: ${files.length}개 파일 업데이트`);
    }

    return candidates;
  };

  const suggestMessage = async () => {
    if (!status?.files.length) return;
    setSuggesting(true);
    try {
      const candidates = generateConventionalMessages(status.files);
      const idx = suggestIndex.current % candidates.length;
      setMessage(candidates[idx]);
      suggestIndex.current = idx + 1;
    } finally {
      setSuggesting(false);
    }
  };

  const handleInit = async () => {
    setError("");
    const result = await initGit(repoPath);
    if (result.success) {
      await handleCheckStatus();
    } else {
      setError(result.error || "git init 실패");
    }
  };

  const handleCommitAndPush = async () => {
    setPushing(true);
    setError("");
    setProgress("");
    try {
      const result = await commitAndPush(repoPath, message, (text) => {
        setProgress((prev) => prev + text);
      }, repoUrl);
      if (result.success) {
        setProgress((prev) => prev + "\n완료!");
        const s = await getGitStatus(repoPath);
        setStatus(s);
      } else {
        setError(result.error || "알 수 없는 오류");
      }
    } catch {
      setError("커밋/푸시 실패");
    } finally {
      setPushing(false);
    }
  };

  const handleCommitOnly = async () => {
    setPushing(true);
    setError("");
    setProgress("");
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const safePath = repoPath.replace(/'/g, "'\\''");
      const safeMessage = message.replace(/'/g, "'\\''");

      setProgress("add 중...\n");
      await Command.create("bash", ["-c", `git -C '${safePath}' add -A 2>&1`]).execute();
      setProgress((p) => p + "commit 중...\n");
      await Command.create("bash", ["-c", `git -C '${safePath}' commit -m '${safeMessage}' 2>&1`]).execute();
      setProgress((p) => p + "commit 완료!\n");

      const s = await getGitStatus(repoPath);
      setStatus(s);
    } catch {
      setError("커밋 실패");
    } finally {
      setPushing(false);
    }
  };

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-3 mb-3">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold text-gray-600">{repoName} Git</h4>
        <button
          onClick={handleCheckStatus}
          disabled={checking}
          className="text-xs bg-white text-gray-600 px-2 py-1 rounded border border-gray-200 hover:bg-gray-100 transition disabled:opacity-50"
        >
          {checking ? "..." : "상태 확인"}
        </button>
      </div>

      {/* Git 미초기화 */}
      {status && !status.initialized && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-orange-600">Git 미초기화</span>
          <button
            onClick={handleInit}
            className="text-xs bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700 transition"
          >
            Git 초기화
          </button>
        </div>
      )}

      {/* 변경 없음 */}
      {status && status.initialized && !status.hasChanges && (
        <p className="text-xs text-green-600">변경 없음</p>
      )}

      {/* 변경 있음 */}
      {status && status.initialized && status.hasChanges && (
        <div className="space-y-2">
          <p className="text-xs text-orange-600">{status.summary}</p>

          {/* 변경 파일 목록 */}
          {status.files.length > 0 && (
            <div className="max-h-20 overflow-y-auto">
              {status.files.map((file, i) => (
                <p key={i} className="text-xs text-gray-500 font-mono truncate">{file}</p>
              ))}
            </div>
          )}

          {/* 커밋 메시지 + 추천 버튼 */}
          <div className="flex gap-1">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="커밋 메시지"
              className="flex-1 text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
            />
            <button
              onClick={suggestMessage}
              disabled={suggesting}
              className="text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded border border-gray-200 hover:bg-gray-200 transition disabled:opacity-50 whitespace-nowrap"
              title="변경 파일 기반 메시지 추천"
            >
              {suggesting ? "..." : "추천"}
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleCommitAndPush}
              disabled={pushing || !message.trim() || !project.pushed}
              className="flex-1 text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 transition disabled:opacity-50"
              title={!project.pushed ? "먼저 대시보드에서 GitHub Push를 해주세요" : ""}
            >
              {pushing ? "진행 중..." : "커밋 & 푸시"}
            </button>
            <button
              onClick={handleCommitOnly}
              disabled={pushing || !message.trim()}
              className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded border border-gray-200 hover:bg-gray-200 transition disabled:opacity-50"
            >
              {pushing ? "..." : "커밋만"}
            </button>
          </div>
          {!project.pushed && (
            <p className="text-xs text-orange-500">대시보드에서 GitHub Push 후 푸시 가능</p>
          )}
        </div>
      )}

      {/* Progress */}
      {progress && (
        <pre className="mt-2 text-xs text-gray-500 bg-white rounded p-2 max-h-16 overflow-y-auto whitespace-pre-wrap">
          {progress}
        </pre>
      )}

      {/* Error */}
      {error && (
        <p className="mt-2 text-xs text-red-600 bg-red-50 rounded p-2">{error}</p>
      )}
    </div>
  );
}
