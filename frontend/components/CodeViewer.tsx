"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Loader2, FileCode2 } from "lucide-react";
import FileTree from "./FileTree";
import { getFile } from "@/lib/api";

// Monaco is heavy + browser-only → load it lazily on the client.
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-white/30">
      <Loader2 className="h-5 w-5 animate-spin" />
    </div>
  ),
});

interface CodeViewerProps {
  project?: string;
  files: string[];
}

function languageFor(path: string): string {
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".js")) return "javascript";
  if (path.endsWith(".ts")) return "typescript";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".md")) return "markdown";
  return "plaintext";
}

export default function CodeViewer({ project, files }: CodeViewerProps) {
  const [selected, setSelected] = useState<string>();
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Auto-pick a sensible first file.
  useEffect(() => {
    if (!selected && files.length) {
      setSelected(files.find((f) => f.endsWith("index.html")) || files[0]);
    }
  }, [files, selected]);

  useEffect(() => {
    if (!project || !selected) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    getFile(project, selected)
      .then((c) => !cancelled && setContent(c))
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [project, selected]);

  return (
    <div className="grid h-full grid-cols-[200px_1fr] overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60">
      <div className="border-r border-white/5 p-3">
        <FileTree files={files} onSelect={setSelected} selected={selected} />
      </div>

      <div className="relative min-w-0">
        {!selected ? (
          <div className="grid h-full place-items-center text-white/30">
            <div className="flex flex-col items-center gap-2 text-sm">
              <FileCode2 className="h-5 w-5" />
              Select a file to view its code
            </div>
          </div>
        ) : error ? (
          <div className="grid h-full place-items-center px-6 text-center text-sm text-red-300/80">
            {error}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-white/5 px-3 py-2 text-xs text-white/45">
              <FileCode2 className="h-3.5 w-3.5" />
              {selected}
              {loading && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin" />}
            </div>
            <div className="h-[calc(100%-37px)]">
              <MonacoEditor
                key={selected}
                language={languageFor(selected)}
                value={content}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  fontSize: 13,
                  lineNumbers: "on",
                  scrollBeyondLastLine: false,
                  padding: { top: 12 },
                  renderLineHighlight: "none",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
