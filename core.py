"""
Graze Code — shared multi-agent engine
=======================================

All the CrewAI logic (config, models, sandboxed tools, agents, tasks, and the
build runner) lives here so BOTH front-ends can reuse it without duplication:

    * app.py     -> Streamlit UI
    * server.py  -> FastAPI backend for the Next.js UI

Live progress is delivered through an "emitter" callback set per run via a
ContextVar, so concurrent builds stay isolated. Each build is written into its
own dated subfolder inside the workspace so previous projects are never lost.
"""

from __future__ import annotations

import contextvars
import os
import re
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Optional, TypedDict

from dotenv import load_dotenv

from crewai import LLM, Agent, Crew, Process, Task
from crewai.tools import tool

from git import Repo
from git.exc import GitCommandError, InvalidGitRepositoryError


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

load_dotenv()

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY", "")
OPENROUTER_BASE_URL = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")

# Sandbox root: holds ONE git repo and a dedicated subfolder per build.
WORKSPACE_DIR = Path(os.getenv("WORKSPACE_DIR", "./workspace_project")).resolve()

# Model assignment per agent (prefixed with "openrouter/" for LiteLLM routing).
# Paid models only - ":free" tiers are intentionally avoided (unreliable).
MODELS = {
    "supervisor": "openrouter/deepseek/deepseek-v4-pro",
    "brand": "openrouter/google/gemini-2.5-pro",
    "architect": "openrouter/xiaomi/mimo-v2.5-pro",
    "coder": "openrouter/deepseek/deepseek-v4-flash",
    "reviewer": "openrouter/xiaomi/mimo-v2.5-pro",
    "git_master": "openrouter/meta-llama/llama-3.3-70b-instruct",
    # Read-only Q&A on an existing project (Ask mode).
    "advisor": "openrouter/meta-llama/llama-3.3-70b-instruct",
    # Fast model for iterative code edits in chat (Code mode).
    "chat": "openrouter/deepseek/deepseek-v4-flash",
}


def has_api_key() -> bool:
    return bool(OPENROUTER_API_KEY) and not OPENROUTER_API_KEY.startswith("sk-or-paste")


class BuildCancelled(Exception):
    """Raised to cooperatively stop a running crew when the client cancels."""


# ---------------------------------------------------------------------------
# Live event channel (per-run, ContextVar based)
# ---------------------------------------------------------------------------


class Event(TypedDict, total=False):
    type: str  # "status" | "file" | "done" | "error"
    agent: str  # canonical id: supervisor | brand | architect | coder | reviewer | git | advisor | system
    message: str
    file: str
    time: str


Emitter = Callable[[Event], None]

_emitter: contextvars.ContextVar[Optional[Emitter]] = contextvars.ContextVar(
    "graze_emitter", default=None
)
_project_dir: contextvars.ContextVar[Optional[Path]] = contextvars.ContextVar(
    "graze_project_dir", default=None
)
_cancel: contextvars.ContextVar[Optional["threading.Event"]] = contextvars.ContextVar(
    "graze_cancel", default=None
)
_tool_emit_as: contextvars.ContextVar[str] = contextvars.ContextVar(
    "graze_tool_emit_as", default="coder"
)


def check_cancel() -> None:
    """Raise BuildCancelled if this run has been asked to stop."""
    ev = _cancel.get()
    if ev is not None and ev.is_set():
        raise BuildCancelled()


def emit(agent: str, message: str, *, type: str = "status", file: str | None = None) -> None:
    """Send one live event to whatever emitter is bound to this run (if any)."""
    fn = _emitter.get()
    if fn is None:
        return
    event: Event = {
        "type": type,
        "agent": agent,
        "message": message,
        "time": datetime.now().strftime("%H:%M:%S"),
    }
    if file is not None:
        event["file"] = file
    fn(event)


# ---------------------------------------------------------------------------
# Sandbox helpers
# ---------------------------------------------------------------------------


def ensure_workspace() -> Repo:
    """Create the workspace root and initialise its single Git repo if needed."""
    WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
    try:
        return Repo(WORKSPACE_DIR)
    except InvalidGitRepositoryError:
        repo = Repo.init(WORKSPACE_DIR)
        with repo.config_writer() as cfg:
            if not cfg.has_option("user", "name"):
                cfg.set_value("user", "name", "Agent Builder")
            if not cfg.has_option("user", "email"):
                cfg.set_value("user", "email", "agent@localhost")
        return repo


