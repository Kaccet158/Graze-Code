#!/usr/bin/env bash
#
# One-command launcher for the full Graze Code stack:
#   - FastAPI backend (real CrewAI agents)  -> http://localhost:8000
#   - Next.js frontend (the fluid UI)        -> http://localhost:3000
#
# Auto-detects Docker or Podman (no compose plugin required).
#
# Usage:
#   ./run.sh            # build images if missing, then run both
#   ./run.sh --build    # force rebuild of both images, then run
#
set -euo pipefail
cd "$(dirname "$0")"

API_PORT=8000
UI_PORT=3000
API_URL="${API_URL:-http://localhost:${API_PORT}}"

# --- Pick a container engine ------------------------------------------------
if command -v docker >/dev/null 2>&1; then
  ENGINE="docker"
elif command -v podman >/dev/null 2>&1; then
  ENGINE="podman"
else
  echo "ERROR: neither 'docker' nor 'podman' is installed." >&2
  echo "On Fedora: sudo dnf install podman" >&2
  exit 1
fi
echo ">> Using container engine: ${ENGINE}"

# --- Pre-flight -------------------------------------------------------------
if [[ ! -f .env ]]; then
  echo ">> No .env found - creating one from .env.example."
  cp .env.example .env
  echo "!! Edit .env and paste your OpenRouter key, then re-run ./run.sh" >&2
  exit 1
fi
mkdir -p workspace_project

FORCE=""
[[ "${1:-}" == "--build" ]] && FORCE="1"

build_if_needed() {
  local image="$1"; shift
  if [[ -n "${FORCE}" ]] || ! "${ENGINE}" image inspect "${image}" >/dev/null 2>&1; then
    echo ">> Building ${image}..."
    "${ENGINE}" build "$@"
  fi
}

build_if_needed graze-backend -t graze-backend -f Dockerfile.backend .
build_if_needed graze-frontend -t graze-frontend \
  --build-arg NEXT_PUBLIC_API_URL="${API_URL}" ./frontend

# --- Clean any previous run -------------------------------------------------
"${ENGINE}" rm -f graze-backend graze-frontend >/dev/null 2>&1 || true

cleanup() {
  echo
  echo ">> Stopping Graze Code..."
  "${ENGINE}" rm -f graze-backend graze-frontend >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

# --- Run --------------------------------------------------------------------
echo ">> Starting backend on :${API_PORT}"
"${ENGINE}" run -d --rm --name graze-backend \
  -p "${API_PORT}:8000" \
  --env-file .env \
  -e WORKSPACE_DIR=/app/workspace_project \
  -e FRONTEND_ORIGIN="http://localhost:${UI_PORT}" \
  -v "$(pwd)/workspace_project:/app/workspace_project:z" \
  graze-backend >/dev/null

echo ">> Starting frontend on :${UI_PORT}"
"${ENGINE}" run -d --rm --name graze-frontend \
  -p "${UI_PORT}:3000" \
  graze-frontend >/dev/null

echo
echo "  ┌──────────────────────────────────────────────┐"
echo "  │  Graze Code is up!                             │"
echo "  │  UI:   http://localhost:${UI_PORT}                   │"
echo "  │  API:  http://localhost:${API_PORT}/api/health        │"
echo "  │  (Ctrl+C to stop both)                         │"
echo "  └──────────────────────────────────────────────┘"
echo
echo ">> Streaming frontend logs..."
"${ENGINE}" logs -f graze-frontend
