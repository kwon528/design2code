"use client";

import { useState, useEffect, useCallback } from "react";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import BottomBar from "./components/BottomBar";
import AiPanel from "./components/AiPanel";
import DashboardView from "./components/DashboardView";
import SettingsView from "./components/SettingsView";
import PlanningView from "./components/PlanningView";
import DesignView from "./components/DesignView";
import DevView from "./components/DevView";
import type { TabId, Connection } from "./components/types";
import { DEFAULT_CONNECTIONS } from "./components/types";
import type { Project } from "@/lib/projects";

function loadSaved(): { step: "connect" | "dashboard"; connections: Connection } {
  if (typeof window === "undefined")
    return { step: "connect", connections: DEFAULT_CONNECTIONS };
  try {
    const saved = localStorage.getItem("dtc-auth");
    if (saved) {
      const parsed = JSON.parse(saved);
      return { step: parsed.step || "connect", connections: parsed.connections };
    }
  } catch {}
  return { step: "connect", connections: DEFAULT_CONNECTIONS };
}

function saveAuthState(step: string, connections: Connection) {
  try {
    localStorage.setItem("dtc-auth", JSON.stringify({ step, connections }));
  } catch {}
}

function loadSelectedProject(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem("dtc-selected-project");
  } catch {
    return null;
  }
}

function saveSelectedProject(id: string | null) {
  try {
    if (id) {
      localStorage.setItem("dtc-selected-project", id);
    } else {
      localStorage.removeItem("dtc-selected-project");
    }
  } catch {}
}