def _slugify(text: str, max_len: int = 40) -> str:
    """Turn a free-text prompt into a short, filesystem-safe folder slug."""
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    text = text[:max_len].strip("-")
    return text or "site"


def new_project_dir(user_input: str) -> Path:
    """Create a fresh, uniquely named build folder and bind it to this run."""
    ensure_workspace()
    stamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
    project = WORKSPACE_DIR / f"{stamp}_{_slugify(user_input)}"
    project.mkdir(parents=True, exist_ok=True)
    _project_dir.set(project)
    return project


def active_project_dir() -> Path:
    """Return the current build folder, falling back to the workspace root."""
    return _project_dir.get() or WORKSPACE_DIR


def _safe_path(filename: str) -> Path:
    """Resolve `filename` inside the active build folder, blocking traversal."""
    base = active_project_dir()
    cleaned = filename.strip().lstrip("/")
    prefix = base.name + "/"
    if cleaned.startswith(prefix):
        cleaned = cleaned[len(prefix):]
    candidate = (base / cleaned).resolve()
    if base not in candidate.parents and candidate != base:
        raise ValueError(f"Refused: '{filename}' is outside the build folder ({base}).")
    return candidate


def list_project_files(project: Path) -> list[str]:
    """Relative file paths inside a build folder (excluding git internals)."""
    if not project.exists():
        return []
    return sorted(
        p.relative_to(project).as_posix()
        for p in project.rglob("*")
        if p.is_file() and ".git" not in p.parts
    )


def resolve_project(name: str) -> Path:
    """Resolve an existing build folder by name, blocking path traversal."""
    candidate = (WORKSPACE_DIR / name).resolve()
    if WORKSPACE_DIR not in candidate.parents:
        raise ValueError(f"Refused: '{name}' is outside the workspace.")
    if not candidate.is_dir():
        raise FileNotFoundError(f"Project '{name}' not found.")
    return candidate


def read_project_file(name: str, relpath: str) -> str:
    """Read a single file from a named project (used by the code viewer)."""
    base = resolve_project(name)
    cleaned = relpath.strip().lstrip("/")
    candidate = (base / cleaned).resolve()
    if base not in candidate.parents and candidate != base:
        raise ValueError("Refused: path is outside the project.")
    if ".git" in candidate.parts:
        raise ValueError("Refused: git internals are not readable.")
    return candidate.read_text(encoding="utf-8")


def last_commit_diff(project_name: str | None = None) -> str:
    """Return the diff of the most recent commit, optionally scoped to a folder."""
    try:
        repo = ensure_workspace()
        if not repo.head.is_valid():
            return ""
        args = ["HEAD~1", "HEAD"] if len(list(repo.iter_commits(max_count=2))) > 1 else ["HEAD"]
        if len(args) == 1:
            # First commit: diff against the empty tree.
            empty = repo.git.hash_object("-t", "tree", "/dev/null")
            cmd = [empty, "HEAD"]
        else:
            cmd = args
        if project_name:
            return repo.git.diff(*cmd, "--", project_name)
        return repo.git.diff(*cmd)
    except Exception:  # noqa: BLE001
        return ""


# ---------------------------------------------------------------------------
# Custom tools (crewai.tools + GitPython)
# ---------------------------------------------------------------------------


@tool("write_file_tool")
def write_file_tool(filename: str, content: str) -> str:
    """Save a file inside this build's folder. Args: filename (relative path
    such as 'index.html' or 'css/style.css') and content (the full file text).
    Creates parent folders automatically. Returns a confirmation string."""
    try:
        path = _safe_path(filename)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        rel = path.relative_to(active_project_dir()).as_posix()
        emit("coder", f"Wrote {rel} ({len(content)} bytes)", type="file", file=rel)
        return f"OK: saved '{rel}' ({len(content)} bytes)."
    except Exception as exc:  # noqa: BLE001 - surfaced back to the agent
        return f"ERROR writing '{filename}': {exc}"


