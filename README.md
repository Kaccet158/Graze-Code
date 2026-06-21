# 🛠️ Graze Code — AI Multi-Agent Website Builder

A crew of AI agents that **plan**, **code**, and **commit** a website for you —
driven by a fluid, dark **Next.js** UI and a **FastAPI** backend, with all the
agent logic shared in one Python engine.

| Agent | Role | Model (via OpenRouter) |
|-------|------|------------------------|
| Supervisor / PM | Summarizes the task & final status | `deepseek/deepseek-v4-pro` |
| Architect / Tech Lead | Breaks the goal into file-level steps | `xiaomi/mimo-v2.5-pro` |
| Coder / Frontend Dev | Writes & saves HTML/CSS/JS | `deepseek/deepseek-v4-flash` |
| Git Master | Stages & commits the changes | `meta-llama/llama-3.3-70b-instruct` |

Pipeline (`Process.sequential`): `Brief → Plan → Code → Commit → Report`.

## Architecture

```
core.py        # Shared engine: agents, sandboxed tools, git, per-project folders
server.py      # FastAPI backend -> streams live agent events (SSE) to the UI
app.py         # Optional Streamlit UI (same engine, no Node needed)
frontend/      # Next.js + Tailwind + Framer Motion UI (talks to server.py)
workspace_project/   # Each build gets its own dated subfolder + one git repo
```

The browser opens the **Next.js UI** (`:3000`), which calls the **FastAPI**
backend (`:8000`). The backend runs the real CrewAI crew and streams every
agent step live; finished sites are served back for a real in-app preview.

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
2. Hit **Start** (or ⌘/Ctrl+Enter).
3. Watch the agent cards glow and stream live status; files appear in the tree.
4. When the crew ships, the **real generated site** loads in the preview pane.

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
