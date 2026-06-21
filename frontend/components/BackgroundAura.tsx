"use client";

import { motion } from "framer-motion";

interface BackgroundAuraProps {
  /** RGB triplet of the currently active agent, or null when idle. */
  activeRgb: string | null;
}

/**
 * Slow, organic ambient background. Two drifting blobs tint themselves toward
 * the active agent's accent color, so the whole room "feels" the current step.
 */
export default function BackgroundAura({ activeRgb }: BackgroundAuraProps) {
  const base = activeRgb ?? "120, 120, 140";

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Pitch-black canvas */}
      <div className="absolute inset-0 bg-ink-950" />

      {/* Faint grid, masked toward the center */}
      <div className="absolute inset-0 bg-grid mask-radial opacity-60" />

      {/* Primary drifting aura */}
      <motion.div
        className="absolute left-1/2 top-[-10%] h-[60vh] w-[60vh] -translate-x-1/2 rounded-full blur-[120px] animate-aurora-drift"
        animate={{ background: `radial-gradient(circle, rgba(${base}, 0.22), transparent 70%)` }}
        transition={{ duration: 1.6, ease: "easeInOut" }}
      />

      {/* Secondary, offset aura for depth */}
      <motion.div
        className="absolute bottom-[-15%] right-[5%] h-[50vh] w-[50vh] rounded-full blur-[120px] animate-aurora-drift"
        style={{ animationDelay: "-7s" }}
        animate={{ background: `radial-gradient(circle, rgba(${base}, 0.14), transparent 70%)` }}
        transition={{ duration: 1.6, ease: "easeInOut" }}
      />

      {/* Vignette to keep edges deep black */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.6)_100%)]" />
    </div>
  );
}
