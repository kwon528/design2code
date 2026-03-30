"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import type { Project } from "@/lib/projects";
import { saveProject } from "@/lib/projects";
import { BpmnViewer, BpmnFileList } from "./BpmnViewer";
import type { ApprovalInfo } from "@/lib/figma";
import { FigmaMcpBridge, getBridgeState, type BridgeStatus } from "@/lib/figma-mcp-bridge";

interface DesignViewProps {
  project: Project;
  onProjectUpdate?: () => void;
}

export default function DesignView({ project, onProjectUpdate }: DesignViewProps) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState<"scenarios" | "bpmn">("scenarios");
  const [selectedBpmnFile, setSelectedBpmnFile] = useState<string | undefined>();
  const [selectedBpmnName, setSelectedBpmnName] = useState<string>("");
  const [figmaKeyInput, setFigmaKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [currentProject, setCurrentProject] = useState(project);
  const [approvalInfo, setApprovalInfo] = useState<ApprovalInfo | null>(null);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  // Figma auto-creation states
  const [figmaCreating, setFigmaCreating] = useState(false);
  const [figmaCreateOutput, setFigmaCreateOutput] = useState("");
  const [figmaCreateError, setFigmaCreateError] = useState<string | null>(null);
  const figmaCreateOutputRef = useRef<HTMLPreElement>(null);

  // Figma preview mode: "iframe" (public) or "image" (private, PAT)
  const [previewMode, setPreviewMode] = useState<"iframe" | "image" | "loading">("loading");
  const [previewImages, setPreviewImages] = useState<string[]>([]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);

  // AI Design modification states
  const [showFigmaKeyChange, setShowFigmaKeyChange] = useState(false);
  const [newFigmaKey, setNewFigmaKey] = useState("");
  const [aiInput, setAiInput] = useState("");
  const [iframeKey, setIframeKey] = useState(0);

  // Figma MCP Bridge states — 모듈 레벨에서 복원 (탭 전환 시 유지)
  const scenariosDir = `${project.path}/${project.slug}-scenarios`;
  const savedState = getBridgeState(scenariosDir);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>(savedState.status);
  const [bridgeMessage, setBridgeMessage] = useState<string>(savedState.message);
  const bridgeRef = useRef<FigmaMcpBridge | null>(null);

  const AI_PRESETS = [
    "화면 상태 추가 (loading/error/empty)",
    "Design System 업데이트",
    "프로토타입 연결",
  ];

  const getBridge = useCallback(() => {
    const scenariosDir = `${currentProject.path}/${currentProject.slug}-scenarios`;
    if (!bridgeRef.current || bridgeRef.current !== bridgeRef.current) {
      const bridge = new FigmaMcpBridge(scenariosDir);
      bridge.onStatusChange = (status, message) => {
        setBridgeStatus(status);
        setBridgeMessage(message || "");
      };
      bridgeRef.current = bridge;
    }
    return bridgeRef.current;
  }, [currentProject.path, currentProject.slug]);

  const handleAiDesignRequest = useCallback(async (userInput: string) => {
    if (!userInput.trim() || !currentProject.figmaFileKey) return;
    const bridge = getBridge();
    try {
      const result = await bridge.modifyDesign({
        figmaFileKey: currentProject.figmaFileKey,
        request: userInput,
      });
      if (result.status === "success") {
        setIframeKey((k) => k + 1);
      }
    } catch {
      // 에러는 bridge.onStatusChange에서 처리됨
    }
  }, [currentProject, getBridge]);

  const handleFocusTerminal = useCallback(async () => {
    const bridge = getBridge();
    await bridge.focusTerminal();
  }, [getBridge]);

  // 역방향 PR 메시지
  const [showReversePRInput, setShowReversePRInput] = useState(false);
  const [reversePRMessage, setReversePRMessage] = useState("");

  const handleDesignReversePR = useCallback(async (message?: string) => {
    if (!currentProject.figmaFileKey) return;
    setShowReversePRInput(false);
    const bridge = getBridge();
    try {
      await bridge.designReversePR({
        figmaFileKey: currentProject.figmaFileKey,
        message: message || reversePRMessage || undefined,
      });
      setReversePRMessage("");
    } catch {
      // 에러는 bridge.onStatusChange에서 처리
    }
  }, [currentProject, getBridge]);

  const handleFigmaCreate = useCallback(async () => {
    setFigmaCreating(true);
    setFigmaCreateOutput("");
    setFigmaCreateError(null);
    try {
      const bridge = getBridge();
      const result = await bridge.createFile({
        projectName: currentProject.name,
      });

      if (result.status === "success" && result.data?.fileKey) {
        const fileKey = String(result.data.fileKey);
        const updated = { ...currentProject, figmaFileKey: fileKey };
        saveProject(updated);
        setCurrentProject(updated);
        setFigmaCreateOutput("");
        onProjectUpdate?.();
      } else if (result.status === "error") {
        setFigmaCreateError(
          result.error || "Figma 파일 생성 실패. 아래에서 File Key를 직접 입력해주세요."
        );
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Figma 파일 생성 실패";
      setFigmaCreateError(msg);
    } finally {
      setFigmaCreating(false);
    }
  }, [currentProject, getBridge, onProjectUpdate]);

  // Sync when project prop changes
  useEffect(() => {
    setCurrentProject(project);
  }, [project]);

  // Figma 프리뷰 모드 결정: PAT 있으면 API 이미지, 없으면 iframe
  useEffect(() => {
    if (!currentProject.figmaFileKey) return;
    const token = getFigmaToken();

    console.log("[FigmaPreview] fileKey:", currentProject.figmaFileKey);
    console.log("[FigmaPreview] token:", token ? token.substring(0, 10) + "..." : "없음");

    if (!token) {
      console.log("[FigmaPreview] → 토큰 없음, iframe 모드");
      setPreviewMode("iframe");
      return;
    }

    // PAT 있으면 API 이미지 로드 시도
    setPreviewMode("loading");
    setPreviewError(null);
    console.log("[FigmaPreview] → API 이미지 로드 시도...");
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        console.log("[FigmaPreview] invoke figma_get_images...");
        const body = await invoke<string>("figma_get_images", {
          token,
          fileKey: currentProject.figmaFileKey,
        });
        console.log("[FigmaPreview] 응답:", body.substring(0, 200));
        const data = JSON.parse(body);
        const images = Object.values(data.images || {}).filter((url): url is string => typeof url === "string" && url.length > 0);
        console.log("[FigmaPreview] 이미지 수:", images.length);
        if (images.length > 0) {
          setPreviewImages(images);
          setSelectedImageIdx(0);
          setPreviewMode("image");
        } else {
          console.log("[FigmaPreview] → 이미지 없음 (빈 파일), 빈 상태 표시");
          setPreviewImages([]);
          setPreviewMode("image"); // 빈 파일도 image 모드 (로그인 화면 방지)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[FigmaPreview] 에러:", msg);
        setPreviewError(`API 이미지 로드 실패: ${msg}`);
        setPreviewMode("iframe");
      }
    })();
  }, [currentProject.figmaFileKey, iframeKey]);

  const handleSaveFigmaKey = () => {
    if (!figmaKeyInput.trim()) return;
    setSavingKey(true);
    try {
      const updated = { ...currentProject, figmaFileKey: figmaKeyInput.trim() };
      saveProject(updated);
      setCurrentProject(updated);
      setFigmaKeyInput("");
    } finally {
      setSavingKey(false);
    }
  };

  const getFigmaToken = (): string | null => {
    try {
      const authData = JSON.parse(localStorage.getItem("dtc-auth") || "{}");
      return authData.connections?.figma?.token || null;
    } catch {
      return null;
    }
  };



  // 마운트 시 저장된 승인 정보 복원
  useEffect(() => {
    if (!currentProject.id) return;
    try {
      const saved = localStorage.getItem(`dtc-approval-${currentProject.id}`);
      if (saved) {
        setApprovalInfo(JSON.parse(saved));
      }
    } catch {}
  }, [currentProject.id]);

  const handleCheckApproval = async () => {
    const token = getFigmaToken();
    if (!token || !currentProject.figmaFileKey) return;

    setApprovalLoading(true);
    setApprovalError(null);
    try {
      const { checkFigmaApproval } = await import("@/lib/figma");
      const info = await checkFigmaApproval(token, currentProject.figmaFileKey);
      setApprovalInfo(info);

      // 승인 정보 localStorage에 저장 (탭 전환 + 앱 재시작 시 유지)
      localStorage.setItem(`dtc-approval-${currentProject.id}`, JSON.stringify(info));

      // 승인되면 프로젝트 status 업데이트
      if (info.approved && currentProject.status !== "dev-started" && currentProject.status !== "completed") {
        const updated = { ...currentProject, status: "figma-linked" as const };
        saveProject(updated);
        setCurrentProject(updated);
        onProjectUpdate?.();
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "승인 확인 실패";
      setApprovalError(msg);
    } finally {
      setApprovalLoading(false);
    }
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Left panel: Scenario/BPMN reference */}
      <div className="w-[360px] min-w-[280px] border-r border-gray-200 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">참조 자료</h3>
            <p className="text-xs text-gray-400 mt-0.5">시나리오 / BPMN</p>
          </div>
          <button
            onClick={() => setRefreshKey((k) => k + 1)}
            className="text-xs bg-blue-50 text-blue-600 px-2.5 py-1.5 rounded-md hover:bg-blue-100 transition"
            title="새로고침"
          >
            새로고침
          </button>
        </div>

        {/* Tab selector */}
        <div className="flex border-b border-gray-200 bg-white">
          <button
            onClick={() => setActiveTab("scenarios")}
            className={`flex-1 text-xs py-2 font-medium transition ${
              activeTab === "scenarios"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            시나리오
          </button>
          <button
            onClick={() => setActiveTab("bpmn")}
            className={`flex-1 text-xs py-2 font-medium transition ${
              activeTab === "bpmn"
                ? "text-blue-600 border-b-2 border-blue-600"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            BPMN
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {activeTab === "scenarios" ? (
            <ScenarioList key={`scenarios-${refreshKey}`} project={currentProject} />
          ) : (
            <div className="flex flex-col h-full">
              <BpmnFileList
                key={`bpmn-${refreshKey}`}
                projectPath={currentProject.path}
                slug={currentProject.slug}
                onSelect={(filePath, fileName) => {
                  setSelectedBpmnFile(filePath);
                  setSelectedBpmnName(fileName);
                }}
                selectedFile={selectedBpmnFile}
              />
              {selectedBpmnFile && (
                <div className="flex-1 min-h-[300px] border-t border-gray-200">
                  <div className="px-3 py-2 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                    <span className="text-xs font-medium text-gray-500">{selectedBpmnName}</span>
                  </div>
                  <div style={{ height: "calc(100% - 33px)" }}>
                    <BpmnViewer filePath={selectedBpmnFile} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right panel: Figma preview */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Figma 프리뷰</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {currentProject.figmaFileKey
                ? `File: ${currentProject.figmaFileKey}`
                : "Figma 미연결"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {currentProject.figmaFileKey && (
              <>
                <button
                  onClick={() => setShowFigmaKeyChange(!showFigmaKeyChange)}
                  className="text-xs text-gray-400 hover:text-gray-600 transition"
                >
                  {showFigmaKeyChange ? "취소" : "변경"}
                </button>
                <a
                  href={`https://www.figma.com/design/${currentProject.figmaFileKey}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs bg-purple-50 text-purple-600 px-2.5 py-1.5 rounded-md hover:bg-purple-100 transition"
                >
                  Figma에서 열기
                </a>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-hidden">
          {/* File Key 변경 패널 */}
          {showFigmaKeyChange && currentProject.figmaFileKey && (
            <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 flex items-center gap-2">
              <input
                type="text"
                value={newFigmaKey}
                onChange={(e) => setNewFigmaKey(e.target.value)}
                placeholder="새 File Key 또는 Figma URL 붙여넣기"
                className="flex-1 text-xs border border-gray-300 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-purple-400"
              />
              <button
                onClick={() => {
                  let key = newFigmaKey.trim();
                  // URL에서 file_key 자동 추출
                  const urlMatch = key.match(/figma\.com\/(?:design|file)\/([a-zA-Z0-9_-]+)/);
                  if (urlMatch) key = urlMatch[1];
                  if (!key) return;
                  const updated = { ...currentProject, figmaFileKey: key };
                  saveProject(updated);
                  setCurrentProject(updated);
                  setNewFigmaKey("");
                  setShowFigmaKeyChange(false);
                  setIframeKey((k) => k + 1);
                  onProjectUpdate?.();
                }}
                disabled={!newFigmaKey.trim()}
                className="text-xs bg-purple-600 text-white px-3 py-1.5 rounded hover:bg-purple-700 transition disabled:opacity-50"
              >
                적용
              </button>
              <button
                onClick={() => {
                  const updated = { ...currentProject, figmaFileKey: undefined };
                  saveProject(updated);
                  setCurrentProject(updated);
                  setShowFigmaKeyChange(false);
                  onProjectUpdate?.();
                }}
                className="text-xs text-red-500 hover:text-red-700 transition"
              >
                연결 해제
              </button>
            </div>
          )}

          {currentProject.figmaFileKey ? (
            <div className="flex flex-col h-full">
              {/* Figma preview: hybrid (API image / iframe) */}
              <div className="flex-1 min-h-0 relative">
                {previewMode === "loading" && (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <span className="animate-spin inline-block w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full" />
                      <p className="text-xs text-gray-400 mt-2">Figma 프리뷰 로딩 중...</p>
                    </div>
                  </div>
                )}

                {previewMode === "iframe" && (
                  <iframe
                    key={iframeKey}
                    src={`https://www.figma.com/embed?embed_host=share&url=https://www.figma.com/design/${currentProject.figmaFileKey}`}
                    style={{ width: "100%", height: "100%", border: "none" }}
                    allowFullScreen
                  />
                )}

                {previewMode === "image" && previewImages.length === 0 && (
                  <div className="flex items-center justify-center h-full bg-gray-50">
                    <div className="text-center p-6">
                      <div className="text-4xl mb-3">🎨</div>
                      <p className="text-sm font-medium text-gray-600 mb-1">Figma 파일이 비어있습니다</p>
                      <p className="text-xs text-gray-400 mb-3">아래 AI 디자인 수정에서 디자인을 생성해보세요</p>
                      <a
                        href={`https://www.figma.com/design/${currentProject.figmaFileKey}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-purple-600 hover:text-purple-800 transition"
                      >
                        Figma에서 직접 열기
                      </a>
                    </div>
                  </div>
                )}

                {previewMode === "image" && previewImages.length > 0 && (
                  <div className="flex flex-col h-full">
                    {/* 페이지 탭 (여러 페이지인 경우) */}
                    {previewImages.length > 1 && (
                      <div className="flex gap-1 px-3 py-1.5 bg-gray-50 border-b border-gray-200 flex-shrink-0">
                        {previewImages.map((_, idx) => (
                          <button
                            key={idx}
                            onClick={() => setSelectedImageIdx(idx)}
                            className={`text-[11px] px-2 py-1 rounded transition ${
                              selectedImageIdx === idx
                                ? "bg-purple-600 text-white"
                                : "bg-gray-200 text-gray-600 hover:bg-gray-300"
                            }`}
                          >
                            Page {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                    {/* 이미지 */}
                    <div className="flex-1 overflow-auto bg-gray-100 flex items-start justify-center p-4">
                      <img
                        src={previewImages[selectedImageIdx]}
                        alt="Figma design preview"
                        className="max-w-full shadow-lg rounded"
                        style={{ maxHeight: "100%" }}
                      />
                    </div>
                    {/* 모드 전환 */}
                    <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50 border-t border-gray-200 flex-shrink-0">
                      <span className="text-[11px] text-gray-400">API 이미지 프리뷰 (비공개 파일)</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setIframeKey((k) => k + 1)}
                          className="text-[11px] text-purple-600 hover:text-purple-800 transition"
                        >
                          새로고침
                        </button>
                        <button
                          onClick={() => setPreviewMode("iframe")}
                          className="text-[11px] text-gray-500 hover:text-gray-700 transition"
                        >
                          iframe으로 전환
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {previewError && (
                  <div className="absolute bottom-2 left-2 right-2 bg-red-50 border border-red-200 rounded p-2 text-xs text-red-600">
                    {previewError}
                  </div>
                )}
              </div>

              {/* Figma approval status */}
              <div className="px-4 py-2 border-t border-gray-100 bg-gray-50">
                {(() => {
                  const token = getFigmaToken();
                  if (!token) {
                    return (
                      <p className="text-xs text-gray-400">
                        Figma 토큰을 연결하면 승인 상태를 확인할 수 있습니다
                      </p>
                    );
                  }

                  return (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                      <button
                        onClick={() => setShowReversePRInput(!showReversePRInput)}
                        disabled={bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                        className="text-xs bg-orange-50 text-orange-600 px-2.5 py-1.5 rounded-md hover:bg-orange-100 transition disabled:opacity-50"
                      >
                        역방향 PR
                      </button>
                      <button
                        onClick={handleCheckApproval}
                        disabled={approvalLoading}
                        className="text-xs bg-purple-50 text-purple-600 px-2.5 py-1.5 rounded-md hover:bg-purple-100 transition disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {approvalLoading && (
                          <span className="animate-spin w-3 h-3 border-2 border-purple-600 border-t-transparent rounded-full" />
                        )}
                        승인 확인
                      </button>

                      {approvalError && (
                        <span className="text-xs text-red-500">{approvalError}</span>
                      )}

                      {approvalInfo && !approvalError && (
                        approvalInfo.approved ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-700 border border-green-200 px-2 py-1 rounded-full">
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                            </svg>
                            v{approvalInfo.version} 승인됨 by {approvalInfo.approvedBy}
                            {approvalInfo.approvedAt && (
                              <span className="text-green-500">
                                ({new Date(approvalInfo.approvedAt).toLocaleDateString("ko-KR")})
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-xs text-gray-400 bg-gray-100 px-2 py-1 rounded-full">
                            승인 대기 중
                          </span>
                        )
                      )}
                      </div>
                      <p className="text-[11px] text-gray-400">
                        Figma에서 버전 저장 시 제목에 버전 번호 포함 (예: <span className="font-mono bg-gray-100 px-1 rounded">v1.0 - auth 화면</span>)
                      </p>

                      {/* 역방향 PR 메시지 입력 */}
                      {showReversePRInput && (
                        <div className="flex items-center gap-2 mt-1">
                          <input
                            type="text"
                            value={reversePRMessage}
                            onChange={(e) => setReversePRMessage(e.target.value)}
                            placeholder="예: 회원가입 화면에 전화번호/소속 필드 추가"
                            className="flex-1 text-xs px-2.5 py-1.5 border border-gray-300 rounded-md focus:outline-none focus:ring-1 focus:ring-orange-400"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleDesignReversePR();
                            }}
                            disabled={bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                          />
                          <button
                            onClick={() => handleDesignReversePR()}
                            disabled={bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                            className="text-xs bg-orange-600 text-white px-3 py-1.5 rounded-md hover:bg-orange-700 transition disabled:opacity-50 whitespace-nowrap"
                          >
                            PR 생성
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* AI Design Modification Section */}
              {currentProject.figmaFileKey && (
                <div className="border-t border-gray-200 bg-white">
                  <div className="px-4 py-3">
                    <h4 className="text-xs font-semibold text-gray-700 mb-2">AI 디자인 수정</h4>

                    {/* Bridge status */}
                    {bridgeStatus !== "idle" && bridgeStatus !== "success" && (
                      <div className={`mb-2 p-2.5 rounded-md text-xs flex items-center gap-2 ${
                        bridgeStatus === "error"
                          ? "bg-red-50 text-red-700 border border-red-200"
                          : "bg-blue-50 text-blue-700 border border-blue-200"
                      }`}>
                        {(bridgeStatus === "preparing" || bridgeStatus === "waiting" || bridgeStatus === "terminal_open") && (
                          <span className="animate-spin w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full flex-shrink-0" />
                        )}
                        <span className="flex-1">
                          {bridgeStatus === "preparing" && (bridgeMessage || "자료 준비 중...")}
                          {bridgeStatus === "terminal_open" && "터미널에서 Claude가 Figma 작업을 실행하고 있습니다"}
                          {bridgeStatus === "waiting" && "결과 대기 중..."}
                          {bridgeStatus === "error" && (bridgeMessage || "오류가 발생했습니다")}
                        </span>
                        {(bridgeStatus === "terminal_open" || bridgeStatus === "waiting") && (
                          <button
                            onClick={handleFocusTerminal}
                            className="text-[11px] bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700 transition flex-shrink-0"
                          >
                            터미널 열기
                          </button>
                        )}
                        {(bridgeStatus === "error") && (
                          <button
                            onClick={() => { setBridgeStatus("idle"); setBridgeMessage(""); }}
                            className="text-[11px] text-red-600 hover:text-red-800 transition flex-shrink-0"
                          >
                            닫기
                          </button>
                        )}
                      </div>
                    )}

                    {/* Preset buttons */}
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {AI_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          onClick={() => {
                            if (bridgeStatus === "idle" || bridgeStatus === "success" || bridgeStatus === "error") {
                              setAiInput(preset);
                              handleAiDesignRequest(preset);
                            }
                          }}
                          disabled={bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                          className="text-[11px] bg-purple-50 text-purple-600 px-2 py-1 rounded-md hover:bg-purple-100 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    {/* Input + button */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={aiInput}
                        onChange={(e) => setAiInput(e.target.value)}
                        placeholder="예: 로그인 화면에 소셜 로그인 버튼 추가해줘"
                        className="flex-1 text-xs px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && bridgeStatus !== "preparing" && bridgeStatus !== "terminal_open" && bridgeStatus !== "waiting") {
                            handleAiDesignRequest(aiInput);
                          }
                        }}
                        disabled={bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                      />
                      <button
                        onClick={() => handleAiDesignRequest(aiInput)}
                        disabled={!aiInput.trim() || bridgeStatus === "preparing" || bridgeStatus === "terminal_open" || bridgeStatus === "waiting"}
                        className="text-xs bg-purple-600 text-white px-3 py-2 rounded-md hover:bg-purple-700 transition disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        수정 요청
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-6">
              <div className="bg-gray-50 rounded-lg border border-gray-200 p-8 text-center max-w-md w-full">
                <div className="text-4xl mb-4">🎨</div>
                <p className="text-sm font-medium text-gray-700 mb-2">
                  Figma 파일이 연결되지 않았습니다
                </p>
                <p className="text-xs text-gray-400 mb-6">
                  Claude Code에서 Figma MCP로 파일을 생성하거나, 아래에서 File Key를 입력하세요
                </p>

                {/* Figma auto-creation */}
                {currentProject.type !== "backend-only" && (
                  <div className="mb-5">
                    <button
                      onClick={handleFigmaCreate}
                      disabled={figmaCreating}
                      className="w-full text-sm bg-purple-600 text-white px-4 py-2.5 rounded-md hover:bg-purple-700 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {figmaCreating ? (
                        <>
                          <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                          터미널에서 생성 중...
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C8.5 2 5.5 5 5.5 8.5c0 2.1 1 3.9 2.5 5.1V15c0 .6.4 1 1 1h6c.6 0 1-.4 1-1v-1.4c1.5-1.2 2.5-3 2.5-5.1C18.5 5 15.5 2 12 2zM9.5 18c0 .3.2.5.5.5h4c.3 0 .5-.2.5-.5v-.5h-5v.5zM10 20c0 .6.4 1 1 1h2c.6 0 1-.4 1-1v-.5h-4v.5z"/>
                          </svg>
                          Figma 파일 자동 생성
                        </>
                      )}
                    </button>

                    {/* Bridge status for creation */}
                    {figmaCreating && (bridgeStatus === "terminal_open" || bridgeStatus === "waiting") && (
                      <div className="mt-2 p-2.5 bg-blue-50 border border-blue-200 rounded-md text-xs text-blue-700 flex items-center gap-2">
                        <span className="animate-spin w-3 h-3 border-2 border-blue-600 border-t-transparent rounded-full flex-shrink-0" />
                        <span className="flex-1">터미널에서 Claude가 Figma 파일을 생성하고 있습니다</span>
                        <button
                          onClick={handleFocusTerminal}
                          className="text-[11px] bg-blue-600 text-white px-2 py-1 rounded hover:bg-blue-700 transition flex-shrink-0"
                        >
                          터미널 열기
                        </button>
                      </div>
                    )}

                    {/* Status output */}
                    {figmaCreateOutput && (
                      <pre
                        ref={figmaCreateOutputRef}
                        className="mt-3 bg-gray-900 text-green-400 text-[11px] leading-relaxed p-3 rounded-md max-h-40 overflow-y-auto whitespace-pre-wrap font-mono text-left"
                      >
                        {figmaCreateOutput}
                      </pre>
                    )}

                    {/* Error message */}
                    {figmaCreateError && (
                      <p className="mt-2 text-xs text-red-500 whitespace-pre-wrap">{figmaCreateError}</p>
                    )}
                  </div>
                )}

                {/* Divider */}
                {currentProject.type !== "backend-only" && (
                  <div className="flex items-center gap-3 mb-5">
                    <div className="flex-1 border-t border-gray-200" />
                    <span className="text-xs text-gray-400">또는</span>
                    <div className="flex-1 border-t border-gray-200" />
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={figmaKeyInput}
                    onChange={(e) => setFigmaKeyInput(e.target.value)}
                    placeholder="Figma File Key (예: txp1bQOBbgk0iJ1gejokDO)"
                    className="flex-1 text-sm px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSaveFigmaKey();
                    }}
                  />
                  <button
                    onClick={handleSaveFigmaKey}
                    disabled={!figmaKeyInput.trim() || savingKey}
                    className="text-sm bg-purple-600 text-white px-4 py-2 rounded-md hover:bg-purple-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {savingKey ? "저장 중..." : "저장"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── ScenarioList (inline) ─────────────────────────────────────

function ScenarioList({ project }: { project: Project }) {
  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [content, setContent] = useState<string>("");

  useEffect(() => {
    const loadFiles = async () => {
      try {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const scenariosPath = `${project.path}/${project.slug}-scenarios/scenarios`;
        const result = await Command.create("bash", [
          "-c",
          `ls '${scenariosPath.replace(/'/g, "'\\''")}'/*.md 2>/dev/null | xargs -I{} basename {}`,
        ]).execute();
        const list = result.stdout.trim().split("\n").filter(Boolean);
        setFiles(list);
      } catch {
        setFiles([]);
      } finally {
        setLoading(false);
      }
    };
    loadFiles();
  }, [project.path, project.slug]);

  const loadContent = async (fileName: string) => {
    setSelectedFile(fileName);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const filePath = `${project.path}/${project.slug}-scenarios/scenarios/${fileName}`;
      const result = await Command.create("bash", [
        "-c",
        `cat '${filePath.replace(/'/g, "'\\''")}'`,
      ]).execute();
      setContent(result.stdout);
    } catch {
      setContent("파일을 읽을 수 없습니다.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="p-4">
        <div className="bg-gray-50 rounded-lg border border-gray-200 p-6 text-center">
          <div className="text-3xl mb-3">📋</div>
          <p className="text-sm text-gray-500 mb-2">시나리오 파일이 없습니다</p>
          <p className="text-xs text-gray-400">
            기획 탭에서 시나리오를 생성하세요
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-2">
      <div className="space-y-1">
        {files.map((file) => (
          <button
            key={file}
            onClick={() => loadContent(file)}
            className={`w-full text-left px-3 py-2 rounded-md text-sm transition ${
              selectedFile === file
                ? "bg-blue-50 text-blue-700 font-medium"
                : "text-gray-700 hover:bg-gray-100"
            }`}
          >
            {file}
          </button>
        ))}
      </div>

      {selectedFile && (
        <div className="mt-3 border-t border-gray-200 pt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500">{selectedFile}</span>
            <button
              onClick={async () => {
                try {
                  const { Command } = await import("@tauri-apps/plugin-shell");
                  const filePath = `${project.path}/${project.slug}-scenarios/scenarios/${selectedFile}`;
                  await Command.create("open", [filePath]).execute();
                } catch {}
              }}
              className="text-xs text-blue-600 hover:underline"
            >
              에디터로 열기
            </button>
          </div>
          <pre className="bg-gray-50 rounded-lg border border-gray-200 p-3 text-xs text-gray-700 max-h-64 overflow-y-auto whitespace-pre-wrap">
            {content}
          </pre>
        </div>
      )}
    </div>
  );
}
