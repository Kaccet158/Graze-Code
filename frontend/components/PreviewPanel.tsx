"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Globe, Lock, Loader2, ExternalLink } from "lucide-react";

interface PreviewPanelProps {
  /** "idle" before anything, "building" while coding, "ready" when done. */
  phase: "idle" | "building" | "ready";
  /** Absolute URL of the generated site (served by the backend). */
  previewUrl?: string;
  projectName?: string;
}

export default function PreviewPanel({ phase, previewUrl, projectName }: PreviewPanelProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60 backdrop-blur-md">
      {/* Faux browser chrome */}
      <div className="flex items-center gap-3 border-b border-white/5 px-4 py-3">
        <div className="flex gap-1.5">
          <span className="h-3 w-3 rounded-full bg-white/15" />
          <span className="h-3 w-3 rounded-full bg-white/15" />
          <span className="h-3 w-3 rounded-full bg-white/15" />
        </div>
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-white/5 bg-black/40 px-3 py-1.5">
          <Lock className="h-3 w-3 text-white/30" />
          <span className="truncate text-xs text-white/40">
            {projectName ? `${projectName}/index.html` : "live preview"}
          </span>
        </div>
        {phase === "ready" && previewUrl && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-white/55 transition-colors hover:text-white"
          >
            <ExternalLink className="h-3 w-3" />
            Open
          </a>
        )}
      </div>

      <div className="relative flex-1">
        <AnimatePresence mode="wait">
          {phase === "ready" && previewUrl ? (
            <motion.div
              key="ready"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0 bg-white"
            >
              <iframe
                src={previewUrl}
                title="Live preview"
                className="h-full w-full border-0"
                sandbox="allow-scripts allow-same-origin"
              />
            </motion.div>
          ) : (
            <motion.div
              key="placeholder"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 grid place-items-center"
            >
              <div className="flex flex-col items-center gap-3 text-center">
                {phase === "building" ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin text-white/40" />
                    <p className="text-sm text-white/40">Building your site…</p>
                  </>
                ) : (
                  <>
                    <motion.div
                      animate={{ y: [0, -6, 0] }}
                      transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                      className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]"
                    >
                      <Globe className="h-5 w-5 text-white/30" />
                    </motion.div>
                    <p className="max-w-[14rem] text-sm leading-relaxed text-white/30">
                      Your live preview will appear here once the crew ships.
                    </p>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
