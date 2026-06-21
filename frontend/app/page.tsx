"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  PanelsTopLeft,
  Eye,
  Code2,
  GitCompare,
  AlertTriangle,
  WifiOff,
} from "lucide-react";

import { AGENTS, isAgentId, type AgentId, type AgentStatus } from "@/lib/agents";
import {
  runBuild,
  runChat,
  checkHealth,
  getProjects,
  getDiff,
  absoluteUrl,
  newMessageId,
  type BuildEvent,
  type ChatMessage,
  type ChatHistoryEntry,
  type ChatMode,
  type MessageSource,
  type ProjectInfo,
} from "@/lib/api";
import BackgroundAura from "@/components/BackgroundAura";
import PromptInput from "@/components/PromptInput";
import ChatPanel from "@/components/ChatPanel";
import PreviewPanel from "@/components/PreviewPanel";
import CodeViewer from "@/components/CodeViewer";
import DiffView from "@/components/DiffView";
import ProjectsSidebar from "@/components/ProjectsSidebar";

type Phase = "idle" | "running" | "ready" | "error";
type Tab = "preview" | "code" | "diff";

const IDLE_STATUS: Record<AgentId, AgentStatus> = {
  supervisor: "idle",
  brand: "idle",
  architect: "idle",
  coder: "idle",
  reviewer: "idle",
  git: "idle",
  advisor: "idle",
};

