"use client";

export interface AiSession {
  output: string;
  running: boolean;
  prompt: string;
}

function createDefaultSession(): AiSession {
  return { output: "", running: false, prompt: "" };
}

// 프로젝트 ID → 세션 맵 (모듈 레벨 — 리렌더링 없이 값 보존)
const sessions = new Map<string, AiSession>();

export function getSession(projectId: string): AiSession {
  let session = sessions.get(projectId);
  if (!session) {
    session = createDefaultSession();
    sessions.set(projectId, session);
  }
  return session;
}

export function updateSession(projectId: string, updates: Partial<AiSession>): void {
  const session = getSession(projectId);
  Object.assign(session, updates);
  sessions.set(projectId, session);
}

export function clearSession(projectId: string): void {
  sessions.set(projectId, createDefaultSession());
}
