# Update plan

Order is by "how much daily friction it removes" first, then fun, then scale. Each phase ships on its own, keeps all tests green, and ends with a push.

Rule for every phase: new data goes through the existing sync path (`updatedAt` LWW, soft delete, `dirty` set). If a feature needs a new record kind, add it to `KINDS` on the server and the client together, plus a two-device e2e case.

---

## Phase 7: RPG layer (hero, gear, army, daily battle)

Design rule: **derive everything, store only purchases.** Same approach as XP, streaks and the forest, so there is nothing new to conflict on when two devices sync.

| Thing | How it works |
|---|---|
| Hero stats (Strength, Focus, Resolve) | Derived from history: Strength from total focus minutes, Focus from long sessions, Resolve from streak length. Not stored. |
| Gear (weapon, shield, armor, costume) | Bought in the Shop as `unlock` records (append-only, merge across devices). New catalogue categories and an equipped slot per type. |
| Army | Units bought the same way (archers, knights...). Their count adds to battle power. |
| Gold | A new currency, earned from focus time and battle wins and spent on gear and units. Level stays a pure progress number, separate from spending. Balance is derived (earned minus spent) and clamps at 0 on concurrent overspend, like the current XP shop. |
| Daily battle | Computed on demand, never stored. The enemy is seeded by the date so every device sees the same one. |

Decisions already made:
- **A loss never removes gear or levels.** It only withholds loot and breaks the win streak. The streak freeze also covers battles.
- **Battles are live.** During the day the enemy's HP drops as sessions finish; at midnight (user's time zone) the day is a win or a loss.
- **Past results stay put.** Power on day D uses only purchases made on or before D, so buying a sword today cannot turn last month's losses into wins. Edits to old sessions can still change an old result.
- A day with no completed focus is an automatic loss.

### 7.1 Hero and gear (done)
- Layered avatar (emoji/SVG, no image files) with stats panel.
- Shop gets Weapon, Shield, Armor and Costume tabs; one equipped item per slot, stored as prefs like the current equip.
- Gold balance in the header; XP and level unchanged.
- **Tests:** stats from history, equip rules, gold balance incl. concurrent overspend, two-device merge of purchases.

### 7.2 Daily battle (done)
- Enemy catalogue (name, HP, art) picked by a seeded function of the date; harder on weekends or a boss every 7th day.
- Damage per completed session = minutes x combo, plus a bonus per finished task; hero stats and gear multiply it.
- Live HP bar on the Timer and Today card; result card at day end (win/loss, damage, loot); battle history list; win streak.
- All maths in one config file (`src/game/balance.ts`).
- **Tests:** determinism (same data, same enemy and result), time zone day boundaries, past-day power uses only earlier purchases, loss never reduces gold or gear, and a balance test that a default day with starter gear lands near a coin flip.

### 7.3 Army (done)
- Unit catalogue with prices, an army panel, and unit power added to the battle.
- Optional cap on army size so power cannot grow without limit.
- **Tests:** army counts from purchase records, battle power, balance.

### 7.5 Pets, eggs, potions and mounts (done)
How Habitica does it: eggs drop at random from finished tasks and quests; a **hatching potion** decides the colour (Desert potion + Wolf egg = Desert Wolf); **food** (liked by pets of a matching colour) fills a bar until the pet grows into a **mount**; pets and mounts are cosmetic; some eggs and potions are rare or seasonal.

How it fits here, with no server change and no new sync kind:
- **Drops are derived, not stored.** Each finished session rolls a hash of its own id (about 1 in 6 gives an egg, 1 in 8 a potion, 1 in 4 food, with longer sessions rolling better). The same history gives the same drops on every device, retroactively.
- **Only actions are stored,** as append-only records in the existing `unlock` kind with cost 0: `hatch:<egg>:<potion>` (one pet per combination, so two devices hatching the same pet merge into one) and `feed:<dropId>` (one record per food item, so each is eaten once). Inventory = drops minus used. Pets, mount progress and the stable are all derived.
- **Mounts:** a pet becomes a mount after 5 foods. Equip one pet (shown beside the hero, pixel art like the rest) and one mount.
- **Useful, unlike Habitica:** your equipped pet adds a small bonus in the daily battle and the army fights with it (7.3). Rare pets (a boss-day egg) are the long-term collection goal.
- **Pixel art:** species are coloured variants of a few base sprites (wolf, fox, owl, dragon, slime), so the collection grows without new drawings.
- **Tests:** drops are deterministic, hatching and feeding are idempotent across two devices, nothing can be used twice, and no species has a missing sprite.
- **As built:** every pet counts toward the battle bonus from the day it hatched (+0.5%, a mount +1%, capped at +8%), so past days never change; the equipped pet and mount are only cosmetic. Dragon eggs only drop on boss days. A toast tells you when a session drops something. Not built: pet-specific favourite foods, seasonal potions.

