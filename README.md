# 🛠️ Graze Code — AI Multi-Agent Website Builder

A crew of AI agents that **plan**, **code**, and **commit** a website for you —
driven by a fluid, dark **Next.js** UI and a **FastAPI** backend, with all the
agent logic shared in one Python engine.

| Agent | Role | Model (via OpenRouter) |
|-------|------|------------------------|
| Supervisor / PM | Summarizes the task & final status | `deepseek/deepseek-v4-pro` |
| Brand Strategist / Copywriter | Generates brand voice, real copy, CTAs and assumptions | `google/gemini-2.5-pro` |
| Architect / Tech Lead | Breaks the goal into file-level steps | `xiaomi/mimo-v2.5-pro` |
| Coder / Frontend Dev | Writes, reads & **surgically edits** files | `deepseek/deepseek-v4-flash` |
| Reviewer / QA | Checks the result & fixes small issues | `xiaomi/mimo-v2.5-pro` |
| Git Master | Stages & commits the changes | `meta-llama/llama-3.3-70b-instruct` |

Build pipeline (`Process.sequential`): `Brief → Brand → Plan → Code → Review → Commit → Report`.
Chat pipeline (lighter/faster): `Edit → Commit`.

## ✨ Features

- **Conversational building** — start from a prompt, then keep refining your
  site by chatting ("make the buttons rounded", "add a contact section"). Each
  message reuses the same project folder and re-commits.
- **Humanistic brand layer** — if the user gives a vague prompt, the Brand
  Strategist creates a real creative brief: name, audience, tone of voice,
  hero copy, CTAs, section copy, microcopy and explicit assumptions. This keeps
  generated sites from feeling like empty templates.
- **Real, sandboxed coding** — agents `write`, `read` and **`edit`** files
  (surgical find/replace) confined to the active build folder.
- **Quality loop** — a Reviewer agent inspects the output, checks the copy
  against the brand brief, and fixes small issues before the commit.
- **Live everything** — agent status streams over SSE; the **real generated
  site** renders in an in-app preview; a **code viewer** (Monaco) lets you open
  any file; a **Changes** tab shows the latest commit diff.
- **Project continuity** — every build is its own dated folder; the Projects
  panel lists them all so you can reopen and keep iterating.
- **Stop means stop** — hitting Stop disconnects the stream and the backend
  cancels the running crew at its next step.
- **Cheaper chat** — quick follow-ups use a fast model; full builds use the
  stronger ones. Models live in the `MODELS` dict in `core.py`.

## Architecture

```
core.py        # Shared engine: agents, sandboxed tools, git, per-project folders,
               #   build_and_run() (new site) + run_chat() (iterate on existing)
server.py      # FastAPI backend (endpoints below)
app.py         # Optional Streamlit UI (same engine, no Node needed)
frontend/      # Next.js + Tailwind + Framer Motion UI (talks to server.py)
  components/  #   ChatPanel, CodeViewer (Monaco), DiffView, PreviewPanel,
               #   ProjectsSidebar, FileTree, BackgroundAura, PromptInput
  lib/         #   api.ts (SSE client), agents.ts (agent defs)
workspace_project/   # Each build gets its own dated subfolder + one git repo
```

Backend endpoints:

| Method | Path | Purpose |
|--------|------|---------|
| GET  | `/api/health` | liveness + whether an API key is set |
| GET  | `/api/projects` | list saved build folders |
| GET  | `/api/file?project=&path=` | raw file contents (code viewer) |
| GET  | `/api/diff?project=` | latest commit diff |
| POST | `/api/build` | SSE: build a **new** site from a prompt |
| POST | `/api/chat` | SSE: iterate on an **existing** project |
| GET  | `/preview/<folder>/...` | serves the actual generated site |

The browser opens the **Next.js UI** (`:3000`), which calls the **FastAPI**
backend (`:8000`). The backend runs the real CrewAI crew and streams every
agent step live; finished sites are served back for a real in-app preview.

### Brand intelligence

The Brand Strategist runs before the Architect. Its job is to make sparse
prompts usable by the rest of the crew:

- If the prompt lacks copy, it writes tasteful, non-generic copy.
- If the brand is unclear, it invents a plausible name, audience and voice.
- It produces real hero text, CTAs, section copy and microcopy.
- It states assumptions explicitly so the user can correct them in chat.
- Architect, Coder and Reviewer all receive this creative brief as context.

This is the main quality lever for better generated sites: the Coder is no
longer building around vague placeholders, but around a coherent brand story.

---

## 1. Run the full stack — one command (recommended)

Ships **Python 3.12** in a container (CrewAI doesn't support 3.14 yet), so you
don't touch your host Python. Works with **Docker or Podman** (Fedora ships
Podman).

```bash
cp .env.example .env     # paste your key from https://openrouter.ai/keys
./run.sh                 # builds + runs backend (:8000) AND frontend (:3000)
```

Open **http://localhost:3000**. Ctrl+C stops both. Use `./run.sh --build` to
force a rebuild after changing code/deps.

> Prefer compose? `docker compose up --build` (or `podman-compose up --build`).

---

## 2. Run without containers (dev mode)

Two terminals. The backend needs **Python 3.10–3.13** (NOT 3.14 — install one
with `sudo dnf install python3.12` if needed). The frontend needs **Node 18+**.

```bash
# Terminal 1 — backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # add your OpenRouter key
uvicorn server:app --reload --port 8000

# Terminal 2 — frontend
cd frontend
npm install
cp .env.local.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Open **http://localhost:3000**.

---

## 3. Optional: the simple Streamlit UI (no Node)

Same agents, no frontend build. Needs Python 3.10–3.13.

```bash
source .venv/bin/activate
streamlit run app.py          # http://localhost:8501
# or in a container:  podman build -t graze-streamlit . && podman run --rm -it \
#   -p 8501:8501 --env-file .env \
#   -v "$PWD/workspace_project:/app/workspace_project:z" graze-streamlit
```

---

## 4. Use it

1. Type a request, e.g. *"Build a developer portfolio with hover effects."*
2. Hit **Start** (or ⌘/Ctrl+Enter). Watch the agent strip stream live status;
   files appear and the **real generated site** loads in the Preview tab.
3. **Keep chatting** to refine it — *"make the hero darker"*, *"add a footer"*.
   Each message edits the same project and re-commits.
4. Switch tabs: **Preview** (live site), **Code** (open any file in Monaco),
   **Changes** (the latest commit diff).
5. Use **Projects** (top-right) to reopen any past build and continue the
   conversation. **Stop** cancels a running crew.

---

## 5. Notes

- **Every build gets its own dated subfolder** inside `workspace_project/`
  (e.g. `2026-06-21_15-30-12_dev-portfolio/`), so previous projects are never
  overwritten or deleted.
- All file/git operations are **sandboxed** to the active build folder (path
  traversal is rejected). The workspace is auto-`git init`-ed on first run.
- The agents use paid OpenRouter models (no `:free` tiers). Change them in the
  `MODELS` dict at the top of `core.py`.
- `NEXT_PUBLIC_API_URL` (frontend) must point at the backend. `./run.sh` and
  Docker set it automatically.

---

## 6. Roadmap

Implemented above: conversational iteration, the Brand Strategist / Copywriter
layer, surgical `edit_file_tool`, the Reviewer QA loop, Monaco code viewer,
per-commit diffs, the projects panel, real build cancellation, and a cheaper
chat model.

Still on the list (larger, deliberately deferred):

- **True token streaming** — currently we stream agent *status lines* and files
  as they're written. Streaming raw LLM tokens (typing the code live) needs
  deeper CrewAI/LiteLLM callback wiring and is version-sensitive.
- **Browser-error feedback loop** — capture runtime console errors from the
  preview iframe and feed them back to the Coder/Reviewer automatically.
- **Framework mode (Vite/React)** — beyond static HTML/CSS/JS: scaffold a real
  React app, run `npm install` + a dev server inside the sandbox, and proxy it
  into the preview. This is a meaningful infra addition (container networking,
  process management) and is intentionally a separate milestone.
