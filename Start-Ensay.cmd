@echo off
setlocal
cd /d "%~dp0" || exit /b 1
where node >nul 2>nul
if errorlevel 1 (
  echo Install the Node.js 24 LTS release with npm, then reopen Start-Ensay.cmd.
  pause
  exit /b 1
)
if exist "apps\dashboard\dist\index.html" if exist "node_modules\playwright\package.json" goto run
node setup.mjs
goto finish
:run
node setup.mjs --start
:finish
if errorlevel 1 (
  echo See docs\INSTALL.md for troubleshooting.
  pause
  exit /b 1
)
