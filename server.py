"""
Graze Code — FastAPI backend
============================

Bridges the Next.js UI to the real CrewAI multi-agent engine in core.py.

Endpoints:
    GET  /api/health            -> liveness + whether an API key is configured
    GET  /api/projects          -> list of saved build folders
    GET  /api/file              -> raw contents of one file (code viewer)
    GET  /api/diff              -> diff of the latest commit (optionally scoped)
    POST /api/build             -> SSE stream: build a NEW site from a prompt
    POST /api/chat              -> SSE stream: iterate on an EXISTING project
    GET  /preview/<folder>/...  -> serves the actual generated website files

Both streaming endpoints support cancellation: if the client disconnects (e.g.
the user hits Stop), the running crew is asked to stop at its next step.

Run with:
    uvicorn server:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import asyncio
import json
import os
import queue
import threading
from typing import Any, Callable

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import core
from core import WORKSPACE_DIR, build_and_run, ensure_workspace, run_chat


app = FastAPI(title="Graze Code API", version="2.0.0")

_origins = os.getenv(
    "FRONTEND_ORIGIN",
    "http://localhost:3000,http://127.0.0.1:3000",
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve generated sites so the UI can show a real live preview in an iframe.
ensure_workspace()
app.mount("/preview", StaticFiles(directory=str(WORKSPACE_DIR), html=True), name="preview")


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------


class BuildRequest(BaseModel):
    prompt: str


class ChatMessage(BaseModel):
    role: str = "user"
    content: str = ""


class ChatRequest(BaseModel):
    project_name: str
    message: str
    history: list[ChatMessage] = []
    mode: str = "code"  # "code" edits & commits, "ask" answers read-only


# ---------------------------------------------------------------------------
# SSE helpers
# ---------------------------------------------------------------------------


def _sse(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload)}\n\n"


async def _run_stream(request: Request, runner: Callable[[Any, threading.Event], Any]):
    """Generic SSE runner: executes `runner(emitter, cancel)` in a thread and
    streams its events, cancelling cooperatively if the client disconnects."""
    if not core.has_api_key():
        yield _sse(
            {
                "type": "error",
                "agent": "system",
                "message": "OPENROUTER_API_KEY is not configured on the server.",
            }
        )
        return

    events: "queue.Queue[dict[str, Any]]" = queue.Queue()
    result_box: dict[str, Any] = {}
    cancel = threading.Event()
    SENTINEL = {"__done__": True}

    def worker() -> None:
        try:
            result_box["result"] = runner(events.put, cancel)
        except Exception as exc:  # noqa: BLE001
            result_box["error"] = str(exc)
            events.put({"type": "error", "agent": "system", "message": str(exc)})
        finally:
            events.put(SENTINEL)

    threading.Thread(target=worker, daemon=True).start()
    yield _sse({"type": "status", "agent": "system", "message": "Connected. Working…"})

    while True:
        # Stop the crew if the user navigated away / hit Stop.
        if await request.is_disconnected():
            cancel.set()
            break
        try:
            event = events.get_nowait()
        except queue.Empty:
            await asyncio.sleep(0.05)
            continue
        if event is SENTINEL:
            break
        yield _sse(event)

    result = result_box.get("result")
    if result:
        if result.get("cancelled"):
            yield _sse({"type": "error", "agent": "system", "message": "Cancelled."})
            return
        done: dict[str, Any] = {"type": "done", **result}
        if result.get("project_name"):
            done["preview_url"] = f"/preview/{result['project_name']}/index.html"
        yield _sse(done)
    elif "error" not in result_box:
        yield _sse({"type": "error", "agent": "system", "message": "Unknown error."})


def _stream_response(gen) -> StreamingResponse:
    return StreamingResponse(
        gen,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "has_api_key": core.has_api_key()}


@app.get("/api/projects")
def projects() -> dict[str, Any]:
    if not WORKSPACE_DIR.exists():
        return {"projects": []}
    items = []
    for p in sorted(
        (d for d in WORKSPACE_DIR.iterdir() if d.is_dir() and d.name != ".git"),
        key=lambda d: d.stat().st_mtime,
        reverse=True,
    ):
        items.append(
            {
                "name": p.name,
                "files": core.list_project_files(p),
                "preview_url": f"/preview/{p.name}/index.html",
            }
        )
    return {"projects": items}


@app.get("/api/file")
def get_file(project: str, path: str) -> dict[str, Any]:
    try:
        content = core.read_project_file(project, path)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found.")
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"project": project, "path": path, "content": content}


@app.get("/api/diff")
def get_diff(project: str | None = None) -> dict[str, Any]:
    return {"project": project, "diff": core.last_commit_diff(project)}


@app.post("/api/build")
async def build(req: BuildRequest, request: Request) -> StreamingResponse:
    prompt = req.prompt
    return _stream_response(
        _run_stream(request, lambda emit, cancel: build_and_run(prompt, emit, cancel))
    )


@app.post("/api/chat")
async def chat(req: ChatRequest, request: Request) -> StreamingResponse:
    history = [m.model_dump() for m in req.history]
    mode = "ask" if req.mode == "ask" else "code"
    return _stream_response(
        _run_stream(
            request,
            lambda emit, cancel: run_chat(
                req.project_name, req.message, history, emit, cancel, mode
            ),
        )
    )
