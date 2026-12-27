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
[ -d "$ROOT/node_modules" ] || fail "Dependencies are not installed." "Run npm install in the repository root first."
[ -n "$ELECTRON" ] || fail "Electron is not installed." "Run npm install in the repository root first."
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
