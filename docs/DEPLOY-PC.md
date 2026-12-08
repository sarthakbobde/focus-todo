# Run it on your own PC and use it on your phone

Your Windows PC is the server. Your Android phone uses the same app over a private HTTPS address (Tailscale).
**When the PC is off, the phone still works** (the app keeps its data on the phone). When the PC is on again, the
phone syncs by itself. No cloud account and no monthly cost.

```
 phone (Chrome app)  ──Tailscale, private HTTPS──►  your PC: node scripts/serve.mjs  ──►  server/focus.db
        │ keeps its own copy, works offline                                  └─ daily copies in server/backups
```

## 0. Before you start (5 minutes, do not skip)
1. On the PC, open the app at **http://localhost:8787** as you always do.
2. **Settings → Backup & restore → Download backup.** Keep the file somewhere safe.
3. Make sure you have Node.js 22 or newer (`node -v`) and have run `npm install` and `npm --prefix server install`.

> **Why `localhost` on the PC?** A browser keeps its data per web address. `http://localhost:8787` and the phone's
> `https://…ts.net` address are different places, so each has its own copy until they sync. Keep using the same
> address on the PC that you use today, and your existing data stays where it is.

## 1. Start the server
```bash
npm run serve
```
First run: it builds the app (about a minute), creates `server/.env` (a private login secret and push keys),
and starts on port 8787. Your data is the same `server/focus.db` that `npm run app` used. Leave the window open to
test; step 2 makes it start by itself.

After you pull new code, rebuild with `npm run serve:build`.

## 2. Start it automatically when you sign in to Windows
Open PowerShell in the project folder:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1
```
It registers a Task Scheduler job called **FocusTodoServer** (hidden window, log in `server\serve.log`).
To remove it: `scripts\windows\uninstall-autostart.ps1`. Close the window from step 1 first, so two copies don't fight over port 8787.

## 3. Sign in on the PC so your data goes to the server
In the app on the PC: **Settings → Account & sync → Register** (any email and a long password; it only exists on your PC).
Within a minute all your tasks, sessions and unlocks are uploaded. This makes the PC's copy the source for the phone.

## 4. Private address for the phone (Tailscale)
1. PC: `winget install Tailscale.Tailscale`, then sign in from the Tailscale icon in the taskbar.
2. Phone: install **Tailscale** from the Play Store and sign in with the **same account**.
3. In the Tailscale admin page, **DNS** tab, switch on **MagicDNS** and **HTTPS Certificates** (one time).
4. On the PC: `powershell -ExecutionPolicy Bypass -File scripts\windows\expose-phone.ps1`.
   It prints your address, something like `https://my-pc.tail1234.ts.net`.

It is visible only to devices signed in to your Tailscale account. We deliberately do not use "funnel" (public internet).

## 5. Phone
1. Switch Tailscale on, open the address in **Chrome**.
2. Menu (⋮) → **Install app** (or Add to Home screen). Open it from the home screen from now on.
3. **Settings → Account & sync → Sign in** with the email and password from step 3. Your data downloads.
4. Allow notifications when asked.

## How syncing behaves
- Everything you do is saved on the device first, so the app never waits for the PC.
- **PC off or asleep:** keep using the phone. Changes wait on the phone.
- **PC back on, phone has Tailscale on, app open:** it syncs within about a minute (also when you reopen the app).
- If both devices changed the same task, the newest edit wins, per record. Different tasks never overwrite each other.
- A device that stays offline for more than 30 days asks you to sign in again (your data on it is kept).
- Timer-end **push notifications** are sent by the server, so they only arrive while the PC is on. An alarm still sounds in the app while the app is open.

## Keep the PC awake while plugged in
Settings → System → Power → Screen and sleep → set **"When plugged in, put my device to sleep after"** to a long time or Never.
A sleeping PC is the same as an off one for the phone, which is fine, just slower to sync.

## Your backups
- **Daily database copies:** `server/backups/focus-YYYY-MM-DD.db`, the newest 14 are kept. To restore one, stop the server and copy it over `server/focus.db`.
- **The phone is the only copy of what you did while the PC was off.** Download a backup from the phone now and then; the app reminds you after 7 days.

## Troubleshooting
| Problem | Check |
|---|---|
| Phone shows "offline" or does not sync | Is Tailscale on (key icon in the status bar)? Is the PC awake? Open the address in the browser: you should see the app. |
| `expose-phone.ps1` asks about HTTPS | Switch on HTTPS Certificates in the Tailscale admin (step 4.3) and run it again. |
| Port 8787 already in use | Another copy is running. Stop it (`Get-Process node \| Stop-Process` closes all Node programs) and start once. |
| Everyone got signed out | `server/.env` was deleted or replaced. Sign in again; your data is safe on each device. |
| PC browser looks empty | You opened a different address. Use exactly the address you used before. Restore the backup from step 0 if needed. |

## What is private
`server/.env` holds your secrets and `server/focus.db` your data. Neither is committed to git (see `.gitignore`).
