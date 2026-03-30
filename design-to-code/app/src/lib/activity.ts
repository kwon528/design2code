export interface ActivityLog {
  id: string;
  projectId: string;
  projectName: string;
  action: string;
  description: string;
  timestamp: string;
}

const STORAGE_KEY = "dtc-activity";
const MAX_LOGS = 100;

export function addActivity(
  log: Omit<ActivityLog, "id" | "timestamp">
): void {
  if (typeof window === "undefined") return;
  const logs = getActivities();
  const entry: ActivityLog = {
    ...log,
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
  };
  logs.unshift(entry);
  if (logs.length > MAX_LOGS) {
    logs.length = MAX_LOGS;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
}

export function getActivities(limit?: number): ActivityLog[] {
  if (typeof window === "undefined") return [];
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    const logs: ActivityLog[] = data ? JSON.parse(data) : [];
    return limit ? logs.slice(0, limit) : logs;
  } catch {
    return [];
  }
}

export function getProjectActivities(projectId: string): ActivityLog[] {
  return getActivities().filter((l) => l.projectId === projectId);
}
