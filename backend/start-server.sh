#!/usr/bin/env sh
cd "$(dirname "$0")" || exit 1
printf '%s\n' 'YT List Downloader backend on http://127.0.0.1:3001'
exec node server.js
