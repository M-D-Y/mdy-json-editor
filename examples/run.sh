#!/usr/bin/env bash
# Copyright 2026 Muratov Dmitry
# SPDX-License-Identifier: Apache-2.0
# Licensed under the Apache License, Version 2.0 (the "License");
# see the LICENSE file for the full text.
#
# Run MDY JSON Editor (Electron desktop app) with a progress display.
# Builds only when needed: no dist / dist-electron, or sources newer than the build.
# Usage:
#   run.sh            build if needed, then run
#   run.sh --build    always rebuild, then run
#   run.sh --no-build run without building
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# The script may run outside a developer shell without Node on PATH. Find Node
# installed via fnm (user installation) and add it to PATH for this run.
PATHSAVE="$PATH"
NODEEXE=""
USERPROFILE_WIN="${USERPROFILE:-}"
for candidate in \
  "$HOME/.local/share/fnm/aliases/default/node" \
  "$HOME/AppData/Roaming/fnm/aliases/default/node.exe" \
  "/mnt/c/Users/${USER:-user}/AppData/Roaming/fnm/aliases/default/node.exe" \
  "$HOME/.fnm/aliases/default/node"; do
  if [ -x "$candidate" ]; then NODEEXE="$candidate"; break; fi
done
if [ -n "$NODEEXE" ]; then
  PATH="$(dirname "$NODEEXE"):$PATH"
  export PATH
fi
if [ -n "$NODEEXE" ] && ! command -v node >/dev/null 2>&1; then
  # Add the detected Node directory to PATH: WSL can execute Windows .exe via interop.
  PATH="$(dirname "$NODEEXE"):$PATH"
  export PATH
fi
NODE_BIN="$(command -v node || true)"
[ -n "$NODE_BIN" ] || NODE_BIN="$NODEEXE"

APP="packages/app"
MAIN="$APP/dist-electron/main.js"
INDEX="$APP/dist/index.html"
TOTAL=5

# --- progress helpers --------------------------------------------------------

step() {
  local n="$1" text="$2" filled empty bar
  filled=$((n * 20 / TOTAL))
  empty=$((20 - filled))
  bar="$(printf '#%.0s' $(seq 1 "$filled" 2>/dev/null) 2>/dev/null || true)"
  bar="$bar$(printf '.%.0s' $(seq 1 "$empty" 2>/dev/null) 2>/dev/null || true)"
  printf '  [%s] %s/%s  %s\n' "$bar" "$n" "$TOTAL" "$text"
}

ok() { printf '       OK  %s\n' "$1"; }

fail() {
  printf '\n  ERROR: %s\n          %s\n\n' "$1" "$2"
  exit 1
}

# --- find the Electron binary ------------------------------------------------

ELECTRON=""
for candidate in \
  "$ROOT/node_modules/electron/dist/electron.exe" \
  "$ROOT/node_modules/electron/dist/electron" \
  "$ROOT/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"; do
  if [ -f "$candidate" ]; then ELECTRON="$candidate"; break; fi
done

MODE="auto"
case "${1:-}" in
  --build) MODE="build" ;;
  --no-build) MODE="none" ;;
  "") ;;
  *) echo "Unknown option: $1"; echo "Usage: run.sh [--build | --no-build]"; exit 2 ;;
esac

printf '\n  MDY JSON Editor\n  ===============\n\n'

step 1 "Checking the environment"
[ -d "$ROOT/node_modules" ] && [ -n "$ELECTRON" ] && NEED_INSTALL=0 || NEED_INSTALL=1
if [ -z "$NODE_BIN" ]; then
  fail "Node.js is not found on this computer." "Install Node.js 23+ (https://nodejs.org) or via fnm: fnm install 23"
fi
if [ "$NEED_INSTALL" = "1" ]; then
  printf '       Installing dependencies (npm install)...\n'
  npm install --no-audit --no-fund || fail "npm install failed." "Run npm install in the repository root manually to see the error."
