# Focus Todo

An offline-first Pomodoro timer and task manager (PWA) with cross-device sync, reports and Excel export.

- **Client** (`src/`): React + TypeScript + Vite. State is local first (IndexedDB), so the app works offline and syncs when it can.
- **Server** (`server/`): Fastify. Stores each user's records and serves the PWA from the same origin. SQLite for development, Postgres for production.

## Run it on your machine

Needs **Node 22.13 or newer** (the dev database uses Node's built-in SQLite) and git.

```bash
git clone https://github.com/sarthakbobde/focus-todo.git
cd focus-todo
npm install && npm --prefix server install
npm run app
```

Open **http://localhost:8787**. That one process serves the app and the API, and your data is stored in `server/focus.db`.
Chrome and Edge offer to *install* it from the address bar (a PWA with its own window), which also works offline.

**Use it on your phone:** run the app as a small server on your PC and open it on Android over a private Tailscale address; the phone works offline and syncs when the PC is on. See [docs/DEPLOY-PC.md](docs/DEPLOY-PC.md) (`npm run serve`).

For development with hot reload, run `npm --prefix server run dev` in one terminal and `npm run dev` in another, and open http://localhost:5173.

Checks: `npm run typecheck && npm test`, `(cd server && npm test)`, and `npm run e2e` (real browser, production server).
Run the server suite against Postgres too with `TEST_DATABASE_URL=postgresql://... npm test` in `server/`.

**Weekly campaign (from Monday 14 Dec 2026; earlier days keep the old rules, so history never changes):** each week's whole line-up is on the field from Monday: six different enemies and the Sunday boss. You still fight one a day. **Win:** it retreats behind the boss and you get its gold. **Lose:** it stays on the field, wounded, and helps the next fights (its remaining HP adds 25% to them). **Army:** every day it wears survivors down (army bonus x 1.5 x the day's enemy HP), and **extra damage** after a win spills onto them; a survivor that finally falls pays half its gold. **Boss:** beating the Sunday boss routs everyone. At most 3 survivors carry into the next week. A rest day (streak freeze) is mercy: the enemy leaves without becoming a survivor. Everything is still derived from your history; there is no stored battle state.

**Backup and restore (Settings):** download your data as one JSON file and restore it later, on this or another browser. Restoring merges: it adds missing records and only replaces ones the backup has newer, so it never overwrites newer work and is safe to run twice. The app also asks the browser to keep its storage (so a low disk cannot clear it) and shows whether that was granted. Browsers keep your data per address (`localhost:8787` and `127.0.0.1:8787` are different), so a backup is the safe way to move or protect it.

**Battle arena:** under the timer, your hero, army and the day's enemy share a little scene. Each finished session or task makes the hero lunge, one army unit joins in (knights and squires charge, archers and mages shoot), and fight sounds play (speaker button mutes them, per device). Past days replay in the same scene. In the Hero tab you can pick the hero's face (Calm, Determined, Happy, Cool, Fierce, Sleepy, Wink); every hero wears a headband and a cape, and top gear glows.

**Boss preview and title bar:** the Hero tab shows next Sunday's boss and its estimated HP; the installed app's title bar takes the timer's colour (accent for focus, green for breaks).

**Tasks list:** finished tasks are hidden by default; tick "Show completed" in the toolbar to see them (remembered per device). Typing `#` in quick-add offers your projects (Inbox included) as clickable completions.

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
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | unset | Enable background notifications. Generate with `cd server && node -e "console.log(require('web-push').generateVAPIDKeys())"`. `VAPID_SUBJECT` (a `mailto:` address) is recommended. |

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

## Levels, streaks, achievements and the forest

All of it is **derived** from your sessions and tasks (nothing extra is stored or synced), so it applies to your existing history,
cannot conflict between devices, and the rules can be tuned later. The code is in `src/game/`.

- **XP:** 1 per focused minute, +10% for each back-to-back session (within 30 min; up to +50%), +20 per completed task, +50 per
  day you hit your daily goal. An abandoned session earns nothing and breaks the combo. Session minutes are capped at 120.
- **Levels:** level L starts at `50·L·(L−1)` XP (100, 300, 600, 1000, ...). Titles run from Seedling to Zen Master.
- **Streak freeze:** one missed day per week is forgiven automatically. It protects an existing streak (never starts one) and
  cannot cover two days in a row.
- **Forest:** every session is a tree: 🌱 under 15 min, 🌲 15–29, 🌳 30–59, 🌴 an hour or more; an abandoned one withers 🥀.
- **Achievements:** 21 of them (sessions, hours, streaks, early/late, combos, tasks, estimates, ...), each with visible progress.
- **Combo:** shown on the timer ("Combo ×1.3, start within 18 min to keep it") and in the session toast.
- **Records and weekly recap:** your bests (best day, longest session, best week, best combo, ...) and a Monday to Sunday recap
  with a shareable 1200×630 image, drawn on a canvas and downloaded as a PNG (or shared via the system share sheet where available).