@tool("read_file_tool")
def read_file_tool(filename: str) -> str:
    """Read a file from this build's folder. Arg: filename (relative path).
    Returns the file contents, or an error message if it does not exist."""
    try:
        path = _safe_path(filename)
        if not path.exists():
            return f"ERROR: '{filename}' does not exist."
        emit(_tool_emit_as.get(), f"Read {filename}")
        return path.read_text(encoding="utf-8")
    except Exception as exc:  # noqa: BLE001
        return f"ERROR reading '{filename}': {exc}"


@tool("edit_file_tool")
def edit_file_tool(filename: str, find: str, replace: str) -> str:
    """Make a surgical edit to an existing file: replace the FIRST exact
    occurrence of `find` with `replace`. Prefer this over rewriting whole files
    so changes stay small and diffs stay clean. Args: filename (relative path),
    find (exact text to locate), replace (new text)."""
    try:
        path = _safe_path(filename)
        if not path.exists():
            return f"ERROR: '{filename}' does not exist. Use write_file_tool to create it."
        text = path.read_text(encoding="utf-8")
        if find not in text:
            return (
                f"ERROR: the `find` text was not found in '{filename}'. "
                "Read the file first and copy the exact snippet."
            )
        path.write_text(text.replace(find, replace, 1), encoding="utf-8")
        rel = path.relative_to(active_project_dir()).as_posix()
        emit("coder", f"Edited {rel}", type="file", file=rel)
        return f"OK: edited '{rel}'."
    except Exception as exc:  # noqa: BLE001
        return f"ERROR editing '{filename}': {exc}"


@tool("git_status_tool")
def git_status_tool() -> str:
    """Return the current `git status` of the workspace repository.
    Takes no arguments."""
    try:
        repo = ensure_workspace()
        status = repo.git.status()
        emit("git", "Checked git status")
        return status
    except Exception as exc:  # noqa: BLE001
        return f"ERROR running git status: {exc}"


@tool("git_commit_tool")
def git_commit_tool(commit_message: str) -> str:
    """Stage all changes (git add .) and commit them. Arg: commit_message
    (a concise, meaningful message). Returns the new commit hash."""
    try:
        repo = ensure_workspace()
        repo.git.add(A=True)
        if not repo.git.diff("--cached", "--name-only"):
            return "Nothing to commit (working tree clean)."
        commit = repo.index.commit(commit_message)
        emit("git", f"Committed: {commit_message}")
        return f"OK: committed as {commit.hexsha[:8]} - '{commit_message}'."
    except GitCommandError as exc:
        return f"ERROR during commit: {exc}"
    except Exception as exc:  # noqa: BLE001
        return f"ERROR during commit: {exc}"


@tool("git_revert_tool")
def git_revert_tool() -> str:
    """Discard ALL changes since the last commit: runs `git reset --hard`
    and `git clean -fd`. Use only to recover from a broken state.
    Takes no arguments."""
    try:
        repo = ensure_workspace()
        if repo.head.is_valid():
            repo.git.reset("--hard")
        repo.git.clean("-fd")
        emit("git", "Reverted workspace to last commit")
        return "OK: workspace reverted (reset --hard + clean -fd)."
    except Exception as exc:  # noqa: BLE001
        return f"ERROR during revert: {exc}"


# ---------------------------------------------------------------------------
# Agents
# ---------------------------------------------------------------------------


def make_llm(model: str) -> LLM:
    """Build a CrewAI LLM pointed at OpenRouter."""
    return LLM(
        model=model,
        base_url=OPENROUTER_BASE_URL,
        api_key=OPENROUTER_API_KEY,
        temperature=0.4,
    )