fi
if [ -z "$ELECTRON" ]; then
  # Electron's postinstall can be skipped by npm policy: run its installer directly.
  printf '       Fetching the Electron binary...\n'
  "$NODE_BIN" node_modules/electron/install.js || fail "Electron binary download failed." "Check the network access to github.com and run npm install again."
fi
for candidate in \
  "$ROOT/node_modules/electron/dist/electron.exe" \
  "$ROOT/node_modules/electron/dist/electron" \
  "$ROOT/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"; do
  if [ -f "$candidate" ]; then ELECTRON="$candidate"; break; fi
done
[ -n "$ELECTRON" ] || fail "Electron is not installed." "Run npm install in the repository root manually to see the error."
ok "Electron found"

step 2 "Checking whether a rebuild is needed"
NEED=0
[ -f "$MAIN" ] || NEED=1
[ -f "$INDEX" ] || NEED=1
[ "$MODE" = "build" ] && NEED=1
[ "$MODE" = "none" ] && NEED=0
if [ "$NEED" = "0" ] && [ -n "$(find "$APP/src" "$APP/electron" "$APP/index.html" "$APP/package.json" -newer "$MAIN" -print -quit 2>/dev/null)" ]; then
  NEED=1
fi
if [ "$NEED" = "1" ]; then ok "Build required"; else ok "Build is up to date"; fi

step 3 "Building the libraries (core, ui)"
if [ "$NEED" = "1" ]; then
  npm run build:core || fail "Building core failed" "See the output above for details."
  npm run build:ui || fail "Building ui failed" "See the output above for details."
  ok "Libraries built"
else
  ok "Skipped"
fi

step 4 "Building the application"
if [ "$NEED" = "1" ]; then
  npm run build:app || fail "Building the app failed" "See the output above for details."
  ok "Application built"
else
  ok "Skipped"
fi

step 5 "Starting the application"
# ELECTRON_RUN_AS_NODE must not be set, otherwise Electron runs as plain Node.
unset ELECTRON_RUN_AS_NODE || true

# Close a previously started instance: Electron keeps the old window (and the old build)
# alive instead of opening the freshly built one. Child processes (renderer, GPU) go with it.
# On Windows (Git Bash, WSL) pkill does not see Windows processes, so PowerShell stops them.
# The script body is written to a temp file to avoid shell quoting issues.
IS_WINDOWS=0
case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*) IS_WINDOWS=1 ;; esac
if [ -n "${WSL_DISTRO_NAME:-}" ] || grep -qi microsoft /proc/version 2>/dev/null; then IS_WINDOWS=1; fi
if [ "$IS_WINDOWS" = "1" ]; then
  KILL_PS="$(mktemp)"
  printf '%s\n' \
    '$p = Get-Process -Name electron -ErrorAction SilentlyContinue' \
    'if ($p) { $p | Stop-Process -Force; exit 0 } else { exit 1 }' > "$KILL_PS"
  # In WSL the temp file lives on the Linux side; convert the path for Windows PowerShell.
  PS_PATH="$KILL_PS"
  if command -v wslpath >/dev/null 2>&1; then PS_PATH="$(wslpath -w "$KILL_PS")"; fi
  if powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PS_PATH" >/dev/null 2>&1; then
    printf '       Closing the previous instance...\n'
    sleep 1
  fi
  rm -f "$KILL_PS"
elif pgrep -f "electron" >/dev/null 2>&1; then
  printf '       Closing the previous instance...\n'
  pkill -f "electron" 2>/dev/null || true
  sleep 2
  pkill -9 -f "electron" 2>/dev/null || true
  sleep 1
fi

# --no-sandbox: Chromium's sandbox cannot initialise in some restricted sessions
# (it crashes with an access violation); the app itself does not rely on it.
"$ELECTRON" --no-sandbox "$MAIN" &
PID=$!

# Give the app a moment to start, then require that it is still running.
sleep 3
if ! kill -0 "$PID" 2>/dev/null; then
  fail "The application did not start." "Run it manually to see the error: $ELECTRON --no-sandbox $MAIN"
fi
ok "Window opened"

printf '\n  Ready. Close the application window to exit.\n'
wait "$PID" || true
