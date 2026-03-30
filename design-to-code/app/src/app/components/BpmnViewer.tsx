"use client";
import { useEffect, useRef, useState } from "react";

// ─── BpmnViewer ────────────────────────────────────────────────

interface BpmnViewerProps {
  xml?: string;
  filePath?: string;
  onError?: (error: string) => void;
}

export function BpmnViewer({ xml, filePath, onError }: BpmnViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let viewer: any;
    let cancelled = false;

    const initViewer = async () => {
      setError(null);
      setLoading(true);

      // Resolve XML content
      let bpmnXml = xml;

      if (!bpmnXml && filePath) {
        try {
          const { Command } = await import("@tauri-apps/plugin-shell");
          const result = await Command.create("bash", [
            "-c",
            `cat '${filePath.replace(/'/g, "'\\''")}'`,
          ]).execute();
          if (result.code !== 0 || !result.stdout.trim()) {
            const msg = "BPMN 파일을 읽을 수 없습니다.";
            setError(msg);
            onError?.(msg);
            setLoading(false);
            return;
          }
          bpmnXml = result.stdout;
        } catch (e: any) {
          const msg = `파일 읽기 실패: ${e.message || e}`;
          setError(msg);
          onError?.(msg);
          setLoading(false);
          return;
        }
      }

      if (!bpmnXml) {
        setError("BPMN 파일이 없습니다");
        setLoading(false);
        return;
      }

      if (cancelled || !containerRef.current) {
        setLoading(false);
        return;
      }

      try {
        // Dynamic import to avoid SSR issues
        const { default: BpmnJS } = await import("bpmn-js/lib/NavigatedViewer");
        if (cancelled) return;

        viewer = new BpmnJS({ container: containerRef.current });

        const { warnings } = await viewer.importXML(bpmnXml);
        if (cancelled) return;

        // Fit diagram to viewport
        const canvas = viewer.get("canvas");
        canvas.zoom("fit-viewport");

        if (warnings?.length) {
          console.warn("BPMN import warnings:", warnings);
        }
      } catch (e: any) {
        if (!cancelled) {
          const msg = `BPMN 렌더링 실패: ${e.message || e}`;
          setError(msg);
          onError?.(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    initViewer();

    return () => {
      cancelled = true;
      viewer?.destroy();
    };
  }, [xml, filePath]);

  if (error) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#6b7280",
          fontSize: 14,
        }}
      >
        {error}
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      {loading && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#9ca3af",
            fontSize: 14,
            zIndex: 1,
          }}
        >
          로딩 중...
        </div>
      )}
      <div
        ref={containerRef}
        className="bpmn-container"
        style={{ width: "100%", height: "100%" }}
      />
    </div>
  );
}

// ─── BpmnFileList ──────────────────────────────────────────────

interface BpmnFileListProps {
  projectPath: string;
  slug: string;
  onSelect: (filePath: string, fileName: string) => void;
  selectedFile?: string;
}

export function BpmnFileList({
  projectPath,
  slug,
  onSelect,
  selectedFile,
}: BpmnFileListProps) {
  const [files, setFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadFiles = async () => {
      setLoading(true);
      setError(null);

      try {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const bpmnDir = `${projectPath}/${slug}-scenarios/bpmn`;
        const result = await Command.create("bash", [
          "-c",
          `ls '${bpmnDir.replace(/'/g, "'\\''")}'/*.bpmn 2>/dev/null`,
        ]).execute();

        if (cancelled) return;

        if (result.code !== 0 || !result.stdout.trim()) {
          setFiles([]);
        } else {
          setFiles(
            result.stdout
              .trim()
              .split("\n")
              .filter((f) => f.length > 0)
          );
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(`파일 목록 로드 실패: ${e.message || e}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadFiles();
    return () => {
      cancelled = true;
    };
  }, [projectPath, slug]);

  if (loading) {
    return (
      <div style={{ padding: 12, color: "#9ca3af", fontSize: 13 }}>
        파일 목록 로딩 중...
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 12, color: "#ef4444", fontSize: 13 }}>
        {error}
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div style={{ padding: 12, color: "#6b7280", fontSize: 13 }}>
        BPMN 파일이 없습니다. 기획 탭에서 생성하세요.
      </div>
    );
  }

  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {files.map((filePath) => {
        const fileName = filePath.split("/").pop() || filePath;
        const isSelected = filePath === selectedFile;
        return (
          <li key={filePath}>
            <button
              onClick={() => onSelect(filePath, fileName)}
              style={{
                width: "100%",
                textAlign: "left",
                padding: "8px 12px",
                border: "none",
                borderBottom: "1px solid #e5e7eb",
                background: isSelected ? "#eff6ff" : "transparent",
                color: isSelected ? "#2563eb" : "#374151",
                fontWeight: isSelected ? 600 : 400,
                fontSize: 13,
                cursor: "pointer",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => {
                if (!isSelected)
                  (e.currentTarget as HTMLButtonElement).style.background =
                    "#f9fafb";
              }}
              onMouseLeave={(e) => {
                if (!isSelected)
                  (e.currentTarget as HTMLButtonElement).style.background =
                    "transparent";
              }}
            >
              {fileName}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