def build_agents() -> dict[str, Agent]:
    """Create the four specialised agents with their dedicated models."""
    supervisor = Agent(
        role="Supervisor / Project Manager",
        goal="Clarify the user's intent and report the final outcome clearly.",
        backstory=(
            "A pragmatic project manager who turns vague requests into crisp "
            "goals and communicates progress to stakeholders in plain language."
        ),
        llm=make_llm(MODELS["supervisor"]),
        verbose=True,
        allow_delegation=False,
    )

    brand = Agent(
        role="Brand Strategist / Copywriter",
        goal=(
            "Turn sparse user prompts into a human, coherent creative brief "
            "with real copy, tone of voice, section messaging and CTA language."
        ),
        backstory=(
            "A human-centered brand strategist and senior copywriter who can "
            "infer tasteful defaults when the user gives only a rough idea. "
            "They avoid generic phrases like 'Welcome to our website' and make "
            "small projects feel like real brands with audience, voice, story "
            "and useful microcopy."
        ),
        llm=make_llm(MODELS["brand"]),
        verbose=True,
        allow_delegation=False,
    )

    architect = Agent(
        role="Architect / Tech Lead",
        goal="Decompose the goal into precise, file-level implementation steps.",
        backstory=(
            "A senior front-end tech lead who plans the exact files, structure "
            "and styling approach for a website but never writes the code."
        ),
        llm=make_llm(MODELS["architect"]),
        verbose=True,
        allow_delegation=False,
    )

    coder = Agent(
        role="Coder / Frontend Developer",
        goal="Implement the architect's plan and save every file to disk.",
        backstory=(
            "A meticulous front-end developer who writes clean HTML, CSS and JS, "
            "reads existing files before changing them, and prefers small, "
            "surgical edits using edit_file_tool over rewriting whole files."
        ),
        llm=make_llm(MODELS["coder"]),
        tools=[write_file_tool, read_file_tool, edit_file_tool],
        verbose=True,
        allow_delegation=False,
    )

    reviewer = Agent(
        role="Reviewer / QA Engineer",
        goal="Catch bugs and rough edges, then fix small issues directly.",
        backstory=(
            "A sharp front-end reviewer who reads the generated files, checks "
            "for broken links/markup, missing assets, accessibility and polish, "
            "and fixes minor problems in place with edit_file_tool."
        ),
        llm=make_llm(MODELS["reviewer"]),
        tools=[read_file_tool, edit_file_tool, write_file_tool],
        verbose=True,
        allow_delegation=False,
    )

    git_master = Agent(
        role="Git Master",
        goal="Version the finished work with a clear, conventional commit.",
        backstory=(
            "A release engineer who inspects the repository and records progress "
            "with meaningful commit messages."
        ),
        llm=make_llm(MODELS["git_master"]),
        tools=[git_status_tool, git_commit_tool, git_revert_tool],
        verbose=True,
        allow_delegation=False,
    )

    return {
        "supervisor": supervisor,
        "brand": brand,
        "architect": architect,
        "coder": coder,
        "reviewer": reviewer,
        "git_master": git_master,
    }


def build_chat_agents() -> dict[str, Agent]:
    """Lighter, faster crew for iterating on an EXISTING project via chat."""
    editor = Agent(
        role="Coder / Frontend Developer",
        goal="Apply the user's requested change to the existing site precisely.",
        backstory=(
            "A fast, careful front-end developer. Always reads the relevant file "
            "first, then makes the smallest possible edit with edit_file_tool "
            "(or write_file_tool for new files). Never rewrites unrelated code."
        ),
        llm=make_llm(MODELS["chat"]),
        tools=[read_file_tool, edit_file_tool, write_file_tool],
        verbose=True,
        allow_delegation=False,
    )

    git_master = Agent(
        role="Git Master",
        goal="Commit the change with a clear message.",
        backstory="A release engineer who records each change as a tidy commit.",
        llm=make_llm(MODELS["git_master"]),
        tools=[git_status_tool, git_commit_tool],
        verbose=True,
        allow_delegation=False,
    )

    return {"coder": editor, "git_master": git_master}


# Map a CrewAI agent role string to our canonical agent id.
_ROLE_TO_ID = {
    "supervisor": "supervisor",
    "brand": "brand",
    "copywriter": "brand",
    "architect": "architect",
    "coder": "coder",
    "reviewer": "reviewer",
    "git": "git",
    "advisor": "advisor",
}


def _role_to_id(role: str | None) -> str:
    if not role:
        return "system"
    low = role.lower()
    for key, value in _ROLE_TO_ID.items():
        if key in low:
            return value
    return "system"


_AGENT_START: dict[str, str] = {
    "supervisor": "Understanding your idea…",
    "brand": "Shaping brand voice & copy…",
    "architect": "Planning structure & layout…",
    "coder": "Writing & editing code…",
    "reviewer": "Reviewing quality & polish…",
    "git": "Committing to git…",
    "advisor": "Reviewing the project…",
}

