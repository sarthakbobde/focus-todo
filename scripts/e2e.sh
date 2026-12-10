#!/usr/bin/env bash
# Builds the PWA, starts the PRODUCTION server (serving it same-origin), runs the browser e2e, cleans up.
#   DATABASE_URL=postgresql://... scripts/e2e.sh     # against Postgres
#   scripts/e2e.sh                                    # against a temporary SQLite file
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${PORT:-8791}"
npm run build >/dev/null
TMP="$(mktemp -d)"
# Throwaway VAPID keys so the server enables its Web Push endpoints.
VAPID="$(cd server && node -e "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)")"
VAPID_PUBLIC="${VAPID% *}"; VAPID_PRIVATE="${VAPID#* }"
# Own process group, so cleanup also kills the node child that npx spawns (killing only the wrapper leaks the server).
setsid bash -c "cd server && NODE_ENV=production JWT_SECRET=e2e-secret-e2e-secret-e2e-secret-123 PORT=$PORT \
    STATIC_DIR=$PWD/dist ACCESS_TTL_SECONDS=3 DB_PATH=$TMP/e2e.db VAPID_PUBLIC_KEY=$VAPID_PUBLIC VAPID_PRIVATE_KEY=$VAPID_PRIVATE exec npx tsx src/index.ts" >"$TMP/server.log" 2>&1 &
SERVER_PID=$!
trap 'kill -- -$SERVER_PID 2>/dev/null || true; pkill -f "tsx.*src/index.ts" 2>/dev/null || true; rm -rf "$TMP"' EXIT
if curl -sf "http://localhost:$PORT/health" >/dev/null 2>&1 && ! kill -0 $SERVER_PID 2>/dev/null; then echo "port $PORT already in use" >&2; exit 1; fi
for i in $(seq 1 40); do curl -sf "http://localhost:$PORT/health" >/dev/null && break || sleep 0.25; done
export BASE_URL="http://localhost:$PORT"
ACCESS_TTL_SECONDS=3 EXPECT_SECURE=1 node e2e/two-devices.cjs || { echo '--- server log ---'; tail -20 "$TMP/server.log"; exit 1; }
node e2e/ui.cjs || { echo '--- server log ---'; tail -20 "$TMP/server.log"; exit 1; }
node e2e/forest3d.cjs || { echo '--- server log ---'; tail -20 "$TMP/server.log"; exit 1; }
node e2e/hero.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/battle.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/army.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/hit.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/backup.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/arena.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/campaign.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/quests.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/replay.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/nudge.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/taskplay.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/hidedone.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/overtime.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/pets.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/sessions.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/taskdetails.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/demo.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/refund.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/palette.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/push-sw.cjs || { echo '--- server log ---'; tail -20 "$TMP/server.log"; exit 1; }
node e2e/series.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/surprise.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/journey.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
node e2e/wilds.cjs || { echo "--- server log ---"; tail -20 "$TMP/server.log"; exit 1; }
