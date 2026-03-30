"use client";

import { useState, useEffect } from "react";
import type { Project } from "@/lib/projects";
import type { PullRequest } from "@/lib/github-pr";

interface PRPanelProps {
  project: Project | null;
  onClose: () => void;
}

const STATE_BADGE: Record<string, { label: string; className: string }> = {
  open: { label: "Open", className: "bg-green-100 text-green-700" },
  merged: { label: "Merged", className: "bg-purple-100 text-purple-700" },
  closed: { label: "Closed", className: "bg-gray-100 text-gray-500" },
};

export default function PRPanel({ project, onClose }: PRPanelProps) {
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPRs = async () => {
    if (!project || !project.pushed) {
      setPrs([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { getProjectPRs } = await import("@/lib/github-pr");
      const result = await getProjectPRs(project);
      setPrs(result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPRs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project?.id]);

  const handleOpenUrl = async (url: string) => {
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      await Command.create("open", [url]).execute();
    } catch {
      window.open(url, "_blank");
    }
  };

  const formatDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString("ko-KR", {
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="absolute top-full right-0 mt-1 w-96 bg-white rounded-lg border border-gray-200 shadow-xl z-30 max-h-[480px] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h3 className="text-sm font-semibold text-gray-900">Pull Requests</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchPRs}
            disabled={loading}
            className="text-xs text-blue-600 hover:text-blue-700 transition disabled:opacity-50"
          >
            {loading ? "로딩..." : "새로고침"}
          </button>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {!project && (
          <div className="px-4 py-8 text-center text-sm text-gray-400">
            프로젝트를 선택하세요
          </div>
        )}

        {project && !project.pushed && (
          <div className="px-4 py-8 text-center text-sm text-gray-400">
            GitHub Push 후 PR을 조회할 수 있습니다
          </div>
        )}

        {error && (
          <div className="px-4 py-3 text-xs text-red-600 bg-red-50 border-b border-red-100">
            {error}
          </div>
        )}

        {project && project.pushed && !loading && prs.length === 0 && !error && (
          <div className="px-4 py-8 text-center text-sm text-gray-400">
            PR이 없습니다
          </div>
        )}

        {loading && prs.length === 0 && (
          <div className="px-4 py-8 flex items-center justify-center">
            <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full" />
          </div>
        )}

        {prs.map((pr) => {
          const badge = STATE_BADGE[pr.state] || STATE_BADGE.open;
          return (
            <button
              key={`${pr.repoName}-${pr.number}`}
              onClick={() => handleOpenUrl(pr.url)}
              className="w-full text-left px-4 py-3 border-b border-gray-50 hover:bg-gray-50 transition"
            >
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${badge.className}`}>
                      {badge.label}
                    </span>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      #{pr.number}
                    </span>
                  </div>
                  <p className="text-sm text-gray-900 truncate">{pr.title}</p>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-400">
                    <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded text-[10px]">
                      {pr.repoName}
                    </span>
                    <span>{pr.author}</span>
                    <span>{formatDate(pr.createdAt)}</span>
                  </div>
                  {pr.labels.length > 0 && (
                    <div className="flex gap-1 mt-1.5 flex-wrap">
                      {pr.labels.map((label) => (
                        <span
                          key={label}
                          className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * DevView에서 사용하는 간략한 PR 목록 컴포넌트
 */
export function PRListCompact({ project }: { project: Project }) {
  const [prs, setPrs] = useState<PullRequest[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchPRs = async () => {
      if (!project.pushed || !project.repos.dev?.name || !project.githubOwner) return;
      setLoading(true);
      try {
        const { getRepoPRs } = await import("@/lib/github-pr");
        const result = await getRepoPRs(project.githubOwner, project.repos.dev.name);
        setPrs(result);
      } catch {
        setPrs([]);
      } finally {
        setLoading(false);
      }
    };
    fetchPRs();
  }, [project.id, project.pushed, project.repos.dev?.name, project.githubOwner]);

  const handleOpenUrl = async (url: string) => {
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      await Command.create("open", [url]).execute();
    } catch {
      window.open(url, "_blank");
    }
  };

  if (!project.pushed) return null;

  return (
    <div className="bg-gray-50 rounded-lg border border-gray-200 p-4">
      <h4 className="text-sm font-medium text-gray-700 mb-2">최근 PR</h4>
      {loading ? (
        <div className="flex items-center justify-center py-3">
          <div className="animate-spin w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full" />
        </div>
      ) : prs.length === 0 ? (
        <p className="text-xs text-gray-400">PR이 없습니다</p>
      ) : (
        <div className="space-y-1.5">
          {prs.slice(0, 5).map((pr) => {
            const badge = STATE_BADGE[pr.state] || STATE_BADGE.open;
            return (
              <button
                key={`${pr.repoName}-${pr.number}`}
                onClick={() => handleOpenUrl(pr.url)}
                className="w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs hover:bg-gray-100 transition"
              >
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${badge.className}`}>
                  {badge.label}
                </span>
                <span className="text-gray-700 truncate flex-1">{pr.title}</span>
                <span className="text-gray-400 shrink-0">#{pr.number}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