_AGENT_DONE: dict[str, str] = {
    "supervisor": "Brief & report ready.",
    "brand": "Creative brief complete.",
    "architect": "Structure planned.",
    "coder": "Code changes applied.",
    "reviewer": "QA review complete.",
    "git": "Changes committed.",
    "advisor": "Answer ready.",
}

_TOOL_LABELS: dict[str, str] = {
    "read_file_tool": "Reading a file…",
    "write_file_tool": "Writing a file…",
    "edit_file_tool": "Editing a file…",
    "git_status_tool": "Checking git status…",
    "git_commit_tool": "Committing…",
    "git_revert_tool": "Reverting changes…",
}


def _step_agent_id(step: Any) -> str:
    agent = getattr(step, "agent", None)
    role = getattr(agent, "role", None) if agent else None
    return _role_to_id(role)


def make_crew_callbacks() -> tuple[Any, Any]:
    """Shared task/step callbacks — emit agent-attributed, human-readable status."""
    seen: set[str] = set()

    def task_callback(task_output: Any) -> None:
        role = getattr(getattr(task_output, "agent", None), "role", None)
        aid = _role_to_id(role)
        emit(aid, _AGENT_DONE.get(aid, "Task complete."))

    def step_callback(step: Any) -> None:
        check_cancel()
        aid = _step_agent_id(step)
        if aid != "system" and aid not in seen:
            seen.add(aid)
            emit(aid, _AGENT_START.get(aid, "Working…"))

        tool_name = getattr(step, "tool", None)
        if tool_name:
            label = _TOOL_LABELS.get(str(tool_name), f"Using {tool_name}…")
            emit(aid if aid != "system" else "coder", label)
            return

        text = getattr(step, "thought", None) or getattr(step, "text", None)
        if text and aid != "system":
            emit(aid, str(text)[:120])

    return task_callback, step_callback


# ---------------------------------------------------------------------------
# Tasks & Crew
# ---------------------------------------------------------------------------


