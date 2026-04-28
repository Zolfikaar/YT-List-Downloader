#!/bin/bash
echo "Starting YouTube Downloader Backend Server..."
echo ""
echo "Make sure to keep this terminal open while using the extension."
echo ""
cd "$(dirname "$0")"
node server.js

