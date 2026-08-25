#!/usr/bin/env bash
#
# run.sh — start the server-time backend (FastAPI/uvicorn) and frontend
# (Vite) dev servers together for local development.
#
# Usage: ./run.sh
# Stop with Ctrl+C (or SIGTERM); both child processes are cleaned up.

set -uo pipefail

# Resolve paths relative to this script so it works from any cwd.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$SCRIPT_DIR/backend"
FRONTEND_DIR="$SCRIPT_DIR/frontend"
VENV_DIR="$BACKEND_DIR/venv"

BACKEND_PORT=8001
FRONTEND_PORT=5173
BACKEND_URL="http://localhost:${BACKEND_PORT}"
FRONTEND_URL="http://localhost:${FRONTEND_PORT}"

BACKEND_PID=""
FRONTEND_PID=""
SHUTTING_DOWN=0

log() {
  printf '[run.sh] %s\n' "$1"
}

kill_group() {
  # Each server is launched via setsid, so its PID is also its process
  # group id (PGID). Killing the negative PID kills the whole group,
  # which is required because e.g. `npm run dev` spawns a `sh -c vite`
  # child which in turn spawns the actual node/vite process -- killing
  # just the top-level PID leaves those descendants (and the listening
  # port) orphaned.
  local pid="$1"
  if [[ -n "$pid" ]] && kill -0 "-$pid" 2>/dev/null; then
    kill -TERM -- "-$pid" 2>/dev/null
    for _ in $(seq 1 20); do
      kill -0 "-$pid" 2>/dev/null || return 0
      sleep 0.2
    done
    kill -KILL -- "-$pid" 2>/dev/null
  fi
}

cleanup() {
  trap - EXIT INT TERM
  SHUTTING_DOWN=1
  log "Shutting down..."
  kill_group "$FRONTEND_PID"
  wait "$FRONTEND_PID" 2>/dev/null
  kill_group "$BACKEND_PID"
  wait "$BACKEND_PID" 2>/dev/null
  log "Stopped."
}
trap cleanup EXIT INT TERM

# --- Backend setup -----------------------------------------------------
if [[ ! -d "$VENV_DIR" ]]; then
  log "No backend venv found; creating one..."
  python3 -m venv "$VENV_DIR"
  "$VENV_DIR/bin/pip" install --quiet --upgrade pip
  "$VENV_DIR/bin/pip" install --quiet -r "$BACKEND_DIR/requirements.txt"
fi

# --- Frontend setup ------------------------------------------------------
if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  log "No frontend node_modules found; running npm install..."
  (cd "$FRONTEND_DIR" && npm install)
fi

# --- Start backend -----------------------------------------------------
# setsid puts each server in its own new process group, with the server's
# PID equal to the group id. That lets cleanup() kill the whole subtree
# (e.g. npm's `sh -c vite` -> node vite descendants) instead of just the
# immediate child.
log "Starting backend on ${BACKEND_URL} ..."
setsid bash -c "cd '$BACKEND_DIR' && exec '$VENV_DIR/bin/uvicorn' main:app --port $BACKEND_PORT" &
BACKEND_PID=$!

# --- Start frontend ------------------------------------------------------
log "Starting frontend on ${FRONTEND_URL} ..."
setsid bash -c "cd '$FRONTEND_DIR' && exec npm run dev -- --port $FRONTEND_PORT --strictPort" &
FRONTEND_PID=$!

# --- Wait for both to become ready ------------------------------------
wait_for_url() {
  local url="$1"
  local name="$2"
  local pid="$3"
  local attempts=60
  while (( attempts > 0 )); do
    if ! kill -0 "$pid" 2>/dev/null; then
      log "ERROR: $name process exited before becoming ready."
      return 1
    fi
    if curl --silent --fail --max-time 1 -o /dev/null "$url"; then
      return 0
    fi
    sleep 0.5
    ((attempts--))
  done
  log "ERROR: timed out waiting for $name at $url"
  return 1
}

BACKEND_OK=0
FRONTEND_OK=0
wait_for_url "${BACKEND_URL}/api/time" "backend" "$BACKEND_PID" && BACKEND_OK=1
wait_for_url "$FRONTEND_URL" "frontend" "$FRONTEND_PID" && FRONTEND_OK=1

if [[ "$BACKEND_OK" -eq 1 ]]; then
  log "Backend ready:  ${BACKEND_URL}  (API: ${BACKEND_URL}/api/time)"
else
  log "Backend did not start correctly."
fi

if [[ "$FRONTEND_OK" -eq 1 ]]; then
  log "Frontend ready: ${FRONTEND_URL}"
else
  log "Frontend did not start correctly."
fi

if [[ "$BACKEND_OK" -ne 1 || "$FRONTEND_OK" -ne 1 ]]; then
  log "One or more servers failed to start; shutting down."
  exit 1
fi

log "Both servers are up. Press Ctrl+C to stop."

# Wait on both background jobs; if either exits unexpectedly (i.e. not
# because we're already shutting down in response to Ctrl+C/SIGTERM),
# treat that as a failure and clean up the other one via the EXIT trap.
wait -n "$BACKEND_PID" "$FRONTEND_PID"
if [[ "$SHUTTING_DOWN" -eq 0 ]]; then
  log "A dev server exited unexpectedly."
  exit 1
fi
exit 0