### 7.4 Polish ✅ done
- Replay animation of the battle, weekly boss, seasonal enemies and gear.

---

## Phase 8: Fix and organise (done)

### 8.1 Edit, add and delete sessions (done)
- **Why:** forgot to stop the timer, or worked without it.
- **Client:** Sessions list in Reports, with a row menu: edit minutes, change the task, delete. A "Log time manually" form (task, start, minutes).
- **Data:** no new kind. Edits bump `updatedAt`. Delete is a soft delete. Manual sessions use random ids (the deterministic `focus-<startedAt>` id is for timer sessions only).
- **Care:** XP, streak and forest are derived, so they update on their own. Cap manual duration (e.g. 12 h) and refuse future start times.
- **Tests:** unit (reports and XP change after an edit), two-device e2e (edit on A shows on B).

### 8.2 Sub-tasks and notes (done)
- **Data:** add optional `notes: string` and `subtasks: {id, title, done}[]` to `Task`. Stored inside the task record, so no new kind and no server change beyond allowing the fields.
- **UI:** expandable task card, progress "2/5", quick-add keeps working.
- **Care:** limits (notes 10 KB, 50 sub-tasks) so one task cannot bloat sync. Treat the checklist as one unit under LWW (concurrent edits on two devices: the later task write wins).
- **Tests:** store tests, round trip through sync, Excel Tasks sheet gets a "Sub-tasks done" column.

### 8.3 Sample data button (done)
- Settings, "Load sample data": 60 days of generated sessions and tasks, marked so they can be removed in one click.
- Mark generated records with a `demo: true` flag and exclude them from sync.

### 8.4 Command palette (Ctrl+K) (done)
- Fuzzy search over tasks, projects and actions (start timer, go to tab, toggle theme). No new dependency, a small scorer is enough.

---

## Phase 9: Put it on your phone (deploy)

- **Host:** one small VM or container host. Run the existing Docker image with Postgres (compose file exists) and a volume for data.
- **HTTPS and domain:** needed for service workers, install-to-home-screen and Web Push. Use a reverse proxy with automatic certificates.
- **Config:** set `NODE_ENV=production`, JWT and VAPID secrets, `CORS` off (same origin), cookie `Secure`.
- **Backups:** nightly `pg_dump` to another location. Test one restore.
- **Checklist:** install on phone, sign in, finish a session offline, reconnect, confirm it syncs, receive a push.
- **Tests:** none new; run `/health`, the load script and the two-device e2e against the deployed URL.

---

## Phase 10: Game depth

### 10.1 Daily quests ✅ done
- Three quests per day, picked from a fixed catalogue by a seeded function of the date (same on every device, nothing stored). Examples: 3 sessions before noon, clear 2 tasks, one 45 min+ session.
- Completion is derived from sessions and tasks. Rewards add to XP as a derived bonus, like the goal-day bonus.
- **Care:** day boundary uses the user's time zone, same as reports.

### 10.2 Weekly challenge and seasons ✅ done
- A weekly goal with a rotating tree set and badge, derived from the ISO week.
- New achievements go in `achievements.ts`.
- Built: 13 daily quests in three tiers, 5 weekly challenges, a season badge for 6 weekly wins in one season, six new achievements. Rules in `src/game/quests.ts`, numbers in `balance.ts` (`QUESTS`).

---

## Phase 11: Planning and data in/out

### 11.1 Calendar view
- Month and week grid of tasks by `dueDate`, drag a task to change its day. Reuse the layout code from the stats calendar.

### 11.2 Import
- CSV importer (title, project, due date, estimate) with a preview and a dry-run count before writing.
- Optional later: Todoist and Focus To-Do formats.
- **Care:** validate sizes and strip control characters, same rules as quick-add.

### 11.3 Focus sounds
- A small player in the Timer: rain, cafe, brown noise. Generate with Web Audio so there are no audio files to ship. Volume and choice saved per device (not synced).

