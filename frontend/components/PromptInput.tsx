"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Sparkles, Square } from "lucide-react";

interface PromptInputProps {
  onSubmit: (value: string) => void;
  onStop: () => void;
  isRunning: boolean;
}

const SUGGESTIONS = [
  "A developer portfolio with glowing hover buttons",
  "A minimalist SaaS landing page, dark theme",
  "A photographer's gallery with smooth fade-ins",
];

export default function PromptInput({ onSubmit, onStop, isRunning }: PromptInputProps) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);

  const submit = () => {
    const v = value.trim();
    if (!v || isRunning) return;
    onSubmit(v);
  };

  return (
    <div className="relative w-full">
      {/* Animated aura behind the input — intensifies on focus. */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute -inset-6 rounded-[2rem] blur-2xl"
        animate={{
          opacity: focused ? 0.55 : 0.22,
          scale: focused ? 1.02 : 1,
        }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
        style={{
          background:
            "conic-gradient(from 120deg at 50% 50%, rgba(59,130,246,0.35), rgba(168,85,247,0.30), rgba(16,185,129,0.30), rgba(245,158,11,0.25), rgba(59,130,246,0.35))",
        }}
      />

      <motion.div
        layout
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-900/80 backdrop-blur-xl"
        animate={{
          boxShadow: focused
            ? "0 0 0 1px rgba(255,255,255,0.14), 0 30px 80px -30px rgba(120,120,255,0.45)"
            : "0 0 0 1px rgba(255,255,255,0.06), 0 20px 60px -30px rgba(0,0,0,0.9)",
        }}
        transition={{ type: "spring", stiffness: 150, damping: 22 }}
      >
        <div className="flex items-start gap-3 p-4 sm:p-5">
          <div className="mt-2 hidden sm:block">
            <motion.div
              animate={{ rotate: isRunning ? 360 : 0 }}
              transition={
                isRunning
                  ? { repeat: Infinity, duration: 6, ease: "linear" }
                  : { duration: 0.4 }
              }
              className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/70"
            >
              <Sparkles className="h-4 w-4" />
            </motion.div>
          </div>

          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
            }}
            rows={2}
            placeholder="Describe the website you want to build…"
            className="max-h-48 min-h-[3.5rem] w-full resize-none bg-transparent text-lg leading-relaxed text-white placeholder:text-white/30 focus:outline-none sm:text-xl"
          />

          <div className="flex items-center self-end">
            <AnimatePresence mode="wait" initial={false}>
              {isRunning ? (
                <motion.button
                  key="stop"
                  type="button"
                  onClick={onStop}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  whileTap={{ scale: 0.9 }}
                  className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white transition-colors hover:bg-white/20"
                  aria-label="Stop"
                >
                  <Square className="h-4 w-4 fill-current" />
                </motion.button>
              ) : (
                <motion.button
                  key="send"
                  type="button"
                  onClick={submit}
                  disabled={!value.trim()}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.92 }}
                  className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-black shadow-lg transition-opacity disabled:cursor-not-allowed disabled:opacity-30"
                  aria-label="Start build"
                >
                  <ArrowUp className="h-5 w-5" />
                </motion.button>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Footer hint + suggestion chips */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/5 px-4 py-3 sm:px-5">
          <span className="mr-1 text-xs text-white/30">Try</span>
          {SUGGESTIONS.map((s, i) => (
            <motion.button
              key={s}
              type="button"
              onClick={() => setValue(s)}
              disabled={isRunning}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + i * 0.07 }}
              whileHover={{ y: -2 }}
              className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-white/55 transition-colors hover:border-white/20 hover:text-white/80 disabled:opacity-40"
            >
              {s}
            </motion.button>
          ))}
          <span className="ml-auto hidden text-[11px] text-white/25 sm:block">
            ⌘ + Enter to build
          </span>
        </div>
      </motion.div>
    </div>
  );
}
