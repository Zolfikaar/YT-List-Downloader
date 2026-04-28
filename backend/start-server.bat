@echo off
echo Starting YouTube Downloader Backend Server...
echo.
echo Make sure to keep this window open while using the extension.
echo.
cd /d "%~dp0"
node server.js
pause

