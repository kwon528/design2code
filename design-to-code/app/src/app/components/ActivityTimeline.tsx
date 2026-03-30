"use client";

import { useState, useEffect } from "react";
import type { ActivityLog } from "@/lib/activity";

const ACTION_CONFIG: Record<string, { icon: string; color: string }> = {
  created: { icon: "\uD83D\uDCC1", color: "bg-blue-100 text-blue-600 border-blue-200" },
  pushed: { icon: "\uD83D\uDE80", color: "bg-green-100 text-green-600 border-green-200" },
  scenario_generated: { icon: "\uD83D\uDCDD", color: "bg-blue-100 text-blue-600 border-blue-200" },
  bpmn_generated: { icon: "\uD83D\uDD00", color: "bg-purple-100 text-purple-600 border-purple-200" },
  code_pr: { icon: "\uD83D\uDCBB", color: "bg-green-100 text-green-600 border-green-200" },
  status_changed: { icon: "\uD83D\uDD04", color: "bg-gray-100 text-gray-500 border-gray-200" },
  deleted: { icon: "\uD83D\uDDD1\uFE0F", color: "bg-red-100 text-red-600 border-red-200" },
};

function relativeTime(timestamp: string): string {
  const now = Date.now();
  const then = new Date(timestamp).getTime();
  const diff = now - then;

  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "방금";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}일 전`;
  const months = Math.floor(days / 30);
  return `${months}개월 전`;
}

interface ActivityTimelineProps {
  limit?: number;
  projectId?: string;
}

export default function ActivityTimeline({
  limit = 10,
  projectId,
}: ActivityTimelineProps) {
  const [activities, setActivities] = useState<ActivityLog[]>([]);

  useEffect(() => {
    import("@/lib/activity").then(({ getActivities, getProjectActivities }) => {
      const logs = projectId
        ? getProjectActivities(projectId)
        : getActivities(limit);
      setActivities(projectId ? logs.slice(0, limit) : logs);
    });
  }, [limit, projectId]);

  if (activities.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">최근 활동</h3>
        <div className="text-center py-8">
          <div className="text-3xl mb-2">📭</div>
          <p className="text-sm text-gray-400">활동 없음</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">최근 활동</h3>
      <div className="relative">
        {/* 수직선 */}
        <div className="absolute left-[15px] top-2 bottom-2 w-px bg-gray-200" />

        <div className="space-y-4">
          {activities.map((activity) => {
            const config =
              ACTION_CONFIG[activity.action] || ACTION_CONFIG.status_changed;
            return (
              <div key={activity.id} className="relative flex items-start gap-3 pl-0">
                {/* 원형 아이콘 */}
                <div
                  className={`relative z-10 flex-shrink-0 w-[31px] h-[31px] rounded-full border flex items-center justify-center text-sm ${config.color}`}
                >
                  {config.icon}
                </div>

                {/* 내용 */}
                <div className="flex-1 min-w-0 pt-0.5">
                  <p className="text-sm text-gray-900">
                    <span className="font-medium">{activity.projectName}</span>
                    <span className="text-gray-500 mx-1.5">—</span>
                    <span className="text-gray-600">{activity.description}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {relativeTime(activity.timestamp)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