function loadOpenProjects(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem("dtc-open-projects");
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

function saveOpenProjects(ids: string[]) {
  try {
    localStorage.setItem("dtc-open-projects", JSON.stringify(ids));
  } catch {}
}

export default function Home() {
  const [loaded, setLoaded] = useState(false);
  const [connections, setConnections] = useState<Connection>(DEFAULT_CONNECTIONS);
  const [currentTab, setCurrentTab] = useState<TabId>("dashboard");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [openProjectIds, setOpenProjectIds] = useState<string[]>([]);
  const [authStep, setAuthStep] = useState<"connect" | "dashboard">("connect");

  // Load persisted state on mount
  useEffect(() => {
    const saved = loadSaved();
    setConnections(saved.connections);
    setAuthStep(saved.step);

    const savedProjectId = loadSelectedProject();
    const savedOpenIds = loadOpenProjects();
    if (savedOpenIds.length > 0) {
      setOpenProjectIds(savedOpenIds);
    }
    if (savedProjectId) {
      setSelectedProjectId(savedProjectId);
      // Ensure selected project is in open list
      if (!savedOpenIds.includes(savedProjectId)) {
        const newOpen = [...savedOpenIds, savedProjectId];
        setOpenProjectIds(newOpen);
        saveOpenProjects(newOpen);
      }
    }

    // If not connected, force settings tab
    if (saved.connections.github.status !== "connected") {
      setCurrentTab("settings");
    }

    setLoaded(true);
  }, []);

  // Load selected project data when ID changes + auto-detect status
  useEffect(() => {
    if (!selectedProjectId) {
      setSelectedProject(null);
      return;
    }
    import("@/lib/projects").then(async ({ getProject }) => {
      const p = getProject(selectedProjectId);
      if (!p) {
        setSelectedProject(null);
        return;
      }
      setSelectedProject(p);

      // 자동 상태 감지 (백그라운드)
      try {
        const { detectAndUpdateProject } = await import("@/lib/project-status-detector");
        const { project: updated } = await detectAndUpdateProject(p);
        if (updated.status !== p.status || updated.pushed !== p.pushed) {
          setSelectedProject(updated);
        }
      } catch {
        // 감지 실패해도 기존 상태 유지
      }
    });
  }, [selectedProjectId]);

  const handleConnectionsChange = useCallback(
    (newConnections: Connection) => {
      setConnections(newConnections);
      const step = newConnections.github.status === "connected" ? "dashboard" : "connect";
      setAuthStep(step);
      saveAuthState(step, newConnections);
    },
    []
  );

  const handleProjectSelect = useCallback((id: string) => {
    setSelectedProjectId(id);
    saveSelectedProject(id);
    // Also ensure it's in open list
    setOpenProjectIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveOpenProjects(next);
      return next;
    });
  }, []);

  // 프로젝트 데이터 갱신 (자식 컴포넌트에서 프로젝트 변경 시)
  const refreshSelectedProject = useCallback(() => {
    if (!selectedProjectId) return;
    import("@/lib/projects").then(({ getProject }) => {
      const p = getProject(selectedProjectId);
      setSelectedProject(p || null);
    });
  }, [selectedProjectId]);

  const handleProjectOpen = useCallback((id: string) => {
    setOpenProjectIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveOpenProjects(next);
      return next;
    });
    // Also select it
    setSelectedProjectId(id);
    saveSelectedProject(id);
  }, []);

  const handleProjectClose = useCallback((id: string) => {
    setOpenProjectIds((prev) => {
      const next = prev.filter((pid) => pid !== id);
      saveOpenProjects(next);

      // If closing the active tab, switch to another open project or null
      setSelectedProjectId((prevSelected) => {
        if (prevSelected !== id) return prevSelected;
        const newSelected = next.length > 0 ? next[next.length - 1] : null;
        saveSelectedProject(newSelected);
        return newSelected;
      });

      return next;
    });
  }, []);

  const handleProjectSelectFromDashboard = useCallback((id: string) => {
    // Add to open tabs and select
    setOpenProjectIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveOpenProjects(next);
      return next;
    });
    setSelectedProjectId(id);
    saveSelectedProject(id);
    setCurrentTab("planning");
  }, []);

  const handleTabChange = useCallback((tab: TabId) => {
    setCurrentTab(tab);
  }, []);

  if (!loaded) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  const hasProject = selectedProject !== null;

  // Force settings if GitHub not connected
  const effectiveTab =
    connections.github.status !== "connected" && currentTab !== "settings" && currentTab !== "dashboard"
      ? "settings"
      : currentTab;

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Top Bar */}
      <TopBar
        connections={connections}
        openProjectIds={openProjectIds}
        selectedProjectId={selectedProjectId}
        onProjectSelect={handleProjectSelect}
        onProjectOpen={handleProjectOpen}
        onProjectClose={handleProjectClose}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          currentTab={effectiveTab}
          onTabChange={handleTabChange}
          hasProject={hasProject}
        />

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* View area */}
          {effectiveTab === "dashboard" && (
            <DashboardView onSelectProject={handleProjectSelectFromDashboard} />
          )}

          {effectiveTab === "settings" && (
            <SettingsView
              connections={connections}
              onConnectionsChange={handleConnectionsChange}
            />
          )}

          {effectiveTab === "planning" && selectedProject && (
            <>
              <PlanningView project={selectedProject} />
              <AiPanel project={selectedProject} currentTab={effectiveTab} projectId={selectedProjectId || undefined} />
            </>
          )}

          {effectiveTab === "design" && selectedProject && (
            <DesignView project={selectedProject} onProjectUpdate={refreshSelectedProject} />
          )}

          {effectiveTab === "dev" && selectedProject && (
            <>
              <DevView project={selectedProject} />
              <AiPanel project={selectedProject} currentTab={effectiveTab} projectId={selectedProjectId || undefined} />
            </>
          )}

          {/* Fallback when no project for role tabs */}
          {(effectiveTab === "planning" || effectiveTab === "design" || effectiveTab === "dev") && !selectedProject && (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <div className="text-4xl mb-4">📂</div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">프로젝트를 선택하세요</h3>
                <p className="text-gray-500 text-sm">
                  상단 드롭다운에서 프로젝트를 선택하거나 대시보드에서 프로젝트를 클릭하세요
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar */}
      <BottomBar project={selectedProject} />
    </div>
  );
}