### 11.4 Weekly summary push
- Sunday notification built from the existing weekly recap. Uses the existing Web Push and at-most-once claim, so it is a scheduler job plus a user setting.

---

## More Habitica ideas worth considering (researched)
- **Custom rewards:** write your own real-life reward ("an episode of a show: 50 gold") and spend gold on it. Small, and probably the most motivating thing on this list.
- **Classes (Warrior, Mage, Healer, Rogue):** a choice at level 10 that tilts your stats and gives one skill, e.g. a once-a-day "second wind" that restores a streak freeze.
- **Week-long boss quests and collection quests:** one boss whose HP carries across days, or "finish 10 tasks in Work" to earn a rare egg. Habitica does these with a party; a solo version needs no accounts.
- **Habits:** tap counters for good and bad habits (water, no snooze), separate from tasks.
- **Backgrounds and avatar options:** scenes behind the hero, hair and skin choices.
- **Seasonal events:** limited-time enemies, eggs and gear.
- **Parties and guilds:** the social side. It needs accounts, invites and moderation, so it stays at the bottom.
- **Not copying:** HP loss that kills your character, and the premium-gem economy.

## Later, if it stays fun
- Friends and shared forest (needs profiles, invites, privacy settings, abuse limits; the largest item).
- Native wrapper (Capacitor) if the PWA install is not enough.
- Observability: error reporting and basic metrics once other people use it.

---

## Phase 12: Ideas from the 7 December review

Picked after the arena, pets, campaign and backup work. Ordered by value, and the first group matters most because browser-only data was lost once.

### 12.1 Keep your data safe
- [x] **Backup reminder:** a banner when the last backup is more than 7 days old or missing (`src/backupReminder.ts`, `BackupReminder.tsx`); "Tomorrow" snoozes it.
- [ ] **Automatic backups:** save a backup file to a chosen folder on a schedule (File System Access API where available, otherwise a one-tap reminder).
- [x] **Own-PC server (done, see [DEPLOY-PC.md](DEPLOY-PC.md)):** `npm run serve`, Windows autostart, private phone address via Tailscale, daily database copies. A hosted server (Phase 9) stays an option if push while the PC is off matters.
- [ ] **Hosted sync:** Phase 9 above. This is the real fix: the data lives on a server as well as in the browser, and phone push works with the tab closed.

### 12.2 Planning and focus
- [ ] **My Day:** pick today's 3-5 tasks and see the total ("7 pomodoros, about 3 h"). Tasks not picked wait for another day.
- [ ] **Weekly review:** a Sunday screen with what you finished, what slipped and what carries over; it can feed the weekly campaign.
- [ ] **Estimate vs actual:** a chart of estimated against real pomodoros per project, so estimates improve.
- [ ] **Focus lock-in:** a "stay on this tab" nudge, or a short quiet mode while the timer runs.

### 12.3 Game and fun
- [ ] **Pet care:** name your pets, feed from the Hero tab, a small reaction when a session ends.
- [ ] **Potion drops:** raise the chance from 1 in 8 (`PETS.potionChance` in `balance.ts`) if hatching feels slow. Drops are derived from session ids, so a change affects every session, past and future.
- [ ] **New packs:** more tree sets, costumes and enemy types, plus winter and summer seasons.
- [ ] **Boss reward:** a rare drop or a title for beating the Sunday boss.
- [ ] **Streak shield:** spend gold to protect one missed day.

### 12.4 Polish and quality
- [ ] **Smaller first load:** the 3D forest makes the app large; split it further for phones.
- [ ] **Phone check:** look at the Hero tab and the arena on small screens (only a few sizes have been tested).
- [ ] **Date-proof e2e:** two e2e checks only failed once the calendar date changed (battle preview); run the suite on several weekdays.

### Done in this review
- Hero look (face and stance) behind a small gear on the Hero tab; hero / pet / together view.
- Trees keep the tree set they were planted under; each pack grows its own species.
- Pets stand in front of the hero at its feet, on the Hero tab and in the arena; the army stands back when a pet or mount is present.
- A cooler dragon.
- Repeating tasks done for today rest out of the All list; un-ticking a repeating task takes back its next copy.

---

## Definition of done (every phase)
1. `npx tsc -b` clean, `npm test` green, server tests green (SQLite, plus Postgres when available).
2. `scripts/e2e.sh` green, with a new case for the feature where it touches sync or UI.
3. Checked in a real browser at phone and big-screen widths.
4. README and this file updated, then committed and pushed.
