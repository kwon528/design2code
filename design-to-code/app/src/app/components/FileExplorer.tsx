"use client";

import { useState, useEffect, useCallback } from "react";

interface FileNode {
  name: string;
  path: string;
  isDir: boolean;
  children: FileNode[];
  depth: number;
}

interface FileExplorerProps {
  rootPath: string;
  rootLabel: string;
  onFileSelect?: (filePath: string, fileName: string) => void;
}

function getFileIcon(name: string, isDir: boolean): string {
  if (isDir) return "📁";
  if (name.endsWith(".md")) return "📝";
  if (name.endsWith(".bpmn")) return "🔀";
  if (name.endsWith(".ts") || name.endsWith(".tsx")) return "💻";
  return "📄";
}

function buildTree(lines: string[], rootPath: string, rootLabel: string): FileNode {
  const root: FileNode = {
    name: rootLabel,
    path: rootPath,
    isDir: true,
    children: [],
    depth: 0,
  };

  const nodeMap = new Map<string, FileNode>();
  nodeMap.set(rootPath, root);

  // Normalize rootPath (remove trailing slash)
  const normalizedRoot = rootPath.replace(/\/$/, "");

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === normalizedRoot || trimmed === normalizedRoot + "/") continue;

    const relative = trimmed.startsWith(normalizedRoot + "/")
      ? trimmed.slice(normalizedRoot.length + 1)
      : trimmed;
    if (!relative) continue;

    const parts = relative.split("/");
    const depth = parts.length;
    const name = parts[parts.length - 1];
    const parentPath =
      parts.length > 1
        ? normalizedRoot + "/" + parts.slice(0, -1).join("/")
        : normalizedRoot;

    // Determine if directory: if any other line starts with this path + "/", it's a dir
    const fullPath = normalizedRoot + "/" + relative;
    const isDir = lines.some(
      (l) => l.trim() !== fullPath && l.trim().startsWith(fullPath + "/")
    );

    const node: FileNode = { name, path: fullPath, isDir, children: [], depth };

    // Find or create parent
    let parent = nodeMap.get(parentPath);
    if (!parent) {
      // Parent doesn't exist yet, attach to root
      parent = root;
    }
    parent.children.push(node);
    nodeMap.set(fullPath, node);
  }

  // Sort children: dirs first, then alphabetical
  const sortChildren = (node: FileNode) => {
    node.children.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    node.children.forEach(sortChildren);
  };
  sortChildren(root);

  return root;
}

function TreeNode({
  node,
  selectedPath,
  expandedPaths,
  onToggle,
  onSelect,
  depth,
}: {
  node: FileNode;
  selectedPath: string | null;
  expandedPaths: Set<string>;
  onToggle: (path: string) => void;
  onSelect: (path: string, name: string) => void;
  depth: number;
}) {
  const isExpanded = expandedPaths.has(node.path);
  const isSelected = selectedPath === node.path;

  if (node.isDir) {
    return (
      <div>
        <button
          onClick={() => onToggle(node.path)}
          className={`w-full text-left px-2 py-1 rounded-md text-sm flex items-center gap-1.5 font-medium text-gray-700 hover:bg-gray-100 transition`}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          <span className="text-xs text-gray-400">{isExpanded ? "▼" : "▶"}</span>
          <span>{getFileIcon(node.name, true)}</span>
          <span className="truncate">{node.name}</span>
        </button>
        {isExpanded &&
          node.children.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              selectedPath={selectedPath}
              expandedPaths={expandedPaths}
              onToggle={onToggle}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
      </div>
    );
  }

  return (
    <button
      onClick={() => onSelect(node.path, node.name)}
      className={`w-full text-left px-2 py-1 rounded-md text-sm flex items-center gap-1.5 transition ${
        isSelected
          ? "bg-blue-50 text-blue-700"
          : "text-gray-600 hover:bg-gray-100"
      }`}
      style={{ paddingLeft: `${depth * 16 + 8}px` }}
    >
      <span>{getFileIcon(node.name, false)}</span>
      <span className="truncate">{node.name}</span>
    </button>
  );
}

export default function FileExplorer({ rootPath, rootLabel, onFileSelect }: FileExplorerProps) {
  const [tree, setTree] = useState<FileNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  const loadTree = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { Command } = await import("@tauri-apps/plugin-shell");
      const safePath = rootPath.replace(/'/g, "'\\''");
      const result = await Command.create("bash", [
        "-c",
        `find '${safePath}' -maxdepth 2 -not -path '*/node_modules/*' -not -path '*/.git/*' -not -name '.DS_Store' | sort`,
      ]).execute();

      if (result.code !== 0) {
        setError("디렉토리를 읽을 수 없습니다.");
        setTree(null);
        return;
      }

      const lines = result.stdout.trim().split("\n").filter(Boolean);
      const root = buildTree(lines, rootPath.replace(/\/$/, ""), rootLabel);
      setTree(root);
      // Auto-expand root
      setExpandedPaths((prev) => new Set([...prev, rootPath.replace(/\/$/, "")]));
    } catch {
      setError("파일 탐색기를 불러올 수 없습니다.");
      setTree(null);
    } finally {
      setLoading(false);
    }
  }, [rootPath, rootLabel]);

  useEffect(() => {
    loadTree();
  }, [loadTree, refreshKey]);

  const handleToggle = useCallback((path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const handleSelect = useCallback(
    (filePath: string, fileName: string) => {
      setSelectedPath(filePath);
      onFileSelect?.(filePath, fileName);
    },
    [onFileSelect]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-6 text-center">
        <p className="text-sm text-gray-500 mb-2">{error}</p>
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="text-xs text-blue-600 hover:underline"
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (!tree || tree.children.length === 0) {
    return (
      <div className="bg-gray-50 rounded-lg border border-gray-200 p-6 text-center">
        <div className="text-3xl mb-3">📂</div>
        <p className="text-sm text-gray-500 mb-2">파일이 없습니다</p>
        <p className="text-xs text-gray-400">
          프로젝트 디렉토리가 비어 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-end mb-2 shrink-0">
        <button
          onClick={() => setRefreshKey((k) => k + 1)}
          className="text-xs bg-blue-50 text-blue-600 px-2.5 py-1.5 rounded-md hover:bg-blue-100 transition"
        >
          새로고침
        </button>
      </div>
      <div className="flex-1 overflow-y-auto space-y-0.5">
        <TreeNode
          node={tree}
          selectedPath={selectedPath}
          expandedPaths={expandedPaths}
          onToggle={handleToggle}
          onSelect={handleSelect}
          depth={0}
        />
      </div>
    </div>
  );
}
