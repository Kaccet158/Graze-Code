/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Core surface palette - pitch black with barely-there panels.
        ink: {
          950: "#000000",
          900: "#0a0a0a",
          850: "#0d0d0d",
          800: "#111111",
          700: "#161616",
        },
        // Per-agent accent colors.
        supervisor: "#06b6d4", // cyan
        brand: "#ec4899", // pink
        architect: "#3b82f6", // blue
        coder: "#10b981", // emerald
        reviewer: "#f59e0b", // amber
        git: "#a855f7", // violet
        advisor: "#6366f1", // indigo
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      letterSpacing: {
        tightest: "-0.04em",
      },
      borderRadius: {
        "2xl": "1rem",
        "3xl": "1.5rem",
      },
      keyframes: {
        // Slow, organic gradient drift for the ambient background.
        "aurora-drift": {
          "0%, 100%": { transform: "translate3d(-5%, -5%, 0) scale(1)" },
          "50%": { transform: "translate3d(5%, 5%, 0) scale(1.15)" },
        },
        // Soft breathing glow for active agents.
        breathe: {
          "0%, 100%": { opacity: "0.55", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.04)" },
        },
        // Caret blink for streaming terminal text.
        blink: {
          "0%, 49%": { opacity: "1" },
          "50%, 100%": { opacity: "0" },
        },
        // Shimmer sweep across skeletons / loading bars.
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
        // Slow vertical bob for floating elements.
        float: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "aurora-drift": "aurora-drift 18s ease-in-out infinite",
        breathe: "breathe 3.2s ease-in-out infinite",
        blink: "blink 1.1s step-end infinite",
        shimmer: "shimmer 2s infinite",
        float: "float 6s ease-in-out infinite",
      },
      backgroundImage: {
        "grid-faint":
          "linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(255,255,255,0.06), 0 8px 40px -12px rgba(0,0,0,0.8)",
      },
    },
  },
  plugins: [],
};