def build_crew(user_input: str, project_name: str) -> Crew:
    agents = build_agents()

    task_brief = Task(
        description=(
            f"Analyze the user prompt: '{user_input}'. "
            "Produce a short, concrete summary of the goal (3-5 bullet points): "
            "what kind of website, key features and the visual style requested."
        ),
        expected_output="A concise bullet-point summary of the project goal.",
        agent=agents["supervisor"],
    )

    task_brand = Task(
        description=(
            "Based on the user's prompt and the Supervisor summary, create a "
            "complete human-centered creative brief for the website. If the user "
            "did not provide copy, invent tasteful, realistic, non-generic copy. "
            "Include: project/brand name, target audience, tone of voice, visual "
            "personality, hero headline, hero subheadline, primary CTA, secondary "
            "CTA, 3-5 section ideas with actual copy, microcopy for buttons/cards/"
            "footer, and assumptions you made. Avoid robotic phrases like "
            "'Welcome to our website', 'Our solutions', or placeholder lorem "
            "ipsum. Make it feel like a real brand."
        ),
        expected_output=(
            "A structured creative brief with real website copy, tone, CTAs, "
            "sections, microcopy and assumptions."
        ),
        agent=agents["brand"],
        context=[task_brief],
    )

    task_plan = Task(
        description=(
            "Based on the Supervisor summary AND the Brand Strategist's creative "
            "brief, write a detailed, step-by-step instruction manual for the "
            "frontend developer. Design the layout around the supplied copy and "
            "tone. Explicitly list every file to create (e.g. index.html, "
            "css/style.css, js/script.js) and describe the content, layout, "
            "visual hierarchy, responsive behavior and interactions. Do NOT "
            "write the actual code."
        ),
        expected_output="A numbered build plan naming each file and its purpose.",
        agent=agents["architect"],
        context=[task_brief, task_brand],
    )

    task_code = Task(
        description=(
            "Execute the architect's plan. Write complete, working HTML/CSS/JS "
            "and save EACH file using write_file_tool. Use SIMPLE relative paths "
            "like 'index.html', 'css/style.css', 'js/script.js' — every file is "
            f"automatically stored inside this build's own folder "
            f"('{project_name}'), so do NOT prefix paths with the folder name. "
            "Always include an 'index.html'. Use the Brand Strategist's actual "
            "copy, CTAs and microcopy — no lorem ipsum and no generic placeholders. "
            "Use modern, responsive markup and implement any requested interactions. "
            "Confirm every file you saved."
        ),
        expected_output="A list of files created with a one-line description each.",
        agent=agents["coder"],
        context=[task_brand, task_plan],
    )

    task_review = Task(
        description=(
            "You are QA. Read the files the Coder produced (use read_file_tool, "
            "starting with index.html). Check for broken or missing references "
            "(CSS/JS/images), invalid markup, obvious accessibility gaps and "
            "rough visual polish. Also check whether the copy feels like a real "
            "brand and matches the Brand Strategist's tone. Fix any SMALL issues "
            "directly with edit_file_tool. Do not redesign — only improve. List "
            "what you checked and any fixes you applied."
        ),
        expected_output="A short QA report listing checks performed and fixes applied.",
        agent=agents["reviewer"],
        context=[task_brand, task_plan, task_code],
    )

    task_commit = Task(
        description=(
            "Inspect the repository with git_status_tool, then use "
            "git_commit_tool to commit all changes with a clear, conventional "
            f"commit message that mentions this build's folder ('{project_name}') "
            "and summarises what was built. Previous projects must stay intact."
        ),
        expected_output="The commit hash and the commit message used.",
        agent=agents["git_master"],
        context=[task_code, task_review],
    )

    task_report = Task(
        description=(
            "Summarize the work of the whole crew for the user. List which files "
            "were created, mention the QA outcome, and state clearly whether the "
            "project was completed successfully. Keep it short and friendly."
        ),
        expected_output="A final status report listing created files.",
        agent=agents["supervisor"],
        context=[task_brief, task_brand, task_plan, task_code, task_review, task_commit],
    )

    task_callback, step_callback = make_crew_callbacks()

    return Crew(
        agents=list(agents.values()),
        tasks=[task_brief, task_brand, task_plan, task_code, task_review, task_commit, task_report],
        process=Process.sequential,
        verbose=True,
        task_callback=task_callback,
        step_callback=step_callback,
    )


def build_chat_crew(message: str, history: list[dict[str, str]], project: Path) -> Crew:
    """A 2-step crew (edit -> commit) that iterates on an existing project."""
    agents = build_chat_agents()

    files = list_project_files(project)
    convo = "\n".join(
        f"{m.get('role', 'user')}: {m.get('content', '')}" for m in history[-8:]
    )

    task_edit = Task(
        description=(
            f"The user is iterating on an existing website in folder "
            f"'{project.name}'. Existing files: {files}.\n\n"
            f"Recent conversation:\n{convo}\n\n"
            f"New request: \"{message}\"\n\n"
            "Apply this change. ALWAYS read the relevant file first with "
            "read_file_tool, then make the smallest possible change with "
            "edit_file_tool (or write_file_tool for brand-new files). Use simple "
            "relative paths (e.g. 'index.html'). Do not touch unrelated code."
        ),
        expected_output="A one-paragraph summary of exactly what you changed.",
        agent=agents["coder"],
    )

    task_commit = Task(
        description=(
            "Commit the change using git_commit_tool with a short, conventional "
            f"message describing this edit to '{project.name}'."
        ),
        expected_output="The commit hash and message.",
        agent=agents["git_master"],
        context=[task_edit],
    )

    task_callback, step_callback = make_crew_callbacks()

    return Crew(
        agents=list(agents.values()),
        tasks=[task_edit, task_commit],
        process=Process.sequential,
        verbose=True,
        task_callback=task_callback,
        step_callback=step_callback,
    )


