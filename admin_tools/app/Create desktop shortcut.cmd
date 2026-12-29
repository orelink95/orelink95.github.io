@echo off
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from nodejs.org, then run this again.
  pause
  exit /b 1
)
node "%~dp0athenaeum.js" --shortcut
pause
