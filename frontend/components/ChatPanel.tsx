"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Sparkles, User } from "lucide-react";
import type { ChatMessage } from "@/lib/api";

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  onStop: () => void;
  isBusy: boolean;
  /** Live "thinking" line shown while an agent works. */
  statusLine?: string;
}

export default function ChatPanel({
  messages,
  onSend,
  onStop,
  isBusy,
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
        <p className="text-xs text-white/35">Ask for changes — the crew edits & re-commits.</p>
      </div>

      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto scrollbar-soft px-4 py-4">
        <AnimatePresence initial={false}>
          {messages.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : ""}`}
            >
              <div
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border ${
                  m.role === "user"
                    ? "border-white/10 bg-white/10 text-white"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                }`}
              >
                {m.role === "user" ? <User className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
              </div>
              <div
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "rounded-tr-sm bg-white/10 text-white"
                    : "rounded-tl-sm border border-white/10 bg-black/30 text-white/75"
                }`}
              >
                {m.content}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        <AnimatePresence>
          {isBusy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2 pl-9 text-xs text-white/40"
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
            placeholder="e.g. make the buttons rounded and blue"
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
