"use client";

import { useState, useEffect } from "react";
import type { Project } from "@/lib/projects";
import type { Connection, ConnectionStatus } from "./types";
import PRPanel from "./PRPanel";

interface TopBarProps {
  connections: Connection;
  openProjectIds: string[];
  selectedProjectId: string | null;
  onProjectSelect: (id: string) => void;
  onProjectOpen: (id: string) => void;
  onProjectClose: (id: string) => void;
}

export default function TopBar({
  connections,
  openProjectIds,
  selectedProjectId,
  onProjectSelect,
  onProjectOpen,
  onProjectClose,
}: TopBarProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [prPanelOpen, setPrPanelOpen] = useState(false);
  const [openPRCount, setOpenPRCount] = useState(0);

  useEffect(() => {
    import("@/lib/projects").then(({ getProjects }) => {
      setProjects(getProjects());
    });
  }, []);

  // Refresh projects list when dropdown or open tabs change
  useEffect(() => {
    import("@/lib/projects").then(({ getProjects }) => {
      setProjects(getProjects());
    });
  }, [openProjectIds]);

  // Refresh projects list when dropdown opens
  const handleToggle = () => {
    if (!dropdownOpen) {
      import("@/lib/projects").then(({ getProjects }) => {
        setProjects(getProjects());
      });
    }
    setDropdownOpen(!dropdownOpen);
  };

  // Fetch open PR count when PR panel is opened
  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;

  const fetchOpenPRCount = async () => {
    if (!selectedProject || !selectedProject.pushed) {
      setOpenPRCount(0);
      return;
    }
    try {
      const { getProjectPRs } = await import("@/lib/github-pr");
      const prs = await getProjectPRs(selectedProject);
      setOpenPRCount(prs.filter((pr) => pr.state === "open").length);
    } catch {
      setOpenPRCount(0);
    }
  };

  const handlePRToggle = () => {
    const willOpen = !prPanelOpen;
    setPrPanelOpen(willOpen);
    if (willOpen) {
      fetchOpenPRCount();
    }
  };

  const openProjects = openProjectIds
    .map((id) => projects.find((p) => p.id === id))
    .filter((p): p is Project => p !== undefined);

  // Projects not yet opened, for the [+] dropdown
  const unopenedProjects = projects.filter(
    (p) => !openProjectIds.includes(p.id)
  );

  return (
    <header className="h-14 min-h-[56px] bg-white border-b border-gray-200 px-4 flex items-center justify-between">
      <div className="flex items-center gap-3 min-w-0 overflow-x-auto">
        {/* Logo / Brand */}
        <span className="text-sm font-semibold text-gray-900 shrink-0">Design to Code</span>

        {openProjects.length > 0 && (
          <>
            <div className="w-px h-6 bg-gray-200 shrink-0" />

            {/* Open project tabs */}
            <div className="flex items-center gap-1 min-w-0">
              {openProjects.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm cursor-pointer transition shrink-0 ${
                    selectedProjectId === p.id
                      ? "bg-blue-100 text-blue-700 font-medium"
                      : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                  }`}
                  onClick={() => onProjectSelect(p.id)}
                >
                  <span className="truncate max-w-[120px]">{p.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onProjectClose(p.id);
                    }}
                    className="ml-1 text-gray-400 hover:text-gray-600 transition"
                    title="탭 닫기"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}

        {/* [+] button to open more projects */}
        <div className="relative shrink-0">
          <button
            onClick={handleToggle}
            className="flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 hover:bg-gray-50 transition text-gray-500 text-sm"
            title="프로젝트 열기"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
          </button>

          {dropdownOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setDropdownOpen(false)} />
              <div className="absolute top-full left-0 mt-1 w-64 bg-white rounded-lg border border-gray-200 shadow-lg z-20 py-1 max-h-64 overflow-y-auto">
                {unopenedProjects.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onProjectOpen(p.id);
                      setDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex items-center justify-between text-gray-700"
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="text-xs text-gray-400 ml-2 shrink-0">{p.type}</span>
                  </button>
                ))}
                {unopenedProjects.length === 0 && (
                  <div className="px-3 py-2 text-sm text-gray-400">
                    {projects.length === 0 ? "프로젝트 없음" : "모든 프로젝트가 열려있습니다"}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {/* PR Notification */}
        <div className="relative">
          <button
            onClick={handlePRToggle}
            className="relative flex items-center justify-center w-8 h-8 rounded-lg hover:bg-gray-100 transition text-gray-500"
            title="Pull Requests"
          >
            {/* Git PR icon */}
            <svg className="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 7a2 2 0 100-4 2 2 0 000 4zm0 0v10m0 0a2 2 0 100 4 2 2 0 000-4zm10-4a2 2 0 100-4 2 2 0 000 4zm0 0V9a3 3 0 01-3 3H9" />
            </svg>
            {openPRCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full px-1">
                {openPRCount > 99 ? "99+" : openPRCount}
              </span>
            )}
          </button>

          {prPanelOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setPrPanelOpen(false)} />
              <PRPanel project={selectedProject} onClose={() => setPrPanelOpen(false)} />
            </>
          )}
        </div>

        <StatusBadge label="GitHub" status={connections.github.status} user={connections.github.user} />
        <StatusBadge label="Figma" status={connections.figma.status} user={connections.figma.user} />
      </div>
    </header>
  );
}

function StatusBadge({ label, status, user }: { label: string; status: ConnectionStatus; user?: string }) {
  const colors = {
    connected: "bg-green-100 text-green-700",
    disconnected: "bg-gray-100 text-gray-500",
    loading: "bg-yellow-100 text-yellow-700",
    error: "bg-red-100 text-red-600",
  };

  return (
    <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${colors[status]}`}>
      {label}{user ? `: ${user}` : ""}
    </span>
  );
}
