"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, RotateCcw, CheckCircle2, AlertTriangle, WifiOff } from "lucide-react";

import { AGENTS, isAgentId, type AgentId, type AgentStatus } from "@/lib/agents";
import { runBuild, checkHealth, absoluteUrl, type BuildEvent } from "@/lib/api";
import BackgroundAura from "@/components/BackgroundAura";
import PromptInput from "@/components/PromptInput";
import AgentCard from "@/components/AgentCard";
import FileTree from "@/components/FileTree";
import PreviewPanel from "@/components/PreviewPanel";

type Phase = "idle" | "running" | "done" | "error";

const ORDER: Record<AgentId, number> = { supervisor: 0, architect: 1, coder: 2, git: 3 };

export default function Page() {
  const [prompt, setPrompt] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");

  const [statusMap, setStatusMap] = useState<Record<AgentId, AgentStatus>>({
    supervisor: "idle",
    architect: "idle",
    coder: "idle",
    git: "idle",
  });
  const [lineMap, setLineMap] = useState<Record<AgentId, string>>({
    supervisor: "",
    architect: "",
    coder: "",
    git: "",
  });
  const [activeAgent, setActiveAgent] = useState<AgentId | null>(null);
  const [systemLine, setSystemLine] = useState("");

  const [files, setFiles] = useState<string[]>([]);
  const [report, setReport] = useState("");
  const [projectName, setProjectName] = useState<string>();
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [errorMsg, setErrorMsg] = useState("");

  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [hasApiKey, setHasApiKey] = useState(true);

  const abortRef = useRef<AbortController | null>(null);

  // Health check on mount so we can warn early if the API isn't running.
  useEffect(() => {
    checkHealth().then((h) => {
      setBackendOnline(!!h);
      setHasApiKey(h ? h.has_api_key : true);
    });
  }, []);

  const handleEvent = (e: BuildEvent) => {
    if (e.type === "error") {
      setErrorMsg(e.message || "Something went wrong.");
      setPhase("error");
      return;
    }

    if (e.type === "done") {
      setStatusMap({ supervisor: "done", architect: "done", coder: "done", git: "done" });
      setActiveAgent(null);
      setReport(e.output || "");
      if (e.files) setFiles(e.files);
      if (e.project_name) setProjectName(e.project_name);
      if (e.preview_url) setPreviewUrl(absoluteUrl(e.preview_url));
      setPhase("done");
      return;
    }

    if (e.type === "file" && e.file) {
      setFiles((prev) => (prev.includes(e.file!) ? prev : [...prev, e.file!]));
    }

    const agent = e.agent;
    const msg = e.message || "";

    if (isAgentId(agent)) {
      setActiveAgent((prevActive) => {
        if (prevActive && prevActive !== agent) {
          setStatusMap((m) => ({ ...m, [prevActive]: "done" }));
        }
        return agent;
      });
      setStatusMap((m) => ({ ...m, [agent]: "active" }));
      if (msg) setLineMap((m) => ({ ...m, [agent]: msg }));
    } else if (msg) {
      // "system" thoughts / tool calls -> show in the ambient ticker.
      setSystemLine(msg);
    }
  };

  const start = async (value: string) => {
    setPrompt(value);
    setPhase("running");
    setStatusMap({ supervisor: "idle", architect: "idle", coder: "idle", git: "idle" });
    setLineMap({ supervisor: "", architect: "", coder: "", git: "" });
    setActiveAgent(null);
    setSystemLine("");
    setFiles([]);
    setReport("");
    setProjectName(undefined);
    setPreviewUrl(undefined);
    setErrorMsg("");

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await runBuild(value, { onEvent: handleEvent, signal: controller.signal });
      setPhase((p) => (p === "running" ? "done" : p));
    } catch (err) {
      if (controller.signal.aborted) return;
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("idle");
    setActiveAgent(null);
    setSystemLine("");
  };

  const activeRgb = activeAgent ? AGENTS.find((a) => a.id === activeAgent)!.rgb : null;

  const previewPhase: "idle" | "building" | "ready" =
    phase === "done" ? "ready" : phase === "running" && (files.length > 0 || activeAgent === "coder") ? "building" : "idle";

  const progress = useMemo(() => {
    if (phase === "done") return 1;
    if (phase !== "running") return 0;
    if (!activeAgent) return 0.05;
    return (ORDER[activeAgent] + 0.5) / AGENTS.length;
  }, [phase, activeAgent]);

  const showWorkspace = phase !== "idle";

  return (
    <main className="relative min-h-screen w-full">
      <BackgroundAura activeRgb={activeRgb} />

      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8">
        <Header phase={phase} onReset={reset} />

        {/* Backend offline / no key banners */}
        <AnimatePresence>
          {backendOnline === false && (
            <Banner
              key="offline"
              icon={<WifiOff className="h-4 w-4" />}
              tone="amber"
              text={`Backend API not reachable. Start it, then refresh. (expects ${absoluteUrl("/api/health").replace("/api/health", "")})`}
            />
          )}
          {backendOnline && !hasApiKey && (
            <Banner
              key="nokey"
              icon={<AlertTriangle className="h-4 w-4" />}
              tone="amber"
              text="Backend is up, but OPENROUTER_API_KEY isn't set. Add it to .env and restart the API."
            />
          )}
        </AnimatePresence>

        {/* Hero */}
        <AnimatePresence initial={false}>
          {phase === "idle" && (
            <motion.div
              key="hero"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24, height: 0, marginBottom: 0 }}
              transition={{ type: "spring", stiffness: 140, damping: 22 }}
              className="mb-8 mt-10 text-center sm:mt-16"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.05 }}
                className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/50"
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                A crew of 4 agents, online
              </motion.div>
              <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tightest text-gradient sm:text-6xl">
                Describe it.
                <br />
                Watch it get built.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-white/45 sm:text-lg">
                Graze Code is a team of AI agents that plan, write, review and ship
                your website — live, in front of you.
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Prompt */}
        <motion.div layout className="mx-auto w-full max-w-3xl">
          <PromptInput onSubmit={start} onStop={reset} isRunning={phase === "running"} />
          <ProgressBar progress={progress} active={phase !== "idle"} />
          <AnimatePresence>
            {phase === "running" && systemLine && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mt-3 truncate text-center font-mono text-xs text-white/30"
              >
                {systemLine}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Bento workspace */}
        <AnimatePresence>
          {showWorkspace && (
            <motion.div
              key="workspace"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ type: "spring", stiffness: 120, damping: 22 }}
              className="mt-8 grid flex-1 grid-cols-1 gap-4 lg:grid-cols-3"
            >
              <motion.div
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2"
                initial="hidden"
                animate="show"
                variants={{
                  hidden: {},
                  show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
                }}
              >
                {AGENTS.map((agent) => {
                  const status = statusMap[agent.id];
                  const line =
                    status === "active"
                      ? lineMap[agent.id] || agent.idleHint
                      : lineMap[agent.id] || undefined;
                  return (
                    <motion.div
                      key={agent.id}
                      variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } }}
                      transition={{ type: "spring", stiffness: 220, damping: 24 }}
                    >
                      <AgentCard agent={agent} status={status} line={line} />
                    </motion.div>
                  );
                })}
              </motion.div>

              <motion.div
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2, type: "spring", stiffness: 160, damping: 22 }}
                className="rounded-2xl border border-white/10 bg-ink-900/60 p-4 backdrop-blur-md"
              >
                <FileTree files={files} />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className="h-[360px] lg:col-span-3"
              >
                <PreviewPanel phase={previewPhase} previewUrl={previewUrl} projectName={projectName} />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error */}
        <AnimatePresence>
          {phase === "error" && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-6 flex items-start gap-3 rounded-2xl border border-red-500/25 bg-red-500/[0.07] p-5"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
              <div>
                <p className="text-sm font-medium text-white">The build failed.</p>
                <p className="mt-1 font-mono text-xs leading-relaxed text-white/55">{errorMsg}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Done + report */}
        <AnimatePresence>
          {phase === "done" && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ type: "spring", stiffness: 160, damping: 20 }}
              className="mt-6 space-y-4"
            >
              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-5 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">Shipped — your site is ready.</p>
                    <p className="text-xs text-white/45">
                      Saved in its own folder{projectName ? `: ${projectName}` : ""}.
                    </p>
                  </div>
                </div>
                <button
                  onClick={reset}
                  className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-black transition-transform hover:scale-105"
                >
                  Build another
                </button>
              </div>

              {report && (
                <div className="rounded-2xl border border-white/10 bg-ink-900/60 p-5">
                  <h3 className="mb-2 text-sm font-medium text-white/80">Crew report</h3>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-white/55">{report}</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}

function Header({ phase, onReset }: { phase: Phase; onReset: () => void }) {
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/5">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <span className="text-sm font-medium tracking-tight text-white/90">Graze Code</span>
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-white/40">
          beta
        </span>
      </div>

      <AnimatePresence>
        {phase !== "idle" && (
          <motion.button
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={onReset}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60 transition-colors hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            New build
          </motion.button>
        )}
      </AnimatePresence>
    </header>
  );
}

function ProgressBar({ progress, active }: { progress: number; active: boolean }) {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0, height: 0, marginTop: 0 }}
          animate={{ opacity: 1, height: "auto", marginTop: 16 }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          className="overflow-hidden"
        >
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-architect via-coder to-git"
              animate={{ width: `${Math.min(progress * 100, 100)}%` }}
              transition={{ type: "spring", stiffness: 80, damping: 20 }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Banner({
  icon,
  text,
  tone,
}: {
  icon: React.ReactNode;
  text: string;
  tone: "amber" | "red";
}) {
  const cls =
    tone === "amber"
      ? "border-amber-500/25 bg-amber-500/[0.07] text-amber-200"
      : "border-red-500/25 bg-red-500/[0.07] text-red-200";
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className={`mt-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs ${cls}`}
    >
      {icon}
      <span>{text}</span>
    </motion.div>
  );
}
