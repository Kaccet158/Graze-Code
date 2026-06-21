"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp,
  Square,
  Sparkles,
  User,
  Code2,
  MessageCircleQuestion,
  Wand2,
} from "lucide-react";
import type { ChatMessage, ChatMode } from "@/lib/api";
import { AGENT_BY_ID, type AgentId } from "@/lib/agents";
import ChatMarkdown from "@/components/ChatMarkdown";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onStop: () => void;
  isBusy: boolean;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  onApplyChange?: (question: string, answer: string) => void;
  /** Live "thinking" line shown while an agent works. */
  statusLine?: string;
}

export default function ChatPanel({
  messages,
  onSend,
  onStop,
  isBusy,
  mode,
  onModeChange,
  onApplyChange,
  statusLine,
}: ChatPanelProps) {
  const [value, setValue] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, statusLine]);

  const submit = () => {
    const v = value.trim();
    if (!v || isBusy) return;
    onSend(v);
    setValue("");
  };

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60 backdrop-blur-md">
      <div className="border-b border-white/5 px-4 py-3">
        <p className="text-sm font-medium text-white/85">Conversation</p>
        <p className="text-xs text-white/35">
          {mode === "code"
            ? "Code — agents show live updates with their own colors."
            : "Ask — Advisor (Llama) answers read-only. Apply any suggestion as a code change."}
        </p>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto scrollbar-soft px-4 py-4">
        <AnimatePresence initial={false}>
          {messages.map((m) => {
            if (m.role === "agent" && m.agent) {
              return <AgentActivityBubble key={m.id} agent={m.agent} content={m.content} />;
            }

            const isUser = m.role === "user";
            const agentDef =
              m.agent && m.agent in AGENT_BY_ID ? AGENT_BY_ID[m.agent as AgentId] : null;
            const canApply =
              !isBusy &&
              m.role === "assistant" &&
              m.source === "ask" &&
              !!m.askQuestion &&
              !!onApplyChange;

            return (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-2.5 ${isUser ? "flex-row-reverse" : ""}`}
              >
                <div
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${
                    isUser
                      ? "border-white/10 bg-white/10 text-white"
                      : agentDef
                        ? ""
                        : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  }`}
                  style={
                    agentDef
                      ? {
                          borderColor: `rgba(${agentDef.rgb}, 0.45)`,
                          background: `rgba(${agentDef.rgb}, 0.12)`,
                          color: agentDef.hex,
                        }
                      : undefined
                  }
                >
                  {isUser ? (
                    <User className="h-3.5 w-3.5" />
                  ) : agentDef ? (
                    <agentDef.icon className="h-3.5 w-3.5" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                </div>
                <div className={`max-w-[85%] ${isUser ? "items-end" : "items-start"} flex flex-col gap-2`}>
                  {!isUser && agentDef && (
                    <span className="text-[10px] font-medium uppercase tracking-wide" style={{ color: agentDef.hex }}>
                      {agentDef.name}
                    </span>
                  )}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      isUser
                        ? "rounded-tr-sm bg-white/10 text-white whitespace-pre-wrap"
                        : agentDef
                          ? "rounded-tl-sm border text-white/85"
                          : "rounded-tl-sm border border-white/10 bg-black/30 text-white/75 whitespace-pre-wrap"
                    }`}
                    style={
                      agentDef
                        ? {
                            borderColor: `rgba(${agentDef.rgb}, 0.28)`,
                            background: `rgba(${agentDef.rgb}, 0.07)`,
                          }
                        : undefined
                    }
                  >
                    {isUser ? m.content : <ChatMarkdown content={m.content} />}
                  </div>
                  {canApply && (
                    <button
                      type="button"
                      onClick={() => onApplyChange!(m.askQuestion!, m.content)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300 transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/15 hover:text-emerald-200"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Apply as code change
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        <AnimatePresence>
          {isBusy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 pl-2 text-xs text-white/40"
            >
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40 [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40 [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/40" />
              </span>
              <span className="truncate font-mono">{statusLine || "thinking…"}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="border-t border-white/5 p-3">
        <div className="mb-2 inline-flex rounded-xl border border-white/10 bg-black/30 p-0.5">
          <ModeButton
            active={mode === "code"}
            onClick={() => onModeChange("code")}
            icon={<Code2 className="h-3.5 w-3.5" />}
            label="Code"
            disabled={isBusy}
          />
          <ModeButton
            active={mode === "ask"}
            onClick={() => onModeChange("ask")}
            icon={<MessageCircleQuestion className="h-3.5 w-3.5" />}
            label="Ask"
            disabled={isBusy}
          />
        </div>
        <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-black/30 p-2">
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder={
              mode === "code"
                ? "e.g. make the buttons rounded and blue"
                : "e.g. what does the JS file do?"
            }
            className="max-h-32 min-h-[2.25rem] w-full resize-none bg-transparent px-2 py-1.5 text-sm text-white placeholder:text-white/30 focus:outline-none"
          />
          {isBusy ? (
            <button
              onClick={onStop}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
              aria-label="Stop"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!value.trim()}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-black transition-opacity disabled:opacity-30"
              aria-label="Send"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AgentActivityBubble({ agent, content }: { agent: AgentId; content: string }) {
  const def = AGENT_BY_ID[agent];
  const Icon = def.icon;

  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-start gap-2"
    >
      <div
        className="grid h-6 w-6 shrink-0 place-items-center rounded-md border"
        style={{
          borderColor: `rgba(${def.rgb}, 0.45)`,
          background: `rgba(${def.rgb}, 0.12)`,
          color: def.hex,
        }}
      >
        <Icon className="h-3 w-3" />
      </div>
      <div
        className="rounded-xl border px-3 py-1.5 text-xs leading-relaxed"
        style={{
          borderColor: `rgba(${def.rgb}, 0.25)`,
          background: `rgba(${def.rgb}, 0.08)`,
          color: def.hex,
        }}
      >
        <span className="font-medium">{def.name}</span>
        <span className="text-white/30"> · </span>
        <span style={{ color: `rgba(${def.rgb}, 0.95)` }}>{content}</span>
      </div>
    </motion.div>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
        active ? "bg-white/10 text-white" : "text-white/45 hover:text-white/70"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
