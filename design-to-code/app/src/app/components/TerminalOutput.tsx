"use client";

import { useRef, useEffect, useState, useCallback } from "react";

interface TerminalOutputProps {
  output: string;
  className?: string;
}

export default function TerminalOutput({ output, className }: TerminalOutputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<unknown>(null);
  const fitAddonRef = useRef<unknown>(null);
  const prevOutputRef = useRef("");
  const [xtermLoaded, setXtermLoaded] = useState<boolean | null>(null); // null = loading

  // Attempt to load xterm.js dynamically
  const initTerminal = useCallback(async () => {
    if (!containerRef.current) return;

    try {
      const [{ Terminal }, { FitAddon }] = await Promise.all([
        import("xterm"),
        import("@xterm/addon-fit"),
      ]);

      // Import CSS
      await import("xterm/css/xterm.css");

      const fitAddon = new FitAddon();
      const terminal = new Terminal({
        cursorBlink: false,
        cursorStyle: "bar",
        disableStdin: true,
        fontSize: 12,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Menlo, Monaco, 'Courier New', monospace",
        lineHeight: 1.4,
        scrollback: 5000,
        convertEol: true,
        theme: {
          background: "#111827",  // gray-900
          foreground: "#4ade80",  // green-400
          cursor: "#4ade80",
          selectionBackground: "#374151",
          selectionForeground: "#e5e7eb",
          black: "#111827",
          red: "#ef4444",
          green: "#4ade80",
          yellow: "#facc15",
          blue: "#60a5fa",
          magenta: "#c084fc",
          cyan: "#22d3ee",
          white: "#e5e7eb",
          brightBlack: "#6b7280",
          brightRed: "#f87171",
          brightGreen: "#86efac",
          brightYellow: "#fde047",
          brightBlue: "#93c5fd",
          brightMagenta: "#d8b4fe",
          brightCyan: "#67e8f9",
          brightWhite: "#f9fafb",
        },
      });

      terminal.loadAddon(fitAddon);
      terminal.open(containerRef.current);

      // Small delay to let DOM settle before fit
      requestAnimationFrame(() => {
        try {
          fitAddon.fit();
        } catch {
          // ignore fit errors on initial render
        }
      });

      termRef.current = terminal;
      fitAddonRef.current = fitAddon;
      prevOutputRef.current = "";
      setXtermLoaded(true);

      // Write existing output
      if (output) {
        terminal.write(output);
        prevOutputRef.current = output;
      }
    } catch {
      // xterm not installed or import failed
      setXtermLoaded(false);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize on mount
  useEffect(() => {
    initTerminal();

    return () => {
      if (termRef.current) {
        (termRef.current as { dispose: () => void }).dispose();
        termRef.current = null;
        fitAddonRef.current = null;
      }
    };
  }, [initTerminal]);

  // Handle output changes — write only the diff
  useEffect(() => {
    if (!termRef.current || xtermLoaded !== true) return;

    const terminal = termRef.current as { write: (data: string) => void; clear: () => void; reset: () => void };
    const prev = prevOutputRef.current;

    if (!output) {
      // Output cleared
      terminal.reset();
      prevOutputRef.current = "";
      return;
    }

    if (output.startsWith(prev) && output.length > prev.length) {
      // Append only the new part
      const newContent = output.slice(prev.length);
      terminal.write(newContent);
    } else {
      // Output changed entirely — reset and rewrite
      terminal.reset();
      terminal.write(output);
    }

    prevOutputRef.current = output;
  }, [output, xtermLoaded]);

  // Handle resize
  useEffect(() => {
    if (!fitAddonRef.current || xtermLoaded !== true) return;

    const fitAddon = fitAddonRef.current as { fit: () => void };

    const observer = new ResizeObserver(() => {
      try {
        fitAddon.fit();
      } catch {
        // ignore
      }
    });

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, [xtermLoaded]);

  // Fallback: xterm failed to load
  if (xtermLoaded === false) {
    return (
      <div
        className={`bg-gray-900 text-green-400 rounded-lg p-3 font-mono text-xs overflow-y-auto whitespace-pre-wrap h-full ${className || ""}`}
      >
        {output || "실행 결과가 여기에 표시됩니다"}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`rounded-lg overflow-hidden h-full ${className || ""}`}
      style={{
        backgroundColor: "#111827",
        // Show placeholder while loading
        ...(xtermLoaded === null ? { display: "flex", alignItems: "center", justifyContent: "center" } : {}),
      }}
    >
      {xtermLoaded === null && (
        <span className="text-green-400 font-mono text-xs opacity-60">
          터미널 로딩 중...
        </span>
      )}
    </div>
  );
}
