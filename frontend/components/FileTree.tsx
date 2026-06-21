"use client";

import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Folder,
  FileCode2,
  FileText,
  FileImage,
  File as FileIcon,
  type LucideIcon,
} from "lucide-react";

interface FileTreeProps {
  /** Flat list of revealed file paths, e.g. "css/style.css". */
  files: string[];
  /** Optional: make files clickable (opens them in the code viewer). */
  onSelect?: (path: string) => void;
  selected?: string;
}

interface TreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: TreeNode[];
}

function buildTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: "workspace_project", path: "", isDir: true, children: [] };
  for (const full of paths) {
    const parts = full.split("/");
    let cursor = root;
    parts.forEach((part, i) => {
      const isLeaf = i === parts.length - 1;
      const path = parts.slice(0, i + 1).join("/");
      let next = cursor.children.find((c) => c.name === part);
      if (!next) {
        next = { name: part, path, isDir: !isLeaf, children: [] };
        cursor.children.push(next);
      }
      cursor = next;
    });
  }
  return root;
}

function iconFor(name: string): LucideIcon {
  if (name.endsWith(".html") || name.endsWith(".css") || name.endsWith(".js"))
    return FileCode2;
  if (name.endsWith(".md")) return FileText;
  if (name.endsWith(".svg") || name.endsWith(".png")) return FileImage;
  return FileIcon;
}

function colorFor(name: string): string {
  if (name.endsWith(".html")) return "#f59e0b";
  if (name.endsWith(".css")) return "#3b82f6";
  if (name.endsWith(".js")) return "#10b981";
  if (name.endsWith(".svg")) return "#a855f7";
  return "rgba(255,255,255,0.45)";
}

function Row({
  node,
  depth,
  onSelect,
  selected,
}: {
  node: TreeNode;
  depth: number;
  onSelect?: (path: string) => void;
  selected?: string;
}) {
  const Icon = node.isDir ? Folder : iconFor(node.name);
  const clickable = !node.isDir && !!onSelect;
  const isSelected = selected === node.path && !node.isDir;
  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -8 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        onClick={clickable ? () => onSelect!(node.path) : undefined}
        className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors ${
          clickable ? "cursor-pointer" : ""
        } ${isSelected ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5"}`}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <Icon
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: node.isDir ? "rgba(255,255,255,0.4)" : colorFor(node.name) }}
        />
        <span className="truncate">{node.name}</span>
      </motion.div>
      <AnimatePresence>
        {node.children.map((child) => (
          <Row
            key={child.path}
            node={child}
            depth={depth + 1}
            onSelect={onSelect}
            selected={selected}
          />
        ))}
      </AnimatePresence>
    </>
  );
}

export default function FileTree({ files, onSelect, selected }: FileTreeProps) {
  const tree = useMemo(() => buildTree(files), [files]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-1 pb-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-white/35">
          Workspace
        </span>
        <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-white/40">
          {files.length} files
        </span>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-soft pr-1">
        {files.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center">
            <p className="text-xs leading-relaxed text-white/25">
              No files yet.
              <br />
              They&apos;ll appear here as the Coder writes.
            </p>
          </div>
        ) : (
          <div className="flex flex-col">
            <Row node={tree} depth={0} onSelect={onSelect} selected={selected} />
          </div>
        )}
      </div>
    </div>
  );
}
