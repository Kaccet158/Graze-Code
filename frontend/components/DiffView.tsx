"use client";

import { GitCommitHorizontal } from "lucide-react";

export default function DiffView({ diff }: { diff: string }) {
  if (!diff.trim()) {
    return (
      <div className="grid h-full place-items-center rounded-2xl border border-white/10 bg-ink-900/60 text-sm text-white/30">
        No changes to show yet.
      </div>
    );
  }

  const lines = diff.split("\n");

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60">
      <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2.5 text-xs text-white/45">
        <GitCommitHorizontal className="h-3.5 w-3.5" />
        Latest commit diff
      </div>
      <div className="flex-1 overflow-auto scrollbar-soft">
        <pre className="min-w-full font-mono text-[12px] leading-relaxed">
          {lines.map((line, i) => {
            let cls = "text-white/55";
            let bg = "";
            if (line.startsWith("+") && !line.startsWith("+++")) {
              cls = "text-emerald-300";
              bg = "bg-emerald-500/10";
            } else if (line.startsWith("-") && !line.startsWith("---")) {
              cls = "text-red-300";
              bg = "bg-red-500/10";
            } else if (line.startsWith("@@")) {
              cls = "text-cyan-300";
            } else if (line.startsWith("diff ") || line.startsWith("index ")) {
              cls = "text-white/35";
            }
            return (
              <div key={i} className={`px-4 ${bg}`}>
                <code className={cls}>{line || " "}</code>
              </div>
            );
          })}
        </pre>
      </div>
    </div>
  );
}