def build_ask_crew(message: str, history: list[dict[str, str]], project: Path) -> Crew:
    """A read-only Q&A crew: answers questions about the project, never edits."""
    assistant = Agent(
        role="Project Advisor",
        goal="Answer the user's question about the existing project clearly.",
        backstory=(
            "A knowledgeable consultant who explains code, design and structure "
            "in clear, professional language. Read-only: never modifies files, "
            "only reads them to ground answers. Use Markdown for structure and "
            "LaTeX ($...$ inline, $$...$$ block) for formulas when helpful. "
            "Never use emojis."
        ),
        llm=make_llm(MODELS["advisor"]),
        tools=[read_file_tool],
        verbose=True,
        allow_delegation=False,
    )

    files = list_project_files(project)
    convo = "\n".join(
        f"{m.get('role', 'user')}: {m.get('content', '')}" for m in history[-8:]
    )

    task_answer = Task(
        description=(
            f"The user is asking about the existing website in folder "
            f"'{project.name}'. Existing files: {files}.\n\n"
            f"Recent conversation:\n{convo}\n\n"
            f"Question: \"{message}\"\n\n"
            "Answer helpfully and concisely. Read any files you need with "
            "read_file_tool to ground your answer. DO NOT modify, create or "
            "delete any files — this is a read-only question.\n\n"
            "Format: use Markdown (headings, lists, code blocks). Use LaTeX "
            "for math when relevant ($...$ inline, $$...$$ block). "
            "Do not use emojis."
        ),
        expected_output=(
            "A clear, professional answer in Markdown (with LaTeX if needed). "
            "No emojis."
        ),
        agent=assistant,
    )

    task_callback, step_callback = make_crew_callbacks()

    return Crew(
        agents=[assistant],
        tasks=[task_answer],
        process=Process.sequential,
        verbose=True,
        task_callback=task_callback,
        step_callback=step_callback,
    )


class BuildResult(TypedDict, total=False):
    output: str
    project_name: str
    project_dir: str
    files: list[str]
    diff: str
    cancelled: bool
    error: str


def build_and_run(
    user_input: str,
    emitter: Emitter | None = None,
    cancel: "threading.Event | None" = None,
) -> BuildResult:
    """Run the full crew for one prompt. Binds the emitter, a cancel signal and
    a fresh project folder to this execution context, then returns a result."""
    token_e = _emitter.set(emitter)
    token_c = _cancel.set(cancel)
    try:
        project = new_project_dir(user_input)
        emit("supervisor", f"New project folder: {project.name}")
        emit("supervisor", "Reading your idea and planning the build…")
        crew = build_crew(user_input, project.name)
        output = crew.kickoff(inputs={"user_input": user_input})
        emit("supervisor", "All tasks complete. Final report ready.")
        return {
            "output": str(output),
            "project_name": project.name,
            "project_dir": str(project),
            "files": list_project_files(project),
            "diff": last_commit_diff(project.name),
        }
    except BuildCancelled:
        emit("system", "Build cancelled by user.")
        return {"cancelled": True, "project_name": active_project_dir().name}
    finally:
        _cancel.reset(token_c)
        _emitter.reset(token_e)


def run_chat(
    project_name: str,
    message: str,
    history: list[dict[str, str]] | None = None,
    emitter: Emitter | None = None,
    cancel: "threading.Event | None" = None,
    mode: str = "code",
) -> BuildResult:
    """Work on an EXISTING project. mode="code" edits & commits; mode="ask"
    answers a question read-only (no file changes, no commit)."""
    token_e = _emitter.set(emitter)
    token_c = _cancel.set(cancel)
    try:
        project = resolve_project(project_name)
        _project_dir.set(project)

        if mode == "ask":
            emit("advisor", "Reading the project to answer your question…")
            token_tool = _tool_emit_as.set("advisor")
            try:
                crew = build_ask_crew(message, history or [], project)
                output = crew.kickoff()
            finally:
                _tool_emit_as.reset(token_tool)
            return {
                "output": str(output),
                "project_name": project.name,
                "project_dir": str(project),
                "files": list_project_files(project),
            }

        emit("coder", "Reading the project and applying your change…")
        crew = build_chat_crew(message, history or [], project)
        output = crew.kickoff()
        return {
            "output": str(output),
            "project_name": project.name,
            "project_dir": str(project),
            "files": list_project_files(project),
            "diff": last_commit_diff(project.name),
        }
    except BuildCancelled:
        emit("system", "Cancelled by user.")
        return {"cancelled": True, "project_name": project_name}
    finally:
        _cancel.reset(token_c)
        _emitter.reset(token_e)
