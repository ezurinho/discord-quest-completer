# Verify this build

1. Open Discord and paste `discord-quest-completer.js` in the console.
2. Press **Check my setup** in the panel.
3. The screen must show your installed version, `Newer release`, `Discord account`, `Quest data`, `What is missing` and `Last error`.
4. If `Discord account` says `not found`, open Discord while signed in and paste again.
5. If `Quest data` says `not loaded`, open the Quests page once and reopen the check. If it says `0 quests loaded`, the store is loaded and empty; that is not missing data.
6. `Newer release` is `yes` only when the latest tag is higher. `4.3.77` is newer than `4.3.76`; `4.3.75` is not.

7. Check **Deadline runway**. It lists the next four quests with `expiresAt`, oldest first. A quest under 24 hours shows `urgent · Nh`; a claimed quest is not listed. If no quest has a date, it says `No dated quest.`

The check reads saved data and makes one read-only GitHub request. It does not start a quest.

The one step that needs your account: open the Quests page while signed in, so `Quest data` changes from `not loaded` to a count. If it stays empty, copy the `Last error` line and report it.