export default function Page() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [project, setProject] = useState<string>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatMode, setChatMode] = useState<ChatMode>("code");
  const [files, setFiles] = useState<string[]>([]);
  const [previewBase, setPreviewBase] = useState<string>();
  const [previewVersion, setPreviewVersion] = useState(0);
  const [diff, setDiff] = useState("");
  const [tab, setTab] = useState<Tab>("preview");

  const [statusMap, setStatusMap] = useState<Record<AgentId, AgentStatus>>(IDLE_STATUS);
  const [activeAgent, setActiveAgent] = useState<AgentId | null>(null);
  const [systemLine, setSystemLine] = useState("");

  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [hasApiKey, setHasApiKey] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const logAgentInChatRef = useRef(true);
  const responseSourceRef = useRef<MessageSource>("build");
  const lastUserQuestionRef = useRef("");

  const pushAgentActivity = (agent: AgentId, content: string) => {
    if (!logAgentInChatRef.current || !content.trim()) return;
    setMessages((m) => {
      const last = m[m.length - 1];
      if (last?.role === "agent" && last.agent === agent && last.content === content) return m;
      return [...m, { id: newMessageId(), role: "agent", content, agent }];
    });
  };

  useEffect(() => {
    checkHealth().then((h) => {
      setBackendOnline(!!h);
      setHasApiKey(h ? h.has_api_key : true);
    });
    refreshProjects();
  }, []);

  const refreshProjects = () => getProjects().then(setProjects);

  const busy = phase === "running";
  const inWorkspace = phase !== "idle";

  // --- Event handling (shared by build + chat) ---------------------------
  const handleEvent = (e: BuildEvent) => {
    if (e.type === "error") {
      const cancelled = (e.message || "").toLowerCase().includes("cancel");
      setMessages((m) => [
        ...m,
        {
          id: newMessageId(),
          role: "assistant",
          content: cancelled ? "Stopped." : `Error: ${e.message}`,
        },
      ]);
      setActiveAgent(null);
      setStatusMap(IDLE_STATUS);
      setPhase(project ? "ready" : "error");
      return;
    }

    if (e.type === "done") {
      setStatusMap((m) => {
        const next = { ...m };
        (Object.keys(next) as AgentId[]).forEach((k) => {
          if (next[k] !== "idle") next[k] = "done";
        });
        return next;
      });
      setActiveAgent(null);
      setSystemLine("");
      if (e.files) setFiles(e.files);
      if (e.project_name) setProject(e.project_name);
      if (e.preview_url) setPreviewBase(absoluteUrl(e.preview_url));
      if (typeof e.diff === "string") setDiff(e.diff);
      setPreviewVersion((v) => v + 1);
      if (e.output) {
        const source = responseSourceRef.current;
        setMessages((m) => [
          ...m,
          {
            id: newMessageId(),
            role: "assistant",
            content: e.output!,
            source,
            agent: source === "ask" ? "advisor" : undefined,
            askQuestion: source === "ask" ? lastUserQuestionRef.current : undefined,
          },
        ]);
      }
      setPhase("ready");
      setTab("preview");
      refreshProjects();
      return;
    }

    if (e.type === "file" && e.file) {
      setFiles((prev) => (prev.includes(e.file!) ? prev : [...prev, e.file!]));
      if (logAgentInChatRef.current && isAgentId(e.agent)) {
        pushAgentActivity(e.agent, e.message || `Updated ${e.file}`);
      }
      return;
    }

    const agent = e.agent;
    const msg = e.message || "";
    if (isAgentId(agent)) {
      setActiveAgent((prev) => {
        if (prev && prev !== agent) setStatusMap((m) => ({ ...m, [prev]: "done" }));
        return agent;
      });
      setStatusMap((m) => ({ ...m, [agent]: "active" }));
      if (msg) {
        setSystemLine(msg);
        pushAgentActivity(agent, msg);
      }
    } else if (msg) {
      setSystemLine(msg);
    }
  };

  // --- Actions -----------------------------------------------------------
  const startBuild = async (prompt: string) => {
    logAgentInChatRef.current = true;
    responseSourceRef.current = "build";
    lastUserQuestionRef.current = prompt;
    setMessages([{ id: newMessageId(), role: "user", content: prompt }]);
    setFiles([]);
    setDiff("");
    setProject(undefined);
    setPreviewBase(undefined);
    setStatusMap(IDLE_STATUS);
    setActiveAgent(null);
    setSystemLine("");
    setPhase("running");

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await runBuild(prompt, { onEvent: handleEvent, signal: controller.signal });
      setPhase((p) => (p === "running" ? "ready" : p));
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessages((m) => [...m, { id: newMessageId(), role: "assistant", content: `Error: ${errText(err)}` }]);
      setPhase("error");
    }
  };

  const sendChat = async (text: string, modeOverride?: ChatMode) => {
    if (!project) return;
    const mode = modeOverride ?? chatMode;
    logAgentInChatRef.current = true;
    responseSourceRef.current = mode;
    lastUserQuestionRef.current = text;

    const history: ChatHistoryEntry[] = messages
      .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
        m.role === "user" || m.role === "assistant",
      )
      .map(({ role, content }) => ({ role, content }));
    setMessages((m) => [...m, { id: newMessageId(), role: "user", content: text }]);
    setStatusMap(IDLE_STATUS);
    setActiveAgent(null);
    setSystemLine("");
    setPhase("running");

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await runChat(
        { project_name: project, message: text, history, mode },
        { onEvent: handleEvent, signal: controller.signal },
      );
      setPhase((p) => (p === "running" ? "ready" : p));
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessages((m) => [...m, { id: newMessageId(), role: "assistant", content: `Error: ${errText(err)}` }]);
      setPhase("ready");
    }
  };

  const applyAsChange = (question: string, answer: string) => {
    if (!project || busy) return;
    setChatMode("code");
    const prompt =
      `Implement this change in the codebase.\n\n` +
      `Original question: ${question}\n\n` +
      `Suggested approach:\n${answer}`;
    void sendChat(prompt, "code");
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setActiveAgent(null);
    setStatusMap(IDLE_STATUS);
    setMessages((m) => [...m, { id: newMessageId(), role: "assistant", content: "Stopped." }]);
    setPhase(project ? "ready" : "idle");
  };

  const openProject = async (p: ProjectInfo) => {
    abortRef.current?.abort();
    setProjectsOpen(false);
    setProject(p.name);
    setFiles(p.files);
    setPreviewBase(absoluteUrl(p.preview_url));
    setPreviewVersion((v) => v + 1);
    setMessages([
      {
        id: newMessageId(),
        role: "assistant",
        content: `Opened ${p.name}. What would you like to change?`,
      },
    ]);
    setStatusMap(IDLE_STATUS);
    setActiveAgent(null);
    setPhase("ready");
    setTab("preview");
    setDiff(await getDiff(p.name));
  };

  const newBuild = () => {
    abortRef.current?.abort();
    setProjectsOpen(false);
    setPhase("idle");
    setProject(undefined);
    setMessages([]);
    setFiles([]);
    setDiff("");
    setPreviewBase(undefined);
    setStatusMap(IDLE_STATUS);
    setActiveAgent(null);
  };

  const activeRgb = activeAgent ? AGENTS.find((a) => a.id === activeAgent)!.rgb : null;
  const previewUrl = previewBase ? `${previewBase}?v=${previewVersion}` : undefined;
  const previewPhase: "idle" | "building" | "ready" =
    phase === "ready" && previewUrl ? "ready" : busy ? "building" : "idle";

  return (
    <main className="relative min-h-screen w-full">
      <BackgroundAura activeRgb={activeRgb} />

      <ProjectsSidebar
        open={projectsOpen}
        projects={projects}
        current={project}
        onOpenProject={openProject}
        onNew={newBuild}
        onClose={() => setProjectsOpen(false)}
      />

      <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-6 sm:px-8">
        <Header
          onProjects={() => {
            refreshProjects();
            setProjectsOpen(true);
          }}
          showProjects
        />

        <AnimatePresence>
          {backendOnline === false && (
            <Banner
              key="offline"
              icon={<WifiOff className="h-4 w-4" />}
              text={`Backend API not reachable. Start it, then refresh (expects ${absoluteUrl("/").replace(/\/$/, "")}).`}
            />
          )}
          {backendOnline && !hasApiKey && (
            <Banner
              key="nokey"
              icon={<AlertTriangle className="h-4 w-4" />}
              text="Backend is up, but OPENROUTER_API_KEY isn't set. Add it to .env and restart the API."
            />
          )}
        </AnimatePresence>

        {/* Landing */}
        <AnimatePresence initial={false}>
          {phase === "idle" && (
            <motion.div
              key="hero"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24, height: 0 }}
              transition={{ type: "spring", stiffness: 140, damping: 22 }}
              className="flex flex-1 flex-col items-center justify-center py-10"
            >
              <div className="mb-8 text-center">
                <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/50">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  </span>
                  A crew of 7 agents, online
                </div>
                <h1 className="text-balance text-4xl font-semibold leading-[1.05] tracking-tightest text-gradient sm:text-6xl">
                  Describe it.
                  <br />
                  Then shape it by chatting.
                </h1>
                <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed text-white/45 sm:text-lg">
                  Graze Code plans, writes the copy, codes, reviews and ships
                  your website — then keeps iterating with you in conversation.
                </p>
              </div>
              <div className="w-full max-w-3xl">
                <PromptInput onSubmit={startBuild} onStop={stop} isRunning={false} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Workspace */}
        {inWorkspace && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 flex flex-1 flex-col"
          >
            <AgentStrip statusMap={statusMap} />

            <div className="mt-4 grid flex-1 grid-cols-1 gap-4 lg:grid-cols-5">
              {/* Chat (left) */}
              <div className="lg:col-span-2 lg:h-[calc(100vh-220px)]">
                <ChatPanel
                  messages={messages}
                  onSend={sendChat}
                  onStop={stop}
                  isBusy={busy}
                  mode={chatMode}
                  onModeChange={setChatMode}
                  onApplyChange={applyAsChange}
                  statusLine={systemLine}
                />
              </div>

              {/* Preview / Code / Diff (right) */}
              <div className="lg:col-span-3 lg:h-[calc(100vh-220px)]">
                <div className="flex h-full flex-col">
                  <Tabs tab={tab} setTab={setTab} />
                  <div className="mt-3 flex-1 overflow-hidden">
                    {tab === "preview" && (
                      <PreviewPanel phase={previewPhase} previewUrl={previewUrl} projectName={project} />
                    )}
                    {tab === "code" && <CodeViewer project={project} files={files} />}
                    {tab === "diff" && <DiffView diff={diff} />}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </main>
  );
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function Header({ onProjects, showProjects }: { onProjects: () => void; showProjects: boolean }) {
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
      {showProjects && (
        <button
          onClick={onProjects}
          className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/60 transition-colors hover:text-white"
        >
          <PanelsTopLeft className="h-3.5 w-3.5" />
          Projects
        </button>
      )}
    </header>
  );
}

