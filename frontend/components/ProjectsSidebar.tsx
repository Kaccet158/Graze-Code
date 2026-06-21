"use client";

import { motion, AnimatePresence } from "framer-motion";
import { FolderClosed, FolderOpen, Plus, X } from "lucide-react";
import type { ProjectInfo } from "@/lib/api";

interface ProjectsSidebarProps {
  open: boolean;
  projects: ProjectInfo[];
  current?: string;
  onOpenProject: (p: ProjectInfo) => void;
  onNew: () => void;
  onClose: () => void;
}

export default function ProjectsSidebar({
  open,
  projects,
  current,
  onOpenProject,
  onNew,
  onClose,
}: ProjectsSidebarProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="fixed left-0 top-0 z-50 flex h-full w-80 flex-col border-r border-white/10 bg-ink-900/95 backdrop-blur-xl"
          >
            <div className="flex items-center justify-between border-b border-white/5 px-4 py-4">
              <h2 className="text-sm font-medium text-white">Your projects</h2>
              <button
                onClick={onClose}
                className="grid h-7 w-7 place-items-center rounded-lg text-white/40 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <button
              onClick={onNew}
              className="mx-4 mt-4 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20 hover:text-white"
            >
              <Plus className="h-4 w-4" />
              New build
            </button>

            <div className="mt-3 flex-1 space-y-1 overflow-y-auto scrollbar-soft px-3 pb-4">
              {projects.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-white/30">
                  No saved projects yet.
                </p>
              ) : (
                projects.map((p) => {
                  const active = p.name === current;
                  return (
                    <button
                      key={p.name}
                      onClick={() => onOpenProject(p)}
                      className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active ? "bg-white/10" : "hover:bg-white/5"
                      }`}
                    >
                      {active ? (
                        <FolderOpen className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <FolderClosed className="mt-0.5 h-4 w-4 shrink-0 text-white/40" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] text-white/85">{p.name}</span>
                        <span className="text-[11px] text-white/35">{p.files.length} files</span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
