"use client";

import { useState } from "react";
import type { Connection, ConnectionStatus } from "./types";

interface SettingsViewProps {
  connections: Connection;
  onConnectionsChange: (connections: Connection) => void;
}

export default function SettingsView({ connections, onConnectionsChange }: SettingsViewProps) {
  const [figmaToken, setFigmaToken] = useState("");
  const [showFigmaInput, setShowFigmaInput] = useState(false);
  const [ghScopes, setGhScopes] = useState("");
  const [showGhDetails, setShowGhDetails] = useState(false);
  const [ghActionRunning, setGhActionRunning] = useState(false);
  const [ghActionResult, setGhActionResult] = useState("");

  // GitHub scopes 확인
  const checkGhScopes = async () => {
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const result = await Command.create("bash", ["-c", "gh auth status 2>&1"]).execute();
      const output = result.stdout + result.stderr;
      const scopeMatch = output.match(/Token scopes:\s*'([^']+)'/);
      setGhScopes(scopeMatch ? scopeMatch[1] : "확인 불가");
      const userMatch = output.match(/Logged in to github\.com account (\S+)/);
      if (userMatch) {
        setGhActionResult(`계정: ${userMatch[1]}`);
      }
    } catch {
      setGhScopes("확인 실패");
    }
  };

  // GitHub scope 추가 (workflow 등)
  const addGhScope = async (scope: string) => {
    setGhActionRunning(true);
    setGhActionResult("");
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const result = await Command.create("bash", [
        "-c", `gh auth refresh -s ${scope} 2>&1`,
      ]).execute();
      if ((result.code ?? -1) === 0) {
        setGhActionResult(`${scope} scope 추가 완료`);
        await checkGhScopes();
      } else {
        setGhActionResult(`실패: ${result.stderr || result.stdout}`);
      }
    } catch (e) {
      setGhActionResult(`오류: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setGhActionRunning(false);
    }
  };

  // GitHub 재로그인
  const reloginGitHub = async () => {
    setGhActionRunning(true);
    setGhActionResult("");
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const result = await Command.create("bash", [
        "-c", "gh auth login -w 2>&1",
      ]).execute();
      if ((result.code ?? -1) === 0) {
        setGhActionResult("재로그인 완료");
        // 연결 상태 갱신
        await connectGitHub();
        await checkGhScopes();
      } else {
        setGhActionResult(`실패: ${result.stderr || result.stdout}`);
      }
    } catch (e) {
      setGhActionResult(`오류: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setGhActionRunning(false);
    }
  };

  // GitHub 연결 해제
  const disconnectGitHub = () => {
    onConnectionsChange({
      ...connections,
      github: { status: "disconnected" },
    });
    setGhScopes("");
    setGhActionResult("");
    setShowGhDetails(false);
  };

  const connectGitHub = async () => {
    onConnectionsChange({
      ...connections,
      github: { status: "loading" },
    });

    try {
      const { connectGitHub: doConnect } = await import("@/lib/auth");
      const { user } = await doConnect();
      onConnectionsChange({
        ...connections,
        github: { status: "connected", user: user.login },
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "GitHub 연결 실패";
      onConnectionsChange({
        ...connections,
        github: { status: "error", error: msg },
      });
    }
  };

  const connectFigma = async () => {
    if (!figmaToken.trim()) return;

    onConnectionsChange({
      ...connections,
      figma: { status: "loading" },
    });

    try {
      const { connectFigma: doConnect } = await import("@/lib/auth");
      const { user } = await doConnect(figmaToken.trim());
      onConnectionsChange({
        ...connections,
        figma: { status: "connected", user: user.handle, token: figmaToken.trim() },
      });
      setShowFigmaInput(false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
      onConnectionsChange({
        ...connections,
        figma: { status: "error", error: msg },
      });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-md mx-auto">
        <div className="bg-white rounded-xl border border-gray-200 p-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-2 text-center">서비스 연결</h2>
          <p className="text-gray-500 mb-8 text-center">서비스를 연결하고 프로젝트를 관리하세요</p>

          <div className="space-y-3">
            {/* GitHub */}
            {connections.github.status === "connected" ? (
              <div className="space-y-2">
                <div className="w-full flex items-center gap-3 px-6 py-3 rounded-lg border border-green-200 bg-green-50">
                  <svg className="w-5 h-5 text-green-700" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                  <span className="text-green-700 font-medium flex-1">GitHub</span>
                  <span className="text-green-600 text-sm">{connections.github.user}</span>
                  <button
                    onClick={() => { setShowGhDetails(!showGhDetails); if (!showGhDetails) checkGhScopes(); }}
                    className="text-xs text-green-600 hover:text-green-800"
                  >
                    {showGhDetails ? "접기" : "관리"}
                  </button>
                </div>

                {showGhDetails && (
                  <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
                    {/* Scopes */}
                    <div>
                      <p className="text-xs font-medium text-gray-600 mb-1">현재 권한 (scopes)</p>
                      <p className="text-xs text-gray-500 font-mono bg-white rounded px-2 py-1 border">
                        {ghScopes || "확인 중..."}
                      </p>
                    </div>

                    {/* Scope 추가 버튼 */}
                    <div>
                      <p className="text-xs font-medium text-gray-600 mb-1">권한 추가</p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => addGhScope("workflow")}
                          disabled={ghActionRunning || ghScopes.includes("workflow")}
                          className="text-xs bg-white text-gray-600 px-2.5 py-1 rounded border border-gray-200 hover:bg-gray-100 transition disabled:opacity-40"
                        >
                          {ghScopes.includes("workflow") ? "workflow ✓" : "+ workflow"}
                        </button>
                        <button
                          onClick={() => addGhScope("delete_repo")}
                          disabled={ghActionRunning || ghScopes.includes("delete_repo")}
                          className="text-xs bg-white text-gray-600 px-2.5 py-1 rounded border border-gray-200 hover:bg-gray-100 transition disabled:opacity-40"
                        >
                          {ghScopes.includes("delete_repo") ? "delete_repo ✓" : "+ delete_repo"}
                        </button>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">workflow: GitHub Actions 파일 push에 필요</p>
                    </div>

                    {/* 결과 */}
                    {ghActionResult && (
                      <p className="text-xs text-blue-600 bg-blue-50 rounded px-2 py-1">{ghActionResult}</p>
                    )}

                    {/* 액션 버튼 */}
                    <div className="flex gap-2 pt-2 border-t border-gray-200">
                      <button
                        onClick={reloginGitHub}
                        disabled={ghActionRunning}
                        className="text-xs bg-gray-700 text-white px-3 py-1.5 rounded hover:bg-gray-800 transition disabled:opacity-50"
                      >
                        {ghActionRunning ? "..." : "다른 계정으로 로그인"}
                      </button>
                      <button
                        onClick={disconnectGitHub}
                        className="text-xs text-red-500 hover:text-red-700 px-3 py-1.5 transition"
                      >
                        연결 해제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <ConnectButton
                label="GitHub"
                status={connections.github.status}
                user={connections.github.user}
                error={connections.github.error}
                onClick={connectGitHub}
                icon={
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                }
                hint="gh CLI 인증을 사용합니다"
                variant="dark"
              />
            )}

            {/* Figma */}
            {connections.figma.status === "connected" ? (
              <div className="space-y-2">
                <div className="w-full flex items-center gap-3 px-6 py-3 rounded-lg border border-green-200 bg-green-50">
                  <FigmaIcon />
                  <span className="text-green-700 font-medium flex-1">Figma</span>
                  <span className="text-green-600 text-sm">{connections.figma.user}</span>
                  <button
                    onClick={() => setShowFigmaInput(!showFigmaInput)}
                    className="text-xs text-green-600 hover:text-green-800"
                  >
                    {showFigmaInput ? "접기" : "관리"}
                  </button>
                </div>

                {showFigmaInput && (
                  <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
                    <p className="text-xs font-medium text-gray-600">토큰 변경</p>
                    <input
                      type="password"
                      value={figmaToken}
                      onChange={(e) => setFigmaToken(e.target.value)}
                      placeholder="새 Figma Personal Access Token"
                      className="input"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={connectFigma}
                        disabled={!figmaToken.trim()}
                        className="flex-1 text-xs bg-gray-700 text-white px-3 py-1.5 rounded hover:bg-gray-800 transition disabled:opacity-50"
                      >
                        토큰 변경
                      </button>
                      <button
                        onClick={() => {
                          onConnectionsChange({
                            ...connections,
                            figma: { status: "disconnected" },
                          });
                          setShowFigmaInput(false);
                          setFigmaToken("");
                        }}
                        className="text-xs text-red-500 hover:text-red-700 px-3 py-1.5 transition"
                      >
                        연결 해제
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : !showFigmaInput ? (
              <button
                onClick={() => setShowFigmaInput(true)}
                className="w-full flex items-center justify-center gap-3 bg-white text-gray-700 border border-gray-300 px-6 py-3 rounded-lg hover:bg-gray-50 transition"
              >
                <FigmaIcon />
                Figma 연결하기 (선택)
              </button>
            ) : (
              <div className="border border-gray-300 rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <FigmaIcon />
                  <span className="text-sm font-medium text-gray-700">Figma Personal Access Token</span>
                </div>
                <p className="text-xs text-gray-400">
                  Figma &rarr; Settings &rarr; Security &rarr; Personal access tokens &rarr; Generate new token
                </p>
                <div className="bg-gray-50 rounded-md p-3 text-xs text-gray-500 space-y-1">
                  <p className="font-medium text-gray-600">필요 권한 (토큰 생성 시 모두 선택):</p>
                  <p>- User data: <span className="text-gray-700 font-medium">Read</span> (연결 확인)</p>
                  <p>- File content: <span className="text-gray-700 font-medium">Read</span> (디자인 프리뷰, 이미지 렌더링)</p>
                  <p>- File comments: <span className="text-gray-700 font-medium">Read/Write</span> (/approved 댓글 조회)</p>
                  <p>- File versions: <span className="text-gray-700 font-medium">Read</span> (버전 히스토리 조회)</p>
                  <p className="mt-1.5 pt-1.5 border-t border-gray-200 text-gray-400">
                    이 토큰이 있으면 비공개 파일도 앱에서 바로 프리뷰할 수 있습니다 (Figma &quot;can view&quot; 설정 불필요)
                  </p>
                </div>
                <input
                  type="password"
                  value={figmaToken}
                  onChange={(e) => setFigmaToken(e.target.value)}
                  placeholder="figd_xxxxx..."
                  className="input"
                />
                {connections.figma.error && (
                  <p className="text-xs text-red-500">{connections.figma.error}</p>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={connectFigma}
                    disabled={!figmaToken.trim() || connections.figma.status === "loading"}
                    className="flex-1 bg-gray-900 text-white py-2 rounded-lg text-sm font-medium hover:bg-gray-800 transition disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {connections.figma.status === "loading" && (
                      <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    )}
                    연결
                  </button>
                  <button
                    onClick={() => {
                      setShowFigmaInput(false);
                      onConnectionsChange({
                        ...connections,
                        figma: { status: "disconnected" },
                      });
                    }}
                    className="px-4 py-2 text-gray-400 hover:text-gray-600 text-sm"
                  >
                    취소
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Connection status summary */}
          <div className="mt-6 pt-6 border-t border-gray-100">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-gray-500">GitHub</span>
              <StatusLabel status={connections.github.status} user={connections.github.user} error={connections.github.error} />
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">Figma</span>
              <StatusLabel status={connections.figma.status} user={connections.figma.user} error={connections.figma.error} label="선택" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function FigmaIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
      <path d="M8 24c2.2 0 4-1.8 4-4v-4H8c-2.2 0-4 1.8-4 4s1.8 4 4 4z" fill="#0ACF83" />
      <path d="M4 12c0-2.2 1.8-4 4-4h4v8H8c-2.2 0-4-1.8-4-4z" fill="#A259FF" />
      <path d="M4 4c0-2.2 1.8-4 4-4h4v8H8C5.8 8 4 6.2 4 4z" fill="#F24E1E" />
      <path d="M12 0h4c2.2 0 4 1.8 4 4s-1.8 4-4 4h-4V0z" fill="#FF7262" />
      <path d="M20 12c0 2.2-1.8 4-4 4s-4-1.8-4-4 1.8-4 4-4 4 1.8 4 4z" fill="#1ABCFE" />
    </svg>
  );
}

function ConnectButton({
  label,
  status,
  user,
  error,
  onClick,
  icon,
  hint,
  variant,
}: {
  label: string;
  status: ConnectionStatus;
  user?: string;
  error?: string;
  onClick: () => void;
  icon: React.ReactNode;
  hint?: string;
  variant: "dark" | "light";
}) {
  const isConnected = status === "connected";
  const isLoading = status === "loading";
  const isError = status === "error";

  if (isConnected) {
    return (
      <div className="w-full flex items-center gap-3 px-6 py-3 rounded-lg border border-green-200 bg-green-50">
        {icon}
        <span className="text-green-700 font-medium flex-1">{label}</span>
        <span className="text-green-600 text-sm">{user}</span>
        <svg className="w-5 h-5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>
    );
  }

  const base = variant === "dark"
    ? "bg-gray-900 text-white hover:bg-gray-800"
    : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-50";

  return (
    <div>
      <button
        onClick={onClick}
        disabled={isLoading}
        className={`w-full flex items-center justify-center gap-3 px-6 py-3 rounded-lg transition disabled:opacity-50 ${base}`}
      >
        {isLoading ? (
          <span className="animate-spin w-5 h-5 border-2 border-current border-t-transparent rounded-full" />
        ) : (
          icon
        )}
        {label} 연결하기
      </button>
      {hint && !isError && <p className="text-xs text-gray-400 mt-1 text-center">{hint}</p>}
      {isError && error && <p className="text-xs text-red-500 mt-1 text-center">{error}</p>}
    </div>
  );
}

function StatusLabel({ status, user, error, label }: { status: ConnectionStatus; user?: string; error?: string; label?: string }) {
  if (status === "connected") return <span className="text-green-600 font-medium">{user}</span>;
  if (status === "loading") return <span className="text-yellow-600">연결 중...</span>;
  if (status === "error") return <span className="text-red-500">오류</span>;
  return <span className="text-gray-400">{label ? `미연결 (${label})` : "미연결"}</span>;
}