function AgentStrip({ statusMap }: { statusMap: Record<AgentId, AgentStatus> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {AGENTS.map((a) => {
        const s = statusMap[a.id];
        const active = s === "active";
        const done = s === "done";
        return (
          <motion.div
            key={a.id}
            animate={{ scale: active ? 1.04 : 1 }}
            className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs"
            style={{
              borderColor: active ? `rgba(${a.rgb},0.5)` : "rgba(255,255,255,0.08)",
              background: active ? `rgba(${a.rgb},0.12)` : "rgba(255,255,255,0.02)",
              color: active || done ? a.hex : "rgba(255,255,255,0.45)",
            }}
          >
            <span className="relative flex h-2 w-2">
              {active && (
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full"
                  style={{ background: a.hex, opacity: 0.7 }}
                />
              )}
              <span
                className="relative inline-flex h-2 w-2 rounded-full"
                style={{ background: active || done ? a.hex : "rgba(255,255,255,0.25)" }}
              />
            </span>
            {a.name}
          </motion.div>
        );
      })}
    </div>
  );
}

function Tabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const items: { id: Tab; label: string; icon: typeof Eye }[] = [
    { id: "preview", label: "Preview", icon: Eye },
    { id: "code", label: "Code", icon: Code2 },
    { id: "diff", label: "Changes", icon: GitCompare },
  ];
  return (
    <div className="inline-flex gap-1 self-start rounded-xl border border-white/10 bg-ink-900/60 p-1">
      {items.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => setTab(id)}
          className={`relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors ${
            tab === id ? "text-white" : "text-white/45 hover:text-white/70"
          }`}
        >
          {tab === id && (
            <motion.span
              layoutId="tab-pill"
              className="absolute inset-0 rounded-lg bg-white/10"
              transition={{ type: "spring", stiffness: 350, damping: 30 }}
            />
          )}
          <Icon className="relative h-3.5 w-3.5" />
          <span className="relative">{label}</span>
        </button>
      ))}
    </div>
  );
}

function Banner({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-2.5 text-xs text-amber-200"
    >
      {icon}
      <span>{text}</span>
    </motion.div>
  );
}
