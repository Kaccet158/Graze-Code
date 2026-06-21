"""
Graze Code — Streamlit UI
=========================

A sleek Streamlit front-end for the multi-agent website builder. All the heavy
lifting (agents, tools, git, per-project folders) lives in core.py and is shared
with the FastAPI backend (server.py) that powers the Next.js UI.

Run with:
    streamlit run app.py
"""

from __future__ import annotations

import queue
import threading
import traceback
from pathlib import Path
from typing import Any

import streamlit as st

import core
from core import Event, WORKSPACE_DIR, MODELS, build_and_run, ensure_workspace


# Canonical agent id -> (display name, role label).
AGENT_DISPLAY = {
    "supervisor": ("Supervisor", "Project Manager"),
    "brand": ("Brand", "Copywriter"),
    "architect": ("Architect", "Tech Lead"),
    "coder": ("Coder", "Frontend Developer"),
    "reviewer": ("Reviewer", "QA Engineer"),
    "git": ("Git Master", "Release Engineer"),
    "system": ("System", "Crew"),
}

AGENT_ROSTER = [
    ("supervisor", MODELS["supervisor"]),
    ("brand", MODELS["brand"]),
    ("architect", MODELS["architect"]),
    ("coder", MODELS["coder"]),
    ("reviewer", MODELS["reviewer"]),
    ("git", MODELS["git_master"]),
]


def run_build_in_thread(user_input: str, status_queue: "queue.Queue[Event]", result_box: dict[str, Any]) -> None:
    """Worker thread: runs the crew, streaming events into status_queue."""
    try:
        result = build_and_run(user_input, emitter=status_queue.put)
        result_box.update(result)
    except Exception as exc:  # noqa: BLE001
        result_box["error"] = f"{exc}\n\n{traceback.format_exc()}"
        status_queue.put({"type": "error", "agent": "system", "message": str(exc)})
    finally:
        result_box["done"] = True


def render_sidebar(history: list[Event]) -> None:
    st.sidebar.title("Agent Crew")
    st.sidebar.caption(f"Sandbox: `{WORKSPACE_DIR}`")

    last_by_agent = {h["agent"]: h["message"] for h in history}
    active_agent = history[-1]["agent"] if history else None

    for agent_id, model in AGENT_ROSTER:
        name, title = AGENT_DISPLAY[agent_id]
        icon = "🟢" if agent_id == active_agent else "⚪"
        st.sidebar.markdown(f"**{icon} {name}** — _{title}_")
        st.sidebar.caption(last_by_agent.get(agent_id, "idle"))
        st.sidebar.caption(f"`{model.replace('openrouter/', '')}`")
        st.sidebar.divider()

    if history:
        with st.sidebar.expander("Full activity log", expanded=False):
            for h in history[-50:]:
                name = AGENT_DISPLAY.get(h["agent"], (h["agent"], ""))[0]
                st.write(f"`{h.get('time','')}` **{name}**: {h['message']}")

    _render_previous_projects()


def _render_previous_projects() -> None:
    if not WORKSPACE_DIR.exists():
        return
    projects = sorted(
        (p for p in WORKSPACE_DIR.iterdir() if p.is_dir() and p.name != ".git"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    if not projects:
        return
    st.sidebar.divider()
    with st.sidebar.expander(f"Saved projects ({len(projects)})", expanded=False):
        for p in projects:
            n_files = sum(1 for f in p.rglob("*") if f.is_file())
            st.write(f"📁 **{p.name}** — {n_files} files")


def main() -> None:
    st.set_page_config(page_title="Graze Code", page_icon="🛠️", layout="wide")

    if "history" not in st.session_state:
        st.session_state.history = []
    if "result" not in st.session_state:
        st.session_state.result = None

    st.title("🛠️ Graze Code — Multi-Agent Website Builder")
    st.markdown(
        "Describe the website you want. A crew of AI agents will **plan**, "
        "**code**, and **commit** it for you — each build in its own folder."
    )

    if not core.has_api_key():
        st.error(
            "No valid `OPENROUTER_API_KEY` found. Copy `.env.example` to `.env` "
            "and add your key from https://openrouter.ai/keys, then restart."
        )

    render_sidebar(st.session_state.history)

    user_input = st.text_area(
        "Your task",
        placeholder="e.g. Build a developer portfolio with a hover effect on buttons.",
        height=120,
    )

    start = st.button(
        "🚀 Start Agent Workflow",
        type="primary",
        use_container_width=True,
        disabled=not core.has_api_key(),
    )

    if start:
        if not user_input.strip():
            st.warning("Please describe the website you want to build first.")
            st.stop()

        st.session_state.history = []
        st.session_state.result = None
        ensure_workspace()

        status_queue: "queue.Queue[Event]" = queue.Queue()
        result_box: dict[str, Any] = {"done": False}
        worker = threading.Thread(
            target=run_build_in_thread,
            args=(user_input, status_queue, result_box),
            daemon=True,
        )
        worker.start()

        status_placeholder = st.empty()
        with st.spinner("The crew is working..."):
            while not result_box.get("done") or not status_queue.empty():
                drained = False
                while not status_queue.empty():
                    st.session_state.history.append(status_queue.get_nowait())
                    drained = True
                if drained and st.session_state.history:
                    latest = st.session_state.history[-1]
                    name = AGENT_DISPLAY.get(latest["agent"], (latest["agent"], ""))[0]
                    status_placeholder.info(f"**{name}**: {latest['message']}")
                worker.join(timeout=0.4)

        st.session_state.result = result_box
        st.rerun()

    result = st.session_state.result
    if result:
        if result.get("error"):
            st.error("The workflow failed.")
            with st.expander("Error details"):
                st.code(result["error"])
        elif result.get("output"):
            st.success("Workflow complete!")
            project_dir = Path(result.get("project_dir", str(WORKSPACE_DIR)))
            if result.get("project_name"):
                st.caption(f"📁 Saved in its own folder: `{project_dir.name}`")

            st.subheader("Final report")
            st.markdown(result["output"])

            files = result.get("files") or core.list_project_files(project_dir)
            if files:
                st.subheader(f"Files in `{project_dir.name}`")
                for f in files:
                    st.markdown(f"- `{f}`")
                st.code(f"cd {project_dir}\npython3 -m http.server 8000", language="bash")


if __name__ == "__main__":
    main()
