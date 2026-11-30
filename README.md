# Focus Todo

An offline-first Pomodoro timer and task manager (PWA) with cross-device sync, reports and Excel export.

- **Client** (`src/`): React + TypeScript + Vite. State is local first (IndexedDB), so the app works offline and syncs when it can.
- **Server** (`server/`): Fastify. Stores each user's records and serves the PWA from the same origin. SQLite for development, Postgres for production.

## Run it

```bash
npm install && (cd server && npm install)
(cd server && npm run dev)      # API on :8787 (SQLite file ./focus.db)
npm run dev                     # PWA on :5173
```

Checks: `npm run typecheck && npm test`, `(cd server && npm test)`, and `npm run e2e` (real browser, production server).
Run the server suite against Postgres too with `TEST_DATABASE_URL=postgresql://... npm test` in `server/`.

## Production

```bash
JWT_SECRET="$(openssl rand -hex 32)" POSTGRES_PASSWORD="$(openssl rand -hex 16)" docker compose up --build
```

Put a TLS-terminating reverse proxy in front. Refresh cookies are `Secure`, so the app needs `https://`.

| Variable | Default | Purpose |
|---|---|---|
| `JWT_SECRET` | none | Required in production, at least 32 characters. |
| `DATABASE_URL` | unset | Postgres connection string. Unset means SQLite at `DB_PATH` (dev only). |
| `STATIC_DIR` | unset | Built PWA to serve (the Docker image sets it). |
| `CORS_ORIGIN` | unset | Only if the PWA is served from a different origin. |
| `TRUST_PROXY` | `0` | Set `1` behind a proxy so rate limits see client IPs. |
| `TOMBSTONE_DAYS` | `90` | How long deletion records are kept. |
| `ACCESS_TTL_SECONDS` | `900` | Access token lifetime. |
| `PG_POOL_MAX` | `10` | Postgres pool size. |

## How sync works

- Every record has `updatedAt`; the newest write wins per record (last write wins). Deletes are soft (tombstones).
- The server gives each change a per-user increasing `seq`. Clients pull "everything after seq N", so device clocks never decide what is new.
- The per-user row lock keeps `seq` order equal to commit order, so a puller can never skip a record.
- Client timestamps are capped at server time + 5 minutes, so a wrong clock cannot win every conflict.
- Counters are never stored (they cannot merge). Pomodoro counts and stats are derived from the append-only sessions log.
- A running timer is a synced record. Completed sessions have a deterministic id (`focus-<startedAt>`), so two devices finishing the same block record one session.
- Tombstones older than `TOMBSTONE_DAYS` are purged. A device offline longer gets `409 resync_required`, re-pulls everything, and drops records the server no longer has.

## Auth

Access token (15 min, in memory only) plus a rotating refresh token in an httpOnly, SameSite=Strict, `Secure` cookie scoped to `/auth`.
Reusing a spent refresh token after a short grace window revokes the whole session. Refresh tokens are stored hashed.

## Not done yet

- Schema migrations use `CREATE TABLE IF NOT EXISTS`. Adopt a migration tool before the first schema change in production.
- No email verification or password reset.
- Web Push notifications (see the plan, phase 6).
