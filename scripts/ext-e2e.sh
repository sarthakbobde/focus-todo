#!/usr/bin/env bash
# Builds the PWA and the extension (TEST manifest), starts the production server, runs the browser test.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8794}"
npm run build >/dev/null
EXT_TEST=1 npm run ext:build >/dev/null
TMP="$(mktemp -d)"
setsid bash -c "cd server && NODE_ENV=production JWT_SECRET=e2e-secret-e2e-secret-e2e-secret-123 PORT=$PORT STATIC_DIR=$PWD/dist DB_PATH=$TMP/e2e.db exec npx tsx src/index.ts" >"$TMP/server.log" 2>&1 &
SERVER_PID=$!
trap 'kill -- -$SERVER_PID 2>/dev/null || true; pkill -f "tsx.*src/index.ts" 2>/dev/null || true; rm -rf "$TMP"; npm run ext:build >/dev/null 2>&1 || true' EXIT
for i in $(seq 1 40); do curl -sf "http://localhost:$PORT/health" >/dev/null && break || sleep 0.25; done
BASE_URL="http://localhost:$PORT" node extension/e2e/blocking.cjs || { echo '--- server log ---'; tail -15 "$TMP/server.log"; exit 1; }
