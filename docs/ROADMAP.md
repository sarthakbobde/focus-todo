# Update plan

Order is by "how much daily friction it removes" first, then fun, then scale. Each phase ships on its own, keeps all tests green, and ends with a push.

Rule for every phase: new data goes through the existing sync path (`updatedAt` LWW, soft delete, `dirty` set). If a feature needs a new record kind, add it to `KINDS` on the server and the client together, plus a two-device e2e case.

---

## Phase 7: Fix and organise (small, do first)

### 7.1 Edit, add and delete sessions
- **Why:** forgot to stop the timer, or worked without it.
- **Client:** Sessions list in Reports, with a row menu: edit minutes, change the task, delete. A "Log time manually" form (task, start, minutes).
- **Data:** no new kind. Edits bump `updatedAt`. Delete is a soft delete. Manual sessions use random ids (the deterministic `focus-<startedAt>` id is for timer sessions only).
- **Care:** XP, streak and forest are derived, so they update on their own. Cap manual duration (e.g. 12 h) and refuse future start times.
- **Tests:** unit (reports and XP change after an edit), two-device e2e (edit on A shows on B).

### 7.2 Sub-tasks and notes
- **Data:** add optional `notes: string` and `subtasks: {id, title, done}[]` to `Task`. Stored inside the task record, so no new kind and no server change beyond allowing the fields.
- **UI:** expandable task card, progress "2/5", quick-add keeps working.
- **Care:** limits (notes 10 KB, 50 sub-tasks) so one task cannot bloat sync. Treat the checklist as one unit under LWW (concurrent edits on two devices: the later task write wins).
- **Tests:** store tests, round trip through sync, Excel Tasks sheet gets a "Sub-tasks done" column.

### 7.3 Sample data button
- Settings, "Load sample data": 60 days of generated sessions and tasks, marked so they can be removed in one click.
- Mark generated records with a `demo: true` flag and exclude them from sync.

### 7.4 Command palette (Ctrl+K)
- Fuzzy search over tasks, projects and actions (start timer, go to tab, toggle theme). No new dependency, a small scorer is enough.

---

## Phase 8: Put it on your phone (deploy)

- **Host:** one small VM or container host. Run the existing Docker image with Postgres (compose file exists) and a volume for data.
- **HTTPS and domain:** needed for service workers, install-to-home-screen and Web Push. Use a reverse proxy with automatic certificates.
- **Config:** set `NODE_ENV=production`, JWT and VAPID secrets, `CORS` off (same origin), cookie `Secure`.
- **Backups:** nightly `pg_dump` to another location. Test one restore.
- **Checklist:** install on phone, sign in, finish a session offline, reconnect, confirm it syncs, receive a push.
- **Tests:** none new; run `/health`, the load script and the two-device e2e against the deployed URL.

---

## Phase 9: Game depth

### 9.1 Daily quests
- Three quests per day, picked from a fixed catalogue by a seeded function of the date (same on every device, nothing stored). Examples: 3 sessions before noon, clear 2 tasks, one 45 min+ session.
- Completion is derived from sessions and tasks. Rewards add to XP as a derived bonus, like the goal-day bonus.
- **Care:** day boundary uses the user's time zone, same as reports.

### 9.2 Weekly challenge and seasons
- A weekly goal with a rotating tree set and badge, derived from the ISO week.
- New achievements go in `achievements.ts`.

---

## Phase 10: Planning and data in/out

### 10.1 Calendar view
- Month and week grid of tasks by `dueDate`, drag a task to change its day. Reuse the layout code from the stats calendar.

### 10.2 Import
- CSV importer (title, project, due date, estimate) with a preview and a dry-run count before writing.
- Optional later: Todoist and Focus To-Do formats.
- **Care:** validate sizes and strip control characters, same rules as quick-add.

### 10.3 Focus sounds
- A small player in the Timer: rain, cafe, brown noise. Generate with Web Audio so there are no audio files to ship. Volume and choice saved per device (not synced).

### 10.4 Weekly summary push
- Sunday notification built from the existing weekly recap. Uses the existing Web Push and at-most-once claim, so it is a scheduler job plus a user setting.

---

## Later, if it stays fun
- Friends and shared forest (needs profiles, invites, privacy settings, abuse limits; the largest item).
- Native wrapper (Capacitor) if the PWA install is not enough.
- Observability: error reporting and basic metrics once other people use it.

---

## Definition of done (every phase)
1. `npx tsc -b` clean, `npm test` green, server tests green (SQLite, plus Postgres when available).
2. `scripts/e2e.sh` green, with a new case for the feature where it touches sync or UI.
3. Checked in a real browser at phone and big-screen widths.
4. README and this file updated, then committed and pushed.
