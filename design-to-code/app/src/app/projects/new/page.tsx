"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type ProjectType = "fullstack" | "frontend-only" | "backend-only";

interface FormData {
  name: string;
  slug: string;
  type: ProjectType;
  description: string;
  githubOwner: string;
  path: string;
}

export default function NewProjectPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormData>({
    name: "",
    slug: "",
    type: "fullstack",
    description: "",
    githubOwner: "",
    path: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const update = (key: keyof FormData, value: string) => {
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
    // Tauri file dialog
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      const selected = await open({ directory: true, multiple: false });
      if (selected) {
        update("path", selected as string);
      }
    } catch {
      // Fallback: manual input
      const path = prompt("프로젝트 폴더 경로를 입력하세요:");
      if (path) update("path", path);
    }
  };

  const [error, setError] = useState("");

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
      router.push("/");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = form.name && form.slug && form.githubOwner;

  return (
    <div className="flex flex-col min-h-screen">
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <Link
            href="/"
            className="text-gray-400 hover:text-gray-600 text-sm"
          >
            ← 대시보드
          </Link>
          <h1 className="text-xl font-bold text-gray-900">새 프로젝트 생성</h1>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-8">
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-6">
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
              {(
                ["fullstack", "frontend-only", "backend-only"] as ProjectType[]
              ).map((t) => (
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
          <Field
            label="GitHub 계정"
            required
            hint="Organization 또는 개인 계정"
          >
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
              <h4 className="text-sm font-medium text-gray-700 mb-2">
                생성될 구조
              </h4>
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
            <Link
              href="/"
              className="px-5 py-2.5 text-gray-500 hover:text-gray-700 text-sm transition"
            >
              취소
            </Link>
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
      </main>
    </div>
  );
}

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
