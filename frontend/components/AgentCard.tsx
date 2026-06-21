"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Check, Loader2 } from "lucide-react";
import type { AgentDef, AgentStatus } from "@/lib/agents";

interface AgentCardProps {
  agent: AgentDef;
  status: AgentStatus;
  /** The line of microcopy currently being "streamed". */
  line?: string;
}

export default function AgentCard({ agent, status, line }: AgentCardProps) {
  const Icon = agent.icon;
  const isActive = status === "active";
  const isDone = status === "done";

  return (
    <motion.div
      layout
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      animate={{
        scale: isActive ? 1.015 : 1,
        opacity: status === "idle" ? 0.62 : 1,
      }}
      whileHover={{ scale: isActive ? 1.02 : 1.01 }}
      className="group relative overflow-hidden rounded-2xl border bg-ink-900/70 p-5 backdrop-blur-md"
      style={{
        borderColor: isActive
          ? `rgba(${agent.rgb}, 0.45)`
          : "rgba(255,255,255,0.08)",
      }}
    >
      {/* Accent glow wash — only when active. */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(120% 80% at 0% 0%, rgba(${agent.rgb}, 0.16), transparent 60%)`,
              boxShadow: `inset 0 0 60px -20px rgba(${agent.rgb}, 0.5)`,
            }}
          />
        )}
      </AnimatePresence>

      <div className="relative flex items-center gap-3">
        {/* Icon medallion with breathing glow when active. */}
        <div className="relative">
          {isActive && (
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-xl"
              animate={{ opacity: [0.4, 0.9, 0.4], scale: [1, 1.18, 1] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              style={{ background: `rgba(${agent.rgb}, 0.45)`, filter: "blur(10px)" }}
            />
          )}
          <div
            className="relative grid h-11 w-11 place-items-center rounded-xl border transition-colors"
            style={{
              borderColor: isActive
                ? `rgba(${agent.rgb}, 0.5)`
                : "rgba(255,255,255,0.1)",
              background: isActive ? `rgba(${agent.rgb}, 0.12)` : "rgba(255,255,255,0.03)",
              color: isActive || isDone ? agent.hex : "rgba(255,255,255,0.55)",
            }}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-medium tracking-tight text-white">
              {agent.name}
            </h3>
            <StatusPill status={status} hex={agent.hex} rgb={agent.rgb} />
          </div>
          <p className="truncate text-xs text-white/40">{agent.title}</p>
        </div>
      </div>

      {/* Streaming "thought" area — expands organically when active. */}
      <motion.div
        layout
        initial={false}
        animate={{
          height: isActive ? "auto" : isDone ? "auto" : 0,
          opacity: status === "idle" ? 0 : 1,
          marginTop: status === "idle" ? 0 : 14,
        }}
        transition={{ type: "spring", stiffness: 240, damping: 30 }}
        className="relative overflow-hidden"
      >
        <div
          className="rounded-xl border bg-black/40 px-3 py-2.5 font-mono text-[12.5px] leading-relaxed"
          style={{ borderColor: `rgba(${agent.rgb}, 0.18)` }}
        >
          <AnimatePresence mode="wait">
            <motion.p
              key={line ?? "done"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="text-white/70"
            >
              {isDone && !isActive ? (
                <span className="text-white/45">Done — handed off.</span>
              ) : (
                <>
                  <span style={{ color: agent.hex }}>›</span> {line}
                  <span className="ml-0.5 inline-block animate-blink" style={{ color: agent.hex }}>
                    ▍
                  </span>
                </>
              )}
            </motion.p>
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  );
}

function StatusPill({
  status,
  hex,
  rgb,
}: {
  status: AgentStatus;
  hex: string;
  rgb: string;
}) {
  if (status === "active") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
        style={{ background: `rgba(${rgb}, 0.15)`, color: hex }}
      >
        <Loader2 className="h-2.5 w-2.5 animate-spin" />
        working
      </span>
    );
  }
  if (status === "done") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
        style={{ background: `rgba(${rgb}, 0.12)`, color: hex }}
      >
        <Check className="h-2.5 w-2.5" />
        done
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-medium text-white/35">
      idle
    </span>
  );
}
