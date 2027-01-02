@echo off
rem Copyright 2026 Muratov Dmitry
rem SPDX-License-Identifier: Apache-2.0
rem Licensed under the Apache License, Version 2.0 (the "License");
rem see the LICENSE file for the full text.
rem
rem Run MDY JSON Editor (Electron desktop app) with a progress display.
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
set "TOTAL=5"
set "FAIL_MSG="
set "FAIL_HINT="

rem The script may run outside a developer shell without Node on PATH (for example,
rem from Explorer). Find Node installed via fnm and add it to PATH for this run.
set "PATHSAVE=%PATH%"
set "NODEEXE="
for /f "delims=" %%v in ('"%USERPROFILE%\AppData\Roaming\fnm\aliases\default\node.exe" -v 2^>nul') do set "NODEEXE=%USERPROFILE%\AppData\Roaming\fnm\aliases\default\node.exe"
if defined NODEEXE set "PATH=%USERPROFILE%\AppData\Roaming\fnm\aliases\default;%PATH%"

set "MODE=auto"
if /I "%~1"=="--build" set "MODE=build"
if /I "%~1"=="--no-build" set "MODE=none"
if not "%~1"=="" if /I not "%~1"=="--build" if /I not "%~1"=="--no-build" (
  echo Unknown option: %~1
  echo Usage: run.cmd [--build ^| --no-build]
  popd & exit /b 2
)

title MDY JSON Editor - starting
echo.
echo   MDY JSON Editor
echo   ===============
echo.

call :step 1 "Checking the environment"
rem No node_modules or no Electron binary: install dependencies automatically.
set "NEED_INSTALL=0"
if not exist "%ROOT%\node_modules" set "NEED_INSTALL=1"
if not exist "%ELECTRON%" set "NEED_INSTALL=1"
if not defined NODEEXE (
  set "FAIL_MSG=Node.js is not found on this computer."
  set "FAIL_HINT=Install Node.js 23+ from nodejs.org or via fnm: fnm install 23"
  goto :fail
)
if "%NEED_INSTALL%"=="1" (
  echo        Installing dependencies ^(npm install^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    set "FAIL_MSG=npm install failed."
    set "FAIL_HINT=Run npm install in the repository root manually to see the error."
    goto :fail
  )
)
if not exist "%ELECTRON%" (
  rem Electron's postinstall can be skipped by npm policy: run its installer directly.
  echo        Fetching the Electron binary...
  call node node_modules\electron\install.js
  if errorlevel 1 (
    set "FAIL_MSG=Electron binary download failed."
    set "FAIL_HINT=Check the network access to github.com and run npm install again."
    goto :fail
  )
)
if not exist "%ROOT%\node_modules" (
  set "FAIL_MSG=Dependencies are not installed."
  set "FAIL_HINT=Run npm install in the repository root manually to see the error."
  goto :fail
)
call :ok "Electron found"

if not exist "%MAIN%" set "MODE=build"
if not exist "%INDEX%" set "MODE=build"

call :step 2 "Checking whether a rebuild is needed"
if "%MODE%"=="auto" (
  powershell -NoProfile -Command "$m=(Get-Item '%MAIN%').LastWriteTimeUtc; $s=Get-ChildItem '%APP%\src','%APP%\electron','%APP%\index.html','%APP%\package.json' -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.FullName -notmatch '\\\\node_modules\\\\' -and $_.Name -notmatch '\\.test\\.' -and $_.Name -ne 'test-setup.ts' }; if ($s | Where-Object { $_.LastWriteTimeUtc -gt $m }) { exit 1 }" >nul 2>&1
  if errorlevel 1 set "MODE=build"
)
if "%MODE%"=="build" (call :ok "Build required") else (call :ok "Build is up to date")

call :step 3 "Building the libraries (core, ui)"
if "%MODE%"=="build" (
  rem esbuild needs a writable TEMP directory.
  if not exist "%ROOT%\.tmp-run" mkdir "%ROOT%\.tmp-run"
  set "TEMP=%ROOT%\.tmp-run"
  set "TMP=%ROOT%\.tmp-run"
  call npm run build:core
  if errorlevel 1 (
    set "FAIL_MSG=Building core failed."
    set "FAIL_HINT=See the output above for details."
    goto :fail
  )
  call npm run build:ui
  if errorlevel 1 (
    set "FAIL_MSG=Building ui failed."
    set "FAIL_HINT=See the output above for details."
    goto :fail
  )
  call :ok "Libraries built"
) else (
  call :ok "Skipped"
)

call :step 4 "Building the application"
if "%MODE%"=="build" (
  call npm run build:app
  if errorlevel 1 (
    set "FAIL_MSG=Building the app failed."
    set "FAIL_HINT=See the output above for details."
    goto :fail
  )
  call :ok "Application built"
) else (
  call :ok "Skipped"
)

call :step 5 "Starting the application"
rem ELECTRON_RUN_AS_NODE must not be set, otherwise Electron runs as plain Node.
rem --no-sandbox: Chromium's sandbox cannot initialise in some restricted sessions
rem (it crashes with an access violation); the app itself does not rely on it.
set "ELECTRON_RUN_AS_NODE="

rem Close a previously started instance: Electron keeps the old window (and the old build)
rem alive instead of opening the freshly built one.
tasklist /fi "imagename eq electron.exe" 2>nul | find /i "electron.exe" >nul
if not errorlevel 1 (
  echo        Closing the previous instance...
  taskkill /f /im electron.exe >nul 2>&1
  call :sleep 1
)

start "" "%ELECTRON%" --no-sandbox "%MAIN%"

rem Give the app a moment, then check once that the process is running.
call :sleep 3
tasklist /fi "imagename eq electron.exe" 2>nul | find /i "electron.exe" >nul
if errorlevel 1 (
  set "FAIL_MSG=The application did not start."
  set "FAIL_HINT=Run it manually to see the error: %ELECTRON% --no-sandbox %MAIN%"
  goto :fail
)
call :ok "Window opened"
title MDY JSON Editor

echo.
echo   Ready. You can close this window.
popd
exit /b 0

rem --- helpers ---------------------------------------------------------------

:step
rem %1 = number, %2 = text; prints a progress bar and the step title.
set "N=%~1"
set "BAR="
set /a FILLED=N*20/TOTAL
for /l %%i in (1,1,!FILLED!) do set "BAR=!BAR!#"
set /a EMPTY=20-FILLED
for /l %%i in (1,1,!EMPTY!) do set "BAR=!BAR!."
echo   [!BAR!] %N%/%TOTAL%  %~2
exit /b 0

:ok
echo        OK  %~1
exit /b 0

:sleep
rem %1 = seconds; local wait without network calls.
rem choice is used instead of timeout: timeout fails when input is redirected.
choice /c x /t %~1 /d x >nul 2>&1
exit /b 0

:fail
echo.
echo   ERROR: %FAIL_MSG%
echo          %FAIL_HINT%
echo.
title MDY JSON Editor - failed
rem Pause only when attached to a console (interactive run).
echo %CMDCMDLINE% | find /i "/c" >nul || pause
popd
exit /b 1
