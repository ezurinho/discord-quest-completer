# Verify this build

1. Open Discord and paste `discord-quest-completer.js` in the console.
2. Press **Check my setup** in the panel.
3. The screen must show your installed version, `Newer release`, `Discord account`, `Quest data`, `Panel storage`, `What is missing` and `Last error`.
4. If `Discord account` says `not found`, open Discord while signed in and paste again.
5. If `Quest data` says `not loaded`, open the Quests page once and reopen the check. If it says `0 quests loaded`, the store is loaded and empty; that is not missing data.
6. `Newer release` is `yes` only when the latest tag is higher. `4.3.80` is newer than `4.3.79`; `4.3.80` is not newer than itself.
7. `Panel storage` must say `read and write`. If it says `blocked`, the browser blocks local storage; the goal, pauses and journal cannot be saved. Leave private mode or free some site storage, then reopen the check.
8. Press **Escape** in the setup screen. It closes and focus returns to **Check my setup**. Press Tab while it is open; focus stays on Close.
9. Check **Deadline runway**. It lists the next four quests with `expiresAt`, oldest first. Each row shows the time left, the work left and `fits`, `late` or `manual`. The header counts those states. A completed quest is not listed. If no quest has a date, it says `No dated quest.`
10. Check the **Orbs** line under Quest mix. It shows the total and the four states, for example `Orbs 100 · 25 claimed · 10 ready · 15 running · 50 waiting`. The four numbers must add up to the total. A claimed quest counts under `claimed`, a completed or failed-claim quest under `ready`, a running quest under `running`, and every other quest under `waiting`. A reward that is not a number counts as zero.
11. Check **Orb goal** under the Orbs line. With no saved value it reads `Orb goal 1000 · 25 / 1000 · 3%`, where 25 is the claimed Orbs. Click it once; it reads 2000 and the percent halves. Keep clicking to reach 5000, 10000, `off` and 500. Reload the page and paste again; the last goal must be back. Press Tab to the control and press Enter; it changes the goal the same way.
12. The goal counts claimed Orbs only. A ready or running reward moves the total in the Orbs line, not the goal bar.

The check reads saved data and makes one read-only GitHub request. It does not start a quest.

The one step that needs your account: open the Quests page while signed in, so `Quest data` changes from `not loaded` to a count. If it stays empty, copy the `Last error` line and report it.

## What this build tested

- `npm run check`: the English gate, the build and artifact check, the unit suite, the console smoke modes, the panel layout at 320, 380, 480 and 640 px, and the coverage floors.
- The new Orb goal test: default 1000, one-click cycle, saved value, unknown value fallback, `off`, and the `WeakMap` task cache.
- The setup check test: the new storage row reads `blocked` without storage and `read and write` with it.
- The panel test renders the real `mount()`, `tally()` and `render()` against the stub DOM; the screenshots use the same HTML.
- The launcher was not run on Windows in this round. SmartScreen was not checked.
- No real Discord account, quest store, claim or rate limit was used. A changed client payload is not proven by this build.
