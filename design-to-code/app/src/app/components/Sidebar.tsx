"use client";

import { type TabId } from "./types";

interface SidebarProps {
  currentTab: TabId;
  onTabChange: (tab: TabId) => void;
  hasProject: boolean;
}

const MENU_ITEMS: { id: TabId; label: string; icon: string; requiresProject: boolean }[] = [
  { id: "planning", label: "기획", icon: "📋", requiresProject: true },
  { id: "design", label: "디자인", icon: "🎨", requiresProject: true },
  { id: "dev", label: "개발", icon: "💻", requiresProject: true },
  { id: "dashboard", label: "대시보드", icon: "📊", requiresProject: false },
  { id: "settings", label: "설정", icon: "⚙️", requiresProject: false },
];

export default function Sidebar({ currentTab, onTabChange, hasProject }: SidebarProps) {
  return (
    <aside className="w-[200px] min-w-[200px] bg-gray-900 text-white flex flex-col">
      <div className="px-4 py-4 border-b border-gray-800">
        <h1 className="text-sm font-bold tracking-wide text-gray-300 uppercase">
          Design to Code
        </h1>
      </div>

      <nav className="flex-1 py-2">
        {MENU_ITEMS.map((item, i) => {
          const disabled = item.requiresProject && !hasProject;
          const isActive = currentTab === item.id;
          const isSeparator = i === 3; // before 대시보드

          return (
            <div key={item.id}>
              {isSeparator && (
                <div className="mx-3 my-2 border-t border-gray-700" />
              )}
              <button
                onClick={() => !disabled && onTabChange(item.id)}
                disabled={disabled}
                className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-3 transition-colors ${
                  isActive
                    ? "bg-gray-700 text-white font-medium"
                    : disabled
                    ? "text-gray-600 cursor-not-allowed"
                    : "text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                }`}
              >
                <span className="text-base">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            </div>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-gray-800 text-xs text-gray-600">
        Phase 2
      </div>
    </aside>
  );
}
