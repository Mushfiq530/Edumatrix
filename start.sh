#!/usr/bin/env sh
# Edumatrix launcher for macOS/Linux (Windows users: start.bat).
set -e
cd "$(dirname "$0")"
[ -f backend/.env ] || { echo "backend/.env is missing. Copy backend/.env.example to backend/.env and fill it in."; exit 1; }
[ -d backend/node_modules ] || (cd backend && npm install)
[ -d web/node_modules ]     || (cd web && npm install)
[ -f web/dist/index.html ]  || (cd web && npm run build)
echo "Starting Edumatrix (web + API) on http://localhost:${PORT:-5000}"
cd backend && exec npm start
