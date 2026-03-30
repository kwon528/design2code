"use client";

import { useState } from "react";
import type { Project } from "@/lib/projects";

type ProjectType = "fullstack" | "frontend-only" | "backend-only";

interface ProjectSettingsModalProps {
  project: Project;
  onSave: (updated: Project) => void;
  onClose: () => void;
}

export default function ProjectSettingsModal({
  project,
  onSave,
  onClose,
}: ProjectSettingsModalProps) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [githubOwner, setGithubOwner] = useState(project.githubOwner);
  const [type, setType] = useState<ProjectType>(project.type);
  const [figmaFileKey, setFigmaFileKey] = useState(project.figmaFileKey || "");
  const [saving, setSaving] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState("");

  const detectGithubOwner = async () => {
    setDetecting(true);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const result = await Command.create("gh", [
        "api",
        "user",
        "--jq",
        ".login",
      ]).execute();
      if (result.code === 0 && result.stdout.trim()) {
        setGithubOwner(result.stdout.trim());
      } else {
        setError("gh CLI에서 계정을 가져올 수 없습니다.");
      }
    } catch {
      try {
        const login = prompt("gh CLI를 사용할 수 없습니다. GitHub 계정을 입력하세요:");
        if (login) setGithubOwner(login);
      } catch {
        setError("GitHub 계정 자동 감지에 실패했습니다.");
      }
    } finally {
      setDetecting(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError("프로젝트 이름은 필수입니다.");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const { saveProject } = await import("@/lib/projects");
      const updated: Project = {
        ...project,
        name: name.trim(),
        description: description.trim(),
        githubOwner: githubOwner.trim(),
        type,
        figmaFileKey: figmaFileKey.trim() || undefined,
      };
      saveProject(updated);
      onSave(updated);
    } catch (e: unknown) {
      const msg =
        e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto mx-4 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900">프로젝트 설정</h2>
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
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="My Awesome App"
            className="input"
          />
        </Field>

        {/* 프로젝트 설명 */}
        <Field label="프로젝트 설명">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="간단한 프로젝트 설명"
            className="input"
          />
        </Field>

        {/* GitHub 계정 */}
        <Field
          label="GitHub 계정"
          hint="대소문자를 정확히 입력하세요. Organization 또는 개인 계정"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={githubOwner}
              onChange={(e) => setGithubOwner(e.target.value)}
              placeholder="my-org 또는 username"
              className="input flex-1"
            />
            <button
              onClick={detectGithubOwner}
              disabled={detecting}
              className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm font-medium whitespace-nowrap disabled:opacity-50 flex items-center gap-1.5"
            >
              {detecting && (
                <span className="animate-spin w-3 h-3 border-2 border-gray-500 border-t-transparent rounded-full" />
              )}
              자동 감지
            </button>
          </div>
        </Field>

        {/* 프로젝트 타입 */}
        <Field label="프로젝트 타입">
          <div className="flex gap-3">
            {(["fullstack", "frontend-only", "backend-only"] as ProjectType[]).map(
              (t) => (
                <button
                  key={t}
                  onClick={() => setType(t)}
                  className={`flex-1 py-2.5 rounded-lg border-2 text-sm font-medium transition ${
                    type === t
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
              )
            )}
          </div>
        </Field>

        {/* Figma File Key */}
        <Field label="Figma File Key" hint="Figma URL에서 추출한 파일 키">
          <input
            type="text"
            value={figmaFileKey}
            onChange={(e) => setFigmaFileKey(e.target.value)}
            placeholder="txp1bQOBbgk0iJ1gejokDO"
            className="input"
          />
        </Field>

        {/* 프로젝트 경로 (읽기 전용) */}
        <Field label="프로젝트 경로" hint="읽기 전용">
          <input
            type="text"
            value={project.path || "(미설정)"}
            readOnly
            className="input bg-gray-50 text-gray-500 cursor-not-allowed"
          />
        </Field>

        {/* 읽기 전용 정보 */}
        <div className="bg-gray-50 rounded-lg p-4 space-y-2">
          <h4 className="text-sm font-medium text-gray-700 mb-2">기타 정보</h4>
          <InfoRow label="슬러그" value={project.slug} />
          <InfoRow
            label="생성일"
            value={new Date(project.createdAt).toLocaleDateString("ko-KR", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          />
          <InfoRow
            label="Push 상태"
            value={project.pushed ? "Push 완료" : "로컬에만 저장됨"}
          />
          {project.repos.scenarios?.url && (
            <InfoRow label="Scenarios Repo" value={project.repos.scenarios.url} isLink />
          )}
          {project.repos.dev?.url && (
            <InfoRow label="Dev Repo" value={project.repos.dev.url} isLink />
          )}
          {project.repos.demo?.url && (
            <InfoRow label="Demo Repo" value={project.repos.demo.url} isLink />
          )}
        </div>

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
            onClick={handleSave}
            disabled={saving}
            className="bg-blue-600 text-white px-6 py-2.5 rounded-lg hover:bg-blue-700 transition disabled:opacity-40 flex items-center gap-2 font-medium"
          >
            {saving && (
              <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
            )}
            저장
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

/* ─────────────── Info Row Helper ─────────────── */

function InfoRow({
  label,
  value,
  isLink,
}: {
  label: string;
  value: string;
  isLink?: boolean;
}) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-gray-500">{label}</span>
      {isLink && value ? (
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 hover:underline truncate max-w-[250px]"
        >
          {value}
        </a>
      ) : (
        <span className="text-gray-700 font-medium">{value}</span>
      )}
    </div>
  );
}