- **3D forest:** every session is a tree in a three.js scene you can orbit and zoom (drag / scroll / hover a tree for its details).
  Oldest tree at the centre, the forest grows outward; longer sessions grow bigger trees, withered ones are bare. Grass, flowers,
  bushes, rocks and mushrooms fill in as you level up, your unlocked tree set restyles everything, and the theme switches it
  between day and night. Trees and plants are GPU-instanced (about 15 draw calls for hundreds of trees), the library loads only when
  you open the Forest tab, and without WebGL it falls back to the emoji forest.
- **Rewards shop:** spend XP on accent colours (150), alarm sounds (100) and tree sets (200). Each purchase is a small append-only
  `unlock` record that syncs, so buying the same item on two devices is one purchase. Your **level** uses total XP and never drops;
  only the spendable balance does. If two offline devices together overspend, the balance clamps at 0.
- **Hero and gear (RPG, phase 7.1):** your pixel-art hero (drawn in code, see `src/game/pixelHero.ts`)'s Strength (focused hours), Focus (sessions of 45 min+) and Resolve (longest streak) are
  derived from your history, so they are retroactive and never conflict between devices. Gear (weapons, shields, armor, costumes) adds to
  them and is bought with **gold**, a second currency earned from plain focused minutes (no combo), finished tasks and goal days. XP and gold
  are separate wallets. Gear purchases are the same `unlock` records; the equipped pieces sync as preferences. All numbers live in
  `src/game/balance.ts` and `src/game/gear.ts`. 
- **Daily battle (RPG, phase 7.2):** every day has an enemy picked from the date (every Sunday is a boss). Your focus is damage (minutes x
  combo, plus a hit per finished task) times your hero's multiplier, and the enemy's HP drops live under the timer. At midnight the day
  resolves: a win pays gold loot, a loss pays nothing and breaks your win streak (never gear or levels), a streak-freeze day is a rest day,
  and losing to a boss never breaks the streak. Nothing is stored: past days are recomputed with the stats and gear you had then, so a
  later purchase cannot change a past result. Numbers are in `src/game/balance.ts`, enemies in `src/game/enemies.ts`, the rules in
  `src/game/battle.ts`. 
- **Army (RPG, phase 7.3):** recruit squires, archers, knights and mages with gold (max 4 of each, 10 in all). Each unit adds a flat share of
  damage in the daily battle from the day you recruit it, and never changes the enemy's HP. Recruits are numbered per type
  (`army-<type>-<n>`), so two devices buying the same unit make one purchase. Rules in `src/game/army.ts`, unit stats in `src/game/unitTypes.ts`.

## Detailed stats

The Stats tab is a grid of cards, all computed by pure, tested functions in `src/reports/` (nothing is stored):

- **Overview** (today / week / month / all time) and, for the selected range, **8 figures with change vs the previous period**: focus
  time, sessions, active days, average per active day, completion rate, average session, best day, goal days or tasks done.
- **Insights** in plain language ("Tuesdays are your strongest day", "you finished 91% of the sessions you started", ...).
- **Trend stacked by project**, **project time** (ranked bars), **growth** (running total), **distribution** (donut), with one
  colour per project everywhere.
- **Weekly rhythm** (average per weekday) and a **weekday × hour punch card** of when you start sessions.
- **7-day timeline** (one row per day, blocks coloured by project, interrupted sessions in amber), a **month calendar**,
  the **12-month heatmap**, **session-length histogram**, best time of day, goal and streak, and **top tasks** with estimate vs done.
- Filter by project and range (7 days to all time, or custom); Excel export with a sheet per view (Summary, Insights, Daily, Projects, Trend by project, Weekday, Punch card, Session lengths, Top tasks, Tasks, Sessions) and a CSV of sessions; sticky jump links because the page is long.

## Background notifications (Web Push)

A running countdown schedules a job on the server (`PUT /push/schedule`, cancelled on pause/reset). A scheduler delivers it when
due, so the alert arrives even with the app closed. Jobs are claimed atomically (`DELETE ... RETURNING`, `SKIP LOCKED` on
Postgres): delivery is at-most-once and safe with several instances. The server only accepts HTTPS endpoints on real browser
push-service hosts, because it POSTs to whatever endpoint a client registers (SSRF). Push needs HTTPS in production.

## Site blocker (Chrome extension, optional)

A PWA cannot block other sites, so `extension/` is a small Manifest V3 extension.

```bash
npm run ext:build          # -> extension/dist, load it unpacked in chrome://extensions
```

Open its options page, enter your Focus Todo address and the sites to block, and click Save. Chrome then asks for access to
exactly those sites and your app (nothing is granted at install). While a *focus* session runs, top-level navigations to those
sites are redirected to a "Stay focused" page. Breaks, idle time and background requests are never blocked.

