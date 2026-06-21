# Graze Code — Frontend

A fluid, dark, humanistic UI for the AI multi-agent website builder.
Built with **Next.js (App Router)**, **Tailwind CSS**, **Framer Motion**, and
**Lucide** icons.

## Run it

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:3000**, type what you want to build, and watch the crew
(Architect → Coder → Reviewer → Git Master) plan, code, review and ship it with
heavy motion design and a live file tree + preview.

> The workflow on this page is a **scripted simulation** for the UI showcase.
> To wire it to the real CrewAI backend (`../app.py`), replace the timer-driven
> state machine in `app/page.tsx` with calls to your API / a streaming endpoint.

## Structure

```
app/
  layout.tsx        # fonts, metadata, root shell
  page.tsx          # bento layout + the live workflow state machine
  globals.css       # theme, scrollbars, gradient/grid utilities
components/
  PromptInput.tsx   # massive glowing input
  AgentCard.tsx     # expressive per-agent status card
  FileTree.tsx      # live workspace file tree
  PreviewPanel.tsx  # faux-browser live preview
  BackgroundAura.tsx# ambient gradient that reacts to the active agent
lib/
  agents.ts         # agent definitions, accent colors, scripted copy
```

## Customizing

- **Agent colors / copy** live in `lib/agents.ts`.
- **Animations** are defined in `tailwind.config.js` (keyframes) and inline via
  Framer Motion springs.
- **Pacing** of the simulation: `STEP_DURATION_MS` / `LINE_INTERVAL_MS` in
  `lib/agents.ts`.
