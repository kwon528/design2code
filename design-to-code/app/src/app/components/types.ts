export type TabId = "planning" | "design" | "dev" | "dashboard" | "settings";

export type ConnectionStatus = "connected" | "disconnected" | "loading" | "error";

export interface Connection {
  github: { status: ConnectionStatus; user?: string; error?: string };
  figma: { status: ConnectionStatus; user?: string; error?: string; token?: string };
}

export const DEFAULT_CONNECTIONS: Connection = {
  github: { status: "disconnected" },
  figma: { status: "disconnected" },
};
