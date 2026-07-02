#!/usr/bin/env bash
# Agent X-Ray — one command to run it.
#
#   ./start.sh             build the web app if needed, then serve on :47627
#   ./start.sh --rebuild   force-rebuild the frontend first
#
# Then open:
#   http://localhost:47627           the visualizer (replay — always works, no Ollama)
#   http://localhost:47627/?record=1 portrait 1080x1920 view for filming Reels
#   http://localhost:47627/?mode=live  run the REAL agent live on local Ollama
set -u
cd "$(dirname "$0")"
PORT="${AGENT_XRAY_PORT:-47627}"

if [ "${1:-}" = "--rebuild" ] || [ ! -f web/dist/index.html ]; then
  echo "▸ Building the frontend (one-time)…"
  ( cd web && npm install --no-audit --no-fund && npm run build ) || {
    echo "✗ Frontend build failed. Is Node installed?  (node -v)"; exit 1; }
fi

echo "▸ Agent X-Ray is live:"
echo "    http://localhost:$PORT            (replay — cinematic, always works)"
echo "    http://localhost:$PORT/?record=1  (portrait Reel view for filming)"
echo "    http://localhost:$PORT/?mode=live (real agent on local Ollama)"
echo "  Ctrl-C to stop."
cd backend && AGENT_XRAY_PORT="$PORT" exec python3 server.py
