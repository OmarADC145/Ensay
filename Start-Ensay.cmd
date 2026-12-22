@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS with npm from https://nodejs.org/ then reopen Start-Ensay.cmd.
  pause
  exit /b 1
)
node setup.mjs
if errorlevel 1 (
  echo See docs\INSTALL.md for troubleshooting. Keep Windows protections enabled.
  pause
  exit /b 1
)
