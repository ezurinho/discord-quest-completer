# Verify this build

1. Open Discord and paste `discord-quest-completer.js` in the console.
2. Press **Check my setup** in the panel.
3. The screen must show your installed version, `Newer release`, `Discord account`, `Quest data`, `What is missing` and `Last error`.
4. If `Discord account` says `not found`, open Discord while signed in and paste again.
5. If `Quest data` says `not loaded`, open the Quests page once and reopen the check. If it says `0 quests loaded`, the store is loaded and empty; that is not missing data.
6. `Newer release` is `yes` only when the latest tag is higher. `4.3.79` is newer than `4.3.78`; `4.3.78` is not newer than itself.
7. Press **Escape** in the setup screen. It closes and focus returns to **Check my setup**. Press Tab while it is open; focus stays on Close.
8. Check **Deadline runway**. It lists the next four quests with `expiresAt`, oldest first. Each row shows the time left, the work left and `fits`, `late` or `manual`. The header counts those states. A completed quest is not listed. If no quest has a date, it says `No dated quest.`
9. Check the **Orbs** line under Quest mix. It shows the total and the four states, for example `Orbs 100 · 25 claimed · 10 ready · 15 running · 50 waiting`. The four numbers must add up to the total. A claimed quest counts under `claimed`, a completed or failed-claim quest under `ready`, a running quest under `running`, and every other quest under `waiting`. A reward that is not a number counts as zero.

The check reads saved data and makes one read-only GitHub request. It does not start a quest.

The one step that needs your account: open the Quests page while signed in, so `Quest data` changes from `not loaded` to a count. If it stays empty, copy the `Last error` line and report it.
