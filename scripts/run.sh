#!/usr/bin/env bash
# Copyright 2026 Muratov Dmitry
# SPDX-License-Identifier: Apache-2.0
# Licensed under the Apache License, Version 2.0 (the "License");
# see the LICENSE file for the full text.
#
# Запуск настольного приложения MDY JSON Editor.
# Сборка выполняется только при необходимости (нет dist / dist-electron или исходники новее).
# Ключи:
#   run.sh            запустить (собрать, если нужно)
#   run.sh --build    пересобрать и запустить
#   run.sh --no-build только запустить, без сборки
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

APP="packages/app"
MAIN="$APP/dist-electron/main.js"
INDEX="$APP/dist/index.html"
ELECTRON="$ROOT/node_modules/electron/dist/electron.exe"

if [ ! -f "$ELECTRON" ]; then
  # На Linux/macOS бинарник лежит иначе
  if [ -f "$ROOT/node_modules/electron/dist/electron" ]; then
    ELECTRON="$ROOT/node_modules/electron/dist/electron"
  elif [ -f "$ROOT/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" ]; then
    ELECTRON="$ROOT/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
  else
    echo "Electron не установлен: $ELECTRON"
    echo "Выполните npm install в корне репозитория."
    exit 1
  fi
fi

MODE="auto"
case "${1:-}" in
  --build) MODE="build" ;;
  --no-build) MODE="none" ;;
esac

NEED=0
[ -f "$MAIN" ] || NEED=1
[ -f "$INDEX" ] || NEED=1
[ "$MODE" = "build" ] && NEED=1
[ "$MODE" = "none" ] && NEED=0

# Исходники новее сборки — пересобираем.
if [ "$NEED" = "0" ] && [ -n "$(find "$APP/src" "$APP/electron" "$APP/index.html" "$APP/package.json" -newer "$MAIN" -print -quit 2>/dev/null)" ]; then
  NEED=1
fi

if [ "$NEED" = "1" ]; then
  echo "Сборка приложения..."
  npm run build:core
  npm run build:ui
  npm run build:app
fi

echo "Запуск MDY JSON Editor..."
"$ELECTRON" "$MAIN"
