"use client";

import type { Project } from "@/lib/projects";

const PIPELINE_STEPS = [
  { key: "created", label: "생성" },
  { key: "scenarios-ready", label: "시나리오" },
  { key: "bpmn-generated", label: "BPMN" },
  { key: "figma-linked", label: "Figma" },
  { key: "dev-started", label: "개발" },
  { key: "completed", label: "완료" },
] as const;

interface BottomBarProps {
  project: Project | null;
}

export default function BottomBar({ project }: BottomBarProps) {
  const currentIdx = project
    ? PIPELINE_STEPS.findIndex((s) => s.key === project.status)
    : -1;

  return (
    <footer className="h-10 min-h-[40px] bg-gray-50 border-t border-gray-200 px-4 flex items-center">
      {project ? (
        <div className="flex items-center gap-1 text-xs w-full">
          <span className="text-gray-500 mr-2 shrink-0">파이프라인:</span>
          {PIPELINE_STEPS.map((step, i) => {
            const isCompleted = i < currentIdx;
            const isCurrent = i === currentIdx;
            return (
              <div key={step.key} className="flex items-center">
                <span
                  className={`inline-flex items-center gap-1 ${
                    isCompleted
                      ? "text-green-600"
                      : isCurrent
                      ? "text-blue-600 font-semibold"
                      : "text-gray-400"
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${
                    isCompleted ? "bg-green-500" : isCurrent ? "bg-blue-500" : "bg-gray-300"
                  }`} />
                  {step.label}
                </span>
                {i < PIPELINE_STEPS.length - 1 && (
                  <span className="mx-1 text-gray-300">&rarr;</span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <span className="text-xs text-gray-400">프로젝트를 선택하면 파이프라인 상태가 표시됩니다</span>
      )}
    </footer>
  );
}
