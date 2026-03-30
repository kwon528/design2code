"use client";

import { useState, useEffect } from "react";
import type { Project } from "@/lib/projects";
import ActivityTimeline from "./ActivityTimeline";
import ImportProjectModal from "./ImportProjectModal";
import ProjectSettingsModal from "./ProjectSettingsModal";

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  created: { label: "생성됨", color: "bg-gray-100 text-gray-700" },
  "scenarios-ready": { label: "시나리오 작성", color: "bg-blue-100 text-blue-700" },
  "bpmn-generated": { label: "BPMN 생성", color: "bg-indigo-100 text-indigo-700" },
  "figma-linked": { label: "Figma 연결", color: "bg-purple-100 text-purple-700" },
  "dev-started": { label: "개발 진행", color: "bg-yellow-100 text-yellow-700" },
  completed: { label: "완료", color: "bg-green-100 text-green-700" },
};

type ProjectType = "fullstack" | "frontend-only" | "backend-only";

interface CreateFormData {
  name: string;
  slug: string;
  type: ProjectType;
  description: string;
  githubOwner: string;
  path: string;
}

interface DashboardViewProps {
  onSelectProject: (id: string) => void;
}

export default function DashboardView({ onSelectProject }: DashboardViewProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [activityKey, setActivityKey] = useState(0);

  const refreshAll = () => {
    import("@/lib/projects").then(({ getProjects }) => {
      setProjects(getProjects());
    });
    setActivityKey((k) => k + 1);
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const handleCreated = () => {
    setShowCreateForm(false);
    refreshAll();
  };

  const handleImported = () => {
    setShowImportModal(false);
    refreshAll();
  };

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">프로젝트 대시보드</h2>
            <p className="text-gray-500 mt-1">Design-to-Code 파이프라인 프로젝트 관리</p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowImportModal(true)}
              className="border border-gray-300 text-gray-700 px-5 py-2.5 rounded-lg hover:bg-gray-50 transition font-medium"
            >
              Import
            </button>
            <button
              onClick={() => setShowCreateForm(true)}
              className="bg-blue-600 text-white px-5 py-2.5 rounded-lg hover:bg-blue-700 transition font-medium"
            >
              + 새 프로젝트
            </button>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-xl border border-gray-200">
            <div className="text-4xl mb-4">📋</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">아직 프로젝트가 없습니다</h3>
            <p className="text-gray-500 mb-6">새 프로젝트를 만들어 파이프라인을 시작하세요</p>
            <button
              onClick={() => setShowCreateForm(true)}
              className="inline-block bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition"
            >
              프로젝트 생성
            </button>
          </div>
        ) : (
          <ProjectList projects={projects} onUpdate={(p) => { setProjects(p); setActivityKey((k) => k + 1); }} onSelectProject={onSelectProject} />
        )}

        {/* 최근 활동 */}
        <div className="mt-8">
          <ActivityTimeline key={activityKey} limit={10} />
        </div>
      </div>

      {showCreateForm && (
        <CreateProjectModal
          onClose={() => setShowCreateForm(false)}
          onCreated={handleCreated}
        />
      )}

      {showImportModal && (
        <ImportProjectModal
          onClose={() => setShowImportModal(false)}
          onImported={handleImported}
        />
      )}
    </div>
  );
}

/* ─────────────── Create Project Modal ─────────────── */

function CreateProjectModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState<CreateFormData>({
    name: "",
    slug: "",
    type: "fullstack",
    description: "",
    githubOwner: "",
    path: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const update = (key: keyof CreateFormData, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "name" && !prev.slug) {
        next.slug = value
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, "")
          .replace(/\s+/g, "-");
      }
      return next;
    });
  };

  const selectFolder = async () => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({ directory: true, multiple: false });
      if (selected) {
        update("path", selected as string);
      }
    } catch {
      const path = prompt("프로젝트 폴더 경로를 입력하세요:");
      if (path) update("path", path);
    }
  };

  const handleSubmit = async () => {
    if (!form.name || !form.slug || !form.githubOwner) return;
    setSubmitting(true);
    setError("");

    try {
      const { createProject } = await import("@/lib/projects");
      await createProject({
        name: form.name,
        slug: form.slug,
        type: form.type,
        description: form.description,
        githubOwner: form.githubOwner,
        path: form.path,
      });
      onCreated();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = form.name && form.slug && form.githubOwner;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto mx-4 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">새 프로젝트 생성</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition text-xl leading-none"
          >
            &times;
          </button>
        </div>

        {/* 프로젝트 이름 */}
        <Field label="프로젝트 이름" required>
          <input
            type="text"
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="My Awesome App"
            className="input"
          />
        </Field>

        {/* 슬러그 */}
        <Field label="프로젝트 슬러그 (폴더명)" required>
          <input
            type="text"
            value={form.slug}
            onChange={(e) => update("slug", e.target.value)}
            placeholder="my-awesome-app"
            className="input"
          />
        </Field>

        {/* 프로젝트 타입 */}
        <Field label="프로젝트 타입" required>
          <div className="flex gap-3">
            {(["fullstack", "frontend-only", "backend-only"] as ProjectType[]).map((t) => (
              <button
                key={t}
                onClick={() => update("type", t)}
                className={`flex-1 py-2.5 rounded-lg border-2 text-sm font-medium transition ${
                  form.type === t
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-500 hover:border-gray-300"
                }`}
              >
                {t === "fullstack"
                  ? "Fullstack"
                  : t === "frontend-only"
                  ? "Frontend"
                  : "Backend"}
              </button>
            ))}
          </div>
        </Field>

        {/* 설명 */}
        <Field label="프로젝트 설명">
          <input
            type="text"
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="간단한 프로젝트 설명"
            className="input"
          />
        </Field>

        {/* GitHub 계정 */}
        <Field label="GitHub 계정" required hint="Organization 또는 개인 계정">
          <input
            type="text"
            value={form.githubOwner}
            onChange={(e) => update("githubOwner", e.target.value)}
            placeholder="my-org 또는 username"
            className="input"
          />
        </Field>

        {/* 프로젝트 폴더 */}
        <Field label="프로젝트 폴더" hint="비워두면 현재 작업 디렉토리에 생성">
          <div className="flex gap-2">
            <input
              type="text"
              value={form.path}
              onChange={(e) => update("path", e.target.value)}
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
        </Field>

        {/* 생성될 구조 미리보기 */}
        {form.slug && (
          <div className="bg-gray-50 rounded-lg p-4">
            <h4 className="text-sm font-medium text-gray-700 mb-2">생성될 구조</h4>
            <pre className="text-xs text-gray-500 font-mono">
              {form.path || "./"}/{form.slug}/
              {"\n"}  {form.slug}-scenarios/  (시나리오 Repo - SSoT)
              {"\n"}  {form.slug}-dev/        (개발 Repo)
              {"\n"}  {form.slug}-demo/       (Demo Repo)
            </pre>
          </div>
        )}

        {/* 에러 */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* 버튼 */}
        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
          <button
            onClick={onClose}
            className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
          >
            취소
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit || submitting}
            className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-40 flex items-center gap-2 font-medium"
          >
            {submitting && (
              <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
            )}
            프로젝트 생성
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─────────────── Field Helper ─────────────── */

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {hint && <p className="text-xs text-gray-400 mb-1.5">{hint}</p>}
      {children}
    </div>
  );
}

/* ─────────────── Project List ─────────────── */