The PWA announces a short lease ("focusing until T", renewed every 20 s) and the extension unblocks by itself when it lapses,
so closing the tab can never leave sites blocked. The extension accepts leases only from your configured app origin and caps
them at 10 minutes. `npm run ext:e2e` tests all of this in a real browser.

## Performance

Reports are computed on the client. With 50,000 sessions (about 7 years of heavy use) the whole Reports page takes ~260 ms cold;
this is guarded by a test. (It was 63 s before caching `Intl.DateTimeFormat` and per-session day keys.) On the server a
single small instance handled ~900 sync requests/s on Postgres in `npm run load` (shared CPU, indicative only).

## Not done yet

- Schema migrations use `CREATE TABLE IF NOT EXISTS`. Adopt a migration tool before the first schema change in production.
- No email verification or password reset.
- Real push delivery and the extension's permission prompt are verified only up to what a headless browser allows (see `e2e/push-sw.cjs`).
- Extension is not packaged for the Chrome Web Store (needs icons, a store listing and review).
- Per-record IndexedDB tables (Dexie) if histories grow far beyond what one JSON blob handles well.
- **Pets and mounts (RPG, phase 7.5):** finished sessions sometimes drop an egg, a hatching potion or a treat (longer sessions drop more; dragon eggs only on boss days). An egg plus a potion hatches a pet (5 species x 6 colours), and 5 treats grow it into a mount. Drops are derived from the session ids, so every device sees the same ones; only your hatch and feed actions are stored, as cost-0 `unlock` records (`hatch:<species>:<potion>`, `feed:<food>@<pet>`), so two devices merge cleanly. Each pet adds a small damage bonus in the daily battle. Rules in `src/game/pets.ts`, art in `src/game/petArt.ts`.
- **Quests and challenges (phase 10):** three daily quests (easy, medium, hard) are picked from the date, so every device shows the same ones; a weekly challenge comes from the ISO week; six weekly wins in one season earn a season badge. Completion is derived from sessions and tasks and the rewards are added to XP and gold, nothing is stored. Rules in `src/game/quests.ts`.
- **Replay and seasons (phase 7.4):** click any day in the battle log (or Replay today) to watch that fight blow by blow; the blows are derived from the day's sessions and tasks. The enemy wears seasonal headgear, and four limited-edition costumes (Santa hat, flower crown, straw hat, pumpkin helm) can only be bought in their season; what you own stays yours. Weekly bosses are the every-7th-day bosses.
- **Forgot to start the timer?** Turn on "Remind me" in Settings: after N idle minutes inside your hours, a banner (and a notification if the tab is in the background) offers Start now, or "I worked 10/25/45 min" to log time you already did. Per-device, never synced. Rules in `src/nudge.ts`.
- **Keep going (overtime):** when a pomodoro ends and you carry on working, "Keep going" (shown for 20 minutes) continues it as a stopwatch from the original start, so the time since the alarm counts. Finishing rewrites the same session with its full length. Rules in `src/overtime.ts`.
- **Tree species:** session length still sets the size class (sprout, pine, oak, palm), and each session's id picks its species inside that class: pine, spruce, cypress, bamboo, cactus, oak, birch, acacia, cherry blossom, maple, willow, palm, coconut palm, baobab, redwood. The classic tree is about half of each class. Every tree keeps its species forever and every device draws the same forest. Rules in `src/game/species.ts`; the 3D models are in `src/game/forest3d/scene.ts`. The default tree set shows species names; the themed sets keep their own glyphs.
- **Activity calendar:** Stats shows the last 30 days by default, with a switch for 3 or 12 months (remembered on this device).
- **Tabs:** Tasks, Stats, Forest (trees, records, recap, achievements, rewards shop) and Hero (the daily battle, your hero and gear, the army and your pets). When you finish a session or task the enemy flashes, shakes and shows the damage you dealt, and lies down when it is beaten.
- **Fix and organise (phase 8):**
  - *Sessions:* Stats > Sessions lists every session and lets you edit (length, task, start), delete (soft delete, so it syncs) or log time by hand (1 minute to 12 hours, never in the future). XP, streak, forest, battle and drops re-derive on their own.
  - *Tasks:* each task expands to notes (up to 10,000 characters) and a checklist (up to 50 items) with a "2/5" badge. They are stored inside the task, so there is no server change, and the Excel Tasks sheet has Sub-tasks done, Sub-tasks total and Notes columns.
  - *Sample data:* Settings > Sample data loads 60 days of made-up history flagged `demo`. It is never sent to the server and one click removes it. (It earns real XP, gold and drops: what you buy or hatch stays.)
  - *Command palette:* Ctrl+K (Cmd+K) or the header Search button. Fuzzy search over tasks, projects and actions (start or pause the timer, go to a tab, switch theme, log time, new task); arrow keys and Enter.

