@echo off
rem Copyright 2026 Muratov Dmitry
rem SPDX-License-Identifier: Apache-2.0
rem Licensed under the Apache License, Version 2.0 (the "License");
rem see the LICENSE file for the full text.
rem
rem Run MDY JSON Editor (Electron desktop app).
rem Builds only when needed: no dist / dist-electron, or sources newer than the build.
rem Usage:
rem   run.cmd            build if needed, then run
rem   run.cmd --build    always rebuild, then run
rem   run.cmd --no-build run without building
setlocal enabledelayedexpansion

set "ROOT=%~dp0.."
pushd "%ROOT%" || exit /b 1

set "APP=packages\app"
set "MAIN=%APP%\dist-electron\main.js"
set "INDEX=%APP%\dist\index.html"
set "ELECTRON=%ROOT%\node_modules\electron\dist\electron.exe"

set "MODE=auto"
if /I "%~1"=="--build" set "MODE=build"
if /I "%~1"=="--no-build" set "MODE=none"
if not "%~1"=="" if /I not "%~1"=="--build" if /I not "%~1"=="--no-build" (
  echo Unknown option: %~1
  echo Usage: run.cmd [--build ^| --no-build]
  popd & exit /b 2
)

if not exist "%ELECTRON%" (
  echo Electron is not installed: %ELECTRON%
  echo Run "npm install" in the repository root first.
  popd & exit /b 1
)

if not exist "%MAIN%" set "MODE=build"
if not exist "%INDEX%" set "MODE=build"

rem Rebuild if sources are newer than the built main.js (dates compared in PowerShell).
if "%MODE%"=="auto" (
  powershell -NoProfile -Command "$m=(Get-Item '%MAIN%').LastWriteTimeUtc; $s=Get-ChildItem '%APP%\src','%APP%\electron','%APP%\index.html','%APP%\package.json' -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\\\node_modules\\\\' -and $_.Name -notmatch '\\.test\\.' -and $_.Name -ne 'test-setup.ts' }; if ($s | Where-Object { $_.LastWriteTimeUtc -gt $m }) { exit 1 }" >nul 2>&1
  if errorlevel 1 set "MODE=build"
)

if "%MODE%"=="build" (
  echo Building the app...
  rem esbuild needs a writable TEMP directory.
  if not exist "%ROOT%\.tmp-run" mkdir "%ROOT%\.tmp-run"
  set "TEMP=%ROOT%\.tmp-run"
  set "TMP=%ROOT%\.tmp-run"
  call npm run build:core || goto :fail
  call npm run build:ui || goto :fail
  call npm run build:app || goto :fail
)

echo Starting MDY JSON Editor...
rem ELECTRON_RUN_AS_NODE must not be set, otherwise Electron runs as plain Node.
set "ELECTRON_RUN_AS_NODE="
start "" "%ELECTRON%" "%MAIN%"
popd
exit /b 0

:fail
echo Build failed.
popd
exit /b 1