function ProjectList({
  projects,
  onUpdate,
  onSelectProject,
}: {
  projects: Project[];
  onUpdate: (projects: Project[]) => void;
  onSelectProject: (id: string) => void;
}) {
  const [pushing, setPushing] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [settingsProject, setSettingsProject] = useState<Project | null>(null);

  const handlePush = async (projectId: string) => {
    setPushing(projectId);
    setPushError(null);
    try {
      const { pushToGitHub, getProjects } = await import("@/lib/projects");
      await pushToGitHub(projectId);
      onUpdate(getProjects());
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setPushError(msg);
    } finally {
      setPushing(null);
    }
  };

  const handleDelete = async (projectId: string) => {
    try {
      const { ask } = await import("@tauri-apps/plugin-dialog");
      const confirmed = await ask("이 프로젝트를 삭제하시겠습니까?", { title: "프로젝트 삭제", kind: "warning" });
      if (!confirmed) return;

      const { getProject, deleteProject, deleteProjectFiles, getProjects } = await import("@/lib/projects");
      const proj = getProject(projectId);
      if (proj && proj.path) {
        const deleteFiles = await ask("로컬 파일도 함께 삭제하시겠습니까?\n\n경로: " + proj.path, { title: "파일 삭제", kind: "warning" });
        if (deleteFiles) {
          try {
            await deleteProjectFiles(proj.path);
          } catch {}
        }
      }
      deleteProject(projectId);
      onUpdate(getProjects());
    } catch {
      if (!window.confirm("이 프로젝트를 삭제하시겠습니까?")) return;
      const { deleteProject, getProjects } = await import("@/lib/projects");
      deleteProject(projectId);
      onUpdate(getProjects());
    }
  };

  return (
    <div className="space-y-4">
      {pushError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
          {pushError}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((project) => {
          const status = STATUS_LABELS[project.status] || STATUS_LABELS.created;
          const isPushing = pushing === project.id;
          return (
            <div
              key={project.id}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition"
            >
              <div className="flex items-start justify-between mb-3">
                <button
                  onClick={() => onSelectProject(project.id)}
                  className="font-semibold text-gray-900 text-lg hover:text-blue-600 transition text-left"
                >
                  {project.name}
                </button>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${status.color}`}>
                  {status.label}
                </span>
              </div>
              <p className="text-sm text-gray-500 mb-4">
                {project.description || "설명 없음"}
              </p>
              <div className="flex items-center gap-3 text-xs text-gray-400 mb-3">
                <span className="bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                  {project.type}
                </span>
                <span>{project.githubOwner}</span>
                <span className="ml-auto">
                  {new Date(project.createdAt).toLocaleDateString("ko-KR")}
                </span>
              </div>

              <div className="pt-3 border-t border-gray-100">

                {project.pushed ? (
                  <div className="flex items-center gap-4 text-xs text-gray-500">
                    <span className="text-green-600 font-medium">GitHub Pushed</span>
                    {project.repos.scenarios?.url && (
                      <a
                        href={project.repos.scenarios.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        Repo
                      </a>
                    )}
                    <div className="ml-auto flex gap-2">
                      <button
                        onClick={() => setSettingsProject(project)}
                        className="text-gray-400 hover:text-gray-600"
                        title="설정"
                      >
                        ⚙️
                      </button>
                      <button
                        onClick={() => handleDelete(project.id)}
                        className="text-red-400 hover:text-red-600"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">로컬에만 저장됨</span>
                    <div className="ml-auto flex gap-2">
                      <button
                        onClick={() => setSettingsProject(project)}
                        className="text-xs text-gray-400 hover:text-gray-600 px-2"
                        title="설정"
                      >
                        ⚙️
                      </button>
                      <button
                        onClick={() => handlePush(project.id)}
                        disabled={isPushing}
                        className="text-xs bg-gray-900 text-white px-3 py-1.5 rounded-lg hover:bg-gray-800 transition disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {isPushing && (
                          <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                        )}
                        GitHub Push
                      </button>
                      <button
                        onClick={() => handleDelete(project.id)}
                        className="text-xs text-red-400 hover:text-red-600 px-2"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {settingsProject && (
        <ProjectSettingsModal
          project={settingsProject}
          onSave={() => {
            setSettingsProject(null);
            import("@/lib/projects").then(({ getProjects }) => {
              onUpdate(getProjects());
            });
          }}
          onClose={() => setSettingsProject(null)}
        />
      )}
    </div>
  );
}
