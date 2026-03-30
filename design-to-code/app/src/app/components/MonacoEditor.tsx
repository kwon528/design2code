"use client";

import { useState, useEffect, useRef, useCallback } from "react";

interface MonacoEditorProps {
  filePath: string;
  language?: string;
  onSave?: () => void;
}

export default function MonacoEditor({ filePath, language = "markdown", onSave }: MonacoEditorProps) {
  const [content, setContent] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [EditorComponent, setEditorComponent] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editorRef = useRef<any>(null);

  // Dynamically import Monaco Editor (SSR prevention)
  useEffect(() => {
    import("@monaco-editor/react").then((mod) => {
      setEditorComponent(() => mod.default);
    }).catch(() => {
      setError("Monaco Editor를 로드할 수 없습니다.");
    });
  }, []);

  // Load file content via Tauri shell
  useEffect(() => {
    const loadFile = async () => {
      setLoading(true);
      setError(null);
      try {
        const { Command } = await import("@tauri-apps/plugin-shell");
        const result = await Command.create("bash", ["-c", `cat '${filePath}'`]).execute();
        if (result.code !== 0) {
          setError("파일을 읽을 수 없습니다.");
          return;
        }
        setContent(result.stdout);
      } catch {
        setError("파일을 읽을 수 없습니다.");
      } finally {
        setLoading(false);
      }
    };
    loadFile();
  }, [filePath]);

  // Save file via Tauri shell
  const saveFile = useCallback(async () => {
    if (!editorRef.current) return;
    setSaving(true);
    setSaved(false);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const currentContent = editorRef.current.getValue();
      // Write via a temp file for safety (avoid shell escaping issues)
      const tmpPath = `${filePath}.dtc-tmp`;
      // Use printf with base64 to avoid any shell escaping issues
      const encoded = btoa(unescape(encodeURIComponent(currentContent)));
      await Command.create("bash", [
        "-c",
        `echo '${encoded}' | base64 -d > '${tmpPath}' && mv '${tmpPath}' '${filePath}'`,
      ]).execute();
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      onSave?.();
    } catch {
      setError("파일 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  }, [filePath, onSave]);

  // Handle Ctrl+S / Cmd+S
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleEditorMount = useCallback((editor: any, monaco: any) => {
    editorRef.current = editor;
    // Add save keybinding
    editor.addAction({
      id: "save-file",
      label: "Save File",
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
      run: () => {
        saveFile();
      },
    });
  }, [saveFile]);

  if (error && !EditorComponent) {
    return (
      <div className="flex items-center justify-center h-full bg-red-50 rounded-lg border border-red-200 p-4">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (loading || !EditorComponent) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full" />
        <span className="ml-2 text-sm text-gray-500">로딩 중...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full bg-red-50 rounded-lg border border-red-200 p-4">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50 border-b border-gray-200">
        <span className="text-xs text-gray-500 truncate max-w-[70%]">{filePath.split("/").pop()}</span>
        <div className="flex items-center gap-2">
          {saved && <span className="text-xs text-green-600">저장됨</span>}
          {saving && <span className="text-xs text-blue-600">저장 중...</span>}
          <button
            onClick={saveFile}
            disabled={saving}
            className="text-xs bg-blue-600 text-white px-2.5 py-1 rounded hover:bg-blue-700 disabled:opacity-50 transition"
          >
            저장 (⌘S)
          </button>
        </div>
      </div>
      {/* Editor */}
      <div className="flex-1 min-h-0">
        <EditorComponent
          defaultValue={content}
          language={language}
          theme="vs-light"
          onMount={handleEditorMount}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: "on",
            wordWrap: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 8 },
          }}
        />
      </div>
    </div>
  );
}
