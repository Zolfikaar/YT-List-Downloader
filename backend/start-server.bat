@echo off
cd /d "%~dp0"
echo YT List Downloader backend on http://127.0.0.1:3001
echo Press Ctrl+C to stop.
node server.js
if errorlevel 1 (
  echo.
  echo Could not start. Check Node.js 22+, npm install, and README.md.
  pause
)
